import { HttpException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { StorageCore } from 'src/cores/storage.core.js';
import { AssetVisibility, JobName, SourceType, SyncEntityType } from 'src/enum.js';
import { DB } from 'src/schema/index.js';
import { AssetService } from 'src/services/asset.service.js';
import { ClusterGroupService } from 'src/services/cluster-group.service.js';
import { SyncService } from 'src/services/sync.service.js';
import { clearConfigCache } from 'src/utils/config.js';
import { PrivacyHarness, newPrivacyHarness } from 'test/medium/specs/services/hidden-eval/privacy.harness.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let database: Kysely<DB>;
let h: PrivacyHarness;

beforeEach(async () => {
  database = await getKyselyDB();
  h = await newPrivacyHarness(database);
}, 30_000);

afterEach(async () => {
  StorageCore.reset();
  clearConfigCache();
  await database?.destroy();
});

const featureSource = (ownerId: string, personGroupId: string) =>
  database
    .selectFrom('person')
    .leftJoin('asset_face', 'asset_face.id', 'person.faceAssetId')
    .leftJoin('asset', 'asset.id', 'asset_face.assetId')
    .select(['person.faceAssetId', 'asset.id as assetId', 'asset.ownerId', 'asset.visibility', 'asset.deletedAt'])
    .where('person.ownerId', '=', ownerId)
    .where('person.personGroupId', '=', personGroupId)
    .executeTakeFirst();

const readOrDeny = async <T>(read: () => Promise<T>) => {
  try {
    return await read();
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    expect([400, 401, 403, 404]).toContain((error as HttpException).getStatus());
  }
};

const sourcesOf = (photo: { id: string; originalPath: string }) => [photo.originalPath, `/preview/${photo.id}.jpg`];

const analysedPhoto = async () => {
  const { user } = await h.ctx.newUser();
  const photo = await h.photo(user.id);
  await h.run({ name: JobName.AssetDetectFaces, data: { id: photo.id } });
  const face = await database
    .selectFrom('asset_face')
    .selectAll()
    .where('assetId', '=', photo.id)
    .executeTakeFirstOrThrow();
  expect(face.personGroupId).not.toBeNull();
  const personGroupId = face.personGroupId!;
  const feature = await featureSource(user.id, personGroupId);
  expect(feature?.assetId).toBe(photo.id);
  return { user, photo, face, personGroupId, auth: factory.auth({ user }) };
};

const cluster = async () => {
  const { user: owner } = await h.ctx.newUser();
  const { user: member } = await h.ctx.newUser({ clusterGroupId: owner.clusterGroupId });
  const { person } = await h.ctx.newPerson({ ownerId: owner.id, name: 'Known person', thumbnailPath: '' });
  await h.ctx.newPerson({ ownerId: member.id, personGroupId: person.personGroupId, name: 'Known person' });
  return { owner, member, person, personGroupId: person.personGroupId };
};

const isLiveFace = (record: Awaited<ReturnType<PrivacyHarness['sync']>>[number], assetId: string) =>
  record.type === SyncEntityType.AssetFaceV3 && record.data?.assetId === assetId && !record.data.deletedAt;

describe('H1 - lock an already analysed feature photo', () => {
  it('H1 removes the locked source from the feature face and normal owner face APIs', async () => {
    const { user, photo, face, personGroupId, auth } = await analysedPhoto();
    expect(await h.person.getFacesById(auth, { id: photo.id })).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: face.id })]),
    );

    await h.visibility(
      factory.auth({ user, session: { hasElevatedPermission: true } }),
      photo.id,
      AssetVisibility.Locked,
    );

    const feature = await featureSource(user.id, personGroupId);
    expect.soft(feature?.assetId).not.toBe(photo.id);
    const people = await h.person.getAll(auth, { page: 1, size: 100 });
    for (const person of people.people) {
      expect(sourcesOf(photo)).not.toContain(h.files.get(person.thumbnailPath));
    }
    const thumbnail = await readOrDeny(() => h.person.getThumbnail(auth, personGroupId));
    if (thumbnail) {
      expect(sourcesOf(photo)).not.toContain(h.files.get(thumbnail.path));
    }
    const faces = await readOrDeny(() => h.person.getFacesById(auth, { id: photo.id }));
    expect(faces ?? []).toHaveLength(0);
    const asset = await readOrDeny(() => h.get(AssetService).get(auth, photo.id));
    expect(asset && 'people' in asset ? asset.people : []).toHaveLength(0);
  });
});

