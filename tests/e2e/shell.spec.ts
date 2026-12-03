import { expect, test } from '@playwright/test';

test('page loads with title, notice and Start audio button', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Zonephile');
  await expect(page.getByTestId('not-affiliated')).toHaveText(
    'Not affiliated with or endorsed by any mixer manufacturer.',
  );
  const start = page.getByRole('button', { name: 'Start audio' });
  await expect(start).toBeVisible();
  await start.click();
  await expect(page.getByRole('button', { name: 'Audio running' })).toBeVisible();
});

for (const width of [360, 1440]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
