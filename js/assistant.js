/* ==========================================================================
   Vela Contextual AI Assistant (Dia Chat + Arc "Browse for Me" Feel)
   Learning note: This runs with a zero-key local engine + live Wikipedia
   REST synthesis so it works immediately out of the box. In Phase 2 you can
   swap generateAssistantReply() for a real fetch('/api/chat') backend call!
   ========================================================================== */

import { fetchWikiSummary } from './reader.js';
import { getDomainLabel } from './router.js';

export const QUICK_SKILLS = [
  { id: 'summarize', label: 'Summarize tab' },
  { id: 'explain', label: 'Explain simply' },
  { id: 'takeaways', label: 'Key takeaways' },
  { id: 'split', label: 'Compare split' }
];

export async function generateAssistantReply(promptRaw, { activeTab, activeSpace, privacy }) {
  const prompt = promptRaw.trim();
  const lower = prompt.toLowerCase();
  const domain = activeTab ? getDomainLabel(activeTab.url) : 'vela';
  const contextSources = [];
  if (privacy.memory && activeTab) {
    contextSources.push(activeTab.title);
  }

  // Skill 1: Summarize active tab
  if (lower.includes('summarize') || lower.includes('summary')) {
    if (activeTab?.url?.startsWith('vela://wiki/')) {
      const topic = activeTab.url.replace('vela://wiki/', '');
      const article = await fetchWikiSummary(topic);
      const sentences = article.extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      return {
        title: `Summary · ${article.title}`,
        body: sentences,
        sources: [article.title, 'Reader Context'],
        openWiki: article.title
      };
    }
    if (activeTab?.url === 'vela://brief') {
      return {
        title: 'Summary · The Morning Brief',
        body: 'Your digest highlights four paths: how rendering engines turn URLs into pixels, why serif + warm paper feels calm, Vela’s architecture walkthrough, and a live OpenStreetMap embed.',
        sources: ['The Morning Brief']
      };
    }
    return {
      title: `Context · ${activeTab?.title || 'Current Tab'}`,
      body: `You are viewing ${activeTab?.title || 'a new tab'} (${domain}) inside the ${activeSpace.name} Space. With a Phase 2 backend proxy or Gemini API wired in, this button will extract and condense full live page DOM text automatically.`,
      sources: contextSources.length ? contextSources : ['Space Context']
    };
  }

  // Skill 2: Explain simply
  if (lower.includes('explain')) {
    return {
      title: 'Simple Explanation',
      body: `Think of a browser like a cozy reading room: the Shell (Vela’s Spaces, Favorites, and Command Bar) organizes your desk, while the Engine (WebKit/Chromium) actually fetches pages and draws the words. Keeping them separate lets you reinvent the UI cleanly.`,
      sources: contextSources.length ? contextSources : ['Vela Learning Guide']
    };
  }

  // Skill 3: Key takeaways
  if (lower.includes('takeaway') || lower.includes('bullet')) {
    return {
      title: 'Key Takeaways',
      body: '• Warm off-white surfaces reduce eye fatigue compared to harsh #FFFFFF.\n• Icons (3×2 Favorites) communicate faster than text-heavy bookmark bars.\n• Split View pairs reading with notes or chat without context-switching.\n• Peek previews links softly over your current scroll position.',
      sources: ['Design System', activeSpace.name]
    };
  }

  // Skill 4: Compare / Split
  if (lower.includes('compare') || lower.includes('split')) {
    return {
      title: 'Using Smarter Splits',
      body: 'On iPad and desktop, drag the vertical divider to balance reading and writing. Tap Notes in the right pane header to jot down ideas beside any webpage or Wikipedia summary.',
      sources: ['Split View Tip']
    };
  }

  // Default: Arc Search-style "Browse for Me" live Wikipedia lookup!
  const cleanTopic = prompt.replace(/^(what is|who is|tell me about|browse for me|search)\s+/i, '').trim() || prompt;
  const article = await fetchWikiSummary(cleanTopic);
  return {
    title: article.ok ? `Browse for Me · ${article.title}` : `Quick Note · ${cleanTopic}`,
    body: article.extract,
    sources: [article.ok ? 'Wikipedia Live' : 'Local Engine', ...contextSources],
    openWiki: article.title
  };
}
