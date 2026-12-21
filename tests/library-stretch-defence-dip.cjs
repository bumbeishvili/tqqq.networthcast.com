/*
 * Library strategy "10-25 - stretch, defence, dip" (#276): "10-25 - SOXL, TQQQ, QQQ" (#74) holding TQQQ or cash alone,
 * as the user marked it up on 18 December 2026 (the #276 section of js/strategy-library-code.js). Pure Node, on the
 * repo's own price history. Checks:
 *   1. its settings are #74's less the five struck-out rules' and the ceiling's three, and the lists are as marked:
 *      0 to 10 closes in a row, Big days over 5% with no Off, the dip sold on day 1 to 4, the late-week rule on cash;
 *      no setting names SOXL, SOXX, SQQQ or SOXS;
 *   2. with the overextended line and the late-week rule off it trades as #74 does with the same rules set by hand
 *      (cash at the ceiling, back at the first close under it, no SOXL, no pile, no defence), row for row, with a lump
 *      sum, with contributions and a withdrawal, and with each switch over two days;
 *   3. it holds TQQQ or cash alone, at its defaults and at 200 random settings, 1990 to 2025;
 *   4. the overextended line holds cash: with every other rule off, cash on exactly the closes over the line, save
 *      Turnaround Monday's trades;
 *   5. the late-week rule sells TQQQ: with every other rule off and its own checks off, cash on exactly the closes
 *      before a late session, for two pairs of days; its lagging week reads SPY, not SOXX;
 *   6. no note, row value, card or call of the dashboard names SOXL, SOXX, SQQQ, SOXS or a pile; the late-week card says
 *      cash.
 *
 *   node tests/library-stretch-defence-dip.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };

const BASE = 74, MINE = 276;
const base = strategyOf(BASE), mine = strategyOf(MINE);
const STRUCK = {
  pile: ['soxlPile', 'pileHandover', 'pileFloor'],
  soxl: ['soxlWhen', 'soxlLeadDays', 'soxlLeadEnter', 'soxlSell', 'soxlLeadExit', 'soxlTrail', 'soxlTrailFrom', 'soxlDrop', 'soxlWindow', 'soxlConfirm'],
  defence: ['nfciVeto'],
  ceiling: ['topHold', 'backLead'],
};
const OTHER_FUNDS = /SOXL|SOXX|SQQQ|SOXS|pile/i;
const sameList = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const valuesOf = (param) => param.options.map(o => (o && typeof o === 'object' ? o.value : o));
const param = (id) => settingsOf(mine).find(p => p.id === id);

// ---- 1. The settings ----
{
  const struck = Object.values(STRUCK).flat(), ids = settingsOf(mine).map(p => p.id);
  ck('its settings are #74\'s less the struck-out ones, in the same order', sameList(ids, settingsOf(base).map(p => p.id).filter(id => !struck.includes(id))), ids.join());
  ck('its sections are the ones left', sameList(mine.params.filter(p => p.section).map(p => p.section),
    ['Ceiling — step aside', 'Bear market — sell the long decline', 'Overextended price', 'Big days', 'Month-end dip', 'Late-week cash', 'Execution & costs']),
    mine.params.filter(p => p.section).map(p => p.section).join(' | '));
  ck('the bear exit waits 0 to 10 closes in a row', sameList(valuesOf(param('bearCloses')), Array.from({ length: 11 }, (_, k) => k)) && valuesOf(param('bearCloses')).includes(defaultsOf(mine).bearCloses));
  const overFive = Array.from({ length: 110 }, (_, k) => +(5.5 + 0.5 * k).toFixed(1));
  ['bigRise', 'bigDrop'].forEach(id => ck(`${id}: over 5% only, no Off in the list, off at 0 for the switch`, sameList(valuesOf(param(id)), overFive) && param(id).off === 0 && defaultsOf(mine)[id] > 5));
  ck('the dip sells on day 1 to 4 of the next month', sameList(valuesOf(param('dipSellDay')), [1, 2, 3, 4]) && [1, 2, 3, 4].includes(defaultsOf(mine).dipSellDay));
  ck('the late-week rule holds cash, or TQQQ for off', sameList(valuesOf(param('lateFund')), ['cash', 'off']) && param('lateFund').off === 'off' && defaultsOf(mine).lateFund === 'cash');
  const lateShown = settingsOf(mine).filter(p => p.when && p.when.lateFund);
  ck('every late-week setting shows with cash', lateShown.length === 13 && lateShown.every(p => sameList(p.when.lateFund, ['cash'])), lateShown.map(p => p.id + ':' + JSON.stringify(p.when.lateFund)).join(', '));
  const named = settingsOf(mine).filter(p => OTHER_FUNDS.test([p.label, p.tip, p.text, JSON.stringify(p.options)].join(' ')));
  ck('no setting names SOXL, SOXX, SQQQ, SOXS or a pile', !named.length, named.map(p => p.id).join(', '));
  ck('no column names them', !mine.columns.some(c => OTHER_FUNDS.test(c.label + ' ' + c.tip)), mine.columns.filter(c => OTHER_FUNDS.test(c.label + ' ' + c.tip)).map(c => c.key).join());
  // A fit may leave a number between two of its options (fitBetween in js/saved-configs.js); any other default is one of them.
  const inside = (p, v) => { const list = valuesOf(p), nums = list.filter(x => typeof x === 'number'); return list.some(x => String(x) === String(v)) || (typeof v === 'number' && nums.length > 1 && v > Math.min(...nums) && v < Math.max(...nums)); };
  const unlisted = settingsOf(mine).filter(p => Array.isArray(p.options) && !inside(p, defaultsOf(mine)[p.id]));
  ck('every default is on its list, or a number between two of its options', !unlisted.length, unlisted.map(p => `${p.id} ${defaultsOf(mine)[p.id]}`).join(', '));
}

const START = data.dates.findIndex(d => d >= '2010-01-04'), END = data.dates.findIndex(d => d > '2025-12-31') - 1, FROM_1990 = data.dates.findIndex(d => d >= '1990-01-02');
const run = (strategy, settings, contributions = {}, from = START) => strategy.run(data, { ...defaultsOf(strategy), ...settings, initial: 100000, contributions, startIdx: from, endIdx: END, dailyDisplay: true });
const mineDefaults = defaultsOf(mine);
// Every rule but the stretch off (the ceiling too), for the checks of one rule at a time.
const ALONE = { topLead: 9999, bearUnder: 0, overPct: 0, bigRise: 0, bigDrop: 0, dipDay: 0, lateFund: 'off' };

// ---- 2. #74 with the same rules set by hand ----
{
  const shared = Object.fromEntries(Object.entries(mineDefaults).filter(([id]) => id in defaultsOf(base)));
  const BY_HAND = { ...shared, topHold: 'cash', backLead: mineDefaults.topLead, soxlWhen: 'never', soxlPile: false, nfciVeto: 0 };
  const OFF = { overPct: 0, lateFund: 'off' };
  const monthly = Object.fromEntries(data.dates.slice(START + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, 4000]));
  const withMoney = { ...monthly, '2020-06-15': -50000 };
  [['a lump sum', {}, {}], ['contributions and a withdrawal', {}, withMoney], ['each switch over two days', { splitDays: true }, withMoney], ['the bear exit and Big days off', { bearUnder: 0, bigRise: 0, bigDrop: 0 }, {}]]
    .forEach(([tag, how, contributions]) => {
      const mineRun = run(mine, { ...OFF, ...how }, contributions), theirs = run(base, { ...BY_HAND, ...OFF, ...how }, contributions);
      const differing = mineRun.log.filter((row, k) => { const other = theirs.log[k] || {}; return ['date', 'value', 'held', 'action', 'note'].some(key => row[key] !== other[key]); });
      ck(`${tag}: every row matches #74 set by hand`, mineRun.log.length === theirs.log.length && !differing.length, `${differing.length} rows differ, first ${differing.slice(0, 2).map(row => row.date + ' ' + row.note).join(' / ')}`);
      ck(`${tag}: the holdings match too`, sameList(mineRun.holdings, theirs.holdings));
      const trades = mineRun.log.filter(row => row.action === 'buy' || row.action === 'sell').length;
      ck(`${tag}: it traded`, trades > 10, `${trades} trades`);
    });
  const end = (r) => r.log[r.log.length - 1].value;
  ck('#74 as shipped ends somewhere else, so the match above is not trivial', end(run(mine, OFF)) !== end(run(base, OFF)));
}

// ---- 3. TQQQ or cash alone ----
{
  const heldOf = (r) => new Set(r.log.map(row => row.held));
  const atDefaults = heldOf(run(mine, {}, {}, FROM_1990));
  ck('at its defaults, 1990 to 2025, it holds TQQQ and cash alone', [...atDefaults].every(h => h === 'TQQQ' || h === 'CASH') && atDefaults.size === 2, [...atDefaults].join());
  let a = 0x9e3779b9;
  const rand = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const free = settingsOf(mine).filter(p => Array.isArray(p.options) || p.type === 'bool');
  const seen = new Set(), wrong = [];
  for (let k = 0; k < 200; k++) {
    const settings = Object.fromEntries(free.map(p => { const list = Array.isArray(p.options) ? valuesOf(p) : [true, false]; return [p.id, list[Math.floor(rand() * list.length)]]; }));
    heldOf(run(mine, settings, {}, FROM_1990)).forEach(h => { seen.add(h); if (h !== 'TQQQ' && h !== 'CASH') wrong.push(`${h} at ${JSON.stringify(settings).slice(0, 80)}`); });
  }
  ck('at 200 random settings it holds TQQQ and cash alone', !wrong.length && seen.has('TQQQ') && seen.has('CASH'), wrong.slice(0, 2).join(' | '));
}

// ---- 4. The overextended line holds cash ----
{
  const r = run(mine, { ...ALONE, overPct: mineDefaults.overPct }, {}, FROM_1990), line = mineDefaults.overPct;
  const over = r.log.filter(row => row.overPct != null && row.overPct > line), wrong = r.log.filter(row => row.overPct != null && !row.tmTrade && (row.held === 'CASH') !== (row.overPct > line));
  ck(`with every other rule off, cash on exactly the closes over the +${line}% line, Turnaround Monday aside`, over.length > 100 && !wrong.length, `${over.length} closes over it; ${wrong.length} wrong, first ${wrong.slice(0, 3).map(row => row.date + ' ' + row.held + ' ' + row.overPct.toFixed(1)).join(', ')}`);
  ck('those sales name the line', r.log.some(row => row.action === 'sell' && /above its \d+-day median/.test(row.note)));
}

// ---- 5. The late-week rule sells TQQQ ----
{
  const weekday = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();   // 1 = Monday
  const PAIRS = [[3, 1], [4, 2]];
  PAIRS.forEach(([out, back]) => {
    const r = run(mine, { ...ALONE, lateFund: 'cash', lateOutDay: out, lateBackDay: back, lateWeekend: false, lateRsiSkip: false, lateTrend: false }, {}, FROM_1990);
    const span = (back - out + 5) % 5;
    // Cash at a close exactly when the session after it is one of the weeks' late sessions (and TQQQ was held going in, as on every close here but the first).
    const wrong = r.log.slice(1, -1).filter((row, k) => {
      const next = data.dates[data.dates.indexOf(row.date) + 1], after = (weekday(next) - out + 5) % 5, late = after >= 1 && after <= span;
      return (row.held === 'CASH') !== late && !row.tmTrade;
    });
    ck(`out at the ${['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][out]} close, back at the ${['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][back]} close: cash on exactly the closes before a late session`,
      r.log.filter(row => row.held === 'CASH').length > 1000 && !wrong.length, `${wrong.length} wrong, first ${wrong.slice(0, 3).map(row => row.date + ' ' + row.held).join(', ')}`);
  });
  // The lagging week reads SPY against QQQ: without SOXX's prices the run is the same; without SPY's it says so.
  const lagOn = { lateRsiSkip: true, lateLag: true };
  const withAll = run(mine, lagOn), noSoxx = mine.run({ ...data, soxx: undefined }, { ...mineDefaults, ...lagOn, initial: 100000, contributions: {}, startIdx: START, endIdx: END, dailyDisplay: true });
  ck('the lagging week runs the same without SOXX\'s prices', sameList(withAll.log.map(row => row.value), noSoxx.log.map(row => row.value)));
  let error = '';
  try { mine.run({ ...data, spy: undefined }, { ...mineDefaults, ...lagOn, initial: 100000, contributions: {}, startIdx: START, endIdx: END }); } catch (e) { error = e.message; }
  ck('without SPY\'s prices it stops and names SPY', /SPY/.test(error), error);
  const lagWeeks = withAll.log.filter(row => /RSI\(\d+\) is low and SPY lags QQQ/.test(row.note || ''));
  ck('a week taken for the lag says SPY lags QQQ', lagWeeks.length > 0, `${lagWeeks.length} such notes`);
}

// ---- 6. Notes, cards and the day's call ----
{
  const r = run(mine, {}, {}, FROM_1990), notes = r.log.filter(row => OTHER_FUNDS.test(row.note || ''));
  ck('no note names SOXL, SOXX, SQQQ, SOXS or a pile, 1990 to 2025', !notes.length, notes.slice(0, 2).map(row => row.date + ' ' + row.note).join(' | '));
  // The log table shows every value a row carries (js/saved-configs.js), so a reading of a rule taken out would be a column.
  const carried = new Set(); r.log.forEach(row => Object.entries(row).forEach(([key, value]) => { if (value != null && /soxl|sqqq|soxs|soxx|pile|^ru[A-Z]/i.test(key)) carried.add(key); }));
  ck('no row carries a value of a rule taken out', !carried.size, [...carried].join(', '));
  const lateSales = r.log.filter(row => row.action === 'sell' && /^Sold TQQQ: Late-week cash/.test(row.note || '')), lateBuys = r.log.filter(row => row.action === 'buy' && /Late-week cash over/.test(row.note || ''));
  ck('late-week sales and buy-backs say so', lateSales.length > 50 && lateBuys.length > 50, `${lateSales.length} sales, ${lateBuys.length} buy-backs`);
  const cards = (r.signals || {}).cards || [], said = cards.filter(card => OTHER_FUNDS.test([card.label, card.value, card.sub, card.tip].join(' ')));
  ck('no card names them', cards.length > 5 && !said.length, said.map(card => card.label).join(', '));
  const late = cards.find(card => card.label === 'Late-week cash');
  ck('the late-week card says cash', late && /sold at \w+day's close and bought back/.test(late.tip), late && late.tip);
  // A day inside a late-week stretch: the call is to hold cash.
  const since2010 = run(mine, {}), inside = since2010.log.map((row, k) => (row.lateTrade ? k : -1)).filter(k => k >= 0).pop();
  const day = mine.run(data, { ...mineDefaults, initial: 100000, contributions: {}, startIdx: START, endIdx: START + inside, dailyDisplay: true });
  const call = (day.signals || {}).decision || {};
  ck('inside a late-week stretch the day\'s call is to hold cash', call.action === 'Hold cash' && /Late-week cash since/.test(call.note) && !OTHER_FUNDS.test(JSON.stringify(call)), JSON.stringify(call).slice(0, 200));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library stretch, defence, dip: all checks passed');
process.exit(failures ? 1 : 0);
