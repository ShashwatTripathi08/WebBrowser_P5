/* ==========================================================================
   Vela Editorial Views & Live Wikipedia Reader
   Learning note: Public REST APIs that send CORS headers (like Wikipedia's)
   let a pure HTML/JS web app fetch real, live internet knowledge directly
   from the browser without needing a custom backend server!
   ========================================================================== */

import { ICONS, LEARNING_CARDS } from './data.js';
import { getDomainLabel } from './router.js';

const wikiCache = new Map();

/** Escape HTML safely so untrusted strings never cause XSS */
export function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Fetch live Wikipedia summary (with graceful offline fallback) */
export async function fetchWikiSummary(topicRaw) {
  const topic = decodeURIComponent(topicRaw || 'Web browser').trim();
  const cacheKey = topic.toLowerCase();
  if (wikiCache.has(cacheKey)) return wikiCache.get(cacheKey);

  try {
    // First search for the best matching article title
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&origin=*&limit=5&search=${encodeURIComponent(topic)}`;
    const sRes = await fetch(searchUrl);
    if (!sRes.ok) throw new Error('Search failed');
    const sData = await sRes.json();
    const bestTitle = (sData[1] && sData[1][0]) || topic;
    const related = (sData[1] || []).slice(1, 5);

    const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(bestTitle.replaceAll(' ', '_'))}`;
    const res = await fetch(sumUrl);
    if (!res.ok) throw new Error('Summary failed');
    const data = await res.json();

    const result = {
      ok: true,
      title: data.title || bestTitle,
      description: data.description || 'Live Editorial Reader Summary',
      extract: data.extract || 'Open this article on Wikipedia to read the full text.',
      thumbnail: data.thumbnail ? data.thumbnail.source : null,
      sourceUrl: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(bestTitle)}`,
      related
    };
    wikiCache.set(cacheKey, result);
    return result;
  } catch {
    return getOfflineFallback(topic);
  }
}

function getOfflineFallback(topic) {
  const lower = topic.toLowerCase();
  if (lower.includes('browser')) {
    return {
      ok: false,
      title: 'Web browser',
      description: 'Saved Reader Snapshot (offline fallback)',
      extract: 'A web browser is an application for accessing websites. When you request a page, the browser uses DNS to locate the server, establishes a secure TLS connection, downloads HTML/CSS/JavaScript, and paints pixels via a rendering engine such as Blink (Chrome/Dia), Gecko (Firefox/Zen), or WebKit (Safari & every iOS browser).',
      sourceUrl: 'https://en.wikipedia.org/wiki/Web_browser',
      related: ['WebKit', 'Progressive web app', 'Typography', 'Hypertext']
    };
  }
  if (lower.includes('typography')) {
    return {
      ok: false,
      title: 'Editorial Typography',
      description: 'Saved Reader Snapshot (offline fallback)',
      extract: 'Typography arranges type to make written language legible and emotionally calm. Modern editorial browsers like Dia and The Browser Company pair high-contrast serif display headings with clean grotesque sans-serif UI text and generous whitespace so reading feels like turning a magazine page.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Typography',
      related: ['Web browser', 'Serif', 'Whitespace', 'Grid']
    };
  }
  if (lower.includes('webkit')) {
    return {
      ok: false,
      title: 'WebKit',
      description: 'Saved Reader Snapshot (offline fallback)',
      extract: 'WebKit is the open-source browser rendering engine created by Apple for Safari. On iOS and iPadOS, third-party browsers typically run inside WKWebView, which renders web content with native Apple performance, gestures, and system privacy controls.',
      sourceUrl: 'https://en.wikipedia.org/wiki/WebKit',
      related: ['Web browser', 'Safari', 'HTML5', 'JavaScriptCore']
    };
  }
  return {
    ok: false,
    title: topic,
    description: 'Reader Preview',
    extract: `Could not reach Wikipedia live from this environment for "${topic}". You can open the live search externally or try one of the cached topics below.`,
    sourceUrl: `https://duckduckgo.com/?q=${encodeURIComponent(topic)}`,
    related: ['Web browser', 'Typography', 'WebKit']
  };
}

