/* ==========================================================================
   Vela Omnibox Router, Clean URL Stripper & Air Traffic Control
   Learning note: This is the "brain" behind every modern browser's address bar.
   It inspects raw text and classifies whether the user typed a URL, a search
   bang (!w, !gh, !yt), an internal page, or a natural-language question.
   ========================================================================== */

import { FRAME_BLOCKED_DOMAINS, SEARCH_BANGS } from './data.js';

/** Extract a clean, human-readable domain or internal label for breadcrumbs */
export function getDomainLabel(url = '') {
  if (!url) return 'vela';
  if (url.startsWith('vela://')) {
    const part = url.replace('vela://', '').split('/')[0];
    const map = {
      newtab: 'new tab',
      brief: 'morning brief',
      wiki: 'reader',
      notes: 'notes',
      learn: 'how it works',
      settings: 'settings'
    };
    return map[part] || part;
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Check if a URL is likely blocked by X-Frame-Options / CSP in web iframes */
export function isFrameBlocked(url = '') {
  if (!url || url.startsWith('vela://')) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return FRAME_BLOCKED_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

/** Arc's signature Clean URL Copy: strips tracking query params before sharing */
export function stripTrackingParams(url = '') {
  if (!url || url.startsWith('vela://')) return url;
  try {
    const u = new URL(url);
    const bad = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref', 'igsh', 'si'];
    bad.forEach((p) => u.searchParams.delete(p));
    return u.toString();
  } catch {
    return url;
  }
}

/** Match Arc's Air Traffic Control / Dia's Link Rules */
export function matchLinkRule(url, rules = []) {
  if (!url) return null;
  const lower = url.toLowerCase();
  return rules.find((r) => r.contains && lower.includes(r.contains.toLowerCase())) || null;
}

/** Classify user input from the Command Bar or New Tab search pill */
export function parseOmniboxInput(raw = '', defaultEngine = 'wiki') {
  const input = raw.trim();
  if (!input) return { kind: 'empty' };

  // 1. Internal vela:// protocol
  if (input.startsWith('vela://')) {
    return {
      kind: 'internal',
      label: 'Internal Page',
      title: input.replace('vela://', ''),
      url: input,
      icon: input.includes('settings') ? 'sliders' : 'spark'
    };
  }

  // 2. Search bangs (!w, !ddg, !g, !gh, !yt, !mdn)
  const firstSpace = input.indexOf(' ');
  if (input.startsWith('!') && firstSpace > 1) {
    const bangKey = input.slice(0, firstSpace).toLowerCase();
    const query = input.slice(firstSpace + 1).trim();
    const bang = SEARCH_BANGS[bangKey];
    if (bang && query) {
      if (bang.type === 'reader') {
        return {
          kind: 'wiki',
          label: bang.name,
          title: query,
          url: `vela://wiki/${encodeURIComponent(query)}`,
          icon: 'book'
        };
      }
      return {
        kind: 'external-search',
        label: bang.name,
        title: `${bang.name}: ${query}`,
        url: `${bang.prefix}${encodeURIComponent(query)}`,
        icon: 'search'
      };
    }
  }

  // 3. Explicit URL or domain-like string (no spaces, has dot + valid TLD)
  const looksLikeUrl =
    /^https?:\/\//i.test(input) ||
    (!input.includes(' ') && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(input));

  if (looksLikeUrl) {
    const url = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    return {
      kind: 'url',
      label: 'Open URL',
      title: getDomainLabel(url),
      url,
      icon: 'globe'
    };
  }

  // 4. Natural-language query → honours Settings default search engine
  const engineMap = {
    wiki: { label: 'Browse for Me', url: `vela://wiki/${encodeURIComponent(input)}`, icon: 'spark' },
    ddg: { label: 'DuckDuckGo', url: `https://duckduckgo.com/?q=${encodeURIComponent(input)}`, icon: 'search' },
    google: { label: 'Google', url: `https://www.google.com/search?q=${encodeURIComponent(input)}`, icon: 'search' },
    perplexity: { label: 'Perplexity', url: `https://www.perplexity.ai/search?q=${encodeURIComponent(input)}`, icon: 'spark' }
  };
  const chosen = engineMap[defaultEngine] || engineMap.wiki;
  return {
    kind: 'query',
    label: chosen.label,
    query: input,
    url: chosen.url,
    icon: chosen.icon
  };
}
