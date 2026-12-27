<script lang="ts">
  import { t } from '../../i18n/index.svelte';
  /** The drawing of the welcome screen: a salary, split into the charges and what is left to live on. */
  const font = 'var(--font-body)';
</script>

{#snippet label(x: number, y: number, key: string, size: number)}
  <text {x} {y} font-size={size} font-weight="700" fill="var(--ink)" font-family={font}>
    {t(`onboarding.intro1.${key}`)}
  </text>
{/snippet}

<svg viewBox="0 0 320 260" width="100%" role="img" aria-label={t('onboarding.intro1.illustration')}>
  {@render label(10, 26, 'salary', 16)}
  <rect
    x="10"
    y="38"
    width="300"
    height="52"
    rx="14"
    fill="var(--mint)"
    stroke="var(--border-color)"
    stroke-width="3.5"
  />
  <path
    d="M72 98 V122 M216 98 V122"
    stroke="var(--border-color)"
    stroke-width="3"
    stroke-dasharray="4 5"
    stroke-linecap="round"
  />
  <rect
    x="10"
    y="130"
    width="118"
    height="64"
    rx="14"
    fill="var(--violet-light)"
    stroke="var(--border-color)"
    stroke-width="3.5"
  />
  <rect
    x="138"
    y="130"
    width="172"
    height="64"
    rx="14"
    fill="var(--yellow)"
    stroke="var(--border-color)"
    stroke-width="3.5"
  />
  {@render label(12, 220, 'charges', 15)}
  {@render label(140, 220, 'living', 15)}
  {#each [{ x: 160, y: 72, key: 'salaryAmount' }, { x: 69, y: 169, key: 'chargesAmount' }, { x: 224, y: 169, key: 'livingAmount' }] as amount (amount.key)}
    <text
      x={amount.x}
      y={amount.y}
      text-anchor="middle"
      font-size="20"
      font-weight="700"
      fill="var(--on-accent)"
      font-family={font}
    >
      {t(`onboarding.intro1.${amount.key}`)}
    </text>
  {/each}
  <text
    x="140"
    y="242"
    font-size="13"
    font-weight="600"
    fill="var(--text-secondary)"
    font-family={font}
  >
    {t('onboarding.intro1.perDay')}
  </text>
</svg>
