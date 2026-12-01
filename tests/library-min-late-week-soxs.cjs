/*
 * Library strategy #134, "Min - late-week SOXS": the user's copy of #78 (84-25 - Min - late-week SQQQ) at their pick on
 * the map of Q1 2010 to Q4 2025, made on 1 December 2026 (the #134 section of js/strategy-library-code.js).
 * Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its settings are #78's, in the same order, with 14 defaults moved (the user's five edits and the map's nine) and
 *      no other, each one of its setting's options;
 *   2. it trades as #78 does with those 14 set by hand, row for row: a lump sum, contributions and a withdrawal;
 *   3. its settings read as #78's, tips included;
 *   4. with the map's money ($80K and $3K a month, Q1 2010 to Q4 2025): 133.8% a year, max drawdown 69.7% (the map's
 *      note: 134.7%, 69.7%); with the five edits only 61.8%, 73.7% (the note's "before": 61.7%, 73.7%); $100K once:
 *      128.6%, 69.7%;
 *   5. the weeks: with no weekend check a down-trend week holds SOXS from Wednesday's close to Monday's; a lag week
 *      holds it over Thursday and Friday;
 *   6. the card: the rules at the pick, the two example weeks as the run trades them, the map's note.
 *
 *   node tests/library-min-late-week-soxs.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { moneyWeightedCAGR } = require('../js/metrics.js');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) { failures++; console.log('  FAIL  ' + name + (detail ? '   ' + detail : '')); } };

const BASE = 78, N = 134;
const EDITS = { trendFund: 'soxl', fund: 'soxl', rsiFund: 'soxl', park: 'soxs', lagVs: 'tqqq' };
const PICK = { trendUnder: 8, trendDays: 34, trendLine: 'average', weekendCheck: false, rsiDays: 15, rsiLevel: 44, lagFund: 'soxl', lagDays: 7, lagBy: 1.5 };
const MOVED = { ...EDITS, ...PICK };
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
  ck('14 defaults differ from #78\'s, the five edits and the pick\'s nine', moved.length === 14 && moved.slice().sort().join() === Object.keys(MOVED).sort().join() && moved.every(id => now[id] === MOVED[id]),
    moved.map(id => id + '=' + now[id]).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p])), values = id => byId[id].options.map(o => (o && typeof o === 'object' ? o.value : o));
  ck('each is one of its setting\'s own choices', Object.entries(MOVED).every(([id, v]) => values(id).includes(v)), Object.keys(MOVED).filter(id => !values(id).includes(MOVED[id])).join());
  ck('its name', mine.name === 'Min - late-week SOXS', mine.name);
}

// ---- 2. It is #78 with the 14 set by hand ----
{
  const withMoney = { ...firstCloses(4000), '2020-06-15': -50000 };
  ck('a lump sum: #78 with the 14 set by hand, row for row', sameRows(run(mine, {}), run(base, MOVED)));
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
  ck('with the map\'s money: 133.8%, 69.7%', mapNumbers(mine, {}) === '133.8%, 69.7%', mapNumbers(mine, {}));
  ck('#78 with the five edits only: 61.8%, 73.7%, the map note\'s "before"', mapNumbers(base, EDITS) === '61.8%, 73.7%', mapNumbers(base, EDITS));
  const lump = run(mine, {}), lumpText = ((Math.pow(lump[lump.length - 1].value / lump[0].value, 1 / years) - 1) * 100).toFixed(1) + '%, ' + fallOf(lump).toFixed(1) + '%';
  ck('$100K once: 128.6%, 69.7%', lumpText === '128.6%, 69.7%', lumpText);
}

// ---- 5. The weeks, since 2010 to the last close ----
const all = run(mine, {}, { to: LAST });
{
  const starts = all.map((row, k) => k).filter(k => k > 0 && all[k].held === 'SOXS' && all[k - 1].held !== 'SOXS');
  const shape = k => [all[k], all[k + 1], all[k + 2], all[k + 3]].map(r => `${weekday(r.date)}${r.held}`).join(' ');
  const down = starts.filter(k => /^The week's SOXS days in a down trend/.test(all[k].note || '') && weekday(all[k].date) === 3
    && [4, 5, 1].every((day, j) => weekday(all[k + 1 + j].date) === day));
  ck(`in each of the ${down.length} down-trend weeks with a full Thursday, Friday and Monday, SOXS from Wednesday's close to Monday's`,
    down.length > 10 && down.every(k => shape(k) === '3SOXS 4SOXS 5SOXS 1SOXL'), down.map(shape).filter(s => s !== '3SOXS 4SOXS 5SOXS 1SOXL').join(', '));
  const lag = starts.filter(k => /^A skipped week taken for the days before the weekend/.test(all[k].note || '') && weekday(all[k].date) === 3
    && weekday(all[k + 1].date) === 4 && weekday(all[k + 2].date) === 5);
  ck(`in each of the ${lag.length} lag weeks with a full Thursday and Friday, SOXS from Wednesday's close and SOXL again at Friday's`,
    lag.length > 10 && lag.every(k => shape(k).startsWith('3SOXS 4SOXS 5SOXL')), lag.map(shape).filter(s => !s.startsWith('3SOXS 4SOXS 5SOXL')).join(', '));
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
  const facts = ['Holds SOXL, and SOXS from Wednesday to Monday', 'more than 8% under the average of the 34 closes before it', 'SOXS is held over Thursday, Friday and Monday',
    'SOXL’s RSI over 15 days is at 44 or under', 'SOXS over Thursday and Friday, when SOXL’s return over 7 days trails TQQQ’s by more than 1.5%'];
  ck('the card states the rules at the pick', facts.every(f => card.rules.includes(f)), facts.filter(f => !card.rules.includes(f)).join(' | '));
  ck('no weekend check on the card', !/Weekend check/.test(card.rules));
  // The two example weeks, as the run trades them: the gain from the Wednesday close in SOXS to the close back in SOXL.
  const row = date => all.find(r => r.date === date), gain = (a, b) => ((row(b).value / row(a).value - 1) * 100).toFixed(1) + '%';
  ck('28 October 2026: a down-trend week, 14.5% under, RSI 45, SOXS to Monday 2 November: +46.0%',
    /−14\.5% against its 34-day average.*RSI\(15\) 45\)/.test(row('2026-10-28').note) && row('2026-11-02').held === 'SOXL' && gain('2026-10-28', '2026-11-02') === '46.0%', gain('2026-10-28', '2026-11-02'));
  ck('18 November 2026: a lag week, 49.1% under, RSI 35, 3.4 points behind TQQQ, SOXS to Friday 20 November: +42.3%',
    /SOXL −3\.4% against TQQQ over 7 days.*−49\.1% against its 34-day average.*RSI\(15\) 35\)/.test(row('2026-11-18').note) && row('2026-11-20').held === 'SOXL' && gain('2026-11-18', '2026-11-20') === '42.3%', gain('2026-11-18', '2026-11-20'));
  const i = dates.indexOf('2026-11-18'), move = (f) => ((data[f][i] / data[f][i - 7] - 1) * 100).toFixed(1);
  ck('and over those 7 days SOXL fell 12.3% and TQQQ 8.9%', move('soxl') === '-12.3' && move('tqqq') === '-8.9', move('soxl') + ' ' + move('tqqq'));
  ck('the examples are on the card', ['14.5% under its 34-day average, RSI 45', '+46.0%', '49.1% under, RSI 35', 'SOXL fell 12.3% and TQQQ 8.9%, 3.4 points apart', '+42.3%'].every(f => card.rules.includes(f)));
  ck('its note quotes the map and calls the years its fit years', /134\.7% a year, max drawdown 69\.7% \(before the pick 61\.7%, 73\.7%\)/.test(card.reported) && /no test of it/.test(card.reported));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library Min - late-week SOXS: all checks passed');
process.exit(failures ? 1 : 0);
