const assert = require('assert');
const C = require('../src/clipboard-menu.js');
let n = 0;
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n++; };

/* Paste visibility — Ahmed: only when something was copied */
eq(C.shouldShowPaste({ editable: true, hasText: true }), true, 'text+editable shows');
eq(C.shouldShowPaste({ editable: true, hasText: false, hasImage: false }), false, 'empty clipboard hides');
eq(C.shouldShowPaste({ editable: false, hasText: true }), false, 'non-editable hides');
eq(C.shouldShowPaste({ editable: true, hasImage: true, isComposer: true }), true, 'image into composer');
eq(C.shouldShowPaste({ editable: true, hasImage: true, isComposer: false }), false, 'image into settings key field hides');
eq(C.shouldShowPaste({}), false, 'no opts hides');

/* Password (API key) fields are editable targets */
assert.ok(C.EDITABLE_SELECTOR.includes('input[type="password"]'), 'password selector'); n++;
assert.ok(C.EDITABLE_SELECTOR.includes('textarea'), 'textarea selector'); n++;

/* Insert at cursor / replace selection */
eq(C.insertIntoValue('hello world', 5, 5, ','), { value: 'hello, world', caret: 6 });
eq(C.insertIntoValue('AIzaOLDKEY', 0, 10, 'AIzaNEW'), { value: 'AIzaNEW', caret: 7 });
eq(C.insertIntoValue('abc', null, null, 'X'), { value: 'abcX', caret: 4 });
eq(C.insertIntoValue('', 0, 0, 'key123'), { value: 'key123', caret: 6 });
eq(C.insertIntoValue('abcdef', 4, 2, 'Z'), { value: 'abZef', caret: 3 });

console.log(`clipboard.test.js: ${n} checks passed`);
