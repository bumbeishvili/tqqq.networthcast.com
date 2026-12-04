/*
 * Library entry #145, "Bare test - Day pattern" (the user, 4 December 2026: "Look for the past #X period of #fund, if #X
 * days #median/average is #more/less than #x percent and past day return was #big/small #positive/negative ... (should
 * have past 5 days) and current date is #first part of month/last part of month etc today is #day ... include off
 * switches so they can be taken off at will"; the #145 section of js/strategy-library-code.js). Pure Node, on the repo's
 * own price history. Checks:
 *   1. the card: "Bare test - Day pattern", tag bare, runnable, shown; every default is one of its options; each check
 *      has an "off" choice; the line's level, days and kind show only while the line check is on; cash interest and
 *      trading cost are fit: false; a switch at one close by default;
 *   2. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades), 2026 to its close;
 *   3. every setting but the costs changes the run when moved to some other option;
 *   4. the fund is held on exactly the sessions the checks pick, worked out here from the dates and prices alone, each
 *      check alone and together;
 *   5. every check off is buy and hold; three down days in a row with the rest off is #126 at its textbook settings, row
 *      for row;
 *   6. an Entry in the middle of the run holds what the run from 2010 holds;
 *   7. a choice that is not an option stops the run, naming the setting;
 *   8. market states: their sections, buttons and settings; with none added nothing changes; each state, its order, the
 *      closes in a row before one acts, its eye, its second condition and its own checks against the prices alone; the
 *      log, the card, the notes beside each state and the main chart's strip; an Entry in the middle.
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
const optionLabel = o => (o && typeof o === 'object' ? o.label : String(o));
// Every check off: the line, the six day moves, the day of the month, the weekday.
const SLOTS = ['move0', 'move1', 'move2', 'move3', 'move4', 'move5'];
const ALL_OFF = { lineRule: 'off', ...Object.fromEntries(SLOTS.map(id => [id, 'off'])), monthDays: 0, weekday: 'off' };

// ---- 1. The card and the settings ----
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
const card = page.LIBRARY.find(e => e.n === N);
ck('#145: card "Bare test - Day pattern", tag bare, runnable, shown', !!card && card.name === 'Bare test - Day pattern' && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
ck('#145: every default is one of its options', params.every(p => p.options.some(o => optionValue(o) === D[p.id])), params.filter(p => !p.options.some(o => optionValue(o) === D[p.id])).map(p => p.id).join());
const STATES = [1, 2, 3, 4];
const CHECK_IDS = ['lineRule', ...SLOTS, 'monthDays', 'weekday'].concat(...STATES.map(k => [...SLOTS, 'monthDays', 'weekday'].map(id => 's' + k + id)));
ck('#145: each check has an "off" choice', CHECK_IDS.every(id => params.find(p => p.id === id).options.some(o => optionLabel(o) === 'off')), CHECK_IDS.filter(id => !params.find(p => p.id === id).options.some(o => optionLabel(o) === 'off')).join());
ck('#145: the line\'s level, days and kind show only while the line check is on', ['lineLevel', 'lineDays', 'stat'].every(id => JSON.stringify(params.find(p => p.id === id).when) === '{"lineRule":["over","under"]}'));
ck('#145: cash interest and trading cost, fit: false; one close by default', ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)) && D.splitDays === false, JSON.stringify({ split: D.splitDays }));

// ---- 2. The card's numbers ----
{
  const log = run({}, { to: Z }).log;
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  const cagr = ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), trades = log.filter(r => ['buy', 'sell', 'switch'].includes(r.action)).length;
  const inFund = log.filter(r => r.held !== 'CASH').length;
  const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
  const yEnd = to2026 ? lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`) : NOW;
  const y = run({}, { from: Z, to: yEnd }).log, y26 = (y.at(-1).value / y[0].value - 1) * 100;
  const shown = `${cagr}% a year, max drawdown ${(fall * 100).toFixed(1)}%`, held = `in TQQQ on ${Math.round(inFund / log.length * 100)}% of closes`;
  ck(`#145: the card's numbers, ${shown}, ${trades} trades, ${held}, 2026 to ${dates[yEnd]} ${y26.toFixed(1)}%`,
    !!to2026 && says.includes(shown) && says.includes(`${trades.toLocaleString('en-US')} trades`) && says.includes(held) && says.includes(`2026: ${y26 >= 0 ? '+' : '−'}${Math.abs(y26).toFixed(1)}%`), says.slice(0, 300));
}

// ---- 3. Every setting moves the run ----
{
  const dead = [];
  for (const p of params.filter(p => !['cashRate', 'tradeCost'].includes(p.id))) {
    // The size of a big move counts only with a slot on big or small; one trade per day only for a switch between two funds.
    // A state's settings act only while it is added: at its defaults its condition is QQQ under its 200-day median, and
    // it holds what Otherwise holds, so it holds SOXL here to tell the two apart. The RSI level needs the RSI; the second
    // condition's settings need it added (its level a median line); a state's own checks need it on its own checks, and
    // that switch needs them to differ from the shared ones. How many closes in a row needs a state.
    const k = (/^[csa](\d)/.exec(p.id) || [])[1], ownCheck = k && [...SLOTS, 'monthDays', 'weekday'].map(id => 's' + k + id).includes(p.id);
    const state = !k ? {} : Object.assign(p.id !== `c${k}On` ? { [`c${k}On`]: true } : {}, p.id !== `s${k}fund` ? { [`s${k}fund`]: 'soxl' } : {},
      p.id === `c${k}Rsi` ? { [`c${k}`]: 'rsi', [`c${k}Days`]: 14 } : {},
      p.id.startsWith('a' + k) && p.id !== `a${k}On` ? { [`a${k}On`]: true } : {}, p.id === `a${k}Level` ? { [`a${k}`]: 'median', [`a${k}Days`]: 200 } : {},
      ownCheck ? { [`s${k}own`]: 'own' } : {}, p.id === `s${k}own` ? { [`s${k}move0`]: 'up' } : {});
    const mode = Object.assign(state, p.id === 'bigMove' ? { move0: 'bigDown' } : p.id === 'splitDays' ? { park: 'qqq' } : p.id === 'stateCloses' ? { c1On: true, s1fund: 'soxl' } : {});
    const against = run(mode, { to: Z }).log;
    const others = p.options.map(optionValue).filter(v => v !== D[p.id]);
    if (!others.some(v => !sameRows(run({ ...mode, [p.id]: v }, { to: Z }).log, against))) dead.push(p.id);
  }
  ck('#145: every setting changes the run when moved', dead.length === 0, dead.join());
}

// ---- 4. The sessions, from the dates and prices alone ----
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const move = (P, i) => (P[i] / P[i - 1] - 1) * 100;
const median = (P, i, W) => { const w = P.slice(i - W + 1, i + 1).sort((a, b) => a - b); return W % 2 ? w[(W - 1) / 2] : (w[W / 2 - 1] + w[W / 2]) / 2; };
const average = (P, i, W) => P.slice(i - W + 1, i + 1).reduce((s, x) => s + x, 0) / W;
// A row's place in its month from the start (1 = first) and from the end (-1 = last); past the data's last row the
// month's remaining weekdays count as its sessions, as the strategy reads them.
const weekdaysLeft = (iso) => { const d = new Date(iso + 'T12:00:00Z'), m = d.getUTCMonth(); let k = 0; for (;;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCMonth() !== m) return k; if (d.getUTCDay() % 6) k++; } };
const fromStart = (i) => { let k = 1; while (i - k >= 0 && dates[i - k].slice(0, 7) === dates[i].slice(0, 7)) k++; return k; };
const fromEnd = (i) => { let k = 0; while (i + k + 1 < T && dates[i + k + 1].slice(0, 7) === dates[i].slice(0, 7)) k++; return -(k + 1) - (i + k + 1 >= T ? weekdaysLeft(dates[T - 1]) : 0); };
const heldAfter = (log) => new Map(log.map(r => [r.date, r.held]));
// The fund is held after close i exactly when one of the last `hold` closes passed.
const checkSessions = (name, settings, fundIn, passes, hold = 1) => {
  const h = heldAfter(run(settings).log), wrong = [];
  let count = 0;
  for (let i = A; i <= NOW; i++) {
    const want = Array.from({ length: hold }, (_, k) => i - k >= 1 && passes(i - k)).some(Boolean), got = h.get(dates[i]);
    if (want) count++;
    if ((got === fundIn) !== want) wrong.push(`${dates[i]} ${got}`);
  }
  ck(`${name} (${count} closes in ${fundIn})`, wrong.length === 0 && count > 0, `${wrong.length} closes: ${wrong.slice(0, 4).join(', ')}`);
};
const P = data.tqqq, Q = data.qqq;
checkSessions('#145 at the defaults: TQQQ for the session after each TQQQ close more than 5% under its 20-day median and down', {}, 'TQQQ',
  i => (P[i] / median(P, i, 20) - 1) * 100 < -5 && move(P, i) < 0);
checkSessions('#145, the line alone: TQQQ for 3 sessions after each QQQ close more than 2% over its 50-day average', { ...ALL_OFF, signal: 'qqq', hold: 3, lineRule: 'over', lineLevel: 2, lineDays: 50, stat: 'mean' }, 'TQQQ',
  i => (Q[i] / average(Q, i, 50) - 1) * 100 > 2, 3);
checkSessions('#145, the moves alone: today big up, the day before small down, 2 days before up, big at 2%', { ...ALL_OFF, move0: 'bigUp', move1: 'smallDown', move2: 'up', bigMove: 2 }, 'TQQQ',
  i => move(P, i) >= 2 && move(P, i - 1) < 0 && move(P, i - 1) > -2 && move(P, i - 2) > 0);
checkSessions('#145, the moves alone: 5 days before big down, 4 days before small up, the rest off, big at 1%', { ...ALL_OFF, move5: 'bigDown', move4: 'smallUp', bigMove: 1 }, 'TQQQ',
  i => i >= 6 && move(P, i - 5) <= -1 && move(P, i - 4) > 0 && move(P, i - 4) < 1);
checkSessions('#145, the month alone: TQQQ after each of the month\'s first 3 trading days', { ...ALL_OFF, monthDays: 3 }, 'TQQQ', i => fromStart(i) <= 3);
checkSessions('#145, the month alone: TQQQ after each of the month\'s last 2 trading days', { ...ALL_OFF, monthDays: -2 }, 'TQQQ', i => fromEnd(i) >= -2);
checkSessions('#145, the weekday alone: TQQQ for 2 sessions after each Thursday and Friday close', { ...ALL_OFF, weekday: '45', hold: 2 }, 'TQQQ', i => [4, 5].includes(weekday(dates[i])), 2);
checkSessions('#145, all four: QQQ under its 10-day median, today down, the day before up, the month\'s last 10 trading days, on a Monday', { lineRule: 'under', lineLevel: 0, lineDays: 10, stat: 'median', signal: 'qqq', move0: 'down', move1: 'up', monthDays: -10, weekday: '1' }, 'TQQQ',
  i => Q[i] < median(Q, i, 10) && move(Q, i) < 0 && move(Q, i - 1) > 0 && fromEnd(i) >= -10 && weekday(dates[i]) === 1);

// ---- 5. Every check off; the textbook Down days in a row ----
{
  const log = run(ALL_OFF, { to: Z }).log;
  ck('#145, every check off: TQQQ on every close, no trade', log.every(r => r.held === 'TQQQ') && !log.some(r => ['buy', 'sell', 'switch'].includes(r.action)), log.find(r => r.held !== 'TQQQ'));
  const days = run({ ...ALL_OFF, move0: 'down', move1: 'down', move2: 'down' }, { to: Z }).log, textbook = run({ fund: 'tqqq', signal: 'tqqq', days: 3, park: 'cash', splitDays: false }, { to: Z, n: 126 }).log;
  ck('#145, three down days in a row: #126 at its textbook settings, row for row', sameRows(days, textbook), `${days.at(-1).value} against ${textbook.at(-1).value}`);
}

// ---- 6. An Entry in the middle ----
{
  const mid = at('2018-03-15'), all = heldAfter(run({ hold: 3, park: 'gld', splitDays: true }).log), part = run({ hold: 3, park: 'gld', splitDays: true }, { from: mid }).log;
  // A two-day switch rests a day in cash, so the first close after the Entry may differ; from the second on they agree.
  const wrong = part.slice(2).filter(r => all.get(r.date) !== r.held);
  ck('#145: an Entry on 15 March 2018 holds what the run from 2010 holds', wrong.length === 0, wrong.slice(0, 3).map(r => `${r.date} ${r.held} against ${all.get(r.date)}`).join(', '));
}

// ---- 7. A choice that is not an option ----
for (const [id, v, want, on = {}] of [['lineRule', 'sideways', /^Line check: no such choice, sideways$/], ['move3', 'flat', /^Move 3 days before: no such choice, flat$/],
  ['monthDays', 40, /^Day of the month: no such choice, 40$/], ['weekday', '67', /^Weekday: no such choice, 67$/],
  ['c1', 'foo', /^State 1 · Reading: no such choice, foo$/, { c1On: true }], ['c3Side', 'sideways', /^State 3 · Under or over: no such choice, sideways$/, { c3On: true }],
  ['a2Side', 'sideways', /^State 2 · and · Under or over: no such choice, sideways$/, { c2On: true, a2On: true }],
  ['s2move3', 'flat', /^State 2 · Move 3 days before: no such choice, flat$/, { c2On: true, s2own: 'own' }], ['s4weekday', '67', /^State 4 · Weekday: no such choice, 67$/, { c4On: true, s4own: 'own' }],
  ['s1hold', 11, /^State 1 · For: no such choice, 11$/, { c1On: true }], ['s3own', 'mine', /^State 3 · Its signal: no such choice, mine$/, { c3On: true }],
  ['stateCloses', 0, /^Closes in a row: no such choice, 0$/]]) {
  let message = ''; try { run({ ...on, [id]: v }); } catch (e) { message = e.message; }
  ck(`#145: ${id} ${JSON.stringify(v)} stops the run, naming the setting`, want.test(message), message);
}

// ---- 8. Market states (the user, 4 December 2026: "if we are in under median price, do this, if we are above it do this,
// if rsi is under that, do that etc", "up to 5 market state"; then the If / Else if / Otherwise layout: "Yes, build it") ----
{
  const schema = st.params;
  // Each state: a section shown only while it is added, with its strip colour, its closes and trades, the eye and ×;
  // its settings shown only while it is added; the second condition's only while that is added; its own checks only
  // while it reads them; the switches behind the buttons never on screen and left to the user, not Fit.
  const sectionOf = (k) => schema.find(sp => sp.section === `State ${k}`);
  const sectionsOk = STATES.every(k => { const s = sectionOf(k); return s && JSON.stringify(s.when) === `{"c${k}On":[true]}` && s.mark === k && s.note === `state${k}`
    && s.actions.length === 2 && s.actions[0].icon === 'eye' && s.actions[0].toggle === `c${k}Hide` && s.actions[1].label === '×'; });
  const flagsOk = STATES.every(k => [`c${k}On`, `c${k}Hide`, `a${k}On`].every(id => { const p = params.find(x => x.id === id); return p && p.control === 'none' && p.fit === false && D[id] === false; }));
  const shownOk = STATES.every(k => params.filter(p => new RegExp(`^([ca]${k}|s${k})`).test(p.id) && p.control !== 'none').every(p => p.when && JSON.stringify(p.when[`c${k}On`]) === '[true]')
    && params.filter(p => new RegExp(`^a${k}`).test(p.id) && p.control !== 'none').every(p => JSON.stringify(p.when[`a${k}On`]) === '[true]')
    && [...SLOTS, 'monthDays', 'weekday'].every(id => JSON.stringify(params.find(p => p.id === `s${k}${id}`).when[`s${k}own`]) === '["own"]'));
  const buttons = schema.filter(sp => sp.button);
  const buttonsOk = STATES.every(k => buttons.some(b => b.button === '+ state' && JSON.stringify(b.set) === `{"c${k}On":true}` && JSON.stringify(b.when[`c${k}On`]) === '[false]')
    && buttons.some(b => b.button === '+ and' && JSON.stringify(b.set) === `{"a${k}On":true}`) && buttons.some(b => b.button === '×' && b.set[`a${k}On`] === null));
  ck('#145: four states, each a section with its colour, note, eye and ×; settings shown only while added; "+ state" and "+ and"', sectionsOk && flagsOk && shownOk && buttonsOk,
    JSON.stringify({ sectionsOk, flagsOk, shownOk, buttonsOk }));
  // ×: the states after it move up a slot, setting by setting; the last slot goes back to its defaults.
  const slot = (k) => Object.keys(sectionOf(1).actions[1].set).filter(id => new RegExp(`^(c${k}|a${k}|s${k})`).test(id));
  const shiftOk = STATES.every(k => { const set = sectionOf(k).actions[1].set;
    return STATES.filter(j => j >= k).every(j => slot(j).length > 20 && slot(j).every((id, x) => (j === STATES.length ? set[id] === null : set[id] === '@' + slot(j + 1)[x])))
      && Object.keys(set).length === slot(1).length * (STATES.length - k + 1); });
  ck('#145: × moves the states after it up a slot and resets the last', shiftOk, JSON.stringify(sectionOf(2).actions[1].set).slice(0, 200));
  // Otherwise and Trade: one or the other heads what Otherwise holds.
  ck('#145: "Otherwise" heads the trade once a state is added, "Trade" before', JSON.stringify(schema.find(sp => sp.section === 'Otherwise').when) === '{"c1On":[true]}'
    && JSON.stringify(schema.find(sp => sp.section === 'Trade').when) === '{"c1On":[false]}');
  // With no state added, the states' settings change nothing.
  const moved = Object.assign({ stateCloses: 5 }, ...STATES.map(k => ({ [`s${k}fund`]: 'soxl', [`s${k}hold`]: 0, [`s${k}own`]: 'own', [`s${k}move0`]: 'up', [`c${k}Days`]: 20, [`c${k}Level`]: 10, [`a${k}On`]: true, [`c${k}Hide`]: true })));
  ck('#145: with no state added, the states\' settings change nothing', sameRows(run(moved, { to: Z }).log, run({}, { to: Z }).log));
}
// What a state's or Otherwise's settings say a close holds, worked out here: the expected fund after each close from A.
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
const SHARED_DOWN = { lineRule: 'off', move0: 'down' };
{
  // State 1, TQQQ under its 200-day median: SOXL for the session after a TQQQ down close; Otherwise TQQQ the same way.
  const under = (i) => (P[i] < median(P, i, 200) ? 1 : 0);
  const settings = { ...SHARED_DOWN, c1On: true, c1Fund: 'tqqq', s1fund: 'soxl' };
  expect('#145, State 1 under TQQQ\'s 200-day median, Otherwise TQQQ, a down close the signal', settings, i => (move(P, i) < 0 ? (under(i) ? 'SOXL' : 'TQQQ') : 'CASH'));
  // The same, a state acting once its condition has held 3 closes in a row.
  const st3 = acting(under, 3);
  expect('#145, the same, a state acting after 3 closes in a row', settings, i => (move(P, i) < 0 ? (st3[i] ? 'SOXL' : 'TQQQ') : 'CASH'), 3);
}
// Wilder's RSI, as the strategy reads it.
const rsi = (Px, n) => { const out = new Array(T).fill(NaN); let g = 0, l = 0, c = 0;
  for (let i = 1; i < T; i++) { if (!(Px[i] > 0 && Px[i - 1] > 0)) continue; const ch = Px[i] - Px[i - 1], u = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
    if (c < n) { g += u; l += dn; c++; if (c === n) { g /= n; l /= n; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
    if (c >= n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return out; };
const r14 = rsi(Q, 14);
{
  // The first state that holds acts: State 1, QQQ's 14-day RSI under 30: TQQQ; State 2, QQQ's 20-day return over 5%:
  // SQQQ; State 3, TQQQ more than 3% over its 50-day average: QLD; Otherwise GLD. Each on every close.
  const settings = { fund: 'gld', hold: 0, c1On: true, c1: 'rsi', c1Days: 14, c1Rsi: 30, s1hold: 0, c2On: true, c2: 'return', c2Days: 20, c2Side: 'over', c2Level: 5, s2fund: 'sqqq', s2hold: 0,
    c3On: true, c3: 'mean', c3Fund: 'tqqq', c3Days: 50, c3Side: 'over', c3Level: 3, s3fund: 'qld', s3hold: 0 };
  const wantAt = (i) => (r14[i] < 30 ? 'TQQQ' : (Q[i] / Q[i - 20] - 1) * 100 > 5 ? 'SQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD');
  expect('#145, three states in order (RSI, return, average line) and Otherwise, each on every close', settings, wantAt);
  // The eye: State 2 switched off, the others act as if it were not there.
  expect('#145, the same with State 2 switched off by its eye', { ...settings, c2Hide: true }, i => (r14[i] < 30 ? 'TQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD'));
  // The log names the state that acted; the card today's; the notes and the strip each state's.
  const r = run(settings), log = r.log;
  ck('#145: each row names the state that acted', log.every(row => [0, 1, 2, 3].includes(row.state)) && log.some(row => row.state === 1) && log.some(row => row.state === 0));
  ck('#145: the card names today\'s state', /^(State [1-3]|Otherwise)$/.test(r.signals.cards[0].value) && /Since Entry: Otherwise [\d,]+ closes?, [\d,]+ trades?; State 1 /.test(r.signals.cards[0].tip), JSON.stringify(r.signals.cards[0]));
  const daily = run(settings, { to: NOW }).log, closes = (s) => daily.filter(row => row.state === s).length;
  const notesOk = [0, 1, 2, 3].every(s => new RegExp(`^${closes(s).toLocaleString('en-US')} closes?, [\\d,]+ trades?$`).test(r.notes['state' + s]));
  ck(`#145: the notes count each state's closes from Entry (${[0, 1, 2, 3].map(s => r.notes['state' + s]).join(' | ')})`, notesOk && Object.keys(r.notes).length === 4);
  ck('#145: the strip reads the state column and names each state', r.strip.key === 'state' && r.strip.names[0] === 'Otherwise' && /^State 1: QQQ RSI\(14\) under 30$/.test(r.strip.names[1])
    && /^State 3: TQQQ vs its 50-day average over \+3\.0%$/.test(r.strip.names[3]), JSON.stringify(r.strip));
  ck('#145: a state switched off says so beside its name', run({ ...settings, c2Hide: true }).notes.state2 === 'switched off');
  // An Entry in the middle holds what the run from 2010 holds, with a state acting after 3 closes in a row too.
  for (const n of [1, 3]) {
    const all = heldAfter(run({ ...settings, stateCloses: n }).log), part = run({ ...settings, stateCloses: n }, { from: at('2018-03-15') }).log, off = part.filter(row => all.get(row.date) !== row.held);
    ck(`#145, with states acting after ${n} close(s) in a row: an Entry on 15 March 2018 holds what the run from 2010 holds`, off.length === 0, off.slice(0, 3).map(row => row.date).join(', '));
  }
}
{
  // "+ and": State 1 holds while QQQ is under its 200-day median and its 14-day RSI is under 40: SQQQ on every close;
  // Otherwise GLD on every close.
  const settings = { fund: 'gld', hold: 0, c1On: true, a1On: true, a1Rsi: 40, s1fund: 'sqqq', s1hold: 0 };
  expect('#145, a state with two conditions (QQQ under its 200-day median and its RSI under 40)', settings, i => (Q[i] < median(Q, i, 200) && r14[i] < 40 ? 'SQQQ' : 'GLD'));
}
{
  // Its own checks: State 1 (QQQ under its 200-day median) buys SOXL after a Monday close; Otherwise TQQQ after a down
  // close. The line check is shared and off.
  const settings = { ...SHARED_DOWN, c1On: true, s1fund: 'soxl', s1own: 'own', s1move0: 'off', s1weekday: '1' };
  expect('#145, a state on its own checks (Mondays) and Otherwise on the shared ones (a down close)', settings,
    i => (Q[i] < median(Q, i, 200) ? (weekday(dates[i]) === 1 ? 'SOXL' : 'CASH') : move(P, i) < 0 ? 'TQQQ' : 'CASH'));
}

console.log(failures ? `${failures} failure(s)` : 'library-day-pattern: all checks pass');
process.exitCode = failures ? 1 : 0;
