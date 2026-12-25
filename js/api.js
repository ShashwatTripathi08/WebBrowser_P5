// ==========================================================================
// Fia — Live Search, Autocomplete, Config, Embed-Check & Reader API Client
// Uses the running Fia backend at /api/*
// ==========================================================================

const suggestCache = new Map();
const searchCache = new Map();
const readerCache = new Map();

let suggestAbort = null;

export function clearSearchCache() {
  searchCache.clear();
}

export async function fetchSuggestions(query) {
  const q = (query || '').trim();
  if (!q) return [];
  const k = q.toLowerCase();
  if (suggestCache.has(k)) return suggestCache.get(k);

  if (suggestAbort) suggestAbort.abort();
  suggestAbort = new AbortController();

  try {
    const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, {
      signal: suggestAbort.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data) ? data.slice(0, 8) : [];
    if (suggestCache.size > 80) suggestCache.clear();
    suggestCache.set(k, list);
    return list;
  } catch (err) {
    if (err?.name === 'AbortError') return null;
    return [];
  }
}

export async function fetchSearch(query, tab = 'all', engine = 'fia') {
  const q = (query || '').trim();
  if (!q) return null;
  const k = `${tab}:${engine}:${q.toLowerCase()}`;
  const hit = searchCache.get(k);
  if (hit && Date.now() - hit.at < 90_000) return hit.data;

  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&tab=${encodeURIComponent(tab)}&engine=${encodeURIComponent(engine)}`);
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  if (searchCache.size > 40) searchCache.clear();
  searchCache.set(k, { at: Date.now(), data });
  return data;
}

export async function fetchReader(targetUrl) {
  if (!targetUrl) return { ok: false, error: 'Missing article URL.' };
  const hit = readerCache.get(targetUrl);
  if (hit && Date.now() - hit.at < 180_000) return hit.data;

  try {
    const res = await fetch(`/api/reader?url=${encodeURIComponent(targetUrl)}`);
    const data = await res.json();
    if (data?.ok) {
      if (readerCache.size > 50) readerCache.clear();
      readerCache.set(targetUrl, { at: Date.now(), data });
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      url: targetUrl,
      error: `Unable to reach article extractor (${err.message}).`
    };
  }
}

export async function checkCanEmbed(targetUrl) {
  try {
    const res = await fetch(`/api/can-embed?url=${encodeURIComponent(targetUrl)}`);
    if (!res.ok) return { embeddable: false, reason: 'Check failed.' };
    return await res.json();
  } catch {
    return { embeddable: false, reason: 'Unable to check framing headers.' };
  }
}

export async function fetchConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function saveConfig(patch) {
  const res = await fetch('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch || {})
  });
  const data = await res.json();
  if (data?.ok) clearSearchCache();
  return data;
}

export async function testConfig() {
  const res = await fetch('/api/config/test', { method: 'POST' });
  return res.json();
}
