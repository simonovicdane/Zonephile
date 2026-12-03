/**
 * M5 exit tests: a scripted Locate round completes and records 15 timings; the
 * drill still works when localStorage throws.
 */
import { expect, test, type Page } from '@playwright/test';

const KEY = 'zonephile.drill.locate.xone43-style';

async function currentTarget(page: Page): Promise<string> {
  const id = await page.getByTestId('drill-prompt').getAttribute('data-target-id');
  if (!id) throw new Error('no target');
  return id;
}

async function playRound(page: Page, how: 'click' | 'keyboard') {
  for (let i = 0; i < 15; i++) {
    await expect(page.locator('.drill-count')).toHaveText(`${i + 1} / 15`);
    const id = await currentTarget(page);
    const control = page.locator(`[data-control-id="${id}"]`);
    if (how === 'click') await control.click();
    else {
      await control.focus();
      await page.keyboard.press('Enter');
    }
  }
}

test('a scripted round completes, records 15 timings and fills the stats panel', async ({
  page,
}) => {
  await page.goto('/');
  const before = await page.evaluate(() => window.__zonephileStore!.getState().values);

  await page.getByRole('button', { name: 'Locate drill' }).click();
  await expect(page.locator('svg.surface')).toHaveClass(/labels-hidden/);

  // One wrong pick first: red flash on it, then the target pulses after 2 s.
  const first = await currentTarget(page);
  const wrong = first === 'master.level' ? 'cue.level' : 'master.level';
  await page.locator(`[data-control-id="${wrong}"]`).click();
  await expect(page.locator(`[data-drill-mark="wrong"] [data-control-id="${wrong}"]`)).toHaveCount(
    1,
  );
  await expect(page.locator(`[data-drill-mark="pulse"] [data-control-id="${first}"]`)).toHaveCount(
    1,
    { timeout: 4000 },
  );

  await playRound(page, 'click');

  const results = page.getByTestId('drill-results');
  await expect(results).toBeVisible();
  await expect(page.getByTestId('round-times').locator('li')).toHaveCount(15);
  await expect(page.getByTestId('round-median')).toHaveText(/\d+\.\d\d s/);
  await expect(page.getByTestId('slowest').locator('li')).not.toHaveCount(0);
  await expect(page.getByTestId('recent-rounds').locator('li')).toHaveCount(1);
  await expect(results).toContainText('1 missed');

  // Labels come back, and picking never moved a control.
  await expect(page.locator('svg.surface')).not.toHaveClass(/labels-hidden/);
  const after = await page.evaluate(() => window.__zonephileStore!.getState().values);
  for (const id of Object.keys(before)) {
    if (id.includes('meter')) continue;
    expect(after[id]!.norm, id).toBe(before[id]!.norm);
  }

  // Stored: 15 attempts across controls, one miss, one round.
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
  const ctl = Object.values(stored.controls) as { attempts: number; misses: number }[];
  expect(ctl.reduce((n, c) => n + c.attempts, 0)).toBe(15);
  expect(ctl.reduce((n, c) => n + c.misses, 0)).toBe(1);
  expect(stored.rounds).toHaveLength(1);
});

test('the drill works by keyboard with localStorage throwing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage blocked');
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Locate drill' }).click();
  await playRound(page, 'keyboard');
  await expect(page.getByTestId('drill-results')).toBeVisible();
  await expect(page.getByTestId('round-times').locator('li')).toHaveCount(15);
  await expect(page.getByText("Stats can't be saved")).toBeVisible();
  await expect(page.getByTestId('not-affiliated')).toBeVisible();
});
