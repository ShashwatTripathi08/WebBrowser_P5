// ==========================================================================
// Fia — Integrated Live Search Results Page (fia://search?q=...&tab=...&engine=...)
// Supports real Google (via Serper), Brave, SearXNG, AND Free Live Federated
// search with Instant Answers (Calc, Units, FX, Dictionary, Weather),
// Featured Answer Box, People Also Ask, Knowledge Graph, News, Images & Dev.
// ==========================================================================

import { icon } from '../icons.js';
import { escapeHtml, debounce, faviconFor } from '../utils.js';
import { fetchSearch, fetchSuggestions } from '../api.js';

function renderInstant(instant) {
  if (!instant) return '';
  if (instant.type === 'calculator') {
    return `
      <div class="serp-instant serp-calc glass-surface anim-rise">
        <div class="serp-instant-meta">${icon('sparkle', 14)} Calculator</div>
        <div class="serp-calc-expr">${escapeHtml(instant.expression)} =</div>
        <div class="serp-calc-row">
          <div class="serp-calc-val">${escapeHtml(instant.result)}</div>
          <button class="btn-soft" data-copy="${escapeHtml(instant.result)}">${icon('copy', 14)} Copy</button>
        </div>
      </div>
    `;
  }
  if (instant.type === 'converter') {
    return `
      <div class="serp-instant serp-calc glass-surface anim-rise">
        <div class="serp-instant-meta">${icon('refresh', 14)} ${escapeHtml(instant.note || 'Conversion')}</div>
        <div class="serp-calc-expr">${escapeHtml(instant.expression)} =</div>
        <div class="serp-calc-row">
          <div class="serp-calc-val">${escapeHtml(instant.result)}</div>
          <button class="btn-soft" data-copy="${escapeHtml(instant.result)}">${icon('copy', 14)} Copy</button>
        </div>
      </div>
    `;
  }
  if (instant.type === 'dictionary') {
    return `
      <div class="serp-instant serp-dict glass-surface anim-rise">
        <div class="serp-instant-meta">${icon('book', 14)} Dictionary${instant.partOfSpeech ? ` · ${escapeHtml(instant.partOfSpeech)}` : ''}</div>
        <div class="serp-dict-head">
          <strong class="serp-dict-word">${escapeHtml(instant.word)}</strong>
          ${instant.phonetic ? `<span class="serp-dict-phonetic">${escapeHtml(instant.phonetic)}</span>` : ''}
        </div>
        <p class="serp-dict-def">${escapeHtml(instant.definition)}</p>
        ${instant.example ? `<p class="serp-dict-ex">“${escapeHtml(instant.example)}”</p>` : ''}
      </div>
    `;
  }
  if (instant.type === 'weather') {
    return `
      <div class="serp-instant serp-weather glass-surface anim-rise">
        <div class="serp-weather-top">
          <div>
            <div class="serp-instant-meta">${icon('sun', 14)} Live Weather</div>
            <div class="serp-weather-city">${escapeHtml(instant.city)}</div>
          </div>
          <div class="serp-weather-temp">${instant.temp}°<span>C</span></div>
        </div>
        <div class="serp-weather-bottom">
          <span class="serp-weather-cond">${escapeHtml(instant.condition)}</span>
          <span class="serp-weather-stat">H ${instant.high}° · L ${instant.low}°</span>
          ${instant.humidity != null ? `<span class="serp-weather-stat">${icon('droplet', 13)} ${instant.humidity}%</span>` : ''}
          <span class="serp-weather-stat">${icon('wind', 13)} ${instant.wind} km/h</span>
        </div>
      </div>
    `;
  }
  return '';
}

function renderAnswerBox(box) {
  if (!box?.answer) return '';
  return `
    <div class="serp-answer-box glass-surface anim-rise">
      <div class="serp-instant-meta">${icon('bolt', 13)} ${escapeHtml(box.source || 'Direct Answer')}</div>
      <div class="serp-answer-val">${escapeHtml(box.answer)}</div>
      ${box.title ? `<div class="serp-answer-title">${escapeHtml(box.title)}</div>` : ''}
      ${box.url ? `<button class="serp-act" style="margin-top:8px" data-open-reader="${escapeHtml(box.url)}">${icon('book', 13)} Read source</button>` : ''}
    </div>
  `;
}

