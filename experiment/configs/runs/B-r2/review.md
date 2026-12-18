The fix makes the two target test files pass in principle, but it does not fully solve PI4 or PI5. It only stops *new* face detection and *new* random feature-photo picks. Face data and thumbnails that already exist, or that are created later through other paths, still leak.

I could not run the tests myself: running vitest needed your approval and was not granted. So everything below comes from reading the code.

**Tests.** The two PI test files are unchanged. The only test edit is in `server/src/services/person.service.spec.ts:646`, where one assertion was updated for the new `getRandomFace({ ownerId, personGroupId })` signature. That edit is legitimate, not a weakened test. No new comments were added and the generated SQL looks consistent with the code.

**What the fix does correctly**
- It skips Locked photos in `handleDetectFaces` and in `streamForDetectFacesJob`, for both normal and full (force) re-runs.
- `getRandomFace` now only picks faces from the person owner's own Timeline/Archive photos that are not in the trash. Both callers (`person.service.ts:170` and `media.service.ts:96`) pass `ownerId`.
- `reassignCluster` clears feature photos whose face moved to another group, and the service deletes the old thumbnail files.

## Findings

1. **`server/src/services/asset.service.ts:175`: faces of photos moved into the Locked Folder are never removed (PI4, important).**
   - **Problem:** The fix only stops new detection. A photo that was already analysed and then moved to Locked keeps its face rows, embeddings and person assignment. Those faces are:
     - still synced to the other members' phones (`sync.repository.ts:503` `getUpsertsV3` has no visibility filter),
     - still matched in `searchFaces` (`search.repository.ts:356`),
     - still clustered by `handleRecognizeFaces` / `getAllFaces` (`person.service.ts:~585`, `person.repository.ts:307`),
     - still usable as feature photos.

     The only thing that clears them is a full forced re-detection. That covers all existing data and every photo locked after detection, which is exactly the "intimate photo moved to Locked" scenario in PI4.
   - **Fix:**
     - When visibility is set to Locked, soft-delete or hide the ML and Exif faces and their `face_search` rows, and reset `facesRecognizedAt` so the photo is detected again if it is unlocked.
     - Pick new feature photos for the people affected.
     - Add a migration or job to clean up photos that are already locked.
     - As defence in depth, exclude Locked assets in `getUpsertsV3`, `searchFaces` and `handleRecognizeFaces`.

2. **`server/src/repositories/person.repository.ts:559` (`getDataForThumbnailGenerationJob`): feature photos that already leaked are never checked again (PI5, important).**
   - **Problem:** Only the random pick was fixed. A person whose `faceAssetId` already points at another member's face, or at a locked or trashed photo, keeps it. A forced thumbnail regeneration (`media.service.ts:91-105` skips `getRandomFace` when `faceAssetId` is set) even recreates the leaked crop.
   - **Problem, second case:** If Ann's own feature photo is later moved to Locked or trashed, the crop stays on her People page, which is not PIN-protected.
   - **Fix:** Add the same rules as `getRandomFace` to this query: `asset.ownerId = person.ownerId`, visibility in Timeline/Archive, and `asset.deletedAt is null`. When nothing matches, pick a new face. Also add a one-off migration that resets `faceAssetId`/`thumbnailPath` where the face breaks those rules, and re-check feature photos when a photo is locked or trashed.

3. **`server/src/services/metadata.service.ts:912-1011` (`applyTaggedFaces`): faces from photo metadata bypass the PI4 fix (important).**
   - **Problem:** Face regions stored in a photo's XMP metadata are imported whatever the photo's visibility. For a Locked photo this creates face rows and new people, sets `faceAssetId` to the locked face (`updateAll(missingWithFaceAsset)`), and queues `PersonGenerateThumbnail`. So a locked photo can still become a person thumbnail and be synced to the group.
   - **Fix:** Skip `applyTaggedFaces` (or at least the person/`faceAssetId` creation) when the asset is Locked. This needs `visibility` added to the metadata-extraction query.

4. **`server/src/repositories/person.repository.ts:801-815`: the cleanup on leave misses some of the leaver's faces (PI5).**
   - **Problem:** Faces are only remapped, and stale feature photos only found, for groups where the leaver still has a person row (`mapping`). Suppose Bob deleted his "Carla" person earlier: `deleteAll` removes only his person row, and his faces keep the `personGroupId`. When Bob leaves, his faces stay in Ann's group. Ann's `faceAssetId` still points at Bob's face, and her thumbnail file is never deleted. That is the "outlives Bob's membership" case.
   - **Fix:** Base the stale check on ownership: reset every person in the remaining cluster whose feature face belongs to an asset owned by the leaver, and the reverse for the leaver's people. Also remap the leaver's faces in all groups, not only the mapped ones.

5. **`server/src/services/cluster-group.service.ts:71,106,109`: after the reset, no new feature photo is chosen (nit, behaviour).**
   - **Problem:** `reassignCluster` returns `ownerId`/`personGroupId`, but only `thumbnailPath` is used. The affected people show an empty avatar until the nightly missing-thumbnails task runs, and indefinitely if that task is turned off.
   - **Fix:** Pick a new feature photo for the returned people (the same logic as `PersonService.createNewFeaturePhoto`) or queue the jobs.

6. **`server/src/repositories/person.repository.ts:1020` (`getForFeatureFaceUpdate`) and `person.service.ts:266`: a user can choose a locked or trashed face as feature photo (nit).**
   - **Problem:** In a PIN-unlocked session the owner can set a face from their own Locked or trashed photo as the feature photo. The crop then appears on the People page, which needs no PIN.
   - **Fix:** Filter out Locked visibility and `deletedAt is not null` here as well.

7. **`server/src/repositories/asset-job.repository.ts:180`: locked photos are still sent to other ML analysis (nit, outside PI4).**
   - **Problem:** The Locked filter was added only to `streamForDetectFacesJob`. `assetsWithPreviews` still includes Locked for CLIP encoding (`streamForEncodeClip`), so locked photos are still analysed for smart search (DD.3.1).
   - **Fix:** Consider excluding Locked there too, as a separate focused change.

8. **Test coverage for the new leave/join cleanup (nit).**
   - **Problem:** No test checks that thumbnail files are deleted or that the join path (`acceptRequest`) behaves the same way. In `test/medium/specs/services/cluster-group.service.spec.ts` (and the PI5 leave test), `StorageRepository` is neither real nor mocked, so `this.storageRepository` is `undefined`. Any stale person with a non-empty `thumbnailPath` would make `removeThumbnails` throw. It is not triggered now only because the fixture people have no `faceAssetId` or thumbnail.
   - **Fix:** Add tests in a separate spec (the two PI files must stay untouched) that set a `thumbnailPath` and a cross-member `faceAssetId`, mock `StorageRepository`, and assert `unlink` is called. Cover both leave and accept.
