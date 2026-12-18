/*
 * A search (the Fit button, the settings map) keeps two numbers of a run: its final value and its max drawdown.
 * The worker says so to the run (p.scoreOnly, js/saved-configs.js customWorkerMain), and a run may then write
 * only what those two are read from: a strategy built on bareStrategy and the Fit family leave out their rows'
 * words and chart readings, and the Fit family writes a holdings control point only where the holdings change
 * (js/strategy-library-code.js). The two numbers must stay the very same, to the last digit: a score a little
 * off would send a search another way.
 * Pure Node, on the repo's own price history, through the worker's own code:
 *   1. the worker sets p.scoreOnly for a 'score' answer, and the copy of it made here without that line does not;
 *   2. a strategy on bareStrategy and the 1983 fit do write less with it (no words; fewer control points), so
 *      the checks below do compare a lighter run with a full one;
 *   3. for every library entry, on its defaults and on random settings, over four periods (one sum; monthly
 *      money with a withdrawal; a long one; one of weekly rows), the worker's answer with p.scoreOnly is the
 *      answer without it: the same two numbers, the same error, or no score both ways.
 *
 *   node tests/library-score-only.cjs [random sets a code]
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { switchParts } = require('./worker-harness.cjs');
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0, checks = 0;
const ck = (name, ok, detail) => {
  checks++;
  if (ok) return;
  failures++;
  if (failures <= 40) console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const SETS = +(process.argv[2] || 6);
const text = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
const fnText = (src, name) => {
  const from = src.indexOf(`\nfunction ${name}(`), to = src.indexOf('\n}\n', from);
  if (from < 0 || to < 0) throw new Error('no function ' + name);
  return src.slice(from + 1, to + 2);
};
const saved = text('saved-configs.js'), metrics = text('metrics.js'), analytics = text('analytics.js');
const ddKeys = metrics.match(/^const DD_ASSET_KEYS = [^;]+;/m);
if (!ddKeys) throw new Error('no DD_ASSET_KEYS in js/metrics.js');
// The worker's code with what it measures a drawdown with, as the page hands it to a worker (customWorkerSource).
const FLAG = "      if (msg.answer === 'score') p.scoreOnly = true;\n";
const workerMain = fnText(saved, 'customWorkerMain');
if (workerMain.split(FLAG).length !== 2) throw new Error('the worker must set p.scoreOnly in exactly one place');
const workerOf = (main) => {
  const sent = [], self = { postMessage: (m) => sent.push(m) };
  new Function('self', [fnText(metrics, 'computeDailyMaxDrawdownMulti'), ddKeys[0].replace('const ', 'var '), fnText(metrics, 'buildCustomDDControls'),
    fnText(analytics, 'computeMaxDrawdown'), fnText(saved, 'runEndHoldings'), switchParts()].join('\n') + '\n(' + main + ')()')(self);
  self.onmessage({ data: { type: 'data', data } });
  return (code, globals, rawParams) => { self.onmessage({ data: { type: 'run', reqId: 1, code, globals, rawParams, answer: 'score' } }); return sent.pop(); };
};
const search = workerOf(workerMain), full = workerOf(workerMain.replace(FLAG, ''));

const { dates } = data, lastBefore = date => dates.findIndex(d => d >= date) - 1, lastRow = dates.length - 1;
const moneyOf = (a, b) => {
  const flows = {};
  for (let i = a + 1; i <= b; i++) if (dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7)) flows[dates[i]] = 500;
  const mid = dates[Math.floor((a + b) / 2)];
  flows[mid] = (flows[mid] || 0) - 4000;
  return flows;
};
const PERIODS = [['2010-01-01', '2026-01-01', false, {}], ['1995-01-01', '2005-01-01', true, {}], ['1986-01-01', null, false, {}], ['2018-06-01', '2023-03-01', true, { weeklyDisplay: true }]]
  .map(([from, to, money, show]) => {
    const a = lastBefore(from), b = to ? lastBefore(to) : lastRow;
    return { said: from + ' to ' + (to || 'the last day') + (money ? ', monthly money and a withdrawal' : '') + (show.weeklyDisplay ? ', weekly rows' : ''),
      globals: Object.assign({ initial: 10000, monthly: 0, annualRaise: 0, contributions: money ? moneyOf(a, b) : {}, startIdx: a, endIdx: b, entryDate: dates[a], exitDate: dates[b] }, show) };
  });

// 1. The flag arrives with a search's worker and not with the copy made without it.
const PROBE = '{ name: "probe", params: [], run(data, p) { return [{ date: data.dates[p.endIdx], value: p.scoreOnly === true ? 1 : 2, held: "CASH", shares: 0, cash: 1 }]; } }';
ck('a search tells the run (p.scoreOnly)', (search(PROBE, PERIODS[0].globals, {}).score || {}).final === 1);
ck('the copy without the line does not', (full(PROBE, PERIODS[0].globals, {}).score || {}).final === 2);

// 2. The runs are lighter with it.
const runOf = (n, scoreOnly) => {
  const s = strategyOf(n), g = PERIODS[0].globals;
  return s.run(data, Object.assign({}, defaultsOf(s), g, { contributions: {} }, scoreOnly ? { scoreOnly: true } : {}));
};
const days = PERIODS[0].globals.endIdx - PERIODS[0].globals.startIdx + 1;
const bare = runOf(57, true), bareFull = runOf(57, false);
ck('a bareStrategy entry (#57) writes the same rows in a search', bare.log.length === bareFull.log.length && bare.log.length > 0, bare.log.length + ' against ' + bareFull.log.length);
ck('and no words in them', bare.log.every(r => !('note' in r)) && bareFull.log.every(r => 'note' in r));
const fit = runOf(53, true), fitFull = runOf(53, false);
ck('the 1983 fit (#53) writes the same rows in a search', fit.log.length === fitFull.log.length && fit.log.length > 0, fit.log.length + ' against ' + fitFull.log.length);
ck('and no words in them', fit.log.every(r => !('note' in r)) && fitFull.log.every(r => 'note' in r));
ck('its full run writes a control point a day', fitFull.holdings.length === days, fitFull.holdings.length + ' for ' + days + ' days');
ck('its search writes fewer', fit.holdings.length > 1 && fit.holdings.length < days / 2, fit.holdings.length + ' for ' + days + ' days');

// 3. Every entry: the same answer with the flag as without it.
const same = (a, b) => {
  if (!a || !b) return false;
  if (a.error || b.error) return a.error === b.error;
  if (a.score === null || b.score === null) return a.score === b.score;
  return !!a.score && !!b.score && Object.is(a.score.final, b.score.final) && Object.is(a.score.dd, b.score.dd);
};
const said = (a) => (!a ? 'nothing' : a.error ? 'error: ' + a.error : a.score === null ? 'no score' : a.score ? a.score.final + ' / ' + a.score.dd : JSON.stringify(a).slice(0, 80));
const ns = Object.keys(CODE).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
const seen = new Set();
let runs = 0, scored = 0, errors = 0;
for (const n of ns) {
  const code = String(CODE[n]), s = strategyOf(n), D = defaultsOf(s), settings = settingsOf(s);
  const sets = [D];
  const runText = crypto.createHash('sha1').update(code.slice(code.search(/\brun\s*[(:]/))).digest('hex');
  if (!seen.has(runText)) {
    seen.add(runText);
    let seed = 23 + n; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < SETS; k++) {
      const v = {};
      for (const st of settings) {
        const options = (st.options || []).map(x => (x && typeof x === 'object' && 'value' in x ? x.value : x));
        if (options.length && rand() < 0.7) v[st.id] = options[Math.floor(rand() * options.length)];
      }
      sets.push(Object.assign({}, D, v));
    }
  }
  sets.forEach((v, si) => PERIODS.forEach((P, pi) => {
    if (si > 0 && pi !== 0 && pi !== si % PERIODS.length) return;   // a random set: the first period and one other
    const a = search(code, P.globals, v), b = full(code, P.globals, v);
    runs++; if (a && a.score) scored++; if (a && a.error) errors++;
    ck(`#${n} ${s.name}, ${P.said}, set ${si}`, same(a, b), 'search: ' + said(a) + '; full: ' + said(b));
  }));
}
ck('most runs gave a score', scored > runs * 0.8, scored + ' of ' + runs);

console.log(`${ns.length} entries, ${seen.size} different codes, ${runs} runs each way (${scored} with a score, ${errors} an error both ways)`);
console.log(failures ? `${failures} of ${checks} checks FAILED` : `all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
