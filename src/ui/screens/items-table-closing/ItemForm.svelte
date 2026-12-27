<script lang="ts">
  import { periodStart, type BudgetData, type ItemType, type Periodicity } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import {
    Amount,
    Button,
    DateSheet,
    DayGrid,
    Field,
    Icon,
    OptionSheet,
    Sheet,
    Toggle,
  } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import { isValidMonth } from './closing-model';
  import AmountBox from './AmountBox.svelte';
  import FormHeader from './FormHeader.svelte';
  import ItemPicker from './ItemPicker.svelte';
  import TypePicker from './TypePicker.svelte';
  import {
    actualFor,
    balanceOnDay,
    buildItem,
    checkData,
    deleteItem,
    effectiveVersions,
    historyView,
    isMonthClosed,
    lastMonthReal,
    myShareAmount,
    newItemId,
    newValues,
    parseMoney,
    parsePercent,
    parsePrefill,
    plannedForMonth,
    savingsPlan,
    upsertItem,
    validateForm,
    valuesFromItem,
    withAddedChange,
    withPeriodicity,
    withRemovedChange,
    withType,
    amountToText,
    type ItemFormValues,
    type StoredItem,
  } from './item-form-model';
  import {
    currencySymbol,
    dayAndMonthLong,
    dayWithYearPlain,
    monthName,
    monthYearShort,
  } from './names';
  import { secondSegment } from './route-path';
  import { mt } from './t';

  const app = getApp();
  const locale = 'fr-FR';
  const TYPES: ItemType[] = ['recurring', 'one-off', 'variable', 'savings'];

  // What this screen shows is decided once, when it opens (the route says which item or which type).
  const isNew = router.path === '/items/new' || router.path.startsWith('/items/new/');
  const lastSegment = router.path.split('/').pop() as ItemType;
  const routeType: ItemType = TYPES.includes(lastSegment) ? lastSegment : 'recurring';
  const original: StoredItem | undefined =
    !isNew && app.data
      ? (app.data.items.find((i) => i.id === secondSegment()) as StoredItem | undefined)
      : undefined;
  const month = isValidMonth(router.query.month) ? router.query.month : undefined;
  const data = app.data;
  const currency = data?.budget.currency ?? { code: 'EUR', exponent: 2 };
  const symbol = currencySymbol(currency.code, locale);
  const negativeWord = t('common.negativeWord');

  const defaultCategory = (type: ItemType) =>
    type === 'savings' ? mt('category.savings') : mt('category.other');
  let v = $state<ItemFormValues>(
    original
      ? valuesFromItem(original)
      : newValues(routeType, app.today, defaultCategory(routeType), parsePrefill(router.query)),
  );

  // Real amount of one month (optional): only when the form is opened from a cell of the table.
  const plannedMonth = original && month && data ? plannedForMonth(data, original.id, month) : 0;
  const showActual =
    original !== undefined &&
    month !== undefined &&
    (plannedMonth > 0 || original.type === 'savings');
  const monthClosed = month !== undefined && data ? isMonthClosed(data, month) : false;
  const storedActual = original && month && data ? actualFor(data, original.id, month) : undefined;
  let actualText = $state(storedActual !== undefined ? amountToText(storedActual) : '');

  let attempted = $state(false);
  let engineKeys = $state<string[]>([]);
  let saveFailed = $state(false);
  let busy = $state(false);

  let categoryOpen = $state(false);
  let periodicityOpen = $state(false);
  let dayOpen = $state(false);
  let startOpen = $state(false);
  let endOpen = $state(false);
  let dateOpen = $state(false);
  let changeDateOpen = $state(false);
  let deleteOpen = $state(false);
  let optionsOpen = $state(false);
  let changeOpen = $state(false);
  let changeFrom = $state(app.today);
  let changeAmountText = $state('');
  let changeError = $state(false);
  let newCategory = $state('');

  const errors = $derived(validateForm(v));
  const actualError = $derived(
    showActual && !monthClosed && actualText.trim() !== '' && parseMoney(actualText) === undefined,
  );
  const messages = $derived([
    ...Object.values(errors).map((k) => mt(k)),
    ...(actualError ? [mt('error.actual')] : []),
    ...engineKeys.map((k) => mt(k)),
  ]);

  const amount = $derived(parseMoney(v.amountText));
  const shareBp = $derived(parsePercent(v.myShareText));
  const mine = $derived(
    amount !== undefined && shareBp !== undefined
      ? myShareAmount(amount, 10000 - shareBp)
      : undefined,
  );
  const periodicityLabel = $derived(
    v.periodicity === 'every-n-months'
      ? mt('form.periodicity.every-n-months', { n: v.everyNText.trim() || '?' })
      : mt(`form.periodicity.${v.periodicity}`),
  );
  const periodicityOptions = $derived(
    (v.type === 'savings'
      ? (['monthly', 'quarterly', 'yearly', 'every-n-months'] as Periodicity[])
      : (['monthly', 'quarterly', 'yearly', 'every-n-months', 'one-off'] as Periodicity[])
    ).map((p) => ({
      value: p,
      label: mt(
        p === 'every-n-months' ? 'form.periodicity.every-n-months.option' : `form.periodicity.${p}`,
      ),
    })),
  );
  const categories = $derived.by(() => {
    const own = (data?.items ?? []).map((i) => i.category);
    return [...new Set([...mt('category.suggestions').split('|'), ...own, v.category])].filter(
      (c) => c !== '',
    );
  });

  // A changed amount of an item with several versions is a new version from this day (the viewed month, or today).
  const amountFrom = month ? periodStart(month, data?.budget.periodStartDay ?? 1) : app.today;
  const history = $derived.by(() => {
    // One-off and spread items have a single amount: no history.
    if (v.versions.length === 0 || v.type === 'one-off') return [];
    return historyView(amount === undefined ? v.versions : effectiveVersions(v, amountFrom));
  });

  const balanceNote = $derived(
    v.type === 'one-off' && data ? balanceOnDay(data, original?.id, v.start) : undefined,
  );
  const lastReal = $derived(
    v.type === 'variable' && original && data
      ? lastMonthReal(data, original.id, app.today)
      : undefined,
  );

  const goal = $derived(v.goalText.trim() === '' ? undefined : parseMoney(v.goalText));
  const plan = $derived.by(() => {
    if (v.type !== 'savings' || !data || !goal || goal <= 0) return undefined;
    if (errors.amount || errors.day || errors.everyN) return undefined;
    return savingsPlan(
      data,
      buildItem(v, original?.id ?? 'preview', { original, amountFrom }),
      goal,
      app.today,
    );
  });

  function setType(type: ItemType) {
    const wasDefault = v.category === defaultCategory(v.type);
    v = withType(v, type);
    if (wasDefault && !original) v.category = defaultCategory(type);
  }

  async function submit() {
    attempted = true;
    saveFailed = false;
    engineKeys = [];
    if (!data || Object.keys(errors).length > 0 || actualError) return;
    const id =
      original?.id ??
      newItemId(
        v.label,
        data.items.map((i) => i.id),
        data.incomes.map((i) => i.id),
      );
    const item = buildItem(v, id, { original, amountFrom });
    const actual =
      showActual && !monthClosed && month
        ? {
            month,
            amount: actualText.trim() === '' ? undefined : parseMoney(actualText),
          }
        : undefined;
    const check = checkData(upsertItem($state.snapshot(data) as BudgetData, item, actual));
    if (!check.valid) {
      engineKeys = check.keys;
      return;
    }
    busy = true;
    try {
      await app.update((d) => upsertItem(d, item, actual));
      router.go('/table');
    } catch {
      saveFailed = true;
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!original) return;
    busy = true;
    try {
      const id = original.id;
      await app.update((d) => deleteItem(d, id));
      deleteOpen = false;
      router.go('/table');
    } catch {
      saveFailed = true;
      deleteOpen = false;
    } finally {
      busy = false;
    }
  }

  function addChange() {
    const value = parseMoney(changeAmountText);
    if (value === undefined || value <= 0) {
      changeError = true;
      return;
    }
    changeError = false;
    v = withAddedChange(v, changeFrom, value);
    changeAmountText = '';
    changeOpen = false;
  }

  function useCategory(c: string) {
    v.category = c;
    categoryOpen = false;
    newCategory = '';
  }
  const fmt = (units: number) => formatAmount(units, currency, locale);
  const day = (d: string) => dayWithYearPlain(d, locale);

  // The mockups show only the options of each type that matter at first sight; the others (spreading, sharing for
  // a variable or one-off item, changing the amount from a date, deleting) are in the options sheet.
  const hasOptions = $derived(
    original !== undefined || v.type === 'one-off' || v.type === 'variable',
  );
  const sharedInline = $derived(v.type === 'recurring' || v.shared);
  const removable = $derived(
    history.length > 1 ? history.filter((entry) => entry !== history[history.length - 1]) : [],
  );
  const progress = $derived(
    plan && goal ? Math.min(100, Math.max(4, (plan.saved / goal) * 100)) : 0,
  );
