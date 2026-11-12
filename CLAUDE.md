# Spanish Flash Cards

`PLAN.md` is the spec: decisions, requirements (F1–F30, N1–N8), data model, and phased roadmap. Read the relevant sections before planning or building anything. If a change contradicts it, say so and update `PLAN.md` in the same change.

## Rules that are easy to break
- **Phase gates:** build only the current phase (§7). Later-phase features are out of scope even if they look easy.
- **Spain Spanish (es-ES):** vosotros, Peninsular vocabulary (`ordenador`, `móvil`, `coche`), es-ES voices.
- **Licensing:** commercial-safe sources only. Record every new data source in `data/SOURCES.md` when it's added.
- **No icons on cards:** dropped from the plan (see `PLAN.md` §2.9 backlog). Don't add them back unprompted.
- **Event log is the source of truth:** every action that changes a card (review, undo, mark known, reset, suspend) is appended as an event; `CardState` must be rebuildable by replay. Never update card state without logging an event.
- **Word IDs are permanent:** never rename or delete one; retire it instead.
- **Primary target is an installed PWA on iPhone Safari:** check §9 constraints before touching audio, storage, gestures or notifications.
- **Time:** domain logic takes `now` as a parameter (no `Date.now()` inside scheduler/session code) so tests are deterministic; the study day rolls over at 04:00 local.

## Where things live
- Visual design spec: `docs/superpowers/specs/2026-11-11-visual-design-design.md`. Tokens: `src/design/tokens.css` (single source; never raw hex in components). Shadow utilities are renamed `shadow-bubble` (spec `shadow-header`) and `shadow-cta` (spec `shadow-primary`), because `shadow-<colour>` already exists.
- Theme: `src/design/theme.ts` plus a pre-paint inline script in `index.html` (keep the two in sync); localStorage key `sfc.theme` = `light|dark|system`.
- Word data: `public/data/words-NNNN-NNNN.json` + `index.json` are generated; never hand-edit them. Hand-edited inputs are `data/curated/*.json` (excluded-lemmas, kept-homographs, gender-overrides, force-headwords, ignored-forms, irregular-forms, retired; each entry has a `reason`) and `data/enriched/batch-NNN.json`, which is written by Claude following `pipeline/enrich-prompt.md`. Generated: `data/interim`, `data/enrich`, `data/review`, `public/data` (all Prettier-ignored).
- Plans and specs: `docs/superpowers/plans/` and `docs/superpowers/specs/`. `.superpowers/` is git-ignored scratch space.

## Commands
- `npm run dev`: start the Vite dev server
- `npm run build`: typecheck and build to `dist/`
- `npm run preview`: serve the production build
- `npm run typecheck`: `tsc -b` (TypeScript 7)
- `npm run lint`: oxlint
- `npm run format` / `npm run format:check`: Prettier (Markdown is ignored)
- `npm test`: Vitest unit tests (`src/**/*.test.{ts,tsx}`, `pipeline/**/*.test.ts`)
- Word-data pipeline, run in this order:
  1. `npm run pipeline:fetch`: download word-data sources into `data/raw/` (git-ignored except `manifest.json`; skips existing files) and write `manifest.json`
  2. `npm run pipeline:rank`: rank lemmas into `data/interim/ranked.json` (fails if a top-2,500 form credits no headword and isn't in `data/curated/ignored-forms.json`)
  3. `npm run pipeline:irregulars`: irregular-form candidates into `data/interim/irregular-candidates.json`
  4. `npm run pipeline:batches`: enrichment batch inputs into `data/enrich/`
  5. `npm run pipeline:validate-batch -- NNN`: check one enriched batch in `data/enriched/`
  6. `npm run pipeline:build`: build `public/data/` (chunks and `index.json`)
  7. `npm run pipeline:review`: write the spot-check sheet to `data/review/`
- After editing any file in `data/curated/`, re-run `pipeline:batches` (and `pipeline:rank` first for force-headwords/ignored-forms) before `pipeline:build`.

## Environment
Windows 11 dev machine; Git Bash and PowerShell both available.
- Deploy: a push to `main` runs GitHub Actions (lint, tests, e2e), then `wrangler deploy` to Cloudflare Workers static assets: https://spanish-flash-cards.spanish-flash-cards.workers.dev. A push to main therefore publishes; confirm first. Never run `wrangler pages …` (it rewrites vite.config/package.json into a Workers setup).
- E2E against production: `E2E_BASE_URL=<url> npm run test:e2e`. The first navigation sometimes resets or times out on this machine, so rerun once before debugging.
- TypeScript 7 means no typescript-eslint, hence oxlint. npm 11 blocks install scripts (esbuild, workerd); that's fine, don't approve them.
- Vitest returns `''` for `import x from './f.css?raw'`; read files with `node:fs` in tests.
- Prettier lowercases hex and switches CSS selector quotes to single, so tests that parse CSS must expect that.
- `core.autocrlf=true` here; `.gitattributes` forces LF.
