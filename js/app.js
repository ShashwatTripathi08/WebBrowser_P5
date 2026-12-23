/* ==========================================================================
   Vela Main Controller (js/app.js)
   Connects the reactive Store, Omnibox Router, Live Reader, Contextual AI,
   Touch Gestures, Split View dragging, and Keyboard Shortcuts to the DOM.
   ========================================================================== */

import { ICONS, THEME_SWATCHES } from './data.js';
import { store } from './store.js';
import {
  getDomainLabel,
  isFrameBlocked,
  stripTrackingParams,
  matchLinkRule,
  parseOmniboxInput
} from './router.js';
import {
  escapeHtml,
  fetchWikiSummary,
  renderNewTabHTML,
  renderMorningBriefHTML,
  renderLearnViewHTML,
  renderExternalBlockedHTML,
  renderWikiArticleHTML
} from './reader.js';
import { QUICK_SKILLS, generateAssistantReply } from './assistant.js';

// ---- DOM Helpers ----
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let lastRenderedTabKey = '';
let cmdSelectedIndex = 0;
let cmdResults = [];
let peekState = null; // { title, url }
let activeModal = null; // 'command' | 'theme' | 'boost' | 'settings' | 'peek' | null
let settingsTab = 'privacy'; // 'privacy' | 'rules' | 'history'
let chatBusy = false;

// ---- Toast Feedback (Dia adaptive pill toast) ----
function showToast(message) {
  const stack = $('#toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'all 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, 2100);
}

// ---- Apply Active Space Theme + Appearance to :root ----
function applyTheme() {
  const s = store.state;
  const space = store.getActiveSpace();
  const root = document.documentElement;
  root.setAttribute('data-theme', s.appearance);
  root.setAttribute('data-ui-scale', s.preferences?.uiScale || 'default');
  root.style.setProperty('--space-hue', String(space.hue));
  root.style.setProperty('--space-sat', `${space.sat}%`);
  root.style.setProperty('--space-intensity', String(space.intensity));
  root.style.setProperty('--space-grain', String(space.grain));
  root.style.setProperty('--accent-color', space.accent);
  root.style.setProperty('--accent-soft', `color-mix(in srgb, ${space.accent} 15%, transparent)`);
  root.style.setProperty('--accent-ink', s.appearance === 'dark' ? '#0b0f17' : '#ffffff');

  // Update mobile status-bar theme-color meta dynamically
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', s.appearance === 'dark' ? '#0e1116' : '#f5f7fa');
  }

  // Sidebar collapse state
  const shell = $('#browser-shell');
  shell.classList.toggle('sidebar-collapsed', !!s.sidebarCollapsed);
}

// ---- Render Left Sidebar (Arc + Zen Vertical Rail) ----
function renderSidebar() {
  const s = store.state;
  const space = store.getActiveSpace();
  const activeTab = store.getActiveTab();
  const domainText = activeTab ? getDomainLabel(activeTab.url) : 'Search or URL';

  // Update integrated URL pill label
  const urlLabel = $('#sidebar-url-label');
  if (urlLabel) urlLabel.textContent = domainText === 'new tab' ? 'Search or enter URL…' : domainText;

  // 3x2 Favorites Grid
  const favGrid = $('#favorites-grid');
  favGrid.innerHTML = s.favorites
    .map((fav) => {
      const isActive = activeTab && activeTab.url === fav.url;
      return `
        <button class="fav-tile ${isActive ? 'is-active' : ''}" data-fav-id="${fav.id}" title="${escapeHtml(fav.title)}" aria-label="${escapeHtml(fav.title)}">
          ${ICONS[fav.icon] || ICONS.globe}
          <span class="fav-tile-dot"></span>
        </button>
      `;
    })
    .join('');

  // Space Header
  $('#active-space-name').textContent = space.name;
  $('#active-space-dot').style.background = space.accent;

  // Folders & Pinned Tabs
  const foldersHtml = space.folders
    .map((folder) => {
      const rows = folder.tabIds
        .map((id) => s.tabs[id])
        .filter(Boolean)
        .map((t) => renderTabRowHTML(t, activeTab?.id === t.id, true))
        .join('');
      return `
        <div class="folder-block has-tint ${folder.collapsed ? 'is-collapsed' : ''}">
          <button class="folder-header" data-toggle-folder="${folder.id}">
            <span>${escapeHtml(folder.emoji || '📁')}</span>
            <span class="tab-title">${escapeHtml(folder.name)}</span>
            <span class="folder-chevron">${ICONS.chevron}</span>
          </button>
          <div class="folder-items">${rows}</div>
        </div>
      `;
    })
    .join('');

  const pinnedHtml = space.pinnedTabIds
    .map((id) => s.tabs[id])
    .filter(Boolean)
    .map((t) => renderTabRowHTML(t, activeTab?.id === t.id, true))
    .join('');

  $('#pinned-list').innerHTML = foldersHtml + pinnedHtml;

  // Today (Ephemeral) Tabs
  const todayRows = space.todayTabIds
    .map((id) => s.tabs[id])
    .filter(Boolean)
    .map((t) => renderTabRowHTML(t, activeTab?.id === t.id, false))
    .join('');
  $('#today-list').innerHTML = todayRows;
  $('#clear-today-btn').style.visibility = space.todayTabIds.length > 0 ? 'visible' : 'hidden';

  // Footer Space Dots
  $('#space-dots').innerHTML = s.spaces
    .map(
      (sp) => `
        <button
          class="space-dot ${sp.id === space.id ? 'is-active' : ''}"
          style="background:${sp.accent};color:${sp.accent}"
          data-space-id="${sp.id}"
          title="${escapeHtml(sp.name)}"
          aria-label="Switch to ${escapeHtml(sp.name)} Space"
        ></button>
      `
    )
    .join('');

  // Appearance quick icon
  const themeBtn = $('#sidebar-theme-mode-btn');
  if (themeBtn) {
    themeBtn.innerHTML = s.appearance === 'dark' ? ICONS.sun : ICONS.moon;
    themeBtn.title = s.appearance === 'dark' ? 'Switch to Porcelain Light' : 'Switch to Midnight Glass';
  }
}

function renderTabRowHTML(tab, isActive, isPinned) {
  return `
    <div class="tab-row ${isActive ? 'is-active' : ''}" data-tab-id="${tab.id}" role="button" tabindex="0">
      <span class="tab-icon">${ICONS[tab.icon] || ICONS.globe}</span>
      <span class="tab-title">${escapeHtml(tab.title)}</span>
      <span class="tab-actions">
        <button class="tab-action-btn" data-split-tab="${tab.id}" title="Open in Split" aria-label="Open in Split">${ICONS.split}</button>
        <button class="tab-action-btn" data-close-tab="${tab.id}" title="${isPinned ? 'Remove' : 'Close'}" aria-label="Close tab">${ICONS.close}</button>
      </span>
    </div>
  `;
}

