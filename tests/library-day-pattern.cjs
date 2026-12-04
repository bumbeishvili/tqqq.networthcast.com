/*
 * Library entry #145, "Bare test - Day pattern": a builder of market states (the user, 4 December 2026: "if we are in
 * under median price, do this, if we are above it do this, if rsi is under that, do that etc", "up to 5 market state",
 * read as If / Else if / Otherwise; "just keep dynamic state and just keep otherwise", "keep executions and costs";
 * "make it possible to add as many ands as possible ... I want very flexible strategy builder", "dont remvoe days
 * months etc, but they should be part of states now", "I want to have or options too not only and"; the #145 section of js/strategy-library-code.js). Pure Node, on
 * the repo's own price history. Checks:
 *   1. the card: "Bare test - Day pattern", tag bare, runnable, shown; every default is one of its options; its settings
 *      are the states', Otherwise's fund and Execution & costs; cash interest and trading cost are fit: false; a switch
 *      at one close by default;
 *   2. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades), 2026 to its close;
 *   3. every setting but the costs changes the run when moved to some other option;
 *   4. with no state added it holds Otherwise's fund on every close, with no trade;
 *   5. the states' sections, buttons and settings: the eye, × moving the states after it up, "+ and", "+ or" and each
 *      condition's ×, "+ state";
 *   6. what each close holds, worked out here from the dates and prices alone: one state; three states in order; the
 *      eye; two conditions; "or" groups; the calendar and day-move conditions; three down days in a row is #126 at its textbook
 *      settings, row for row; the log, the card, the notes beside each state and the main chart's strip; an Entry in
 *      the middle;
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
const run = (settings = {}, { from = A, to = NOW, n = N } = {}) => strategyOf(n).run(data, { ...defaultsOf(strategyOf(n)), ...settings, initial: 100000, contributions: {}, startIdx: from, endIdx: to, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held);
const optionValue = o => (o && typeof o === 'object' ? o.value : o);
const heldAfter = (log) => new Map(log.map(r => [r.date, r.held]));
const STATES = [1, 2, 3, 4], CONDITIONS = [1, 2, 3, 4, 5, 6, 7, 8];

// ---- 1. The card and the settings ----
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
const card = page.LIBRARY.find(e => e.n === N);
ck('#145: card "Bare test - Day pattern", tag bare, runnable, shown', !!card && card.name === 'Bare test - Day pattern' && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
ck('#145: every default is one of its options', params.every(p => p.options.some(o => optionValue(o) === D[p.id])), params.filter(p => !p.options.some(o => optionValue(o) === D[p.id])).map(p => p.id).join());
const outside = params.map(p => p.id).filter(id => !/^s[1-4]/.test(id));
ck('#145: its settings are the states\', Otherwise\'s fund and Execution & costs', JSON.stringify(outside) === JSON.stringify(['fund', 'splitDays', 'cashRate', 'tradeCost']), outside.join());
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
  // A state's settings act only while it is added: at their defaults its first condition is QQQ under its 200-day
  // median, each added one QQQ down today, and it holds what Otherwise holds, so it holds SOXL here to tell the two
  // apart. A condition's setting acts only with a kind that reads it, and an added condition only while added. One
  // trade per day needs a switch between two funds.
  const KIND_OF = { Days: 'rsi', Day: 'move', Rsi: 'rsi', Weekday: 'weekday', Month: 'month' };
  const dead = [];
  for (const p of params.filter(p => !['cashRate', 'tradeCost'].includes(p.id))) {
    const [, k, j, field] = /^s(\d)(?:c(\d)(\w*))?/.exec(p.id) || [];
    const c = j && `s${k}c${j}`;
    const mode = Object.assign({}, k ? { [`s${k}On`]: true, [`s${k}fund`]: 'soxl' } : {}, c && j > 1 ? { [c + 'On']: true } : {},
      c && KIND_OF[field] && !(field === 'Days' && j === '1') ? { [c]: KIND_OF[field] } : {}, p.id === 'splitDays' ? { s1On: true, s1fund: 'soxl' } : {});
    delete mode[p.id];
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
  const schema = st.params, sectionOf = (k) => schema.find(sp => sp.section === `State ${k}`), buttons = schema.filter(sp => sp.button);
  // Each state: a section shown only while it is added, with its strip colour, its closes and trades, the eye and ×;
  // its settings shown only while it is added, an added condition's only while that is added; the switches behind the
  // buttons never on screen and left to the user, not Fit.
  const flags = (k) => [`s${k}On`, `s${k}Hide`].concat(CONDITIONS.slice(1).map(j => `s${k}c${j}On`));
  const sectionsOk = STATES.every(k => { const s = sectionOf(k); return s && JSON.stringify(s.when) === `{"s${k}On":[true]}` && s.mark === k && s.note === `state${k}`
    && s.actions.length === 2 && s.actions[0].icon === 'eye' && s.actions[0].toggle === `s${k}Hide` && s.actions[1].label === '×'; });
  const flagsOk = STATES.every(k => flags(k).every(id => { const p = params.find(x => x.id === id); return p && p.control === 'none' && p.fit === false && D[id] === false; }));
  const shownOk = STATES.every(k => params.filter(p => p.id.startsWith('s' + k) && p.control !== 'none').every(p => p.when && JSON.stringify(p.when[`s${k}On`]) === '[true]'
    && (!/^s\dc[2-8]/.test(p.id) || JSON.stringify(p.when[p.id.slice(0, 4) + 'On']) === '[true]')));
  // ×: the states from this one on move up a slot, every one of their settings; "+ state" adds the next.
  const stateShiftOk = STATES.every(k => { const shift = sectionOf(k).actions[1].shift, mine = params.filter(p => p.id.startsWith('s1')).map(p => p.id.slice(2)).sort();
    return JSON.stringify(shift.slots) === JSON.stringify(STATES.filter(j => j >= k).map(j => 's' + j)) && JSON.stringify([...shift.fields].sort()) === JSON.stringify(mine); });
  const addStateOk = STATES.every(k => buttons.some(b => b.button === '+ state' && JSON.stringify(b.set) === `{"s${k}On":true}` && JSON.stringify(b.when[`s${k}On`]) === '[false]'));
  // "+ and" and "+ or" add the next condition after the last, with that joiner; a condition's × moves the ones after it
  // up, all its settings.
  const andOk = STATES.every(k => CONDITIONS.slice(1).every(j => ['and', 'or'].every(join => buttons.some(b => b.button === '+ ' + join && JSON.stringify(b.set) === `{"s${k}c${j}On":true,"s${k}c${j}Join":"${join}"}`
    && JSON.stringify(b.when[`s${k}c${j}On`]) === '[false]' && (j === 2 || JSON.stringify(b.when[`s${k}c${j - 1}On`]) === '[true]')))));
  const joinOk = STATES.every(k => CONDITIONS.slice(1).every(j => { const p = params.find(x => x.id === `s${k}c${j}Join`); return p && D[p.id] === 'and' && p.newLine === true; }))
    && STATES.every(k => !params.find(x => x.id === `s${k}c1Join`));
  const fieldsOf = (c) => params.filter(p => p.id.startsWith(c)).map(p => p.id.slice(c.length)).sort();
  const removeOk = STATES.every(k => CONDITIONS.slice(1).every(j => buttons.some(b => b.button === '×' && JSON.stringify(b.shift.slots) === JSON.stringify(CONDITIONS.filter(i => i >= j).map(i => `s${k}c${i}`))
    && JSON.stringify([...b.shift.fields].sort()) === JSON.stringify(fieldsOf(`s${k}c${j}`)))));
  ck('#145: four states of eight conditions: sections, eye, ×, "+ state", "+ and", "+ or", the joiners and each condition\'s ×; settings shown only while added',
    sectionsOk && flagsOk && shownOk && stateShiftOk && addStateOk && andOk && joinOk && removeOk, JSON.stringify({ sectionsOk, flagsOk, shownOk, stateShiftOk, addStateOk, andOk, joinOk, removeOk }));
  ck('#145: "Otherwise" heads its fund once a state is added, "Fund" before', JSON.stringify(schema.find(sp => sp.section === 'Otherwise').when) === '{"s1On":[true]}'
    && JSON.stringify(schema.find(sp => sp.section === 'Fund').when) === '{"s1On":[false]}');
  // With no state added, the states' settings change nothing.
  const moved = Object.assign({}, ...STATES.map(k => ({ [`s${k}fund`]: 'soxl', [`s${k}c1Days`]: 20, [`s${k}c1Level`]: 10, [`s${k}c2On`]: true, [`s${k}Hide`]: true })));
  ck('#145: with no state added, the states\' settings change nothing', sameRows(run(moved, { to: Z }).log, run({}, { to: Z }).log));
}

// ---- 6. What each close holds, from the dates and prices alone ----
const P = data.tqqq, Q = data.qqq;
const move = (Px, i) => (Px[i] / Px[i - 1] - 1) * 100;
const median = (Px, i, W) => { const w = Px.slice(i - W + 1, i + 1).sort((a, b) => a - b); return W % 2 ? w[(W - 1) / 2] : (w[W / 2 - 1] + w[W / 2]) / 2; };
const average = (Px, i, W) => Px.slice(i - W + 1, i + 1).reduce((s, x) => s + x, 0) / W;
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
// A row's place in its month from the start (1 = first) and from the end (-1 = last); past the data's last row the
// month's remaining weekdays count as its sessions, as the strategy reads them.
const weekdaysLeft = (iso) => { const d = new Date(iso + 'T12:00:00Z'), m = d.getUTCMonth(); let k = 0; for (;;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCMonth() !== m) return k; if (d.getUTCDay() % 6) k++; } };
const fromStart = (i) => { let k = 1; while (i - k >= 0 && dates[i - k].slice(0, 7) === dates[i].slice(0, 7)) k++; return k; };
const fromEnd = (i) => { let k = 0; while (i + k + 1 < T && dates[i + k + 1].slice(0, 7) === dates[i].slice(0, 7)) k++; return -(k + 1) - (i + k + 1 >= T ? weekdaysLeft(dates[T - 1]) : 0); };
// Wilder's RSI, as the strategy reads it.
const rsi = (Px, n) => { const out = new Array(T).fill(NaN); let g = 0, l = 0, c = 0;
  for (let i = 1; i < T; i++) { if (!(Px[i] > 0 && Px[i - 1] > 0)) continue; const ch = Px[i] - Px[i - 1], u = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
    if (c < n) { g += u; l += dn; c++; if (c === n) { g /= n; l /= n; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
    if (c >= n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return out; };
const r14 = rsi(Q, 14);
// The expected fund after each close from A against what the run holds.
const expect = (name, settings, wantAt) => {
  const h = heldAfter(run(settings).log), wrong = [], seen = {};
  for (let i = A; i <= NOW; i++) {
    const want = wantAt(i);
    seen[want] = (seen[want] || 0) + 1;
    if (h.get(dates[i]) !== want) wrong.push(`${dates[i]} ${h.get(dates[i])} not ${want}`);
  }
  ck(`${name}: ${JSON.stringify(seen)}`, wrong.length === 0 && Object.keys(seen).length > 1, `${wrong.length} closes: ${wrong.slice(0, 4).join(', ')}`);
};
expect('#145, State 1 under TQQQ\'s 200-day median holds SOXL, Otherwise TQQQ', { s1On: true, s1c1Fund: 'tqqq', s1fund: 'soxl' }, i => (P[i] < median(P, i, 200) ? 'SOXL' : 'TQQQ'));
{
  // The first state that holds acts: State 1, QQQ's 14-day RSI under 30: TQQQ; State 2, QQQ's 20-day return over 5%:
  // SQQQ; State 3, TQQQ more than 3% over its 50-day average: QLD; Otherwise GLD.
  const settings = { fund: 'gld', s1On: true, s1c1: 'rsi', s1c1Days: 14, s1c1Rsi: 30, s2On: true, s2c1: 'return', s2c1Days: 20, s2c1Side: 'over', s2c1Level: 5, s2fund: 'sqqq',
    s3On: true, s3c1: 'mean', s3c1Fund: 'tqqq', s3c1Days: 50, s3c1Side: 'over', s3c1Level: 3, s3fund: 'qld' };
  expect('#145, three states in order (RSI, return, average line) and Otherwise', settings,
    i => (r14[i] < 30 ? 'TQQQ' : (Q[i] / Q[i - 20] - 1) * 100 > 5 ? 'SQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD'));
  // The eye: State 2 switched off, the others act as if it were not there.
  expect('#145, the same with State 2 switched off by its eye', { ...settings, s2Hide: true }, i => (r14[i] < 30 ? 'TQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD'));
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
  ck('#145: a state switched off says so beside its name', run({ ...settings, s2Hide: true }).notes.state2 === 'switched off');
  // An Entry in the middle holds what the run from 2010 holds.
  const all = heldAfter(log), part = run(settings, { from: at('2018-03-15') }).log, off = part.filter(row => all.get(row.date) !== row.held);
  ck('#145, with states: an Entry on 15 March 2018 holds what the run from 2010 holds', off.length === 0, off.slice(0, 3).map(row => row.date).join(', '));
}
// "+ and": State 1 holds while QQQ is under its 200-day median and its 14-day RSI is under 40: SQQQ; Otherwise GLD.
expect('#145, a state with two conditions (QQQ under its 200-day median and its RSI under 40)', { fund: 'gld', s1On: true, s1c2On: true, s1c2: 'rsi', s1c2Rsi: 40, s1fund: 'sqqq' },
  i => (Q[i] < median(Q, i, 200) && r14[i] < 40 ? 'SQQQ' : 'GLD'));
// "or": State 1 holds while QQQ is under its 200-day median and its 14-day RSI is under 40, or on Fridays: SQQQ;
// Otherwise GLD. "and" binds first.
expect('#145, a state with an "or" group ((QQQ under its 200-day median and its RSI under 40) or a Friday)',
  { fund: 'gld', s1On: true, s1c2On: true, s1c2: 'rsi', s1c2Rsi: 40, s1c3On: true, s1c3Join: 'or', s1c3: 'weekday', s1c3Weekday: '5', s1fund: 'sqqq' },
  i => ((Q[i] < median(Q, i, 200) && r14[i] < 40) || weekday(dates[i]) === 5 ? 'SQQQ' : 'GLD'));
{
  const r = run({ s1On: true, s1c2On: true, s1c2: 'rsi', s1c3On: true, s1c3Join: 'or', s1c3: 'weekday', s1c3Weekday: '5' });
  ck('#145: the strip names a state\'s conditions with their joiners', r.strip.names[1] === 'State 1: QQQ vs its 200-day median under +0.0% and QQQ RSI(14) under 30 or on Friday', r.strip.names[1]);
}
// The calendar and a day's move: State 1 on Mondays in the month's first 3 trading days, after TQQQ rose more than 1%
// two days before: SOXL; State 2 in the month's last 2 trading days, on Thursdays or Fridays: QLD; Otherwise TQQQ.
expect('#145, conditions on the weekday, the place in the month and a day\'s move',
  { s1On: true, s1c1: 'weekday', s1c1Weekday: '1', s1c2On: true, s1c2: 'month', s1c2Month: 3, s1c3On: true, s1c3: 'move', s1c3Fund: 'tqqq', s1c3Day: 2, s1c3Side: 'over', s1c3Level: 1, s1fund: 'soxl',
    s2On: true, s2c1: 'month', s2c1Month: -2, s2c2On: true, s2c2: 'weekday', s2c2Weekday: '45', s2fund: 'qld' },
  i => (weekday(dates[i]) === 1 && fromStart(i) <= 3 && move(P, i - 2) > 1 ? 'SOXL' : fromEnd(i) >= -2 && [4, 5].includes(weekday(dates[i])) ? 'QLD' : 'TQQQ'));
{
  // Three down days in a row, as one state over cash: the textbook Down days in a row (#126), row for row.
  const down = (j, day) => ({ [`s1c${j}`]: 'move', [`s1c${j}Fund`]: 'tqqq', [`s1c${j}Day`]: day, [`s1c${j}Side`]: 'under', [`s1c${j}Level`]: 0 });
  const days = run({ fund: 'cash', s1On: true, ...down(1, 0), s1c2On: true, ...down(2, 1), s1c3On: true, ...down(3, 2) }, { to: Z }).log;
  const textbook = run({ fund: 'tqqq', signal: 'tqqq', days: 3, park: 'cash', splitDays: false }, { to: Z, n: 126 }).log;
  ck('#145, three down days in a row as one state: #126 at its textbook settings, row for row', sameRows(days, textbook), `${days.at(-1).value} against ${textbook.at(-1).value}`);
}

// ---- 7. A choice that is not an option ----
for (const [id, v, want, on = {}] of [['s1c1', 'foo', /^State 1 · condition 1 · Condition: no such choice, foo$/, { s1On: true }],
  ['s3c1Side', 'sideways', /^State 3 · condition 1 · Under or over: no such choice, sideways$/, { s3On: true }],
  ['s2c2Day', 11, /^State 2 · condition 2 · Which day: no such choice, 11$/, { s2On: true, s2c2On: true }],
  ['s2c3Join', 'xor', /^State 2 · condition 3 · And or or: no such choice, xor$/, { s2On: true, s2c3On: true }],
  ['s1c3Weekday', '67', /^State 1 · condition 3 · Weekday: no such choice, 67$/, { s1On: true, s1c3On: true, s1c3: 'weekday' }],
  ['s4c1Month', 40, /^State 4 · condition 1 · Day of the month: no such choice, 40$/, { s4On: true, s4c1: 'month' }],
  ['s2c1Fund', 'xyz', /^State 2 · condition 1 · Fund read: no prices for XYZ \(data\.xyz\)$/, { s2On: true }],
  ['s4fund', 'xyz', /^State 4 · Fund held: no prices for XYZ \(data\.xyz\)$/, { s4On: true }]]) {
  let message = ''; try { run({ ...on, [id]: v }); } catch (e) { message = e.message; }
  ck(`#145: ${id} ${JSON.stringify(v)} stops the run, naming the setting`, want.test(message), message);
}

console.log(failures ? `${failures} failure(s)` : 'library-day-pattern: all checks pass');
process.exitCode = failures ? 1 : 0;
