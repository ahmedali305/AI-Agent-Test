'use strict';
const assert = require('assert');
const Reminders = require('../src/reminders.js');
let n = 0;
function pass(name) { n += 1; console.log(`ok ${n} - ${name}`); }

/* Fixed now: Tuesday 2026-12-22 10:30 local (so Friday = Dec 25).
   Local construction keeps expectations timezone-independent. */
const NOW = new Date(2026, 11, 22, 10, 30, 0).getTime();
assert.strictEqual(new Date(NOW).getDay(), 2, 'fixed now is a Tuesday');
const at = (y, mo, d, h = 9, mi = 0) => new Date(y, mo - 1, d, h, mi, 0).getTime();
function check(text, dueAt, title, now = NOW) {
  const r = Reminders.parseReminder(text, now);
  assert.ok(r, `expected a reminder for: ${text}`);
  assert.strictEqual(r.dueAt, dueAt, `${text} -> ${new Date(r.dueAt)}`);
  if (title !== undefined) assert.strictEqual(r.title, title, text);
  return r;
}

// Arabic: the exact shapes Ahmed uses
check('فكرني بكرة 9 اشرب ميه', at(2026, 12, 23, 9), 'اشرب ميه');
check('فكرني بعد ساعة اشرب ميه', NOW + 36e5, 'اشرب ميه');
check('فكرني بعد نص ساعة اشرب ميه', NOW + 18e5);
check('فكرني كمان 10 دقايق اشرب ميه', NOW + 6e5);
check('فكرني بعد ساعتين ونص اشرب ميه', NOW + 2.5 * 36e5);
check('فكرني بعد ٣٠ دقيقة اشرب ميه', NOW + 18e5);
check('فكرني بعد خمس دقايق اشرب ميه', NOW + 3e5);
check('فكرني بعد خمسة وعشرين دقيقة اشرب ميه', NOW + 25 * 6e4);
check('فكرني 9 الصبح اشرب ميه', at(2026, 12, 23, 9)); // today 9am already past
check('فكرني 9 بالليل اشرب ميه', at(2026, 12, 22, 21));
check('فكرني بكرة الساعة 9 ونص بالليل اشرب ميه', at(2026, 12, 23, 21, 30));
check('فكرني بكرة 21:00 اشرب ميه', at(2026, 12, 23, 21));
check('فكرني بكرة 3 اكلم الدكتور', at(2026, 12, 23, 15), 'اكلم الدكتور');
check('فكرني الجمعة 9 الصبح اشرب ميه', at(2026, 12, 25, 9));
check('فكرني يوم الجمعة الساعة تسعة الصبح اشرب ميه', at(2026, 12, 25, 9), 'اشرب ميه');
check('فكرني بعد بكرة اشرب ميه', at(2026, 12, 24, 9));
check('فكرني النهاردة بالليل اشرب ميه', at(2026, 12, 22, 20));
check('فكرني الليلة 9 اشرب ميه', at(2026, 12, 22, 21));
check('فكرني بكرة بالليل 9 اشرب ميه', at(2026, 12, 23, 21), 'اشرب ميه');
check('فكرني بكرة الصبح اشرب ميه', at(2026, 12, 23, 9), 'اشرب ميه');
check('فكرني 25 ديسمبر الساعة 9 الصبح اشرب ميه', at(2026, 12, 25, 9));
check('فكرني 25/12 اشرب ميه', at(2026, 12, 25, 9));
check('فكرني يوم 25 اشرب ميه', at(2026, 12, 25, 9));
check('فكرني يوم 10 اشرب ميه', at(2027, 1, 10, 9)); // rolls to next month
check('فكرني 9 الا ربع بالليل اشرب ميه', at(2026, 12, 22, 20, 45));
check('فكرني الساعة الاربع اشرب ميه', at(2026, 12, 22, 16)); // 4 o'clock, not Wednesday
check('فكرني بعد اسبوع اشرب ميه', NOW + 7 * 864e5);
check('فكرني بعد يومين الساعة 9 الصبح اشرب ميه', at(2026, 12, 24, 9));
check('فكرني بعد شهر اشرب ميه', at(2027, 1, 22, 10, 30));
check('فكرني بعد ساعة', NOW + 36e5, 'تذكير'); // default title
check('ممكن تفكرني بكرة 9 اشرب ميه من فضلك', at(2026, 12, 23, 9), 'اشرب ميه');
check('فكرني اني اشرب ميه بكرة 9', at(2026, 12, 23, 9), 'اشرب ميه');
check('ذكّرني غداً الساعة ٩ صباحاً أشرب الماء', at(2026, 12, 23, 9), 'أشرب الماء');
pass('arabic reminder parsing');

