/*
 * Library strategy #76, "84-25 - SOXL, TQQQ, QQQ" (was "SOXL, TQQQ, QQQ - 1984-2025 fit"): #53 (the 1983 fit) at the user's
 * third pick on the map of 1984 to 2025, set as the defaults on 29 November 2026 ("set these as defaults"; the #76
 * section of js/strategy-library-code.js). 30 settings differ from #53's.
 * Pure Node — no browser/server. Checks, on the repo's own price history:
 *   1. its settings are #53's, in the same order, with the 31 defaults moved and no other, "SOXL after no run-up"
 *      among them;
 *   2. it trades as #53 does with those 30 set by hand, row for row, with a lump sum, with contributions
 *      and a withdrawal, and with one trade per day;
 *   3. its texts are #53's but for its name and the three late-week texts that state facts of a strategy's
 *      own trades, and those facts are this strategy's;
 *   4. the drawdowns on its card, 1984 to 2025: 87.1% for #53, 51.9% for it, 60.2% with the run-up off;
 *   5. what its card says of SOXL: held only at closes over its 200-day average, and sold once the lead turns down.
 *
 *   node tests/library-1984-2025-fit.cjs
 */
const { CODE, data, strategyOf, settingsOf, defaultsOf, CARD_CASH } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const FIT = 53, MINE = 76;
// The 30 settings that differ from #53's at the third pick (29 November 2026). The pick put three back at #53's values:
// the start averaged over ±55, SOXL's lead over 330 days, Big days at 10% up. "SOXL after no run-up" (withRunUpSoxl) is
// on here, read on SSO, and off in #53.
// Since 3 December 2026 the user's fourth pick: the lookback 564 (563), the start over ±52 (55, #53's own, so not moved
// before), SQQQ 16 days at most (14), SOXL from under 22% (20%), the run-up 119 days back (126).
const MOVED = {
  lookbackDays: 564, startAvgDays: 52, topLead: 126, topDays: 0, backLead: 28, bearUnder: 29.5, bearSlope: 10, bearCloses: 7, overPct: 67.5, overWindow: 249,
  sqqqMaxDays: 16, nfciVeto: 0.276, soxlLeadEnter: 22, soxlSell: 'turn', soxlTrail: 55, soxlTrailFrom: 20, soxlConfirm: 200, bigDrop: 21.5,
  dipUnder: 33, dipUnderMax: 88.5, dipSellDay: 1, lateRsiSkip: true, lateRsiLevel: 29.7, lateLagDays: 11, lateLagBy: 5, lateTrendDays: 38,
  runUpSoxl: true, runUpSignal: 'sso', runUpLevel: 1, runUpNear: 119, runUpFar: 175,
};
const { dates, tqqq: T, soxl: SOXL } = data, at = d => dates.findIndex(x => x >= d);
const Y84 = at('1984-01-01') - 1, Y2010 = at('2010-01-04') - 1, END = at('2026-01-01') - 1;
const fit = strategyOf(FIT), mine = strategyOf(MINE);
const run = (strategy, settings = {}, { contributions = {}, from = Y2010, to = END } = {}) =>
  strategy.run(data, { ...defaultsOf(strategy), ...CARD_CASH, ...settings, initial: 100000, contributions, startIdx: from, endIdx: to, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
const fallOf = log => { let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }); return fall; };
const pct = v => (v * 100).toFixed(1) + '%';

// ---- 1. The settings ----
{
  ck('its name, the old one kept for saved copies', mine.name === '84-25 - SOXL, TQQQ, QQQ', mine.name);
  const ids = settingsOf(mine).map(p => p.id);
  ck('#53\'s settings, in the same order', ids.join() === settingsOf(fit).map(p => p.id).join(), ids.join());
  const d = defaultsOf(mine), d53 = defaultsOf(fit);
  const moved = ids.filter(id => JSON.stringify(d[id]) !== JSON.stringify(d53[id]));
  ck('the 31 defaults moved, and no other', moved.length === 31 && moved.slice().sort().join() === Object.keys(MOVED).sort().join() && moved.every(id => d[id] === MOVED[id]),
    moved.map(id => `${id} ${JSON.stringify(d53[id])} -> ${JSON.stringify(d[id])}`).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p]));
  // A number between two of a setting's options counts (the map picked NFCI 0.276 and an RSI level of 29.7); the
  // sidebar's dropdown shows it in its place (customParamOptionsWithCurrent).
  const optionValue = o => (o && typeof o === 'object' ? o.value : o);
  const fits = (id, v) => byId[id].options.some(o => optionValue(o) === v) || (typeof v === 'number' && (() => {
    const nums = byId[id].options.map(optionValue).filter(x => typeof x === 'number'); return nums.length > 1 && v > Math.min(...nums) && v < Math.max(...nums); })());
  ck('each of them is one of its setting\'s own choices, or between two', Object.entries(MOVED).every(([id, v]) => fits(id, v)), Object.entries(MOVED).filter(([id, v]) => !fits(id, v)).map(([id]) => id).join());
}

// ---- 2. It is #53 with the 31 set by hand ----
{
  const monthly = Object.fromEntries(dates.slice(Y2010 + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, 4000]));
  const withMoney = { ...monthly, '2020-06-15': -50000 };
  ck('a lump sum from 1984: #53 with the 31, row for row', sameRows(run(mine, {}, { from: Y84 }), run(fit, MOVED, { from: Y84 })));
  ck('contributions and a withdrawal: row for row', sameRows(run(mine, {}, { contributions: withMoney }), run(fit, MOVED, { contributions: withMoney })));
  ck('one trade per day: row for row', sameRows(run(mine, { splitDays: true }), run(fit, { ...MOVED, splitDays: true })));
  ck('and the two differ at their defaults, so the checks above can fail', !sameRows(run(mine), run(fit)));
}

