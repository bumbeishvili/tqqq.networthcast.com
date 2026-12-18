/*
 * "SOXL after no run-up" (withRunUpSoxl in js/strategy-library-code.js), from Bare Run-up switch's strongest state, in
 * #50 "10-25 - TQQQ-QQQ floor turns", #80 "84-25 - TQQQ-QQQ floor turns", #76 "84-25 - SOXL, TQQQ, QQQ" and #74 "10-25 -
 * SOXL, TQQQ, QQQ". The user, 29 November 2026: "If we are integrating it either in 10-25 or 84-25 strategies, their
 * counterparts should also get it", then "override it"; #74 came in off and the user's map pick the same day ("set
 * these two as defaults") turned it on there, read on GLD, and moved #50's reading to SOXL; the 84-25 picks after it
 * ("set these as defaults") read it on QLD (#80) and SSO (#76). Pure Node. Checks, on the
 * repo's own price history:
 *   1. the five settings, last, on, at each strategy's reading: the fund, the level, the two closes back;
 *   2. on against off from the last close of 2009: holdings differ only at closes with no run-up (the fund no more
 *      than the level above both its closes those days back), or, where a switch takes two days (#50, #80), at the closes
 *      after such a close where the two already differed and one of them trades: the legs of a switch under way (SOXL sold to cash when
 *      the run-up comes back; SQQQ bought from the cash of a switch into SOXL), #50 and #80; and SOXL comes only where
 *      off holds TQQQ;
 *   3. $100K once, Q1 2010 to Q4 2025, on and off;
 *   4. a buy of SOXL for no run-up says so; the chart's panel and the log rows carry the readings; off (#53, the 1983
 *      fit), neither.
 *
 *   node tests/library-run-up-soxl.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf, CARD_CASH } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, lastOf = y => { let t = -1; dates.forEach((d, i) => { if (d.slice(0, 4) === String(y)) t = i; }); return t; };
const A = lastOf(2009), Z = lastOf(2025), NOW = dates.length - 1, at = new Map(dates.map((d, i) => [d, i]));
// No run-up at close i for a reading: the fund no more than the level above both its closes those days back.
const notRunUp = ({ fund, level, near, far }) => i => [near, far].every(L => !(data[fund][i] / data[fund][i - L] - 1 > level / 100));
const IDS = ['runUpSoxl', 'runUpSignal', 'runUpLevel', 'runUpNear', 'runUpFar'];
// n: [the reading, on and off: CAGR %, max drawdown %]
const CASES = {
  50: [{ fund: 'soxl', level: 39, near: 52, far: 420 }, '278.1, 35.9', '165.6, 39.9'],   // the user's pick of 3 December 2026 (50 days back before)
  80: [{ fund: 'qld', level: 44.5, near: 175, far: 325 }, '136.9, 47.2', '96.9, 45.2'],   // the user's pick of 3 December 2026 (±78, 63.5%, NFCI 0.15)
  76: [{ fund: 'sso', level: 1, near: 119, far: 175 }, '233.7, 42.6', '197.2, 42.3'],   // the user's pick of 3 December 2026 (126 days back before)
  74: [{ fund: 'gld', level: 28.5, near: 325, far: 528 }, '454.3, 47.2', '356.6, 37.7'],   // 454.4 counted from the first row, after the first buy's cost (the card); the user's pick of 3 December 2026
};
const run = (st, s, a, b) => st.run(data, { ...defaultsOf(st), ...CARD_CASH, ...s, initial: 100000, contributions: {}, startIdx: a, endIdx: b, dailyDisplay: true });
const figures = res => { const log = res.log; let peak = 0, fall = 0; for (const r of log) { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }
  const yrs = (Date.parse(log[log.length - 1].date) - Date.parse(dates[A])) / 864e5 / 365.25; return `${((Math.pow(log[log.length - 1].value / 1e5, 1 / yrs) - 1) * 100).toFixed(1)}, ${(fall * 100).toFixed(1)}`; };

for (const [n, [reading, onFig, offFig]] of Object.entries(CASES)) {
  const cheap = notRunUp(reading);
  const st = strategyOf(+n), D = defaultsOf(st), ids = settingsOf(st).map(p => p.id), tag = `#${n} ${st.name}`;
  // ---- 1. The settings ----
  ck(`${tag}: the five settings, last`, IDS.every(id => ids.includes(id)) && ids.slice(-IDS.length).join() === IDS.join(), ids.slice(-7).join());
  ck(`${tag}: on, at ${reading.fund.toUpperCase()}, ${reading.level}%, ${reading.near} and ${reading.far}`, D.runUpSoxl === true && D.runUpSignal === reading.fund && D.runUpLevel === reading.level && D.runUpNear === reading.near && D.runUpFar === reading.far, JSON.stringify(IDS.map(id => D[id])));
  // ---- 2. On against off ----
  const on = run(st, { runUpSoxl: true }, A, NOW).log, off = run(st, { runUpSoxl: false }, A, NOW).log;
  const outside = [], wrongSoxl = []; let swapped = 0;
  const twoDays = D.splitDays === true; let carried = 0, carriedPrev = false;
  const traded = row => !!row.action && row.action !== 'hold';
  on.forEach((r, k) => { const o = off[k], i = at.get(r.date);
    // Over two days a switch under way at the last close with no run-up finishes at a later one: a chain of closes,
    // each with a trade in one of the two and the two already apart the close before (#80, 22-23 January 2020: SOXL
    // sold to cash as QLD runs up, then SQQQ bought from that cash while off still sells TQQQ).
    const carry = twoDays && k > 0 && on[k - 1].held !== off[k - 1].held && (cheap(at.get(on[k - 1].date)) || carriedPrev) && (traded(r) || traded(o));
    carriedPrev = false;
    if (r.held !== o.held && !cheap(i)) { if (carry) { carried++; carriedPrev = true; } else outside.push(`${r.date} ${o.held}->${r.held}`); }
    if (/SOXL/.test(r.held) && !/SOXL/.test(o.held)) { if (!(cheap(i) && /TQQQ/.test(o.held))) wrongSoxl.push(`${r.date} ${o.held}->${r.held}`); else swapped++; } });
  ck(`${tag}: on and off differ only at closes with no run-up${twoDays ? `, or the closes after, a switch under way (${carried})` : ''}`, on.length === off.length && on.length > 4000 && outside.length === 0 && (twoDays ? carried > 0 : carried === 0), outside.slice(0, 3).join(' | '));
  ck(`${tag}: its SOXL comes only where off holds TQQQ (${swapped} closes)`, wrongSoxl.length === 0 && swapped > 100, wrongSoxl.slice(0, 3).join(' | '));
  // ---- 3. The figures ----
  const fOn = figures(run(st, { runUpSoxl: true }, A, Z)), fOff = figures(run(st, { runUpSoxl: false }, A, Z));
  ck(`${tag}: $100K once, 2010-2025, on ${onFig}, off ${offFig}`, fOn === onFig && fOff === offFig, `on ${fOn}, off ${fOff}`);
}

// ---- 4. What it says, and its readings ----
{
  const st = strategyOf(50), res = run(st, {}, A, NOW), buy = res.log.find(r => /SOXL/.test(r.held) && /SOXL has not run up: /.test(r.note || ''));
  ck('#50: a buy of SOXL for no run-up says so, naming the fund read', !!buy, buy && buy.note);
  const keys = (res.lines || []).filter(l => l.group === 'Run-up').map(l => l.key).join();
  ck('#50: the chart\'s "Run-up" panel', keys === 'ruNear,ruFar,ruLevel', keys);
  const row = res.log[res.log.length - 1], i = at.get(row.date), S = data.soxl;
  ck('#50: the last row\'s readings are SOXL against its closes 52 and 420 back', Math.abs(row.ruNear - (S[i] / S[i - 52] - 1) * 100) < 1e-9 && Math.abs(row.ruFar - (S[i] / S[i - 420] - 1) * 100) < 1e-9 && row.ruLevel === 39, JSON.stringify([row.ruNear, row.ruFar, row.ruLevel]));
  const offSt = strategyOf(53), offRes = run(offSt, {}, A, NOW);
  ck('#53 (off by default): no panel and no readings', defaultsOf(offSt).runUpSoxl === false && !(offRes.lines || []).some(l => l.group === 'Run-up') && offRes.log.every(r => r.ruNear == null), '');
}

console.log(failures ? `${failures} failure(s)` : 'library-run-up-soxl: all checks pass');
process.exitCode = failures ? 1 : 0;
