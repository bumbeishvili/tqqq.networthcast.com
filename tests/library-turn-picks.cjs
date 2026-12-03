/*
 * Library strategies #48 "10-25 - Extend floor turn" (was "NFCI veto + Turnaround Monday") and #49 "10-25 - Extend
 * buy-back turn" (was "Buy-back + Turnaround Monday") at the user's picks on the map of Q1 2010 to Q4 2025 (28 November
 * 2026: "set these two / first one should be 10-25 extend floor turn / second one should be 10-25 extend buyback turn"),
 * and #50 "10-25 - TQQQ-QQQ floor turns" (was "TQQQ vs QQQ + Turnaround Monday") at the user's pick on the same map (28
 * November 2026: "set this as default, call it 10-25 tqqq-qqq floor turns"), and since 29 November at the next pick there
 * ("set these two as defaults": eleven of the code's settings, then the run-up's reading), and since 3 December at the
 * next ("set this as default": back at 25%, overextended at 55.3%, Big days 8.6% up, the run-up 52 days back). Back at
 * 25% is the code's own default, so it is no longer among the moved.
 * Pure Node — no browser/server. Checks, for each, on the repo's own price history:
 *   1. its defaults are the code's before the pick (NFCI_TURN_BASE, BUY_BACK_TURN_BASE) with the ones the pick moved,
 *      each an option or, as the map can pick, a value between two options next to each other;
 *   2. it trades as that code does at those settings, row for row: a lump sum, contributions and a withdrawal, a
 *      switch over two days;
 *   3. the map's numbers, on the app's own rate, at the pick and before; $100K once;
 *   4. the card: the new name, the old one kept for saved copies, rules at the pick with its Big days numbers.
 * #50 has "SOXL after no run-up" since 29 November 2026 (withRunUpSoxl), on: checks 1-3 read it with that off, and its
 * run-up defaults and its figures with it on are checked too. The switch over two days is the code's own default, so at
 * the pick it is no longer a moved setting; the card's Switch line says so.
 *
 *   node tests/library-turn-picks.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { moneyWeightedCAGR } = require('../js/metrics.js');

// A pick's expected rules as facts: every number and ticker the expected sentence names must be on the card, however
// the card words it (the cards were rewritten into short labelled lines on 29 November 2026, the user: "make sure every
// text is easier to process").
const factsOf = (re) => [...new Set(re.source.replace(/\\(.)/g, '$1').match(/\d+(?:\.\d+)?%?|\b[A-Z]{3,5}\b/g) || [])];
const missingFacts = (res, text) => res.flatMap(re => factsOf(re).filter(fact => !text.includes(fact)).map(fact => `${fact} (from /${re.source.slice(0, 50)}…/)`));
let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const PICKS = [
  { n: 48, name: '10-25 - Extend floor turn', former: 'NFCI veto + Turnaround Monday', base: 'NFCI_TURN_BASE',
    moved: { asset: 'soxl', stat: 'sma', window: 70, overPct: 35, park: 'soxs', crashStat: 'median', crashWindow: 110, exitPct: 17.5, slopeGate: 105, belowGate: 14, bigRise: 5.3, bigDrop: 17, splitDays: false },   // Big days 5.3% (5.5%) since 3 December 2026
    map: '171.9%, 55.5%', before: '100.3%, 58.0%', lump: '170.2%, 55.5%',
    rules: [/^Hold SOXL\. While it closes more than 35% above its 70-day moving average, hold SOXS instead/, /110-day median 14 days in a row while that median rises less than 105% a year/, /more than 17\.5% above the median/, /\+0\.4/,
      /Big days: after TQQQ rises 5\.3% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 17% or more in a day, buy SOXL and sell at the next close\.$/] },
  { n: 49, name: '10-25 - Extend buy-back turn', former: 'Buy-back + Turnaround Monday', base: 'BUY_BACK_TURN_BASE',
    // Since 3 December 2026 the user's next pick: out over 55.4% (55.5%), the buy-back line at -34.6% (-35%), Big days 9.8% up (8.5%).
    moved: { window: 252, overPct: 55.4, park: 'soxs', exitPct: -1.5, confirmDays: 11, dipReentry: 77, bbPct: -34.6, sliceStop: 6, sliceCap: 2, bigRise: 9.8, bigDrop: 16.4, splitDays: false },
    map: '150.6%, 40.2%', before: '123.4%, 47.3%', lump: '148.0%, 41.6%',
    rules: [/^Hold TQQQ\. When it closes 55\.4% above its median of the last 252 closes, switch to SOXS\./, /Sell line: 1\.5% below the median\. The first close under it sells to cash\. Buy back after 11 closes in a row above it\./, /77% of the way/, /Buy-back line: 34\.6% below the median/, /6% under its buy price, and it can happen twice/,
      /Big days: after TQQQ rises 9\.8% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 16\.4% or more in a day, buy TQQQ and sell at the next close\.$/] },
  { n: 50, name: '10-25 - TQQQ-QQQ floor turns', former: 'TQQQ vs QQQ + Turnaround Monday', base: 'TQQQ_QQQ_TURN_BASE',
    moved: { lookbackDays: 553, startAvgDays: 66, topLead: 124, topDays: 18, floorLead: 9, floorBackDays: 5, floorBackCloses: 2, deepLead: -32.5, overPct: 55.3, overWindow: 251, sqqqMaxDays: 155, bigRise: 8.6, bigDrop: 16.3 },
    map: '167.1%, 37.6%', before: '146.7%, 38.3%', lump: '165.6%, 39.9%', switchNext: true,
    runUp: { defaults: { runUpSoxl: true, runUpSignal: 'soxl', runUpLevel: 39, runUpNear: 52, runUpFar: 420 }, map: '280.3%, 35.6%', lump: '278.1%, 35.9%' },
    rules: [/1\.9 to 2\.5 years ago/, /Ceiling: at 124% ahead \(TQQQ grew 2\.24 times as much as QQQ\), switch to SQQQ for up to 18 days, then cash\. Back to TQQQ at 25% ahead\./,
      /Floor: under 9% ahead, sell to cash\. Within 5 days of the break, 2 closes in a row at 11% ahead or more buy TQQQ back; after that, 5 closes in a row at 25% ahead\./, /Deep buy: at 32\.5% behind/, /more than 55\.3% above its 251-day median/,
      /Hold SQQQ at most 155 days/, /falls 25%/, /NFCI\) is above 0\.5\./, /closes a Monday under the prior day's low/, /SOXL in place of TQQQ while SOXL is no more than 39% above both its closes 52 and 420 trading days back/,
      /Big days: after TQQQ rises 8\.6% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 16\.3% or more in a day, buy TQQQ and sell at the next close\.$/] },
];
const { dates } = data;
const START = dates.findIndex(d => d >= '2010-01-04') - 1, END = dates.findIndex(d => d >= '2026-01-01') - 1;
const run = (strategy, settings = {}, contributions = {}, initial = 100000) => strategy.run(data, { ...defaultsOf(strategy), ...settings, initial, contributions, startIdx: START, endIdx: END, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
const firstCloses = (amount) => Object.fromEntries(dates.slice(START + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, amount]));
const fallOf = (log) => { let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }); return fall; };
const years = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);

const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

for (const pick of PICKS) {
  const mine = strategyOf(pick.n), base = new Function('"use strict"; return (' + CODE[pick.base] + '\n);')(), tag = `#${pick.n}`;
  // ---- 1. The defaults ----
  const d = defaultsOf(mine), was = defaultsOf(base);
  ck(`${tag}: the new name, the old code name kept for saved copies`, mine.name === pick.name && base.name === pick.former, mine.name);
  // "SOXL while semis are cheap" (withRunUpSoxl) adds its five settings after the code's own; off, the code trades as before.
  const RUN_UP_IDS = ['runUpSoxl', 'runUpSignal', 'runUpLevel', 'runUpNear', 'runUpFar'], off = pick.runUp ? { runUpSoxl: false } : {};
  ck(`${tag}: the settings are the code's before${pick.runUp ? ', then the run-up\'s five' : ''}`, settingsOf(mine).map(p => p.id).join() === settingsOf(base).map(p => p.id).concat(pick.runUp ? RUN_UP_IDS : []).join());
  const wrong = Object.keys(was).filter(id => JSON.stringify(d[id]) !== JSON.stringify(id in pick.moved ? pick.moved[id] : was[id]));
  ck(`${tag}: the ones the pick moved, the rest kept`, wrong.length === 0 && Object.keys(pick.moved).every(id => JSON.stringify(was[id]) !== JSON.stringify(pick.moved[id])), wrong.map(id => `${id} ${d[id]}`).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p]));
  const values = (id) => byId[id].options.map(o => (o && typeof o === 'object' ? o.value : o));
  const fits = (id, v) => values(id).some(o => String(o) === String(v))
    || (typeof v === 'number' && values(id).some((o, k, all) => typeof o === 'number' && typeof all[k + 1] === 'number' && Math.min(o, all[k + 1]) < v && v < Math.max(o, all[k + 1])));
  ck(`${tag}: every moved value is an option or lies between two next to each other`, Object.keys(pick.moved).every(id => fits(id, pick.moved[id])), Object.keys(pick.moved).filter(id => !fits(id, pick.moved[id])).join());
  if (pick.runUp) { const ru = pick.runUp.defaults, bad = Object.keys(ru).filter(id => JSON.stringify(d[id]) !== JSON.stringify(ru[id]) || !fits(id, ru[id]));
    ck(`${tag}: the run-up's defaults, each an option: ${JSON.stringify(ru)}`, bad.length === 0, bad.map(id => `${id} ${JSON.stringify(d[id])}`).join(', ')); }

  // ---- 2. The code before at the pick, row for row ----
  const withMoney = { ...firstCloses(4000), '2020-06-15': -50000 };
  [['a lump sum', {}, {}], ['contributions and a withdrawal', {}, withMoney], ['a switch over two days', { splitDays: true }, {}]].forEach(([what, settings, contributions]) => {
    ck(`${tag}, ${what}: the code before at the pick, row for row${pick.runUp ? ' (the run-up off)' : ''}`, sameRows(run(mine, { ...off, ...settings }, contributions).log, run(base, { ...pick.moved, ...settings }, contributions).log));
  });

  // ---- 3. The map's numbers ----
  // The map's rate is the chart's (cfgMoneyWeightedCAGR -> moneyWeightedCAGR in js/metrics.js): the strategy gets each $3K
  // at the month's first close, the rate counts it at the month's last (the page's monthlyData rows).
  const contributions = firstCloses(3000);
  const mapRate = (strategy, settings = {}) => {
    const log = run(strategy, settings, contributions, 80000).log, final = log[log.length - 1].value;
    const rate = moneyWeightedCAGR(80000, 3000, 0, dates[START], dates[END], years(dates[START], dates[END]), final, monthEnds, 80000 + 3000 * Object.keys(contributions).length);
    return `${rate.toFixed(1)}%, ${(fallOf(log) * 100).toFixed(1)}%`;
  };
  ck(`${tag}: $80K and $3K a month at the pick: ${pick.map}`, mapRate(mine, off) === pick.map, mapRate(mine, off));
  if (pick.runUp) ck(`${tag}: and with the run-up on, as the default: ${pick.runUp.map}`, mapRate(mine) === pick.runUp.map, mapRate(mine));
  ck(`${tag}: the settings before: ${pick.before}`, mapRate(base) === pick.before, mapRate(base));
  const lump = run(mine, off).log, perYear = Math.pow(lump[lump.length - 1].value / lump[0].value, 1 / years(lump[0].date, lump[lump.length - 1].date)) - 1;
  const lumpText = `${(perYear * 100).toFixed(1)}%, ${(fallOf(lump) * 100).toFixed(1)}%`;
  ck(`${tag}: $100K once: ${pick.lump}`, lumpText === pick.lump, lumpText);
  if (pick.runUp) { const on = run(mine).log, y = Math.pow(on[on.length - 1].value / on[0].value, 1 / years(on[0].date, on[on.length - 1].date)) - 1, t = `${(y * 100).toFixed(1)}%, ${(fallOf(on) * 100).toFixed(1)}%`;
    ck(`${tag}: $100K once with the run-up on: ${pick.runUp.lump}`, t === pick.runUp.lump, t); }

  // ---- 4. The card ----
  const card = page.LIBRARY.find(e => e.n === pick.n);
  ck(`${tag}'s card: the new name, the old one kept for saved copies`, card.name === pick.name && (card.formerNames || []).includes(pick.former), card.name);
  const missing = missingFacts(pick.rules, card.rules);
  ck(`${tag}'s card gives the pick's rules: every number and fund`, missing.length === 0, missing.join(' | '));
  const switchLine = (card.rules.match(/^Switch: .*$/m) || [''])[0];
  ck(`${tag}'s card: the switch ${pick.switchNext ? 'sells at one close and buys at the next' : 'at the same close'}`, pick.switchNext ? /next/.test(switchLine) : /same close/.test(switchLine), switchLine);
}

console.log(failures ? `${failures} failure(s)` : 'library-turn-picks: all checks pass');
process.exit(failures ? 1 : 0);
