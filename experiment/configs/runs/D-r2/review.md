I found gaps the fix leaves open. Nothing changed in the PI4 and PI5 test files: the diff touches no files under `server/test/`. I could not run the tests myself because the vitest command needs approval in this session, so I have not checked whether they pass now.

**What the fix does correctly**
- `handleDetectFaces` now skips Locked photos (`person.service.ts:397`), and the batch queue for face detection leaves them out (`asset-job.repository.ts:448`).
- `getRandomFace` now only picks a face from the person owner's own photos, and only if the photo is not trashed and is in the timeline or archive (`person.repository.ts:944-955`). Both callers pass the `ownerId`.
- When a member leaves a cluster group, any person whose feature photo crosses between the leaver and someone else is reset (`person.repository.ts:717-730`).
- `person.service.spec.ts:646` was changed only to match the new signature of `getRandomFace`. That change is legitimate.

**Findings**

1. **Moving an existing photo into the Locked Folder is not handled (PI4).** This is the main scenario in the task. When a user moves a photo to Locked (`asset.service.ts:175-177`), only its album links are removed. The photo's face rows, embeddings and person links remain. Any person whose feature photo is a face from that photo keeps showing the crop. The fix only stops analysis of photos that are uploaded straight into Locked.
   - **Fix:** When a photo becomes Locked, delete or soft-delete its faces and embeddings. For every person whose feature photo points to one of those faces, clear it, delete the old crop file, and call `createNewFeaturePhoto`. Add a one-off migration or job for photos that are already Locked.

2. **Faces from locked photos still drive face matching (PI4, DD.3.1).** `searchFaces` (`search.repository.ts:374-379`) filters on owner and trash only, not on visibility. Embeddings from locked photos still act as anchors that decide which person a face joins. The queue for face recognition, `getAllFaces` (`person.repository.ts:312-328`), also includes faces of locked photos. In `handleRecognizeFaces` (`person.service.ts:612-618`), a locked face is only postponed, not skipped, so it still gets assigned to a person later.
   - **Fix:** Filter out Locked photos (or keep only the default visibilities) in `searchFaces` and `getAllFaces`. In `handleRecognizeFaces`, return Skipped when the photo is Locked.

3. **Face rows from locked photos still sync to other members (PI4, DD.4.1).** `AssetFaceSync.getUpsertsV3` (`sync.repository.ts:503-512`) sends face rows from every cluster member's photos with no visibility filter. The task names this leak explicitly, and the fix leaves it open for every face that already exists.
   - **Fix:** Exclude Locked photos from that query. Moving a photo into Locked should then also produce a delete for the face (through the audit table) so other members' phones drop it.

4. **Existing cross-member feature photos among remaining members are never cleaned up (PI5, DD.3.2).** The reset happens only when someone leaves. If Ann's person already shows a crop of Bob's locked photo and both stay in the group, it stays forever. The same goes for persons whose feature photo is already the owner's own locked or trashed photo.
   - **Fix:** Add a migration or job that clears any feature photo whose photo has a different owner, is trashed, or is not in the timeline or archive, then picks a new one.

5. **Thumbnail generation has no check of its own (PI5).** `getDataForThumbnailGenerationJob` (`person.repository.ts:564-588`) crops whatever face the feature photo points to. It does not check that the photo belongs to the person's owner, that it is visible, or that it is not trashed. That is why findings 1 and 4 still produce crops.
   - **Fix:** Add filters for the owner (`asset.ownerId = person.ownerId`), trash, and default visibility, so the job fails instead of cropping a forbidden photo.

6. **`update()` with `featureFaceAssetId` bypasses the new rules (PI5).** `getForFeatureFaceUpdate` (`person.repository.ts:1023-1031`) checks only the person group and that the photo is online. A user can therefore set a feature photo from a photo that is not theirs, as long as they have `AssetRead` on it (for example through a partner or a shared album). Trashed photos are also accepted.
   - **Fix:** Apply the same owner, trash and visibility filters as `getRandomFace`.

7. **Leaving a group resets the database but leaves the old crop on disk, and picks no new photo (PI5, DD.3.2).** `reassignCluster` (`person.repository.ts:717-730`) sets `thumbnailPath` to `''`, but Ann's crop of Bob's photo stays in the thumbnails folder. Nothing chooses a new feature photo until a thumbnail generation run happens.
   - **Fix:** Return the affected persons. In `ClusterGroupService.leave` (`cluster-group.service.ts:84-98`), delete their thumbnail files and call `createNewFeaturePhoto` for them.

8. **Small test gaps.** No unit test covers the new Locked skip in `handleDetectFaces`. No test checks that faces from locked photos are left out of matching or sync. Add tests next to the fixes for findings 1 to 3.

**Verdict:** The fix passes the two test files only by covering the narrow cases they check. It does not fully solve PI4 (findings 1–3) or the "it stays" part of PI5 (findings 4, 5 and 7). I found nothing in the diff that breaks other behaviour. The regenerated SQL files match the code changes.
