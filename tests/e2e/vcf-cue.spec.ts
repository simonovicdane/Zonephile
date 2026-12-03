/**
 * M4 offline-audio tests: shared filter routing, split cue, click-free switching.
 */
import { expect, test } from '@playwright/test';
import { toneLevelDb } from '../../src/engine/math/spectrum';

const SR = 48000;

/** Magnitude of one frequency (single-bin DFT, i.e. correlation with a sinusoid). */
function toneMag(y: readonly number[], freq: number, skip = 0.2): number {
  let re = 0;
  let im = 0;
  const start = Math.round(skip * SR);
  const w = (2 * Math.PI * freq) / SR;
  for (let n = start; n < y.length; n++) {
    re += y[n]! * Math.cos(w * n);
    im -= y[n]! * Math.sin(w * n);
  }
  return (2 * Math.hypot(re, im)) / (y.length - start);
}
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-12));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__zonephileAudio);
});

test('only the selected channel is filtered (LPF 200 Hz on ch2 cuts a 5 kHz tone ≥ 20 dB; ch1 unchanged)', async ({
  page,
}) => {
  const r = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const mixer = A.getMixer(A.MIXER_IDS[0]!);
    const defaults = window.__zonephileStore!.getState().values;
    const render = async (toneOn: string, filterCh2: boolean) => {
      const ctx = new OfflineAudioContext(1, sr, sr);
      const engine = await A.MixerAudioEngine.create(ctx, mixer);
      engine.applyAll(defaults, true);
      for (const ch of ['ch1', 'ch2']) engine.setParam(`${ch}.fader`, 0, true);
      engine.setParam('vcf.mode', 'lpf', true);
      engine.setParam('vcf.cutoff', 200, true);
      engine.setParam('vcf.resonance', 0, true);
      if (filterCh2) engine.setParam('ch2.vcfSelect', true, true);
      const osc = new OscillatorNode(ctx, { frequency: 5000 });
      const amp = new GainNode(ctx, { gain: 0.25 });
      osc.connect(amp).connect(engine.channelInput(toneOn));
      osc.start();
      return Array.from((await ctx.startRendering()).getChannelData(0));
    };
    return {
      ch2Dry: await render('ch2', false),
      ch2Wet: await render('ch2', true),
      ch1Dry: await render('ch1', false),
      ch1WithCh2Filtered: await render('ch1', true),
    };
  }, SR);
  const lvl = (a: number[]) => toneLevelDb(Float32Array.from(a), SR, 5000, 0.3);
  expect(lvl(r.ch2Dry) - lvl(r.ch2Wet)).toBeGreaterThanOrEqual(20);
  expect(Math.abs(lvl(r.ch1Dry) - lvl(r.ch1WithCh2Filtered))).toBeLessThan(0.1);
});

test('split cue: cue-only signal in the left ear, master-only in the right', async ({ page }) => {
  const { L, R } = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const mixer = A.getMixer(A.MIXER_IDS[0]!);
    const defaults = window.__zonephileStore!.getState().values;
    const ctx = new OfflineAudioContext(2, sr, sr);
    const engine = await A.MixerAudioEngine.create(ctx, mixer);
    engine.applyAll(defaults, true);
    engine.setOutputMode('headphones', true);
    engine.setParam('cue.split', true, true);
    engine.setParam('cue.level', 0, true);
    // ch1: cued, fader down → only in the cue bus (cue is pre-fader).
    engine.setParam('ch1.cue', true, true);
    engine.setParam('ch1.fader', -Infinity, true);
    // ch2: fader up, not cued → only in the master.
    engine.setParam('ch2.fader', 0, true);
    const tone = (ch: string, f: number) => {
      const o = new OscillatorNode(ctx, { frequency: f });
      o.connect(new GainNode(ctx, { gain: 0.25 })).connect(engine.channelInput(ch));
      o.start();
    };
    tone('ch1', 500);
    tone('ch2', 3000);
    const out = await ctx.startRendering();
    return { L: Array.from(out.getChannelData(0)), R: Array.from(out.getChannelData(1)) };
  }, SR);

  // Left = cue (500 Hz) only; right = master (3 kHz) only.
  expect(db(toneMag(L, 500)) - db(toneMag(L, 3000))).toBeGreaterThanOrEqual(40);
  expect(db(toneMag(R, 3000)) - db(toneMag(R, 500))).toBeGreaterThanOrEqual(40);
  expect(db(toneMag(L, 500))).toBeGreaterThan(-30);
  expect(db(toneMag(R, 3000))).toBeGreaterThan(-30);
});

