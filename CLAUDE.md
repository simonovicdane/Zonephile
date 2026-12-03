# CLAUDE.md — standing rules for this repo

This repo is a browser-based **mixer-surface trainer**: a faithful, interactive copy of a DJ mixer's control layout, with a real Web Audio engine and drills that teach where every control is. The first target is a 4+1 channel analog DJ mixer modeled on the Allen & Heath Xone:43.

The work plan lives in `docs/PROTOTYPE_PLAN.md`. Read it before starting any task. Progress is logged in `docs/PROGRESS.md`.

## How to work

- Work **one milestone at a time**, on a branch named `m<N>-<slug>` (e.g. `m2-surface`). Open a PR to `main` when the milestone's exit tests pass.
- Start each milestone in plan mode: restate the tasks, list the files you'll touch, then build.
- Commit after each task with a conventional-commit message (`feat(engine): add LR4 isolator`).
- Run `npm run check` (lint + typecheck + unit tests + schema validation) before saying anything is done. Run `npm run test:e2e` for any milestone that touches the surface or audio.
- At every **🛑 checkpoint** in the plan, stop and ask Dane. Do not continue past it on your own.
- Append a dated entry to `docs/PROGRESS.md` at the end of each session: what shipped, what's next, any assumptions you made.
- Ask before adding a dependency that isn't on the approved list in the plan.

## Hard rules (legal / trademark)

- **Never** put "Xone", "Allen & Heath", "A&H", "Pioneer", "DJM" or any other brand in the repo name, `package.json` name, Pages URL, page `<title>`, or app name. The brand may appear only in plain text in `meta.modeledOn`, the README's "modeled on" line, and `TRADEMARKS.md`.
- **Never** add logos, wordmarks, product photos, renders, or images/diagrams from manuals. Never trace a photo. All artwork is drawn by us in SVG.
- **Never** copy manual prose. Facts (frequencies, control lists) are fine; restate them in our own words.
- **Never** commit music or third-party audio. Test audio is generated in code (sines, sweeps, noise, clicks). Users load their own files.
- Every page shows the notice: "Not affiliated with or endorsed by any mixer manufacturer."

## Engineering rules

- **Mixers are data.** A mixer is defined by `mixers/<id>/surface.json` + `engine.json`, validated against `schemas/*.schema.json`. Adding a mixer must never require TypeScript changes. If you find yourself hard-coding a mixer-specific value in `src/`, move it to the JSON.
- **Unknowns are fields, not constants.** Any value the manufacturer doesn't publish (kill depth, filter slope, curve laws, panel dimensions) lives in JSON with `"source": "assumed"` and a short note. Never present an assumed value as a spec.
- **The audio thread is sacred.** No allocation, logging, or object creation inside `AudioWorkletProcessor.process()`.
- **Smooth every parameter change** with `setTargetAtTime`; never set `.value` directly on a live param.
- Keep DSP math in pure functions (`src/engine/math/*.ts`) so Vitest can test it without a browser.
- Browser storage (`localStorage`) is only for drill stats and UI prefs, and every read/write is wrapped in try/catch.
