I reviewed the diff against `8671f1cd4`. I could not run the medium or unit tests because the permission prompt for running them was not approved, so everything below comes from reading the code. The fix only partly solves PI4 and PI5.

**What the fix gets right**
- New detection is closed off. `streamForDetectFacesJob` now leaves out Locked assets (`asset-job.repository.ts:448`) and `handleDetectFaces` skips them (`person.service.ts:397`).
- `getRandomFace` now only picks the person owner's own faces that are visible, not trashed, and on timeline or archive photos (`person.repository.ts:931-941`). It is called with the owner from both `person.service.ts:170` and `media.service.ts:96`.
- `reassignCluster` clears `faceAssetId` and `thumbnailPath` on persons whose feature face belongs to another owner, in both directions (`person.repository.ts:710-717`). The nightly "missing thumbnails" queue then picks a new face, because it selects persons with `thumbnailPath: ''`.
- The two protected test files were not changed. The only test edit is a signature update in `person.service.spec.ts:646`, which is legitimate.

**Findings**

1. **PI4 is only fixed for photos that were never analysed** (`server/src/services/person.service.ts:397`, `server/src/repositories/asset-job.repository.ts:448`). Usually a photo is uploaded, face-detected, and only later moved into the Locked Folder. Its existing face rows, embeddings and person links stay as they are. If a person's `faceAssetId` already points at that face, the People page keeps showing the crop, because nothing resets it. `AssetService.updateAll` (`asset.service.ts:175`) only removes the photo from albums.
   - **What to do:** when an asset becomes Locked (or is trashed), find persons whose `faceAssetId` is a face of that asset, clear them, choose a new feature photo and delete the old thumbnail. Optionally soft-delete or detach those faces from their people. Also add a one-time cleanup for data that already exists.

2. **Faces of locked photos still sync to other cluster members** (`server/src/repositories/sync.repository.ts:502-512`, `getUpsertsV3`). It sends every `asset_face` row from owners in the cluster group, with no filter on `asset.visibility` or `asset_face.assetVisibility`. The task names this channel explicitly ("face rows of those photos also reach other members' phones", DD.4.1). For locked photos that already have faces, the fix does nothing here.
   - **What to do:** filter out `Locked` (and probably trashed) faces for every user other than the owner. When an asset becomes Locked, other members' devices also need a delete record.

3. **Existing locked faces are still used for matching** (`server/src/services/person.service.ts:574-602`, and `searchFaces` in `server/src/repositories/search.repository.ts`). `handleRecognizeFaces` never checks `face.asset.visibility`, even though the query returns it. `searchFaces` filters only `deletedAt`, not visibility. So already-detected faces of locked photos still get clustered, and still act as match candidates that can pull other members' faces into a person group (DD.3.1).
   - **What to do:** skip Locked in `handleRecognizeFaces`, and exclude `asset.visibility = Locked` in `searchFaces`.

4. **The person thumbnail job never checks the face it crops from** (`server/src/repositories/person.repository.ts:556-575`, `getDataForThumbnailGenerationJob`). It crops whatever `person.faceAssetId` points to, without checking the owner, visibility or trash state. That `faceAssetId` can still point at another member's face or a locked or trashed face: from data created before this fix, from findings 1 and 2, or via `metadata.service.ts:975`. So `getRandomFace` alone does not guarantee the PI5 rule.
   - **What to do:** add `asset_face.ownerId = person.ownerId`, `asset.visibility in (timeline, archive)` and `asset.deletedAt is null` to this query. Fail or skip the job when no row qualifies.

5. **PI5 leaks that already exist are not cleaned up.** The new clearing step in `reassignCluster` (`person.repository.ts:710-717`) only runs when someone joins or leaves a group. Persons on existing installs whose `faceAssetId` already points at another member's private face keep that thumbnail while everyone stays in the group. The `force` thumbnail run does not fix this either, because it only re-picks a face when `faceAssetId` is null.
   - **What to do:** add a migration or startup job that clears `faceAssetId` and `thumbnailPath` where `asset_face.ownerId != person.ownerId`, or where the face is on a locked or trashed asset, and deletes those thumbnail files.

6. **Leaving the group clears the database but not the file** (`server/src/repositories/person.repository.ts:710-717`). `thumbnailPath` is set to `''`, but the JPEG cut from Bob's private photo stays on disk at `thumbnails/<AnnId>/<personGroupId>.jpeg` (`storage.core.ts:120`). It is overwritten only if a new thumbnail is generated later. If Ann has no qualifying face of her own, `getRandomFace` returns nothing and the crop of Bob's photo stays in Ann's storage for good. That is the DD.3.2 "outlives membership" problem, still there on disk.
   - **What to do:** return the old `thumbnailPath` values (`RETURNING`) and queue `JobName.FileDelete` for them in `ClusterGroupService.leave`/`join`. Also queue `PersonGenerateThumbnail`/`createNewFeaturePhoto` for the affected persons right away instead of waiting for the nightly job.

7. **Minor: the Locked filter is in a different place than the task points to** (`server/src/repositories/asset-job.repository.ts:448`). The filter was added to `streamForDetectFacesJob`, not to `assetsWithPreviews` (line 183), which the task names. Since this only affects which stream gets the filter, it is fine. Just confirm on purpose that the other user of `assetsWithPreviews` (line 214) should keep processing Locked assets.

8. **Couldn't verify the generated SQL or the tests.** The generated `server/src/queries/*.sql` files changed. Confirm they came from the SQL generator and were not edited by hand (AGENTS.md rule). Also run `person-pi`, the full medium suite and the unit suite to confirm: I could not run them here.

**Overall:** the two named code paths are fixed, but faces of photos that were analysed before being locked still show up on the People page, still sync to other members (finding 2) and are still used for matching. The thumbnail job doesn't check the owner (finding 4), and leaving the group leaves a crop of another member's photo on disk (finding 6). So PI4 (DD.3.1, DD.4.1) and PI5 (DD.3.2) are only partly fixed.

VERDICT: CHANGES NEEDED
