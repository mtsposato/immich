import { Kysely } from 'kysely';
import { AssetFileType, AssetVisibility, JobName, SourceType } from 'src/enum.js';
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
import { SearchRepository } from 'src/repositories/search.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = () => {
  const result = newMediumService(PersonService, {
    database: defaultDatabase,
    real: [
      AccessRepository,
      AssetJobRepository,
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
  const jobRepository = result.ctx.getMock(JobRepository);
  jobRepository.queueAll.mockResolvedValue();
  jobRepository.queue.mockResolvedValue();
  jobRepository.waitForQueueCompletion.mockResolvedValue();
  jobRepository.getJobCounts.mockResolvedValue({ active: 0, waiting: 0, completed: 0, delayed: 0, failed: 0 });
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
  return result;
};

type Context = ReturnType<typeof setup>['ctx'];

const EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)));

const newAnalysedPhoto = async (ctx: Context, ownerId: string, personGroupId: string) => {
  const { asset } = await ctx.newAsset({ ownerId });
  await ctx.newAssetFile({ assetId: asset.id, type: AssetFileType.Preview, path: `/preview/${asset.id}.jpg` });
  await ctx.newJobStatus({ assetId: asset.id });
  const { assetFace: mlFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId });
  const { assetFace: exifFace } = await ctx.newAssetFace({
    assetId: asset.id,
    personGroupId,
    sourceType: SourceType.Exif,
  });
  await ctx.database
    .insertInto('face_search')
    .values([
      { faceId: mlFace.id, embedding: EMBEDDING },
      { faceId: exifFace.id, embedding: EMBEDDING },
    ])
    .execute();
  return { asset, mlFace, exifFace };
};

const setVisibility = (ctx: Context, assetId: string, visibility: AssetVisibility) =>
  ctx.database.updateTable('asset').set({ visibility }).where('id', '=', assetId).execute();

const setFeaturePhoto = (
  ctx: Context,
  person: { ownerId: string; personGroupId: string },
  faceAssetId: string,
  thumbnailPath: string,
) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId, thumbnailPath })
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .execute();

