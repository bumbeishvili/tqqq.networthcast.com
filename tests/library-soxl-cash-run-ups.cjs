/*
 * Library strategy #111, "Bare SOXL, cash after SPY run-ups": #85 "Bare Run-up switch" (was "Bare SOXL, out after SPY run-ups") with only SOXL
 * and cash (the user, 29 November 2026: "I want just cash and soxl buy and out from the next day, no waiting ...
 * create and I'll test"). Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its code is #85's but for its name and four defaults: cash for the fund and for "beats only some", SOXL for
 *      the rest, a switch at one close;
 *   2. on every close since the last close of 2009 it holds SOXL when SPY's close beats neither its close 200 nor 550
 *      trading days back by more than 30%, and cash when it beats one or both, counted here;
 *   3. $100K once, Q1 2010 to Q4 2025: 80.7% a year, max drawdown 73.7%;
 *   4. #112 "Bare SOXL for a day after SPY run-ups": the same code at one more default (SOXL one close after each switch
 *      into it), its holding on every close against the switches counted here, at 1 close and up to 5, and its figures.
 *
 *   node tests/library-soxl-cash-run-ups.cjs
 */
const { CODE, data, strategyOf, defaultsOf, CARD_TERMS } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates, spy } = data, lastOf = y => { let t = -1; dates.forEach((d, i) => { if (d.slice(0, 4) === String(y)) t = i; }); return t; };
const A = lastOf(2009), Z = lastOf(2025), NOW = dates.length - 1;
const mine = strategyOf(111), base = strategyOf(85), D = { ...defaultsOf(mine), ...CARD_TERMS }, B = { ...defaultsOf(base), ...CARD_TERMS };

// ---- 1. The code ----
{
  // #85 moved to a new pick later that day; #111 keeps the settings it was made at (SPY_RUN_UPS_PINNED).
  const MOVED = { fund: 'cash', park: 'soxl', mixed: 'cash', splitDays: false, signal: 'spy', count: 2, shortest: 200, longest: 550, level: 30, when: 'day' };
  const changed = Object.keys(D).filter(id => D[id] !== B[id]);
  ck('the defaults are its own: SPY against 200 and 550 days back at 30%, cash for the fund and "beats only some", SOXL for the rest', Object.entries(MOVED).every(([id, v]) => D[id] === v) && changed.every(id => id in MOVED), changed.map(id => `${id} ${B[id]} -> ${D[id]}`).join(', '));
  const strip = t => t.replace(/, default: [^,}]+/g, '');
  ck('the code is #85\'s but for its name and defaults', strip(CODE[111].replace('"Bare SOXL, cash after SPY run-ups"', '"Bare Run-up switch"')) === strip(CODE[85]));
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

// ---- 4. #112: SOXL only one close after each switch into it ----
{
  const day = strategyOf(112), DD = { ...defaultsOf(day), ...CARD_TERMS };
  const changed = Object.keys(DD).filter(id => DD[id] !== D[id]);
  ck('#112: #111\'s defaults but for holding SOXL one close', DD.parkCloses === 1 && changed.join() === 'parkCloses', changed.join());
  const strip = t => t.replace(/, default: [^,}]+/g, '');
  ck('#112: the code is #85\'s but for its name and defaults', strip(CODE[112].replace('"Bare SOXL for a day after SPY run-ups"', '"Bare Run-up switch"')) === strip(CODE[85]));
  const at = new Map(dates.map((d, i) => [d, i])), beaten = i => [200, 550].filter(L => spy[i] / spy[i - L] - 1 > 0.30).length;
  for (const N of [1, 5]) {
    // SOXL from each close where the count falls to none, for N closes at most: a close above again ends it first.
    const log = day.run(data, { ...DD, parkCloses: N, initial: 100000, contributions: {}, startIdx: A, endIdx: NOW, dailyDisplay: true }).log;
    let left = 0; const off = [];
    for (const r of log) { const i = at.get(r.date); if (beaten(i) > 0) left = 0; if (beaten(i) === 0 && beaten(i - 1) > 0) left = N; if (r.held !== (left > 0 ? 'SOXL' : 'CASH')) off.push(`${r.date} ${r.held}`); if (left > 0) left--; }
    ck(`#112 at ${N} close(s): SOXL only after a switch, as counted here, on ${log.length - off.length} of ${log.length} closes`, off.length === 0 && log.length > 4000, off.slice(0, 3).join(' | '));
  }
  const log = day.run(data, { ...DD, initial: 100000, contributions: {}, startIdx: A, endIdx: Z, dailyDisplay: true }).log;
  let peak = 0, fall = 0; for (const r of log) { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }
  const yrs = (Date.parse(dates[Z]) - Date.parse(dates[A])) / 864e5 / 365.25, cagr = (Math.pow(log[log.length - 1].value / 1e5, 1 / yrs) - 1) * 100;
  ck('#112: $100K once, Q1 2010 to Q4 2025: 7.9% a year, max drawdown 28.7%', cagr.toFixed(1) === '7.9' && (fall * 100).toFixed(1) === '28.7', `${cagr.toFixed(1)}%, ${(fall * 100).toFixed(1)}%`);
}

console.log(failures ? `${failures} failure(s)` : 'library-soxl-cash-run-ups: all checks pass');
process.exitCode = failures ? 1 : 0;
