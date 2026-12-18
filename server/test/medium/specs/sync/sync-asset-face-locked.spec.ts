import { Kysely } from 'kysely';
import { AssetVisibility, SyncEntityType, SyncRequestType } from 'src/enum.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { DB } from 'src/schema/index.js';
import { SyncTestContext } from 'test/medium.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const setup = async () => {
  const ctx = new SyncTestContext(defaultDatabase);
  const { auth, user } = await ctx.newSyncAuthUser();
  return { auth, user, ctx };
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
});

describe('locked faces in a cluster group', () => {
  it("does not sync a face of another member's locked photo", async () => {
    const { auth, user, ctx } = await setup();
    const { user: bob } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
    const { asset } = await ctx.newAsset({ ownerId: bob.id, visibility: AssetVisibility.Locked });
    await ctx.newAssetFace({ assetId: asset.id });

    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
  });

  it('removes an already synced face from other members when the photo is locked, and restores it on unlock', async () => {
    const { auth, user, ctx } = await setup();
    const { user: bob } = await ctx.newUser({ clusterGroupId: user.clusterGroupId });
    const { asset } = await ctx.newAsset({ ownerId: bob.id });
    const { assetFace } = await ctx.newAssetFace({ assetId: asset.id });

    const initial = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    expect(initial).toEqual([
      expect.objectContaining({ type: SyncEntityType.AssetFaceV3 }),
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
    await ctx.syncAckAll(auth, initial);

    await ctx.get(AssetRepository).update({ id: asset.id, visibility: AssetVisibility.Locked });

    const afterLock = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    expect(afterLock).toEqual([
      { ack: expect.any(String), data: { assetFaceId: assetFace.id }, type: SyncEntityType.AssetFaceDeleteV1 },
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
    await ctx.syncAckAll(auth, afterLock);

    await ctx.get(AssetRepository).update({ id: asset.id, visibility: AssetVisibility.Timeline });

    const afterUnlock = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    expect(afterUnlock).toEqual([
      expect.objectContaining({
        type: SyncEntityType.AssetFaceV3,
        data: expect.objectContaining({ id: assetFace.id }),
      }),
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
  });

  it('keeps syncing the face of a locked photo to its owner', async () => {
    const { auth, user, ctx } = await setup();
    const { asset } = await ctx.newAsset({ ownerId: user.id });
    const { assetFace } = await ctx.newAssetFace({ assetId: asset.id });

    const initial = await ctx.syncStream(auth, [SyncRequestType.AssetFacesV3]);
    await ctx.syncAckAll(auth, initial);

    await ctx.get(AssetRepository).update({ id: asset.id, visibility: AssetVisibility.Locked });

    await ctx.assertSyncIsComplete(auth, [SyncRequestType.AssetFacesV3]);
    await expect(ctx.syncStream(auth, [SyncRequestType.AssetFacesV3], true)).resolves.toEqual([
      expect.objectContaining({
        type: SyncEntityType.AssetFaceV3,
        data: expect.objectContaining({ id: assetFace.id }),
      }),
      expect.objectContaining({ type: SyncEntityType.SyncCompleteV1 }),
    ]);
  });
});
