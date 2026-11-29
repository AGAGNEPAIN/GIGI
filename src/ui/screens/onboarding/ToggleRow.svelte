<script lang="ts">
  interface Props {
    label: string;
    /** "800 € · le 5", or "À renseigner" when not filled in yet. */
    detail: string;
    checked: boolean;
    muted?: boolean;
    first?: boolean;
    /** The checkbox was ticked or cleared. */
    ontoggle: (checked: boolean) => void;
    /** The text was tapped: edit the amounts (or fill them in). */
    onedit: () => void;
  }
  let { label, detail, checked, muted = false, first = false, ontoggle, onedit }: Props = $props();
</script>

<div class="row" class:first>
  <label class="box" data-target>
    <input
      type="checkbox"
      {checked}
      aria-label={label}
      onchange={(e) => ontoggle(e.currentTarget.checked)}
    />
  </label>
  <button type="button" class="main" onclick={onedit}>
    <span class="label">{label}</span>
    <span class="detail" class:muted>{detail}</span>
  </button>
</div>

<style>
  .row {
    display: flex;
    align-items: stretch;
    min-height: 3.125rem;
    border-top: 2px solid var(--separator);
  }
  .first {
    border-top: 0;
  }
  .box {
    flex: none;
    width: 3.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  input {
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
    accent-color: var(--violet);
    /* The mockups' native checkbox stays light in dark mode too. */
    color-scheme: light;
  }
  .main {
    flex: 1;
    min-width: 0;
    min-height: 3.125rem;
    border: 0;
    background: transparent;
    color: var(--ink);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0 1rem 0 0;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  .label {
    flex: 1;
    min-width: 0;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .detail {
    font-size: 0.9375rem;
    font-weight: 700;
    text-align: right;
  }
  .muted {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
