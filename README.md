# Vela (`WebBrowser_P5`)

A calm, zero-clutter web browser inspired by **Arc Browser**, **Arc Search**, **Dia Browser**, and **Zen Browser** — engineered from scratch for **iPad and mobile**, while doubling as a hands-on web & browser engineering learning project.

## Highlights

- **Midnight Glass & Quartz Aesthetic**: Sleek obsidian dark (`#0E1116`), smoked translucent sidebar, warm silver ink (`#ECEFF4`), ice-blue accent (`#7AA2F7`), grainy mineral quartz backdrop with a smooth cursor-reactive sheen, concentric radii, and buttery smooth scrolling.
- **Full-Tab Settings (`vela://settings`)**: Clean segmented sections for **General**, **Appearance**, **Privacy**, **Link Rules**, and **Shortcuts** — including default search engine, auto-archive, UI scale, live quartz grain/intensity sliders, backup export, and history clearing.
- **Arc-Inspired Spaces & Theme Dial**: Switch between **Personal**, **Build & Code**, and **Explore** — each with its own atmospheric tint, color swatch, **Intensity Dial**, and **Film Grain** slider (persisted in `localStorage`).
- **Dual Responsive Architecture**:
  - **iPad & Desktop (`≥ 768px`)**: Collapsible frosted vertical sidebar (`⌘S`), `3×2` Favorites icon grid, colored collapsible folders, draggable **Split View** (`Web/Reader` + `Chat` / `Notes` / `Tab`).
  - **iPhone (`< 768px`)**: Ergonomic floating bottom pill bar (swipe left/right to switch Spaces), stacked tab count drawer, and safe-area edge-to-edge layout.
- **Smart Command Bar (`⌘K`)**: Classifies direct URLs, `!bangs` (`!w`, `!ddg`, `!g`, `!gh`, `!yt`, `!mdn`), tab jumps, built-in commands, and *Browse for Me* live Wikipedia queries.
- **Peek Overlay**: Preview any link over your active reading view without losing scroll position, then promote it to a Tab or Split pane in one click.
- **Dia-Inspired Split Assistant & Notes**: Contextual chat with `@tab` awareness, Quick Skills chips, live Wikipedia synthesis, and a persistent scratchpad beside any page.
- **Arc Boosts & Air Traffic Control**: Live per-domain font/size/tint restyling + automatic Link Rules routing domains to the right Space + tracker-free **Clean URL Copy**.
- **Built-in Learning Mode (`vela://learn`)**: Explains browser shells vs engines, omnibox parsing, `X-Frame-Options`, concentric CSS geometry, and PWA caching.

## Running Locally

Because Vela uses ES Modules (`type="module"`), serve it over HTTP rather than double-clicking `index.html`:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`. Resize your browser window to see it adapt naturally between iPad/desktop and iPhone layouts.

### Install on iPad / iPhone (PWA)

1. Open the hosted HTTPS URL in Safari on your iPad or iPhone.
2. Tap **Share → Add to Home Screen**.
3. Launch **Vela** full-screen — standalone mode hides Safari chrome and enables offline shell caching via `sw.js`.

## Project Structure

```
WebBrowser_P5/
├── index.html          # Semantic PWA shell
├── manifest.json       # iPadOS / iOS Home Screen manifest
├── sw.js               # Offline-first Service Worker
├── assets/             # Generated painterly backdrops + SVG monogram
├── css/
│   ├── tokens.css      # Design system variables, palettes & grain
│   ├── layout.css      # Responsive iPad sidebar + Split View + mobile pill
│   └── components.css  # Tabs, Command Bar, Peek, Theme Dial, Chat, Settings
└── js/
    ├── data.js         # Icons, seed Spaces, bangs, learning cards
    ├── store.js        # Reactive store + localStorage persistence
    ├── router.js       # Omnibox URL/bang parser, Link Rules, Clean URL Copy
    ├── reader.js       # Live Wikipedia REST API Reader + editorial views
    ├── assistant.js    # Dia-inspired contextual chat + Browse for Me
    └── app.js          # DOM controller, gestures, drag-split, shortcuts
```

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` (or `⌘T`, `⌘L`) | Open Command Bar |
| `⌘S` / `Ctrl+S` | Toggle Vertical Sidebar |
| `⌘\` / `Ctrl+\` | Toggle Split View |
| `⌘1` – `⌘3` / `Ctrl+1` – `3` | Switch Spaces |
| `Esc` | Close active overlay / Peek |

## Honest Platform Note

Some major sites (like GitHub, Google, and YouTube) send `X-Frame-Options: DENY` to prevent clickjacking, so web-based browser shells cannot embed them inside an `<iframe>`. Vela detects those cleanly and offers one-tap **Open Externally**, **Reader Summary**, and **Clean Link** actions. To browse *every* site natively without iframe limits, Phase 2 wraps this shell in **Capacitor / Swift `WKWebView`** on macOS/Xcode.