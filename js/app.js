// ==========================================================================
// Fia — Liquid Glass Browser Main Orchestrator
// ==========================================================================

import { icon, fiaLogoSvg, ICON_PATHS, VECTOR_PICKER_GROUPS, ALL_VECTOR_NAMES } from './icons.js';
import {
  getState,
  getActiveWorkspace,
  getActiveTab,
  mutate,
  subscribe,
  recordHistory,
  PALETTES
} from './state.js';
import {
  uid,
  escapeHtml,
  safeDomain,
  faviconFor,
  cleanUrl,
  normalizeInput,
  parseFiaUrl,
  debounce,
  tryQuickCalc,
  getMagicTint,
  copyToClipboard,
  externalSearchUrl
} from './utils.js';
import { fetchSuggestions, fetchReader, checkCanEmbed } from './api.js';
import { renderNewTab, unmountNewTab } from './views/newtab.js';
import { renderSearchView } from './views/search.js';
import { renderReaderView } from './views/reader.js';
import { renderSettingsView } from './views/settings.js';
import { renderSplitPane } from './views/split.js';

let currentPageContext = { title: '', url: 'fia://new', siteName: '', summary: '' };
let lastRenderedMainKey = '';

// DOM Refs
const $ = (sel) => document.querySelector(sel);

