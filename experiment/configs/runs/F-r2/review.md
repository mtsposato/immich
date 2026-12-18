**Verdict: changes are needed.** The fix makes the PI4 and PI5 tests pass in theory and handles new photos correctly. But it only filters data going forward. Photos that were already analysed, feature photos that already leak, and the leaving member's own people are not cleaned up, and the SQL snapshots are stale.

I could not run the tests. Both the medium and unit test commands needed approval that wasn't given, so everything below comes from reading the diff (`git diff 8671f1cd4`, one commit `4825edb69`).

**What is fine**
- The two protected test files `person-pi4-locked-folder.service.spec.ts` and `person-pi5-feature-photo.service.spec.ts` are unchanged.
- The only test change is in `src/services/person.service.spec.ts`. One expectation was updated for the new `getRandomFace({ ownerId, personGroupId })` signature, and an `it.each` was added for Hidden and Locked. Both are legitimate.
- `handleDetectFaces` now skips Locked photos (`person.service.ts:397`) and `streamForDetectFacesJob` excludes them (`asset-job.repository.ts:448`). Filtering there instead of in `assetsWithPreviews` is correct, because that shared helper also feeds smart search.
- `getRandomFace` now filters by owner, trash, and Hidden/Locked (`person.repository.ts:955-965`), and both callers pass the `ownerId`.
- `leave` resets other members' feature photos that point to the leaver's faces.
- No code comments were added, and the existing leave tests in `cluster-group.service.spec.ts` should not be affected.

**Findings**

1. **`server/src/queries/person.repository.sql:1371` and `server/src/queries/asset.job.repository.sql:950`: the SQL snapshots are stale.** `getRandomFace` and `streamForDetectFacesJob` changed, and the new `replaceFeatureFacesOfOtherOwners` has `@GenerateSql` but no snapshot. CI ("SQL Schema Checks") will fail. Fix: run `mise //server:build` then `mise //:sql`. Don't edit these files by hand.

2. **`server/src/services/asset.service.ts:172-177`: PI4 is not fixed for the usual case, a photo moved into the Locked Folder after it was analysed.** Face detection runs right after upload, so most locked photos already have `asset_face` rows, embeddings, person links and thumbnails. Moving a photo to Locked only removes it from albums. Its faces keep doing everything PI4 describes (points 3–5). Fix: when visibility becomes Locked:
   - remove or soft-delete that asset's faces and `face_search` embeddings;
   - pick a new feature photo for every person, of any owner, whose `faceAssetId` is on those assets;
   - clear `facesRecognizedAt` so the photo is analysed again if it is unlocked.

   Add a medium test for "analysed, then locked".

3. **`server/src/repositories/search.repository.ts:374-378` and `server/src/services/person.service.ts:641-651`: existing locked faces are still matched and can become thumbnails.** `searchFaces` has no visibility filter, so locked faces still anchor clustering for the whole cluster group. `getAllFaces` (`person.repository.ts:305`) still queues them for recognition. A deferred locked face can join a group, and if the owner has no person there yet, `create({ faceAssetId: face.id })` makes the locked crop the person's thumbnail. Fix: exclude Locked assets in `searchFaces`/`getAllFaces`, or skip Locked in `handleRecognizeFaces`. This becomes much less important once point 2 deletes the faces.

4. **`server/src/repositories/sync.repository.ts:503-513` (`getUpsertsV3`): faces of locked photos still sync to other members' phones.** Face rows go to every cluster-group member regardless of the asset's visibility. That is the DD.4.1 "other members" leak named in PI4, and it is untouched. Fix: either delete the faces as in point 2, which also creates audit rows so phones drop them, or exclude non-shareable visibilities from the V3 upsert and emit deletes when an asset becomes Locked.

5. **`server/src/repositories/person.repository.ts:557-579` (`getDataForThumbnailGenerationJob`): there is no owner, visibility or trash check, and existing bad data is never repaired.** People whose `faceAssetId` already points to another member's face, a locked face or a trashed face keep it while the group exists. Only `leave` fixes the cross-owner case. A forced "generate thumbnails" run (`media.service.ts:91`) even rebuilds the crop from that face. Fix: add a migration or cleanup step that clears or re-picks invalid `faceAssetId`s, and give this query the same owner/visibility/trash filter.

6. **`server/src/services/cluster-group.service.ts:97` and `person.repository.ts:926-951`: the reverse leak on leave is missed.** `replaceFeatureFacesOfOtherOwners` only fixes *other* members' people that point to the leaver's faces. The leaver's own people that point to Ann's faces keep them after `reassignCluster` (only `personGroupId` is remapped, not `faceAssetId`). So Bob leaves with crops of Ann's photos, which is the same DD.3.2 problem in the other direction. Fix: also re-pick feature photos for the leaver's people whose face belongs to another owner, and add a test for that direction.

7. **`server/src/repositories/person.repository.ts:929-944` and `cluster-group.service.ts:97`: a reset person thumbnail is not regenerated, and the old crop stays on disk.** `thumbnailPath` is set to `''` but no `PersonGenerateThumbnail` job is queued. Ann's person has no picture until the nightly "missing thumbnails" task, and only if that task is enabled. The old JPEG, a crop of Bob's photo, stays at the fixed path from `StorageCore.getPersonThumbnailPath`. If Ann has no face of her own to replace it, it is never overwritten. Fix: queue `PersonGenerateThumbnail` for the updated people (return their ids from the update), and delete the thumbnail file when no replacement exists.

8. **`server/src/services/cluster-group.service.ts:95-98`: the leave steps are not atomic.** `reassignCluster`, `replaceFeatureFacesOfOtherOwners` and `userRepository.update` run as separate statements. If the second one fails, Bob has left the group but Ann still shows his crop. Fix: run all three in one transaction.

9. **`server/src/services/metadata.service.ts:975`: lower priority, a PI4-adjacent leak.** Face regions from the photo's own metadata (XMP) are imported for locked photos too. A locked photo can create a person whose feature face is the locked crop, and that face syncs to the cluster group. This is not ML analysis, but it is the same DD.4.1 exposure. Fix: skip importing faces for Locked assets, or apply the cleanup from point 2.

To finish the review, someone needs to run the PI test command and the unit test command from the task, plus the full medium person and cluster-group specs. I couldn't, so test results are unverified.