// English
check('remind me tomorrow at 9 to drink water', at(2026, 12, 23, 9), 'drink water');
check('remind me in 30 minutes to drink water', NOW + 18e5, 'drink water');
check('remind me at 9pm to drink water', at(2026, 12, 22, 21));
check('remind me at 9 to drink water', at(2026, 12, 22, 21)); // bare hour: next 9
check('remind me at 11 to drink water', at(2026, 12, 22, 11));
check('remind me next Friday at 9am to drink water', at(2026, 12, 25, 9));
check('remind me on December 25 at 9 to drink water', at(2026, 12, 25, 9));
check('remind me on the 25th to drink water', at(2026, 12, 25, 9));
check('remind me tomorrow half past nine to drink water', at(2026, 12, 23, 9, 30));
check('remind me in an hour and a half to drink water', NOW + 1.5 * 36e5);
check('remind me in five minutes to drink water', NOW + 3e5);
check('set a reminder for tomorrow at 9 to drink water', at(2026, 12, 23, 9), 'drink water');
check('remind me in 2 weeks to drink water', NOW + 14 * 864e5);
pass('english reminder parsing');

// French / Spanish / German
check("rappelle-moi demain à 9h de boire de l'eau", at(2026, 12, 23, 9), "boire de l'eau");
check('rappelle-moi dans 30 minutes de boire', NOW + 18e5, 'boire');
check('rappelle-moi vendredi prochain à 21h30 de boire', at(2026, 12, 25, 21, 30));
check('rappelle-moi le 25 décembre à 9h de boire', at(2026, 12, 25, 9), 'boire');
check('rappelle-moi le 25 janvier de boire', at(2027, 1, 25, 9), 'boire');
check('recuérdame mañana a las 9 beber agua', at(2026, 12, 23, 9), 'beber agua');
check('recuérdame en 30 minutos beber agua', NOW + 18e5);
check('recuérdame el viernes a las 21:00 beber agua', at(2026, 12, 25, 21));
check('recuérdame el 25 de diciembre a las 9 beber agua', at(2026, 12, 25, 9), 'beber agua');
check('erinnere mich morgen um 9 Uhr Wasser zu trinken', at(2026, 12, 23, 9), 'Wasser zu trinken');
check('erinnere mich in 30 Minuten Wasser zu trinken', NOW + 18e5);
check('erinnere mich in einer Stunde Wasser zu trinken', NOW + 36e5);
check('erinnere mich am Freitag um 21 Uhr Wasser zu trinken', at(2026, 12, 25, 21));
check('erinnere mich am 25. Dezember um 9 Uhr Wasser zu trinken', at(2026, 12, 25, 9), 'Wasser zu trinken');
check('erinnere mich morgen um 9.30 Uhr Wasser zu trinken', at(2026, 12, 23, 9, 30));
check('erinnere mich morgen halb zehn Wasser zu trinken', at(2026, 12, 23, 9, 30));
pass('french/spanish/german reminder parsing');

// Weekday edge cases: today counts while the time is ahead,
// otherwise it rolls a week; «الجاية» on that day also rolls.
const FRI = at(2026, 12, 25, 10, 30);
check('فكرني الجمعة 9 بالليل اشرب ميه', at(2026, 12, 25, 21), undefined, FRI);
check('فكرني الجمعة 9 الصبح اشرب ميه', at(2027, 1, 1, 9), undefined, FRI);
check('فكرني الجمعة الجاية 9 بالليل اشرب ميه', at(2027, 1, 1, 21), undefined, FRI);
pass('weekday rollover');

// Intent vs parse, anti-hijack
assert.strictEqual(Reminders.detectReminderIntent('فكرني اشرب ميه'), true);
assert.strictEqual(Reminders.parseReminder('فكرني اشرب ميه', NOW), null,
  'intent without a time -> null so the app can ask when');
assert.strictEqual(Reminders.detectReminderIntent('اشرب ميه بكرة 9'), false);
assert.strictEqual(Reminders.parseReminder('اشرب ميه بكرة 9', NOW), null);
assert.strictEqual(Reminders.detectReminderIntent('ازاي اعمل تذكير؟'), false);
assert.strictEqual(Reminders.detectReminderIntent('how do I set a reminder?'), false);
assert.strictEqual(Reminders.detectReminderIntent('الغي التذكير'), false);
assert.strictEqual(Reminders.detectReminderIntent('cancel the reminder'), false);
assert.strictEqual(Reminders.detectReminderIntent('فكرتني بكرة 9'), false);
assert.strictEqual(Reminders.detectReminderIntent("j'ai un rappel demain"), false);
assert.strictEqual(Reminders.detectReminderIntent('كيف حالك، فكرني بكرة 9 اشرب ميه'), true);
assert.strictEqual(Reminders.parseReminder('فكرني النهاردة 9 الصبح اشرب ميه', NOW), null,
  'explicit today + past fixed time -> null, never silently moved');