// ---- Render Primary Pane Top Bar + Mobile Floating Bottom Pill ----
function renderChrome() {
  const s = store.state;
  const activeTab = store.getActiveTab();
  const domain = activeTab ? getDomainLabel(activeTab.url) : 'vela';
  const title = activeTab ? activeTab.title : 'New Tab';
  const space = store.getActiveSpace();

  const isNewTab = activeTab?.url === 'vela://newtab';

  // Desktop / iPad breadcrumb pill (hidden on New Tab to avoid "new tab / New Tab" clutter)
  const bcBtn = $('#breadcrumb-btn');
  const bcDomain = $('#breadcrumb-domain');
  const bcTitle = $('#breadcrumb-title');
  if (bcBtn) bcBtn.classList.toggle('hidden', isNewTab);
  if (bcDomain) bcDomain.textContent = domain;
  if (bcTitle) bcTitle.textContent = title;

  // Seamless floating chrome on New Tab
  const primaryBar = $('#primary-pane-bar');
  if (primaryBar) {
    primaryBar.classList.toggle('is-seamless', isNewTab);
  }

  // Show sidebar restore toggle when collapsed
  const restoreBtn = $('#pane-sidebar-toggle');
  if (restoreBtn) {
    restoreBtn.classList.toggle('hidden', !s.sidebarCollapsed && window.innerWidth >= 768);
  }

  // Split button active state
  const splitBtn = $('#pane-split-toggle');
  if (splitBtn) splitBtn.classList.toggle('is-active', s.splitOpen);

  // Mobile floating bottom bar
  $('#mobile-url-main').textContent = activeTab?.url === 'vela://newtab' ? 'Search or ask…' : title;
  $('#mobile-url-sub').textContent = `${space.name} · ${domain}`;
  $('#mobile-tab-count').textContent = String(store.getSpaceTabs(space.id).length);
}

// ---- Render Primary Viewport Content (smartly cached to prevent flicker) ----
async function renderPrimaryPane(force = false) {
  const s = store.state;
  const activeTab = store.getActiveTab();
  if (!activeTab) return;
  const boostKey = activeTab.url.startsWith('vela://wiki') ? 'vela://wiki' : getDomainLabel(activeTab.url);
  const boost = s.boosts[boostKey] || {};
  const key = `${activeTab.id}|${activeTab.url}|${s.appearance}|${s.preferences?.showClock}|${activeTab.url === 'vela://settings' ? settingsTab : ''}|${JSON.stringify(boost)}`;
  if (!force && key === lastRenderedTabKey) return;
  lastRenderedTabKey = key;

  const body = $('#primary-pane-body');
  const url = activeTab.url;

  if (url === 'vela://newtab') {
    body.innerHTML = renderNewTabHTML(store.getActiveSpace(), s.appearance, s.preferences);
    const form = $('[data-newtab-form]', body);
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = $('input', form).value.trim();
      if (val) executeOmniboxQuery(val);
    });
    return;
  }

  if (url === 'vela://brief') {
    body.innerHTML = renderMorningBriefHTML(s.appearance);
    return;
  }

  if (url === 'vela://learn') {
    body.innerHTML = renderLearnViewHTML();
    return;
  }

  if (url === 'vela://settings') {
    body.innerHTML = renderSettingsTabHTML(settingsTab);
    bindSettingsTabEvents(body);
    return;
  }

  if (url === 'vela://notes') {
    body.innerHTML = renderNotesPaneHTML('primary-notes');
    bindNotesEditor(body);
    return;
  }

  if (url.startsWith('vela://wiki/')) {
    const topic = url.replace('vela://wiki/', '');
    body.innerHTML = `<div class="editorial-wrap"><div class="editorial-kicker">Loading Reader…</div><h1 class="editorial-title">${escapeHtml(decodeURIComponent(topic).replaceAll('_', ' '))}</h1></div>`;
    const article = await fetchWikiSummary(topic);
    // Guard against fast tab switches while network request was in flight
    if (lastRenderedTabKey !== key) return;
    body.innerHTML = renderWikiArticleHTML(article, boost);
    return;
  }

  if (isFrameBlocked(url)) {
    body.innerHTML = renderExternalBlockedHTML(url, activeTab.title);
    return;
  }

  // Real live embeddable website in sandboxed iframe!
  body.innerHTML = `<iframe class="pane-iframe" src="${escapeHtml(url)}" title="${escapeHtml(activeTab.title)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`;
}

// ---- Render Secondary Split View Pane (Dia Chat / Notes / Tab) ----
function renderSecondaryPane() {
  const s = store.state;
  const primary = $('#primary-pane');
  const secondary = $('#secondary-pane');
  const divider = $('#split-divider');

  const showSplit = !!s.splitOpen && window.innerWidth >= 768;
  secondary.classList.toggle('hidden', !showSplit);
  divider.classList.toggle('hidden', !showSplit);

  if (!showSplit) {
    primary.style.flex = '1';
    secondary.style.flex = '';
    return;
  }

  primary.style.flex = `${s.splitRatio} 1 0%`;
  secondary.style.flex = `${1 - s.splitRatio} 1 0%`;

  // Update segmented switcher in split header
  $$('[data-secondary-view]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.secondaryView === s.secondaryView);
  });

  const body = $('#secondary-pane-body');
  if (s.secondaryView === 'chat') {
    if (!$('.assistant-feed', body)) {
      body.innerHTML = renderAssistantShellHTML();
      bindAssistantComposer(body);
    }
    updateAssistantMessages();
  } else if (s.secondaryView === 'notes') {
    if (!$('[data-notes-editor]', body)) {
      body.innerHTML = renderNotesPaneHTML('split-notes');
      bindNotesEditor(body);
    }
  } else if (s.secondaryView === 'tab') {
    const tab = s.tabs[s.secondaryTabId];
    if (!tab) {
      body.innerHTML = `<div class="external-card"><h2>Pick a tab to split</h2><p>Hover any tab in the sidebar and click the Split icon.</p></div>`;
      return;
    }
    if (tab.url.startsWith('vela://wiki/')) {
      const topic = tab.url.replace('vela://wiki/', '');
      body.innerHTML = `<div class="editorial-wrap"><div class="editorial-kicker">Loading split…</div></div>`;
      fetchWikiSummary(topic).then((art) => {
        if (store.state.secondaryView === 'tab' && store.state.secondaryTabId === tab.id) {
          body.innerHTML = renderWikiArticleHTML(art, s.boosts['vela://wiki'] || {});
        }
      });
    } else if (tab.url === 'vela://brief') {
      body.innerHTML = renderMorningBriefHTML(s.appearance);
    } else if (tab.url === 'vela://learn') {
      body.innerHTML = renderLearnViewHTML();
    } else if (tab.url === 'vela://notes') {
      body.innerHTML = renderNotesPaneHTML('split-tab-notes');
      bindNotesEditor(body);
    } else if (isFrameBlocked(tab.url)) {
      body.innerHTML = renderExternalBlockedHTML(tab.url, tab.title);
    } else {
      body.innerHTML = `<iframe class="pane-iframe" src="${escapeHtml(tab.url)}" title="${escapeHtml(tab.title)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`;
    }
  }
}

function renderNotesPaneHTML(id) {
  const { title, content } = store.state.notes;
  return `
    <div class="notes-pane" data-notes-editor="${id}">
      <input class="notes-title-input" data-note-title value="${escapeHtml(title)}" placeholder="Untitled note…" aria-label="Note title" />
      <div class="notes-toolbar">
        <button class="pill-btn" data-insert-bullet>+ Bullet</button>
        <button class="pill-btn" data-copy-note>${ICONS.copy} Copy</button>
        <span style="margin-left:auto;font-size:11px;color:var(--ink-tertiary)">Saved locally</span>
      </div>
      <textarea class="notes-body" data-note-body placeholder="Capture thoughts alongside your tabs…">${escapeHtml(content)}</textarea>
    </div>
  `;
}

