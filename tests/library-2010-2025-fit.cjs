/*
 * Library strategy #74, "10-25 - SOXL, TQQQ, QQQ" (was "SOXL, TQQQ - 2010-2025 fit", then "10-25 - SOXL, TQQQ"): #53 (the 1983 fit) at the user's pick on
 * the map of Q1 2010 to Q4 2025, set as the defaults on 27 November 2026 and moved to the user's later picks on that map on 28
 * and 29 November (the #74 section of js/strategy-library-code.js).
 * Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its settings are #53's, in the same order, with 35 defaults moved and no other (29 until 28 November 2026, 33
 *      until 29 November, when SOXL after no run-up came on, read on GLD);
 *   2. it trades as #53 does with those 35 set by hand, row for row, with a lump sum and
 *      with contributions and a withdrawal;
 *   3. its texts are #53's but for its name and the three of the late-week trade that state
 *      facts of a strategy's own trades, and those facts are this strategy's;
 *   4. with $80K and $3K a month, Q1 2010 to Q4 2025, its max drawdown is 47.2%, and its money-weighted rate 458.5%;
 *      the map of 3 December 2026 ($100K once at 0.1% a trade): 433.5%, 47.2% (418.4%, 47.2% at the values before);
 *   5. $100K once: 454.4% a year, max drawdown 47.2%;
 *   6. the card: the late-week sentence names the Monday sale, and the run-up line its GLD reading.
 *
 *   node tests/library-2010-2025-fit.cjs
 */
