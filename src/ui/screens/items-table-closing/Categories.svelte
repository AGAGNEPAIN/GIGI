<script lang="ts">
  import type { Item } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import {
    Button,
    Card,
    CheckRow,
    Field,
    Icon,
    OptionSheet,
    ScreenHeader,
    Sheet,
  } from '../../components';
  import {
    CATEGORY_MAX_LENGTH,
    categoryList,
    moveToCategory,
    type CategoryEntry,
  } from './category-model';
  import { categoryKey, isCharge } from './table-model';
  import { categoryName } from './table-text';
  import { mt } from './t';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });
  const back = () => router.go(router.query.back === 'table' ? '/table' : '/settings');

  const list = $derived(categoryList(app.data?.items ?? []));
  const nameOf = (category: string) =>
    category === '' ? mt('category.none') : categoryName(category);
  const countText = (count: number) =>
    mt(count === 1 ? 'categories.count.one' : 'categories.count.many', { count });
  const cleaned = (text: string) => text.trim().slice(0, CATEGORY_MAX_LENGTH).trim();
  /** The category that already has this name, as the user reads it. */
  const named = (text: string) =>
    list.find((c) => c.key !== '' && categoryKey(categoryName(c.category)) === categoryKey(text));

  type Open =
    { kind: 'edit'; entry: CategoryEntry } | { kind: 'move'; item: Item } | { kind: 'new' };
  let sheet = $state.raw<Open>();
  let text = $state('');
  let picked = $state<string[]>([]);
  let failed = $state(false);
  let busy = $state(false);

  function show(next: Open) {
    text = next.kind === 'edit' ? categoryName(next.entry.category) : '';
    picked = [];
    failed = false;
    sheet = next;
  }
  const close = () => (sheet = undefined);

  async function move(ids: string[], category: string) {
    if (busy) return;
    busy = true;
    failed = false;
    try {
      await app.update((d) => moveToCategory(d, ids, category));
      close();
    } catch {
      failed = true;
      // The list of categories has no room for the message: it shows on the page.
      if (sheet?.kind === 'move') close();
    } finally {
      busy = false;
    }
  }

  const name = $derived(cleaned(text));
  const twin = $derived(name === '' ? undefined : named(name));
  // Renaming
  const edited = $derived(sheet?.kind === 'edit' ? sheet.entry : undefined);
  const merging = $derived(twin !== undefined && twin.key !== edited?.key);
  const idsOf = (entry: CategoryEntry) => entry.items.map((i) => i.id);
  function rename() {
    if (!edited || name === '') return;
    if (name === categoryName(edited.category)) close();
    else void move(idsOf(edited), merging ? twin!.category : name);
  }
  /** Where the charges of a deleted category go. */
  const other = $derived(named(mt('category.other'))?.category ?? mt('category.other'));
  const deletable = $derived(
    edited !== undefined && edited.key !== '' && edited.key !== categoryKey(other),
  );
  // Moving one charge: the categories in use, then the usual ones.
  const moved = $derived(sheet?.kind === 'move' ? sheet.item : undefined);
  const choices = $derived([
    ...list
      .filter((c) => c.key !== '')
      .map((c) => ({ value: c.category, label: categoryName(c.category) })),
    ...mt('category.suggestions')
      .split('|')
      .filter((c) => c !== mt('category.savings') && named(c) === undefined)
      .map((c) => ({ value: c, label: c })),
  ]);
  const movedFrom = $derived(
    list.find((c) => moved !== undefined && c.key === categoryKey(moved.category))?.category ?? '',
  );
  // A new category starts with the charges put in it.
  const charges = $derived(list.flatMap((c) => c.items));
</script>

