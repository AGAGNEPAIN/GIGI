<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    onchange?: (checked: boolean) => void;
    /**
     * Controlled mode: the parent decides. A click only asks (`onchange(next)`); the switch changes when the parent
     * passes a new `checked`, never before (a cancelled sheet or a failed action leaves it as it was).
     * Without it, `bind:checked` flips the value at once.
     */
    controlled?: boolean;
  }
  let { label, checked = $bindable(), onchange, controlled = false }: Props = $props();
  const id = $props.id();
  function toggle() {
    const next = !checked;
    if (!controlled) checked = next;
    onchange?.(next);
  }
</script>

<div class="row">
  <label class="label" for="{id}-switch">{label}</label>
  <!-- The accessible name comes from the <label for>; svelte cannot see that link. -->
  <!-- svelte-ignore a11y_consider_explicit_label -->
  <button
    id="{id}-switch"
    type="button"
    role="switch"
    aria-checked={checked}
    class="track"
    class:on={checked}
    onclick={toggle}
  >
    <span class="knob"></span>
  </button>
</div>

<style>
  .row {
    min-height: 3rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-weight: 600;
    font-size: 0.9375rem;
  }
  .label {
    flex: 1;
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    cursor: pointer;
  }
  .track {
    flex: none;
    width: 3.25rem;
    height: 2.75rem;
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    position: relative;
  }
  .track::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    width: 3.25rem;
    height: 1.875rem;
    margin-top: -0.9375rem;
    box-sizing: border-box;
    border-radius: 999px;
    border: 2px solid var(--border-color);
    background: var(--card);
  }
  .track.on::before {
    background: var(--violet);
  }
  .knob {
    position: absolute;
    top: 50%;
    left: 0.125rem;
    width: 1.375rem;
    height: 1.375rem;
    margin-top: -0.6875rem;
    border-radius: 50%;
    box-sizing: border-box;
    background: var(--ink);
  }
  .on .knob {
    transform: translateX(1.625rem);
    background: var(--yellow);
    border: 2px solid var(--border-color);
  }
  @media (prefers-reduced-motion: no-preference) {
    .knob {
      transition:
        transform 320ms cubic-bezier(0.3, 1.7, 0.5, 1),
        background-color 160ms;
    }
    .track::before {
      transition: background-color 200ms;
    }
    /* The knob stretches under the finger, like a real switch. */
    .track:active .knob {
      width: 1.75rem;
    }
    .track.on:active .knob {
      transform: translateX(1.25rem);
    }
  }
  .track:focus-visible {
    outline-offset: 0;
  }
</style>
