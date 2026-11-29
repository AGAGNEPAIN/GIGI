<script lang="ts">
  import { onMount } from 'svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import type { LockSetup } from '../../../tauri/native';
  import { getSession } from '../onboarding/session.svelte';
  import PinSetup from './PinSetup.svelte';

  /**
   * The code step of the first launch, reached from "Verrouillage". It only collects: the hashed PIN (and the
   * biometric credential id) go into the draft; the lock itself is switched on when the onboarding is finished.
   */
  const session = getSession();
  onMount(() => session.enter('lock'));

  async function collected(setup: LockSetup): Promise<void> {
    session.change((s) => ({ ...s, lockSetup: setup }));
    await session.next('lock');
  }
</script>

<PinSetup
  screen="LockPinSetup"
  biometric={session.state.lock === 'biometric' ? 'chosen' : 'none'}
  backLabel={t('common.back')}
  onback={() => router.go('/onboarding/lock')}
  oncomplete={collected}
/>