{#snippet problem()}
  {#if failed}<div class="error" role="alert">{mt('error.save')}</div>{/if}
{/snippet}

<ScreenFrame screen="Categories" tab="settings" top={0.625}>
  <ScreenHeader backLabel={mt('categories.back')} onback={back} title={mt('categories.title')} />
  {#if sheet === undefined}{@render problem()}{/if}
  {#if app.data?.items.some(isCharge)}
    <p>{mt('categories.hint')}</p>
    <Button variant="secondary" size="md" onclick={() => show({ kind: 'new' })}>
      <Icon name="plus" size={18} stroke={2.6} />{mt('categories.add')}
    </Button>
    {#each list as entry (entry.key)}
      <Card padding="0">
        <h2>
          <button
            type="button"
            class="name"
            aria-label={mt('categories.edit', {
              name: nameOf(entry.category),
              count: countText(entry.items.length),
            })}
            onclick={() => show({ kind: 'edit', entry })}
          >
            <span class="label">{nameOf(entry.category)}</span>
            <span class="count">{countText(entry.items.length)}</span>
            <Icon name="chevron" size={16} stroke={2.4} />
          </button>
        </h2>
        <ul>
          {#each entry.items as item (item.id)}
            <li>
              <button
                type="button"
                aria-label={mt('categories.move', { item: item.label })}
                onclick={() => show({ kind: 'move', item })}
              >
                <span class="label">{item.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      </Card>
    {/each}
    <div class="end"></div>
  {:else}
    <p>{mt('categories.empty')}</p>
  {/if}
</ScreenFrame>

<Sheet
  open={edited !== undefined}
  title={mt('categories.editTitle')}
  closeLabel={mt('form.closeSheet')}
  onclose={close}
>
  {#if edited}
    <form
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        rename();
      }}
    >
      <Field label={mt('categories.name')} bind:value={text} />
      {#if merging}
        <p role="status">{mt('categories.mergeHint', { name: categoryName(twin!.category) })}</p>
      {/if}
      {@render problem()}
      <Button type="submit" disabled={busy || name === ''}>
        {mt(merging ? 'categories.merge' : 'categories.save')}
      </Button>
      {#if deletable}
        <p class="delete">{mt('categories.deleteHint', { name: categoryName(other) })}</p>
        <Button
          variant="secondary"
          size="md"
          cue="delete"
          disabled={busy}
          onclick={() => void move(idsOf(edited), other)}
        >
          {mt('categories.delete')}
        </Button>
      {/if}
    </form>
  {/if}
</Sheet>

<OptionSheet
  open={moved !== undefined}
  title={mt('categories.moveTitle', { item: moved?.label ?? '' })}
  closeLabel={mt('form.closeSheet')}
  options={choices}
  value={movedFrom}
  onselect={(category) => moved && void move([moved.id], category)}
  onclose={close}
/>

<Sheet
  open={sheet?.kind === 'new'}
  title={mt('categories.add')}
  closeLabel={mt('form.closeSheet')}
  onclose={close}
>
  {#if sheet?.kind === 'new'}
    <form
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        if (name !== '' && picked.length > 0) void move(picked, twin?.category ?? name);
      }}
    >
      <Field label={mt('categories.name')} bind:value={text} />
      {#if twin}
        <p role="status">{mt('categories.exists', { name: categoryName(twin.category) })}</p>
      {/if}
      <div role="group" aria-labelledby="pick-title">
        <h3 id="pick-title">{mt('categories.pick')}</h3>
        <Card padding="0">
          {#each charges as item, i (item.id)}
            <CheckRow
              first={i === 0}
              label={item.label}
              detail={nameOf(item.category.trim())}
              checked={picked.includes(item.id)}
              onchange={(on) =>
                (picked = on ? [...picked, item.id] : picked.filter((id) => id !== item.id))}
            />
          {/each}
        </Card>
      </div>
      {@render problem()}
      <Button type="submit" disabled={busy || name === '' || picked.length === 0}>
        {mt('categories.create')}
      </Button>
    </form>
  {/if}
</Sheet>

<style>
  p {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  h2,
  h3 {
    margin: 0;
    font-size: inherit;
  }
  h3 {
    margin-bottom: 0.375rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  h2 button,
  li button {
    width: 100%;
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.375rem 1rem;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }
  .name {
    min-height: 3rem;
    font-weight: 700;
  }
  li {
    border-top: 1px solid var(--separator);
  }
  li button {
    padding-left: 1.625rem;
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .count {
    flex: none;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .delete {
    padding-top: 0.75rem;
    border-top: 1px solid var(--separator);
  }
  .error {
    padding: 0.625rem 0.875rem;
    border-radius: 0.875rem;
    background: var(--coral-light);
    color: var(--on-accent);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .end {
    flex: none;
    height: 0.75rem;
  }
</style>
