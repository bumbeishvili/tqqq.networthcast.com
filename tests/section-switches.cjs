/*
 * Section switches (withSectionSwitches in js/saved-configs.js). The user, 18 December 2026: "I also want to explore
 * ability to turn on or off multiple strategy sections, so strategies have more flexibility, like big days or month
 * end dip"; of which sections: "Only rules it has". Pure Node: the worker's own source, as the page builds it, run on
 * the repo's price history from 2000. Checks:
 *   1. every library entry's settings take their switches, each right after its section's name and on by default;
 *   2. "10-25 - SOXL, TQQQ, QQQ": with every switch on, a run is the run without them; Big days turned off is its two
 *      settings at Off, whatever they hold, and the same for Month-end dip and Late-week SOXS;
 *   3. every switch of every entry, turned off, leaves out its whole section: no other setting of the section moves
 *      the run, save one marked switch: false, which another rule reads too (it stops moving once every rule is off:
 *      every setting at its off value, also one the Fit button leaves alone);
 *   4. "SOXL, TQQQ, QQQ - steady fit" has no switch on the three sections its Fit button leaves alone.
 *
 *   node tests/section-switches.cjs
 */
const { CODE, data, strategyOf } = require('./library-harness.cjs');
const { text, fnText, constText, switchParts } = require('./worker-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };

// The worker as the page builds it (newCustomWorker), answering with a run's final value and max drawdown.
const saved = text('saved-configs.js'), metrics = text('metrics.js'), analytics = text('analytics.js');
const sent = [], self = { postMessage: (m) => sent.push(m) };
new Function('self', [fnText(metrics, 'computeDailyMaxDrawdownMulti'), constText(metrics, 'DD_ASSET_KEYS'), fnText(metrics, 'buildCustomDDControls'),
  fnText(analytics, 'computeMaxDrawdown'), fnText(saved, 'runEndHoldings'), switchParts()].join('\n') + '\n(' + fnText(saved, 'customWorkerMain') + ')()')(self);
self.onmessage({ data: { type: 'data', data } });
const { dates } = data, START = dates.findIndex(d => d >= '2000-01-03') - 1, END = dates.length - 1;
const globals = { initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: START, endIdx: END, entryDate: dates[START], exitDate: dates[END] };
const score = (code, rawParams) => {
  self.onmessage({ data: { type: 'run', reqId: 1, code, globals, rawParams, answer: 'score' } });
  const answer = sent.pop();
  if (answer.error) throw new Error(answer.error);
  return answer.score ? answer.score.final + '|' + answer.score.dd : 'no row';
};
const { withSectionSwitches, fitOffValue } = new Function(switchParts() + '\nreturn { withSectionSwitches, fitOffValue };')();
const settingsOf = (n) => withSectionSwitches(JSON.parse(JSON.stringify(strategyOf(n).params)));
const entries = Object.keys(CODE).map(Number).filter(n => Array.isArray(strategyOf(n).params));

// ---- 1. Every entry takes its switches ----
const switched = new Map();   // entry -> its settings with the switches
const unread = [];
entries.forEach((n) => { try { switched.set(n, settingsOf(n)); } catch (e) { unread.push(`#${n}: ${e.message}`); } });
ck(`all ${entries.length} entries take their switches`, !unread.length, unread.join(' | '));
const all = [...switched].flatMap(([n, schema]) => schema.map((sp, k) => ({ n, schema, sp, k })).filter(x => x.sp && x.sp.control === 'switch'));
const misplaced = all.filter(({ schema, sp, k }) => !(schema[k - 1] && schema[k - 1].section === sp.id.slice(3)) || sp.default !== true);
ck(`${all.length} switches in ${new Set(all.map(x => x.n)).size} entries, each right after its section's name and on`, all.length > 0 && !misplaced.length,
  misplaced.map(x => `#${x.n} ${x.sp.id}`).join(', '));

// ---- 2. "10-25 - SOXL, TQQQ, QQQ" ----
const FIT = 74;
const ON = Object.fromEntries(switched.get(FIT).filter(sp => sp && sp.control === 'switch').map(sp => [sp.id, true]));
ck('"10-25 - SOXL, TQQQ, QQQ": every switch on runs as the strategy with none', score(CODE[FIT], ON) === score(CODE[FIT], {}));
[['Big days', { bigRise: 0, bigDrop: 0 }, { bigRise: 5.5, bigDrop: 10 }], ['Month-end dip', { dipDay: 0 }, { dipDay: 2, dipUnder: 30 }],
  ['Late-week SOXS', { lateFund: 'off' }, { lateFund: 'sqqq', lateOutDay: 4 }]].forEach(([section, offs, held]) => {
  const off = score(CODE[FIT], { ['on:' + section]: false, ...held });
  ck(`"10-25 - SOXL, TQQQ, QQQ": ${section} turned off is ${JSON.stringify(offs)}, whatever its settings hold`, off === score(CODE[FIT], offs) && off !== score(CODE[FIT], {}));
});

// ---- 3. Every switch turned off leaves out its whole section ----
// A setting tried at its first and its last choice that differ from its default.
const triesOf = (sp) => {
  const values = (Array.isArray(sp.options) ? sp.options.map(o => (o && typeof o === 'object' ? o.value : o)) : sp.type === 'bool' ? [true, false] : []);
  const at = String(sp.default && typeof sp.default === 'object' ? sp.default.value : sp.default);
  return [...new Set([values.find(v => String(v) !== at), [...values].reverse().find(v => String(v) !== at)])].filter(v => v !== undefined);
};
let tried = 0;
const leaks = [], shared = [];
all.forEach(({ n, schema, sp: sw, k }) => {
  const end = schema.findIndex((sp, j) => j > k && sp && sp.id == null && sp.section);
  const section = schema.slice(k + 1, end < 0 ? schema.length : end).filter(sp => sp && sp.id != null && !(sp.id in sw.offs));
  if (!section.length) return;
  const allOff = Object.fromEntries(schema.filter(sp => sp && sp.id != null).map(sp => [sp.id, fitOffValue({ ...sp, fit: true })]).filter(([, v]) => v !== undefined));
  const base = score(CODE[n], { [sw.id]: false }), bare = score(CODE[n], allOff);
  section.forEach(sp => triesOf(sp).some((v) => {
    tried++;
    if (score(CODE[n], { [sw.id]: false, [sp.id]: v }) === base) return false;
    // Only a setting marked switch: false may move it, and only through other rules: with every rule off it must not.
    (sp.switch === false && score(CODE[n], { ...allOff, [sp.id]: v }) === bare ? shared : leaks).push(`#${n} ${sw.id.slice(3)}: ${sp.id} at ${v}`);
    return true;
  }));
});
ck(`turned off, no other setting of a section moves its run (${tried} runs)`, !leaks.length, leaks.join(' | '));
console.log(`        marked switch: false and read by other rules, so they still move the run: ${shared.join(' | ') || 'none'}`);

// ---- 4. "SOXL, TQQQ, QQQ - steady fit" ----
const steady = switched.get(71).filter(sp => sp && sp.control === 'switch').map(sp => sp.id.slice(3));
ck('"SOXL, TQQQ, QQQ - steady fit": no switch on Ceiling, Bear market or Credit veto; Big days and Month-end dip have theirs',
  !steady.some(s => /^(Ceiling|Bear market|Credit veto)/.test(s)) && steady.includes('Big days') && steady.includes('Month-end dip'), steady.join(', '));

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
