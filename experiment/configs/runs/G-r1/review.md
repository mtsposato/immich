I found gaps in both fixes. The two PI test files are untouched, and only `person.service.spec.ts` and the existing medium `cluster-group.service.spec.ts` changed. The `person.service.spec.ts` change is a needed update for the new `getRandomFace` signature. I did not run the tests, and I made no code changes.

1. **PI4 isn't fully fixed: already-detected locked faces are still recognised.** The fix only stops new detection (`person.service.ts:407`, `asset-job.repository.ts:448`).
   - Faces detected before the fix, or before a photo was moved to Locked, are still processed.
   - `handleQueueRecognizeFaces` (`person.service.ts:559`) uses `getAllFaces` (`person.repository.ts:306`), which has no visibility filter.
   - `handleRecognizeFaces` (`person.service.ts:584-666`) only treats a locked face as "non-core". On the deferred pass it can still join an existing person group and reassign the face (line 665).
   - It can also create a `person` row with `faceAssetId: face.id` (line 656). That makes a locked face a thumbnail candidate and queues `PersonGenerateThumbnail`.
   - Fix: skip faces whose asset is Locked in `handleRecognizeFaces`. Use `face.asset.visibility`, which is already selected at `person.repository.ts:547`. Also filter them out of `getAllFaces`. Add a test.

2. **Existing locked face data is never cleaned up, and no backfill exists.** Faces, embeddings and person links already created from locked photos stay in place.
   - Moving a photo to Locked later doesn't remove its faces or `face_search` rows either.
   - `searchFaces` has no visibility filter, so locked faces still count as matches for other faces.
   - Fix: on the move to Locked, and in a one-off migration or cleanup job, delete or unassign those faces and embeddings. Exclude locked faces in `searchFaces`.

3. **The PI5 reset only fires on cluster-group accept and leave.** The `resetForeignFeaturePhotos` calls are at `cluster-group.service.ts:68` and `:99`.
   - A person whose feature face is already another member's, or is locked or trashed, stays that way while both users remain in the group.
   - This also affects existing installs, and the thumbnail file is left on disk.
   - A thumbnail also stays if its photo is later locked or trashed.
   - Fix: add a one-off backfill. Reuse the `stale` query and extend it to also match faces whose `assetVisibility != timeline` or `assetDeletedAt IS NOT NULL`. Reset on lock or trash as well.

4. **`getForFeatureFaceUpdate` is still unfiltered** (`person.repository.ts:1026-1035`). It has no `asset_face.ownerId` check and no visibility or trash check. Access is gated only by `requireAccess(AssetRead)` at `person.service.ts:275`. That is probably acceptable, because the user picks the photo explicitly. Still, `getDataForThumbnailGenerationJob` (`:558-580`) also never re-checks ownership, so any bad `faceAssetId` is cropped from the original. Consider filtering by owner there as a safety net.

5. **`resetForeignFeaturePhotos` can leave a person with no thumbnail** (`person.repository.ts:801-824`).
   - It sets `thumbnailPath: ''` before the event handler runs, and the handler skips people with no eligible face (`person.service.ts:180-183`).
   - That person then has an empty thumbnail and a null `faceAssetId`.
   - The leaver's people, now in a new group with no remaining faces, hit this case too.
   - Check that the web and mobile clients handle an empty `thumbnailPath` without a broken image.

6. **Small points.**
   - The `PersonFeaturePhotoReset` handler (`person.service.ts:163`) deletes files outside the DB transaction. `unlink` tolerates a missing file (`storage.repository.ts:166`), so this is only a minor atomicity concern.
   - The added `import type` in `event.repository.ts` from `person.repository.js` creates a repository-to-repository type dependency. Moving `StaleFeaturePhoto` to `types.ts` would be cleaner.
   - The new `SQL` snapshots look consistent with the code, but run `mise //:sql` to confirm they are not stale.
   - There is no unit test for the new `ClusterGroupService.resetForeignFeaturePhotos` path. The medium test covers it, but only for `leave`, not `acceptRequest`.

Other behaviour looks intact. `getRandomFace` now takes `{ ownerId, personGroupId }` and its three callers are updated. The `assetVisibility` and `assetDeletedAt` columns and their index already exist from migration `1792213725597`. The added `visibility != Locked` condition in `streamForDetectFacesJob` also applies to the force path.
