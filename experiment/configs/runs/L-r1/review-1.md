I reviewed the diff against `8671f1cd4`. I wasn't allowed to run the test suites, so I checked the code against the two PI test files by reading them. Both test files are unchanged, and the fix looks like it should make them pass. It closes the paths the tests cover but leaves several real leaks open.

**What the fix gets right**
- **PI4:** `streamForDetectFacesJob` and `handleDetectFaces` now skip Locked photos. The Locked filter was added only to the face-detection stream, not to the shared `assetsWithPreviews`, so CLIP encoding (smart search) still works as before.
- **PI5:** `getRandomFace` now only picks faces from the person owner's own photos that are on the Timeline or Archive and not in the trash. Both callers pass the owner.
- **PI5:** When a member leaves or joins another group, other members' feature photos that came from that member's photos are cleared, the old crop files are deleted, and a new feature photo is picked.
- **Tests:** `src/services/person.service.spec.ts:646` changes one expectation, which is needed because `getRandomFace` now takes different arguments. Nothing was weakened, and the new tests only add coverage.

**Findings**

1. **`server/src/services/asset.service.ts:175`: photos already analysed are not cleaned up (PI4, main gap).** The fix only stops *new* face detection. Usually a photo is uploaded, analysed, and only later moved to the Locked Folder. Its face rows and embeddings stay. It stays in its person group. It can still be a person's feature photo, and the crop file stays on disk. Moving a photo to Locked only removes it from albums.
   - **What to do:** when a photo becomes Locked, soft-delete its faces (or hide them and remove them from the person group) and delete its face embeddings. Then pick a new feature photo for every person whose current one comes from that photo. Also add a one-time job (or migration) for photos that are already Locked.

2. **`server/src/repositories/sync.repository.ts:503-512` (`getUpsertsV3`): faces of Locked photos still sync to other members (PI4, DD.4.1).** The query sends every member's face rows to everyone in the cluster group, whatever the photo's visibility. Because of finding 1, faces detected before the fix (and EXIF faces, see 3) still reach other members' phones.
   - **What to do:** exclude Locked and trashed photos in `getUpsertsV3`, and send a delete when a photo becomes Locked.

3. **`server/src/services/metadata.service.ts:926-1010`: EXIF face regions bypass the fix (PI4).** Named face regions in a Locked photo's metadata still create face rows. They can create a new person whose feature photo is the Locked photo (`updateAll(missingWithFaceAsset)` at ~1009), and those faces sync to the group.
   - **What to do:** skip importing face regions for Locked photos, or apply the same cleanup as in finding 1.

4. **`server/src/services/person.service.ts:~560` (facial recognition queue) / `getAllFaces`: Locked photos' faces are still matched.** A forced re-run of face recognition queues all faces, including those of Locked photos from before the fix. They can still join or create person groups, which is the "embedded and matched" part of PI4.
   - **What to do:** exclude faces of Locked and trashed photos in `getAllFaces` and in `getFaceForFacialRecognitionJob`.

5. **`server/src/services/cluster-group.service.ts:66,98`: the leaver keeps crops of the other members' photos (PI5, DD.3.2).** `resetFeatureFacesFromAssetsOf(userId)` only resets the *remaining* members' people whose feature photo came from the leaver. In the other direction, Bob's people whose feature photo is a crop of Ann's photo keep it after Bob leaves.
   - **What to do:** also reset the leaver's own people whose feature photo comes from a photo they don't own, for example a second query with `person.ownerId = userId AND asset.ownerId != userId`, then pick new feature photos from the leaver's own photos.

6. **Existing PI5 leaks are not fixed, and new ones can appear while members stay in the group.** The owner filter only applies when a *new* feature photo is chosen. Feature photos already pointing at another member's (or a Locked or trashed) photo stay. The same happens later if Bob locks or trashes a photo that is already Ann's feature photo.
   - **What to do:** add a one-time cleanup that resets every person whose feature photo isn't from the owner's own Timeline/Archive, non-trashed photo. Also re-check feature photos when a photo is locked or trashed (same hook as finding 1).

7. **`server/src/services/cluster-group.service.ts:65-67,97-99`: the reset isn't atomic (minor).** `reassignCluster`, `resetFeatureFacesFromAssetsOf` and `userRepository.update` run as separate statements. If the reset fails, the membership change still goes through and the leaked feature photos stay.
   - **What to do:** run the reset in the same transaction as the reassignment, or run the reset after the user update and make it retryable.

8. **`server/src/queries/*.sql`: generated files.** These are listed in AGENTS.md as never to be hand-edited. I couldn't run codegen to check whether they were regenerated.
   - **What to do:** regenerate them with the server's SQL task through mise and confirm there's no diff.

9. **Tests not run.** Still to run: `person-pi`, `cluster-group`, `person.service` and `media.service` medium specs, plus the full unit suite. The new cluster-group medium test mocks `EventRepository`, so the event handler (deleting the old crop and picking a new feature photo) is only covered by unit tests. A medium test that leaves the event handlers in place would cover the whole flow.

VERDICT: CHANGES NEEDED