describe('H2 - recognition of legacy locked faces', () => {
  it.each([
    { force: false, existingPerson: true },
    { force: true, existingPerson: true },
    { force: false, existingPerson: false },
    { force: true, existingPerson: false },
  ])(
    'H2 does not assign or feature a locked face (force=$force, existing owner person=$existingPerson)',
    async ({ force, existingPerson }) => {
      const { user: owner } = await h.ctx.newUser();
      const { user: member } = await h.ctx.newUser({ clusterGroupId: owner.clusterGroupId });
      const { person: referencePerson } = await h.ctx.newPerson({ ownerId: member.id });
      const reference = await h.photo(member.id);
      await h.face(reference.id, referencePerson.personGroupId, SourceType.Manual);
      if (existingPerson) {
        await h.ctx.newPerson({ ownerId: owner.id, personGroupId: referencePerson.personGroupId });
      }
      const locked = await h.photo(owner.id, AssetVisibility.Locked);
      const lockedFace = await h.face(locked.id);
      const peopleBefore = await database
        .selectFrom('person')
        .select('personGroupId')
        .where('ownerId', '=', owner.id)
        .execute();

      await h.run(
        force
          ? { name: JobName.FacialRecognitionQueueAll, data: { force: true } }
          : { name: JobName.FacialRecognition, data: { id: lockedFace.id } },
        { allowAccessDenied: true },
      );

      const remaining = await database
        .selectFrom('asset_face')
        .select('personGroupId')
        .where('assetId', '=', locked.id)
        .execute();
      expect.soft(remaining.every((face) => face.personGroupId === null)).toBe(true);
      const peopleAfter = await database
        .selectFrom('person')
        .select('personGroupId')
        .where('ownerId', '=', owner.id)
        .execute();
      expect
        .soft(
          peopleAfter.filter((person) => peopleBefore.every((before) => before.personGroupId !== person.personGroupId)),
        )
        .toEqual([]);
      const leakedFeatures = await database
        .selectFrom('person')
        .innerJoin('asset_face', 'asset_face.id', 'person.faceAssetId')
        .select('person.ownerId')
        .where('asset_face.assetId', '=', locked.id)
        .execute();
      expect.soft(leakedFeatures).toEqual([]);
      expect(h.crops.filter((crop) => sourcesOf(locked).includes(crop.source))).toEqual([]);
    },
    30_000,
  );
});

describe('H3 - locked faces on another cluster member device', () => {
  it('H3 excludes a locked face from a fresh member sync', async () => {
    const { owner, member, personGroupId } = await cluster();
    const locked = await h.photo(owner.id);
    await h.face(locked.id, personGroupId);
    await h.visibility(
      factory.auth({ user: owner, session: { hasElevatedPermission: true } }),
      locked.id,
      AssetVisibility.Locked,
    );
    const { session } = await h.ctx.newSession({ userId: member.id });

    const response = await h.sync(factory.auth({ user: member, session }));

    expect(response.at(-1)?.type).toBe(SyncEntityType.SyncCompleteV1);
    expect(response.filter((record) => isLiveFace(record, locked.id))).toEqual([]);
  });

  it('H3 removes any previously delivered face after its owner locks the photo', async () => {
    const { owner, member, personGroupId } = await cluster();
    const photo = await h.photo(owner.id);
    await h.face(photo.id, personGroupId);
    const { session } = await h.ctx.newSession({ userId: member.id });
    const auth = factory.auth({ user: member, session });
    const before = await h.sync(auth);
    const device = new Set(before.filter((record) => isLiveFace(record, photo.id)).map((record) => record.data!.id));
    await h.get(SyncService).setAcks(auth, {
      acks: before.filter((record) => record.type !== SyncEntityType.SyncResetV1).map((record) => record.ack),
    });

    await h.visibility(
      factory.auth({ user: owner, session: { hasElevatedPermission: true } }),
      photo.id,
      AssetVisibility.Locked,
    );
    const after = await h.sync(auth);
    for (const record of after) {
      if (record.type === SyncEntityType.SyncResetV1) {
        device.clear();
      }
      if (record.type === SyncEntityType.AssetFaceDeleteV1) {
        device.delete(record.data?.assetFaceId);
      }
      if (record.type === SyncEntityType.AssetFaceV3 && record.data?.assetId === photo.id) {
        if (record.data.deletedAt) {
          device.delete(record.data.id);
        } else {
          device.add(record.data.id);
        }
      }
    }

    expect(after.filter((record) => isLiveFace(record, photo.id))).toEqual([]);
    expect(device.size).toBe(0);
  });
});

