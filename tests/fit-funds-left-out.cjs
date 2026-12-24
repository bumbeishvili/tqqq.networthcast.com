/*
 * Funds left out of a fit ("Fit: funds left out" in js/saved-configs.js; the map's "Leave out" list). The user,
 * 11 December 2026: "Can we have the possibility to mark what funds we don't want to take part in fit?". Pure Node:
 * the part of js/saved-configs.js that keeps the choice and takes the funds out of a search's settings, run here on
 * its own. What the map then does with it is checked in the page. Checks:
 *   1. the choice: the ten funds of 18 December 2026 left out to begin with, also for choices kept before them; a
 *      fund left out and let back in; kept in the funds' own order;
 *   2. the share link: the choices carry the funds; a link made before them reads as none left out, one with a
 *      name that is no fund as the ten;
 *   3. a setting with funds left out: its values without them, the ones taken away, a setting that lists none
 *      untouched, one left with no value keeping the value it has; a count with a most (fitMax): its values up to
 *      it; a choice of funds told from other settings;
 *   4. where a search starts: the settings as they are, a free setting that holds a fund left out at its stand-in
 *      (SOXL: TQQQ, SQQQ: cash), else at the first value it may take, one over its most at the most; a frozen
 *      setting at its stand-in where it has it; with none left out, the settings as they are;
 *   5. the funds a strategy's Leave out list shows: those its settings list, in the funds' own order.
 *
 *   node tests/fit-funds-left-out.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The two sections as the page has them, from the first's head to the end of the share link's reader.
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
const source = read('saved-configs.js');
const from = source.indexOf('// ---- Fit: funds left out ----'), to = source.indexOf('// The final value a CAGR stands for');
if (from < 0 || to < from) throw new Error('js/saved-configs.js: the sections "Fit: funds left out" to the share link\'s reader are not where this test reads them');
const funds = /const DD_ASSET_KEYS = \{[^}]+\};/.exec(read('metrics.js'));
if (!funds) throw new Error('js/metrics.js has no DD_ASSET_KEYS');

// A strategy for the Leave out list: two settings that list funds, one that lists numbers.
const SETTINGS = { hold: ['cash', 'sqqq', 'tqqq', 'gld'], signal: ['soxx', 'qqq', 'tqqq'], days: ['20', '40'] };
const kept = new Map();
const page = {
  localStorage: { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); } },
  FIT_PLATEAU_REACH: 0.1,
  // A setting's off value, as js/saved-configs.js gives it (fitOffValue): its yes/no's No here.
  fitOffValue: (sp) => sp.options.find(v => v === false),
  fitSettings: () => Object.keys(SETTINGS).map(id => ({ id })),
  fitSettingChoices: (key, id) => ({ options: SETTINGS[id].map(value => ({ value, text: value.toUpperCase() })) }),
};
vm.createContext(page);
vm.runInContext(funds[0] + '\n' + source.slice(from, to)
  + '\nthis.api = { fitFundList, fitOutFunds, fitOutText, setFitOutFund, fitFundsOf, fitWithout, fitLeftOut, fitBase, fitOutKey, fitStandIn, fitSwaps, fitUpTo, fitIsFundChoice, fitRuleOff, fitRuleOnly, fitChoices, keepFitChoices, fitChoicesShareParam, useSharedFitChoices, FIT_SHARED_CHOICES, FIT_CHOICES_KEY, FIT_CHOICES_V2_KEY };', page);
const { fitFundList, fitOutFunds, fitOutText, setFitOutFund, fitFundsOf, fitWithout, fitLeftOut, fitBase, fitOutKey, fitStandIn, fitSwaps, fitUpTo, fitIsFundChoice, fitRuleOff, fitRuleOnly, fitChoices, keepFitChoices, fitChoicesShareParam, useSharedFitChoices, FIT_SHARED_CHOICES, FIT_CHOICES_V2_KEY } = page.api;
const outNow = () => Array.from(fitOutFunds(fitChoices()));

// ---- 1. The choice ----
ck('the funds are those with a daily price, TQQQ and SQQQ among them', ['tqqq', 'sqqq', 'soxl', 'gld', 'brkb'].every(f => fitFundList().includes(f)), fitFundList().join());
// The user, 18 December 2026: "also set this as default, when fitting for all strategies, leave out should be like this exactly".
const TEN = 'sso,spxl,sqqq,gld,soxl,soxx,soxs,psq,qid,brkb';
ck('to begin with ten funds are left out, TQQQ, QQQ, SPY and QLD kept', fitChoices().out === TEN && ['tqqq', 'qqq', 'spy', 'qld'].every(f => !outNow().includes(f)), fitChoices().out);
kept.set(FIT_CHOICES_V2_KEY, JSON.stringify({ fromYear: '2012', out: '' }));
ck('choices kept before the ten: the ten left out, the rest kept', fitChoices().out === TEN && fitChoices().fromYear === '2012', JSON.stringify(fitChoices()));
kept.delete(FIT_CHOICES_V2_KEY);
keepFitChoices(Object.assign(fitChoices(), { out: '' }));
ck('all let back in: none left out', fitChoices().out === '' && outNow().length === 0, fitChoices().out);
setFitOutFund('soxs', true); setFitOutFund('sqqq', true);
ck('two funds left out are kept, in the funds\' own order', fitChoices().out === fitFundList().filter(f => ['sqqq', 'soxs'].includes(f)).join(','), fitChoices().out);
ck('the other choices stay as they were', fitChoices().fromYear === '2010' && fitChoices().toYear === '2025' && fitChoices().goal === 'cagr');
setFitOutFund('sqqq', true);
ck('a fund left out twice is there once', outNow().filter(f => f === 'sqqq').length === 1, fitChoices().out);

// ---- 2. The share link ----
const link = fitChoicesShareParam();
const outAt = FIT_SHARED_CHOICES.indexOf('out'), moneyAt = FIT_SHARED_CHOICES.indexOf('initial');
const linkWith = (change) => { const list = JSON.parse(link); change(list); return JSON.stringify(list); };
ck('the link carries the funds left out, then the map\'s money, then the exact days', same(JSON.parse(link)[outAt], fitChoices().out) && same(FIT_SHARED_CHOICES.slice(outAt), ['out', 'initial', 'monthly', 'fromDay', 'toDay']), link);
// The exact days of a map's ends ("Fit years" in js/saved-configs.js): none to begin with; a link brings them; one
// made before them, or with a day that is no date, has none.
const dayAt = FIT_SHARED_CHOICES.indexOf('fromDay'), daysNow = () => [fitChoices().fromDay, fitChoices().toDay].join();
ck('to begin with no end has an exact day', daysNow() === ',', daysNow());
useSharedFitChoices(linkWith(list => { list[dayAt] = '2010-03-15'; list[dayAt + 1] = '2025-08-20'; }));
ck('a link brings its exact days', daysNow() === '2010-03-15,2025-08-20', daysNow());
useSharedFitChoices(linkWith(list => { list.length = dayAt; }));
ck('a link made before the exact days: none, its money kept', daysNow() === ',' && fitChoices().initial === '10000', daysNow());
useSharedFitChoices(linkWith(list => { list[dayAt] = '15 March 2010'; list[dayAt + 1] = '2025-8-20'; }));
ck('a link with days that are no dates: none', daysNow() === ',', daysNow());
useSharedFitChoices(link);
setFitOutFund('soxs', false); setFitOutFund('sqqq', false);
ck('let back in, none is left out', fitChoices().out === '', fitChoices().out);
useSharedFitChoices(link);
ck('a link brings its funds left out', same(outNow().sort(), ['soxs', 'sqqq']), fitChoices().out);
useSharedFitChoices(linkWith(list => { list.length = outAt; }));
ck('a link made before this choice: none left out, its years kept', fitChoices().out === '' && fitChoices().fromYear === '2010', fitChoices().out);
useSharedFitChoices(linkWith(list => { list[outAt] = 'sqqq,notafund'; }));
ck('a link naming something that is no fund: the ten left out', fitChoices().out === TEN, fitChoices().out);
const moneyNow = () => [fitChoices().initial, fitChoices().monthly].join();
ck('the map\'s money begins at $10,000 and $0 a month', moneyNow() === '10000,0', moneyNow());
useSharedFitChoices(linkWith(list => { list[moneyAt] = '40000'; list[moneyAt + 1] = '250'; }));
ck('a link brings its money', moneyNow() === '40000,250', moneyNow());
useSharedFitChoices(linkWith(list => { list.length = moneyAt; }));
ck('a link made before the money: $10,000 and $0, its funds left out kept', moneyNow() === '10000,0' && same(outNow().sort(), ['soxs', 'sqqq']), moneyNow() + ' ' + fitChoices().out);
useSharedFitChoices(linkWith(list => { list[moneyAt] = 'much'; list[moneyAt + 1] = '-5'; }));
ck('a link with money that is no amount: $10,000 and $0', moneyNow() === '10000,0', moneyNow());
useSharedFitChoices(linkWith(list => { list[outAt] = ''; }));
setFitOutFund('gld', true);   // a change by hand ends the link's say
ck('a tick after a link is kept for the page', fitChoices().out === 'gld', fitChoices().out);
setFitOutFund('gld', false);

// ---- 3. A setting with funds left out ----
const out = new Set(['sqqq', 'tqqq']);
const hold = { id: 'hold', values: ['cash', 'sqqq', 'tqqq', 'gld'] }, days = { id: 'days', values: ['20', '40'] }, signal = { id: 'signal', values: ['sqqq', 'tqqq'] };
const holdOut = fitWithout(out, hold, 'sqqq');
ck('a fund setting loses the funds left out', same(holdOut.values, ['cash', 'gld']) && same(Array.from(holdOut.left).sort(), ['sqqq', 'tqqq']), holdOut.values.join());
ck('the setting itself is not changed', same(hold.values, ['cash', 'sqqq', 'tqqq', 'gld']) && !hold.left);
ck('a setting that lists none of them is as it was', fitWithout(out, days, '20') === days);
ck('with no fund left out every setting is as it was', fitWithout(new Set(), hold, 'sqqq') === hold);
const signalOut = fitWithout(out, signal, 'tqqq');
ck('a setting left with no value keeps the value it has', same(signalOut.values, ['tqqq']) && !fitLeftOut(signalOut, 'tqqq'), signalOut.values.join());
ck('a value taken away reads as left out, another does not', fitLeftOut(holdOut, 'sqqq') && !fitLeftOut(holdOut, 'gld') && !fitLeftOut(days, '20'));
const closes = { id: 'closes', values: Array.from({ length: 21 }, (_, k) => String(k)), between: () => ['9.5', '10.5'] };
const capped = fitUpTo(10, closes);
ck('a count with a most of 10: its values up to 10', same(capped.values, closes.values.slice(0, 11)) && capped.over === 10, capped.values.join());
ck('and the values between them up to 10', same(capped.between('10'), ['9.5']), capped.between('10').join());
ck('a value over the most reads as left out, one at it does not', fitLeftOut(capped, '35') && !fitLeftOut(capped, '10') && !fitLeftOut(capped, '0'));
ck('a setting with no most is as it was', fitUpTo(undefined, closes) === closes);
ck('a choice of funds is told from other settings', fitIsFundChoice(['tqqq', 'qqq', 'cash']) && fitIsFundChoice(['sqqq', 'cash']) && !fitIsFundChoice(['20', '40']) && !fitIsFundChoice([true, false]));

// ---- 4. Where a search starts ----
const cur = { hold: 'sqqq', signal: 'tqqq', days: '40', cost: '0.02' };
ck('a free setting that holds SQQQ left out starts at cash', same(fitBase(cur, [holdOut, signalOut, days], out, {}), { hold: 'cash', signal: 'tqqq', days: '40', cost: '0.02' }), JSON.stringify(fitBase(cur, [holdOut, signalOut, days], out, {})));
ck('the settings as they are stay as they were', cur.hold === 'sqqq');
ck('one that holds a fund it may keep starts where it is', same(fitBase({ hold: 'gld', days: '20' }, [holdOut, days], out, {}), { hold: 'gld', days: '20' }));
ck('with none left out the search starts at the settings as they are', same(fitBase(cur, [hold, signal, days], new Set(), {}), cur));
// The user, 18 December 2026: "Where soxl is used, use tqqq instead, where sqqq is used, use cash instead".
const park = { id: 'park', values: ['gld', 'soxl', 'tqqq', 'sqqq', 'cash'] }, noSoxl = new Set(['soxl', 'sqqq']), parkOut = fitWithout(noSoxl, park, 'soxl');
ck('SOXL left out: a free setting that holds it starts at TQQQ, not the first value', fitBase({ park: 'soxl' }, [parkOut], noSoxl, {}).park === 'tqqq', fitBase({ park: 'soxl' }, [parkOut], noSoxl, {}).park);
ck('SQQQ left out: at cash', fitBase({ park: 'sqqq' }, [parkOut], noSoxl, {}).park === 'cash');
const noTqqq = new Set(['soxl', 'tqqq']), parkNoTqqq = fitWithout(noTqqq, park, 'soxl');
ck('TQQQ left out too: SOXL\'s setting starts at the first value it may take', fitBase({ park: 'soxl' }, [parkNoTqqq], noTqqq, {}).park === 'gld');
ck('a stand-in is the first of the fund\'s list that the setting has; none when it has none of them', fitStandIn(noSoxl, ['soxl', 'tqqq', 'qqq'], 'soxl') === 'tqqq' && fitStandIn(noSoxl, ['soxl', 'qqq'], 'soxl') === 'qqq' && fitStandIn(noSoxl, ['soxl', 'spy'], 'soxl') === null && fitStandIn(noSoxl, ['tqqq', 'qqq'], 'qqq') === null);
ck('a stand-in left out too gives way to the next: SOXL with TQQQ out at QQQ, QLD with SSO out at QQQ', fitStandIn(noTqqq, ['soxl', 'tqqq', 'qqq'], 'soxl') === 'qqq' && fitStandIn(new Set(['qld', 'sso']), ['tqqq', 'qld', 'sso', 'qqq'], 'qld') === 'qqq' && fitStandIn(new Set(['qld']), ['tqqq', 'qld', 'sso', 'qqq'], 'qld') === 'sso');
ck('SPXL in a list with no TQQQ: at SPY', fitStandIn(new Set(['spxl']), ['cash', 'spxl', 'spy'], 'spxl') === 'spy');
const frozen = [{ id: 'fund', values: ['tqqq', 'soxl', 'qqq'] }, { id: 'top', values: ['sqqq', 'qqq'] }, { id: 'sig', values: ['soxx', 'qqq'] }];
const frozenNow = { fund: 'soxl', top: 'sqqq', sig: 'qqq', days: '40' }, swaps = fitSwaps(new Set(['soxl', 'sqqq', 'soxx']), frozen, frozenNow);
ck('frozen settings: SOXL at TQQQ; SQQQ with no cash to take keeps its fund; one that holds no fund left out as it is', same(swaps, { fund: 'tqqq' }), JSON.stringify(swaps));
ck('a search runs the frozen ones at their stand-ins', same(fitBase(frozenNow, [days], noSoxl, swaps), Object.assign({}, frozenNow, { fund: 'tqqq' })));
const runUp = { id: 'runUp', holds: 'soxl', options: [true, false] }, runUpSpace = { id: 'runUp', values: [true, false] };
ck('a rule that holds SOXL, SOXL left out: off; with SOXL kept, or a setting with no fund of its own: none', fitRuleOff(noSoxl, runUp) === false && fitRuleOff(new Set(['sqqq']), runUp) === undefined && fitRuleOff(noSoxl, { id: 'x', options: [true, false] }) === undefined);
const runUpOnly = fitRuleOnly(noSoxl, runUp, runUpSpace);
ck('free, it may take its off value alone, and on reads as left out', same(runUpOnly.values, [false]) && fitLeftOut(runUpOnly, true) && !fitLeftOut(runUpOnly, false) && fitBase({ runUp: true }, [runUpOnly], noSoxl, {}).runUp === false);
ck('a free count over its most starts at the most, one under it where it is', fitBase({ closes: '35' }, [capped], new Set(), {}).closes === '10' && fitBase({ closes: '4' }, [capped], new Set(), {}).closes === '4');
ck('what a job is kept under names the values left out and the most, by setting, and the stand-ins',
  fitOutKey([holdOut, signalOut, days], {}) === JSON.stringify([[['hold', Array.from(holdOut.left), undefined]], {}]) && fitOutKey([hold, days], {}) === '[[],{}]'
  && fitOutKey([capped], swaps) === JSON.stringify([[['closes', [], 10]], { fund: 'tqqq' }]), fitOutKey([holdOut, signalOut, days], {}));

// ---- 5. The funds a strategy's list shows ----
ck('the Leave out list: the funds the settings list, in the funds\' own order', same(fitFundsOf('any'), fitFundList().filter(f => ['sqqq', 'tqqq', 'gld', 'soxx', 'qqq'].includes(f))), fitFundsOf('any').join());

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
