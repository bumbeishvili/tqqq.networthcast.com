/*
 * A strategy with a score of its own (score(data, p, memo): js/strategy-library-code.js, "A lean score") gives a
 * search the two numbers it keeps of a run, the final value and the max drawdown, without writing the run's rows,
 * holdings and words. The Fit search and the map then run on score alone (js/saved-configs.js customWorkerMain),
 * so it has to give what run gives, to the last digit: a score a little off would send a search another way.
 * Pure Node, on the repo's own price history. For every library entry with a score:
 *   1. the entries with one are the ones meant: Bare Four-way rotation (#95) and its copies (#109, #174, #236);
 *   2. on random settings (every setting moved, the cost and the cash interest too), over six periods and five ways
 *      of paying in (once; monthly; nothing at first, then monthly; monthly with withdrawals; a withdrawal that
 *      empties the account, then monthly), score's two numbers are the very numbers the worker's scoreOf reads off
 *      the run: the last row's value, and the holdings revalued at every daily close;
 *   3. where run stops on an error (no slot with a signal fund; a fund without prices), score stops on the same
 *      error, in the random runs too;
 *   4. a period without a day scores null, as a run without a row does;
 *   5. score leaves the settings and the money it was given as they were, and what it keeps in memo for one
 *      "Checked" choice does not change the next one's result.
 *
 *   node tests/library-lean-score.cjs
 */
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { computeDailyMaxDrawdownMulti } = require('../js/metrics.js');

let failures = 0, checks = 0;
const ck = (name, ok, detail) => {
  checks++;
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const LEAN = [95, 109, 174, 236];
const SETS = 60;   // random sets of settings for each entry, period and way of paying in
const { dates } = data, lastBefore = date => dates.findIndex(d => d >= date) - 1;
const PERIODS = [['2010-01-01', '2026-01-01'], ['2006-01-01', '2026-01-01'], ['1990-01-01', '2006-01-01'], ['1984-01-01', '2026-01-01'], ['2021-06-15', '2023-03-10']]
  .map(([from, to]) => ({ said: from + ' to ' + to, startIdx: lastBefore(from), endIdx: lastBefore(to) }))
  .concat({ said: 'the first row to 1960', startIdx: 0, endIdx: lastBefore('1960-01-01') });

// The prices as the worker's dataRows hands them to the drawdown measure.
const FUNDS = Object.keys(data).filter(k => Array.isArray(data[k]) && typeof data[k][0] === 'number');
const rows = dates.map((date, i) => { const row = { date }; for (const f of FUNDS) row[f] = data[f][i]; return row; });
// What the worker's scoreOf reads off a run with holdings: the last finite value among its rows, and the drawdown
// of the holdings at every daily close. null for a run without a value.
function scoreOfRun(result) {
  const log = result.log.filter(r => r && r.date != null);
  let final = null;
  for (let k = log.length - 1; k >= 0 && final == null; k--) if (typeof log[k].value === 'number' && isFinite(log[k].value)) final = log[k].value;
  if (final == null) return null;
  if (!result.holdings.length) throw new Error('the run gave no holdings to measure');
  return { final, dd: computeDailyMaxDrawdownMulti(result.holdings, rows).pct };
}

// Ways of paying in over a period: the first sum, and the money moved by date.
const monthStarts = ({ startIdx, endIdx }) => { const out = []; for (let i = startIdx + 1; i <= endIdx; i++) if (dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7)) out.push(dates[i]); return out; };
const MONEY = [
  { said: 'once', of: () => ({ initial: 10000, contributions: {} }) },
  { said: 'monthly', of: period => ({ initial: 10000, contributions: Object.fromEntries(monthStarts(period).map(d => [d, 500])) }) },
  { said: 'nothing at first, then monthly', of: period => ({ initial: 0, contributions: Object.fromEntries(monthStarts(period).map(d => [d, 500])) }) },
  { said: 'monthly with withdrawals', of: period => ({ initial: 10000, contributions: Object.fromEntries(monthStarts(period).map((d, k) => [d, k % 7 === 3 ? -2000 : 300])) }) },
  { said: 'a withdrawal that empties it, then monthly', of: period => ({ initial: 10000, contributions: Object.fromEntries(monthStarts(period).map((d, k) => [d, k === 5 ? -1e9 : 250])) }) },
];

