I'd say the fix is **not complete**. It changes what happens for new photos, but the main scenario in the task is a user *moving* photos that were already analysed into the Locked Folder, and that still leaks. Feature photos that were already bad before the fix are also left in place.

**What the branch does well:** it adds the owner, Locked and trash filters to `getRandomFace`. `handleDetectFaces` and the job queue now skip Locked photos. When someone leaves a cluster group, other members' feature photos that came from the leaver's photos are cleared. The two PI test files were not changed (`git diff 8671f1cd4 -- server/test` is empty). `person.service.spec.ts:646` was changed, but only to match the new `getRandomFace` signature, which is allowed.

**I could not run any tests.** Running the PI4/PI5 tests and the unit tests needed approval I didn't have, so I have not confirmed they pass or that nothing else breaks. Reading the code, I expect both test files to pass and the existing `cluster-group.service.spec.ts` medium tests to keep passing.

## Findings

1. **`server/src/services/asset.service.ts:175`: photos moved into the Locked Folder keep their faces (PI4, DD.3.1 / DD.4.1).** When a photo becomes Locked, it is only removed from albums. Its face rows, embeddings and person links stay, and any person whose feature photo is one of its faces keeps that thumbnail. The fix only stops *new* detection, so the scenario in the task ("a user moves intimate photos into the Locked Folder") is still open.
   **What to do:** when a photo is moved to Locked, remove or detach its faces and embeddings, and pick a new feature photo for every person whose `faceAssetId` points at one of them.

2. **`server/src/repositories/search.repository.ts:374-378`, `person.repository.ts:305-321` and `person.service.ts:612-646`: faces already on Locked photos are still matched (PI4).**
   - `getAllFaces` still queues them for recognition.
   - `searchFaces` has no visibility filter, so they count as matches for other faces.
   - In the deferred path, `handleRecognizeFaces` still assigns them to a person. At line 646 it can create a person whose feature photo is a Locked face.

   **What to do:** exclude Locked photos in all three places, and skip Locked faces in `handleRecognizeFaces`.

3. **`server/src/repositories/sync.repository.ts:503-512`: face rows on Locked photos still sync to other members (PI4, DD.4.1).** `getUpsertsV3` sends every face from every cluster-group member, with no visibility or trash filter. The task names this leak explicitly.
   **What to do:** filter on `asset_face.assetVisibility` and `assetDeletedAt` for faces owned by other users. Also send delete records when a face becomes Locked, otherwise phones keep the rows they already have.

4. **`server/src/services/metadata.service.ts:401` and `:975-1010`: face import from photo metadata ignores Locked (PI4).** For a Locked photo, imported face regions still create face rows and new people, and the new person's feature photo is that face.
   **What to do:** skip `applyTaggedFaces` for Locked photos.

5. **`server/src/services/cluster-group.service.ts:103-120` and `server/src/repositories/person.repository.ts:935-946`: the leave cleanup only works in one direction (PI5, DD.3.2).** It clears other members' people that show the leaver's faces. The leaver's own people still show crops of the remaining members' photos, and those thumbnail files stay in the leaver's account. The same gap exists for the joiner's old group in `acceptRequest`.
   **What to do:** also reset the leaver's own people whose `faceAssetId` points to a face owned by someone else, then pick new ones with `getRandomFace`.

6. **`server/src/repositories/person.repository.ts:939` and `cluster-group.service.ts:109-111`: the cropped image file is not deleted.** `thumbnailPath` is set to `''`, but the file stays on disk. If no replacement face is found, the crop of Bob's photo stays in Ann's thumbnail folder indefinitely.
   **What to do:** delete the old thumbnail file (`storageRepository.unlink`) before clearing the path.

7. **Feature photos that are already bad are never fixed (PI5).** No migration or one-off job resets people whose `faceAssetId` points to:
   - a face owned by another user,
   - a Locked photo,
   - a trashed photo.

   There is also no hook when a feature photo's source is later trashed or locked. `media.service.ts:91-104` with `force: true` even re-crops these existing bad faces again, because `getDataForThumbnailGenerationJob` (`person.repository.ts:557-579`) has no owner or visibility check.
   **What to do:**
   - Add a migration or job that sets these `faceAssetId` values to null and picks new ones.
   - Add the same owner/visibility/trash conditions to `getDataForThumbnailGenerationJob` as a safety net.
   - Pick a new feature photo when a source photo is trashed or locked.

8. **Nit, `server/src/repositories/person.repository.ts:930`:** `AssetVisibility.Timeline` is sent as a parameter (`$3`). The partial index `asset_face_personGroupId_ownerId_assetId_timeline_idx` only applies when the value is a literal. **What to do:** use `sql.lit(AssetVisibility.Timeline)`, as `visibleFaces` does at line 166, then regenerate the SQL with `mise //:sql`.

9. **Tests:** no unit or medium test covers the new `replaceFeatureFacesOwnedBy` cases where a replacement *is* found (this queues `PersonGenerateThumbnail`) or `acceptRequest`. Nothing covers findings 1–5 either. **What to do:** add tests in `cluster-group.service.spec.ts` / `person.service.spec.ts`. Don't touch the two PI files.

10. **Older issue, not caused by this change:** after Bob leaves, Ann's phone keeps Bob's synced face rows. `getDeletesV3` only sends deletes for face rows that were actually deleted, and leaving deletes none. This is the same "outlives membership" propagation described in PI5, so it is worth tracking.