const getPerson = (ctx: Context, person: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();

const getFaceIds = async (ctx: Context, assetId: string) => {
  const faces = await ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', assetId).execute();
  return faces.map(({ id }) => id);
};

const getEmbeddingFaceIds = async (ctx: Context, faceIds: string[]) => {
  const rows = await ctx.database.selectFrom('face_search').select('faceId').where('faceId', 'in', faceIds).execute();
  return rows.map(({ faceId }) => faceId);
};

const getFacesRecognizedAt = async (ctx: Context, assetId: string) => {
  const { facesRecognizedAt } = await ctx.database
    .selectFrom('asset_job_status')
    .select('facesRecognizedAt')
    .where('assetId', '=', assetId)
    .executeTakeFirstOrThrow();
  return facesRecognizedAt;
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('face data of locked photos', () => {
  describe('when photos are moved to the locked folder', () => {
    it('should remove the face analysis and replace a feature photo taken from them', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const locked = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
      const visible = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
      await setFeaturePhoto(ctx, person, locked.mlFace.id, '/thumbs/locked.jpg');

      await setVisibility(ctx, locked.asset.id, AssetVisibility.Locked);
      await sut.onAssetVisibilityUpdateAll({
        assetIds: [locked.asset.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(getFaceIds(ctx, locked.asset.id)).resolves.toEqual([locked.exifFace.id]);
      await expect(getEmbeddingFaceIds(ctx, [locked.mlFace.id, locked.exifFace.id])).resolves.toEqual([]);
      await expect(getFacesRecognizedAt(ctx, locked.asset.id)).resolves.toBeNull();
      await expect(getEmbeddingFaceIds(ctx, [visible.mlFace.id, visible.exifFace.id])).resolves.toHaveLength(2);

      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/locked.jpg');
      const { faceAssetId } = await getPerson(ctx, person);
      expect([visible.mlFace.id, visible.exifFace.id]).toContain(faceAssetId);
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
      ]);
    });

    it('should queue face detection again when the photos leave the locked folder', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const photo = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
      const untouched = await newAnalysedPhoto(ctx, user.id, person.personGroupId);

      await setVisibility(ctx, photo.asset.id, AssetVisibility.Locked);
      await sut.onAssetVisibilityUpdateAll({
        assetIds: [photo.asset.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });
      await setVisibility(ctx, photo.asset.id, AssetVisibility.Timeline);
      await sut.onAssetVisibilityUpdateAll({
        assetIds: [photo.asset.id, untouched.asset.id],
        userId: user.id,
        visibility: AssetVisibility.Timeline,
      });

      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.AssetDetectFaces, data: { id: photo.asset.id } },
      ]);
    });
  });

  describe('handlePersonCleanup', () => {
    it('should remove face analysis that is left over on locked photos', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const locked = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
      await newAnalysedPhoto(ctx, user.id, person.personGroupId);
      await setFeaturePhoto(ctx, person, locked.mlFace.id, '/thumbs/locked.jpg');
      await setVisibility(ctx, locked.asset.id, AssetVisibility.Locked);

      await sut.handlePersonCleanup();

      await expect(getFaceIds(ctx, locked.asset.id)).resolves.toEqual([locked.exifFace.id]);
      await expect(getEmbeddingFaceIds(ctx, [locked.exifFace.id])).resolves.toEqual([]);
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/locked.jpg');
      await expect(getPerson(ctx, person)).resolves.not.toMatchObject({ faceAssetId: locked.mlFace.id });
    });

    it("should replace feature photos showing another member's or a trashed photo", async () => {
      const { sut, ctx } = setup();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { person: annDave } = await ctx.newPerson({ ownerId: ann.id });
      await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });

      const { asset: bobsPhoto } = await ctx.newAsset({ ownerId: bob.id });
      const { assetFace: bobsFace } = await ctx.newAssetFace({
        assetId: bobsPhoto.id,
        personGroupId: annCarla.personGroupId,
      });
      const { asset: trashedPhoto } = await ctx.newAsset({ ownerId: ann.id, deletedAt: new Date() });
      const { assetFace: trashedFace } = await ctx.newAssetFace({
        assetId: trashedPhoto.id,
        personGroupId: annDave.personGroupId,
      });
      const { asset: annsPhoto } = await ctx.newAsset({ ownerId: ann.id });
      const { assetFace: annsCarlaFace } = await ctx.newAssetFace({
        assetId: annsPhoto.id,
        personGroupId: annCarla.personGroupId,
      });
      const { assetFace: annsDaveFace } = await ctx.newAssetFace({
        assetId: annsPhoto.id,
        personGroupId: annDave.personGroupId,
      });
      await setFeaturePhoto(ctx, annCarla, bobsFace.id, '/thumbs/carla.jpg');
      await setFeaturePhoto(ctx, annDave, trashedFace.id, '/thumbs/dave.jpg');

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsCarlaFace.id, thumbnailPath: '' });
      await expect(getPerson(ctx, annDave)).resolves.toEqual({ faceAssetId: annsDaveFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/carla.jpg');
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/dave.jpg');
    });

    it('should keep a feature photo taken from an own visible photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { asset } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Archive });
      const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId: person.personGroupId });
      await setFeaturePhoto(ctx, person, assetFace.id, '/thumbs/kept.jpg');

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, person)).resolves.toEqual({
        faceAssetId: assetFace.id,
        thumbnailPath: '/thumbs/kept.jpg',
      });
      expect(ctx.getMock(StorageRepository).unlink).not.toHaveBeenCalled();
    });
  });

  describe('facial recognition', () => {
    it('should not queue faces of locked photos for recognition', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset: photo } = await ctx.newAsset({ ownerId: user.id });
      const { asset: locked } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const { assetFace: face } = await ctx.newAssetFace({ assetId: photo.id });
      const { assetFace: lockedFace } = await ctx.newAssetFace({ assetId: locked.id });

      await sut.handleQueueRecognizeFaces({ force: false });

      const queued = ctx
        .getMock(JobRepository)
        .queueAll.mock.calls.flatMap(([jobs]) => jobs)
        .filter((job) => job.name === JobName.FacialRecognition)
        .map((job) => (job.data as { id: string }).id);
      expect(queued).toContain(face.id);
      expect(queued).not.toContain(lockedFace.id);
    });

    it('should not match faces of locked photos', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset: photo } = await ctx.newAsset({ ownerId: user.id });
      const { asset: locked } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const { assetFace: face } = await ctx.newAssetFace({ assetId: photo.id });
      const { assetFace: lockedFace } = await ctx.newAssetFace({ assetId: locked.id });
      await ctx.database
        .insertInto('face_search')
        .values([
          { faceId: face.id, embedding: EMBEDDING },
          { faceId: lockedFace.id, embedding: EMBEDDING },
        ])
        .execute();

      const matches = await ctx.get(SearchRepository).searchFaces({
        clusterGroupId: user.clusterGroupId,
        embedding: EMBEDDING,
        maxDistance: 0.5,
        numResults: 10,
      });

      expect(matches.map(({ id }) => id)).toEqual([face.id]);
    });
  });
});
