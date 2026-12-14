<script lang="ts">
  import { cue } from '../feedback';
  import Icon from './Icon.svelte';
  export type KeypadKey =
    | { type: 'digit'; digit: string }
    | { type: 'minus' }
    | { type: 'decimal' }
    | { type: 'backspace' };
  interface Props {
    /** The minus key shows only when this is given (a PIN pad has none: an empty cell keeps its place). */
    minusLabel?: string;
    backspaceLabel: string;
    /** When set, a decimal key is added (the mockup keypad has none: whole amounts only). */
    decimalLabel?: string;
    onpress: (key: KeypadKey) => void;
  }
  let { minusLabel, backspaceLabel, decimalLabel, onpress }: Props = $props();
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  /** Each key has its own note (the digits climb the scale); the global tap sound stays out (`data-cue`). */
  function press(key: KeypadKey): void {
    if (key.type === 'digit') cue('key', Number(key.digit));
    else if (key.type === 'backspace') cue('back');
    else cue('tap');
    onpress(key);
  }
</script>

<div class="keypad" data-cue="none" class:wide={decimalLabel !== undefined}>
  {#each digits as d (d)}
    <button type="button" onclick={() => press({ type: 'digit', digit: d })}>{d}</button>
  {/each}
  {#if minusLabel !== undefined}
    <button
      type="button"
      class="minus"
      aria-label={minusLabel}
      onclick={() => press({ type: 'minus' })}
    >
      −
    </button>
  {:else}
    <span class="gap" aria-hidden="true"></span>
  {/if}
  <button type="button" onclick={() => press({ type: 'digit', digit: '0' })}>0</button>
  {#if decimalLabel !== undefined}<button
      type="button"
      class="decimal"
      aria-label={decimalLabel}
      onclick={() => press({ type: 'decimal' })}
    >
      ,
    </button>{/if}
  <button
    type="button"
    class="back"
    aria-label={backspaceLabel}
    onclick={() => press({ type: 'backspace' })}
  >
    <Icon name="backspace" size={26} />
  </button>
</div>

<style>
  .keypad {
    background: var(--surface-2);
    border-top: var(--border);
    padding: 10px 10px 22px;
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 8px;
  }
  button {
    grid-column: span 4;
    min-height: 3.25rem;
    border: 2px solid var(--border-color);
    border-radius: 14px;
    background: var(--card);
    font-family: inherit;
    font-size: 1.5rem;
    font-weight: 600;
    color: var(--ink);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .wide .minus,
  .wide .back,
  .wide .decimal,
  .wide .minus + button {
    grid-column: span 3;
  }
  .gap {
    grid-column: span 4;
  }
  .minus {
    background: var(--yellow);
    color: var(--on-accent);
    font-size: 1.625rem;
    font-weight: 700;
  }
  .back {
    background: var(--coral-light);
    color: var(--on-accent);
  }
</style>
