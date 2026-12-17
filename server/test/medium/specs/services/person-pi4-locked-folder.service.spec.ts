import { Kysely } from 'kysely';
import { AssetFileType, AssetVisibility, JobName, JobStatus } from 'src/enum.js';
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

// PI4 - Locked Folder photos must not be face-analysed.
// The Locked Folder is PIN-protected, so no biometric data may be derived from its photos.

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

type Context = ReturnType<typeof setup>['ctx'];

const setupWithJobs = () => {
  const result = setup();
  result.ctx.getMock(JobRepository).queueAll.mockResolvedValue();
  result.ctx.getMock(JobRepository).queue.mockResolvedValue();
  return result;
};

/** An asset with a preview, ready for face detection. */
const newPhoto = async (ctx: Context, ownerId: string, visibility: AssetVisibility) => {
  const { asset } = await ctx.newAsset({ ownerId, visibility });
  await ctx.newExif({ assetId: asset.id, description: '' });
  await ctx.newAssetFile({ assetId: asset.id, type: AssetFileType.Preview, path: `/preview/${asset.id}.jpg` });
  await ctx.newJobStatus({ assetId: asset.id });
  // not face-analysed yet
  await ctx.database
    .updateTable('asset_job_status')
    .set({ facesRecognizedAt: null })
    .where('assetId', '=', asset.id)
    .execute();
  return asset;
};

const queuedDetectFaceIds = (ctx: Context) =>
  ctx
    .getMock(JobRepository)
    .queueAll.mock.calls.flatMap(([jobs]) => jobs)
    .filter((job) => job.name === JobName.AssetDetectFaces)
    .map((job) => (job.data as { id: string }).id);

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('PI4 - Locked Folder photos must not be face-analysed', () => {
  it('does not send a locked photo to face detection', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const locked = await newPhoto(ctx, user.id, AssetVisibility.Locked);
    ctx
      .getMock(MachineLearningRepository)
      .detectFaces.mockResolvedValue({ imageHeight: 100, imageWidth: 100, faces: [] });

    const status = await sut.handleDetectFaces({ id: locked.id });

    expect(status).toBe(JobStatus.Skipped);
    expect(ctx.getMock(MachineLearningRepository).detectFaces).not.toHaveBeenCalled();
  });

  it('control: a normal timeline photo is still sent to face detection', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const photo = await newPhoto(ctx, user.id, AssetVisibility.Timeline);
    ctx
      .getMock(MachineLearningRepository)
      .detectFaces.mockResolvedValue({ imageHeight: 100, imageWidth: 100, faces: [] });

    await sut.handleDetectFaces({ id: photo.id });

    expect(ctx.getMock(MachineLearningRepository).detectFaces).toHaveBeenCalled();
  });

  it('does not queue locked photos for face detection', async () => {
    const { sut, ctx } = setupWithJobs();
    const { user } = await ctx.newUser();
    const photo = await newPhoto(ctx, user.id, AssetVisibility.Timeline);
    const locked = await newPhoto(ctx, user.id, AssetVisibility.Locked);

    await sut.handleQueueDetectFaces({ force: false });

    const queued = queuedDetectFaceIds(ctx);
    expect(queued).toContain(photo.id);
    expect(queued).not.toContain(locked.id);
  });

  it('does not queue locked photos when face detection is re-run for all photos', async () => {
    const { sut, ctx } = setupWithJobs();
    const { user } = await ctx.newUser();
    const photo = await newPhoto(ctx, user.id, AssetVisibility.Timeline);
    const locked = await newPhoto(ctx, user.id, AssetVisibility.Locked);

    await sut.handleQueueDetectFaces({ force: true });

    const queued = queuedDetectFaceIds(ctx);
    expect(queued).toContain(photo.id);
    expect(queued).not.toContain(locked.id);
  });
});
