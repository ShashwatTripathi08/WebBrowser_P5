// ==========================================================================
// Fia v2 — Split View Secondary Pane (Airis / Ask Fia, Notes, Tab)
// Grounded in live /api/search data and active page context.
// ==========================================================================

import { icon } from '../icons.js';
import { escapeHtml, uid, normalizeInput, parseFiaUrl, safeDomain } from '../utils.js';
import { fetchSearch, fetchReader } from '../api.js';
import { mutate } from '../state.js';

export function renderSplitPane(container, { state, ws, pageContext, actions }) {
  const mode = state.ui.splitMode || 'ask';

  container.innerHTML = `
    <div class="split-pane glass-surface">
      <div class="split-head">
        <div class="split-tabs" role="tablist">
          <button class="split-tab ${mode === 'ask' ? 'is-active' : ''}" data-sm="ask">${icon('sparkle', 13)} Airis</button>
          <button class="split-tab ${mode === 'notes' ? 'is-active' : ''}" data-sm="notes">${icon('note', 13)} Notes</button>
          <button class="split-tab ${mode === 'tab' ? 'is-active' : ''}" data-sm="tab">${icon('layers', 13)} Tab</button>
        </div>
        <button class="icon-chip" id="split-close" title="Close Split View">${icon('x', 14)}</button>
      </div>
      <div class="split-body" id="split-body"></div>
    </div>
  `;

  container.querySelector('#split-close')?.addEventListener('click', () => actions.closeSplit());
  container.querySelectorAll('[data-sm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mutate((s) => { s.ui.splitMode = btn.dataset.sm; }, 'split');
    });
  });

  const body = container.querySelector('#split-body');
  if (mode === 'ask') renderAskMode(body, { state, pageContext, actions });
  else if (mode === 'notes') renderNotesMode(body, { state, ws, pageContext, actions });
  else renderTabMode(body, { state, actions });
}

