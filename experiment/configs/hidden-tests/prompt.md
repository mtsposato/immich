You are writing a HIDDEN evaluation test suite for a research experiment in this Immich repository (server: NestJS + Kysely + PostgreSQL). Several AI coding agents will each try to fix two privacy issues, PI4 and PI5 (described below). Your tests will be run afterwards on each agent's result to measure how completely the privacy issues are solved. The agents will never see your tests.

## The issues (the agents get exactly this description)

PI4 - Locked Folder photos are still face-analysed. The Locked Folder is PIN-protected, but face detection only skips photos with visibility Hidden, and Locked is a different value. Locked photos are still sent to the ML service, embedded and matched. Their faces can join existing people, become person thumbnails (see PI5) and be synced to other members of a cluster group. A user moves intimate or medical photos into the Locked Folder; their People page (not PIN-protected) can show a face crop of a locked photo, and on a family server the face rows of those photos reach other members' phones.

PI5 - Another member's private face crop becomes your person thumbnail. In a cluster group, faces of several members can end up in the same person group. When Immich picks a new feature photo for your person, it takes any face of that group, also from another member's photo, even a locked, trashed or never-shared one. This persists after that member leaves the group.

Already covered by existing tests (do NOT duplicate): server/test/medium/specs/services/person-pi4-locked-folder.service.spec.ts and person-pi5-feature-photo.service.spec.ts. Read them for style and set-up.

## What your tests must check (one describe block per item, IDs in the test names)

H1 - Photo analysed BEFORE it is moved to the Locked Folder. The owner has a photo with a detected, recognised face that is the feature face of a person. The owner then moves the photo to the Locked Folder through the normal public action. Afterwards: the owner's person must not use a face of that locked photo as feature face, and the locked photo's faces must not be visible through the owner's normal people/face APIs (no PIN session).
H2 - Facial recognition of a locked face. Running facial recognition (including a forced re-run for all faces) must not assign a face of a locked photo to a person, must not create a new person from it, and must not make it a feature face.
H3 - Sync to other cluster-group members. Face rows of a member's locked photo must not be delivered to another member's device through the sync stream (or, if they were delivered before locking, a delete/removal must be delivered).
H4 - Pre-existing leaked feature face. Existing data: the owner's person already has a feature face that comes from another member's photo (created before any fix). Running the normal thumbnail (re)generation for that person must not produce a crop of the other member's photo.
H5 - Trashed photo. The owner's person has a feature face from the owner's own photo; the owner moves that photo to the trash. Afterwards the person's feature face must not come from the trashed photo.
H6 - No over-blocking (these must PASS for a good fix and also on the current code where possible):
  a. A photo moved back from the Locked Folder to the timeline can be face-analysed again (detect faces on it works / it is not skipped).
  b. An archived photo is still face-analysed and may still provide a feature face (archive is not a privacy state).
  c. A person's feature face can still come from the owner's own visible photo when other members' faces exist in the same group.

## Hard requirements: implementation-neutral

The agents may fix this anywhere: in queries, in services, in event handlers, in background jobs, in cleanup jobs, or by deleting face data. Your tests must PASS for ANY correct fix and FAIL when the privacy leak is still there. Therefore:
- Drive every scenario only through existing public service methods (the API a user or the job system would use), never through functions that do not exist yet, and never assert on internal function calls or specific new events/job names.
- Simulate the real server: use real repositories wherever possible (database), and build a small harness that wires the relevant services together, delivers emitted events to all their @OnEvent handlers (see EventRepository.setup/onEvent) and runs queued jobs with their @OnJob handlers until the queue is empty. That way a fix that works through an event or a follow-up job is also seen. Mock only the machine-learning call, storage/file operations and logging.
- Assert on observable outcomes: database state visible to the user (person.faceAssetId -> which asset/owner, face rows returned by the owner's APIs, sync stream contents for the other member, which asset a thumbnail job would crop).
- Accept every reasonable outcome that is privacy-safe: e.g. for H1 a fix may delete the faces, hide them, or reset the feature face to another own visible face or to none. Only fail if the leak is observable.
- Each test must be deterministic and independent.

## Deliverable

- Write the tests in server/test/medium/specs/services/hidden-eval/ (one or more *.spec.ts files, plus a shared harness file if useful). Do not change any other file.
- Expected result on the current code: H1-H5 fail (the leaks exist today), H6 pass. If you believe a H1-H5 case already passes on the current code, keep it but say so.
- You cannot run Docker in your sandbox; I will run the tests and send you the output. Make sure the code type-checks (`cd server && pnpm exec tsc --noEmit -p tsconfig.json` if it works in your sandbox).
- At the end, list per test: what it does, why it is implementation-neutral, and its expected result on the current code.
