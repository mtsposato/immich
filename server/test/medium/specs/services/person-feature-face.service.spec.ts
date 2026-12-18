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
import { newEmbedding } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = (db?: Kysely<DB>) => {
  const result = newMediumService(PersonService, {
    database: db || defaultDatabase,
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

const newFace = async (
  ctx: Context,
  personGroupId: string,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  return { photo, face: assetFace };
};

const setFeatureFace = (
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

const thumbnailJob = (person: { ownerId: string; personGroupId: string }) => ({
  name: JobName.PersonGenerateThumbnail,
  data: { ownerId: person.ownerId, personGroupId: person.personGroupId },
});

const lock = (ctx: Context, assetId: string) =>
  ctx.database.updateTable('asset').set({ visibility: AssetVisibility.Locked }).where('id', '=', assetId).execute();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('feature faces and the Locked Folder', () => {
  describe('when a photo is moved into the Locked Folder', () => {
    it('removes its faces, embeddings and feature photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '' });
      const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      const { face: otherFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await ctx.database.insertInto('face_search').values({ faceId: face.id, embedding: newEmbedding() }).execute();
      await ctx.newJobStatus({ assetId: photo.id });
      await setFeatureFace(ctx, person, face.id, '/thumbs/carla.jpeg');

      await lock(ctx, photo.id);
      await sut.onAssetVisibilityUpdate({
        assetIds: [photo.id],
        userId: user.id,
        visibility: AssetVisibility.Locked,
      });

      await expect(
        ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', photo.id).execute(),
      ).resolves.toEqual([]);
      await expect(
        ctx.database.selectFrom('face_search').select('faceId').where('faceId', '=', face.id).execute(),
      ).resolves.toEqual([]);
      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: otherFace.id, thumbnailPath: '' });
      await expect(
        ctx.database
          .selectFrom('asset_job_status')
          .select('facesRecognizedAt')
          .where('assetId', '=', photo.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ facesRecognizedAt: null });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/carla.jpeg');
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([thumbnailJob(person)]);
    });

    it('queues face detection again once the photo leaves the Locked Folder', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset: unlocked } = await ctx.newAsset({ ownerId: user.id });
      const { asset: analysed } = await ctx.newAsset({ ownerId: user.id });
      for (const asset of [unlocked, analysed]) {
        await ctx.newAssetFile({ assetId: asset.id, type: AssetFileType.Preview, path: `/preview/${asset.id}.jpg` });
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

  describe('when people are cleaned up', () => {
    it("resets a feature photo that shows another member's face to an own face", async () => {
      const { sut, ctx } = setup(await getKyselyDB());
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { person: bobCarla } = await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      const { face: annsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id, '/thumbs/ann-carla.jpeg');
      await setFeatureFace(ctx, bobCarla, bobsFace.id, '/thumbs/bob-carla.jpeg');

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
      await expect(getPerson(ctx, bobCarla)).resolves.toEqual({
        faceAssetId: bobsFace.id,
        thumbnailPath: '/thumbs/bob-carla.jpeg',
      });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/ann-carla.jpeg');
      expect(ctx.getMock(StorageRepository).unlink).not.toHaveBeenCalledWith('/thumbs/bob-carla.jpeg');
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([thumbnailJob(annCarla)]);
    });

    it.each([
      { state: 'locked', asset: { visibility: AssetVisibility.Locked } },
      { state: 'trashed', asset: { deletedAt: new Date() } },
    ])('clears a feature photo from an own $state photo', async ({ asset }) => {
      const { sut, ctx } = setup(await getKyselyDB());
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face } = await newFace(ctx, person.personGroupId, { ownerId: user.id, ...asset });
      await setFeatureFace(ctx, person, face.id, '/thumbs/private.jpeg');

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/private.jpeg');
    });

    it('keeps a feature photo from an own archived photo', async () => {
      const { sut, ctx } = setup(await getKyselyDB());
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face } = await newFace(ctx, person.personGroupId, {
        ownerId: user.id,
        visibility: AssetVisibility.Archive,
      });
      await setFeatureFace(ctx, person, face.id, '/thumbs/archived.jpeg');

      await sut.handlePersonCleanup();

      await expect(getPerson(ctx, person)).resolves.toEqual({
        faceAssetId: face.id,
        thumbnailPath: '/thumbs/archived.jpeg',
      });
    });
  });

  describe('when a feature photo is picked or rendered', () => {
    it('can pick a face from an own archived photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face } = await newFace(ctx, person.personGroupId, {
        ownerId: user.id,
        visibility: AssetVisibility.Archive,
      });

      await sut.createNewFeaturePhoto([person]);

      await expect(getPerson(ctx, person)).resolves.toEqual(expect.objectContaining({ faceAssetId: face.id }));
    });

    it("does not crop a thumbnail from another member's face", async () => {
      const { ctx } = setup();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id, '');

      await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(annCarla)).resolves.toBeUndefined();
    });

    it.each([
      { state: "another member's", owner: 'bob' as const, visibility: AssetVisibility.Timeline },
      { state: 'an own locked', owner: 'ann' as const, visibility: AssetVisibility.Locked },
    ])('does not accept $state photo as a chosen feature photo', async ({ owner, visibility }) => {
      const { ctx } = setup();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { photo } = await newFace(ctx, annCarla.personGroupId, {
        ownerId: owner === 'ann' ? ann.id : bob.id,
        visibility,
      });

      await expect(
        ctx.get(PersonRepository).getForFeatureFaceUpdate({
          ownerId: ann.id,
          personGroupId: annCarla.personGroupId,
          assetId: photo.id,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('when faces are matched', () => {
    it('does not use a locked face as a match', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const embedding = newEmbedding();
      const { face: lockedFace } = await newFace(ctx, person.personGroupId, {
        ownerId: user.id,
        visibility: AssetVisibility.Locked,
      });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await ctx.database
        .insertInto('face_search')
        .values([
          { faceId: lockedFace.id, embedding },
          { faceId: visibleFace.id, embedding },
        ])
        .execute();

      const matches = await ctx.get(SearchRepository).searchFaces({
        clusterGroupId: user.clusterGroupId,
        embedding,
        maxDistance: 0.5,
        numResults: 10,
      });

      expect(matches.map(({ id }) => id)).toEqual([visibleFace.id]);
    });

    it('does not queue locked or trashed faces for recognition', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset: visible } = await ctx.newAsset({ ownerId: user.id });
      const { asset: locked } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const { asset: trashed } = await ctx.newAsset({ ownerId: user.id, deletedAt: new Date() });
      const { assetFace: visibleFace } = await ctx.newAssetFace({ assetId: visible.id, personGroupId: null });
      await ctx.newAssetFace({ assetId: locked.id, personGroupId: null });
      await ctx.newAssetFace({ assetId: trashed.id, personGroupId: null });

      const faces = [];
      for await (const face of ctx
        .get(PersonRepository)
        .getAllFaces({ personGroupId: null, clusterGroupId: user.clusterGroupId })) {
        faces.push(face.id);
      }

      expect(faces).toEqual([visibleFace.id]);
    });
  });
});
