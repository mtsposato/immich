## Review of commit a5f631255 against 8671f1cd4

**Verdict: changes are needed.** The commit covers the two code paths the task names, and it probably makes the PI4/PI5 tests pass. But it only blocks *new* leaks. Faces and thumbnails that are already there, or that appear when a photo is moved into the Locked Folder later, are still exposed.

**Tests:** the two PI test files were not changed. The only test change is `server/src/services/person.service.spec.ts:646`. It updates the expected `getRandomFace` call to the new `{ ownerId, personGroupId }` argument. That is a fair change that follows the new signature; it does not weaken the test. I could not run any tests myself because the commands needed approval and were not run, so whether they pass is not confirmed.

### Findings

1. **PI4 is still open for photos locked after their faces were detected** (`server/src/services/asset.service.ts:175-177`). This is the usual way photos end up locked: upload, faces detected, then moved to the Locked Folder. When visibility changes to Locked, only albums are cleaned up. The photo's `asset_face` rows, embeddings, person assignments and any `person.faceAssetId` pointing at them all stay. So the People page can still show a crop of a locked photo, and the face rows keep syncing to the cluster group. That is exactly the DD.3.1 / DD.4.1 case in the task. **Fix:** when assets become Locked, delete (or hide) their faces and embeddings. For every person whose `faceAssetId` points at one of those faces, pick a new feature photo with `createNewFeaturePhoto` and regenerate or delete the thumbnail file.

2. **Facial recognition still uses faces from locked and trashed photos**:
   - `server/src/repositories/person.repository.ts:305-321` (`getAllFaces`) only filters `deletedAt`/`isVisible`.
   - `server/src/repositories/search.repository.ts:366-379` (`searchFaces`) filters `asset.deletedAt` but not visibility.
   - `server/src/services/person.service.ts:571-655` (`handleRecognizeFaces`) never checks for `AssetVisibility.Locked`. Locked faces are only "deferred", then assigned anyway.

   **Scenario:** an admin runs `regeneratePeople` (force), or the nightly clustering runs. Locked faces get matched and joined to people. At line ~645, `personRepository.create({ ownerId, faceAssetId: face.id, ... })` makes a **locked face the new person's thumbnail**. That bypasses the `getRandomFace` fix completely. **Fix:** skip locked (and trashed) faces in `handleRecognizeFaces`. Exclude them in `getAllFaces` and as candidates in `searchFaces` (`asset_face.assetVisibility != 'locked'`).

3. **Face sync still sends locked faces to other cluster members** (`server/src/repositories/sync.repository.ts:503-512`, `getUpsertsV3`). There is no visibility filter, so face rows of Bob's locked photos still reach Ann's phone. The task names this explicitly under PI4 (DD.4.1). **Fix:** filter out locked assets of other owners (`asset.visibility != Locked or asset.ownerId = userId`). Also send deletes when an asset becomes Locked, otherwise clients keep the rows they already have.

4. **Leaky feature photos that already exist are never cleaned up** (`server/src/repositories/person.repository.ts:930-941`, `server/src/services/media.service.ts:90-104`). The `getRandomFace` filter only affects future picks. Any `person.faceAssetId` already pointing at another member's, locked or trashed face stays as it is. A forced "generate thumbnails" run (`getAll()` with force) even **re-renders** the leaky crop, because `getDataForThumbnailGenerationJob` (`person.repository.ts:557-579`) only checks `asset_face.deletedAt`. `reassignCluster` only cleans this up when someone leaves or joins a group. **Fix:**
   - Add a migration or one-off job that resets `faceAssetId`/`thumbnailPath` where the face's owner ≠ the person's owner, or the face is locked or trashed, then picks new ones.
   - Add the same owner/visibility/trash conditions to `getDataForThumbnailGenerationJob`, or fall back to `getRandomFace` when they fail.

5. **When a member leaves, the cleared thumbnails are not regenerated and the old crop file stays on disk** (`server/src/repositories/person.repository.ts:710-717`). `reassignCluster` sets `faceAssetId = null, thumbnailPath = ''` but queues no new pick. Ann's "Carla" has no thumbnail until the nightly `missingThumbnails` task runs, and never gets one if that task is disabled (`queue.service.ts:292`). The old JPEG with Bob's crop also stays at `StorageCore.getPersonThumbnailPath(...)` (DD.3.2: the copy outlives Bob's membership). **Fix:**
   - Have `reassignCluster` return the affected `{ownerId, personGroupId}`.
   - Call `createNewFeaturePhoto` for them in `ClusterGroupService.leave`/`acceptRequest` (`cluster-group.service.ts:65, 95`).
   - Delete the old thumbnail files.

6. **Trashed photos are still face-analysed, and trashed faces can still become thumbnails through recognition.** Trash is listed in PI5. `getRandomFace` now checks `assetDeletedAt`, but `handleRecognizeFaces` (finding 2) and `getDataForThumbnailGenerationJob` don't. **Fix:** same as findings 2 and 4.

7. **Small behaviour change: archived photos can no longer be feature photos** (`server/src/repositories/person.repository.ts:939`). `assetVisibility = 'timeline'` also excludes the owner's own Archive photos. Archive is not a privacy boundary. A person whose own faces are all in archived photos now gets no thumbnail, where before they had one. If that is intended, say so in the commit message. Otherwise use `assetVisibility in ('timeline','archive')`. Note that the partial index only covers `'timeline'`.

8. **Fallback when no eligible face exists** (`server/src/services/person.service.ts:170-174`). If `getRandomFace` returns nothing, `createNewFeaturePhoto` leaves the old `faceAssetId`. In `reassignFaceToPerson` (line 147), that old face has just been moved to another person, or may be one of the faces the new rule forbids. The thumbnail is kept. **Fix:** in that case, clear `faceAssetId`/`thumbnailPath` and delete the file instead of `continue`.

### Fine as is
- Putting the Locked filter in `streamForDetectFacesJob` instead of `assetsWithPreviews` is a good choice. `assetsWithPreviews` also feeds CLIP encoding (`streamForEncodeClip`), and smart search inside the Locked Folder depends on that.
- The `handleDetectFaces` guard and the owner filter in `getRandomFace` are correct, and the second one matches the existing partial index.
- The regenerated `.sql` files match the code changes. Per AGENTS.md they must come from codegen; this should be confirmed with `mise //server:sql` (or the matching mise task), which I could not run.