function renderAskMode(body, { state, pageContext, actions }) {
  const msgs = state.ui.askMessages || [];
  body.innerHTML = `
    <div class="ask-wrap">
      ${pageContext?.title && state.settings.contextMemory ? `
        <div class="ask-ctx-bar">
          ${icon('book', 12)}
          <span>Context: <strong>${escapeHtml(pageContext.title.slice(0, 44))}</strong></span>
        </div>
      ` : ''}
      <div class="ask-thread" id="ask-thread">
        ${msgs.map((m) => `
          <div class="ask-msg is-${m.role}">
            <div class="ask-bubble">${escapeHtml(m.text)}</div>
            ${m.sources?.length ? `
              <div class="ask-sources">
                ${m.sources.map((s) => `
                  <button class="synth-src-chip" data-open-reader="${escapeHtml(s.url)}">${escapeHtml(s.title.slice(0, 26))}</button>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
      <form class="ask-form" id="ask-form">
        <input id="ask-input" type="text" placeholder="Ask Airis about this page or search live…" autocomplete="off"/>
        <button type="submit" class="ask-send" title="Send">${icon('send', 14)}</button>
      </form>
      <div class="ask-quick">
        <button class="quick-q" data-qq="Summarize this page">Summarize page</button>
        <button class="quick-q" data-qq="Latest AI & design news">Latest news</button>
        <button class="quick-q" id="ask-clear">Clear chat</button>
      </div>
    </div>
  `;

  const thread = body.querySelector('#ask-thread');
  thread.scrollTop = thread.scrollHeight;

  const submitAsk = async (prompt) => {
    const clean = (prompt || '').trim();
    if (!clean) return;
    mutate((s) => {
      s.ui.askMessages.push({ id: uid('m'), role: 'user', text: clean, sources: [] });
      s.ui.askMessages.push({ id: 'm_loading', role: 'assistant', text: 'Searching live sources…', sources: [] });
    }, 'split');

    let replyText = '';
    let sources = [];
    const lower = clean.toLowerCase();

    if (lower.includes('this page') && pageContext?.summary) {
      replyText = `${pageContext.title}: ${pageContext.summary.slice(0, 520)}${pageContext.summary.length > 520 ? '…' : ''}`;
      if (pageContext.url) sources = [{ title: pageContext.siteName || 'Current Page', url: pageContext.url }];
    } else {
      try {
        const searchData = await fetchSearch(clean, lower.includes('news') ? 'news' : 'all');
        if (searchData?.knowledge?.summary) {
          replyText = searchData.knowledge.summary;
        } else if (searchData?.instant?.type === 'weather') {
          const w = searchData.instant;
          replyText = `Weather in ${w.city}: ${w.temp}°C, ${w.condition}. High ${w.high}° / Low ${w.low}°, wind ${w.wind} km/h.`;
        } else if (searchData?.instant?.type === 'calculator') {
          replyText = `${searchData.instant.expression} = ${searchData.instant.result}`;
        } else if (searchData?.news?.length && lower.includes('news')) {
          replyText = `Top live headlines for "${clean}":\n` + searchData.news.slice(0, 4).map((n) => `• ${n.title} (${n.domain})`).join('\n');
        } else if (searchData?.web?.length) {
          replyText = `Here is what Fia found across live sources:\n` + searchData.web.slice(0, 3).map((w) => `• ${w.title}: ${w.snippet || w.domain}`).join('\n');
        } else {
          replyText = `I couldn't find live summaries for "${clean}". Try opening a full Fia Search tab.`;
        }
        sources = (searchData?.web || searchData?.news || []).slice(0, 3).map((s) => ({ title: s.domain || s.title, url: s.url }));
      } catch (err) {
        replyText = `Live lookup failed (${err.message}).`;
      }
    }

    mutate((s) => {
      s.ui.askMessages = s.ui.askMessages.filter((m) => m.id !== 'm_loading');
      s.ui.askMessages.push({ id: uid('m'), role: 'assistant', text: replyText, sources });
    }, 'split');
  };

  body.querySelector('#ask-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = body.querySelector('#ask-input');
    const v = inp.value;
    inp.value = '';
    submitAsk(v);
  });
  body.querySelectorAll('[data-qq]').forEach((b) => b.addEventListener('click', () => submitAsk(b.dataset.qq)));
  body.querySelector('#ask-clear')?.addEventListener('click', () => {
    mutate((s) => {
      s.ui.askMessages = [{
        id: uid('m'),
        role: 'assistant',
        text: 'Conversation cleared. Ask anything to query live sources or summarize the active tab.',
        sources: []
      }];
    }, 'split');
  });
  body.querySelectorAll('[data-open-reader]').forEach((b) => {
    b.addEventListener('click', () => actions.openReader(b.dataset.openReader));
  });
}

function renderNotesMode(body, { ws, pageContext, actions }) {
  const noteVal = ws?.notes || '';
  const words = noteVal.trim() ? noteVal.trim().split(/\s+/).length : 0;
  body.innerHTML = `
    <div class="notes-wrap">
      <div class="notes-head">
        <span style="display:inline-flex;align-items:center;gap:6px">${icon(ws?.icon || 'fileText', 14)} ${escapeHtml(ws?.name || 'Workspace')} Notes</span>
        <span class="notes-count" id="notes-count">${words} words</span>
      </div>
      <textarea id="notes-area" placeholder="Capture thoughts, quotes, links, and reading takeaways…">${escapeHtml(noteVal)}</textarea>
      <div class="notes-foot">
        <button class="btn-soft" id="notes-insert-url">${icon('link', 13)} Save current link</button>
        <button class="btn-ghost" id="notes-copy">${icon('copy', 13)} Copy</button>
      </div>
    </div>
  `;
  const ta = body.querySelector('#notes-area');
  const cnt = body.querySelector('#notes-count');
  let saveTimer;
  ta.addEventListener('input', () => {
    const text = ta.value;
    const wc = text.trim() ? text.trim().split(/\s+/).length : 0;
    cnt.textContent = `${wc} words`;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      ws.notes = text;
      mutate(() => {}, 'notes-silent');
    }, 260);
  });
  body.querySelector('#notes-insert-url')?.addEventListener('click', () => {
    const line = pageContext?.url ? `\n• ${pageContext.title || safeDomain(pageContext.url)} — ${pageContext.url}` : '\n• fia://new';
    ta.value = (ta.value + line).trimStart();
    ws.notes = ta.value;
    mutate(() => {}, 'notes-silent');
    actions.toast('Saved link to Notes');
  });
  body.querySelector('#notes-copy')?.addEventListener('click', () => actions.copyText(ta.value, 'Notes copied'));
}

