// ==========================================================================
// Fia v2 — Pure Utility Helpers
// ==========================================================================

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeDomain(raw = '') {
  try {
    if (!raw || raw.startsWith('fia://')) return '';
    const u = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function faviconFor(raw = '') {
  const d = safeDomain(raw);
  if (!d) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=64`;
}

// Strip common tracking query params when Clean URL Copy is enabled
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'yclid', 'mc_cid', 'mc_eid',
  'igshid', 'si', 'spm', 'ref', 'ref_src', 'ref_url', 'vero_id', '_hsenc', '_hsmi'
]);

export function cleanUrl(raw = '') {
  if (!raw || raw.startsWith('fia://')) return raw;
  try {
    const u = new URL(raw);
    for (const key of [...u.searchParams.keys()]) {
      const k = key.toLowerCase();
      if (k.startsWith('utm_') || k.startsWith('ga_') || TRACKING_PARAMS.has(k)) {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return raw;
  }
}

export function normalizeInput(raw = '') {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'newtab', url: 'fia://new' };
  if (trimmed.startsWith('fia://')) return { kind: 'internal', url: trimmed };

  if (/^https?:\/\//i.test(trimmed)) {
    return { kind: 'url', url: trimmed };
  }

  // Domain-like input without spaces (e.g., wikipedia.org, localhost:4200, apple.com/safari)
  if (!/\s/.test(trimmed) && (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/.*)?$/i.test(trimmed) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed))) {
    const proto = /^localhost|^\d+\./i.test(trimmed) ? 'http://' : 'https://';
    return { kind: 'url', url: `${proto}${trimmed}` };
  }

  return { kind: 'search', query: trimmed, url: `fia://search?q=${encodeURIComponent(trimmed)}&tab=all` };
}

export function parseFiaUrl(url = 'fia://new') {
  if (!url || url === 'fia://new') return { route: 'new', params: new URLSearchParams() };
  if (url.startsWith('fia://search')) {
    const qStr = url.includes('?') ? url.split('?')[1] : '';
    const params = new URLSearchParams(qStr);
    return {
      route: 'search',
      q: params.get('q') || '',
      tab: params.get('tab') || 'all',
      engine: params.get('engine') || '',
      params
    };
  }
  if (url.startsWith('fia://read')) {
    const qStr = url.includes('?') ? url.split('?')[1] : '';
    const params = new URLSearchParams(qStr);
    return { route: 'read', target: params.get('url') || '', params };
  }
  if (url.startsWith('fia://web')) {
    const qStr = url.includes('?') ? url.split('?')[1] : '';
    const params = new URLSearchParams(qStr);
    return { route: 'web', target: params.get('url') || '', params };
  }
  if (url.startsWith('fia://settings')) {
    const qStr = url.includes('?') ? url.split('?')[1] : '';
    const params = new URLSearchParams(qStr);
    return { route: 'settings', section: params.get('section') || 'general', params };
  }
  if (/^https?:\/\//i.test(url)) {
    return { route: 'read', target: url, params: new URLSearchParams() };
  }
  return { route: 'new', params: new URLSearchParams() };
}

export function debounce(fn, ms = 140) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function formatRelativeTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function tryQuickCalc(raw = '') {
  const expr = raw.trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/\^/g, '**');
  if (!/^[\d\s+\-*/().%]+$/.test(expr) || !/\d/.test(expr) || !/[+\-*/%]/.test(expr)) return null;
  if (expr.length > 64) return null;
  try {
    const val = new Function(`"use strict"; return (${expr});`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Number.isInteger(val) ? String(val) : Number(val.toFixed(6)).toString();
    }
  } catch {
    return null;
  }
  return null;
}

// External search URL fallback by selected engine
export function externalSearchUrl(engine, query) {
  const q = encodeURIComponent(query);
  if (engine === 'google') return `https://www.google.com/search?q=${q}`;
  if (engine === 'ddg') return `https://duckduckgo.com/?q=${q}`;
  if (engine === 'perplexity') return `https://www.perplexity.ai/search?q=${q}`;
  return `https://www.google.com/search?q=${q}`;
}

// Known iframe-embeddable hosts
export function isIframeFriendly(url = '') {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return (
      h.includes('openstreetmap.org') ||
      h.includes('wikipedia.org') ||
      h.includes('archive.org') ||
      h.includes('codepen.io') ||
      h.includes('developer.mozilla.org') === false && h.endsWith('.example.com')
    );
  } catch {
    return false;
  }
}

// Magic Theme adaptive caustics mapped calmly to alabaster, sunlit cream & silver mist
const MAGIC_HUES = [
  { match: /github\.com|gitlab\.com|stackoverflow\.com|mdn|developer\.mozilla|hackernews|news\.ycombinator/i, palette: 'slate-ink', c1: 'rgba(226, 232, 240, 0.42)', c2: 'rgba(255, 255, 255, 0.78)', c3: 'rgba(203, 213, 225, 0.28)' },
  { match: /apple\.com|webkit\.org|design|figma|framer|stripe/i, palette: 'cobalt-air', c1: 'rgba(226, 232, 240, 0.38)', c2: 'rgba(255, 255, 255, 0.82)', c3: 'rgba(254, 249, 195, 0.24)' },
  { match: /wikipedia\.org|britannica|arxiv|scholar|nature\.com|medium|substack/i, palette: 'slate-ink', c1: 'rgba(254, 249, 195, 0.26)', c2: 'rgba(255, 255, 255, 0.80)', c3: 'rgba(226, 232, 240, 0.30)' },
  { match: /news\.google|reuters|bbc|nytimes|theverge|techcrunch|wired|bloomberg/i, palette: 'solar-yellow', c1: 'rgba(254, 249, 195, 0.32)', c2: 'rgba(255, 255, 255, 0.78)', c3: 'rgba(226, 232, 240, 0.26)' },
  { match: /spotify|music|dribbble|behance|unsplash|pinterest/i, palette: 'amber-glass', c1: 'rgba(254, 249, 195, 0.34)', c2: 'rgba(255, 255, 255, 0.80)', c3: 'rgba(226, 232, 240, 0.24)' },
  { match: /reddit|youtube|producthunt|x\.com|twitter/i, palette: 'solar-yellow', c1: 'rgba(254, 249, 195, 0.30)', c2: 'rgba(255, 255, 255, 0.76)', c3: 'rgba(226, 232, 240, 0.26)' }
];

export function getMagicTint(url = '', workspacePalette = 'solar-yellow') {
  if (!url || url === 'fia://new' || url.startsWith('fia://settings')) {
    return { palette: workspacePalette, custom: false };
  }
  const hit = MAGIC_HUES.find((h) => h.match.test(url));
  if (hit) return { ...hit, custom: true };
  return { palette: workspacePalette, custom: false };
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
