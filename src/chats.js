'use strict';
/* Nemo AI chats core: multiple saved conversations, local only.
   Pure logic (no DOM) so it is unit-testable in Node, like brains.js.
   Storage shape (localStorage key nemo_chats_v1):
     { chats: [{id,title,createdAt,updatedAt,pinned,pinnedAt,
                 agents:[agentId],
                 messages:[{role:'user'|'assistant'|'system', text, ts}]}],
       activeId }
   pinned/pinnedAt (v0.4.8): pinned chats sort to the top of the
   saved list. Old chats without the fields migrate to unpinned.
   Attached images are NOT stored as base64 (would blow the ~5MB
   localStorage quota fast); the message text carries a '[صورة مرفقة]'
   note instead. The live image still goes to the cloud brain once. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoChats = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const STORAGE_KEY = 'nemo_chats_v1';
  const MAX_CHATS = 50;          // oldest (by updatedAt) pruned beyond this
  const MAX_MESSAGES = 200;      // per chat; oldest dropped beyond this
  const TITLE_MAX = 42;

  let counter = 0;
  function makeId(now) {
    counter += 1;
    return `c${now.toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  }

  function createChat(now = Date.now()) {
    return { id: makeId(now), title: 'محادثة جديدة', createdAt: now, updatedAt: now, pinned: false, pinnedAt: null, agents: [], messages: [] };
  }

  function titleFromText(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'محادثة جديدة';
    return clean.length > TITLE_MAX ? `${clean.slice(0, TITLE_MAX - 1)}…` : clean;
  }

  /* Append a message; sets the title from the first user message.
     Returns the chat. Caps messages at MAX_MESSAGES (oldest dropped). */
  function addMessage(chat, role, text, now = Date.now(), meta = null) {
    const isFirstUser = role === 'user' && !chat.messages.some((m) => m.role === 'user');
    const msg = { role, text: String(text == null ? '' : text), ts: now };
    if (meta && Array.isArray(meta.sources) && meta.sources.length) {
      msg.sources = meta.sources.slice(0, 5).map((src) => ({
        title: String(src.title || ''), url: String(src.url || ''),
        domain: String(src.domain || ''), source: String(src.source || ''),
      }));
    }
    if (meta && meta.confidence) msg.confidence = String(meta.confidence);
    chat.messages.push(msg);
    if (chat.messages.length > MAX_MESSAGES) {
      chat.messages.splice(0, chat.messages.length - MAX_MESSAGES);
    }
    if (isFirstUser) chat.title = titleFromText(text);
    chat.updatedAt = now;
    return chat;
  }

  function noteAgent(chat, agentId) {
    if (agentId && !chat.agents.includes(agentId)) chat.agents.push(agentId);
  }

  /* Keep at most MAX_CHATS, pruning oldest by updatedAt.
     The active chat is never pruned. Returns pruned count. */
  function pruneChats(chats, activeId, max = MAX_CHATS) {
    let pruned = 0;
    const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
    const keep = new Set();
    for (const c of sorted) {
      if (keep.size < max || c.id === activeId || c.pinned) keep.add(c.id);
    }
    for (let i = chats.length - 1; i >= 0; i -= 1) {
      if (!keep.has(chats[i].id)) { chats.splice(i, 1); pruned += 1; }
    }
    return pruned;
  }

  function isValidChat(c) {
    return !!c && typeof c.id === 'string' && Array.isArray(c.messages);
  }

  function normalizeChat(c) {
    return {
      id: c.id,
      title: typeof c.title === 'string' && c.title ? c.title : 'محادثة جديدة',
      createdAt: c.createdAt || c.updatedAt || Date.now(),
      updatedAt: c.updatedAt || c.createdAt || Date.now(),
      pinned: c.pinned === true,
      pinnedAt: c.pinned === true && Number.isFinite(c.pinnedAt) ? c.pinnedAt : null,
      agents: Array.isArray(c.agents) ? c.agents.filter((a) => typeof a === 'string') : [],
      messages: c.messages
        .filter((m) => m && ['user', 'assistant', 'system'].includes(m.role))
        .slice(-MAX_MESSAGES)
        .map((m) => {
          const msg = { role: m.role, text: String(m.text == null ? '' : m.text), ts: m.ts || 0 };
          if (Array.isArray(m.sources) && m.sources.length) {
            msg.sources = m.sources.slice(0, 5)
              .filter((src) => src && /^https:\/\//.test(String(src.url || '')))
              .map((src) => ({ title: String(src.title || ''), url: String(src.url), domain: String(src.domain || ''), source: String(src.source || '') }));
          }
          if (m.confidence) msg.confidence = String(m.confidence);
          return msg;
        }),
    };
  }

  /* Load state from a localStorage-like object. Corrupt/missing data
     yields a clean empty state (settings/brains live under another key
     and are never touched here). Empty chats are dropped except the active draft, so reopening after '+ محادثة جديدة' stays on the fresh chat. */
  function loadState(storage) {
    let raw = null;
    try { raw = storage.getItem(STORAGE_KEY); } catch (_) { raw = null; }
    if (!raw) return { chats: [], activeId: null };
    try {
      const data = JSON.parse(raw);
      const chats = (Array.isArray(data.chats) ? data.chats : [])
        .filter(isValidChat).map(normalizeChat)
        .filter((c) => c.messages.length > 0 || c.id === data.activeId);
      pruneChats(chats, data.activeId);
      const activeId = chats.some((c) => c.id === data.activeId)
        ? data.activeId
        : (chats.length ? [...chats].sort((a, b) => b.updatedAt - a.updatedAt)[0].id : null);
      return { chats, activeId };
    } catch (_) {
      return { chats: [], activeId: null };
    }
  }

  /* Save state; on quota errors prune oldest chats and retry.
     Returns { ok, pruned, error } — never throws. */
  function saveState(storage, state) {
    const chats = state.chats.filter((c) => c.messages.length > 0 || c.id === state.activeId);
    let pruned = pruneChats(chats, state.activeId);
    state.chats = chats;
    for (;;) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify({ chats: state.chats, activeId: state.activeId }));
        return { ok: true, pruned, error: null };
      } catch (err) {
        // Drop the oldest non-active chat and retry; give up cleanly.
        const candidates = state.chats
          .filter((c) => c.id !== state.activeId && !c.pinned)
          .sort((a, b) => a.updatedAt - b.updatedAt);
        if (!candidates.length) return { ok: false, pruned, error: err };
        const dropId = candidates[0].id;
        state.chats = state.chats.filter((c) => c.id !== dropId);
        pruned += 1;
      }
    }
  }

  /* What the app opens on (v0.4.6, Ahmed's request): 'new' (default)
     starts a fresh empty draft on every launch — old chats stay saved
     in the list; 'last' restores the last active conversation (the
     pre-v0.4.6 behavior). Anything unknown normalizes to 'new'. */
  function normalizeOpenBehavior(value) {
    return value === 'last' ? 'last' : 'new';
  }

  /* Pick the chat active at launch. 'new' returns a fresh draft that
     is NOT added to state.chats (it joins the saved list only when
     its first message is persisted) and leaves state.activeId
     untouched, so switching the setting back to 'last' still finds
     the previous conversation. 'last' returns the saved active chat,
     else the most recently updated saved chat, else a fresh draft. */
  function pickInitialChat(state, behavior, now = Date.now()) {
    const saved = ((state && state.chats) || []).filter((c) => c.messages.length > 0);
    if (normalizeOpenBehavior(behavior) === 'last' && saved.length) {
      return saved.find((c) => c.id === state.activeId)
        || [...saved].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    }
    return createChat(now);
  }

  /* Saved-list order (v0.4.8): pinned first (most recently pinned
     first), then the rest by recent activity. Unpinning returns a
     chat to its normal activity position. Pure — returns a copy. */
  function sortChats(chats) {
    return [...(chats || [])].sort((a, b) => {
      const aPinned = a.pinned === true;
      const bPinned = b.pinned === true;
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      if (aPinned && bPinned) {
        const byPin = (b.pinnedAt || b.updatedAt || 0) - (a.pinnedAt || a.updatedAt || 0);
        if (byPin) return byPin;
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  /* Toggle pin. Deliberately does NOT touch updatedAt: pinning is
     organization, not activity, so unpin restores the exact normal
     position and export/import merge (newer updatedAt wins) is not
     fooled. Returns the chat, or null when id is unknown. */
  function togglePin(state, id, now = Date.now()) {
    const chat = (state.chats || []).find((c) => c.id === id);
    if (!chat) return null;
    chat.pinned = chat.pinned !== true;
    chat.pinnedAt = chat.pinned ? now : null;
    return chat;
  }

  function deleteChat(state, id) {
    const before = state.chats.length;
    state.chats = state.chats.filter((c) => c.id !== id);
    if (state.activeId === id) state.activeId = null;
    return state.chats.length < before;
  }

  /* Delete EVERY saved chat including pinned (v0.7.4 trash button).
     Caller confirms first. Returns {deleted, pinned} counts and
     leaves the state with one fresh empty chat active. */
  function deleteAllChats(state, now = Date.now()) {
    const deleted = (state.chats || []).filter((c) => c.messages && c.messages.length).length;
    const pinned = (state.chats || []).filter((c) => c.pinned).length;
    const fresh = createChat(now);
    state.chats = [fresh];
    state.activeId = fresh.id;
    return { deleted, pinned, fresh };
  }

  /* Brain context for a chat: last N user/assistant turns only. */
  function historyFor(chat, limit = 10) {
    return chat.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-limit)
      .map((m) => ({ role: m.role, content: m.text }));
  }

  return {
    STORAGE_KEY, MAX_CHATS, MAX_MESSAGES, TITLE_MAX,
    createChat, titleFromText, addMessage, noteAgent,
    pruneChats, loadState, saveState, deleteChat, historyFor,
    normalizeChat, sortChats, togglePin, deleteAllChats,
    normalizeOpenBehavior, pickInitialChat,
  };
});
