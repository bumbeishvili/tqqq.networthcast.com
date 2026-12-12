/*
 * Library entries #135-#144, "Bare test - …": rules from published research at their papers' settings (the user,
 * 3 December 2026: "let's do all strong and medium and #16, remember to start them with bare test, also remember to
 * include options at relevant places, so it's easy to fit them and see"; the #135-#144 section of
 * js/strategy-library-code.js). Pure Node, on the repo's own price history. Checks:
 *   1. each has a card named "Bare test - …", or "Bare - …" once the user has fitted it (its test name kept as a former
 *      name), tag bare, runnable, shown; every setting has options holding its default;
 *      cash interest and trading cost are there and fit: false;
 *   2. each runs Q1 2010 to Q4 2025 at its defaults with a row for every day;
 *   3. every setting Fit may move changes the run when moved (on 1994 to now, where each rule acts): nothing is wired
 *      to nothing;
 *   4. each reading, as the log carries it, equals the same number computed here from the prices alone (or, for the
 *      two-state model, its own invariants), and the fund held follows the rule on it;
 *   5. a reading does not depend on the Entry: the same rows from another Entry read the same;
 *   6. the card figures: $100K once, Q1 2010 to Q4 2025.
 *
 *   node tests/library-bare-research.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const NS = [135, 136, 137, 138, 139, 140, 141, 142, 143, 144];
// #143 at the paper's settings, where its rule is checked against the paper's numbers (its defaults are the user's pick
// since 3 December 2026).
const PAPER_143 = { fund: 'tqqq', signal: 'soxx', versus: 'spy', lookback: 504, level: 100, accelDays: 126, accelPct: 20, volUp: true, backDrop: 40, backDays: 252, park: 'cash', splitDays: true };
const { dates } = data, lastBefore = d => dates.findIndex(x => x >= d) - 1;
const A = lastBefore('2010-01-01'), B = lastBefore('2026-01-01'), A94 = lastBefore('1994-06-01'), LAST = dates.length - 1;
const run = (s, set = {}, a = A, b = B) => s.run(data, { ...defaultsOf(s), ...set, initial: 100000, contributions: {}, startIdx: a, endIdx: b, dailyDisplay: true });
const close = (x, y, tol = 1e-9) => (x === null && y === null) || (x !== null && y !== null && Math.abs(x - y) <= tol * Math.max(1, Math.abs(y)));
const optionValue = o => (o && typeof o === 'object' ? o.value : o);

// ---- 1. Cards and settings ----
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
for (const n of NS) {
  const st = strategyOf(n), card = page.LIBRARY.find(e => e.n === n), params = settingsOf(st), D = defaultsOf(st);
  ck(`#${n}: card "${card && card.name}", tag bare, runnable, shown, named as its code`, card && /^Bare (test )?- /.test(card.name) && card.name === st.name && card.tag === 'bare' && card.runnable && !card.hidden);
  // A fitted entry may be renamed too (#138: "Relative short rate" to "Fed rate against its average"): its names before
  // stay, the test name first.
  const RENAMED = { 138: ['Bare test - Relative short rate', 'Bare - Relative short rate'] };
  if (card && card.name.startsWith('Bare - ')) ck(`#${n} fitted: its names before are kept as former names`, JSON.stringify(card.formerNames) === JSON.stringify(RENAMED[n] || ['Bare test - ' + card.name.slice('Bare - '.length)]), JSON.stringify(card.formerNames));
  const bad = params.filter(p => !p.options.some(o => String(optionValue(o)) === String(D[p.id])));
  ck(`#${n}: every setting's options hold its default`, bad.length === 0, bad.map(p => p.id).join());
  ck(`#${n}: cash interest and trading cost, left alone by Fit`, ['cashRate', 'tradeCost'].every(id => params.some(p => p.id === id && p.fit === false)));
}

// ---- 2. Runs ----
const logs = {};
for (const n of NS) {
  const res = run(strategyOf(n)), log = res.log;
  logs[n] = log;
  ck(`#${n}: a row for every day of 2010-2025`, log.length === B - A + 1 && log.every((r, k) => r.date === dates[A + k]), log.length + ' rows');
}

// ---- 3. Wiring: every setting Fit may move changes the run, on 1994 to now ----
for (const n of NS) {
  // With the same fund held in and out (#136 at the user's pick: QLD both ways) the rule's own settings move nothing, so
  // they are read with cash while out.
  const st = strategyOf(n), D = defaultsOf(st), same = D.fund !== undefined && D.fund === D.park ? { park: 'cash' } : {};
  const base = JSON.stringify(run(st, same, A94, LAST).log.map(r => [r.held, r.value]));
  const dead = [];
  for (const p of settingsOf(st)) {
    if (p.fit === false) continue;
    const values = p.options.map(optionValue).filter(v => String(v) !== String(D[p.id]));
    // A nearby value first (a far one can be degenerate), then the rest until one moves the run.
    const at = p.options.map(optionValue).findIndex(v => String(v) === String(D[p.id]));
    const order = [p.options[at + 1], p.options[at - 1]].filter(Boolean).map(optionValue).concat(values);
    // Settings that only matter with another one moved: the park's one-trade-per-day needs a fund to hold while out.
    const extra = p.id === 'splitDays' ? { park: 'qqq' } : same;
    const base2 = p.id === 'splitDays' ? JSON.stringify(run(st, extra, A94, LAST).log.map(r => [r.held, r.value])) : base;
    let moved = false;
    for (const v of order.slice(0, 12)) { if (JSON.stringify(run(st, { ...extra, [p.id]: v }, A94, LAST).log.map(r => [r.held, r.value])) !== base2) { moved = true; break; } }
    if (!moved) dead.push(p.id);
  }
  // #143 held TQQQ throughout at the paper's settings since 1994 but in 2026: then its settings are read there with the
  // level at 50%.
  if (n === 143 && dead.length) {
    const st2 = strategyOf(143), alive = dead.filter(id => { const p = settingsOf(st2).find(q => q.id === id), D2 = { ...PAPER_143, level: 50 }; const b = JSON.stringify(run(st2, D2, A94, LAST).log.map(r => [r.held, r.value]));
      return p.options.map(optionValue).filter(v => String(v) !== String(defaultsOf(st2)[id])).slice(0, 12).some(v => JSON.stringify(run(st2, { ...D2, [id]: v }, A94, LAST).log.map(r => [r.held, r.value])) !== b); });
    ck(`#143: with the level at 50%, every setting moves the run`, alive.length === dead.length, dead.filter(id => !alive.includes(id)).join());
  } else ck(`#${n}: every setting Fit may move changes the run`, dead.length === 0, dead.join());
}

// ---- 4. Readings from the prices alone, and the fund held ----
const S = (f) => data[f];
const logRet = (px, i) => (i > 0 && px[i] > 0 && px[i - 1] > 0 ? Math.log(px[i] / px[i - 1]) : null);
const inFund = (r, fund = 'TQQQ') => r.held === fund;
// A one-close rule (splitDays has nothing to do with a switch to cash): the holding at a row follows that row's reading.
const followsAll = (log, rule) => log.filter((r, k) => k > 0 && r.reading !== null).every(r => inFund(r) === rule(r));
// At a user's pick with a fund held while out, a switch between two funds rests a close in cash, so the rule is read both
// ways: the rows off it, where the fund held in is not on a row the rule says in, the fund held out not on one it says out,
// or cash lasts more than one close.
const offRule = (log, isIn, IN, OUT) => log.slice(1).filter((r, k) => !(r.held === IN ? isIn(r) : r.held === OUT ? !isIn(r) : r.held === 'CASH' && log[k].held !== 'CASH'));
const ckRuleBothWays = (n, log, isIn, IN, OUT, what) => {
  const wrong = offRule(log, isIn, IN, OUT);
  ck(`#${n}: ${IN} only on rows ${what}, ${OUT} only on the others, cash for one close per switch`, wrong.length === 0, wrong.slice(0, 3).map(r => `${r.date} ${r.held} ${r.reading}`).join('; '));
  ck(`#${n}: both ${IN} and ${OUT} held since 2010`, log.some(r => r.held === IN) && log.some(r => r.held === OUT));
};
const fundsOf = D => [D.fund.toUpperCase(), D.park.toUpperCase()];
{ // #135 downside swing, at its defaults (since 3 December 2026 the user's pick: GLD held on GLD's, TQQQ while out).
  const D = defaultsOf(strategyOf(135)), q = S(D.signal), log = logs[135], W = D.window;
  const ours = i => { let s = 0; for (let k = i - W + 1; k <= i; k++) { const r = logRet(q, k); if (r === null) return null; if (r < 0) s += r * r; } return Math.sqrt(s / W * 252) * 100; };
  ck(`#135: the downside swing of ${D.signal.toUpperCase()} over ${W} days on every row equals the one computed here`, log.every(r => close(r.reading, ours(dates.indexOf(r.date)), 1e-7)));
  ckRuleBothWays(135, log, r => r.reading !== null && r.reading < D.level, ...fundsOf(D), `the swing is under ${D.level}%`);
}
{ // #136 Fed-cycle weeks: known answers around the meeting of 10 December 2025 (trading days 9 Dec to 16 Dec 2025), at
  // the paper's TQQQ and cash (the defaults since the user's pick hold QLD both ways).
  const s = strategyOf(136), D = defaultsOf(s), paper = { fund: 'tqqq', park: 'cash' }, log = run(s, paper).log, at = d => log.find(r => r.date === d);
  if (D.fund === D.park) ck(`#136 at the defaults: ${D.fund.toUpperCase()} on every close, as it is held in and out`, logs[136].every(r => r.held === D.fund.toUpperCase()));
  // 8 December is the 27th trading day after the meeting of 29 October (Thanksgiving closed 27 November): week 5.
  const want = { '2025-12-08': 5, '2025-12-09': 0, '2025-12-10': 0, '2025-12-15': 0, '2025-12-16': 1, '2025-12-22': 1, '2025-12-23': 2 };
  const got = Object.fromEntries(Object.keys(want).map(d => [d, at(d) && at(d).reading]));
  ck('#136: the week around the 10 December 2025 meeting: day before 0, three days after 0, then 1, then 2', Object.keys(want).every(d => got[d] === want[d]), JSON.stringify(got));
  ck('#136: TQQQ exactly in the even weeks', followsAll(log, r => r.reading % 2 === 0));
  const odd = run(s, { ...paper, weeks: 'odd' }).log;
  ck('#136: odd weeks hold TQQQ exactly where even weeks hold cash', odd.every((r, k) => k === 0 || log[k].reading === null || (r.held === 'TQQQ') !== (log[k].held === 'TQQQ')));
}
{ // #137 Fed direction, at its defaults: the rate change and the last move, from the rate series.
  const R = data.shortRate, log = logs[137], P = defaultsOf(strategyOf(137)), D = P.days, STEP = P.step, IN_ON = P.after === 'hike' ? 1 : -1;
  let last = 0; const state = new Map();
  for (let i = 0; i <= B; i++) { const c = i - D >= 0 && isFinite(R[i]) && isFinite(R[i - D]) ? R[i] - R[i - D] : null; if (c !== null && c >= STEP - 1e-9) last = 1; else if (c !== null && c <= -STEP + 1e-9) last = -1; state.set(dates[i], { c, last }); }
  ck(`#137: the ${D}-day rate change on every row equals the one computed here`, log.every(r => close(r.reading, state.get(r.date).c, 1e-9)));
  ckRuleBothWays(137, log, r => state.get(r.date).last === IN_ON, ...fundsOf(P), `the last move of ${STEP} points or more was a ${P.after}`);
}
{ // #138 relative short rate, at its defaults.
  const R = data.shortRate, log = logs[138], P = defaultsOf(strategyOf(138)), W = P.window;
  const ours = i => { let s = 0; for (let k = i - W + 1; k <= i; k++) { if (!isFinite(R[k])) return null; s += R[k]; } return R[i] - s / W; };
  ck(`#138: the rate minus its ${W}-day average on every row equals the one computed here`, log.every(r => close(r.reading, ours(dates.indexOf(r.date)), 1e-7)));
  ckRuleBothWays(138, log, r => r.reading !== null && r.reading < P.level, ...fundsOf(P), `the gap is under ${P.level} points`);
}
{ // #139 turning points, at its defaults (since 12 December 2026 the user's pick): at each check close, the state from
  // the two returns; that state's fund from that close, or from the next one when a switch takes two days.
  const D = defaultsOf(strategyOf(139)), q = S(D.signal), log = logs[139], held = f => f.toUpperCase();
  const FUNDS = { bull: held(D.fundBull), correction: held(D.fundCorrection), rebound: held(D.fundRebound), bear: held(D.fundBear) };
  const ret = (i, L) => q[i] / q[i - L] - 1, up = (i, L) => ret(i, L) > 0;
  const stateAt = i => (up(i, D.slowDays) ? (up(i, D.fastDays) ? 'bull' : 'correction') : (up(i, D.fastDays) ? 'rebound' : 'bear'));
  const lastOf = period => i => period(dates[i + 1]) !== period(dates[i]);
  const isCheck = { day: () => true, week: lastOf(d => Math.floor((Date.parse(d) / 864e5 + 3) / 7)), month: lastOf(d => d.slice(0, 7)) }[D.when];
  let state = null, wrongState = 0, wrongHeld = 0, checks = 0; const seen = new Set();
  for (let i = Math.max(D.slowDays, D.fastDays); i <= B; i++) {
    const before = state;
    if (isCheck(i)) state = stateAt(i);
    const r = i > A ? log[i - A] : null;
    if (!r) continue;
    seen.add(r.held);
    if (isCheck(i)) { checks++; if (r.state !== state) wrongState++; }
    // A two-day switch rests the close of the check in cash.
    const resting = D.splitDays && r.held === 'CASH' && isCheck(i) && FUNDS[state] !== FUNDS[before];
    if (r.held !== FUNDS[state] && !resting) wrongHeld++;
  }
  const funds = [...new Set(Object.values(FUNDS))];
  ck(`#139: the state from ${D.signal.toUpperCase()}'s ${D.slowDays}-day and ${D.fastDays}-day returns at each of ${checks} checks (${D.when}) equals the one computed here`, checks > 0 && wrongState === 0, wrongState + ' wrong');
  ck(`#139: the fund held is the state's on every close${D.splitDays ? ' (a close in cash while a switch is under way)' : ''}`, wrongHeld === 0, wrongHeld + ' wrong');
  ck(`#139: ${funds.join(', ')} all held since 2010`, funds.every(f => seen.has(f)), [...seen].join());
}
// #140 and #142, at their defaults: turbulence from a covariance built here, on 40 rows spread over 2010-2025: the five
// funds' log returns, and the Baa spread's daily change when the credit setting is on.
const turbulenceHere = (D) => {
  const F = ['qqq', 'spy', 'soxx', 'gld', 'brkb'].concat(D.withRates ? ['baaSpread'] : []), W = D.window, n = F.length;
  const x = (k, i) => (F[k] === 'baaSpread' ? S('baaSpread')[i] - S('baaSpread')[i - 1] : logRet(S(F[k]), i));
  const readingsAt = (i) => {
    const mean = F.map((f, k) => { let s = 0; for (let j = i - W; j < i; j++) s += x(k, j); return s / W; });
    const C = F.map((f, a) => F.map((g, b) => { let s = 0; for (let j = i - W; j < i; j++) s += (x(a, j) - mean[a]) * (x(b, j) - mean[b]); return s / (W - 1); }));
    // Inverse by Cholesky: C = L L^T, then solve for d.
    const L = C.map(r => r.map(() => 0));
    for (let a = 0; a < n; a++) for (let b = 0; b <= a; b++) { let s = C[a][b]; for (let k = 0; k < b; k++) s -= L[a][k] * L[b][k]; L[a][b] = a === b ? Math.sqrt(s) : s / L[b][b]; }
    const d = F.map((f, k) => x(k, i) - mean[k]), y = [];
    for (let a = 0; a < n; a++) { let s = d[a]; for (let k = 0; k < a; k++) s -= L[a][k] * y[k]; y.push(s / L[a][a]); }
    return { full: y.reduce((s, v) => s + v * v, 0) / n, diag: d.reduce((s, v, k) => s + v * v / C[k][k], 0) / n };
  };
  return { avg: (i, M, key) => { let s = 0; for (let k = 0; k < M; k++) s += readingsAt(i - k)[key]; return s / M; } };
};
{
  const rows = Array.from({ length: 40 }, (_, k) => A + 30 + Math.floor(k * (B - A - 30) / 40));
  const T = defaultsOf(strategyOf(140)), C = defaultsOf(strategyOf(142)), hereT = turbulenceHere(T), hereC = turbulenceHere(C);
  const what = (D) => `normal from ${D.window} days, ${D.smooth}-day average${D.withRates ? ', with the credit spread' : ''}`;
  const t = logs[140], c = logs[142];
  const offT = rows.filter(i => !close(t[i - A].reading, hereT.avg(i, T.smooth, 'full'), 1e-6));
  const offC = rows.filter(i => !close(c[i - A].reading, hereC.avg(i, C.smooth, 'full') / hereC.avg(i, C.smooth, 'diag'), 1e-6));
  ck(`#140: turbulence (${what(T)}) on 40 rows equals the one computed here`, offT.length === 0, offT.slice(0, 3).map(i => dates[i] + ' ' + t[i - A].reading + ' vs ' + hereT.avg(i, T.smooth, 'full')).join(' | '));
  ck(`#142: correlation surprise (${what(C)}) on 40 rows equals the one computed here`, offC.length === 0, offC.slice(0, 3).map(i => dates[i]).join());
  ckRuleBothWays(140, t, r => r.reading !== null && r.reading < T.level, ...fundsOf(T), `turbulence is under ${T.level}`);
  ckRuleBothWays(142, c, r => r.reading !== null && r.reading < C.level, ...fundsOf(C), `the surprise is under ${C.level}`);
}
{ // #140 and #142 with the credit spread on ("withRates"): a distance and a ratio of two, never under 0. With the Fed's
  // rate in that setting, until 3 December 2026, a window in which the rate never moved read about −1e13 on the next Fed
  // decision (normal from 25 days: 11 November and 20 December 2024, 19 September 2025, 18 September 2026).
  for (const n of [140, 142]) {
    const s = strategyOf(n), bad = [];
    for (const window of [20, 25, 40, 90, 252, 504]) run(s, { withRates: true, window, smooth: 1 }, A, LAST).log.forEach(r => { if (r.reading !== null && !(r.reading >= 0 && r.reading < 1000)) bad.push(`${window} days, ${r.date}: ${r.reading}`); });
    ck(`#${n} with the credit spread, normal from 20 to 504 days: every daily reading since 2010 from 0 to 1,000`, bad.length === 0, bad.slice(0, 3).join('; '));
    ck(`#${n}: the credit setting reads the spread and not the Fed's rate`, settingsOf(s).find(p => p.id === 'withRates').text === 'With the credit spread too: {}.');
  }
}
{ // #141 two-state model: a chance, the holding follows it, and the fit grid does not move with the Entry.
  const log = logs[141], P = defaultsOf(strategyOf(141));
  ck('#141: every reading is a chance between 0 and 1', log.every(r => r.reading === null || (r.reading >= 0 && r.reading <= 1)));
  ckRuleBothWays(141, log, r => r.reading !== null && r.reading > P.level, ...fundsOf(P), `the calm chance is above ${P.level}`);
  ck('#141: calm and stormy both seen since 2010', log.some(r => r.reading > 0.9) && log.some(r => r.reading < 0.1));
}
{ // #143 bubble: the run-up from the prices; out only from a close where the signs hold. At the paper's settings with the
  // level at 50% (where it acts since 2010), then at its defaults.
  const s = strategyOf(143), runUpOf = (P) => { const x = S(P.signal), m = S(P.versus); return i => ((x[i] / x[i - P.lookback] - 1) - (m[i] / m[i - P.lookback] - 1)) * 100; };
  const sdOf = (px) => (i, W) => { const r = []; for (let k = i - W + 1; k <= i; k++) r.push(logRet(px, k)); const mu = r.reduce((a, b) => a + b, 0) / W; return Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / W); };
  // Out from a close where the run-up is over the level, the recent rise over its level, and (when counted) the swings rising.
  const firesFor = (P) => { const x = S(P.signal), runUp = runUpOf(P), sd = sdOf(x);
    return r => { const i = dates.indexOf(r.date); return runUp(i) > P.level && (x[i] / x[i - P.accelDays] - 1) * 100 > P.accelPct && (!P.volUp || sd(i, 63) > sd(i, 252)); }; };
  const outsOf = (log, P) => log.filter((r, k) => k > 0 && r.held === P.park.toUpperCase() && log[k - 1].held === P.fund.toUpperCase());
  const P50 = { ...PAPER_143, level: 50 }, log = run(s, P50).log, runUp = runUpOf(P50), fires = firesFor(P50), outs = outsOf(log, P50);
  ck('#143: the run-up over SPY on every row equals the one computed here (paper, level 50%)', log.every(r => close(r.reading, runUp(dates.indexOf(r.date)), 1e-7)));
  ck(`#143: each of its ${outs.length} moves out comes at a close with all three signs (paper, level 50%)`, outs.length > 0 && outs.every(fires), outs.filter(r => !fires(r)).map(r => r.date).join());
  const y26 = run(s, PAPER_143, B, LAST).log, out26 = y26.find(r => r.held === 'CASH'), back = y26.find((r, k) => k > 0 && r.held === 'TQQQ' && y26[k - 1].held === 'CASH');
  ck('#143: at the paper\'s settings, out on 26 May 2026 and back on 20 November 2026', out26 && out26.date === '2026-05-26' && back && back.date === '2026-11-20', JSON.stringify([out26 && out26.date, back && back.date]));
  const D = defaultsOf(s), logD = logs[143], runUpD = runUpOf(D), firesD = firesFor(D), outsD = outsOf(logD, D);
  ck(`#143 at its defaults: the run-up of ${D.signal.toUpperCase()} over ${D.versus.toUpperCase()}, ${D.lookback} days, on every row equals the one computed here`, logD.every(r => close(r.reading, runUpD(dates.indexOf(r.date)), 1e-7)));
  ck(`#143 at its defaults: each of its ${outsD.length} moves out to ${D.park.toUpperCase()} comes at a close with the run-up over ${D.level}% and the ${D.accelDays}-day rise over ${D.accelPct}%`, outsD.length > 0 && outsD.every(firesD), outsD.filter(r => !firesD(r)).map(r => r.date).join());
}
{ // #144 follow or fade, at its defaults: the signal's swing against its average, and the day's move.
  const D = defaultsOf(strategyOf(144)), q = S(D.signal), log = logs[144], W = D.volDays;
  const vol = i => { const r = []; for (let k = i - W + 1; k <= i; k++) { const v = logRet(q, k); if (v === null) return null; r.push(v); } const mu = r.reduce((a, b) => a + b, 0) / W; return Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / W * 252) * 100; };
  const sample = log.filter((r, k) => k % 37 === 1);
  ck(`#144: the ${W}-day swing of ${D.signal.toUpperCase()} on sampled rows equals the one computed here`, sample.every(r => close(r.reading, vol(dates.indexOf(r.date)), 1e-6)));
  // In or out by the day's move: the swing over its average (r.level) takes the high mode, else the low one; fade is in
  // after a down day, follow after an up day; a flat day keeps what the rule said before.
  let inNow = false; const state = new Map();
  log.forEach((r, k) => { if (k === 0) return; const i = dates.indexOf(r.date), move = q[i] / q[i - 1] - 1;
    if (move !== 0) { const mode = r.reading > r.level ? D.highMode : D.lowMode; inNow = mode === 'fade' ? move < 0 : move > 0; } state.set(r.date, inNow); });
  ckRuleBothWays(144, log, r => state.get(r.date) === true, ...fundsOf(D), `the day and the swing say in (${D.highMode} when high, ${D.lowMode} when low)`);
}

// ---- 5. The Entry moves nothing ----
for (const n of NS) {
  const st = strategyOf(n), from = A + 300, other = run(st, {}, from).log, overlap = logs[n].slice(from - A);
  const diff = other.findIndex((r, k) => r.date !== overlap[k].date || !close(r.reading === undefined ? null : r.reading, overlap[k].reading === undefined ? null : overlap[k].reading, 1e-9));
  ck(`#${n}: the readings from an Entry 300 days later are the same`, diff < 0, diff < 0 ? '' : other[diff].date);
}

// ---- 6. The card figures ----
for (const n of NS) {
  const log = logs[n], card = page.LIBRARY.find(e => e.n === n);
  const y = (Date.parse(log[log.length - 1].date) - Date.parse(log[0].date)) / (365.25 * 864e5), cagr = ((Math.pow(log[log.length - 1].value / log[0].value, 1 / y) - 1) * 100).toFixed(1);
  let pk = 0, f = 0; log.forEach(r => { pk = Math.max(pk, r.value); f = Math.max(f, 1 - r.value / pk); });
  ck(`#${n}: the card's 2010-2025 figures, ${cagr}% a year and ${(f * 100).toFixed(1)}%`, card.reported.includes(`$100K once: ${cagr}% a year, max drawdown ${(f * 100).toFixed(1)}%`), card.reported.slice(0, 200));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library bare research: all checks passed');
process.exit(failures ? 1 : 0);
