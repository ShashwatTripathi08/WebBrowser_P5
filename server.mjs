// ============================================================================
// Fia Browser — Live Integrated Search, Autocomplete & Reader Backend
// Zero npm dependencies! Runs natively on Node.js 18+ / 22+.
// Start: node server.mjs   →   http://localhost:4200
//
// Optional environment variables for additional search providers:
//   BRAVE_API_KEY=...     (Brave Search API organic web results)
//   SERPER_API_KEY=...    (Serper.dev Google SERP JSON API)
//   SEARXNG_URL=...       (Your self-hosted SearXNG meta-search instance)
//   GOOGLE_CSE_CX=...     (Optional Google Programmable Search Element ID)
// ============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4200);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

// Simple in-memory TTL cache for snappy instant re-queries
const cache = new Map();
function getCache(key) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  if (hit) cache.delete(key);
  return null;
}
function setCache(key, val, ttlMs = 120_000) {
  if (cache.size > 200) cache.clear();
  cache.set(key, { val, exp: Date.now() + ttlMs });
}

const UA = 'Mozilla/5.0 (compatible; FiaBrowser/1.0; +https://github.com/ShashwatTripathi08/WebBrowser_P5)';

async function fetchJson(url, headers = {}, timeoutMs = 6500) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function fetchText(url, headers = {}, timeoutMs = 6500) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

function decodeXmlEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDomain(url = '') {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function faviconFor(url = '') {
  const d = safeDomain(url);
  return d ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=64` : '';
}

// Block SSRF against private/local networks inside /api/reader
function isSafePublicUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0' ||
      h.endsWith('.local') || h.endsWith('.internal') ||
      /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) return false;
    return true;
  } catch {
    return false;
  }
}

// Safe math calculator instant answer (no eval!)
function tryCalculate(raw = '') {
  const expr = raw.trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/\^/g, '**');
  if (!/^[\d\s+\-*/().%]+$/.test(expr) || !/[\d]/.test(expr) || !/[+\-*/%]/.test(expr)) return null;
  if (expr.length > 64) return null;
  try {
    const fn = new Function(`"use strict"; return (${expr});`);
    const val = fn();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return {
        type: 'calculator',
        expression: raw.trim(),
        result: Number.isInteger(val) ? String(val) : Number(val.toFixed(8)).toString()
      };
    }
  } catch {
    return null;
  }
  return null;
}

// Live Weather instant answer (wttr.in single-hop JSON API)
async function tryWeather(q = '') {
  const m = q.trim().match(/^weather(?:\s+(?:in|at|for))?\s*(.*)$/i);
  if (!m) return null;
  const cityRaw = (m[1] || 'Mumbai').trim();
  try {
    const data = await fetchJson(`https://wttr.in/${encodeURIComponent(cityRaw)}?format=j1`, {}, 5000);
    const cur = data.current_condition?.[0];
    const area = data.nearest_area?.[0];
    const day = data.weather?.[0];
    if (!cur) return null;
    const name = area?.areaName?.[0]?.value || cityRaw;
    const country = area?.country?.[0]?.value || '';
    return {
      type: 'weather',
      city: country ? `${name}, ${country}` : name,
      temp: Number(cur.temp_C ?? 0),
      condition: cur.weatherDesc?.[0]?.value || 'Fair',
      humidity: cur.humidity ? Number(cur.humidity) : null,
      wind: cur.windspeedKmph ? Number(cur.windspeedKmph) : 0,
      high: day?.maxtempC ? Number(day.maxtempC) : Number(cur.temp_C ?? 0),
      low: day?.mintempC ? Number(day.mintempC) : Number(cur.temp_C ?? 0)
    };
  } catch {
    return null;
  }
}

