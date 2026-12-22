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

console.log(`\n${passed}/7 chats tests passed`);
