# mixdrill

mixdrill is a browser-based trainer for DJ mixer control surfaces. It presents an interactive, original SVG copy of a mixer's control layout, backed by a Web Audio engine, so you can hear what each knob, fader and switch does while you learn where it lives. Its Locate drills hide the labels, ask you to click a named control, and record how quickly you find it, building muscle memory for the real hardware. Each mixer is described entirely by JSON data, so new layouts can be added without changing the application code.

Modeled on: the Allen & Heath Xone:43 (4+1 channel analog DJ mixer).

Not affiliated with or endorsed by any mixer manufacturer.

(The name "mixdrill" is a placeholder and may change.)

## Development

Requires Node.js and npm.

```sh
npm install        # install dependencies
npm run dev        # start the local development server
npm run check      # lint, typecheck, schema validation and unit tests
npm run test:e2e   # end-to-end tests with Playwright (Chromium)
```

The app is built with Vite, React and TypeScript, and is deployed to GitHub Pages.

## Licences

- Source code is licensed under the Apache License 2.0. See [LICENSE](LICENSE).
- Mixer data (`mixers/**`, including JSON definitions) and artwork (SVG) are licensed under the Creative Commons Attribution 4.0 International License (CC BY 4.0). See [LICENSE-DATA](LICENSE-DATA).
- Product names and trademarks belong to their respective owners. See [TRADEMARKS.md](TRADEMARKS.md).
