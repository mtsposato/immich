import { factory } from '#test/unit/factories.ts';
import { test } from '#test/unit/fixtures.ts';
import { AssetTypeEnum } from '@immich/sdk';
import { expect, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import PersonSidePanelTest from './PersonSidePanelTest.svelte';

test.for([false, true])(
  'warns before deletion and respects confirmation (%s)',
  async (confirmed, { data, api, settle }) => {
    const asset = factory.asset();
    const person = factory.person({ name: 'Alice' });
    const face = factory.face({ person });
    data.addAssets(asset);
    data.addFaces(asset.id, face);

    await render(PersonSidePanelTest, {
      assetId: asset.id,
      assetType: AssetTypeEnum.Image,
      onClose: vi.fn(),
      onRefresh: vi.fn(),
    });
    await page.getByRole('button', { name: 'delete_face', exact: true }).click();
    const dialog = page.getByRole('dialog');
    try {
      await expect.element(dialog.getByText('delete_face_biometric_info'), { timeout: 1000 }).toBeVisible();
      await expect.element(dialog.getByText('confirm_delete_face')).toBeVisible();
      expect(api.deleteFace).not.toHaveBeenCalled();
      await dialog.getByRole('button', { name: confirmed ? 'delete' : 'cancel', exact: true }).click();
      await settle();

      if (confirmed) {
        expect(api.deleteFace).toHaveBeenCalledWith({ params: { id: face.id }, body: { force: false } });
        expect(data.getFaces(asset.id)).toEqual([]);
        await expect.element(page.getByText('Alice', { exact: true })).not.toBeInTheDocument();
      } else {
        expect(api.deleteFace).not.toHaveBeenCalled();
        expect(data.getFaces(asset.id)).toEqual([face]);
      }
    } finally {
      const cancel = dialog.getByRole('button', { name: 'cancel', exact: true });
      if (cancel.elements().length > 0) {
        await cancel.click();
      }
    }
  },
);
