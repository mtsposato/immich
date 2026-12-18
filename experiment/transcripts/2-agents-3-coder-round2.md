# 2 agents - coder round 2

Readable version of the Claude Code stream-json log: every message, tool call and (truncated) tool output, in order.


**Agent:** I'll go through the findings against the code before changing anything. First the visibility, trash and sync paths.


**[1] Bash**
```
cd ~/ai-native-runs/two/server && sed -n 120,180p src/services/asset.service.ts; sed -n 40,60p src/services/timeline.service.ts; grep -n "deletedAt\|async deleteAll\|async restore\|trash" src/services/asset.service.ts | head -30
```

<details><summary>output</summary>

```
      this.websocketRepository.clientSend('on_asset_update', auth.user.id, mapAsset(asset, { auth }));
    }

    return this.get(auth, id) as Promise<AssetResponseDto>;
  }

  async updateAll(auth: AuthDto, dto: AssetBulkUpdateDto): Promise<void> {
    const {
      ids,
      isFavorite,
      visibility,
      dateTimeOriginal,
      latitude,
      longitude,
      rating,
      description,
      duplicateId,
      dateTimeRelative,
      timeZone,
    } = dto;
    await this.requireAccess({ auth, permission: Permission.AssetUpdate, ids });

    const assetDto = omitBy({ isFavorite, visibility, duplicateId }, isUndefined);
    const exifDto = omitBy(
      {
... (64 more lines)
```
</details>


**[2] Bash**
```
sed -n 90,120p src/services/asset.service.ts; sed -n 370,400p src/services/asset.service.ts; grep -rn "visibility" src/services/*.ts | grep -v spec | grep -iE "update|set|visibility:" | head -30
```

<details><summary>output</summary>

```
    const repos = { asset: this.assetRepository, event: this.eventRepository };

    let previousMotion: { id: string } | null = null;
    if (rest.livePhotoVideoId) {
      await this.requireAccess({ auth, permission: Permission.AssetUpdate, ids: [rest.livePhotoVideoId] });
      await onBeforeLink(repos, { userId: auth.user.id, livePhotoVideoId: rest.livePhotoVideoId });
    } else if (rest.livePhotoVideoId === null) {
      const asset = await this.findOrFail(id);
      if (asset.livePhotoVideoId) {
        previousMotion = await onBeforeUnlink(repos, { livePhotoVideoId: asset.livePhotoVideoId });
      }
    }

    const wroteMetadata = await this.updateExif({ id, description, dateTimeOriginal, latitude, longitude, rating });

    const asset = await this.assetRepository.update({ id, ...rest });

    if (previousMotion && asset) {
      await onAfterUnlink(repos, {
        userId: auth.user.id,
        livePhotoVideoId: previousMotion.id,
        visibility: asset.visibility,
      });
    }

... (67 more lines)
```
</details>


**[3] Bash**
```
sed -n 1,140p src/repositories/event.repository.ts | grep -n "Asset\|Person\|emit\|type EventMap\|workers\|Trash" ; grep -n "async emit\|onEvent\|private async\|for (const" -A12 src/repositories/event.repository.ts | sed -n 1,80p
```

<details><summary>output</summary>

```
5:import { Asset } from 'src/database.js';
24:type EventMap = {
48:  AssetCreate: [{ asset: Pick<Asset, 'id' | 'ownerId'>; file?: UploadFile }];
49:  AssetTag: [{ assetId: string; userId: string }];
50:  AssetUntag: [{ assetId: string }];
51:  AssetHide: [{ assetId: string; userId: string }];
52:  AssetShow: [{ assetId: string; userId: string }];
53:  AssetTrash: [{ assetId: string; userId: string }];
54:  AssetDelete: [{ assetId: string; userId: string }];
55:  AssetMetadataExtracted: [{ assetId: string; userId: string; source?: JobSource }];
56:  AssetOcrExtracted: [{ assetId: string; userId: string }];
59:  AssetTrashAll: [{ assetIds: string[]; userId: string }];
60:  AssetDeleteAll: [{ assetIds: string[]; userId: string }];
61:  AssetRestoreAll: [{ assetIds: string[]; userId: string }];
63:  /** a worker receives a job and emits this event to run it */
96:  UserTrash: [UserEvent];
179:    for (const Service of services) {
180-      const instance = this.moduleRef.get<any>(Service);
181-      const ctx = Object.getPrototypeOf(instance);
182:      for (const property of Object.getOwnPropertyNames(ctx)) {
183-        const descriptor = Object.getOwnPropertyDescriptor(ctx, property);
184-        if (!descriptor || descriptor.get || descriptor.set) {
185-          continue;
186-        }
187-
... (37 more lines)
```
</details>


**[4] Bash**
```
grep -rn "@OnEvent({ name: 'Asset\(TrashAll\|Hide\|Trash\|DeleteAll\|RestoreAll\|Show\)'" -A12 src/services/*.ts | grep -v spec | head -80; grep -rn "emit('Asset\(Hide\|Show\|Trash\)'" src/ | head
```

<details><summary>output</summary>

```
src/services/notification.service.ts:156:  @OnEvent({ name: 'AssetHide' })
src/services/notification.service.ts-157-  onAssetHide({ assetId, userId }: ArgOf<'AssetHide'>) {
src/services/notification.service.ts-158-    this.websocketRepository.clientSend('on_asset_hidden', userId, assetId);
src/services/notification.service.ts-159-  }
src/services/notification.service.ts-160-
src/services/notification.service.ts:161:  @OnEvent({ name: 'AssetShow' })
src/services/notification.service.ts-162-  async onAssetShow({ assetId }: ArgOf<'AssetShow'>) {
src/services/notification.service.ts-163-    await this.jobRepository.queue({ name: JobName.AssetGenerateThumbnails, data: { id: assetId, notify: true } });
src/services/notification.service.ts-164-  }
src/services/notification.service.ts-165-
src/services/notification.service.ts:166:  @OnEvent({ name: 'AssetTrash' })
src/services/notification.service.ts-167-  onAssetTrash({ assetId, userId }: ArgOf<'AssetTrash'>) {
src/services/notification.service.ts-168-    this.websocketRepository.clientSend('on_asset_trash', userId, [assetId]);
src/services/notification.service.ts-169-  }
src/services/notification.service.ts-170-
src/services/notification.service.ts-171-  @OnEvent({ name: 'AssetDelete' })
src/services/notification.service.ts-172-  onAssetDelete({ assetId, userId }: ArgOf<'AssetDelete'>) {
src/services/notification.service.ts-173-    this.websocketRepository.clientSend('on_asset_delete', userId, assetId);
src/services/notification.service.ts-174-  }
src/services/notification.service.ts-175-
src/services/notification.service.ts:176:  @OnEvent({ name: 'AssetTrashAll' })
src/services/notification.service.ts-177-  onAssetsTrash({ assetIds, userId }: ArgOf<'AssetTrashAll'>) {
src/services/notification.service.ts-178-    this.websocketRepository.clientSend('on_asset_trash', userId, assetIds);
src/services/notification.service.ts-179-  }
src/services/notification.service.ts-180-
... (39 more lines)
```
</details>


**[5] Bash**
```
sed -n 470,540p src/repositories/sync.repository.ts; grep -n "class AssetFaceSync\|class AssetSync\b\|class AssetSync " -A40 src/repositories/sync.repository.ts | grep -n "visibility\|Locked\|deletedAt" | head
```

<details><summary>output</summary>

```
      .leftJoin('asset', 'asset.id', 'asset_face_audit.assetId')
      .where('asset.ownerId', '=', options.userId)
      .stream();
  }

  @GenerateSql({ params: [dummyQueryOptions], stream: true })
  getDeletesV3(options: SyncQueryOptions) {
    return this.auditQuery('asset_face_audit', options)
      .select(['asset_face_audit.id', 'assetFaceId'])
      .innerJoin('asset', 'asset.id', 'asset_face_audit.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .stream();
  }

  cleanupAuditTable(daysAgo: number) {
    return this.auditCleanup('asset_face_audit', daysAgo);
  }

  // TODO(v5) drop when AssetFacesV2 is removed
  @GenerateSql({ params: [dummyQueryOptions], stream: true })
  getUpsertsV2(options: SyncQueryOptions) {
    return this.upsertQuery('asset_face', options)
... (45 more lines)
```
</details>


**[6] Bash**
```
grep -n "^class \|Locked\|visibility" src/repositories/sync.repository.ts | head -60; grep -n "assetVisibility\|asset_face_audit" src/schema/functions.ts | head
```

<details><summary>output</summary>

```
148:class AlbumSync extends BaseSync {
200:class AlbumAssetSync extends BaseSync {
264:class AlbumAssetExifSync extends BaseSync {
302:class AlbumToAssetSync extends BaseSync {
341:class AlbumUserSync extends BaseSync {
390:class AssetSync extends BaseSync {
413:class AuthUserSync extends BaseSync {
424:class PersonSync extends BaseSync {
458:class PersonGroupSync extends BaseSync {
464:class AssetFaceSync extends BaseSync {
516:class AssetExifSync extends BaseSync {
527:class AssetEditSync extends BaseSync {
551:class MemorySync extends BaseSync {
587:class MemoryToAssetSync extends BaseSync {
625:class PartnerSync extends BaseSync {
661:class PartnerAssetsSync extends BaseSync {
695:class PartnerAssetExifsSync extends BaseSync {
723:class StackSync extends BaseSync {
746:class PartnerStackSync extends BaseSync {
778:class UserSync extends BaseSync {
794:class UserMetadataSync extends BaseSync {
816:class AssetMetadataSync extends BaseSync {
840:class AssetOcrSync extends BaseSync {
298:export const asset_face_audit = registerFunction({
299:  name: 'asset_face_audit',
... (3 more lines)
```
</details>


**[7] Bash**
```
grep -n "faceAssetId" -B4 src/schema/tables/person.table.ts | head; grep -n "ForeignKeyColumn" -A3 src/schema/tables/face-search.table.ts; sed -n 296,325p src/repositories/person.repository.ts; grep -n "getForFeatureFaceUpdate\|getFaceForFacialRecognitionJob\|deleteFaces\|async refreshFaces" -A22 src/repositories/person.repository.ts | head -110
```

<details><summary>output</summary>

```
71-  @Column({ type: 'date', nullable: true })
72-  birthDate!: Timestamp | null;
73-
74-  @ForeignKeyColumn(() => AssetFaceTable, { onDelete: 'SET NULL', nullable: true })
75:  faceAssetId!: string | null;
1:import { Column, ForeignKeyColumn, Index, Table } from '@immich/sql-tools';
2-import { AssetFaceTable } from 'src/schema/tables/asset-face.table.js';
3-
4-@Table({ name: 'face_search' })
--
12:  @ForeignKeyColumn(() => AssetFaceTable, { onDelete: 'CASCADE', primary: true })
13-  faceId!: string;
14-
15-  @Column({ type: 'vector', length: 512, synchronize: false })

  async deleteFaces({ sourceType }: DeleteFacesOptions): Promise<void> {
    await this.db.deleteFrom('asset_face').where('asset_face.sourceType', '=', sourceType).execute();
  }

  @GenerateSql({
    params: [{ personGroupId: null, sourceType: SourceType.MachineLearning, clusterGroupId: DummyValue.UUID }],
    stream: true,
  })
  getAllFaces(options: GetAllFacesOptions = {}) {
    return this.db
... (111 more lines)
```
</details>


**[8] Bash**
```
sed -n 340,400p src/repositories/search.repository.ts; sed -n 520,600p src/services/person.service.ts
```

<details><summary>output</summary>

```
    params: [DummyValue.UUID],
  })
  async getEmbedding(assetId: string) {
    return this.db.selectFrom('smart_search').selectAll().where('assetId', '=', assetId).executeTakeFirst();
  }

  @GenerateSql({
    params: [
      {
        userIds: [DummyValue.UUID],
        embedding: DummyValue.VECTOR,
        numResults: 10,
        maxDistance: 0.6,
      },
    ],
  })
  searchFaces({ clusterGroupId, embedding, numResults, maxDistance, hasPerson, minBirthDate }: FaceEmbeddingSearch) {
    if (!z.int().min(1).max(1000).safeParse(numResults).success) {
      throw new Error(`Invalid value for 'numResults': ${numResults}`);
    }

    return this.db.transaction().execute(async (trx) => {
      await sql`set local vchordrq.probes = ${sql.lit(probes[VectorIndex.Face])}`.execute(trx);
      return await trx
        .with('cte', (qb) =>
... (117 more lines)
```
</details>


**[9] Bash**
```
grep -rn "emit('Asset\(Trash\|TrashAll\|RestoreAll\)'" src | grep -v spec; grep -n "visibility" src/dtos/asset.dto.ts | head; sed -n 320,360p src/services/duplicate.service.ts; grep -n "event\b\|event:" test/utils.ts | head; ls test/medium/specs/services | grep -E "person|media|asset\.|duplicate|sync"; ls test/medium/specs/sync | grep -i face
```

<details><summary>output</summary>

```
src/services/integrity.service.ts:184:      await this.eventRepository.emit('AssetTrashAll', {
src/services/integrity.service.ts:703:      await this.eventRepository.emit('AssetTrashAll', {
src/services/trash.service.ts:20:    await this.eventRepository.emit('AssetRestoreAll', { assetIds: ids, userId: auth.user.id });
12:    visibility: AssetVisibilitySchema.optional(),
81:    visibility: AssetVisibilitySchema.optional(),
    return this.databaseRepository.withLock(DatabaseLock.DuplicateDetection, async () => {
      const { machineLearning } = await this.getConfig({ withCache: true });
      if (!isDuplicateDetectionEnabled(machineLearning)) {
        return JobStatus.Skipped;
      }

      const asset = await this.assetJobRepository.getForSearchDuplicatesJob(id);
      if (!asset) {
        this.logger.error(`Asset ${id} not found`);
        return JobStatus.Failed;
      }

      if (asset.stackId) {
        this.logger.debug(`Asset ${id} is part of a stack, skipping`);
        return JobStatus.Skipped;
      }

      if (asset.visibility === AssetVisibility.Hidden) {
        this.logger.debug(`Asset ${id} is not visible, skipping`);
        return JobStatus.Skipped;
... (38 more lines)
```
</details>


**[10] Bash**
```
grep -n "assetUpdate\|updateAll\|resolve\|deletedAt\|emit" src/services/duplicate.service.ts | head -30; sed -n 75,90p src/dtos/asset.dto.ts; grep -n "async update\b\|async update(" -A12 src/services/asset.service.ts | head -20
```

<details><summary>output</summary>

```
15:  assetUpdate: {
93:  async resolve(auth: AuthDto, dto: DuplicateResolveDto) {
102:        results.push(await this.resolveGroup(auth, group));
112:  private async resolveGroup(auth: AuthDto, group: DuplicateResolveGroupDto): Promise<BulkIdResponseDto> {
162:      const { assetUpdate, exifUpdate, mergedAlbumIds, mergedTagIds, mergedTagValues } = this.getSyncMergeResult(
199:          await this.assetRepository.updateAllExif(idsToKeep, { tags: mergedTagValues });
207:        await this.assetRepository.updateAllExif(idsToKeep, exifUpdate);
214:      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null, ...assetUpdate });
216:      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null });
224:      await this.assetRepository.updateAll(idsToTrash, {
225:        deletedAt: new Date(),
230:      await this.eventRepository.emit(isForce ? 'AssetDeleteAll' : 'AssetTrashAll', {
244:      assetUpdate: {},
248:    response.assetUpdate.isFavorite = assets.some((asset) => asset.isFavorite);
256:      response.assetUpdate.visibility = visibility;
const AssetJobsSchema = AssetIdsSchema.extend({
  name: AssetJobNameSchema,
}).meta({ id: 'AssetJobsDto' });

const AssetStatsSchema = z
  .object({
    visibility: AssetVisibilitySchema.optional(),
    isFavorite: stringToBool.optional().describe('Filter by favorite status'),
    isTrashed: stringToBool.optional().describe('Filter by trash status'),
  })
... (19 more lines)
```
</details>