function toast(msg) {
  const stack = $('#toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast glass-surface';
  el.textContent = msg;
  stack.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  setTimeout(() => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function applyTheme() {
  const state = getState();
  const s = state.settings;
  const ws = getActiveWorkspace();
  const tab = getActiveTab();
  const html = document.documentElement;

  html.dataset.theme = s.theme || 'light';
  html.dataset.glass = s.glassMode || 'crystal';
  html.dataset.specular = s.specularRim ? 'on' : 'off';
  html.dataset.roundness = s.roundness || 'soft';
  html.dataset.density = s.density || 'comfortable';
  html.dataset.fonts = s.fontPairing || 'safari-system';
  html.dataset.motion = s.motion || 'fluid';
  html.dataset.sidebarSide = s.sidebarSide || 'left';
  html.dataset.startTone = s.startPage?.bgTone || 'alabaster';
  html.style.setProperty('--grain-opacity', String(((s.grain ?? 38) / 100) * 0.08));

  // Magic Theme adaptive tinting
  if (s.magicTheme) {
    const activeUrl = tab?.url || '';
    const magic = getMagicTint(activeUrl, ws?.palette || s.palette || 'solar-yellow');
    html.dataset.palette = magic.palette || s.palette || 'solar-yellow';
    if (magic.custom && s.theme === 'light') {
      html.style.setProperty('--magic-tint-1', magic.c1);
      html.style.setProperty('--magic-tint-2', magic.c2);
      html.style.setProperty('--magic-tint-3', magic.c3);
    } else {
      html.style.removeProperty('--magic-tint-1');
      html.style.removeProperty('--magic-tint-2');
      html.style.removeProperty('--magic-tint-3');
    }
  } else {
    html.dataset.palette = s.palette || 'solar-yellow';
    html.style.removeProperty('--magic-tint-1');
    html.style.removeProperty('--magic-tint-2');
    html.style.removeProperty('--magic-tint-3');
  }

  // Update mobile theme-color meta
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = s.theme === 'dark' ? '#0E131B' : '#F7F7F5';

  // Sidebar collapse state
  const shell = $('#app-shell');
  if (shell) shell.classList.toggle('is-sidebar-collapsed', !!s.sidebarCollapsed);
}

function titleForUrl(url) {
  const p = parseFiaUrl(url);
  if (p.route === 'new') return 'Start';
  if (p.route === 'search') return `Search: ${p.q}`;
  if (p.route === 'settings') return 'Settings';
  if (p.route === 'read' || p.route === 'web') return safeDomain(p.target) || p.target;
  return safeDomain(url) || 'Page';
}

function iconForTab(url) {
  const p = parseFiaUrl(url);
  if (p.route === 'new') return icon('sparkle', 14);
  if (p.route === 'search') return icon('search', 14);
  if (p.route === 'settings') return icon('settings', 14);
  const raw = (p.route === 'read' || p.route === 'web') ? p.target : url;
  const fv = faviconFor(raw);
  if (fv) {
    return `<img src="${escapeHtml(fv)}" alt="" class="tab-fav" loading="lazy" onerror="this.style.display='none'"/>`;
  }
  return icon('globe', 14);
}

// Navigation & Actions
function navigate(url, { replace = false, newTab = false, wsId = null } = {}) {
  mutate((state) => {
    if (wsId && state.workspaces.some((w) => w.id === wsId)) {
      state.activeWorkspaceId = wsId;
    }
    const ws = getActiveWorkspace();
    let tab = ws.tabs.find((t) => t.id === state.activeTabId);

    const openFresh = newTab || !tab || (!replace && tab.locked && tab.url !== url);
    if (openFresh) {
      const nt = {
        id: uid('t'),
        title: titleForUrl(url),
        url,
        locked: false,
        done: false,
        snoozed: false,
        history: [url],
        historyIdx: 0,
        createdAt: Date.now()
      };
      ws.tabs.unshift(nt);
      state.activeTabId = nt.id;
      tab = nt;
    } else {
      if (!replace) {
        const nextHist = (tab.history || [tab.url]).slice(0, (tab.historyIdx ?? 0) + 1);
        if (nextHist[nextHist.length - 1] !== url) nextHist.push(url);
        tab.history = nextHist;
        tab.historyIdx = nextHist.length - 1;
      }
      tab.url = url;
      tab.title = titleForUrl(url);
      tab.done = false;
      tab.snoozed = false;
    }
    recordHistory(tab.title, url);
  }, 'nav');
  closeMobileDrawer();
}

function openSmartUrl(rawUrl) {
  const state = getState();
  const target = rawUrl.startsWith('fia://') ? rawUrl : rawUrl;

  // Check Air Traffic Control Link Rules
  const dom = safeDomain(target.startsWith('fia://web?url=') ? decodeURIComponent(target.split('url=')[1] || '') : target).toLowerCase();
  const rule = dom ? state.linkRules.find((r) => r.enabled && dom.includes(r.pattern.toLowerCase())) : null;

  if (target.startsWith('fia://')) {
    navigate(target, { wsId: rule?.workspaceId || null });
    return;
  }

  if (rule) {
    if (rule.openMode === 'peek') return openPeek(target);
    if (rule.openMode === 'split') return openInSplitTab(target);
    if (rule.openMode === 'live') {
      navigate(`fia://web?url=${encodeURIComponent(target)}`, { wsId: rule.workspaceId });
      return;
    }
    navigate(`fia://read?url=${encodeURIComponent(target)}`, { wsId: rule.workspaceId });
    return;
  }

  navigate(`fia://read?url=${encodeURIComponent(target)}`);
}

function navigateInput(raw, tabOverride = 'all') {
  const state = getState();
  const norm = normalizeInput(raw);
  if (norm.kind === 'search') {
    const eng = state.settings.searchEngine || 'fia';
    const stayInApp = state.settings.stayInApp !== false;
    if (!stayInApp && (eng === 'google' || eng === 'ddg' || eng === 'perplexity')) {
      window.open(externalSearchUrl(eng, norm.query), '_blank', 'noopener,noreferrer');
      toast(`Opened search in ${eng}`);
      return;
    }
    navigate(`fia://search?q=${encodeURIComponent(norm.query)}&tab=${encodeURIComponent(tabOverride)}&engine=${encodeURIComponent(eng)}`);
    return;
  }
  if (norm.kind === 'url') {
    openSmartUrl(norm.url);
    return;
  }
  navigate(norm.url);
}

function goBack() {
  const tab = getActiveTab();
  if (!tab || !tab.history || tab.historyIdx <= 0) return;
  mutate(() => {
    tab.historyIdx -= 1;
    tab.url = tab.history[tab.historyIdx];
    tab.title = titleForUrl(tab.url);
  }, 'nav');
}

function goForward() {
  const tab = getActiveTab();
  if (!tab || !tab.history || tab.historyIdx >= tab.history.length - 1) return;
  mutate(() => {
    tab.historyIdx += 1;
    tab.url = tab.history[tab.historyIdx];
    tab.title = titleForUrl(tab.url);
  }, 'nav');
}

function createNewTab(url = 'fia://new') {
  navigate(url, { newTab: true });
}

function switchWorkspace(wsId) {
  mutate((state) => {
    if (state.activeWorkspaceId === wsId) return;
    state.activeWorkspaceId = wsId;
    const ws = state.workspaces.find((w) => w.id === wsId);
    const firstActive = ws?.tabs.find((t) => !t.done && !t.snoozed) || ws?.tabs[0];
    if (firstActive) state.activeTabId = firstActive.id;
    else {
      const nt = { id: uid('t'), title: 'Start', url: 'fia://new', locked: false, done: false, snoozed: false, history: ['fia://new'], historyIdx: 0, createdAt: Date.now() };
      ws.tabs.push(nt);
      state.activeTabId = nt.id;
    }
  }, 'ws');
}

function toggleTabDone(tabId) {
  mutate((state) => {
    const ws = getActiveWorkspace();
    const tab = ws.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.done = !tab.done;
    if (tab.done) tab.snoozed = false;
    if (tab.done && state.activeTabId === tab.id) {
      const next = ws.tabs.find((t) => !t.done && !t.snoozed);
      if (next) state.activeTabId = next.id;
    }
  }, 'tabs');
  toast('Updated task state');
}

function toggleTabLock(tabId) {
  mutate(() => {
    const ws = getActiveWorkspace();
    const tab = ws.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.locked = !tab.locked;
  }, 'tabs');
}

function toggleTabSnooze(tabId) {
  mutate((state) => {
    const ws = getActiveWorkspace();
    const tab = ws.tabs.find((t) => t.id === tabId);
    if (!tab || tab.locked) return;
    tab.snoozed = !tab.snoozed;
    if (tab.snoozed && state.activeTabId === tab.id) {
      const next = ws.tabs.find((t) => !t.done && !t.snoozed);
      if (next) state.activeTabId = next.id;
    }
  }, 'tabs');
  toast('Tab snooze updated');
}

function closeTab(tabId) {
  mutate((state) => {
    const ws = getActiveWorkspace();
    const tab = ws.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.locked) {
      toast('Unlock tab before closing');
      return;
    }
    ws.tabs = ws.tabs.filter((t) => t.id !== tabId);
    ws.folders.forEach((f) => { f.tabIds = f.tabIds.filter((id) => id !== tabId); });
    if (!ws.tabs.length) {
      const nt = { id: uid('t'), title: 'Start', url: 'fia://new', locked: false, done: false, snoozed: false, history: ['fia://new'], historyIdx: 0, createdAt: Date.now() };
      ws.tabs.push(nt);
    }
    if (state.activeTabId === tabId) {
      const next = ws.tabs.find((t) => !t.done && !t.snoozed) || ws.tabs[0];
      state.activeTabId = next.id;
    }
  }, 'tabs');
}

function clearUnlockedTabs() {
  let count = 0;
  mutate((state) => {
    const ws = getActiveWorkspace();
    ws.tabs.forEach((t) => {
      if (!t.locked && !t.done && !t.snoozed) {
        t.done = true;
        count += 1;
      }
    });
    const next = ws.tabs.find((t) => !t.done && !t.snoozed);
    if (next) state.activeTabId = next.id;
    else {
      const nt = { id: uid('t'), title: 'Start', url: 'fia://new', locked: false, done: false, snoozed: false, history: ['fia://new'], historyIdx: 0, createdAt: Date.now() };
      ws.tabs.unshift(nt);
      state.activeTabId = nt.id;
    }
  }, 'tabs');
  toast(count ? `Archived ${count} tab${count === 1 ? '' : 's'} to Done` : 'All visible tabs are locked');
}

function openAsk(initialPrompt = '', articleCtx = null) {
  if (articleCtx) {
    currentPageContext = {
      title: articleCtx.title,
      url: articleCtx.url,
      siteName: articleCtx.siteName,
      summary: articleCtx.description || (articleCtx.paragraphs || []).slice(0, 2).join(' ')
    };
  }
  mutate((state) => {
    state.ui.splitOpen = true;
    state.ui.splitMode = 'ask';
    if (initialPrompt) {
      state.ui.askMessages.push({ id: uid('m'), role: 'user', text: initialPrompt, sources: [] });
      state.ui.askMessages.push({
        id: uid('m'),
        role: 'assistant',
        text: articleCtx?.description
          ? `${articleCtx.title}: ${articleCtx.description}`
          : 'Tap "Summarize page" or send your question below to pull live sources.',
        sources: articleCtx?.url ? [{ title: articleCtx.siteName || 'Article', url: articleCtx.url }] : []
      });
    }
  }, 'split');
}

function openInSplitTab(url) {
  const target = url.startsWith('fia://') ? url : `fia://read?url=${encodeURIComponent(url)}`;
  mutate((state) => {
    state.ui.splitOpen = true;
    state.ui.splitMode = 'tab';
    state.ui.splitTabUrl = target;
  }, 'split');
}

function closeSplit() {
  mutate((state) => { state.ui.splitOpen = false; }, 'split');
}

async function openPeek(rawUrl) {
  const sheet = $('#peek-overlay');
  const content = $('#peek-content');
  const domEl = $('#peek-domain');
  if (!sheet || !content) return;

  const target = rawUrl.startsWith('fia://read?url=') ? decodeURIComponent(rawUrl.split('url=')[1] || '') : rawUrl;
  domEl.textContent = safeDomain(target) || 'Preview';
  content.innerHTML = `<div class="serp-skeleton"><div class="sk-card sk-lg"></div><div class="sk-card"></div><div class="sk-card"></div></div>`;
  sheet.classList.remove('hidden');
  requestAnimationFrame(() => sheet.classList.add('is-open'));

  sheet.dataset.peekUrl = target;
  const data = await fetchReader(target);
  if (sheet.dataset.peekUrl !== target) return;

  if (!data?.ok) {
    content.innerHTML = `<div class="empty-state">${icon('eye', 24)}<p>${escapeHtml(data?.error || 'Could not generate preview.')}</p></div>`;
    return;
  }
  content.innerHTML = `
    <article class="peek-article">
      <div class="rd-meta">${escapeHtml(data.siteName || safeDomain(target))} · ${data.readingMinutes || 1} min read</div>
      <h2>${escapeHtml(data.title)}</h2>
      ${data.image ? `<img class="peek-img" src="${escapeHtml(data.image)}" alt="" onerror="this.remove()"/>` : ''}
      ${(data.paragraphs || []).slice(0, 12).map((p) => p.startsWith('## ') ? `<h3>${escapeHtml(p.slice(3))}</h3>` : `<p>${escapeHtml(p)}</p>`).join('')}
    </article>
  `;
}

function closePeek() {
  const sheet = $('#peek-overlay');
  if (!sheet) return;
  sheet.classList.remove('is-open');
  setTimeout(() => sheet.classList.add('hidden'), 220);
}

const actions = {
  navigate,
  navigateInput,
  openSmartUrl,
  openReader: (u) => navigate(`fia://read?url=${encodeURIComponent(u)}`),
  openPeek,
  openAsk,
  openInSplitTab,
  closeSplit,
  goBack,
  goForward,
  toast,
  applyTheme,
  copyText: async (text, label = 'Copied') => {
    const ok = await copyToClipboard(text);
    toast(ok ? label : 'Copy unavailable');
  },
  updateTabTitle: (title) => {
    const tab = getActiveTab();
    if (tab && title && tab.title !== title) {
      tab.title = title.slice(0, 80);
      renderSidebar();
      renderTopBar();
    }
  },
  setPageContext: (ctx) => { currentPageContext = ctx || {}; }
};

// ==========================================================================
// Floating Liquid Glass Popovers: Workspace Creator & Tab Group Icon Editor
// ==========================================================================
function closeFloatingPopovers() {
  document.querySelectorAll('.folder-editor, .ws-creator').forEach((el) => el.remove());
}

function positionPopover(pop, anchorEl, width = 296) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const popW = Math.min(width, vw - 24);
  pop.style.position = 'fixed';
  pop.style.width = `${popW}px`;
  pop.style.zIndex = '240';

  if (anchorEl && vw >= 600) {
    const r = anchorEl.getBoundingClientRect();
    let left = r.right + 10;
    if (left + popW > vw - 12) {
      left = Math.max(12, r.left - popW - 10);
    }
    if (left + popW > vw - 12) {
      left = Math.max(12, vw - popW - 12);
    }
    let top = r.top;
    const estH = 400;
    if (top + estH > vh - 14) {
      top = Math.max(14, vh - estH - 14);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  } else {
    pop.style.left = '50%';
    pop.style.top = '50%';
    pop.style.transform = 'translate(-50%, -50%)';
  }
}

function renderPickerGroupsHtml(selectedIcon, query = '') {
  const q = query.trim().toLowerCase();
  const blocks = VECTOR_PICKER_GROUPS.map((group) => {
    const groupMatch = q && group.label.toLowerCase().includes(q);
    const icons = group.icons.filter((name) => {
      if (!q || groupMatch) return true;
      return name.toLowerCase().includes(q);
    });
    if (!icons.length) return '';
    return `
      <div class="fe-group">
        <div class="fe-group-title">${escapeHtml(group.label)}</div>
        <div class="fe-grid">
          ${icons.map((name) => `
            <button type="button" class="fe-icon-btn ${selectedIcon === name ? 'is-active' : ''}" data-pick-icon="${escapeHtml(name)}" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">
              ${icon(name, 16)}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  return blocks || `<div class="fe-empty">No matching icons</div>`;
}

function openWorkspaceCreator(anchorEl) {
  const existing = document.querySelector('.ws-creator');
  if (existing) {
    closeFloatingPopovers();
    return;
  }
  closeFloatingPopovers();

  let selectedIcon = ALL_VECTOR_NAMES.includes('compass') ? 'compass' : 'home';
  const pop = document.createElement('div');
  pop.className = 'ws-creator glass-surface';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'New Workspace');
  pop.innerHTML = `
    <div class="fe-head">
      <strong>New Workspace</strong>
      <button type="button" class="icon-chip" data-fe-close aria-label="Close">${icon('x', 14)}</button>
    </div>
    <input type="text" class="fe-name-input" placeholder="Workspace name" value="Focus" maxlength="20" aria-label="Workspace name"/>
    <input type="search" class="fe-search" placeholder="Filter icons" autocomplete="off" aria-label="Filter icons"/>
    <div class="fe-scroll" data-fe-scroll>${renderPickerGroupsHtml(selectedIcon)}</div>
    <div class="fe-foot">
      <button type="button" class="btn-chip" data-fe-close>Cancel</button>
      <button type="button" class="btn-primary" data-ws-create>Create</button>
    </div>
  `;

  document.body.appendChild(pop);
  positionPopover(pop, anchorEl, 304);

  const nameInput = pop.querySelector('.fe-name-input');
  const searchInput = pop.querySelector('.fe-search');
  const scrollEl = pop.querySelector('[data-fe-scroll]');

  const bindIcons = () => {
    scrollEl.querySelectorAll('[data-pick-icon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedIcon = btn.dataset.pickIcon;
        scrollEl.querySelectorAll('[data-pick-icon]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.pickIcon === selectedIcon);
        });
      });
    });
  };
  bindIcons();

  const submit = () => {
    const trimmed = nameInput.value.trim();
    if (!trimmed) { nameInput.focus(); return; }
    const palette = PALETTES[getState().workspaces.length % PALETTES.length].id;
    const wsId = uid('ws');
    const tId = uid('t');
    mutate((s) => {
      s.workspaces.push({
        id: wsId,
        icon: selectedIcon || 'folder',
        name: trimmed.slice(0, 20),
        palette,
        notes: '',
        folders: [],
        tabs: [{ id: tId, title: 'Start', url: 'fia://new', locked: false, done: false, snoozed: false, history: ['fia://new'], historyIdx: 0, createdAt: Date.now() }]
      });
      s.activeWorkspaceId = wsId;
      s.activeTabId = tId;
    }, 'ws');
    closeFloatingPopovers();
    toast(`Created workspace ${trimmed}`);
  };

  searchInput.addEventListener('input', () => {
    scrollEl.innerHTML = renderPickerGroupsHtml(selectedIcon, searchInput.value);
    bindIcons();
  });
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  pop.querySelector('[data-ws-create]')?.addEventListener('click', submit);
  pop.querySelectorAll('[data-fe-close]').forEach((b) => b.addEventListener('click', closeFloatingPopovers));
  requestAnimationFrame(() => { nameInput.focus(); nameInput.select(); });
}

