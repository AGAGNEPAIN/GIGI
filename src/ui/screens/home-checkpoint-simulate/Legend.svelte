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
    <svg width="22" height="6" aria-hidden="true">
      <line
        x1="0"
        y1="3"
        x2="22"
        y2="3"
        stroke="var(--compare)"
        stroke-width="2.5"
        stroke-dasharray="5 3"
      />
    </svg>
    {withoutLabel}
  </li>
  <li>
    <svg width="22" height="6" aria-hidden="true">
      <line x1="0" y1="3" x2="22" y2="3" stroke="var(--ink)" stroke-width="3.5" />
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
