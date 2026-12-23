/* ==========================================================================
   Vela Seed Data, Curated Palettes, Crisp Line Icons & Learning Cards
   Learning note: Separating static configuration/data from UI logic makes
   your app clean, predictable, and super easy to customize.
   ========================================================================== */

export const ICONS = {
  sidebar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M15 18l-6-6 6-6"/></svg>',
  forward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 18l6-6-6-6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>',
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="14.5" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="14" r="1.2" fill="currentColor"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.5" fill="var(--bg-canvas)"/><circle cx="15" cy="17" r="2.5" fill="var(--bg-canvas)"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 19V5a2 2 0 0 1 2-2h3v18H6a2 2 0 0 1-2-2z"/><path d="M9 3h5v18H9z"/><path d="M14 6l5 1v12l-5 2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  wand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M15 4l5 5L8 21l-5-5L15 4z"/><line x1="12" y1="7" x2="17" y2="12"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 15V3m0 0l-4 4m4-4l4 4"/><path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 9l6 6 6-6"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><polyline points="14 3 14 8 19 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3" y1="12" x2="21" y2="12"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 4h6v6"/><path d="M20 4L10 14"/><path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16z"/><path d="M6.5 19H20"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="8 8 3 12 8 16"/><polyline points="16 8 21 12 16 16"/><line x1="14" y1="5" x2="10" y2="19"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/></svg>',
  compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13 13 8.5 15.5 11 11 15.5 8.5" fill="currentColor"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polygon points="12 3 3 8 12 13 21 8 12 3"/><polyline points="3 13 12 18 21 13"/><polyline points="3 17.5 12 22.5 21 17.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="3 6 5 6 21 6"/><path d="M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6z"/><line x1="12" y1="15" x2="12" y2="21"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  tablet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="18" r="0.8" fill="currentColor"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><line x1="10" y1="5.5" x2="14" y2="5.5"/></svg>',
  monitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="13" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="17" x2="12" y2="20"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polygon points="8 5 19 12 8 19 8 5" fill="currentColor"/></svg>',
  brand: '<svg viewBox="0 0 32 32" fill="none"><path d="M4 25 C4 14 10 7 16 7 C22 7 28 14 28 25 C23.5 22.8 19.5 22 16 22 C12.5 22 8.5 22.8 4 25 Z" fill="currentColor"/><circle cx="16" cy="14.5" r="2.6" fill="var(--bg-canvas)"/></svg>'
};

/* Curated Midnight Glass color swatches (silver, ice-blue, seafoam, slate) */
export const THEME_SWATCHES = [
  { name: 'Ice Blue', hue: 220, sat: 46, accent: '#7aa2f7' },
  { name: 'Seafoam', hue: 170, sat: 34, accent: '#6ec3b2' },
  { name: 'Silver Frost', hue: 215, sat: 24, accent: '#a9b7d0' },
  { name: 'Arctic Teal', hue: 194, sat: 42, accent: '#66bfd4' },
  { name: 'Warm Sand', hue: 34, sat: 34, accent: '#d6b48a' },
  { name: 'Slate Mist', hue: 212, sat: 28, accent: '#8ca0bd' },
  { name: 'Moss Glass', hue: 146, sat: 26, accent: '#7db896' },
  { name: 'Graphite', hue: 220, sat: 10, accent: '#98a2b3' }
];

/* Search Bangs — fast omnibox shortcuts just like DuckDuckGo/Arc */
export const SEARCH_BANGS = {
  '!w': { name: 'Wikipedia Reader', type: 'reader', prefix: 'vela://wiki/' },
  '!ddg': { name: 'DuckDuckGo', type: 'external', prefix: 'https://duckduckgo.com/?q=' },
  '!g': { name: 'Google', type: 'external', prefix: 'https://www.google.com/search?q=' },
  '!gh': { name: 'GitHub', type: 'external', prefix: 'https://github.com/search?q=' },
  '!yt': { name: 'YouTube', type: 'external', prefix: 'https://www.youtube.com/results?search_query=' },
  '!mdn': { name: 'MDN Web Docs', type: 'external', prefix: 'https://developer.mozilla.org/en-US/search?q=' }
};

/* Sites known to block iframe embedding via X-Frame-Options / CSP */
export const FRAME_BLOCKED_DOMAINS = [
  'github.com', 'google.com', 'youtube.com', 'twitter.com', 'x.com',
  'notion.so', 'mail.google.com', 'calendar.google.com', 'instagram.com',
  'reddit.com', 'linkedin.com', 'apple.com', 'figma.com', 'slack.com',
  'spotify.com', 'netflix.com', 'amazon.com', 'medium.com'
];

