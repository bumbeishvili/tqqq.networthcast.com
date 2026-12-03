/*
 * Library entries #115-#119, "Bare test - …": rules this library's own studies found that had no bare form (the user,
 * 29 November 2026: "add expiry date, strong friday, steady climb, down-trend late week, first trading day, add option
 * dropdowns where applicable and possible ... these newly added ones call them bare test and then name"; the #115-#119
 * section of js/strategy-library-code.js). Pure Node, on the repo's own price history. Checks:
 *   1. each card: "Bare test - …", tag bare, runnable, shown; every setting's default is one of its options; cash
 *      interest and trading cost are there and fit: false; a switch at one close by default;
 *   2. the card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades), 2026 to the last close;
 *   3. every setting but the costs changes the run when moved to some other option;
 *   4. each rule holds its fund on exactly the sessions the rule picks, worked out here from the dates and prices alone;
 *   5. at the data's last close the next session is known from the weekdays: cut at a Thursday before an expiry Friday,
 *      the expiry rule holds SQQQ after it; cut at a month's last close, the first-day rule holds TQQQ after it;
 *   6. a choice that is not an option stops the run, naming the setting.
 *
 *   node tests/library-bare-test-studies.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d), T = dates.length;
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = T - 1;
// The index of the last close on or before a day (YYYY-MM-DD); the latest close for a day past the data.
const lastCloseOn = (iso) => { const k = dates.findIndex(x => x > iso); return k < 0 ? NOW : k - 1; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// #115 and #116 at the user's map picks since 29 November 2026 ("also set these two as default, remove test from them").
// #117-#119 at the user's map picks since later that evening ("set these defaults"); #122-#124 the web finds the user chose
// (the same evening: "let's include these three, don't forget to add bare-test to them").
const NAMES = { 115: 'Bare Expiry day', 116: 'Bare Strong Friday', 117: 'Bare Steady climb', 118: 'Bare Down-trend late week', 119: 'Bare First trading day',
  120: 'Bare Bollinger dip-buy', 121: 'Bare Weekly reversal', 122: 'Bare IBS and RSI dip', 123: 'Bare Williams %R dip', 124: 'Bare Rubber band',
  125: 'Bare Pullback in an up trend', 126: 'Bare Down days in a row' };   // #125 and #126 at the user's picks since   // #126 at the user's pick since ("set this as bare version")   // #125, #126: "let's add these two, add as test"
// The one-session trades switch at one close by default; #120-#124, held for days, at two as the library's others do,
// and #119 at its pick.
const ONE_CLOSE = new Set([115, 116, 117, 125]);   // #118 at two since its pick of 2 December 2026, #122 since its pick of 3 December; #125 at one since its pick of 3 December
// Off the catalog (the user, 2026-11-30: exact copies of another bare rule at their picks); their code still runs saved copies.
const HIDDEN = new Set([119, 126]);
const run = (n, settings = {}, { from = A, to = NOW, d = data } = {}) => strategyOf(n).run(d, { ...defaultsOf(strategyOf(n)), ...settings, initial: 100000, contributions: {}, startIdx: from, endIdx: to, dailyDisplay: true });
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held);
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
// What the log holds after each close, by date.
const heldAfter = (log) => new Map(log.map(r => [r.date, r.held]));
// Wilder's RSI, worked out here.
const rsiOf = (P, n) => { const out = new Array(T).fill(NaN); let g = 0, l = 0, c = 0;
  for (let i = 1; i < T; i++) { const ch = P[i] - P[i - 1], u = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
    if (c < n) { g += u; l += dn; c++; if (c === n) { g /= n; l /= n; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; }
    if (c >= n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return out; };

const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

for (const n of [115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126]) {
  const st = strategyOf(n), params = settingsOf(st), D = defaultsOf(st), tag = `#${n}`;
  // ---- 1. The card and the settings ----
  const card = page.LIBRARY.find(e => e.n === n);
  ck(`${tag}: card "${NAMES[n]}", tag bare, runnable, ${HIDDEN.has(n) ? 'hidden' : 'shown'}`, !!card && card.name === NAMES[n] && st.name === NAMES[n] && card.tag === 'bare' && card.runnable === true && !!card.hidden === HIDDEN.has(n), card && card.name);
  if (n >= 115 && n <= 126) ck(`${tag}: the test name kept for saved copies`, (card.formerNames || []).includes(NAMES[n].replace('Bare ', 'Bare test - ')), JSON.stringify(card.formerNames));
  const optionValue = o => (o && typeof o === 'object' ? o.value : o);
  // A number between two of a setting's options counts: the map can pick one (#125's 207-day average, between 200 and 210),
  // and the sidebar's dropdown shows it in its place (customParamOptionsWithCurrent).
  const isOption = (p, v) => p.options.some(o => optionValue(o) === v) || (typeof v === 'number' && (() => {
    const nums = p.options.map(optionValue).filter(x => typeof x === 'number');
    return nums.length > 1 && v > Math.min(...nums) && v < Math.max(...nums);
  })());
  ck(`${tag}: every default is one of its options, or between two`, params.every(p => isOption(p, D[p.id])), params.filter(p => !isOption(p, D[p.id])).map(p => p.id).join());
  ck(`${tag}: cash interest and trading cost, fit: false; ${ONE_CLOSE.has(n) ? 'one close' : 'two closes'} by default`, ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)) && D.splitDays === !ONE_CLOSE.has(n), JSON.stringify({ split: D.splitDays }));
  // ---- 2. The card's numbers ----
  const res = run(n, {}, { to: Z }), log = res.log;
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  const cagr = ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), trades = log.filter(r => ['buy', 'sell', 'switch'].includes(r.action)).length;
  // The card names the close its 2026 figure runs to ("January to 27 November 2026: +77.8%"), and the run goes to that
  // close: a day of data added since does not make the card wrong (it did on 30 November 2026, the first trading day
  // after the cards were written).
  const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
  const yEnd = to2026 ? lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`) : NOW;
  const y = run(n, {}, { from: Z, to: yEnd }).log, y26 = (y.at(-1).value / y[0].value - 1) * 100;
  const shown = `${cagr}% a year, max drawdown ${(fall * 100).toFixed(1)}%`;
  ck(`${tag}: the card's numbers, ${shown}, ${trades} trades, 2026 to ${dates[yEnd]} ${y26.toFixed(1)}%`, !!to2026 && says.includes(shown) && says.includes(`${trades.toLocaleString('en-US')} trades`) && says.includes(`2026: ${y26 >= 0 ? '+' : '−'}${Math.abs(y26).toFixed(1)}%`), to2026 ? says.slice(0, 260) : 'the card names no close for its 2026 figure');
  ck(`${tag}: a row for every day of 2010-2025, and trades`, log.length === Z - A + 1 && trades > 50, `${log.length} rows, ${trades} trades`);
  // ---- 3. Every setting moves the run ----
  const base = run(n, {}, { to: Z }).log, dead = [];
  for (const p of params.filter(p => !['cashRate', 'tradeCost'].includes(p.id))) {
    // One trade per day acts only on a switch between two funds: with cash between trades it is moved with QQQ there.
    // A line over 2 closes is the same as an average and as a median: #118's line kind is moved at 50 days.
    const mode = p.id === 'splitDays' && D.park === 'cash' ? { park: 'qqq' } : p.id === 'stat' && D.days === 2 ? { days: 50 } : {}, against = Object.keys(mode).length ? run(n, mode, { to: Z }).log : base;
    const others = p.options.map(optionValue).filter(v => v !== D[p.id]);
    if (!others.some(v => { try { return !sameRows(run(n, { ...mode, [p.id]: v }, { to: Z }).log, against); } catch (e) { return false; } })) dead.push(p.id);
  }
  ck(`${tag}: every setting changes the run when moved`, dead.length === 0, dead.join());
}

// ---- 4. Each rule's sessions, from the dates and prices alone ----
const P = data.tqqq, thirdFriday = (iso) => weekday(iso) === 5 && +iso.slice(8) >= 15 && +iso.slice(8) <= 21;
// The expiry session: the third Friday, or the Thursday before it when that Friday has no session.
const expiryRow = (s) => s < T && (thirdFriday(dates[s]) || (weekday(dates[s]) === 4 && +dates[s].slice(8) >= 14 && +dates[s].slice(8) <= 20 && s + 1 < T && !thirdFriday(dates[s + 1]) && dates[s + 1].slice(0, 7) === dates[s].slice(0, 7) && +dates[s + 1].slice(8) > 21));
const checkSessions = (name, n, settings, fundIn, picks) => {
  const h = heldAfter(run(n, settings).log), wrong = [];
  for (let i = A; i < NOW; i++) { const want = picks(i), got = h.get(dates[i]); if ((got === fundIn) !== want) wrong.push(`${dates[i]} ${got}`); }
  ck(name, wrong.length === 0, `${wrong.length} closes: ${wrong.slice(0, 4).join(', ')}`);
};
const TEXTBOOK_115 = { span: 1, rsiDays: 2, rsiUnder: 50 }, TEXTBOOK_116 = { fund: 'tqqq', hold: 1, signal: 'tqqq', day: 5, park: 'cash' };
const thursdayBefore = (s) => s + 1 < T && weekday(dates[s]) === 4 && thirdFriday(dates[s + 1]);
{ const r2 = rsiOf(P, 2), r5 = rsiOf(P, 5);
  checkSessions('#115 textbook: SQQQ after exactly the closes before an expiry session with TQQQ\'s RSI(2) under 50', 115, TEXTBOOK_115, 'SQQQ', i => expiryRow(i + 1) && r2[i] < 50);
  checkSessions('#115, any level: SQQQ before every expiry session', 115, { span: 1, rsiUnder: 999 }, 'SQQQ', i => expiryRow(i + 1));
  checkSessions('#115, Thursday and Friday of expiry week: SQQQ for both, the RSI read before the Thursday', 115, { span: 2, rsiUnder: 999 }, 'SQQQ', i => expiryRow(i + 1) || thursdayBefore(i + 1));
  checkSessions('#115 at the pick: SQQQ for the Thursday and Friday of expiry week after TQQQ\'s RSI(5) under 60 the close before the Thursday', 115, {}, 'SQQQ',
    i => (thursdayBefore(i + 1) && r5[i] < 60) || (expiryRow(i + 1) && (thursdayBefore(i) ? r5[i - 1] < 60 : r5[i] < 60))); }
checkSessions('#116 textbook: TQQQ after exactly the Friday closes above Thursday\'s high', 116, TEXTBOOK_116, 'TQQQ', i => weekday(dates[i]) === 5 && data.tqqqHigh[i - 1] > 0 && P[i] > data.tqqqHigh[i - 1]);
checkSessions('#116 at the pick: BRKB for exactly the 8 sessions after each Tuesday close of SPY above Monday\'s high', 116, {}, 'BRKB',
  i => [0, 1, 2, 3, 4, 5, 6, 7].some(k => i - k >= 1 && weekday(dates[i - k]) === 2 && data.spyHigh[i - k - 1] > 0 && data.spy[i - k] > data.spyHigh[i - k - 1]));
const TEXTBOOK_117 = { fund: 'tqqq', hold: 1, signal: 'tqqq', days: 5, riseMin: 3, riseMax: 8, rsiDays: 2, rsiMin: 85, rsiMax: 95, park: 'cash' };
const TEXTBOOK_118 = { fund: 'tqqq', sessions: '45', signal: 'tqqq', days: 50, stat: 'mean', park: 'cash', splitDays: false }, TEXTBOOK_119 = { len: 1, start: 1, park: 'cash', splitDays: false };
{ const r2 = rsiOf(P, 2), SX = data.soxl, r5 = rsiOf(SX, 5);
  checkSessions('#117 textbook: TQQQ after exactly the closes with a 5-day rise of 3% to 8% and RSI(2) of 85 to 95', 117, TEXTBOOK_117, 'TQQQ', i => { const g = (P[i] / P[i - 5] - 1) * 100; return g >= 3 && g <= 8 && r2[i] >= 85 && r2[i] <= 95; });
  const climb = (i) => { const g = (SX[i] / SX[i - 8] - 1) * 100; return g >= 13.5 && g <= 16 && r5[i] >= 55 && r5[i] <= 72; };
  checkSessions('#117 at the pick: SOXS for exactly the 8 sessions after each close with SOXL up 13.5% to 16% over 8 days and RSI(5) of 55 to 72', 117, {}, 'SOXS', i => [0, 1, 2, 3, 4, 5, 6, 7].some(k => i - k >= 8 && climb(i - k))); }
{ const avg = (i) => { let s = 0; for (let k = 0; k < 50; k++) s += P[i - k]; return s / 50; }, Qd = data.qid;
  checkSessions('#118 textbook: cash for exactly the Thursday and Friday sessions after a close under the 50-day average', 118, TEXTBOOK_118, 'CASH', i => [4, 5].includes(weekday(dates[i + 1])) && P[i] < avg(i));
  // The pick of 2 December 2026 at one close, so the holding follows the rule's closes: QID for the Thursday and Friday
  // sessions after a SPY close under the median of its last 87 closes (85 until 3 December 2026).
  const SP = data.spy, median87 = (i) => { const w = SP.slice(i - 86, i + 1).sort((a, b) => a - b); return (w[43]); };
  checkSessions('#118 at the pick, at one close: QID for exactly the Thursday and Friday sessions after a SPY close under its 87-day median', 118, { splitDays: false }, 'QID', i => i >= 86 && [4, 5].includes(weekday(dates[i + 1])) && SP[i] < median87(i));
  checkSessions('#118 at the 29 November pick: SOXS for exactly the Wednesday to Friday sessions after a QID close under its 2-day average', 118, { fund: 'soxl', sessions: '345', signal: 'qid', days: 2, stat: 'mean', park: 'soxs', splitDays: false }, 'SOXS', i => [3, 4, 5].includes(weekday(dates[i + 1])) && Qd[i] < (Qd[i] + Qd[i - 1]) / 2); }
{ // A session's place from its month's end; past the data's last row the month's remaining weekdays count as sessions,
  // as the strategy reads them (so the data's last row is a month's last session when no weekday of its month is left:
  // 30 November 2026, the day after the cards were written).
  const weekdaysLeft = (iso) => { const d = new Date(iso + 'T12:00:00Z'), m = d.getUTCMonth(); let k = 0; for (;;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCMonth() !== m) return k; if (d.getUTCDay() % 6) k++; } };
  const first = (s) => s > 0 && dates[s - 1].slice(0, 7) !== dates[s].slice(0, 7);
  const last = (s) => (s + 1 < T ? dates[s + 1].slice(0, 7) !== dates[s].slice(0, 7) : weekdaysLeft(dates[s]) === 0);
  const fromEnd = (s) => { let k = 0; while (s + k + 1 < T && dates[s + k + 1].slice(0, 7) === dates[s].slice(0, 7)) k++; return -(k + 1) - (s + k + 1 >= T ? weekdaysLeft(dates[T - 1]) : 0); };
  checkSessions('#119 textbook: TQQQ for exactly the first session of each month', 119, TEXTBOOK_119, 'TQQQ', i => first(i + 1));
  checkSessions('#119, from the last day for 4 sessions: the turn of the month', 119, { ...TEXTBOOK_119, start: -1, len: 4 }, 'TQQQ', i => [0, 1, 2, 3].some(k => last(i + 1 - k)));
  checkSessions('#119 at the pick, at one close: TQQQ for exactly the 7 sessions from the 5th to last trading day', 119, { splitDays: false }, 'TQQQ', i => [0, 1, 2, 3, 4, 5, 6].some(k => i + 1 - k >= 0 && fromEnd(i + 1 - k) === -5)); }

{ // #120: in from a QQQ close more than 2 deviations under its 10-day average until a close over the average.
  const want = new Array(T).fill(false); let on = false;
  for (let i = 9; i < T; i++) { let s = 0, s2 = 0; for (let k = 0; k < 10; k++) { s += data.qqq[i - k]; s2 += data.qqq[i - k] ** 2; } const m = s / 10, sd = Math.sqrt(Math.max(0, s2 / 10 - m * m)), zz = (data.qqq[i] - m) / sd;
    if (!on && zz < -2) on = true; else if (on && zz > 0) on = false; want[i] = on; }
  checkSessions('#120 textbook: TQQQ from exactly the closes under QQQ\'s lower band to the first close over its average', 120, { fund: 'tqqq', signal: 'qqq', deviations: 2, window: 10, park: 'cash' }, 'TQQQ', i => want[i]);
  // The pick: SOXL from a SOXX close more than 0.5 deviations under its 3-day average to a close over it (at one close, so
  // the holding follows the rule's closes; TQQQ between trades).
  const pick = new Array(T).fill(false); let in3 = false; const X = data.soxx;
  for (let i = 2; i < T; i++) { const m = (X[i] + X[i - 1] + X[i - 2]) / 3, sd = Math.sqrt(Math.max(0, (X[i] ** 2 + X[i - 1] ** 2 + X[i - 2] ** 2) / 3 - m * m)), zz = (X[i] - m) / sd;
    if (sd > 0) { if (!in3 && zz < -0.5) in3 = true; else if (in3 && zz > 0) in3 = false; } pick[i] = in3; }
  checkSessions('#120 at the pick, at one close: SOXL from exactly the SOXX closes 0.5 deviations under its 3-day average to a close over it', 120, { splitDays: false }, 'SOXL', i => pick[i]); }
{ // #121: the week after a week whose last QQQ close is under the last close of the week before.
  const wk = (iso) => Math.floor((Date.parse(iso) / 864e5 + 3) / 7), want = new Array(T).fill(false); let prev = -1, state = false;
  for (let i = 0; i < T; i++) { const last = i + 1 >= T || wk(dates[i + 1]) !== wk(dates[i]); if (last) { if (prev >= 0) state = data.qqq[i] < data.qqq[prev]; prev = i; } want[i] = state; }
  checkSessions('#121 textbook: TQQQ for exactly the weeks after a down week of QQQ', 121, { fund: 'tqqq', signal: 'qqq', by: 0, park: 'cash' }, 'TQQQ', i => want[i]);
  // The pick: SOXL for the week after a week TQQQ ended down more than 9.2% (9% until 3 December 2026; at one close, QLD between trades).
  const pick = new Array(T).fill(false); let p2 = -1, s2 = false;
  for (let i = 0; i < T; i++) { const last = i + 1 >= T || wk(dates[i + 1]) !== wk(dates[i]); if (last) { if (p2 >= 0) s2 = data.tqqq[i] / data.tqqq[p2] - 1 < -0.092; p2 = i; } pick[i] = s2; }
  checkSessions('#121 at the pick, at one close: SOXL for exactly the weeks after TQQQ ended a week down more than 9.2%', 121, { splitDays: false }, 'SOXL', i => pick[i]); }

// #122-#124: the dip-buys, in from a close the entry allows until a close the exit allows, worked out here from QQQ.
{ const Q = data.qqq, QH = data.qqqHigh, QL = data.qqqLow, r5 = rsiOf(Q, 5), bar = (i) => QH[i] > 0 && QL[i] > 0;
  const machine = (enter, exit) => { const f = new Array(T).fill(false); let on = false; for (let i = 0; i < T; i++) { if (!on && enter(i)) on = true; else if (on && exit(i)) on = false; f[i] = on; } return f; };
  const ibs = (i) => (bar(i) && QH[i] > QL[i] ? (Q[i] - QL[i]) / (QH[i] - QL[i]) : NaN), overHigh = (i) => i > 0 && QH[i - 1] > 0 && Q[i] > QH[i - 1];
  const a = machine(i => ibs(i) < 0.25 && r5[i] < 25, overHigh);
  checkSessions('#122 textbook: TQQQ from exactly the QQQ closes with IBS under 0.25 and RSI(5) under 25, to a close over the day before\'s high', 122, { fund: 'tqqq', signal: 'qqq', ibsUnder: 0.25, rsiDays: 5, rsiUnder: 25, exit: 'high', park: 'cash' }, 'TQQQ', i => a[i]);
  const wr = (i) => { let hh = -Infinity, ll = Infinity; for (let k = 0; k < 5; k++) { if (!bar(i - k)) return NaN; hh = Math.max(hh, QH[i - k]); ll = Math.min(ll, QL[i - k]); } return hh > ll ? (hh - Q[i]) / (hh - ll) * -100 : NaN; };
  const b = machine(i => wr(i) < -90, i => wr(i) > -30 || overHigh(i));
  checkSessions('#123 textbook: TQQQ from exactly the closes with QQQ\'s %R(5) under -90, to a %R over -30 or a close over the day before\'s high', 123, { fund: 'tqqq', days: 5, buyUnder: -90, sellOver: -30, park: 'cash' }, 'TQQQ', i => b[i]);
  const stretched = (i) => { if (i < 25) return false; let rs = 0, hh = -Infinity; for (let k = 0; k < 25; k++) { if (!bar(i - k)) return false; rs += QH[i - k] - QL[i - k]; } for (let k = 0; k < 10; k++) hh = Math.max(hh, QH[i - k]); return (hh - Q[i]) / (rs / 25) > 2.5 && ibs(i) < 0.3; };
  const c = machine(stretched, overHigh);
  checkSessions('#124 textbook: TQQQ from exactly the QQQ closes 2.5 ranges under the 10-day high with IBS under 0.3, to a close over the day before\'s high', 124, { fund: 'tqqq', signal: 'qqq', multiple: 2.5, rangeDays: 25, highDays: 10, ibsUnder: 0.3, exit: 'high', park: 'cash' }, 'TQQQ', i => c[i]);
  // The picks, worked out the same way (at one close, so the holding follows the rule's closes).
  const Pq = data.tqqq, PH = data.tqqqHigh, PL = data.tqqqLow, tbar = (i) => PH[i] > 0 && PL[i] > 0, tibs = (i) => (tbar(i) && PH[i] > PL[i] ? (Pq[i] - PL[i]) / (PH[i] - PL[i]) : NaN);
  const r2t = rsiOf(Pq, 2), overClose = (i) => i > 0 && Pq[i] > Pq[i - 1];
  // #122's pick since 3 December 2026: SPY's IBS under 0.5 with its RSI(13) under 45, out over the day before's high.
  const Sp = data.spy, SH = data.spyHigh, SL = data.spyLow, sbar = (i) => SH[i] > 0 && SL[i] > 0, sibs = (i) => (sbar(i) && SH[i] > SL[i] ? (Sp[i] - SL[i]) / (SH[i] - SL[i]) : NaN);
  const r13s = rsiOf(Sp, 13), overSpyHigh = (i) => i > 0 && SH[i - 1] > 0 && Sp[i] > SH[i - 1];
  const a2 = machine(i => sibs(i) < 0.5 && r13s[i] < 45, overSpyHigh);
  checkSessions('#122 at the pick, at one close: SOXL from exactly the SPY closes with IBS under 0.5 and RSI(13) under 45, to a close over the day before\'s high', 122, { splitDays: false }, 'SOXL', i => a2[i]);
  const wr15 = (i) => { let hh = -Infinity, ll = Infinity; for (let k = 0; k < 15; k++) { if (!bar(i - k)) return NaN; hh = Math.max(hh, QH[i - k]); ll = Math.min(ll, QL[i - k]); } return hh > ll ? (hh - Q[i]) / (hh - ll) * -100 : NaN; };
  const b2 = machine(i => wr15(i) < -51, i => wr15(i) > -75 || overHigh(i));
  checkSessions('#123 at the pick, at one close: SOXL from exactly the closes with QQQ\'s %R(15) under -51, to a %R over -75 or a close over the day before\'s high', 123, { splitDays: false }, 'SOXL', i => b2[i]);
  // #124's pick since 3 December 2026: SPY 3.5 ranges of 6 days under its 22-day high with IBS under 0.45, out over the day before's high.
  const band = (i) => { if (i < 22) return false; let rs = 0, hh = -Infinity; for (let k = 0; k < 6; k++) { if (!sbar(i - k)) return false; rs += SH[i - k] - SL[i - k]; } for (let k = 0; k < 22; k++) { if (!sbar(i - k)) return false; hh = Math.max(hh, SH[i - k]); } return (hh - Sp[i]) / (rs / 6) > 3.5 && sibs(i) < 0.45; };
  const c2 = machine(band, overSpyHigh);
  checkSessions('#124 at the pick, at one close: SOXL from exactly the SPY closes 3.5 ranges under the 22-day high with IBS under 0.45, to a close over the day before\'s high', 124, { splitDays: false }, 'SOXL', i => c2[i]); }

{ // #125: TQQQ for 5 sessions after a QQQ close under its lowest close of the 3 before it, over its 200-day average.
  const Q = data.qqq, a200 = (i) => { let s = 0; for (let k = 0; k < 200; k++) s += Q[i - k]; return s / 200; };
  const pull = (i) => i >= 200 && Q[i] < Math.min(Q[i - 1], Q[i - 2], Q[i - 3]) && Q[i] > a200(i);
  checkSessions('#125 textbook: TQQQ for exactly the 5 sessions after each QQQ close under its 3-close low over its 200-day average', 125, { fund: 'tqqq', hold: 5, signal: 'qqq', lowDays: 3, trendDays: 200, park: 'cash' }, 'TQQQ', i => [0, 1, 2, 3, 4].some(k => pull(i - k)));
  // The pick since 3 December 2026: SOXL for 5 sessions after each BRKB close under the lowest of its 5 closes before, over
  // its 207-day average (210 in the pick before it); BRKB otherwise, at one close.
  const X = data.brkb, x207 = (i) => { let s = 0; for (let k = 0; k < 207; k++) s += X[i - k]; return s / 207; };
  const pull5 = (i) => i >= 207 && X[i] < Math.min(X[i - 1], X[i - 2], X[i - 3], X[i - 4], X[i - 5]) && X[i] > x207(i);
  checkSessions('#125 at the pick: SOXL for exactly the 5 sessions after each BRKB close under its 5-close low over its 207-day average', 125, {}, 'SOXL', i => [0, 1, 2, 3, 4].some(k => pull5(i - k)));
  // #126: TQQQ for one session after a third (or later) TQQQ close in a row under the close before.
  const down3 = (i) => i >= 3 && P[i] < P[i - 1] && P[i - 1] < P[i - 2] && P[i - 2] < P[i - 3];
  checkSessions('#126 textbook: TQQQ for exactly the session after each third down close in a row of TQQQ', 126, { fund: 'tqqq', signal: 'tqqq', days: 3, park: 'cash', splitDays: false }, 'TQQQ', i => down3(i));
  // The pick at one close: SPXL for the session after each SQQQ down close (a QQQ up day), SOXL otherwise.
  const S3 = data.sqqq;
  checkSessions('#126 at the pick, at one close: SPXL for exactly the session after each SQQQ down close', 126, { splitDays: false }, 'SPXL', i => i >= 1 && S3[i] < S3[i - 1]); }

// ---- 5. The next session after the data's last close ----
{ const cut = (iso) => { const k = dates.indexOf(iso); return { k, d: Object.fromEntries(Object.entries(data).map(([key, v]) => [key, Array.isArray(v) && v.length === T ? v.slice(0, k + 1) : v])) }; };
  const thu = cut('2026-11-19'), exp = run(115, { rsiUnder: 999 }, { to: thu.k, d: thu.d }).log.at(-1);
  ck('#115 cut at Thursday 19 November 2026: SQQQ after its close for the expiry Friday the data does not hold yet', exp.date === '2026-11-19' && exp.held === 'SQQQ', `${exp.date} ${exp.held}`);
  const eom = cut('2026-10-30'), fd = run(119, TEXTBOOK_119, { to: eom.k, d: eom.d }).log.at(-1);
  ck('#119 cut at Friday 30 October 2026, the month\'s last close: TQQQ after it for 2 November', fd.date === '2026-10-30' && fd.held === 'TQQQ', `${fd.date} ${fd.held}`); }

// ---- 6. A choice that is not an option ----
for (const [n, id, v, want] of [[115, 'span', 3, /^Sessions out: no such choice, 3$/], [116, 'day', 6, /^Closes on a: no such choice, 6$/], [118, 'sessions', '67', /^Out on: no such choice, 67$/], [119, 'start', 0, /^From the: no such choice, 0$/]]) {
  let message = ''; try { run(n, { [id]: v }); } catch (e) { message = e.message; }
  ck(`#${n}: ${id} ${JSON.stringify(v)} stops the run, naming the setting`, want.test(message), message);
}

console.log(failures ? `${failures} failure(s)` : 'library-bare-test-studies: all checks pass');
process.exitCode = failures ? 1 : 0;
