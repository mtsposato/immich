import { Kysely } from 'kysely';
import { AssetVisibility, JobName } from 'src/enum.js';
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
import { MediumTestContext, newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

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
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
  return result;
};

const setupMediaService = () => {
  const result = newMediumService(MediaService, {
    database: defaultDatabase,
    real: realRepositories,
    mock: [JobRepository, LoggingRepository, StorageRepository],
  });
  result.ctx.getMock(StorageRepository).unlink.mockResolvedValue();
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

type Context = MediumTestContext;

const newFace = async (
  ctx: Context,
  personGroupId: string | null,
  asset: { ownerId: string; visibility?: AssetVisibility; deletedAt?: Date },
) => {
  const { asset: photo } = await ctx.newAsset(asset);
  const { assetFace } = await ctx.newAssetFace({ assetId: photo.id, personGroupId });
  return { photo, face: assetFace };
};

const setFeatureFace = (ctx: Context, person: { ownerId: string; personGroupId: string }, faceId: string) =>
  ctx.database
    .updateTable('person')
    .set({ faceAssetId: faceId })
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

const getFace = (ctx: Context, id: string) =>
  ctx.database.selectFrom('asset_face').select(['personGroupId']).where('id', '=', id).executeTakeFirst();

const queuedThumbnailJobs = (ctx: Context) =>
  ctx
    .getMock(JobRepository)
    .queueAll.mock.calls.flatMap(([jobs]) => jobs)
    .filter((job) => job.name === JobName.PersonGenerateThumbnail)
    .map((job) => job.data);

const lock = (ctx: Context, assetId: string) =>
  ctx.database.updateTable('asset').set({ visibility: AssetVisibility.Locked }).where('id', '=', assetId).execute();

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('person feature photo cleanup', () => {
  describe('when photos are moved to the Locked Folder', () => {
    it('removes their faces and marks them for face detection again', async () => {
      const { sut, ctx } = setupPersonService();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id });
      const { photo, face } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await ctx.newJobStatus({ assetId: photo.id });
      await lock(ctx, photo.id);

      await sut.onAssetsLock({ assetIds: [photo.id], userId: user.id });

      await expect(getFace(ctx, face.id)).resolves.toBeUndefined();
      await expect(
        ctx.database
          .selectFrom('asset_job_status')
          .select('facesRecognizedAt')
          .where('assetId', '=', photo.id)
          .executeTakeFirstOrThrow(),
      ).resolves.toEqual({ facesRecognizedAt: null });
    });

    it('replaces a feature photo cut from a locked photo and deletes the old crop', async () => {
      const { sut, ctx } = setupPersonService();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/locked-crop.jpeg' });
      const { photo: lockedPhoto, face: lockedFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, lockedFace.id);
      await lock(ctx, lockedPhoto.id);

      await sut.onAssetsLock({ assetIds: [lockedPhoto.id], userId: user.id });

      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/locked-crop.jpeg');
      expect(queuedThumbnailJobs(ctx)).toEqual([{ ownerId: user.id, personGroupId: person.personGroupId }]);
    });

    it("clears another member's person that showed a crop of the locked photo", async () => {
      const { sut, ctx } = setupPersonService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbs/ann-carla.jpeg' });
      const { photo: bobsPhoto, face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);
      await lock(ctx, bobsPhoto.id);

      await sut.onAssetsLock({ assetIds: [bobsPhoto.id], userId: bob.id });

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/ann-carla.jpeg');
    });
  });

  describe('when photos are trashed', () => {
    it('replaces a feature photo cut from a trashed photo', async () => {
      const { sut, ctx } = setupPersonService();
      const { user } = await ctx.newUser();
      const { person } = await ctx.newPerson({ ownerId: user.id, thumbnailPath: '/thumbs/trashed-crop.jpeg' });
      const { photo: trashedPhoto, face: trashedFace } = await newFace(ctx, person.personGroupId, {
        ownerId: user.id,
      });
      const { face: visibleFace } = await newFace(ctx, person.personGroupId, { ownerId: user.id });
      await setFeatureFace(ctx, person, trashedFace.id);
      await ctx.database
        .updateTable('asset')
        .set({ deletedAt: new Date() })
        .where('id', '=', trashedPhoto.id)
        .execute();

      await sut.onAssetsTrash({ assetIds: [trashedPhoto.id], userId: user.id });

      await expect(getPerson(ctx, person)).resolves.toEqual({ faceAssetId: visibleFace.id, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/trashed-crop.jpeg');
    });
  });

  describe('when feature photos are reset', () => {
    it("deletes the old crops and picks a face from the owner's own photos", async () => {
      const { sut, ctx } = setupPersonService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '' });
      await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      const { face: annsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });

      await sut.onFeaturePhotosReset({
        people: [{ ownerId: ann.id, personGroupId: annCarla.personGroupId, thumbnailPath: '/thumbs/ann-carla.jpeg' }],
      });

      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/ann-carla.jpeg');
      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: annsFace.id, thumbnailPath: '' });
      expect(queuedThumbnailJobs(ctx)).toEqual([{ ownerId: ann.id, personGroupId: annCarla.personGroupId }]);
    });
  });

  describe('when a person thumbnail is generated', () => {
    it('clears the feature photo and deletes the old crop when the owner has no eligible face', async () => {
      const { sut, ctx } = setupMediaService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbs/ann-carla.jpeg' });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id, visibility: AssetVisibility.Locked });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.handleGeneratePersonThumbnail({ ownerId: ann.id, personGroupId: annCarla.personGroupId });

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(StorageRepository).unlink).toHaveBeenCalledWith('/thumbs/ann-carla.jpeg');
    });
  });

  describe('feature photo eligibility', () => {
    it.each([
      { case: "another member's photo", owner: 'bob', asset: {} },
      { case: 'a locked photo', owner: 'ann', asset: { visibility: AssetVisibility.Locked } },
      { case: 'a trashed photo', owner: 'ann', asset: { deletedAt: new Date() } },
    ])('does not generate a person thumbnail from $case', async ({ owner, asset }) => {
      const { ctx } = setupPersonService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const ownerId = owner === 'ann' ? ann.id : bob.id;
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { face } = await newFace(ctx, annCarla.personGroupId, { ownerId, ...asset });
      await setFeatureFace(ctx, annCarla, face.id);

      await expect(
        ctx.get(PersonRepository).getDataForThumbnailGenerationJob({
          ownerId: ann.id,
          personGroupId: annCarla.personGroupId,
        }),
      ).resolves.toBeUndefined();
    });

    it("generates a person thumbnail from the owner's own visible photo", async () => {
      const { ctx } = setupPersonService();
      const { user: ann } = await ctx.newUser();
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { photo, face } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });
      await setFeatureFace(ctx, annCarla, face.id);

      await expect(
        ctx.get(PersonRepository).getDataForThumbnailGenerationJob({
          ownerId: ann.id,
          personGroupId: annCarla.personGroupId,
        }),
      ).resolves.toEqual(expect.objectContaining({ originalPath: photo.originalPath }));
    });

    it.each([
      { case: "another member's photo", owner: 'bob', asset: {} },
      { case: 'a locked photo', owner: 'ann', asset: { visibility: AssetVisibility.Locked } },
      { case: 'a trashed photo', owner: 'ann', asset: { deletedAt: new Date() } },
    ])('does not let the owner choose a face from $case as feature photo', async ({ owner, asset }) => {
      const { ctx } = setupPersonService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const ownerId = owner === 'ann' ? ann.id : bob.id;
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      const { photo } = await newFace(ctx, annCarla.personGroupId, { ownerId, ...asset });

      await expect(
        ctx.get(PersonRepository).getForFeatureFaceUpdate({
          ownerId: ann.id,
          personGroupId: annCarla.personGroupId,
          assetId: photo.id,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('when a member leaves the cluster group', () => {
    it("resets the remaining member's person and asks for its old crop to be deleted", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbs/ann-carla.jpeg' });
      await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeaturePhotosReset', {
        people: [{ ownerId: ann.id, personGroupId: annCarla.personGroupId, thumbnailPath: '/thumbs/ann-carla.jpeg' }],
      });
    });

    it("removes the leaver's faces from a group the leaver no longer has a person in", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id, thumbnailPath: '/thumbs/ann-carla.jpeg' });
      const { face: bobsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: bob.id });
      await setFeatureFace(ctx, annCarla, bobsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(getFace(ctx, bobsFace.id)).resolves.toEqual({ personGroupId: null });
      await expect(getPerson(ctx, annCarla)).resolves.toEqual({ faceAssetId: null, thumbnailPath: '' });
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeaturePhotosReset', {
        people: [{ ownerId: ann.id, personGroupId: annCarla.personGroupId, thumbnailPath: '/thumbs/ann-carla.jpeg' }],
      });
    });

    it("resets the leaver's person that showed a remaining member's face", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      await ctx.newPerson({
        ownerId: bob.id,
        personGroupId: annCarla.personGroupId,
        thumbnailPath: '/thumbs/bob.jpeg',
      });
      const { face: annsFace } = await newFace(ctx, annCarla.personGroupId, { ownerId: ann.id });
      await setFeatureFace(ctx, { ownerId: bob.id, personGroupId: annCarla.personGroupId }, annsFace.id);

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      const bobsPeople = await ctx.database
        .selectFrom('person')
        .select(['personGroupId', 'faceAssetId', 'thumbnailPath'])
        .where('ownerId', '=', bob.id)
        .execute();
      expect(bobsPeople).toEqual([
        { personGroupId: expect.not.stringMatching(annCarla.personGroupId), faceAssetId: null, thumbnailPath: '' },
      ]);
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeaturePhotosReset', {
        people: [{ ownerId: bob.id, personGroupId: bobsPeople[0].personGroupId, thumbnailPath: '/thumbs/bob.jpeg' }],
      });
    });

    it("removes a remaining member's faces from a group that moves with the leaver", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: bobsCarla } = await ctx.newPerson({ ownerId: bob.id });
      const { face: annsFace } = await newFace(ctx, bobsCarla.personGroupId, { ownerId: ann.id });

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      await expect(getFace(ctx, annsFace.id)).resolves.toEqual({ personGroupId: null });
    });
  });

  describe('when a user joins another cluster group', () => {
    it("resets the joining user's person that showed a face of their former group", async () => {
      const { sut, ctx } = setupClusterGroupService();
      const { user: ann } = await ctx.newUser();
      const { user: carol } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: carol.clusterGroupId });
      const { person: carolsDan } = await ctx.newPerson({ ownerId: carol.id });
      await ctx.newPerson({
        ownerId: bob.id,
        personGroupId: carolsDan.personGroupId,
        thumbnailPath: '/thumbs/bob.jpeg',
      });
      const { face: carolsFace } = await newFace(ctx, carolsDan.personGroupId, { ownerId: carol.id });
      await setFeatureFace(ctx, { ownerId: bob.id, personGroupId: carolsDan.personGroupId }, carolsFace.id);
      const { value: request } = await sut.createRequest(factory.auth({ user: ann }), ann.clusterGroupId, {
        userId: bob.id,
      });

      await sut.acceptRequest(factory.auth({ user: bob }), request.id);

      const [bobsDan] = await ctx.database
        .selectFrom('person')
        .select(['personGroupId', 'faceAssetId', 'thumbnailPath'])
        .where('ownerId', '=', bob.id)
        .execute();
      expect(bobsDan).toEqual(expect.objectContaining({ faceAssetId: null, thumbnailPath: '' }));
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeaturePhotosReset', {
        people: [{ ownerId: bob.id, personGroupId: bobsDan.personGroupId, thumbnailPath: '/thumbs/bob.jpeg' }],
      });
    });
  });
});
