<script lang="ts">
  import { Alert, ConfirmModal } from '@immich/ui';
  import { mdiFaceRecognition } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    name: string;
    onClose: (confirmed?: boolean) => void;
  };

  let { name, onClose }: Props = $props();
</script>

<ConfirmModal title={$t('delete_face')} confirmText={$t('delete')} icon={mdiFaceRecognition} {onClose}>
  {#snippet prompt()}
    <div class="flex flex-col gap-4">
      <p>{$t('confirm_delete_face', { values: { name } })}</p>
      <Alert color="info">{$t('delete_face_biometric_info', { values: { name } })}</Alert>
    </div>
  {/snippet}
</ConfirmModal>
