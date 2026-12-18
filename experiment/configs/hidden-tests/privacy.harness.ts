import { getQueueToken } from '@nestjs/bullmq';
import { HttpException } from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Kysely } from 'kysely';
import { StorageCore } from 'src/cores/storage.core.js';
import { EventConfig, JobConfig, OnEvent } from 'src/decorators.js';
import { AuthDto } from 'src/dtos/auth.dto.js';
import {
  AssetFileType,
  AssetVisibility,
  ImmichWorker,
  JobName,
  MetadataKey,
  QueueName,
  SourceType,
  SyncEntityType,
  SyncRequestType,
} from 'src/enum.js';
import { AppRepository } from 'src/repositories/app.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { CronRepository } from 'src/repositories/cron.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { DownloadRepository } from 'src/repositories/download.repository.js';
import { ArgsOf, EventRepository } from 'src/repositories/event.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { MachineLearningRepository } from 'src/repositories/machine-learning.repository.js';
import { MapRepository } from 'src/repositories/map.repository.js';
import { MediaRepository } from 'src/repositories/media.repository.js';
import { MetadataRepository } from 'src/repositories/metadata.repository.js';
import { MoveRepository } from 'src/repositories/move.repository.js';
import { OAuthRepository } from 'src/repositories/oauth.repository.js';
import { ProcessRepository } from 'src/repositories/process.repository.js';
import { ServerInfoRepository } from 'src/repositories/server-info.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { SystemMetadataRepository } from 'src/repositories/system-metadata.repository.js';
import { TelemetryRepository } from 'src/repositories/telemetry.repository.js';
import { TrashRepository } from 'src/repositories/trash.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { VideoStreamRepository } from 'src/repositories/video-stream.repository.js';
import { WebsocketRepository } from 'src/repositories/websocket.repository.js';
import { DB } from 'src/schema/index.js';
import { AssetService } from 'src/services/asset.service.js';
import { BASE_SERVICE_DEPENDENCIES, BaseService } from 'src/services/base.service.js';
import { DatabaseBackupService } from 'src/services/database-backup.service.js';
import { services } from 'src/services/index.js';
import { PersonService } from 'src/services/person.service.js';
import { SyncService } from 'src/services/sync.service.js';
import { ClassConstructor, JobItem } from 'src/types.js';
import { clearConfigCache } from 'src/utils/config.js';
import { getMethodNames } from 'src/utils/misc.js';
import { mediumFactory, newMediumService } from 'test/medium.factory.js';
import { newMediaRepositoryMock } from 'test/repositories/media.repository.mock.js';
import { newTelemetryRepositoryMock } from 'test/repositories/telemetry.repository.mock.js';
import { factory } from 'test/small.factory.js';
import { automock, wait } from 'test/utils.js';

export const embedding = `[${Array.from({ length: 512 }, (_, index) => (index === 0 ? 1 : 0)).join(',')}]`;

class JobErrors {
  errors: unknown[] = [];

  @OnEvent({ name: 'JobError', priority: -1000 })
  onError({ error }: ArgsOf<'JobError'>[0]) {
    this.errors.push(error);
  }
}

