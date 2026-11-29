declare module '*.svelte' {
  import type { Component } from 'svelte';
  const composant: Component;
  export default composant;
}