/* Embeddable friendly demo URLs that actually load live inside an iframe! */
export const EMBEDDABLE_SAMPLES = [
  { title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/export/embed.html?bbox=72.77%2C18.89%2C72.98%2C19.12&layer=mapnik', icon: 'compass' },
  { title: 'Example Domain', url: 'https://example.com', icon: 'globe' }
];

/* Curated initial browser state */
export function createSeedState() {
  return {
    version: 2,
    appearance: 'dark', // 'dark' (Midnight Glass) | 'light' (Porcelain)
    sidebarCollapsed: false,
    activeSpaceId: 'personal',
    splitOpen: true,
    splitRatio: 0.62,     // 62% left pane, 38% right pane
    secondaryView: 'chat', // 'chat' | 'notes' | 'tab'
    secondaryTabId: null,
    activeTabId: 'tab-brief',
    privacy: {
      memory: true,
      blockAds: true,
      blockTrackers: true,
      cleanUrlCopy: true,
      autoArchiveHours: 12
    },
    preferences: {
      searchEngine: 'wiki',     // 'wiki' | 'ddg' | 'google' | 'perplexity'
      autoArchiveHours: 12,     // 2 | 8 | 12 | 24 | 0 (never)
      uiScale: 'default',       // 'compact' | 'default' | 'relaxed'
      showClock: true,
      openLinksInPeek: false,
      restoreSession: true
    },
    favorites: [
      { id: 'fav-brief', title: 'Brief', url: 'vela://brief', icon: 'sun' },
      { id: 'fav-wiki', title: 'Wiki', url: 'vela://wiki/Web_browser', icon: 'book' },
      { id: 'fav-map', title: 'Map', url: 'https://www.openstreetmap.org/export/embed.html?bbox=72.77%2C18.89%2C72.98%2C19.12&layer=mapnik', icon: 'compass' },
      { id: 'fav-gh', title: 'GitHub', url: 'https://github.com/ShashwatTripathi08/WebBrowser_P5', icon: 'code' },
      { id: 'fav-mail', title: 'Mail', url: 'https://mail.google.com', icon: 'mail' },
      { id: 'fav-cal', title: 'Calendar', url: 'https://calendar.google.com', icon: 'calendar' }
    ],
    spaces: [
      {
        id: 'personal',
        name: 'Personal',
        hue: 220,
        sat: 46,
        accent: '#7aa2f7',
        intensity: 0.5,
        grain: 0.035,
        folders: [
          {
            id: 'fold-read',
            name: 'Read Later',
            emoji: '📖',
            collapsed: false,
            tabIds: ['tab-wiki-browser', 'tab-wiki-typography']
          }
        ],
        pinnedTabIds: ['tab-brief'],
        todayTabIds: ['tab-notes-doc']
      },
      {
        id: 'work',
        name: 'Build & Code',
        hue: 170,
        sat: 34,
        accent: '#6ec3b2',
        intensity: 0.48,
        grain: 0.035,
        folders: [
          {
            id: 'fold-repo',
            name: 'Browser Project',
            emoji: '🛠️',
            collapsed: false,
            tabIds: ['tab-repo', 'tab-wiki-webkit']
          }
        ],
        pinnedTabIds: ['tab-learn'],
        todayTabIds: []
      },
      {
        id: 'explore',
        name: 'Explore',
        hue: 215,
        sat: 24,
        accent: '#a9b7d0',
        intensity: 0.46,
        grain: 0.04,
        folders: [],
        pinnedTabIds: ['tab-map'],
        todayTabIds: ['tab-example']
      }
    ],
    tabs: {
      'tab-brief': {
        id: 'tab-brief',
        title: 'The Morning Brief',
        url: 'vela://brief',
        icon: 'sun',
        pinned: true,
        spaceId: 'personal'
      },
      'tab-wiki-browser': {
        id: 'tab-wiki-browser',
        title: 'How Web Browsers Work',
        url: 'vela://wiki/Web_browser',
        icon: 'book',
        pinned: true,
        spaceId: 'personal'
      },
      'tab-wiki-typography': {
        id: 'tab-wiki-typography',
        title: 'Editorial Typography',
        url: 'vela://wiki/Typography',
        icon: 'book',
        pinned: true,
        spaceId: 'personal'
      },
      'tab-notes-doc': {
        id: 'tab-notes-doc',
        title: 'Scratchpad & Ideas',
        url: 'vela://notes',
        icon: 'note',
        pinned: false,
        spaceId: 'personal'
      },
      'tab-repo': {
        id: 'tab-repo',
        title: 'WebBrowser_P5',
        url: 'https://github.com/ShashwatTripathi08/WebBrowser_P5',
        icon: 'code',
        pinned: true,
        spaceId: 'work'
      },
      'tab-wiki-webkit': {
        id: 'tab-wiki-webkit',
        title: 'WebKit Engine',
        url: 'vela://wiki/WebKit',
        icon: 'layers',
        pinned: true,
        spaceId: 'work'
      },
      'tab-learn': {
        id: 'tab-learn',
        title: 'How Vela Works',
        url: 'vela://learn',
        icon: 'spark',
        pinned: true,
        spaceId: 'work'
      },
      'tab-map': {
        id: 'tab-map',
        title: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/export/embed.html?bbox=72.77%2C18.89%2C72.98%2C19.12&layer=mapnik',
        icon: 'compass',
        pinned: true,
        spaceId: 'explore'
      },
      'tab-example': {
        id: 'tab-example',
        title: 'Example Domain',
        url: 'https://example.com',
        icon: 'globe',
        pinned: false,
        spaceId: 'explore'
      }
    },
    boosts: {
      // domain -> { font, scale, tint }
      'vela://wiki': { font: 'serif', scale: 17, tint: 'paper' }
    },
    linkRules: [
      { id: 'rule-1', contains: 'github.com', spaceId: 'work' },
      { id: 'rule-2', contains: 'developer.mozilla.org', spaceId: 'work' },
      { id: 'rule-3', contains: 'openstreetmap.org', spaceId: 'explore' }
    ],
    notes: {
      title: 'Project Vela — Notes',
      content: 'Design checklist for our iPad & mobile browser:\n\n• Warm paper canvas (#FAF8F4) instead of harsh sterile white\n• 3×2 icon Favorites grid for instant muscle memory\n• Split View pairs reading + notes/chat side-by-side\n• Peek previews links without losing scroll position\n• Zero jargon privacy toggles (On / Off)\n\nNext ideas to explore after dinner:\n1. Add real Gemini backend for Browse for Me\n2. Wrap with Capacitor / WKWebView for native iOS browsing'
    },
    chatMessages: [
      {
        id: 'msg-welcome',
        role: 'assistant',
        title: 'Ready when you are',
        body: 'Ask about the open page, summarize anything with @tab, or type a topic to run Browse for Me using live Wikipedia summaries.',
        sources: ['Active Tab', 'Wikipedia API']
      }
    ],
    history: [
      { title: 'The Morning Brief', url: 'vela://brief', ts: Date.now() - 1000 * 60 * 12 },
      { title: 'How Web Browsers Work', url: 'vela://wiki/Web_browser', ts: Date.now() - 1000 * 60 * 48 }
    ]
  };
}

/* Built-in Learning Cards ("How It Works" inside Library/Learn view) */
export const LEARNING_CARDS = [
  {
    num: '01',
    title: 'Shell vs. Rendering Engine',
    summary: 'Every modern browser separates the UI Shell (tabs, Spaces, Command Bar) from the Engine (Blink/Chromium, Gecko, or WebKit on iOS).',
    code: 'UI Shell → Navigation Request → Rendering Engine → Pixels'
  },
  {
    num: '02',
    title: 'Omnibox Routing & Bangs',
    summary: 'One smart bar classifies your typing in real time: direct URL, search bang (!w, !gh, !yt), internal vela:// view, or natural-language search.',
    code: 'router.js → parseInput(rawQuery)'
  },
  {
    num: '03',
    title: 'Why Some Sites Block iframes',
    summary: 'Banks, GitHub, and Google send X-Frame-Options: DENY to prevent clickjacking. Native apps avoid this with OS-level WKWebView.',
    code: 'X-Frame-Options: DENY | CSP: frame-ancestors'
  },
  {
    num: '04',
    title: 'Concentric Radii & Film Grain',
    summary: 'Arc and Dia feel tactile because inner radius = outer radius − padding, layered under a tiny SVG feTurbulence noise texture.',
    code: '22px outer − 8px padding = 14px inner'
  },
  {
    num: '05',
    title: 'Air Traffic Control (Link Rules)',
    summary: 'Before opening a link, the router checks user-defined domain rules so work links automatically land in your Work Space.',
    code: 'github.com → Space: Build & Code'
  },
  {
    num: '06',
    title: 'Progressive Web App (PWA)',
    summary: 'manifest.json + sw.js let Safari on iPad and iPhone install Vela full-screen to your Home Screen with offline shell caching.',
    code: 'Safari → Share → Add to Home Screen'
  }
];
