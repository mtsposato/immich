The fix makes the two PI test files pass by design, but it only half-solves PI4 and PI5. It stops new locked photos from being analysed and stops new feature photos from coming from other people's photos. It does not clean up faces and thumbnails that already exist, and in the usual case a photo already has its faces before it is moved to the Locked Folder.

**Test files:** `person-pi4-locked-folder.service.spec.ts` and `person-pi5-feature-photo.service.spec.ts` were not changed. The edits to `media.service.spec.ts` and `person.service.spec.ts` only update calls for the new `getRandomFace({ ownerId, personGroupId })` signature and add tests, which is fine.

**Tests not run:** the permission settings blocked the unit and medium test commands, so this is a code-reading review. Someone still needs to run `person-pi`, `cluster-group` and the unit suite, and run `mise //:sql` to confirm the `src/queries/*.sql` snapshots are regenerated output, not hand edits. They look generated.

## Findings

1. **PI4 is not fixed for photos that were analysed before they were locked (the main scenario in the task)**
   - **What's wrong:** `server/src/services/person.service.ts:408` and `server/src/repositories/asset-job.repository.ts:448` only stop *new* detection. Moving a photo to Locked (`server/src/services/asset.service.ts:175`) does nothing to its faces. Those faces, their embeddings and their person links stay. They are:
     - still queued for recognition (`person.repository.ts:305` `getAllFaces` has no visibility filter);
     - still used as matches for other faces (`search.repository.ts:356` `searchFaces` filters on `deletedAt` only);
     - still able to become a new person's thumbnail (`person.service.ts:657`);
     - still synced to every cluster member (`sync.repository.ts:503` `getUpsertsV3`).

     A forced re-detect doesn't help either: it deletes all faces, and the new skip means a locked photo is never re-checked.
   - **What to do:**
     - When an asset becomes Locked, delete its ML faces and `face_search` rows, or mark them `isVisible = false`, and reset any person feature photo that pointed to them.
     - Exclude locked assets in `getAllFaces`, `searchFaces` and `handleRecognizeFaces`. For the last one, check `face.asset.visibility` and skip Locked.
     - Add a one-off cleanup (job or migration) for locked assets that already have faces.

     Without this, DD.3.1, DD.1.1 and DD.4.1 are only fixed for photos uploaded straight into the Locked Folder.

2. **PI5: leaked feature photos that already exist are only cleaned up when the photo's owner leaves**
   - **What's wrong:** `clearFeatureFacesCrossingOwner` (`server/src/repositories/person.repository.ts:801`) runs only from `leave` (`server/src/services/cluster-group.service.ts:99`), and only for people involving the leaver. After upgrading, Ann's "Carla" can keep showing a crop of Bob's photo for as long as both stay in the group. If Carol's crop is on Ann's person and Bob leaves, nothing changes.
   - **It gets worse:** `handleQueueGenerateThumbnails` with `force` (`server/src/services/media.service.ts:91-104`) regenerates thumbnails for every person whose feature face is still set. That re-crops Bob's original photo for Ann.
   - **What to do:** add a one-time migration or job that clears `faceAssetId` and `thumbnailPath` for every person whose feature face belongs to another owner, or to a locked, hidden or trashed photo. Also add a guard in `getDataForThumbnailGenerationJob` (`person.repository.ts:557`) so a thumbnail is never generated from a face the person's owner doesn't own, or one on a locked or trashed photo.

3. **PI5: a feature photo isn't reset when its photo is later locked or trashed**
   - **What's wrong:** `getRandomFace` (`person.repository.ts:943`) only applies when a *new* feature photo is picked. If Ann's current feature face is on a photo she later moves to Locked (`asset.service.ts:175`) or to the trash, her People page, which has no PIN, keeps showing that crop.
   - **What to do:** when an asset is locked or trashed, find people with `faceAssetId` on that asset, delete their thumbnail file and call `createNewFeaturePhoto`. This can share code with item 1.

4. **PI5: picking a feature photo by hand still allows another member's photo**
   - **What's wrong:** `getForFeatureFaceUpdate` (`person.repository.ts:1022`, called from `person.service.ts:267`) only requires that Ann can read the asset. Ann can therefore choose a face from Bob's album-shared or partner-shared photo. When Bob locks it (which removes it from albums) or stops sharing, Ann keeps the crop. This breaks the rule stated in the PI5 spec: "may only come from the owner's own visible photos".
   - **What to do:** apply the same owner, visibility and trash filters as `getRandomFace`, or clear the feature photo when access is lost.

5. **Smaller robustness issue in `leave` (`server/src/services/cluster-group.service.ts:96-102`)**
   - **What's wrong:**
     - `reassignCluster`, the user update and `clearFeatureFacesCrossingOwner` run outside one transaction.
     - The event handler runs inside the request (`event.repository.ts:237-246`). If `createNewFeaturePhoto` throws, the leave call returns an error although the leave already happened.
     - The affected people are left with no thumbnail until the nightly thumbnail run.

     This doesn't leak anything.
   - **What to do (optional):** put the three database steps in one transaction, or queue a job for the follow-up work instead of running it in the request.

6. **Side effect to be aware of (no change needed if this is intended)**
   - **What changes:** a person whose group contains only faces from other members' photos now never gets a thumbnail. The nightly `handleQueueGenerateThumbnails` will call `getRandomFace` for that person on every run without result.
   - **What to do:** accept this as the privacy-correct behaviour and state it in the summary or release notes.

## Summary

The change is clean and the code style follows `AGENTS.md`, but items 1 to 3 need fixing before PI4 and PI5 can be called fully solved.
