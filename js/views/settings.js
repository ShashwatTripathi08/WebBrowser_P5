// ==========================================================================
// Fia — Full-Tab Settings (fia://settings)
// Sections: General, Glass & Theme, Privacy, Link Rules, Shortcuts
// ==========================================================================

import { icon, fiaLogoSvg } from '../icons.js';
import { escapeHtml, formatRelativeTime, downloadJson, uid } from '../utils.js';
import {
  PALETTES,
  FONT_PAIRINGS,
  DEFAULT_START_PAGE,
  START_TONES,
  mutate,
  resetAllState,
  importStateJson
} from '../state.js';
import { fetchConfig, saveConfig, testConfig } from '../api.js';

const SECTIONS = [
  { id: 'general', label: 'General', ic: 'settings' },
  { id: 'search', label: 'Search', ic: 'search' },
  { id: 'glass', label: 'Glass & Theme', ic: 'palette' },
  { id: 'privacy', label: 'Privacy', ic: 'shield' },
  { id: 'rules', label: 'Link Rules', ic: 'route' },
  { id: 'shortcuts', label: 'Shortcuts', ic: 'keyboard' }
];

function toggleRow(id, label, desc, checked, attr = 'data-setting') {
  return `
    <div class="set-row">
      <div class="set-row-info">
        <div class="set-label">${label}</div>
        ${desc ? `<div class="set-desc">${desc}</div>` : ''}
      </div>
      <label class="switch">
        <input type="checkbox" ${attr}="${id}" ${checked ? 'checked' : ''}/>
        <span class="switch-track"></span>
      </label>
    </div>
  `;
}