function bindNotesEditor(root) {
  const titleEl = $('[data-note-title]', root);
  const bodyEl = $('[data-note-body]', root);
  titleEl?.addEventListener('input', () => store.updateNotes({ title: titleEl.value }));
  bodyEl?.addEventListener('input', () => store.updateNotes({ content: bodyEl.value }));
  $('[data-insert-bullet]', root)?.addEventListener('click', () => {
    bodyEl.value += (bodyEl.value.endsWith('\n') || !bodyEl.value ? '' : '\n') + '• ';
    bodyEl.focus();
    store.updateNotes({ content: bodyEl.value });
  });
  $('[data-copy-note]', root)?.addEventListener('click', () => {
    navigator.clipboard?.writeText(`${titleEl.value}\n\n${bodyEl.value}`);
    showToast('Note copied');
  });
}

function renderAssistantShellHTML() {
  const skillsHtml = QUICK_SKILLS.map(
    (sk) => `<button class="quiet-chip" data-skill-prompt="${escapeHtml(sk.label)}" style="flex-shrink:0">${escapeHtml(sk.label)}</button>`
  ).join('');
  return `
    <div class="assistant-pane">
      <div class="assistant-head">
        <div style="display:flex;align-items:center;gap:7px;font-weight:500;font-size:13px">
          <span style="color:var(--accent-color);display:inline-flex">${ICONS.spark}</span>
          <span>Ask Vela</span>
        </div>
      </div>
      <div class="assistant-feed"></div>
      <div class="assistant-skills">${skillsHtml}</div>
      <form class="assistant-composer">
        <input type="text" placeholder="Ask about this tab or browse a topic…" autocomplete="off" />
        <button type="submit" class="assistant-send" aria-label="Send">${ICONS.send}</button>
      </form>
    </div>
  `;
}

function updateAssistantMessages() {
  const feeds = $$('.assistant-feed');
  if (!feeds.length) return;
  const html = store.state.chatMessages
    .map((m) => {
      if (m.role === 'user') {
        return `<div class="chat-msg user selectable">${escapeHtml(m.body)}</div>`;
      }
      const sources = (m.sources || [])
        .map((src) => `<span class="source-chip">${ICONS.link} ${escapeHtml(src)}</span>`)
        .join('');
      const openBtn = m.openWiki
        ? `<button class="source-chip" data-peek-url="vela://wiki/${encodeURIComponent(m.openWiki)}" data-peek-title="${escapeHtml(m.openWiki)}" style="color:var(--accent-color)">${ICONS.eye} Open in Peek</button>`
        : '';
      return `
        <div class="chat-msg assistant selectable">
          ${m.title ? `<h4>${escapeHtml(m.title)}</h4>` : ''}
          <div style="white-space:pre-line">${escapeHtml(m.body)}</div>
          ${sources || openBtn ? `<div class="source-chip-row">${sources}${openBtn}</div>` : ''}
        </div>
      `;
    })
    .join('');
  feeds.forEach((feed) => {
    feed.innerHTML = html;
    feed.scrollTop = feed.scrollHeight;
  });
}

function bindAssistantComposer(root) {
  const form = $('.assistant-composer', root);
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('input', form);
    const val = input.value.trim();
    if (!val || chatBusy) return;
    input.value = '';
    submitAssistantPrompt(val);
  });
}

async function submitAssistantPrompt(prompt) {
  if (chatBusy) return;
  chatBusy = true;
  if (activeModal !== 'ask' && (!store.state.splitOpen || store.state.secondaryView !== 'chat')) {
    store.setSplit(true, 'chat');
  }
  store.addChatMessage({ role: 'user', body: prompt });
  updateAssistantMessages();
  const reply = await generateAssistantReply(prompt, {
    activeTab: store.getActiveTab(),
    activeSpace: store.getActiveSpace(),
    privacy: store.state.privacy
  });
  store.addChatMessage({ role: 'assistant', ...reply });
  updateAssistantMessages();
  chatBusy = false;
}

// ---- Omnibox Navigation (respects Air Traffic Control Link Rules!) ----
function executeOmniboxQuery(raw, opts = {}) {
  const parsed = parseOmniboxInput(raw, store.state.preferences?.searchEngine || 'wiki');
  if (parsed.kind === 'empty') return;

  // Check Link Rules before opening
  const rule = matchLinkRule(parsed.url, store.state.linkRules);
  let targetSpaceId = rule ? rule.spaceId : store.state.activeSpaceId;
  if (rule && targetSpaceId !== store.state.activeSpaceId) {
    const targetSpace = store.state.spaces.find((sp) => sp.id === targetSpaceId);
    if (targetSpace) showToast(`Routed to ${targetSpace.name}`);
  }

  store.openUrl({
    title: parsed.title || parsed.query || raw,
    url: parsed.url,
    icon: parsed.icon || 'globe',
    targetSpaceId,
    inSplit: !!opts.inSplit
  });
  closeOverlay();
  closeMobileDrawer();
}

// ---- Overlays & Modals ----
function openCommandBar() {
  activeModal = 'command';
  cmdSelectedIndex = 0;
  const root = $('#overlay-root');
  root.innerHTML = `
    <div class="overlay" data-overlay-bg>
      <div class="cmd-card" role="dialog" aria-label="Command Bar">
        <div class="cmd-input-row">
          <span style="color:var(--ink-tertiary);display:inline-flex">${ICONS.search}</span>
          <input id="cmd-input" type="text" placeholder="Search, ask !w, enter URL, or run command…" autocomplete="off" />
          <span class="cmd-intent-pill" id="cmd-intent">Jump</span>
        </div>
        <div class="cmd-list" id="cmd-list"></div>
      </div>
    </div>
  `;
  const input = $('#cmd-input');
  requestAnimationFrame(() => input.focus());
  setTimeout(() => input.focus(), 40);
  updateCommandResults('');
  input.addEventListener('input', () => {
    cmdSelectedIndex = 0;
    updateCommandResults(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      cmdSelectedIndex = (cmdSelectedIndex + 1) % Math.max(1, cmdResults.length);
      highlightCommandSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      cmdSelectedIndex = (cmdSelectedIndex - 1 + Math.max(1, cmdResults.length)) % Math.max(1, cmdResults.length);
      highlightCommandSelection();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (cmdResults[cmdSelectedIndex]) {
        cmdResults[cmdSelectedIndex].run();
      } else if (input.value.trim()) {
        executeOmniboxQuery(input.value);
      }
    }
  });
}

