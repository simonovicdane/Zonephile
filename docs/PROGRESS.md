# Progress log

One dated entry per session: what shipped, what's next, assumptions made.

## 2026-12-03 — M0 Skeleton

**Shipped**

- Vite + React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) scaffold, written by hand rather than through `npm create vite`.
- Scripts: `dev`, `build`, `lint` (ESLint + Prettier check), `typecheck`, `test`, `test:e2e`, `validate`, `gen:types`, `check`.
- `validate-mixers.ts` (Ajv 2020 over `mixers/*/*.json` against `schemas/<file>.schema.json`) and `gen-types.ts` (json-schema-to-typescript → `src/schema/generated.ts`). Both are no-ops until M1 adds schemas and mixers.
- Vite `base` comes from `VITE_BASE`, which `pages.yml` sets to `/<repo-name>/`.
- CI (`ci.yml`: check + Playwright Chromium) and Pages deploy (`pages.yml`, on push to `main`).
- LICENSE (Apache-2.0), LICENSE-DATA (CC BY 4.0), TRADEMARKS.md, README, PR template, TUNABLES stub.
- App shell: title "mixdrill", "Start audio" button (lazy AudioContext), and a footer with the non-affiliation notice.
- Tests: Vitest (app name has no brand; exact notice text) and Playwright (title, notice, Start audio; no horizontal scroll at 360 and 1440 px).

**Assumptions / notes**

- Work is on branch `claude/peaceful-meitner-igd8mj` instead of `m0-skeleton`, because this cloud session can only push there.
- `@eslint/js` is not on the approved list, so ESLint uses only `typescript-eslint`'s recommended config.
- `playwright.config.ts` accepts an optional `PW_CHROMIUM_PATH` to use a preinstalled Chromium. CI ignores it and installs its own browser.
- "mixdrill" is still the placeholder name. The repo is `Zonephile`.

**Next**

- 🛑 Checkpoint 0: Dane confirms the name, repo and Pages URL, then merges to `main` and enables Pages.
- Then M1: schemas, loader and mixer data.

## 2026-12-03 — Checkpoint 0

- Dane confirmed the name **Zonephile** (typed "Zonephlie"; read as a typo of the repo name) and the Pages URL `https://simonovicdane.github.io/Zonephile/`.
- Renamed the app: page title, `APP_NAME`, `package.json` name (`zonephile`), README.
- Creating `main` from this session was blocked by the session's permission check, so Dane creates `main`, merges the PR and enables Pages.

## 2026-12-03 — M1 Schema/loader/data and M2 Surface

**Shipped**

- `schemas/surface.schema.json` and `schemas/engine.schema.json` (JSON Schema 2020-12). Engine values carry `{ value, source, note }`; `assumed` requires a note.
- Loader (`src/schema/loader.ts`): validate → expand templates (`use`) and nested `repeat` groups with `{n}` → validate each resolved control → check duplicate ids, panel bounds, binds against engine paths (with kind and enum-value matching) and orphan engine paths. Errors are collected and readable.
- Engine paths are generated from `channels × channelKinds[kind].params` plus `globalParams`, with no mixer-specific code.
- `mixers/xone43-style/{surface,engine}.json`: 58 controls on a provisional 320 × 360 mm grid.
- `docs/TUNABLES.md` lists every assumed and design value.
- Zustand store keyed by control id: normalized position plus derived engineering value, exclusive groups, reset, and the Labels toggle.
- Shared interaction hooks (`src/surface/interaction.ts`): relative drag with shift ×0.1 fine, a non-passive wheel listener, double-click or Ctrl/Cmd-click reset, keyboard (arrows, Shift+arrows, PageUp/Down, Home/End, Space/Enter), and ARIA slider/button with real-unit `aria-valuetext`.
- SVG components: Knob, Fader (also the crossfader), Button, Choice (button-group and switch), Meter (peak hold), Label. `SurfaceRenderer` is one mm-unit SVG scaled to fit.
- Tests: 42 unit (loader, 9 invalid fixtures, tapers, store, geometry) and 12 e2e (every control focusable and changes on a key, filter-select exclusivity, units, drag, switch click, Labels toggle, Tab order, no horizontal scroll plus snapshots at 360 and 1440 px).

**Assumptions / notes**

