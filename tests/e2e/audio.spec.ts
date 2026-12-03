/**
 * Offline audio tests: build the real engine inside an OfflineAudioContext in
 * Chromium, render, and analyse the samples here in Node.
 */
import { expect, test } from '@playwright/test';
import { bandStats, toneLevelDb, transferMagnitudeDb } from '../../src/engine/math/spectrum';

const SR = 48000;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__zonephileAudio);
});

test('isolator at unity sums flat (±1 dB, 50 Hz–15 kHz) against the dry signal', async ({
  page,
}) => {
  const { x, y } = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const e = A.getMixer(A.MIXER_IDS[0]!).engine;
    const N = 2 ** 17;
    const ctx = new OfflineAudioContext(2, N, sr);
    const iso = new A.Isolator(
      ctx,
      e.isolator.crossoversHz.value as [number, number],
      e.isolator.crossoverOrder.value as number,
    );
    const buf = ctx.createBuffer(1, N, sr);
    const d = buf.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < N; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      d[i] = (s / 2 ** 32 - 0.5) * 0.5;
    }
    const src = new AudioBufferSourceNode(ctx, { buffer: buf });
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    src.connect(merge, 0, 0);
    src.connect(iso.input);
    iso.output.connect(merge, 0, 1);
    merge.connect(ctx.destination);
    src.start();
    const out = await ctx.startRendering();
    return { x: Array.from(out.getChannelData(0)), y: Array.from(out.getChannelData(1)) };
  }, SR);

  const h = transferMagnitudeDb(Float32Array.from(x), Float32Array.from(y), SR, 8192);
  const { min, max } = bandStats(h.freqs, h.db, 50, 15000);
  expect(min).toBeGreaterThanOrEqual(-1);
  expect(max).toBeLessThanOrEqual(1);
});

for (const [band, freq] of [
  ['lo', 100],
  ['hi', 8000],
] as const) {
  test(`killing ${band.toUpperCase()} drops a ${freq} Hz sine by at least 40 dB`, async ({
    page,
  }) => {
    const levels = await page.evaluate(
      async ({ sr, band, freq }) => {
        const A = window.__zonephileAudio!;
        const e = A.getMixer(A.MIXER_IDS[0]!).engine;
        const render = async (kill: boolean) => {
          const N = sr * 1;
          const ctx = new OfflineAudioContext(1, N, sr);
          const iso = new A.Isolator(
            ctx,
            e.isolator.crossoversHz.value as [number, number],
            e.isolator.crossoverOrder.value as number,
          );
          if (kill) iso.setBandGain(band, e.isolator.killGain.value as number, 0.01, true);
          const osc = new OscillatorNode(ctx, { frequency: freq });
          const amp = new GainNode(ctx, { gain: 0.25 });
          osc.connect(amp).connect(iso.input);
          iso.output.connect(ctx.destination);
          osc.start();
          const out = await ctx.startRendering();
          return Array.from(out.getChannelData(0));
        };
        return { open: await render(false), killed: await render(true) };
      },
      { sr: SR, band, freq },
    );
    const open = toneLevelDb(Float32Array.from(levels.open), SR, freq, 0.3);
    const killed = toneLevelDb(Float32Array.from(levels.killed), SR, freq, 0.3);
    expect(open).toBeGreaterThan(-16);
    expect(open - killed).toBeGreaterThanOrEqual(40);
  });
}

test('sweeping every control over 100 ms makes no NaN and no jump > 0.1 on a −12 dBFS 1 kHz sine', async ({
  page,
}) => {
  const results = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const mixer = A.getMixer(A.MIXER_IDS[0]!);
    const defaults = window.__zonephileStore!.getState().values;
    const firstLine = mixer.engine.channels.find((c) => c.kind === 'line')!.id;
    const fader = `${firstLine}.fader`;
    const assign = `${firstLine}.xfAssign`;
    const out: { id: string; maxJump: number; nan: boolean }[] = [];

    for (const c of mixer.controls) {
      if (c.type === 'meter' || c.type === 'label') continue;
      const N = Math.round(sr * 0.6);
      const ctx = new OfflineAudioContext(2, N, sr);
      const engine = await A.MixerAudioEngine.create(ctx, mixer);
      engine.applyAll(defaults, true);
      engine.setParam(fader, 0, true); // channel fader fully up (0 dB)
      if (c.id === 'xf.position' || c.id === 'xf.curve') engine.setParam(assign, 'x', true);

      const osc = new OscillatorNode(ctx, { frequency: 1000 });
      const amp = new GainNode(ctx, { gain: 10 ** (-12 / 20) });
      osc.connect(amp).connect(engine.channelInput(firstLine));
      osc.start();

      const steps = 20;
      for (let k = 0; k <= steps; k++) {
        const t = 0.2 + (k * 0.1) / steps;
        const norm = c.type === 'button' ? k % 2 : k / steps;
        void ctx.suspend(t).then(() => {
          engine.applyControl(c.id, A.deriveValue(c, norm));
          void ctx.resume();
        });
      }
      const buf = await ctx.startRendering();
      const y = buf.getChannelData(0);
      let maxJump = 0;
      let nan = false;
      for (let i = 1; i < y.length; i++) {
        const v = y[i]!;
        if (!Number.isFinite(v)) nan = true;
        const j = Math.abs(v - y[i - 1]!);
        if (j > maxJump) maxJump = j;
      }
      out.push({ id: c.id, maxJump, nan });
    }
    return out;
  }, SR);

  expect(results.length).toBeGreaterThan(40);
  for (const r of results) {
    expect(r.nan, `${r.id} produced NaN`).toBe(false);
    expect(r.maxJump, `${r.id} jump`).toBeLessThanOrEqual(0.1);
  }
});

test('Start audio builds the engine and the sources strip becomes usable', async ({ page }) => {
  await expect(page.getByText('Press Start audio to load sources.')).toBeVisible();
  await page.getByRole('button', { name: 'Start audio' }).click();
  await expect(page.getByRole('button', { name: 'Audio running' })).toBeVisible();
  const card = page.getByTestId('source-ch1');
  await card.getByRole('combobox').selectOption({ label: '1 kHz sine' });
  await card.getByRole('button', { name: /play/i }).click();
  // Raise ch1's fader and watch the master meter move.
  await page.evaluate(() => window.__zonephileStore!.getState().setNorm('ch1.fader', 1));
  await expect
    .poll(
      () => page.evaluate(() => window.__zonephileStore!.getState().values['master.meterL']!.norm),
      { timeout: 5000 },
    )
    .toBeGreaterThan(0.3);
});
