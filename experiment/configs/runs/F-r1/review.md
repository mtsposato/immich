The fix gets the two test suites' scenarios right, but it doesn't fully solve PI4 or PI5. It only stops new leaks: data already taken from locked or foreign photos stays where it is. It also misses one face path for locked photos and only fixes the leave case in one direction.

I couldn't run any tests here because the vitest commands weren't approved, so everything below comes from reading the code. Please run the `person-pi` medium tests, the related medium specs (`person.service`, `cluster-group.service`) and the unit suite before merging.

**What's fine**
- The two PI4/PI5 test files are unchanged. The only test edit is `server/src/services/person.service.spec.ts:646`, which updates an assertion to the new `getRandomFace(personGroupId, ownerId)` signature. That is a legitimate change.
- `handleDetectFaces` now skips Locked photos, and `streamForDetectFacesJob` no longer queues them. `getRandomFace` is now limited to the owner's own photos that are on the timeline or archived and not trashed. Both callers pass the `ownerId`.

**Findings**

1. **PI4: existing face data from locked photos is never removed** (`server/src/services/asset.service.ts:175`, `server/src/repositories/sync.repository.ts:503-514`, `server/src/repositories/search.repository.ts:356-377`). The usual case is: upload a photo, it gets face-analysed, then the user moves it to the Locked Folder. Its face rows, embeddings and person links all stay. They are still:
   - matched by `searchFaces`, which filters only trash, not Locked;
   - synced to every cluster member through `AssetFaceSync.getUpsertsV3`;
   - still the person's feature face if `faceAssetId` already points at them.

   The People-page leak that PI4 describes therefore continues for every photo locked after detection. The `Skipped` branch at `person.service.ts:397` also leaves existing ML faces on that asset alone.
   **Fix:** when a photo's visibility becomes Locked (and in a one-off migration for photos already locked):
   - delete or soft-delete its faces and their `face_search` rows;
   - pick a new feature photo (`createNewFeaturePhoto`) for every person whose `faceAssetId` points at one of those faces;
   - as a backstop, exclude Locked photos in `searchFaces` and in the cluster face sync.

2. **PI4: name tags embedded in a photo's file still create faces from locked photos** (`server/src/services/metadata.service.ts:402`, `912-990`). `applyTaggedFaces` reads the face regions and names stored in the photo's metadata (EXIF/XMP). It does this for any visibility, so it creates face rows, new people and person thumbnails (`PersonGenerateThumbnail`) from Locked photos. Those faces are synced to cluster members too.
   **Fix:** skip `applyTaggedFaces` when the photo is Locked.

3. **PI5: the leave fix only covers one direction** (`server/src/services/cluster-group.service.ts:96-97`, `server/src/repositories/person.repository.ts:939-973`). `resetForeignFeatureFaces(clusterGroupId)` only resets people in the *old* cluster. But `reassignCluster` first moves the leaver's people into the *new* cluster's person groups (`person.repository.ts:712-783`). So if Bob's "Carla" had a crop of Ann's photo as its feature face, Bob keeps it after leaving. The PI5 test only checks Ann's side.
   **Fix:** also reset the leaver's people, for example by calling it for `clusterGroup.id` as well. Better still, run it inside the same transaction as `reassignCluster`. Add a test for the reverse direction.

4. **PI5: foreign feature photos created before this fix stay while members remain in the group.** The new filter only affects future picks. Every `person.faceAssetId` that the old `getRandomFace` already pointed at another member's face, or at a locked or trashed photo, is cleaned up only if that other member leaves. The same goes for later changes: if Bob locks or trashes the source photo, Ann's thumbnail stays.
   **Fix:** add a migration or one-off job that resets every feature face that is foreign, locked or trashed (not only per cluster on leave) and regenerates the thumbnails. Trigger the same reset when a photo is locked or trashed.

5. **The leaked crop file stays on disk and no new thumbnail is queued** (`server/src/repositories/person.repository.ts:953`). `resetForeignFeatureFaces` sets `thumbnailPath = ''` but doesn't delete `thumbs/<ownerId>/<personGroupId>.jpeg`, which still holds Bob's crop. If Ann has no face of her own, `faceAssetId` becomes `null` and the file is never overwritten, so the crop outlives Bob's membership. That is exactly the DD.3.2 propagation problem. Nothing queues `PersonGenerateThumbnail` either, so Ann sees a blank thumbnail until the next scheduled thumbnail run.
   **Fix:** have the update return the affected people (`.returning(...)`), delete their old thumbnail files, and queue `PersonGenerateThumbnail` for those that got a new face.

6. **Thumbnail generation has no backstop** (`server/src/repositories/person.repository.ts:560-580`). `getDataForThumbnailGenerationJob` crops from `asset.originalPath` for whatever `faceAssetId` points at, with no check on owner, visibility or trash. Any remaining path that sets a foreign or locked face, such as findings 1, 2 and 4, still produces the crop.
   **Fix:** filter out Locked and trashed photos there, and other owners unless the face was chosen explicitly.

7. **The leave steps aren't atomic** (`server/src/services/cluster-group.service.ts:95-98`). `reassignCluster` runs in its own transaction, but `resetForeignFeatureFaces` and `userRepository.update` run outside it. If the reset fails, Bob's people have already moved, the leak is still there, and `user.clusterGroupId` is stale. Run these steps in one transaction.

8. **Missing tests.**
   - `media.service.spec.ts:126` only checks `toHaveBeenCalled()`; it should assert `toHaveBeenCalledWith(personGroupId, ownerId)`.
   - There's no unit test that `handleDetectFaces` skips Locked, or that `leave` calls the reset.
   - There's no medium test for findings 1–3.

9. **Unrelated change** (`server/src/services/person.service.ts:445`). The commit deletes a blank line that has nothing to do with the fix. Drop it so the PR stays one focused change.

10. **Generated SQL needs checking** (`server/src/queries/*.sql`). AGENTS.md forbids hand-editing these files. The content looks like Kysely output, but run `mise //server:sql` to confirm the files match the generator.

11. **Out of scope, worth a separate issue:** `assetsWithPreviews` still includes Locked photos for CLIP smart-search encoding (`asset-job.repository.ts:214`). That is the same DD.3.1 analysis of protected photos, but it isn't face data.

Findings 1–5 have to be fixed before PI4 and PI5 can be called solved. 6–11 are hardening, tests and cleanup.
