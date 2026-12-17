import { Kysely } from 'kysely';
import { AssetVisibility } from 'src/enum.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AssetJobRepository } from 'src/repositories/asset-job.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { MediaService } from 'src/services/media.service.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

// PI5 - A person's feature photo (thumbnail) may only come from the owner's own visible photos:
// never from another cluster-group member's photo, a locked photo or a trashed photo.

let defaultDatabase: Kysely<DB>;

const realRepositories = [
  AccessRepository,
  AssetJobRepository,
  AssetRepository,
  ClusterGroupRepository,
  ConfigRepository,
  DatabaseRepository,
  PersonRepository,
  SystemMetadataRepository,
  UserRepository,
];

const setupPersonService = () => {
  const result = newMediumService(PersonService, {
    database: defaultDatabase,
    real: realRepositories,
    mock: [JobRepository, LoggingRepository, MachineLearningRepository, StorageRepository],
  });
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  return result;
};

const setupMediaService = () => {
  const result = newMediumService(MediaService, {
    database: defaultDatabase,
    real: realRepositories,
    mock: [JobRepository, LoggingRepository, StorageRepository],
  });
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  return result;
};

const setupClusterGroupService = () => {
  const result = newMediumService(ClusterGroupService, {
    database: defaultDatabase,
    real: realRepositories,
    mock: [EventRepository, LoggingRepository],
  });
  result.ctx.getMock(EventRepository).emit.mockResolvedValue();
  return result;
};

type Context = ReturnType<typeof setupPersonService>['ctx'];

/**
Ann and Bob share a cluster group, so faces of both end up in the same person group.
Ann owns the person "Carla"; Bob also has a person in that group.
*/
const annAndBobShareCarla = async (ctx: Context) => {
  const { user: ann } = await ctx.newUser();
  const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
  const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, name: 'Carla', thumbnailPath: '' });
  await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId, name: 'Carla' });
  return { ann, bob, annCarla, personGroupId: annCarla.personGroupId };
};

const newFaceOfCarla = async (
  ctx: Context,
  personGroupId: string,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  return assetFace;
};

const featureFaceOf = async (ctx: Context, person: { ownerId: string; personGroupId: string }) => {
  const { faceAssetId } = await ctx.database
    .selectFrom('person')
    .select('faceAssetId')
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();
  return faceAssetId;
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('PI5 - a feature photo only comes from the owner own visible photos', () => {
  describe('when a new feature photo is picked', () => {
    it("does not use a face from another member's photo", async () => {
      const { sut, ctx } = setupPersonService();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const bobsFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: bob.id });
      const annsFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: ann.id });

      await sut.createNewFeaturePhoto([annCarla]);

      const featureFace = await featureFaceOf(ctx, annCarla);
      expect(featureFace).not.toBe(bobsFace.id);
      expect(featureFace).toBe(annsFace.id);
    });

    it("does not use a face from another member's locked photo, even when it is the only face", async () => {
      const { sut, ctx } = setupPersonService();
      const { bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const bobsLockedFace = await newFaceOfCarla(ctx, personGroupId, {
        ownerId: bob.id,
        visibility: AssetVisibility.Locked,
      });

      await sut.createNewFeaturePhoto([annCarla]);

      await expect(featureFaceOf(ctx, annCarla)).resolves.not.toBe(bobsLockedFace.id);
    });

    it("does not use a face from the owner's own locked photo", async () => {
      const { sut, ctx } = setupPersonService();
      const { ann, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const lockedFace = await newFaceOfCarla(ctx, personGroupId, {
        ownerId: ann.id,
        visibility: AssetVisibility.Locked,
      });
      const visibleFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: ann.id });

      await sut.createNewFeaturePhoto([annCarla]);

      const featureFace = await featureFaceOf(ctx, annCarla);
      expect(featureFace).not.toBe(lockedFace.id);
      expect(featureFace).toBe(visibleFace.id);
    });

    it("does not use a face from the owner's own trashed photo", async () => {
      const { sut, ctx } = setupPersonService();
      const { ann, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const trashedFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: ann.id, deletedAt: new Date() });
      const visibleFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: ann.id });

      await sut.createNewFeaturePhoto([annCarla]);

      const featureFace = await featureFaceOf(ctx, annCarla);
      expect(featureFace).not.toBe(trashedFace.id);
      expect(featureFace).toBe(visibleFace.id);
    });
  });

  describe('when missing person thumbnails are generated', () => {
    it("does not use a face from another member's photo", async () => {
      const { sut, ctx } = setupMediaService();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const bobsFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: bob.id });
      const annsFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: ann.id });

      await sut.handleQueueGenerateThumbnails({ force: false });

      const featureFace = await featureFaceOf(ctx, annCarla);
      expect(featureFace).not.toBe(bobsFace.id);
      expect(featureFace).toBe(annsFace.id);
    });
  });

  describe('when a member leaves the cluster group', () => {
    it("the remaining member's person no longer shows the leaver's face", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { ann, bob, annCarla, personGroupId } = await annAndBobShareCarla(ctx);
      const bobsFace = await newFaceOfCarla(ctx, personGroupId, { ownerId: bob.id });
      // the situation PI5 can create: Ann's Carla already shows a crop of Bob's photo
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: bobsFace.id })
        .where('ownerId', '=', ann.id)
        .where('personGroupId', '=', personGroupId)
        .execute();

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(featureFaceOf(ctx, annCarla)).resolves.not.toBe(bobsFace.id);
    });
  });
});
