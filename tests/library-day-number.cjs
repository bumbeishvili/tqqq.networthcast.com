/*
 * The library's day number of a date (DAY_NUMBER_FN in js/strategy-library-code.js): the days since 1970-01-01
 * worked out from the digits, in place of reading the text as a date at every close.
 *
 *   node tests/library-day-number.cjs
 *
 * It is read out of an entry's own text, so what is tested is what runs. Held to Date.parse on every day of
 * 1900-2100 and on every date of the price history, with the weekday and the week the entries take from it.
 */
const { CODE, data } = require('./library-harness.cjs');

let failed = 0;
const ck = (name, ok, detail) => { if (!ok) { failed++; console.log('FAIL ' + name + (detail ? ': ' + detail : '')); } };

// The function as an entry carries it: the weekly rows' check holds one in every entry with that check.
const HEAD = 'const logDayNumber = p.weeklyDisplay ? ', TAIL = ' : null;';
const sourceIn = (code) => { const from = code.indexOf(HEAD), to = code.indexOf(TAIL, from); return from < 0 || to < 0 ? null : code.slice(from + HEAD.length, to); };
const source = sourceIn(String(CODE[134]));
ck('an entry carries the day number', !!source);
if (!source) { console.log('library day number: FAILED'); process.exit(1); }
const dayNumber = new Function('"use strict"; return (' + source + ');')();

// Every entry that carries one carries this very text.
const numbers = Object.keys(CODE).map(Number).filter(Number.isFinite);
const others = numbers.filter(n => { const own = sourceIn(String(CODE[n])); return own !== null && own !== source; });
ck('every entry carries the same text', others.length === 0, '#' + others.slice(0, 5).join(', #'));
// No entry reads a date's weekday or week with Date any more where a close's own date is given.
const parsing = numbers.filter(n => /Date\.parse\(/.test(String(CODE[n])));
ck('no entry reads a date with Date.parse', parsing.length === 0, '#' + parsing.slice(0, 8).join(', #'));

const DAY = 86400000;
let days = 0, wrong = [];
for (let t = Date.UTC(1900, 0, 1); t <= Date.UTC(2100, 11, 31); t += DAY) {
  const iso = new Date(t).toISOString().slice(0, 10), n = dayNumber(iso);
  days++;
  if (n !== Date.parse(iso) / DAY || ((n + 4) % 7 + 7) % 7 !== new Date(iso + 'T12:00:00Z').getUTCDay()
    || Math.floor((n + 3) / 7) !== Math.floor((Date.parse(iso) / DAY + 3) / 7)) wrong.push(iso);
}
ck(`every day of 1900-2100 (${days} days)`, wrong.length === 0, wrong.slice(0, 5).join(', '));
const off = data.dates.filter(d => dayNumber(d) !== Date.parse(d) / DAY);
ck(`every date of the price history (${data.dates.length})`, off.length === 0, off.slice(0, 5).join(', '));

// A text that is not such a date is refused, not read as some other day.
['2020-1-05', '20200105', '2020/01/05', '2020-01-05T00:00:00Z', ''].forEach((text) => {
  let threw = false;
  try { dayNumber(text); } catch (e) { threw = /Not a date/.test(e.message); }
  ck('refuses ' + JSON.stringify(text), threw);
});

console.log(failed ? `library day number: ${failed} check(s) failed` : `library day number: all checks passed (${days} days, ${data.dates.length} dates)`);
process.exit(failed ? 1 : 0);
