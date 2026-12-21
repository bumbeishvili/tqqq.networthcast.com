/*
 * Stitched strategies (stitchCode in js/strategy-library-code.js; the window is js/strategy-stitcher.js). The user,
 * 21 December 2026: "I want to create some kind of strategy assembler/stitcker, where I will drag drops strategies
 * and then click fit/run that will start fitting". Pure Node: the worker's own source, as the page builds it, on the
 * repo's price history, 2010-2025, $10,000 once. Checks:
 *   1. every fund the app carries has its stock count (STITCH_STOCK_RISK);
 *   2. a stitch of one strategy is that strategy's own run, for every library entry the catalog shows: the same
 *      end value and worst fall, the stitched strategy trading at one close;
 *   3. a layer turned Off, and a layer that is the base itself, leave the base's run as it is;
 *   4. the lead: on every day of a stitch of three, the strategy followed is the one the rule names, worked out
 *      here from each strategy's own run, and the stitched strategy holds what that one holds; the same with each
 *      role having the last word, and with layers that work only in an uptrend or only in a downtrend;
 *   5. every shown entry runs as a base and as a layer;
 *   6. a run answers the same from a worker that has run other settings before (the runs it keeps) as from a new one;
 *   7. the lead passing between two funds takes two days by default and one close when set so; money added every\n *      month is all counted and changes no day's lead;\n *  10. the signal chart: a combined strategy draws each strategy's own lines, its trades marked in their panels;
 *   8. the settings: each strategy's own under its heading, a layer's hidden while its role is Off, no two ids alike;\n *   9. the kinds: every shown entry has one (STRATEGY_KINDS in js/strategy-library.js).
 *
 *   node tests/strategy-stitch.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data, strategyOf, defaultsOf } = require('./library-harness.cjs');
const { text, fnText, constText, switchParts } = require('./worker-harness.cjs');
const { stitchCode, stitchName, STITCH_STOCK_RISK, STITCH_ROLES, STITCH_GATES } = CODE;

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };

// The catalog's cards (js/strategy-library.js to the line that hides the families off the catalog): the entries shown.
const cardsText = text('strategy-library.js'), cardsEnd = cardsText.indexOf('\n', cardsText.indexOf('STRATEGY_LIBRARY.forEach(e => { if (HIDDEN_NAME_PREFIXES'));
const cardsCtx = vm.createContext({ window: { STRATEGY_CODE: CODE, STRATEGY_CODE_COPIES: [] } });
vm.runInContext(cardsText.slice(0, cardsEnd) + '\n;this.cards = STRATEGY_LIBRARY; this.kinds = STRATEGY_KINDS;', cardsCtx);
const shown = cardsCtx.cards.filter(card => !card.hidden && CODE[card.n]).map(card => ({ n: card.n, name: card.name, kind: card.kind }));
const byName = (name) => { const hit = shown.find(card => card.name === name); if (!hit) throw new Error('no shown entry ' + name); return hit; };

// The worker as the page builds it (newCustomWorker).
const newWorker = () => {
  const saved = text('saved-configs.js'), metrics = text('metrics.js'), analytics = text('analytics.js');
  const sent = [], self = { postMessage: (m) => sent.push(m) };
  new Function('self', [fnText(metrics, 'computeDailyMaxDrawdownMulti'), constText(metrics, 'DD_ASSET_KEYS'), fnText(metrics, 'buildCustomDDControls'),
    fnText(analytics, 'computeMaxDrawdown'), fnText(saved, 'runEndHoldings'), switchParts()].join('\n') + '\n(' + fnText(saved, 'customWorkerMain') + ')()')(self);
  self.onmessage({ data: { type: 'data', data } });
  return (code, rawParams, answer, more) => {
    self.onmessage({ data: { type: 'run', reqId: 1, code, globals: Object.assign({}, globals, more), rawParams, answer } });
    const got = sent.pop();
    if (got.error) throw new Error(got.error);
    return got;
  };
};
const { dates } = data, START = dates.findIndex(d => d >= '2010-01-01'), END = dates.findIndex(d => d > '2025-12-31') - 1;
const globals = { initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: START, endIdx: END, entryDate: dates[START], exitDate: dates[END] };
const worker = newWorker();
const score = (code, rawParams, run = worker) => { const { score: s } = run(code, rawParams || {}, 'score'); return s ? [s.final, s.dd] : null; };
const close = (a, b, tol) => a && b && Math.abs(a[0] / b[0] - 1) <= tol && Math.abs(a[1] - b[1]) <= tol;
const said = (s) => s ? `$${Math.round(s[0]).toLocaleString('en-US')} / ${(s[1] * (Math.abs(s[1]) <= 1 ? 100 : 1)).toFixed(2)}%` : 'no row';
// A layer works on every day unless the test names its days.
const stitch = (parts) => stitchCode(parts.map((part, k) => (k ? { gate: 'always', ...part } : part)), stitchName(parts.map(part => part.name)));

console.log('\n1. Stock counts');
ck('every fund has one', LIVE_FUNDS.every(f => typeof STITCH_STOCK_RISK[f] === 'number'), LIVE_FUNDS.filter(f => typeof STITCH_STOCK_RISK[f] !== 'number').join(', '));

console.log('\n2. A stitch of one strategy is that strategy');
// A run's value after every close, read off a row a day.
const valuesOf = (code, rawParams) => worker(code, rawParams || {}, 'values', { dailyDisplay: true }).log;
const SAME = 1e-9, off = [], twoDay = [], failed = [];
let made = 0, worst = 0;
for (const card of shown) {
  let own, one, two;
  try {
    own = valuesOf(CODE[card.n]);
    const code = stitch([card]);
    made++;
    one = valuesOf(code, { splitDays: false }); two = valuesOf(code);
  } catch (e) { failed.push(`${card.name}: ${e.message.slice(0, 140)}`); continue; }
  const gapOf = (mine) => mine.length !== own.length ? Infinity : mine.reduce((max, row, k) => Math.max(max, row.date === own[k].date ? Math.abs(row.value / own[k].value - 1) : Infinity), 0);
  worst = Math.max(worst, gapOf(one));
  if (!(gapOf(one) <= SAME)) off.push(`${card.name}: ${own.length} days against ${one.length}, furthest apart ${(gapOf(one) * 100).toExponential(2)}%`);
  if (!(gapOf(two) <= SAME)) twoDay.push(card.name);
}
ck(`all ${shown.length} shown entries stitch and run`, !failed.length && made === shown.length, failed.join(' | '));
ck(`each stitched alone has its own run's value after every close (furthest apart ${(worst * 100).toExponential(1)}%)`, !off.length, off.join(' | '));
ck('and the same with the two-day switch: one strategy never passes the lead', !twoDay.length, twoDay.join(', '));

console.log('\n3. A layer that changes nothing');
const base = byName('Bare trend line'), layer = byName('Bare RSI overheat'), filler = byName('Bare Williams %R dip');
const alone = score(stitch([base]));
const pair = stitch([base, { ...layer, role: 'exit' }]);
ck('a layer turned Off is the base alone', close(alone, score(pair, { s1_role: 'off' }), SAME), `${said(alone)} against ${said(score(pair, { s1_role: 'off' }))}`);
ck('the base as its own exit is the base alone', close(alone, score(stitch([base, { ...base, role: 'exit' }])), SAME));
ck('the base as its own fill is the base alone', close(alone, score(stitch([base, { ...base, role: 'fill' }])), SAME));
ck('an exit layer changes the run', !close(alone, score(pair), 1e-6), said(score(pair)));

console.log('\n4. The lead');
// Each strategy's own run, a row a day: the stock it holds after each close, from the fund its row names.
const three = [base, { ...layer, role: 'exit' }, { ...filler, role: 'fill' }];
const stockOf = (card) => {
  const s = strategyOf(card.n), rows = s.run(data, { ...defaultsOf(s), ...globals, cashRate: 2, tradeCost: 0.1, dailyDisplay: true }, {});
  const log = Array.isArray(rows) ? rows : rows.log, by = new Map(log.map(r => [r.date, r]));
  return dates.slice(START, END + 1).map((date) => {
    const r = by.get(date), fund = r.held.toLowerCase();
    return { held: r.held, stock: fund === 'cash' ? 0 : STITCH_STOCK_RISK[fund] * (r.shares * data[fund][dates.indexOf(date)]) / r.value };
  });
};
const own3 = three.map(stockOf);
// The trend after each close, worked out here: QQQ's close against the plain average of its last `span` closes.
const trendOf = (span) => dates.slice(START, END + 1).map((date, d) => {
  const i = START + d, mean = data.qqq.slice(i - span + 1, i + 1).reduce((s, v) => s + v, 0) / span;
  return { up: data.qqq[i] > mean, near: Math.abs(data.qqq[i] / mean - 1) < 1e-9 };
});
// Each case: the days of the two layers (the sell block, the buy block) and the settings the run is given.
const LEAD_CASES = [
  { name: 'the sell block has the last word (the default)', gates: ['always', 'always'], raw: {}, last: 'exit', span: 200 },
  { name: 'the buy block has the last word', gates: ['always', 'always'], raw: { lastWord: 'fill' }, last: 'fill', span: 200 },
  { name: 'the sell block only in an uptrend, the buy block only in a downtrend', gates: ['up', 'down'], raw: {}, last: 'exit', span: 200 },
  { name: 'the sell block only in a downtrend, on a 100-day trend', gates: ['down', 'always'], raw: { trendDays: 100 }, last: 'exit', span: 100 },
];
const ledBy = {};
for (const c of LEAD_CASES) {
  const parts = three.map((part, k) => (k ? { ...part, gate: c.gates[k - 1] } : part)), trend = trendOf(c.span);
  const full = worker(stitch(parts), { splitDays: false, ...c.raw }, undefined, { dailyDisplay: true }).log;
  const asked = [1, 2].filter(k => parts[k].role !== c.last).concat([1, 2].filter(k => parts[k].role === c.last));
  let wrongLead = 0, wrongHeld = 0, firstWrong = '', kept = 0, near = 0;
  const leads = {};
  full.forEach((row, d) => {
    if (trend[d].near) { near++; return; }
    let lead = 0;
    for (const k of asked) {
      const wants = parts[k].role === 'exit' ? own3[k][d].stock < own3[lead][d].stock - 0.05 : own3[k][d].stock > own3[lead][d].stock + 0.05;
      if (parts[k].gate !== 'always' && trend[d].up !== (parts[k].gate === 'up')) { if (wants) kept++; continue; }
      if (wants) lead = k;
    }
    leads[parts[lead].name] = (leads[parts[lead].name] || 0) + 1;
    if (row.lead !== parts[lead].name) { wrongLead++; firstWrong = firstWrong || `${row.date}: follows ${row.lead}, the rule names ${parts[lead].name}`; }
    if (row.held !== own3[lead][d].held) { wrongHeld++; firstWrong = firstWrong || `${row.date}: holds ${row.held}, ${parts[lead].name} holds ${own3[lead][d].held}`; }
  });
  ledBy[c.name] = leads;
  ck(`${c.name}: a row a day, and every day follows the strategy the rule names`, full.length === END - START + 1 && wrongLead === 0 && near === 0, `${full.length} rows, ${wrongLead} days, ${near} days on the average itself; ${firstWrong}`);
  ck('  and holds what that strategy holds', wrongHeld === 0, `${wrongHeld} days; ${firstWrong}`);
  if (c.gates.some(gate => gate !== 'always')) ck(`  its days kept a block from taking over on ${kept} days`, kept > 0);
  console.log('        days led: ' + Object.entries(leads).map(([name, n]) => `${name} ${n}`).join(', '));
}
ck('each of the three leads on some days', Object.keys(ledBy[LEAD_CASES[0].name]).length === 3, JSON.stringify(ledBy[LEAD_CASES[0].name]));
ck('the last word changes some days', JSON.stringify(ledBy[LEAD_CASES[0].name]) !== JSON.stringify(ledBy[LEAD_CASES[1].name]));

console.log('\n5. Every shown entry as a base and as a layer');
const broken = [];
for (const card of shown) {
  for (const [what, parts] of [['base', [card, { ...layer, role: 'exit' }]], ['exit', [base, { ...card, role: 'exit' }]], ['fill', [base, { ...card, role: 'fill' }]]]) {
    try { if (!score(stitch(parts))) broken.push(`${card.name} as ${what}: no row`); } catch (e) { broken.push(`${card.name} as ${what}: ${e.message.slice(0, 120)}`); }
  }
}
ck(`${shown.length} entries, three places each`, !broken.length, broken.join(' | '));

console.log('\n6. The runs a worker keeps');
const code3 = stitch(three), sets = [{}, { m0_window: 100 }, { m1_oh: 85 }, { m2_park: 'qqq' }, { s1_role: 'fill' }, { s2_role: 'off' }, { m0_window: 100, m1_oh: 85 }, {}, { cashRate: 4 }, { tradeCost: 0 }];
const warm = sets.map(set => score(code3, set)), cold = sets.map(set => score(code3, set, newWorker()));
const differ = sets.filter((set, k) => !close(warm[k], cold[k], 0));
ck(`${sets.length} sets answer the same from a worker that ran the others before`, !differ.length, differ.map(set => JSON.stringify(set)).join(' '));
ck('a changed setting changes the answer', new Set(warm.map(s => s.join('|'))).size >= 7, `${new Set(warm.map(s => s.join('|'))).size} different answers of ${sets.length} sets`);
const t0 = Date.now(); for (let k = 0; k < 20; k++) score(code3, { m0_window: 100 + k });
console.log(`        a run that changes one strategy's setting: ${((Date.now() - t0) / 20).toFixed(1)} ms; the three strategies alone: ${three.map(part => { const t = Date.now(); for (let k = 0; k < 5; k++) score(CODE[part.n]); return ((Date.now() - t) / 5).toFixed(1); }).join(' + ')} ms`);

console.log('\n7. The lead passing over two days, and money added every month');
// The base waits in cash or holds TQQQ; the fill holds QQQ between its trades, so the lead passes between QQQ and TQQQ.
const passing = stitch([base, { ...byName('Bare Turnaround day'), role: 'fill' }]);
const rowsOf = (rawParams, more) => worker(passing, rawParams, undefined, { dailyDisplay: true, ...more }).log;
const twoDays = rowsOf({}), oneClose = rowsOf({ splitDays: false });
const firstLegs = twoDays.map((row, k) => ({ row, next: twoDays[k + 1] })).filter(({ row }) => /at the next close/.test(row.note || ''));
ck(`a pass between two funds sells at one close and buys at the next (${firstLegs.length} times)`, firstLegs.length > 20 && firstLegs.every(({ row, next }) => row.held === 'CASH' && next && next.held !== 'CASH' && /Bought/.test(next.note || '')),
  firstLegs.filter(({ row, next }) => !(row.held === 'CASH' && next && next.held !== 'CASH')).slice(0, 2).map(({ row, next }) => `${row.date} ${row.held} -> ${next && next.held}`).join('; '));
ck('at one close it never waits', !oneClose.some(row => /at the next close/.test(row.note || '')) && oneClose.filter(row => row.action === 'switch').length > 20);
const monthly = {};
dates.slice(START + 1, END + 1).forEach((date, k, all) => { if (k && date.slice(0, 7) !== all[k - 1].slice(0, 7)) monthly[date] = 500; });
const paid = Object.values(monthly).reduce((a, b) => a + b, 0);
const withMoney = rowsOf({}, { contributions: monthly }), last = withMoney[withMoney.length - 1];
ck(`$500 a month: all of it is counted ($${(globals.initial + paid).toLocaleString('en-US')} put in)`, Math.abs(last.invested - globals.initial - paid) < 1e-6, String(last.invested));
ck('and the run ends above the run without it', last.value > twoDays[twoDays.length - 1].value && withMoney.every(row => row.cash > -1e-6 && isFinite(row.value)));
// Money alone must not move the lead or the parts held: a strategy of the list runs on the start money.
const sameLead = withMoney.every((row, k) => row.lead === twoDays[k].lead && row.held === twoDays[k].held);
ck('money added changes no day\'s lead and no day\'s funds', sameLead);
// One strategy stitched alone, with the money added, against its own run with it. Not held to it: a strategy whose
// rule reads its own money (its parts with money added are not its parts on the start money alone), and three whose
// own run loses a deposit made on the day of a sale (their sale writes the cash anew: found here, 21 December 2026).
const READS_ITS_MONEY = ['9sig', '10-25 - 9sig · max return', 'Bare Growth target', 'Bare CPPI', 'Bare Fixed mix', 'Bare volatility targeting'];
const LOSES_A_DEPOSIT = ['Bare trend line', 'Bare golden cross', 'Bare Petrou weekly MACD'];
const apart = [], noted = [];
for (const card of shown) {
  const mine = worker(stitch([card]), {}, 'values', { dailyDisplay: true, monthly: 500, contributions: monthly }).log, own = worker(CODE[card.n], {}, 'values', { dailyDisplay: true, monthly: 500, contributions: monthly }).log;
  const gap = mine.length !== own.length ? Infinity : mine.reduce((max, row, k) => Math.max(max, Math.abs(row.value / own[k].value - 1)), 0);
  if (READS_ITS_MONEY.includes(card.name) || LOSES_A_DEPOSIT.includes(card.name)) noted.push(`${card.name} ${(gap * 100).toFixed(2)}%`);
  else if (!(gap <= 1e-6)) apart.push(`${card.name} ${(gap * 100).toFixed(4)}%`);
}
ck(`with $500 a month, ${shown.length - noted.length} strategies stitched alone have their own run's value after every close`, !apart.length, apart.join(', '));
console.log('        furthest apart, the others: ' + noted.join(', '));

console.log('\n8. The settings');
const { withSectionSwitches } = new Function(switchParts() + '\nreturn { withSectionSwitches };')();
const mod = new Function('"use strict"; return (' + code3 + '\n);')(), schema = withSectionSwitches(JSON.parse(JSON.stringify(mod.params)));
const ids = schema.filter(sp => sp.id != null).map(sp => sp.id);
ck('no two settings share an id', new Set(ids).size === ids.length);
ck('the name line read off the code is the stitched strategy\'s own', CODE.libraryEntryOf(code3) === null && mod.name === stitchName(three.map(part => part.name)));
three.forEach((part, k) => {
  const own = strategyOf(part.n).params.filter(sp => sp.id != null && !['cashRate', 'tradeCost'].includes(sp.id)).map(sp => `m${k}_${sp.id}`);
  ck(`${part.name}: its ${own.length} settings are there`, own.every(id => ids.includes(id)), own.filter(id => !ids.includes(id)).join(', '));
  if (k) ck(`${part.name}: each shows only while its role is not Off`, schema.filter(sp => sp.id != null && sp.id.startsWith(`m${k}_`)).every(sp => sp.when && String(sp.when[`s${k}_role`]) === STITCH_ROLES.map(r => r.value).join(',')));
});
const shownWhile = (sp, k) => sp.when && String(sp.when[`s${k}_role`]) === STITCH_ROLES.map(r => r.value).join(',');
ck('each layer has its days, shown only while its role is not Off', [1, 2].every(k => { const sp = schema.find(s => s.id === `s${k}_gate`); return sp && shownWhile(sp, k) && String(sp.options.map(o => o.value)) === String(STITCH_GATES.map(g => g.value)); }));
const idsOf = (parts) => new Function('"use strict"; return (' + stitch(parts) + '\n);')().params.filter(sp => sp.id != null).map(sp => sp.id);
const trendAndLast = (parts) => ['trendDays', 'lastWord'].filter(id => idsOf(parts).includes(id)).join('+') || 'neither';
ck('the trend setting comes with the first block, the last word with the second', trendAndLast([base]) === 'neither' && trendAndLast(three.slice(0, 2)) === 'trendDays' && trendAndLast(three) === 'trendDays+lastWord',
  [[base], three.slice(0, 2), three].map(trendAndLast).join(' | '));
const big = stitch([byName('10-25 - stretch, defence, dip'), { ...byName('10-25 - Late-week + overextended'), role: 'fill' }]);
const bigSchema = withSectionSwitches(JSON.parse(JSON.stringify(new Function('"use strict"; return (' + big + '\n);')().params)));
const layerSwitches = bigSchema.filter(sp => sp.control === 'switch' && sp.id.includes('2. '));
ck(`a layer's ${layerSwitches.length} section switches are out of a search while its role is Off`, layerSwitches.length > 0 && layerSwitches.every(sp => sp.when && sp.when.s1_role));

console.log('\n9. The kinds');
const kindValues = cardsCtx.kinds.map(kind => kind.value), listed = cardsCtx.kinds.flatMap(kind => kind.cards);
ck(`each of the ${shown.length} shown entries has a kind`, shown.every(card => kindValues.includes(card.kind)), shown.filter(card => !kindValues.includes(card.kind)).map(card => card.name).join(', '));
ck('no strategy is listed under two kinds, and every number listed is a shown entry', new Set(listed).size === listed.length && listed.every(n => shown.some(card => card.n === n)), listed.filter((n, i) => listed.indexOf(n) !== i || !shown.some(card => card.n === n)).join(', '));

console.log('\n10. The signal chart');
// The page's own run (no search): its log rows and its signal lines, as the worker hands them to the page.
const pageRun = (code, rawParams) => worker(code, rawParams || {});
const groupsOf = (lines) => [...new Set((lines || []).map(l => l.group || ''))];
const numbersOf = (log, key) => log.filter(r => typeof r[key] === 'number' && isFinite(r[key]));
{
  // a. Each shown entry combined alone draws its own chart's lines: the same count, labels and units, the same
  //    value on every date both logs have, its marks in the panels its own rows name, and the page's run ends on
  //    the search's value.
  const wrong = [], few = [], markWrong = [], endWrong = [];
  let compared = 0, marks = 0, linesSeen = 0;
  for (const card of shown) {
    const own = pageRun(CODE[card.n]), code = stitch([card]), got = pageRun(code), ownLines = own.lines || [], lines = got.lines || [];
    const ownByDate = new Map(own.log.map(r => [r.date, r]));
    const aloneGroups = groupsOf(ownLines).filter(g => ownLines.filter(l => (l.group || '') === g).length === 1);
    // A panel's name: at most 40 characters, as the page cuts a line's group.
    const cut = (name) => name.length > 40 ? name.slice(0, 39) + '…' : name;
    const nameOf = (g) => cut(aloneGroups.includes(g) ? (g || ownLines.find(l => (l.group || '') === g).label) : `1. ${g || card.name}`);
    if (lines.length !== ownLines.length) { wrong.push(`${card.name}: ${lines.length} lines against its own ${ownLines.length}`); continue; }
    // The panels in its own chart's order (the order its groups first appear), each panel's lines in its order.
    const order = (list, groupOf) => groupsOf(list).flatMap(g => list.filter(l => (l.group || '') === g).map(l => groupOf(l) + ' / ' + l.label));
    if (String(order(lines, l => l.group)) !== String(order(ownLines, l => nameOf(l.group || '')))) { wrong.push(`${card.name}: its panels are ${groupsOf(lines).join(', ')}`); continue; }
    ownLines.forEach((ln) => {
      const mine = lines.find(l => l.key === `m0_${ln.key}`);
      linesSeen++;
      if (!mine || mine.label !== ln.label || mine.unit !== ln.unit || mine.group !== nameOf(ln.group || '') || !!mine.tall !== !!ln.tall || !!mine.linear !== !!ln.linear) { wrong.push(`${card.name}: line ${ln.key} is ${JSON.stringify(mine)}`); return; }
      let same = 0;
      for (const row of got.log) {
        const at = ownByDate.get(row.date);
        if (!at) continue;
        const a = at[ln.key], b = row[mine.key];
        if (typeof a === 'number' ? !(typeof b === 'number' && Math.abs(a - b) <= 1e-9 * Math.abs(a)) : (typeof b === 'number')) { wrong.push(`${card.name}: ${ln.key} on ${row.date} is ${b}, its own ${a}`); return; }
        if (typeof a === 'number') same++;
      }
      compared += same;
      if (same < Math.min(2, numbersOf(own.log, ln.key).length)) few.push(`${card.name}: ${ln.key} compared on ${same} days`);
    });
    for (const row of got.log) {
      const at = ownByDate.get(row.date);
      if (row.firedBy == null || !at || at.firedBy == null) continue;
      marks++;
      if (row.firedBy !== nameOf(at.firedBy) || (at.markOn != null && row.markOn !== `m0_${at.markOn}`)) markWrong.push(`${card.name} ${row.date}: ${row.firedBy} / ${row.markOn}, its own ${at.firedBy} / ${at.markOn}`);
    }
    const s = score(code), last = got.log[got.log.length - 1].value;
    if (!(Math.abs(last / s[0] - 1) <= SAME)) endWrong.push(`${card.name}: $${Math.round(last)} against $${Math.round(s[0])}`);
  }
  ck(`each of the ${shown.length} shown entries combined alone has its own chart's lines (${linesSeen} lines, ${compared} values the same)`, !wrong.length && linesSeen > 150, wrong.slice(0, 6).join(' | '));
  ck('each line was compared on two days at least', !few.length, few.slice(0, 6).join(' | '));
  ck(`its marks are in the panels its own rows name (${marks} marks)`, !markWrong.length && marks > 1000, markWrong.slice(0, 6).join(' | '));
  ck('the page\'s run ends on the search\'s value', !endWrong.length, endWrong.join(' | '));
}
{
  // b. The user's example of 21 December 2026.
  const example = [byName('Bare Strong day'), { ...byName('SMA 200'), role: 'fill', gate: 'up' }, { ...byName('Bare seasonal'), role: 'exit', gate: 'up' },
    { ...byName('Bare Donchian breakout'), role: 'fill', gate: 'down' }, { ...byName('Bare dual momentum'), role: 'fill', gate: 'down' }];
  const code = stitch(example), got = pageRun(code), panels = groupsOf(got.lines);
  console.log('        panels: ' + panels.join(' | '));
  const expected = ['BRKB price', '1. Strong Tuesday, SPY', '2. QQQ trend', '2. Bubble brake', 'TQQQ price', '4. Bare Donchian breakout', '5. Dual momentum', 'Uptrend and downtrend'];
  ck(`the example draws ${expected.length} panels, TQQQ's price once`, String(panels) === String(expected), panels.join(' | '));
  const ownCount = example.reduce((sum, part) => sum + pageRun(CODE[part.n]).lines.length, 0);
  ck(`all its lines reach the page: the strategies' own ${ownCount}, less the price drawn once, and the trend's two`, got.lines.length === ownCount - 1 + 2, String(got.lines.length));
  ck('every line has two values at least', got.lines.every(ln => numbersOf(got.log, ln.key).length >= 2), got.lines.filter(ln => numbersOf(got.log, ln.key).length < 2).map(ln => ln.key).join(', '));
  // The trend's line, worked out here: the mean of QQQ's last 200 closes.
  const mean = (i) => { let sum = 0; for (let k = i - 199; k <= i; k++) sum += data.qqq[k]; return sum / 200; };
  const trendRows = numbersOf(got.log, 'trendLine');
  ck(`the trend's line is QQQ's 200-day average on its ${trendRows.length} rows, beside QQQ's close`, trendRows.length > 100 && trendRows.every(r => { const i = dates.indexOf(r.date); return Math.abs(r.trendLine / mean(i) - 1) <= 1e-12 && r.trendPrice === data.qqq[i]; }));
  // The marks: every trade row names a panel the chart has; a trade of the followed strategy's own in one of that
  // strategy's panels; a passed lead in a panel of the new one, of the one before, or the trend's.
  const panelsOf = (name) => { const k = example.findIndex(part => part.name === name), own = pageRun(CODE[example[k].n]).lines; return groupsOf(own).map(g => panels.find(q => q === `${k + 1}. ${g || name}` || q === (g || own.find(l => (l.group || '') === g).label))); };
  const marked = got.log.filter(r => r.firedBy != null), badPanel = marked.filter(r => !panels.includes(r.firedBy)), counts = {};
  for (const r of marked) counts[r.firedBy] = (counts[r.firedBy] || 0) + 1;
  console.log('        marks: ' + Object.entries(counts).map(([name, n]) => `${name} ${n}`).join(' | '));
  ck(`its ${marked.length} marked rows name panels the chart has`, marked.length > 100 && !badPanel.length, badPanel.slice(0, 3).map(r => r.date + ' ' + r.firedBy).join(' | '));
  const tradeRows = got.log.filter(r => /^(buy|sell|switch|rebalance)/i.test(String(r.action)));
  ck(`every one of its ${tradeRows.length} trade rows is marked`, tradeRows.length > 100 && tradeRows.every(r => r.firedBy != null), tradeRows.filter(r => r.firedBy == null).slice(0, 3).map(r => r.date + ' ' + r.action).join(' | '));
  const ownTrades = marked.filter(r => r.note.includes(': ' + r.lead + ' traded') && !r.note.includes(';'));
  ck(`a trade of the followed strategy's own is marked in that strategy's panels (${ownTrades.length} rows)`, ownTrades.length > 50 && ownTrades.every(r => panelsOf(r.lead).includes(r.firedBy)), ownTrades.filter(r => !panelsOf(r.lead).includes(r.firedBy)).slice(0, 3).map(r => `${r.date} ${r.lead}: ${r.firedBy}`).join(' | '));
  const trendMarks = marked.filter(r => r.firedBy === 'Uptrend and downtrend');
  const flipped = (r) => { const i = dates.indexOf(r.date); return (data.qqq[i] > mean(i)) !== (data.qqq[i - 1] > mean(i - 1)); };
  // A buy that waited a day is marked where its sale was: the trading day after a mark on a day the trend turned.
  const dayAfter = (r) => { const before = trendMarks.find(q => q.date === dates[dates.indexOf(r.date) - 1]); return !!before && flipped(before) && /^Bought /.test(r.note); };
  const onTurn = trendMarks.filter(flipped).length;
  ck(`a mark in the trend's panel is on a day the trend turned (${onTurn} rows) or the buy of the day after (${trendMarks.length - onTurn})`, onTurn > 20 && trendMarks.every(r => flipped(r) || dayAfter(r)), trendMarks.filter(r => !flipped(r) && !dayAfter(r)).slice(0, 3).map(r => r.date + ' ' + r.note).join(' | '));
  const s = score(code), last = got.log[got.log.length - 1].value;
  ck('the page\'s run ends on the search\'s value', Math.abs(last / s[0] - 1) <= SAME, `$${Math.round(last)} against $${Math.round(s[0])}`);
  ck('a search gets no lines and no line values', (() => { const lean = worker(code, {}, 'values', { dailyDisplay: true }); return !lean.lines && lean.log.every(r => !('trendLine' in r) && !('firedBy' in r)); })());
}
{
  // c. More than eight panels reach the page from a combined strategy; a plain strategy keeps its eight.
  const many = ['Bare trend line', 'Bare golden cross', 'Bare RSI overheat', 'Bare MACD', 'Bare ceiling', 'Bare floor', 'Bare IBS'].map((name, k) => (k ? { ...byName(name), role: k % 2 ? 'exit' : 'fill' } : byName(name)));
  const got = pageRun(stitch(many)), panels = groupsOf(got.lines);
  console.log('        panels: ' + panels.join(' | '));
  ck(`seven strategies draw ${panels.length} panels, TQQQ's price once`, panels.length === 8 && panels.filter(q => q === 'TQQQ price').length === 1 && got.lines.length === many.reduce((sum, part) => sum + pageRun(CODE[part.n]).lines.length, 0) - 6, `${panels.length} panels, ${got.lines.length} lines`);
  const wide = ['10-25 - stretch, defence, dip', '10-25 - Late-week + overextended', '10-25 - TQQQ-QQQ floor turns'].map((name, k) => (k ? { ...byName(name), role: 'exit' } : byName(name)));
  const wideGot = pageRun(stitch(wide)), widePanels = groupsOf(wideGot.lines), wideOwn = wide.map(part => groupsOf(pageRun(CODE[part.n]).lines).length);
  console.log('        panels: ' + widePanels.join(' | '));
  ck(`three strategies of ${wideOwn.join(', ')} panels draw ${widePanels.length}: all of them, each with its own levels on TQQQ's price`, widePanels.length === wideOwn.reduce((a, b) => a + b, 0) && widePanels.length > 8, String(widePanels.length));
  const plain = `{ name: "Ten panels", params: [], lines: [${Array.from({ length: 10 }, (_, k) => `{ key: "k${k}", label: "L${k}", group: "G${k}" }`).join(', ')}],
    run(data, p) { const log = []; for (let i = p.startIdx; i <= p.endIdx; i++) { const row = { date: data.dates[i], value: 1, action: "hold", held: "CASH" }; for (let k = 0; k < 10; k++) row["k" + k] = k + 1; log.push(row); } return log; } }`;
  ck('a plain strategy that declares ten panels keeps eight', groupsOf(pageRun(plain).lines).length === 8, String(groupsOf(pageRun(plain).lines).length));
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok');
process.exit(failures ? 1 : 0);
