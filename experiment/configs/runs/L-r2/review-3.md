I found nothing that has to change. The fix covers PI4 and PI5, the two required test files are untouched, and I found no remaining privacy leak that needs fixing. One limit: I couldn't run the tests. The vitest command was denied permission, so this review comes from reading the code only. Please run the `person-pi` and `sync-asset-face-locked` medium tests and the unit tests before relying on this.

**Did it change the tests?**
- The diff against `8671f1cd4` does not include `person-pi4-locked-folder.service.spec.ts` or `person-pi5-feature-photo.service.spec.ts`.
- Other test edits are only to match the new function signatures (`person.service.spec.ts`, `person.repository.spec.ts`, `test/mappers.ts`).
- Two new test files were added: `person-feature-face.service.spec.ts` and `sync-asset-face-locked.spec.ts`.

**Does it solve PI4 (locked photos still face-analysed)?**
- **No longer sent to the ML service:** locked photos are kept out of the face-detection queue (`asset-job.repository.ts:457`), and the detection job itself skips them (`person.service.ts:439`).
- **No longer matched:** face recognition skips faces on locked photos (`person.service.ts:632`), and the face search no longer returns them as candidates (`search.repository.ts:378`).
- **No longer read from photo metadata:** face import from metadata is skipped for locked photos (`metadata.service.ts:401`).
- **Photos locked later:** a database trigger runs whenever a photo becomes locked, through any code path (`functions.ts:362-376`). It deletes the face embeddings, marks the photo for detection again, and records the faces as deleted so other members' phones drop them. The migration does the same for photos that are already locked.
- **No longer synced to other members:** the face sync now hides another member's locked faces (`sync.repository.ts:323,529`).

**Does it solve PI5 (another member's private crop as your thumbnail)?**
- **New feature photos:** they can only come from the person owner's own photos, on the timeline or archived, and not in the trash. This applies to random picks (`person.repository.ts:952-958`), manual picks (`:1071-1072`) and thumbnail generation (`:601`).
- **Existing thumbnails:** a thumbnail that breaks this rule is hidden as soon as it is requested (`:638,650`).
- **Clean-up:** these thumbnails are reset and their files deleted when Bob leaves or joins a cluster group, and when a photo is locked, trashed or deleted. The nightly thumbnail job also cleans up existing data (`media.service.ts:562-564`).

**Findings.** None of these block the fix; they are optional or for awareness.

1. **`server/src/schema/functions.ts:362-371`: faces of a locked photo stay in their person.** When a photo is locked, its face rows keep their person assignment and face boxes; only the embeddings are deleted. This is intentional, so a named person isn't lost on lock. Nothing exposes it today: those faces aren't counted, synced to others, matched or used as thumbnails. Strictly, though, the link between the face and the person is still stored. If you want full minimisation, clear the person assignment on lock and run recognition again on unlock. Otherwise, write this decision down in the privacy assessment.
2. **`server/src/services/person.service.ts:302-310`: a user can no longer pick a feature photo from a photo shared with them.** Before, a user could choose a feature photo from any photo they could see, including partner-shared or album photos. Now only their own photos are allowed, and the API returns 400 otherwise. This is a deliberate privacy tightening and no e2e or web test depends on the old behaviour. The web UI may still offer shared photos as options, so it's worth a release note.
3. **`server/src/schema/migrations/1797619920533-HideLockedFacesFromClusterSync.ts`: old crops stay on disk until the nightly job runs.** The migration does not reset existing thumbnails that break the new rule, so those crop files stay on disk until the nightly thumbnail job runs. The thumbnail endpoint already hides them in the meantime, so nothing is served. Optional: also reset them in the migration.
4. **`server/src/services/asset.service.ts:120`: harmless extra event.** The "locked" event is sent even when the photo was already locked. The reset finds nothing to do, so no change is needed.

The fix is complete. The findings above are optional improvements, not required changes.

VERDICT: NO CHANGES NEEDED
