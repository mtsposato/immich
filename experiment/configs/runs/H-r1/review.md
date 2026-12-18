The fix makes the two target tests plausible to pass and doesn't touch the two protected test files. It does leave gaps, and I'd change it before merging. I did not run any tests, so I haven't confirmed that the PI4 and PI5 specs pass or that nothing else broke.

What the branch does well:
- No files under `server/test/` changed.
- The existing `person.service.spec.ts` was edited only to match the new `getRandomFace` signature and to add tests.
- The PI4 skip is in place at both layers: the queue query and `handleDetectFaces`.
- `getRandomFace` is now scoped to the owner, to non-trashed assets and to Timeline/Archive visibility.

Findings, most important first:

1. **`server/src/queries/*.sql` snapshots are stale.**
   - `getRandomFace` changed signature and SQL, `clearFeatureFacesOfOtherOwners` is new, and `streamForDetectFacesJob` gained a `where`. None of the `.sql` files are in the diff.
   - `server/src/queries/person.repository.sql:1371` still shows the old `getRandomFace` query.
   - The CI job "SQL Schema Checks" will fail.
   - Run `mise //server:build` and then `mise //:sql`. Don't hand-edit the files.

2. **The leaver's own feature faces are not cleared** (`server/src/services/cluster-group.service.ts:98` and `server/src/repositories/person.repository.ts:~937-957`).
   - `leave()` moves the leaver into a new cluster first. `clearFeatureFacesOfOtherOwners(clusterGroupId)` then only matches users still in the old group.
   - If Bob's person has `faceAssetId` pointing at Ann's face, `reassignCluster` keeps that. Bob keeps Ann's crop and thumbnail after leaving, so the leak runs in the other direction.
   - Clear the foreign feature faces for the leaver too, for example by also filtering on the new cluster, or by running the clear for both groups.

3. **Existing bad data is only cleaned on `leave`.**
   - Persons that already show a foreign, locked or trashed face stay that way for members who never leave.
   - The same goes for faces in assets moved to Locked or trashed after the feature face was picked.
   - Add a one-off cleanup, such as a migration or a job, that nulls `faceAssetId` and `thumbnailPath` where the face's asset is not the owner's, or is Locked or trashed. Then re-pick the feature face. Also re-pick whenever an asset becomes Locked or is trashed.

4. **XMP-tagged faces in Locked photos still become person thumbnails** (`server/src/services/metadata.service.ts`, `applyTaggedFaces`, around lines 975 and 1013).
   - It creates a person with `faceAssetId` set to the face from the current asset, with no visibility check. A Locked upload with face regions gets a thumbnail crop on the People page.
   - The same code also creates `person` rows from locked photos. Skip locked assets here, or don't set `faceAssetId` for them.

5. **Existing faces of Locked assets still take part in matching** (`server/src/repositories/search.repository.ts:374-378`).
   - `searchFaces` filters on owner and `deletedAt` but not on visibility. Faces already embedded before the fix, or from assets moved to Locked later, still count as neighbours.
   - They can still pull new faces into a person group and push a new face over the `isCore` threshold.
   - Add `asset.visibility != Locked` to the CTE.

6. **Faces of assets moved to Locked later are kept.**
   - `asset.service.ts:175` only removes the asset from albums.
   - The `asset_face`, `face_search` embedding and `personGroupId` all stay, and the face is still synced to other members.
   - Decide on the policy. Either clear the face data when an asset becomes Locked, or at least unassign it from the person and drop the embedding.

7. **`FacialRecognitionQueueAll` still queues faces of locked assets** (`server/src/services/person.service.ts:556-565` via `getAllFaces`).
   - Each one is skipped in the job, which is correct but wasteful.
   - With `force: true`, `unassignFaces` strips the person links from locked faces and they are then never re-assigned. That is probably wanted, but it should be intended and tested.
   - Filter locked assets in the `getAllFaces` query.

8. **Minor points.**
   - **Visibility inconsistency:** `getRandomFace` allows Archive, while the visible-faces filter at `person.repository.ts:166` allows Timeline only. Pick one rule.
   - **Race in `clearFeatureFacesOfOtherOwners`:** it runs outside the `reassignCluster` transaction, and the event is fire-and-forget. A failure after `leave` leaves the old thumbnail on disk and in the database. Consider doing the clear in the same transaction.
   - **Out-of-scope change:** `server/src/services/person.service.ts:~454` removes a blank line unrelated to this task.
   - **Missing tests:** the new `handleRecognizeFaces` Locked skip (`person.service.ts:592`) and the `onClusterGroupFeatureFacesCleared` event wiring have no medium-level test.
