import { Kysely } from 'kysely';
import { AssetFileType, AssetVisibility, JobName, JobStatus, SourceType } from 'src/enum.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AssetJobRepository } from 'src/repositories/asset-job.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = () =>
  newMediumService(PersonService, {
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
    mock: [JobRepository, LoggingRepository, MachineLearningRepository, StorageRepository],
  });

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe(`${PersonService.name} locked folder`, () => {
  describe('onAssetVisibilityUpdate', () => {
    it('should remove the face analysis of an asset moved to the locked folder', async () => {
      const { sut, ctx } = setup();
      ctx.getMock(JobRepository).queueAll.mockResolvedValue();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { asset } = await ctx.newAsset({ ownerId: user.id });
      await ctx.newJobStatus({ assetId: asset.id });
      const { assetFace: mlFace } = await ctx.newAssetFace({
        assetId: asset.id,
        personGroupId: person.personGroupId,
      });
      const { assetFace: manualFace } = await ctx.newAssetFace({
        assetId: asset.id,
        personGroupId: person.personGroupId,
        sourceType: SourceType.Manual,
      });
      await ctx.database
        .updateTable('asset')
        .set({ visibility: AssetVisibility.Locked })
        .where('id', '=', asset.id)
        .execute();

      await sut.onAssetVisibilityUpdate({
        assetIds: [asset.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      const faceIds = await ctx.database
        .selectFrom('asset_face')
        .select('id')
        .where('assetId', '=', asset.id)
        .execute();
      expect(faceIds).toEqual([{ id: manualFace.id }]);
      expect(faceIds).not.toContainEqual({ id: mlFace.id });
      await expect(
        ctx.database
          .selectFrom('asset_job_status')
          .select('facesRecognizedAt')
          .where('assetId', '=', asset.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ facesRecognizedAt: null });
    });

    it('should replace a feature photo taken from a newly locked asset', async () => {
      const { sut, ctx } = setup();
      ctx.getMock(JobRepository).queueAll.mockResolvedValue();
      ctx.getMock(StorageRepository).unlink.mockResolvedValue();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/person.jpg' });
      const { asset: locked } = await ctx.newAsset({ ownerId: user.id });
      const { asset: visible } = await ctx.newAsset({ ownerId: user.id });
      const { assetFace: lockedFace } = await ctx.newAssetFace({
        assetId: locked.id,
        personGroupId: person.personGroupId,
        sourceType: SourceType.Manual,
      });
      const { assetFace: visibleFace } = await ctx.newAssetFace({
        assetId: visible.id,
        personGroupId: person.personGroupId,
      });
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: lockedFace.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();
      await ctx.database
        .updateTable('asset')
        .set({ visibility: AssetVisibility.Locked })
        .where('id', '=', locked.id)
        .execute();

      await sut.onAssetVisibilityUpdate({
        assetIds: [locked.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(
        ctx.database
          .selectFrom('person')
          .select(['faceAssetId', 'thumbnailPath'])
          .where('personGroupId', '=', person.personGroupId)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/person.jpg');
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
      ]);
    });

    it('should clear a feature photo taken from a newly locked asset when there is no other visible face', async () => {
      const { sut, ctx } = setup();
      ctx.getMock(JobRepository).queueAll.mockResolvedValue();
      ctx.getMock(StorageRepository).unlink.mockResolvedValue();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/person.jpg' });
      const { asset } = await ctx.newAsset({ ownerId: user.id });
      const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId: person.personGroupId });
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: assetFace.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();
      await ctx.database
        .updateTable('asset')
        .set({ visibility: AssetVisibility.Locked })
        .where('id', '=', asset.id)
        .execute();

      await sut.onAssetVisibilityUpdate({
        assetIds: [asset.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(
        ctx.database
          .selectFrom('person')
          .select(['faceAssetId', 'thumbnailPath'])
          .where('personGroupId', '=', person.personGroupId)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/person.jpg');
    });

    it('should queue face detection for assets moved out of the locked folder', async () => {
      const { sut, ctx } = setup();
      ctx.getMock(JobRepository).queueAll.mockResolvedValue();
      const { user } = await ctx.newUser();
      const { asset: unlocked } = await ctx.newAsset({ ownerId: user.id });
      const { asset: analysed } = await ctx.newAsset({ ownerId: user.id });
      for (const { id } of [unlocked, analysed]) {
        await ctx.newAssetFile({ assetId: id, type: AssetFileType.Preview, path: `/preview/${id}.jpg` });
      }
      await ctx.newJobStatus({ assetId: unlocked.id });
      await ctx.newJobStatus({ assetId: analysed.id });
      await ctx.database
        .updateTable('asset_job_status')
        .set({ facesRecognizedAt: null })
        .where('assetId', '=', unlocked.id)
        .execute();

      await sut.onAssetVisibilityUpdate({
        assetIds: [unlocked.id, analysed.id],
        userId: user.id,
        visibility: AssetVisibility.Timeline,
      });

      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.AssetDetectFaces, data: { id: unlocked.id } },
      ]);
    });
  });

  describe('handleRecognizeFaces', () => {
    it('should skip a face of a locked asset', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const { assetFace } = await ctx.newAssetFace({ assetId: asset.id });

      await expect(sut.handleRecognizeFaces({ id: assetFace.id })).resolves.toBe(JobStatus.Skipped);
      await expect(
        ctx.database
          .selectFrom('asset_face')
          .select('personGroupId')
          .where('id', '=', assetFace.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ personGroupId: null });
    });
  });
});