- The Mic/Aux control set (gain, HI, LO, level) and the whole layout are placeholders until checkpoint 1.
- The FX send knob is labelled "FX" rather than using the manufacturer's feature name.
- Continuous `default` and `detents` are normalized positions (0..1). Isolator and level knobs reuse the engine's taper tables through `taper: { type: "engine", ref }`.
- The mixer id and folder `xone43-style` follow the plan, but contain a brand token. Dane to decide at checkpoint 1.
- Screenshot baselines were made with this environment's Chromium. CI may need them regenerated if font rendering differs.
- Work went to branch `claude/peaceful-meitner-igd8mj`, because this session can only push there.

**Next**

- 🛑 Checkpoint 1: Dane reviews the layout and supplies corrections or measurements.
- Then M3 (audio core).

## 2026-12-03 — M3 Audio core

**Shipped**

- Engine (`src/engine/`), built entirely from `engine.json`:
  - Channel strip in `signalOrder` order: trim → isolator → VCF insert (dry until M4) → fader → crossfader assign. Cue and FX taps sit after the stage named in `taps`.
  - Isolator: Linkwitz-Riley crossovers from native biquads, with an all-pass on the low band so the three bands sum flat. Remember that Web Audio's lowpass/highpass Q is in dB while allpass Q is linear.
  - Crossfader laws (dipped, dipless, fast-cut) with X/OFF/Y assign.
  - Master: level → tanh WaveShaper (4× oversample) → output, with L/R analyser meters.
  - Every parameter change goes through `setTargetAtTime` (`smoothParam`), using the 3 ms or 10 ms τ from data.
- Pure math with tests: crossfader, Butterworth/LR Qs, tanh curve, meter mapping, FFT, H1 transfer estimator, tone level.
- Sources: generated test signals (pink noise, 1 kHz sine, log sweep, 120 BPM click), `ChannelPlayer` (file decode, play/pause, back to start, loop, pitch ±8 % via smoothed `playbackRate`), and the Sources strip UI. Mic/Aux has test signals only.
- Runtime: Start audio builds the engine and players, keeps the engine in sync with the store, and drives the meters each frame.
- Output selector (Master/Headphones). Headphones mirrors Master until M4.
- Offline-audio Playwright tests: isolator flat ±1 dB from 50 Hz to 15 kHz; LO kill on 100 Hz and HI kill on 8 kHz both ≥ 40 dB; every control swept over 100 ms with no NaN and no sample jump > 0.1; Start audio → a sine on ch1 moves the master meter.

**Assumptions / notes**

- The isolator crossover order moved into data (`isolator.crossoverOrder`, assumed 8). The plan's LR4 only gives about 26 dB of kill at 8 kHz, and the plan's own kill test requires ≥ 40 dB.
- New data fields: `meters.rangeDb` [−18, +18] and `master.softClipHeadroom` 4 (design).
- `src/testing/expose.ts` puts the engine classes on `window.__zonephileAudio` so offline tests can build the real graph in the page.

**Next**

- 🛑 Checkpoint 2: Dane mixes two tracks and gives a listen verdict (kill feel, crossfader cut, master saturation). Tunables are adjusted in JSON only.
- Then M4: shared VCF worklet, cue system, FX send stub.

## 2026-12-03 — M4 Shared filter, cue, FX send stub

**Shipped**

- The VCF is one AudioWorklet (`zonephile-vcf`) running a Zavalishin TPT state-variable filter, stereo and per sample. Saturation is tanh in the `ic1eq` feedback, and a mode switch crossfades over `softSwitchMs`. Cutoff is clamped to 0.45·fs, and Q maps exponentially over `qRange`. The math lives in `src/engine/math/svf.ts`, and `process()` allocates nothing (audited).
- Filter routing: each channel's VCF insert is dry/send/return. Only the selected channel's send and return are open, and switching crossfades with the fast τ. With nothing selected the VCF gets silence.
- Cue: pre-fader cue taps feed a cue bus. Cue/Mix blends cue ↔ master, Phones sets the level, and Split puts mono cue in the left ear and mono master in the right. Output "Headphones" now plays the headphone mix.
- FX send stub: per-channel sends feed an FX bus with its own meter (`fx.sendMeter`, added to the data). The return is muted, and the tooltip says "send only".
- Tests: SVF reference equality, −3 dB within 5 %, 10 s sweep stability at max Q. Offline audio: only the selected channel is filtered (≥ 20 dB on 5 kHz, ch1 unchanged); split cue separates the ears by ≥ 40 dB; switching filter mode or channel makes no jump > 0.1; FX send reaches its meter but not the master.
- CI fix: screenshot tests now capture the panel SVG only, because CI's font metrics shifted full-page captures.

**Next**

- 🛑 Checkpoint 2, still open: Dane's listen test on real tracks.
- M5: Locate drill.
