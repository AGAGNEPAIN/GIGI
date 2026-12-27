import { expect, test, type Page } from '@playwright/test';
import { FLOW_MAP } from '../../src/ui/app/flow-map';
import { FLOWS } from '../fixtures/flows';

/**
 * Navigation test: one test per button of `FLOWS`. It opens the screen the button is on (in the state
 * given by `FLOW_MAP`), clicks the button for real, and checks that the destination screen is on display. A drift between the
 * app and the `FLOWS` table fails here. Screens not built yet (`implemented: false`) are skipped and
 * listed by the "coverage" test.
 */
const norm = (s: string) =>
  s
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

async function openScreen(page: Page, id: string, edgeKey?: string): Promise<void> {
  const e = FLOW_MAP[id]!;
  const o = (edgeKey && e.edgeOverrides?.[edgeKey]) || {};
  const seed = o.seed ?? e.seed;
  const day = o.today ?? e.today;
  const today = day ? `&today=${day}` : '';
  await page.goto(`/?seed=${seed}${today}#${o.path ?? e.path}`);
  await expect(page.locator(`[data-screen="${e.screen}"]`)).toBeVisible();
}

async function clickLabel(page: Page, label: string): Promise<void> {
  const wanted = norm(label);
  const handle = await page.evaluateHandle((w) => {
    const n = (s: string) =>
      s
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    const els = [
      ...document.querySelectorAll<HTMLElement>(
        'button, a, [role=button], [role=radio], [role=switch]',
      ),
    ];
    return (
      els.find((el) =>
        n(`${el.textContent ?? ''} ${el.getAttribute('aria-label') ?? ''}`).includes(w),
      ) ?? null
    );
  }, wanted);
  const el = handle.asElement();
  if (!el) throw new Error(`No button "${label}" on the screen`);
  await el.click();
}

test('coverage: every screen of FLOWS is mapped; unbuilt ones are listed', () => {
  const ids = new Set(FLOWS.flatMap((f) => f.nodes.map((n) => n.id)));
  for (const f of FLOWS)
    for (const n of f.nodes) for (const e of n.out) if (e.k !== 'missing') ids.add(e.to);
  const unmapped = [...ids].filter((id) => !FLOW_MAP[id]);
  expect(unmapped, 'screens of FLOWS missing from flow-map.ts').toEqual([]);
  const todo = Object.entries(FLOW_MAP)
    .filter(([, e]) => !e.implemented)
    .map(([id]) => id);
  console.log(
    `Screens built: ${Object.keys(FLOW_MAP).length - todo.length}/${Object.keys(FLOW_MAP).length}. Missing: ${todo.join(', ') || 'none'}`,
  );
  if (process.env.REQUIRE_ALL_SCREENS === '1') expect(todo).toEqual([]);
});

for (const flow of FLOWS) {
  test.describe(flow.title, () => {
    for (const node of flow.nodes) {
      const here = FLOW_MAP[node.id];
      for (const edge of node.out) {
        if (edge.k === 'missing' || edge.m === false) continue;
        const dest = FLOW_MAP[edge.to];
        const built = here?.implemented && dest?.implemented;
        const name = `${node.id} · "${edge.l}" → ${edge.to}`;
        (built ? test : test.fixme)(name, async ({ page }) => {
          await openScreen(page, node.id, `${edge.l}→${edge.to}`);
          await clickLabel(page, typeof edge.m === 'string' ? edge.m : edge.l);
          await expect(page.locator(`[data-screen="${dest!.screen}"]`)).toBeVisible();
        });
      }
    }
  });
}