// Parse Google News RSS XML cleanly
function parseGoogleNewsRss(xml = '', limit = 12) {
  const items = [];
  const matches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const m of matches) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decodeXmlEntities((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const pubDate = decodeXmlEntities((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    const source = decodeXmlEntities((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');
    const desc = decodeXmlEntities((block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '');
    if (title && link) {
      items.push({
        title: source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title,
        url: link,
        domain: source || safeDomain(link) || 'news.google.com',
        snippet: desc && desc.length > 24 && !desc.includes(title) ? desc.slice(0, 190) : `Latest coverage from ${source || 'Google News'}.`,
        pubDate: pubDate ? new Date(pubDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '',
        favicon: faviconFor(link),
        source: 'Google News'
      });
    }
    if (items.length >= limit) break;
  }
  return items;
}

// Optional Premium/Custom Provider Adapters
async function searchOptionalProvider(q) {
  if (process.env.SERPER_API_KEY) {
    const r = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': process.env.SERPER_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, gl: 'in', hl: 'en', num: 10 }),
      signal: AbortSignal.timeout(6500)
    });
    if (r.ok) {
      const data = await r.json();
      return {
        provider: 'Google (via Serper)',
        web: (data.organic || []).map((o) => ({
          title: o.title, url: o.link, domain: safeDomain(o.link),
          snippet: o.snippet || '', favicon: faviconFor(o.link), source: 'Google'
        })),
        related: (data.relatedSearches || []).map((s) => s.query)
      };
    }
  }
  if (process.env.BRAVE_API_KEY) {
    const data = await fetchJson(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=10`,
      { 'X-Subscription-Token': process.env.BRAVE_API_KEY, Accept: 'application/json' }
    );
    return {
      provider: 'Brave Search',
      web: (data.web?.results || []).map((o) => ({
        title: o.title, url: o.url, domain: safeDomain(o.url),
        snippet: decodeXmlEntities(o.description || ''), favicon: faviconFor(o.url), source: 'Brave'
      })),
      related: []
    };
  }
  if (process.env.SEARXNG_URL) {
    const base = process.env.SEARXNG_URL.replace(/\/$/, '');
    const data = await fetchJson(`${base}/search?q=${encodeURIComponent(q)}&format=json`);
    return {
      provider: 'SearXNG',
      web: (data.results || []).slice(0, 12).map((o) => ({
        title: o.title, url: o.url, domain: safeDomain(o.url),
        snippet: decodeXmlEntities(o.content || ''), favicon: faviconFor(o.url), source: 'SearXNG'
      })),
      related: data.suggestions || []
    };
  }
  return null;
}

// Unified Live Federated Search Handler (/api/search?q=...&tab=all|news|images|dev)
async function handleSearch(q, tab = 'all') {
  const key = `s:${tab}:${q.toLowerCase()}`;
  const cached = getCache(key);
  if (cached) return cached;

  const t0 = Date.now();
  const [optional, wikiRes, ddgRes, newsRes, hnRes, mdnRes, seRes, suggestRes, calc, weather] =
    await Promise.allSettled([
      searchOptionalProvider(q),
      fetchJson(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=10&prop=pageimages|extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=520&format=json&origin=*`),
      fetchJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`),
      fetchText(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`),
      fetchJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=8`),
      fetchJson(`https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(q)}&size=5`),
      fetchJson(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(q)}&site=stackoverflow&pagesize=5`),
      fetchJson(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`),
      Promise.resolve(tryCalculate(q)),
      tryWeather(q)
    ]);

  // Knowledge Panel (DDG Instant Answer + top Wikipedia page)
  let knowledge = null;
  const wikiPages = wikiRes.status === 'fulfilled'
    ? Object.values(wikiRes.value?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99))
    : [];
  const topWiki = wikiPages[0];
  const ddg = ddgRes.status === 'fulfilled' ? ddgRes.value : {};

  if (ddg?.Abstract && ddg.Abstract.length > 30) {
    knowledge = {
      title: ddg.Heading || topWiki?.title || q,
      subtitle: ddg.Entity || 'Overview',
      summary: ddg.Abstract,
      url: ddg.AbstractURL || topWiki?.fullurl || '',
      source: ddg.AbstractSource || 'DuckDuckGo',
      image: (ddg.Image ? (ddg.Image.startsWith('http') ? ddg.Image : `https://duckduckgo.com${ddg.Image}`) : null) || topWiki?.thumbnail?.source || null
    };
  } else if (topWiki?.extract) {
    knowledge = {
      title: topWiki.title,
      subtitle: 'Encyclopedia Summary',
      summary: topWiki.extract,
      url: topWiki.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(topWiki.title)}`,
      source: 'Wikipedia',
      image: topWiki.thumbnail?.source || null
    };
  }

  // Web results (optional Google/Brave/SearXNG first, then federated real links)
  const web = [];
  const seen = new Set();
  const pushWeb = (item) => {
    if (!item?.url || seen.has(item.url)) return;
    seen.add(item.url);
    web.push(item);
  };

  const opt = optional.status === 'fulfilled' ? optional.value : null;
  if (opt?.web?.length) opt.web.forEach(pushWeb);

  // Wikipedia organic pages
  wikiPages.slice(0, 5).forEach((p) => {
    const url = p.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent((p.title || '').replace(/ /g, '_'))}`;
    pushWeb({
      title: p.title,
      url,
      domain: 'en.wikipedia.org',
      snippet: p.extract || 'Read the full encyclopedia entry inside Fia Reader.',
      favicon: faviconFor(url),
      thumb: p.thumbnail?.source || null,
      source: 'Wikipedia',
      readable: true
    });
  });

  // Google News live headlines
  const news = newsRes.status === 'fulfilled' ? parseGoogleNewsRss(newsRes.value, 14) : [];
  if (news.length) {
    news.slice(0, 3).forEach((n) => pushWeb({ ...n, readable: true }));
  }

  // Hacker News real web articles
  const hnHits = hnRes.status === 'fulfilled' ? (hnRes.value?.hits || []) : [];
  hnHits.filter((h) => h.url && h.title).slice(0, 4).forEach((h) => {
    pushWeb({
      title: h.title,
      url: h.url,
      domain: safeDomain(h.url),
      snippet: `Community discussion (${h.points || 0} points · ${h.num_comments || 0} comments) — ${safeDomain(h.url)}.`,
      favicon: faviconFor(h.url),
      source: 'Web / HN',
      readable: true
    });
  });

  // DDG RelatedTopics
  (ddg?.RelatedTopics || []).slice(0, 6).forEach((rt) => {
    if (rt.FirstURL && rt.Text) {
      pushWeb({
        title: rt.Text.split(' - ')[0].slice(0, 72),
        url: rt.FirstURL,
        domain: safeDomain(rt.FirstURL),
        snippet: rt.Text,
        favicon: faviconFor(rt.FirstURL),
        source: 'DuckDuckGo',
        readable: true
      });
    }
  });

  // Dev / Docs tab (MDN + StackOverflow + HN)
  const dev = [];
  const mdnDocs = mdnRes.status === 'fulfilled' ? (mdnRes.value?.documents || []) : [];
  mdnDocs.forEach((d) => {
    const url = `https://developer.mozilla.org${d.mdn_url}`;
    dev.push({
      title: d.title,
      url,
      domain: 'developer.mozilla.org',
      snippet: d.summary || 'Official MDN Web Docs reference.',
      favicon: faviconFor(url),
      source: 'MDN Docs',
      readable: true
    });
  });
  const seItems = seRes.status === 'fulfilled' ? (seRes.value?.items || []) : [];
  seItems.forEach((s) => {
    dev.push({
      title: decodeXmlEntities(s.title),
      url: s.link,
      domain: 'stackoverflow.com',
      snippet: `${s.answer_count || 0} answers · score ${s.score || 0} · tags: ${(s.tags || []).slice(0, 4).join(', ')}`,
      favicon: faviconFor(s.link),
      source: 'Stack Overflow',
      readable: true
    });
  });
  hnHits.filter((h) => h.url).slice(0, 5).forEach((h) => {
    dev.push({
      title: h.title,
      url: h.url,
      domain: safeDomain(h.url),
      snippet: `${h.points || 0} pts · ${h.num_comments || 0} comments`,
      favicon: faviconFor(h.url),
      source: 'Hacker News',
      readable: true
    });
  });

  // Images tab (Wikipedia real high-res page thumbnails)
  const images = wikiPages
    .filter((p) => p.thumbnail?.source)
    .map((p) => ({
      title: p.title,
      image: p.thumbnail.source,
      url: p.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title)}`,
      domain: 'en.wikipedia.org'
    }));

  // Google Autocomplete related queries
  const related = [];
  const rawSug = suggestRes.status === 'fulfilled' ? (suggestRes.value?.[1] || []) : [];
  [...(opt?.related || []), ...rawSug].forEach((s) => {
    if (s && s.toLowerCase() !== q.toLowerCase() && !related.includes(s)) related.push(s);
  });

  const payload = {
    query: q,
    tab,
    engine: opt?.provider || 'Fia Live Search (Google News + Suggest + Wiki + DDG + Web)',
    elapsedMs: Date.now() - t0,
    instant: calc.value || weather.value || null,
    knowledge,
    web: web.slice(0, 14),
    news,
    images,
    dev,
    related: related.slice(0, 8),
    externalUrls: {
      google: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      ddg: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    }
  };
  setCache(key, payload, 120_000);
  return payload;
}

// Live Server-Side Reader Mode (/api/reader?url=...)
async function handleReader(rawUrl) {
  if (!isSafePublicUrl(rawUrl)) {
    return { ok: false, error: 'Unsupported or private URL.' };
  }
  const key = `r:${rawUrl}`;
  const cached = getCache(key);
  if (cached) return cached;

  try {
    // Fast path for Wikipedia articles -> clean official REST summary + extract
    const wikiMatch = rawUrl.match(/^https?:\/\/([a-z]{2})\.wikipedia\.org\/wiki\/([^#?]+)/i);
    if (wikiMatch) {
      const lang = wikiMatch[1];
      const titleSlug = wikiMatch[2];
      const data = await fetchJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${titleSlug}`);
      const res = {
        ok: true,
        url: rawUrl,
        title: data.title || decodeURIComponent(titleSlug).replace(/_/g, ' '),
        siteName: 'Wikipedia',
        description: data.description || '',
        image: data.originalimage?.source || data.thumbnail?.source || null,
        paragraphs: [data.extract || 'Open on Wikipedia to read more.'],
        readingMinutes: 1,
        favicon: faviconFor(rawUrl)
      };
      setCache(key, res, 300_000);
      return res;
    }

    const html = await fetchText(rawUrl, { Accept: 'text/html,application/xhtml+xml' }, 7000);
    const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descMatch = html.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i);
    const imgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const siteMatch = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i);

    // Strip noise blocks, then pull clean readable paragraphs
    const cleaned = html
      .replace(/<(script|style|noscript|svg|nav|header|footer|aside|iframe|form)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    const paragraphs = [];
    for (const m of cleaned.matchAll(/<(p|h2|h3|li)[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const tag = m[1].toLowerCase();
      const text = decodeXmlEntities(m[2]);
      if (text.length < (tag === 'p' ? 42 : 12)) continue;
      if (/cookie|privacy policy|sign in|subscribe to our/i.test(text) && text.length < 130) continue;
      paragraphs.push(tag === 'h2' || tag === 'h3' ? `## ${text}` : text);
      if (paragraphs.length >= 26) break;
    }

    const wordCount = paragraphs.join(' ').split(/\s+/).length;
    const result = {
      ok: true,
      url: rawUrl,
      title: decodeXmlEntities(titleMatch?.[1] || safeDomain(rawUrl)),
      siteName: decodeXmlEntities(siteMatch?.[1] || safeDomain(rawUrl)),
      description: decodeXmlEntities(descMatch?.[1] || ''),
      image: imgMatch?.[1] && imgMatch[1].startsWith('http') ? imgMatch[1] : null,
      paragraphs: paragraphs.length ? paragraphs : [decodeXmlEntities(descMatch?.[1] || 'This page relies on client-side JavaScript to render its full body.')],
      readingMinutes: Math.max(1, Math.round(wordCount / 220)),
      favicon: faviconFor(rawUrl)
    };
    setCache(key, result, 300_000);
    return result;
  } catch (err) {
    return {
      ok: false,
      url: rawUrl,
      domain: safeDomain(rawUrl),
      error: `Could not extract article live (${err.message}).`
    };
  }
}

// HTTP Server Router
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  // CORS headers so versions work cleanly
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (url.pathname === '/api/suggest') {
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) {
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end('[]');
    }
    try {
      const data = await fetchJson(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`);
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify(data[1] || []));
    } catch {
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end('[]');
    }
  }

  if (url.pathname === '/api/search') {
    const q = (url.searchParams.get('q') || '').trim();
    const tab = url.searchParams.get('tab') || 'all';
    if (!q) {
      res.writeHead(400, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ error: 'Missing query parameter q' }));
    }
    const payload = await handleSearch(q, tab);
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(payload));
  }

  if (url.pathname === '/api/reader') {
    const target = url.searchParams.get('url') || '';
    const payload = await handleReader(target);
    res.writeHead(payload.ok ? 200 : 502, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(payload));
  }

  if (url.pathname === '/api/config') {
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify({
      googleCseCx: process.env.GOOGLE_CSE_CX || null,
      providers: {
        googleNews: true,
        googleSuggest: true,
        wikipedia: true,
        duckDuckGo: true,
        hnAlgolia: true,
        mdn: true,
        stackOverflow: true,
        serper: !!process.env.SERPER_API_KEY,
        brave: !!process.env.BRAVE_API_KEY,
        searxng: !!process.env.SEARXNG_URL
      }
    }));
  }

  // Static File Serving
  let filePath = path.normalize(path.join(__dirname, url.pathname));
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    if (!url.pathname.endsWith('/')) {
      res.writeHead(302, { Location: url.pathname + '/' });
      return res.end();
    }
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Fia Browser running at http://${HOST}:${PORT}/\n`);
});
