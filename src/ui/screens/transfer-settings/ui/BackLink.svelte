<script lang="ts">
  interface Props {
    label: string;
    onback: () => void;
  }
  let { label, onback }: Props = $props();
</script>

<!-- The back link of the list screens: a chevron and the name of the screen it leads to, 44 px high. -->
<div class="back">
  <button type="button" onclick={onback}>
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>{label}
  </button>
</div>

<style>
  .back {
    height: 2.75rem;
    display: flex;
    align-items: center;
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
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 0.625rem 0 0;
    cursor: pointer;
  }
</style>