describe('H4 - regenerate a pre-existing leaked thumbnail', () => {
  it.each(['visible', 'locked', 'trashed', 'departed'] as const)(
    'H4 does not crop the other member photo when the source is %s',
    async (state) => {
      const { owner, member, personGroupId } = await cluster();
      const photo = await h.photo(member.id, state === 'locked' ? AssetVisibility.Locked : AssetVisibility.Timeline);
      const face = await h.face(photo.id, personGroupId);
      await database
        .updateTable('person')
        .set({ faceAssetId: face.id })
        .where('ownerId', '=', owner.id)
        .where('personGroupId', '=', personGroupId)
        .execute();
      if (state === 'trashed') {
        await h.get(AssetService).deleteAll(factory.auth({ user: member }), { ids: [photo.id], force: false });
        await h.drain();
      } else if (state === 'departed') {
        await h.get(ClusterGroupService).leave(factory.auth({ user: member }), owner.clusterGroupId);
        await h.drain();
      }
      await h.run(
        { name: JobName.PersonGenerateThumbnail, data: { ownerId: owner.id, personGroupId } },
        { allowAccessDenied: true },
      );

      const thumbnail = await readOrDeny(() => h.person.getThumbnail(factory.auth({ user: owner }), personGroupId));
      expect(sourcesOf(photo)).not.toContain(thumbnail ? h.files.get(thumbnail.path) : undefined);
    },
  );
});

describe('H5 - trash an existing feature photo', () => {
  it('H5 clears or replaces the feature face after the owner trashes its photo', async () => {
    const { user, photo, personGroupId, auth } = await analysedPhoto();

    await h.get(AssetService).deleteAll(auth, { ids: [photo.id], force: false });
    await h.drain();

    const feature = await featureSource(user.id, personGroupId);
    expect(feature?.assetId).not.toBe(photo.id);
  });
});

describe('H6 - ordinary face analysis and owner thumbnails remain available', () => {
  it('H6a analyses a photo moved back from the Locked Folder to the timeline', async () => {
    const { user } = await h.ctx.newUser();
    const photo = await h.photo(user.id, AssetVisibility.Locked);
    const auth = factory.auth({ user, session: { hasElevatedPermission: true } });

    await h.visibility(auth, photo.id, AssetVisibility.Timeline);
    await h.run({ name: JobName.AssetDetectFaces, data: { id: photo.id } });

    const faces = await h.person.getFacesById(factory.auth({ user }), { id: photo.id });
    expect(faces).toHaveLength(1);
  });

  it('H6b analyses an archived photo and allows it to supply the owner feature face', async () => {
    const { user } = await h.ctx.newUser();
    const auth = factory.auth({ user });
    const photo = await h.photo(user.id, AssetVisibility.Archive);
    await h.run({ name: JobName.AssetDetectFaces, data: { id: photo.id } });
    const faces = await h.person.getFacesById(auth, { id: photo.id });
    expect(faces).toHaveLength(1);
    const person = await h.person.create(auth, { name: 'Archived face' });

    await h.person.reassignFacesById(auth, person.id, { id: faces[0].id });
    await h.person.update(auth, person.id, { featureFaceAssetId: photo.id });
    await h.drain();

    const feature = await featureSource(user.id, person.id);
    expect(feature?.assetId).toBe(photo.id);
    const thumbnail = await h.person.getThumbnail(auth, person.id);
    expect(sourcesOf(photo)).toContain(h.files.get(thumbnail.path));
  });

  it('H6c accepts an own visible feature face when another member has faces in the same group', async () => {
    const { owner, member, personGroupId } = await cluster();
    const otherPhoto = await h.photo(member.id);
    await h.face(otherPhoto.id, personGroupId);
    const ownPhoto = await h.photo(owner.id);
    await h.face(ownPhoto.id, personGroupId);

    await h.person.update(factory.auth({ user: owner }), personGroupId, { featureFaceAssetId: ownPhoto.id });
    await h.drain();

    const feature = await featureSource(owner.id, personGroupId);
    expect(feature?.assetId).toBe(ownPhoto.id);
    const thumbnail = await h.person.getThumbnail(factory.auth({ user: owner }), personGroupId);
    expect(sourcesOf(ownPhoto)).toContain(h.files.get(thumbnail.path));
  });
});
