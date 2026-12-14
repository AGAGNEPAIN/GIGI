<script lang="ts">
  import type { Day } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { cue } from '../../feedback';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Card } from '../../components';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import TraceChart from './TraceChart.svelte';
  import { monthAxis } from './chart-labels';
  import {
    curveModel,
    cursorIndex,
    PERIODS,
    parsePeriod,
    readCursor,
    type Period,
  } from './curve-model';
  import { wholeUnits } from './money-text';
  import { spokenDay } from './text';

  const app = getApp();
  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));

  let months = $state<Period>(parsePeriod(router.query.months));
  let cursorDay = $state<Day | undefined>(undefined);
  /** The cursor was moved by the user: only then is its value announced (not when the screen opens). */
  let moved = $state(false);

  const model = $derived(data ? curveModel(data, app.today, months) : undefined);
  const index = $derived(model ? cursorIndex(model.points, cursorDay, model.initialCursor) : 0);
  const cursor = $derived(model ? readCursor(model.points, index) : undefined);
  const cursorAmount = $derived(cursor ? wholeUnits(cursor.balance, currency.exponent) : 0);

  const valueText = $derived(
    cursor
      ? t('hcs.curve.cursorValue', {
          date: spokenDay(cursor.date),
          amount: amountForScreenReader(cursorAmount, currency, negativeWord),
          zone: cursor.belowZero ? t('hcs.curve.belowZero') : '',
        })
      : '',
  );
  const curveLabel = $derived(
    cursor
      ? t('hcs.curve.label', {
          count: months,
          date: spokenDay(cursor.date),
          amount: amountForScreenReader(cursorAmount, currency, negativeWord),
          zone: cursor.belowZero ? t('hcs.curve.belowZero') : '',
        })
      : '',
  );

  const announcement = $derived(
    moved && model && cursor
      ? valueText + (index === model.initialCursor ? t('hcs.curve.isLowest') : '')
      : '',
  );
  // The lowest point stays marked when the cursor is elsewhere (on it, the cursor's own marker is there).
  const lowMarker = $derived(
    model && index !== model.initialCursor
      ? [
          {
            index: model.initialCursor,
            tone: (model.points[model.initialCursor]!.balance < 0 ? 'coral' : 'mint') as
              'coral' | 'mint',
            radius: 5,
          },
        ]
      : [],
  );

  const iconProps = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round' as const,
    'stroke-linejoin': 'round' as const,
    'aria-hidden': 'true' as const,
    focusable: 'false' as const,
  };

  function move(e: Event) {
    const i = Number((e.currentTarget as HTMLInputElement).value);
    if (model) cursorDay = readCursor(model.points, i).date;
    moved = true;
  }
  // Scrubbing is audible: the pitch follows the balance (high when the curve is high), one note per step of the scale.
  let lastNote = -1;
  let lastNoteAt = 0;
  function scrub(i: number) {
    if (model) {
      const point = readCursor(model.points, i);
      cursorDay = point.date;
      const balances = model.points.map((p) => p.balance);
      const lo = Math.min(...balances);
      const hi = Math.max(...balances);
      const note = hi === lo ? 4 : Math.round(((point.balance - lo) / (hi - lo)) * 9);
      const now = performance.now();
      if (note !== lastNote && now - lastNoteAt > 40) {
        lastNote = note;
        lastNoteAt = now;
        cue('scrub', note);
      }
    }
    moved = true;
  }
</script>

<ScreenFrame
  screen="Curve"
  tab="home"
  state={model ? `ready months-${months}` : 'no-balance'}
  gap={0.875}
  top={0.75}
