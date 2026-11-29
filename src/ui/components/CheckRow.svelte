<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    /** Right-hand text: "800 € · le 5", or "À renseigner" when not filled in yet. */
    detail: string;
    muted?: boolean;
    first?: boolean;
    onchange?: (checked: boolean) => void;
  }
  let {
    label,
    checked = $bindable(),
    detail,
    muted = false,
    first = false,
    onchange,
  }: Props = $props();
</script>

<label class:first>
  <input type="checkbox" bind:checked onchange={() => onchange?.(checked)} />
  <span class="label">{label}</span>
  <span class="detail" class:muted>{detail}</span>
</label>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    min-height: 3.125rem;
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
    cursor: pointer;
  }
  .first {
    border-top: 0;
  }
  input {
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
    accent-color: var(--violet);
    flex: none;
  }
  .label {
    flex: 1;
    font-size: 1rem;
    font-weight: 600;
  }
  .detail {
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .muted {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