test('switching filter mode or filter channel during playback makes no jump > 0.1', async ({
  page,
}) => {
  const { maxJump, nan } = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const mixer = A.getMixer(A.MIXER_IDS[0]!);
    const defaults = window.__zonephileStore!.getState().values;
    const ctx = new OfflineAudioContext(2, Math.round(sr * 1.2), sr);
    const engine = await A.MixerAudioEngine.create(ctx, mixer);
    engine.applyAll(defaults, true);
    for (const ch of ['ch1', 'ch2']) {
      engine.setParam(`${ch}.fader`, 0, true);
      const o = new OscillatorNode(ctx, { frequency: 1000 });
      o.connect(new GainNode(ctx, { gain: 10 ** (-12 / 20) })).connect(engine.channelInput(ch));
      o.start();
    }
    engine.setParam('vcf.cutoff', 2000, true);
    engine.setParam('vcf.resonance', 50, true);
    const events: [number, () => void][] = [
      [0.2, () => engine.setParam('ch1.vcfSelect', true)],
      [0.3, () => engine.setParam('vcf.mode', 'hpf')],
      [0.4, () => engine.setParam('vcf.mode', 'bpf')],
      [0.5, () => engine.setParam('vcf.mode', 'lpf')],
      [
        0.6,
        () => (engine.setParam('ch1.vcfSelect', false), engine.setParam('ch2.vcfSelect', true)),
      ],
      [0.75, () => engine.setParam('vcf.mode', 'hpf')],
      [0.9, () => engine.setParam('ch2.vcfSelect', false)],
    ];
    for (const [t, fn] of events) {
      void ctx.suspend(t).then(() => {
        fn();
        void ctx.resume();
      });
    }
    const y = (await ctx.startRendering()).getChannelData(0);
    let maxJump = 0;
    let nan = false;
    for (let i = 1; i < y.length; i++) {
      if (!Number.isFinite(y[i]!)) nan = true;
      maxJump = Math.max(maxJump, Math.abs(y[i]! - y[i - 1]!));
    }
    return { maxJump, nan };
  }, SR);
  expect(nan).toBe(false);
  expect(maxJump).toBeLessThanOrEqual(0.1);
});

test('FX send feeds its own meter and nothing reaches the master', async ({ page }) => {
  const r = await page.evaluate(async (sr) => {
    const A = window.__zonephileAudio!;
    const mixer = A.getMixer(A.MIXER_IDS[0]!);
    const defaults = window.__zonephileStore!.getState().values;
    const ctx = new OfflineAudioContext(2, sr, sr);
    const engine = await A.MixerAudioEngine.create(ctx, mixer);
    engine.applyAll(defaults, true);
    engine.setParam('ch1.fader', -Infinity, true); // channel itself silent in master
    engine.setParam('ch1.fxSend', 100, true);
    const o = new OscillatorNode(ctx, { frequency: 1000 });
    o.connect(new GainNode(ctx, { gain: 0.25 })).connect(engine.channelInput('ch1'));
    o.start();
    let meter = 0;
    void ctx.suspend(0.5).then(() => {
      meter = engine.readMeter('fx.sendMeter') ?? 0;
      void ctx.resume();
    });
    const out = await ctx.startRendering();
    let peak = 0;
    for (const v of out.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
    return { meter, peak };
  }, SR);
  expect(r.meter).toBeGreaterThan(0.3);
  expect(r.peak).toBeLessThan(1e-4);
});
