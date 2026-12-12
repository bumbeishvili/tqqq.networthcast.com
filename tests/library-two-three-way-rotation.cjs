/*
 * Library entries #270 "Three-way rotation" and #271 "Two-way rotation" (the user, 11 December 2026: "let's put three
 * way rotation into the strategy [library], I want to start testing it", then "lets remove none for it and also have
 * two way rotation as a separate strategy"): #95's race with three slots and with two. Each started at #95's settings
 * without the slots it lacks, under "Bare test - …". #270 is fitted since 12 December 2026 (the user: "set this as
 * default"): its defaults are the user's pick on the map and it is named "Bare Three-way rotation". Neither has "none"
 * among a slot's signal funds; #95 keeps it. Pure Node, on the repo's own price history. Checks, for each entry:
 *   1. the card: its name ("Bare …" once fitted, its test name kept as a former name), tag bare, runnable, shown, the
 *      code under the same name;
 *   2. its settings: the lookback, its slots (no more), the level, the park, when, one trade per day, cash interest and
 *      trading cost; until fitted its defaults are #95's without the slots it lacks; the card's rules say its
 *      defaults; no slot offers "none";
 *   3. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades, the closes in each fund) and
 *      2026 to the close the card names; a fitted card gives the start settings' figures beside them; one not fitted
 *      gives the figures with the next slot back;
 *   4. what each close holds, worked out here from the prices alone;
 *   5. at its defaults it is #95 with the slots it lacks at none, row for row, and the larger entry with its last slot
 *      a copy of its first;
 *   6. every setting but the costs changes the run when moved to some other option;
 *   7. a "none" left in a slot by a copy saved before stops the run, naming the slot.
 *
 *   node tests/library-two-three-way-rotation.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d), T = dates.length;
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = T - 1, FOUR = 95;
// `larger`: the entry with one slot more. `fitted`: its defaults are the user's pick on the map (#270 since 12
// December 2026); one not fitted stands at its start settings.
const ENTRIES = [
  { n: 270, name: 'Three-way rotation', count: 3, larger: 95, fitted: true },
  { n: 271, name: 'Two-way rotation', count: 2, larger: 270 },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastCloseOn = (iso) => { const k = dates.findIndex(x => x > iso); return k < 0 ? NOW : k - 1; };
const run = (n, settings = {}, { from = A, to = NOW } = {}) => strategyOf(n).run(data, { ...defaultsOf(strategyOf(n)), ...settings, initial: 100000, contributions: {}, startIdx: from, endIdx: to, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held);
const optionValue = o => (o && typeof o === 'object' ? o.value : o);
const nameOf = (fund) => (fund === 'cash' ? 'CASH' : fund.toUpperCase());
// A run's yearly rate and deepest fall, as the cards give them.
function figures(log) {
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  return { cagr: ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), fall: (fall * 100).toFixed(1) };
}

// js/strategy-library.js reads INVERSE_FUNDS from js/strategy-library-code.js, which the page loads before it.
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const inverse = JSON.parse(/const INVERSE_FUNDS = (\[[^\]]+\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library-code.js'), 'utf8'))[1]);
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0, INVERSE_FUNDS: inverse };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

const FOUR_SIGNALS = settingsOf(strategyOf(FOUR)).find(p => p.id === 'sig1').options.map(optionValue);
ck('#95 keeps "none" among its signal funds', FOUR_SIGNALS.includes('none'));

const D95 = defaultsOf(strategyOf(FOUR));
const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1) + '%';
for (const { n: N, name, count, larger, fitted } of ENTRIES) {
  const tag = '#' + N, SLOTS = Array.from({ length: count }, (x, k) => k + 1), st = strategyOf(N), params = settingsOf(st), D = defaultsOf(st);
  console.log(`\n${tag} ${name}`);
  // The start settings: #95's without the slots this entry lacks.
  const START = Object.fromEntries(Object.keys(D).map(id => [id, D95[id]]));

  // ---- 1. The card ----
  const card = page.LIBRARY.find(e => e.n === N), cardName = (fitted ? 'Bare ' : 'Bare test - ') + name;
  ck(`${tag}: card "${cardName}", tag bare, runnable, shown`, !!card && card.name === cardName && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
  if (fitted) ck(`${tag} fitted: its test name is kept as a former name`, JSON.stringify(card.formerNames) === JSON.stringify(['Bare test - ' + name]), JSON.stringify(card.formerNames));
  ck(`${tag}: one card under this number`, page.LIBRARY.filter(e => e.n === N).length === 1);

  // ---- 2. The settings and the defaults ----
  const ids = params.map(p => p.id), wantIds = ['lookback', ...SLOTS.flatMap(k => ['sig' + k, 'hold' + k]), 'level', 'park', 'when', 'splitDays', 'cashRate', 'tradeCost'];
  ck(`${tag}: the lookback, ${count} slots, the level, the park, when, one trade per day and the costs`, JSON.stringify(ids) === JSON.stringify(wantIds), ids.join());
  const moved = Object.keys(D).filter(id => D[id] !== START[id]);
  if (fitted) ck(`${tag} fitted: its defaults moved from the start settings`, moved.length > 0, moved.join());
  else ck(`${tag}: its defaults are #${FOUR}'s without the slots it lacks`, moved.length === 0 && Object.keys(D).every(id => id in D95), moved.map(id => `${id} ${D[id]} / ${START[id]}`).join());
  const said = (fund) => (fund === 'cash' ? 'cash' : fund.toUpperCase());
  const rulesWant = [`Reading: returns over the last ${D.lookback} days.`, `Holds: ${SLOTS.map(k => `${said(D['hold' + k])} while ${said(D['sig' + k])} leads`).join(', ')}.`, `Weak leader: ${said(D.park)} when the leader is not up more than ${D.level}%.`];
  ck(`${tag}: the card's rules say its defaults`, rulesWant.every(line => card.rules.includes(line)), rulesWant.filter(line => !card.rules.includes(line)).join(' | '));
  ck(`${tag}: cash interest and trading cost, fit: false`, ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)));
  const signals = SLOTS.map(k => params.find(p => p.id === 'sig' + k).options.map(optionValue));
  ck(`${tag}: no slot offers "none"; each offers #95's signal funds`, signals.every(list => !list.includes('none') && JSON.stringify(list) === JSON.stringify(FOUR_SIGNALS.filter(v => v !== 'none'))), signals.map(list => list.join()).join(' | '));
  ck(`${tag}: no setting's tip speaks of "none"`, !params.some(p => /none/i.test(p.tip || '')), params.filter(p => /none/i.test(p.tip || '')).map(p => p.id).join());

  // ---- 3. The card's numbers ----
  {
    const tradesOf = (log) => log.filter(r => ['buy', 'sell', 'switch'].includes(r.action)).length;
    const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
    const yEnd = lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`);
    const y2026 = (settings) => { const y = run(N, settings, { from: Z, to: yEnd }).log; return signed((y.at(-1).value / y[0].value - 1) * 100); };
    const log = run(N, {}, { to: Z }).log, { cagr, fall } = figures(log), trades = tradesOf(log);
    const countsOf = (rows) => [...new Set(rows.map(r => r.held))].map(f => [f === 'CASH' ? 'cash' : f, rows.filter(r => r.held === f).length]).sort((a, b) => b[1] - a[1]);
    if (fitted) {
      // The pick's figures, the start settings' in brackets.
      const startLog = run(N, START, { to: Z }).log, start = figures(startLog), half = lastCloseOn('2017-12-31');
      const halves = (settings) => [figures(run(N, settings, { to: half }).log).cagr, figures(run(N, settings, { from: half, to: Z }).log).cagr];
      const [early, late] = halves({}), [early0, late0] = halves(START);
      const closes = countsOf(log).map(([f, k], at) => `${f} on ${k.toLocaleString('en-US')}${at ? '' : ` of ${log.length.toLocaleString('en-US')} closes`}`).join(', ');
      ck(`${tag} card: a year and max drawdown, 2010-2025`, says.includes(`$100K once: ${cagr}% a year, max drawdown ${fall}%, `), `${cagr} ${fall}`);
      ck(`${tag} card: the start settings' figures in brackets`, says.includes(` (${start.cagr}%, ${start.fall}%); `), `${start.cagr} ${start.fall}`);
      ck(`${tag} card: 2010-17 and 2018-25`, says.includes(`2010–17 ${early}% (${early0}%), 2018–25 ${late}% (${late0}%); `), `${early} ${early0} ${late} ${late0}`);
      ck(`${tag} card: trades`, says.includes(`; ${trades} trades (${tradesOf(startLog)}); `), `${trades} ${tradesOf(startLog)}`);
      ck(`${tag} card: the closes in each fund`, says.includes(`; ${closes}. `), closes);
      ck(`${tag} card: 2026 to the close it names`, says.includes(`2026: ${y2026({})} (${y2026(START)}), `), `${y2026({})} ${y2026(START)}`);
    } else {
      const closes = log.slice(1), shares = countsOf(closes).map(([f, k], at) => `${f} on ${Math.round(k / closes.length * 100)}%${at ? '' : ' of closes'}`).join(', ');
      ck(`${tag} card: a year, 2010-2025`, says.includes(`$100K once: ${cagr}% a year,`), cagr);
      ck(`${tag} card: max drawdown`, says.includes(`max drawdown ${fall}%;`), fall);
      ck(`${tag} card: trades`, says.includes(`, ${trades} trades.`), String(trades));
      ck(`${tag} card: the share of closes in each fund`, says.includes(`; ${shares}, `), shares);
      ck(`${tag} card: 2026 to the close it names`, says.includes(`2026: ${y2026({})}.`), y2026({}));
      // With the next slot back as #95 has it.
      const next = count + 1, back = figures(run(larger, { ...D, ['sig' + next]: D95['sig' + next], ['hold' + next]: D95['hold' + next] }, { to: Z }).log);
      ck(`${tag} card: the figures with slot ${next} back`, says.includes(`(${said(D95['hold' + next])} while ${said(D95['sig' + next])} leads) it makes ${back.cagr}% a year, max drawdown ${back.fall}%.`), `${back.cagr} ${back.fall}`);
    }
    ck(`${tag} card: its text has no "none"`, !/\bnone\b/.test(card.rules + ' ' + says), (/[^.]*\bnone\b[^.]*/.exec(card.rules + ' ' + says) || [''])[0]);
  }

  // ---- 4. What each close holds, from the prices alone ----
  // After close i the money is in the slot fund of the signal with the best return over the lookback, or in the park
  // when that return is not above the level; with no full lookback, in the park.
  const heldFromPrices = (settings) => {
    const L = settings.lookback, slots = SLOTS.map(k => ({ sig: settings['sig' + k], hold: settings['hold' + k] }));
    return (i) => {
      const rets = slots.map(s => ({ ...s, r: data[s.sig][i] / data[s.sig][i - L] - 1 }));
      if (i - L < 0 || rets.some(s => !(s.r === s.r))) return null;
      const best = rets.reduce((a, b) => (b.r > a.r ? b : a));
      return nameOf(best.r > settings.level / 100 ? best.hold : settings.park);
    };
  };
  const holdsAsPrices = (settings, label) => {
    const all = { ...D, ...settings }, want = heldFromPrices(all), log = run(N, settings).log;
    const off = log.filter((r, k) => { const i = A + k, w = want(i); return w !== null && r.held !== w; });
    ck(`${tag} ${label}: every close holds what the prices say`, off.length === 0 && log.length === NOW - A + 1, off.slice(0, 3).map(r => `${r.date} ${r.held}`).join('; '));
    return log;
  };
  const slotSettings = (pairs) => Object.fromEntries(pairs.slice(0, count).flatMap(([sig, hold], k) => [['sig' + (k + 1), sig], ['hold' + (k + 1), hold]]));
  {
    const log = holdsAsPrices({}, 'at its defaults');
    const funds = [...new Set(log.map(r => r.held))], named = [...new Set(SLOTS.map(k => nameOf(D['hold' + k])).concat(nameOf(D.park)))];
    ck(`${tag} at its defaults: it held every fund its settings name (${named.join(', ')})`, named.every(f => funds.includes(f)), funds.join());
    holdsAsPrices({ lookback: 126, ...slotSettings([['qqq', 'tqqq'], ['soxx', 'soxl'], ['gld', 'gld']]), level: 0, park: 'cash' }, 'holding the leader, 126 days');
    holdsAsPrices({ lookback: 20, ...slotSettings([['spy', 'sqqq'], ['brkb', 'spxl'], ['tqqq', 'qld']]), level: 3, park: 'gld' }, 'other funds, 20 days, level 3%, GLD when weak');
  }

  // ---- 5. #95 without the slots it lacks, and the larger entry with a copied slot ----
  const base = run(N).log, lacking = Object.fromEntries([1, 2, 3, 4].filter(k => k > count).map(k => ['sig' + k, 'none']));
  ck(`${tag} at its defaults is #95 at them with ${Object.keys(lacking).join(' and ')} at none, row for row`, sameRows(base, run(FOUR, { ...D, ...lacking }).log));
  ck(`${tag} is #${larger} at its settings with the last slot a copy of its first, row for row`, sameRows(base, run(larger, { ...D, ['sig' + (count + 1)]: D.sig1, ['hold' + (count + 1)]: D.hold1 }).log));
  ck(`${tag} is not #${larger} as it stands`, !sameRows(base, run(larger).log));

  // ---- 6. Every setting moves the run ----
  {
    const COSTS = ['cashRate', 'tradeCost'];
    const still = params.filter(p => !COSTS.includes(p.id)).filter(p => !p.options.map(optionValue).some(v => v !== D[p.id] && !sameRows(run(N, { [p.id]: v }).log, base)));
    ck(`${tag}: every setting but the costs changes the run at some other option`, still.length === 0, still.map(p => p.id).join());
  }

  // ---- 7. A "none" left by a copy saved before ----
  for (const k of SLOTS) {
    let said = ''; try { run(N, { ['sig' + k]: 'none' }); } catch (e) { said = e.message; }
    ck(`${tag}: "none" in slot ${k} stops the run, naming the slot`, said === `Slot ${k} needs a signal fund`, said);
  }
}

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