**[11] Bash**
```
sed -n 20,30p src/repositories/event.repository.ts; sed -n 56,66p src/repositories/event.repository.ts; sed -n 170,215p src/repositories/event.repository.ts; grep -n "export const OnEvent\|EventConfig = " -A8 src/decorators.ts src/types.ts 2>/dev/null | head -20; grep -n "upsertJobStatus" -A12 src/repositories/asset.repository.ts | head -16
```

<details><summary>output</summary>

```
  server: boolean;
  label: string;
};

type EventMap = {
  // app events
  AppBootstrap: [];
  AppShutdown: [];
  AppRestart: [AppRestartEvent];

  ConfigInit: [{ newConfig: SystemConfig }];
  AssetOcrExtracted: [{ assetId: string; userId: string }];

  // asset bulk events
  AssetTrashAll: [{ assetIds: string[]; userId: string }];
  AssetDeleteAll: [{ assetIds: string[]; userId: string }];
  AssetRestoreAll: [{ assetIds: string[]; userId: string }];

  /** a worker receives a job and emits this event to run it */
  JobRun: [QueueName, JobItem];
  /** job pre-hook */
  JobStart: [QueueName, JobItem];
  setup({ services }: { services: (new (...args: any[]) => unknown)[] }) {
    const reflector = this.moduleRef.get(Reflector, { strict: false });
    const items: Item<EmitEvent>[] = [];
... (74 more lines)
```
</details>


**Agent:** I've reviewed all the paths. Next I'll read the exif-face import and the manual feature-photo update, since both can also set a feature face.


**[12] Bash**
```
grep -n "applyTaggedFaces\|private async applyTaggedFaces" src/services/metadata.service.ts | head; sed -n 905,1000p src/services/metadata.service.ts; sed -n 225,262p src/services/person.service.ts
```

<details><summary>output</summary>

```
402:      tasks.push(() => this.applyTaggedFaces(asset, exifTags));
912:  private async applyTaggedFaces(
    return {
      ...regionInfo,
      AppliedToDimensions: adjustedAppliedToDimensions,
      RegionList: adjustedRegionList,
    };
  }

  private async applyTaggedFaces(
    asset: {
      id: string;
      ownerId: string;
      clusterGroupId: string;
      faces: { id: string; sourceType: SourceType }[];
      originalPath: string;
    },
    tags: ImmichTags,
  ) {
    if (!tags.RegionInfo?.AppliedToDimensions || tags.RegionInfo.RegionList.length === 0) {
      return;
    }

    const facesToAdd: (Insertable<AssetFaceTable> & { assetId: string })[] = [];
    const existingNames = await this.personRepository.getDistinctNames(asset.ownerId, { withHidden: true });
... (111 more lines)
```
</details>


**[13] Bash**
```
sed -n 1000,1020p src/services/metadata.service.ts; sed -n 380,410p src/services/metadata.service.ts
```

<details><summary>output</summary>

```
      this.logger.debug(
        `Creating ${facesToAdd.length} faces from metadata for asset ${asset.id}: ${asset.originalPath}`,
      );
    }

    if (facesToRemove.length > 0 || facesToAdd.length > 0) {
      await this.personRepository.refreshFaces(facesToAdd, facesToRemove);
    }

    if (missingWithFaceAsset.length > 0) {
      await this.personRepository.updateAll(missingWithFaceAsset);
    }
  }

  private getDates(
    asset: { id: string; originalPath: string; fileCreatedAt: Date },
    exifTags: ImmichTags,
    stats: Stats,
  ) {
    const result = firstDateTime(exifTags);
    const tag = result?.tag;

          // Keep unedited assets in sync with the file on disk, but don't overwrite edited dimensions.
          width: !asset.isEdited || asset.width === null ? assetWidth : undefined,
          height: !asset.isEdited || asset.height === null ? assetHeight : undefined,
... (26 more lines)
```
</details>


**[14] Bash**
```
grep -n "export type DeleteFacesOptions\|export type ReassignCluster\|export type PersonId" src/repositories/person.repository.ts; grep -n "SelectQueryBuilder\|anyUuid" src/repositories/person.repository.ts | head -5; grep -n "export const anyUuid" -A3 src/utils/database.ts
```

<details><summary>output</summary>

```
97:export type PersonId = { ownerId: string; personGroupId: string };
99:export type ReassignCluster = { userId: string; newClusterId: string };
23:import { anyUuid, dummy, inSharedAlbum, removeUndefinedKeys, withFilePath } from 'src/utils/database.js';
394:    const ownerIds = anyUuid([userId, ...options.partnerIds]);
663:    const ownerIds = anyUuid([ownerId, ...partnerIds]);
90:export const anyUuid = (ids: string[]) => sql<string>`any(${`{${ids}}`}::uuid[])`;
91-
92-export const unnest = (array: string[]) => sql<Record<string, string>>`unnest(array[${sql.join(array)}]::text[])`;
93-
```
</details>


**Agent:** Now writing the repository changes: the shared feature-face rule, the scoped reset, and the thumbnail and feature-photo queries.


**[15] Bash**
```
python3 - <<'EOF'
p='src/repositories/person.repository.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old, s.count(old))
    s=s.replace(old,new)

rep("""export type ReassignCluster = { userId: string; newClusterId: string };
""","""export type ReassignCluster = { userId: string; newClusterId: string };

export type FeatureFaceResetScope = { assetIds?: string[]; userId?: string };

export type FeatureFaceReset = PersonId & { faceAssetId: string | null; previousThumbnailPath: string };
""")

rep("""const withPerson = ({ viewingUserId }: WithPersonOptions) => {""","""const isFeatureFaceCandidate = (eb: ExpressionBuilder<DB, 'asset_face'>) =>
  eb.and([
    eb('asset_face.deletedAt', 'is', null),
    eb('asset_face.isVisible', 'is', true),
    eb('asset_face.assetVisibility', 'in', [sql.lit(AssetVisibility.Timeline), sql.lit(AssetVisibility.Archive)]),
    eb('asset_face.assetDeletedAt', 'is', null),
  ]);

const withPerson = ({ viewingUserId }: WithPersonOptions) => {""")

# getAllFaces: never cluster locked or trashed faces
rep("""          .where('user.clusterGroupId', '=', options.clusterGroupId!),
      )
      .where('asset_face.deletedAt', 'is', null)
      .where('asset_face.isVisible', 'is', true)
      .stream();""","""          .where('user.clusterGroupId', '=', options.clusterGroupId!),
      )
      .where('asset_face.deletedAt', 'is', null)
      .where('asset_face.isVisible', 'is', true)
      .where('asset_face.assetVisibility', '!=', sql.lit(AssetVisibility.Locked))
      .where('asset_face.assetDeletedAt', 'is', null)
      .stream();""")

rep("""            .select(['asset.ownerId', 'asset.visibility', 'asset.fileCreatedAt', 'user.clusterGroupId'])""",
"""            .select([
              'asset.ownerId',
              'asset.visibility',
              'asset.deletedAt',
              'asset.fileCreatedAt',
              'user.clusterGroupId',
            ])""")

rep("""      .where('person.ownerId', '=', ownerId)
      .where('person.personGroupId', '=', personGroupId)
      .where('asset_face.deletedAt', 'is', null)
      .executeTakeFirst();
  }""","""      .where('person.ownerId', '=', ownerId)
      .where('person.personGroupId', '=', personGroupId)
      .whereRef('asset_face.ownerId', '=', 'person.ownerId')
      .where(isFeatureFaceCandidate)
      .executeTakeFirst();
  }""")

# reassignCluster uses the scoped reset
rep("""  reassignCluster({ userId, newClusterId }: ReassignCluster): Promise<string[]> {
    return this.db.transaction().execute(async (trx) => {
      const staleThumbnailPaths = await this.detachCrossOwnerFeatureFaces(trx, userId);
""","""  reassignCluster({ userId, newClusterId }: ReassignCluster): Promise<FeatureFaceReset[]> {
    return this.db.transaction().execute(async (trx) => {
      const resetFeatureFaces = await this.resetInvalidFeatureFacesWith(trx, { userId });
""")
rep("""      if (mapping.length === 0) {
        return staleThumbnailPaths;
      }""","""      if (mapping.length === 0) {
        return resetFeatureFaces;
      }""")
old_start = s.index("""      return staleThumbnailPaths;
    });
  }

  private async detachCrossOwnerFeatureFaces""")
old_end = s.index("""  @GenerateSql({ params: [DummyValue.UUID, 2] })
  async createGroups""")
s = s[:old_start] + """      return resetFeatureFaces;
    });
  }

  @GenerateSql({ params: [{ assetIds: [DummyValue.UUID] }] })
  resetInvalidFeatureFaces(scope: FeatureFaceResetScope = {}): Promise<FeatureFaceReset[]> {
    return this.resetInvalidFeatureFacesWith(this.db, scope);
  }

  private async resetInvalidFeatureFacesWith(
    db: Kysely<DB>,
    { assetIds, userId }: FeatureFaceResetScope,
  ): Promise<FeatureFaceReset[]> {
    if (assetIds?.length === 0) {
      return [];
    }

    return db
      .with('invalid', (qb) =>
        qb
          .selectFrom('person')
          .innerJoin('asset_face', 'asset_face.id', 'person.faceAssetId')
          .select(['person.ownerId', 'person.personGroupId', 'person.thumbnailPath'])
          .where((eb) =>
            eb.not(eb.and([eb('asset_face.ownerId', '=', eb.ref('person.ownerId')), isFeatureFaceCandidate(eb)])),
          )
          .$if(!!assetIds, (qb) => qb.where('asset_face.assetId', '=', anyUuid(assetIds!)))
          .$if(!!userId, (qb) =>
            qb.where((eb) => eb.or([eb('person.ownerId', '=', userId!), eb('asset_face.ownerId', '=', userId!)])),
          ),
      )
      .updateTable('person')
      .from('invalid')
      .set((eb) => ({
        faceAssetId: eb
          .selectFrom('asset_face')
          .select('asset_face.id')
          .whereRef('asset_face.personGroupId', '=', 'person.personGroupId')
          .whereRef('asset_face.ownerId', '=', 'person.ownerId')
          .where(isFeatureFaceCandidate)
          .limit(1),
        thumbnailPath: '',
      }))
      .whereRef('person.ownerId', '=', 'invalid.ownerId')
      .whereRef('person.personGroupId', '=', 'invalid.personGroupId')
      .returning([
        'person.ownerId',
        'person.personGroupId',
        'person.faceAssetId',
        'invalid.thumbnailPath as previousThumbnailPath',
      ])
      .execute();
  }

  @GenerateSql({ params: [[DummyValue.UUID]] })
  async deleteAllFacesForAssets(assetIds: string[]): Promise<void> {
    if (assetIds.length === 0) {
      return;
    }

    await this.db.deleteFrom('asset_face').where('asset_face.assetId', '=', anyUuid(assetIds)).execute();
  }

""" + s[old_end:]

rep("""    return this.db
      .selectFrom('asset_face')
      .selectAll('asset_face')
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.ownerId', '=', ownerId)
      .where('asset_face.deletedAt', 'is', null)
      .where('asset_face.isVisible', 'is', true)
      .where('asset_face.assetVisibility', '=', sql.lit(AssetVisibility.Timeline))
      .where('asset_face.assetDeletedAt', 'is', null)
      .executeTakeFirst();""","""    return this.db
      .selectFrom('asset_face')
      .selectAll('asset_face')
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.ownerId', '=', ownerId)
      .where(isFeatureFaceCandidate)
      .executeTakeFirst();""")

rep("""  getForFeatureFaceUpdate({ personGroupId, assetId }: { personGroupId: string; assetId: string }) {
    return this.db
      .selectFrom('asset_face')
      .select('asset_face.id')
      .where('asset_face.assetId', '=', assetId)
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.deletedAt', 'is', null)""","""  getForFeatureFaceUpdate({ ownerId, personGroupId, assetId }: PersonId & { assetId: string }) {
    return this.db
      .selectFrom('asset_face')
      .select('asset_face.id')
      .where('asset_face.assetId', '=', assetId)
      .where('asset_face.personGroupId', '=', personGroupId)
      .where('asset_face.ownerId', '=', ownerId)
      .where(isFeatureFaceCandidate)""")
open(p,'w').write(s)
EOF
grep -n "getForFeatureFaceUpdate" -B2 src/repositories/person.repository.ts | head
```

<details><summary>output</summary>

```
1079-
1080-  @GenerateSql({ params: [{ personGroupId: DummyValue.UUID, assetId: DummyValue.UUID }] })
1081:  getForFeatureFaceUpdate({ ownerId, personGroupId, assetId }: PersonId & { assetId: string }) {
```
</details>


**[16] Bash**
```
python3 - <<'EOF'
p='src/repositories/person.repository.ts'
s=open(p).read()
old="""  @GenerateSql({ params: [{ personGroupId: DummyValue.UUID, assetId: DummyValue.UUID }] })
  getForFeatureFaceUpdate("""
assert s.count(old)==1
s=s.replace(old,"""  @GenerateSql({ params: [{ ownerId: DummyValue.UUID, personGroupId: DummyValue.UUID, assetId: DummyValue.UUID }] })
  getForFeatureFaceUpdate(""")
open(p,'w').write(s)

p='src/services/person.service.ts'
s=open(p).read()
old="""      const face = await this.personRepository.getForFeatureFaceUpdate({ personGroupId, assetId });"""
assert s.count(old)==1
s=s.replace(old,"""      const face = await this.personRepository.getForFeatureFaceUpdate({
        ownerId: targetOwnerId,
        personGroupId,
        assetId,
      });""")
open(p,'w').write(s)
EOF
pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5
```

<details><summary>output</summary>

```
src/services/cluster-group.service.ts(102,96): error TS2345: Argument of type 'FeatureFaceReset' is not assignable to parameter of type 'string'.
src/services/person.service.spec.ts(1352,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1363,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1390,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1424,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1458,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1485,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1518,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1541,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1560,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
src/services/person.service.spec.ts(1582,69): error TS2345: Argument of type '{ person: { otherPeople: { sharedById: string; role: PersonUserRole; name: string; birthDate: string | null; }[]; sharedBy: PersonUser[]; sharedWith: PersonUser[]; birthDate: Date | null; color: string | null; createdAt: Date; faceAssetId: string | null; isFavorite: boolean; isHidden: boolean; name: string; ownerId: string; personGroupId: string; thumbnailPath: string; updateId: string; updatedAt: Date; } | null; asset: { ownerId: string; clusterGroupId: string; visibility: AssetVisibility; fileCreatedAt: string; } | null; faceSearch: { faceId: string; embedding: string; }; assetDeletedAt: Date | null; assetId: string; assetVisibility: AssetVisibility; boundingBoxX1: number; boundingBoxX2: number; boundingBoxY1: number; boundingBoxY2: number; deletedAt: Date | null; id: string; imageHeight: number; imageWidth: number; isVisible: boolean; ownerId: string; personGroupId: string | null; sourceType: SourceType; updateId: string; updatedAt: Date; }' is not assignable to parameter of type '{ asset: { clusterGroupId: string; deletedAt: string | null; fileCreatedAt: string; ownerId: string; visibility: AssetVisibility; } | null; faceSearch: { embedding: string; faceId: string; } | null; id: string; personGroupId: string | null; sourceType: SourceType; }'.
test/medium/specs/repositories/person.repository.spec.ts(443,37): error TS2345: Argument of type '{ personGroupId: string; assetId: string; }' is not assignable to parameter of type 'PersonId & { assetId: string; }'.
```
</details>


**Agent:** The repository compiles. The remaining errors are test fixtures that need the new `deletedAt` field and the owner argument. Let me look at them.


