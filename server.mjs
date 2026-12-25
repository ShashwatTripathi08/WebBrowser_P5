// ============================================================================
// Fia Browser — Live Integrated Search, Autocomplete, Config & Reader Backend
// Zero npm dependencies! Runs natively on Node.js 18+ / 22+.
// Start: npm start   (or node server.mjs)   →   http://127.0.0.1:4200/
//
// Search providers can be configured right inside Fia (Settings → Search),
// stored locally in .fia-config.json (gitignored), OR via env vars:
//   SERPER_API_KEY=...    (Real Google Search SERP JSON via serper.dev)
//   BRAVE_API_KEY=...     (Brave Search API organic web results)
//   SEARXNG_URL=...       (Your self-hosted SearXNG meta-search instance)
//   GOOGLE_CSE_CX=...     (Optional legacy Programmable Search Element ID)
// ============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4200);
const HOST = process.env.HOST || '127.0.0.1';
const CONFIG_PATH = path.join(__dirname, '.fia-config.json');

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

// Local persistent provider config (never committed to git)
function loadLocalConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch { /* ignore corrupt config */ }
  return {};
}

function saveLocalConfig(next) {
  const clean = {
    serperApiKey: String(next.serperApiKey || '').trim(),
    braveApiKey: String(next.braveApiKey || '').trim(),
    searxngUrl: String(next.searxngUrl || '').trim().replace(/\/$/, '')
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(clean, null, 2), { mode: 0o600 });
  return clean;
}

function activeKeys() {
  const local = loadLocalConfig();
  return {
    serperApiKey: process.env.SERPER_API_KEY || local.serperApiKey || '',
    braveApiKey: process.env.BRAVE_API_KEY || local.braveApiKey || '',
    searxngUrl: (process.env.SEARXNG_URL || local.searxngUrl || '').replace(/\/$/, '')
  };
}

function maskKey(k = '') {
  if (!k) return '';
  if (k.length <= 6) return '••••';
  return `••••${k.slice(-4)}`;
}

// Simple in-memory TTL cache for snappy instant re-queries
const cache = new Map();
function getCache(key) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  if (hit) cache.delete(key);
  return null;
}
function setCache(key, val, ttlMs = 120_000) {
  if (cache.size > 240) cache.clear();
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

function readBodyJson(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > limit) { req.destroy(); reject(new Error('Body too large')); }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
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

// Block SSRF against private/local networks inside /api/reader & /api/can-embed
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

// Instant Answer 1: Safe math calculator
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

// Instant Answer 2: Unit conversion (length, weight, temp, speed)
function tryUnitConvert(q = '') {
  const m = q.trim().match(/^(-?\d+(?:\.\d+)?)\s*(km|mi|mile|miles|m|cm|mm|ft|feet|foot|in|inch|inches|kg|g|lb|lbs|oz|c|f|k|°c|°f|kmh|km\/h|mph)\s+(?:to|in)\s+(km|mi|mile|miles|m|cm|mm|ft|feet|foot|in|inch|inches|kg|g|lb|lbs|oz|c|f|k|°c|°f|kmh|km\/h|mph)$/i);
  if (!m) return null;
  const val = Number(m[1]);
  const norm = (u) => u.toLowerCase().replace('°', '').replace('miles', 'mi').replace('mile', 'mi').replace('feet', 'ft').replace('foot', 'ft').replace('inches', 'in').replace('inch', 'in').replace('lbs', 'lb').replace('km/h', 'kmh');
  const from = norm(m[2]);
  const to = norm(m[3]);
  const length = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 };
  const weight = { g: 0.001, kg: 1, oz: 0.0283495, lb: 0.45359237 };
  const speed = { kmh: 1, mph: 1.609344 };
  let out = null;
  if (length[from] && length[to]) out = (val * length[from]) / length[to];
  else if (weight[from] && weight[to]) out = (val * weight[from]) / weight[to];
  else if (speed[from] && speed[to]) out = (val * speed[from]) / speed[to];
  else if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const c = from === 'c' ? val : from === 'f' ? (val - 32) * (5 / 9) : val - 273.15;
    out = to === 'c' ? c : to === 'f' ? c * (9 / 5) + 32 : c + 273.15;
  }
  if (out === null || !Number.isFinite(out)) return null;
  return {
    type: 'converter',
    expression: `${val} ${from.toUpperCase()}`,
    result: `${Number(out.toFixed(4)).toString()} ${to.toUpperCase()}`,
    note: 'Instant unit conversion'
  };
}

