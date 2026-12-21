/*
 * The late-week trade of the Fit family (withLateWeekCash: #53, #71, #74, #76, #133, and #276 with cash in place of
 * TQQQ) at a close or at an open: the settings "Late-week buy at the close or open" and "Late-week sale at the close or
 * open". Pure Node — no browser/server. Checks, on the repo's own prices:
 *   1. the two settings: close by default, shown only with a fund and with both trades of a switch at one close;
 *   2. with one trade a day both trades stay at the close, row for row;
 *   3. a trade at an open falls on the day set for it;
 *   4. the account, worked out here from the holdings, the opens and the closes alone;
 *   5. no look ahead: other closes that day leave a trade at its open as it was;
 *   6. a day with no opening price trades at its close and says so; no opening prices at all is an error;
 *   7. today's call names a trade at the next open.
 *
 *   node tests/library-fit-late-week-open.cjs
 */
const { data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};
const ENTRIES = [53, 71, 74, 76, 133, 276], { dates } = data, LAST = dates.length - 1;
const START = dates.findIndex((day, i) => data.soxlOpen[i] > 0);   // the first day with every fund's open
const run = (n, settings, over = {}, from = data) => { const strategy = strategyOf(n); return strategy.run(from, { ...defaultsOf(strategy), ...settings, initial: 100000, contributions: {}, startIdx: START, endIdx: LAST, dailyDisplay: true, ...over }); };
const weekday = (date) => new Date(date + 'T00:00:00Z').getUTCDay();   // 1 = Monday
const atOpen = (row) => /^At the open \(/.test(row.note || '');

// ---- 1. The settings ----
ENTRIES.forEach(n => {
  const byId = Object.fromEntries(settingsOf(strategyOf(n)).map(param => [param.id, param]));
  ['lateOutTime', 'lateBackTime'].forEach(id => {
    const param = byId[id];
    ck(`#${n}: ${id} is close by default, close or open, with a sentence and a tip`, param && param.default === 'close' && param.options.map(o => o.value).join() === 'close,open' && /\{\}/.test(param.text) && param.tip);
    ck(`#${n}: ${id} shows with a fund and with one close for a switch`, param && param.when.splitDays === false && Array.isArray(param.when.lateFund) && param.when.lateFund.length > 0, param && JSON.stringify(param.when));
  });
  ck(`#${n}: the sentence reads day, time, day, time`, ['lateOutDay', 'lateOutTime', 'lateBackDay', 'lateBackTime'].map(id => byId[id].text).join(' ') === 'from a {} {} to a {} {}.');
});

// ---- 2. One trade a day ----
ENTRIES.forEach(n => {
  const words = (s) => JSON.stringify(run(n, { ...s, splitDays: true }));
  ck(`#${n}: with one trade a day both stay at the close`, words({ lateOutTime: 'open', lateBackTime: 'open' }) === words({}));
});

// ---- 3. The day of a trade at an open ----
const PAIRS = [{ lateOutDay: 3, lateOutTime: 'open', lateBackDay: 1, lateBackTime: 'open' }, { lateOutDay: 4, lateOutTime: 'open', lateBackDay: 2, lateBackTime: 'close' }, { lateOutDay: 2, lateOutTime: 'close', lateBackDay: 5, lateBackTime: 'open' }];
const FUND_OF = { 74: 'SOXS', 276: 'cash' };
[74, 276].forEach(n => PAIRS.forEach(pair => {
  // No low-RSI weeks: their one day ends a day after the buy, on any weekday.
  const s = { ...pair, lateRsiSkip: false }, rows = run(n, s).log.filter(atOpen), said = `#${n} ${JSON.stringify(pair)}`;
  const buys = rows.filter(row => row.held.toLowerCase() === FUND_OF[n].toLowerCase()), sales = rows.filter(row => !buys.includes(row));
  ck(`${said}: trades at an open are made`, (pair.lateOutTime === 'open' ? buys.length > 50 : buys.length === 0) && (pair.lateBackTime === 'open' ? sales.length > 20 : sales.length === 0) || rows.some(row => / At the close: /.test(row.note)), buys.length + ' buys, ' + sales.length + ' sales');
  ck(`${said}: each buy at an open is on the buying day`, buys.every(row => weekday(row.date) === pair.lateOutDay), buys.filter(row => weekday(row.date) !== pair.lateOutDay).slice(0, 3).map(row => row.date).join(', '));
  ck(`${said}: each sale at an open is on the selling day`, sales.every(row => weekday(row.date) === pair.lateBackDay), sales.filter(row => weekday(row.date) !== pair.lateBackDay).slice(0, 3).map(row => row.date).join(', '));
  ck(`${said}: a trade at an open says so, with the price`, rows.every(row => /^At the open \(\w+ \$[\d.e+]+\): Late-week /.test(row.note)), rows.slice(0, 2).map(row => row.note).join(' | '));
}));

// ---- 4. The account from the holdings, the opens and the closes ----
[74, 276].forEach(n => [PAIRS[0], { ...PAIRS[1], lateRsiSkip: true }].forEach(pair => {
  const s = { ...pair, cashRate: 2, tradeCost: 0.1 }, rows = run(n, s).log, cost = s.tradeCost / 100, rate = Math.pow(1 + s.cashRate / 100, 1 / 252) - 1;
  const px = (id, i, open) => (id === 'cash' ? 1 : open ? data[id + 'Open'][i] : data[id][i]), leg = (a, b) => (a === b ? 1 : (a === 'cash' ? 1 : 1 - cost) * (b === 'cash' ? 1 : 1 - cost));
  let value = rows[0].value, worst = 0, opens = 0;
  for (let q = 1; q < rows.length; q++) {
    const i = START + q, was = rows[q - 1].held.toLowerCase(), now = rows[q].held.toLowerCase();
    if (rows[q].date !== dates[i]) { worst = Infinity; break; }
    value *= was === 'cash' ? 1 + rate : 1;
    let day = was;
    if (atOpen(rows[q])) {   // the trade at the open: out of the rules' holding into the late one, or back
      day = / exit, | over, /.test(rows[q].note.split('. At the close')[0]) ? (n === 276 ? 'tqqq' : 'cash') : FUND_OF[n].toLowerCase();
      value *= (was === 'cash' ? 1 : px(was, i, true) / px(was, i - 1, false)) * leg(was, day) * (day === 'cash' ? 1 : px(day, i, false) / px(day, i, true));
      opens++;
    } else value *= was === 'cash' ? 1 : px(was, i, false) / px(was, i - 1, false);
    value *= leg(day, now);
    worst = Math.max(worst, Math.abs(value / rows[q].value - 1));
  }
  ck(`#${n} ${JSON.stringify(pair)}: the account from opens and closes alone`, worst < 1e-9 && opens > 20, 'off by ' + worst + ', ' + opens + ' trades at an open');
}));

// ---- 5. No look ahead ----
[74, 276].forEach(n => {
  const s = PAIRS[0], row = run(n, s).log.filter(atOpen).at(-1), i = dates.indexOf(row.date);
  const FUNDS = ['tqqq', 'qqq', 'spy', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'];
  const moved = { ...data, blend: null, ...Object.fromEntries(FUNDS.map((id, k) => [id, data[id].map((v, j) => (j === i ? v * (0.85 + 0.02 * k) : v))])) };
  const again = run(n, s, { endIdx: i }, moved).log.at(-1);
  ck(`#${n}: other closes that day leave the trade at its open as it was`, again.note.split('. At the close')[0] === row.note.split('. At the close')[0], again.note + ' | ' + row.note);
});

// ---- 6. Days without an opening price ----
[[74, 'soxs'], [276, 'tqqq']].forEach(([n, fund]) => {
  const s = PAIRS[0], rows = run(n, s).log, row = rows.find(r => atOpen(r) && r.held.toLowerCase() === FUND_OF[n].toLowerCase()), i = dates.indexOf(row.date);
  const hole = { ...data, blend: null, [fund + 'Open']: data[fund + 'Open'].map((v, k) => (k === i ? NaN : v)) }, at = run(n, s, {}, hole).log.find(r => r.date === row.date);
  ck(`#${n}: a day without one trades at its close and says so`, at.held === row.held && !atOpen(at) && /no opening price on this day, so at the close$/.test(at.note) && at.value !== row.value, at.note);
  const none = { ...data, blend: null }; delete none[fund + 'Open'];
  let error = ''; try { run(n, s, {}, none); } catch (e) { error = e.message; }
  ck(`#${n}: none at all is an error that names the fund`, error.includes('No opening prices for ' + fund.toUpperCase()), error);
  ck(`#${n}: and no concern of a run at closes`, run(n, {}, {}, none).log.length === LAST - START + 1);
});

// ---- 7. Today's call ----
[[74, 'Buy SOXS at the open', 'Sell SOXS at the open'], [276, 'Sell TQQQ at the open', 'Buy TQQQ at the open']].forEach(([n, starts, ends]) => {
  const s = PAIRS[0], rows = run(n, s).log;
  const first = rows.filter(row => atOpen(row) && row.held.toLowerCase() === FUND_OF[n].toLowerCase()).at(-1), last = rows.filter(row => atOpen(row) && row.held.toLowerCase() !== FUND_OF[n].toLowerCase()).at(-1);
  [[first, starts], [last, ends]].forEach(([row, action]) => {
    const said = run(n, s, { endIdx: dates.indexOf(row.date) - 1 }).signals.decision;
    ck(`#${n}: the close before ${row.date} says "${action}"`, said.action === action, said.action + ': ' + said.note);
  });
});

console.log(failures ? failures + ' failed' : 'library-fit-late-week-open: all checks passed');
process.exit(failures ? 1 : 0);
