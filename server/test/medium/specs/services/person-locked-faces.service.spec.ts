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

const EMBEDDING = JSON.stringify(Array.from({ length: 512 }, (_, i) => (i === 1 ? 1 : 0)));

const newFace = async (
  ctx: Context,
  personGroupId: string,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding: EMBEDDING }).execute();
  return { photo, face: assetFace };
};

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceAssetId: string) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId })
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

const lock = (ctx: Context, assetId: string) =>
  ctx.get(AssetRepository).updateAll([assetId], { visibility: AssetVisibility.Locked });

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('moving a photo into the Locked Folder', () => {
  it('removes its faces and embeddings, and the deletion is synced', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await ctx.newJobStatus({ assetId: photo.id });
    await lock(ctx, photo.id);

    await sut.onAssetLockAll({ assetIds: [photo.id], userId: user.id });

    await expect(
      ctx.database.selectFrom('asset_face').where('id', '=', face.id).executeTakeFirst(),
    ).resolves.toBeUndefined();
    await expect(
      ctx.database.selectFrom('face_search').where('faceId', '=', face.id).executeTakeFirst(),
    ).resolves.toBeUndefined();
    await expect(
      ctx.database.selectFrom('asset_face_audit').select('assetFaceId').where('assetFaceId', '=', face.id).execute(),
    ).resolves.toEqual([{ assetFaceId: face.id }]);
  });

  it('marks it for face detection again, so it is analysed after leaving the Locked Folder', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { photo } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await ctx.newJobStatus({ assetId: photo.id });
    await lock(ctx, photo.id);

    await sut.onAssetLockAll({ assetIds: [photo.id], userId: user.id });

    await expect(
      ctx.database
        .selectFrom('asset_job_status')
        .select('facesRecognizedAt')
        .where('assetId', '=', photo.id)
        .executeTakeFirstOrThrow(),
    ).resolves.toEqual({ facesRecognizedAt: null });
  });

  it('keeps the marker of a face the user deleted, so it is not detected again after unlocking', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { asset: photo } = await ctx.newAsset({ ownerId: user.id });
    const { assetFace: marker } = await ctx.newAssetFace({ assetId: photo.id, deletedAt: new Date() });
    await lock(ctx, photo.id);

    await sut.onAssetLockAll({ assetIds: [photo.id], userId: user.id });

    await expect(
      ctx.database.selectFrom('asset_face').select('id').where('id', '=', marker.id).executeTakeFirst(),
    ).resolves.toEqual({ id: marker.id });
  });

  it('replaces a feature photo that came from it and deletes the old crop', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/crop-of-locked-photo.jpeg' });
    const { photo, face: lockedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await setFeatureFace(ctx, person, lockedFace.id);
    await lock(ctx, photo.id);

    await sut.onAssetLockAll({ assetIds: [photo.id], userId: user.id });

    await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/crop-of-locked-photo.jpeg');
    expect(ctx.getMock(JobRepository).queueAll).toHaveBeenCalledWith([
      { name: JobName.PersonGenerateThumbnail, data: { ownerId: user.id, personGroupId: person.personGroupId } },
    ]);
  });

  it('does not touch faces of other photos', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { photo } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    const { face: otherFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await lock(ctx, photo.id);

    await sut.onAssetLockAll({ assetIds: [photo.id], userId: user.id });

    await expect(
      ctx.database.selectFrom('asset_face').select('personGroupId').where('id', '=', otherFace.id).executeTakeFirst(),
    ).resolves.toEqual({ personGroupId: person.personGroupId });
  });
});

