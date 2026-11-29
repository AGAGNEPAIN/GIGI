<script lang="ts">
  interface Props {
    backLabel: string;
    onback: () => void;
    title: string;
  }
  let { backLabel, onback, title }: Props = $props();
</script>

<!-- The header of the form screens: "Annuler", the title, and an empty column that keeps the title off-centre like the mockups. -->
<header>
  <button type="button" onclick={onback}>{backLabel}</button>
  <h1>{title}</h1>
  <div class="spare"></div>
</header>

<style>
  header {
    flex: none;
    box-sizing: content-box;
    height: 4rem;
    padding: 0.75rem 0.875rem 0 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  button {
    min-width: var(--min-target);
    height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    padding: 0 0.625rem;
    cursor: pointer;
  }
  h1 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
  }
  .spare {
    width: 5.25rem;
  }
</style>
