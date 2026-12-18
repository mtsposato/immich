The fix covers the scenarios PI4 and PI5 describe, but it misses one way a crop can leak, so I'm asking for changes. I couldn't run any tests: the commands needed approval that wasn't given, so all of this comes from reading the code.

**What it gets right**
- **PI4:** locked photos are now skipped in `handleDetectFaces`, both detect-faces queue queries, face recognition, tagged-face import, manual face add and `refreshFaces`. A check in `refreshFaces` also stops a detection job that is already running from writing faces after the photo is locked.
- **Locking and unlocking:** when photos are locked (single update, bulk update, or resolving duplicates), their faces and feature photos are removed. Unlocking queues face detection again. Face sync to other cluster members now skips locked photos.
- **Existing data:** a migration removes face data that locked photos already have, plus feature photos that came from another member's, locked or trashed photo.
- **PI5:** `getRandomFace` and `getForFeatureFaceUpdate` now only use the person owner's own timeline or archived photos that are not trashed. Joining or leaving a cluster group resets feature photos taken across members and deletes the old thumbnail files. Trashing or force-deleting a photo resets feature photos that came from it.
- **Tests:** the PI4 and PI5 test files are unchanged. In the existing spec files, the only removed lines adapt to the new signatures (`getRandomFace`, `getForFeatureFaceUpdate`, `refreshFaces`). No expectations were weakened.

**Findings**

1. **`server/src/repositories/person.repository.ts:860-880` (`writeFaces`), together with `server/src/schema/migrations/1797609600000-RemoveFaceDataOfLockedAssets.ts:8-13`: a missed leak.**
   - Every reset (`resetFeatureFaces` and the migration) finds people by joining `person.faceAssetId` to a face. But `person.faceAssetId` is set to NULL when its face is hard-deleted, and `thumbnailPath` is left alone. Face detection hard-deletes machine-learning faces it does not find again (`faceIdsToRemove`), and so do `deleteAssetFace` and the `deleteFaces` call in face re-detection.
   - Runtime example: Ann's person "Carla" uses a face on photo P. A forced face re-detection drops that face, so `faceAssetId` becomes NULL but the crop file stays. Ann then moves P to the Locked Folder. `removeFacesFromAssets([P])` finds nothing to reset, and the People page (not PIN-protected) keeps showing a crop of the locked photo. The nightly "missing thumbnails" job doesn't fix it either, because it only picks people with `thumbnailPath = ''`.
   - Data from before the upgrade has the same hole: if Ann's feature photo came from Bob's (locked) photo and that face was later deleted, the migration's join misses the row and Bob's crop stays.
   - **What to do:** when faces are hard-deleted in `writeFaces` and `deleteAssetFace`, reset feature photos that point to those faces first (`faceAssetId` to NULL, `thumbnailPath` to `''`, delete the file). In the migration, also reset and queue cleanup for rows where `faceAssetId IS NULL AND thumbnailPath != ''`, since you can no longer tell where those crops came from.

2. **`server/src/services/library.service.ts:541` (offline assets) and `:384` (library deletion): trashed photos can stay as feature photos.** These paths set `asset.deletedAt` without emitting `AssetTrashAll`, so `onAssetTrashAll` never runs and the photo keeps being a feature photo. This contradicts the new rule that trashed photos can't be feature photos. The photos are the owner's own, so this is a minor gap.
   - **What to do:** emit `AssetTrashAll` for those IDs, or call the reset directly. Note that external libraries are feature-frozen, but this counts as a bug fix.

3. **`server/src/repositories/person.repository.ts:973` (`getRandomFace`): offline photos are not filtered.** It does not filter `asset.isOffline = false`, while `getForFeatureFaceUpdate` (line 1127) does. So an automatic pick can choose an offline photo that a manual pick would reject.
   - **What to do:** add the same `isOffline` filter.

4. **`server/src/services/person.service.ts:335`: misleading error.** Choosing a feature photo from a photo shared by a partner or album now fails with "Invalid assetId for feature face or asset is offline". This intended behaviour change also needs updating in the web/mobile UIs that offer this action.
   - **What to do:** give the error a clear message such as "asset must be your own, visible photo", and check the UIs.

VERDICT: CHANGES NEEDED