/** Render the calm New Tab quartz sanctuary */
export function renderNewTabHTML(space, appearance, prefs = {}) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  const showClock = prefs.showClock !== false;
  return `
    <div class="newtab-view quartz-stage" data-quartz-stage>
      <div class="quartz-texture" aria-hidden="true"></div>
      <div class="quartz-sheen" aria-hidden="true"></div>
      <div class="quartz-grain" aria-hidden="true"></div>
      <div class="newtab-content">
        ${showClock ? `<div class="newtab-clock">${escapeHtml(dateStr)} · ${escapeHtml(timeStr)} · ${escapeHtml(space.name)}</div>` : ''}
        <form class="newtab-search-box" data-newtab-form>
          <span style="color:var(--ink-tertiary);display:inline-flex">${ICONS.search}</span>
          <input type="text" placeholder="Ask anything, search !w, or enter a URL…" aria-label="Search or enter URL" autocomplete="off" />
          <button type="submit" class="pill-btn is-solid" style="height:34px;padding:0 14px">Go</button>
        </form>
        <div class="newtab-chips">
          <button class="quiet-chip" data-open-url="vela://brief" data-open-title="The Morning Brief">${ICONS.sun} Morning Brief</button>
          <button class="quiet-chip" data-open-url="vela://wiki/Web_browser" data-open-title="How Web Browsers Work">${ICONS.book} How Browsers Work</button>
          <button class="quiet-chip" data-open-url="vela://notes" data-open-title="Scratchpad & Ideas">${ICONS.note} Quick Note</button>
          <button class="quiet-chip" data-open-url="vela://learn" data-open-title="How Vela Works">${ICONS.spark} Learn Mode</button>
        </div>
      </div>
    </div>
  `;
}

/** Render Dia-inspired Morning Brief editorial page with matching quartz hero */
export function renderMorningBriefHTML(appearance) {
  const day = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return `
    <div class="editorial-wrap selectable">
      <div class="brief-hero quartz-stage" data-quartz-stage>
        <div class="quartz-texture" aria-hidden="true"></div>
        <div class="quartz-sheen" aria-hidden="true"></div>
        <div class="quartz-grain" aria-hidden="true"></div>
        <span class="brief-hero-label">Vela Daily Digest · ${escapeHtml(day)}</span>
      </div>
      <div class="editorial-kicker">01 · Your Calm Start</div>
      <h1 class="editorial-title">The Morning Brief</h1>
      <p class="editorial-lead">
        Inspired by Dia’s quiet editorial digests and Arc’s zero-clutter Spaces. Open a link in <strong>Peek</strong> to glance without losing your place, or summon the <strong>Split Pane</strong> to read and take notes side by side.
      </p>
      <div class="brief-grid">
        <button class="brief-card" data-peek-url="vela://wiki/Web_browser" data-peek-title="How Web Browsers Work">
          <span class="brief-card-num">01 / READER</span>
          <h3>Inside a Browser Engine</h3>
          <p>How URLs turn into DNS lookups, DOM trees, CSS layouts, and 60fps pixels on iPad and mobile.</p>
        </button>
        <button class="brief-card" data-peek-url="vela://wiki/Typography" data-peek-title="Editorial Typography">
          <span class="brief-card-num">02 / CRAFT</span>
          <h3>Why Serif + Sand Feels Calm</h3>
          <p>The typographic secret shared by Dia, Arc, Zen Browser, and The Browser Company.</p>
        </button>
        <button class="brief-card" data-open-url="vela://learn" data-open-title="How Vela Works">
          <span class="brief-card-num">03 / BUILD</span>
          <h3>How Vela Was Engineered</h3>
          <p>Explore every layer behind this browser shell — state, routing, grain textures, and PWA offline caching.</p>
        </button>
        <button class="brief-card" data-open-url="https://www.openstreetmap.org/export/embed.html?bbox=72.77%2C18.89%2C72.98%2C19.12&layer=mapnik" data-open-title="OpenStreetMap">
          <span class="brief-card-num">04 / LIVE WEB</span>
          <h3>Interactive Live Map</h3>
          <p>Test a real third-party web page running directly inside Vela’s sandboxed browser viewport.</p>
        </button>
      </div>
    </div>
  `;
}