// Instant Answer 3: Live Currency Conversion (open.er-api.com)
async function tryCurrency(q = '') {
  const m = q.trim().match(/^(\d+(?:\.\d+)?)\s*([a-z]{3})\s+(?:to|in)\s+([a-z]{3})$/i);
  if (!m) return null;
  const amount = Number(m[1]);
  const from = m[2].toUpperCase();
  const to = m[3].toUpperCase();
  if (from === to) return null;
  try {
    const cacheKey = `fx:${from}`;
    let rates = getCache(cacheKey);
    if (!rates) {
      const data = await fetchJson(`https://open.er-api.com/v6/latest/${from}`, {}, 4500);
      if (data?.result !== 'success' || !data?.rates) return null;
      rates = data.rates;
      setCache(cacheKey, rates, 30 * 60_000);
    }
    if (!rates[to]) return null;
    const converted = amount * rates[to];
    return {
      type: 'converter',
      expression: `${amount.toLocaleString('en-IN')} ${from}`,
      result: `${converted.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${to}`,
      note: `1 ${from} = ${rates[to].toFixed(4)} ${to} · Live FX rate`
    };
  } catch {
    return null;
  }
}

// Instant Answer 4: Dictionary lookup (api.dictionaryapi.dev)
async function tryDictionary(q = '') {
  const m = q.trim().match(/^(?:define|meaning\s+of|what\s+(?:does|is\s+the\s+meaning\s+of))\s+([a-zA-Z-]{2,32})(?:\s+mean)?\??$/i);
  if (!m) return null;
  const word = m[1].toLowerCase();
  try {
    const data = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {}, 4500);
    const entry = Array.isArray(data) ? data[0] : null;
    if (!entry?.meanings?.length) return null;
    const meaning = entry.meanings[0];
    const def = meaning.definitions?.[0];
    if (!def?.definition) return null;
    return {
      type: 'dictionary',
      word: entry.word || word,
      phonetic: entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || '',
      partOfSpeech: meaning.partOfSpeech || '',
      definition: def.definition,
      example: def.example || ''
    };
  } catch {
    return null;
  }
}

// Instant Answer 5: Live Weather (wttr.in single-hop JSON API)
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
function parseGoogleNewsRss(xml = '', limit = 14) {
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
        snippet: desc && desc.length > 24 && !desc.includes(title) ? desc.slice(0, 210) : `Latest coverage from ${source || 'Google News'}.`,
        pubDate: pubDate ? new Date(pubDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '',
        favicon: faviconFor(link),
        source: 'Google News'
      });
    }
    if (items.length >= limit) break;
  }
  return items;
}