const { CODE, data, strategyOf, settingsOf, defaultsOf, CARD_CASH } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const FIT = 53, FIT_2010 = 74;
// The settings that are not #53's defaults, at the map pick.
// Since 29 November 2026 the user's third pick on that map ("set these two as defaults"): 35 of them. The pick put
// the SOXL pile, the month-end dip's day and the late-week sale day back at #53's own values, so those three no longer differ.
// The fourth pick, 3 December 2026 ("set these three as default"), moved seven of the 35 (BEFORE_3_DEC, their values before).
const MOVED = {
  lookbackDays: 500, startAvgDays: 67, topLead: 133, topDays: 18, backLead: 18, bearUnder: 28, bearSlope: 0, bearCloses: 40, overPct: 55.2, overWindow: 253, sqqqMaxDays: 30, nfciVeto: 0.98,
  soxlLeadDays: 420, soxlLeadEnter: -56, soxlSell: 'turn', soxlLeadExit: 150, soxlTrail: 45, soxlTrailFrom: 100, bigRise: 8.6, bigDrop: 16.5, dipUnder: 51.5, dipUnderMax: 81.5,
  lateFund: 'soxs', lateRsiSkip: true, lateRsiDays: 43, lateRsiLevel: 42.5, lateLagDays: 14, lateLagBy: 1, lateTrend: false, lateTrendDays: 37,
  runUpSoxl: true, runUpSignal: 'gld', runUpLevel: 28.5, runUpNear: 325, runUpFar: 528,
};
const BEFORE_3_DEC = { backLead: 13, overPct: 55.5, soxlLeadEnter: -55, soxlTrail: 70, lateLagDays: 7, runUpLevel: 29.5, runUpFar: 550 };
const COUNT = Object.keys(MOVED).length;
const { dates } = data;
const START = dates.findIndex(d => d >= '2010-01-04') - 1, END = dates.findIndex(d => d > '2025-12-31') - 1;
const fit = strategyOf(FIT), mine = strategyOf(FIT_2010);
const run = (strategy, settings, contributions = {}, initial = 100000) => strategy.run(data, { ...defaultsOf(strategy), ...CARD_CASH, ...settings, initial, contributions, startIdx: START, endIdx: END, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
// A contribution at the first close of each month after the entry.
const monthly = amount => Object.fromEntries(dates.slice(START + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, amount]));

// ---- 1. The settings ----
{
  const fitIds = settingsOf(fit).map(param => param.id), ids = settingsOf(mine).map(param => param.id);
  ck('its settings are #53\'s, in the same order', ids.join() === fitIds.join(), ids.join());
  const fitDefaults = defaultsOf(fit), defaults = defaultsOf(mine);
  const moved = ids.filter(id => JSON.stringify(defaults[id]) !== JSON.stringify(fitDefaults[id]));
  ck(`${COUNT} defaults differ from #53's, the map pick's`, moved.slice().sort().join() === Object.keys(MOVED).sort().join() && moved.every(id => defaults[id] === MOVED[id]), moved.map(id => id + '=' + defaults[id]).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(param => [param.id, param]));
  const optionValues = id => byId[id].options.map(option => (option && typeof option === 'object' ? option.value : option));
  // Or, as the map can pick, a number between two options next to each other (bigRise 8.6, between 8.5 and 9; overPct
  // 55.2, soxlLeadEnter -56, runUpFar 528).
  const fits = (id, v) => optionValues(id).includes(v)
    || (typeof v === 'number' && optionValues(id).some((o, k, all) => typeof o === 'number' && typeof all[k + 1] === 'number' && Math.min(o, all[k + 1]) < v && v < Math.max(o, all[k + 1])));
  ck('each of them is one of its setting\'s own choices, or between two next to each other', Object.entries(MOVED).every(([id, value]) => fits(id, value)), Object.keys(MOVED).filter(id => !fits(id, MOVED[id])).join());
  ck('its name, the old one kept for saved copies', mine.name === '10-25 - SOXL, TQQQ, QQQ', mine.name);
}

// ---- 2. It is #53 with the 33 set by hand ----
{
  const withMoney = { ...monthly(4000), '2020-06-15': -50000 };
  ck(`a lump sum: #53 with the ${COUNT} set by hand, row for row`, sameRows(run(mine, {}), run(fit, MOVED)));
  ck('contributions and a withdrawal: the same', sameRows(run(mine, {}, withMoney), run(fit, MOVED, withMoney)));
  ck('with #53\'s own values put back by hand it is #53', sameRows(run(mine, Object.fromEntries(Object.keys(MOVED).map(id => [id, defaultsOf(fit)[id]]))), run(fit, {})));
  ck('and the two differ at their defaults, so the checks above can fail', !sameRows(run(mine, {}), run(fit, {})));
}

// ---- 3. The texts ----
{
  // Every text of a setting or a section, by its place: a setting's label, sentence and tip, a section's name and tip.
  const texts = strategy => strategy.params.map(param => [param.id || 'section', param.section || param.label, param.text || '', param.tip || '']);
  const a = texts(mine), b = texts(fit);
  const changed = a.map((row, k) => (row.join('|') === b[k].join('|') ? null : row[0] === 'section' ? 'section ' + row[1] : row[0])).filter(Boolean);
  ck('only the late-week section\'s name and its down trend read differently from #53\'s', changed.join() === 'section Late-week SOXS,lateTrend', changed.join());
  const section = mine.params.find(param => param.section === 'Late-week SOXS'), byId = Object.fromEntries(settingsOf(mine).map(param => [param.id, param]));
  // The facts the three state, from this strategy's own run (lump sum, Q1 2010 to Q4 2025).
  const log = run(mine, {}), late = []; let open = null, at = d => dates.findIndex(x => x >= d);
  log.forEach((r, k) => { if (r.lateTrade && !open) open = { from: k }; if (!r.lateTrade && open) { late.push({ ...open, to: k }); open = null; } });
  const g = late.map(t => data.soxs[at(log[t.to].date)] / data.soxs[at(log[t.from].date)] - 1);
  const avg = (100 * g.reduce((s, v) => s + v, 0) / g.length).toFixed(1), up = Math.round(100 * g.filter(v => v > 0).length / g.length);
  ck(`the late-week section is named for its fund, and its tip carries no trade counts (its own: ${late.length}, ${up}% up, ${avg}% each)`, !!section && !/trades, \d+% of them up/.test(section.tip), section && section.tip);
  const T = data.tqqq, wd = dates.map(ds => new Date(ds + 'T12:00:00Z').getUTCDay()), rows = new Map(run(mine, { lateWeekend: false }).map(r => [r.date, r])), under = [], over = [];
  for (let i = START; i < END; i++) if (wd[i] === 3 && rows.get(dates[i]) && rows.get(dates[i]).lateTrade && wd[i + 1] === 4 && wd[i + 2] === 5 && wd[i + 3] === 1) (T[i + 2] < T[i] ? under : over).push(T[i + 3] / T[i + 2] - 1);
  const mean = xs => 100 * xs.reduce((s, v) => s + v, 0) / xs.length, signed = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
  ck(`the weekend check's tip quotes no Monday averages (its own: ${mean(under).toFixed(2)}%, ${mean(over).toFixed(2)}%)`, !/on average/.test(byId.lateWeekend.tip), byId.lateWeekend.tip);
  ck('the down trend\'s tip says it is off here', /Off here\.$/.test(byId.lateTrend.tip), byId.lateTrend.tip);
  ck('#53\'s text keeps its own section, with no trade counts', /section: "Late-week SQQQ"/.test(CODE[FIT]) && !/Late-week SOXS/.test(CODE[FIT]) && !/\d+ trades, \d+% of them up/.test(CODE[FIT]));
}

// ---- 4. The map's numbers ----
{
  const log = run(mine, {}, monthly(3000), 80000);
  let peak = 0, fall = 0; log.forEach((row) => { peak = Math.max(peak, row.value); fall = Math.max(fall, 1 - row.value / peak); });
  ck('with $80K and $3K a month its max drawdown is 47.2%', (fall * 100).toFixed(1) === '47.2', (fall * 100).toFixed(1) + '%');
  // The map's rate is the chart's (cfgMoneyWeightedCAGR -> moneyWeightedCAGR): the money counted at the month-end rows.
  const { moneyWeightedCAGR } = require('../js/metrics.js');
  const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);
  const paid = Object.keys(monthly(3000)).length, years = (Date.parse(dates[END]) - Date.parse(dates[START])) / (365.25 * 864e5);
  const rate = moneyWeightedCAGR(80000, 3000, 0, dates[START], dates[END], years, log[log.length - 1].value, monthEnds, 80000 + 3000 * paid);
  ck('and its money-weighted rate 458.5% a year', rate.toFixed(1) === '458.5', rate.toFixed(1) + '%');
  // The map of 3 December 2026: $100K once at 0.1% a trade, the rate the same measure.
  const mapLump = settings => { const l = run(mine, { ...settings, tradeCost: 0.1 }); let t = 0, f = 0; l.forEach(r => { t = Math.max(t, r.value); f = Math.max(f, 1 - r.value / t); });
    return moneyWeightedCAGR(100000, 0, 0, dates[START], dates[END], years, l[l.length - 1].value, monthEnds, 100000).toFixed(1) + '%, ' + (f * 100).toFixed(1) + '%'; };
  ck('the map\'s measure, $100K once at 0.1% a trade: 433.5%, 47.2%', mapLump({}) === '433.5%, 47.2%', mapLump({}));
  ck('and at the seven values before: 418.4%, 47.2%', mapLump(BEFORE_3_DEC) === '418.4%, 47.2%', mapLump(BEFORE_3_DEC));
  // $100K once, as the map ran it.
  const lump = run(mine, {}), lumpYears = (Date.parse(lump[lump.length - 1].date) - Date.parse(lump[0].date)) / (365.25 * 864e5);
  let top = 0, lumpFall = 0; lump.forEach((row) => { top = Math.max(top, row.value); lumpFall = Math.max(lumpFall, 1 - row.value / top); });
  const lumpText = ((Math.pow(lump[lump.length - 1].value / lump[0].value, 1 / lumpYears) - 1) * 100).toFixed(1) + '%, ' + (lumpFall * 100).toFixed(1) + '%';
  ck('$100K once: 454.4%, 47.2%', lumpText === '454.4%, 47.2%', lumpText);
  ck('it holds SOXS late in the week', log.some(row => row.held === 'SOXS') && !run(fit, {}).some(row => row.held === 'SOXS'));
}