function updateCommandResults(raw) {
  const q = raw.trim().toLowerCase();
  const s = store.state;
  const parsed = parseOmniboxInput(raw, store.state.preferences?.searchEngine || 'wiki');
  $('#cmd-intent').textContent = q ? parsed.label : 'Quick Jump';

  const items = [];
  if (q) {
    items.push({
      icon: parsed.icon || 'spark',
      title: parsed.kind === 'query' ? `Browse for Me: “${raw.trim()}”` : raw.trim(),
      sub: `${parsed.label} · ${parsed.url}`,
      run: () => executeOmniboxQuery(raw)
    });
    if (parsed.kind === 'query') {
      items.push({
        icon: 'spark',
        title: `Ask Vela Chat: “${raw.trim()}”`,
        sub: 'Answer in the Split Assistant pane',
        run: () => {
          closeOverlay();
          submitAssistantPrompt(raw.trim());
        }
      });
    }
  }

  // Open Tabs
  Object.values(s.tabs)
    .filter((t) => !q || t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q))
    .slice(0, 5)
    .forEach((t) => {
      items.push({
        icon: t.icon || 'globe',
        title: t.title,
        sub: `Tab · ${getDomainLabel(t.url)}`,
        run: () => {
          store.selectTab(t.id);
          closeOverlay();
          closeMobileDrawer();
        }
      });
    });

  // Built-in Actions
  const actions = [
    { icon: 'split', title: 'Toggle Split View', sub: 'Command · Side-by-side workspace', run: () => { store.setSplit(!s.splitOpen); closeOverlay(); } },
    { icon: 'palette', title: 'Open Space Theme Dial', sub: 'Command · Tint, intensity & film grain', run: () => openThemeDial() },
    { icon: 'wand', title: 'Boost Current Page', sub: 'Command · Font, size & reading tint', run: () => openBoostsPopover() },
    { icon: 'sun', title: s.appearance === 'dark' ? 'Switch to Porcelain Light' : 'Switch to Midnight Glass', sub: 'Command · Toggle appearance', run: () => { store.setAppearance(s.appearance === 'dark' ? 'light' : 'dark'); closeOverlay(); } },
    { icon: 'trash', title: 'Clear Today Tabs', sub: 'Command · Archive ephemeral tabs', run: () => { const n = store.clearTodayTabs(); showToast(n ? `Cleared ${n} tab(s)` : 'Already tidy'); closeOverlay(); } },
    { icon: 'sliders', title: 'Settings & Link Rules', sub: 'Command · Preferences, appearance & routing', run: () => openSettingsTab('general') }
  ];
  actions
    .filter((a) => !q || a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q))
    .forEach((a) => items.push(a));

  cmdResults = items;
  const list = $('#cmd-list');
  list.innerHTML = items
    .map(
      (item, idx) => `
        <button class="cmd-item ${idx === cmdSelectedIndex ? 'is-selected' : ''}" data-cmd-idx="${idx}">
          <span class="cmd-item-icon">${ICONS[item.icon] || ICONS.spark}</span>
          <span class="cmd-item-meta">
            <div class="cmd-item-title">${escapeHtml(item.title)}</div>
            <div class="cmd-item-sub">${escapeHtml(item.sub)}</div>
          </span>
        </button>
      `
    )
    .join('');

  $$('[data-cmd-idx]', list).forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.cmdIdx);
      cmdResults[idx]?.run();
    });
  });
}

function highlightCommandSelection() {
  $$('.cmd-item').forEach((el, idx) => el.classList.toggle('is-selected', idx === cmdSelectedIndex));
}

// ---- Peek Modal (Arc & Dia Preview Sheet) ----
async function openPeek(url, title) {
  activeModal = 'peek';
  peekState = { url, title: title || getDomainLabel(url) };
  const root = $('#overlay-root');
  root.innerHTML = `
    <div class="overlay is-centered" data-overlay-bg>
      <div class="peek-card" role="dialog" aria-label="Peek Preview">
        <div class="pane-bar">
          <div class="pane-bar-left">
            <span class="breadcrumb-pill"><span class="breadcrumb-domain">peek</span><span class="breadcrumb-sep">/</span><span class="breadcrumb-title">${escapeHtml(peekState.title)}</span></span>
          </div>
          <div class="pane-bar-right">
            <button class="pill-btn" id="peek-split-btn">${ICONS.split} Split</button>
            <button class="pill-btn is-solid" id="peek-expand-btn">Keep Tab</button>
            <button class="icon-btn" data-close-overlay aria-label="Close">${ICONS.close}</button>
          </div>
        </div>
        <div class="pane-body" id="peek-body"></div>
      </div>
    </div>
  `;
  const body = $('#peek-body');
  if (url.startsWith('vela://wiki/')) {
    body.innerHTML = `<div class="editorial-wrap"><div class="editorial-kicker">Loading Peek…</div></div>`;
    const art = await fetchWikiSummary(url.replace('vela://wiki/', ''));
    if (activeModal === 'peek') body.innerHTML = renderWikiArticleHTML(art, store.state.boosts['vela://wiki'] || {});
  } else if (isFrameBlocked(url)) {
    body.innerHTML = renderExternalBlockedHTML(url, title);
  } else {
    body.innerHTML = `<iframe class="pane-iframe" src="${escapeHtml(url)}" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>`;
  }

  $('#peek-expand-btn')?.addEventListener('click', () => {
    store.openUrl({ title: peekState.title, url: peekState.url, icon: 'book' });
    closeOverlay();
  });
  $('#peek-split-btn')?.addEventListener('click', () => {
    store.openUrl({ title: peekState.title, url: peekState.url, icon: 'book', inSplit: true });
    closeOverlay();
  });
}

// ---- Theme Dial Popover (Arc Rotary Dial Tribute!) ----
function openThemeDial() {
  activeModal = 'theme';
  const space = store.getActiveSpace();
  const s = store.state;
  const dialAngle = Math.round((space.intensity - 0.5) * 240);
  const root = $('#overlay-root');
  root.innerHTML = `
    <div class="overlay is-centered" data-overlay-bg>
      <div class="popover-card" role="dialog" aria-label="Space Theme Dial">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div style="font-family:var(--font-serif);font-size:20px">${escapeHtml(space.name)}</div>
          <div class="segmented">
            <button data-set-appearance="dark" class="${s.appearance === 'dark' ? 'is-active' : ''}">Midnight</button>
            <button data-set-appearance="light" class="${s.appearance === 'light' ? 'is-active' : ''}">Porcelain</button>
          </div>
        </div>
        <div class="swatch-grid">
          ${THEME_SWATCHES.map(
            (sw) => `
              <button
                class="swatch-dot ${sw.accent === space.accent ? 'is-active' : ''}"
                style="background:${sw.accent}"
                data-swatch-hue="${sw.hue}"
                data-swatch-sat="${sw.sat}"
                data-swatch-accent="${sw.accent}"
                title="${sw.name}"
                aria-label="${sw.name}"
              ></button>
            `
          ).join('')}
        </div>
        <div class="dial-row">
          <div style="flex:1">
            <div class="range-label"><span>Intensity</span><span class="mono" id="intensity-val">${Math.round(space.intensity * 10)}</span></div>
            <input type="range" class="clean-range" id="intensity-range" min="0" max="1" step="0.05" value="${space.intensity}" />
            <div class="range-label" style="margin-top:12px"><span>Film Grain</span><span class="mono" id="grain-val">${Math.round(space.grain * 100)}</span></div>
            <input type="range" class="clean-range" id="grain-range" min="0" max="0.12" step="0.005" value="${space.grain}" />
          </div>
          <div style="width:58px;height:58px;border-radius:50%;border:1px solid var(--border-strong);background:var(--bg-muted);display:flex;align-items:center;justify-content:center;flex-shrink:0;position:relative" id="dial-knob" title="Intensity Dial">
            <div style="position:absolute;top:7px;width:4px;height:14px;border-radius:99px;background:var(--accent-color);transform-origin:center 22px;transform:rotate(${dialAngle}deg)" id="dial-needle"></div>
          </div>
        </div>
        <form id="new-space-form" style="display:flex;gap:6px;padding-top:10px;border-top:1px solid var(--border-hairline)">
          <input type="text" placeholder="New space name…" style="flex:1;min-width:0;padding:6px 10px;border-radius:10px;border:1px solid var(--border-hairline);background:var(--bg-muted);font-size:12.5px;outline:none" />
          <button type="submit" class="pill-btn is-solid">+ Add</button>
        </form>
      </div>
    </div>
  `;

  $$('[data-set-appearance]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.setAppearance(btn.dataset.setAppearance);
      openThemeDial();
    })
  );
  $$('[data-swatch-accent]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.updateSpaceTheme({
        hue: Number(btn.dataset.swatchHue),
        sat: Number(btn.dataset.swatchSat),
        accent: btn.dataset.swatchAccent
      });
      openThemeDial();
    })
  );
  $('#intensity-range')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    store.updateSpaceTheme({ intensity: val });
    $('#intensity-val').textContent = String(Math.round(val * 10));
    $('#dial-needle').style.transform = `rotate(${Math.round((val - 0.5) * 240)}deg)`;
  });
  $('#grain-range')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    store.updateSpaceTheme({ grain: val });
    $('#grain-val').textContent = String(Math.round(val * 100));
  });
  $('#new-space-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = $('input', e.target).value.trim();
    if (!val) return;
    const sw = THEME_SWATCHES[store.state.spaces.length % THEME_SWATCHES.length];
    store.addSpace(val, sw);
    showToast(`Created Space · ${val}`);
    closeOverlay();
  });
}

