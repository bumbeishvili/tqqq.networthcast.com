/*
 * Library entry #270, "Bare test - Three-way rotation" (the user, 11 December 2026: "let's put three way rotation into
 * the strategy [library], I want to start testing it"): #95's race with three slots, starting at Bare Four-way
 * rotation's settings without its fourth slot. Pure Node, on the repo's own price history. Checks:
 *   1. the card: "Bare test - Three-way rotation", tag bare, runnable, shown, the code under the same name;
 *   2. its settings: the lookback, three slots (no fourth), the level, the park, when, one trade per day, cash interest
 *      and trading cost; its defaults are #95's without the fourth slot;
 *   3. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades, the share of closes in each
 *      fund), 2026 to the close the card names;
 *   4. what each close holds, worked out here from the prices alone;
 *   5. at its defaults it is #95 with the fourth slot's signal at none, row for row;
 *   6. every setting but the costs changes the run when moved to some other option;
 *   7. a slot at none is out of the race; with all three at none the run stops, saying so.
 *
 *   node tests/library-three-way-rotation.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d), T = dates.length;
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = T - 1;
const N = 270, FOUR = 95, SLOTS = [1, 2, 3], st = strategyOf(N), params = settingsOf(st), D = defaultsOf(st);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastCloseOn = (iso) => { const k = dates.findIndex(x => x > iso); return k < 0 ? NOW : k - 1; };
const run = (settings = {}, { from = A, to = NOW, n = N } = {}) => strategyOf(n).run(data, { ...defaultsOf(strategyOf(n)), ...settings, initial: 100000, contributions: {}, startIdx: from, endIdx: to, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held);
const optionValue = o => (o && typeof o === 'object' ? o.value : o);
const nameOf = (fund) => (fund === 'cash' ? 'CASH' : fund.toUpperCase());

// ---- 1. The card ----
// js/strategy-library.js reads INVERSE_FUNDS from js/strategy-library-code.js, which the page loads before it.
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const inverse = JSON.parse(/const INVERSE_FUNDS = (\[[^\]]+\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library-code.js'), 'utf8'))[1]);
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0, INVERSE_FUNDS: inverse };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
const card = page.LIBRARY.find(e => e.n === N);
ck('#270: card "Bare test - Three-way rotation", tag bare, runnable, shown', !!card && card.name === 'Bare test - Three-way rotation' && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
ck('#270: one card under this number', page.LIBRARY.filter(e => e.n === N).length === 1);

// ---- 2. The settings and the defaults ----
const ids = params.map(p => p.id), wantIds = ['lookback', ...SLOTS.flatMap(k => ['sig' + k, 'hold' + k]), 'level', 'park', 'when', 'splitDays', 'cashRate', 'tradeCost'];
ck('#270: the lookback, three slots, the level, the park, when, one trade per day and the costs', JSON.stringify(ids) === JSON.stringify(wantIds), ids.join());
const D4 = defaultsOf(strategyOf(FOUR)), shared = Object.keys(D4).filter(id => !/4$/.test(id));
ck('#270: its defaults are #95\'s without the fourth slot', shared.every(id => D[id] === D4[id]) && Object.keys(D).length === shared.length, shared.filter(id => D[id] !== D4[id]).map(id => `${id} ${D[id]} / ${D4[id]}`).join());
ck('#270: cash interest and trading cost, fit: false', ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)));

// ---- 3. The card's numbers ----
{
  const log = run({}, { to: Z }).log;
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  const cagr = ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), trades = log.filter(r => ['buy', 'sell', 'switch'].includes(r.action)).length;
  const closes = log.slice(1), share = (fund) => Math.round(closes.filter(r => r.held === fund).length / closes.length * 100);
  const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
  const yEnd = lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`);
  const y = run({}, { from: Z, to: yEnd }).log, y26 = (y.at(-1).value / y[0].value - 1) * 100;
  const y26Text = (y26 < 0 ? '−' : '+') + Math.abs(y26).toFixed(1) + '%';
  ck('#270 card: a year, 2010-2025', says.includes(`$100K once: ${cagr}% a year,`), cagr);
  ck('#270 card: max drawdown', says.includes(`max drawdown ${(fall * 100).toFixed(1)}%;`), (fall * 100).toFixed(1));
  ck('#270 card: trades', says.includes(`, ${trades} trades.`), String(trades));
  ck('#270 card: the share of closes in each fund', says.includes(`TQQQ on ${share('TQQQ')}% of closes, cash on ${share('CASH')}%, SOXL on ${share('SOXL')}%,`), `${share('TQQQ')} ${share('CASH')} ${share('SOXL')}`);
  ck('#270 card: 2026 to the close it names', says.includes(`2026: ${y26Text}.`), y26Text);
  const four = run({}, { to: Z, n: FOUR }).log; let p4 = 0, f4 = 0; four.forEach(r => { p4 = Math.max(p4, r.value); f4 = Math.max(f4, 1 - r.value / p4); });
  const cagr4 = ((Math.pow(four.at(-1).value / four[0].value, 1 / yrs) - 1) * 100).toFixed(1);
  ck('#270 card: Bare Four-way rotation\'s figures', says.includes(`Bare Four-way rotation: ${cagr4}% a year, max drawdown ${(f4 * 100).toFixed(1)}%.`), `${cagr4} ${(f4 * 100).toFixed(1)}`);
}

// ---- 4. What each close holds, from the prices alone ----
// After close i the money is in the slot fund of the signal with the best return over the lookback, or in the park
// when that return is not above the level; with no full lookback, in the park.
function heldFromPrices(settings) {
  const L = settings.lookback, slots = SLOTS.map(k => ({ sig: settings['sig' + k], hold: settings['hold' + k] })).filter(s => s.sig !== 'none');
  return (i) => {
    const rets = slots.map(s => ({ ...s, r: data[s.sig][i] / data[s.sig][i - L] - 1 }));
    if (i - L < 0 || rets.some(s => !(s.r === s.r))) return null;
    const best = rets.reduce((a, b) => (b.r > a.r ? b : a));
    return nameOf(best.r > settings.level / 100 ? best.hold : settings.park);
  };
}
function holdsAsPrices(settings, label) {
  const all = { ...D, ...settings }, want = heldFromPrices(all), log = run(settings).log;
  const off = log.filter((r, k) => { const i = A + k, w = want(i); return w !== null && r.held !== w; });
  ck(`#270 ${label}: every close holds what the prices say`, off.length === 0 && log.length === NOW - A + 1, off.slice(0, 3).map(r => `${r.date} ${r.held}`).join('; '));
  return log;
}
{
  const log = holdsAsPrices({}, 'at its defaults');
  ck('#270 at its defaults: it held TQQQ, SOXL and cash', ['TQQQ', 'SOXL', 'CASH'].every(f => log.some(r => r.held === f)));
  holdsAsPrices({ lookback: 126, sig1: 'qqq', hold1: 'tqqq', sig2: 'soxx', hold2: 'soxl', sig3: 'gld', hold3: 'gld', level: 0, park: 'cash' }, 'holding the leader, 126 days');
  holdsAsPrices({ sig2: 'none' }, 'with slot 2 at none');
}

// ---- 5. #95 without its fourth slot ----
ck('#270 at its defaults is #95 with slot 4 at none, row for row', sameRows(run().log, run({ sig4: 'none' }, { n: FOUR }).log));
ck('#270 is not #95 as it stands', !sameRows(run().log, run({}, { n: FOUR }).log));

// ---- 6. Every setting moves the run ----
{
  const base = run().log, COSTS = ['cashRate', 'tradeCost'];
  const still = params.filter(p => !COSTS.includes(p.id)).filter(p => !p.options.map(optionValue).some(v => v !== D[p.id] && !sameRows(run({ [p.id]: v }).log, base)));
  ck('#270: every setting but the costs changes the run at some other option', still.length === 0, still.map(p => p.id).join());
}

// ---- 7. A slot at none ----
{
  const none = Object.fromEntries(SLOTS.map(k => ['sig' + k, 'none']));
  let said = ''; try { run(none); } catch (e) { said = e.message; }
  ck('#270: with every slot at none the run stops, saying so', said === 'The rotation needs at least one slot with a signal fund', said);
  const one = run({ sig2: 'none', sig3: 'none' }).log;
  ck('#270: with only SOXX in the race it holds TQQQ or SOXL', one.slice(D.lookback + 1).every(r => r.held === 'TQQQ' || r.held === 'SOXL') && one.some(r => r.held === 'SOXL'));
}

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
