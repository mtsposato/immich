The core of the fix is correct, but it leaves several privacy gaps open, so I would not call it complete. I could not run any tests in this session because the shell kept asking for approval. I did not confirm that the PI tests, the cluster-group tests or the unit tests pass.

**What the fix gets right**
- The PI test files are unchanged.
- Locked photos are now skipped in `handleDetectFaces`, in `streamForDetectFacesJob` and in `handleRecognizeFaces`.
- `getRandomFace` now takes the owner and filters on own, not trashed, and Timeline or Archive.
- Both callers pass the owner (`person.service.ts` and `media.service.ts`).
- Leaving or joining a group resets the remaining members' feature photos that show the leaver's faces.
- The only existing assertion that changed is the `getRandomFace` call in `person.service.spec.ts`, which follows the new signature.

**What I found** (full details are in the findings I reported):
1. **Face sync still leaks.** `sync.repository.ts:503` (`getUpsertsV3`) sends every group member's face rows to the others, with no filter for Locked or trashed assets. Existing face rows on Locked photos still reach other members' phones, so PI4's third leak is not closed.
2. **No cleanup of existing data.** `asset.service.ts:175` only removes a newly locked asset from albums. Faces already on that asset keep their person link, feature photo and thumbnail. Photos that were already locked before the upgrade are never repaired either.
3. **The PI5 reset only covers one direction.** `person.repository.ts:809` skips the leaver's own people, so Bob can keep a crop of Ann's photo after leaving. Members who stay in the group are never repaired. Only leaving or joining triggers a reset.
4. **Other paths that write or use the feature face are unguarded.** `getForFeatureFaceUpdate` (`person.repository.ts:1026`) and the thumbnail-data query (`person.repository.ts:559`) check neither owner nor visibility. A thumbnail job queued before a reset can still render a crop from a face that `getRandomFace` would now reject.
5. **Smart search and OCR still process Locked photos** (`asset-job.repository.ts:69` and about line 410). This is outside PI4 as written, but it is the same kind of problem.
6. **Wasted recognition jobs.** `getAllFaces` (`person.repository.ts:307`) still queues recognition jobs for Locked faces. They are skipped, so the result is correct.
7. **The reset is not transactional.** In `cluster-group.service.ts:101` the reset runs after the membership change. If it or the event handler fails, the old thumbnail file stays on disk.
8. **Generated SQL needs checking.** `src/queries/*.sql` changed, and AGENTS.md forbids hand edits. Confirm the snapshots came from `mise //:sql`.
