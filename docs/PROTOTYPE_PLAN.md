# Prototype plan — mixer-surface trainer

*Put this file at `docs/PROTOTYPE_PLAN.md`. Source: the "Mixer surface simulator research" report in the project.*

## Goal of the prototype

A web page on GitHub Pages where you can:

1. See every control of a 4+1 channel Xone:43-style mixer, drawn in original SVG, and drag/click/keyboard every one of them.
2. Load your own tracks (or built-in test tones) on channels 1–4 and **mix them**: trim, 3-band isolator with full kill, channel faders, crossfader with X/OFF/Y assign and three curves, the single shared filter, master with soft clipping, meters, and headphone cue (split-cue mode).
3. Run a **Locate drill**: labels hidden, a prompt names a control, you click it, and your time is recorded.

Everything mixer-specific comes from JSON. That is the real test of the prototype: the engine and renderer are generic, the Xone:43-style mixer is just the first data file.

**Out of scope for the prototype** (do not build, even if easy): MIDI, a second output device / 4-channel interface cue, State and Ear drills, effects beyond a send-bus stub, waveform displays, beat detection, sync, key-lock, Tauri/Electron, three.js, a second mixer, mobile Safari fixes beyond "doesn't crash".

---

## Decisions already made

| Area | Choice |
|---|---|
| Build | Vite + TypeScript (strict) |
| UI | React 19, function components, SVG for the surface |
| State | Zustand store keyed by control id |
| Audio | Web Audio native nodes + one AudioWorklet (the filter) |
| Schema | JSON Schema draft 2020-12, validated with Ajv; TS types generated with `json-schema-to-typescript` |
| Tests | Vitest (unit, pure math), Playwright Chromium (e2e + OfflineAudioContext audio tests) |
| Lint/format | ESLint (typescript-eslint) + Prettier |
| CI/hosting | GitHub Actions → GitHub Pages |
| Licences | Apache-2.0 for code; CC BY 4.0 for `mixers/**` JSON and SVG art |
| Working name | `mixdrill` (placeholder — Dane confirms at checkpoint 0; must contain no brand names) |

**Approved dependencies:** `react`, `react-dom`, `zustand`, `ajv`, `ajv-formats`, and dev deps `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@playwright/test`, `eslint`, `typescript-eslint`, `prettier`, `json-schema-to-typescript`, `tsx`. Anything else: ask first.

---

## Repo layout (target)

```
.
├── CLAUDE.md
├── LICENSE                    # Apache-2.0
├── LICENSE-DATA               # CC BY 4.0, applies to mixers/**
├── TRADEMARKS.md              # "modeled on" notice, no affiliation, how to report
├── README.md
├── docs/
│   ├── PROTOTYPE_PLAN.md      # this file
│   ├── PROGRESS.md            # session log
│   └── TUNABLES.md            # every assumed value, why, and how to measure it
├── .github/
│   ├── workflows/ci.yml       # check + e2e on PRs
│   ├── workflows/pages.yml    # deploy main to Pages
│   └── pull_request_template.md  # incl. "I drew all artwork myself" checkbox
├── schemas/
│   ├── surface.schema.json
│   └── engine.schema.json
├── mixers/
│   └── xone43-style/
│       ├── surface.json
│       └── engine.json
├── scripts/
│   ├── validate-mixers.ts     # ajv over every mixers/*/*.json
│   └── gen-types.ts           # schemas → src/schema/generated.ts
├── src/
│   ├── main.tsx, App.tsx
│   ├── schema/                # generated types + loader/expander
│   ├── state/                 # zustand store, control values
│   ├── bindings/              # control id → engine path → param setter
│   ├── surface/               # Knob, Fader, Crossfader, Button, ButtonGroup, Switch, Meter, SurfaceRenderer
│   ├── engine/
│   │   ├── math/              # tapers, curves, cutoff map, dB helpers (pure, unit-tested)
│   │   ├── graph.ts           # builds the audio graph from engine.json
│   │   ├── channel.ts         # trim → isolator → fader → xf assign
│   │   ├── isolator.ts        # LR4 3-way split
│   │   ├── vcf/               # worklet processor + node wrapper
│   │   ├── crossfader.ts
│   │   ├── master.ts          # sum, soft clip, meters
│   │   └── cue.ts             # cue bus, cue/mix blend, split cue
│   ├── sources/               # per-channel file player + test-signal generator
│   └── drills/                # locate drill + stats
└── tests/
    ├── unit/
    ├── fixtures/              # valid + deliberately invalid mixer files
    └── e2e/
```

