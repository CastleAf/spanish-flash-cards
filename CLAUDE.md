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
