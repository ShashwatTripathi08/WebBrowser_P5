// ==========================================================================
// Fia v2 — Liquid Glass Reader View (fia://read?url=...)
// With Serif/Sans/Mono, font size, spacing & tint Boosts controls!
// ==========================================================================

import { icon } from '../icons.js';
import { escapeHtml, safeDomain, faviconFor, cleanUrl } from '../utils.js';
import { fetchReader } from '../api.js';
import { mutate } from '../state.js';

export async function renderReaderView(container, { url, state, actions }) {
  const domain = safeDomain(url);
  const boost = state.boosts?.[domain] || null;
  const rFont = boost?.font || state.settings.readerFont || 'serif';
  const rSize = boost?.size || state.settings.readerSize || 17;
  const rSpacing = state.settings.readerSpacing || 'comfortable';
  const rTint = boost?.tint || state.settings.readerTint || 'pearl';

  container.innerHTML = `
    <div class="reader-shell" data-reader-tint="${escapeHtml(rTint)}">
      <div class="reader-progress" id="reader-progress"></div>
      <div class="reader-toolbar glass-surface">
        <div class="reader-tb-left">
          <button class="icon-chip" id="rd-back" title="Back">${icon('back', 15)}</button>
          <span class="reader-site-badge">
            ${faviconFor(url) ? `<img src="${escapeHtml(faviconFor(url))}" alt="" onerror="this.style.display='none'"/>` : icon('book', 13)}
            <span>${escapeHtml(domain || 'Reader')}</span>
          </span>
        </div>
        <div class="reader-tb-right">
          <button class="btn-chip" id="rd-boost-btn" title="Reader Boosts & Typography">${icon('sliders', 14)} <span>Boosts</span></button>
          <button class="btn-chip" id="rd-ask-btn" title="Ask Airis about this article">${icon('sparkle', 14)} <span>Ask</span></button>
          <button class="icon-chip" id="rd-copy-btn" title="Copy Clean URL">${icon('link', 15)}</button>
          <button class="icon-chip" id="rd-live-btn" title="Load Live Site in Frame">${icon('globe', 15)}</button>
          <a class="icon-chip" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open in browser tab">${icon('external', 15)}</a>
        </div>
      </div>

      <div class="reader-boosts-popover glass-surface hidden" id="rd-boosts-pop">
        <div class="boost-row">
          <label>Typeface</label>
          <div class="seg-group">
            ${['serif', 'sans', 'mono'].map((f) => `
              <button class="seg-btn ${rFont === f ? 'is-active' : ''}" data-rf="${f}">${f === 'serif' ? 'Serif' : f === 'sans' ? 'Sans' : 'Mono'}</button>
            `).join('')}
          </div>
        </div>
        <div class="boost-row">
          <label>Size</label>
          <div class="seg-group">
            <button class="seg-btn" id="rd-sz-dec">A−</button>
            <span class="boost-val" id="rd-sz-val">${rSize}px</span>
            <button class="seg-btn" id="rd-sz-inc">A+</button>
          </div>
        </div>
        <div class="boost-row">
          <label>Spacing</label>
          <div class="seg-group">
            ${['compact', 'comfortable', 'airy'].map((sp) => `
              <button class="seg-btn ${rSpacing === sp ? 'is-active' : ''}" data-rsp="${sp}">${sp[0].toUpperCase() + sp.slice(1)}</button>
            `).join('')}
          </div>
        </div>
        <div class="boost-row">
          <label>Tint</label>
          <div class="tint-swatches">
            ${[
              { id: 'pearl', c: '#FFFFFF', lbl: 'Pearl' },
              { id: 'cream', c: '#F8F1E3', lbl: 'Cream' },
              { id: 'mist', c: '#E5F0FA', lbl: 'Mist' },
              { id: 'quartz', c: '#1A2230', lbl: 'Quartz' }
            ].map((sw) => `
              <button class="tint-sw ${rTint === sw.id ? 'is-active' : ''}" data-rt="${sw.id}" style="background:${sw.c}" title="${sw.lbl}"></button>
            `).join('')}
          </div>
        </div>
        <div class="boost-foot">
          <button class="btn-soft" id="rd-save-boost">${icon('star', 13)} Save Boost for ${escapeHtml(domain || 'site')}</button>
        </div>
      </div>

      <div class="reader-scroll" id="reader-scroll">
        <article class="reader-article" id="reader-article" data-font="${escapeHtml(rFont)}" data-spacing="${escapeHtml(rSpacing)}" style="--reader-fs:${rSize}px">
          <div class="serp-skeleton">
            <div class="sk-card sk-lg"></div>
            <div class="sk-card"></div>
            <div class="sk-card"></div>
          </div>
        </article>
      </div>
    </div>
  `;

  const shell = container.querySelector('.reader-shell');
  const article = container.querySelector('#reader-article');
  const pop = container.querySelector('#rd-boosts-pop');
  const scroller = container.querySelector('#reader-scroll');
  const bar = container.querySelector('#reader-progress');

  let curFont = rFont;
  let curSize = rSize;
  let curSpacing = rSpacing;
  let curTint = rTint;
  let loadedArticle = null;

  const applyReaderStyle = () => {
    article.dataset.font = curFont;
    article.dataset.spacing = curSpacing;
    article.style.setProperty('--reader-fs', `${curSize}px`);
    shell.dataset.readerTint = curTint;
    const valEl = container.querySelector('#rd-sz-val');
    if (valEl) valEl.textContent = `${curSize}px`;
  };

  scroller.addEventListener('scroll', () => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 0;
    bar.style.transform = `scaleX(${pct / 100})`;
  }, { passive: true });

  container.querySelector('#rd-back')?.addEventListener('click', () => actions.goBack());
  container.querySelector('#rd-copy-btn')?.addEventListener('click', () => {
    const out = state.settings.cleanUrlCopy ? cleanUrl(url) : url;
    actions.copyText(out, 'Clean URL copied');
  });
  container.querySelector('#rd-live-btn')?.addEventListener('click', () => {
    actions.navigate(`fia://web?url=${encodeURIComponent(url)}`);
  });
  container.querySelector('#rd-boost-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.classList.toggle('hidden');
  });
  shell.addEventListener('click', (e) => {
    if (!pop.contains(e.target) && !e.target.closest('#rd-boost-btn')) pop.classList.add('hidden');
  });
  container.querySelector('#rd-ask-btn')?.addEventListener('click', () => {
    const ctx = loadedArticle?.title ? `Summarize "${loadedArticle.title}" (${domain})` : `Summarize ${url}`;
    actions.openAsk(ctx, loadedArticle);
  });

  // Boosts controls
  pop.querySelectorAll('[data-rf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      curFont = btn.dataset.rf;
      pop.querySelectorAll('[data-rf]').forEach((b) => b.classList.toggle('is-active', b === btn));
      applyReaderStyle();
      mutate((s) => { s.settings.readerFont = curFont; }, 'reader-pref');
    });
  });
  pop.querySelector('#rd-sz-dec')?.addEventListener('click', () => {
    curSize = Math.max(13, curSize - 1);
    applyReaderStyle();
    mutate((s) => { s.settings.readerSize = curSize; }, 'reader-pref');
  });
  pop.querySelector('#rd-sz-inc')?.addEventListener('click', () => {
    curSize = Math.min(26, curSize + 1);
    applyReaderStyle();
    mutate((s) => { s.settings.readerSize = curSize; }, 'reader-pref');
  });
  pop.querySelectorAll('[data-rsp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      curSpacing = btn.dataset.rsp;
      pop.querySelectorAll('[data-rsp]').forEach((b) => b.classList.toggle('is-active', b === btn));
      applyReaderStyle();
      mutate((s) => { s.settings.readerSpacing = curSpacing; }, 'reader-pref');
    });
  });
  pop.querySelectorAll('[data-rt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      curTint = btn.dataset.rt;
      pop.querySelectorAll('[data-rt]').forEach((b) => b.classList.toggle('is-active', b === btn));
      applyReaderStyle();
      mutate((s) => { s.settings.readerTint = curTint; }, 'reader-pref');
    });
  });
  pop.querySelector('#rd-save-boost')?.addEventListener('click', () => {
    if (!domain) return;
    mutate((s) => {
      s.boosts[domain] = { font: curFont, size: curSize, tint: curTint };
    }, 'boost');
    actions.toast(`Boost saved for ${domain}`);
    pop.classList.add('hidden');
  });

  // Fetch live extracted article
  const data = await fetchReader(url);
  if (!article.isConnected) return;

  if (!data?.ok) {
    article.innerHTML = `
      <div class="empty-state glass-surface">
        ${icon('book', 28)}
        <h2 style="margin:6px 0 4px;font-family:var(--font-serif)">Could not extract Reader View</h2>
        <p>${escapeHtml(data?.error || 'This site may block automated readers or require JavaScript.')}</p>
        <div class="empty-actions">
          <button class="btn-primary-soft" id="rd-err-live">${icon('globe', 14)} Try Live Frame</button>
          <a class="btn-ghost" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('external', 14)} Open Externally</a>
        </div>
      </div>
    `;
    article.querySelector('#rd-err-live')?.addEventListener('click', () => actions.navigate(`fia://web?url=${encodeURIComponent(url)}`));
    return;
  }

  loadedArticle = data;
  actions.updateTabTitle(data.title || domain);
  actions.setPageContext({ title: data.title, url, siteName: data.siteName || domain, summary: data.description || (data.paragraphs || []).slice(0, 2).join(' ') });

  const bodyHtml = (data.paragraphs || []).map((p) => {
    if (p.startsWith('## ')) return `<h2>${escapeHtml(p.slice(3))}</h2>`;
    return `<p>${escapeHtml(p)}</p>`;
  }).join('');

  article.innerHTML = `
    <header class="rd-header anim-rise">
      <div class="rd-meta">
        <span>${escapeHtml(data.siteName || domain)}</span>
        <span>·</span>
        <span>${data.readingMinutes || 1} min read</span>
      </div>
      <h1 class="rd-title">${escapeHtml(data.title)}</h1>
      ${data.description ? `<p class="rd-deck">${escapeHtml(data.description)}</p>` : ''}
    </header>
    ${data.image ? `<figure class="rd-hero anim-rise" style="--d:60ms"><img src="${escapeHtml(data.image)}" alt="${escapeHtml(data.title)}" loading="lazy" onerror="this.parentElement.remove()"/></figure>` : ''}
    <div class="rd-content anim-rise" style="--d:90ms">${bodyHtml}</div>
    <footer class="rd-footer">
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="btn-soft">${icon('external', 14)} Read original on ${escapeHtml(domain)}</a>
    </footer>
  `;
}