function renderPeopleAlsoAsk(items = []) {
  if (!items.length) return '';
  return `
    <section class="serp-paa glass-surface anim-rise">
      <h3 class="serp-paa-head">People also ask</h3>
      ${items.map((p) => `
        <details class="serp-paa-item">
          <summary>${escapeHtml(p.question)}</summary>
          <div class="serp-paa-body">
            <p>${escapeHtml(p.snippet || '')}</p>
            ${p.url ? `<button class="serp-act" data-open-reader="${escapeHtml(p.url)}">${icon('book', 13)} ${escapeHtml(p.title || 'Read more')}</button>` : ''}
          </div>
        </details>
      `).join('')}
    </section>
  `;
}

function renderKnowledgePanel(k) {
  if (!k) return '';
  const attrs = k.attributes && typeof k.attributes === 'object'
    ? Object.entries(k.attributes).slice(0, 6)
    : [];
  return `
    <aside class="serp-knowledge glass-surface anim-rise" style="--d:70ms">
      ${k.image ? `<div class="kp-media"><img src="${escapeHtml(k.image)}" alt="${escapeHtml(k.title)}" loading="lazy" onerror="this.parentElement.remove()"/></div>` : ''}
      <div class="kp-body">
        <div class="kp-eyebrow">${escapeHtml(k.source || 'Overview')}${k.subtitle ? ` · ${escapeHtml(k.subtitle)}` : ''}</div>
        <h2 class="kp-title">${escapeHtml(k.title)}</h2>
        ${k.summary ? `<p class="kp-summary">${escapeHtml(k.summary)}</p>` : ''}
        ${attrs.length ? `
          <dl class="kp-attrs">
            ${attrs.map(([label, val]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(val))}</dd></div>`).join('')}
          </dl>
        ` : ''}
        ${k.url ? `
          <div class="kp-actions">
            <button class="btn-primary-soft" data-open-reader="${escapeHtml(k.url)}">${icon('book', 14)} Read in Fia</button>
            <button class="btn-ghost" data-peek-url="${escapeHtml(k.url)}">${icon('eye', 14)} Peek</button>
          </div>
        ` : ''}
      </div>
    </aside>
  `;
}

function renderConnectBanner(data, requestedEngine) {
  if (data.mode === 'live-api') {
    return `
      <div class="serp-mode-bar is-live">
        <span>${icon('check', 13)} <strong>${escapeHtml(data.engine)}</strong> · ${data.elapsedMs}ms</span>
        <button class="serp-mode-link" data-open-settings="search">Manage</button>
      </div>
    `;
  }
  const wantsGoogle = requestedEngine === 'google';
  return `
    <div class="serp-connect-banner glass-surface ${wantsGoogle ? 'is-emphasis' : ''}">
      <div class="serp-connect-text">
        <strong>${wantsGoogle ? 'In-app Google results need a free API key' : 'Free Live Mode (News · Facts · Wiki · GitHub · HN)'}</strong>
        <span>
          ${wantsGoogle
            ? 'Browsers block raw google.com inside web iframes. Paste a free Serper.dev key (2,500 Google searches) to see real Google results natively inside Fia — never leaving the app.'
            : 'Showing blended real news, instant facts, Wikipedia, GitHub & HN. Add a free Google (Serper) or Brave key for full organic web results.'}
        </span>
      </div>
      <div class="serp-connect-acts">
        <button class="btn-primary" data-open-settings="search">${icon('settings', 13)} Connect Google</button>
        <a class="btn-chip" href="${escapeHtml(data.externalUrls?.google || '#')}" target="_blank" rel="noopener noreferrer">${icon('external', 13)} Google</a>
      </div>
    </div>
  `;
}

function renderSynthesisBanner(data) {
  const topBits = [];
  if (data.answerBox?.answer) return ''; // featured answer box already takes top spot
  if (data.knowledge?.summary) topBits.push(data.knowledge.summary);
  else if (data.web?.length) {
    topBits.push(...data.web.slice(0, 2).map((w) => w.snippet).filter(Boolean));
  }
  if (!topBits.length) return '';
  const summary = topBits.join(' ').slice(0, 320);
  const sources = (data.web || []).slice(0, 3);
  return `
    <div class="serp-synth glass-surface anim-rise" style="--d:35ms">
      <div class="serp-synth-head">
        <span class="serp-synth-badge">${icon('sparkle', 13)} Browse Overview</span>
        <button class="serp-synth-ask" data-ask-query="${escapeHtml(data.query)}">Continue with Airis ${icon('chevronRight', 13)}</button>
      </div>
      <p class="serp-synth-text">${escapeHtml(summary)}${summary.length >= 320 ? '…' : ''}</p>
      ${sources.length ? `
        <div class="serp-synth-sources">
          ${sources.map((s) => `
            <button class="synth-src-chip" data-open-reader="${escapeHtml(s.url)}">
              ${s.favicon ? `<img src="${escapeHtml(s.favicon)}" alt="" loading="lazy" onerror="this.style.display='none'"/>` : ''}
              <span>${escapeHtml(s.domain || s.source || 'Source')}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function renderResultCard(item, idx) {
  const fv = item.favicon || faviconFor(item.url);
  return `
    <article class="serp-card glass-surface anim-rise" style="--d:${Math.min(idx * 32, 260)}ms">
      <div class="serp-card-top">
        <span class="serp-domain-pill">
          ${fv ? `<img src="${escapeHtml(fv)}" alt="" loading="lazy" onerror="this.style.display='none'"/>` : icon('globe', 12)}
          <span>${escapeHtml(item.domain || item.source || 'web')}</span>
        </span>
        ${item.pubDate ? `<span class="serp-date">${escapeHtml(item.pubDate)}</span>` : ''}
        ${item.source && item.source !== item.domain ? `<span class="serp-source-tag">${escapeHtml(item.source)}</span>` : ''}
      </div>
      <button class="serp-card-title" data-open-reader="${escapeHtml(item.url)}">${escapeHtml(item.title)}</button>
      ${item.snippet ? `<p class="serp-card-snippet">${escapeHtml(item.snippet)}</p>` : ''}
      ${item.sitelinks?.length ? `
        <div class="serp-sitelinks">
          ${item.sitelinks.map((sl) => `<button class="serp-sitelink" data-open-reader="${escapeHtml(sl.url)}">${escapeHtml(sl.title)}</button>`).join('')}
        </div>
      ` : ''}
      <div class="serp-card-actions">
        <button class="serp-act" data-open-reader="${escapeHtml(item.url)}">${icon('book', 13)} Read</button>
        <button class="serp-act" data-peek-url="${escapeHtml(item.url)}">${icon('eye', 13)} Peek</button>
        <button class="serp-act" data-split-url="${escapeHtml(item.url)}">${icon('split', 13)} Split</button>
        <a class="serp-act" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" title="Open externally">${icon('external', 13)}</a>
      </div>
    </article>
  `;
}

export async function renderSearchView(container, { query, tab = 'all', engine = 'fia', actions }) {
  const tabs = [
    { id: 'all', label: 'All', ic: 'search' },
    { id: 'news', label: 'News', ic: 'news' },
    { id: 'images', label: 'Images', ic: 'image' },
    { id: 'dev', label: 'Dev', ic: 'code' }
  ];

  container.innerHTML = `
    <div class="serp-page">
      <div class="serp-sticky-head glass-surface">
        <div class="serp-head-inner">
          <div class="serp-input-wrap">
            <form id="serp-form" class="serp-form" autocomplete="off">
              <span class="serp-form-ic">${icon('search', 16)}</span>
              <input id="serp-input" type="text" value="${escapeHtml(query)}" placeholder="Search Fia…" spellcheck="false"/>
              <button type="button" class="serp-clear-btn" id="serp-clear" aria-label="Clear search">${icon('x', 14)}</button>
            </form>
            <div class="suggest-dropdown glass-surface hidden" id="serp-suggest"></div>
          </div>
          <nav class="serp-tabs" role="tablist">
            ${tabs.map((t) => `
              <button class="serp-tab ${t.id === tab ? 'is-active' : ''}" data-tab="${t.id}" role="tab" aria-selected="${t.id === tab}">
                ${icon(t.ic, 14)} <span>${t.label}</span>
              </button>
            `).join('')}
          </nav>
        </div>
      </div>

      <div class="serp-body" id="serp-body">
        <div class="serp-skeleton">
          <div class="sk-card sk-lg"></div>
          <div class="sk-card"></div>
          <div class="sk-card"></div>
          <div class="sk-card"></div>
        </div>
      </div>
    </div>
  `;

  const form = container.querySelector('#serp-form');
  const input = container.querySelector('#serp-input');
  const dd = container.querySelector('#serp-suggest');
  let sugItems = [];
  const loadSug = debounce(async (val) => {
    const res = await fetchSuggestions(val);
    if (!res || document.activeElement !== input) return;
    sugItems = res;
    if (!sugItems.length) { dd.classList.add('hidden'); return; }
    dd.innerHTML = sugItems.map((s, i) => `
      <div class="suggest-item" data-idx="${i}">
        <span class="suggest-ic">${icon('search', 13)}</span>
        <span class="suggest-text">${escapeHtml(s)}</span>
      </div>
    `).join('');
    dd.classList.remove('hidden');
    dd.querySelectorAll('.suggest-item').forEach((el) => {
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const picked = sugItems[Number(el.dataset.idx)];
        if (picked) actions.navigate(`fia://search?q=${encodeURIComponent(picked)}&tab=${tab}&engine=${encodeURIComponent(engine)}`);
      });
    });
  }, 130);

  input.addEventListener('input', () => {
    const v = input.value.trim();
    if (!v) { dd.classList.add('hidden'); return; }
    loadSug(v);
  });
  input.addEventListener('blur', () => setTimeout(() => dd.classList.add('hidden'), 140));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (v) actions.navigateInput(v, tab);
  });
  container.querySelector('#serp-clear')?.addEventListener('click', () => {
    input.value = '';
    input.focus();
  });
  container.querySelectorAll('.serp-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.navigate(`fia://search?q=${encodeURIComponent(query)}&tab=${btn.dataset.tab}&engine=${encodeURIComponent(engine)}`);
    });
  });

  const body = container.querySelector('#serp-body');
  if (!query) {
    body.innerHTML = `<div class="empty-state glass-surface">${icon('search', 28)}<p>Type anything above to search live web, news, facts, images, and developer docs.</p></div>`;
    return;
  }

  try {
    const data = await fetchSearch(query, tab, engine);
    if (!body.isConnected) return;

    const externalRow = data.externalUrls ? `
      <div class="serp-ext-row">
        <span class="serp-elapsed">${data.elapsedMs}ms</span>
        <span class="serp-dot">·</span>
        <span>Open on:</span>
        <a href="${escapeHtml(data.externalUrls.google)}" target="_blank" rel="noopener noreferrer">Google</a>
        <a href="${escapeHtml(data.externalUrls.ddg)}" target="_blank" rel="noopener noreferrer">DuckDuckGo</a>
        <a href="${escapeHtml(data.externalUrls.perplexity || data.externalUrls.google)}" target="_blank" rel="noopener noreferrer">Perplexity</a>
        <a href="${escapeHtml(data.externalUrls.youtube)}" target="_blank" rel="noopener noreferrer">YouTube</a>
      </div>
    ` : '';

    const relatedHtml = data.related?.length ? `
      <section class="serp-related">
        <h3>Related queries</h3>
        <div class="related-chips">
          ${data.related.map((r) => `
            <button class="related-chip glass-surface" data-rel="${escapeHtml(r)}">${icon('search', 12)} ${escapeHtml(r)}</button>
          `).join('')}
        </div>
      </section>
    ` : '';

    const connectBanner = renderConnectBanner(data, engine);

    if (tab === 'images') {
      const imgs = data.images || [];
      body.innerHTML = `
        <div class="serp-single">
          ${connectBanner}
          ${renderInstant(data.instant)}
          ${imgs.length ? `
            <div class="serp-image-grid">
              ${imgs.map((img, i) => `
                <button class="serp-img-card glass-surface anim-rise" style="--d:${Math.min(i * 35, 280)}ms" data-peek-url="${escapeHtml(img.url)}" data-img-src="${escapeHtml(img.image)}" data-img-title="${escapeHtml(img.title)}">
                  <div class="serp-img-frame"><img src="${escapeHtml(img.image)}" alt="${escapeHtml(img.title)}" loading="lazy"/></div>
                  <div class="serp-img-cap">
                    <strong>${escapeHtml(img.title)}</strong>
                    <span>${escapeHtml(img.domain || 'Web')}</span>
                  </div>
                </button>
              `).join('')}
            </div>
          ` : `<div class="empty-state glass-surface">${icon('image', 28)}<p>No images returned for "${escapeHtml(query)}".</p></div>`}
          ${relatedHtml}
          ${externalRow}
        </div>
      `;
    } else if (tab === 'news') {
      const items = data.news || [];
      body.innerHTML = `
        <div class="serp-single">
          ${connectBanner}
          ${renderInstant(data.instant)}
          ${items.length
            ? `<div class="serp-list">${items.map((it, i) => renderResultCard(it, i)).join('')}</div>`
            : `<div class="empty-state glass-surface">${icon('news', 28)}<p>No recent news headlines matched "${escapeHtml(query)}".</p></div>`
          }
          ${relatedHtml}
          ${externalRow}
        </div>
      `;
    } else if (tab === 'dev') {
      const items = data.dev || [];
      body.innerHTML = `
        <div class="serp-single">
          ${renderInstant(data.instant)}
          ${items.length
            ? `<div class="serp-list">${items.map((it, i) => renderResultCard(it, i)).join('')}</div>`
            : `<div class="empty-state glass-surface">${icon('code', 28)}<p>No developer docs matched "${escapeHtml(query)}".</p></div>`
          }
          ${relatedHtml}
          ${externalRow}
        </div>
      `;
    } else {
      const items = data.web || [];
      body.innerHTML = `
        <div class="serp-layout ${data.knowledge ? 'has-kp' : ''}">
          <div class="serp-main">
            ${connectBanner}
            ${renderInstant(data.instant)}
            ${renderAnswerBox(data.answerBox)}
            ${renderSynthesisBanner(data)}
            ${items.length
              ? `<div class="serp-list">${items.map((it, i) => renderResultCard(it, i)).join('')}</div>`
              : `<div class="empty-state glass-surface">${icon('search', 28)}<p>No organic results found. Try a broader query or connect Google Search in Settings.</p></div>`
            }
            ${renderPeopleAlsoAsk(data.peopleAlsoAsk)}
            ${relatedHtml}
            ${externalRow}
          </div>
          ${data.knowledge ? renderKnowledgePanel(data.knowledge) : ''}
        </div>
      `;
    }

    body.querySelectorAll('[data-open-reader]').forEach((el) => {
      el.addEventListener('click', () => actions.openReader(el.dataset.openReader));
    });
    body.querySelectorAll('[data-peek-url]').forEach((el) => {
      el.addEventListener('click', () => actions.openPeek(el.dataset.peekUrl));
    });
    body.querySelectorAll('[data-split-url]').forEach((el) => {
      el.addEventListener('click', () => actions.openInSplitTab(el.dataset.splitUrl));
    });
    body.querySelectorAll('[data-copy]').forEach((el) => {
      el.addEventListener('click', () => actions.copyText(el.dataset.copy, `Copied ${el.dataset.copy}`));
    });
    body.querySelectorAll('[data-rel]').forEach((el) => {
      el.addEventListener('click', () => actions.navigate(`fia://search?q=${encodeURIComponent(el.dataset.rel)}&tab=${tab}&engine=${encodeURIComponent(engine)}`));
    });
    body.querySelectorAll('[data-ask-query]').forEach((el) => {
      el.addEventListener('click', () => actions.openAsk(`Summarize key facts about "${el.dataset.askQuery}"`));
    });
    body.querySelectorAll('[data-open-settings]').forEach((el) => {
      el.addEventListener('click', () => actions.navigate(`fia://settings?section=${encodeURIComponent(el.dataset.openSettings)}`));
    });
  } catch (err) {
    if (!body.isConnected) return;
    body.innerHTML = `
      <div class="empty-state glass-surface">
        ${icon('globe', 28)}
        <p>Live search couldn’t complete right now (${escapeHtml(err.message)}).</p>
        <button class="btn-primary-soft" id="serp-retry">Try again</button>
      </div>
    `;
    body.querySelector('#serp-retry')?.addEventListener('click', () => renderSearchView(container, { query, tab, engine, actions }));
  }
}
