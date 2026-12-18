import { Kysely } from 'kysely';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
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
    real: [AccessRepository, ClusterGroupRepository, PersonRepository, UserRepository],
    mock: [EventRepository, LoggingRepository],
  });
  result.ctx.getMock(EventRepository).emit.mockResolvedValue();
  return result;
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe(`${ClusterGroupService.name} leave`, () => {
  it('replaces feature faces taken from the leaving member and announces them with the old thumbnail', async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbs/ann-carla.jpeg' });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
    const { asset: bobsAsset } = await ctx.newAsset({ ownerId: bob.id });
    const { assetFace: bobsFace } = await ctx.newAssetFace({
      assetId: bobsAsset.id,
      personGroupId: annCarla.personGroupId,
    });
    const { asset: annsAsset } = await ctx.newAsset({ ownerId: ann.id });
    const { assetFace: annsFace } = await ctx.newAssetFace({
      assetId: annsAsset.id,
      personGroupId: annCarla.personGroupId,
    });
    await ctx.database
      .updateTable('person')
      .set({ faceAssetId: bobsFace.id })
      .where('ownerId', '=', ann.id)
      .where('personGroupId', '=', annCarla.personGroupId)
      .execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    const updated = await ctx.database
      .selectFrom('person')
      .select(['faceAssetId', 'thumbnailPath'])
      .where('ownerId', '=', ann.id)
      .where('personGroupId', '=', annCarla.personGroupId)
      .executeTakeFirstOrThrow();
    expect(updated).toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
    expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFacesReset', {
      people: [
        {
          ownerId: ann.id,
          personGroupId: annCarla.personGroupId,
          faceAssetId: annsFace.id,
          previousThumbnailPath: '/thumbs/ann-carla.jpeg',
        },
      ],
    });
  });
});
