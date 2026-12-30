<script lang="ts">
  import { Banner } from '../components';
  import { t } from '../i18n/index.svelte';
  import { getSync } from './sync.svelte';
  import SyncSheet from './SyncSheet.svelte';

  const sync = getSync();
  let open = $state(false);
</script>

<!-- On the home screen, only when the sync waits for the user. -->
{#if sync.needsUser}
  <Banner
    tone="warning"
    actionLabel={t(`sync.notice.${sync.status}.action`)}
    onaction={() => (open = true)}
  >
    {t(`sync.notice.${sync.status}`)}
  </Banner>
{/if}
<SyncSheet {open} onclose={() => (open = false)} />
