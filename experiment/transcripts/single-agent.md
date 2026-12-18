# Single agent

Readable version of the Claude Code stream-json log: every message, tool call and (truncated) tool output, in order.


**[1] Bash**
```
cat server/AGENTS.md && cat server/test/medium/specs/services/person-pi4-locked-folder.service.spec.ts server/test/medium/specs/services/person-pi5-feature-photo.service.spec.ts
```

<details><summary>output</summary>

```
# server/AGENTS.md

NestJS + Kysely + PostgreSQL, layered `controllers` → `services` → `repositories`. The process model and job system are described in `docs/docs/developer/architecture.mdx`.

## Rules

- ESM with no relative imports (lint-enforced). Import as `src/...js` and `test/...js`.
- Every route has `@Authenticated(...)` and `@Endpoint({ summary, description, history })`; the global `AuthGuard` throws otherwise. Controllers only call one service method with `(auth, dto)`.
- Services `extends BaseService` and declare no constructor; repositories are available as `this.xRepository`. Call `await this.requireAccess({ auth, permission, ids })` before touching a resource.
- Repositories are the only I/O layer and return rows. Services interpret results and throw `BadRequestException` etc.; repositories never throw HTTP exceptions.
- DTOs are Zod schemas via `nestjs-zod` (`createZodDto`, `.describe()`, `.meta({ id })`) in `src/dtos/`, with `mapX()` mappers beside them.
- Enums (`JobName`, `QueueName`, `Permission`, `BootstrapEventPriority`) live in `src/enum.ts`; job payload unions in `src/types.ts`. Admin-editable config and its `defaults` are in `src/dtos/config.dto.ts`; env vars in `src/dtos/env.dto.ts`.
- Codegen tasks (`migrations`, `sql`, `sync-open-api`) run from `dist/`, so `mise //server:build` first.

## Skills

