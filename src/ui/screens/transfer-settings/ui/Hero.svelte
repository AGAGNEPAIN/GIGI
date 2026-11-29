<script lang="ts">
  interface Props {
    title: string;
    subtitle?: string;
  }
  let { title, subtitle }: Props = $props();
</script>

<div class="hero">
  <h1>{title}</h1>
  {#if subtitle}<p>{subtitle}</p>{/if}
</div>

<style>
  .hero {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    line-height: 1.08;
    font-weight: 700;
    letter-spacing: -0.03em;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
</style>