assert.strictEqual(Reminders.parseReminder('remind me today at 9am to drink', NOW), null);
assert.strictEqual(Reminders.parseReminder('فكرني بكرة 25:00 اشرب ميه', NOW), null,
  'broken clock -> null');
assert.strictEqual(Reminders.parseReminder('', NOW), null);
assert.strictEqual(Reminders.parseReminder(null, NOW), null);
pass('intent detection + anti-hijack');

// formatDue
assert.strictEqual(Reminders.formatDue(NOW + 18e5, NOW, 'ar'), 'بعد 30 دقيقة');
assert.strictEqual(Reminders.formatDue(NOW + 18e5, NOW, 'en'), 'in 30 minutes');
assert.strictEqual(Reminders.formatDue(NOW + 18e5, NOW, 'fr'), 'dans 30 minutes');
assert.strictEqual(Reminders.formatDue(NOW + 18e5, NOW, 'es'), 'en 30 minutos');
assert.strictEqual(Reminders.formatDue(NOW + 18e5, NOW, 'de'), 'in 30 Minuten');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 21), NOW, 'ar'), 'النهاردة 9:00 بالليل');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 21), NOW, 'en'), 'today at 9:00 PM');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 21), NOW, 'fr'), "aujourd'hui à 21:00");
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 21), NOW, 'es'), 'hoy a las 21:00');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 21), NOW, 'de'), 'heute um 21:00 Uhr');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 23, 9), NOW, 'ar'), 'بكرة 9:00 الصبح');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 23, 9), NOW, 'en'), 'tomorrow at 9:00 AM');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 25, 9), NOW, 'ar'), 'الجمعة 9:00 الصبح');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 25, 9), NOW, 'en'), 'Friday at 9:00 AM');
assert.strictEqual(Reminders.formatDue(at(2027, 1, 15, 9), NOW, 'ar'), '15 يناير 2027 9:00 الصبح');
assert.strictEqual(Reminders.formatDue(at(2027, 1, 15, 9), NOW, 'en'), 'January 15, 2027 at 9:00 AM');
assert.strictEqual(Reminders.formatDue(at(2027, 1, 15, 9), NOW, 'de'), '15. Januar 2027 um 9:00 Uhr');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 22, 8), NOW, 'ar'), 'فات معاده: النهاردة 8:00 الصبح');
assert.strictEqual(Reminders.formatDue(at(2026, 12, 23, 9), NOW), 'بكرة 9:00 الصبح',
  'default lang is Arabic (app default)');
assert.strictEqual(Reminders.formatDue(Date.now() + 18e5, 'en'), 'in 30 minutes',
  'lang may be the second argument');
assert.strictEqual(Reminders.formatDue('nope', NOW, 'ar'), '');
pass('formatDue');

// toICS
const due = at(2026, 12, 23, 9);
const ics = Reminders.toICS([
  { id: 'r1', title: 'اشرب ميه, كتير; دلوقتي', dueAt: due, description: 'سطر\nتاني' },
], { now: NOW });
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
assert.ok(!/(^|[^\r])\n/.test(ics), 'CRLF line endings only');
assert.ok(ics.includes('UID:r1@nemo-ai'));
const stamp = new Date(due).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
assert.ok(ics.includes(`DTSTART:${stamp}`), 'DTSTART is UTC');
assert.ok(ics.includes('SUMMARY:اشرب ميه\\, كتير\\; دلوقتي'), 'RFC 5545 escaping');
assert.ok(ics.includes('DESCRIPTION:سطر\\nتاني'));
assert.ok(ics.includes('BEGIN:VALARM') && ics.includes('TRIGGER:-PT0M'));
const longTitle = 'فكرني اشرب ميه واكل واتمرن واذاكر واكلم الدكتور واراجع المشروع كله من الاول للاخر النهارده';
const folded = Reminders.toICS([{ title: longTitle, dueAt: due }], { now: NOW });
for (const line of folded.split('\r\n')) {
  assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `folded line <= 75 octets: ${line}`);
}
assert.ok(folded.replace(/\r\n /g, '').includes(`SUMMARY:${longTitle}`),
  'unfolding restores the title');
assert.strictEqual(
  Reminders.toICS([{ title: 'x', dueAt: due }], { now: NOW }),
  Reminders.toICS({ title: 'x', dueAt: due }, { now: NOW }),
  'single object accepted, deterministic UID');
const empty = Reminders.toICS([], { now: NOW });
assert.ok(empty.includes('BEGIN:VCALENDAR') && !empty.includes('VEVENT'));
pass('toICS export');

console.log(`reminders: ${n} checks passed`);