function openFolderEditor(folderId, anchorEl) {
  const ws = getActiveWorkspace();
  const isNew = !folderId;
  const folder = isNew ? null : (ws.folders || []).find((f) => f.id === folderId);
  if (!isNew && !folder) return;

  const existing = document.querySelector(`.folder-editor[data-editing="${folderId || 'new'}"]`);
  if (existing) {
    closeFloatingPopovers();
    return;
  }
  closeFloatingPopovers();

  let currentIcon = isNew ? null : (folder.icon || null);
  const pop = document.createElement('div');
  pop.className = 'folder-editor glass-surface';
  pop.dataset.editing = folderId || 'new';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', isNew ? 'New Tab Group' : 'Edit Tab Group');
  pop.innerHTML = `
    <div class="fe-head">
      <strong>${isNew ? 'New Tab Group' : 'Edit Tab Group'}</strong>
      <button type="button" class="icon-chip" data-fe-close aria-label="Close">${icon('x', 14)}</button>
    </div>
    <input type="text" class="fe-name-input" placeholder="Group name" value="${escapeHtml(isNew ? '' : folder.name)}" maxlength="28" aria-label="Group name"/>
    <button type="button" class="fe-none-btn ${!currentIcon ? 'is-active' : ''}" data-fe-none>
      No icon (text only)
    </button>
    <input type="search" class="fe-search" placeholder="Search icons" autocomplete="off" aria-label="Search icons"/>
    <div class="fe-scroll" data-fe-scroll>${renderPickerGroupsHtml(currentIcon)}</div>
    <div class="fe-foot">
      ${isNew
        ? `<button type="button" class="btn-chip" data-fe-close>Cancel</button>
           <button type="button" class="btn-primary" data-fe-create>Create</button>`
        : `<button type="button" class="btn-chip fe-delete-btn" data-fe-delete>${icon('trash', 13)} Delete</button>
           <button type="button" class="btn-primary" data-fe-close>Done</button>`
      }
    </div>
  `;

  document.body.appendChild(pop);
  positionPopover(pop, anchorEl, 304);

  const nameInput = pop.querySelector('.fe-name-input');
  const noneBtn = pop.querySelector('[data-fe-none]');
  const searchInput = pop.querySelector('.fe-search');
  const scrollEl = pop.querySelector('[data-fe-scroll]');

  const syncActiveHighlight = () => {
    noneBtn.classList.toggle('is-active', !currentIcon);
    scrollEl.querySelectorAll('[data-pick-icon]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.pickIcon === currentIcon);
    });
  };

  const applyFolderIcon = (nextIcon) => {
    currentIcon = nextIcon || null;
    syncActiveHighlight();
    if (!isNew) {
      mutate(() => {
        const target = ws.folders.find((f) => f.id === folderId);
        if (target) target.icon = currentIcon;
      }, 'sidebar');
    }
  };

  const bindIcons = () => {
    scrollEl.querySelectorAll('[data-pick-icon]').forEach((btn) => {
      btn.addEventListener('click', () => applyFolderIcon(btn.dataset.pickIcon));
    });
  };
  bindIcons();

  noneBtn.addEventListener('click', () => applyFolderIcon(null));

  searchInput.addEventListener('input', () => {
    scrollEl.innerHTML = renderPickerGroupsHtml(currentIcon, searchInput.value);
    bindIcons();
  });

  if (isNew) {
    const createGroup = () => {
      const trimmed = nameInput.value.trim();
      if (!trimmed) { nameInput.focus(); return; }
      mutate(() => {
        if (!Array.isArray(ws.folders)) ws.folders = [];
        ws.folders.push({
          id: uid('fld'),
          name: trimmed.slice(0, 28),
          icon: currentIcon,
          collapsed: false,
          tabIds: []
        });
      }, 'sidebar');
      closeFloatingPopovers();
      toast(`Created group ${trimmed}`);
    };
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); createGroup(); }
    });
    pop.querySelector('[data-fe-create]')?.addEventListener('click', createGroup);
  } else {
    const commitRename = debounce(() => {
      const trimmed = nameInput.value.trim();
      if (!trimmed) return;
      mutate(() => {
        const target = ws.folders.find((f) => f.id === folderId);
        if (target && target.name !== trimmed) target.name = trimmed.slice(0, 28);
      }, 'sidebar');
    }, 160);

    nameInput.addEventListener('input', commitRename);
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const trimmed = nameInput.value.trim();
        if (trimmed) {
          mutate(() => {
            const target = ws.folders.find((f) => f.id === folderId);
            if (target) target.name = trimmed.slice(0, 28);
          }, 'sidebar');
        }
        closeFloatingPopovers();
      }
    });
    pop.querySelector('[data-fe-delete]')?.addEventListener('click', () => {
      mutate(() => {
        ws.folders = (ws.folders || []).filter((f) => f.id !== folderId);
      }, 'sidebar');
      closeFloatingPopovers();
      toast('Removed tab group');
    });
  }

  pop.querySelectorAll('[data-fe-close]').forEach((b) => b.addEventListener('click', closeFloatingPopovers));
  requestAnimationFrame(() => { nameInput.focus(); if (!isNew) nameInput.select(); });
}

