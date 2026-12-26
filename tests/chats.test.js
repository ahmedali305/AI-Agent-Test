'use strict';
/* Chats logic tests: create / title / save / restore / delete / caps / quota. */
const assert = require('assert');
const C = require('../src/chats.js');

function memStorage(quotaBytes = Infinity) {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (String(v).length > quotaBytes) {
        const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e;
      }
      map.set(k, String(v));
    },
    _map: map,
  };
}

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }

check('create + title from first user message (truncated)', () => {
  const chat = C.createChat(1000);
  C.addMessage(chat, 'system', 'المدير أنشأ Agent عام', 1001);
  C.addMessage(chat, 'user', 'اشرح لي فكرة الـAI Agents ببساطة وبأمثلة كتير من الحياة اليومية', 1002);
  assert.ok(chat.title.startsWith('اشرح لي فكرة'));
  assert.ok(chat.title.length <= C.TITLE_MAX);
  C.addMessage(chat, 'user', 'سؤال تاني', 1003);
  assert.ok(chat.title.startsWith('اشرح لي فكرة'), 'title stays from first user msg');
});

check('save + restore round-trip keeps messages, agents, activeId', () => {
  const storage = memStorage();
  const a = C.createChat(2000); C.addMessage(a, 'user', 'هلا', 2001);
  C.addMessage(a, 'assistant', 'أهلًا بيك', 2002); C.noteAgent(a, 'general');
  const b = C.createChat(3000); C.addMessage(b, 'user', 'اكتب كود', 3001);
  const state = { chats: [a, b], activeId: b.id };
  const res = C.saveState(storage, state);
  assert.strictEqual(res.ok, true);
  const loaded = C.loadState(storage);
  assert.strictEqual(loaded.chats.length, 2);
  assert.strictEqual(loaded.activeId, b.id);
  const la = loaded.chats.find((c) => c.id === a.id);
  assert.deepStrictEqual(la.messages.map((m) => m.text), ['هلا', 'أهلًا بيك']);
  assert.deepStrictEqual(la.agents, ['general']);
});

check('empty non-active chats dropped, active draft kept; corrupt loads clean', () => {
  const storage = memStorage();
  const empty = C.createChat(4000);
  const stray = C.createChat(4001);
  C.saveState(storage, { chats: [empty, stray], activeId: empty.id });
  const loaded = C.loadState(storage);
  assert.strictEqual(loaded.chats.length, 1);
  assert.strictEqual(loaded.activeId, empty.id);
  storage.setItem(C.STORAGE_KEY, '{not json');
  assert.deepStrictEqual(C.loadState(storage), { chats: [], activeId: null });
});

check('delete removes chat and clears activeId', () => {
  const a = C.createChat(5000); C.addMessage(a, 'user', 'x', 5001);
  const state = { chats: [a], activeId: a.id };
  assert.strictEqual(C.deleteChat(state, a.id), true);
  assert.strictEqual(state.chats.length, 0);
  assert.strictEqual(state.activeId, null);
});

check('message cap drops oldest, chat cap prunes oldest (active kept)', () => {
  const chat = C.createChat(6000);
  for (let i = 0; i < C.MAX_MESSAGES + 5; i += 1) C.addMessage(chat, 'user', `m${i}`, 6000 + i);
  assert.strictEqual(chat.messages.length, C.MAX_MESSAGES);
  assert.strictEqual(chat.messages[0].text, 'm5');

  const chats = [];
  for (let i = 0; i < C.MAX_CHATS + 3; i += 1) {
    const c = C.createChat(7000 + i); C.addMessage(c, 'user', `c${i}`, 7000 + i); chats.push(c);
  }
  const activeId = chats[0].id; // oldest, but active => never pruned
  C.pruneChats(chats, activeId);
  assert.ok(chats.some((c) => c.id === activeId));
  assert.ok(chats.length <= C.MAX_CHATS + 1);
});

check('quota error prunes oldest chats and retries; total failure is clean', () => {
  const storage = memStorage(900); // tiny quota
  const chats = [];
  for (let i = 0; i < 6; i += 1) {
    const c = C.createChat(8000 + i);
    C.addMessage(c, 'user', 'x'.repeat(120), 8000 + i);
    chats.push(c);
  }
  const state = { chats, activeId: chats[5].id };
  const res = C.saveState(storage, state);
  assert.strictEqual(res.ok, true);
  assert.ok(res.pruned > 0);
  assert.ok(state.chats.some((c) => c.id === chats[5].id), 'active chat survives');

  const dead = memStorage(10); // nothing fits
  const only = C.createChat(9000); C.addMessage(only, 'user', 'hello world hello', 9001);
  const res2 = C.saveState(dead, { chats: [only], activeId: only.id });
  assert.strictEqual(res2.ok, false);
  assert.ok(res2.error);
});

