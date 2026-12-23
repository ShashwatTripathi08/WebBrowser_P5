/* ==========================================================================
   Vela Reactive Store (Single Source of Truth + localStorage Persistence)
   Learning note: Instead of scattering state across random DOM elements,
   every tab, Space, folder, Boost, and preference lives inside ONE plain
   JavaScript object. Whenever it changes, we save it to localStorage and
   notify subscribed UI listeners to re-render cleanly.
   ========================================================================== */

import { createSeedState } from './data.js';

const STORAGE_KEY = 'vela-browser-state-v2';

class VelaStore {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
    this.navStack = [];     // simple per-session back/forward history
    this.navIndex = -1;
    if (this.state.activeTabId) {
      this.navStack.push(this.state.activeTabId);
      this.navIndex = 0;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedState();
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 2 && Array.isArray(parsed.spaces) && parsed.tabs) {
        const seed = createSeedState();
        parsed.preferences = { ...seed.preferences, ...(parsed.preferences || {}) };
        parsed.privacy = { ...seed.privacy, ...(parsed.privacy || {}) };
        return parsed;
      }
    } catch (err) {
      console.warn('Vela store reset due to unreadable localStorage:', err);
    }
    return createSeedState();
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('Could not persist Vela state:', err);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(reason = 'update') {
    this.save();
    this.listeners.forEach((fn) => fn(this.state, reason));
  }

  getActiveSpace() {
    return (
      this.state.spaces.find((s) => s.id === this.state.activeSpaceId) ||
      this.state.spaces[0]
    );
  }

  getActiveTab() {
    return this.state.tabs[this.state.activeTabId] || null;
  }

  getSpaceTabs(spaceId) {
    const space = this.state.spaces.find((s) => s.id === spaceId);
    if (!space) return [];
    const folderIds = space.folders.flatMap((f) => f.tabIds);
    return [...new Set([...space.pinnedTabIds, ...folderIds, ...space.todayTabIds])]
      .map((id) => this.state.tabs[id])
      .filter(Boolean);
  }

  setActiveSpace(spaceId) {
    const space = this.state.spaces.find((s) => s.id === spaceId);
    if (!space) return;
    this.state.activeSpaceId = spaceId;
    const activeTab = this.getActiveTab();
    if (!activeTab || activeTab.spaceId !== spaceId) {
      const first = this.getSpaceTabs(spaceId)[0];
      if (first) this.selectTab(first.id, false);
    }
    this.emit('space');
  }

  cycleSpace(dir = 1) {
    const idx = this.state.spaces.findIndex((s) => s.id === this.state.activeSpaceId);
    const next = (idx + dir + this.state.spaces.length) % this.state.spaces.length;
    this.setActiveSpace(this.state.spaces[next].id);
  }

  selectTab(tabId, recordNav = true) {
    const tab = this.state.tabs[tabId];
    if (!tab) return;
    this.state.activeTabId = tabId;
    if (tab.spaceId && tab.spaceId !== this.state.activeSpaceId) {
      this.state.activeSpaceId = tab.spaceId;
    }
    if (recordNav && this.navStack[this.navIndex] !== tabId) {
      this.navStack = this.navStack.slice(0, this.navIndex + 1);
      this.navStack.push(tabId);
      this.navIndex = this.navStack.length - 1;
    }
    this.recordHistory(tab.title, tab.url);
    this.emit('tab');
  }

  goBack() {
    if (this.navIndex > 0) {
      this.navIndex--;
      const id = this.navStack[this.navIndex];
      if (this.state.tabs[id]) {
        this.selectTab(id, false);
        return true;
      }
    }
    return false;
  }

  goForward() {
    if (this.navIndex < this.navStack.length - 1) {
      this.navIndex++;
      const id = this.navStack[this.navIndex];
      if (this.state.tabs[id]) {
        this.selectTab(id, false);
        return true;
      }
    }
    return false;
  }

  openUrl({ title, url, icon = 'globe', targetSpaceId = null, pin = false, inSplit = false }) {
    const spaceId = targetSpaceId || this.state.activeSpaceId;
    const space = this.state.spaces.find((s) => s.id === spaceId) || this.getActiveSpace();

    // Reuse an existing tab in this Space if the exact URL is already open
    const existing = this.getSpaceTabs(space.id).find((t) => t.url === url);
    if (existing) {
      if (inSplit) {
        this.state.splitOpen = true;
        this.state.secondaryView = 'tab';
        this.state.secondaryTabId = existing.id;
        this.emit('split');
        return existing;
      }
      this.selectTab(existing.id);
      return existing;
    }

    const id = 'tab-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const tab = {
      id,
      title: title || url,
      url,
      icon,
      pinned: pin,
      spaceId: space.id
    };
    this.state.tabs[id] = tab;

    if (pin) {
      space.pinnedTabIds.unshift(id);
    } else {
      space.todayTabIds.unshift(id);
    }

    if (inSplit) {
      this.state.splitOpen = true;
      this.state.secondaryView = 'tab';
      this.state.secondaryTabId = id;
      this.emit('split');
    } else {
      this.state.activeSpaceId = space.id;
      this.selectTab(id);
    }
    return tab;
  }

  closeTab(tabId) {
    const tab = this.state.tabs[tabId];
    if (!tab) return;
    const space = this.state.spaces.find((s) => s.id === tab.spaceId);
    if (space) {
      space.pinnedTabIds = space.pinnedTabIds.filter((id) => id !== tabId);
      space.todayTabIds = space.todayTabIds.filter((id) => id !== tabId);
      space.folders.forEach((f) => {
        f.tabIds = f.tabIds.filter((id) => id !== tabId);
      });
    }
    if (this.state.secondaryTabId === tabId) {
      this.state.secondaryTabId = null;
      this.state.secondaryView = 'chat';
    }
    delete this.state.tabs[tabId];

    if (this.state.activeTabId === tabId) {
      const remaining = this.getSpaceTabs(this.state.activeSpaceId);
      if (remaining.length > 0) {
        this.state.activeTabId = remaining[0].id;
      } else {
        this.openUrl({ title: 'New Tab', url: 'vela://newtab', icon: 'spark' });
        return;
      }
    }
    this.emit('tab-close');
  }

  togglePinTab(tabId) {
    const tab = this.state.tabs[tabId];
    if (!tab) return;
    const space = this.state.spaces.find((s) => s.id === tab.spaceId);
    if (!space) return;
    if (tab.pinned) {
      tab.pinned = false;
      space.pinnedTabIds = space.pinnedTabIds.filter((id) => id !== tabId);
      space.folders.forEach((f) => (f.tabIds = f.tabIds.filter((id) => id !== tabId)));
      space.todayTabIds.unshift(tabId);
    } else {
      tab.pinned = true;
      space.todayTabIds = space.todayTabIds.filter((id) => id !== tabId);
      space.pinnedTabIds.unshift(tabId);
    }
    this.emit('pin');
  }

  clearTodayTabs() {
    const space = this.getActiveSpace();
    if (!space || space.todayTabIds.length === 0) return 0;
    const count = space.todayTabIds.length;
    const toRemove = [...space.todayTabIds];
    space.todayTabIds = [];
    toRemove.forEach((id) => delete this.state.tabs[id]);
    if (!this.state.tabs[this.state.activeTabId]) {
      const fallback = this.getSpaceTabs(space.id)[0];
      if (fallback) {
        this.state.activeTabId = fallback.id;
      } else {
        this.openUrl({ title: 'New Tab', url: 'vela://newtab', icon: 'spark' });
        return count;
      }
    }
    this.emit('clear-today');
    return count;
  }

  toggleFolder(folderId) {
    for (const space of this.state.spaces) {
      const f = space.folders.find((item) => item.id === folderId);
      if (f) {
        f.collapsed = !f.collapsed;
        this.emit('folder');
        return;
      }
    }
  }

  updateSpaceTheme(patch) {
    const space = this.getActiveSpace();
    Object.assign(space, patch);
    this.emit('theme');
  }

  addSpace(name, swatch) {
    const id = 'space-' + Date.now().toString(36);
    this.state.spaces.push({
      id,
      name: name.trim() || 'New Space',
      hue: swatch.hue,
      sat: swatch.sat,
      accent: swatch.accent,
      intensity: 0.48,
      grain: 0.045,
      folders: [],
      pinnedTabIds: [],
      todayTabIds: []
    });
    this.state.activeSpaceId = id;
    this.openUrl({ title: 'New Tab', url: 'vela://newtab', icon: 'spark', targetSpaceId: id });
  }

  setAppearance(mode) {
    this.state.appearance = mode;
    this.emit('appearance');
  }

  toggleSidebar() {
    this.state.sidebarCollapsed = !this.state.sidebarCollapsed;
    this.emit('sidebar');
  }

  setSplit(open, secondaryView = null, secondaryTabId = null) {
    this.state.splitOpen = open;
    if (secondaryView) this.state.secondaryView = secondaryView;
    if (secondaryTabId !== null) this.state.secondaryTabId = secondaryTabId;
    this.emit('split');
  }

  setSplitRatio(ratio) {
    this.state.splitRatio = Math.min(0.76, Math.max(0.32, ratio));
    this.emit('split-ratio');
  }

  setBoost(key, patch) {
    this.state.boosts[key] = {
      ...(this.state.boosts[key] || { font: 'sans', scale: 16, tint: 'paper' }),
      ...patch
    };
    this.emit('boost');
  }

  togglePrivacy(key) {
    if (key in this.state.privacy) {
      this.state.privacy[key] = !this.state.privacy[key];
      this.emit('privacy');
    }
  }

  updatePreference(key, value) {
    if (!this.state.preferences) this.state.preferences = {};
    this.state.preferences[key] = value;
    this.emit('preferences');
  }

  clearHistory() {
    this.state.history = [];
    this.emit('history');
  }

  addLinkRule(contains, spaceId) {
    const clean = contains.trim().toLowerCase();
    if (!clean) return;
    this.state.linkRules.push({
      id: 'rule-' + Date.now().toString(36),
      contains: clean,
      spaceId
    });
    this.emit('rules');
  }

  removeLinkRule(id) {
    this.state.linkRules = this.state.linkRules.filter((r) => r.id !== id);
    this.emit('rules');
  }

  updateNotes(patch) {
    Object.assign(this.state.notes, patch);
    this.save(); // Save quietly without re-rendering textarea focus!
  }

  addChatMessage(msg) {
    this.state.chatMessages.push({
      id: 'msg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      ...msg
    });
    if (this.state.chatMessages.length > 40) {
      this.state.chatMessages = this.state.chatMessages.slice(-40);
    }
    this.emit('chat');
  }

  recordHistory(title, url) {
    if (!url || url === 'vela://newtab') return;
    const head = this.state.history[0];
    if (head && head.url === url) return;
    this.state.history.unshift({ title: title || url, url, ts: Date.now() });
    if (this.state.history.length > 30) this.state.history.pop();
  }

  resetAll() {
    this.state = createSeedState();
    this.navStack = [this.state.activeTabId];
    this.navIndex = 0;
    this.emit('reset');
  }
}

export const store = new VelaStore();