---

## Milestones

Each milestone ends with **exit tests** that must pass in CI before the PR merges.

### M0 — Skeleton (est. 1 session)

Tasks
1. `npm create vite@latest` (react-ts), set `strict: true`, add ESLint + Prettier.
2. Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `validate`, `gen:types`, and `check` (= lint + typecheck + validate + test).
3. Vite `base` set from an env var so Pages serves from `/<repo-name>/`.
4. `ci.yml` runs `check` and `test:e2e` (Playwright Chromium only). `pages.yml` builds and deploys `main`.
5. Add LICENSE, LICENSE-DATA, TRADEMARKS.md, README (one-paragraph pitch + "modeled on" line + non-affiliation notice), PR template, CLAUDE.md, empty `docs/PROGRESS.md`, `docs/TUNABLES.md` stub.
6. App shell: title "mixdrill" (or confirmed name), footer with the non-affiliation notice, a "Start audio" button (AudioContext needs a user gesture).

Exit tests
- `npm run check` passes; one trivial Vitest and one Playwright test (page loads, notice visible) pass in CI.
- If `gh` is authenticated, create the repo and enable Pages; otherwise print the exact commands for Dane.

🛑 **Checkpoint 0** — Dane confirms the project name, repo name and Pages URL contain no brand names, and that the blank page is live.

### M1 — Schema, loader, and the mixer data (est. 1–2 sessions)

Tasks
1. Write `surface.schema.json` supporting: `schemaVersion`, `id`, `meta` (`name`, `modeledOn`, `notAffiliated: true`, `license`, `referenceUrl`), `panel` (`width`, `height`, `units: "mm"`, `provisional`), `templates`, `controls`. Control types: `knob`, `fader`, `crossfader`, `button` (`toggle` | `momentary`, optional `exclusiveGroup`), `button-group`, `switch` (named `positions`), `meter`, `label`. Common fields: `id`, `label`, `x`, `y` (mm, centre point), `bind`, `range`, `unit`, `default`, `taper`, `detents`, `sweepDeg`, `use` (template ref), plus a `repeat` group (`count`, `dx`, `dy`, `idPattern`, `children`) with `{n}` substitution.
2. Write `engine.schema.json`: channels (count, kind `line` | `mic`), isolator (`crossovers` Hz, band gain range, `killGain`), `vcf` (`instances: 1`, modes, cutoff map, Q range, `softSwitchMs`, default mode), crossfader (`curves` with parameters), `signalOrder` (ordered list of stage names per channel), meters (`zeroDbfs`, segments), cue (`splitCue: true`), `smoothing` (τ per param class). Every numeric that isn't from the user guide carries `"source": "assumed"` and a `note`.
3. Loader in `src/schema/`: load JSON → validate with Ajv → expand `templates`/`use` and `repeat` → return a flat, typed `ResolvedControl[]` with concrete ids (`ch3.eq.lo`) and absolute mm positions.
4. `scripts/validate-mixers.ts` and `gen-types.ts`. CI fails on any invalid mixer file.
5. Author `mixers/xone43-style/surface.json` and `engine.json` (see **Mixer data** below).
6. Fill `docs/TUNABLES.md` from every `"source": "assumed"` field.

Exit tests
- Unit: loader expands the 4-channel `repeat` into the right ids; template fields merge with per-control overrides winning; `{n}` substitution works in `id` and `bind`.
- Unit: each file in `tests/fixtures/invalid/` (missing id, duplicate id, unknown type, bad bind path, `x` outside panel) is rejected with a readable error.
- Unit: every `bind` in `surface.json` resolves to a path the engine declares, and every engine path has at least one control (no orphans either way).

