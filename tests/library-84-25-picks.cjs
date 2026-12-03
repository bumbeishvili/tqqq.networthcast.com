/*
 * Library strategies #77 "84-25 - Extend buy-back turn" and #78 "84-25 - Min - late-week SQQQ": #49 "10-25 - Extend
 * buy-back turn" and #72 "10-25 - Min - late-week SQQQ" at the user's picks on the map of Q1 1984 to Q4 2025 (28 November
 * 2026: "Add both of these, call them same name but start with 84-25 instedad of 10-25"; the #77 and #78 section of
 * js/strategy-library-code.js); #79 "84-25 - Min - Overextension + crash exit" and #80 "84-25 - TQQQ-QQQ floor turns":
 * #41 and #50 at the user's picks on the same map later that day ("let's set this as default in new strategy and start
 * it with 84-25", "do the same with this"). #41's code keeps its old name; its card's is the 10-25 one (`fromCard`).
 * #81 "84-25 - NFCI, overextend, crash", #82 "84-25 - Extend floor turn" and #83 "84-25 - Stretch buy-back": #44, #48
 * and #45 at the user's picks on the same map ("set these defaults for three new strategies, but start with 84-25").
 * #108 "84-25 - Bare Distance from the high" and #109 "84-25 - Bare Four-way rotation": #88 and #95 at the user's picks
 * on the same map (29 November 2026: "Put this as a new strategy and call it 84-25 bare distance from high", "also do
 * the same with this, new strategy, 84-25 same name"); #110 "84-25 - Bare IBS": #99 at the user's pick on the same
 * map ("include this for 84-25"); #113 "84-25 - Bare Run-up switch" (was "84-25 - Bare SOXL, out after SPY run-ups"): #85 at the user's pick on the same
 * map ("set these two for 84-25 and bare versions"); #127 "84-25 - Bare Williams %R dip" and #128 "84-25 - Bare Down-trend
 * late week": #123 and #118 at the user's picks on the same map ("let's add those two finished strategies as 84-25 - bare").
 * #129 "84-25 - Bare floor", #130 "84-25 - Bare Steady climb" and #131 "84-25 - Bare Pullback in an up trend": #65, #117 and
 * #125 at the user's picks on the same map ("set new 84-25 strategy with this", "also set these two for 84-25 version").
 * Pure Node — no browser/server. Checks, for each, on the repo's own price history:
 *   1. its settings are its 10-25 entry's, in the same order, with the ones the pick moved and no other, each an option;
 *   2. it trades as that entry does with those set by hand, row for row: a lump sum from 1984, contributions and a
 *      withdrawal, a switch over two days;
 *   3. its code is that entry's but for its name, its defaults and, for #78, the six tips that quoted #72's own facts;
 *   4. the map's numbers on 1984-2025 with $80K and $3K a month, at the pick and before; $100K once on 1984-2025 and on
 *      2010-2025;
 *   5. the card: its name, the rules at the pick, the count of settings moved, its place among the 84-25 entries; and
 *      for #78 the lag rule's weeks hold SQQQ over Thursday and Friday, for #81 each move into QID comes at a close 25%
 *      under the 208-day moving average after 74 closes under it, for #82 the limit on the RSI's rise never acts, as
 *      the cards say.
 *
 *   node tests/library-84-25-picks.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CODE, data, strategyOf, settingsOf, defaultsOf } = require('./library-harness.cjs');
const { moneyWeightedCAGR } = require('../js/metrics.js');

// A pick's expected rules as facts: every number and ticker the expected sentence names must be on the card, however
// the card words it (the cards were rewritten into short labelled lines on 29 November 2026, the user: "make sure every
// text is easier to process").
const factsOf = (re) => [...new Set(re.source.replace(/\\(.)/g, '$1').match(/\d+(?:\.\d+)?%?|\b[A-Z]{3,5}\b/g) || [])];
const missingFacts = (res, text) => res.flatMap(re => factsOf(re).filter(fact => !text.includes(fact)).map(fact => `${fact} (from /${re.source.slice(0, 50)}…/)`));
let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};

const PICKS = [
  // #49 moved on 3 December 2026 (55.4%, -34.6%, 9.8%); #77 names those three itself (`fromAt`: #49 as it stood).
  { n: 77, from: 49, name: '84-25 - Extend buy-back turn', fromName: '10-25 - Extend buy-back turn', tips: [],
    fromAt: { overPct: 55.5, bbPct: -35, bigRise: 8.5 },
    moved: { window: 243, overPct: 54.4, park: 'psq', exitPct: 10, confirmDays: 3, dipReentry: 10, bbPct: -27.5, sliceStop: 11.5, sliceCap: 57, bigRise: 9.5, bigDrop: 23.5 },
    map: '88.2%, 63.6%', before: '48.4%, 98.9%', lump: '85.3%, 63.6%', since2010: '114.0%, 54.6%',   // the pick of 3 December 2026 (out over 54.4%)
    rules: [/^Hold TQQQ\. When it closes 54\.4% above its median of the last 243 closes, switch to PSQ\./m,
      /Sell line: 10% above the median\. The first close under it sells to cash\. Buy back after 3 closes in a row above it\./,
      /after 3 closes in a row above a line 10% of the way from the median down/, /Buy-back line: 27\.5% below the median\./,
      /falls 11\.5% under its buy price, and it can happen 57 times per sold-out stretch\. After such a sale, 3 closes/, /SPY closes down on a Monday/,
      /Big days: after TQQQ rises 9\.5% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 23\.5% or more in a day, buy TQQQ and sell at the next close\.$/] },
  { n: 78, from: 72, name: '84-25 - Min - late-week SQQQ', fromName: '10-25 - Min - late-week SQQQ', tips: ['weekendCheck', 'rsiSkip', 'rsiLevel', 'lagTake', 'lagBy', 'lagHold'],
    moved: { trendFund: 'qld', trendUnder: -0.5, trendDays: 28, fund: 'qld', rsiDays: 6, rsiLevel: 38, lagFund: 'gld', lagBy: 3.5, lagHold: 'weekend' },
    map: '68.7%, 68.4%', before: '62.3%, 99.6%', lump: '64.2%, 68.4%', since2010: '82.1%, 56.5%',   // the pick of 3 December 2026 (28 days, 0.5%)
    rules: [/^Hold QLD\. In a week where QLD’s Wednesday close is under the median of the 28 closes before it, or less than 0\.5% over it, switch to SQQQ at that close and back to QLD at Monday’s close: SQQQ is held over Thursday, Friday and Monday\./m,
      /If QLD is not under Wednesday’s close at Friday’s close, it is bought back there/, /QQQ’s RSI over 6 days is at 38 or under/,
      /still taken to the weekend, SQQQ over Thursday and Friday, when GLD’s return over 2 days is under QLD’s by more than 3\.5% at that close\./,
      /\n\nAs settings: every setting of 10-25 - Min - late-week SQQQ\.$/] },
  // #41 moved on 3 December 2026; #79 was made from it at 250 closes, 55%, SQQQ, the main median, 28%, cash, 10 closes (`fromAt`).
  { n: 79, from: 41, name: '84-25 - Min - Overextension + crash exit', fromName: 'Median overextension with SQQQ and crash exit', fromCard: '10-25 - Min - Overextension + crash exit', tips: [],
    fromAt: { window: 250, overPct: 55, park: 'sqqq', crashWindow: 0, exitPct: -28, crashAsset: 'cash', belowGate: 10 },
    moved: { window: 238, overPct: 54.5, park: 'psq', crashStat: 'median', crashWindow: 175, exitPct: -4.5, slopeGate: 48, belowGate: 1, splitDays: false },
    map: '43.3%, 58.2%', before: '34.7%, 92.3%', lump: '42.1%, 58.2%', since2010: '56.9%, 54.2%',   // the pick of 3 December 2026
    rules: [/^Hold TQQQ\. When it closes 54\.5% above its 238-day median, switch to PSQ, and back to TQQQ on the first close under that line\./m,
      /At the first close of TQQQ 4\.5% under its 175-day median, while that median rises less than 48% a year/,
      /sell to cash, and buy TQQQ back once the price recovers above that level\. Checked daily; a switch sells and buys at the same close\./,
      /\n\nAs settings: every setting of 10-25 - Min - Overextension \+ crash exit\.$/] },
  // #80 at the user's next pick on the same map (29 November 2026: "set these as defaults"), 21 moved from its first:
  // 100.3%, 57.5% before (with "SOXL after no run-up", on since that morning), 96.8%, 61.1% once and 133.9%, 43.2% on
  // 2010-2025. The map: 130.8%, 57.5% (100.8%, 57.5%). Its switch over two days is #50's since #50's pick that day, so
  // splitDays is not among the moved. "Before" is #50 at its own defaults as they stood: #50 moved on 3 December 2026
  // (back 25%, 55.3%, 8.6%, 52 days); #80 names those four itself (`fromAt`).
  { n: 80, from: 50, name: '84-25 - TQQQ-QQQ floor turns', fromName: '10-25 - TQQQ-QQQ floor turns', tips: [],
    fromAt: { backLead: 36, overPct: 55.5, bigRise: 8.5, runUpNear: 50 },
    moved: { lookbackDays: 559, startAvgDays: 78, topLead: 107, topDays: 10, backLead: 31, floorLead: -6, floorBackDays: 108, floorBackOver: 0.5, floorBackCloses: 7, reentryLead: -60, reentryCloses: 14, deepLead: -57, overPct: 63.5, overWindow: 237, sqqqMaxDays: 18, deepGuard: 19, nfciVeto: 0.15, bigRise: 14.5, bigDrop: 20.5,
      runUpSignal: 'qld', runUpLevel: 44.5, runUpNear: 175, runUpFar: 325 },
    map: '119.3%, 59.5%', before: '93.6%, 93.4%', lump: '114.7%, 59.5%', since2010: '136.9%, 47.2%',   // the pick of 3 December 2026 (±78, 63.5%, NFCI 0.15)
    rules: [/^Hold TQQQ, but step aside when its lead over QQQ, counted from their average price \(a geometric mean\) 1\.9 to 2\.5 years ago/m,
      /Ceiling: at 107% ahead \(TQQQ grew 2\.07 times as much as QQQ\), switch to SQQQ for up to 10 days, then cash\. Back to TQQQ at 31% ahead\./,
      /Floor: more than 6% behind, sell to cash\. Within 108 days of the break, 7 closes in a row no more than 5\.5% behind buy TQQQ back\. At any time, 14 closes in a row no more than 60% behind also buy it back\./,
      /Deep buy: at 57% behind, buy TQQQ back\./, /more than 63\.5% above its 237-day median, hold SQQQ\./,
      /Hold SQQQ at most 18 days in a row, then cash\.\nSell a deep buy that falls 19%/, /\(NFCI\) is above 0\.15\./, /closes a Monday under the prior day's low/, /QLD is no more than 44\.5% above both its closes 175 and 325 trading days back/,
      /Big days: after TQQQ rises 14\.5% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 20\.5% or more in a day, buy TQQQ and sell at the next close\.$/] },
  // #44 moved on 3 December 2026; #81 was made from it at 251 closes, 55.5%, the 210-day moving average 6% over, SOXX,
  // 2 closes (`fromAt`), and names the moving average itself.
  { n: 81, from: 44, name: '84-25 - NFCI, overextend, crash', fromName: '10-25 - NFCI, overextend, crash', tips: [],
    fromAt: { window: 251, overPct: 55.5, crashStat: 'sma', crashWindow: 210, exitPct: 6, crashAsset: 'soxx', belowGate: 2 },
    moved: { window: 341, overPct: 73.5, park: 'psq', crashWindow: 208, exitPct: -25, crashAsset: 'qid', slopeGate: 48, belowGate: 74, nfciTh: 0.26, splitDays: false },
    map: '58.1%, 64.0%', before: '29.5%, 98.1%', lump: '57.7%, 64.1%', since2010: '57.7%, 62.9%',   // the pick of 3 December 2026
    rules: [/^Hold TQQQ\. While it closes more than 73\.5% above its 341-day median, hold PSQ instead/m,
      /When TQQQ closes 25% under its 208-day moving average, after 74 closes in a row under that moving average and while the moving average rises less than 48% a year/,
      /switch to QID, and back to TQQQ once TQQQ closes above that level\. Checked daily; a switch between two funds sells and buys at one close\./,
      /when it crosses above \+0\.26, sell whatever is held to cash/, /The credit rule only ever sells, never buys\.$/] },
  // #48's Big days level moved to 5.3% on 3 December 2026; #82 names its own (`fromAt`: #48 as it stood).
  { n: 82, from: 48, name: '84-25 - Extend floor turn', fromName: '10-25 - Extend floor turn', tips: [],
    fromAt: { bigRise: 5.5 },
    moved: { stat: 'median', window: 214, overPct: 80, park: 'brkb', crashStat: 'rsi', crashWindow: 50, exitPct: 9, crashAsset: 'brkb', belowGate: 17, nfciTh: 0.22, bigRise: 10.5, bigDrop: 18.5 },   // the pick of 3 December 2026
    map: '63.2%, 61.3%', before: '61.3%, 97.3%', lump: '60.5%, 61.3%', since2010: '58.0%, 61.3%',
    rules: [/^Hold SOXL\. While it closes more than 80% above its 214-day median, hold BRKB/m,
      /When SOXL’s 50-day RSI has been under 50 for 17 closes in a row/, /switch to BRKB\./, /at the first close with the RSI over 54\.5\./,
      /the limit on it, under 105% a year, always holds/, /crosses above \+0\.22/, /TQQQ closes down on a Monday/,
      /Big days: after TQQQ rises 10\.5% or more in a day, sell and buy back at the next close\. When the rules want cash and TQQQ falls 18\.5% or more in a day, buy SOXL and sell at the next close\.$/] },
  { n: 83, from: 45, name: '84-25 - Stretch buy-back', fromName: '10-25 - Stretch buy-back', tips: [],
    moved: { window: 243, overPct: 54.4, park: 'cash', exitPct: 9.8, confirmDays: 9, dipReentry: 58, bbPct: -32.9, sliceStop: 7, splitDays: true },   // the pick of 3 December 2026
    map: '56.9%, 51.9%', before: '37.5%, 96.2%', lump: '55.2%, 51.9%', since2010: '77.6%, 51.9%',
    rules: [/^Hold TQQQ\. When it closes 54\.4% above its median of the last 243 closes, switch to cash\./m,
      /Sell line: 9\.8% above the median\. The first close under it switches to GLD\. Buy back after 9 closes in a row above it\./,
      /after 9 closes in a row above a line 58% of the way from the median down/, /Buy-back line: 32\.9% below the median\./,
      /That buy is sold back to GLD if the price falls 7% under its buy price, and it can happen twice per sold-out stretch\./,
      /a close back under it sells everything to GLD/, /Every number above is a setting\.$/] },
  // #88 moved on 2 December 2026 (QLD, 3.5%, 0.1%); #108 was made from it at TQQQ, 2.5% and 0% (`fromAt`).
  { n: 108, from: 88, name: '84-25 - Bare Distance from the high', fromName: 'Bare Distance from the high', tips: [],
    fromAt: { signal: 'tqqq', outPct: 2.5, backPct: 0 },
    moved: { fund: 'brkb', signal: 'brkb', outPct: 24.5, window: 150, backPct: 15.5 },   // the pick of 3 December 2026; SOXL while out is #88's own
    map: '32.0%, 54.2%', before: '25.9%, 99.5%', lump: '32.1%, 54.2%', since2010: '22.2%, 43.8%',
    rules: [/Holds BRKB while BRKB is within 24\.5% of its highest close of the last 150 days\./, /SOXL/, /15\.5%/] },
  // #95 moved on 2 December 2026 (cash, TQQQ, 17.2%); #109 was made from it at PSQ, SOXL and 17% (`fromAt`).
  { n: 109, from: 95, name: '84-25 - Bare Four-way rotation', fromName: 'Bare Four-way rotation', tips: [],
    fromAt: { hold2: 'psq', hold3: 'soxl', level: 17 },
    moved: { lookback: 168, sig1: 'qld', sig2: 'soxl', hold2: 'brkb', sig3: 'qld', hold3: 'soxx', sig4: 'tqqq', hold4: 'brkb', level: -24, park: 'psq', when: 'month' },   // the pick of 3 December 2026
    map: '37.8%, 48.7%', before: '29.7%, 99.8%', lump: '38.3%, 48.7%', since2010: '28.6%, 48.7%',
    rules: [/QLD, SOXL, QLD and TQQQ .* 168 days/, /TQQQ while QLD leads, BRKB while SOXL leads, SOXX while QLD leads, BRKB while TQQQ leads/, /PSQ when even the leader is down 24%/] },
  // #99 moved on 2 December 2026 (sell over 0.78, cash); #110 was made from it at 0.8 and GLD (`fromAt`).
  { n: 110, from: 99, name: '84-25 - Bare IBS', fromName: 'Bare IBS', tips: [],
    fromAt: { sellAt: 0.8, park: 'gld' },
    moved: { signal: 'spy', buyAt: 0.24, sellAt: 0.544, park: 'brkb', splitDays: true },   // BRKB since the pick of 3 December 2026
    map: '44.4%, 51.6%', before: '33.3%, 95.7%', lump: '43.7%, 51.6%', since2010: '37.7%, 47.7%',
    rules: [/Buy SOXL: SPY closes in the bottom 0\.24 of its day’s range/, /SPY closes above 0\.544 of its range, into BRKB/, /SPY’s highs and lows, which start in January 1993\. Before them it holds BRKB/] },
  // #85's level moved to 21.2 on 2 December 2026; #113 was made from it at 21.5 (`fromAt`).
  { n: 113, from: 85, name: '84-25 - Bare Run-up switch', fromName: 'Bare Run-up switch', tips: [],
    fromAt: { level: 21.5 },
    moved: { signal: 'spy', count: 8, shortest: 130, longest: 252, level: 20, fund: 'sqqq', park: 'sqqq', parkCloses: 2, mixed: 'tqqq', splitDays: true },   // the pick of 3 December 2026
    map: '38.6%, 41.7%', before: '27.1%, 99.0%', lump: '38.1%, 41.7%', since2010: '26.2%, 35.4%',
    rules: [/SPY .* 130, 147, 165, 182, 200, 217, 235 and 252 trading days back/, /20% above all 8: SQQQ/, /Above some: TQQQ/, /Above none: SQQQ for up to 2 closes/] },
  // #127 and #128: #123 and #118 at the user's picks on the same map (29 November 2026: "let's add those two finished
  // strategies as 84-25 - bare ... their names as new strategies").
  { n: 127, from: 123, name: '84-25 - Bare Williams %R dip', fromName: 'Bare Williams %R dip', tips: [],
    moved: { signal: 'spy', days: 10, buyUnder: -93, sellOver: -80, park: 'brkb', splitDays: false },   // BRKB since the pick of 3 December 2026
    map: '50.3%, 43.2%', before: '35.6%, 99.5%', lump: '49.3%, 43.2%', since2010: '31.4%, 42.2%',
    rules: [/Holds BRKB, and SOXL from a close with SPY’s 10-day Williams %R under −93/, /a %R over −80 or a close over the day before’s high/] },
  // #118 has moved since (its pick of 2 December 2026): #128 is #118 as it stood on 29 November (`fromAt`) with these four.
  { n: 128, from: 118, name: '84-25 - Bare Down-trend late week', fromName: 'Bare Down-trend late week', tips: [],
    fromAt: { fund: 'soxl', sessions: '345', signal: 'qid', days: 2, stat: 'mean', park: 'soxs', splitDays: false },
    moved: { fund: 'brkb', sessions: '1', signal: 'qld', days: 3, stat: 'median', park: 'qid' },   // the pick of 3 December 2026
    map: '26.5%, 40.6%', before: '28.7%, 99.7%', lump: '27.6%, 40.6%', since2010: '13.2%, 34.9%',
    rules: [/Holds BRKB, and QID for Monday sessions after QLD closed under its 3-day median/] },
  // #129-#131: #65, #117 and #125 at the user's picks on the same map ("set new 84-25 strategy with this", "also set these
  // two for 84-25 version").
  { n: 129, from: 65, name: '84-25 - Bare floor', fromName: 'Bare floor', tips: [],
    moved: { startAvgDays: 127, floorLead: -30, floorBackOver: 1, floorBackCloses: 2, reentryLead: -69, reentryCloses: 12, park: 'psq', splitDays: false },
    map: '37.6%, 80.2%', before: '28.7%, 100.0%', lump: '36.7%, 80.2%', since2010: '43.8%, 72.6%',
    rules: [/Holds TQQQ, and PSQ when TQQQ’s lead over QQQ falls more than 30% behind/, /after 12 closes in a row with the lead at −69% or more/, /within 20 days of the break, after 2 closes in a row at −29% or more/] },
  { n: 130, from: 117, name: '84-25 - Bare Steady climb', fromName: 'Bare Steady climb', tips: [],
    moved: { fund: 'tqqq', hold: 10, signal: 'sqqq', days: 5, riseMin: -0.3, riseMax: 8, rsiDays: 2, rsiMin: 77, rsiMax: 92, park: 'gld', splitDays: true },
    map: '50.5%, 54.9%', before: '37.7%, 100.0%', lump: '48.6%, 55.0%', since2010: '45.9%, 49.6%',   // the pick of 3 December 2026
    rules: [/Holds GLD, and TQQQ for 10 sessions after SQQQ moved between −0\.3% and \+8% over 5 days with its 2-day RSI between 77 and 92/] },
  // #125 moved to its 2010-2025 pick the same night; "before" is #125 at that pick, #131's own settings unchanged.
  // #125 moved on 3 December 2026; #131 was made from it at 1 session, SPXL, 6 closes, no trend filter, TQQQ, two days (`fromAt`).
  { n: 131, from: 125, name: '84-25 - Bare Pullback in an up trend', fromName: 'Bare Pullback in an up trend', tips: [],
    fromAt: { hold: 1, signal: 'spxl', lowDays: 6, trendDays: 0, park: 'tqqq', splitDays: true },
    moved: { fund: 'gld', hold: 3, signal: 'psq', lowDays: 2, trendDays: 60, park: 'qld', splitDays: false },
    map: '31.7%, 56.8%', before: '28.4%, 99.9%', lump: '27.7%, 71.4%', since2010: '32.9%, 40.2%',
    rules: [/Holds QLD, and GLD for 3 sessions after PSQ closes under its lowest close of the 2 before it while over its 60-day average/] },
];
const { dates } = data, at = d => dates.findIndex(x => x >= d);
const Y84 = at('1984-01-01') - 1, Y2010 = at('2010-01-04') - 1, END = at('2026-01-01') - 1;
const run = (strategy, settings = {}, { contributions = {}, initial = 100000, from = Y84 } = {}) =>
  strategy.run(data, { ...defaultsOf(strategy), ...settings, initial, contributions, startIdx: from, endIdx: END, dailyDisplay: true }).log;
const sameRows = (a, b) => a.length === b.length && a.every((row, k) => row.value === b[k].value && row.held === b[k].held && row.action === b[k].action && row.note === b[k].note);
const firstCloses = (from, amount) => Object.fromEntries(dates.slice(from + 1, END + 1).filter((date, k, all) => k === 0 || all[k - 1].slice(0, 7) !== date.slice(0, 7)).map(date => [date, amount]));
const fallOf = (log) => { let peak = 0, fall = 0; log.forEach(r => { peak = Math.max(peak, r.value); fall = Math.max(fall, 1 - r.value / peak); }); return fall; };
const years = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
const monthEnds = dates.filter((d, k) => k === dates.length - 1 || dates[k + 1].slice(0, 7) !== d.slice(0, 7)).map(d => [d]);
const lumpText = (log) => `${((Math.pow(log[log.length - 1].value / log[0].value, 1 / years(log[0].date, log[log.length - 1].date)) - 1) * 100).toFixed(1)}%, ${(fallOf(log) * 100).toFixed(1)}%`;
const withoutDefaults = text => text.replace(/, default: [^,}]+/g, '');

const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const page = { console, window: {}, document: stub, localStorage: stub, setTimeout: () => 0 };
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'strategy-library.js'), 'utf8') + '\nthis.LIBRARY = STRATEGY_LIBRARY;', page);

for (const pick of PICKS) {
  const mine = strategyOf(pick.n), theirs = strategyOf(pick.from), tag = `#${pick.n}`;
  // ---- 1. The settings ----
  ck(`${tag}: its name, and its 10-25 entry's`, mine.name === pick.name && theirs.name === pick.fromName, `${mine.name} / ${theirs.name}`);
  const ids = settingsOf(mine).map(p => p.id);
  ck(`${tag}: the settings are #${pick.from}'s, in the same order`, ids.join() === settingsOf(theirs).map(p => p.id).join(), ids.join());
  const at = pick.fromAt || {}, d = defaultsOf(mine), was = { ...defaultsOf(theirs), ...at };
  const moved = ids.filter(id => JSON.stringify(d[id]) !== JSON.stringify(was[id]));
  ck(`${tag}: the ${Object.keys(pick.moved).length} the pick moved, and no other`, moved.slice().sort().join() === Object.keys(pick.moved).sort().join() && moved.every(id => JSON.stringify(d[id]) === JSON.stringify(pick.moved[id])),
    moved.map(id => `${id} ${JSON.stringify(was[id])} -> ${JSON.stringify(d[id])}`).join(', '));
  const byId = Object.fromEntries(settingsOf(mine).map(p => [p.id, p]));
  // A number between two of a setting's options counts, as in tests/library-bare-test.cjs: the map can pick one
  // (#110's sell level 0.544), and the sidebar's dropdown shows it in its place (customParamOptionsWithCurrent).
  const optionValue = o => (o && typeof o === 'object' ? o.value : o);
  const isOption = (id, v) => byId[id].options.some(o => String(optionValue(o)) === String(v)) || (typeof v === 'number' && (() => {
    const nums = byId[id].options.map(optionValue).filter(x => typeof x === 'number');
    return nums.length > 1 && v > Math.min(...nums) && v < Math.max(...nums);
  })());
  ck(`${tag}: every moved value is one of its setting's options, or between two`, Object.keys(pick.moved).every(id => isOption(id, pick.moved[id])), Object.keys(pick.moved).filter(id => !isOption(id, pick.moved[id])).join());

  // ---- 2. The 10-25 entry with the moved ones set by hand, row for row ----
  const withMoney = { ...firstCloses(Y2010, 4000), '2020-06-15': -50000 };
  ck(`${tag}, a lump sum from 1984: #${pick.from} at the pick, row for row`, sameRows(run(mine), run(theirs, { ...at, ...pick.moved })));
  ck(`${tag}, contributions and a withdrawal: row for row`, sameRows(run(mine, {}, { contributions: withMoney, from: Y2010 }), run(theirs, { ...at, ...pick.moved }, { contributions: withMoney, from: Y2010 })));
  ck(`${tag}, a switch over two days: row for row`, sameRows(run(mine, { splitDays: true }), run(theirs, { ...at, ...pick.moved, splitDays: true })));

  // ---- 3. The code ----
  const swapped = ids.filter(id => byId[id].tip !== settingsOf(theirs).find(p => p.id === id).tip);
  ck(`${tag}: its tips are its base's`, swapped.length === 0, swapped.join());
  ck(`${tag}: no tip quotes a year`, ids.every(id => !/\b(19|20)\d\d\b/.test(byId[id].tip || '')), ids.map(id => byId[id].tip).find(t => /\b(19|20)\d\d\b/.test(t || '')));
  let expected = CODE[pick.from].replace(JSON.stringify(pick.fromName), JSON.stringify(pick.name));
  for (const id of swapped) expected = expected.replace(JSON.stringify(settingsOf(theirs).find(p => p.id === id).tip), JSON.stringify(byId[id].tip));
  ck(`${tag}: the code is #${pick.from}'s but for its name, its defaults and those tips`, withoutDefaults(expected) === withoutDefaults(CODE[pick.n]));

  // ---- 4. The map's numbers ----
  // The map's rate is the chart's (cfgMoneyWeightedCAGR -> moneyWeightedCAGR in js/metrics.js): the strategy gets each
  // $3K at the month's first close, the rate counts it at the month's last. On 1984-2025 the map's own rate read 0.4 to
  // 0.5 points higher, at the pick and before alike; its drawdowns are these.
  const contributions = firstCloses(Y84, 3000);
  const mapRate = (strategy, settings = {}) => {
    const log = run(strategy, settings, { contributions, initial: 80000 }), final = log[log.length - 1].value;
    const rate = moneyWeightedCAGR(80000, 3000, 0, dates[Y84], dates[END], years(dates[Y84], dates[END]), final, monthEnds, 80000 + 3000 * Object.keys(contributions).length);
    return `${rate.toFixed(1)}%, ${(fallOf(log) * 100).toFixed(1)}%`;
  };
  ck(`${tag}: $80K and $3K a month on 1984-2025 at the pick: ${pick.map}`, mapRate(mine) === pick.map, mapRate(mine));
  ck(`${tag}: and before, at #${pick.from}'s: ${pick.before}`, mapRate(theirs, at) === pick.before, mapRate(theirs, at));
  ck(`${tag}: $100K once on 1984-2025: ${pick.lump}`, lumpText(run(mine)) === pick.lump, lumpText(run(mine)));
  ck(`${tag}: $100K once on 2010-2025: ${pick.since2010}`, lumpText(run(mine, {}, { from: Y2010 })) === pick.since2010, lumpText(run(mine, {}, { from: Y2010 })));

  // ---- 5. The card ----
  const card = page.LIBRARY.find(e => e.n === pick.n);
  ck(`${tag}'s card: its name, runnable`, !!card && card.name === pick.name && card.runnable === true && !card.hidden, card && card.name);
  ck(`${tag}'s card starts with what it does, no fit history`, !/^Fitted to/.test(card.rules) && /^[A-Z][^\n]{10,}\./.test(card.rules), card.rules.split('\n')[0]);
  const missing = missingFacts(pick.rules, card.rules);
  ck(`${tag}'s card gives the pick's rules: every number and fund`, missing.length === 0, missing.join(' | '));
  const order = page.LIBRARY.map(e => e.name), place = order.indexOf(pick.name);
  ck(`${tag} stands among the 84-25 entries`, order[place - 1].startsWith('84-25 - ') || order[place + 1].startsWith('84-25 - '), order.slice(place - 1, place + 2).join(' | '));
}

// ---- #78's lag weeks: SQQQ over Thursday and Friday, QLD back at Friday's close ----
{
  const log = run(strategyOf(78)), weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();
  const weeks = log.map((row, k) => k).filter(k => /^A skipped week taken for the days before the weekend/.test(log[k].note || ''));
  const shape = k => [log[k], log[k + 1], log[k + 2]].map(r => `${weekday(r.date)}${r.held}`).join(' ');
  const full = weeks.filter(k => weekday(log[k].date) === 3 && weekday(log[k + 1].date) === 4 && weekday(log[k + 2].date) === 5);
  ck(`#78: in each of the ${full.length} lag weeks with a full Thursday and Friday, SQQQ from Wednesday's close and QLD again at Friday's`,
    full.length > 0 && full.every(k => shape(k) === '3SQQQ 4SQQQ 5QLD'), full.map(shape).filter(s => s !== '3SQQQ 4SQQQ 5QLD').join(', '));
}

// ---- #81's crash exit: each move into QID at a close 25% under TQQQ's 208-day moving average (210 until the pick of
// 3 December 2026), the 74th or later in a row under it (the average computed here from the prices, apart from the
// strategy's code) ----
{
  const T = data.tqqq, average = i => T.slice(i - 207, i + 1).reduce((a, b) => a + b, 0) / 208;
  const closesUnder = i => { let count = 0; while (T[i - count] < average(i - count)) count++; return count; };
  const log = run(strategyOf(81)), moves = log.filter((row, k) => k > 0 && row.held === 'QID' && log[k - 1].held !== 'QID').map(row => dates.indexOf(row.date));
  const off = moves.filter(i => !(T[i] < 0.75 * average(i) && closesUnder(i) >= 74));
  ck(`#81: each of its ${moves.length} moves into QID comes at a close 25% under the 208-day moving average, after 74 closes under it`, moves.length > 0 && off.length === 0, off.map(i => dates[i]).join(', '));
}

// ---- #80's floor, as its card words it: the re-entry 60% behind buys back inside the 108 days too ("At any time"), and
// a deep buy can be sold by the floor two closes later ("The floor can sell it again two closes later") ----
{
  const log = run(strategyOf(80)), card = page.LIBRARY.find(e => e.n === 80).rules;
  let brokeAt = -1; const early = [], deepThenFloor = [], tooSoon = [];
  log.forEach((row, k) => { const note = row.note || '';
    if (/under the floor \(-6%\)/.test(note)) brokeAt = k;
    if (/14 closes in a row at -60% or more/.test(note) && brokeAt >= 0 && k - brokeAt <= 108) early.push(row.date);
    if (/at or past the deep buy \(-57%\)/.test(note)) { if (/under the floor/.test(log[k + 1] && log[k + 1].note || '')) tooSoon.push(row.date); if (/under the floor/.test(log[k + 2] && log[k + 2].note || '')) deepThenFloor.push(row.date); } });
  ck(`#80's card: "At any time, 14 closes in a row no more than 60% behind" (${early.length} re-entries inside 108 closes of a break)`, /At any time, 14 closes in a row no more than 60% behind also buy it back\./.test(card) && early.length > 0, early.slice(0, 3).join());
  ck(`#80's card: a deep buy sold by the floor two closes later, never one (${deepThenFloor.length} times)`, /The floor can sell it again two closes later\./.test(card) && deepThenFloor.length > 0 && tooSoon.length === 0, tooSoon.slice(0, 3).join());
}

// ---- #82's crash exit reads an RSI, whose rise counts as 0: with the limit on the rise off it trades the same ----
ck('#82: with the limit on the RSI\'s rise off, row for row the same', sameRows(run(strategyOf(82)), run(strategyOf(82), { slopeGate: 999 })));

console.log(failures ? `${failures} failure(s)` : 'library-84-25-picks: all checks pass');
process.exit(failures ? 1 : 0);