describe('a face of a locked photo', () => {
  it('is not a match candidate for facial recognition', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { face: lockedFace } = await newFace(ctx, person.personGroupId, {
      ownerId: user.id,
      visibility: AssetVisibility.Locked,
    });
    const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });

    const matches = await ctx.get(SearchRepository).searchFaces({
      clusterGroupId: user.clusterGroupId,
      embedding: EMBEDDING,
      numResults: 10,
      maxDistance: 0.5,
    });

    const ids = matches.map(({ id }) => id);
    expect(ids).toContain(visibleFace.id);
    expect(ids).not.toContain(lockedFace.id);
  });

  it('cannot be chosen manually as a feature photo', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { photo } = await newFace(ctx, person.personGroupId, {
      ownerId: user.id,
      visibility: AssetVisibility.Locked,
    });

    await expect(
      ctx.get(PersonRepository).getForFeatureFaceUpdate({
        ownerId: user.id,
        personGroupId: person.personGroupId,
        assetId: photo.id,
      }),
    ).resolves.toBeUndefined();
  });
});

describe('person thumbnail generation', () => {
  it('has no data for a feature face on another member photo, so no crop is written', async () => {
    const { ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
    const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
    await setFeatureFace(ctx, annCarla, bobsFace.id);

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(annCarla)).resolves.toBeUndefined();
  });

  it('has no data for a feature face on a locked or trashed photo', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person: lockedPerson } = await ctx.newPerson({ ownerId: user.id });
    const { person: trashedPerson } = await ctx.newPerson({ ownerId: user.id });
    const { face: lockedFace } = await newFace(ctx, lockedPerson.personGroupId, { ownerId: user.id });
    const { face: trashedFace } = await newFace(ctx, trashedPerson.personGroupId, {
      ownerId: user.id,
      deletedAt: new Date(),
    });
    await setFeatureFace(ctx, lockedPerson, lockedFace.id);
    await setFeatureFace(ctx, trashedPerson, trashedFace.id);
    await lock(ctx, lockedFace.assetId);

    const repository = ctx.get(PersonRepository);
    await expect(repository.getDataForThumbnailGenerationJob(lockedPerson)).resolves.toBeUndefined();
    await expect(repository.getDataForThumbnailGenerationJob(trashedPerson)).resolves.toBeUndefined();
  });

  it('control: has data for a feature face on the owner own archived photo', async () => {
    const { ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id });
    const { face } = await newFace(ctx, person.personGroupId, {
      ownerId: user.id,
      visibility: AssetVisibility.Archive,
    });
    await setFeatureFace(ctx, person, face.id);

    await expect(ctx.get(PersonRepository).getDataForThumbnailGenerationJob(person)).resolves.toBeDefined();
  });
});

describe('the person cleanup job repairs existing data', () => {
  it("replaces a feature photo that shows another member's photo", async () => {
    const { sut, ctx } = setup();
    const { user: ann } = await ctx.newUser();
    const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
    const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/ann-carla.jpeg' });
    const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
    const { face: annsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });
    await setFeatureFace(ctx, annCarla, bobsFace.id);

    await sut.handlePersonCleanup();

    await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/ann-carla.jpeg');
  });

  it('replaces a feature photo from a trashed photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/trashed.jpeg' });
    const { face: trashedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id, deletedAt: new Date() });
    const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await setFeatureFace(ctx, person, trashedFace.id);

    await sut.handlePersonCleanup();

    await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
  });

  it('removes faces of photos that were locked before this fix and replaces their feature photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/locked.jpeg' });
    const { photo, face: lockedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
    await setFeatureFace(ctx, person, lockedFace.id);
    await lock(ctx, photo.id);

    await sut.handlePersonCleanup();

    await expect(
      ctx.database.selectFrom('asset_face').where('id', '=', lockedFace.id).executeTakeFirst(),
    ).resolves.toBeUndefined();
    await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
    expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/locked.jpeg');
  });

  it('control: keeps a valid feature photo from the owner own archived photo', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/archived.jpeg' });
    const { face } = await newFace(ctx, person.personGroupId, {
      ownerId: user.id,
      visibility: AssetVisibility.Archive,
    });
    await setFeatureFace(ctx, person, face.id);

    await sut.handlePersonCleanup();

    await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: face.id, thumbnailPath: '/archived.jpeg' });
    expect(ctx.getMock(StorageRepository).unlink).not.toHaveBeenCalledWith('/archived.jpeg');
  });
});