// ---- Boosts Popover (Arc Per-Site Restyling!) ----
function openBoostsPopover() {
  activeModal = 'boost';
  const activeTab = store.getActiveTab();
  const key = activeTab?.url?.startsWith('vela://wiki') ? 'vela://wiki' : getDomainLabel(activeTab?.url || '');
  const cur = store.state.boosts[key] || { font: 'sans', scale: 16, tint: 'paper' };
  const root = $('#overlay-root');
  root.innerHTML = `
    <div class="overlay is-right" data-overlay-bg>
      <div class="popover-card" role="dialog" aria-label="Boost Site Style">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div style="font-family:var(--font-serif);font-size:20px">Boost · ${escapeHtml(key)}</div>
          <button class="icon-btn" data-close-overlay aria-label="Close">${ICONS.close}</button>
        </div>
        <div>
          <div class="range-label"><span>Typeface</span></div>
          <div class="segmented" style="width:100%;justify-content:space-between">
            ${['sans', 'serif', 'mono'].map((f) => `<button style="flex:1" data-boost-font="${f}" class="${cur.font === f ? 'is-active' : ''}">${f}</button>`).join('')}
          </div>
        </div>
        <div>
          <div class="range-label"><span>Reading Size</span><span class="mono" id="boost-scale-val">${cur.scale}px</span></div>
          <input type="range" class="clean-range" id="boost-scale-range" min="13" max="22" step="1" value="${cur.scale}" />
        </div>
        <div>
          <div class="range-label"><span>Page Tint</span></div>
          <div class="swatch-grid">
            ${[
              { id: 'paper', bg: '#faf8f4' },
              { id: 'sepia', bg: '#f4ecdc' },
              { id: 'sage', bg: '#ebf0ea' },
              { id: 'slate', bg: '#e9edf2' },
              { id: 'night', bg: '#171614' }
            ]
              .map(
                (t) => `<button class="swatch-dot ${cur.tint === t.id ? 'is-active' : ''}" style="background:${t.bg}" data-boost-tint="${t.id}" title="${t.id}"></button>`
              )
              .join('')}
          </div>
        </div>
        <div style="font-size:11.5px;color:var(--ink-tertiary)">Applies live to Reader views and saves automatically per domain.</div>
      </div>
    </div>
  `;

  $$('[data-boost-font]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.setBoost(key, { font: btn.dataset.boostFont });
      openBoostsPopover();
    })
  );
  $$('[data-boost-tint]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.setBoost(key, { tint: btn.dataset.boostTint });
      openBoostsPopover();
    })
  );
  $('#boost-scale-range')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    store.setBoost(key, { scale: val });
    $('#boost-scale-val').textContent = `${val}px`;
  });
}

// ---- Sleek Concise Full-Tab Settings View (vela://settings) ----
function openSettingsTab(tab = 'general') {
  settingsTab = tab;
  closeOverlay();
  closeMobileDrawer();
  store.openUrl({
    title: 'Settings',
    url: 'vela://settings',
    icon: 'sliders'
  });
  renderPrimaryPane(true);
}

