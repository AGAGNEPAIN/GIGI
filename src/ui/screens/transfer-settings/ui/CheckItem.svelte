<script lang="ts">
  interface Props {
    label: string;
    /** Second line under the label ("950 € · le 5", "40 € par mois"). */
    detail: string;
    checked: boolean;
    first?: boolean;
    onchange: (checked: boolean) => void;
  }
  let { label, detail, checked, first = false, onchange }: Props = $props();
</script>

<!-- A checklist row of the form screens: the box, then the name with its detail under it. -->
<label class:first>
  <input
    type="checkbox"
    {checked}
    onchange={(e) => onchange((e.currentTarget as HTMLInputElement).checked)}
  />
  <span class="text">
    {label}
    <span class="detail">{detail}</span>
  </span>
</label>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    min-height: 4.25rem;
    padding: 0.375rem 1rem;
    border-top: 2px solid var(--separator);
    cursor: pointer;
  }
  /* In the mockup the separator is added to the 54 px of the row and its 6 px paddings. */
  label.first {
    min-height: 4.125rem;
    border-top: 0;
  }
  input {
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
    accent-color: var(--violet);
    /* The mockups draw the native box in its light form in dark mode too. */
    color-scheme: light;
    flex: none;
  }
  .text {
    flex: 1;
    min-width: 0;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .detail {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
