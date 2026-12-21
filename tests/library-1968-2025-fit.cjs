/*
 * Library strategy #133, "68-25 - SOXL, TQQQ, QQQ": #74 (10-25 - SOXL, TQQQ, QQQ) at the user's pick on the map of Q1 1968
 * to Q4 2025, made on 1 December 2026 (the #133 section of js/strategy-library-code.js).
 * Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its settings are #74's, in the same order, with 25 defaults moved, the pick's, and no other;
 *   2. it trades as #74 does with those 25 set by hand, row for row, with a lump sum and with contributions and a
 *      withdrawal;
 *   3. its texts are #74's;
 *   4. with the map's money ($80K and $3K a month, Q1 1968 to Q4 2025): max drawdown 64.2% and a money-weighted 108.8% a
 *      year (the map's note: 108.7%, 64.2%), #74 there 59.2% and 99.3% (the note's "before", exactly); $100K once:
 *      115.2%, 72.6%;
 *   5. the card states the moved rules.
 *
 *   node tests/library-1968-2025-fit.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf, CARD_TERMS } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) { failures++; console.log('  FAIL  ' + name + (detail ? '   ' + detail : '')); } };

const BASE = 74, N = 133;
// Since 3 December 2026 the user's next pick on that map: the bear exit 7% (7.5%), 29% a year (23%), 16 closes (11);
// overextended 55.4% (55%); Big days 9.8% (9.5%); the dip's limit 90.4% (90.5%). The run-up and the SQQQ day limits
// left the code on 18 December 2026, so they are no longer among the moved; the numbers here are from before.
const MOVED = {
  lookbackDays: 460, startAvgDays: 15, topLead: 124, backLead: 50, bearUnder: 7, bearSlope: 29, bearCloses: 16, overPct: 55.4, overWindow: 252, nfciVeto: 0.17,
  soxlLeadEnter: -65, soxlTrail: 130, soxlTrailFrom: 90, soxlConfirm: 10, bigRise: 9.8, bigDrop: 22.5, dipUnder: 0, dipUnderMax: 90.4, dipSellDay: 3,
  lateOutDay: 4, lateRsiDays: 54, lateRsiLevel: 34.5, lateLagDays: 2, lateLagBy: 0.5, splitDays: true,
};
const { dates } = data;
const START = dates.findIndex(d => d >= '1968-01-02') - 1, END = dates.findIndex(d => d > '2025-12-31') - 1;
const base = strategyOf(BASE), mine = strategyOf(N);
const run = (strategy, settings, contributions = {}, initial = 100000) => strategy.run(data, { ...defaultsOf(strategy), ...CARD_TERMS, ...settings, initial, contributions, startIdx: START, endIdx: END, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
const monthly = amount => Object.fromEntries(dates.slice(START + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, amount]));
const fallOf = (log) => { let peak = 0, fall = 0; for (const row of log) { peak = Math.max(peak, row.value); fall = Math.max(fall, 1 - row.value / peak); } return fall * 100; };

// ---- 1. The settings ----
{
  const ids = settingsOf(mine).map(p => p.id);
  ck('its settings are #74\'s, in the same order', ids.join() === settingsOf(base).map(p => p.id).join());
  const was = defaultsOf(base), now = defaultsOf(mine);
  const moved = ids.filter(id => JSON.stringify(now[id]) !== JSON.stringify(was[id]));
  ck(`${Object.keys(MOVED).length} defaults differ from #74's, the pick's`, moved.length === Object.keys(MOVED).length && moved.slice().sort().join() === Object.keys(MOVED).sort().join() && moved.every(id => now[id] === MOVED[id]), moved.map(id => id + '=' + now[id]).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p])), values = id => byId[id].options.map(o => (o && typeof o === 'object' ? o.value : o));
  // Or, as the map can pick, a number between two of them (overextended 55.4, Big days 9.8).
  const fits = (id, v) => values(id).includes(v) || (typeof v === 'number' && values(id).some((o, k, all) => typeof o === 'number' && typeof all[k + 1] === 'number' && Math.min(o, all[k + 1]) < v && v < Math.max(o, all[k + 1])));
  ck('each is one of its setting\'s own choices, or between two', Object.entries(MOVED).every(([id, v]) => fits(id, v)), Object.keys(MOVED).filter(id => !fits(id, MOVED[id])).join());
  ck('its name', mine.name === '68-25 - SOXL, TQQQ, QQQ', mine.name);
}

// ---- 2. It is #74 with the 25 set by hand ----
{
  const withMoney = { ...monthly(4000), '2000-06-15': -50000 };
  ck(`a lump sum: #74 with the ${Object.keys(MOVED).length} set by hand, row for row`, sameRows(run(mine, {}), run(base, MOVED)));
  ck('contributions and a withdrawal: the same', sameRows(run(mine, {}, withMoney), run(base, MOVED, withMoney)));
  ck('and the two differ at their defaults, so the checks above can fail', !sameRows(run(mine, {}), run(base, {})));
}

// ---- 3. The texts ----
{
  const texts = s => s.params.map(p => [p.id || 'section', p.section || p.label, p.text || '', p.tip || ''].join('|'));
  ck('its settings read as #74\'s', texts(mine).join('\n') === texts(base).join('\n'));
}

// ---- 4. The map's numbers ----
{
  const { moneyWeightedCAGR } = require('../js/metrics.js');
  const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);
  const paid = Object.keys(monthly(3000)).length, years = (Date.parse(dates[END]) - Date.parse(dates[START])) / (365.25 * 864e5);
  const mapNumbers = (strategy, settings = {}) => { const log = run(strategy, settings, monthly(3000), 80000); return moneyWeightedCAGR(80000, 3000, 0, dates[START], dates[END], years, log[log.length - 1].value, monthEnds, 80000 + 3000 * paid).toFixed(1) + '%, ' + fallOf(log).toFixed(1) + '%'; };
  ck('with $80K and $3K a month: 109.9%, 64.2% (108.8% before the pick of 3 December)', mapNumbers(mine) === '109.9%, 64.2%', mapNumbers(mine));
  // #74 as it stood on 1 December 2026: the user's pick of 3 December moved seven of its settings.
  const BEFORE_3_DEC = { backLead: 13, overPct: 55.5, soxlLeadEnter: -55, soxlTrail: 70, lateLagDays: 7 };
  ck('#74 there, as it stood that day: 59.2%, 99.3%, the map note\'s "before"', mapNumbers(base, BEFORE_3_DEC) === '59.2%, 99.3%', mapNumbers(base, BEFORE_3_DEC));
  const lump = run(mine, {}), lumpText = ((Math.pow(lump[lump.length - 1].value / lump[0].value, 1 / years) - 1) * 100).toFixed(1) + '%, ' + fallOf(lump).toFixed(1) + '%';
  ck('$100K once: 116.9%, 65.3%', lumpText === '116.9%, 65.3%', lumpText);
}

// ---- 5. The card ----
{
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
  const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
  vm.createContext(page);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
  const card = page.LIBRARY.find(e => e.n === N);
  const facts = ['at 124% ahead', 'for up to 6 days', 'Back to TQQQ at 50% ahead', 'TQQQ closes 7% under its 252-day median', 'less than 29% a year', '16 days in a row', 'more than 55.4% above',
    'at most 2 days', 'above 0.17', 'sell at one close and buy at the next', 'rises 9.8% or more', 'falls 22.5% or more', '0% to 90.4% under', 'next month’s 3rd trading day', 'from Thursday’s close to Monday’s',
    'RSI over 54 days at 34.5', 'over 2 days trails QQQ’s by more than 0.5%', 'under −65%', '130 points', 'over 90%', 'its 10-day average', 'SPY is no more than 32.4% above both its closes 438 and 700'];
  ck('the card states the moved rules', facts.every(f => card.rules.includes(f)), facts.filter(f => !card.rules.includes(f)).join(' | '));
  ck('its note quotes the map and calls the years its fit years', /59\.2% → 108\.7%/.test(card.reported) && /no test of it/.test(card.reported));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library 1968-2025 fit: all checks passed');
process.exit(failures ? 1 : 0);
