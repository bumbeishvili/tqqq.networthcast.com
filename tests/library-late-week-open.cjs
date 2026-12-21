/*
 * The late-week routine's two trades at a close or at an open (the settings "Out at the close or open" and "Back at the
 * close or open" of #73 and #134). Pure Node — no browser/server. Checks, on the repo's own prices:
 *   1. the two settings: close by default, shown only while a switch is made at one moment, each with a sentence;
 *   2. the holdings and the account, for every pair of times and random pairs of days: worked out here moment by moment
 *      (each session's open, then its close) from the readings the log shows, and from the opens and closes alone;
 *   3. no look ahead: today's close changes nothing of a trade made at today's open;
 *   4. a day with no opening price trades at its close and says so; no opening prices at all is an error;
 *   5. a run with one trade a day keeps both trades at the close;
 *   6. js/data.js: the file's opens against the day's close, a leveraged fund's opens before its first one, and the live
 *      quote's open left out while it is the day before's.
 *
 *   node tests/library-late-week-open.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};
const ENTRIES = [73, 134], { dates } = data, LAST = dates.length - 1;
const START = dates.findIndex((day, i) => data.soxlOpen[i] > 0);   // the first day with every fund's open
const READ_FROM = START - 40;   // the readings start before the first run, for the days out it starts in
const run = (strategy, settings, over = {}, from = data) => strategy.run(from, { ...defaultsOf(strategy), ...settings, initial: 100000, contributions: {}, startIdx: START, endIdx: LAST, dailyDisplay: true, ...over });
let seed = 20261217;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// ---- 1. The settings ----
ENTRIES.forEach(n => {
  const strategy = strategyOf(n), byId = Object.fromEntries(settingsOf(strategy).map(param => [param.id, param]));
  ck(`#${n}: both at the close by default, hidden with one trade a day`, ['outTime', 'backTime'].every(id => byId[id] && byId[id].default === 'close' && JSON.stringify(byId[id].when) === '{"splitDays":false}'
    && byId[id].options.map(option => option.value).join() === 'close,open' && /\{\}/.test(byId[id].text) && byId[id].tip));
});

// ---- 2. The holdings and the account, moment by moment ----
const DAY_MS = 86400000, dayOf = date => Date.parse(date + 'T00:00:00Z') / DAY_MS, weekdayOf = day => ((day + 4) % 7 + 7) % 7;
// Every session's two moments in order, with their place in the calendar: 2 x the day's number, plus 1 at the close.
const moments = dates.flatMap((date, i) => [{ i, close: false, at: 2 * dayOf(date) }, { i, close: true, at: 2 * dayOf(date) + 1 }]);
// The moment a planned trade falls on: its own, or the last one before it where the market is shut. One past the data is still to come.
const traded = (at) => { if (at > moments.at(-1).at) return moments.length; let lo = 0, hi = moments.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (moments[mid].at <= at) lo = mid; else hi = mid - 1; } return lo; };
function expected(s, rows) {   // rows: a run from READ_FROM on, for its readings alone
  const readings = Object.fromEntries(rows.map(row => [row.date, row])), price = (id, m) => (id === 'cash' ? 1 : data[id + (m.close ? '' : 'Open')][m.i] || data[id][m.i]);   // a day with no open: its close
  const down = r => r.lineRel !== null && r.lineRel < -s.trendUnder, low = r => s.rsiSkip && r.rsi <= s.rsiLevel, lags = r => s.lagTake && r.lag !== null && r.lag < -s.lagBy;
  const held = new Array(moments.length).fill(s.fund), outMoment = 2 * s.outDay + (s.outTime === 'close');
  const span = ((2 * s.backDay + (s.backTime === 'close')) - outMoment + 10) % 10;
  const weekendInside = (2 * 5 + 1 - outMoment + 10) % 10 > 0 && (2 * 5 + 1 - outMoment + 10) % 10 < span;   // Friday's close is among the days out of a week without holidays
  // The weeks' days out as planned, each [first moment out, first moment back]. A week whose only time in falls on a
  // holiday runs on from the one before, read where that one began.
  const weeks = [];
  for (let day = dayOf(dates[READ_FROM]) + 7; span > 0 && day <= dayOf(dates[LAST]); day++) {
    if (weekdayOf(day) !== s.outDay) continue;
    const outAt = 2 * day + (s.outTime === 'close' ? 1 : 0), days = (s.backDay - s.outDay + 7) % 7;
    const backAt = 2 * (day + days) + (s.backTime === 'close' ? 1 : 0), a = traded(outAt), b = traded(backAt > outAt ? backAt : backAt + 14);
    if (weeks.length && a <= weeks.at(-1)[1]) weeks.at(-1)[1] = b;
    else if (a < b) weeks.push([a, b]);
  }
  weeks.forEach(([a, b]) => {
    const r = readings[dates[moments[a].close ? moments[a].i : moments[a].i - 1]];
    if (!down(r)) return;
    // The closes inside the days out with a weekend right after and more days out beyond it.
    const weekend = [];
    for (let m = a + 1; m < b; m++) if (moments[m].close && weekdayOf(dayOf(dates[moments[m].i])) >= (m + 1 < moments.length ? weekdayOf(dayOf(dates[moments[m + 1].i])) : weekdayOf(dayOf(dates[LAST])) % 5 + 1)) weekend.push(m);
    let end = b;
    if (!low(r)) { if (s.weekendCheck && weekendInside && weekend.length && data[s.fund][moments[weekend[0]].i] >= price(s.fund, moments[a])) end = weekend[0]; }
    else if (!lags(r)) return;
    else end = s.lagHold === 'weekend' ? (weekend.length ? weekend[0] : b) : Math.min(b, a + 2);
    for (let m = a; m < Math.min(end, moments.length); m++) held[m] = s.park;
  });
  return { held, price };
}
let legs = 0, checked = 0;
// #134 at its own funds and at those of "10-25 - Min - late-week SQQQ" and "84-25 - Min - late-week SQQQ", the two
// entries it was built from (out of the library since 18 December 2026), so SQQQ and QLD stay in the checks.
[[134, {}], [134, { park: 'sqqq' }], [134, { fund: 'qld', trendFund: 'qld', park: 'sqqq' }]].forEach(([n, funds]) => {
  const strategy = strategyOf(n);
  [['close', 'close'], ['open', 'open'], ['open', 'close'], ['close', 'open']].forEach(([outTime, backTime]) => {
    for (let k = 0; k < 14; k++) {
      const s = { ...defaultsOf(strategy), ...funds, outTime, backTime };
      if (k) Object.assign(s, { outDay: 1 + Math.floor(random() * 5), backDay: 1 + Math.floor(random() * 5), weekendCheck: random() < 0.6, rsiSkip: random() < 0.6, lagTake: random() < 0.7, lagHold: random() < 0.5 ? 'day' : 'weekend', park: ['sqqq', 'cash', 'soxs'][Math.floor(random() * 3)], fund: ['tqqq', 'soxl'][Math.floor(random() * 2)] });
      const said = `#${n} out ${s.outDay} ${outTime}, back ${s.backDay} ${backTime}, weekend ${s.weekendCheck}, RSI ${s.rsiSkip}, lag ${s.lagTake} ${s.lagHold}, ${s.fund}/${s.park}`;
      const rows = run(strategy, s).log, { held, price } = expected(s, run(strategy, { ...s, outDay: 3, outTime: 'close', backDay: 1, backTime: 'close' }, { startIdx: READ_FROM }).log), cost = s.tradeCost / 100, rate = Math.pow(1 + s.cashRate / 100, 1 / 252) - 1;
      const wrong = rows.filter((row, q) => row.held.toLowerCase() !== held[2 * (START + q) + 1]);
      ck(`holdings: ${said}`, wrong.length === 0, wrong.slice(0, 3).map(row => `${row.date} ${row.held} for ${held[2 * dates.indexOf(row.date) + 1]}`).join(', '));
      // The account from the holdings alone. It starts in what is held at the first close.
      let now = rows[0].held.toLowerCase(), value = 100000 * (now === 'cash' ? 1 : 1 - cost), worst = Math.abs(value / rows[0].value - 1);
      for (let m = 2 * START + 2; m < moments.length; m++) {
        const was = moments[m - 1], is = moments[m];
        value *= now === 'cash' ? (is.close ? 1 : 1 + rate) : price(now, is) / price(now, was);
        const next = held[m];
        if (next !== now) { value *= (now === 'cash' ? 1 : 1 - cost) * (next === 'cash' ? 1 : 1 - cost); now = next; legs++; }
        if (is.close) worst = Math.max(worst, Math.abs(value / rows[is.i - START].value - 1));
      }
      ck(`account: ${said}`, worst < 1e-9, 'off by ' + worst);
      checked++;
    }
  });
});
ck('the runs trade, so the checks above can fail', legs > 5000, legs + ' trades in ' + checked + ' runs');

// ---- 3. No look ahead ----
{
  const strategy = strategyOf(73), s = { outTime: 'open', backTime: 'open' }, rows = run(strategy, s).log, atOpen = rows.filter(row => /^At the open/.test(row.note));
  ck('trades at an open are made and say so, with both prices', atOpen.length > 100 && atOpen.every(row => /^At the open \(\w+ \$[\d.e+]+, \w+ \$[\d.e+]+\): /.test(row.note)), atOpen.length + ' rows');
  const row = atOpen[atOpen.length - 1], i = dates.indexOf(row.date), FUNDS = ['tqqq', 'qqq', 'spy', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'];
  const moved = { ...data, blend: null, ...Object.fromEntries(FUNDS.map(id => [id, data[id].map((v, k) => (k === i ? v * (0.8 + 0.4 * random()) : v))])) };
  const again = run(strategy, s, { endIdx: i }, moved).log.at(-1);
  ck('other closes that day leave the trade at its open as it was', again.note.split('. At the close')[0] === row.note.split('. At the close')[0], again.note + ' | ' + row.note);
}

// ---- 4. Days without an opening price ----
{
  const strategy = strategyOf(73), s = { outTime: 'open', backTime: 'open' }, rows = run(strategy, s).log, row = rows.find(r => /^At the open/.test(r.note)), i = dates.indexOf(row.date);
  const hole = { ...data, blend: null, soxsOpen: data.soxsOpen.map((v, k) => (k === i ? NaN : v)) }, at = run(strategy, s, {}, hole).log.find(r => r.date === row.date);
  ck('a day without one trades at its close and says so', at.held === row.held && /no opening price on this day, so at the close$/.test(at.note) && at.value !== row.value, at.note);
  const before = run(strategy, s, { startIdx: START - 500 }).signals.cards[0].tip;
  ck('the card says from when there are opening prices', before.includes('Opening prices start on ' + dates[START]), before);
  const none = { ...data, blend: null }; delete none.soxsOpen;
  let error = ''; try { run(strategy, s, {}, none); } catch (e) { error = e.message; }
  ck('none at all is an error that names the fund', /No opening prices for SOXS/.test(error), error);
  ck('and no concern of a run at closes', run(strategy, {}, {}, none).log.length === LAST - START + 1);
}

// ---- 5. One trade a day ----
ENTRIES.forEach(n => {
  const strategy = strategyOf(n), words = s => JSON.stringify(run(strategy, { ...s, splitDays: true }));
  ck(`#${n}: with one trade a day both stay at the close`, words({ outTime: 'open', backTime: 'open' }) === words({}));
});

// ---- 6. The opening prices ----
{
  const opens = parseOpensFile('Date\tQQQ\tTQQQ\n1/4/2021\t1.000\t\n1/5/2021\t-2.000\t-5.000\n1/6/2021\t\t1.000\n');
  ck('a file row: the open against its close, blanks left out', Math.abs(opens.qqq.get('2021-01-04') - 1.01) < 1e-12 && !opens.tqqq.has('2021-01-04') && opens.tqqq.size === 2);
  const row = (date, qqq, tqqq) => ({ ...Object.fromEntries(LIVE_FUNDS.map(fund => [fund, 0])), date, qqq, tqqq });
  const rows = [row('2021-01-01', 100, 10), row('2021-01-04', 110, 13), row('2021-01-05', 100, 9), row('2021-01-06', 100, 9)], built = buildOpenDaily(rows, opens);
  ck('QQQ: its own, none on a blank day', Math.abs(built.qqqOpen[1] - 111.1) < 1e-9 && Math.abs(built.qqqOpen[2] - 98) < 1e-9 && Number.isNaN(built.qqqOpen[3]));
  ck('TQQQ before its first open: QQQ\'s at three times, from the close before', Number.isNaN(built.tqqqOpen[0]) && Math.abs(built.tqqqOpen[1] - (13 + 10 * 3 * 0.011)) < 1e-9 && Math.abs(built.tqqqOpen[2] - 8.55) < 1e-9, String(built.tqqqOpen));
  const quote = (open, low, high) => ({ quotes: { QQQ: { price: 101, prevClose: 100, time: '2021-01-07T15:00:00.000Z', open, low, high } } }), live = q => { const all = rows.map(r => ({ ...r })), by = { qqq: new Map(opens.qqq) }; applyLiveQuotes(all, {}, q, by); return by.qqq.get('2021-01-07'); };
  ck('a live open inside the day\'s range is taken', Math.abs(live(quote(100.5, 100, 102)) - 100.5 / 101) < 1e-12);
  ck('one outside it, the day before\'s still in the feed, is not', live(quote(99, 100, 102)) === undefined);
}

console.log(failures ? failures + ' failed' : 'library-late-week-open: all checks passed (' + checked + ' runs replayed, ' + legs + ' trades)');
process.exit(failures ? 1 : 0);