### M2 — Surface (est. 2–3 sessions)

Tasks
1. `SurfaceRenderer` draws the panel as one `<svg viewBox="0 0 W H">` in millimetres, scaling to fit the window, no horizontal scroll down to 360 px wide.
2. Components, all generic and driven only by `ResolvedControl`:
   - **Knob**: vertical drag (shift = fine ×0.1), wheel, double-click resets to default (Cmd/Ctrl-click also), detent snap within `width`, arc indicator over `sweepDeg`.
   - **Fader / Crossfader**: drag along track, click-to-jump off by default, double-click reset.
   - **Button**: toggle/momentary, lit state, `exclusiveGroup` (pressing one releases the others; pressing the lit one releases it).
   - **ButtonGroup / Switch**: discrete positions.
   - **Meter**: vertical LED bar, segment count from data, peak hold.
3. Pointer Events with `setPointerCapture` (multi-touch works for free). Keyboard: Tab order follows channel strips left→right, top→bottom; arrows step, Shift+arrows fine-step, Home/End min/max, Enter/Space for buttons.
4. ARIA: knobs/faders are `role="slider"` with `aria-valuenow`/`aria-valuetext` in real units ("−12 dB", "1.2 kHz"); buttons are `aria-pressed`.
5. Visual style: original, schematic-clean, dark panel. No attempt to look like a photo. Labels rendered from data; a **"Labels" toggle** hides them (needed for drills).
6. Values live in the Zustand store as **normalized 0–1** plus the derived engineering value; the store is the single source of truth.

Exit tests
- E2E: for every control id in the resolved surface, the element exists, is focusable, and changes store value on ArrowUp (or Space for buttons).
- E2E: VCF filter-select buttons on ch1–4 are mutually exclusive.
- E2E: page has no horizontal scroll at 360 px and 1440 px widths; screenshot snapshots committed for both.

🛑 **Checkpoint 1** — Dane reviews the layout against his own knowledge of the 43 (and a real unit if he can get to one) and supplies corrections or measurements.

### M3 — Audio core (est. 3–4 sessions)

Tasks
1. **Sources** (outside the mixer panel, a slim strip above it): per channel 1–4, a file picker (decodeAudioData), play/pause, cue-to-start, loop toggle, pitch slider ±8% via `playbackRate`. Plus a **test-signal menu**: pink noise, 1 kHz sine, log sine sweep 20 Hz–20 kHz, 120 BPM click. Mic/Aux channel: test signals only (no getUserMedia in the prototype).
2. **Channel strip** built from `engine.json` `signalOrder`. Default order (until checkpoint verification): `trim → isolator → [vcf insert if selected] → channel fader → crossfader assign → master sum`. Cue tap and X:FX send tap are **pre-fader**, after the isolator (assumed; flag in TUNABLES).
3. **Trim**: GainNode, ±10 dB.
4. **Isolator**: 3-way Linkwitz-Riley 4th-order split at 310 Hz and 3.8 kHz (each LR4 = two cascaded Butterworth biquads, Q 0.7071). Low = LP310; mid = HP310 → LP3800; high = HP310 → HP3800. Compensate the low band with an allpass at 3.8 kHz so the sum stays flat. Each band → GainNode. Knob taper: bottom of travel = `killGain` (0), centre detent = unity, top = +6 dB.
5. **Channel fader** taper (assumed, in data): `[[0, -inf], [0.1, -60], [0.5, -20], [0.75, -8], [1, 0]]` dB, linear interpolation in dB.
6. **Crossfader** (x = 0 full X side, 1 full Y side), curve from the curve switch:
   - dipless: gX = cos(πx/2), gY = sin(πx/2)
   - dipped: gX = 1 − x, gY = x
   - fast-cut: gX = min(1, (1 − x)/c), gY = min(1, x/c), with c = 0.03 (assumed)
   - Channels assigned OFF bypass the crossfader at unity.