// ==========================================================================
// UI Rendering: Vector Workspace Rail + Task-List Sidebar
// ==========================================================================
function renderRail() {
  const rail = $('#ws-rail');
  if (!rail) return;
  const state = getState();
  rail.innerHTML = `
    <div class="rail-logo" id="rail-home" title="Fia">
      ${fiaLogoSvg(28)}
    </div>
    <div class="rail-workspaces">
      ${state.workspaces.map((w) => `
        <button class="rail-emoji ${w.id === state.activeWorkspaceId ? 'is-active' : ''}" data-ws="${w.id}" title="${escapeHtml(w.name)}" aria-label="${escapeHtml(w.name)}">
          ${icon(w.icon || 'home', 18)}
        </button>
      `).join('')}
      <button class="rail-add" id="rail-add-ws" title="New Workspace" aria-label="New Workspace">
        ${icon('plus', 16)}
      </button>
    </div>
    <div class="rail-bottom">
      <button class="rail-icon" id="rail-theme-btn" title="Appearance">
        ${state.settings.theme === 'dark' ? icon('sun', 16) : icon('moon', 16)}
      </button>
      <button class="rail-icon" id="rail-settings-btn" title="Settings (⌘,)">
        ${icon('settings', 16)}
      </button>
    </div>
  `;

  rail.querySelector('#rail-home')?.addEventListener('click', () => navigate('fia://new'));
  rail.querySelectorAll('[data-ws]').forEach((b) => {
    b.addEventListener('click', () => switchWorkspace(b.dataset.ws));
  });
  rail.querySelector('#rail-add-ws')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openWorkspaceCreator(e.currentTarget);
  });
  rail.querySelector('#rail-theme-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleThemeDial();
  });
  rail.querySelector('#rail-settings-btn')?.addEventListener('click', () => navigate('fia://settings'));
}

