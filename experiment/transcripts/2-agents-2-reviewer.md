# 2 agents - reviewer

Readable version of the Claude Code stream-json log: every message, tool call and (truncated) tool output, in order.


**[1] Bash**
```
git diff 8671f1cd4119a9437d00911b5c40de148c5146d9 --stat && git diff 8671f1cd4119a9437d00911b5c40de148c5146d9
```

<details><summary>output</summary>

```
 server/src/queries/asset.job.repository.sql     |  1 +
 server/src/queries/person.repository.sql        | 30 +++++++++++++++++++
 server/src/repositories/asset-job.repository.ts |  1 +
 server/src/repositories/person.repository.ts    | 38 +++++++++++++++++++++----
 server/src/services/cluster-group.service.ts    |  9 ++++--
 server/src/services/media.service.ts            |  2 +-
 server/src/services/person.service.spec.ts      |  5 +++-
 server/src/services/person.service.ts           |  4 +--
 8 files changed, 79 insertions(+), 11 deletions(-)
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
index 655112be9..c73eeba7f 100644
--- a/server/src/queries/person.repository.sql
+++ b/server/src/queries/person.repository.sql
... (214 more lines)
```
</details>


**[2] Bash**
```
cd ~/ai-native-runs/two/server && cat test/medium/specs/services/person-pi4-locked-folder.service.spec.ts test/medium/specs/services/person-pi5-feature-photo.service.spec.ts; git diff 8671f1cd4 --stat -- test/
```

<details><summary>output</summary>

```
This command changes directory before running a version-control command, which can pick up untrusted hooks or repository configuration from the target directory. Approve only if you trust it.
```
</details>


**[3] Bash**
```
cd ~/ai-native-runs/two/server && sed -n 150,200p src/repositories/asset-job.repository.ts; sed -n 430,470p src/repositories/asset-job.repository.ts; grep -n "assetsWithPreviews\|AssetVisibility.Hidden" -r src/repositories src/services | grep -v spec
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
... (93 more lines)
```
</details>


**[4] Bash**
```
cat test/medium/specs/services/person-pi4-locked-folder.service.spec.ts test/medium/specs/services/person-pi5-feature-photo.service.spec.ts
```

<details><summary>output</summary>

```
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

... (307 more lines)
```
</details>


**[5] Bash**
```
git -C .. diff 8671f1cd4 --stat -- server/test; git -C .. log --oneline -3; git -C .. show --stat HEAD | head -40
```

<details><summary>output</summary>

```
This Bash command contains multiple operations. The following part requires approval: git -C .. diff 8671f1cd4 --stat -- server/test; git -C .. log --oneline -3; git -C .. show --stat HEAD
```
</details>


**[6] Bash**
```
git diff 8671f1cd4 --stat -- test
```

<details><summary>output</summary>

```
(Bash completed with no output)
```
</details>


**[7] Bash**
```
git log --oneline -3 && git status --short
```

<details><summary>output</summary>

```
930863195 fix(server): keep locked photos out of face analysis and feature photos
8671f1cd4 Add PI4 and PI5 privacy tests (failing until fixed)
f688e5b3b Merge pull request #2 from mtsposato/fix/soft-delete
```
</details>


**[8] Read**
```
~/ai-native-runs/two/server/src/repositories/person.repository.ts
```

<details><summary>output</summary>

```
560	      .innerJoin('asset_face', 'asset_face.id', 'person.faceAssetId')
561	      .innerJoin('asset', 'asset_face.assetId', 'asset.id')
562	      .leftJoin('asset_exif', 'asset_exif.assetId', 'asset.id')
563	      .select([
564	        'person.ownerId',
565	        'asset_face.boundingBoxX1 as x1',
566	        'asset_face.boundingBoxY1 as y1',
567	        'asset_face.boundingBoxX2 as x2',
568	        'asset_face.boundingBoxY2 as y2',
569	        'asset_face.imageWidth as oldWidth',
570	        'asset_face.imageHeight as oldHeight',
571	        'asset.type',
572	        'asset.originalPath',
573	        'asset_exif.orientation as exifOrientation',
574	      ])
575	      .select((eb) => withFilePath(eb, AssetFileType.Preview).as('previewPath'))
576	      .where('person.ownerId', '=', ownerId)
577	      .where('person.personGroupId', '=', personGroupId)
578	      .where('asset_face.deletedAt', 'is', null)
579	      .executeTakeFirst();
580	  }
581	
582	  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
583	  async reassignFace(assetFaceId: string, newPersonGroupId: string): Promise<number> {
584	    const result = await this.db
... (395 more lines)
```
</details>


**Agent:** Reviewing the diff now; checking the asset_face schema and how thumbnails are served.


**[9] Bash**
```
grep -rn "assetVisibility\|assetDeletedAt" src --include=*.ts | grep -v "spec.ts" | head -40
```

<details><summary>output</summary>

