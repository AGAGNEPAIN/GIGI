<script lang="ts">
  import { Icon } from '../../components';
  interface Props {
    label: string;
    onclick: () => void;
  }
  let { label, onclick }: Props = $props();
</script>

<!-- "‹ Accueil": the left-hand action of the reading screens (text link with a chevron, 44 px high). -->
<button type="button" {onclick}>
  <span class="chevron"><Icon name="chevron" size={18} stroke={2.6} /></span>
  {label}
</button>

<style>
  button {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    padding: 0 0.625rem 0 0;
    cursor: pointer;
  }
  .chevron {
    display: inline-flex;
    transform: scaleX(-1);
  }
</style>