// Real Live API Providers (Google via Serper, Brave Search, SearXNG)
async function searchPrimaryProvider(q, tab = 'all', preferredEngine = 'auto') {
  const { serperApiKey, braveApiKey, searxngUrl } = activeKeys();

  const trySerper = async () => {
    if (!serperApiKey) return null;
    const endpoint = tab === 'images'
      ? 'https://google.serper.dev/images'
      : tab === 'news'
        ? 'https://google.serper.dev/news'
        : 'https://google.serper.dev/search';
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'X-API-KEY': serperApiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, gl: 'in', hl: 'en', num: 10 }),
      signal: AbortSignal.timeout(7000)
    });
    if (!r.ok) throw new Error(`Serper HTTP ${r.status}`);
    const data = await r.json();

    const knowledge = data.knowledgeGraph ? {
      title: data.knowledgeGraph.title || q,
      subtitle: data.knowledgeGraph.type || 'Google Knowledge Graph',
      summary: data.knowledgeGraph.description || '',
      url: data.knowledgeGraph.website || data.knowledgeGraph.descriptionLink || '',
      source: 'Google',
      image: data.knowledgeGraph.imageUrl || null,
      attributes: data.knowledgeGraph.attributes || null
    } : null;

    const answerBox = data.answerBox ? {
      title: data.answerBox.title || '',
      answer: data.answerBox.answer || data.answerBox.snippet || (Array.isArray(data.answerBox.snippetHighlighted) ? data.answerBox.snippetHighlighted.join(' · ') : ''),
      url: data.answerBox.link || '',
      source: safeDomain(data.answerBox.link || '') || 'Google Featured Answer'
    } : null;

    const web = (data.organic || []).map((o) => ({
      title: o.title,
      url: o.link,
      domain: safeDomain(o.link),
      snippet: o.snippet || '',
      pubDate: o.date || '',
      favicon: faviconFor(o.link),
      source: 'Google',
      sitelinks: Array.isArray(o.sitelinks) ? o.sitelinks.slice(0, 4).map((s) => ({ title: s.title, url: s.link })) : null
    }));

    const news = (data.news || []).map((n) => ({
      title: n.title,
      url: n.link,
      domain: n.source || safeDomain(n.link),
      snippet: n.snippet || '',
      pubDate: n.date || '',
      thumb: n.imageUrl || null,
      favicon: faviconFor(n.link),
      source: 'Google News'
    }));

    const images = (data.images || []).map((img) => ({
      title: img.title || q,
      image: img.imageUrl || img.thumbnailUrl,
      url: img.link || img.imageUrl,
      domain: img.source || safeDomain(img.link || '')
    })).filter((i) => i.image);

    const peopleAlsoAsk = (data.peopleAlsoAsk || []).slice(0, 5).map((p) => ({
      question: p.question,
      snippet: p.snippet || '',
      title: p.title || '',
      url: p.link || ''
    }));

    return {
      provider: 'Google Search (Live)',
      mode: 'live-api',
      web,
      news,
      images,
      knowledge,
      answerBox: answerBox?.answer ? answerBox : null,
      peopleAlsoAsk,
      related: (data.relatedSearches || []).map((s) => s.query)
    };
  };

  const tryBrave = async () => {
    if (!braveApiKey) return null;
    const data = await fetchJson(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=12`,
      { 'X-Subscription-Token': braveApiKey, Accept: 'application/json' }
    );
    return {
      provider: 'Brave Search (Live)',
      mode: 'live-api',
      web: (data.web?.results || []).map((o) => ({
        title: o.title,
        url: o.url,
        domain: safeDomain(o.url),
        snippet: decodeXmlEntities(o.description || ''),
        pubDate: o.age || '',
        favicon: faviconFor(o.url),
        source: 'Brave'
      })),
      news: [],
      images: [],
      knowledge: null,
      answerBox: null,
      peopleAlsoAsk: [],
      related: []
    };
  };

  const trySearxng = async () => {
    if (!searxngUrl) return null;
    const data = await fetchJson(`${searxngUrl}/search?q=${encodeURIComponent(q)}&format=json`);
    return {
      provider: 'SearXNG (Live)',
      mode: 'live-api',
      web: (data.results || []).slice(0, 14).map((o) => ({
        title: o.title,
        url: o.url,
        domain: safeDomain(o.url),
        snippet: decodeXmlEntities(o.content || ''),
        favicon: faviconFor(o.url),
        source: o.engine || 'SearXNG'
      })),
      news: [],
      images: [],
      knowledge: null,
      answerBox: null,
      peopleAlsoAsk: [],
      related: data.suggestions || []
    };
  };

  const order = preferredEngine === 'brave'
    ? [tryBrave, trySerper, trySearxng]
    : preferredEngine === 'searxng'
      ? [trySearxng, trySerper, tryBrave]
      : [trySerper, tryBrave, trySearxng];

  for (const fn of order) {
    try {
      const res = await fn();
      if (res && (res.web?.length || res.news?.length || res.images?.length)) return res;
    } catch { /* fall through to next provider */ }
  }
  return null;
}

// Unified Live Federated Search Handler (/api/search?q=...&tab=all|news|images|dev&engine=...)
async function handleSearch(q, tab = 'all', enginePref = 'fia') {
  const { serperApiKey, braveApiKey, searxngUrl } = activeKeys();
  const key = `s:${tab}:${enginePref}:${serperApiKey ? 'S' : ''}${braveApiKey ? 'B' : ''}${searxngUrl ? 'X' : ''}:${q.toLowerCase()}`;
  const cached = getCache(key);
  if (cached) return cached;

  const t0 = Date.now();
  const [primary, wikiRes, ddgRes, newsRes, hnRes, mdnRes, seRes, ghRes, suggestRes, calc, unit, fx, dict, weather] =
    await Promise.allSettled([
      searchPrimaryProvider(q, tab, enginePref),
      fetchJson(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=pageimages|extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=520&format=json&origin=*`),
      fetchJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`),
      fetchText(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`),
      fetchJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=6`),
      fetchJson(`https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(q)}&size=5`),
      fetchJson(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(q)}&site=stackoverflow&pagesize=5`),
      fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=4`, { Accept: 'application/vnd.github+json' }),
      fetchJson(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`),
      Promise.resolve(tryCalculate(q)),
      Promise.resolve(tryUnitConvert(q)),
      tryCurrency(q),
      tryDictionary(q),
      tryWeather(q)
    ]);

  const opt = primary.status === 'fulfilled' ? primary.value : null;
  const wikiPages = wikiRes.status === 'fulfilled'
    ? Object.values(wikiRes.value?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99))
    : [];
  const topWiki = wikiPages[0];
  const ddg = ddgRes.status === 'fulfilled' ? ddgRes.value : {};

  // Knowledge Panel: live Google Knowledge Graph takes priority, then DDG, then Wikipedia
  let knowledge = opt?.knowledge || null;
  if (!knowledge) {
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
  }

  const instant =
    calc.value ||
    unit.value ||
    (fx.status === 'fulfilled' ? fx.value : null) ||
    (dict.status === 'fulfilled' ? dict.value : null) ||
    (weather.status === 'fulfilled' ? weather.value : null) ||
    null;

  // Web results: if live API returned organic Google/Brave/SearXNG results, use them cleanly!
  const web = [];
  const seen = new Set();
  const pushWeb = (item) => {
    if (!item?.url || seen.has(item.url)) return;
    seen.add(item.url);
    web.push(item);
  };

  const news = opt?.news?.length
    ? opt.news
    : (newsRes.status === 'fulfilled' ? parseGoogleNewsRss(newsRes.value, 14) : []);

  const hnHits = hnRes.status === 'fulfilled' ? (hnRes.value?.hits || []).filter((h) => h.url && h.title) : [];
  const ghItems = ghRes.status === 'fulfilled' ? (ghRes.value?.items || []) : [];

  if (opt?.web?.length) {
    opt.web.forEach(pushWeb);
  } else {
    // Free federated blend — interleave real Google News, Web/HN, DDG, Wikipedia, GitHub
    // instead of dumping 5 Wikipedia articles on top!
    news.slice(0, 4).forEach((n) => pushWeb({ ...n, readable: true }));
    if (topWiki) {
      const url = topWiki.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent((topWiki.title || '').replace(/ /g, '_'))}`;
      pushWeb({
        title: topWiki.title,
        url,
        domain: 'en.wikipedia.org',
        snippet: topWiki.extract || 'Read the full encyclopedia entry inside Fia Reader.',
        favicon: faviconFor(url),
        thumb: topWiki.thumbnail?.source || null,
        source: 'Wikipedia',
        readable: true
      });
    }
    hnHits.slice(0, 4).forEach((h) => pushWeb({
      title: h.title,
      url: h.url,
      domain: safeDomain(h.url),
      snippet: `Web discussion · ${h.points || 0} points · ${h.num_comments || 0} comments — ${safeDomain(h.url)}.`,
      favicon: faviconFor(h.url),
      source: 'Web / HN',
      readable: true
    }));
    (ddg?.RelatedTopics || []).slice(0, 4).forEach((rt) => {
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
    ghItems.slice(0, 2).forEach((repo) => pushWeb({
      title: repo.full_name,
      url: repo.html_url,
      domain: 'github.com',
      snippet: `${repo.description || 'Open-source repository'} · ${repo.stargazers_count?.toLocaleString() || 0} stars${repo.language ? ` · ${repo.language}` : ''}`,
      favicon: faviconFor(repo.html_url),
      source: 'GitHub',
      readable: true
    }));
    wikiPages.slice(1, 3).forEach((p) => {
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
    news.slice(4, 7).forEach((n) => pushWeb({ ...n, readable: true }));
  }

  // Dev / Docs tab (MDN + GitHub + StackOverflow + HN)
  const dev = [];
  (mdnRes.status === 'fulfilled' ? (mdnRes.value?.documents || []) : []).forEach((d) => {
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
  ghItems.forEach((repo) => {
    dev.push({
      title: repo.full_name,
      url: repo.html_url,
      domain: 'github.com',
      snippet: `${repo.description || 'Open-source repository'} · ${repo.stargazers_count?.toLocaleString() || 0} stars${repo.language ? ` · ${repo.language}` : ''}`,
      favicon: faviconFor(repo.html_url),
      source: 'GitHub',
      readable: true
    });
  });
  (seRes.status === 'fulfilled' ? (seRes.value?.items || []) : []).forEach((s) => {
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
  hnHits.slice(0, 4).forEach((h) => {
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

  // Images tab
  const images = opt?.images?.length
    ? opt.images
    : wikiPages.filter((p) => p.thumbnail?.source).map((p) => ({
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
    requestedEngine: enginePref,
    mode: opt?.mode || 'free-federated',
    engine: opt?.provider || 'Fia Free Live Search (Google News + Instant Facts + Wiki + Web)',
    hasLiveKey: !!(serperApiKey || braveApiKey || searxngUrl),
    elapsedMs: Date.now() - t0,
    instant,
    answerBox: opt?.answerBox || null,
    knowledge,
    peopleAlsoAsk: opt?.peopleAlsoAsk || [],
    web: web.slice(0, 14),
    news,
    images,
    dev,
    related: related.slice(0, 8),
    externalUrls: {
      google: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      ddg: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
      perplexity: `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    }
  };
  setCache(key, payload, 120_000);
  return payload;
}