function renderSettingsTabHTML(tab = 'general') {
  const s = store.state;
  const space = store.getActiveSpace();
  const prefs = s.preferences || {};

  const navItems = [
    { id: 'general', label: 'General' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'privacy', label: 'Privacy' },
    { id: 'rules', label: 'Link Rules' },
    { id: 'shortcuts', label: 'Shortcuts' }
  ];

  let bodyHtml = '';
  if (tab === 'general') {
    bodyHtml = `
      <div>
        <div class="settings-group-label">Search & Browsing</div>
        <div class="settings-group">
          <div class="setting-row">
            <div>
              <div class="setting-title">Default Search Engine</div>
              <div class="setting-desc">Used when typing plain queries in the Command Bar or New Tab.</div>
            </div>
            <select class="settings-select" data-pref-select="searchEngine">
              <option value="wiki" ${prefs.searchEngine === 'wiki' ? 'selected' : ''}>Browse for Me</option>
              <option value="ddg" ${prefs.searchEngine === 'ddg' ? 'selected' : ''}>DuckDuckGo</option>
              <option value="google" ${prefs.searchEngine === 'google' ? 'selected' : ''}>Google</option>
              <option value="perplexity" ${prefs.searchEngine === 'perplexity' ? 'selected' : ''}>Perplexity</option>
            </select>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Auto-Archive Today Tabs</div>
              <div class="setting-desc">Keep unpinned tabs tidy automatically.</div>
            </div>
            <select class="settings-select" data-pref-select="autoArchiveHours">
              <option value="2" ${Number(prefs.autoArchiveHours) === 2 ? 'selected' : ''}>2 hours</option>
              <option value="8" ${Number(prefs.autoArchiveHours) === 8 ? 'selected' : ''}>8 hours</option>
              <option value="12" ${Number(prefs.autoArchiveHours) === 12 ? 'selected' : ''}>12 hours</option>
              <option value="24" ${Number(prefs.autoArchiveHours) === 24 ? 'selected' : ''}>24 hours</option>
              <option value="0" ${Number(prefs.autoArchiveHours) === 0 ? 'selected' : ''}>Never</option>
            </select>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">New Tab Clock</div>
              <div class="setting-desc">Show the subtle date, time, and Space line above search.</div>
            </div>
            <button class="switch-btn ${prefs.showClock !== false ? 'is-on' : ''}" data-pref-toggle="showClock" aria-label="Toggle New Tab Clock"></button>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Restore Session</div>
              <div class="setting-desc">Reopen your Spaces and tabs automatically on relaunch.</div>
            </div>
            <button class="switch-btn ${prefs.restoreSession !== false ? 'is-on' : ''}" data-pref-toggle="restoreSession" aria-label="Toggle Restore Session"></button>
          </div>
        </div>
      </div>
      <div>
        <div class="settings-group-label">Recent History</div>
        <div class="settings-group">
          ${s.history.length
            ? s.history.slice(0, 6).map((h) => `
                <button class="shortcut-row" style="width:100%;text-align:left" data-open-url="${escapeHtml(h.url)}" data-open-title="${escapeHtml(h.title)}">
                  <span style="font-weight:500">${escapeHtml(h.title)}</span>
                  <span class="mono" style="font-size:11px;color:var(--ink-tertiary)">${escapeHtml(getDomainLabel(h.url))}</span>
                </button>
              `).join('')
            : '<div class="setting-row"><span class="setting-desc">No recent history.</span></div>'}
        </div>
        ${s.history.length ? `<div class="settings-actions-row"><button class="pill-btn" id="clear-history-btn">${ICONS.trash} Clear History</button></div>` : ''}
      </div>
    `;
  } else if (tab === 'appearance') {
    bodyHtml = `
      <div>
        <div class="settings-group-label">Theme & Texture</div>
        <div class="settings-group">
          <div class="setting-row">
            <div>
              <div class="setting-title">Appearance</div>
              <div class="setting-desc">Switch between Midnight Glass dark and Porcelain light.</div>
            </div>
            <div class="segmented">
              <button data-set-appearance="dark" class="${s.appearance === 'dark' ? 'is-active' : ''}">Midnight</button>
              <button data-set-appearance="light" class="${s.appearance === 'light' ? 'is-active' : ''}">Porcelain</button>
            </div>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Space Accent (${escapeHtml(space.name)})</div>
              <div class="setting-desc">Tint applied to active rings, accents, and quartz glow.</div>
            </div>
            <div class="swatch-grid" style="justify-content:flex-end">
              ${THEME_SWATCHES.map(
                (sw) => `<button class="swatch-dot ${sw.accent === space.accent ? 'is-active' : ''}" style="width:22px;height:22px;background:${sw.accent}" data-swatch-hue="${sw.hue}" data-swatch-sat="${sw.sat}" data-swatch-accent="${sw.accent}" title="${sw.name}" aria-label="${sw.name}"></button>`
              ).join('')}
            </div>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Interface Scale</div>
              <div class="setting-desc">Adjust text density for iPad or mobile reading.</div>
            </div>
            <div class="segmented">
              ${['compact', 'default', 'relaxed'].map((sc) => `<button data-set-scale="${sc}" class="${(prefs.uiScale || 'default') === sc ? 'is-active' : ''}" style="text-transform:capitalize">${sc}</button>`).join('')}
            </div>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Quartz Grain</div>
              <div class="setting-desc">Fine mineral texture intensity across the browser.</div>
            </div>
            <input type="range" class="clean-range" style="width:140px" id="settings-grain-range" min="0" max="0.12" step="0.005" value="${space.grain}" />
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-title">Tint Intensity</div>
              <div class="setting-desc">How strongly the active Space color washes the shell.</div>
            </div>
            <input type="range" class="clean-range" style="width:140px" id="settings-intensity-range" min="0" max="1" step="0.05" value="${space.intensity}" />
          </div>
        </div>
      </div>
    `;
  } else if (tab === 'privacy') {
    const rows = [
      { key: 'memory', title: 'Context Memory', desc: 'Let Ask Vela reference the active tab title and topic.' },
      { key: 'blockAds', title: 'Ad Shield', desc: 'Stored preference ready for native WebKit content blockers.' },
      { key: 'blockTrackers', title: 'Tracker Blocker', desc: 'Reduces cross-site tracking across reader sessions.' },
      { key: 'cleanUrlCopy', title: 'Clean URL Copy', desc: 'Strips utm_*, fbclid & gclid parameters when copying links.' }
    ];
    bodyHtml = `
      <div>
        <div class="settings-group-label">Shields & Data</div>
        <div class="settings-group">
          ${rows.map((r) => `
            <div class="setting-row">
              <div>
                <div class="setting-title">${r.title}</div>
                <div class="setting-desc">${r.desc}</div>
              </div>
              <button class="switch-btn ${s.privacy[r.key] ? 'is-on' : ''}" data-toggle-privacy="${r.key}" aria-label="Toggle ${r.title}"></button>
            </div>
          `).join('')}
        </div>
        <div class="settings-actions-row" style="margin-top:12px">
          <button class="pill-btn" id="export-data-btn">${ICONS.share} Export Backup</button>
          <button class="pill-btn" id="reset-demo-btn">${ICONS.refresh} Reset Vela</button>
        </div>
      </div>
    `;
  } else if (tab === 'rules') {
    const rulesHtml = s.linkRules.map((r) => {
      const sp = s.spaces.find((x) => x.id === r.spaceId);
      return `
        <div class="rule-row">
          <span style="color:var(--ink-tertiary)">Contains</span>
          <code class="mono" style="background:var(--bg-canvas);padding:2px 6px;border-radius:6px;border:1px solid var(--border-hairline)">${escapeHtml(r.contains)}</code>
          <span style="color:var(--ink-tertiary)">→</span>
          <strong style="color:${sp?.accent || 'inherit'}">${escapeHtml(sp?.name || r.spaceId)}</strong>
          <button class="icon-btn" style="margin-left:auto" data-del-rule="${r.id}" aria-label="Delete rule">${ICONS.close}</button>
        </div>
      `;
    }).join('');
    bodyHtml = `
      <div>
        <div class="settings-group-label">Air Traffic Control</div>
        <p style="margin:0 0 12px;font-size:13px;color:var(--ink-secondary)">Route matching links automatically into the right Space.</p>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">${rulesHtml || '<div class="setting-desc">No rules yet.</div>'}</div>
        <form id="add-rule-form" style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="rule-domain" type="text" placeholder="e.g. youtube.com" style="flex:1;min-width:160px;padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-canvas);outline:none" />
          <select id="rule-space" class="settings-select" style="height:36px">
            ${s.spaces.map((sp) => `<option value="${sp.id}">${escapeHtml(sp.name)}</option>`).join('')}
          </select>
          <button type="submit" class="pill-btn is-solid" style="height:36px;padding:0 14px">+ Add</button>
        </form>
      </div>
    `;
  } else {
    const shortcuts = [
      { label: 'Command Bar', keys: '⌘ K' },
      { label: 'Toggle Sidebar', keys: '⌘ S' },
      { label: 'Toggle Split View', keys: '⌘ \\' },
      { label: 'Switch Spaces', keys: '⌘ 1 – 3' },
      { label: 'Close Overlay', keys: 'Esc' }
    ];
    bodyHtml = `
      <div>
        <div class="settings-group-label">Keyboard Shortcuts</div>
        <div class="settings-group">
          ${shortcuts.map((sc) => `
            <div class="shortcut-row">
              <span>${sc.label}</span>
              <span class="kbd-cap" style="font-size:11px;padding:3px 8px">${sc.keys}</span>
            </div>
          `).join('')}
        </div>
        <div class="settings-actions-row" style="margin-top:14px">
          <button class="pill-btn" data-open-url="vela://learn" data-open-title="How Vela Works">${ICONS.spark} How Vela Works</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="settings-view selectable">
      <div class="settings-head">
        <h1>Settings</h1>
        <nav class="settings-nav" aria-label="Settings Sections">
          ${navItems.map((n) => `<button data-settings-section="${n.id}" class="${tab === n.id ? 'is-active' : ''}">${n.label}</button>`).join('')}
        </nav>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function bindSettingsTabEvents(root) {
  $$('[data-settings-section]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      settingsTab = btn.dataset.settingsSection;
      renderPrimaryPane(true);
    })
  );
  $$('[data-pref-select]', root).forEach((sel) =>
    sel.addEventListener('change', () => {
      const val = sel.dataset.prefSelect === 'autoArchiveHours' ? Number(sel.value) : sel.value;
      store.updatePreference(sel.dataset.prefSelect, val);
      showToast('Saved');
    })
  );
  $$('[data-pref-toggle]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      const k = btn.dataset.prefToggle;
      store.updatePreference(k, store.state.preferences?.[k] === false);
      renderPrimaryPane(true);
    })
  );
  $$('[data-set-appearance]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.setAppearance(btn.dataset.setAppearance);
      renderPrimaryPane(true);
    })
  );
  $$('[data-set-scale]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.updatePreference('uiScale', btn.dataset.setScale);
      renderPrimaryPane(true);
    })
  );
  $$('[data-swatch-accent]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.updateSpaceTheme({
        hue: Number(btn.dataset.swatchHue),
        sat: Number(btn.dataset.swatchSat),
        accent: btn.dataset.swatchAccent
      });
      renderPrimaryPane(true);
    })
  );
  $('#settings-grain-range', root)?.addEventListener('input', (e) => {
    store.updateSpaceTheme({ grain: Number(e.target.value) });
  });
  $('#settings-intensity-range', root)?.addEventListener('input', (e) => {
    store.updateSpaceTheme({ intensity: Number(e.target.value) });
  });
  $$('[data-toggle-privacy]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.togglePrivacy(btn.dataset.togglePrivacy);
      renderPrimaryPane(true);
    })
  );
  $$('[data-del-rule]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      store.removeLinkRule(btn.dataset.delRule);
      renderPrimaryPane(true);
    })
  );
  $('#add-rule-form', root)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const dom = $('#rule-domain', root).value.trim();
    const sp = $('#rule-space', root).value;
    if (!dom) return;
    store.addLinkRule(dom, sp);
    showToast(`Rule added · ${dom}`);
    renderPrimaryPane(true);
  });
  $('#clear-history-btn', root)?.addEventListener('click', () => {
    store.clearHistory();
    showToast('History cleared');
    renderPrimaryPane(true);
  });
  $('#export-data-btn', root)?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vela-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup downloaded');
  });
  $('#reset-demo-btn', root)?.addEventListener('click', () => {
    store.resetAll();
    showToast('Vela reset to defaults');
  });
}

// ---- Mobile Ask Vela Sheet (Arc Search + Dia Chat on iPhone!) ----
function openMobileAskModal() {
  activeModal = 'ask';
  const root = $('#overlay-root');
  root.innerHTML = `
    <div class="overlay is-centered" data-overlay-bg>
      <div class="peek-card" role="dialog" aria-label="Ask Vela">
        <div class="pane-bar">
          <div class="pane-bar-left">
            <span style="color:var(--accent-color);display:inline-flex">${ICONS.spark}</span>
            <strong style="font-size:13px;font-weight:500">Ask Vela</strong>
          </div>
          <button class="icon-btn" data-close-overlay aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="pane-body" id="mobile-ask-body"></div>
      </div>
    </div>
  `;
  const body = $('#mobile-ask-body');
  body.innerHTML = renderAssistantShellHTML();
  bindAssistantComposer(body);
  updateAssistantMessages();
}

function closeOverlay() {
  activeModal = null;
  $('#overlay-root').innerHTML = '';
}

function closeMobileDrawer() {
  $('#browser-shell').classList.remove('mobile-drawer-open');
}

function openMobileDrawer() {
  $('#browser-shell').classList.add('mobile-drawer-open');
}

// ---- Draggable Split View Divider (Pointer Events = mouse + touch + Pencil!) ----
function initSplitResizer() {
  const divider = $('#split-divider');
  let dragging = false;

  divider.addEventListener('pointerdown', (e) => {
    dragging = true;
    divider.classList.add('is-dragging');
    divider.setPointerCapture(e.pointerId);
  });

  divider.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const rect = $('#panes-container').getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    store.setSplitRatio(ratio);
  });

  const end = () => {
    if (!dragging) return;
    dragging = false;
    divider.classList.remove('is-dragging');
  };
  divider.addEventListener('pointerup', end);
  divider.addEventListener('pointercancel', end);
}

// ---- Mobile Swipe Gesture on Bottom Floating Pill (Switch Spaces!) ----
function initTouchGestures() {
  const pill = $('#mobile-bar');
  let startX = 0;
  pill?.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
  }, { passive: true });
  pill?.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 65) {
      store.cycleSpace(dx < 0 ? 1 : -1);
      showToast(`Space · ${store.getActiveSpace().name}`);
    }
  }, { passive: true });

  // Swipe left on open drawer backdrop to dismiss
  const backdrop = $('#sidebar-backdrop');
  backdrop?.addEventListener('click', closeMobileDrawer);
}

// ---- Global Delegated Click Listener ----
function initDelegatedEvents() {
  document.addEventListener('click', (e) => {
    const t = e.target;

    // Close overlay on backdrop or close button
    if (t.matches('[data-overlay-bg]') || t.closest('[data-close-overlay]')) {
      closeOverlay();
      return;
    }

    // Favorite tile click
    const favBtn = t.closest('[data-fav-id]');
    if (favBtn) {
      const fav = store.state.favorites.find((f) => f.id === favBtn.dataset.favId);
      if (fav) {
        executeOmniboxQuery(fav.url);
      }
      return;
    }

    // Folder collapse toggle
    const folderBtn = t.closest('[data-toggle-folder]');
    if (folderBtn) {
      store.toggleFolder(folderBtn.dataset.toggleFolder);
      return;
    }

    // Tab inline split / close actions
    const splitTabBtn = t.closest('[data-split-tab]');
    if (splitTabBtn) {
      e.stopPropagation();
      store.setSplit(true, 'tab', splitTabBtn.dataset.splitTab);
      closeMobileDrawer();
      return;
    }
    const closeTabBtn = t.closest('[data-close-tab]');
    if (closeTabBtn) {
      e.stopPropagation();
      store.closeTab(closeTabBtn.dataset.closeTab);
      return;
    }

    // Select tab row
    const tabRow = t.closest('[data-tab-id]');
    if (tabRow) {
      store.selectTab(tabRow.dataset.tabId);
      closeMobileDrawer();
      return;
    }

    // Space dots
    const spaceBtn = t.closest('[data-space-id]');
    if (spaceBtn) {
      store.setActiveSpace(spaceBtn.dataset.spaceId);
      return;
    }

    // Open internal or external URL chips/cards
    const openUrlEl = t.closest('[data-open-url]');
    if (openUrlEl) {
      const url = openUrlEl.dataset.openUrl;
      const title = openUrlEl.dataset.openTitle || getDomainLabel(url);
      const rule = matchLinkRule(url, store.state.linkRules);
      store.openUrl({
        title,
        url,
        icon: url.includes('brief') ? 'sun' : url.includes('learn') ? 'spark' : url.includes('notes') ? 'note' : url.includes('wiki') ? 'book' : 'globe',
        targetSpaceId: rule ? rule.spaceId : store.state.activeSpaceId
      });
      closeOverlay();
      closeMobileDrawer();
      return;
    }

    // Peek preview triggers
    const peekEl = t.closest('[data-peek-url]');
    if (peekEl) {
      openPeek(peekEl.dataset.peekUrl, peekEl.dataset.peekTitle);
      return;
    }

    // Clean URL Copy
    const copyEl = t.closest('[data-copy-clean]');
    if (copyEl) {
      const cleaned = store.state.privacy.cleanUrlCopy
        ? stripTrackingParams(copyEl.dataset.copyClean)
        : copyEl.dataset.copyClean;
      navigator.clipboard?.writeText(cleaned);
      showToast('Clean URL copied');
      return;
    }

    // Quick AI Skill chip
    const skillBtn = t.closest('[data-skill-prompt]');
    if (skillBtn) {
      submitAssistantPrompt(skillBtn.dataset.skillPrompt);
      return;
    }

    // Contextual summarize from Reader
    const askCtx = t.closest('[data-ask-context]');
    if (askCtx) {
      submitAssistantPrompt(`Summarize ${askCtx.dataset.askContext}`);
      return;
    }

    // Open Boosts
    if (t.closest('[data-open-boost]')) {
      openBoostsPopover();
      return;
    }

    // Secondary pane segmented switcher
    const secBtn = t.closest('[data-secondary-view]');
    if (secBtn) {
      store.setSplit(true, secBtn.dataset.secondaryView);
      return;
    }
  });

  // Static Shell Controls
  $('#sidebar-collapse-btn')?.addEventListener('click', () => store.toggleSidebar());
  $('#pane-sidebar-toggle')?.addEventListener('click', () => {
    if (window.innerWidth < 768) openMobileDrawer();
    else store.toggleSidebar();
  });
  $('#nav-back-btn')?.addEventListener('click', () => store.goBack());
  $('#nav-forward-btn')?.addEventListener('click', () => store.goForward());
  $('#nav-refresh-btn')?.addEventListener('click', () => {
    renderPrimaryPane(true);
    showToast('Refreshed');
  });
  $('#sidebar-url-pill')?.addEventListener('click', openCommandBar);
  $('#breadcrumb-btn')?.addEventListener('click', openCommandBar);
  $('#new-tab-btn')?.addEventListener('click', () => {
    store.openUrl({ title: 'New Tab', url: 'vela://newtab', icon: 'spark' });
    closeMobileDrawer();
  });
  $('#clear-today-btn')?.addEventListener('click', () => {
    const n = store.clearTodayTabs();
    showToast(n ? `Cleared ${n} tab(s)` : 'Already tidy');
  });
  $('#space-theme-btn')?.addEventListener('click', openThemeDial);
  $('#sidebar-theme-mode-btn')?.addEventListener('click', () =>
    store.setAppearance(store.state.appearance === 'dark' ? 'light' : 'dark')
  );
  $('#sidebar-settings-btn')?.addEventListener('click', () => openSettingsTab('general'));
  $('#pane-split-toggle')?.addEventListener('click', () => store.setSplit(!store.state.splitOpen));
  $('#pane-boost-btn')?.addEventListener('click', openBoostsPopover);
  $('#pane-share-btn')?.addEventListener('click', () => {
    const tab = store.getActiveTab();
    if (!tab) return;
    const cleaned = store.state.privacy.cleanUrlCopy ? stripTrackingParams(tab.url) : tab.url;
    navigator.clipboard?.writeText(cleaned);
    showToast('Clean link copied');
  });
  $('#pane-chat-btn')?.addEventListener('click', () => store.setSplit(true, 'chat'));
  $('#split-close-btn')?.addEventListener('click', () => store.setSplit(false));

  // Mobile floating pill buttons
  $('#mobile-url-trigger')?.addEventListener('click', openCommandBar);
  $('#mobile-tabs-btn')?.addEventListener('click', openMobileDrawer);
  $('#mobile-newtab-btn')?.addEventListener('click', () => {
    store.openUrl({ title: 'New Tab', url: 'vela://newtab', icon: 'spark' });
  });
  $('#mobile-ask-btn')?.addEventListener('click', () => {
    openMobileAskModal();
  });
}

// ---- Keyboard Shortcuts (Arc / Dia muscle memory!) ----
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape' && activeModal) {
      closeOverlay();
      return;
    }
    if (mod && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'l' || e.key.toLowerCase() === 't')) {
      e.preventDefault();
      openCommandBar();
    } else if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      store.toggleSidebar();
    } else if (mod && e.key === '\\') {
      e.preventDefault();
      store.setSplit(!store.state.splitOpen);
    } else if (mod && ['1', '2', '3'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (store.state.spaces[idx]) {
        e.preventDefault();
        store.setActiveSpace(store.state.spaces[idx].id);
      }
    }
  });
}

// ---- Render All ----
function renderAll(reason) {
  applyTheme();
  renderSidebar();
  renderChrome();
  if (reason !== 'split-ratio' && reason !== 'chat') {
    renderPrimaryPane(reason === 'reset');
  }
  renderSecondaryPane();
}

// ---- Hydrate Static SVG Icons ----
function hydrateIcons() {
  $$('[data-icon]').forEach((el) => {
    el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}

// ---- Cursor-Reactive Quartz Specular Sheen (smooth rAF tracking!) ----
function initQuartzEffect() {
  let rafId = null;
  let targetEl = null;
  let nextX = 50;
  let nextY = 45;

  document.addEventListener('pointermove', (e) => {
    const stage = e.target.closest('[data-quartz-stage]');
    if (!stage) {
      if (targetEl) {
        targetEl.style.setProperty('--q-active', '0');
        targetEl = null;
      }
      return;
    }
    if (targetEl && targetEl !== stage) {
      targetEl.style.setProperty('--q-active', '0');
    }
    targetEl = stage;
    const rect = stage.getBoundingClientRect();
    nextX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    nextY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        if (targetEl) {
          targetEl.style.setProperty('--qx', `${nextX.toFixed(2)}%`);
          targetEl.style.setProperty('--qy', `${nextY.toFixed(2)}%`);
          targetEl.style.setProperty('--q-active', '1');
        }
        rafId = null;
      });
    }
  }, { passive: true });
}

// ---- Boot ----
function init() {
  hydrateIcons();
  initDelegatedEvents();
  initSplitResizer();
  initTouchGestures();
  initKeyboardShortcuts();
  initQuartzEffect();
  store.subscribe((_, reason) => renderAll(reason));
  renderAll('boot');

  // Register Service Worker safely for PWA install
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
