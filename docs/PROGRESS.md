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
