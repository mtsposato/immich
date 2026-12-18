# Privacy review of the PI4/PI5 fix (`8671f1cd4..2ca96a1d4`)

The fix makes the two PI test files pass on paper. It still does not fully protect users: nearly all of it acts on new data going forward. Face data that already exists, and anything that happens when a photo is locked or trashed, is mostly untouched. I didn't change any code.

I couldn't run any tests: the test commands needed approval in this session and weren't approved. Everything below comes from reading the code.

## PI4 – Locked Folder photos are still face-analysed

**1. Data flows**

| Path | Covered? |
|---|---|
| Queueing for detection (`asset-job.repository.ts:448`) | ✅ Locked photos are excluded, for both normal and forced runs |
| Detection (`person.service.ts:408`) | ✅ Locked photos are skipped before the ML call |
| Recognition / person assignment (`person.service.ts:595`) | ✅ Faces of locked photos are skipped |
| Being used as a match for other faces (`search.repository.ts:366-378`) | ❌ No visibility filter. Embeddings made before a photo was locked still match other faces across the whole cluster group |
| Sync to group members (`sync.repository.ts:503-512`, `getUpsertsV3`) | ❌ Face rows of locked photos still go to every member's phone |
| Feature photo of the owner's own person | ⚠️ Only new random picks are protected. A feature photo that already points to a locked photo stays |
| Faces read from photo metadata (`metadata.service.ts:932-1010`) | ❌ Face regions stored in a locked photo's metadata still create faces and become a person's feature photo (`faceAssetId`) |

**2. Existing data:** not handled. A photo analysed before it was locked keeps its face rows, its embeddings, its person and its feature photo. A forced re-run of recognition unassigns those faces from people, but the embeddings stay and are still matched and synced.

**3. State changes**
- **Lock:** `asset.service.ts:175` only removes the photo from albums. Nothing touches its faces.
- **Unlock:** works. The skipped photo still has `facesRecognizedAt = null`, so the next run picks it up.
- **Trash / delete:** unchanged (see PI5).

**4. Involved parties (DD.4.1):** this is not met. Face rows of locked photos still reach other members through sync and matching.

**5. Analysis (DD.3.1):** this is only met for photos that are locked *before* they are analysed. Embeddings created earlier are still used to match other people's faces.

**6. Side effects:** none harmful. Putting the filter in `streamForDetectFacesJob` instead of `assetsWithPreviews` was a good choice, because it doesn't affect smart search or OCR.

## PI5 – Another member's private face crop becomes your person thumbnail

**1. Data flows**
- **Random feature-photo pick:** ✅ `getRandomFace` (`person.repository.ts:958-970`) now only takes faces from the person owner's own photos that are on the timeline or archive and not in trash. Both callers pass the owner.
- **Thumbnail generation:** ❌ `getDataForThumbnailGenerationJob` (`person.repository.ts:559-581`) has no owner, visibility or trash check. Any feature photo that already points to another member's or a locked photo is cut again from that photo, for example on "regenerate all thumbnails".
- **User picks a feature photo** (`person.service.ts:274`): this needs `AssetRead` access, which already excludes other users' locked photos. Acceptable.

**2. Existing data:** only cleaned up when someone leaves or switches group. If Ann's "Carla" already shows a crop of Bob's photo when the fix is deployed, it stays as long as both are in the group. That is exactly the scenario described in the task.

**3. State changes**
- **Leave / accept:** ✅ Feature photos that cross between the leaving user and the remaining members are reset in both directions. The old thumbnail files are deleted and a new feature photo is picked. On accept, the check correctly runs against the *old* group, because `clusterGroupId` is only updated afterwards.
- **Lock or trash of the feature photo:** ❌ Nothing resets the person's feature photo.
- **Permanent delete:** ❌ (already broken before this change) `faceAssetId` becomes null through `ON DELETE SET NULL`, but `thumbnailPath` keeps the old crop. `media.service.ts:91` only regenerates people with `thumbnailPath = ''`, so the crop of the deleted photo outlives it.

**4. Involved parties and propagation (DD.4.1 / DD.3.2):** this is fixed for new picks and for leaving the group. It is not fixed for existing crossing thumbnails, for regenerated thumbnails, or for crops of deleted photos.

**5. Analysis (DD.3.1):** same gap as PI4. Bob's locked faces still pull Ann's new faces into groups.

**6. Side effects and tests**
- The two PI test files were not changed.
- In `person.service.spec.ts`, one existing expectation was updated to the new `getRandomFace` signature, which is legitimate. New unit and medium tests were added.
- Only crossing feature photos are reset, and new ones are picked automatically, so no user data is removed beyond that. One small unrelated blank-line deletion at `person.service.ts:456`.

## Findings

1. **`search.repository.ts:374-378`**: `searchFaces` still uses embeddings from locked photos to match other faces. Add `asset.visibility != Locked` to the CTE.
2. **`asset.service.ts:175`**: locking a photo leaves its face data in place. On a change to Locked, also:
   - remove its machine-learning faces and embeddings (`refreshFaces`), so a delete is synced to members;
   - reset `facesRecognizedAt`, so the photo is analysed again after unlock;
   - for every person whose `faceAssetId` points to that photo, clear it, delete the thumbnail file and call `createNewFeaturePhoto`.
3. **`sync.repository.ts:503-512`**: `AssetFaceSync.getUpsertsV3` sends face rows of locked photos to other members. Filter them out for anyone who isn't the owner, and send deletes when a photo becomes locked.
4. **No migration for existing data** (`person.repository.ts:958` and `cluster-group.service.ts:66/101` only handle new picks and group changes). Add a one-time migration or cleanup step. It should reset `faceAssetId` and `thumbnailPath`, delete the thumbnail file and pick a new feature photo for every person whose feature face is:
   - from a photo of another owner,
   - from a locked photo, or
   - from a photo in trash.

   Otherwise Ann still sees Bob's private crop after the update.
5. **`person.repository.ts:559-581`**: `getDataForThumbnailGenerationJob` will cut a crop from any photo. Add the same filters as `getRandomFace`: `asset.ownerId = person.ownerId`, Timeline/Archive only, `asset.deletedAt is null`.
6. **`metadata.service.ts:975` / `1010`**: face regions from a locked photo's metadata create people whose feature photo is that locked photo. Skip importing faces for locked photos, or at least don't use them as `faceAssetId`.
7. **Trash** (asset trash path) and **permanent delete** (`person.table.ts:74` together with `media.service.ts:91`): a feature photo isn't replaced when its photo is trashed, and the old crop stays after deletion. Call `createNewFeaturePhoto` and clear the thumbnail when this happens. The delete part was already broken before this change, but it is a DD.3.2 propagation issue.
8. **Minor:**
   - `cluster-group.service.ts:71/106`: the event is sent after the database has already changed. If deleting a thumbnail fails with anything other than "file not found", the leave or accept request returns an error even though it went through.
   - `person.service.ts:186-191`: in that case no new feature photo is picked. Use `Promise.allSettled`, or log the error instead of throwing.

**Changes needed:** items 1–6 should be fixed before this counts as complete for PI4/PI5. Items 7–8 are lower priority.
