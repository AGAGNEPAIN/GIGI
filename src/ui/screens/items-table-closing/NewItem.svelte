<script lang="ts">
  import type { ItemType } from '../../../engine';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Icon } from '../../components';
  import type { IconName } from '../../components/Icon.svelte';
  import FormHeader from './FormHeader.svelte';
  import Main from './Main.svelte';
  import { cancelTarget, prefillQuery } from './item-form-model';
  import { mt } from './t';

  const types: { type: ItemType; icon: IconName }[] = [
    { type: 'recurring', icon: 'calendar' },
    { type: 'one-off', icon: 'check' },
    { type: 'variable', icon: 'sliders' },
    { type: 'savings', icon: 'lock' },
  ];
  const pathOf: Record<ItemType, string> = {
    recurring: '/items/new/recurring',
    'one-off': '/items/new/one-off',
    variable: '/items/new/variable',
    savings: '/items/new/savings',
  };
</script>

<ScreenFrame screen="NewItem">
  <Main>
    <FormHeader
      backLabel={mt('new.cancel')}
      title={mt('new.title')}
      onback={() => router.go(cancelTarget(router.query))}
    />
    <h1>{mt('new.heading')}</h1>
    <div class="list">
      {#each types as { type, icon } (type)}
        <button type="button" onclick={() => router.go(pathOf[type] + prefillQuery(router.query))}>
          <span class="icon"><Icon name={icon} size={24} /></span>
          <span class="text">
            <span class="name">{mt(`type.${type}`)}</span>
            <span class="hint">{mt(`type.${type}.hint`)}</span>
          </span>
        </button>
      {/each}
    </div>
  </Main>
</ScreenFrame>

<style>
  h1 {
    margin: 0.25rem 0 0.25rem;
    font-size: 1.625rem;
    line-height: 2rem;
    letter-spacing: -0.02em;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  button {
    width: 100%;
    min-height: 4.5rem;
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0.625rem 0.875rem;
    background: var(--card);
    color: var(--ink);
    border: var(--border);
    border-radius: 1.25rem;
    box-shadow: var(--shadow-4);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  .icon {
    flex: none;
    width: 3rem;
    height: 3rem;
    border: var(--border);
    border-radius: 0.875rem;
    background: var(--yellow);
    color: var(--on-accent);
    display: grid;
    place-items: center;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .hint {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
