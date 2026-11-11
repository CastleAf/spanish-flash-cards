# Spanish Flash Cards

`PLAN.md` is the spec: decisions, requirements (F1–F30, N1–N8), data model, and phased roadmap. Read the relevant sections before planning or building anything. If a change contradicts it, say so and update `PLAN.md` in the same change.

## Rules that are easy to break
- **Phase gates:** build only the current phase (§7). Later-phase features are out of scope even if they look easy.
- **Spain Spanish (es-ES):** vosotros, Peninsular vocabulary (`ordenador`, `móvil`, `coche`), es-ES voices.
- **Licensing:** commercial-safe sources only (OpenMoji, Twemoji, Noto). Never ARASAAC. Record every new data source in `data/SOURCES.md` when it's added.
- **Event log is the source of truth:** every action that changes a card (review, undo, mark known, reset, suspend) is appended as an event; `CardState` must be rebuildable by replay. Never update card state without logging an event.
- **Word IDs are permanent:** never rename or delete one; retire it instead.
- **Primary target is an installed PWA on iPhone Safari:** check §9 constraints before touching audio, storage, gestures or notifications.
- **Time:** domain logic takes `now` as a parameter (no `Date.now()` inside scheduler/session code) so tests are deterministic; the study day rolls over at 04:00 local.

## Environment
Windows 11 dev machine; Git Bash and PowerShell both available.
