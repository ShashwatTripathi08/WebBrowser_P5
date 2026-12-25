// ==========================================================================
// Fia — Persistent State Store (localStorage key: fia-browser-state-v3)
// Vector-icon Workspaces, Task-List Tabs (Done / Lock / Snooze / Folder)
// ==========================================================================

import { uid } from './utils.js';

export const STORAGE_KEY = 'fia-browser-state-v3';

export const DEFAULT_START_PAGE = {
  showClock: true,
  showSearch: true,
  showFavorites: true,
  showFrequentlyVisited: true,
  showReadingList: true,
  showPrivacyReport: true,
  bgTone: 'alabaster'
};

export const START_TONES = [
  { id: 'alabaster', label: 'Alabaster', swatch: '#F7F7F5' },
  { id: 'pure-white', label: 'Pure White', swatch: '#FFFFFF' },
  { id: 'warm-cream', label: 'Warm Cream', swatch: '#FAF6ED' },
  { id: 'cool-mist', label: 'Cool Mist', swatch: '#F1F5F9' },
  { id: 'sunlit', label: 'Sunlit', swatch: '#FEF9E7' }
];

export const PALETTES = [
  { id: 'solar-yellow', label: 'Solar Yellow', swatch: '#EAB308' },
  { id: 'cobalt-air', label: 'Cobalt Air', swatch: '#2563EB' },
  { id: 'slate-ink', label: 'Slate Ink', swatch: '#334155' },
  { id: 'amber-glass', label: 'Amber Glass', swatch: '#D97706' },
  { id: 'rose-quartz', label: 'Rose Quartz', swatch: '#E11D48' },
  { id: 'mint-leaf', label: 'Mint Leaf', swatch: '#059669' },
  { id: 'teal-mist', label: 'Teal Mist', swatch: '#0D9488' },
  { id: 'graphite', label: 'Graphite', swatch: '#475569' }
];

export const FONT_PAIRINGS = [
  { id: 'safari-system', label: 'SF Pro (Safari)', desc: 'Apple system typography' },
  { id: 'inter-clean', label: 'Inter Clean', desc: 'Crisp neutral sans' },
  { id: 'georgia-editorial', label: 'Georgia Editorial', desc: 'Classic serif reading tone' }
];

const WORKSPACE_ICON_FALLBACK = {
  ws_home: 'home',
  ws_build: 'bolt',
  ws_research: 'bookOpen',
  ws_studio: 'palette'
};