// A repeatable random source, and one set of settings: every setting at one of its choices.
function randomFrom(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const choicesOf = param => param.options.map(o => (o && typeof o === 'object' && 'value' in o ? o.value : o));
const randomSet = (settings, rand) => Object.fromEntries(settings.map(param => { const list = choicesOf(param); return [param.id, list[Math.floor(rand() * list.length)]]; }));
const outcome = (f) => { try { return { r: f() }; } catch (e) { return { error: e.message }; } };
const same = (a, b) => (a === null || b === null ? a === b : a.final === b.final && a.dd === b.dd);

const withScore = Object.keys(CODE).map(Number).filter(n => typeof strategyOf(n).score === 'function');
ck('the entries with a score are #' + LEAN.join(', #'), JSON.stringify(withScore) === JSON.stringify(LEAN), 'found #' + withScore.join(', #'));

for (const n of withScore) {
  const strategy = strategyOf(n), settings = settingsOf(strategy), defaults = defaultsOf(strategy), rand = randomFrom(n * 7919 + 1), memo = {};
  let runs = 0, wrong = 0, first = null;
  for (const period of PERIODS) for (const money of MONEY) {
    const paid = money.of(period);
    for (let k = 0; k < SETS; k++) {
      // The first set of each is the entry's own defaults.
      const p = { ...defaults, ...(k ? randomSet(settings, rand) : {}), ...paid, startIdx: period.startIdx, endIdx: period.endIdx };
      const before = JSON.stringify(p);
      const full = outcome(() => scoreOfRun(strategy.run(data, { ...p, contributions: { ...p.contributions } })));
      const lean = outcome(() => strategy.score(data, p, memo));
      runs++;
      if (JSON.stringify(p) !== before) { wrong++; first = first || { why: 'score changed what it was given', period: period.said, money: money.said, p: before }; continue; }
      if (full.error || lean.error) {
        if (full.error !== lean.error) { wrong++; first = first || { why: 'run: ' + (full.error || 'no error') + ' | score: ' + (lean.error || 'no error'), period: period.said, money: money.said, p: before }; }
        continue;
      }
      if (!same(full.r, lean.r)) { wrong++; first = first || { why: 'run ' + JSON.stringify(full.r) + ' | score ' + JSON.stringify(lean.r), period: period.said, money: money.said, p: before }; }
    }
  }
  ck(`#${n} ${strategy.name}: score gives run's two numbers in all ${runs} runs`, wrong === 0, wrong + ' differ; the first: ' + JSON.stringify(first));
  // Settings a run stops on: every slot out of the race, and a fund the prices do not hold.
  const base = { ...defaults, initial: 10000, contributions: {}, startIdx: PERIODS[0].startIdx, endIdx: PERIODS[0].endIdx };
  for (const [said, change] of [['no slot with a signal fund', Object.fromEntries(settings.filter(param => /^sig\d$/.test(param.id)).map(param => [param.id, 'none']))], ['a park fund without prices', { park: 'nofund' }], ['a held fund without prices', { hold1: 'nofund' }]]) {
    const full = outcome(() => strategy.run(data, { ...base, ...change })), lean = outcome(() => strategy.score(data, { ...base, ...change }, memo));
    ck(`#${n}: ${said} stops run and score on the same error`, !!full.error && full.error === lean.error, 'run: ' + full.error + ' | score: ' + lean.error);
  }
  // A period without a day.
  const none = { ...defaults, initial: 10000, contributions: {}, startIdx: 100, endIdx: 99 };
  ck(`#${n}: a period without a day scores null, as its run does`, strategy.score(data, none, memo) === null && scoreOfRun(strategy.run(data, none)) === null);
  // memo holds the check days by "Checked": a memo filled by one choice gives the next choice its own days.
  const at = PERIODS[0], whens = choicesOf(settings.find(param => param.id === 'when')), shared = {};
  const byWhen = whens.map(when => { const p = { ...defaults, when, initial: 10000, contributions: {}, startIdx: at.startIdx, endIdx: at.endIdx }; return [strategy.score(data, p, shared), strategy.score(data, p, {}), scoreOfRun(strategy.run(data, p))]; });
  ck(`#${n}: one memo for every "Checked" choice (${whens.join(', ')}) gives each its own result`, byWhen.every(([kept, fresh, full]) => same(kept, fresh) && same(kept, full)) && new Set(byWhen.map(([kept]) => kept.final)).size === whens.length, JSON.stringify(byWhen));
}

console.log(failures ? `\n${failures} of ${checks} checks FAILED` : `library lean score: all ${checks} checks passed (${withScore.length} entries, ${PERIODS.length * MONEY.length * SETS} runs each)`);
process.exit(failures ? 1 : 0);
