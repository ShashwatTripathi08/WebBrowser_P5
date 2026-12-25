// ==========================================================================
// Fia v2 — Live Search, Autocomplete & Reader API Client
// Uses the running Fia Lab backend at /api/*
// ==========================================================================

const suggestCache = new Map();
const searchCache = new Map();
const readerCache = new Map();

let suggestAbort = null;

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

export async function fetchSearch(query, tab = 'all') {
  const q = (query || '').trim();
  if (!q) return null;
  const k = `${tab}:${q.toLowerCase()}`;
  const hit = searchCache.get(k);
  if (hit && Date.now() - hit.at < 90_000) return hit.data;

  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&tab=${encodeURIComponent(tab)}`);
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

export async function fetchConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
