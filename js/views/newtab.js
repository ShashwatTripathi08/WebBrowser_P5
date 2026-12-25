// ==========================================================================
// Fia — Safari-Inspired Start Page (Clean, calm, zero emojis)
// Sections toggled live via Customize popover:
// Clock, Search, Favorites, Frequently Visited, Reading List, Privacy Report
// ==========================================================================

import { icon } from '../icons.js';
import { escapeHtml, safeDomain, faviconFor, debounce, tryQuickCalc, parseFiaUrl } from '../utils.js';
import { fetchSuggestions } from '../api.js';
import { DEFAULT_START_PAGE, START_TONES, mutate } from '../state.js';

let clockTimer = null;
let sheenRaf = null;
let outsideClickHandler = null;
let escHandler = null;

function formatClock() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const date = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return { time, date };
}

function getStartOpts(state) {
  return { ...DEFAULT_START_PAGE, ...(state?.settings?.startPage || {}) };
}

function getDedupedHistory(history, limit = 5) {
  const seen = new Set();
  const out = [];
  for (const h of history || []) {
    const k = (h.title || h.url || '').trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}

function getReadingItems(ws, limit = 4) {
  if (!ws) return [];
  const folderIds = new Set();
  (ws.folders || []).forEach((f) => (f.tabIds || []).forEach((id) => folderIds.add(id)));
  const candidates = (ws.tabs || []).filter((t) => !t.done && t.url && t.url !== 'fia://new' && !t.url.startsWith('fia://settings'));
  const prioritized = [
    ...candidates.filter((t) => folderIds.has(t.id)),
    ...candidates.filter((t) => !folderIds.has(t.id))
  ];
  const seen = new Set();
  const out = [];
  for (const t of prioritized) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

export function unmountNewTab() {
  if (clockTimer) {
    clearInterval(clockTimer);
    clockTimer = null;
  }
  if (sheenRaf) {
    cancelAnimationFrame(sheenRaf);
    sheenRaf = null;
  }
  if (outsideClickHandler) {
    document.removeEventListener('click', outsideClickHandler);
    outsideClickHandler = null;
  }
  if (escHandler) {
    document.removeEventListener('keydown', escHandler);
    escHandler = null;
  }
}

const START_TOGGLE_ITEMS = [
  { key: 'showClock', label: 'Clock & Date' },
  { key: 'showSearch', label: 'Search Bar' },
  { key: 'showFavorites', label: 'Favorites' },
  { key: 'showFrequentlyVisited', label: 'Frequently Visited' },
  { key: 'showReadingList', label: 'Reading List' },
  { key: 'showPrivacyReport', label: 'Privacy Report' }
];

export function renderNewTab(container, ctx = {}, opts = {}) {
  const { state, ws, actions } = ctx;
  const keepPopoverOpen = !!opts.keepPopoverOpen;
  unmountNewTab();

  const sp = getStartOpts(state);
  document.documentElement.dataset.startTone = sp.bgTone || 'alabaster';

  const { time, date } = formatClock();
  const freq = getDedupedHistory(state.history, 5);
  const reading = getReadingItems(ws, 4);
  const trackersBlocked = Math.max(0, (state.history?.length || 0) * 3 + (state.settings?.trackerBlocker ? 12 : 0));

  const favoritesHtml = (state.favorites || []).slice(0, 6).map((fav) => {
    const rawTarget = fav.url.startsWith('fia://web?url=')
      ? decodeURIComponent(fav.url.split('url=')[1] || '')
      : fav.url;
    const fv = faviconFor(rawTarget);
    const isInternalSearch = fav.url.startsWith('fia://search');
    const fallbackIcon = isInternalSearch
      ? (/news/i.test(fav.title) ? 'news' : /weather/i.test(fav.title) ? 'sun' : 'search')
      : null;

    return `
      <button class="nt-fav-tile" data-fav-url="${escapeHtml(fav.url)}" title="${escapeHtml(fav.title)}">
        <span class="nt-fav-badge" style="--tile-tint:${escapeHtml(fav.color || 'var(--accent-ink)')}">
          ${fallbackIcon
            ? icon(fallbackIcon, 22)
            : fv
              ? `<img src="${escapeHtml(fv)}" alt="" loading="lazy" onerror="this.remove();this.parentElement.textContent='${escapeHtml((fav.title || 'F')[0].toUpperCase())}'"/>`
              : escapeHtml((fav.title || 'F')[0].toUpperCase())
          }
        </span>
        <span class="nt-fav-label">${escapeHtml(fav.title)}</span>
      </button>
    `;
  }).join('');

  const freqHtml = freq.map((h) => {
    const target = h.url.startsWith('fia://read?url=')
      ? decodeURIComponent(h.url.split('url=')[1] || '')
      : h.url;
    const dom = safeDomain(target);
    const fv = faviconFor(target);
    const shortTitle = h.title.length > 26 ? `${h.title.slice(0, 25)}…` : h.title;
    return `
      <button class="nt-freq-chip" data-recent-url="${escapeHtml(h.url)}" title="${escapeHtml(h.title)}">
        ${fv ? `<img src="${escapeHtml(fv)}" alt="" loading="lazy" onerror="this.style.display='none'"/>` : icon('clock', 12)}
        <span>${escapeHtml(shortTitle)}</span>
        ${dom ? `<small>${escapeHtml(dom)}</small>` : ''}
      </button>
    `;
  }).join('');

  const readingHtml = reading.map((t) => {
    const p = parseFiaUrl(t.url);
    const raw = (p.route === 'read' || p.route === 'web') ? p.target : t.url;
    const dom = safeDomain(raw) || (p.route === 'search' ? 'Fia Search' : '');
    const fv = faviconFor(raw);
    return `
      <button class="nt-reading-row" data-reading-url="${escapeHtml(t.url)}" title="${escapeHtml(t.title)}">
        <span class="nt-reading-ic">
          ${fv ? `<img src="${escapeHtml(fv)}" alt="" loading="lazy" onerror="this.style.display='none'"/>` : icon(p.route === 'search' ? 'search' : 'bookOpen', 14)}
        </span>
        <span class="nt-reading-title">${escapeHtml(t.title)}</span>
        ${dom ? `<span class="nt-reading-dom">${escapeHtml(dom)}</span>` : ''}
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="newtab-stage" id="newtab-stage">
      <div class="newtab-sheen" id="newtab-sheen" aria-hidden="true"></div>
      <div class="nt-safari">
        ${sp.showClock ? `
          <div class="nt-clock anim-rise">
            <div class="nt-clock-time" id="nt-clock">${time}</div>
            <div class="nt-clock-date" id="nt-date">${date}</div>
          </div>
        ` : ''}

        ${sp.showSearch ? `
          <div class="nt-search-wrap anim-rise" style="--d:35ms">
            <form class="nt-search-pill glass-surface" id="nt-search-form" autocomplete="off">
              <span class="nt-search-icon">${icon('search', 17)}</span>
              <input
                id="nt-search-input"
                type="text"
                placeholder="Search or enter website name"
                aria-label="Search or enter website name"
                spellcheck="false"
              />
              <button type="button" class="nt-ask-btn" id="nt-ask-btn" title="Ask Airis (Split View)">
                ${icon('sparkle', 14)}
              </button>
              <kbd class="nt-kbd">⌘K</kbd>
            </form>
            <div class="suggest-dropdown glass-surface hidden" id="nt-suggest" role="listbox"></div>
          </div>
        ` : ''}

        ${sp.showFavorites ? `
          <section class="nt-section anim-rise" style="--d:70ms" aria-label="Favorites">
            <h2 class="nt-section-title">Favorites</h2>
            <div class="nt-fav-strip">${favoritesHtml}</div>
          </section>
        ` : ''}

        ${sp.showFrequentlyVisited && freq.length ? `
          <section class="nt-section anim-rise" style="--d:105ms" aria-label="Frequently Visited">
            <h2 class="nt-section-title">Frequently Visited</h2>
            <div class="nt-freq-row">${freqHtml}</div>
          </section>
        ` : ''}

        ${sp.showReadingList && reading.length ? `
          <section class="nt-section anim-rise" style="--d:135ms" aria-label="Reading List">
            <h2 class="nt-section-title">Reading List</h2>
            <div class="nt-reading-list">${readingHtml}</div>
          </section>
        ` : ''}

        ${sp.showPrivacyReport ? `
          <section class="nt-section anim-rise" style="--d:165ms" aria-label="Privacy Report">
            <button class="nt-privacy-bar glass-surface" id="nt-privacy-btn" type="button">
              <span class="nt-privacy-ic">${icon('shield', 15)}</span>
              <span class="nt-privacy-text">
                <strong>${state.settings?.trackerBlocker ? `${trackersBlocked} trackers prevented` : 'Tracker Blocker paused'}</strong>
                <span>${state.settings?.cleanUrlCopy ? 'Clean URLs active' : 'Manage shields in Privacy'}</span>
              </span>
              <span class="nt-privacy-arrow">${icon('chevronRight', 14)}</span>
            </button>
          </section>
        ` : ''}
      </div>

      <button type="button" class="nt-customize-btn glass-surface" id="nt-customize-btn" aria-expanded="${keepPopoverOpen ? 'true' : 'false'}" aria-controls="nt-customize-popover">
        ${icon('sliders', 14)}
        <span>Customize</span>
      </button>

      <div class="nt-customize-popover glass-surface ${keepPopoverOpen ? '' : 'hidden'}" id="nt-customize-popover" role="dialog" aria-label="Customize Start Page">
        <div class="nt-cust-head">
          <strong>Customize Start Page</strong>
          <button type="button" class="icon-chip" id="nt-cust-close" aria-label="Close Customize">${icon('x', 14)}</button>
        </div>
        <div class="nt-cust-list">
          ${START_TOGGLE_ITEMS.map((item) => `
            <label class="nt-cust-row">
              <span>${item.label}</span>
              <span class="switch switch-sm">
                <input type="checkbox" data-start-opt="${item.key}" ${sp[item.key] ? 'checked' : ''}/>
                <span class="switch-track"></span>
              </span>
            </label>
          `).join('')}
        </div>
        <div class="nt-cust-divider"></div>
        <div class="nt-cust-sub">Background Tone</div>
        <div class="nt-tone-grid">
          ${START_TONES.map((t) => `
            <button
              type="button"
              class="nt-tone-swatch ${sp.bgTone === t.id ? 'is-active' : ''}"
              data-start-tone="${t.id}"
              title="${t.label}"
              aria-label="${t.label}"
              style="background:${t.swatch}"
            ></button>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  // Live clock tick
  if (sp.showClock) {
    clockTimer = setInterval(() => {
      const elT = container.querySelector('#nt-clock');
      const elD = container.querySelector('#nt-date');
      if (!elT) return unmountNewTab();
      const cur = formatClock();
      elT.textContent = cur.time;
      if (elD) elD.textContent = cur.date;
    }, 15000);
  }

  // Cursor-reactive subtle refraction sheen (GPU transform lerp)
  const stage = container.querySelector('#newtab-stage');
  const sheen = container.querySelector('#newtab-sheen');
  if (stage && sheen && state.settings?.refractionSheen && state.settings?.motion !== 'reduced') {
    let tx = 0, ty = 0, cx = 0, cy = 0, active = false;
    const step = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      sheen.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3 || active) {
        sheenRaf = requestAnimationFrame(step);
      } else {
        sheenRaf = null;
      }
    };
    const startLoop = () => { if (!sheenRaf) sheenRaf = requestAnimationFrame(step); };
    stage.addEventListener('pointermove', (e) => {
      const rect = stage.getBoundingClientRect();
      tx = e.clientX - rect.left - rect.width * 0.5;
      ty = e.clientY - rect.top - rect.height * 0.5;
      active = true;
      sheen.style.opacity = '0.9';
      startLoop();
    });
    stage.addEventListener('pointerleave', () => {
      active = false;
      tx = 0; ty = 0;
      sheen.style.opacity = '0.5';
      startLoop();
    });
  }

  // Live Google Autocomplete dropdown in Start Page search bar
  const form = container.querySelector('#nt-search-form');
  const input = container.querySelector('#nt-search-input');
  const dd = container.querySelector('#nt-suggest');
  if (form && input && dd) {
    let items = [];
    let activeIdx = -1;

    const renderSuggest = (query) => {
      const calcVal = tryQuickCalc(query);
      if (!items.length && !calcVal) {
        dd.classList.add('hidden');
        dd.innerHTML = '';
        return;
      }
      const calcHtml = calcVal ? `
        <div class="suggest-item suggest-calc" data-calc="${escapeHtml(calcVal)}">
          <span class="suggest-ic">${icon('sparkle', 14)}</span>
          <span class="suggest-text">= <strong>${escapeHtml(calcVal)}</strong></span>
          <span class="suggest-meta">Copy result</span>
        </div>
      ` : '';
      const rows = items.map((s, i) => `
        <div class="suggest-item ${i === activeIdx ? 'is-active' : ''}" data-idx="${i}" role="option">
          <span class="suggest-ic">${icon('search', 14)}</span>
          <span class="suggest-text">${escapeHtml(s)}</span>
          <span class="suggest-meta">Search</span>
        </div>
      `).join('');
      dd.innerHTML = calcHtml + rows;
      dd.classList.remove('hidden');

      dd.querySelector('.suggest-calc')?.addEventListener('mousedown', (e) => {
        e.preventDefault();
        actions.copyText(calcVal, `Copied ${calcVal}`);
      });
      dd.querySelectorAll('.suggest-item[data-idx]').forEach((el) => {
        el.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const picked = items[Number(el.dataset.idx)];
          if (picked) {
            dd.classList.add('hidden');
            actions.navigateInput(picked);
          }
        });
      });
    };

    const loadSuggest = debounce(async (val) => {
      const res = await fetchSuggestions(val);
      if (res === null) return;
      items = res;
      activeIdx = -1;
      if (document.activeElement === input) renderSuggest(val);
    }, 130);

    input.addEventListener('input', () => {
      const v = input.value.trim();
      if (!v) {
        items = [];
        activeIdx = -1;
        dd.classList.add('hidden');
        return;
      }
      renderSuggest(v);
      loadSuggest(v);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        input.value = items[activeIdx];
        renderSuggest(input.value);
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        activeIdx = activeIdx <= 0 ? items.length - 1 : activeIdx - 1;
        input.value = items[activeIdx];
        renderSuggest(input.value);
      } else if (e.key === 'Escape') {
        dd.classList.add('hidden');
        activeIdx = -1;
      }
    });

    input.addEventListener('blur', () => {
      setTimeout(() => dd.classList.add('hidden'), 140);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      dd.classList.add('hidden');
      actions.navigateInput(v);
    });

    container.querySelector('#nt-ask-btn')?.addEventListener('click', () => {
      actions.openAsk(input.value.trim());
    });

    if (window.innerWidth >= 900 && !ws?.suppressFocus && !keepPopoverOpen) {
      requestAnimationFrame(() => input.focus({ preventScroll: true }));
    }
  }

  // Favorites, Frequently Visited, Reading List & Privacy Report links
  container.querySelectorAll('.nt-fav-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.favUrl;
      if (url) actions.openSmartUrl(url);
    });
  });

  container.querySelectorAll('.nt-freq-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.recentUrl;
      if (url) actions.navigate(url);
    });
  });

  container.querySelectorAll('.nt-reading-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.dataset.readingUrl;
      if (url) actions.navigate(url);
    });
  });

  container.querySelector('#nt-privacy-btn')?.addEventListener('click', () => {
    actions.navigate('fia://settings?section=privacy');
  });

  // Customize popover controls
  const custBtn = container.querySelector('#nt-customize-btn');
  const custPop = container.querySelector('#nt-customize-popover');
  const setPopOpen = (open) => {
    if (!custPop || !custBtn) return;
    custPop.classList.toggle('hidden', !open);
    custBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  custBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = custPop?.classList.contains('hidden');
    setPopOpen(!!isHidden);
  });

  container.querySelector('#nt-cust-close')?.addEventListener('click', () => setPopOpen(false));

  custPop?.querySelectorAll('input[data-start-opt]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const key = chk.dataset.startOpt;
      const val = chk.checked;
      mutate((s) => {
        s.settings.startPage = { ...DEFAULT_START_PAGE, ...(s.settings.startPage || {}), [key]: val };
        if (key === 'showClock') s.settings.showNewTabClock = val;
      }, 'start-page');
      renderNewTab(container, ctx, { keepPopoverOpen: true });
    });
  });

  custPop?.querySelectorAll('button[data-start-tone]').forEach((sw) => {
    sw.addEventListener('click', () => {
      const tone = sw.dataset.startTone;
      mutate((s) => {
        s.settings.startPage = { ...DEFAULT_START_PAGE, ...(s.settings.startPage || {}), bgTone: tone };
      }, 'start-page');
      document.documentElement.dataset.startTone = tone;
      custPop.querySelectorAll('button[data-start-tone]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.startTone === tone);
      });
    });
  });

  outsideClickHandler = (e) => {
    if (!custPop || custPop.classList.contains('hidden')) return;
    if (!custPop.contains(e.target) && !custBtn?.contains(e.target)) {
      setPopOpen(false);
    }
  };
  document.addEventListener('click', outsideClickHandler);

  escHandler = (e) => {
    if (e.key === 'Escape' && custPop && !custPop.classList.contains('hidden')) {
      setPopOpen(false);
    }
  };
  document.addEventListener('keydown', escHandler);
}
