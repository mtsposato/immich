import { Kysely } from 'kysely';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { SearchRepository } from 'src/repositories/search.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = () =>
  newMediumService(PersonService, {
    database: defaultDatabase,
    real: [
      AccessRepository,
      AssetRepository,
      ClusterGroupRepository,
      ConfigRepository,
      DatabaseRepository,
      PersonRepository,
      SearchRepository,
      SystemMetadataRepository,
      UserRepository,
    ],
    mock: [JobRepository, LoggingRepository, MachineLearningRepository, StorageRepository],
  });

const ALICE_EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)));

const createAliceInOldAndNewPhoto = async (ctx: ReturnType<typeof setup>['ctx']) => {
  const { user } = await ctx.newUser();
  const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });

  const { asset: oldPhoto } = await ctx.newAsset({ ownerId: user.id });
  const { assetFace: oldFace } = await ctx.newAssetFace({ assetId: oldPhoto.id, personGroupId: alice.personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: oldFace.id, embedding: ALICE_EMBEDDING }).execute();

  const { asset: newPhoto } = await ctx.newAsset({ ownerId: user.id });
  const { assetFace: newFace } = await ctx.newAssetFace({ assetId: newPhoto.id });
  await ctx.database.insertInto('face_search').values({ faceId: newFace.id, embedding: ALICE_EMBEDDING }).execute();

  return { user, alice, oldFace, newFace };
};

const personOf = (ctx: ReturnType<typeof setup>['ctx'], faceId: string) =>
  ctx.database.selectFrom('asset_face').select('personGroupId').where('id', '=', faceId).executeTakeFirstOrThrow();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('T1 – a deleted face must not be used for future recognition', () => {
  it('control: a new photo of Alice is recognised via her existing face', async () => {
    const { sut, ctx } = setup();
    const { alice, newFace } = await createAliceInOldAndNewPhoto(ctx);

    await sut.handleRecognizeFaces({ id: newFace.id, deferred: true });

    await expect(personOf(ctx, newFace.id)).resolves.toEqual({ personGroupId: alice.personGroupId });
  });

  it('a deleted face is no longer returned by the face similarity search', async () => {
    const { sut, ctx } = setup();
    const { user, oldFace } = await createAliceInOldAndNewPhoto(ctx);

    await sut.deleteFace(factory.auth({ user }), oldFace.id, { force: false });

    const matches = await ctx.get(SearchRepository).searchFaces({
      clusterGroupId: user.clusterGroupId,
      embedding: ALICE_EMBEDDING,
      numResults: 10,
      maxDistance: 0.5,
    });
    expect(matches.map(({ id }) => id)).not.toContain(oldFace.id);
  });

  it('a deleted face does not cause a new photo to be recognised as that person', async () => {
    const { sut, ctx } = setup();
    const { user, alice, oldFace, newFace } = await createAliceInOldAndNewPhoto(ctx);

    await sut.deleteFace(factory.auth({ user }), oldFace.id, { force: false });
    await sut.handleRecognizeFaces({ id: newFace.id, deferred: true });

    const { personGroupId } = await personOf(ctx, newFace.id);
    expect(personGroupId).not.toBe(alice.personGroupId);
  });

  it('deleting a face erases its embedding and person link, but keeps a marker against re-detection', async () => {
    const { sut, ctx } = setup();
    const { user, oldFace } = await createAliceInOldAndNewPhoto(ctx);

    await sut.deleteFace(factory.auth({ user }), oldFace.id, { force: false });

    const embedding = await ctx.database.selectFrom('face_search').where('faceId', '=', oldFace.id).executeTakeFirst();
    expect(embedding).toBeUndefined();
    const marker = await ctx.database
      .selectFrom('asset_face')
      .select(['deletedAt', 'personGroupId'])
      .where('id', '=', oldFace.id)
      .executeTakeFirstOrThrow();
    expect(marker.deletedAt).not.toBeNull();
    expect(marker.personGroupId).toBeNull();
  });
});
