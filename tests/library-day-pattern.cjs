/*
 * Library entry #145, "Bare test - Day pattern": market states (the user, 4 December 2026: "if we are in under median
 * price, do this, if we are above it do this, if rsi is under that, do that etc", "up to 5 market state", read as If /
 * Else if / Otherwise; then "can we just keep dynamic state and just keep otherwise and that's it", "like line check,
 * day moves, day of the month etc, can go", "keep executions and costs"; the #145 section of
 * js/strategy-library-code.js). Pure Node, on the repo's own price history. Checks:
 *   1. the card: "Bare test - Day pattern", tag bare, runnable, shown; every default is one of its options; its settings
 *      are the states', Otherwise's fund and Execution & costs; cash interest and trading cost are fit: false; a switch
 *      at one close by default;
 *   2. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades), 2026 to its close;
 *   3. every setting but the costs changes the run when moved to some other option;
 *   4. with no state added it holds Otherwise's fund on every close, with no trade;
 *   5. the states' sections, buttons and settings; × moves the states after it up a slot;
 *   6. what each close holds, worked out here from the dates and prices alone: one state; a state acting after some
 *      closes in a row; three states in order; the eye; two conditions; the log, the card, the notes beside each state
 *      and the main chart's strip; an Entry in the middle;
 *   7. a choice that is not an option stops the run, naming the setting.
 *
 *   node tests/library-day-pattern.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d), T = dates.length;
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = T - 1;
const N = 145, st = strategyOf(N), params = settingsOf(st), D = defaultsOf(st);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastCloseOn = (iso) => { const k = dates.findIndex(x => x > iso); return k < 0 ? NOW : k - 1; };
const run = (settings = {}, { from = A, to = NOW } = {}) => st.run(data, { ...D, ...settings, initial: 100000, contributions: {}, startIdx: from, endIdx: to, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held);
const optionValue = o => (o && typeof o === 'object' ? o.value : o);
const heldAfter = (log) => new Map(log.map(r => [r.date, r.held]));
const STATES = [1, 2, 3, 4];

// ---- 1. The card and the settings ----
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
const card = page.LIBRARY.find(e => e.n === N);
ck('#145: card "Bare test - Day pattern", tag bare, runnable, shown', !!card && card.name === 'Bare test - Day pattern' && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
ck('#145: every default is one of its options', params.every(p => p.options.some(o => optionValue(o) === D[p.id])), params.filter(p => !p.options.some(o => optionValue(o) === D[p.id])).map(p => p.id).join());
const outside = params.map(p => p.id).filter(id => !/^[ca][1-4]|^s[1-4]fund$/.test(id));
ck('#145: its settings are the states\', Otherwise\'s fund and Execution & costs; no day checks', JSON.stringify(outside) === JSON.stringify(['stateCloses', 'fund', 'splitDays', 'cashRate', 'tradeCost']), outside.join());
ck('#145: cash interest and trading cost, fit: false; one close by default', ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)) && D.splitDays === false, JSON.stringify({ split: D.splitDays }));

// ---- 2. The card's numbers ----
{
  const log = run({}, { to: Z }).log;
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  const cagr = ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), trades = log.filter(r => ['buy', 'sell', 'switch'].includes(r.action)).length;
  const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
  const yEnd = to2026 ? lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`) : NOW;
  const y = run({}, { from: Z, to: yEnd }).log, y26 = (y.at(-1).value / y[0].value - 1) * 100;
  const shown = `${cagr}% a year, max drawdown ${(fall * 100).toFixed(1)}%`, held = log.every(r => r.held === 'TQQQ') ? 'in TQQQ on every close' : 'not TQQQ throughout';
  ck(`#145: the card's numbers, ${shown}, ${trades} trades, ${held}, 2026 to ${dates[yEnd]} ${y26.toFixed(1)}%`,
    !!to2026 && says.includes(shown) && says.includes(`${trades.toLocaleString('en-US')} trades`) && says.includes(held) && says.includes(`2026: ${y26 >= 0 ? '+' : '−'}${Math.abs(y26).toFixed(1)}%`), says.slice(0, 300));
}

// ---- 3. Every setting moves the run ----
{
  // A state's settings act only while it is added: at its defaults its condition is QQQ under its 200-day median and it
  // holds what Otherwise holds, so it holds SOXL here to tell the two apart. The RSI level needs the RSI; the second
  // condition's settings need it added (its level a median line). How many closes in a row and one trade per day need a
  // state, so there is a switch.
  const dead = [];
  for (const p of params.filter(p => !['cashRate', 'tradeCost'].includes(p.id))) {
    const k = (/^[csa](\d)/.exec(p.id) || [])[1];
    const state = !k ? {} : Object.assign(p.id !== `c${k}On` ? { [`c${k}On`]: true } : {}, p.id !== `s${k}fund` ? { [`s${k}fund`]: 'soxl' } : {},
      p.id === `c${k}Rsi` ? { [`c${k}`]: 'rsi', [`c${k}Days`]: 14 } : {},
      p.id.startsWith('a' + k) && p.id !== `a${k}On` ? { [`a${k}On`]: true } : {}, p.id === `a${k}Level` ? { [`a${k}`]: 'median', [`a${k}Days`]: 200 } : {});
    const mode = Object.assign(state, ['stateCloses', 'splitDays'].includes(p.id) ? { c1On: true, s1fund: 'soxl' } : {});
    const against = run(mode, { to: Z }).log;
    const others = p.options.map(optionValue).filter(v => v !== D[p.id]);
    if (!others.some(v => !sameRows(run({ ...mode, [p.id]: v }, { to: Z }).log, against))) dead.push(p.id);
  }
  ck('#145: every setting changes the run when moved', dead.length === 0, dead.join());
}

// ---- 4. No state added ----
for (const fund of ['tqqq', 'soxl', 'cash']) {
  const log = run({ fund }, { to: Z }).log;
  ck(`#145, no state added: ${fund.toUpperCase()} on every close, no trade`, log.every(r => r.held === fund.toUpperCase()) && !log.some(r => ['buy', 'sell', 'switch'].includes(r.action)), JSON.stringify(log.find(r => r.held !== fund.toUpperCase())));
}

// ---- 5. The states' sections, buttons and settings ----
{
  const schema = st.params, sectionOf = (k) => schema.find(sp => sp.section === `State ${k}`);
  // Each state: a section shown only while it is added, with its strip colour, its closes and trades, the eye and ×; its
  // settings shown only while it is added; the second condition's only while that is added; the switches behind the
  // buttons never on screen and left to the user, not Fit.
  const sectionsOk = STATES.every(k => { const s = sectionOf(k); return s && JSON.stringify(s.when) === `{"c${k}On":[true]}` && s.mark === k && s.note === `state${k}`
    && s.actions.length === 2 && s.actions[0].icon === 'eye' && s.actions[0].toggle === `c${k}Hide` && s.actions[1].label === '×'; });
  const flagsOk = STATES.every(k => [`c${k}On`, `c${k}Hide`, `a${k}On`].every(id => { const p = params.find(x => x.id === id); return p && p.control === 'none' && p.fit === false && D[id] === false; }));
  const shownOk = STATES.every(k => params.filter(p => new RegExp(`^([ca]${k}|s${k})`).test(p.id) && p.control !== 'none').every(p => p.when && JSON.stringify(p.when[`c${k}On`]) === '[true]')
    && params.filter(p => new RegExp(`^a${k}`).test(p.id) && p.control !== 'none').every(p => JSON.stringify(p.when[`a${k}On`]) === '[true]'));
  const buttons = schema.filter(sp => sp.button);
  const buttonsOk = STATES.every(k => buttons.some(b => b.button === '+ state' && JSON.stringify(b.set) === `{"c${k}On":true}` && JSON.stringify(b.when[`c${k}On`]) === '[false]')
    && buttons.some(b => b.button === '+ and' && JSON.stringify(b.set) === `{"a${k}On":true}`) && buttons.some(b => b.button === '×' && b.set[`a${k}On`] === null));
  ck('#145: four states, each a section with its colour, note, eye and ×; settings shown only while added; "+ state" and "+ and"', sectionsOk && flagsOk && shownOk && buttonsOk,
    JSON.stringify({ sectionsOk, flagsOk, shownOk, buttonsOk }));
  // ×: the states after it move up a slot, setting by setting; the last slot goes back to its defaults.
  const slot = (k) => Object.keys(sectionOf(1).actions[1].set).filter(id => new RegExp(`^(c${k}|a${k}|s${k})`).test(id));
  const shiftOk = STATES.every(k => { const set = sectionOf(k).actions[1].set;
    return STATES.filter(j => j >= k).every(j => slot(j).length === 16 && slot(j).every((id, x) => (j === STATES.length ? set[id] === null : set[id] === '@' + slot(j + 1)[x])))
      && Object.keys(set).length === slot(1).length * (STATES.length - k + 1); });
  ck('#145: × moves the states after it up a slot and resets the last', shiftOk, JSON.stringify(sectionOf(2).actions[1].set).slice(0, 200));
  ck('#145: "Otherwise" heads its fund once a state is added, "Fund" before', JSON.stringify(schema.find(sp => sp.section === 'Otherwise').when) === '{"c1On":[true]}'
    && JSON.stringify(schema.find(sp => sp.section === 'Fund').when) === '{"c1On":[false]}');
  // With no state added, the states' settings change nothing.
  const moved = Object.assign({ stateCloses: 5 }, ...STATES.map(k => ({ [`s${k}fund`]: 'soxl', [`c${k}Days`]: 20, [`c${k}Level`]: 10, [`a${k}On`]: true, [`c${k}Hide`]: true })));
  ck('#145: with no state added, the states\' settings change nothing', sameRows(run(moved, { to: Z }).log, run({}, { to: Z }).log));
}

// ---- 6. What each close holds, from the dates and prices alone ----
const P = data.tqqq, Q = data.qqq;
const median = (Px, i, W) => { const w = Px.slice(i - W + 1, i + 1).sort((a, b) => a - b); return W % 2 ? w[(W - 1) / 2] : (w[W / 2 - 1] + w[W / 2]) / 2; };
const average = (Px, i, W) => Px.slice(i - W + 1, i + 1).reduce((s, x) => s + x, 0) / W;
// Wilder's RSI, as the strategy reads it.
const rsi = (Px, n) => { const out = new Array(T).fill(NaN); let g = 0, l = 0, c = 0;
  for (let i = 1; i < T; i++) { if (!(Px[i] > 0 && Px[i - 1] > 0)) continue; const ch = Px[i] - Px[i - 1], u = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
    if (c < n) { g += u; l += dn; c++; if (c === n) { g /= n; l /= n; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
    if (c >= n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return out; };
const r14 = rsi(Q, 14);
// The expected fund after each close from A against what the run holds.
const expect = (name, settings, wantAt, closesInRow = 1) => {
  const h = heldAfter(run({ stateCloses: closesInRow, ...settings }).log), wrong = [], seen = {};
  for (let i = A; i <= NOW; i++) {
    const want = wantAt(i);
    seen[want] = (seen[want] || 0) + 1;
    if (h.get(dates[i]) !== want) wrong.push(`${dates[i]} ${h.get(dates[i])} not ${want}`);
  }
  ck(`${name}: ${JSON.stringify(seen)}`, wrong.length === 0 && Object.keys(seen).length > 1, `${wrong.length} closes: ${wrong.slice(0, 4).join(', ')}`);
};
// The state acting at each close from its conditions (raw: the state whose conditions hold, 0 for none), once they have
// held `n` closes in a row; started 300 closes before A, where the history settles it.
const acting = (raw, n) => { const out = []; let streak = 0;
  for (let i = A - 300; i <= NOW; i++) { streak = i > A - 300 && raw(i) === raw(i - 1) ? streak + 1 : 1; out[i] = i === A - 300 || streak >= n ? raw(i) : out[i - 1]; } return out; };
{
  // State 1, TQQQ under its 200-day median: SOXL; Otherwise TQQQ. Then the same with a state acting after 3 closes in a row.
  const under = (i) => (P[i] < median(P, i, 200) ? 1 : 0), settings = { c1On: true, c1Fund: 'tqqq', s1fund: 'soxl' };
  expect('#145, State 1 under TQQQ\'s 200-day median holds SOXL, Otherwise TQQQ', settings, i => (under(i) ? 'SOXL' : 'TQQQ'));
  const st3 = acting(under, 3);
  expect('#145, the same, a state acting after 3 closes in a row', settings, i => (st3[i] ? 'SOXL' : 'TQQQ'), 3);
}
{
  // The first state that holds acts: State 1, QQQ's 14-day RSI under 30: TQQQ; State 2, QQQ's 20-day return over 5%:
  // SQQQ; State 3, TQQQ more than 3% over its 50-day average: QLD; Otherwise GLD.
  const settings = { fund: 'gld', c1On: true, c1: 'rsi', c1Days: 14, c1Rsi: 30, c2On: true, c2: 'return', c2Days: 20, c2Side: 'over', c2Level: 5, s2fund: 'sqqq',
    c3On: true, c3: 'mean', c3Fund: 'tqqq', c3Days: 50, c3Side: 'over', c3Level: 3, s3fund: 'qld' };
  expect('#145, three states in order (RSI, return, average line) and Otherwise', settings,
    i => (r14[i] < 30 ? 'TQQQ' : (Q[i] / Q[i - 20] - 1) * 100 > 5 ? 'SQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD'));
  // The eye: State 2 switched off, the others act as if it were not there.
  expect('#145, the same with State 2 switched off by its eye', { ...settings, c2Hide: true }, i => (r14[i] < 30 ? 'TQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD'));
  // The log names the state that acted; the card today's; the notes and the strip each state's.
  const r = run(settings), log = r.log;
  ck('#145: each row names the state that acted', log.every(row => [0, 1, 2, 3].includes(row.state)) && log.some(row => row.state === 1) && log.some(row => row.state === 0));
  ck('#145: the card names today\'s state and what it holds', /^(State [1-3]|Otherwise)$/.test(r.signals.cards[0].value) && /^holds (TQQQ|SQQQ|QLD|GLD)$/.test(r.signals.cards[0].sub)
    && /Since Entry: Otherwise [\d,]+ closes?, [\d,]+ trades?; State 1 /.test(r.signals.cards[0].tip), JSON.stringify(r.signals.cards[0]));
  const closes = (s) => log.filter(row => row.state === s).length;
  const notesOk = [0, 1, 2, 3].every(s => new RegExp(`^${closes(s).toLocaleString('en-US')} closes?, [\\d,]+ trades?$`).test(r.notes['state' + s]));
  ck(`#145: the notes count each state's closes from Entry (${[0, 1, 2, 3].map(s => r.notes['state' + s]).join(' | ')})`, notesOk && Object.keys(r.notes).length === 4);
  ck('#145: the strip reads the state column and names each state', r.strip.key === 'state' && r.strip.names[0] === 'Otherwise' && /^State 1: QQQ RSI\(14\) under 30$/.test(r.strip.names[1])
    && /^State 3: TQQQ vs its 50-day average over \+3\.0%$/.test(r.strip.names[3]), JSON.stringify(r.strip));
  ck('#145: a state switched off says so beside its name', run({ ...settings, c2Hide: true }).notes.state2 === 'switched off');
  // An Entry in the middle holds what the run from 2010 holds, with a state acting after 3 closes in a row too.
  for (const n of [1, 3]) {
    const all = heldAfter(run({ ...settings, stateCloses: n }).log), part = run({ ...settings, stateCloses: n }, { from: at('2018-03-15') }).log, off = part.filter(row => all.get(row.date) !== row.held);
    ck(`#145, states acting after ${n} close(s) in a row: an Entry on 15 March 2018 holds what the run from 2010 holds`, off.length === 0, off.slice(0, 3).map(row => row.date).join(', '));
  }
}
// "+ and": State 1 holds while QQQ is under its 200-day median and its 14-day RSI is under 40: SQQQ; Otherwise GLD.
expect('#145, a state with two conditions (QQQ under its 200-day median and its RSI under 40)', { fund: 'gld', c1On: true, a1On: true, a1Rsi: 40, s1fund: 'sqqq' },
  i => (Q[i] < median(Q, i, 200) && r14[i] < 40 ? 'SQQQ' : 'GLD'));

// ---- 7. A choice that is not an option ----
for (const [id, v, want, on = {}] of [['c1', 'foo', /^State 1 · Reading: no such choice, foo$/, { c1On: true }], ['c3Side', 'sideways', /^State 3 · Under or over: no such choice, sideways$/, { c3On: true }],
  ['a2Side', 'sideways', /^State 2 · and · Under or over: no such choice, sideways$/, { c2On: true, a2On: true }], ['s4fund', 'xyz', /^State 4 · Fund held: no prices for XYZ \(data\.xyz\)$/, { c4On: true }],
  ['stateCloses', 0, /^Closes in a row: no such choice, 0$/]]) {
  let message = ''; try { run({ ...on, [id]: v }); } catch (e) { message = e.message; }
  ck(`#145: ${id} ${JSON.stringify(v)} stops the run, naming the setting`, want.test(message), message);
}

console.log(failures ? `${failures} failure(s)` : 'library-day-pattern: all checks pass');
process.exitCode = failures ? 1 : 0;
