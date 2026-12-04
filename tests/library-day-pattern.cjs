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
const CHECK_IDS = ['lineRule', ...SLOTS, 'monthDays', 'weekday'].concat(...STATES.map(k => ['c' + k].concat(['lineRule', ...SLOTS, 'monthDays', 'weekday'].map(id => 's' + k + id))));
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
    // A state's settings act only while it is on: its reading set to TQQQ's 200-day median (on about a third of closes
    // since 2010), or its RSI for the RSI level. At its defaults a state holds what the default settings hold, so it
    // holds SOXL here to tell the two apart.
    const k = (/^[cs](\d)/.exec(p.id) || [])[1];
    const state = !k ? {} : Object.assign(p.id !== 'c' + k ? { ['c' + k]: p.id === `c${k}Rsi` ? 'rsi' : 'median' } : {}, p.id === `c${k}Rsi` ? { [`c${k}Days`]: 14 } : {},
      p.id !== `s${k}fund` ? { [`s${k}fund`]: 'soxl' } : {});
    const mode = Object.assign(state, p.id === 'bigMove' ? { move0: 'bigDown' } : p.id === `s${k}bigMove` ? { [`s${k}move0`]: 'bigDown' } : p.id === 'splitDays' ? { park: 'qqq' } : {});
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
  ['c1', 'foo', /^State 1: no such choice, foo$/], ['c3Side', 'sideways', /^State 3 · Under or over: no such choice, sideways$/, { c3: 'median' }],
  ['s2move3', 'flat', /^State 2 · Move 3 days before: no such choice, flat$/, { c2: 'rsi' }], ['s4weekday', '67', /^State 4 · Weekday: no such choice, 67$/, { c4: 'return' }]]) {
  let message = ''; try { run({ ...on, [id]: v }); } catch (e) { message = e.message; }
  ck(`#145: ${id} ${JSON.stringify(v)} stops the run, naming the setting`, want.test(message), message);
}

