import { Kysely } from 'kysely';
import { AssetVisibility, JobStatus } from 'src/enum.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { SearchRepository } from 'src/repositories/search.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const realRepositories = [
  AccessRepository,
  AssetRepository,
  ClusterGroupRepository,
  ConfigRepository,
  DatabaseRepository,
  PersonRepository,
  SearchRepository,
  SystemMetadataRepository,
  UserRepository,
];

const setup = () => {
  const result = newMediumService(PersonService, {
    database: defaultDatabase,
    real: realRepositories,
    mock: [JobRepository, LoggingRepository, MachineLearningRepository, StorageRepository],
  });
  result.ctx.getMock(JobRepository).queue.mockResolvedValue();
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
  return result;
};

type Context = ReturnType<typeof setup>['ctx'];

const ALICE_EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)));

const newFace = async (
  ctx: Context,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
  personGroupId?: string,
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  await ctx.newJobStatus({ assetId: photo.id });
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding: ALICE_EMBEDDING }).execute();
  return { photo, face: assetFace };
};

const lock = (ctx: Context, assetId: string) =>
  ctx.database.updateTable('asset').set({ visibility: AssetVisibility.Locked }).where('id', '=', assetId).execute();

const personRow = (ctx: Context, person: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceId: string) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId: faceId, thumbnailPath: `/thumbs/${person.personGroupId}.jpeg` })
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .execute();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('faces of locked photos', () => {
  it('are not used as anchors by the face similarity search', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { face: lockedFace } = await newFace(ctx, { ownerId: user.id, visibility: AssetVisibility.Locked });

    const matches = await ctx.get(SearchRepository).searchFaces({
      clusterGroupId: user.clusterGroupId,
      embedding: ALICE_EMBEDDING,
      numResults: 10,
      maxDistance: 0.5,
    });

    expect(matches.map(({ id }) => id)).not.toContain(lockedFace.id);
  });

  it('do not decide which person a new face joins', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    await newFace(ctx, { ownerId: user.id, visibility: AssetVisibility.Locked }, alice.personGroupId);
    const { face } = await newFace(ctx, { ownerId: user.id });

    await sut.handleRecognizeFaces({ id: face.id, deferred: true });

    const { personGroupId } = await ctx.database
      .selectFrom('asset_face')
      .select('personGroupId')
      .where('id', '=', face.id)
      .executeTakeFirstOrThrow();
    expect(personGroupId).not.toBe(alice.personGroupId);
  });

  it('are not assigned to a person by facial recognition', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { face } = await newFace(ctx, { ownerId: user.id, visibility: AssetVisibility.Locked });

    await expect(sut.handleRecognizeFaces({ id: face.id, deferred: true })).resolves.toBe(JobStatus.Skipped);
  });
});

