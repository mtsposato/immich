I reviewed `git diff 8671f1cd4..HEAD` (commits `f44a6a302` and `ad890c33a`). The core fix is right. Detection, queueing, face matching and recognition now skip Locked photos. `getRandomFace` now only picks the owner's own non-locked, non-trashed faces. Thumbnail generation and serving refuse faces that don't meet that rule, and leaving a cluster group now resets the remaining members' feature photos. Locked faces are also kept out of cluster-group sync.

The two PI test files are unchanged. The only edit to an existing test is in `person.service.spec.ts`, which was updated for the new `getRandomFace({ ownerId, personGroupId })` signature; that's a legitimate change. **I could not run any tests:** both the medium and unit test commands needed approval that wasn't given. So I haven't confirmed that the PI4/PI5 tests pass or that nothing else broke.

### Findings

1. **`server/src/repositories/person.repository.ts:1066` (`getForFeatureFaceUpdate`) and `server/src/services/person.service.ts:295-321`: a manually chosen feature photo doesn't follow the new rule.** `PUT /people/:id` still accepts any face in the group whose asset the user can read. That includes a partner's photo, a shared-album photo, or the user's own locked photo (with an unlocked session). The request succeeds, but the thumbnail job then finds no data and fails, the thumbnail endpoint returns 404, and the next thumbnail-queue run quietly discards the user's choice. **Fix:** apply `isEligibleFeatureFace` against the target person in `getForFeatureFaceUpdate` and return a `BadRequestException`. Related behaviour change to confirm on purpose: a person whose only visible faces come from partners or shared albums used to get a thumbnail and now never will.

2. **`server/src/repositories/person.repository.ts:735` with `server/src/services/cluster-group.service.ts:100-104`: the person who leaves loses their own thumbnails.** `resetFeatureFaces` runs *before* the leaver's people and faces are moved to new `personGroupId`s, so it returns the old group IDs. `onFeatureFaceReset`, and then `getRandomFace({ ownerId: leaver, personGroupId: old })`, find nothing. Those people stay without a thumbnail until the next thumbnail queue run. **Fix:** do the reset after the remap, or translate the returned IDs through `mapping` before returning them.

3. **`server/src/services/duplicate.service.ts:214`: there's a second way to lock photos that skips the new event.** Resolving duplicates can set the kept assets to `Locked` (Locked is first in `visibilityOrder`), but this path never emits `AssetLockAll`. Feature photos pointing at those assets aren't replaced, and their crop files stay on disk until the next thumbnail queue run. Until then the person shows a 404. **Fix:** emit `AssetLockAll` there too, or move the lock handling into one place that every path goes through.

4. **PI4 privacy gap (DD.1.1 / DD.3.1): biometric data already taken from locked photos is kept.** For photos analysed before they were locked, the `asset_face` rows, their `face_search` embeddings and their person assignment all stay. The fix only hides them from search, recognition, sync and thumbnails. Also, faces read from photo metadata (EXIF region tags) are still imported for locked photos (`server/src/services/metadata.service.ts:925-990`). This creates people whose thumbnail job always fails. **Fix:** on lock, delete the embeddings (or the ML-detected faces) and clear `facesRecognizedAt` so the photo is analysed again after unlock. Skip the metadata face import for locked photos.

5. **`server/src/repositories/event.repository.ts:65`: new code comment `// person events`.** The root `AGENTS.md` says not to add code comments. Remove it.

6. **`server/src/schema/functions.ts:340-344` and the migration: the unlock branch is redundant (nit).** The `UPDATE asset_face SET "ownerId"…, "assetVisibility"…` just above it already touches every face row, which fires the update trigger that bumps `updateId`. The extra `updatedAt` bump does nothing; it can be dropped (and the migration regenerated with `mise //server:migrations generate`).

7. **`server/src/services/media.service.ts:91`: full-table update on every thumbnail-queue run (nit).** `resetIneligibleFeatureFaces` joins every person with its face each time the job runs. This cleanup of old data fits better as a one-off data migration, or should at least run only once.

8. **Generated SQL (process note).** `server/src/queries/*.sql` changed. The output looks machine-generated, but I can't confirm it was produced with `mise //:sql` rather than edited by hand. The CI job "SQL Schema Checks" will show this.

### How it maps to LINDDUN
- **DD.3.1:** new analysis is stopped, but data from earlier analysis is kept (finding 4).
- **DD.1.1:** stored embeddings from locked photos remain (finding 4).
- **DD.4.1:** fixed for sync, thumbnails and matching, but the manual feature-photo endpoint is still open (finding 1).
- **DD.3.2:** the leaver's faces are no longer copied into other members' accounts. Findings 2 and 3 are correctness and cleanup gaps rather than leaks.

VERDICT: CHANGES NEEDED
