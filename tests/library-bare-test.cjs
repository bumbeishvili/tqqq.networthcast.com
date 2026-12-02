/*
 * Library entries #84-#107, "Bare test - …": the building blocks of the sheet "TQQQ strategy building blocks (200)"
 * at their textbook settings (the user, 28 November 2026: "lets implement all of them, first call them bare test ...
 * I want whatever can be variable to be variable"; the Bare test section of js/strategy-library-code.js). Pure Node,
 * on the repo's own price history. Checks:
 *   1. each has a card named "Bare test - …", tag bare, runnable; its settings all have options holding the default;
 *      cash interest and trading cost are there and fit: false; a fund held, a fund held while out and one trade per
 *      day are settings wherever the rule has them;
 *   2. each runs Q1 2010 to Q4 2025 at its defaults with a row for every day and trades in it;
 *   3. every setting Fit may move changes the run when moved (in the mode it belongs to): nothing is wired to nothing;
 *   4. each reading, as the log carries it, equals the same number computed here from the prices alone, on every
 *      row of 2010-2025, and the fund held follows the rule on it: a threshold rule holds the fund exactly on the rows
 *      its reading passes the level (a switch at one close so the holding and the reading are read at the same row);
 *      a rule with two levels or a memory switches only on rows its reading allows;
 *   5. the four mixed-fund entries: the vote's share is its votes over the count after a check, the ladder holds the
 *      rung's fund, the rotation holds the leader's fund, CPPI's share is the multiplier times the cushion.
 *
 *   node tests/library-bare-test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { moneyWeightedCAGR } = require('../js/metrics.js');
// The ones the user has fitted on the map of 2010-2025: their picks as defaults, "test" out of the name, the old name
// kept as a former name; the map's measure ($80K and $3K a month) at the pick and at the textbook settings before.
const FITTED = {
  84: { name: 'Bare Return switch', was: 'Time-series momentum', defaults: { fund: 'sqqq', signal: 'brkb', lookback: 38, level: 5.9, hurdle: false, park: 'tqqq', splitDays: true }, map: '85.2%, 69.9%',
    textbook: { fund: 'tqqq', signal: 'qqq', lookback: 252, level: 0, hurdle: false, park: 'cash', splitDays: true }, before: '30.3%, 72.5%' },
  86: { name: 'Bare Risk-adjusted return switch', was: 'Risk-adjusted momentum', defaults: { fund: 'soxs', signal: 'brkb', window: 50, level: 3.2, lessCash: false, park: 'soxl', splitDays: false }, map: '109.1%, 80.4%',
    textbook: { fund: 'tqqq', signal: 'qqq', window: 126, level: 0.5, lessCash: false, park: 'cash' }, before: '26.5%, 70.5%' },
  87: { name: 'Bare Steady-climb switch', was: 'Smooth momentum', defaults: { fund: 'soxs', signal: 'brkb', window: 46, level: 8.5, upShare: 38, park: 'soxl', splitDays: false }, map: '108.5%, 80.4%',
    textbook: { fund: 'tqqq', signal: 'qqq', window: 252, level: 0, upShare: 52, park: 'cash' }, before: '25.1%, 72.5%' },
  88: { name: 'Bare Distance from the high', defaults: { signal: 'qld', outPct: 3.5, window: 2, backPct: 0.1, park: 'soxl' }, map: '75.2%, 56.4%',
    textbook: { signal: 'qqq', outPct: 10, window: 252, backPct: 7, park: 'cash' }, before: '23.8%, 56.8%' },
  89: { name: 'Bare Short-term reversal', defaults: { fund: 'soxl', signal: 'tqqq', days: 4, level: -7.6, park: 'tqqq' }, map: '74.4%, 64.5%',
    textbook: { fund: 'tqqq', signal: 'qqq', days: 5, level: -3, park: 'qqq' }, before: '29.7%, 37.2%' },
  85: { name: 'Bare Run-up switch', was: 'Momentum vote', defaults: { fund: 'tqqq', signal: 'soxx', shortest: 294, longest: 440, count: 2, level: 21.2, when: 'day', park: 'soxl', mixed: 'sqqq', splitDays: false }, map: '97.3%, 64.0%',
    textbook: { fund: 'tqqq', signal: 'qqq', shortest: 63, longest: 252, count: 4, level: 0, when: 'month', park: 'cash', mixed: 'split', splitDays: true }, before: '32.4%, 69.9%' },
  90: { name: 'Bare Volatility switch', defaults: { fund: 'gld', signal: 'gld', window: 320, level: 15.5, park: 'soxl' }, map: '74.5%, 54.3%',
    textbook: { fund: 'tqqq', signal: 'qqq', window: 20, level: 25, park: 'qqq' }, before: '39.5%, 65.9%' },
  91: { name: 'Bare Volatility trend', defaults: { fund: 'soxl', signal: 'brkb', shortDays: 550, longDays: 440, level: 1, park: 'gld', splitDays: true }, map: '89.7%, 63.7%',
    textbook: { fund: 'tqqq', signal: 'qqq', shortDays: 10, longDays: 60, level: 1, park: 'cash', splitDays: true }, before: '31.0%, 71.7%' },
  92: { name: 'Bare Volatility ladder', was: 'Leverage ladder', defaults: { signal: 'soxx', window: 27, level1: 37.8, fundMid: 'soxs', level2: 41, fundHigh: 'soxx', when: 'week' }, map: '86.9%, 51.4%',
    textbook: { signal: 'qqq', window: 20, level1: 20, fundMid: 'qld', level2: 35, fundHigh: 'qqq', when: 'day' }, before: '46.8%, 57.2%' },
  93: { name: 'Bare Drift against drag', defaults: { fund: 'gld', signal: 'qqq', driftDays: 550, lessRate: true, multiple: 3.9, varDays: 460, park: 'soxl', splitDays: false }, map: '92.5%, 72.5%',
    textbook: { fund: 'tqqq', signal: 'qqq', driftDays: 252, lessRate: false, multiple: 2, varDays: 63, park: 'qqq', splitDays: true }, before: '30.3%, 57.0%' },
  94: { name: 'Bare Autocorrelation regime', defaults: { signal: 'qld', window: 16, level: -0.08, park: 'gld' }, map: '67.9%, 48.5%',
    textbook: { signal: 'qqq', window: 126, level: 0, park: 'qqq' }, before: '20.9%, 70.9%' },
  96: { name: 'Bare Credit change', defaults: { fund: 'qld', weeks: 3, rise: 0.06, park: 'soxl' }, map: '52.0%, 54.4%',
    textbook: { fund: 'tqqq', weeks: 8, rise: 0.3, park: 'cash' }, before: '32.7%, 81.5%' },
  97: { name: 'Bare Credit spread', defaults: { fund: 'gld', level: 2.14, park: 'tqqq' }, map: '47.3%, 60.1%',
    textbook: { fund: 'tqqq', level: 3, park: 'cash' }, before: '30.4%, 81.5%' },
  95: { name: 'Bare Four-way rotation', defaults: { lookback: 480, sig1: 'soxx', sig2: 'sso', hold2: 'cash', sig3: 'gld', hold3: 'tqqq', sig4: 'qqq', hold4: 'sqqq', level: 17.2, park: 'soxl', when: 'day', splitDays: false }, map: '94.7%, 46.8%',
    textbook: { lookback: 126, sig1: 'qqq', sig2: 'spy', hold2: 'spxl', sig3: 'soxx', hold3: 'soxl', sig4: 'gld', hold4: 'gld', level: 0, park: 'cash', when: 'month', splitDays: true }, before: '22.4%, 88.8%' },   // hold3 named since the defaults moved it (2 December 2026)
  98: { name: 'Bare Short rate', defaults: { level: 0.2, park: 'gld', splitDays: false }, map: '39.7%, 55.0%',
    textbook: { level: 4, park: 'qld', splitDays: true }, before: '36.0%, 80.6%' },
  99: { name: 'Bare IBS', defaults: { fund: 'soxl', buyAt: 0.208, sellAt: 0.78, park: 'cash', splitDays: false }, map: '87.2%, 61.1%',
    textbook: { fund: 'tqqq', buyAt: 0.2, sellAt: 0.8, park: 'cash', splitDays: true }, before: '51.3%, 42.2%' },   // sellAt named since the defaults moved it (2 December 2026)
  100: { name: 'Bare CPPI', defaults: { fund: 'qqq', multiplier: 8, floor: 86, when: 'day', park: 'soxl', splitDays: true }, map: '40.7%, 36.8%',
    textbook: { fund: 'tqqq', multiplier: 3, floor: 80, when: 'week', park: 'cash', splitDays: true }, before: '14.7%, 20.5%' },
  101: { name: 'Bare ADX', defaults: { fund: 'qld', signal: 'tqqq', days: 5, level: 37, direction: false, park: 'soxl' }, map: '63.4%, 57.9%',
    textbook: { fund: 'tqqq', signal: 'qqq', days: 14, level: 20, direction: true, park: 'cash' }, before: '9.3%, 52.2%' },
  102: { name: 'Bare Efficiency ratio', defaults: { fund: 'soxs', signal: 'brkb', window: 45, level: 0.22, needRise: true, park: 'tqqq' }, map: '96.7%, 73.2%',
    textbook: { fund: 'tqqq', signal: 'qqq', window: 20, level: 0.3, needRise: true, park: 'cash' }, before: '15.2%, 25.3%' },   // fund named since the defaults moved it (2 December 2026)
  103: { name: 'Bare Parabolic SAR', defaults: { signal: 'spy', step: 0.1, cap: 0.46, park: 'soxl' }, map: '75.7%, 65.8%',
    textbook: { signal: 'qqq', step: 0.02, cap: 0.2, park: 'cash' }, before: '25.3%, 60.1%' },
  104: { name: 'Bare Days since the high', defaults: { fund: 'gld', signal: 'spxl', window: 0, age: 85, park: 'tqqq' }, map: '56.5%, 58.2%',
    textbook: { fund: 'tqqq', signal: 'qqq', window: 252, age: 60, park: 'cash' }, before: '29.3%, 69.9%' },
  105: { name: 'Bare Worst day', defaults: { fund: 'tqqq', signal: 'soxl', window: 18, fall: -13, park: 'gld', splitDays: false }, map: '51.3%, 37.1%',
    textbook: { fund: 'tqqq', signal: 'tqqq', window: 20, fall: -10, park: 'cash', splitDays: true }, before: '37.7%, 71.2%' },   // splitDays named since the defaults moved it (3 December 2026)
  106: { name: 'Bare Two-fund ratio switch', was: 'Gold against stocks', defaults: { signal: 'brkb', mode: 'return', riskFund: 'tqqq', window: 46, level: 8.5, park: 'sqqq', splitDays: false }, map: '91.5%, 69.9%',
    textbook: { signal: 'gld', mode: 'ratio', riskFund: 'spy', window: 200, level: 5, park: 'cash', splitDays: true }, before: '5.2%, 74.8%' },   // mode, level and splitDays named since the defaults moved them (3 December 2026)
  107: { name: 'Bare CUSUM', defaults: { signal: 'tqqq', drift: 0.592, threshold: 2, park: 'soxl' }, map: '99.0%, 60.1%',
    textbook: { signal: 'qqq', drift: 0.1, threshold: 5, park: 'cash' }, before: '18.3%, 81.4%' },
};

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};
const NEW = Object.keys(CODE).map(Number).filter(n => n >= 84 && n <= 107).sort((a, b) => a - b);
// Off the catalog (the user, 2026-11-30): Bare Volatility ladder with its middle and high funds the same is this rule.
const HIDDEN = new Set([90]);
const { dates, tqqq: T, qqq: Q, spy: SPY, gld: GLD, soxx: SOXX } = data, at = d => dates.findIndex(x => x >= d);
const A = at('2010-01-04') - 1, END = at('2026-01-01') - 1;
const run = (n, settings = {}) => { const st = strategyOf(n); return st.run(data, { ...defaultsOf(st), ...settings, initial: 100000, contributions: {}, startIdx: A, endIdx: END, dailyDisplay: true }).log; };
const optValue = o => (o && typeof o === 'object' ? o.value : o);
const near = (a, b, tol) => (a === null || a === undefined) && (b === null || b === undefined) ? true : Math.abs(a - b) <= tol;
const TRADES = ['buy', 'sell', 'switch', 'rebalance'];

const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

// ---- 1. Cards and settings ----
ck('24 entries, #84 to #107', NEW.length === 24 && NEW[0] === 84 && NEW[23] === 107, NEW.join());
for (const n of NEW) {
  const st = strategyOf(n), card = page.LIBRARY.find(e => e.n === n), params = settingsOf(st), ids = params.map(p => p.id);
  const fitted = FITTED[n];
  ck(`#${n} has a card "${fitted ? 'Bare …' : 'Bare test - …'}", tag bare, runnable, ${HIDDEN.has(n) ? 'hidden' : 'shown'}`, !!card && card.name === st.name && (fitted ? card.name === fitted.name : /^Bare test - /.test(card.name)) && card.tag === 'bare' && card.runnable === true && !!card.hidden === HIDDEN.has(n), card && card.name);
  ck(`#${n} card: the rules end with the settings sentence${fitted ? '' : ' and the switch rule'}`, !!card && (fitted ? /\n\nAs settings: [^\n]+\.$/ : /\n\nAs settings: .*A switch between two funds sells at one close and buys at the next\.$/).test(card.rules));
  ck(`#${n} card: the note gives its numbers`, !!card && /Q1 2010 to Q4 2025, \$100K once: −?[\d.]+% a year(?: \([\d.]+% before\))?, max drawdown [\d.]+%/.test(card.reported));
  if (fitted) {
    const D0 = defaultsOf(st);
    ck(`#${n} fitted: the defaults are the pick`, Object.keys(fitted.defaults).every(id => D0[id] === fitted.defaults[id]), JSON.stringify(Object.fromEntries(Object.keys(fitted.defaults).map(id => [id, D0[id]]))));
    ck(`#${n} fitted: the old name is a former name of the card and resolves to the entry`, !!card && (card.formerNames || []).includes('Bare test - ' + (fitted.was || fitted.name.slice(5))) && (!fitted.was || (card.formerNames || []).includes('Bare ' + fitted.was)) && CODE.libraryEntryOf(`{\n  name: "Bare test - ${fitted.was || fitted.name.slice(5)}",\n}`) === n);
  }
  const D = defaultsOf(st);
  // A number between two of a setting's options counts: the map can pick one (Bare IBS's buy level 0.208), and the
  // sidebar's dropdown shows it in its place (js/saved-configs.js customParamOptionsWithCurrent).
  const holds = (p, v) => p.options.some(o => optValue(o) === v) || (typeof v === 'number' && (() => {
    const nums = p.options.map(optValue).filter(x => typeof x === 'number');
    return nums.length > 1 && v > Math.min(...nums) && v < Math.max(...nums);
  })());
  const offOptions = params.filter(p => !Array.isArray(p.options) || !holds(p, D[p.id]));
  ck(`#${n} every setting has options holding its default`, offOptions.length === 0, offOptions.map(p => p.id).join());
  const costs = params.filter(p => p.id === 'cashRate' || p.id === 'tradeCost');
  ck(`#${n} has cash interest and trading cost, both fit: false`, costs.length === 2 && costs.every(p => p.fit === false));
  ck(`#${n} has one trade per day as a setting`, ids.includes('splitDays'));
  const funds = params.filter(p => Array.isArray(p.options) && p.options.some(o => optValue(o) === 'tqqq'));
  ck(`#${n} has at least two fund settings`, funds.length >= 2, funds.map(p => p.id).join());
}

// ---- 2. Runs at the defaults ----
const logs = {};
for (const n of NEW) {
  try { logs[n] = run(n); } catch (e) { ck(`#${n} runs at its defaults`, false, e.message); continue; }
  const log = logs[n];
  ck(`#${n} logs a row for every day of 2010-2025`, log.length === END - A + 1, log.length);
  ck(`#${n} trades on those years`, log.filter(r => TRADES.includes(r.action)).length > 0);
}

// ---- 3. Every setting Fit may move changes the run ----
// A setting that acts in one mode is tried in that mode; the way back of #104 shows at a short window.
const CONTEXT = { 87: { level: { needReturn: true } }, 97: { avgDays: { mode: 'average' }, level: { mode: 'level' } }, 98: { months: { mode: 'rise' }, rise: { mode: 'rise' } },
  104: { wayBack: { window: 63, age: 10 } }, 106: { level: { mode: 'return' }, riskFund: { mode: 'ratio' } } };
const shape = log => log.map(r => r.value.toFixed(2) + (r.held || '')).join('|');
for (const n of NEW) {
  if (!logs[n]) continue;
  const st = strategyOf(n), D = defaultsOf(st), dead = [];
  for (const prm of settingsOf(st)) {
    if (prm.fit === false || prm.id === 'splitDays') continue;
    const ctx = (CONTEXT[n] || {})[prm.id] || {};
    const base = shape(Object.keys(ctx).length ? run(n, ctx) : logs[n]);
    const values = prm.options.map(optValue).filter(v => v !== D[prm.id]);
    const pick = typeof D[prm.id] === 'number' && values.every(v => typeof v === 'number') ? values.reduce((b, v) => (Math.abs(v - D[prm.id]) > Math.abs(b - D[prm.id]) ? v : b), values[0]) : values[0];
    let changed = false, error = null;
    try { changed = shape(run(n, { ...ctx, [prm.id]: pick })) !== base; } catch (e) { error = e.message; }
    if (error) dead.push(`${prm.id}=${JSON.stringify(pick)} threw ${error.slice(0, 60)}`);
    else if (!changed) dead.push(`${prm.id}=${JSON.stringify(pick)} changed nothing`);
  }
  ck(`#${n} every setting Fit may move changes the run`, dead.length === 0, dead.join('; '));
}

// ---- 4. The readings against an independent computation, and the holding against the reading ----
const logRet = (px, i) => (px[i] > 0 && px[i - 1] > 0 ? Math.log(px[i] / px[i - 1]) : 0);
const stats = (px, i, W) => { const rs = []; for (let k = i - W + 1; k <= i; k++) rs.push(logRet(px, k)); const m = rs.reduce((s, x) => s + x, 0) / W, v = rs.reduce((s, x) => s + (x - m) * (x - m), 0) / W; let rr = 0; for (let k = i - W + 1; k <= i; k++) rr += logRet(px, k) * logRet(px, k - 1); return { m, v, sd: Math.sqrt(v), rr: rr / W }; };
const simpleRet = (px, i, L) => (px[i] / px[i - L] - 1) * 100;
const rowsOf = (n, settings) => { const log = settings ? run(n, settings) : logs[n]; return log.map(r => ({ r, i: at(r.date) })); };
// A threshold rule: the reading as computed here, and the fund held exactly where the reading passes.
// `same` (optional) replaces the comparison of the logged reading with the independent one.
const threshold = (n, name, readingOf, passes, tol, settings, fund = 'TQQQ', same = null) => {
  if (!logs[n]) return;
  const rows = rowsOf(n, settings), offReading = [], offHeld = [];
  for (const { r, i } of rows) {
    const mine = readingOf(i);
    if (!(same ? same(mine, r.reading) : near(mine, r.reading, tol * Math.max(1, Math.abs(mine || 0))))) offReading.push(`${r.date}: ${r.reading} vs ${mine}`);   // tol is relative to the reading's size, at least 1
    const shouldHold = passes(mine, r.level, i);
    if ((r.held === fund) !== shouldHold) offHeld.push(`${r.date}: ${r.held}, reading ${r.reading} level ${r.level}`);
  }
  ck(`#${n} ${name}: the reading equals the independent one on every row`, offReading.length === 0, offReading.slice(0, 3).join(' | '));
  ck(`#${n} ${name}: ${fund} is held exactly where the reading passes`, offHeld.length === 0, `${offHeld.length} rows: ` + offHeld.slice(0, 3).join(' | '));
};
// A rule with two levels or a memory: the reading as computed here, and each switch where its reading allows it.
const switches = (n, name, readingOf, intoOk, outOk, tol, settings, fund = 'TQQQ') => {
  if (!logs[n]) return;
  const rows = rowsOf(n, settings), offReading = [], offSwitch = [];
  let count = 0;
  for (let k = 0; k < rows.length; k++) {
    const { r, i } = rows[k], mine = readingOf(i);
    if (!near(mine, r.reading, tol * Math.max(1, Math.abs(mine || 0)))) offReading.push(`${r.date}: ${r.reading} vs ${mine}`);
    if (k === 0) continue;
    const was = rows[k - 1].r.held === fund, now = r.held === fund;
    if (was !== now) { count++; if (!(now ? intoOk(mine, r) : outOk(mine, r))) offSwitch.push(`${r.date}: ${now ? 'into' : 'out of'} ${fund} at reading ${r.reading}`); }
  }
  ck(`#${n} ${name}: the reading equals the independent one on every row`, offReading.length === 0, offReading.slice(0, 3).join(' | '));
  ck(`#${n} ${name}: each of the ${count} switches comes where its reading allows`, count > 0 && offSwitch.length === 0, offSwitch.slice(0, 3).join(' | '));
};
const ONE_CLOSE = { splitDays: false };   // a park fund: the switch at one close, so the holding is read on the reading's row
// The pick since 2 December 2026: SQQQ while BRKB's 38-day return is above 5.9%, the short rate not added (the level is
// 5.9 on every row); the switch at one close, so the holding is read on its row.
threshold(84, 'time-series momentum (the pick: SQQQ while BRKB\'s 38-day return is above 5.9%)', i => simpleRet(data.brkb, i, 38), (x, level) => near(level, 5.9, 1e-9) && x > 5.9, 1e-9, ONE_CLOSE, 'SQQQ');
threshold(84, 'time-series momentum (the textbook rule)', i => simpleRet(Q, i, 252), (x, level) => x > level, 1e-9, FITTED[84].textbook);
// The pick: over 2 days, the short rate's average over them taken off each day's return first.
const rateOver = (i, W) => { let s = 0; for (let k = i - W + 1; k <= i; k++) s += isFinite(data.shortRate[k]) ? data.shortRate[k] / 100 / 252 : 0; return s / W; };
// The code takes a window's sums as differences of running sums from 1953. Over two nearly equal returns the
// deviation is close to zero, the reading runs into the thousands and its size keeps few digits (−6,465 against
// −6,459 here on 16 June 2016); only its sign carries over. The level's options run −2 to 4, so a reading under 100
// in size must match to 1e-6 of it, a larger one in sign. The holding check is exact on every row either way.
const sameNearLevels = (mine, theirs) => (mine === null || theirs === null) ? mine === theirs
  : Math.abs(mine) < 100 ? Math.abs(mine - theirs) <= 1e-6 * Math.max(1, Math.abs(mine)) : Math.sign(mine) === Math.sign(theirs);
// The pick since 2 December 2026: SOXS while BRKB's 50-day steadiness is above 3.2, SOXL otherwise, at one close.
threshold(86, 'risk-adjusted momentum (the pick: SOXS while BRKB\'s 50-day steadiness is above 3.2)', i => { const s = stats(data.brkb, i, 50); return s.sd > 0 ? s.m / s.sd * Math.sqrt(252) : null; }, (x, level) => x !== null && x > level, 1e-6, ONE_CLOSE, 'SOXS', sameNearLevels);
// The pick of 1 December 2026, set by hand: TQQQ while SOXX's 28-day steadiness is above −0.9, BRKB otherwise.
threshold(86, 'risk-adjusted momentum (the 1 December pick)', i => { const s = stats(SOXX, i, 28); return s.sd > 0 ? s.m / s.sd * Math.sqrt(252) : null; }, (x, level) => x !== null && x > level, 1e-6, { ...ONE_CLOSE, fund: 'tqqq', signal: 'soxx', window: 28, level: -0.9, park: 'brkb' }, 'TQQQ', sameNearLevels);
// The pick before it (28 November 2026), set by hand: SPXL while SOXX's 2-day ratio less the short rate is above −2.
threshold(86, 'risk-adjusted momentum (the 28 November pick)', i => { const s = stats(SOXX, i, 2); return s.sd > 0 ? (s.m - rateOver(i, 2)) / s.sd * Math.sqrt(252) : null; }, (x, level) => x !== null && x > level, 1e-6, { ...ONE_CLOSE, fund: 'spxl', signal: 'soxx', window: 2, level: -2, lessCash: true, park: 'soxl' }, 'SPXL', sameNearLevels);
threshold(86, 'risk-adjusted momentum (the textbook rule)', i => { const s = stats(Q, i, 126); return s.m / s.sd * Math.sqrt(252); }, (x, level) => x > level, 1e-9, FITTED[86].textbook);
const upShareOf = (px, i, W) => { let up = 0; for (let k = i - W + 1; k <= i; k++) if (px[k] > px[k - 1]) up++; return up / W * 100; };
threshold(87, 'smooth momentum (the pick: SOXS while BRKB\'s 46-day return is above 8.5% with more than 38% up days)', i => upShareOf(data.brkb, i, 46), (x, level, i) => x > level && simpleRet(data.brkb, i, 46) > 8.5, 1e-9, ONE_CLOSE, 'SOXS');
threshold(87, 'smooth momentum (the textbook rule)', i => upShareOf(Q, i, 252), (x, level, i) => x > level && simpleRet(Q, i, 252) > 0, 1e-9, FITTED[87].textbook);
switches(88, 'distance from the high (the pick: out after a QLD close 3.5% under the one before, back within 0.1% of its 2-day high)', i => (1 - data.qld[i] / Math.max(data.qld[i - 1], data.qld[i])) * 100, x => x <= 0.1, x => x > 3.5, 1e-9, ONE_CLOSE);
switches(88, 'distance from the high (the textbook rule)', i => { let m = 0; for (let k = i - 251; k <= i; k++) m = Math.max(m, Q[k]); return (1 - Q[i] / m) * 100; }, x => x <= 7, x => x > 10, 1e-9, FITTED[88].textbook);
threshold(89, 'short-term reversal (the pick: SOXL while TQQQ\'s 4-day return is under −7.6%)', i => simpleRet(T, i, 4), (x, level) => x < level, 1e-9, ONE_CLOSE, 'SOXL');
threshold(89, 'short-term reversal (the textbook rule)', i => simpleRet(Q, i, 5), (x, level) => x < level, 1e-9, { ...FITTED[89].textbook, ...ONE_CLOSE });
threshold(90, 'volatility switch (the pick: GLD while GLD\'s 320-day volatility is under 15.5%)', i => stats(GLD, i, 320).sd * Math.sqrt(252) * 100, (x, level) => x < level, 1e-9, ONE_CLOSE, 'GLD');
threshold(90, 'volatility switch (the textbook rule)', i => stats(Q, i, 20).sd * Math.sqrt(252) * 100, (x, level) => x < level, 1e-9, { ...FITTED[90].textbook, ...ONE_CLOSE });
threshold(91, 'volatility trend (the pick: SOXL while BRKB\'s 550-day volatility is under its 440-day, at one close)', i => stats(data.brkb, i, 550).sd / stats(data.brkb, i, 440).sd, (x, level) => x < level, 1e-9, ONE_CLOSE, 'SOXL');
threshold(91, 'volatility trend (the textbook rule)', i => stats(Q, i, 10).sd / stats(Q, i, 60).sd, (x, level) => x < level, 1e-9, FITTED[91].textbook);
// The pick since 2 December 2026: GLD while QQQ's 550-day drift less the short rate is over 3.9 times its 460-day variance.
threshold(93, 'drift against drag (the pick: GLD while QQQ\'s 550-day drift less the short rate is over 3.9 times its 460-day variance)', i => { const v = stats(Q, i, 460).v; return v > 0 ? (stats(Q, i, 550).m - rateOver(i, 550)) / v : null; }, (x, level) => x !== null && x > level, 1e-6, undefined, 'GLD', sameNearLevels);
threshold(93, 'drift against drag (the textbook rule)', i => stats(Q, i, 252).m / stats(Q, i, 63).v, (x, level) => x > level, 1e-6, { ...FITTED[93].textbook, ...ONE_CLOSE });
threshold(94, 'autocorrelation regime (the pick: TQQQ while QLD\'s 16-day autocorrelation is at or above −0.08)', i => { const s = stats(data.qld, i, 16); return (s.rr - s.m * s.m) / s.v; }, (x, level) => x >= level, 1e-6, ONE_CLOSE);
threshold(94, 'autocorrelation regime (the textbook rule)', i => { const s = stats(Q, i, 126); return (s.rr - s.m * s.m) / s.v; }, (x, level) => x >= level, 1e-9, { ...FITTED[94].textbook, ...ONE_CLOSE });
threshold(96, 'credit change (the pick: QLD unless the NFCI rose more than 0.06 over 3 weeks)', i => data.nfci[i] - data.nfci[i - 15], (x, level) => !(x > level), 1e-9, ONE_CLOSE, 'QLD');
threshold(96, 'credit change (the textbook rule)', i => data.nfci[i] - data.nfci[i - 40], (x, level) => !(x > level), 1e-9, FITTED[96].textbook);
threshold(97, 'credit spread (the pick: GLD unless the Baa spread is above 2.14)', i => data.baaSpread[i], (x, level) => !(x > level), 1e-9, ONE_CLOSE, 'GLD');
threshold(97, 'credit spread (the textbook rule)', i => data.baaSpread[i], (x, level) => !(x > level), 1e-9, FITTED[97].textbook);
threshold(98, 'short rate (the pick: TQQQ while the rate is under 0.2%)', i => data.shortRate[i], (x, level) => x < level, 1e-9);
threshold(98, 'short rate (the textbook rule)', i => data.shortRate[i], (x, level) => x < level, 1e-9, { ...FITTED[98].textbook, ...ONE_CLOSE });
const ibsOf = i => (Q[i] - data.qqqLow[i]) / (data.qqqHigh[i] - data.qqqLow[i]);
switches(99, 'IBS (the pick: SOXL under 0.208, cash over 0.78)', ibsOf, x => x < 0.208, x => x > 0.78, 1e-9, undefined, 'SOXL');
switches(99, 'IBS (the textbook rule)', ibsOf, x => x < 0.2, x => x > 0.8, 1e-9, FITTED[99].textbook);
// ADX, Wilder's, written again here on a fund's closes, highs and lows over N days. One recomputation a row from
// 3,000 bars back is slow for 4,025 rows: a stride of 40 rows and the rows around the switches.
const adxCheck = (name, settings, C, H, L, N, level, direction, fund) => {
  if (!logs[101]) return;
  const adx = (i) => {
    let trS = 0, pS = 0, mS = 0, count = 0, dxSum = 0, dxCount = 0, a = NaN, pdi = NaN, mdi = NaN;
    for (let k = A - 3000; k <= i; k++) {
      const tr = Math.max(H[k] - L[k], Math.abs(H[k] - C[k - 1]), Math.abs(L[k] - C[k - 1])), up = H[k] - H[k - 1], down = L[k - 1] - L[k];
      const pdm = up > down && up > 0 ? up : 0, mdm = down > up && down > 0 ? down : 0;
      if (count < N) { trS += tr; pS += pdm; mS += mdm; count++; } else { trS += tr - trS / N; pS += pdm - pS / N; mS += mdm - mS / N; }
      if (count < N) continue;
      pdi = 100 * pS / trS; mdi = 100 * mS / trS; const dx = pdi + mdi > 0 ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0;
      if (dxCount < N) { dxSum += dx; dxCount++; if (dxCount === N) a = dxSum / N; } else a = (a * (N - 1) + dx) / N;
    }
    return { a, pdi, mdi };
  };
  const rows = rowsOf(101, settings), picked = rows.filter((x, k) => k % 40 === 0 || (k > 0 && rows[k - 1].r.held !== x.r.held)), off = [];
  for (const { r, i } of picked) { const m = adx(i); if (!near(m.a, r.reading, 1e-6 * Math.max(1, m.a)) || (r.held === fund) !== (m.a > level && (!direction || m.pdi > m.mdi))) off.push(`${r.date}: ${r.reading} vs ${m.a.toFixed(4)}, held ${r.held}`); }
  ck(`#101 ADX (${name}): on ${picked.length} rows the reading and the holding match Wilder's recomputed here`, off.length === 0, off.slice(0, 3).join(' | '));
};
adxCheck('the pick: QLD while TQQQ\'s ADX(5) is above 37, either way', ONE_CLOSE, T, data.tqqqHigh, data.tqqqLow, 5, 37, false, 'QLD');
adxCheck('the textbook rule', FITTED[101].textbook, Q, data.qqqHigh, data.qqqLow, 14, 20, true, 'TQQQ');
const efficiencyOf = (px, W) => i => { let path = 0; for (let k = i - W + 1; k <= i; k++) path += Math.abs(px[k] - px[k - 1]); return Math.abs(px[i] - px[i - W]) / path; };
threshold(102, 'efficiency ratio (the pick: SOXS while BRKB\'s 45-day ratio is above 0.22 and it is up)', efficiencyOf(data.brkb, 45), (x, level, i) => x > level && data.brkb[i] > data.brkb[i - 45], 1e-9, ONE_CLOSE, 'SOXS');
threshold(102, 'efficiency ratio (the textbook rule)', efficiencyOf(Q, 20), (x, level, i) => x > level && Q[i] > Q[i - 20], 1e-9, FITTED[102].textbook);
// The SAR: TQQQ is held while the price is at or above it and out while at or below (a switch at one close, so the
// holding is read on the reading's row). A close exactly on the SAR crosses nothing, so either holding can stand there
// (SPY on 13 February 2012 at the pick's settings).
const sarCheck = (name, settings) => {
  if (!logs[103]) return;
  const off = rowsOf(103, { ...settings, ...ONE_CLOSE }).filter(({ r }) => (r.held === 'TQQQ' ? r.reading < 0 : r.reading > 0));
  ck(`#103 parabolic SAR (${name}): TQQQ is held while the price is at or above its SAR, out while at or below`, off.length === 0, off.slice(0, 3).map(({ r }) => r.date + ' ' + r.held + ' ' + r.reading).join(' | '));
};
sarCheck('the pick: SPY, step 0.1, cap 0.46', undefined);
sarCheck('the textbook rule', FITTED[103].textbook);
// Two equal closes (QQQ on 4 and 5 January 2010): the later one is the high, so the count starts again there.
const daysSinceHigh = (px, W) => i => { let m = 0, atK = i; for (let k = i - W + 1; k <= i; k++) if (px[k] >= m) { m = px[k]; atK = k; } return i - atK; };
// Window 0, all the closes so far: the days since the latest close at the running high from the data's first close.
const daysSinceAllTimeHigh = (px) => { const at = new Int32Array(px.length); let m = 0, k = -1; for (let i = 0; i < px.length; i++) { if (px[i] > 0 && px[i] >= m) { m = px[i]; k = i; } at[i] = k; } return i => i - at[i]; };
switches(104, 'days since the high (the pick: GLD while SPXL\'s all-time high is at most 85 days old)', daysSinceAllTimeHigh(data.spxl), x => x === 0, x => x > 85, 0, ONE_CLOSE, 'GLD');
switches(104, 'days since the high (the textbook rule)', daysSinceHigh(Q, 252), x => x === 0, x => x > 60, 0, FITTED[104].textbook);
const worstDayOf = (px, W) => i => { let w = Infinity; for (let k = i - W + 1; k <= i; k++) w = Math.min(w, (px[k] / px[k - 1] - 1) * 100); return w; };
threshold(105, 'worst day (the pick: TQQQ unless SOXL fell more than 13% in the last 18 days)', worstDayOf(data.soxl, 18), (x, level) => !(x < level), 1e-9, ONE_CLOSE, 'TQQQ');
threshold(105, 'worst day (the textbook rule)', worstDayOf(T, 20), (x, level) => !(x < level), 1e-9, FITTED[105].textbook);
const ratioOverAverage = (safe, risk, W) => i => { let s = 0; for (let k = i - W + 1; k <= i; k++) s += safe[k] / risk[k]; return ((safe[i] / risk[i]) / (s / W) - 1) * 100; };
threshold(106, 'two-fund switch (the pick: TQQQ unless BRKB\'s 46-day return is above 8.5%)', i => simpleRet(data.brkb, i, 46), (x, level) => !(x > level), 1e-9, ONE_CLOSE);
threshold(106, 'gold against stocks (the textbook rule)', ratioOverAverage(GLD, SPY, 200), (x, level) => !(x > level), 1e-9, FITTED[106].textbook);
// CUSUM, run again here from the first row of the data, on a fund's daily returns with a drift and an alarm level
// (a switch at one close, so the holding is read on the walk's row).
const cusumCheck = (name, settings, px, K, H) => {
  if (!logs[107]) return;
  const state = new Map(); let isIn = true, down = 0, up = 0;
  for (let i = 0; i <= END; i++) { const r = i > 0 && px[i] > 0 && px[i - 1] > 0 ? (px[i] / px[i - 1] - 1) * 100 : 0; down = Math.max(0, down - r - K); up = Math.max(0, up + r - K); if (isIn && down > H) { isIn = false; down = 0; up = 0; } else if (!isIn && up > H) { isIn = true; down = 0; up = 0; } state.set(i, { isIn, sum: isIn ? -down : up }); }
  const off = rowsOf(107, { ...settings, ...ONE_CLOSE }).filter(({ r, i }) => (r.held === 'TQQQ') !== state.get(i).isIn || !near(state.get(i).sum, r.reading, 1e-9));
  ck(`#107 CUSUM (${name}): the sums and the holding match the same walk written again here`, off.length === 0, off.slice(0, 3).map(({ r }) => r.date + ' ' + r.held + ' ' + r.reading).join(' | '));
};
cusumCheck('the pick: TQQQ, drift 0.592%, alarm 2%', undefined, T, 0.592, 2);
cusumCheck('the textbook rule', FITTED[107].textbook, Q, 0.1, 5);

// ---- 5. The mixed-fund entries ----
const monthEnd = i => dates[i + 1].slice(0, 7) !== dates[i].slice(0, 7);
// The vote: at each check the votes are the count of lookbacks up more than the level, counted here, and the fund's
// share is the votes over the count; with `mixed` a holding (cash, or a fund: the pick holds SQQQ since 29 November
// 2026), some but not all votes hold that alone.
const voteCheck = (name, settings, px, lookbacks, level, isCheck, mixed = 'split') => {
  if (!logs[85]) return;
  const off = [];
  for (const { r, i } of rowsOf(85, settings)) {
    if (!isCheck(i)) continue;
    let v = 0; for (const L of lookbacks) if (px[i] / px[i - L] - 1 > level) v++;
    const some = mixed !== 'split' && v > 0 && v < lookbacks.length, share = some ? 0 : v / lookbacks.length * 100;
    if (r.votes !== v || !near(r.share, share, 0.1) || (some && r.held !== mixed.toUpperCase())) off.push(`${r.date}: votes ${r.votes} (${v}), share ${r.share && r.share.toFixed(2)}, held ${r.held}`);
  }
  ck(`#85 momentum vote (${name}): at each check the votes are the independent count and the share is the votes over the count`, off.length === 0, off.slice(0, 3).join(' | '));
};
voteCheck('the pick: TQQQ by SOXX up more than 21.2% over 294 and 440 days, SQQQ when only one, every close', undefined, data.soxx, [294, 440], 0.212, () => true, 'sqqq');
voteCheck('the textbook rule', FITTED[85].textbook, Q, [63, 126, 189, 252], 0, monthEnd);
// The ladder, at one close: the fund of the rung the volatility sat in at the last check at or before the row.
const ladderCheck = (name, settings, px, W, L1, L2, funds, isCheck) => {
  if (!logs[92]) return;
  const off = rowsOf(92, { ...settings, ...ONE_CLOSE }).filter(({ r, i }) => {
    let j = i; while (!isCheck(j)) j--;
    const v = stats(px, j, W).sd * Math.sqrt(252) * 100;
    return r.held !== (v < L1 ? funds[0] : v > L2 ? funds[2] : funds[1]);
  });
  ck(`#92 leverage ladder (${name}): the fund held is the rung's of the last check on every row`, off.length === 0, off.slice(0, 3).map(({ r }) => r.date + ' ' + r.held).join(' | '));
};
const weekOf = d => Math.floor((Date.parse(d) / 86400000 + 3) / 7);
ladderCheck('the pick: SOXX\'s 27-day volatility each week, TQQQ / SOXS / SOXX at 37.8% and 41%', undefined, SOXX, 27, 37.8, 41, ['TQQQ', 'SOXS', 'SOXX'], i => weekOf(dates[i + 1]) !== weekOf(dates[i]));
ladderCheck('the textbook rule', FITTED[92].textbook, Q, 20, 20, 35, ['TQQQ', 'QLD', 'QQQ'], () => true);
// The rotation, at one close: on every row the fund of the leader at the last check at or before it (the slot's
// fund when the leader is up more than the level, the park otherwise), and on a check's own row its leader.
const rotationCheck = (name, settings, slots, L, level, park, isCheck) => {
  if (!logs[95]) return;
  const off = [];
  for (const { r, i } of rowsOf(95, { ...settings, ...ONE_CLOSE })) {
    let j = i; while (!isCheck(j)) j--;
    const lead = slots.map(([px, sig, hold]) => ({ sig, hold, ret: px[j] / px[j - L] - 1 })).reduce((best, s) => (s.ret > best.ret ? s : best));
    const fund = lead.ret > level ? lead.hold : park;
    if (r.held !== fund || (j === i && r.leader !== lead.sig)) off.push(`${r.date}: leader ${r.leader} (${lead.sig}), held ${r.held} (${fund})`);
  }
  ck(`#95 four-way rotation (${name}): the leader and the fund held are the independent ones on every row`, off.length === 0, off.slice(0, 3).join(' | '));
};
rotationCheck('the pick: SOXX/SSO/GLD/QQQ over 480 days at every close, up 17.2% or SOXL', undefined,
  [[SOXX, 'SOXX', 'TQQQ'], [data.sso, 'SSO', 'CASH'], [GLD, 'GLD', 'TQQQ'], [Q, 'QQQ', 'SQQQ']], 480, 0.172, 'SOXL', () => true);
rotationCheck('the textbook rule', FITTED[95].textbook,
  [[Q, 'QQQ', 'TQQQ'], [SPY, 'SPY', 'SPXL'], [SOXX, 'SOXX', 'SOXL'], [GLD, 'GLD', 'GLD']], 126, 0, 'CASH', monthEnd);
// CPPI: after each reset (a week's last close, or every close) the fund's share is the multiplier times the money
// above the floor over the value, the floor its share of the peak. The account's value is read before the day's trade, so the peak is the logged value plus that
// day's fee.
const cppiCheck = (name, settings, multiplier, floorShare, everyClose = false) => {
  if (!logs[100]) return;
  const off = [];
  let peak = 0;
  for (const { r, i } of rowsOf(100, settings)) {
    peak = Math.max(peak, r.value + (r.fee || 0));
    const floor = floorShare * peak, e = r.value > 0 ? Math.max(0, Math.min(1, multiplier * (r.value - floor) / r.value)) * 100 : 0;
    if (!near(r.floorValue, floor, 1e-6 * Math.max(1, floor))) off.push(`${r.date}: floor ${r.floorValue} (${floor})`);
    else if ((everyClose || weekOf(dates[i + 1]) !== weekOf(dates[i])) && !near(r.share, e, 0.5)) off.push(`${r.date}: share ${r.share.toFixed(2)} (${e.toFixed(2)})`);
  }
  ck(`#100 CPPI (${name}): the floor and the share after each ${everyClose ? 'close' : 'week\'s last close'} are the independent ones`, off.length === 0, off.slice(0, 3).join(' | '));
};
cppiCheck('the pick: QQQ at 8 × (account − floor), the floor 86% of the peak, every close, the rest in SOXL (at one close)', ONE_CLOSE, 8, 0.86, true);
// The pick before it (29 November 2026), set by hand.
const PICK_29_NOVEMBER = { fund: 'tqqq', multiplier: 5.75, floor: 64, when: 'week', park: 'sqqq', splitDays: false };
cppiCheck('the 29 November pick: 5.75 × (account − floor), the floor 64% of the peak, the rest in SQQQ', PICK_29_NOVEMBER, 5.75, 0.64);
cppiCheck('the textbook rule', FITTED[100].textbook, 3, 0.8);
// The 29 November pick's trap, as the card says: with $100K once it falls under its floor for good on 13 September 2010
// and holds only SQQQ from the 17th, the week's reset, to the end.
if (logs[100]) {
  const log = run(100, PICK_29_NOVEMBER), lastAbove = log.map(r => r.value >= r.floorValue).lastIndexOf(true);
  const sqqqFrom = log.findIndex((r, k) => k > lastAbove && r.held === 'SQQQ');
  ck('#100 CPPI (the 29 November pick): $100K once falls under its floor for good on 13 September 2010 and holds only SQQQ from the 17th',
    lastAbove >= 0 && log[lastAbove + 1].date === '2010-09-13' && sqqqFrom >= 0 && log[sqqqFrom].date === '2010-09-17' && log.slice(sqqqFrom).every(r => r.held === 'SQQQ'),
    `under from ${log[lastAbove + 1] && log[lastAbove + 1].date}, SQQQ only from ${sqqqFrom >= 0 && log[sqqqFrom].date}`);
  // The pick, as its card says: QQQ is at most all of it (8 × 14% at a new high is over 100%), and at or under the floor
  // it is all SOXL.
  const pick = logs[100], top = Math.max(...pick.map(r => r.share)), under = pick.filter(r => r.value + (r.fee || 0) <= r.floorValue);
  ck('#100 CPPI (the pick): QQQ at most 100% of the account, all SOXL on each of the closes at or under the floor (the value before the day\'s fee), 93 of them',
    near(top, 100, 0.05) && under.length === 93 && under.every(r => r.share === 0 && r.held === 'SOXL'), `top ${top}, ${under.length} under, ${under.filter(r => r.share !== 0 || r.held !== 'SOXL').length} not all SOXL`);
}

// ---- 6. The fitted ones against the map's measure: $80K and $3K a month, Q1 2010 to Q4 2025, at the pick and before ----
{
  const firstCloses = Object.fromEntries(dates.slice(A + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, 3000]));
  const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);
  const years = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
  const fallOf = log => { let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }); return fall; };
  const mapRate = (n, settings) => {
    const st = strategyOf(n), log = st.run(data, { ...defaultsOf(st), ...settings, initial: 80000, contributions: firstCloses, startIdx: A, endIdx: END, dailyDisplay: true }).log;
    const rate = moneyWeightedCAGR(80000, 3000, 0, dates[A], dates[END], years(dates[A], dates[END]), log[log.length - 1].value, monthEnds, 80000 + 3000 * Object.keys(firstCloses).length);
    return `${rate.toFixed(1)}%, ${(fallOf(log) * 100).toFixed(1)}%`;
  };
  for (const [n, f] of Object.entries(FITTED)) {
    ck(`#${n} fitted: $80K and $3K a month at the pick: ${f.map}`, mapRate(+n, {}) === f.map, mapRate(+n, {}));
    ck(`#${n} fitted: and at the textbook settings: ${f.before}`, mapRate(+n, f.textbook) === f.before, mapRate(+n, f.textbook));
  }
}

console.log(failures ? `${failures} failure(s)` : 'library-bare-test: all checks pass');
process.exit(failures ? 1 : 0);