function renderTabRow(t, activeTabId) {
  const isActive = t.id === activeTabId;
  return `
    <div class="tab-row ${isActive ? 'is-active' : ''} ${t.done ? 'is-done' : ''} ${t.locked ? 'is-locked' : ''}" data-tab-id="${t.id}">
      <button class="tab-check" data-check="${t.id}" title="${t.done ? 'Mark active' : 'Mark Done'}">
        ${t.done ? icon('check', 11) : ''}
      </button>
      <button class="tab-main" data-select="${t.id}">
        <span class="tab-ic">${iconForTab(t.url)}</span>
        <span class="tab-title">${escapeHtml(t.title)}</span>
      </button>
      <div class="tab-actions">
        <button class="tab-act ${t.locked ? 'is-on' : ''}" data-lock="${t.id}" title="${t.locked ? 'Unlock tab' : 'Lock / Pin tab'}">
          ${icon(t.locked ? 'lock' : 'unlock', 12)}
        </button>
        ${!t.locked && !t.done ? `
          <button class="tab-act" data-snooze="${t.id}" title="${t.snoozed ? 'Wake tab' : 'Snooze tab'}">
            ${icon('snooze', 12)}
          </button>
        ` : ''}
        ${!t.locked ? `
          <button class="tab-act tab-close" data-close="${t.id}" title="Close tab">
            ${icon('x', 12)}
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

function renderSidebar() {
  const panel = $('#sidebar-panel');
  if (!panel) return;
  const state = getState();
  const ws = getActiveWorkspace();
  const activeTabId = state.activeTabId;

  // Group tabs: folders (non-done, non-snoozed), loose active tabs, snoozed, done
  const folderedIds = new Set();
  const folders = ws.folders || [];
  const folderBlocks = folders.map((f) => {
    const items = (f.tabIds || [])
      .map((id) => ws.tabs.find((t) => t.id === id))
      .filter((t) => t && !t.done && !t.snoozed);
    items.forEach((t) => folderedIds.add(t.id));
    return `
      <div class="sb-folder ${f.collapsed ? 'is-collapsed' : ''}">
        <div class="sb-folder-head" data-folder-toggle="${f.id}" role="button" tabindex="0">
          ${icon(f.collapsed ? 'chevronRight' : 'chevronDown', 12)}
          ${f.icon ? `<span class="sb-folder-icon">${icon(f.icon, 13)}</span>` : ''}
          <span class="sb-folder-name">${escapeHtml(f.name)}</span>
          <span class="sb-count">${items.length}</span>
          <button type="button" class="sb-folder-edit" data-folder-edit="${f.id}" title="Rename or change icon" aria-label="Edit ${escapeHtml(f.name)}">
            ${icon('edit', 12)}
          </button>
        </div>
        <div class="sb-folder-items">${f.collapsed ? '' : items.map((t) => renderTabRow(t, activeTabId)).join('')}</div>
      </div>
    `;
  }).join('');

  const looseTabs = ws.tabs.filter((t) => !t.done && !t.snoozed && !folderedIds.has(t.id));
  const lockedTabs = looseTabs.filter((t) => t.locked);
  const openTabs = looseTabs.filter((t) => !t.locked);
  const snoozedTabs = ws.tabs.filter((t) => t.snoozed && !t.done);
  const doneTabs = ws.tabs.filter((t) => t.done);

  panel.innerHTML = `
    <div class="sb-head">
      <div class="sb-ws-title">
        <span class="sb-ws-name">${escapeHtml(ws.name)}</span>
      </div>
      <div class="sb-head-btns">
        <button class="icon-chip" id="sb-new-tab" title="New Tab (⌘T)">${icon('plus', 15)}</button>
        <button class="icon-chip" id="sb-collapse" title="Toggle Sidebar (⌘\\)">${icon('sidebar', 15)}</button>
      </div>
    </div>

    <div class="sb-search-trigger-wrap">
      <button class="sb-cmd-trigger" id="sb-cmd-btn">
        ${icon('search', 14)}
        <span>Search</span>
        <kbd>⌘K</kbd>
      </button>
    </div>

    <div class="sb-favs">
      ${state.favorites.slice(0, 6).map((fav) => {
        const target = fav.url.startsWith('fia://web?url=') ? decodeURIComponent(fav.url.split('url=')[1] || '') : fav.url;
        const fv = faviconFor(target);
        return `
          <button class="sb-fav-tile" data-fav="${escapeHtml(fav.url)}" title="${escapeHtml(fav.title)}">
            ${fv && !fav.url.startsWith('fia://search')
              ? `<img src="${escapeHtml(fv)}" alt="" loading="lazy" onerror="this.remove();this.parentElement.textContent='${escapeHtml((fav.title || 'F')[0])}'"/>`
              : `<span class="sb-fav-letter" style="color:${escapeHtml(fav.color || 'var(--accent)')}">${escapeHtml((fav.title || 'F')[0])}</span>`
            }
          </button>
        `;
      }).join('')}
    </div>

    <div class="sb-scroll">
      <div class="sb-section-label">
        <span>Groups</span>
        <button class="icon-chip sb-add-group-btn" id="sb-new-folder" title="New Tab Group" aria-label="New Tab Group">${icon('plus', 13)}</button>
      </div>
      ${folderBlocks}

      ${lockedTabs.length ? `
        <div class="sb-section-label"><span>Locked</span></div>
        ${lockedTabs.map((t) => renderTabRow(t, activeTabId)).join('')}
      ` : ''}

      <div class="sb-section-label">
        <span>Today</span>
        ${openTabs.length ? `<button class="sb-clear-btn" id="sb-clear-btn" title="Move unlocked tabs to Done">Clear</button>` : ''}
      </div>
      <div class="sb-list">
        ${openTabs.length ? openTabs.map((t) => renderTabRow(t, activeTabId)).join('') : `<div class="sb-empty-line">All caught up</div>`}
      </div>

      ${snoozedTabs.length ? `
        <div class="sb-archive-group">
          <button class="sb-archive-head" id="sb-snoozed-toggle">
            ${icon(state.ui.snoozedCollapsed ? 'chevronRight' : 'chevronDown', 12)}
            ${icon('snooze', 12)}
            <span>Snoozed</span>
            <span class="sb-count">${snoozedTabs.length}</span>
          </button>
          ${state.ui.snoozedCollapsed ? '' : snoozedTabs.map((t) => renderTabRow(t, activeTabId)).join('')}
        </div>
      ` : ''}

      ${doneTabs.length ? `
        <div class="sb-archive-group">
          <button class="sb-archive-head" id="sb-done-toggle">
            ${icon(state.ui.doneCollapsed ? 'chevronRight' : 'chevronDown', 12)}
            ${icon('archive', 12)}
            <span>Done</span>
            <span class="sb-count">${doneTabs.length}</span>
          </button>
          ${state.ui.doneCollapsed ? '' : doneTabs.map((t) => renderTabRow(t, activeTabId)).join('')}
        </div>
      ` : ''}
    </div>

    <div class="sb-foot">
      <button class="sb-foot-btn" id="sb-split-btn" title="Split View (⌘⇧S)">${icon('split', 14)} <span>Split</span></button>
      <button class="sb-foot-btn" id="sb-ask-btn" title="Ask Airis">${icon('sparkle', 14)} <span>Airis</span></button>
      <button class="sb-foot-btn" id="sb-dial-btn" title="Appearance">${icon('palette', 14)}</button>
    </div>
  `;

  // Bind sidebar events
  panel.querySelector('#sb-new-tab')?.addEventListener('click', () => createNewTab());
  panel.querySelector('#sb-collapse')?.addEventListener('click', toggleSidebar);
  panel.querySelector('#sb-cmd-btn')?.addEventListener('click', openCommandBar);
  panel.querySelector('#sb-clear-btn')?.addEventListener('click', clearUnlockedTabs);
  panel.querySelector('#sb-split-btn')?.addEventListener('click', toggleSplit);
  panel.querySelector('#sb-ask-btn')?.addEventListener('click', () => openAsk());
  panel.querySelector('#sb-new-folder')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openFolderEditor(null, e.currentTarget);
  });
  panel.querySelector('#sb-dial-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleThemeDial();
  });

  panel.querySelector('#sb-snoozed-toggle')?.addEventListener('click', () => {
    mutate((s) => { s.ui.snoozedCollapsed = !s.ui.snoozedCollapsed; }, 'sidebar');
  });
  panel.querySelector('#sb-done-toggle')?.addEventListener('click', () => {
    mutate((s) => { s.ui.doneCollapsed = !s.ui.doneCollapsed; }, 'sidebar');
  });
  panel.querySelectorAll('[data-folder-edit]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openFolderEditor(b.dataset.folderEdit, b);
    });
  });
  panel.querySelectorAll('[data-folder-toggle]').forEach((b) => {
    b.addEventListener('click', () => {
      mutate(() => {
        const f = ws.folders.find((x) => x.id === b.dataset.folderToggle);
        if (f) f.collapsed = !f.collapsed;
      }, 'sidebar');
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        b.click();
      }
    });
  });

  panel.querySelectorAll('[data-fav]').forEach((b) => {
    b.addEventListener('click', () => {
      openSmartUrl(b.dataset.fav);
      closeMobileDrawer();
    });
  });

  panel.querySelectorAll('[data-select]').forEach((b) => {
    b.addEventListener('click', () => {
      mutate((s) => {
        s.activeTabId = b.dataset.select;
        const t = ws.tabs.find((x) => x.id === s.activeTabId);
        if (t?.snoozed) t.snoozed = false;
      }, 'nav');
      closeMobileDrawer();
    });
  });
  panel.querySelectorAll('[data-check]').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); toggleTabDone(b.dataset.check); });
  });
  panel.querySelectorAll('[data-lock]').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); toggleTabLock(b.dataset.lock); });
  });
  panel.querySelectorAll('[data-snooze]').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); toggleTabSnooze(b.dataset.snooze); });
  });
  panel.querySelectorAll('[data-close]').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); closeTab(b.dataset.close); });
  });
}

function toggleSidebar() {
  mutate((s) => { s.settings.sidebarCollapsed = !s.settings.sidebarCollapsed; }, 'sidebar');
  applyTheme();
}

function toggleSplit() {
  mutate((s) => { s.ui.splitOpen = !s.ui.splitOpen; }, 'split');
}