function renderGeneral(state) {
  const s = state.settings;
  const sp = { ...DEFAULT_START_PAGE, ...(s.startPage || {}) };
  return `
    <div class="set-card glass-surface">
      <h3>Search & Browsing</h3>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Default search engine</div>
          <div class="set-desc">All searches stay inside Fia unless you disable Stay inside Fia below.</div>
        </div>
        <select class="set-select" data-setting="searchEngine">
          <option value="fia" ${s.searchEngine === 'fia' ? 'selected' : ''}>Fia Live (Integrated)</option>
          <option value="google" ${s.searchEngine === 'google' ? 'selected' : ''}>Google</option>
          <option value="brave" ${s.searchEngine === 'brave' ? 'selected' : ''}>Brave Search</option>
          <option value="searxng" ${s.searchEngine === 'searxng' ? 'selected' : ''}>SearXNG</option>
          <option value="ddg" ${s.searchEngine === 'ddg' ? 'selected' : ''}>DuckDuckGo</option>
          <option value="perplexity" ${s.searchEngine === 'perplexity' ? 'selected' : ''}>Perplexity</option>
        </select>
      </div>
      ${toggleRow('stayInApp', 'Stay inside Fia', 'Never auto-open Google or another app tab when searching.', s.stayInApp !== false)}
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Real Google & Web Search keys</div>
          <div class="set-desc">Connect a free Serper.dev Google key, Brave key, or SearXNG server.</div>
        </div>
        <button class="btn-chip" data-nav-url="fia://settings?section=search">${icon('search', 13)} Configure Search</button>
      </div>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Auto-archive inactive tabs</div>
          <div class="set-desc">Unlocked, non-pinned tabs gently move to Done after inactivity.</div>
        </div>
        <select class="set-select" data-setting="autoArchiveHours">
          <option value="2" ${Number(s.autoArchiveHours) === 2 ? 'selected' : ''}>2 hours</option>
          <option value="8" ${Number(s.autoArchiveHours) === 8 ? 'selected' : ''}>8 hours</option>
          <option value="12" ${Number(s.autoArchiveHours) === 12 ? 'selected' : ''}>12 hours</option>
          <option value="24" ${Number(s.autoArchiveHours) === 24 ? 'selected' : ''}>24 hours</option>
          <option value="0" ${Number(s.autoArchiveHours) === 0 ? 'selected' : ''}>Never</option>
        </select>
      </div>
      ${toggleRow('restoreSession', 'Restore workspace session on launch', 'Reopen active tabs and scroll context across reloads.', s.restoreSession)}
    </div>

    <div class="set-card glass-surface">
      <h3>Start Page</h3>
      ${toggleRow('showClock', 'Clock & Date', 'Show a crisp 24-hour clock and date at the top of the Start page.', sp.showClock, 'data-start-setting')}
      ${toggleRow('showSearch', 'Search Bar', 'Display the centered Safari-style search capsule.', sp.showSearch, 'data-start-setting')}
      ${toggleRow('showFavorites', 'Favorites', 'Compact rounded icon strip for pinned links.', sp.showFavorites, 'data-start-setting')}
      ${toggleRow('showFrequentlyVisited', 'Frequently Visited', 'Recent sites from your deduplicated history.', sp.showFrequentlyVisited, 'data-start-setting')}
      ${toggleRow('showReadingList', 'Reading List', 'Quick links from active workspace groups and tabs.', sp.showReadingList, 'data-start-setting')}
      ${toggleRow('showPrivacyReport', 'Privacy Report', 'Slim shield summary linking directly to Privacy settings.', sp.showPrivacyReport, 'data-start-setting')}
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Background tone</div>
          <div class="set-desc">Choose the calm surface wash behind your Start page.</div>
        </div>
        <div class="nt-tone-grid" style="grid-template-columns:repeat(5,auto);gap:8px">
          ${START_TONES.map((t) => `
            <button
              type="button"
              class="nt-tone-swatch ${sp.bgTone === t.id ? 'is-active' : ''}"
              data-start-tone="${t.id}"
              title="${t.label}"
              style="background:${t.swatch};width:24px;height:24px"
            ></button>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="set-card glass-surface">
      <h3>Layout & Density</h3>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Sidebar position</div>
          <div class="set-desc">Places the workspace rail and tab sidebar on your preferred edge.</div>
        </div>
        <div class="seg-group">
          <button class="seg-btn ${s.sidebarSide === 'left' ? 'is-active' : ''}" data-set-val="sidebarSide:left">Left</button>
          <button class="seg-btn ${s.sidebarSide === 'right' ? 'is-active' : ''}" data-set-val="sidebarSide:right">Right</button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">UI density</div>
          <div class="set-desc">Tune spacing across tab lists, top bar, and search cards.</div>
        </div>
        <div class="seg-group">
          ${['compact', 'comfortable', 'airy'].map((d) => `
            <button class="seg-btn ${s.density === d ? 'is-active' : ''}" data-set-val="density:${d}">${d[0].toUpperCase() + d.slice(1)}</button>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="set-card glass-surface">
      <div class="set-card-head-row">
        <h3>Recent History (${state.history.length})</h3>
        <button class="btn-soft" id="set-clear-history">${icon('trash', 13)} Clear History</button>
      </div>
      ${state.history.length ? `
        <div class="set-history-list">
          ${state.history.slice(0, 12).map((h) => `
            <button class="set-history-row" data-nav-url="${escapeHtml(h.url)}">
              <span class="set-h-title">${escapeHtml(h.title)}</span>
              <span class="set-h-time">${formatRelativeTime(h.ts)}</span>
            </button>
          `).join('')}
        </div>
      ` : '<p class="set-empty-note">Your browsing history is clear.</p>'}
    </div>
  `;
}

function renderGlass(state) {
  const s = state.settings;
  return `
    <div class="set-card glass-surface">
      <h3>Appearance & Accent</h3>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Surface atmosphere</div>
          <div class="set-desc">Switch smoothly between calm alabaster Daylight and Evening Quartz.</div>
        </div>
        <div class="seg-group">
          <button class="seg-btn ${s.theme === 'light' ? 'is-active' : ''}" data-set-val="theme:light">${icon('sun', 13)} Daylight</button>
          <button class="seg-btn ${s.theme === 'dark' ? 'is-active' : ''}" data-set-val="theme:dark">${icon('moon', 13)} Evening Quartz</button>
        </div>
      </div>
      <div class="set-row set-row-col">
        <div class="set-row-info">
          <div class="set-label">Accent tint</div>
          <div class="set-desc">Select the highlight color for active controls, checks, and focus rings.</div>
        </div>
        <div class="palette-grid">
          ${PALETTES.map((p) => `
            <button class="palette-chip ${s.palette === p.id ? 'is-active' : ''}" data-set-val="palette:${p.id}">
              <span class="palette-dot" style="background:${p.swatch}"></span>
              <span>${p.label}</span>
            </button>
          `).join('')}
        </div>
      </div>
      ${toggleRow('magicTheme', 'Adaptive ambient tinting', 'Subtly shifts background washes to harmonize with the active site or workspace.', s.magicTheme)}
    </div>

    <div class="set-card glass-surface">
      <h3>Liquid Glass Craft</h3>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Glass material</div>
          <div class="set-desc">Adjust translucency and optical blur saturation.</div>
        </div>
        <div class="seg-group">
          ${['crystal', 'frosted', 'pearl', 'tinted'].map((g) => `
            <button class="seg-btn ${s.glassMode === g ? 'is-active' : ''}" data-set-val="glassMode:${g}">${g[0].toUpperCase() + g.slice(1)}</button>
          `).join('')}
        </div>
      </div>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Corner roundness</div>
          <div class="set-desc">Tailor curvature from architectural crisp to soft liquid pill.</div>
        </div>
        <div class="seg-group">
          <button class="seg-btn ${s.roundness === 'crisp' ? 'is-active' : ''}" data-set-val="roundness:crisp">Crisp</button>
          <button class="seg-btn ${s.roundness === 'soft' ? 'is-active' : ''}" data-set-val="roundness:soft">Soft</button>
          <button class="seg-btn ${s.roundness === 'pill' ? 'is-active' : ''}" data-set-val="roundness:pill">Liquid Pill</button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Surface grain texture</div>
          <div class="set-desc">Subtle tactile finish across the Start canvas (${s.grain}%).</div>
        </div>
        <div class="range-wrap">
          <input type="range" min="0" max="100" value="${s.grain}" data-range="grain"/>
          <span class="range-val" id="grain-val">${s.grain}%</span>
        </div>
      </div>
      ${toggleRow('specularRim', 'Specular top rims', 'Crisp inner light highlights along floating glass edges.', s.specularRim)}
      ${toggleRow('refractionSheen', 'Cursor refraction sheen', 'Soft GPU-composited light reflection responding to pointer motion.', s.refractionSheen)}
    </div>

    <div class="set-card glass-surface">
      <h3>Typography & Motion</h3>
      <div class="font-grid">
        ${FONT_PAIRINGS.map((fp) => `
          <button class="font-card ${s.fontPairing === fp.id ? 'is-active' : ''}" data-set-val="fontPairing:${fp.id}">
            <strong>${fp.label}</strong>
            <span>${fp.desc}</span>
          </button>
        `).join('')}
      </div>
      <div class="set-row" style="margin-top:14px">
        <div class="set-row-info">
          <div class="set-label">Motion profile</div>
          <div class="set-desc">Spring transitions stay GPU-composited at 60fps.</div>
        </div>
        <div class="seg-group">
          <button class="seg-btn ${s.motion === 'fluid' ? 'is-active' : ''}" data-set-val="motion:fluid">Fluid 60fps</button>
          <button class="seg-btn ${s.motion === 'snappy' ? 'is-active' : ''}" data-set-val="motion:snappy">Snappy</button>
          <button class="seg-btn ${s.motion === 'reduced' ? 'is-active' : ''}" data-set-val="motion:reduced">Reduced</button>
        </div>
      </div>
    </div>
  `;
}

function renderPrivacy(state) {
  const s = state.settings;
  return `
    <div class="set-card glass-surface">
      <h3>Shields & Clean Browsing</h3>
      ${toggleRow('adShield', 'Ad Shield', 'Filter intrusive display banners in extracted reader articles.', s.adShield)}
      ${toggleRow('trackerBlocker', 'Tracker Blocker', 'Block known cross-site analytics parameters and beacon pixels.', s.trackerBlocker)}
      ${toggleRow('cleanUrlCopy', 'Clean URL Copy', 'Automatically strip utm_*, fbclid, gclid, si, and ref params when copying links.', s.cleanUrlCopy)}
      ${toggleRow('contextMemory', 'Airis context memory', 'Allow Airis to read the currently open article headline and summary when asked.', s.contextMemory)}
    </div>

    <div class="set-card glass-surface">
      <h3>Local Storage & Backup</h3>
      <p class="set-desc" style="margin-bottom:14px">All Fia workspaces, tab groups, notes, boosts, and settings are stored privately in your browser under <code>fia-browser-state-v3</code>.</p>
      <div class="set-btn-row">
        <button class="btn-primary-soft" id="set-export">${icon('download', 14)} Export JSON Backup</button>
        <label class="btn-soft" style="cursor:pointer">
          ${icon('upload', 14)} Import JSON
          <input type="file" id="set-import" accept="application/json" style="display:none"/>
        </label>
        <button class="btn-soft" id="set-clear-history">${icon('trash', 14)} Clear History</button>
        <button class="btn-danger-soft" id="set-reset">${icon('x', 14)} Reset Fia</button>
      </div>
    </div>
  `;
}

function renderLinkRules(state) {
  return `
    <div class="set-card glass-surface">
      <h3>Air Traffic Control Link Rules</h3>
      <p class="set-desc" style="margin-bottom:14px">Automatically route matching domains to a workspace and preferred viewing mode (Reader, Live Frame, Split, or Peek).</p>
      <form class="rule-add-form" id="rule-add-form">
        <input type="text" id="rule-pattern" placeholder="e.g. github.com" required/>
        <select id="rule-ws">
          ${state.workspaces.map((w) => `<option value="${w.id}">${escapeHtml(w.name)}</option>`).join('')}
        </select>
        <select id="rule-mode">
          <option value="reader">Reader</option>
          <option value="live">Live Frame</option>
          <option value="peek">Peek</option>
          <option value="split">Split</option>
        </select>
        <button type="submit" class="btn-primary-soft">${icon('plus', 14)} Add Rule</button>
      </form>

      <div class="rules-list">
        ${state.linkRules.map((r) => {
          const ws = state.workspaces.find((w) => w.id === r.workspaceId);
          return `
            <div class="rule-row">
              <div class="rule-main">
                <code>${escapeHtml(r.pattern)}</code>
                <span class="rule-arrow">→</span>
                <span class="rule-target" style="display:inline-flex;align-items:center;gap:5px">${ws ? `${icon(ws.icon || 'folder', 13)} ${escapeHtml(ws.name)}` : 'Current'}</span>
                <span class="rule-mode-pill">${escapeHtml(r.openMode)}</span>
              </div>
              <div class="rule-acts">
                <label class="switch switch-sm">
                  <input type="checkbox" data-rule-toggle="${r.id}" ${r.enabled ? 'checked' : ''}/>
                  <span class="switch-track"></span>
                </label>
                <button class="icon-chip" data-rule-del="${r.id}" title="Delete rule">${icon('trash', 13)}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderShortcuts(state) {
  const keys = [
    ['⌘K / Ctrl+K', 'Open Command Bar with live search and actions'],
    ['⌘T / Ctrl+Alt+T', 'New tab in current workspace'],
    ['⌘L / Ctrl+L', 'Focus address and search bar'],
    ['⌘\\ / Ctrl+\\', 'Toggle Sidebar'],
    ['⌘D', 'Mark active tab Done'],
    ['⌘⇧S', 'Toggle Split View (Airis / Notes / Tab)'],
    ['⌘⇧D', 'Toggle Evening Quartz dark mode'],
    ['⌘E', 'Copy Clean URL (strips trackers)'],
    ['⌘, / Ctrl+,', 'Open Full-Tab Settings'],
    ['Esc', 'Close overlays, Peek, or Command Bar']
  ];
  const boostEntries = Object.entries(state.boosts || {});
  return `
    <div class="set-card glass-surface">
      <h3>Keyboard Shortcuts</h3>
      <div class="shortcut-grid">
        ${keys.map(([k, desc]) => `
          <div class="shortcut-row">
            <span>${desc}</span>
            <kbd>${k}</kbd>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="set-card glass-surface">
      <h3>Saved Reader Boosts (${boostEntries.length})</h3>
      ${boostEntries.length ? `
        <div class="rules-list">
          ${boostEntries.map(([dom, b]) => `
            <div class="rule-row">
              <div class="rule-main">
                <code>${escapeHtml(dom)}</code>
                <span class="rule-mode-pill">${escapeHtml(b.font || 'sans')} · ${b.size || 17}px · ${escapeHtml(b.tint || 'pearl')}</span>
              </div>
              <button class="icon-chip" data-boost-del="${escapeHtml(dom)}" title="Remove Boost">${icon('trash', 13)}</button>
            </div>
          `).join('')}
        </div>
      ` : '<p class="set-empty-note">Open any article in Reader View, then Boosts to save custom typography per site.</p>'}
    </div>
  `;
}

function renderSearchSection(state) {
  const s = state.settings;
  return `
    <div class="set-card glass-surface">
      <div class="set-card-head-row">
        <h3>Live Search Engine</h3>
        <span class="set-status-pill" id="srch-status">Checking…</span>
      </div>
      <div class="set-row">
        <div class="set-row-info">
          <div class="set-label">Default search engine</div>
          <div class="set-desc">Controls which provider Fia queries first when you search from the URL bar.</div>
        </div>
        <select class="set-select" data-setting="searchEngine">
          <option value="fia" ${s.searchEngine === 'fia' ? 'selected' : ''}>Fia Live (Auto)</option>
          <option value="google" ${s.searchEngine === 'google' ? 'selected' : ''}>Google</option>
          <option value="brave" ${s.searchEngine === 'brave' ? 'selected' : ''}>Brave Search</option>
          <option value="searxng" ${s.searchEngine === 'searxng' ? 'selected' : ''}>SearXNG</option>
          <option value="ddg" ${s.searchEngine === 'ddg' ? 'selected' : ''}>DuckDuckGo</option>
          <option value="perplexity" ${s.searchEngine === 'perplexity' ? 'selected' : ''}>Perplexity</option>
        </select>
      </div>
      ${toggleRow('stayInApp', 'Stay inside Fia (recommended)', 'Keeps every search inside Fia instead of opening another browser tab or app.', s.stayInApp !== false)}
    </div>

    <div class="set-card glass-surface">
      <h3>Connect Real Google & Web Results</h3>
      <p class="set-empty-note" style="margin-bottom:12px">
        Why browsers can’t show raw <code>google.com</code> directly: Google sends <code>X-Frame-Options: SAMEORIGIN</code>, blocking any localhost web app from framing its page. Connecting a free search JSON API below renders <strong>100% real Google results, Featured Answers, Knowledge Graph, People Also Ask, News &amp; Images</strong> natively inside Fia — stored only on your local machine in <code>.fia-config.json</code> (gitignored).
      </p>
      <form id="srch-keys-form" class="srch-keys-form">
        <label class="srch-key-field">
          <span><strong>Google Search (Serper.dev)</strong> — free 2,500 Google searches, no card required · <a href="https://serper.dev" target="_blank" rel="noopener noreferrer">Get key ↗</a></span>
          <div class="srch-key-input-row">
            <input type="password" id="srch-serper-key" placeholder="Paste Serper API key" autocomplete="off"/>
            <button type="button" class="btn-chip" id="srch-clear-serper">Clear</button>
          </div>
          <small class="srch-masked" id="srch-serper-state"></small>
        </label>

        <label class="srch-key-field">
          <span><strong>Brave Search API</strong> — optional independent web index · <a href="https://api.search.brave.com" target="_blank" rel="noopener noreferrer">Get key ↗</a></span>
          <div class="srch-key-input-row">
            <input type="password" id="srch-brave-key" placeholder="Paste Brave API key" autocomplete="off"/>
            <button type="button" class="btn-chip" id="srch-clear-brave">Clear</button>
          </div>
          <small class="srch-masked" id="srch-brave-state"></small>
        </label>

        <label class="srch-key-field">
          <span><strong>SearXNG URL</strong> — optional self-hosted meta-search instance</span>
          <div class="srch-key-input-row">
            <input type="url" id="srch-searxng-url" placeholder="https://your-searxng.example.com" autocomplete="off"/>
            <button type="button" class="btn-chip" id="srch-clear-searxng">Clear</button>
          </div>
        </label>

        <div class="srch-key-actions">
          <button type="submit" class="btn-primary">${icon('check', 14)} Save &amp; Test</button>
          <span class="srch-test-msg" id="srch-test-msg"></span>
        </div>
      </form>
    </div>

    <div class="set-card glass-surface">
      <h3>Built-in Free Sources (Active Now)</h3>
      <p class="set-empty-note">
        Even without any key, Fia queries Google News RSS, Google Autocomplete, Wikipedia, DuckDuckGo Instant Answers, Dictionary definitions, live FX currency rates, unit conversions, calculator, live weather (<code>wttr.in</code>), GitHub repos, MDN Docs, Stack Overflow, and Hacker News. For unrestricted full-site browsing of Google, YouTube, and Reddit without <code>X-Frame-Options</code> limits, wrap Fia in a native iOS/iPadOS <code>WKWebView</code> app (SwiftUI or Capacitor).
      </p>
    </div>
  `;
}

export function renderSettingsView(container, { section = 'general', state, actions }) {
  const activeSec = SECTIONS.some((s) => s.id === section) ? section : 'general';
  let contentHtml = '';
  if (activeSec === 'general') contentHtml = renderGeneral(state);
  else if (activeSec === 'search') contentHtml = renderSearchSection(state);
  else if (activeSec === 'glass') contentHtml = renderGlass(state);
  else if (activeSec === 'privacy') contentHtml = renderPrivacy(state);
  else if (activeSec === 'rules') contentHtml = renderLinkRules(state);
  else contentHtml = renderShortcuts(state);

  container.innerHTML = `
    <div class="settings-page">
      <aside class="settings-nav glass-surface">
        <div class="settings-brand">
          ${fiaLogoSvg(28)}
          <div>
            <div class="sb-name">Fia Settings</div>
            <div class="sb-sub">${state.settings?.theme === 'dark' ? 'Evening Quartz' : 'Daylight'}</div>
          </div>
        </div>
        <nav class="settings-tabs">
          ${SECTIONS.map((sec) => `
            <button class="settings-tab ${sec.id === activeSec ? 'is-active' : ''}" data-sec="${sec.id}">
              ${icon(sec.ic, 15)} <span>${sec.label}</span>
            </button>
          `).join('')}
        </nav>
      </aside>
      <div class="settings-content anim-rise">
        <h1 class="settings-heading">${SECTIONS.find((s) => s.id === activeSec)?.label}</h1>
        ${contentHtml}
      </div>
    </div>
  `;

  // Section nav
  container.querySelectorAll('[data-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.navigate(`fia://settings?section=${btn.dataset.sec}`, { replace: true });
    });
  });

  // Checkbox toggles
  container.querySelectorAll('input[data-setting]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.dataset.setting;
      const val = el.type === 'checkbox' ? el.checked : el.value;
      mutate((s) => { s.settings[k] = val; }, 'settings');
      actions.applyTheme();
    });
  });

  // Start Page toggles
  container.querySelectorAll('input[data-start-setting]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.dataset.startSetting;
      const val = el.checked;
      mutate((s) => {
        s.settings.startPage = { ...DEFAULT_START_PAGE, ...(s.settings.startPage || {}), [k]: val };
        if (k === 'showClock') s.settings.showNewTabClock = val;
      }, 'settings');
    });
  });

  // Start Page background tones
  container.querySelectorAll('button[data-start-tone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tone = btn.dataset.startTone;
      mutate((s) => {
        s.settings.startPage = { ...DEFAULT_START_PAGE, ...(s.settings.startPage || {}), bgTone: tone };
      }, 'settings');
      document.documentElement.dataset.startTone = tone;
      container.querySelectorAll('button[data-start-tone]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.startTone === tone);
      });
    });
  });

  // Select dropdowns
  container.querySelectorAll('select[data-setting]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.dataset.setting;
      mutate((s) => { s.settings[k] = k === 'autoArchiveHours' ? Number(el.value) : el.value; }, 'settings');
      actions.toast('Setting updated');
    });
  });

  // Segmented / palette / font buttons
  container.querySelectorAll('[data-set-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [k, v] = btn.dataset.setVal.split(':');
      mutate((s) => { s.settings[k] = v; }, 'settings');
      actions.applyTheme();
      renderSettingsView(container, { section: activeSec, state, actions });
    });
  });

  // Grain slider
  const grainEl = container.querySelector('input[data-range="grain"]');
  if (grainEl) {
    grainEl.addEventListener('input', () => {
      const val = Number(grainEl.value);
      const label = container.querySelector('#grain-val');
      if (label) label.textContent = `${val}%`;
      mutate((s) => { s.settings.grain = val; }, 'grain');
      actions.applyTheme();
    });
  }

  // History clear & navigation
  container.querySelectorAll('[data-nav-url]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.navUrl));
  });
  container.querySelector('#set-clear-history')?.addEventListener('click', () => {
    mutate((s) => { s.history = []; }, 'history');
    actions.toast('History cleared');
    renderSettingsView(container, { section: activeSec, state, actions });
  });

  // Export / Import / Reset
  container.querySelector('#set-export')?.addEventListener('click', () => {
    downloadJson('fia-backup.json', state);
    actions.toast('Exported fia-backup.json');
  });
  container.querySelector('#set-import')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      importStateJson(parsed);
      actions.applyTheme();
      actions.toast('Backup restored');
    } catch (err) {
      actions.toast(`Import failed: ${err.message}`);
    }
  });
  container.querySelector('#set-reset')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.confirm !== '1') {
      btn.dataset.confirm = '1';
      btn.textContent = 'Click again to reset';
      return;
    }
    resetAllState();
    actions.applyTheme();
    actions.toast('Fia reset to defaults');
  });

  // Link Rules CRUD
  container.querySelector('#rule-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const pattern = container.querySelector('#rule-pattern').value.trim().toLowerCase();
    const workspaceId = container.querySelector('#rule-ws').value;
    const openMode = container.querySelector('#rule-mode').value;
    if (!pattern) return;
    mutate((s) => {
      s.linkRules.unshift({ id: uid('lr'), pattern, workspaceId, openMode, enabled: true });
    }, 'rules');
    actions.toast(`Added rule for ${pattern}`);
    renderSettingsView(container, { section: 'rules', state, actions });
  });
  container.querySelectorAll('[data-rule-toggle]').forEach((el) => {
    el.addEventListener('change', () => {
      mutate((s) => {
        const r = s.linkRules.find((x) => x.id === el.dataset.ruleToggle);
        if (r) r.enabled = el.checked;
      }, 'rules');
    });
  });
  container.querySelectorAll('[data-rule-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mutate((s) => { s.linkRules = s.linkRules.filter((x) => x.id !== btn.dataset.ruleDel); }, 'rules');
      renderSettingsView(container, { section: 'rules', state, actions });
    });
  });

  // Boosts delete
  container.querySelectorAll('[data-boost-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mutate((s) => { delete s.boosts[btn.dataset.boostDel]; }, 'boosts');
      actions.toast(`Removed Boost for ${btn.dataset.boostDel}`);
      renderSettingsView(container, { section: 'shortcuts', state, actions });
    });
  });

  // Search provider live config (Google Serper / Brave / SearXNG)
  if (activeSec === 'search') {
    const statusPill = container.querySelector('#srch-status');
    const serperState = container.querySelector('#srch-serper-state');
    const braveState = container.querySelector('#srch-brave-state');
    const searxInput = container.querySelector('#srch-searxng-url');
    const testMsg = container.querySelector('#srch-test-msg');

    const paintStatus = (cfg) => {
      if (!statusPill) return;
      const p = cfg?.providers || {};
      if (p.serper) {
        statusPill.textContent = 'Google API Connected';
        statusPill.classList.add('is-live');
      } else if (p.brave) {
        statusPill.textContent = 'Brave API Connected';
        statusPill.classList.add('is-live');
      } else if (p.searxng) {
        statusPill.textContent = 'SearXNG Connected';
        statusPill.classList.add('is-live');
      } else {
        statusPill.textContent = 'Free Live Mode';
        statusPill.classList.remove('is-live');
      }
      if (serperState) serperState.textContent = p.serper ? `Saved: ${cfg.masked?.serperApiKey || 'active'}` : 'Not connected';
      if (braveState) braveState.textContent = p.brave ? `Saved: ${cfg.masked?.braveApiKey || 'active'}` : 'Not connected';
      if (searxInput && cfg?.masked?.searxngUrl) searxInput.value = cfg.masked.searxngUrl;
    };

    fetchConfig().then((cfg) => paintStatus(cfg));

    container.querySelector('#srch-keys-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (testMsg) testMsg.textContent = 'Saving & testing…';
      try {
        const serperApiKey = container.querySelector('#srch-serper-key').value.trim();
        const braveApiKey = container.querySelector('#srch-brave-key').value.trim();
        const searxngUrl = searxInput.value.trim();
        const saved = await saveConfig({ serperApiKey, braveApiKey, searxngUrl });
        container.querySelector('#srch-serper-key').value = '';
        container.querySelector('#srch-brave-key').value = '';
        paintStatus(saved);
        const test = await testConfig();
        if (test?.ok) {
          if (testMsg) testMsg.textContent = `Connected: ${test.provider} (${test.count} live results)`;
          actions.toast(`Search connected: ${test.provider}`);
        } else {
          if (testMsg) testMsg.textContent = test?.error || 'Saved, but no live API key active.';
          actions.toast('Search config saved');
        }
      } catch (err) {
        if (testMsg) testMsg.textContent = `Failed: ${err.message}`;
      }
    });

    container.querySelector('#srch-clear-serper')?.addEventListener('click', async () => {
      paintStatus(await saveConfig({ clearSerper: true }));
      if (testMsg) testMsg.textContent = 'Google Serper key cleared.';
    });
    container.querySelector('#srch-clear-brave')?.addEventListener('click', async () => {
      paintStatus(await saveConfig({ clearBrave: true }));
      if (testMsg) testMsg.textContent = 'Brave key cleared.';
    });
    container.querySelector('#srch-clear-searxng')?.addEventListener('click', async () => {
      if (searxInput) searxInput.value = '';
      paintStatus(await saveConfig({ clearSearxng: true }));
      if (testMsg) testMsg.textContent = 'SearXNG URL cleared.';
    });
  }
}