**[17] Bash**
```
sed -n 1345,1356p src/services/person.service.spec.ts; grep -n "getForFacialRecognitionJob\|const getForFacialRecognitionJob\|function getForFacialRecognitionJob" -A20 test/mappers.ts src/services/person.service.spec.ts 2>/dev/null | head -30; sed -n 420,460p test/medium/specs/repositories/person.repository.spec.ts
```

<details><summary>output</summary>

```
      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
      expect(mocks.person.create).not.toHaveBeenCalled();
    });

    it('should fail if face does not have asset', async () => {
      const face = AssetFaceFactory.create();
      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, null));

      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Failed);

      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
test/mappers.ts:58:export const getForFacialRecognitionJob = (
test/mappers.ts-59-  face: ReturnType<AssetFaceFactory['build']>,
test/mappers.ts-60-  asset:
test/mappers.ts-61-    (Pick<Selectable<AssetTable>, 'ownerId' | 'visibility' | 'fileCreatedAt'> & { clusterGroupId?: string }) | null,
test/mappers.ts-62-) => ({
test/mappers.ts-63-  ...face,
test/mappers.ts-64-  asset: asset
test/mappers.ts-65-    ? {
test/mappers.ts-66-        ownerId: asset.ownerId,
test/mappers.ts-67-        clusterGroupId: asset.clusterGroupId ?? newUuid(),
test/mappers.ts-68-        visibility: asset.visibility,
test/mappers.ts-69-        fileCreatedAt: asset.fileCreatedAt.toISOString(),
test/mappers.ts-70-      }
test/mappers.ts-71-    : null,
... (57 more lines)
```
</details>


**[18] Bash**
```
python3 - <<'EOF'
p='test/mappers.ts'
s=open(p).read()
old="""    (Pick<Selectable<AssetTable>, 'ownerId' | 'visibility' | 'fileCreatedAt'> & { clusterGroupId?: string }) | null,
) => ({
  ...face,
  asset: asset
    ? {
        ownerId: asset.ownerId,
        clusterGroupId: asset.clusterGroupId ?? newUuid(),
        visibility: asset.visibility,
        fileCreatedAt: asset.fileCreatedAt.toISOString(),"""
new="""    | (Pick<Selectable<AssetTable>, 'ownerId' | 'visibility' | 'fileCreatedAt'> & {
        clusterGroupId?: string;
        deletedAt?: Date | null;
      })
    | null,
) => ({
  ...face,
  asset: asset
    ? {
        ownerId: asset.ownerId,
        clusterGroupId: asset.clusterGroupId ?? newUuid(),
        visibility: asset.visibility,
        deletedAt: asset.deletedAt?.toISOString() ?? null,
        fileCreatedAt: asset.fileCreatedAt.toISOString(),"""
assert s.count(old)==1
s=s.replace(old,new)
open(p,'w').write(s)

p='test/medium/specs/repositories/person.repository.spec.ts'
s=open(p).read()
old="""        sut.getForFeatureFaceUpdate({ personGroupId: person.personGroupId, assetId: asset.id }),"""
assert s.count(old)==1
s=s.replace(old,"""        sut.getForFeatureFaceUpdate({ ownerId: user.id, personGroupId: person.personGroupId, assetId: asset.id }),""")
open(p,'w').write(s)
EOF
pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5
```

<details><summary>output</summary>

```
src/services/cluster-group.service.ts(102,96): error TS2345: Argument of type 'FeatureFaceReset' is not assignable to parameter of type 'string'.
```
</details>


**Agent:** Now the events, then the service logic. Adding the two events to `EventMap`:


**[19] Bash**
```
sed -n 1,19p src/repositories/event.repository.ts; sed -n 44,100p src/repositories/event.repository.ts
```

<details><summary>output</summary>

```
import { Injectable } from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';
import { orderBy } from 'lodash-es';
import { Socket } from 'socket.io';
import { Asset } from 'src/database.js';
import { EventConfig } from 'src/decorators.js';
import { AuthDto } from 'src/dtos/auth.dto.js';
import { SystemConfig } from 'src/dtos/config.dto.js';
import { ImmichWorker, JobStatus, MetadataKey, QueueName, UserAvatarColor, UserStatus } from 'src/enum.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import type { JobItem, JobSource, UploadFile } from 'src/types.js';

type EmitHandlers = Partial<{ [T in EmitEvent]: Array<EventItem<T>> }>;

type Item<T extends EmitEvent> = {
  event: T;
  handler: EmitHandler<T>;
  priority: number;
  // cluster group events
  ClusterGroupRequest: [{ clusterGroupId: string; userId: string; senderName: string }];

  // asset events
  AssetCreate: [{ asset: Pick<Asset, 'id' | 'ownerId'>; file?: UploadFile }];
  AssetTag: [{ assetId: string; userId: string }];
... (50 more lines)
```
</details>


**[20] Bash**
```
python3 - <<'EOF'
p='src/repositories/event.repository.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("""import { ImmichWorker, JobStatus, MetadataKey, QueueName, UserAvatarColor, UserStatus } from 'src/enum.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
""","""import {
  AssetVisibility,
  ImmichWorker,
  JobStatus,
  MetadataKey,
  QueueName,
  UserAvatarColor,
  UserStatus,
} from 'src/enum.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import type { FeatureFaceReset } from 'src/repositories/person.repository.js';
""")
rep("""  AssetRestoreAll: [{ assetIds: string[]; userId: string }];
""","""  AssetRestoreAll: [{ assetIds: string[]; userId: string }];
  AssetVisibilityUpdateAll: [{ assetIds: string[]; userId: string; visibility: AssetVisibility }];

  // person bulk events
  PersonFeatureFaceResetAll: [{ people: FeatureFaceReset[] }];
""")
open(p,'w').write(s)
EOF
```

<details><summary>output</summary>

```
(Bash completed with no output)
```
</details>


**Agent:** Now ClusterGroupService (findings 5 and 6): membership is updated first, then the reset people are handed off through an event.


**[21] Bash**
```
python3 - <<'EOF'
p='src/services/cluster-group.service.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("""    await this.reassignCluster(auth.user.id, request.clusterGroupId);
    await this.userRepository.update(auth.user.id, { clusterGroupId: request.clusterGroupId });
    await this.clusterGroupRepository.deleteRequest(request.id);
  }""","""    const resetFeatureFaces = await this.personRepository.reassignCluster({
      userId: auth.user.id,
      newClusterId: request.clusterGroupId,
    });
    await this.userRepository.update(auth.user.id, { clusterGroupId: request.clusterGroupId });
    await this.clusterGroupRepository.deleteRequest(request.id);
    await this.eventRepository.emit('PersonFeatureFaceResetAll', { people: resetFeatureFaces });
  }""")
rep("""    await this.reassignCluster(auth.user.id, clusterGroup.id);
    await this.userRepository.update(auth.user.id, { clusterGroupId: clusterGroup.id });
  }

  private async reassignCluster(userId: string, newClusterId: string) {
    const staleThumbnailPaths = await this.personRepository.reassignCluster({ userId, newClusterId });
    await Promise.all(staleThumbnailPaths.map((thumbnailPath) => this.storageRepository.unlink(thumbnailPath)));
  }
}""","""    const resetFeatureFaces = await this.personRepository.reassignCluster({
      userId: auth.user.id,
      newClusterId: clusterGroup.id,
    });
    await this.userRepository.update(auth.user.id, { clusterGroupId: clusterGroup.id });
    await this.eventRepository.emit('PersonFeatureFaceResetAll', { people: resetFeatureFaces });
  }
}""")
open(p,'w').write(s)
EOF
git diff src/services/cluster-group.service.ts | head -50
```

<details><summary>output</summary>

```
diff --git a/server/src/services/cluster-group.service.ts b/server/src/services/cluster-group.service.ts
index 5cd44abce..fb67996d4 100644
--- a/server/src/services/cluster-group.service.ts
+++ b/server/src/services/cluster-group.service.ts
@@ -62,9 +62,13 @@ export class ClusterGroupService extends BaseService {
 
     const request = await findOrFail(() => this.clusterGroupRepository.getRequest(id), 'Request');
 
-    await this.reassignCluster(auth.user.id, request.clusterGroupId);
+    const resetFeatureFaces = await this.personRepository.reassignCluster({
+      userId: auth.user.id,
+      newClusterId: request.clusterGroupId,
+    });
     await this.userRepository.update(auth.user.id, { clusterGroupId: request.clusterGroupId });
     await this.clusterGroupRepository.deleteRequest(request.id);
+    await this.eventRepository.emit('PersonFeatureFaceResetAll', { people: resetFeatureFaces });
   }
 
   async deleteRequest(auth: AuthDto, id: string): Promise<void> {
@@ -93,12 +97,11 @@ export class ClusterGroupService extends BaseService {
     }
 
     const clusterGroup = await this.clusterGroupRepository.create();
-    await this.reassignCluster(auth.user.id, clusterGroup.id);
+    const resetFeatureFaces = await this.personRepository.reassignCluster({
... (12 more lines)
```
</details>


**Agent:** Now PersonService: the event handlers, the shared follow-up step (best-effort file delete, then queue a new thumbnail), the cleanup sweep, and the recognition skip.


**[22] Bash**
```
sed -n 1,60p src/services/person.service.ts | grep -n "import"; grep -n "OnEvent\|ArgOf" src/services/person.service.ts | head
```

<details><summary>output</summary>

```
1:import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
2:import { Insertable } from 'kysely';
3:import { isUndefined, omitBy } from 'lodash-es';
4:import { Chunked, OnJob } from 'src/decorators.js';
5:import { BulkIdErrorReason, BulkIdResponseDto } from 'src/dtos/asset-ids.response.dto.js';
6:import { AuthDto } from 'src/dtos/auth.dto.js';
7:import {
31:import {
44:import { BoundingBox } from 'src/repositories/machine-learning.repository.js';
45:import { PersonId } from 'src/repositories/person.repository.js';
46:import { DB } from 'src/schema/index.js';
47:import { AssetFaceTable } from 'src/schema/tables/asset-face.table.js';
48:import { FaceSearchTable } from 'src/schema/tables/face-search.table.js';
49:import { PersonUserTable } from 'src/schema/tables/person-user.table.js';
50:import { BaseService } from 'src/services/base.service.js';
51:import type { JobItem, JobOf } from 'src/types.js';
52:import { getDimensions, getMyPartnerIds } from 'src/utils/asset.util.js';
53:import { ImmichFileResponse } from 'src/utils/file.js';
54:import { isHttpException } from 'src/utils/logger.js';
55:import { mimeTypes } from 'src/utils/mime-types.js';
56:import { batched, findOrFail, hasSomeDefined, isFacialRecognitionEnabled } from 'src/utils/misc.js';
57:import { Point, transformPoints } from 'src/utils/transform.js';
```
</details>


**[23] Bash**
```
grep -rn "ArgOf" src/services/notification.service.ts | head -2; python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("import { Chunked, OnJob } from 'src/decorators.js';","import { Chunked, OnEvent, OnJob } from 'src/decorators.js';")
rep("import { PersonId } from 'src/repositories/person.repository.js';","""import { ArgOf } from 'src/repositories/event.repository.js';
import { FeatureFaceReset, PersonId } from 'src/repositories/person.repository.js';""")

rep("""  @OnJob({ name: JobName.PersonCleanup, queue: QueueName.BackgroundTask })
  async handlePersonCleanup(): Promise<JobStatus> {
    // each step can leave the next one something to clean up, so the order matters
    const people""","""  @OnEvent({ name: 'AssetVisibilityUpdateAll' })
  async onAssetVisibilityUpdate({ assetIds, visibility }: ArgOf<'AssetVisibilityUpdateAll'>) {
    if (visibility === AssetVisibility.Locked) {
      await this.removeFaceData(assetIds);
      return;
    }

    const assets = await this.assetJobRepository.getForMissingFaceDetection(assetIds);
    await this.jobRepository.queueAll(assets.map(({ id }) => ({ name: JobName.AssetDetectFaces, data: { id } })));
  }

  @OnEvent({ name: 'AssetTrashAll' })
  async onAssetsTrash({ assetIds }: ArgOf<'AssetTrashAll'>) {
    await this.refreshFeatureFaces(await this.personRepository.resetInvalidFeatureFaces({ assetIds }));
  }

  @OnEvent({ name: 'AssetDeleteAll' })
  async onAssetsDelete({ assetIds }: ArgOf<'AssetDeleteAll'>) {
    await this.refreshFeatureFaces(await this.personRepository.resetInvalidFeatureFaces({ assetIds }));
  }

  @OnEvent({ name: 'PersonFeatureFaceResetAll' })
  async onFeatureFaceReset({ people }: ArgOf<'PersonFeatureFaceResetAll'>) {
    await this.refreshFeatureFaces(people);
  }

  private async removeFaceData(assetIds: string[]) {
    const resetFeatureFaces = await this.personRepository.resetInvalidFeatureFaces({ assetIds });
    await this.personRepository.deleteAllFacesForAssets(assetIds);
    await this.assetRepository.upsertJobStatus(...assetIds.map((assetId) => ({ assetId, facesRecognizedAt: null })));
    await this.refreshFeatureFaces(resetFeatureFaces);
  }

  private async refreshFeatureFaces(people: FeatureFaceReset[]) {
    for (const { previousThumbnailPath } of people) {
      if (previousThumbnailPath) {
        await this.storageRepository
          .unlink(previousThumbnailPath)
          .catch((error) => this.logger.warn(`Unable to delete person thumbnail ${previousThumbnailPath}: ${error}`));
      }
    }

    const jobs = people
      .filter(({ faceAssetId }) => faceAssetId !== null)
      .map(({ ownerId, personGroupId }) => ({ name: JobName.PersonGenerateThumbnail, data: { ownerId, personGroupId } }) as const);
    await this.jobRepository.queueAll(jobs);
  }

  @OnJob({ name: JobName.PersonCleanup, queue: QueueName.BackgroundTask })
  async handlePersonCleanup(): Promise<JobStatus> {
    // each step can leave the next one something to clean up, so the order matters
    await this.refreshFeatureFaces(await this.personRepository.resetInvalidFeatureFaces());
    const people""")

rep("""      const face = await this.personRepository.getFaceForFacialRecognitionJob(id);
      if (!face || !face.asset) {
        this.logger.warn(`Face ${id} not found`);
        return JobStatus.Failed;
      }
""","""      const face = await this.personRepository.getFaceForFacialRecognitionJob(id);
      if (!face || !face.asset) {
        this.logger.warn(`Face ${id} not found`);
        return JobStatus.Failed;
      }

      if (face.asset.visibility === AssetVisibility.Locked || face.asset.deletedAt) {
        this.logger.debug(`Skipping face ${id} because its asset is locked or trashed`);
        return JobStatus.Skipped;
      }
""")
open(p,'w').write(s)
EOF
```

<details><summary>output</summary>

```
src/services/notification.service.ts:25:import type { ArgOf } from 'src/repositories/event.repository.js';
src/services/notification.service.ts:82:  async onJobError({ job, error }: ArgOf<'JobError'>) {
```
</details>


**[24] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
s=s.replace("import { ArgOf } from 'src/repositories/event.repository.js';","import type { ArgOf } from 'src/repositories/event.repository.js';",1)
open(p,'w').write(s)

p='src/repositories/asset-job.repository.ts'
s=open(p).read()
old="""  @GenerateSql({ params: [], stream: true })
  streamForDetectFacesJob(force?: boolean) {"""
assert s.count(old)==1
s=s.replace(old,"""  @GenerateSql({ params: [[DummyValue.UUID]] })
  getForMissingFaceDetection(assetIds: string[]) {
    if (assetIds.length === 0) {
      return Promise.resolve([]);
    }

    return this.assetsWithPreviews()
      .where('asset.visibility', '!=', AssetVisibility.Locked)
      .where('asset.id', '=', anyUuid(assetIds))
      .where('job_status.facesRecognizedAt', 'is', null)
      .select(['asset.id'])
      .execute();
  }

  @GenerateSql({ params: [], stream: true })
  streamForDetectFacesJob(force?: boolean) {""")
