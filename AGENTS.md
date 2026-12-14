# AGENTS.md

Short guide for agents working in this repo. It is a static Astro 7 site with no
backend: the browser fetches the quote APIs directly.

## Setup and verification

- Node 24 (`.node-version`; `engines`: `>=22.23.4`, the Astro 7 minimum).
  Install with `npm ci` or `just install`.
- No lint, typecheck, or formatter is configured. The real gate is `just check`
  (`npm run build`): tests with coverage + `astro build`.
- Coverage requires 90% lines/functions and 85% branches. Adding logic to
  `src/lib/calc.js` without a test makes `just check` fail.
- There is a single test file: `node --test test/calc.test.js`. Run one case with:
  `node --test --test-name-pattern="..." test/calc.test.js`.
- `just links` hits the network and is not part of `just check`; it runs weekly in
  CI. 401/403/405/429 count as blocked, not as a broken link.
- CI (`.github/workflows/ci.yml`) runs `npm run build` on pushes to `main` and on
  PRs; it does not deploy.

## Map

- `astro.config.mjs`: static output, HTML-aware whitespace compression, inlined
  CSS, and explicit Lightning CSS browser targets.
- `src/pages/index.astro`: initial HTML; imports `src/scripts/app.js` and
  `src/lib/content.js`.
- `src/lib/calc.js`: pure logic (paths, medians, fees). It must not touch the DOM
  because `test/calc.test.js` imports it directly under Node.
- `src/scripts/app.js`: DOM, quote fetching, inputs, re-render, and auto-refresh
  every 5 minutes.
- `src/lib/content.js`: all copy, links, `SOURCES`, and `PATH_INFO`.
- `src/lib/icons.js`: inline SVG on purpose.
- Styles live in `src/styles/global.css`.
- Tests use fixtures; they never call the real API.

## Rules

- Quotes and provider names come from the API (`comparadolar.ar` and BCRA). Do not
  hardcode provider tables or example values.
- Default fees live only in `DEFAULT_PARAMS` (`src/lib/calc.js`). They are editable
  estimates; do not duplicate them in copy or the README.
- Copy, links, and sources live only in `content.js`. If a source changes, update
  it there and nowhere else.
- Amount and fee inputs in `app.js` use `type="text"` + `inputmode`, accept commas
  or dots, and preserve the caret. Do not switch them to `type="number"`.
- Keep negative results (sign and value) and style them with `.neg`; do not hide
  them or round them to zero.
- Deploy: Cloudflare Workers auto-deploys on push to `main`; `wrangler.jsonc`
  serves `dist/`. Do not add Pages or a deploy workflow. `just deploy` is manual
  and rarely needed.
- Avoid adding dependencies. `package.json` has `overrides` for transitive
  packages with open advisories; remove an override when upstream fixes it, but
  keep `npm audit` at zero. Its pinned `allowScripts` approvals cover only the
  reviewed `workerd`/`esbuild` install scripts: after a dependency bump, run
  `npm install-scripts ls` and re-approve only reviewed scripts.
