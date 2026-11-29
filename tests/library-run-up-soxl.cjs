/*
 * "SOXL while semis are cheap" (withRunUpSoxl in js/strategy-library-code.js), from Bare Run-up switch's strongest
 * state, in #50 "10-25 - TQQQ-QQQ floor turns", #80 "84-25 - TQQQ-QQQ floor turns", #76 "84-25 - SOXL, TQQQ, QQQ" (on)
 * and #74 "10-25 - SOXL, TQQQ, QQQ" (off: it lost there). The user, 29 November 2026: "If we are integrating it either in
 * 10-25 or 84-25 strategies, their counterparts should also get it", then "override it". Pure Node. Checks, on the
 * repo's own price history:
 *   1. the five settings, last, at SOXX, 21.5%, 294 and 440 trading days back; on in three, off in #74;
 *   2. on against off from the last close of 2009: holdings differ only at cheap closes (SOXX no more than 21.5% above
 *      both its closes 294 and 440 trading days back), and SOXL comes only where off holds TQQQ;
 *   3. $100K once, Q1 2010 to Q4 2025, on and off;
 *   4. a buy of SOXL for the cheap semis says so; the chart's panel and the log rows carry the readings.
 *
 *   node tests/library-run-up-soxl.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates, soxx } = data, lastOf = y => { let t = -1; dates.forEach((d, i) => { if (d.slice(0, 4) === String(y)) t = i; }); return t; };
const A = lastOf(2009), Z = lastOf(2025), NOW = dates.length - 1, at = new Map(dates.map((d, i) => [d, i]));
const cheap = i => [294, 440].every(L => !(soxx[i] / soxx[i - L] - 1 > 0.215));
const IDS = ['runUpSoxl', 'runUpSignal', 'runUpLevel', 'runUpNear', 'runUpFar'];
// n: [default on, on and off: CAGR %, max drawdown %]
const CASES = { 50: [true, '211.3, 41.3', '170.4, 41.2'], 80: [true, '133.9, 43.2', '109.9, 43.1'], 76: [true, '198.6, 51.2', '170.7, 51.2'], 74: [false, '374.3, 41.4', '383.3, 39.9'] };
const run = (st, s, a, b) => st.run(data, { ...defaultsOf(st), ...s, initial: 100000, contributions: {}, startIdx: a, endIdx: b, dailyDisplay: true });
const figures = res => { const log = res.log; let peak = 0, fall = 0; for (const r of log) { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }
  const yrs = (Date.parse(log[log.length - 1].date) - Date.parse(dates[A])) / 864e5 / 365.25; return `${((Math.pow(log[log.length - 1].value / 1e5, 1 / yrs) - 1) * 100).toFixed(1)}, ${(fall * 100).toFixed(1)}`; };

for (const [n, [isOn, onFig, offFig]] of Object.entries(CASES)) {
  const st = strategyOf(+n), D = defaultsOf(st), ids = settingsOf(st).map(p => p.id), tag = `#${n} ${st.name}`;
  // ---- 1. The settings ----
  ck(`${tag}: the five settings, last`, IDS.every(id => ids.includes(id)) && ids.slice(-IDS.length).join() === IDS.join(), ids.slice(-7).join());
  ck(`${tag}: ${isOn ? 'on' : 'off'}, at SOXX, 21.5%, 294 and 440`, D.runUpSoxl === isOn && D.runUpSignal === 'soxx' && D.runUpLevel === 21.5 && D.runUpNear === 294 && D.runUpFar === 440, JSON.stringify(IDS.map(id => D[id])));
  // ---- 2. On against off ----
  const on = run(st, { runUpSoxl: true }, A, NOW).log, off = run(st, { runUpSoxl: false }, A, NOW).log;
  const outside = [], wrongSoxl = []; let swapped = 0;
  on.forEach((r, k) => { const o = off[k], i = at.get(r.date);
    if (r.held !== o.held && !cheap(i)) outside.push(`${r.date} ${o.held}->${r.held}`);
    if (/SOXL/.test(r.held) && !/SOXL/.test(o.held)) { if (!(cheap(i) && /TQQQ/.test(o.held))) wrongSoxl.push(`${r.date} ${o.held}->${r.held}`); else swapped++; } });
  ck(`${tag}: on and off differ only at cheap closes`, on.length === off.length && on.length > 4000 && outside.length === 0, outside.slice(0, 3).join(' | '));
  ck(`${tag}: its SOXL comes only where off holds TQQQ (${swapped} closes)`, wrongSoxl.length === 0 && swapped > 100, wrongSoxl.slice(0, 3).join(' | '));
  // ---- 3. The figures ----
  const fOn = figures(run(st, { runUpSoxl: true }, A, Z)), fOff = figures(run(st, { runUpSoxl: false }, A, Z));
  ck(`${tag}: $100K once, 2010-2025, on ${onFig}, off ${offFig}`, fOn === onFig && fOff === offFig, `on ${fOn}, off ${fOff}`);
}

// ---- 4. What it says, and its readings ----
{
  const st = strategyOf(50), res = run(st, {}, A, NOW), buy = res.log.find(r => /SOXL/.test(r.held) && /semis are cheap/.test(r.note || ''));
  ck('#50: a buy of SOXL for the cheap semis says so', !!buy, buy && buy.note);
  const keys = (res.lines || []).filter(l => l.group === 'Semis run-up').map(l => l.key).join();
  ck('#50: the chart\'s "Semis run-up" panel', keys === 'ruNear,ruFar,ruLevel', keys);
  const row = res.log[res.log.length - 1], i = at.get(row.date);
  ck('#50: the last row\'s readings are SOXX against its closes 294 and 440 back', Math.abs(row.ruNear - (soxx[i] / soxx[i - 294] - 1) * 100) < 1e-9 && Math.abs(row.ruFar - (soxx[i] / soxx[i - 440] - 1) * 100) < 1e-9 && row.ruLevel === 21.5, JSON.stringify([row.ruNear, row.ruFar, row.ruLevel]));
  const offRes = run(strategyOf(74), {}, A, NOW);
  ck('#74 (off): no panel and no readings', !(offRes.lines || []).some(l => l.group === 'Semis run-up') && offRes.log.every(r => r.ruNear == null), '');
}

console.log(failures ? `${failures} failure(s)` : 'library-run-up-soxl: all checks pass');
process.exitCode = failures ? 1 : 0;