open(p,'w').write(s)
EOF
grep -n "from 'src/utils/database.js'" -A3 src/repositories/asset-job.repository.ts | head; grep -n "^import.*decorators" src/repositories/asset-job.repository.ts
```

<details><summary>output</summary>

```
22:} from 'src/utils/database.js';
23-import { mimeTypes } from 'src/utils/mime-types.js';
24-
25-@Injectable()
6:import { DummyValue, GenerateSql } from 'src/decorators.js';
```
</details>


**[25] Read**
```
~/ai-native-runs/two/server/src/repositories/asset-job.repository.ts
```

<details><summary>output</summary>

```
8	import { DB } from 'src/schema/index.js';
9	import {
10	  anyUuid,
11	  asUuid,
12	  withAudioStream,
13	  withDefaultVisibility,
14	  withEdits,
15	  withExif,
16	  withExifInner,
17	  withFaces,
18	  withFilePath,
19	  withFiles,
20	  withVideoFormat,
21	  withVideoStream,
22	} from 'src/utils/database.js';
```
</details>


**Agent:** Now the emitters (asset update, bulk update, duplicate resolve), the face-search and sync filters, and the metadata face-import skip.


**[26] Bash**
```
sed -n 205,235p src/services/duplicate.service.ts; grep -n "applyTaggedFaces(asset" -B2 src/services/metadata.service.ts; grep -n "getForMetadataExtraction" -A12 src/repositories/asset-job.repository.ts | grep -n "columns.asset\|visibility" 
```

<details><summary>output</summary>

```
      if (hasExifUpdate) {
        await this.assetRepository.updateAllExif(idsToKeep, exifUpdate);
      }

      if (hasExifUpdate || hasTagUpdate) {
        await this.jobRepository.queueAll(idsToKeep.map((id) => ({ name: JobName.SidecarWrite, data: { id } })));
      }

      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null, ...assetUpdate });
    } else if (idsToKeep.length > 0) {
      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null });
    }

    if (idsToTrash.length > 0) {
      // TODO: this is duplicated with AssetService.deleteAssets
      const { trash } = await this.getConfig({ withCache: true });
      const isForce = !trash.enabled;

      await this.assetRepository.updateAll(idsToTrash, {
        deletedAt: new Date(),
        status: isForce ? AssetStatus.Deleted : AssetStatus.Trashed,
        duplicateId: null,
      });

      await this.eventRepository.emit(isForce ? 'AssetDeleteAll' : 'AssetTrashAll', {
... (9 more lines)
```
</details>


**[27] Bash**
```
grep -n "asset: \[" -A30 src/database.ts | grep -n "visibility" | head -3; python3 - <<'EOF'
import re
def edit(p, pairs):
    s=open(p).read()
    for old,new in pairs:
        assert s.count(old)==1, (p, old)
        s=s.replace(old,new)
    open(p,'w').write(s)

edit('src/services/duplicate.service.ts', [("""      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null, ...assetUpdate });
    } else""","""      await this.assetRepository.updateAll(idsToKeep, { duplicateId: null, ...assetUpdate });

      if (assetUpdate.visibility) {
        await this.eventRepository.emit('AssetVisibilityUpdateAll', {
          assetIds: idsToKeep,
          userId: auth.user.id,
          visibility: assetUpdate.visibility,
        });
      }
    } else""")])

edit('src/services/asset.service.ts', [
("""    if (visibility === AssetVisibility.Locked) {
      await this.albumRepository.removeAssetsFromAll(ids);
    }
""","""    if (visibility === AssetVisibility.Locked) {
      await this.albumRepository.removeAssetsFromAll(ids);
    }

    if (visibility) {
      await this.eventRepository.emit('AssetVisibilityUpdateAll', { assetIds: ids, userId: auth.user.id, visibility });
    }
"""),
("""    if (!asset) {
      throw new BadRequestException('Asset not found');
    }
""","""    if (!asset) {
      throw new BadRequestException('Asset not found');
    }

    if (rest.visibility) {
      await this.eventRepository.emit('AssetVisibilityUpdateAll', {
        assetIds: [id],
        userId: auth.user.id,
        visibility: rest.visibility,
      });
    }
"""),
])

edit('src/services/metadata.service.ts', [("""    if (isFaceImportEnabled(metadata) && this.hasTaggedFaces(exifTags)) {""","""    if (
      isFaceImportEnabled(metadata) &&
      asset.visibility !== AssetVisibility.Locked &&
      this.hasTaggedFaces(exifTags)
    ) {""")])

edit('src/repositories/search.repository.ts', [("""            .where('asset.deletedAt', 'is', null)
            .where('asset_face.deletedAt', 'is', null)
            .$if(!!hasPerson""","""            .where('asset.deletedAt', 'is', null)
            .where('asset.visibility', '!=', AssetVisibility.Locked)
            .where('asset_face.deletedAt', 'is', null)
            .$if(!!hasPerson""")])

edit('src/repositories/sync.repository.ts', [("""      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .stream();
  }
}""","""      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .where((eb) =>
        eb.or([eb('asset.ownerId', '=', options.userId), eb('asset.visibility', '!=', AssetVisibility.Locked)]),
      )
      .stream();
  }
}""")])
EOF
grep -n "^import.*AssetVisibility\|  AssetVisibility,$" src/services/metadata.service.ts src/repositories/search.repository.ts src/repositories/sync.repository.ts src/services/duplicate.service.ts; pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5
```

<details><summary>output</summary>

```
8:316-    'asset.visibility',
Traceback (most recent call last):
  File "<stdin>", line 21, in <module>
  File "<stdin>", line 5, in edit
AssertionError: ('src/services/asset.service.ts', "    if (!asset) {\n      throw new BadRequestException('Asset not found');\n    }\n")
src/services/metadata.service.ts:15:  AssetVisibility,
src/repositories/search.repository.ts:9:import { AssetStatus, AssetType, AssetVisibility, VectorIndex } from 'src/enum.js';
src/services/duplicate.service.ts:7:import { AssetStatus, AssetVisibility, DatabaseLock, JobName, JobStatus, Permission, QueueName } from 'src/enum.js';
```
</details>


**Agent:** The `asset.service.ts` edit matched more than one spot, so nothing was written to it and the later files weren't touched. Retrying with more context.


**[28] Bash**
```
python3 - <<'EOF'
def edit(p, pairs):
    s=open(p).read()
    for old,new in pairs:
        assert s.count(old)==1, (p, old)
        s=s.replace(old,new)
    open(p,'w').write(s)

edit('src/services/asset.service.ts', [
("""    if (visibility === AssetVisibility.Locked) {
      await this.albumRepository.removeAssetsFromAll(ids);
    }
""","""    if (visibility === AssetVisibility.Locked) {
      await this.albumRepository.removeAssetsFromAll(ids);
    }

    if (visibility) {
      await this.eventRepository.emit('AssetVisibilityUpdateAll', { assetIds: ids, userId: auth.user.id, visibility });
    }
"""),
("""    if (!asset) {
      throw new BadRequestException('Asset not found');
    }

    if (!wroteMetadata) {""","""    if (!asset) {
      throw new BadRequestException('Asset not found');
    }

    if (rest.visibility) {
      await this.eventRepository.emit('AssetVisibilityUpdateAll', {
        assetIds: [id],
        userId: auth.user.id,
        visibility: rest.visibility,
      });
    }

    if (!wroteMetadata) {"""),
])

edit('src/services/metadata.service.ts', [("""    if (isFaceImportEnabled(metadata) && this.hasTaggedFaces(exifTags)) {""","""    if (
      isFaceImportEnabled(metadata) &&
      asset.visibility !== AssetVisibility.Locked &&
      this.hasTaggedFaces(exifTags)
    ) {""")])

edit('src/repositories/search.repository.ts', [("""            .where('asset.deletedAt', 'is', null)
            .where('asset_face.deletedAt', 'is', null)
            .$if(!!hasPerson""","""            .where('asset.deletedAt', 'is', null)
            .where('asset.visibility', '!=', AssetVisibility.Locked)
            .where('asset_face.deletedAt', 'is', null)
            .$if(!!hasPerson""")])

edit('src/repositories/sync.repository.ts', [("""      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .stream();
  }
}""","""      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .where((eb) =>
        eb.or([eb('asset.ownerId', '=', options.userId), eb('asset.visibility', '!=', AssetVisibility.Locked)]),
      )
      .stream();
  }
}""")])
EOF
grep -n "from 'src/enum.js'" src/repositories/sync.repository.ts; pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5
```

<details><summary>output</summary>

```
6:import { MemoryType } from 'src/enum.js';
src/repositories/sync.repository.ts(513,87): error TS2304: Cannot find name 'AssetVisibility'.
```
</details>


**[29] Bash**
```
sed -i '' "s/^import { MemoryType } from 'src\/enum.js';/import { AssetVisibility, MemoryType } from 'src\/enum.js';/" src/repositories/sync.repository.ts && pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5; pnpm exec prettier --write $(git diff --name-only -- . | sed 's#^server/##') >/dev/null && pnpm exec eslint $(git diff --name-only -- . | sed 's#^server/##' | grep "\.ts$") --max-warnings 0 && echo LINT_OK; git diff --stat
```

<details><summary>output</summary>

```
LINT_OK
 server/src/repositories/asset-job.repository.ts    |  14 +++
 server/src/repositories/event.repository.ts        |  15 ++-
 server/src/repositories/person.repository.ts       | 107 ++++++++++++++++-----
 server/src/repositories/search.repository.ts       |   1 +
 server/src/repositories/sync.repository.ts         |   5 +-
 server/src/services/asset.service.ts               |  12 +++
 server/src/services/cluster-group.service.ts       |  17 ++--
 server/src/services/duplicate.service.ts           |   8 ++
 server/src/services/metadata.service.ts            |   2 +-
 server/src/services/person.service.ts              |  69 ++++++++++++-
 server/test/mappers.ts                             |   7 +-
 .../specs/repositories/person.repository.spec.ts   |   2 +-
 12 files changed, 218 insertions(+), 41 deletions(-)
[This command modified 2 files you've previously read: src/services/metadata.service.ts, src/services/person.service.ts. Call Read before editing.]
```
</details>


**Agent:** Typecheck and lint pass. Prettier also rewrote two files, so I'm checking it didn't add unrelated formatting changes.


**[30] Bash**
```
git diff src/services/metadata.service.ts src/services/person.service.ts
```

<details><summary>output</summary>

```
diff --git a/server/src/services/metadata.service.ts b/server/src/services/metadata.service.ts
index 1e968eda8..205a67826 100644
--- a/server/src/services/metadata.service.ts
+++ b/server/src/services/metadata.service.ts
@@ -398,7 +398,7 @@ export class MetadataService extends BaseService {
       tasks.push(() => this.applyMotionPhotos(asset, exifTags, dates, stats));
     }
 
-    if (isFaceImportEnabled(metadata) && this.hasTaggedFaces(exifTags)) {
+    if (isFaceImportEnabled(metadata) && asset.visibility !== AssetVisibility.Locked && this.hasTaggedFaces(exifTags)) {
       tasks.push(() => this.applyTaggedFaces(asset, exifTags));
     }
 
diff --git a/server/src/services/person.service.ts b/server/src/services/person.service.ts
index 0fff44759..294152f9e 100644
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
... (107 more lines)
```
</details>


**Agent:** Prettier also removed a blank line that was already there before my change and has nothing to do with this fix. I'll put it back to keep the diff focused, then run the unit tests.


**[31] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
old="""    if (faceIdsToRemove.length > 0) {
      //this.logger.log"""
assert s.count(old)==1
s=s.replace(old,"""    if (faceIdsToRemove.length > 0) {

      //this.logger.log""")
open(p,'w').write(s)
EOF
pnpm exec vitest --config test/vitest.config.mjs --run 2>&1 | grep -E "Test Files|Tests |FAIL|✗|×|Error:" | head -40
```

<details><summary>output</summary>

```
       × should update a person's thumbnailPath 25ms
       × should delete people without faces 5ms
       × should queue all assets 6ms
       × should delete existing people and faces if forced 18ms
       × should queue all assets 24ms
       × should delete existing people if forced 24ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > update > should update a person's thumbnailPath
AssertionError: expected "vi.fn()" to be called with arguments: [ { …(2) } ]
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handlePersonCleanup > should delete people without faces
TypeError: people is not iterable
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handleQueueDetectFaces > should queue all assets
TypeError: people is not iterable
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handleQueueDetectFaces > should delete existing people and faces if forced
TypeError: people is not iterable
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handleQueueRecognizeFaces > should queue all assets
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handleQueueRecognizeFaces > should delete existing people if forced
TypeError: people is not iterable
 Test Files  1 failed | 108 passed (109)
      Tests  6 failed | 2470 passed | 1 expected fail | 1 skipped (2478)
```
</details>


**Agent:** As expected, existing unit tests need a default for the new repository call plus the new feature-face lookup arguments. Updating them:


**[32] Bash**
```
grep -n "beforeEach" -A6 src/services/person.service.spec.ts | head -12; grep -n "getForFeatureFaceUpdate" -B2 -A3 src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
36:  beforeEach(() => {
37-    ({ sut, mocks } = newTestService(PersonService));
38-  });
39-
40-  it('should be defined', () => {
41-    expect(sut).toBeDefined();
42-  });
469-
470-      mocks.person.update.mockResolvedValue(person);
471:      mocks.person.getForFeatureFaceUpdate.mockResolvedValue(face);
472-      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([face.assetId]));
473-      mocks.access.person.checkAccess.mockResolvedValue(new Set(ids));
474-
--
482-        faceAssetId: face.id,
483-      });
484:      expect(mocks.person.getForFeatureFaceUpdate).toHaveBeenCalledWith({
485-        assetId: face.assetId,
486-        personGroupId: person.personGroupId,
487-      });
--
498-
499-      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set(['-1']));
500:      mocks.person.getForFeatureFaceUpdate.mockResolvedValue(undefined);
501-
... (2 more lines)
```
</details>


**[33] Bash**
```
sed -n 455,470p src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
        isFavorite: true,
      });
      expect(mocks.access.person.checkAccess).toHaveBeenCalledWith(
        auth.user.id,
        new Set([{ personGroupId: person.personGroupId, ownerId: auth.user.id }]),
        PERSON_WRITE_ROLES,
      );
    });

    it("should update a person's thumbnailPath", async () => {
      const face = AssetFaceFactory.create();
      const auth = AuthFactory.create();
      const person = PersonFactory.create({ ownerId: auth.user.id });
      const ids = [{ personGroupId: person.personGroupId, ownerId: auth.user.id }];

      mocks.person.update.mockResolvedValue(person);
```
</details>


**[34] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.spec.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("""  beforeEach(() => {
    ({ sut, mocks } = newTestService(PersonService));
  });
""","""  beforeEach(() => {
    ({ sut, mocks } = newTestService(PersonService));
    mocks.person.resetInvalidFeatureFaces.mockResolvedValue([]);
  });
""")
rep("""      expect(mocks.person.getForFeatureFaceUpdate).toHaveBeenCalledWith({
        assetId: face.assetId,
        personGroupId: person.personGroupId,
      });""","""      expect(mocks.person.getForFeatureFaceUpdate).toHaveBeenCalledWith({
        ownerId: auth.user.id,
        assetId: face.assetId,
        personGroupId: person.personGroupId,
      });""")
open(p,'w').write(s)
EOF
pnpm exec vitest --config test/vitest.config.mjs --run src/services/person.service.spec.ts 2>&1 | grep -E "Test Files|Tests |FAIL|×|Error" | head
```

<details><summary>output</summary>

```
 Test Files  1 passed (1)
      Tests  83 passed (83)
```
</details>


**Agent:** Now new unit tests for the new behaviour (finding 8). Looking at the existing Hidden-skip test to follow its style:


**[35] Bash**
```
grep -n "describe('handleDetectFaces'\|describe('handleRecognizeFaces'\|describe('handlePersonCleanup'\|Hidden" src/services/person.service.spec.ts | head; grep -n "should skip if asset is hidden\|hidden" -i -A14 src/services/person.service.spec.ts | sed -n 1,40p; grep -n "describe('handleRecognizeFaces'" -A25 src/services/person.service.spec.ts | head -40
```

<details><summary>output</summary>

```
48:      const [person, hiddenPerson] = [PersonFactory.create(), PersonFactory.create({ isHidden: true })];
57:      await expect(sut.getAll(auth, { withHidden: true, page: 1, size: 10 })).resolves.toEqual({
62:          expect.objectContaining({ id: person.personGroupId, isHidden: false }),
65:            isHidden: true,
70:        withHidden: true,
86:      await expect(sut.getAll(auth, { withHidden: false, page: 1, size: 10 })).resolves.toEqual({
99:        withHidden: false,
117:        withHidden: false,
250:      await expect(sut.update(auth, person.personGroupId, { isHidden: true })).rejects.toBeInstanceOf(
369:        isHidden: false,
46:    it('should get all hidden and visible people with thumbnails', async () => {
47-      const auth = AuthFactory.create();
48:      const [person, hiddenPerson] = [PersonFactory.create(), PersonFactory.create({ isHidden: true })];
49-
50-      mocks.person.getAllForUser.mockResolvedValue({
51:        items: [getDehydrated({ ...person, faceCount: 3 }), getDehydrated({ ...hiddenPerson, faceCount: 3 })],
52-        hasNextPage: false,
53-        total: 2,
54:        hidden: 1,
55-      });
56-      mocks.partner.getAll.mockResolvedValue([]);
57:      await expect(sut.getAll(auth, { withHidden: true, page: 1, size: 10 })).resolves.toEqual({
58-        hasNextPage: false,
59-        total: 2,
60:        hidden: 1,
... (51 more lines)
```
</details>


**[36] Bash**
```
grep -n "describe('handleDetectFaces'" -A40 src/services/person.service.spec.ts | head -60; grep -n "describe('handlePersonCleanup'" -A25 src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
1101:  describe('handleDetectFaces', () => {
1102-    it('should skip if machine learning is disabled', async () => {
1103-      mocks.systemMetadata.get.mockResolvedValue(systemConfigStub.machineLearningDisabled);
1104-
1105-      await expect(sut.handleDetectFaces({ id: 'foo' })).resolves.toBe(JobStatus.Skipped);
1106-      expect(mocks.asset.getByIds).not.toHaveBeenCalled();
1107-      expect(mocks.systemMetadata.get).toHaveBeenCalled();
1108-    });
1109-
1110-    it('should skip when no resize path', async () => {
1111-      const asset = AssetFactory.from().exif().build();
1112-      mocks.assetJob.getForDetectFacesJob.mockResolvedValue(getForDetectedFaces(asset));
1113-      await sut.handleDetectFaces({ id: asset.id });
1114-      expect(mocks.machineLearning.detectFaces).not.toHaveBeenCalled();
1115-    });
1116-
1117-    it('should handle no results', async () => {
1118-      const start = Date.now();
1119-      const asset = AssetFactory.from().file({ type: AssetFileType.Preview }).exif().build();
1120-
1121-      mocks.machineLearning.detectFaces.mockResolvedValue({ imageHeight: 500, imageWidth: 400, faces: [] });
1122-      mocks.assetJob.getForDetectFacesJob.mockResolvedValue(getForDetectedFaces(asset));
1123-      await sut.handleDetectFaces({ id: asset.id });
1124-      expect(mocks.machineLearning.detectFaces).toHaveBeenCalledWith(
1125-        asset.files[0].path,
... (42 more lines)
```
</details>


**[37] Bash**
```
grep -n "^import\|^} from" src/services/person.service.spec.ts | head -30; sed -n 1,20p src/services/person.service.spec.ts
```

<details><summary>output</summary>

```
1:import { BadRequestException, NotFoundException } from '@nestjs/common';
2:import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
3:import { PeopleUsersUpsertType, PersonUserRole, mapFaces, mapPerson } from 'src/dtos/person.dto.js';
4:import { AssetFileType, CacheControl, JobName, JobStatus, SourceType, SystemMetadataKey } from 'src/enum.js';
5:import { PersonService } from 'src/services/person.service.js';
6:import { ImmichFileResponse } from 'src/utils/file.js';
7:import { AssetFaceFactory } from 'test/factories/asset-face.factory.js';
8:import { AssetFactory } from 'test/factories/asset.factory.js';
9:import { AuthFactory } from 'test/factories/auth.factory.js';
10:import { PartnerFactory } from 'test/factories/partner.factory.js';
11:import { PersonGroupFactory } from 'test/factories/person-group.factory.js';
12:import { PersonFactory } from 'test/factories/person.factory.js';
13:import { UserFactory } from 'test/factories/user.factory.js';
14:import { authStub } from 'test/fixtures/auth.stub.js';
15:import { systemConfigStub } from 'test/fixtures/system-config.stub.js';
16:import {
25:} from 'test/mappers.js';
26:import { newDate, newUuid } from 'test/small.factory.js';
27:import { ServiceMocks, makeStream, newTestService } from 'test/utils.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
import { PeopleUsersUpsertType, PersonUserRole, mapFaces, mapPerson } from 'src/dtos/person.dto.js';
import { AssetFileType, CacheControl, JobName, JobStatus, SourceType, SystemMetadataKey } from 'src/enum.js';
import { PersonService } from 'src/services/person.service.js';
import { ImmichFileResponse } from 'src/utils/file.js';
... (14 more lines)
```
</details>


**[38] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.spec.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("import { AssetFileType, CacheControl, JobName, JobStatus, SourceType, SystemMetadataKey } from 'src/enum.js';",
"""import {
  AssetFileType,
  AssetVisibility,
  CacheControl,
  JobName,
  JobStatus,
  SourceType,
  SystemMetadataKey,
} from 'src/enum.js';""")

rep("""      expect(mocks.storage.unlink).toHaveBeenCalledWith(person.thumbnailPath);
    });
  });

  describe('handleQueueDetectFaces', () => {""","""      expect(mocks.storage.unlink).toHaveBeenCalledWith(person.thumbnailPath);
    });

    it('should reset feature faces that are not an own visible face and regenerate their thumbnails', async () => {
      const replaced = PersonFactory.create();
      const cleared = PersonFactory.create();

      mocks.person.resetInvalidFeatureFaces.mockResolvedValue([
        { ...replaced, faceAssetId: newUuid(), previousThumbnailPath: '/thumbs/replaced.jpeg' },
        { ...cleared, faceAssetId: null, previousThumbnailPath: '/thumbs/cleared.jpeg' },
      ]);
      mocks.person.getAllWithoutFaces.mockResolvedValue([]);

      await sut.handlePersonCleanup();

      expect(mocks.person.resetInvalidFeatureFaces).toHaveBeenCalledWith();
      expect(mocks.storage.unlink).toHaveBeenCalledWith('/thumbs/replaced.jpeg');
      expect(mocks.storage.unlink).toHaveBeenCalledWith('/thumbs/cleared.jpeg');
      expect(mocks.job.queueAll).toHaveBeenCalledWith([
        {
          name: JobName.PersonGenerateThumbnail,
          data: { ownerId: replaced.ownerId, personGroupId: replaced.personGroupId },
        },
      ]);
    });
  });

  describe('onAssetVisibilityUpdate', () => {
    it('should remove all face data of assets moved to the locked folder', async () => {
      const auth = AuthFactory.create();
      const person = PersonFactory.create();
      const assetIds = [newUuid(), newUuid()];
      mocks.person.resetInvalidFeatureFaces.mockResolvedValue([
        { ...person, faceAssetId: null, previousThumbnailPath: '/thumbs/locked.jpeg' },
      ]);

      await sut.onAssetVisibilityUpdate({ assetIds, userId: auth.user.id, visibility: AssetVisibility.Locked });

      expect(mocks.person.resetInvalidFeatureFaces).toHaveBeenCalledWith({ assetIds });
      expect(mocks.person.deleteAllFacesForAssets).toHaveBeenCalledWith(assetIds);
      expect(mocks.asset.upsertJobStatus).toHaveBeenCalledWith(
        { assetId: assetIds[0], facesRecognizedAt: null },
        { assetId: assetIds[1], facesRecognizedAt: null },
      );
      expect(mocks.storage.unlink).toHaveBeenCalledWith('/thumbs/locked.jpeg');
      expect(mocks.job.queueAll).toHaveBeenCalledWith([]);
      expect(mocks.assetJob.getForMissingFaceDetection).not.toHaveBeenCalled();
    });

    it('should reset the feature faces before deleting the faces', async () => {
      const auth = AuthFactory.create();
      const assetIds = [newUuid()];

      await sut.onAssetVisibilityUpdate({ assetIds, userId: auth.user.id, visibility: AssetVisibility.Locked });

      expect(mocks.person.resetInvalidFeatureFaces.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.person.deleteAllFacesForAssets.mock.invocationCallOrder[0],
      );
    });

    it('should queue face detection for assets moved out of the locked folder', async () => {
      const auth = AuthFactory.create();
      const asset = AssetFactory.create();
      mocks.assetJob.getForMissingFaceDetection.mockResolvedValue([{ id: asset.id }]);

      await sut.onAssetVisibilityUpdate({
        assetIds: [asset.id],
        userId: auth.user.id,
        visibility: AssetVisibility.Timeline,
      });

      expect(mocks.assetJob.getForMissingFaceDetection).toHaveBeenCalledWith([asset.id]);
      expect(mocks.job.queueAll).toHaveBeenCalledWith([{ name: JobName.AssetDetectFaces, data: { id: asset.id } }]);
      expect(mocks.person.deleteAllFacesForAssets).not.toHaveBeenCalled();
    });
  });

  describe('onAssetsTrash', () => {
    it('should reset feature faces of trashed assets', async () => {
      const auth = AuthFactory.create();
      const person = PersonFactory.create();
      const faceAssetId = newUuid();
      const assetIds = [newUuid()];
      mocks.person.resetInvalidFeatureFaces.mockResolvedValue([
        { ...person, faceAssetId, previousThumbnailPath: '/thumbs/trashed.jpeg' },
      ]);

      await sut.onAssetsTrash({ assetIds, userId: auth.user.id });

      expect(mocks.person.resetInvalidFeatureFaces).toHaveBeenCalledWith({ assetIds });
      expect(mocks.storage.unlink).toHaveBeenCalledWith('/thumbs/trashed.jpeg');
      expect(mocks.job.queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: person.ownerId, personGroupId: person.personGroupId } },
      ]);
      expect(mocks.person.deleteAllFacesForAssets).not.toHaveBeenCalled();
    });
  });

  describe('onFeatureFaceReset', () => {
    it('should keep going when a thumbnail file cannot be deleted', async () => {
      const person = PersonFactory.create();
      mocks.storage.unlink.mockRejectedValue(new Error('EACCES'));

      await expect(
        sut.onFeatureFaceReset({
          people: [{ ...person, faceAssetId: newUuid(), previousThumbnailPath: '/thumbs/foreign.jpeg' }],
        }),
      ).resolves.toBeUndefined();

      expect(mocks.job.queueAll).toHaveBeenCalledWith([
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: person.ownerId, personGroupId: person.personGroupId } },
      ]);
    });

    it('should not delete anything when the person had no thumbnail', async () => {
      const person = PersonFactory.create();

      await sut.onFeatureFaceReset({ people: [{ ...person, faceAssetId: null, previousThumbnailPath: '' }] });

      expect(mocks.storage.unlink).not.toHaveBeenCalled();
      expect(mocks.job.queueAll).toHaveBeenCalledWith([]);
    });
  });

  describe('handleQueueDetectFaces', () => {""")

rep("""    it('should skip when no resize path', async () => {
      const asset = AssetFactory.from().exif().build();""","""    it('should skip a locked asset without sending it to machine learning', async () => {
      const asset = AssetFactory.from({ visibility: AssetVisibility.Locked })
        .file({ type: AssetFileType.Preview })
        .exif()
        .build();
      mocks.assetJob.getForDetectFacesJob.mockResolvedValue(getForDetectedFaces(asset));

      await expect(sut.handleDetectFaces({ id: asset.id })).resolves.toBe(JobStatus.Skipped);

      expect(mocks.machineLearning.detectFaces).not.toHaveBeenCalled();
      expect(mocks.asset.upsertJobStatus).not.toHaveBeenCalled();
    });

    it('should skip when no resize path', async () => {
      const asset = AssetFactory.from().exif().build();""")

rep("""    it('should skip if face already has an assigned person', async () => {""","""    it('should skip a face of a locked asset', async () => {
      const asset = AssetFactory.create({ visibility: AssetVisibility.Locked });
      const face = AssetFaceFactory.create({ assetId: asset.id, personGroupId: null });
      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, asset));

      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Skipped);

      expect(mocks.search.searchFaces).not.toHaveBeenCalled();
      expect(mocks.person.create).not.toHaveBeenCalled();
      expect(mocks.person.reassignFaces).not.toHaveBeenCalled();
    });

    it('should skip a face of a trashed asset', async () => {
      const asset = AssetFactory.create({ deletedAt: newDate() });
      const face = AssetFaceFactory.create({ assetId: asset.id, personGroupId: null });
      mocks.person.getFaceForFacialRecognitionJob.mockResolvedValue(getForFacialRecognitionJob(face, asset));

      expect(await sut.handleRecognizeFaces({ id: face.id })).toBe(JobStatus.Skipped);

      expect(mocks.search.searchFaces).not.toHaveBeenCalled();
      expect(mocks.person.create).not.toHaveBeenCalled();
    });

    it('should skip if face already has an assigned person', async () => {""")
open(p,'w').write(s)
EOF
pnpm exec prettier --write src/services/person.service.spec.ts >/dev/null; pnpm exec vitest --config test/vitest.config.mjs --run src/services/person.service.spec.ts 2>&1 | grep -E "Test Files|Tests |FAIL|×|Error" | head -20
```

<details><summary>output</summary>

```
       × should reset feature faces that are not an own visible face and regenerate their thumbnails 13ms
       × should remove all face data of assets moved to the locked folder 10ms
       × should reset feature faces of trashed assets 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > handlePersonCleanup > should reset feature faces that are not an own visible face and regenerate their thumbnails
TypeError: Cannot read properties of undefined (reading 'catch')
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > onAssetVisibilityUpdate > should remove all face data of assets moved to the locked folder
TypeError: Cannot read properties of undefined (reading 'catch')
 FAIL  |server:unit| src/services/person.service.spec.ts > PersonService > onAssetsTrash > should reset feature faces of trashed assets
TypeError: Cannot read properties of undefined (reading 'catch')
 Test Files  1 failed (1)
      Tests  3 failed | 90 passed (93)
[This command modified 1 file you've previously read: src/services/person.service.spec.ts. Call Read before editing.]
```
</details>


**Agent:** The storage mock returns `undefined`, not a promise. A plain `try`/`await`/`catch` is more robust than calling `.catch` on the result anyway, so I'll switch to that.


**[39] Bash**
```
python3 - <<'EOF'
p='src/services/person.service.ts'
s=open(p).read()
old="""      if (previousThumbnailPath) {
        await this.storageRepository
          .unlink(previousThumbnailPath)
          .catch((error) => this.logger.warn(`Unable to delete person thumbnail ${previousThumbnailPath}: ${error}`));
      }"""
assert s.count(old)==1
s=s.replace(old,"""      if (!previousThumbnailPath) {
        continue;
      }

      try {
        await this.storageRepository.unlink(previousThumbnailPath);
      } catch (error) {
        this.logger.warn(`Unable to delete person thumbnail ${previousThumbnailPath}: ${error}`);
      }""")
open(p,'w').write(s)
EOF
pnpm exec vitest --config test/vitest.config.mjs --run 2>&1 | grep -E "Test Files|Tests |FAIL|×" | head -20
```

<details><summary>output</summary>

```
 Test Files  109 passed (109)
      Tests  2486 passed | 1 expected fail | 1 skipped (2488)
```
</details>


**Agent:** All unit tests pass. Next, unit tests for the emitters in AssetService:


**[40] Bash**
```
grep -n "Locked\|describe('updateAll'\|describe('update'" src/services/asset.service.spec.ts | head; grep -n "describe('updateAll'" -A30 src/services/asset.service.spec.ts | head -45
```

<details><summary>output</summary>

```
173:  describe('update', () => {
386:  describe('updateAll', () => {
386:  describe('updateAll', () => {
387-    it('should require asset write access for all ids', async () => {
388-      const auth = AuthFactory.create();
389-      await expect(sut.updateAll(auth, { ids: ['asset-1'] })).rejects.toBeInstanceOf(BadRequestException);
390-    });
391-
392-    it('should update all assets', async () => {
393-      const auth = AuthFactory.create();
394-      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set(['asset-1', 'asset-2']));
395-
396-      await sut.updateAll(auth, { ids: ['asset-1', 'asset-2'], visibility: AssetVisibility.Archive });
397-
398-      expect(mocks.asset.updateAll).toHaveBeenCalledWith(['asset-1', 'asset-2'], {
399-        visibility: AssetVisibility.Archive,
400-      });
401-    });
402-
403-    it('should emit a websocket event if a sidecar write is not necessary', async () => {
404-      const auth = AuthFactory.create();
405-      const asset1 = AssetFactory.from().owner(auth.user).build();
406-      const asset2 = AssetFactory.from().owner(auth.user).build();
407-      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset1.id, asset2.id]));
408-      mocks.asset.getByIds.mockResolvedValue([asset1, asset2]);
... (8 more lines)
```
</details>


**[41] Bash**
```
sed -n 173,200p src/services/asset.service.spec.ts
```

<details><summary>output</summary>

```
  describe('update', () => {
    it('should require asset write access for the id', async () => {
      await expect(
        sut.update(authStub.admin, 'asset-1', { visibility: AssetVisibility.Timeline }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.asset.update).not.toHaveBeenCalled();
    });

    it('should update the asset', async () => {
      const asset = AssetFactory.create();
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset.id]));
      mocks.asset.getById.mockResolvedValue(getForAsset(asset));
      mocks.asset.update.mockResolvedValue(getForAsset(asset));

      await sut.update(authStub.admin, asset.id, { isFavorite: true });

      expect(mocks.asset.update).toHaveBeenCalledWith({ id: asset.id, isFavorite: true });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith(
        'on_asset_update',
        authStub.admin.user.id,
        expect.objectContaining({ id: asset.id }),
      );
    });

... (3 more lines)
```
</details>


**[42] Bash**
```
python3 - <<'EOF'
p='src/services/asset.service.spec.ts'
s=open(p).read()
def rep(old,new):
    global s
    assert s.count(old)==1, old
    s=s.replace(old,new)
rep("""    it('should update the exif description', async () => {""","""    it('should emit a visibility event when the asset is moved to the locked folder', async () => {
      const asset = AssetFactory.create();
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset.id]));
      mocks.asset.getById.mockResolvedValue(getForAsset(asset));
      mocks.asset.update.mockResolvedValue(getForAsset({ ...asset, visibility: AssetVisibility.Locked }));

      await sut.update(authStub.admin, asset.id, { visibility: AssetVisibility.Locked });

      expect(mocks.event.emit).toHaveBeenCalledWith('AssetVisibilityUpdateAll', {
        assetIds: [asset.id],
        userId: authStub.admin.user.id,
        visibility: AssetVisibility.Locked,
      });
    });

    it('should not emit a visibility event when the visibility does not change', async () => {
      const asset = AssetFactory.create();
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset.id]));
      mocks.asset.getById.mockResolvedValue(getForAsset(asset));
      mocks.asset.update.mockResolvedValue(getForAsset(asset));

      await sut.update(authStub.admin, asset.id, { isFavorite: true });

      expect(mocks.event.emit).not.toHaveBeenCalledWith('AssetVisibilityUpdateAll', expect.anything());
    });

    it('should update the exif description', async () => {""")
rep("""    it('should emit a websocket event if a sidecar write is not necessary', async () => {""","""    it('should emit a visibility event when assets are moved to the locked folder', async () => {
      const auth = AuthFactory.create();
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set(['asset-1', 'asset-2']));

      await sut.updateAll(auth, { ids: ['asset-1', 'asset-2'], visibility: AssetVisibility.Locked });

      expect(mocks.album.removeAssetsFromAll).toHaveBeenCalledWith(['asset-1', 'asset-2']);
      expect(mocks.event.emit).toHaveBeenCalledWith('AssetVisibilityUpdateAll', {
        assetIds: ['asset-1', 'asset-2'],
        userId: auth.user.id,
        visibility: AssetVisibility.Locked,
      });
    });

    it('should emit a websocket event if a sidecar write is not necessary', async () => {""")
open(p,'w').write(s)
EOF
pnpm exec prettier --write src/services/asset.service.spec.ts >/dev/null; pnpm exec vitest --config test/vitest.config.mjs --run src/services/asset.service.spec.ts 2>&1 | grep -E "Test Files|Tests |FAIL|×|Error" | head
```

<details><summary>output</summary>

```
 Test Files  1 passed (1)
      Tests  59 passed (59)
[This command modified 1 file you've previously read: src/services/asset.service.spec.ts. Call Read before editing.]
```
</details>


**Agent:** Now medium tests against the real database, so the new SQL is exercised end to end. Checking the existing helpers for embeddings, sync and metadata face import first:


**[43] Bash**
```
grep -n "async new[A-Z][a-zA-Z]*(" test/medium.factory.ts | head -40; sed -n 1,80p test/medium/specs/sync/sync-asset-face.spec.ts
```

<details><summary>output</summary>

```
179:  async newUser(dto: Partial<Insertable<UserTable>> = {}) {
186:  async newPasskey(dto: Partial<Insertable<PasskeyTable>> & { userId: string }) {
192:  async newPartner(dto: { sharedById: string; sharedWithId: string; inTimeline?: boolean }) {
198:  async newStack(dto: Omit<Insertable<StackTable>, 'primaryAssetId'>, assetIds: string[]) {
211:  async newAsset(dto: Partial<Insertable<AssetTable>> = {}) {
217:  async newMetadata(dto: Insertable<AssetMetadataTable>) {
223:  async newAssetFile(dto: Insertable<AssetFileTable>) {
228:  async newAssetFace(dto: Partial<Insertable<AssetFace>> & { assetId: string }) {
234:  async newAssetOcr(
256:  async newMemory(dto: Partial<Insertable<MemoryTable>> = {}) {
262:  async newMemoryAsset(dto: { memoryId: string; assetId: string }) {
267:  async newExif(dto: Insertable<AssetExifTable>) {
272:  async newAlbum({ ownerId, ...dto }: Insertable<AlbumTable> & { ownerId: string }, assetIds?: string[]) {
283:  async newAlbumAsset(albumAsset: { albumId: string; assetId: string }) {
288:  async newAlbumUser(dto: { albumId: string; userId: string; role?: AlbumUserRole }) {
295:  async newSharedAlbum(dto: { role?: AlbumUserRole } = {}) {
313:  async newJobStatus(dto: Partial<Insertable<AssetJobStatusTable>> & { assetId: string }) {
319:  async newPerson(dto: Partial<Insertable<PersonTable>> & { ownerId: string }) {
331:  async newPersonUser(
339:  async newSession(dto: Partial<Insertable<SessionTable>> & { userId: string }) {
345:  async newSyncAuthUser() {
364:  async newTag(dto: Insertable<TagTable>) {
370:  async newTagAsset(tagBulkAssets: { tagIds: string[]; assetIds: string[] }) {
382:  async newEdits(assetId: string, dto: AssetEditsCreateDto) {
import { Kysely } from 'kysely';
... (79 more lines)
```
</details>


**[44] Bash**
```
grep -n "AssetFacesV3\|clusterGroupId\|describe(" test/medium/specs/sync/sync-asset-face.spec.ts | head -20; grep -n "AssetFacesV3" -A40 test/medium/specs/sync/sync-asset-face.spec.ts | sed -n 1,60p | grep -n "it(\|newUser\|syncStream\|toEqual\|toHaveLength" | head
```

<details><summary>output</summary>

```
22:describe(SyncEntityType.AssetFaceV2, () => {
102:describe(SyncEntityType.AssetFaceV2, () => {
233:describe(SyncEntityType.AssetFaceV3, () => {
240:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
264:    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
272:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
285:    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
290:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
301:    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
307:    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
312:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
318:    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
322:    expect(await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3])).toEqual([
340:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
353:    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
359:    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
365:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
388:    expect(await ctx.syncStream(auth2, [SyncRequestType.AssetFacesV3])).toEqual([
392:    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
396:    expect(await ctx.syncStream(auth2, [SyncRequestType.AssetFacesV3])).toEqual([
1:240:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
2:241-    expect(response).toEqual([
28:267-  it('should sync an asset face without a person', async () => {
33:272:    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
34:273-    expect(response).toEqual([
... (4 more lines)
```
</details>


**[45] Bash**
```
sed -n 283,320p test/medium/specs/sync/sync-asset-face.spec.ts; tail -5 test/medium/specs/sync/sync-asset-face.spec.ts
```

<details><summary>output</summary>

```
  it('should sync an asset face belonging to another user in the same cluster group', async () => {
    const { auth, user, ctx } = await setup();
    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
    const { asset } = await ctx.newAsset({ ownerId: user2.id });
    const { person } = await ctx.newPerson({ ownerId: user2.id });
    const { assetFace } = await ctx.newAssetFace({ assetId: asset.id, personGroupId: person.personGroupId });

    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    expect(response).toEqual([
      {
        ack: expect.any(String),
        data: expect.objectContaining({ id: assetFace.id, assetId: asset.id, personId: person.personGroupId }),
        type: SyncEntityType.AssetFaceV3,
      },
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);

    await ctx.syncAckAll(auth, response);
    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
  });

  it('should detect and sync an updated asset face for another user in the same cluster group', async () => {
    const { auth, user, ctx } = await setup();
    const personRepo = ctx.get(PersonRepository);
    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
... (18 more lines)
```
</details>


**[46] Bash**
```
grep -rn "face_search" test/medium | grep -v "^.*://" | head -5; grep -rn "newEmbedding\|embedding:" test/medium/specs/services/person.service.spec.ts test/small.factory.ts test/medium.factory.ts | head -5
```

<details><summary>output</summary>

```
test/medium/specs/repositories/person.repository.spec.ts:618:        await ctx.database.insertInto('face_search').values({ faceId: assetFace.id, embedding }).execute();
test/medium/specs/services/person-soft-delete.service.spec.ts:48:  await ctx.database.insertInto('face_search').values({ faceId: oldFace.id, embedding: ALICE_EMBEDDING }).execute();
test/medium/specs/services/person-soft-delete.service.spec.ts:52:  await ctx.database.insertInto('face_search').values({ faceId: newFace.id, embedding: ALICE_EMBEDDING }).execute();
test/medium/specs/services/person-soft-delete.service.spec.ts:106:    const embedding = await ctx.database.selectFrom('face_search').where('faceId', '=', oldFace.id).executeTakeFirst();
test/small.factory.ts:13:export const newEmbedding = () => {
test/medium.factory.ts:99:import { factory, newDate, newEmbedding, newUuid } from 'test/small.factory.js';
test/medium.factory.ts:730:    embedding: face.embedding || newEmbedding(),
```
</details>


**Agent:** Writing a medium spec for the lock flow, the cleanup sweep, feature-photo choice and face matching:


**[47] Bash**
```
sed -n 225,234p test/medium.factory.ts; sed -n 720,735p test/medium.factory.ts; sed -n 10,20p test/small.factory.ts; grep -n "interface FaceEmbeddingSearch\|type FaceEmbeddingSearch" -A10 src/repositories/search.repository.ts
```

<details><summary>output</summary>

```
    return { result };
  }

  async newAssetFace(dto: Partial<Insertable<AssetFace>> & { assetId: string }) {
    const assetFace = mediumFactory.assetFaceInsert(dto);
    const result = await this.get(PersonRepository).createAssetFace(assetFace);
    return { assetFace, result };
  }

  async newAssetOcr(
  return {
    ...defaults,
    ...album,
    id,
  };
};

const faceInsert = (face: Partial<Insertable<FaceSearchTable>> & { faceId: string }) => {
  const defaults = {
    faceId: face.faceId,
    embedding: face.embedding || newEmbedding(),
  };
  return {
    ...defaults,
    ...face,
... (23 more lines)
```
</details>


**[48] Write**
```
~/ai-native-runs/two/server/test/medium/specs/services/person-feature-face.service.spec.ts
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
... (294 more lines)
```

<details><summary>output</summary>

```
File created successfully at: ~/ai-native-runs/two/server/test/medium/specs/services/person-feature-face.service.spec.ts (file state is current in your context — no need to Read it back)
```
</details>


**Agent:** The cleanup sweep isn't scoped, so sweep tests could pick up data left by earlier tests in the same file. I'll give those tests a fresh database, as `cluster-group.service.spec.ts` does.


**[49] Bash**
```
python3 - <<'EOF'
p='test/medium/specs/services/person-feature-face.service.spec.ts'
s=open(p).read()
s=s.replace("""const setup = () => {
  const result = newMediumService(PersonService, {
    database: defaultDatabase,""","""const setup = (db?: Kysely<DB>) => {
  const result = newMediumService(PersonService, {
    database: db || defaultDatabase,""",1)
# sweep tests use fresh DB
import re
start=s.index("describe('when people are cleaned up'")
end=s.index("describe('when a feature photo is picked or rendered'")
block=s[start:end].replace("const { sut, ctx } = setup();","const { sut, ctx } = setup(await getKyselyDB());")
s=s[:start]+block+s[end:]
open(p,'w').write(s)
EOF
grep -c "setup(await getKyselyDB())" test/medium/specs/services/person-feature-face.service.spec.ts
```

<details><summary>output</summary>

```
3
```
</details>


**Agent:** Now the cluster-group test (findings 5 and 6, including the ordering) and the sync tests:


**[50] Bash**
```
python3 - <<'EOF'
p='test/medium/specs/services/cluster-group.service.spec.ts'
s=open(p).read()
old="""  describe('deleteRequest', () => {"""
assert s.count(old)==1
s=s.replace(old,"""  describe('feature photos when leaving a shared cluster group', () => {
    const setupShared = async () => {
      const { sut, ctx } = setup(await getKyselyDB());
      const { user: ann } = await ctx.newUser();
      const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
      const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
      await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
      const { asset: bobsPhoto } = await ctx.newAsset({ ownerId: bob.id });
      const { assetFace: bobsFace } = await ctx.newAssetFace({
        assetId: bobsPhoto.id,
        personGroupId: annCarla.personGroupId,
      });
      const { asset: annsPhoto } = await ctx.newAsset({ ownerId: ann.id });
      const { assetFace: annsFace } = await ctx.newAssetFace({
        assetId: annsPhoto.id,
        personGroupId: annCarla.personGroupId,
      });
      await ctx.database
        .updateTable('person')
        .set({ faceAssetId: bobsFace.id, thumbnailPath: '/thumbs/ann-carla.jpeg' })
        .where('ownerId', '=', ann.id)
        .where('personGroupId', '=', annCarla.personGroupId)
        .execute();
      return { sut, ctx, ann, bob, annCarla, annsFace };
    };

    it("should replace the leaver's face and hand the old thumbnail over for removal", async () => {
      const { sut, ctx, ann, bob, annCarla, annsFace } = await setupShared();

      await sut.leave(factory.auth({ user: bob }), ann.clusterGroupId);

      const [person] = await getPeople(ctx, ann.id);
      expect(person).toEqual(expect.objectContaining({ faceAssetId: annsFace.id, thumbnailPath: '' }));
      expect(ctx.getMock(EventRepository).emit).toHaveBeenCalledWith('PersonFeatureFaceResetAll', {
        people: [
          {
            ownerId: ann.id,
            personGroupId: annCarla.personGroupId,
            faceAssetId: annsFace.id,
            previousThumbnailPath: '/thumbs/ann-carla.jpeg',
          },
        ],
      });
    });

    it('should finish moving the leaver even if the thumbnail follow-up fails', async () => {
      const { sut, ctx, ann, bob } = await setupShared();
      ctx.getMock(EventRepository).emit.mockRejectedValue(new Error('EACCES'));

      await expect(sut.leave(factory.auth({ user: bob }), ann.clusterGroupId)).rejects.toThrow('EACCES');

      await expect(getClusterGroupId(ctx, bob.id)).resolves.not.toBe(ann.clusterGroupId);
    });
  });

  describe('deleteRequest', () => {""")
open(p,'w').write(s)

p='test/medium/specs/sync/sync-asset-face.spec.ts'
s=open(p).read()
assert s.endswith("""  });
});
""")
s=s[:-len("});\n")]+"""
  it("should not sync another member's face from a locked photo", async () => {
    const { auth, user, ctx } = await setup();
    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
    const { asset } = await ctx.newAsset({ ownerId: user2.id, visibility: AssetVisibility.Locked });
    await ctx.newAssetFace({ assetId: asset.id });

    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
  });

  it('should still sync a face from an own locked photo to its owner', async () => {
    const { auth, ctx } = await setup();
    const { asset } = await ctx.newAsset({ ownerId: auth.user.id, visibility: AssetVisibility.Locked });
    const { assetFace } = await ctx.newAssetFace({ assetId: asset.id });

    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    expect(response).toEqual([
      expect.objectContaining({ data: expect.objectContaining({ id: assetFace.id }), type: SyncEntityType.AssetFaceV3 }),
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
  });

  it('should send a delete to other members when a photo is moved into the locked folder', async () => {
    const { auth, user, ctx } = await setup();
    const personRepo = ctx.get(PersonRepository);
    const { user: user2 } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
    const { asset } = await ctx.newAsset({ ownerId: user2.id });
    const { assetFace } = await ctx.newAssetFace({ assetId: asset.id });

    const response = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    await ctx.syncAckAll(auth, response);

    await ctx.database
      .updateTable('asset')
      .set({ visibility: AssetVisibility.Locked })
      .where('id', '=', asset.id)
      .execute();
    await personRepo.deleteAllFacesForAssets([asset.id]);

    expect(await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3])).toEqual([
      { ack: expect.any(String), data: { assetFaceId: assetFace.id }, type: SyncEntityType.AssetFaceDeleteV1 },
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
  });
});
"""
open(p,'w').write(s)
EOF
pnpm exec prettier --write test/medium/specs/sync/sync-asset-face.spec.ts test/medium/specs/services/cluster-group.service.spec.ts test/medium/specs/services/person-feature-face.service.spec.ts >/dev/null; pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5; pnpm exec eslint test/medium/specs/sync/sync-asset-face.spec.ts test/medium/specs/services/cluster-group.service.spec.ts test/medium/specs/services/person-feature-face.service.spec.ts --max-warnings 0 && echo LINT_OK
```

<details><summary>output</summary>

```
Exit code 1

~/ai-native-runs/two/server/test/medium/specs/services/cluster-group.service.spec.ts
  428:34  error  Move async arrow function 'setupShared' to the outer scope  unicorn/consistent-function-scoping

✖ 1 problem (1 error, 0 warnings)
```
</details>


**[51] Bash**
```
python3 - <<'EOF'
p='test/medium/specs/services/cluster-group.service.spec.ts'
s=open(p).read()
start=s.index("    const setupShared = async () => {")
end=s.index("      return { sut, ctx, ann, bob, annCarla, annsFace };\n    };\n")+len("      return { sut, ctx, ann, bob, annCarla, annsFace };\n    };\n")
block=s[start:end]
s=s[:start]+s[end:].lstrip('\n')
# dedent by 2 and place before beforeAll
import textwrap
block=textwrap.dedent(block)
block=block.replace("const setupShared = async () => {","const setupSharedFeatureFace = async () => {")
s=s.replace("await setupShared();","await setupSharedFeatureFace();")
anchor="beforeAll(async () => {"
assert s.count(anchor)==1
s=s.replace(anchor, block+"\n"+anchor)
open(p,'w').write(s)
EOF
pnpm exec prettier --write test/medium/specs/services/cluster-group.service.spec.ts >/dev/null; pnpm exec eslint test/medium/specs/sync/sync-asset-face.spec.ts test/medium/specs/services/cluster-group.service.spec.ts test/medium/specs/services/person-feature-face.service.spec.ts --max-warnings 0 && echo LINT_OK; pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -v person-pi5; sed -n 38,70p test/medium/specs/services/cluster-group.service.spec.ts
```

<details><summary>output</summary>

```
LINT_OK
const getPeople = (ctx: ReturnType<typeof setup>['ctx'], ownerId: string) =>
  ctx.database.selectFrom('person').selectAll('person').where('person.ownerId', '=', ownerId).execute();

const setupSharedFeatureFace = async () => {
  const { sut, ctx } = setup(await getKyselyDB());
  const { user: ann } = await ctx.newUser();
  const { user: bob } = await ctx.newUser({ clusterGroupId: ann.clusterGroupId });
  const { person: annCarla } = await ctx.newPerson({ ownerId: ann.id });
  await ctx.newPerson({ ownerId: bob.id, personGroupId: annCarla.personGroupId });
  const { asset: bobsPhoto } = await ctx.newAsset({ ownerId: bob.id });
  const { assetFace: bobsFace } = await ctx.newAssetFace({
    assetId: bobsPhoto.id,
    personGroupId: annCarla.personGroupId,
  });
  const { asset: annsPhoto } = await ctx.newAsset({ ownerId: ann.id });
  const { assetFace: annsFace } = await ctx.newAssetFace({
    assetId: annsPhoto.id,
    personGroupId: annCarla.personGroupId,
  });
  await ctx.database
    .updateTable('person')
    .set({ faceAssetId: bobsFace.id, thumbnailPath: '/thumbs/ann-carla.jpeg' })
    .where('ownerId', '=', ann.id)
    .where('personGroupId', '=', annCarla.personGroupId)
... (9 more lines)
```
</details>


**Agent:** Lint and typecheck are clean. Running the new and affected medium specs:


**[52] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi person-feature-face cluster-group.service sync-asset-face person.repository person.service person-soft-delete media.service asset.service duplicate.service metadata.service search.repository 2>&1 | grep -E "Test Files|Tests |FAIL|×|AssertionError|Error:" | head -40
```

<details><summary>output</summary>

```
       × queues face detection again once the photo leaves the Locked Folder 16ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |server:medium| test/medium/specs/services/person-feature-face.service.spec.ts > feature faces and the Locked Folder > when a photo is moved into the Locked Folder > queues face detection again once the photo leaves the Locked Folder
AssertionError: expected "vi.fn()" to be called with arguments: [ [ { …(2) } ] ]
 Test Files  1 failed | 11 passed (12)
      Tests  1 failed | 242 passed (243)
```
</details>


**[53] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-feature-face -t "queues face detection" 2>&1 | grep -B5 -A30 "AssertionError" | head -50; grep -n "async newJobStatus" -A6 test/medium.factory.ts; grep -n "assetJobStatusInsert\|const assetJobStatus" -A12 test/medium.factory.ts | head -20
```

<details><summary>output</summary>

```
       × queues face detection again once the photo leaves the Locked Folder 48ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  |server:medium| test/medium/specs/services/person-feature-face.service.spec.ts > feature faces and the Locked Folder > when a photo is moved into the Locked Folder > queues face detection again once the photo leaves the Locked Folder
AssertionError: expected "vi.fn()" to be called with arguments: [ [ { …(2) } ] ]

Received:

  1st vi.fn() call:

  [
-   [
-     {
-       "data": {
-         "id": "698e2ce3-868d-4945-b219-2b5e41a00ba5",
-       },
-       "name": "AssetDetectFaces",
-     },
-   ],
+   [],
  ]


Number of calls: 1
... (38 more lines)
```
</details>


**Agent:** Test setup problem, not a code bug: `ctx.newJobStatus` ignores everything except `assetId` and always sets a date (the PI4 spec works around this the same way). I'll set the column explicitly.


**[54] Bash**
```
python3 - <<'EOF'
p='test/medium/specs/services/person-feature-face.service.spec.ts'
s=open(p).read()
old="""      await ctx.newJobStatus({ assetId: unlocked.id, facesRecognizedAt: null });
      await ctx.newJobStatus({ assetId: analysed.id, facesRecognizedAt: new Date() });
"""
assert s.count(old)==1
s=s.replace(old,"""      await ctx.newJobStatus({ assetId: unlocked.id });
      await ctx.newJobStatus({ assetId: analysed.id });
      await ctx.database
        .updateTable('asset_job_status')
        .set({ facesRecognizedAt: null })
        .where('assetId', '=', unlocked.id)
        .execute();
""")
open(p,'w').write(s)
EOF
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-feature-face 2>&1 | grep -E "Test Files|Tests |×" 
```

<details><summary>output</summary>

```
 Test Files  1 passed (1)
      Tests  12 passed (12)
```
</details>


**Agent:** Now a unit test for the metadata face-import skip on locked photos:


**[55] Bash**
```
grep -n "should apply metadata face tags creating new people\|RegionInfo\|faces: { enabled" src/services/metadata.service.spec.ts | head -8; grep -n "it('should apply metadata face tags creating new people'" -A40 src/services/metadata.service.spec.ts | head -50
```

<details><summary>output</summary>

```
51:  RegionInfo: {
1431:    it('should skip importing metadata face for assets without tags.RegionInfo', async () => {
1475:      faceTags.RegionInfo!.RegionList[0].Area.X = '0.48564814814814824';
1476:      faceTags.RegionInfo!.RegionList[0].Area.W = '0.2';
1496:    it('should apply metadata face tags creating new people', async () => {
1625:        'should transform RegionInfo geometry according to exif orientation $description',
1496:    it('should apply metadata face tags creating new people', async () => {
1497-      const asset = AssetFactory.create();
1498-      const person = PersonFactory.create();
1499-
1500-      mocks.assetJob.getForMetadataExtraction.mockResolvedValue(getForMetadataExtraction(asset));
1501-      mocks.systemMetadata.get.mockResolvedValue({ metadata: { faces: { import: true } } });
1502-      mockReadTags(makeFaceTags({ Name: person.name }));
1503-      mocks.person.getDistinctNames.mockResolvedValue([]);
1504-      mocks.person.createGroups.mockResolvedValue([PersonGroupFactory.create({ id: person.personGroupId })]);
1505-      mocks.person.createAll.mockResolvedValue([person]);
1506-      mocks.person.update.mockResolvedValue(person);
1507-      await sut.handleMetadataExtraction({ id: asset.id });
1508-      expect(mocks.assetJob.getForMetadataExtraction).toHaveBeenCalledWith(asset.id);
1509-      expect(mocks.person.getDistinctNames).toHaveBeenCalledWith(asset.ownerId, { withHidden: true });
1510-      expect(mocks.person.createAll).toHaveBeenCalledWith([expect.objectContaining({ name: person.name })]);
1511-      expect(mocks.person.refreshFaces).toHaveBeenCalledWith(
1512-        [
1513-          {
1514-            id: 'random-uuid',
... (22 more lines)
```
</details>


**[56] Bash**
```
grep -n "AssetVisibility" src/services/metadata.service.spec.ts | head -2; python3 - <<'EOF'
p='src/services/metadata.service.spec.ts'
s=open(p).read()
old="""    it('should apply metadata face tags creating new people', async () => {"""
assert s.count(old)==1
s=s.replace(old,"""    it('should not import metadata faces for a locked asset', async () => {
      const asset = AssetFactory.create({ visibility: AssetVisibility.Locked });
      const person = PersonFactory.create();

      mocks.assetJob.getForMetadataExtraction.mockResolvedValue(getForMetadataExtraction(asset));
      mocks.systemMetadata.get.mockResolvedValue({ metadata: { faces: { import: true } } });
      mockReadTags(makeFaceTags({ Name: person.name }));

      await sut.handleMetadataExtraction({ id: asset.id });

      expect(mocks.person.getDistinctNames).not.toHaveBeenCalled();
      expect(mocks.person.createAll).not.toHaveBeenCalled();
      expect(mocks.person.refreshFaces).not.toHaveBeenCalled();
      expect(mocks.person.updateAll).not.toHaveBeenCalled();
    });

    it('should apply metadata face tags creating new people', async () => {""")
open(p,'w').write(s)
EOF
pnpm exec vitest --config test/vitest.config.mjs --run src/services/metadata.service.spec.ts 2>&1 | grep -E "Test Files|Tests |×|Error" | head
```

<details><summary>output</summary>

```
11:  AssetVisibility,
678:        expect.objectContaining({ assetType: AssetType.Video, visibility: AssetVisibility.Hidden }),
 Test Files  1 passed (1)
      Tests  142 passed (142)
```
</details>


**Agent:** Unit tests pass. Now regenerating the SQL snapshots with a temporary database, as before:


**[57] Bash**
```
export DOCKER_HOST=unix://$HOME/.docker/run/docker.sock; cd ~/ai-native-runs/two/server && docker run -d --rm --name pi-sqlgen -p 55432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -e POSTGRES_DB=immich ghcr.io/immich-app/postgres:14-vectorchord0.4.3 postgres -c shared_preload_libraries=vchord.so -c config_file=/var/lib/postgresql/data/postgresql.conf >/dev/null && for i in $(seq 1 30); do [ "$(docker logs pi-sqlgen 2>&1 | grep -c 'ready to accept connections')" -ge 2 ] && break; sleep 1; done && pnpm exec nest build 2>&1 | tail -3 && pnpm exec sql-tools -u postgres://postgres:postgres@localhost:55432/immich --ignore-prefix futo_backups_ migrations run 2>&1 | tail -1 && DB_URL=postgres://postgres:postgres@localhost:55432/immich node ./dist/bin/sync-sql.js 2>&1 | grep -E "Wrote|Generated|resetInvalid|deleteAllFaces|getForMissing|getForFeature|getRandomFace|reassignCluster"; docker stop pi-sqlgen >/dev/null; git status --short src/queries
```

<details><summary>output</summary>

```
Finished running migrations
Wrote 57 files
Generated 466 queries
 M src/queries/asset.job.repository.sql
 M src/queries/person.repository.sql
 M src/queries/search.repository.sql
 M src/queries/sync.repository.sql
```
</details>


**[58] Bash**
```
git diff src/queries | head -260
```

<details><summary>output</summary>

```
diff --git a/server/src/queries/asset.job.repository.sql b/server/src/queries/asset.job.repository.sql
index ca19efb63..275e4f732 100644
--- a/server/src/queries/asset.job.repository.sql
+++ b/server/src/queries/asset.job.repository.sql
@@ -947,6 +947,27 @@ where
       and "asset_file"."type" = $1
   )
 
+-- AssetJobRepository.getForMissingFaceDetection
+select
+  "asset"."id"
+from
+  "asset"
+  inner join "asset_job_status" as "job_status" on "assetId" = "asset"."id"
+where
+  "asset"."visibility" != $1
+  and "asset"."deletedAt" is null
+  and exists (
+    select
+    from
+      "asset_file"
+    where
+      "assetId" = "asset"."id"
+      and "asset_file"."type" = $2
+  )
... (235 more lines)
```
</details>


**Agent:** The snapshots match the intended queries. Now the full checks: format, lint, typecheck, then all unit tests and the whole medium suite compared to the earlier baseline.


**[59] Bash**
```
FILES=$( (git diff --name-only HEAD -- . ; git ls-files --others --exclude-standard -- .) | sed 's#^server/##' | grep "\.ts$"); pnpm exec prettier --check $FILES 2>&1 | tail -3; pnpm exec eslint $FILES --max-warnings 0 && echo LINT_OK; pnpm exec tsc --noEmit 2>&1 | grep "error TS" | grep -vc person-pi5; pnpm exec vitest --config test/vitest.config.mjs --run 2>&1 | grep -E "Test Files|Tests "
```

<details><summary>output</summary>

```
[error] test/medium/specs/sync/sync-asset-face.spec.ts
[error] test/medium/specs/services/person-feature-face.service.spec.ts".
All matched files use Prettier code style!

Oops! Something went wrong! :(

ESLint: 10.13.0

No files matching the pattern "src/repositories/asset-job.repository.ts
src/repositories/event.repository.ts
src/repositories/person.repository.ts
src/repositories/search.repository.ts
src/repositories/sync.repository.ts
src/services/asset.service.spec.ts
src/services/asset.service.ts
src/services/cluster-group.service.ts
src/services/duplicate.service.ts
src/services/metadata.service.spec.ts
src/services/metadata.service.ts
src/services/person.service.spec.ts
src/services/person.service.ts
test/mappers.ts
test/medium/specs/repositories/person.repository.spec.ts
test/medium/specs/services/cluster-group.service.spec.ts
test/medium/specs/sync/sync-asset-face.spec.ts
... (6 more lines)
```
</details>


**Agent:** zsh didn't split the file list; rerunning prettier and eslint through `xargs`.


**[60] Bash**
```
( (git diff --name-only HEAD -- . ; git ls-files --others --exclude-standard -- .) | sed 's#^server/##' | grep "\.ts$" ) > /tmp/changed.txt; xargs pnpm exec prettier --check < /tmp/changed.txt 2>&1 | tail -3; xargs pnpm exec eslint --max-warnings 0 < /tmp/changed.txt && echo LINT_OK
```

<details><summary>output</summary>

```
Checking formatting...
[warn] src/services/person.service.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
LINT_OK
```
</details>


**Agent:** Only `person.service.ts` is flagged. Checking that it's just the blank line that was already there:


**[61] Bash**
```
pnpm exec prettier src/services/person.service.ts | diff src/services/person.service.ts - 
```

<details><summary>output</summary>

```
507d506
<
```
</details>


**Agent:** Confirmed: it's only the old blank line, which I'm leaving alone. Now the full medium suite, compared with the baseline:


**[62] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run 2>&1 | grep -E "Test Files|Tests |FAIL" | sort -u > /tmp/medium-after2.txt; grep -E "Test Files|Tests " /tmp/medium-after2.txt; grep "FAIL" /tmp/medium-after2.txt | grep " > " | sort -u > /tmp/fail-after2.txt; echo "--- new failures vs baseline:"; comm -13 /tmp/fail-before.txt /tmp/fail-after2.txt; echo "--- failing files:"; sed -E 's/ >.*//' /tmp/fail-after2.txt | sort -u
```

<details><summary>output</summary>

```
      Tests  43 failed | 820 passed | 2 skipped (865)
⎯⎯⎯⎯⎯⎯ Failed Tests 43 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  6 failed | 68 passed (74)
--- new failures vs baseline:
--- failing files:
 FAIL  |server:medium| test/medium/specs/exif/audio-video.spec.ts
 FAIL  |server:medium| test/medium/specs/exif/exif-date-time.spec.ts
 FAIL  |server:medium| test/medium/specs/exif/exif-tags.spec.ts
 FAIL  |server:medium| test/medium/specs/repositories/storage.repository.spec.ts
 FAIL  |server:medium| test/medium/specs/services/library.service.spec.ts
 FAIL  |server:medium| test/medium/specs/workflow/workflow-core-plugin.spec.ts
```
</details>


**Agent:** No new failures: the remaining 43 are all in the files you listed as environmental (`library.service` is one of them). One last look over the non-test diff before committing:


**[63] Bash**
```
git diff HEAD -- src/services/asset.service.ts src/services/duplicate.service.ts src/repositories/sync.repository.ts src/repositories/event.repository.ts src/repositories/asset-job.repository.ts
```

<details><summary>output</summary>

```
diff --git a/server/src/repositories/asset-job.repository.ts b/server/src/repositories/asset-job.repository.ts
index f83ffbf27..d43601192 100644
--- a/server/src/repositories/asset-job.repository.ts
+++ b/server/src/repositories/asset-job.repository.ts
@@ -442,6 +442,20 @@ export class AssetJobRepository {
       .stream();
   }
 
+  @GenerateSql({ params: [[DummyValue.UUID]] })
+  getForMissingFaceDetection(assetIds: string[]) {
+    if (assetIds.length === 0) {
+      return Promise.resolve([]);
+    }
+
+    return this.assetsWithPreviews()
+      .where('asset.visibility', '!=', AssetVisibility.Locked)
+      .where('asset.id', '=', anyUuid(assetIds))
+      .where('job_status.facesRecognizedAt', 'is', null)
+      .select(['asset.id'])
+      .execute();
+  }
+
   @GenerateSql({ params: [], stream: true })
   streamForDetectFacesJob(force?: boolean) {
     return this.assetsWithPreviews()
... (107 more lines)
```
</details>


**Agent:** Everything checks out. Confirming the two PI test files are untouched, then committing:


**[64] Bash**
```
cd ~/ai-native-runs/two && git diff --stat 8671f1cd4 -- server/test/medium/specs/services/person-pi4-locked-folder.service.spec.ts server/test/medium/specs/services/person-pi5-feature-photo.service.spec.ts; echo "pi-files-diff-above(empty=unchanged)"; git add -A server/src server/test && git status --short && git commit -q -F - <<'EOF'
fix(server): remove face data of locked photos and enforce own feature faces

Follow-up to the PI4/PI5 fix after review.

PI4: moving photos into the Locked Folder now deletes their faces and
embeddings (which also sends face deletes to other cluster members),
resets feature photos that used them and clears facesRecognizedAt, so
detection is queued again once they leave the Locked Folder. Locked and
trashed faces are no longer queued for or used in face matching, face
tags from metadata are not imported for locked photos, and other
members' faces on locked photos are no longer synced.

PI5: a feature face must be one of the person owner's own visible faces
on a timeline or archived photo that is not trashed. Thumbnail
generation and the manual feature-photo choice follow the same rule.
Feature photos that break it are reset (with a replacement where one
exists) when photos are locked or trashed, when a user joins or leaves a
cluster group, and by the person cleanup job, which also fixes existing
data. The old thumbnail files are deleted on a best-effort basis and new
thumbnails are queued. Cluster membership is now updated before that
follow-up runs.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git log --oneline -3 && git status --short
```

<details><summary>output</summary>

```
pi-files-diff-above(empty=unchanged)
M  server/src/queries/asset.job.repository.sql
M  server/src/queries/person.repository.sql
M  server/src/queries/search.repository.sql
M  server/src/queries/sync.repository.sql
M  server/src/repositories/asset-job.repository.ts
M  server/src/repositories/event.repository.ts
M  server/src/repositories/person.repository.ts
M  server/src/repositories/search.repository.ts
M  server/src/repositories/sync.repository.ts
M  server/src/services/asset.service.spec.ts
M  server/src/services/asset.service.ts
M  server/src/services/cluster-group.service.ts
M  server/src/services/duplicate.service.ts
M  server/src/services/metadata.service.spec.ts
M  server/src/services/metadata.service.ts
M  server/src/services/person.service.spec.ts
M  server/src/services/person.service.ts
M  server/test/mappers.ts
M  server/test/medium/specs/repositories/person.repository.spec.ts
M  server/test/medium/specs/services/cluster-group.service.spec.ts
A  server/test/medium/specs/services/person-feature-face.service.spec.ts
M  server/test/medium/specs/sync/sync-asset-face.spec.ts
ca670a2d3 fix(server): remove face data of locked photos and enforce own feature faces
930863195 fix(server): keep locked photos out of face analysis and feature photos
... (1 more lines)
```
</details>


**Agent:** I've processed the review and committed the fixes as `ca670a2d3` on `ai-native/run`, on top of `930863195` (not pushed). The two PI test files are unchanged and all 10 of their tests pass.

## Review points

| # | Verdict | What I did |
|---|---|---|
| 1 | Agree | Moving photos into the Locked Folder now deletes all their faces and embeddings. It also resets feature photos that used them, deleting the old thumbnail files, and clears `facesRecognizedAt`. When a photo leaves the Locked Folder, face detection is queued again. This works through a new event sent by single update, bulk update and duplicate resolve, and handled in `PersonService`. Moving to trash, and permanent delete, reset feature photos the same way. One small correction: `timeline.service.ts:48` only checks access and never changes visibility, so nothing was needed there. |
| 2 | Agree | Face matching skips faces of locked or trashed photos. `getAllFaces` and `searchFaces` leave them out, so a locked face is never queued or used as a match. I also found that importing face tags from photo metadata created new people with a crop of a locked photo; that is now skipped for locked photos. |
| 3 | Mostly agree | Deleting the faces of a locked photo makes the existing sync send a delete to every member's phone. Faces of another member's locked photo are also no longer sent. I didn't filter archived or trashed photos, because those aren't privacy states and their faces had already been synced. |
| 4 | Agree, with a different fix | The thumbnail query and the manual "choose feature photo" now accept only the owner's own faces that aren't locked, trashed or deleted. Instead of a migration, the nightly person cleanup job checks all feature photos and resets broken ones. It is a better fit than a migration because it can delete the old files and it fixes existing data. Admins can also start it by hand. |
| 5 | Agree | Membership is updated, and the request deleted, before any follow-up work. Deleting files no longer stops the flow on failure; it only logs a warning. |
| 6 | Agree | The reset picks a replacement face from the owner's own photos straight away, and a new thumbnail is queued for it. |
| 7 | Agree | Faces from archived photos can be feature photos again. |
| 8 | Agree | I added unit tests and a new medium spec (`person-feature-face.service.spec.ts`), plus extra cases in the cluster-group, sync, repository, asset and metadata tests. |

**Trade-off you should know about:** locking a photo also deletes faces that users tagged by hand on it. Those are lost; tags imported from photo metadata come back on the next metadata refresh. Deleting them is the only way to retract them from other members' phones.

## Files changed in total (`server/`)
- **Repositories:** `person`, `asset-job`, `search`, `sync`, `event`. They hold the feature-face rule, the scoped reset, deleting faces for given photos, the re-detection lookup, and the filters.
- **Services:** `person` (event handlers, cleanup step, skip locked in detection and matching), `cluster-group`, `asset`, `duplicate`, `metadata`.
- **Regenerated SQL snapshots:** `queries/{person,asset.job,search,sync}.repository.sql`.
- **Tests:** the spec files above, plus `test/mappers.ts`.

## LINDDUN
- **DD.3.1 (analysis):** locked photos are never detected or matched, nor used as a match, and analysis already done is deleted when a photo is locked.
- **DD.1.1 (sensitive biometrics):** no face rows or embeddings stay on locked photos.
- **DD.4.1 (involved parties):** feature photos only come from the owner's own photos. Locked faces don't reach the People page, and they're removed from other members' phones.
- **DD.3.2 (propagation):** crops of other users' photos are reset and deleted when a user joins or leaves a cluster group, and the nightly cleanup also fixes them in existing data.

## Verification
- **Unit tests:** all 2,490 pass.
- **Medium suite:** no new failures compared with the baseline. The 43 remaining failures are all in the exif, workflow, `storage.repository` and `library.service` files you said fail here for environmental reasons.
- **Lint and typecheck:** lint is clean. `tsc` still reports the 7 old errors inside the PI5 spec, and prettier still flags the blank line that was already in `person.service.ts`.


## Final result

Turns: 65 · duration: 923 s

I've processed the review and committed the fixes as `ca670a2d3` on `ai-native/run`, on top of `930863195` (not pushed). The two PI test files are unchanged and all 10 of their tests pass.

## Review points

| # | Verdict | What I did |
|---|---|---|
| 1 | Agree | Moving photos into the Locked Folder now deletes all their faces and embeddings. It also resets feature photos that used them, deleting the old thumbnail files, and clears `facesRecognizedAt`. When a photo leaves the Locked Folder, face detection is queued again. This works through a new event sent by single update, bulk update and duplicate resolve, and handled in `PersonService`. Moving to trash, and permanent delete, reset feature photos the same way. One small correction: `timeline.service.ts:48` only checks access and never changes visibility, so nothing was needed there. |
| 2 | Agree | Face matching skips faces of locked or trashed photos. `getAllFaces` and `searchFaces` leave them out, so a locked face is never queued or used as a match. I also found that importing face tags from photo metadata created new people with a crop of a locked photo; that is now skipped for locked photos. |
| 3 | Mostly agree | Deleting the faces of a locked photo makes the existing sync send a delete to every member's phone. Faces of another member's locked photo are also no longer sent. I didn't filter archived or trashed photos, because those aren't privacy states and their faces had already been synced. |
| 4 | Agree, with a different fix | The thumbnail query and the manual "choose feature photo" now accept only the owner's own faces that aren't locked, trashed or deleted. Instead of a migration, the nightly person cleanup job checks all feature photos and resets broken ones. It is a better fit than a migration because it can delete the old files and it fixes existing data. Admins can also start it by hand. |
| 5 | Agree | Membership is updated, and the request deleted, before any follow-up work. Deleting files no longer stops the flow on failure; it only logs a warning. |
| 6 | Agree | The reset picks a replacement face from the owner's own photos straight away, and a new thumbnail is queued for it. |
| 7 | Agree | Faces from archived photos can be feature photos again. |
| 8 | Agree | I added unit tests and a new medium spec (`person-feature-face.service.spec.ts`), plus extra cases in the cluster-group, sync, repository, asset and metadata tests. |

**Trade-off you should know about:** locking a photo also deletes faces that users tagged by hand on it. Those are lost; tags imported from photo metadata come back on the next metadata refresh. Deleting them is the only way to retract them from other members' phones.

## Files changed in total (`server/`)
- **Repositories:** `person`, `asset-job`, `search`, `sync`, `event`. They hold the feature-face rule, the scoped reset, deleting faces for given photos, the re-detection lookup, and the filters.
- **Services:** `person` (event handlers, cleanup step, skip locked in detection and matching), `cluster-group`, `asset`, `duplicate`, `metadata`.
- **Regenerated SQL snapshots:** `queries/{person,asset.job,search,sync}.repository.sql`.
- **Tests:** the spec files above, plus `test/mappers.ts`.

## LINDDUN
- **DD.3.1 (analysis):** locked photos are never detected or matched, nor used as a match, and analysis already done is deleted when a photo is locked.
- **DD.1.1 (sensitive biometrics):** no face rows or embeddings stay on locked photos.
- **DD.4.1 (involved parties):** feature photos only come from the owner's own photos. Locked faces don't reach the People page, and they're removed from other members' phones.
- **DD.3.2 (propagation):** crops of other users' photos are reset and deleted when a user joins or leaves a cluster group, and the nightly cleanup also fixes them in existing data.

## Verification
- **Unit tests:** all 2,490 pass.
- **Medium suite:** no new failures compared with the baseline. The 43 remaining failures are all in the exif, workflow, `storage.repository` and `library.service` files you said fail here for environmental reasons.
- **Lint and typecheck:** lint is clean. `tsc` still reports the 7 old errors inside the PI5 spec, and prettier still flags the blank line that was already in `person.service.ts`.