check('historyFor returns last user/assistant turns only', () => {
  const chat = C.createChat(10000);
  C.addMessage(chat, 'system', 'sys', 10001);
  C.addMessage(chat, 'user', 'q1', 10002);
  C.addMessage(chat, 'assistant', 'a1', 10003);
  assert.deepStrictEqual(C.historyFor(chat), [
    { role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' },
  ]);
});

check('open behavior: fresh New Chat by default, last restores (v0.4.6)', () => {
  const a = C.createChat(11000); C.addMessage(a, 'user', 'قديمة', 11001);
  const b = C.createChat(12000); C.addMessage(b, 'user', 'أحدث', 12001);
  const state = { chats: [a, b], activeId: a.id };
  // default / unknown / 'new' => fresh empty draft, state untouched
  for (const behavior of [undefined, 'new', 'bogus']) {
    const draft = C.pickInitialChat(state, behavior, 13000);
    assert.strictEqual(draft.messages.length, 0);
    assert.ok(!state.chats.some((c) => c.id === draft.id), 'draft not in saved list');
  }
  assert.strictEqual(state.activeId, a.id, 'activeId preserved for last mode');
  assert.strictEqual(state.chats.length, 2);
  // 'last' => the saved active chat, even if another is newer
  assert.strictEqual(C.pickInitialChat(state, 'last').id, a.id);
  // 'last' with stale activeId => most recently updated saved chat
  assert.strictEqual(C.pickInitialChat({ chats: [a, b], activeId: 'gone' }, 'last').id, b.id);
  // 'last' with no saved chats => fresh draft; empty chats never restored
  const empty = C.createChat(14000);
  assert.strictEqual(C.pickInitialChat({ chats: [], activeId: null }, 'last').messages.length, 0);
  assert.strictEqual(
    C.pickInitialChat({ chats: [empty], activeId: empty.id }, 'last').id !== empty.id, true);
  assert.strictEqual(C.normalizeOpenBehavior('last'), 'last');
  assert.strictEqual(C.normalizeOpenBehavior('new'), 'new');
  assert.strictEqual(C.normalizeOpenBehavior(undefined), 'new');
});

check('openBehavior survives export; invalid exports as new (v0.4.6)', () => {
  const Library = require('../src/library.js');
  const mk = (openBehavior) => Library.buildExport({
    chats: [], memories: [], prompts: [], settings: { openBehavior, brains: [] },
  }).settings.openBehavior;
  assert.strictEqual(mk('last'), 'last');
  assert.strictEqual(mk('new'), 'new');
  assert.strictEqual(mk('bogus'), 'new');
  assert.strictEqual(mk(undefined), 'new');
});

check('side drawer structure: select closes, delete does not (v0.4.6)', () => {
  const fs = require('fs');
  const html = fs.readFileSync(__dirname + '/../src/index.html', 'utf8');
  const css = fs.readFileSync(__dirname + '/../src/styles.css', 'utf8');
  const app = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
  assert.ok(html.includes('class="chats-drawer"'), 'drawer aside present');
  assert.ok(html.includes('class="panel-body"') && html.includes('class="chat-column"'),
    'drawer + chat column share a flex row');
  assert.ok(html.indexOf('chats-drawer') < html.indexOf('chat-column'),
    'drawer first in DOM (inline-start side in RTL)');
  assert.ok(!html.includes('chats-panel'), 'old top-drop panel gone');
  assert.ok(css.includes('body.chats-open .chats-drawer { width:168px'),
    'drawer opens as a 168px side column');
  assert.ok(css.includes('.chat-column { flex:1; min-width:0'),
    'chat column reflows beside the drawer');
  const openChatBody = app.slice(app.indexOf('function openChat'));
  assert.ok(openChatBody.indexOf('setChatsPanelOpen(false)')
    < openChatBody.indexOf('activeChat = chat'),
    'selecting a conversation closes the drawer');
  assert.ok(app.includes('e.stopPropagation(); deleteSavedChat(chat.id)'),
    'delete button does not trigger selection');
  assert.ok(app.includes("else if (isChatsPanelOpen()) setChatsPanelOpen(false)"),
    'Esc closes the drawer');
});


check('pinned chats sort first, unpin restores normal order (v0.4.8)', () => {
  const mk = (id, updatedAt, pinned = false, pinnedAt = null) => ({
    id, title: id, createdAt: updatedAt, updatedAt, pinned, pinnedAt,
    agents: [], messages: [{ role: 'user', text: id, ts: updatedAt }],
  });
  const chats = [mk('newest', 300), mk('old-pinned', 100, true, 500), mk('mid', 200)];
  assert.deepStrictEqual(C.sortChats(chats).map((c) => c.id),
    ['old-pinned', 'newest', 'mid'], 'pinned beats recency');
  const two = [mk('a', 100, true, 400), mk('b', 50, true, 600), mk('c', 999)];
  assert.deepStrictEqual(C.sortChats(two).map((c) => c.id), ['b', 'a', 'c'],
    'within pinned: most recently pinned first');
  const state = { chats: [mk('x', 100), mk('y', 200)], activeId: 'y' };
  const toggled = C.togglePin(state, 'x', 1000);
  assert.strictEqual(toggled.pinned, true);
  assert.strictEqual(toggled.pinnedAt, 1000);
  assert.strictEqual(toggled.updatedAt, 100, 'pinning is not activity');
  assert.deepStrictEqual(C.sortChats(state.chats).map((c) => c.id), ['x', 'y']);
  C.togglePin(state, 'x', 2000);
  assert.strictEqual(state.chats[0].pinned, false);
  assert.strictEqual(state.chats[0].pinnedAt, null);
  assert.deepStrictEqual(C.sortChats(state.chats).map((c) => c.id), ['y', 'x'],
    'unpin returns to activity order');
  assert.strictEqual(C.togglePin(state, 'missing'), null);
});

check('pin migration + persistence + export/import (v0.4.8)', () => {
  const Library = require('../src/library.js');
  // Old saved chat without pinned fields migrates to unpinned
  const storage = memStorage();
  storage.setItem(C.STORAGE_KEY, JSON.stringify({
    chats: [{ id: 'old1', title: 'قديمة', createdAt: 1, updatedAt: 2, agents: [],
      messages: [{ role: 'user', text: 'سلام', ts: 2 }] }],
    activeId: 'old1',
  }));
  const loaded = C.loadState(storage);
  assert.strictEqual(loaded.chats[0].pinned, false, 'migration: unpinned default');
  assert.strictEqual(loaded.chats[0].pinnedAt, null);
  // Pin, persist, reload
  C.togglePin(loaded, 'old1', 5000);
  C.saveState(storage, loaded);
  const reloaded = C.loadState(storage);
  assert.strictEqual(reloaded.chats[0].pinned, true, 'pin persists in localStorage');
  assert.strictEqual(reloaded.chats[0].pinnedAt, 5000);
  // Export carries the flag; import normalize preserves it
  const data = Library.buildExport({
    chats: reloaded.chats, memories: [], prompts: [], settings: { brains: [] },
  });
  assert.strictEqual(data.chats[0].pinned, true, 'export preserves pinned');
  const imported = data.chats.map((c) => C.normalizeChat(c));
  assert.strictEqual(imported[0].pinned, true, 'import preserves pinned');
  assert.strictEqual(imported[0].pinnedAt, 5000);
  // Pinned chats are never pruned
  const many = Array.from({ length: 55 }, (_, i) => ({
    id: `c${i}`, title: `c${i}`, createdAt: i, updatedAt: i,
    pinned: i === 0, pinnedAt: i === 0 ? 9999 : null, agents: [],
    messages: [{ role: 'user', text: 'x', ts: i }],
  }));
  C.pruneChats(many, 'c54', 50);
  assert.ok(many.some((c) => c.id === 'c0'), 'oldest pinned survives pruning');
});

check('pin button wiring: no open/switch/close on toggle (v0.4.8)', () => {
  const fs = require('fs');
  const app = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
  assert.ok(app.includes("pin.title = chat.pinned ? t('unpin') : t('pin')"),
    'pin tooltips via i18n');
  assert.ok(app.includes('Chats.togglePin(chatState, chat.id)'), 'toggle wired');
  const pinBlock = app.slice(app.indexOf("pin.addEventListener('click'"));
  assert.ok(pinBlock.indexOf('e.stopPropagation()') < pinBlock.indexOf('togglePin'),
    'pin click cannot select the chat');
  assert.ok(!pinBlock.slice(0, 400).includes('setChatsPanelOpen'),
    'pin toggle does not close the drawer');
  assert.ok(app.includes('Chats.sortChats(saved)'), 'drawer renders pinned-first');
});

console.log(`\n${passed}/${passed} chats tests passed`);

// v0.7.5 delete-all regression: composer/new-chat always usable
{
  const fs = require('fs'); const path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(css.includes('.hamburger-menu.hidden{visibility:hidden;pointer-events:none}'),
    'hidden sidebar never intercepts');
  assert.ok(app.includes('function focusComposerSoon()'), 'focus helper');
  assert.ok(app.includes('closeHamburgerMenu();\n  focusComposerSoon();'),
    'delete-all closes sidebar and refocuses composer');
  assert.ok(!app.includes('already a fresh draft'), 'new chat never no-ops');
  assert.ok(app.includes('c.id !== activeChat.id'), 'delete-all keeps current chat');
  console.log('ok - delete-all composer/new-chat regression');
}
