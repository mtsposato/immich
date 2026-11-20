<script lang="ts">
  import { queryClient } from '#lib/queries/client.ts';
  import { TooltipProvider } from '@immich/ui';
  import { QueryClientProvider } from '@tanstack/svelte-query';
  import type { ComponentProps } from 'svelte';
  import PersonSidePanel from './PersonSidePanel.svelte';

  let props: ComponentProps<typeof PersonSidePanel> = $props();
</script>

<QueryClientProvider client={queryClient}>
  <TooltipProvider>
    <PersonSidePanel {...props} />
  </TooltipProvider>
</QueryClientProvider>