describe('person cleanup', () => {
  it('removes the faces of a photo moved into the Locked Folder and replaces the feature photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    const { photo, face: lockedFace } = await newFace(ctx, { ownerId: user.id }, alice.personGroupId);
    const { face: visibleFace } = await newFace(ctx, { ownerId: user.id }, alice.personGroupId);
    await setFeatureFace(ctx, alice, lockedFace.id);
    await lock(ctx, photo.id);

    await sut.handlePersonCleanup();

    await expect(personRow(ctx, alice)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${alice.personGroupId}.jpeg`);
    const remainingFaces = await ctx.database
      .selectFrom('asset_face')
      .select('id')
      .where('assetId', '=', photo.id)
      .execute();
    expect(remainingFaces).toEqual([]);
    const embeddings = await ctx.database
      .selectFrom('face_search')
      .select('faceId')
      .where('faceId', '=', lockedFace.id)
      .execute();
    expect(embeddings).toEqual([]);
    const { facesRecognizedAt } = await ctx.database
      .selectFrom('asset_job_status')
      .select('facesRecognizedAt')
      .where('assetId', '=', photo.id)
      .executeTakeFirstOrThrow();
    expect(facesRecognizedAt).toBeNull();
  });

  it("replaces a feature photo cut from another member's photo while both stay in the group", async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla' });
    const { face: bobsFace } = await newFace(ctx, { ownerId: bob.id }, annCarla.personGroupId);
    const { face: annsFace } = await newFace(ctx, { ownerId: ann.id }, annCarla.personGroupId);
    await setFeatureFace(ctx, annCarla, bobsFace.id);

    await sut.handlePersonCleanup();

    await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
  });

  it("replaces a feature photo cut from the owner's own trashed photo", async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    const { face: trashedFace } = await newFace(ctx, { ownerId: user.id, deletedAt: new Date() }, alice.personGroupId);
    const { face: visibleFace } = await newFace(ctx, { ownerId: user.id }, alice.personGroupId);
    await setFeatureFace(ctx, alice, trashedFace.id);

    await sut.handlePersonCleanup();

    await expect(personRow(ctx, alice)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
  });

  it('keeps a valid feature photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    const { face } = await newFace(ctx, { ownerId: user.id }, alice.personGroupId);
    await setFeatureFace(ctx, alice, face.id);

    await sut.handlePersonCleanup();

    await expect(personRow(ctx, alice)).resolves.toEqual({
      faceAssetId: face.id,
      thumbnailPath: `/thumbs/${alice.personGroupId}.jpeg`,
    });
    expect(ctx.getMock(StorageRepository).unlink).not.toHaveBeenCalled();
  });
});

describe('feature photo selection', () => {
  it("does not crop a thumbnail from another member's photo", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla' });
    const { face: bobsFace } = await newFace(ctx, { ownerId: bob.id }, annCarla.personGroupId);
    await setFeatureFace(ctx, annCarla, bobsFace.id);

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(annCarla)).resolves.toBeUndefined();
  });

  it('does not crop a thumbnail from a locked photo', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    const { photo, face } = await newFace(ctx, { ownerId: user.id }, alice.personGroupId);
    await setFeatureFace(ctx, alice, face.id);
    await lock(ctx, photo.id);

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(alice)).resolves.toBeUndefined();
  });

  it("does not accept another member's photo as a manually chosen feature photo", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla' });
    const { photo } = await newFace(ctx, { ownerId: bob.id }, annCarla.personGroupId);

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({ ...annCarla, assetId: photo.id }),
    ).resolves.toBeUndefined();
  });

  it('does not accept a trashed photo as a manually chosen feature photo', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: alice } = await ctx.newPerson({ ownerId: user.id, name: 'Alice' });
    const { photo } = await newFace(ctx, { ownerId: user.id, deletedAt: new Date() }, alice.personGroupId);

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({ ...alice, assetId: photo.id }),
    ).resolves.toBeUndefined();
  });
});

describe('leaving a cluster group', () => {
  it('hands the reset people and their old thumbnails over so the crops are deleted and replaced', async () => {
    const { sut, ctx } = newMediumService(ClusterGroupService, {
      database: defaultDatabase,
      real: realRepositories,
      mock: [EventRepository, LoggingRepository],
    });
    ctx.getMock(EventRepository).emit.mockResolvedValue();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla' });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId, name: 'Carla' });
    const { asset: photo } = await ctx.newAsset({ ownerId: bob.id });
    const { assetFace: bobsFace } = await ctx.newAssetFace({
      assetId: photo.id,
      personGroupId: annCarla.personGroupId,
    });
    await ctx.database
      .updateTable('person')
      .set({ faceAssetId: bobsFace.id, thumbnailPath: '/thumbs/ann-carla.jpeg' })
      .where('ownerId', '=', ann.id)
      .where('personGroupId', '=', annCarla.personGroupId)
      .execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFaceReset', {
      people: [{ ownerId: ann.id, personGroupId: annCarla.personGroupId, thumbnailPath: '/thumbs/ann-carla.jpeg' }],
    });
  });
});
