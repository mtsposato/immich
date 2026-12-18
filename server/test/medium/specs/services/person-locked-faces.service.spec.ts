import { BadRequestException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { AssetVisibility, JobName, JobStatus } from 'src/enum.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AlbumRepository } from 'src/repositories/album.repository.js';
import { AssetEditRepository } from 'src/repositories/asset-edit.repository.js';
import { AssetJobRepository } from 'src/repositories/asset-job.repository.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { PartnerRepository } from 'src/repositories/partner.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { SearchRepository } from 'src/repositories/search.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { WebsocketRepository } from 'src/repositories/websocket.repository.js';
import { DB } from 'src/schema/index.js';
import { AssetService } from 'src/services/asset.service.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const real = [
  AccessRepository,
  AlbumRepository,
  AssetEditRepository,
  AssetJobRepository,
  AssetRepository,
  ClusterGroupRepository,
  ConfigRepository,
  DatabaseRepository,
  PartnerRepository,
  PersonRepository,
  SearchRepository,
  SystemMetadataRepository,
  UserRepository,
];

const setup = () => {
  const result = newMediumService(PersonService, {
    database: defaultDatabase,
    real,
    mock: [JobRepository, LoggingRepository, MachineLearningRepository, StorageRepository],
  });
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  result.ctx.getMock(JobRepository).queue.mockResolvedValue();
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
  return result;
};

const setupAssetService = () => {
  const result = newMediumService(AssetService, {
    database: defaultDatabase,
    real,
    mock: [EventRepository, JobRepository, LoggingRepository, StorageRepository, WebsocketRepository],
  });
  result.ctx.getMock(EventRepository).emit.mockResolvedValue();
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  result.ctx.getMock(WebsocketRepository).clientSend.mockReturnValue();
  return result;
};

type Context = ReturnType<typeof setup>['ctx'];

const EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)));

const newFace = async (
  ctx: Context,
  ownerId: string,
  personGroupId: string | null,
  visibility = AssetVisibility.Timeline,
) => {
  const { asset } = await ctx.newAsset({ ownerId, visibility });
  await ctx.newJobStatus({ assetId: asset.id });
  const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding: EMBEDDING }).execute();
  return { asset, face: assetFace };
};

const lock = (ctx: Context, assetId: string) =>
  ctx.database.updateTable('asset').set({ visibility: AssetVisibility.Locked }).where('id', '=', assetId).execute();

