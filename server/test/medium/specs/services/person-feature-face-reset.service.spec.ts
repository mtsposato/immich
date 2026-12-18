import { Kysely } from 'kysely';
import { AssetVisibility } from 'src/enum.js';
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

type Context = ReturnType<typeof setup>['ctx'];

const annAndBobShareCarla = async (ctx: Context) => {
  const { user: ann } = await ctx.newUser();
  const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
  const { person: annCarla } = await ctx.newPerson({
    ownerId: ann.id,
    name: 'Carla',
    thumbnailPath: '/ann/carla.jpeg',
  });
  const { person: bobCarla } = await ctx.newPerson({
    ownerId: bob.id,
    personGroupId: annCarla.personGroupId,
    name: 'Carla',
    thumbnailPath: '/bob/carla.jpeg',
  });
  return { ann, bob, annCarla, bobCarla, personGroupId: annCarla.personGroupId };
};

const newFace = async (
  ctx: Context,
  personGroupId: string,
  asset: { ownerId: string; visibility?: AssetVisibility },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  return assetFace;
};

const personRow = (ctx: Context, person: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceAssetId: string) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId })
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .execute();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('feature faces are reset when they no longer belong to the person', () => {
  describe('when a member leaves the cluster group', () => {
    it("the leaver's person no longer shows a remaining member's face", async () => {
      const { sut, ctx } = setup();
      const { ann, bob, bobCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const annsFace = await newFace(ctx, personGroupId, { ownerId: ann.id });
      const bobsFace = await newFace(ctx, personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, bobCarla, annsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      const { personGroupId: newPersonGroupId } = await ctx.database
        .selectFrom('person')
        .select('personGroupId')
        .where('ownerId', '=', bob.id)
        .executeTakeFirstOrThrow();
      const row = await personRow(ctx, { ownerId: bob.id, personGroupId: newPersonGroupId });
      expect(row.faceAssetId).toBe(bobsFace.id);
      expect(row.thumbnailPath).toBe('');
    });

    it("the remaining member's person is reset and a thumbnail refresh is announced", async () => {
      const { sut, ctx } = setup();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const annsFace = await newFace(ctx, personGroupId, { ownerId: ann.id });
      const bobsFace = await newFace(ctx, personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFacesReset', {
        people: [{ ownerId: ann.id, personGroupId, faceAssetId: annsFace.id }],
      });
    });

    it('announces a person left without any face of their own', async () => {
      const { sut, ctx } = setup();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const bobsFace = await newFace(ctx, personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFacesReset', {
        people: [{ ownerId: ann.id, personGroupId, faceAssetId: null }],
      });
    });

    it('leaves valid feature faces alone', async () => {
      const { sut, ctx } = setup();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const annsFace = await newFace(ctx, personGroupId, { ownerId: ann.id });
      await newFace(ctx, personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, annsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(personRow(ctx, annCarla)).resolves.toEqual({
        faceAssetId: annsFace.id,
        thumbnailPath: '/ann/carla.jpeg',
      });
      expect(ctx.getMock(EventRepository).emit).not.toHaveBeenCalledWith('PersonFeatureFacesReset', expect.anything());
    });
  });

  describe('when an already analysed photo is locked', () => {
    it('replaces the feature faces that sit on the locked photo', async () => {
      const { ctx } = setup();
      const { ann, bob, annCarla, bobCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const annsFace = await newFace(ctx, personGroupId, { ownerId: ann.id });
      const annsLockedFace = await newFace(ctx, personGroupId, { ownerId: ann.id, visibility: AssetVisibility.Locked });
      const bobsFace = await newFace(ctx, personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, annsLockedFace.id);
      await setFeatureFace(ctx, bobCarla, bobsFace.id);

      const { assetId: lockedAssetId } = await ctx.database
        .selectFrom('asset_face')
        .select('assetId')
        .where('id', '=', annsLockedFace.id)
        .executeTakeFirstOrThrow();
      const people = await ctx.get(PersonRepository).replaceFeatureFacesOfAssets([lockedAssetId]);

      expect(people).toEqual([{ ownerId: ann.id, personGroupId, faceAssetId: annsFace.id }]);
      await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
      await expect(personRow(ctx, bobCarla)).resolves.toEqual({
        faceAssetId: bobsFace.id,
        thumbnailPath: '/bob/carla.jpeg',
      });
    });
  });
});