// Check whether a public URL allows web iframe embedding (X-Frame-Options / CSP frame-ancestors)
async function checkCanEmbed(rawUrl) {
  if (!isSafePublicUrl(rawUrl)) return { embeddable: false, reason: 'Private or unsupported URL.' };
  const key = `emb:${rawUrl}`;
  const hit = getCache(key);
  if (hit) return hit;

  try {
    let r = await fetch(rawUrl, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(4500)
    });
    if (r.status === 405 || r.status === 403) {
      r = await fetch(rawUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'User-Agent': UA, Range: 'bytes=0-1024' },
        signal: AbortSignal.timeout(4500)
      });
    }
    const xfo = (r.headers.get('x-frame-options') || '').toLowerCase();
    const csp = (r.headers.get('content-security-policy') || '').toLowerCase();
    const blockedByXfo = /deny|sameorigin/.test(xfo);
    let blockedByCsp = false;
    const fa = csp.match(/frame-ancestors\s+([^;]+)/);
    if (fa) {
      const val = fa[1].trim();
      if (!val.includes('*') && (val.includes("'none'") || val.includes("'self'") || !val.includes('http://localhost'))) {
        blockedByCsp = true;
      }
    }
    const out = {
      embeddable: !blockedByXfo && !blockedByCsp,
      status: r.status,
      reason: blockedByXfo
        ? `Blocked by X-Frame-Options: ${xfo}`
        : blockedByCsp
          ? 'Blocked by Content-Security-Policy frame-ancestors'
          : null
    };
    setCache(key, out, 300_000);
    return out;
  } catch (err) {
    return { embeddable: false, reason: `Header check failed (${err.message}).` };
  }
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

    const cleaned = html
      .replace(/<(script|style|noscript|svg|nav|header|footer|aside|iframe|form)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    const paragraphs = [];
    for (const m of cleaned.matchAll(/<(p|h2|h3|li)[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const tag = m[1].toLowerCase();
      const text = decodeXmlEntities(m[2]);
      if (text.length < (tag === 'p' ? 42 : 12)) continue;
      if (/cookie|privacy policy|sign in|subscribe to our/i.test(text) && text.length < 130) continue;
      paragraphs.push(tag === 'h2' || tag === 'h3' ? `## ${text}` : text);
      if (paragraphs.length >= 28) break;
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

function publicConfigPayload() {
  const keys = activeKeys();
  return {
    googleCseCx: process.env.GOOGLE_CSE_CX || null,
    providers: {
      googleNews: true,
      googleSuggest: true,
      dictionary: true,
      currency: true,
      unitConvert: true,
      weather: true,
      github: true,
      wikipedia: true,
      duckDuckGo: true,
      hnAlgolia: true,
      mdn: true,
      stackOverflow: true,
      serper: !!keys.serperApiKey,
      brave: !!keys.braveApiKey,
      searxng: !!keys.searxngUrl
    },
    masked: {
      serperApiKey: maskKey(keys.serperApiKey),
      braveApiKey: maskKey(keys.braveApiKey),
      searxngUrl: keys.searxngUrl || ''
    }
  };
}

// HTTP Server Router
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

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
    const eng = url.searchParams.get('engine') || 'fia';
    if (!q) {
      res.writeHead(400, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ error: 'Missing query parameter q' }));
    }
    const payload = await handleSearch(q, tab, eng);
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(payload));
  }

  if (url.pathname === '/api/reader') {
    const target = url.searchParams.get('url') || '';
    const payload = await handleReader(target);
    res.writeHead(payload.ok ? 200 : 502, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(payload));
  }

  if (url.pathname === '/api/can-embed') {
    const target = url.searchParams.get('url') || '';
    const payload = await checkCanEmbed(target);
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(payload));
  }

  if (url.pathname === '/api/config' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': MIME['.json'] });
    return res.end(JSON.stringify(publicConfigPayload()));
  }

  if (url.pathname === '/api/config' && req.method === 'POST') {
    try {
      const body = await readBodyJson(req);
      const current = loadLocalConfig();
      const next = {
        serperApiKey: body.clearSerper ? '' : (body.serperApiKey !== undefined && body.serperApiKey !== '' ? body.serperApiKey : current.serperApiKey),
        braveApiKey: body.clearBrave ? '' : (body.braveApiKey !== undefined && body.braveApiKey !== '' ? body.braveApiKey : current.braveApiKey),
        searxngUrl: body.clearSearxng ? '' : (body.searxngUrl !== undefined ? body.searxngUrl : current.searxngUrl)
      };
      saveLocalConfig(next);
      cache.clear();
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: true, ...publicConfigPayload() }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  }

  if (url.pathname === '/api/config/test' && req.method === 'POST') {
    try {
      const resData = await searchPrimaryProvider('apple liquid glass', 'all', 'auto');
      if (!resData) {
        res.writeHead(200, { 'Content-Type': MIME['.json'] });
        return res.end(JSON.stringify({ ok: false, error: 'No live search key configured or provider returned empty results.' }));
      }
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: true, provider: resData.provider, count: resData.web?.length || 0 }));
    } catch (err) {
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: false, error: err.message }));
    }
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
  const keys = activeKeys();
  const mode = keys.serperApiKey ? 'Google Search (Serper)' : keys.braveApiKey ? 'Brave Search' : keys.searxngUrl ? 'SearXNG' : 'Free Live Federated (configure Google key in Settings -> Search)';
  console.log(`\n  Fia Browser running at http://${HOST}:${PORT}/`);
  console.log(`  Search mode: ${mode}\n`);
});
