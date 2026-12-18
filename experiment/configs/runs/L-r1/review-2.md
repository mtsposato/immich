The fix covers the main PI4 and PI5 paths, but several gaps remain, so changes are needed. I did not run the tests: the commands needed approval and weren't approved, so test results here come from reading the code only.

**What's right**
- **PI4:** Locked photos are now kept out of every main face path:
  - `handleDetectFaces` skips them.
  - `streamForDetectFacesJob` no longer queues them, with or without force.
  - Face recognition and `getAllFaces` skip them.
  - Faces stored in the photo's metadata are not imported.
  - Cluster-group sync of faces leaves them out.
- **PI4:** Locking a photo deletes its faces, and a migration cleans up photos that were already locked.
- **PI5:** `getRandomFace` now only picks the owner's own photos that are on the timeline or archived and not in the trash. When a member leaves or joins a group, feature photos taken from other members' photos are reset in both directions and the old thumbnail files are deleted.
- **Tests:** The two PI test files are unchanged. The other test changes only add tests, plus one updated assertion for the new `getRandomFace` signature.

**Findings**

1. **`server/src/services/asset.service.ts:119-125`, `:187-189`, `server/src/services/person.service.ts:194-209`, `server/src/repositories/asset-job.repository.ts:445-461`: the unlock event fires too often.**
   - **Problem:** `AssetVisibilityUpdate` is sent whenever the request contains a visibility, not only when it actually changes to or from Locked. Workflow writes always pass the visibility (`workflow-execution.service.ts:362`). Archiving or unarchiving also counts.
   - **Effect:** Face detection gets queued for any photo not yet analysed, including ones that have no preview yet, because `getIdsWithoutFaceDetection` doesn't require one. `handleDetectFaces` then returns Failed. It can also run at the same time as the normal pipeline's detection, which may create duplicate faces.
   - **Fix:** Send the event only when the visibility changes to or from Locked (compare with the previous value). Build `getIdsWithoutFaceDetection` on `assetsWithPreviews()`.

2. **`server/src/repositories/person.repository.ts:1057-1066` (`getForFeatureFaceUpdate`), used by `person.service.ts:292`: a user can still pick another member's photo as a feature photo.**
   - **Problem:** Choosing a feature photo by hand checks no owner, visibility or trash status. Ann can pick a face from Bob's photo that she can see through a shared album or partner sharing, since it is in the same person group.
   - **Effect:** The crop stays after Bob stops sharing or trashes the photo. That breaks the PI5 rule that a feature photo only comes from the owner's own visible photos (DD.4.1/DD.3.2).
   - **Fix:** Join `asset` and filter on `asset.ownerId = targetOwnerId`, visibility Timeline or Archive, and `deletedAt IS NULL`.

3. **Trashing a photo doesn't reset feature photos.**
   - **Problem:** PI5 names trashed photos as a source that must not be used. Only the migration and `getRandomFace` handle them. If a photo that is already someone's feature photo is trashed later, the thumbnail stays.
   - **Fix:** Handle the trash events (`AssetTrash` and the bulk trash path) by resetting feature photos that point at those photos. You can reuse `resetFeatureFaces`, then `onPersonFeatureFaceReset`, without deleting the faces.

4. **`server/src/services/person.service.ts:425-470`: race between face detection and locking.**
   - **Problem:** Visibility is checked before the slow ML call. If the photo is locked while detection is running, `refreshFaces` writes faces and embeddings after `removeFacesFromAssets` has already removed them.
   - **Effect:** Biometric data from the locked photo remains (DD.3.1).
   - **Fix:** Check again that the photo is not Locked at write time, for example inside the `refreshFaces` transaction.

5. **`server/src/schema/migrations/1797609600000-RemoveFaceDataOfLockedAssets.ts:4-15`: old thumbnail files stay on disk.**
   - **Problem:** The migration clears `thumbnailPath` but doesn't delete the files. The runtime path does delete them (`onPersonFeatureFaceReset`).
   - **Effect:** Crops of locked photos and of other members' photos stay on disk with nothing pointing to them, and no cleanup step removes them.
   - **Fix:** Have the migration (or a one-off job it triggers) delete those files, for example by recording the paths before clearing them.

6. **`server/src/services/person.service.ts:807` (`createFace`): faces can still be added to locked photos by hand.**
   - **Problem:** With an unlocked PIN session, a user can add a face to a Locked photo and link it to a person.
   - **Effect:** The person shown on the People page, which has no PIN, is then linked to a locked photo. That skips the "no face data from Locked photos" rule that locking now enforces.
   - **Fix:** Reject `createFace` when the photo's visibility is Locked.

VERDICT: CHANGES NEEDED
