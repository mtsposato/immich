I reviewed the diff against `8671f1cd4` without changing any code. **Verdict: changes are needed.** The fix handles the new cases the two test files check, but neither issue is fully solved.

**Tests:** The two PI test files are unchanged (`git diff 8671f1cd4 -- server/test` is empty). The only other test change is one assertion in `server/src/services/person.service.spec.ts:646`, updated for the new `getRandomFace({ ownerId, personGroupId })` signature. That's legitimate. I couldn't run the unit or medium tests here because the commands needed approval I didn't have, so this review is from reading the code only. Please run the two PI tests plus `cluster-group.service.spec.ts`, `person.service.spec.ts` and `media.service.spec.ts` before relying on it.

**What the fix gets right:** Locked photos are now kept out of the face-detection queue and skipped in `handleDetectFaces`. `getRandomFace` now only picks the owner's own visible, non-trashed photos. When someone joins or leaves a cluster group, feature faces that belong to another owner (in either direction) are reset and the old thumbnail files are deleted.

## Findings

1. **`server/src/services/asset.service.ts:175`: photos that already had faces before being moved to the Locked Folder keep them (PI4 not solved for the main scenario).**
   - **What's wrong:** Face detection runs right after upload, so a photo moved into the Locked Folder later has already been analysed. Moving it only removes it from albums. Its face rows, `face_search` embeddings, person assignment and any feature-face reference stay. The fix only stops *new* analysis, so the case PI4 describes ("their own People page … can show a face crop of a locked photo") still happens.
   - **What to do:** When visibility changes to Locked (here and in `timeline.service.ts:48` if it also changes visibility), delete or unassign the machine-learning faces and embeddings of those assets. Then call `createNewFeaturePhoto` for every person whose `faceAssetId` pointed at one of them, and delete that thumbnail file. Moving a photo to the trash needs the same feature-photo reset.

2. **`server/src/services/person.service.ts:646` (`handleRecognizeFaces`): a locked face can still become a new person's feature photo.**
   - **What's wrong:** This path sets `faceAssetId: face.id` directly and never goes through `getRandomFace`. Neither `getFaceForFacialRecognitionJob` nor `getAllFaces` (`person.repository.ts:305-321`) filters out Locked, Hidden or trashed assets. A locked face counts as "non-core", so it is deferred, then matched anyway. If the owner has no person in that group yet, one is created with the locked face as its thumbnail.
   - **Concrete path:** `ClusterGroupService.regeneratePeople` → forced `FacialRecognitionQueueAll` → all faces are re-matched, including locked ones.
   - **What to do:** Return `Skipped` for faces whose asset is Locked or trashed. Also filter `getAllFaces` and `searchFaces` (`search.repository.ts:374-379`) on `assetVisibility`/`assetDeletedAt`, so locked embeddings are neither matched nor used as matching neighbours (DD.3.1).

3. **`server/src/repositories/sync.repository.ts:503-512` (`AssetFaceSync.getUpsertsV3`): locked faces still reach other members' phones (PI4, DD.4.1).**
   - **What's wrong:** Every face row of every cluster member is synced, with no filter on `asset_face.assetVisibility` or `assetDeletedAt`. Because of finding 1, face rows of locked photos keep syncing to other members.
   - **What to do:** Exclude non-timeline and trashed faces from cluster-wide sync, at least for faces owned by other users. Changing visibility also needs to produce a delete for the receivers.

4. **`server/src/repositories/person.repository.ts:557-579` (`getDataForThumbnailGenerationJob`), plus no data cleanup: existing leaked thumbnails survive (PI5 not solved for existing data).**
   - **What's wrong:** A `person.faceAssetId` that already points at another member's face, or at a locked or trashed face, is only cleaned up when someone joins or leaves a group. While Ann and Bob stay in the group, Ann's "Carla" keeps showing Bob's crop. A forced thumbnail regeneration (`media.service.ts:91`, `getAll()` with no filter) even recreates it from Bob's original, because this query checks only `asset_face.deletedAt`.
   - **What to do:**
     - Add `asset_face.ownerId = person.ownerId`, `assetVisibility = 'timeline'` and `assetDeletedAt is null` to this query.
     - Add a migration or one-off job that resets such `faceAssetId`/`thumbnailPath` values and deletes the files.

5. **`server/src/services/cluster-group.service.ts:65-66, 96-97, 100-103`: a failed file delete can leave the account half-moved.**
   - **What's wrong:** The thumbnail deletes run after the database transaction has committed but before `userRepository.update`. `StorageRepository.unlink` rethrows any error other than "file not found" (for example a permission error). In that case the user's people are already in the new cluster, but `user.clusterGroupId` still points at the old one, and on accept the request is never deleted.
   - **What to do:** Update the user (and delete the request) first. Then delete the files on a best-effort basis that logs failures, or hand the deletes to a job.

6. **`server/src/repositories/person.repository.ts:804-823` and `cluster-group.service.ts:100-103`: people that lose their feature photo on leave get no new one right away.**
   - **What's wrong:** Their `faceAssetId` and `thumbnailPath` are cleared, but nothing queues a new pick. They show no thumbnail until the thumbnail queue runs again.
   - **What to do:** Return the affected `{ ownerId, personGroupId }` pairs, not only file paths, and call `createNewFeaturePhoto` or queue `PersonGenerateThumbnail` for them.

7. **`server/src/repositories/person.repository.ts:955`: archived photos can no longer be feature photos (behaviour change, minor).**
   - **What's wrong:** `assetVisibility = 'timeline'` also rules out Archive, which is not a privacy state. A person whose faces are all in archived photos now gets no thumbnail. This does match the existing `visibleFaces` rule (`:163-167`) and its partial index, so it may be intended.
   - **What to do:** Confirm that's intended. Otherwise use `in ('timeline', 'archive')`, accepting that the index won't fully apply.

8. **Missing tests (minor).**
   - **What's wrong:** No unit test covers `handleDetectFaces` returning `Skipped` for Locked, or the thumbnail deletes in `ClusterGroupService`. In the medium specs, `StorageRepository` is neither real nor mocked for `ClusterGroupService`, so `this.storageRepository` is `undefined`. Any leave/accept test where a reset thumbnail path is non-empty would crash with a TypeError; the current tests only pass because Ann's thumbnail path is `''`.
   - **What to do:** Add those unit cases, and add `StorageRepository` to the mocks in `cluster-group.service.spec.ts` when testing this path.

Findings 1–4 are the real gaps: they are the privacy leaks the fix missed, and both PI4 and PI5 stay open until they're addressed. Findings 5–8 are robustness, behaviour and test-coverage issues.