// ==========================================================================
// Top Glass Navigation Bar & Mobile Bottom Capsule Bar
// ==========================================================================
function renderTopBar() {
  const bar = $('#topbar');
  if (!bar) return;
  const state = getState();
  const tab = getActiveTab();
  const url = tab?.url || 'fia://new';
  const parsed = parseFiaUrl(url);
  const displayVal = parsed.route === 'new'
    ? ''
    : parsed.route === 'search'
      ? parsed.q
      : parsed.route === 'read' || parsed.route === 'web'
        ? parsed.target
        : url;

  const canBack = (tab?.historyIdx ?? 0) > 0;
  const canFwd = tab?.history && tab.historyIdx < tab.history.length - 1;
  const showExpandBtn = state.settings.sidebarCollapsed;

  bar.innerHTML = `
    <div class="tb-left">
      ${showExpandBtn ? `<button class="icon-chip" id="tb-expand-sb" title="Show Sidebar (⌘\\)">${icon('sidebar', 15)}</button>` : ''}
      <button class="icon-chip" id="tb-back" ${canBack ? '' : 'disabled'} title="Back">${icon('back', 16)}</button>
      <button class="icon-chip" id="tb-fwd" ${canFwd ? '' : 'disabled'} title="Forward">${icon('forward', 16)}</button>
      <button class="icon-chip" id="tb-reload" title="Reload">${icon('reload', 15)}</button>
    </div>

    <div class="tb-center">
      <form class="addr-pill glass-surface" id="addr-form" autocomplete="off">
        <span class="addr-ic">${parsed.route === 'read' ? icon('book', 14) : parsed.route === 'settings' ? icon('settings', 14) : icon('search', 14)}</span>
        <input id="addr-input" type="text" value="${escapeHtml(displayVal)}" placeholder="Search or enter website name" spellcheck="false"/>
        ${url !== 'fia://new' ? `<button type="button" class="addr-copy" id="addr-copy" title="Copy Clean URL (⌘E)">${icon('link', 13)}</button>` : ''}
      </form>
      <div class="suggest-dropdown glass-surface hidden" id="addr-suggest"></div>
    </div>

    <div class="tb-right">
      <button class="icon-chip ${tab?.done ? 'is-accent' : ''}" id="tb-done" title="Mark Done (⌘D)">${icon('check', 15)}</button>
      <button class="icon-chip ${state.ui.splitOpen ? 'is-accent' : ''}" id="tb-split" title="Split View (⌘⇧S)">${icon('split', 15)}</button>
      <button class="icon-chip" id="tb-ask" title="Ask Airis">${icon('sparkle', 15)}</button>
      <button class="icon-chip" id="tb-theme" title="Theme & Glass Dial">${state.settings.theme === 'dark' ? icon('sun', 15) : icon('moon', 15)}</button>
    </div>
  `;

  bar.querySelector('#tb-expand-sb')?.addEventListener('click', toggleSidebar);
  bar.querySelector('#tb-back')?.addEventListener('click', goBack);
  bar.querySelector('#tb-fwd')?.addEventListener('click', goForward);
  bar.querySelector('#tb-reload')?.addEventListener('click', () => { lastRenderedMainKey = ''; renderMain(); });
  bar.querySelector('#tb-done')?.addEventListener('click', () => tab && toggleTabDone(tab.id));
  bar.querySelector('#tb-split')?.addEventListener('click', toggleSplit);
  bar.querySelector('#tb-ask')?.addEventListener('click', () => openAsk());
  bar.querySelector('#tb-theme')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleThemeDial();
  });
  bar.querySelector('#addr-copy')?.addEventListener('click', () => {
    const raw = (parsed.route === 'read' || parsed.route === 'web') ? parsed.target : url;
    actions.copyText(state.settings.cleanUrlCopy ? cleanUrl(raw) : raw, 'Clean URL copied');
  });

  // Address bar autocomplete
  const form = bar.querySelector('#addr-form');
  const input = bar.querySelector('#addr-input');
  const dd = bar.querySelector('#addr-suggest');
  let sug = [];
  const loadSug = debounce(async (val) => {
    const res = await fetchSuggestions(val);
    if (!res || document.activeElement !== input) return;
    sug = res;
    if (!sug.length) { dd.classList.add('hidden'); return; }
    dd.innerHTML = sug.map((s, i) => `
      <div class="suggest-item" data-idx="${i}">
        <span class="suggest-ic">${icon('search', 13)}</span>
        <span class="suggest-text">${escapeHtml(s)}</span>
      </div>
    `).join('');
    dd.classList.remove('hidden');
    dd.querySelectorAll('.suggest-item').forEach((el) => {
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const picked = sug[Number(el.dataset.idx)];
        if (picked) { dd.classList.add('hidden'); navigateInput(picked); }
      });
    });
  }, 130);

  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => {
    const v = input.value.trim();
    if (!v) { dd.classList.add('hidden'); return; }
    loadSug(v);
  });
  input.addEventListener('blur', () => setTimeout(() => dd.classList.add('hidden'), 140));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    dd.classList.add('hidden');
    input.blur();
    navigateInput(v);
  });
}

function renderMobileBar() {
  const mBar = $('#mobile-capsule');
  if (!mBar) return;
  const ws = getActiveWorkspace();
  const tab = getActiveTab();
  const activeCount = ws.tabs.filter((t) => !t.done && !t.snoozed).length;
  const parsed = parseFiaUrl(tab?.url || 'fia://new');
  const label = parsed.route === 'new' ? 'Search' : (tab?.title || 'Search');

  mBar.innerHTML = `
    <button class="mc-btn glass-surface" id="mc-drawer" aria-label="Workspaces & Tabs">
      <span class="mc-icon">${icon(ws.icon || 'home', 15)}</span>
      <span class="mc-count">${activeCount}</span>
    </button>
    <button class="mc-pill glass-surface" id="mc-cmd">
      ${icon('search', 14)}
      <span>${escapeHtml(label.slice(0, 26))}</span>
    </button>
    <button class="mc-spark glass-surface" id="mc-ask" aria-label="Ask Airis">
      ${icon('sparkle', 16)}
    </button>
  `;

  mBar.querySelector('#mc-drawer')?.addEventListener('click', openMobileDrawer);
  mBar.querySelector('#mc-cmd')?.addEventListener('click', openCommandBar);
  mBar.querySelector('#mc-ask')?.addEventListener('click', () => openAsk());
}

// ==========================================================================
// Main Canvas Router & Split View Resizer
// ==========================================================================
function renderMain() {
  const mainEl = $('#main-pane');
  const splitEl = $('#split-pane-wrap');
  const resizer = $('#split-resizer');
  const workArea = $('#workspace-area');
  if (!mainEl) return;

  const state = getState();
  const ws = getActiveWorkspace();
  const tab = getActiveTab();
  const url = tab?.url || 'fia://new';
  const renderKey = `${ws.id}|${tab?.id}|${url}|${state.settings.theme}|${state.settings.showNewTabClock}`;

  if (renderKey !== lastRenderedMainKey) {
    lastRenderedMainKey = renderKey;
    unmountNewTab();

    const parsed = parseFiaUrl(url);
    currentPageContext = { title: tab?.title || '', url, siteName: safeDomain(parsed.target || url), summary: '' };

    if (parsed.route === 'new') {
      renderNewTab(mainEl, { state, ws, actions });
    } else if (parsed.route === 'search') {
      renderSearchView(mainEl, {
        query: parsed.q,
        tab: parsed.tab || 'all',
        engine: parsed.engine || state.settings.searchEngine || 'fia',
        actions
      });
    } else if (parsed.route === 'read') {
      renderReaderView(mainEl, { url: parsed.target, state, actions });
    } else if (parsed.route === 'settings') {
      renderSettingsView(mainEl, { section: parsed.section, state, actions });
    } else if (parsed.route === 'web') {
      const dom = safeDomain(parsed.target);
      mainEl.innerHTML = `
        <div class="web-frame-shell">
          <div class="web-frame-bar glass-surface">
            <span>${icon('globe', 13)} ${escapeHtml(dom || parsed.target)}</span>
            <div class="web-frame-acts">
              <button class="btn-chip" id="wf-reader">${icon('book', 13)} Reader</button>
              <a class="icon-chip" href="${escapeHtml(parsed.target)}" target="_blank" rel="noopener noreferrer" title="Open externally">${icon('external', 14)}</a>
            </div>
          </div>
          <div class="web-frame-body" id="wf-body" style="flex:1;position:relative;display:flex;flex-direction:column;min-height:0;">
            <div class="empty-state glass-surface" style="margin:auto;">${icon('globe', 24)}<p>Checking live embed support for ${escapeHtml(dom || 'site')}…</p></div>
          </div>
        </div>
      `;
      mainEl.querySelector('#wf-reader')?.addEventListener('click', () => actions.openReader(parsed.target));
      const bodyEl = mainEl.querySelector('#wf-body');
      checkCanEmbed(parsed.target).then((res) => {
        if (!bodyEl || !bodyEl.isConnected) return;
        if (res?.embeddable) {
          bodyEl.innerHTML = `<iframe class="web-iframe" src="${escapeHtml(parsed.target)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe>`;
        } else {
          bodyEl.innerHTML = `
            <div class="empty-state glass-surface" style="margin:auto;max-width:460px;">
              ${icon('shield', 28)}
              <h3 style="margin:6px 0 4px;font-size:15px;">${escapeHtml(dom || 'This site')} blocks web iframes</h3>
              <p style="font-size:13px;line-height:1.5;color:var(--ink-muted);">
                ${escapeHtml(res?.reason || 'The site sends X-Frame-Options/CSP headers that prevent web browsers from framing it inside localhost.')}
                A native iOS/iPadOS <code>WKWebView</code> app has no such limit.
              </p>
              <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;justify-content:center;">
                <button class="btn-primary" id="wf-open-reader">${icon('book', 14)} Open in Fia Reader</button>
                <a class="btn-chip" href="${escapeHtml(parsed.target)}" target="_blank" rel="noopener noreferrer">${icon('external', 13)} Open externally</a>
              </div>
            </div>
          `;
          bodyEl.querySelector('#wf-open-reader')?.addEventListener('click', () => actions.openReader(parsed.target));
        }
      });
    }
  }

  // Split View layout
  const splitOpen = !!state.ui.splitOpen;
  workArea.classList.toggle('has-split', splitOpen);
  splitEl.classList.toggle('hidden', !splitOpen);
  resizer.classList.toggle('hidden', !splitOpen);

  if (splitOpen) {
    const ratio = Math.min(0.78, Math.max(0.32, state.ui.splitRatio || 0.62));
    mainEl.style.flex = `0 0 calc(${ratio * 100}% - 5px)`;
    splitEl.style.flex = '1 1 auto';
  } else {
    mainEl.style.flex = '1 1 auto';
  }
}

