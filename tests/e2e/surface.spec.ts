import { expect, test, type Page } from '@playwright/test';

interface CtlInfo {
  id: string;
  type: string;
}

async function controls(page: Page): Promise<CtlInfo[]> {
  return page.evaluate(() => {
    const m = window.__zonephileStore!.getState().mixer!;
    return m.controls.map((c) => ({ id: c.id, type: c.type }));
  });
}

const valueOf = (page: Page, id: string) =>
  page.evaluate((cid) => {
    const v = window.__zonephileStore!.getState().values[cid];
    return v ? JSON.stringify(v) : null;
  }, id);

const sel = (id: string) => `[data-control-id="${id}"]`;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('svg.surface')).toBeVisible();
});

test('every control is rendered; every interactive control is focusable and changes on a key', async ({
  page,
}) => {
  const all = await controls(page);
  expect(all.length).toBeGreaterThan(40);
  for (const c of all) {
    const el = page.locator(sel(c.id));
    await expect(el, c.id).toHaveCount(1);
    if (c.type === 'meter' || c.type === 'label') continue;

    await el.focus();
    expect(
      await page.evaluate(() => document.activeElement?.getAttribute('data-control-id')),
      `${c.id} focusable`,
    ).toBe(c.id);

    const before = await valueOf(page, c.id);
    if (c.type === 'button') {
      await page.keyboard.press('Space');
    } else {
      await page.keyboard.press('ArrowUp');
      // A control already at its maximum can't go up; step down instead.
      if ((await valueOf(page, c.id)) === before) await page.keyboard.press('ArrowDown');
    }
    expect(await valueOf(page, c.id), `${c.id} changes`).not.toBe(before);
  }
});

test('filter-select buttons on channels 1–4 are mutually exclusive', async ({ page }) => {
  const ids = [1, 2, 3, 4].map((n) => `ch${n}.vcfSelect`);
  const pressed = () =>
    Promise.all(ids.map((id) => page.locator(sel(id)).getAttribute('aria-pressed')));

  for (const [i, id] of ids.entries()) {
    await page.locator(sel(id)).click();
    const p = await pressed();
    expect(p.filter((x) => x === 'true')).toHaveLength(1);
    expect(p[i]).toBe('true');
  }
  // Pressing the lit one releases it.
  await page.locator(sel(ids[3]!)).click();
  expect((await pressed()).every((x) => x === 'false')).toBe(true);
});

test('sliders expose real units in aria-valuetext', async ({ page }) => {
  const trim = page.locator(sel('ch1.trim'));
  await expect(trim).toHaveAttribute('role', 'slider');
  await expect(trim).toHaveAttribute('aria-valuetext', '0 dB');
  await trim.focus();
  await page.keyboard.press('End');
  await expect(trim).toHaveAttribute('aria-valuetext', '+10 dB');
  await expect(page.locator(sel('vcf.cutoff'))).toHaveAttribute('aria-valuetext', '20 kHz');
});

test('dragging a knob up raises it; double-click resets', async ({ page }) => {
  const knob = page.locator(sel('ch2.fxSend'));
  const box = (await knob.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 100, { steps: 5 });
  await page.mouse.up();
  const after = JSON.parse((await valueOf(page, 'ch2.fxSend'))!) as { norm: number };
  expect(after.norm).toBeGreaterThan(0.4);
  await knob.dblclick();
  expect(JSON.parse((await valueOf(page, 'ch2.fxSend'))!).norm).toBe(0);
});

test('clicking a switch position selects it', async ({ page }) => {
  const sw = page.locator(sel('ch1.xfAssign'));
  const box = (await sw.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(sw).toHaveAttribute('aria-valuetext', 'Y');
});

test('Labels toggle hides printed labels', async ({ page }) => {
  const label = page.locator(`${sel('ch1.trim')} .ctl-label`);
  await expect(label).toBeVisible();
  await page.getByRole('button', { name: 'Labels' }).click();
  await expect(label).toBeHidden();
});

test('Tab order follows document order of the surface', async ({ page }) => {
  const all = (await controls(page)).filter((c) => c.type !== 'meter' && c.type !== 'label');
  await page.locator(sel(all[0]!.id)).focus();
  for (const c of all.slice(1, 12)) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-control-id'))).toBe(
      c.id,
    );
  }
});

for (const width of [360, 1440]) {
  test(`no horizontal scroll at ${width}px, with snapshot`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('svg.surface')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Snapshot the panel only: its size depends on the viewport alone, while
    // page-level text (sources strip) reflows with each platform's font metrics.
    await expect(page.locator('svg.surface')).toHaveScreenshot(`surface-${width}.png`, {
      maxDiffPixelRatio: 0.03,
      animations: 'disabled',
    });
  });
}
