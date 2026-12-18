import { Kysely } from 'kysely';
import { AssetFileType, AssetVisibility, JobName } from 'src/enum.js';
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
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
  return result;
};

type Context = ReturnType<typeof setup>['ctx'];

const EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)));

const newFace = async (
  ctx: Context,
  personGroupId: string,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  await ctx.newJobStatus({ assetId: photo.id });
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding: EMBEDDING }).execute();
  return { photo, face: assetFace };
};

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceId: string | null) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId: faceId, thumbnailPath: `/thumbs/${person.personGroupId}.jpeg` })
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .execute();

const lock = (ctx: Context, assetId: string) =>
  ctx.database.updateTable('asset').set({ visibility: AssetVisibility.Locked }).where('id', '=', assetId).execute();

const getPerson = (ctx: Context, person: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('face data of locked, trashed and foreign photos', () => {
  describe('when a photo is locked', () => {
    it('removes its faces and embeddings, records the deletion for sync and replaces the feature photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo: lockedPhoto, face: lockedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, lockedFace.id);
      await lock(ctx, lockedPhoto.id);

      await sut.onAssetVisibilityUpdateAll({
        assetIds: [lockedPhoto.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(
        ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', lockedPhoto.id).execute(),
      ).resolves.toEqual([]);
      await expect(
        ctx.database.selectFrom('face_search').select('faceId').where('faceId', '=', lockedFace.id).execute(),
      ).resolves.toEqual([]);
      await expect(
        ctx.database
          .selectFrom('asset_face_audit')
          .select('assetFaceId')
          .where('assetId', '=', lockedPhoto.id)
          .execute(),
      ).resolves.toEqual([{ assetFaceId: lockedFace.id }]);
      await expect(
        ctx.database
          .selectFrom('asset_job_status')
          .select('facesRecognizedAt')
          .where('assetId', '=', lockedPhoto.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ facesRecognizedAt: null });

      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${person.personGroupId}.jpeg`);
      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
      ]);
    });

    it('keeps the faces of photos that are not locked', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });

      await sut.onAssetVisibilityUpdateAll({
        assetIds: [photo.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(
        ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', photo.id).execute(),
      ).resolves.toEqual([{ id: face.id }]);
    });

    it('no longer uses its embeddings to match other faces', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await lock(ctx, photo.id);

      const matches = await ctx.get(SearchRepository).searchFaces({
        clusterGroupId: user.clusterGroupId,
        embedding: EMBEDDING,
        maxDistance: 0.5,
        numResults: 10,
      });

      expect(matches.map(({ id }) => id)).not.toContain(face.id);
    });
  });

  describe('when a photo is unlocked', () => {
    it('queues face detection again', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset } = await ctx.newAsset({ ownerId: user.id });
      await ctx.newAssetFile({ assetId: asset.id, type: AssetFileType.Preview, path: '/preview.jpeg' });
      await ctx.newJobStatus({ assetId: asset.id });
      await ctx.database
        .updateTable('asset_job_status')
        .set({ facesRecognizedAt: null })
        .where('assetId', '=', asset.id)
        .execute();

      await sut.onAssetVisibilityUpdateAll({
        assetIds: [asset.id],
        userId: user.id,
        visibility: AssetVisibility.Timeline,
      });

      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.AssetDetectFaces, data: { id: asset.id } },
      ]);
    });
  });

  describe('when a photo is trashed', () => {
    it('replaces a feature photo taken from it', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, face.id);
      await ctx.database.updateTable('asset').set({ deletedAt: new Date() }).where('id', '=', photo.id).execute();

      await sut.onAssetTrashAll({ assetIds: [photo.id], userId: user.id });

      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${person.personGroupId}.jpeg`);
    });
  });

  describe('the person cleanup', () => {
    it("replaces a feature photo cut from another member's photo", async () => {
      const { sut, ctx } = setup();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      const { face: annsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${annCarla.personGroupId}.jpeg`);
    });

    it('removes faces that already exist on locked photos', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo: lockedPhoto, face: lockedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, lockedFace.id);
      await lock(ctx, lockedPhoto.id);

      await sut.handlePersonCleanup();

      await expect(
        ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', lockedPhoto.id).execute(),
      ).resolves.toEqual([]);
      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
    });

    it('revokes the thumbnail of a feature face that was deleted with its photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, null);

      await sut.handlePersonCleanup();

      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${person.personGroupId}.jpeg`);
      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
    });

    it('keeps a valid feature photo untouched', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, face.id);

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, person)).resolves.toEqual({
        faceAssetId: face.id,
        thumbnailPath: `/thumbs/${person.personGroupId}.jpeg`,
      });
      expect(ctx.getMock(StorageRepository).unlink).not.toHaveBeenCalled();
    });
  });
});
