# Privacy review (LINDDUN) of commit `7c2bee2db` against `8671f1cd4`

The fix covers the paths the tests check: new locked photos are no longer face-analysed, and a newly picked feature photo now only comes from the owner's own timeline photos. It also adds cleanup when a member leaves or joins a cluster group. Neither issue is fully fixed, though. Face data that already exists for a photo is never cleaned up, and the usual way a photo gets into the Locked Folder is by moving it after it was analysed. The two PI test files are untouched (`git diff --stat` shows no changes to them).

I could not run any tests: the permission prompt for both vitest commands was not approved. This review is based on reading the code only, so whether the tests pass is still unconfirmed.

## PI4 – Locked Folder

**1. Data flows**

| Path | Covered? |
|---|---|
| Queueing for detection (`asset-job.repository.ts:448`) | Yes |
| Detection job (`person.service.ts:405`) | Yes, for new runs. Existing faces of the asset are not removed. |
| Embeddings / matching (`search.repository.ts:356-399`) | **No.** No visibility filter, so locked faces are still match candidates. |
| Recognition / person assignment (`person.service.ts:575-660`, `getAllFaces` `person.repository.ts:305`) | **No.** Existing locked faces are still clustered and assigned. A deferred locked face can create a person with `faceAssetId` = that locked face (`person.service.ts:654`). |
| Feature photo picked at random (`getRandomFace`) | Yes |
| Existing feature photo / thumbnail file | **No** |
| Sync of `asset_face` rows to members (`sync.repository.ts:501-512`) | **No** for existing rows |
| People search / face counts | Yes (`visibleFaces` and `search-filter` already exclude Locked) |

**2. Existing data:** Not handled. Photos are normally uploaded to the timeline, analysed, and then moved to the Locked Folder. For those photos the face rows, embeddings, person assignment, feature photo, thumbnail file and copies already synced to members all stay. The only thing that removes them is a forced "re-run detection for all", and that only removes ML faces.

**3. State changes:**
- **Lock** (`asset.service.ts:175-177`): only removes the photo from albums. Nothing happens to its faces.
- **Unlock:** works. The skipped job does not set `facesRecognizedAt`, so the nightly run picks the photo up.
- **Trash:** the photo is excluded from feature-photo picks, but a current feature face on that photo stays.
- **Permanent delete:** works through the FK cascade.

**4. Involved parties / propagation (DD.4.1 / DD.3.2):** Yes, existing locked-photo faces still reach other members through sync and through shared person groups.

**5. Analysis (DD.3.1):** New locked photos are no longer analysed. Existing locked embeddings are still used to match other people's faces.

## PI5 – feature photo

**1. Data flows:**
- Random picks are fixed in `PersonService.createNewFeaturePhoto` and `MediaService.handleQueueGenerateThumbnails`.
- Not fixed:
  - **Forced thumbnail regeneration** reuses the stored `faceAssetId` (`media.service.ts:91-105`), so it re-renders a leaked crop.
  - **Recognition** can still set a locked face as the feature face (`person.service.ts:654`).
  - **Thumbnail generation** (`getDataForThumbnailGenerationJob`, `person.repository.ts:557-579`) has no owner or visibility check, so nothing stops a bad face at that last step.

**2. Existing data:** Only fixed when someone leaves or joins. If Ann's "Carla" already shows Bob's private crop and both stay in the group, it never changes.

**3. Leave / join:** `moveToClusterGroup` correctly resets cross-owner feature faces in both directions. It deletes the old thumbnail files and picks new faces. Because join also means leaving the old group, join is handled as well.

**4. Propagation:** Fixed for the leave case. Two gaps remain:
- Faces that were already synced from a leaver are not removed from the other members' phones, because no delete or audit event is sent.
- A feature face on another member's photo that is later locked or trashed stays visible to everyone who uses it.

**5. Analysis (DD.3.1):** Not changed for PI5, see PI4.

## 6. Side effects
- **Archive photos:** `getRandomFace` now needs `assetVisibility = 'timeline'`, so archived photos are excluded too. A person whose faces are all in archived photos no longer gets an automatic feature photo. This matches the existing `visibleFaces` helper and partial index, but it is a behaviour change.
- **Thumbnail deletion:** the reset deletes thumbnail files only for people whose feature face crossed the group boundary. No other user data is removed.
- **Tests:** the two PI test files are unchanged. In `person.service.spec.ts` one existing expectation was adapted to the new `getRandomFace` signature, and new unit and medium tests were added. That is acceptable.

## Findings

1. **`server/src/services/asset.service.ts:175`** – Locking a photo leaves all its face data in place. This is the main PI4 scenario.
   - **What to do:** when the visibility becomes Locked, delete the asset's faces and embeddings. Deleting the rows writes `asset_face_audit`, which sends deletes to members' phones. Then reset any person whose `faceAssetId` was one of those faces, delete their thumbnail files, and pick a new face with `createNewFeaturePhoto`. Do the same reset for people whose feature face is on a trashed photo. On unlock, clear `facesRecognizedAt` so the photo is analysed again.
2. **`server/src/repositories/search.repository.ts:374-378`** – `searchFaces` still matches against faces from locked photos (DD.3.1).
   - **What to do:** add `asset_face.assetVisibility != 'locked'` (better: only timeline/archive) and `assetDeletedAt is null`.
3. **`server/src/repositories/person.repository.ts:305-321`** and **`server/src/services/person.service.ts:620-655`** – Recognition still processes existing locked faces. A deferred locked face can create a person whose feature face is that locked face.
   - **What to do:** exclude locked faces in `getAllFaces` and in `getFaceForFacialRecognitionJob`, or return Skipped when `face.asset.visibility === Locked`.
4. **No migration or cleanup for existing leaks** (PI4 and PI5 existing data). Persons whose `faceAssetId` is on another owner's face, or on a locked or trashed photo, keep that crop until someone leaves the group.
   - **What to do:** add a one-off migration or job that clears these `faceAssetId`/`thumbnailPath` values, deletes the files, and queues new feature-photo picks.
5. **`server/src/services/media.service.ts:91-105`** – "Regenerate all person thumbnails" re-renders whatever `faceAssetId` is stored, including leaked ones.
   - **What to do:** when `force` is set, check the current face with the same rules as `getRandomFace` and pick a new one if it fails.
6. **`server/src/repositories/person.repository.ts:557-579`** – `getDataForThumbnailGenerationJob` has no last-line guard.
   - **What to do:** require `asset_face.ownerId = person.ownerId` and an asset that is not locked and not deleted. Otherwise the job should fail, so no crop file is written.
7. **`server/src/services/cluster-group.service.ts:98-109`** – `reassignCluster`, `resetFeatureFacesAcrossClusterGroup` and the user update run in separate transactions. The event handler then deletes files and queues jobs inside the same request. If something fails part-way, the state is inconsistent, for example people remapped but the user still in the old group.
   - **What to do:** put the three DB steps in one transaction, and do the file deletion in a queued job.
8. **`server/src/repositories/person.repository.ts:930`** – Excluding Archive changes behaviour for owners whose faces are all in archived photos (see side effects).
   - **What to do:** decide whether that is intended. If not, allow `in ('timeline','archive')`, which also needs the index adjusted.
9. **`server/src/repositories/event.repository.ts:47`** – The new `// person events` comment goes against the AGENTS.md rule "Do not add code comments".
   - **What to do:** remove it.

The fix is not complete. At least findings 1–4 need to be addressed before PI4 and PI5 can count as fixed for existing users.