</script>

{#if !isNew && !original}
  <ScreenFrame screen="ItemForm" state="not-found" top={0} gap={0.625}>
    <FormHeader
      backLabel={mt('form.cancel')}
      title={mt('form.notFound')}
      heading
      onback={() => router.go('/table')}
    />
  </ScreenFrame>
{:else}
  <ScreenFrame screen="ItemForm" state={v.type} top={0} gap={0.625}>
    <FormHeader
      backLabel={mt('form.cancel')}
      title={original ? mt('form.titleEdit') : mt('form.titleNew')}
      heading
      onback={() => router.go('/table')}
      optionsLabel={mt('form.options')}
      onoptions={hasOptions ? () => (optionsOpen = true) : undefined}
    />

    <div class="form">
      <div class="pair first">
        <Field label={mt('form.label')} bind:value={v.label} />
        <ItemPicker
          label={mt('form.category')}
          value={v.category}
          onclick={() => (categoryOpen = true)}
        />
      </div>

      <div class="type">
        <div class="type-title" id="type-title">{mt('form.type')}</div>
        <TypePicker
          label={mt('form.type')}
          options={TYPES.map((type) => ({ value: type, label: mt(`type.${type}`) }))}
          value={v.type}
          onchange={setType}
        />
      </div>

      <div class="pair">
        <AmountBox
          label={v.type === 'variable'
            ? mt('form.budget')
            : v.type === 'savings' && v.adjustable
              ? mt('form.amountDefault')
              : mt('form.amount')}
          currencySymbol={symbol}
          bind:value={v.amountText}
        />
        {#if v.type === 'variable'}
          <div class="fixed">
            <span class="fixed-label">{mt('form.periodicity')}</span>
            <span class="fixed-value">{mt('form.periodicity.monthly')}</span>
          </div>
        {:else}
          <ItemPicker
            label={mt('form.periodicity')}
            value={periodicityLabel}
            line={32}
            onclick={() => (periodicityOpen = true)}
          />
        {/if}
      </div>

      {#if v.periodicity === 'every-n-months' && v.type !== 'variable'}
        <Field label={mt('form.everyN')} inputmode="numeric" bind:value={v.everyNText} />
      {/if}

      {#if v.type === 'recurring' || v.type === 'savings'}
        <button type="button" class="dayrow" onclick={() => (dayOpen = true)}>
          <span>{mt('form.day')}</span>
          <span class="dayvalue">
            {#if v.dayOfMonth !== undefined}<span class="chip">{v.dayOfMonth}</span>{:else}
              {mt('form.dayChoose')}{/if}
            <Icon name="chevron" size={16} stroke={2.4} />
          </span>
        </button>
      {/if}

      {#if v.type === 'one-off'}
        <button type="button" class="dayrow" onclick={() => (dateOpen = true)}>
          <span>{mt('form.date')}</span>
          <span class="dayvalue">
            <span class="chip date">{day(v.start)}</span>
            <Icon name="chevron" size={16} stroke={2.4} />
          </span>
        </button>
        <div class="note salmon">
          {mt('form.oneOffNote', {
            date: dayAndMonthLong(v.start, locale, mt('form.firstOfMonth')),
          })}
          {#if balanceNote !== undefined}
            {mt('form.oneOffBalance')}
            <span class="mark"><Amount units={balanceNote} {currency} {negativeWord} /></span>
          {/if}
        </div>
        {#if v.spreadOn}
          <div class="card">
            <Toggle label={mt('form.spread')} bind:checked={v.spreadOn} />
          </div>
          <Field
            label={mt('form.installments')}
            inputmode="numeric"
            bind:value={v.installmentsText}
          />
          <div class="hint">
            {mt('form.spreadNote', { count: v.installmentsText.trim() || '?' })}
          </div>
        {/if}
      {:else}
        <div class="pair">
          <ItemPicker
            label={mt('form.start')}
            value={day(v.start)}
            size={16}
            onclick={() => (startOpen = true)}
          />
          <ItemPicker
            label={mt('form.end')}
            value={v.end ? day(v.end) : mt('form.noEnd')}
            size={16}
            empty={v.end === undefined}
            onclick={() => (endOpen = true)}
          />
        </div>
      {/if}

      {#if v.type === 'variable'}
        <div class="note lilac">{mt('form.variableNote')}</div>
        {#if lastReal !== undefined}
          <div class="lastreal">
            <span>{mt('form.lastMonthReal')}</span>
            <span class="value"><Amount units={lastReal} {currency} {negativeWord} /></span>
          </div>
        {/if}
      {/if}

      {#if v.type === 'savings'}
        <AmountBox label={mt('form.goal')} currencySymbol={symbol} bind:value={v.goalText} />
        {#if plan && goal}
          <div class="goal">
            <div class="goal-title">
              {mt('form.goalReached', { month: monthYearShort(`${plan.reachedIn}-01`, locale) })}
            </div>
            <div
              class="bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={goal}
              aria-valuenow={plan.saved}
              aria-label={mt('form.savingsProgress')}
            >
              <div class="fill" style:width="{progress}%"></div>
            </div>
            <div class="goal-line">
              <span>{mt('form.saved', { amount: fmt(plan.saved) })}</span>
              <span>{mt('form.months', { count: plan.months })}</span>
            </div>
          </div>
        {:else}
          <div class="note mint">{mt('form.savingsNote')}</div>
        {/if}
        <div class="card">
          <Toggle label={mt('form.adjustable')} bind:checked={v.adjustable} />
        </div>
        <div class="hint">
          {mt(v.adjustable ? 'form.adjustableOn' : 'form.adjustableOff')}
        </div>
      {/if}

      {#if v.type !== 'savings' && sharedInline}
        <div class="card">
          <Toggle label={mt('form.shared')} bind:checked={v.shared} />
        </div>
        {#if v.shared}
          {#if v.person.trim() === ''}
            <Field label={mt('form.person')} bind:value={v.person} />
          {/if}
          <div class="share">
            <div class="share-field">
              <label for="share-input">{mt('form.myShare')}</label>
              <div class="share-line">
                <input
                  id="share-input"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  bind:value={v.myShareText}
                />
                <span class="percent">%</span>
              </div>
            </div>
            {#if mine !== undefined}
              <div class="share-result">
                {mt('form.myShareResult')}
                <span class="mark yellow">
                  <Amount units={mine} {currency} {negativeWord} />
                </span><br />
                <span class="muted">{mt('form.myShareResultSuffix')}</span>
              </div>
            {/if}
          </div>
        {/if}
      {/if}

      {#if history.length > 0}
        <div class="card history">
          <div class="history-title">{mt('form.history')}</div>
          {#each history as entry (entry.from)}
            <div class="history-row">
              <span class="strong">
                <Amount units={entry.amount} {currency} {negativeWord} />
              </span>
              <span class="muted">
                {entry.to
                  ? mt('form.historyRange', {
                      from: monthYearShort(entry.from, locale),
                      to: monthYearShort(entry.to, locale),
                    })
                  : mt('form.historySince', { from: monthYearShort(entry.from, locale) })}
              </span>
            </div>
          {/each}
        </div>
      {/if}

      {#if showActual && month}
        <div class="card actual">
          <div class="history-title">
            {mt('form.actualHeading', { month: monthName(month, locale) })}
          </div>
          <div class="muted">{mt('form.actualPlanned', { amount: fmt(plannedMonth) })}</div>
          {#if monthClosed}
            <div class="hint">{mt('form.actualClosed')}</div>
          {:else}
            <AmountBox
              label={mt('form.actualField')}
              currencySymbol={symbol}
              bind:value={actualText}
            />
            <div class="hint">{mt('form.actualHint')}</div>
            {#if actualText.trim() !== ''}
              <Button variant="link" size="sm" onclick={() => (actualText = '')}>
                {mt('form.actualReset')}
              </Button>
            {/if}
          {/if}
        </div>
      {/if}

      {#if attempted && messages.length > 0}
        <div class="errors" role="alert">
          <strong>{mt('form.errorsTitle')}</strong>
          <ul>
            {#each messages as m (m)}<li>{m}</li>{/each}
          </ul>
        </div>
      {/if}
      {#if saveFailed}<div class="errors" role="alert">{mt('error.save')}</div>{/if}
    </div>

    {#snippet footer()}
      <div class="actions">
        <Button disabled={busy} onclick={submit}>
          {original ? mt('form.save') : mt('form.add')}
        </Button>
      </div>
    {/snippet}
  </ScreenFrame>

  <Sheet
    open={optionsOpen}
    title={mt('form.options')}
    closeLabel={mt('form.closeSheet')}
    onclose={() => (optionsOpen = false)}
  >
    {#if optionsOpen}
      <div class="sheet-stack">
        {#if v.type === 'one-off'}
          <div class="card"><Toggle label={mt('form.spread')} bind:checked={v.spreadOn} /></div>
        {/if}
        {#if v.type === 'variable' || v.type === 'one-off'}
          <div class="card"><Toggle label={mt('form.shared')} bind:checked={v.shared} /></div>
        {/if}
        {#if v.type !== 'savings' && v.shared}
          <Field label={mt('form.person')} bind:value={v.person} />
        {/if}
        {#if original && history.length > 0}
          <Button
            variant="dashed"
            size="sm"
            onclick={() => {
              optionsOpen = false;
              changeOpen = true;
            }}
          >
            {mt('form.addChange')}
          </Button>
          {#each removable as entry (entry.from)}
            <Button
              variant="secondary"
              size="sm"
              onclick={() => (v = withRemovedChange(v, entry.from))}
            >
              {mt('form.changeRemove', { date: day(entry.from) })}
            </Button>
          {/each}
        {/if}
        {#if original}
          <Button
            variant="link"
            onclick={() => {
              optionsOpen = false;
              deleteOpen = true;
            }}
          >
            {mt('form.delete')}
          </Button>
        {/if}
      </div>
    {/if}
  </Sheet>

  <Sheet
    open={changeOpen}
    title={mt('form.changeTitle')}
    closeLabel={mt('form.closeSheet')}
    onclose={() => (changeOpen = false)}
  >
    {#if changeOpen}
      <div class="sheet-stack">
        <ItemPicker
          label={mt('form.changeFrom')}
          value={day(changeFrom)}
          size={16}
          onclick={() => (changeDateOpen = true)}
        />
        <AmountBox
          label={mt('form.changeAmount')}
          currencySymbol={symbol}
          bind:value={changeAmountText}
        />
        {#if changeError}<div class="error" role="alert">{mt('error.change')}</div>{/if}
        <Button variant="secondary" size="sm" onclick={addChange}>
          {mt('form.changeAdd')}
        </Button>
      </div>
    {/if}
  </Sheet>

  <Sheet
    open={categoryOpen}
    title={mt('form.category')}
    closeLabel={mt('form.closeSheet')}
    onclose={() => (categoryOpen = false)}
  >
    <div class="options" role="group" aria-label={mt('form.category')}>
      {#each categories as c (c)}
        <button
          type="button"
          aria-pressed={c === v.category}
          class:on={c === v.category}
          onclick={() => useCategory(c)}
        >
          {c}
        </button>
      {/each}
    </div>
    <Field label={mt('form.categoryNew')} bind:value={newCategory} />
    <Button
      variant="secondary"
      size="md"
      disabled={newCategory.trim() === ''}
      onclick={() => useCategory(newCategory.trim())}
    >
      {mt('form.categoryAdd')}
    </Button>
  </Sheet>

  <OptionSheet
    open={periodicityOpen}
    title={mt('form.periodicity')}
    closeLabel={mt('form.closeSheet')}
    options={periodicityOptions}
    value={v.periodicity}
    onselect={(p) => {
      v = withPeriodicity(v, p);
      periodicityOpen = false;
    }}
    onclose={() => (periodicityOpen = false)}
  />

  <Sheet
    open={dayOpen}
    title={mt('form.day')}
    closeLabel={mt('form.closeSheet')}
    onclose={() => (dayOpen = false)}
  >
    <DayGrid
      label={mt('form.day')}
      value={v.dayOfMonth ?? 0}
      onchange={(d) => {
        v.dayOfMonth = d;
        dayOpen = false;
      }}
    />
  </Sheet>

  <DateSheet
    open={startOpen}
    title={mt('form.start')}
    closeLabel={mt('form.closeSheet')}
    value={v.start}
    previousMonthLabel={mt('form.previousMonth')}
    nextMonthLabel={mt('form.nextMonth')}
    {locale}
    onselect={(d) => {
      v.start = d;
      startOpen = false;
    }}
    onclose={() => (startOpen = false)}
  />
  <DateSheet
    open={endOpen}
    title={mt('form.end')}
    closeLabel={mt('form.closeSheet')}
    value={v.end ?? v.start}
    previousMonthLabel={mt('form.previousMonth')}
    nextMonthLabel={mt('form.nextMonth')}
    clearLabel={mt('form.noEnd')}
    {locale}
    onselect={(d) => {
      v.end = d;
      endOpen = false;
    }}
    onclear={() => {
      v.end = undefined;
      endOpen = false;
    }}
    onclose={() => (endOpen = false)}
  />
  <DateSheet
    open={dateOpen}
    title={mt('form.date')}
    closeLabel={mt('form.closeSheet')}
    value={v.start}
    previousMonthLabel={mt('form.previousMonth')}
    nextMonthLabel={mt('form.nextMonth')}
    {locale}
    onselect={(d) => {
      v.start = d;
      dateOpen = false;
    }}
    onclose={() => (dateOpen = false)}
  />
  <DateSheet
    open={changeDateOpen}
    title={mt('form.changeFrom')}
    closeLabel={mt('form.closeSheet')}
    value={changeFrom}
    previousMonthLabel={mt('form.previousMonth')}
    nextMonthLabel={mt('form.nextMonth')}
    {locale}
    onselect={(d) => {
      changeFrom = d;
      changeDateOpen = false;
    }}
    onclose={() => (changeDateOpen = false)}
  />

  <Sheet
    open={deleteOpen}
    title={mt('form.deleteTitle')}
    closeLabel={mt('form.closeSheet')}
    onclose={() => (deleteOpen = false)}
  >
    <p class="hint">{mt('form.deleteBody', { label: original?.label ?? '' })}</p>
    <Button disabled={busy} cue="delete" onclick={remove}>{mt('form.deleteConfirm')}</Button>
    <Button variant="secondary" onclick={() => (deleteOpen = false)}>
      {mt('form.deleteCancel')}
    </Button>
  </Sheet>
{/if}

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.625rem;
  }
  .pair.first {
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  }
  .type {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
  .type-title {
    font-size: 0.8125rem;
    font-weight: 700;
    padding: 0 2px;
  }
  .fixed {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
  }
  .fixed-label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .fixed-value {
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 2rem;
  }
  .dayrow {
    min-height: 3.5rem;
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0 0.875rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    color: var(--ink);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
  }
  .dayvalue {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 700;
  }
  .chip {
    background: var(--violet);
    color: var(--on-violet);
    border: 2px solid var(--border-color);
    border-radius: 10px;
    min-width: 2.25rem;
    padding: 2px 0.375rem;
    text-align: center;
  }
  .chip.date {
    min-width: 0;
    padding: 2px 10px;
  }
  .note {
    border: var(--border);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.4;
    color: var(--on-accent);
  }
  .note.salmon {
    background: var(--coral-light);
  }
  .note.lilac {
    background: var(--violet-light);
  }
  .note.mint {
    background: var(--mint);
  }
  .hint {
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .mark {
    background: #ffffff;
    color: var(--on-accent);
    padding: 0 0.25rem;
    border-radius: 0.25rem;
    font-weight: 700;
  }
  .mark.yellow {
    background: var(--yellow);
  }
  .card {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0 0.875rem;
    box-sizing: content-box;
    min-height: 3.25rem;
    display: flex;
    align-items: center;
  }
  .card > :global(.row) {
    flex: 1;
    font-size: 1rem;
  }
  .history,
  .actual {
    padding: 0.625rem 0.875rem;
    flex-direction: column;
    align-items: stretch;
    gap: 0.375rem;
    min-height: 0;
  }
  .history-title {
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .history-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.9375rem;
  }
  .history-row .muted {
    margin-left: auto;
    text-align: right;
  }
  .strong {
    font-weight: 600;
  }
  .muted {
    font-weight: 500;
    color: var(--text-secondary);
    font-size: 0.9375rem;
  }
  .lastreal {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    display: flex;
    justify-content: space-between;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .lastreal .value {
    font-weight: 700;
  }
  .goal {
    background: var(--mint);
    color: var(--on-accent);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .goal-title {
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .bar {
    height: 14px;
    border-radius: 999px;
    background: var(--card);
    border: 2px solid var(--border-color);
    overflow: hidden;
    box-sizing: content-box;
  }
  .fill {
    height: 100%;
    background: var(--violet);
  }
  .goal-line {
    display: flex;
    justify-content: space-between;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .share {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
  }
  .share-field {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .share-field label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .share-line {
    display: flex;
    align-items: baseline;
    gap: 0.25rem;
  }
  .share-line input {
    width: 3.5rem;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--ink);
    padding: 0;
    /* 44 px touch target, with negative margins so that the line keeps the mockup's 32 px height. */
    height: 2.75rem;
    margin-block: -0.375rem;
  }
  .share:focus-within {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
  .percent {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .share-result .muted {
    font-size: inherit;
  }
  .share-result {
    text-align: right;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.3;
  }
  .errors {
    background: var(--coral);
    color: var(--on-accent);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .errors ul {
    margin: 0.25rem 0 0;
    padding-left: 1.125rem;
  }
  .error {
    font-size: 0.8125rem;
    font-weight: 600;
  }
  /* The primary button is pinned at the bottom, 26 px above the edge as in the mockups (12 px footer + 14 px). */
  .actions {
    margin-bottom: 0.875rem;
  }
  .sheet-stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .options {
    background: var(--card);
    border: var(--border);
    border-radius: 1.25rem;
    overflow: hidden;
  }
  .options button {
    width: 100%;
    min-height: 3.25rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    text-align: left;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
  }
  .options button:first-child {
    border-top: 0;
  }
  .options button.on {
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
  }
</style>
