import { BadRequestException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { AssetVisibility, JobName } from 'src/enum.js';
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
import { up as removeFacesOfLockedAssetsAndIneligibleFeatureFaces } from 'src/schema/migrations/1797627859458-RemoveFacesOfLockedAssetsAndIneligibleFeatureFaces.js';
import { PersonService } from 'src/services/person.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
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

const newAnalysedPhoto = async (ctx: Context, ownerId: string, personGroupId: string) => {
  const { asset } = await ctx.newAsset({ ownerId });
  await ctx.newJobStatus({ assetId: asset.id });
  const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding: EMBEDDING }).execute();
  return { asset, face: assetFace };
};

const setVisibility = (ctx: Context, assetId: string, visibility: AssetVisibility) =>
  ctx.database.updateTable('asset').set({ visibility }).where('id', '=', assetId).execute();

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceId: string) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId: faceId, thumbnailPath: `/thumbs/${person.personGroupId}.jpeg` })
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .execute();

const personRow = (ctx: Context, person: { ownerId: string; personGroupId: string }) =>
  ctx.database
    .selectFrom('person')
    .select(['faceAssetId', 'thumbnailPath'])
    .where('ownerId', '=', person.ownerId)
    .where('personGroupId', '=', person.personGroupId)
    .executeTakeFirstOrThrow();

const facesOf = (ctx: Context, assetId: string) =>
  ctx.database.selectFrom('asset_face').select('id').where('assetId', '=', assetId).execute();