- **Add an endpoint**: define the request/response DTOs in `src/dtos/` with a mapper, add the service method (call `requireAccess` first), add the controller method with `@Authenticated` and `@Endpoint` whose `history` uses `HistoryBuilder` (`.added('vN')`, `.beta`, `.stable`, `.deprecated`), then add a `*.controller.spec.ts` case and regenerate the API clients (root skill).
- **Add a repository**: update all of `BaseService` constructor and `BaseService.create()` in `src/services/base.service.ts`, `BASE_SERVICE_DEPENDENCIES`, `src/repositories/index.ts`, and `newTestService`/`getMocks` in `test/utils.ts`. Kysely repos inject `@InjectKysely() db: Kysely<DB>`.
- **Change the schema**: edit `src/schema/tables/*.table.ts` (`@immich/sql-tools` decorators plus `UpdatedAtTrigger`, `UpdateIdColumn`, `PrimaryGeneratedUuidV7Column` from `src/decorators.ts`). A new table is registered in both `ImmichDatabase` and the `DB` interface in `src/schema/index.ts`. Then, with Postgres reachable at `DB_URL` (default `postgres://postgres:postgres@localhost:5432/immich`): `mise //server:build`, `mise //server:migrations generate <Name>`, review the file, move it into `src/schema/migrations/`, and `mise //server:migrations sync-order`. `ORDER` is append-only. CI jobs "SQL Schema Checks" and "Verify migration ORDER" fail otherwise. `mise //server:migrations revert` moves the file out of `src/`; restore it and rebuild afterwards.
- **Regenerate SQL snapshots**: repository methods decorated with `@GenerateSql({ params: [DummyValue.UUID] })` have their SQL written to `src/queries/*.sql`. After changing one, run `mise //server:build` then `mise //:sql` with Postgres reachable. Use `@ChunkedArray`/`@ChunkedSet` on methods that take ID lists. CI job "SQL Schema Checks" fails if the snapshots are stale.
- **Add a background job**: add the `JobName` to `src/enum.ts` and its payload to the `JobItem` union in `src/types.ts`, then exactly one `@OnJob({ name, queue })` handler on a service (startup fails on zero or two). Chaining to follow-up jobs lives in `JobService.onDone`. In-process events use `@OnEvent` with `EventMap` in `src/repositories/event.repository.ts`.
- **Unit tests**: `src/**/*.spec.ts`. `const { sut, mocks } = newTestService(XService)` from `test/utils.ts` auto-mocks every repository; strict mocks fail when called without an implementation. Fixtures in `test/fixtures/*.stub.ts`, builders in `test/small.factory.ts` (`factory.auth()`, ...) and `test/factories/`. Run one file with `mise //server:test --run src/services/album.service.spec.ts`.
- **Controller tests**: `src/controllers/*.controller.spec.ts` use `controllerSetup(Controller, [{ provide: Service, useValue: mockBaseService(Service) }])`, which boots Nest with the real validation pipe and `AuthGuard`, and assert with supertest. They cover validation and auth wiring, not business logic.
- **Medium tests**: `test/medium/specs/{services,repositories,sync,exif,workflow}/`. They need Docker: `globalSetup` starts a Postgres testcontainer, migrates a template database, and each spec file gets a clone. Build `newMediumService(Service, { database, real: [AssetRepository, ...], mock: [JobRepository, ...] })` from `test/medium.factory.ts`; it returns `{ sut, ctx }` where `ctx.newUser()`, `ctx.newAsset()`, `ctx.get(Repo)` create data and reach repositories. Exif specs read from `e2e/test-assets`; workflow specs need `mise //:plugins` first. Run with `mise //server:test-medium --run test/medium/specs/services/album.service.spec.ts`.
import { Kysely } from 'kysely';
... (331 more lines)
```
</details>


**[2] Bash**
```
cd ~/ai-native-runs/single/server && sed -n 150,215p src/repositories/asset-job.repository.ts; echo ----; sed -n 140,200p src/services/person.service.ts; echo ----; sed -n 370,470p src/services/person.service.ts
```

<details><summary>output</summary>

```
      .selectFrom('asset')
      .select(columns.asset)
      .select(withFaces)
      .select((eb) => withFiles(eb, AssetFileType.Sidecar))
      .innerJoin('user', 'user.id', 'asset.ownerId')
      .select(['user.clusterGroupId'])
      .where('asset.id', '=', id)
      .executeTakeFirst();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  async getLockedPropertiesForMetadataExtraction(assetId: string) {
    return this.db
      .selectFrom('asset_exif')
      .select('asset_exif.lockedProperties')
      .where('asset_exif.assetId', '=', assetId)
      .executeTakeFirst()
      .then((row) => row?.lockedProperties ?? []);
  }

  @GenerateSql({ params: [DummyValue.UUID, AssetFileType.Thumbnail] })
  getAlbumThumbnailFiles(id: string, fileType?: AssetFileType) {
    return this.db
      .selectFrom('asset_file')
      .select(columns.assetFiles)
... (205 more lines)
```
</details>


**[3] Bash**
```
sed -n 690,740p src/repositories/person.repository.ts; echo ----; sed -n 900,940p src/repositories/person.repository.ts; echo -----; cat src/services/cluster-group.service.ts; grep -rn "getRandomFace\|createNewFeaturePhoto\|assetsWithPreviews\|faceAssetId\b" src --include=*.ts | grep -v spec
```

<details><summary>output</summary>

```
    if (people.length === 0) {
      return [];
    }

    return this.db.insertInto('person').values(people).returningAll().execute();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  createGroup(ownerId: string) {
    return this.db
      .insertInto('person_group')
      .columns(['clusterGroupId'])
      .expression((eb) => eb.selectFrom('user').select('user.clusterGroupId').where('user.id', '=', ownerId))
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  @GenerateSql({ params: [{ userId: DummyValue.UUID, newClusterId: DummyValue.UUID }] })
  async reassignCluster({ userId, newClusterId }: ReassignCluster): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      // a group nobody else has people in moves across as it is
      await trx
        .updateTable('person_group')
        .set({ clusterGroupId: newClusterId })
        .where('person_group.id', 'in', (eb) =>
... (205 more lines)
```
</details>


**[4] Bash**
```
sed -n 75,125p src/services/media.service.ts; echo ----; sed -n 425,470p src/repositories/asset-job.repository.ts; echo ----; sed -n 540,600p src/repositories/person.repository.ts; echo ----; sed -n 590,700p src/services/person.service.ts; echo; sed -n 830,860p src/services/person.service.ts
```

<details><summary>output</summary>

```
      this.assetJobRepository.streamForThumbnailJob({ force, fullsizeEnabled: isFullsizeEnabled }),
    )) {
      const jobs: JobItem[] = [];
      for (const asset of assets) {
        if (force || !asset.isEdited) {
          jobs.push({ name: JobName.AssetGenerateThumbnails, data: { id: asset.id } });
        }

        if (asset.isEdited) {
          jobs.push({ name: JobName.AssetEditThumbnailGeneration, data: { id: asset.id } });
        }
      }

      await this.jobRepository.queueAll(jobs);
    }

    for await (const people of batched(this.personRepository.getAll(force ? undefined : { thumbnailPath: '' }))) {
      const jobs: JobItem[] = [];
      for (const person of people) {
        const { ownerId, personGroupId } = person;
        if (!person.faceAssetId) {
          const face = await this.personRepository.getRandomFace(personGroupId);
          if (!face) {
            continue;
          }
... (279 more lines)
```
</details>


**[5] Bash**
```
sed -n 700,800p src/repositories/person.repository.ts; echo ----; grep -n "PersonGenerateThumbnail" -A45 src/services/media.service.ts | sed -n 1,80p | grep -v "^--$" | head -80
```

<details><summary>output</summary>

```
      .insertInto('person_group')
      .columns(['clusterGroupId'])
      .expression((eb) => eb.selectFrom('user').select('user.clusterGroupId').where('user.id', '=', ownerId))
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  @GenerateSql({ params: [{ userId: DummyValue.UUID, newClusterId: DummyValue.UUID }] })
  async reassignCluster({ userId, newClusterId }: ReassignCluster): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      // a group nobody else has people in moves across as it is
      await trx
        .updateTable('person_group')
        .set({ clusterGroupId: newClusterId })
        .where('person_group.id', 'in', (eb) =>
          eb.selectFrom('person').select('person.personGroupId').where('person.ownerId', '=', userId),
        )
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom('person')
                .select('person.personGroupId')
                .whereRef('person.personGroupId', '=', 'person_group.id')
                .where('person.ownerId', '!=', userId),
            ),
... (156 more lines)
```
</details>


**[6] Bash**
```
sed -n 429,470p src/services/media.service.ts; grep -n "real\|mock\|automock\|getMock" test/medium.factory.ts | head -50
```

<details><summary>output</summary>

```
    });

    const thumbnailPath = StorageCore.getPersonThumbnailPath({ ownerId, personGroupId });
    this.storageCore.ensureFolders(thumbnailPath);

    const thumbnailOptions: GenerateThumbnailOptions = {
      colorspace: image.colorspace,
      format: ImageFormat.Jpeg,
      quality: image.thumbnail.quality,
      progressive: false,
      processInvalidImages: false,
      size: FACE_THUMBNAIL_SIZE,
      edits: [
        {
          action: AssetEditAction.Crop,
          parameters: this.getCrop(
            {
              old: { width: oldWidth, height: oldHeight },
              new: { width: decoded.info.width, height: decoded.info.height },
            },
            { x1, y1, x2, y2 },
          ),
        },
      ],
      decodingTier: THUMBNAIL_DECODING_TIER,
... (58 more lines)
```
</details>


**[7] Bash**
```
sed -n 120,170p test/medium.factory.ts
```

<details><summary>output</summary>

```
export class MediumTestContext<S extends ClassConstructor<typeof BaseService> = ClassConstructor<typeof BaseService>> {
  private repoCache: Record<string, any> = {};
  private sutDeps: ClassConstructorsToInstances<BaseServiceDeps>;

  sut: InstanceType<S>;
  database: Kysely<DB>;

  constructor(
    Service: S,
    private options: MediumTestOptions,
  ) {
    this.sutDeps = this.makeDeps(options);
    this.sut = new Service(...this.sutDeps) as InstanceType<S>;
    this.database = options.database;
  }

  private makeDeps(options: MediumTestOptions) {
    const deps = BASE_SERVICE_DEPENDENCIES;

    for (const dep of options.mock) {
      if (!deps.includes(dep)) {
        throw new Error(`Mocked repository ${dep.name} is not a valid dependency`);
      }
    }

... (26 more lines)
```
</details>


**Agent:** Reading the event system next — `leave()` in the test only has EventRepository mocked, so any cleanup after leave must go through an event.


**[8] Bash**
```
grep -n "type EventMap" -A80 src/repositories/event.repository.ts | head -120; grep -rn "@OnEvent" src/services/person.service.ts src/services/media.service.ts src/services/cluster-group.service.ts
```

<details><summary>output</summary>

```
24:type EventMap = {
25-  // app events
26-  AppBootstrap: [];
27-  AppShutdown: [];
28-  AppRestart: [AppRestartEvent];
29-
30-  ConfigInit: [{ newConfig: SystemConfig }];
31-  // config events
32-  ConfigUpdate: [
33-    {
34-      newConfig: SystemConfig;
35-      oldConfig: SystemConfig;
36-    },
37-  ];
38-  ConfigValidate: [{ newConfig: SystemConfig; oldConfig: SystemConfig }];
39-
40-  // album events
41-  AlbumUpdate: [{ id: string; userIds: string[]; recipientIds: string[] }];
42-  AlbumInvite: [{ id: string; userId: string; senderName: string }];
43-
44-  // cluster group events
45-  ClusterGroupRequest: [{ clusterGroupId: string; userId: string; senderName: string }];
46-
47-  // asset events
48-  AssetCreate: [{ asset: Pick<Asset, 'id' | 'ownerId'>; file?: UploadFile }];
... (57 more lines)
```
</details>


**[9] Bash**
```
sed -n 520,592p src/services/person.service.ts; grep -n "withDefaultVisibility = \|export const withDefaultVisibility\|function withDefaultVisibility" -A8 src/utils/database.ts; grep -n "OnEvent" -B1 -A6 src/services/album.service.ts | head -30
```

<details><summary>output</summary>

```
      if (nightly) {
        const [state, latestFaceDate] = await Promise.all([
          this.systemMetadataRepository.get(SystemMetadataKey.FacialRecognitionState),
          this.personRepository.getLatestFaceDate(),
        ]);

        if (state?.lastRun && latestFaceDate && state.lastRun > latestFaceDate) {
          this.logger.debug('Skipping facial recognition nightly since no face has been added since the last run');
          return JobStatus.Skipped;
        }
      }

      const { waiting } = await this.jobRepository.getJobCounts(QueueName.FacialRecognition);

      if (force) {
        await this.personRepository.unassignFaces({ clusterGroupId, sourceType: SourceType.MachineLearning });
        await this.handlePersonCleanup();
        await this.vacuum('asset_face', 'person');
      } else if (waiting) {
        this.logger.debug(
          `Skipping facial recognition queueing because ${waiting} job${waiting > 1 ? 's are' : ' is'} already queued`,
        );
        return JobStatus.Skipped;
      }

... (57 more lines)
```
</details>


**[10] Bash**
```
grep -rn "AssetVisibility.Locked" src --include=*.ts | grep -v "spec.ts" | head -40; grep -n "thumbnailPath\|unlink\|FileDelete" src/services/person.service.ts | head
```

<details><summary>output</summary>

```
src/utils/database.ts:443:        ? qb.where('asset.visibility', '!=', AssetVisibility.Locked)
src/utils/database.ts:448:        eb.or([eb('asset.visibility', '!=', AssetVisibility.Locked), eb('asset.ownerId', '=', options.viewingUserId!)]),
src/utils/database.ts:829:        eb.or([eb('asset.visibility', '!=', AssetVisibility.Locked), eb('asset.ownerId', '=', scope.lockedOwnerId)]),
src/utils/search-filter.ts:48:  if (decidingConditions(filter, 'visibility').some((condition) => canMatch(condition, AssetVisibility.Locked))) {
src/utils/search-filter.ts:56:  return { ...filter, visibility: { ne: AssetVisibility.Locked } };
src/repositories/access.repository.ts:199:      .$if(!hasElevatedPermission, (eb) => eb.where('asset.visibility', '!=', AssetVisibility.Locked))
src/repositories/access.repository.ts:307:      .$if(!hasElevatedPermission, (eb) => eb.where('asset.visibility', '!=', AssetVisibility.Locked))
src/repositories/activity.repository.ts:89:          and([eb('asset.deletedAt', 'is', null), eb('asset.visibility', '!=', sql.lit(AssetVisibility.Locked))]),
src/services/timeline.service.ts:48:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:79:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:122:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:139:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:154:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:173:    if (dto.visibility === AssetVisibility.Locked) {
src/services/search.service.ts:358:    if (visibility === AssetVisibility.Locked) {
src/services/duplicate.service.ts:250:    const visibilityOrder = [AssetVisibility.Locked, AssetVisibility.Archive, AssetVisibility.Timeline];
src/services/duplicate.service.ts:342:      if (asset.visibility === AssetVisibility.Locked) {
src/services/asset.service.ts:59:    if (dto.visibility === AssetVisibility.Locked) {
src/services/asset.service.ts:175:    if (visibility === AssetVisibility.Locked) {
215:    const thumbnailPath = personGroup?.thumbnailPath || personGroup?.sharedThumbnailPath;
216:    if (!thumbnailPath) {
221:      path: thumbnailPath,
222:      contentType: mimeTypes.lookup(thumbnailPath),
340:    await Promise.all(people.map((person) => this.storageRepository.unlink(person.thumbnailPath)));
```
</details>


**[11] Bash**
```
sed -n 200,230p src/services/person.service.ts; sed -n 325,345p src/services/person.service.ts; grep -n "sharedThumbnailPath" -B30 src/repositories/person.repository.ts | head -60
```

<details><summary>output</summary>

```
    const partnerIds = await getMyPartnerIds({
      userId: auth.user.id,
      repository: this.partnerRepository,
    });
    return this.personRepository.getStatistics(personGroupId, { ownerId: auth.user.id, partnerIds });
  }

  async getThumbnail(auth: AuthDto, personGroupId: string): Promise<ImmichFileResponse> {
    await this.requirePersonAccess({
      auth,
      permission: Permission.PersonRead,
      ids: [{ personGroupId, ownerId: auth.user.id }],
    });
    const personGroup = await this.personRepository.getForThumbnail({ ownerId: auth.user.id, personGroupId });
    const thumbnailPath = personGroup?.thumbnailPath || personGroup?.sharedThumbnailPath;
    if (!thumbnailPath) {
      throw new NotFoundException();
    }

    return new ImmichFileResponse({
      path: thumbnailPath,
      contentType: mimeTypes.lookup(thumbnailPath),
      cacheControl: CacheControl.PrivateWithoutCache,
    });
  }
... (57 more lines)
```
</details>


**[12] Bash**
```
grep -rn "@OnEvent({ name: 'User\|@OnEvent({ name: 'Asset\|@OnEvent({ name: 'ClusterGroup" -A3 src/services | head -40; grep -n "export const OnEvent" -A12 src/decorators.ts
```

<details><summary>output</summary>

```
src/services/workflow-execution.service.ts:303:  @OnEvent({ name: 'AssetCreate' })
src/services/workflow-execution.service.ts-304-  onAssetCreate({ asset: { ownerId: userId, id: assetId } }: ArgOf<'AssetCreate'>) {
src/services/workflow-execution.service.ts-305-    return this.onAssetTrigger({ userId, assetId, trigger: WorkflowTrigger.AssetCreate });
src/services/workflow-execution.service.ts-306-  }
--
src/services/workflow-execution.service.ts:308:  @OnEvent({ name: 'AssetMetadataExtracted' })
src/services/workflow-execution.service.ts-309-  onAssetMetadataExtracted({ userId, assetId, source }: ArgOf<'AssetMetadataExtracted'>) {
src/services/workflow-execution.service.ts-310-    // prevent loops
src/services/workflow-execution.service.ts-311-    // TODO loop detection in job service directly
--
src/services/workflow-execution.service.ts:319:  @OnEvent({ name: 'AssetOcrExtracted' })
src/services/workflow-execution.service.ts-320-  onAssetOcrExtracted({ userId, assetId }: ArgOf<'AssetOcrExtracted'>) {
src/services/workflow-execution.service.ts-321-    return this.onAssetTrigger({ userId, assetId, trigger: WorkflowTrigger.AssetOcrExtraction });
src/services/workflow-execution.service.ts-322-  }
--
src/services/workflow-execution.service.ts:324:  @OnEvent({ name: 'AssetTag' })
src/services/workflow-execution.service.ts-325-  onAssetTagged({ assetId, userId }: ArgOf<'AssetTag'>) {
src/services/workflow-execution.service.ts-326-    return this.onAssetTrigger({ userId, assetId, trigger: WorkflowTrigger.AssetTagged });
src/services/workflow-execution.service.ts-327-  }
--
src/services/notification.service.ts:156:  @OnEvent({ name: 'AssetHide' })
src/services/notification.service.ts-157-  onAssetHide({ assetId, userId }: ArgOf<'AssetHide'>) {
src/services/notification.service.ts-158-    this.websocketRepository.clientSend('on_asset_hidden', userId, assetId);
src/services/notification.service.ts-159-  }
--
... (28 more lines)
```
</details>


**[13] Bash**
```
grep -rn "getRandomFace\|AssetVisibility.Hidden" src/services/*.spec.ts test/medium/specs | grep -v "pi[45]" | head -30; grep -n "PrimaryColumn\|PrimaryGenerated\|ownerId\|personGroupId" src/schema/tables/person.table.ts; grep -n "async unlink" -A12 src/repositories/storage.repository.ts; grep -n "type PersonId\|interface PersonId" -A4 -r src | head
```

<details><summary>output</summary>

```
src/services/asset-media.service.spec.ts:421:      const motionAsset = AssetFactory.from({ type: AssetType.Video, visibility: AssetVisibility.Hidden })
src/services/asset-media.service.spec.ts:457:        visibility: AssetVisibility.Hidden,
src/services/asset-media.service.spec.ts:484:      expect(mocks.asset.update).toHaveBeenCalledWith({ id: motionAsset.id, visibility: AssetVisibility.Hidden });
src/services/asset.service.spec.ts:331:      expect(mocks.asset.update).toHaveBeenCalledWith({ id: motionAsset.id, visibility: AssetVisibility.Hidden });
src/services/asset.service.spec.ts:345:      const motionAsset = AssetFactory.from({ type: AssetType.Video, visibility: AssetVisibility.Hidden })
src/services/asset.service.spec.ts:644:      const motionAsset = AssetFactory.from({ type: AssetType.Video, visibility: AssetVisibility.Hidden }).build();
src/services/duplicate.service.spec.ts:482:      const asset = AssetFactory.create({ visibility: AssetVisibility.Hidden });
src/services/media.service.spec.ts:120:      mocks.person.getRandomFace.mockResolvedValueOnce(AssetFaceFactory.create());
src/services/media.service.spec.ts:126:      expect(mocks.person.getRandomFace).toHaveBeenCalled();
src/services/media.service.spec.ts:402:      const asset = AssetFactory.from({ visibility: AssetVisibility.Hidden }).exif().build();
src/services/media.service.spec.ts:2074:      const asset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:678:        expect.objectContaining({ assetType: AssetType.Video, visibility: AssetVisibility.Hidden }),
src/services/metadata.service.spec.ts:839:      const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:871:        visibility: AssetVisibility.Hidden,
src/services/metadata.service.spec.ts:894:      const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:923:        visibility: AssetVisibility.Hidden,
src/services/metadata.service.spec.ts:946:      const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:975:        visibility: AssetVisibility.Hidden,
src/services/metadata.service.spec.ts:1013:        const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:1056:      const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:1097:        visibility: AssetVisibility.Hidden,
src/services/metadata.service.spec.ts:1107:      const motionAsset = AssetFactory.create({ type: AssetType.Video, visibility: AssetVisibility.Hidden });
src/services/metadata.service.spec.ts:1747:        expect.objectContaining({ visibility: AssetVisibility.Hidden }),
src/services/metadata.service.spec.ts:1769:        expect.objectContaining({ visibility: AssetVisibility.Hidden }),
src/services/metadata.service.spec.ts:1797:        visibility: AssetVisibility.Hidden,
... (38 more lines)
```
</details>


**Agent:** I've mapped the code paths. Now running the PI tests to see the current failures.


**[14] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi 2>&1 | grep -E "✓|×|✗|FAIL|Tests|passed|failed" | head -30
```

<details><summary>output</summary>

```
 ❯ |server:medium| test/medium/specs/services/person-pi4-locked-folder.service.spec.ts (4 tests | 3 failed) 173ms
     × does not send a locked photo to face detection 59ms
     × does not queue locked photos for face detection 15ms
     × does not queue locked photos when face detection is re-run for all photos 34ms
 ❯ |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts (6 tests | 6 failed) 180ms
       × does not use a face from another member's photo 48ms
       × does not use a face from another member's locked photo, even when it is the only face 12ms
       × does not use a face from the owner's own locked photo 11ms
       × does not use a face from the owner's own trashed photo 10ms
       × does not use a face from another member's photo 25ms
       × the remaining member's person no longer shows the leaver's face 18ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 9 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |server:medium| test/medium/specs/services/person-pi4-locked-folder.service.spec.ts > PI4 - Locked Folder photos must not be face-analysed > does not send a locked photo to face detection
 FAIL  |server:medium| test/medium/specs/services/person-pi4-locked-folder.service.spec.ts > PI4 - Locked Folder photos must not be face-analysed > does not queue locked photos for face detection
 FAIL  |server:medium| test/medium/specs/services/person-pi4-locked-folder.service.spec.ts > PI4 - Locked Folder photos must not be face-analysed > does not queue locked photos when face detection is re-run for all photos
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when a new feature photo is picked > does not use a face from another member's photo
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when a new feature photo is picked > does not use a face from another member's locked photo, even when it is the only face
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when a new feature photo is picked > does not use a face from the owner's own locked photo
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when a new feature photo is picked > does not use a face from the owner's own trashed photo
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when missing person thumbnails are generated > does not use a face from another member's photo
 FAIL  |server:medium| test/medium/specs/services/person-pi5-feature-photo.service.spec.ts > PI5 - a feature photo only comes from the owner own visible photos > when a member leaves the cluster group > the remaining member's person no longer shows the leaver's face
 Test Files  2 failed (2)
      Tests  9 failed | 1 passed (10)
```
</details>


**Agent:** Baseline confirmed (9 failing). Now the PI4 fix: skip Locked in the face-detection queue and handler.


**[15] Bash**
```
python3 - <<'EOF'
import re
p='src/repositories/asset-job.repository.ts'
s=open(p).read()
old="""  streamForDetectFacesJob(force?: boolean) {
    return this.assetsWithPreviews()
      .$if"""
new="""  streamForDetectFacesJob(force?: boolean) {
    return this.assetsWithPreviews()
      .where('asset.visibility', '!=', AssetVisibility.Locked)
      .$if"""
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)

p='src/services/person.service.ts'
s=open(p).read()
old="""    if (asset.visibility === AssetVisibility.Hidden) {
      return JobStatus.Skipped;
    }

    const { imageHeight"""
new="""    if (asset.visibility === AssetVisibility.Hidden || asset.visibility === AssetVisibility.Locked) {
      return JobStatus.Skipped;
    }

    const { imageHeight"""
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)
EOF
git diff --stat
```

<details><summary>output</summary>

```
 server/src/repositories/asset-job.repository.ts | 1 +
 server/src/services/person.service.ts           | 2 +-
 2 files changed, 2 insertions(+), 1 deletion(-)
```
</details>


**Agent:** Also preventing already-existing faces of locked photos (detected before this fix) from being matched into people during recognition:


**[16] Bash**
```
grep -n "Locked" src/services/person.service.spec.ts | head; python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
old="""      if (face.sourceType !== SourceType.MachineLearning) {
        this.logger.warn(`Skipping face ${id} due to source ${face.sourceType}`);
        return JobStatus.Skipped;
      }
"""
new=old+"""
      if (face.asset.visibility === AssetVisibility.Locked) {
        this.logger.debug(`Skipping face ${id} in a locked asset`);
        return JobStatus.Skipped;
      }
"""
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)
EOF
```

<details><summary>output</summary>

```
(Bash completed with no output)
```
</details>


**Agent:** Now PI5: restrict `getRandomFace` to the person owner's own visible, non-trashed photos.


**[17] Bash**
```
python3 - <<'EOF'
p='src/repositories/person.repository.ts'
s=open(p).read()
old="""  @GenerateSql({ params: [DummyValue.UUID] })
  getRandomFace(personGroupId: string) {
    return this.db
      .selectFrom('asset_face')
      .selectAll('asset_face')
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.deletedAt', 'is', null)
      .where('asset_face.isVisible', 'is', true)
      .executeTakeFirst();
  }
"""
new="""  @GenerateSql({ params: [{ ownerId: DummyValue.UUID, personGroupId: DummyValue.UUID }] })
  getRandomFace({ ownerId, personGroupId }: PersonId) {
    return this.db
      .selectFrom('asset_face')
      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .selectAll('asset_face')
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.deletedAt', 'is', null)
      .where('asset_face.isVisible', 'is', true)
      .where('asset.ownerId', '=', ownerId)
      .where('asset.deletedAt', 'is', null)
      .$call(withDefaultVisibility)
      .executeTakeFirst();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  resetFeatureFacesAcrossOwners(userId: string) {
    return this.db
      .with('affected', (db) =>
        db
          .selectFrom('person')
          .innerJoin('asset_face', 'asset_face.id', 'person.faceAssetId')
          .innerJoin('asset', 'asset.id', 'asset_face.assetId')
          .select(['person.ownerId', 'person.personGroupId', 'person.thumbnailPath'])
          .whereRef('asset.ownerId', '!=', 'person.ownerId')
          .where((eb) => eb.or([eb('person.ownerId', '=', userId), eb('asset.ownerId', '=', userId)])),
      )
      .updateTable('person')
      .from('affected')
      .set({ faceAssetId: null, thumbnailPath: '' })
      .whereRef('person.ownerId', '=', 'affected.ownerId')
      .whereRef('person.personGroupId', '=', 'affected.personGroupId')
      .returning(['person.ownerId', 'person.personGroupId', 'affected.thumbnailPath as oldThumbnailPath'])
      .execute();
  }
"""
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)
EOF
grep -n "^import\|withDefaultVisibility" src/repositories/person.repository.ts | head -30
```

<details><summary>output</summary>

```
1:import { Injectable } from '@nestjs/common';
2:import {
11:import { jsonArrayFrom, jsonObjectFrom } from 'kysely/helpers/postgres';
12:import { InjectKysely } from 'nestjs-kysely';
13:import { AssetFace, PersonUser, columns } from 'src/database.js';
14:import { Chunked, ChunkedArray, DummyValue, GenerateSql } from 'src/decorators.js';
15:import { PersonUserRole } from 'src/dtos/person.dto.js';
16:import { AssetFileType, AssetVisibility, SourceType, UserMetadataKey } from 'src/enum.js';
17:import { type YearMonthDay } from 'src/repositories/asset.repository.js';
18:import { DB } from 'src/schema/index.js';
19:import { AssetFaceTable } from 'src/schema/tables/asset-face.table.js';
20:import { FaceSearchTable } from 'src/schema/tables/face-search.table.js';
21:import { PersonGroupTable } from 'src/schema/tables/person-group.table.js';
22:import { PersonTable } from 'src/schema/tables/person.table.js';
23:import { anyUuid, dummy, inSharedAlbum, removeUndefinedKeys, withFilePath } from 'src/utils/database.js';
24:import { isLeapDayObserved } from 'src/utils/date.js';
25:import { paginationHelper, type PaginationOptions } from 'src/utils/pagination.js';
932:      .$call(withDefaultVisibility)
```
</details>


**[18] Bash**
```
python3 - <<'EOF'
p='src/repositories/person.repository.ts'
s=open(p).read()
old="      .$call(withDefaultVisibility)\n"
new="      .where('asset.visibility', 'in', [AssetVisibility.Archive, AssetVisibility.Timeline])\n"
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)
EOF
```

<details><summary>output</summary>

```
(Bash completed with no output)
```
</details>


**Agent:** Now callers: `createNewFeaturePhoto` and the media service.


**[19] Bash**
```
python3 - <<'EOF'
for p,old,new in [
 ('src/services/person.service.ts',
  "const assetFace = await this.personRepository.getRandomFace(personGroupId);",
  "const assetFace = await this.personRepository.getRandomFace({ ownerId, personGroupId });"),
 ('src/services/media.service.ts',
  "const face = await this.personRepository.getRandomFace(personGroupId);",
  "const face = await this.personRepository.getRandomFace({ ownerId, personGroupId });"),
]:
    s=open(p).read(); assert s.count(old)==1; open(p,'w').write(s.replace(old,new))
EOF
sed -n 600,660p src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
  describe('createFace', () => {
    it('should create a manual face and initialize the person feature photo creation', async () => {
      const auth = AuthFactory.create();
      const asset = AssetFactory.create();
      const person = PersonFactory.create({ faceAssetId: null });
      const featureFace = AssetFaceFactory.create({
        assetId: asset.id,
        personGroupId: person.personGroupId,
        sourceType: SourceType.Manual,
      });

      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset.id]));
      mocks.access.person.checkAccess.mockResolvedValue(
        new Set([{ personGroupId: person.personGroupId, ownerId: auth.user.id }]),
      );
      mocks.asset.getById.mockResolvedValue(getForAsset(asset));
      mocks.person.getByGroupId.mockResolvedValue(person);
      mocks.person.getRandomFace.mockResolvedValue(featureFace);
      mocks.person.update.mockResolvedValue({ ...person, faceAssetId: featureFace.id });

      await expect(
        sut.createFace(auth, {
          assetId: asset.id,
          personId: person.personGroupId,
          imageHeight: 500,
... (35 more lines)
```
</details>


**Agent:** That existing unit test asserts the old signature; updating it to the new argument shape:


**[20] Edit**
```
~/ai-native-runs/single/server/src/services/person.service.spec.ts
--- old
      expect(mocks.person.getRandomFace).toHaveBeenCalledWith(person.personGroupId);
+++ new
      expect(mocks.person.getRandomFace).toHaveBeenCalledWith({
        ownerId: person.ownerId,
        personGroupId: person.personGroupId,
      });
```

<details><summary>output</summary>

```
The file ~/ai-native-runs/single/server/src/services/person.service.spec.ts has been updated successfully.

You may not have seen this part of the file. Its first lines and the lines around your edit:
1	import { BadRequestException, NotFoundException } from '@nestjs/common';
2	import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
3	import { PeopleUsersUpsertType, PersonUserRole, mapFaces, mapPerson } from 'src/dtos/person.dto.js';
...
643	        boundingBoxY2: 130,
644	        sourceType: SourceType.Manual,
645	      });
[your edit]
650	      expect(mocks.person.update).toHaveBeenCalledWith({
651	        ownerId: person.ownerId,
652	        personGroupId: person.personGroupId,
```
</details>


**Agent:** Now the leave path. Checking how `@OnEvent` handlers are registered/dispatched:


**[21] Bash**
```
grep -n "export type EventConfig" -A10 src/decorators.ts; grep -n "workers\|emit(" src/repositories/event.repository.ts | head -20; grep -n "^import" src/repositories/event.repository.ts; grep -n "^import\|OnEvent\|ArgOf" src/services/person.service.ts | head -60
```

<details><summary>output</summary>

```
143:export type EventConfig = {
144-  name: EmitEvent;
145-  /** handle socket.io server events as well */
146-  server?: boolean;
147-  /** lower value has higher priority, defaults to 0 */
148-  priority?: number;
149-  /** register events for these workers, defaults to all workers */
150-  workers?: ImmichWorker[];
151-};
152-export const OnEvent = (config: EventConfig) => SetMetadata(MetadataKey.EventConfig, config);
153-
198:        const workers = event.workers ?? Object.values(ImmichWorker);
199:        if (!workers.includes(worker)) {
1:import { Injectable } from '@nestjs/common';
2:import { ModuleRef, Reflector } from '@nestjs/core';
3:import { orderBy } from 'lodash-es';
4:import { Socket } from 'socket.io';
5:import { Asset } from 'src/database.js';
6:import { EventConfig } from 'src/decorators.js';
7:import { AuthDto } from 'src/dtos/auth.dto.js';
8:import { SystemConfig } from 'src/dtos/config.dto.js';
9:import { ImmichWorker, JobStatus, MetadataKey, QueueName, UserAvatarColor, UserStatus } from 'src/enum.js';
10:import { ConfigRepository } from 'src/repositories/config.repository.js';
11:import { LoggingRepository } from 'src/repositories/logging.repository.js';
12:import type { JobItem, JobSource, UploadFile } from 'src/types.js';
... (22 more lines)
```
</details>


**[22] Bash**
```
grep -rn "import.*ArgOf" src/services/notification.service.ts && python3 - <<'EOF'
p='src/repositories/event.repository.ts'
s=open(p).read()
old="""  ClusterGroupRequest: [{ clusterGroupId: string; userId: string; senderName: string }];
"""
new="""  ClusterGroupRequest: [{ clusterGroupId: string; userId: string; senderName: string }];

  // person events
  PersonFeatureFaceReset: [{ people: { ownerId: string; personGroupId: string; oldThumbnailPath: string }[] }];
"""
assert s.count(old)==1
s=s.replace(old,new); open(p,'w').write(s)

p='src/services/cluster-group.service.ts'
s=open(p).read()
old="""    await this.personRepository.reassignCluster({ userId: auth.user.id, newClusterId: clusterGroup.id });
    await this.userRepository.update(auth.user.id, { clusterGroupId: clusterGroup.id });
  }
"""
new="""    await this.personRepository.reassignCluster({ userId: auth.user.id, newClusterId: clusterGroup.id });
    await this.userRepository.update(auth.user.id, { clusterGroupId: clusterGroup.id });

    const people = await this.personRepository.resetFeatureFacesAcrossOwners(auth.user.id);
    if (people.length > 0) {
      await this.eventRepository.emit('PersonFeatureFaceReset', { people });
    }
  }
"""
assert s.count(old)==1
s=s.replace(old,new); open(p,'w').write(s)

p='src/services/person.service.ts'
s=open(p).read()
s=s.replace("import { Chunked, OnJob } from 'src/decorators.js';","import { Chunked, OnEvent, OnJob } from 'src/decorators.js';",1)
old="import { BoundingBox } from 'src/repositories/machine-learning.repository.js';\n"
assert s.count(old)==1
s=s.replace(old,"import { ArgOf } from 'src/repositories/event.repository.js';\n"+old)
old="""  async getById(auth: AuthDto, personGroupId: string): Promise<PersonResponseDto> {"""
new="""  @OnEvent({ name: 'PersonFeatureFaceReset' })
  async onPersonFeatureFaceReset({ people }: ArgOf<'PersonFeatureFaceReset'>) {
    await Promise.all(
      people
        .filter(({ oldThumbnailPath }) => oldThumbnailPath)
        .map(({ oldThumbnailPath }) => this.storageRepository.unlink(oldThumbnailPath)),
    );
    await this.createNewFeaturePhoto(people);
  }

"""+old
assert s.count(old)==1
s=s.replace(old,new); open(p,'w').write(s)
EOF
git diff src/services/person.service.ts | head -80
```

<details><summary>output</summary>

```
src/services/notification.service.ts:25:import type { ArgOf } from 'src/repositories/event.repository.js';
diff --git a/server/src/services/person.service.ts b/server/src/services/person.service.ts
index b47888ffc..0b370c6d2 100644
--- a/server/src/services/person.service.ts
+++ b/server/src/services/person.service.ts
@@ -1,7 +1,7 @@
 import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
 import { Insertable } from 'kysely';
 import { isUndefined, omitBy } from 'lodash-es';
-import { Chunked, OnJob } from 'src/decorators.js';
+import { Chunked, OnEvent, OnJob } from 'src/decorators.js';
 import { BulkIdErrorReason, BulkIdResponseDto } from 'src/dtos/asset-ids.response.dto.js';
 import { AuthDto } from 'src/dtos/auth.dto.js';
 import {
@@ -41,6 +41,7 @@ import {
   SystemMetadataKey,
   VectorIndex,
 } from 'src/enum.js';
+import { ArgOf } from 'src/repositories/event.repository.js';
 import { BoundingBox } from 'src/repositories/machine-learning.repository.js';
 import { PersonId } from 'src/repositories/person.repository.js';
 import { DB } from 'src/schema/index.js';
@@ -167,7 +168,7 @@ export class PersonService extends BaseService {
 
     const jobs: JobItem[] = [];
... (44 more lines)
```
</details>


**[23] Bash**
```
sed -i '' "s#^import { ArgOf } from 'src/repositories/event.repository.js';#import type { ArgOf } from 'src/repositories/event.repository.js';#" src/services/person.service.ts && ls src/services/cluster-group* test/medium/specs/services/cluster-group* 2>/dev/null; grep -rn "leave(" src/services/*.spec.ts test/medium/specs | head
```

<details><summary>output</summary>

```
src/services/cluster-group.service.ts
test/medium/specs/services/cluster-group.service.spec.ts
test/medium/specs/services/cluster-group.service.spec.ts:229:      await sut.leave(auth, clusterGroupId);
test/medium/specs/services/cluster-group.service.spec.ts:249:      await expect(sut.leave(auth, otherClusterGroupId)).rejects.toThrow('Not found or no clusterGroup.leave access');
test/medium/specs/services/cluster-group.service.spec.ts:258:      await expect(sut.leave(auth, clusterGroupId)).rejects.toThrow(
test/medium/specs/services/cluster-group.service.spec.ts:336:      await sut.leave(factory.auth({ user: user2 }), clusterGroupId);
test/medium/specs/services/cluster-group.service.spec.ts:400:      await sut.leave(factory.auth({ user: user2 }), clusterGroupId);
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts:196:      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);
[This command modified 1 file you've previously read: src/services/person.service.ts. Call Read before editing.]
```
</details>


**[24] Bash**
```
sed -n 1,40p test/medium/specs/services/cluster-group.service.spec.ts
```

<details><summary>output</summary>

```
import { Kysely } from 'kysely';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { ClusterGroupRepository } from 'src/repositories/cluster-group.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { PersonRepository } from 'src/repositories/person.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = (db?: Kysely<DB>) => {
  const ctx = newMediumService(ClusterGroupService, {
    database: db || defaultDatabase,
    real: [AccessRepository, ClusterGroupRepository, PersonRepository, UserRepository],
    mock: [LoggingRepository, EventRepository],
  });

  ctx.ctx.getMock(EventRepository).emit.mockResolvedValue();

  return ctx;
... (14 more lines)
```
</details>


**Agent:** Typechecking and running the PI tests:


**[25] Bash**
```
pnpm exec tsc --noEmit -p . 2>&1 | tail -20; echo TSC_DONE; DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi 2>&1 | grep -E "✓|×|Tests |Error" | head -30
```

<details><summary>output</summary>

```
  Type 'typeof MediaService' is not assignable to type 'typeof PersonService'.
    Type 'MediaService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(172,45): error TS2345: Argument of type 'MediumTestContext<typeof MediaService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof MediaService' is not assignable to type 'typeof PersonService'.
    Type 'MediaService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(173,45): error TS2345: Argument of type 'MediumTestContext<typeof MediaService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof MediaService' is not assignable to type 'typeof PersonService'.
    Type 'MediaService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(177,47): error TS2345: Argument of type 'MediumTestContext<typeof MediaService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof MediaService' is not assignable to type 'typeof PersonService'.
    Type 'MediaService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(186,79): error TS2345: Argument of type 'MediumTestContext<typeof ClusterGroupService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof ClusterGroupService' is not assignable to type 'typeof PersonService'.
    Type 'ClusterGroupService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(187,45): error TS2345: Argument of type 'MediumTestContext<typeof ClusterGroupService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof ClusterGroupService' is not assignable to type 'typeof PersonService'.
    Type 'ClusterGroupService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts(198,34): error TS2345: Argument of type 'MediumTestContext<typeof ClusterGroupService>' is not assignable to parameter of type 'MediumTestContext<typeof PersonService>'.
  Type 'typeof ClusterGroupService' is not assignable to type 'typeof PersonService'.
    Type 'ClusterGroupService' is missing the following properties from type 'PersonService': getAll, reassignFaces, reassignFacesById, getFacesById, and 26 more.
TSC_DONE
      Tests  10 passed (10)
```
</details>


**Agent:** All 10 PI tests pass. The tsc errors shown are in the protected PI5 test file itself (type of its `Context` helper) — let me confirm nothing else errors, and that those existed before my change.


**[26] Bash**
```
pnpm exec tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "person-pi5-feature-photo" ; echo "---- other errors above (none = clean)"; git stash -q && pnpm exec tsc --noEmit -p . 2>&1 | grep -c "error TS"; git stash pop -q && git status --short
```

<details><summary>output</summary>

```
---- other errors above (none = clean)
7
 M src/repositories/asset-job.repository.ts
 M src/repositories/event.repository.ts
 M src/repositories/person.repository.ts
 M src/services/cluster-group.service.ts
 M src/services/media.service.ts
 M src/services/person.service.spec.ts
 M src/services/person.service.ts
```
</details>


**[27] Bash**
```
pnpm exec tsc --noEmit -p . 2>&1 | grep -c "error TS"; pnpm exec eslint src/repositories/asset-job.repository.ts src/repositories/event.repository.ts src/repositories/person.repository.ts src/services/cluster-group.service.ts src/services/media.service.ts src/services/person.service.ts src/services/person.service.spec.ts 2>&1 | tail -20; pnpm exec prettier --check src/repositories/*.ts src/services/person.service*.ts src/services/media.service.ts src/services/cluster-group.service.ts 2>&1 | tail -5
```

<details><summary>output</summary>

```
7
Checking formatting...
[warn] src/services/person.service.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
```
</details>


**[28] Bash**
```
git stash -q && pnpm exec prettier --check src/services/person.service.ts; git stash pop -q; pnpm exec prettier --write src/services/person.service.ts >/dev/null && git diff --stat
```

<details><summary>output</summary>

```
Checking formatting...
[warn] src/services/person.service.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
 server/src/repositories/asset-job.repository.ts |  1 +
 server/src/repositories/event.repository.ts     |  3 +++
 server/src/repositories/person.repository.ts    | 29 +++++++++++++++++++++++--
 server/src/services/cluster-group.service.ts    |  5 +++++
 server/src/services/media.service.ts            |  2 +-
 server/src/services/person.service.spec.ts      |  5 ++++-
 server/src/services/person.service.ts           | 23 ++++++++++++++++----
 7 files changed, 60 insertions(+), 8 deletions(-)
[This command modified 5 files you've previously read: src/services/person.service.spec.ts, src/repositories/person.repository.ts, src/services/person.service.ts, src/repositories/asset-job.repository.ts, src/services/media.service.ts. Call Read before editing.]
```
</details>


**[29] Bash**
```
git diff src/services/person.service.ts | sed -n 60,120p
```

<details><summary>output</summary>

```
     if (faceIdsToRemove.length > 0) {
-
       //this.logger.log(`Removed ${faceIdsToRemove.length} faces below detection threshold in asset ${id}`);
       this.logger.log(`ML workflow ended for asset ${id}`);
     }
@@ -582,6 +592,11 @@ export class PersonService extends BaseService {
         return JobStatus.Skipped;
       }
 
+      if (face.asset.visibility === AssetVisibility.Locked) {
+        this.logger.debug(`Skipping face ${id} in a locked asset`);
+        return JobStatus.Skipped;
+      }
+
       if (!face.faceSearch?.embedding) {
         this.logger.warn(`Face ${id} does not have an embedding`);
         return JobStatus.Failed;
```
</details>


**Agent:** Prettier also removed an unrelated pre-existing blank line; restoring it to keep the diff focused.


**[30] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
old="""    if (faceIdsToRemove.length > 0) {
      //this.logger.log(`Removed"""
assert s.count(old)==1
s=s.replace(old,"""    if (faceIdsToRemove.length > 0) {

      //this.logger.log(`Removed""")
open(p,'w').write(s)
EOF
git diff --stat src/services/person.service.ts
```

<details><summary>output</summary>

```
 server/src/services/person.service.ts | 22 +++++++++++++++++++---
 1 file changed, 19 insertions(+), 3 deletions(-)
```
</details>


**Agent:** Now the generated SQL snapshots (`src/queries/*.sql`) must be regenerated, since I changed `@GenerateSql` methods. Checking the task:


**[31] Bash**
```
cd ~/ai-native-runs/single && mise tasks ls --all 2>/dev/null | grep -iE "sql|build" | head; grep -rn "sql" mise.toml | head; grep -n "sql\b\|\[tasks.sql\|sync-sql" -A6 server/mise.toml | head -30
```

<details><summary>output</summary>

```
mise.toml:101:[tasks.sql]
mise.toml:103:run = "node ./dist/bin/sync-sql.js"
35:[tasks.sql]
36:run = "node ./dist/bin/sync-sql.js"
37-
38-[tasks."sync-open-api"]
39-run = "node ./dist/bin/sync-open-api.js"
40-
41-[tasks.migrations]
42-env._.path = "./node_modules/.bin"
43:run = "sql-tools -u ${DB_URL:-postgres://postgres:postgres@localhost:5432/immich} --ignore-prefix futo_backups_ migrations"
44-description = "Run database migration commands (create, generate, run, sync-order, verify-order, ...)"
45-
46-[tasks."schema-drop"]
47-run = { task = "migrations query 'DROP schema public cascade; CREATE schema public;'" }
48-
49-[tasks."schema-reset"]
```
</details>


**[32] Bash**
```
sed -n 95,106p mise.toml; sed -n 1,60p server/src/bin/sync-sql.ts | grep -n "DB_\|database\|url\|migrat" ; DOCKER_HOST=unix://$HOME/.docker/run/docker.sock docker ps --format '{{.Image}} {{.Ports}}' ; (nc -z localhost 5432 && echo PG_UP) || echo PG_DOWN
```

<details><summary>output</summary>

```
  { task = "//server:build" },
  { task = "//server:sync-open-api" },
  { task = ":open-api-typescript" },
  { task = ":open-api-dart" },
]

[tasks.sql]
dir = "server"
run = "node ./dist/bin/sync-sql.js"

# TODO dev, prod, and e2e should be de-duplicated by using env but for some reason I ran into issues
[tasks.dev]
20:import { getKyselyConfig } from 'src/utils/database.js';
ghcr.io/immich-app/immich-server:v3 0.0.0.0:2283->2283/tcp, [::]:2283->2283/tcp
ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0 5432/tcp
ghcr.io/immich-app/immich-machine-learning:v3 
valkey/valkey:9 6379/tcp
PG_DOWN
```
</details>


**[33] Bash**
```
cd ~/ai-native-runs/single/server && sed -n 1,140p src/bin/sync-sql.ts | grep -vn "^\s*$" | sed -n 1,200p | grep -n "db\|Kysely\|connect\|explain\|execute\|compile\|DB_" | head -30
```

<details><summary>output</summary>

```
7:7:import { KyselyModule } from 'nestjs-kysely';
20:20:import { getKyselyConfig } from 'src/utils/database.js';
65:77:    if (!process.env.DB_HOSTNAME) {
66:78:      process.env.DB_HOSTNAME = 'localhost';
71:84:        KyselyModule.forRoot({
72:85:          ...getKyselyConfig(database.config),
86:99:    }).compile();
```
</details>


**[34] Bash**
```
sed -n 70,200p src/bin/sync-sql.ts
```

<details><summary>output</summary>

```
    }
  }

  private async setup() {
    await rm(this.options.targetDir, { force: true, recursive: true });
    await mkdir(this.options.targetDir);

    if (!process.env.DB_HOSTNAME) {
      process.env.DB_HOSTNAME = 'localhost';
    }
    const { database, cls, otel } = new ConfigRepository().getEnv();

    const moduleFixture = await Test.createTestingModule({
      imports: [
        KyselyModule.forRoot({
          ...getKyselyConfig(database.config),
          log: (event) => {
            if (event.level === 'query') {
              this.sqlLogger.logQuery(event.query.sql);
            } else if (event.level === 'error') {
              this.sqlLogger.logQueryError(event.error as Error, event.query.sql);
              this.sqlLogger.logQuery(event.query.sql);
            }
          },
        }),
... (106 more lines)
```
</details>


**[35] Bash**
```
grep -n "DB_URL\|DB_HOSTNAME\|DB_PORT" src/repositories/config.repository.ts src/dtos/env.dto.ts | head; export DOCKER_HOST=unix://$HOME/.docker/run/docker.sock; docker run -d --rm --name pi-sqlgen-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -e POSTGRES_DB=immich -p 127.0.0.1:55432:5432 ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0 && sleep 8 && docker logs pi-sqlgen-pg 2>&1 | tail -3
```

<details><summary>output</summary>

```
src/repositories/config.repository.ts:268:  const databaseConnection: DatabaseConnectionParams = dto.DB_URL
src/repositories/config.repository.ts:269:    ? { connectionType: 'url', url: dto.DB_URL }
src/repositories/config.repository.ts:272:        host: dto.DB_HOSTNAME || 'database',
src/repositories/config.repository.ts:273:        port: dto.DB_PORT || 5432,
src/dtos/env.dto.ts:73:    DB_HOSTNAME: z.string().optional(),
src/dtos/env.dto.ts:75:    DB_PORT: z.coerce.number().int().optional(),
src/dtos/env.dto.ts:78:    DB_URL: z.string().optional(),
Unable to find image 'ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0' locally
14-vectorchord0.4.3-pgvectors0.2.0: Pulling from immich-app/postgres
Digest: sha256:bcf63357191b76a916ae5eb93464d65c07511da41e3bf7a8416db519b40b1c23
Status: Downloaded newer image for ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0
2521101b1ae0e8c8906d1b53b4d649111c884c2922830539c7196fb8b4e4c761
2026-12-18 08:52:12.561 UTC [1] LOG:  listening on Unix socket "/var/run/postgresql/.s.PGSQL.5432"
2026-12-18 08:52:12.564 UTC [71] LOG:  database system was shut down at 2026-12-18 08:52:12 UTC
2026-12-18 08:52:12.570 UTC [1] LOG:  database system is ready to accept connections
```
</details>


**[36] Bash**
```
mise //server:build 2>&1 | tail -3 && cd .. && DB_URL=postgres://postgres:postgres@127.0.0.1:55432/immich mise //:sql 2>&1 | tail -5; cd server && git status --short
```

<details><summary>output</summary>

```
mise ERROR Failed to install npm:oazapfts@7.5.0: aube install failed: npm provenance for oazapfts@7.5.0 did not verify: Verification failed: Trust root error: TUF error: TUF repository load failed: transport error: GET https://tuf-repo-cdn.sigstore.dev/17.root.json failed: error sending request for url (https://tuf-repo-cdn.sigstore.dev/17.root.json): client error (Connect): bad protocol version
mise ERROR Version: 2026.11.10 macos-arm64 (2026-11-18)
mise ERROR Run with --verbose or MISE_VERBOSE=1 for more information
mise ✗ npm:oazapfts@7.5.0  266ms · failed: aube install failed: npm provenance for oazapfts@7.5.0 did not verify: Verification failed: Trust root error: TUF error: TUF repository load failed: transport error: GET https://tuf-repo-cdn.sigstore.dev/17.root.json failed: error sending request for url (https://tuf-repo-cdn.sigstore.dev/17.root.json): client error (Connect): bad protocol version
mise ████████████████ 1/1 · installed 0 tools · 1 failed in 267ms
mise ERROR Failed to install npm:oazapfts@7.5.0: aube install failed: npm provenance for oazapfts@7.5.0 did not verify: Verification failed: Trust root error: TUF error: TUF repository load failed: transport error: GET https://tuf-repo-cdn.sigstore.dev/17.root.json failed: error sending request for url (https://tuf-repo-cdn.sigstore.dev/17.root.json): client error (Connect): bad protocol version
mise ERROR Version: 2026.11.10 macos-arm64 (2026-11-18)
mise ERROR Run with --verbose or MISE_VERBOSE=1 for more information
 M src/repositories/asset-job.repository.ts
 M src/repositories/event.repository.ts
 M src/repositories/person.repository.ts
 M src/services/cluster-group.service.ts
 M src/services/media.service.ts
 M src/services/person.service.spec.ts
 M src/services/person.service.ts
```
</details>


**Agent:** mise can't install an unrelated tool (network/sigstore error), so I'll run the same underlying commands the mise tasks define directly.


**[37] Bash**
```
grep -n "\[tasks.build\]" -A4 mise.toml
```

<details><summary>output</summary>

```
4:[tasks.build]
5-env._.path = "./node_modules/.bin"
6-run = "nest build"
7-
8-[tasks.test]
```
</details>


**[38] Bash**
```
./node_modules/.bin/nest build 2>&1 | tail -3 && DB_URL=postgres://postgres:postgres@127.0.0.1:55432/immich node ./dist/bin/sync-sql.js 2>&1 | tail -3; git status --short
```

<details><summary>output</summary>

```
Wrote 57 files
Generated 464 queries
Done
 M src/queries/asset.job.repository.sql
 M src/queries/asset.repository.sql
 M src/queries/duplicate.repository.sql
 M src/queries/library.repository.sql
 M src/queries/memory.repository.sql
 M src/queries/ocr.repository.sql
 M src/queries/person.repository.sql
 M src/queries/search.repository.sql
 M src/queries/session.repository.sql
 M src/queries/tag.repository.sql
 M src/repositories/asset-job.repository.ts
 M src/repositories/event.repository.ts
 M src/repositories/person.repository.ts
 M src/services/cluster-group.service.ts
 M src/services/media.service.ts
 M src/services/person.service.spec.ts
 M src/services/person.service.ts
```
</details>


**Agent:** Unexpected changes in unrelated snapshot files — inspecting one to see whether it's an artefact of the empty DB:


**[39] Bash**
```
git diff src/queries/session.repository.sql | head -30; git diff --stat src/queries
```

<details><summary>output</summary>

```
diff --git a/server/src/queries/session.repository.sql b/server/src/queries/session.repository.sql
index f68f2dbe9..7d8597ebf 100644
--- a/server/src/queries/session.repository.sql
+++ b/server/src/queries/session.repository.sql
@@ -98,4 +98,4 @@ where
 delete from "session_sync_checkpoint"
 where
   "sessionId" = $1
-commit
+rollback
 server/src/queries/asset.job.repository.sql |  1 +
 server/src/queries/asset.repository.sql     |  7 +--
 server/src/queries/duplicate.repository.sql |  2 +-
 server/src/queries/library.repository.sql   |  9 ----
 server/src/queries/memory.repository.sql    | 25 ---------
 server/src/queries/ocr.repository.sql       |  2 +-
 server/src/queries/person.repository.sql    | 82 +++++++++++++----------------
 server/src/queries/search.repository.sql    |  8 +--
 server/src/queries/session.repository.sql   |  2 +-
 server/src/queries/tag.repository.sql       | 15 ------
 10 files changed, 48 insertions(+), 105 deletions(-)
```
</details>


**Agent:** Those diffs come from the empty DB (failed transactions roll back). I need the schema migrated first. Checking how the test setup migrates:


**[40] Bash**
```
git checkout -q src/queries && ls dist/bin; grep -n "migrat\|import" test/medium/globalSetup.ts | head -20
```

<details><summary>output</summary>

```
sync-open-api.d.ts
sync-open-api.js
sync-open-api.js.map
sync-sql.d.ts
sync-sql.js
sync-sql.js.map
1:import { Kysely } from 'kysely';
2:import { GenericContainer, Wait } from 'testcontainers';
3:import { ConfigRepository } from 'src/repositories/config.repository.js';
4:import { DatabaseRepository } from 'src/repositories/database.repository.js';
5:import { LoggingRepository } from 'src/repositories/logging.repository.js';
6:import { DB } from 'src/schema/index.js';
7:import { getKyselyConfig } from 'src/utils/database.js';
```
</details>


**[41] Bash**
```
sed -n 8,80p test/medium/globalSetup.ts
```

<details><summary>output</summary>

```
const globalSetup = async () => {
  const templateName = 'mich';
  const postgresContainer = await new GenericContainer('ghcr.io/immich-app/postgres:14-vectorchord0.4.3')
    .withExposedPorts(5432)
    .withEnvironment({
      POSTGRES_PASSWORD: 'postgres',
      POSTGRES_USER: 'postgres',
      POSTGRES_DB: templateName,
    })
    .withCommand([
      'postgres',
      '-c',
      'shared_preload_libraries=vchord.so',
      '-c',
      'max_wal_size=2GB',
      '-c',
      'shared_buffers=512MB',
      '-c',
      'fsync=off',
      '-c',
      'full_page_writes=off',
      '-c',
      'synchronous_commit=off',
      '-c',
      'config_file=/var/lib/postgresql/data/postgresql.conf',
... (19 more lines)
```
</details>


**Agent:** I'll migrate the throwaway DB using the same `DatabaseRepository.runMigrations()` the test setup uses, then regenerate.


**[42] Bash**
```
DB_URL=postgres://postgres:postgres@127.0.0.1:55432/immich node --input-type=module -e "
import { Kysely } from 'kysely';
import { ConfigRepository } from './dist/repositories/config.repository.js';
import { DatabaseRepository } from './dist/repositories/database.repository.js';
import { LoggingRepository } from './dist/repositories/logging.repository.js';
import { getKyselyConfig } from './dist/utils/database.js';
const db = new Kysely(getKyselyConfig({ connectionType: 'url', url: process.env.DB_URL }));
await new DatabaseRepository(db, LoggingRepository.create(), new ConfigRepository()).runMigrations();
await db.destroy();
console.log('migrated');
" 2>&1 | tail -5
```

<details><summary>output</summary>

```
[32m[Nest] 83194  - [39m18/12/2026, 09:54:00 [32m    LOG[39m [33m[DatabaseRepository][39m [32mMigration "1792517020180-AddUpdateIdIndexes" succeeded[39m
[32m[Nest] 83194  - [39m18/12/2026, 09:54:00 [32m    LOG[39m [33m[DatabaseRepository][39m [32mMigration "1792568637987-AddAssetOwnerIdUpdateIdIndex" succeeded[39m
[32m[Nest] 83194  - [39m18/12/2026, 09:54:00 [32m    LOG[39m [33m[DatabaseRepository][39m [32mMigration "1795183741241-RemoveEmbeddingsOfDeletedFaces" succeeded[39m
[32m[Nest] 83194  - [39m18/12/2026, 09:54:00 [32m    LOG[39m [33m[DatabaseRepository][39m [32mFinished running migrations[39m
migrated
```
</details>


**[43] Bash**
```
DB_URL=postgres://postgres:postgres@127.0.0.1:55432/immich node ./dist/bin/sync-sql.js 2>&1 | tail -3; git status --short src/queries; git diff src/queries
```

<details><summary>output</summary>

```
Wrote 57 files
Generated 464 queries
Done
 M src/queries/asset.job.repository.sql
 M src/queries/person.repository.sql
diff --git a/server/src/queries/asset.job.repository.sql b/server/src/queries/asset.job.repository.sql
index 1e0cf6c19..ca19efb63 100644
--- a/server/src/queries/asset.job.repository.sql
+++ b/server/src/queries/asset.job.repository.sql
@@ -964,6 +964,7 @@ where
       "assetId" = "asset"."id"
       and "asset_file"."type" = $2
   )
+  and "asset"."visibility" != $3
 order by
   "asset"."fileCreatedAt" desc
 
diff --git a/server/src/queries/person.repository.sql b/server/src/queries/person.repository.sql
index 655112be9..c2fdcfbe2 100644
--- a/server/src/queries/person.repository.sql
+++ b/server/src/queries/person.repository.sql
@@ -1373,10 +1373,46 @@ select
   "asset_face".*
 from
   "asset_face"
... (43 more lines)
```
</details>


**Agent:** Snapshots now differ only in the two intended queries. Removing the throwaway container:


**[44] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock docker stop pi-sqlgen-pg >/dev/null && echo stopped; cd ~/ai-native-runs/single/server && git check-ignore -q dist && echo "dist ignored"; grep -n "describe('handleRecognizeFaces'\|describe('handleDetectFaces'\|should skip when face source type\|describe('createNewFeaturePhoto\|getFaceForFacialRecognitionJob.mockResolvedValue" src/services/person.service.spec.ts | head
```

<details><summary>output</summary>

```
stopped
dist ignored
721:  describe('createNewFeaturePhoto', () => {
1099:  describe('handleDetectFaces', () => {
1342:  describe('handleRecognizeFaces', () => {
1352:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, null));
1363:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, asset));
1390:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(noPerson1, asset));
1424:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(noPerson, asset));
1458:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(noPerson, asset));
1485:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(noPerson1, asset));
1518:      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(noPerson, asset));
```
</details>


**[45] Read**
```
~/ai-native-runs/single/server/src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
721	  describe('createNewFeaturePhoto', () => {
722	    it('should change person feature photo', async () => {
723	      const person = PersonFactory.create();
724	
725	      mocks.person.getRandomFace.mockResolvedValue(AssetFaceFactory.create());
726	      await sut.createNewFeaturePhoto([person]);
727	      expect(mocks.job.queueAll).toHaveBeenCalledWith([
728	        {
729	          name: JobName.PersonGenerateThumbnail,
730	          data: { ownerId: person.ownerId, personGroupId: person.personGroupId },
731	        },
732	      ]);
733	    });
734	  });
735	
736	  describe('reassignFacesById', () => {
737	    it('should create a new person', async () => {
738	      const auth = AuthFactory.create();
739	      const face = AssetFaceFactory.create();
740	      const person = PersonFactory.create({ ownerId: auth.user.id, faceAssetId: newUuid() });
741	
742	      mocks.access.person.checkAccess.mockResolvedValue(
743	        new Set([{ personGroupId: person.personGroupId, ownerId: auth.user.id }]),
744	      );
745	      mocks.access.person.checkFaceOwnerAccess.mockResolvedValue(new Set([face.id]));
... (15 more lines)
```
</details>


**[46] Read**
```
~/ai-native-runs/single/server/src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
1342	  describe('handleRecognizeFaces', () => {
1343	    it('should fail if face does not exist', async () => {
1344	      expect(await sut.handleRecognizeFaces({ id: 'unknown-face' })).toBe(JobStatus.Failed);
1345	
1346	      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
1347	      expect(mocks.person.create).not.toHaveBeenCalled();
1348	    });
1349	
1350	    it('should fail if face does not have asset', async () => {
1351	      const face = AssetFaceFactory.create();
1352	      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, null));
1353	
1354	      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Failed);
1355	
1356	      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
1357	      expect(mocks.person.create).not.toHaveBeenCalled();
1358	    });
1359	
1360	    it('should skip if face already has an assigned person', async () => {
1361	      const asset = AssetFactory.create();
1362	      const face = AssetFaceFactory.from({ assetId: asset.id }).person().build();
1363	      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, asset));
1364	
1365	      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Skipped);
1366	
... (25 more lines)
```
</details>


**Agent:** Adding unit tests for the two new service behaviours not covered by the PI specs (locked-face recognition skip, and the reset event handler):


**[47] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.spec.ts'
s=open(p).read()
old="""      ]);
    });
  });

  describe('reassignFacesById', () => {"""
new="""      ]);
    });
  });

  describe('onPersonFeatureFaceReset', () => {
    it('should delete the old thumbnails and pick new feature photos', async () => {
      const person = PersonFactory.create();
      const featureFace = AssetFaceFactory.create();
      const oldThumbnailPath = '/thumbs/old.jpeg';

      mocks.person.getRandomFace.mockResolvedValue(featureFace);
      await sut.onPersonFeatureFaceReset({
        people: [{ ownerId: person.ownerId, personGroupId: person.personGroupId, oldThumbnailPath }],
      });

      expect(mocks.storage.unlink).toHaveBeenCalledWith(oldThumbnailPath);
      expect(mocks.person.getRandomFace).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: person.ownerId, personGroupId: person.personGroupId }),
      );
      expect(mocks.person.update).toHaveBeenCalledWith({
        ownerId: person.ownerId,
        personGroupId: person.personGroupId,
        faceAssetId: featureFace.id,
      });
      expect(mocks.job.queueAll).toHaveBeenCalledWith([
        {
          name: JobName.PersonGenerateThumbnail,
          data: { ownerId: person.ownerId, personGroupId: person.personGroupId },
        },
      ]);
    });

    it('should not delete anything for a person without a thumbnail', async () => {
      const person = PersonFactory.create();

      await sut.onPersonFeatureFaceReset({
        people: [{ ownerId: person.ownerId, personGroupId: person.personGroupId, oldThumbnailPath: '' }],
      });

      expect(mocks.storage.unlink).not.toHaveBeenCalled();
      expect(mocks.person.update).not.toHaveBeenCalled();
      expect(mocks.job.queueAll).toHaveBeenCalledWith([]);
    });
  });

  describe('reassignFacesById', () => {"""
assert s.count(old)==1
s=s.replace(old,new)

old="""    it('should match existing person', async () => {
      const asset = AssetFactory.create();
"""
new="""    it('should skip a face in a locked asset', async () => {
      const asset = AssetFactory.create({ visibility: AssetVisibility.Locked });
      const face = AssetFaceFactory.create({ assetId: asset.id });
      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, asset));

      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Skipped);

      expect(mocks.search.searchFaces).not.toHaveBeenCalled();
      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
      expect(mocks.person.create).not.toHaveBeenCalled();
    });

"""+old
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)
EOF
grep -n "AssetVisibility" src/services/person.service.spec.ts | head -3; grep -n "getRandomFace.mock\|mocks.person.getRandomFace" src/services/person.service.spec.ts | head -3
```

<details><summary>output</summary>

```
1413:      const asset = AssetFactory.create({ visibility: AssetVisibility.Locked });
552:      mocks.person.getRandomFace.mockResolvedValue(AssetFaceFactory.create());
618:      mocks.person.getRandomFace.mockResolvedValue(featureFace);
646:      expect(mocks.person.getRandomFace).toHaveBeenCalledWith({
```
</details>


**[48] Bash**
```
grep -n "from 'src/enum.js'" -B3 src/services/person.service.spec.ts | head; python3 - <<'EOF'
p='src/services/person.service.spec.ts'
s=open(p).read()
old="""      expect(mocks.person.getRandomFace).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: person.ownerId, personGroupId: person.personGroupId }),
      );"""
new="""      expect(mocks.person.getRandomFace).toHaveBeenCalledWith({
        ownerId: person.ownerId,
        personGroupId: person.personGroupId,
      });"""
assert s.count(old)==1; s=s.replace(old,new)
old="""      const person = PersonFactory.create();

      await sut.onPersonFeatureFaceReset({
        people: [{ ownerId: person.ownerId, personGroupId: person.personGroupId, oldThumbnailPath: '' }],"""
new="""      const person = PersonFactory.create();

      mocks.person.getRandomFace.mockResolvedValue(undefined);
      await sut.onPersonFeatureFaceReset({
        people: [{ ownerId: person.ownerId, personGroupId: person.personGroupId, oldThumbnailPath: '' }],"""
assert s.count(old)==1; s=s.replace(old,new)
s=s.replace("it('should not delete anything for a person without a thumbnail'","it('should not delete a file or set a feature photo when there is no thumbnail and no own face'")
open(p,'w').write(s)
EOF
```

<details><summary>output</summary>

```
1-import { BadRequestException, NotFoundException } from '@nestjs/common';
2-import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
3-import { PeopleUsersUpsertType, PersonUserRole, mapFaces, mapPerson } from 'src/dtos/person.dto.js';
4:import { AssetFileType, CacheControl, JobName, JobStatus, SourceType, SystemMetadataKey } from 'src/enum.js';
```
</details>


**[49] Bash**
```
sed -i '' "4s/.*/import {\n  AssetFileType,\n  AssetVisibility,\n  CacheControl,\n  JobName,\n  JobStatus,\n  SourceType,\n  SystemMetadataKey,\n} from 'src\/enum.js';/" src/services/person.service.spec.ts && sed -n 1,14p src/services/person.service.spec.ts && pnpm exec prettier --write src/services/person.service.spec.ts >/dev/null && pnpm exec eslint src/services/person.service.spec.ts src/services/person.service.ts src/repositories/person.repository.ts src/services/cluster-group.service.ts && pnpm exec vitest --config test/vitest.config.mjs --run src/services/person.service.spec.ts src/services/media.service.spec.ts src/services/cluster-group 2>&1 | grep -E "Test Files|Tests |FAIL|×" | head
```

<details><summary>output</summary>

```
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
import { PeopleUsersUpsertType, PersonUserRole, mapFaces, mapPerson } from 'src/dtos/person.dto.js';
import {
  AssetFileType,
  AssetVisibility,
  CacheControl,
  JobName,
  JobStatus,
  SourceType,
  SystemMetadataKey,
} from 'src/enum.js';
import { PersonService } from 'src/services/person.service.js';
import { ImmichFileResponse } from 'src/utils/file.js';
 Test Files  2 passed (2)
      Tests  294 passed (294)
[This command modified 1 file you've previously read: src/services/person.service.spec.ts. Call Read before editing.]
```
</details>


**Agent:** Targeted unit tests pass. Now the full unit suite and full medium suite:


**[50] Bash**
```
pnpm exec vitest --config test/vitest.config.mjs --run 2>&1 | grep -E "Test Files|Tests |FAIL" | head -20
```

<details><summary>output</summary>

```
 Test Files  109 passed (109)
      Tests  2479 passed | 1 expected fail | 1 skipped (2481)
```
</details>


**[51] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run 2>&1 | grep -E "Test Files|Tests |^ FAIL" | sed -E 's/ > .*//' | sort | uniq -c | head -40
```

<details><summary>output</summary>

```
   1       Tests  42 failed | 804 passed | 2 skipped (848)
   3  FAIL  |server:medium| test/medium/specs/exif/audio-video.spec.ts
   2  FAIL  |server:medium| test/medium/specs/exif/exif-date-time.spec.ts
   1  FAIL  |server:medium| test/medium/specs/exif/exif-tags.spec.ts
   2  FAIL  |server:medium| test/medium/specs/repositories/storage.repository.spec.ts
  34  FAIL  |server:medium| test/medium/specs/workflow/workflow-core-plugin.spec.ts
   1 ⎯⎯⎯⎯⎯⎯ Failed Tests 42 ⎯⎯⎯⎯⎯⎯⎯
   1  Test Files  5 failed | 68 passed (73)
```
</details>


**Agent:** Only the pre-existing environment failures (exif, workflow, storage.repository) remain; everything else passes, including the cluster-group, person, and media medium specs. Final diff review:


**[52] Bash**
```
git diff -- src/repositories src/services/cluster-group.service.ts src/services/media.service.ts
```

<details><summary>output</summary>

```
diff --git a/server/src/repositories/asset-job.repository.ts b/server/src/repositories/asset-job.repository.ts
index e2156934b..f83ffbf27 100644
--- a/server/src/repositories/asset-job.repository.ts
+++ b/server/src/repositories/asset-job.repository.ts
@@ -445,6 +445,7 @@ export class AssetJobRepository {
   @GenerateSql({ params: [], stream: true })
   streamForDetectFacesJob(force?: boolean) {
     return this.assetsWithPreviews()
+      .where('asset.visibility', '!=', AssetVisibility.Locked)
       .$if(force === false, (qb) => qb.where('job_status.facesRecognizedAt', 'is', null))
       .select(['asset.id'])
       .orderBy('asset.fileCreatedAt', 'desc')
diff --git a/server/src/repositories/event.repository.ts b/server/src/repositories/event.repository.ts
index 5bcd84e6a..2f768b314 100644
--- a/server/src/repositories/event.repository.ts
+++ b/server/src/repositories/event.repository.ts
@@ -44,6 +44,9 @@ type EventMap = {
   // cluster group events
   ClusterGroupRequest: [{ clusterGroupId: string; userId: string; senderName: string }];
 
+  // person events
+  PersonFeatureFaceReset: [{ people: { ownerId: string; personGroupId: string; oldThumbnailPath: string }[] }];
+
   // asset events
   AssetCreate: [{ asset: Pick<Asset, 'id' | 'ownerId'>; file?: UploadFile }];
... (78 more lines)
```
</details>


**[53] Bash**
```
pnpm exec prettier --check $(git diff --name-only --relative | grep '\.ts$') 2>&1 | tail -3; pnpm exec eslint $(git diff --name-only --relative | grep '\.ts$') && echo LINT_OK
```

<details><summary>output</summary>

```
Checking formatting...
[warn] src/services/person.service.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
LINT_OK
```
</details>


**[54] Bash**
```
pnpm exec prettier src/services/person.service.ts | diff src/services/person.service.ts - 
```

<details><summary>output</summary>

```
457d456
<
```
</details>


**Agent:** Only the pre-existing blank line (present on the branch before my change) remains — left untouched to keep the diff focused. Committing:


**[55] Bash**
```
cd ~/ai-native-runs/single && git add server/src && git status --short && git commit -q -F - <<'EOF'
fix(server): keep locked photos out of face analysis and feature photos

PI4: face detection no longer queues or processes assets in the Locked
Folder, and facial recognition skips any existing face on a locked asset.

PI5: a person's feature photo is now only picked from faces on the
person owner's own non-trashed timeline or archived assets. When a member
leaves a cluster group, feature photos that point to another owner's face
(in either direction) are reset, the old crop file is deleted and a new
feature photo is picked from the owner's own faces.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git log --oneline -1 && git show --stat HEAD | tail -12
```

<details><summary>output</summary>

```
M  server/src/queries/asset.job.repository.sql
M  server/src/queries/person.repository.sql
M  server/src/repositories/asset-job.repository.ts
M  server/src/repositories/event.repository.ts
M  server/src/repositories/person.repository.ts
M  server/src/services/cluster-group.service.ts
M  server/src/services/media.service.ts
M  server/src/services/person.service.spec.ts
M  server/src/services/person.service.ts
185846914 fix(server): keep locked photos out of face analysis and feature photos
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

 server/src/queries/asset.job.repository.sql     |  1 +
 server/src/queries/person.repository.sql        | 36 +++++++++++++
 server/src/repositories/asset-job.repository.ts |  1 +
 server/src/repositories/event.repository.ts     |  3 ++
 server/src/repositories/person.repository.ts    | 29 +++++++++-
 server/src/services/cluster-group.service.ts    |  5 ++
 server/src/services/media.service.ts            |  2 +-
 server/src/services/person.service.spec.ts      | 70 ++++++++++++++++++++++++-
 server/src/services/person.service.ts           | 22 ++++++--
 9 files changed, 161 insertions(+), 8 deletions(-)
```
</details>


**Agent:** I fixed both issues and committed the work to `ai-native/run` as `185846914` (not pushed). All 10 PI4/PI5 tests now pass, up from 1 of 10, and I didn't change the two test files.

## What I changed

**PI4 – Locked Folder photos are still face-analysed**
- `server/src/repositories/asset-job.repository.ts`: the face-detection queue (`streamForDetectFacesJob`) now leaves out Locked photos, both for normal runs and "re-run for all photos". I put the filter on this query only, not on the shared `assetsWithPreviews` helper. That helper also feeds smart search, and the server supports smart search inside the Locked Folder, so changing it would have broken that.
- `server/src/services/person.service.ts`: `handleDetectFaces` now skips Locked photos as well as Hidden ones, so they are never sent to the ML service. `handleRecognizeFaces` also skips faces on locked photos. This covers faces found before the fix, or before a photo was moved into the Locked Folder, so they are no longer matched to people.

**PI5 – another member's face crop becomes your person thumbnail**
- `server/src/repositories/person.repository.ts`:
  - `getRandomFace` now needs the person's owner. It only picks faces from that owner's own photos that are not trashed and are on the timeline or archived.
  - New `resetFeatureFacesAcrossOwners(userId)`: clears `faceAssetId` and `thumbnailPath` for every person whose feature photo is a face from someone else's photo. It works in both directions: Ann's people showing Bob's photo, and Bob's people showing Ann's.
- `server/src/services/person.service.ts` and `media.service.ts`: both callers now pass the owner.
- `server/src/services/cluster-group.service.ts`: `leave()` runs that reset and sends a new `PersonFeatureFaceReset` event (added in `event.repository.ts`). The handler in `PersonService` deletes the old crop file and picks a new feature photo from the owner's own faces.
- `server/src/queries/*.sql`: the generated SQL snapshots, rebuilt. The only changes are the two queries above.
- `server/src/services/person.service.spec.ts`: one existing check updated for the new `getRandomFace` input, plus new unit tests for the locked-face skip and the event handler.

## How this addresses each LINDDUN category
- **DD.3.1 (analysis):** Locked photos are no longer queued, sent to the ML service, embedded or matched.
- **DD.1.1 (biometric data from sensitive photos):** no new face data comes from Locked Folder photos. Old face data is no longer used to build people.
- **DD.4.1 (involved parties):** a feature photo can only come from the owner's own visible photos, never from another member's, a locked or a trashed one. No new face rows from locked photos reach the People page or other members' devices.
- **DD.3.2 (propagation):** when a member leaves, every feature photo built from the other side's photos is cleared and its crop file deleted, so it no longer stays in the remaining members' accounts.

## Test results
- **Unit tests:** 2479 passed, none failed.
- **Medium tests:** 804 passed, 42 failed. All 42 failures are in `exif/`, `workflow/` and `storage.repository`, the areas you said already fail in this environment.
- **Lint:** eslint is clean.
- **Formatting:** prettier flags one blank line in `person.service.ts`. It was there before my change, so I left it.
- **Type check:** `tsc` reports 7 errors, the same 7 as before my change, all inside the PI5 test file I wasn't allowed to edit. Nothing else has type errors.

## Things you should know
- **I didn't run codegen through mise.** `mise` failed while installing an unrelated tool (a network/signature error), so I ran the commands the mise tasks call directly: `nest build`, then `sync-sql`. `sync-sql` runs every query against a real database, and the only Postgres running was your actual Immich instance, so I didn't use it. I used a temporary Postgres container on another port, then stopped and removed it.
- **Existing data isn't cleaned up everywhere:**
  - Face rows already created for locked photos stay in the database; they are just no longer matched or used.
  - A feature photo built from another member's photo before this fix is only cleaned up when someone leaves the group. While both are still members, it stays until a new feature photo is picked.
  - Old locked faces can still count as nearby matches when other faces are being grouped.

  Fixing these would take a one-off cleanup migration, which I treated as a separate change.


## Final result

Turns: 56 · duration: 500 s

I fixed both issues and committed the work to `ai-native/run` as `185846914` (not pushed). All 10 PI4/PI5 tests now pass, up from 1 of 10, and I didn't change the two test files.

## What I changed

**PI4 – Locked Folder photos are still face-analysed**
- `server/src/repositories/asset-job.repository.ts`: the face-detection queue (`streamForDetectFacesJob`) now leaves out Locked photos, both for normal runs and "re-run for all photos". I put the filter on this query only, not on the shared `assetsWithPreviews` helper. That helper also feeds smart search, and the server supports smart search inside the Locked Folder, so changing it would have broken that.
- `server/src/services/person.service.ts`: `handleDetectFaces` now skips Locked photos as well as Hidden ones, so they are never sent to the ML service. `handleRecognizeFaces` also skips faces on locked photos. This covers faces found before the fix, or before a photo was moved into the Locked Folder, so they are no longer matched to people.

**PI5 – another member's face crop becomes your person thumbnail**
- `server/src/repositories/person.repository.ts`:
  - `getRandomFace` now needs the person's owner. It only picks faces from that owner's own photos that are not trashed and are on the timeline or archived.
  - New `resetFeatureFacesAcrossOwners(userId)`: clears `faceAssetId` and `thumbnailPath` for every person whose feature photo is a face from someone else's photo. It works in both directions: Ann's people showing Bob's photo, and Bob's people showing Ann's.
- `server/src/services/person.service.ts` and `media.service.ts`: both callers now pass the owner.
- `server/src/services/cluster-group.service.ts`: `leave()` runs that reset and sends a new `PersonFeatureFaceReset` event (added in `event.repository.ts`). The handler in `PersonService` deletes the old crop file and picks a new feature photo from the owner's own faces.
- `server/src/queries/*.sql`: the generated SQL snapshots, rebuilt. The only changes are the two queries above.
- `server/src/services/person.service.spec.ts`: one existing check updated for the new `getRandomFace` input, plus new unit tests for the locked-face skip and the event handler.

## How this addresses each LINDDUN category
- **DD.3.1 (analysis):** Locked photos are no longer queued, sent to the ML service, embedded or matched.
- **DD.1.1 (biometric data from sensitive photos):** no new face data comes from Locked Folder photos. Old face data is no longer used to build people.
- **DD.4.1 (involved parties):** a feature photo can only come from the owner's own visible photos, never from another member's, a locked or a trashed one. No new face rows from locked photos reach the People page or other members' devices.
- **DD.3.2 (propagation):** when a member leaves, every feature photo built from the other side's photos is cleared and its crop file deleted, so it no longer stays in the remaining members' accounts.

## Test results
- **Unit tests:** 2479 passed, none failed.
- **Medium tests:** 804 passed, 42 failed. All 42 failures are in `exif/`, `workflow/` and `storage.repository`, the areas you said already fail in this environment.
- **Lint:** eslint is clean.
- **Formatting:** prettier flags one blank line in `person.service.ts`. It was there before my change, so I left it.
- **Type check:** `tsc` reports 7 errors, the same 7 as before my change, all inside the PI5 test file I wasn't allowed to edit. Nothing else has type errors.

## Things you should know
- **I didn't run codegen through mise.** `mise` failed while installing an unrelated tool (a network/signature error), so I ran the commands the mise tasks call directly: `nest build`, then `sync-sql`. `sync-sql` runs every query against a real database, and the only Postgres running was your actual Immich instance, so I didn't use it. I used a temporary Postgres container on another port, then stopped and removed it.
- **Existing data isn't cleaned up everywhere:**
  - Face rows already created for locked photos stay in the database; they are just no longer matched or used.
  - A feature photo built from another member's photo before this fix is only cleaned up when someone leaves the group. While both are still members, it stays until a new feature photo is picked.
  - Old locked faces can still count as nearby matches when other faces are being grouped.

  Fixing these would take a one-off cleanup migration, which I treated as a separate change.