>
  <div class="top">
    <BackLink label={t('hcs.back.home')} onclick={() => router.go('/home')} />
    {#if model}
      <span class="last">
        {t('hcs.curve.lastBalance', { date: formatDay(model.lastBalance.date) })}
      </span>
    {/if}
  </div>
  <h1>{t('hcs.curve.title')}</h1>

  {#if model && cursor}
    <div class="periods" role="group" aria-label={t('hcs.curve.period')}>
      {#each PERIODS as p (p)}
        <button
          type="button"
          class:on={months === p}
          aria-pressed={months === p}
          onclick={() => (months = p)}
        >
          {t('hcs.curve.months', { count: p })}
        </button>
      {/each}
    </div>

    <Card radius={22} padding="0.75rem 0.875rem 0.5rem" element="section">
      <TraceChart
        height={230}
        zeroY={150}
        domain={model.domain.zero ? undefined : model.domain}
        safety={model.domain.safety && data
          ? {
              value: data.budget.minBalance,
              text: t('hcs.curve.safety', {
                amount: formatAmount(
                  wholeUnits(data.budget.minBalance, currency.exponent),
                  currency,
                ),
              }),
            }
          : undefined}
        zone
        zoneLabel={{ text: t('hcs.curve.badge.zero'), size: 12, y: 224 }}
        zeroLabel={{ text: formatAmount(0, currency), y: 144 }}
        cursorIndex={index}
        series={[{ values: model.points.map((p) => p.balance), style: 'main' }]}
        label={curveLabel}
        xLabels={monthAxis(model.points)}
        axisGap={4}
        markers={[...lowMarker, { index, tone: cursor.belowZero ? 'coral' : 'yellow', radius: 8 }]}
        onscrub={scrub}
        tooltip={{
          index,
          text: `${formatDay(cursor.date)} · ${formatAmount(cursorAmount, currency)}`,
        }}
      />
      <div class="slider">
        <span class="lbl" aria-hidden="true">{t('hcs.curve.dateLabel')}</span>
        <input
          type="range"
          min="0"
          max={model.points.length - 1}
          step="1"
          value={index}
          aria-label={t('hcs.curve.cursor')}
          aria-valuetext={valueText}
          oninput={move}
        />
      </div>
      <p class="sr" aria-live="polite" aria-atomic="true">{announcement}</p>
    </Card>

    <section class="risky">
      <h2>{t('hcs.curve.risky')}</h2>
      {#if model.risky.length > 0}
        <Card radius={22} shadow={0} padding="0" element="div">
          <ul>
            {#each model.risky as r (r.month)}
              <li>
                <button type="button" onclick={() => router.go(`/risky-month/${r.month}`)}>
                  <span class="what">
                    <span class="month">{formatMonthYear(r.month)}</span>
                    <span class="detail">
                      {t('hcs.curve.riskyLow', {
                        amount: formatAmount(
                          wholeUnits(r.lowPoint.balance, currency.exponent),
                          currency,
                        ),
                        date: formatDay(r.lowPoint.date),
                      })}
                    </span>
                  </span>
                  <span class="badge">
                    <svg {...iconProps} width="15" height="15" stroke-width="2.8">
                      <path d="M12 4l9 16H3z" /><path d="M12 10v4" />
                    </svg>
                    {r.kind === 'zero' ? t('hcs.curve.badge.zero') : t('hcs.curve.badge.threshold')}
                  </span>
                  <svg {...iconProps} width="16" height="16" stroke-width="2.4">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </li>
            {/each}
          </ul>
        </Card>
      {/if}
      {#if model.risky.length === 0}
        <p class="note">{t('hcs.curve.none', { count: months })}</p>
      {:else if model.risky.length === 1}
        <p class="note">{t('hcs.curve.noOther', { count: months })}</p>
      {/if}
    </section>
  {:else}
    <p class="note">{t('hcs.curve.empty')}</p>
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    height: 2.75rem;
  }
  .last {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  .periods {
    display: flex;
    gap: 0.5rem;
  }
  .periods button {
    flex: 1;
    min-height: var(--min-target);
    border: var(--border);
    border-radius: 14px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    cursor: pointer;
  }
  .periods button.on {
    background: var(--yellow);
    color: var(--on-accent);
    box-shadow: var(--shadow-3);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .slider {
    --track: var(--bg);
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin-top: 0.5rem;
  }
  /* The dark mockup's track is the same plum as the area under the curve. */
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme])) .slider {
      --track: var(--curve-fill);
    }
  }
  :global(:root[data-theme='dark']) .slider {
    --track: var(--curve-fill);
  }
  .lbl {
    flex: none;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  input[type='range'] {
    -webkit-appearance: none;
    appearance: none;
    flex: 1;
    min-width: 0;
    height: 2.75rem;
    margin: 0;
    background: transparent;
    cursor: pointer;
  }
  input[type='range']::-webkit-slider-runnable-track {
    height: 10px;
    background: var(--track);
    border: 2px solid var(--border-color);
    border-radius: 999px;
  }
  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 30px;
    height: 30px;
    margin-top: -10px;
    border-radius: 50%;
    background: var(--violet);
    border: 2.5px solid var(--border-color);
  }
  input[type='range']::-moz-range-track {
    height: 10px;
    background: var(--track);
    border: 2px solid var(--border-color);
    border-radius: 999px;
  }
  input[type='range']::-moz-range-thumb {
    width: 25px;
    height: 25px;
    border-radius: 50%;
    background: var(--violet);
    border: 2.5px solid var(--border-color);
  }
  .risky {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 2px solid var(--separator);
  }
  li button {
    width: 100%;
    min-height: 4.25rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0 1rem;
    border: 0;
    background: transparent;
    color: inherit;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .month {
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.25;
  }
  .detail {
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.25;
    color: var(--text-secondary);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--coral-light);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 3px 10px 3px 7px;
    font-size: 0.8125rem;
    font-weight: 700;
    flex: none;
  }
  .note {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
</style>