7. **Master**: sum → master level → WaveShaper soft clip (tanh curve, `oversample = "4x"`) → destination. Meter 0 = −18 dBFS (assumed). Meters read AnalyserNode time-domain data on `requestAnimationFrame` (peak with ~1.5 s hold, ~300 ms release).
8. **Smoothing** on every param via `setTargetAtTime`: τ = 10 ms default, 3 ms crossfader and buttons-that-mute.
9. **Output mode** selector (outside the panel): "Master" (speakers) or "Headphones" (you hear the cue system — see M4). Until M4, Headphones just mirrors Master.

Exit tests (unit, pure math)
- Crossfader: dipless gives −3.01 dB on both sides at x = 0.5 (±0.05 dB); dipped −6.02 dB; fast-cut is unity for the opposite side once x ≥ c.
- Tapers: isolator knob at 0 → gain 0, at centre → 1.0, at top → 2.0 (±0.01); fader taper hits each table point.

Exit tests (Playwright, OfflineAudioContext in Chromium)
- Isolator flatness: white noise through all three bands at unity, compared with the dry signal, magnitude within ±1 dB from 50 Hz to 15 kHz. If it fails, fix the compensation, not the tolerance.
- Kill: with LO killed, a 100 Hz sine drops ≥ 40 dB; with HI killed, an 8 kHz sine drops ≥ 40 dB.
- No NaNs / no clicks: a sweep of each param over 100 ms produces no sample-to-sample jump > 0.1 on a 1 kHz sine at −12 dBFS.

🛑 **Checkpoint 2** — Dane mixes two of his own tracks and gives a listen verdict (isolator kill feel, crossfader cut, how hard the master saturates). Tunables get adjusted in JSON only.

### M4 — Shared filter, cue, and X:FX stub (est. 2–3 sessions)

Tasks
1. **VCF AudioWorklet** — one instance total. Zavalishin TPT state-variable filter, stereo, per-sample:
   ```
   g = tan(π·fc/fs);  k = 1/Q
   a1 = 1/(1 + g(g + k));  a2 = g·a1;  a3 = g·a2
   v3 = x − ic2eq
   v1 = a1·ic1eq + a2·v3
   v2 = ic2eq + a2·ic1eq + a3·v3
   ic1eq = 2·v1 − ic1eq;  ic2eq = 2·v2 − ic2eq
   LP = v2;  BP = v1;  HP = x − k·v1 − v2
   ```
   For "WILD" resonance, apply `tanh` to `v1` in the feedback (ic1eq) path; cap Q so it never self-oscillates (Q range in data, assumed 0.5–12). Cutoff param via `AudioParam` (a-rate), mapped from the knob with `fc = 20·1000^x`, clamped below 0.45·fs. Mode switch crossfades old→new output over `softSwitchMs` (10 ms). Power-up mode LPF.
   Before wiring it in, verify the math in a Vitest test against a reference implementation of the same equations running on a Float32Array (impulse response, −3 dB point within 5% of fc for Q = 0.707).
2. **Filter routing**: the channel whose Filter Select is lit has the VCF inserted at its `[vcf insert]` point; all other channels pass dry. Switching channels crossfades out of the old insert and into the new one (no click). With none selected, the VCF is idle.
3. **Cue system**: per-channel cue buttons sum pre-fader cue taps into a cue bus. Cue/Mix knob blends cue bus ↔ master. Cue level knob. **Split Cue** on: left ear = mono cue bus, right ear = mono master. Output mode "Headphones" now plays this headphone mix.
4. **X:FX stub**: each channel's X:FX knob feeds a send bus with its own meter. No effect processing; the return is muted. Label it clearly in the UI tooltip as "send only in this prototype".

Exit tests
- Unit: TPT SVF reference passes the −3 dB and stability tests (no NaN/inf over a 10 s full-range cutoff sweep at max Q).
- Playwright offline: only the selected channel is filtered (LPF at 200 Hz on ch2 attenuates a 5 kHz tone on ch2 by ≥ 20 dB and leaves ch1 unchanged).
- Playwright offline: split cue puts cue-only signal in L and master-only in R (correlation check).
- Playwright: switching filter modes or source channel during playback produces no jump > 0.1.

