'use strict';
const assert = require('assert');
const E = require('../src/encyclopedia.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n += 1; };
ok(E.DOMAINS.length >= 24, '24+ domains all subjects');
ok(E.detectCurriculum('منهج اولى ابتدائي مصر').country === 'Egypt', 'egypt');
ok(E.detectCurriculum('منهج اولى ابتدائي مصر').level === '1st primary', 'level');
ok(E.detectCurriculum('بكالوريا المغرب').country === 'Morocco', 'morocco');
ok(E.parseDrugIntent('الماده الفعاله ل Panadol').drug === 'Panadol', 'drug intent');
ok(E.parseBookIntent('هات كتاب Pride and Prejudice').query.includes('Pride'), 'book intent');
const books = E.parseGutenberg({ results: [{ id: 1342, title: 'Pride and Prejudice',
  authors: [{ name: 'Jane Austen' }], formats: { 'application/epub+zip': 'https://x/book.epub' } }] });
ok(books[0].download === 'https://x/book.epub' && /legal/.test(books[0].source), 'gutenberg legal');
const ol = E.parseOpenLibrary({ docs: [{ title: 'T', author_name: ['A'], key: '/works/OL1' }] });
ok(ol[0].url === 'https://openlibrary.org/works/OL1', 'openlibrary');
const fda = E.parseFda({ results: [{ openfda: { brand_name: ['Panadol'], generic_name: ['acetaminophen'] },
  active_ingredient: ['Acetaminophen 500 mg'] }] });
ok(fda.generic === 'acetaminophen' && /500/.test(fda.active), 'fda parse');
ok(/مش تشخيص/.test(E.MEDICAL_DISCLAIMER), 'medical disclaimer');
ok(/NEVER diagnose/.test(E.DOMAINS.find((d) => d.id === 'medicine').persona), 'no diagnosis persona');
console.log(`encyclopedia: ${n} checks passed`);
