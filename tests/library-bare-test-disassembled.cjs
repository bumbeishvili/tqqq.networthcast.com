/*
 * Library entries #272-#275 "Bare test - …" (the user, 12 December 2026: "let's explore all strategies we have, check
 * if they can be dissasembled into bare strategies and lets try to disassemble and include as bare test strategies in
 * our library, don't forget to name bare test to them"): the four rules of the larger strategies that trade alone and
 * had no bare form. #272 Trend band (the bands and closes in a row of #8, #13 and the SMA engine, the check days of #1
 * and #18), #273 Lagging fund (Min's rule), #274 Fixed mix (a split set back on a schedule), #275 Growth target (9sig
 * without its rails). All four are fitted since 12 December 2026 (the user's map picks, "set this as default", "remove
 * test from name"): "Bare Trend band", "Bare Lagging fund", "Bare Fixed mix" and "Bare Growth target", their defaults
 * moved from the start settings.
 * Pure Node, on the repo's own price history.
 * Checks:
 *   1. each card: "Bare test - <name>" ("Bare <name>" once fitted, the test name kept as a former name), tag bare,
 *      runnable, shown, the code under the same name; a fitted card's rules say its defaults;
 *   2. each entry's settings, its defaults among their options, cash interest and trading cost left to the user;
 *   3. each card's numbers: $100K once Q1 2010 to Q4 2025 (a year, max drawdown, trades, what it held), 2026 to the
 *      close the card names, and the figures of the other run its last sentence quotes; a fitted card's, with the start
 *      settings' in brackets;
 *   4. what each close holds, worked out here from the prices alone (#272, #273; at the pick and the start settings),
 *      and the account's value (#274);
 *   5. the hosts, from #272's start settings: #272 is #10, #1 and #18 with no band, #8 and #13 with theirs; #275 is #42 with its rails off, row
 *      for row, and takes no rail setting;
 *   6. every setting but the costs changes the run when moved to some other option;
 *   7. a choice an entry lacks stops the run, naming the setting.
 *
 *   node tests/library-bare-test-disassembled.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf, CARD_TERMS } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d), T = dates.length;
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = T - 1;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastCloseOn = (iso) => { const k = dates.findIndex(x => x > iso); return k < 0 ? NOW : k - 1; };
const run = (n, settings = {}, { from = A, to = NOW, money = {} } = {}) => strategyOf(n).run(data, { ...defaultsOf(strategyOf(n)), ...CARD_TERMS, ...settings, initial: 100000, contributions: {}, ...money, startIdx: from, endIdx: to, dailyDisplay: true });
const optionValue = o => (o && typeof o === 'object' ? o.value : o);
const nameOf = (fund) => (fund === 'cash' ? 'CASH' : fund.toUpperCase());
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.date === b[k].date && r.value === b[k].value && r.held === b[k].held && r.action === b[k].action);
// A run's yearly rate and deepest fall, as the cards give them.
function figures(log) {
  let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
  const yrs = (Date.parse(log.at(-1).date) - Date.parse(log[0].date)) / (365.25 * 864e5);
  return { cagr: ((Math.pow(log.at(-1).value / log[0].value, 1 / yrs) - 1) * 100).toFixed(1), fall: (fall * 100).toFixed(1) };
}
const TRADES = ['buy', 'sell', 'switch', 'rebalance'];
// What a card says of the holdings: the share of closes in each fund, or the fund's share of the account from its
// lowest to its highest (`shareOf`: a row's share, for an entry that holds two things at once).
const closesIn = (log) => {
  const closes = log.slice(1), counts = [...new Set(closes.map(r => r.held))].map(f => [f, closes.filter(r => r.held === f).length]).sort((a, b) => b[1] - a[1]);
  return counts.map(([f, k], place) => `${f === 'CASH' ? 'cash' : f} on ${Math.round(k / closes.length * 100)}%${place ? '' : ' of closes'}`).join(', ');
};
const shareRange = (log, shareOf) => { const s = log.map(shareOf); return `TQQQ ${Math.round(Math.min(...s))}% to ${Math.round(Math.max(...s))}% of the account`; };

// The calendar, worked out here: the session after close i, and whether close i is the last of its period.
const nextDate = (i) => { if (i + 1 < T) return dates[i + 1]; const d = new Date(dates[i] + 'T12:00:00Z'); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10); };
const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
const PERIOD = { week: mondayOf, month: d => d.slice(0, 7), quarter: d => d.slice(0, 4) + '-' + Math.floor((+d.slice(5, 7) - 1) / 3), year: d => d.slice(0, 4) };
const lastOfPeriod = (when) => (i) => when === 'day' || PERIOD[when](nextDate(i)) !== PERIOD[when](dates[i]);
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

// js/strategy-library.js reads INVERSE_FUNDS from js/strategy-library-code.js, which the page loads before it.
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const inverse = JSON.parse(/const INVERSE_FUNDS = (\[[^\]]+\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library-code.js'), 'utf8'))[1]);
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0, INVERSE_FUNDS: inverse };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

// How often a rule checks, as the cards say it.
const CHECK_SAID = { day: 'every close', week: 'each week’s last close', month: 'each month’s last close', quarter: 'each quarter’s last close', year: 'each year’s last close' };
const SWITCH_SAID = (d) => `Switch: ${d.splitDays ? 'sell at one close, buy at the next' : 'sell and buy at the same close'}.`;
// #272's start settings, Siegel's 1% band around QQQ's 200-day average, before the user's fit.
const TREND_BAND_START = { fund: 'tqqq', signal: 'qqq', buyPct: 1, window: 200, stat: 'mean', buyCloses: 1, sellPct: 1, sellCloses: 1, when: 'day', park: 'cash', splitDays: true };
// What a fitted card's rules say of its defaults.
const TREND_BAND_RULES = (d) => [`Buys ${nameOf(d.fund)} when ${nameOf(d.signal)} closes ${d.buyPct}% or more above its ${d.window}-day ${d.stat === 'median' ? 'median' : 'average'} on ${d.buyCloses} checked closes in a row.`,
  `Sells it for ${nameOf(d.park)} when ${nameOf(d.signal)} closes ${d.sellPct}% or more under it on ${d.sellCloses} checked close${d.sellCloses === 1 ? '' : 's in a row'}.`,
  `Checked: ${CHECK_SAID[d.when]}.`, SWITCH_SAID(d)];
// #273's start settings, the ones its study found on 24 November 2026, and what a fitted card's rules say of its defaults.
const LAGGING_START = { fund: 'tqqq', hold: 1, signal: 'soxx', days: 20, versus: 'qqq', gap: 2, day: 3, park: 'sqqq', splitDays: false };
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LAGGING_RULES = (d) => [`Holds ${nameOf(d.fund)}, and ${nameOf(d.park)} for ${d.hold} session${d.hold === 1 ? '' : 's'} after ${nameOf(d.signal)} lags ${nameOf(d.versus)} at ${d.day ? 'a ' + WEEKDAY_NAMES[d.day] + ' close' : 'any close'}.`,
  `Lags: ${nameOf(d.signal)}’s return over ${d.days} days is under ${nameOf(d.versus)}’s by more than ${d.gap} points.`, SWITCH_SAID(d)];
// #274's start settings, HedgeFundie's 55/45 each quarter with gold for the bonds, and what a fitted card's rules say.
const FIXED_MIX_START = { share: 55, fund: 'tqqq', park: 'gld', when: 'quarter', splitDays: true };
// #275's start settings, 9sig's, and what a fitted card's rules say.
const GROWTH_TARGET_START = { cashPct: 40, parkAsset: 'cash', fund: 'tqqq', period: 'quarterly', growth: 9, deploy: 0, rebalancePoint: 0, targetBase: 'holding' };
const PERIOD_SAID = { weekly: 'week', monthly: 'month', quarterly: 'quarter', yearly: 'year' };
const GROWTH_TARGET_RULES = (d) => { const rest = d.parkAsset === 'cash' ? 'cash' : nameOf(d.parkAsset), each = PERIOD_SAID[d.period];
  return [d.cashPct ? `Starts with ${100 - d.cashPct}% in ${nameOf(d.fund)} and ${d.cashPct}% in ${rest}.` : `Starts with all of it in ${nameOf(d.fund)}.`,
    `Target: the last ${d.targetBase === 'target' ? 'target' : 'holding'}, grown ${d.growth}% each ${each}.`,
    `Each ${each}: sells what is above the target into ${rest}, buys what is under it with the ${rest}.`]; };
const FIXED_MIX_RULES = (d) => [`Holds ${d.share}% in ${nameOf(d.fund)} and ${100 - d.share}% in ${d.park === 'cash' ? 'cash' : nameOf(d.park)}.`, `Reset: at ${CHECK_SAID[d.when]} the split is set back.`, SWITCH_SAID(d)];

// `held`: what the card says of the holdings, from a run's log. `quoted`: the other run its last sentence gives, as
// [entry, settings, the words before its figures]. `money`: deposits for the check that every setting moves the run
// (#275's share of each contribution does nothing without one). `start`: a fitted entry's settings before the fit, and
// `rules`, what its card's rules say of its defaults. `splitWithTqqq`: one trade per day shows with TQQQ while out (an
// entry whose pick holds another fund).
const ENTRIES = [
  { n: 272, name: 'Trend band', ids: ['fund', 'signal', 'buyPct', 'window', 'stat', 'buyCloses', 'sellPct', 'sellCloses', 'when', 'park', 'splitDays', 'cashRate', 'tradeCost'],
    start: TREND_BAND_START, rules: TREND_BAND_RULES, splitWithTqqq: true },
  { n: 273, name: 'Lagging fund', ids: ['fund', 'hold', 'signal', 'days', 'versus', 'gap', 'day', 'park', 'splitDays', 'cashRate', 'tradeCost'],
    start: LAGGING_START, rules: LAGGING_RULES },
  { n: 274, name: 'Fixed mix', ids: ['share', 'fund', 'park', 'when', 'splitDays', 'cashRate', 'tradeCost'],
    held: log => shareRange(log, r => r.share), start: FIXED_MIX_START, rules: FIXED_MIX_RULES },
  { n: 275, name: 'Growth target', ids: ['cashPct', 'parkAsset', 'fund', 'cashRate', 'period', 'growth', 'tradeCost', 'deploy', 'rebalancePoint', 'targetBase'],
    held: log => shareRange(log, r => r.holding / r.value * 100), start: GROWTH_TARGET_START, rules: GROWTH_TARGET_RULES, money: { monthly: 500, annualRaise: 0 } },
];

for (const { n: N, name, ids: wantIds, held, quoted, money, start: START, rules, splitWithTqqq } of ENTRIES) {
  const tag = '#' + N, st = strategyOf(N), params = settingsOf(st), D = defaultsOf(st);
  console.log(`\n${tag} ${name}`);

  // ---- 1. The card ----
  const card = page.LIBRARY.find(e => e.n === N), cardName = (START ? 'Bare ' : 'Bare test - ') + name;
  ck(`${tag}: card "${cardName}", tag bare, runnable, shown`, !!card && card.name === cardName && st.name === card.name && card.tag === 'bare' && card.runnable === true && !card.hidden, card && card.name);
  ck(`${tag}: one card under this number`, page.LIBRARY.filter(e => e.n === N).length === 1);
  if (START) {
    ck(`${tag}: its test name is kept as a former name`, JSON.stringify(card.formerNames) === JSON.stringify(['Bare test - ' + name]), JSON.stringify(card.formerNames));
    const moved = Object.keys(START).filter(id => D[id] !== START[id]);
    ck(`${tag}: its defaults moved from the start settings`, moved.length > 0 && Object.keys(START).every(id => id in D), moved.join());
    const want = rules(D);
    ck(`${tag}: the card's rules say its defaults`, want.every(line => card.rules.includes(line)), want.filter(line => !card.rules.includes(line)).join(' | '));
    if (splitWithTqqq) {
      const parks = params.find(p => p.id === 'park').options.map(optionValue), split = params.find(p => p.id === 'splitDays');
      ck(`${tag}: one trade per day shows with every fund while out, TQQQ too`, JSON.stringify([...split.when.park].sort()) === JSON.stringify(parks.filter(v => v !== 'cash').sort()), split.when.park.join());
    }
  }

  // ---- 2. The settings and the defaults ----
  const ids = params.map(p => p.id);
  ck(`${tag}: its settings`, JSON.stringify(ids) === JSON.stringify(wantIds), ids.join());
  const stray = params.filter(p => !p.options.map(optionValue).includes(D[p.id]));
  ck(`${tag}: every default is one of its setting's options`, stray.length === 0, stray.map(p => p.id).join());
  ck(`${tag}: cash interest and trading cost, fit: false`, ['cashRate', 'tradeCost'].every(id => params.find(p => p.id === id && p.fit === false)));
  const long = params.flatMap(p => p.options.map(o => (o && typeof o === 'object' ? String(o.label) : ''))).filter(label => label.length > 26);
  ck(`${tag}: no option's name is over 26 characters`, long.length === 0, long.join(' | '));

  // ---- 3. The card's numbers ----
  // A fitted card: the pick's figures, the start settings' in brackets.
  if (START) {
    const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1) + '%', tradesOf = (log) => log.filter(r => TRADES.includes(r.action)).length;
    const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
    const yEnd = lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`);
    const y2026 = (settings) => { const y = run(N, settings, { from: Z, to: yEnd }).log; return signed((y.at(-1).value / y[0].value - 1) * 100); };
    const log = run(N, {}, { to: Z }).log, { cagr, fall } = figures(log), startLog = run(N, START, { to: Z }).log, start = figures(startLog), half = lastCloseOn('2017-12-31');
    const halves = (settings) => [figures(run(N, settings, { to: half }).log).cagr, figures(run(N, settings, { from: half, to: Z }).log).cagr];
    const [early, late] = halves({}), [early0, late0] = halves(START);
    const counts = [...new Set(log.map(r => r.held))].map(f => [f === 'CASH' ? 'cash' : f, log.filter(r => r.held === f).length]).sort((a, b) => b[1] - a[1]);
    const closes = counts.map(([f, k], place) => `${f} on ${k.toLocaleString('en-US')}${place ? '' : ` of ${log.length.toLocaleString('en-US')} closes`}`).join(', ');
    ck(`${tag} card: a year and max drawdown, 2010-2025`, says.includes(`$100K once: ${cagr}% a year, max drawdown ${fall}%, `), `${cagr} ${fall}`);
    ck(`${tag} card: the start settings' figures in brackets`, says.includes(` (${start.cagr}%, ${start.fall}%); `), `${start.cagr} ${start.fall}`);
    ck(`${tag} card: 2010-17 and 2018-25`, says.includes(`2010–17 ${early}% (${early0}%), 2018–25 ${late}% (${late0}%); `), `${early} ${early0} ${late} ${late0}`);
    ck(`${tag} card: trades`, says.includes(`; ${tradesOf(log)} trades (${tradesOf(startLog)}); `), `${tradesOf(log)} ${tradesOf(startLog)}`);
    const holds = held ? held(log) : closes;
    ck(`${tag} card: ${held ? 'what it held' : 'the closes in each fund'}`, says.includes(`; ${holds}. `), holds);
    ck(`${tag} card: 2026 to the close it names`, says.includes(`2026: ${y2026({})} (${y2026(START)}), `) && yEnd === NOW, `${y2026({})} ${y2026(START)} to ${dates[yEnd]}`);
  } else {
    const log = run(N, {}, { to: Z }).log, { cagr, fall } = figures(log), trades = log.filter(r => TRADES.includes(r.action)).length;
    const says = card.reported, to2026 = /January to (\d{1,2}) (\w+) 2026: /.exec(says);
    const yEnd = lastCloseOn(`2026-${String(MONTHS.indexOf(to2026[2]) + 1).padStart(2, '0')}-${to2026[1].padStart(2, '0')}`);
    const y = run(N, {}, { from: Z, to: yEnd }).log, y26 = (y.at(-1).value / y[0].value - 1) * 100;
    const y26Text = (y26 < 0 ? '−' : '+') + Math.abs(y26).toFixed(1) + '%';
    ck(`${tag} card: a year, 2010-2025`, says.includes(`$100K once: ${cagr}% a year,`), cagr);
    ck(`${tag} card: max drawdown`, says.includes(`max drawdown ${fall}%;`), fall);
    ck(`${tag} card: trades`, says.includes(`, ${trades} trades.`), String(trades));
    ck(`${tag} card: what it held`, says.includes(`; ${held(log)}, `), held(log));
    ck(`${tag} card: 2026 to the close it names`, says.includes(`2026: ${y26Text}.`) && yEnd === NOW, `${y26Text} to ${dates[yEnd]}`);
    const other = figures(run(quoted[0], quoted[1], { to: Z }).log), wording = quoted[2].endsWith('makes') ? `${quoted[2]} ${other.cagr}% a year, max drawdown ${other.fall}%.` : `${quoted[2]}: ${other.cagr}% a year, max drawdown ${other.fall}%.`;
    ck(`${tag} card: the run its last sentence quotes`, says.includes(wording), `${other.cagr} ${other.fall}`);
  }

  // ---- 6. Every setting moves the run ----
  // A setting shown only with another one's choice (one trade per day, with a fund held while out) is moved with it.
  // A fitted entry is moved from its start settings: at a pick a setting may trade the same at every option (#272's
  // average or median, read at seven quarter-ends in a row).
  {
    const COSTS = ['cashRate', 'tradeCost'], from = { ...D, ...START };
    const shownWith = (p) => ({ ...START, ...Object.fromEntries(Object.entries(p.when || {}).map(([id, v]) => [id, Array.isArray(v) ? v[0] : v])) });
    const still = params.filter(p => !COSTS.includes(p.id)).filter(p => {
      const base = run(N, shownWith(p), { money }).log;
      return !p.options.map(optionValue).some(v => v !== from[p.id] && !sameRows(run(N, { ...shownWith(p), [p.id]: v }, { money }).log, base));
    });
    ck(`${tag}: every setting but the costs changes the run at some other option${START ? ', from the start settings' : ''}`, still.length === 0, still.map(p => p.id).join());
  }
}

// ---- 4 and 5, #272: each close's holding from the prices, and the hosts ----
{
  console.log('\n#272 Trend band: the rule from the prices, and its hosts');
  const D = defaultsOf(strategyOf(272));
  // The line at close i: the average of the last W closes once there are W, or the median of those there are.
  const lineOf = (px, W, median) => (i) => {
    const win = px.slice(Math.max(0, i - W + 1), i + 1).filter(v => v > 0);
    if (!win.length || (!median && win.length < W)) return null;
    if (!median) return win.reduce((a, b) => a + b, 0) / W;
    const s = win.sort((a, b) => a - b), c = s.length; return c % 2 ? s[(c - 1) / 2] : (s[c / 2 - 1] + s[c / 2]) / 2;
  };
  const inFromPrices = (s) => {
    const px = data[s.signal], line = lineOf(px, s.window, s.stat === 'median'), check = lastOfPeriod(s.when), states = [];
    let isIn = false, ups = 0, downs = 0;
    for (let i = 0; i <= NOW; i++) {
      if (check(i)) {
        const l = line(i), r = l !== null && px[i] > 0 ? (px[i] / l - 1) * 100 : null;
        ups = r !== null && r >= s.buyPct ? ups + 1 : 0; downs = r !== null && r <= -s.sellPct ? downs + 1 : 0;
        if (!isIn && ups >= s.buyCloses) isIn = true; else if (isIn && downs >= s.sellCloses) isIn = false;
      }
      states.push(isIn);
    }
    return states;
  };
  // `settings` over the defaults, or over the start settings when `from` is TREND_BAND_START.
  const holdsAsPrices = (settings, label, from = {}) => {
    const all = { ...D, ...from, ...settings }, want = inFromPrices(all), log = run(272, { ...from, ...settings }).log;
    const off = log.filter((r, k) => r.held !== nameOf(want[A + k] ? all.fund : all.park));
    ck(`#272 ${label}: every close holds what the prices say`, off.length === 0 && log.length === NOW - A + 1, off.slice(0, 3).map(r => `${r.date} ${r.held}`).join('; '));
    return log;
  };
  const base = holdsAsPrices({}, 'at its defaults');
  ck('#272 at its defaults: it held SQQQ and TQQQ, and switched at quarter ends only', ['SQQQ', 'TQQQ'].every(f => base.some(r => r.held === f)) && base.every((r, k) => !k || r.held === base[k - 1].held || lastOfPeriod('quarter')(A + k)));
  const startBase = holdsAsPrices({}, 'at the start settings', TREND_BAND_START);
  ck('#272 at the start settings: it held TQQQ and cash', ['TQQQ', 'CASH'].every(f => startBase.some(r => r.held === f)));
  holdsAsPrices({ signal: 'spy', buyPct: 3, sellPct: 2, window: 100, stat: 'median', buyCloses: 2, sellCloses: 3 }, 'SPY, +3% and −2% around a 100-day median, 2 and 3 closes in a row', TREND_BAND_START);
  holdsAsPrices({ fund: 'soxl', signal: 'soxx', buyPct: 0.5, sellPct: 4, window: 50, when: 'week', buyCloses: 2, park: 'gld', splitDays: false }, 'SOXL on SOXX, checked weekly, GLD while out');
  holdsAsPrices({ when: 'month', buyPct: 0, sellPct: 0, window: 210 }, 'checked monthly, no band');
  holdsAsPrices({ when: 'quarter', buyPct: 2, sellPct: 0 }, 'checked each quarter');
  holdsAsPrices({ when: 'year', sellCloses: 2 }, 'checked each year, 2 closes to sell');

  // The hosts, from the start settings (TQQQ on QQQ, cash while out, every close, 1 close each way, over two days). A
  // host starts out at the Entry and #272 at what it would hold had it run all along, so the two are compared from the
  // first close at or beyond a band, where both hold the same.
  const runStart = (settings) => run(272, { ...TREND_BAND_START, ...settings });
  const heldOf = (log) => log.map(r => r.held);
  const sameFrom = (a, b, first, but = () => false) => a.length === b.length && a.every((h, k) => k < first || but(A + k) || h === b[k]);
  const reading = (signal, W, stat) => { const line = lineOf(data[signal], W, stat === 'median'); return (i) => (data[signal][i] / line(i) - 1) * 100; };
  const firstBeyond = (r, up, down, check = () => true) => { for (let i = A; i <= NOW; i++) if (check(i) && (r(i) >= up || r(i) <= -down)) return i - A; return NOW; };
  // A close exactly on the line (a median is often one of the closes) is at both bands of 0%: #272 takes it as #8
  // does, #10 as under the line. The two hold the same again at the next close off the line.
  for (const [signal, W, stat] of [['qqq', 200, 'sma'], ['soxx', 276, 'sma'], ['spy', 120, 'median']]) {
    const mine = heldOf(runStart({ signal, window: W, stat: stat === 'sma' ? 'mean' : 'median', buyPct: 0, sellPct: 0 }).log), host = heldOf(run(10, { signal, lev: 'tqqq', window: W, stat }).log);
    const r = reading(signal, W, stat), onLine = (i) => r(i) === 0, ties = mine.filter((h, k) => onLine(A + k)).length;
    ck(`#272 with no band is #10 (${signal.toUpperCase()}, ${W}-day ${stat}) at every close off the line`, sameFrom(mine, host, 0, onLine) && ties < 5, `${mine.filter((h, k) => !onLine(A + k) && h !== host[k]).length} closes differ, ${ties} on the line`);
  }
  for (const [band, W, stat] of [[1, 200, 'sma'], [3.2, 166, 'sma'], [5, 60, 'median']]) {
    const first = firstBeyond(reading('spy', W, stat), band, band);
    const mine = heldOf(runStart({ signal: 'spy', window: W, stat: stat === 'sma' ? 'mean' : 'median', buyPct: band, sellPct: band }).log), host = heldOf(run(8, { band, window: W, stat }).log);
    ck(`#272 is #8 (±${band}% around SPY's ${W}-day ${stat}) from the first close at a band`, first < 300 && sameFrom(mine, host, first), `from row ${first}: ${mine.filter((h, k) => k >= first && h !== host[k]).length} closes differ`);
  }
  for (const [entry, exit, W, stat] of [[4, 3, 200, 'sma'], [3.2, 2.5, 169, 'sma'], [0, 6, 30, 'median']]) {
    const first = firstBeyond(reading('spy', W, stat), entry, exit);
    const mine = heldOf(runStart({ signal: 'spy', window: W, stat: stat === 'sma' ? 'mean' : 'median', buyPct: entry, sellPct: exit, park: 'qqq', splitDays: false }).log), host = heldOf(run(13, { entry, exit, window: W, stat }).log);
    ck(`#272 with QQQ while out is #13 (+${entry}% / −${exit}% around SPY's ${W}-day ${stat}) from the first close at a band`, first < 300 && sameFrom(mine, host, first), `from row ${first}: ${mine.filter((h, k) => k >= first && h !== host[k]).length} closes differ`);
  }
  for (const [host, when, W, stat] of [[1, 'month', 210, 'sma'], [1, 'month', 530, 'median'], [18, 'week', 200, 'sma'], [18, 'week', 173, 'median']]) {
    const first = firstBeyond(reading('qqq', W, stat), 0, 0, lastOfPeriod(when));
    const mine = heldOf(runStart({ window: W, stat: stat === 'sma' ? 'mean' : 'median', buyPct: 0, sellPct: 0, when }).log), other = heldOf(run(host, { window: W, stat }).log);
    ck(`#272 with no band, checked each ${when}, is #${host} (QQQ's ${W}-day ${stat}) from its first check`, first < 30 && sameFrom(mine, other, first), `from row ${first}: ${mine.filter((h, k) => k >= first && h !== other[k]).length} closes differ`);
  }
}

// ---- 4, #273: each close's holding from the prices ----
{
  console.log('\n#273 Lagging fund: the rule from the prices');
  const D = defaultsOf(strategyOf(273));
  const outFromPrices = (s) => {
    const a = data[s.signal], b = data[s.versus], L = s.days;
    const lags = (i) => i >= L && a[i - L] > 0 && b[i - L] > 0 && (a[i] / a[i - L] - b[i] / b[i - L]) * 100 < -s.gap && (!s.day || weekday(dates[i]) === s.day);
    const out = [];
    for (let i = 0; i <= NOW; i++) { let o = false; for (let k = 0; k < s.hold && i - k >= 0; k++) o = o || lags(i - k); out.push(o); }
    return out;
  };
  // `settings` over the defaults, or over the start settings when `from` is LAGGING_START.
  const holdsAsPrices = (settings, label, from = {}) => {
    const all = { ...D, ...from, ...settings }, out = outFromPrices(all), log = run(273, { ...from, ...settings }).log;
    const off = log.filter((r, k) => r.held !== nameOf(out[A + k] ? all.park : all.fund));
    ck(`#273 ${label}: every close holds what the prices say`, off.length === 0 && log.length === NOW - A + 1, off.slice(0, 3).map(r => `${r.date} ${r.held}`).join('; '));
    return log;
  };
  // Each stay out, as [first row, rows]: it starts at a close on the weekday read and lasts the sessions set or more
  // (another lag inside it extends it), unless the data ends first.
  const staysOut = (log, park) => { const stays = []; log.forEach((r, k) => { if (r.held !== park) return; if (k && log[k - 1].held === park) stays[stays.length - 1][1]++; else stays.push([k, 1]); }); return stays; };
  for (const [from, label] of [[{}, 'at its defaults'], [LAGGING_START, 'at the start settings']]) {
    const all = { ...D, ...from }, log = holdsAsPrices({}, label, from), stays = staysOut(log, nameOf(all.park)).filter(([k]) => k > 0);
    ck(`#273 ${label}: every move out is at a ${WEEKDAY_NAMES[all.day]} close`, stays.length > 20 && stays.every(([k]) => weekday(log[k].date) === all.day), `${stays.length} moves, ${stays.filter(([k]) => weekday(log[k].date) !== all.day).length} on other days`);
    ck(`#273 ${label}: each stay out lasts ${all.hold} session${all.hold === 1 ? '' : 's'} or more`, stays.every(([k, n]) => n >= all.hold || k + n === log.length) && stays.some(([, n]) => n === all.hold), stays.filter(([k, n]) => n < all.hold && k + n < log.length).map(([k]) => log[k].date).join());
  }
  ck('#273 at the start settings: one session out, then back', run(273, LAGGING_START).log.every((r, k, log) => k < 2 || !(r.held === 'SQQQ' && log[k - 1].held === 'SQQQ')));
  holdsAsPrices({ day: 0, hold: 3, park: 'cash' }, 'read at any close, 3 sessions out, cash', LAGGING_START);
  holdsAsPrices({ signal: 'spxl', days: 2, versus: 'qld', gap: 1.5 }, 'Min\'s fitted pair, SPXL against QLD over 2 days by 1.5', LAGGING_START);
  holdsAsPrices({ fund: 'soxl', signal: 'gld', days: 60, versus: 'brkb', gap: 10, day: 5, hold: 5, park: 'gld' }, 'other funds, 60 days, Friday closes, 5 sessions', LAGGING_START);
}

// ---- 4, #274: the account's value from the prices ----
{
  console.log('\n#274 Fixed mix: the books from the prices');
  // With no cost, no interest and one close per reset: the fund's share of the account is set back at each period's
  // last close, and the account is the two holdings at their prices.
  const valueFromPrices = (s) => {
    const f = data[s.fund], g = s.park === 'cash' ? null : data[s.park], check = lastOfPeriod(s.when), w = s.share / 100, values = [];
    let inFund = 100000 * w / f[A], inRest = g ? 100000 * (1 - w) / g[A] : 100000 * (1 - w);
    for (let i = A; i <= NOW; i++) {
      const total = inFund * f[i] + (g ? inRest * g[i] : inRest);
      if (i > A && check(i)) { inFund = total * w / f[i]; inRest = g ? total * (1 - w) / g[i] : total * (1 - w); }
      values.push(total);
    }
    return values;
  };
  const FREE = { tradeCost: 0, cashRate: 0, splitDays: false };
  // Each over the start settings but the first.
  for (const [settings, label] of [[{}, 'at its defaults'], [FIXED_MIX_START, 'at the start settings'], [{ share: 60, park: 'cash', when: 'month' }, '60% TQQQ and cash, each month'], [{ share: 30, fund: 'soxl', park: 'brkb', when: 'year' }, '30% SOXL and BRKB, each year'],
    [{ share: 75, when: 'week' }, '75%, each week'], [{ share: 50, park: 'sqqq', when: 'day' }, '50% TQQQ and SQQQ, every close']].map(([set, label], k) => [k ? { ...FIXED_MIX_START, ...set } : set, label])) {
    const all = { ...defaultsOf(strategyOf(274)), ...settings }, want = valueFromPrices(all), log = run(274, { ...settings, ...FREE }).log;
    const off = log.filter((r, k) => Math.abs(r.value / want[k] - 1) > 1e-9);
    ck(`#274 ${label}: the account's value at every close, with no cost`, off.length === 0 && log.length === want.length, off.slice(0, 3).map(r => `${r.date} ${r.value.toFixed(2)}`).join('; '));
  }
  // The checks below are at the start settings: 55% each quarter.
  const atStart = (settings = {}) => run(274, { ...FIXED_MIX_START, ...settings }).log;
  const log = atStart({ splitDays: false, tradeCost: 0 }), check = lastOfPeriod('quarter');
  const resets = log.filter((r, k) => k > 0 && check(A + k));
  ck('#274 at one close per reset, with no cost: every quarter\'s last close trades, and ends at 55%', resets.length >= 67 && resets.every(r => TRADES.includes(r.action) && Math.abs(r.share - 55) < 1e-9), `${resets.length} resets, ${resets.filter(r => Math.abs(r.share - 55) >= 1e-9).length} off`);
  ck('#274: no trade between resets', log.every((r, k) => k === 0 || check(A + k) || !TRADES.includes(r.action)));
  ck('#274: the share drifts between resets', log.some(r => r.share > 60) && log.some(r => r.share < 50));
  for (const [from, label, least] of [[FIXED_MIX_START, 'at the start settings', 50], [{}, 'at its defaults', 10]]) {
    const all = { ...defaultsOf(strategyOf(274)), ...from }, at = lastOfPeriod(all.when), two = run(274, from).log, sells = two.filter(r => r.action === 'sell'), buys = two.filter(r => r.action === 'buy');
    ck(`#274 ${label}: a reset at ${CHECK_SAID[all.when]} sells at one close and buys at the next`, sells.length > least && sells.every(r => at(dates.indexOf(r.date))) && buys.every(r => at(dates.indexOf(r.date) - 1)), `${sells.length} sells, ${buys.length} buys`);
  }
  const hold = atStart({ share: 100, ...FREE }), T0 = data.tqqq[A];
  ck('#274 with 100% in the fund is buy and hold', hold.every((r, k) => Math.abs(r.value / (100000 * data.tqqq[A + k] / T0) - 1) < 1e-9) && !hold.some(r => TRADES.includes(r.action)));
  ck('#274: a cost lowers the end value', run(274, { tradeCost: 0.5 }).log.at(-1).value < run(274, { tradeCost: 0 }).log.at(-1).value && atStart({ tradeCost: 0.5 }).at(-1).value < atStart({ tradeCost: 0 }).at(-1).value);
}

// ---- 5, #275: 9sig with its rails off ----
{
  console.log('\n#275 Growth target: 9sig without its rails');
  const RAILS_OFF = { crashDrop: 100, spike: 0, buyPower: 100 }, RAIL_IDS = ['crashDrop', 'crashWindow', 'spikeTarget', 'spike', 'buyPower'];
  const nine = settingsOf(strategyOf(42)).map(p => p.id), mine = settingsOf(strategyOf(275)).map(p => p.id);
  ck('#275: 9sig\'s settings without the five of its rails, in 9sig\'s order', JSON.stringify(mine) === JSON.stringify(nine.filter(id => !RAIL_IDS.includes(id))), mine.join());
  ck('#275: no section is left without a setting', strategyOf(275).params.every((p, k, all) => p.id != null || (all[k + 1] && all[k + 1].id != null)));
  const D42 = defaultsOf(strategyOf(42)), D = defaultsOf(strategyOf(275)), moved = Object.keys(D).filter(id => D[id] !== D42[id]);
  ck('#275: its defaults are 9sig\'s but for the five of the pick', JSON.stringify(moved) === JSON.stringify(['cashPct', 'parkAsset', 'period', 'growth', 'targetBase']), moved.join());
  ck('#275: its start settings are 9sig\'s', Object.keys(GROWTH_TARGET_START).every(id => GROWTH_TARGET_START[id] === D42[id]));
  const same = (a, b) => JSON.stringify(a.log) === JSON.stringify(b.log) && JSON.stringify(a.holdings) === JSON.stringify(b.holdings);
  const MONTHLY = { monthly: 500, annualRaise: 0.05 };
  // #42 run at #275's defaults: the comparison is of the engine, whatever the defaults are.
  for (const [settings, money, label] of [[{}, {}, 'at its defaults'], [GROWTH_TARGET_START, {}, 'at the start settings'], [{ period: 'monthly', growth: 3, cashPct: 20 }, MONTHLY, 'monthly, 3%, 20% cash, with deposits'],
    [{ period: 'yearly', growth: 40, parkAsset: 'qqq', fund: 'soxl', targetBase: 'target' }, {}, 'yearly, SOXL, the rest in QQQ, from the prior target'],
    [{ period: 'weekly', growth: 0.7, deploy: 50, rebalancePoint: 30 }, MONTHLY, 'weekly, half of each deposit straight in']]) {
    ck(`#275 ${label}: #42 with its rails off, row for row`, same(run(275, settings, { money }), run(42, { ...D, ...CARD_TERMS, ...settings, ...RAILS_OFF }, { money })));
  }
  ck('#275 is not #42 as it stands', !same(run(275), run(42)));
  ck('#275 takes no rail setting: a crash hold, a rally reset and a buying cap passed in change nothing', same(run(275), run(275, { crashDrop: 5, crashWindow: 6, spike: 15, spikeTarget: 10, buyPower: 20 })));
  const explain = run(275).explain, explain42 = run(42).explain;
  ck('#275: its explanation is its own and has no rails', /^## Growth target explained/.test(explain) && !/Safety rails|buying power|Spike reset|30-down/.test(explain), explain.split('\n')[0]);
  ck('#42 keeps its explanation', /^## 9sig explained/.test(explain42) && /## Safety rails/.test(explain42) && /Spike reset/.test(explain42));
  const tradesOf = (settings) => run(275, settings, { to: Z }).log.filter(r => r.action === 'rebalance'), quarterEnd = lastOfPeriod('quarter'), yearEnd = lastOfPeriod('year');
  const startTrades = tradesOf(GROWTH_TARGET_START), pickTrades = tradesOf({});
  ck('#275 at the start settings: it trades at quarter ends only, and at more of them than 9sig', startTrades.length > run(42, {}, { to: Z }).log.filter(r => r.action === 'rebalance').length && startTrades.every(r => quarterEnd(dates.indexOf(r.date))), String(startTrades.length));
  ck('#275 at its defaults: it trades at year ends only', pickTrades.length >= 10 && pickTrades.every(r => yearEnd(dates.indexOf(r.date))), String(pickTrades.length));
  // The engine prices a fund on the cash side only when it marks it (the side's value changes); between marks the units
  // stay. Priced at every close, the card's second drawdown. The units are checked first against the engine's own marks.
  {
    const card = page.LIBRARY.find(e => e.n === 275), log = run(275, {}, { to: Z }).log, park = data[D.parkAsset];
    let mark = A, off = 0, marks = 0;
    const daily = log.map((r, k) => {
      const i = A + k;
      if (k && r.cashValue !== log[k - 1].cashValue && r.action !== 'rebalance' && log[k - 1].cashValue > 0) { marks++; off = Math.max(off, Math.abs(log[k - 1].cashValue / park[mark] * park[i] / r.cashValue - 1)); }
      if (!k || r.cashValue !== log[k - 1].cashValue || r.action === 'rebalance') { mark = i; return { date: r.date, value: r.value }; }
      return { date: r.date, value: r.holding + r.cashValue / park[mark] * park[i] };
    });
    ck('#275: the GLD side moves by GLD\'s price at each mark', marks > 20 && off < 1e-9, `${marks} marks, worst ${off}`);
    const fall = figures(daily).fall;
    ck(`#275 card: with GLD priced at every close the max drawdown is ${fall}%`, card.reported.includes(`priced at every close, the max drawdown is ${fall}%.`), fall);
    const y = run(275, {}, { from: Z }).log;
    ck('#275 card: in 2026 all of it in TQQQ', y.every(r => r.cashValue === 0) && card.reported.includes('2026: ') && card.reported.includes('), all of it in TQQQ.'));
  }
}

// ---- 7. A choice an entry lacks ----
{
  console.log('\nChoices an entry lacks');
  const said = (n, settings) => { try { run(n, settings); return ''; } catch (e) { return e.message; } };
  for (const [n, settings, want] of [[272, { when: 'fortnight' }, 'Checked: no such choice, fortnight'], [272, { signal: 'zzz' }, 'No prices for ZZZ (data.zzz)'], [272, { park: 'zzz' }, 'No prices for ZZZ (data.zzz)'],
    [273, { day: 9 }, 'Read at: no such choice, 9'], [273, { versus: 'zzz' }, 'No prices for ZZZ (data.zzz)'], [273, { signal: 'zzz' }, 'No prices for ZZZ (data.zzz)'],
    [274, { when: 'fortnight' }, 'Reset: no such choice, fortnight'], [274, { share: 150 }, 'The share in the fund must be 0 to 100, not 150'], [274, { fund: 'zzz' }, 'No prices for ZZZ (data.zzz)'], [274, { park: 'zzz' }, 'No prices for ZZZ (data.zzz)']]) {
    ck(`#${n} ${JSON.stringify(settings)} stops the run: "${want}"`, said(n, settings) === want, said(n, settings));
  }
}

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