export function createDefaultState() {
  return {
    version: 3,
    activeWorkspaceId: 'ws_home',
    activeTabId: 't_new',
    favorites: [
      { id: 'fav_1', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Liquid_Glass', color: '#334155' },
      { id: 'fav_2', title: 'MDN Docs', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter', color: '#2563EB' },
      { id: 'fav_3', title: 'Hacker News', url: 'fia://search?q=hacker+news+top&tab=dev', color: '#CA8A04' },
      { id: 'fav_4', title: 'Maps', url: 'fia://web?url=https%3A%2F%2Fwww.openstreetmap.org%2Fexport%2Fembed.html%3Fbbox%3D72.80%2C18.90%2C72.95%2C19.12%26layer%3Dmapnik', color: '#475569' },
      { id: 'fav_5', title: 'News', url: 'fia://search?q=design+technology&tab=news', color: '#18181B' },
      { id: 'fav_6', title: 'Weather', url: 'fia://search?q=weather+Mumbai&tab=all', color: '#0284C7' }
    ],
    workspaces: [
      {
        id: 'ws_home',
        icon: 'home',
        name: 'Home',
        palette: 'solar-yellow',
        notes: 'Quick captures for today:\n• Compare Liquid Glass refraction & blur profiles\n• Check weather & top headlines\n• Organize reading list tabs into Done when finished',
        folders: [
          {
            id: 'f_daily',
            name: 'Daily Flow',
            icon: 'compass',
            collapsed: false,
            tabIds: ['t_new', 't_glass_wiki']
          },
          {
            id: 'f_reading',
            name: 'Reading List',
            icon: 'bookOpen',
            collapsed: false,
            tabIds: ['t_news_search', 't_mdn_blur']
          }
        ],
        tabs: [
          { id: 't_new', title: 'Start', url: 'fia://new', locked: true, done: false, snoozed: false, history: ['fia://new'], historyIdx: 0, createdAt: Date.now() - 3600000 },
          { id: 't_glass_wiki', title: 'Liquid Glass — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FLiquid_Glass', locked: false, done: false, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FLiquid_Glass'], historyIdx: 0, createdAt: Date.now() - 2800000 },
          { id: 't_news_search', title: 'Search: apple design 2026', url: 'fia://search?q=apple+design+2026&tab=news', locked: false, done: false, snoozed: false, history: ['fia://search?q=apple+design+2026&tab=news'], historyIdx: 0, createdAt: Date.now() - 1800000 },
          { id: 't_mdn_blur', title: 'CSS backdrop-filter — MDN', url: 'fia://read?url=https%3A%2F%2Fdeveloper.mozilla.org%2Fen-US%2Fdocs%2FWeb%2FCSS%2Fbackdrop-filter', locked: false, done: false, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fdeveloper.mozilla.org%2Fen-US%2Fdocs%2FWeb%2FCSS%2Fbackdrop-filter'], historyIdx: 0, createdAt: Date.now() - 1200000 },
          { id: 't_done_ex', title: 'Typography — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FTypography', locked: false, done: true, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FTypography'], historyIdx: 0, createdAt: Date.now() - 7200000 }
        ]
      },
      {
        id: 'ws_build',
        icon: 'bolt',
        name: 'Build',
        palette: 'cobalt-air',
        notes: 'Engineering sprint checklist:\n• Keep animations GPU-composited (transform + opacity)\n• Validate every ES module with node --check\n• Tune mobile capsule bar safe-area padding',
        folders: [
          {
            id: 'f_specs',
            name: 'Docs & APIs',
            icon: 'code',
            collapsed: false,
            tabIds: ['t_b_dev', 't_b_css']
          }
        ],
        tabs: [
          { id: 't_b_dev', title: 'Search: CSS glassmorphism', url: 'fia://search?q=CSS+backdrop-filter&tab=dev', locked: true, done: false, snoozed: false, history: ['fia://search?q=CSS+backdrop-filter&tab=dev'], historyIdx: 0, createdAt: Date.now() - 500000 },
          { id: 't_b_css', title: 'Web Components — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FWeb_Components', locked: false, done: false, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FWeb_Components'], historyIdx: 0, createdAt: Date.now() - 300000 }
        ]
      },
      {
        id: 'ws_research',
        icon: 'bookOpen',
        name: 'Research',
        palette: 'slate-ink',
        notes: 'Reading synthesis:\n• Glass refraction & optics\n• Calm computing & editorial UI\n• High-legibility typography pairing',
        folders: [
          {
            id: 'f_refs',
            name: 'References',
            icon: 'bookmark',
            collapsed: false,
            tabIds: ['t_r_optics']
          }
        ],
        tabs: [
          { id: 't_r_optics', title: 'Refraction — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FRefraction', locked: false, done: false, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FRefraction'], historyIdx: 0, createdAt: Date.now() - 900000 },
          { id: 't_r_img', title: 'Images: minimal glass', url: 'fia://search?q=minimal+glass&tab=images', locked: false, done: false, snoozed: true, history: ['fia://search?q=minimal+glass&tab=images'], historyIdx: 0, createdAt: Date.now() - 1600000 }
        ]
      },
      {
        id: 'ws_studio',
        icon: 'palette',
        name: 'Studio',
        palette: 'amber-glass',
        notes: 'Visual direction notes:\n• Calm alabaster #F7F7F5 canvas\n• Soft sunlit cream & cool silver mist\n• Zero visual noise, delicate hairline rims',
        folders: [],
        tabs: [
          { id: 't_s_color', title: 'Color theory — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FColor_theory', locked: false, done: false, snoozed: false, history: ['fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FColor_theory'], historyIdx: 0, createdAt: Date.now() - 400000 },
          { id: 't_s_map', title: 'Mumbai Map (Live)', url: 'fia://web?url=https%3A%2F%2Fwww.openstreetmap.org%2Fexport%2Fembed.html%3Fbbox%3D72.80%2C18.90%2C72.95%2C19.12%26layer%3Dmapnik', locked: false, done: false, snoozed: false, history: ['fia://web?url=https%3A%2F%2Fwww.openstreetmap.org%2Fexport%2Fembed.html%3Fbbox%3D72.80%2C18.90%2C72.95%2C19.12%26layer%3Dmapnik'], historyIdx: 0, createdAt: Date.now() - 250000 }
        ]
      }
    ],
    history: [
      { id: 'h_1', title: 'Liquid Glass — Wikipedia', url: 'fia://read?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FLiquid_Glass', ts: Date.now() - 180000 },
      { id: 'h_2', title: 'Search: apple design 2026', url: 'fia://search?q=apple+design+2026&tab=news', ts: Date.now() - 420000 },
      { id: 'h_3', title: 'CSS backdrop-filter — MDN', url: 'fia://read?url=https%3A%2F%2Fdeveloper.mozilla.org%2Fen-US%2Fdocs%2FWeb%2FCSS%2Fbackdrop-filter', ts: Date.now() - 960000 }
    ],
    linkRules: [
      { id: 'lr_1', pattern: 'developer.mozilla.org', workspaceId: 'ws_build', openMode: 'reader', enabled: true },
      { id: 'lr_2', pattern: 'stackoverflow.com', workspaceId: 'ws_build', openMode: 'reader', enabled: true },
      { id: 'lr_3', pattern: 'en.wikipedia.org', workspaceId: 'ws_research', openMode: 'reader', enabled: true },
      { id: 'lr_4', pattern: 'openstreetmap.org', workspaceId: 'ws_studio', openMode: 'live', enabled: true }
    ],
    boosts: {
      'en.wikipedia.org': { tint: 'cream', font: 'sans', size: 17, accent: '#334155' }
    },
    settings: {
      theme: 'light', // 'light' | 'dark'
      palette: 'solar-yellow',
      magicTheme: true,
      glassMode: 'crystal', // 'crystal' | 'frosted' | 'pearl' | 'tinted'
      specularRim: true,
      refractionSheen: true,
      grain: 24, // 0..100
      roundness: 'soft', // 'crisp' | 'soft' | 'pill'
      fontPairing: 'safari-system',
      density: 'comfortable', // 'compact' | 'comfortable' | 'airy'
      motion: 'fluid', // 'fluid' | 'snappy' | 'reduced'
      sidebarSide: 'left', // 'left' | 'right'
      sidebarCollapsed: false,
      searchEngine: 'fia', // 'fia' | 'google' | 'brave' | 'searxng' | 'ddg' | 'perplexity'
      stayInApp: true, // keep searches inside Fia instead of opening external browser tabs
      autoArchiveHours: 12, // 0 = never
      restoreSession: true,
      showNewTabClock: true,
      adShield: true,
      trackerBlocker: true,
      cleanUrlCopy: true,
      contextMemory: true,
      readerFont: 'sans', // 'serif' | 'sans' | 'mono'
      readerSize: 17,
      readerSpacing: 'comfortable', // 'compact' | 'comfortable' | 'airy'
      readerTint: 'pearl', // 'pearl' | 'cream' | 'mist' | 'quartz'
      startPage: { ...DEFAULT_START_PAGE }
    },
    ui: {
      splitOpen: false,
      splitMode: 'ask', // 'ask' | 'notes' | 'tab'
      splitRatio: 0.62,
      splitTabUrl: 'fia://search?q=minimalist+glass+UI&tab=images',
      doneCollapsed: true,
      snoozedCollapsed: true,
      askMessages: [
        {
          id: 'm_0',
          role: 'assistant',
          text: 'Hi, I am Airis — Fia’s reading & research companion. Ask me to summarize the current page, compare topics, or pull live results into this split pane.',
          sources: []
        }
      ]
    }
  };
}

function normalizeWorkspaces(list, fallback) {
  const source = Array.isArray(list) && list.length ? list : fallback;
  return source.map((ws) => {
    const cleanWs = { ...ws };
    if (!cleanWs.icon) {
      cleanWs.icon = WORKSPACE_ICON_FALLBACK[cleanWs.id] || 'folder';
    }
    delete cleanWs.emoji;
    cleanWs.folders = Array.isArray(cleanWs.folders)
      ? cleanWs.folders.map((f) => ({
          ...f,
          icon: typeof f.icon === 'string' && f.icon.trim() ? f.icon.trim() : null,
          tabIds: Array.isArray(f.tabIds) ? f.tabIds : []
        }))
      : [];
    cleanWs.tabs = Array.isArray(cleanWs.tabs) ? cleanWs.tabs : [];
    return cleanWs;
  });
}

function migrateState(parsed) {
  const base = createDefaultState();
  const mergedSettings = {
    ...base.settings,
    ...(parsed.settings || {})
  };
  mergedSettings.startPage = {
    ...DEFAULT_START_PAGE,
    ...((parsed.settings && parsed.settings.startPage) || {})
  };
  if (typeof parsed.settings?.showNewTabClock === 'boolean' && parsed.settings?.startPage?.showClock === undefined) {
    mergedSettings.startPage.showClock = parsed.settings.showNewTabClock;
  }
  mergedSettings.showNewTabClock = !!mergedSettings.startPage.showClock;
  if (mergedSettings.palette === 'solar-coral') mergedSettings.palette = 'solar-yellow';
  if (!mergedSettings.fontPairing) mergedSettings.fontPairing = 'safari-system';

  return {
    ...base,
    ...parsed,
    version: 3,
    settings: mergedSettings,
    ui: { ...base.ui, ...(parsed.ui || {}) },
    boosts: { ...base.boosts, ...(parsed.boosts || {}) },
    workspaces: normalizeWorkspaces(parsed.workspaces, base.workspaces),
    favorites: Array.isArray(parsed.favorites) ? parsed.favorites : base.favorites,
    history: Array.isArray(parsed.history) ? parsed.history : base.history,
    linkRules: Array.isArray(parsed.linkRules) ? parsed.linkRules : base.linkRules
  };
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return migrateState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

let state = loadInitialState();
const listeners = new Set();

export function getState() {
  return state;
}

export function getActiveWorkspace() {
  return state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0];
}

export function getActiveTab() {
  const ws = getActiveWorkspace();
  if (!ws) return null;
  return ws.tabs.find((t) => t.id === state.activeTabId) || ws.tabs[0] || null;
}

export function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota or private mode
  }
}

export function notify(reason = 'change') {
  persist();
  listeners.forEach((fn) => fn(state, reason));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function mutate(fn, reason = 'change') {
  fn(state);
  notify(reason);
}

function normalizeHistoryKey(url = '') {
  try {
    if (url.startsWith('fia://search')) {
      const p = new URLSearchParams(url.split('?')[1] || '');
      return `search:${(p.get('q') || '').trim().toLowerCase()}`;
    }
    if (url.startsWith('fia://read') || url.startsWith('fia://web')) {
      const p = new URLSearchParams(url.split('?')[1] || '');
      return (p.get('url') || url).replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    }
    return url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

export function recordHistory(title, url) {
  if (!url || url === 'fia://new' || url.startsWith('fia://settings')) return;
  const cleanTitle = (title || url).slice(0, 96);
  const key = normalizeHistoryKey(url);
  const titleKey = cleanTitle.trim().toLowerCase();
  state.history = [
    { id: uid('h'), title: cleanTitle, url, ts: Date.now() },
    ...state.history.filter((h) => normalizeHistoryKey(h.url) !== key && (h.title || '').trim().toLowerCase() !== titleKey)
  ].slice(0, 100);
}

export function resetAllState() {
  state = createDefaultState();
  notify('reset');
}

export function importStateJson(rawObj) {
  if (!rawObj || !Array.isArray(rawObj.workspaces)) {
    throw new Error('Invalid Fia backup JSON file.');
  }
  state = migrateState(rawObj);
  notify('import');
}
