# Fia Browser

**Fia** is a calm, Liquid Glass web browser experience inspired by Arc, Dia, and Safari — built with native Apple system typography, a `Solar Yellow` alabaster palette, zero emojis, customizable vector-icon tab groups, live integrated search & Reader View, and a sleek Safari-style Start Page.

## Highlights
- **Minimalist Logo & Editorial Clock** — Architectural charcoal & sunlit-yellow `F` portal mark inspired by `godly.design/logos`, paired with refined serif lining numerals on the Start Page clock.
- **Native Apple Typography & Calm Daylight Theme** — Uses `-apple-system` / `SF Pro Text` / `SF Pro Display` across the entire UI (no external font requests), `Solar Yellow` (`#EAB308`) accents with high-contrast dark ink (`#18160A`), and clean alabaster/pearl surfaces.
- **Zero Emojis · 120+ Vector Icons** — Crisp SF-style monoline vectors across workspaces and tab groups. Click the edit button on any tab group to **rename** it, pick from **120+ searchable vectors** across 5 categories, or switch to **text-only** headings.
- **Safari-Inspired Customizable Start Page** — Compact `56×56` Favorites tiles, Frequently Visited chips, hairline Reading List rows, Privacy Report bar, and a bottom-right **Customize** popover toggling every section and **5 background tones** (`Alabaster`, `Pure White`, `Warm Cream`, `Cool Mist`, `Sunlit`).
- **Integrated Live Backend (`server.mjs`)** — Zero npm dependencies (Node.js 18+/22+):
  - `GET /api/suggest?q=...` — live Google Autocomplete
  - `GET /api/search?q=...&tab=all|news|images|dev` — Google News RSS, Wikipedia, DuckDuckGo Instant Answers, HN Algolia, MDN, Stack Overflow, built-in calculator & live weather
  - `GET /api/reader?url=...` — server-side clean article extraction (Reader View) with SSRF guard
  - Optional env adapters: `SERPER_API_KEY`, `BRAVE_API_KEY`, `SEARXNG_URL`, `GOOGLE_CSE_CX`

## Run Locally or in GitHub Codespaces
```bash
npm start
# or
node server.mjs
```
Then open `http://localhost:4200/` (for Codespaces port forwarding, run `HOST=0.0.0.0 npm start`).
