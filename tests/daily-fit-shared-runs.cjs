/*
 * A fit made again every day (js/daily-fit.js) runs the same settings on a run of last days. The worker answers
 * for all of them from one run (p.scoreEnds, scoresAtEnds in js/saved-configs.js customWorkerMain): for each day
 * the final value and the max drawdown, or "ask the day's own run" ([NaN, -1]), or "no value by that day" (NaN
 * with a fall). An answer must be the very two numbers of the day's own run, to the last digit: a number a
 * little off would send a search another way.
 * Pure Node, on the repo's own price history, through the worker's own code. For every library entry, on its
 * defaults and on random settings, over four kinds of run (one sum on a long run of month-end rows; a short
 * run of weekly rows; monthly money with a withdrawal; days inside one month), each on a block of last days
 * in a row:
 *   1. every day the one run answers has the own run's two numbers, and a day it gives no value has none there;
 *   2. a strategy on bareStrategy (its holdings are read off its rows, with cash between them) is answered on
 *      every day. A strategy that returns its holdings and writes few rows is answered on few days: the rest
 *      are left to their own runs, and the test says how many;
 *   3. the same run told to write a row every day (p.scoreEveryDay), which the page takes for a strategy that
 *      returns its holdings once it has seen it right: it answers no fewer days, a strategy on bareStrategy
 *      gets the very same answers, and 10-25 - SOXL, TQQQ, QQQ is answered on every day (as it is, on few: a
 *      day's fit ran most of its sets again, 15 December 2026). Its answers are the own run's two numbers too,
 *      but for the entries of EVERY_DAY_OFF, which must still differ.
 * An entry whose own run writes its last row another way than a longer run writes that day's row cannot share
 * (UNSHARED, each with what was seen). The page finds such a strategy the same way, before it shares a run:
 * it runs a few sets both ways on the very days it is about to fit (dailyFitProbe, js/daily-fit.js). Here
 * such an entry must still differ somewhere, or it has no place in the list.
 *
 *   node tests/daily-fit-shared-runs.cjs [random sets a code] [days in a block]
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { switchParts } = require('./worker-harness.cjs');
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0, checks = 0;
const ck = (name, ok, detail) => {
  checks++;
  if (ok) return;
  failures++;
  if (failures <= 40) console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};
// Entries that cannot share runs between days, by library number, with what was seen. The one seen on 14 December
// 2026, "84-25 - SMA" (the SMA engine as code: with monthly money its own run's last row was off the longer run's row of
// that day in the last digit), left the library on 18 December 2026.
const UNSHARED = {};
// Entries whose run that writes a row every day gives a day another number than the day's own run (15 December
// 2026). The page reads such a strategy's long runs as they are (dailyFitProbe finds it).
const EVERY_DAY_OFF = {
  27: '9sig as code: its own run ends on its last quarter\'s row, so with monthly money a row every day carries another value',
  275: 'Bare Growth target: its own run\'s last row is off a longer run\'s row of that day, a digit on some settings and percents on others',
};
const EVERY_DAY_ALL = 74;     // 10-25 - SOXL, TQQQ, QQQ: the entry the every-day way was made for
const differed = new Map();   // an UNSHARED entry's days that differed
const everyDiffered = new Map();   // an EVERY_DAY_OFF entry's days that differed, told to write a row every day

const SETS = +(process.argv[2] || 3), DAYS = +(process.argv[3] || 9);
const text = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
const fnText = (src, name) => {
  const from = src.indexOf(`\nfunction ${name}(`), to = src.indexOf('\n}\n', from);
  if (from < 0 || to < 0) throw new Error('no function ' + name);
  return src.slice(from + 1, to + 2);
};
const saved = text('saved-configs.js'), metrics = text('metrics.js'), analytics = text('analytics.js');
const ddKeys = metrics.match(/^const DD_ASSET_KEYS = [^;]+;/m);
if (!ddKeys) throw new Error('no DD_ASSET_KEYS in js/metrics.js');
// The worker's code with what it measures a drawdown with, as the page hands it to a worker (newCustomWorker).
const sent = [], self = { postMessage: (m) => sent.push(m) };
new Function('self', [fnText(metrics, 'computeDailyMaxDrawdownMulti'), ddKeys[0].replace('const ', 'var '), fnText(metrics, 'buildCustomDDControls'),
  fnText(analytics, 'computeMaxDrawdown'), fnText(saved, 'runEndHoldings'), switchParts()].join('\n') + '\n(' + fnText(saved, 'customWorkerMain') + ')()')(self);
self.onmessage({ data: { type: 'data', data } });
const score = (code, globals, rawParams) => { self.onmessage({ data: { type: 'run', reqId: 1, code, globals, rawParams, answer: 'score' } }); return sent.pop(); };

const { dates } = data, lastBefore = date => dates.findIndex(d => d >= date) - 1;
const moneyOf = (a, b) => {
  const flows = {};
  for (let i = a + 1; i <= b; i++) if (dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7)) flows[dates[i]] = 500;
  const mid = dates[Math.floor((a + b) / 2)];
  flows[mid] = (flows[mid] || 0) - 4000;
  return flows;
};
// Each: a start, the last day of the block, and what the run is told. The blocks cross a month's end and a week's.
const KINDS = [['2009-12-31', '2026-07-08', false, {}], ['2024-12-31', '2026-10-27', false, { weeklyDisplay: true }], ['1998-12-31', '2008-11-06', true, {}], ['2017-12-29', '2026-03-20', false, {}]]
  .map(([from, to, money, show]) => {
    const a = dates.indexOf(from), b = lastBefore(to) + 1;
    if (a < 0 || dates[b] !== to) throw new Error(`no close on ${from} or ${to}`);
    const ends = Array.from({ length: DAYS }, (_, k) => b - DAYS + 1 + k);
    return { said: `${from} to the ${DAYS} closes up to ${to}` + (money ? ', monthly money and a withdrawal' : '') + (show.weeklyDisplay ? ', weekly rows' : ''), ends,
      globals: (end) => Object.assign({ initial: 10000, monthly: 0, annualRaise: 0, contributions: money ? moneyOf(a, b) : {}, startIdx: a, endIdx: end, entryDate: dates[a], exitDate: dates[end],
        exactWindow: true, depositsFromHistory: false, displayGrain: null }, show) };
  });

// The worker says what the page reads: the two numbers, "ask the own run", or no value.
const OWN = 'own';
const readDay = (ends, at) => (Number.isFinite(ends[2 * at]) ? { final: ends[2 * at], dd: ends[2 * at + 1] } : ends[2 * at + 1] === -1 ? OWN : null);
const said = (r) => (r === OWN ? 'ask the own run' : r === null ? 'no value' : r.final + ' / ' + r.dd);

const ns = Object.keys(CODE).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
const seen = new Set(), byEntry = [];
let longRuns = 0, days = 0, answered = 0, errors = 0, everyAnswered = 0;
for (const n of ns) {
  const code = String(CODE[n]), s = strategyOf(n), D = defaultsOf(s), settings = settingsOf(s);
  const runText = crypto.createHash('sha1').update(code.slice(code.search(/\brun\s*[(:]/))).digest('hex');
  const sets = [D];
  if (!seen.has(runText)) {
    seen.add(runText);
    let seed = 41 + n; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < SETS; k++) {
      const v = {};
      for (const st of settings) {
        const options = (st.options || []).map(x => (x && typeof x === 'object' && 'value' in x ? x.value : x));
        if (options.length && rand() < 0.7) v[st.id] = options[Math.floor(rand() * options.length)];
      }
      sets.push(Object.assign({}, D, v));
    }
  }
  const entry = { n, name: s.name, days: 0, answered: 0, everyAnswered: 0, bare: /\bREST_HOLD\b/.test(code) };
  sets.forEach((v, si) => KINDS.forEach((K, ki) => {
    if (si > 0 && ki !== si % KINDS.length) return;   // a random set: one kind of run
    const last = K.ends[K.ends.length - 1], long = score(code, Object.assign(K.globals(last), { scoreEnds: K.ends }), v);
    const where = `#${n} ${s.name}, ${K.said}, set ${si}`;
    longRuns++;
    // A set whose run fails fails on its own last day too (the last day is the long run's own).
    if (!long || long.error) { errors++; const own = score(code, K.globals(last), v); ck(where + ': an error both ways', !!own && own.error === (long && long.error), (long && long.error) + ' against ' + (own && own.error)); return; }
    ck(where + ': two numbers a day', Array.isArray(long.ends) && long.ends.length === 2 * K.ends.length, JSON.stringify(long).slice(0, 120));
    if (!Array.isArray(long.ends)) return;
    const every = score(code, Object.assign(K.globals(last), { scoreEnds: K.ends, scoreEveryDay: true }), v);
    ck(where + ': two numbers a day with a row every day', !!every && Array.isArray(every.ends) && every.ends.length === 2 * K.ends.length, JSON.stringify(every).slice(0, 120));
    if (!every || !Array.isArray(every.ends)) return;
    if (entry.bare) ck(where + ': on bareStrategy a row every day changes no answer', every.ends.every((x, i) => Object.is(x, long.ends[i])), every.ends.join(' ') + ' against ' + long.ends.join(' '));
    const owns = new Map(), ownOf = (end) => { if (!owns.has(end)) owns.set(end, score(code, K.globals(end), v)); return owns.get(end); };
    // A shared answer against the day's own run: [the same two numbers, what the own run said].
    const against = (shared, end) => {
      const own = ownOf(end), r = own && !own.error ? own.score : undefined;
      return [r !== undefined && (shared === null ? r === null : !!r && Object.is(r.final, shared.final) && Object.is(r.dd, shared.dd)), own && own.error ? 'error: ' + own.error : said(r)];
    };
    K.ends.forEach((end, at) => {
      const shared = readDay(long.ends, at), daily = readDay(every.ends, at);
      days++; entry.days++;
      if (daily !== OWN) {
        everyAnswered++; entry.everyAnswered++;
        const [same, own] = against(daily, end);
        if (!same && n in EVERY_DAY_OFF) everyDiffered.set(n, (everyDiffered.get(n) || 0) + 1);
        else ck(`${where}, ${dates[end]}, a row every day`, same, 'shared: ' + said(daily) + '; own: ' + own);
      }
      if (shared === OWN) return;
      answered++; entry.answered++;
      ck(`${where}, ${dates[end]}: answered with a row every day too`, daily !== OWN);
      const [same, own] = against(shared, end);
      if (!same && n in UNSHARED) { differed.set(n, (differed.get(n) || 0) + 1); return; }
      ck(`${where}, ${dates[end]}`, same, 'shared: ' + said(shared) + '; own: ' + own);
    });
  }));
  byEntry.push(entry);
}

// 2. The answers are worth having.
const bare = byEntry.filter(e => e.bare && e.days), bareShort = bare.filter(e => e.answered < e.days);
ck('there are strategies on bareStrategy among the entries', bare.length > 20, String(bare.length));
ck('each of them is answered on every day', !bareShort.length, bareShort.slice(0, 8).map(e => `#${e.n} ${e.answered} of ${e.days}`).join(', '));
// 3. The entries listed as not sharing still differ.
Object.keys(UNSHARED).map(Number).forEach(n => ck(`#${n} is listed as not sharing and still differs somewhere`, differed.has(n), UNSHARED[n]));
const short = byEntry.filter(e => e.days && e.answered < e.days).sort((a, b) => a.answered / a.days - b.answered / b.days);
// 4. A row every day: the entries listed as off still differ, and the entry it was made for is answered on every day.
Object.keys(EVERY_DAY_OFF).map(Number).forEach(n => ck(`#${n} is listed as off with a row every day and still differs somewhere`, everyDiffered.has(n), EVERY_DAY_OFF[n]));
const made = byEntry.find(e => e.n === EVERY_DAY_ALL), gained = byEntry.filter(e => e.everyAnswered > e.answered), everyShort = byEntry.filter(e => e.days && e.everyAnswered < e.days);
ck(`#${EVERY_DAY_ALL} is answered on every day with a row every day, and on fewer as it is`, !!made && made.days > 0 && made.everyAnswered === made.days && made.answered < made.days, made && `${made.everyAnswered} and ${made.answered} of ${made.days}`);

console.log(`${ns.length} entries, ${seen.size} different codes, ${longRuns} runs to a block's last day (${errors} an error both ways), ${days} days: ${answered} answered by the one run, ${days - answered} left to their own`);
console.log(short.length ? `entries with days left to their own run: ${short.length}; the least answered: ${short.slice(0, 6).map(e => `#${e.n} ${e.name} ${e.answered} of ${e.days}`).join('; ')}` : 'every entry was answered on every day');
differed.forEach((count, n) => console.log(`#${n} does not share (${count} days differed): ${UNSHARED[n]}`));
console.log(`with a row every day: ${everyAnswered} days answered, ${gained.length} entries answered on more days, ${everyShort.length} still with days left to their own run` + (everyShort.length ? ` (${everyShort.slice(0, 6).map(e => `#${e.n} ${e.name} ${e.everyAnswered} of ${e.days}`).join('; ')})` : ''));
everyDiffered.forEach((count, n) => console.log(`#${n} is off with a row every day (${count} days differed): ${EVERY_DAY_OFF[n]}`));
console.log(failures ? `${failures} of ${checks} checks FAILED` : `all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
