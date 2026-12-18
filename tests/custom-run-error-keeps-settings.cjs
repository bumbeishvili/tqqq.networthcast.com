/*
 * A custom strategy's run that stops with an error still sends its settings back (customWorkerMain in
 * js/saved-configs.js), so the panel can show the setting that stopped it. Before 11 December 2026 the error went
 * back alone: a Three-way rotation copy saved with a slot's signal at "none" (an option that entry lost that day)
 * showed "Couldn't run it" and no setting to set right. Pure Node: the worker's own source, run here on the repo's
 * price history. Checks:
 *   1. a run that works sends its settings and no error;
 *   2. the same code stopped by a setting sends the error and the same settings;
 *   3. #95 with every slot at none, which its own dropdowns allow, does too;
 *   4. code that cannot be read sends the error and no settings, not those of the code read before it.
 *
 *   node tests/custom-run-error-keeps-settings.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data } = require('./library-harness.cjs');
const { switchParts } = require('./worker-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };

// A top-level function of js/saved-configs.js, as the page hands it to the worker: from its first line to the first
// line that is a closing brace alone.
const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'saved-configs.js'), 'utf8');
function functionText(name) {
  const from = source.indexOf(`\nfunction ${name}(`), to = source.indexOf('\n}\n', from);
  if (from < 0 || to < 0) throw new Error(`js/saved-configs.js has no top-level function ${name}`);
  return source.slice(from + 1, to + 2);
}
const sent = [], worker = { self: { postMessage: (m) => sent.push(m) } };
vm.createContext(worker);
vm.runInContext(functionText('runEndHoldings') + '\n' + switchParts() + '\n(' + functionText('customWorkerMain') + ')()', worker);
worker.self.onmessage({ data: { type: 'data', data } });

const { dates } = data, at = d => dates.findIndex(x => x >= d), START = at('2010-01-04') - 1, END = at('2026-01-01') - 1;
const globals = { initial: 100000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: START, endIdx: END, entryDate: dates[START], exitDate: dates[END] };
let asked = 0;
function ask(code, rawParams) {
  const reqId = ++asked;
  worker.self.onmessage({ data: { type: 'run', reqId, code, globals, rawParams: rawParams || {} } });
  const answer = sent.pop();
  if (!answer || answer.reqId !== reqId) throw new Error('the worker did not answer run ' + reqId);
  return answer;
}
const idsOf = (answer) => (answer.schema || []).filter(sp => sp && sp.id != null).map(sp => sp.id).join();

// ---- 1. A run that works ----
const good = ask(CODE[270]);
ck('#270 at its defaults: it runs, with its settings', !good.error && good.log.length > 100 && idsOf(good) === 'lookback,sig1,hold1,sig2,hold2,sig3,hold3,level,park,when,splitDays,cashRate,tradeCost', good.error || idsOf(good));

// ---- 2. The same code, stopped by a setting ----
const stopped = ask(CODE[270], { sig3: 'none' });
ck('#270 with slot 3 at "none": the run stops, saying which slot', stopped.error === 'Slot 3 needs a signal fund' && !stopped.log, stopped.error);
ck('#270 with slot 3 at "none": its settings come back with the error', JSON.stringify(stopped.schema) === JSON.stringify(good.schema), idsOf(stopped));

// ---- 3. #95 with every slot at none ----
const four = ask(CODE[95], { sig1: 'none', sig2: 'none', sig3: 'none', sig4: 'none' });
ck('#95 with every slot at none: the error and its settings', four.error === 'The rotation needs at least one slot with a signal fund' && idsOf(four).split(',').includes('sig4') && idsOf(four).split(',').length === 15, `${four.error} | ${idsOf(four)}`);

// ---- 4. Code that cannot be read ----
const unread = ask('this is not a strategy {');
ck('unreadable code: an error and no settings', /Could not read a strategy/.test(unread.error || '') && unread.schema == null, `${unread.error} | ${idsOf(unread)}`);
ck('after it, the code read before runs as it did', JSON.stringify(ask(CODE[270]).log.at(-1)) === JSON.stringify(good.log.at(-1)));

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
