import { NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { AssetFileType, AssetVisibility, JobStatus } from 'src/enum.js';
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
import { SearchRepository } from 'src/repositories/search.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory, newEmbedding } from 'test/small.factory.js';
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

const setupClusterGroupService = () => {
  const result = newMediumService(ClusterGroupService, {
    database: defaultDatabase,
    real: [AccessRepository, ClusterGroupRepository, PersonRepository, UserRepository],
    mock: [EventRepository, LoggingRepository],
  });
  result.ctx.getMock(EventRepository).emit.mockResolvedValue();
  return result;
};

const newFace = async (
  ctx: Context,
  personGroupId: string | null,
  asset: { ownerId: string; visibility?: AssetVisibility },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  return { photo, face: assetFace };
};

const personRow = (ctx: Context, { ownerId, personGroupId }: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', ownerId)
    .where('personGroupId', '=', personGroupId)
    .executeTakeFirstOrThrow();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('feature faces of locked, trashed or foreign photos', () => {
  it('replaces the feature photo and deletes its thumbnail when the photo is locked', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbnails/person.jpeg' });
    const locked = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    const visible = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await ctx.get(PersonRepository).update({ ...person, faceAssetId: locked.face.id });
    await ctx.get(AssetRepository).update({ id: locked.photo.id, visibility: AssetVisibility.Locked });

    await sut.onAssetsLock({ assetIds: [locked.photo.id], userId: user.id });

    await expect(personRow(ctx, person)).resolves.toEqual({ faceAssetId: visible.face.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbnails/person.jpeg');
  });

  it('removes the feature photo when the trashed photo held the only face', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbnails/person.jpeg' });
    const trashed = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await ctx.get(PersonRepository).update({ ...person, faceAssetId: trashed.face.id });
    await ctx.get(AssetRepository).update({ id: trashed.photo.id, deletedAt: new Date() });

    await sut.onAssetsTrash({ assetIds: [trashed.photo.id], userId: user.id });

    await expect(personRow(ctx, person)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbnails/person.jpeg');
  });

  it('does not serve a thumbnail cut from a locked photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbnails/person.jpeg' });
    const locked = await newFace(ctx, person.personGroupId, { ownerId: user.id, visibility: AssetVisibility.Locked });
    await ctx.get(PersonRepository).update({ ...person, faceAssetId: locked.face.id });

    await expect(sut.getThumbnail(factory.auth({ user }), person.personGroupId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("does not cut a thumbnail from another member's photo", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person } = await ctx.newPerson({ ownerId: ann.id });
    const bobs = await newFace(ctx, person.personGroupId, { ownerId: bob.id });
    await ctx.get(PersonRepository).update({ ...person, faceAssetId: bobs.face.id });

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(person)).resolves.toBeUndefined();
  });

  it("clears every feature photo cut from another member's photo in the nightly sweep", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbnails/ann.jpeg' });
    const bobs = await newFace(ctx, person.personGroupId, { ownerId: bob.id });
    await ctx.get(PersonRepository).update({ ...person, faceAssetId: bobs.face.id });

    const stale = await ctx.get(PersonRepository).resetIneligibleFeatureFaces();

    expect(stale).toContainEqual({
      ownerId: ann.id,
      personGroupId: person.personGroupId,
      thumbnailPath: '/thumbnails/ann.jpeg',
    });
    await expect(personRow(ctx, person)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
  });

  it('does not use faces of locked photos as match candidates', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const embedding = newEmbedding();
    const visible = await newFace(ctx, null, { ownerId: user.id });
    const locked = await newFace(ctx, null, { ownerId: user.id, visibility: AssetVisibility.Locked });
    await ctx.database
      .insertInto('face_search')
      .values([
        { faceId: visible.face.id, embedding },
        { faceId: locked.face.id, embedding },
      ])
      .execute();

    const matches = await ctx.get(SearchRepository).searchFaces({
      clusterGroupId: user.clusterGroupId,
      embedding,
      maxDistance: 0.5,
      numResults: 10,
    });

    expect(matches.map(({ id }) => id)).toEqual([visible.face.id]);
  });

  it('does not recognize a face of a locked photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const locked = await newFace(ctx, null, { ownerId: user.id, visibility: AssetVisibility.Locked });
    await ctx.database
      .insertInto('face_search')
      .values({ faceId: locked.face.id, embedding: newEmbedding() })
      .execute();

    await expect(sut.handleRecognizeFaces({ id: locked.face.id })).resolves.toBe(JobStatus.Skipped);
  });

  it("rejects a manually chosen feature photo from the owner's locked photo", async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const locked = await newFace(ctx, person.personGroupId, { ownerId: user.id, visibility: AssetVisibility.Locked });

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({ ...person, assetId: locked.photo.id }),
    ).resolves.toBeUndefined();
  });

  it("rejects a manually chosen feature photo from another user's photo", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person } = await ctx.newPerson({ ownerId: ann.id });
    const bobs = await newFace(ctx, person.personGroupId, { ownerId: bob.id });

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({ ...person, assetId: bobs.photo.id }),
    ).resolves.toBeUndefined();
  });

  it("accepts a manually chosen feature photo from the owner's own visible photo", async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const own = await newFace(ctx, person.personGroupId, { ownerId: user.id });

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({ ...person, assetId: own.photo.id }),
    ).resolves.toEqual({ id: own.face.id });
  });

  it("reports the leaver's people under their new group so they get a new feature photo", async () => {
    const { sut, ctx } = setupClusterGroupService();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    const { person: bobCarla } = await ctx.newPerson({
      ownerId: bob.id,
      personGroupId: annCarla.personGroupId,
      thumbnailPath: '/thumbnails/bob.jpeg',
    });
    const { asset: annsPhoto } = await ctx.newAsset({ ownerId: ann.id });
    const { assetFace: annsFace } = await ctx.newAssetFace({
      assetId: annsPhoto.id,
      personGroupId: annCarla.personGroupId,
    });
    await ctx.get(PersonRepository).update({ ...bobCarla, faceAssetId: annsFace.id });

    await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

    const { personGroupId: newGroupId } = await ctx.database
      .selectFrom('person')
      .select('personGroupId')
      .where('ownerId', '=', bob.id)
      .executeTakeFirstOrThrow();
    expect(newGroupId).not.toBe(annCarla.personGroupId);
    expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFaceReset', {
      people: [{ ownerId: bob.id, personGroupId: newGroupId, thumbnailPath: '/thumbnails/bob.jpeg' }],
    });
  });

  it('restores the embedding of a kept face when an unlocked photo is analysed again', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const photo = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await ctx.newExif({ assetId: photo.photo.id, description: '' });
    await ctx.newAssetFile({ assetId: photo.photo.id, type: AssetFileType.Preview, path: '/preview.jpg' });
    await ctx.newJobStatus({ assetId: photo.photo.id });
    await ctx.database.insertInto('face_search').values({ faceId: photo.face.id, embedding: newEmbedding() }).execute();

    await ctx.get(AssetRepository).update({ id: photo.photo.id, visibility: AssetVisibility.Locked });
    const embeddingsWhileLocked = await ctx.database
      .selectFrom('face_search')
      .select('faceId')
      .where('faceId', '=', photo.face.id)
      .execute();
    expect(embeddingsWhileLocked).toEqual([]);

    await ctx.get(AssetRepository).update({ id: photo.photo.id, visibility: AssetVisibility.Timeline });
    ctx.getMock(MachineLearningRepository).detectFaces.mockResolvedValue({
      imageHeight: 10,
      imageWidth: 10,
      faces: [{ boundingBox: { x1: 0, y1: 0, x2: 1, y2: 1 }, embedding: newEmbedding(), score: 0.9 }],
    });

    await expect(sut.handleDetectFaces({ id: photo.photo.id })).resolves.toBe(JobStatus.Success);

    const faces = await ctx.database
      .selectFrom('asset_face')
      .innerJoin('face_search', 'face_search.faceId', 'asset_face.id')
      .select(['asset_face.id', 'asset_face.personGroupId'])
      .where('asset_face.assetId', '=', photo.photo.id)
      .execute();
    expect(faces).toEqual([{ id: photo.face.id, personGroupId: person.personGroupId }]);
  });
});