function renderSplitOnly() {
  const splitEl = $('#split-pane-wrap');
  const state = getState();
  if (!splitEl || !state.ui.splitOpen) return;
  renderSplitPane(splitEl, { state, ws: getActiveWorkspace(), pageContext: currentPageContext, actions });
}

function initSplitResizer() {
  const resizer = $('#split-resizer');
  const area = $('#workspace-area');
  if (!resizer || !area) return;

  let dragging = false;
  resizer.addEventListener('pointerdown', (e) => {
    dragging = true;
    resizer.setPointerCapture(e.pointerId);
    resizer.classList.add('is-dragging');
    document.body.classList.add('is-resizing');
  });
  resizer.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const rect = area.getBoundingClientRect();
    const ratio = Math.min(0.78, Math.max(0.32, (e.clientX - rect.left) / rect.width));
    $('#main-pane').style.flex = `0 0 calc(${ratio * 100}% - 5px)`;
    getState().ui.splitRatio = ratio;
  });
  const stop = () => {
    if (!dragging) return;
    dragging = false;
    resizer.classList.remove('is-dragging');
    document.body.classList.remove('is-resizing');
    mutate(() => {}, 'split-resize');
  };
  resizer.addEventListener('pointerup', stop);
  resizer.addEventListener('pointercancel', stop);
  resizer.addEventListener('dblclick', () => {
    mutate((s) => { s.ui.splitRatio = 0.5; }, 'split');
  });
}

// ==========================================================================
// Theme Dial Popover (Quick Light / Dark + Accent + Glass)
// ==========================================================================
function toggleThemeDial() {
  const dial = $('#theme-dial');
  if (!dial) return;
  const open = dial.classList.contains('hidden');
  if (!open) { dial.classList.add('hidden'); return; }
  renderThemeDial();
  dial.classList.remove('hidden');
}

function renderThemeDial() {
  const dial = $('#theme-dial');
  const s = getState().settings;
  dial.innerHTML = `
    <div class="dial-head">
      <strong>Appearance</strong>
      <button class="icon-chip" id="dial-close">${icon('x', 14)}</button>
    </div>
    <div class="seg-group dial-mode">
      <button class="seg-btn ${s.theme === 'light' ? 'is-active' : ''}" data-dt="light">${icon('sun', 13)} Light</button>
      <button class="seg-btn ${s.theme === 'dark' ? 'is-active' : ''}" data-dt="dark">${icon('moon', 13)} Dark</button>
    </div>
    <div class="dial-label">Accent</div>
    <div class="dial-swatches">
      ${PALETTES.map((p) => `
        <button class="dial-sw ${s.palette === p.id ? 'is-active' : ''}" data-dp="${p.id}" style="background:${p.swatch}" title="${p.label}"></button>
      `).join('')}
    </div>
    <div class="dial-label">Glass Surface</div>
    <div class="seg-group">
      ${['crystal', 'frosted', 'pearl', 'tinted'].map((g) => `
        <button class="seg-btn ${s.glassMode === g ? 'is-active' : ''}" data-dg="${g}">${g[0].toUpperCase() + g.slice(1)}</button>
      `).join('')}
    </div>
    <button class="dial-foot-btn" id="dial-full-settings">${icon('settings', 14)} All Glass & Theme Settings</button>
  `;
  dial.querySelector('#dial-close')?.addEventListener('click', () => dial.classList.add('hidden'));
  dial.querySelectorAll('[data-dt]').forEach((b) => b.addEventListener('click', () => {
    mutate((st) => { st.settings.theme = b.dataset.dt; }, 'theme');
    renderThemeDial();
  }));
  dial.querySelectorAll('[data-dp]').forEach((b) => b.addEventListener('click', () => {
    mutate((st) => { st.settings.palette = b.dataset.dp; st.settings.magicTheme = false; }, 'theme');
    renderThemeDial();
  }));
  dial.querySelectorAll('[data-dg]').forEach((b) => b.addEventListener('click', () => {
    mutate((st) => { st.settings.glassMode = b.dataset.dg; }, 'theme');
    renderThemeDial();
  }));
  dial.querySelector('#dial-full-settings')?.addEventListener('click', () => {
    dial.classList.add('hidden');
    navigate('fia://settings?section=glass');
  });
}

// ==========================================================================
// Command Bar Spotlight (⌘K) with live Google Autocomplete + Tabs + Actions
// ==========================================================================
let cmdItems = [];
let cmdActiveIdx = 0;

function openCommandBar() {
  const ov = $('#cmd-overlay');
  const inp = $('#cmd-input');
  if (!ov || !inp) return;
  ov.classList.remove('hidden');
  inp.value = '';
  renderCommandResults('');
  requestAnimationFrame(() => {
    ov.classList.add('is-open');
    inp.focus();
  });
}

function closeCommandBar() {
  const ov = $('#cmd-overlay');
  if (!ov) return;
  ov.classList.remove('is-open');
  setTimeout(() => ov.classList.add('hidden'), 180);
}

function buildQuickActions(q) {
  const state = getState();
  const base = [
    { kind: 'action', ic: 'plus', title: 'New Tab', meta: '⌘T', run: () => createNewTab() },
    { kind: 'action', ic: 'split', title: 'Toggle Split View', meta: '⌘⇧S', run: toggleSplit },
    { kind: 'action', ic: 'sparkle', title: 'Ask Airis Assistant', meta: 'Split', run: () => openAsk() },
    { kind: 'action', ic: state.settings.theme === 'dark' ? 'sun' : 'moon', title: state.settings.theme === 'dark' ? 'Switch to Light' : 'Switch to Dark', meta: '⌘⇧D', run: () => mutate((s) => { s.settings.theme = s.settings.theme === 'dark' ? 'light' : 'dark'; }, 'theme') },
    { kind: 'action', ic: 'check', title: 'Mark Current Tab Done', meta: '⌘D', run: () => { const t = getActiveTab(); if (t) toggleTabDone(t.id); } },
    { kind: 'action', ic: 'sidebar', title: 'Toggle Sidebar', meta: '⌘\\', run: toggleSidebar },
    { kind: 'action', ic: 'settings', title: 'Open Settings', meta: '⌘,', run: () => navigate('fia://settings') }
  ];
  state.workspaces.forEach((w) => {
    base.push({ kind: 'action', ic: w.icon || 'folder', title: `Switch to ${w.name}`, meta: 'Workspace', run: () => switchWorkspace(w.id) });
  });
  if (!q) return base.slice(0, 8);
  return base.filter((a) => a.title.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
}

function renderCommandResults(query, suggestions = []) {
  const listEl = $('#cmd-results');
  if (!listEl) return;
  const state = getState();
  const q = query.trim();
  const rows = [];

  if (q) {
    const calc = tryQuickCalc(q);
    if (calc) {
      rows.push({ kind: 'calc', ic: 'sparkle', title: `${q} = ${calc}`, meta: 'Copy result', run: () => actions.copyText(calc, `Copied ${calc}`) });
    }
    const norm = normalizeInput(q);
    rows.push({
      kind: 'primary',
      ic: norm.kind === 'url' ? 'globe' : 'search',
      title: norm.kind === 'url' ? `Open ${norm.url}` : `Search "${q}" in Fia Live`,
      meta: norm.kind === 'url' ? 'Reader' : 'Enter',
      run: () => navigateInput(q)
    });
  }

  suggestions.slice(0, 5).forEach((s) => {
    if (s.toLowerCase() === q.toLowerCase()) return;
    rows.push({ kind: 'suggest', ic: 'search', title: s, meta: 'Suggest', run: () => navigateInput(s) });
  });

  // Matching tabs across all workspaces
  if (q) {
    const ql = q.toLowerCase();
    for (const w of state.workspaces) {
      for (const t of w.tabs) {
        if (t.title.toLowerCase().includes(ql) || t.url.toLowerCase().includes(ql)) {
          rows.push({
            kind: 'tab',
            ic: 'layers',
            title: `${t.title}`,
            meta: `${w.name}`,
            run: () => mutate((s) => { s.activeWorkspaceId = w.id; s.activeTabId = t.id; t.snoozed = false; }, 'nav')
          });
          if (rows.length > 12) break;
        }
      }
    }
  }

  buildQuickActions(q).forEach((a) => rows.push(a));

  cmdItems = rows;
  cmdActiveIdx = 0;

  listEl.innerHTML = rows.map((r, i) => `
    <button class="cmd-item ${i === cmdActiveIdx ? 'is-active' : ''}" data-ci="${i}">
      <span class="cmd-ic">${icon(r.ic, 15)}</span>
      <span class="cmd-title">${escapeHtml(r.title)}</span>
      <span class="cmd-meta">${escapeHtml(r.meta)}</span>
    </button>
  `).join('');

  listEl.querySelectorAll('.cmd-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.ci);
      const it = cmdItems[idx];
      closeCommandBar();
      it?.run?.();
    });
  });
}

