// Strategy Library — a catalog of the best-known LETF timing / rotation
// strategies plus hand-picked ones (tag 'picked'), shown in a modal table.
// Entries with code in window.STRATEGY_CODE get a "+ Add" button that drops
// them onto the chart as a real custom strategy (see addStrategyFromLibrary).
//
// `here` = CAGR / maxDD computed from THIS app's own daily TSVs over the TQQQ
// era (2010-02-11 → 2026-07-10), apples-to-apples — see research/backtest_strategies.py.
// `reported` = the source's self-reported figure over ITS OWN period (shown in
// parentheses); not comparable across rows.
// `formerNames` = what an entry was called before it was renamed. A saved copy
// still wearing one of them takes the current name at load
// (js/saved-configs.js's refreshedLibraryName); a name the user typed stays.
// The turn rules lost their SQQQ day limits and "SOXL after no run-up" on 18 December 2026, and their ceiling holds
// cash since (the user: "remove these two too", "make sure they are also gone from similar strategies"). The cards
// that had them say so before their figures, which were measured with them.
const SQQQ_LIMITS_GONE = 'Since 18 December 2026 the ceiling holds cash, and the SQQQ day limits and “SOXL after no run-up” are gone (your request). The figures below are from before. ';
const STRATEGY_LIBRARY = [
  // --- the app's own canonical base strategies (tag 'app'), listed first so
  // the two engines behind the sidebar panels are one Try away. Presets, not
  // code: Try spawns a NATIVE 9sig/SMA config with every knob editable. ---
  { n: 42, name: '9sig', tag: 'app', runnable: true,
    rules: 'Jason Kelly’s 9-Sig on TQQQ, rebalanced each quarter toward a signal line that grows 9%.\nStart: TQQQ plus a 40% cash buffer.\nAbove the line: sell the extra TQQQ into cash.\nBelow the line: buy the shortfall from cash, spending at most 90% of the cash.\nCrash rule: a 30% fall from the 2-year peak pauses selling.\nSpike rule: after a +100% quarter, the signal line resets to a 60% stock weight.\nEngine: the same engine and default settings as the 9sig sidebar panel.',
    here: '\u2014', reported: 'The app\u2019s own base strategy; numbers are this app\u2019s backtest at canonical defaults' },
  { n: 43, name: 'SMA 200', tag: 'app', runnable: true,
    rules: 'Holds TQQQ while QQQ is above its 200-day moving average, and cash earning interest below it.\nChecked: daily, with no buffer around the line.\nEngine: the app’s own trend rule, with the same engine and settings as the SMA sidebar panel.',
    here: '\u2014', reported: 'The app\u2019s own base strategy; numbers are this app\u2019s backtest at canonical defaults' },
  // The header's Strategy blend at every close of the history (js/strategy-blend.js, CODE[132]): the user, 2026-12-01,
  // "is it possible to add that one blend strategy in strategy library as others? But of course it will be a bit
  // different and I am ok to have a button to click to reprocess". `blend`: never one of the strategies it ranks
  // (slBlendMembers), and its card carries the Reprocess button (slBlendCardHtml).
  { n: 132, name: 'Strategy blend', tag: 'app', runnable: true, blend: true,
    hidden: true,   // the user, 2026-12-05: "let's remove blending strategy from strategy library and just keep an eye icon at the top left side of strategy blend that will show it in main chart"; off the catalog, kept so saved copies, share links and the header's eye (slToggleBlendOnChart) still resolve
    rules: 'Holds what the best of a set of strategies hold: the header\u2019s blend at every close.\nRank: at the first close of each month, every strategy of the set by its return over the last 1, 2 and 3 years.\nPicks: the top 5 of each list. Each list is a third of the money, split between its 5 by how little they swing day to day: one that swings half as much gets twice the part. Until the next month each part grows with its strategy.\nTrades: at each close it moves to what its picks hold after that close, sells and buys at that close.\nBlend of: every strategy, only the ones you starred on this browser, the Bare strategies or the 7-21 copies, all by this rule.\nHistory: one run of each strategy over all the data, built on this page. Reprocess builds it again with the latest prices.',
    here: '\u2014', reported: 'Tested on 5 December 2026 on the page\u2019s runs of each strategy from 1987 and from 2007, growth of $1, cash at the Fed rate, 0.02% per trade. Every strategy: 1990\u20131999 165.9% a year, max drawdown 40%; 2000\u20132006 70.3%, 44%; 2010\u20132017 111.0%, 28%; 2018\u20132025 380.1%, 35%; 2026 to 4 December +156.1%, 57%. The Bare strategies: 53.3%, \u221218.3% (a 92% fall), 63.1%, 129.7%, +45.8%. The 7-21 copies: 53.5%, 3.8%, 64.8%, 63.4%, +7.1%. Of 2,019 rules tried on all three sets it had the best worst, lower-quartile and mean rank over those fifteen stretches.' },
  { n: 1, name: 'Faber 10-month timing', formerNames: ['Faber 10-month / 200-day Timing Model'], tag: 'foundation', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this too"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: QQQ vs its 530-day median, read on the month’s last trading day. Enter: above → TQQQ. Exit: below → cash. Freq: monthly.',
    here: '31.3% / −69.9%', reported: '10.2% vs 9.3% B&H (S&P 1901–2012) · defaults fitted to 2010–2025 and rounded: 42.1% a year, max drawdown 70%, 3 trades (published settings: 31.8%, 70%)', src: 'F' },
  { n: 2, name: 'Gayed & Bilello LRS 3×', formerNames: ['Gayed & Bilello LRS 3× — Leverage for the Long Run'], tag: 'academic', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this completelly"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SPY vs its 40-day average. Enter: above → SPXL (3× S&P). Exit: below → cash. Freq: daily.',
    here: '≈ #10', reported: '26.8% CAGR · −92.2% DD · Sharpe 0.47 (1928–2015) · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), 40 days: with $80K and $3K a month 21.2% a year, max drawdown 37.3% (297 days, your pick of 26 November on the drawdown taken only on the logged days: 25.0%, 53.1%; 200 days, the published setting: 24.4%, 48.7%)', src: 'GB' },
  { n: 3, name: 'Gayed & Bilello LRS 2×', tag: 'academic', runnable: true,
    hidden: true,   // the user, 2026-11-27: "also remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SPY vs its 199-day average. Enter: above → SSO (2× S&P). Exit: below → cash. Freq: daily.',
    here: '≈ SSO rows', reported: '19.1% CAGR · −78.7% DD · Sharpe 0.51 (1928–2015) · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), 199 days: with $80K and $3K a month 18.1% a year, max drawdown 33.6% (297 days, your pick of 26 November on the drawdown taken only on the logged days: 18.7%, 38.0%; 200 days, the published setting: 18.1%, 33.6%)', src: 'GB' },
  { n: 5, name: 'HedgeFundie 55/45 UPRO/TMF', formerNames: ["HedgeFundie's Excellent Adventure (55/45 UPRO/TMF)"], tag: 'portfolio', runnable: false, needs: 'TMF',
    hidden: true,   // the user, 2026-11-27: "remove all strategies for which we don't have the data"; off the catalog, kept in the list for lookups by number
    rules: 'Static: 55% UPRO (3× S&P) + 45% TMF (3× long Treasury), quarterly rebalance. Optional 200-SMA overlay on the UPRO leg. Freq: quarterly.',
    here: '—', reported: 'Famous Bogleheads portfolio; 2022 exposed both-legs-down risk', src: 'BH' },
  { n: 6, name: 'Alvarez composite', formerNames: ['Alvarez UPRO/TQQQ composite'], tag: 'composite', runnable: false, needs: 'VIX',
    hidden: true,   // the user, 2026-11-27: "remove all strategies for which we don't have the data"; off the catalog, kept in the list for lookups by number
    rules: 'Monthly. Gates: VIX≤25 · S&P>200-day MA · VWO mom>0 · BND mom>0. All true → 50% UPRO+50% TQQQ. 1–2 false → 50% QQQ+50% SPY. 3–4 false → 100% TLT.',
    here: '—', reported: '24.4% CAR · −54% DD (2010–2023)', src: 'ALV' },
  { n: 7, name: 'Bare dual momentum', formerNames: ['Antonacci dual momentum', 'Antonacci Dual Momentum → LETF sleeve (GEM)'], tag: 'momentum', runnable: true,
    rules: 'Each month end, holds TQQQ if SPY beat both QQQ and T-bills, QQQ if QQQ did, and SPY if the leader did not beat T-bills.\nStrength: return over the last 56 trading days.\nTQQQ: SPY led and beat T-bills.\nQQQ: QQQ led and beat T-bills.\nSPY: the leader did not beat T-bills.\nSwitch: sell and buy at the same close.',
    here: '—', reported: 'Widely-cited momentum framework; LETF amplifies premium + whipsaw · T-bills here are the cash interest setting · since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): returns over 56 trading days (250), TQQQ when SPY leads (BRKB), QQQ when QQQ leads (TQQQ), SPY when the leader earned less than T-bills (SOXL). Your map: 31.0% a year, max drawdown 30.1%, 27 December 2021 to 12 October 2022 (45.8% and 75.2% before); with one setting 10% off, at worst 25.2% and 45.0%. 2010–17 33.7%, 2018–25 28.4%; 72 switches, each at one close; QQQ on 2,289 of 4,025 closes, SPY on 900, TQQQ on 836; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +8.2%, with a 20.0% fall from 28 January to 30 March (TQQQ −1.7%, 52.6%) · before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here: 250 days, BRKB when SPY leads, TQQQ when QQQ leads, SOXL when the leader earned less than T-bills, a switch at one close. Your map at 0.1%: 56.7% a year, max drawdown 75.2% (437 days, GLD, TQQQ when out: 48.3%, 69.9%); with one setting 10% off, at worst 34.8% and 84.9%. $100K once: 57.3% a year, max drawdown 75.2% (4 May to 14 October 2022, in SOXL while the leader trailed T-bills, April 2022 to May 2023) · TQQQ on 75% of closes, SOXL 13%, BRKB 13%, 32 trades in 16 years · 2010–17 49.5%, 2018–25 65.4% · with $80K and $3K a month 59.1%, max drawdown 75.1% · 2026 to 1 December +25.1% (437 days: −34.6%) · 1983–2009 on the reconstructed prices −9.2% a year · the defaults before, your pick of 30 November (437 days, GLD when SPY leads, TQQQ when out): 48.5%, 69.9%; buy & hold TQQQ 40.0%, 81.7%', src: 'QP' },
  { n: 8, name: 'Siegel 200-day ±1% band', tag: 'origin', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this strategy from library"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SPY vs its 166-day average with a ±3.2% band. Enter: SPY closes 3.2% above → TQQQ. Exit: SPY closes 3.2% below → cash. Freq: daily.',
    here: '—', reported: 'Origin of the whipsaw-buffer idea (DJIA 1886–2006) · defaults from your pick on the map of 2010–2025 (27 November 2026): a 3.2% band around the 166-day average (the rounded fit before, 3.5% and 145 days: 38.8% a year, max drawdown 57%, at the cost and interest below; published settings: 27.8%, 66%) · one step either way: a 3.1% band 36.2% (62%), 3.3% 38.1% (47%), 167 days 38.3% (47%)', src: 'F' },
  { n: 10, name: 'Bare trend line', formerNames: ['QQQ 200-day → TQQQ', 'QQQ 200-day → TQQQ (matched index, cash park)'], tag: 'app', runnable: true,
    rules: 'Holds TQQQ while QQQ is above its 160-day median, and cash below it.\nBuy: QQQ closes above its 160-day median.\nSell: QQQ closes below it.\nChecked: daily.',
    here: '32.8% / −55.9%', reported: "The app's canonical SMA config · since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with six funds left out, three settings moved (the ones before in brackets): QQQ watched (SOXX) against its 160-day (276) median (moving average), your pick of 30 November again. Your map: 36.2% a year, max drawdown 54.9%, 19 February to 11 March 2020 (42.7% and 57.1% before); with one setting 10% off, at worst 29.9% and 58.0%. 2010–17 31.5%, 2018–25 41.1%; 110 buys and sales; TQQQ on 3,315 of 4,025 closes, cash on 710; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −14.2%, with a 33.6% fall from 2 June to 29 July (TQQQ −1.7%, 52.6%; SOXX against its 276-day average −18.8%) · before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here: SOXX against its 276-day average, your pick of 27 November again. Your map at 0.1%: 43.3% a year, max drawdown 57.1% (QQQ against its 160-day median, your pick of 30 November: 36.7%, 54.9%); with one setting 10% off, at worst 36.2% and 77.9%. With $80K and $3K a month 46.5% a year, max drawdown 56.9% (QQQ's 160-day median 39.5%, 54.8%; published settings: 30.2%, 56%) · $100K once: 2010–17 40.4% a year, 2018–25 47.7%, 2026 to 1 December −11.2% (QQQ's median −12.6%) · on the reconstructed prices 1983–2009 12.9% and 1953–1982 20.8% (QQQ's median 16.2% and 28.1%) · 97 trades in 16 years", src: 'F·BH' },
  { n: 12, name: 'SSO/SHY 200-day rotation', formerNames: ['SSO/SHY 200-day own-price rotation (2×)'], tag: 'app', runnable: true,
    hidden: true,   // the user, 2026-11-27: "also remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SSO\'s own price vs its 30-day median. Enter: above → SSO. Exit: below → cash. Freq: daily.',
    here: '14.9% / −42.2%', reported: 'Sharpe 0.555 vs 0.524 B&H SPY (5-yr) · defaults from your pick on the map of 2010–2025 (27 November 2026): SSO against its own 30-day median, 401 trades in 16 years (the rounded fit before, a 400-day average: 15.9% a year, max drawdown 40%, at the cost and interest below; published settings: 14.1%, 42%) · 20 days 13.4% (33%), 40 days 11.9% (36%), the average in place of the median 12.6% (32%)', src: 'SSO' },
  { n: 13, name: 'Hollywood +4%/−3% band', formerNames: ['Hollywood SPY 200SMA +4%/−3% → TQQQ/QQQ'], tag: 'community', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SPY vs its 169-day average. Enter: SPY closes 3.2% above → TQQQ. Exit: SPY closes 2.5% below → QQQ (never cash). Freq: daily.',
    here: '40.6% / −59.9%', reported: '27.3% CAGR · −95.8% DD · Sharpe 0.71 (1985–2026) · defaults from your pick on the map of 2010–2025 (27 November 2026): in at 3.2% over SPY’s 169-day average, QQQ at 2.5% under (the rounded fit before, 3% and 5.5% around a 15-day median: 44.8% a year, max drawdown 77%, at the cost and interest below; published settings: 38.9%, 60%) · in at 3.1% 40.6% (66%), out at 2.4% 40.9% (54%), 168 days 40.6% (54%), the median in place of the average 34.3% (72%)', src: 'HW' },
  { n: 14, name: 'Three-phase TQQQ/QLD/GLDM', tag: 'community', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this too"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Enter: SPY closes 0.8% above its 30-day median → TQQQ. Exit: SPY closes 1.4% under it → gold. After 105 days: gold, until SPY has gone 1.4% under and back 0.8% above. Switch: sell and buy at the same close. Freq: daily.',
    here: '—', reported: 'Published backtest sheet with dated trades · here GLD stands in for GLDM (0.40% vs 0.10% yearly fee) and cash for SGOV · defaults from your pick on the map of 2010–2025 (27 November 2026), with the cost and interest: 51.8% a year, max drawdown 48%, 120 trades (the rounded fit before, 0.5% and 7.5% around a 10-day median, phase two after 640 days, a switch over two days: 54.7%, 58%; published settings 4%/−3% bands, 200-day average, 366 days, 50/50 mixes: 28.9%, 51%) · in at 0.7% 49.0% (54%), defensive at 1.5% 48.6% (53%), a 20-day line 32.6% (55%), 40 days 42.3% (62%), a switch over two days 48.0% (54%) · 2026 to 25 November −34% (before −14%)', src: '3PH' },
  { n: 15, name: 'Composer TQQQ-RSI', formerNames: ['Composer TQQQ-RSI (200MA + RSI + PPO)'], tag: 'oscillator', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this too"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Hold TQQQ while QQQ is above its 160-day median and its RSI(14) is under 75.5; otherwise cash. Freq: daily.',
    here: '—', reported: '69.11% ann · −23.5% DD · Sharpe 1.47 (since Sep 2023, short) · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), RSI under 75.5: with $80K and $3K a month 44.9% a year, max drawdown 53.5% (75, the rounded fit before: 44.2%, 53.5%) · $100K once: 75 41.6% (54%), 76 40.8% (54%); published settings 33.8% (55%) before the cost and interest', src: 'CMP' },
  { n: 16, name: 'Composer multi-signal', formerNames: ['Composer multi-signal + hedges'], tag: 'oscillator', runnable: false, needs: 'SQQQ/UVXY',
    hidden: true,   // the user, 2026-11-27: "remove all strategies for which we don't have the data"; off the catalog, kept in the list for lookups by number
    rules: '#15 plus tactical hedges: brief SQQQ (−3×) or UVXY after extreme moves; TECL (3×) on sharp declines. Freq: daily.',
    here: '—', reported: 'Highest-complexity Composer variant', src: 'CMP' },
  { n: 17, name: 'Bare Petrou weekly MACD', formerNames: ['Petrou weekly-MACD → TQQQ (+ stops)', 'Petrou weekly MACD'], tag: 'crossover', runnable: true,   // "Bare" added 2026-11-29 (the user: "add bare to this name")
    rules: 'Holds TQQQ while QQQ’s MACD is above its signal line and above zero, with a 15% stop.\nSignal: QQQ’s MACD (12, 26, 9).\nBuy: MACD above its signal line and above zero.\nSell: MACD drops below either one, to cash.\nStop: sell when TQQQ closes 15% under its high since the buy.\nChecked: daily.',
    here: '—', reported: '+11,194% (Feb 2010–Jul 2025) · defaults fitted to 2010–2025 and rounded: 18.7% a year, max drawdown 39% (published settings: 18.6%, 39%)', src: 'MACD' },
  { n: 18, name: '40-week SMA crossover', formerNames: ['40-week SMA crossover → TQQQ'], tag: 'crossover', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: QQQ’s weekly close vs its 173-day median. Enter: above → TQQQ. Exit: below → cash. Freq: weekly.',
    here: '—', reported: '+2,800% (Petrou comparison window) · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), the 173-day median: with $80K and $3K a month 39.5% a year, max drawdown 62.1% (the rounded fit before, 495 days: 35.9%, 71.6%) · $100K once: 172 days 36.7% (62%), 174 days 35.0% (62%), the average in place of the median 32.2% (62%); 2010–17 27.4% a year, 2018–25 46.7%, 2026 to date +24%; 41 trades in 16 years (15 before); published settings 31.3% (62%) before the cost and interest', src: 'MACD' },
  { n: 19, name: 'Bare golden cross', formerNames: ['Golden cross 50/200', 'Golden / Death Cross 50/200'], tag: 'crossover', runnable: true,
    rules: 'Holds TQQQ while QQQ’s 73-day median is above its 335-day median, and cash otherwise.\nBuy: the 73-day median crosses above the 335-day median.\nSell: it crosses back below.\nChecked: daily.',
    here: '35.6% / −69.9%', reported: 'Classic MA-crossover; slower than price-vs-200 · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), the fast line over 73 days: with $80K and $3K a month 45.0% a year, max drawdown 69.9% (75 days, the rounded fit before: 43.8%, 69.9%) · $100K once: 72 days 43.9% (70%), 74 days 43.9% (70%); published settings 32.1% (70%) before the cost and interest', src: 'GS' },
  { n: 20, name: 'Bare volatility targeting', formerNames: ['Volatility targeting', 'Volatility targeting (scale leverage to target vol)'], tag: 'risk', runnable: true,
    rules: 'Sizes TQQQ so the holding swings about 47.5% a year, with the rest in cash.\nSwing: measured over the last 20 days.\nResized: monthly.',
    here: '—', reported: 'Reduces tail risk without binary exits (QuantConnect) · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), 47.5% a year over 20 days: with $80K and $3K a month 40.3% a year, max drawdown 58.3% (65% over 10 days, the rounded fit before: 43.1%, 74.8%) · $100K once: 47% 39.8% (58%), 48% 40.2% (59%), over 19 days 40.0% (59%), over 21 days 39.3% (59%); published settings 26.3% (38%) before the cost and interest', src: 'QC' },
  { n: 21, name: 'VIX-scaled leverage ladder', tag: 'risk', runnable: false, needs: 'VIX',
    hidden: true,   // the user, 2026-11-27: "remove all strategies for which we don't have the data"; off the catalog, kept in the list for lookups by number
    rules: 'Map VIX to leverage: VIX<15 → 3×, 15–25 → 2×, 25–35 → 1×, >35 → cash. Freq: daily/weekly. Ancestor of the Alvarez VIX gate.',
    here: '—', reported: 'Transparent regime ladder; deleverages into fear', src: 'ALV·QC' },
  { n: 22, name: 'Connors RSI(2) dip-buy', formerNames: ['Connors RSI(2) dip-buy in uptrend'], tag: 'oscillator', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Trend filter: QQQ above its 200-day average. Entry: buy TQQQ when QQQ’s RSI(2) drops under 19.3. Exit: RSI(2) over 95.9, or QQQ closes under the line. Freq: daily.',
    here: '—', reported: 'Short-term mean-reversion inside the trend filter · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), buy under RSI(2) 19.3, sell over 95.9, the moving average: with $80K and $3K a month 41.5% a year, max drawdown 46.9% (20, 95 and the median, the rounded fit before: 37.6%, 64.4%) · on the same money: buy under 19 41.3%, under 19.5 40.8%; sell over 95.5 39.6% (48.6%), over 96 40.0% (50.0%); the median 41.3% (61.6%) · 2026 to date −31% ($100K once; −2% before) · published settings 12.0% (45%) with $100K once, before the cost and interest', src: 'QS' },
  { n: 23, name: '200-day SMA + RSI', formerNames: ['200-day SMA + RSI exit & re-entry'], tag: 'app', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Above QQQ’s 200-day average, hold TQQQ. Overheat exit: RSI(10) reaches 81 → cash. Cool gate: buy back only once RSI(10) is under 60. Freq: daily.',
    here: '—', reported: 'Sell when overbought, wait for a dip to buy back; app-implemented · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), the exit at RSI(10) 81 and the moving average: with $80K and $3K a month 41.6% a year, max drawdown 54.8% (85 and the median, the rounded fit before: 39.3%, 62.1%) · on the same money: the exit at 80 39.9%, at 82 38.7%; buying back under 59 38.3%, under 61 40.9%; the median 41.4% (62.1%) · 2026 to date −45% ($100K once; −29% before) · published settings 34.7% (55%) with $100K once, before the cost and interest', src: 'CMP' },
  { n: 24, name: 'Bodyguard deleverage', formerNames: ['Bodyguard deleverage overlay (+30 / +40)'], tag: 'app', runnable: true,
    hidden: true,   // the user, 2026-11-27: "also remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Below QQQ’s 160-day median: cash. Above it: TQQQ. At 14.6% above → all cash. Freq: daily.',
    here: '—', reported: 'Dot-com-froth insurance; app-implemented · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), no swap to QQQ and all cash at 14.6% above the line: with $80K and $3K a month 48.2% a year, max drawdown 44.2% (8.5% and 15%, the rounded fit before: 44.6%, 38.0%) · on the same money: all cash at 14.5% 47.3%, at 15% 45.0%; the swap to QQQ at 8.5% 45.6% (38.0%) · 2026 to date +22% ($100K once; −2% before) · published settings 30.7% (56%) with $100K once, before the cost and interest', src: 'HW' },
  { n: 25, name: 'Always invested + DCA', formerNames: ['Always-invested park + DCA-back-in'], tag: 'app', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Above SOXX’s 280-day average: TQQQ. Below it: SOXX (never cash). Freq: daily.',
    here: '39.5% / −58.7%', reported: '+6.91% avg holding QQQ vs bonds in downturns; app-implemented · defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), SOXX against its 280-day moving average: with $80K and $3K a month 52.9% a year, max drawdown 61.1% (QQQ and its 160-day median, the rounded fit before: 42.5%, 58.7%) · on the same money: 270 days 52.7% (61.7%), 290 days 50.9% (64.6%), QQQ in SOXX’s place 33.3% (63.9%), the median 47.3% (72.6%) · published settings 36.6% (59%) with $100K once, before the cost and interest', src: 'HW' },
  // --- hand-picked (tag 'picked'): my own, not from a published write-up. No
  // `src`, so the card title renders as plain text instead of a dead link. ---
  { n: 26, name: 'Bare overextension', formerNames: ['Median overextension 250d'], tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, and switches to cash while TQQQ is more than 54% above its median.\nSell: TQQQ closes more than 54% above the median of its own last 242 closes, into cash.\nBuy back: any close that is not that far above.\nChecked: daily.\nCrashes: it only filters overextension and has no downside rule, so it holds all the way through every crash.',
    here: '62.4% / −79.1%', reported: 'Hand-picked; numbers are this app’s own backtest, not an external claim · since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade: cash while overextended (SOXS before), the median of 242 days (240), 54% as before: 58.9% a year, max drawdown 81.3%, 27 December 2021 to 28 December 2022 (81.4% and 81.3% before, with SOXS); with one setting 10% off, at worst 50.4% and 81.3%; 2010–17 56.8%, 2018–25 61.0%; 133 trades; TQQQ on 3,642 of 4,025 closes, cash on 383; TQQQ held 40.0% and 81.7%; January to 17 December 2026 +38.4%, with a 51.1% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%) · before that, defaults from your pick on the map of 2010–2025 with the drawdown taken at every close (27 November 2026), SOXS while overextended, at 54% over the 240-day median: with $80K and $3K a month 83.6% a year, max drawdown 81.3% (cash, 55% and 250 days before: 59.5%, 81.3%) · on the same money: 53% 75.9%, 55% 72.0%; 239 days 80.8%, 241 days 82.8%; cash in SOXS’s place 60.4% · 2026 to date +100% ($100K once; +23% before)' },
  // #114: Bare overextension with the switch into SQQQ only at a chosen weekday's close (the user, 29 November 2026:
  // "let's add rule, as buy sqqq on tuesday close when overextended and make it a dropdown and include any day as an
  // option and I will test myself if it has any edge, create it as overextension copy"). Numbers: this app's backtest.
  { n: 114, name: 'Bare overextension, weekday switch', tag: 'picked', runnable: true,
    hidden: true,   // the user, 29 November 2026: "no edge, remove it"; off the catalog, its code stays so a saved copy still runs
    rules: 'Holds TQQQ, and switches to SQQQ while TQQQ is more than 54% above its median, but only at a Tuesday close.\nSell: TQQQ closes more than 54% above the median of its own last 240 closes. The switch to SQQQ waits for the next Tuesday close; until then it keeps TQQQ.\nBuy back: the first close that is not that far above, on any day.\nSwitch day: a setting. Any day switches at once, as Bare overextension does.\nChecked: daily.\nCrashes: it has no downside rule, so it holds through every crash.',
    here: '—', reported: 'Your request (29 November 2026): a copy of Bare overextension that buys SQQQ only at a Tuesday close while TQQQ is overextended, with the day as a dropdown. Q1 2010 to Q4 2025, $100K once: 67.8% a year, max drawdown 81.3%. The other days: any day 77.7%, Monday 69.7%, Wednesday 72.5%, Thursday 78.1%, Friday 71.8%, all with the same drawdown; Bare overextension (SOXS, any day) 83.8%. With $80K and $3K a month: 68.6% (any day 78.2%). January to 27 November 2026: up 32.9% (any day 80.9%, Thursday 61.1%). Before it was made, holding the short fund on some weekdays only, and TQQQ or cash on the others, lost to holding it every day in all eight overextended strategies, in both halves of 2010–2025.' },
  { n: 39, name: 'SSO overheat exit', formerNames: ['Overheat exit \u2014 SSO signal (sell when stretched)'], tag: 'picked', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this strategy completelly from library"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Signal: SSO vs its own 150-day SMA. Exit: signal closes >20% above the SMA \u2192 park (cash by default). Enter: any time it is not. Freq: daily. Signal and traded fund are separate knobs. Overextension filter only \u2014 like Median overextension 250d it has no downside rule, so it holds through every crash.',
    here: '\u2014', reported: 'Hand-picked; numbers are this app\u2019s own backtest, not an external claim' },
  { n: 40, name: '10-25 - Min - Overextension park', formerNames: ['Median overextension (250d) \u2014 SQQQ park', 'Overextension, SQQQ park', 'Min - Overextension, SQQQ park'], tag: 'picked', runnable: true,
    hidden: true,   // the user, 2026-12-20: "did not we already have similar strategy just different name? if so remove this": Bare overextension is the same rule; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Holds TQQQ, and switches to cash while TQQQ runs far above its median.\nSell: when TQQQ closes 54.5% above its median of the last 254 closes, switch to cash.\nBuy back: the first close under that line, back to TQQQ.\nChecked: daily, with no stop-loss.',
    here: '84.8% / \u221281.3%', reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): cash when far above the line (SOXS), the median over 254 closes (233), far above at 54.5% (53.2%), a switch over two days (one close). Your map: 58.9% a year, max drawdown 81.3%, 27 December 2021 to 28 December 2022 (82.2% and 81.3% before, with SOXS); with one setting 10% off, at worst 48.9% and 81.3%. 2010–17 57.4%, 2018–25 60.4%; 141 trades; TQQQ on 3,579 of 4,025 closes, cash on 446; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +35.6%, with a 51.1% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Bare overextension is the same rule: at the same settings it holds the same value on every day. Before that, from 3 December 2026, the defaults were your next pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, two settings moved (in brackets): the median over 233 closes (234), far above at 53.2% (53.5%). Your map at 0.1%: 82.2% a year, max drawdown 81.3% (81.9%, 81.3%). These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 84.8% a year (84.5%), max drawdown 81.3%, 27 December 2021 to 28 December 2022 (the same); 2010–17 66.8% (66.2%), 2018–25 104.8% (104.7%); 143 trades (143), in SOXS on 349 of 4,025 closes (348). January to 2 December 2026: up 131.1% either way. Before that the defaults were your pick on the map of 2010–2025 (27 November 2026): SOXS when far above the line (was SQQQ), the median over 234 closes (250), far above at 53.5% (55%), a switch at one close (over two days). With $80K and $3K a month 85.0% a year, max drawdown 81.3% (before: 75.5%, 81.3%); with one setting 10% off, at worst 59.4% and 82.5% on your map. $100K once, Q1 2010 to Q4 2025: 84.5% a year (75.6% before) against 40.0% for buy & hold TQQQ; max drawdown 81.3% either way, 27 December 2021 to 28 December 2022; 2010–17 66.2% (67.6%), 2018–25 104.7% (84.0%); 143 trades (210), in SOXS on 348 of 4,025 closes. January to 25 November 2026: up 100.2% against 47.9% before. Numbers are this app’s own backtest, not an external claim.' },
  { n: 41, name: '10-25 - Min - Overextension + crash exit', formerNames: ['Median overextension with SQQQ and crash exit', 'Overextension + crash exit', 'Min - Overextension + crash exit'], tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, with cash when TQQQ runs far above its median and QQQ in a slide.\nOverextended: when TQQQ closes 54.5% above its 254-day median, switch to cash.\nCrash exit: switch to QQQ when TQQQ closes 7.5% below its 140-day median, while that median rises less than 92% a year.\nBuy back: when the price recovers above the exit line.\nChecked: daily, one trade per day.',
    here: '\u2014', reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Eight settings moved (the ones before in brackets): the median over 254 closes (251), out over 54.5% (55.5%) into cash (SOXS); the crash exit on a 140-day median (217), 7.5% under it (17.5%), into QQQ (QID), while it rises less than 92% a year (20%), after 1 close under it (56). Your map: 65.5% a year (93.0% before), max drawdown 44.8% (60.2%); with one setting 10% off, at worst 55.0% and 63.6%. These are the years it was fitted on, so they are no test of it. Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, seven settings moved (in brackets): the median over 251 closes (250), out over 55.5% (55%) into SOXS (SQQQ); the crash exit on a 217-day median (the main one), 17.5% under it (28%), into QID (cash), after 56 closes in a row under it (10). Your map at 0.1%: 93.1% a year, max drawdown 60.2% (80.5%, 60.2%); with one setting 10% off, at worst 56.8% and 60.7%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 95.2% a year (82.5%), max drawdown 60.2%, 26 February to 20 March 2020 (the same); 2010–17 69.4% (65.2%), 2018–25 124.9% (101.6%); 210 trades (218). The crash exit acts once in those years: QID from 8 April 2022 to 23 January 2023. January to 3 December 2026: up 74.3% (71.4%). Before that: Hand-picked; tuned by sweep on 2010\u20132025, so treat the headline as in-sample. Numbers are this app\u2019s own backtest' },
  // --- optimizer winners (tag 'overfit'): the single top-ranked row from each
  // tab of the 9sig and SMA overfit explorers. These are the BEST-FITTING
  // parameter sets found by sweeping thousands of combinations against a fixed
  // window, so their headline numbers are the peak of a search, not a forecast —
  // shown here to make that gap visible, not as recommendations.
  { n: 27, name: '10-25 - 9sig · max return', formerNames: ['9sig · max return 2010–2025'], tag: 'overfit', runnable: true,
    rules: 'The app’s 9sig engine trading TQQQ against a cash reserve, rebalanced monthly.\nStart: 51% of the entry amount in cash, earning 2% a year, the rest in TQQQ.\nTarget: grows 5.5% a month, from the TQQQ held at the prior rebalance (not from the prior target).\nRebalance: monthly, 10% of the way through each month.\nCrash rule: hold instead of selling once TQQQ is 1% under its 28-month high.\nRally rule: once gains hit 31% in one month, take profits back down to 16% stock.\nBuys: never spend more than 64% of the cash. Each contribution goes 100% into TQQQ.\nSettings: every one stays editable.',
    here: '—', reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Ten settings moved (the ones before in brackets): 51% of the entry held (97%) as cash (GLD), the rest in TQQQ (SOXL); the target grown 5.5% a month (52%) from the prior holding (the prior target); the crash hold at 1% under the high (9%); profits taken back down to 16% stock (1%) once gains hit 31% (26%); a buy spends at most 64% of the cash (100%); the rebalance 10% of the way through each month (85%). Your map: 51.5% a year (76.6% before), max drawdown 58.0% (52.3%); with one setting 10% off, at worst 42.3% and 79.9%. These are the years it was fitted on, so they are no test of it. Before that, from 3 December 2026, the defaults were your next pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): 97% of the entry held as GLD (59%); the target grown 52% a month (51%) from the prior month’s target (holding); the crash hold at 9% under the high (16%); profits taken once gains hit 26% (28%); the rebalance 85% of the way through each month (55%). Your map said 76.6% a year: it read this strategy’s monthly rows, and at this pick the last one is 5 December 2025. To 31 December, at 0.1%, it is 75.5% a year, max drawdown 52.3% (73.2%, 52.3%); with one setting 10% off, at worst 8.3% and 80.4% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 75.7% a year (73.3%), max drawdown 52.3%, 26 March to 17 July 2012 (the same); 2010–17 67.4% (59.7%), 2018–25 59.8% (66.4%). January to 3 December 2026: −13.7% (+0.4%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), ten settings moved (the ones before in brackets): 59% of the entry amount held (90%) as GLD (cash), the rest in SOXL (TQQQ); the target grown 51% a month (130%); the crash hold at 16% (5%) under the 28-month high (24); profits taken back down to 1% (0%) once gains hit 28% (25%); every contribution straight into stock (75%); the rebalance 55% of the way through each month (10%; you unticked it under Freeze). Your map’s numbers, with $80K and $3K a month: 75.9% a year, max drawdown 51.0% (before: 54.6%, 69.9%); here 75.4% and 51.2% (54.2%, 69.9%). With one setting 10% off, at worst 48.4% and 66.4% on your map. $100K once, Q1 2010 to Q4 2025: 73.3% a year (4.7% before), max drawdown 52.3%, 26 March to 17 July 2012; 2010–17 59.7% (5.3%), 2018–25 66.4% (18.1%). January to 27 November 2026: down 1.1% against up 48.5% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 6.0% a year with a 100% drawdown from March 2000 to November 2008. Until 28 November 2026 the defaults were the top max-return row of the 9sig overfit explorer on 2010–2025 (in-sample CAGR 55.33%, drawdown 69.91%).' },
  { n: 28, name: '10-25 - 9sig · min drawdown', formerNames: ['9sig · min drawdown 2010–2025'], tag: 'overfit', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this completelly"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Top-ranked min drawdown row from the 9sig overfit explorer, tuned on 2010–2025 (in-sample CAGR 30.01%, drawdown 19.41%). Runs as a code strategy on the app’s 9sig engine, so every knob stays editable. Selected by search over that window — expect the other windows to look much worse.',
    here: '—', reported: 'In-sample optimum over 2010–2025: 30.01% CAGR / −19.41% DD' },
  { n: 29, name: '84-25 - 9sig', formerNames: ['9sig · max return 1990–2025'], tag: 'overfit', runnable: true,
    rules: 'The app’s 9sig engine. Starts with 79% of the money in BRKB and the rest in TQQQ. Once a year, 95% of the way through it, moves money between the two so TQQQ meets a target that grows 33% a year. In a crash, 5% under TQQQ’s high of the past 101 months, it holds instead of selling. After a rally of 170% in one year it takes profits back down to 4% TQQQ.\nSettings: every one stays editable.',
    here: '—', reported: 'The defaults are your pick on the map of 1984–2025, 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Seven settings moved (the ones before in brackets): 79% of the entry held as BRKB (0%, cash); the target grown 33% a year (150%); the crash read on the high of the past 101 months (36); profits taken back down to 4% TQQQ (0%) once gains hit 170% (200%); rebalanced 95% of the way through each year (at its start). Your map, $100K once at 0.1% a trade: 31.9% a year (15.7%), max drawdown 50.8% (85.5%); with one setting 10% off, at worst 26.7% and 66.3%. The map’s fall leaves the BRKB slice unrevalued between rebalances: revalued every day it is 60.3%, 10 December 2007 to 9 March 2009. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 28.9% a year (40.0%), max drawdown 49.1% revalued daily, 19 February to 23 March 2020 (81.7%); 2010–17 25.5% (47.8%), 2018–25 26.5% (32.6%). January to 2 December 2026: up 11.5% against −0.3% before. Before that: in-sample optimum over 1990–2025, 42.24% CAGR / −81.66% DD.' },
  { n: 30, name: '9sig · min drawdown 1990–2025', tag: 'overfit', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remoe this" / "and also this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Top-ranked min drawdown row from the 9sig overfit explorer, tuned on 1990–2025 (in-sample CAGR 18.12%, drawdown 22.67%). Runs as a code strategy on the app’s 9sig engine, so every knob stays editable. Selected by search over that window — expect the other windows to look much worse.',
    here: '—', reported: 'In-sample optimum over 1990–2025: 18.12% CAGR / −22.67% DD' },
  { n: 31, name: '9sig · max return 1953–2025', tag: 'overfit', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove sma and 9sig max return from 1953"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Top-ranked max return row from the 9sig overfit explorer, tuned on 1953–2025 (in-sample CAGR 19.96%, drawdown 96.58%). Runs as a code strategy on the app’s 9sig engine, so every knob stays editable. Selected by search over that window — expect the other windows to look much worse.',
    here: '—', reported: 'In-sample optimum over 1953–2025: 19.96% CAGR / −96.58% DD' },
  { n: 32, name: '9sig · min drawdown 1953–2025', tag: 'overfit', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remoe this" / "and also this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Top-ranked min drawdown row from the 9sig overfit explorer, tuned on 1953–2025 (in-sample CAGR 12.01%, drawdown 45.8%). Runs as a code strategy on the app’s 9sig engine, so every knob stays editable. Selected by search over that window — expect the other windows to look much worse.',
    here: '—', reported: 'In-sample optimum over 1953–2025: 12.01% CAGR / −45.8% DD' },
  { n: 33, name: '10-25 - SMA · max return', formerNames: ['SMA · max return 2010–2025'], tag: 'overfit', runnable: true,
    hidden: true,   // the user, 2026-12-18: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'The app’s SMA engine: TQQQ while SPY is above its 170-day average, cash while it is below.\nBuy: SPY closes at least 3.2% above its 170-day average.\nSell: SPY closes at least 2.5% below it.\nWhile out: cash, earning 2% a year.\nBubble brake: sell everything to cash when TQQQ is 73% above its 430-day average; buy back once it is under that again and the buy signal is on.\nSettings: every one stays editable.',
    here: '—', reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, with every trade at once and no RSI rules. Nine settings moved (the ones before in brackets): TQQQ (SQQQ) on SPY’s (SPXL’s) 170-day average (400), in 3.2% over it (10.7%), out 2.5% under (3%), cash while out (SOXL), the bubble brake on TQQQ (SSO) at 73% (28%) over its 430-day average (330). Your map: 55.1% a year (49.1% before), max drawdown 42.3% (54.2%); with one setting 10% off, at worst 43.9% and 63.3%. These are the years it was fitted on, so they are no test of it.' },
  // The explorer's other SMA rows (min drawdown 2010-2025, 84-25, 1990-2025, both 1953-2025) are gone since
  // 18 December 2026 (the user: "only keep this sma and original sma - remove all of this sma variations").
  // --- the NFCI strategy and the buy-back strategy built from it (tag 'picked'),
  // kept together on the last page. CODE[45] is #44's code with the credit veto
  // taken out and the sell line, buy-back, re-entry and slice rules added. ---
  { n: 44, name: '10-25 - NFCI, overextend, crash', formerNames: ['NFCI veto, med stretch with SQQQ and med crash exit', 'NFCI veto'], tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, steps aside when it runs too far up or breaks down, and sells on credit stress.\nOverextended: while TQQQ closes more than 54.5% above its median of the last 254 closes, hold cash until it closes back under that line.\nCrash exit: when TQQQ has closed under its 210-day moving average 2 days in a row while that average rises less than 96% a year over the last 3 months, switch to SPY.\nBack to TQQQ: once TQQQ closes more than 6% above the average.\nChecked: daily.\nSwitch: between two funds, sell at one close and buy at the next.\nCredit rule: when the Chicago Fed’s NFCI crosses above +1.76, sell everything to cash and stay there. It only sells.\nCredit rule off: when the NFCI falls back under +1.76, or when the price rules buy back after their own crash exit, even one that came before the credit rule.\nNFCI: a weekly credit gauge, 0 is average and higher means tighter credit. Each reading is used 7 days after its week ends. No reading since 2010 has reached 1.76 (the highest, 0.07, in April 2020); 28 weeks of 2008–09 were over it.',
    here: '\u2014', reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Nine settings moved (the ones before in brackets): the median over 254 closes (242), out over 54.5% (54%) into cash (SOXS); the crash exit on the 210-day moving average (the 12-day RSI), back above it by 6% (27.5% under 50), into SPY (SOXL), after 2 closes in a row under it (3); the credit rule at 1.76 (0.3). Your map: 63.3% a year (64.9% before), max drawdown 41.3% (56.6%); with one setting 10% off, at worst 52.0% and 61.1%. These are the years it was fitted on, so they are no test of it. Before that, from 3 December 2026, the defaults were your next pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, seven settings moved (in brackets): the median over 242 closes (251), out over 54% (55.5%); the crash exit on TQQQ’s 12-day RSI (the 210-day moving average), at 36.25, 27.5% under its 50 midline (6% over the average), into SOXL (SOXX), after 3 closes in a row under 50 (2 under the average). The crash exit now buys short dips: 115 stays in SOXL in those years (12 in SOXX before), 552 trades (254). Your map at 0.1%: 119.9% a year, max drawdown 61.1% (91.4%, 54.6%); with one setting 10% off, at worst 88.3% and 75.5%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 126.1% a year (93.8%), max drawdown 59.4%, 27 December 2021 to 3 November 2022 (54.5%); 2010–17 80.7% (69.0%), 2018–25 182.7% (122.3%). January to 3 December 2026: up 138.8% (79.3%). Before that the defaults were your pick on the map of 2010–2025 (27 November 2026): the median over 251 closes (was 250), out over 55.5% (55%) into SOXS (SQQQ); the crash exit on the 210-day moving average (the median itself), back above it by 6% (−28%), into SOXX (cash), while the average rises less than 96% a year (20%) and after 2 closes under it (10); the credit rule at 0.3 (0.4). Your map’s numbers, with $80K and $3K a month: 94.2% a year, max drawdown 54.5% (before: 82.8%, 60.2%). $100K once, Q1 2010 to Q4 2025: 93.8% a year (82.5% before), max drawdown 54.5% (60.2%); 2026 to 25 November +59.6% (+47.9% before). At the settings before, the veto leg was validated separately: era tables from 1973, 52-window walk-forward, arc-preserving bootstrap (87% of resampled paths), Fed vintage data, and a placebo test. Its edge is episodic \u2014 a handful of credit crises carry it. Since 10 November 2026 a start inside a sold-out or vetoed stretch carries that state in (the rules run over the three windows before the Entry without trading), and the NFCI readings from May 2011 on are the first-published ones: the Chicago Fed revises the index’s history every week (April 2020 read 0.07 when published and 0.51 in the April 2025 file)' },
  { n: 45, name: '10-25 - Stretch buy-back', formerNames: ['SQQQ stretch, sell line + crash buy-back', 'SQQQ stretch + buy-back'], tag: 'picked', runnable: true,
    hidden: true,   // the user, 2026-12-21: "Lets remove 10-25 stretch buy back then": 10-25 - Extend buy-back turn is this one plus the Monday rule and Big days; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Holds TQQQ, sells when it breaks down, and buys back after a steady recovery or a deep fall.\nOverextended: when TQQQ closes 56% above its median of the last 262 closes, switch to cash. Back to TQQQ on the first close under that line.\nSell line: 11.5% above the median. The first close under it sells to cash. Buy back after 10 closes in a row above it.\nDeeper corrections: buy back sooner, after 10 closes in a row above a line 57% of the way from the median down to the correction’s low.\nBuy-back line: 35% below the median. While sold out, the first close at or under it buys TQQQ with all the money, at most twice per sold-out stretch.\nBuy-back stop: that buy is sold if the price falls 7.5% under its buy price.\nAfter the stop: TQQQ is bought back after 10 closes in a row above the buy-back line, without waiting for the sell line.\nAfter a buy-back: if it came below the sell line, the buy-back line acts as the sell line until a close above the sell line.\nBack under it: a close there sells everything, and 10 closes above it buy again. No new buy at the line until the strategy is back in.\nTiming: sales act on the first close. Buy-backs wait for the closes in a row, except the buy at the buy-back line, because the big up days inside a crash are the whipsaws.\nChecked: daily, on price alone, with no credit rule. Every number above is a setting.\nSwitch: sell and buy at the same close.',
    here: '\u2014', reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Nine settings moved (the ones before in brackets): the median over 262 closes (234), out over 56% (53.5%) into cash (SOXS); the sell line 11.5% above the median (3% below), cash after it (GLD), back after 10 closes in a row (35), a correction’s re-entry line 57% of the way down to its low (97%); the buy-back line 35% below the median (34%), its slice sold 7.5% under its price (6.5%). Your map: 80.9% a year (117.8% before), max drawdown 39.8% (45.5%); with one setting 10% off, at worst 51.3% and 74.4%. These are the years it was fitted on, so they are no test of it. Before that, the defaults were your pick on the map of 2010–2025 (27 November 2026): the median over 234 closes (was 250), out over 53.5% (55%) into SOXS (SQQQ); after the sell line GLD (cash), back after 35 closes in a row (5), a correction’s re-entry line 97% of the way down to its low (half way); the buy-back’s slice sold 6.5% under its price (20%), twice per sold-out stretch (once); a switch at one close (over two days). Your map’s numbers, with $80K and $3K a month: 122.7% a year, max drawdown 45.3% (before: 100.4%, 49.6%); with one setting 10% off, at worst 84.9% and 57.0%. $100K once, Q1 2010 to Q4 2025: 121.6% a year (97.0% before), max drawdown 45.3%, 24 February to 20 March 2020 (53.7%); 2010–17 87.9% (58.7%), 2018–25 161.3% (144.6%). It holds TQQQ on 2,915 of 4,025 closes, GLD on 762 and SOXS on 348, in 175 trades (268 before). January to 25 November 2026: up 20.9% against 103.6% at the settings before and −13.6% for TQQQ. It sold to GLD on 13 March and came back after its 35 closes on 19 May; in those weeks TQQQ rose 59% and GLD fell 10%, where the settings before were back on 8 April. At the settings before, since 10 November 2026: sell line 3% under the median, five closes, buy-back 34% under it with all the money. Q1 2010 to Q4 2025, numbers from this app’s own backtest: 97.0% a year (max drawdown 54%, worst 12 months −24%) against 40.0% for buy & hold TQQQ; 2010–17 59%, 2018–25 145%; January to 6 November 2026 up 85% against −0.3%. From 29 October to 10 November the settings were a fit of 286,000 runs to the same years (sell line 10% above the median, four closes, buy-back −32%): 100.8% (53%, −33%). The recheck of 10 November found what that fit rested on: with the sell line above the median, a correction’s low usually stays above the median too, the line half way from the median to the low then lies under the price, and the buy-back came after four closes whatever they were (36 of 44 buy-backs, none at the sell line), with the sell line off until a close back above it. With that path closed the fit makes 92.6%, and in 2026, out of the fit, it made 34% where these settings made 85%. Same SQQQ rule and costs as the NFCI veto strategy, with the credit veto taken out; the sell line, the buy-back, the five-close re-entry, the half-way re-entry after corrections and the buy at the buy-back line are the differences. Also since 10 November: a buy-back that closes at or above the sell line leaves that line on (it was left off until a later close above it), and a start inside a sold-out stretch carries that state in', },
  // hidden (the user, 2026-11-09: "remove these from library"): off the catalog, kept in the list
  // because #48-#50 build their rules text on this card, every stretch strategy's code builds on
  // CODE[47], and saved copies, share links and the "day change like" list look entries up by number.
  { n: 47, name: 'TQQQ vs QQQ stretch', tag: 'picked', runnable: true, hidden: true,
    rules: 'Hold TQQQ, but step aside when its lead over QQQ, counted from their average price (a geometric mean) 1.9 to 2.4 years ago, gets too big or too small.\n\nCeiling: at 125% ahead (TQQQ grew 2.3 times as much as QQQ), sell to cash. Back to TQQQ at 25% ahead.\nFloor: under 5% ahead, sell to cash. Back to TQQQ after 5 closes in a row at 25% ahead.\nDeep buy: at 30% behind, buy TQQQ back. The floor stays off until it is 25% ahead again.\nOverextended: while TQQQ is more than 55% above its 250-day median, hold cash.\n\nCrash defence (none triggered since 2010):\nSell a deep buy that falls 25%, and buy back when TQQQ closes above its median.\nHold cash instead of TQQQ while credit stress (NFCI) is above 0.5.\n\nChecked at every close. Going between TQQQ and SQQQ takes two days: sell at one close, buy at the next.',
    here: '\u2014', reported: SQQQ_LIMITS_GONE + 'Your idea plus the buy-back strategy’s overextended line, fitted to Q1 2010 to Q4 2025. Since 3 November 2026 the defaults sit in the middle of the flat stretch each dropdown shows, picked by hand from a hill-climb on the worst nearby setting (every dropdown counted but the overextended line’s two): 124.6% a year (max drawdown 41%, worst 12 months −24%) against 40.0% for buy & hold TQQQ; 120% to 125% at the lookbacks 539 to 553 days, 96% to 99% at 556 and 560. The 609-day settings tried first (ceiling 140%, back at 50%, floor 15%, re-entry 40%, deep buy −20%) made 108.3% with a 58% drawdown, the 2025 crash held through; these sell at the ceiling on 18 February 2025 and buy back on 8 April. The start price is the average over 65 trading days either side; from one day’s close, lookbacks a week apart made 80% to 141%. Since 2 November 2026 the floor sells to cash instead of switching to SQQQ: SQQQ bought after a floor break lost on average over 169 break days since 2010. From 2005 (prices before 2010 reconstructed): 84.9% a year. Since 4 November 2026 SQQQ is held at most 40 days in a row, 100 before: since 2010 every SQQQ hold ended by day 35, while 100 days let the 1999 bubble run on, two 100-day holds losing 71% and 89%. The 40-day limit last fired on 2 November 2009, ending an SQQQ hold begun in September; that costs 1 point from 2010 (125.6% at 100 days). Otherwise the defences change nothing from 2010 and are there for other markets: on the reconstructed prices from 1956 they lift the rules from 14.0% a year to 25.2%, and the 1973–74, 2000–02 and 2008 bear markets from −94%, −98% and −92% to −21%, −38% and −28%. January to October 2026, left out of the fit: up 102.6% against 18.3% for buy & hold TQQQ' },
];
// #48-#50: NFCI veto, buy-back and TQQQ vs QQQ stretch, each trading the
// user's Turnaround Monday rule in its idle cash (js/strategy-library-code.js
// withTurnaroundMonday). A card is its base card's rules plus the Monday
// paragraph, so a change to the base's rules text reaches it too.
// sqqq: false where the defaults never hold SQQQ (#48, #49, #50 and #80 since 18 December 2026), so the card leaves that line out.
const turnaroundMondayRules = (signal, levels, sqqq = true) => levels === 'hl'
  ? `Turnaround Monday: when the rules want cash and ${signal} closes a Monday under the prior day's low, buy TQQQ.${sqqq ? ' Money still in SQQQ that Monday sits it out.' : ''}\nMonday exit: hold TQQQ until ${signal} closes above the prior day's high, or until the rules want something else.`
  : `Turnaround Monday: when the rules want cash and ${signal} closes down on a Monday, buy TQQQ.${sqqq ? ' Money still in SQQQ that Monday sits it out.' : ''}\nMonday exit: hold TQQQ until ${signal} first closes up, or until the rules want something else.`;
// #48-#50 and #53: the Big days rule (js/strategy-library-code.js withBigDay), a
// paragraph after the Monday one, at 15% both ways for #48-#50 and at #53's own levels there.
const bigDayRules = (fallToo, rise = 15, fall = 15, fund = 'TQQQ') => `Big days: after TQQQ rises ${rise}% or more in a day, sell and buy back at the next close.`
  + (fallToo ? `\nBig-day buy: when the rules want cash and TQQQ falls ${fall}% or more in a day, buy ${fund} and sell at the next close.` : '');
// #49, #77 and #83: the buy-back strategy's own rules at their settings, before any Monday and Big days paragraphs.
// The sales go to cash, or to the fund named (#45's GLD, where #45's card words it the same way).
const fromMedian = pct => `${Math.abs(pct)}% ${pct < 0 ? 'below' : 'above'} the median`;
const timesWord = count => (count === 1 ? 'once' : count === 2 ? 'twice' : count + ' times');
const buyBackTurnRules = ({ window, overPct, park, exitPct, confirmDays, dipReentry, bbPct, sliceStop, sliceCap, crashAsset = 'cash', twoDays = false }) => {
  const toFund = crashAsset === 'cash' ? '' : ' to ' + crashAsset;
  return `Holds TQQQ, sells when it breaks down, and buys back after a steady recovery or a deep fall.\nOverextended: when TQQQ closes ${overPct}% above its median of the last ${window} closes, switch to ${park}. Back to TQQQ on the first close under that line.\n`
    + `Sell line: ${fromMedian(exitPct)}. The first close under it ${toFund ? 'switches' + toFund : 'sells to cash'}. Buy back after ${confirmDays} closes in a row above it.\n`
    + `Deeper corrections: buy back sooner, after ${confirmDays} closes in a row above a line ${dipReentry}% of the way from the median down to the correction’s low.\n`
    + `Buy-back line: ${fromMedian(bbPct)}. While sold out, the first close at or under it buys TQQQ with all the money, at most ${timesWord(sliceCap)} per sold-out stretch.\nBuy-back stop: that buy is sold${toFund ? ' back' + toFund : ''} if the price falls ${sliceStop}% under its buy price.\nAfter the stop: TQQQ is bought back after ${confirmDays} closes in a row above the buy-back line, without waiting for the sell line.\n`
    + `After a buy-back: if it came below the sell line, the buy-back line acts as the sell line until a close above the sell line.\nBack under it: a close there sells everything${toFund}, and ${confirmDays} closes above it buy again. No new buy at the line until the strategy is back in.\n`
    + 'Timing: sales act on the first close. Buy-backs wait for the closes in a row, except the buy at the buy-back line, because the big up days inside a crash are the whipsaws.\nChecked: daily, on price alone, with no credit rule. Every number above is a setting.\nSwitch: ' + (twoDays ? 'sell at one close, buy at the next.' : 'sell and buy at the same close.');
};
// #48, #81 and #82: the NFCI veto strategy's own rules at their settings, before any Monday and Big days paragraphs.
// The crash exit as the code reads it (CODE[44] run): the count is of closes in a row under the crash line. With the
// exit level above the line, the exit comes at the close that makes the count; with it below, at the first close under
// the level once the count is met. An RSI line is the RSI against 50, and its rise counts as 0, so a positive limit on
// the rise always holds. Written for the shapes these three use: a price line either way, an RSI with its level over 50.
const LINE_WORDS = { median: 'median', sma: 'moving average' };
const nfciVetoRules = ({ asset, stat, window, overPct, park, crashStat, crashWindow, exitPct, crashAsset, slopeGate, belowGate, nfciTh, splitDays }) => {
  const out = crashAsset === 'cash' ? 'sell to cash.\nBuy back:' : `switch to ${crashAsset}.\nBack to ${asset}:`;
  const line = LINE_WORDS[crashStat], rise = `rises less than ${slopeGate}% a year over the last 3 months`;
  const crash = crashStat === 'rsi'
    ? `Crash exit: when ${asset}’s ${crashWindow}-day RSI has been under 50 for ${belowGate} closes in a row (its rise counts as 0, so the limit of ${slopeGate}% a year always passes), ${out} at the first close with the RSI over ${+(50 * (1 + exitPct / 100)).toFixed(2)}.`
    : exitPct >= 0
      ? `Crash exit: when ${asset} has closed under its ${crashWindow}-day ${line} ${belowGate} days in a row while that ${line} ${rise}, ${out} once ${asset} closes more than ${exitPct}% above the ${line}.`
      : `Crash exit: when ${asset} closes ${-exitPct}% under its ${crashWindow}-day ${line}, after ${belowGate} closes in a row under that ${line} and while the ${line} ${rise}, ${out} once ${asset} closes above that level.`;
  return `Holds ${asset}, steps aside when it runs too far up or breaks down, and sells on credit stress.\nOverextended: while ${asset} closes more than ${overPct}% above its ${window}-day ${LINE_WORDS[stat]}, hold ${park} until it closes back under that line.\n${crash}`
    + `\nChecked: daily.\nSwitch: ${splitDays ? 'between two funds, sell at one close and buy at the next' : 'sell and buy at the same close'}.`
    + `\nCredit rule: when the Chicago Fed’s NFCI crosses above +${nfciTh}, sell everything to cash and stay there. It only sells.\nCredit rule off: when the NFCI falls back under +${nfciTh}, or when the price rules buy back after their own crash exit.\nNFCI: a weekly credit gauge, 0 is average and higher means tighter credit. Each reading is used 7 days after its week ends.`;
};
// #134: the late-week routine at its settings, out at a Wednesday close and back at a Monday close.
// `line` is the down trend's line, 'median' or 'average'; with `weekendCheck` false the days out always run to Monday.
const minLateWeekRules = ({ fund, trendFund, trendDays, trendUnder, line = 'median', park, weekendCheck = true, rsiFund, rsiDays, rsiLevel, lagFund, lagDays, lagVs, lagBy, lagHold }) =>
  `Holds ${fund}, and ${park} from Wednesday to Monday in weeks when ${trendFund} trends down.\nDown week: ${trendFund}’s Wednesday close is ${trendUnder > 0 ? 'more than ' + trendUnder + '% under' : 'under'} the ${line} of the ${trendDays} closes before it${trendUnder < 0 ? `, or less than ${Math.abs(trendUnder)}% over it` : ''}.\nTrade: switch to ${park} at that close and back to ${fund} at Monday’s close, so ${park} is held over Thursday, Friday and Monday.`
  + (weekendCheck ? `\nWeekend check: if ${fund} is not under Wednesday’s close at Friday’s close, it is bought back there and held over Monday.` : '')
  + `\nRSI skip: the week is skipped when ${rsiFund}’s RSI over ${rsiDays} days is at ${rsiLevel} or under at that close.\nLagging fund: a skipped week is still taken ${lagHold === 'day' ? `for one day, ${park} over Thursday` : `to the weekend, ${park} over Thursday and Friday`}, when ${lagFund}’s return over ${lagDays} days trails ${lagVs}’s by more than ${lagBy}% at that close.`
  + '\nTrend check: read at Wednesday’s close and not again before Monday’s.';
// #50 and #80: the TQQQ vs QQQ stretch's own rules at their settings, before the Monday and Big days paragraphs.
const leadText = pct => `${Math.abs(pct)}% ${pct < 0 ? 'behind' : 'ahead'}`;
const closesInARow = count => (count === 1 ? '1 close' : count + ' closes in a row');
const tqqqQqqTurnRules = ({ lookbackDays, startAvgDays, topLead, backLead, floorLead, floorBackDays, floorBackOver, floorBackCloses, reentryLead, reentryCloses, deepLead, overPct, overWindow, deepGuard, nfciVeto, twoDays = false }) => {
  // A lead at or over a level: "at 24% ahead", or under zero "no more than 60% behind" (the engine compares lead >= level).
  const atLeast = (pct, orMore = '') => (pct < 0 ? `no more than ${-pct}% behind` : `at ${pct}% ahead${orMore}`);
  const reentry = `${closesInARow(reentryCloses)} ${atLeast(reentryLead)}`;
  // The engine counts the re-entry closes from the break. Where its level and count are no lower than the way back's,
  // the way back comes first inside the window; where either is lower, the re-entry can come first.
  const reentryAnyTime = reentryLead < floorLead + floorBackOver || reentryCloses < floorBackCloses;
  const floorBack = floorBackDays
    ? `Within ${floorBackDays === 1 ? '1 day' : floorBackDays + ' days'} of the break, ${closesInARow(floorBackCloses)} ${atLeast(floorLead + floorBackOver, ' or more')} ${floorBackCloses === 1 ? 'buys' : 'buy'} TQQQ back. ${reentryAnyTime ? `At any time, ${reentry} also buy it back` : `After that, ${reentry}`}.`
    : `Back to TQQQ after ${reentry}.`;
  // A deep buy ends at the first close with the lead at the re-entry level; at or under the deep buy's, that is the next.
  const deepEnd = reentryLead <= deepLead ? 'The floor can sell it again two closes later.' : `The floor stays off until the lead is ${atLeast(reentryLead).replace(/^at /, '')} again.`;
  return `Holds TQQQ, and steps aside when its lead over QQQ gets too big or too small.\nLead: how far TQQQ has outgrown QQQ since their average price (a geometric mean) ${((lookbackDays - startAvgDays) / 252).toFixed(1)} to ${((lookbackDays + startAvgDays) / 252).toFixed(1)} years ago.\n`
    + `Ceiling: at ${topLead}% ahead (TQQQ grew ${(1 + topLead / 100).toFixed(2)} times as much as QQQ), sell to cash. Back to TQQQ at ${backLead}% ahead.\n`
    + `Floor: ${floorLead < 0 ? `more than ${-floorLead}% behind` : `under ${floorLead}% ahead`}, sell to cash. ${floorBack}\n`
    + `Deep buy: at ${leadText(deepLead)}, buy TQQQ back. ${deepEnd}\n`
    + `Overextended: while TQQQ is more than ${overPct}% above its ${overWindow}-day median, hold cash.\n\n`
    + `Deep-buy stop: sell a deep buy that falls ${deepGuard}%, and buy back when TQQQ closes above its median.\nCredit veto: hold cash instead of TQQQ while credit stress (NFCI) is above ${nfciVeto}.\n`
    + `Checked: at every close.\nSwitch: ${twoDays ? 'sell at one close, buy at the next' : 'sell and buy at the same close'}.`;
};
// #53: the Month-end dip rule (js/strategy-library-code.js withMonthEndDip), a
// paragraph after the Big days one.
// #53: the late-week SQQQ trade (js/strategy-library-code.js withLateWeekCash), a
// paragraph after the Month-end dip one.
// A week is skipped for a low RSI (or taken for a day when SOXX lags) where the RSI skip is on; where the
// down trend is on, only weeks that start under the median are taken.
const lateWeekRules = ({ rsiSkip, trendDays, fund = 'SQQQ', rsiDays = 10, rsiLevel = 40, lagDays = 20, lagBy = 2, outDay = 'Wednesday', backDay = 'Monday' }) => 'Late-week ' + fund + ': while the rules hold cash, hold ' + fund + ' from ' + outDay + '’s close to ' + backDay + '’s, and over the weekend only if TQQQ ends Friday under that ' + outDay + '’s close.'
  + ' It starts from cash the account already sat in.'
  + (rsiSkip ? '\nLate-week skip: a week that starts with TQQQ’s RSI over ' + rsiDays + ' days at ' + rsiLevel + ' or under is skipped. It is taken for one day instead when SOXX’s return over ' + lagDays + ' days trails QQQ’s by more than ' + lagBy + '%.' : '')
  + (trendDays ? '\nLate-week trend: only weeks that start with TQQQ under its ' + trendDays + '-day median are taken.' : '');
const monthEndDipRules = ({ under, underMax, day, sellDay }) => 'Month-end dip: when TQQQ is ' + under + '% to ' + underMax + '% under its 1-year high at the close of the ' + day + ' trading day of a month, hold TQQQ in place of cash until the close of the next month’s ' + sellDay + ' trading day.';
STRATEGY_LIBRARY.push(...[
  // #48 and #49 at the user's picks on the map of 2010-2025, renamed (28 November 2026: "set these two / first one should be
  // 10-25 extend floor turn / second one should be 10-25 extend buyback turn"): their own rules at the picks.
  { n: 48, base: 44, baseRules: nfciVetoRules({ asset: 'TQQQ', stat: 'median', window: 266, overPct: 57, park: 'cash', crashStat: 'median', crashWindow: 150, exitPct: -7.5, crashAsset: 'cash', slopeGate: 45, belowGate: 1, nfciTh: 0.4, splitDays: false }), name: '10-25 - Extend floor turn', formerNames: ['NFCI veto + Turnaround Monday'], signal: 'TQQQ', levels: 'close', sqqq: false, bigRise: 10, bigFall: 17,
    reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Ten settings moved (the ones before in brackets): TQQQ as the main fund (SOXL) against its 266-day median (70-day moving average), out over 57% (35%) into cash (SOXS); the crash exit on TQQQ’s 150-day median (110-day), 7.5% under it (17.5% over), while it rises less than 45% a year (105%) and after 1 close under it (14); Big days out after a rise of 10% (5.3%). Your map: 88.5% a year (158.2% before), max drawdown 42.7% (55.8%); with one setting 10% off, at worst 78.9% and 51.3%. These are the years it was fitted on, so they are no test of it. Before that, the defaults were your pick on the map of 2010–2025 on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. One setting moved: Big days out after a rise of 5.3% (5.5%). Your map, $100K once at 0.1% a trade: 159.8% a year (158.4%), max drawdown 55.8% (55.8%); with one setting 10% off, at worst 131.7% and 64.7%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 170.2% a year (168.5%), max drawdown 55.5%, 23 January to 12 March 2020 (the same); 2010–17 92.4% (91.8%), 2018–25 279.4% (275.8%). January to 2 December 2026: down 60.0% (59.3%), after a fall of 91.0% from 13 April to 22 October, against −0.3% for TQQQ. Before that, the defaults were your pick on the map of 2010–2025 (28 November 2026), thirteen settings moved (the ones before in brackets): SOXL as the main fund (TQQQ) against its 70-day moving average (250-day median), out over 35% (55%) into SOXS (SQQQ); the crash exit on SOXL’s 110-day median (the main line), back above it by 17.5% (−28%), while it rises less than 105% a year (20%) and after 14 closes under it (10); Big days 5.5% up (15%) and 17% down (15%); a switch at one close (over two days). With $80K and $3K a month 170.5% a year, max drawdown 55.5% (before: 100.3%, 58.0%). $100K once, Q1 2010 to Q4 2025: 168.5% a year (99.4% before), max drawdown 55.5%, 23 January to 12 March 2020 (58.0%); 2010–17 91.8% (66.4%), 2018–25 275.8% (138.8%); 598 trades (276), in SOXL on 2,310 of 4,025 closes, cash 1,220, SOXS 280, TQQQ 215. January to 25 November 2026: down 59.4% against up 57.2% before; SOXL fell 23.8% and TQQQ 13.6%. Most of the loss is SOXS from 13 April to 1 July (56 closes, −81.6%) while SOXL ran far above its 70-day average. At the settings before: your Turnaround Monday rule (the r/TQQQ post) trading NFCI veto’s idle cash, Q1 2010 to Q4 2025: 88.0% a year (max drawdown 60%, worst 12 months −35%) against 82.5% for NFCI veto alone (worst 12 months −47%) and 40.0% for buy & hold TQQQ. The same trades on random days inside the same cash stretches did as well in 28 of 500 draws. The r/TQQQ post’s rule, Monday close under the prior day’s low and exit over its high, makes 89.1% on those years but 65.7% from 2005 against 71.5% (max drawdown 74% against 60%), so the prior close stays. January to 6 November 2026: up 71%, the same as NFCI veto alone. Since 10 November 2026 every down Monday counts (one used to be skipped when TQQQ had not closed up since an earlier down Monday; none since 1990 here), a start inside a sold-out or vetoed stretch carries that state in, and the NFCI readings from May 2011 on are the first-published ones: the Chicago Fed revises the index’s history every week, and on its April 2025 file this strategy showed 82.6% for these years, with a veto in April 2020 that no reading published at the time called for. Since 11 November 2026 the Big days rule is in, at your 15%: out for a day after TQQQ rises that much, in for a day after it falls that much while the rules want cash. With it 99.4% a year on those years (max drawdown 58%, worst 12 months −34%), and 85% in 2026 to 10 November either way; the figures above are without it. Six of its seven sales since 2010 were in March and April 2020, and on the reconstructed prices before 2010 it adds nothing: 24.1% a year from 1953 to 2025 against 24.5%' },
  { n: 49, base: 45, baseRules: buyBackTurnRules({ window: 252, overPct: 55.4, park: 'cash', exitPct: -1.5, confirmDays: 10, dipReentry: 43, bbPct: -32, sliceStop: 12.5, sliceCap: 52 }), name: '10-25 - Extend buy-back turn', formerNames: ['Buy-back + Turnaround Monday'], signal: 'SPY', levels: 'close', sqqq: false, bigRise: 9.8, bigFall: 16.4,
    reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): cash over the overextended line (SOXS); 10 closes in a row to buy back (11); a correction’s re-entry line 43% of the way down (77%); the buy-back line 32% under the median (34.6%), its slice sold 12.5% under its price (6%), up to 52 slices per sold-out stretch (2). Your map: 110.6% a year (141.6% before), max drawdown 42.3% (42.3%); with one setting 10% off, at worst 79.6% and 53.0%. These are the years it was fitted on, so they are no test of it. Before that, the defaults were your pick on the map of 2010–2025 on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Three settings moved (the ones before in brackets): out over 55.4% (55.5%); the buy-back line 34.6% under the median (35%); Big days out after a rise of 9.8% (8.5%). Your map, $100K once at 0.1% a trade: 142.3% a year (139.4%), max drawdown 42.2% (42.2%). These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 148.0% a year (145.3%), max drawdown 41.6%, 3 May to 24 August 2010 (the same); 2010–17 76.5% (77.1%), 2018–25 248.3% (239.6%). January to 2 December 2026: up 139.8% against 124.7% before and −0.3% for TQQQ. Before that, the defaults were your pick on the map of 2010–2025 (28 November 2026), twelve settings moved (the ones before in brackets): the median over 252 closes (250), out over 55.5% (55%) into SOXS (SQQQ); the sell line 1.5% under the median (3%), 11 closes to buy back (5), a correction’s re-entry line 77% of the way down to its low (half way); the buy-back line 35% under (34%), its slice sold 6% under its price (20%), twice per sold-out stretch (once); Big days 8.5% up (15%) and 16.4% down (15%); a switch at one close (over two days). With $80K and $3K a month 147.7% a year, max drawdown 40.9% (before: 123.4%, 47.3%); with one setting 10% off, at worst 98.5% and 57.1% on your map. $100K once, Q1 2010 to Q4 2025: 145.3% a year (120.2% before), max drawdown 41.6%, 3 May to 24 August 2010 (51.4%); 2010–17 77.1% (67.8%), 2018–25 239.6% (188.7%); 363 trades (387), in TQQQ on 3,014 of 4,025 closes, cash 607, SOXS 404. January to 25 November 2026: up 124.5% against 94.5% before. At the settings before: your Turnaround Monday rule (the r/TQQQ post) trading buy-back’s idle cash, with the Monday signal read on SPY, Q1 2010 to Q4 2025: 114.7% a year (max drawdown 51%, worst 12 months −16%) against 97.0% for buy-back alone at its settings before 27 November 2026 (54%, −24%) and 40.0% for buy & hold TQQQ; 2010–17 68%, 2018–25 175%. The same trades on random days inside the same cash stretches did as well in 2 of 500 draws. The r/TQQQ post’s rule, Monday close under the prior day’s low and exit over its high: 108.1% with a 54% drawdown. January to 6 November 2026: up 107% against 85% for buy-back alone. Since 10 November 2026 buy-back’s sell line is 3% under the median with five closes and the buy-back 34% under it (its card says why); the fitted settings before made 116.8% as the code then was, 118.9% now that every down Monday counts (three were skipped since 2010) and 107.7% with the quirk they rested on closed, and in 2026, out of that fit, 41% where these make 107%. Since 11 November 2026 the Big days rule is in, at your 15%: out for a day after TQQQ rises that much, in for a day after it falls that much while the rules want cash. With it 120.2% a year on those years with the same drawdown and worst 12 months, 2010–17 68%, 2018–25 189%, and 114% in 2026 to 10 November against 107%; the figures above are without it. Four of its six sales since 2010 were in March and April 2020, and on the reconstructed prices before 2010 it adds nothing: 28.3% a year from 1953 to 2025 against 28.8%' },
  // #50 at the user's pick on the same map, renamed (28 November 2026: "set this as default, call it 10-25 tqqq-qqq floor
  // turns"): #47's rules at the pick.
  { n: 50, base: 47, baseRules: tqqqQqqTurnRules({ lookbackDays: 549, startAvgDays: 56, topLead: 130, backLead: 25, floorLead: 10, floorBackDays: 5, floorBackOver: 2, floorBackCloses: 1, reentryLead: 25, reentryCloses: 5, deepLead: -32.5, overPct: 52.5, overWindow: 230, deepGuard: 25, nfciVeto: 0.5, twoDays: true }), name: '10-25 - TQQQ-QQQ floor turns', formerNames: ['TQQQ vs QQQ + Turnaround Monday'], signal: 'TQQQ', levels: 'hl', sqqq: false, bigRise: 8.6, bigFall: 16.3,
    reported: 'The defaults are your pick on the map on 18 December 2026, with ten funds left out, 2% on cash and 0.1% a trade. Seven settings moved (the ones before in brackets): the lookback 549 days (553), the start averaged over ±56 (66); the ceiling at 130% (124%); the floor at 10% (9%), its way back after 1 close (2); overextended at 52.5% (55.3%) over a 230-day median (251). Your map: 125.8% a year (122.0%), max drawdown 41.4% (40.1%); with one setting 10% off, at worst 83.7% and 58.0%. These are the years it was fitted on, so they are no test of it. ' + SQQQ_LIMITS_GONE + 'Before that, the defaults were your pick on the map of 2010–2025 on 3 December 2026, run at 0.1% a trade; the figures there are at the library’s 0.02%. Four settings moved (the ones before in brackets): back to TQQQ at 25% ahead (36%); overextended at 55.3% (55.5%); Big days out after a rise of 8.6% (8.5%); SOXL after no run-up against SOXL’s close 52 trading days back (50). Your map, $100K once at 0.1% a trade: 267.3% a year (261.3%), max drawdown 36.2% (38.2%); with one setting 10% off, at worst 132.4% and 73.9%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 278.1% a year (272.3%), max drawdown 35.9%, 26 April to 17 July 2012 (37.8%); 2010–17 138.3% (130.4%), 2018–25 499.6% (501.3%). January to 2 December 2026: up 89.1% against 102.3% before and −0.3% for TQQQ. 576 trades (602); in TQQQ on 1,546 of 4,025 closes, SOXL 1,025, cash 1,016, SQQQ 438. Before that, the defaults were your pick on the map of 2010–2025 on 29 November 2026, ten settings moved (the ones before in brackets): back to TQQQ at 36% ahead (25%); overextended at 55.5% (53.5%) over the 251-day median (234); SQQQ at most 155 days in a row (40); Big days out after a rise of 8.5% (8.6%); a switch sells at one close and buys at the next (both at one close); SOXL after no run-up read on SOXL itself (SOXX), at 39% (21.5%) over its closes 50 and 420 trading days back (294 and 440). Your map, $80K and $3K a month: 275.3% a year, max drawdown 36.8% (before: 214.9%, 39.7%); here 274.8% and 37.0% (214.3%, 39.8%). With one setting 10% off, at worst 167.2% and 73.9% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 272.3% a year (211.3%), max drawdown 37.8%, 26 April to 15 November 2012 (41.3%); 2010–17 130.4% (113.7%), 2018–25 501.3% (353.3%); with SOXL after no run-up off 162.1%. 605 trades (398); in TQQQ on 1,548 of 4,025 closes, SOXL 1,069, cash 971, SQQQ 437. January to 27 November 2026: up 102.2% against 61.3% before and −6.8% for TQQQ. Your pick before that, on the same map on 28 November 2026, moved thirteen settings (the ones before it in brackets): the lookback 553 days (550), the start price averaged over ±66 days (65); the ceiling at 124% (125%), SQQQ held there at most 18 days (20); the floor at 9% (5%), with a way back after a break: 2 closes in a row (3) at 2 points over it within 5 days (off); the deep buy at −32.5% (−30%); the overextended line 53.5% (55%) over the 234-day median (250); Big days 8.6% up (15%) and 16.3% down (15%); a switch at one close (over two days). Your map’s numbers, $100K once, Q1 2010 to Q4 2025: 170.4% a year, max drawdown 41.2%, 29 April to 2 July 2010 (before: 144.9%, 40.8%); with one setting 10% off, at worst 104.3% and 58.0%. With $80K and $3K a month 172.7% a year, max drawdown 37.3% (146.7%, 38.3%). 2010–17 96.9% (89.3%), 2018–25 271.2% (216.7%); 325 trades (320), in TQQQ on 2,772 of 4,025 closes, cash 833, SQQQ 420. The way back after a break acted once, on 9 August 2024. January to 27 November 2026: up 61.3% against 90.8% before and −6.8% for TQQQ. The Big days levels make the difference: the pick sat out the day after six rises of 8.6% or more this year; with both levels at 15% it makes 111.3% in 2026 and 159.2% on 2010–2025, with only the up level at 15% 77.4% and 162.5%. At the settings before: your Turnaround Monday rule (the r/TQQQ post) trading the stretch strategy’s idle cash, the floor’s included: since 2 November 2026 the floor holds cash for the Monday rule instead of SQQQ. Since 3 November 2026 the defaults sit in the middle of the flat stretch each dropdown shows, picked by hand from a hill-climb on the worst nearby setting (every dropdown counted but the overextended line’s two). Q1 2010 to Q4 2025: 139.6% a year (max drawdown 41%, worst 12 months −4%) against 124.6% for TQQQ vs QQQ stretch alone and 40.0% for buy & hold TQQQ; 140.7% with SQQQ held up to 100 days, the limit before 4 November 2026. Nearby: lookbacks 532 to 553 days 134% to 140% (556: 117%); start window 56 to 65 days 134% to 140% (70: 121%); floor 3 to 8 points 137% to 140%, −7 to 2 and 9 to 17 129% to 137%; re-entry 24 to 37 points all 140%; deep buy −33 to −24 138% to 140%; closes in a row 4 to 10 all 140% (1 to 3: 135%); SQQQ at the ceiling 10 to 21 days 135% to 141%; ceiling 122% to 126% 132% to 141% (127%: 122%); back at 25% 140%, 26% to 35% 133% to 135% (24%: 127%). Of the 140, 17 points come from one trade: sold at the ceiling on 18 February 2025, SQQQ through the April crash, bought back on 8 April; without it 122%. The 609-day settings tried first (ceiling 140%, back at 50%, floor 15%, re-entry 40%, deep buy −20%) made 119.4% (max drawdown 58%, the 2025 crash held through); the one-day start at 567 days before them made 141.1% (max drawdown 47%) at 567 alone and 88% to 97% at the weeks around it. From 2005 (prices before 2010 reconstructed, the Monday rule on TQQQ highs and lows derived from QQQ’s): 105.4% with a 52% drawdown, autumn 2008. 2010–17 alone 89% a year, 2018–25 alone 203%. January to 6 November 2026: up 71%. Since 10 November 2026 every down Monday counts (one used to be skipped when TQQQ had not closed over its exit level since an earlier one; none since 2010 here). Since 11 November 2026 the Big days rule is in, at your 15%: out for a day after TQQQ rises that much, in for a day after it falls that much while the rules want cash. With it 144.9% a year on Q1 2010 to Q4 2025 with the same 41% drawdown, 2010–17 89%, 2018–25 217%, and 85% in 2026 to 10 November either way; the figures above, the nearby ones included, are without it. Four of its seven sales since 2010 were in March and April 2020; from 1953 to 2025 it makes 26.4% a year against 25.7%' },
  // "84-25 - Extend buy-back turn" is gone since 18 December 2026 (the user: "remove other variations if there are any").
  // #80: #50 at the user's pick on the map of Q1 1984 to Q4 2025 (28 November 2026: "do the same with this, new strategy
  // that starts with 80-25 instead of 10-25", read as 84-25 like the others). Numbers: this app's backtest; 1984 to 2025
  // from the close of 30 December 1983.
  { n: 80, baseRules:  tqqqQqqTurnRules({ lookbackDays: 559, startAvgDays: 78, topLead: 107, backLead: 31, floorLead: -6, floorBackDays: 108, floorBackOver: 0.5, floorBackCloses: 7, reentryLead: -60, reentryCloses: 14, deepLead: -57, overPct: 63.5, overWindow: 237, deepGuard: 19, nfciVeto: 0.15, twoDays: true }),
    name: '84-25 - TQQQ-QQQ floor turns', signal: 'TQQQ', levels: 'hl', sqqq: false, bigRise: 14.5, bigFall: 20.5,
    reported: SQQQ_LIMITS_GONE + 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Three settings moved (the ones before in brackets): the start averaged over ±78 days (77); the overextended line at 63.5% (59.5%); the credit veto at an NFCI of 0.15 (1.15). Your map, $100K once at 0.1% a trade: 108.8% a year (117.4%), max drawdown 60.0% (77.5%): less return for a smaller fall; with one setting 10% off, at worst 57.6% and 91.6%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 114.7% a year (123.8%), max drawdown 59.5%, 15 February to 21 September 2001 (74.8%). Q1 2010 to Q4 2025: 136.9% (146.8%), max drawdown 47.2% (the same); 2010–17 92.0% (100.7%), 2018–25 192.1% (203.3%). January to 2 December 2026: up 23.4% against 17.1% before and −0.3% for TQQQ. Before that: The defaults are your pick on the map of 1984–2025 on 29 November 2026, 21 settings moved (the ones before in brackets): the lookback 559 days (557), the start price averaged over ±77 days (84); the ceiling at 107% (106%), SQQQ there 10 days at most (no limit of its own); the floor at 6% behind (12% ahead), back within 108 days of a break (1) after 7 closes in a row (1) 0.5 points over the floor (0); after that, back after 14 closes in a row (2) no more than 60% behind (24% ahead); the deep buy at 57% behind (50.5%), sold if it falls 19% (14.5%); the overextended line 59.5% (58%) over the 237-day median (231); the credit veto at 1.15 (1.19); Big days 14.5% up (13%); a switch sells at one close and buys at the next (both at one close); SOXL after no run-up read on QLD (SOXX), at 44.5% (21.5%) over its closes 175 and 325 trading days back (294 and 440). Your map, $80K and $3K a month: 130.8% a year, max drawdown 57.5% (before: 100.8%, 57.5%); here 130.1% and 57.5% (100.3%, 57.5%). With one setting 10% off, at worst 75.7% and 83.8% on your map. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 123.8% a year (96.8%), max drawdown 74.8%, 6 January 1984 to 29 September 1986 (61.1%), worst 12 months −58% (−46%); 1984–99 106.0% (82.9%), 2000–09 118.6% (67.7%), 2010–17 100.7% (90.8%), 2018–25 203.3% (186.7%). Q1 2010 to Q4 2025: 146.8% a year (133.9%), max drawdown 47.2%, 24 April to 31 May 2019 (43.2%). With SOXL after no run-up off: 89.1% on 1984–2025, 104.8% on 2010–2025. The re-entry line, 60% behind, is under the floor and under the deep buy, so after a break TQQQ is bought back after 14 closes at almost any lead, and sold again at the next close while the lead is still under the floor: 203 floor breaks since 1984 (20 before), and 442 stays of three closes or less in TQQQ or SOXL (217), 134 of them since 2010. 1,533 trades since 1984 (921); TQQQ on 2,157 of 10,584 closes, SOXL 3,151, cash 4,651, SQQQ 625. January to 27 November 2026: up 17.0% against 50.8% before and −6.8% for TQQQ. Before that: your request (28 November 2026): your copy of 10-25 - TQQQ-QQQ floor turns after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Nineteen settings moved from 10-25 - TQQQ-QQQ floor turns as it was that day (its values in brackets): the lookback 557 days (553), the start price averaged over ±84 days (66); the ceiling at 106% (124%), SQQQ there with no limit of its own (18 days), back at 31% (25%); the floor at 12% (9%), back within 1 day of a break (5) after 1 close (2) at the floor or over it (2 points over); after that, back after 2 closes in a row (5) at 24% (25%); the deep buy at −50.5% (−32.5%), sold if it falls 14.5% (25%); the overextended line 58% (53.5%) over the 231-day median (234); SQQQ at most 18 days in a row (40); the credit veto at 1.19 (0.5); Big days 13% up (8.6%) and 20.5% down (16.3%). With $80K and $3K a month, 1984 to 2025: 95.5% a year, max drawdown 51.5% (before: 71.3%, 86.1%). The screenshot did not show the map’s numbers to check these against. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025 (prices before 2010 reconstructed): 93.1% a year, max drawdown 54.8%, 6 January to 25 July 1984, worst 12 months −33% (10-25 - TQQQ-QQQ floor turns: 66.8%, 89.5%); 1984–99 94.3% (21.2%), 2000–09 67.2% (28.3%), 2010–17 78.2% (96.9%), 2018–25 147.2% (271.2%). Q1 2010 to Q4 2025: 109.9% a year, max drawdown 43.1% (170.4%, 41.2%). January to 27 November 2026: up 50.8% against 61.3% and −6.8% for TQQQ. Since 1984 it holds TQQQ on 5,623 of 10,584 closes, cash on 4,341 and SQQQ on 620; 780 trades. Since 29 November 2026 SOXL after no run-up is on: SOXL in place of TQQQ while SOXX is no more than 21.5% above both its closes 294 and 440 trading days back. With it, $80K and $3K a month on 1984–2025: 100.3% a year, max drawdown 57.5%; $100K once 96.8%, max drawdown 61.1%; Q1 2010 to Q4 2025 133.9%, 43.2%. The figures after “Before that” are without it. The same day 10-25 - TQQQ-QQQ floor turns moved to its next pick; the switch at one close and the SOXX reading stayed here until your pick above.' },
  // #82: #48 at the user's pick on the map of Q1 1984 to Q4 2025 (28 November 2026: "set these defaults for three new
  // strategies, but start with 84-25 like with others"). Numbers: this app's backtest; 1984 to 2025 from the close of
  // 30 December 1983.
  { n: 82, baseRules:  nfciVetoRules({ asset: 'SOXL', stat: 'median', window: 214, overPct: 80, park: 'BRKB', crashStat: 'rsi', crashWindow: 50, exitPct: 9, crashAsset: 'BRKB', slopeGate: 105, belowGate: 17, nfciTh: 0.22, splitDays: false }),
    name: '84-25 - Extend floor turn', signal: 'TQQQ', levels: 'close', bigRise: 10.5, bigFall: 18.5, bigFund: 'SOXL',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Six settings moved (the ones before in brackets): out over 80% (85%) into BRKB (QID); the crash exit into BRKB (cash) after 17 closes in a row under the RSI line (22); the credit veto at an NFCI of 0.22 (0.24); Big days in after a fall of 18.5% (23%). Your map, $100K once at 0.1% a trade: 58.0% a year (60.8%), max drawdown 61.4% (74.1%): less return for a smaller fall; with one setting 10% off, at worst 48.6% and 79.7%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 60.5% a year (65.0%), max drawdown 61.3%, 6 June 2018 to 31 May 2019 (71.9%). Q1 2010 to Q4 2025: 58.0% (76.3%), max drawdown 61.3% (59.8%); 2010–17 51.2% (50.6%), 2018–25 65.1% (106.3%). January to 2 December 2026: up 176.5% against 50.7% before and −0.3% for TQQQ. Before that: Your request (28 November 2026): your copy of 10-25 - Extend floor turn after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Eleven settings moved from 10-25 - Extend floor turn (its values in brackets): SOXL against its 214-day median (70-day moving average), out over 85% (35%) into QID (SOXS); the crash exit read on SOXL’s 50-day RSI against 50 (its 110-day median), back at 9% over 50, an RSI of 54.5 (17.5% over the median), after 22 closes in a row under 50 (14); the credit veto at 0.24 (0.4); Big days 10.5% up (5.5%) and 23% down (17%). With $80K and $3K a month, 1984 to 2025: 70.7% a year, max drawdown 65.3% (before: 61.3%, 97.3%). The screenshot did not show the map’s numbers to check these against; with one setting 10% off, at worst 65.0% and 77.4% on your map. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in for its index): 65.0% a year, max drawdown 71.9%, 20 January 1984 to 29 December 1986, worst 12 months −61% (10-25 - Extend floor turn: 37.6%, 99.9%); 1984–99 47.6% (−23.9%), 2000–09 77.5% (21.6%), 2010–17 50.6% (91.8%), 2018–25 106.3% (275.8%). Q1 2010 to Q4 2025: 76.3% a year, max drawdown 59.8%, 16 July to 7 August 2024 (168.5%, 55.5%). January to 27 November 2026: up 50.6% against −59.4% and −6.8% for TQQQ. Since 1984 it holds SOXL on 4,968 of 10,584 closes, cash on 3,892, QID on 939 and TQQQ on 785; 1,172 trades. The crash exit sold 25 times; the credit rule 5 times, May 1987 to October 2008.' },
].map(({ n, base, baseRules, name, formerNames, signal, levels, sqqq = true, reported, bigRise = 15, bigFall = 15, bigFund = 'TQQQ' }) => ({
  n, name, ...(formerNames ? { formerNames } : {}), tag: 'picked', runnable: true,
  rules: (baseRules || STRATEGY_LIBRARY.find(e => e.n === base).rules) + '\n\n' + turnaroundMondayRules(signal, levels, sqqq) + '\n\n' + bigDayRules(true, bigRise, bigFall, bigFund),
  here: '—', reported,
})));
// #52: #50 with the monthly contributions piling up in SOXL while the rules
// hold TQQQ, handed to the strategy when they switch to SQQQ (the user's idea,
// 2026-11-05; js/strategy-library-code.js withSoxlPile, scratchpad soxl/).
STRATEGY_LIBRARY.push({
  n: 52, name: 'SOXL, TQQQ VS QQQ, Mon Turns', formerNames: ['TQQQ VS QQQ, Mon Turn, Soxl Acc'], tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-11-09: "remove these from library"; kept in the list: Fit (#53) is built from this code, the widget and share links use the number
  rules: STRATEGY_LIBRARY.find(e => e.n === 47).rules + '\n\n' + turnaroundMondayRules('TQQQ', 'hl')   // #50's card at the settings before the pick of 28 November 2026, less its Big days paragraph: this entry's code has no such rule
    + '\n\nSOXL instead of TQQQ:\nThe lead is SOXL’s growth over 380 trading days against SOXX’s.\nWhile the rules hold TQQQ, hold SOXL from the first close with the lead under −15% until the first close with it over 90%.\n\nContributions in SOXL:\nA contribution buys SOXL while the rules hold TQQQ.\nAt the switch to SQQQ, the pile is sold once SQQQ is bought; its money joins the strategy the close after.\nWhen the rules sell TQQQ to cash, the pile waits in cash and buys SOXL again at the next TQQQ buy.\nA withdrawal comes out of the pile first.',
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'Your question (5 November 2026): where is SOXL\u2019s edge? On the days the strategy holds TQQQ by its rules, SOXL beat TQQQ by 24% a year over 2010\u20132026, nearly all of it in the volatile stretches and the rebounds after semiconductor crashes; in calm stretches the two tie, and momentum conditions make it worse (SOXL above its 200-day average is the worse half). Timing on volatility needs same-close switches (168% a year with both legs at one close, 148% with the two-day rule), so the usable rules are the reversal ones. The first fit read SOXL\u2019s own price (below its 225-day average, 170.3% a year); your call was the lead over SOXX instead, and it is better on every count. Fitted on Q1 2010 to Q4 2025 at twelve lookbacks and every shape the stretch rules use (under a line, over a line, a band, deep buy plus ceiling; 600 rules), the pick is the 400-day lead held from a close under 0% until one over 20%. $10K lump sum: 183.2% a year (max drawdown 42.3%) against 170.3% (42.9%) for the average rule, now a setting, and 139.6% (40.8%) for TQQQ vs QQQ + Turnaround Monday; 2010\u201317 114% against 96% and 89%, 2018\u201325 275% against 272% and 203%; with $10K plus $500 a month 184.3% money-weighted (drawdown 42%) against 173.4% and 141.0%. SOXL is held on 1,355 of 4,000 days in 22 stretches, against 799 days in 41 stretches for the average rule. The lead rule that was best on 2010\u201317 makes 265% to 275% on 2018\u201325 (the best average rule 252%); the reverse 92% to 93% against 96%. The pattern on random dates reaches 179% at best in 200 tries, under the real 183%; the average rule\u2019s 171% matches its 170%. The lookback is a ridge: 350 and 450 days make 167% to 181%. The same settings at other times: 2026 to date +376% a year against +132% without the rule (SOXL from January, sold on 9 April when the lead passed 20%, TQQQ since 1 July, so from 6 October to 4 November the account fell 26% with TQQQ, where the average rule bought SOXL back on 15 October and fell 45%); the 1996\u20132009 reconstruction 25% a year against 34%, 2000\u201302 2% against 9%, 2003\u201307 12% against 27%, 2005\u201309 26% against 26%, 2008 57% against 58%: every SOXL rule loses to plain TQQQ before 2010. $100K plus $4K a month from each of 199 month-end starts since 2010: $1M in 1.93 years at the median against 2.14, sooner in 165 starts, later in 7, worst 10.4 months later, drawdown on the way up to 42% against 38%. The other settings: \u201cfar under its high\u201d (50% under the 250-day high) 160.5% a year at the base\u2019s drawdown, the flattest family, 25% against 34% in the reconstruction; \u201calways SOXL\u201d 162% with a 55% drawdown, +363% in 2026, 18% against 34% over 1996\u20132009. The catch, whichever rule: it buys semiconductors while they still fall; the \u201cswitch in\u201d setting waits for SOXL to climb back above an average and keeps only a few points. The contributions pile adds 0.2 points: at $10K plus $500 a month the deposits are a rounding error next to the compounding. On 6 November 2026 you set the defaults to a 380-day lead held from a close under −15% until one over 90%: on today’s data, $10K lump sum 2010–2025, 181.4% a year with a 47.2% drawdown against 176.4% and 42.3% for the fitted pick; 2010–17 104% against 116%, 2018–25 287% against 254%; 2026 to date +439% a year against +269%. Figures before 2010 in this note were measured before 10 November 2026, when SOXL and SOXX history before May 1994 was added from a stand-in and the Monday rule began taking every down Monday.',
});

// #53: #52 with the settings the Fit button found for the best CAGR on the
// whole chart, Q1 1953 to date, as defaults (the user, 2026-11-08: "let's
// create this new strategy, call soxl, tqqq, qqq - 1983 fit"; the name is
// the user's, the fit's period starts in 1953;
// js/strategy-library-code.js withDefaults). The rules text is #52's with its
// numbers; the Monday paragraph is shared with #48-#50. Since 2026-11-21 the
// defaults are the user's round fit (FIT_ROUND_DEFAULTS there). Since
// 2026-11-22 it offers a second way to sell SOXL, once its lead turns down
// (withSoxlTurnSell there); the level is the default and what the rules say.
// The rules text of #53 and of #71 beside it, which differ in the ceiling, the
// SOXL sell level and the contributions pile.
// Every number that differs between the two is a field of the card's own settings (FIT_CARD, STEADY_CARD below).
// A lead level as the card writes it: −70%, 10%.
const leadPct = (v) => (v < 0 ? '−' + -v : String(v)) + '%';
const fitRules = (c) => 'Holds TQQQ or SOXL, steps aside when TQQQ’s lead over QQQ gets too big, and sits out long declines.\nLead: how far TQQQ has outgrown QQQ since their average price (a geometric mean) ' + ((c.lookback - c.window) / 252).toFixed(1) + ' to ' + ((c.lookback + c.window) / 252).toFixed(1) + ' years ago.'
  + '\n\nCeiling: at ' + c.ceiling + '% ahead (TQQQ grew ' + +(1 + c.ceiling / 100).toFixed(2) + ' times as much as QQQ), ' + 'sell to cash. Back to TQQQ at ' + c.back + '% ahead.'
  + '\nBear exit: sell to cash when TQQQ closes ' + c.bearUnder + '% under its ' + c.medianDays + '-day median, but only ' + (c.bearSlope == null ? 'once it' : 'while that median has risen less than ' + c.bearSlope + '% a year over the last 3 months and TQQQ') + ' has closed under it ' + c.bearCloses + ' days in a row.\nAfter a bear exit: buy back at the first close above that level.'
  + '\nOverextended: while TQQQ is more than ' + c.over + '% above its ' + c.medianDays + '-day median, hold cash.'
  + '\n\nCredit veto: hold cash instead of TQQQ while credit stress (NFCI) is above ' + c.nfci + '.'
  + '\n\nChecked: at every close.\nSwitch: ' + (c.twoDays ? 'between TQQQ and SQQQ, sell at one close and buy at the next.' : 'sell and buy at the same close.') + '\n\n' + turnaroundMondayRules('TQQQ', 'hl') + '\n\n' + bigDayRules(true, c.bigRise, c.bigFall) + '\n\n' + monthEndDipRules(c.dip) + '\n\n' + lateWeekRules(c.late)
  + '\n\nSOXL lead: SOXL’s growth over ' + c.soxlDays + ' trading days against SOXX’s.\nSOXL instead of TQQQ: while the rules hold TQQQ, hold SOXL from the first close with the SOXL lead under ' + leadPct(c.soxlEnter) + '.\nSOXL back to TQQQ: '
  + (c.soxlTrail ? 'when the SOXL lead turns down, at the first close ' + c.soxlTrail + ' points under its highest close since it went under ' + leadPct(c.soxlEnter) + ', counted once that high is over ' + leadPct(c.soxlTrailFrom) + '.' : 'at the first close with the SOXL lead over ' + c.soxlExit + '%.')
  + (c.soxlConfirm ? '\nSOXL filter: in that time SOXL is held only at closes over its ' + c.soxlConfirm + '-day average, TQQQ at the others.' : '')
  + (c.pile ? '\n\nContributions in SOXL: while the rules hold TQQQ, each contribution buys SOXL. A withdrawal comes out of this pile first.\nPile at SQQQ: at the switch to SQQQ, the pile is sold once SQQQ is bought. Its money joins the strategy the close after.\nPile at cash: when the rules sell TQQQ to cash, the pile’s money becomes the strategy’s cash.' : '');
// The round fit of 21 November 2026 with Steady fit's ceiling and SOXL level, and the late-week rules of 24 November.
const STEADY_CARD = { lookback: 540, window: 60, ceiling: 100, back: 35, bearUnder: 30, bearSlope: 20, bearCloses: 15, over: 55, medianDays: 255, nfci: 0.5, bigRise: 10, bigFall: 25,
  dip: { under: 35, underMax: 85, day: '4th to last', sellDay: 'first' }, late: { rsiSkip: true, trendDays: 0 }, soxlDays: 420, soxlEnter: -20, soxlExit: 10, pile: false, twoDays: true };
// The defaults of 24 November 2026, the second fit of that day (FIT_DEFAULTS_2026_11_24 and the late-week spec in js/strategy-library-code.js).
const FIT_CARD = { lookback: 585, window: 55, ceiling: 110, back: 30, bearUnder: 30, bearSlope: null, bearCloses: 35, over: 55, medianDays: 245, nfci: 0.5, bigRise: 10, bigFall: 20,
  dip: { under: 60, underMax: 85, day: '3rd to last', sellDay: '4th' }, late: { rsiSkip: false, trendDays: 40 }, soxlDays: 330, soxlEnter: -75, soxlExit: 325, pile: false, twoDays: false };
STRATEGY_LIBRARY.push({
  n: 53, name: 'SOXL, TQQQ, QQQ - 1983 fit', tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-11-26, on adding #76: "remove all others soxl tqqq qqq strategies that were fit on 1983 today"; kept in the list: #71, #74 and #76 are built from this code, saved copies and share links use the number
  rules: fitRules(FIT_CARD),
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'Your Fit (Best CAGR) on the chart from its first quarter, Q1 1953, to 6 November 2026 with a $100K lump sum, run on SOXL, TQQQ VS QQQ, Mon Turns on 8 November 2026: sixteen settings moved, three of them to values between the dropdown’s options (58.2%, −33%, 101%, the Fit’s second pass). The name says 1983; the fit’s period starts in 1953, the chart’s first quarter. On 10 November 2026, after a recheck, six of the fitted values were moved for steadiness: re-entry 35% for 10 closes (65% for 44 was fitted), deep buy −30.5% (−32.5%), lookback 546 days with the start averaged over ±60 (543, ±65), back at 28% (34%). Why: the re-entry had never fired since 2010 and decides only what happens when a deep buy is missed, where the fitted pair waited out most of the recovery (128% a year instead of 149% with the deep buy at −34%); both deep buys since 2010 fired within a point of their level (20 March 2020 at −33.4%, the low of that crash, and 30 September 2022), and at −33.5% the 2020 one never happens; the other three lift the worst result one small step away from 143% to 149% and cut the drawdown. Q1 2010 to Q4 2025, where strategies are judged here: 176.0% a year (max drawdown 45.7%, April to July 2012) against 177.5% (48.3%) for the fitted values and 176.8% (47.2%) for the parent; 2010–17 104%, 2018–25 274%; January to 6 November 2026 up 347%, the same as the fitted values. Fitted on one half of 2010–2025 and tested on the other, this kind of strategy made 28% to 129% a year (eight tests, mean 64%), so expect far less than the fit shows. From Q1 1953: 46.9% a year with a 98.8% drawdown (August 1959 to October 1985) against 28.2% for the parent; from Q1 1983, 89.1% against 59.5%, drawdowns 85% and 95%. Prices before 2010 are reconstructed; SOXL and SOXX before May 1994 are a stand-in (US electronic-equipment stocks at 1.15 times their daily move, added 10 November 2026), which took 4 points a year off the 1953 figure and 8 off the 1983 one. The ceiling’s SQQQ limit came out at 61 days; the defence’s 18-day cap cuts nearly every SQQQ hold first, and the 61 acted once, in November 2021. What differs from the parent: the floor holds SQQQ instead of cash and buys back after 10 closes at a 35% lead, with the deep buy at −30.5%; the ceiling steps back in at 28%; the overextended line is 58.2% over a 236-day median; SQQQ is held 18 days at most; the deep buy guard sits at 52% and the credit veto at 0.75; SOXL is held from a lead under −33% until one over 101%. Since 11 November 2026 the Big days rule is in, at your 15%: after TQQQ rises that much in a day the fund held, SOXL included, is sold and bought back at the next close. With it 182.9% a year on Q1 2010 to Q4 2025 with the same drawdown, 2010–17 104%, 2018–25 293%, and 384% in 2026 to 10 November either way; the figures above are without it. Three of its six sales since 2010 were in March and April 2020; from 1953 to 2025 it makes 45.5% a year against 44.6%. The rule’s other half, buying for a day after a 15% fall while the rules want cash, is Off here: it cost three points a year (179.8%). Since 11 November 2026 the Month-end dip rule is in, at your call after that day’s search for calendar rules: 192.9% a year on Q1 2010 to Q4 2025 with the same drawdown, 2010–17 108%, 2018–25 311%, and 384% in 2026 to 10 November either way, with no trade yet that year. Six trades since 2010, all up, 10.0% on average: August 2011, August 2015, November 2018, January, February and March 2022. From 1953 to 2025 it makes 48.0% a year against 45.5%. On TQQQ alone the same trade made 6.1% on 64 trades since 1985 and nothing with the month end moved a week either way, but 0.7% on 67 trades before 1985, when the bounce came about three days later, so the timing may move again. Without the 50% limit it makes 188.0% with a 54.1% drawdown. Since 17 November 2026, at your call, the floor sells to cash, and a break that reverses is undone: within 20 days of it, three closes in a row at 2 points over the floor buy TQQQ back. Why: the fitted 6% sat beside a cliff. With SQQQ after the break and no way back, floors from 0% to 20% made 130% to 196% a year on Q1 2010 to Q4 2025 with drawdowns up to 57%; 7% would have sold on 5 November 2026, and at 11% the year 2026 stood 11% down on 16 November. Now they make 173% to 188% with drawdowns up to 49%, and 2026 is up at least 192% at every one of them. At 6% it costs: 187.7% a year against 192.9% with the same drawdown, 2010–17 108%, 2018–25 297%, from SQQQ’s gain after the March 2020 break and an early return in May 2022; from 1953 to 2025 it makes 45.9% against 48.0%. The figures above are with SQQQ after the break. The Fit button leaves the three way-back settings alone. Since 20 November 2026, at your call, the floor is 0%. At 6% it sold TQQQ at the 19 November 2026 close with the lead at 3%; at 0% that close keeps TQQQ. On Q1 2010 to Q4 2025 it makes 184.4% a year (max drawdown 49.0%) against 187.7% (45.7%) at 6%: 2010–17 108% either way, 2018–25 288% against 297%. The difference is March 2020, where the break comes on the 12th, three days later (2020 up 938% against 1,153%). Floors of 2% to 5% make 186.8%. From 1953 to 2025 it makes 45.8% against 45.9%; January to 19 November 2026 up 319% either way. The figures above are at 6%. Since 20 November 2026, at your call (“can’t we use nfci strategy rule, where we only sell in prolonged bear markets”), the floor, its way back, the re-entry and the deep buy with its guard are out, and a bear exit sells in their place: the NFCI veto strategy’s price exit on this strategy’s own median. Why: with the lead at the floor that day, nothing tested could tell a break that goes on from one that reverses (about 900 variants), and a floor of 11% had sold on 30 March 2026 and missed a 41% rise in two weeks. It runs at your settings of 21 November: 26% under the median, the median lower than three months before, 10 closes under it. On Q1 2010 to Q4 2025 it makes 196.9% a year (max drawdown 47.1%, 4 to 12 March 2020) against 187.7% (45.7%) with the floor at 6% and 184.4% (49.0%) at 0%; with no floor at all 180.3% (69.0%). 2010–17 108%, 2018–25 323%; 2020 up 1,387%, 2022 up 110%; January to 19 November 2026 up 319%, in TQQQ at that close. Since 2010 the exit has been out once, 27 April 2022 to 19 January 2023. These values are the top of their neighbourhood: the 90 settings around them (level 22% to 30%, rate −10% to 20%, 5 to 15 closes) make 178% to 197%, median 187%, with drawdowns of 47% to 54%, so expect the middle. The rate sits on an edge: at 0% to 5% the sale of 2022 comes on 27 April and the result is 195% to 197%, just under 0% it comes on 16 June and the result is 186%; over 200 wider settings the result runs from 157% to 197%, and the rate has to stay at 20% or under. What it gives up: a fast crash is held through (March 2020 fell 47% in eight days), one bear market carries its evidence, and before 2010 the floor and the deep buy did more: from 1953 to 2025 40.9% a year against 45.8%, from 1983 76.9% against 87.8%. Seven settings fewer. The figures above are with the floor. Since 21 November 2026 the defaults are your round fit: the Fit button’s “Best CAGR, round numbers”, run twice on your copy, the second time on a history that starts in the 1980s, so every fitted number is a round one. Twenty settings moved: lookback 540 days (546); ceiling at 125%, SQQQ for 20 days, back at 35% (123%, 61, 28%); bear exit 30% under the median, with its rise under 20% a year and 15 closes under it (26%, 0%, 10); overextended 55% over a 255-day median (58.2%, 236); SQQQ 15 days at most (18); credit veto 0.5 (0.75); SOXL’s lead over 420 days, held from under −20% until over 195% (380, −33%, 101%); the pile joins the strategy when the rules sell to cash (it waited in cash); Big days out after a 10% rise and in for a day after a 25% fall in cash (15%, Off); Month-end dip on the 4th to last day at 35% to 85% under the high (5th, 30% to 50%). On Q1 2010 to Q4 2025 it makes 196.8% a year (max drawdown 51.9%, May to August 2010; worst 12 months −22%) against 196.9% (47.1%, −15%) at the settings before: the same return with a deeper fall. 2010–17 107%, 2018–25 325%; 2020 up 1,533%, 2022 up 175%. January to 19 November 2026 up 586% against 319%, in TQQQ at that close; 2026 was inside the fitted period, so it is no test. From 1983 to 2025 82.0% a year (max drawdown 91.2%) against 76.9% (94.5%); from 1953, 40.9% either way (99.2% against 98.6%). The bear exit has been out in February 2016, December 2018 to January 2019 and April 2022 to January 2023; through that last decline the Month-end dip now buys TQQQ over each month end. SOXL is held on 2,178 of 4,025 closes against 1,635, and the trades go from 290 to 399. The figures above are at the settings before. Since 22 November 2026 there is a second way to sell SOXL, built after you pointed at the cycle in its lead (“let’s integrate it in both”): “Sell SOXL back to TQQQ once its lead turns down”, at the first close with the lead 30 points under its highest close since SOXL was bought, counted once that high is over 50%. The 195% level stays the default. Why it was built: the lead swings from a trough under −20% to a high of 150% to 400% and back, six times since 2010, and a fixed level has to guess the high. The 195% caught the 2026 top by 8 points; at 205% that year is up 64% in place of 477%. On Q1 2010 to Q4 2025 the turn sale makes 198.0% a year (max drawdown 45.7%, April to July 2012) against 196.8% (51.9%), with six falls of 30% or more against ten; January to 20 November 2026 up 314% against 477%. Why it is not the default: on years the settings had not seen it did not hold up. One fitted copy with the turn sale against one with a fitted level, return a year and deepest fall: fitted on earlier years and run on each next year of 2016–2025, 121% and 77% against 139% and 80%; fitted on 2018–2026 and run on 2010–2017, 54% and 52% against 59% and 63%; fitted on both ends and run on 2014–2021, 56% and 55% against 97% and 47%. On the fitted years about 750 settings of rules that follow the lead’s turn only tie the fixed levels (a plain “over 40%” makes 198.3% with a 45.7% drawdown). Holding SOXL only while the lead rises, without the buy in the trough, lost in every form tried. Since 23 November 2026 the Late-week SQQQ rule is in, at your call after that day’s study: while the rules sit in cash, SQQQ is bought at Wednesday’s close and sold at Friday’s. With it 229.9% a year on Q1 2010 to Q4 2025 with the same 51.9% drawdown, against 196.8% without; 2010–17 114.6% against 107.4%, 2018–25 406.8% against 324.5%; January to 20 November 2026 up 477% either way, the rules having sat in cash on 12 days. 161 trades since 2010, 56% of them up, 1.5% on average: the 36 of 2022 made 162% together, the 25 of 2011 43%, the 18 of 2018 44%; the 46 of 2015 lost 17% together and the 7 of 2023 15%. The worst single trade lost 27% (9 November 2022), with the whole account in SQQQ. Thursday alone makes 211.6%, Friday alone 213.3%; Monday to Wednesday loses (192.3%). A down-trend rule on top added nothing: read 72 ways, every one was ahead of Fit in both halves and none ahead of taking every week, because the weeks these rules sit in cash are already the falling market. In cash that is cash in any market (Bare Turnaround Monday) the same trade loses. When a trade is open and the rules want a fund, the fund is bought a close later, as on any switch: 11 such days since 2010. Since the same day Steady fit has the rule too. Since 24 November 2026, at your call after that day’s study of what carries over from 10-25 - Min - late-week SQQQ, the trade has three of its rules: it runs to Monday’s close, over the weekend only if TQQQ ends Friday under Wednesday’s close; a week that starts with TQQQ’s RSI over 10 days at 40 or under is skipped; and such a week is taken for one day when SOXX’s return over 20 days is under QQQ’s by more than 2%. With them 253.9% a year on Q1 2010 to Q4 2025 with the same 51.9% drawdown and worst 12 months (−22%), against 229.9%; 2010–17 118.0% against 114.6%, 2018–25 474.3% against 406.8%; 2026 the same, with no late-week trade that year. 151 trades, 54% of them up, 2.9% on average, the worst −14% (21 October 2015) where it was −27%; the 33 of 2022 make more than half of the gain. One rule at a time: the Monday alone 230.5% (2010–17 down to 104.9%), the RSI skip alone 236.6%, with the lagging week 239.1%. Ahead of the trade as it was in 2015, 2016, 2018, 2021, 2022 and 2025; behind in 2010, 2011, 2014 and 2023. Of 17 settings one step away, 10 were ahead in both halves and all made 235% to 259%. The fourth rule, only in weeks with TQQQ under its 30-day median, is a setting and off: 240.9%. The study’s own figure was 254.9%: its weeks began at the first Wednesday of 2010 and left out Monday 4 January 2010, which the rule takes. Before 2010, on reconstructed prices, the three rules cost: 28.0% a year on 1986–2009 against 40.1% with the trade as it was and 45.4% without it; with the down trend on, 46.8%. Since 24 November 2026 the defaults are your fit of that day, the settings of your copy pasted as they stood. Twenty-one moved: lookback 555 days with the start averaged over ±65 (540, ±60); ceiling at 105% into cash, back at 30% (125% into SQQQ for 20 days, 35%); the bear exit after 35 closes under the median whatever the median’s rise (15 closes, only with a rise under 20% a year); the median over 245 days (255); SQQQ 3 days at most (15); SOXL’s lead over 330 days, held from under −75% until over 325% (420, −20%, 195%); contributions go into the strategy at once, the SOXL pile off; Big days in for a day after a 20% fall in cash (25%); Month-end dip on the 5th to last day at 55% to 85% under the high, sold on the 4th trading day (4th, 35%, the first); the late-week trade only in weeks that start with TQQQ under its 40-day median, with no RSI skip. On Q1 2010 to Q4 2025, where strategies are judged here, it makes 170.1% a year (max drawdown 60.7%, August 2022 to January 2023; worst 12 months −33.7%) against 253.9% (51.9%, −21.9%) at the settings before: 2010–17 102.7% against 118.0%, 2018–25 259.7% against 474.3%; behind in 11 of the 16 years, most in 2022 (up 120% against 1,263%), 2025 (679% against 1,182%) and 2018 (268% against 470%), and ahead in 2012, 2015, 2016, 2017 and 2019. January to 23 November 2026 up 771% against 587%; 2026 was inside the fitted period, so it is no test. Over the long history it is ahead: from 1953 to 2025 56.8% a year (max drawdown 91.2%) against 38.1% (99.9%), from 1983 104.7% against 78.9%, and on 1986–2009 78.9% against 28.0%. Prices before 2010 are reconstructed. So this fit gives up the years since 2010 for the ones before. One group of settings put back at a time, on 2010–2025: the late-week trade as it was (RSI skip, no down trend) 194.1% with a 51.9% drawdown; the Month-end dip 181.9% (53.7%); SOXL 179.4%; the ceiling 154.9% with an 84.3% drawdown; the lookback 158.5%. One step away it is flat on most settings (lookback 550 or 560: 167.6% and 169.6%; ceiling 100 or 110: 167.2% and 172.7%) and steep on one: back at 25% in place of 30% makes 136.5%. SOXL’s two levels do nothing one step away on 2010–2025 and decide 2026: sold at 330% in place of 325% the year is up 384%. The figures above are at the settings before. Later on 24 November 2026 the defaults are your second fit of that day, “Best CAGR, round numbers” run on the first. Nine settings moved: lookback 585 days with the start averaged over ±55 (555, ±65); ceiling at 110% into SQQQ for at most 65 days (105% into cash); SQQQ 9 days at most (3); Month-end dip on the 3rd to last day at 60% under the high (5th, 55%); and a switch between two funds at one close, where every default before spread it over two days. On Q1 2010 to Q4 2025 it makes 202.0% a year (max drawdown 52.4%, July 2024 to January 2025; worst 12 months −7.5%) against 170.1% (60.7%, −33.7%) for the first fit and 253.9% (51.9%, −21.9%) for the settings before both: 2010–17 108.8% against 102.7%, 2018–25 336.7% against 259.7%. January to 23 November 2026 up 1,097% against 771%; 2026 was inside the fitted period, so it is no test. From 1953 to 2025 58.3% a year against 56.8%, from 1983 108.6% against 104.7%; on 1986–2009 72.9% against 78.9%. The switch at one close is 11 of the 32 points: with the two-day switch kept, 190.8% a year (52.4%, worst 12 months −21.2%) and 2026 up 753%. The figures above are at the settings before.',
});

// #76: #53 at the settings of the user's copy after a pick on the map of 1984 to 2025 (the user, 2026-11-26, pasting the
// Fit note and the panel: "Set a new 1984-2025 strategy and remove all others soxl tqqq qqq strategies that were fit on
// 1983 today"; FIT_1984_2025_DEFAULTS in js/strategy-library-code.js). It takes #53's place in the catalog; #53 is
// hidden. Numbers: this app's backtest, $100K lump sum; 1984 to 2025 from the close of 30 December 1983.
const FIT_1984_2025_CARD = { lookback: 564, window: 52, ceiling: 126, back: 28, bearUnder: 29.5, bearSlope: 10, bearCloses: 7, over: 67.5, medianDays: 249, nfci: 0.276, bigRise: 10, bigFall: 21.5,
  dip: { under: 33, underMax: 88.5, day: '3rd to last', sellDay: 'first' }, late: { rsiSkip: true, rsiLevel: 29.7, lagDays: 11, lagBy: 5, trendDays: 38 }, soxlDays: 330, soxlEnter: 22, soxlTrail: 55, soxlTrailFrom: 20, soxlConfirm: 200, pile: false, twoDays: false };
STRATEGY_LIBRARY.push({
  n: 76, name: '84-25 - SOXL, TQQQ, QQQ', formerNames: ['SOXL, TQQQ, QQQ - 1984-2025 fit', '1984 - SOXL, TQQQ, QQQ'], tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-12-18: "Remove these from strategy libraries"; off the catalog, its code stays: other entries are built on it, and saved copies and share links still resolve
  rules:  fitRules(FIT_1984_2025_CARD),
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'The defaults are your fourth pick on the map of 1984–2025, on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Five settings moved (the ones before in brackets): the lookback 564 days (563) with the start averaged over ±52 (55); SQQQ 16 days at most (14); SOXL from a lead under 22% (20%); SOXL after no run-up against SSO’s close 119 trading days back (126). Your map, $100K once at 0.1% a trade: 177.6% a year (174.7%), max drawdown 53.4% (53.4%). These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 187.4% a year (184.6%), max drawdown 52.2%, 16 July 1999 to 14 April 2000 (51.9%). Q1 2010 to Q4 2025: 233.7% a year (230.3%), max drawdown 42.6% (the same); 2010–17 139.2% (140.3%), 2018–25 365.4% (353.8%). January to 2 December 2026: up 137.1% (the same) against −0.3% for TQQQ. Before that, the defaults were your third pick on the map of 1984–2025, on 29 November 2026, 20 settings moved (the ones before in brackets): the lookback 563 days (555) with the start averaged over ±55 (49); the ceiling at 126% (132%), SQQQ there with no limit of its own (63 days), back at 28% (27%); SQQQ 14 days at most (3); the credit veto over 0.276 (0.27); SOXL’s lead over 330 days (220), held from under 20% (10%) until it turns down 55 points (65) once its high is over 20% (−15%), and only at closes with SOXL over its 200-day average (100-day); Big days 10% up (14.5%); the Month-end dip not at 88.5% or more under the high (68%); the late-week RSI skip at 29.7 (29.5), the lagging week by more than 5% (4.5%); SOXL after no run-up read on SSO (SOXX) at 1% (21.5%) over its closes 126 and 175 trading days back (294 and 440): SOXL in place of TQQQ only after the S&P 500 has gone nowhere for six to eight months. The screenshot did not show the map’s own numbers. Here, $80K and $3K a month on 1984 to 2025: 188.3% a year, max drawdown 51.9% (154.1%, 61.7%). These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 184.6% a year (148.9%), max drawdown 51.9%, 16 July 1999 to 14 April 2000 (63.3%), worst 12 months −39% (−49%); 1984–99 136.3% (121.6%), 2000–09 201.7% (124.1%), 2010–17 140.3% (120.7%), 2018–25 353.8% (303.9%). Q1 2010 to Q4 2025: 230.3% a year (198.6%), max drawdown 42.6%, 23 April to 6 July 2010 (51.2%). With SOXL after no run-up off: 154.6% on 1984–2025 (max drawdown 60.2%), 196.3% on 2010–2025. 1,513 trades since 1984 (1,489); TQQQ on 4,502 of 10,584 closes, SOXL 2,490, cash 2,478, SQQQ 1,114. January to 27 November 2026: up 121.6% against 94.4% before and −6.8% for TQQQ. Before that: your request (26 November 2026): your copy of SOXL, TQQQ, QQQ - 1983 fit after a pick on the map of 1984 to 2025, as a strategy of its own; the 1983 fit is off the catalog since. Later that day you set its defaults to a second pick on the same map, 20 settings moved (the first pick’s in brackets): the lookback 555 days (554) with the start averaged over ±49 (57); the ceiling at 132% (127%), SQQQ there for at most 63 days (no limit of its own), back at 27% (29%); the bear exit 29.5% under the median (28.5%), only while the median rises less than 10% a year (8%), after 7 closes under it (3); overextended at 67.5% (68%) over a 249-day median (256); SQQQ 3 days at most (17); the credit veto over 0.27 (0.36); SOXL’s lead over 220 days (240), held from under 10% (−70%) until it turns down 65 points (80) once its high is over −15% (50%), and only at closes with SOXL over its 100-day average (10-day); the late-week lagging week over 11 days (18) by more than 4.5% (2%), the down trend on a 38-day median (44). Against the 1983 fit 28 settings differ. Your note’s max drawdown on 1984 to 2025, 54.5% before and 54.7% after, is these settings’ to the decimal. It is fitted on 1984 to 2025, so those years are no test of it. 1984 to 2025 (prices before 2010 reconstructed): 150.3% a year (max drawdown 54.7%, March to October 1994; worst 12 months −49%) against 140.9% (54.5%, −53%) for the first pick, 112.8% (87.1%) for the 1983 fit and 11.5% for buy & hold TQQQ; 1986–2009 155.2% against 140.3%; 1953 to 2025 74.1% (max drawdown 98.5%) against 68.8% (96.2%). Q1 2010 to Q4 2025: 170.7% a year (max drawdown 51.2%, 23 January to 12 March 2020; worst 12 months −20%) against 166.7% (46.3%, −16%) for the first pick, 202.0% for the 1983 fit, 202.4% for the steady fit, 287.4% for the 2010-2025 fit and 40.0% for buy & hold TQQQ; 2010–17 105.1% (93.8%), 2018–25 257.1% (266.9%). Since 2010 it was ahead of the first pick in 10 of the 16 years and behind in 6 (2011 to 2013, 2017, 2024 and 2025, which made 499% against 1,045%), with no year down. January to 25 November 2026: up 80.2% against 56.1% for the first pick, 1,073.8% for the 1983 fit and −13.6% for TQQQ. It sits on an edge: one step either way on any of its number settings makes 137.3% to 150.3% a year on 1984 to 2025 and 145.4% to 175.3% on 2010 to 2025, and three single steps take the max drawdown on 1984 to 2025 from 54.7% to 70.8%: the lookback at 556 days (138.9%), the start averaged over ±50 (141.7%) and the ceiling at 133% (141.9%). SOXL sold at a lead level in place of the turn: 133.0% and 150.1%. Since 2010 it held TQQQ on 1,842 of 4,024 closes, SOXL on 1,258, SQQQ on 241 and cash on 683. Since 29 November 2026 SOXL after no run-up is on: SOXL in place of TQQQ while SOXX is no more than 21.5% above both its closes 294 and 440 trading days back. Q1 2010 to Q4 2025, $100K once: 198.6% a year against 170.7% without it, max drawdown 51.2% either way. On 1984–2025 it costs: 148.9% a year against 150.3%, max drawdown 63.3% against 54.7%. The figures after “Before that” are without it.' });

// #71: #53 with what the study of 21-22 November 2026 found about it (the
// user, 2026-11-22: "add a paralel strategy with these findings"): a ceiling
// of 100%, SOXL sold at a lead over 10%, no SOXL pile, and eleven settings
// the Fit button leaves alone (js/strategy-library-code.js, the #71 section).
// It sits right after #53 in the catalog. The rules text is #53's with these
// numbers and without the contributions paragraph. Like #53 it offers the
// turn sell as the other way to sell SOXL.
STRATEGY_LIBRARY.push({
  n: 71, name: 'SOXL, TQQQ, QQQ - steady fit', tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-11-27: "remove this from strategy library"; off the catalog, kept in the list so saved copies and share links still resolve
  rules: fitRules(STEADY_CARD),
  here: '—',
  reported: SQQQ_LIMITS_GONE + 'Your request (22 November 2026): a strategy beside SOXL, TQQQ, QQQ - 1983 fit with what the study of 21–22 November found about it. Three things differ. The ceiling is 100% (125%). SOXL goes back to TQQQ at a lead over 10% (195%). Every contribution goes into the strategy at once: the SOXL pile is out, its three settings moved the end value by under 1%. The Fit button leaves eleven settings alone: the ceiling and its way back, how SOXL is sold, the bear exit, the SQQQ limit and the credit veto. Q1 2010 to Q4 2025 with a $100K lump sum: 155.6% a year (max drawdown 39.3%, 4 to 12 March 2020; worst 12 months −4%) against 196.8% (51.9%, −22%) for the 1983 fit and 40.0% for buy & hold TQQQ; 2010–17 91%, 2018–25 242%. Six falls of 30% or more against ten, none of 40% against four; worst month −24% against −44%. SOXL is held on 1,052 of 4,025 closes against 2,178, with 421 trades against 395. It was behind the 1983 fit in 11 of the 17 years 2010–2026: January to 20 November 2026 is up 123% against 477%, with the same 50% fall since 6 October, in TQQQ at that close. Why it takes less: the 1983 fit’s settings are the peak of this history, and these two are where the peak is narrowest. 125% is the highest ceiling that still caught the 2025 fall; at 130% that fall is 72%. The 195% sold SOXL on 22 June 2026 with the lead at 203%; from 205% up it never sells, and 2026 is up 64% with an 85% fall. Across the SOXL level the return is flat on 2010–2025 and on 1986–2009, and the falls grow with it. On years the settings had not seen, one fitted copy of this shape against a plain fit, return a year and deepest fall: fitted on earlier years and run on each next year of 2016–2025, 123% and 65% against 108% and 80%; fitted on 2018–2026 and run on 2010–2017, 89% and 45% against 59% and 63%; fitted on both ends and run on 2014–2021, 165% and 42% against 97% and 47%. On SPXL, SSO and QLD, which the fit never saw, the lower ceiling made more with a smaller fall (SPXL 59% a year and 42% against 49% and 59%). So expect a fall of 45% to 65% in years to come; the 39% belongs to the fitted years. The values 100 and 10 were picked with the whole record in sight, and about 39 versions were compared on the same years, so treat the sizes as rough. The SQQQ limit and the credit veto do nothing since 2010 and stay for what came before: 1995–1999 made 132% a year against 41% without the limit, and 1987 was up 51% against down 7% without the veto. From 1986 to 2009, on reconstructed prices: 41.5% a year (max drawdown 86.2%) against 45.4% (91.2%); from 1983 to 2025, 69.6% against 82.0%. Since the same day “Sell SOXL back to TQQQ once its lead turns down” is the other choice of how SOXL is sold, as in the 1983 fit: 30 points under the lead’s highest close since SOXL was bought, counted once that high is over 50%. The 10% level stays the default. With the turn sale it makes 165.3% a year on Q1 2010 to Q4 2025 with a 45.7% drawdown (April to July 2012), holds SOXL on 1,502 closes against 1,052, and is up 314% in 2026. On years the settings had not seen, one fitted copy with the turn sale against one with the 10% level: 123% a year and a 63% fall against 114% and 65% on 2016–2025, 94% and 52% against 89% and 45% on 2010–2017, 130% and 37% against 165% and 42% on 2014–2021. Since 23 November 2026 the Late-week SQQQ rule of SOXL, TQQQ, QQQ - 1983 fit is in here too, at your word: while the rules sit in cash, SQQQ is bought at Wednesday’s close and sold at Friday’s. With it 175.5% a year on Q1 2010 to Q4 2025 with the same 39.3% drawdown, against 155.6% without; 2010–17 94.7% against 91.1%, 2018–25 289.7% against 241.6%; January to 20 November 2026 up 122% either way. It makes the strategy less steady: the worst 12 months go from −4.0% to −35.1% (May 2014 to May 2015), 2015 makes 8% where it made 34% and 2021 8% where it made 73%; 2011, 2018, 2022 and 2025 gain the most (171% against 97%, 170% against 81%, 636% against 175%, 684% against 413%). Better in 8 of 17 years, worse in 5, no year down either way. 254 trades since 2010, 48% of them up, 0.8% on average, the worst −27% (9 November 2022). Picking nothing for the fund turns it off. Since 24 November 2026, at your call after that day’s study of what carries over from 10-25 - Min - late-week SQQQ, the trade has three of its rules, as in the 1983 fit: it runs to Monday’s close, over the weekend only if TQQQ ends Friday under Wednesday’s close; a week that starts with TQQQ’s RSI over 10 days at 40 or under is skipped; and such a week is taken for one day when SOXX’s return over 20 days is under QQQ’s by more than 2%. With them 202.4% a year on Q1 2010 to Q4 2025 against 175.5%; max drawdown 40.8% (October 2014 to May 2015) against 39.3%; worst 12 months −38.6% against −35.1%; 2010–17 99.4% against 94.7%, 2018–25 358.4% against 289.7%; 2026 the same, with no late-week trade that year. 247 trades, 47% of them up, 1.8% on average, the worst −14% (21 October 2015). Ahead of the trade as it was in 2015, 2016, 2018, 2021, 2022, 2024 and 2025; behind in 2010, 2011, 2014 and 2023. The fourth rule, only in weeks with TQQQ under its 30-day median, is a setting and off. With it on: 194.6% a year, max drawdown 39.3% and worst 12 months −4.0%, as without the late-week trade; 2010–17 116.7%, 2018–25 300.4%; of 21 settings one step away from it, 16 were ahead in both halves and every one had a worst 12 months between −4% and −10%. Before 2010, on reconstructed prices, the three rules cost: 28.1% a year on 1986–2009 against 35.8% with the trade as it was and 41.5% without it; with the down trend on, 42.3%.',
});

// #74: #53 at the settings of the user's copy after a fit on Q1 2010 to Q4 2025 (the user, 2026-11-24: "create new
// strategy, call it 2010-2025 fit", then the copy's panel: "here , call it soxl,tqqq - 2010-2025 fit";
// FIT_2010_2025_DEFAULTS in js/strategy-library-code.js), with "back at" 40% where the panel had 30% (the user, the same
// day: "ok do 40%"). Numbers: this app's backtest, $100K lump sum. Since 28 November 2026 the user's next pick on the
// map of 2010-2025 ("found even better"); the late-week down trend is off there (trendDays 0: no sentence) and the
// late-week fund is sold at Tuesday's close.
const FIT_2010_2025_CARD = { lookback: 500, window: 67, ceiling: 133, back: 18, bearUnder: 28, bearSlope: 0, bearCloses: 40, over: 55.2, medianDays: 253, nfci: 0.98, bigRise: 8.6, bigFall: 16.5,
  dip: { under: 51.5, underMax: 81.5, day: '3rd to last', sellDay: '4th' }, late: { rsiSkip: true, rsiDays: 43, rsiLevel: 42.5, lagDays: 14, lagBy: 1, trendDays: 0, fund: 'SOXS', backDay: 'Monday' }, soxlDays: 420, soxlEnter: -56, soxlTrail: 45, soxlTrailFrom: 100, soxlExit: 150, pile: false, twoDays: false };
STRATEGY_LIBRARY.push({
  n: 74, name: '10-25 - SOXL, TQQQ, QQQ', formerNames: ['SOXL, TQQQ - 2010-2025 fit', '10-25 - SOXL, TQQQ'], tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-12-18: "Remove these from strategy libraries"; off the catalog, its code stays: other entries are built on it, and saved copies and share links still resolve
  rules:  fitRules(FIT_2010_2025_CARD),
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'The defaults are your fourth pick on the map of 2010–2025, on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Seven settings moved (the ones before in brackets): back from the ceiling at 18% (13%); overextended at 55.2% (55.5%); SOXL from under −56% (−55%), back to TQQQ when the lead turns down 45 points (70); the late-week lagging week over 14 days (7); SOXL after no run-up at 28.5% (29.5%) over GLD’s closes 325 and 528 trading days back (550). Your map, $100K once at 0.1% a trade: 433.5% a year (418.4%), max drawdown 47.2% (47.2%); with one setting 10% off, at worst 198.3% and 79.9%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 454.4% a year (438.6%), max drawdown 47.2%, 24 April to 31 May 2019 (the same); 2010–17 181.9% (166.7%), 2018–25 988.9% (986.4%). January to 2 December 2026: up 420.8% against 551.6% before and −0.3% for TQQQ. 599 trades (606). Before that, the defaults were your third pick on the map of 2010–2025, on 29 November 2026, 22 settings moved (the ones before in brackets): SQQQ at the ceiling for 18 days (20), back at 13% (21%); overextended at 55.5% (56%); SQQQ 30 days at most (85); the credit veto at an NFCI of 0.98 (1.22); SOXL’s lead over 420 days (340), SOXL from under −55% (−35%), back to TQQQ when the lead turns down 70 points (50) once its high is over 100% (0%); no SOXL pile (on); Big days out after a rise of 8.6% (8.5%); the Month-end dip on the 3rd to last trading day (4th), and not at 81.5% or more under the high (73.5%); the late-week SOXS sold at Monday’s close (Tuesday’s), the RSI over 43 days (18) at 42.5 (42), the lagging week over 7 days (15); SOXL after no run-up on (off), read on GLD at 29.5% over its closes 325 and 550 trading days back. With $80K and $3K a month 443.5% a year, max drawdown 47.2% (before: 387.8%, 37.9%). The screenshot did not show the map’s numbers to check these against. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 438.6% a year (383.3%), max drawdown 47.2%, 24 April to 31 May 2019 (39.9%); 2010–17 166.7% (156.7%), 2018–25 986.4% (809.2%); with SOXL after no run-up off 354.6%, max drawdown 39.0%. 608 trades (538); in SOXL on 2,144 of 4,025 closes (1,492), TQQQ 569 (1,264), cash 483, SQQQ 467, SOXS 362. January to 27 November 2026: up 509.0% against 419.6% before and −6.8% for TQQQ. Before that: your second pick on the map of 2010\u20132025 on 28 November 2026 (the first that day made 371.2% a year as a lump sum), 24 settings moved from the ones before that day (in brackets): the lookback 500 days (579) with the start averaged over \u00b167 (96); the ceiling at 133% (109%), SQQQ there for 20 days (9), back at 21% (29%); the bear exit 28% under the median (25.5%), only while the median rises less than 0% a year (21%); overextended at 56% (53.5%) over a 253-day median (234); SQQQ 85 days at most (42); the credit veto at an NFCI of 1.22 (0.5); SOXL\u2019s lead turned down 50 points (40) once its high is over 0% (40%); Big days out after a rise of 8.5% (10%), in after a fall of 16.5% (20%); the Month-end dip from 51.5% to 73.5% under the high (34% to 69%), sold on the next month\u2019s 4th trading day (1st); the late-week SOXS sold at Tuesday\u2019s close (Monday\u2019s), the RSI over 18 days (6) at 42 (41.5), the lagging week over 15 days (17) by more than 1% (0.5%), the down trend off (on, 37 days). Against the 1983 fit 33 settings differ. Your map\u2019s numbers, $100K lump sum, Q1 2010 to Q4 2025: 383.3% a year, max drawdown 39.9%, 3 May to 2 July 2010 (before: 347.7%, 41.2%); with one setting 10% off, at worst 196.5% and 68.2%. With $80K and $3K a month 387.8% a year, max drawdown 37.9% (353.9%, 37.6%). These are the years it was fitted on, so they are no test of it. 2010\u201317 156.7% (158.6%), 2018\u201325 809.2% (674.6%); no year down. January to 27 November 2026: up 419.6% against 491.5% before and \u22126.8% for TQQQ. The late-week trade: 138 trades in SOXS since 2010 (101), 59% of them up (65%), 5.1% each on average (5.8%); 2022 made 45% of its gain. It holds SOXL on 1,492 of 4,025 closes, TQQQ on 1,264, cash on 424, SQQQ on 472 and SOXS on 373, in 538 trades (537). Before that: your request (24 November 2026): your copy of SOXL, TQQQ, QQQ - 1983 fit after the Fit button’s “Best CAGR, round numbers” on Q1 2010 to Q4 2025, as a strategy of its own. On 27 November 2026 you set its defaults to your pick on the map of the same years, 26 settings moved (the ones before in brackets): the lookback 579 days (585) with the start averaged over ±96 (60); the ceiling at 109% (110%), SQQQ there for 9 days (10), back at 29% (40%); the bear exit 25.5% under the median (25%), only while the median rises less than 21% a year (only while it falls), after 40 closes under it (35); overextended at 53.5% (55%) over a 234-day median (245); SQQQ 42 days at most (no limit); SOXL’s lead over 340 days (360), held from under −35% (−20%) until it turns down 40 points once its high is over 40% (at a lead over 150%); contributions into SOXL while the rules hold TQQQ (none); Big days out after a rise of 10% (8.5%); the Month-end dip on the 4th to last day (10th) from 34% to 69% under the high (60% to 85%); the late-week RSI over 6 days (7) at 41.5 (40), the lagging week over 17 days (20) by more than 0.5% (2%), the down trend on a 37-day median (45). Against the 1983 fit 29 settings differ. Your map’s numbers, 353.9% a year and a 37.6% max drawdown with $80K and $3K a month, are these settings’: 353.2% and 37.6% here. These are the years it was fitted on, so they are no test of it. Q1 2010 to Q4 2025, $100K lump sum: 347.7% a year (max drawdown 41.2%, 29 April to 2 July 2010; worst 12 months 0%) against 287.4% (47.2%, −13%) at the settings before, 202.0% (52.4%) for the 1983 fit, 202.4% (40.8%) for the steady fit and 40.0% for buy & hold TQQQ; 2010–17 158.6% (132.5%), 2018–25 674.6% (544.9%); ahead of the settings before in 9 of the 16 years and behind in 7, no year down. January to 25 November 2026: up 448.3% against 384.4% at the settings before, 1,073.8% for the 1983 fit and −13.6% for TQQQ. On reconstructed prices before 2010: 1986–2009 19.4% a year (max drawdown 93.9%) against 12.3% before and 72.9% for the 1983 fit; 1984 to 2025 92.9% against 75.9% and 112.8%; from 1953 48.2% against 37.5% and 58.3%. It sits on an edge: one step on the lookback (580 days), the start window (±97) or the ceiling (110%) makes 291.5% to 293.9% a year with a 68.2% max drawdown; every other step makes 322.2% to 347.7%. The SOXL sale at the lead level in place of the turn: 336.1%; the late-week RSI skip off 300.2% with a 64.7% drawdown; the late-week trade in SQQQ 309.0%; a switch over two days 317.9%. The contributions into SOXL change nothing with a lump sum. The late-week trade: 101 trades in SOXS since 2010, 65% of them up, 5.8% each on average; 2022 made 42% of its gain. It holds TQQQ on 1,208 of 4,024 closes, SOXL on 1,145, cash on 1,113, SQQQ on 369 and SOXS on 189, in 533 trades.',

});

// #276: #74 holding TQQQ or cash alone, as the user marked up its Freeze list (18 December 2026: "make these changes in
// this strategy, call it just 10-25 - stretch, defence, dip"; the #276 section of js/strategy-library-code.js).
const stretchDefenceDipRules = (c) => 'Holds TQQQ or cash. Steps aside when TQQQ’s lead over QQQ gets too big, sits out long declines and overextended prices, and sits out the end of the week.\nLead: how far TQQQ has outgrown QQQ since their average price (a geometric mean) ' + ((c.lookback - c.window) / 252).toFixed(1) + ' to ' + ((c.lookback + c.window) / 252).toFixed(1) + ' years ago.'
  + '\n\nCeiling: at ' + c.ceiling + '% ahead (TQQQ grew ' + +(1 + c.ceiling / 100).toFixed(2) + ' times as much as QQQ), sell to cash. Back to TQQQ at the first close under it.'
  + '\nBear exit: sell to cash when TQQQ closes ' + c.bearUnder + '% under its ' + c.medianDays + '-day median, but only while that median has risen less than ' + c.bearSlope + '% a year over the last 3 months'
  + (c.bearCloses ? ' and TQQQ has closed under it ' + c.bearCloses + ' days in a row' : '') + '.\nAfter a bear exit: buy back at the first close above that level.'
  + '\nOverextended: while TQQQ is more than ' + c.over + '% above its ' + c.medianDays + '-day median, hold cash.'
  + '\n\nChecked: at every close.'
  + '\n\nTurnaround Monday: when the rules want cash and TQQQ closes a Monday under the prior day’s low, buy TQQQ.\nMonday exit: hold TQQQ until it closes above the prior day’s high, or until the rules want something else.'
  + '\n\n' + bigDayRules(true, c.bigRise, c.bigFall) + '\n\n' + monthEndDipRules(c.dip)
  + '\n\nLate-week cash: while TQQQ is held, sell it at ' + c.late.outDay + '’s close and buy it back at ' + c.late.backDay + '’s, and stay out over the weekend only if TQQQ ends Friday under that ' + c.late.outDay + '’s close. It starts from TQQQ the account already held.'
  + (c.late.rsiSkip ? '\nLate-week skip: a week that starts with TQQQ’s RSI over ' + c.late.rsiDays + ' days at ' + c.late.rsiLevel + ' or under is skipped' + (c.late.lagDays ? '. It is taken for one day instead when SPY’s return over ' + c.late.lagDays + ' days trails QQQ’s by more than ' + c.late.lagBy + '%.' : '.') : '')
  + (c.late.trendDays ? '\nLate-week trend: only weeks that start with TQQQ under its ' + c.late.trendDays + '-day median are taken.' : '');
// At the user's pick on the map of 2010 to 2025, 18 December 2026 ("set this as default").
const STRETCH_DEFENCE_DIP_CARD = { lookback: 578, window: 86, ceiling: 85, bearUnder: 18.5, bearSlope: 7, bearCloses: 10, over: 52.5, medianDays: 217, bigRise: 16, bigFall: 16,
  dip: { under: 36.5, underMax: 73.5, day: '4th to last', sellDay: '4th' }, late: { outDay: 'Wednesday', backDay: 'Monday', rsiSkip: true, rsiDays: 4, rsiLevel: 36, lagDays: 180, lagBy: 3.5, trendDays: 31 } };
STRATEGY_LIBRARY.push({
  n: 276, name: '10-25 - stretch, defence, dip', tag: 'picked', runnable: true,
  rules: stretchDefenceDipRules(STRETCH_DEFENCE_DIP_CARD),
  here: '—',
  reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade. Eighteen settings moved. Your map: 175.5% a year (59.0% before), max drawdown 28.5% (33.7%); with one setting 10% off, at worst 136.6% and 30.4%. These are the years it was fitted on, so they are no test of it.'
});

// #133: #74 at the user's pick on the map of 1968 to 2025 (the user, 2026-12-01: "create new strategy, call it 68-25
// soxl, tqqq, qqq with these parameters"; FIT_1968_2025_DEFAULTS in js/strategy-library-code.js). Numbers: this app's
// backtest, with the map's money and $100K once, Q1 1968 to Q4 2025, its fit years.
const FIT_1968_2025_CARD = { lookback: 460, window: 15, ceiling: 124, back: 50, bearUnder: 7, bearSlope: 29, bearCloses: 16, over: 55.4, medianDays: 252, nfci: 0.17, bigRise: 9.8, bigFall: 22.5,
  dip: { under: 0, underMax: 90.4, day: '3rd to last', sellDay: '3rd' }, late: { rsiSkip: true, rsiDays: 54, rsiLevel: 34.5, lagDays: 2, lagBy: 0.5, trendDays: 0, fund: 'SOXS', outDay: 'Thursday', backDay: 'Monday' }, soxlDays: 420, soxlEnter: -65, soxlTrail: 130, soxlTrailFrom: 90, soxlConfirm: 10, soxlExit: 150, pile: false, twoDays: true };
STRATEGY_LIBRARY.push({
  n: 133, name: '68-25 - SOXL, TQQQ, QQQ', tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-12-18: "Remove these from strategy libraries"; off the catalog, its code stays: other entries are built on it, and saved copies and share links still resolve
  rules: fitRules(FIT_1968_2025_CARD),
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'The defaults are your next pick on the map of 1968–2025, on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Eight settings moved (the ones before in brackets): the bear exit 7% under the median (7.5%), only while it rises less than 29% a year (23%), after 16 closes (11); overextended at 55.4% (55%); Big days out after a rise of 9.8% (9.5%); the Month-end dip not at 90.4% or more under the high (90.5%); SOXL after no run-up at 32.4% (32.5%) over SPY’s closes 438 (440) and 700 trading days back. Your map, $100K once at 0.1% a trade: 104.1% a year (102.3%), max drawdown 66.2% (73.3%); with one setting 10% off, at worst 85.4% and 84.3%. These are the years it was fitted on, so they are no test of it. $100K once, 1968 to 2025: 116.9% a year (115.2%), max drawdown 65.3%, 13 December 1968 to 3 December 1969 (72.6%). Q1 2010 to Q4 2025: 159.7% a year (158.5%), max drawdown 50.1% (the same); 2010–17 89.6% (79.0%), 2018–25 255.6% (273.1%). January to 2 December 2026: up 127.0% against 118.0% before and −0.3% for TQQQ. Before that, the defaults were your pick on the map of 1968–2025, on 1 December 2026: 31 settings moved from 10-25 - SOXL, TQQQ, QQQ’s (its values that day in brackets): the lookback 460 days (500) with the start averaged over ±15 (67); the ceiling at 124% (133%), SQQQ there for at most 6 days (18), back at 50% (13%); the bear exit 7.5% under the median (28%), only while it rises less than 23% a year (0%), after 11 closes (40); overextended at 55% (55.5%) over a 252-day median (253); SQQQ 2 days at most (30); the credit veto over 0.17 (0.98); SOXL from a lead under −65% (−55%) until it turns down 130 points (70) once its high is over 90% (100%), and only at closes with SOXL over its 10-day average (at once); Big days 9.5% up (8.6%), 22.5% down (16.5%); the Month-end dip at any depth (51.5%) under 90.5% (81.5%), sold on the next month’s 3rd day (4th); the late-week SOXS bought at Thursday’s close (Wednesday’s), its RSI over 54 days (43) at 34.5 (42.5), the lagging week over 2 days (7) by more than 0.5% (1%); each switch over two days (one close); SOXL after no run-up read on SPY (GLD) at 32.5% (29.5%) over its closes 440 and 700 trading days back (325 and 550). The map’s note: CAGR 59.2% → 108.7%, max drawdown 99.3% → 64.2%; a setting 10% off: at worst 89.3% and 83.6%. Here, with the map’s money ($80K and $3K a month, Q1 1968 to Q4 2025): 108.8% a year, max drawdown 64.2% (10-25 - SOXL, TQQQ, QQQ as it stood that day: 59.2%, 99.3%); $100K once: 115.2%, 72.6%. These are its fit years, so they are no test of it.' });

// #54: #52 with each start price spread over a triangle of days instead of one
// block or one close, the lead settings refit to 2010-2025 (the user,
// 2026-11-09: "i want strategy, where rate will be considered, but should not
// be influenced by when it started measuring"; js/strategy-library-code.js
// withSpreadStart; research/lead-basis). The rules text is #47's shape with
// this entry's numbers; the Monday paragraph is shared with #48-#50, the
// contributions paragraph with #52.
STRATEGY_LIBRARY.push({
  n: 54, name: 'SOXL, TQQQ, QQQ - spread start', tag: 'picked', runnable: true,
  hidden: true,   // the user, 2026-11-09: "remove these from library"; kept in the list so saved copies and share links still resolve
  rules: 'Hold TQQQ, but step aside when its lead over QQQ gets too big or too small. The lead is counted from a spread of starting days, not one block: each start price is an average of past closes weighted like a triangle, most weight 600 trading days back (2.4 years), falling in a straight line to nothing 150 days either side of it (1.8 to 3 years ago).\n\nCeiling: at 97.1% ahead (TQQQ grew about twice as much as QQQ), sell to cash. Back to TQQQ at 78.7% ahead.\nFloor: under 56.8% ahead, sell to cash. Back to TQQQ after 5 closes in a row at 92.5% ahead.\nDeep buy: once the lead has fallen to 32.5% ahead, buy TQQQ back. The floor stays off until it is 92.5% ahead again.\nOverextended: while TQQQ is more than 55% above its 250-day median, hold cash.\n\nCrash defence:\nSell a deep buy that falls 25%, and buy back when TQQQ closes above its median.\nHold cash instead of TQQQ while credit stress (NFCI) is above 0.5.\n\nChecked at every close. Going between TQQQ and SQQQ takes two days: sell at one close, buy at the next.\n\n' + turnaroundMondayRules('TQQQ', 'hl') + '\n\nSOXL instead of TQQQ:\nThe lead is SOXL’s growth against SOXX’s, counted from the same kind of spread: the weight peaks 500 trading days back and runs out 125 days either side.\nWhile the rules hold TQQQ, hold SOXL from the first close with the lead under 27.4% until the first close with it over 33.9%.\n\nContributions in SOXL:\nA contribution buys SOXL while the rules hold TQQQ.\nAt the switch to SQQQ, the pile is sold once SQQQ is bought; its money joins the strategy the close after.\nWhen the rules sell TQQQ to cash, the pile waits in cash and buys SOXL again at the next TQQQ buy.\nA withdrawal comes out of the pile first.',
  here: '\u2014',
  reported: SQQQ_LIMITS_GONE + 'Your request (9 November 2026): a lead “not influenced by when it started measuring”. This is #52 with each start price spread over a triangle of days instead of one block (TQQQ, QQQ) or one close (SOXL, SOXX), the lead settings refit to 2010–2025 with a $100K lump sum (research/lead-basis), the rest #52’s. Two spreads were tested at the breadth of the lead-basis study: this triangle, and a fading (exponential) average with no start day at all. On TQQQ vs QQQ + Turnaround Monday the fading average lost the signal: 116.5% a year in-sample, inside what a scrambled lead reaches by chance, and 29.9% a year walk-forward 2016–2026 against 34.4% for buy & hold TQQQ. The triangle kept most of it: 129.4% in-sample (the scrambled band reaches 132.5%), 77.7% walk-forward against 84.0% for the block start. Inside this strategy, refit with eight starts, the triangle made 205.8% a year 2010–2025 with a 72.5% drawdown (4 to 20 March 2020, in SOXL) against 200.0% and 55.1% for the block start refit the same way, and 177.0% and 47.2% for #52’s own defaults; 2010–17 137.8% against 100.6%, 2018–25 291.1% against 280.5%; 2026 to date +255% a year against +392%; from 1983 59.1% against 62.5%, from 1953 31.3% against 29.0%. It trades more (427 trades against 313) and sits in cash on 1,222 of 4,024 days against 828. Both leads chose a spread of a quarter of the lookback with 10% to 100% offered. The spread does not flatten the lookback dropdown: 40 days either side of the default, 17 of the 80 one-day steps move the end value by more than half, against 8 for #52. The cliffs come from the all-or-nothing lines, not from the start day: on #53 a lookback of 558 against 559 ended 110 times apart since 1953 over one close 0.1 point from the deep-buy line on 20 March 2020. The fit’s floor (56.8%) sits above its deep buy (32.5%): sold under the floor, it buys back either once the lead has fallen to 32.5% or once it is back over 92.5%. Scrambled leads fitted the same way inside this strategy reach 172% at best (median 150%), so the 205.8% is not the search alone; but refit on six past years and tested on the next, 2016–2026, the spread start makes 102.7% a year chained against 159.1% for the block start, and fitted on one half of 2010–2025 and tested on the other 124% / 72% against 132% / 94%. Out of sample the block start wins on every count. Figures before 2010 in this note were measured before 10 November 2026, when SOXL and SOXX history before May 1994 was added from a stand-in and the Monday rule began taking every down Monday.',
});

// #55, #56 (the user, 2026-11-09: "let's include 2x4", from a search for leveraged-fund strategies the
// library lacked): a calendar rule and a price-channel trend rule, neither mechanism present before.
// Defaults fitted to 2010-2025 (js/strategy-library-code.js); the published settings' numbers are in the card.
STRATEGY_LIBRARY.push({
  n: 55, name: 'Bare seasonal', formerNames: ['Seasonal TQQQ'], tag: 'academic', runnable: true, src: 'HAL',
  rules: 'Holds TQQQ in July and QQQ the rest of the year, by the calendar alone.\nSeason: TQQQ from the first trading day of July to the last, QQQ from August to June.\nTiming: at each close it holds what the next trading day calls for.\nOut of season: QQQ, or cash as a setting.\nSwitch: sell and buy at the same close.\nOption: the turn of the month, TQQQ through the last trading day of each month and the first 3 of the next.\nPublished form: the Halloween indicator, November to April.',
  here: '\u2014',
  reported: 'Bouman and Jacobsen (2002): November to April beat May to October in 36 of 37 markets since 1970; Lakonishok and Smidt (1988): the last and first few trading days carry most of a month\u2019s return. On TQQQ, $100K lump sum: the Halloween months November to April with cash made 15.3% a year 2010\u20132025 (max drawdown 70%), with QQQ outside the window 25.1% (71%); the turn of the month, last 1 and first 3 days, 9.2% (39%); buy & hold TQQQ 39.6% (82%). Since 2 December 2026 the defaults are your pick on the map of 2010\u20132025, fitted at a 0.1% trading cost and kept at 0.02% here: July alone, QQQ the rest of the year, a switch at one close, your pick of 27 November again. Your map at 0.1%: 26.7% a year, max drawdown 32.7% (May to August 29.4%, 53.6%); with one setting 10% off, at worst 26.7% and 32.7%. With $80K and $3K a month: 27.4% a year, max drawdown 32.4%. $100K once, with the cost and the interest: 27.1% a year, max drawdown 32.7%; 2010\u201317 26.9%, 2018\u201325 27.3%, 2026 to 1 December \u22126.6%; on the reconstruction, 1983\u20132009 8.0% and 1953\u20131982 10.9%; 33 trades in 16 years. Your pick of 30 November, May to August, made 29.8% with a 53.5% drawdown ($100K once; 2010\u201317 18.3%, 2018\u201325 42.4%, 2026 to 1 December +15.4%; 1983\u20132009 6.7%, 1953\u20131982 4.4%). One step either way from it, with $80K and $3K a month: April to August 34.0% with a 66% drawdown, June to August 30.2% (49%), May to July 33.7% (53%), May to September 29.8% (63%); cash in QQQ\u2019s place 27.4% (48%); the switch over two days 34.1% (55%). Your pick of 26 November, May to November with cash and the switch over two days, made 32.0% with a 59% drawdown (2010\u201317 24.3%, 2018\u201325 40.2%, 2026 \u221228%). Before it the defaults were the fit over every start and end month pair and both parking choices, October to July with cash: 44.6% a year with a 75% max drawdown on 2010\u20132025 at the same cost and interest, 10 months of 12 in TQQQ, 33 trades in 16 years. The turn pattern\u2019s own fit ran to "nearly every day in", so its defaults stay the published 1 and 3.' },
{
  n: 56, name: 'Bare Donchian breakout', formerNames: ['Donchian breakout + ATR stop'], tag: 'crossover', runnable: true, src: 'TRT',
  rules: 'Buys TQQQ on breakouts and sells to cash on breakdowns or a trailing stop.\nBuy: TQQQ closes above its highest close of the last 19 days.\nSell: TQQQ closes under its lowest close of the last 40 days.\nTrailing stop: sell at 4.6 average daily moves under the highest close since the buy.\nAverage move: over the last 5 days.\nData: closes only, so the rule is the same on every day of the chart.\nStart: its position before the Entry is replayed, so an Entry inside a trend starts in TQQQ.',
  here: '\u2014',
  reported: 'The Turtle rules (Dennis and Eckhardt, 1983; Curtis Faith, Way of the Turtle): buy a 20- or 55-day breakout, exit a 10- or 20-day low or a stop two true ranges below the peak. On TQQQ at the close, $100K lump sum, 2010\u20132025: 55/20 with a 3-move stop 3.0% a year (max drawdown 39%), 55/20 without the stop 13.1% (46%), 20/10 with a 2-move stop 9.2% (41%); buy & hold TQQQ 39.6% (82%). Since 21 December 2026 the stop is 4.6 average moves below the peak (4), your pick on the map of 2010\u20132025, $10,000 once, 2% on cash and 0.1% a trade. Your map: 32.9% a year, max drawdown 36.1%, 23 April to 13 August 2010 (32.2% and 34.4% before); with one setting 10% off, at worst 27.7% and 43.7%. 2010\u201317 24.2%, 2018\u201325 42.1%; 141 buys and sales; TQQQ on 2,424 of 4,025 closes, cash on 1,601; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +7.7%, with a 29.4% fall from 2 June to 15 October (TQQQ \u22121.7%, 52.6%). Before that the defaults were your picks on the map of 2010\u20132025: a 19-day breakout, a 40-day exit and the moves over 5 days (26 November 2026), and a stop 4 average moves below the peak (2 December, fitted at a 0.1% trading cost and kept at 0.02% here; it was 4.6 from 27 November, 4.5 before). Your map at 0.1%: 33.4% a year, max drawdown 34.1% (4.6: 33.9%, 35.9%); with one setting 10% off, at worst 26.5% and 49.1%. With $80K and $3K a month: 36.1% a year, max drawdown 33.0%. $100K once, with the cost and the interest: 34.6% a year, max drawdown 33.8% (7 July to 18 November 2011) where the defaults before 26 November fell 80%; 2010\u201317 25.6% a year, 2018\u201325 44.1%, 2026 to 1 December +0.3%; on the reconstruction, 1983\u20132009 12.7% and 1953\u20131982 30.7%; 174 trades in 16 years. The 4.6 stop: 34.9% a year with a 35.7% drawdown, 2026 +9.4%, 1983\u20132009 18.1%. Without the stop the same channels make 30.1% with a 62% drawdown. One step either way, with $80K and $3K a month: the breakout at 15 or 20 days 34.3% (drawdown 48.7%) or 33.2%, the exit at 35 or 45 days 34.5% or 35.8%, the stop at 3.5 or 4.5 moves 33.0% or 36.3%, its moves over 7 days 30.0%. Before it the defaults were the fit over the option grids: a 15-day breakout, a 100-day exit, no stop, 38.3% a year with an 80% max drawdown at the same cost and interest, 31 trades.' });
// The user (2026-11-09): the two sit at the top of the catalog's second page, after the first eight.
STRATEGY_LIBRARY.splice(8, 0, ...STRATEGY_LIBRARY.splice(STRATEGY_LIBRARY.length - 2, 2));

// #57-#60, the bare entries (the user, 2026-11-20: "I want the bare strategies to be added separately
// in strategy library, and add bare in their naming ... the idea is to explore simplest form of them
// and see how they are working in current market"): one rule of the picked strategies each, with
// nothing around it (js/strategy-library-code.js bareStrategy). Pushed after the move above, so they
// stay together at the end of the catalog. Numbers: this app's backtest,
// $100K lump sum, Q1 2010 to Q4 2025, then 2026 to 18 November.
// The same day the user asked for the basic rules of every library strategy as bare entries ("in some
// case you might just need to rename"): #7, #10, #19, #20, #26, #55 and #56 above were one rule
// already and took "Bare" into their names where they stand; #61-#70 below are the rules that existed
// only inside bigger strategies (numbers to 19 November 2026).
// Three of the first four can hold another fund in place of cash (the user, 2026-11-20: "have an option to
// keep other, like qqq, or gld"); their cards end with this line.
const bareOtherFundRules = 'Option: hold cash, QQQ, GLD or another fund while out.';
STRATEGY_LIBRARY.push(
  { n: 57, name: 'Bare Turnaround day', formerNames: ['Bare Turnaround Monday'], tag: 'bare', runnable: true,
    rules: 'Holds QQQ, and TQQQ after QQQ closes a Monday under the prior day’s low.\nBuy TQQQ: QQQ closes a Monday under its prior day’s low.\nBack to QQQ: at QQQ’s first close above its prior day’s high.\nSwitch: sell and buy at the same close.\n\n' + bareOtherFundRules,
    here: '—',
    reported: 'The Turnaround Monday rule that the “+ Turnaround Monday” strategies trade in their idle cash, here on its own. Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, three settings moved (the ones before in brackets): a Monday close (Friday), QQQ between trades (QLD), a switch at one close (two days). 2010–2025: 31.3% a year, max drawdown 36.2%, 7 November to 24 December 2018 (36.3% and 48.8% before); your screenshot showed the settings, with the map’s top line cut off. 2010–17 28.3%, 2018–25 34.3%; 299 switches, each at one close; QQQ on 3,548 of 4,025 closes, TQQQ on 477; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +14.5%, with a 35.2% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (2 December 2026, fitted at a 0.1% trading cost and kept at 0.02% here): Friday, the prior day’s low and high, QQQ’s, QLD between trades, a switch over two days. Your map at 0.1%: 36.5% a year, max drawdown 48.7% (TQQQ’s closes with SOXX, your pick of 30 November: 26.5%, 37.7%); with one setting 10% off, at worst 36.5% and 48.7%. With $80K and $3K a month 42.1% a year, max drawdown 48.2% (TQQQ’s closes with SOXX: 36.5%, 29.5%). $100K once: 40.8% a year (max drawdown 48.2%, 23 January to 8 April 2025); 2010–17 36.0%, 2018–25 45.8%, 2026 to 1 December +3.1% (TQQQ’s closes with SOXX +19.5%); on the reconstructed prices 1983–2009 26.9%; QLD on 81% of closes, TQQQ 11%, cash 8% (the day between a switch’s two legs), 616 trades. Your pick of 30 November, with TQQQ’s closes frozen: Friday, the prior close, TQQQ’s closes, SOXX between trades, 33.4% a year with a 36% drawdown on $100K once; most of it SOXX’s, 22.1% with cash between trades. Your pick of 27 November: Friday, the prior close, SPY’s closes, QLD between trades (were Monday, the prior day’s low and high, TQQQ’s, cash), 43.8% a year with a 45.9% drawdown (before: 29.8%, 31.4%). The rule as posted, at the settings before: Q1 2010 to Q4 2025, cash at 4% a year: 28.5% a year (max drawdown 32%, worst 12 months −17%) against 40.0% (82%) for buy & hold TQQQ; 24.1% with cash earning nothing. In TQQQ on 12% of days: 151 trades, 79% of them up, TQQQ +2.6% a trade. 2010–17 26.1%, 2018–25 30.8%. January to 18 November 2026: up 26.5%, 9 trades, 7 up. With the prior close as both levels: 27.6% a year (29%), 301 trades, 75% up, +1.3% a trade, 2026 up 3.5%. With another buying day, same years: Tuesday 26.1% (47%), Wednesday 17.7% (53%), Thursday 7.5% (55%), Friday 16.0% (51%). With QQQ held between trades the purchase comes a day after the Monday, and a trade over by then is skipped: 21.4% a year (42%), 117 trades, +1.7% a trade, against 18.7% for QQQ alone; with both legs at one close 34.5% (36%). With GLD: 19.0% (31%). On the reconstructed prices 1985–2009: 35.1% a year with an 80% drawdown.' },
  { n: 58, name: 'Bare Credit stress switch', formerNames: ['Bare credit veto'], tag: 'bare', runnable: true,
    rules: 'Holds TQQQ while credit stress is low, and SPXL when it is higher, by the Chicago Fed’s NFCI.\nHold TQQQ: the NFCI is at or under −0.76.\nHold SPXL: the NFCI is above −0.76.\nTiming: each weekly reading is used a week after its week ends.\nSwitch: sell at one close, buy at the next.\nOption: cash or another fund in place of SPXL.',
    here: '—',
    reported: 'The credit rule of NFCI veto and the strategies built on it, here on its own. Since 26 November 2026 the defaults are your pick on the map of 2010 to 2025: the level at −0.76 (0.4 before) and SPXL while it is above (cash before). The index has read under 0 on most days since 2010 and above −0.76 on most of them, so this holds SPXL more than TQQQ. Q1 2010 to Q4 2025: SPXL on 2,721 of 4,024 closes, TQQQ on 1,265, 76 trades; 40.7% a year, max drawdown 64% (3 January to 12 October 2022; worst 12 months −59%) against 40.0% and 82% for buy & hold TQQQ. With cash in place of SPXL 12.1% (max drawdown 62%). One step either way: −0.78 35.3%, −0.74 39.1%. January to 25 November 2026: up 2% against −14% for TQQQ. At 0.4 the index last read above the level in August 2009, so from 2010 that was buy & hold TQQQ with no trade. It is fitted on 2010 to 2025; before 2010, on the reconstructed prices, it lost: 2007–2009 −39.8% a year (max drawdown 96%) against 32.0% (32%) for the 0.4 level with cash and −25.0% for TQQQ held; 1971–2009 −0.4% a year against 5.8%.' },
  { n: 59, name: 'Bare month-end dip', tag: 'bare', runnable: true,
    rules: 'Holds QQQ, and TQQQ over a month end when TQQQ is down from its 1-year high.\nBuy TQQQ: at the close of a month’s 6th to last trading day, if TQQQ is 4.7% to 68% under its 1-year high.\nBack to QQQ: at the close of the next month’s 3rd trading day.\nSwitch: sell at one close, buy at the next.\n\n' + bareOtherFundRules,
    here: '—',
    reported: 'The Month-end dip rule of SOXL, TQQQ, QQQ - 1983 fit, here on its own. Since 20 December 2026 the defaults are your pick, two settings moved (the ones before in brackets): at least 4.7% under the 1-year high (5%), QQQ between trades (SOXX); the 6th to last trading day, the 68% limit and the sale on the third trading day as before. Run here on 2010–2025, $10,000 once, 2% on cash and 0.1% a trade: 38.3% a year, max drawdown 40.4%, 10 July 2024 to 8 April 2025 (39.9% and 41.9% before, with SOXX). 2010–17 37.5%, 2018–25 39.2%; 450 trades; QQQ on 3,011 of 4,025 closes, TQQQ on 789, cash on 225, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +25.9%, with a 27.4% fall from 5 October to 25 November (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (27 November 2026): the 6th to last trading day, 5% to 68% under the 1-year high, out on the next month’s third trading day, SOXX between trades (were the 5th to last, 30% to 50%, the first day, cash). With $80K and $3K a month 44.1% a year, max drawdown 41.2% (before: 13.4%, 17.2%). 2026 to date +61% ($100K once; −5% before). At the settings before: Q1 2010 to Q4 2025, cash at 4% a year: 12.8% a year (max drawdown 23%) against 40.0% (82%) for buy & hold TQQQ; 8.5% with cash earning nothing. In TQQQ on 2% of days: 19 trades, 17 up, TQQQ +7.6% a trade. 2010–17 11.4%, 2018–25 14.1%. The last trade: 24 April to 1 May 2025, +8.9%. January to 18 November 2026: no trade. With QQQ held between trades: 23.8% a year (34%) against 18.7% for QQQ alone, the 19 trades +6.9% each, bought a day later; with GLD 15.8% (46%) against 8.5% for GLD alone. On the reconstructed prices 1985–2009: 13.5% a year (27%).' },
  { n: 60, name: 'Bare big days', tag: 'bare', runnable: true,
    rules: 'Holds TQQQ, and sits out the day after a big jump.\nSell: after TQQQ rises 5% or more in a day.\nBuy back: at the next close.\nOption: the other half, hold cash and buy TQQQ after it falls 15% or more in a day, selling at the next close.',
    here: '—',
    reported: 'The Big days rule of the “+ Turnaround Monday” strategies and SOXL, TQQQ, QQQ - 1983 fit, here on its own. The defaults are your pick on the map of 2010–2025 (27 November 2026): out for a day after a rise of 5% or more (was 15%). With $80K and $3K a month 53.3% a year, max drawdown 60.3% (before: 48.5%, 82.6%). 2026 to date −27% ($100K once; −8% before). At the settings before: Q1 2010 to Q4 2025: 47.6% a year (max drawdown 83%) against 40.0% (82%) for buy & hold TQQQ. Nine sales: TQQQ fell the next day after seven of them and moved −8.3% on average over the nine. Five of the nine were in March 2020; with those five undone, 40.5%. 2010–17 47.8%, the same as TQQQ (no such day); 2018–25 47.5% against 32.6%. The last sale: 9 April 2025 (+35.2%, then −12.3%). January to 18 November 2026: no such day. The other half, from cash: 6.9% a year with cash at 4% (2.8% with cash earning nothing), 7 trades, 5 up, TQQQ +7.5% a trade; in 2026 one, bought on 5 November after −18.9%, +3.5% the next day.' },
  { n: 61, name: 'Bare Below-median switch', formerNames: ['Bare crash exit'], tag: 'bare', runnable: true,
    rules: 'Holds TQQQ, and QQQ when TQQQ drops 7.5% under its 140-day median.\nSell: TQQQ closes 7.5% under its 140-day median while the median rises less than 89% a year, into QQQ.\nBack to TQQQ: the first close above that level.\nSwitch: sell at one close, buy at the next; a close back above the level the next day buys TQQQ back, and QQQ is not bought.\nExample: on 3 March 2025 TQQQ closed 8.9% under its 140-day median: sold, QQQ bought on the 4th. On 16 May it closed 6.8% under, back above the level: QQQ sold, TQQQ bought on the 19th. Meanwhile TQQQ rose 2.5%, the account rose 7.9%.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The crash exit of NFCI veto and 10-25 - Min - Overextension + crash exit, here on its own. Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): a 140-day median (7), 7.5% under it (8.2%), only while the line rises less than 89% a year (no limit), QQQ while out (SOXL); one close under the line and the switch over two days stay. Your map: 45.8% a year (68.5%), max drawdown 50.2% (61.8%); with one setting 10% off, at worst 37.7% and 70.5%. 2010–17 42.8%, 2018–25 48.8%; 124 switches; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −12.7%, with a 46.2% fall (TQQQ −1.7%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 (fitted at a 0.1% trading cost and kept at 0.02% here), four settings moved from your pick of 1 December (in brackets): a 7-day median (140), 8.2% under it (7.5%), no limit on the line’s rise (89% a year), SOXL while out (BRKB); one close under the line and the switch over two days stay. At these settings it is Bare sell line, off the catalog since 30 November as a copy, at 8.2% in place of 8.5%. Your map at 0.1%: 68.6% a year, max drawdown 61.7% (43.7%, 52.0%); with one setting 10% off, at worst 50.5% and 73.8%. With $80K and $3K a month: 73.8% a year, max drawdown 61.0% (46.2%, 51.9%). Q1 2010 to Q4 2025, $100K once: 71.5% a year, max drawdown 61.1%, 29 August to 24 December 2018 (44.6%, 51.9%); 2010–17 58.2% (42.9%), 2018–25 85.9% (46.3%); buy & hold TQQQ 40.0%. 340 trades (124); in TQQQ on 3,725 of 4,025 closes, cash on 170 (the day between a switch’s two closes), SOXL on 130. January to 1 December 2026, $100K from the start of the year: +27.9% (−13.9%). On the reconstructed prices 1983–2009 −0.6% a year (27.2%) and 1953–1982 9.8% (20.3%).' },
  { n: 62, name: 'Bare sell line', tag: 'bare', runnable: true,
    // The user, 2026-11-30: "I want exact copies removed, if one is subset of anogher i want that one removed, but only if
    // both are bares". At its pick it is Bare Below-median switch with the gates off (7-day median, 8.5% under, into SOXL):
    // the same value every day from 1985.
    hidden: true,   // off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Holds TQQQ, and SOXL after TQQQ drops sharply under its 7-day median.\nSell: the first close 8.5% under TQQQ’s 7-day median, into SOXL.\nBack to TQQQ: after one close above that line.\nSwitch: sell at one close, buy at the next.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The sell line of SQQQ stretch + buy-back, here on its own, without its earlier way back after deep corrections and without its buy-back line. The defaults are your pick on the map of 2010–2025 (27 November 2026): 8.5% under the 7-day median, back after one close above it, SOXL while sold (were 3%, 250 days, five closes, cash). With $80K and $3K a month 72.7% a year, max drawdown 63.6% (before: 37.7%, 48.1%). 2026 to date +9% ($100K once; −3% before). At the settings before: Q1 2010 to Q4 2025: 35.1% a year (max drawdown 53%, worst 12 months −39%) against 40.0% (82%) for buy & hold TQQQ. Sold 19 times; TQQQ fell during two, and moved +5.5% on average while sold. 2010–17 31.3%, 2018–25 39.1%. January to 19 November 2026: −2.7% against −6.5%; sold since 2 November.' },
  { n: 63, name: 'Bare buy-back line', tag: 'bare', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Hold QLD. Switch to TQQQ at the first close 13% or more under its 120-day median. Switch back at the first close above the sell line, 48% under the median: as set, the next close, unless TQQQ has fallen that far.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The buy-back line of SQQQ stretch + buy-back as a trade of its own. There it only acts while the sell line has sold, and the TQQQ it buys is kept; here the trade ends at the first close back above the sell line, the stretch the buy-back adds. Without that strategy’s stop on the buy. The defaults are your pick on the map of 2010–2025 (27 November 2026): the 120-day median, in at 13% under it, out above 48% under it, QLD between trades (were 250 days, 34%, 3%, cash). With $80K and $3K a month 48.2% a year, max drawdown 40.1% (before: 18.8%, 61.8%). 2026 to date +21% ($100K once; +14% before). At the settings before: Q1 2010 to Q4 2025, cash at 4% a year: 16.5% a year (max drawdown 62%) against 40.0% (82%) for buy & hold TQQQ. In TQQQ on 9% of days: 6 trades, 5 up, TQQQ +43.2% a trade. 2010–17 9.1%, 2018–25 24.3%. The last trade ended on 14 May 2025. January to 19 November 2026: no trade.' },
  { n: 64, name: 'Bare ceiling', tag: 'bare', runnable: true,
    rules: 'Holds TQQQ, and steps aside to cash when TQQQ runs far ahead of QQQ.\nLead: how far TQQQ has outgrown QQQ since their average price 2.9 to 3.5 years ago.\nCeiling: the lead reaches 117%, step aside to cash.\nBack to TQQQ: once the lead is down to 78%.\nSwitch: sell and buy at the same close.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The ceiling of SOXL, TQQQ, QQQ - 1983 fit, with the settings it had until 21 November 2026, here on its own. The full strategy holds SQQQ for a set number of days at the ceiling; here it is cash unless another fund is picked. Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Five settings moved (the ones before in brackets): the lead over 800 days (582) with the start averaged over ±79 (±97); aside at a 117% lead (89%); back at 78% (87%); cash while aside (SOXS). Your map: 70.6% a year (111.5%), max drawdown 62.3% (71.7%); with one setting 10% off, at worst 26.1% and 74.8%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that, the defaults were your pick on the map of 2010–2025 (1 December 2026), four settings moved from your pick of 27 November (in brackets): the lead over 582 days (500) with the start averaged over ±97 (±68), aside at an 89% lead (133%), back at 87% (12%); SOXS while aside and a switch at one close stay. Your map: 114.8% a year, max drawdown 71.7% (104.1%, 69.9%); here with $80K and $3K a month 114.6%, 71.7% (103.5%, 69.9%). With one setting 10% off, at worst 36.7% a year and an 85.2% drawdown on your map. Q1 2010 to Q4 2025, $100K once: 113.5% a year (99.6% before), max drawdown 71.7%, 5 April to 28 December 2022 (69.9%), worst 12 months −58.7% (−40.3%); 2010–17 103.1% (66.0%), 2018–25 124.4% (140.1%); buy & hold TQQQ 40.0%. Aside 47 times (5), in SOXS on 1,008 of 4,025 closes (832); 94 trades (10). January to 30 November 2026, $100K from the start of the year: +23.6% (−3.9%). On 1984–2025 (prices before 2010 reconstructed) $100K once makes 9.3% a year (9.9%), with a 100% drawdown from November 1998 to March 2009.' },
  { n: 65, name: 'Bare floor', tag: 'bare', runnable: true,
    rules: 'Holds TQQQ, and cash when TQQQ’s lead over QQQ falls under 0%.\nLead: how far TQQQ has outgrown QQQ since their average price 1.1 to 1.8 years ago.\nFloor: the lead falls under 0%, switch to cash.\nBack to TQQQ: after 3 closes in a row with the lead at −62% or more, so at these settings 3 closes later.\nOr: within 20 days of the break, after 2 closes in a row at 0% or more.\nSwitch: sell at one close, buy at the next.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The floor SOXL, TQQQ, QQQ - 1983 fit had until 20 November 2026, with its settings and its way back, here on its own: no deep buy, no Monday or month-end trades in the cash. Since 18 December 2026 the defaults are your pick, with ten funds left out, 2% on cash and 0.1% a trade. Eight settings moved (the ones before in brackets): the lead over 360 days (252) with the start averaged over ±95 (51); the floor at 0% (5%); back within 20 days after 2 closes (4) at 0 points over it (2), or after 3 closes (4) at −62% or more (−66%); cash after the break (SOXL). Your screenshot showed the settings, not the map’s numbers; the figures below are from before. Before that, the defaults were your pick on the map of 2010–2025 (27 November 2026): the lead over 252 days with the start averaged over ±51, the floor at 5%, back after 4 closes 2 points over it within 20 days or after 4 closes at −66% or more, SOXL after the break (were 546, ±60, 0%, 3 closes, 35% for 10 closes, cash). With $80K and $3K a month 94.3% a year, max drawdown 59.2% (before: 17.9%, 83.2%). 2026 to date −60% ($100K once; −21% before). At the settings before: Q1 2010 to Q4 2025: 19.1% a year (max drawdown 84%, worst 12 months −72%) against 40.0% (82%) for buy & hold TQQQ. Sold 4 times; TQQQ rose during all four, by 112% on average: alone, the floor waits out most of each recovery. 2010–17 40.2%, 2018–25 1.2%. January to 19 November 2026: in TQQQ throughout, −6.5%. Since 20 November 2026 the floor is 0%; at the 6% before it made 20.7% a year and sold on 19 November. Later that day that strategy dropped its floor for a bear exit; this entry keeps the floor as it was.' },
  { n: 66, name: 'Bare deep buy', tag: 'bare', runnable: true,
    rules: 'Buys TQQQ after TQQQ falls far behind QQQ, sells it once TQQQ is far ahead, and holds BRKB in between.\nLead: how far TQQQ has outgrown QQQ since their average price 0.25 to 1.8 years ago.\nDeep buy: buy TQQQ at the first close with the lead under −24%.\nBack to BRKB: once the lead is back at 76%.\nSwitch: sell at one close, buy at the next.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The deep buy SOXL, TQQQ, QQQ - 1983 fit had until 20 November 2026, as a trade of its own. There it only acted while the floor was broken, and the TQQQ it buys is kept; here the trade ends once the lead is back at the re-entry level, the stretch the deep buy adds. Without that strategy’s guard on the buy. Later on 20 November that strategy dropped its floor and deep buy for a bear exit; this entry keeps the deep buy as it was. Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Five settings moved (the ones before in brackets): the start averaged over ±197 days (±198); armed under −24% (−22%); bought at −24% or lower (−26.5%); BRKB between trades (SQQQ); a switch over two days (one close). Your map: 61.2% a year (75.9%), max drawdown 58.5% (69.9%); with one setting 10% off, at worst 40.0% and 81.7%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that, the defaults were your pick on the map of 2010–2025 (2 December 2026), five settings moved from your pick of 30 November (in brackets): the lead over 260 days (280) with the start averaged over ±198 (±193), in at a −26.5% lead (−24.5%), out at 76% (80%), SQQQ between trades (GLD); armed under −22% and a switch at one close stay. Your map: 79.6% a year, max drawdown 69.9%, against your copy with SQQQ at 65.0%, 80.5%; here with $80K and $3K a month 79.2%, 69.9% (the defaults before, with GLD: 66.3%, 58.2%; your copy 64.7%, 80.6%). The same settings with GLD between trades: 66.8%, 69.9%, so the gain is SQQQ. With one setting 10% off, at worst 24.8% a year and an 83.2% drawdown on your map. Q1 2010 to Q4 2025, $100K once: 76.0% a year (63.9% before), max drawdown 69.9%, 19 February to 20 March 2020 (58.2%), worst 12 months −40.3% (−51.2%); 2010–17 47.8% (47.8%), 2018–25 109.4% (81.7%); buy & hold TQQQ 40.0%. 6 trades in 16 years; in SQQQ on 531 of 4,025 closes, three stretches, each while TQQQ fell 50% to 61%. January to 30 November 2026, $100K from the start of the year: −3.9% (−3.9%), in TQQQ since 8 April 2025. On 1984–2025 (prices before 2010 reconstructed) $100K once makes −8.8% a year (11.3%), with a 100% drawdown from June 1992 to March 2009.' },
  { n: 67, name: 'Bare SOXL lead', tag: 'bare', runnable: true,
    hidden: true,   // the user, 2026-11-27: "remove this from strategy library"; off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Hold TQQQ. Hold SOXL instead from the first close with SOXL’s lead over SOXX, its growth over 100 trading days against SOXX’s, under −10% until the first close with it over −50%: as set, the next close, so SOXL mostly one close at a time (144 of 158 stays since 2010), with a day in cash on each side. A switch sells at one close and buys at the next.',
    here: '\u2014',
    reported: 'The “SOXL instead of TQQQ” rule of SOXL, TQQQ, QQQ - 1983 fit, with the settings it had until 21 November 2026, here on its own. The defaults are your pick on the map of 2010–2025 (27 November 2026): the lead over 100 days, SOXL under −10%, back over −50% (were 380, −33%, 101%). With $80K and $3K a month 71.8% a year, max drawdown 62.1% (before: 55.5%, 87.5%); on the same money one step off: −15% 59.3%, −5% 56.3%, back over −55% 65.3%, −45% 54.3% (79.7%), 80 days 54.7%, 120 days 49.9%. 2026 to date −63% ($100K once; +152% before). At the settings before: Q1 2010 to Q4 2025: 53.0% a year (max drawdown 87%, worst 12 months −85%) against 40.0% (82%) for buy & hold TQQQ. In SOXL 5 times; SOXL did better than TQQQ over three of them, by 27.9% on average over the five. 2010–17 55.0%, 2018–25 51.0%. January to 19 November 2026: up 172.2% against −6.5%; in TQQQ since 7 May.' },
  { n: 68, name: 'Bare RSI overheat', tag: 'bare', runnable: true,
    rules: 'Holds TQQQ, and QQQ from an overheat in QQQ’s RSI until it cools.\nOverheat exit: QQQ’s RSI(20) reaches 80, switch to QQQ.\nCool gate: back to TQQQ once QQQ’s RSI(20) is under 28.\nOn 2010–2025 that is two trades: QQQ from 23 January 2018, TQQQ again from 8 April 2025.\nSwitch: sell and buy at the same close.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The overheat exit and cool gate of 200-day SMA + RSI, also in the SMA panel and Composer TQQQ-RSI with other numbers, here on its own. Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, three settings moved (the ones before in brackets): RSI(20) (6), out at 80 (92), back under 28 (23). Your map: 39.4% a year, max drawdown 44.5%, 20 July 2015 to 9 February 2016 (49.6% and 77.1% before); with one setting 10% off, at worst 27.2% and 81.7%. Two trades in 16 years: TQQQ to QQQ on 23 January 2018, back to TQQQ on 8 April 2025; TQQQ on 2,213 of 4,025 closes, QQQ on 1,812; 2010–17 47.8%, 2018–25 31.5%; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −1.8%, with a 52.6% fall from 2 June to 20 November, all in TQQQ (TQQQ −1.7%, 52.6%). Before that the defaults were your settings of 2 December 2026, fitted at a 0.1% trading cost and kept at 0.02% here: RSI(6), out at 92, back under 23, QQQ while out, a switch at one close; the timing of your pick of 27 November and of Bare RSI(2) dip-buy (off the catalog), with QQQ in SOXS’s place. With $80K and $3K a month 50.1% a year, max drawdown 77.1% (your pick of 30 November, RSI(2), out at 51, back under 29, GLD while out: 40.9%, 39.5%; buy & hold TQQQ 40.2%, 81.6%). $100K once: 50.0% a year, max drawdown 77.1%, 27 December 2021 to 28 December 2022 (39.3%, 40.2%); at a 0.1% trading cost 49.6% (27.6%); 2010–17 53.5%, 2018–25 46.6%; 26 trades in 16 years (872), TQQQ on 88% of closes, QQQ on 12%. January to 1 December 2026: +4.7% (+1.0%). On the reconstructed prices 1983–2009 −4.0% a year (−5.7%). With SOXS while out: 74.1% a year, max drawdown 76.5%, but −59.8% in 2026 to 1 December, in SOXS from April to July while semiconductors rose. Your map’s point at RSI(20), out at 80, back under 28: 39.4% a year at 0.1%, max drawdown 44.5%, 2 trades in 16 years. Your pick of 27 November, before the 30 November one: the same settings (were RSI(10), 85, 60, cash, two days): 74.4% a year, max drawdown 76.5% (before: 44.1%, 81.6%). At the settings before: Q1 2010 to Q4 2025: 44.0% a year (max drawdown 82%) against 40.0% (82%) for buy & hold TQQQ. Out 13 times; TQQQ fell during ten, and moved −3.2% on average while out. 2010–17 50.8%, 2018–25 37.6%. January to 19 November 2026: −2.1% against −6.5%.' },
  { n: 69, name: 'Bare RSI(2) dip-buy', tag: 'bare', runnable: true,
    // The user, 2026-11-30, the same request as #62: the same rule as Bare RSI overheat seen from its other end (in under
    // the low line, out over the high one), the same value every day from 1985 at any settings.
    hidden: true,   // off the catalog, kept in the list so saved copies and share links still resolve
    rules: 'Holds SOXS, and buys TQQQ after QQQ’s RSI drops very low.\nBuy TQQQ: QQQ’s RSI(6) drops under 23.\nBack to SOXS: once QQQ’s RSI(6) is over 92.\nSwitch: sell and buy at the same close.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The entry and exit of Connors RSI(2) dip-buy without its trend filter. The defaults are your pick on the map of 2010–2025 (27 November 2026): RSI(6), in under 23, out over 92, SOXS between trades, a switch at one close (were RSI(2), 20, 95, cash, two days). With $80K and $3K a month 74.4% a year, max drawdown 76.5% (before: 45.9%, 69.3%). At these settings it is the same rule as Bare RSI overheat, holding the same fund on every close; its card has the settings one step off. 2026 to date −66% ($100K once; −32% before). At the settings before: Q1 2010 to Q4 2025, cash at 4% a year: 42.9% a year (max drawdown 69%, worst 12 months −58%) against 40.0% (82%) for buy & hold TQQQ. In TQQQ on 65% of days: 135 trades, 78% up, TQQQ +5.1% a trade. 2010–17 32.7%, 2018–25 53.8%. January to 19 November 2026: −26.2% against −6.5%.' },
  { n: 70, name: 'Bare MACD', tag: 'bare', runnable: true,
    rules: 'Holds TQQQ while QQQ’s MACD is above its signal line and above zero, and BRKB otherwise.\nMACD: QQQ’s 4-day exponential average close minus its 40-day one.\nSignal line: the MACD’s own 14-day average.\nSwitch: sell and buy at the same close.\nSettings: the three MACD numbers, 4, 40 and 14.\n\n' + bareOtherFundRules,
    here: '\u2014',
    reported: 'The signal of Bare Petrou weekly MACD without its trailing stop, on other numbers. The defaults are your pick on the map of 2010–2025 (2 December 2026, fitted at a 0.1% trading cost and kept at 0.02% here): MACD (4, 40, 14) with BRKB outside the signal, a switch at one close, your copy of 30 November. Your map at 0.1%: 36.2% a year, max drawdown 35.4% ((2, 99, 2): 28.9%, 42.0%); with one setting 10% off, at worst 28.3% and 42.9%. With $80K and $3K a month 40.7% a year, max drawdown 35.2% (42.3%, 39.5%). $100K once: 41.0% a year, max drawdown 35.3%, 19 February to 23 March 2020 (42.3%, 39.6%); 2010–17 39.2%, 2018–25 42.9%, 2026 to 1 December +67.9% (+27.3%); on the reconstructed prices 1983–2009 18.1% (27.6%); 351 trades in 16 years (986), TQQQ on 1,864 of 4,025 closes, BRKB on 2,161. Your pick of 30 November, with BRKB frozen: MACD (2, 99, 2), BRKB outside the signal, a switch at one close. With $80K and $3K a month 42.5% a year, max drawdown 39.5% (your copy before, (4, 40, 14) with BRKB: 40.9%, 35.2%; the defaults before, with SOXX: 44.3%, 42.9%). One step off: fast 3 33.0%, slow 98 42.0% or 100 41.8%, slow 90 40.4% (37.4%), signal 3 33.9%; SOXX outside 42.7% (52.2%), cash 27.6%, QQQ 34.0% (52.9%); two days per switch 30.1% (32.7%). $100K once: 2010–17 43.3% a year, 2018–25 41.3%, 2026 to 30 November +28%; 987 trades in 16 years, TQQQ on 46% of closes, BRKB on 54% (buy & hold BRKB 13.6% a year). Before that, from the evening of 27 November 2026, the MACD was (4, 40, 14), your choice (it was the usual 12, 26, 9): with $80K and $3K a month, Q1 2010 to Q4 2025, 44.3% a year, max drawdown 42.9% (34.7% and 43.5% at 12, 26, 9); $100K once 43.1% (33.9%), max drawdown 42.9%, 27 December 2021 to 1 July 2022 (43.6%); 2010–17 36.6% (29.0%), 2018–25 49.8% (39.0%); 352 trades (288), in TQQQ on 1,864 of 4,025 closes (1,714). January to 25 November 2026 +31.2% against +32.2%, in SOXX now either way. Before that, the same day, the defaults became your pick on the map of 2010–2025: SOXX outside the signal, a switch at one close (were cash, two days). With $80K and $3K a month 34.6% a year, max drawdown 43.5% (before: 21.3%, 29.8%); SOXX over two days 29.4% (48.6%). 2026 to date +32% ($100K once; +45% before). At the settings before: Q1 2010 to Q4 2025, cash at 4% a year: 20.9% a year (max drawdown 38%, worst 12 months −36%) against 40.0% (82%) for buy & hold TQQQ. In TQQQ on 43% of days: 144 trades, 47% up, TQQQ +2.3% a trade. 2010–17 15.8%, 2018–25 26.2%. January to 19 November 2026: up 45.0% against −6.5%.' },
  // #73 (the user, 2026-11-24, on that day's study of #72 and the fits' overextended line in one account: "I like
  // this, put it in a separate strategy"); defaults since 2026-11-26 the user's pick on the map ("set this as default for this
  // strategy"). Numbers: this app's backtest, $100K lump sum, Q1 2010 to Q4 2025, then 2026 to 25 November.
  { n: 73, name: '10-25 - Late-week + overextended', formerNames: ['Late-week + overextended SQQQ'], tag: 'short', runnable: true,
    rules: 'Holds TQQQ, and cash when TQQQ runs far above its median or in weak late weeks.\nBased on: the late-week routine of Min - late-week TQQQ, with one more rule.\nOverextended: hold cash while TQQQ closes more than 54% above the median of its last 242 closes, today’s included. Back to TQQQ at the first close that does not.\nDown week: when TQQQ’s Wednesday close is under the median of the 32 closes before it, or less than 1.5% over it, hold cash from that close to Monday’s, with the weekend check.\nRSI skip: the week is skipped when QQQ’s RSI over 11 days is at 41.5 or under at that close.\nLagging fund: a skipped week is still taken for one day when SPY’s return over 80 days trails QQQ’s at all.\n\nAs settings: every setting of Min. For the line, on or off, the fund read, the level, the median’s length, and what is held over it. On Min’s own days out, the fund Min holds in between comes first.',
    here: '—',
    reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Fourteen settings moved (the ones before in brackets): TQQQ held (SOXL) and cash in between (SOXS); the down trend read on TQQQ (QLD), under its 32-day median (26) or less than 1.5% over it (1% or more under it); the RSI over 11 days (10); the lagging rule on SPY (QID) against QQQ (GLD) over 80 days (105) by more than 0% (15%); the line on TQQQ (SPXL) at 54% (67%) over its 242-day median (390), cash over it (SOXS). Your map: 118.0% a year (263.9% before), max drawdown 39.6% (56.0%); with one setting 10% off, at worst 97.4% and 51.1%. These are the years it was fitted on, so they are no test of it.' },
  // "84-25 - Late-week + overextended" is gone since 18 December 2026 (the user: "set this as defult, remove other
  // variations if there are any"); "10-25 - Min - late-week SQQQ" (#72) and "84-25 - Min - late-week SQQQ" (#78) the same
  // day (the user, on #134: "remove all similar variations of it").
  // #134: the user's copy of #78 at their pick on the map of Q1 2010 to Q4 2025 (1 December 2026: "set this as new
  // strategy, call it min-late week soxs"), renamed 18 December 2026 ("change name it to say late week tqqq").
  // Numbers: this app's backtest; 2010 to 2025 from the close of 31 December 2009.
  { n: 134, name: 'Min - late-week TQQQ', formerNames: ['Min - late-week SOXS'], tag: 'short', runnable: true,
    hidden: true,   // the user, 2026-12-21: "and also remove min late week tqqq": 10-25 - Late-week + overextended is this one plus the overextended rule; off the catalog, kept in the list so saved copies and share links still resolve
    rules: minLateWeekRules({ fund: 'TQQQ', trendFund: 'TQQQ', trendDays: 30, trendUnder: -1.5, park: 'cash', rsiFund: 'QQQ', rsiDays: 10, rsiLevel: 41.5,
       lagFund: 'SPY', lagDays: 245, lagVs: 'QQQ', lagBy: 8.8, lagHold: 'day' }),
    here: '—',
    reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out; renamed the same day (was Min - late-week SOXS). Six settings moved (the ones before in brackets): cash in the days out (SOXS); the RSI read on QQQ (TQQQ) at 41.5 (40.5); the lagging rule over 245 days (5) against QQQ (BRKB) by more than 8.8% (1.5%). Your map: 98.1% a year (98.0% before), max drawdown 46.2% (46.2%); with one setting 10% off, at worst 79.0% and 56.6%. These are the years it was fitted on, so they are no test of it. Before that, the defaults were your pick on the map of Q1 2010 to Q4 2025, on 3 December 2026, run at 0.1% a trade; the figures here are at the library’s 0.02%. Thirteen moved (the ones before in brackets): TQQQ held (SOXL), the down trend and the RSI read on it (SOXL), under the 30-day median or less than 1.5% over it (8% or more under the 34-day average), with the weekend check (none); the RSI over 10 days (15) at 40.5 (44); the lagging rule on SPY (SOXL) against BRKB (TQQQ) over 5 days (7), for one day (to the weekend). That makes it 10-25 - Min - late-week SQQQ with SOXS in place of SQQQ, the RSI on TQQQ at 40.5 (QQQ at 41.5) and the lag on SPY against BRKB over 5 days (SPXL against QLD over 2). Your map, $100K once at 0.1% a trade: 173.7% a year (121.6%), max drawdown 48.0% (69.8%). These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 188.1% a year (128.6%), max drawdown 47.0%, 6 August to 31 October 2024 (69.7%); 2010–17 163.6% (71.0%), 2018–25 214.7% (205.4%); 10-25 - Min - late-week SQQQ 170.4%, 41.2%. January to 2 December 2026: up 154.7% against 1,388.6% before, 191.1% for 10-25 - Min - late-week SQQQ and −0.3% for TQQQ. Since 2010 it holds TQQQ on 3,470 of 4,025 closes and SOXS on 555; 511 trades (312). Before that: your request (1 December 2026): your copy of 84-25 - Min - late-week SQQQ after a pick on the map of Q1 2010 to Q4 2025, as a strategy of its own. Your map, with $80K and $3K a month: 134.7% a year, max drawdown 69.7% (before the pick 61.7%, 73.7%); here 133.8%, 69.7%. With one setting 10% off, at worst 84.1% and 79.2%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 128.6% a year, max drawdown 69.7%, 12 to 19 March 2020 (10-25 - Min - late-week SQQQ: 170.4%, 41.2%); 2010–17 71.0% (56.9%), 2018–25 205.4% (69.7%). January to 30 November 2026: up 1,300%, max drawdown 72.0%, 27 July to 14 October (10-25 - Min - late-week SQQQ: up 180.6%); SOXL went from $42.00 to $300.57 and back to $39.60. Before 2010 (prices reconstructed): $100K at the start of 2000 is $10 at the end of 2009, as SOXL falls almost to zero. Since 2010 it holds SOXL on 3,875 of 4,254 closes and SOXS on 379; 354 switches.' },
  // #79: #41 at the user's pick on the map of Q1 1984 to Q4 2025 (28 November 2026: "let's set this as default in new
  // strategy and start it with 84-25"). Numbers: this app's backtest; 1984 to 2025 from the close of 30 December 1983.
  { n: 79, name: '84-25 - Min - Overextension + crash exit', tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, with PSQ when TQQQ runs far above its median and cash in a slide.\nOverextended: when TQQQ closes 54.5% above its 238-day median, switch to PSQ. Back to TQQQ on the first close under that line.\nCrash exit: at the first close of TQQQ 4.5% under its 175-day median, while that median rises less than 48% a year over the last 3 months, sell to cash.\nBuy back: TQQQ, once the price recovers above that level.\nChecked: daily.\nSwitch: sell and buy at the same close.\n\nAs settings: every setting of 10-25 - Min - Overextension + crash exit.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Six settings moved (the ones before in brackets): the crash exit on the 175-day median (90-day moving average), 4.5% under it (7%), into cash (GLD), while it rises less than 48% a year (87%), at the first close under it (4 in a row). Your map, $100K once at 0.1% a trade: 40.1% a year (41.8%), max drawdown 58.6% (62.9%); with one setting 10% off, at worst 32.0% and 78.9%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 42.1% a year (44.5%), max drawdown 58.2%, 31 October 2007 to 7 April 2009 (62.9%). Q1 2010 to Q4 2025: 56.9% (57.8%), max drawdown 54.2%, 22 July to 12 December 2011 (62.9%); 2010–17 39.0% (45.8%), 2018–25 77.0% (70.7%). January to 2 December 2026: up 52.4% against 47.5% before and −0.3% for TQQQ. Before that: Your request (28 November 2026): your copy of 10-25 - Min - Overextension + crash exit after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Ten settings moved from 10-25 - Min - Overextension + crash exit (its values in brackets): the median over 238 closes (250), out over 54.5% (55%) into PSQ (SQQQ); the crash exit read on a 90-day moving average (the main median) at 7% under it (28%), into GLD (cash), while that average rises less than 87% a year (20%) and after 4 closes in a row under it (10); a switch at one close (over two days). Your map, with $80K and $3K a month: 45.8% a year, max drawdown 62.9% (before: 34.8%, 92.3%); here 45.7% and 62.9% (34.7%, 92.3%). With one setting 10% off, at worst 38.5% and 76.1% on your map. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025 (prices before 2010 reconstructed): 44.5% a year, max drawdown 62.9%, 24 February to 20 March 2020, worst 12 months −59% (10-25 - Min - Overextension + crash exit: 32.8%, 92.4%); 1984–99 51.7% (17.4%), 2000–09 16.1% (−2.5%), 2010–17 45.8% (65.2%), 2018–25 70.7% (101.6%). Q1 2010 to Q4 2025: 57.8% a year, max drawdown 62.9% (82.5%, 60.2%). January to 27 November 2026: up 47.1% against 59.6% and −6.8% for TQQQ. Since 1984 it holds TQQQ on 6,781 of 10,584 closes, GLD on 2,456 and PSQ on 1,347; 494 trades.' },
  // #81 and #83: #44 and #45 at the user's picks on the map of Q1 1984 to Q4 2025 (28 November 2026: "set these defaults
  // for three new strategies, but start with 84-25 like with others"). Numbers: this app's backtest; 1984 to 2025 from
  // the close of 30 December 1983.
  { n: 81, name: '84-25 - NFCI, overextend, crash', tag: 'picked', runnable: true,
    rules:  nfciVetoRules({ asset: 'TQQQ', stat: 'median', window: 341, overPct: 73.5, park: 'PSQ', crashStat: 'sma', crashWindow: 208, exitPct: -25, crashAsset: 'QID', slopeGate: 48, belowGate: 74, nfciTh: 0.26, splitDays: false }),
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Four settings moved (the ones before in brackets): the median over 341 closes (340), out over 73.5% (74.5%); the crash exit on the 208-day moving average (210), while it rises less than 48% a year (37%). Your map, $100K once at 0.1% a trade: 56.1% a year (55.6%), max drawdown 64.1% (64.1%); with one setting 10% off, at worst 45.6% and 84.8%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 57.7% a year (57.3%), max drawdown 64.1%, 16 July to 23 August 1990 (the same). Q1 2010 to Q4 2025: 57.7% (60.0%), max drawdown 62.9% (the same); 2010–17 54.1% (52.5%), 2018–25 61.3% (67.7%). January to 2 December 2026: up 32.5% against 24.6% before and −0.3% for TQQQ. Before that: Your request (28 November 2026): your copy of 10-25 - NFCI, overextend, crash after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Nine settings moved from 10-25 - NFCI, overextend, crash (its values in brackets): the median over 340 closes (251), out over 74.5% (55.5%) into PSQ (SOXS); the crash exit at 25% under the 210-day moving average (6% over it), into QID (SOXX), while that average rises less than 37% a year (96%) and after 74 closes in a row under it (2); the credit veto at 0.26 (0.3); a switch at one close (over two days). Your map, with $80K and $3K a month: 57.9% a year, max drawdown 64.0% (before: 29.8%, 98.0%); here 57.9% and 64.0% (29.5%, 98.1%). With one setting 10% off, at worst 48.4% and 84.3% on your map. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025 (prices before 2010 reconstructed): 57.3% a year, max drawdown 64.1%, 16 July to 23 August 1990, worst 12 months −60% (10-25 - NFCI, overextend, crash: 22.6%, 99.4%); 1984–99 53.3% (7.4%), 2000–09 59.4% (−27.2%), 2010–17 52.5% (69.0%), 2018–25 67.7% (122.3%). Q1 2010 to Q4 2025: 60.0% a year, max drawdown 62.9%, 24 February to 20 March 2020 (93.8%, 54.5%). January to 27 November 2026: up 16.4% against 67.2% and −6.8% for TQQQ. Since 1984 it holds TQQQ on 7,533 of 10,584 closes, PSQ on 1,202, QID on 946 and cash on 903; 281 trades. The crash exit moved into QID 10 times, the last on 4 May 2022; the credit rule sold 9 times, April 1984 to November 2007.' },
  { n: 83, name: '84-25 - Stretch buy-back', tag: 'picked', runnable: true,
    rules:  buyBackTurnRules({ window: 243, overPct: 54.4, park: 'cash', exitPct: 9.8, confirmDays: 9, dipReentry: 58, bbPct: -32.9, sliceStop: 7, sliceCap: 2, crashAsset: 'GLD', twoDays: true }),
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Six settings moved (the ones before in brackets): out over 54.4% (54.5%) into cash (PSQ); the sell line 9.8% over the median (10%); a correction’s re-entry line 58% of the way down (51%); the buy-back line 32.9% under (33%); a switch over two days (one close). Your map, $100K once at 0.1% a trade: 53.0% a year (52.4%), max drawdown 52.1% (56.2%); with one setting 10% off, at worst 29.4% and 82.0%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 55.2% a year (55.3%), max drawdown 51.9%, 21 February to 20 March 2020 (55.8%). Q1 2010 to Q4 2025: 77.6% (89.2%), max drawdown 51.9% (45.3%); 2010–17 57.6% (64.7%), 2018–25 100.2% (117.4%). January to 2 December 2026: up 40.5% against 108.5% before and −0.3% for TQQQ. Before that: Your request (28 November 2026): your copy of 10-25 - Stretch buy-back after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Eight settings moved from 10-25 - Stretch buy-back (its values in brackets): the median over 243 closes (234), out over 54.5% (53.5%) into PSQ (SOXS); the sell line 10% above the median (3% below it), 9 closes to buy back (35), a correction’s re-entry line 51% of the way down to its low (97%); the buy-back line 33% below the median (34%), its slice sold 7% under its price (6.5%). Your map, with $80K and $3K a month: 57.0% a year, max drawdown 52.6% (before: 37.9%, 96.1%); here 56.9% and 52.8% (37.5%, 96.2%). Neither the start day nor the day the $3K comes in moves the drawdown to the map’s. With one setting 10% off, at worst 32.9% and 78.8% on your map. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025 (prices before 2010 reconstructed): 55.3% a year, max drawdown 55.8%, 5 October 1987 to 21 November 1988, worst 12 months −52% (10-25 - Stretch buy-back: 28.3%, 98.8%); 1984–99 41.7% (−7.0%), 2000–09 31.1% (−10.5%), 2010–17 64.7% (87.9%), 2018–25 117.4% (161.3%). Q1 2010 to Q4 2025: 89.2% a year, max drawdown 45.3%, 24 February to 20 March 2020 (121.6%, 45.3%). January to 27 November 2026: up 94.9% against 30.4% and −6.8% for TQQQ. Since 1984 it holds TQQQ on 6,302 of 10,584 closes, GLD on 2,903 and PSQ on 1,379; 503 trades.' },
  { n: 108, name: '84-25 - Bare Distance from the high', tag: 'picked', runnable: true,
    rules: 'Holds BRKB while BRKB is within 24.5% of its highest close of the last 150 days.\nSell: BRKB closes more than 24.5% under that high. The money goes to SOXL.\nBack to BRKB: BRKB closes within 15.5% of that high again.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Six settings moved (the ones before in brackets): BRKB held (TQQQ) and read (SOXL), out more than 24.5% (39%) under the high of the last 150 days (90), back within 15.5% (19%), SOXL while out (GLD). Your map, $100K once at 0.1% a trade: 31.9% a year (30.9%), max drawdown 54.2% (58.6%); with one setting 10% off, at worst 25.3% and 78.0%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 32.1% a year (31.3%), max drawdown 54.2%, 6 January to 2 March 2009 (58.1%). Q1 2010 to Q4 2025: 22.2% (33.8%), max drawdown 43.8% (the same); 2010–17 14.8% (37.5%), 2018–25 30.1% (30.3%). January to 2 December 2026: up 14.6% against −4.3% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare Distance from the high after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Five settings moved (Bare Distance from the high’s in brackets): SOXL’s close (TQQQ’s), out more than 39% (2.5%) under the high of the last 90 days (2), back within 19% (0%), GLD while out (SOXL). Your map, with $80K and $3K a month on 1984 to 2025: 33.0% a year, max drawdown 54.0% (26.1%, 99.5%); here 32.8% and 54.4% (25.9%, 99.5%). With one setting 10% off, at worst 28.7% and 73.8% on your map. $100K once: 1984 to 2025 31.3% a year, max drawdown 58.1%; Q1 2010 to Q4 2025 33.8% (max drawdown 43.8%) against 72.7% (59.5%) for Bare Distance from the high; January to 27 November 2026 −4.6% against +131.9%. Since 1984 it holds TQQQ on 6,760 of 10,584 closes, GLD on 3,736 and cash on 88 between switches.' },
  { n: 109, name: '84-25 - Bare Four-way rotation', tag: 'picked', runnable: true,
    rules: 'Each month’s last close, holds a fund picked by which of QLD, SOXL, QLD and TQQQ is up most over the last 168 days.\nHolds: TQQQ while QLD leads, BRKB while SOXL leads, SOXX while QLD leads, BRKB while TQQQ leads. QLD is read twice: on a tie the first slot leads, so SOXX is never held.\nWeak leader: PSQ when even the leader is down 24% or more.\nSwitch: sell and buy at the same close.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Eleven settings moved (the ones before in brackets): returns over 168 days (210); QLD (SSO), SOXL (SPY), QLD and TQQQ (QQQ) compared, SOXL’s slot holding BRKB (PSQ) and TQQQ’s BRKB (SPXL); the leader up more than −24% (−18.5%), else PSQ (SOXX); checked at each month’s last close (week’s); a switch at one close (two days). QLD is read in two slots and the first wins a tie, so the second slot’s SOXX is never held. Your map, $100K once at 0.1% a trade: 37.8% a year (36.9%), max drawdown 49.0% (51.7%); with one setting 10% off, at worst 26.6% and 73.9%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 38.3% a year (38.3%), max drawdown 48.7%, 29 March 2022 to 25 April 2023 (51.6%). Q1 2010 to Q4 2025: 28.6% (32.1%), max drawdown 48.7% (51.2%); 2010–17 24.5% (35.0%), 2018–25 32.9% (29.3%). January to 2 December 2026: up 14.6% against 16.3% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare Four-way rotation after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Ten settings moved (Bare Four-way rotation’s in brackets): returns over 210 days (480); SSO, SPY, QLD and QQQ compared (SOXX, SSO, GLD, QQQ), holding TQQQ, PSQ, SOXX and SPXL while each leads (TQQQ, PSQ, SOXL, SQQQ); the leader up more than −18.5% (17%), else SOXX (SOXL); checked at each week’s last close (every close); a switch over two days (one close). Your map, with $80K and $3K a month on 1984 to 2025: 39.3% a year, max drawdown 51.6% (30.0%, 99.8%); here 39.2% and 51.6% (29.7%, 99.8%). With one setting 10% off, at worst 24.3% and 85.6% on your map. $100K once: 1984 to 2025 38.3% a year, max drawdown 51.6%; Q1 2010 to Q4 2025 32.1% (max drawdown 51.2%) against 90.3% (61.0%) for Bare Four-way rotation; January to 27 November 2026 +19.0% against +133.1%. Since 1984 it holds SOXX on 5,786 of 10,584 closes, TQQQ on 2,136, PSQ on 1,601, SPXL on 788 and cash on 273 between switches.' },
  { n: 110, name: '84-25 - Bare IBS', tag: 'picked', runnable: true,
    rules: 'Buys SOXL when SPY closes near its daily low, and BRKB when near its high.\nBuy SOXL: SPY closes in the bottom 0.24 of its day’s range, an IBS under 0.24.\nSell: SPY closes above 0.544 of its range, into BRKB.\nSwitch: sell at one close, buy at the next.\nData: needs SPY’s highs and lows, which start in January 1993. Before them it holds BRKB.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. One setting moved: BRKB between trades (GLD). Your map, $100K once at 0.1% a trade: 33.8% a year (25.8%), max drawdown 53.2% (55.1%); with one setting 10% off, at worst 29.9% and 67.1%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 43.7% a year (35.1%), max drawdown 51.6%, 12 November 1999 to 14 April 2000 (53.1%). Q1 2010 to Q4 2025: 37.7% (47.3%), max drawdown 47.7% (44.6%); 2010–17 32.0% (41.9%), 2018–25 44.8% (54.3%). January to 2 December 2026: down 16.8% against 41.3% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare IBS after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own, and its sell level from your next run of that map the same day. Four settings moved (Bare IBS’s in brackets): SPY’s day range (QQQ’s), buy under 0.24 (0.208), sell over 0.544 (0.8), a switch over two days (one close). Your map, with $80K and $3K a month on 1984 to 2025: 39.2% a year, max drawdown 53.0% (38.5% at a sell level of 0.54); here 39.0% and 53.0% (33.3%, 95.7% at Bare IBS’s). With one setting 10% off, at worst 35.0% and 64.5% on your map. SPY’s highs and lows start on 29 January 1993, so it holds GLD until then; its first SOXL buy is on 16 February 1993. $100K once: 1984 to 2025 35.1% a year, max drawdown 53.1%; Q1 2010 to Q4 2025 47.3% (max drawdown 44.6%) against 86.9% (61.7%) for Bare IBS; January to 27 November 2026 −41.5% against −10.5%. Since 1984 it holds GLD on 7,428 of 10,584 closes, SOXL on 1,284 and cash on 1,872 between switches.' },
  { n: 113, name: '84-25 - Bare Run-up switch', formerNames: ['84-25 - Bare SOXL, out after SPY run-ups'], tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, and SQQQ when SPY is far above all its past closes or above none of them.\nChecked at every close: SPY today against its closes 130, 147, 165, 182, 200, 217, 235 and 252 trading days back.\nMore than 20% above all 8: SQQQ.\nAbove some: TQQQ.\nAbove none: SQQQ for up to 2 closes after each switch into it, then cash until the next switch.\nSwitch: sell at one close, buy at the next.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Eight settings moved (the ones before in brackets): SPY (SSO) against 8 past closes (4) from 130 trading days back (140) to 252; more than 20% (27.5%) above all of them: SQQQ (QID); above none: SQQQ (GLD) for up to 2 closes after each switch into it, then cash (as long as the rule says so); a switch over two days (one close). Your map, $100K once at 0.1% a trade: 35.9% a year (34.9%), max drawdown 41.7% (57.8%); with one setting 10% off, at worst 15.3% and 81.4%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 38.1% a year (38.2%), max drawdown 41.7%, 3 November 1995 to 15 January 1996 (54.2%). Q1 2010 to Q4 2025: 26.2% (31.2%), max drawdown 35.4% (51.6%); 2010–17 13.0% (38.3%), 2018–25 40.8% (24.4%). January to 2 December 2026: up 35.4% against 17.1% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare SOXL, out after SPY run-ups after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Eight settings moved from its settings that morning (in brackets): SSO’s close (SPY’s) against 4 past closes (2), 140 (200) to 252 (550) trading days back, more than 27.5% (30%); QID when above all (SOXS), TQQQ when above some (cash), GLD when above none (SOXL). Your map, with $80K and $3K a month on 1984 to 2025: 41.3% a year, max drawdown 51.6% (25.9%, 100.0%); here 41.0% and 51.6%. With one setting 10% off, at worst 26.1% and 72.4% on your map. $100K once: 1984 to 2025 38.2% a year, max drawdown 54.2%; Q1 2010 to Q4 2025 31.2% (max drawdown 51.6%) against 88.4% (64.0%) for Bare Run-up switch at its pick on 2010–2025; January to 27 November 2026 +16.8% against −6.8%. Since 1984 it holds GLD on 5,369 of 10,584 closes, TQQQ on 3,841 and QID on 1,374.' });
// #127 and #128: Bare Williams %R dip and Bare Down-trend late week at the user's picks on the map of Q1 1984 to Q4 2025
// (29 November 2026: "let's add those two finished strategies as 84-25 - bare ... their names as new strategies").
// Numbers: this app's backtest; 1984 to 2025 from the close of 30 December 1983.
STRATEGY_LIBRARY.push(...[
  { n: 127, name: '84-25 - Bare Williams %R dip', tag: 'picked', runnable: true,
    rules: 'Holds BRKB, and SOXL from a close with SPY’s 10-day Williams %R under −93, until it recovers.\nBuy SOXL: SPY closes near the bottom of its 10-day range, a %R under −93.\nBack to BRKB: a %R over −80 or a close over the day before’s high.\nSwitch: sell and buy at the same close.\nData: needs SPY’s highs and lows, which start in January 1993. Before them it holds BRKB.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. One setting moved: BRKB between trades (GLD). Your map, $100K once at 0.1% a trade: 45.5% a year (35.4%), max drawdown 43.6% (39.5%); with one setting 10% off, at worst 27.2% and 61.9%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 49.3% a year (38.9%), max drawdown 43.2%, 19 June to 31 August 1998 (39.3%). Q1 2010 to Q4 2025: 31.4% (32.6%), max drawdown 42.2% (37.0%); 2010–17 19.3% (13.9%), 2018–25 44.6% (54.4%). January to 2 December 2026: up 148.2% against 66.9% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare Williams %R dip after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Six settings moved (Bare Williams %R dip’s in brackets): SPY’s %R (QQQ’s) over 10 days (15), buy under −93 (−51), sell over −80 (−75), GLD between trades (TQQQ), a switch at one close (over two days); SOXL held and the close over the day before’s high as they were. Your map, with $80K and $3K a month on 1984 to 2025: 43.2% a year, max drawdown 39.3% (35.8%, 99.5%); here 42.9% and 39.3% (35.6%, 99.5%). With one setting 10% off, at worst 20.2% and 61.9% on your map. These are the years it was fitted on, so they are no test of it. SPY’s highs and lows start on 29 January 1993, so it holds GLD until then; its first SOXL buy is on 16 February 1993. $100K once: 1984 to 2025 38.9% a year, max drawdown 39.3%, 25 July to 30 August 2000; Q1 2010 to Q4 2025 32.6% (max drawdown 37.0%) against 92.7% (56.1%) for Bare Williams %R dip; January to 27 November 2026 +66.4% against +30.5%. Since 1984 it holds GLD on 9,912 of 10,584 closes and SOXL on 672; 678 trades.' },
  { n: 128, name: '84-25 - Bare Down-trend late week', tag: 'picked', runnable: true,
    rules: 'Holds BRKB, and QID for Monday sessions after QLD closed under its 3-day median.\nOut on: the Monday session after a Friday close of QLD under the median of its last 3 closes.\nSwitch: sell and buy at the same close.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Five settings moved (the ones before in brackets): BRKB held (QLD); out on Mondays (Fridays and Mondays); after QLD (SOXL) closed under its 3-day (2-day) median (average); QID while out as before. Your map, $100K once at 0.1% a trade: 21.4% a year (32.9%), max drawdown 43.9% (84.0%): much less return for a much smaller fall; with one setting 10% off, at worst 16.9% and 58.2%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 27.6% a year (49.1%), max drawdown 40.6%, 4 November 1999 to 24 July 2000 (81.7%). Q1 2010 to Q4 2025: 13.2% (26.3%), max drawdown 34.9% (63.8%); 2010–17 9.5% (24.3%), 2018–25 17.0% (28.3%). January to 2 December 2026: down 18.2% against up 38.2% before and −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare Down-trend late week after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Four settings moved (Bare Down-trend late week’s in brackets): QLD held (SOXL), QID while out (SOXS), Friday and Monday (Wednesday to Friday), read on SOXL (QID) against its 2-day average as before. So it holds QLD, and QID on a Friday or a Monday after a day SOXL fell. Your map, with $80K and $3K a month on 1984 to 2025: 48.7% a year, max drawdown 81.7% (29.0%, 99.7%); here 48.8% and 81.7% (28.7%, 99.7%). With one setting 10% off, at worst 38.2% and 95.5% on your map. These are the years it was fitted on, so they are no test of it. $100K once: 1984 to 2025 49.1% a year, max drawdown 81.7%, 3 January 2000 to 2 January 2001; Q1 2010 to Q4 2025 26.3% (max drawdown 63.8%) against 85.4% (83.5%) for Bare Down-trend late week; January to 27 November 2026 +32.1% against +88.8%. Since 1984 it holds QLD on 8,582 of 10,584 closes and QID on 2,002; 3,031 trades. SOXL before 1994 is rebuilt from a stand-in for its index.' },
  // #129-#131 (the same night: "set new 84-25 strategy with this", "also set these two for 84-25 version").
  { n: 129, name: '84-25 - Bare floor', tag: 'picked', runnable: true,
    rules: 'Holds TQQQ, and PSQ when TQQQ’s lead over QQQ falls more than 30% behind.\nLead: how far TQQQ has outgrown QQQ since their average price 0.5 to 1.5 years ago.\nFloor: the lead falls under −30%, switch to PSQ.\nBack to TQQQ: after 12 closes in a row with the lead at −69% or more, so at these settings 12 closes later.\nOr: within 20 days of the break, after 2 closes in a row at −29% or more.\nSwitch: sell and buy at the same close.',
    here: '—',
    reported: 'Your request (29 November 2026): Bare floor after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Eight settings moved (Bare floor’s in brackets): the start price averaged over ±127 days (51), the floor at −30% (5%), back within 20 days of a break after 2 closes in a row (4) 1 point over the floor (2), after that 12 closes in a row (4) at −69% (−66%), PSQ after the break (SOXL), a switch at one close (over two days). Your map, with $80K and $3K a month on 1984 to 2025: 37.7% a year, max drawdown 80.2% (29.0%, 100.0%); here 37.6% and 80.2% (28.7%, 100.0%). With one setting 10% off, at worst 30.1% and 81.8% on your map. These are the years it was fitted on, so they are no test of it. $100K once: 1984 to 2025 36.7% a year, max drawdown 80.2%, 27 March to 23 May 2000; Q1 2010 to Q4 2025 43.8% (max drawdown 72.6%) against 91.5% (59.2%) for Bare floor; January to 27 November 2026 −6.8% against −54.8%. Since 1984 it holds TQQQ on 8,811 of 10,584 closes and PSQ on 1,773; 182 trades.' },
  { n: 130, name: '84-25 - Bare Steady climb', tag: 'picked', runnable: true,
    rules: 'Holds GLD, and TQQQ for 10 sessions after SQQQ moved between −0.3% and +8% over 5 days with its 2-day RSI between 77 and 92.\nSQQQ is the short QQQ fund: a small rise of it with a high RSI is a mild QQQ pullback.\nHeld: 10 sessions; another such close in that time extends it.\nSwitch: between two funds, sell at one close and buy at the next.',
    here: '—',
    reported: 'Since 3 December 2026 the defaults are your next pick on the map of 1984–2025, run at 0.1% a trade; the figures here are at the library’s 0.02%. Two settings moved: SQQQ’s move over the 5 days from −0.3% (−0.5%) to 8% (7.5%). Your map, $100K once at 0.1% a trade: 44.5% a year (43.3%), max drawdown 55.5% (60.5%); with one setting 10% off, at worst 16.4% and 91.7%. These are the years it was fitted on, so they are no test of it. $100K once, 1984 to 2025: 48.6% a year (47.3%), max drawdown 55.0%, 9 October 1997 to 9 January 1998 (57.5%). Q1 2010 to Q4 2025: 45.9% (44.2%), max drawdown 49.6% (50.6%); 2010–17 28.4% (26.2%), 2018–25 65.7% (64.8%). January to 2 December 2026: down 31.2%, as before, against −0.3% for TQQQ. Before that: Your request (29 November 2026): Bare Steady climb after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Eleven settings moved (Bare Steady climb’s in brackets): TQQQ for the trades (SOXS) for 10 sessions (8) after SQQQ (SOXL) moved over 5 days (8) by −0.5% (13.5%) to 7.5% (16%) with its 2-day RSI (5-day) from 77 (55) to 92 (72), GLD between trades (SOXL), a switch over two days (at one close). So it holds gold, and TQQQ for about two weeks after a mild QQQ pullback. Your map, with $80K and $3K a month on 1984 to 2025: 49.7% a year, max drawdown 51.9% (38.1%, 100.0%); here 49.5% and 52.3% (37.7%, 100.0%). With one setting 10% off, at worst 19.2% and 88.1% on your map. These are the years it was fitted on, so they are no test of it. $100K once: 1984 to 2025 47.3% a year, max drawdown 57.5%, 18 July 1988 to 27 September 1990; Q1 2010 to Q4 2025 44.2% (max drawdown 50.6%) against 134.5% (72.5%) for Bare Steady climb; January to 27 November 2026 −36.7% against +432.8%. Since 1984 it holds TQQQ on 5,133 of 10,584 closes, GLD on 4,733 and cash on 718; 1,436 trades.' },
  { n: 131, name: '84-25 - Bare Pullback in an up trend', tag: 'picked', runnable: true,
    rules: 'Holds QLD, and GLD for 3 sessions after PSQ closes under its lowest close of the 2 before it while over its 60-day average.\nPSQ is the short QQQ fund: that is a QQQ up day while QQQ is in a down trend.\nHeld: 3 sessions; another such close in that time extends it.\nSwitch: sell and buy at the same close.',
    here: '—',
    reported: 'Your request (29 November 2026): Bare test - Pullback in an up trend after a pick on the map of Q1 1984 to Q4 2025, as a strategy of its own. Seven settings moved (its settings that day in brackets): GLD for the trades (TQQQ) for 3 sessions (5) after PSQ (QQQ) closed under its lowest close of the 2 (3) before it while over its 60-day average (200-day), QLD between trades (cash), a switch at one close (over two days). So it holds QLD, and gold for three sessions after a QQQ up day in a QQQ down trend. Your map, with $80K and $3K a month on 1984 to 2025: 31.9% a year, max drawdown 56.8% (21.0%, 80.4%); here 31.7% and 56.8% (20.7%, 80.5%). With one setting 10% off, at worst 24.2% and 74.9% on your map. These are the years it was fitted on, so they are no test of it. $100K once: 1984 to 2025 27.7% a year, max drawdown 71.4%, 3 April 1987 to 29 October 1990; Q1 2010 to Q4 2025 32.9% (max drawdown 40.2%) against 30.8% (68.7%) for Bare test - Pullback in an up trend as it was that day (Bare Pullback in an up trend since your pick on 2010–2025); January to 27 November 2026 +7.3% against −18.7%. Since 1984 it holds QLD on 8,483 of 10,584 closes and GLD on 2,101; 793 trades.' },
]);

// #84-#107 "Bare test - …": the building blocks of the sheet "TQQQ strategy building blocks (200)" that the library
// had no form of (the picks in _raw/bare-strategy-candidates.md), each at its textbook settings (the user, 28 November
// 2026: "lets implement all of them, first call them bare test, then i will try to find optimized values for them in
// 2010-2025 range and set them as defaults. I want whatever can be variable to be variable"). Every fund, window,
// level and choice in a rule is a setting (js/strategy-library-code.js, the Bare test section). Numbers: this app's
// backtest, Q1 2010 to Q4 2025, $100K once, then 2026 to 27 November; buy & hold TQQQ made 40.0% a year with an 82%
// max drawdown on those years and −6.8% in 2026.
// One the user has fitted carries `pick`: its rules at the pick, its note, and the name without "test" (the user, the
// same day: "when I make my 2010-25 optimization you can then remove test names"); the old name stays as a former name
// so saved copies still resolve.
const BARE_TEST_SWITCH = 'A switch between two funds sells at one close and buys at the next.';
// `was`: the names the entry had before renames, its textbook name first, so saved copies under "Bare test - <first>" or
// "<pickPrefix><any>" still resolve.
// `intro` in place of `row` and `evidence`: a rule from this library's own studies (#115 on), not from the sheet.
// `hidden`: off the catalog, kept in the list so saved copies and share links still resolve.
// `through`: the last day of the 2026 figure, 27 November unless the card says otherwise.
// `pickPrefix`: what the name starts with once fitted, "Bare " unless the block gives another (#135-#145: "Bare - ").
// `switchNote`: how a switch between two funds is made at the defaults, the two-day switch unless the card says otherwise.
const bareTestCard = ({ n, name, was, rules, settings, row, evidence, intro, numbers: [cagr, dd, trades, held, y2026], source, pick, hidden, through = '27 November', pickPrefix = 'Bare ', switchNote = BARE_TEST_SWITCH }) => {
  const formerly = [].concat(was || []);
  return {
  n, name: (pick ? pickPrefix : 'Bare test - ') + name, ...(pick ? { formerNames: ['Bare test - ' + (formerly[0] || name)].concat(formerly.map(w => pickPrefix + w)) } : {}), tag: 'bare', runnable: true,
  ...(hidden ? { hidden: true } : {}),
  rules: (pick ? pick.rules : rules) + '\n\nAs settings: ' + settings + (pick ? '' : ' ' + switchNote),
  here: '—',
  reported: pick ? pick.reported : `${intro || `Bare test: row ${row} of the building-blocks sheet (28 November 2026), ${evidence} evidence there, at its textbook settings until you fit it on 2010–2025.`} Q1 2010 to Q4 2025, $100K once: ${cagr}% a year, max drawdown ${dd}%; ${held}, ${trades} trades. January to ${through} 2026: ${y2026}. ${source}`,
  };
};
STRATEGY_LIBRARY.push(...[
  // Renamed on 29 November 2026: its old name no longer said what it does at its defaults (the user: "check other
  // strategies where name does not make sense and rename accordingly"); the old one is kept for saved copies.
  { n: 84, name: 'Return switch', was: 'Time-series momentum', row: 28, evidence: 'strong', numbers: [30.9, 72.6, 46, 'in TQQQ on 91% of closes', '−6.8%'],
    rules: 'Hold TQQQ while QQQ’s return over the last 252 trading days is above 0%; cash otherwise. Checked daily.',
    settings: 'the fund held, the signal fund, the lookback (2 to 750 days), the level (−30% to +30%), the Fed rate over the lookback added to the level or not (the absolute momentum of the papers), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Moskowitz, Ooi and Pedersen 2012; the “beat cash” leg of Bare dual momentum, alone and daily.',
    pick: { rules: 'Holds QQQ while SPY’s return over the last 645 trading days is above 29.5%, and TQQQ otherwise.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick, four settings moved (the ones before in brackets): QQQ held (SQQQ) while SPY’s (BRKB’s) return over 645 days (38) is above 29.5% (5.9%); TQQQ otherwise, the Fed rate off and a switch over two days as before. So it holds QQQ after SPY has risen a lot, and TQQQ the rest of the time. Run here on 2010–2025, $10,000 once, 2% on cash and 0.1% a trade: 45.0% a year, max drawdown 49.8%, 10 to 20 March 2020 (74.4% and 69.9% before, with SQQQ and BRKB). 2010–17 38.4%, 2018–25 51.9%; 190 trades; QQQ on 2,556 of 4,025 closes, TQQQ on 1,374, cash on 95, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +8.9%, with a 19.9% fall from 6 October to 20 November, in QQQ on every close (TQQQ −1.7%, 52.6%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here: above 5.9% (6%), the rest as before. Your map at 0.1%: 74.6% a year, max drawdown 69.9% (72.3%, 69.9%); with one setting 10% off, at worst 57.2% and 69.9%. $100K once, Q1 2010 to Q4 2025: 78.2% a year (75.8%), max drawdown 69.9%, 19 February to 20 March 2020; 2010–17 47.9%, 2018–25 114.7%; 408 trades; TQQQ on 2,926 of 4,025 closes, SQQQ on 895, cash on 204. January to 1 December 2026: +70.2% (+63.1%). Before that the defaults were your third pick on the map of 2010–2025 (30 November 2026), with TQQQ frozen while out: SQQQ (GLD) while BRKB’s (SPY’s) return over 38 days (552) is above 6% (28%), the Fed rate off (added), TQQQ while out (SOXL), a switch over two days as before. Your map, with $80K and $3K a month: 83.9% a year, max drawdown 69.9% (your copy before, the second pick with TQQQ while out: 59.0%, 62.9%); here 83.0% and 69.9% (58.8%, 62.9%; the defaults before, with SOXL: 85.4%, 73.7%). On a cliff: 37 days 67.3%, 39 days 68.8%, 35 days 55.1%, 42 days 71.7%; above 5% 57.9%, above 7% 64.9%; one close per switch is not better. With one setting 10% off, at worst 63.9% and 69.9% on your map. Q1 2010 to Q4 2025, $100K once: 75.8% a year (81.1% before), max drawdown 69.9%; 2010–17 45.8%, 2018–25 111.9%; TQQQ on 73% of closes, SQQQ on 22%, cash on 5% between switches. 2026 to 30 November: +74.9%. Before 1980 BRKB is a stand-in with the S&P’s daily moves, so the years before then say nothing of this rule. The second pick (29 November 2026): 552 days (550), above 28% (30%) plus the Fed rate over those days (off), a switch over two days (one close). Your map, with $80K and $3K a month: 86.0% a year, max drawdown 73.7% (before: 80.0%, 73.7%); here 85.4% and 73.7% (79.5%, 73.7%). With one setting 10% off, at worst 58.0% and 80.5% on your map. Q1 2010 to Q4 2025, $100K once: 81.1% a year (76.3% before), max drawdown 73.7%, 21 February to 20 March 2020; 2010–17 58.6% (60.0%), 2018–25 106.6% (94.1%); in GLD on 2,020 of 4,025 closes, SOXL on 1,895 and cash on 110 between switches. January to 27 November 2026: up 43.4% against 14.4% before and −6.8% for TQQQ. The first pick (28 November 2026) moved six settings from the textbook ones in brackets: GLD held (TQQQ) while SPY’s (QQQ’s) return over 550 days (252) is above 30% (0%), SOXL while out (cash), a switch at one close (two days). These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed) it makes 17.8% a year with a 100% drawdown from January 2001 to November 2008 (19.1%, 91% before). What it holds now is gold while the S&P’s two-year return is high and SOXL otherwise; the textbook rule (row 28 of the building-blocks sheet, strong evidence there) read one fund’s own return.' } },
  // Renamed "Run-up switch" on 29 November 2026 (the user: "Can you just have general names for them").
  { n: 85, name: 'Run-up switch', was: ['Momentum vote', 'SOXL, out after SPY run-ups'], row: 30, evidence: 'moderate', numbers: [31.3, 69.9, 67, 'in TQQQ on 94% of closes', '−13.2%'],
    rules: 'Hold a share of the money in TQQQ equal to the share of 4 lookbacks (63, 126, 189 and 252 days) over which QQQ’s return is above 0%; the rest in cash. Counted, and the shares reset, at each month’s last close.',
    settings: 'the fund compared, how many past closes, the nearest and the farthest, the level, the fund the money goes into for each past close beaten, where the rest is, what it holds with some wins (equal parts, cash or a fund), how often it checks (every close, or each week’s or month’s last close), one trade per day, cash interest and trading cost.',
    source: 'A partial position by a vote; nothing else in the library holds a fraction by one.',
    pick: { rules: 'Holds TQQQ, QQQ or cash by how TQQQ’s close compares with its closes 7, 8, 10, 11 and 12 trading days back.\nChecked: at every close.\nNot down 8.9% or more against any of them: TQQQ.\nDown 8.9% or more against all of them: QQQ.\nIn between: cash.\nSwitch: sell and buy at the same close.',
      reported: 'The defaults are your pick on 18 December 2026, with ten funds left out, 2% on cash and 0.1% a trade. Seven settings moved (the ones before in brackets): TQQQ watched (SOXX) against 5 older closes (2) from 7 (294) to 12 (440) trading days back; a win at a change of more than −8.9% (21.2%); the rest in QQQ (SOXL); cash with some wins but not all (SQQQ). Your screenshot showed the settings, not the map’s numbers; the figures below are from before. Before that: Since 2 December 2026 the level is 21.2% (21.5%), your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here. Your map at 0.1%: 89.7% a year, max drawdown 64.0% (83.9%, 64.0%); with one setting 10% off, at worst 33.8% and 88.8%. $100K once, Q1 2010 to Q4 2025: 94.3% a year (88.4%), max drawdown 64.0%, 25 August to 14 October 2022; 2010–17 83.2% (71.7%), 2018–25 105.9% (106.8%); 237 trades; TQQQ on 2,062 of 4,025 closes, SQQQ on 1,036, SOXL on 927. January to 1 December 2026: +1.4% either way. On the reconstructed prices 1983–2009 −28.2% a year. From 29 November 2026 the defaults were your pick on the map of 2010–2025 (the earlier ones in brackets): SOXX’s close (SPY’s) against 294 (200) and 440 (550) trading days back, more than 21.5% (30%); TQQQ when above both (SOXS), SQQQ when above one (cash), SOXL when above neither. Your map, with $80K and $3K a month: 93.0% a year, max drawdown 64.0% (87.3%, 73.7%); here 92.4% and 64.0%. With one setting 10% off, at worst 35.9% and 75.3% on your map. $100K once, Q1 2010 to Q4 2025: 88.4% a year (86.5%), max drawdown 64.0% (73.7%); January to 27 November 2026 −6.8% (+55.0%). Since 2010 it holds TQQQ on 2,049 of 4,025 closes, SQQQ on 1,030 and SOXL on 946. Earlier the same day a close that beats only one of SPY’s two past closes held cash (was half SOXS, half SOXL: the pair lost 2.1% a year on those 2,221 closes since 2010, cash earns 4%). $100K once, Q1 2010 to Q4 2025: 86.5% a year (81.0% before), max drawdown 73.7%; January to 27 November 2026 +55.0% (+46.3%); with $80K and $3K a month 87.2% (81.8%). The defaults are your pick on the map of 2010–2025 (28 November 2026), nine settings moved (the textbook ones in brackets): a share in SOXS (TQQQ) equal to the share of SPY’s (QQQ’s) 2 lookbacks (4), from 200 days (63) to 550 (252), up more than 30% (0%); counted at every close (each month’s last); the rest in SOXL (cash); a switch at one close (two days). SOXS is the 3x short semiconductor fund: the pick bets against chips while the S&P has run up, and holds SOXL otherwise. Your map’s numbers, with $80K and $3K a month: 81.9% a year, max drawdown 73.7% (before: 32.6%, 69.9%); here 81.8% and 73.7% (32.4%, 69.9%). With one setting 10% off, at worst 51.9% and 80.4% on your map. Q1 2010 to Q4 2025, $100K once: 81.0% a year (31.3% before), max drawdown 73.7%, 7 February to 20 March 2020 (69.9%), worst 12 months −31%; 2010–17 70.7% (32.0%), 2018–25 91.9% (30.5%). Half SOXS and half SOXL on 2,006 of 4,025 closes, reset to half and half at each close, all SOXL on 1,890, all SOXS on 129; 2,092 trades. January to 27 November 2026: up 46.3% against −13.2% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL and SOXS before 1994 from a stand-in) $100K once makes 16.8% a year with a 100% drawdown from January 2001 to November 2008.' } },
  // Renamed on 29 November 2026: its old name no longer said what it does at its defaults (the user: "check other
  // strategies where name does not make sense and rename accordingly"); the old one is kept for saved copies.
  { n: 86, name: 'Risk-adjusted return switch', was: 'Risk-adjusted momentum', row: 31, evidence: 'moderate', numbers: [25.6, 71.3, 120, 'in TQQQ on 72% of closes', '−5.4%'],
    rules: 'Hold TQQQ while QQQ’s steadiness over the last 126 days is above 0.5; cash otherwise.\nSteadiness: daily gain divided by daily swing (how far it moves on a typical day). Example: +1%, +0.8%, +1.2% scores high; +4%, −3%, +2% ends about the same but scores low.',
    settings: 'the fund held, the signal fund, the window, the steadiness to beat (−2 to 4), the Fed rate taken off or not, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Steadiness is the Sharpe ratio; row 95’s rolling Sharpe ratio is it with the Fed rate taken off.',
    pick: { rules: 'Holds QLD, and TQQQ while SPY’s steadiness over the last 70 days is −1.4 or lower.\nSteadiness: daily gain above the Fed rate, divided by daily swing (how far it moves on a typical day). Example: +1%, +0.8%, +1.2% scores high; +4%, −3%, +2% ends about the same but scores low.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, with ten funds left out, 2% on cash and 0.1% a trade, seven settings moved (the ones before in brackets): QLD held (SOXS) while SPY’s (BRKB’s) steadiness over 70 days (50) is above −1.4 (3.2), counting only the gain above the Fed rate (the whole gain), TQQQ otherwise (SOXL), a switch over two days (one close). So it holds QLD, and TQQQ after SPY has fallen steadily. Your map: 45.8% a year, max drawdown 49.6%, 29 August to 24 December 2018 (93.5% and 80.4% before, with SOXL and SOXS); with one setting 10% off, at worst 33.6% and 57.6%. 2010–17 40.0%, 2018–25 51.4%; 154 trades; QLD on 3,774 of 4,024 closes, TQQQ on 173, cash on 77, the day between a sale and the next purchase; TQQQ held 39.8% and 81.7%. January to 18 December 2026: 0.0%, with a 42.6% fall from 6 October to 15 December (TQQQ +2.8%, 52.6%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): SOXS held (TQQQ) while BRKB’s (SOXX’s) steadiness over 50 days (28) is above 3.2 (−0.9), SOXL while out (BRKB), a switch at one close (two days). So it held SOXL, and SOXS while BRKB rose unusually steadily. Your map at 0.1%: 93.5% a year, max drawdown 80.4% (42.1%, 44.4%); with one setting 10% off, at worst 50.1% and 84.7%. With $80K and $3K a month: 108.8% a year, max drawdown 80.4% (46.8%, 42.7%). $100K once, Q1 2010 to Q4 2025: 96.9% a year (44.9%), max drawdown 80.4%, 19 February to 20 March 2020 (42.8%); 2010–17 55.6% (41.7%), 2018–25 148.9% (48.2%); 170 trades (390); SOXL on 3,494 of 4,025 closes, SOXS on 531. January to 1 December 2026: +61.1% (−17.0%). On the reconstructed prices 1983–2009 −31.0% a year (18.1%). Before that the defaults were your pick on the map of 1 December 2026, five settings moved from your pick of 28 November (in brackets): TQQQ held (SPXL) while SOXX’s steadiness over 28 days (2) is above −0.9 (−2), the Fed rate not taken off (taken off), BRKB while out (SOXL); one trade per day stays on. With $80K and $3K a month, Q1 2010 to Q4 2025: 46.9% a year, max drawdown 42.7% (67.8%, 54.3%). Q1 2010 to Q4 2025, $100K once: 44.9% a year (64.6% before), max drawdown 42.8%, 19 November 2021 to 12 October 2022 (54.4%), worst 12 months −37% (−35%); 2010–17 41.7% (46.0%), 2018–25 48.2% (85.6%). 390 trades in 16 years (2,008): in TQQQ on 2,914 of 4,025 closes, BRKB on 916, cash on 195, the day between a sale and a purchase. January to 30 November 2026: −16.9% (−7.3%). On 1984–2025 (prices before 2010 reconstructed) $100K once makes 26.4% a year (12.9%) with a 98.7% drawdown.' } },
  // Renamed on 29 November 2026: its old name no longer said what it does at its defaults (the user: "check other
  // strategies where name does not make sense and rename accordingly"); the old one is kept for saved copies.
  { n: 87, name: 'Steady-climb switch', was: 'Smooth momentum', row: 33, evidence: 'moderate', numbers: [25.7, 72.6, 64, 'in TQQQ on 81% of closes', '−6.8%'],
    rules: 'Hold TQQQ while QQQ’s return over the last 252 days is above 0% and more than 52% of those days were up days; cash otherwise.',
    settings: 'the fund held, the signal fund, the window, whether the return counts at all and its level, the share of up days (30% to 70%), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Da, Gurun and Warachka 2014, the frog in the pan: gains made in many small steps keep going. Row 34, the share of up days alone, is the setting with the return off.',
    pick: { rules: 'Holds QQQ while QQQ keeps climbing, and TQQQ otherwise.\nHold QQQ: in the last 600 days QQQ gained more than 27% and closed higher than the day before on more than 56% of those days.\nChecked: daily.\nSwitch: sell and buy at the same close.',
      reported: 'Since 19 December 2026 the defaults are your pick, with the ten funds left out, 2% on cash and 0.1% a trade (the ones before in brackets): QQQ held (SOXS) while QQQ (BRKB), in the last 600 days (46), gained more than 27% (8.5%) and closed higher than the day before on more than 56% (38%) of those days, TQQQ otherwise (SOXL), a switch at one close as before. Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): SOXS held (GLD) while BRKB’s (SPXL’s) return over 46 days (280) is above 8.5% (16.5%) and more than 38% (54%) of those days were up days, a switch at one close (two days); SOXL while out stays. Your map at 0.1%: 91.4% a year, max drawdown 80.4% (76.8%, 73.4%); with one setting 10% off, at worst 45.9% and 83.7%. $100K once, Q1 2010 to Q4 2025: 95.6% a year (78.3%), max drawdown 80.4%, 19 February to 20 March 2020 (73.4%); 2010–17 42.7% (43.4%), 2018–25 167.9% (121.5%); 216 trades; SOXL on 3,341 of 4,025 closes, SOXS on 684. January to 1 December 2026: −36.1% (−58.4%). On the reconstructed prices 1983–2009 −29.2% a year (−7.9%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), six settings moved (the textbook ones in brackets): GLD held (TQQQ) while SPXL’s (QQQ’s) return over 280 days (252) is above 16.5% (0%) and more than 54% (52%) of those days were up days, SOXL while out (cash); one trade per day stays on. Your map’s numbers, with $80K and $3K a month: 82.2% a year, max drawdown 73.4% (before: 25.0%, 72.4%); here 81.7% and 73.4% (25.1%, 72.5%). With one setting 10% off, at worst 38.1% and 90.5% on your map. Q1 2010 to Q4 2025, $100K once: 78.3% a year (25.7% before), max drawdown 73.4%, 2 June to 14 October 2022 (72.6%), worst 12 months −39%; 2010–17 43.4% (34.5%), 2018–25 121.5% (17.5%); 168 trades (66), in GLD on 2,181 of 4,025 closes and SOXL on 1,761. January to 27 November 2026: down 66.7% against −6.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 16.2% a year with a 100% drawdown from March 2000 to November 2008.' } },
  { n: 88, name: 'Distance from the high', row: 41, evidence: 'moderate', numbers: [20.1, 67.2, 54, 'in TQQQ on 81% of closes', '−21.9%'],
    rules: 'Hold TQQQ until QQQ closes more than 10% below its highest close of the last 252 days. Then hold cash until QQQ closes 7% or less below that high.',
    settings: 'the fund held, the signal fund, how far below the high it sells, how many days back to look for the high (2 to 750, or to the first day: the all-time high of row 96), how far below the high it buys back (row 97’s hysteresis), the fund held until then, one trade per day, cash interest and trading cost.',
    source: 'Nearness to the 52-week high (George and Hwang 2004).',
    pick: { rules: 'Holds TQQQ, and BRKB after TQQQ falls more than 13.3% below its 14-day high.\nSell: TQQQ closes more than 13.3% below its highest close of the last 14 days.\nBack to TQQQ: TQQQ closes 10% or less below that high.\nChecked: daily.\nSwitch: sell and buy at the same close.',
      reported: 'Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): the high read on TQQQ (QLD); sold more than 13.3% below it (3.5%); the high of the last 14 days (2); bought back at 10% or less below it (0.1%); BRKB until then (SOXL); a switch at one close (two days). Your map: 50.7% a year (45.5%), max drawdown 41.2% (41.9%); with one setting 10% off, at worst 44.2% and 58.4%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 2 December 2026 the defaults are your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, three settings moved (in brackets): the high read on QLD (TQQQ), out more than 3.5% under it (2.5%), back within 0.1% of it (0%). Your map at 0.1%: 67.1% a year, max drawdown 57.1% (61.3%, 63.0%); with one setting 10% off, at worst 48.5% and 76.5%. $100K once, Q1 2010 to Q4 2025: 72.8% a year (72.7%), max drawdown 56.4%, 15 August to 12 October 2022 (59.5%); 2010–17 48.4% (35.7%), 2018–25 101.3% (119.9%); 668 trades (1,373); TQQQ on 3,490 of 4,025 closes, SOXL on 201, cash on 334. January to 1 December 2026: +6.2% (+144.6%). On the reconstructed prices 1983–2009 −2.4% a year (−0.3%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), five settings moved (the textbook ones in brackets): the high read on TQQQ (QQQ) over 2 days (252), out more than 2.5% under it (10%), back within 0% of it (7%), SOXL while out (cash); TQQQ held and one trade per day as they were. Over two days the rule reads one day’s fall: out after a close more than 2.5% under the one before, back after a close at or over the one before. Your map’s numbers, with $80K and $3K a month: 78.0% a year, max drawdown 59.5% (before: 24.2%, 55.8%); here 77.4% and 59.5% (23.8%, 56.8%; neither the start day nor the deposit day gives the map’s 55.8%). With one setting 10% off, at worst 58.2% and 75.0% on your map. Q1 2010 to Q4 2025, $100K once: 72.7% a year (20.1% before), max drawdown 59.5%, 27 December 2021 to 12 October 2022 (67.2%), worst 12 months −44%; 2010–17 35.7% (17.8%), 2018–25 119.9% (22.4%). 1,374 trades (56), about 86 a year: in TQQQ on 2,857 of 4,025 closes, SOXL on 481 and cash on 687, the day between a sale and the next purchase. January to 27 November 2026: up 131.9% against −21.9% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 21.7% a year with a 99.6% drawdown from February 2000 to March 2009.' } },
  { n: 89, name: 'Short-term reversal', row: 58, evidence: 'moderate', numbers: [30.0, 37.5, 478, 'in TQQQ on 6% of closes, QQQ the rest', '+12.5%'],
    rules: 'Hold TQQQ while QQQ’s return over the last 5 days is under −3%; QQQ otherwise.',
    settings: 'the fund held, the signal fund, the days (1 to 120), the fall, the fund held otherwise (QQQ by default; cash or any other), one trade per day, cash interest and trading cost.',
    source: 'Jegadeesh 1990, Lehmann 1990: leverage up after a short fall. The averaging-down study of 22 November and the dead-cat study of 20 November read falls over months; this one reads days.',
    pick: { rules: 'Holds QQQ while SPY is down more than 1.5% over the last 11 days, and TQQQ otherwise.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, with eleven funds left out, four settings moved (the ones before in brackets): QQQ held (SOXL) while SPY’s (TQQQ’s) change over 11 days (4) is under −1.5% (−7.6%); TQQQ otherwise as before. Run here on 2010–2025, $10,000 once, 2% on cash and 0.1% a trade: 43.5% a year, max drawdown 49.9%, 19 November 2021 to 28 December 2022 (68.4% and 67.1% before, with SOXL); with one setting 10% off, at worst 36.2% and 68.6% on your map. 2010–17 31.7%, 2018–25 56.4%; 490 trades; TQQQ on 3,140 of 4,025 closes, QQQ on 640, cash on 245, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −39.0%, with a 65.5% fall from 2 June to 15 December (TQQQ −1.7%, 52.6%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, two settings moved (in brackets): under −7.6% (−8%), TQQQ otherwise (SPXL). Your map at 0.1%: 68.7% a year, max drawdown 67.0% (57.4%, 46.8%); with one setting 10% off, at worst 44.2% and 85.0%. $100K once, Q1 2010 to Q4 2025: 73.7% a year (61.8%), max drawdown 64.6%, 19 November 2021 to 12 October 2022 (45.7%); 2010–17 65.8% (44.8%), 2018–25 82.0% (80.8%); 588 trades; TQQQ on 3,466 of 4,025 closes, SOXL on 265, cash on 294. January to 1 December 2026: +18.0% (+31.8%). On the reconstructed prices 1983–2009 2.1% a year (1.9%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), five settings moved (the textbook ones in brackets): SOXL held (TQQQ) while TQQQ’s (QQQ’s) return over 4 days (5) is under −8% (−3%), SPXL otherwise (QQQ); one trade per day as it was. Most of the time it is SPXL held: on 3,512 of 4,025 closes, SOXL on 239 and cash on 274. Your map’s numbers, with $80K and $3K a month: 64.2% a year, max drawdown 45.7% (before: 29.7%, 37.2%); here 63.9% and 45.7% (29.7%, 37.2%). With one setting 10% off, at worst 38.0% and 76.1% on your map. Q1 2010 to Q4 2025, $100K once: 61.8% a year (30.0% before), max drawdown 45.7%, 18 November 2021 to 27 January 2022 (37.5%), worst 12 months −21%; 2010–17 44.8% (28.9%), 2018–25 80.8% (31.0%); 550 trades (480). January to 27 November 2026: up 26.6% against 12.5% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed) $100K once makes 20.6% a year with a 98.5% drawdown from March 2001 to March 2009.' } },
  // #90 hidden (the user, 2026-11-30, the same request as #62): Bare Volatility ladder with its middle and high funds the
  // same is this rule at every setting.
  { n: 90, hidden: true, name: 'Volatility switch', row: 60, evidence: 'strong', numbers: [39.6, 66.0, 130, 'in TQQQ on 81% of closes, QQQ on 17%', '+0.8%'],
    rules: 'Hold TQQQ while QQQ’s 20-day volatility, close to close as a yearly rate, is under 25%; QQQ otherwise.',
    settings: 'the fund held, the signal fund, the window, the level (5% to 150%), the fund held while volatile (QQQ by default), one trade per day, cash interest and trading cost.',
    source: 'Moreira and Muir 2017, as an on-off switch; Bare volatility targeting scales instead. The VIX study of 21 November found no edge in “cash while the VIX is high”; realised volatility runs close to it, and this rule holds QQQ instead of cash.',
    pick: { rules: 'Holds GLD while gold is calm, and SOXL otherwise.\nHold GLD: GLD’s volatility over the last 320 days is under 15.5% a year.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'The defaults are your pick on the map of 2010–2025 (28 November 2026), five settings moved (the textbook ones in brackets): GLD held (TQQQ) while GLD’s (QQQ’s) 320-day (20) volatility is under 15.5% a year (25%), SOXL otherwise (QQQ); one trade per day as it was. So it holds gold while gold is calm and SOXL while gold swings. Your map’s numbers, with $80K and $3K a month: 75.0% a year, max drawdown 52.7% (before: 39.5%, 65.9%); here 74.5% and 54.3% (39.5%, 65.9%). Its worst fall is April to August 2010, where the day the $3K comes in weighs: on each month’s last close it reads 51.6%, so your map’s 52.7% lies between. With one setting 10% off, at worst 31.5% and 76.5% on your map. Q1 2010 to Q4 2025, $100K once: 71.1% a year (39.6% before), max drawdown 60.6%, 26 April to 31 August 2010 (66.0%), worst 12 months −28%; 2010–17 58.1% (48.3%), 2018–25 85.2% (31.3%); 76 trades (132), in GLD on 2,018 of 4,025 closes and SOXL on 1,970. January to 27 November 2026: down 12.9% against up 0.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, gold before 2004 and SOXL before 1994 from stand-ins) $100K once makes 14.7% a year with a 99.6% drawdown from October 1987 to November 2008.' } },
  { n: 91, name: 'Volatility trend', row: 66, evidence: 'moderate', numbers: [31.7, 71.8, 334, 'in TQQQ on 63% of closes', '+28.4%'],
    rules: 'Hold TQQQ while QQQ’s 10-day volatility is under 1.0 times its 60-day volatility; cash otherwise.',
    settings: 'the fund held, the signal fund, the short and the long window, the ratio (0.4 to 2.5), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Rows 66 and 67: whether volatility is rising or falling, with no level in it.',
    pick: { rules: 'Holds TQQQ while TQQQ swings less than usual, and cash otherwise.\nHold TQQQ: TQQQ’s daily swings in the last 12 days are under 1.004 times its daily swings in the last 379 days.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too): volatility over 379 days (380), under 1.004 (1). Your map: 55.0% a year, max drawdown 33.1%; with one setting 10% off, at worst 33.4% and 52.1%. Before that: since 18 December 2026 the defaults were your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Five settings moved (the ones before in brackets): TQQQ held (SOXL); read on TQQQ (BRKB); its volatility over 12 days (550) against 380 (440); cash while out (GLD). Your map: 54.3% a year (81.5%), max drawdown 33.1% (63.9%); with one setting 10% off, at worst 33.0% and 47.3%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 2 December 2026 the defaults are your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (in brackets): read on BRKB (SSO), its volatility over 550 days (13) against 440 (260), under 1 times (1.02), a switch over two days (one close); SOXL held and GLD while out stay. Your map at 0.1%: 81.6% a year, max drawdown 63.9% (72.8%, 54.5%); with one setting 10% off, at worst 8.5% and 80.4%. $100K once, Q1 2010 to Q4 2025: 82.0% a year (75.4%), max drawdown 63.9%, 6 June to 24 December 2018 (53.7%); 2010–17 43.7% (43.0%), 2018–25 130.5% (115.1%); 50 trades (148); SOXL on 2,438 of 4,025 closes, GLD on 1,562, cash on 25. January to 1 December 2026: −24.6% (−26.1%). On the reconstructed prices 1983–2009 −6.9% a year (−11.4%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), seven settings moved (the textbook ones in brackets): SOXL held (TQQQ) while SSO’s (QQQ’s) 13-day (10) volatility is under 1.02 (1.0) times its 260-day (60) one, GLD otherwise (cash), a switch at one close (two days). Your map’s numbers, with $80K and $3K a month: 80.2% a year, max drawdown 52.8% (before: 30.9%, 71.7%); here 79.6% and 52.9% (31.0%, 71.7%). With one setting 10% off, at worst 52.1% and 72.4% on your map. Q1 2010 to Q4 2025, $100K once: 75.4% a year (31.7% before), max drawdown 53.7%, 1 June to 1 October 2015 (71.8%), worst 12 months −39%; 2010–17 43.0% (29.9%), 2018–25 115.1% (33.4%); 150 trades (336), in SOXL on 2,885 of 4,025 closes and GLD on 1,140. January to 27 November 2026: down 25.2% against up 28.4% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 13.6% a year with a 100% drawdown from August 1995 to January 2009.' } },
  // Renamed on 29 November 2026: its old name no longer said what it does at its defaults (the user: "check other
  // strategies where name does not make sense and rename accordingly"); the old one is kept for saved copies.
  { n: 92, name: 'Volatility ladder', was: 'Leverage ladder', row: 74, evidence: 'moderate', numbers: [46.6, 57.3, 226, 'TQQQ on 70% of closes, QLD on 23%, QQQ on 4%', '+3.7%'],
    rules: 'Hold TQQQ while QQQ’s 20-day volatility is under 20% a year, QLD between 20% and 35%, QQQ above 35%. Checked at every close.',
    settings: 'the signal fund, the window, the two levels, the three funds (cash allowed on any rung), when it is checked, one trade per day, cash interest and trading cost.',
    source: 'A step between 3x, 2x and 1x by realised volatility; the hidden VIX ladder needed VIX data and never ran.',
    pick: { rules: 'Picks TQQQ or cash each month by how much QQQ has been swinging.\nReading: QQQ’s volatility over the last 16 days, at each month’s last close.\nTQQQ: while it is under 26% a year.\nCash: between 26% and 41%.\nTQQQ: above 41%.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): QQQ’s volatility (SOXX’s) over 16 days (27); TQQQ under 26% (37.8%); cash between (SOXS); TQQQ over 41% (SOXX); checked at each month’s last close (each week’s). Your map: 62.0% a year (84.6%), max drawdown 43.9% (52.0%); with one setting 10% off, at worst 48.9% and 61.4%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 2 December 2026 the first level is 37.8% (37.5%), your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here. Your map at 0.1%: 84.7% a year, max drawdown 52.0% (79.9%, 52.0%); with one setting 10% off, at worst 37.7% and 81.0%. $100K once, Q1 2010 to Q4 2025: 85.6% a year (80.8%), max drawdown 51.4%, 19 November 2021 to 29 August 2022; 2010–17 66.0% (66.5%), 2018–25 107.4% (96.3%); 94 trades (102); TQQQ on 3,505 of 4,025 closes, SOXX on 346, SOXS on 127, cash on 47. January to 1 December 2026: −37.0% either way. Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), seven settings moved (the textbook ones in brackets): the volatility of SOXX (QQQ) over 27 days (20); TQQQ under 37.5% (20%), SOXS between that and 41% (QLD between 20% and 35%), SOXX above it (QQQ); checked at each week’s last close (every close); one trade per day as it was. Your map’s numbers, with $80K and $3K a month: 82.1% a year, max drawdown 51.4% (before: 46.9%, 57.2%); here 81.9% and 51.4% (46.8%, 57.2%). With one setting 10% off, at worst 38.7% and 80.6% on your map. Q1 2010 to Q4 2025, $100K once: 80.8% a year (46.6% before), max drawdown 51.4%, 19 November 2021 to 29 August 2022 (57.3%), worst 12 months −39%; 2010–17 66.5% (52.9%), 2018–25 96.3% (40.5%); 104 trades (228), in TQQQ on 3,490 of 4,025 closes, SOXX on 346, SOXS on 138. January to 27 November 2026: down 41.7% against up 3.7% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXX and SOXS before 1994 from a stand-in) $100K once makes 27.7% a year with a 96.8% drawdown from December 1998 to November 2008.' } },
  { n: 93, name: 'Drift against drag', row: 76, evidence: 'moderate', numbers: [28.3, 57.3, 104, 'in TQQQ on 76% of closes, QQQ on 23%', '−3.8%'],
    rules: 'Hold TQQQ while QQQ’s average daily return over the last 252 days is more than 2 times its daily variance over the last 63 days, the point where a 3x fund’s growth beats the 1x’s; QQQ otherwise.',
    settings: 'the fund held, the signal fund, the drift window, the variance window, the multiple (0 to 6; 1.5 is where 3x beats cash), the Fed rate taken off the return or not (row 78’s financing hurdle), the fund held otherwise, one trade per day, cash interest and trading cost.',
    source: 'The leverage arithmetic: a fund at L times grows at L·μ − L²σ²/2 a day. Row 77’s growth-optimal leverage is this reading with more rungs.',
    pick: { rules: 'Holds QQQ while SPY’s gain outweighs its swings, and TQQQ otherwise.\nHold QQQ: SPY’s average daily gain in the last 595 days, minus the Fed rate, is more than 3.56 times the variance of its daily moves in the last 456 days.\nChecked: daily.\nSwitch: sell and buy at the same close.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, with eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): QQQ held (GLD) while SPY’s (QQQ’s) average daily gain in the last 595 days (550), minus the Fed rate as before, is more than 3.56 (3.9) times the variance of its daily moves in the last 456 days (460), TQQQ otherwise (SOXL), a switch at one close as before. Your map: 55.0% a year, max drawdown 57.6%; with one setting 10% off, at worst 42.8% and 63.7%. Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): GLD held (SOXL) while QQQ’s (SOXX’s) average daily return over 550 days (220), less the Fed rate, is more than 3.9 (3.2) times its daily variance over 460 days (3), SOXL while out (GLD). So it holds GLD in QQQ’s steady stretches and SOXL in the rest. Your map at 0.1%: 85.0% a year, max drawdown 72.5% (54.4%, 58.1%); with one setting 10% off, at worst 58.2% and 77.3%. $100K once, Q1 2010 to Q4 2025: 87.6% a year (61.2%), max drawdown 72.5%, 4 to 20 March 2020 (54.3%); 2010–17 51.4% (37.2%), 2018–25 132.3% (89.4%); 135 trades (432); SOXL on 1,993 of 4,025 closes, GLD on 2,032. January to 1 December 2026: +96.4% (−75.3%). On the reconstructed prices 1983–2009 −9.5% a year (3.0%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), eight settings moved (the textbook ones in brackets): SOXL held (TQQQ) while SOXX’s (QQQ’s) average daily return over 220 days (252), less the Fed rate (not taken off), is more than 3.2 (2) times its daily variance over 3 days (63), GLD otherwise (QQQ), a switch at one close (two days). Your map’s numbers, with $80K and $3K a month: 67.7% a year, max drawdown 44.8% (before: 30.5%, 56.9%); here 67.0% and 44.8% (30.3%, 57.0%). With one setting 10% off, at worst 37.7% and 62.1% on your map. Q1 2010 to Q4 2025, $100K once: 61.2% a year (28.3% before), max drawdown 54.3%, 4 March 2011 to 20 February 2013 (57.3%), worst 12 months −38%; 2010–17 37.2% (28.9%), 2018–25 89.4% (27.8%); 434 trades (106), in SOXL on 2,359 of 4,025 closes and GLD on 1,666. January to 27 November 2026: down 75.0% against −3.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXX and SOXL before 1994 from a stand-in) $100K once makes 20.5% a year with a 93.6% drawdown from April 1986 to October 1991.' } },
  { n: 94, name: 'Autocorrelation regime', row: 82, evidence: 'moderate', numbers: [20.1, 71.8, 278, 'in TQQQ on 35% of closes, QQQ on 61%', '+34.6%'],
    rules: 'Hold TQQQ while the day-to-day autocorrelation of QQQ’s returns over the last 126 days is at or above 0; QQQ otherwise.',
    settings: 'the fund held, the signal fund, the window, the level (−0.5 to 0.5), the fund held while mean-reverting, one trade per day, cash interest and trading cost.',
    source: 'Leverage compounds in trending returns and decays in choppy ones. Rows 83, 91, 92 and 94 (variance ratio, weekly autocorrelation, Hurst, runs) measure the same thing.',
    pick: { rules: 'Holds TQQQ unless TQQQ’s daily moves keep reversing, and cash when they do.\nHold TQQQ: the day-to-day autocorrelation of TQQQ’s returns over the last 18 days is at or above −0.082.\nChecked: daily.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): the autocorrelation read on TQQQ (QLD) over 18 days (16), at or above −0.082 (−0.08), cash otherwise (GLD). Your map: 50.4% a year (58.1%), max drawdown 54.9% (48.8%); with one setting 10% off, at worst 38.1% and 60.2%. 2010–17 54.7%, 2018–25 46.2%; 514 trades; TQQQ on 2,126 of 4,025 closes, cash on 1,899; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −1.0%, with a 44.9% fall (TQQQ −1.7%). Before that, the defaults were your pick on the map of 2010–2025 (28 November 2026), four settings moved (the textbook ones in brackets): the autocorrelation read on QLD (QQQ) over 16 days (126), at or above −0.08 (0), GLD otherwise (QQQ); TQQQ held and one trade per day as they were. Your map’s numbers, with $80K and $3K a month: 68.3% a year, max drawdown 48.5% (before: 21.0%, 70.8%); here 67.9% and 48.5% (20.9%, 70.9%). With one setting 10% off, at worst 54.0% and 53.7% on your map. Q1 2010 to Q4 2025, $100K once: 65.4% a year (20.1% before), max drawdown 48.5%, 12 January to 14 March 2022 (71.8%), worst 12 months −14%; 2010–17 58.4% (21.9%), 2018–25 72.8% (18.4%); 862 trades (280), in TQQQ on 1,806 of 4,025 closes, GLD on 1,789 and cash on 430, the day between a sale and the next purchase. January to 27 November 2026: up 17.4% against 34.6% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed) $100K once makes 20.6% a year with a 98.5% drawdown from March 2000 to March 2009.' } },
  { n: 95, name: 'Four-way rotation', row: 114, evidence: 'moderate', numbers: [17.3, 89.3, 101, 'SOXL on 43% of closes, GLD on 27%, TQQQ on 21%, SPXL on 4%', '+41.1%'],
    rules: 'At each month’s last close, compare the 126-day returns of QQQ, SPY, SOXX and GLD. Hold TQQQ while QQQ leads, SPXL while SPY leads, SOXL while SOXX leads, GLD while gold leads; cash when the leader’s return is not above 0%.',
    settings: 'the lookback, each of the four slots’ signal fund (or none) and the fund it holds, the level the leader must beat, the fund held when none does, when it is checked, one trade per day, cash interest and trading cost.',
    source: 'Bare dual momentum with four candidates; cut it if two more candidates count as a setting.',
    pick: { rules: 'At each close, holds a fund picked by which of SOXX, BRKB and QQQ is up most.\nReading: returns over the last 110 days.\nHolds: TQQQ while SOXX leads, cash while BRKB leads, cash while QQQ leads.\nWeak leader: TQQQ when the leader is not up more than 10.5%.\nBRKB is read in two slots, cash and TQQQ; on a tie the first leads, so the TQQQ one never does.\nSwitch: sell and buy at the same close.\nSignal chart: each fund’s 110-day return in its own colour and the 10.5% level; a trade’s mark sits on the fund that took the lead.',
      reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): returns over 110 days (480); BRKB read in slots 2 and 3 (SSO, GLD); cash while QQQ leads (SQQQ); the leader up more than 10.5% (17.2%), else TQQQ (SOXL). Your map: 65.7% a year (85.5% before), max drawdown 58.1% (47.0%); with one setting 10% off, at worst 41.5% and 70.3%. These are the years it was fitted on, so they are no test of it. Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, three settings moved (in brackets): cash while SSO leads (PSQ), TQQQ while GLD leads (SOXL), up more than 17.2% (17%). Your map at 0.1%: 86.8% a year, max drawdown 47.0% (86.7%, 62.0%); with one setting 10% off, at worst 44.2% and 78.4%. $100K once, Q1 2010 to Q4 2025: 89.3% a year (90.3%), max drawdown 46.8%, 1 August to 30 October 2023 (61.0%); 2010–17 47.8% (25.9%), 2018–25 142.4% (187.6%); 183 trades (191); TQQQ on 1,951 of 4,025 closes, cash on 1,490, SOXL on 382, SQQQ on 202. January to 1 December 2026: +1.4% (+153.6%). On the reconstructed prices 1983–2009 −27.8% a year (−36.0%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), eleven settings moved (the textbook ones in brackets): the returns over 480 days (126); the slots SOXX → TQQQ (QQQ → TQQQ), SSO → PSQ (SPY → SPXL), GLD → SOXL (SOXX → SOXL), QQQ → SQQQ (GLD → GLD); the leader must be up more than 17% (0%), else SOXL (cash); checked at every close (each month’s last); a switch at one close (two days). PSQ and SQQQ are short Nasdaq funds: the pick holds them while SSO or QQQ lead. Your map’s numbers, with $80K and $3K a month: 103.3% a year, max drawdown 52.7% (before: 22.8%, 88.7%); here 101.9% and 54.3% (22.4%, 88.8%). Its worst fall is April to August 2010, where the day the $3K comes in weighs: on each month’s last close it reads 51.6%, so your map’s 52.7% lies between. With one setting 10% off, at worst 49.6% and 81.1% on your map. Q1 2010 to Q4 2025, $100K once: 90.3% a year (17.3% before), max drawdown 61.0%, 26 April 2010 to 3 October 2011 (89.3%), worst 12 months −29%; 2010–17 25.9% (23.2%), 2018–25 187.6% (11.7%); 193 trades (102), in PSQ on 1,490 of 4,025 closes, TQQQ on 1,403, SOXL on 927 and SQQQ on 205. January to 27 November 2026: up 133.2% against 41.1% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXX and SOXL before 1994 from a stand-in) $100K once loses 4.8% a year with a 100% drawdown from November 1995 to November 2008.' } },
  { n: 96, name: 'Credit change', row: 120, evidence: 'moderate', numbers: [33.3, 81.7, 8, 'in TQQQ on 98% of closes', '−6.8%'],
    rules: 'Hold TQQQ unless the Chicago Fed’s NFCI has risen by more than 0.3 over the last 8 weeks; cash while it has. Each weekly reading is used a week after its week ends, and a week counts as 5 trading days.',
    settings: 'the fund held, the weeks (1 to 52), the rise (0 to 2), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Bare credit veto reads the index’s level; this reads its change, so it catches a crunch under the veto line and lets go once conditions stop worsening.',
    pick: { rules: 'Holds TQQQ, and QQQ while credit conditions are tighter than 41 weeks before.\nHold QQQ: the Chicago Fed’s NFCI is higher than it was 41 weeks before.\nTiming: each weekly reading is used a week after its week ends, and a week counts as 5 trading days.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): TQQQ held (QLD) unless the NFCI rose by more than 0 (0.06) over 41 weeks (3), QQQ then (SOXL). Your map: 42.3% a year, max drawdown 46.1%, 19 November 2021 to 3 November 2022 (47.8% and 55.8% before, with SOXL); with one setting 10% off, at worst 29.6% and 58.0%. 2010–17 37.7%, 2018–25 47.0%; 64 switches, a sale and a purchase each; TQQQ on 2,264 of 4,025 closes, QQQ on 1,697, cash on 64; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +19.2%, with a 23.2% fall from 28 January to 30 March (TQQQ −1.7%, 52.6%). Before that, from 28 November 2026, the defaults were your pick on the map of 2010–2025, four settings moved (the textbook ones in brackets): QLD held (TQQQ) unless the NFCI rose more than 0.06 (0.3) over 3 weeks (8), SOXL then (cash); one trade per day as it was. That pick turned the rule around: where the textbook rule steps out when credit tightens, it bought SOXL then. Your map’s numbers, with $80K and $3K a month: 52.3% a year, max drawdown 54.3% (before: 32.7%, 81.5%); here 52.0% and 54.4% (32.7%, 81.5%). With one setting 10% off, at worst 27.3% and 76.3% on your map. Q1 2010 to Q4 2025, $100K once: 49.4% a year (33.3% before), max drawdown 55.4%, 20 July 2015 to 9 February 2016 (81.7%), worst 12 months −38%; 2010–17 37.2% (46.6%), 2018–25 62.6% (21.3%); 200 trades (10), in QLD on 3,400 of 4,025 closes, SOXL on 526 and cash on 99, the day between a sale and the next purchase. January to 27 November 2026: down 2.6% against −6.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 10.0% a year with a 100% drawdown from April 2000 to November 2008.' } },
  { n: 97, name: 'Credit spread', row: 122, evidence: 'moderate', numbers: [27.5, 81.7, 20, 'in TQQQ on 85% of closes', '−6.8%'],
    rules: 'Hold TQQQ unless Moody’s Baa yield less the 10-year Treasury is above 3 points; cash while it is. Each day’s reading is used from the next.',
    settings: 'the fund held, the level (0.5 to 8 points) or, as the other mode, the spread against its own average over a window (row 123), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'The sheet named the ICE high-yield spread; FRED now serves only its last three years, so the Baa − 10-year spread (daily from 1986) stands in: median 2.3 since 2010, 6.16 at the 2008 peak, 4.31 in March 2020.',
    pick: { rules: 'Holds QQQ, and TQQQ while corporate credit spreads are wide.\nHold TQQQ: Moody’s Baa yield minus the 10-year Treasury yield is above 2.14 points.\nTiming: each day’s reading is used from the next day.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with eleven funds left out, one setting moved: QQQ held (GLD) while the spread is at or under 2.14 points. Your map: 41.4% a year, max drawdown 60.1%, 4 to 20 March 2020 (45.7% and 60.1% before, with GLD); with one setting 10% off, at worst 34.4% and 69.9%. 2010–17 43.9%, 2018–25 39.0%; 86 switches, a sale and a purchase each; TQQQ on 2,503 of 4,025 closes, QQQ on 1,479, cash on 43; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +8.9%, in QQQ all year, with a 19.9% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%; with GLD −14.5%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here: above 2.14 points (2.1), TQQQ then (SOXL). Your map at 0.1%: 45.7% a year, max drawdown 60.1% (46.2%, 72.6%); with one setting 10% off, at worst 35.7% and 69.9%. $100K once, Q1 2010 to Q4 2025: 46.3% a year (46.7%), max drawdown 60.1%, 4 to 20 March 2020 (72.6%); 2010–17 43.0% (34.1%), 2018–25 49.7% (60.4%); 86 trades (68); TQQQ on 2,503 of 4,025 closes, GLD on 1,479, cash on 43. January to 1 December 2026: −16.6% either way. On the reconstructed prices 1983–2009 −10.5% a year (−14.4%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), three settings moved (the textbook ones in brackets): GLD held (TQQQ) unless the spread is above 2.1 points (3), SOXL then (cash); the level mode and one trade per day as they were. The pick turns the rule around: it holds SOXL while credit is under more stress than usual (the spread’s median since 2010 is 2.3) and gold while it is calm; the spread reads 1.61 now. Your map’s numbers, with $80K and $3K a month: 53.2% a year, max drawdown 72.5% (before: 30.7%, 81.5%); here 52.5% and 72.5% (30.4%, 81.5%). With one setting 10% off, at worst 42.8% and 80.4% on your map. Q1 2010 to Q4 2025, $100K once: 46.7% a year (27.5% before), max drawdown 72.6%, 17 February to 3 October 2011 (81.7%), worst 12 months −55%; 2010–17 34.1% (29.7%), 2018–25 60.4% (25.3%); 70 trades (22), in SOXL on 2,609 of 4,025 closes and GLD on 1,382. January to 27 November 2026: down 15.6% against −6.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1986–2025 (the spread starts in 1986; prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once from 1984 makes 5.2% a year with a 100% drawdown from March 2000 to November 2008.' } },
  { n: 98, name: 'Short rate', row: 79, evidence: 'moderate', numbers: [36.2, 80.6, 4, 'in TQQQ on 82% of closes, QLD on 18%', '−6.8%'],
    rules: 'Hold TQQQ while the short rate (the Fed Funds rate) is under 4% a year; QLD while it is at or above. Each day’s rate is used from the next.',
    settings: 'the fund held, the level (0% to 12%) or, as the other mode, out while the rate has risen by more than some points over some months (row 80), the fund held while out (QLD by default), one trade per day, cash interest and trading cost.',
    source: 'The one series that explains a 3x fund’s own drag: it borrows two dollars for each one invested, at about this rate.',
    pick: { rules: 'Holds TQQQ while the short rate is under 0.2% a year, and QQQ otherwise.\nShort rate: the Fed Funds rate. Each day’s rate is used from the next day.\nSwitch: sell and buy at the same close.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with eleven funds left out, one setting moved: QQQ while the rate is at or above 0.2% (GLD). Your map: 37.5% a year, max drawdown 55.4%, 19 November 2021 to 3 November 2022 (40.3% and 55.0% before, with GLD); with one setting 10% off, at worst 27.4% and 55.4%. 2010–17 38.8%, 2018–25 36.2%; 37 switches, each at one close; QQQ on 2,098 of 4,025 closes, TQQQ on 1,927; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +8.9%, in QQQ all year, with a 19.9% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%; with GLD −14.5%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), three settings moved (the textbook ones in brackets): the level 0.2% (4%), GLD while out (QLD), a switch at one close (two days); TQQQ held and the level mode as they were. So it holds TQQQ only while rates are near zero: mainly 23 December 2010 to 17 December 2015 and 23 March 2020 to 17 March 2022, with short spells in 2010 while the rate hovered at 0.2%; gold the rest of the time. Your map’s numbers, with $80K and $3K a month: 39.6% a year, max drawdown 55.0% (before: 35.9%, 80.6%); here 39.7% and 55.0% (36.0%, 80.6%). With one setting 10% off, at worst 25.5% and 55.0% on your map. Q1 2010 to Q4 2025, $100K once: 40.8% a year (36.2% before), max drawdown 55.0%, 19 November 2021 to 14 March 2022 (80.6%), worst 12 months −42%; 2010–17 40.7% (47.8%), 2018–25 40.9% (25.5%); 39 trades (6), in TQQQ on 1,927 of 4,025 closes and GLD on 2,098. January to 27 November 2026: down 15.6%, GLD’s own fall this year, against −6.8% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed) $100K once makes 18.8% a year with the same 55.0% drawdown; before late 2008 the rate was never under 0.2%, so it held gold.' } },
  { n: 99, name: 'IBS', row: 167, evidence: 'moderate', numbers: [50.3, 42.4, 910, 'in TQQQ on 34% of closes', '+1.6%'],
    rules: 'Buy TQQQ at the close when QQQ closed in the bottom 20% of its day’s range (its IBS under 0.2); sell to cash at the close when it closed in the top 20% (IBS over 0.8). Needs QQQ’s highs and lows, which start in October 1985 (TQQQ’s in 2010, SPY’s in 1993); before them the money is out.',
    settings: 'the fund held, the signal fund (TQQQ, QQQ or SPY, the funds with highs and lows), the buy and the sell level (0 to 1), the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Pagonidis 2014, the internal bar strength, which holds across index ETFs. Rows 44, 45, 168 and 169 (the stochastic, Williams %R, IBS on a down day, the average IBS) read the same thing over more days.',
    pick: { rules: 'Buys TQQQ when it closes near its daily low. Sells into cash when it closes near its daily high.\nBuy TQQQ: TQQQ closes in the bottom 0.132 of its day’s range, an IBS under 0.132.\nSell: TQQQ closes above 0.964 of its range, into cash.\nExample: low $50, high $60. A close under $51.32 buys; a close above $59.64 sells.\nSwitch: sell and buy at the same close.\nData: needs TQQQ’s highs and lows, which start in October 1985. Before them the money is out.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): TQQQ bought (SOXL) when TQQQ (QQQ) closes in the lower 0.132 of its range (0.208), sold above 0.964 (0.78). Your map: 68.5% a year, max drawdown 56.8%, 19 February to 8 April 2025 (74.7% and 62.1% before, with SOXL); with one setting 10% off, at worst 39.7% and 81.7%. 2010–17 53.1%, 2018–25 85.4%; 181 buys, each sold later; TQQQ on 2,467 of 4,025 closes, cash on 1,558; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −39.8%, with a 56.3% fall from 28 January to 20 November (TQQQ −1.7%, 52.6%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here: sell over 0.78 (0.8), cash between trades (GLD). Your map at 0.1%: 77.0% a year, max drawdown 62.0% (70.1%, 64.0%); with one setting 10% off, at worst 71.8% and 70.2%. $100K once, Q1 2010 to Q4 2025: 85.6% a year (86.9%), max drawdown 61.1%, 17 May to 12 October 2022 (61.7%); 2010–17 55.2% (57.8%), 2018–25 122.0% (121.3%); 954 trades (940); SOXL on 1,366 of 4,025 closes, cash on 2,659. January to 1 December 2026: +17.8% (−11.5%). On the reconstructed prices 1983–2009 −22.0% a year (−25.7%). Before that the defaults were your pick on the map of 2010–2025 (28 November 2026), four settings moved (the textbook ones in brackets): SOXL bought (TQQQ), the buy level 0.208 (0.2; between the dropdown’s steps, as the map can pick, and shown in its place), GLD between trades (cash), a switch at one close (two days); QQQ’s bars and the sell level 0.8 as they were. Your map’s numbers, with $80K and $3K a month: 87.9% a year, max drawdown 61.7% (before: 51.4%, 42.2%); here 87.8% and 61.7% (51.3%, 42.2%). With one setting 10% off, at worst 82.6% and 67.2% on your map. Q1 2010 to Q4 2025, $100K once: 86.9% a year (50.3% before), max drawdown 61.7%, 27 December 2023 to 7 August 2024 (42.4%), worst 12 months −47%; 2010–17 57.8% (37.7%), 2018–25 121.3% (64.1%); 942 trades (912), in SOXL on 1,416 of 4,025 closes and GLD on 2,609. January to 27 November 2026: down 10.4% against up 1.6% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 5.3% a year with a 100% drawdown from March 1984 to March 2003.' } },
  { n: 100, name: 'CPPI', row: 191, evidence: 'moderate', numbers: [11.1, 20.5, 834, 'a share of TQQQ throughout, reset weekly', '+5.5%'],
    rules: 'In TQQQ: 3 × (account − floor), the floor 80% of the account’s highest value so far; the rest in cash. Reset the split at each week’s last close. The floor only ever rises.',
    settings: 'the fund held, the multiplier (1 to 8), the floor (50% to 98%), what the floor is a share of (the account’s highest value, or its value at the Entry growing at the cash rate plus the same share of each deposit), when the amount is reset, the fund the rest is held in, one trade per day, cash interest and trading cost.',
    source: 'Black and Perold 1992, constant-proportion portfolio insurance: the one rule here that reads the account rather than a price; 9sig is the library’s other equity-based rule.',
    pick: { rules: 'In QQQ: 6 × (account − floor), at most all of it. The rest in TQQQ.\nFloor: 78% of the account’s highest value so far.\nExample: high $100K, so the floor is $78K. At $100K: 6 × $22K = $132K, so all $100K in QQQ. At $90K: 6 × ($90K − $78K) = $72K in QQQ, $18K in TQQQ. At $78K or less: all in TQQQ.\nSo it is all QQQ within 6.4% of its high. The further the account falls from its high, the more is in TQQQ.\nReset: the split is set at every close.\nSwitch: sell and buy at the same close.\nUnder the floor: all in TQQQ until the account is back over 78% of its high.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): 6 × (account − floor) (8), the floor at 78% of the highest value (86%), the rest in TQQQ (SOXL), a switch at one close (two days). Your map: 27.3% a year, max drawdown 32.5%, 29 March to 16 June 2022 (39.9% and 37.1% before, with SOXL); with one setting 10% off, at worst 22.9% and 78.6%. 2010–17 22.1%, 2018–25 32.8%; QQQ alone on 3,435 of 4,025 closes, QQQ and TQQQ on 548, TQQQ alone on 42; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +21.9%, with a 23.4% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, four settings moved (in brackets): QQQ held (GLD) at 8 × (account − floor) (7), the floor at 86% of the peak (87%), a switch over two days (one close). Your map at 0.1%: 40.0% a year, max drawdown 37.1% (42.2%, 74.2%); with one setting 10% off, at worst 24.8% and 90.2%. $100K once, Q1 2010 to Q4 2025: 40.4% a year (49.2%), max drawdown 36.8%, 10 July to 7 August 2024 (51.1%); 2010–17 29.6% (28.0%), 2018–25 52.0% (73.8%); 1,902 trades (3,708); QQQ alone on 2,924 of 4,025 closes, QQQ and SOXL on 966, SOXL alone on 134. January to 1 December 2026: +35.4% (−14.9%). On the reconstructed prices 1983–2009 −11.5% a year (−17.9%). Before that the defaults were your pick on the map of 1 December 2026, five settings moved from your pick of 29 November (in brackets): GLD held (TQQQ), 7 × (account − floor) (5.75), the floor at 87% of the highest value (64%), reset at every close (each week’s last close), the rest in SOXL (SQQQ); a switch at one close stays. Q1 2010 to Q4 2025, $100K once: 49.2% a year, max drawdown 51.1%, 12 August to 14 October 2022 (−51.5% a year and 100% at the 29 November pick, which sank under its floor in September 2010 and held only SQQQ to $1). Your map says the same: 49.2% and 51.1% (5.4%, 40.8% for your copy with the rest in cash). With one setting 10% off, at worst 14.7% a year and a 90.0% drawdown on your map. Worst 12 months −45.3%, February 2015 to February 2016; 2010–17 28.0%, 2018–25 73.8%. With $80K and $3K a month: 50.0% a year, max drawdown 51.1% (55.2%, 45.4% at the 29 November pick). 3,708 trades in 16 years, a rebalance at almost every close. GLD is at most 91% of the account; on 370 of 4,025 closes it is all in SOXL, the longest run 66 closes, 22 July to 22 October 2015. January to 30 November 2026, $100K from the start of the year: −26.2% (−1.1% at the 29 November pick). On 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes −3.4% a year, with a 100% drawdown from September 2000 to November 2008.' } },
  { n: 101, name: 'ADX', row: 18, evidence: 'weak', numbers: [10.2, 54.2, 233, 'in TQQQ on 33% of closes', '+20.3%'],
    rules: 'Hold TQQQ while QQQ’s ADX over 14 days is above 20 and +DI is above −DI; cash otherwise. Needs QQQ’s highs and lows (from October 1985).',
    settings: 'the fund held, the signal fund (TQQQ, QQQ or SPY), the days (2 to 100), the ADX level (0 to 60), whether the trend must point up, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Wilder 1978: a direction test with a strength gate.',
    pick: { rules: 'Holds SPY while TQQQ trends strongly either way, and TQQQ otherwise.\nHold SPY: TQQQ’s ADX over 67 days is above 13.\nADX: Wilder’s smoothing on TQQQ’s daily highs and lows.\nSwitch: sell and buy at the same close.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, five settings moved (the ones before in brackets): SPY held (QLD) while TQQQ’s ADX over 67 days (5) is above 13 (37), whichever way the trend points, TQQQ otherwise (SOXL), a switch at one close (two days). Your map: 49.3% a year, max drawdown 58.0%, 16 December 2024 to 8 April 2025 (53.5% and 58.8% before, with SOXL); with one setting 10% off, at worst 36.0% and 74.1%. 2010–17 40.4%, 2018–25 58.7%; 28 switches, a sale and a purchase each; TQQQ on 3,258 of 4,025 closes, SPY on 767; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −10.7%, with a 52.6% fall from 2 June to 20 November (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), six settings moved (the textbook ones in brackets): QLD held (TQQQ) while TQQQ’s (QQQ’s) ADX over 5 days (14) is above 37 (20), whichever way the trend points (it had to point up), SOXL otherwise (cash); one trade per day as it was. Your map’s numbers, with $80K and $3K a month: 63.9% a year, max drawdown 57.9% (before: 9.2%, 52.1%); here 63.4% and 57.9% (9.3%, 52.2%). With one setting 10% off, at worst 44.5% and 77.5% on your map. Q1 2010 to Q4 2025, $100K once: 59.9% a year (10.2% before), max drawdown 57.9%, 27 December 2021 to 1 July 2022 (54.2%), worst 12 months −48%; 2010–17 37.1% (9.4%), 2018–25 86.3% (10.9%); 772 trades (235), in SOXL on 1,853 of 4,025 closes, QLD on 1,787 and cash on 385, the day between a sale and the next purchase. January to 27 November 2026: down 50.0% against up 20.3% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (TQQQ’s highs and lows before 2010 from QQQ’s, from October 1985; SOXL before 1994 from a stand-in) $100K once makes 17.2% a year with a 99.7% drawdown from March 2000 to October 2002.' } },
  { n: 102, name: 'Efficiency ratio', row: 20, evidence: 'weak', numbers: [14.0, 38.2, 340, 'in TQQQ on 30% of closes', '+17.5%'],
    rules: 'Hold TQQQ while QQQ’s efficiency ratio over the last 20 days, the net change over the sum of the daily moves, is above 0.3 and the net change is up; cash otherwise.',
    settings: 'the fund held, the signal fund, the window (2 to 300 days), the ratio (0 to 1), whether the move must be up, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Kaufman 1995: how straight the path was. Rows 21 and 22 (the vertical horizontal filter, the choppiness index) measure the same.',
    pick: { rules: 'Holds cash, and TQQQ while QQQ moves in a near straight line, up or down.\nHold TQQQ: QQQ’s efficiency ratio over the last 22 days is above 0.32, whichever way QQQ went over those days.\nEfficiency ratio: the net change over the sum of the daily moves.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, six settings moved (the ones before in brackets): TQQQ held (SOXS) while QQQ’s (BRKB’s) ratio over 22 days (45) is above 0.32 (0.22), whichever way QQQ went (up only), cash while out (TQQQ). Your map: 37.5% a year, max drawdown 33.8%, 28 November 2014 to 25 August 2015 (86.4% and 73.3% before, with SOXS and BRKB); with one setting 10% off, at worst 18.7% and 42.4%. 2010–17 28.3%, 2018–25 47.3%; 421 trades; TQQQ on 1,231 of 4,025 closes, cash on 2,794; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +65.5%, with a 29.4% fall from 2 June to 5 November (TQQQ −1.7%, 52.6%). Before that, from 2 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): SOXS held (TQQQ) while BRKB’s (SOXL’s) ratio over 45 days (17) is above 0.22 (0.1) and BRKB is up over them (whichever way), TQQQ while out (SOXL). Your map at 0.1%: 86.6% a year, max drawdown 73.3% (58.4%, 67.3%); with one setting 10% off, at worst 52.4% and 76.6%. $100K once, Q1 2010 to Q4 2025: 89.8% a year (68.2%), max drawdown 73.2%, 3 December 2019 to 20 March 2020 (66.0%); 2010–17 70.1% (43.6%), 2018–25 111.8% (97.1%); 346 trades (1,201); TQQQ on 3,097 of 4,025 closes, SOXS on 755, cash on 173. January to 1 December 2026: +12.3% (+24.6%). On the reconstructed prices 1983–2009 −11.5% a year (−10.3%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): the ratio read on SOXL (QQQ) over 17 days (20), above 0.1 (0.3), whichever way the move went (it had to be up), SOXL otherwise (cash); TQQQ held and one trade per day as they were. Your map’s numbers, with $80K and $3K a month: 72.5% a year, max drawdown 66.0% (before: 15.3%, 25.3%); here 71.9% and 66.0% (15.2%, 25.3%). With one setting 10% off, at worst 36.4% and 73.3% on your map. Q1 2010 to Q4 2025, $100K once: 68.2% a year (14.0% before), max drawdown 66.0%, 19 November 2021 to 12 May 2022 (38.2%), worst 12 months −46%; 2010–17 43.6% (10.7%), 2018–25 97.1% (17.5%); 1,202 trades (342), in TQQQ on 2,783 of 4,025 closes, SOXL on 641 and cash on 601, the day between a sale and the next purchase. January to 27 November 2026: up 14.6% against 17.5% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 13.3% a year with a 100% drawdown from March 2000 to March 2009.' } },
  { n: 103, name: 'Parabolic SAR', row: 24, evidence: 'weak', numbers: [23.4, 60.5, 318, 'in TQQQ on 64% of closes', '−9.9%'],
    rules: 'Hold TQQQ while QQQ closes above its parabolic SAR (step 0.02, cap 0.2, read on the closes); cash while it closes below.',
    settings: 'the fund held, the signal fund, the step (0.005 to 0.1), the cap (0.05 to 0.5), the closes or the highs and lows, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Wilder 1978: an accelerating trailing stop that reverses. Bare Donchian’s trailing stop is a fixed number of average moves.',
    pick: { rules: 'Holds TQQQ while QQQ closes above its parabolic SAR, and QQQ while it closes below.\nSAR: step 0.075, cap 0.05, read on the closes.\nSwitch: sell and buy at the same close.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, five settings moved (the ones before in brackets): the SAR read on QQQ (SPY), step 0.075 (0.1), cap 0.05 (0.46), QQQ while out (SOXL), a switch at one close (two days). Your map: 36.5% a year, max drawdown 59.3%, 19 November 2021 to 28 December 2022 (63.7% and 67.9% before, with SOXL); with one setting 10% off, at worst 30.6% and 64.4%. 2010–17 25.9%, 2018–25 48.1%; 246 switches, a sale and a purchase each; TQQQ on 2,751 of 4,025 closes, QQQ on 1,274; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +2.9%, with a 42.2% fall from 2 June to 15 December (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), four settings moved (the textbook ones in brackets): the SAR read on SPY (QQQ), step 0.1 (0.02), cap 0.46 (0.2), SOXL while out (cash); TQQQ held, the closes and one trade per day as they were. A step five times Wilder’s makes the SAR follow the price closely, so it flips often. Your map’s numbers, with $80K and $3K a month: 75.8% a year, max drawdown 65.8% (before: 25.5%, 60.0%); here 75.7% and 65.8% (25.3%, 60.1%). With one setting 10% off, at worst 65.2% and 72.5% on your map. Q1 2010 to Q4 2025, $100K once: 75.4% a year (23.4% before), max drawdown 65.9%, 29 November 2021 to 12 October 2022 (60.5%), worst 12 months −44%; 2010–17 68.6% (10.6%), 2018–25 82.4% (37.6%); 1,315 trades (320), in TQQQ on 2,129 of 4,025 closes, SOXL on 1,239 and cash on 657, the day between a sale and the next purchase. January to 27 November 2026: up 114.2% against −9.9% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 20.6% a year with a 100% drawdown from July 2000 to February 2009.' } },
  { n: 104, name: 'Days since the high', row: 42, evidence: 'weak', numbers: [27.3, 69.9, 28, 'in TQQQ on 80% of closes', '−14.3%'],
    rules: 'Hold TQQQ while QQQ’s highest close of the last 252 days is at most 60 trading days old; cash once it is older, until a new 252-day high.',
    settings: 'the fund held, the signal fund, the window of the high (or all days so far), the age (1 to 500 days), the way back (a new high, or the high young again as an older one rolls out of the window: row 98), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Rows 42 and 98: how long since the high, where Bare Distance from the high reads how far under it.',
    pick: { rules: 'Holds QQQ while QQQ’s 54-day high is recent, and TQQQ once that high is old.\nHold QQQ: QQQ’s highest close of the last 54 days is at most 30 trading days old.\nHold TQQQ: once it is older, until it is at most 30 trading days old again.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade (the ones before in brackets): QQQ held (GLD) while QQQ’s (SPXL’s) highest close of the last 54 days (all days so far) is at most 30 trading days old (85), back when it is that young again (at a new high), TQQQ until then as before. So it holds QQQ near its highs, and TQQQ once QQQ has gone 30 trading days without a new 54-day high. Your map: 38.2% a year (54.7%), max drawdown 50.1% (58.2%); with one setting 10% off, at worst 30.4% and 53.8%. 2010–17 37.1%, 2018–25 39.2%; 73 switches; QQQ on 3,109 of 4,025 closes, TQQQ on 843, cash on 73; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +19.5%, with a 32.1% fall (TQQQ −1.7%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (in brackets): GLD held (QQQ) while SPXL’s (SOXL’s) highest close of all days so far (the last 600) is at most 85 trading days old (195), TQQQ while out (SOXL). So it holds TQQQ through SPXL’s drawdowns until a new high, and GLD near the highs. Your map at 0.1%: 54.8% a year, max drawdown 58.2% (54.6%, 60.6%); with one setting 10% off, at worst 54.4% and 61.5%. $100K once, Q1 2010 to Q4 2025: 54.9% a year (54.8%), max drawdown 58.2%, 15 August to 28 December 2022 (60.6%); 2010–17 47.8% (35.3%), 2018–25 62.3% (77.1%); 18 trades (20); TQQQ on 3,043 of 4,025 closes, GLD on 973, cash on 9. January to 1 December 2026: −16.6% (+78.1%). On the reconstructed prices 1983–2009 −6.6% a year (−11.1%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): QQQ held (TQQQ) while SOXL’s (QQQ’s) highest close of the last 600 days (252) is at most 195 (60) trading days old, SOXL otherwise (cash), back at a new high as before; one trade per day as it was. So it buys SOXL once semiconductors have gone about nine months without a new high, and holds it until they make one. Your map’s numbers, with $80K and $3K a month: 58.0% a year, max drawdown 52.7% (before: 29.5%, 69.9%); here 57.6% and 54.3% (29.3%, 69.9%). Its worst fall is April to August 2010, where the day the $3K comes in weighs: on each month’s last close it reads 51.6%, so your map’s 52.7% lies between. With one setting 10% off, at worst 36.1% and 87.9% on your map. Q1 2010 to Q4 2025, $100K once: 54.8% a year (27.3% before), max drawdown 60.6%, 26 April to 31 August 2010 (69.9%), worst 12 months −29%; 2010–17 35.3% (25.9%), 2018–25 77.1% (28.8%); 22 trades (30), in QQQ on 2,468 of 4,025 closes and SOXL on 1,547. January to 27 November 2026: up 73.0% against −14.3% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 7.9% a year with a 100% drawdown from March 2000 to November 2008.' } },
  { n: 105, name: 'Worst day', row: 89, evidence: 'weak', numbers: [36.2, 71.3, 50, 'in TQQQ on 83% of closes', '+20.0%'],
    rules: 'Hold TQQQ unless TQQQ fell more than 10% in a day within the last 20 days; cash while it has.',
    settings: 'the fund held, the fund read, the window, the fall (−50% to −1%), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Bare big days reacts to one big day for one day; this sits out the rest of the window. Rows 86 to 88 and 90 (skewness, kurtosis, tail ratio, count of large moves) read the same recent shocks with more arithmetic.',
    pick: { rules: 'Holds TQQQ, and cash after a very bad TQQQ day.\nHold cash: TQQQ fell more than 11.5% on one of the last 21 days.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): TQQQ held unless TQQQ’s (SOXL’s) worst day over 21 days (18) is below −11.5% (−13%), cash while out (GLD). Your map: 43.4% a year, max drawdown 49.3%, 26 January to 24 December 2018 (49.6% and 37.3% before, with SOXL read and GLD while out); with one setting 10% off, at worst 39.2% and 62.4%. 2010–17 41.4%, 2018–25 45.5%; 26 trades; TQQQ on 3,650 of 4,025 closes, cash on 375; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −3.5%, with a 41.8% fall from 2 June to 5 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): TQQQ held (SOXL) unless SOXL’s (QID’s) worst day over 18 days (2) is below −13% (−1%), GLD while out (TQQQ), a switch at one close (two days). Your map at 0.1%: 49.6% a year, max drawdown 37.3% (58.9%, 66.2%); with one setting 10% off, at worst 38.2% and 65.4%. At 0.02% the 29 November pick makes more, 75.7% a year against 50.6%, with a 65.6% drawdown against 37.2%: it trades 2,006 times in 16 years against 67. $100K once, Q1 2010 to Q4 2025: 50.6% a year, max drawdown 37.2%, 20 July to 25 August 2015; 2010–17 41.6% (77.8%), 2018–25 60.2% (73.5%); TQQQ on 3,098 of 4,025 closes, GLD on 927. January to 1 December 2026: −15.9% (+19.1%). On the reconstructed prices 1983–2009 14.1% a year (−7.1%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): SOXL held (TQQQ) unless QID’s (TQQQ’s) worst day over 2 days (20) is below −1% (−10%), TQQQ then (cash); one trade per day as it was. Your map’s numbers, with $80K and $3K a month: 74.6% a year, max drawdown 65.6% (before: 37.9%, 71.2%); here 74.8% and 65.6% (37.7%, 71.2%). With one setting 10% off, at worst 51.7% and 74.0% on your map. Q1 2010 to Q4 2025, $100K once: 75.7% a year (36.2% before), max drawdown 65.6%, 20 February to 8 April 2025 (71.3%), worst 12 months −50%; 2010–17 77.8% (36.4%), 2018–25 73.5% (36.0%); 2,008 trades (52), about 125 a year: in TQQQ on 1,837 of 4,025 closes, SOXL on 1,185 and cash on 1,003, the day between a sale and the next purchase. January to 27 November 2026: up 9.5% against 20.0% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 17.3% a year with a 99.4% drawdown from March 2000 to March 2009.' } },
  // Renamed on 29 November 2026: its old name no longer said what it does at its defaults (the user: "check other
  // strategies where name does not make sense and rename accordingly"); the old one is kept for saved copies.
  { n: 106, name: 'Two-fund ratio switch', was: 'Gold against stocks', row: 109, evidence: 'weak', numbers: [8.3, 76.4, 181, 'in TQQQ on 60% of closes', '−26.9%'],
    rules: 'Hold TQQQ unless GLD over SPY is above its own 200-day average, a flight to safety; cash while it is.',
    settings: 'the fund held, the safe fund, the risk fund, the window, the mode (the ratio against its average, or the safe fund’s own return above a level: row 110), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'The library’s cross-asset readings are the SOXX-against-QQQ lag inside Min and SOXL’s lead inside Fit; gold leading stocks is new.',
    pick: { rules: 'Holds TQQQ, and cash while SPY is up strongly.\nHold cash: SPY’s return over the last 690 days is above 45.1%.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade (the ones before in brackets): a gain of more than 45.1% (46%) in the last 690 days (700); SPY read and cash then, as before. Your map: 59.5% a year, max drawdown 62.9% (56.1% and 62.9% before); with one setting 10% off, at worst 29.1% and 70.1%. 2010–17 41.5%, 2018–25 79.8%; 135 trades; TQQQ on 2,504 of 4,025 closes, cash on 1,521; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +43.7%, with a 6.5% fall (TQQQ −1.7%). Before that, from 19 December 2026, the defaults were your pick on the same map (the ones before in brackets): SPY read (BRKB), a gain of more than 46% (8.5%) in the last 700 days (46), cash then (SQQQ). Your map: 56.1% a year, max drawdown 62.9% (80.6% and 69.9% before, with SQQQ); with one setting 10% off, at worst 33.5% and 69.9%. 2010–17 41.4%, 2018–25 72.2%; 155 trades; TQQQ on 2,546 of 4,025 closes, cash on 1,479; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +40.3%, with a 6.5% fall (TQQQ −1.7%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): BRKB (QLD) read on its own return (its ratio to TQQQ against its average) over 46 days (2), above 8.5% (5%), SQQQ then (SOXL), a switch at one close (two days). Your map at 0.1%: 80.6% a year, max drawdown 69.9% (52.3%, 67.1%); with one setting 10% off, at worst 51.9% and 77.0%. $100K once, Q1 2010 to Q4 2025: 84.6% a year (73.7%), max drawdown 69.9%, 19 February to 20 March 2020 (63.6%); 2010–17 54.9% (32.1%), 2018–25 119.9% (128.3%); 216 trades (2,634); TQQQ on 3,339 of 4,025 closes, SQQQ on 686. January to 1 December 2026: −9.1% (+77.3%). On the reconstructed prices 1983–2009 −16.5% a year (−14.4%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), four settings moved (the textbook ones in brackets): QLD (GLD) against TQQQ (SPY), the ratio against its 2-day average (200), SOXL while out (cash); TQQQ held, the ratio mode and one trade per day as they were. The pick no longer reads gold: it reads one day’s Nasdaq move, so it trades about 165 times a year. Your map’s numbers, with $80K and $3K a month: 81.6% a year, max drawdown 63.6% (before: 4.9%, 74.7%); here 80.7% and 63.6% (5.2%, 74.8%). With one setting 10% off, at worst 75.9% and 83.8% on your map. Q1 2010 to Q4 2025, $100K once: 73.7% a year (8.3% before), max drawdown 63.6%, 3 January to 12 October 2022 (76.4%), worst 12 months −40%; 2010–17 32.1% (26.7%), 2018–25 128.3% (−7.4%); 2,636 trades (183), in TQQQ on 1,637 of 4,025 closes, SOXL on 1,071 and cash on 1,317, the day between a sale and the next purchase. January to 27 November 2026: up 68.1% against −26.9% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 10.9% a year with a 99.9% drawdown from July 1995 to March 2009.' } },
  { n: 107, name: 'CUSUM', row: 184, evidence: 'weak', numbers: [15.3, 81.5, 108, 'in TQQQ on 82% of closes', '−14.6%'],
    rules: 'Hold TQQQ until the running shortfall of QQQ’s daily returns below 0.1% a day passes 5%, a downside alarm; then cash, until the mirror sum above 0.1% a day passes 5%.',
    settings: 'the fund held, the signal fund, the drift (0% to 1% a day), the threshold (0.5% to 40%), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Page 1954: a change detector whose memory resets, unlike an average that always carries the whole window. The one regime model in the sheet that is a few lines of arithmetic.',
    pick: { rules: 'Holds QQQ, and TQQQ after a downside alarm in SPY until an upside one.\nSell QQQ: the running shortfall of SPY’s daily returns below 0.34% a day passes 3%.\nBack to QQQ: the mirror sum above 0.34% a day passes 3%.\nIn practice: one SPY day of about −3.3% or worse, or a few weak days in a row, moves the money to TQQQ. One of about +3.3% or better, or a few strong days in a row, moves it back.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with eleven funds left out, five settings moved (the ones before in brackets): QQQ held (TQQQ), SPY’s daily returns (TQQQ’s), 0.34% a day taken off (0.592%), alarm at 3% (2%), TQQQ while out (SOXL). So it holds QQQ, and moves to TQQQ after SPY has fallen. Your map: 45.2% a year, max drawdown 46.0%, 29 August to 24 December 2018 (84.4% and 60.8% before, with SOXL); with one setting 10% off, at worst 33.1% and 55.2%. 2010–17 40.8%, 2018–25 49.7%; 186 trades; QQQ on 2,506 of 4,025 closes, TQQQ on 1,426, cash on 93, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +9.6%, with a 33.0% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, three settings moved (in brackets): TQQQ’s daily returns (QLD’s), drift 0.592% a day (0.59%), alarm at 2% (0.5%). Your map at 0.1%: 85.0% a year either way, max drawdown 60.8% (61.2%); with one setting 10% off, at worst 65.3% and 70.3%. At 0.02% the 29 November pick makes a little more, 101.0% a year against 97.9%, with a 57.6% drawdown against 60.1%. $100K once, Q1 2010 to Q4 2025: 97.9% a year, max drawdown 60.1%, 27 December 2021 to 7 March 2022; 2010–17 77.5% (71.4%), 2018–25 120.6% (135.6%); 1,343 trades (1,651); TQQQ on 2,341 of 4,025 closes, SOXL on 1,012, cash on 672. January to 1 December 2026: +101.7% (+115.1%). On the reconstructed prices 1983–2009 −8.5% a year (−7.1%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), four settings moved (the textbook ones in brackets): QLD’s (QQQ’s) daily returns, drift 0.59% a day (0.1%), alarm at 0.5% (5%), SOXL while out (cash); TQQQ held and one trade per day as they were. Your map’s numbers, with $80K and $3K a month: 104.9% a year, max drawdown 57.6% (before: 18.6%, 81.4%); here 104.3% and 57.6% (18.3%, 81.4%). With one setting 10% off, at worst 96.5% and 60.1% on your map. Q1 2010 to Q4 2025, $100K once: 101.0% a year (15.3% before), max drawdown 57.6%, 27 December 2021 to 12 October 2022 (81.5%), worst 12 months −36%; 2010–17 71.4% (17.5%), 2018–25 135.6% (13.1%); 1,652 trades (110), in TQQQ on 2,186 of 4,025 closes, SOXL on 1,013 and cash on 826, the day between a sale and the next purchase. January to 27 November 2026: up 104.0% against −14.6% before and −6.8% for TQQQ. These are the years it was fitted on: on 1984–2025 (prices before 2010 reconstructed, SOXL before 1994 from a stand-in) $100K once makes 23.1% a year with a 99.7% drawdown from July 1995 to March 2009.' } },
].map(bareTestCard));
// #115-#119 "Bare test - …": rules this library's own studies found that had no bare form (the user, 29 November 2026:
// "add expiry date, strong friday, steady climb, down-trend late week, first trading day, add option dropdowns where
// applicable and possible ... these newly added ones call them bare test and then name"; the #115-#119 section of
// js/strategy-library-code.js). Each at the rule as its study found it until the user fits it. Numbers: this app's
// backtest, Q1 2010 to Q4 2025, $100K once, then 2026 to 27 November; buy & hold TQQQ made 40.0% a year with an 82% max
// drawdown on those years and −6.8% in 2026. The searches: scratchpad bare-new/ of that day.
const BARE_STUDY_INTRO = (study) => `Bare test (29 November 2026): from ${study}, at the rule as found there until you fit it on 2010–2025.`;
STRATEGY_LIBRARY.push(...[
  { n: 115, name: 'Expiry day', intro: BARE_STUDY_INTRO('the calendar study and the hidden-strategy search of 11 November 2026'), numbers: [55.2, 78.5, 158, 'in TQQQ on 98% of closes, SQQQ on 2%', '+50.6%'],
    rules: 'Holds TQQQ, and SQQQ on monthly options expiry day after a weak run-in.\nExpiry day: the third Friday of the month, or the Thursday before when that Friday is a holiday.\nWeak run-in: TQQQ’s 2-day RSI at the close before is under 50.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, the fund read, the RSI’s days and level (or any level), the day it is read (Thursday, for the Friday alone, or Wednesday, for the Thursday and Friday), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'TQQQ averaged about −0.5% on expiry day in every period since 1985. In the search, 1,620 of 1,728 settings were ahead of TQQQ held in both halves; the best, SQQQ on the Thursday and Friday of expiry week after TQQQ’s 3-day RSI under 70, made 74.5% a year with a 65.6% max drawdown.',
    pick: { rules: 'Holds TQQQ. In the week of the month’s third Friday, if TQQQ’s 5-day RSI closes under 60 on Wednesday: cash from that close to Friday’s close.\nThird Friday: the day monthly options expire. When it is a holiday they expire on Thursday: read on Wednesday, cash on Thursday.\nSwitch: sell and buy at the same close.',
      reported: 'Since 20 December 2026 the defaults are your pick, one setting moved: cash on the days out (SQQQ before). $10,000 once on 2010–2025, 2% on cash and 0.1% a trade: 54.5% a year, max drawdown 71.2%, 27 December 2021 to 3 November 2022 (66.6% and 68.4% before, with SQQQ); the picture did not show the map’s two figures. 2010–17 63.6%, 2018–25 45.9%; 97 times out, a sale and a purchase each; TQQQ on 3,832 of 4,025 closes, cash on 193; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +20.7%, with a 38.9% fall from 2 June to 5 November (TQQQ −1.7%, 52.6%). Before that, from 29 November 2026, the defaults were your pick on the map of 2010–2025, three settings moved (the textbook ones in brackets): the Thursday and Friday of expiry week (the expiry day), TQQQ’s 5-day RSI (2-day) under 60 (50); TQQQ held, SQQQ while out and a switch at one close as they were. Your map’s numbers, with $80K and $3K a month: 69.2% a year, max drawdown 68.4% (before: 56.5%, 78.4%); here 69.3% and 68.4% (56.3%, 78.4%). With one setting 10% off, at worst 61.3% and 68.8% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 69.9% a year, max drawdown 68.4%, 19 February to 16 March 2020; 2010–17 80.4%, 2018–25 60.0%; in TQQQ on 95% of closes, SQQQ on 5%, 194 trades. January to 27 November 2026: +77.8%.' } },
  { n: 116, name: 'Strong day', was: 'Strong Friday', intro: BARE_STUDY_INTRO('the hidden-strategy search of 11 November 2026'), numbers: [14.6, 14.1, 526, 'in TQQQ on 7% of closes, cash the rest', '+27.2%'],
    rules: 'Holds cash, and TQQQ for one session after TQQQ closes a Friday above Thursday’s high.\nBuy: a Friday close above the day before’s high.\nSell: at the next session’s close, Monday’s.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, how many sessions (1 to 10), the fund read (TQQQ, QQQ or SPY, the funds with daily highs), the weekday, the day before’s high or close, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'With TQQQ for one session, QQQ between trades made 25.7% a year against 18.7% for QQQ held, SOXX 27.1% against 21.2%, QLD 34.4% against 31.2%, each ahead in both halves. Holding past Monday lost in the November search. TQQQ’s daily highs start in February 2010.',
    pick: { rules: 'Holds TQQQ, and BRKB for 8 sessions after SPY closes a Tuesday above Monday’s high.\nBRKB: from a Tuesday close of SPY over the day before’s high; another such close within the 8 sessions extends the stay.\nBack to TQQQ: 8 sessions after the last such close.\nSwitch: sell and buy at the same close.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, one setting moved: TQQQ between trades (SOXL). Your map: 48.1% a year, max drawdown 51.4%, 20 September to 24 December 2018 (60.0% and 62.8% before, with SOXL); with one setting 10% off, at worst 48.1% and 51.4%. 2010–17 49.5%, 2018–25 46.6%; 400 switches, each at one close; BRKB on 2,047 of 4,025 closes, TQQQ on 1,978; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +67.6%, with a 31.8% fall from 11 to 20 November (TQQQ −1.7%, 52.6%; with SOXL +191.7%, fall 53.2%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here: BRKB for the trades (GLD). Your map at 0.1%: 60.0% a year, max drawdown 62.8% (51.1%, 65.3%); with one setting 10% off, at worst 60.0% and 62.8%. $100K once, Q1 2010 to Q4 2025: 66.5% a year, max drawdown 61.7%, 28 February to 30 September 2022 (57.3%, 64.3% with GLD); 2010–17 55.6% (40.1%), 2018–25 78.1% (76.6%); BRKB on 51% of closes, SOXL on 49%, 400 trades. January to 1 December 2026: +131.9%. On the reconstructed prices 1983–2009 −17.8% a year (−17.3%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): GLD for the trades (TQQQ) for 8 sessions (1) after SPY’s (TQQQ’s) Tuesday close (Friday’s) over the day before’s high, SOXL between trades (cash). So the rule now runs the other way: it holds SOXL, and gold for about two weeks after a strong Tuesday. Your map’s numbers, with $80K and $3K a month: 61.3% a year, max drawdown 64.3% (before: 15.3%, 13.3%); here 60.9% and 64.3% (15.3%, 13.4%). With one setting 10% off, at worst 61.3% and 64.3% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 57.3% a year, max drawdown 64.3%, 28 February to 30 September 2022; 2010–17 40.1%, 2018–25 76.6%; GLD on 51% of closes, SOXL on 49%, 400 trades. It beat 99% of 1,000 random gold-or-SOXL timings with the same days in gold (SOXL held: 29.8%). January to 27 November 2026: +55.2%.' } },
  { n: 117, name: 'Steady climb', intro: BARE_STUDY_INTRO('the hidden-strategy search of 11 November 2026'), numbers: [14.9, 10.4, 462, 'in TQQQ on 7% of closes, cash the rest', '+8.7%'],
    rules: 'Holds cash, and TQQQ for one session after a steady climb.\nSteady climb: TQQQ rose 3% to 8% over the last 5 days and its 2-day RSI is between 85 and 95.\nSell: at the next session’s close.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, how many sessions (1 to 10), the fund read, the rise’s days and its range (or no upper limit), the RSI’s days and range, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'In the search, 20,098 of 25,200 settings were ahead of the fund held between trades in both halves. The best: a 7-day rise of 5% to 20% with the RSI 85 or more, TQQQ for 2 sessions, SOXX between trades, 39.4% a year with a 44.4% max drawdown (SOXX held: 21.2%).',
    pick: { rules: 'Holds cash, and TQQQ for 7 sessions after a calm stretch with a dip: SPY’s 8-day change between −2.5% and +16% and its 3-day RSI between 23 and 48.\nBuy: at such a close; another one within the 7 sessions extends the stay.\nBack to cash: 7 sessions after the last such close.\nSwitch: sell and buy at the same close.',
      reported: 'The defaults are your pick on 18 December 2026, with ten funds left out, 2% on cash and 0.1% a trade. Eight settings moved (the ones before in brackets): TQQQ for the trades (SOXS) for 7 sessions (8) after SPY (SOXL) changed over 8 days by −2.5% (13.5%) to 16% with its 3-day RSI (5-day) from 23 (55) to 48 (72), cash between trades (SOXL). Your screenshot showed the settings, not the map’s numbers. Before that, the defaults were your pick on the map of 2010–2025 (29 November 2026), nine settings moved (the textbook ones in brackets): SOXS for the trades (TQQQ) for 8 sessions (1) after SOXL (TQQQ) rose over 8 days (5) by 13.5% (3%) to 16% (8%) with its 5-day RSI (2-day) from 55 (85) to 72 (95), SOXL between trades (cash). So the rule now runs the other way: it holds SOXL, and shorts semis after a fast run-up. Your map’s numbers, with $80K and $3K a month: 140.0% a year, max drawdown 72.5% (before: 16.0%, 10.0%); here 139.2% and 72.5% (15.9%, 10.0%). With one setting 10% off, at worst 7.9% and 90.8% on your map: it sits on a narrow peak. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 134.5% a year, max drawdown 72.5%, 4 to 20 March 2020; 2010–17 61.1%, 2018–25 241.1%; SOXL on 87% of closes, SOXS on 13%, 120 trades. January to 27 November 2026: +432.8%.' } },
  { n: 118, name: 'Down-trend late week', intro: BARE_STUDY_INTRO('the weekday study of 23 November 2026'), numbers: [59.6, 60.5, 579, 'in TQQQ on 87% of closes, cash on 13%', '+141.4%'],
    rules: 'Holds TQQQ, and cash for Thursday and Friday sessions while TQQQ is under its 50-day average.\nDown trend: TQQQ’s close the session before is under the average of its last 50 closes.\nOut on: each Thursday and Friday session after such a close.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, the weekdays sat out, the fund read, the line’s days and whether it is an average or a median, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Close to the core of Min - late-week TQQQ, without its RSI skip, lag rule and weekend check. The November study found most of the down-trend Thursday and Friday weakness in options expiry week. In the search, the best of 2,160 settings was SQQQ on Thursday and Friday while QQQ is under its 40-day median: 67.0% a year, max drawdown 70.0%, ahead in both halves.',
    pick: { rules: 'Holds TQQQ, and cash for a Thursday, Friday or Monday that follows a QQQ close under its 15-day median.\nExample: QQQ is under the median at Wednesday’s close, so Thursday is in cash. Under it at Friday’s close, so Monday is in cash.\nMedian: the middle one of its last 15 closes.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): out on Thursday, Friday and Monday (Thursday and Friday), read on QQQ (SPY) against its 15-day median (87-day), cash while out (QID). Your map: 54.2% a year, max drawdown 47.5%, 19 November 2021 to 8 March 2022 (56.3% and 46.4% before); with one setting 10% off, at worst 50.6% and 53.1%. 2010–17 39.7%, 2018–25 70.2%; 797 trades; TQQQ on 3,212 of 4,025 closes, cash on 813; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −19.7%, with a 58.6% fall from 2 June to 15 December (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (2 December 2026), fitted at a 0.1% trading cost and kept at 0.02% here; seven settings moved (the 29 November pick in brackets): TQQQ held (SOXL), QID while out (SOXS), Thursday and Friday (Wednesday to Friday), read on SPY (QID) against its 85-day median (2-day average), a switch over two days (one close). Your map at 0.1%: 55.9% a year, max drawdown 47.4% (before: 50.4%, 54.6%); with one setting 10% off, at worst 51.6% and 56.4%. Here at 0.1%, with $80K and $3K a month: 57.2% and 47.3%. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 62.4% a year, max drawdown 43.3%, 15 August 2022 to 6 January 2023; 2010–17 51.6%, 2018–25 74.0%; TQQQ on 87% of closes, cash on 9%, QID on 4%, 736 trades. Since 3 December 2026 the line is 87 days (85), your next pick on that map: at 0.1% 56.6% a year, max drawdown 46.2% (55.9%, 47.4%); at 0.02% the 85-day line made 61.7% with a 44.6% drawdown. The 29 November pick made 85.4% a year with an 83.5% drawdown. January to 1 December 2026: +45.5%.' } },
  // #119 hidden (the user, 2026-11-30, the same request as #62): at its pick it is Bare month-end dip with the dip filter at
  // 0-100%, in at the 6th to last close, out at the 2nd session's: the same value every day from 1985.
  { n: 119, hidden: true, name: 'First trading day', intro: BARE_STUDY_INTRO('the calendar study of 11 November 2026'), numbers: [8.8, 22.7, 384, 'in TQQQ on 5% of closes, cash the rest', '+6.3%'],
    rules: 'Holds cash, and TQQQ for the first session of each month.\nBuy: at the last close of the month before.\nSell: at the first session’s close.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, how many sessions (1 to 10), the start day (1st to 5th, or last to 5th to last for a turn-of-the-month window), the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'The first trading day was strong in every period of the calendar study, +0.30% above the average day on 2010–2025. Small alone. In the search, from the 3rd to last trading day for 5 sessions with QLD between trades made 35.0% a year against 31.2% for QLD held.',
    pick: { rules: 'Holds SOXX, and TQQQ over the turn of the month: 7 sessions from the 5th to last trading day.\nIn: from the close before the 5th to last trading day.\nOut: after the new month’s 2nd session.\nSwitch: between two funds, sell at one close and buy at the next, so the first session of each window is spent in cash.',
      reported: 'The defaults are your pick on the map of 2010–2025 (29 November 2026), four settings moved (the textbook ones in brackets): TQQQ for 7 sessions (1) from the 5th to last trading day (the 1st), SOXX between trades (cash), a switch over two days (at one close). So it now holds TQQQ over the turn of the month, the last five sessions and the first two, and SOXX the rest. Your map’s numbers, with $80K and $3K a month: 35.1% a year, max drawdown 46.9% (before: 7.6%, 20.2%); here 35.0% and 46.9% (7.7%, 20.4%). With one setting 10% off, at worst 35.1% and 46.9% on your map: flat around the pick. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 33.3% a year, max drawdown 47.1%, 29 March to 3 November 2022; 2010–17 31.4%, 2018–25 35.3%; SOXX on 62% of closes, TQQQ on 29%, cash on 10%, 768 trades. January to 27 November 2026: +17.3%.' } },
  // #120 and #121: the two of the bare search of 29 November 2026 that beat random timing with the same days in TQQQ in
  // both halves of 2010-2025 (the user: "and try to find more bare strategies please").
  { n: 120, name: 'Bollinger dip-buy', intro: BARE_STUDY_INTRO('the bare search of 29 November 2026'), numbers: [21.5, 52.4, 210, 'in TQQQ on 16% of closes, cash the rest', '+36.1%'],
    rules: 'Holds cash, and TQQQ from a QQQ close under its lower Bollinger band until a close back over its average.\nLower band: 2 standard deviations under QQQ’s 10-day average.\nSell: the first close over that average.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, the fund read, the deviations (0.5 to 4), the band’s days, the middle line or the upper band to sell at, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (16%), it beat 100% of 2,000 draws on 2010–2017 but only 59% on 2018–2025. It also held on the reconstructed 1985–2009 prices: 12.2% a year against 4.0% in cash. A cousin of Bare RSI(2) dip-buy.',
    pick: { rules: 'Holds QQQ, and TQQQ from a TQQQ close more than 2.75 deviations under its 210-day average until a close that far over it.\nDip: TQQQ closes more than 2.75 standard deviations under the average of its last 210 closes.\nBack to QQQ: the first TQQQ close more than 2.75 standard deviations over that average.\nSwitch: between two funds, sell at one close and buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with eleven funds left out, six settings moved (the ones before in brackets): TQQQ for the trades (SOXL) from a close of TQQQ (SOXX) more than 2.75 deviations (0.5) under its 210-day average (3-day), sold that far over the average (over the average), QQQ between trades (TQQQ). Your map: 41.9% a year, max drawdown 43.1%, 23 April to 2 July 2010 (the defaults before: 62.0% and 71.4%, with SOXL); with one setting 10% off, at worst 31.7% and 62.1%. 2010–17 42.8%, 2018–25 41.1%; 16 trades; QQQ on 2,741 of 4,025 closes, TQQQ on 1,276, cash on 8, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +23.0%, with a 33.5% fall from 28 January to 30 March (TQQQ −1.7%, 52.6%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) from a close of SOXX (QQQ) more than 0.5 deviations (2) under its 3-day average (10-day), TQQQ between trades (cash); the middle line to sell at and a switch over two days as they were. So it holds TQQQ, and swaps it for SOXL on every short semis dip. Your map’s numbers, with $80K and $3K a month: 82.0% a year, max drawdown 68.6% (before: 20.3%, 51.7%); here 81.7% and 68.6% (20.4%, 51.7%). With one setting 10% off, at worst 58.2% and 79.1% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 80.2% a year, max drawdown 68.6%, 4 May to 3 November 2022; 2010–17 67.3%, 2018–25 94.0%; TQQQ on 49% of closes, SOXL on 27%, cash on 25% (the day between a sale and the purchase after it), 1,982 trades. January to 27 November 2026: +0.1%.' } },
  { n: 121, name: 'Weekly reversal', intro: BARE_STUDY_INTRO('the bare search of 29 November 2026'), numbers: [26.8, 57.5, 401, 'in TQQQ on 41% of closes, cash the rest', '−2.1%'],
    rules: 'Holds cash, and TQQQ for the week after a week QQQ ended down.\nDown week: QQQ’s last close of the week is under its last close of the week before.\nHeld: from that close to the next week’s last close, where the rule asks again.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, a week or a month, the fund read, down (a reversal) or up (a continuation), by how much (0% to 15%), the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (41%), it beat 94% of 2,000 draws on 2010–2025, 95% on 2010–2017 and 75% on 2018–2025. The month version beat 96% overall but only 56% on 2018–2025. Before 2010 neither held.',
    pick: { rules: 'Holds QQQ, and TQQQ for the week after a week SPY ended down more than 2.5%.\nDown week: SPY’s last close of the week more than 2.5% under its last close of the week before.\nHeld: from that close to the next week’s last close, where the rule asks again.\nSwitch: between two funds, sell at one close and buy at the next.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): TQQQ for the trades (SOXL) after a week SPY (TQQQ) ended down by more than 2.5% (9.2%), QQQ between trades (QLD). Your map: 27.5% a year, max drawdown 36.7%, 15 August to 9 November 2022 (42.5% and 49.2% before, with SOXL and QLD); with one setting 10% off, at worst 23.9% and 43.6%. 2010–17 16.7%, 2018–25 39.3%; 112 switches, a sale and a purchase each; QQQ on 3,649 of 4,025 closes, TQQQ on 264, cash on 112; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +6.1%, with a 28.6% fall from 2 June to 25 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the level was 9.2% (9%), your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here. Your map at 0.1%: 42.6% a year, max drawdown 49.2% (40.9%, 49.2%); with one setting 10% off, at worst 38.4% and 59.3%. $100K once, Q1 2010 to Q4 2025: 44.5% a year, max drawdown 48.8%, 15 August to 17 October 2022; 2010–17 35.0%, 2018–25 54.6%; QLD on 89% of closes, SOXL on 8%, cash on 3%, 260 trades. January to 1 December 2026: −37.8% either way. Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), four settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) after a week TQQQ (QQQ) ended down by more than 9% (0%), QLD between trades (cash); a week and a switch over two days as they were. Your map’s numbers, with $80K and $3K a month: 45.1% a year, max drawdown 48.8% (before: 27.2%, 56.5%); here 44.9% and 48.8% (27.2%, 56.5%). With one setting 10% off, at worst 42.7% and 56.9% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 42.8% a year, max drawdown 48.8%, 15 August to 17 October 2022; 2010–17 34.9%, 2018–25 51.1%; QLD on 88% of closes, SOXL on 8%, cash on 3%, 272 trades. January to 27 November 2026: −39.9%.' } },
  // #122-#124: rules found on the web the same day (the user: "can you try to find more bare strategies? surf the web and
  // really try to find them") that beat random timing with the same days in TQQQ on 2010-2025 and both its halves; the
  // three of five the user chose ("let's include these three, don't forget to add bare-test to them").
  { n: 122, name: 'IBS and RSI dip', intro: BARE_STUDY_INTRO('Quantified Strategies’ “Nasdaq (QQQ) Mean Reversion”, found in the web search of 29 November 2026'), numbers: [23.9, 40.6, 198, 'in TQQQ on 9% of closes, cash the rest', '+63.2%'],
    rules: 'Holds cash, and TQQQ from a QQQ close low in its day’s range with a low RSI, until a close over the day before’s high.\nBuy: QQQ closes in the bottom 0.25 of its day’s range (an IBS under 0.25) with its 5-day RSI under 25.\nSell: the first close over the day before’s high.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, the fund read (TQQQ, QQQ or SPY, the funds with daily highs and lows), the IBS level, the RSI’s days and level, the day before’s high or close to sell at, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (9%), it beat 100% of 1,000 draws on 2010–2025 and in both halves, and on 1999–2009 (QQQ’s highs and lows start in 1999) it made 51.6% a year where TQQQ held lost 39.5%, again beating 100%. TQQQ before 2010 is reconstructed from QQQ.',
    pick: { rules: 'Holds QQQ, and TQQQ from a QQQ close in the bottom half of its day’s range with its 12-day RSI under 38, until a close over the day before’s close.\nBuy TQQQ: QQQ closes in the bottom 0.5 of its day’s range (an IBS under 0.5) with its 12-day RSI under 38.\nBack to QQQ: the first QQQ close over the day before’s close.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, six settings moved (the ones before in brackets): TQQQ for the trades (SOXL), read on QQQ (SPY), its 12-day RSI (13-day) under 38 (45), sold over the day before’s close (high), QQQ between trades (QLD). Your map: 35.3% a year, max drawdown 26.7%, 16 February to 8 August 2011 (61.1% and 48.6% before); with one setting 10% off, at worst 22.3% and 42.4%. 2010–17 17.8%, 2018–25 55.4%; 422 trades; QQQ on 3,671 of 4,025 closes, TQQQ on 143, cash on 211, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +1.8%, with a 36.8% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): read on SPY (TQQQ), its 13-day RSI (2-day) under 45 (35), sold over the day before’s high (close), QLD between trades (GLD), a switch over two days (one close). Your map at 0.1%: 61.3% a year, max drawdown 48.6% (49.5%, 52.0%); with one setting 10% off, at worst 49.8% and 57.2%. $100K once, Q1 2010 to Q4 2025: 67.1% a year, max drawdown 47.9%, 15 August to 12 October 2022 (67.0%, 50.0%); 2010–17 60.3% (27.5%), 2018–25 74.2% (118.7%); QLD on 78% of closes, SOXL on 14%, cash on 9%, 698 trades (1,104). January to 1 December 2026: +12.4% (+47.0%). On the reconstructed prices 1983–2009 18.3% a year (−14.2%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), eight settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) from a close of TQQQ (QQQ) in the bottom 0.5 (0.25) of its day’s range with its 2-day (5-day) RSI under 35 (25), sold over the day before’s close (high), GLD between trades (cash), a switch at one close (over two days). Your map’s numbers, with $80K and $3K a month: 71.7% a year, max drawdown 46.7% (before: 24.2%, 40.5%); here 71.1% and 47.3% (24.2%, 40.5%). With one setting 10% off, at worst 64.3% and 50.4% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 67.0% a year, max drawdown 50.0%, 8 April to 8 August 2011; 2010–17 27.5%, 2018–25 118.7%; GLD on 75% of closes, SOXL on 25%, 1,104 trades.' } },
  { n: 123, name: 'Williams %R dip', intro: BARE_STUDY_INTRO('Quantified Strategies’ Williams %R strategy, found in the web search of 29 November 2026'), numbers: [28.8, 41.5, 371, 'in TQQQ on 17% of closes, cash the rest', '+41.0%'],
    rules: 'Holds cash, and TQQQ from a close with QQQ’s Williams %R very low, until it recovers.\nWilliams %R: where the close sits between the highest high and lowest low of the last 5 days, −100 at the low.\nBuy: a close with the %R under −90.\nSell: a close with the %R over −30, or a close over the day before’s high.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, the fund read (TQQQ, QQQ or SPY), the %R’s days, the buy and sell levels, whether a close over the day before’s high sells too, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (17%), it beat 100% of 1,000 draws on 2010–2025, 99% on 2010–2017 and 100% on 2018–2025; on 1999–2009, 32.5% a year against −39.5% for TQQQ held. Over 10 days in place of 5: 30.1% on 2010–2025, 49.4% on 1999–2009.',
    pick: { rules: 'Holds cash, and TQQQ from a close with TQQQ’s 2-day Williams %R under −81, until it recovers.\nBuy TQQQ: a close with the %R under −81, TQQQ in the bottom fifth of its 2-day range.\nSell: a close with the %R over −6, TQQQ at the top of its 2-day range.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, with eleven funds left out, seven settings moved (the ones before in brackets): TQQQ for the trades (SOXL) from a close with TQQQ’s (QQQ’s) 2-day (15-day) %R under −81 (−51) until a %R over −6 (−75), with no sale on a close over the day before’s high (such a close sold too), cash between trades (TQQQ). Run here on those terms: 53.1% a year, max drawdown 51.6%, 20 February to 8 April 2025 (81.5% and 58.0% before, with SOXL); with one setting 10% off, at worst 41.0% and 58.9% on your map. 2010–17 35.2%, 2018–25 73.3%; 510 trades; TQQQ on 2,097 of 4,025 closes, cash on 1,928; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −6.4%, with a 39.6% fall from 18 June to 20 November (TQQQ −1.7%, 52.6%). Your first pick that day sold over −5: 53.2% a year and a 58.7% drawdown on your map, at worst 39.4% and 66.8%; 2026 to 17 December +3.7%. Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) from a close with QQQ’s 15-day (5-day) %R under −51 (−90) until a %R over −75 (−30), TQQQ between trades (cash); the close over the day before’s high and a switch over two days as they were. The sale level is under the buy level, so most trades end at the next close. Your map’s numbers, with $80K and $3K a month: 93.3% a year, max drawdown 56.1% (before: 30.7%, 41.4%); here 93.2% and 56.1% (30.5%, 41.5%). With one setting 10% off, at worst 76.8% and 71.2% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 92.7% a year, max drawdown 56.1%, 19 November 2021 to 11 May 2022; 2010–17 66.9%, 2018–25 123.9%; TQQQ on 71% of closes, SOXL on 15%, cash on 14% (the day between a sale and the purchase after it), 1,148 trades. January to 27 November 2026: +30.5%.' } },
  { n: 124, name: 'Rubber band', intro: BARE_STUDY_INTRO('Quantified Strategies’ “Rubber Band” mean reversion as its free articles describe it (the published rules are behind a paywall), found in the web search of 29 November 2026'), numbers: [29.4, 45.8, 392, 'in TQQQ on 18% of closes, cash the rest', '+20.6%'],
    rules: 'Holds cash, and TQQQ from a QQQ close stretched far under its recent high, until a close over the day before’s high.\nStretched: more than 2.5 average day ranges of the last 25 days under the 10-day high, and in the bottom 0.3 of the day’s range.\nSell: the first close over the day before’s high.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, the fund read (TQQQ, QQQ or SPY), the ranges under the high, the range’s days, the high’s days, the IBS level (or any), the day before’s high or close to sell at, the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (18%), it beat 100% of 1,000 draws on 2010–2025, 100% on 2010–2017 and 95% on 2018–2025; on 1999–2009, 50.7% a year against −39.5% for TQQQ held.',
    pick: { rules: 'Holds QQQ, and TQQQ from an SPY close far under its recent high, until a close over the day before’s high.\nBuy TQQQ: SPY closes below its high by more than 3.5 times its average daily range, in the lower 0.52 of that day’s range.\nThe high: of the last 19 days. The range: a day’s high minus its low, averaged over 6 days.\nBack to QQQ: SPY closes above the day before’s high.\nSwitch: between two funds, sell at one close and buy at the next.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): TQQQ held (SOXL) under its 19-day high (22), in the bottom 0.52 (0.45) of its day’s range, QQQ between trades (TQQQ). Your map: 45.5% a year (76.8%), max drawdown 37.3% (57.3%); with one setting 10% off, at worst 38.9% and 42.6%. Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, seven settings moved (in brackets): read on SPY (TQQQ), more than 3.5 (0.5) average day ranges of the last 6 days (11) under its 22-day high (5-day), in the bottom 0.45 (0.55) of its day’s range, sold over the day before’s high (close), TQQQ between trades (GLD). Your map at 0.1%: 77.0% a year, max drawdown 57.3% (59.8%, 48.9%); with one setting 10% off, at worst 66.9% and 64.7%. $100K once, Q1 2010 to Q4 2025: 81.7% a year, max drawdown 56.7%, 29 August 2018 to 3 January 2019 (80.4%, 43.3%); 2010–17 62.2% (24.8%), 2018–25 103.4% (160.7%); TQQQ on 84% of closes, SOXL on 9%, cash on 6%, 514 trades (2,424). January to 1 December 2026: +25.2% (−23.9%). On the reconstructed prices 1983–2009 1.9% a year (−14.8%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), eight settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) from a close of TQQQ (QQQ) more than 0.5 (2.5) average day ranges of the last 11 days (25) under its 5-day high (10-day), in the bottom 0.55 (0.3) of its day’s range, sold over the day before’s close (high), GLD between trades (cash); a switch over two days as it was. So the band is short now: it buys SOXL on small dips. Your map’s numbers, with $80K and $3K a month: 87.1% a year, max drawdown 40.0% (before: 29.2%, 44.6%); here 86.3% and 40.3% (29.2%, 44.7%). With one setting 10% off, at worst 58.8% and 50.4% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 80.4% a year, max drawdown 43.3%, 26 September 2014 to 25 August 2015; 2010–17 24.8%, 2018–25 160.7%; GLD on 47% of closes, SOXL on 23%, cash on 30% (the day between a sale and the purchase after it), 2,424 trades. January to 27 November 2026: −23.0%.' } },
  // #125 and #126: two near misses of the same search, added at the user's word ("let's add these two, add as test").
  { n: 125, name: 'Pullback in an up trend', intro: BARE_STUDY_INTRO('the bare search of 29 November 2026'), numbers: [30.8, 68.7, 450, 'in TQQQ on 53% of closes, cash the rest', '−18.7%'],
    rules: 'Holds cash, and TQQQ for 5 sessions after a QQQ pullback in an up trend.\nPullback: QQQ closes under its lowest close of the 3 before it while over its 200-day average.\nHeld: 5 sessions; another pullback in that time extends it.\nSwitch: between two funds, sell at one close and buy at the next.',
    settings: 'the fund held, how many sessions (1 to 10), the fund read, the closes the low is taken over, the trend average’s days (or off), the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'Against random timing with the same days in TQQQ (53%), it beat 94% of 1,000 draws on 2010–2025 but only 39% on 2010–2017 (99% on 2018–2025); on 1985–2009, 7.8% a year, beating 68%. A near miss of the search.',
    pick: { rules: 'Holds SPY, and TQQQ for 9 sessions after SPY closes under its lowest close of the 5 before it while over its 207-day average.\nPullback: SPY closes under the lowest of its 5 closes before, and over its 207-day average; another one within the 9 sessions extends the stay.\nBack to SPY: 9 sessions after the last pullback.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, five settings moved (the ones before in brackets): TQQQ (SOXL) for 9 sessions (5) after SPY (BRKB) closed under its lowest close of the 5 before it, over its 207-day average, SPY between trades (BRKB), a switch over two days (one close). Your map: 34.6% a year, max drawdown 42.0%, 19 November 2021 to 12 October 2022 (63.8% and 59.0% before); with one setting 10% off, at worst 29.0% and 50.4%. 2010–17 27.9%, 2018–25 41.7%; 462 trades; TQQQ on 2,095 of 4,025 closes, SPY on 1,699, cash on 231, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −19.0%, with a 48.1% fall from 6 October to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your next pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, one setting moved: the trend average over 207 days (210). Your map at 0.1%: 63.8% a year, max drawdown 59.0% (63.5%, 59.0%). $100K once, Q1 2010 to Q4 2025: 70.2% a year, max drawdown 58.4% (69.9%, 58.4%), 14 January to 13 June 2022; 2010–17 67.7% (68.6%), 2018–25 72.7% (71.2%); BRKB on 59% of closes, SOXL on 41%, 383 trades (the same). January to 2 December 2026: −18.6% (−8.9%). Before that the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (in brackets): SOXL for 5 sessions (1) after BRKB (SPXL) closed under its lowest close of the 5 (6) before it, over its 210-day average (no trend filter), BRKB between trades (TQQQ), a switch at one close (two days). Your map at 0.1%: 63.5% a year, max drawdown 59.0% (64.8%, 62.1%); with one setting 10% off, at worst 52.0% and 67.6%. At 0.02% the 29 November pick makes more, 73.6% a year against 69.9%, with a 59.5% drawdown against 58.4%. $100K once, Q1 2010 to Q4 2025: 69.9% a year, max drawdown 58.4%, 14 January to 13 June 2022; 2010–17 68.6% (45.7%), 2018–25 71.2% (108.2%); BRKB on 59% of closes, SOXL on 41%, 383 trades (1,039). January to 1 December 2026: −9.3% (+41.6%). On the reconstructed prices 1983–2009 10.4% a year (8.2%). Before that the defaults were your pick on the map of 2010–2025 (29 November 2026), six settings moved (the textbook ones in brackets): SOXL for the trades (TQQQ) for 1 session (5) after SPXL (QQQ) closed under its lowest close of the 6 (3) before it, with no trend filter (over its 200-day average), TQQQ between trades (cash); a switch over two days as it was. So it holds TQQQ, steps out to cash for the session after a short SPXL pullback, and into SOXL when the pullback goes on. Your map’s numbers, with $80K and $3K a month: 75.4% a year, max drawdown 59.5% (before: 38.4%, 56.8%); here 75.2% and 59.5% (37.8%, 56.8%). With one setting 10% off, at worst 72.7% and 62.0% on your map: flat around the pick. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 73.6% a year, max drawdown 59.5%, 27 December 2021 to 12 October 2022; 2010–17 45.7%, 2018–25 108.2%; TQQQ on 78% of closes, cash on 13%, SOXL on 9%, 1,039 trades. January to 27 November 2026: +30.2%.' } },
  // #126 hidden (the user, 2026-11-30, the same request as #62): at its pick (1 day) it is Bare Pullback in an up trend
  // over 1 close with no trend filter, and Bare Short-term reversal over 1 day under 0%: the same value every day from 1985.
  { n: 126, hidden: true, name: 'Down days in a row', intro: BARE_STUDY_INTRO('the up and down days study of 23 November 2026'), numbers: [19.9, 34.9, 395, 'in TQQQ on 8% of closes, cash the rest', '+39.7%'],
    rules: 'Holds cash, and TQQQ for one session after 3 down closes in a row.\nDown close: TQQQ closes under the close before.\nBuy: at the third down close in a row; a fourth holds it a session more.\nSell: at the next session’s close.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, how many sessions (1 to 10), the fund read, the down closes in a row (1 to 10), the fund held between trades, one trade per day, cash interest and trading cost.',
    source: 'The session after 3 down days in a row averaged +0.99% for TQQQ in the November study. Against random timing with the same days in TQQQ (8%), it beat 100% of 1,000 draws on 2010–2025, 86% on 2010–2017 and 100% on 2018–2025; on 1985–2009, 16.2% a year, beating 99%.',
    pick: { rules: 'Holds SOXL, and SPXL after QQQ up days.\nUp day: SQQQ closes under the close before.\nThe switch takes two days, so the session after a single up day is spent in cash, and SPXL is held from the second up day in a row.\nBack to SOXL: after the first QQQ down day.',
      reported: 'The defaults are your pick on the map of 2010–2025 (29 November 2026), five settings moved (the textbook ones in brackets): SPXL for the trades (TQQQ) for one session as before, after SQQQ (TQQQ) closed down 1 day (3) in a row, SOXL between trades (cash), a switch over two days (at one close). SQQQ down is a QQQ up day, so the rule now runs the other way: it follows up days into SPXL. Your map’s numbers, with $80K and $3K a month: 73.2% a year, max drawdown 59.2% (before: 21.5%, 31.5%); here 72.3% and 59.2% (21.3%, 31.8%). With one setting 10% off, at worst 31.7% and 81.8% on your map. These are the years it was fitted on, so they are no test of it. $100K once, Q1 2010 to Q4 2025: 64.8% a year, max drawdown 59.2%, 3 January to 12 October 2022; 2010–17 24.6%, 2018–25 117.9%; SPXL on 41% of closes, SOXL on 27%, cash on 33%, 2,638 trades. January to 27 November 2026: +55.6%.' } },
].map(bareTestCard));
// #135-#144 "Bare test - …": rules from published research (the user, 3 December 2026: "surf the web and list most
// promising 20 candidates for bare strategies, that are genuinely new ... I want to see a genuine edge in them", then
// "let's do all strong and medium and #16, remember to start them with bare test, also remember to include options at
// relevant places"). Each at its paper's settings until the user fits it on 2010–2025; the #135-#144 section of
// js/strategy-library-code.js. Numbers: this app's backtest, Q1 2010 to Q4 2025, $100K once, then 2026 to 2 December;
// buy & hold TQQQ made 40.0% a year with an 82% max drawdown on those years and −0.3% in 2026.
const BARE_RESEARCH_INTRO = (paper) => `Bare test (3 December 2026): from ${paper}, at its settings there until you fit it on 2010–2025.`;
// Once fitted, each is named "Bare - <name>" (the user, 3 December 2026: "just call it bare - downside volatility and
// keep doing the same convention for next 9 strategies I'll paste").
const BARE_RESEARCH_PICK_PREFIX = 'Bare - ';
STRATEGY_LIBRARY.push(...[
  { n: 135, name: 'Downside volatility', intro: BARE_RESEARCH_INTRO('Wang and Yan (J. Banking & Finance 2021)'), through: '2 December', numbers: [31.8, 41.3, 100, 'in TQQQ on 73% of closes, cash on 27%', '+3.7%'],
    rules: 'Holds TQQQ while QQQ’s downside swing over the last 21 days is under 15% a year; cash otherwise.\nDownside swing: the size of its down days; up days count as 0. Example: −2%, +3%, −1%, +2% is 1.1% a day, 18% a year.\nChecked: daily.',
    settings: 'the fund held, the fund read, the window (2 to 750 days), the level (2% to 150% a year), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Scaling by downside swings beat scaling by all swings out of sample, in 70 of 103 portfolios. Bare volatility targeting counts up days too.',
    pick: { rules: 'Holds TQQQ while TQQQ’s downside swing over the last 23 days is under 52% a year; QQQ otherwise.\nDownside swing: the size of its down days; up days count as 0. Example: −2%, +3%, −1%, +2% is 1.1% a day, 18% a year.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, five settings moved (the ones before in brackets): TQQQ held (GLD) while TQQQ’s (GLD’s) downside swing over 23 days (280) is under 52% a year (10.5%), QQQ while out (TQQQ). So it holds TQQQ while TQQQ’s down days are small, and QQQ while they are big. Your map: 44.9% a year, max drawdown 44.3%, 19 November 2021 to 28 December 2022 (52.1% and 43.1% before); with one setting 10% off, at worst 34.3% and 63.5%. 2010–17 47.8%, 2018–25 42.1%; 112 trades; TQQQ on 3,156 of 4,025 closes, QQQ on 813, cash on 56, the day between a sale and the next purchase; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +8.7%, with a 40.1% fall from 2 June to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (the paper’s in brackets): GLD held (TQQQ) while GLD’s (QQQ’s) downside swing over 280 days (21) is under 10.5% a year (15%), TQQQ while out (cash). So it holds gold while gold’s down days are small, and TQQQ while they are big. Your map at 0.1%: 52.2% a year, max drawdown 43.1% (31.1%, 41.5%); with one setting 10% off, at worst 29.2% and 81.7%. Q1 2010 to Q4 2025, $100K once: 52.7% a year, max drawdown 43.1%, 23 April to 2 July 2010 (31.8%, 41.3%); 2010–17 42.9% (41.5%), 2018–25 63.1% (22.7%); 68 trades (100); TQQQ on 2,239 of 4,025 closes, GLD on 1,752, cash on 34. January to 3 December 2026: +3.0% (+3.7%), in TQQQ on every close, so its 52.6% fall from 2 June to 20 November is TQQQ’s. Before that, the paper’s settings: Wang and Yan (J. Banking & Finance 2021). Scaling by downside swings beat scaling by all swings out of sample, in 70 of 103 portfolios.' } },
  { n: 136, name: 'Fed-cycle weeks', intro: BARE_RESEARCH_INTRO('Cieslak, Morse and Vissing-Jorgensen (J. Finance 2019)'), through: '2 December', numbers: [23.1, 61.8, 791, 'in TQQQ on 53% of closes, cash on 47%', '+30.2%'],
    rules: 'Holds TQQQ in the even weeks of the Fed’s meeting cycle, cash in the odd ones.\nWeeks: week 0 is the day before a scheduled Fed meeting to three days after; week 1 the next five trading days, and so on to the next meeting.\nMeetings: every scheduled meeting from 1994 to December 2026, from the Fed’s calendars. Before 1994 there is no reading: cash.',
    settings: 'the fund held, even or odd weeks, the weeks moved up to 3 trading days either way, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'On 1994–2016 the even weeks earned the whole stock premium (Sharpe 0.92 against 0.45 held throughout); 2017 on is after the paper. Here 2010–17 made 42.3% a year and 2018–25 6.4%.',
    pick: { rules: 'Holds TQQQ in the even weeks of the Fed’s meeting cycle, and QQQ in the odd ones.\nWeeks: week 0 starts one trading day after the day before a scheduled Fed meeting and lasts five trading days; week 1 is the next five, and so on to the next meeting.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, three settings moved (the ones before in brackets): TQQQ in the even weeks (QLD), QQQ in the odd ones (QLD), the weeks moved one trading day later (0). Your map: 23.8% a year, max drawdown 50.3%, 15 August to 14 October 2022 (31.2% and 63.7% before, with QLD held on every close); with one setting 10% off, at worst 12.2% and 67.3%. 2010–17 29.7%, 2018–25 18.2%; 787 switches, a sale and a purchase each; TQQQ on 1,754 of 4,025 closes, QQQ on 1,484, cash on 787; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +13.7%, with a 26.9% fall from 15 June to 20 November (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, two settings moved (the paper’s in brackets): QLD in the even weeks (TQQQ), QLD in the odd ones (cash). The same fund both ways, so it holds QLD on every close and never trades: QLD bought and held, the Fed rule doing nothing. Your map at 0.1%: 31.2% a year, max drawdown 63.7% (18.3%, 63.4%); with one setting 10% off, at worst 31.2% and 63.7%, since the weeks move nothing. Q1 2010 to Q4 2025, $100K once: 31.2% a year, max drawdown 63.7%, 19 November 2021 to 28 December 2022 (23.1%, 61.8%); 2010–17 33.3% (42.3%), 2018–25 29.2% (6.4%); no trades (791). January to 3 December 2026: +9.2% (+30.3%). Before that, the paper’s settings: Cieslak, Morse and Vissing-Jorgensen (J. Finance 2019). On 1994–2016 the even weeks earned the whole stock premium (Sharpe 0.92 against 0.45 held throughout).' } },
  { n: 137, name: 'Fed direction', intro: BARE_RESEARCH_INTRO('Jensen, Mercer and Johnson (JFE 1996) and Conover et al. (FAJ 2005)'), through: '2 December', numbers: [29.3, 69.9, 4, 'in TQQQ on 62% of closes, cash on 38%', '+39.4%'],
    rules: 'Holds TQQQ from a cut of the Fed’s rate until the next hike; cash from a hike until the next cut.\nCut or hike: the Fed funds rate 0.25 points lower (or higher) than 21 trading days before.\nChecked: daily, on the rate published the next morning.',
    settings: 'the fund held, after a cut or after a hike, the step that counts as a move (0.05 to 2 points), the days it is measured over, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Stocks did better and steadier after the Fed’s first cut, over 38 years. Bare Short rate reads the rate’s level; this its last move. Since 2010 the rate moved few times: 4 trades.',
    pick: { rules: 'Holds TQQQ from a fall of the Fed funds rate until the next rise; QQQ from a rise until the next fall.\nFall or rise: the rate 0.05 points lower (or higher) than 11 trading days before.\nAt 0.05 the rate’s daily drift counts, so most turns come without a Fed decision. Example: 4 January 2010, 0.05% against 0.13% eleven trading days before, a fall; 20 January, 0.13% against 0.05%, a rise; the Fed’s target did not change.\nChecked: daily, on the rate published the next morning.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, two settings moved (the ones before in brackets): the move measured over 11 trading days (17), QQQ while out (GLD). Your map: 41.0% a year, max drawdown 59.6%, 23 January to 20 March 2020 (42.3% and 58.0% before, with GLD); with one setting 10% off, at worst 29.2% and 69.9%. 2010–17 45.0%, 2018–25 37.2%; 103 switches, a sale and a purchase each; TQQQ on 2,077 of 4,025 closes, QQQ on 1,845, cash on 103; TQQQ held 40.0% and 81.7%. January to 17 December 2026: +24.1%, with a 33.6% fall from 2 June to 29 July (TQQQ −1.7%, 52.6%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, three settings moved (the paper’s in brackets): a move of at least 0.05 points (0.25) over 17 trading days (21), GLD while out (cash). At 0.05 the effective rate’s daily drift counts as a move: the rule turned 93 times in 2010–2025, mostly with no Fed decision. Your map at 0.1%: 42.4% a year, max drawdown 58.0% (29.3%, 69.9%); with one setting 10% off, at worst 20.8% and 69.9%. Q1 2010 to Q4 2025, $100K once: 43.7% a year, max drawdown 58.0%, 16 December 2024 to 8 April 2025 (29.3%, 69.9%); 2010–17 50.8% (33.3%), 2018–25 36.9% (25.5%); 182 trades (4); TQQQ on 2,215 of 4,025 closes, GLD on 1,719, cash on 91. January to 3 December 2026: +19.0% (+39.4%), TQQQ to 18 September, GLD from 21 September. Before that, the paper’s settings: Jensen, Mercer and Johnson (JFE 1996) and Conover et al. (FAJ 2005). Stocks did better and steadier after the Fed’s first cut, over 38 years.' } },
  // Renamed on 3 December 2026 from the paper's term (the user: "make sure name ... it general enough but still clear
  // enough for it to make sense"); the old names are kept for saved copies.
  { n: 138, name: 'Fed rate against its average', was: 'Relative short rate', intro: BARE_RESEARCH_INTRO('Campbell (1991) and Hodrick (1992), with Ang and Bekaert (RFS 2007)'), through: '2 December', numbers: ['23.0', 69.9, 120, 'in TQQQ on 39% of closes, cash on 61%', '+39.4%'],
    rules: 'Holds TQQQ while the Fed’s rate is under its own average of the last 252 trading days; cash otherwise.\nChecked: daily, on the rate published the next morning.',
    settings: 'the fund held, the average’s window, the level (−3 to +3 points above the average), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'The short rate against its 12-month average was the one robust short-term predictor across five countries, with a negative sign; Goyal and Welch (2008) found it weak out of sample.',
    pick: { rules: 'Holds TQQQ, and cash while the Fed’s rate is 0.15 points or more over its average of the last 44 trading days, as in the weeks after a rise.\nExample: on 17 December 2015 the rate was 0.37% and its average 0.13%, 0.24 points over: cash from the next close.\nChecked: daily, on the rate published the next morning.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 20 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, four settings moved (the ones before in brackets): TQQQ held (SOXL) while the rate minus its 44-day average (504) is under 0.15 points (−1.05), cash while out (QQQ). So it is TQQQ, with cash for some weeks after each rise of the rate: 22 stretches, from December 2015 to January 2019 and from March 2022 to August 2023. Your map: 46.2% a year, max drawdown 69.9%, 19 February to 20 March 2020 (32.7% and 35.1% before); with one setting 10% off, at worst 38.9% and 73.8%. 2010–17 51.3%, 2018–25 41.3%; 44 trades; TQQQ on 3,612 of 4,025 closes, cash on 413; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −19.6%, with a 56.4% fall from 2 June to 20 November (TQQQ −1.7%, 52.6%); cash on 22 of 243 closes. Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, four settings moved (the paper’s in brackets): SOXL held (TQQQ) while the rate is more than 1.05 points (0) under its 504-day average (252), QQQ while out (cash). So it is QQQ, with SOXL only after fast cuts: 18 March 2020 to 11 February 2021 (SOXL ×10.2) and 15 to 29 December 2025. Your map at 0.1%: 32.7% a year, max drawdown 35.1% (22.2%, 69.9%); with one setting 10% off, at worst 27.9% and 45.3%. Q1 2010 to Q4 2025, $100K once: 32.8% a year, max drawdown 35.1%, 27 December 2021 to 3 November 2022 (23.0%, 69.9%); 2010–17 17.9% (16.8%), 2018–25 49.6% (29.5%); 8 trades (120); QQQ on 3,782 of 4,025 closes, SOXL on 239, cash on 4. QQQ held throughout made 18.7% a year. January to 3 December 2026: +10.0% (+39.4%), QQQ on every close. Before that, the paper’s settings: Campbell (1991) and Hodrick (1992), with Ang and Bekaert (RFS 2007). The short rate against its 12-month average was the one robust short-term predictor across five countries, with a negative sign.' } },
  { n: 139, name: 'Momentum turning points', intro: BARE_RESEARCH_INTRO('Goulding, Harvey and Mazzoleni (JFE 2023)'), through: '2 December', numbers: ['32.0', 72.3, 113, 'in TQQQ on 68% of closes, QLD on 26%, cash on 5%', '−12.2%'],
    rules: 'Each month’s last close, reads QQQ’s 252-day (slow) and 42-day (fast) returns and holds a fund for the state they make.\nBoth up: TQQQ. Slow up, fast down (a correction): QLD. Slow down, fast up (a rebound): QLD. Both down: cash.',
    settings: 'the fund read, the two windows, the fund for each of the four states, how often it checks (every close, or each week’s or month’s last close), one trade per day, cash interest and trading cost.',
    source: 'Turning points, where the two speeds disagree, have come more often since 2009 and cost trend following; a fund for each state recovers much of it.',
    // The user's pick of 18 December 2026 ("set this as default"); before it, their second map of 12 December 2026.
    pick: { rules: 'Each week’s last close, reads QQQ’s returns over the last 270 and 2 trading days and holds a fund for the state they make.\nBoth up: TQQQ. 270-day up, 2-day down: BRKB. 270-day down, 2-day up: cash. Both down: TQQQ.\nSwitch: sell and buy at the same close.',
      reported: 'Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Five settings moved (the ones before in brackets): the slow return over 270 days (48), the fast over 2 (63); BRKB when slow up and fast down (SQQQ); cash when slow down and fast up (BRKB); checked at each week’s last close (each month’s). Your map: 53.7% a year (40.0%), max drawdown 39.9% (81.7%); with one setting 10% off, at worst 32.3% and 53.8%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 12 December 2026 the defaults are your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, with SSO, SOXL, SOXS, PSQ and QID left out of the fit, six settings moved (the paper’s in brackets): the slow return over 48 days (252), the fast over 63 (42), SQQQ when slow up and fast down (QLD), BRKB when slow down and fast up (QLD), TQQQ when both down (cash), a switch at one close (two days). So it is TQQQ on 86% of closes, and a month in BRKB or SQQQ when the two returns disagree at a month end; the slow return is now the shorter one. Your map at 0.1%: 66.2% a year, max drawdown 58.1% (31.3%, 72.5%); with one setting 10% off, at worst 48.2% and 75.8%. Q1 2010 to Q4 2025, $100K once: 67.0% a year, max drawdown 58.1%, 29 August to 24 December 2018 (32.0%, 72.3%); 2010–17 50.8% (36.2%), 2018–25 84.9% (28.0%); 46 trades (113); TQQQ on 3,476 of 4,025 closes, BRKB on 375, SQQQ on 174. January to 11 December 2026: +2.2% (−19.2%), with a 65.0% fall from 2 June to 20 November. On 1995 to 2025, years the fit never saw before 2010: 18.4% a year, max drawdown 100.0%, 27 March 2000 to 20 November 2008 (25.6%, 95.5%); it holds TQQQ while both returns are down, and $100K from the end of 1994 was $886 in November 2008. Before that, the paper’s settings: Goulding, Harvey and Mazzoleni (JFE 2023). Turning points, where the two speeds disagree, have come more often since 2009 and cost trend following; a fund for each state recovers much of it.' } },
  { n: 140, name: 'Market turbulence', intro: BARE_RESEARCH_INTRO('Kritzman and Li (FAJ 2010)'), through: '2 December', numbers: [17.8, '88.0', 144, 'in TQQQ on 84% of closes, cash on 16%', '+21.9%'],
    rules: 'Holds TQQQ while the day’s unusualness across QQQ, SPY, SOXX, GLD and BRKB, averaged over 10 days, is under 1.5; cash otherwise.\nUnusualness: how far the day’s moves are from the last 504 days’ normal, their correlations counted (a Mahalanobis distance); about 1 on a typical day, 10 or more on a crash day.\nChecked: daily.',
    settings: 'the fund held, the level, the credit spread counted too or not, the days that set normal, the days averaged, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Risky assets earned much less in turbulent periods, and turbulence lasts. No other library rule reads several funds’ moves together.',
    pick: { rules: 'Holds TQQQ while the daily moves of QQQ, SPY, SOXX, GLD, BRKB and the Baa credit spread stay close to normal; SPY otherwise.\nHold TQQQ: a day’s distance from normal, averaged over the last 27 days, is under 0.95.\nDistance from normal: how far the day’s moves are from the last 273 days’ normal, their correlations counted (a Mahalanobis distance); about 1 on a typical day, 10 or more on a crash day.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): under 0.95 (1.4), normal from 273 days (110), averaged over 27 days (4), SPY while out (QLD). Your map: 40.9% a year (53.2%), max drawdown 38.5% (52.6%); with one setting 10% off, at worst 30.5% and 49.4%. Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (the paper’s in brackets): under 1.4 (1.5), the credit spread counted (not), normal from 110 days (504), averaged over 4 days (10), QLD while out (cash). Your map at 0.1%: 53.4% a year, max drawdown 52.5% (17.0%, 88.1%); with one setting 10% off, at worst 31.2% and 80.9%. Q1 2010 to Q4 2025, $100K once: 59.0% a year, max drawdown 50.4%, 19 November 2021 to 12 October 2022 (17.8%, 88.0%); 2010–17 60.1% (22.7%), 2018–25 57.9% (13.2%); 712 trades (144); TQQQ on 2,896 of 4,025 closes, QLD on 773, cash on 356. January to 3 December 2026: +0.8% (+21.9%). Before that, the paper’s settings: Kritzman and Li (FAJ 2010). Risky assets earned much less in turbulent periods, and turbulence lasts.' } },
  { n: 141, name: 'Two-state regime', intro: BARE_RESEARCH_INTRO('Bulla et al. (J. Asset Management 2011) and Nystrup et al. (JPM 2015)'), through: '2 December', numbers: [32.2, 54.1, 92, 'in TQQQ on 73% of closes, cash on 27%', '−25.8%'],
    rules: 'Holds TQQQ while QQQ is likely in its calm state; cash otherwise.\nStates: a two-state model fitted on QQQ’s last 10 years of daily returns, again every 252 trading days; calm is the state with the smaller swing.\nLikely: its chance, averaged over 6 days, above 0.5.\nChecked: daily.',
    settings: 'the fund held, the fund read, the years each fit reads, how often it refits, the chance to beat, the days averaged, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Out of sample and after costs, on three markets over about 40 years: swings 41% lower, returns 0.2 to 2 points a year higher. Shu, Yu and Mulvey (2024) found the same on 1990–2023.',
    pick: { rules: 'Holds TQQQ while QQQ is likely in its calm state; cash otherwise.\nStates: a two-state model fitted on QQQ’s last 21 years of daily returns, again every 500 trading days; calm is the state with the smaller swing.\nLikely: its chance, averaged over 11 days, above 0.3.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): QQQ’s calm state (QLD’s), fitted on 21 years (15), refitted every 500 trading days (360), a chance above 0.3 (0.4) averaged over 11 days (12), cash while out (GLD). Your map: 55.1% a year (56.9%), max drawdown 45.6% (41.9%); with one setting 10% off, at worst 45.8% and 65.6%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 3 December 2026 the defaults are your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, six settings moved (the paper’s in brackets): QLD’s calm state (QQQ’s), fitted on 15 years (10), refitted every 360 trading days (252), a calm chance above 0.4 (0.5) averaged over 12 days (6), GLD while out (cash). Your map at 0.1%: 56.9% a year, max drawdown 41.9% (31.6%, 54.3%); with one setting 10% off, at worst 49.7% and 46.7%. Q1 2010 to Q4 2025, $100K once: 57.8% a year, max drawdown 41.7%, 20 July to 29 September 2015 (32.2%, 54.1%); 2010–17 50.7% (38.2%), 2018–25 65.1% (26.5%); 102 trades (92); TQQQ on 3,328 of 4,025 closes, GLD on 646, cash on 51. January to 3 December 2026: +23.3% (−25.8%). Before that, the paper’s settings: Bulla et al. (J. Asset Management 2011) and Nystrup et al. (JPM 2015). Out of sample and after costs, on three markets over about 40 years: swings 41% lower, returns 0.2 to 2 points a year higher.' } },
  { n: 142, name: 'Correlation surprise', intro: BARE_RESEARCH_INTRO('Kinlaw and Turkington (J. Asset Management 2014)'), through: '2 December', numbers: [2.9, 71.3, 166, 'in TQQQ on 29% of closes, cash on 71%', '+54.9%'],
    rules: 'Holds TQQQ while QQQ, SPY, SOXX, GLD and BRKB move together as usual; cash while they do so in an unusual way.\nCorrelation surprise: the day’s unusualness across them over the same with their correlations set to 0, each averaged over 20 days; about 1 when they move together as usual. In while it is under 1.\nChecked: daily.',
    settings: 'the fund held, the level, the credit spread counted too or not, the days that set normal, the days averaged, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'With swings held equal, unusual co-movement was followed by higher risk and lower returns. It reads co-movement apart from the size of the moves. Since 2010 its reading had a median of 1.17, so at 1 it is out most of the time.',
    pick: { rules: 'Holds SPY while QQQ, SPY, SOXX, GLD, BRKB and the Baa credit spread move together as usual; TQQQ while they do so in an unusual way.\nCorrelation surprise: the day’s unusualness across them, normal set by the last 40 days, over the same with their correlations set to 0, each averaged over 23 days; about 1 when they move together as usual. SPY while it is under 1.25.\nChecked: daily.\nSwitch: sell and buy at the same close.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): SPY held (GLD) while the score is under 1.25 (1.2), the usual way from 40 days (46), averaged over 23 days (20), TQQQ otherwise (SOXL). Your map: 48.7% a year (50.7%), max drawdown 35.7% (46.8%); with one setting 10% off, at worst 32.0% and 51.8%. 2010–17 38.8%, 2018–25 59.3%; 241 switches; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −13.9%, with a 36.3% fall (TQQQ −1.7%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025, kept at 0.02% a trade here, six settings moved (the paper’s in brackets): GLD held (TQQQ) while the surprise is under 1.2 (1), the credit spread counted (not), normal from 46 days (504), SOXL while out (cash), a switch at one close (two days). Your map read 72.7% a year, max drawdown 46.3%: those are these settings on the code before the credit fix of the same day, with the Fed’s rate still counted. On the code as it is, the same measure ($100K once, 0.1% a trade) gives 50.7% and 46.8% (2.0%, 71.3%). Q1 2010 to Q4 2025, $100K once: 54.9% a year, max drawdown 46.2%, 10 July 2024 to 28 February 2025 (2.9%, 71.3%); 2010–17 50.4% (3.6%), 2018–25 59.6% (2.2%); 278 switches (166 trades); SOXL on 1,925 of 4,025 closes, GLD on 2,100. January to 3 December 2026: −23.7% (+60.0%), with a 70.4% fall. Before that, the paper’s settings: Kinlaw and Turkington (J. Asset Management 2014). With swings held equal, unusual co-movement was followed by higher risk and lower returns.' } },
  { n: 143, name: 'Bubble run-up', intro: BARE_RESEARCH_INTRO('Greenwood, Shleifer and You (JFE 2019)'), through: '2 December', numbers: ['40.0', 81.7, 0, 'in TQQQ on every close', '+101.3%'],
    rules: 'Holds TQQQ until SOXX has run far ahead of SPY; then cash.\nRun-up: SOXX beat SPY by more than 100% over the last 504 trading days, rose more than 20% over the last 126, and swings more over 63 days than over 252.\nBack to TQQQ: after SOXX falls 40% from its high since.\nExample: out on 26 May 2026, SOXX 102.5 points ahead of SPY; back on 20 November, SOXX 40% under its high.',
    settings: 'the fund held, the fund read, the market against, the lookback, the run-up level, the recent days and their rise, rising swings counted or not, the fall that brings it back, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'After a 100% two-year run-up over the market, US industries crashed 40% within two years about half the time; acceleration and rising swings told the crashes apart. From 2010 to 2025 SOXX never got that far ahead with the other two signs (117 points at most), so it held TQQQ throughout; at 50% it would have gone out in 2017, 2021 and 2024.',
    pick: { rules: 'Holds TQQQ until TQQQ has run far ahead of QQQ; then cash.\nRun-up: TQQQ beat QQQ by more than 155% over the last 700 trading days and rose more than 145% over the last 550.\nBack to TQQQ: after TQQQ falls 20% from its high since.\nSwitch: sell and buy at the same close.',
      reported: 'The defaults are your pick on 18 December 2026, with ten funds left out, 2% on cash and 0.1% a trade. Seven settings moved (the ones before in brackets): TQQQ held (SOXL) until TQQQ has beaten QQQ by more than 155% (145%) over 700 days (600) and risen more than 145% (−5%) over 550 days (15); back after a fall of 20% (30%); cash while out (SOXS). Your screenshot showed the settings, not the map’s numbers; the figures below are from before. Before that: Since 4 December 2026 the defaults are your copy’s settings at its map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, twelve settings moved (the paper’s in brackets): SOXL held (TQQQ) until TQQQ (SOXX) has beaten QQQ (SPY) by more than 145% (100%) over 600 days (504) and risen more than −5% (20%) over 15 days (126), rising swings not counted (counted); back after a fall of 30% (40%) or 18 trading days (252); SOXS while out (cash); a switch at one close (two days). Your map at 0.1%: 147.1% a year, max drawdown 72.5% (40.0%, 81.7%); with one setting 10% off, at worst 46.4% and 93.7%. Q1 2010 to Q4 2025, $100K once: 150.8% a year, max drawdown 72.5%, 4 to 20 March 2020 (40.0%, 81.7%); 2010–17 122.9% (47.8%), 2018–25 182.2% (32.6%); 150 switches (none); SOXL on 2,743 of 4,025 closes, SOXS on 1,282. January to 3 December 2026: −9.6% (+105.4%): SOXS from 14 May to 10 June, then SOXL through its own 89.7% fall from 22 June to 20 November. Before that, the paper’s settings: Greenwood, Shleifer and You (JFE 2019). After a 100% two-year run-up over the market, US industries crashed 40% within two years about half the time.' } },
  { n: 144, name: 'Volatility follow or fade', intro: BARE_RESEARCH_INTRO('LeBaron (J. Business 1992)'), through: '2 December', numbers: [17.2, 64.4, 1986, 'in TQQQ on 53% of closes, cash on 47%', '−16.5%'],
    rules: 'Holds TQQQ or cash by QQQ’s day. When QQQ’s 20-day swing is above its 252-day average: TQQQ after a down day, cash after an up day (fade). When below: TQQQ after an up day, cash after a down day (follow).\nChecked: daily; a flat day keeps what it held.',
    settings: 'the fund held, the fund read, the swing’s window, the average’s window, fade or follow when swings are high and when low, the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'Daily index moves repeat when swings are low and reverse when they are high. It trades often: 1,986 trades since 2010 here.',
    pick: { rules: 'Holds TQQQ or cash by QQQ’s day. When QQQ’s 320-day swing is above its 9-day average: TQQQ after a down day, cash after an up day (fade). When below: TQQQ after an up day, cash after a down day (follow).\nChecked: daily; a flat day keeps what it held.',
      reported: 'Since 19 December 2026 the defaults are your pick on the map, eleven funds left out (BRKB too), 2% on cash and 0.1% a trade (the ones before in brackets): QQQ’s day (SPY’s), its 320-day swing (7) against its 9-day average (90), cash while out (SOXL). Q1 2010 to Q4 2025, $100K once, 0.1% a trade: 39.0% a year (49.8%), max drawdown 45.8% (56.6%); 2010–17 25.3%, 2018–25 54.1%; TQQQ held 40.0% and 81.7%. A narrow peak: with one setting 10% off, at worst 9.4% a year (360 days) and a 77.1% drawdown. January to 17 December 2026: +15.5%, with a 32.8% fall (TQQQ −1.7%). Before that, from 3 December 2026, the defaults were your pick on the map of 2010–2025 fitted at a 0.1% trading cost and kept at 0.02% here, four settings moved (the paper’s in brackets): SPY’s day (QQQ’s), its 7-day swing (20) against its 90-day average (252), SOXL while out (cash). Your map at 0.1%: 50.8% a year, max drawdown 56.2% (6.2%, 70.9%); with one setting 10% off, at worst 24.7% and 77.8%. Q1 2010 to Q4 2025, $100K once: 72.4% a year, max drawdown 51.2%, 10 July to 5 August 2024 (17.2%, 64.4%); 2010–17 42.1% (1.8%), 2018–25 110.9% (35.0%); 2,674 trades (1,986), about 167 a year, so the cost moves it a lot: 72.4% at 0.02% a trade, 50.8% at 0.1%; TQQQ on 1,476 of 4,025 closes, SOXL on 1,212, cash on 1,337, the close between a sale and the next purchase. January to 3 December 2026: +144.0% (−14.8%), with a 60.4% fall. Before that, the paper’s settings: LeBaron (J. Business 1992). Daily index moves repeat when swings are low and reverse when they are high.' } },
].map(card => bareTestCard({ pickPrefix: BARE_RESEARCH_PICK_PREFIX, ...card })));
// #145 "Bare test - Day pattern" (the user, 4 December 2026: "let's put following strategy in ... include off switches so
// they can be taken off at will ... so I can check and fit to see if it has any edge"; then market states, and then "just
// keep dynamic state and just keep otherwise and that's it", then "I want very flexible strategy builder" with the day
// checks inside the states; the #145 section of js/strategy-library-code.js). No state is added until the user adds them.
STRATEGY_LIBRARY.push(bareTestCard({ n: 145, name: 'Day pattern', pickPrefix: BARE_RESEARCH_PICK_PREFIX, through: '3 December',
  intro: 'Bare test (4 December 2026): a builder of market states, each holding its own fund, with none added until you add and fit them on 2010–2025.',
  numbers: ['40.0', 81.7, 0, 'in TQQQ on every close', '+2.4%'],
  rules: 'Holds TQQQ on every close.\nMarket states: none added. Each one you add holds its own fund at the closes where its conditions hold; when none holds, Otherwise holds TQQQ.\nSwitch: sell and buy at the same close.',
  settings: 'up to four market states read as If, Else if and Otherwise, each up to eight conditions joined by and or or (and first) and the fund or cash it holds; a condition is a fund’s price against its median or average line, its RSI or its return over 2 to 750 days, or one day’s move (today to 10 days before), under or over a level; the weekday; or the first or last 1 to 15 trading days of the month; the fund or cash held otherwise; one trade per day, cash interest and trading cost.',
  switchNote: 'A switch between two funds is made at one close.',
  source: 'With no state added it is buy and hold of the fund it holds.' }));
// #270 "Bare test - Three-way rotation" (the user, 11 December 2026: "let's put three way rotation into the strategy
// [library], I want to start testing it"; the #270 lines of js/strategy-library-code.js): #95's race with three slots.
// It started at Bare Four-way rotation's settings without its fourth slot. Since 12 December 2026 its defaults are the
// user's pick on the map ("set this as default"), and it is named "Bare Three-way rotation".
STRATEGY_LIBRARY.push(bareTestCard({ n: 270, name: 'Three-way rotation', through: '10 December',
  intro: 'Bare test (11 December 2026): Bare Four-way rotation with three slots. It starts at that entry’s settings without its fourth slot (SQQQ while QQQ leads), until you fit it on 2010–2025.',
  numbers: [66.2, 69.7, 134, 'TQQQ on 50% of closes, cash on 39%, SOXL on 10%', '−15.3%'],
  rules: 'At each close, holds a fund picked by which of SOXX, SSO and GLD is up most.\nReading: returns over the last 480 days.\nHolds: TQQQ while SOXX leads, cash while SSO leads, TQQQ while GLD leads.\nWeak leader: SOXL when the leader is not up more than 17.2%.\nSwitch: sell and buy at the same close.',
  settings: 'the lookback, each of the three slots’ signal fund and the fund it holds, the level the leader must beat, the fund held when it does not, when it is checked, one trade per day, cash interest and trading cost.',
  switchNote: 'A switch between two funds is made at one close.',
  source: 'With the fourth slot back it is Bare Four-way rotation: 89.3% a year, max drawdown 46.8%.',
  pick: { rules: 'At each week’s last close, holds a fund picked by which of SPY, BRKB and QQQ is up most.\nReading: returns over the last 40 days.\nHolds: TQQQ while SPY leads, cash while BRKB leads, BRKB while QQQ leads.\nWeak leader: TQQQ when the leader is not up more than 7.7%.\nSwitch: sell and buy at the same close.',
    reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Seven settings moved (the ones before in brackets): returns over 40 days (130); TQQQ while SPY leads (SPXL); cash while BRKB leads (SQQQ); BRKB while QQQ leads (TQQQ while GLD leads); the leader up more than 7.7% (6.5%), else TQQQ (BRKB); checked at each week’s last close (every close). Your map: 64.1% a year (61.7%), max drawdown 60.1% (60.1%); with one setting 10% off, at worst 42.8% and 62.4%. These are the years it was fitted on, so they are no test of it. Before that: Since 12 December 2026 the defaults are your pick on the map of 2010–2025, fitted and kept at a 0.02% trading cost, six settings moved (the start ones in brackets): returns over 130 days (480), TQQQ while SPXL leads (SOXX), SQQQ while BRKB leads (cash while SSO leads), the leader up more than 6.5% (17.2%), else BRKB (SOXL). Your map: 78.5% a year, max drawdown 55.6%; with one setting 10% off, at worst 39.9% and 70.2%. Q1 2010 to Q4 2025, $100K once: 78.5% a year, max drawdown 55.6%, 19 February to 23 March 2020 (66.2%, 69.7%); 2010–17 52.0% (42.6%), 2018–25 109.5% (93.6%); 140 trades (134); TQQQ on 3,279 of 4,025 closes, BRKB on 462, SQQQ on 284. January to 11 December 2026: +34.2% (−12.4%), TQQQ to 29 October, SQQQ from 30 October. On the reconstructed prices 1995–2009: −19.4% a year, max drawdown 99.7%. Before that it started at Bare Four-way rotation’s settings without its fourth slot (SQQQ while QQQ leads).' } }));
// #271: Two-way rotation (the user, 11 December 2026: "lets remove none for it and also have two way rotation as a
// separate strategy"; the #271 lines of js/strategy-library-code.js): the race with two slots. Three-way rotation lost
// its "none" the same day: a rotation with fewer slots is its own entry. It started at Bare Four-way rotation's settings
// without its third and fourth slots. Since 12 December 2026 its defaults are the user's pick on the map ("set this as
// defaylt"), and it is named "Bare Two-way rotation".
STRATEGY_LIBRARY.push(bareTestCard({ n: 271, name: 'Two-way rotation', through: '10 December',
  intro: 'Bare test (11 December 2026): Bare Four-way rotation with two slots. It starts at that entry’s settings without its third and fourth slots (TQQQ while GLD leads, SQQQ while QQQ leads), until you fit it on 2010–2025.',
  numbers: [55.1, 69.7, 127, 'cash on 46% of closes, TQQQ on 38%, SOXL on 15%', '−16.9%'],
  rules: 'At each close, holds a fund picked by which of SOXX and SSO is up more.\nReading: returns over the last 480 days.\nHolds: TQQQ while SOXX leads, cash while SSO leads.\nWeak leader: SOXL when the leader is not up more than 17.2%.\nSwitch: sell and buy at the same close.',
  settings: 'the lookback, each of the two slots’ signal fund and the fund it holds, the level the leader must beat, the fund held when it does not, when it is checked, one trade per day, cash interest and trading cost.',
  switchNote: 'A switch between two funds is made at one close.',
  source: 'With the third slot back (TQQQ while GLD leads) it makes 66.2% a year, max drawdown 69.7%.',
  pick: { rules: 'At each week’s last close, holds a fund picked by which of QQQ and BRKB is up more.\nReading: returns over the last 40 days.\nHolds: BRKB while QQQ leads, cash while BRKB leads.\nWeak leader: TQQQ when the leader is not up more than 7.7%.\nSwitch: sell and buy at the same close.',
    reported: 'Since 18 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Six settings moved (the ones before in brackets): returns over 40 days (46); BRKB while QQQ leads (TQQQ while SPY leads); cash while BRKB leads (SQQQ); the leader up more than 7.7% (8.5%), else TQQQ; checked at each week’s last close (every close). Your map: 62.5% a year, max drawdown 60.1%. These are the years it was fitted on, so they are no test of it. The figures below are from before. Before that: Since 12 December 2026 the defaults are your pick on the map of 2010–2025, fitted and kept at a 0.02% trading cost, six settings moved (the start ones in brackets): returns over 46 days (480), TQQQ while SPY leads (SOXX), SQQQ while BRKB leads (cash while SSO leads), the leader up more than 8.5% (17.2%), else TQQQ (SOXL). So it holds TQQQ, and SQQQ while BRKB beats SPY and is up more than 8.5%. Your map: 84.7% a year, max drawdown 69.9% (55.1%, 69.7%); with one setting 10% off, at worst 51.6% and 74.4%. Q1 2010 to Q4 2025, $100K once: 84.7% a year, max drawdown 69.9%, 19 February to 20 March 2020 (55.1%, 69.7%); 2010–17 55.5% (41.4%), 2018–25 119.2% (70.0%); 202 trades (127); TQQQ on 3,379 of 4,025 closes, SQQQ on 646. January to 11 December 2026: +3.0% (−14.0%), with a 46.9% fall from 2 June to 11 November. On the reconstructed prices 1995–2009: −0.4% a year, max drawdown 99.2%. Before that it started at Bare Four-way rotation’s settings without its third and fourth slots (TQQQ while GLD leads, SQQQ while QQQ leads).' } }));
// #272-#275 "Bare test - …": rules taken out of the larger strategies (the user, 12 December 2026: "let's explore all
// strategies we have, check if they can be dissasembled into bare strategies and lets try to disassemble and include as
// bare test strategies in our library, don't forget to name bare test to them"; the #272-#275 section of
// js/strategy-library-code.js says which rules had a bare form already and which trade nothing alone). Each starts at
// its host's settings and is named "Bare …" once fitted.
STRATEGY_LIBRARY.push(...[
  { n: 272, name: 'Trend band', numbers: [32.5, 54.8, 44, 'TQQQ on 84% of closes, cash on 16%', '−24.0%'],
    intro: 'Bare test (12 December 2026): the buy and sell bands of the trend strategies (Siegel’s band, Hollywood’s +4%/−3%, the SMA strategy’s buffers and wait days) as a rule of its own. It starts at Siegel’s 1% band, until you fit it on 2010–2025.',
    rules: 'Buys TQQQ when QQQ closes 1% or more above its 200-day average.\nSells to cash when QQQ closes 1% or more under it.\nBetween the two bands it keeps what it holds.\nChecked: daily.',
    settings: 'the fund bought, the signal fund, the buy band and the sell band (0% to 15%), the line’s days, average or median, how many closes in a row buy and how many sell (1 to 30), when it is checked (every close, or each week’s, month’s, quarter’s or year’s last close), the fund held while out, one trade per day, cash interest and trading cost.',
    source: 'With both bands at 0% it is the plain 200-day trend line: 30.8% a year, max drawdown 55.5%.',
    pick: { rules: 'Buys SPY when SPY closes 2.7% or more above its 75-day median on 17 checked closes in a row.\nSells it for TQQQ when SPY closes 6.3% or more under it on 3 checked closes in a row.\nBetween the two bands it keeps what it holds.\nChecked: each week’s last close.\nSwitch: sell at one close, buy at the next.',
      reported: 'The defaults are your pick on the map of 2010–2025 on 18 December 2026, $10,000 once, 2% on cash and 0.1% a trade, ten funds left out. Ten settings moved (the ones before in brackets): SPY bought (SQQQ) when SPY (QLD) closes 2.7% (12.8%) or more above its 75-day (300) median (average) on 17 checked closes in a row (7), sold for TQQQ when it closes 6.3% (5.4%) or more under it on 3 in a row (1); checked at each week’s last close (quarter’s); a switch over two days (one close). So it holds TQQQ, and SPY after SPY has stayed above its line for 17 weeks. Your map: 60.2% a year (76.0% before), max drawdown 44.5% (69.9%); with one setting 10% off, at worst 43.3% and 69.9%. These are the years it was fitted on, so they are no test of it. Before that, from 12 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, nine settings moved (the start ones in brackets): SQQQ bought (TQQQ) when QLD (QQQ) closes 12.8% (1%) or more above its 300-day (200) average on 7 closes in a row (1), sold for TQQQ (cash) when it closes 5.4% (1%) or more under it; checked at each quarter’s last close (every close); a switch at one close (over two days). So it holds TQQQ, and SQQQ after QLD has stayed far above its line for seven quarter-ends. Your map at 0.1%: 76.0% a year, max drawdown 69.9%; with one setting 10% off, at worst 64.9% and 69.9%. Q1 2010 to Q4 2025, $100K once: 76.2% a year, max drawdown 69.9%, 19 February to 20 March 2020 (32.5%, 54.8%); 2010–17 50.6% (25.0%), 2018–25 106.1% (40.6%); 8 trades (44); TQQQ on 3,651 of 4,025 closes, SQQQ on 374. SQQQ in four stays: April to September 2015, October to December 2018, January to June 2022, January to March 2025. January to 11 December 2026: −12.4% (−24.0%), TQQQ all year. On the reconstructed prices 1995–2009: −53.5% a year, max drawdown 100.0%. Before that it started at Siegel’s 1% band around QQQ’s 200-day average, cash while out.' } },
  { n: 273, name: 'Lagging fund', numbers: ['57.0', 73.2, 470, 'TQQQ on 94% of closes, SQQQ on 6%', '+81.5%'],
    intro: 'Bare test (12 December 2026): the lagging-fund rule of Min and Fit as a rule of its own. It starts at the settings its study found on 24 November 2026, until you fit it on 2010–2025.',
    rules: 'Holds TQQQ, and SQQQ for 1 session after SOXX lags QQQ at a Wednesday close.\nLags: SOXX’s return over 20 days is under QQQ’s by more than 2 points.\nAnother such close in that time extends the stay.\nSwitch: sell and buy at the same close.',
    settings: 'the fund held, how many sessions it stays out (1 to 10), the lagging fund, the days both returns cover, the fund it is compared with, the gap (0 to 40 points), the closes it is read at (any, or one weekday’s), the fund held while out, one trade per day, cash interest and trading cost.',
    switchNote: 'A switch between two funds is made at one close.',
    source: 'In Min the rule acts only in a down trend with a low RSI. Read at any close it makes 10.7% a year, max drawdown 86.2%.',
    pick: { rules: 'Holds TQQQ, and BRKB for 6 sessions after TQQQ lags BRKB at a close.\nLags: TQQQ’s 6-day return is under BRKB’s by more than 5.5 points.\nAnother such close in that time extends the stay.\nSwitch: sell and buy at the same close.',
      reported: 'Since 18 December 2026 the defaults are your pick, with ten funds left out, 2% on cash and 0.1% a trade. Seven settings moved (the ones before in brackets): out for 6 sessions (8) after TQQQ’s (SOXX’s) return over 6 days (26) is under BRKB’s (QLD’s) by more than 5.5 points (9) at any close (a Tuesday’s); BRKB while out (SQQQ). Your screenshot showed the settings, not the map’s numbers; the figures below are from before. Before that: Since 12 December 2026 the defaults are your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (the start ones in brackets): out for 8 sessions (1) after SOXX’s return over 26 days (20) is under QLD’s (QQQ’s) by more than 9 points (2) at a Tuesday close (Wednesday). Your map at 0.1%: 79.7% a year, max drawdown 60.1% (your copy before: 77.2%, 68.3%); with one setting 10% off, at worst 45.9% and 69.0%. Q1 2010 to Q4 2025, $100K once: 81.2% a year, max drawdown 60.1%, 4 to 20 March 2020 (57.0%, 73.2%); 2010–17 77.2% (73.6%), 2018–25 85.4% (42.0%); 84 trades (470); TQQQ on 3,488 of 4,025 closes, SQQQ on 537. January to 11 December 2026: −17.5% (+81.5%), against −12.4% for TQQQ. On the reconstructed prices 1995–2009: −19.5% a year, max drawdown 100.0%. Before that it started at the settings its study found on 24 November 2026.' } },
  { n: 274, name: 'Fixed mix', numbers: [30.5, 57.6, 127, 'TQQQ 32% to 70% of the account', '−3.3%'],
    intro: 'Bare test (12 December 2026): a split held and set back on a schedule, the rule under HedgeFundie’s 55/45, the Three-phase strategy’s gold share and 9sig’s start, as a rule of its own. It starts at 55/45 each quarter, with gold in place of the long bond fund this app has no prices for, until you fit it on 2010–2025.',
    rules: 'Holds 55% in TQQQ and 45% in GLD.\nReset: at each quarter’s last close the split is set back.\nBetween resets it drifts with the prices.\nSwitch: sell at one close, buy at the next.',
    settings: 'the share, the fund it is in, where the rest is (a fund or cash), when the split is reset (every close, or each week’s, month’s, quarter’s or year’s last close), one trade per day, cash interest and trading cost.',
    source: 'With 60% in TQQQ and the rest in cash, 9sig’s start: 29.5% a year, max drawdown 58.5%.',
    pick: { rules: 'Holds 66% in TQQQ and 34% in cash.\nReset: at each year’s last close the split is set back.\nBetween resets it drifts with the prices.\nSwitch: sell at one close, buy at the next.',
      reported: 'Since 21 December 2026 the defaults are your pick on the map of 2010–2025, $10,000 once, 2% on cash and 0.1% a trade, two settings moved (the ones before in brackets): 66% in TQQQ (71%), the rest in cash (BRKB). Your map: 32.1% a year, max drawdown 55.5%, 19 November 2021 to 5 January 2023 (36.8% and 60.5% before); with one setting 10% off, at worst 30.0% and 60.2%. 2010–17 33.4%, 2018–25 30.8%; 16 trades at the year ends, 13 sales and 3 purchases; TQQQ 27% to 85% of the account; TQQQ held 40.0% and 81.7%. January to 17 December 2026: −0.5%, with a 39.8% fall from 2 June to 20 November (TQQQ −1.7%, 52.6%). Before that, from 12 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, three settings moved (the start ones in brackets): 71% in TQQQ (55%), the rest in BRKB (GLD), set back at each year’s last close (each quarter’s). Your map at 0.1%: 36.8% a year, max drawdown 60.5% (30.4%, 57.7%); with one setting 10% off, at worst 35.2% and 65.2%. Q1 2010 to Q4 2025, $100K once: 36.8% a year, max drawdown 60.4%, 19 November 2021 to 12 October 2022 (30.5%, 57.6%); 2010–17 38.9% (28.7%), 2018–25 34.7% (32.3%); 31 trades (127); TQQQ 32% to 87% of the account. January to 11 December 2026: −5.4% (−3.3%), against −12.4% for TQQQ. On the reconstructed prices 1995–2009: 14.8% a year, max drawdown 97.6%. Before that it started at HedgeFundie’s 55/45 each quarter, with gold in place of the long bond fund this app has no prices for.' } },
  { n: 275, name: 'Growth target', numbers: [37.6, 60.4, 63, 'TQQQ 28% to 100% of the account', '+17.1%'],
    intro: 'Bare test (12 December 2026): 9sig’s target rule without its crash hold, its rally reset and its buying-power cap. It starts at 9sig’s settings, until you fit it on 2010–2025.',
    rules: 'Starts with 60% in TQQQ and 40% in cash.\nTarget: the TQQQ side’s value, grown 9% each quarter.\nEach quarter: sells what is above the target, buys what is under it with the cash.',
    settings: 'the reserve’s share at the start and what it is held in, the main fund, how often it checks (each week to each year), the target’s growth, cash interest and trading cost. Fixed since 19 December 2026: new deposits wait in the reserve, the check is at the start of each period, the target grows from what the main fund was worth after the last check (from the last target until the same day).',
    switchNote: 'It trades only at a rebalance.',
    source: 'With the three rails back it is 9sig: 40.1% a year, max drawdown 60.1%.',
    pick: { rules: 'Starts with all of it in TQQQ, the main fund; SPY is the reserve.\nTarget: what TQQQ was worth after the last check, grown 44% each year.\nEach year: sells what TQQQ holds above the target into SPY, buys what is under it with the SPY.',
      reported: 'Since 19 December 2026 the defaults are your next picks, with the ten funds left out, 2% on cash and 0.1% a trade (the ones before in brackets): the reserve in SPY (GLD), the target grown 44% (36%) a year, from what TQQQ was worth after the last check (the last target). Your last map, 2010–2025, $10,000 once: 42.4% a year, max drawdown 58.1% (40.8%, 55.7% at 37%); with one setting 10% off, at worst 41.9% and 58.7%. Before that, from 12 December 2026, the defaults were your pick on the map of 2010–2025, fitted at a 0.1% trading cost and kept at 0.02% here, five settings moved (9sig’s in brackets): all of it in TQQQ at the start (60%), the rest held as GLD (cash), set back each year (each quarter), the target grown 36% (9%) from the last target (the last holding). Your map at 0.1%: 44.2% a year, max drawdown 45.7% (37.6%, 60.5%); with one setting 10% off, at worst 39.7% and 57.1%. Q1 2010 to Q4 2025, $100K once: 44.2% a year, max drawdown 45.7%, 19 February to 20 March 2020 (37.6%, 60.4%); 2010–17 44.0% (39.8%), 2018–25 42.9% (34.7%); 15 trades (63); TQQQ 15% to 100% of the account. The engine prices the GLD it holds only at quarter ends; priced at every close, the max drawdown is 47.5%. January to 11 December 2026: −12.4% (+17.1%), all of it in TQQQ. On the reconstructed prices 1995–2009: 1.2% a year, max drawdown 99.1%. Before that it started at 9sig’s settings.' } },
].map(card => bareTestCard({ through: '11 December', ...card })));
// #111: Bare SOXL, out after SPY run-ups with only SOXL and cash (the user, 29 November 2026: "I want just cash and
// soxl buy and out from the next day, no waiting ... create and I'll test"). Its code is #85's at other defaults.
// Hidden at the user's word, 29 November 2026: "remove both of them from library now, keep old ones". Its code stays,
// so a saved copy still runs.
STRATEGY_LIBRARY.push({ n: 111, name: 'Bare SOXL, cash after SPY run-ups', tag: 'bare', runnable: true, hidden: true,
  rules: 'Holds SOXL, and cash when SPY has run up a lot.\nChecked at every close: SPY today against its closes 200 and 550 trading days back.\nMore than 30% above either one: cash.\nAbove neither: SOXL.\nSwitch: at the same close.',
  here: '—',
  reported: 'Your request (29 November 2026), from your copy of Bare SOXL, out after SPY run-ups: only SOXL and cash, at the library’s settings for the rest (SPY against its closes 200 and 550 trading days back, 30%, every close). Since 2010 it holds SOXL on 1,891 of 4,253 closes and cash on 2,362. $100K once, Q1 2010 to Q4 2025: 80.7% a year, max drawdown 73.7% (86.5% and 73.7% for Bare SOXL, out after SPY run-ups, which holds SOXS when SPY beats both); with $80K and $3K a month 87.6%. January to 27 November 2026: +44.9% (+55.0%).' });
// #112: #111 holding SOXL only one close after each switch into it (the user, the same day: "buy soxl, go out on the
// second day, even if spy stays low, then [when it] comes out and sygnals again, then I want to buy again", to cut the
// drawdown of long SOXL stays).
// Hidden at the user's word, 29 November 2026: "remove both of them from library now, keep old ones". Its code stays,
// so a saved copy still runs.
STRATEGY_LIBRARY.push({ n: 112, name: 'Bare SOXL for a day after SPY run-ups', tag: 'bare', runnable: true, hidden: true,
  rules: 'Buys SOXL for one close each time a SPY run-up ends, and holds cash the rest of the time.\nRun-up over: SPY’s close is no longer more than 30% above its close 200 or 550 trading days back, after being above one or both.\nSOXL: bought at that close, sold at the next, even if SPY stays low.\nThen: cash until SPY runs up and the run-up ends again.',
  here: '—',
  reported: 'Your request (29 November 2026), from Bare SOXL, cash after SPY run-ups, to cut the drawdown of long SOXL stays: SOXL for one close after each switch into it, then cash until SPY runs up and the switch comes again. A setting holds it longer, up to a number of closes; the rule’s own switch out comes first. $100K once, Q1 2010 to Q4 2025, by how long it holds SOXL: 1 close 7.9% a year, max drawdown 28.7% (70 buys); up to 2 closes 14.2%, 24.4%; up to 3 closes 18.4%, 35.1%; up to 5 closes 23.9%, 28.3%; up to 10 closes 15.6%, 49.7%; while the rule says so (Bare SOXL, cash after SPY run-ups) 80.7%, 73.7%. January to 27 November 2026: +44.9%, one buy, on 20 November, and SOXL rose 39.9% at the next close.' });

// The 7-21 test copies (the user, 4 December 2026: "can you copy all of current bare strategues and call them 7-21 test
// bare and their name, just copy at this point, I intend to optimize thm for 7-21 period to see if they have better
// edges than 10-25"; js/strategy-library-code.js lists them): each with its original's card, to be fitted on 2007-2021,
// at 0.1% a trade until then. A fitted one ("set this three as default", the same day) loses "test" from its name, keeps
// the old one for saved copies, and gets its own card (TEST_721_CARDS). `blendOut`: they stay out of the blends, where
// until fitted each would double its original.
const TEST_721_CARDS = {
  146: { rules: 'Each month end, holds TQQQ if SPY beat both QQQ and T-bills, QQQ if QQQ did, and cash if the leader did not beat T-bills.\nStrength: return over the last 81 trading days.\nTQQQ: SPY led and beat T-bills.\nQQQ: QQQ led and beat T-bills.\nCash: the leader did not beat T-bills.\nSwitch: sell and buy at the same close.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: 81 trading days (250), TQQQ when SPY led (BRKB), QQQ when QQQ led (TQQQ), cash when the leader did not beat T-bills (SOXL). Your map at 0.1%: 33.3% a year (32.1%), max drawdown 28.6% (96.4%); with one setting 10% off, at worst 24.2% and 34.1%. At 0.02%: 2007\u20132021 33.9%, 28.6%; Q1 2010 to Q4 2025 26.4% a year, max drawdown 47.2%, 59 trades; 2022\u20132025, years the fit never saw, 1.8% a year (Bare dual momentum, fitted on 2010\u20132025: 52.1%). January to 4 December 2026: \u221211.1% (Bare dual momentum: +26.4%). Before, a copy of Bare dual momentum (#7) as it stood on 4 December 2026.' },
  147: { rules: 'Holds TQQQ while SPY is above its 199-day median, and cash below it.\nBuy: SPY closes above its 199-day median.\nSell: SPY closes below it.\nChecked: daily.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: SPY (SOXX) against its 199-day (276) median (average). Your map at 0.1%: 42.6% a year (45.6%), max drawdown 45.2% (54.9%); with one setting 10% off, at worst 36.5% and 55.7%. At 0.02%: 2007\u20132021 43.3%, 44.9%; Q1 2010 to Q4 2025 33.5% a year, max drawdown 67.0%, 101 trades; 2022\u20132025, years the fit never saw, 8.0% a year (Bare trend line, fitted on 2010\u20132025: 21.5%). January to 4 December 2026: \u221215.8% (Bare trend line: \u221217.5%). Before, a copy of Bare trend line (#10) as it stood on 4 December 2026.' },
  148: { rules: 'Holds TQQQ while QQQ\u2019s MACD is above its signal line and above zero, with an 11.5% stop.\nSignal: QQQ\u2019s MACD (12, 26, 9).\nBuy: MACD above its signal line and above zero.\nSell: MACD drops below either one, to cash.\nStop: sell when TQQQ closes 11.5% under its high since the buy.\nChecked: daily.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: a trailing stop 11.5% (15%) under TQQQ\u2019s high since the buy. Your map at 0.1%: 18.1% a year (18.7%), max drawdown 44.7% (47.8%); with one setting 10% off, at worst 17.3% and 49.8%. At 0.02%: 2007\u20132021 19.9%, 43.6%; Q1 2010 to Q4 2025 19.5% a year, max drawdown 38.1%, 296 trades; 2022\u20132025, years the fit never saw, 7.7% a year (Bare Petrou weekly MACD: 10.7%). January to 4 December 2026: +44.2%, as Bare Petrou weekly MACD. Before, a copy of Bare Petrou weekly MACD (#17) as it stood on 4 December 2026.' },
  149: { rules: 'Holds TQQQ while QQQ\u2019s 98-day average is above its 396-day average, and cash otherwise.\nBuy: the 98-day average crosses above the 396-day average.\nSell: it crosses back below.\nChecked: daily.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: QQQ\u2019s 98-day (73) and 396-day (335) averages (medians). Your map at 0.1%: 44.1% a year (38.7%), max drawdown 69.9% (69.9%); with one setting 10% off, at worst 38.6% and 69.9%. At 0.02%: 2007\u20132021 44.2%, 69.9%; Q1 2010 to Q4 2025 38.1% a year, max drawdown 75.5%, 5 trades; 2022\u20132025, years the fit never saw, \u22122.2% a year (Bare golden cross, fitted on 2010\u20132025: 28.3%). January to 4 December 2026: \u22124.9%, as Bare golden cross. Before, a copy of Bare golden cross (#19) as it stood on 4 December 2026.' },
  150: { rules: 'Sizes TQQQ so the holding swings about 29% a year, with the rest in cash.\nSwing: measured over the last 20 days.\nResized: monthly.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: sized to swing about 29% (47.5%) a year. Your map at 0.1%: 28.6% a year (37.4%), max drawdown 53.6% (74.5%); with one setting 10% off, at worst 27.1% and 57.1%. At 0.02%: 2007\u20132021 28.8%, 53.5%; Q1 2010 to Q4 2025 30.9% a year, max drawdown 41.5%, 193 trades and resizes; 2022\u20132025, years the fit never saw, 21.1% a year (Bare volatility targeting, fitted on 2010\u20132025: 21.6%). January to 4 December 2026: +7.0% (Bare volatility targeting: +0.6%). Before, a copy of Bare volatility targeting (#20) as it stood on 4 December 2026.' },
  151: { rules: 'Holds SOXX, and switches to SOXS while SOXX is more than 12% above its median.\nSell: SOXX closes more than 12% above the median of its own last 70 closes, into SOXS.\nBuy back: any close that is not that far above.\nChecked: daily.\nCrashes: it only filters overextension and has no downside rule, so it holds all the way through every crash.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: SOXX (TQQQ) as the main fund, overextended 12% (54%) above its 70-day (240) median, SOXS while overextended as before. Your map at 0.1%: 36.6% a year (55.5%), max drawdown 62.7% (95.1%); with one setting 10% off, at worst 17.6% and 64.2%. At 0.02%: 2007\u20132021 38.3%, 62.6%; Q1 2010 to Q4 2025 32.6% a year, max drawdown 45.8%, 130 trades; 2022\u20132025, years the fit never saw, 7.9% a year (Bare overextension, fitted on 2010\u20132025: 38.4%). January to 4 December 2026: \u221279.1% (Bare overextension: +120.5%). Before, a copy of Bare overextension (#26) as it stood on 4 December 2026.' },
  152: { rules: 'Holds TQQQ from April to August and QQQ the rest of the year, by the calendar alone.\nSeason: TQQQ from the first trading day of April to the last of August, QQQ from September to March.\nTiming: at each close it holds what the next trading day calls for.\nOut of season: QQQ, or cash as a setting.\nSwitch: sell and buy at the same close.\nOption: the turn of the month, TQQQ through the last trading day of each month and the first 3 of the next.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: April (July) to August (July). On the map\u2019s terms here, at 0.1%: 34.1% a year (24.4%), max drawdown 60.5% (56.0%). At 0.02%: 2007\u20132021 34.5%, 60.5%; Q1 2010 to Q4 2025 30.2% a year, max drawdown 66.2%, 33 trades; 2022\u20132025, years the fit never saw, 11.7% a year (Bare seasonal, fitted on 2010\u20132025: 19.3%). January to 4 December 2026: +49.1% (Bare seasonal: \u22128.5%). Before, a copy of Bare seasonal (#55) as it stood on 4 December 2026.' },
  153: { rules: 'Buys TQQQ on breakouts and sells to cash on breakdowns or a trailing stop.\nBuy: TQQQ closes above its highest close of the last 15 days.\nSell: TQQQ closes under its lowest close of the last 40 days.\nTrailing stop: sell at 8.5 average daily moves under the highest close since the buy.\nAverage move: over the last 80 days.\nData: closes only, so the rule is the same on every day of the chart.\nStart: its position before the Entry is replayed, so an Entry inside a trend starts in TQQQ.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at the 0.02% trading cost it ships with: above the highest close of the last 15 days (19), a trailing stop 8.5 (4) average daily moves over the last 80 days (5). On the map\u2019s terms here: 44.9% a year (26.1%), max drawdown 60.9% (65.4%); your map: with one setting 10% off, at worst 36.3% and 80.2%. At 0.02%: Q1 2010 to Q4 2025 37.4% a year, max drawdown 68.8%, 83 trades; 2022\u20132025, years the fit never saw, 9.0% a year (Bare Donchian breakout, fitted on 2010\u20132025: 28.8%). January to 4 December 2026: +18.4% (Bare Donchian breakout: +0.4%). Before, a copy of Bare Donchian breakout (#56) as it stood on 4 December 2026.' },
  154: { rules: 'Holds QLD, and TQQQ after QQQ closes a Friday under the prior close.\nBuy TQQQ: QQQ closes a Friday under its prior close.\nBack to QLD: at QQQ\u2019s first close above its prior close.\nSwitch: sell at one close, buy at the next.\n\nOption: hold cash, QQQ, GLD or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: a Friday close under the prior close, selling over it (under the prior day\u2019s low, selling over its high). On the map\u2019s terms here, at 0.1%: 39.9% a year (38.3%), max drawdown 55.9% (71.7%). At 0.02%: 2007\u20132021 47.6%, 54.1%; Q1 2010 to Q4 2025 41.0% a year, max drawdown 54.7%, 1,040 trades; 2022\u20132025, years the fit never saw, 25.9% a year (Bare Turnaround day, fitted on 2010\u20132025: 31.6%). January to 4 December 2026: \u221213.4% (Bare Turnaround day: \u22121.2%). Before, a copy of Bare Turnaround day (#57) as it stood on 4 December 2026.' },
  155: { rules: 'Holds TQQQ while credit stress is low, and GLD when it is high, by the Chicago Fed\u2019s NFCI.\nHold TQQQ: the NFCI is at or under 0.412.\nHold GLD: the NFCI is above 0.412, last seen in 2009.\nTiming: each weekly reading is used a week after its week ends.\nSwitch: sell at one close, buy at the next.\nOption: cash or another fund in place of GLD.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: out while the NFCI is above 0.412 (\u22120.76), into GLD (SPXL). Your map at 0.1%: 51.1% a year (25.5%), max drawdown 69.9% (95.7%); with one setting 10% off, at worst 48.4% and 69.9%. At 0.02%: 2007\u20132021 51.2%, 69.9%. The NFCI has not been above 0.412 since 2010, so from then on it holds TQQQ: Q1 2010 to Q4 2025 40.0% a year, max drawdown 81.7%, no trade; 2022\u20132025, years the fit never saw, 7.3% a year (Bare Credit stress switch, fitted on 2010\u20132025: 12.3%). January to 4 December 2026: \u22125.2% (Bare Credit stress switch: +6.6%). Before, a copy of Bare Credit stress switch (#58) as it stood on 4 December 2026.' },
  156: { rules: 'Holds GLD, and TQQQ over a month end when TQQQ is down from its 1-year high.\nBuy TQQQ: at the close of a month\u2019s 10th to last trading day, if TQQQ is 10% to 41.5% under its 1-year high.\nBack to GLD: at the close of the next month\u2019s 4th trading day.\nSwitch: sell and buy at the same close.\n\nOption: hold cash, QQQ, SOXX or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: the 10th (6th) to last trading day, 10% (5%) to 41.5% (68%) under the 1-year high, out at the next month\u2019s 4th (3rd) trading day, GLD (SOXX) between trades, a switch at one close (two days). Your map at 0.1%: 33.4% a year (27.3%), max drawdown 36.2% (70.7%); with one setting 10% off, at worst 28.5% and 50.7%. At 0.02%: 2007\u20132021 35.3%, 35.9%; Q1 2010 to Q4 2025 30.2% a year, max drawdown 40.9%, 155 trades; 2022\u20132025, years the fit never saw, 9.9% a year (Bare month-end dip, fitted on 2010\u20132025: 40.1%). January to 4 December 2026: \u221237.9% (Bare month-end dip: +90.2%). Before, a copy of Bare month-end dip (#59) as it stood on 4 December 2026.' },
  157: { rules: 'Holds TQQQ, and sits out the day after a big jump.\nSell: after TQQQ rises 8.2% or more in a day.\nBuy back: at the next close.\nOption: the other half, hold cash and buy TQQQ after it falls 15% or more in a day, selling at the next close.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: out for a day after a rise of 8.2% (5%) or more. Your map at 0.1%: 52.3% a year (45.1%), max drawdown 88.0% (90.1%); with one setting 10% off, at worst 48.2% and 90.7%. At 0.02%: 2007\u20132021 53.8%, 87.5%; Q1 2010 to Q4 2025 52.6% a year, max drawdown 83.8%, 146 trades; 2022\u20132025, years the fit never saw, 9.1% a year (Bare big days, fitted on 2010\u20132025: 14.2%). January to 4 December 2026: \u22121.3% (Bare big days: \u221220.7%). Before, a copy of Bare big days (#60) as it stood on 4 December 2026.' },
  158: { rules: 'Holds TQQQ, and GLD when TQQQ drops under its 360-day median while that median is falling.\nSell: the first close under a level 0.5% above TQQQ\u2019s 360-day median, after 2 closes in a row under the median, while the median rises less than 0% a year; into GLD.\nBack to TQQQ: the first close above that level.\nSwitch: sell at one close, buy at the next.\n\nOption: hold cash, QQQ, SOXL or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: TQQQ\u2019s 360-day (7) median, out on a close under a level 0.5% (\u22128.2%) from it, only while the median rises less than 0% a year (any rise), after 2 (1) closes in a row under it, GLD (SOXL) while out. On the map\u2019s terms here, at 0.1%: 47.5% a year (43.8%), max drawdown 62.5% (95.5%). At 0.02%: 2007\u20132021 47.6%, 62.5%; Q1 2010 to Q4 2025 40.2% a year, max drawdown 75.3%, 12 trades; 2022\u20132025, years the fit never saw, 6.4% a year (Bare Below-median switch, fitted on 2010\u20132025: 64.4%). January to 4 December 2026: \u22125.2% (Bare Below-median switch: +19.7%). Before, a copy of Bare Below-median switch (#61) as it stood on 4 December 2026.' },
  159: { rules: 'Holds TQQQ, and steps aside to SOXS when TQQQ runs far ahead of QQQ.\nLead: how far TQQQ has outgrown QQQ since their average price 2.0 to 2.8 years ago.\nCeiling: the lead reaches 93%, step aside to SOXS.\nBack to TQQQ: once the lead is down to 92%.\nSwitch: sell and buy at the same close.\n\nOption: hold cash, QQQ, GLD or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: 602 trading days (582), the start price averaged over \u00b1103 days (97), aside at a 93% (89%) lead, back at 92% (87%). On the map\u2019s terms here, at 0.1%: 83.2% a year (71.4%), max drawdown 95.1% (95.1%). At 0.02%: 2007\u20132021 85.1%, 95.1%; Q1 2010 to Q4 2025 105.5% a year, max drawdown 80.7%, 112 trades; 2022\u20132025, years the fit never saw, 42.7% a year (Bare ceiling, fitted on 2010\u20132025: 115.2%). January to 4 December 2026: +18.5% (Bare ceiling: +21.9%). Before, a copy of Bare ceiling (#64) as it stood on 4 December 2026.' },
  160: { rules: 'Holds TQQQ, and GLD when TQQQ\u2019s lead over QQQ falls under 29%.\nLead: how far TQQQ has outgrown QQQ since their average price 1.5 to 1.7 years ago.\nFloor: the lead falls under 29%, switch to GLD.\nBack to TQQQ: after 6 closes in a row with the lead at \u221270% or more, so at these settings 6 closes later.\nOr: within 20 days of the break, at the first close with the lead back at 29% or more.\nSwitch: sell and buy at the same close.\n\nOption: hold cash, QQQ, SOXL or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: 400 trading days (252), the start price averaged over \u00b134 days (51), the floor at 29% (5%), back within 20 days at 0 (2) points over it for 1 close (4), back at \u221270% (\u221266%) for 6 closes (4), GLD (SOXL), a switch at one close (two days). On the map\u2019s terms here, at 0.1%: 50.8% a year (50.6%), max drawdown 42.8% (96.3%). At 0.02%: 2007\u20132021 59.0%, 42.0%; Q1 2010 to Q4 2025 41.6% a year, max drawdown 64.7%, 518 trades; 2022\u20132025, years the fit never saw, \u221210.4% a year (Bare floor, fitted on 2010\u20132025: 86.8%). January to 4 December 2026: \u221237.2% (Bare floor: \u221257.2%). Before, a copy of Bare floor (#65) as it stood on 4 December 2026.' },
  161: { rules: 'Buys TQQQ after TQQQ falls far behind QQQ, sells it once TQQQ is ahead again, and holds QQQ in between.\nLead: how far TQQQ has outgrown QQQ since their average price 3.2 to 4.8 years ago.\nDeep buy: once the lead has fallen under \u221222%, buy TQQQ at the first close with the lead at \u221285% or lower.\nBack to QQQ: once the lead is back at 52%.\nSwitch: sell at one close, buy at the next.\n\nOption: hold cash, GLD, SQQQ or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: 1,008 trading days (260), a buy at a \u221285% (\u221226.5%) lead, out at 52% (76%), QQQ (SQQQ) between trades, a switch over two days (one close). Your map at 0.1%: 32.7% a year (42.1%), max drawdown 53.1% (95.1%); with one setting 10% off, at worst 12.7% and 95.1%. At 0.02%: 2007\u20132021 32.8%, 53.1%; Q1 2010 to Q4 2025 22.7% a year, max drawdown 43.9%, 2 trades; 2022\u20132025, years the fit never saw, 12.2% a year (Bare deep buy, fitted on 2010\u20132025: 106.3%). January to 4 December 2026: +7.1% (Bare deep buy: \u22125.2%). Before, a copy of Bare deep buy (#66) as it stood on 4 December 2026.' },
  162: { rules: 'Holds TQQQ, and SOXS from an overheat in QQQ\u2019s RSI until it cools.\nOverheat exit: QQQ\u2019s RSI(25) reaches 80, switch to SOXS.\nCool gate: back to TQQQ once QQQ\u2019s RSI(25) is under 26.\nFrom 2010 to now QQQ\u2019s RSI(25) has not reached 80, so it has held TQQQ throughout.\nSwitch: sell and buy at the same close.\n\nOption: hold cash, QQQ, GLD or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: QQQ\u2019s RSI over 25 days (6), out at 80 (92), back under 26 (23), SOXS (QQQ) while out. Your map at 0.1%: 58.9% a year (39.0%), max drawdown 72.3% (95.1%); with one setting 10% off, at worst \u221262.9% a year and a 100% drawdown. At 0.02%: 2007\u20132021 59.0%, 72.3%. From 2010 QQQ\u2019s RSI(25) has not reached 80, so it has held TQQQ: Q1 2010 to Q4 2025 40.0% a year, max drawdown 81.7%, no trade; 2022\u20132025, years the fit never saw, 7.3% a year (Bare RSI overheat, fitted on 2010\u20132025: 15.2%). January to 4 December 2026: \u22125.2% (Bare RSI overheat: \u22122.1%). Before, a copy of Bare RSI overheat (#68) as it stood on 4 December 2026.' },
  163: { rules: 'Holds TQQQ while QQQ\u2019s MACD is above its signal line and above zero, and GLD otherwise.\nMACD: QQQ\u2019s 10-day exponential average close minus its 13-day one.\nSignal line: the MACD\u2019s own 23-day average.\nSwitch: sell and buy at the same close.\nSettings: the three MACD numbers, 10, 13 and 23.\n\nOption: hold cash, QQQ, BRKB or another fund while out.',
    reported: 'Since 4 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: QQQ\u2019s MACD 10 (4), 13 (40) and 23 (14), GLD (BRKB) otherwise. Your map at 0.1%: 29.5% a year (27.7%), max drawdown 36.5% (73.3%); with one setting 10% off, at worst 23.7% and 50.2%. At 0.02%: 2007\u20132021 33.1%, 35.0%; Q1 2010 to Q4 2025 30.8% a year, max drawdown 49.4%, 283 trades; 2022\u20132025, years the fit never saw, 15.8% a year (Bare MACD, fitted on 2010\u20132025: 27.8%). January to 4 December 2026: +16.7% (Bare MACD: +69.6%). Before, a copy of Bare MACD (#70) as it stood on 4 December 2026.' },
  164: { rules: 'Holds TQQQ while SOXX\u2019s return over the last 160 trading days is above \u22121% plus what cash earned at the Fed rate over those days, and GLD otherwise.\nChecked: daily.\nSwitch: sell at one close, buy at the next.\n\nOption: hold cash, TQQQ, SQQQ or another fund while out.',
    reported: 'Since 5 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: TQQQ (SQQQ) held while SOXX\u2019s (BRKB\u2019s) return over the last 160 trading days (38) is above \u22121% (5.9%) plus what cash earned at the Fed rate over those days (the level alone), GLD (TQQQ) while out, a switch over two days as before. Your map at 0.1%: 59.2% a year (37.4%), max drawdown 51.3% (73.1%); with one setting 10% off, at worst 39.6% and 79.0%. At 0.02%: 2007\u20132021 60.2%, 51.2%; Q1 2010 to Q4 2025 53.7% a year, max drawdown 58.0%, 130 trades; 2022\u20132025, years the fit never saw, 28.3% a year (Bare Return switch, fitted on 2010\u20132025: 202.6%). January to 4 December 2026: \u22124.6% (Bare Return switch: +79.8%). Before, a copy of Bare Return switch (#84) as it stood on 4 December 2026.' },
  165: { rules: 'Holds SOXS, TQQQ or SOXL by how far TQQQ is above its own past closes.\nPast closes: 11, spread evenly from 42 to 440 trading days back.\nChecked: at each week\u2019s last close.\nMore than 26% above all of them: SOXS.\nAbove some: TQQQ.\nAbove none: SOXL for up to 2 closes after the switch into it, then cash until the next switch.\nSwitch: sell at one close, buy at the next.\n\nOption: the split when above only some, an equal part in SOXS for each past close beaten.',
    reported: 'Since 5 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: TQQQ\u2019s (SOXX\u2019s) close against 11 (2) past closes from 42 (294) to 440 trading days back, more than 26% (21.2%) above; SOXS (TQQQ) above all of them, TQQQ (SQQQ) above only some, SOXL above none for up to 2 closes after each switch into it (as long as the rule says so), then cash; checked at each week\u2019s last close (every close); a switch over two days (one close). Your map at 0.1%: 87.5% a year (57.4%), max drawdown 54.8% (98.4%); with one setting 10% off, at worst 57.4% and 76.2%. At 0.02%: 2007\u20132021 88.9%, 54.7%; Q1 2010 to Q4 2025 71.4% a year, max drawdown 73.2%, 148 trades; 2022\u20132025, years the fit never saw, 14.3% a year (Bare Run-up switch, fitted on 2010\u20132025: 28.1%). January to 4 December 2026: \u221250.8% (Bare Run-up switch: \u22124.6%). Before, a copy of Bare Run-up switch (#85) as it stood on 4 December 2026.' },
  166: { rules: 'Holds TQQQ while SOXX\u2019s steadiness over the last 48 days is above \u22121.3, and PSQ otherwise.\nSteadiness: daily gain divided by daily swing (how far it moves on a typical day). Example: +1%, +0.8%, +1.2% scores high; +4%, \u22123%, +2% ends about the same but scores low.\nChecked: daily.\nSwitch: sell at one close, buy at the next.\n\nOption: hold cash, SOXL or another fund while out.',
    reported: 'Since 5 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: TQQQ (SOXS) held while SOXX\u2019s (BRKB\u2019s) steadiness over the last 48 days (50) is above \u22121.3 (3.2), the whole gain counted as before, PSQ (SOXL) while out, a switch over two days (one close). Your map at 0.1%: 60.8% a year (56.6%), max drawdown 49.6% (96.0%); with one setting 10% off, at worst 48.5% and 65.1%. At 0.02%: 2007\u20132021 62.3%, 49.2%; Q1 2010 to Q4 2025 38.7% a year, max drawdown 75.4%, 232 trades; 2022\u20132025, years the fit never saw, \u22123.6% a year (Bare Risk-adjusted return switch, fitted on 2010\u20132025: 136.8%). January to 4 December 2026: \u22123.0% (Bare Risk-adjusted return switch: +74.5%). Before, a copy of Bare Risk-adjusted return switch (#86) as it stood on 4 December 2026.' },
  167: { rules: 'Holds TQQQ while GLD climbs steadily enough, and SOXS otherwise.\nHold TQQQ: GLD\u2019s return over the last 65 days is above \u22127.5% and more than 44% of those days were up days.\nChecked: daily.\nSwitch: sell at one close, buy at the next.\n\nOption: leave the return out and count only the up days.',
    reported: 'Since 5 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: TQQQ held (SOXS) while GLD\u2019s (BRKB\u2019s) return over the last 65 days (46) is above \u22127.5% (8.5%) and more than 44% (38%) of those days were up days, SOXS (SOXL) while out, a switch over two days (one close). Your map at 0.1%: 70.8% a year (43.1%), max drawdown 69.9% (81.8%); with one setting 10% off, at worst 22.7% and 88.0%. At 0.02%: 2007\u20132021 72.9%, 69.9%; Q1 2010 to Q4 2025 42.7% a year, max drawdown 89.9%, 210 trades; 2022\u20132025, years the fit never saw, \u22126.5% a year (Bare Steady-climb switch, fitted on 2010\u20132025: 332.4%). January to 4 December 2026: \u221257.4% (Bare Steady-climb switch: \u221230.8%). Before, a copy of Bare Steady-climb switch (#87) as it stood on 4 December 2026.' },
  169: { rules: 'Holds TQQQ, and GLD after SOXX falls.\nHold GLD: SOXX\u2019s return over the last 45 days is under \u22124.5%.\nChecked: daily.\nSwitch: sell at one close, buy at the next.',
    reported: 'Since 5 December 2026 the defaults are your pick on its map of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: GLD held (SOXL) while SOXX\u2019s (TQQQ\u2019s) return over the last 45 days (4) is under \u22124.5% (\u22127.6%); TQQQ otherwise and a switch over two days as before. Your map at 0.1%: 55.0% a year (42.7%), max drawdown 47.8% (95.0%); with one setting 10% off, at worst 46.5% and 63.9%. At 0.02%: 2007\u20132021 56.9%, 47.5%; Q1 2010 to Q4 2025 42.4% a year, max drawdown 55.4%, 244 trades; 2022\u20132025, years the fit never saw, 19.7% a year (Bare Short-term reversal, fitted on 2010\u20132025: 80.0%). January to 4 December 2026: \u22128.1% (Bare Short-term reversal: +11.0%). Before, a copy of Bare Short-term reversal (#89) as it stood on 4 December 2026.' },
  176: { rules: 'Hold TQQQ unless the Baa credit spread is above its own average the average over the last 190 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 15,212 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Out while the spread is above its own average (a level), The average over 190 (50), Held while out GLD (TQQQ). The map at 0.1%: 38.9% a year (29.9%), max drawdown 36.5% (94.2%); with one setting 10% off, at worst 36.3% and 45.8%. At 0.02%: 2007\u20132021 39.8%, 35.6%; Q1 2010 to Q4 2025 30.0% a year, max drawdown 60.2%, 160 trades; 2022\u20132025, years the fit never saw, 11.7% a year (Bare Credit spread, fitted on 2010\u20132025: 39.9%). January to 4 December 2026: \u221218.5% (Bare Credit spread: \u221212.7%). Before, a copy of Bare Credit spread (#97) as it stood on 4 December 2026.' },
  168: { rules: 'Hold TQQQ while SOXX closes within 15% of its highest close of the last 70 days. Once out, come back within 8% of it. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 122,007 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SOXX (QLD), Out beyond 15% (3.5%), The high of 70 (2), Back within 8% (0.1%), Held while out GLD (SOXL), One trade per day No (Yes). The map at 0.1%: 56.8% a year (31.2%), max drawdown 49.4% (96.6%); with one setting 10% off, at worst 49.7% and 56.3%. At 0.02%: 2007\u20132021 57.1%, 49.3%; Q1 2010 to Q4 2025 43.3% a year, max drawdown 64.2%, 30 trades; 2022\u20132025, years the fit never saw, 18.5% a year (Bare Distance from the high, fitted on 2010\u20132025: 89.6%). January to 4 December 2026: \u22125.0% (Bare Distance from the high: \u22120.0%). Before, a copy of Bare Distance from the high (#88) as it stood on 4 December 2026.' },
  170: { rules: 'Hold TQQQ while BRKB\u2019s volatility over the last 5 days divided by its volatility over the last 750 days is under 1.62. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 146,586 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (SOXL), Short window 5 (550), Long window 750 (440), Is under 1.62 (1), Held while out SOXS (GLD), One trade per day No (Yes). The map at 0.1%: 80.4% a year (28.1%), max drawdown 59.4% (98.3%); with one setting 10% off, at worst 42.6% and 82.7%. At 0.02%: 2007\u20132021 82.7%, 59.4%; Q1 2010 to Q4 2025 35.1% a year, max drawdown 81.7%, 74 trades; 2022\u20132025, years the fit never saw, \u221221.4% a year (Bare Volatility trend, fitted on 2010\u20132025: 146.7%). January to 4 December 2026: \u221251.0% (Bare Volatility trend: \u221220.8%). Before, a copy of Bare Volatility trend (#91) as it stood on 4 December 2026.' },
  171: { rules: 'Read BRKB\u2019s volatility over the last 5 days. Hold TQQQ while it is under 46% a year, SOXS between that and 74%, and SOXL above it. Checked at every close. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 188,614 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund BRKB (SOXX), Over 5 (27), First level 46% (37.8%), Second level 74% (41%), Above the second level SOXL (SOXX), Checked every close (each week\u2019s last close), One trade per day No (Yes). The map at 0.1%: 90.6% a year (51.3%), max drawdown 69.9% (86.9%); with one setting 10% off, at worst 45.2% and 83.7%. At 0.02%: 2007\u20132021 91.7%, 69.9%; Q1 2010 to Q4 2025 46.8% a year, max drawdown 83.0%, 21 trades; 2022\u20132025, years the fit never saw, \u221216.0% a year (Bare Volatility ladder, fitted on 2010\u20132025: 129.5%). January to 4 December 2026: \u22125.8% (Bare Volatility ladder: \u221240.2%). Before, a copy of Bare Volatility ladder (#92) as it stood on 4 December 2026.' },
  172: { rules: 'Hold TQQQ while SOXX\u2019s average daily return over the last 150 days less the Fed rate: No, is more than 1.4 times its daily variance over the last 2 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 184,460 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Signal fund SOXX (QQQ), Return over 150 (550), Less the Fed rate No (Yes), Is more than 1.4 (3.9), Variance over 2 (460), Held while out GLD (SOXL), One trade per day Yes (No). The map at 0.1%: 59.7% a year (39.1%), max drawdown 42.5% (96.8%); with one setting 10% off, at worst 41.7% and 49.9%. At 0.02%: 2007\u20132021 62.2%, 42.2%; Q1 2010 to Q4 2025 59.9% a year, max drawdown 47.8%, 378 trades; 2022\u20132025, years the fit never saw, 45.5% a year (Bare Drift against drag, fitted on 2010\u20132025: 137.4%). January to 4 December 2026: \u22128.8% (Bare Drift against drag: +64.3%). Before, a copy of Bare Drift against drag (#93) as it stood on 4 December 2026.' },
  173: { rules: 'Hold SOXL while the day-to-day autocorrelation of GLD\u2019s returns over the last 440 days is at or above 0. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 127,534 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SOXL (TQQQ), Signal fund GLD (QLD), Over 440 (16), Is at or above 0 (-0.08). The map at 0.1%: 63.9% a year (35.4%), max drawdown 47.1% (80.1%); with one setting 10% off, at worst 40.6% and 61.8%. At 0.02%: 2007\u20132021 64.6%, 47.1%; Q1 2010 to Q4 2025 35.2% a year, max drawdown 90.5%, 80 trades; 2022\u20132025, years the fit never saw, \u221218.7% a year (Bare Autocorrelation regime, fitted on 2010\u20132025: 79.5%). January to 4 December 2026: \u221230.1% (Bare Autocorrelation regime: +21.8%). Before, a copy of Bare Autocorrelation regime (#94) as it stood on 4 December 2026.' },
  174: { rules: 'Over the last 70 days: Compare the returns of SOXX, (when it leads, hold SOXL), QLD, (when it leads, hold SOXS), SPXL, (when it leads, hold SOXL), SPY (when it leads, hold SOXL). The leader must be up more than -6%, else hold GLD. Checked at every close. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 191,652 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Return over 70 (480), Slot 1 holds SOXL (TQQQ), Slot 2 signal QLD (SSO), Slot 2 holds SOXS (cash), Slot 3 signal SPXL (GLD), Slot 3 holds SOXL (TQQQ), Slot 4 signal SPY (QQQ), Slot 4 holds SOXL (SQQQ), The leader must beat -6% (17.2%), Else hold GLD (SOXL). The map at 0.1%: 112.6% a year (52.8%), max drawdown 52.0% (94.7%); with one setting 10% off, at worst 26.6% and 88.5%. At 0.02%: 2007\u20132021 120.3%, 51.4%; Q1 2010 to Q4 2025 39.7% a year, max drawdown 98.7%, 340 trades; 2022\u20132025, years the fit never saw, \u221258.6% a year (Bare Four-way rotation, fitted on 2010\u20132025: 105.9%). January to 4 December 2026: +12.3% (Bare Four-way rotation: \u22125.8%). Before, a copy of Bare Four-way rotation (#95) as it stood on 4 December 2026.' },
  175: { rules: 'Hold TQQQ unless the NFCI has risen over the last 1 weeks by more than 0.02. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 35,775 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (QLD), Over 1 (3), By more than 0.02 (0.06), Held while out GLD (SOXL). The map at 0.1%: 51.0% a year (23.1%), max drawdown 50.3% (97.4%); with one setting 10% off, at worst 28.3% and 70.1%. At 0.02%: 2007\u20132021 54.3%, 49.8%; Q1 2010 to Q4 2025 38.5% a year, max drawdown 67.3%, 532 trades; 2022\u20132025, years the fit never saw, 9.2% a year (Bare Credit change, fitted on 2010\u20132025: 32.9%). January to 4 December 2026: +1.8% (Bare Credit change: \u22121.7%). Before, a copy of Bare Credit change (#96) as it stood on 4 December 2026.' },
  178: { rules: 'Buy SOXL at the close when QQQ closed in the bottom 0.22 of its day\u2019s range (its IBS under that), and sell when it closed above 0.6 of the range. Between trades hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 73,827 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Buy under 0.22 (0.208), Sell over 0.6 (0.78). The map at 0.1%: 62.9% a year (61.0%), max drawdown 53.2% (89.6%); with one setting 10% off, at worst 51.2% and 61.9%. At 0.02%: 2007\u20132021 72.3%, 52.5%; Q1 2010 to Q4 2025 69.5% a year, max drawdown 55.1%, 1,114 trades; 2022\u20132025, years the fit never saw, 56.4% a year (Bare IBS, fitted on 2010\u20132025: 48.3%). January to 4 December 2026: +97.8% (Bare IBS: +17.8%). Before, a copy of Bare IBS (#99) as it stood on 4 December 2026.' },
  179: { rules: 'In TQQQ: 7 \u00d7 (account \u2212 floor). Floor: 96% of its start value, grown at the cash rate. Reset the split at each month\u2019s last close. The rest in SOXS. Spread each switch over two days, selling at one close and buying at the next: Yes. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 40,227 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (QQQ), Multiplier 7 (8), Floor 96% (86%), Of its start value, grown at the cash rate (the account\u2019s highest value so far), Checked each month\u2019s last close (every close), The rest in SOXS (SOXL). The map at 0.1%: 57.0% a year (15.8%), max drawdown 69.9% (96.1%); with one setting 10% off, at worst \u221266.7% and 100.0%. At 0.02%: 2007\u20132021 56.9%, 69.9%; Q1 2010 to Q4 2025 41.9% a year, max drawdown 81.7%, 5 trades; 2022\u20132025, years the fit never saw, \u221269.5% a year (Bare CPPI, fitted on 2010\u20132025: 54.1%). January to 4 December 2026: \u221290.8% (Bare CPPI: +33.0%). Before, a copy of Bare CPPI (#100) as it stood on 4 December 2026.' },
  180: { rules: 'Hold GLD while QQQ\u2019s ADX over 12 days is above 28 and the trend points up (+DI over \u2212DI): No. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 71,560 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (QLD), Signal fund QQQ (TQQQ), Over 12 (5), Is above 28 (37), Held while out TQQQ (SOXL). The map at 0.1%: 43.2% a year (45.7%), max drawdown 54.3% (91.3%); with one setting 10% off, at worst 33.3% and 74.8%. At 0.02%: 2007\u20132021 45.4%, 53.6%; Q1 2010 to Q4 2025 36.8% a year, max drawdown 77.7%, 278 trades; 2022\u20132025, years the fit never saw, 16.5% a year (Bare ADX, fitted on 2010\u20132025: 34.1%). January to 4 December 2026: \u221246.1% (Bare ADX: \u221257.2%). Before, a copy of Bare ADX (#101) as it stood on 4 December 2026.' },
  181: { rules: 'Hold TQQQ while SOXX\u2019s efficiency ratio over the last 39 days is above 0 and the net change is up: Yes. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 94,800 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (SOXS), Signal fund SOXX (BRKB), Over 39 (45), Is above 0 (0.22), Held while out GLD (TQQQ). The map at 0.1%: 50.0% a year (59.3%), max drawdown 41.2% (85.7%); with one setting 10% off, at worst 25.3% and 58.2%. At 0.02%: 2007\u20132021 53.0%, 40.5%; Q1 2010 to Q4 2025 37.4% a year, max drawdown 57.0%, 407 trades; 2022\u20132025, years the fit never saw, 15.0% a year (Bare Efficiency ratio, fitted on 2010\u20132025: 167.0%). January to 4 December 2026: +0.9% (Bare Efficiency ratio: +25.7%). Before, a copy of Bare Efficiency ratio (#102) as it stood on 4 December 2026.' },
  182: { rules: 'Hold TQQQ while SOXX is above its parabolic SAR (step 0.03, cap 0.06), read on the closes. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 31,184 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SOXX (SPY), Step 0.03 (0.1), Cap 0.06 (0.46), Held while out GLD (SOXL). The map at 0.1%: 36.2% a year (34.9%), max drawdown 39.9% (96.7%); with one setting 10% off, at worst 32.2% and 55.2%. At 0.02%: 2007\u20132021 39.1%, 38.6%; Q1 2010 to Q4 2025 35.1% a year, max drawdown 58.4%, 420 trades; 2022\u20132025, years the fit never saw, 31.0% a year (Bare Parabolic SAR, fitted on 2010\u20132025: 51.2%). January to 4 December 2026: +16.0% (Bare Parabolic SAR: +116.6%). Before, a copy of Bare Parabolic SAR (#103) as it stood on 4 December 2026.' },
  183: { rules: 'Hold TQQQ while SOXX\u2019s highest close of the last 115 days is at most 110 trading days old. Once out, back at a new high. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 46,851 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Signal fund SOXX (SPXL), The high of 115 (all days so far), Is at most 110 (85), Held while out GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 58.8% a year (30.9%), max drawdown 69.9% (95.1%); with one setting 10% off, at worst 32.6% and 95.1%. At 0.02%: 2007\u20132021 59.0%, 69.9%; Q1 2010 to Q4 2025 51.7% a year, max drawdown 69.9%, 14 trades; 2022\u20132025, years the fit never saw, 28.8% a year (Bare Days since the high, fitted on 2010\u20132025: 68.3%). January to 4 December 2026: \u22123.3% (Bare Days since the high: \u221212.5%). Before, a copy of Bare Days since the high (#104) as it stood on 4 December 2026.' },
  184: { rules: 'Hold SOXL unless SQQQ\u2019s worst day over the last 3 days is below -2.5%. While out hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 114,886 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SOXL (TQQQ), Signal fund SQQQ (SOXL), Over 3 (18), Is below -2.5% (-13%), Held while out cash (GLD). The map at 0.1%: 71.2% a year (34.5%), max drawdown 55.8% (75.3%); with one setting 10% off, at worst 41.6% and 65.4%. At 0.02%: 2007\u20132021 78.3%, 55.3%; Q1 2010 to Q4 2025 65.0% a year, max drawdown 66.1%, 810 trades; 2022\u20132025, years the fit never saw, 17.8% a year (Bare Worst day, fitted on 2010\u20132025: 62.3%). January to 4 December 2026: +25.1% (Bare Worst day: \u221211.8%). Before, a copy of Bare Worst day (#105) as it stood on 4 December 2026.' },
  185: { rules: 'Hold TQQQ unless QQQ ahead of the risk fund: their ratio is above its own average against SOXX over the last 180 days, While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 43,863 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Safe fund QQQ (BRKB), Is ahead of the risk fund: their ratio is above its own average (up on its own: its return is above the level), Risk fund SOXX (TQQQ), Over 180 (46), Held while out GLD (SQQQ). The map at 0.1%: 53.4% a year (49.5%), max drawdown 30.4% (71.6%); with one setting 10% off, at worst 51.6% and 34.6%. At 0.02%: 2007\u20132021 56.0%, 30.4%; Q1 2010 to Q4 2025 36.5% a year, max drawdown 76.8%, 168 trades; 2022\u20132025, years the fit never saw, 3.1% a year (Bare Two-fund ratio switch, fitted on 2010\u20132025: 209.0%). January to 4 December 2026: +8.7% (Bare Two-fund ratio switch: \u22122.9%). Before, a copy of Bare Two-fund ratio switch (#106) as it stood on 4 December 2026.' },
  186: { rules: 'Hold SOXS until the running shortfall of QQQ\u2019s daily returns below 0.84% a day passes 11%; back when the mirror sum above the drift passes it. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 71,503 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SOXS (TQQQ), Signal fund QQQ (TQQQ), Below a drift of 0.84% (0.592%), Passes 11% (2%), Held while out TQQQ (SOXL). The map at 0.1%: 79.1% a year (71.1%), max drawdown 69.9% (93.4%); with one setting 10% off, at worst \u221259.7% and 100.0%. At 0.02%: 2007\u20132021 79.2%, 69.9%; Q1 2010 to Q4 2025 17.8% a year, max drawdown 93.6%, 2 trades; 2022\u20132025, years the fit never saw, \u221246.3% a year (Bare CUSUM, fitted on 2010\u20132025: 34.3%). January to 4 December 2026: \u221292.4% (Bare CUSUM: +87.4%). Before, a copy of Bare CUSUM (#107) as it stood on 4 December 2026.' },
  187: { rules: 'Hold QQQ except on the Thursday and Friday of expiry week when SSO\u2019s RSI over 3 days at the close before is under 20. While out hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 51,614 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held QQQ (TQQQ), Signal fund SSO (TQQQ), RSI over 3 (5), RSI under 20 (60), Held while out SOXL (SQQQ), One trade per day Yes (No). The map at 0.1%: 19.9% a year (34.1%), max drawdown 45.0% (98.1%); with one setting 10% off, at worst 16.3% and 55.9%. At 0.02%: 2007\u20132021 20.5%, 44.8%; Q1 2010 to Q4 2025 17.6% a year, max drawdown 36.1%, 80 trades; 2022\u20132025, years the fit never saw, 10.8% a year (Bare Expiry day, fitted on 2010\u20132025: 40.1%). January to 4 December 2026: \u221233.3% (Bare Expiry day: +79.8%). Before, a copy of Bare Expiry day (#115) as it stood on 4 December 2026.' },
  188: { rules: 'Hold GLD for 6 sessions after QQQ closes on a Friday over the day before\u2019s close. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 18,251 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (BRKB), For 6 sessions (8 sessions), Signal fund QQQ (SPY), Closes on a Friday (Tuesday), Over the day before\u2019s close (high), Held between trades TQQQ (SOXL). The map at 0.1%: 39.4% a year (32.0%), max drawdown 65.1% (95.5%); with one setting 10% off, at worst 39.4% and 65.1%. At 0.02%: 2007\u20132021 45.3%, 64.1%; Q1 2010 to Q4 2025 35.5% a year, max drawdown 72.0%, 406 trades; 2022\u20132025, years the fit never saw, 17.5% a year (Bare Strong Friday, fitted on 2010\u20132025: 43.4%). January to 4 December 2026: \u221238.4% (Bare Strong Friday: +135.3%). Before, a copy of Bare Strong Friday (#116) as it stood on 4 December 2026.' },
  189: { rules: 'Hold SQQQ for 5 sessions after PSQ rose over 7 days by 4% to 9.5% with its RSI over 8 days from 6 to 62. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 200,615 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXS), For 5 sessions (8 sessions), Signal fund PSQ (SOXL), Rise over 7 (8), Rise from 4% (13.5%), Rise up to 9.5% (16%), RSI over 8 (5), RSI from 6 (55), RSI up to 62 (72), Held between trades TQQQ (SOXL). The map at 0.1%: 102.5% a year (44.3%), max drawdown 49.5% (98.7%); with one setting 10% off, at worst 41.5% and 94.2%. At 0.02%: 2007\u20132021 104.1%, 49.3%; Q1 2010 to Q4 2025 72.5% a year, max drawdown 72.8%, 70 trades; 2022\u20132025, years the fit never saw, 15.8% a year (Bare Steady climb, fitted on 2010\u20132025: 234.5%). January to 4 December 2026: \u221221.0% (Bare Steady climb: +456.6%). Before, a copy of Bare Steady climb (#117) as it stood on 4 December 2026.' },
  190: { rules: 'Hold TQQQ except on Wednesday to Friday when SOXX closed under its 231-day median the close before. While out hold SOXX.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 25,090 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Out on Wednesday to Friday (Thursday and Friday), Signal fund SOXX (SPY), Line over 231 (87), Held while out SOXX (QID). The map at 0.1%: 65.3% a year (56.3%), max drawdown 48.6% (82.7%); with one setting 10% off, at worst 54.8% and 75.2%. At 0.02%: 2007\u20132021 72.4%, 48.1%; Q1 2010 to Q4 2025 49.7% a year, max drawdown 73.7%, 752 trades; 2022\u20132025, years the fit never saw, 2.9% a year (Bare Down-trend late week, fitted on 2010\u20132025: 51.2%). January to 4 December 2026: \u221214.7% (Bare Down-trend late week: +50.7%). Before, a copy of Bare Down-trend late week (#118) as it stood on 4 December 2026.' },
  191: { rules: 'Hold TQQQ from a close of BRKB more than 3.75 deviations under its 380-day average until a close over the upper band. Between trades hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 74,351 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (SOXL), Signal fund BRKB (SOXX), Under the band by 3.75 (0.5), Band over 380 (3), Until a close over the upper band (the middle line), Held between trades SOXS (TQQQ), One trade per day No (Yes). The map at 0.1%: 75.3% a year (39.9%), max drawdown 69.9% (94.5%); with one setting 10% off, at worst \u221241.4% and 100.0%. At 0.02%: 2007\u20132021 75.3%, 69.9%; Q1 2010 to Q4 2025 40.0% a year, max drawdown 81.7%, 0 trades; 2022\u20132025, years the fit never saw, 7.3% a year (Bare Bollinger dip-buy, fitted on 2010\u20132025: 53.6%). January to 4 December 2026: \u22129.4% (Bare Bollinger dip-buy: +1.2%). Before, a copy of Bare Bollinger dip-buy (#120) as it stood on 4 December 2026.' },
  192: { rules: 'Hold SOXS for the next month after one where PSQ ended up by more than 9.2%. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 38,456 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SOXS (SOXL), For the next month (week), Signal fund PSQ (TQQQ), Ended up (down), Held between trades TQQQ (QLD). The map at 0.1%: 59.1% a year (35.5%), max drawdown 69.9% (89.7%); with one setting 10% off, at worst 39.0% and 85.8%. At 0.02%: 2007\u20132021 59.2%, 69.9%; Q1 2010 to Q4 2025 30.9% a year, max drawdown 91.9%, 12 trades; 2022\u20132025, years the fit never saw, \u221217.9% a year (Bare Weekly reversal, fitted on 2010\u20132025: 30.8%). January to 4 December 2026: \u22125.8% (Bare Weekly reversal: \u221240.7%). Before, a copy of Bare Weekly reversal (#121) as it stood on 4 December 2026.' },
  193: { rules: 'Hold SOXL from a close of SPY in the bottom 0.2 of its day\u2019s range with its RSI over 2 days under 22 until a close over the day before\u2019s high. Between trades hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 101,699 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: IBS under 0.2 (0.5), RSI over 2 (13), RSI under 22 (45), Held between trades cash (QLD). The map at 0.1%: 67.2% a year (46.3%), max drawdown 50.0% (87.2%); with one setting 10% off, at worst 42.6% and 50.0%. At 0.02%: 2007\u20132021 71.1%, 50.0%; Q1 2010 to Q4 2025 56.4% a year, max drawdown 51.2%, 446 trades; 2022\u20132025, years the fit never saw, 17.9% a year (Bare IBS and RSI dip, fitted on 2010\u20132025: 51.8%). January to 4 December 2026: +81.0% (Bare IBS and RSI dip: +7.1%). Before, a copy of Bare IBS and RSI dip (#122) as it stood on 4 December 2026.' },
  194: { rules: 'Hold SOXL from a close of SPY with its Williams %R over 3 days under -88 until a %R over -5 or a close over the day before\u2019s high: Yes. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 76,086 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SPY (QQQ), %R over 3 (15), Under -88 (-51), Until a %R over -5 (-75), Held between trades GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 73.0% a year (63.5%), max drawdown 51.7% (90.9%); with one setting 10% off, at worst 37.5% and 53.4%. At 0.02%: 2007\u20132021 82.2%, 51.2%; Q1 2010 to Q4 2025 64.7% a year, max drawdown 58.3%, 508 trades; 2022\u20132025, years the fit never saw, 45.8% a year (Bare Williams %R dip, fitted on 2010\u20132025: 58.4%). January to 4 December 2026: +3.8% (Bare Williams %R dip: +32.0%). Before, a copy of Bare Williams %R dip (#123) as it stood on 4 December 2026.' },
  195: { rules: 'Hold SOXL from a close of QQQ more than 2.75 average day ranges of the last 48 days under its 22-day high in the bottom 0.1 of its day\u2019s range until a close over the day before\u2019s high. Between trades hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 179,084 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund QQQ (SPY), Ranges under the high 2.75 (3.5), Range over 48 (6), IBS under 0.1 (0.45), Held between trades cash (TQQQ). The map at 0.1%: 65.9% a year (57.9%), max drawdown 39.3% (92.2%); with one setting 10% off, at worst 44.7% and 69.9%. At 0.02%: 2007\u20132021 68.7%, 39.3%; Q1 2010 to Q4 2025 51.1% a year, max drawdown 62.1%, 324 trades; 2022\u20132025, years the fit never saw, 29.5% a year (Bare Rubber band, fitted on 2010\u20132025: 73.5%). January to 4 December 2026: +140.0% (Bare Rubber band: +16.4%). Before, a copy of Bare Rubber band (#124) as it stood on 4 December 2026.' },
  196: { rules: 'Hold SQQQ for 5 sessions after SQQQ closes under its lowest close of the 3 before it while over its 160-day average. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 157,157 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXL), Signal fund SQQQ (BRKB), Under its lowest close of 3 (5), While over its average of 160 (207), Held between trades TQQQ (BRKB). The map at 0.1%: 69.8% a year (41.1%), max drawdown 69.9% (59.4%); with one setting 10% off, at worst 47.6% and 73.2%. At 0.02%: 2007\u20132021 70.9%, 69.9%; Q1 2010 to Q4 2025 36.3% a year, max drawdown 78.1%, 54 trades; 2022\u20132025, years the fit never saw, \u22120.6% a year (Bare Pullback in an up trend, fitted on 2010\u20132025: 104.6%). January to 4 December 2026: \u22125.8% (Bare Pullback in an up trend: \u221217.7%). Before, a copy of Bare Pullback in an up trend (#125) as it stood on 4 December 2026.' },
  197: { rules: 'Hold TQQQ while GLD\u2019s downside swing over the last 2 days is under 21.5% a year. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 88,235 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Over 2 (280), Is under 21.5% (10.5%), Held while out SOXS (TQQQ). The map at 0.1%: 63.2% a year (32.4%), max drawdown 61.4% (95.1%); with one setting 10% off, at worst 52.7% and 66.4%. At 0.02%: 2007\u20132021 68.1%, 60.6%; Q1 2010 to Q4 2025 30.7% a year, max drawdown 87.9%, 455 trades; 2022\u20132025, years the fit never saw, \u221232.4% a year (Bare - Downside volatility, fitted on 2010\u20132025: 51.4%). January to 4 December 2026: \u221255.8% (Bare - Downside volatility: \u22125.8%). Before, a copy of Bare - Downside volatility (#135) as it stood on 4 December 2026.' },
  198: { rules: 'Hold SOXL in the even weeks of the Fed\u2019s meeting cycle. The weeks start -1 trading days from the paper\u2019s count. While out hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 2,362 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SOXL (QLD), Week start -1 (0), Held while out cash (QLD). The map at 0.1%: 37.2% a year (27.3%), max drawdown 74.9% (83.1%); with one setting 10% off, at worst 9.4% and 86.6%. At 0.02%: 2007\u20132021 42.7%, 72.7%; Q1 2010 to Q4 2025 24.6% a year, max drawdown 90.1%, 791 trades; 2022\u20132025, years the fit never saw, \u221223.9% a year (Bare - Fed-cycle weeks, fitted on 2010\u20132025: 12.5%). January to 4 December 2026: \u221228.1% (Bare - Fed-cycle weeks: +3.0%). Before, a copy of Bare - Fed-cycle weeks (#136) as it stood on 4 December 2026.' },
  199: { rules: 'Hold TQQQ after a Fed rate cut of at least 1.7 percentage points over 9 trading days, until the next move the other way. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 35,624 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: A move is at least 1.7 (0.05), Over 9 (17), Held while out SOXS (GLD). The map at 0.1%: 60.8% a year (36.1%), max drawdown 69.9% (91.2%); with one setting 10% off, at worst 32.6% and 95.1%. At 0.02%: 2007\u20132021 60.8%, 69.9%; Q1 2010 to Q4 2025 40.0% a year, max drawdown 81.7%, 0 trades; 2022\u20132025, years the fit never saw, 7.3% a year (Bare - Fed direction, fitted on 2010\u20132025: 21.0%). January to 4 December 2026: \u22125.8% (Bare - Fed direction: +20.4%). Before, a copy of Bare - Fed direction (#137) as it stood on 4 December 2026.' },
  200: { rules: 'Hold QID while the Fed\u2019s rate minus its average over the last 40 days is under -0.35 percentage points. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 53,026 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held QID (SOXL), Average over 40 (504), Is under -0.35 (-1.05), Held while out TQQQ (QQQ). The map at 0.1%: 59.7% a year (20.7%), max drawdown 58.1% (95.5%); with one setting 10% off, at worst 51.7% and 64.9%. At 0.02%: 2007\u20132021 60.2%, 58.1%; Q1 2010 to Q4 2025 38.3% a year, max drawdown 81.7%, 8 trades; 2022\u20132025, years the fit never saw, 5.0% a year (Bare - Fed rate against its average, fitted on 2010\u20132025: 13.8%). January to 4 December 2026: \u22125.8% (Bare - Fed rate against its average: +6.9%). Before, a copy of Bare - Fed rate against its average (#138) as it stood on 4 December 2026.' },
  201: { rules: 'Read BRKB\u2019s returns over the last 147 days (slow) and 34 days (fast). Both up: hold TQQQ. Slow up, fast down: SOXL. Slow down, fast up: SOXS. Both down: TQQQ. Checked at every close. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 196,695 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund BRKB (QQQ), Slow return over 147 (252), Fast return over 34 (42), Slow up, fast down SOXL (QLD), Slow down, fast up SOXS (QLD), Both down TQQQ (cash), Checked every close (each month\u2019s last close), One trade per day No (Yes). The map at 0.1%: 89.0% a year (34.0%), max drawdown 73.6% (69.0%); with one setting 10% off, at worst 60.2% and 73.6%. At 0.02%: 2007\u20132021 97.4%, 73.3%; Q1 2010 to Q4 2025 56.4% a year, max drawdown 73.3%, 385 trades; 2022\u20132025, years the fit never saw, 13.8% a year (Bare test - Momentum turning points, fitted on 2010\u20132025: 10.0%). January to 4 December 2026: \u22125.3% (Bare test - Momentum turning points: \u221215.4%). Before, a copy of Bare test - Momentum turning points (#139) as it stood on 4 December 2026.' },
  202: { rules: 'Hold TQQQ while the day\u2019s unusualness across QQQ, SPY, SOXX, GLD and BRKB is under 3.35. With the credit spread too: Yes. Normal is set by the last 56 days, and the reading averaged over 17 days. While out hold SQQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 158,723 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is under 3.35 (1.4), Normal from 56 (110), Averaged over 17 (4), Held while out SQQQ (QLD), One trade per day No (Yes). The map at 0.1%: 68.9% a year (42.2%), max drawdown 69.9% (87.7%); with one setting 10% off, at worst 42.4% and 83.3%. At 0.02%: 2007\u20132021 69.3%, 69.9%; Q1 2010 to Q4 2025 38.0% a year, max drawdown 81.7%, 12 trades; 2022\u20132025, years the fit never saw, \u22122.4% a year (Bare - Market turbulence, fitted on 2010\u20132025: 44.8%). January to 4 December 2026: \u22125.8% (Bare - Market turbulence: \u22127.8%). Before, a copy of Bare - Market turbulence (#140) as it stood on 4 December 2026.' },
  203: { rules: 'Hold TQQQ while BRKB is likely in its calm state (two states fitted on its last 4 years of daily returns, refitted every 70 trading days), with a calm chance above 0.4 averaged over 12 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 52,320 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund BRKB (QLD), Fitted on 4 (15), Refitted every 70 (360). The map at 0.1%: 65.8% a year (44.8%), max drawdown 40.7% (74.9%); with one setting 10% off, at worst 52.7% and 50.8%. At 0.02%: 2007\u20132021 66.7%, 40.5%; Q1 2010 to Q4 2025 50.3% a year, max drawdown 79.1%, 88 trades; 2022\u20132025, years the fit never saw, 6.1% a year (Bare - Two-state regime, fitted on 2010\u20132025: 56.9%). January to 4 December 2026: \u22125.8% (Bare - Two-state regime: +24.7%). Before, a copy of Bare - Two-state regime (#141) as it stood on 4 December 2026.' },
  204: { rules: 'Hold GLD while the funds\u2019 correlation surprise is under 1.3. With the credit spread too: No. Normal is set by the last 34 days, and the reading averaged over 7 days. While out hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 148,705 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is under 1.3 (1.2), With credit No (Yes), Normal from 34 (46), Averaged over 7 (20), One trade per day Yes (No). The map at 0.1%: 57.7% a year (28.5%), max drawdown 46.3% (77.7%); with one setting 10% off, at worst 37.3% and 59.0%. At 0.02%: 2007\u20132021 64.7%, 45.8%; Q1 2010 to Q4 2025 62.1% a year, max drawdown 68.5%, 884 trades; 2022\u20132025, years the fit never saw, 31.3% a year (Bare - Correlation surprise, fitted on 2010\u20132025: 73.8%). January to 4 December 2026: \u221255.5% (Bare - Correlation surprise: \u221222.9%). Before, a copy of Bare - Correlation surprise (#142) as it stood on 4 December 2026.' },
  205: { rules: 'Hold TQQQ until BRKB has beaten SPXL over the last 460 days by more than 10% and has risen over the last 750 days by more than 10% with its swings rising: Yes. Back in after a fall of 5% from its high since it went out. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 200,960 tried (stopped at its 30-minute budget) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (SOXL), Signal fund BRKB (TQQQ), Against SPXL (QQQ), Over 460 (600), By more than 10% (145%), Rising over 750 (15), By more than 10% (-5%), Swings rising Yes (No), Back after a fall of 5% (30%), Or after 15 days (18 days). The map at 0.1%: 115.4% a year (67.3%), max drawdown 62.8% (98.4%); with one setting 10% off, at worst 64.8% and 73.7%. At 0.02%: 2007\u20132021 117.4%, 62.7%; Q1 2010 to Q4 2025 42.4% a year, max drawdown 91.3%, 42 trades; 2022\u20132025, years the fit never saw, \u221234.6% a year (Bare - Bubble run-up, fitted on 2010\u20132025: 225.7%). January to 4 December 2026: \u22125.8% (Bare - Bubble run-up: \u221225.6%). Before, a copy of Bare - Bubble run-up (#143) as it stood on 4 December 2026.' },
  206: { rules: 'Hold TQQQ as SPXL\u2019s day says, its swing over the last 85 days against its average over 550 days. When the swing is high, fade the day, when it is low, follow it. While out hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 28,652 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SPXL (SPY), Swing over 85 (7), Against its average over 550 (90), Held while out cash (SOXL). The map at 0.1%: 49.9% a year (29.3%), max drawdown 48.2% (92.0%); with one setting 10% off, at worst 40.7% and 48.6%. At 0.02%: 2007\u20132021 66.1%, 48.2%; Q1 2010 to Q4 2025 47.7% a year, max drawdown 57.0%, 2,014 trades; 2022\u20132025, years the fit never saw, 29.4% a year (Bare - Volatility follow or fade, fitted on 2010\u20132025: 93.3%). January to 4 December 2026: +22.6% (Bare - Volatility follow or fade: +124.6%). Before, a copy of Bare - Volatility follow or fade (#144) as it stood on 4 December 2026.' },
  207: { rules: 'Market states Fund Hold QQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 15 tried (the map done) of Q1 2007 to Q4 2021 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held QQQ (TQQQ). The map at 0.1%: 16.9% a year (32.6%), max drawdown 53.4% (95.1%); with one setting 10% off, at worst 16.9% and 53.4%. At 0.02%: 2007\u20132021 16.9%, 53.4%; Q1 2010 to Q4 2025 18.7% a year, max drawdown 35.1%, 0 trades; 2022\u20132025, years the fit never saw, 12.2% a year (Bare test - Day pattern, fitted on 2010\u20132025: 7.3%). January to 4 December 2026: +6.9% (Bare test - Day pattern: \u22125.8%). Before, a copy of Bare test - Day pattern (#145) as it stood on 4 December 2026.' },
};
// The 6-25 test copies (the user, 5 December 2026: "can you start working on new bare strategies? one that starts in
// 2006 q1 and ends in 2025 q4, call them 6-25 and then strategy names"): the same, fitted on 2006-2025; a fitted one's
// card goes in TEST_625_CARDS.
const TEST_625_CARDS = {
  208: { rules: 'At each month end, compare SPY\u2019s and QQQ\u2019s returns over the last 66 trading days. If SPY did better, hold TQQQ. If QQQ did better, hold QLD. When the better one earned less than cash, hold GLD instead. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 26,400 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Lookback 66 (250), When SPY leads TQQQ (BRKB), When QQQ leads QLD (TQQQ), Held when out GLD (SOXL). The map at 0.1%: 34.9% a year (33.1%), max drawdown 51.7% (96.4%); with one setting 10% off, at worst 23.7% and 54.9%. At 0.02%: 2006\u20132025 35.6%, 51.7%; Q1 2010 to Q4 2025 36.3% a year, max drawdown 51.7%, 53 trades (Antonacci dual momentum \u2014 SPY vs QQQ \u2192 SPXL/TQQQ or cash, fitted on 2010\u20132025: 57.3%); 1990\u20132005, years the fit never saw, 17.8% a year, max drawdown 81.4% (Antonacci dual momentum \u2014 SPY vs QQQ \u2192 SPXL/TQQQ or cash: \u221210.7%, 100.0%). January to 4 December 2026: \u221228.3% (Antonacci dual momentum \u2014 SPY vs QQQ \u2192 SPXL/TQQQ or cash: +26.9%). Before, a copy of Antonacci dual momentum \u2014 SPY vs QQQ \u2192 SPXL/TQQQ or cash (#7) as it stood on 5 December 2026.' },
  210: { rules: 'Sell on a trailing stop Off under TQQQ\u2019s high since the buy. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 21 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Trailing stop Off (15%). The map at 0.1%: 15.1% a year (15.1%), max drawdown 47.8% (48.0%); with one setting 10% off, at worst 15.1% and 47.8%. At 0.02%: 2006\u20132025 16.7%, 46.8%; Q1 2010 to Q4 2025 20.9% a year, max drawdown 38.1%, 287 trades (MACD(12/26) \u2192 TQQQ/cash (+trailing stop), fitted on 2010\u20132025: 21.0%); 1990\u20132005, years the fit never saw, \u22120.6% a year, max drawdown 88.0% (MACD(12/26) \u2192 TQQQ/cash (+trailing stop): \u22120.0%, 86.8%). January to 4 December 2026: +44.2% (MACD(12/26) \u2192 TQQQ/cash (+trailing stop): +44.2%). Before, a copy of MACD(12/26) \u2192 TQQQ/cash (+trailing stop) (#17) as it stood on 5 December 2026.' },
  211: { rules: 'Hold TQQQ while QQQ\u2019s fast line, over 6 days, is above its slow line. The slow line covers the last 170 days. Use the Median for both lines. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 16,773 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fast window 6 (73), Slow window 170 (335). The map at 0.1%: 31.3% a year (31.6%), max drawdown 62.1% (69.9%); with one setting 10% off, at worst 26.8% and 66.6%. At 0.02%: 2006\u20132025 31.6%, 62.1%; Q1 2010 to Q4 2025 32.5% a year, max drawdown 62.1%, 40 trades (Golden/Death Cross 50/200 \u2192 TQQQ/cash, fitted on 2010\u20132025: 44.8%); 1990\u20132005, years the fit never saw, 15.6% a year, max drawdown 91.6% (Golden/Death Cross 50/200 \u2192 TQQQ/cash: 18.8%, 90.0%). January to 4 December 2026: +5.2% (Golden/Death Cross 50/200 \u2192 TQQQ/cash: \u22125.8%). Before, a copy of Golden/Death Cross 50/200 \u2192 TQQQ/cash (#19) as it stood on 5 December 2026.' },
  212: { rules: 'Size TQQQ so the holding swings about 26% a year. Measure the swings over the last 20 days. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 17,537 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Target vol 26% (47.5%). The map at 0.1%: 24.4% a year (32.3%), max drawdown 49.2% (74.5%); with one setting 10% off, at worst 23.0% and 52.9%. At 0.02%: 2006\u20132025 24.6%, 49.1%; Q1 2010 to Q4 2025 29.0% a year, max drawdown 37.7%, 32 trades (Vol-target TQQQ (scale to target vol), fitted on 2010\u20132025: 40.0%); 1990\u20132005, years the fit never saw, 15.0% a year, max drawdown 68.1% (Vol-target TQQQ (scale to target vol): 17.5%, 90.3%). January to 4 December 2026: +7.1% (Vol-target TQQQ (scale to target vol): +0.3%). Before, a copy of Vol-target TQQQ (scale to target vol) (#20) as it stood on 5 December 2026.' },
  213: { rules: 'Hold SOXX as the main fund. Hold SOXS while it is overextended. It is overextended when it closes 10% above its line. Use the Moving average for the line. The line covers the last 60 days. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 34,715 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund traded SOXX (TQQQ), Sell when above line 10% (54%), Center line Moving average (Median), Window 60 (240). The map at 0.1%: 33.1% a year (48.4%), max drawdown 62.7% (95.1%); with one setting 10% off, at worst 18.1% and 67.2%. At 0.02%: 2006\u20132025 35.6%, 62.6%; Q1 2010 to Q4 2025 43.5% a year, max drawdown 45.5%, 198 trades (Median overextension 250d, fitted on 2010\u20132025: 83.8%); 1990\u20132005, years the fit never saw, \u221215.7% a year, max drawdown 99.4% (Median overextension 250d: \u221224.3%, 100.0%). January to 4 December 2026: \u221278.3% (Median overextension 250d: +118.4%). Before, a copy of Median overextension 250d (#26) as it stood on 5 December 2026.' },
  214: { rules: 'Hold TQQQ by the calendar: the season, start month to end month. The season runs from the first trading day of July to the last trading day of August. With the turn pattern, hold TQQQ through the last 1 trading days of a month and the first 3 trading days of the next. Outside the window hold QQQ. Spread a switch between two funds over two days: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 702 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Season ends August (July). The map at 0.1%: 22.0% a year (21.7%), max drawdown 54.4% (56.0%); with one setting 10% off, at worst 22.0% and 54.4%. At 0.02%: 2006\u20132025 22.4%, 54.2%; Q1 2010 to Q4 2025 26.5% a year, max drawdown 43.9%, 32 trades (Seasonal TQQQ, fitted on 2010\u20132025: 27.1%); 1990\u20132005, years the fit never saw, 4.6% a year, max drawdown 93.5% (Seasonal TQQQ: 9.7%, 91.3%). January to 4 December 2026: \u22122.6% (Seasonal TQQQ: \u22128.8%). Before, a copy of Seasonal TQQQ (#55) as it stood on 5 December 2026.' },
  215: { rules: 'Buy TQQQ when it closes above its highest close of the last 35 days. Sell when it closes under its lowest close of the last 25 days, or under a stop 4.6 average daily moves below its highest close since the buy. The average move covers the last 5 days. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 24,811 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Buy above the high of 35 (19), Sell under the low of 25 (40), Stop: average moves below the peak 4.6 (4). The map at 0.1%: 23.3% a year (24.6%), max drawdown 33.0% (65.8%); with one setting 10% off, at worst 19.2% and 48.2%. At 0.02%: 2006\u20132025 24.1%, 32.6%; Q1 2010 to Q4 2025 25.6% a year, max drawdown 32.6%, 123 trades (Donchian breakout + ATR stop, fitted on 2010\u20132025: 34.6%); 1990\u20132005, years the fit never saw, 10.1% a year, max drawdown 74.9% (Donchian breakout + ATR stop: 7.6%, 84.1%). January to 4 December 2026: +12.8% (Donchian breakout + ATR stop: +0.4%). Before, a copy of Donchian breakout + ATR stop (#56) as it stood on 5 December 2026.' },
  216: { rules: 'Buy TQQQ at a Monday close under the prior day\u2019s close, selling over it. The closes compared are those of TQQQ. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 761 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Buying day Monday (Friday), Buy and sell levels close, selling over it (low, selling over its high), Signal fund TQQQ (QQQ), Held between trades GLD (QLD), One trade per day No (Yes). The map at 0.1%: 32.6% a year (33.3%), max drawdown 36.1% (71.7%); with one setting 10% off, at worst 32.6% and 36.1%. At 0.02%: 2006\u20132025 41.3%, 35.9%; Q1 2010 to Q4 2025 31.8% a year, max drawdown 28.0%, 603 trades (Bare Turnaround day, fitted on 2010\u20132025: 40.8%); 1990\u20132005, years the fit never saw, 20.8% a year, max drawdown 71.8% (Bare Turnaround day: 33.0%, 95.8%). January to 4 December 2026: \u221215.9% (Bare Turnaround day: \u22121.8%). Before, a copy of Bare Turnaround day (#57) as it stood on 5 December 2026.' },
  217: { rules: 'Hold TQQQ, and leave it while credit stress (NFCI) is above -0.26. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 2,758 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Credit veto -0.26 (-0.76), Held while out GLD (SPXL). The map at 0.1%: 32.3% a year (23.1%), max drawdown 69.9% (95.7%); with one setting 10% off, at worst 30.4% and 70.8%. At 0.02%: 2006\u20132025 32.5%, 69.9%; Q1 2010 to Q4 2025 36.4% a year, max drawdown 69.9%, 38 trades (Bare Credit stress switch, fitted on 2010\u20132025: 40.7%); 1990\u20132005, years the fit never saw, 3.5% a year, max drawdown 98.7% (Bare Credit stress switch: 12.1%, 92.4%). January to 4 December 2026: \u22125.8% (Bare Credit stress switch: +6.3%). Before, a copy of Bare Credit stress switch (#58) as it stood on 5 December 2026.' },
  218: { rules: 'Buy TQQQ at the close of the 5th to last trading day of a month. Only when TQQQ is at least 6.5% under its 1-year high. Not when it is 48% or more under it. Sell at the close of trading day 3 of the next month. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 33,555 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Buy on trading day 5th to last (6th to last), Under the 1-year high by at least 6.5% (5%), But less than 48% (68%), Held between trades GLD (SOXX), One trade per day No (Yes). The map at 0.1%: 28.2% a year (26.5%), max drawdown 38.6% (73.6%); with one setting 10% off, at worst 23.5% and 49.4%. At 0.02%: 2006\u20132025 30.7%, 37.1%; Q1 2010 to Q4 2025 34.2% a year, max drawdown 37.1%, 197 trades (Bare month-end dip, fitted on 2010\u20132025: 43.1%); 1990\u20132005, years the fit never saw, 27.6% a year, max drawdown 74.4% (Bare month-end dip: 28.3%, 85.3%). January to 4 December 2026: +1.5% (Bare month-end dip: +90.2%). Before, a copy of Bare month-end dip (#59) as it stood on 5 December 2026.' },
  219: { rules: 'Between big days hold cash. After TQQQ falls 5% or more in a day, buy it and sell at the next close.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 75 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Between big days cash (TQQQ), Buy for a day after a fall of 5% (15%). The map at 0.1%: 15.4% a year (33.7%), max drawdown 52.9% (90.1%); with one setting 10% off, at worst 14.3% and 52.9%. At 0.02%: 2006\u20132025 18.9%, 52.5%; Q1 2010 to Q4 2025 15.1% a year, max drawdown 40.6%, 546 trades (Bare big days, fitted on 2010\u20132025: 52.1%); 1990\u20132005, years the fit never saw, 3.8% a year, max drawdown 91.5% (Bare big days: 8.3%, 99.4%). January to 4 December 2026: +16.7% (Bare big days: \u221221.2%). Before, a copy of Bare big days (#60) as it stood on 5 December 2026.' },
  220: { rules: 'The line is TQQQ\u2019s median close over the last 140 days. Leave TQQQ on the first close under a level -7.5% from the line, but only while the line rises less than 90% a year and after 1 closes in a row under the line. Hold GLD until TQQQ closes back above that level.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 97,187 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Window 140 (7), Below line -7.5% (-8.2%), Only if line slope below 90% (Off), Held while out GLD (SOXL). The map at 0.1%: 39.8% a year (44.3%), max drawdown 58.5% (95.5%); with one setting 10% off, at worst 32.9% and 71.0%. At 0.02%: 2006\u20132025 40.7%, 57.7%; Q1 2010 to Q4 2025 43.6% a year, max drawdown 51.2%, 124 trades (Bare Below-median switch, fitted on 2010\u20132025: 71.5%); 1990\u20132005, years the fit never saw, 20.0% a year, max drawdown 94.5% (Bare Below-median switch: 1.9%, 99.9%). January to 4 December 2026: \u221224.2% (Bare Below-median switch: +18.9%). Before, a copy of Bare Below-median switch (#61) as it stood on 5 December 2026.' },
  221: { rules: 'Compare TQQQ’s growth with QQQ’s over the last 581 trading days. Average the start price over ±112 days. When TQQQ’s lead reaches 91%, sell TQQQ and hold SQQQ. Go back to TQQQ once the lead is down to 85%.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 12 December 2026 the defaults are your pick on its map of Q1 2006 to Q4 2025 ($10K once), fitted at a 0.1% trading cost and kept at 0.02% here: Lookback 581 (582), Start averaged over ± 112 (97), TQQQ ahead by at least 91% (89%), Back to TQQQ at lead ≤ 85% (87%), Held while aside SQQQ (SOXS). The map at 0.1%: 63.2% a year (74.4%), max drawdown 95.1% (95.1%); with one setting 10% off, at worst 32.7% and 95.1%. At 0.02%: 2006–2025 64.1%, 95.1%; Q1 2010 to Q4 2025 95.9% a year, max drawdown 73.6%, 66 trades (Bare ceiling, fitted on 2010–2025: 113.5%); 1990–2005, years the fit never saw, −28.8% a year, max drawdown 100.0% (Bare ceiling: −40.1%, 100.0%). January to 11 December 2026: −12.4% (Bare ceiling: +12.7%). Before, a copy of Bare ceiling (#64) as it stood on 5 December 2026.' },
  222: { rules: 'Compare TQQQ\u2019s growth with QQQ\u2019s over the last 569 trading days. Average the start price over \u00b11 days. Sell TQQQ when its lead falls under 17%. Go back to TQQQ if the lead recovers within 20 days of the break. Recovered means 2 points or more above the floor. It has to hold there for 4 closes in a row. Buy TQQQ back once the lead is -65% or more. It has to stay there for 3 closes in a row. After the break hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 109,360 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Lookback 569 (252), Start averaged over \u00b1 1 (51), Sell at lead under 17% (5%), Back at lead \u2265 -65% (-66%), Closes in a row 3 (4), Held after the break GLD (SOXL), One trade per day No (Yes). The map at 0.1%: 36.4% a year (49.5%), max drawdown 58.1% (97.1%); with one setting 10% off, at worst \u22122.3% and 95.4%. At 0.02%: 2006\u20132025 44.6%, 58.1%; Q1 2010 to Q4 2025 48.2% a year, max drawdown 58.1%, 421 trades (Bare floor, fitted on 2010\u20132025: 91.5%); 1990\u20132005, years the fit never saw, 5.0% a year, max drawdown 96.6% (Bare floor: \u22125.2%, 100.0%). January to 4 December 2026: \u221224.3% (Bare floor: \u221259.0%). Before, a copy of Bare floor (#65) as it stood on 5 December 2026.' },
  223: { rules: 'Compare TQQQ\u2019s growth with QQQ\u2019s over the last 1008 trading days. Average the start price over \u00b1198 days. The deep buy is armed once TQQQ\u2019s lead falls under -22%. Then buy TQQQ at the first close with the lead at -85% or lower. Sell once the lead is back at 52% or more. Between trades hold QQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 34,109 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Lookback 1008 (260), Deep buy at lead \u2264 -85% (-26.5%), Back at lead \u2265 52% (76%), Held between trades QQQ (SQQQ), One trade per day Yes (No). The map at 0.1%: 26.6% a year (50.5%), max drawdown 53.1% (95.1%); with one setting 10% off, at worst 12.0% and 95.1%. At 0.02%: 2006\u20132025 26.6%, 53.1%; Q1 2010 to Q4 2025 22.7% a year, max drawdown 43.9%, 2 trades (Bare deep buy, fitted on 2010\u20132025: 76.0%); 1990\u20132005, years the fit never saw, 3.8% a year, max drawdown 98.1% (Bare deep buy: \u221256.5%, 100.0%). January to 4 December 2026: +6.9% (Bare deep buy: \u22125.8%). Before, a copy of Bare deep buy (#66) as it stood on 5 December 2026.' },
  224: { rules: 'Read QQQ\u2019s RSI over 2 days. Leave TQQQ when it reaches 54. Go back once it is under 29. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 35,148 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: RSI over 2 (6), Leave at RSI 54 (92), Back at RSI 29 (23), Held while out GLD (QQQ). The map at 0.1%: 38.3% a year (31.7%), max drawdown 51.2% (95.1%); with one setting 10% off, at worst 24.6% and 60.7%. At 0.02%: 2006\u20132025 51.0%, 51.2%; Q1 2010 to Q4 2025 38.2% a year, max drawdown 41.3%, 848 trades (Bare RSI overheat, fitted on 2010\u20132025: 50.0%); 1990\u20132005, years the fit never saw, 0.3% a year, max drawdown 93.9% (Bare RSI overheat: \u22121.5%, 100.0%). January to 4 December 2026: \u22123.2% (Bare RSI overheat: \u22122.7%). Before, a copy of Bare RSI overheat (#68) as it stood on 5 December 2026.' },
  225: { rules: 'Hold TQQQ while QQQ\u2019s MACD (7, 30, 15) is above its signal line and above zero; hold GLD otherwise.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 63,567 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: MACD fast 7 (4), MACD slow 30 (40), MACD signal 15 (14), Held while out GLD (BRKB). The map at 0.1%: 26.6% a year (25.6%), max drawdown 38.3% (73.3%); with one setting 10% off, at worst 23.1% and 48.3%. At 0.02%: 2006\u20132025 30.2%, 36.5%; Q1 2010 to Q4 2025 33.8% a year, max drawdown 32.9%, 289 trades (Bare MACD, fitted on 2010\u20132025: 41.0%); 1990\u20132005, years the fit never saw, \u22120.3% a year, max drawdown 84.3% (Bare MACD: 13.4%, 79.9%). January to 4 December 2026: +37.8% (Bare MACD: +70.3%). Before, a copy of Bare MACD (#70) as it stood on 5 December 2026.' },
  226: { rules: 'Hold SQQQ while BRKB\u2019s return over the last 38 days is above 5.9% plus what cash earned at the Fed rate over those days: No. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 181,471 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: One trade per day No (Yes). The map at 0.1%: 62.5% a year (55.8%), max drawdown 69.9% (74.4%); with one setting 10% off, at worst 44.2% and 79.6%. At 0.02%: 2006\u20132025 66.6%, 69.9%; Q1 2010 to Q4 2025 82.6% a year, max drawdown 69.9%, 272 trades (Bare Return switch, fitted on 2010\u20132025: 78.2%); 1990\u20132005, years the fit never saw, \u22126.8% a year, max drawdown 98.4% (Bare Return switch: \u22124.2%, 98.3%). January to 4 December 2026: +132.0% (Bare Return switch: +81.9%). Before, a copy of Bare Return switch (#84) as it stood on 5 December 2026.' },
  227: { rules: 'Compare SPXL\u2019s close today with 4 past closes, from 65 trading days back to 250 days back. For every one of them it is more than 20% above, an equal part of the money goes into SOXS. The rest is in SOXL. Hold it for up to 3 closes after each switch into it, then cash until the next. When it beats only some of them, hold TQQQ. Checked, and the split reset, at each week\u2019s last close. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 186,893 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SPXL (SOXX), Past closes 4 (2), Nearest 65 (294), Farthest 250 (440), Above by more than 20% (21.2%), Fund when above SOXS (TQQQ), Hold the rest for up to 3 closes after each switch into it, then cash until the next (while the rule says so), Beats only some TQQQ (SQQQ), Checked each week\u2019s last close (every close). The map at 0.1%: 74.9% a year (47.3%), max drawdown 44.2% (98.4%); with one setting 10% off, at worst 39.3% and 69.3%. At 0.02%: 2006\u20132025 77.1%, 44.2%; Q1 2010 to Q4 2025 81.4% a year, max drawdown 44.2%, 146 trades (Bare Run-up switch, fitted on 2010\u20132025: 94.3%); 1990\u20132005, years the fit never saw, 9.6% a year, max drawdown 90.9% (Bare Run-up switch: \u221231.4%, 100.0%). January to 4 December 2026: +49.7% (Bare Run-up switch: \u22125.8%). Before, a copy of Bare Run-up switch (#85) as it stood on 5 December 2026.' },
  228: { rules: 'Hold SOXS while BRKB\u2019s steadiness over the last 46 days is above 2.4, counting only the gain above the Fed rate: No. While out hold QLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 157,011 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Over 46 (50), Is above 2.4 (3.2), Held while out QLD (SOXL), One trade per day Yes (No). The map at 0.1%: 51.0% a year (60.5%), max drawdown 64.7% (96.4%); with one setting 10% off, at worst 30.6% and 75.3%. At 0.02%: 2006\u20132025 53.5%, 64.5%; Q1 2010 to Q4 2025 57.1% a year, max drawdown 64.5%, 356 trades (Bare Risk-adjusted return switch, fitted on 2010\u20132025: 96.9%); 1990\u20132005, years the fit never saw, \u22124.5% a year, max drawdown 97.8% (Bare Risk-adjusted return switch: \u221232.3%, 100.0%). January to 4 December 2026: +21.4% (Bare Risk-adjusted return switch: +80.2%). Before, a copy of Bare Risk-adjusted return switch (#86) as it stood on 5 December 2026.' },
  229: { rules: 'Hold SOXS while BRKB\u2019s return over the last 46 days counting the return at all: Yes, with that return above 8.9% and more than 38% of those days were up days. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 157,117 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is above 8.9% (8.5%), Held while out TQQQ (SOXL). The map at 0.1%: 74.2% a year (70.4%), max drawdown 74.0% (83.2%); with one setting 10% off, at worst 38.7% and 82.1%. At 0.02%: 2006\u20132025 77.2%, 73.7%; Q1 2010 to Q4 2025 83.9% a year, max drawdown 71.4%, 182 trades (Bare Steady-climb switch, fitted on 2010\u20132025: 95.6%); 1990\u20132005, years the fit never saw, \u221226.4% a year, max drawdown 99.9% (Bare Steady-climb switch: \u221231.4%, 100.0%). January to 4 December 2026: \u221230.9% (Bare Steady-climb switch: \u221228.6%). Before, a copy of Bare Steady-climb switch (#87) as it stood on 5 December 2026.' },
  230: { rules: 'Hold TQQQ while SOXX closes within 14.5% of its highest close of the last 160 days. Once out, come back within 9% of it. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 87,965 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SOXX (QLD), Out beyond 14.5% (3.5%), The high of 160 (2), Back within 9% (0.1%), Held while out GLD (SOXL), One trade per day No (Yes). The map at 0.1%: 43.8% a year (38.1%), max drawdown 43.6% (96.6%); with one setting 10% off, at worst 39.6% and 61.5%. At 0.02%: 2006\u20132025 44.2%, 43.5%; Q1 2010 to Q4 2025 47.5% a year, max drawdown 43.5%, 32 trades (Bare Distance from the high, fitted on 2010\u20132025: 72.8%); 1990\u20132005, years the fit never saw, 10.7% a year, max drawdown 81.8% (Bare Distance from the high: 4.1%, 98.9%). January to 4 December 2026: +16.9% (Bare Distance from the high: \u22121.3%). Before, a copy of Bare Distance from the high (#88) as it stood on 5 December 2026.' },
  231: { rules: 'Hold GLD while SOXX\u2019s return over the last 45 days is under -4.5%. Otherwise hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 91,825 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (SOXL), Signal fund SOXX (TQQQ), Return over 45 (4), Is under -4.5% (-7.6%). The map at 0.1%: 44.1% a year (47.9%), max drawdown 56.3% (95.0%); with one setting 10% off, at worst 35.9% and 73.5%. At 0.02%: 2006\u20132025 45.9%, 55.4%; Q1 2010 to Q4 2025 42.4% a year, max drawdown 55.4%, 244 trades (Bare Short-term reversal, fitted on 2010\u20132025: 73.7%); 1990\u20132005, years the fit never saw, \u22120.1% a year, max drawdown 99.8% (Bare Short-term reversal: 6.2%, 99.6%). January to 4 December 2026: \u22127.9% (Bare Short-term reversal: +9.7%). Before, a copy of Bare Short-term reversal (#89) as it stood on 5 December 2026.' },
  232: { rules: 'Hold GLD while QQQ\u2019s volatility over the last 280 days divided by its volatility over the last 65 days is under 1.06. While out hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 185,493 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (SOXL), Signal fund QQQ (BRKB), Short window 280 (550), Long window 65 (440), Is under 1.06 (1), Held while out TQQQ (GLD). The map at 0.1%: 49.3% a year (46.6%), max drawdown 35.4% (98.4%); with one setting 10% off, at worst 28.3% and 66.5%. At 0.02%: 2006\u20132025 50.0%, 35.4%; Q1 2010 to Q4 2025 46.0% a year, max drawdown 35.4%, 122 trades (Bare Volatility trend, fitted on 2010\u20132025: 82.0%); 1990\u20132005, years the fit never saw, \u22120.2% a year, max drawdown 95.9% (Bare Volatility trend: 0.4%, 98.3%). January to 4 December 2026: +0.9% (Bare Volatility trend: \u221220.8%). Before, a copy of Bare Volatility trend (#91) as it stood on 5 December 2026.' },
  233: { rules: 'Read BRKB\u2019s volatility over the last 32 days. Hold TQQQ while it is under 19% a year, GLD between that and 53%, and TQQQ above it. Checked at every close. Spread each switch over two days, selling at one close and buying at the next: Yes. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 165,465 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund BRKB (SOXX), Over 32 (27), First level 19% (37.8%), Between the levels GLD (SOXS), Second level 53% (41%), Above the second level TQQQ (SOXX), Checked every close (each week\u2019s last close). The map at 0.1%: 55.4% a year (60.9%), max drawdown 49.1% (86.9%); with one setting 10% off, at worst 40.4% and 68.0%. At 0.02%: 2006\u20132025 56.4%, 49.1%; Q1 2010 to Q4 2025 51.1% a year, max drawdown 49.0%, 126 trades (Bare Volatility ladder, fitted on 2010\u20132025: 85.6%); 1990\u20132005, years the fit never saw, \u221216.7% a year, max drawdown 99.2% (Bare Volatility ladder: 1.3%, 95.0%). January to 4 December 2026: \u221227.4% (Bare Volatility ladder: \u221240.2%). Before, a copy of Bare Volatility ladder (#92) as it stood on 5 December 2026.' },
  234: { rules: 'Hold TQQQ while SOXX\u2019s average daily return over the last 150 days less the Fed rate: No, is more than 1.4 times its daily variance over the last 2 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 159,541 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Signal fund SOXX (QQQ), Return over 150 (550), Less the Fed rate No (Yes), Is more than 1.4 (3.9), Variance over 2 (460), Held while out GLD (SOXL), One trade per day Yes (No). The map at 0.1%: 49.9% a year (50.3%), max drawdown 49.1% (97.7%); with one setting 10% off, at worst 37.4% and 55.8%. At 0.02%: 2006\u20132025 52.5%, 47.8%; Q1 2010 to Q4 2025 59.9% a year, max drawdown 47.8%, 378 trades (Bare Drift against drag, fitted on 2010\u20132025: 87.6%); 1990\u20132005, years the fit never saw, 7.9% a year, max drawdown 83.6% (Bare Drift against drag: \u22128.5%, 100.0%). January to 4 December 2026: \u22128.8% (Bare Drift against drag: +64.3%). Before, a copy of Bare Drift against drag (#93) as it stood on 5 December 2026.' },
  235: { rules: 'Hold TQQQ while the day-to-day autocorrelation of GLD\u2019s returns over the last 12 days is at or above -0.21. While out hold SQQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 159,189 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund GLD (QLD), Over 12 (16), Is at or above -0.21 (-0.08), Held while out SQQQ (GLD), One trade per day No (Yes). The map at 0.1%: 60.7% a year (40.2%), max drawdown 69.9% (80.2%); with one setting 10% off, at worst 25.0% and 87.7%. At 0.02%: 2006\u20132025 69.7%, 69.9%; Q1 2010 to Q4 2025 42.9% a year, max drawdown 69.9%, 533 trades (Bare Autocorrelation regime, fitted on 2010\u20132025: 65.4%); 1990\u20132005, years the fit never saw, \u221235.4% a year, max drawdown 100.0% (Bare Autocorrelation regime: 2.5%, 98.0%). January to 4 December 2026: \u221249.3% (Bare Autocorrelation regime: +21.8%). Before, a copy of Bare Autocorrelation regime (#94) as it stood on 5 December 2026.' },
  236: { rules: 'Over the last 400 days: Compare the returns of BRKB, (when it leads, hold SOXS), GLD, (when it leads, hold cash), SSO, (when it leads, hold TQQQ), QQQ (when it leads, hold SOXL). The leader must be up more than 21.5%, else hold SOXL. Checked at each month\u2019s last close. Spread each switch over two days, selling at one close and buying at the next: Yes. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 191,869 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Return over 400 (480), Slot 1 signal BRKB (SOXX), Slot 1 holds SOXS (TQQQ), Slot 2 signal GLD (SSO), Slot 3 signal SSO (GLD), Slot 4 holds SOXL (SQQQ), The leader must beat 21.5% (17.2%), Checked each month\u2019s last close (every close), One trade per day Yes (No). The map at 0.1%: 66.8% a year (58.4%), max drawdown 69.9% (94.7%); with one setting 10% off, at worst 32.4% and 82.7%. At 0.02%: 2006\u20132025 67.3%, 69.9%; Q1 2010 to Q4 2025 80.3% a year, max drawdown 68.8%, 60 trades (Bare Four-way rotation, fitted on 2010\u20132025: 89.3%); 1990\u20132005, years the fit never saw, \u221223.6% a year, max drawdown 99.9% (Bare Four-way rotation: \u221241.7%, 100.0%). January to 4 December 2026: \u221234.8% (Bare Four-way rotation: \u22125.8%). Before, a copy of Bare Four-way rotation (#95) as it stood on 5 December 2026.' },
  237: { rules: 'Hold TQQQ unless the NFCI has risen over the last 41 weeks by more than 0. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 38,756 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (QLD), Over 41 (3), By more than 0 (0.06), Held while out GLD (SOXL). The map at 0.1%: 41.6% a year (23.7%), max drawdown 48.2% (97.4%); with one setting 10% off, at worst 27.1% and 64.4%. At 0.02%: 2006\u20132025 42.4%, 48.0%; Q1 2010 to Q4 2025 42.6% a year, max drawdown 48.0%, 128 trades (Bare Credit change, fitted on 2010\u20132025: 49.4%); 1990\u20132005, years the fit never saw, \u221222.4% a year, max drawdown 99.7% (Bare Credit change: 3.2%, 99.7%). January to 4 December 2026: +10.3% (Bare Credit change: \u22121.7%). Before, a copy of Bare Credit change (#96) as it stood on 5 December 2026.' },
  238: { rules: 'Hold TQQQ unless the Baa credit spread is above its own average the average over the last 230 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 15,077 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Out while the spread is above its own average (a level), The average over 230 (50), Held while out GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 30.8% a year (31.3%), max drawdown 59.0% (94.2%); with one setting 10% off, at worst 26.7% and 70.9%. At 0.02%: 2006\u20132025 31.8%, 58.2%; Q1 2010 to Q4 2025 31.3% a year, max drawdown 58.2%, 75 trades (Bare Credit spread, fitted on 2010\u20132025: 46.3%); 1990\u20132005, years the fit never saw, 12.9% a year, max drawdown 83.8% (Bare Credit spread: \u221217.0%, 99.9%). January to 4 December 2026: \u22128.4% (Bare Credit spread: \u221212.5%). Before, a copy of Bare Credit spread (#97) as it stood on 5 December 2026.' },
  240: { rules: 'Buy SOXL at the close when QQQ closed in the bottom 0.196 of its day\u2019s range (its IBS under that), and sell when it closed above 0.6 of the range. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 59,977 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Buy under 0.196 (0.208), Sell over 0.6 (0.78), Held between trades GLD (cash). The map at 0.1%: 64.3% a year (55.7%), max drawdown 59.2% (89.6%); with one setting 10% off, at worst 52.3% and 62.0%. At 0.02%: 2006\u20132025 83.0%, 58.1%; Q1 2010 to Q4 2025 79.7% a year, max drawdown 51.8%, 1,028 trades (Bare IBS, fitted on 2010\u20132025: 85.6%); 1990\u20132005, years the fit never saw, \u22129.6% a year, max drawdown 99.5% (Bare IBS: \u221219.4%, 99.3%). January to 4 December 2026: +51.5% (Bare IBS: +17.8%). Before, a copy of Bare IBS (#99) as it stood on 5 December 2026.' },
  243: { rules: 'Hold SOXS while BRKB\u2019s efficiency ratio over the last 45 days is above 0.208 and the net change is up: Yes. While out hold QLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 173,663 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is above 0.208 (0.22), Held while out QLD (TQQQ). The map at 0.1%: 56.8% a year (67.0%), max drawdown 62.2% (87.6%); with one setting 10% off, at worst 28.4% and 74.1%. At 0.02%: 2006\u20132025 59.4%, 61.7%; Q1 2010 to Q4 2025 65.8% a year, max drawdown 61.7%, 348 trades (Bare Efficiency ratio, fitted on 2010\u20132025: 89.8%); 1990\u20132005, years the fit never saw, \u22127.7% a year, max drawdown 97.2% (Bare Efficiency ratio: \u22126.9%, 99.6%). January to 4 December 2026: +16.6% (Bare Efficiency ratio: +25.7%). Before, a copy of Bare Efficiency ratio (#102) as it stood on 5 December 2026.' },
  244: { rules: 'Hold TQQQ while SOXL is above its parabolic SAR (step 0.03, cap 0.05), read on the closes. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 50,625 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SOXL (SPY), Step 0.03 (0.1), Cap 0.05 (0.46), Held while out GLD (SOXL), One trade per day No (Yes). The map at 0.1%: 32.4% a year (34.9%), max drawdown 43.6% (97.0%); with one setting 10% off, at worst 28.3% and 53.8%. At 0.02%: 2006\u20132025 34.9%, 43.2%; Q1 2010 to Q4 2025 37.0% a year, max drawdown 43.2%, 181 trades (Bare Parabolic SAR, fitted on 2010\u20132025: 75.4%); 1990\u20132005, years the fit never saw, 6.8% a year, max drawdown 91.3% (Bare Parabolic SAR: 8.6%, 99.8%). January to 4 December 2026: +16.6% (Bare Parabolic SAR: +116.6%). Before, a copy of Bare Parabolic SAR (#103) as it stood on 5 December 2026.' },
  245: { rules: 'Hold TQQQ while SOXX\u2019s highest close of the last 115 days is at most 110 trading days old. Once out, back at a new high. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 76,823 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Signal fund SOXX (SPXL), The high of 115 (all days so far), Is at most 110 (85), Held while out GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 48.4% a year (35.9%), max drawdown 69.9% (95.1%); with one setting 10% off, at worst 25.4% and 95.1%. At 0.02%: 2006\u20132025 48.6%, 69.9%; Q1 2010 to Q4 2025 51.7% a year, max drawdown 69.9%, 14 trades (Bare Days since the high, fitted on 2010\u20132025: 54.9%); 1990\u20132005, years the fit never saw, 11.3% a year, max drawdown 95.6% (Bare Days since the high: \u22129.6%, 99.9%). January to 4 December 2026: \u22123.3% (Bare Days since the high: \u221212.5%). Before, a copy of Bare Days since the high (#104) as it stood on 5 December 2026.' },
  246: { rules: 'Hold GLD unless SOXS\u2019s worst day over the last 400 days is below -29.5%. While out hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 75,328 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (TQQQ), Signal fund SOXS (SOXL), Over 400 (18), Is below -29.5% (-13%), Held while out SOXL (GLD), One trade per day Yes (No). The map at 0.1%: 39.8% a year (36.0%), max drawdown 49.0% (75.3%); with one setting 10% off, at worst 29.3% and 79.6%. At 0.02%: 2006\u20132025 39.9%, 49.0%; Q1 2010 to Q4 2025 45.4% a year, max drawdown 49.0%, 10 trades (Bare Worst day, fitted on 2010\u20132025: 50.6%); 1990\u20132005, years the fit never saw, \u221234.9% a year, max drawdown 100.0% (Bare Worst day: 14.1%, 63.8%). January to 4 December 2026: +72.8% (Bare Worst day: \u221211.8%). Before, a copy of Bare Worst day (#105) as it stood on 5 December 2026.' },
  247: { rules: 'Hold TQQQ unless BRKB up on its own: its return is above the level over the last 46 days, the level 8.9%. While out hold SQQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 115,771 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Return above 8.9% (8.5%). The map at 0.1%: 67.7% a year (68.5%), max drawdown 69.9% (71.6%); with one setting 10% off, at worst 43.0% and 81.1%. At 0.02%: 2006\u20132025 70.6%, 69.9%; Q1 2010 to Q4 2025 80.0% a year, max drawdown 69.9%, 182 trades (Bare Two-fund ratio switch, fitted on 2010\u20132025: 84.6%); 1990\u20132005, years the fit never saw, \u221219.8% a year, max drawdown 99.8% (Bare Two-fund ratio switch: \u221217.1%, 99.7%). January to 4 December 2026: +3.3% (Bare Two-fund ratio switch: \u22122.9%). Before, a copy of Bare Two-fund ratio switch (#106) as it stood on 5 December 2026.' },
  248: { rules: 'Hold GLD until the running shortfall of QLD\u2019s daily returns below 0.76% a day passes 1%; back when the mirror sum above the drift passes it. While out hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 47,784 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (TQQQ), Signal fund QLD (TQQQ), Below a drift of 0.76% (0.592%), Passes 1% (2%). The map at 0.1%: 52.1% a year (54.4%), max drawdown 54.9% (95.3%); with one setting 10% off, at worst 35.0% and 67.7%. At 0.02%: 2006\u20132025 62.7%, 53.6%; Q1 2010 to Q4 2025 62.0% a year, max drawdown 50.4%, 1,284 trades (Bare CUSUM, fitted on 2010\u20132025: 97.9%); 1990\u20132005, years the fit never saw, 0.7% a year, max drawdown 96.3% (Bare CUSUM: \u221211.1%, 99.6%). January to 4 December 2026: +45.6% (Bare CUSUM: +87.4%). Before, a copy of Bare CUSUM (#107) as it stood on 5 December 2026.' },
  249: { rules: 'Hold QQQ except on the expiry day when PSQ\u2019s RSI over 5 days at the close before is under 45. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 64,860 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held QQQ (TQQQ), Sessions out the expiry day (the Thursday and Friday of expiry week), Signal fund PSQ (TQQQ), RSI under 45 (60), Held while out SOXS (SQQQ). The map at 0.1%: 19.8% a year (32.9%), max drawdown 50.3% (98.1%); with one setting 10% off, at worst 17.1% and 57.3%. At 0.02%: 2006\u20132025 22.6%, 49.3%; Q1 2010 to Q4 2025 25.0% a year, max drawdown 39.0%, 230 trades (Bare Expiry day, fitted on 2010\u20132025: 69.9%); 1990\u20132005, years the fit never saw, 22.9% a year, max drawdown 84.8% (Bare Expiry day: 18.6%, 99.4%). January to 4 December 2026: +1.7% (Bare Expiry day: +79.8%). Before, a copy of Bare Expiry day (#115) as it stood on 5 December 2026.' },
  250: { rules: 'Hold GLD for 10 sessions after TQQQ closes on a Wednesday over the day before\u2019s close. Between trades hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 21,242 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (BRKB), For 10 sessions (8 sessions), Signal fund TQQQ (SPY), Closes on a Wednesday (Tuesday), Over the day before\u2019s close (high). The map at 0.1%: 30.8% a year (28.8%), max drawdown 58.4% (97.1%); with one setting 10% off, at worst 30.8% and 58.4%. At 0.02%: 2006\u20132025 33.3%, 57.8%; Q1 2010 to Q4 2025 35.4% a year, max drawdown 57.8%, 192 trades (Bare Strong Friday, fitted on 2010\u20132025: 66.5%); 1990\u20132005, years the fit never saw, \u221210.5% a year, max drawdown 98.6% (Bare Strong Friday: \u221212.9%, 99.9%). January to 4 December 2026: \u221256.3% (Bare Strong Friday: +135.3%). Before, a copy of Bare Strong Friday (#116) as it stood on 5 December 2026.' },
  251: { rules: 'Hold SQQQ for 7 sessions after PSQ rose over 7 days by 3.5% to 10% with its RSI over 4 days from 46 to 62. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 196,320 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXS), For 7 sessions (8 sessions), Signal fund PSQ (SOXL), Rise over 7 (8), Rise from 3.5% (13.5%), Rise up to 10% (16%), RSI over 4 (5), RSI from 46 (55), RSI up to 62 (72), Held between trades TQQQ (SOXL). The map at 0.1%: 85.7% a year (61.8%), max drawdown 59.5% (99.3%); with one setting 10% off, at worst 30.8% and 86.8%. At 0.02%: 2006\u20132025 87.1%, 59.3%; Q1 2010 to Q4 2025 83.7% a year, max drawdown 58.8%, 72 trades (Bare Steady climb, fitted on 2010\u20132025: 134.5%); 1990\u20132005, years the fit never saw, \u221223.7% a year, max drawdown 99.8% (Bare Steady climb: 4.1%, 99.7%). January to 4 December 2026: \u221211.8% (Bare Steady climb: +456.6%). Before, a copy of Bare Steady climb (#117) as it stood on 5 December 2026.' },
  252: { rules: 'Hold TQQQ except on Wednesday to Friday when SPY closed under its 89-day median the close before. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 79,208 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Out on Wednesday to Friday (Thursday and Friday), Line over 89 (87), Held while out GLD (QID). The map at 0.1%: 44.7% a year (51.7%), max drawdown 51.4% (82.7%); with one setting 10% off, at worst 40.3% and 60.5%. At 0.02%: 2006\u20132025 51.5%, 50.7%; Q1 2010 to Q4 2025 46.6% a year, max drawdown 44.5%, 798 trades (Bare Down-trend late week, fitted on 2010\u20132025: 62.4%); 1990\u20132005, years the fit never saw, \u22121.4% a year, max drawdown 99.3% (Bare Down-trend late week: 4.8%, 99.1%). January to 4 December 2026: \u221223.3% (Bare Down-trend late week: +50.7%). Before, a copy of Bare Down-trend late week (#118) as it stood on 5 December 2026.' },
  253: { rules: 'Hold SOXL from a close of BRKB more than 1 deviations under its 2-day average until a close over the middle line. Between trades hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 109,066 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund BRKB (SOXX), Under the band by 1 (0.5), Band over 2 (3), Held between trades cash (TQQQ). The map at 0.1%: 54.4% a year (36.5%), max drawdown 52.9% (96.3%); with one setting 10% off, at worst 4.0% and 87.5%. At 0.02%: 2006\u20132025 64.5%, 49.2%; Q1 2010 to Q4 2025 73.5% a year, max drawdown 42.7%, 1,297 trades (Bare Bollinger dip-buy, fitted on 2010\u20132025: 80.2%); 1990\u20132005, years the fit never saw, 1.9% a year, max drawdown 98.9% (Bare Bollinger dip-buy: \u22122.6%, 99.2%). January to 4 December 2026: +74.6% (Bare Bollinger dip-buy: +1.2%). Before, a copy of Bare Bollinger dip-buy (#120) as it stood on 5 December 2026.' },
  254: { rules: 'Hold SQQQ for the next month after one where QQQ ended down by more than 11.5%. Between trades hold QLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 47,358 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXL), For the next month (week), Signal fund QQQ (TQQQ), By more than 11.5% (9.2%). The map at 0.1%: 32.6% a year (33.1%), max drawdown 60.9% (89.7%); with one setting 10% off, at worst 28.8% and 66.0%. At 0.02%: 2006\u20132025 32.6%, 60.8%; Q1 2010 to Q4 2025 31.9% a year, max drawdown 60.8%, 4 trades (Bare Weekly reversal, fitted on 2010\u20132025: 44.5%); 1990\u20132005, years the fit never saw, 7.1% a year, max drawdown 99.1% (Bare Weekly reversal: 23.0%, 98.9%). January to 4 December 2026: +3.0% (Bare Weekly reversal: \u221240.7%). Before, a copy of Bare Weekly reversal (#121) as it stood on 5 December 2026.' },
  255: { rules: 'Hold SOXL from a close of QQQ in the bottom 0.25 of its day\u2019s range with its RSI over 3 days under 32 until a close over the day before\u2019s high. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 156,174 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund QQQ (SPY), IBS under 0.25 (0.5), RSI over 3 (13), RSI under 32 (45), Held between trades GLD (QLD), One trade per day No (Yes). The map at 0.1%: 66.7% a year (43.3%), max drawdown 51.3% (87.5%); with one setting 10% off, at worst 47.1% and 72.3%. At 0.02%: 2006\u20132025 75.2%, 50.7%; Q1 2010 to Q4 2025 68.4% a year, max drawdown 49.3%, 475 trades (Bare IBS and RSI dip, fitted on 2010\u20132025: 67.1%); 1990\u20132005, years the fit never saw, 13.9% a year, max drawdown 86.1% (Bare IBS and RSI dip: 28.5%, 97.0%). January to 4 December 2026: +164.0% (Bare IBS and RSI dip: +7.1%). Before, a copy of Bare IBS and RSI dip (#122) as it stood on 5 December 2026.' },
  256: { rules: 'Hold SOXL from a close of SPY with its Williams %R over 2 days under -88 until a %R over -5 or a close over the day before\u2019s high: Yes. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 93,231 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SPY (QQQ), %R over 2 (15), Under -88 (-51), Until a %R over -5 (-75), Held between trades GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 74.7% a year (58.3%), max drawdown 52.7% (90.9%); with one setting 10% off, at worst 35.3% and 71.0%. At 0.02%: 2006\u20132025 85.8%, 52.0%; Q1 2010 to Q4 2025 79.8% a year, max drawdown 52.0%, 594 trades (Bare Williams %R dip, fitted on 2010\u20132025: 92.7%); 1990\u20132005, years the fit never saw, 26.8% a year, max drawdown 85.4% (Bare Williams %R dip: 5.6%, 99.5%). January to 4 December 2026: +75.7% (Bare Williams %R dip: +32.0%). Before, a copy of Bare Williams %R dip (#123) as it stood on 5 December 2026.' },
  257: { rules: 'Hold SOXL from a close of QQQ more than 2.25 average day ranges of the last 11 days under its 12-day high in the bottom 0.1 of its day\u2019s range until a close over the day before\u2019s high. Between trades hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 143,088 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund QQQ (SPY), Ranges under the high 2.25 (3.5), Range over 11 (6), Under the high of 12 (22), IBS under 0.1 (0.45), Held between trades GLD (TQQQ), One trade per day No (Yes). The map at 0.1%: 66.1% a year (55.7%), max drawdown 49.7% (92.2%); with one setting 10% off, at worst 55.2% and 57.6%. At 0.02%: 2006\u20132025 71.7%, 49.3%; Q1 2010 to Q4 2025 56.9% a year, max drawdown 49.3%, 320 trades (Bare Rubber band, fitted on 2010\u20132025: 81.7%); 1990\u20132005, years the fit never saw, 53.5% a year, max drawdown 76.0% (Bare Rubber band: 0.7%, 99.9%). January to 4 December 2026: +82.1% (Bare Rubber band: +16.4%). Before, a copy of Bare Rubber band (#124) as it stood on 5 December 2026.' },
  258: { rules: 'Hold SQQQ for 2 sessions after SQQQ closes under its lowest close of the 3 before it while over its 150-day average. Between trades hold TQQQ.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 161,579 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXL), For 2 sessions (5 sessions), Signal fund SQQQ (BRKB), Under its lowest close of 3 (5), While over its average of 150 (207), Held between trades TQQQ (BRKB). The map at 0.1%: 58.6% a year (48.6%), max drawdown 69.9% (62.9%); with one setting 10% off, at worst 44.5% and 72.1%. At 0.02%: 2006\u20132025 60.6%, 69.9%; Q1 2010 to Q4 2025 45.0% a year, max drawdown 69.9%, 88 trades (Bare Pullback in an up trend, fitted on 2010\u20132025: 70.2%); 1990\u20132005, years the fit never saw, 17.9% a year, max drawdown 96.5% (Bare Pullback in an up trend: 12.5%, 98.2%). January to 4 December 2026: \u221231.4% (Bare Pullback in an up trend: \u221217.7%). Before, a copy of Bare Pullback in an up trend (#125) as it stood on 5 December 2026.' },
  259: { rules: 'Hold TQQQ while SOXL\u2019s downside swing over the last 21 days is under 68% a year. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 136,892 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (GLD), Signal fund SOXL (GLD), Over 21 (280), Is under 68% (10.5%), Held while out GLD (TQQQ). The map at 0.1%: 40.3% a year (34.7%), max drawdown 43.0% (95.1%); with one setting 10% off, at worst 29.2% and 60.5%. At 0.02%: 2006\u20132025 41.7%, 42.7%; Q1 2010 to Q4 2025 42.5% a year, max drawdown 41.7%, 182 trades (Bare - Downside volatility, fitted on 2010\u20132025: 52.7%); 1990\u20132005, years the fit never saw, 20.5% a year, max drawdown 57.8% (Bare - Downside volatility: 12.6%, 46.0%). January to 4 December 2026: \u22120.2% (Bare - Downside volatility: \u22125.8%). Before, a copy of Bare - Downside volatility (#135) as it stood on 5 December 2026.' },
  260: { rules: 'Hold QLD in the even weeks of the Fed\u2019s meeting cycle. The weeks start -1 trading days from the paper\u2019s count. While out hold cash.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 2,453 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Week start -1 (0), Held while out cash (QLD). The map at 0.1%: 15.6% a year (23.0%), max drawdown 52.9% (83.1%); with one setting 10% off, at worst 9.4% and 55.8%. At 0.02%: 2006\u20132025 20.3%, 51.4%; Q1 2010 to Q4 2025 22.1% a year, max drawdown 38.5%, 791 trades (Bare - Fed-cycle weeks, fitted on 2010\u20132025: 31.2%); 1990\u20132005, years the fit never saw, 24.0% a year, max drawdown 79.4% (Bare - Fed-cycle weeks: 10.4%, 98.8%). January to 4 December 2026: +2.2% (Bare - Fed-cycle weeks: +3.0%). Before, a copy of Bare - Fed-cycle weeks (#136) as it stood on 5 December 2026.' },
  261: { rules: 'Hold GLD after a Fed rate cut of at least 0.15 percentage points over 34 trading days, until the next move the other way. While out hold QLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 45,399 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (TQQQ), A move is at least 0.15 (0.05), Over 34 (17), Held while out QLD (GLD). The map at 0.1%: 30.3% a year (30.7%), max drawdown 55.6% (91.2%); with one setting 10% off, at worst 13.8% and 59.0%. At 0.02%: 2006\u20132025 30.4%, 55.6%; Q1 2010 to Q4 2025 26.1% a year, max drawdown 55.6%, 6 trades (Bare - Fed direction, fitted on 2010\u20132025: 43.7%); 1990\u20132005, years the fit never saw, 9.3% a year, max drawdown 81.7% (Bare - Fed direction: \u22120.3%, 99.0%). January to 4 December 2026: \u221223.8% (Bare - Fed direction: +20.4%). Before, a copy of Bare - Fed direction (#137) as it stood on 5 December 2026.' },
  262: { rules: 'Hold SQQQ while the Fed\u2019s rate minus its average over the last 12 days is under -0.15 percentage points. While out hold QLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 58,091 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held SQQQ (SOXL), Average over 12 (504), Is under -0.15 (-1.05), Held while out QLD (QQQ). The map at 0.1%: 40.9% a year (18.5%), max drawdown 63.7% (95.5%); with one setting 10% off, at worst 36.2% and 63.7%. At 0.02%: 2006\u20132025 41.5%, 63.7%; Q1 2010 to Q4 2025 36.6% a year, max drawdown 63.7%, 40 trades (Bare - Fed rate against its average, fitted on 2010\u20132025: 32.8%); 1990\u20132005, years the fit never saw, \u221212.6% a year, max drawdown 99.3% (Bare - Fed rate against its average: \u22122.3%, 99.7%). January to 4 December 2026: +3.0% (Bare - Fed rate against its average: +6.9%). Before, a copy of Bare - Fed rate against its average (#138) as it stood on 5 December 2026.' },
  263: { rules: 'Read SOXX\u2019s returns over the last 70 days (slow) and 54 days (fast). Both up: hold TQQQ. Slow up, fast down: QLD. Slow down, fast up: SOXS. Both down: GLD. Checked at each month\u2019s last close. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 5 December 2026 the defaults are the best on its map, taken by the scheduled run after 193,976 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SOXX (QQQ), Slow return over 70 (252), Fast return over 54 (42), Slow down, fast up SOXS (QLD), Both down GLD (cash), One trade per day No (Yes). The map at 0.1%: 52.4% a year (26.4%), max drawdown 46.2% (72.5%); with one setting 10% off, at worst 31.2% and 68.3%. At 0.02%: 2006\u20132025 53.4%, 46.0%; Q1 2010 to Q4 2025 53.5% a year, max drawdown 46.0%, 64 trades (Bare test - Momentum turning points, fitted on 2010\u20132025: 32.0%); 1990\u20132005, years the fit never saw, 17.1% a year, max drawdown 93.8% (Bare test - Momentum turning points: 17.4%, 95.1%). January to 4 December 2026: +65.2% (Bare test - Momentum turning points: \u221215.4%). Before, a copy of Bare test - Momentum turning points (#139) as it stood on 5 December 2026.' },
  241: { rules: 'In BRKB: 6.75 \u00d7 (account \u2212 floor). Floor: 84% of the account\u2019s highest value so far. Reset the split at every close. The rest in TQQQ. Spread each switch over two days, selling at one close and buying at the next: No. Cash earns 2% a year. Each buy and sell costs 0.1% of the amount traded.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 20,713 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held BRKB (QQQ), Multiplier 6.75 (8), Floor 84% (86%), The rest in TQQQ (SOXL), One trade per day No (Yes). The map at 0.1%: 29.6% a year (21.4%), max drawdown 42.5% (96.1%); with one setting 10% off, at worst 17.7% and 94.6%. At 0.02%: 2006\u20132025 31.4%, 42.0%; Q1 2010 to Q4 2025 28.5% a year, max drawdown 41.5%, 547 trades (Bare CPPI, fitted on 2010\u20132025: 40.4%); 1990\u20132005, years the fit never saw, \u221212.3% a year, max drawdown 99.9% (Bare CPPI: \u22129.9%, 99.9%). January to 4 December 2026: +25.5% (Bare CPPI: +33.0%). Before, a copy of Bare CPPI (#100) as it stood on 5 December 2026.' },
  242: { rules: 'Hold GLD while SPY\u2019s ADX over 69 days is above 8 and the trend points up (+DI over \u2212DI): No. While out hold TQQQ.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 119,414 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held GLD (QLD), Signal fund SPY (TQQQ), Over 69 (5), Is above 8 (37), Held while out TQQQ (SOXL). The map at 0.1%: 29.9% a year (37.8%), max drawdown 48.3% (91.5%); with one setting 10% off, at worst 13.2% and 64.2%. At 0.02%: 2006\u20132025 30.5%, 48.2%; Q1 2010 to Q4 2025 32.9% a year, max drawdown 48.2%, 96 trades (Bare ADX, fitted on 2010\u20132025: 59.9%); 1990\u20132005, years the fit never saw, 24.4% a year, max drawdown 73.2% (Bare ADX: 4.0%, 99.7%). January to 4 December 2026: \u221247.2% (Bare ADX: \u221257.2%). Before, a copy of Bare ADX (#101) as it stood on 5 December 2026.' },
  264: { rules: 'Hold TQQQ while the day\u2019s unusualness across QQQ, SPY, SOXX, GLD and BRKB is under 1.1. With the credit spread too: No. Normal is set by the last 168 days, and the reading averaged over 4 days. While out hold cash.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 152,468 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is under 1.1 (1.4), With credit No (Yes), Normal from 168 (110), Held while out cash (QLD). The map at 0.1%: 47.9% a year (39.2%), max drawdown 48.1% (87.7%); with one setting 10% off, at worst 30.4% and 65.7%. At 0.02%: 2006\u20132025 51.9%, 46.7%; Q1 2010 to Q4 2025 42.9% a year, max drawdown 46.7%, 528 trades (Bare - Market turbulence, fitted on 2010\u20132025: 59.0%); 1990\u20132005, years the fit never saw, 5.3% a year, max drawdown 99.0% (Bare - Market turbulence: 1.5%, 99.9%). January to 4 December 2026: \u221214.3% (Bare - Market turbulence: \u22127.8%). Before, a copy of Bare - Market turbulence (#140) as it stood on 5 December 2026.' },
  265: { rules: 'Hold TQQQ while TQQQ is likely in its calm state (two states fitted on its last 29 years of daily returns, refitted every 750 trading days), with a calm chance above 0.9 averaged over 11 days. While out hold GLD.\nSpread a switch between two funds over two days, selling at one close and buying at the next: Yes.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 30,139 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund TQQQ (QLD), Fitted on 29 (15), Refitted every 750 (360), Calm chance above 0.9 (0.4), Averaged over 11 (12). The map at 0.1%: 44.9% a year (44.3%), max drawdown 36.8% (74.9%); with one setting 10% off, at worst 29.0% and 45.2%. At 0.02%: 2006\u20132025 45.7%, 36.5%; Q1 2010 to Q4 2025 50.4% a year, max drawdown 33.2%, 112 trades (Bare - Two-state regime, fitted on 2010\u20132025: 57.8%); 1990\u20132005, years the fit never saw, \u22124.4% a year, max drawdown 63.7% (Bare - Two-state regime: 15.5%, 62.9%). January to 4 December 2026: \u22127.1% (Bare - Two-state regime: +24.7%). Before, a copy of Bare - Two-state regime (#141) as it stood on 5 December 2026.' },
  266: { rules: 'Hold GLD while the funds\u2019 correlation surprise is under 1.25. With the credit spread too: No. Normal is set by the last 34 days, and the reading averaged over 25 days. While out hold SOXL.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 84,992 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Is under 1.25 (1.2), With credit No (Yes), Normal from 34 (46), Averaged over 25 (20). The map at 0.1%: 53.3% a year (35.9%), max drawdown 44.5% (77.7%); with one setting 10% off, at worst 17.7% and 88.7%. At 0.02%: 2006\u20132025 57.4%, 44.1%; Q1 2010 to Q4 2025 65.6% a year, max drawdown 44.1%, 250 trades (Bare - Correlation surprise, fitted on 2010\u20132025: 54.9%); 1990\u20132005, years the fit never saw, 2.5% a year, max drawdown 98.7% (Bare - Correlation surprise: \u221211.2%, 99.8%). January to 4 December 2026: +39.6% (Bare - Correlation surprise: \u221222.9%). Before, a copy of Bare - Correlation surprise (#142) as it stood on 5 December 2026.' },
  267: { rules: 'Hold TQQQ until BRKB has beaten SPY over the last 300 days by more than 15% and has risen over the last 21 days by more than -15% with its swings rising: Yes. Back in after a fall of 20% from its high since it went out. While out hold SOXS.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 197,736 tried (stopped at its 30-minute budget) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held TQQQ (SOXL), Signal fund BRKB (TQQQ), Against SPY (QQQ), Over 300 (600), By more than 15% (145%), Rising over 21 (15), By more than -15% (-5%), Swings rising Yes (No), Back after a fall of 20% (30%), Or after 6 days (18 days). The map at 0.1%: 88.7% a year (82.6%), max drawdown 69.9% (98.9%); with one setting 10% off, at worst 37.6% and 97.4%. At 0.02%: 2006\u20132025 91.2%, 69.9%; Q1 2010 to Q4 2025 61.4% a year, max drawdown 69.9%, 82 trades (Bare - Bubble run-up, fitted on 2010\u20132025: 150.8%); 1990\u20132005, years the fit never saw, \u221237.8% a year, max drawdown 100.0% (Bare - Bubble run-up: \u221225.7%, 100.0%). January to 4 December 2026: \u22125.8% (Bare - Bubble run-up: \u221225.6%). Before, a copy of Bare - Bubble run-up (#143) as it stood on 5 December 2026.' },
  268: { rules: 'Hold TQQQ as SSO\u2019s day says, its swing over the last 480 days against its average over 2 days. When the swing is high, fade the day, when it is low, follow it. While out hold cash.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 38,429 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Signal fund SSO (SPY), Swing over 480 (7), Against its average over 2 (90), Held while out cash (SOXL). The map at 0.1%: 36.1% a year (36.6%), max drawdown 47.0% (92.6%); with one setting 10% off, at worst 9.8% and 75.8%. At 0.02%: 2006\u20132025 50.9%, 46.7%; Q1 2010 to Q4 2025 47.9% a year, max drawdown 45.3%, 2,079 trades (Bare - Volatility follow or fade, fitted on 2010\u20132025: 72.4%); 1990\u20132005, years the fit never saw, \u221218.7% a year, max drawdown 98.3% (Bare - Volatility follow or fade: \u22127.4%, 99.6%). January to 4 December 2026: +54.8% (Bare - Volatility follow or fade: +124.6%). Before, a copy of Bare - Volatility follow or fade (#144) as it stood on 5 December 2026.' },
  269: { rules: 'Market states Fund Hold QQQ.\nSpread a switch between two funds over two days, selling at one close and buying at the next: No.',
    reported: 'Since 6 December 2026 the defaults are the best on its map, taken by the scheduled run after 15 tried (the map done) of Q1 2006 to Q4 2025 ($100K once), fitted at a 0.1% trading cost and kept at 0.02% here: Fund held QQQ (TQQQ). The map at 0.1%: 15.5% a year (25.4%), max drawdown 53.4% (95.1%); with one setting 10% off, at worst 15.5% and 53.4%. At 0.02%: 2006\u20132025 15.5%, 53.4%; Q1 2010 to Q4 2025 18.7% a year, max drawdown 35.1%, 0 trades (Bare test - Day pattern, fitted on 2010\u20132025: 40.0%); 1990\u20132005, years the fit never saw, 13.1% a year, max drawdown 83.0% (Bare test - Day pattern: \u22121.6%, 100.0%). January to 4 December 2026: +6.9% (Bare test - Day pattern: \u22125.8%). Before, a copy of Bare test - Day pattern (#145) as it stood on 5 December 2026.' },
};
const BARE_COPY_CARDS = { '7-21': TEST_721_CARDS, '6-25': TEST_625_CARDS };
if (typeof window !== 'undefined' && window.STRATEGY_CODE_COPIES) {
  for (const { name, first, prefix, fittedPrefix, copies, fitted, named, cost, years, copiedOn } of window.STRATEGY_CODE_COPIES) {
    const cards = BARE_COPY_CARDS[name];
    if (fitted.some(n => !cards[n]) || Object.keys(cards).some(n => !fitted.includes(+n))) throw new Error(`${name} copies: the fitted ones and their cards differ`);
    STRATEGY_LIBRARY.push(...copies.map(([n, rest], k) => {
      const original = STRATEGY_LIBRARY.find(s => s.n === n), card = cards[first + k];
      if (!original) throw new Error(`${name} test copies: no card #${n}`);
      return card
        ? { n: first + k, name: fittedPrefix + rest, formerNames: [prefix + rest], tag: original.tag, runnable: true, blendOut: true, rules: card.rules, here: '\u2014', reported: card.reported }
        : { n: first + k, ...(named.includes(first + k) ? { name: fittedPrefix + rest, formerNames: [prefix + rest] } : { name: prefix + rest }), tag: original.tag, runnable: true, blendOut: true, rules: original.rules, here: '\u2014',
          reported: `A copy of ${original.name} (#${n}) with its settings of ${copiedOn}, for a fit on ${years} to set against the 10-25 fits, at ${cost}% a trade until then. It holds what ${original.name} holds, and it stays out of the Strategy blend.` };
    }));
  }
}

// Library order keeps each family of names together (the user, 2026-11-27: "in library order make sure that all
// 10-25 84-25 min and bare strategies are together"). Each run of prefixes is one block, standing where the first
// of its members stood, its members in that order of prefixes and otherwise as they were: the Bare entries; then
// the Min entries, the 10-25 ones (its Min entries first, next to them) and the 84-25 ones. Every other entry keeps
// its place. An entry named later with one of these prefixes joins its block by itself.
const LIBRARY_NAME_RUNS = [['Bare '], ['Min - ', '10-25 - Min - ', '10-25 - ', '84-25 - ', '68-25 - ']];
function keepNameRunsTogether(list, runs) {
  return runs.reduce((order, prefixes) => {
    const rank = e => prefixes.findIndex(p => e.name.startsWith(p));
    const at = order.findIndex(e => rank(e) >= 0);
    if (at < 0) return order;
    const members = order.filter(e => rank(e) >= 0).sort((a, b) => rank(a) - rank(b));   // a stable sort
    const others = order.filter(e => rank(e) < 0);
    return others.slice(0, at).concat(members, others.slice(at));   // nothing before `at` is a member
  }, list);
}
STRATEGY_LIBRARY.splice(0, STRATEGY_LIBRARY.length, ...keepNameRunsTogether(STRATEGY_LIBRARY.slice(), LIBRARY_NAME_RUNS));

// The kinds of strategy, for the builder that combines them (js/strategy-stitcher.js): what a strategy acts on. The
// user, 21 December 2026: "we might wanna to attach strategy that controls ceiling, or floors, or we might want to add
// calendar based strategy, or event based strategy". `cards`: the library numbers of the kind. A card carries its
// kind as `kind`; every card the catalog shows that has code has one (tests/strategy-stitch.cjs).
const STRATEGY_KINDS = [
  { value: 'trend', label: 'Trend', does: 'Follows the direction of the price', cards: [43, 56, 7, 10, 17, 19, 70, 85, 95, 101, 102, 103, 139, 270, 271, 272] },
  { value: 'ceiling', label: 'Ceiling', does: 'Sells when the price has run too high', cards: [26, 64, 68, 143, 106, 84, 87] },
  { value: 'floor', label: 'Floor and dip', does: 'Acts when the price is low', cards: [65, 66, 61, 88, 89, 99, 104, 107, 120, 121, 122, 123, 124, 125, 117] },
  { value: 'calendar', label: 'Calendar', does: 'Acts on set days of the week, the month or the year', cards: [55, 57, 59, 115, 116, 118, 136, 145] },
  { value: 'event', label: 'Event', does: 'Acts on news of the market: a big day, credit, interest rates', cards: [58, 60, 96, 97, 98, 105, 137, 138, 140, 142, 273] },
  { value: 'swings', label: 'Swings', does: 'Acts on how much the price swings', cards: [20, 91, 92, 94, 135, 141, 144, 93, 86] },
  { value: 'mix', label: 'Mix', does: 'Keeps a share of the money in each fund', cards: [42, 27, 100, 274, 275] },
  { value: 'complete', label: 'Complete', does: 'A full strategy of several rules', cards: [41, 44, 48, 49, 50, 276, 73] },
];
for (const kind of STRATEGY_KINDS) for (const card of STRATEGY_LIBRARY) if (kind.cards.includes(card.n)) card.kind = kind.value;
// Families taken off the catalog by name (the user, 18 December 2026: "lets remove all 84-25 strategies", then "let's
// remvoe all 6-25 strategies and 7-21 ones too": the copies fitted and not yet fitted). Their code stays: other entries
// are built on some of it, and saved copies and share links still resolve.
const HIDDEN_NAME_PREFIXES = ['84-25 - ', '7-21 ', '6-25 '];
STRATEGY_LIBRARY.forEach(e => { if (HIDDEN_NAME_PREFIXES.some(prefix => e.name.startsWith(prefix))) e.hidden = true; });

// The entries given a trading cost and cash interest on 26 November 2026 (withCostAndCash in
// js/strategy-library-code.js; the user: "make sure all strategies have switching cost and cash percentage"). Their
// notes were measured without them; each says what its defaults make with them, Q1 2010 to Q4 2025, $100K lump sum:
// [CAGR %, max drawdown %] (tests/library-cost-cash.cjs's run).
const COST_CASH_RESULTS = { 1: [42.5, 70], 2: [20.1, 44], 3: [16.6, 37], 8: [39.0, 44], 10: [44.0, 57], 12: [14.3, 25], 13: [42.4, 54], 15: [42.6, 54],
  17: [21.0, 38], 18: [36.7, 62], 19: [44.8, 70], 20: [40.0, 58], 22: [35.5, 56], 23: [37.8, 55], 24: [45.1, 44], 25: [50.7, 61], 55: [27.1, 33], 56: [34.6, 34] };
for (const [n, [cagr, dd]] of Object.entries(COST_CASH_RESULTS)) {
  const entry = STRATEGY_LIBRARY.find(e => e.n === +n), said = `Now with 4% a year on cash and 0.02% per trade: ${cagr.toFixed(1)}% a year, max drawdown ${dd}% (2010–2025).`;
  entry.reported = /[.!?]$/.test(entry.reported) ? entry.reported + ' ' + said : entry.reported + ' · ' + said;
}

const STRATEGY_SRC_LINKS = {
  HAL: 'https://papers.ssrn.com/sol3/papers.cfm?abstract_id=76248',
  TRT: 'https://bigpicture.typepad.com/comments/files/turtlerules.pdf',
  F:   'https://mebfaber.com/wp-content/uploads/2016/05/SSRN-id962461.pdf',
  GB:  'https://cmtassociation.org/wp-content/uploads/2025/08/2016-gayed-bilello.pdf',
  ALV: 'https://alvarezquanttrading.com/blog/upro-tqqq-leveraged-etf-strategy/',
  MACD:'https://www.lambrospetrou.com/articles/investing-leveraged-qqq-macd/',
  SSO: 'https://www.brightworkresearch.com/using-letfs-combined-with-the-200-day-moving-average-trading-approach/',
  HW:  'https://bestfolio.app/strategies/tqqq-qqq-band',
  '3PH':'https://www.tradingview.com/script/cbUgg7hl-SPY-200SMA-4-Entry-3-Exit-TQQQ-QLD-GLDM-THREE-PHASE-STRATEGY/',
  CMP: 'https://www.composer.trade/trading-strategies/tqqq-rsi-strategy-Lh0fYfA5RJQmpyfGEORb',
  BH:  'https://www.bogleheads.org/forum/viewtopic.php?t=297591',
  GS:  'https://graniteshares.com/research/the-200-moving-average-strategy-explained/',
  QS:  'https://www.quantifiedstrategies.com/200-day-moving-average-trading-strategy/',
  QC:  'https://www.quantconnect.com/research/15351/leveraged-etfs-with-systematic-risk-management/',
  QP:  'https://quantpedia.com/leveraged-etfs-in-asset-allocation-opportunity-or-trap/',
  'BH·GS': 'https://www.bogleheads.org/forum/viewtopic.php?t=297591',
  'F·BH':  'https://mebfaber.com/wp-content/uploads/2016/05/SSRN-id962461.pdf',
  'ALV·QC':'https://alvarezquanttrading.com/blog/upro-tqqq-leveraged-etf-strategy/',
};

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// === Card stats: computed at runtime, nothing precomputed ================
// Era metrics AND sparklines are derived from the app's own daily series the
// first time the library opens, so editing a strategy's code — or a data
// refresh — changes its card with no rebuild step. (This replaced hard-coded
// SL_METRICS / SL_CURVES blobs that silently went stale whenever either moved.)
//
// Strategy code here is FIRST-PARTY: it ships in this repo, same trust level as
// the rest of the app's JS, so it runs on the main thread rather than through
// the custom-strategy worker. That sandbox exists to contain code a *user*
// pastes in; pushing ~80 sims through it one postMessage at a time would be
// slower and buy nothing.

const SL_SPARK_START = '1995-01-01';  // left edge of every sparkline
const SL_START_CAPITAL = 10000;       // opening lump sum
const SL_MONTHLY = 1000;              // added at the start of each new month

// The Nasdaq-100's closing high of the dot-com bubble, 27 March 2000: QQQ's highest close in data/synthetic-qqq.tsv.
// The first two eras meet at that close (the user, 2026-12-02: "1980-2000 peak 2000 peak - 2009 q1 ... So nasdaq peak
// is used as a starting point in both places"); they met at the quarter's end, four closes later.
const SL_NASDAQ_PEAK = '2000-03-27';
// Bounds for the card's era windows and the catalog's "2010–today": [from, to, exactFrom, exactTo]. `null` end → last
// available bar. A bound marked exact is that close itself; the others snap to the quarter grid as the app's Entry and
// Exit do (slWindowBounds).
const SL_ERA_BOUNDS = {
  '1953': ['1953-01-01', null],   // whole span — overlaps the four below by design
  '1980': ['1980-01-01', SL_NASDAQ_PEAK, false, true],
  '2000': [SL_NASDAQ_PEAK, '2009-03-31', true, false],
  '2009': ['2009-03-31', '2025-12-31'],
  // Its first date is in 2026, as '1980' and '2010' start on the first day of their year: an era's first date names
  // the quarter it enters at (Entry Q1 2026, bought at the last close of 2025). It was '2025-12-31', which named
  // Q4 2025 and ran the "2026–today" column from the 30 Sep 2025 close (found 2026-11-29, with the year-to-date sort).
  '2026': ['2026-01-01', null],
  '2010': ['2010-01-01', null],
};
// The last twelve months: a window that ends at the last bar and starts at the close a year before it.
const SL_LAST_YEAR = 'year';
// Year to date: a window that ends at the last bar and starts at the last close of the year before it (the user,
// 2026-11-29: "add return ytd to the sort dropdown"). In 2026 it is the "2026–today" column's window.
const SL_YEAR_TO_DATE = 'ytd';
// The windows a card's ⓘ gives, with no column in its era table: the two the catalog sorts by besides
// the whole span (the user, 2026-11-24: "sort based on name, difficulty 2010-today return, last year
// return, all time return"). `unit` follows the return; `trades`: with the count of trades the catalog sorts by.
const SL_FACT_WINDOWS = [
  { key: '2010', label: '2010–today', unit: ' a year', trades: true },
  { key: SL_LAST_YEAR, label: 'Last 12 months', unit: '' },
];
// A window's bounds: [from, to, exactFrom, exactTo]. The eras and 2010–today enter a quarter early and end at a
// quarter's close, as the app's Entry and Exit do (slRunner), but for the Nasdaq peak between the first two eras; the
// last twelve months and the year to date start at their exact close.
function slWindowBounds(key, dates) {
  const last = dates[dates.length - 1], lastYear = +last.slice(0, 4) - 1;
  if (key === SL_LAST_YEAR) return [lastYear + last.slice(4), null, true, false];
  if (key === SL_YEAR_TO_DATE) return [lastYear + '-12-31', null, true, false];
  const [from, to, exactFrom = false, exactTo = false] = SL_ERA_BOUNDS[key];
  return [from, to, exactFrom, exactTo];
}

let SL_STATS = null;  // { quarters, spy, byN } — built by computeLibraryStats()

function slIdxOnOrAfter(dates, s) {
  for (let i = 0; i < dates.length; i++) if (dates[i] >= s) return i;
  return -1;
}
function slIdxOnOrBefore(dates, s) {
  if (!s) return dates.length - 1;
  for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= s) return i;
  return -1;
}

// Money-weighted CAGR (IRR) + deepest peak-to-trough dip over a log. Because
// every run takes SL_MONTHLY of new cash each month, a plain end/start rate
// would credit the deposits as growth — so this uses the same IRR the app's
// pills and the overfit explorers report. `total` is profit over everything
// paid in, which is the honest "total return" once contributions exist.
function slCagrDD(res) {
  const log = Array.isArray(res) ? res : (res && res.points);
  if (!log || log.length < 2) return null;
  const v0 = log[0].value, v1 = log[log.length - 1].value;
  if (!(v0 > 0)) return null;
  // A preset's sample points can stop short of the window edge (9sig emits at
  // rebalance dates), so annualise over the WINDOW the app uses, not the log's
  // own span — otherwise `years` and the contribution schedule both drift.
  const startDate = (!Array.isArray(res) && res.startDate) || log[0].date;
  const endDate = (!Array.isArray(res) && res.endDate) || log[log.length - 1].date;
  const yrs = (new Date(endDate) - new Date(startDate)) / (365.25 * 864e5);
  // Match the app: revalue holdings at every daily close when the engine gave
  // us control points; only custom strategies (no control points) fall back to
  // scanning the rebalance-grain series.
  const rows = (typeof daily !== 'undefined' && daily) ? daily : null;
  // A code entry holding several funds at once returns its daily holdings (the SMA strategy).
  const mult = !Array.isArray(res) && (res.ddMulti || res.holdings);
  const ctrl = !Array.isArray(res) && res.ddControls;
  let dd = null;
  if (mult && mult.length && rows && typeof computeDailyMaxDrawdownMulti === 'function') {
    dd = computeDailyMaxDrawdownMulti(mult, rows).pct;
  } else if (ctrl && ctrl.length && rows && typeof computeDailyMaxDrawdown === 'function') {
    dd = computeDailyMaxDrawdown(ctrl, rows, res.ddKey || 'tqqq').pct;
  } else if (rows && typeof buildCustomDDControls === 'function' && typeof computeDailyMaxDrawdownMulti === 'function') {
    // Code entries: rebuild daily control points from the log so the card is
    // measured exactly like the app's — see customSeriesResult().
    const cc = buildCustomDDControls(log);
    if (cc) dd = computeDailyMaxDrawdownMulti(cc, rows).pct;
  }
  if (dd == null) {
    let peak = -Infinity; dd = 0;
    for (const r of log) {
      if (r.value > peak) peak = r.value;
      if (peak > 0) dd = Math.max(dd, 1 - r.value / peak);
    }
  }
  const months = Math.max(0, Math.round(yrs * 12));
  const paidIn = SL_START_CAPITAL + SL_MONTHLY * months;
  let cagr = 0;
  if (yrs > 0 && typeof moneyWeightedCAGR === 'function') {
    cagr = moneyWeightedCAGR(SL_START_CAPITAL, SL_MONTHLY, 0, startDate, endDate, yrs, v1,
      (typeof monthlyData !== 'undefined' ? monthlyData : null), paidIn);
  } else if (yrs > 0) {
    cagr = (Math.pow(v1 / paidIn, 1 / yrs) - 1) * 100;
  }
  return { total: (v1 / paidIn - 1) * 100, cagr, dd: dd * 100, paidIn };
}

// Quarter-end sampling points from SL_SPARK_START to the last bar:
// [{ key: '1995-03', date: <last trading day in that quarter> }]
function slQuarterEnds(dates) {
  const out = [], seen = {};
  const from = slIdxOnOrAfter(dates, SL_SPARK_START);
  if (from < 0) return out;
  for (let i = from; i < dates.length; i++) {
    const d = dates[i];
    // Bucket by quarter, but LABEL with the bucket's actual last trading month.
    // Naming the quarter-end month made the current, incomplete quarter read as
    // a future date (July data showing as 2026-09).
    const q = d.slice(0, 4) + 'Q' + Math.ceil(+d.slice(5, 7) / 3);
    if (!(q in seen)) { seen[q] = out.length; out.push({ key: d.slice(0, 7), date: d }); }
    else { const o = out[seen[q]]; o.date = d; o.key = d.slice(0, 7); }
  }
  return out;
}

// Forward-fill a strategy log onto the quarter grid.
function slCurveFromLog(log, quarters) {
  const out = new Array(quarters.length);
  let li = 0, last = SL_START_CAPITAL;
  for (let q = 0; q < quarters.length; q++) {
    while (li < log.length && log[li].date <= quarters[q].date) { last = log[li].value; li++; }
    out[q] = last;
  }
  return out;
}

// A library entry's code as its strategy object (first-party code, evaluated here: see above).
const slModule = (code) => new Function('"use strict"; return (' + code + '\n);')();

// An entry's complexity at its defaults: { settings, points } (customComplexity in
// js/saved-configs.js, the count Fit's "fewest settings" goes by), null for an entry with no code.
let _slComplexity = {};
function slComplexity(s) {
  if (!(s.n in _slComplexity)) {
    const code = strategyHasCode(s.n);
    _slComplexity[s.n] = code ? customComplexity(slModule(code).params || [], libraryEntryConfig(s)) : null;
  }
  return _slComplexity[s.n];
}
// The scale the catalog shows complexity on (the user, 2026-11-30: "normalize complexity under 100% so it is
// consistent"): the most complex strategy the catalog shows is 100%, every other one its share of that one's points.
// `top`: that strategy. Made once per build of the catalog, as the complexities are.
let _slComplexityTop = null;
function slComplexityScale() {
  if (!_slComplexityTop) {
    const scored = STRATEGY_LIBRARY.filter(s => !s.hidden && slComplexity(s));
    _slComplexityTop = d3.greatest(scored, s => slComplexity(s).points);
  }
  return { top: _slComplexityTop, points: slComplexity(_slComplexityTop).points };
}
// An entry's complexity on that scale, a whole percent ("12%"); "—" for an entry with no code.
function slComplexityPct(s) {
  const c = slComplexity(s);
  return c ? `${Math.round(c.points / slComplexityScale().points * 100)}%` : '—';
}
// A window's CAGR or max drawdown per complexity (the user, 2026-12-03: "I want to add a new metric - cagr/drawdown per
// complexity", "so we can sort based on it", then of one sort for both: "should be two option, no?"): the figure
// divided by the entry's Complexity %: the figure for each 1% of complexity (the user, 2026-12-10, of the figure over
// the share, 100 times this: "If cagr is 52, and complexity is 12%, should not cagr be 5? so per percent", "roughly,
// same with drawdown"). Example: 150% a year at a complexity of 25% makes 6; a 40% drawdown there makes 1.6. The
// percent is exact, not the whole one shown. null with no complexity. perComplexity is the division alone, at a
// complexity's points.
const complexityPctOf = (points) => points / slComplexityScale().points * 100;
const perComplexity = (figure, points) => figure / complexityPctOf(points);
const fmtPerComplexity = (v) => v.toFixed(1);   // "4.3": a few units for most strategies, so one decimal
function slPerComplexity(s, figure) {
  const c = slComplexity(s);
  return c && c.points > 0 && Number.isFinite(figure) ? perComplexity(figure, c.points) : null;
}
const SL_PER_COMPLEXITY = [
  { field: 'cagr', label: 'CAGR per complexity, 2010–today' },
  { field: 'dd', label: 'Drawdown per complexity, 2010–today' },
];

// Evaluate a library strategy's code and run it over [si, ei] at its defaults: its log.
const slRunCode = (code, data, si, ei) => slRunCodeFull(code, data, si, ei).log;
// The same run in full: { result, log, contributions, params } — what the strategy's run returned, its log, the
// deposits it was given by date, and the settings it ran with (a card's line of what it holds and the header's mix
// read them, slNowFor).
function slRunCodeFull(code, data, si, ei) {
  const mod = slModule(code);
  const entryDate = data.dates[si], exitDate = data.dates[ei];
  // p.contributions is what every CODE[n] entry actually reads for its
  // monthly cash (js/strategy-library-code.js, rewritten this session to
  // `p.contributions[data.dates[i]]` instead of recomputing the formula
  // inline) — without it every lookup silently resolves to 0, so these
  // preview cards ran on the initial lump sum alone with no monthly DCA at
  // all. buildCustomContributions (js/simulate.js) is the shared builder —
  // also used by computeCustomGlobals (saved-configs.js) for the real
  // sandboxed run — so this path (a plain `new Function`, not the Worker
  // sandbox) can't quietly fall out of sync with it again.
  const contributions = buildCustomContributions(SL_MONTHLY, 0, entryDate, exitDate, null);
  const p = {
    initial: SL_START_CAPITAL, monthly: SL_MONTHLY, annualRaise: 0,
    startIdx: si, endIdx: ei, entryDate, exitDate, contributions,
  };
  for (const sp of (mod.params || [])) {
    let v = sp.default;
    if (v && typeof v === 'object' && 'value' in v) v = v.value;
    p[sp.id] = v;
  }
  const res = mod.run(data, p);
  return { result: res, log: Array.isArray(res) ? res : (res && res.log), contributions, params: p };
}

// --- preset entries (native 9sig / SMA configs) -------------------------
// These carry sidebar control values rather than code, so they run through the
// app's real engines. The opts mapping below mirrors computeConfigSeries() in
// saved-configs.js — keep the two in step when a knob is added.
function slQIdx(dateStr, before) {
  if (typeof quarterlyData === 'undefined' || !quarterlyData) return -1;
  if (before) {
    if (!dateStr) return quarterlyData.length - 1;
    for (let i = quarterlyData.length - 1; i >= 0; i--) if (quarterlyData[i][0] <= dateStr) return i;
    return -1;
  }
  for (let i = 0; i < quarterlyData.length; i++) if (quarterlyData[i][0] >= dateStr) return i;
  return -1;
}

function slRunPreset(preset, si, ei) {
  const p = preset.params || {};
  const g = (id, d) => (id in p ? p[id] : d);
  if (preset.type === '9sig') {
    const cd = +g('select-9sig-crashdrop', 30), sp = +g('select-9sig-spike', 100);
    const dep = g('select-9sig-deploy', '0');
    const opts = {
      qGrowth: (+g('select-9sig-growth', 9)) / 100 || 0.09,
      underlyingCol: ulColFromVal(g('select-9sig-underlying', 'tqqq')),
      crashDropPct: Number.isFinite(cd) ? cd : 30,
      crashLookbackMonths: +g('select-9sig-crashwin', 24) || 24,
      spikeTriggerPct: Number.isFinite(sp) ? sp : 100,
      rebalancePeriod: g('select-9sig-period', 'quarterly') || 'quarterly',
      cashPct: (+g('select-9sig-cash', 40) || 0) / 100,
      contribDeployPct: dep === '1' ? 0.5 : (+dep || 0) / 100,
      targetFromPrevTarget: ['target', '1'].includes(g('select-9sig-target-compound', 'holding')),
      parkAsset: g('select-9sig-park-asset', 'cash') || 'cash',
      buyThrottlePct: +g('select-9sig-buypower', 90) || 90,
      spikeResetPct: g('select-9sig-spike-target', 'auto') || 'auto',
      tradeCostPct: +g('select-9sig-cost', 0) || 0,
    };
    const rp = +g('select-9sig-rebalance-point', 0) || 0;
    if (rp > 0 && typeof buildEnvelopeQData === 'function' && typeof PERIOD_DAYS !== 'undefined') {
      const off = Math.round(rp / 100 * ((PERIOD_DAYS[opts.rebalancePeriod] || 63) - 1));
      const q = buildEnvelopeQData(opts.rebalancePeriod, off, quarterlyData[si] && quarterlyData[si][0], quarterlyData[ei] && quarterlyData[ei][0]);
      if (q && q.length >= 2) opts.qData = q;
    }
    opts.sampleQuarterly = (opts.rebalancePeriod === 'yearly');
    const r = simulate(SL_START_CAPITAL, SL_MONTHLY, (+g('select-9sig-cashrate', 2) || 0) / 100, si, ei, 0, opts);
    // Driven by the same sampleQuarterly flag set above, not by whether
    // samplePoints happens to be non-empty (see js/chart.js's pick()).
    const rows = opts.sampleQuarterly ? r.samplePoints : (r.log || []);
    const UL_KEY = { 1: 'tqqq', 2: 'qqq', 3: 'spy', 4: 'qld', 5: 'sso', 6: 'spxl', 7: 'sqqq', 8: 'gld', 9: 'soxl', 10: 'soxx', 11: 'soxs', 12: 'psq', 13: 'qid', 14: 'brkb' };
    return {
      points: rows.map(l => ({ date: l.date, value: l.total != null ? l.total : l.value })),
      ddControls: (r.log || []).map(l => ({ date: l.date, shares: l.price > 0 ? l.tqqqVal / l.price : 0, cash: l.cash })),
      ddKey: UL_KEY[opts.underlyingCol] || 'tqqq',
      startDate: quarterlyData[si] && quarterlyData[si][0],
      endDate: quarterlyData[ei] && quarterlyData[ei][0],
    };
  }
  if (preset.type === 'sma') {
    const opts = {
      smaAsset: g('select-sma-asset', 'qqq') || 'qqq',
      smaWindow: +g('select-sma-window', 200) || 200,
      underlyingCol: ulColFromVal(g('select-sma-underlying', 'tqqq')),
      entryBufferPct: +g('select-sma-entry-buf', 0) || 0,
      exitBufferPct: +g('select-sma-exit-buf', 0) || 0,
      outAsset: g('select-sma-out-asset', 'cash') || 'cash',
      bgGtfoPct: +g('select-sma-bg-gtfo', 0) || 0,
      bgAsset: g('select-sma-bg-asset', 'qqq') || 'qqq',
      bgWindow: +g('select-sma-bg-window', 0) || 0,
      tradeCostPct: +g('select-sma-cost', 0) || 0,
      rebalanceCheck: 'daily',
      emitDD: true,
    };
    const r = simulateSMA(SL_START_CAPITAL, SL_MONTHLY, (+g('select-sma-cashrate', 2) || 0) / 100, si, ei, 0, opts);
    return {
      points: (r.smaPoints || []).map(pt => ({ date: pt.date, value: pt.value })),
      ddMulti: r.ddControls || null,
      startDate: quarterlyData[si] && quarterlyData[si][0],
      endDate: quarterlyData[ei] && quarterlyData[ei][0],
    };
  }
  return null;
}

// An entry is runnable if it has code OR a native preset.
function strategyRunnable(s) { return !!(s.preset || strategyHasCode(s.n)); }

// Buy & hold baseline (SPY, same lump sum) on the quarter grid.
// Buys SL_MONTHLY of SPY at the first close of each new month, so the baseline
// is fed on the same schedule as the strategies it is drawn against.
function slBuyHoldCurve(prices, dates, quarters) {
  const si = slIdxOnOrAfter(dates, SL_SPARK_START);
  const out = new Array(quarters.length);
  if (si < 0 || !(prices[si] > 0)) return out.fill(SL_START_CAPITAL);
  let shares = SL_START_CAPITAL / prices[si];
  let month = dates[si].slice(0, 7);
  let di = si;
  for (let q = 0; q < quarters.length; q++) {
    while (di < dates.length - 1 && dates[di] < quarters[q].date) {
      di++;
      const m = dates[di].slice(0, 7);
      if (m !== month) {
        month = m;
        if (prices[di] > 0) shares += SL_MONTHLY / prices[di];
      }
    }
    out[q] = shares * prices[di];
  }
  return out;
}

// Run every coded strategy once per era plus once for the sparkline. Cached
// until slInvalidateStats(). A strategy that throws is isolated: its card
// degrades to "—" instead of taking the whole library down.
// Base scaffolding only — quarter grid + SPY baseline. Cheap, runs once.
function computeLibraryStats() {
  if (SL_STATS) return SL_STATS;
  if (typeof buildCustomData !== 'function') return null;
  const data = buildCustomData();
  if (!data || !data.dates || !data.dates.length) return null;
  const dates = data.dates;
  const quarters = slQuarterEnds(dates);
  // now: each entry's line of what it holds, with the data version it stands on (slNowFor).
  SL_STATS = { quarters, spy: slBuyHoldCurve(data.spy, dates, quarters), byN: {}, windows: {}, now: {}, data, dates };
  return SL_STATS;
}

// Code entries index the daily series; presets index quarterlyData. Both start
// one quarter EARLIER than the era's nominal boundary, because that is what the
// app does: picking "Entry Q1 2000" buys at the previous quarter's close
// (chart.js — `simEntryIdx = entryIdx - 1`). Running a card from the boundary
// itself skipped that quarter, and for the 2000 era it holds the dot-com top —
// worth up to 7.7pp of drawdown between a card and the strategy added from it.
// An exact window starts at the last close on or before its first date instead.
const slEntryQIdx = (d) => { const qi = slQIdx(d, false); return qi > 0 ? qi - 1 : qi; };
const slQDateAt = (qi, fallback) =>
  (qi >= 0 && typeof quarterlyData !== 'undefined' && quarterlyData[qi]) ? quarterlyData[qi][0] : fallback;
// A code entry's window (from, to, exact, exactTo) as the daily indices [si, ei] it runs over in `dates`.
const slCodeSpan = (dates, from, to, exact, exactTo) => [
  slIdxOnOrBefore(dates, exact ? from : slQDateAt(slEntryQIdx(from), from)),
  to === null ? dates.length - 1 : slIdxOnOrBefore(dates, exactTo ? to : slQDateAt(slQIdx(to, true), to)),
];

// How an entry runs over a window (from, to, exact): its result as slCagrDD and the sparkline read
// it. null for an entry with neither code nor a preset.
function slRunner(st, s) {
  const code = strategyHasCode(s.n);
  if (!code && !s.preset) return null;
  const { data, dates } = st;
  if (code) return (from, to, exact, exactTo) => slRunCode(code, data, ...slCodeSpan(dates, from, to, exact, exactTo));
  return (from, to, exact, exactTo) => {
    if (exact || exactTo) throw new Error('a preset runs on the quarter grid and has no window at an exact date');
    return slRunPreset(s.preset, slEntryQIdx(from), slQIdx(to, true));
  };
}

// One window's result for a runnable entry: { cagr, dd, trades }, null where there is too little to
// measure. `trades` counts the strategy's own trades in a code entry's log, as its log table's
// "Strategy trades only" does (customRowTraded); a preset's result is no log and has none.
// Run once and kept, for the cards and for the sorts alike. A run that throws is the caller's to handle.
function slWindowMetric(st, s, key) {
  const kept = st.windows[s.n] || (st.windows[s.n] = {});
  if (!(key in kept)) {
    const res = slRunner(st, s)(...slWindowBounds(key, st.dates)), m = slCagrDD(res);
    kept[key] = m ? { cagr: m.cagr, dd: m.dd, trades: Array.isArray(res) ? res.filter(customRowTraded).length : null } : null;
  }
  return kept[key];
}

// --- A card's line of what it holds now, and the day's change ---------------------------------------------------
// The user, 2026-11-29: "in strategy library, can you add currently held fund too", then "also include percentage how
// much up and down live data or aftermarket". The sidebar row's line and figure (js/saved-configs.js
// holdingLineHtml, dayChangeHtml), from a run of the card's own code.

// The window that run covers: 2010–today, the app's default Entry (js/init.js), so the card names what a copy added
// with Try holds on the chart at that Entry.
const SL_NOW_WINDOW = '2010';
// The line's facts from that run to the latest close (slRunCodeFull) and `before`, the last row of the same run to the
// close before, on `data`: the trade at the latest close (dayEventOf), the fund held after it (heldAtEnd), the end
// holdings (runEndHoldings, marked at extended-hours prints when drawn: slDayChange), and the session's move in
// percent: the latest close's value less the deposit it took, against the value at the close before. A log keeps only
// some days (trades, month ends, its last), so that value is the shorter run's last row, as a sidebar row's comes from
// its run to yesterday's close (js/saved-configs.js scheduleCustomYesterdayRun); exit-shifted runs are exact for code,
// which books each deposit on its date. null where either row is not at its close. Also `recent`, the run's returns
// over the header mix's windows, and `prior`, those returns and its holdings at the close before (slRecentFigures).
// All null for a run with no log.
function slNowOf(run, before, data) {
  const log = run && run.log;
  if (!Array.isArray(log) || !log.length) return { event: null, held: null, end: null, sessionPct: null, recent: null, prior: null, since: null };
  const lastIdx = data.dates.length - 1, last = log[log.length - 1];
  const atCloses = last.date === data.dates[lastIdx] && before && before.date === data.dates[lastIdx - 1] && before.value > 0;
  return {
    event: dayEventOf(log), held: heldAtEnd(log), end: runEndHoldings(run.result, log, data),
    sessionPct: atCloses ? ((last.value - (run.contributions[last.date] || 0)) / before.value - 1) * 100 : null,
    ...slRecentFigures(run, data),
  };
}
// Those facts for entry s (a code entry) on the data as it stands now, with the data version they stand on and the
// run to the close before's last row (`before`). The card runs are kept for the session, but a live price moves the
// latest row every minute while the market trades (js/init.js), so facts from older data are run again: the run to
// the latest close each time, the run to the close before only once that close is another day (a live price moves
// the latest row alone). A run that throws gives none; its card keeps its other figures.
function slNowFor(s) {
  const st = computeLibraryStats();
  const kept = st.now[s.n];
  if (kept && kept.version === _customDataVersion) return kept;
  const data = buildCustomData(), code = strategyHasCode(s.n);
  const [si, ei] = slCodeSpan(data.dates, ...slWindowBounds(SL_NOW_WINDOW, data.dates));
  let facts, before = null;
  try {
    before = kept && kept.before && kept.before.date === data.dates[ei - 1] ? kept.before : slLastRow(slRunCode(code, data, si, ei - 1));
    facts = slNowOf(slRunCodeFull(code, data, si, ei), before, data);
  } catch (e) {
    console.warn('Strategy library: #' + s.n + ' failed to run for its holding —', (e && e.message) || e);
    facts = slNowOf(null, null, data);
  }
  return (st.now[s.n] = { version: _customDataVersion, before, ...facts });
}
// A log's last row as { date, value }, null for no log.
const slLastRow = (log) => Array.isArray(log) && log.length ? { date: log[log.length - 1].date, value: log[log.length - 1].value } : null;
// The day's change ({ pct, session }) as a sidebar row's (js/chart.js dayChangeFor): outside the regular session the
// end holdings marked at the funds' latest pre-market or after-hours prints (extendedMoveOf, read here because a print
// moves without a new run), else the session's move. null with neither.
// With the next close at those prints in the rows (provisionalSession), the session's move is the move to them.
function slDayChange(now) {
  const ext = now.end ? extendedMoveOf(now.end.h, now.end.cash) : null;
  if (ext) return { pct: (ext.ratio - 1) * 100, session: ext.session };
  return now.sessionPct === null ? null : { pct: now.sessionPct, session: provisionalSession() };
}
// Entry s's facts now, null for an entry with no code to run or before the data has loaded (no stats, as slStatsFor).
const slNowIfAny = (s) => strategyHasCode(s.n) && computeLibraryStats() ? slNowFor(s) : null;
// A card's line: the trade or the fund, then the day's change, small. '' without a line.
function slNowHtml(s) {
  const now = slNowIfAny(s), line = now ? holdingLineHtml(now.event, now.held) : '';
  return line ? `<div class="sc-now">${line}<span class="sc-day">${dayChangeHtml(slDayChange(now))}</span></div>` : '';
}
// What that change is, for the card's ⓘ, as a sidebar row's ⓘ says it: "+0.4%: after hours change since the 27 Nov
// close". [] without one.
function slDayTipLines(s) {
  const now = slNowIfAny(s), delta = now && slDayChange(now);
  return delta ? [`${fmtDayChangePct(delta)}: ${dayChangeTip(delta)}`] : [];
}
// The shown cards' lines and ⓘ again: at a reopen of the library (built once and kept, so a live price or an
// extended-hours print can be newer than its cards) and when either arrives while it is open (refreshLibraryNowLines).
// A card whose facts stand on older data runs again (two runs, ~50 ms), so the cards go a few at a time
// (SL_YIELD_MS), as the mix does; a card the page has dropped meanwhile is passed over.
async function slRefreshNowLines(body) {
  let slice = performance.now();
  for (const el of [...body.querySelectorAll('[data-sl-now]')]) {
    if (performance.now() - slice > SL_YIELD_MS) {
      await new Promise(resolve => setTimeout(resolve, 0));
      slice = performance.now();
    }
    if (!el.isConnected) continue;
    const s = STRATEGY_LIBRARY.find(e => e.n === +el.getAttribute('data-sl-now'));
    const html = slNowHtml(s);
    if (el.innerHTML !== html) el.innerHTML = html;
    const st = slStatsReady(s.n) ? slStatsFor(s.n) : null;   // a pending card gets its tip when its figures are made
    el.closest('.sl-card').querySelector('.sl-info').setAttribute('data-tip', slInfoTipText(s, st && st.metrics));
  }
}
// The open library's lines again (js/init.js, when a live price or an extended-hours print arrives). Nothing while the
// library is closed or not built: its next open refreshes them.
function refreshLibraryNowLines() {
  const modal = document.getElementById('strategy-library-modal');
  if (!_strategyLibraryBuilt || modal.hasAttribute('hidden')) return;
  slRefreshNowLines(document.getElementById('strategy-library-body'));
}

// --- The mix: what the library's strategies hold together, in the page's header -----------------------------------
// The user, 2026-11-29: "when I am in a starred view, I want to display summarized next action, that will come out
// from starred strategies. I want to show top three. Do it like this: Weight based on 2026 Jan 1 - today CAGR, if one
// strategy had 153% then the waight will be that 153% but normalized, then show all of the of the current holdings,
// like 60% TQQQ, 25% QQQ etc.", then "in both starred and total", "add, currently hold and live pulsing button", "is
// it possible to display this in the app itself?", "homepage" (the header's empty middle marked), "I want to have a
// lower filter of 12% cagr", and last "Let's remove star part from this currently hold functionality", "Also remove
// currently hold functionality in from strategy library panel (both starred and unstarred), we already have it in
// home". So it is the header's alone, for every strategy in the library.
// The weights changed the same night. A backtest of the mix, each day's mix held from the close the strategies trade
// at to the next, scored this year-to-date weighting at 160% CAGR / 38% drawdown over 2012-2025 and +71% in 2026 to
// 27 Nov; the blend that took its place scored 153% / 29% and +266%. The user: "great use blend then". Then on
// 2026-12-01 that blend (the top 5 by return over the last 2, 4 and 8 weeks) was run from 1984: 62% a year but −15% a
// year in 2000-2009 and a 95% fall. The rule it has now (js/strategy-blend.js) made 113% a year with a 39% fall; the
// user: "Yes switch please". On 2026-12-05 one rule for every blend took its place (js/strategy-blend.js; the user: "I
// want the blending rule to be the same for all of them"): at the first close of the month the 5 with the best return
// over each of the last 1, 2 and 3 years (BLEND_WINDOWS), each list a third, split by steadiness, each share grown
// with its strategy since, times each one's holdings after the latest close (slNowFor's end holdings, valued at that
// close), of the set the header's dropdown picks (SL_BLEND_SETS). The bar shows how it splits between offense and
// defense (slMixBump); the ⓘ lists every fund and the strategies' shares. Made a few strategies at a time (SL_YIELD_MS) once the page has drawn, from the runs the
// library's cards keep, and made again when the data changes. The library's Strategy blend entry (BLEND_ENTRY_N) is
// the same rule at every close of the history, and is never one of the strategies it ranks (slBlendMembers).

// The strategies the blend ranks: the library's shown code entries but the blend itself.
const slBlendMembers = () => STRATEGY_LIBRARY.filter(s => !s.hidden && !s.blend && !s.blendOut && strategyHasCode(s.n));
// A run's holdings through time, [{ date, h, cash }]: the daily holdings list a multi-fund strategy returns, else each
// log row read as runEndHoldings reads a run's last. A row it cannot read is passed over, so the holdings before it
// stand until the next one.
function slRunControls(run, data) {
  const list = run.result && Array.isArray(run.result.holdings) && run.result.holdings.length ? run.result.holdings : null;
  const read = list
    ? list.map(entry => [entry.date, runEndHoldings({ holdings: [entry] }, null, data)])
    : run.log.map(row => [row.date, runEndHoldings(null, [row], data)]);
  return read.filter(([, end]) => end).map(([date, end]) => ({ date, ...end }));
}
// What the blend's rule reads of a run at the latest close of `data` (js/strategy-blend.js): `pick`, its windows over
// BLEND_WINDOWS ({ [closes]: { ret, score, swing } }, blendWindowAt) at the close the blend last picked at (the first
// close of the latest close's month, blendPickClose), and `grow`, its growth from that close to the latest. At every
// close it holds what it held after that close's trades, its cash earning its own cash interest (none for a strategy
// without that setting), so a deposit is not a gain. `pick` is null when, at a close in the longest window, it held
// nothing yet or held what does not add up (blendHoldingParts): its returns are not known, and the mix leaves it out.
// Also `prior`, the same for the close before, with the holdings after it as parts of their value, { pick, grow,
// parts }, for the mix at that close (the user, 2026-12-02: "what was tqqq share yesterday and what it became today"):
// a run's past does not change with a newer close. `earlier`, the same two closes back: while the latest close is
// still to come, the header's bar shows the blend after the close before as now, and the one before that as the day
// before (slMixBump). The track reaches back over the longest window from the earliest of those picks, a month at most
// before the latest close.
const SL_PICK_REACH = 25;   // closes: more than a month's, so the first close of the month two closes back is in reach
function slRecentFigures(run, data) {
  const lastIdx = data.dates.length - 1, controls = slRunControls(run, data);
  const track = blendTrack(controls, run.params.cashRate || 0, data, lastIdx - 2 - SL_PICK_REACH - d3.max(BLEND_WINDOWS));
  const ruleAt = (t) => { const r = blendPickClose(data.dates, t); return { pick: blendWindowsAt(track, r), grow: blendGrowth(track, r, t) }; };
  const at = (t) => {
    const held = slControlAt(controls, data.dates[t]);
    return { ...ruleAt(t), parts: held ? blendHoldingParts(held, data, t) : null };
  };
  return { ...ruleAt(lastIdx), prior: at(lastIdx - 1), earlier: at(lastIdx - 2), since: slHeldSince(run, controls, data) };
}
// The funds of holdings parts ([[fund, part]]) as one key, the ones under half a percent left out, as the parts'
// words leave them out (slPartsWords): two holdings with the same key hold the same funds, whatever their split.
const slFundSet = (parts) => parts.filter(([, part]) => part >= 0.005).map(([fund]) => fund).sort().join();
// The reason a log gives for its trade at `date`, as a card's ⓘ says it (js/signal-chart.js dayEventOf): the row's own
// `why`, else its note cut down. '' when that date has no trade row or the row gives no words.
function slTradeWhyAt(log, date) {
  const row = (log || []).find(r => r.date === date && customRowTraded(r));
  return row ? (row.why ? String(row.why) : tradeWhy(row.note)) : '';
}
// When a run's holdings began (the user, 2026-12-04, after the late-week strategies went to SQQQ at the 2 Dec close
// and nothing on the blend said so a day later): { date, why }, the close its last stretch of the same funds
// (slFundSet) started at and the reason for the trade there. null when it held them from the run's first close.
function slHeldSince(run, controls, data) {
  const fundsAt = (c) => { const parts = blendHoldingParts(c, data, d3.bisectLeft(data.dates, c.date)); return parts ? slFundSet(parts) : null; };
  let k = controls.length - 1;
  if (k < 0) return null;
  const held = fundsAt(controls[k]);
  while (k > 0 && fundsAt(controls[k - 1]) === held) k--;
  return k === 0 || held === null ? null : { date: controls[k].date, why: slTradeWhyAt(run.log, controls[k].date) };
}
// The holdings standing at a close's date, as blendTrack reads them: the last of `controls` on or before it, null
// before the first.
const slControlAt = (controls, date) => controls[d3.bisector(c => c.date).right(controls, date) - 1] || null;
// A window in closes as the reader is told it, in years (252 closes a year): 252 → 1, 378 → 1.5, 504 → 2.
const slYears = (closes) => +(closes / 252).toFixed(1);
// "2, 4 and 8"
const slAndList = (items) => items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items.join('');
const slFundName = (fund) => fund === 'cash' ? 'cash' : fund.toUpperCase();
// A fund's name in its colour, the one its lines wear on the charts (js/data.js FUND_COLORS; the user: "use
// consistent colors we have for funds"). Cash has none and stays grey.
const slFundHtml = (fund) => `<span class="sl-fund"${FUND_COLORS[fund] ? ` style="color:${FUND_COLORS[fund]}"` : ''}>${slFundName(fund)}</span>`;
// A fund's change as a card's day change has it ({ pct, session }, slDayChange): outside the regular session from the
// latest close to the fund's pre-market or after-hours print (extendedMoveOf), else from the close before to the
// latest (a live price while the market trades). The user, 2026-11-30, of the blend's funds: "can these also have
// overnight or current increase or decrease percentage in small fonts". null for cash, or a fund without both closes.
function slFundDayChange(fund, data) {
  if (fund === 'cash') return null;
  const ext = extendedMoveOf({ [fund]: 1 }, 0);
  if (ext) return { pct: (ext.ratio - 1) * 100, session: ext.session };
  const lastIdx = data.dates.length - 1, last = data[fund][lastIdx], before = data[fund][lastIdx - 1];
  return last > 0 && before > 0 ? { pct: (last / before - 1) * 100, session: provisionalSession() } : null;
}
// A day change after a fund's or a strategy's name, small, as a card's (dayChangeHtml). '' without one.
const slDayFigureHtml = (delta) => delta ? `<span class="sl-mix-day">${dayChangeHtml(delta)}</span>` : '';
const slFundDayHtml = (fund, data) => slDayFigureHtml(slFundDayChange(fund, data));
// What those figures are, for the card's note, from each figure's [name, delta]: "The small figures are the change
// since the 26 Nov close, of a fund's price and of a strategy's value." Outside the session they are the change to the
// extended-hours prints, but a fund with no print there, and a strategy holding one, keep the session's change
// (slFundDayChange, slDayChange): those are named. '' when nothing has a figure.
function slDayNote(figures) {
  const shown = figures.filter(([, delta]) => delta);
  if (!shown.length) return '';
  const extended = shown.filter(([, delta]) => delta.session), session = shown.filter(([, delta]) => !delta.session);
  const main = (extended.length ? extended : session)[0][1];
  const words = ` Small figures: the ${dayChangeTip(main)}.`;
  if (!extended.length || !session.length) return words;
  return words + ` ${_escHtml(slAndList(session.map(([name]) => name)))}: no ${EXTENDED_SESSION_NAMES[main.session]} price, so the ${dayChangeTip(session[0][1])}.`;
}
const slWholePct = (part) => Math.round(part * 100) + '%';
// One strategy's holdings in words: "TQQQ", or "84% TQQQ + 16% cash". A part under half a percent (a pile kept beside
// the rest) is left out of the words; the mix counts it. `name` writes a fund's name, `space` goes between a share and
// its fund.
function slPartsWords(parts, name = slFundName, space = ' ') {
  const shown = parts.filter(([, part]) => part >= 0.005);
  return shown.length === 1 ? name(shown[0][0]) : shown.map(([fund, part]) => `${slWholePct(part)}${space}${name(fund)}`).join(' + ');
}
// The mix from each strategy's { s, now }: { bar, card }, the markup of the header's bar and of its ⓘ's card ('' when
// there is nothing to explain). The shares are js/strategy-blend.js blendShares': a list's ties keep the library's
// order.
// The strategies the mix ranks, from each { s, now }: the ones whose holdings after the latest close can be valued, with
// what the mix and its card read of them. A strategy whose holdings cannot be valued at some close of the longest
// window is not ranked (the card no longer names it: the user, 2026-12-01, "this does not help").
function slRankedOf(rows, data) {
  const ranked = [];
  for (const { s, now } of rows) {
    const parts = now.end && now.pick ? blendHoldingParts(now.end, data) : null;
    if (parts) ranked.push({ s, now, parts, pick: now.pick, grow: now.grow, day: slDayChange(now), priorParts: now.prior ? now.prior.parts : null, since: now.since });
  }
  return ranked;
}
function slMixMarkup(rows, data) {
  const ranked = slRankedOf(rows, data);
  if (!ranked.length) return { bar: slMixBar(`<span class="sl-mix-none">nothing: no strategy's holdings are known over the last ${slYears(d3.max(BLEND_WINDOWS))} years</span>`), card: '' };
  const { inMix, funds } = slMixOf(ranked);
  // The mix after the close before, of the strategies whose figures are known there: each fund's share then, 0 for one
  // it did not hold, and each strategy's share then; null when none are known.
  const priorRanked = slRankedBack(rows, 'prior');
  const priorMix = priorRanked.length ? slMixOf(priorRanked) : null;
  const priorFunds = priorMix ? new Map(priorMix.funds) : null;
  const wasOf = (fund) => priorFunds ? priorFunds.get(fund) || 0 : null;
  // What moved where since the close before (the user, 2026-12-04: "show what moved where, if move was today"): each
  // strategy's share then beside its share now, "7→20%", and the ones that had a share then and none now, as faded rows
  // after the others: so the funds' "33→40%" adds up row by row.
  const priorShare = priorMix ? new Map(priorRanked.map(r => [r.s.n, r.share])) : null;
  const shareWas = (r) => priorShare ? priorShare.get(r.s.n) || 0 : null;
  const leftMix = priorShare ? d3.sort(ranked.filter(r => r.share === 0 && Math.round(shareWas(r) * 100) > 0), (a, b) => shareWas(b) - shareWas(a)) : [];
  // While the market trades, the latest close is today's still to come, at the prices so far; outside the session, with
  // the next close at the extended-hours prints (provisionalSession), that close at those prices.
  const live = priceState(window._dataFetchedAt, window._dataLive, window._liveExtended).kind === 'live', session = provisionalSession();
  const latestDate = data.dates[data.dates.length - 1], priorDate = data.dates[data.dates.length - 2], latest = Date.parse(latestDate);
  const closeName = live && !session ? "today's close" : _miniCloseName(latest, false);
  const close = session ? `${closeName}, at ${SESSION_PRICES[session]}` : live ? `${closeName}, at prices so far` : closeName;
  const priorClose = _miniCloseName(Date.parse(priorDate), false);
  // The latest close still to come: at extended-hours prints, and while its day trades (live, a stalled feed, a refresh
  // of the files before the close).
  const pending = !!session || minutesBeforeClose(latestDate, window._dataFetchedAt) !== null;
  // The ⓘ goes after the label. A hover or the focus opens the blend's card (slOpenMixCard); it has no data-tip, so the
  // page's ⓘ tooltip stays off it.
  const icon = '<span class="info-icon sl-mix-info" tabindex="0" role="button" aria-label="How the mix is made" data-ph-capture-attribute-action="home-mix-info">ⓘ</span>';
  // In the card, after them, the funds held after the close before and not now, faded: "13→0% QLD" (the user,
  // 2026-12-02: "let's also display gon values"), so the shares then add up. One under half a percent then would read
  // "0%" and is left out.
  const gone = priorFunds ? [...priorFunds].filter(([fund, was]) => Math.round(was * 100) > 0 && !funds.some(([held]) => held === fund)).map(([fund]) => [fund, 0]) : [];
  // The bar: the blend the day before, now, and the day after if prices stay where they are (the user, 2026-12-05, of a
  // Saturday bar that led with the blend after Monday's close: "the monday in 2 days and you are already showing
  // tuesday's conditions", "it should be readily apparent", then "just show day before and day after if price stay
  // same"). While the latest close is still to come, now is the blend after the close before, the day before the one
  // before that, and the day after that coming close at the prices now. After a close, now is the blend after it, and
  // the day after the next close's at its prices (slSteadyOn). Drawn as a rank chart (slMixBump). Each day in two
  // lines, the day and then what it is (the user, 2026-12-05: "wrap those two dates into two lines"): "Thu 3 Dec" over
  // "close", "Mon 7 Dec" over "close if prices stay".
  const last = data.dates.length - 1, closed = 'close', steady = 'close if prices stay';
  const days = pending
    ? [{ when: slDayWords(data.dates[last - 2]), note: closed, funds: slMixBack(rows, 'earlier') },
      { when: 'Now', funds: priorMix ? priorMix.funds : null },
      { when: session ? slDayWords(latestDate) : 'Today', note: steady, funds }]
    : [{ when: slDayWords(priorDate), note: closed, funds: priorMix ? priorMix.funds : null },
      { when: 'Now', funds },
      { when: slDayWords(nextMarketDay(latestDate)), note: steady, funds: slSteadyOn(inMix)(nextMarketDay(latestDate)) }];
  const card = slMixCardHtml(inMix, funds.concat(gone), wasOf, rows.length, { close, closeName, priorClose }, data, leftMix, shareWas);
  return { bar: slMixBar('<div class="sl-mix-bump"></div>'), icon, bump: slMixBump(days), card };
}
// The strategies the mix ranks at a close before the latest, from each { s, now }: the ones whose figures there
// (now[key], slRecentFigures' `prior` or `earlier`) are known, as { s, recent, parts }.
const slRankedBack = (rows, key) => rows.filter(({ now }) => now[key] && now[key].pick && now[key].parts).map(({ s, now }) => ({ s, pick: now[key].pick, grow: now[key].grow, parts: now[key].parts }));
// The blend's funds at that close, [[fund, part]]; null when no strategy's figures there are known.
function slMixBack(rows, key) {
  const ranked = slRankedBack(rows, key);
  return ranked.length ? slMixOf(ranked).funds : null;
}
// The blend's two sides (the user, 2026-12-06, of the bar's four funds a day: "still too much, can we somehow have just
// two switch, like long, short, positive/negative, defensive, offensive", then "just top part, since it takes more
// cognitive load than necessary, but in details it can show full then if I click info", and "I want degree to be
// visible like very offensive etc"): offense, the funds that rise with stocks; defense, cash, gold and the funds that
// rise when stocks fall (INVERSE_FUNDS). Every other fund is offense.
const SL_DEFENSE_FUNDS = ['cash', 'gld', ...INVERSE_FUNDS];
const SL_SIDES = [
  { name: 'Offense', tip: 'Funds that rise with stocks', holds: (fund) => !SL_DEFENSE_FUNDS.includes(fund) },
  { name: 'Defense', tip: 'Cash, gold and funds that rise when stocks fall', holds: (fund) => SL_DEFENSE_FUNDS.includes(fund) },
];
// How offensive a blend is, by its share in offense as a whole percent: a fifth of the way for each word.
const SL_STANCES = ['Very defensive', 'Defensive', 'Balanced', 'Offensive', 'Very offensive'];
// A blend's funds ([[fund, part]]) as its stance: { pct, its whole percent in offense, and word }.
function slStanceOf(funds) {
  const pct = Math.round(d3.sum(funds, ([fund, part]) => SL_SIDES[0].holds(fund) ? part : 0) / d3.sum(funds, ([, part]) => part) * 100);
  return { pct, word: SL_STANCES[Math.min(Math.floor(pct / (100 / SL_STANCES.length)), SL_STANCES.length - 1)] };
}
// The sides of a stance in words, for the hover over now: "66% offense: funds that rise with stocks. 34% defense: …".
const slStanceTitle = (stance) => SL_SIDES.map((side, k) => `${k ? 100 - stance.pct : stance.pct}% ${side.name.toLowerCase()}: ${side.tip.toLowerCase()}.`).join(' ');
// The three days (each { when, note, funds }, funds null when not known) as the rank chart's data
// (js/blend-bump-chart.js): a column a day and one line through them, the blend's stance (slStanceOf). Now shows its
// share in offense and its word; the day before and the day after their share, with their word only when it is not
// now's, so a change of stance stands out. Every fund is in the blend's window. The day after's words open that
// window, in amber when its stance differs from now's.
function slMixBump(days) {
  const stances = days.map(day => day.funds && day.funds.length ? slStanceOf(day.funds) : null);
  const nowCol = days.findIndex(day => day.when === 'Now'), afterCol = days.length - 1, now = stances[nowCol];
  const differs = (stance) => !now || stance.word !== now.word;
  const words = (stance) => stance ? `${stance.word}, ${stance.pct}% offense` : 'not known';
  // Now's dot pulses while the prices are live or extended-hours prints; it is all that tells the price state (the
  // user, 2026-12-05, of the badge that said it in words: "remove this tag", "only keep circle in the center pulsing to
  // show latest price"). A hover over now's figures says the sides, then the price state, in words.
  const state = priceState(window._dataFetchedAt, window._dataLive, window._liveExtended);
  const columns = days.map((day, col) => ({
    id: 'c' + col, label: day.when, note: day.note || '', opener: col === afterCol, accent: col === afterCol && !!stances[col] && differs(stances[col]),
    live: col === nowCol ? state.kind : null,
    liveTitle: col === nowCol ? (now ? slStanceTitle(now) + '\n' : '') + slPriceStateTitle(state) : '',
    ariaLabel: `${day.when}${day.note ? ' ' + day.note : ''}: ${words(stances[col])}. Shows the blend's details`,
  }));
  const stance = {
    id: 'stance', name: now ? now.word : '', color: 'var(--text-muted)',
    nodes: stances.flatMap((st, col) => st ? [{ col, rank: 0, value: st.pct + '%', name: col !== nowCol && differs(st) ? st.word : null, move: null }] : []),
  };
  return { columns, items: [stance] };
}
// The one chart the bar draws into (the bar's markup is made again each minute prices move, its container with it).
let _slMixBumpChart = null;
// A day by its weekday: "Mon 7 Dec".
const SL_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const slDayWords = (date) => `${SL_WEEKDAYS[new Date(Date.parse(date)).getUTCDay()]} ${_miniDayMonth(Date.parse(date))}`;

// --- The closes ahead: what the blend's strategies would do over the next market days ------------------------------
// A calendar rule's next switch is known days before it (the late-week strategies go back to TQQQ at Monday's close),
// and a level rule's often is: its line moves while the price stands. So each strategy in the blend runs again with
// SL_AHEAD_CLOSES more market days (nextMarketDay, the exchange's calendar) on two paths from the latest close: every
// fund up SL_AHEAD_DRIFT a close (the inverse funds down), and the mirror. At unchanged prices a rule that compares a
// price with an earlier one (back over its sale price, under the prior day's low) acts on a tie; a small drift makes
// it act as that price would. A switch on both paths comes if prices stay near where they are; on one, only if they
// rise (or fall). Ranks are left as they are: a guess at them would need every strategy's run.
const SL_AHEAD_CLOSES = 5;
const SL_AHEAD_DRIFT = 0.001;   // a close's move on the paths ahead: 0.1%
const SL_AHEAD_SIGN = { up: 1, down: -1 };
let _slAheadData = { version: null };   // the data with the closes ahead, by path, for one data version
function slDataAhead(path) {
  if (_slAheadData.version !== _customDataVersion) _slAheadData = { version: _customDataVersion };
  return _slAheadData[path] || (_slAheadData[path] = slMakeDataAhead(SL_AHEAD_SIGN[path]));
}
function slMakeDataAhead(sign) {
  const data = buildCustomData(), T = data.dates.length, K = SL_AHEAD_CLOSES, dates = data.dates.slice();
  for (let k = 0; k < K; k++) dates.push(nextMarketDay(dates[dates.length - 1]));
  const ahead = { dates, blend: null };
  const isDaily = (series) => (Array.isArray(series) || ArrayBuffer.isView(series)) && series.length === T;
  // A fund's closes ahead: its latest close moved by the drift at each, an inverse fund's the other way.
  for (const fund of LIVE_FUNDS) {
    const step = 1 + sign * SL_AHEAD_DRIFT * (INVERSE_FUNDS.includes(fund) ? -1 : 1);
    ahead[fund] = [...data[fund], ...Array.from({ length: K }, (_, k) => data[fund][T - 1] * Math.pow(step, k + 1))];
  }
  // A day's high and low ahead span the close before and its own.
  for (const fund of HIGH_LOW_FUNDS) {
    if (!isDaily(data[fund + 'High'])) continue;
    const closes = ahead[fund], span = (pick) => Array.from({ length: K }, (_, k) => pick(closes[T + k - 1], closes[T + k]));
    ahead[fund + 'High'] = [...data[fund + 'High'], ...span(Math.max)];
    ahead[fund + 'Low'] = [...data[fund + 'Low'], ...span(Math.min)];
  }
  // A day ahead opens at the close before.
  for (const fund of LIVE_FUNDS.filter(f => isDaily(data[f + 'Open']))) ahead[fund + 'Open'] = [...data[fund + 'Open'], ...ahead[fund].slice(T - 1, T - 1 + K)];
  // The rest (the NFCI, the rates) carries its latest value on.
  for (const [key, series] of Object.entries(data)) if (!(key in ahead)) ahead[key] = isDaily(series) ? [...series, ...new Array(K).fill(series[T - 1])] : series;
  return ahead;
}
// Entry s's switches over the closes ahead on each path, kept on its facts (`now`, slNowFor's, made again for each data
// version): { up, down }, each [{ date, to }], `to` the holdings parts after it; null when a run threw.
function slAheadOf(s, now) {
  if ('ahead' in now) return now.ahead;
  try {
    now.ahead = { up: slSwitchesAhead(s, slDataAhead('up')), down: slSwitchesAhead(s, slDataAhead('down')) };
  } catch (e) {
    console.warn('Strategy blend: #' + s.n + ' failed to run over the closes ahead —', (e && e.message) || e);
    now.ahead = null;
  }
  return now.ahead;
}
function slSwitchesAhead(s, ahead) {
  const T = ahead.dates.length - SL_AHEAD_CLOSES, dates = ahead.dates.slice(0, T);
  const [si] = slCodeSpan(dates, ...slWindowBounds(SL_NOW_WINDOW, dates));
  const run = slRunCodeFull(strategyHasCode(s.n), ahead, si, ahead.dates.length - 1), controls = slRunControls(run, ahead);
  const partsAt = (t) => { const c = slControlAt(controls, ahead.dates[t]); return c ? blendHoldingParts(c, ahead, t) : null; };
  const out = [];
  let before = partsAt(T - 1);
  for (let t = T; t < ahead.dates.length; t++) {
    const parts = partsAt(t);
    if (!parts) continue;
    if (before && slFundSet(parts) !== slFundSet(before)) out.push({ date: ahead.dates[t], to: parts });
    before = parts;
  }
  return out;
}
// The blend after a close ahead if prices stay where they are (slMixMarkup's day after), from its strategies' (each
// { s, now, parts, share }): a function of the close's date giving [[fund, part]], largest first, each strategy at its
// share now after its switches up to then that come on both paths (one on a single path needs prices to move); one
// whose run ahead failed, as it holds now.
function slSteadyOn(inMix) {
  const moves = inMix.map(r => ({ r, ahead: slAheadOf(r.s, r.now) }));
  // A switch is the same on both paths when it comes at the same close into the same funds.
  const keyOf = (x) => `${x.date}|${slFundSet(x.to)}`;
  return (date) => d3.sort(d3.rollups(moves.flatMap(m => {
    const both = m.ahead ? new Set(m.ahead.down.map(keyOf)) : null;
    const done = m.ahead ? m.ahead.up.filter(x => x.date <= date && both.has(keyOf(x))) : [];
    const parts = done.length ? done[done.length - 1].to : m.r.parts;
    return parts.map(([fund, part]) => ({ fund, part: part * m.r.share }));
  }), v => d3.sum(v, d => d.part), d => d.fund), (a, b) => b[1] - a[1]);
}

// The blend of `ranked` ({ parts, recent }, in the library's order; each gets its `share` and `topIn`, the windows
// whose top it made): `inMix`, the ones with a share, largest first, and `funds`, [[fund, part]] of the blend, largest
// first.
function slMixOf(ranked) {
  blendSharesAt(ranked.map(r => ({ windows: r.pick, grow: r.grow }))).forEach(({ share, topIn }, i) => Object.assign(ranked[i], { share, topIn }));
  const inMix = d3.sort(ranked.filter(r => r.share > 0), (a, b) => b.share - a.share);
  const funds = d3.sort(d3.rollups(inMix.flatMap(r => r.parts.map(([fund, part]) => ({ fund, part: part * r.share }))), v => d3.sum(v, d => d.part), d => d.fund), (a, b) => b[1] - a[1]);
  return { inMix, funds };
}
// A fund's share of the mix, with its share after the close before when that rounds to another whole percent:
// "31→33%", or "33%". `was` null: not known.
function slShareHtml(part, was) {
  const now = slWholePct(part);
  return was === null || slWholePct(was) === now ? `<b>${now}</b>` : `<b><span class="sl-mix-was">${Math.round(was * 100)}→</span>${now}</b>`;
}
// The card's line on those two shares, with the first fund whose share moved as its example: "TQQQ 31→33%: after the
// 1 Dec close, then after the 2 Dec close." With strategies that left the blend since, what their faded rows
// are. '' when the shares at the close before are not known.
function slShareNote(funds, wasOf, closeName, priorClose, left = []) {
  if (wasOf(funds[0][0]) === null) return '';
  const moved = funds.find(([fund, part]) => slWholePct(wasOf(fund)) !== slWholePct(part));
  return (moved
    ? ` ${slFundName(moved[0])} ${Math.round(wasOf(moved[0]) * 100)}→${slWholePct(moved[1])}: after ${priorClose}, then after ${closeName}.`
    : ` No fund's share moved since ${priorClose}.`) + (left.length ? ` Faded rows: out of the blend since ${priorClose}.` : '');
}
// The blend's funds in its window under the two sides the bar splits it into (SL_SIDES, slMixBump): a line a side, its
// share as the bar rounds it (the two make 100%; "61→66%" when it moved since the close before), what the side is on
// hover, then its funds, each with its share and day change. A fund held after the close before and not now is faded.
// A side with no funds now or then has no line.
function slSidesHtml(funds, wasOf, data) {
  const fundHtml = ([fund, part]) => `<span${part > 0 ? '' : ' class="sl-mix-gone"'}>${slShareHtml(part, wasOf(fund))} ${slFundHtml(fund)}${slFundDayHtml(fund, data)}</span>`;
  const sidePct = (list, k) => { const { pct } = slStanceOf(list); return (k ? 100 - pct : pct) / 100; };
  const was = wasOf(funds[0][0]) === null ? null : funds.map(([fund]) => [fund, wasOf(fund)]);
  return SL_SIDES.map((side, k) => {
    const held = funds.filter(([fund]) => side.holds(fund));
    return held.length ? `<span class="sl-mix-side" title="${side.tip}">${side.name} ${slShareHtml(sidePct(funds, k), was ? sidePct(was, k) : null)}</span><span class="sl-mix-side-funds">${held.map(fundHtml).join('')}</span>` : '';
  }).join('');
}
// A strategy's share in the card's table, with its share after the close before when that rounds to another whole
// percent: "7→20%", "13→0%". `was` null: not known.
const slShareCell = (part, was) => (was === null || slWholePct(was) === slWholePct(part) ? slWholePct(part) : `<span class="sl-mix-was">${Math.round(was * 100)}→</span>${slWholePct(part)}`);
// A strategy's holdings for a narrow cell, each fund in its colour: "50% SOXS + 50% SOXL" breaks only at the plus.
const slPartsHtml = (parts) => slPartsWords(parts, slFundHtml, '&nbsp;');
// A return as a whole signed percent: "+39%", "−12%", "0%".
function slSignedPct(fraction) {
  const pct = Math.round(fraction * 100);
  return `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`;
}
// The ⓘ's card: what the mix is, every fund in it, a row for each strategy in it (its share, what it holds, its return
// over each window), and the strategies left out. Each fund has its day change after its name, as on the bar, and each
// strategy after what it holds. `when`: the closes in words, { close (the latest, with the prices it stands at),
// closeName (the latest alone), priorClose }.
function slMixCardHtml(inMix, funds, wasOf, count, when, data, left = [], shareWas = () => null) {
  const years = BLEND_WINDOWS.map(slYears);
  // What a strategy holds has a column of its own; on a narrow screen it goes under the name instead (styles.css), a
  // line of its own, so its day change never leaves a "·" at a line's end.
  // Complexity: the catalog's, at the strategy's defaults, on its 100% scale (slComplexityPct; the user: "add one
  // column, called complexity"). Like what it holds, it goes under the name on a narrow screen (styles.css).
  // A strategy's day change goes right after what it holds (the user, 2026-11-30: "put it on the side of holds ticker").
  // A strategy whose funds change at the latest close shows what it held before them, and the day's change beside the
  // holdings that made it (the user, 2026-12-02: "why factually wrong": "SQQQ −1.4%" sat under "SQQQ +1.4%"): the
  // session's move after the ones held through it, "TQQQ −1.4% → SQQQ"; outside the session the move to the
  // extended-hours prints after the ones held now, "TQQQ → SQQQ +0.3%" (slDayChange). With the next close at those prints
  // in the rows (provisionalSession), the move to them is earned before that close's switch, by the ones held through
  // it, as in the session: "TQQQ +10.0% → cash".
  // A holding that did not change at the latest close says since when it stands (slHeldSince): "SQQQ since 2 Dec".
  const holds = (r) => {
    const day = slDayFigureHtml(r.day);
    const since = r.since ? `<span class="sl-mix-since">since ${_miniDayMonth(Date.parse(r.since.date))}</span>` : '';
    if (!r.priorParts || slFundSet(r.priorParts) === slFundSet(r.parts)) return slPartsHtml(r.parts) + day + since;
    return r.day && r.day.session && !provisionalSession() ? `${slPartsHtml(r.priorParts)} → ${slPartsHtml(r.parts)}${day}` : `${slPartsHtml(r.priorParts)}${day} → ${slPartsHtml(r.parts)}`;
  };
  // A row puts its strategy on the main chart and takes it off again, its eye saying which (slToggleStrategyOnChart;
  // the eyes are set when the card opens, slMarkMixCardLines).
  const rows = inMix.concat(left).map(r => `<tr data-sl-mix-line="${r.s.n}"${r.share > 0 ? '' : ' class="sl-mix-gone"'}><td class="num">${slShareCell(r.share, shareWas(r))}</td><td><button type="button" class="sl-mix-eye sl-mix-line-eye" data-ph-capture-attribute-action="home-mix-line"></button>${_escHtml(r.s.name)}<span class="sl-mix-card-sub">${holds(r)}</span><span class="sl-mix-card-sub">complexity ${slComplexityPct(r.s)}</span></td><td class="sl-mix-card-holds">${holds(r)}</td><td class="num sl-mix-card-cx">${slComplexityPct(r.s)}</td>`
    // A return outside that window's top is faded: it gave the strategy no share (the user: "dim out areas that are
    // not considered").
    + `${BLEND_WINDOWS.map(closes => `<td class="num${r.topIn.has(closes) ? '' : ' sl-mix-card-out'}">${slSignedPct(r.pick[closes].ret)}</td>`).join('')}</tr>`).join('');
  // Short and plain, the rule first (the user, 2026-12-01: "make sure very short brief, but still impactful text is
  // written"; 2026-12-05, with the changes beside it taken out: "too much text", "make sure the text is divided by two,
  // again use plain easy to understand word and context"). The rule as js/strategy-blend.js has it: the lists made at
  // the month's first close, the returns to it. What complexity's 100% is goes in its column's hover.
  const pickClose = _miniCloseName(Date.parse(data.dates[blendPickClose(data.dates, data.dates.length - 1)]), false);
  const complexityTip = `100% = ${slComplexityScale().top.name}, the most complex`;
  return `<p>What the best of the ${count} ${_escHtml(slBlendSet().noun)} hold after ${when.close}.</p>`
    + `<p class="sl-mix-card-rule"><b>Top ${BLEND_TOP} by return</b> over the last ${slAndList(years)} years, picked monthly, 1/${BLEND_WINDOWS.length} of the money per list; one that swings half as much gets twice as much.</p>`
    + `<p class="sl-mix-card-note">Returns to ${pickClose}; faded: not in that list's top ${BLEND_TOP}.${slShareNote(funds, wasOf, when.closeName, when.priorClose, left)}${slDayNote([...funds.map(([fund]) => [slFundName(fund), slFundDayChange(fund, data)]), ...inMix.map(r => [r.s.name, r.day])])}</p>`
    + `<div class="sl-mix-card-funds">${slSidesHtml(funds, wasOf, data)}</div>`
    + `<table class="sl-mix-card-table"><thead><tr><th class="num">Share</th><th>Strategy</th><th class="sl-mix-card-holds">Holds</th><th class="num sl-mix-card-cx" title="${_escHtml(complexityTip)}">Complexity</th>${years.map(y => `<th class="num">${y} yr</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
}
// The blend's card (the user, 7 December 2026: "make sure info icon is on hover again and not on click"; from 4 to 7
// December a click opened it as a window). A hover over the ⓘ or the bar's flag (the words of the day after, slMixBump)
// opens it, and so does their focus: Tab, or a tap on a touch screen. One for the page, made on first use and placed
// at its opener (slPlaceMixCard). The pointer can move into it, to scroll or read a hover. It goes a moment after the pointer leaves the opener and the card
// (unless Tab put the focus on the opener), when the focus leaves both, on a press outside both, or on Escape.
let _slMixCardHtml = '';
const SL_MIX_CARD_GAP = 6, SL_MIX_CARD_EDGE = 8;   // px from the opener, and from the window's edges
const SL_MIX_CARD_LINGER_MS = 250;   // the pointer's time to cross from the opener to the card
const SL_MIX_OPENERS = '.sl-mix-info, .sl-mix-flag';
let _slMixCardAt = null;   // the opener the open card stands at
let _slMixCloseTimer = 0;
let _slMixReplacing = false;   // while slShowMix puts in the bar's new markup: a focus lost or put back then is not the reader's
function slMixCardEl() {
  let card = document.getElementById('sl-mix-card');
  if (!card) {
    card = document.createElement('div');
    card.id = 'sl-mix-card';
    card.className = 'sl-mix-card';
    card.setAttribute('role', 'tooltip');
    card.tabIndex = -1;   // a tap inside takes the focus from the opener without closing the card
    card.hidden = true;
    document.body.appendChild(card);
  }
  return card;
}
const slMixOpen = () => { const card = document.getElementById('sl-mix-card'); return !!card && !card.hidden; };
// The opener of the same kind in a bar made again.
const slMixOpenerSelector = (opener) => (opener.classList.contains('sl-mix-flag') ? '.sl-mix-flag' : '.sl-mix-info');
// Under the opener when the card fits there, else above it; taller than the room on either side, it fills the larger
// of the two and scrolls. It never covers its opener: on a phone, where the card is taller than the screen, the ⓘ and
// the page above it stay in view, and a tap there closes it. The window's edge cuts none of it.
function slPlaceMixCard(card, opener) {
  card.style.maxHeight = '';
  const r = opener.getBoundingClientRect(), height = card.offsetHeight;
  const below = innerHeight - r.bottom - SL_MIX_CARD_GAP - SL_MIX_CARD_EDGE, above = r.top - SL_MIX_CARD_GAP - SL_MIX_CARD_EDGE;
  const under = height <= below || (height > above && below >= above);
  if (height > (under ? below : above)) card.style.maxHeight = `${under ? below : above}px`;
  card.style.top = `${under ? r.bottom + SL_MIX_CARD_GAP : r.top - SL_MIX_CARD_GAP - Math.min(height, above)}px`;
  card.style.left = `${Math.max(SL_MIX_CARD_EDGE, Math.min(innerWidth - SL_MIX_CARD_EDGE - card.offsetWidth, r.left + r.width / 2 - card.offsetWidth / 2))}px`;
}
function slOpenMixCard(opener) {
  if (slMixOpen() && _slMixCardAt === opener) return;
  if (_slMixCardAt) _slMixCardAt.removeAttribute('aria-describedby');
  _slMixCardAt = opener;
  const card = slMixCardEl();
  card.innerHTML = _slMixCardHtml;
  slMarkMixCardLines();
  card.hidden = false;
  card.scrollTop = 0;
  slPlaceMixCard(card, opener);
  opener.setAttribute('aria-describedby', card.id);
}
function slCloseMixCard() {
  slMixKeep();
  if (!slMixOpen()) return;
  slMixCardEl().hidden = true;
  if (_slMixCardAt) _slMixCardAt.removeAttribute('aria-describedby');
  _slMixCardAt = null;
}
// The bar was made again while the card is open: the new figures go in, where the reader had scrolled to, at the new
// opener in the old one's place.
function slRefreshMixCard() {
  if (!slMixOpen()) return;
  const opener = document.querySelector(`#home-mix ${slMixOpenerSelector(_slMixCardAt)}`);
  if (!opener || !_slMixCardHtml) { slCloseMixCard(); return; }
  const card = slMixCardEl(), top = card.scrollTop;
  card.innerHTML = _slMixCardHtml;
  slMarkMixCardLines();
  _slMixCardAt = opener;
  opener.setAttribute('aria-describedby', card.id);
  slPlaceMixCard(card, opener);
  card.scrollTop = top;
}
const slMixIconOf = (node) => (node && node.closest ? node.closest(SL_MIX_OPENERS) : null);
const slInMixCard = (node) => !!(node && node.closest && node.closest('#sl-mix-card'));
const slMixKeep = () => { clearTimeout(_slMixCloseTimer); _slMixCloseTimer = 0; };
// Tab's focus holds the card open; the focus a click or a tap gives is not :focus-visible.
const slMixHeldByKeys = () => !!_slMixCardAt && _slMixCardAt.matches(':focus-visible');
document.addEventListener('mouseover', (e) => {
  const opener = slMixIconOf(e.target);
  if (opener) { slMixKeep(); slOpenMixCard(opener); } else if (slInMixCard(e.target)) slMixKeep();
});
document.addEventListener('mouseout', (e) => {
  if (!slMixOpen() || !(slMixIconOf(e.target) || slInMixCard(e.target))) return;
  if (slMixIconOf(e.relatedTarget) || slInMixCard(e.relatedTarget) || slMixHeldByKeys()) return;
  slMixKeep();
  _slMixCloseTimer = setTimeout(slCloseMixCard, SL_MIX_CARD_LINGER_MS);
});
document.addEventListener('focusin', (e) => { const opener = slMixIconOf(e.target); if (opener && !_slMixReplacing) { slMixKeep(); slOpenMixCard(opener); } });
// A focus lost because the bar was made again is not the reader leaving the opener, nor one that moves between the
// opener and its card.
document.addEventListener('focusout', (e) => {
  if (!(slMixIconOf(e.target) || slInMixCard(e.target)) || _slMixReplacing || !e.target.isConnected) return;
  if (!slMixIconOf(e.relatedTarget) && !slInMixCard(e.relatedTarget)) slCloseMixCard();
});
document.addEventListener('pointerdown', (e) => { if (slMixOpen() && !slMixIconOf(e.target) && !slInMixCard(e.target)) slCloseMixCard(); });
// Escape closes the card alone: the key stops here, so a panel under it stays open.
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && slMixOpen()) { e.stopPropagation(); slCloseMixCard(); } }, true);
// The bar beside the head (slMixHeadHtml): the day before, now and the day after as a rank chart (slMixBump), or the
// count, or a note (under the head on a phone; styles.css .sl-mix).
const slMixBar = (second) => `<span class="sl-mix-funds">${second}</span>`;

// ---- Which blend the header shows, and the eye that puts it on the main chart --------------------------------------
// The sets a blend can be of (the user, 2026-12-05: "have a dropdown here, that will choose between bare blend, normal
// blend and 7-21 blend, and I also I want starred blend too"), one rule for all (js/strategy-blend.js). The Strategy
// blend entry's Blend of (CODE[132]'s members) takes the same ids. The choice stays in this browser. Earlier the user:
// "add, currently hold and live pulsing button", "let's call it current holding mix", "Call it strategies currently
// in", then "say strategy blend".
const SL_BLEND_SETS = [
  { id: 'all', label: 'Strategy blend', noun: 'library strategies', members: () => slBlendMembers() },
  { id: 'bare', label: 'Bare blend', noun: 'Bare strategies', members: () => slBlendMembers().filter(s => isBareBlendMember(s.name)) },
  { id: '721', label: '7-21 blend', noun: '7-21 copies', members: () => STRATEGY_LIBRARY.filter(s => !s.hidden && strategyHasCode(s.n) && is721BlendMember(s.name)) },
  { id: 'starred', label: 'Starred blend', noun: 'starred strategies', members: () => slStarredMembers(), empty: 'Star strategies in the library (☆) to blend them.' },
];
const SL_BLEND_SET_KEY = 'strategyBlendSet';
function slBlendSet() {
  let id = null;
  try { id = localStorage.getItem(SL_BLEND_SET_KEY); } catch (e) {}
  return SL_BLEND_SETS.find(set => set.id === id) || SL_BLEND_SETS[0];
}
// The head before the chart, made once so a choice in progress is never redrawn under the reader: the eye, the set,
// the ⓘ's place (slShowMix fills it once the window has something to show) and, under them, the line's figures while
// the eye shows it (slUpdateMixEye).
const slMixHeadHtml = () => '<span class="sl-mix-pick">'
  + '<button type="button" class="sl-mix-eye" id="home-mix-eye" data-ph-capture-attribute-action="home-mix-eye"></button>'
  + `<span class="sl-mix-set-wrap"><select class="sl-mix-set" id="home-mix-set" aria-label="Which strategies the blend is of" data-ph-capture-attribute-action="home-mix-set">${SL_BLEND_SETS.map(set => `<option value="${set.id}">${_escHtml(set.label)}</option>`).join('')}</select></span>`
  + '<span id="home-mix-info"></span></span><span class="sl-mix-figures" id="home-mix-figures"></span>';
function slMixHeadInit() {
  const head = document.getElementById('home-mix-head');
  if (head.childElementCount) return;
  head.innerHTML = slMixHeadHtml();
  const select = document.getElementById('home-mix-set');
  select.value = slBlendSet().id;
  slFitSetSelect(select);
  select.addEventListener('change', () => { slFitSetSelect(select); slChooseBlendSet(select.value); });
  document.getElementById('home-mix-eye').addEventListener('click', slToggleBlendOnChart);
  slUpdateMixEye();
}
// The dropdown as wide as the set it shows (a native one is as wide as its longest option, which left a gap before the
// caret): the chosen name measured in a hidden copy with the same type.
function slFitSetSelect(select) {
  const probe = document.createElement('span');
  probe.className = 'sl-mix-set sl-mix-set-probe';
  probe.textContent = select.selectedOptions[0].textContent;
  select.parentNode.appendChild(probe);
  select.style.width = probe.offsetWidth + 'px';
  probe.remove();
}
// Another set: the header's mix of it, and the line on the main chart, when the eye shows one, follows it.
function slChooseBlendSet(id) {
  try { localStorage.setItem(SL_BLEND_SET_KEY, id); } catch (e) {}
  const set = slBlendSet(), cfg = slHeaderBlendConfig();
  if (cfg) {
    cfg.params = { ...cfg.params, members: set.id };
    cfg.name = uniqueName(set.label, cfg.id);
    _slMixLineAsked = !cfg.hidden;
    persistSavedConfigs();
    render();
  }
  _slMixVersion = null;
  slUpdateMix();
}
// The blend on the main chart (the user, 2026-12-05: "remove blending strategy from strategy library and just keep an
// eye icon at the top left side of strategy blend that will show it in main chart", "and will also display specific
// cagr or drawdown"): a copy of the Strategy blend entry (BLEND_ENTRY_N) of the header's set, made by the eye the first
// time (cfg.headerBlend), shown and hidden by it after. Taken off the page some other way, the eye makes a new one.
const slHeaderBlendConfig = () => (typeof savedConfigs === 'undefined' ? null : savedConfigs.find(cfg => cfg.headerBlend) || null);
function slToggleBlendOnChart() {
  const cfg = slHeaderBlendConfig();
  _slMixLineAsked = !cfg || cfg.hidden;   // showing it: the loader until its line is in (slUpdateMixEye)
  if (cfg) { toggleConfigVisibility(cfg.id); return; }
  const set = slBlendSet(), made = Object.assign(libraryCopyConfig(STRATEGY_LIBRARY.find(s => s.n === BLEND_ENTRY_N), set.label), { headerBlend: true });
  made.params = { ...made.params, members: set.id };
  slPutLineOnChart(made);
  slEnsureBlend();
}
// A new line on the main chart: saved, its card in the panel, the chart drawn with it.
function slPutLineOnChart(cfg) {
  savedConfigs.push(cfg);
  persistSavedConfigs();
  renderSavedConfigPills();
  render();
}
// A strategy of the blend on the main chart (the user, 9 December 2026: "make sure each strategy is clickable and when
// clicked it gets added to the main panel as a strategy, similarly how set works"): a click on its row in the ⓘ card
// adds a copy of its library entry, as the blend's eye adds the blend; with a copy of that entry on the page already
// (the blend's own line aside), the click shows or hides that one.
const slStrategyLineOf = (n) => savedConfigs.find(cfg => !cfg.headerBlend && libraryEntryNumber(cfg) === n) || null;
function slToggleStrategyOnChart(n) {
  const cfg = slStrategyLineOf(n);
  if (cfg) toggleConfigVisibility(cfg.id);
  else slPutLineOnChart(libraryCopyConfig(STRATEGY_LIBRARY.find(s => s.n === n)));
  slMarkMixCardLines();
}
// Each row's eye in the open card as its strategy's line stands: open when the line shows on the main chart.
function slMarkMixCardLines() {
  slMixCardEl().querySelectorAll('[data-sl-mix-line]').forEach(row => {
    const cfg = slStrategyLineOf(+row.getAttribute('data-sl-mix-line')), shown = !!cfg && !cfg.hidden;
    const eye = row.querySelector('.sl-mix-line-eye');
    eye.innerHTML = eyeIconSvg(!shown, 'sl-mix-eye-icon');
    eye.setAttribute('aria-pressed', String(shown));
    eye.title = shown ? 'Hide it on the main chart' : 'Show it on the main chart';
  });
}
document.addEventListener('click', (e) => {
  const row = e.target.closest && e.target.closest('#sl-mix-card [data-sl-mix-line]');
  if (row) slToggleStrategyOnChart(+row.getAttribute('data-sl-mix-line'));
});
// The eye as the line stands, and under it the line's CAGR and drawdown over the main chart's Entry to Exit, as its
// strategy card has them (js/saved-configs.js buildConfigPillHtml, from window._configMetrics): none until its run is
// in. js/chart.js renderChartLegend calls it after each draw.
// From a click that shows the line, or another set while it shows, until the line is in, a spinner in the eye's place
// (the user, 2026-12-05: "when I click eye icon, display loader while line loads"): while the blend's history builds,
// while the line's run waits or runs, or before it has figures or an error. Runs again with new prices show none.
let _slMixLineAsked = false;
function slMixLineLoading(cfg) {
  const result = (window._customResults || {})[cfg.id];
  return !!_slBlendJob || customRunInFlight(cfg.id) || (!slMixLineFigures(cfg) && !(result && result.error));
}
function slUpdateMixEye() {
  const eye = document.getElementById('home-mix-eye');
  if (!eye) return;
  const cfg = slHeaderBlendConfig(), shown = !!cfg && !cfg.hidden;
  _slMixLineAsked = shown && _slMixLineAsked && slMixLineLoading(cfg);
  eye.innerHTML = _slMixLineAsked ? '<span class="sl-mix-eye-spin" aria-hidden="true"></span>' : eyeIconSvg(!shown, 'sl-mix-eye-icon');
  eye.setAttribute('aria-pressed', String(shown));
  eye.setAttribute('aria-busy', String(_slMixLineAsked));
  eye.title = _slMixLineAsked ? 'Loading the line on the main chart' : shown ? 'Hide it on the main chart' : 'Show it on the main chart';
  document.getElementById('home-mix-figures').innerHTML = shown && !_slMixLineAsked ? slMixLineFigures(cfg) : '';
}
function slMixLineFigures(cfg) {
  const m = (window._configMetrics || {})[cfg.id];
  if (!m || !Number.isFinite(m.cagr)) return '';
  return `<span>CAGR <b class="${m.cagr >= 0 ? 'positive' : 'negative'}">${fmtWholePct(m.cagr)}</b></span>`
    + (Number.isFinite(m.maxDD) ? `<span>DD <b class="negative">${fmtCardDD(m.maxDD)}</b></span>` : '');
}
// Whether the head stands beside the chart (the --mix-beside switch in styles.css says), and the width it and the gap
// after it take then.
const slMixBeside = () => getComputedStyle(document.getElementById('home-mix')).getPropertyValue('--mix-beside').trim() === '1';
function slMixHeadRoom() {
  const box = document.getElementById('home-mix');
  return box.querySelector('.sl-mix-head').offsetWidth + parseFloat(getComputedStyle(box).columnGap);
}
// The width the chart may take: the mix's, less the head's when it stands beside it. The mix takes all the room left
// on its line of the header (styles.css .sl-mix, flex from nothing), so this never follows the chart's own width.
const slMixRoom = () => document.getElementById('home-mix').clientWidth - (slMixBeside() ? slMixHeadRoom() : 0);

// What the prices are, for the hover over the chart's now (slMixBump), by the price state's kind (priceState,
// js/data.js, as the header's note says it).
const SL_PRICE_STATE_TITLE = {
  live: () => 'Prices are live. What the strategies hold updates every minute.',
  extended: (state) => provisionalSession()
    ? `Showing ${state.words} prices. What the strategies hold is what they would hold if the next close came at these prices.`
    : `Showing ${state.words} prices. What the strategies hold stays at the last close.`,
  stalled: () => 'Live prices have not updated for over 5 minutes while the market is open.',
  close: () => `Prices are from ${_miniCloseName(Date.parse(latestRealRow().date), false)}.`,
};
const slPriceStateTitle = (state) => SL_PRICE_STATE_TITLE[state.kind](state);
// The mix now, made again only when the data changed: the runs it still lacks a few at a
// time, the count after the label meanwhile; a newer data version stops an older one's runs. A page without the
// header's mix (the desktop widget) is left alone. A newer extended-hours print leaves the data as it is and moves only
// the funds' day changes, so the last mix made (`_slMixMade`, with the data version it stands on) is drawn again with
// them.
// It is made again for another set too, or for other members of it (a star): `_slMixVersion` is the data version, the
// set and its members.
let _slMixJob = 0, _slMixVersion = null, _slMixMade = null;
// The header shows the mix only while the library's Blend switch is on (the user, 12 December 2026: "let's hide
// strategy blend for a time being from the header, only show it if it's activated from strategies panel"). Off to
// begin with and kept in this browser; where localStorage is missing or throws (private mode) it lasts the visit.
// Off, nothing of the mix is made: no runs at the page's start or with each minute's prices.
const SL_MIX_SHOWN_KEY = 'strategyBlendInHeader';
let _slMixShown = null;
function slMixShown() {
  if (_slMixShown === null) {
    _slMixShown = false;
    try { _slMixShown = localStorage.getItem(SL_MIX_SHOWN_KEY) === '1'; } catch (e) {}
  }
  return _slMixShown;
}
function slSetMixShown(shown) {
  _slMixShown = shown;
  try { localStorage.setItem(SL_MIX_SHOWN_KEY, shown ? '1' : '0'); } catch (e) {}
  slUpdateMix();
}
async function slUpdateMix() {
  const box = document.getElementById('home-mix');
  if (!box) return;
  if (!slMixShown()) {
    box.hidden = true;
    _slMixJob++;            // a mix being made stops at its next pause
    _slMixVersion = null;   // and is made again when the switch comes back on
    return;
  }
  if (!computeLibraryStats()) return;
  const body = document.getElementById('home-mix-body'), set = slBlendSet(), list = set.members();
  const version = `${_customDataVersion}|${set.id}|${list.map(s => s.n).join()}`;
  if (_slMixVersion === version) {
    if (_slMixMade && _slMixMade.version === version) slShowMix(body, slMixMarkup(_slMixMade.rows, buildCustomData()));
    return;
  }
  _slMixVersion = version;
  const job = ++_slMixJob;
  box.hidden = false;
  slMixHeadInit();   // once the bar shows: the dropdown is measured (slFitSetSelect)
  if (!list.length) {
    _slMixMade = null;
    slShowMix(body, { bar: slMixBar(`<span class="sl-mix-none">${_escHtml(set.empty || 'No strategies to blend.')}</span>`), card: '' });
    return;
  }
  const rows = [];
  let slice = performance.now();
  // The count shows only while the bar has no figures yet: made again (each minute while prices are live), it keeps
  // the last figures until the new ones are ready.
  const first = !body.querySelector('.sl-mix-bump');
  for (const s of list) {
    if (performance.now() - slice > SL_YIELD_MS) {
      if (first) body.innerHTML = slMixBar(`<span class="sl-mix-count">${rows.length} of ${list.length}</span>`);
      await new Promise(resolve => setTimeout(resolve, 0));
      if (job !== _slMixJob) return;
      slice = performance.now();
    }
    rows.push({ s, now: slNowFor(s) });
  }
  // The closes ahead of the strategies in the mix (two runs each, slAheadOf), a few at a time as above, so the markup
  // finds them made.
  const data = buildCustomData(), ranked = slRankedOf(rows, data);
  for (const r of ranked.length ? slMixOf(ranked).inMix : []) {
    if (performance.now() - slice > SL_YIELD_MS) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (job !== _slMixJob) return;
      slice = performance.now();
    }
    slAheadOf(r.s, r.now);
  }
  _slMixMade = { version: _slMixVersion, rows };
  slShowMix(body, slMixMarkup(rows, data));
}
// The bar's new markup, and its card's. A focused ⓘ or flag (a keyboard reader's, or a tapped one) is replaced by one
// that keeps the focus, so an open card stays open with the new figures and a closed one stays closed.
function slShowMix(body, { bar, card, bump, icon = '' }) {
  const focused = slMixIconOf(document.activeElement);
  _slMixCardHtml = card;
  _slMixReplacing = true;
  body.innerHTML = bar;
  document.getElementById('home-mix-info').innerHTML = icon;
  if (bump) slDrawMixChart(body, bump);
  const again = focused && document.getElementById('home-mix').querySelector(slMixOpenerSelector(focused));
  if (again) again.focus({ preventScroll: true });
  _slMixReplacing = false;
  slRefreshMixCard();
}
// The chart beside the head. The mix then asks for the least width the chart needs (BlendBumpChart needWidth) and the
// head beside it: a title line with less room puts it on a line of its own, where the chart has the header's width
// (the user, 2026-12-05, of a squeezed chart on a smaller screen: "these after hours and strategy blend can take the
// left space").
function slDrawMixChart(body, bump) {
  (_slMixBumpChart || (_slMixBumpChart = new BlendBumpChart())).container(body.querySelector('.sl-mix-bump')).room(slMixRoom).afterRender(slFitMixBox).data(bump).render();
}
// After each draw of the chart (a new bar or a resize): the mix asks for the least width the chart needs, with the head
// beside it. When that moves the mix (onto a line of its own, or back), the room has changed: the chart is drawn again
// for it, once.
let _slMixFitting = false;
function slFitMixBox(chart) {
  document.getElementById('home-mix').style.minWidth = slMixBeside() ? `${Math.ceil(slMixHeadRoom() + chart.needWidth())}px` : '';
  if (_slMixFitting || Math.abs(slMixRoom() - chart.svgWidth()) <= 1) return;
  _slMixFitting = true;
  chart.render();
  _slMixFitting = false;
}
// Everything that follows live prices and prints (js/init.js, each minute one moved): the open library's cards and
// the header's mix.
function refreshLiveMixes() {
  refreshLibraryNowLines();
  slUpdateMix();
  slEnsureBlend();
}
// The header's mix, first made once the page has drawn (js/init.js), and the Strategy blend entry's history when a
// copy of it is on the page.
const startHomeMix = () => { slUpdateMix(); slEnsureBlend(); };

// --- The Strategy blend entry's history ---------------------------------------------------------------------------
// Its code (CODE[132]) follows data.blend, the blend at every close of the data, which only this page can make: one
// run of each member over the whole data (the library's 1953 window, as the cards run it), each read into a track,
// then the blend at each close (js/strategy-blend.js). About three seconds on a desktop, so it goes a few strategies
// at a time (SL_YIELD_MS), with its count on the card, and is built when something needs it (slEnsureBlend) or when
// Reprocess is pressed on the card. A member that throws is left out and named on the card.
const BLEND_ENTRY_N = 132;
const SL_BLEND_STRETCH = 500;   // closes of the blend worked out between pauses
let _slBlendJob = null;    // the build under way: { done, total, promise }
let _slBlendError = null;   // why the last build failed, for the card
function buildBlendSeries() {
  if (_slBlendJob) return _slBlendJob.promise;
  const job = _slBlendJob = { done: 0, total: 0 };
  _slBlendError = null;
  job.promise = (async () => {
    // Every member of every set: the library's strategies (the Strategy, Bare and starred sets) and the 7-21 copies.
    const data = buildCustomData(), version = _customDataVersion, members = slBlendMembers(), copies = SL_BLEND_SETS.find(set => set.id === '721').members();
    const [si, ei] = slCodeSpan(data.dates, ...slWindowBounds('1953', data.dates));
    job.total = members.length + copies.length;
    slShowBlendStatus();
    let slice = performance.now();
    const pause = async () => {
      if (performance.now() - slice < SL_YIELD_MS) return;
      slShowBlendStatus();
      await new Promise(resolve => setTimeout(resolve, 0));
      slice = performance.now();
    };
    const strategies = [], leftOut = [];
    for (const s of members.concat(copies)) {
      await pause();
      try {
        const run = slRunCodeFull(strategyHasCode(s.n), data, si, ei);
        strategies.push({ n: s.n, name: s.name, track: blendTrack(slRunControls(run, data), run.params.cashRate || 0, data) });
      } catch (e) {
        console.warn('Strategy blend: #' + s.n + ' failed to run —', (e && e.message) || e);
        leftOut.push(s.name);
      }
      job.done++;
    }
    const library = strategies.filter(x => !is721BlendMember(x.name)), copyTracks = strategies.filter(x => is721BlendMember(x.name));
    const series = await slBlendFrom(library, data, pause);
    // The starred blend from the same runs, with the stars as they are now; their tracks are kept for the next star.
    const starredMembers = members.filter(s => slStars().has(s.n));
    const starredTracks = new Map(library.filter(x => slStars().has(x.n)).map(x => [x.n, x]));
    const starred = await slBlendFrom([...starredTracks.values()], data, pause);
    // The Bare strategies' blend and the 7-21 copies', from the same runs, by the same rule.
    const bareTracks = library.filter(x => isBareBlendMember(x.name));
    const bare = await slBlendFrom(bareTracks, data, pause);
    const c721 = await slBlendFrom(copyTracks, data, pause);
    const builtAt = Date.now();
    _blendBuilt = { series: Object.assign(series, { builtAt, leftOut: leftOut.filter(name => !is721BlendMember(name)),
      starred: Object.assign(starred, { builtAt, members: starredMembers.map(s => s.n), leftOut: leftOut.filter(name => starredMembers.some(s => s.name === name)) }),
      bare: Object.assign(bare, { builtAt, members: bareTracks.map(x => x.n), leftOut: leftOut.filter(isBareBlendMember) }),
      c721: Object.assign(c721, { builtAt, members: copyTracks.map(x => x.n), leftOut: leftOut.filter(is721BlendMember) }) }),
      version, data, span: [si, ei], starredTracks };
  })().catch((e) => { _slBlendError = (e && e.message) || String(e); console.error('Strategy blend: the history failed to build —', e); })
    .finally(() => {
      _slBlendJob = null;
      slBlendBuilt();
      slRefreshStarredBlend();   // a star changed while it built: nothing to do otherwise
    });
  return job.promise;
}
// The blend at every close from strategies' tracks (js/strategy-blend.js), SL_BLEND_STRETCH closes at a time with
// `pause()` between; null once `stale()` says a newer build took its place.
async function slBlendFrom(strategies, data, pause, stale = () => false) {
  const series = blendSeriesStart(strategies, data), fill = blendFiller(data.dates);
  for (let t = 0; t < series.length; t += SL_BLEND_STRETCH) {
    await pause();
    if (stale()) return null;
    fill(series, strategies, t, Math.min(t + SL_BLEND_STRETCH, series.length));
  }
  return series;
}

// --- The blend of the starred strategies --------------------------------------------------------------------------
// The user, 2026-12-02: "I want to have an option to blend starred strategies so make sure we also have that added
// into the platform". The Strategy blend's "Blend of" setting (CODE[132]) picks every strategy or only the starred
// ones; the starred blend is the same rule on the starred strategies' tracks alone (data.blend.starred). A build makes
// it from the runs it made. A star changed afterwards makes it again from the tracks the build kept, which are the
// starred ones only (every member's would be about 70 MB), with a run of each newly starred strategy on the data the
// build ran on, so it stands on the same prices as the rest of the history. The strategies that read the history run
// again (customBlendStamp takes its time).
const slStarredMembers = () => slBlendMembers().filter(s => slStars().has(s.n));
// Whether a starred blend was made for these members (its `members`: the numbers it took, in the library's order).
const slSameMembers = (series, members) => series.members.length === members.length && members.every((s, k) => series.members[k] === s.n);
let _slStarredJob = 0;
async function slRefreshStarredBlend() {
  const built = _blendBuilt;
  if (!built || _slBlendJob) return;   // a build under way makes it at its end, from the stars then
  const members = slStarredMembers();
  if (slSameMembers(built.series.starred, members)) return;
  const job = ++_slStarredJob, stale = () => job !== _slStarredJob || built !== _blendBuilt;
  let slice = performance.now();
  const pause = async () => {
    if (performance.now() - slice < SL_YIELD_MS) return;
    await new Promise(resolve => setTimeout(resolve, 0));
    slice = performance.now();
  };
  const tracks = built.starredTracks, leftOut = [];
  for (const s of members) {
    if (tracks.has(s.n)) continue;
    await pause();
    if (stale()) return;
    try {
      const run = slRunCodeFull(strategyHasCode(s.n), built.data, ...built.span);
      tracks.set(s.n, { n: s.n, name: s.name, track: blendTrack(slRunControls(run, built.data), run.params.cashRate || 0, built.data) });
    } catch (e) {
      console.warn('Strategy blend: #' + s.n + ' failed to run —', (e && e.message) || e);
      leftOut.push(s.name);
    }
  }
  for (const n of [...tracks.keys()]) if (!members.some(s => s.n === n)) tracks.delete(n);
  const starred = await slBlendFrom(members.filter(s => tracks.has(s.n)).map(s => tracks.get(s.n)), built.data, pause, stale);
  if (!starred || stale()) return;
  built.series.starred = Object.assign(starred, { builtAt: Date.now(), members: members.map(s => s.n), leftOut });
  rebuildCustomData();   // the worker's copy of the data has the starred blend before it
  slShowBlendStatus();
  // The chart again only for a strategy that reads the history (a copy of the Strategy blend): a star is no reason to redraw.
  if (typeof render === 'function' && savedConfigs.some(cfg => cfg.type === 'custom' && codeReadsBlend(cfg.code))) render();
}
// After a build: the data goes to the worker again with the history (js/saved-configs.js rebuildCustomData), the
// entry's card is made again from new runs, and the page runs the strategies that read it again (customBlendStamp).
function slBlendBuilt() {
  rebuildCustomData();
  if (SL_STATS) {
    SL_STATS.data = buildCustomData();   // the cards run on the data the stats were made with: the same prices, now with the history
    for (const kept of [SL_STATS.byN, SL_STATS.windows, SL_STATS.now]) delete kept[BLEND_ENTRY_N];
  }
  const card = document.querySelector(`#strategy-library-body [data-sl-now="${BLEND_ENTRY_N}"]`);
  if (card) {
    card.closest('.sl-card').outerHTML = buildStrategyCards(STRATEGY_LIBRARY.filter(s => s.n === BLEND_ENTRY_N));
    slFillPendingCards(document.getElementById('strategy-library-body'));   // its figures, from the new history
  }
  slShowBlendStatus();
  if (typeof render === 'function') render();
}
// Builds the history when something needs it and none covers the data: a strategy on the page that reads it (the
// header's eye, a copy from before the entry left the catalog, or one from a share link).
function slEnsureBlend() {
  if (_slBlendJob || typeof savedConfigs === 'undefined' || blendDataFor(buildCustomData().dates)) return;
  if (savedConfigs.some(cfg => cfg.type === 'custom' && codeReadsBlend(cfg.code))) buildBlendSeries();
}
// The card's line on its history: building (with the count), failed, not built, built for another day, or built (when,
// from how many strategies, to which close, whether prices moved since, and any that failed to run).
function slBlendStatusText() {
  if (_slBlendJob) return `Building its history: ${_slBlendJob.done} of ${_slBlendJob.total} strategies run…`;
  if (_slBlendError) return `Its history failed to build: ${_slBlendError}`;
  const built = _blendBuilt && _blendBuilt.series;
  if (!built) return 'Its history is not built yet.';
  const close = _miniCloseName(Date.parse(built.lastDate), false);
  if (!blendDataFor(buildCustomData().dates)) return `Built for ${close}; the data has moved on to another day. Reprocess builds it again.`;
  const time = new Date(built.builtAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const moved = _blendBuilt.version !== _customDataVersion ? ' Prices have moved since.' : '';
  const left = built.leftOut.length ? ` Failed to run: ${built.leftOut.join(', ')}.` : '';
  const starred = Object.keys(built.starred.names).length, bare = Object.keys(built.bare.names).length, c721 = Object.keys(built.c721.names).length;
  return `Built at ${time} from ${Object.keys(built.names).length} strategies (${starred} starred, ${bare} Bare) and ${c721} 7-21 copies, to ${close}.${moved}${left}`;
}
function slShowBlendStatus() {
  const text = slBlendStatusText();
  for (const el of document.querySelectorAll('[data-sl-blend-status]')) el.textContent = text;
  for (const el of document.querySelectorAll('[data-sl-reprocess]')) el.disabled = !!_slBlendJob;
}
// The blend entry's row under its card's head: the line on its history and the Reprocess button. '' for any other
// entry, so every other card's head stays as it was.
const slBlendRowHtml = (s) => s.blend
  ? `<div class="sl-blend-row"><span class="sl-blend-status" data-sl-blend-status>${esc(slBlendStatusText())}</span>`
    + `<button type="button" class="sl-add sl-reprocess" data-sl-reprocess data-ph-capture-attribute-action="library-blend-reprocess" title="Run every strategy in the library again and rebuild the blend’s history with the latest prices"${_slBlendJob ? ' disabled' : ''}>↻ Reprocess</button></div>`
  : '';

// Simulate ONE strategy and memoize it. Called per rendered card, so a page of
// 8 costs 8 strategies instead of all 39 — the sims are the expensive part.
// A card's figures, made in steps, one run each: a window of the card's eras or of its ⓘ, then its sparkline. Kept in
// st.byN. slStatsFor makes them at once; the cards on screen get theirs a step at a time (slFillPendingCards), so a
// search or a new page shows its cards at once and the page keeps answering while their figures fill in (the user,
// 2026-12-02: "when going in strategy library and start searching it freezes for a moment, fix it please": typing
// "ba" ran the eight new cards' runs at once, 1.8 s with the page frozen).
function* slStatsSteps(n) {
  const st = computeLibraryStats();
  if (!st || n in st.byN) return;
  const s = STRATEGY_LIBRARY.find(x => x.n === n);
  if (!s) return;
  const run = slRunner(st, s);
  if (!run) { st.byN[n] = null; return; }
  try {
    // The card's eras, and the two windows its ⓘ gives.
    const windows = STRATEGY_ERAS.filter(era => SL_ERA_BOUNDS[era.key]).concat(SL_FACT_WINDOWS);
    const metrics = {};
    for (const w of windows) {
      const m = slWindowMetric(st, s, w.key);
      if (m) metrics[w.key] = m;
      yield;
    }
    const sp = run(SL_SPARK_START, null);
    st.byN[n] = { metrics, curve: slCurveFromLog((Array.isArray(sp) ? sp : (sp && sp.points)) || [], st.quarters) };
  } catch (e) {
    console.warn('Strategy library: #' + n + ' failed to run —', (e && e.message) || e);
    st.byN[n] = { metrics: {}, curve: null };
  }
}
function slStatsFor(n) {
  const st = computeLibraryStats();
  if (!st) return null;
  const steps = slStatsSteps(n);
  while (!steps.next().done) { /* one run a step */ }
  return n in st.byN ? st.byN[n] : null;
}
// Whether a card's figures are made, so it can be drawn without a run.
const slStatsReady = (n) => { const st = computeLibraryStats(); return !!st && n in st.byN; };
// The cards drawn before their figures (data-sl-pending), in the order shown: each one's steps, a pause every
// SL_YIELD_MS, then the card made again with them. A newer call (a new search, page or order) takes over: the
// cards it finds pending are the ones left.
let _slFillJob = 0;
async function slFillPendingCards(body) {
  const job = ++_slFillJob;
  let slice = performance.now();
  const pause = async () => {
    if (performance.now() - slice < SL_YIELD_MS) return true;
    await new Promise(resolve => setTimeout(resolve, 0));
    slice = performance.now();
    return job === _slFillJob;
  };
  for (const card of [...body.querySelectorAll('.sl-cards [data-sl-pending]')]) {
    const n = +card.getAttribute('data-sl-pending');
    if (!(await pause())) return;
    for (const step of slStatsSteps(n)) if (!(await pause())) return;   // each step one run
    if (card.isConnected) card.outerHTML = buildStrategyCards(STRATEGY_LIBRARY.filter(s => s.n === n));
  }
}

// Drop the cache so the next open recomputes (data refresh, edited code).
function slInvalidateStats() { SL_STATS = null; _slComplexity = {}; _slComplexityTop = null; _strategyLibraryBuilt = false; _slPage = 1; }


// Four contiguous windows, cut at the two turning points that matter for a
// leveraged fund: the dot-com peak (the Nasdaq-100's close of 27 March 2000) and the GFC bottom (2009 Q1). So
// era 2 is peak-to-trough and era 3 is trough-to-now — the best and worst cases
// a 3× product can hand you, rather than an average that hides both.
//
// Every window reports the same metric — money-weighted CAGR — so the row reads
// consistently. The 2026 stub is under a year, so its annualised rate swings
// hard on small moves; that is what an annual rate means, and it matches what
// the app's own strategy pills show for the same span.
const STRATEGY_ERAS = [
  // Whole-span column first, then the breakdown. The four windows below start
  // at 1980, so without this the 1953-1980 stretch never showed up anywhere.
  { key: '1953', label: '1953–today', sub: 'full history' },
  { key: '1980', label: '1980–2000 peak', sub: 'run-up to the Nasdaq peak' },
  { key: '2000', label: '2000 peak–2009 Q1', sub: 'Nasdaq peak → GFC bottom' },
  { key: '2009', label: '2009 Q1–2025 Q4', sub: 'post-GFC bull' },
  { key: '2026', label: '2026–today', sub: 'year to date' },
];

// Adding a library strategy to the chart: renders the "+ Add" buttons and
// enables the #add-<n> deep-link. Flip to false to hide both again.
const SL_ADD_ENABLED = true;

// Which strategies have verified runnable custom-strategy code (window.STRATEGY_CODE).
function strategyHasCode(n) {
  return typeof window !== 'undefined' && window.STRATEGY_CODE && window.STRATEGY_CODE[n];
}

function fmtPct(v) {
  if (v == null || !isFinite(v)) return '—';
  return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
}

// What the ⓘ says of an entry's figures the catalog sorts by: its complexity, and its return over the
// windows with no column in the era table, with the trades since 2010. Kept off the card itself (the
// user, 2026-11-24: "put this inside info icon ... it should stay as clean as possible"). [] for an
// entry that cannot run.
function slFactLines(s, m) {
  const c = slComplexity(s);
  if (!c) return [];
  const returns = SL_FACT_WINDOWS.map((w) => {
    const cell = m && m[w.key];
    if (!cell) return w.label + ': —';
    return w.label + ': ' + fmtPct(cell.cagr) + w.unit + (w.trades && cell.trades !== null ? ', ' + cell.trades.toLocaleString('en-US') + ' trades' : '');
  });
  const since2010 = m && m['2010'];
  const perLines = SL_PER_COMPLEXITY.map(({ field, label }) => {
    const per = since2010 ? slPerComplexity(s, since2010[field]) : null;
    return `${label}: ${per === null ? '—' : fmtPerComplexity(per)}`;
  });
  return [`Complexity: ${slComplexityPct(s)}, from ${c.settings} ${c.settings === 1 ? 'setting' : 'settings'} in use (100% = ${slComplexityScale().top.name})`].concat(returns, perLines);
}

// One row per measure, one column per window, with a labelled first column.
// pending: the figures are still being made, so a missing one reads "…".
function eraTableHtml(m, pending = false) {
  const tipFor = (era, cell) => {
    if (!cell) return era.label + (era.sub ? ' · ' + era.sub : '');
    const kind = 'CAGR, money-weighted';
    return `${era.label}${era.sub ? ' · ' + era.sub : ''}\n${fmtPct(cell.cagr)} ${kind}\n−${Math.round(cell.dd)}% max drawdown in this period`;
  };
  // A date breaks only after its dash on a narrow card: "2000 peak–" over "2009 Q1", never "2009" over "Q1".
  const dateHtml = (label) => esc(label).replace(/ /g, '&nbsp;').replace(/–/g, '–<wbr>');
  const dateCells = STRATEGY_ERAS.map(era =>
    `<td title="${esc(tipFor(era, m && m[era.key]))}">${dateHtml(era.label)}</td>`).join('');
  const cagrCells = STRATEGY_ERAS.map(era => {
    const c = m && m[era.key];
    if (!c) return pending ? '<td class="sl-era-cagr sl-era-wait">…</td>' : '<td class="sl-era-na">—</td>';   // pending: a figure's own size, so the row keeps its height
    return `<td class="sl-era-cagr ${c.cagr >= 0 ? 'pos' : 'neg'}">${fmtPct(c.cagr)}</td>`;
  }).join('');
  const ddCells = STRATEGY_ERAS.map(era => {
    const c = m && m[era.key];
    // Past 90% the rounded figure hides the only thing that matters. −99.960%
    // and −100% are a survivable account and a wiped-out one, and both round to
    // "−100%", so keep three decimals up there and whole percent below.
    return c
      ? `<td class="sl-era-dd">−${c.dd > 90 ? c.dd.toFixed(3) : Math.round(c.dd)}%</td>`
      : `<td class="sl-era-dd">${pending ? '…' : '—'}</td>`;
  }).join('');
  return `<div class="sl-era-table-wrap"><table class="sl-era-table">
    <tr class="sl-row-date"><th scope="row">date</th>${dateCells}</tr>
    <tr class="sl-row-cagr"><th scope="row">cagr</th>${cagrCells}</tr>
    <tr class="sl-row-dd"><th scope="row">max drawdown</th>${ddCells}</tr>
  </table></div>`;
}

// Compact money: $10k, $257k, $22M, $1.3B, $6.5T, $24Q (quadrillion: the
// 1953 reconstruction carries some cards there from $10k; "$24384873B" did not read).
function fmtMoney(v) {
  if (!(v > 0)) return '—';
  if (v >= 1e15) return '$' + (v / 1e15).toFixed(v >= 1e16 ? 0 : 1) + 'Q';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(v >= 1e13 ? 0 : 1) + 'T';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(v >= 1e10 ? 0 : 1) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M';
  if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'k';
  return '$' + Math.round(v);
}

// Four evenly-spaced year labels under a sparkline, derived from the actual
// quarter grid so they track the data instead of being pinned to 1995–2025.
function slYearTicks() {
  const q = (SL_STATS && SL_STATS.quarters) || [];
  if (!q.length) return [];
  return [0, 1, 2, 3].map(i => q[Math.round((i / 3) * (q.length - 1))].key.slice(0, 4));
}

// Log-scaled SVG sparkline: SPY (muted) vs this strategy over the full computed
// span, with the start value (at the line's origin) and end values (at each
// line's tip) drawn inside the graph. SPY's end value carries its name, which is
// the chart's legend (the user, 2026-11-24: "remove legend, and instead display
// it in the chart (number and SPY)"); the other line is the card's strategy.
function sparklineHtml(n) {
  const st = slStatsFor(n);
  const curve = st && st.curve, spy = SL_STATS && SL_STATS.spy;
  if (!curve || !spy || !spy.length) return '<div class="sl-spark sl-spark-empty">no data series</div>';
  const W = 300, H = 120, PAD = 3;
  const both = curve.concat(spy).filter(v => v > 0);
  const lo = Math.log10(Math.min.apply(null, both)), hi = Math.log10(Math.max.apply(null, both));
  const span = (hi - lo) || 1, N = curve.length;
  const yAt = (v) => v > 0 ? H - PAD - ((Math.log10(v) - lo) / span) * (H - 2 * PAD) : H - PAD;
  const yPct = (v) => Math.max(6, Math.min(82, (yAt(v) / H) * 100)); // keep value labels clear of the year row
  const path = (arr) => arr.map((v, i) => {
    const x = PAD + (i / (N - 1)) * (W - 2 * PAD);
    return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + yAt(v).toFixed(1);
  }).join(' ');
  // Decade gridlines (powers of 10) make the log scale visible.
  let grid = '';
  for (let p = Math.ceil(lo); p <= Math.floor(hi); p++) {
    const y = yAt(Math.pow(10, p)).toFixed(1);
    grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" class="sl-grid"/>`;
  }
  const start = 10000; // lump-sum starter balance
  // The two end labels must not sit on each other: a label is about 11% of the
  // graph's height, so when the strategy and SPY end that close, the lower one
  // moves down (or the upper one up at the bottom edge).
  const GAP = 12;
  let yStrat = yPct(curve[N - 1]), ySpy = yPct(spy[spy.length - 1]);
  if (Math.abs(yStrat - ySpy) < GAP) {
    const upper = Math.min(yStrat, ySpy), lower = upper + GAP;
    if (lower <= 82) { if (yStrat <= ySpy) ySpy = lower; else yStrat = lower; }
    else { if (yStrat <= ySpy) yStrat = 82 - GAP; else ySpy = 82 - GAP; }
  }
  return `<div class="sl-spark" data-sl-n="${n}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Strategy vs SPY, log scale 1995–2025">
      ${grid}
      <path d="${path(spy)}" class="sl-spark-spy" fill="none"/>
      <path d="${path(curve)}" class="sl-spark-strat" fill="none"/>
    </svg>
    <span class="sl-logtag">log ⬍</span>
    <span class="sl-lbl sl-lbl-start" style="top:${yPct(start).toFixed(0)}%">${fmtMoney(start)}</span>
    <span class="sl-lbl sl-lbl-strat" style="top:${yStrat.toFixed(0)}%">${fmtMoney(curve[N - 1])}</span>
    <span class="sl-lbl sl-lbl-spy" style="top:${ySpy.toFixed(0)}%">SPY ${fmtMoney(spy[spy.length - 1])}</span>
    <span class="sl-years">${slYearTicks().map(y => `<b>${y}</b>`).join('')}</span>
    <span class="sl-cross"></span>
    <span class="sl-dot sl-dot-spy"></span>
    <span class="sl-dot sl-dot-strat"></span>
  </div>`;
}

// Turn a run-on rules string into one labelled clause per line. The source is
// written as "Signal: … . Enter: … . Freq: …", which reads as a wall of text in
// a tooltip; splitting on the "Label:" boundaries makes it scannable.
function slFormatRules(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  const re = /(^|[\s.;])([A-Z][A-Za-z0-9 +/&-]{0,20}):\s/g;
  const cuts = [];
  let m;
  while ((m = re.exec(t))) cuts.push({ at: m.index + m[1].length, label: m[2] });
  if (!cuts.length) return t;
  const rows = [];
  const lead = t.slice(0, cuts[0].at).trim().replace(/[.;]$/, '');
  if (lead) rows.push(lead);
  for (let i = 0; i < cuts.length; i++) {
    const from = cuts[i].at + cuts[i].label.length + 1;
    const to = i + 1 < cuts.length ? cuts[i + 1].at : t.length;
    const body = t.slice(from, to).trim().replace(/[.;]\s*$/, '');
    if (body) rows.push(cuts[i].label + ': ' + body);
  }
  return rows.join('\n');
}

// Full detail for a card's ⓘ: its text (slRefreshNowLines sets it again when the day's change moves), and below the
// same for the card's markup, where newlines become &#10; so the shared .info-icon[data-tip] tooltip
// (white-space: pre-line) renders them as breaks. The entry's research note (`reported`) stays in the catalog and
// out of the \u24d8: the user, 2026-11-29, picked "Take notes out of the \u24d8" when asked to make every tooltip easier to read.
function slInfoTipText(s, m) {
  const facts = slFactLines(s, m).concat(slDayTipLines(s));
  const parts = [s.name, ''].concat(facts.length ? facts.concat('') : [], slFormatRules(s.rules));
  if (s.needs) parts.push('', 'Needs data this app does not have: ' + s.needs);
  return parts.join('\n');
}
const slInfoTip = (s, m) => esc(slInfoTipText(s, m)).replace(/\n/g, '&#10;');

// ----- Stars: the strategies the user keeps to come back to -----
// The user (2026-11-28): "can we add a staring functionality, I want to star some strategies, they seem interesting
// and I want to come back to them at some time". A star on each card, and a "Starred" toggle beside the sort that
// shows only those. Kept in this browser by library number, so a renamed entry keeps its star. localStorage can be
// missing or throw (private mode): then nothing starts starred and a star lasts the visit.
const SL_STARS_KEY = 'tqqq_starred_strategies_v1';
let _slStars = null, _slStarredOnly = false;
function slStars() {
  if (_slStars) return _slStars;
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(SL_STARS_KEY)); } catch (e) {}
  _slStars = new Set(Array.isArray(kept) ? kept.filter(Number.isInteger) : []);
  return _slStars;
}
// A star button for entry n, the same on a library card (class sl-star) and in the strategy window of a copy taken
// from the library (class strategy-panel-star, js/saved-configs.js syncPanelStar; the user, the same day: "make sure
// starring can be done from sidebar too, and it's only visible for strategies that is derived from strategy list").
// Every one of them carries data-star-n, so a toggle anywhere shows on all of them.
const SL_STAR_STATE = { true: { glyph: '★', title: 'Starred. Click to unstar' }, false: { glyph: '☆', title: 'Star it for later' } };
function starButtonHtml(n, cls) {
  const on = slStars().has(n), state = SL_STAR_STATE[on];
  return `<button type="button" class="${cls}${on ? ' on' : ''}" data-star-n="${n}" aria-pressed="${on}" aria-label="Star" title="${state.title}">${state.glyph}</button>`;
}
const slStarHtml = (n) => starButtonHtml(n, 'sl-star');
// Whether a copy of library entry n gets a star in its window: the entry is on the catalog, where the starred list is.
const starableLibraryN = (n) => n != null && STRATEGY_LIBRARY.some(e => e.n === +n && !e.hidden);
// Another tab of the site may have changed the stars since this one read them, so a toggle starts from the stored list
// and a change made in another tab shows here at once (the user, 2026-12-02: a star in one tab overwrote the stars made
// in another, and that tab's next click wiped the second tab's).
function slReadStars() {
  _slStars = null;
  return slStars();
}
function slToggleStar(n) {
  const stars = slReadStars();
  if (stars.has(n)) stars.delete(n); else stars.add(n);
  try { localStorage.setItem(SL_STARS_KEY, JSON.stringify([...stars])); } catch (e) {}
  slShowStars();
  if (slBlendSet().id === 'starred') slUpdateMix();   // the header's starred blend, of the stars now
}
// Every star button, the library's count and its starred list when that is what it shows (a star taken off leaves it),
// and the Strategy blend of the starred strategies, as the stars stand.
function slShowStars() {
  const stars = slStars();
  document.querySelectorAll('[data-star-n]').forEach(button => {
    const on = stars.has(+button.getAttribute('data-star-n')), state = SL_STAR_STATE[on];
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
    button.title = state.title;
    button.textContent = state.glyph;
  });
  const body = document.getElementById('strategy-library-body');
  if (_strategyLibraryBuilt && body) {
    slUpdateStarredToggle(body);
    if (_slStarredOnly) renderLibraryPage(body);
  }
  slRefreshStarredBlend();
}
// A star changed in another tab (a null key: that tab cleared the storage). js/init.js listens for it, as
// js/saved-configs.js does for the saved strategies.
function slStarsChangedElsewhere(e) {
  if (e.key !== SL_STARS_KEY && e.key !== null) return;
  slReadStars();
  slShowStars();
}
// The toggle's count: the starred strategies the catalog shows (a hidden entry keeps its star but is off the catalog).
const slStarredShownCount = () => STRATEGY_LIBRARY.filter(s => !s.hidden && slStars().has(s.n)).length;
function slUpdateStarredToggle(body) {
  const button = body.querySelector('#sl-starred');
  button.classList.toggle('on', _slStarredOnly);
  button.setAttribute('aria-pressed', String(_slStarredOnly));
  button.querySelector('.sl-starred-count').textContent = slStarredShownCount();
}

// Whether entry n is on the home page already (the user, 2026-11-30: "have an indicator whether strategies from library
// are already tryed and is in home page"): its copies among the saved strategies, by the entry number a copy carries
// (libraryEntryNumber, js/saved-configs.js; a copy the user edited still counts). The mark names them on hover and says
// which are hidden on the chart; with two or more it gives the count. '' with none.
const slHomeCopies = (n) => savedConfigs.filter(cfg => libraryEntryNumber(cfg) === n);
function slHomeHtml(n) {
  const copies = slHomeCopies(n);
  if (!copies.length) return '';
  const names = copies.map(cfg => `“${cfg.name}”${cfg.hidden ? ' (hidden on the chart)' : ''}`);
  // Under 780px the words go and the ✓ stays (styles.css), as the Starred button's word does, so the name keeps its room.
  return `<span class="sl-home" title="${esc(`On the home page as ${slAndList(names)}`)}"><span aria-hidden="true">✓</span><span class="sl-home-word"> On home${copies.length > 1 ? ` ×${copies.length}` : ''}</span></span>`;
}
// The marks again at a reopen of the library: its cards are built once and kept, and a copy may have been added (Try
// closes the library) or deleted since.
function slRefreshHomeMarks(body) {
  for (const el of body.querySelectorAll('[data-sl-home]')) el.innerHTML = slHomeHtml(+el.getAttribute('data-sl-home'));
}

function buildStrategyCards(list) {
  return (list || STRATEGY_LIBRARY).map(s => {
    // Hand-picked entries have no published write-up behind them, so they carry
    // no `src` — render the title as plain text rather than a link to nowhere.
    const link = STRATEGY_SRC_LINKS[s.src];
    const has = strategyRunnable(s);
    const pending = has && !slStatsReady(s.n);   // its figures come a step at a time (slFillPendingCards)
    const st = pending ? null : slStatsFor(s.n);
    const m = st && st.metrics;
    let add = '';
    if (has && SL_ADD_ENABLED) add = `<button type="button" class="sl-add" data-sl-add="${s.n}"><span class="sl-add-ico" aria-hidden="true">▸</span> Try</button>`;
    else if (!has && s.needs) add = `<span class="sl-add-na" title="Needs data this app does not have">needs ${esc(s.needs)}</span>`;
    else if (!has) add = `<span class="sl-add-na">soon</span>`;
    const eras = eraTableHtml(m, pending);
    // data-sl-search: everything the search box matches against.
    const hay = esc([s.name, s.tag, s.needs, s.rules].filter(Boolean).join(' ').toLowerCase());
    // The Strategy blend's card stands apart (the user, 2026-12-01: "make sure it's easily distinguishable from
    // others"): its own frame and tint (.sl-card-blend) and a label over its name.
    return `<div class="sl-card${has ? '' : ' sl-card-off'}${s.blend ? ' sl-card-blend' : ''}" data-sl-search="${hay}"${pending ? ` data-sl-pending="${s.n}"` : ''}>
      <div class="sl-card-head">
        <div class="sl-card-title">
          ${s.blend ? '<span class="sl-blend-kicker">Blend of all strategies</span>' : ''}
          ${link
            ? `<a class="sl-card-name" href="${link}" target="_blank" rel="noopener" title="${esc(s.rules)}">${esc(s.name)}</a>`
            : `<span class="sl-card-name" title="${esc(s.rules)}">${esc(s.name)}</span>`}
          <div class="sl-card-now" data-sl-now="${s.n}">${slNowHtml(s)}</div>
        </div>
        <span class="sl-home-slot" data-sl-home="${s.n}">${slHomeHtml(s.n)}</span>
        ${slStarHtml(s.n)}
        ${add}
        <span class="info-icon sl-info" tabindex="0" data-tip-wide data-tip="${slInfoTip(s, m)}">\u24d8</span>
      </div>
      ${slBlendRowHtml(s)}
      ${pending ? '<div class="sl-spark sl-spark-pending">Running…</div>' : has ? sparklineHtml(s.n) : '<div class="sl-spark sl-spark-empty">no data series</div>'}
      ${eras}
    </div>`;
  }).join('');
}

// The strategy a runnable library entry runs as: a preset becomes a NATIVE
// 9sig/SMA config (real engine, real sidebar knobs, shareable); everything
// else a custom config carrying its code. The fields a saved copy
// (addStrategyFromLibrary) and the account's day-change run
// (js/saved-configs.js's txFollowMove) share.
function libraryEntryConfig(entry) {
  return entry.preset
    ? { type: entry.preset.type, name: entry.name, params: Object.assign({}, entry.preset.params) }
    : { type: 'custom', name: entry.name, params: {}, code: strategyHasCode(entry.n) };
}

// A saved copy of a library entry, not yet on the page: its strategy (libraryEntryConfig), an id, a name no other
// line has (`name`, the entry's by default), its rules, the next line colour, shown.
function libraryCopyConfig(entry, name = entry.name) {
  const cfg = {
    ...libraryEntryConfig(entry),
    id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: (typeof uniqueName === 'function') ? uniqueName(name) : name,
    desc: entry.rules,
    color: (typeof nextConfigColor === 'function') ? nextConfigColor() : '#e879f9',
    hidden: false,
  };
  // Where the copy came from: a code copy's refresh to the current library
  // code (refreshLibraryCopies in js/saved-configs.js) and a preset copy's
  // Reset to default (strategyDefaultParams) both look it up.
  cfg.libraryN = entry.n;
  if (!entry.preset) {
    // What its code looked like then, so a later load can refresh it unless
    // it was edited.
    cfg.libraryFingerprint = codeFingerprint(strategyHasCode(entry.n));
    cfg.libraryDescFingerprint = codeFingerprint(entry.rules || '');
  }
  return cfg;
}

// Add a library strategy to the chart as a real custom strategy (type:'custom',
// carrying the verified code). Reuses the existing custom-strategy engine — the
// line computes in the worker exactly like a user-pasted custom strategy.
function addStrategyFromLibrary(n) {
  if (!SL_ADD_ENABLED) return; // disabled for now
  const entry = STRATEGY_LIBRARY.find(s => s.n === n);
  const code = strategyHasCode(n);
  if (!entry || (!code && !entry.preset)) return;
  if (typeof savedConfigs === 'undefined' || typeof persistSavedConfigs !== 'function') return;
  const cfg = libraryCopyConfig(entry);
  savedConfigs.push(cfg);
  // Push a preset's values INTO the sidebar controls before it becomes the
  // edited config — otherwise the sidebar's current values sync back over
  // cfg.params and the strategy silently reverts to defaults.
  if (entry.preset && typeof applyParams === 'function') applyParams(cfg.type, cfg.params);
  // Marked as editing so the new line renders emphasized (bold, others dimmed)
  // — the spotlight the user expects right after Try. A click on the page
  // background dismisses it (see the document click handler in js/chart.js).
  window._editingConfigId = cfg.id;
  persistSavedConfigs();
  if (typeof renderSavedConfigPills === 'function') renderSavedConfigPills();
  if (typeof render === 'function') render();
  closeStrategyLibrary();                // ensure the new line is visible
  if (typeof flashSaveSuccess === 'function') flashSaveSuccess(cfg.id);
}

let _strategyLibraryBuilt = false;
const SL_PAGE_SIZE = 8;   // cards per page — each one costs a full set of sims
let _slPage = 1, _slQuery = '';

// ---- Sort (the user, 2026-11-24: "include ability to sort based on name, difficulty
// 2010-today return, last year return, all time return", "ascending and descending both"; 2026-12-03: "can sorting have
// it's own settings pannel, otherwise it gets exponentially limited and many, use it logically and with words like in
// other cases") ----
// A sentence in its own panel, its parts dropdowns: "Sort by [Return] over [2010–today], [per complexity], [highest
// first]." A measure read off a run (`windowed`) takes a period and can be divided by complexity; a new measure starts
// in its own first direction. The trades are a strategy's own (customRowTraded), a drawdown sort starts with the
// smallest fall, and "per complexity" divides the figure by the Complexity % (slPerComplexity).
const SL_SORT_MEASURES = [
  { key: 'library', label: 'Library order', first: 'asc', dirs: { asc: 'as listed', desc: 'reversed' } },
  { key: 'name', label: 'Name', first: 'asc', dirs: { asc: 'A to Z', desc: 'Z to A' } },
  { key: 'complexity', label: 'Complexity', first: 'asc' },
  { key: 'cagr', label: 'Return', first: 'desc', windowed: true },
  { key: 'dd', label: 'Drawdown', first: 'asc', windowed: true },
  { key: 'trades', label: 'Trades', first: 'asc', windowed: true },
];
const SL_SORT_WINDOWS = [
  { key: '2010', label: '2010–today' },
  { key: SL_YEAR_TO_DATE, label: 'this year' },
  { key: '1953', label: 'all time' },
];
const SL_SORT_PER = [{ value: false, label: 'as it is' }, { value: true, label: 'per complexity' }];
const SL_SORT_DIRS = { asc: 'lowest first', desc: 'highest first' };
const SL_YIELD_MS = 25;   // a return sort's runs pause this often, so its count shows and the window responds
const slSortMeasure = (key) => SL_SORT_MEASURES.find(m => m.key === key);
// A sort as it is asked for: a measure that is not read off a run has no period and no "per complexity".
const slSortOf = (measure, window, per) => { const m = slSortMeasure(measure); return { measure, window: m.windowed ? window : null, per: m.windowed ? per : false }; };
// The sort is kept in this browser, so a reload opens the library in the order it was left in (the user, 2026-12-14:
// "make sure sort order is retained between refrshes"): the measure, the direction, and the period and "per
// complexity" last picked. A kept sort this version cannot read whole (a measure or a period it does not have) is
// dropped, and the library opens in its own order. Storage can be missing or throw (private mode): then the sort
// lasts the visit.
const SL_SORT_KEY = 'tqqq_library_sort_v1';
const SL_SORT_START = { measure: 'library', dir: 'asc', window: '2010', per: false };
function slKeptSort() {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(SL_SORT_KEY)); } catch (e) {}
  const whole = kept && slSortMeasure(kept.measure) && kept.dir in SL_SORT_DIRS && SL_SORT_WINDOWS.some(w => w.key === kept.window) && typeof kept.per === 'boolean';
  return whole ? kept : SL_SORT_START;
}
function slKeepSort() {
  try { localStorage.setItem(SL_SORT_KEY, JSON.stringify({ measure: _slSort.measure, dir: _slSortDir, window: _slSortWindow, per: _slSortPer })); } catch (e) {}
}
const _slSortKept = slKeptSort();
let _slSortWindow = _slSortKept.window, _slSortPer = _slSortKept.per;   // the period and "per complexity" kept while a measure without them is picked
// The picked sort: { measure, window (a windowed measure's period, else null), per }, and its direction.
let _slSort = slSortOf(_slSortKept.measure, _slSortWindow, _slSortPer), _slSortDir = _slSortKept.dir;
let _slSortJob = 0;       // the latest sort asked for: runs made for an earlier one stop
const slSortDirWords = (measure) => slSortMeasure(measure).dirs || SL_SORT_DIRS;
// The sort as words: "Return, 2010–today, per complexity, highest first".
function slSortSummary() {
  const m = slSortMeasure(_slSort.measure), parts = [m.label];
  if (m.windowed) parts.push(SL_SORT_WINDOWS.find(w => w.key === _slSort.window).label);
  if (m.windowed && _slSort.per) parts.push('per complexity');
  return parts.concat(slSortDirWords(_slSort.measure)[_slSortDir]).join(', ');
}

// An entry's window for a sort (slWindowMetric), or null where it has none. A run that throws is said
// in the console and kept as none, so the entry sorts last and is not run again.
function slSortWindow(st, s, key) {
  try {
    return slWindowMetric(st, s, key);
  } catch (e) {
    console.warn('Strategy library: #' + s.n + ' failed to run —', (e && e.message) || e);
    return ((st.windows[s.n] || (st.windows[s.n] = {}))[key] = null);
  }
}
// What a sort orders an entry by; null for an entry it has nothing for.
function slSortValue(st, s, sort) {
  if (sort.measure === 'library') return STRATEGY_LIBRARY.indexOf(s);
  if (sort.measure === 'name') return s.name.toLowerCase();
  if (sort.measure === 'complexity') { const c = slComplexity(s); return c ? c.points : null; }
  const m = strategyRunnable(s) ? slSortWindow(st, s, sort.window) : null;
  if (!m || m[sort.measure] == null) return null;
  return sort.per ? slPerComplexity(s, m[sort.measure]) : m[sort.measure];
}
// The list in the picked order. Entries the sort has nothing for come last in either direction;
// equal ones keep the library's order.
// The Strategy blend comes first in every order and direction (the user, 2026-12-01: "make sure blend always appears
// first"), while a search or the starred view keeps it in the list.
function slSorted(list) {
  const st = computeLibraryStats(), sign = _slSortDir === 'asc' ? 1 : -1;
  const rows = list.filter(s => !s.blend).map(s => ({ s, value: slSortValue(st, s, _slSort) }));
  const ordered = d3.sort(rows.filter(r => r.value !== null), (a, b) => sign * d3.ascending(a.value, b.value));
  return list.filter(s => s.blend).concat(ordered.concat(rows.filter(r => r.value === null)).map(r => r.s));
}
// The entries of a list whose window the picked sort still has to run: the Strategy blend's never, as it comes first
// in every order (slSorted).
function slSortRunsMissing(list) {
  const st = computeLibraryStats();
  if (!_slSort.window || !st) return [];
  return list.filter(s => !s.blend && strategyRunnable(s) && !(st.windows[s.n] && _slSort.window in st.windows[s.n]));
}
// Makes those runs, pausing every SL_YIELD_MS with the count beside the sort. Resolves to false when
// another sort was picked meanwhile.
async function slRunForSort(body, missing) {
  const st = computeLibraryStats(), job = ++_slSortJob, sort = _slSort, status = body.querySelector('.sl-sort-status');
  let lastYield = performance.now();
  for (let k = 0; k < missing.length && job === _slSortJob; k++) {
    slSortWindow(st, missing[k], sort.window);
    if (performance.now() - lastYield > SL_YIELD_MS) {
      status.textContent = `${k + 1} / ${missing.length}`;
      status.hidden = false;
      await new Promise(r => setTimeout(r, 0));
      lastYield = performance.now();
    }
  }
  if (job === _slSortJob) status.hidden = true;
  return job === _slSortJob;
}

function buildStrategyLibrary() {
  if (_strategyLibraryBuilt) return;
  const body = document.getElementById('strategy-library-body');
  if (!body) return;
  computeLibraryStats();   // quarter grid + SPY baseline only; sims are per-card
  body.innerHTML = `
    <div class="sl-sticky-head">
      <div class="sl-tools">
        <input id="sl-search" class="sl-search" type="search" autocomplete="off" spellcheck="false"
               placeholder="Search strategies — name, tag, or rule text…" aria-label="Search strategies">
        <button type="button" id="sl-sort-btn" class="sl-sort-btn" aria-expanded="false" aria-controls="sl-sort-panel"><span class="sl-sort-word">Sort: </span><span class="sl-sort-summary"></span> <span class="sl-sort-caret" aria-hidden="true">▾</span></button>
        <button type="button" id="sl-starred" class="sl-starred-btn" aria-pressed="false" title="Show only starred strategies" aria-label="Show only starred strategies">★ <span class="sl-starred-word">Starred </span><span class="sl-starred-count"></span></button>
        <button type="button" id="sl-blend" class="sl-blend-btn" aria-pressed="false" title="Show the strategy blend in the header" aria-label="Show the strategy blend in the header" data-ph-capture-attribute-action="library-blend-switch">Blend</button>
        <span class="sl-sort-status" hidden></span>
      </div>
      <div id="sl-sort-panel" class="sl-sort-panel" hidden></div>
    </div>
    <div class="sl-noresults" hidden></div>
    <div class="sl-cards"></div>`;
  body.onclick = (e) => {
    const add = e.target.closest('[data-sl-add]');
    if (add) addStrategyFromLibrary(+add.getAttribute('data-sl-add'));
    const star = e.target.closest('[data-star-n]');
    if (star) slToggleStar(+star.getAttribute('data-star-n'));
    if (e.target.closest('[data-sl-reprocess]')) buildBlendSeries();
  };
  body.querySelector('#sl-starred').addEventListener('click', () => {
    _slStarredOnly = !_slStarredOnly;
    _slPage = 1;
    slUpdateStarredToggle(body);
    renderLibraryPage(body);
  });
  slUpdateStarredToggle(body);
  const blend = body.querySelector('#sl-blend');
  const markBlend = () => { blend.classList.toggle('on', slMixShown()); blend.setAttribute('aria-pressed', String(slMixShown())); };
  blend.addEventListener('click', () => { slSetMixShown(!slMixShown()); markBlend(); });
  markBlend();
  // The page buttons sit in the window's title bar (index.html), outside the body.
  document.getElementById('sl-pager').onclick = (e) => {
    const pg = e.target.closest('[data-sl-page]');
    if (pg) { _slPage = +pg.getAttribute('data-sl-page'); renderLibraryPage(body); }
  };
  setupSparkTooltip(body);
  setupLibrarySearch(body);
  setupLibrarySort(body);
  renderLibraryPage(body);
  _strategyLibraryBuilt = true;
}

// The sort's button and its panel: the button names the sort and opens or shuts the panel (Escape shuts it too); the
// panel's sentence is rebuilt at each pick, a windowed measure's period and "per complexity" showing only where they
// apply. A pick goes to the first page.
function setupLibrarySort(body) {
  const button = body.querySelector('#sl-sort-btn'), panel = body.querySelector('#sl-sort-panel');
  const NAMES = { measure: 'Sort by', window: 'Over', per: 'As it is or per complexity', dir: 'Order' };
  const select = (name, options, picked) => `<select class="inline-select" data-sl-sort="${name}" aria-label="${NAMES[name]}">${options.map(o =>
    `<option value="${esc(String(o.value))}"${String(o.value) === String(picked) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  const show = () => {
    const m = slSortMeasure(_slSort.measure), dirs = slSortDirWords(_slSort.measure);
    panel.innerHTML = '<p class="sl-sort-line">Sort by '
      + select('measure', SL_SORT_MEASURES.map(x => ({ value: x.key, label: x.label })), _slSort.measure)
      + (m.windowed ? ' over ' + select('window', SL_SORT_WINDOWS.map(w => ({ value: w.key, label: w.label })), _slSort.window)
        + ', ' + select('per', SL_SORT_PER, _slSort.per) : '')
      + ', ' + select('dir', [m.first, m.first === 'asc' ? 'desc' : 'asc'].map(d => ({ value: d, label: dirs[d] })), _slSortDir) + '.</p>';
    body.querySelector('.sl-sort-summary').textContent = slSortSummary();
    button.title = 'Sort by ' + slSortSummary();
  };
  const open = (on) => { panel.hidden = !on; button.setAttribute('aria-expanded', String(on)); button.classList.toggle('on', on); };
  panel.addEventListener('change', (e) => {
    const part = e.target.getAttribute('data-sl-sort'), value = e.target.value;
    if (part === 'measure') {
      _slSort = slSortOf(value, _slSortWindow, _slSortPer);
      _slSortDir = slSortMeasure(value).first;
    } else if (part === 'window') { _slSortWindow = value; _slSort = { ..._slSort, window: value }; }
    else if (part === 'per') { _slSortPer = value === 'true'; _slSort = { ..._slSort, per: _slSortPer }; }
    else if (part === 'dir') _slSortDir = value;
    slKeepSort();
    show();
    _slPage = 1;
    renderLibraryPage(body);
    const again = panel.querySelector(`[data-sl-sort="${part}"]`);
    if (again) again.focus();
  });
  button.addEventListener('click', () => open(panel.hidden));
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); open(false); button.focus(); } });
  show();
}

// Entries matching the current query, and only the starred ones while that toggle is on. Text-only, so filtering
// costs no sims.
function slFilteredEntries() {
  const terms = (_slQuery || '').toLowerCase().split(/\s+/).filter(Boolean);
  const shown = STRATEGY_LIBRARY.filter(s => !s.hidden && (!_slStarredOnly || slStars().has(s.n)));   // hidden entries stay in the list for lookups by number, off the catalog
  if (!terms.length) return shown;
  return shown.filter(s => {
    const hay = [s.name, s.tag, s.needs, s.rules].filter(Boolean).join(' ').toLowerCase();
    return terms.every(t => hay.includes(t));
  });
}

// Render just the current page of the matching entries, in the picked order. Each card pulls its
// own stats, so only the strategies actually on screen get simulated; a return sort first makes
// the runs it still lacks (slRunForSort), and the page shows once they are in.
function renderLibraryPage(body) {
  body = body || document.getElementById('strategy-library-body');
  if (!body) return;
  const list = slFilteredEntries(), missing = slSortRunsMissing(list);
  if (!missing.length) { slShowPage(body, slSorted(list)); return; }
  slRunForSort(body, missing).then((done) => { if (done) slShowPage(body, slSorted(list)); });
}
function slShowPage(body, list) {
  const pages = Math.max(1, Math.ceil(list.length / SL_PAGE_SIZE));
  if (_slPage > pages) _slPage = pages;
  if (_slPage < 1) _slPage = 1;
  const from = (_slPage - 1) * SL_PAGE_SIZE;
  const slice = list.slice(from, from + SL_PAGE_SIZE);
  const cards = body.querySelector('.sl-cards');
  const empty = body.querySelector('.sl-noresults');
  const pager = document.getElementById('sl-pager');
  if (cards) { cards.innerHTML = buildStrategyCards(slice); slFillPendingCards(body); }
  if (empty) {
    empty.hidden = list.length > 0;
    empty.textContent = _slStarredOnly && !slStarredShownCount() ? 'No starred strategies yet. Tap ☆ on a card to star it.' : 'No strategy matches that.';
  }
  if (pager) pager.innerHTML = slPagerHtml(list.length, pages);
  // A new page, search or order is read from its top. (Scrolling the cards "into view" put their first
  // row under the pinned head: the body is the scroll area and the head sticks to its top.)
  body.scrollTop = 0;
}

function slPagerHtml(total, pages) {
  if (!total) return '';
  const btn = (page, label, disabled, current) =>
    `<button type="button" class="sl-page${current ? ' on' : ''}" data-sl-page="${page}"${disabled ? ' disabled' : ''}>${label}</button>`;
  let nums = '';
  for (let i = 1; i <= pages; i++) nums += btn(i, i, false, i === _slPage);
  return `<span class="sl-page-btns">
      ${btn(_slPage - 1, '‹', _slPage <= 1, false)}${nums}${btn(_slPage + 1, '›', _slPage >= pages, false)}
    </span>`;
}

function setupLibrarySearch(body) {
  const input = body.querySelector('#sl-search');
  if (!input) return;
  const apply = () => { _slQuery = input.value; _slPage = 1; renderLibraryPage(body); };
  input.addEventListener('input', apply);
  // Esc clears rather than closing the modal out from under a half-typed query.
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) { e.stopPropagation(); input.value = ''; apply(); }
  });
}

// Hover tooltip over any sparkline: shows the year + strategy $ + SPY $ at the
// hovered point, plus a vertical crosshair.
function setupSparkTooltip(body) {
  let tip = document.getElementById('sl-tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'sl-tooltip';
    tip.className = 'sl-tooltip';
    tip.hidden = true;
    document.body.appendChild(tip);
  }
  const W = 300, H = 120, PAD = 3;
  let active = null;
  const hideMarks = (spark) => {
    if (!spark) return;
    spark.querySelectorAll('.sl-cross, .sl-dot').forEach(el => el.style.display = 'none');
  };
  body.addEventListener('mousemove', (e) => {
    const spark = e.target.closest('.sl-spark[data-sl-n]');
    if (!spark) { tip.hidden = true; hideMarks(active); active = null; return; }
    if (active && active !== spark) hideMarks(active);
    active = spark;
    const n = spark.getAttribute('data-sl-n');
    const stt = slStatsFor(+n);
    const curve = stt && stt.curve, spy = SL_STATS && SL_STATS.spy;
    const ds = (SL_STATS ? SL_STATS.quarters : []).map(q => q.key);
    if (!curve || !spy) { tip.hidden = true; return; }
    const rect = spark.getBoundingClientRect();
    const N = curve.length;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(frac * (N - 1));
    // Recompute the per-card log scale to place the marker exactly on the lines.
    const both = curve.concat(spy).filter(v => v > 0);
    const lo = Math.log10(Math.min.apply(null, both)), hi = Math.log10(Math.max.apply(null, both));
    const span = (hi - lo) || 1;
    const xView = PAD + (idx / (N - 1)) * (W - 2 * PAD);
    const xPx = (xView / W) * rect.width;
    const yPxOf = (v) => v > 0 ? ((H - PAD - ((Math.log10(v) - lo) / span) * (H - 2 * PAD)) / H) * rect.height : rect.height;
    const cross = spark.querySelector('.sl-cross');
    const dS = spark.querySelector('.sl-dot-strat'), dY = spark.querySelector('.sl-dot-spy');
    if (cross) { cross.style.left = xPx + 'px'; cross.style.display = 'block'; }
    if (dS) { dS.style.left = xPx + 'px'; dS.style.top = yPxOf(curve[idx]) + 'px'; dS.style.display = 'block'; }
    if (dY) { dY.style.left = xPx + 'px'; dY.style.top = yPxOf(spy[idx]) + 'px'; dY.style.display = 'block'; }
    const yr = (ds[idx] || '').replace('-', '·');
    const sv = curve[idx], pv = spy[idx], mx = Math.max(sv, pv, 1);
    const ws = Math.max(2, (sv / mx) * 100).toFixed(1), wp = Math.max(2, (pv / mx) * 100).toFixed(1);
    tip.innerHTML = `<div class="sl-tt-yr">${yr}<span class="sl-tt-mult">${pv > 0 ? (sv / pv).toFixed(sv / pv >= 10 ? 0 : 1) + '×' : ''}</span></div>
      <div class="sl-tt-row"><span class="sl-tt-track"><i class="sl-tt-fill-strat" style="width:${ws}%"></i></span><span class="sl-tt-strat">${fmtMoney(sv)}</span></div>
      <div class="sl-tt-row"><span class="sl-tt-track"><i class="sl-tt-fill-spy" style="width:${wp}%"></i></span><span class="sl-tt-spy">SPY ${fmtMoney(pv)}</span></div>`;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    let left = e.clientX + 12;
    if (left + tw > window.innerWidth - 8) left = e.clientX - tw - 12;
    tip.style.left = left + 'px';
    tip.style.top = (e.clientY - 34) + 'px';
  });
  body.addEventListener('mouseleave', () => { tip.hidden = true; hideMarks(active); active = null; });
}

// The first open builds the catalog and runs the backtests of its first page, about two seconds on a desktop with
// the page frozen meanwhile. So the backdrop and a loader show at once, and the window opens once its cards are in
// (the user, 2026-11-28: "when clicking on strategies, display loader before modal actually opens"). The spinner is
// a CSS rotation, which keeps turning while the build holds the page. Later opens are built already.
function openStrategyLibrary() {
  const modal = document.getElementById('strategy-library-modal');
  if (!modal) return;
  modal.removeAttribute('hidden');
  document.body.classList.add('modal-open');
  if (_strategyLibraryBuilt) {
    slRefreshHomeMarks(document.getElementById('strategy-library-body'));
    // Built before: its cards' lines follow a live price or an extended-hours print that came since, once the library
    // is on screen.
    requestAnimationFrame(() => setTimeout(() => { refreshLibraryNowLines(); slEnsureBlend(); }, 0));
    return;
  }
  const loader = modal.querySelector('.sl-loading');
  modal.classList.add('is-loading');
  loader.hidden = false;
  // The frame callback runs before the browser paints, the timeout after it: the loader is on screen before the build.
  requestAnimationFrame(() => setTimeout(() => {
    try { buildStrategyLibrary(); }
    finally { modal.classList.remove('is-loading'); loader.hidden = true; }
    slEnsureBlend();   // the Strategy blend card's history, built a few strategies at a time once the window is up
  }, 0));
}
function closeStrategyLibrary() {
  const modal = document.getElementById('strategy-library-modal');
  if (!modal) return;
  modal.setAttribute('hidden', '');
  document.body.classList.remove('modal-open');
}
function toggleStrategyLibrary() {
  const modal = document.getElementById('strategy-library-modal');
  if (!modal) return;
  if (modal.hasAttribute('hidden')) openStrategyLibrary(); else closeStrategyLibrary();
}

// Close on Escape (matches the analytics modal's affordances).
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('strategy-library-modal');
    if (modal && !modal.hasAttribute('hidden')) toggleStrategyLibrary();
  }
});

// Deep-links: #library opens the catalog; #add-<n> drops strategy n straight
// onto the chart (shareable "try this strategy" link).
if (typeof window !== 'undefined' && window.location) {
  const hash = window.location.hash;
  if (hash === '#library') {
    document.addEventListener('DOMContentLoaded', () => toggleStrategyLibrary());
  } else if (/^#add-\d+$/.test(hash)) {
    const n = +hash.slice(5);
    // Wait for the app's async price data to finish loading before adding, so
    // the custom worker computes against a populated dataset.
    const tryAdd = () => {
      if (typeof daily !== 'undefined' && daily && daily.length) addStrategyFromLibrary(n);
      else setTimeout(tryAdd, 200);
    };
    document.addEventListener('DOMContentLoaded', () => setTimeout(tryAdd, 200));
  }
}
