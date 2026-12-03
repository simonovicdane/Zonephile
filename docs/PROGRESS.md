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