const getPerson = (ctx: Context, ownerId: string, personGroupId: string) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', ownerId)
    .where('personGroupId', '=', personGroupId)
    .executeTakeFirstOrThrow();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('faces of locked photos', () => {
  describe('when photos are moved into the Locked Folder', () => {
    it('removes their faces and embeddings and marks them as not face-analysed', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { asset, face } = await newFace(ctx, user.id, person.personGroupId);
      await lock(ctx, asset.id);

      await sut.onAssetLockAll({ assetIds: [asset.id], userId: user.id });

      await expect(ctx.database.selectFrom('asset_face').where('assetId', '=', asset.id).execute()).resolves.toEqual(
        [],
      );
      await expect(ctx.database.selectFrom('face_search').where('faceId', '=', face.id).execute()).resolves.toEqual([]);
      await expect(
        ctx.database
          .selectFrom('asset_job_status')
          .select('facesRecognizedAt')
          .where('assetId', '=', asset.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ facesRecognizedAt: null });
    });

    it('replaces a feature photo that came from a locked photo and deletes the old crop', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/person.jpg' });
      const { asset: lockedPhoto, face: lockedFace } = await newFace(ctx, user.id, person.personGroupId);
      const { face: visibleFace } = await newFace(ctx, user.id, person.personGroupId);
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: lockedFace.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();
      await lock(ctx, lockedPhoto.id);

      await sut.onAssetLockAll({ assetIds: [lockedPhoto.id], userId: user.id });

      await expect(getPerson(ctx, user.id, person.personGroupId)).resolves.toEqual({
        faceAssetId: visibleFace.id,
        thumbnailPath: '',
      });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/person.jpg');
      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
      ]);
    });

    it('is triggered by a bulk update to Locked', async () => {
      const { sut, ctx } = setupAssetService();
      const { user } = await ctx.newUser();
      const { asset } = await ctx.newAsset({ ownerId: user.id });

      await sut.updateAll(factory.auth({ user }), { ids: [asset.id], visibility: AssetVisibility.Locked });

      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('AssetLockAll', {
        assetIds: [asset.id],
        userId: user.id,
      });
    });

    it('is triggered by a single update to Locked', async () => {
      const { sut, ctx } = setupAssetService();
      const { user } = await ctx.newUser();
      const { asset } = await ctx.newAsset({ ownerId: user.id });

      await sut.update(factory.auth({ user, session: { hasElevatedPermission: true } }), asset.id, {
        visibility: AssetVisibility.Locked,
      });

      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('AssetLockAll', {
        assetIds: [asset.id],
        userId: user.id,
      });
    });
  });

  describe('when photos are moved out of the Locked Folder', () => {
    it('only reports the photos that were locked', async () => {
      const { sut, ctx } = setupAssetService();
      const { user } = await ctx.newUser();
      const { asset: locked } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const { asset: archived } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Archive });

      await sut.updateAll(factory.auth({ user, session: { hasElevatedPermission: true } }), {
        ids: [locked.id, archived.id],
        visibility: AssetVisibility.Timeline,
      });

      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('AssetUnlockAll', {
        assetIds: [locked.id],
        userId: user.id,
      });
    });

    it('queues face detection again', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { asset } = await ctx.newAsset({ ownerId: user.id });

      await sut.onAssetUnlockAll({ assetIds: [asset.id], userId: user.id });

      expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
        { name: JobName.AssetDetectFaces, data: { id: asset.id } },
      ]);
    });
  });

  describe('when photos are trashed', () => {
    it('replaces a feature photo that came from a trashed photo but keeps its faces', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/person.jpg' });
      const { asset: trashed, face: trashedFace } = await newFace(ctx, user.id, person.personGroupId);
      const { face: visibleFace } = await newFace(ctx, user.id, person.personGroupId);
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: trashedFace.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();
      await ctx.database.updateTable('asset').set({ deletedAt: new Date() }).where('id', '=', trashed.id).execute();

      await sut.onAssetTrashAll({ assetIds: [trashed.id], userId: user.id });

      await expect(getPerson(ctx, user.id, person.personGroupId)).resolves.toEqual({
        faceAssetId: visibleFace.id,
        thumbnailPath: '',
      });
      await expect(
        ctx.database.selectFrom('asset_face').select('id').where('id', '=', trashedFace.id).execute(),
      ).resolves.toEqual([{ id: trashedFace.id }]);
    });
  });

  describe('facial recognition', () => {
    it('does not return a face of a locked photo as a match', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { face } = await newFace(ctx, user.id, null, AssetVisibility.Locked);

      const matches = await ctx.get(SearchRepository).searchFaces({
        clusterGroupId: user.clusterGroupId,
        embedding: EMBEDDING,
        numResults: 10,
        maxDistance: 0.5,
      });

      expect(matches.map(({ id }) => id)).not.toContain(face.id);
    });

    it('does not assign a face of a locked photo to a person', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      await newFace(ctx, user.id, person.personGroupId);
      const { face } = await newFace(ctx, user.id, null, AssetVisibility.Locked);

      await expect(sut.handleRecognizeFaces({ id: face.id, deferred: true })).resolves.toBe(JobStatus.Skipped);

      await expect(
        ctx.database.selectFrom('asset_face').select('personGroupId').where('id', '=', face.id).executeTakeFirst(),
      ).resolves.toEqual({ personGroupId: null });
    });

    it('does not queue faces of locked photos for recognition', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { face: visible } = await newFace(ctx, user.id, null);
      const { face: locked } = await newFace(ctx, user.id, null, AssetVisibility.Locked);

      const ids: string[] = [];
      for await (const face of ctx.get(PersonRepository).getAllFaces({ clusterGroupId: user.clusterGroupId })) {
        ids.push(face.id);
      }

      expect(ids).toContain(visible.id);
      expect(ids).not.toContain(locked.id);
    });
  });

  describe('createFace', () => {
    it('rejects a manual face on a locked photo', async () => {
      const { sut, ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { asset } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
      const auth = factory.auth({ user, session: { hasElevatedPermission: true } });

      await expect(
        sut.createFace(auth, {
          assetId: asset.id,
          personId: person.personGroupId,
          imageWidth: 100,
          imageHeight: 100,
          x: 10,
          y: 10,
          width: 20,
          height: 20,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('person thumbnail generation', () => {
    it('refuses to crop a feature face from a locked photo', async () => {
      const { ctx } = setup();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { face } = await newFace(ctx, user.id, person.personGroupId, AssetVisibility.Locked);
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: face.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();

      await expect(
        ctx.get(PersonRepository).getDataForThumbnailGenerationJob({
          ownerId: user.id,
          personGroupId: person.personGroupId,
        }),
      ).resolves.toBeUndefined();
    });

    it("refuses to crop a feature face from another user's photo", async () => {
      const { ctx } = setup();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person } = await ctx.newPerson({ ownerId: ann.id });
      const { face } = await newFace(ctx, bob.id, person.personGroupId);
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: face.id })
        .where('personGroupId', '=', person.personGroupId)
        .execute();

      await expect(
        ctx
          .get(PersonRepository)
          .getDataForThumbnailGenerationJob({ ownerId: ann.id, personGroupId: person.personGroupId }),
      ).resolves.toBeUndefined();
    });
  });
});
