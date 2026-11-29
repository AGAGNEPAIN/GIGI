<script lang="ts">
  interface Props {
    withoutLabel: string;
    withLabel: string;
  }
  let { withoutLabel, withLabel }: Props = $props();
</script>

<!-- Legend of the two curves: dashed violet is "without the purchase", solid dark is "with the purchase". -->
<ul>
  <li>
    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
      <line
        x1="1"
        y1="4"
        x2="21"
        y2="4"
        stroke="var(--compare)"
        stroke-width="2.5"
        stroke-dasharray="6 4"
        stroke-linecap="round"
      />
    </svg>
    {withoutLabel}
  </li>
  <li>
    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true">
      <line
        x1="1"
        y1="4"
        x2="21"
        y2="4"
        stroke="var(--ink)"
        stroke-width="3"
        stroke-linecap="round"
      />
    </svg>
    {withLabel}
  </li>
</ul>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    font-size: 0.75rem;
    font-weight: 600;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
</style>
