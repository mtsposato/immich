import { Kysely } from 'kysely';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = () => {
  const result = newMediumService(ClusterGroupService, {
    database: defaultDatabase,
    real: [
      AccessRepository,
      ClusterGroupRepository,
      ConfigRepository,
      DatabaseRepository,
      PersonRepository,
      SystemMetadataRepository,
      UserRepository,
    ],
    mock: [EventRepository, LoggingRepository],
  });
  result.ctx.getMock(EventRepository).emit.mockResolvedValue();
  return result;
};

const featureFaceOf = async (database: Kysely<DB>, ownerId: string) => {
  const { faceAssetId } = await database
    .selectFrom('person')
    .select('faceAssetId')
    .where('ownerId', '=', ownerId)
    .executeTakeFirstOrThrow();
  return faceAssetId;
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('leaving a cluster group clears feature faces taken from the other side', () => {
  it("clears the leaver's person that shows a face of a remaining member", async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla', thumbnailPath: '' });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId, name: 'Carla' });
    const { asset } = await ctx.newAsset({ ownerId: ann.id });
    const { assetFace: annsFace } = await ctx.newAssetFace({
      assetId: asset.id,
      personGroupId: annCarla.personGroupId,
    });
    await ctx.database
      .updateTable('person')
      .set({ faceAssetId: annsFace.id, thumbnailPath: '/thumbs/bob-shows-anns-face.jpeg' })
      .where('ownerId', '=', bob.id)
      .execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    await expect(featureFaceOf(ctx.database, bob.id)).resolves.toBeNull();
    expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('ClusterGroupFeatureFacesCleared', {
      people: [expect.objectContaining({ ownerId: bob.id, thumbnailPath: '/thumbs/bob-shows-anns-face.jpeg' })],
    });
  });

  it('keeps feature faces that come from the own assets', async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla', thumbnailPath: '' });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId, name: 'Carla' });
    const { asset } = await ctx.newAsset({ ownerId: ann.id });
    const { assetFace: annsFace } = await ctx.newAssetFace({
      assetId: asset.id,
      personGroupId: annCarla.personGroupId,
    });
    await ctx.database.updateTable('person').set({ faceAssetId: annsFace.id }).where('ownerId', '=', ann.id).execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    await expect(featureFaceOf(ctx.database, ann.id)).resolves.toBe(annsFace.id);
    expect(ctx.getMock(EventRepository).emit).not.toHaveBeenCalled();
  });
});
