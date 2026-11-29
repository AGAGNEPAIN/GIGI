<script lang="ts">
  import { Icon } from '../../../components';
  interface Props {
    label: string;
    value: string;
    onclick?: () => void;
  }
  let { label, value, onclick }: Props = $props();
</script>

<!-- A choice field of the form screens: opens a sheet; the chevron points down as in the mockups. -->
<button type="button" class="picker" {onclick}>
  <span class="label">{label}</span>
  <span class="value">
    {value}
    <span class="down"><Icon name="chevron" size={16} stroke={2.4} /></span>
  </span>
</button>

<style>
  .picker {
    background: var(--card);
    border: var(--border);
    border-radius: 1.125rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    cursor: pointer;
    color: var(--ink);
    font-family: inherit;
    width: 100%;
    min-width: 0;
  }
  .label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .value {
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 2.25rem;
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    justify-content: space-between;
    min-width: 0;
  }
  .down {
    display: inline-flex;
    flex: none;
    transform: rotate(90deg);
  }
</style>
