<script lang="ts">
  export type IconName =
    | 'home'
    | 'table'
    | 'help'
    | 'sliders'
    | 'calendar'
    | 'check'
    | 'cross'
    | 'warning'
    | 'chevron'
    | 'backspace'
    | 'plus'
    | 'lock';
  interface Props {
    name: IconName;
    size?: number;
    stroke?: number;
  }
  let { name, size = 22, stroke = 2 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'home'}
    <path d="M4 11l8-7 8 7v9H4z" /><path d="M10 20v-6h4v6" />
  {:else if name === 'table'}
    <rect x="4" y="5" width="16" height="14" rx="2" /><path d="M4 10h16M10 10v9" />
  {:else if name === 'help'}
    <circle cx="12" cy="12" r="9" /><path
      d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 3.5M12 17h.01"
    />
  {:else if name === 'sliders'}
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle
      cx="8"
      cy="17"
      r="2"
    />
  {:else if name === 'calendar'}
    <rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" />
  {:else if name === 'check'}
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  {:else if name === 'cross'}
    <path d="M6 6l12 12M18 6L6 18" />
  {:else if name === 'warning'}
    <path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" />
  {:else if name === 'chevron'}
    <path d="M9 6l6 6-6 6" />
  {:else if name === 'backspace'}
    <path d="M9 6h11v12H9l-5-6z" /><path d="M12 9.5l5 5M17 9.5l-5 5" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'lock'}
    <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" />
  {/if}
</svg>
