/* Clipboard context-menu decisions (v0.6.1 hotfix).
   Ahmed live: Paste showed but did nothing in Settings — the API-key
   field is type=password (excluded from the old editable selector)
   and navigator.clipboard.readText() is blocked in Electron/file://.
   Paste must appear ONLY when the clipboard really has content. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NemoClipboard = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  /* Text-like inputs incl. password (API keys!), url, email, search. */
  const EDITABLE_SELECTOR = [
    'textarea',
    'input:not([type])',
    'input[type="text"]',
    'input[type="password"]',
    'input[type="url"]',
    'input[type="email"]',
    'input[type="search"]',
    'input[type="tel"]',
    'input[type="number"]',
    '[contenteditable="true"]',
    '[contenteditable=""]',
  ].join(', ');

  /* Paste item visibility: clipboard must actually hold something.
     Text pastes into any editable; an image pastes only into the
     composer (as an attachment), never into a settings field. */
  function shouldShowPaste(opts) {
    const o = opts || {};
    if (!o.editable) return false;
    if (o.hasText) return true;
    if (o.hasImage && o.isComposer) return true;
    return false;
  }

  /* Insert text into a value at [start,end), return new value+caret.
     Handles null selection (append) and reversed ranges. */
  function insertIntoValue(value, start, end, text) {
    const v = String(value == null ? '' : value);
    let s = (start == null || isNaN(start)) ? v.length : Math.max(0, Math.min(v.length, start));
    let e = (end == null || isNaN(end)) ? s : Math.max(0, Math.min(v.length, end));
    if (e < s) { const tmp = s; s = e; e = tmp; }
    const insert = String(text == null ? '' : text);
    return { value: v.slice(0, s) + insert + v.slice(e), caret: s + insert.length };
  }

  return { EDITABLE_SELECTOR, shouldShowPaste, insertIntoValue };
});
