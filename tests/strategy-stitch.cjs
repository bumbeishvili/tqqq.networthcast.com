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
 *      here from each strategy's own run, and the stitched strategy holds what that one holds;
 *   5. every shown entry runs as a base and as a layer;
 *   6. a run answers the same from a worker that has run other settings before (the runs it keeps) as from a new one;
 *   7. the lead passing between two funds takes two days by default and one close when set so; money added every\n *      month is all counted and changes no day's lead;\n *   8. the settings: each strategy's own under its heading, a layer's hidden while its role is Off, no two ids alike.
 *
 *   node tests/strategy-stitch.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data, strategyOf, defaultsOf } = require('./library-harness.cjs');
const { text, fnText, constText, switchParts } = require('./worker-harness.cjs');
const { stitchCode, stitchName, STITCH_STOCK_RISK, STITCH_ROLES } = CODE;

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };

// The catalog's cards (js/strategy-library.js to the line that hides the families off the catalog): the entries shown.
const cardsText = text('strategy-library.js'), cardsEnd = cardsText.indexOf('\n', cardsText.indexOf('STRATEGY_LIBRARY.forEach(e => { if (HIDDEN_NAME_PREFIXES'));
const cardsCtx = vm.createContext({ window: { STRATEGY_CODE: CODE, STRATEGY_CODE_COPIES: [] } });
vm.runInContext(cardsText.slice(0, cardsEnd) + '\n;this.cards = STRATEGY_LIBRARY;', cardsCtx);
const shown = cardsCtx.cards.filter(card => !card.hidden && CODE[card.n]).map(card => ({ n: card.n, name: card.name }));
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
const stitch = (parts) => stitchCode(parts, stitchName(parts.map(part => part.name)));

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
const full = worker(stitch(three), { splitDays: false }, undefined, { dailyDisplay: true }).log;
ck('the stitched run writes a row a day', full.length === END - START + 1, `${full.length} rows`);
let wrongLead = 0, wrongHeld = 0, firstWrong = '';
const leads = {};
full.forEach((row, d) => {
  let lead = 0;
  three.forEach((part, k) => { if (k && (part.role === 'exit' ? own3[k][d].stock < own3[lead][d].stock - 0.05 : own3[k][d].stock > own3[lead][d].stock + 0.05)) lead = k; });
  leads[three[lead].name] = (leads[three[lead].name] || 0) + 1;
  if (row.lead !== three[lead].name) { wrongLead++; firstWrong = firstWrong || `${row.date}: follows ${row.lead}, the rule names ${three[lead].name}`; }
  if (row.held !== own3[lead][d].held) { wrongHeld++; firstWrong = firstWrong || `${row.date}: holds ${row.held}, ${three[lead].name} holds ${own3[lead][d].held}`; }
});
ck('every day follows the strategy the rule names', wrongLead === 0, `${wrongLead} days; ${firstWrong}`);
ck('and holds what that strategy holds', wrongHeld === 0, `${wrongHeld} days; ${firstWrong}`);
ck('each of the three leads on some days', Object.keys(leads).length === 3, JSON.stringify(leads));
console.log('        days led: ' + Object.entries(leads).map(([name, n]) => `${name} ${n}`).join(', '));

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
const big = stitch([byName('10-25 - stretch, defence, dip'), { ...byName('10-25 - Late-week + overextended'), role: 'fill' }]);
const bigSchema = withSectionSwitches(JSON.parse(JSON.stringify(new Function('"use strict"; return (' + big + '\n);')().params)));
const layerSwitches = bigSchema.filter(sp => sp.control === 'switch' && sp.id.includes('2. '));
ck(`a layer's ${layerSwitches.length} section switches are out of a search while its role is Off`, layerSwitches.length > 0 && layerSwitches.every(sp => sp.when && sp.when.s1_role));

console.log(failures ? `\n${failures} FAILED` : '\nall ok');
process.exit(failures ? 1 : 0);