### M5 — Locate drill (est. 1–2 sessions)

Tasks
1. Drill mode button. On start: labels hidden, a prompt shows a control's human name built from data (e.g. "Channel 3 · Filter select"). Click the right control → green flash, next prompt. Wrong control → red flash on it, the right one pulses after 2 s.
2. Rounds of 15 prompts, sampled with a weight toward controls you've been slow or wrong on.
3. Stats in localStorage (try/catch; works without storage): per control id, attempts, misses, median time. A results panel shows your slowest five and a per-round median.
4. Keyboard path: in drill mode, Tab-focus + Enter counts as a click, so the drill is accessible.

Exit tests
- E2E: a scripted run of a round completes, records 15 timings, and the stats panel shows them.
- E2E: drill still works with localStorage throwing.

🛑 **Checkpoint 3 (prototype done)** — Dane does three rounds on three days and checks whether his median Locate time drops. That's the go/no-go signal for the next phase (MIDI, State drills, second mixer).

---

## Mixer data for `mixers/xone43-style/`

Facts from the A&H user guide (state these in our own words; `source: "user-guide"`):

| Item | Value |
|---|---|
| Channels | 4 phono/line stereo + 1 mic/aux |
| Trim | ±10 dB per main channel |
| Isolator/EQ | HF 3.8 kHz, MF 1 kHz, LF 310 Hz; +6 dB max boost; full cut at minimum |
| Filter | One shared state-variable VCF, HPF/BPF/LPF, 20 Hz–20 kHz, resonance "mild" to "wild", soft-switched, LPF at power-up; assigned per channel via Filter Select (1–4) |
| Crossfader | Dipped / dipless / fast-cut curves; per-channel X / OFF / Y assign |
| Cue | Pre-fader; cue/mix blend; split cue (cue left, programme right) |
| X:FX | Per-channel dry→wet send |
| Meter | Master 0 = +4 dBu at XLR out |

Assumed (`source: "assumed"`, list each in `docs/TUNABLES.md` with how to measure it on a real unit):

| Item | Default | How to measure later |
|---|---|---|
| Kill depth | full (gain 0) | Tone at each band centre, kill, measure residual |
| Filter slope | 12 dB/oct (2-pole SVF) | Sweep tone across cutoff, fit slope |
| Resonance max Q | 12, tanh-limited | Peak height at max resonance |
| Crossfader fast-cut point | 3% of travel | Tone on X, step fader, find full-level position |
| Crossfader curve laws | cos/sin, linear | Level at 10% steps |
| Channel fader taper | table above | Level at 10% steps |
| Signal order | trim → iso → vcf → fader → xf | Block diagram in the full user-guide PDF |
| Cue / X:FX tap point | post-iso, pre-fader | Block diagram |
| Meter segments, 0 dB = −18 dBFS | 12 segments | Count on unit; ours is a design choice |
| Panel size and control positions | provisional grid | Ruler/calipers on a real unit or official dimensions |

**Layout rule:** until Dane supplies measurements, use a provisional grid (`panel.provisional: true`, real overall proportions of a 4+1 channel DJ mixer, controls in the correct *order and grouping* per strip). Do not estimate positions from photos. When measurements arrive, only `x`/`y` and `panel` change.

If the user-guide PDF is reachable from your environment, read its block diagram to set `signalOrder` and tap points, cite the page in the field's `note`, and change `source` to `"user-guide"`. Do not copy the diagram image into the repo.

---

## Definition of done (prototype)

- Live on GitHub Pages under a brand-free URL.
- Every control of the 4+1 mixer is on screen, operable by mouse, touch, and keyboard, and bound to the engine.
- Two or more of your own tracks can be mixed with trim, isolator kills, faders, crossfader (all three curves), the shared filter on any one channel, master saturation and metering, and split-cue headphones.
- The Locate drill runs and records stats.
- CI is green: schema validation, unit math tests, offline audio tests, e2e.
- `docs/TUNABLES.md` lists every assumed value; `TRADEMARKS.md` and the on-page notice are present; no third-party audio or imagery in the repo.