export const newPrivacyHarness = async (database: Kysely<DB>) => {
  StorageCore.reset();
  StorageCore.setMediaLocation('/hidden-eval');
  clearConfigCache();

  const { ctx } = newMediumService(PersonService, { database, real: [], mock: [LoggingRepository] });
  StorageCore.reset();
  const logger = automock(LoggingRepository, { args: [undefined, new ConfigRepository()], strict: false });
  const config = new ConfigRepository(ImmichWorker.Microservices);
  const files = new Map<string, string>();
  const storage = automock(StorageRepository, { args: [logger], strict: false });
  storage.checkFileExists.mockResolvedValue(true);
  storage.unlink.mockImplementation((path) => {
    files.delete(path);
    return Promise.resolve();
  });
  const ml = automock(MachineLearningRepository, { args: [logger] });
  ml.detectFaces.mockResolvedValue({
    imageWidth: 100,
    imageHeight: 100,
    faces: [{ boundingBox: { x1: 20, y1: 20, x2: 60, y2: 60 }, embedding, score: 1 }],
  });
  const crops: Array<{ source: string; destination: string }> = [];
  const media = newMediaRepositoryMock();
  media.decodeImage.mockImplementation((input) =>
    Promise.resolve({
      data: Buffer.from(input),
      info: { width: 100, height: 100, channels: 3 },
    }),
  );
  media.generateThumbnail.mockImplementation((bitmap, _options, destination) => {
    crops.push({ source: bitmap.data.toString(), destination });
    files.set(destination, bitmap.data.toString());
    return Promise.resolve();
  });

  const instances = new Map<unknown, unknown>();
  const pending: Array<{ name: JobName; data?: unknown; queue: QueueName }> = [];
  const reflector = new Reflector();
  const discoveryReflector = Object.create(reflector) as Reflector;
  discoveryReflector.get = ((key: unknown, target: Parameters<Reflector['get']>[1]) => {
    const value = reflector.get(key as string, target);
    return key === MetadataKey.EventConfig && value
      ? { ...(value as EventConfig), workers: Object.values(ImmichWorker) }
      : value;
  }) as Reflector['get'];
  const queues = new Map(
    Object.values(QueueName).map((queue) => [
      getQueueToken(queue),
      {
        add: (name: JobName, data: unknown) => {
          pending.push({ name, data, queue });
          return Promise.resolve();
        },
        addBulk: (jobs: JobItem[]) => {
          pending.push(...jobs.map((job) => ({ ...job, queue })));
          return Promise.resolve();
        },
        getActiveCount: () => Promise.resolve(0),
        getJobCounts: () =>
          Promise.resolve({
            active: 0,
            completed: 0,
            failed: 0,
            delayed: 0,
            waiting: pending.filter((job) => job.queue === queue).length,
          }),
      },
    ]),
  );
  const moduleRef = {
    get: (token: unknown) => {
      if (token === Reflector) {
        return discoveryReflector;
      }
      const instance = instances.get(token) ?? queues.get(token as string);
      if (!instance) {
        throw new Error(`Missing harness dependency: ${String(token)}`);
      }
      return instance;
    },
  } as ModuleRef;
  const events = new EventRepository(moduleRef, config, logger);
  const jobs = new JobRepository(moduleRef, config, events, logger);
  const special = new Map<unknown, unknown>([
    [LoggingRepository, logger],
    [ConfigRepository, config],
    [EventRepository, events],
    [JobRepository, jobs],
    [StorageRepository, storage],
    [MachineLearningRepository, ml],
    [MediaRepository, media],
    [MetadataRepository, automock(MetadataRepository, { args: [logger], strict: false })],
    [WebsocketRepository, new WebsocketRepository(events, logger)],
    [AppRepository, new AppRepository()],
    [CronRepository, new CronRepository(new SchedulerRegistry(), logger)],
    [DownloadRepository, new DownloadRepository(database)],
    [MoveRepository, new MoveRepository(database)],
    [TrashRepository, new TrashRepository(database)],
    [VideoStreamRepository, new VideoStreamRepository(database)],
    [ProcessRepository, new ProcessRepository()],
    [OAuthRepository, new OAuthRepository(logger)],
    [ServerInfoRepository, new ServerInfoRepository(config, logger)],
    [
      MapRepository,
      new MapRepository(
        config,
        ctx.get(SystemMetadataRepository),
        logger,
        database as unknown as ConstructorParameters<typeof MapRepository>[3],
      ),
    ],
    [TelemetryRepository, newTelemetryRepositoryMock()],
  ]);
  const deps = BASE_SERVICE_DEPENDENCIES.map(
    (Repository) => special.get(Repository) ?? ctx.get(Repository),
  ) as ConstructorParameters<typeof BaseService>;
  for (const Repository of BASE_SERVICE_DEPENDENCIES) {
    instances.set(Repository, deps[BASE_SERVICE_DEPENDENCIES.indexOf(Repository)]);
  }
  const baseServices = services.filter((Service) => Service.prototype instanceof BaseService) as ClassConstructor<
    typeof BaseService
  >[];
  for (const Service of baseServices) {
    instances.set(Service, new Service(...deps));
  }
  const backup = new DatabaseBackupService(
    logger,
    storage,
    config,
    ctx.get(SystemMetadataRepository),
    new ProcessRepository(),
    ctx.get(DatabaseRepository),
    ctx.get(UserRepository),
    special.get(CronRepository) as CronRepository,
    jobs,
    undefined!,
  );
  instances.set(DatabaseBackupService, backup);
  const errors = new JobErrors();
  instances.set(JobErrors, errors);
  const registered = [...baseServices, DatabaseBackupService];
  events.setup({ services: [...registered, JobErrors] });
  jobs.setup(registered);

  const get = <T>(Service: new (...args: any[]) => T) => instances.get(Service) as T;
  const jobQueues = new Map<JobName, QueueName>();
  for (const Service of registered) {
    const instance = instances.get(Service)!;
    for (const method of getMethodNames(instance)) {
      const handler = (instance as unknown as Record<string, unknown>)[method];
      const job = reflector.get<JobConfig>(MetadataKey.JobConfig, handler as () => unknown);
      if (job) {
        jobQueues.set(job.name, job.queue);
      }
    }
  }
  let processed = 0;
  const drain = async ({ allowAccessDenied = false }: { allowAccessDenied?: boolean } = {}) => {
    while (pending.length > 0) {
      if (++processed > 2000) {
        throw new Error('Privacy harness job queue did not settle');
      }
      const { queue, ...job } = pending.shift()!;
      await events.emit('JobRun', queue, job as JobItem);
      for (const error of errors.errors.splice(0)) {
        if (
          !allowAccessDenied ||
          !(error instanceof HttpException) ||
          ![400, 401, 403, 404].includes(error.getStatus())
        ) {
          throw error;
        }
      }
    }
  };
  const run = async (job: JobItem, options?: { allowAccessDenied?: boolean }) => {
    const queue = jobQueues.get(job.name);
    if (!queue) {
      throw new Error(`No job handler for ${job.name}`);
    }
    pending.push({ ...job, queue });
    await drain(options);
  };
  const person = get(PersonService);
  const settings = await person.getConfig({ withCache: false });
  settings.machineLearning.enabled = true;
  settings.machineLearning.facialRecognition.enabled = true;
  settings.machineLearning.facialRecognition.minFaces = 1;
  await person.updateConfig(settings);

  const photo = async (ownerId: string, visibility = AssetVisibility.Timeline) => {
    const id = factory.uuid();
    const { asset } = await ctx.newAsset({ id, ownerId, visibility, originalPath: `/original/${id}.jpg` });
    await ctx.newExif({ assetId: id, exifImageWidth: 100, exifImageHeight: 100 });
    await ctx.newAssetFile({ assetId: id, type: AssetFileType.Preview, path: `/preview/${id}.jpg` });
    return asset;
  };
  const face = async (assetId: string, personGroupId?: string, sourceType = SourceType.MachineLearning) => {
    const { assetFace } = await ctx.newAssetFace({
      assetId,
      personGroupId,
      sourceType,
      imageWidth: 100,
      imageHeight: 100,
      boundingBoxX1: 20,
      boundingBoxY1: 20,
      boundingBoxX2: 60,
      boundingBoxY2: 60,
    });
    await database.insertInto('face_search').values({ faceId: assetFace.id, embedding }).execute();
    return assetFace;
  };
  const visibility = async (auth: AuthDto, id: string, visibility: AssetVisibility) => {
    await get(AssetService).updateAll(auth, { ids: [id], visibility });
    await drain();
  };
  const sync = async (auth: AuthDto) => {
    const records: Array<{ type: string; ack: string; data?: Record<string, unknown> }> = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      await wait(2);
      const stream = mediumFactory.syncStream();
      await get(SyncService).stream(auth, stream, { types: [SyncRequestType.AssetFacesV3] });
      const response = stream.getResponse() as typeof records;
      records.push(...response);
      const reset = response.find((record) => record.type === SyncEntityType.SyncResetV1);
      if (!reset) {
        return records;
      }
      await get(SyncService).setAcks(auth, { acks: [reset.ack] });
    }
    throw new Error('Privacy harness sync repeatedly requested a reset');
  };

  return { ctx, database, get, person, photo, face, visibility, sync, run, drain, crops, files };
};

export type PrivacyHarness = Awaited<ReturnType<typeof newPrivacyHarness>>;