const facesRecognizedAt = async (ctx: Context, assetId: string) => {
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

describe('faces of photos moved to the locked folder after analysis', () => {
  it('deletes the faces and embeddings, records the deletion for sync and marks the photo as not analysed', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { asset, face } = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    await setVisibility(ctx, asset.id, AssetVisibility.Locked);

    await sut.onAssetsLock({ assetIds: [asset.id], userId: user.id });

    await expect(facesOf(ctx, asset.id)).resolves.toEqual([]);
    await expect(ctx.database.selectFrom('face_search').where('faceId', '=', face.id).execute()).resolves.toEqual([]);
    await expect(
      ctx.database.selectFrom('asset_face_audit').select('assetFaceId').where('assetFaceId', '=', face.id).execute(),
    ).resolves.toEqual([{ assetFaceId: face.id }]);
    await expect(facesRecognizedAt(ctx, asset.id)).resolves.toBeNull();
  });

  it('replaces a feature photo that came from the locked photo and removes the old crop', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const locked = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    const visible = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    await setFeatureFace(ctx, person, locked.face.id);
    await setVisibility(ctx, locked.asset.id, AssetVisibility.Locked);

    await sut.onAssetsLock({ assetIds: [locked.asset.id], userId: user.id });

    await expect(personRow(ctx, person)).resolves.toEqual({ faceAssetId: visible.face.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${person.personGroupId}.jpeg`);
    expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
      { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
    ]);
  });

  it('leaves faces of photos that are not locked alone', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { asset, face } = await newAnalysedPhoto(ctx, user.id, person.personGroupId);

    await sut.onAssetsLock({ assetIds: [asset.id], userId: user.id });

    await expect(facesOf(ctx, asset.id)).resolves.toEqual([{ id: face.id }]);
  });

  it('does not use faces of a locked photo to recognise other faces', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const locked = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    const visible = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    await setVisibility(ctx, locked.asset.id, AssetVisibility.Locked);

    const matches = await ctx.get(SearchRepository).searchFaces({
      clusterGroupId: user.clusterGroupId,
      embedding: EMBEDDING,
      numResults: 10,
      maxDistance: 0.5,
    });

    expect(matches.map(({ id }) => id)).toEqual([visible.face.id]);
  });

  it('does not queue faces of a locked photo for recognition', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { asset } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Locked });
    await ctx.database.insertInto('asset_face').values({ assetId: asset.id }).execute();

    const faces: unknown[] = await Array.fromAsync(ctx.get(PersonRepository).getAllFaces({ personGroupId: null }));

    expect(faces).not.toContainEqual(expect.objectContaining({ assetId: asset.id }));
  });
});

describe('nightly person cleanup', () => {
  it('removes faces of locked photos and feature photos taken from another member', async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
    const bobs = await newAnalysedPhoto(ctx, bob.id, annCarla.personGroupId);
    const anns = await newAnalysedPhoto(ctx, ann.id, annCarla.personGroupId);
    const annsLocked = await newAnalysedPhoto(ctx, ann.id, annCarla.personGroupId);
    await setFeatureFace(ctx, annCarla, bobs.face.id);
    await setVisibility(ctx, annsLocked.asset.id, AssetVisibility.Locked);

    await sut.handlePersonCleanup();

    await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: anns.face.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith(`/thumbs/${annCarla.personGroupId}.jpeg`);
    await expect(facesOf(ctx, annsLocked.asset.id)).resolves.toEqual([]);
    await expect(facesOf(ctx, bobs.asset.id)).resolves.toEqual([{ id: bobs.face.id }]);
  });
});

describe('feature photos of trashed photos', () => {
  it('replaces a feature photo whose photo is moved to the trash', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const trashed = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    const visible = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    await setFeatureFace(ctx, person, trashed.face.id);
    await ctx.database.updateTable('asset').set({ deletedAt: new Date() }).where('id', '=', trashed.asset.id).execute();

    await sut.onAssetsTrash({ assetIds: [trashed.asset.id], userId: user.id });

    await expect(personRow(ctx, person)).resolves.toEqual({ faceAssetId: visible.face.id, thumbnailPath: '' });
    await expect(facesOf(ctx, trashed.asset.id)).resolves.toEqual([{ id: trashed.face.id }]);
  });
});

describe('choosing a feature photo by hand', () => {
  it("rejects a face from another member's photo the user can read", async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
    const bobs = await newAnalysedPhoto(ctx, bob.id, annCarla.personGroupId);
    await ctx.newPartner({ sharedById: bob.id, sharedWithId: ann.id });

    await expect(
      sut.update(factory.auth({ user: ann }), annCarla.personGroupId, { featureFaceAssetId: bobs.asset.id }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(personRow(ctx, annCarla)).resolves.toEqual(expect.objectContaining({ faceAssetId: null }));
  });

  it('rejects a face from an own locked photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const locked = await newAnalysedPhoto(ctx, user.id, person.personGroupId);
    await setVisibility(ctx, locked.asset.id, AssetVisibility.Locked);

    await expect(
      sut.update(factory.auth({ user, session: { hasElevatedPermission: true } }), person.personGroupId, {
        featureFaceAssetId: locked.asset.id,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('person thumbnail generation', () => {
  it("does not return crop data for a feature face on another member's photo", async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    const bobs = await newAnalysedPhoto(ctx, bob.id, annCarla.personGroupId);
    await setFeatureFace(ctx, annCarla, bobs.face.id);

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(annCarla)).resolves.toBeUndefined();
  });
});

describe('upgrade migration', () => {
  it('clears ineligible feature photos and removes faces of locked photos', async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    const { person: annDave } = await ctx.newPerson({ ownerId: ann.id });
    const bobs = await newAnalysedPhoto(ctx, bob.id, annCarla.personGroupId);
    const anns = await newAnalysedPhoto(ctx, ann.id, annDave.personGroupId);
    const annsLocked = await newAnalysedPhoto(ctx, ann.id, annDave.personGroupId);
    await setFeatureFace(ctx, annCarla, bobs.face.id);
    await setFeatureFace(ctx, annDave, anns.face.id);
    await setVisibility(ctx, annsLocked.asset.id, AssetVisibility.Locked);

    await removeFacesOfLockedAssetsAndIneligibleFeatureFaces(ctx.database);

    await expect(personRow(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
    await expect(personRow(ctx, annDave)).resolves.toEqual({
      faceAssetId: anns.face.id,
      thumbnailPath: `/thumbs/${annDave.personGroupId}.jpeg`,
    });
    await expect(facesOf(ctx, annsLocked.asset.id)).resolves.toEqual([]);
    await expect(facesOf(ctx, anns.asset.id)).resolves.toEqual([{ id: anns.face.id }]);
    await expect(facesRecognizedAt(ctx, annsLocked.asset.id)).resolves.toBeNull();
  });
});
