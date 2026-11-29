/*
 * Library strategy #114 "Bare overextension, weekday switch": #26 "Bare overextension" with the switch into its short
 * fund only at the close of a chosen weekday (the user, 29 November 2026: "let's add rule, as buy sqqq on tuesday close
 * when overextended and make it a dropdown and include any day as an option ... create it as overextension copy"; the
 * #114 section of js/strategy-library-code.js). Pure Node. Checks, on the repo's own price history:
 *   1. its settings are #26's with "Switch day" after the short fund; SQQQ and Tuesday by default; any day and each
 *      weekday as choices;
 *   2. at any day with SOXS it trades as #26 does, row for row, with a lump sum and with contributions and a withdrawal;
 *   3. at each weekday: every switch into SQQQ comes at a close of that weekday over the line, none is missed, SQQQ is
 *      held only at closes over the line, the wait holds TQQQ, and every switch back comes at the first close not over
 *      the line, on any weekday;
 *   4. a switch day that is not a choice stops the run with its name;
 *   5. $100K once on 2010-2025, at Tuesday and at any day, as the card says; the card's rules.
 *
 *   node tests/library-overextension-weekday.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const { dates } = data, at = d => dates.findIndex(x => x >= d);
const A = at('2010-01-04') - 1, Z = at('2026-01-01') - 1, NOW = dates.length - 1;
const mine = strategyOf(114), base = strategyOf(26);
const run = (st, settings = {}, { contributions = {}, from = A, to = NOW } = {}) =>
  st.run(data, { ...defaultsOf(st), ...settings, initial: 100000, contributions, startIdx: from, endIdx: to, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((r, k) => r.value === b[k].value && r.held === b[k].held && r.action === b[k].action && r.note === b[k].note);
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay();
const DAYS = ['any', '1', '2', '3', '4', '5'], NAMES = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday' };

// ---- 1. The settings ----
{
  const ids = settingsOf(mine).map(p => p.id), was = settingsOf(base).map(p => p.id);
  ck('its name', mine.name === 'Bare overextension, weekday switch', mine.name);
  ck('#26\'s settings with the switch day after the short fund', ids.join() === [...was.slice(0, was.indexOf('park') + 1), 'entryDay', ...was.slice(was.indexOf('park') + 1)].join(), ids.join());
  const D = defaultsOf(mine), B = defaultsOf(base);
  ck('SQQQ and Tuesday by default, the rest #26\'s', D.park === 'sqqq' && D.entryDay === '2' && was.filter(id => id !== 'park').every(id => D[id] === B[id]), JSON.stringify(D));
  const day = settingsOf(mine).find(p => p.id === 'entryDay');
  ck('any day and each weekday as choices', day.options.map(o => o.value).join() === DAYS.join() && day.options[0].label === 'any day' && day.options[2].label === 'a Tuesday', JSON.stringify(day.options));
}

// ---- 2. Any day is #26 ----
{
  const asBase = { entryDay: 'any', park: 'soxs' }, money = { ...Object.fromEntries(dates.slice(A + 1, Z + 1).filter((d, k, all) => k === 0 || all[k - 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d, 3000])), '2020-06-15': -50000 };
  ck('any day with SOXS: #26, row for row, $100K once', sameRows(run(mine, asBase), run(base)));
  ck('and with contributions and a withdrawal', sameRows(run(mine, asBase, { contributions: money }), run(base, {}, { contributions: money })));
  ck('and at Tuesday it trades otherwise, so the checks above can fail', !sameRows(run(mine, { park: 'soxs' }), run(base)));
}

// ---- 3. Each weekday ----
for (const d of DAYS.slice(1)) {
  const log = run(mine, { entryDay: d }), thr = defaultsOf(mine).threshold;
  const overAt = k => log[k].overPct > thr;
  const ins = [], missed = [], wrongHold = [], waitNotTqqq = [], outs = [];
  log.forEach((r, k) => {
    if (k === 0) return;
    const prev = log[k - 1];
    if (r.held === 'SQQQ' && prev.held !== 'SQQQ' && !(weekday(r.date) === +d && overAt(k))) ins.push(r.date);
    if (prev.held === 'TQQQ' && overAt(k) && weekday(r.date) === +d && r.held !== 'SQQQ') missed.push(r.date);
    if (r.held === 'SQQQ' && !overAt(k)) wrongHold.push(r.date);
    if (overAt(k) && r.held !== 'SQQQ' && r.held !== 'TQQQ') waitNotTqqq.push(r.date + ' ' + r.held);
    if (prev.held === 'SQQQ' && r.held !== 'SQQQ' && overAt(k)) outs.push(r.date);
  });
  const switches = log.filter((r, k) => k > 0 && r.held === 'SQQQ' && log[k - 1].held !== 'SQQQ');
  ck(`${NAMES[d]}: its ${switches.length} switches into SQQQ, each at a ${NAMES[d]} close over the line, none missed`, switches.length > 20 && !ins.length && !missed.length, `${ins.slice(0, 3).join()} | missed ${missed.slice(0, 3).join()}`);
  ck(`${NAMES[d]}: SQQQ only at closes over the line, TQQQ while it waits, back at the first close not over it`, !wrongHold.length && !waitNotTqqq.length && !outs.length, `${wrongHold.slice(0, 3).join()} | ${waitNotTqqq.slice(0, 3).join()} | ${outs.slice(0, 3).join()}`);
  if (d === '2') {
    const wait = log.find(r => /^over the line; SQQQ at Tuesday's close$/.test(r.note || '')), sw = switches.find(r => /, at Tuesday's close$/.test(r.note || ''));
    ck('Tuesday: the waiting closes and the switches say so in the log', !!wait && !!sw, `${wait && wait.note} | ${sw && sw.note}`);
  }
}

// ---- 4. A day that is not a choice ----
{
  let message = '';
  try { run(mine, { entryDay: '6' }); } catch (e) { message = e.message; }
  ck('a switch day that is not a choice stops the run, naming it', /^Switch day: no such choice, 6$/.test(message), message);
}

// ---- 5. The figures and the card ----
{
  const once = (settings) => { const l = run(mine, settings, { to: Z }), yrs = (Date.parse(l.at(-1).date) - Date.parse(l[0].date)) / (365.25 * 864e5); let peak = 0, fall = 0;
    l.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); });
    return `${((Math.pow(l.at(-1).value / l[0].value, 1 / yrs) - 1) * 100).toFixed(1)}%, ${(fall * 100).toFixed(1)}%`; };
  ck('$100K once, 2010-2025, Tuesday: 67.8%, 81.3%', once({}) === '67.8%, 81.3%', once({}));
  ck('and any day: 77.7%, 81.3%', once({ entryDay: 'any' }) === '77.7%, 81.3%', once({ entryDay: 'any' }));
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
  const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
  vm.createContext(page);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);
  const card = page.LIBRARY.find(e => e.n === 114), order = page.LIBRARY.map(e => e.n);
  // Hidden on 29 November 2026 (the user: "no edge, remove it"): off the catalog, still runnable for saved copies.
  ck('the card: its name, runnable, hidden, beside Bare overextension', !!card && card.name === mine.name && card.runnable === true && card.hidden === true && order[order.indexOf(114) - 1] === 26, card && card.name);
  const facts = ['TQQQ', 'SQQQ', '54%', '240', 'Tuesday', 'any day'].filter(f => !card.rules.includes(f));
  ck('the card\'s rules name the funds, the line and the day', !facts.length, facts.join());
}

console.log(failures ? `${failures} failure(s)` : 'library-overextension-weekday: all checks pass');
process.exitCode = failures ? 1 : 0;
