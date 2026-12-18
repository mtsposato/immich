The fix covers the narrow cases in PI4 and PI5, but it leaves several privacy leaks open and needs changes. I reviewed the diff against `8671f1cd4`. I did not run any tests, so I haven't confirmed that the two PI medium specs pass.

**What it gets right**
- New face detection skips Locked assets (`person.service.ts:397`, `asset-job.repository.ts:448`).
- `getRandomFace` now takes `{ ownerId, personGroupId }` and only picks faces from the owner's own, non-trashed Timeline or Archive assets.
- `leave()` now resets other members' feature faces that came from the leaving member's photos.
- The two protected PI test files are untouched. The only test edit is the `getRandomFace` call signature in `person.service.spec.ts`.

**Findings, most important first**
1. **Recognition still matches Locked faces** (`person.service.ts`, around line 506). `handleRecognizeFaces`, `getAllFaces` and `searchFaces` have no Locked check. Faces and embeddings that already exist, from before the fix or from an asset moved to Locked later, still get matched and assigned to people. A non-core Locked face is deferred and then assigned anyway. Skip Locked in recognition and filter it in `getAllFaces` or `searchFaces`.
2. **Moving an asset to Locked cleans nothing up** (`asset.service.ts:175`, and the single-asset path near line 59). Only albums are cleaned. The face rows, embeddings, person assignments and feature thumbnails that use that asset all stay. There is also no cleanup for data that already exists. Delete or unassign those faces on lock, reset affected feature faces and thumbnails, and add a one-off repair.
3. **Face rows of Locked photos still sync to other members** (`sync.repository.ts:494`). `getUpsertsV3` and `getDeletesV3` have no visibility filter. This is the "reaches other members' phones" part of PI4, and it is untouched.
4. **`resetFeatureFacesFromOtherOwner` is incomplete** (`person.repository.ts:944`).
   - The old thumbnail file with Bob's crop stays on disk.
   - No `PersonGenerateThumbnail` job is queued for the new face.
   - While `thumbnailPath` is `''`, `getForThumbnail` falls back to `sharedThumbnailPath`, which can still be a crop of a Locked photo.
   - The method should return the affected rows so `leave()` can delete the old files and queue thumbnail jobs.
5. **The cleanup only runs in `leave()`, and not atomically** (`cluster-group.service.ts:98`). It runs outside the transaction in `reassignCluster`. It does not cover Bob locking, trashing or deleting a photo while still in the group. It also does nothing for bad feature faces that already exist. Put it in the same transaction and also trigger it on lock, trash and delete.
6. **Manual feature-face selection is unchecked** (`person.repository.ts:1030`). `getForFeatureFaceUpdate` does not apply the owner, trash and visibility rules that `getRandomFace` now applies.
7. **No new tests.** There are none for the Locked skip in `handleDetectFaces`, the `streamForDetectFacesJob` filter, or `leave()` calling the reset.
8. **Unrelated blank-line removal** in `person.service.ts:446`. Revert that hunk.
9. **The Locked filter is at the call site, not in `assetsWithPreviews`.** That is fine for detection, but confirm the other callers (smart search, duplicates) should keep Locked assets.
