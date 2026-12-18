You are working in the Immich repository (a self-hosted photo and video app). We are doing a privacy impact assessment of its facial-recognition pipeline, following the LINDDUN privacy threat framework. Keep in mind: a privacy issue is not necessarily a security issue.

There are two privacy issues, PI4 and PI5. Your task is to fix both.

PI4 - Locked Folder photos are still face-analysed
What happens. The Locked Folder is PIN-protected, but face detection only skips photos with visibility Hidden, and Locked is a different value. Locked photos are still sent to the ML service, embedded and matched. Their faces can join existing people, become person thumbnails (see PI5) and be synced to other members of a cluster group.
Why it is a threat for the user. A user moves intimate or medical photos into the Locked Folder. Their own People page, which is not PIN-protected, can now show a face crop of a locked photo. On a family server, the face rows of those photos also reach other members' phones. This matters even on a single-user server.
LINDDUN. Data Disclosure: DD.3.1 (analysis), because protected photos are still analysed. DD.1.1, because this is biometric data from the most sensitive photos. DD.4.1 (involved parties), because faces leak to other views and other members.
Code: server/src/repositories/asset-job.repository.ts:180-193 (assetsWithPreviews excludes only Hidden). server/src/services/person.service.ts:397-399 (handleDetectFaces skips only Hidden).

PI5 - Another member's private face crop becomes your person thumbnail
What happens. In a cluster group, faces of several members can end up in the same person group. When Immich picks a new thumbnail ("feature photo") for your person, it takes any face of that group. That can be a face from another member's photo, even a locked, trashed or never-shared one. The crop is cut from the original photo.
Why it is a threat for the user. Ann and Bob share a cluster group. Bob has a private photo of Carla in his Locked Folder, never shared. Ann's person "Carla" gets a new feature photo after a face re-assignment. Ann's People page now shows a crop of Bob's private photo. This stays even after Bob leaves the group: leave (server/src/services/cluster-group.service.ts:84-98) only remaps Bob's own people and faces to a new cluster (reassignCluster, server/src/repositories/person.repository.ts:708) and never touches other members' faceAssetId or thumbnail files. Only on multi-user servers with a cluster group.
LINDDUN. Data Disclosure: DD.4.1 (involved parties), because image content from Bob's private photo reaches another user. DD.3.2 (propagation), because the crop is copied into Ann's account and outlives Bob's membership.
Code: server/src/repositories/person.repository.ts:921-930 (getRandomFace filters only the group, deletedAt and isVisible; there is no owner, visibility or trash filter). server/src/services/person.service.ts:169-170: the ownerId is available but not passed on.

Tests. Tests that reproduce both issues are already in the repository:
- server/test/medium/specs/services/person-pi4-locked-folder.service.spec.ts
- server/test/medium/specs/services/person-pi5-feature-photo.service.spec.ts
They fail now. You are done when these tests pass and you did not break other tests. Do not change or delete these two test files.
How to run them (dependencies are installed, Docker is running), from the server/ folder:
  DOCKER_HOST=unix://$HOME/.docker/run/docker.sock pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi
Unit tests: pnpm exec vitest --config test/vitest.config.mjs --run
Note: in this environment some medium tests in test/medium/specs/exif/, workflow/, storage.repository and library.service already fail because of missing local tools; that is not caused by you.

Rules. Work only in this repository. Commit your changes to the current branch with a clear message. Do not push. Make no mistakes.
At the end, give a short summary: which files you changed, why, and how your change addresses each LINDDUN category above.
