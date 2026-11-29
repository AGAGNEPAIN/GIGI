<script lang="ts">
  import type { ItemType } from '../../../engine';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import FormHeader from './FormHeader.svelte';
  import { cancelTarget, prefillQuery } from './item-form-model';
  import { mt } from './t';

  // The icon drawings and tints of the mockup: one per type.
  const types: { type: ItemType; paths: string[] }[] = [
    { type: 'recurring', paths: ['M20 12a8 8 0 11-3-6.2M20 4v5h-5'] },
    { type: 'one-off', paths: ['M4 10h16M9 3v4M15 3v4'] },
    { type: 'variable', paths: ['M3 15c3-8 6-8 9 0s6 8 9 0'] },
    { type: 'savings', paths: ['M4 11h16v9H4zM8 11V8a4 4 0 018 0v3', 'M12 15v2'] },
  ];
  const pathOf: Record<ItemType, string> = {
    recurring: '/items/new/recurring',
    'one-off': '/items/new/one-off',
    variable: '/items/new/variable',
    savings: '/items/new/savings',
  };
</script>

<ScreenFrame screen="NewItem" top={0} gap={0.75}>
  <FormHeader
    backLabel={mt('new.cancel')}
    title={mt('new.title')}
    onback={() => router.go(cancelTarget(router.query))}
  />
  <h1>{mt('new.heading')}</h1>
  <div class="list">
    {#each types as { type, paths } (type)}
      <button type="button" onclick={() => router.go(pathOf[type] + prefillQuery(router.query))}>
        <span class="icon {type}">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            {#if type === 'one-off'}<rect x="4" y="5" width="16" height="15" rx="2" />{/if}
            {#each paths as d (d)}<path {d} />{/each}
          </svg>
        </span>
        <span class="text">
          <span class="name">{mt(`type.${type}`)}</span>
          <span class="hint">{mt(`type.${type}.hint`)}</span>
        </span>
      </button>
    {/each}
  </div>
</ScreenFrame>

<style>
  h1 {
    margin: -0.125rem 0 0;
    font-size: 1.625rem;
    line-height: 2.125rem;
    letter-spacing: -0.02em;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  button {
    width: 100%;
    min-height: 5.75rem;
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0.75rem 0.875rem;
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
    box-sizing: content-box;
    width: 3rem;
    height: 3rem;
    border: 2px solid var(--border-color);
    border-radius: 0.875rem;
    color: var(--on-accent);
    display: grid;
    place-items: center;
  }
  .icon.recurring {
    background: var(--yellow);
  }
  .icon.one-off {
    background: var(--coral-light);
  }
  .icon.variable {
    background: var(--violet-light);
  }
  .icon.savings {
    background: var(--mint);
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .name {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .hint {
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.3;
    color: var(--text-secondary);
  }
</style>