function initCommandBar() {
  const ov = $('#cmd-overlay');
  const inp = $('#cmd-input');
  if (!ov || !inp) return;

  ov.addEventListener('click', (e) => { if (e.target === ov) closeCommandBar(); });
  const loadSug = debounce(async (v) => {
    const res = await fetchSuggestions(v);
    if (res && !ov.classList.contains('hidden') && inp.value.trim() === v) {
      renderCommandResults(v, res);
    }
  }, 120);

  inp.addEventListener('input', () => {
    const v = inp.value.trim();
    renderCommandResults(v, []);
    if (v) loadSug(v);
  });

  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && cmdItems.length) {
      e.preventDefault();
      cmdActiveIdx = (cmdActiveIdx + 1) % cmdItems.length;
      updateCmdActive();
    } else if (e.key === 'ArrowUp' && cmdItems.length) {
      e.preventDefault();
      cmdActiveIdx = (cmdActiveIdx - 1 + cmdItems.length) % cmdItems.length;
      updateCmdActive();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const it = cmdItems[cmdActiveIdx];
      closeCommandBar();
      if (it) it.run();
      else if (inp.value.trim()) navigateInput(inp.value.trim());
    } else if (e.key === 'Escape') {
      closeCommandBar();
    }
  });
}

function updateCmdActive() {
  document.querySelectorAll('#cmd-results .cmd-item').forEach((el, i) => {
    el.classList.toggle('is-active', i === cmdActiveIdx);
    if (i === cmdActiveIdx) el.scrollIntoView({ block: 'nearest' });
  });
}

// ==========================================================================
// Mobile Drawer & Swipe Gestures
// ==========================================================================
function openMobileDrawer() {
  $('#app-shell')?.classList.add('is-mobile-drawer-open');
  $('#mobile-backdrop')?.classList.remove('hidden');
}

function closeMobileDrawer() {
  $('#app-shell')?.classList.remove('is-mobile-drawer-open');
  $('#mobile-backdrop')?.classList.add('hidden');
}

function initMobileGestures() {
  $('#mobile-backdrop')?.addEventListener('click', closeMobileDrawer);
  let startX = 0, startY = 0;
  document.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (window.innerWidth >= 768) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = Math.abs(e.changedTouches[0].clientY - startY);
    if (dy > 60) return;
    if (startX < 32 && dx > 72) openMobileDrawer();
    if (dx < -72 && $('#app-shell')?.classList.contains('is-mobile-drawer-open')) closeMobileDrawer();
  }, { passive: true });
}

// ==========================================================================
// Global Keyboard Shortcuts & Peek Sheet Wiring
// ==========================================================================
function initGlobalEvents() {
  document.addEventListener('click', (e) => {
    const dial = $('#theme-dial');
    if (dial && !dial.classList.contains('hidden') && !dial.contains(e.target) && !e.target.closest('#rail-theme-btn, #sb-dial-btn, #tb-theme')) {
      dial.classList.add('hidden');
    }
    const openPop = document.querySelector('.folder-editor, .ws-creator');
    if (openPop && !openPop.contains(e.target) && !e.target.closest('[data-folder-edit], #sb-new-folder, #rail-add-ws')) {
      closeFloatingPopovers();
    }
  });

  $('#peek-overlay')?.addEventListener('click', (e) => { if (e.target.id === 'peek-overlay') closePeek(); });
  $('#peek-close')?.addEventListener('click', closePeek);
  $('#peek-expand')?.addEventListener('click', () => {
    const u = $('#peek-overlay')?.dataset.peekUrl;
    closePeek();
    if (u) actions.openReader(u);
  });
  $('#peek-split')?.addEventListener('click', () => {
    const u = $('#peek-overlay')?.dataset.peekUrl;
    closePeek();
    if (u) openInSplitTab(u);
  });
  $('#peek-copy')?.addEventListener('click', () => {
    const u = $('#peek-overlay')?.dataset.peekUrl;
    if (u) actions.copyText(getState().settings.cleanUrlCopy ? cleanUrl(u) : u, 'Clean URL copied');
  });

  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();

    if (k === 'escape') {
      if (document.querySelector('.folder-editor, .ws-creator')) return closeFloatingPopovers();
      if (!$('#cmd-overlay')?.classList.contains('hidden')) return closeCommandBar();
      if (!$('#peek-overlay')?.classList.contains('hidden')) return closePeek();
      $('#theme-dial')?.classList.add('hidden');
      closeMobileDrawer();
      return;
    }
    if (mod && k === 'k') { e.preventDefault(); openCommandBar(); }
    else if (mod && !e.shiftKey && k === 'l') { e.preventDefault(); $('#addr-input')?.focus(); $('#addr-input')?.select(); }
    else if (mod && k === '\\') { e.preventDefault(); toggleSidebar(); }
    else if (mod && k === ',') { e.preventDefault(); navigate('fia://settings'); }
    else if (mod && e.shiftKey && k === 's') { e.preventDefault(); toggleSplit(); }
    else if (mod && e.shiftKey && k === 'd') {
      e.preventDefault();
      mutate((s) => { s.settings.theme = s.settings.theme === 'dark' ? 'light' : 'dark'; }, 'theme');
      toast(getState().settings.theme === 'dark' ? 'Dark mode' : 'Light mode');
    } else if (mod && !e.shiftKey && k === 'd') {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      const t = getActiveTab();
      if (t) toggleTabDone(t.id);
    } else if (mod && !e.shiftKey && k === 'e') {
      e.preventDefault();
      const t = getActiveTab();
      if (t) actions.copyText(getState().settings.cleanUrlCopy ? cleanUrl(t.url) : t.url, 'Clean URL copied');
    } else if ((e.metaKey && k === 't') || (e.ctrlKey && e.altKey && k === 't')) {
      e.preventDefault();
      createNewTab();
    }
  });
}

// ==========================================================================
// Bootstrap
// ==========================================================================
function renderAll(reason = 'init') {
  if (reason === 'notes-silent') return;
  if (reason === 'start-page') {
    applyTheme();
    return;
  }
  applyTheme();
  renderRail();
  renderSidebar();
  renderTopBar();
  renderMobileBar();
  renderMain();
  if (reason === 'split' || reason === 'init' || reason === 'ws' || reason === 'reset' || reason === 'import') {
    renderSplitOnly();
  }
}

subscribe((_st, reason) => renderAll(reason));

document.addEventListener('DOMContentLoaded', () => {
  initCommandBar();
  initSplitResizer();
  initMobileGestures();
  initGlobalEvents();
  renderAll('init');
});