// ---- 6. The card ----
{
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
  const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
  vm.createContext(page);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
  const card = page.LIBRARY.find(entry => entry.n === FIT_2010), other = page.LIBRARY.find(entry => entry.n === 53);
  ck('the card\'s late-week sentence names the Monday sale', card.rules.includes('hold SOXS from Wednesday’s close to Monday’s, and over the weekend only if TQQQ ends Friday under that Wednesday’s close.'), card.rules.match(/Late-week SOXS:[^\n]*/)[0]);
  const runUpLine = (card.rules.match(/^No run-up:.*$/m) || [''])[0];
  ck('the card\'s run-up line: GLD, 28.5%, its closes 325 and 528 back', ['SOXL', 'TQQQ', 'GLD', '28.5%', '325', '528'].every(fact => runUpLine.includes(fact)), runUpLine);
  ck('the 1983 fit\'s card keeps Monday', other.rules.includes('from Wednesday’s close to Monday’s'));
  ck(`the card starts with what it does, no fit history (${COUNT} settings moved)`, !/^Fitted to/.test(card.rules) && /^[A-Z][^\n]{10,}\./.test(card.rules), card.rules.split('\n')[0]);
}

console.log(failures ? `\n${failures} check(s) failed` : 'library 2010-2025 fit: all checks passed');
process.exit(failures ? 1 : 0);