// ---- 3. The texts ----
{
  const texts = strategy => strategy.params.map(p => [p.id || 'section', p.section || p.label, p.text || '', p.tip || '']);
  const a = texts(mine), b = texts(fit);
  const changed = a.map((row, k) => (row.join('|') === b[k].join('|') ? null : row[0] === 'section' ? 'section ' + row[1] : row[0])).filter(Boolean);
  ck('only its down trend reads differently from #53\'s (the section\'s and the weekend check\'s tips are plain since 29 November 2026)', changed.join() === 'lateTrend', changed.join());
  ck('the code is #53\'s but for its name, its defaults and those three', (() => {
    const strip = t => t.replace(/, default: [^,}]+/g, '').replace(/tip: "[^"]*"/g, 'tip');
    return strip(CODE[FIT].replace('"SOXL, TQQQ, QQQ - 1983 fit"', '"84-25 - SOXL, TQQQ, QQQ"')) === strip(CODE[MINE]);
  })());
  // The facts the three state, from this strategy's own run, Q1 2010 to Q4 2025.
  const log = run(mine), late = []; let open = null;
  log.forEach((r, k) => { if (r.lateTrade && !open) open = { from: k, date: r.date }; if (!r.lateTrade && open) { late.push({ ...open, to: k }); open = null; } });
  const g = late.map(t => data.sqqq[at(log[t.to].date)] / data.sqqq[at(log[t.from].date)] - 1);
  const avg = (100 * g.reduce((s, v) => s + v, 0) / g.length).toFixed(1), up = Math.round(100 * g.filter(v => v > 0).length / g.length);
  const section = mine.params.find(p => p.section === 'Late-week SQQQ'), byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p]));
  ck(`the section's tip carries no trade counts (its own: ${late.length}, ${up}% up, ${avg}% each)`, !/trades, \d+% of them up/.test(section.tip), section.tip);
  const wd = dates.map(ds => new Date(ds + 'T12:00:00Z').getUTCDay()), rows = new Map(run(mine, { lateWeekend: false }).map(r => [r.date, r])), under = [], over = [];
  for (let i = Y2010; i < END; i++) if (wd[i] === 3 && rows.get(dates[i]) && rows.get(dates[i]).lateTrade && wd[i + 1] === 4 && wd[i + 2] === 5 && wd[i + 3] === 1) (T[i + 2] < T[i] ? under : over).push(T[i + 3] / T[i + 2] - 1);
  const mean = xs => 100 * xs.reduce((s, v) => s + v, 0) / xs.length, signed = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
  ck(`the weekend check's tip quotes no Monday averages (its own: ${mean(under).toFixed(2)}%, ${mean(over).toFixed(2)}%)`, !/on average/.test(byId.lateWeekend.tip), byId.lateWeekend.tip);
  ck('the down trend\'s tip names its 38 days', /On here, at 38 days\.$/.test(byId.lateTrend.tip), byId.lateTrend.tip);
  ck('#53\'s text quotes no trade counts either', !/\d+ trades, \d+% of them up/.test(CODE[FIT]));
}

// ---- 4. The drawdowns on its card ----
{
  ck('1984 to 2025: #53\'s max drawdown 87.1%', pct(fallOf(run(fit, {}, { from: Y84 }))) === '87.1%', pct(fallOf(run(fit, {}, { from: Y84 }))));
  ck('its own at the fourth pick, 52.2%', pct(fallOf(run(mine, {}, { from: Y84 }))) === '52.2%', pct(fallOf(run(mine, {}, { from: Y84 }))));
  ck('and 60.2% with the run-up off', pct(fallOf(run(mine, { runUpSoxl: false }, { from: Y84 }))) === '60.2%', pct(fallOf(run(mine, { runUpSoxl: false }, { from: Y84 }))));
}

// ---- 5. SOXL, as the card says ----
{
  // The lead rule's own SOXL: the run-up off (its SOXL while semis are cheap does not wait for the average).
  const log = run(mine, { runUpSoxl: false }, { from: Y84 }), avg200 = i => SOXL.slice(i - 199, i + 1).reduce((s, v) => s + v, 0) / 200;
  const inSoxl = log.filter(r => r.held === 'SOXL');
  ck('SOXL is held, and only at closes over its 200-day average', inSoxl.length > 100 && inSoxl.every(r => { const i = at(r.date); return SOXL[i] > avg200(i); }), `${inSoxl.length} closes`);
  // The card, from js/strategy-library.js run in a page-like context.
  const vm = require('vm'), stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
  const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
  vm.createContext(page);
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
  const card = page.LIBRARY.find(e => e.n === MINE).rules;
  ck('its card says so: over its 200-day average', /SOXL is held only at closes over its 200-day average/.test(card), card.split('\n').find(l => /SOXL filter/.test(l)));
  const level = run(mine, { soxlSell: 'level' }, { from: Y84 });
  ck('it sells SOXL once the lead turns down: with the level sale it trades otherwise', !sameRows(log, level));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library 1984-2025 fit: all checks passed');
process.exit(failures ? 1 : 0);
