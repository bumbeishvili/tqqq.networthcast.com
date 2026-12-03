/*
 * Library strategy #134, "Min - late-week SOXS": the user's copy of #78 (84-25 - Min - late-week SQQQ) at their pick on
 * the map of Q1 2010 to Q4 2025, made on 1 December 2026, and since 3 December 2026 at their next pick on that map, run
 * at 0.1% a trade (the #134 section of js/strategy-library-code.js).
 * Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its settings are #78's, in the same order, with 13 defaults moved (the pick of 3 December) and no other, each one
 *      of its setting's options;
 *   2. it trades as #78 does with those 13 set by hand, row for row: a lump sum, contributions and a withdrawal;
 *   3. its settings read as #78's, tips included;
 *   4. the map of 3 December ($100K once at 0.1% a trade, Q1 2010 to Q4 2025): 173.7% a year, max drawdown 48.0%, and
 *      121.6%, 69.8% at the settings of 1 December; those, with $80K and $3K a month: 133.8%, 69.7% (that map's note:
 *      134.7%, 69.7%), and with the five edits only 61.8%, 73.7% (the note's "before": 61.7%, 73.7%); $100K once at its
 *      defaults: 188.1%, 47.0%;
 *   5. the weeks: a down-trend week holds SOXS from Wednesday's close to Monday's, or to Friday's when TQQQ is not under
 *      Wednesday's close there (the weekend check); a lag week holds it over Thursday alone;
 *   6. the card: the rules at the pick, the two example weeks as the run trades them, the maps' notes.
 *
 *   node tests/library-min-late-week-soxs.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { moneyWeightedCAGR } = require('../js/metrics.js');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) { failures++; console.log('  FAIL  ' + name + (detail ? '   ' + detail : '')); } };

const BASE = 78, N = 134;
// 1 December 2026: the user's five edits and the map's nine.
const EDITS = { trendFund: 'soxl', fund: 'soxl', rsiFund: 'soxl', park: 'soxs', lagVs: 'tqqq' };
const FIRST = { ...EDITS, trendUnder: 8, trendDays: 34, trendLine: 'average', weekendCheck: false, rsiDays: 15, rsiLevel: 44, lagFund: 'soxl', lagDays: 7, lagBy: 1.5 };
// 3 December 2026: the pick, as it differs from #78 (its median and weekend check are #78's own).
const MOVED = { trendFund: 'tqqq', trendUnder: -1.5, trendDays: 30, fund: 'tqqq', park: 'soxs', rsiFund: 'tqqq', rsiDays: 10, rsiLevel: 40.5, lagFund: 'spy', lagDays: 5, lagVs: 'brkb', lagBy: 1.5, lagHold: 'day' };
const { dates } = data, at = d => dates.findIndex(x => x >= d);
const START = at('2010-01-04') - 1, END = at('2026-01-01') - 1, LAST = dates.length - 1;
const base = strategyOf(BASE), mine = strategyOf(N);
const run = (strategy, settings, { contributions = {}, initial = 100000, from = START, to = END } = {}) =>
  strategy.run(data, { ...defaultsOf(strategy), ...settings, initial, contributions, startIdx: from, endIdx: to, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
const firstCloses = amount => Object.fromEntries(dates.slice(START + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, amount]));
const fallOf = (log) => { let peak = 0, fall = 0; for (const row of log) { peak = Math.max(peak, row.value); fall = Math.max(fall, 1 - row.value / peak); } return fall * 100; };
const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();

// ---- 1. The settings ----
{
  const ids = settingsOf(mine).map(p => p.id);
  ck('its settings are #78\'s, in the same order', ids.join() === settingsOf(base).map(p => p.id).join());
  const was = defaultsOf(base), now = defaultsOf(mine);
  const moved = ids.filter(id => JSON.stringify(now[id]) !== JSON.stringify(was[id]));
  ck('13 defaults differ from #78\'s, the pick\'s', moved.length === 13 && moved.slice().sort().join() === Object.keys(MOVED).sort().join() && moved.every(id => now[id] === MOVED[id]),
    moved.map(id => id + '=' + now[id]).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p])), values = id => byId[id].options.map(o => (o && typeof o === 'object' ? o.value : o));
  ck('each is one of its setting\'s own choices', Object.entries(MOVED).every(([id, v]) => values(id).includes(v)), Object.keys(MOVED).filter(id => !values(id).includes(MOVED[id])).join());
  ck('its name', mine.name === 'Min - late-week SOXS', mine.name);
}

// ---- 2. It is #78 with the 13 set by hand ----
{
  const withMoney = { ...firstCloses(4000), '2020-06-15': -50000 };
  ck('a lump sum: #78 with the 13 set by hand, row for row', sameRows(run(mine, {}), run(base, MOVED)));
  ck('contributions and a withdrawal: the same', sameRows(run(mine, {}, { contributions: withMoney }), run(base, MOVED, { contributions: withMoney })));
  ck('and the two differ at their defaults, so the checks above can fail', !sameRows(run(mine, {}), run(base, {})));
}

// ---- 3. The texts ----
{
  const texts = s => s.params.map(p => [p.id || 'section', p.section || p.label, p.text || '', p.tip || ''].join('|'));
  ck('its settings read as #78\'s', texts(mine).join('\n') === texts(base).join('\n'));
}

// ---- 4. The map's numbers ----
{
  const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);
  const contributions = firstCloses(3000), years = (Date.parse(dates[END]) - Date.parse(dates[START])) / (365.25 * 864e5);
  const mapNumbers = (strategy, settings) => {
    const log = run(strategy, settings, { contributions, initial: 80000 });
    const rate = moneyWeightedCAGR(80000, 3000, 0, dates[START], dates[END], years, log[log.length - 1].value, monthEnds, 80000 + 3000 * Object.keys(contributions).length);
    return rate.toFixed(1) + '%, ' + fallOf(log).toFixed(1) + '%';
  };
  // The map of 3 December 2026: $100K once at 0.1% a trade, the rate the same measure.
  const mapLump = settings => { const log = run(base, { ...settings, tradeCost: 0.1 });
    return moneyWeightedCAGR(100000, 0, 0, dates[START], dates[END], years, log[log.length - 1].value, monthEnds, 100000).toFixed(1) + '%, ' + fallOf(log).toFixed(1) + '%'; };
  ck('the map of 3 December, $100K once at 0.1% a trade: 173.7%, 48.0%', mapLump(MOVED) === '173.7%, 48.0%', mapLump(MOVED));
  ck('and at the settings of 1 December: 121.6%, 69.8%', mapLump(FIRST) === '121.6%, 69.8%', mapLump(FIRST));
  ck('the settings of 1 December with that map\'s money: 133.8%, 69.7%', mapNumbers(base, FIRST) === '133.8%, 69.7%', mapNumbers(base, FIRST));
  // #78 as it stood then: its down trend moved on 3 December 2026 (-0.5% over a 28-day median; -3% over 27 days before).
  const EDITS_THEN = { ...EDITS, trendUnder: -3, trendDays: 27 };
  ck('#78 with the five edits only: 61.8%, 73.7%, that map note\'s "before"', mapNumbers(base, EDITS_THEN) === '61.8%, 73.7%', mapNumbers(base, EDITS_THEN));
  const lump = run(mine, {}), lumpText = ((Math.pow(lump[lump.length - 1].value / lump[0].value, 1 / years) - 1) * 100).toFixed(1) + '%, ' + fallOf(lump).toFixed(1) + '%';
  ck('$100K once at its defaults: 188.1%, 47.0%', lumpText === '188.1%, 47.0%', lumpText);
}

// ---- 5. The weeks, since 2010 to the last close ----
const all = run(mine, {}, { to: LAST });
{
  // Weeks with four closes from the switch (the last close can be a switch: 2 December 2026).
  const starts = all.map((row, k) => k).filter(k => k > 0 && k + 3 < all.length && all[k].held === 'SOXS' && all[k - 1].held !== 'SOXS');
  const shape = k => [all[k], all[k + 1], all[k + 2], all[k + 3]].map(r => `${weekday(r.date)}${r.held}`).join(' ');
  // The weekend check: TQQQ bought back at Friday's close when it is not under Wednesday's close there.
  const T = data.tqqq, ix = new Map(dates.map((d, i) => [d, i])), expected = k => (T[ix.get(all[k + 2].date)] < T[ix.get(all[k].date)] ? '3SOXS 4SOXS 5SOXS 1TQQQ' : '3SOXS 4SOXS 5TQQQ');
  const down = starts.filter(k => /^The week's SOXS days in a down trend/.test(all[k].note || '') && weekday(all[k].date) === 3
    && [4, 5, 1].every((day, j) => weekday(all[k + 1 + j].date) === day));
  const fridays = down.filter(k => expected(k).endsWith('5TQQQ')).length;
  ck(`in each of the ${down.length} down-trend weeks with a full Thursday, Friday and Monday, SOXS from Wednesday's close to Monday's, or to Friday's (${fridays})`,
    down.length > 10 && fridays > 10 && down.every(k => shape(k).startsWith(expected(k))), down.filter(k => !shape(k).startsWith(expected(k))).map(shape).join(', '));
  const lag = starts.filter(k => /^A skipped week taken for one day/.test(all[k].note || '') && weekday(all[k].date) === 3 && weekday(all[k + 1].date) === 4);
  ck(`in each of the ${lag.length} lag weeks with a full Thursday, SOXS from Wednesday's close and TQQQ again at Thursday's`,
    lag.length > 10 && lag.every(k => shape(k).startsWith('3SOXS 4TQQQ')), lag.map(shape).filter(s => !s.startsWith('3SOXS 4TQQQ')).join(', '));
}

// ---- 6. The card ----
{
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
  const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
  vm.createContext(page);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
  const card = page.LIBRARY.find(e => e.n === N);
  ck('the card: its name, runnable, shown', !!card && card.name === 'Min - late-week SOXS' && card.runnable === true && !card.hidden, card && card.name);
  const facts = ['Holds TQQQ, and SOXS from Wednesday to Monday', 'under the median of the 30 closes before it, or less than 1.5% over it', 'SOXS is held over Thursday, Friday and Monday',
    'Weekend check: if TQQQ is not under Wednesday’s close at Friday’s close', 'TQQQ’s RSI over 10 days is at 40.5 or under', 'for one day, SOXS over Thursday, when SPY’s return over 5 days trails BRKB’s by more than 1.5%'];
  ck('the card states the rules at the pick', facts.every(f => card.rules.includes(f)), facts.filter(f => !card.rules.includes(f)).join(' | '));
  // The two example weeks, as the run trades them: the gain from the Wednesday close in SOXS to the close back in SOXL.
  const row = date => all.find(r => r.date === date), gain = (a, b) => ((row(b).value / row(a).value - 1) * 100).toFixed(1) + '%';
  ck('28 October 2026: a down-trend week, 6.9% under, RSI 49, SOXS to Monday 2 November: +46.0%',
    /TQQQ −6\.9% against its 30-day median.*RSI\(10\) 49\)/.test(row('2026-10-28').note) && row('2026-10-30').held === 'SOXS' && row('2026-11-02').held === 'TQQQ' && gain('2026-10-28', '2026-11-02') === '46.0%', gain('2026-10-28', '2026-11-02'));
  ck('4 November 2026: a lag week, 17.7% under, RSI 36, SPY 7.9 points behind BRKB, SOXS over Thursday 5 November: +39.2%',
    /SPY −7\.9% against BRKB over 5 days.*TQQQ −17\.7% against its 30-day median.*RSI\(10\) 36\)/.test(row('2026-11-04').note) && row('2026-11-05').held === 'TQQQ' && gain('2026-11-04', '2026-11-05') === '39.2%', gain('2026-11-04', '2026-11-05'));
  const i = dates.indexOf('2026-11-04'), move = (f) => ((data[f][i] / data[f][i - 5] - 1) * 100).toFixed(1);
  ck('and over those 5 days SPY fell 0.7% and BRKB rose 7.2%', move('spy') === '-0.7' && move('brkb') === '7.2', move('spy') + ' ' + move('brkb'));
  ck('the examples are on the card', ['6.9% under its 30-day median, RSI 49', '+46.0%', '17.7% under, RSI 36', 'SPY fell 0.7% and BRKB rose 7.2%, 7.9 points apart', 'SOXS over Thursday, +39.2%'].every(f => card.rules.includes(f)));
  ck('its note quotes the map of 3 December, at 0.1%', /\$100K once at 0\.1% a trade: 173\.7% a year \(121\.6%\), max drawdown 48\.0% \(69\.8%\)/.test(card.reported));
  ck('and keeps the map of 1 December, and calls the years its fit years', /134\.7% a year, max drawdown 69\.7% \(before the pick 61\.7%, 73\.7%\)/.test(card.reported) && /no test of it/.test(card.reported));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library Min - late-week SOXS: all checks passed');
process.exit(failures ? 1 : 0);
