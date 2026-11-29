<script lang="ts">
  interface Props {
    /** Accessible name ("Activer Déménagement"). */
    label: string;
    checked: boolean;
    disabled?: boolean;
    onchange: (checked: boolean) => void;
  }
  let { label, checked, disabled = false, onchange }: Props = $props();
</script>

<!-- Switch for rows whose text is a separate button (events list). Same look as the Toggle component. -->
<button
  type="button"
  role="switch"
  aria-checked={checked}
  aria-label={label}
  {disabled}
  class="track"
  class:on={checked}
  onclick={() => onchange(!checked)}
>
  <span class="knob"></span>
</button>

<style>
  .track {
    flex: none;
    width: 3.25rem;
    height: 2.75rem;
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
    background: #c9bdfb;
    border: 2px solid var(--border-color);
  }
  .on .knob {
    left: auto;
    right: 0.125rem;
    background: var(--yellow);
    border: 2px solid var(--border-color);
  }
</style>