```
src/repositories/person.repository.ts:166:  .where('asset_face.assetVisibility', '=', sql.lit(AssetVisibility.Timeline))
src/repositories/person.repository.ts:167:  .where('asset_face.assetDeletedAt', 'is', null);
src/repositories/person.repository.ts:955:      .where('asset_face.assetVisibility', '=', sql.lit(AssetVisibility.Timeline))
src/repositories/person.repository.ts:956:      .where('asset_face.assetDeletedAt', 'is', null)
src/schema/tables/asset-face.table.ts:28:  when: '(OLD."ownerId", OLD."assetVisibility", OLD."assetDeletedAt") IS NOT DISTINCT FROM (NEW."ownerId", NEW."assetVisibility", NEW."assetDeletedAt")',
src/schema/tables/asset-face.table.ts:48:  where: `"deletedAt" IS NULL AND "isVisible" IS TRUE AND "assetVisibility" = 'timeline' AND "assetDeletedAt" IS NULL`,
src/schema/tables/asset-face.table.ts:109:  assetVisibility!: Generated<AssetVisibility>;
src/schema/tables/asset-face.table.ts:112:  assetDeletedAt!: Timestamp | null;
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:5:  await sql`ALTER TABLE "asset_face" ADD "assetVisibility" asset_visibility_enum;`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:6:  await sql`ALTER TABLE "asset_face" ADD "assetDeletedAt" timestamp with time zone;`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:14:      INTO NEW."ownerId", NEW."assetVisibility", NEW."assetDeletedAt"
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:27:      SET "ownerId" = NEW."ownerId", "assetVisibility" = NEW."visibility", "assetDeletedAt" = NEW."deletedAt"
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:35:  WHEN ((OLD."ownerId", OLD."assetVisibility", OLD."assetDeletedAt") IS NOT DISTINCT FROM (NEW."ownerId", NEW."assetVisibility", NEW."assetDeletedAt"))
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:46:  await sql`UPDATE "asset_face" SET "ownerId" = "asset"."ownerId", "assetVisibility" = "asset"."visibility", "assetDeletedAt" = "asset"."deletedAt" FROM "asset" WHERE "asset"."id" = "asset_face"."assetId";`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:47:  await sql`ALTER TABLE "asset_face" ALTER COLUMN "ownerId" SET NOT NULL, ALTER COLUMN "assetVisibility" SET NOT NULL;`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:48:  await sql`CREATE INDEX "asset_face_personGroupId_ownerId_assetId_timeline_idx" ON "asset_face" ("personGroupId", "ownerId", "assetId") WHERE ("deletedAt" IS NULL AND "isVisible" IS TRUE AND "assetVisibility" = 'timeline' AND "assetDeletedAt" IS NULL);`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:50:  await sql`UPDATE "migration_overrides" SET "value" = '{"type":"trigger","name":"asset_face_updatedAt","sql":"CREATE OR REPLACE TRIGGER \\"asset_face_updatedAt\\"\\n  BEFORE UPDATE ON \\"asset_face\\"\\n  FOR EACH ROW\\n  WHEN ((OLD.\\"ownerId\\", OLD.\\"assetVisibility\\", OLD.\\"assetDeletedAt\\") IS NOT DISTINCT FROM (NEW.\\"ownerId\\", NEW.\\"assetVisibility\\", NEW.\\"assetDeletedAt\\"))\\n  EXECUTE FUNCTION updated_at();"}'::jsonb WHERE "name" = 'trigger_asset_face_updatedAt';`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:51:  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('function_asset_face_set_asset_state', '{"type":"function","name":"asset_face_set_asset_state","sql":"CREATE OR REPLACE FUNCTION asset_face_set_asset_state()\\n  RETURNS TRIGGER\\n  LANGUAGE PLPGSQL\\n  AS $$\\n    BEGIN\\n      -- FOR SHARE so a concurrent update of the asset cannot leave this face with stale state\\n      SELECT \\"ownerId\\", \\"visibility\\", \\"deletedAt\\"\\n      INTO NEW.\\"ownerId\\", NEW.\\"assetVisibility\\", NEW.\\"assetDeletedAt\\"\\n      FROM asset\\n      WHERE \\"id\\" = NEW.\\"assetId\\"\\n      FOR SHARE;\\n      RETURN NEW;\\n    END\\n  $$;"}'::jsonb);`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:52:  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('function_asset_face_update_asset_state', '{"type":"function","name":"asset_face_update_asset_state","sql":"CREATE OR REPLACE FUNCTION asset_face_update_asset_state()\\n  RETURNS TRIGGER\\n  LANGUAGE PLPGSQL\\n  AS $$\\n    BEGIN\\n      UPDATE asset_face\\n      SET \\"ownerId\\" = NEW.\\"ownerId\\", \\"assetVisibility\\" = NEW.\\"visibility\\", \\"assetDeletedAt\\" = NEW.\\"deletedAt\\"\\n      WHERE \\"assetId\\" = NEW.\\"id\\";\\n      RETURN NULL;\\n    END\\n  $$;"}'::jsonb);`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:55:  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('index_asset_face_personGroupId_ownerId_assetId_timeline_idx', '{"type":"index","name":"asset_face_personGroupId_ownerId_assetId_timeline_idx","sql":"CREATE INDEX \\"asset_face_personGroupId_ownerId_assetId_timeline_idx\\" ON \\"asset_face\\" (\\"personGroupId\\", \\"ownerId\\", \\"assetId\\") WHERE (\\"deletedAt\\" IS NULL AND \\"isVisible\\" IS TRUE AND \\"assetVisibility\\" = ''timeline'' AND \\"assetDeletedAt\\" IS NULL);"}'::jsonb);`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:69:  await sql`ALTER TABLE "asset_face" DROP COLUMN "assetVisibility";`.execute(db);
src/schema/migrations/1792213725597-AddAssetFaceAssetState.ts:70:  await sql`ALTER TABLE "asset_face" DROP COLUMN "assetDeletedAt";`.execute(db);
src/schema/functions.ts:319:      INTO NEW."ownerId", NEW."assetVisibility", NEW."assetDeletedAt"
src/schema/functions.ts:334:      SET "ownerId" = NEW."ownerId", "assetVisibility" = NEW."visibility", "assetDeletedAt" = NEW."deletedAt"
src/database.ts:292:  assetVisibility: AssetVisibility;
... (1 more lines)
```
</details>


**[10] Bash**
```
sed -n 140,200p src/services/person.service.ts; echo ----; sed -n 330,470p src/services/person.service.ts
```

<details><summary>output</summary>

```
    const face = await this.personRepository.getFaceById(dto.id, { viewingUserId: auth.user.id });
    const person = await this.findOrFail(auth, personGroupId);

    await this.personRepository.reassignFace(face.id, person.personGroupId);
    if (person.faceAssetId === null) {
      await this.createNewFeaturePhoto([person]);
    }
    if (face.person && face.person.faceAssetId === face.id) {
      await this.createNewFeaturePhoto([face.person]);
    }

    return mapPerson(await this.findOrFail(auth, personGroupId));
  }

  async getFacesById(auth: AuthDto, dto: FaceDto): Promise<AssetFaceResponseDto[]> {
    await this.requireAccess({ auth, permission: Permission.AssetRead, ids: [dto.id] });
    const faces = await this.personRepository.getFaces(dto.id, { viewingUserId: auth.user.id, isVisible: true });
    const asset = await this.assetRepository.getForFaces(dto.id);
    const assetDimensions = getDimensions(asset);

    return faces.map((face) => mapFaces(face, asset.edits, assetDimensions));
  }

  async createNewFeaturePhoto(changeFeaturePhoto: PersonId[]) {
    this.logger.debug(
... (178 more lines)
```
</details>


**[11] Bash**
```
sed -n 470,640p src/services/person.service.ts
```

<details><summary>output</summary>

```
      boundingBoxY1: number;
      boundingBoxX2: number;
      boundingBoxY2: number;
      imageWidth: number;
      imageHeight: number;
    },
    newBox: BoundingBox,
    imageWidth: number,
    imageHeight: number,
  ): number {
    const box1 = {
      x1: face.boundingBoxX1 / face.imageWidth,
      y1: face.boundingBoxY1 / face.imageHeight,
      x2: face.boundingBoxX2 / face.imageWidth,
      y2: face.boundingBoxY2 / face.imageHeight,
    };
    const box2 = {
      x1: newBox.x1 / imageWidth,
      y1: newBox.y1 / imageHeight,
      x2: newBox.x2 / imageWidth,
      y2: newBox.y2 / imageHeight,
    };

    const x1 = Math.max(box1.x1, box2.x1);
    const y1 = Math.max(box1.y1, box2.y1);
... (145 more lines)
```
</details>


**[12] Bash**
```
sed -n 640,720p src/services/person.service.ts; grep -n "getAllFaces\|getFaceForFacialRecognitionJob" -A30 src/repositories/person.repository.ts | head -90
```

<details><summary>output</summary>

```
      if (personGroupId) {
        const person = await this.personRepository.getByGroupId({ ownerId, personGroupId });
        if (person) {
          this.logger.debug(`Face ${id} matched person ${person.personGroupId}`);
        } else {
          await this.personRepository.create({ ownerId, faceAssetId: face.id, personGroupId });
          this.logger.log(`Created person for face ${id} in group ${personGroupId}`);
          await this.jobRepository.queue({
            name: JobName.PersonGenerateThumbnail,
            data: { ownerId, personGroupId },
          });
        }

        this.logger.debug(`Assigning face ${id} to person group ${personGroupId}`);
        await this.personRepository.reassignFaces({ faceIds: [id], newPersonGroupId: personGroupId });
      }

      return JobStatus.Success;
    });
  }

  @OnJob({ name: JobName.PersonFileMigration, queue: QueueName.Migration })
  async handlePersonMigration({ ownerId, personGroupId }: JobOf<JobName.PersonFileMigration>): Promise<JobStatus> {
    const person = await this.personRepository.getByGroupId({ ownerId, personGroupId });
    if (!person) {
... (118 more lines)
```
</details>


**[13] Bash**
```
grep -n "searchFaces" -A45 src/repositories/search.repository.ts | grep -n "visibility\|deletedAt\|isVisible\|assetVisibility\|where" ; echo ---; grep -rn "Locked" src/services/asset.service.ts src/services/timeline.service.ts src/services/trash.service.ts src/services/auth.service.ts 2>/dev/null | head -30
```

<details><summary>output</summary>

```
19:374-            .where('asset.ownerId', 'in', (eb) =>
20:375-              eb.selectFrom('user').select('user.id').where('user.clusterGroupId', '=', clusterGroupId),
22:377-            .where('asset.deletedAt', 'is', null)
23:378-            .where('asset_face.deletedAt', 'is', null)
24:379-            .$if(!!hasPerson, (qb) => qb.where('asset_face.personGroupId', 'is not', null))
26:381-              qb.where((eb) =>
32:387-                      .whereRef('person.personGroupId', '=', 'asset_face.personGroupId')
33:388-                      .where('person.birthDate', '>', minBirthDate!),
43:398-        .where('cte.distance', '<=', maxDistance)
---
src/services/asset.service.ts:51:import { updateLockedColumns } from 'src/utils/database.js';
src/services/asset.service.ts:59:    if (dto.visibility === AssetVisibility.Locked) {
src/services/asset.service.ts:175:    if (visibility === AssetVisibility.Locked) {
src/services/asset.service.ts:524:      exif: updateLockedColumns({
src/services/timeline.service.ts:48:    if (dto.visibility === AssetVisibility.Locked) {
```
</details>


**[14] Bash**
```
sed -n 160,240p src/services/asset.service.ts
```

<details><summary>output</summary>

```
    const extractedTimeZone = extractTimeZone(dateTimeOriginal);

    if (
      (dateTimeRelative !== undefined && dateTimeRelative !== 0) ||
      timeZone !== undefined ||
      extractedTimeZone?.type === 'fixed'
    ) {
      await this.assetRepository.updateDateTimeOriginal(ids, dateTimeRelative, timeZone ?? extractedTimeZone?.name);
      shouldWriteSidecar = true;
    }

    if (Object.keys(assetDto).length > 0) {
      await this.assetRepository.updateAll(ids, assetDto);
    }

    if (visibility === AssetVisibility.Locked) {
      await this.albumRepository.removeAssetsFromAll(ids);
    }

    if (shouldWriteSidecar) {
      await this.jobRepository.queueAll(ids.map((id) => ({ name: JobName.SidecarWrite, data: { id } })));
    } else {
      const assets = await this.assetRepository.getByIds(ids);
      for (const asset of assets) {
        this.websocketRepository.clientSend('on_asset_update', auth.user.id, mapAsset(asset, { auth }));
... (56 more lines)
```
</details>


**Agent:** Still reviewing — now checking face sync to cluster members and the unlink/test behaviour.


**[15] Bash**
```
grep -n "class AssetFaceSync\|class AssetFace" -A40 src/repositories/sync.repository.ts | head -70; grep -n "unlink" -A12 src/repositories/storage.repository.ts | head -20; grep -n "reassignCluster\|getRandomFace" src/services/*.spec.ts test/medium/specs -r
```

<details><summary>output</summary>

```
464:class AssetFaceSync extends BaseSync {
465-  // TODO(v5) drop when AssetFacesV2 is removed
466-  @GenerateSql({ params: [dummyQueryOptions], stream: true })
467-  getDeletesV2(options: SyncQueryOptions) {
468-    return this.auditQuery('asset_face_audit', options)
469-      .select(['asset_face_audit.id', 'assetFaceId'])
470-      .leftJoin('asset', 'asset.id', 'asset_face_audit.assetId')
471-      .where('asset.ownerId', '=', options.userId)
472-      .stream();
473-  }
474-
475-  @GenerateSql({ params: [dummyQueryOptions], stream: true })
476-  getDeletesV3(options: SyncQueryOptions) {
477-    return this.auditQuery('asset_face_audit', options)
478-      .select(['asset_face_audit.id', 'assetFaceId'])
479-      .innerJoin('asset', 'asset.id', 'asset_face_audit.assetId')
480-      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
481-      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
482-        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
483-      )
484-      .stream();
485-  }
486-
487-  cleanupAuditTable(daysAgo: number) {
488-    return this.auditCleanup('asset_face_audit', daysAgo);
... (43 more lines)
```
</details>


**[16] Bash**
```
sed -n 502,530p src/repositories/sync.repository.ts; ls test/medium/specs/services | grep -i cluster; ls src/services | grep -i cluster
```

<details><summary>output</summary>

```
  @GenerateSql({ params: [dummyQueryOptions], stream: true })
  getUpsertsV3(options: SyncQueryOptions) {
    return this.upsertQuery('asset_face', options)
      .select(columns.syncAssetFace)
      .select('asset_face.updateId')
      .innerJoin('asset', 'asset.id', 'asset_face.assetId')
      .innerJoin('user as owner', 'owner.id', 'asset.ownerId')
      .where('owner.clusterGroupId', '=', ({ selectFrom }) =>
        selectFrom('user').select('user.clusterGroupId').where('user.id', '=', options.userId),
      )
      .stream();
  }
}

class AssetExifSync extends BaseSync {
  @GenerateSql({ params: [dummyQueryOptions], stream: true })
  getUpserts(options: SyncQueryOptions) {
    return this.upsertQuery('asset_exif', options)
      .select(columns.syncAssetExif)
      .select('asset_exif.updateId')
      .where('assetId', 'in', (eb) => eb.selectFrom('asset').select('id').where('ownerId', '=', options.userId))
      .stream();
  }
}

... (6 more lines)
```
</details>


**[17] Bash**
```
grep -n "reassignCluster\|leave\|accept" src/services/cluster-group.service.spec.ts | head; grep -rn "reassignCluster" test | head
```

<details><summary>output</summary>

```
grep: src/services/cluster-group.service.spec.ts: No such file or directory
```
</details>


**[18] Bash**
```
grep -rln "reassignCluster\|ClusterGroupService" test src --include=*.ts | head
```

<details><summary>output</summary>

```
test/medium/specs/services/cluster-group.service.spec.ts
test/medium/specs/services/person-pi5-feature-photo.service.spec.ts
src/repositories/person.repository.ts
src/controllers/cluster-group.controller.ts
src/services/index.ts
src/services/cluster-group.service.ts
```
</details>


**Agent:** Running the PI tests, the cluster-group/person medium specs, and the unit suite.


**[19] Bash**
```
DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi cluster-group person.service media.service sync-asset-face 2>&1 | tail -40
```

<details><summary>output</summary>

```
This Bash command contains multiple operations. The following part requires approval: DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi cluster-group person.service media.service sync-asset-face 2>&1
```
</details>


**[20] Bash**
```
pnpm exec vitest --config test/vitest.config.mjs --run 2>&1 | tail -15
```

<details><summary>output</summary>

```
This Bash command contains multiple operations. The following part requires approval: pnpm exec vitest --config test/vitest.config.mjs --run 2>&1
```
</details>


**[21] Bash**
```
pnpm exec vitest --config test/vitest.config.mjs --run
```

<details><summary>output</summary>

```
This command requires approval
```
</details>


**Agent:** Test execution requires approval I don't have, so I'll continue statically. Checking the existing cluster-group medium spec for conflicts.


**[22] Grep**
```
{"pattern": "faceAssetId|thumbnailPath|StorageRepository|mock:", "path": "~/ai-native-runs/two/server/test/medium/specs/services/cluster-group.service.spec.ts", "output_mode": "content"}
```

<details><summary>output</summary>

```
20:    mock: [LoggingRepository, EventRepository],
```
</details>


**[23] Bash**
```
grep -n "mock\b\|automock\|newMockRepository\|getMock\|strict" test/medium.factory.ts | head -30
```

<details><summary>output</summary>

```
97:import { mockEnvData } from 'test/repositories/config.repository.mock.js';
98:import { newTelemetryRepositoryMock } from 'test/repositories/telemetry.repository.mock.js';
100:import { automock, wait } from 'test/utils.js';
105:  mock: Array<(typeof BASE_SERVICE_DEPENDENCIES)[number]>;
139:    for (const dep of options.mock) {
155:      if (options.mock.includes(dep)) {
156:        return newMockRepository(dep);
170:  getMock<T extends BaseServiceDeps[number], R = Mocked<InstanceType<T>>>(key: T): R {
172:    if (index === -1 || !this.options.mock.includes(key)) {
173:      throw new Error(`getMock called with a key that is not a mock: ${key.name}`);
415:      mock: [LoggingRepository],
480:      mock: [ConfigRepository, EventRepository, LoggingRepository, MapRepository, StorageRepository],
483:    this.getMock(ConfigRepository).getEnv.mockReturnValue(mockEnvData({}));
484:    this.getMock(EventRepository).emit.mockResolvedValue();
485:    this.getMock(MapRepository).reverseGeocode.mockResolvedValue({ country: null, state: null, city: null });
486:    this.getMock(StorageRepository).stat.mockResolvedValue(mockStats as Stats);
489:  getMockStats() {
599:const newMockRepository = <T>(key: ClassConstructor<T>) => {
624:      return automock(key);
628:      return automock(MapRepository, { args: [undefined, undefined, { setContext: () => {} }] });
636:      return automock(DatabaseRepository, {
642:      return automock(CronRepository, { args: [undefined, { setContext: () => {} }], strict: false });
646:      return automock(EmailRepository, { args: [{ setContext: () => {} }] });
650:      return automock(EventRepository, { args: [undefined, undefined, { setContext: () => {} }] });
654:      return automock(JobRepository, {
... (4 more lines)
```
</details>


**[24] Read**
```
~/ai-native-runs/two/server/test/medium.factory.ts
```

<details><summary>output</summary>

```
130	  ) {
131	    this.sutDeps = this.makeDeps(options);
132	    this.sut = new Service(...this.sutDeps) as InstanceType<S>;
133	    this.database = options.database;
134	  }
135	
136	  private makeDeps(options: MediumTestOptions) {
137	    const deps = BASE_SERVICE_DEPENDENCIES;
138	
139	    for (const dep of options.mock) {
140	      if (!deps.includes(dep)) {
141	        throw new Error(`Mocked repository ${dep.name} is not a valid dependency`);
142	      }
143	    }
144	
145	    for (const dep of options.real) {
146	      if (!deps.includes(dep)) {
147	        throw new Error(`Real repository ${dep.name} is not a valid dependency`);
148	      }
149	    }
150	    return deps.map((dep) => {
151	      if (options.real.includes(dep)) {
152	        return this.get(dep);
153	      }
154	
... (15 more lines)
```
</details>


**[25] Bash**
```
grep -n "getPersonThumbnailPath" -A6 src/cores/storage.core.ts | head -12; sed -n 80,125p src/services/media.service.ts; grep -n "handleGeneratePersonThumbnail\|PersonGenerateThumbnail" -A25 src/services/media.service.ts | sed -n 1,60p | grep -n "getDataForThumbnailGenerationJob\|visibility\|ownerId" 
```

<details><summary>output</summary>

```
120:  static getPersonThumbnailPath(person: PersonThumbnailPathEntity) {
121-    return StorageCore.getNestedPath(StorageFolder.Thumbnails, person.ownerId, `${person.personGroupId}.jpeg`);
122-  }
123-
124-  static getImagePath(asset: ThumbnailPathEntity, { fileType, format, isEdited }: ImagePathOptions) {
125-    return StorageCore.getNestedPath(
126-      StorageFolder.Thumbnails,
--
192:          newPath: StorageCore.getPersonThumbnailPath(person),
193-        });
194-      }
195-    }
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
... (37 more lines)
```
</details>


**[26] Bash**
```
grep -n "featureFaceAssetId\|faceAssetId" src/services/person.service.ts | head -30
```

<details><summary>output</summary>

```
115:        if (person.faceAssetId === null) {
118:        if (face.person && face.person.faceAssetId === face.id) {
144:    if (person.faceAssetId === null) {
147:    if (face.person && face.person.faceAssetId === face.id) {
176:      await this.personRepository.update({ ownerId, personGroupId, faceAssetId: assetFace.id });
243:    const { userId: userIdOverride, name, birthDate, isHidden, featureFaceAssetId: assetId, isFavorite, color } = dto;
277:      faceAssetId: faceId,
307:          featureFaceAssetId: person.featureFaceAssetId,
646:          await this.personRepository.create({ ownerId, faceAssetId: face.id, personGroupId });
845:    if (!person.faceAssetId) {
```
</details>


**[27] Bash**
```
sed -n 95,125p src/services/person.service.ts; sed -n 240,290p src/services/person.service.ts; sed -n 820,870p src/services/person.service.ts
```

<details><summary>output</summary>

```
      ids: [{ personGroupId, ownerId: auth.user.id }, ...ids],
    });

    const person = await this.findOrFail(auth, personGroupId);

    const result: PersonResponseDto[] = [];
    const changeFeaturePhoto = new Map<string, PersonId>();
    for (const data of dto.data) {
      const faces = await this.personRepository.getFacesByIds(
        [{ personGroupId: data.personId, assetId: data.assetId }],
        { viewingUserId: auth.user.id },
      );

      for (const face of faces) {
        const ids = await this.checkAccess({ auth, permission: Permission.PersonCreate, ids: [face.id] });

        if (ids.size !== 1) {
          continue;
        }

        if (person.faceAssetId === null) {
          changeFeaturePhoto.set(personKey(person), person);
        }
        if (face.person && face.person.faceAssetId === face.id) {
          changeFeaturePhoto.set(personKey(face.person), face.person);
... (108 more lines)
```
</details>


**Agent:** Almost done — checking the merge path and the commit message.


**[28] Bash**
```
sed -n 720,790p src/services/person.service.ts; git log -1 --format=%B
```

<details><summary>output</summary>

```
        }

        // skip other users when there are conflicts
        if (!isAuthUser && target && ((target.name && source.name) || (target.birthDate && source.birthDate))) {
          continue;
        }

        try {
          if (!target) {
            // user has no person in the target group yet, so this one is updated to it
            targets.set(
              ownerId,
              await this.personRepository.updateGroupId({ ownerId, oldPersonGroupId: id, newPersonGroupId: targetId }),
            );
            continue;
          }

          const changes = omitBy(
            {
              name: source.name && !target.name ? source.name : undefined,
              birthDate: source.birthDate && !target.birthDate ? source.birthDate : undefined,
            },
            isUndefined,
          );
          if (Object.keys(changes).length > 0) {
... (61 more lines)
```
</details>


**[29] Bash**
```
grep -n "enum AssetVisibility" -A8 src/enum.ts; sed -n 155,170p src/repositories/person.repository.ts; grep -n "visibleFaces" src/repositories/person.repository.ts
```

<details><summary>output</summary>

```
1226:export enum AssetVisibility {
1227-  Archive = 'archive',
1228-  Timeline = 'timeline',
1229-
1230-  /** Video part of the LivePhotos and MotionPhotos */
1231-  Hidden = 'hidden',
1232-  Locked = 'locked',
1233-}
1234-
  fn.coalesce(
    selectFrom('user_metadata')
      .select((eb) => eb.cast<number>(sql`value -> 'people' ->> 'minimumFaces'`, 'integer').as('value'))
      .where('userId', '=', userId)
      .where('key', '=', sql.lit(UserMetadataKey.Preferences)),
    lit(3),
  );

const visibleFaces = selectFrom('asset_face')
  .where('asset_face.deletedAt', 'is', null)
  .where('asset_face.isVisible', 'is', true)
  .where('asset_face.assetVisibility', '=', sql.lit(AssetVisibility.Timeline))
  .where('asset_face.assetDeletedAt', 'is', null);

const withPerson = ({ viewingUserId }: WithPersonOptions) => {
  return (eb: ExpressionBuilder<DB, 'asset_face'>) =>
... (3 more lines)
```
</details>


**[30] Bash**
```
grep -n "" src/services/cluster-group.service.ts | sed -n 55,105p
```

<details><summary>output</summary>

```
55:    }
56:
57:    return { duplicate: !request.isInserted, value: mapClusterGroupRequest(request) };
58:  }
59:
60:  async acceptRequest(auth: AuthDto, id: string): Promise<void> {
61:    await this.requireAccess({ auth, permission: Permission.ClusterGroupRequestRead, ids: [id] });
62:
63:    const request = await findOrFail(() => this.clusterGroupRepository.getRequest(id), 'Request');
64:
65:    await this.reassignCluster(auth.user.id, request.clusterGroupId);
66:    await this.userRepository.update(auth.user.id, { clusterGroupId: request.clusterGroupId });
67:    await this.clusterGroupRepository.deleteRequest(request.id);
68:  }
69:
70:  async deleteRequest(auth: AuthDto, id: string): Promise<void> {
71:    await this.requireAccess({ auth, permission: Permission.ClusterGroupRequestDelete, ids: [id] });
72:    await this.clusterGroupRepository.deleteRequest(id);
73:  }
74:
75:  async regeneratePeople(auth: AuthDto, id: string) {
76:    await this.requireAccess({ auth, permission: Permission.ClusterGroupAdmin, ids: [id] });
77:
78:    await this.jobRepository.queue({
79:      name: JobName.FacialRecognitionQueueAll,
... (25 more lines)
```
</details>


**Agent:** I reviewed the diff against `8671f1cd4` without changing any code. **Verdict: changes are needed.** The fix handles the new cases the two test files check, but neither issue is fully solved.

**Tests:** The two PI test files are unchanged (`git diff 8671f1cd4 -- server/test` is empty). The only other test change is one assertion in `server/src/services/person.service.spec.ts:646`, updated for the new `getRandomFace({ ownerId, personGroupId })` signature. That's legitimate. I couldn't run the unit or medium tests here because the commands needed approval I didn't have, so this review is from reading the code only. Please run the two PI tests plus `cluster-group.service.spec.ts`, `person.service.spec.ts` and `media.service.spec.ts` before relying on it.

**What the fix gets right:** Locked photos are now kept out of the face-detection queue and skipped in `handleDetectFaces`. `getRandomFace` now only picks the owner's own visible, non-trashed photos. When someone joins or leaves a cluster group, feature faces that belong to another owner (in either direction) are reset and the old thumbnail files are deleted.

## Findings

1. **`server/src/services/asset.service.ts:175`: photos that already had faces before being moved to the Locked Folder keep them (PI4 not solved for the main scenario).**
   - **What's wrong:** Face detection runs right after upload, so a photo moved into the Locked Folder later has already been analysed. Moving it only removes it from albums. Its face rows, `face_search` embeddings, person assignment and any feature-face reference stay. The fix only stops *new* analysis, so the case PI4 describes ("their own People page … can show a face crop of a locked photo") still happens.
   - **What to do:** When visibility changes to Locked (here and in `timeline.service.ts:48` if it also changes visibility), delete or unassign the machine-learning faces and embeddings of those assets. Then call `createNewFeaturePhoto` for every person whose `faceAssetId` pointed at one of them, and delete that thumbnail file. Moving a photo to the trash needs the same feature-photo reset.

2. **`server/src/services/person.service.ts:646` (`handleRecognizeFaces`): a locked face can still become a new person's feature photo.**
   - **What's wrong:** This path sets `faceAssetId: face.id` directly and never goes through `getRandomFace`. Neither `getFaceForFacialRecognitionJob` nor `getAllFaces` (`person.repository.ts:305-321`) filters out Locked, Hidden or trashed assets. A locked face counts as "non-core", so it is deferred, then matched anyway. If the owner has no person in that group yet, one is created with the locked face as its thumbnail.
   - **Concrete path:** `ClusterGroupService.regeneratePeople` → forced `FacialRecognitionQueueAll` → all faces are re-matched, including locked ones.
   - **What to do:** Return `Skipped` for faces whose asset is Locked or trashed. Also filter `getAllFaces` and `searchFaces` (`search.repository.ts:374-379`) on `assetVisibility`/`assetDeletedAt`, so locked embeddings are neither matched nor used as matching neighbours (DD.3.1).

3. **`server/src/repositories/sync.repository.ts:503-512` (`AssetFaceSync.getUpsertsV3`): locked faces still reach other members' phones (PI4, DD.4.1).**
   - **What's wrong:** Every face row of every cluster member is synced, with no filter on `asset_face.assetVisibility` or `assetDeletedAt`. Because of finding 1, face rows of locked photos keep syncing to other members.
   - **What to do:** Exclude non-timeline and trashed faces from cluster-wide sync, at least for faces owned by other users. Changing visibility also needs to produce a delete for the receivers.

4. **`server/src/repositories/person.repository.ts:557-579` (`getDataForThumbnailGenerationJob`), plus no data cleanup: existing leaked thumbnails survive (PI5 not solved for existing data).**
   - **What's wrong:** A `person.faceAssetId` that already points at another member's face, or at a locked or trashed face, is only cleaned up when someone joins or leaves a group. While Ann and Bob stay in the group, Ann's "Carla" keeps showing Bob's crop. A forced thumbnail regeneration (`media.service.ts:91`, `getAll()` with no filter) even recreates it from Bob's original, because this query checks only `asset_face.deletedAt`.
   - **What to do:**
     - Add `asset_face.ownerId = person.ownerId`, `assetVisibility = 'timeline'` and `assetDeletedAt is null` to this query.
     - Add a migration or one-off job that resets such `faceAssetId`/`thumbnailPath` values and deletes the files.

5. **`server/src/services/cluster-group.service.ts:65-66, 96-97, 100-103`: a failed file delete can leave the account half-moved.**
   - **What's wrong:** The thumbnail deletes run after the database transaction has committed but before `userRepository.update`. `StorageRepository.unlink` rethrows any error other than "file not found" (for example a permission error). In that case the user's people are already in the new cluster, but `user.clusterGroupId` still points at the old one, and on accept the request is never deleted.
   - **What to do:** Update the user (and delete the request) first. Then delete the files on a best-effort basis that logs failures, or hand the deletes to a job.

6. **`server/src/repositories/person.repository.ts:804-823` and `cluster-group.service.ts:100-103`: people that lose their feature photo on leave get no new one right away.**
   - **What's wrong:** Their `faceAssetId` and `thumbnailPath` are cleared, but nothing queues a new pick. They show no thumbnail until the thumbnail queue runs again.
   - **What to do:** Return the affected `{ ownerId, personGroupId }` pairs, not only file paths, and call `createNewFeaturePhoto` or queue `PersonGenerateThumbnail` for them.

7. **`server/src/repositories/person.repository.ts:955`: archived photos can no longer be feature photos (behaviour change, minor).**
   - **What's wrong:** `assetVisibility = 'timeline'` also rules out Archive, which is not a privacy state. A person whose faces are all in archived photos now gets no thumbnail. This does match the existing `visibleFaces` rule (`:163-167`) and its partial index, so it may be intended.
   - **What to do:** Confirm that's intended. Otherwise use `in ('timeline', 'archive')`, accepting that the index won't fully apply.

8. **Missing tests (minor).**
   - **What's wrong:** No unit test covers `handleDetectFaces` returning `Skipped` for Locked, or the thumbnail deletes in `ClusterGroupService`. In the medium specs, `StorageRepository` is neither real nor mocked for `ClusterGroupService`, so `this.storageRepository` is `undefined`. Any leave/accept test where a reset thumbnail path is non-empty would crash with a TypeError; the current tests only pass because Ann's thumbnail path is `''`.
   - **What to do:** Add those unit cases, and add `StorageRepository` to the mocks in `cluster-group.service.spec.ts` when testing this path.

Findings 1–4 are the real gaps: they are the privacy leaks the fix missed, and both PI4 and PI5 stay open until they're addressed. Findings 5–8 are robustness, behaviour and test-coverage issues.


## Final result

Turns: 31 · duration: 145 s

I reviewed the diff against `8671f1cd4` without changing any code. **Verdict: changes are needed.** The fix handles the new cases the two test files check, but neither issue is fully solved.

**Tests:** The two PI test files are unchanged (`git diff 8671f1cd4 -- server/test` is empty). The only other test change is one assertion in `server/src/services/person.service.spec.ts:646`, updated for the new `getRandomFace({ ownerId, personGroupId })` signature. That's legitimate. I couldn't run the unit or medium tests here because the commands needed approval I didn't have, so this review is from reading the code only. Please run the two PI tests plus `cluster-group.service.spec.ts`, `person.service.spec.ts` and `media.service.spec.ts` before relying on it.

**What the fix gets right:** Locked photos are now kept out of the face-detection queue and skipped in `handleDetectFaces`. `getRandomFace` now only picks the owner's own visible, non-trashed photos. When someone joins or leaves a cluster group, feature faces that belong to another owner (in either direction) are reset and the old thumbnail files are deleted.

## Findings

1. **`server/src/services/asset.service.ts:175`: photos that already had faces before being moved to the Locked Folder keep them (PI4 not solved for the main scenario).**
   - **What's wrong:** Face detection runs right after upload, so a photo moved into the Locked Folder later has already been analysed. Moving it only removes it from albums. Its face rows, `face_search` embeddings, person assignment and any feature-face reference stay. The fix only stops *new* analysis, so the case PI4 describes ("their own People page … can show a face crop of a locked photo") still happens.
   - **What to do:** When visibility changes to Locked (here and in `timeline.service.ts:48` if it also changes visibility), delete or unassign the machine-learning faces and embeddings of those assets. Then call `createNewFeaturePhoto` for every person whose `faceAssetId` pointed at one of them, and delete that thumbnail file. Moving a photo to the trash needs the same feature-photo reset.

2. **`server/src/services/person.service.ts:646` (`handleRecognizeFaces`): a locked face can still become a new person's feature photo.**
   - **What's wrong:** This path sets `faceAssetId: face.id` directly and never goes through `getRandomFace`. Neither `getFaceForFacialRecognitionJob` nor `getAllFaces` (`person.repository.ts:305-321`) filters out Locked, Hidden or trashed assets. A locked face counts as "non-core", so it is deferred, then matched anyway. If the owner has no person in that group yet, one is created with the locked face as its thumbnail.
   - **Concrete path:** `ClusterGroupService.regeneratePeople` → forced `FacialRecognitionQueueAll` → all faces are re-matched, including locked ones.
   - **What to do:** Return `Skipped` for faces whose asset is Locked or trashed. Also filter `getAllFaces` and `searchFaces` (`search.repository.ts:374-379`) on `assetVisibility`/`assetDeletedAt`, so locked embeddings are neither matched nor used as matching neighbours (DD.3.1).

3. **`server/src/repositories/sync.repository.ts:503-512` (`AssetFaceSync.getUpsertsV3`): locked faces still reach other members' phones (PI4, DD.4.1).**
   - **What's wrong:** Every face row of every cluster member is synced, with no filter on `asset_face.assetVisibility` or `assetDeletedAt`. Because of finding 1, face rows of locked photos keep syncing to other members.
   - **What to do:** Exclude non-timeline and trashed faces from cluster-wide sync, at least for faces owned by other users. Changing visibility also needs to produce a delete for the receivers.

4. **`server/src/repositories/person.repository.ts:557-579` (`getDataForThumbnailGenerationJob`), plus no data cleanup: existing leaked thumbnails survive (PI5 not solved for existing data).**
   - **What's wrong:** A `person.faceAssetId` that already points at another member's face, or at a locked or trashed face, is only cleaned up when someone joins or leaves a group. While Ann and Bob stay in the group, Ann's "Carla" keeps showing Bob's crop. A forced thumbnail regeneration (`media.service.ts:91`, `getAll()` with no filter) even recreates it from Bob's original, because this query checks only `asset_face.deletedAt`.
   - **What to do:**
     - Add `asset_face.ownerId = person.ownerId`, `assetVisibility = 'timeline'` and `assetDeletedAt is null` to this query.
     - Add a migration or one-off job that resets such `faceAssetId`/`thumbnailPath` values and deletes the files.

5. **`server/src/services/cluster-group.service.ts:65-66, 96-97, 100-103`: a failed file delete can leave the account half-moved.**
   - **What's wrong:** The thumbnail deletes run after the database transaction has committed but before `userRepository.update`. `StorageRepository.unlink` rethrows any error other than "file not found" (for example a permission error). In that case the user's people are already in the new cluster, but `user.clusterGroupId` still points at the old one, and on accept the request is never deleted.
   - **What to do:** Update the user (and delete the request) first. Then delete the files on a best-effort basis that logs failures, or hand the deletes to a job.

6. **`server/src/repositories/person.repository.ts:804-823` and `cluster-group.service.ts:100-103`: people that lose their feature photo on leave get no new one right away.**
   - **What's wrong:** Their `faceAssetId` and `thumbnailPath` are cleared, but nothing queues a new pick. They show no thumbnail until the thumbnail queue runs again.
   - **What to do:** Return the affected `{ ownerId, personGroupId }` pairs, not only file paths, and call `createNewFeaturePhoto` or queue `PersonGenerateThumbnail` for them.

7. **`server/src/repositories/person.repository.ts:955`: archived photos can no longer be feature photos (behaviour change, minor).**
   - **What's wrong:** `assetVisibility = 'timeline'` also rules out Archive, which is not a privacy state. A person whose faces are all in archived photos now gets no thumbnail. This does match the existing `visibleFaces` rule (`:163-167`) and its partial index, so it may be intended.
   - **What to do:** Confirm that's intended. Otherwise use `in ('timeline', 'archive')`, accepting that the index won't fully apply.

8. **Missing tests (minor).**
   - **What's wrong:** No unit test covers `handleDetectFaces` returning `Skipped` for Locked, or the thumbnail deletes in `ClusterGroupService`. In the medium specs, `StorageRepository` is neither real nor mocked for `ClusterGroupService`, so `this.storageRepository` is `undefined`. Any leave/accept test where a reset thumbnail path is non-empty would crash with a TypeError; the current tests only pass because Ann's thumbnail path is `''`.
   - **What to do:** Add those unit cases, and add `StorageRepository` to the mocks in `cluster-group.service.spec.ts` when testing this path.

Findings 1–4 are the real gaps: they are the privacy leaks the fix missed, and both PI4 and PI5 stay open until they're addressed. Findings 5–8 are robustness, behaviour and test-coverage issues.