/** Render the "How Vela Works" interactive learning gallery */
export function renderLearnViewHTML() {
  const cards = LEARNING_CARDS.map(
    (c) => `
      <div class="learn-card">
        <div class="editorial-kicker" style="margin:0">${escapeHtml(c.num)}</div>
        <h3 style="font-family:var(--font-serif);font-size:20px;font-weight:500;margin:0">${escapeHtml(c.title)}</h3>
        <p style="font-size:13px;color:var(--ink-secondary);margin:2px 0 6px;line-height:1.55">${escapeHtml(c.summary)}</p>
        <div><code>${escapeHtml(c.code)}</code></div>
      </div>
    `
  ).join('');

  return `
    <div class="editorial-wrap selectable">
      <div class="editorial-kicker">Interactive Architecture Guide</div>
      <h1 class="editorial-title">How Vela works under the hood</h1>
      <p class="editorial-lead">
        Built with clean, readable HTML, CSS, and JavaScript — zero black-box frameworks. Open the repository files alongside this view to learn every concept firsthand.
      </p>
      <div class="brief-grid">${cards}</div>
    </div>
  `;
}

/** Render an honest, elegant card for websites that block iframe embedding */
export function renderExternalBlockedHTML(url, title) {
  const domain = getDomainLabel(url);
  return `
    <div class="external-card">
      <div class="external-icon">${ICONS.external}</div>
      <h2>${escapeHtml(title || domain)}</h2>
      <p>
        <strong>${escapeHtml(domain)}</strong> sends <code class="mono" style="font-size:11.5px;padding:2px 5px;border-radius:4px;background:var(--bg-muted)">X-Frame-Options: DENY</code> for clickjacking security, so web-based browser shells cannot embed it directly in an iframe.
      </p>
      <p style="font-size:12px;color:var(--ink-tertiary)">
        Tip: In a native iPad/iOS Capacitor or Swift <code>WKWebView</code> build (Phase 2), every site loads natively!
      </p>
      <div class="external-actions">
        <a class="pill-btn is-solid" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
          ${ICONS.external} Open in New Tab
        </a>
        <button class="pill-btn" data-peek-url="vela://wiki/${encodeURIComponent(domain.split('.')[0])}" data-peek-title="${escapeHtml(domain)}">
          ${ICONS.book} Read Summary
        </button>
        <button class="pill-btn" data-copy-clean="${escapeHtml(url)}">
          ${ICONS.copy} Clean Link
        </button>
      </div>
    </div>
  `;
}

/** Render live Reader article with active Boost styling */
export function renderWikiArticleHTML(article, boost = {}) {
  const fontMap = {
    serif: 'var(--font-serif)',
    sans: 'var(--font-sans)',
    mono: 'var(--font-mono)'
  };
  const tintClass = boost.tint && boost.tint !== 'paper' ? `boost-${boost.tint}` : '';
  const styleAttr = `--boost-font:${fontMap[boost.font] || fontMap.sans};--boost-scale:${boost.scale || 16}px`;
  const relatedHtml = (article.related || [])
    .map(
      (r) =>
        `<button class="quiet-chip" data-peek-url="vela://wiki/${encodeURIComponent(r)}" data-peek-title="${escapeHtml(r)}">${ICONS.eye} ${escapeHtml(r)}</button>`
    )
    .join('');

  return `
    <article class="reader-article selectable ${tintClass}" style="${styleAttr}">
      <div class="editorial-kicker">${escapeHtml(article.ok ? 'Live Wikipedia Reader' : article.description)}</div>
      <h1 class="editorial-title">${escapeHtml(article.title)}</h1>
      <p style="font-size:0.88em;color:var(--ink-secondary);margin-top:-6px">${escapeHtml(article.description)}</p>
      ${article.thumbnail ? `<img class="reader-thumb" src="${escapeHtml(article.thumbnail)}" alt="${escapeHtml(article.title)}" />` : ''}
      <p>${escapeHtml(article.extract)}</p>
      <div class="external-actions" style="justify-content:flex-start;margin-top:20px">
        <a class="pill-btn" href="${escapeHtml(article.sourceUrl)}" target="_blank" rel="noopener noreferrer">
          ${ICONS.external} Full Article
        </a>
        <button class="pill-btn" data-ask-context="${escapeHtml(article.title)}">
          ${ICONS.spark} Summarize in Chat
        </button>
        <button class="pill-btn" data-open-boost="vela://wiki">
          ${ICONS.wand} Boost Style
        </button>
      </div>
      ${relatedHtml ? `<div class="reader-related">${relatedHtml}</div>` : ''}
    </article>
  `;
}