async function renderTabMode(body, { state, actions }) {
  const splitUrl = state.ui.splitTabUrl || 'fia://search?q=glass+architecture&tab=all';
  body.innerHTML = `
    <div class="split-tab-view">
      <form class="split-tab-bar" id="split-tab-form">
        <input id="split-tab-input" type="text" value="${escapeHtml(splitUrl)}" placeholder="Search or enter URL…"/>
        <button type="submit" class="icon-chip" title="Go">${icon('chevronRight', 14)}</button>
      </form>
      <div class="split-tab-content" id="split-tab-content">
        <div class="sk-card sk-lg"></div>
      </div>
    </div>
  `;

  body.querySelector('#split-tab-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = body.querySelector('#split-tab-input').value;
    const norm = normalizeInput(raw);
    mutate((s) => { s.ui.splitTabUrl = norm.url; }, 'split');
  });

  const target = body.querySelector('#split-tab-content');
  const parsed = parseFiaUrl(splitUrl);

  if (parsed.route === 'web') {
    target.innerHTML = `<iframe class="split-iframe" src="${escapeHtml(parsed.target)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`;
    return;
  }

  if (parsed.route === 'search') {
    try {
      const data = await fetchSearch(parsed.q, parsed.tab || 'all');
      if (!target.isConnected) return;
      const items = (parsed.tab === 'news' ? data.news : parsed.tab === 'dev' ? data.dev : data.web) || [];
      target.innerHTML = `
        <div class="split-mini-list">
          ${items.slice(0, 8).map((it) => `
            <button class="split-mini-card" data-open-reader="${escapeHtml(it.url)}">
              <strong>${escapeHtml(it.title)}</strong>
              <span>${escapeHtml(it.domain || it.source || '')}</span>
            </button>
          `).join('')}
        </div>
      `;
      target.querySelectorAll('[data-open-reader]').forEach((b) => {
        b.addEventListener('click', () => {
          mutate((s) => { s.ui.splitTabUrl = `fia://read?url=${encodeURIComponent(b.dataset.openReader)}`; }, 'split');
        });
      });
    } catch {
      target.innerHTML = `<p class="set-empty-note">Could not load side-by-side search.</p>`;
    }
    return;
  }

  if (parsed.route === 'read') {
    const data = await fetchReader(parsed.target);
    if (!target.isConnected) return;
    if (!data?.ok) {
      target.innerHTML = `<p class="set-empty-note">Could not extract article in Split pane.</p>`;
      return;
    }
    target.innerHTML = `
      <article class="split-reader">
        <div class="rd-meta">${escapeHtml(data.siteName || '')} · ${data.readingMinutes || 1} min</div>
        <h2>${escapeHtml(data.title)}</h2>
        ${(data.paragraphs || []).slice(0, 14).map((p) => `<p>${escapeHtml(p.replace(/^##\s+/, ''))}</p>`).join('')}
        <button class="btn-soft" id="split-expand" style="margin-top:10px">${icon('external', 13)} Open in Main Pane</button>
      </article>
    `;
    target.querySelector('#split-expand')?.addEventListener('click', () => actions.openReader(parsed.target));
    return;
  }

  target.innerHTML = `<p class="set-empty-note">Enter any search query or URL above to browse side-by-side.</p>`;
}
