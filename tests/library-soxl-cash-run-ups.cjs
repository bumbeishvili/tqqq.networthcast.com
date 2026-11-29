/*
 * Library strategy #111, "Bare SOXL, cash after SPY run-ups": #85 "Bare SOXL, out after SPY run-ups" with only SOXL
 * and cash (the user, 29 November 2026: "I want just cash and soxl buy and out from the next day, no waiting ...
 * create and I'll test"). Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its code is #85's but for its name and four defaults: cash for the fund and for "beats only some", SOXL for
 *      the rest, a switch at one close;
 *   2. on every close since the last close of 2009 it holds SOXL when SPY's close beats neither its close 200 nor 550
 *      trading days back by more than 30%, and cash when it beats one or both, counted here;
 *   3. $100K once, Q1 2010 to Q4 2025: 80.7% a year, max drawdown 73.7%.
 *
 *   node tests/library-soxl-cash-run-ups.cjs
 */
const { CODE, data, strategyOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates, spy } = data, lastOf = y => { let t = -1; dates.forEach((d, i) => { if (d.slice(0, 4) === String(y)) t = i; }); return t; };
const A = lastOf(2009), Z = lastOf(2025), NOW = dates.length - 1;
const mine = strategyOf(111), base = strategyOf(85), D = defaultsOf(mine), B = defaultsOf(base);

// ---- 1. The code ----
{
  const MOVED = { fund: 'cash', park: 'soxl', mixed: 'cash', splitDays: false };
  const changed = Object.keys(D).filter(id => D[id] !== B[id]);
  ck('the defaults are #85\'s but for the fund, "beats only some", the rest and the switch', Object.entries(MOVED).every(([id, v]) => D[id] === v) && changed.every(id => id in MOVED), changed.map(id => `${id} ${B[id]} -> ${D[id]}`).join(', '));
  const strip = t => t.replace(/, default: [^,}]+/g, '');
  ck('the code is #85\'s but for its name and defaults', strip(CODE[111].replace('"Bare SOXL, cash after SPY run-ups"', '"Bare SOXL, out after SPY run-ups"')) === strip(CODE[85]));
}

// ---- 2. Its holding on every close ----
{
  const log = mine.run(data, { ...D, initial: 100000, contributions: {}, startIdx: A, endIdx: NOW, dailyDisplay: true }).log, at = new Map(dates.map((d, i) => [d, i]));
  const off = log.filter(r => { const i = at.get(r.date), beaten = [200, 550].filter(L => spy[i] / spy[i - L] - 1 > 0.30).length; return r.held !== (beaten === 0 ? 'SOXL' : 'CASH'); });
  ck(`SOXL when SPY beats neither past close, cash otherwise: ${log.length - off.length} of ${log.length} closes`, off.length === 0 && log.length > 4000, off.slice(0, 3).map(r => `${r.date} ${r.held}`).join(' | '));
}

// ---- 3. Its figures ----
{
  const log = mine.run(data, { ...D, initial: 100000, contributions: {}, startIdx: A, endIdx: Z, dailyDisplay: true }).log;
  let peak = 0, fall = 0; for (const r of log) { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }
  const yrs = (Date.parse(dates[Z]) - Date.parse(dates[A])) / 864e5 / 365.25, cagr = (Math.pow(log[log.length - 1].value / 1e5, 1 / yrs) - 1) * 100;
  ck(`$100K once, Q1 2010 to Q4 2025: 80.7% a year, max drawdown 73.7%`, cagr.toFixed(1) === '80.7' && (fall * 100).toFixed(1) === '73.7', `${cagr.toFixed(1)}%, ${(fall * 100).toFixed(1)}%`);
}

console.log(failures ? `${failures} failure(s)` : 'library-soxl-cash-run-ups: all checks pass');
process.exitCode = failures ? 1 : 0;
