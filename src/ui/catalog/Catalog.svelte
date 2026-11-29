<script lang="ts">
  import CatalogPanel from './CatalogPanel.svelte';
</script>

<main>
  <h1>Catalogue des composants</h1>
  <p>Chaque composant est montré en clair puis en sombre.</p>
  <CatalogPanel theme="light" themeName="clair" />
  <CatalogPanel theme="dark" themeName="sombre" />
</main>

<style>
  main {
    max-width: 430px;
    margin: 0 auto;
  }
  h1,
  p {
    margin: 0;
    padding: 1rem 1.125rem 0;
  }
  h1 {
    font-size: 1.75rem;
    letter-spacing: -0.02em;
  }
</style>