// ---- 8. Market states (the user, 4 December 2026: "if we are in under median price, do this, if we are above it do this,
// if rsi is under that, do that etc", "up to 5 market state") ----
{
  // Each state's sections and settings show only while it is on; its reading's switch always shows.
  const schema = st.params, onWhen = (k) => JSON.stringify(['median', 'mean', 'rsi', 'return']);
  const sectionsOk = STATES.every(k => schema.filter(sp => sp.section && sp.section.startsWith(`State ${k} · `)).every(sp => sp.when && JSON.stringify(sp.when[`c${k}`]) === onWhen(k))
    && schema.filter(sp => sp.section && sp.section.startsWith(`State ${k} · `)).length === 6 && schema.some(sp => sp.section === `State ${k}` && !sp.when));
  const paramsOk = STATES.every(k => params.filter(p => new RegExp(`^(c${k}.|s${k})`).test(p.id)).every(p => p.when && p.when[`c${k}`]) && !params.find(p => p.id === 'c' + k).when);
  ck('#145: four states, each with six sections and its settings shown only while it is on', sectionsOk && paramsOk);
  // While every state is off, their settings change nothing.
  const moved = Object.assign({}, ...STATES.map(k => ({ [`s${k}fund`]: 'soxl', [`s${k}hold`]: 5, [`s${k}lineRule`]: 'off', [`s${k}move0`]: 'up', [`s${k}park`]: 'gld', [`c${k}Days`]: 20, [`c${k}Level`]: 10 })));
  ck('#145: with every state off, the states\' settings change nothing', sameRows(run(moved, { to: Z }).log, run({}, { to: Z }).log));
}
{
  // State 1, TQQQ under its 200-day median: SOXL for the session after a TQQQ down close. Otherwise the defaults: TQQQ for
  // the session after a close more than 5% under the 20-day median and down. Cash between trades either way.
  const h = heldAfter(run({ c1: 'median', c1Days: 200, s1fund: 'soxl', s1lineRule: 'off' }).log), wrong = [], seen = { SOXL: 0, TQQQ: 0 };
  for (let i = A; i <= NOW; i++) {
    const want = P[i] < median(P, i, 200) ? (move(P, i) < 0 ? 'SOXL' : 'CASH') : ((P[i] / median(P, i, 20) - 1) * 100 < -5 && move(P, i) < 0 ? 'TQQQ' : 'CASH');
    if (want !== 'CASH') seen[want]++;
    if (h.get(dates[i]) !== want) wrong.push(`${dates[i]} ${h.get(dates[i])} not ${want}`);
  }
  ck(`#145, State 1 under TQQQ's 200-day median, the defaults otherwise (${seen.SOXL} closes in SOXL, ${seen.TQQQ} in TQQQ)`, wrong.length === 0 && seen.SOXL > 0 && seen.TQQQ > 0, wrong.slice(0, 4).join(', '));
}
{
  // The first state that holds acts: State 1, QQQ's 14-day RSI under 30: TQQQ; State 2, QQQ's 20-day return over 5%: SQQQ;
  // State 3, TQQQ more than 3% over its 50-day average: QLD; otherwise GLD. Every check off, so each holds its fund throughout.
  const rsi = (Px, n) => { const out = new Array(T).fill(NaN); let g = 0, l = 0, c = 0;
    for (let i = 1; i < T; i++) { if (!(Px[i] > 0 && Px[i - 1] > 0)) continue; const ch = Px[i] - Px[i - 1], u = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
      if (c < n) { g += u; l += dn; c++; if (c === n) { g /= n; l /= n; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
      if (c >= n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return out; };
  const r14 = rsi(Q, 14), blockOff = (pre, fund) => ({ [pre + 'fund']: fund, [pre + 'lineRule']: 'off', [pre + 'move0']: 'off' });
  const settings = { ...blockOff('', 'gld'), c1: 'rsi', c1Fund: 'qqq', c1Days: 14, c1Rsi: 30, ...blockOff('s1', 'tqqq'), c2: 'return', c2Fund: 'qqq', c2Days: 20, c2Side: 'over', c2Level: 5, ...blockOff('s2', 'sqqq'),
    c3: 'mean', c3Days: 50, c3Side: 'over', c3Level: 3, ...blockOff('s3', 'qld') };
  const h = heldAfter(run(settings).log), wrong = [], seen = {};
  for (let i = A; i <= NOW; i++) {
    const want = r14[i] < 30 ? 'TQQQ' : (Q[i] / Q[i - 20] - 1) * 100 > 5 ? 'SQQQ' : (P[i] / average(P, i, 50) - 1) * 100 > 3 ? 'QLD' : 'GLD';
    seen[want] = (seen[want] || 0) + 1;
    if (h.get(dates[i]) !== want) wrong.push(`${dates[i]} ${h.get(dates[i])} not ${want}`);
  }
  ck(`#145, three states in order (RSI, return, average line) and the default: ${JSON.stringify(seen)}`, wrong.length === 0 && Object.keys(seen).length === 4, wrong.slice(0, 4).join(', '));
  // The log names the state that acted, and the card today's.
  const log = run(settings).log, r = run(settings);
  ck('#145: each row names the state that acted', log.every(row => [0, 1, 2, 3].includes(row.state)) && log.some(row => row.state === 1) && log.some(row => row.state === 0));
  ck('#145: the card names today\'s state', /^(State [1-3]|Default)$/.test(r.signals.cards[0].value) && /Closes since Entry: Default \d+/.test(r.signals.cards[0].tip), JSON.stringify(r.signals.cards[0]));
  // An Entry in the middle holds what the run from 2010 holds.
  const mid = at('2018-03-15'), all = heldAfter(log), part = run(settings, { from: mid }).log, off = part.filter(row => all.get(row.date) !== row.held);
  ck('#145, with states: an Entry on 15 March 2018 holds what the run from 2010 holds', off.length === 0, off.slice(0, 3).map(row => row.date).join(', '));
}

console.log(failures ? `${failures} failure(s)` : 'library-day-pattern: all checks pass');
process.exitCode = failures ? 1 : 0;
