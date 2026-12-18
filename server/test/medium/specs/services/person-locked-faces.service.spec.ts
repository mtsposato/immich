import { Kysely } from 'kysely';
import { AssetVisibility } from 'src/enum.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AssetJobRepository } from 'src/repositories/asset-job.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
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
      AssetJobRepository,
      AssetRepository,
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

type Context = ReturnType<typeof setup>['ctx'];

const annAndBobShareCarla = async (ctx: Context) => {
  const { user: ann } = await ctx.newUser();
  const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
  const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla', thumbnailPath: '' });
  const { person: bobCarla } = await ctx.newPerson({
    ownerId: bob.id,
    personGroupId: annCarla.personGroupId,
    name: 'Carla',
    thumbnailPath: '/thumbs/bob-carla.jpeg',
  });
  return { ann, bob, annCarla, bobCarla, personGroupId: annCarla.personGroupId };
};

const newFace = async (ctx: Context, personGroupId: string, ownerId: string, visibility?: AssetVisibility) => {
  const { asset } = await ctx.newAsset({ ownerId, visibility });
  const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId });
  return { asset, face: assetFace };
};

const featureFaceOf = async (ctx: Context, person: { ownerId: string; personGroupId: string }) => {
  const row = await ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();
  return row;
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('leaving a cluster group', () => {
  it("resets the leaver's feature face when it is the photo of another member", async () => {
    const { sut, ctx } = setup();
    const { ann, bob, bobCarla } = await annAndBobShareCarla(ctx);
    const { face: annsFace } = await newFace(ctx, bobCarla.personGroupId, ann.id);
    const { face: bobsFace } = await newFace(ctx, bobCarla.personGroupId, bob.id);
    await ctx.database.updateTable('person').set({ faceAssetId: annsFace.id }).where('ownerId', '=', bob.id).execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    const { faceAssetId, thumbnailPath } = await ctx.database
      .selectFrom('person')
      .select(['faceAssetId', 'thumbnailPath'])
      .where('ownerId', '=', bob.id)
      .executeTakeFirstOrThrow();
    expect(faceAssetId).not.toBe(annsFace.id);
    expect(faceAssetId).toBe(bobsFace.id);
    expect(thumbnailPath).toBe('');
  });

  it('moves the leaver to the new cluster group together with the people', async () => {
    const { sut, ctx } = setup();
    const { ann, bob } = await annAndBobShareCarla(ctx);

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    const { clusterGroupId } = await ctx.database
      .selectFrom('user')
      .select('clusterGroupId')
      .where('id', '=', bob.id)
      .executeTakeFirstOrThrow();
    expect(clusterGroupId).not.toBe(ann.clusterGroupId);
  });

  it('reports the people whose feature face was reset', async () => {
    const { sut, ctx } = setup();
    const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
    const { face: bobsFace } = await newFace(ctx, personGroupId, bob.id);
    await ctx.database.updateTable('person').set({ faceAssetId: bobsFace.id }).where('ownerId', '=', ann.id).execute();

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFacesReset', {
      people: [expect.objectContaining({ ownerId: ann.id, personGroupId: annCarla.personGroupId, faceAssetId: null })],
    });
  });
});

describe('removing the faces of locked assets', () => {
  it('deletes the faces and resets the feature faces that used them', async () => {
    const { ctx } = setup();
    const { ann, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
    const { asset: lockedAsset, face: lockedFace } = await newFace(ctx, personGroupId, ann.id, AssetVisibility.Locked);
    const { face: visibleFace } = await newFace(ctx, personGroupId, ann.id);
    await ctx.database
      .updateTable('person')
      .set({ faceAssetId: lockedFace.id, thumbnailPath: '/thumbs/ann-carla.jpeg' })
      .where('ownerId', '=', ann.id)
      .execute();

    const people = await ctx.get(PersonRepository).removeFacesOfAssets([lockedAsset.id]);

    expect(people).toEqual([
      {
        ownerId: ann.id,
        personGroupId: annCarla.personGroupId,
        faceAssetId: visibleFace.id,
        previousThumbnailPath: '/thumbs/ann-carla.jpeg',
      },
    ]);
    await expect(
      ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', lockedAsset.id).execute(),
    ).resolves.toEqual([]);
    await expect(featureFaceOf(ctx, annCarla)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
  });

  it('marks the assets as not face-analysed so they are analysed again when unlocked', async () => {
    const { ctx } = setup();
    const { ann, personGroupId } = await annAndBobShareCarla(ctx);
    const { asset } = await newFace(ctx, personGroupId, ann.id, AssetVisibility.Locked);
    await ctx.newJobStatus({ assetId: asset.id });
    await ctx.database
      .updateTable('asset_job_status')
      .set({ facesRecognizedAt: new Date() })
      .where('assetId', '=', asset.id)
      .execute();

    await ctx.get(PersonRepository).removeFacesOfAssets([asset.id]);

    const { facesRecognizedAt } = await ctx.database
      .selectFrom('asset_job_status')
      .select('facesRecognizedAt')
      .where('assetId', '=', asset.id)
      .executeTakeFirstOrThrow();
    expect(facesRecognizedAt).toBeNull();
  });
});
