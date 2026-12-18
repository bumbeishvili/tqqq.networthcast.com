// Custom-strategy code for the Strategy Library. Each value is a pure object
// literal per the app's custom-strategy contract: { name, params, run(data, p) }.
// Self-contained (the sandbox worker evals each in isolation — no shared helpers).
// Verified over 1990–2025 / 2000–2008 / 2010–2025 via scratchpad/verify3.js.
//
// Browser: exposes window.STRATEGY_CODE. Node: module.exports (for the backtest).
const CODE = {};

// The day number of a date written YYYY-MM-DD, as source: the days since 1970-01-01, the number
// Date.parse(date) / 86400000 gives, worked out from the digits (the year taken from March, so a leap day is
// its last day). A rule asks a date's weekday or week at thousands of closes a run, and reading the text as a
// date each time was up to four fifths of a run (#116 Bare Strong Friday, measured 13 December 2026).
// A weekday is ((dayNumber + 4) % 7 + 7) % 7, Sunday 0: 1970-01-01 was a Thursday. A week from Monday is
// Math.floor((dayNumber + 3) / 7). tests/library-day-number.cjs holds it to Date.parse on every day of 1900-2100.
const DAY_NUMBER_FN = `(iso) => {
      if (iso.length !== 10 || iso.charCodeAt(4) !== 45 || iso.charCodeAt(7) !== 45) throw new Error("Not a date as YYYY-MM-DD: " + iso);
      const year = iso.charCodeAt(0) * 1000 + iso.charCodeAt(1) * 100 + iso.charCodeAt(2) * 10 + iso.charCodeAt(3) - 53328;
      const month = iso.charCodeAt(5) * 10 + iso.charCodeAt(6) - 528, day = iso.charCodeAt(8) * 10 + iso.charCodeAt(9) - 528;
      const y = month > 2 ? year : year - 1, m = month > 2 ? month - 3 : month + 9, era = Math.floor(y / 400), ofEra = y - era * 400;
      return era * 146097 + ofEra * 365 + Math.floor(ofEra / 4) - Math.floor(ofEra / 100) + Math.floor((153 * m + 2) / 5) + day - 719469;
    }`;
// A run's own dayNumber, for the snippets and entries that read weekdays and weeks.
const DAY_NUMBER_SNIPPET = `    const dayNumber = ${DAY_NUMBER_FN};`;

// What a run keeps for the next run on the same prices, as source. run's third argument is an object its caller
// holds while the code and the prices stay the same (the worker of a Fit search or a map, js/saved-configs.js
// customWorkerMain: one strategy on hundreds of thousands of sets), or nothing for a run on its own.
// keptSeries(name, series, key, make): what make() gives for one of data's own series and a key, made once
// while the memo holds it. A search moves a few settings at a time, so most runs ask for a median or an RSI an
// earlier run worked out: a third of #72's run was its trend line's median (13 December 2026). A name keeps
// its MEMO_KEEPS newest, so a long search does not fill the memory (a kept series is 150 KB). What is kept is
// shared between runs: it is read, never written to. `series` is one of data's arrays, never one a run made
// (a run's own array is new each time and would only push the useful ones out).
const MEMO_KEEPS = 16;
const MEMO_SNIPPET = `    const keptSeries = (name, series, key, make) => {
      if (!memo) return make();
      const ids = memo.seriesIds || (memo.seriesIds = new WeakMap()), shelf = memo[name] || (memo[name] = new Map());
      if (!ids.has(series)) ids.set(series, (memo.seriesCount = (memo.seriesCount || 0) + 1));
      const id = ids.get(series) + "|" + key;
      if (shelf.has(id)) return shelf.get(id);
      const made = make();
      if (shelf.size >= ${MEMO_KEEPS}) shelf.delete(shelf.keys().next().value);
      shelf.set(id, made);
      return made;
    };`;
// A run method's first lines in a code text: run(data, p), or for a run that keeps series run(data, p, memo) with
// keptSeries. A transform that adds to the top of a run adds after these lines (runHeadOf), so keptSeries stays
// the run's own and everything the transform adds can use it.
const RUN_HEAD = '  run(data, p) {\n', RUN_HEAD_KEEPING = `  run(data, p, memo) {\n${MEMO_SNIPPET}\n`;
const runHeadOf = (text) => (text.includes(RUN_HEAD_KEEPING) ? RUN_HEAD_KEEPING : RUN_HEAD);

// Shared SOURCE text for every strategy's weekly-vs-monthly log-density
// check (see CUSTOM_PROMPT's p.weeklyDisplay docs, js/saved-configs.js).
// Each CODE[n] below still needs its OWN literal copy of this at RUNTIME —
// the sandboxed Worker has no shared-function access, so every strategy's
// executed text must stay fully self-contained — but there's no reason to
// hand-duplicate the SOURCE 21 times too. Interpolated into each template
// literal below at file-load time, so the string actually stored in
// CODE[n] is byte-identical to writing it out by hand in each one.
const WEEKLY_MONTH_END_SNIPPET = `      // Whether today gets a plain "hold" row in the log. Logging cadence ONLY:
      // a rule that fires at month end computes its own calendar check (see the
      // Faber strategy), because this flag follows the display. p.dailyDisplay
      // is the signal chart's detail run (js/saved-configs.js customDetailLog):
      // every day, so zooming that chart in shows each day. Otherwise weekly
      // when the chart's shared axis is weekly (a <10y window — js/chart.js's
      // chartDisplayPeriod), so this line renders as smoothly as the built-in
      // engines instead of a sparse once-a-month log getting step-resampled
      // onto a much finer axis; month end otherwise.
      const logDayNumber = p.weeklyDisplay ? ${DAY_NUMBER_FN} : null;   // made on a weekly chart alone: this text sits inside the daily loop
      const logDay = p.dailyDisplay
        || (p.weeklyDisplay
          ? (i === p.endIdx || Math.floor((logDayNumber(data.dates[i]) + 3) / 7) !== Math.floor((logDayNumber(data.dates[i + 1]) + 3) / 7))
          : (i === p.endIdx || data.dates[i + 1].slice(0, 7) !== month));`;

// The last day's action: "end" when nothing else happened that day, else its
// own word, so a trade on the data's latest day stays a trade and the charts
// mark it as the action to take at that close (js/signal-chart.js).
// withTurnaroundMonday finds the line by this text.
const END_ROW_ACTION = `      if (i === p.endIdx && action === "hold") action = "end";`;

// The trading day after row i, for a rule that fires on a calendar month's or
// week's last trading day: the next row, or past the data's end the next
// weekday. So the data's latest day counts as a period end only when it is
// one, and a trade logged there is one to make at that close. When that
// weekday is a holiday, the true last day fires once the next row exists.
const NEXT_DATE_SNIPPET = `    const nextDate = (i) => {
      if (i + 1 < data.dates.length) return data.dates[i + 1];
      const d = new Date(data.dates[i] + "T00:00:00Z");
      do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
      return d.toISOString().slice(0, 10);
    };`;

// The Center line statistic every rolling-level strategy offers: the moving
// average (the original arithmetic of the SMA strategies, unchanged) or the
// median of the same trailing window. A real function so there is ONE readable
// copy — each strategy embeds its SOURCE via CENTER_LINE_SNIPPET below, since
// the sandbox evals every strategy in isolation and the executed text must be
// self-contained.
// The median is every close's at once, the first time a run asks for that
// series and window (rollingMedian: a sorted window, one close in and one out a
// close), then read off: the same values as sorting each close's window, which
// made a 335-day median over the 1953-2026 data take 0.7 s a run, and froze the
// strategy library while its cards ran (the user, 2026-12-02: "when going in
// strategy library and start searching it freezes for a moment"). Each run
// declares this function anew, so what it keeps is that run's own.
function centerLine(arr, Wn, at, useMed) {
  if (!useMed) {
    let sum = 0, n = 0;
    for (let k = Math.max(0, at - Wn + 1); k <= at; k++) { if (arr[k] > 0) { sum += arr[k]; n++; } }
    return n ? sum / n : 0;
  }
  const kept = centerLine.medians || (centerLine.medians = new Map());
  const byWindow = kept.get(arr) || kept.set(arr, new Map()).get(arr);
  const medians = byWindow.get(Wn) || byWindow.set(Wn, rollingMedian(arr, Wn, 0, arr.length - 1)).get(Wn);
  return medians[at] > 0 ? medians[at] : 0;   // NaN where the window holds no close over 0
}
// Interpolated into each strategy's run(): the param flag + the function's
// own source text (kept in sync automatically — it IS the function above),
// with the rolling median it reads.
const CENTER_LINE_SNIPPET = `    const useMed = p.stat === "median";
    ${centerLine.toString().replace(/\n/g, '\n    ')}
    ${rollingMedian.toString().replace(/\n/g, '\n    ')}`;

// The close that would put Wilder's RSI at x today, from yesterday's close and
// the average gain and loss over n days, smoothed as the RSI strategies below
// smooth them. RSI rises with the close, so a close above this level is
// exactly RSI above x: those strategies name these prices in brackets on
// the RSI levels of their signal charts. null for x of 0 or 100, which no
// close reaches. Shared like centerLine: each strategy embeds the SOURCE via
// RSI_LEVEL_SNIPPET.
function rsiLevel(prev, ag, al, n, x) {
  if (!(x > 0 && x < 100) || !(prev > 0)) return null;
  const rs = x / (100 - x), m = n - 1;
  const rise = m * (rs * al - ag);
  return rise >= 0 ? prev + rise : prev - m * (ag / rs - al);
}
const RSI_LEVEL_SNIPPET = `    ${rsiLevel.toString().replace(/\n/g, '\n    ')}`;
// A level in RSI points for the chart: itself where an RSI can stand (between 0 and 100), else
// null, so a level no RSI reaches draws nothing and does not stretch the panel's axis.
function rsiPoint(x) {
  return x > 0 && x < 100 ? x : null;
}
// The signal-chart lines of a strategy whose signals can be read on the RSI (#41, #44, #45; a
// setting, off by default): the price panel's lines, then a panel for each RSI reading with the
// rule's levels in RSI points (the user, 2026-11-23: RSI "visible in the sygnal chars everywehrere
// where it's used"). readings: one per signal, either { key, days, levels: [{ key, label }] } or a
// falsy value for a signal that does not read the RSI. With none reading it the lines go back as
// they came. The levels name no price: the price panel draws them at prices implied by the day's
// RSI, which cross where the rule fires but are not prices an order could sit at (one close barely
// moves an RSI over 250 days).
function withRsiPanels(lines, asset, readings) {
  const read = readings.filter(Boolean);
  if (!read.length) return lines;
  const price = asset + " price";
  return lines.map(line => Object.assign({ group: price }, line)).concat(read.flatMap(reading => {
    const panel = asset + " RSI(" + reading.days + ")";
    return [{ key: reading.key, label: panel, unit: "num", group: panel, priceKey: "assetPrice", tall: true }]   // at full height: a reading that swings between 0 and 100 needs the room
      .concat(reading.levels.map(level => Object.assign({ unit: "num", group: panel }, level)));
  }));
}
const RSI_PANELS_SNIPPET = `    ${rsiPoint.toString().replace(/\n/g, '\n    ')}
    ${withRsiPanels.toString().replace(/\n/g, '\n    ')}`;
// What the two strategies with a main and a crash signal (#41, #44) share of it, as the source
// both embed. In the log row: each signal that reads the RSI gives its level in RSI points, the
// main signal its reading too, the crash signal its own reading only on a line of its own.
const TWO_SIGNAL_RSI_ROW_SNIPPET = `          ...(mainRsi && sigM > 0 ? { rsi: sigM, rsiOver: rsiPoint(med * (1 + over)) } : {}),
          ...(crashRsi && sigC > 0 ? Object.assign({ rsiExit: rsiPoint(medC * (1 + exitB)) }, sameLine ? {} : { rsiCrash: sigC }) : {})`;
// On the chart: the RSI itself in a panel under the price (before NFCI's, where there is one). The
// crash exit sits in the main signal's panel when both read one line.
const TWO_SIGNAL_RSI_LINES_SNIPPET = `    const rsiExitLevel = { key: "rsiExit", label: "Crash exit" };
    const chartLines = withRsiPanels(priceLines, A, [
      mainRsi && { key: "rsi", days: W, levels: [{ key: "rsiOver", label: "Overextended" }].concat(sameLine ? [rsiExitLevel] : []) },
      crashRsi && !sameLine && { key: "rsiCrash", days: W2, levels: [rsiExitLevel] }]);`;
// What the three QQQ strategies with an RSI rule (#15, #22, #23) share for their charts, as the
// source each embeds once RSI_ON says whether an RSI rule is on: QQQ against its line, and QQQ's
// RSI against its levels in a panel of its own, at full height (a reading that swings between 0
// and 100 needs the room). A trade is marked in the panel of the rule that fired it: the RSI's
// when QQQ stood above its line the close before a buy, or stands above it at a sale.
const QQQ_RSI_CHART_SNIPPET = `    const RSI_PANEL = "QQQ RSI(" + RW + ")", PRICE_PANEL = RSI_ON ? "QQQ price" : undefined;
    const aboveLine = (i) => { const c = centerLine(sig, W, i, useMed); return c > 0 && sig[i] > c; };`;
// The stat param entry, in both default flavors.
const STAT_PARAM_SNIPPET = `{ id: "stat", label: "Center line", text: "Use the {} for the line.", options: [{ value: "sma", label: "Moving average" }, { value: "median", label: "Median" }], default: "sma" }`;
const STAT_PARAM_MEDIAN_SNIPPET = `{ id: "stat", label: "Center line", text: "Use the {} for the line.", options: [{ value: "median", label: "Median" }, { value: "sma", label: "Moving average" }], default: "median" }`;

// ---- The funds a setting can pick ----
// The user (2026-11-26): "make sur all funds appear in all dropdowns (where they make sense), in this case
// soxs and sqqq make sense because they we are expecting price to come down, check it for other
// strategies as well", then "Make sure all strategies have all options so fit works better".
// A setting for money held while the rules are out (cash, a ceiling's hold, a crash exit's) takes every
// fund the app carries, the inverse ones too. A setting for the main fund, a fund held above a line
// or a signal read from takes the long ones: an inverse fund there would turn the rule upside down.
const LONG_FUNDS = ["tqqq", "qqq", "spy", "qld", "sso", "spxl", "gld", "soxl", "soxx", "brkb"];
const INVERSE_FUNDS = ["sqqq", "soxs", "psq", "qid"];
const OUT_FUNDS = ["cash"].concat(LONG_FUNDS, INVERSE_FUNDS);
const fundLabel = (fund) => (fund === "cash" ? "Cash" : fund.toUpperCase());
// A fund setting's options as code text: `first` in the order the setting always had them, then the rest
// of `pool` in the app's order.
const fundOptionsSrc = (first, pool) => JSON.stringify(first.concat(pool.filter(fund => !first.includes(fund))).map(fund => ({ value: fund, label: fundLabel(fund) })));

// A withdrawal is a negative amount in p.contributions: a real uploaded
// transaction history has them. Every strategy below adds the day's amount to
// cash, so a withdrawal larger than the cash on hand used to leave cash
// negative with every share still held. That is an interest-free loan: the
// line ran leveraged, 2.4x on the history that exposed it, with no trade row
// to show for it. The rule now is the one the built-in engines use
// (js/simulate.js, the `currentMonthly < 0` branches of simulateSMA and
// simulate): cash pays first, then just enough of what is held is sold at
// that day's close. A withdrawal bigger than the whole account empties it and
// the rest is dropped, as it is there.
//
// Shared SOURCE like WEEKLY_MONTH_END_SNIPPET, interpolated on the line after
// each strategy's `cash += amt`. The strategies keep their books in a few
// different shapes, so `holdings` names each [share-count variable, price
// expression] pair a strategy can be holding.
const WITHDRAWAL_RULE = "A withdrawal: cash pays first, then holdings are sold at today's close. The account never goes below zero.";
const sellToCoverSnippet = (holdings) => [
  `        // ${WITHDRAWAL_RULE}`,
  `        if (cash < 0) {`,
  ...holdings.map(([sh, px]) =>
    `          { const sold = Math.min(${sh} * (${px} || 0), -cash); if (sold > 0) { ${sh} = Math.max(0, ${sh} - sold / ${px}); cash += sold; } }`),
  `          cash = 0;`,
  `        }`,
].join('\n');
const SELL_SH_TO_COVER = sellToCoverSnippet([['sh', 'lev[i]']]);
const SELL_TQQQ_QQQ_TO_COVER = sellToCoverSnippet([['shT', 'data.tqqq[i]'], ['shQ', 'data.qqq[i]']]);
const SELL_LEV_PARK_TO_COVER = sellToCoverSnippet([['shLev', 'lev[i]'], ['shPark', 'sig[i]']]);
const SELL_SH_HELD_TO_COVER = sellToCoverSnippet([['sh', 'heldPx']]);   // one share count, whichever fund is held (the Seasonal TQQQ entry)
// The strategies that charge a trading cost pay it on this sale too and say so
// in the row's note. `tracksTraded` is for the one that totals dollars traded.
const sellHeldToCoverSnippet = (tracksTraded) => [
  `        // ${WITHDRAWAL_RULE}`,
  `        if (cash < 0) {`,
  `          const heldPx = priceOf(held, i), gross = Math.min(shares * heldPx, -cash / (1 - cost));`,
  `          if (gross > 0) {`,
  `            shares = Math.max(0, shares - gross / heldPx); fee += gross * cost;${tracksTraded ? ' traded += gross;' : ''}`,
  `            note = "withdrawal — sold " + held.toUpperCase();`,
  `          }`,
  `          cash = 0;`,
  `        }`,
].join('\n');
const SELL_HELD_TO_COVER = sellHeldToCoverSnippet(false);
const SELL_HELD_TO_COVER_TRADED = sellHeldToCoverSnippet(true);

// Saved strategies carry their OWN copy of a library entry's code (cfg.code,
// and the same text inside share links), taken on the day it was added, so
// the snippets above never reach a copy made before they existed.
// upgradeWithdrawalHandling puts the matching snippet into such a copy. It
// only touches code that keeps its books the way a library entry does: each
// rule lists the declarations that must come before the money line, which is
// also what guarantees every variable the snippet uses exists by then.
// Anything else, hand-written and generated code included, comes back
// unchanged.
//
// Matching ignores whitespace because the code editor re-indents and re-wraps
// on paste and blur (js/saved-configs.js's initCodeEditor), so a saved copy
// can differ from the library's layout in whitespace alone.
const sourcePattern = (text) =>
  new RegExp(text.trim().split(/\s+/).map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'));
const MONEY_LINE = 'cash += amt; contributed = amt; action = "contribution";';
const MONEY_LINE_INVESTED = 'cash += amt; contributed = amt; invested += amt; action = "contribution";';
const FEE_BOOKS = ['const cost =', 'const priceOf =', 'let cash = p.initial, shares = 0, held = "cash"'];
const WITHDRAWAL_UPGRADES = [
  { declares: [...FEE_BOOKS, 'note = "", fee = 0, traded = 0'], moneyLine: MONEY_LINE_INVESTED, snippet: SELL_HELD_TO_COVER_TRADED },
  { declares: [...FEE_BOOKS, 'note = "", fee = 0'], moneyLine: MONEY_LINE_INVESTED, snippet: SELL_HELD_TO_COVER },
  { declares: ['lev = data', 'sig = data', 'shLev = 0, shPark = 0'], moneyLine: MONEY_LINE, snippet: SELL_LEV_PARK_TO_COVER },
  { declares: ['shT = 0, shQ = 0'], moneyLine: MONEY_LINE, snippet: SELL_TQQQ_QQQ_TO_COVER },
  { declares: ['const priceOf = (h, i) => h === "TQQQ"', 'heldPx = priceOf(held, i)'], moneyLine: MONEY_LINE, snippet: SELL_SH_HELD_TO_COVER },   // before the plain sh rule, whose declares it also matches
  { declares: ['lev = data', 'let cash = p.initial, sh = 0,'], moneyLine: MONEY_LINE, snippet: SELL_SH_TO_COVER },
];
function upgradeWithdrawalHandling(code) {
  if (code.includes(WITHDRAWAL_RULE)) return code;
  const upgrade = WITHDRAWAL_UPGRADES
    .map(rule => ({ rule, money: sourcePattern(rule.moneyLine).exec(code) }))
    .find(({ rule, money }) => money && rule.declares.every(text => {
      const declared = sourcePattern(text).exec(code);
      return declared && declared.index < money.index;
    }));
  if (!upgrade) return code;
  const afterMoneyLine = upgrade.money.index + upgrade.money[0].length;
  return code.slice(0, afterMoneyLine) + '\n' + upgrade.rule.snippet + code.slice(afterMoneyLine);
}

// A saved copy made before 2026-10 ignores p.dailyDisplay, so the signal chart's
// detail run (js/saved-configs.js customDetailLog) shows it no finer than the
// ordinary run. upgradeDailyDisplay adds the flag to such a copy's row
// condition: `if (contributed !== 0 ||` is where every library strategy (and
// the prompt's worked example) decides whether to push a row, and the flag is
// unset on every run but the detail one, so nothing else changes. Code that
// already reads p.dailyDisplay is left alone, as is code without the library's
// `const monthEnd =` cadence line or whose params object is not `p`, since
// the same condition could be part of a rule there.
const ROW_CONDITION = new RegExp(sourcePattern('if (contributed !== 0 ||').source, 'g');
function upgradeDailyDisplay(code) {
  if (code.includes('dailyDisplay') || !/run\(data,\s*p[,)]/.test(code) || !sourcePattern('const monthEnd =').test(code)) return code;   // its settings are `p`, whatever follows them (a bare entry's run also takes a memo)
  return code.replace(ROW_CONDITION, 'if (contributed !== 0 || p.dailyDisplay ||');
}
// Every upgrade a saved copy may need, in one call for js/saved-configs.js.
function upgradeSavedCode(code) { return upgradeDailyDisplay(upgradeWithdrawalHandling(code)); }

// Which library entry a saved copy came from, read off the `name:` line of its
// code — the one line every version of an entry keeps. Former names are listed
// for entries renamed since copies of them were made. null for code that is not
// a library copy. Used by js/saved-configs.js to bring unedited copies up to
// the current library code at load.
const LIBRARY_FORMER_NAMES = { 74: ['SOXL, TQQQ - 2010-2025 fit', '10-25 - SOXL, TQQQ'], 57: ['Bare Turnaround Monday'], 58: ['Bare credit veto'], 61: ['Bare crash exit'], 40: ['Median overextension (250d)'], 84: ['Bare test - Time-series momentum', 'Bare Time-series momentum'], 86: ['Bare test - Risk-adjusted momentum', 'Bare Risk-adjusted momentum'], 87: ['Bare test - Smooth momentum', 'Bare Smooth momentum'], 88: ['Bare test - Distance from the high'], 89: ['Bare test - Short-term reversal'], 85: ['Bare test - Momentum vote', 'Bare Momentum vote', 'Bare SOXL, out after SPY run-ups'], 113: ['84-25 - Bare SOXL, out after SPY run-ups'], 90: ['Bare test - Volatility switch'], 91: ['Bare test - Volatility trend'], 92: ['Bare test - Leverage ladder', 'Bare Leverage ladder'], 93: ['Bare test - Drift against drag'], 94: ['Bare test - Autocorrelation regime'], 96: ['Bare test - Credit change'], 97: ['Bare test - Credit spread'], 95: ['Bare test - Four-way rotation'], 98: ['Bare test - Short rate'], 99: ['Bare test - IBS'], 100: ['Bare test - CPPI'], 101: ['Bare test - ADX'], 102: ['Bare test - Efficiency ratio'], 103: ['Bare test - Parabolic SAR'], 104: ['Bare test - Days since the high'], 105: ['Bare test - Worst day'], 106: ['Bare test - Gold against stocks', 'Bare Gold against stocks'], 107: ['Bare test - CUSUM'], 48: ['NFCI veto + Turnaround Monday'], 49: ['Buy-back + Turnaround Monday'], 50: ['TQQQ vs QQQ + Turnaround Monday'],29: ['9sig · max return 1990–2025'], 35: ['SMA · max return 1990–2025'], 44: ['NFCI veto, med stretch with SQQQ and med crash exit'], 45: ['NFCI veto, SQQQ stretch, sell line + crash buy-back', 'SQQQ stretch, sell line + crash buy-back'], 72: ['Short strat - late-week SQQQ', 'Min - late-week SQQQ'], 73: ['Late-week + overextended SQQQ'] };
const codeName = code => { const m = /^\s*name:\s*"([^"]+)"/m.exec(String(code || '')); return m ? m[1] : null; };
function libraryEntryOf(code) {
  const name = codeName(code);
  if (!name) return null;
  for (const n of Object.keys(CODE)) if (codeName(CODE[n]) === name || (LIBRARY_FORMER_NAMES[n] || []).includes(name)) return +n;
  return null;
}
// A short fingerprint of a code text, stored on a copy when it is made so a
// later load can tell an untouched copy from one the user edited.
function codeFingerprint(code) {
  let h = 5381; const t = String(code || '');
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + t.length;
}

// #1 Faber 10-month: QQQ vs 200-SMA checked ONLY on the last trading day of each month.
CODE[1] = `{
  name: "Faber 10-mo / 200-day (monthly) → TQQQ/cash",
  params: [{ id: "window", label: "Window (days)", text: "Hold TQQQ while QQQ ends the month above its line over the last {} days.", options:
      [5].concat(Array.from({ length: 18 }, (_, k) => 10 + 10 * k), Array.from({ length: 40 }, (_, k) => 181 + k), Array.from({ length: 12 }, (_, k) => 230 + 10 * k), Array.from({ length: 96 }, (_, k) => 342 + k), [440, 450], Array.from({ length: 31 }, (_, k) => 454 + k), [490, 500], Array.from({ length: 40 }, (_, k) => 505 + 5 * k), Array.from({ length: 12 }, (_, k) => 725 + 25 * k)), default: 530 },
           ${STAT_PARAM_MEDIAN_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's moving average or median over the number of days you set.\\nThe Center line setting picks which.\\nThe rule checks it only at month end." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
${NEXT_DATE_SNIPPET}
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const px = lev[i];
${WEEKLY_MONTH_END_SNIPPET}
      // The rule is monthly: it fires on the calendar month's last trading day
      // (nextDate), whatever cadence the log is kept at. Until 2026-10 it keyed
      // off the logging flag and so traded weekly whenever the chart window was
      // under ten years; until 2026-11 it also fired on the run's last day.
      const monthEnd = nextDate(i).slice(0, 7) !== month;
      if (monthEnd) {
        const sma = centerLine(sig, W, i, useMed), bull = sma > 0 && sig[i] > sma;
        if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: month end, QQQ closed above its " + lineName; }
        else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold TQQQ: month end, QQQ closed under its " + lineName; }
      }
      if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: sig[i], center: centerLine(sig, W, i, useMed) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price" }, { key: "center", label: lineName }] };
  }
}`;

// #2 Gayed LRS 3×: SPY vs 200-SMA daily → SPXL (3× S&P) else cash.
CODE[2] = `{
  name: "Gayed LRS 3× — SPY 200SMA → SPXL/cash",
  params: [{ id: "window", label: "Window (days)", text: "Hold SPXL while SPY closes above its line over the last {} days.", options:
      [5].concat(Array.from({ length: 18 }, (_, k) => 10 + 10 * k), Array.from({ length: 40 }, (_, k) => 181 + k), [230, 240, 250], Array.from({ length: 81 }, (_, k) => 257 + k), Array.from({ length: 17 }, (_, k) => 340 + 10 * k)), default: 40 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "SPY", tip: "SPY's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "SPY's moving average or median over the number of days you set.\\nThe Center line setting picks which." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.spy, lev = data.spxl;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), px = lev[i], bull = sma > 0 && sig[i] > sma;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought " + "SPXL" + ": " + "SPY" + " closed above its " + lineName; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold " + "SPXL" + ": " + "SPY" + " closed under its " + lineName; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "SPXL" : "CASH", note: note, assetPrice: sig[i], center: sma });
    }
    return { log, lines: [{ key: "assetPrice", label: "SPY" + " price" }, { key: "center", label: lineName }] };
  }
}`;

// #3 Gayed LRS 2×: SPY vs 200-SMA daily → SSO (2× S&P) else cash.
CODE[3] = `{
  name: "Gayed LRS 2× — SPY 200SMA → SSO/cash",
  params: [{ id: "window", label: "Window (days)", text: "Hold SSO while SPY closes above its line over the last {} days.", options:
      [5].concat(Array.from({ length: 18 }, (_, k) => 10 + 10 * k), Array.from({ length: 40 }, (_, k) => 181 + k), [230, 240, 250], Array.from({ length: 81 }, (_, k) => 257 + k), Array.from({ length: 17 }, (_, k) => 340 + 10 * k)), default: 199 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "SPY", tip: "SPY's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "SPY's moving average or median over the number of days you set.\\nThe Center line setting picks which." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.spy, lev = data.sso;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), px = lev[i], bull = sma > 0 && sig[i] > sma;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought " + "SSO" + ": " + "SPY" + " closed above its " + lineName; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold " + "SSO" + ": " + "SPY" + " closed under its " + lineName; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "SSO" : "CASH", note: note, assetPrice: sig[i], center: sma });
    }
    return { log, lines: [{ key: "assetPrice", label: "SPY" + " price" }, { key: "center", label: lineName }] };
  }
}`;

// #8 Siegel ±band: SPY vs 200-SMA symmetric band → TQQQ/cash. Since 27 November 2026 the defaults are the user's pick
// on the map of 2010-2025 ("set these as default"): a 3.2% band around the 166-day average (were 3.5% and 145 days).
CODE[8] = `{
  name: "Siegel ±band SPY 200SMA → TQQQ/cash",
  params: [{ id: "band", label: "Band (% around line)", text: "Buy TQQQ when SPY closes {} above its line, and sell when it closes that far below.", unit: "%", options:
      Array.from({ length: 101 }, (_, k) => +(0.1 * k).toFixed(1)), default: 3.2 },
           { id: "window", label: "Window", text: "The line covers the last {} days.", options:
      [5].concat(Array.from({ length: 7 }, (_, k) => 10 + 10 * k), Array.from({ length: 31 }, (_, k) => 74 + k), [110, 120], Array.from({ length: 24 }, (_, k) => 125 + k), Array.from({ length: 82 }, (_, k) => 149 + k), [240], Array.from({ length: 31 }, (_, k) => 246 + k), Array.from({ length: 23 }, (_, k) => 280 + 10 * k)), default: 166 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "SPY", tip: "SPY's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "SPY's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
             { key: "buyLine", label: "Buy line", tip: "Where SPY must close to buy: the center plus the band." },
             { key: "sellLine", label: "Sell line", tip: "Where SPY must close to sell: the center minus the band." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.spy, lev = data.tqqq, up = 1 + p.band / 100, dn = 1 - p.band / 100;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    const bandTxt = p.band > 0 ? p.band + "% " : "";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), px = lev[i], s = sig[i];
      if (sma > 0 && s > 0) {
        if (!invested && s >= sma * up && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: SPY closed " + bandTxt + "above its " + lineName; }
        else if (invested && s <= sma * dn) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold TQQQ: SPY closed " + bandTxt + "under its " + lineName; }
      }
      if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: s, center: sma, ...(p.band > 0 ? { buyLine: sma * up, sellLine: sma * dn } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "SPY price" }, { key: "center", label: lineName },
      ...(p.band > 0 ? [{ key: "buyLine", label: "Buy line (+" + p.band + "%)" }, { key: "sellLine", label: "Sell line (-" + p.band + "%)" }] : [])] };
  }
}`;

// #10 Canonical QQQ 200SMA → TQQQ else cash. Since 27 November 2026 the defaults are the user's pick on the map of
// 2010-2025 ("use this as default"): SOXX against its 280-day moving average (were QQQ and a 160-day median). Later
// that day, on the map rerun with the drawdown taken at every close ("add these too"), 276 days: 46.5% a year with
// $80K and $3K a month, max drawdown 56.9% (280 days: 46.4%, 59.5%). The map tries values between a dropdown's
// steps, so 276 joins the tens. Since 30 November 2026 they are the user's pick on that map with QQQ frozen ("set this
// as default"), back to QQQ against its 160-day median: 39.7% a year with $80K and $3K a month, max drawdown 54.8%.
// Told that SOXX against its 276-day average made 46.7% and 56.9%, the user chose this one. Since 2 December 2026 they
// are SOXX against its 276-day average again, the user's pick on the map fitted at a 0.1% trading cost and shipped at
// 0.02% ("set this as default"): 43.3% a year, max drawdown 57.1% on that map ($100K once; QQQ's 160-day median 36.7%,
// 54.9%).
CODE[10] = `{
  name: "QQQ 200-day SMA → TQQQ else cash",
  params: [{ id: "signal", label: "Signal asset", text: "Watch {} against its line.", options: ${fundOptionsSrc(["qqq", "spy"], LONG_FUNDS)}, default: "soxx" },
           { id: "lev", label: "Fund held", text: "Hold {} while it is above the line, and cash while it is below.", options: ${fundOptionsSrc(["tqqq", "qld", "sso", "spxl"], LONG_FUNDS)}, default: "tqqq" },
           { id: "window", label: "Window (days)", text: "The line covers the last {} days.", options:
      [5].concat(Array.from({ length: 11 }, (_, k) => 10 + 10 * k), Array.from({ length: 108 }, (_, k) => 113 + k), Array.from({ length: 31 }, (_, k) => 226 + k), Array.from({ length: 25 }, (_, k) => 260 + 10 * k), [276]).sort((a, b) => a - b), default: 276 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "Signal", tip: "Close of the fund you watch: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "The watched fund's moving average or median over the number of days you set.\\nThe Center line setting picks which." }],
  run(data, p) {
    const log = [], W = p.window, sig = data[p.signal], lev = data[p.lev];
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average"), sigName = p.signal.toUpperCase(), levName = p.lev.toUpperCase();
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), px = lev[i], bull = sma > 0 && sig[i] > sma;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought " + levName + ": " + sigName + " closed above its " + lineName; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold " + levName + ": " + sigName + " closed under its " + lineName; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? levName : "CASH", note: note, assetPrice: sig[i], center: sma });
    }
    return { log, lines: [{ key: "assetPrice", label: sigName + " price" }, { key: "center", label: lineName }] };
  }
}`;

// #12 SSO own-price 200SMA → SSO else cash. Since 27 November 2026 the defaults are the user's pick on the map of
// 2010-2025 ("set this"): SSO against its own 30-day median (was a 400-day moving average).
CODE[12] = `{
  name: "SSO own 200SMA → SSO/cash (2×)",
  params: [{ id: "window", label: "Window", text: "Hold SSO while it closes above its own line over the last {} days.", options:
      [5].concat(Array.from({ length: 18 }, (_, k) => 10 + 10 * k), Array.from({ length: 44 }, (_, k) => 181 + k), [230, 240], Array.from({ length: 31 }, (_, k) => 250 + k), Array.from({ length: 7 }, (_, k) => 290 + 10 * k), Array.from({ length: 81 }, (_, k) => 357 + k), Array.from({ length: 7 }, (_, k) => 440 + 10 * k)), default: 30 },
           ${STAT_PARAM_MEDIAN_SNIPPET}],
  columns: [{ key: "center", label: "Center", tip: "SSO's moving average or median over the number of days you set.\\nThe Center line setting picks which.\\nThe rule holds SSO while SSO closes above it." }],
  run(data, p) {
    const log = [], W = p.window, lev = data.sso;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(lev, W, i, useMed), px = lev[i], bull = sma > 0 && px > sma;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought SSO: SSO closed above its " + lineName; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold SSO: SSO closed under its " + lineName; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "SSO" : "CASH", note: note, center: sma });
    }
    return { log, lines: [{ key: "price", label: "SSO price" }, { key: "center", label: lineName }] };
  }
}`;

// #13 Hollywood SPY 200SMA +4/-3 → TQQQ/QQQ. Since 27 November 2026 the defaults are the user's pick on the map of
// 2010-2025 ("set this default for this"): in at 3.2% over SPY's 169-day moving average, QQQ at 2.5% under (were 3%
// and 5.5% around a 15-day median).
CODE[13] = `{
  name: "Hollywood SPY 200SMA +4/-3 → TQQQ/QQQ",
  params: [{ id: "entry", label: "Enter band (% above)", text: "Hold TQQQ once SPY closes {} above its line.", unit: "%", options:
      Array.from({ length: 101 }, (_, k) => +(0.1 * k).toFixed(1)), default: 3.2 },
           { id: "exit", label: "Exit band (% below)", text: "Switch to QQQ once SPY closes {} below it.", unit: "%", options:
      Array.from({ length: 101 }, (_, k) => +(0.1 * k).toFixed(1)), default: 2.5 },
           { id: "window", label: "Window", text: "The line covers the last {} days.", options:
      [5].concat(Array.from({ length: 31 }, (_, k) => 6 + k), Array.from({ length: 8 }, (_, k) => 40 + 10 * k), Array.from({ length: 104 }, (_, k) => 117 + k), Array.from({ length: 28 }, (_, k) => 230 + 10 * k)), default: 169 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "SPY", tip: "SPY's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "SPY's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
             { key: "tqqqLine", label: "TQQQ line", tip: "Where SPY must close to switch to TQQQ: the center plus the enter band." },
             { key: "qqqLine", label: "QQQ line", tip: "Where SPY must close to switch to QQQ: the center minus the exit band." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.spy, up = 1 + p.entry / 100, dn = 1 - p.exit / 100;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, shT = 0, shQ = 0, state = "qqq", prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    const upTxt = p.entry > 0 ? p.entry + "% " : "", dnTxt = p.exit > 0 ? p.exit + "% " : "";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_TQQQ_QQQ_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), px = sig[i];
      if (sma > 0 && px > 0) { if (px >= sma * up) state = "tqqq"; else if (px <= sma * dn) state = "qqq"; }
      const pxT = data.tqqq[i], pxQ = data.qqq[i], cur = shT > 0 ? "tqqq" : (shQ > 0 ? "qqq" : "none");
      if (state !== cur && pxT > 0 && pxQ > 0) {
        cash += shT * pxT + shQ * pxQ; shT = 0; shQ = 0;
        if (state === "tqqq") shT = cash / pxT; else shQ = cash / pxQ;
        cash = 0; action = cur === "none" ? "buy" : "switch";
        const why = state === "tqqq" ? "SPY closed " + upTxt + "above its " + lineName
          : px <= sma * dn ? "SPY closed " + dnTxt + "under its " + lineName : "SPY not " + upTxt + "above its " + lineName;
        note = (action === "buy" ? "Bought " : "Switched to ") + state.toUpperCase() + ": " + why;
      } else if (cash > 0) {
        if (state === "tqqq" && pxT > 0) { shT += cash / pxT; cash = 0; }
        else if (state === "qqq" && pxQ > 0) { shQ += cash / pxQ; cash = 0; }
      }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "switch" || logDay)
        log.push({ date: data.dates[i], value: shT * pxT + shQ * pxQ + cash, price: pxT, contributed: contributed, action: action,
          held: shT > 0 ? "TQQQ" : shQ > 0 ? "QQQ" : "CASH", note: note, assetPrice: px, center: sma,
          ...(p.entry > 0 ? { tqqqLine: sma * up } : {}), ...(p.exit > 0 ? { qqqLine: sma * dn } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "SPY price" }, { key: "center", label: lineName },
      ...(p.entry > 0 ? [{ key: "tqqqLine", label: "TQQQ line (+" + p.entry + "%)" }] : []), ...(p.exit > 0 ? [{ key: "qqqLine", label: "QQQ line (-" + p.exit + "%)" }] : [])] };
  }
}`;

// #15 Composer: QQQ 200-SMA trend AND RSI(14) not overbought → TQQQ else cash. Since 27 November 2026 the defaults are the user's pick on the map of 2010-2025 rerun with the drawdown taken at
// every close ("set these defaults"): RSI under 75.5, 44.9% a year with
// $80K and $3K a month, max drawdown 53.5% (75: 44.2%, 53.5%).
CODE[15] = `{
  name: "Composer 200MA + RSI trend → TQQQ/cash",
  params: [{ id: "rsiMax", label: "Max RSI(14) to hold", text: "Hold TQQQ while QQQ is above its line and QQQ's RSI(14) is under {}.", options:
      Array.from({ length: 101 }, (_, k) => +(50 + 0.5 * k).toFixed(1)), default: 75.5 },
           { id: "window", label: "Window", text: "The line covers the last {} days.", options:
      [5].concat(Array.from({ length: 11 }, (_, k) => 10 + 10 * k), Array.from({ length: 108 }, (_, k) => 113 + k), Array.from({ length: 31 }, (_, k) => 226 + k), Array.from({ length: 25 }, (_, k) => 260 + 10 * k)), default: 160 },
           ${STAT_PARAM_MEDIAN_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
             { key: "rsi", label: "RSI(14)", tip: "QQQ's 14-day RSI, from 0 to 100." },
             { key: "rsiCapLine", label: "RSI cap", tip: "The QQQ close that would put RSI(14) at the cap today.\\nAbove it the strategy is out." }],
  run(data, p) {
    const log = [], W = p.window, RW = 14, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
${RSI_LEVEL_SNIPPET}
    const RSI_ON = p.rsiMax < 100;
${QQQ_RSI_CHART_SNIPPET}
    const seed = Math.max(1, p.startIdx - 60);
    let ag = 0, al = 0;
    for (let i = seed; i < seed + RW && i <= p.startIdx; i++) { const d = sig[i] - sig[i - 1]; if (d > 0) ag += d; else al -= d; }
    ag /= RW; al /= RW;
    for (let i = seed + RW; i < p.startIdx; i++) { const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0; ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW; }
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fired;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const capLine = rsiLevel(sig[i - 1], ag, al, RW, p.rsiMax);   // where QQQ would close for RSI(14) to sit at the cap
      const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
      ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW;
      const rsi = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      const sma = centerLine(sig, W, i, useMed), px = lev[i], bull = sma > 0 && sig[i] > sma && rsi < p.rsiMax;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: QQQ above its " + lineName + ", RSI(14) under " + p.rsiMax; fired = RSI_ON && aboveLine(i - 1) ? RSI_PANEL : PRICE_PANEL; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = sig[i] > sma ? "Sold TQQQ: RSI(14) reached " + p.rsiMax : "Sold TQQQ: QQQ closed under its " + lineName; fired = RSI_ON && sig[i] > sma ? RSI_PANEL : PRICE_PANEL; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: sig[i], center: sma, rsiCapLine: capLine,
          rsi: rsi, ...(RSI_ON ? { rsiCap: p.rsiMax } : {}), ...(fired ? { firedBy: fired } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price", group: PRICE_PANEL }, { key: "center", label: lineName, group: PRICE_PANEL },
      ...(RSI_ON ? [{ key: "rsi", label: RSI_PANEL, unit: "num", group: RSI_PANEL, priceKey: "assetPrice", tall: true },
        { key: "rsiCap", label: "Sell at " + p.rsiMax, unit: "num", group: RSI_PANEL, priceKey: "rsiCapLine" }] : [])] };
  }
}`;

// #17 MACD(12/26/9) on QQQ → TQQQ/cash + trailing stop.
CODE[17] = `{
  name: "MACD(12/26) → TQQQ/cash (+trailing stop)",
  params: [{ id: "trail", label: "Trailing stop (% from peak)", text: "Sell on a trailing stop {} under TQQQ's high since the buy.", unit: "%", options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 111 }, (_, k) => +(5 + 0.5 * k).toFixed(1))), default: 15 }],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price MACD is read on." },
             { key: "triggerLine", label: "MACD trigger", tip: "The QQQ close that would put MACD exactly on its signal line or zero, whichever is higher.\\nAbove it the buy rule holds." },
             { key: "stopLine", label: "Trailing stop", tip: "TQQQ's high since the buy, less the trailing stop.\\nA TQQQ close under it sells.\\nShown only while holding TQQQ." }],
  run(data, p) {
    const log = [], sig = data.qqq, lev = data.tqqq;
    const seed = Math.max(0, p.startIdx - 60);
    let e12 = sig[seed] || 0, e26 = sig[seed] || 0, macd = 0, signal = 0;
    const k12 = 2 / 13, k26 = 2 / 27, k9 = 2 / 10;
    for (let i = seed + 1; i < p.startIdx; i++) { if (sig[i] > 0) { e12 += k12 * (sig[i] - e12); e26 += k26 * (sig[i] - e26); macd = e12 - e26; signal += k9 * (macd - signal); } }
    let cash = p.initial, sh = 0, invested = false, prevMonth = null, peak = 0;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4)), trail = p.trail / 100;
    const QQQ_PANEL = "QQQ", TQQQ_PANEL = "TQQQ";   // the chart's panels: MACD on QQQ, the stop on TQQQ
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const s = sig[i], px = lev[i];
      // The QQQ close that would put MACD exactly on its signal line or zero,
      // whichever is higher, today: MACD rises with the close, so above it the buy rule holds.
      const triggerLine = (Math.max(signal, 0) - (1 - k12) * e12 + (1 - k26) * e26) / (k12 - k26);
      if (s > 0) { e12 += k12 * (s - e12); e26 += k26 * (s - e26); macd = e12 - e26; signal += k9 * (macd - signal); }
      const bull = macd > signal && macd > 0;
      if (invested && px > peak) peak = px;
      const stopped = invested && trail > 0 && px > 0 && px < peak * (1 - trail);
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; peak = px; action = "buy"; note = "Bought TQQQ: MACD rose above its signal line and zero"; }
      else if ((!bull || stopped) && invested) { cash = sh * px; sh = 0; invested = false; action = "sell";
        note = stopped ? "Sold TQQQ: trailing stop, " + p.trail + "% under its high since the buy" : "Sold TQQQ: MACD fell under " + (macd > 0 ? "its signal line" : "zero"); }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: s, triggerLine: triggerLine, stopLine: invested && trail > 0 ? peak * (1 - trail) : null,
          ...(action === "sell" && stopped ? { firedBy: TQQQ_PANEL } : {}) });
    }
    // A panel per fund with a level: QQQ with the MACD trigger, TQQQ with its
    // trailing stop. Without the stop TQQQ has no level of its own, so no panel.
    return { log, lines: [{ key: "assetPrice", label: "QQQ price", group: QQQ_PANEL }, { key: "triggerLine", label: "MACD trigger", group: QQQ_PANEL },
      ...(p.trail > 0 ? [{ key: "price", label: "TQQQ price", group: TQQQ_PANEL }, { key: "stopLine", label: "Trailing stop (-" + p.trail + "%)", group: TQQQ_PANEL }] : [])] };
  }
}`;

// #18 40-week SMA crossover: QQQ vs 200-day SMA checked WEEKLY (last trading day of ISO week). Since 27 November
// 2026 the line is the user's pick on the map of 2010-2025 rerun with the drawdown taken at every close ("add these
// two"): QQQ's 173-day median, 39.5% a year with $80K and $3K a month, max drawdown 62.1% (495 days: 35.9%, 71.6%).
CODE[18] = `{
  name: "40-week SMA (weekly) → TQQQ/cash",
  params: [{ id: "window", label: "Window (days)", text: "Hold TQQQ while QQQ's weekly close is above its line over the last {} days.", options:
      [5].concat(Array.from({ length: 16 }, (_, k) => 10 + 10 * k), Array.from({ length: 55 }, (_, k) => 166 + k), Array.from({ length: 8 }, (_, k) => 230 + 10 * k), Array.from({ length: 31 }, (_, k) => 306 + k), Array.from({ length: 12 }, (_, k) => 340 + 10 * k), Array.from({ length: 44 }, (_, k) => 457 + k)), default: 173 },
           ${STAT_PARAM_MEDIAN_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's moving average or median over the number of days you set.\\nThe Center line setting picks which.\\nThe rule checks it only at week end." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
${DAY_NUMBER_SNIPPET}
    const dow = (ds) => ((dayNumber(ds) + 4) % 7 + 7) % 7;
${NEXT_DATE_SNIPPET}
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const px = lev[i];
      const weekEnd = dow(nextDate(i)) <= dow(data.dates[i]);   // the week's last trading day (nextDate)
      if (weekEnd) {
        const sma = centerLine(sig, W, i, useMed), bull = sma > 0 && sig[i] > sma;
        if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: week end, QQQ closed above its " + lineName; }
        else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold TQQQ: week end, QQQ closed under its " + lineName; }
      }
      if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: sig[i], center: centerLine(sig, W, i, useMed) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price" }, { key: "center", label: lineName }] };
  }
}`;

// #19 Golden/Death cross 50/200 on QQQ → TQQQ/cash. Since 27 November 2026 the defaults are the user's pick on the map of 2010-2025 rerun with the drawdown taken at
// every close ("set these defaults"): the fast line over 73 days, 45.0% a year with $80K and $3K a
// month, max drawdown 69.9% (75 days: 43.8%, 69.9%).
CODE[19] = `{
  name: "Golden/Death Cross 50/200 → TQQQ/cash",
  params: [{ id: "fast", label: "Fast window", text: "Hold TQQQ while QQQ's fast line, over {} days, is above its slow line.", options:
      Array.from({ length: 146 }, (_, k) => 5 + k), default: 73 },
           { id: "slow", label: "Slow window", text: "The slow line covers the last {} days.", options:
      Array.from({ length: 14 }, (_, k) => 50 + 10 * k).concat(Array.from({ length: 40 }, (_, k) => 181 + k), Array.from({ length: 8 }, (_, k) => 230 + 10 * k), Array.from({ length: 100 }, (_, k) => 301 + k)), default: 335 },
           { id: "stat", label: "Center line", text: "Use the {} for both lines.", options: [{ value: "sma", label: "Moving average" }, { value: "median", label: "Median" }], default: "median" }],
  columns: [{ key: "fastLine", label: "Fast line", tip: "QQQ's average or median close over the fast window." },
             { key: "slowLine", label: "Slow line", tip: "QQQ's average or median close over the slow window.\\nThe rule holds TQQQ while the fast line is above it." },
             { key: "assetPrice", label: "QQQ", tip: "QQQ's close." }],
  run(data, p) {
    const log = [], F = p.fast, S = p.slow, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const stat = useMed ? "median" : "average";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const maF = centerLine(sig, F, i, useMed), maS = centerLine(sig, S, i, useMed), px = lev[i], bull = maS > 0 && maF > maS;
      if (bull && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: the " + F + "-day " + stat + " crossed above the " + S + "-day"; }
      else if (!bull && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = "Sold TQQQ: the " + F + "-day " + stat + " crossed under the " + S + "-day"; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, fastLine: maF, slowLine: maS, assetPrice: sig[i] });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price" }, { key: "fastLine", label: F + "-day " + stat }, { key: "slowLine", label: S + "-day " + stat }] };
  }
}`;

// #20 Volatility targeting: hold TQQQ scaled so trailing vol ≈ target; rest cash. Rebalance monthly. Since 27 November 2026 the defaults are the user's pick on the map of 2010-2025 rerun with the drawdown taken at
// every close ("set these defaults"): 47.5% a year
// over 20 days, 40.3% a year with $80K and $3K a month, max drawdown 58.3% (65% over 10 days: 43.1%, 74.8%).
CODE[20] = `{
  name: "Vol-target TQQQ (scale to target vol)",
  params: [{ id: "target", label: "Target vol (%/yr)", text: "Size TQQQ so the holding swings about {} a year.", unit: "%", options:
      Array.from({ length: 111 }, (_, k) => +(5 + 0.5 * k).toFixed(1)).concat(Array.from({ length: 40 }, (_, k) => 61 + k)), default: 47.5 },
           { id: "lookback", label: "Vol lookback (days)", text: "Measure the swings over the last {} days.", options:
      Array.from({ length: 246 }, (_, k) => 5 + k), default: 20 }],
  columns: [{ key: "share", label: "TQQQ share", tip: "Share of the account in TQQQ at the close." },
             { key: "vol", label: "Volatility", tip: "TQQQ's volatility over the lookback, as a yearly rate.\\nEach month the TQQQ share is reset to the target divided by it, at most 100%." },
             { key: "target", label: "Target", tip: "The target volatility setting." }],
  run(data, p) {
    const log = [], lev = data.tqqq, L = p.lookback, tgt = p.target / 100;
    // Annualised volatility of TQQQ's daily returns over the lookback ending on day j.
    const volAt = j => {
      let m = 0, c = 0; const r = [];
      for (let k = Math.max(1, j - L + 1); k <= j; k++) { if (lev[k] > 0 && lev[k - 1] > 0) { const ret = lev[k] / lev[k - 1] - 1; r.push(ret); m += ret; c++; } }
      m = c ? m / c : 0; let v = 0; for (const x of r) v += (x - m) * (x - m);
      return c ? Math.sqrt(v / c) * Math.sqrt(252) : 0;
    };
    let cash = p.initial, sh = 0, prevMonth = null, w = 0;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      const px = lev[i], newMonth = prevMonth === null || month !== prevMonth;
      prevMonth = month;
      if (newMonth && px > 0) {
        const v = volAt(i);
        const targetW = v > 0 ? Math.max(0, Math.min(1, tgt / v)) : 0;
        const total = sh * px + cash;
        sh = (total * targetW) / px; cash = total - sh * px; w = targetW; action = "rebalance";
        note = "Rebalanced to " + Math.round(targetW * 100) + "% TQQQ: volatility " + Math.round(v * 100) + "% against the " + p.target + "% target";
      }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "rebalance" || logDay) {
        const total = sh * px + cash;
        log.push({ date: data.dates[i], value: total, price: px, contributed: contributed, action: action, weight: w,
          held: sh > 0 ? (cash > total * 0.001 ? "TQQQ + CASH" : "TQQQ") : "CASH", note: note,
          share: total > 0 ? sh * px / total * 100 : 0, vol: volAt(i) * 100, target: p.target });
      }
    }
    return { log, lines: [{ key: "share", label: "TQQQ share", unit: "%" }, { key: "vol", label: L + "-day volatility", unit: "%", priceKey: "price" },
      { key: "target", label: "Target (" + p.target + "%)", unit: "%" }] };
  }
}`;

// #22 Connors RSI(2) dip-buy within a 200-SMA uptrend. Since 27 November 2026 the defaults are the user's pick on the map
// of 2010-2025 rerun with the drawdown taken at every close: buy under RSI(2) 19.3, sell over 95.9, the line a moving
// average (were 20, 95 and the median); 41.5% a year with $80K and $3K a month, max drawdown 46.9% (before: 37.6%,
// 64.4%). 19.3 and 95.9 join the half steps.
CODE[22] = `{
  name: "Connors RSI(2) dip-buy (200SMA trend)",
  params: [{ id: "buy", label: "Buy RSI(2) below", text: "Buy TQQQ when QQQ's RSI(2) drops under {} while QQQ is above its 200-day line.", options:
      Array.from({ length: 100 }, (_, k) => +(0.5 + 0.5 * k).toFixed(1)).concat(19.3).sort((a, b) => a - b), default: 19.3 },
           { id: "sell", label: "Sell RSI(2) above", text: "Sell when RSI(2) rises over {}, or when QQQ closes under the line.", options:
      Array.from({ length: 120 }, (_, k) => +(40 + 0.5 * k).toFixed(1)).concat(95.9).sort((a, b) => a - b), default: 95.9 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's 200-day moving average or median.\\nThe Center line setting picks which." },
             { key: "rsi", label: "RSI(2)", tip: "QQQ's 2-day RSI, from 0 to 100." },
             { key: "rsiBuyLine", label: "RSI buy", tip: "The QQQ close that would put RSI(2) at the buy level today.\\nA close under it buys, if QQQ is above its center line." },
             { key: "rsiSellLine", label: "RSI sell", tip: "The QQQ close that would put RSI(2) at the sell level today.\\nA close above it sells." }],
  run(data, p) {
    const log = [], W = 200, RW = 2, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
${RSI_LEVEL_SNIPPET}
    const RSI_ON = true;   // the RSI is this rule itself: no setting turns it off
${QQQ_RSI_CHART_SNIPPET}
    const seed = Math.max(1, p.startIdx - 30);
    let ag = 0, al = 0;
    for (let i = seed; i < seed + RW && i <= p.startIdx; i++) { const d = sig[i] - sig[i - 1]; if (d > 0) ag += d; else al -= d; }
    ag /= RW; al /= RW;
    for (let i = seed + RW; i < p.startIdx; i++) { const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0; ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW; }
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fired;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const rsiBuyLine = rsiLevel(sig[i - 1], ag, al, RW, p.buy), rsiSellLine = rsiLevel(sig[i - 1], ag, al, RW, p.sell);
      const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
      ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW;
      const rsi = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      const sma = centerLine(sig, W, i, useMed), px = lev[i], up = sma > 0 && sig[i] > sma;
      if (up && !invested && rsi < p.buy && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: RSI(2) under " + p.buy + ", QQQ above its " + lineName; fired = aboveLine(i - 1) ? RSI_PANEL : PRICE_PANEL; }
      else if (invested && (!up || rsi > p.sell)) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = up ? "Sold TQQQ: RSI(2) over " + p.sell : "Sold TQQQ: QQQ closed under its " + lineName; fired = up ? RSI_PANEL : PRICE_PANEL; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: sig[i], center: sma, rsiBuyLine: rsiBuyLine, rsiSellLine: rsiSellLine,
          rsi: rsi, rsiBuy: p.buy, rsiSell: p.sell, ...(fired ? { firedBy: fired } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price", group: PRICE_PANEL }, { key: "center", label: lineName, group: PRICE_PANEL },
      { key: "rsi", label: RSI_PANEL, unit: "num", group: RSI_PANEL, priceKey: "assetPrice", tall: true },
      { key: "rsiBuy", label: "Buy under " + p.buy, unit: "num", group: RSI_PANEL, priceKey: "rsiBuyLine" },
      { key: "rsiSell", label: "Sell over " + p.sell, unit: "num", group: RSI_PANEL, priceKey: "rsiSellLine" }] };
  }
}`;

// #23 TFTLT: QQQ 200SMA → TQQQ, RSI(10) overheat exit + cool-gate re-entry. Since 27 November 2026 the defaults are the
// user's pick on the map of 2010-2025 rerun with the drawdown taken at every close ("set these two as default"): the
// exit at RSI(10) 81 and the line a moving average (were 85 and the median); 41.6% a year with $80K and $3K a month,
// max drawdown 54.8% (before: 39.3%, 62.1%).
CODE[23] = `{
  name: "200-day SMA + RSI exit & re-entry",
  params: [{ id: "oh", label: "Overheat exit RSI(10) ≥", text: "Sell TQQQ when QQQ's RSI(10) reaches {}, even above the line.", options:
      Array.from({ length: 100 }, (_, k) => +(50 + 0.5 * k).toFixed(1)).concat([{ value: 100, label: "Off" }]), default: 81 },
           { id: "cool", label: "Cool-gate re-entry RSI(10) <", text: "Then buy back only once RSI(10) is under {}.", options:
      Array.from({ length: 160 }, (_, k) => +(20 + 0.5 * k).toFixed(1)).concat([{ value: 100, label: "Off" }]), default: 60 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's 200-day moving average or median.\\nThe Center line setting picks which." },
             { key: "rsi", label: "RSI(10)", tip: "QQQ's 10-day RSI, from 0 to 100." },
             { key: "overheatLine", label: "Overheat line", tip: "The QQQ close that would put RSI(10) at the overheat level today.\\nA close above it sells." },
             { key: "coolLine", label: "Cool line", tip: "The QQQ close that would put RSI(10) at the cool level today.\\nWhile out, a close under it buys back, if QQQ is above its center line." }],
  run(data, p) {
    const log = [], W = 200, RW = 10, sig = data.qqq, lev = data.tqqq;
${CENTER_LINE_SNIPPET}
${RSI_LEVEL_SNIPPET}
    const OH_ON = p.oh < 100, COOL_ON = p.cool < 100, RSI_ON = OH_ON || COOL_ON;
${QQQ_RSI_CHART_SNIPPET}
    const seed = Math.max(1, p.startIdx - 40);
    let ag = 0, al = 0;
    for (let i = seed; i < seed + RW && i <= p.startIdx; i++) { const d = sig[i] - sig[i - 1]; if (d > 0) ag += d; else al -= d; }
    ag /= RW; al /= RW;
    for (let i = seed + RW; i < p.startIdx; i++) { const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0; ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW; }
    let cash = p.initial, sh = 0, invested = false, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fired;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const overheatLine = rsiLevel(sig[i - 1], ag, al, RW, p.oh), coolLine = rsiLevel(sig[i - 1], ag, al, RW, p.cool);
      const d = sig[i] - sig[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
      ag = (ag * (RW - 1) + g) / RW; al = (al * (RW - 1) + l) / RW;
      const rsi = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      const sma = centerLine(sig, W, i, useMed), px = lev[i], up = sma > 0 && sig[i] > sma;
      const wantIn = up && rsi < p.oh && (invested || rsi < p.cool);
      if (wantIn && !invested && px > 0) { sh = cash / px; cash = 0; invested = true; action = "buy"; note = "Bought TQQQ: " + (p.cool < 100 ? "RSI(10) under " + p.cool + ", " : "") + "QQQ above its " + lineName; fired = RSI_ON && aboveLine(i - 1) ? RSI_PANEL : PRICE_PANEL; }
      else if (!wantIn && invested) { cash = sh * px; sh = 0; invested = false; action = "sell"; note = up ? "Sold TQQQ: RSI(10) reached " + p.oh : "Sold TQQQ: QQQ closed under its " + lineName; fired = RSI_ON && up ? RSI_PANEL : PRICE_PANEL; }
      else if (invested && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action,
          held: invested ? "TQQQ" : "CASH", note: note, assetPrice: sig[i], center: sma, overheatLine: overheatLine, coolLine: coolLine,
          rsi: rsi, ...(OH_ON ? { rsiSellLevel: p.oh } : {}), ...(COOL_ON ? { rsiBuyLevel: p.cool } : {}), ...(fired ? { firedBy: fired } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price", group: PRICE_PANEL }, { key: "center", label: lineName, group: PRICE_PANEL },
      ...(RSI_ON ? [{ key: "rsi", label: RSI_PANEL, unit: "num", group: RSI_PANEL, priceKey: "assetPrice", tall: true }] : []),
      ...(OH_ON ? [{ key: "rsiSellLevel", label: "Sell at " + p.oh, unit: "num", group: RSI_PANEL, priceKey: "overheatLine" }] : []),
      ...(COOL_ON ? [{ key: "rsiBuyLevel", label: "Buy under " + p.cool, unit: "num", group: RSI_PANEL, priceKey: "coolLine" }] : [])] };
  }
}`;

// #24 200SMA + Bodyguard (delever to QQQ, GTFO to cash). Since 27 November 2026 the defaults are the user's pick on the
// map of 2010-2025 rerun with the drawdown taken at every close: no swap to QQQ, all cash at 14.6% above the line (were
// 8.5% and 15%); 48.2% a year with $80K and $3K a month, max drawdown 44.2% (before: 44.6%, 38.0%). 14.6 joins the
// half steps.
CODE[24] = `{
  name: "200SMA + Bodyguard (delever/GTFO)",
  params: [{ id: "delev", label: "Delever→QQQ at (% above line)", text: "Switch TQQQ to QQQ when QQQ closes {} above its line.", unit: "%", options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 151 }, (_, k) => +(5 + 0.5 * k).toFixed(1))), default: 0 },
           { id: "gtfo", label: "Sell→cash at (% above line)", text: "Sell everything to cash when it closes {} above it.", unit: "%", options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 181 }, (_, k) => +(10 + 0.5 * k).toFixed(1)).concat(14.6).sort((a, b) => a - b)), default: 14.6 },
           { id: "window", label: "Window", text: "Below the line, hold cash. The line covers the last {} days.", options:
      [5].concat(Array.from({ length: 11 }, (_, k) => 10 + 10 * k), Array.from({ length: 108 }, (_, k) => 113 + k), Array.from({ length: 31 }, (_, k) => 226 + k), Array.from({ length: 20 }, (_, k) => 260 + 10 * k), Array.from({ length: 30 }, (_, k) => 451 + k), [490, 500]), default: 160 },
           ${STAT_PARAM_MEDIAN_SNIPPET}],
  columns: [{ key: "assetPrice", label: "QQQ", tip: "QQQ's close: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "QQQ's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
             { key: "delevLine", label: "Delever line", tip: "Where QQQ must close to switch from TQQQ to QQQ: the center plus the delever setting." },
             { key: "cashLine", label: "Cash line", tip: "Where QQQ must close to sell everything: the center plus the cash setting." }],
  run(data, p) {
    const log = [], W = p.window, sig = data.qqq;
${CENTER_LINE_SNIPPET}
    let cash = p.initial, shT = 0, shQ = 0, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average");
    const delevName = "the delever line (+" + p.delev + "%)", cashName = "the cash line (+" + p.gtfo + "%)";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_TQQQ_QQQ_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), q = sig[i], aboveBy = sma > 0 ? (q / sma - 1) * 100 : 0;
      let want;
      if (sma <= 0 || q <= 0 || q < sma) want = "cash";
      else if (p.gtfo > 0 && aboveBy >= p.gtfo) want = "cash";
      else if (p.delev > 0 && aboveBy >= p.delev) want = "qqq";
      else want = "tqqq";
      const pxT = data.tqqq[i], pxQ = data.qqq[i], cur = shT > 0 ? "tqqq" : (shQ > 0 ? "qqq" : "cash");
      if (want !== cur && pxT > 0 && pxQ > 0) {
        cash += shT * pxT + shQ * pxQ; shT = 0; shQ = 0;
        if (want === "tqqq") { shT = cash / pxT; cash = 0; } else if (want === "qqq") { shQ = cash / pxQ; cash = 0; }
        action = want === "cash" ? "sell" : cur === "cash" ? "buy" : "switch";
        const why = want === "cash" ? (q < sma ? "QQQ closed under its " + lineName : "QQQ closed above " + cashName)
          : want === "qqq" ? (cur === "tqqq" ? "QQQ closed above " + delevName : "QQQ closed back under " + cashName)
          : cur === "qqq" ? "QQQ closed back under " + delevName : "QQQ closed above its " + lineName;
        note = (action === "sell" ? "Sold " + cur.toUpperCase() : action === "buy" ? "Bought " + want.toUpperCase() : "Switched to " + want.toUpperCase()) + ": " + why;
      } else if (cash > 0) {
        if (want === "tqqq" && pxT > 0) { shT += cash / pxT; cash = 0; }
        else if (want === "qqq" && pxQ > 0) { shQ += cash / pxQ; cash = 0; }
      }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "switch" || action === "sell" || logDay)
        log.push({ date: data.dates[i], value: shT * pxT + shQ * pxQ + cash, price: pxT, contributed: contributed, action: action,
          held: shT > 0 ? "TQQQ" : shQ > 0 ? "QQQ" : "CASH", note: note, assetPrice: q, center: sma,
          ...(p.delev > 0 ? { delevLine: sma * (1 + p.delev / 100) } : {}), ...(p.gtfo > 0 ? { cashLine: sma * (1 + p.gtfo / 100) } : {}) });
    }
    return { log, lines: [{ key: "assetPrice", label: "QQQ price" }, { key: "center", label: lineName },
      ...(p.delev > 0 ? [{ key: "delevLine", label: "Delever line (+" + p.delev + "%)" }] : []), ...(p.gtfo > 0 ? [{ key: "cashLine", label: "Cash line (+" + p.gtfo + "%)" }] : [])] };
  }
}`;

// #25 Always-invested: 200SMA → TQQQ else QQQ (park in unleveraged, not cash). Since 27 November 2026 the defaults are
// the user's pick on the map of 2010-2025 rerun with the drawdown taken at every close: SOXX against its 280-day moving
// average, SOXX held under it (were QQQ and its 160-day median); 52.9% a year with $80K and $3K a month, max drawdown
// 61.1% (before: 42.5%, 58.7%).
CODE[25] = `{
  name: "200SMA → TQQQ else QQQ (always in)",
  params: [{ id: "signal", label: "Signal / park", text: "Watch {} against its line, and hold it while it is below.", options: ${fundOptionsSrc(["qqq", "spy"], LONG_FUNDS)}, default: "soxx" },
           { id: "lev", label: "Fund held", text: "Hold {} while it is above.", options: ${fundOptionsSrc(["tqqq", "qld", "sso", "spxl"], LONG_FUNDS)}, default: "tqqq" },
           { id: "window", label: "Window", text: "The line covers the last {} days.", options:
      Array.from({ length: 32 }, (_, k) => 5 + k).concat(Array.from({ length: 8 }, (_, k) => 40 + 10 * k), Array.from({ length: 108 }, (_, k) => 113 + k), Array.from({ length: 31 }, (_, k) => 226 + k), Array.from({ length: 25 }, (_, k) => 260 + 10 * k)), default: 280 },
           ${STAT_PARAM_SNIPPET}],
  columns: [{ key: "assetPrice", label: "Signal", tip: "Close of the fund you watch: the price the rule compares with the center line." },
             { key: "center", label: "Center", tip: "The watched fund's moving average or median over the number of days you set.\\nThe Center line setting picks which.\\nAbove it the strategy holds the leveraged fund, under it the watched fund." }],
  run(data, p) {
    const log = [], W = p.window, sig = data[p.signal], lev = data[p.lev];
${CENTER_LINE_SNIPPET}
    let cash = p.initial, shLev = 0, shPark = 0, state = "park", prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4));
    const lineName = W + "-day " + (useMed ? "median" : "average"), sigName = p.signal.toUpperCase(), levName = p.lev.toUpperCase();
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_LEV_PARK_TO_COVER}
      }
      prevMonth = month;
      const sma = centerLine(sig, W, i, useMed), pxL = lev[i], pxP = sig[i], want = (sma > 0 && sig[i] > sma) ? "lev" : "park";
      if (want !== state && pxL > 0 && pxP > 0) {
        const fromCash = shLev === 0 && shPark === 0;
        cash += shLev * pxL + shPark * pxP; shLev = 0; shPark = 0;
        if (want === "lev") shLev = cash / pxL; else shPark = cash / pxP;
        cash = 0; state = want; action = fromCash ? "buy" : "switch";
        note = (fromCash ? "Bought " : "Switched to ") + (want === "lev" ? levName : sigName) + ": " + sigName + " closed " + (want === "lev" ? "above" : "under") + " its " + lineName;
      } else if (cash > 0) {
        if (state === "lev" && pxL > 0) { shLev += cash / pxL; cash = 0; }
        else if (state === "park" && pxP > 0) { shPark += cash / pxP; cash = 0; }
      }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "switch" || logDay)
        log.push({ date: data.dates[i], value: shLev * pxL + shPark * pxP + cash, price: pxL, contributed: contributed, action: action,
          held: shLev > 0 ? levName : shPark > 0 ? sigName : "CASH", note: note, assetPrice: pxP, center: sma });
    }
    return { log, lines: [{ key: "assetPrice", label: sigName + " price" }, { key: "center", label: lineName }] };
  }
}`;

// #26 Median overextension 250d (hand-picked): sell when price runs >55% above its
// 250-day rolling median, hold otherwise. An overextension filter, NOT a trend
// filter — it only ever exits on strength, so it rides every crash to the bottom. Since 27 November 2026 the defaults
// are the user's pick on the map of 2010-2025: SOXS while overextended, at 54% over the 240-day median (were cash, 55%,
// 250 days); 83.6% a year with $80K and $3K a month, max drawdown 81.3% (before: 59.5%, 81.3%).
CODE[26] = `{
  name: "Median overextension 250d",
  params: [
    { id: "asset", label: "Fund traded", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "park", label: "Held when out", text: "Hold {} while it is overextended.", default: "soxs", options: ${fundOptionsSrc(["cash", "qqq", "spy", "sso", "qld"], OUT_FUNDS)} },
    { id: "threshold", label: "Sell when above line (%)", text: "It is overextended when it closes {} above its line.", unit: "%", default: 54, options:
      Array.from({ length: 191 }, (_, k) => 10 + k) },
    ${STAT_PARAM_MEDIAN_SNIPPET},
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 240, options:
      [5].concat(Array.from({ length: 20 }, (_, k) => 10 + 10 * k), Array.from({ length: 82 }, (_, k) => 209 + k), Array.from({ length: 21 }, (_, k) => 300 + 10 * k)) },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,7,8] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1] }
  ],
  columns: [
    { key: "assetPrice", label: "Price", tip: "The traded fund's close: the price the rule compares with the center line." },
    { key: "medianPrice", label: "Center", tip: "The traded fund's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
    { key: "overPct", label: "Over line", tip: "How far the close is above (+) or below (−) the center line, in %.\\nAbove your sell level the strategy sells.\\nAt or under it, the strategy holds the fund you trade." },
    { key: "sellLevel", label: "Sell level", tip: "The center line plus your sell %.\\nA close above it sells.\\nA close back under it buys back." }
  ],
  run(data, p) {
    const log = [];
    const px = data[p.asset] || data.tqqq;
    const W = p.window || 250;
    const thr = (p.threshold || 0) / 100;
    const useMed = p.stat !== "sma", CN = useMed ? "median" : "avg";
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    // Rolling sorted window: binary insert/remove, one in one out per day — never re-sorted.
    const win = []; let wSum = 0;
    const lowerBound = v => {
      let lo = 0, hi = win.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; }
      return lo;
    };
    const ins = v => { win.splice(lowerBound(v), 0, v); wSum += v; };
    const rem = v => { const j = lowerBound(v); if (j < win.length && win[j] === v) { win.splice(j, 1); wSum -= v; } };
    for (let k = Math.max(0, p.startIdx - W + 1); k < p.startIdx; k++) if (px[k] > 0) ins(px[k]);
    let cash = p.initial, shares = 0, held = "cash";
    let invested = p.initial, prevMonth = null;
    let median = 0, over = 0;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4), 10);
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (px[i] > 0) ins(px[i]);
      const out = i - W;
      if (out >= 0 && px[out] > 0) rem(px[out]);
      const m = win.length;
      median = m === 0 ? 0 : (useMed ? (m % 2 ? win[(m - 1) >> 1] : (win[m / 2 - 1] + win[m / 2]) / 2) : wSum / m);
      over = median > 0 && px[i] > 0 ? px[i] / median - 1 : 0;
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }
      prevMonth = month;
      let want = held;
      if (median > 0 && px[i] > 0) want = over > thr ? p.park : p.asset;
      if (want !== held) {
        const oldPx = priceOf(held, i);
        if (held !== "cash" && oldPx > 0) {
          const gross = shares * oldPx, f = gross * cost;
          cash += gross - f; fee += f; shares = 0;
        }
        const newPx = priceOf(want, i);
        if (want !== "cash" && newPx > 0) {
          const f = cash * cost;
          shares = (cash - f) / newPx; fee += f; cash = 0;
        }
        action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
        note = "price " + (over >= 0 ? "+" : "−") + Math.abs(over * 100).toFixed(1) + "% vs " + W + "d " + CN;
        held = want;
      } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost;
        shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
      }
      const hp = priceOf(held, i);
      const stockVal = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === p.startIdx) action = "start";
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          assetPrice: px[i], medianPrice: median, overPct: over * 100,
          sellLevel: median * (1 + thr)
        });
      }
    }
    const stretched = over > thr;
    const pctStr = (over >= 0 ? "+" : "−") + Math.abs(over * 100).toFixed(2) + "%";
    const A = p.asset.toUpperCase(), K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    return {
      log: log,
      lines: [
        { key: "assetPrice", label: A + " price" },
        { key: "medianPrice", label: W + "-day " + CN },
        { key: "sellLevel", label: "Overextended (+" + (p.threshold || 0) + "%)" }
      ],
      signals: {
        cards: [
          { label: A + " vs " + W + "-day " + CN,
            value: (stretched ? "▲ " : "") + pctStr,
            tone: stretched ? "bad" : "good",
            icon: stretched ? "trendUp" : "activity",
            sub: (px[p.endIdx] || 0).toFixed(2) + " vs " + median.toFixed(2) + " " + CN,
            tip: "How far " + A + "'s last close is above or below its " + W + "-day " + CN + ".\\nUnder the sell trigger the strategy stays invested.\\nOver it the price is stretched and the strategy steps aside." },
          { label: "Sell trigger",
            value: "+" + (p.threshold || 0) + "%",
            icon: "flag",
            sub: stretched ? "exceeded — out of " + A : (Math.max(0, thr - over) * 100).toFixed(1) + " pts of headroom left",
            tip: "The exit level.\\nA close this far above the line sells to " + K + ".\\nBack below it, the strategy buys " + A + " again." },
          { label: "Held when out",
            value: K,
            icon: "shield",
            sub: p.park === "cash" ? "earning " + (p.cashRate || 0) + "%/yr" : "stays in the market while out",
            tip: "Where the money sits after a sell.\\nCash earns the cash interest you set. A fund stays in the market." }
        ],
        decision: {
          action: stretched ? (K === "cash" ? "Stay in cash" : "Buy " + K) : "Buy " + A,
          note: stretched ? "price is more than " + (p.threshold || 0) + "% above its " + CN : "price is within the normal band",
          tone: stretched ? "bad" : "good",
          reasons: [{
            name: "Median overshoot",
            val: A + " " + pctStr + " vs " + W + "d " + CN,
            tag: stretched ? "out · " + K : "in · " + A,
            lean: stretched ? (K === "cash" ? "cash" : "out") : "buy"
          }]
        }
      }
    };
  }
}`;

// Books for the library strategies that hold a mix of funds at once (#7,
// #14): shares per fund plus cash, moved toward target weights at a close.
// Shared SOURCE like the snippets above, interpolated into each run() so the
// executed text stays self-contained. It carries WITHDRAWAL_RULE's text, so
// upgradeWithdrawalHandling leaves these strategies alone.
const MIX_RATES_SNIPPET = `    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;`;
const MIX_BOOKS_SNIPPET = `${MIX_RATES_SNIPPET}
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    const sh = {}, holdings = [];
    let cash = p.initial, invested = p.initial, feesPaid = 0;
    const worth = (i) => Object.keys(sh).reduce((s, f) => s + sh[f] * priceOf(f, i), cash);
    const heldText = () => Object.keys(sh).filter(f => sh[f] > 0).map(f => f.toUpperCase()).join("+") || "CASH";
    const names = (funds) => funds.map(f => f.toUpperCase()).join("+");
    // The fund worth the most today, for the row's price.
    const mainFund = (i) => Object.keys(sh).filter(f => sh[f] > 0).sort((a, b) => sh[b] * priceOf(b, i) - sh[a] * priceOf(a, i))[0] || null;
    // A target is { fund: weight }, and what the weights leave over is cash.
    // moveTo reaches it at today's close: it sells what sits above its weight,
    // then buys what sits under. With one trade per day, a day that sold buys
    // nothing, and the buys wait for the next close (waiting, queued). That
    // next close only buys (buysOnly): prices have moved overnight, and
    // selling again would push the buys back another day.
    function moveTo(target, i, oneTradePerDay, buysOnly) {
      const total = worth(i), sold = [], bought = [];
      let fee = 0;
      if (!buysOnly) for (const f of Object.keys(sh)) {
        const px = priceOf(f, i), keep = (target[f] || 0) * total, over = sh[f] * px - keep;
        if (px > 0 && sh[f] > 0 && over > total * 1e-9) {
          const charge = over * cost;
          sh[f] = keep > 0 ? sh[f] - over / px : 0; cash += over - charge; fee += charge; sold.push(f);
        }
      }
      const total2 = worth(i);
      const under = (f) => target[f] * total2 - (sh[f] || 0) * priceOf(f, i);
      const queued = Object.keys(target).filter(f => target[f] > 0 && priceOf(f, i) > 0 && under(f) > total2 * 1e-9);
      const waiting = !!oneTradePerDay && sold.length > 0 && queued.length > 0;
      if (!waiting) for (const f of queued) {
        const spend = Math.min(cash, under(f));
        if (spend > 0) { const charge = spend * cost; sh[f] = (sh[f] || 0) + (spend - charge) / priceOf(f, i); cash -= spend; fee += charge; bought.push(f); }
      }
      feesPaid += fee;
      return { sold: sold, bought: bought, fee: fee, waiting: waiting, queued: waiting ? queued : [] };
    }
    // New money on a day without a trade goes in by the target's weights.
    function deploy(amt, target, i) {
      let fee = 0;
      for (const f of Object.keys(target)) {
        const px = priceOf(f, i), spend = Math.min(cash, amt * target[f]);
        if (px > 0 && spend > 0) { const charge = spend * cost; sh[f] = (sh[f] || 0) + (spend - charge) / px; cash -= spend; fee += charge; }
      }
      feesPaid += fee;
      return fee;
    }
    // ${WITHDRAWAL_RULE}
    // Every fund held is sold in the same proportion.
    function cover(i) {
      const held = Object.keys(sh).reduce((s, f) => s + sh[f] * priceOf(f, i), 0);
      const frac = held > 0 ? Math.min(1, -cash / (held * (1 - cost))) : 0;
      let fee = 0;
      for (const f of Object.keys(sh)) {
        const gross = sh[f] * frac * priceOf(f, i);
        if (gross > 0) { fee += gross * cost; cash += gross * (1 - cost); sh[f] = frac >= 1 ? 0 : sh[f] * (1 - frac); }
      }
      if (cash < 0) cash = 0;
      feesPaid += fee;
      return fee;
    }
    // The verb for what moved today. A day that only sold while its buys wait
    // is the first leg of a switch.
    const verbOf = (mv) => mv.sold.length && mv.bought.length ? "switch" : mv.bought.length ? "buy" : "sell";`;

// The three settings every mixed-fund strategy ends with. Their values are
// costs and execution, not rules, so Fit leaves them alone (fit: false).
// `splitDays`: the switch's default, over two days unless the user set an entry's to one close (#7); null leaves the
// setting out, for a strategy that always trades at one close (the Strategy blend follows its strategies at theirs).
const mixCostParams = (cashTip, splitDays = true) => `${splitDays === null ? '' : `{ id: "splitDays", label: "One trade per day", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: ${splitDays}, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ],
      tip: "Yes: a switch sells today and buys tomorrow. No: both at one close." },
    `}{ id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,7,8],
      tip: "${cashTip}" },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1],
      tip: "Charged on every buy and sell, as a share of the amount traded." }`;

// #7 Antonacci dual momentum, leveraged: at each month end, the stronger of
// SPY and QQQ over 12 months; if it beat cash over the same months, hold its
// 3× fund (SPXL or TQQQ), else cash. Cash stands in for T-bills, at the cash
// interest setting, which is also the return to beat. Since 26 November 2026 the defaults are the user's pick on the
// map of 2010 to 2025 ("set this as default"): 399 days, QLD when QQQ leads, SOXL when the better one earned less
// than cash (were 430, TQQQ and GLD). Since 30 November 2026 they are the user's next pick on that map ("set this as
// default"): 437 days, GLD when SPY leads, TQQQ when QQQ leads and when out, a switch at one close. $100K once on
// 2010-2025: 48.5% a year, max drawdown 69.9%, against 38.1% and 51.7% for their copy's settings before (399 days,
// SPY, QLD, TQQQ when out, two days). Since 2 December 2026 they are the user's pick on that map fitted at a 0.1% trading
// cost and shipped at 0.02% ("set this as default"): 250 days, BRKB when SPY leads, SOXL when out (TQQQ when QQQ leads,
// one close, as before); $100K once 57.3% a year, max drawdown 75.2%.
CODE[7] = `{
  name: "Antonacci dual momentum — SPY vs QQQ → SPXL/TQQQ or cash",
  params: [
    { id: "lookback", label: "Lookback (days)", text: "At each month end, compare SPY's and QQQ's returns over the last {} trading days.", default: 250, options:
      Array.from({ length: 21 }, (_, k) => 21 + 5 * k).concat(Array.from({ length: 253 }, (_, k) => 126 + k), Array.from({ length: 101 }, (_, k) => 380 + k), Array.from({ length: 6 }, (_, k) => 484 + 4 * k)),
      tip: "252 trading days is 12 months, the length Antonacci uses." },
    { id: "spFund", label: "When SPY leads", text: "If SPY did better, hold {}.", default: "brkb", options: ${fundOptionsSrc(["spxl", "sso", "spy"], LONG_FUNDS)},
      tip: "The fund held while SPY has the higher return." },
    { id: "nqFund", label: "When QQQ leads", text: "If QQQ did better, hold {}.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "qqq"], LONG_FUNDS)},
      tip: "The fund held while QQQ has the higher return." },
    { id: "park", label: "Held when out", text: "When the better one earned less than cash, hold {} instead.", default: "soxl", options: ${fundOptionsSrc(["cash", "gld"], OUT_FUNDS)},
      tip: "Cash earns the cash interest, standing in for T-bills." },
    ${mixCostParams("Yearly rate earned on money held in cash, like T-bills.\\nIt is also the return the better fund must beat.", false)}
  ],
  columns: [
    { key: "spyRet", label: "SPY return", tip: "SPY's return over the lookback, in %." },
    { key: "qqqRet", label: "QQQ return", tip: "QQQ's return over the lookback, in %." },
    { key: "hurdleRet", label: "Cash return", tip: "What cash earned over the same days at the cash interest, in %.\\nThis is the return to beat." }
  ],
  run(data, p) {
    const log = [], L = +p.lookback || 252;
${MIX_BOOKS_SNIPPET}
${NEXT_DATE_SNIPPET}
    const hurdle = Math.pow(1 + (p.cashRate || 0) / 100, L / 252) - 1;
    const span = L === 252 ? "12-month" : L + "-day";
    const ret = (arr, i) => i - L >= 0 && arr[i - L] > 0 && arr[i] > 0 ? arr[i] / arr[i - L] - 1 : NaN;
    const pct = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1) + "%";
    const isMonthEnd = (i) => nextDate(i).slice(0, 7) !== data.dates[i].slice(0, 7);
    // The month-end decision: the leader, and its fund or the park.
    const decide = (i) => {
      const s = ret(data.spy, i), q = ret(data.qqq, i);
      if (!(s === s && q === q)) return null;
      const lead = q > s ? "QQQ" : "SPY", r = Math.max(s, q);
      const fund = r > hurdle ? (lead === "QQQ" ? p.nqFund : p.spFund) : p.park;
      const reason = r > hurdle
        ? lead + " led over " + span + ", " + pct(r) + " vs " + (lead === "QQQ" ? "SPY " + pct(s) : "QQQ " + pct(q)) + ", above cash's " + pct(hurdle)
        : lead + " led over " + span + " with " + pct(r) + ", under cash's " + pct(hurdle);
      return { fund: fund, why: reason, date: data.dates[i] };
    };
    // The last month end before the Entry decides what the Entry holds.
    let pick = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (isMonthEnd(j)) { pick = decide(j); break; }
    let applied = null, waiting = false, pendingKey = null, why = pick ? "month end " + pick.date + " (before the Entry): " + pick.why : "";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
        if (cash < 0) { const was = heldText(); fee += cover(i); note = "withdrawal — sold " + was; }
      }
      if (isMonthEnd(i)) {
        const d = decide(i);
        if (d && (!pick || d.fund !== pick.fund)) why = "month end: " + d.why;
        if (d) pick = d;
      }
      const fund = pick ? pick.fund : p.park, target = fund === "cash" ? {} : { [fund]: 1 }, key = JSON.stringify(target);
      if (key !== applied || waiting) {
        const first = applied === null, mv = moveTo(target, i, p.splitDays, waiting && key === pendingKey);
        fee += mv.fee; waiting = mv.waiting; pendingKey = waiting ? key : null;
        if (!waiting) applied = key;
        if (mv.sold.length || mv.bought.length) {
          action = first ? "start" : verbOf(mv);
          const moved = (mv.sold.length ? "Sold " + names(mv.sold) : "") + (mv.sold.length && mv.bought.length ? ", bought " : mv.bought.length ? "Bought " : "") + (mv.bought.length ? names(mv.bought) : "");
          note = moved + ": " + why + (mv.waiting ? "; buys " + names(mv.queued) + " at the next close" : "");
        }
      } else if (contributed > 0) fee += deploy(contributed, target, i);
      holdings.push({ date: data.dates[i], h: Object.assign({}, sh), cash: cash });
${WEEKLY_MONTH_END_SNIPPET}
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        const value = worth(i), main = mainFund(i), s = ret(data.spy, i), q = ret(data.qqq, i);
        log.push({ date: data.dates[i], value: value, action: action, note: note, held: heldText(),
          price: main ? priceOf(main, i) : 0, holdingsValue: value - cash, cash: cash, contributed: contributed,
          invested: invested, fee: fee, feesPaid: feesPaid,
          ...(s === s ? { spyRet: s * 100 } : {}), ...(q === q ? { qqqRet: q * 100 } : {}), hurdleRet: hurdle * 100,
          // The close that puts each fund's return on the hurdle: the return lines name it in brackets.
          spyHurdlePx: i - L >= 0 && data.spy[i - L] > 0 ? data.spy[i - L] * (1 + hurdle) : null, qqqHurdlePx: i - L >= 0 && data.qqq[i - L] > 0 ? data.qqq[i - L] * (1 + hurdle) : null });
      }
    }
    return { log, holdings, lines: [
      { key: "spyRet", label: "SPY " + span + " return", unit: "%", priceKey: "spyHurdlePx" },
      { key: "qqqRet", label: "QQQ " + span + " return", unit: "%", priceKey: "qqqHurdlePx" },
      { key: "hurdleRet", label: "Cash over the same days", unit: "%" }] };
  }
}`;

// #14 Three-phase (a TradingView script, 3PH): SPY's +4% and −3% bands around
// its 200-day SMA. Phase one holds TQQQ; after 366 days held, phase two holds
// 50% QLD + 50% gold; under the lower band, defensive holds 50% cash + 50%
// gold until the upper band buys TQQQ again. GLD stands in for GLDM, cash at
// the cash interest for SGOV. Its defaults are the user's map pick of 27
// November 2026, set after withDefaults below.
CODE[14] = `{
  name: "Three-phase SPY 200SMA +4/-3 → TQQQ, QLD + gold, cash + gold",
  params: [
    { id: "entry", label: "Buy band (% above)", text: "Buy TQQQ once SPY closes {} above its line.", unit: "%", default: 0.5, options:
      Array.from({ length: 101 }, (_, k) => +(0.1 * k).toFixed(1)),
      tip: "How far above its line SPY must close to buy TQQQ.\\nBetween the two bands nothing changes." },
    { id: "exit", label: "Defensive band (% below)", text: "Go defensive once SPY closes {} under it.", unit: "%", default: 7.5, options:
      Array.from({ length: 101 }, (_, k) => +(0.1 * k).toFixed(1)),
      tip: "How far under its line SPY must close." },
    { id: "window", label: "Window", text: "The line covers the last {} days.", default: 10, options:
      [5].concat(Array.from({ length: 11 }, (_, k) => 10 + 10 * k), Array.from({ length: 104 }, (_, k) => 117 + k), Array.from({ length: 28 }, (_, k) => 230 + 10 * k)),
      tip: "Trading days in SPY's line." },
    ${STAT_PARAM_MEDIAN_SNIPPET},
    { id: "holdDays", label: "Phase two after (days)", text: "After holding TQQQ {} days, move to phase two.", default: 640, options:
      Array.from({ length: 68 }, (_, k) => 30 + 5 * k).concat([366], Array.from({ length: 146 }, (_, k) => 370 + 5 * k)),
      tip: "Calendar days since TQQQ was bought.\\n366 makes the gain long-term for US taxes." },
    { id: "fund2", label: "Phase two fund", text: "Phase two holds {} as its stock part.", default: "qld", options: ${fundOptionsSrc(["qld", "tqqq", "qqq"], LONG_FUNDS.filter(fund => fund !== "gld"))},
      tip: "The stock part of phase two." },
    { id: "gold2", label: "Phase two gold (%)", text: "Phase two keeps {} in gold.", unit: "%", default: 100, options:
      Array.from({ length: 101 }, (_, k) => k),
      tip: "The share of phase two in GLD." },
    { id: "gold3", label: "Defensive gold (%)", text: "Defensive keeps {} in gold and the rest in cash.", unit: "%", default: 100, options:
      Array.from({ length: 101 }, (_, k) => k),
      tip: "The share of the defensive phase in GLD." },
    ${mixCostParams("Yearly rate earned on money held in cash, like SGOV.")}
  ],
  columns: [
    { key: "assetPrice", label: "SPY", tip: "SPY's close: the price the bands are read on." },
    { key: "center", label: "Center", tip: "SPY's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
    { key: "buyLine", label: "Buy line", tip: "Where SPY must close to buy TQQQ: the center plus the buy band." },
    { key: "defenseLine", label: "Defensive line", tip: "Where SPY must close to go defensive: the center minus the defensive band." },
    { key: "heldDays", label: "Days held", tip: "Calendar days since TQQQ was bought, in phase one." }
  ],
  run(data, p) {
    const log = [], W = p.window, sig = data.spy, up = 1 + p.entry / 100, dn = 1 - p.exit / 100;
${CENTER_LINE_SNIPPET}
${MIX_BOOKS_SNIPPET}
    const lineName = W + "-day " + (useMed ? "median" : "average");
    const fund2 = p.fund2 || "qld", g2 = (+p.gold2 || 0) / 100, g3 = (+p.gold3 || 0) / 100;
${DAY_NUMBER_SNIPPET}
    const daysSince = (i, d0) => dayNumber(data.dates[i]) - dayNumber(d0);
    const weights = (w) => Object.fromEntries(Object.entries(w).filter(([, x]) => x > 0));
    const targetOf = (ph) => ph === "one" ? { tqqq: 1 } : ph === "two" ? weights({ [fund2]: 1 - g2, gld: g2 }) : weights({ gld: g3 });
    const PHASE = { one: "phase one", two: "phase two", defense: "defensive" };
    // The phase and TQQQ's clock: the bands' state carries from the first day
    // SPY has a full window, replayed without trading up to the Entry.
    let phase = "defense", since = null;
    const step = (i, c) => {
      const s = sig[i];
      if (!(c > 0 && s > 0)) return "";
      if (phase === "defense" && s >= c * up) { phase = "one"; since = data.dates[i]; return "SPY closed " + p.entry + "% above its " + lineName; }
      if (phase !== "defense" && s <= c * dn) { phase = "defense"; since = null; return "SPY closed " + p.exit + "% under its " + lineName; }
      if (phase === "one" && daysSince(i, since) >= p.holdDays) { phase = "two"; return "TQQQ held " + p.holdDays + " days"; }
      return "";
    };
    // The median line as a sorted window that takes one close in and one out
    // per day: centerLine's median without re-sorting the window every day,
    // which the replay from the first full window made slow. Days arrive in
    // order (the replay, then the run), so the window only moves forward.
    const win = [];
    let winTo = -1;
    const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
    const lineAt = (i) => {
      if (!useMed) return centerLine(sig, W, i, false);
      for (let k = winTo < 0 ? Math.max(0, i - W + 1) : winTo + 1; k <= i; k++) {
        if (sig[k] > 0) win.splice(lb(sig[k]), 0, sig[k]);
        const out = k - W;
        if (winTo >= 0 && out >= 0 && sig[out] > 0) win.splice(lb(sig[out]), 1);
      }
      winTo = i;
      const n = win.length;
      return !n ? 0 : n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2;
    };
    for (let i = Math.max(0, W - 1); i < p.startIdx; i++) step(i, lineAt(i));
    let applied = null, waiting = false, pendingKey = null;
    let why = PHASE[phase] + (since ? " since " + since : "") + " (before the Entry)";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
        if (cash < 0) { const was = heldText(); fee += cover(i); note = "withdrawal — sold " + was; }
      }
      const c = lineAt(i), changed = step(i, c);
      if (changed) why = changed + ", " + PHASE[phase];
      const target = targetOf(phase), key = JSON.stringify(target);
      if (key !== applied || waiting) {
        const first = applied === null, mv = moveTo(target, i, p.splitDays, waiting && key === pendingKey);
        fee += mv.fee; waiting = mv.waiting; pendingKey = waiting ? key : null;
        if (!waiting) applied = key;
        if (mv.sold.length || mv.bought.length) {
          action = first ? "start" : verbOf(mv);
          const moved = (mv.sold.length ? "Sold " + names(mv.sold) : "") + (mv.sold.length && mv.bought.length ? ", bought " : mv.bought.length ? "Bought " : "") + (mv.bought.length ? names(mv.bought) : "");
          note = moved + ": " + why + (mv.waiting ? "; buys " + names(mv.queued) + " at the next close" : "");
        }
      } else if (contributed > 0) fee += deploy(contributed, target, i);
      holdings.push({ date: data.dates[i], h: Object.assign({}, sh), cash: cash });
${WEEKLY_MONTH_END_SNIPPET}
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        const value = worth(i), main = mainFund(i);
        log.push({ date: data.dates[i], value: value, action: action, note: note, held: heldText(),
          price: main ? priceOf(main, i) : 0, holdingsValue: value - cash, cash: cash, contributed: contributed,
          invested: invested, fee: fee, feesPaid: feesPaid, assetPrice: sig[i], center: c, buyLine: c * up, defenseLine: c * dn,
          ...(phase === "one" && since ? { heldDays: daysSince(i, since) } : {}) });
      }
    }
    return { log, holdings, lines: [{ key: "assetPrice", label: "SPY price" }, { key: "center", label: lineName },
      { key: "buyLine", label: "Buy TQQQ (+" + p.entry + "%)" }, { key: "defenseLine", label: "Defensive (−" + p.exit + "%)" }] };
  }
}`;

// #39 Overheat exit (hand-picked): sell when the SIGNAL fund (SSO by default)
// closes >20% above its 150-day SMA, hold otherwise. Like #26 it only exits on
// strength, so it has no downside rule and rides every crash to the bottom.
CODE[39] = `{
  name: "Overheat exit (sell when stretched)",
  params: [
    { id: "asset", label: "Fund traded", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "signal", label: "Signal read from", text: "Read the signal from {}.", default: "sso", options: ${fundOptionsSrc(["sso", "spy", "qqq", "tqqq"], LONG_FUNDS)} },
    ${STAT_PARAM_SNIPPET},
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 150, options:
      [5].concat(Array.from({ length: 11 }, (_, k) => 10 + 10 * k), Array.from({ length: 81 }, (_, k) => 117 + k), [200, 210], Array.from({ length: 31 }, (_, k) => 218 + k), Array.from({ length: 26 }, (_, k) => 250 + 10 * k)) },
    { id: "stretch", label: "Sell when above line (%)", text: "Sell when the signal closes {} above its line.", unit: "%", default: 20, options:
      Array.from({ length: 117 }, (_, k) => +(2 + 0.5 * k).toFixed(1)) },
    { id: "park", label: "Held when out", text: "Then hold {} until it is back under.", default: "cash", options: ${fundOptionsSrc(["cash", "qqq", "spy", "sso"], OUT_FUNDS)} },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,7,8] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1] }
  ],
  columns: [
    { key: "signalPrice", label: "Signal", tip: "Close of the fund the signal is read from.\\nIt can differ from the fund you trade." },
    { key: "signalSma", label: "Center", tip: "Moving average or median of the signal's close over the number of days you set.\\nThe Center line setting picks which." },
    { key: "abovePct", label: "Above line", tip: "How far the signal is above (+) or below (−) its center line, in %.\\nAbove your sell level the strategy sells.\\nAt or under it, the strategy holds the fund you trade." },
    { key: "assetPrice", label: "Fund price", tip: "Close of the fund you trade.\\nShown on days out of it too." },
    { key: "triggerLine", label: "Trigger", tip: "The center line plus your sell %.\\nA signal close above it sells.\\nA close back under it buys back." }
  ],
  run(data, p) {
    const log = [];
    const sig = data[p.signal] || data.sso;
    const px0 = data[p.asset] || data.tqqq;
    const W = p.window, thr = (p.stretch || 0) / 100;
    const useMed = p.stat === "median", CN = useMed ? "median" : "avg";
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : data[id][i];
    let cash = p.initial, shares = 0, held = "cash";
    let sma = 0, above = 0;
    let invested = p.initial, prevMonth = null;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4), 10);
    // Rolling window kept BOTH as a running sum (the average) and a sorted
    // array (the median) — one insert + one delete per day either way.
    let sum = 0, n = 0;
    const win = [];
    const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
    const ins = (v) => { win.splice(lb(v), 0, v); sum += v; n++; };
    const rem = (v) => { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); sum -= v; n--; } };
    for (let k = Math.max(0, p.startIdx - W + 1); k <= p.startIdx; k++)
      if (sig[k] > 0) ins(sig[k]);
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (i > p.startIdx) {
        if (sig[i] > 0) ins(sig[i]);
        const out = i - W;
        if (out >= 0 && sig[out] > 0) rem(sig[out]);
      }
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }
      prevMonth = month;
      sma = n > 0 ? (useMed ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : sum / n) : 0;
      above = sma > 0 ? sig[i] / sma - 1 : 0;
      let want = held;
      if (sma > 0) { want = above > thr ? p.park : p.asset; }
      if (want !== held) {
        const oldPx = priceOf(held, i);
        if (held !== "cash" && oldPx > 0) {
          const gross = shares * oldPx, f = gross * cost;
          cash += gross - f; fee += f; shares = 0;
        }
        const newPx = priceOf(want, i);
        if (want !== "cash" && newPx > 0) {
          const f = cash * cost;
          shares = (cash - f) / newPx; fee += f; cash = 0;
        }
        action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
        note = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs " + (useMed ? "median" : "SMA") + " (trigger " + (thr * 100).toFixed(0) + "%)";
        held = want;
      } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost;
        shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
      }
      const px = priceOf(held, i);
      const stockVal = shares * px;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === p.startIdx) action = "start";
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: px, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          signalPrice: sig[i], signalSma: sma, abovePct: above * 100, assetPrice: px0[i],
          triggerLine: sma * (1 + thr)
        });
      }
    }
    const stretched = above > thr;
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const gap = thr * 100 - above * 100;
    const A = p.asset.toUpperCase(), S = p.signal.toUpperCase();
    const K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    return {
      log: log,
      // The rule reads the signal fund only: its price, center and trigger.
      // The fund traded has no level of its own, so it gets no line.
      lines: [
        { key: "signalPrice", label: S + " price" },
        { key: "signalSma", label: W + "-day " + (useMed ? "median" : "avg") },
        { key: "triggerLine", label: "Sell trigger (+" + (p.stretch || 0) + "%)" }
      ],
      signals: {
        cards: [
          { label: S + " vs " + p.window + "-day " + CN,
            value: (above >= 0 ? "▲ " : "▼ ") + pctStr,
            tone: stretched ? "bad" : "good",
            icon: stretched ? "trendDown" : "trendUp",
            sub: (sig[p.endIdx] || 0).toFixed(2) + " vs " + sma.toFixed(2) + " " + CN,
            tip: "How far " + S + " is above its " + p.window + "-day center line.\\nAt or under +" + (thr * 100).toFixed(0) + "% the strategy holds " + A + ". Above it, it sells." },
          { label: "Sell trigger",
            value: "+" + (thr * 100).toFixed(0) + "%",
            icon: "flag",
            sub: stretched ? "trigger is active — stretched past it" : "fires if " + S + " stretches past this",
            tip: "The overheat level.\\nWhen " + S + " closes more than this far above its center line, " + A + " is sold and the money moves to " + K + "." },
          { label: "Distance to trigger",
            value: (gap >= 0 ? gap.toFixed(2) + "% room" : Math.abs(gap).toFixed(2) + "% past"),
            tone: stretched ? "bad" : "good",
            icon: "activity",
            sub: stretched ? "must fall back below +" + (thr * 100).toFixed(0) + "% to re-buy" : "how much further " + S + " can stretch before selling",
            tip: "Gap between today's stretch and the sell trigger.\\nRoom means still holding.\\nPast means over the trigger, so the strategy is out." },
          { label: "Held when out",
            value: K === "cash" ? "Cash" : K,
            icon: K === "cash" ? "dollar" : "shield",
            sub: K === "cash" ? (p.cashRate || 0) + "%/yr interest on parked money" : "parked in " + K + " while out of " + A,
            tip: "Where the money sits after a sell.\\nIt moves back into " + A + " once " + S + " is back at or under the trigger." }
        ],
        decision: {
          action: stretched ? (K === "cash" ? "Stay in cash" : "Buy " + K) : "Buy " + A,
          note: stretched ? S + " is stretched " + pctStr + " above its " + (useMed ? "median" : "average") : "market is not overheated (" + pctStr + " vs +" + (thr * 100).toFixed(0) + "% trigger)",
          tone: stretched ? "bad" : "good",
          reasons: [{
            name: "Overheat",
            val: S + " " + pctStr + " vs " + p.window + "d (trigger +" + (thr * 100).toFixed(0) + "%)",
            tag: stretched ? "out · " + K : "in · " + A,
            lean: stretched ? (K === "cash" ? "cash" : "out") : "buy"
          }]
        }
      }
    };
  }
}`;

// #40 Median overextension (250d) — the SQQQ-park evolution of #26. Same signal
// (price vs its own 250-day rolling median, exit above +55%), three additions:
// SQQQ (−3×) as a park option and the default, a one-trade-per-day execution
// mode that splits a fund-to-fund switch across two bars, and per-leg fee
// accounting. Still an overextension filter with NO downside rule.
//
// The failure mode is structural. +55% over the median is a melt-up detector,
// and in a real melt-up it stays true for months while you sit −3× short — 138
// days into June 1999, against a longest post-2010 park stint of 62 days. Only
// the post-GFC era beats holding. (250, 55) is the peak cell of a 16×17
// window/threshold sweep tuned on 2010–2026. The card computes its era columns
// live, so read those rather than any figure pinned here.
CODE[40] = `{
  name: "Median overextension (250d)",
  params: [
    { id: "asset", label: "Fund traded", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "park", label: "Held when out", text: "Switch to {} when it runs far above its line.", default: "sqqq", options: ${fundOptionsSrc(["sqqq", "cash", "qqq", "spy", "sso", "qld"], OUT_FUNDS)} },
    ${STAT_PARAM_MEDIAN_SNIPPET},
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 250, options:
      [5].concat(Array.from({ length: 7 }, (_, k) => 10 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175, 180, 190, 200], Array.from({ length: 82 }, (_, k) => 209 + k), Array.from({ length: 21 }, (_, k) => 300 + 10 * k)) },
    { id: "overPct", label: "Exit when above line (%)", text: "Far above means a close {} above the line, and it switches back on the first close under it.", unit: "%", default: 55, options:
      [2].concat(Array.from({ length: 6 }, (_, k) => 5 + 5 * k), Array.from({ length: 82 }, (_, k) => +(34.5 + 0.5 * k).toFixed(1)), Array.from({ length: 45 }, (_, k) => 80 + 5 * k)) },
    // type:"bool" is required — without it the sandbox coerces the pick to the
    // STRING "false", which is truthy, and the toggle silently does nothing.
    { id: "splitDays", label: "One trade per day", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,7,8] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1] }
  ],
  columns: [
    { key: "assetPrice", label: "Fund", tip: "Close of the fund you trade.\\nThe rule reads its signal from this price." },
    { key: "medianPrice", label: "Center", tip: "The fund's moving average or median over the number of days you set.\\nThe Center line setting picks which." },
    { key: "abovePct", label: "Above line", tip: "How far the close is above (+) or below (−) the center line, in %.\\nThis is the only number the strategy acts on." },
    { key: "triggerPrice", label: "Trigger", tip: "The center line plus your exit %.\\nA close above it switches out. A close back under it buys again.\\nThe same line works both ways." },
    { key: "parkPrice", label: "Park px", tip: "Close of the fund held when out.\\nZero when that is cash." },
    { key: "leg", label: "Leg", tip: "Which part of a fund-to-fund switch this row is.\\nBlank on buys from cash, sales to cash and rows without a trade." },
    { key: "traded", label: "Traded", tip: "Dollars bought or sold on this row.\\nThe fee is charged on this amount.\\nA switch over two days shows the sale and the buy on separate rows." },
    { key: "fee", label: "Fee", tip: "Trading cost paid on this row, charged as a % of the dollars traded.\\nA fund-to-fund switch pays it twice.\\nWith One trade per day on, the two fees land on rows a day apart." },
    { key: "feesPaid", label: "Fees to date", tip: "Running total of trading costs since the start.\\nCompare it with the value to see what switching has cost." },
    { key: "holdingsValue", label: "Holdings", tip: "Dollar value of the fund held. Add cash for the total." }
  ],
  run(data, p) {
    const log = [];
    const px = data[p.asset] || data.tqqq;
    const W = Math.max(2, p.window || 250);
    const over = (p.overPct || 0) / 100;
    const useMed = p.stat !== "sma", CN = useMed ? "median" : "avg";
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);

    // Rolling median: sorted window, one insert + one delete per day.
    const win = []; let wSum = 0;
    const lb = (v) => {
      let lo = 0, hi = win.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; }
      return lo;
    };
    const ins = (v) => { win.splice(lb(v), 0, v); wSum += v; };
    const rem = (v) => { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); wSum -= v; } };
    const warmFrom = Math.max(0, p.startIdx - W + 1);
    for (let k = warmFrom; k < p.startIdx; k++) if (px[k] > 0) ins(px[k]);

    let cash = p.initial, shares = 0, held = "cash";
    let invested = p.initial, prevMonth = null, awaitingLeg2 = false, feesPaid = 0;
    let med = 0, above = 0, trigger = 0, stretched = false, want = "cash";
    // Yesterday's readings, captured one bar behind — lets the final day's
    // signal cards show "moved by X today" instead of just the raw level.
    let prevAbove = 0, prevRoom = 0;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4), 10);

    for (let i = p.startIdx; i <= p.endIdx; i++) {
      // med/above/trigger still hold YESTERDAY's values at this point (today's
      // recompute is below), so this is exactly where to snapshot them.
      if (i > p.startIdx) {
        prevAbove = above;
        prevRoom = trigger > 0 && px[i - 1] > 0 ? trigger / px[i - 1] - 1 : 0;
      }
      if (px[i] > 0) ins(px[i]);
      // Drop the bar that just fell out of the window. Skip it on the very first
      // iteration when the warm-up loop never inserted px[startIdx - W] — without
      // this guard rem() can match an equal price still inside the window and
      // shrink it to W-1 for the rest of the run.
      const drop = i - W;
      if (drop >= warmFrom && px[drop] > 0) rem(px[drop]);

      const n = win.length;
      med = n === 0 ? 0 : (useMed ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : wSum / n);
      above = med > 0 && px[i] > 0 ? px[i] / med - 1 : 0;
      trigger = med * (1 + over);
      stretched = med > 0 && px[i] > 0 && px[i] > trigger;

      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0, traded = 0, leg = "";
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER_TRADED}
      }
      prevMonth = month;

      want = held;
      if (med > 0 && px[i] > 0) want = stretched ? p.park : p.asset;
      const pctTxt = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs " + CN;

      let didTrade = false;
      if (want !== held) {
        const twoLeg = held !== "cash" && want !== "cash";
        const wasLeg2 = awaitingLeg2 && held === "cash";
        const oldPx = priceOf(held, i);
        if (p.splitDays && twoLeg) {
          // Leg 1 only: out to cash today, the buy waits a bar and re-checks the signal.
          if (oldPx > 0) {
            const gross = shares * oldPx, f = gross * cost;
            cash += gross - f; fee += f; traded += gross; shares = 0;
            action = "sell"; leg = "1 of 2";
            note = pctTxt + " — leg 1 of 2, into " + want.toUpperCase() + " next bar";
            held = "cash"; awaitingLeg2 = true; didTrade = true;
          }
        } else {
          const newPx = priceOf(want, i);
          // Only commit the switch if the destination is actually priceable —
          // otherwise a data gap would flag us as holding the park with zero shares.
          if (want === "cash" || newPx > 0) {
            if (held !== "cash" && oldPx > 0) {
              const gross = shares * oldPx, f = gross * cost;
              cash += gross - f; fee += f; traded += gross; shares = 0;
            }
            if (want !== "cash") {
              const f = cash * cost;
              traded += cash; shares = (cash - f) / newPx; fee += f; cash = 0;
            }
            action = held === "cash" ? "buy" : (want === "cash" ? "sell" : "switch");
            leg = wasLeg2 ? "2 of 2" : (twoLeg ? "1+2 same day" : "");
            note = pctTxt + (wasLeg2 ? " — leg 2 of 2" : " (trigger +" + (over * 100).toFixed(1) + "%)");
            held = want; awaitingLeg2 = false; didTrade = true;
          }
        }
      } else if (awaitingLeg2) {
        awaitingLeg2 = false;
      }

      // New cash only deploys on a day that hasn't already traded.
      if (!didTrade && held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost;
        traded += cash; shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
        if (action === "contribution") note = "contribution deployed";
      }

      const hp = priceOf(held, i);
      const stockVal = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === p.startIdx) action = "start";
${END_ROW_ACTION}
      feesPaid += fee;
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, leg: leg,
          traded: traded, fee: fee, feesPaid: feesPaid,
          assetPrice: px[i] || 0, medianPrice: med, abovePct: above * 100,
          triggerPrice: trigger, parkPrice: priceOf(p.park, i)
        });
      }
    }

    const A = p.asset.toUpperCase();
    const K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    const WANT = want === "cash" ? "cash" : want.toUpperCase();
    const last = px[p.endIdx] || 0;
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const room = trigger > 0 && last > 0 ? trigger / last - 1 : 0;
    const roomStr = (room >= 0 ? "+" : "−") + Math.abs(room * 100).toFixed(2) + "%";
    const pending = want !== held;

    // Day-over-day deltas for the signal cards below — how much each reading
    // moved from yesterday's close to today's, so the panel shows a live
    // pulse instead of a static snapshot.
    const deltaAbove = (above - prevAbove) * 100;
    const deltaAboveStr = (deltaAbove >= 0 ? "+" : "−") + Math.abs(deltaAbove).toFixed(2) + "%";
    const deltaRoom = (room - prevRoom) * 100;
    const deltaRoomStr = (deltaRoom >= 0 ? "+" : "−") + Math.abs(deltaRoom).toFixed(2) + "%";
    // Headroom SHRINKING (a negative delta) means the fund closed nearer the
    // trigger than yesterday — while still holding it (not stretched) that's
    // the fund RISING, which is the favorable direction for this position, so
    // the color is the opposite of the delta's own sign, not a match to it.
    const deltaRoomTone = deltaRoom <= 0 ? "good" : "bad";
    const heldPrevPx = priceOf(held, p.endIdx - 1);
    const heldGainPct = heldPrevPx > 0 ? (priceOf(held, p.endIdx) / heldPrevPx - 1) * 100 : null;
    const heldGainStr = heldGainPct == null ? null
      : (heldGainPct >= 0 ? "+" : "−") + Math.abs(heldGainPct).toFixed(2) + "%";

    return {
      log: log,
      lines: [
        { key: "assetPrice", label: A + " price" },
        { key: "medianPrice", label: W + "-day " + CN },
        { key: "triggerPrice", label: "Overextended (+" + (p.overPct || 0) + "%)" }
      ],
      signals: {
        cards: [
          { label: A + " vs " + W + "-day " + CN,
            value: (stretched ? "▲ " : "▼ ") + pctStr,
            tone: stretched ? "bad" : "good",
            icon: stretched ? "trendUp" : "trendDown",
            sub: last.toFixed(2) + " vs " + med.toFixed(2) + " " + CN,
            delta: { text: deltaAboveStr, tone: deltaAbove >= 0 ? "good" : "bad" },
            tip: "How far the last close is from the " + W + "-day center line.\\nFar above it, the strategy switches out. Otherwise it holds " + A + ".\\nThe figure in brackets is the change since yesterday's close." },
          { label: stretched ? "Below trigger by" : "Headroom",
            value: roomStr,
            tone: stretched ? "bad" : "good",
            icon: "activity",
            sub: stretched ? "needs to fall under " + trigger.toFixed(2) : last.toFixed(2) + " → " + trigger.toFixed(2),
            delta: { text: deltaRoomStr, tone: deltaRoomTone },
            tip: "How far the fund can rise before the exit fires.\\nWhen out: how far it must fall to get back in.\\nThe figure in brackets is today's change.\\nIt shows green when headroom shrinks, which mostly means the fund rose." },
          { label: "Currently held",
            value: held.toUpperCase() + (pending ? " → " + WANT : ""),
            tone: held === p.asset ? "good" : "bad",
            icon: held === p.asset ? "trendUp" : "flag",
            sub: held === "cash" ? "earning " + (p.cashRate || 0) + "%/yr" : "at " + priceOf(held, p.endIdx).toFixed(2),
            delta: heldGainStr ? { text: heldGainStr, tone: heldGainPct >= 0 ? "good" : "bad" } : null,
            tip: "What is held on the last day, and any buy waiting for the next day.\\nThe strategy acts only on overextension. It has no stop, trend filter or crash rule.\\nSo it rides every decline all the way down." + (p.park === "sqqq" ? "\\nSQQQ is −3× inverse and loses value in any rising or flat market." : "") }
        ],
        decision: {
          action: pending ? (WANT === "cash" ? "Move to cash" : "Buy " + WANT) : (stretched ? (K === "cash" ? "Stay in cash" : "Hold " + K) : "Buy " + A),
          note: pending ? "leg 2 — sold to cash last bar, " + WANT + " buys next" : (stretched ? "price is " + pctStr + " over its " + W + "-day " + CN : "price is " + pctStr + " vs " + CN),
          tone: stretched ? "bad" : "good",
          reasons: [
            { name: "Overextension", val: A + " " + pctStr + " vs " + W + "d " + CN, tag: stretched ? "out · " + K : "in · " + A, lean: stretched ? (p.park === "cash" ? "cash" : "out") : "buy" },
            { name: "Trigger level", val: "+" + (over * 100).toFixed(1) + "% = " + trigger.toFixed(2), tag: stretched ? "breached" : roomStr + " away", lean: stretched ? "out" : "hold" }
          ]
        }
      }
    };
  }
}`;

// #41 Median overextension with SQQQ and crash exit. #40's overextension
// rule plus a DEEP, CONFIRMED crash exit — the structure a 9-family research
// program (megaresearch, 2026-08) converged on from three directions: leave
// only at −28% below the median AND only while the median's own slope has
// stalled under +20%/yr with ≥10 straight days below the line; re-enter on
// recovery above the exit line. Validated three ways: arc-preserving
// bootstrap (74–76% of resampled out-of-sample segments beat the plain −8%
// exit, median 2.5× ratio), walk-forward 17/27 folds, and era tables —
// 2010–2025 $10K → $158.7M (DD 60%) and 1990–2025 → $804M (survives dot-com)
// vs $23M / $27M for the ungated −8% exit. Shallow exits, velocity exits,
// RSI exits and bounce/bail all FAILED the same validation. In-sample
// caveats still apply to the exact thresholds.
CODE[41] = `{
  name: "Median overextension with SQQQ and crash exit",
  params: [
    { section: "Fund & signal" },
    { id: "asset", label: "Fund traded", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "stat", label: "Center line", text: "Compare its close with its {}.", default: "median", options: [
      { value: "median", label: "Median" }, { value: "sma", label: "Moving average" },
      { value: "rsi", label: "RSI (vs its 50 midline)" } ] },
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 250, options:
      [5, 7, 10, 14].concat(Array.from({ length: 6 }, (_, k) => 20 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175, 180, 190, 200], Array.from({ length: 82 }, (_, k) => 209 + k), Array.from({ length: 21 }, (_, k) => 300 + 10 * k)) },
    { section: "Overextended — sell the melt-up" },
    { id: "overPct", label: "Above line (%)", text: "Switch out when it closes {} above the line.", unit: "%", default: 55, options:
      [2, 4, 5].concat(Array.from({ length: 4 }, (_, k) => 6 + 2 * k), [15, 18, 20, 22, 25, 28, 30, 32], Array.from({ length: 82 }, (_, k) => +(34.5 + 0.5 * k).toFixed(1)), Array.from({ length: 45 }, (_, k) => 80 + 5 * k)) },
    { id: "park", label: "Then hold", text: "Then hold {} until it closes back under the line.", default: "sqqq", options: ${fundOptionsSrc(["sqqq", "cash", "qqq", "spy", "sso", "qld"], OUT_FUNDS)} },
    { section: "Crash signal — the exit measures against this" },
    { id: "crashStat", label: "Center line", text: "The crash exit measures against {}.", default: "same", options: [
      { value: "same", label: "Same as main" }, { value: "median", label: "Median" },
      { value: "sma", label: "Moving average" }, { value: "rsi", label: "RSI (vs its 50 midline)" } ] },
    { id: "crashWindow", label: "Window (days)", text: "That line covers {}.", unit: " days", default: 0, options:
      [{ value: 0, label: "Same as main" }].concat(Array.from({ length: 28 }, (_, k) => 5 + k), Array.from({ length: 4 }, (_, k) => 40 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175], Array.from({ length: 4 }, (_, k) => 180 + 10 * k), Array.from({ length: 96 }, (_, k) => 217 + k), Array.from({ length: 19 }, (_, k) => 320 + 10 * k)) },
    { section: "Crash exit — leave when it breaks down" },
    { id: "exitPct", label: "Below line (%)", text: "Sell on the first close under a level {} from that line.", unit: "%", default: -28, options:
      Array.from({ length: 201 }, (_, k) => +(20 - 0.5 * k).toFixed(1)) },
    { id: "crashAsset", label: "Then hold", text: "Then hold {} until the price recovers above that level.", default: "cash", options: ${fundOptionsSrc(["cash", "sqqq", "qqq", "spy", "sso", "qld", "tqqq", "spxl"], OUT_FUNDS)} },
    { id: "slopeGate", label: "Only if line slope below (%/yr)", text: "Only while the line rises less than {} a year.", unit: "%", default: 20, options:
      [{ value: 999, label: "Off" }].concat(Array.from({ length: 201 }, (_, k) => -50 + k)) },
    { id: "belowGate", label: "Only after days below line", text: "And only after {} closes in a row under the line.", default: 10, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 100 }, (_, k) => 1 + k)) },
    { section: "Execution & costs" },
    { id: "splitDays", label: "One trade per day", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }
  ],
  columns: [
    { key: "assetPrice", label: "Fund", tip: "Closing price of the traded fund." },
    { key: "medianPrice", label: "Center", tip: "The main center line, in $.\\nThe moving average or median over the number of days you set.\\nWhen the Center line is RSI, it shows price × 50 ÷ RSI.\\nA price crossing a band drawn from this line fires the rule." },
    { key: "crashCenter", label: "Crash ctr", tip: "The line the crash exit measures against.\\nIt equals the main center unless the crash signal settings pick their own line or days." },
    { key: "abovePct", label: "vs line", tip: "How far the price, or the RSI, is above (+) or below (−) its center, in %.\\nThis decides the overextended band." },
    { key: "crashAbovePct", label: "vs crash", tip: "The same reading against the crash line.\\nThis decides the crash exit." },
    { key: "zone", label: "Band", tip: "Which band the close landed in: overextended (park), normal (hold), or crash (out)." },
    { key: "fee", label: "Fee", tip: "Trading cost paid on this row's trade." }
  ],
  run(data, p) {
    const log = [];
    const px = data[p.asset] || data.tqqq;
    const W = Math.max(2, p.window || 250);
    const over = (p.overPct || 0) / 100;
    const exitB = (p.exitPct || 0) / 100;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    const crashAsset = p.crashAsset || "cash";

    // Signal abstraction: each side is either PRICE vs a rolling center line
    // (median / moving average) or the RSI reading vs its constant 50 midline
    // — so "+55%" means RSI 77.5 and "-30%" means RSI 35, and every band
    // threshold keeps its meaning across statistics. The crash side defaults
    // to "same", reusing the main signal exactly.
    const useMed = p.stat !== "sma";
    const mainRsi = p.stat === "rsi";
${RSI_PANELS_SNIPPET}
    const crashSame = p.crashStat === "same" || p.crashStat == null;
    const crashRsi = crashSame ? mainRsi : p.crashStat === "rsi";
    const W2raw = +p.crashWindow || 0;
    const W2 = W2raw > 0 ? Math.max(2, W2raw) : W;
    const useMedC = crashSame ? useMed : p.crashStat !== "sma";
    const sameLine = W2 === W && crashRsi === mainRsi && (crashRsi || useMedC === useMed);

    // Rolling center line: sorted window + running sum, one in one out per day.
    const mkRoll = (Wn) => {
      const win = []; let sum = 0;
      const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
      const warmFrom = Math.max(0, p.startIdx - Wn + 1);
      return {
        warmFrom, Wn,
        ins(v) { win.splice(lb(v), 0, v); sum += v; },
        rem(v) { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); sum -= v; } },
        center(m) { const n = win.length; return n === 0 ? 0 : (m ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : sum / n); }
      };
    };
    // Wilder RSI, seeded from up to 4 windows of pre-start history.
    const mkRsi = (Wn) => {
      let ag = 0, al = 0, cnt = 0;
      const upd = (i) => {
        if (!(px[i] > 0 && px[i - 1] > 0)) return;
        const d = px[i] - px[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
        if (cnt < Wn) { ag += g; al += l; cnt++; if (cnt === Wn) { ag /= Wn; al /= Wn; } }
        else { ag = (ag * (Wn - 1) + g) / Wn; al = (al * (Wn - 1) + l) / Wn; }
      };
      for (let k = Math.max(1, p.startIdx - 4 * Wn); k < p.startIdx; k++) upd(k);
      return { step: upd, val() { return cnt < Wn ? 0 : (al === 0 ? 100 : 100 - 100 / (1 + ag / al)); } };
    };
    const rollM = mainRsi ? null : mkRoll(W);
    const rollC = crashRsi ? null : (sameLine ? rollM : mkRoll(W2));
    const rsiM = mainRsi ? mkRsi(W) : null;
    const rsiC = crashRsi ? (mainRsi && W2 === W ? rsiM : mkRsi(W2)) : null;
    if (rollM) for (let k = rollM.warmFrom; k < p.startIdx; k++) if (px[k] > 0) rollM.ins(px[k]);
    if (rollC && rollC !== rollM) for (let k = rollC.warmFrom; k < p.startIdx; k++) if (px[k] > 0) rollC.ins(px[k]);

    // Slope gate needs 63 days of crash-center history BEFORE the start, so
    // the confirmed-breakdown exit is live from day one. A throwaway roll
    // replays the 63 pre-start days recording the crash center. (With an RSI
    // crash signal the center is the constant 50, slope 0 — the gate passes
    // any positive threshold and should be set Off for negative ones.)
    const slopeGate = p.slopeGate == null ? 999 : +p.slopeGate;
    const belowGate = +p.belowGate || 0;
    const preC = new Float64Array(63);
    if (!crashRsi && slopeGate !== 999) {
      const pre = mkRoll(W2);
      const pf = Math.max(0, p.startIdx - 63 - W2 + 1);
      for (let k = pf; k < p.startIdx - 63; k++) if (px[k] > 0) pre.ins(px[k]);
      for (let j = 0; j < 63; j++) {
        const k = p.startIdx - 63 + j;
        if (k >= 0 && px[k] > 0) pre.ins(px[k]);
        const dropK = k - W2;
        if (dropK >= pf && px[dropK] > 0) pre.rem(px[dropK]);
        preC[j] = k >= 0 ? pre.center(useMedC) : 0;
      }
    }
    const histC = new Float64Array(64);
    let belowC = 0, slopeC = 0;

    let cash = p.initial, shares = 0, held = "cash";
    let state = "normal", invested = p.initial, feeTotal = 0;
    let med = 0, medC = 0, above = 0, aboveC = 0, zone = "normal";
    let sigM = 0, sigC = 0;
    // Decision-support stats (observation only — nothing here feeds a trade):
    // the crash signal's historical stretch range + exit stints, and the
    // traded fund's drawdown from its running high.
    let minAC = Infinity, maxAC = -Infinity;
    let stints = [], inCrash = false, stintLen = 0;
    let peakPx = 0, peakDate = "", ddNow = 0, maxDdSeen = 0;
    const y0 = parseInt(data.dates[p.startIdx].slice(0, 4), 10);

    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (px[i] > 0) {
        if (rollM) rollM.ins(px[i]);
        if (rollC && rollC !== rollM) rollC.ins(px[i]);
      }
      if (rollM) { const drop = i - W; if (drop >= rollM.warmFrom && px[drop] > 0) rollM.rem(px[drop]); }
      if (rollC && rollC !== rollM) { const dropC = i - W2; if (dropC >= rollC.warmFrom && px[dropC] > 0) rollC.rem(px[dropC]); }
      if (rsiM && i > 0) rsiM.step(i);
      if (rsiC && rsiC !== rsiM && i > 0) rsiC.step(i);
      med = mainRsi ? 50 : rollM.center(useMed);
      sigM = mainRsi ? rsiM.val() : px[i];
      medC = sameLine ? med : (crashRsi ? 50 : rollC.center(useMedC));
      sigC = sameLine ? sigM : (crashRsi ? rsiC.val() : px[i]);
      above = med > 0 && sigM > 0 ? sigM / med - 1 : 0;
      aboveC = medC > 0 && sigC > 0 ? sigC / medC - 1 : 0;
      // Confirmation gates: the crash center's annualized 63d slope, and the
      // count of consecutive days the crash signal has spent below its center.
      const dayN = i - p.startIdx;
      const prevC = crashRsi ? 50 : (dayN >= 63 ? histC[(dayN - 63) % 64] : preC[dayN] || 0);
      slopeC = prevC > 0 && medC > 0 ? (Math.pow(medC / prevC, 4) - 1) * 100 : 0;
      histC[dayN % 64] = medC;
      belowC = (medC > 0 && sigC > 0 && sigC < medC) ? belowC + 1 : 0;
      if (medC > 0 && sigC > 0) {
        if (aboveC < minAC) minAC = aboveC;
        if (aboveC > maxAC) maxAC = aboveC;
      }
      if (px[i] > 0) {
        if (px[i] > peakPx) { peakPx = px[i]; peakDate = data.dates[i]; }
        ddNow = peakPx > 0 ? px[i] / peakPx - 1 : 0;
        if (-ddNow > maxDdSeen) maxDdSeen = -ddNow;
      }
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (held === "cash") cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }

      if (med > 0 && medC > 0 && sigM > 0 && sigC > 0 && px[i] > 0) {
        const pOver = med * (1 + over), pExit = medC * (1 + exitB);
        if (state === "normal" || state === "over") {
          if (sigM > pOver) state = "over";
          else if (sigC < pExit
            && (slopeGate === 999 || slopeC < slopeGate)
            && (belowGate === 0 || belowC >= belowGate)) state = "crashCash";
          else state = "normal";
        } else if (sigC > pExit) state = "normal";
        zone = state === "over" ? "overextended" : state === "normal" ? "normal" : "crash";
        let want = state === "normal" ? p.asset
          : state === "over" ? p.park
          : crashAsset;
        if (p.splitDays && want !== held && held !== "cash" && want !== "cash") want = "cash"; // leg 1 today, buy re-checks next bar
        if (want !== held) {
          const oldPx = priceOf(held, i);
          if (held !== "cash" && oldPx > 0) {
            const gross = shares * oldPx, f = gross * cost;
            cash += gross - f; fee += f; shares = 0;
          }
          const newPx = priceOf(want, i);
          if (want === "cash" || newPx > 0) {
            if (want !== "cash") { const f = cash * cost; shares = (cash - f) / newPx; fee += f; cash = 0; }
            action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
            note = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs line — " + zone;
            held = want;
          }
        } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
          const f = cash * cost;
          shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
          if (action === "contribution") note = "contribution deployed";
        }
      }
      const wasCrash = inCrash;
      inCrash = state === "crashCash";
      if (inCrash) stintLen++;
      if (wasCrash && !inCrash) { stints.push(stintLen); stintLen = 0; }
      feeTotal += fee;
      // Plot-space centers: an RSI signal draws as its IMPLIED center in
      // price dollars (price x 50 / RSI) — price crossing a band line off
      // this center is exactly the RSI trigger, so the chart reads the same
      // in every mode and the hover shows real dollar levels.
      const medPlot = mainRsi ? (sigM > 0 ? px[i] * 50 / sigM : 0) : med;
      const medCPlot = sameLine ? medPlot : (crashRsi ? (sigC > 0 ? px[i] * 50 / sigC : 0) : medC);
      const hp = priceOf(held, i);
      const stockVal = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === p.startIdx) action = "start";
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          assetPrice: px[i] || 0, medianPrice: medPlot, abovePct: above * 100, zone: zone,
          crashCenter: medCPlot, crashAbovePct: aboveC * 100,
          mainSignal: sigM, crashSignal: sigC,
${TWO_SIGNAL_RSI_ROW_SNIPPET},
          overLine: medPlot * (1 + over), exitLine: medCPlot * (1 + exitB)
        });
      }
    }

    const A = p.asset.toUpperCase(), K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    const lbl = id => id === "cash" ? "cash" : id.toUpperCase();
    const zoneHold = zone === "normal" ? A : zone === "overextended" ? K : lbl(crashAsset);
    const CN = mainRsi ? "RSI(" + W + ")" : (useMed ? "median" : "avg");
    const CNc = crashRsi ? "RSI(" + W2 + ")" : (useMedC ? "median" : "avg");
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const zoneTone = zone === "normal" ? "good" : "bad";
    const holdTxt = held === "cash" ? "cash" : held.toUpperCase();
    // Signal-chart lines (bounce/bail levels intentionally not drawn — they
    // cluttered the chart; the exit line anchors the downside visually).
    const priceLines = [
      { key: "assetPrice", label: A + " price" },
      mainRsi ? { key: "medianPrice", label: "RSI(" + W + ") line" } : { key: "medianPrice", label: W + "-day " + CN },
    ];
    if (!sameLine) priceLines.push(crashRsi ? { key: "crashCenter", label: "RSI(" + W2 + ") crash line" } : { key: "crashCenter", label: W2 + "-day " + CNc + " crash" });
    priceLines.push(
      { key: "exitLine", label: "Crash exit (" + (p.exitPct || 0) + "%" + (sameLine ? "" : " @ " + CNc) + ")" },
      { key: "overLine", label: "Overextended (+" + (p.overPct || 0) + "%)" }
    );
${TWO_SIGNAL_RSI_LINES_SNIPPET}
    if (inCrash && stintLen > 0) stints.push(stintLen);   // still out on the last day
    const stintsSorted = stints.slice().sort((a, b) => a - b);
    const medianStint = stintsSorted.length ? stintsSorted[(stintsSorted.length - 1) >> 1] : 0;
    const exitReachable = minAC < Infinity && minAC * 100 <= (p.exitPct || 0);
    const roomPts = aboveC * 100 - (p.exitPct || 0);
    return {
      log: log,
      lines: chartLines,
      signals: {
        cards: [
          { label: mainRsi ? "RSI(" + W + ") vs 50" : A + " vs " + W + "-day " + CN,
            value: (above >= 0 ? "▲ " : "▼ ") + pctStr,
            tone: zoneTone,
            icon: above >= 0 ? "trendUp" : "trendDown",
            sub: (mainRsi ? sigM.toFixed(1) + " vs 50" : (px[p.endIdx] || 0).toFixed(2) + " vs " + med.toFixed(2) + " " + CN),
            tip: "The reading the overextended rule uses: the " + (mainRsi ? "RSI against its 50 midline" : "close against the " + W + "-day " + CN) + ".\\nAbove +" + (p.overPct || 0) + "% the money moves to " + K + ".\\nThe crash exit reads " + (sameLine ? "the same signal" : "its own signal (" + CNc + ")") + " and moves to " + lbl(crashAsset) + " below " + (p.exitPct || 0) + "%." },
          { label: "Current band",
            value: zone,
            tone: zoneTone,
            icon: "sliders",
            sub: "holding " + holdTxt,
            tip: "The band the last close landed in.\\nOverextended: switched out.\\nNormal: holding the fund you trade.\\nCrash: out until the signal recovers above the exit line." },
          { label: "Crash exit",
            value: (p.exitPct || 0) + "%",
            icon: "shield",
            sub: "then hold " + lbl(crashAsset)
              + (slopeGate !== 999 ? " · needs slope<" + slopeGate : "")
              + (belowGate > 0 ? " · " + belowGate + "d below" : "")
              + (sameLine ? "" : " — vs " + CNc),
            tip: "Sells " + A + " to " + lbl(crashAsset) + " when the signal falls this far below its center.\\nThe line-slope and days-below checks must also pass.\\nBuys back once the signal recovers above the exit line." },
          { label: "Crash signal range",
            value: (minAC < Infinity ? (minAC >= 0 ? "+" : "") + (minAC * 100).toFixed(1) + "% … +" + (maxAC * 100).toFixed(1) + "%" : "—"),
            tone: exitReachable ? "good" : "bad",
            icon: "activity",
            sub: exitReachable ? stints.length + " exit stint" + (stints.length === 1 ? "" : "s") + ", median " + medianStint + "d out" : "your " + (p.exitPct || 0) + "% exit line was NEVER reached",
            tip: "The crash signal's lowest and highest reading over this run.\\nAn exit level under the lowest never fires, so the crash exit is in effect off.\\nSlow RSI lengths keep this range narrow: RSI(250) barely leaves ±10%.\\nDeep exit levels need short lengths." },
          { label: "Room to crash exit",
            value: (roomPts >= 0 ? "+" : "") + roomPts.toFixed(1) + " pts",
            tone: roomPts >= 0 ? "good" : "bad",
            icon: "shield",
            sub: "signal " + (aboveC >= 0 ? "+" : "") + (aboveC * 100).toFixed(1) + "% vs " + (p.exitPct || 0) + "% line",
            tip: "Points the crash signal can still fall before the crash exit sells.\\nNegative: it is already past the crash exit line." },
          { label: A + " drawdown",
            value: (ddNow * 100).toFixed(1) + "%",
            tone: ddNow > -0.15 ? "good" : "bad",
            icon: "trendDown",
            sub: "from " + peakPx.toFixed(2) + " high (" + peakDate + "); worst " + (-maxDdSeen * 100).toFixed(0) + "%",
            tip: "How far the fund has fallen from its highest close so far.\\nThe rules don't use it. It shows what they protect against.\\nA deep fall with no crash exit means the crash signal is set too slow or too deep." }
        ],
        decision: {
          action: zoneHold === "cash" ? "Stay in cash"
            : zone === "normal" ? "Buy " + zoneHold : "Hold " + zoneHold,
          note: "signal is " + pctStr + " vs the " + CN + " — " + zone + " band",
          tone: zoneTone,
          reasons: [
            { name: "Band", val: A + " " + pctStr + " vs " + CN, tag: zone + " · " + holdTxt,
              lean: zone === "normal" ? "buy" : zoneHold === "cash" ? "cash" : "out" }
          ]
        }
      }
    };
  }
}`;

// #44 — #41 plus a one-way credit veto on the Chicago Fed NFCI: while the
// index reads above the threshold (a credit crunch), everything goes to cash
// regardless of the price bands; when it calms, the bands decide again. The
// veto can only ever REMOVE leverage. Validated Aug 2026: era tables 1973/1990
// (x5.8/x2.3 at real cash rates), 52-window walk-forward, arc-preserving
// bootstrap (86.5% OOS path wins), ALFRED vintage check, placebo test (beats
// 98.7% of random same-length vetoes). Dormant since Jul 2009 — by design it
// does nothing outside genuine credit crises (1973-75, Volcker, 1987, GFC).
// Default threshold 0.4 (the era-consistent point of the validated 0.4-0.6
// plateau under cycle-lift semantics); default lift = "cycle" (veto ends when
// NFCI calms OR a crash exit->recovery completes while vetoed), which beat
// the calm-only variant on walk-forward (12W/2L vs 11W/10L) and bootstrap
// (382/400 vs 346/400 path wins) — see veto-cycle.cjs in the research notes.
CODE[44] = `{
  name: "NFCI veto, med stretch with SQQQ and med crash exit",
  params: [
    { section: "Fund & signal" },
    { id: "asset", label: "Fund traded", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "stat", label: "Center line", text: "Compare its close with its {}.", default: "median", options: [
      { value: "median", label: "Median" }, { value: "sma", label: "Moving average" },
      { value: "rsi", label: "RSI (vs its 50 midline)" } ] },
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 250, options:
      [5, 7, 10, 14].concat(Array.from({ length: 6 }, (_, k) => 20 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175, 180, 190, 200], Array.from({ length: 82 }, (_, k) => 209 + k), Array.from({ length: 21 }, (_, k) => 300 + 10 * k)) },
    { section: "Overextended — sell the melt-up" },
    { id: "overPct", label: "Above line (%)", text: "Switch out when it closes {} above the line.", unit: "%", default: 55, options:
      [2, 4, 5].concat(Array.from({ length: 4 }, (_, k) => 6 + 2 * k), [15, 18, 20, 22, 25, 28, 30, 32], Array.from({ length: 82 }, (_, k) => +(34.5 + 0.5 * k).toFixed(1)), Array.from({ length: 45 }, (_, k) => 80 + 5 * k)) },
    { id: "park", label: "Then hold", text: "Then hold {} until it closes back under the line.", default: "sqqq", options: ${fundOptionsSrc(["sqqq", "cash", "qqq", "spy", "sso", "qld"], OUT_FUNDS)} },
    { section: "Crash signal — the exit measures against this" },
    { id: "crashStat", label: "Center line", text: "The crash exit measures against {}.", default: "same", options: [
      { value: "same", label: "Same as main" }, { value: "median", label: "Median" },
      { value: "sma", label: "Moving average" }, { value: "rsi", label: "RSI (vs its 50 midline)" } ] },
    { id: "crashWindow", label: "Window (days)", text: "That line covers {}.", unit: " days", default: 0, options:
      [{ value: 0, label: "Same as main" }].concat(Array.from({ length: 28 }, (_, k) => 5 + k), Array.from({ length: 4 }, (_, k) => 40 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175], Array.from({ length: 4 }, (_, k) => 180 + 10 * k), Array.from({ length: 96 }, (_, k) => 217 + k), Array.from({ length: 19 }, (_, k) => 320 + 10 * k)) },
    { section: "Crash exit — leave when it breaks down" },
    { id: "exitPct", label: "Below line (%)", text: "Sell on the first close under a level {} from that line.", unit: "%", default: -28, options:
      Array.from({ length: 201 }, (_, k) => +(20 - 0.5 * k).toFixed(1)) },
    { id: "crashAsset", label: "Then hold", text: "Then hold {} until the price recovers above that level.", default: "cash", options: ${fundOptionsSrc(["cash", "sqqq", "qqq", "spy", "sso", "qld", "tqqq", "spxl"], OUT_FUNDS)} },
    { id: "slopeGate", label: "Only if line slope below (%/yr)", text: "Only while the line rises less than {} a year.", unit: "%", default: 20, options:
      [{ value: 999, label: "Off" }].concat(Array.from({ length: 201 }, (_, k) => -50 + k)) },
    { id: "belowGate", label: "Only after days below line", text: "And only after {} closes in a row under the line.", default: 10, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 100 }, (_, k) => 1 + k)) },
    { section: "Credit veto — NFCI (Chicago Fed)", switch: true },
    { id: "nfciTh", label: "Go to cash when NFCI above", text: "Go to cash while the NFCI is above {}.", default: 0.4, options:
      [{ value: 999, label: "Off" }].concat(Array.from({ length: 101 }, (_, k) => +(0.02 * k).toFixed(2))) },
    { id: "vetoEnd", label: "Veto lifts when", text: "The veto lifts when {}.", default: "cycle", options: [
      { value: "cycle", label: "NFCI calms OR a crash exit→recovery completes" },
      { value: "nfci", label: "NFCI calms only" } ] },
    { section: "Execution & costs" },
    { id: "splitDays", label: "One trade per day", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }
  ],
  columns: [
    { key: "assetPrice", label: "Fund", tip: "Closing price of the traded fund." },
    { key: "medianPrice", label: "Center", tip: "The center line in dollars: the median or moving average over the set number of days.\\nWith RSI: price × 50 ÷ RSI." },
    { key: "abovePct", label: "vs line", tip: "How far the main signal sits above (+) or below (−) its center, in percent." },
    { key: "nfci", label: "NFCI", tip: "Chicago Fed National Financial Conditions Index. Each weekly reading is used a week later.\\nAbove 0: conditions are tighter than average.\\nAbove the veto level: a credit crunch, so everything goes to cash." },
    { key: "zone", label: "Band", tip: "Which band the close landed in.\\nCREDIT VETO: the NFCI veto holds everything in cash." },
    { key: "fee", label: "Fee", tip: "Trading cost paid on this row's trade." }
  ],
  run(data, p) {
    const log = [];
    const px = data[p.asset] || data.tqqq;
    const W = Math.max(2, p.window || 250);
    // Memory before the entry: the rules run over the WARM days before it on a
    // notional account, unlogged, so the first day holds what a strategy that
    // had been running all along would hold, with a crash exit, a count of closes under the line or a credit veto carried in.
    // Until 2026-11-10 the rules started blank at the entry: an entry inside a
    // sold-out stretch bought at once, and about one sampled entry day in six
    // of 2010-2024 held something else for a while. Two windows of memory
    // already hold what a memory over the whole history holds on every entry
    // day tested from 1975 to 2024; three leave room.
    const entryIdx = p.startIdx, entryInitial = p.initial, WARM = 3 * W;
    p = Object.assign({}, p, { startIdx: Math.max(0, entryIdx - WARM), initial: entryInitial > 0 ? entryInitial : 1 });
    const over = (p.overPct || 0) / 100;
    const exitB = (p.exitPct || 0) / 100;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    const crashAsset = p.crashAsset || "cash";
    const nfciTh = p.nfciTh == null ? 0.4 : +p.nfciTh, CREDIT = "Credit stress (NFCI)";   // CREDIT: its chart panel
    const nfciArr = data.nfci || null;
    // Veto-lift semantics. "cycle" (default): NFCI is a crash START signal —
    // the veto arms when NFCI crosses above the threshold and lifts when
    // EITHER NFCI calms OR the price engine completes a full crash-exit →
    // recovery cycle while vetoed (the price side has re-earned entry, so
    // elevated credit stress alone no longer keeps us out). "nfci": stay in
    // cash the whole time NFCI reads above the threshold.
    const vetoCycle = (p.vetoEnd || "cycle") !== "nfci";
    let vetoActive = false, cycleExit = false, prevAbove = false;

    const useMed = p.stat !== "sma";
    const mainRsi = p.stat === "rsi";
${RSI_PANELS_SNIPPET}
    const crashSame = p.crashStat === "same" || p.crashStat == null;
    const crashRsi = crashSame ? mainRsi : p.crashStat === "rsi";
    const W2raw = +p.crashWindow || 0;
    const W2 = W2raw > 0 ? Math.max(2, W2raw) : W;
    const useMedC = crashSame ? useMed : p.crashStat !== "sma";
    const sameLine = W2 === W && crashRsi === mainRsi && (crashRsi || useMedC === useMed);

    const mkRoll = (Wn) => {
      const win = []; let sum = 0;
      const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
      const warmFrom = Math.max(0, p.startIdx - Wn + 1);
      return {
        warmFrom, Wn,
        ins(v) { win.splice(lb(v), 0, v); sum += v; },
        rem(v) { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); sum -= v; } },
        center(m) { const n = win.length; return n === 0 ? 0 : (m ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : sum / n); }
      };
    };
    const mkRsi = (Wn) => {
      let ag = 0, al = 0, cnt = 0;
      const upd = (i) => {
        if (!(px[i] > 0 && px[i - 1] > 0)) return;
        const d = px[i] - px[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
        if (cnt < Wn) { ag += g; al += l; cnt++; if (cnt === Wn) { ag /= Wn; al /= Wn; } }
        else { ag = (ag * (Wn - 1) + g) / Wn; al = (al * (Wn - 1) + l) / Wn; }
      };
      for (let k = Math.max(1, p.startIdx - 4 * Wn); k < p.startIdx; k++) upd(k);
      return { step: upd, val() { return cnt < Wn ? 0 : (al === 0 ? 100 : 100 - 100 / (1 + ag / al)); } };
    };
    const rollM = mainRsi ? null : mkRoll(W);
    const rollC = crashRsi ? null : (sameLine ? rollM : mkRoll(W2));
    const rsiM = mainRsi ? mkRsi(W) : null;
    const rsiC = crashRsi ? (mainRsi && W2 === W ? rsiM : mkRsi(W2)) : null;
    if (rollM) for (let k = rollM.warmFrom; k < p.startIdx; k++) if (px[k] > 0) rollM.ins(px[k]);
    if (rollC && rollC !== rollM) for (let k = rollC.warmFrom; k < p.startIdx; k++) if (px[k] > 0) rollC.ins(px[k]);

    const slopeGate = p.slopeGate == null ? 999 : +p.slopeGate;
    const belowGate = +p.belowGate || 0;
    const preC = new Float64Array(63);
    if (!crashRsi && slopeGate !== 999) {
      const pre = mkRoll(W2);
      const pf = Math.max(0, p.startIdx - 63 - W2 + 1);
      for (let k = pf; k < p.startIdx - 63; k++) if (px[k] > 0) pre.ins(px[k]);
      for (let j = 0; j < 63; j++) {
        const k = p.startIdx - 63 + j;
        if (k >= 0 && px[k] > 0) pre.ins(px[k]);
        const dropK = k - W2;
        if (dropK >= pf && px[dropK] > 0) pre.rem(px[dropK]);
        preC[j] = k >= 0 ? pre.center(useMedC) : 0;
      }
    }
    const histC = new Float64Array(64);
    let belowC = 0, slopeC = 0;

    let cash = p.initial, shares = 0, held = "cash";
    let state = "normal", invested = p.initial, feeTotal = 0;
    let statePrev = "normal", stateIdx = p.startIdx;   // the close the price rules' state last changed at
    let med = 0, medC = 0, above = 0, aboveC = 0, zone = "normal";
    let sigM = 0, sigC = 0;
    let minAC = Infinity, maxAC = -Infinity;
    let stints = [], inCrash = false, stintLen = 0;
    let peakPx = 0, peakDate = "", ddNow = 0, maxDdSeen = 0;
    // Credit-veto bookkeeping for the signal cards.
    let nfNow = NaN, vetoOn = false, vetoDays = 0, vetoWindows = 0, wasVeto = false;

    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (px[i] > 0) {
        if (rollM) rollM.ins(px[i]);
        if (rollC && rollC !== rollM) rollC.ins(px[i]);
      }
      if (rollM) { const drop = i - W; if (drop >= rollM.warmFrom && px[drop] > 0) rollM.rem(px[drop]); }
      if (rollC && rollC !== rollM) { const dropC = i - W2; if (dropC >= rollC.warmFrom && px[dropC] > 0) rollC.rem(px[dropC]); }
      if (rsiM && i > 0) rsiM.step(i);
      if (rsiC && rsiC !== rsiM && i > 0) rsiC.step(i);
      med = mainRsi ? 50 : rollM.center(useMed);
      sigM = mainRsi ? rsiM.val() : px[i];
      medC = sameLine ? med : (crashRsi ? 50 : rollC.center(useMedC));
      sigC = sameLine ? sigM : (crashRsi ? rsiC.val() : px[i]);
      above = med > 0 && sigM > 0 ? sigM / med - 1 : 0;
      aboveC = medC > 0 && sigC > 0 ? sigC / medC - 1 : 0;
      const dayN = i - p.startIdx;
      const prevC = crashRsi ? 50 : (dayN >= 63 ? histC[(dayN - 63) % 64] : preC[dayN] || 0);
      slopeC = prevC > 0 && medC > 0 ? (Math.pow(medC / prevC, 4) - 1) * 100 : 0;
      histC[dayN % 64] = medC;
      belowC = (medC > 0 && sigC > 0 && sigC < medC) ? belowC + 1 : 0;
      if (medC > 0 && sigC > 0) {
        if (aboveC < minAC) minAC = aboveC;
        if (aboveC > maxAC) maxAC = aboveC;
      }
      if (px[i] > 0) {
        if (px[i] > peakPx) { peakPx = px[i]; peakDate = data.dates[i]; }
        ddNow = peakPx > 0 ? px[i] / peakPx - 1 : 0;
        if (-ddNow > maxDdSeen) maxDdSeen = -ddNow;
      }
      nfNow = nfciArr ? nfciArr[i] : NaN;
      let fired = null;   // the chart panel whose rule fired this close's trade
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (held === "cash") cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }

      if (med > 0 && medC > 0 && sigM > 0 && sigC > 0 && px[i] > 0) {
        const pOver = med * (1 + over), pExit = medC * (1 + exitB);
        if (state === "normal" || state === "over") {
          if (sigM > pOver) state = "over";
          else if (sigC < pExit
            && (slopeGate === 999 || slopeC < slopeGate)
            && (belowGate === 0 || belowC >= belowGate)) state = "crashCash";
          else state = "normal";
        } else if (sigC > pExit) state = "normal";
        zone = state === "over" ? "overextended" : state === "normal" ? "normal" : "crash";
        if (state !== statePrev) { statePrev = state; stateIdx = i; }
        // The one-way credit veto: only ever a reason to be in cash.
        const nfAbove = nfciTh !== 999 && isFinite(nfNow) && nfNow > nfciTh;
        if (!vetoCycle) vetoOn = nfAbove;
        else {
          if (nfAbove && !prevAbove) { vetoActive = true; cycleExit = false; }
          if (!nfAbove) vetoActive = false;
          if (vetoActive) {
            if (state === "crashCash") cycleExit = true;
            else if (cycleExit) vetoActive = false;   // price re-earned entry: release
          }
          vetoOn = vetoActive;
        }
        prevAbove = nfAbove;
        const vetoMoved = vetoOn !== wasVeto;   // the veto began or ended at this close
        if (vetoOn) { vetoDays++; if (!wasVeto) vetoWindows++; }
        wasVeto = vetoOn;
        let want = state === "normal" ? p.asset
          : state === "over" ? p.park
          : crashAsset;
        if (vetoOn) want = "cash";
        if (p.splitDays && want !== held && held !== "cash" && want !== "cash") want = "cash"; // leg 1 today, buy re-checks next bar
        if (want !== held) {
          const oldPx = priceOf(held, i);
          if (held !== "cash" && oldPx > 0) {
            const gross = shares * oldPx, f = gross * cost;
            cash += gross - f; fee += f; shares = 0;
          }
          const newPx = priceOf(want, i);
          if (want === "cash" || newPx > 0) {
            if (want !== "cash") { const f = cash * cost; shares = (cash - f) / newPx; fee += f; cash = 0; }
            action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
            note = vetoOn ? "NFCI " + nfNow.toFixed(2) + " > " + nfciTh + " — credit veto"
              : (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs line — " + zone;
            // The veto's own trades go in the NFCI panel, the rest in the price
            // panel: the veto starting, or ending as NFCI calms (a crash cycle
            // that lifts it is the price's doing).
            fired = vetoMoved && (vetoOn || !nfAbove) ? CREDIT : null;
            held = want;
          }
        } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
          const f = cash * cost;
          shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
          if (action === "contribution") note = "contribution deployed";
        }
      }
      const wasCrash = inCrash;
      inCrash = state === "crashCash";
      if (inCrash) stintLen++;
      if (wasCrash && !inCrash) { stints.push(stintLen); stintLen = 0; }
      feeTotal += fee;
      if (i < entryIdx) continue;   // memory only: nothing before the entry is logged
      if (i === entryIdx) {
        // The account starts at this close: the initial amount (and a contribution dated today) in what
        // the rules hold now, less the cost of buying it.
        const pxE = priceOf(held, i), inFund = held !== "cash" && pxE > 0 ? shares * pxE : 0, total = inFund + cash;
        const scale = total > 0 ? (entryInitial + contributed) / total : 0;
        fee = inFund * scale * cost; shares = pxE > 0 ? (inFund * scale - fee) / pxE : 0; cash *= scale;
        invested = entryInitial + contributed; feeTotal = fee;
        stints = []; stintLen = inCrash ? 1 : 0; peakPx = px[i]; peakDate = data.dates[i]; ddNow = 0; maxDdSeen = 0; vetoDays = vetoOn ? 1 : 0; vetoWindows = vetoOn ? 1 : 0;
        note = (held === "cash" ? "In cash" : "Holding " + held.toUpperCase()) + " at the entry: " + (vetoOn ? "NFCI " + nfNow.toFixed(2) + " > " + nfciTh + " — credit veto" : (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs line — " + zone + (stateIdx < entryIdx ? ", since " + data.dates[stateIdx] + ", before the entry" : ""));
      }
      const medPlot = mainRsi ? (sigM > 0 ? px[i] * 50 / sigM : 0) : med;
      const hp = priceOf(held, i);
      const stockVal = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === entryIdx) action = "start";
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          assetPrice: px[i] || 0, medianPrice: medPlot, abovePct: above * 100,
          nfci: isFinite(nfNow) ? nfNow : null,
          nfciVeto: nfciTh !== 999 && isFinite(nfNow) ? nfciTh : null,
          ...(fired ? { firedBy: fired } : {}),
          zone: vetoOn ? "CREDIT VETO" : zone,
          overLine: medPlot * (1 + over), exitLine: medPlot * (1 + exitB),
${TWO_SIGNAL_RSI_ROW_SNIPPET}
        });
      }
    }

    const A = p.asset.toUpperCase(), K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    const lbl = id => id === "cash" ? "cash" : id.toUpperCase();
    const CN = mainRsi ? "RSI(" + W + ")" : (useMed ? "median" : "avg");
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const zoneTone = vetoOn ? "bad" : zone === "normal" ? "good" : "bad";
    const holdTxt = held === "cash" ? "cash" : held.toUpperCase();
    // Two panels: the price with the lines set from its center, and NFCI with
    // the credit veto, the rule that reads it.
    const PRICE = A + " price";
    const priceLines = [
      { key: "assetPrice", label: A + " price", group: PRICE },
      mainRsi ? { key: "medianPrice", label: "RSI(" + W + ") line", group: PRICE } : { key: "medianPrice", label: W + "-day " + CN, group: PRICE },
      { key: "exitLine", label: "Crash exit (" + (p.exitPct || 0) + "%)", group: PRICE },
      { key: "overLine", label: "Overextended (+" + (p.overPct || 0) + "%)", group: PRICE }
    ];
${TWO_SIGNAL_RSI_LINES_SNIPPET}
    if (nfciTh !== 999) chartLines.push({ key: "nfci", label: "NFCI", unit: "num", group: CREDIT }, { key: "nfciVeto", label: "Credit veto", unit: "num", group: CREDIT });
    if (inCrash && stintLen > 0) stints.push(stintLen);
    const nfciStr = isFinite(nfNow) ? (nfNow >= 0 ? "+" : "") + nfNow.toFixed(2) : "n/a";
    const vetoDist = isFinite(nfNow) && nfciTh !== 999 ? (nfciTh - nfNow) : NaN;
    return {
      log: log,
      lines: chartLines,
      signals: {
        cards: [
          { label: mainRsi ? "RSI(" + W + ") vs 50" : A + " vs " + W + "-day " + CN,
            value: (above >= 0 ? "▲ " : "▼ ") + pctStr,
            tone: zone === "normal" ? "good" : "bad",
            icon: above >= 0 ? "trendUp" : "trendDown",
            sub: (mainRsi ? sigM.toFixed(1) + " vs 50" : (px[p.endIdx] || 0).toFixed(2) + " vs " + med.toFixed(2) + " " + CN),
            tip: "How far the close sits from the center line.\\nAbove +" + (p.overPct || 0) + "%: switch to " + K + ".\\nBelow " + (p.exitPct || 0) + "%, after the slope and days-below checks: sell to " + lbl(crashAsset) + "." },
          { label: "Current band",
            value: vetoOn ? "CREDIT VETO" : zone,
            tone: zoneTone,
            icon: "sliders",
            sub: "holding " + holdTxt,
            tip: "Which band the last close landed in.\\nOverextended: parked. Normal: holding the fund. Crash: sold.\\nCREDIT VETO: everything in cash, whatever the band." },
          { label: "NFCI credit veto",
            value: nfciStr,
            tone: nfciTh === 999 ? "good" : (vetoOn ? "bad" : "good"),
            icon: "shield",
            sub: nfciTh === 999 ? "veto off"
              : vetoOn ? "ABOVE +" + nfciTh + " — in cash until it calms" + (vetoCycle ? " or a crash cycle completes" : "")
              : "veto at +" + nfciTh + " (" + vetoDist.toFixed(2) + " away) · fired " + vetoWindows + "x, " + vetoDays + "d this run",
            tip: "Chicago Fed National Financial Conditions Index. Each weekly reading is used a week later.\\nAbove +" + (nfciTh === 999 ? "0.4" : nfciTh) + ": a credit crunch, so everything goes to cash.\\nIt only ever moves money to cash.\\nThe veto lifts when the index calms" + (vetoCycle ? ", or sooner once a crash exit and its recovery both happen during the veto" : "") + ".\\nIt has not fired since July 2009." },
          { label: "Crash exit",
            value: (p.exitPct || 0) + "%",
            icon: "shield",
            sub: "then hold " + lbl(crashAsset)
              + (slopeGate !== 999 ? " · needs slope<" + slopeGate : "")
              + (belowGate > 0 ? " · " + belowGate + "d below" : ""),
            tip: "Sells " + A + " to " + lbl(crashAsset) + " at a close this far below the center line.\\nThe slope and days-below checks must pass too.\\nBought back when the close recovers above the crash exit line." },
          { label: A + " drawdown",
            value: (ddNow * 100).toFixed(1) + "%",
            tone: ddNow > -0.15 ? "good" : "bad",
            icon: "trendDown",
            sub: "from " + peakPx.toFixed(2) + " high (" + peakDate + "); worst " + (-maxDdSeen * 100).toFixed(0) + "%",
            tip: "How far the fund has fallen from its highest close so far.\\nThe rules don't use it. It shows what they protect against." }
        ],
        decision: {
          action: vetoOn ? "Stay in cash — credit veto"
            : (state === "normal" ? "Buy " + A : state === "over" ? "Hold " + K : lbl(crashAsset) === "cash" ? "Stay in cash" : "Hold " + lbl(crashAsset)),
          note: vetoOn ? "NFCI " + nfciStr + " above +" + nfciTh + " — waiting for credit conditions to calm"
            : "signal is " + pctStr + " vs the " + CN + " — " + zone + " band; NFCI " + nfciStr,
          tone: zoneTone,
          reasons: [
            { name: "Band", val: A + " " + pctStr + " vs " + CN, tag: zone + " · " + holdTxt,
              lean: zone === "normal" ? "buy" : holdTxt === "cash" ? "cash" : "out" },
            { name: "Credit (NFCI)", val: nfciStr + " vs +" + (nfciTh === 999 ? "off" : nfciTh),
              tag: vetoOn ? "VETO — cash" : "calm",
              lean: vetoOn ? "cash" : "buy" }
          ]
        }
      }
    };
  }
}`;


// #45 — #44 with two changes and nothing else: the exit is a plain sell line
// (default: the center itself, no gates) and a buy-back line sits 28% under
// the center. After a sell, a close at or below the buy-back line marks a
// crash; the first close back above it buys without waiting for the sell
// line. Until the price has closed above the sell line again, the buy-back
// line is also the sell line, so a close back under it sells again and the
// next close above it buys again: two sell lines, one for the way down from
// above and one around the crash level. SQQQ at +55%, the credit veto, costs
// and one-trade-per-day are #44's. With exitPct -28, slopeGate 20, belowGate
// 10 and bbPct Off it reproduces #44 row for row (checked across 22,984 rows
// when it was written; tests/library-withdrawals.cjs does not cover that).
// From 2026-10-29 to 2026-11-10 the defaults were the best fit on Q1 2010 to
// Q4 2025 (six searches, 286,000 runs of this code, scratchpad r5/bb-fit.cjs):
// sell line +10% (above the center), 4 closes, buy-back -32% with all the
// money, 100.8% a year against 91.8% for the earlier -3 / 5 / -34 / half. The
// recheck of 2026-11-10 (research/recheck/) found what that
// fit rested on: with the sell line above the center, a correction's low
// usually stays above the center too, the line half way from the center to
// the low then lies under the price, and the buy-back comes after the closes
// in a row whatever they are (36 of 44 buy-backs in 2010-2025, none at the
// sell line), with the sell line off until a close back above it. With that
// path closed the fit makes 105.8%, and in 2026, out of the fit, it made 18%
// while its own nearby settings made 57% at the median. The defaults are
// back at the user's -3 / 5 / -34 (2026-10-21), keeping the whole-money buy
// at the line: the rules then do what the card says, the worst nearby
// setting makes 97% instead of 89%, and the Monday version makes 114.7%
// against 118.9% for the fit (116.8% before the Monday rule took every down
// Monday).
CODE[45] = `{
  name: "SQQQ stretch, sell line + crash buy-back",
  params: [
    { section: "Fund & signal" },
    { id: "asset", label: "Fund traded", tip: "The fund held whenever the strategy is in the market.", text: "Hold {} as the main fund.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qld", "spxl", "sso", "qqq", "spy"], LONG_FUNDS)} },
    { id: "stat", label: "Center line", tip: "What the price is compared to.\\nSpikes pull a moving average. A median ignores them.", text: "Compare its close with its {}.", default: "median", options: [
      { value: "median", label: "Median" }, { value: "sma", label: "Moving average" },
      { value: "rsi", label: "RSI (vs its 50 midline)" } ] },
    { id: "window", label: "Window (days)", tip: "Trading days the center line covers. Longer is smoother and slower.", text: "The line covers the last {} days.", default: 250, options:
      [5, 7, 10, 14].concat(Array.from({ length: 6 }, (_, k) => 20 + 10 * k), [75], Array.from({ length: 10 }, (_, k) => 80 + 10 * k), [175, 180, 190, 200], Array.from({ length: 82 }, (_, k) => 209 + k), Array.from({ length: 21 }, (_, k) => 300 + 10 * k)) },
    { section: "Overextended — sell the melt-up" },
    { id: "overPct", label: "Above line (%)", tip: "Switch to the fund below at a close this far above the center line.\\nSwitch back at the first close under it.", text: "Switch out when it closes {} above the line.", unit: "%", default: 55, options:
      [2, 4, 5].concat(Array.from({ length: 4 }, (_, k) => 6 + 2 * k), [15, 18, 20, 22, 25, 28, 30, 32], Array.from({ length: 82 }, (_, k) => +(34.5 + 0.5 * k).toFixed(1)), Array.from({ length: 45 }, (_, k) => 80 + 5 * k)) },
    { id: "park", label: "Then hold", tip: "What to hold until the price closes back under that line.", text: "Then hold {} until it closes back under the line.", default: "sqqq", options: ${fundOptionsSrc(["sqqq", "cash", "qqq", "spy", "sso", "qld"], OUT_FUNDS)} },
    { section: "Sell line — leave when it breaks down" },
    { id: "exitPct", label: "Level vs center line (%)", tip: "Sell on the first close under this level. Negative is below the center line, positive above it.", text: "Sell on the first close under a level {} from the line.", unit: "%", default: -3, options:
      Array.from({ length: 201 }, (_, k) => +(20 - 0.5 * k).toFixed(1)) },
    { id: "crashAsset", label: "Then hold", tip: "What to hold after selling, until the strategy buys back.", text: "Then hold {} until it buys back.", default: "cash", options: ${fundOptionsSrc(["cash", "sqqq", "qqq", "spy", "sso", "qld", "tqqq", "spxl"], OUT_FUNDS)} },
    { id: "confirmDays", label: "Buy back after closes above line", tip: "Closes in a row above the line before buying back. Selling needs one.", text: "Buy back after {} closes in a row above the line.", default: 5, options:
      Array.from({ length: 100 }, (_, k) => 1 + k) },
    { id: "dipReentry", label: "Re-enter a correction", tip: "Where the re-entry line sits, from the center line down to the correction's low.\\n25%: a quarter of the way down. 100%: at the low.\\n0%: wait for the sell line.", text: "In a correction, buy back above a line {} of the way from the center line down to its low.", unit: "%", default: 50, options:
      Array.from({ length: 101 }, (_, k) => k) },
    { section: "Buy-back line — after a crash, re-enter here instead of waiting for the sell line; it sells again below it", switch: true },
    { id: "bbPct", label: "Below line (%)", tip: "How far under the center line counts as a crash.", text: "A crash is a close {} from the line.", unit: "%", default: -34, options:
      [{ value: 999, label: "Off" }].concat(Array.from({ length: 141 }, (_, k) => +(-80 + 0.5 * k).toFixed(1))) },
    { id: "bbSlice", label: "Buy a slice at the line right away", tip: "Share of the money bought at the first close under the buy-back line.\\nThe rest waits for the closes in a row above it.\\n0%: buy nothing there.", text: "At the first close under it, buy back with {} of the money.", unit: "%", default: 100, options:
      Array.from({ length: 101 }, (_, k) => k) },
    { id: "sliceStop", label: "Slice stop (% under its price)", tip: "Sells the slice if the price falls this far below its buy price.", text: "Sell that slice if it falls {} under its price.", unit: "%", default: 20, options:
      Array.from({ length: 111 }, (_, k) => +(5 + 0.5 * k).toFixed(1)) },
    { id: "sliceCap", label: "Slices per sold-out stint", tip: "Slices allowed before the strategy is fully back in.", text: "Slices allowed per sold-out stint: {}.", default: 1, options:
      Array.from({ length: 100 }, (_, k) => 1 + k).concat([{ value: 999, label: "No limit" }]) },
    { section: "Execution & costs" },
    { id: "splitDays", label: "One trade per day", tip: "Yes: a switch sells today and buys tomorrow. No: both at one close.", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", tip: "Yearly rate earned on money held in cash.", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", tip: "Charged on every buy and sell, as a share of the amount traded.", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }
  ],
  columns: [
    { key: "assetPrice", label: "Fund", tip: "Closing price of the traded fund." },
    { key: "medianPrice", label: "Center", tip: "The center line in dollars: the median or moving average over the set number of days.\\nWith RSI: price × 50 ÷ RSI." },
    { key: "abovePct", label: "vs line", tip: "How far the main signal sits above (+) or below (−) its center, in percent." },
    { key: "zone", label: "Band", tip: "Where the close landed: overextended (above the overextended line), between lines, or sold." },
    { key: "closesAbove", label: "Closes above", tip: "While sold out: closes in a row above the line it buys back at.\\nAfter a crash: the buy-back line. After a correction: the re-entry line.\\nOtherwise: the sell line.\\nA buy waits for the set count. A sale never waits." },
    { key: "slice", label: "Slice", tip: "Share of the money bought at the first close under the buy-back line. Shown while held.\\nSold if the price falls the slice stop below its buy price.\\nA new slice needs a close above the line, then one under it.\\nAt most the set number of slices per sold-out stint." },
    { key: "reentryLine", label: "Re-entry line", tip: "The price the strategy buys back at after a correction.\\nIt sits part of the way up from the correction's low to the center line.\\nRe-enter a correction sets how far. Never below the buy-back line.\\nBlank in the market, after a crash, and when the setting is off." },
    { key: "fee", label: "Fee", tip: "Trading cost paid on this row's trade." }
  ],
  run(data, p) {
    const log = [];
    const px = data[p.asset] || data.tqqq;
    const W = Math.max(2, p.window || 250);
    // Memory before the entry: the rules run over the WARM days before it on a
    // notional account, unlogged, so the first day holds what a strategy that
    // had been running all along would hold, with a sale, a marked crash, a slice or a count of closes carried in.
    // Until 2026-11-10 the rules started blank at the entry: an entry inside a
    // sold-out stretch bought at once, and about one sampled entry day in six
    // of 2010-2024 held something else for a while. Two windows of memory
    // already hold what a memory over the whole history holds on every entry
    // day tested from 1975 to 2024; three leave room.
    const entryIdx = p.startIdx, entryInitial = p.initial, WARM = 3 * W;
    p = Object.assign({}, p, { startIdx: Math.max(0, entryIdx - WARM), initial: entryInitial > 0 ? entryInitial : 1 });
    const over = (p.overPct || 0) / 100;
    const exitB = (p.exitPct || 0) / 100;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    const crashAsset = p.crashAsset || "cash";

    const useMed = p.stat !== "sma";
    const mainRsi = p.stat === "rsi";
${RSI_PANELS_SNIPPET}

    const mkRoll = (Wn) => {
      const win = []; let sum = 0;
      const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
      const warmFrom = Math.max(0, p.startIdx - Wn + 1);
      return {
        warmFrom, Wn,
        ins(v) { win.splice(lb(v), 0, v); sum += v; },
        rem(v) { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); sum -= v; } },
        center(m) { const n = win.length; return n === 0 ? 0 : (m ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : sum / n); }
      };
    };
    const mkRsi = (Wn) => {
      let ag = 0, al = 0, cnt = 0;
      const upd = (i) => {
        if (!(px[i] > 0 && px[i - 1] > 0)) return;
        const d = px[i] - px[i - 1], g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
        if (cnt < Wn) { ag += g; al += l; cnt++; if (cnt === Wn) { ag /= Wn; al /= Wn; } }
        else { ag = (ag * (Wn - 1) + g) / Wn; al = (al * (Wn - 1) + l) / Wn; }
      };
      for (let k = Math.max(1, p.startIdx - 4 * Wn); k < p.startIdx; k++) upd(k);
      return { step: upd, val() { return cnt < Wn ? 0 : (al === 0 ? 100 : 100 - 100 / (1 + ag / al)); } };
    };
    const rollM = mainRsi ? null : mkRoll(W);
    const rsiM = mainRsi ? mkRsi(W) : null;
    if (rollM) for (let k = rollM.warmFrom; k < p.startIdx; k++) if (px[k] > 0) rollM.ins(px[k]);

    const bbPct = p.bbPct == null ? 999 : +p.bbPct;
    const bbB = bbPct === 999 ? 0 : bbPct / 100;
    // A slice of the money at the first close under the buy-back line, without
    // waiting for the closes above it: the five-close rule enters a V-shaped
    // recovery (2020, 2025) a long way up from the low, and a slice bought at
    // the line takes part of that move. It is stopped SLICE_STOP under its own
    // price, and a new slice needs a fresh cross under the line, so a bear
    // market costs at most one slice per leg; a sold-out stint buys at most
    // sliceCap slices, because 2022 bought three (April, August, November)
    // and stopped all three. The rest waits for the buy-back.
    const sliceF = bbPct === 999 ? 0 : Math.max(0, Math.min(1, (+p.bbSlice || 0) / 100));
    const SLICE_STOP = Math.max(0.05, Math.min(0.5, (p.sliceStop == null ? 20 : +p.sliceStop) / 100));
    const sliceCap = p.sliceCap == null ? 1 : +p.sliceCap;
    // Buying back waits for this many closes in a row above the line; selling
    // acts on the first close. 1 = the first close buys. The asymmetry is the
    // whipsaw defence: in a crash the big up days are the traps, and a sale
    // reversed a day later costs the gap between the two closes.
    const confirmDays = Math.max(1, Math.round(+p.confirmDays) || 1);
    // Re-entry after a correction. Sold out with the sell line reclaimed only
    // when the price has climbed all the way back, every such re-entry since
    // 2010 bought higher than it sold; the corrections that bottomed between
    // 10% and 34% under the center cost the most, because nothing let the
    // strategy back in before the line. dipF puts the re-entry line at that
    // share of the low's depth under the center instead: 0.25 a quarter of the
    // way down from the center, 1 the low itself (never below the buy-back
    // line, whose own rule governs deeper falls). The setting's words said
    // "of the way from its low" until 2026-11-10, which is the mirror image
    // at every value but 50.
    // Such a buy-back behaves like a crash buy-back: the buy-back line is the
    // sell line until the sell line is reclaimed. 0 = the sell line, as before.
    const dipF = Math.max(0, Math.min(1, (+p.dipReentry || 0) / 100));
    const dipText = Math.round((1 - dipF) * 100) + "% of the way back";
    // sellArmed: the normal sell line is live. A buy-back made under it switches it off until the price has closed
    // back above that line; until then the buy-back line is the sell line, so a close back under it
    // sells again. bbArmed: while sold out, the price has closed at or below the buy-back line.
    let sellArmed = true, bbArmed = false;
    let aboveRe = 0, aboveBB = 0;   // closes in a row above the re-entry line / the buy-back line
    let tr = false, trEntry = 0, trArmed = false, belowPrev = false, _frac = 1, sliceNote = "", sliceN = 0;   // the slice; sliceN = slices bought this stint
    let lowRel = 0;                   // the sold-out stint's lowest close, as a fraction of the center (≤ 0)
    // Trade notes say what was traded and which rule fired, naming the line with its setting.
    const nm = id => id === "cash" ? "cash" : String(id).toUpperCase();
    const closesTxt = confirmDays + (confirmDays > 1 ? " closes in a row" : " close");
    const exitLvl = ((p.exitPct || 0) > 0 ? "+" : "") + (p.exitPct || 0) + "%";   // the sell line can sit above the center line
    const overTxt = "the overextended line (+" + (p.overPct || 0) + "%)", exitTxt = "the sell line (" + exitLvl + ")", bbTxt = "the buy-back line (" + bbPct + "%)";
    const shareTxt = f => f >= 0.99 ? "all the money" : f >= 0.74 ? "three quarters of the money" : f >= 0.49 ? "half the money" : f >= 0.32 ? "a third of the money" : "a quarter of the money";
    let why = "", splitFrom = "", splitIdx = -9;   // why: the rule that changed the state today; splitFrom/splitIdx: leg one of a switch

    let cash = p.initial, shares = 0, held = "cash";
    let state = "normal", invested = p.initial, feeTotal = 0;
    let statePrev = "normal", stateIdx = p.startIdx;   // the close the state last changed at
    let med = 0, above = 0, zone = "normal";
    let sigM = 0;
    let stints = [], inCrash = false, stintLen = 0;
    let peakPx = 0, peakDate = "", ddNow = 0, maxDdSeen = 0;

    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (px[i] > 0 && rollM) rollM.ins(px[i]);
      if (rollM) { const drop = i - W; if (drop >= rollM.warmFrom && px[drop] > 0) rollM.rem(px[drop]); }
      if (rsiM && i > 0) rsiM.step(i);
      med = mainRsi ? 50 : rollM.center(useMed);
      sigM = mainRsi ? rsiM.val() : px[i];
      above = med > 0 && sigM > 0 ? sigM / med - 1 : 0;
      if (px[i] > 0) {
        if (px[i] > peakPx) { peakPx = px[i]; peakDate = data.dates[i]; }
        ddNow = peakPx > 0 ? px[i] / peakPx - 1 : 0;
        if (-ddNow > maxDdSeen) maxDdSeen = -ddNow;
      }
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (held === "cash") cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }

      if (med > 0 && sigM > 0 && px[i] > 0) {
        why = "";
        const pOver = med * (1 + over), pExit = med * (1 + exitB), pBuyBack = med * (1 + bbB);
        if (state === "crashCash") lowRel = Math.min(lowRel, sigM / med - 1);
        const pReenter = dipF > 0 ? Math.min(pExit, Math.max(pBuyBack, med * (1 + lowRel * dipF))) : pExit;
        aboveRe = sigM > pReenter ? aboveRe + 1 : 0;
        aboveBB = sigM > pBuyBack ? aboveBB + 1 : 0;
        if (state === "normal" || state === "over") {
          const was = state;
          if (!sellArmed && sigM >= pExit) sellArmed = true;   // back above the sell line: it is live again
          if (sigM > pOver) state = "over";
          else if (sellArmed && sigM < pExit) { state = "crashCash"; lowRel = sigM / med - 1; aboveRe = 0; why = "closed under " + exitTxt; }
          else if (!sellArmed && sigM < pBuyBack) { state = "crashCash"; sliceN = sliceCap; why = "closed back under " + bbTxt; }   // the second sell line: a failed buy-back sells everything, no slice until back in
          else state = "normal";
          if (was === "normal" && state === "over") why = "closed above " + overTxt;
          if (was === "over" && state === "normal") why = "closed back under " + overTxt;
        } else if (bbArmed && aboveBB >= confirmDays) { state = "normal"; sellArmed = sigM >= pExit; why = closesTxt + " above " + bbTxt; }   // crash buy-back: in early, the normal sell on hold unless this close is already back above it
        else if (aboveRe >= confirmDays) { const atSellLine = pReenter >= pExit * 0.999999; state = "normal"; sellArmed = atSellLine || sigM >= pExit; why = closesTxt + " above " + (atSellLine ? exitTxt : "the re-entry line"); }   // below the sell line: a buy-back, with the buy-back line as the sell line
        bbArmed = state === "crashCash" && bbPct !== 999 && (bbArmed || sigM <= pBuyBack);
        zone = state === "over" ? "overextended" : state === "normal" ? "between lines" : "sold";
        if (state !== statePrev) { statePrev = state; stateIdx = i; }
        const belowNow = sigM <= pBuyBack;
        if (sliceF > 0 && state === "crashCash") {
          if (belowNow && !belowPrev && sliceN < sliceCap) trArmed = true;
          if (tr && sigM < trEntry * (1 - SLICE_STOP)) { tr = false; trArmed = false; sliceNote = "Sold the slice: down " + Math.round(SLICE_STOP * 100) + "% from its buy price"; }
          else if (!tr && trArmed && belowNow) { tr = true; trEntry = sigM; trArmed = false; sliceN++; sliceNote = "Bought " + nm(p.asset) + " with " + shareTxt(sliceF) + ": first close under " + bbTxt; }
        } else { tr = false; trArmed = false; sliceN = 0; }
        belowPrev = belowNow;
        const prevFrac = _frac;
        _frac = state === "crashCash" ? (tr ? sliceF : 0) : 1;   // share of the money meant to be in the fund
        let want = state === "normal" ? p.asset
          : state === "over" ? p.park
          : (_frac > 0 ? p.asset : crashAsset);
        const target = want;
        if (p.splitDays && want !== held && held !== "cash" && want !== "cash") want = "cash"; // leg 1 today, buy re-checks next bar
        if (want !== held) {
          const oldPx = priceOf(held, i);
          if (held !== "cash" && oldPx > 0) {
            const gross = shares * oldPx, f = gross * cost;
            cash += gross - f; fee += f; shares = 0;
          }
          const newPx = priceOf(want, i);
          if (want === "cash" || newPx > 0) {
            if (want !== "cash") { const spend = want === p.asset ? cash * _frac : cash; const f = spend * cost; shares = (spend - f) / newPx; fee += f; cash -= spend; }
            action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
            const verb = action === "buy" ? "Bought " + nm(want) : action === "sell" ? "Sold " + nm(held) : "Switched " + nm(held) + " to " + nm(want);
            note = sliceNote || (why ? verb + ": " + why : action === "buy" && splitIdx === i - 1 ? verb + ", the day after selling " + splitFrom : verb);
            if (action === "sell" && target !== "cash") { splitFrom = nm(held); splitIdx = i; }
            sliceNote = "";
            held = want;
          }
        } else if (held === p.asset && priceOf(held, i) > 0 && _frac < 1) {
          // Holding the fund while only a slice is meant to be held. The slice is
          // bought once and left alone; this sells down to it only on the day a
          // full position and a slice decision coincide (the sell line and the
          // buy-back line crossed on the same day), and otherwise lets new money
          // in only up to the slice's share.
          const pxh = priceOf(held, i), total = shares * pxh + cash, excess = shares * pxh - total * _frac;
          if (prevFrac >= 1 && excess > total * 0.02) { const sh = excess / pxh, gross = sh * pxh, f = gross * cost; shares -= sh; cash += gross - f; fee += f; action = "sell"; note = "Sold " + nm(p.asset) + " down to " + shareTxt(sliceF) + ": closed under " + bbTxt; sliceNote = ""; }
          else if (prevFrac < 1 && -excess > total * 0.02 && cash > 0) { const spend = Math.min(cash, -excess), f = spend * cost; shares += (spend - f) / pxh; cash -= spend; fee += f; }
        } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
          const f = cash * cost;
          shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
          if (prevFrac < 1 && _frac >= 1) { action = "buy"; note = "Bought " + nm(p.asset) + " with the rest of the money" + (why ? ": " + why : ""); }
          else if (action === "contribution") note = "contribution deployed";
        }
      }
      const wasCrash = inCrash;
      inCrash = state === "crashCash";
      if (inCrash) stintLen++;
      if (wasCrash && !inCrash) { stints.push(stintLen); stintLen = 0; }
      feeTotal += fee;
      if (i < entryIdx) continue;   // memory only: nothing before the entry is logged
      if (i === entryIdx) {
        // The account starts at this close: the initial amount (and a contribution dated today) in what
        // the rules hold now, less the cost of buying it.
        const pxE = priceOf(held, i), inFund = held !== "cash" && pxE > 0 ? shares * pxE : 0, total = inFund + cash;
        const scale = total > 0 ? (entryInitial + contributed) / total : 0;
        fee = inFund * scale * cost; shares = pxE > 0 ? (inFund * scale - fee) / pxE : 0; cash *= scale;
        invested = entryInitial + contributed; feeTotal = fee;
        stints = []; stintLen = inCrash ? 1 : 0; peakPx = px[i]; peakDate = data.dates[i]; ddNow = 0; maxDdSeen = 0;
        note = (held === "cash" ? "In cash" : "Holding " + nm(held)) + " at the entry: " + zone + (tr ? ", with the slice bought at the buy-back line" : "") + (stateIdx < entryIdx ? ", since " + data.dates[stateIdx] + ", before the entry" : "");
      }
      const medPlot = mainRsi ? (sigM > 0 ? px[i] * 50 / sigM : 0) : med;
      const hp = priceOf(held, i);
      const stockVal = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === entryIdx) action = "start";
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          assetPrice: px[i] || 0, medianPrice: medPlot, abovePct: above * 100,
          zone: zone,
          ...(state === "crashCash" ? { closesAbove: Math.min(bbArmed ? aboveBB : aboveRe, confirmDays) } : {}),
          ...(tr ? { slice: Math.round(sliceF * 100) + "%" } : {}),
          ...(dipF > 0 && state === "crashCash" && !bbArmed && lowRel * dipF < exitB ? { reentryLine: medPlot * (1 + Math.max(bbB, lowRel * dipF)) } : {}),
          // The chart's line for the stint: the re-entry while sold out after a
          // correction, the slice's stop while a slice is held (a slice is only
          // bought under the buy-back line, where no re-entry line exists), in
          // price as the other lines are drawn.
          ...(dipF > 0 && state === "crashCash" && !bbArmed && lowRel * dipF < exitB ? { stintLine: medPlot * (1 + Math.max(bbB, lowRel * dipF)) }
            : tr ? { stintLine: (mainRsi ? px[i] / sigM : 1) * trEntry * (1 - SLICE_STOP) } : {}),
          overLine: medPlot * (1 + over), exitLine: medPlot * (1 + exitB),
          ...(bbPct === 999 ? {} : { buyBackLine: medPlot * (1 + bbB) }),
          ...(mainRsi && sigM > 0 ? Object.assign({ rsi: sigM, rsiOver: rsiPoint(med * (1 + over)), rsiExit: rsiPoint(med * (1 + exitB)) }, bbPct === 999 ? {} : { rsiBuyBack: rsiPoint(med * (1 + bbB)) }) : {})
        });
      }
    }

    const A = p.asset.toUpperCase(), K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    const lbl = id => id === "cash" ? "cash" : id.toUpperCase();
    const CN = mainRsi ? "RSI(" + W + ")" : (useMed ? "median" : "avg");
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const zoneTone = state === "normal" ? "good" : "bad";
    const holdTxt = held === "cash" ? "cash" : held.toUpperCase();
    const priceLines = [
      { key: "assetPrice", label: A + " price" },
      mainRsi ? { key: "medianPrice", label: "RSI(" + W + ") line" } : { key: "medianPrice", label: W + "-day " + CN },
      { key: "exitLine", label: "Sell line (" + exitLvl + ")" },
      { key: "overLine", label: "Overextended (+" + (p.overPct || 0) + "%)" }
    ];
    if (bbPct !== 999) priceLines.push({ key: "buyBackLine", label: "Buy-back (" + bbPct + "%)" });
    if (dipF > 0 || sliceF > 0) priceLines.push({ key: "stintLine", label: dipF > 0 && sliceF > 0 ? "Re-entry, slice stop" : dipF > 0 ? "Re-entry" : "Slice stop (-" + Math.round(SLICE_STOP * 100) + "%)" });
    // The signal read on the RSI gets the RSI itself in a panel under the price, with the three levels that read it.
    const chartLines = withRsiPanels(priceLines, A, [
      mainRsi && { key: "rsi", days: W, levels: [{ key: "rsiExit", label: "Sell line" }, { key: "rsiOver", label: "Overextended" }]
        .concat(bbPct === 999 ? [] : [{ key: "rsiBuyBack", label: "Buy-back" }]) }]);
    if (inCrash && stintLen > 0) stints.push(stintLen);
    return {
      log: log,
      lines: chartLines,
      signals: {
        cards: [
          { label: mainRsi ? "RSI(" + W + ") vs 50" : A + " vs " + W + "-day " + CN,
            value: (above >= 0 ? "▲ " : "▼ ") + pctStr,
            tone: state === "normal" ? "good" : "bad",
            icon: above >= 0 ? "trendUp" : "trendDown",
            sub: (mainRsi ? sigM.toFixed(1) + " vs 50" : (px[p.endIdx] || 0).toFixed(2) + " vs " + med.toFixed(2) + " " + CN),
            tip: "How far the close sits from the center line.\\nAbove +" + (p.overPct || 0) + "%: switch to " + K + ".\\nBelow " + exitLvl + ": sell to " + lbl(crashAsset) + "." },
          { label: "Current band",
            value: zone,
            tone: zoneTone,
            icon: "sliders",
            sub: "holding " + holdTxt,
            tip: "Where the last close landed: overextended (park), between lines (hold), sold (out)." },
          { label: "Sell line",
            value: exitLvl,
            icon: "shield",
            sub: (sellArmed ? "armed" : "on hold until a close above it") + " · then hold " + lbl(crashAsset)
              + (state === "crashCash" && !bbArmed ? " · " + Math.min(aboveRe, confirmDays) + " of " + confirmDays + " closes above " + (dipF > 0 && lowRel * dipF < exitB ? "the re-entry line" : "it") : confirmDays > 1 ? " · buys back after " + confirmDays + " closes above" : ""),
            tip: "A close this far below the center line sells " + A + " to " + lbl(crashAsset) + ".\\nBought back after " + confirmDays + (confirmDays > 1 ? " closes in a row" : " close") + " above this line.\\nAfter a crash, the buy-back line can buy back sooner.\\nThen this line is on hold and the buy-back line sells, until a close above this line." },
          { label: "Buy-back line",
            value: bbPct === 999 ? "off" : bbPct + "%",
            icon: "flag",
            tone: bbArmed ? "good" : "",
            sub: bbPct === 999 ? "re-entry only above the sell line"
              : bbArmed ? "ARMED — " + (confirmDays > 1 ? Math.min(aboveBB, confirmDays) + " of " + confirmDays + " closes above it; then buys " : "the first close above it buys ") + A + (tr ? " · " + Math.round(sliceF * 100) + "% already bought at the line, stop " + (trEntry * (1 - SLICE_STOP)).toFixed(2) : sliceF > 0 && sliceN >= sliceCap ? " · no new slice until back in the market" : "")
              : state === "crashCash" ? "waiting for a close at or below it"
              : sellArmed ? "idle while in the market" : "live — a close under it sells again",
            tip: "After a sell, a close at or below this line marks a crash.\\nThen " + confirmDays + (confirmDays > 1 ? " closes in a row" : " close") + " back above it buys " + A + " without waiting for the sell line.\\nUntil a close above the sell line, this line sells too.\\nA close back under it sells. The same count of closes above it buys again." },
          ...(dipF > 0 ? [{ label: "Re-entry line",
            value: state === "crashCash" && !bbArmed && lowRel * dipF < exitB ? (Math.max(bbB, lowRel * dipF) * 100).toFixed(1) + "%" : "—",
            icon: "flag",
            tone: "",
            sub: state === "crashCash" && !bbArmed
              ? (lowRel * dipF < exitB ? dipText + " from the low (" + (lowRel * 100).toFixed(0) + "%) · " + Math.min(aboveRe, confirmDays) + " of " + confirmDays + " closes above it" : "the correction is too shallow — the sell line applies")
              : bbArmed ? "a crash is marked — the buy-back line applies" : "idle while in the market",
            tip: "Buys back after a correction that stays above the buy-back line.\\nIt buys once the price closes " + confirmDays + (confirmDays > 1 ? " days in a row" : " day") + " above a line " + dipText + " from the low toward the center line.\\nIt doesn't wait for the sell line.\\nAfterwards the buy-back line is the sell line, until a close above the sell line." }] : []),
          { label: A + " drawdown",
            value: (ddNow * 100).toFixed(1) + "%",
            tone: ddNow > -0.15 ? "good" : "bad",
            icon: "trendDown",
            sub: "from " + peakPx.toFixed(2) + " high (" + peakDate + "); worst " + (-maxDdSeen * 100).toFixed(0) + "%",
            tip: "How far the fund has fallen from its highest close so far.\\nThe rules don't use it. It shows what they protect against." }
        ],
        decision: {
          action: state === "normal" ? "Buy " + A : state === "over" ? "Hold " + K : lbl(crashAsset) === "cash" ? "Stay in cash" : "Hold " + lbl(crashAsset),
          note: "signal is " + pctStr + " vs the " + CN + " — " + zone + " band",
          tone: zoneTone,
          reasons: [
            { name: "Band", val: A + " " + pctStr + " vs " + CN, tag: zone + " · " + holdTxt,
              lean: state === "normal" ? "buy" : holdTxt === "cash" ? "cash" : "out" }
          ]
        }
      }
    };
  }
}`;

// The parts of the stretch rules the bare lead entries (bareStrategy, far below) run too, so both read
// the same text: the settings of the ceiling, the floor and the deep buy; the lead; and the rules'
// state at each close (advance), with the words of each change.
const STRETCH_SETTINGS_SNIPPET = `    const L = Math.round(+p.lookbackDays || 550), years = +(L / 252).toFixed(2);
    const W = p.startAvgDays == null ? 65 : Math.max(0, Math.round(+p.startAvgDays));
    const top = p.topLead == null ? 125 : +p.topLead, back = p.backLead == null ? 25 : +p.backLead, band = back < top;
    const topOn = top < 9999, topHold = p.topHold || "sqqq", topDays = +p.topDays || 0;
    const floor = p.floorLead == null ? 5 : +p.floorLead, floorOn = floor > -9999, floorHold = p.floorHold || "sqqq";
    const reentry = p.reentryLead == null ? 25 : +p.reentryLead, closesNeeded = Math.max(1, +p.reentryCloses || 5);
    // The way back from a break that reverses: within backDays of it, backNeeded closes in a row at backLevel or more buy TQQQ back. Cash after the break only.
    const backDays = floorOn && floorHold === "cash" ? Math.max(0, Math.round(+p.floorBackDays || 0)) : 0;
    const backLevel = floor + (p.floorBackOver == null ? 2 : +p.floorBackOver), backNeeded = Math.max(1, Math.round(+p.floorBackCloses || 3));
    const deep = p.deepLead == null ? -30 : +p.deepLead, deepOn = floorOn && deep > -9999;`;
const STRETCH_LEAD_SNIPPET = `    // The lead: TQQQ's growth over the lookback divided by QQQ's, minus 1, in
    // percent. Growth runs from the start price: the average close (geometric
    // mean) over the W closes either side of the day L back, or that day's
    // close when W is 0. With one day's close, lookbacks a week apart made 80%
    // to 141% a year (2010-2025): the lead swung with the day it started on.
    // Both steps run over the whole history and neither reads the rules' levels, so a search finds them
    // made (keptSeries): the sums of the log closes whatever the settings, the lead by its lookback and width.
    // They were a tenth of the 1983 fit's run (13 December 2026).
    const { logT, logQ, priced } = keptSeries("leadSums", T, "all", () => {
      const logT = new Float64Array(n + 1), logQ = new Float64Array(n + 1), priced = new Int32Array(n + 1);
      for (let i = 0; i < n; i++) {
        const ok = T[i] > 0 && Q[i] > 0;
        logT[i + 1] = logT[i] + (ok ? Math.log(T[i]) : 0); logQ[i + 1] = logQ[i] + (ok ? Math.log(Q[i]) : 0); priced[i + 1] = priced[i] + (ok ? 1 : 0);
      }
      return { logT, logQ, priced };
    });
    const { lead, gT, gQ, baseT, baseQ } = keptSeries("lead", T, L + "|" + W, () => {
      const lead = new Float64Array(n).fill(NaN), gT = new Float64Array(n).fill(NaN), gQ = new Float64Array(n).fill(NaN);
      const baseT = new Float64Array(n).fill(NaN), baseQ = new Float64Array(n).fill(NaN);
      for (let i = L + W; i < n; i++) {
        const a = i - L - W, b = i - L + W + 1;
        if (!(T[i] > 0 && Q[i] > 0) || priced[b] - priced[a] !== b - a) continue;
        baseT[i] = W ? Math.exp((logT[b] - logT[a]) / (b - a)) : T[i - L];
        baseQ[i] = W ? Math.exp((logQ[b] - logQ[a]) / (b - a)) : Q[i - L];
        gT[i] = T[i] / baseT[i]; gQ[i] = Q[i] / baseQ[i];
        lead[i] = (Math.exp(Math.log(gT[i]) - Math.log(gQ[i])) - 1) * 100;
      }
      return { lead, gT, gQ, baseT, baseQ };
    });`;
const STRETCH_STATE_SNIPPET = `    const leadTxt = (x) => x === x ? (x >= 0 ? x.toFixed(0) + "% ahead" : (-x).toFixed(0) + "% behind") : "n/a";
    // State on the lead: "in" (TQQQ), "top" (stepped aside at the ceiling),
    // "brk" (floor broken), "deep" (bought back far behind).
    let state = "in", days = 0, closes = 0, backCloses = 0, why = "", whyIdx = -1, deepPx = 0, deepPaused = false, releasedAt = -1;
    // The way back is open on the closes after a break up to backDays of them (days counts the closes since the state changed).
    const backOpen = () => backDays > 0 && state === "brk" && days < backDays;
    // For the chart and the level list: the closes still needed, and whether the days left in the window can hold them.
    const backLeft = () => backNeeded - backCloses, backLive = () => backOpen() && backLeft() <= backDays - days;
    const advance = (i) => {
      const v = lead[i];
      if (!(v === v)) return;
      const prev = state, now = () => "TQQQ is " + leadTxt(v);   // written on a change of state alone: made at every close it was 4% of a run
      if (state === "in") {
        if (topOn && v >= top) { state = "top"; why = now() + ", at or past the ceiling (" + top + "%)"; }
        else if (floorOn && v < floor) { state = "brk"; closes = 0; backCloses = 0; why = now() + ", under the floor (" + floor + "%)"; }
      } else if (state === "top") {
        if (floorOn && v < floor) { state = "brk"; closes = 0; backCloses = 0; why = now() + ", under the floor (" + floor + "%)"; }
        else if (band ? v <= back : v < top) { state = "in"; why = now() + (band ? ", at or under " + back + "%" : ", under the ceiling (" + top + "%)"); }
      } else if (state === "brk") {
        backCloses = backOpen() && v >= backLevel ? backCloses + 1 : 0;
        if (deepOn && v <= deep) { state = "deep"; deepPx = T[i]; deepPaused = false; why = now() + ", at or past the deep buy (" + deep + "%)"; }
        else if (backCloses >= backNeeded) { state = "in"; why = backNeeded + (backNeeded > 1 ? " closes in a row" : " close") + " at " + backLevel + "% or more within " + backDays + " days of the break"; }
        else { closes = v >= reentry ? closes + 1 : 0; if (closes >= closesNeeded) { state = "in"; why = closesNeeded + (closesNeeded > 1 ? " closes in a row" : " close") + " at " + reentry + "% or more"; } }
      } else {
        if (topOn && v >= top) { state = "top"; why = now() + ", at or past the ceiling (" + top + "%)"; }
        else if (v >= reentry) { state = "in"; why = now() + ", back at " + reentry + "% or more"; }
      }
      days = state === prev ? days + 1 : 0;
      if (state !== prev) whyIdx = i;
      // The deep buy guard: a deep buy closing dGuard under its buy price waits in
      // cash until TQQQ closes above its median, then is bought again. 1973, 2000
      // and 2008 each fell another 89-99% after a deep buy; since 2010 a deep buy
      // fell at most 16% further, so the guard has never fired there.
      if (state !== "deep") deepPaused = false;
      else if (dGuard > 0) {
        if (!deepPaused && T[i] < deepPx * (1 - dGuard)) { deepPaused = true; why = "the deep buy guard, TQQQ " + Math.round(dGuard * 100) + "% under its buy price"; whyIdx = i; }
        else if (deepPaused && rel[i] >= 0) { deepPaused = false; deepPx = T[i]; why = "the deep buy guard released, TQQQ back above its median"; whyIdx = i; releasedAt = i; }
      }
    };`;
// #47 — TQQQ vs QQQ stretch (the user's idea, 2026-10-29). The signal is how
// far TQQQ's buy & hold over a lookback is ahead of QQQ's: (TQQQ growth ÷ QQQ
// growth − 1) in percent, read off the last `lookback` years of prices only —
// nothing older matters (an earlier version ranked it against every reading
// since 1971, which made 2010+ results swing from 1% to 86% with the start
// year of that history). Rules on that lead: a ceiling (step aside, SQQQ for
// at most N days then cash, back at a lower lead), a floor (a break sells,
// SQQQ while broken, back after N closes above a re-entry lead) and a deep
// buy (TQQQ again far behind while the floor is broken); and the buy-back
// strategy's overextended line (SQQQ while TQQQ closes more than 55% above its
// own 250-day median; Off leaves the stretch rules alone). The rules also run
// over the lookback window before the entry, so a start inside a stepped-aside
// or floor-broken stretch carries that state in. Sales go through at the close
// that shows the signal; a switch between two funds buys the other one at the
// next close unless One trade per day is off. The defaults are the
// best fit of a search over about four million settings scored on Q1 2010 to
// Q4 2025, 2009-12-31 to 2025-12-31, memory before the entry included
// (scratchpad r5/opt-q.cjs, the strategy's own option lists): 135.8% a year
// with the line, 98.2% with it off; January to October 2026, left out of the
// fit, +187.5%. On 2026-10-30 the percent settings went to 1% steps and a
// coordinate search from those defaults moved the ceiling 90 -> 92 and the
// re-entry 30 -> 23 (the middle of a 22-24 plateau): 138.2% a year, 2010-17
// 90.3% (was 92.4), 2018-25 198.1% (was 188.9), drawdown and 2026 unchanged
// (scratchpad r8/fit1pct.cjs). The SQQQ limit came after the first fit: run on the reconstructed prices
// from 1953 the rules made 4.4% a year and lost 99.999% before 2010, mostly
// in SQQQ under the floor (3,694 days) and over the line (1,616 days) while
// the market rose. The user wants nothing lost from 2010, where the longest
// SQQQ run is 95 days, so the default limit is 126 days: identical from 2010
// (135.8%), 8.6% a year from 1953 instead of 4.4%. 20 days is the best count
// over the full history (14.9%) but costs 8 points from 2010 (scratchpad
// r5/defence-grid.cjs). Two median defences (SQQQ only under the median, cash
// far under it) kept the money over 1953-2009 but cost 25-35 points from 2010;
// they were off by default and were removed on 2026-11-01. A plain stop on the
// deep buy lost on both counts; the deep buy guard (25% under the buy price,
// cash until TQQQ closes above its median, then bought again) and the credit
// veto (NFCI above 0.4, the NFCI strategy's level) never fire after 2009, so
// 2010 to today is identical, and lift 1953-2026 to 17.1% a year: 1973-74
// +28%, 2000-02 +9%, 2008 +5% instead of -89%, -99%, -88% (scratchpad
// r5/defence2.cjs, after surveying how the other library strategies get
// through those bears, r5/survey.cjs).
// Number 46 is skipped on purpose: it was handed out once
// on 2026-10-23 and withdrawn, and a saved copy stamped 46 would refresh into
// whatever strategy reused it.
CODE[47] = `{
  name: "TQQQ vs QQQ stretch",
  params: [
    { section: "Stretch" },
    // Every percent setting steps by 1% (the user's call, 2026-10-30): the
    // results move sharply between neighbours, 5% steps hid the best ones.
    // In trading days since 2026-11-02 (the user: "can you have the days
    // instead of years"), every week from 462 to 672 and every 3-4 days from
    // 518 to 588; the other coarse lists got steps around their defaults too
    // (2026-11-03, the user: "flexibility to choose more around plateaus").
    // The defaults since
    // 2026-11-03 come from a hill-climb on the worst dropdown neighbour (the
    // user: "cagr above 135 but still plateau"; the overextended line's two
    // settings left out of the score at the user's call), then set by the
    // user in the middle of the flat stretch each dropdown shows ("have these
    // defaults", 2026-11-03): #50 makes 140.7% a year 2010-2025 with a 41%
    // drawdown (139.6% since the SQQQ limit went from 100 to 40 days and the
    // TQQQ highs and lows reached back to 1985, both 2026-11-04); 135-141% at the lookbacks 532-553 (556: 118), 135-141% at
    // start windows 56-65 (70: 122), 138-141% with the floor 3-8, 141% with
    // re-entry 24-37, 139-141% with the deep buy -33..-24. The one-day start
    // at 567 made 141% at 567 alone and 88-97% a week either side; the
    // 609-day plateau tried first made 119% (scratchpad r13/ca*.cjs,
    // option-curves.cjs, floor-bars.cjs).
    { id: "lookbackDays", label: "Lookback (trading days)", tip: "How many trading days back TQQQ's buy & hold growth is compared with QQQ's.\\n252 is about 1 year.", text: "Compare TQQQ's growth with QQQ's over the last {} trading days.", default: 550, options:
      [252, 260, 280, 300, 315, 320, 340, 360, 378].concat(Array.from({ length: 4 }, (_, k) => 380 + 20 * k), [441, 460, 462, 469, 476, 480, 483, 490, 497, 500, 504], Array.from({ length: 82 }, (_, k) => 511 + k), [595, 600, 602, 609, 616, 620, 623, 630, 637, 640, 644, 651, 658, 660, 665, 672, 680, 693, 700, 720, 740, 756, 760, 780, 800, 819], Array.from({ length: 4 }, (_, k) => 820 + 20 * k), [882], Array.from({ length: 6 }, (_, k) => 900 + 20 * k), [1008]) },
    { id: "startAvgDays", label: "Start averaged over ± (days)", tip: "Averages the start price over this many days either side.\\nThat way one day's price can't decide the lead.\\nExample: lookback 550 and ±65 use the geometric average of the closes 615 to 485 days ago.\\nAt 0: the single close 550 days ago.", text: "Average the start price over ±{} days.", default: 65, options:
      Array.from({ length: 201 }, (_, k) => k) },
    { section: "Ceiling — step aside", switch: true },
    { id: "topLead", label: "TQQQ ahead by at least (%)", tip: "The ceiling: how far TQQQ's growth over the lookback is ahead of QQQ's.\\nExample: 90 means TQQQ grew 1.9 times as much.", text: "Step aside when TQQQ is {} ahead of QQQ.", unit: "%", default: 125, options:
      Array.from({ length: 281 }, (_, k) => 20 + k).concat([{ value: 9999, label: "Off" }]) },
    { id: "topHold", label: "Held instead", tip: "What is held from the ceiling until the lead falls back.", text: "Then hold {}.", default: "sqqq", options: ${fundOptionsSrc(["sqqq", "cash", "qqq"], OUT_FUNDS.filter(fund => fund !== "tqqq"))} },
    { id: "topDays", label: "SQQQ for at most (days)", tip: "After this many days, SQQQ is sold to cash.\\nThe cash waits for the lead to fall back.", text: "Keep SQQQ for at most {} days, then cash.", default: 20, options:
      [{ value: 0, label: "No limit" }].concat(Array.from({ length: 126 }, (_, k) => 1 + k)) },
    { id: "backLead", label: "Back to TQQQ at lead ≤ (%)", tip: "Back to TQQQ once the lead falls to this.\\nAt or above the ceiling: back at the first close under the ceiling.", text: "Go back to TQQQ once the lead is down to {}.", unit: "%", default: 25, options:
      Array.from({ length: 271 }, (_, k) => -20 + k) },
    { section: "Floor — sell the breakdown", switch: true },
    { id: "floorLead", label: "Sell at lead under (%)", tip: "The floor: a close with TQQQ's lead under this sells TQQQ.\\nNegative means TQQQ is behind QQQ.", text: "Sell TQQQ when its lead falls under {}.", unit: "%", default: 5, options:
      [{ value: -9999, label: "Off" }].concat(Array.from({ length: 101 }, (_, k) => -70 + k)) },
    // Cash since 2026-11-02 (the user): SQQQ bought after a floor break lost on
    // average over 169 break days since 2010 across nearby settings, and cash
    // beat it in 86% of 105 nearby settings (scratchpad r12/, r10/).
    { id: "floorHold", label: "Held after the break", tip: "What is held while the floor is broken.", text: "Hold {} after the break.", default: "cash", options: [
      { value: "sqqq", label: "SQQQ" }, { value: "cash", label: "Cash" } ] },
    // The way back (the user, 2026-11-17: "If I set 12% instead of 6 ... almost
    // always will have catastrophic performance when the tqqq/qqq ratio dips a
    // bit bellow it"). A break that reverses is undone: within the window, the
    // closes in a row at the level above the floor go back to TQQQ. In #53 at
    // every floor from 0 to 20, 2010-2025: 130-196% a year as it was (SQQQ, no
    // way back; drawdown up to 57%, 67% with 2026; 2026 to 16 November down
    // 11% at floors 11-12), 162-190% with cash alone, 173-188% with cash and
    // 20 days / 2 points / 3 closes (drawdown 49% at most, 2026 up 192% at the
    // worst floor). Windows of 10 to 60 days, 0 to 3 points and 1 to 5 closes
    // keep the worst floor's result between 166% and 180%. Only with cash: with
    // SQQQ after the break the same rule whipsawed (drawdown 59-71%). It costs
    // where the floor was right: #53 at its floor 6 makes 187.7% against
    // 192.9%, from March 2020's SQQQ and May 2022 (436 variants at 31 floors,
    // scratchpad floor/). The Fit button leaves the three alone: it scores
    // return at one floor, where insurance only costs. Off unless an entry
    // sets it.
    { id: "floorBackDays", label: "Way back within (days)", tip: "A floor break that reverses within this many days is undone.\\nTQQQ is bought back without waiting for the re-entry lead.\\nOnly with cash held after the break.", text: "Go back to TQQQ if the lead recovers within {} days of the break.", when: { floorHold: "cash" }, fit: false, default: 0, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 120 }, (_, k) => 1 + k)) },
    { id: "floorBackOver", label: "Recovered at (points over the floor)", tip: "How far above the floor the lead must close to count as recovered.\\nExample: a floor of 6% and 2 points means a lead of 8%.", text: "Recovered means {} points or more above the floor.", when: { floorHold: "cash", floorBackDays: Array.from({ length: 120 }, (_, k) => 1 + k) }, fit: false, default: 2, options:
      Array.from({ length: 21 }, (_, k) => 0.5 * k) },
    { id: "floorBackCloses", label: "Recovered for (closes in a row)", tip: "How many closes in a row at the recovered level buy TQQQ back.\\n1 reacts to a single bounce. 3 waits for it to hold.", text: "It has to hold there for {} closes in a row.", when: { floorHold: "cash", floorBackDays: Array.from({ length: 120 }, (_, k) => 1 + k) }, fit: false, default: 3, options:
      Array.from({ length: 10 }, (_, k) => 1 + k) },
    { id: "reentryLead", label: "Back at lead ≥ (%)", tip: "TQQQ is bought again once the lead is at or above this.\\nIt must stay there for the closes in a row set below.", text: "Buy TQQQ back once the lead is {} or more.", unit: "%", default: 25, options:
      Array.from({ length: 151 }, (_, k) => -70 + k) },
    { id: "reentryCloses", label: "Closes in a row", tip: "How many closes in a row at or above the re-entry lead buy TQQQ again.", text: "It has to stay there for {} closes in a row.", default: 5, options:
      Array.from({ length: 100 }, (_, k) => 1 + k) },
    { id: "deepLead", label: "Deep buy at lead ≤ (%)", tip: "Deep buy: while the floor is broken, a close with the lead at or under this buys TQQQ.\\nThe floor then stays off until the lead is back at the re-entry level.", text: "While sold, make a deep buy at a lead of {}.", unit: "%", default: -30, options:
      [{ value: -9999, label: "Off" }].concat(Array.from({ length: 131 }, (_, k) => +(-85 + 0.5 * k).toFixed(1))) },
    { section: "Overextended price — the buy-back strategy's SQQQ line", switch: true },
    { id: "overPct", label: "SQQQ above median (%)", tip: "Holds SQQQ while TQQQ closes this far above its median.\\nIt ends at the first close back under that level.", text: "Hold SQQQ while TQQQ closes {} above its median.", unit: "%", default: 55, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 161 }, (_, k) => +(20 + 0.5 * k).toFixed(1))) },
    { id: "overWindow", switch: false, label: "Median window (days)", tip: "How many days of TQQQ closes the median covers.\\nOther rules that read TQQQ's median read this one too: it stays in use with this section turned off.", text: "The median covers the last {} days.", default: 250, options:
      Array.from({ length: 23 }, (_, k) => 100 + 5 * k).concat(Array.from({ length: 80 }, (_, k) => 211 + k), Array.from({ length: 22 }, (_, k) => 295 + 5 * k)) },
    { section: "Defence", switch: true },
    // Every day up to 50 and every 5 days from 50 to 120 (the user, 2026-11-04),
    // then the old long steps. 40 by default since 2026-11-04 (the user): the
    // long holds since 2010 ended by day 35, and 100 let 1999 run its full
    // course (two 100-day holds, -71% and -89%, scratchpad sqqq-runs/).
    { id: "sqqqMaxDays", label: "SQQQ at most (days in a row)", tip: "After this many days in a row in SQQQ, hold cash until the rules want something else.", text: "Hold SQQQ at most {} days in a row, then cash.", default: 40, options:
      [{ value: 0, label: "No limit" }].concat(Array.from({ length: 50 }, (_, k) => 1 + k), Array.from({ length: 15 }, (_, k) => 55 + 5 * k), [126], Array.from({ length: 12 }, (_, k) => 130 + 5 * k), [189], Array.from({ length: 13 }, (_, k) => 190 + 5 * k), [252], Array.from({ length: 10 }, (_, k) => 255 + 5 * k)) },
    { id: "deepGuard", label: "Deep buy guard (% under its price)", tip: "A deep buy that closes this far under its buy price goes to cash.\\nIt buys back once TQQQ closes above its median.", text: "Sell a deep buy that falls {} under its price.", unit: "%", default: 25, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 111 }, (_, k) => +(5 + 0.5 * k).toFixed(1))) },
    { id: "nfciVeto", label: "Credit veto (NFCI above)", tip: "Cash instead of TQQQ while the Chicago Fed's credit stress index is above this. Each weekly reading is used a week later.", text: "Hold cash instead of TQQQ while credit stress (NFCI) is above {}.", default: 0.5, options:
      [{ value: 0, label: "Off" }].concat(Array.from({ length: 141 }, (_, k) => +(0.1 + 0.01 * k).toFixed(2))) },
    { section: "Execution & costs" },
    { id: "splitDays", label: "One trade per day", tip: "Yes: a switch sells today and buys tomorrow. No: both at one close.", text: "Spread each switch over two days, selling at one close and buying at the next: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", tip: "Yearly rate earned on money held in cash.", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", tip: "Charged on every buy and sell, as a share of the amount traded.", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }
  ],
  columns: [
    { key: "leadPct", label: "TQQQ ahead", tip: "How far TQQQ's buy & hold over the lookback is ahead of QQQ's.\\nTQQQ growth ÷ QQQ growth − 1. Negative means behind." },
    { key: "tqqqGrowthPct", label: "TQQQ growth", tip: "TQQQ's buy & hold return over the lookback." },
    { key: "qqqGrowthPct", label: "QQQ growth", tip: "QQQ's buy & hold return over the lookback." },
    { key: "overPct", label: "TQQQ vs median", tip: "How far TQQQ's close sits above (+) or below (−) its own median. Blank when the overextended line is off." },
    { key: "sqqqRun", label: "SQQQ days", tip: "Days in a row the rules have wanted SQQQ. Past the limit the money sits in cash." }
  ],
${RUN_HEAD_KEEPING}    const log = [], dates = data.dates, n = dates.length, T = data.tqqq, Q = data.qqq;
${STRETCH_SETTINGS_SNIPPET}
    const over = (+p.overPct || 0) / 100, OW = +p.overWindow || 250;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
${STRETCH_LEAD_SNIPPET}
    // TQQQ against its own median over the window, today's close included,
    // from the start of the memory window before the entry (when the
    // overextended line or the deep buy guard is on).
    const sqMax = +p.sqqqMaxDays || 0;
    const dGuard = (+p.deepGuard || 0) / 100, nfTh = +p.nfciVeto || 0;
    // Kept between runs by its window and the rows it covers (keptSeries, relKey): a search changes neither often.
    const relFrom = Math.max(0, p.startIdx - L - OW - 1), relKey = OW + "|" + relFrom + "|" + p.endIdx;
    const relOf = () => {
      const rel = new Float64Array(n).fill(NaN), win = [];
      const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
      for (let i = relFrom; i <= p.endIdx; i++) {
        if (T[i] > 0) win.splice(lb(T[i]), 0, T[i]);
        if (i - OW >= 0 && T[i - OW] > 0) { const k = lb(T[i - OW]); if (win[k] === T[i - OW]) win.splice(k, 1); }
        if (win.length >= OW && T[i] > 0) { const c = win.length, med = c % 2 ? win[(c - 1) >> 1] : (win[c / 2 - 1] + win[c / 2]) / 2; rel[i] = T[i] / med - 1; }
      }
      return rel;
    };
    const rel = over > 0 || dGuard ? keptSeries("rel", T, relKey, relOf) : new Float64Array(n).fill(NaN);
${STRETCH_STATE_SNIPPET}
    // What the rules want to hold at a close, and which of the chart's panels
    // holds the rule that settles it: the stretch rules on the lead, a line set
    // from the median, or the credit veto.
    const PRICE = "TQQQ price", LEAD = "TQQQ vs QQQ", CREDIT = "Credit stress (NFCI)";
    const decide = (i) => {
      const base = state === "deep" && deepPaused ? "cash" : state === "in" || state === "deep" ? "tqqq"
        : state === "top" ? (topHold === "sqqq" && topDays && days >= topDays ? "cash" : topHold)
        : floorHold;   // no limit of its own: the crash defence caps every SQQQ stretch (sqqqMaxDays)
      const overNow = over > 0 && rel[i] === rel[i] && rel[i] > over;
      const vetoNow = !!nfTh && !!data.nfci && data.nfci[i] > nfTh;
      let w = overNow ? "sqqq" : base;
      // The credit veto: never above 0.5 since 2010 (0.31 in April 2020), 5.2 in 1974, 3.1 in 2008.
      if (w === "tqqq" && vetoNow) w = "cash";
      return { w, base, overNow, vetoNow };
    };
    const wantNow = (i) => decide(i).w;
    // SQQQ at most sqMax days in a row, counted on the rules' choice; cash once past it.
    // Before 2010 the floor alone held SQQQ for years while the market rose.
    let sqRun = 0, sqAt = -1;
    const capSq = (i, w) => {
      if (i !== sqAt) { sqRun = w === "sqqq" ? sqRun + 1 : 0; sqAt = i; }
      return w === "sqqq" && sqMax > 0 && sqRun > sqMax ? "cash" : w;
    };
    // The panel a trade at this close is marked in: the rule whose reading
    // changed at it, the stretch rules' state first, then the +55% line, the
    // credit veto. The deep buy guard's release is a
    // close above the median; a trade none of them explains, the SQQQ limit,
    // goes with the rule that wanted SQQQ. Once a day, in order.
    let lastDec = null, prevDec = null;
    const triggerAt = (i) => {
      const d = decide(i), y = lastDec || d;
      prevDec = y; lastDec = d;
      return releasedAt === i ? PRICE : d.base !== y.base ? LEAD : d.overNow !== y.overNow ? PRICE
        : d.vetoNow !== y.vetoNow ? CREDIT : d.overNow ? PRICE : LEAD;
    };
    const lbl = (id) => id === "cash" ? "cash" : id.toUpperCase();
    const zoneOf = (s) => ({ in: "between the floor and the ceiling", top: "stepped aside at the ceiling", brk: "under the floor", deep: "bought back far behind" })[s];
    // Why the money is in cash when the rules' state would hold a fund. Past the
    // SQQQ limit the note names what wanted SQQQ, not the stretch's older reason.
    const capped = () => sqMax > 0 && sqRun > sqMax;
    const capWhy = (i) => "SQQQ held " + sqMax + " days in a row, the most allowed; "
      + (over > 0 && rel[i] > over ? "TQQQ " + (rel[i] * 100).toFixed(0) + "% above its " + OW + "-day median" : state === "brk" ? "the floor is broken" : "stepped aside at the ceiling");
    // A defence that put the money in cash is the whole reason for it.
    const defenceWhy = (i) => capped() ? capWhy(i)
      : state === "deep" && deepPaused ? "the deep buy guard, TQQQ fell " + Math.round(dGuard * 100) + "% under its buy price; back once it closes above its median"
      : nfTh && data.nfci && data.nfci[i] > nfTh && (state === "in" || state === "deep") ? "credit veto, NFCI " + data.nfci[i].toFixed(2) + " above " + nfTh : "";
    const cashWhy = (i) => defenceWhy(i) ? defenceWhy(i) + "; "
      : state === "top" && topHold === "sqqq" && topDays && days >= topDays ? "SQQQ held for its " + topDays + " days; " : "";
    // The rules' levels as TQQQ prices for a day's close: a close past one is
    // the trade it names. A lead threshold x is the close that puts TQQQ x%
    // ahead of QQQ over the lookback. The lead is TQQQ against QQQ, so the
    // close that reads x% at QQQ's price right now (atLead) moves with QQQ
    // through the day; the close TQQQ and QQQ reach together, QQQ moving a
    // third of TQQQ's move from the prior close (TQQQ's daily leverage, LEV),
    // holds all day, so an order can be set at it (crossAt; the user,
    // 2026-11-06, after a floor price that moved with the market).
    const leadLbl = (x) => x >= 0 ? x + "% ahead" : -x + "% behind";
    const atLead = (i, x) => lead[i] === lead[i] ? baseT[i] * (Q[i] / baseQ[i]) * (1 + x / 100) : null;
    const LEV = 3;
    // A level today's close cannot reach without QQQ moving more than a quarter
    // from its prior close carries no price: the close runs off to infinity as
    // the move it needs grows (a far level once read $448K), and no order
    // belongs there. QQQ's largest day on record is 18.6% (2025-04-09).
    const MAX_PAIR_MOVE = 0.25;
    const crossAt = (i, x) => {
      if (!(lead[i] === lead[i]) || !(i > 0 && T[i - 1] > 0 && Q[i - 1] > 0)) return null;
      const perQ = baseT[i] / baseQ[i] * (1 + x / 100), t0 = T[i - 1], q0 = Q[i - 1];   // TQQQ per QQQ dollar on the level; the prior closes
      const move = (perQ * q0 - t0) / (LEV * t0 - perQ * q0);   // QQQ's move from its prior close to the level, TQQQ moving LEV times it
      return Math.abs(move) <= MAX_PAIR_MOVE ? t0 * (1 + LEV * move) : null;
    };
    // The levels that can fire from the current state, for the Nearest signal
    // card. Each says whether crossing it sells TQQQ or buys it (kind).
    const signalLevels = (i) => {
      const med = rel[i] === rel[i] ? T[i] / (1 + rel[i]) : null, out = [], holdsT = capSq(i, wantNow(i)) === "tqqq";
      const wantsT = (state === "in" || state === "deep") && !deepPaused;
      const add = (label, px, dir, kind, act) => { if (px > 0) out.push({ label, px, dir, kind, act }); };
      if (over > 0 && med) {
        const ln = med * (1 + over), on = T[i] > ln;
        if (on) add("Overextended (+" + Math.round(over * 100) + "%)", ln, "down", wantsT ? "buy" : "", "a close under it ends the SQQQ hold");
        else add("Overextended (+" + Math.round(over * 100) + "%)", ln, "up", holdsT ? "sell" : "", "a close above it holds SQQQ");
      }
      if (topOn && (state === "in" || state === "deep")) add("Ceiling (" + leadLbl(top) + ")", crossAt(i, top), "up", holdsT ? "sell" : "", "a close above it steps aside to " + lbl(topHold));
      if (topOn && band && state === "top") add("Back at (" + leadLbl(back) + ")", crossAt(i, back), "down", "buy", "a close under it buys TQQQ");
      if (floorOn && state === "in") add("Floor (" + leadLbl(floor) + ")", crossAt(i, floor), "down", holdsT ? "sell" : "", "a close under it sells to " + lbl(floorHold));
      if (backLive()) {
        const left = backLeft(), span = backDays - days;
        add("Way back (" + leadLbl(backLevel) + ")", crossAt(i, backLevel), "up", "buy", left + (backCloses > 0 ? " more" : "") + (left > 1 ? " closes in a row" : " close") + " above it within " + span + (span > 1 ? " days" : " day") + (left > 1 ? " buy TQQQ" : " buys TQQQ"));
      }
      if (floorOn && state === "brk") add("Re-entry (" + leadLbl(reentry) + ")", crossAt(i, reentry), "up", "buy", closesNeeded + (closesNeeded > 1 ? " closes" : " close") + " above it buy TQQQ");
      if (deepOn && state === "brk") add("Deep buy (" + leadLbl(deep) + ")", crossAt(i, deep), "down", "buy", "a close under it buys TQQQ");
      if (dGuard && state === "deep" && !deepPaused) add("Deep buy guard (−" + Math.round(dGuard * 100) + "%)", deepPx * (1 - dGuard), "down", holdsT ? "sell" : "", "a close under it sells to cash");
      if (dGuard && state === "deep" && deepPaused && med) add(OW + "-day median", med, "up", "buy", "a close above it buys the deep buy back");
      return { med, out };
    };
    // A day's chart row for three panels: TQQQ's price with its median and the
    // lines set from the median; the lead with its levels, in percent; NFCI
    // with the credit veto. Each line is on every day its data allows, so none
    // breaks. A rule with two levels draws the one that fires from the current
    // state: the ceiling's back-at lead while stepped aside, the floor's
    // re-entry lead while out after a break (the way back's level while its
    // window can still be met: it fires first), and while a deep buy is held its
    // guard, as the lead at which TQQQ would close that far under the price
    // paid. Each trade then sits where a panel's first line crosses the line
    // that fired it.
    const chartRow = (i) => {
      const med = rel[i] === rel[i] ? T[i] / (1 + rel[i]) : null, led = lead[i] === lead[i];
      const out = state === "brk" || deepPaused, nf = data.nfci ? data.nfci[i] : NaN;
      const ceilingLead = topOn && led ? (state === "top" && band ? back : top) : null, floorLead = floorOn && led ? (backLive() ? backLevel : out ? reentry : floor) : null;
      const deepLead = deepOn && led ? (state === "deep" && dGuard && !deepPaused ? (deepPx * (1 - dGuard) / atLead(i, 0) - 1) * 100 : deep) : null;
      return {
        assetPrice: T[i] > 0 ? T[i] : null,
        medianPrice: med,
        overLine: over > 0 && med ? med * (1 + over) : null,
        ceilingLine: ceilingLead, floorLine: floorLead, deepLine: deepLead,
        // The close that puts the lead on each level today, QQQ moving along (crossAt): the labels name it in brackets, for orders at a price. The deep buy guard is a price already.
        ceilingPx: ceilingLead == null ? null : crossAt(i, ceilingLead), floorPx: floorLead == null ? null : crossAt(i, floorLead),
        deepPx: deepLead == null ? null : state === "deep" && dGuard && !deepPaused ? deepPx * (1 - dGuard) : crossAt(i, deep),
        nfci: nfTh && isFinite(nf) ? nf : null,
        nfciVeto: nfTh && isFinite(nf) ? nfTh : null
      };
    };
    // A trade's reason: the overextended line while it holds SQQQ; a defence
    // that put the money in cash; a line or veto that stopped holding today
    // (triggerAt's decisions, so a stale stretch reason is never given for a
    // return from the +55% line or the credit veto); else the stretch's own.
    const lifted = (k) => prevDec && lastDec && prevDec.base === lastDec.base && prevDec[k] && !lastDec[k];
    const stretchNow = (i) => "TQQQ is " + leadTxt(lead[i]) + ", " + zoneOf(state);
    const reason = (i, w) => over > 0 && rel[i] === rel[i] && rel[i] > over && w === "sqqq"
      ? "TQQQ closed " + (rel[i] * 100).toFixed(0) + "% above its " + OW + "-day median"
      : w === "cash" && defenceWhy(i) ? defenceWhy(i)
      : lifted("overNow") ? "TQQQ closed " + (rel[i] * 100).toFixed(0) + "% above its " + OW + "-day median, back under the +" + Math.round(over * 100) + "% line; " + (w === "cash" ? cashWhy(i) : "") + stretchNow(i)
      : lifted("vetoNow") && w === "tqqq" ? "credit veto lifted, NFCI " + data.nfci[i].toFixed(2) + " at or under " + nfTh + "; " + stretchNow(i)
      : (w === "cash" ? cashWhy(i) : "") + (why || "TQQQ is " + leadTxt(lead[i])) +
        (whyIdx >= 0 && whyIdx < p.startIdx ? "; that was on " + dates[whyIdx] + ", before the entry" : "");
    // Memory before the entry: the rules run over the lookback window before
    // it, without trading, so the first day holds what the running strategy
    // held. Started blank, an entry on 2020-03-23 read the crash low only as
    // "under the floor" and bought SQQQ (the deep buy had fired on 2020-03-20),
    // then held it while TQQQ nearly tripled.
    for (let i = Math.max(0, p.startIdx - L); i < p.startIdx; i++) { advance(i); capSq(i, wantNow(i)); triggerAt(i); }
    let cash = p.initial, shares = 0, held = "cash";
    let invested = p.initial, pending = false, switchBy = null, switchFor = null, switchWhy = "";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (i > p.startIdx) cash *= 1 + dayRate;
      if (p.contributions && p.contributions[dates[i]]) {
        const amt = p.contributions[dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }
      advance(i);
      const want = capSq(i, wantNow(i));
      const trigger = triggerAt(i);
      let firedBy = null;
      if (pending) {
        // second day of a switch: buy what the rule wants now
        if (want !== "cash" && priceOf(want, i) > 0) {
          const f = cash * cost; shares = (cash - f) / priceOf(want, i); fee += f; cash = 0; held = want;
          // the first day's reason, unless the rules now want another fund
          action = "buy"; note = "Bought " + lbl(want) + ": second day of the switch; " + (want === switchFor ? switchWhy : reason(i, want));
          firedBy = switchBy;
        }
        pending = false;
      } else if (want !== held) {
        if (held !== "cash") {
          const from = held, gross = shares * priceOf(held, i), f = gross * cost;
          cash += gross - f; fee += f; shares = 0; held = "cash";
          if (want === "cash") { action = "sell"; note = "Sold " + lbl(from) + ": " + reason(i, want); }
          else if (p.splitDays !== false) { pending = true; switchFor = want; switchWhy = reason(i, want); action = "sell"; note = "Sold " + lbl(from) + ": " + switchWhy + "; " + lbl(want) + " is bought tomorrow"; }
          else if (priceOf(want, i) > 0) {
            const f2 = cash * cost; shares = (cash - f2) / priceOf(want, i); fee += f2; cash = 0; held = want;
            action = "switch"; note = "Switched " + lbl(from) + " to " + lbl(want) + ": " + reason(i, want);
          }
        } else if (priceOf(want, i) > 0) {
          const f = cash * cost; shares = (cash - f) / priceOf(want, i); fee += f; cash = 0; held = want;
          action = "buy"; note = "Bought " + lbl(want) + ": " + reason(i, want);
        }
        if (action === "sell" || action === "switch" || action === "buy") firedBy = switchBy = trigger;   // a switch's second day keeps it
      } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost; shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
      }
      const hp = priceOf(held, i), holdingsValue = shares * hp;
${WEEKLY_MONTH_END_SNIPPET}
      if (i === p.startIdx) { action = "start"; if (!note) note = "Holding " + lbl(held) + ": " + reason(i, held); }
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        // A search (p.scoreOnly) keeps a run's end value and worst fall, read from these five alone.
        if (p.scoreOnly) log.push({ date: dates[i], value: holdingsValue + cash, held: held.toUpperCase(), shares: shares, cash: cash });
        else
        log.push({
          date: dates[i], value: holdingsValue + cash, action: action, note: note,
          held: held.toUpperCase(), price: hp, shares: shares, holdingsValue: holdingsValue,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          leadPct: lead[i] === lead[i] ? lead[i] : null,
          tqqqGrowthPct: gT[i] === gT[i] ? (gT[i] - 1) * 100 : null, qqqGrowthPct: gQ[i] === gQ[i] ? (gQ[i] - 1) * 100 : null,
          overPct: over > 0 && rel[i] === rel[i] ? rel[i] * 100 : null,
          sqqqRun: sqRun > 0 ? sqRun : null,
          ...chartRow(i),
          ...(firedBy ? { firedBy } : {})
        });
      }
    }
    if (p.scoreOnly) return { log: log };   // a search reads no dashboard
    const e = p.endIdx, wantE = capSq(e, wantNow(e)), v = lead[e];
    const cashNow = wantE === "cash" ? cashWhy(e).replace(/; $/, "") : "";
    const pctTxt = (x) => x === x ? (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(0) + "%" : "n/a";
    const zone = zoneOf(state);
    // The chart's panels (chartRow, the names at decide), each with the rules that read its first line.
    const lines = [{ key: "assetPrice", label: "TQQQ price", group: PRICE }];
    if (over > 0 || dGuard) lines.push({ key: "medianPrice", label: OW + "-day median", group: PRICE });
    if (over > 0) lines.push({ key: "overLine", label: "Overextended (+" + Math.round(over * 100) + "%)", group: PRICE });
    lines.push({ key: "leadPct", label: "TQQQ ahead of QQQ", unit: "%", group: LEAD, priceKey: "assetPrice" });
    if (topOn) lines.push({ key: "ceilingLine", label: "Ceiling", unit: "%", group: LEAD, priceKey: "ceilingPx" });
    if (floorOn) lines.push({ key: "floorLine", label: "Floor", unit: "%", group: LEAD, priceKey: "floorPx" });
    if (deepOn) lines.push({ key: "deepLine", label: "Deep buy", unit: "%", group: LEAD, priceKey: "deepPx" });
    if (nfTh) lines.push({ key: "nfci", label: "NFCI", unit: "num", group: CREDIT }, { key: "nfciVeto", label: "Credit veto", unit: "num", group: CREDIT });
    const nearest = signalLevels(e).out.filter(l => l.kind).map(l => ({ ...l, dist: l.px / T[e] - 1 })).sort((a, b) => Math.abs(a.dist) - Math.abs(b.dist))[0];
    const cards = [
      { label: "TQQQ ahead of QQQ", value: v === v ? (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%" : "n/a",
        sub: years + "y: TQQQ " + pctTxt(gT[e] - 1) + " vs QQQ " + pctTxt(gQ[e] - 1),
        icon: state === "top" ? "trendUp" : state === "brk" ? "trendDown" : "activity", tone: wantE === "tqqq" ? "good" : "bad",
        tip: "How far TQQQ's buy & hold over the lookback is ahead of QQQ's." },
      { label: "Holding", value: lbl(wantE), sub: cashNow || zone, icon: "shield", tone: wantE === "tqqq" ? "good" : "bad",
        tip: "What the rules hold today and which zone of the lead they are in." },
      { label: "Levels", value: (floorOn ? floor + "%" : "—") + " / " + (topOn ? top + "%" : "—"), sub: "floor · ceiling", icon: "flag",
        tip: "The leads that sell TQQQ: the floor below, the ceiling above." }
    ];
    if (over > 0) cards.push({ label: "TQQQ vs median", value: rel[e] === rel[e] ? pctTxt(rel[e]) : "n/a", sub: "SQQQ above +" + (over * 100).toFixed(0) + "%",
      icon: "flag", tone: rel[e] > over ? "bad" : "good", tip: "How far TQQQ's close sits above its own " + OW + "-day median." });
    if (nearest) cards.push({ label: "Nearest signal", value: nearest.label.replace(/ \\(.*$/, "") + " " + pctTxt(nearest.dist),
      sub: nearest.act + ", at " + nearest.px.toFixed(2), icon: nearest.dir === "up" ? "trendUp" : "trendDown",
      tip: "The signal line nearest today's close.\\nShows how far TQQQ must move to reach it, and what a close past it does." });
    return {
      log: log, lines: lines,
      signals: {
        cards: cards,
        decision: {
          action: wantE === "tqqq" ? "Hold TQQQ" : wantE === "cash" ? "Stay in cash" : "Hold " + lbl(wantE),
          note: (over > 0 && rel[e] > over ? "TQQQ is " + pctTxt(rel[e]) + " against its " + OW + "-day median; " : "") +
            "over " + years + " years TQQQ is " + leadTxt(v) + " of QQQ today, " + zone + (cashNow ? "; " + cashNow : ""),
          tone: wantE === "tqqq" ? "good" : "bad",
          reasons: [{ name: "Stretch", val: leadTxt(v), tag: state + " · " + lbl(wantE), lean: wantE === "tqqq" ? "buy" : wantE === "cash" ? "cash" : "out" }]
        }
      }
    };
  }
}`;

// #48-#50 — NFCI veto, buy-back and TQQQ vs QQQ stretch, each trading
// Turnaround Monday in its idle cash (2026-10-29, the user's request after
// the combination study, scratchpad r5/combo-sim.cjs and combo-cagr.cjs).
// The rule is the r/TQQQ "Turnaround Tuesday" post's: buy at a Monday close
// under the prior day's low, sell at the first close above the prior day's
// high (data.<fund>High / Low, js/data.js). Until 2026-10-30 it ran on the
// prior close both ways, as the user's first code did, and a reader of the
// user's post pointed it out. Each entry ships the better of the two on Q1
// 2010 - Q4 2025 (spec.levels): #50 the post's rule, 151.1% against 144.0%;
// #48 and #49 the prior close, 88.0 against 87.1% and 116.8 against 116.2%
// with a 49% drawdown instead of 53% (scratchpad ohlc/three-monday.cjs). The
// prior close stands in where the data has no high or low: before October
// 1985 (data/README.md, "Daily highs and lows"). The rule
// has no settings since 2026-11-01 (the user: "it's assumed already"): each
// entry runs its own signal fund and levels, buys TQQQ, and never pauses (the
// NFCI pause had been Off; NFCI has not been above 0.4 since 2010).
//
// Each entry is its base strategy's own text with these additions, made at
// load, so a change to the base reaches the combination too:
//   - a column;
//   - the rule run on the signal fund every day, before the main loop;
//   - a hook on the line where the base decides what to hold: while the base
//     wants cash, an open Turnaround Monday trade holds the fund instead, and
//     the trade ends at the rule's exit or as soon as the base wants anything
//     else. A trade starts at a Monday close on money in cash, or on the fund
//     the rules are selling at that close, which is then kept (a "keep" row
//     says so); money in another fund would need a two-day switch, so it waits;
//   - the trade note, the log column, and on the dashboard a Turnaround
//     Monday card and today's call while a trade is open.
// Every insertion point must appear exactly once in the base text; a base
// edited so that one moves fails here at load instead of running half-wired.
// The parts of the rule the bare entry (bareStrategy, below) runs too, so both read the same text.
// Its chart panel's name, as source.
const TM_PANEL_SRC = JSON.stringify("Turnaround Monday");
// The rule on the signal fund's closes, from row `from` (source) on: tmIn, the closes it is in a
// trade at, and tmMonday, its entry signals. Reads tmSig, tmSigName, tmHL, tmHigh and tmLow. `day`
// (source) is the weekday whose close can buy, 1 = Monday to 5 = Friday: Monday unless given, the
// bare entry's setting.
const turnaroundMondayRuleSnippet = (from, day = "1") => `    if (tmHL && !(tmHigh && tmLow)) throw new Error("Turnaround Monday needs " + tmSigName + "'s daily highs and lows (data." + tmSig + "High, data." + tmSig + "Low)");
    const tmLevel = (arr, i) => (tmHL && arr[i] > 0 ? arr[i] : data[tmSig][i]);
    const tmLevelName = (arr, i, word) => (tmHL && arr[i] > 0 ? "the prior day's " + word : "the prior close");
    const tmIn = new Uint8Array(p.endIdx + 1);   // 1 = the rule is in a trade at that close
    const tmMonday = new Uint8Array(p.endIdx + 1);   // 1 = a Monday close under the level, the rule's entry signal
    const tmDayNumber = ${DAY_NUMBER_FN};
    for (let i = ${from}, inT = false; i <= p.endIdx; i++) {
      const c = data[tmSig][i], prev = i > 0 ? data[tmSig][i - 1] : 0;
      const wd = ((tmDayNumber(data.dates[i]) + 4) % 7 + 7) % 7;   // 1 = Monday (1970-01-01 was a Thursday)
      if (c > 0 && prev > 0) { if (inT) { if (c > tmLevel(tmHigh, i - 1)) inT = false; } else if (wd === ${day} && c < tmLevel(tmLow, i - 1)) inT = true; }
      tmIn[i] = inT ? 1 : 0; tmMonday[i] = wd === ${day} && c > 0 && prev > 0 && c < tmLevel(tmLow, i - 1) ? 1 : 0;
    }`;
// The panel's lines, as source: the reading (the name of the signal fund is `nameSrc`), and the
// levels it is compared with, by the levels the rule uses.
const turnaroundMondayReadingLine = (nameSrc) => `{ key: "tmChange", label: ${nameSrc} + " close vs prior close", unit: "%", group: ${TM_PANEL_SRC}, priceKey: "tmClose" }`;
const TM_LEVEL_LINES = {
  hl: `{ key: "tmHighPct", label: "Prior day's high", unit: "%", group: ${TM_PANEL_SRC}, priceKey: "tmHighPx" }, { key: "tmLowPct", label: "Prior day's low", unit: "%", group: ${TM_PANEL_SRC}, priceKey: "tmLowPx" }`,
  close: `{ key: "tmLowPct", label: "Prior close", unit: "%", group: ${TM_PANEL_SRC}, priceKey: "tmLowPx" }`,
};
// A log row's fields for that panel.
const TM_CHART_ROW = '          tmChange: i > 0 && data[tmSig][i - 1] > 0 ? (data[tmSig][i] / data[tmSig][i - 1] - 1) * 100 : null, tmClose: data[tmSig][i] > 0 ? data[tmSig][i] : null,\n'
  + '          tmHighPct: i > 0 && data[tmSig][i - 1] > 0 ? (tmLevel(tmHigh, i - 1) / data[tmSig][i - 1] - 1) * 100 : null,\n'
  + '          tmLowPct: i > 0 && data[tmSig][i - 1] > 0 ? (tmLevel(tmLow, i - 1) / data[tmSig][i - 1] - 1) * 100 : null,\n'
  + '          tmHighPx: i > 0 && data[tmSig][i - 1] > 0 ? tmLevel(tmHigh, i - 1) : null, tmLowPx: i > 0 && data[tmSig][i - 1] > 0 ? tmLevel(tmLow, i - 1) : null,\n';
function withTurnaroundMonday(base, spec) {
  // Its chart panel, and the rule as the entry fixes it: the fund whose closes
  // it reads, and whether it compares them with the prior day's low and high
  // or with the prior close.
  const panel = TM_PANEL_SRC, sigName = spec.signal.toUpperCase(), hl = spec.levels === "hl";
  // The panel's level lines, on the same scale as the signal fund's move: the
  // prior day's high and low, or the prior close.
  const levelLines = TM_LEVEL_LINES[hl ? "hl" : "close"];
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withTurnaroundMonday(${spec.name}): ${what} must appear exactly once in the base`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const setup = `    // Turnaround Monday on ${sigName}, run every day on its own. A trade it
    // opens at a Monday close while the rules want cash buys the fund (TQQQ, or
    // spec.fund); it ends at
    // the rule's exit or as soon as the rules want anything else.
    const tmFund = "${spec.fund || 'tqqq'}", tmSig = "${spec.signal}", tmSigName = "${sigName}";
    // ${hl ? "A Monday close under the prior day's low buys, the first close over the prior day's high sells. Before the data's first high and low (October 1985), the prior close stands in." : "A Monday close under the prior close buys, the first close over it sells."}
    const tmHL = ${hl}, tmHigh = data[tmSig + "High"], tmLow = data[tmSig + "Low"];
${turnaroundMondayRuleSnippet("p.startIdx")}
    let tmActive = false, tmSince = "", tmWhy = "", tmKept = false;
    // What to hold today: the rules' choice, or the fund while a trade opened in their cash is open.
    // A trade starts at the Monday close on money in cash, or on the fund the rules are selling
    // that close (kept instead of sold); money in another fund would need a two-day switch.
    // Every Monday close under the level counts, as the card says. Until 2026-11-10 one was skipped
    // when the signal fund had not closed over its exit level since an earlier down Monday (the
    // rule's own trade still open): three Mondays since 2010 for buy-back, one for the 1983 fit.
    const tmHold = (i, want) => {
      tmWhy = ""; tmKept = false;
      if (want !== "cash") { tmActive = false; return want; }
      if (tmActive && !tmIn[i]) { tmActive = false; tmWhy = "Turnaround Monday exit, " + tmSigName + " closed above " + tmLevelName(tmHigh, i - 1, "high"); }
      else if (!tmActive && (held === "cash" || held === tmFund) && tmIn[i] && (tmMonday[i] === 1 || !(i > p.startIdx && tmIn[i - 1]))) {
        tmActive = true; tmSince = data.dates[i]; tmKept = held === tmFund;
        const under = tmLevelName(tmLow, i - 1, "low");
        tmWhy = tmKept ? "Kept " + tmFund.toUpperCase() + ": the rules sold, but " + tmSigName + " closed a Monday under " + under
          : "Turnaround Monday, " + tmSigName + " closed a Monday under " + under;
      }
      return tmActive ? tmFund : "cash";
    };
    // The chart panel a trade at this close is marked in: Turnaround Monday's
    // for a Monday trade, the rules' own (t) otherwise.
    const TM_PANEL = ${panel};
    const tmPanel = (t) => (tmWhy ? TM_PANEL : t);
`;
  const dashboard = `    // Turnaround Monday on the dashboard: its card, and today's call while a trade is open.
    const last = res.log[res.log.length - 1] || {};
    const tmF = "${(spec.fund || 'tqqq').toUpperCase()}", tmS = "${sigName}";
    const tmOpen = !!last.tmTrade, tmIdle = last.held === "CASH";
    const tmUp = "${hl ? "the prior day's high" : "the prior close"}", tmDown = "${hl ? "the prior day's low" : "the prior close"}";
    // Its chart panel. The base's lines name their panel now that there are several.
    const lines = res.lines || [], first = lines.length ? lines[0].label : "";
    for (const l of lines) if (!l.group) l.group = first;
    // Panels stack from the most trades to the fewest, so the Monday panel
    // goes second: since 2010 its trades fall between the base's main panel
    // and the rest (#50: price 186, Monday 146, lead 104, NFCI none;
    // scratchpad r7/panel-trades.cjs).
    const afterFirst = lines.findIndex(l => l.group !== lines[0].group);
    lines.splice(afterFirst < 0 ? lines.length : afterFirst, 0, ${turnaroundMondayReadingLine("tmS")},
      ${levelLines});
    res.lines = lines;
    if (res.signals) {
      res.signals.cards = (res.signals.cards || []).concat([{ label: "Turnaround Monday", icon: "clock", tone: tmOpen ? "good" : "",
        value: tmOpen ? "In a trade" : tmIdle ? "Waiting" : "Idle",
        sub: tmOpen ? tmF + " since " + last.tmTrade + ", sells at the first close above " + tmUp
          : tmIdle ? "buys " + tmF + " at a Monday close under " + tmDown : "the rules hold " + last.held,
        tip: "Trades the idle cash.\\nBuys " + tmF + " when " + tmS + " closes a Monday under " + tmDown + ".\\nSells at the first close above " + tmUp + "." }]);
      if (tmOpen && res.signals.decision) {
        const d = res.signals.decision;
        res.signals.decision = { action: "Hold " + tmF, note: "Turnaround Monday trade since " + last.tmTrade + "; the rules themselves are in cash", tone: "good",
          reasons: (d.reasons || []).concat([{ name: "Turnaround Monday", val: "open since " + last.tmTrade, tag: "in · " + tmF, lean: "buy" }]) };
      }
    }
`;
  let t = base.replace(/^(\s*name:\s*)"[^"]+"/m, (m, pre) => `${pre}"${spec.name}"`);
  t = once(t, '  columns: [\n', '  columns: [\n    { key: "tmTrade", label: "Monday trade", tip: "The day an open Turnaround Monday trade was bought. Blank when none is open." },\n', 'the columns list');
  t = once(t, runHeadOf(t), runHeadOf(t) + '    const res = (function (data, p) {\n', 'run(data, p)');
  t = once(t, '    for (let i = p.startIdx; i <= p.endIdx; i++) {', setup + '    for (let i = p.startIdx; i <= p.endIdx; i++) {', 'the main loop');
  // On every row: the signal fund against the prior close, in percent, and the
  // prior day's high and low on the same scale (a Monday close under the low
  // buys, the first close over the high sells; both 0% where the prior close
  // stands in), and a Monday trade's panel.
  t = once(t, '        log.push({\n', '        log.push({\n          tmTrade: tmActive ? tmSince : null,\n'
    + TM_CHART_ROW
    + '          ...(tmWhy ? { firedBy: tmPanel(null) } : {}),\n', 'the log row');
  t = once(t, END_ROW_ACTION + '\n', '      if (tmKept) { if (action === "hold") action = "keep"; note = note ? note + "; " + tmWhy : tmWhy; }   // a sale the Monday trade held off\n' + END_ROW_ACTION + '\n', 'the end-of-run action');
  for (const [find, repl, what] of spec.hooks) t = once(t, find, repl, what);
  if (!t.endsWith('\n  }\n}')) throw new Error(`withTurnaroundMonday(${spec.name}): the base must end with its run method`);
  return t.slice(0, -'\n  }\n}'.length) + '\n    })(data, p);\n    if (p.scoreOnly) return res;   // a search reads no dashboard\n' + dashboard + '    return res;\n  }\n}';
}
CODE[48] = withTurnaroundMonday(CODE[44], { name: "NFCI veto + Turnaround Monday", signal: "tqqq", levels: "close", hooks: [
  ['        if (vetoOn) want = "cash";\n', '        if (vetoOn) want = "cash";\n        want = tmHold(i, want);\n', 'the credit-veto line'],
  ['note = vetoOn ? "NFCI "', 'note = tmWhy ? tmWhy : vetoOn ? "NFCI "', 'the trade note'],
  ['fired = vetoMoved && (vetoOn || !nfAbove) ? CREDIT : null;', 'fired = tmPanel(vetoMoved && (vetoOn || !nfAbove) ? CREDIT : null);', 'the trade panel'] ] });
CODE[49] = withTurnaroundMonday(CODE[45], { name: "Buy-back + Turnaround Monday", signal: "spy", levels: "close", hooks: [
  ['          : (_frac > 0 ? p.asset : crashAsset);\n', '          : (_frac > 0 ? p.asset : crashAsset);\n        want = tmHold(i, want);\n        if (tmActive) _frac = 1;\n        if (tmWhy && !why) why = tmWhy;\n', 'the holding decision'] ] });
// #50's floor holds cash, like #47's, and the Monday rule trades it (the user,
// 2026-11-02: "swap it for floor"). 2010-2025 141.1% against 151.1% with SQQQ,
// but far steadier: at lookbacks of 1.75 to 2.75 years 54-141% a year (worst
// drawdown 74%) against 10-151% (96%), and from 2005 a 47% drawdown against
// 75% (scratchpad r10/no-sqqq.cjs, r12/).
CODE[50] = withTurnaroundMonday(CODE[47], { name: "TQQQ vs QQQ + Turnaround Monday", signal: "tqqq", levels: "hl", hooks: [
  ['{ id: "floorHold", label: "Held after the break", tip: "What is held while the floor is broken.",',
    '{ id: "floorHold", label: "Held after the break", tip: "What is held while the floor is broken.\\nTurnaround Monday can trade the cash.",', 'the floor tip'],
  ['      const want = capSq(i, wantNow(i));', '      const want = tmHold(i, capSq(i, wantNow(i)));', 'the holding decision'],
  ['      const trigger = triggerAt(i);', '      const trigger = tmPanel(triggerAt(i));', 'the trade panel'],
  ['const reason = (i, w) => ', 'const reason = (i, w) => tmWhy ? tmWhy : ', 'the trade reason'] ] });

// #52 — SOXL, TQQQ VS QQQ, Mon Turns (the user's name, 2026-11-06; "TQQQ VS QQQ,
// Mon Turn, Soxl Acc" before): #50 with the monthly contributions
// piling up in SOXL while the stretch rules hold TQQQ, handed to the strategy
// as one contribution when the rules switch to SQQQ (the user's idea,
// 2026-11-05, scratchpad soxl/recheck.cjs). Built from #50's text at load,
// as #50 is built from #47, so a change to either reaches it.
//   - A contribution buys SOXL at the close it arrives while the rules
//     themselves hold TQQQ. A Monday trade is not that.
//   - When the rules sell TQQQ for SQQQ, the pile is sold once SQQQ is
//     actually bought, at the next close, and its money reaches the strategy
//     the close after, bought like any deposit: 15 of the +55% line's signals
//     since 2010 reversed the next day, and the pile sits them out. As a
//     setting, the pile is sold at the signal close instead, and the strategy
//     buys SQQQ with both the next day.
//   - When the rules sell TQQQ to cash (the floor, the credit veto, the deep
//     buy guard, a Monday trade holding the sale off), the pile waits in cash
//     and buys SOXL again when the rules hold TQQQ again; as a setting it
//     joins the strategy instead.
//   - A withdrawal draws on the pile before the strategy's own holdings.
//   - SOXL instead of TQQQ (the user, 2026-11-05: "find the edge with soxl"):
//     while the rules hold TQQQ, the account holds SOXL under a condition. The
//     default is the lead rule, the user's own call against the price rules
//     ("I find that hard to believe"; scratchpad edge/stretch-signal*.cjs):
//     SOXL's growth over 400 trading days against SOXX's, held from a close
//     with the lead under 0% until the first close over 20%. 2010-25 lump sum
//     183.2% a year at a 42.3% drawdown against 170.3% / 42.9% for "below its
//     225-day average" and 139.6% / 40.8% for #50; halves 114 / 275 against
//     96 / 272; 22 SOXL stretches against 41; out of SOXL since 2026-04-09, so it
//     held TQQQ through the October 2026 semiconductor crash. The price rules
//     stay as settings. Every SOXL rule loses to plain TQQQ before 2010.
//     Each setting of the section shows only under the conditions that read
//     it (the user, 2026-11-15, at "far under" showing under the lead rule).
//   - The lead's start is one close, where the TQQQ lead's is averaged over
//     ± days. Averaging it was built and taken out again on 2026-11-15 (the
//     user: "why don't we have this averaging thing for soxl"). The exit has
//     fired on one-day spikes of the lead as the start passes a crash low: it
//     left SOXL 22 days into the April-August 2010 fall and before April
//     2004-January 2005 (SOXL -58.5%). Averaging flattens the spikes. In #53
//     any ±3 days or more lifts the 2010-2025 drawdown from 45.7% to 60.6%;
//     refit at lookbacks 330 to 380 (46,080 runs) the steadiest averaged
//     settings made 190.9-191.6% a year against 192.9%, and 43.9% against
//     52.9% on 1984-2009. A lookback moved a day at a time over ±10 days
//     moves #53 between 182.8% and 193.9% here; the same on the TQQQ lead
//     without its averaging is 113% to 164%, which is what that one is for.
// $100K + $4K a month from each of 199 month-end starts since March 2010:
// $1M reached sooner than with every contribution in the strategy in 102
// starts, later in 11, the same day in 67; the contributions are worth 6%
// more at the goal. SOXL beat the strategy only while it held plain TQQQ
// (×1.8 over 2010-17, ×6.5 over 2018-26 against it) and lost 63% to 99%
// against it in every SQQQ and cash phase, hence the handover.
function withSoxlPile(base, spec) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withSoxlPile(${spec.name}): ${what} must appear exactly once in the base`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const params = `    { section: "SOXL instead of TQQQ", switch: true },
    { id: "soxlWhen", label: "Hold SOXL instead of TQQQ", tip: "When to hold SOXL in place of TQQQ, while the rules hold TQQQ.\\nThe lead rule compares SOXL's growth with SOXX's over the lookback.\\nSOXL is held from a close under the entry level until one over the exit level.", text: "Hold SOXL instead of TQQQ {}.", default: "lead", options: [
      { value: "never", label: "never" }, { value: "lead", label: "while SOXL's lead over SOXX is low" }, { value: "drawdown", label: "while SOXL is far under its high" }, { value: "belowAvg", label: "while SOXL is below its average" }, { value: "always", label: "always" } ] },
    { id: "soxlLeadDays", label: "Lead lookback (trading days)", tip: "How many trading days back SOXL's growth is compared with SOXX's.\\n380 is about 18 months.", text: "The lead is SOXL's growth against SOXX's over the last {} trading days.", when: { soxlWhen: "lead" }, default: 380, options:
      [60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480, 490, 500, 525, 550, 575, 600, 625, 650, 675, 700, 725, 750] },
    { id: "soxlLeadEnter", label: "Hold SOXL at lead under (%)", tip: "SOXL is held from the first close with the lead under this.\\n0: SOXL has grown no more than SOXX over the lookback.\\nNegative: SOXL is behind.", text: "Hold SOXL from the first close with the lead under {}.", unit: "%", when: { soxlWhen: "lead" }, default: -15, options:
      Array.from({ length: 25 }, (_, k) => -80 + 5 * k) },
    { id: "soxlLeadExit", label: "Back to TQQQ at lead over (%)", tip: "Back to TQQQ at the first close with the lead above this.\\nThe gap between the two levels stops it switching back and forth.", text: "Back to TQQQ at the first close with the lead over {}.", unit: "%", when: { soxlWhen: "lead" }, default: 90, options:
      Array.from({ length: 93 }, (_, k) => -60 + 5 * k) },   // −60% to 400% in 5s (the user, 2026-11-06: "so lead can go up to 400%")
    { id: "soxlDrop", label: "Far under the high (%)", tip: "How far under its high SOXL must close for the rule to hold it.\\nThe high is the highest close over the days set below.", text: "Far under means {} under the highest close of the window.", unit: "%", when: { soxlWhen: "drawdown" }, default: 50, options:
      Array.from({ length: 11 }, (_, k) => 20 + 5 * k) },
    { id: "soxlWindow", label: "Window (trading days)", tip: "How many trading days the high and the average cover.\\n250 is about 1 year.", text: "The high and the average cover the last {} trading days.", when: { soxlWhen: ["drawdown", "belowAvg"] }, default: 225, options:
      [60, 90, 120, 150, 175, 200, 225, 250, 275, 300, 350, 400, 500] },
    { id: "soxlConfirm", label: "Switch in", tip: "When to switch into SOXL once the rule says so.\\nAt once: the same day, even while SOXL is still falling.\\nWaiting for SOXL to climb back above its average sits out a crash that keeps going.\\nIt also gives up most of what SOXL adds.", text: "Switch in {}.", when: { soxlWhen: ["lead", "drawdown", "belowAvg"] }, default: 0, options: [
      { value: 0, label: "at once" }, { value: 10, label: "only once SOXL is back above its 10-day average" }, { value: 20, label: "only once SOXL is back above its 20-day average" }, { value: 50, label: "only once SOXL is back above its 50-day average" }, { value: 100, label: "only once SOXL is back above its 100-day average" }, { value: 200, label: "only once SOXL is back above its 200-day average" } ] },
    { section: "Contributions in SOXL", switch: true },
    { id: "soxlPile", label: "Contributions buy SOXL", tip: "Yes: contributions buy SOXL while the rules hold TQQQ.\\nThe pile joins the strategy when the rules switch to SQQQ.\\nNo: every contribution goes into the strategy at once.", text: "Contributions buy SOXL while the rules hold TQQQ: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "pileHandover", label: "Hand the pile over", tip: "When the SOXL pile is sold and handed to the strategy.\\nOnce SQQQ is bought: the pile is sold at that close and joins the strategy at the next.\\nA signal that reverses the next day then costs the pile nothing.\\nAt the signal: the pile is sold with TQQQ, and SQQQ is bought with both the next day.", text: "Hand the pile to the strategy {}.", default: "confirmed", options: [
      { value: "confirmed", label: "once SQQQ is bought" }, { value: "signal", label: "at the signal" } ] },
    { id: "pileFloor", label: "When the rules sell to cash", tip: "What the SOXL pile does when the rules sell TQQQ to cash.\\nThe floor, the credit veto and the deep buy guard do that. So does a Monday trade holding off a sale.\\nWaits in cash: sold to cash, then buys SOXL again at the rules' next TQQQ buy.\\nJoins the strategy: its money becomes the strategy's cash.", text: "When the rules sell TQQQ to cash, the pile {}.", default: "wait", options: [
      { value: "wait", label: "waits in cash" }, { value: "join", label: "joins the strategy" } ] },
`;
  const setup = `    // The SOXL pile (the Contributions in SOXL settings): shares, cash it waits
    // in, what was put in, and the handover in flight. "rally" below is the
    // rules' own choice of TQQQ, a Monday trade aside.
    const pileOn = p.soxlPile !== false, pileConfirm = (p.pileHandover || "confirmed") === "confirmed", pileWait = (p.pileFloor || "wait") === "wait";
    const SOXL_FROM = "1953-01-02";   // the SOXL and SOXX files' first day. Until 10 November 2026 they began on 1994-05-04 (the index's first day), and this gate kept the rule off before it
    const soxlAt = (i) => data.soxl && dates[i] >= SOXL_FROM ? (data.soxl[i] || 0) : 0;
    let pileSh = 0, pileCash = 0, pilePut = 0, pileDeposits = 0, pileAwait = false, rallyPrev = false, pileTransfer = 0;
    const holdings = [];   // daily control points, the pile included, for the app's revaluation (drawdown, cards)
    const control = { cash: NaN, held: "", shares: NaN, pile: NaN };   // what the last control point of a search holds
    const money = (x) => "$" + (x >= 1e6 ? (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? (x / 1e3).toFixed(1) + "K" : x.toFixed(0));
    const pileCount = () => pileDeposits + (pileDeposits === 1 ? " contribution" : " contributions");
    // SOXL instead of TQQQ: the condition at each close over the run and its warm-up,
    // from SOXL's highest close and average over the window.
    const soxlWhen = p.soxlWhen || "lead", soxlDrop = (p.soxlDrop == null ? 50 : +p.soxlDrop) / 100, SW = Math.max(2, Math.round(+p.soxlWindow || 225));
    const soxlHi = new Float64Array(n).fill(NaN), soxlAvg = new Float64Array(n).fill(NaN), soxlOnAt = new Uint8Array(n);
    const SC = Math.round(+p.soxlConfirm || 0), soxlConf = new Float64Array(n).fill(NaN);   // the "switch in" average
    if (data.soxl && SC > 0) { let sc = 0; for (let i = 0; i < n; i++) { sc += data.soxl[i] > 0 ? data.soxl[i] : 0; if (i >= SC) sc -= data.soxl[i - SC] > 0 ? data.soxl[i - SC] : 0; if (i >= SC - 1) soxlConf[i] = sc / SC; } }
    if (data.soxl) {
      const from = Math.max(SW, p.startIdx - L - SW), win = [];   // a deque of indexes with falling closes, for the running high
      let sum = 0, head = 0;
      for (let i = from - SW + 1; i <= p.endIdx; i++) {
        const c = data.soxl[i] > 0 && dates[i] >= SOXL_FROM ? data.soxl[i] : NaN;
        sum += c === c ? c : 0;
        while (win.length > head && data.soxl[win[win.length - 1]] <= c) win.pop();
        win.push(i);
        if (i - SW >= from - SW + 1) { const o = data.soxl[i - SW]; sum -= o > 0 && dates[i - SW] >= SOXL_FROM ? o : 0; }
        while (win[head] <= i - SW) head++;
        if (i >= from && c === c && dates[i - SW + 1] >= SOXL_FROM) {
          soxlHi[i] = data.soxl[win[head]]; soxlAvg[i] = sum / SW;
          const okC = !SC || c > soxlConf[i];
          soxlOnAt[i] = soxlWhen === "always" ? 1 : soxlWhen === "drawdown" ? (c < soxlHi[i] * (1 - soxlDrop) && okC ? 1 : 0) : soxlWhen === "belowAvg" ? (c < soxlAvg[i] && okC ? 1 : 0) : 0;
        }
      }
    }
    // The lead rule: SOXL's growth over the lead lookback against SOXX's, in %, at every
    // close with both ends in the data; SOXL is held from a close with the lead under the
    // entry level until the first close with it over the exit level. The state runs over
    // the whole history, so a moved Entry never starts it blank.
    const LD = Math.max(1, Math.round(+p.soxlLeadDays || 380)), leadIn = p.soxlLeadEnter == null ? -15 : +p.soxlLeadEnter, leadOut = p.soxlLeadExit == null ? 90 : +p.soxlLeadExit;
    const soxlLead = new Float64Array(n).fill(NaN), soxlBase = new Float64Array(n).fill(NaN);   // soxlBase: the SOXL price at a lead of 0% today
    if (data.soxl && data.soxx) {
      let on = false;
      for (let i = LD; i <= p.endIdx; i++) {
        const s0 = data.soxl[i - LD], x0 = data.soxx[i - LD];
        if (!(s0 > 0 && x0 > 0 && data.soxl[i] > 0 && data.soxx[i] > 0) || dates[i - LD] < SOXL_FROM) continue;
        soxlBase[i] = s0 * (data.soxx[i] / x0);
        soxlLead[i] = (data.soxl[i] / soxlBase[i] - 1) * 100;
        if (!on && soxlLead[i] < leadIn) on = true; else if (on && soxlLead[i] > leadOut) on = false;
        if (soxlWhen === "lead") soxlOnAt[i] = on && (!SC || data.soxl[i] > soxlConf[i]) ? 1 : 0;
      }
    }
    // The SOXL close that puts the lead on a level today, SOXX moving a third of SOXL's move from
    // the prior close (SOXL's daily leverage): it holds through the day, so an order can be set at
    // it, where the close that reads the level at SOXX's price right now moves with SOXX.
    // A level today's close cannot reach without SOXX moving more than a quarter from its prior
    // close carries no price: the close runs off to infinity as the move it needs grows (the
    // user, 2026-11-08, at a "Back to TQQQ over" of $448K with the lead at -32%), and no order
    // belongs there. SOXX's largest day on record is 18.6% (2025-04-09), SOXL's 54.8%.
    const SOXL_LEV = 3, SOXL_MAX_PAIR_MOVE = 0.25;
    const soxlCrossAt = (i, lvl) => {
      if (!(soxlBase[i] > 0) || !(i > 0 && data.soxl[i - 1] > 0 && data.soxx[i - 1] > 0)) return null;
      const perX = soxlBase[i] / data.soxx[i] * (1 + lvl / 100), s0 = data.soxl[i - 1], x0 = data.soxx[i - 1];   // SOXL per SOXX dollar on the level; the prior closes
      const move = (perX * x0 - s0) / (SOXL_LEV * s0 - perX * x0);   // SOXX's move from its prior close to the level, SOXL moving SOXL_LEV times it
      return Math.abs(move) <= SOXL_MAX_PAIR_MOVE ? s0 * (1 + SOXL_LEV * move) : null;
    };
    const SOXL_PRICE = "SOXL price", SOXL_PANEL = soxlWhen === "lead" ? "SOXL vs SOXX" : SOXL_PRICE;   // SOXL_PANEL: where the SOXL rule's trades are marked
    let soxlPrev = false, soxlSwitch = false, soxlLeft = false;
    const soxlUnder = (i) => soxlHi[i] > 0 ? ((1 - data.soxl[i] / soxlHi[i]) * 100).toFixed(0) + "% under its " + SW + "-day high" : "";
    const soxlPct = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%";   // a lead, as the notes print it
    const soxlLeadTxt = (i) => soxlLead[i] === soxlLead[i] ? soxlPct(soxlLead[i]) : "n/a";
    // A SOXL buy on a later close of the same hold (after a Monday trade, a one-day sale, the second day of a switch) finds the lead anywhere.
    const soxlWhy = (i, w) => w === "soxl" ? (soxlWhen === "lead" ? "SOXL's lead over SOXX is " + soxlLeadTxt(i) + (soxlLead[i] < leadIn ? ", under " + leadIn + "%" : ", not sold back since it was under " + leadIn + "%") : "SOXL is " + (soxlWhen === "always" ? "held for TQQQ" : soxlWhen === "belowAvg" ? "below its " + SW + "-day average" : soxlUnder(i))) + "; the rules hold TQQQ"
      : w === "tqqq" && soxlLeft ? (soxlWhen === "lead" ? "SOXL's lead over SOXX is back over " + leadOut + "% (" + soxlLeadTxt(i) + ")" : "SOXL is back " + (soxlWhen === "belowAvg" ? "above its " + SW + "-day average" : "within " + Math.round(soxlDrop * 100) + "% of its " + SW + "-day high")) : "";
`;
  const atClose = `      // The SOXL pile at this close, settled before the strategy's own trade
      // below, so money handed over at this close is in its cash for that trade.
      const rally = pileOn && baseWant === "tqqq" && soxlPx > 0;
      // What the pile was worth, for the note of a close that moves it (the branches below): made at every close it was 3% of a run.
      const pileMoves = pileAwait || (rallyPrev && !rally && (pileSh > 0 || pileCash > 0));
      const pileWas = pileMoves ? money(pileSh * soxlPx + pileCash) + " from " + pileCount() : "";
      const sellPile = () => { const gross = pileSh * soxlPx, f = gross * cost; fee += f; pileSh = 0; const got = gross - f + pileCash; pileCash = 0; return got; };
      const pileEmptied = () => { pilePut = 0; pileDeposits = 0; };
      if (pileAwait) {   // yesterday's SQQQ signal: what did the strategy buy?
        pileAwait = false;
        if (baseWant === "tqqq") pileNote = "SOXL pile kept: the strategy bought TQQQ back, not SQQQ";
        else if (baseWant !== "cash") { pileTransfer = sellPile(); pileNote = "Sold the SOXL pile (" + pileWas + "): " + lbl(baseWant) + " bought; its money joins the strategy tomorrow"; pileEmptied(); }
        else if (pileWait) { pileCash = sellPile(); pileNote = "SOXL pile to cash (" + pileWas + "): the rules want cash"; }
        else { cash += sellPile(); pileNote = "SOXL pile handed over (" + pileWas + "): the rules want cash"; pileEmptied(); }
      } else if (rallyPrev && !rally && (pileSh > 0 || pileCash > 0)) {
        if (baseWant !== "cash") {   // the stretch: TQQQ sold for SQQQ
          if (pileConfirm && p.splitDays !== false) { pileAwait = true; pileNote = "SOXL pile (" + pileWas + ") waits for tomorrow's " + lbl(baseWant) + " buy"; }
          else if (pileConfirm) { pileTransfer = sellPile(); pileNote = "Sold the SOXL pile (" + pileWas + "); its money joins the strategy tomorrow"; pileEmptied(); }
          else { cash += sellPile(); pileNote = "Sold the SOXL pile (" + pileWas + "): it joins the switch to " + lbl(baseWant); pileEmptied(); }
        } else if (pileWait) { if (pileSh > 0) { pileCash = sellPile(); pileNote = "SOXL pile to cash (" + pileWas + "): the rules sold TQQQ to cash"; } }
        else { cash += sellPile(); pileNote = "SOXL pile handed over (" + pileWas + "): the rules sold TQQQ to cash"; pileEmptied(); }
      }
      if (rally) {
        if (pileCash > 0) { const f = pileCash * cost; pileSh += (pileCash - f) / soxlPx; fee += f; pileCash = 0; pileNote = "SOXL pile bought back (" + money(pileSh * soxlPx) + "): the rules hold TQQQ again"; }
        if (contributed > 0) { const f = contributed * cost; cash -= contributed; pileSh += (contributed - f) / soxlPx; fee += f; pilePut += contributed; pileDeposits++; pileNote = "contribution bought SOXL (pile " + money(pileSh * soxlPx) + " from " + pileCount() + ")"; }
      }
      rallyPrev = rally;
`;
  const joined = `      if (pileJoined > 0) {   // yesterday's pile sale, bought with the strategy's own trade or added to what it holds
        if (held !== "cash" && action === "hold") action = "buy";
        pileNote = (pileNote ? pileNote + "; " : "") + "the SOXL pile's " + money(pileJoined) + (held === "cash" ? " joined the strategy's cash" : " bought " + lbl(held));
      }
      if (pileNote) note = note ? note + "; " + pileNote : pileNote;
      const pileValue = pileSh * soxlPx + pileCash + pileTransfer;
      // A search (p.scoreOnly) reads the worst fall alone, valued at each close on the last control point at or
      // before it: a close that holds what the last point holds writes none, and the fall comes out the same.
      // The first and the last close always write one: they bound the days that are valued.
      const controlCash = cash + pileCash + pileTransfer, controlHeld = held !== "cash" && shares > 0 ? held : "cash", controlShares = controlHeld === "cash" ? 0 : shares;
      if (!p.scoreOnly || i === p.startIdx || i === p.endIdx || controlCash !== control.cash || controlHeld !== control.held || controlShares !== control.shares || pileSh !== control.pile) {
        const h = {}; if (held !== "cash" && shares > 0) h[held] = shares; if (pileSh > 0) h.soxl = (h.soxl || 0) + pileSh;   // the strategy and the pile can both hold SOXL
        holdings.push({ date: dates[i], cash: controlCash, h });
        control.cash = controlCash; control.held = controlHeld; control.shares = controlShares; control.pile = pileSh;
      }
`;
  const card = `    // This entry's panel order (the user, 2026-11-05: "move this chart up so it
    // is just down of price chart", then "put turnaround monday between these
    // two"): TQQQ's price over its pair, Turnaround Monday (the Monday
    // generator put it second, by trade count), SOXL's price over its pair,
    // credit stress last. With no SOXL panel the Monday panel sits before credit stress.
    if (res.lines) {
      const tm = res.lines.filter(l => l.group === "Turnaround Monday"), rest = res.lines.filter(l => l.group !== "Turnaround Monday");
      let at = rest.findIndex(l => l.group === "SOXL price" || l.group === "SOXL vs SOXX");
      if (at < 0) at = rest.findIndex(l => l.group === "Credit stress (NFCI)");
      res.lines = at < 0 ? rest.concat(tm) : rest.slice(0, at).concat(tm, rest.slice(at));
    }
    // The SOXL pile on the dashboard.
    if (res.signals) {
      const lastRow = res.log[res.log.length - 1] || {}, pileNow = lastRow.soxlPile || 0, putNow = lastRow.soxlPut || 0;
      const fmtMoney = (x) => "$" + (x >= 1e6 ? (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? (x / 1e3).toFixed(1) + "K" : x.toFixed(0));
      // SOXL instead of TQQQ: one voice. The base's cards and verdict say what its
      // rules chose (TQQQ); while SOXL stands in for it, say so everywhere.
      const sWhen = p.soxlWhen || "lead", sWin = Math.round(+p.soxlWindow || 225), sDrop = p.soxlDrop == null ? 50 : +p.soxlDrop;
      const sPct = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%";   // a lead, as the card prints it
      const sLead = lastRow.soxlLead, sLeadTxt = sLead != null ? sPct(sLead) : "n/a";
      const sIn = p.soxlLeadEnter == null ? -15 : +p.soxlLeadEnter, sOut = p.soxlLeadExit == null ? 90 : +p.soxlLeadExit;
      const inSoxl = lastRow.held === "SOXL";
      const sRule = sWhen === "always" ? "SOXL is always held for TQQQ"
        : sWhen === "lead" ? "SOXL's lead over SOXX " + sLeadTxt + " over " + Math.round(+p.soxlLeadDays || 380) + " days; held for TQQQ from under " + sIn + "% until over " + sOut + "%"
        : sWhen === "belowAvg" ? "SOXL " + (lastRow.soxlAvgLine > 0 ? Math.abs((1 - lastRow.soxlPrice / lastRow.soxlAvgLine) * 100).toFixed(0) + "% " + (lastRow.soxlPrice < lastRow.soxlAvgLine ? "below" : "above") + " its " + sWin + "-day average" : "against its " + sWin + "-day average") + "; held for TQQQ while below"
        : "SOXL " + (lastRow.soxlLine > 0 ? ((1 - lastRow.soxlPrice / (lastRow.soxlLine / (1 - sDrop / 100))) * 100).toFixed(0) + "% under its " + sWin + "-day high" : "against its " + sWin + "-day high") + "; held for TQQQ past " + sDrop + "%";
      if (sWhen !== "never" && (lastRow.soxlPrice > 0 || sLead != null)) {
        res.signals.cards = (res.signals.cards || []).map(c => c.label === "Holding" && inSoxl ? Object.assign({}, c, { value: "SOXL", sub: "for TQQQ; " + c.sub }) : c.label === "Turnaround Monday" ? Object.assign({}, c, { sub: String(c.sub).replace("the rules hold SOXL", "the rules hold TQQQ, held as SOXL") }) : c);
        res.signals.cards = res.signals.cards.concat([{ label: "SOXL instead of TQQQ", icon: "activity", tone: inSoxl ? "good" : "",
          value: inSoxl ? "Holding SOXL" : "TQQQ", sub: sRule,
          tip: "Whether SOXL is held in place of TQQQ now.\\nThe Hold SOXL instead of TQQQ setting decides when." }]);
        if (inSoxl && res.signals.decision && /^Hold TQQQ/.test(res.signals.decision.action || "")) {
          const d = res.signals.decision;
          res.signals.decision = Object.assign({}, d, { action: "Hold SOXL", note: sRule + "; " + (d.note || ""),
            reasons: (d.reasons || []).concat([{ name: "SOXL instead of TQQQ", val: sWhen === "lead" ? "lead over SOXX " + sLeadTxt : sWhen === "belowAvg" ? "below its " + sWin + "-day average" : sWhen === "always" ? "always" : "far under its high", tag: "in · SOXL", lean: "buy" }]) });
        }
      }
      res.signals.cards = (res.signals.cards || []).concat([{ label: "SOXL pile", icon: "dollar", tone: pileNow > 0 ? "good" : "",
        value: pileNow > 0 ? fmtMoney(pileNow) : "Empty",
        sub: pileNow > 0 ? fmtMoney(putNow) + " put in; sold for the strategy at the next SQQQ buy" : "contributions buy SOXL while the rules hold TQQQ",
        tip: "Contributions pile up in SOXL while the rules hold TQQQ. The pile goes into the strategy when they switch to SQQQ." }]);
    }
`;
  let t = base.replace(/^(\s*name:\s*)"[^"]+"/m, (m, pre) => `${pre}"${spec.name}"`);
  t = once(t, '    { section: "Execution & costs" },\n', params + '    { section: "Execution & costs" },\n', 'the costs section');
  t = once(t, '  columns: [\n', '  columns: [\n    { key: "soxlPile", label: "SOXL pile", tip: "Contributions piled up in SOXL, or waiting in cash, before they join the strategy." },\n    { key: "soxlPut", label: "Put in the pile", tip: "The contributions in the current pile." },\n    { key: "soxlLead", label: "SOXL ahead of SOXX", tip: "How far SOXL\'s growth over the lead lookback is ahead of SOXX\'s.\\nSOXL growth ÷ SOXX growth − 1, in %. Negative means behind." },\n', 'the columns list');
  t = once(t, '    const cost = (p.tradeCost || 0) / 100;\n', '    const cost = (p.tradeCost || 0) / 100;\n' + setup, 'the cost line');
  t = once(t, '      let contributed = 0, action = "hold", note = "", fee = 0;\n', '      let contributed = 0, action = "hold", note = "", fee = 0;\n      const soxlPx = soxlAt(i); let pileNote = "";\n', 'the day\'s row variables');
  t = once(t, '      if (i > p.startIdx) cash *= 1 + dayRate;\n', '      if (i > p.startIdx) cash *= 1 + dayRate;\n      if (i > p.startIdx) pileCash *= 1 + dayRate;\n      const pileJoined = pileTransfer; cash += pileTransfer; pileTransfer = 0;\n', 'the interest line');
  t = once(t, '        cash += amt; contributed = amt; invested += amt; action = "contribution";\n',
    '        cash += amt; contributed = amt; invested += amt; action = "contribution";\n'
    + '        // A withdrawal draws on the SOXL pile before the strategy\'s own holdings.\n'
    + '        if (cash < 0 && pileCash > 0) { const take = Math.min(pileCash, -cash); pileCash -= take; cash += take; pileNote = "withdrawal — took " + money(take) + " from the pile\'s cash"; }\n'
    + '        if (cash < 0 && pileSh > 0 && soxlPx > 0) {\n'
    + '          const gross = Math.min(pileSh * soxlPx, -cash / (1 - cost));\n'
    + '          pileSh = Math.max(0, pileSh - gross / soxlPx); fee += gross * cost; cash += gross * (1 - cost);\n'
    + '          pileNote = "withdrawal — sold " + money(gross) + " of the SOXL pile"; if (!(pileSh > 0)) { pileSh = 0; pilePut = 0; pileDeposits = 0; }\n'
    + '        }\n', 'the contribution line');
  t = once(t, '      const want = tmHold(i, capSq(i, wantNow(i)));\n', '      const baseWant = capSq(i, wantNow(i));\n      let want = tmHold(i, baseWant);\n      const soxlOn = baseWant === "tqqq" && soxlOnAt[i] === 1 && soxlPx > 0;\n      if (soxlOn) want = "soxl";\n      soxlSwitch = soxlOn !== soxlPrev && baseWant === "tqqq";\n      soxlLeft = soxlPrev && !soxlOn;   // for the trade reason: the pile block below moves soxlPrev on before the note is built\n', 'the holding decision');
  t = once(t, '      const trigger = tmPanel(triggerAt(i));\n', '      const trigger = soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i));\n' + atClose, 'the trade panel line');
  t = once(t, 'const reason = (i, w) => tmWhy ? tmWhy : ', 'const reason = (i, w) => soxlWhy(i, w) ? soxlWhy(i, w) + (tmWhy ? "; " + tmWhy : "") : tmWhy ? tmWhy : ', 'the trade reason');
  t = once(t, '      rallyPrev = rally;\n', '      rallyPrev = rally; soxlPrev = soxlOn;\n', 'the end of the pile block');
  // SOXL's panels go after TQQQ's lead panel: each fund's price over its
  // relative pricing (the user, 2026-11-05: "show soxl pricing chart at the
  // relative soxl pricing too"), both at full height. In the lead mode the
  // price panel carries the lead's levels as SOXL prices (the price at which
  // the lead would sit on the level today), so the crossings read there too.
  t = once(t, '    if (deepOn) lines.push({ key: "deepLine", label: "Deep buy", unit: "%", group: LEAD, priceKey: "deepPx" });\n',
    '    if (deepOn) lines.push({ key: "deepLine", label: "Deep buy", unit: "%", group: LEAD, priceKey: "deepPx" });\n'
    + '    if (data.soxl && soxlWhen === "lead") lines.push({ key: "soxlPrice", label: "SOXL price", group: SOXL_PRICE, tall: true }, { key: "soxlLeadInPx", label: "Hold SOXL under", group: SOXL_PRICE }, { key: "soxlLeadOutPx", label: "Back to TQQQ over", group: SOXL_PRICE },\n'
    + '      { key: "soxlLead", label: "SOXL ahead of SOXX", unit: "%", group: SOXL_PANEL, tall: true, priceKey: "soxlPrice" }, { key: "soxlLeadIn", label: "Hold SOXL under", unit: "%", group: SOXL_PANEL, priceKey: "soxlLeadInPx" }, { key: "soxlLeadOut", label: "Back to TQQQ over", unit: "%", group: SOXL_PANEL, priceKey: "soxlLeadOutPx" });\n'
    + '    else if (data.soxl && soxlWhen !== "never" && soxlWhen !== "always") lines.push({ key: "soxlPrice", label: "SOXL price", group: SOXL_PANEL, tall: true }, soxlWhen === "belowAvg" ? { key: "soxlAvgLine", label: SW + "-day average", group: SOXL_PANEL } : { key: "soxlLine", label: Math.round(soxlDrop * 100) + "% under the " + SW + "-day high", group: SOXL_PANEL });\n', 'the chart lines');
  t = once(t, '      const hp = priceOf(held, i), holdingsValue = shares * hp;\n', '      const hp = priceOf(held, i), holdingsValue = shares * hp;\n' + joined, 'the holdings value line');
  t = once(t, '      log: log, lines: lines,\n', '      log: log, holdings: holdings, lines: lines,\n', 'the result object');
  t = once(t, '    if (p.scoreOnly) return { log: log };', '    if (p.scoreOnly) return { log: log, holdings: holdings };', 'a search\'s result');
  t = once(t, 'if (p.scoreOnly) log.push({ date: dates[i], value: holdingsValue + cash, held:', 'if (p.scoreOnly) log.push({ date: dates[i], value: holdingsValue + cash + pileValue, held:', 'a search\'s row');
  t = once(t, '          date: dates[i], value: holdingsValue + cash, action: action, note: note,\n',
    '          date: dates[i], value: holdingsValue + cash + pileValue, action: action, note: note,\n          soxlPile: pileValue > 0 ? pileValue : null, soxlPut: pilePut > 0 ? pilePut : null,\n          soxlPrice: soxlPx > 0 && soxlHi[i] > 0 ? soxlPx : null, soxlLine: soxlHi[i] > 0 ? soxlHi[i] * (1 - soxlDrop) : null, soxlAvgLine: soxlAvg[i] > 0 ? soxlAvg[i] : null,\n          soxlLead: soxlLead[i] === soxlLead[i] ? soxlLead[i] : null, soxlLeadIn: soxlLead[i] === soxlLead[i] ? leadIn : null, soxlLeadOut: soxlLead[i] === soxlLead[i] ? leadOut : null,\n          soxlLeadInPx: soxlCrossAt(i, leadIn), soxlLeadOutPx: soxlCrossAt(i, leadOut),\n', 'the log row');
  if (!t.endsWith('    return res;\n  }\n}')) throw new Error(`withSoxlPile(${spec.name}): the base must end with its dashboard`);
  return t.slice(0, -'    return res;\n  }\n}'.length) + card + '    return res;\n  }\n}';
}
CODE[52] = withSoxlPile(CODE[50], { name: "SOXL, TQQQ VS QQQ, Mon Turns" });

// #53 — SOXL, TQQQ, QQQ - 1983 fit (the user, 2026-11-08: "let's create this
// new strategy, call soxl, tqqq, qqq - 1983 fit"): #52 with the settings the
// Fit button (Best CAGR) found on the whole chart, Q1 1953 to date, as its
// defaults (the name is the user's; the fit's 29.5% → 55.3% note matches the
// 1953 start with a $100K lump sum), sixteen of them changed from #52's. The
// ceiling's SQQQ limit of 61 stays as fitted at the user's call, though the
// defence's 18-day cap cuts every SQQQ hold first. The rules are the same. Built
// from #52's text at load, so a change to #47, #50 or #52 reaches it. Three of
// the fitted values lie between the dropdown's options (58.2%, −33%, 101%:
// the Fit's between-options stage); the dropdown shows such a value in its
// place (js/saved-configs.js customParamOptionsWithCurrent). The prices
// before 2010 are reconstructed, and the user's rule is to judge a strategy
// on 2010 onward: the card gives both periods.
// Six of the fitted values were moved on 2026-11-10, after the recheck
// (research/recheck/; the user: "do the improvements too"),
// for steadiness at about a point and a half of CAGR a year on 2010-2025:
//   - re-entry 35% for 10 closes (65% for 44 was fitted). It never fired since
//     2010, where both floor breaks ended with a deep buy; it decides what
//     happens when a deep buy is missed, and the fitted pair then waits out
//     most of the recovery (128% a year instead of 149% with the deep buy at
//     -34). The same holdings as before on every day from 2005.
//   - deep buy at -30.5 (-32.5): both deep buys since 2010 fired within a
//     point of the level (2020-03-20 at -33.43, the low of that crash;
//     2022-09-30 at -33.45), and at -33.5 the 2020 one never happens.
//   - lookback 546, start averaged over +-60 days, back at 28% (543, 65, 34):
//     the worst result one small step away goes from 143% to 149%, the
//     drawdown from 48.3% to 45.7%.
// The floor is 0 since 2026-11-20 (the user: "set 0% as default floor for
// 1983 fit strategy"), the day after the fitted 6 sold TQQQ with the lead at
// 3%: at 0 that close keeps TQQQ. On 2010-2025 it makes 184.4% a year with a
// 49.0% drawdown against 187.7% and 45.7% at 6 (the March 2020 break comes on
// the 12th, three days later: 2020 up 938% against 1,153%); floors 2 to 5
// make 186.8%. The bare floor and the bare deep buy (#65, #66) read their
// floor from here and follow.
// A setting's entry in a strategy's text, from its `{ id: "…",` to the next setting's, put back as
// edit(entry) makes it. who: the caller, for the error when the setting is not there exactly once.
function editSetting(t, id, who, edit) {
  const head = `{ id: "${id}",`, at = t.indexOf(head);
  if (at < 0 || t.indexOf(head, at + 1) >= 0) throw new Error(`${who}: the setting ${id} must appear exactly once in the base`);
  const next = t.indexOf('{ id: "', at + 1), end = next < 0 ? t.length : next;   // this setting's text runs to the next one's
  return t.slice(0, at) + edit(t.slice(at, end)) + t.slice(end);
}
// spec.name renames it; without one it keeps its name.
function withDefaults(base, spec) {
  let t = spec.name ? base.replace(/^(\s*name:\s*)"[^"]+"/m, (m, pre) => `${pre}"${spec.name}"`) : base;
  for (const [id, value] of Object.entries(spec.defaults)) {
    t = editSetting(t, id, `withDefaults(${spec.name})`, (entry) => {
      const m = /, default: ([^,}]+)/.exec(entry);
      if (!m) throw new Error(`withDefaults(${spec.name}): the setting ${id} declares no default`);
      return entry.replace(m[0], ', default: ' + JSON.stringify(value));
    });
  }
  return t;
}
// #14 at the user's pick on the map of 2010-2025 (27 November 2026, "set this as default"): in at 0.8% over SPY's
// 30-day median, defensive at 1.4% under it, phase two after 105 days, and a switch at one close (were 0.5%, 7.5%,
// 10 days, 640 days, two days). $100K lump sum, with the cost and cash interest: 51.8% a year, max drawdown 48%,
// against 54.7% and 58%.
CODE[14] = withDefaults(CODE[14], { name: "Three-phase SPY 200SMA +4/-3 → TQQQ, QLD + gold, cash + gold",
  defaults: { entry: 0.8, exit: 1.4, window: 30, holdDays: 105, splitDays: false } });
CODE[53] = withDefaults(CODE[52], { name: "SOXL, TQQQ, QQQ - 1983 fit", defaults: {
  // The floor holds cash with the way back since 2026-11-17 (the user: "I'd want the fix"); SQQQ after the break was the fitted value.
  lookbackDays: 546, startAvgDays: 60, topLead: 123, topDays: 61, backLead: 28, floorLead: 0, floorHold: "cash", floorBackDays: 20, floorBackOver: 2, floorBackCloses: 3, reentryLead: 35, reentryCloses: 10, deepLead: -30.5,
  overPct: 58.2, overWindow: 236, sqqqMaxDays: 18, deepGuard: 52, nfciVeto: 0.75, soxlLeadEnter: -33, soxlLeadExit: 101 } });

// #54 — SOXL, TQQQ, QQQ - spread start (the user, 2026-11-09: "i want strategy,
// where rate will be considered, but should not be influenced by when it
// started measuring"): #52 with both leads measured from a spread of starting
// days instead of one block or one close. Each start price is an average of
// past closes weighted like a triangle: most weight at the lookback, falling
// in a straight line to nothing at ± the spread, so no single day and no edge
// of a block decides the lead, and a lookback moved by a day moves the lead by
// a hair. (#52 averages the TQQQ and QQQ starts over a ±65-day block and takes
// SOXL's and SOXX's from the one close 380 days back.) The lead thresholds are
// refit to the new measure, whose scale differs; every other setting is #52's.
// The cliffs the user saw (a lookback of 558 against 559 ending 110 times
// apart since 1953) were one close sitting 0.1 point from the deep-buy line on
// 2020-03-20, and no start measure removes them: the lines are all-or-nothing.
// Numbers in the card (js/strategy-library.js). Built from #52's text at load,
// so a change to #47, #50 or #52 reaches it.
function withSpreadStart(base) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withSpreadStart: ${what} must appear exactly once in the base`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  let t = base;
  // The TQQQ-vs-QQQ lead: its settings' words, the ±W block setting becomes the spread.
  t = once(t, `tip: "How many trading days back TQQQ's buy & hold growth is compared with QQQ's.\\n252 is about 1 year.", text: "Compare TQQQ's growth with QQQ's over the last {} trading days."`,
    `tip: "How many trading days back the start price counts most.\\n252 is about 1 year.", text: "Compare TQQQ's growth with QQQ's from a start centred {} trading days back."`, 'the lookback setting');
  t = once(t, `    { id: "startAvgDays", label: "Start averaged over ± (days)", tip: "Averages the start price over this many days either side.\\nThat way one day's price can't decide the lead.\\nExample: lookback 550 and ±65 use the geometric average of the closes 615 to 485 days ago.\\nAt 0: the single close 550 days ago.", text: "Average the start price over ±{} days.", default: 65, options:
      Array.from({ length: 201 }, (_, k) => k) },
`, `    { id: "startSpreadPct", label: "Start spread (± % of the lookback)", tip: "Spreads the start price over past closes, so no single day decides the lead.\\nThe close at the lookback counts most. Weight falls in a straight line to 0 this far either side.\\nExample: lookback 500 with 50% uses the closes from 750 to 250 days ago.", text: "Spread the start over ±{} of the lookback, the closes nearest its centre counting most.", unit: "%", default: 75, options:
      Array.from({ length: 100 }, (_, k) => 1 + k) },
`, 'the start-average setting');
  t = once(t, `    const W = p.startAvgDays == null ? 65 : Math.max(0, Math.round(+p.startAvgDays));
`, `    const S = Math.max(1, Math.min(L, Math.round(L * (p.startSpreadPct == null ? 75 : +p.startSpreadPct) / 100)));   // the start triangle's half-width in days, at most the lookback: the start stays in the past
`, 'the block width');
  t = once(t, `    // The lead: TQQQ's growth over the lookback divided by QQQ's, minus 1, in
    // percent. Growth runs from the start price: the average close (geometric
    // mean) over the W closes either side of the day L back, or that day's
    // close when W is 0. With one day's close, lookbacks a week apart made 80%
    // to 141% a year (2010-2025): the lead swung with the day it started on.
`, `    // The lead: TQQQ's growth divided by QQQ's, minus 1, in percent. Growth
    // runs from the start price: the geometric mean of the closes L + S - 1 to
    // L - S + 1 days back, each weighted S minus its distance from L (a
    // triangle; the weights sum to S * S), so the close L back counts most and
    // the two ends count once. Prefix sums of log close and of day index times
    // log close give every day's start in constant time.
`, 'the lead comment');
  t = once(t, `keptSeries("lead", T, L + "|" + W, () => {`, `keptSeries("lead", T, L + "|" + S, () => {`, 'the kept lead\'s key');
  t = once(t, `      for (let i = L + W; i < n; i++) {
        const a = i - L - W, b = i - L + W + 1;
        if (!(T[i] > 0 && Q[i] > 0) || priced[b] - priced[a] !== b - a) continue;
        baseT[i] = W ? Math.exp((logT[b] - logT[a]) / (b - a)) : T[i - L];
        baseQ[i] = W ? Math.exp((logQ[b] - logQ[a]) / (b - a)) : Q[i - L];
`, `      const sT = new Float64Array(n + 1), sQ = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) { const ok = T[i] > 0 && Q[i] > 0; sT[i + 1] = sT[i] + (ok ? i * Math.log(T[i]) : 0); sQ[i + 1] = sQ[i] + (ok ? i * Math.log(Q[i]) : 0); }
      const triSum = (P1, P2, c, s1, s2) => (S - c) * (P1[c + 1] - P1[s1]) + (P2[c + 1] - P2[s1]) + (S + c) * (P1[s2 + 1] - P1[c + 1]) - (P2[s2 + 1] - P2[c + 1]);
      for (let i = L + S; i < n; i++) {
        const c = i - L, s1 = c - S + 1, s2 = c + S - 1;   // the centre of the start and its first and last day
        if (!(T[i] > 0 && Q[i] > 0) || priced[s2 + 1] - priced[s1] !== s2 - s1 + 1) continue;
        baseT[i] = Math.exp(triSum(logT, sT, c, s1, s2) / (S * S));
        baseQ[i] = Math.exp(triSum(logQ, sQ, c, s1, s2) / (S * S));
`, 'the lead loop');
  // The SOXL-vs-SOXX lead: the one close LD back becomes the same triangle, with its own spread setting.
  t = once(t, `tip: "How many trading days back SOXL's growth is compared with SOXX's.\\n380 is about 18 months.", text: "The lead is SOXL's growth against SOXX's over the last {} trading days."`,
    `tip: "How many trading days back SOXL's start price counts most.\\n380 is about 18 months.", text: "The lead is SOXL's growth against SOXX's from a start centred {} trading days back."`, 'the SOXL lookback setting');
  t = once(t, `, 675, 700, 725, 750] },
`, `, 675, 700, 725, 750] },
    { id: "soxlStartSpreadPct", label: "SOXL start spread (± % of the lookback)", tip: "Spreads SOXL's and SOXX's start prices over past closes.\\nThe close at the lead lookback counts most. Weight falls in a straight line to 0 this far either side.", text: "Spread SOXL's start over ±{} of its lookback.", unit: "%", when: { soxlWhen: "lead" }, default: 25, options:
      Array.from({ length: 100 }, (_, k) => 1 + k) },
`, 'the SOXL lookback options');
  t = once(t, `    const soxlLead = new Float64Array(n).fill(NaN), soxlBase = new Float64Array(n).fill(NaN);   // soxlBase: the SOXL price at a lead of 0% today
    if (data.soxl && data.soxx) {
      let on = false;
      for (let i = LD; i <= p.endIdx; i++) {
        const s0 = data.soxl[i - LD], x0 = data.soxx[i - LD];
        if (!(s0 > 0 && x0 > 0 && data.soxl[i] > 0 && data.soxx[i] > 0) || dates[i - LD] < SOXL_FROM) continue;
`, `    const SS = Math.max(1, Math.min(LD, Math.round(LD * (p.soxlStartSpreadPct == null ? 25 : +p.soxlStartSpreadPct) / 100)));   // the SOXL start triangle's half-width in days
    const soxlLead = new Float64Array(n).fill(NaN), soxlBase = new Float64Array(n).fill(NaN);   // soxlBase: the SOXL price at a lead of 0% today
    if (data.soxl && data.soxx) {
      // Each fund's start price: the triangle-weighted geometric mean of its closes LD ± SS days back, as the TQQQ lead's; every day of it priced and on or after SOXL_FROM.
      const lS = new Float64Array(n + 1), lX = new Float64Array(n + 1), sS = new Float64Array(n + 1), sX = new Float64Array(n + 1), pSX = new Int32Array(n + 1);
      for (let i = 0; i < n; i++) { const ok = data.soxl[i] > 0 && data.soxx[i] > 0 && dates[i] >= SOXL_FROM, a = ok ? Math.log(data.soxl[i]) : 0, b = ok ? Math.log(data.soxx[i]) : 0; lS[i + 1] = lS[i] + a; lX[i + 1] = lX[i] + b; sS[i + 1] = sS[i] + i * a; sX[i + 1] = sX[i] + i * b; pSX[i + 1] = pSX[i] + (ok ? 1 : 0); }
      const triSumSx = (P1, P2, c, s1, s2) => (SS - c) * (P1[c + 1] - P1[s1]) + (P2[c + 1] - P2[s1]) + (SS + c) * (P1[s2 + 1] - P1[c + 1]) - (P2[s2 + 1] - P2[c + 1]);
      let on = false;
      for (let i = LD + SS; i <= p.endIdx; i++) {
        const c = i - LD, s1 = c - SS + 1, s2 = c + SS - 1;
        if (!(data.soxl[i] > 0 && data.soxx[i] > 0) || pSX[s2 + 1] - pSX[s1] !== s2 - s1 + 1) continue;
        const s0 = Math.exp(triSumSx(lS, sS, c, s1, s2) / (SS * SS)), x0 = Math.exp(triSumSx(lX, sX, c, s1, s2) / (SS * SS));
`, 'the SOXL lead loop');
  return t;
}
// Defaults: the lead settings fitted to 2010-2025 on this measure ($100K lump
// sum, research/lead-basis/fit.cjs --kernel tri: the SOXL lead first with the
// TQQQ lead at #52's words, then the TQQQ lead with that SOXL lead fixed, eight
// starts), the rest #52's. Both leads chose a quarter spread with 10% to 100%
// offered. A second SOXL pass against the new TQQQ settings found 0.9 points
// more with a zero-width band (SOXL in and out at the same 49.7% lead) and was
// not taken: the band exists to keep a hovering lead from switching every few
// days. The fit's floor (56.8%) sits above its deep buy (32.5%): sold under the
// floor, it buys back either far lower or once the lead is back over 92.5%.
CODE[54] = withDefaults(withSpreadStart(CODE[52]), { name: "SOXL, TQQQ, QQQ - spread start", defaults: {
  lookbackDays: 600, startSpreadPct: 25, topLead: 97.1, backLead: 78.7, floorLead: 56.8, reentryLead: 92.5, deepLead: 32.5,
  soxlLeadDays: 500, soxlStartSpreadPct: 25, soxlLeadEnter: 27.4, soxlLeadExit: 33.9 } });

// Big days in #48, #49, #50 and #53 (the user, 2026-11-11: "Lets integrate both, if its cash and
// fell or rose do the buy or sell and sell and buy on another day and continue strategy", after
// the study of TQQQ's one-day moves, scratchpad spike/):
//   - a rise of 15% or more in a day: a fund the rules hold is sold at that close;
//   - a fall of 15% or more while the rules hold cash: the fund is bought at that close.
// Either lasts one day. At the next close the rules' own choice is held again, so the sale is
// bought back and the buy is sold, each a trade of its own day.
// 15% is the user's level. TQQQ moved that much on 9 days each way since 2010; it fell the day
// after 7 of the 9 rises (five in March 2020, all down) and rose the day after 7 of the 9 falls.
// Lump sum, Q1 2010 to Q4 2025: #48 88.0% a year to 99.4%, #49 114.7% to 120.2%, #50 139.6% to
// 144.9%, #53 176.0% to 182.9% with the rise rule alone. In #53 the fall rule cost three points
// (179.8% with both), so it ships Off there. On the reconstructed prices before 2010 neither rule
// adds anything: after 66 rises of 15% or more TQQQ fell the next day 37 times, and from 1953
// to 2025 the four make 24.1%, 28.3%, 26.4% and 45.5% a year against 24.5%, 28.8%, 25.7% and
// 44.6% (the fall rule alone loses in all four there, the rise rule alone gains in all four).
// A rise of 8.5% to 10% fits 2010-2025 better (12 to 21 points) and is left to the dropdown: all
// of that came from March 2020, the same search on wrong days found as much without it, and it
// cost 6 to 57 points of 2026.
//
// Each entry is its own finished text with these additions, made at load after #52 and #54 are
// built from #50, so those two stay as they were:
//   - the two settings and a column;
//   - bigDay, run on the holding the rules and the Monday rule settled on, so neither rule's own
//     state sees it;
//   - the trade's note, on its day and on the day back;
//   - a chart panel of its own, since 2026-11-11 (the user: "also want it for big drops"; until
//     then the trades were marked in the price panel and the rule had no line): TQQQ's move
//     from the prior close against the levels that are on, each with its price for the day;
//   - on the dashboard a Big days card, and today's call on a day the rule acted.
// Every insertion point must appear exactly once in the text, as in withTurnaroundMonday.
// The parts of the rule the bare entry (bareStrategy, below) runs too, so both read the same text.
// The levels a setting offers, as source: Off, then 5% to 60% in halves.
const BIG_DAY_OPTIONS_SRC = '[{ value: 0, label: "Off" }].concat(Array.from({ length: 111 }, (_, k) => +(5 + 0.5 * k).toFixed(1)))';
// The rule: bigDay(i, want) gives the holding at close i from the one the other rules want.
// spec.long (source) says whether `want` is a fund the rise rule sells; spec.fund (source) is the
// fund the fall rule buys.
const bigDaySetupSnippet = (spec) => `    // Big days (the Big days settings), on TQQQ's move from the prior close. After a rise of
    // bigUp% or more a fund the rules hold is sold at that close; after a fall of bigDown% or
    // more, while the rules hold cash, the fund is bought. Either lasts one day: the next
    // close holds the rules' own choice again.
    const bigUp = +p.bigRise || 0, bigDown = +p.bigDrop || 0;
    const bigMoveAt = (i) => i > 0 && data.tqqq[i - 1] > 0 && data.tqqq[i] > 0 ? (data.tqqq[i] / data.tqqq[i - 1] - 1) * 100 : null;
    let bigWhy = "", bigAt = -1, bigWas = "", bigBought = false;   // bigWhy: the rule acted at this close; bigAt, bigWas: its last day and TQQQ's move then
    const bigDay = (i, want) => {
      const m = bigMoveAt(i);
      bigWhy = ""; bigBought = false;
      if (m === null) return want;
      const sells = bigUp > 0 && m >= bigUp && (${spec.long}), buys = bigDown > 0 && -m >= bigDown && want === "cash";
      if (!sells && !buys) return want;
      bigAt = i; bigWas = (m >= 0 ? "+" : "−") + Math.abs(m).toFixed(1) + "%"; bigBought = buys;
      bigWhy = sells ? "TQQQ rose " + m.toFixed(1) + "% today (" + bigUp + "% or more): out until the next close"
        : "TQQQ fell " + (-m).toFixed(1) + "% today (" + bigDown + "% or more): in " + String(${spec.fund}).toUpperCase() + " until the next close";
      return sells ? "cash" : ${spec.fund};
    };
    // The day after: a trade then is the way back to the rules' own choice.
    const bigAfter = (i) => (bigAt === i - 1 && !bigWhy ? "the day after TQQQ's " + bigWas + " day" : "");
    // Its chart panel: TQQQ's move from the prior close against the levels that are on. Its
    // trades, the day and the day back, are marked there; another rule's (t) in its own.
    const BIG_PANEL = "Big days";
    const bigPanel = (i, t) => (bigWhy || bigAfter(i) ? BIG_PANEL : t);
    // A day's chart row for that panel. Each level is a price too, fixed for the day: the prior close moved by the level.
    const bigChartRow = (i) => {
      const prior = i > 0 && data.tqqq[i - 1] > 0 ? data.tqqq[i - 1] : null;
      return {
        bigMove: bigMoveAt(i), bigClose: data.tqqq[i] > 0 ? data.tqqq[i] : null,
        bigRiseLine: bigUp > 0 ? bigUp : null, bigRisePx: bigUp > 0 && prior ? prior * (1 + bigUp / 100) : null,
        bigDropLine: bigDown > 0 ? -bigDown : null, bigDropPx: bigDown > 0 && prior ? prior * (1 - bigDown / 100) : null
      };
    };
`;
function withBigDay(base, spec) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withBigDay(${spec.name}): ${what} must appear exactly once in the text`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const options = BIG_DAY_OPTIONS_SRC;
  const params = `    { section: "Big days", switch: true },
    { id: "bigRise", label: "Sell for a day after a rise of (%)", tip: "After TQQQ rises this much in a day, the fund held is sold at that close.\\nThe rules' choice is bought back at the next close.", text: "After TQQQ rises {} or more in a day, sell and buy back at the next close.", unit: "%", default: ${spec.rise}, options:
      ${options} },
    { id: "bigDrop", label: "In cash, buy for a day after a fall of (%)", tip: "Only while the rules hold cash.\\nAfter TQQQ falls this much in a day, ${spec.fundText} is bought at that close.\\nIt is sold at the next close.", text: "In cash, buy ${spec.fundText} after ${spec.fundText === "TQQQ" ? "it" : "TQQQ"} falls {} or more in a day, and sell at the next close.", unit: "%", default: ${spec.drop}, options:
      ${options} },
`;
  const setup = bigDaySetupSnippet(spec);
  // The panel's lines, placed before credit stress, which has never traded since 2010 (panels stack from the most trades to the fewest).
  const chartLines = `    // Big days on the chart: a panel of its own while a level is on.
    if (res.lines && ((+p.bigRise || 0) > 0 || (+p.bigDrop || 0) > 0)) {
      const big = [{ key: "bigMove", label: "TQQQ close vs prior close", unit: "%", group: "Big days", priceKey: "bigClose" }];
      if ((+p.bigRise || 0) > 0) big.push({ key: "bigRiseLine", label: "Sell for a day", unit: "%", group: "Big days", priceKey: "bigRisePx" });
      if ((+p.bigDrop || 0) > 0) big.push({ key: "bigDropLine", label: "In cash, buy for a day", unit: "%", group: "Big days", priceKey: "bigDropPx" });
      const at = res.lines.findIndex(l => l.group === "Credit stress (NFCI)");
      res.lines = at < 0 ? res.lines.concat(big) : res.lines.slice(0, at).concat(big, res.lines.slice(at));
    }
`;
  const dashboard = `    // Big days on the dashboard: its card, and today's call on a day the rule acted.
    if (res.signals && ((+p.bigRise || 0) > 0 || (+p.bigDrop || 0) > 0)) {
      const up = +p.bigRise || 0, down = +p.bigDrop || 0, e = p.endIdx, row = res.log[res.log.length - 1] || {};
      const move = e > 0 && data.tqqq[e - 1] > 0 && data.tqqq[e] > 0 ? (data.tqqq[e] / data.tqqq[e - 1] - 1) * 100 : null;
      const acted = !!row.bigDay, inFund = row.held !== "CASH";
      res.signals.cards = (res.signals.cards || []).concat([{ label: "Big days", icon: "activity", tone: acted ? (inFund ? "good" : "bad") : "",
        value: acted ? (inFund ? "In for a day" : "Out for a day") : "Waiting",
        sub: "TQQQ " + (move === null ? "n/a" : (move >= 0 ? "+" : "−") + Math.abs(move).toFixed(1) + "%") + " today; "
          + [up > 0 ? "sells for a day at +" + up + "%" : "", down > 0 ? "in cash, buys for a day at −" + down + "%" : ""].filter(Boolean).join(", "),
        tip: "After a one-day rise this large, the fund held is sold until the next close.\\nAfter a fall this large, while the rules hold cash, the fund is bought until the next close." }]);
      if (acted && res.signals.decision) {
        const d = res.signals.decision;
        res.signals.decision = Object.assign({}, d, { action: inFund ? "Hold " + row.held + " until the next close" : "Cash until the next close", note: row.note || d.note, tone: inFund ? "good" : "bad",
          reasons: (d.reasons || []).concat([{ name: "Big days", val: "TQQQ " + row.bigDay, tag: (inFund ? "in" : "out") + " · one day", lean: inFund ? "buy" : "cash" }]) });
      }
    }
`;
  let t = once(base, '    { section: "Execution & costs" },\n', params + '    { section: "Execution & costs" },\n', 'the costs section');
  t = once(t, '  columns: [\n', '  columns: [\n    { key: "bigDay", label: "Big day", tip: "TQQQ\'s move on a day the Big days rule sold or bought for one day. Blank on other days." },\n', 'the columns list');
  t = once(t, '    for (let i = p.startIdx; i <= p.endIdx; i++) {', setup + '    for (let i = p.startIdx; i <= p.endIdx; i++) {', 'the main loop');
  t = once(t, '        log.push({\n', '        log.push({\n          bigDay: bigWhy ? bigWas : null,\n          ...bigChartRow(i),\n', 'the log row');
  // A row's panel when the rule acted or is on its way back: after the Monday rule's, before the entry's own (which names the same panel when it traded).
  t = once(t, '          ...(tmWhy ? { firedBy: tmPanel(null) } : {}),\n', '          ...(tmWhy ? { firedBy: tmPanel(null) } : {}),\n          ...(bigWhy || bigAfter(i) ? { firedBy: BIG_PANEL } : {}),\n', 'the Monday rule\'s panel');
  for (const [find, repl, what] of spec.hooks) t = once(t, find, repl, what);
  if (!t.endsWith('    return res;\n  }\n}')) throw new Error(`withBigDay(${spec.name}): the text must end with its dashboard`);
  return t.slice(0, -'    return res;\n  }\n}'.length) + chartLines + dashboard + '    return res;\n  }\n}';
}
// The stretch engines (#50, #53): the holding, the trade's panel and its reason.
const BIG_DAY_STRETCH = { fund: '"tqqq"', fundText: 'TQQQ', long: 'want === "tqqq" || want === "soxl"' };
const BIG_DAY_REASON = ['const reason = (i, w) => ', 'const reason = (i, w) => bigWhy ? bigWhy : (bigAfter(i) ? bigAfter(i) + "; " : "") + ownReason(i, w);\n    const ownReason = (i, w) => ', 'the trade reason'];
CODE[48] = withBigDay(CODE[48], { name: "NFCI veto + Turnaround Monday", rise: 15, drop: 15, fund: 'p.asset', fundText: 'the fund', long: 'want === p.asset', hooks: [
  ['        want = tmHold(i, want);\n', '        want = tmHold(i, want);\n        want = bigDay(i, want);\n', 'the holding decision'],
  ['            fired = tmPanel(vetoMoved && (vetoOn || !nfAbove) ? CREDIT : null);\n', '            fired = tmPanel(vetoMoved && (vetoOn || !nfAbove) ? CREDIT : null);\n            if (bigWhy) note = bigWhy; else if (bigAfter(i)) note = bigAfter(i) + "; " + note;\n            fired = bigPanel(i, fired);\n', 'the trade panel'] ] });
CODE[49] = withBigDay(CODE[49], { name: "Buy-back + Turnaround Monday", rise: 15, drop: 15, fund: 'p.asset', fundText: 'the fund', long: 'want === p.asset', hooks: [
  ['        if (tmWhy && !why) why = tmWhy;\n', '        if (tmWhy && !why) why = tmWhy;\n        want = bigDay(i, want);\n        if (bigBought) _frac = 1;   // the whole account, as a Monday trade\n        if (bigWhy) { why = bigWhy; sliceNote = ""; }   // a slice bought into a fund already held (a Monday trade, a big-day buy) left its note waiting for the next trade\n        else if (bigAfter(i)) why = bigAfter(i) + (why ? "; " + why : "");\n', 'the holding decision'] ] });
CODE[50] = withBigDay(CODE[50], { name: "TQQQ vs QQQ + Turnaround Monday", rise: 15, drop: 15, ...BIG_DAY_STRETCH, hooks: [
  ['      const want = tmHold(i, capSq(i, wantNow(i)));\n', '      const want = bigDay(i, tmHold(i, capSq(i, wantNow(i))));\n', 'the holding decision'],
  ['      const trigger = tmPanel(triggerAt(i));\n', '      const trigger = bigPanel(i, tmPanel(triggerAt(i)));\n', 'the trade panel'],
  BIG_DAY_REASON ] });
CODE[53] = withBigDay(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", rise: 15, drop: 0, ...BIG_DAY_STRETCH, hooks: [
  ['      if (soxlOn) want = "soxl";\n', '      if (soxlOn) want = "soxl";\n      want = bigDay(i, want);\n', 'the holding decision'],
  ['      const trigger = soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i));\n', '      const trigger = bigPanel(i, soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i)));\n', 'the trade panel'],
  BIG_DAY_REASON ] });

// Whether the US stock market trades on a date ("YYYY-MM-DD"): a weekday that is not one of the
// exchange's holidays as they stand (Juneteenth from 2022). A holiday on a Sunday closes the
// Monday after; one on a Saturday closes the Friday before, New Year's Day excepted. Meant for
// the days after the data's last row: the data itself says which earlier days traded, unscheduled
// closures included. A real function so there is one readable copy; a strategy embeds its source
// (MARKET_DAY_SNIPPET), since the sandbox evals each strategy in isolation.
function usMarketDay(ymd) {
  const date = new Date(ymd + "T00:00:00Z"), weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  const y = date.getUTCFullYear(), m = date.getUTCMonth() + 1, day = date.getUTCDate();
  // A holiday with a fixed date: on a Sunday it closes the Monday, on a Saturday the Friday (when fridayToo).
  const fixed = (month, dayOfMonth, fridayToo) => {
    const falls = new Date(Date.UTC(y, month - 1, dayOfMonth)).getUTCDay();
    return m === month && day === (falls === 0 ? dayOfMonth + 1 : falls === 6 && fridayToo ? dayOfMonth - 1 : dayOfMonth);
  };
  const nth = (k, dow) => weekday === dow && day > 7 * (k - 1) && day <= 7 * k;   // the k-th such weekday of the month
  if (fixed(1, 1, false) || fixed(7, 4, true) || fixed(12, 25, true) || (y >= 2022 && fixed(6, 19, true))) return false;   // New Year's Day, Independence Day, Christmas, Juneteenth
  if ((m === 1 && nth(3, 1)) || (m === 2 && nth(3, 1)) || (m === 9 && nth(1, 1)) || (m === 11 && nth(4, 4))) return false;   // Martin Luther King Jr. Day, Washington's Birthday, Labor Day, Thanksgiving
  if (m === 5 && weekday === 1 && day > 24) return false;   // Memorial Day, the last Monday of May
  // Good Friday, two days before Easter Sunday (the Gregorian computus, Meeus's form).
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, q = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = Date.UTC(y, Math.floor((h + l - 7 * q + 114) / 31) - 1, (h + l - 7 * q + 114) % 31 + 1);
  const goodFriday = new Date(easter - 2 * 86400000);
  return !(goodFriday.getUTCMonth() + 1 === m && goodFriday.getUTCDate() === day);
}
const MARKET_DAY_SNIPPET = `    ${usMarketDay.toString().replace(/\n/g, '\n    ')}`;

// Month-end dip in #53 (the user, 2026-11-11: "Let's only integrate month-end strategy into fit
// strategy", after that day's search for calendar rules, scratchpad hidden/):
//   - at the close of the 5th to last trading day of a month, with TQQQ 30% to under 50% below
//     its highest close of the last 252 trading days, a window opens;
//   - while it is open and the rules hold cash, TQQQ is held;
//   - at the close of the next month's first trading day the rules' own choice is held again.
// On TQQQ alone the window made 6.1% a trade on 64 trades since 1985 (77% of them up; 7.6% on 19
// since 2010, 5.5% on 45 in 1985-2009) against 2% to 3% for the same hold started on any day at
// that depth, and nothing with the month end moved six days or more either way. On 1953-1984 it
// made 0.7% a trade on 67: the bounce sat about three days later then. Deeper than 50% the trade
// lost over 20 points a year in 1998-2009 in the first-page strategies, hence the band's far edge;
// from 28% to 35% the near edge gives the same result, at 25% most of it is gone.
// Lump sum, Q1 2010 to Q4 2025: #53 182.9% a year to 192.9% with the same 45.7% drawdown (2010-17
// 104% to 108%, 2018-25 293% to 311%), from six trades, all up, 10.0% on average: four bought
// (August 2011, January to March 2022) and two kept when the rules sold inside an open window
// (August 2015, November 2018). 2026 to 10 November: no trade, 384% either way. From 1953 to 2025
// 45.5% a year to 48.0%; 1985-2009 60.4% to 63.4%. Nearby on 2010-2025: the 4th to last day
// 189.8%, the 6th 186.8%, sold on day 2 191.8%; near edge 28% or 35% 192.9%, 25% 183.9%; far edge
// 45% 192.9%, 60% 190.7%, none 188.0% with a 54.1% drawdown (scratchpad monthend/numbers.cjs).
//
// The entry is its own finished text with these additions, made at load after withBigDay:
//   - the four settings and a column;
//   - at the top of run(), `dip`: the closes the window is open at, read from the dates and prices
//     alone (so a start inside a window holds what the running strategy held), with the market
//     calendar for the days of the data's last month still to come;
//   - monthEndDip, run on the holding the rules and the Monday rule settled on and before Big
//     days, so a rise that sells for a day sells this TQQQ too;
//   - the trade's note, and a "keep" row when the rules sell TQQQ inside an open window;
//   - a chart panel of its own: TQQQ against its 1-year high, in %, with the band's two edges
//     and the prices they sit at; the rule's trades are marked there;
//   - on the dashboard a Month-end dip card, and today's call while its trade is open.
// Every insertion point must appear exactly once in the text, as in withTurnaroundMonday. The
// text must be a stretch engine with the Monday and Big days rules in (it reads held, tmKept,
// PRICE, ownReason and bigAfter).
// The parts of the rule the bare entry (bareStrategy, below) runs too, so both read the same text.
// Its four settings, with the entry's defaults (spec), what the selling day's tip says, and the
// buying day's sentence ("In cash, ..." where other rules hold the money the rest of the time).
const monthEndDipParamsSnippet = (spec, sellTip, buyText = "In cash, buy TQQQ at the close of the {} trading day of a month.") => `    { id: "dipDay", label: "Buy on trading day (from the month's end)", tip: "Counted back from the month's last trading day. Off turns the rule off.", text: "${buyText}", default: ${spec.day}, options:
      [{ value: 0, label: "Off" }, { value: 1, label: "last" }].concat(Array.from({ length: 9 }, (_, k) => ({ value: k + 2, label: (k + 2) + (k === 0 ? "nd" : k === 1 ? "rd" : "th") + " to last" }))) },
    { id: "dipUnder", label: "Under the 1-year high by at least (%)", tip: "How far TQQQ is under its highest close of the past year.\\nChecked at the buying close.", text: "Only when TQQQ is at least {} under its 1-year high.", unit: "%", default: ${spec.under}, options:
      Array.from({ length: 121 }, (_, k) => +(0.5 * k).toFixed(1)) },
    { id: "dipUnderMax", label: "But less than (%)", tip: "At this depth or deeper, the rule stays out.", text: "Not when it is {} or more under it.", unit: "%", default: ${spec.underMax}, options:
      Array.from({ length: 161 }, (_, k) => +(20 + 0.5 * k).toFixed(1)) },
    { id: "dipSellDay", label: "Sell on trading day (of the next month)", tip: "${sellTip}", text: "Sell at the close of trading day {} of the next month.", default: ${spec.sellDay}, options:
      [1, 2, 3, 4, 5] },
`;
// `dip`: the closes the window is open at, with what a trade's note and the dashboard say of it.
const MONTH_END_WINDOWS_SNIPPET = `    // Month-end dip (the Month-end dip settings): the closes its window is open at, read from the
    // dates and prices alone. A window opens at the close of the dipDay-th to last trading day of a
    // month when TQQQ is dipUnder% to under dipUnderMax% below its highest close of the last 252
    // trading days, and closes at the close of trading day dipSellDay of the next month. The data
    // says which days traded; past its last row the market calendar does.
${MARKET_DAY_SNIPPET}
    const dip = (function () {
      const dates = data.dates, n = dates.length, T = data.tqqq;
      const day = Math.round(+p.dipDay || 0), under = p.dipUnder == null ? 30 : +p.dipUnder, underMax = p.dipUnderMax == null ? 50 : +p.dipUnderMax;
      const sellDay = Math.max(1, Math.round(+p.dipSellDay || 1));
      const open = new Uint8Array(n), since = new Int32Array(n).fill(-1);   // open[i]: the window is open at close i; since[i]: the close it opened at
      const monthOf = (i) => dates[i].slice(0, 7);
      // The k-th market day after a date, by the calendar.
      const marketDayAfter = (ymd, k) => {
        const d = new Date(ymd + "T00:00:00Z"); let s = ymd;
        while (k > 0) { d.setUTCDate(d.getUTCDate() + 1); s = d.toISOString().slice(0, 10); if (usMarketDay(s)) k--; }
        return s;
      };
      // Trading days of the data's last month still to come after its last row.
      let ahead = 0;
      for (let s = marketDayAfter(dates[n - 1], 1); s.slice(0, 7) === monthOf(n - 1); s = marketDayAfter(s, 1)) ahead++;
      // How far TQQQ's close sits under its highest close of the last 252 trading days, in %.
      const underHigh = (i) => { let high = 0; for (let q = Math.max(0, i - 251); q <= i; q++) if (T[q] > high) high = T[q]; return high > 0 ? (1 - T[i] / high) * 100 : NaN; };
      // The data's rows [first, last] of the month holding row i.
      const rowsOfMonth = (i) => {
        let first = i, last = i;
        while (first > 0 && monthOf(first - 1) === monthOf(i)) first--;
        while (last + 1 < n && monthOf(last + 1) === monthOf(i)) last++;
        return [first, last];
      };
      // The row a month's window would open at, from the month's last row in the data: past the data's end while that day is still to come.
      const entryRow = (last) => last + (last === n - 1 ? ahead : 0) - (day - 1);
      // The date of a row, or by the calendar when the row lies past the data's end.
      const dateOfRow = (row) => (row <= n - 1 ? dates[row] : marketDayAfter(dates[n - 1], row - (n - 1)));
      if (day > 0) {
        let [first, last] = rowsOfMonth(Math.max(0, p.startIdx - 45));   // far enough back for a window open at the start
        while (first <= p.endIdx) {
          const at = entryRow(last);
          if (at >= first && at <= last) {
            const u = underHigh(at);
            if (u >= under && u < underMax) for (let i = at; i < last + sellDay && i < n; i++) { open[i] = 1; since[i] = at; }
          }
          if (last + 1 >= n) break;
          [first, last] = rowsOfMonth(last + 1);
        }
      }
      const dayName = day === 1 ? "last" : day + (day === 2 ? "nd" : day === 3 ? "rd" : "th") + " to last";
      const sellName = sellDay === 1 ? "the next month's first trading day" : "trading day " + sellDay + " of the next month";
      // The day a window opened at row \`at\` is sold: trading day sellDay of the next month.
      const sellDate = (at) => { const last = rowsOfMonth(at)[1]; return dateOfRow(last + (last === n - 1 ? ahead : 0) + sellDay); };
      // What a trade's note says of the window open at close i.
      const windowWhy = (i) => {
        const at = since[i], u = underHigh(at).toFixed(0);
        return (at === i ? "TQQQ is " + u + "% under its 1-year high on the " + dayName + " trading day of the month"
          : "TQQQ was " + u + "% under its 1-year high on " + dates[at] + ", the " + dayName + " trading day of the month") + "; held until the close of " + sellDate(at);
      };
      const exitWhy = "Month-end dip exit, " + (sellDay === 1 ? "the month's first trading day" : "trading day " + sellDay + " of the month");
      // For the dashboard at close e: the open window and its selling day, or the next close the rule looks at and the prices that buy there.
      const status = (e) => {
        if (open[e]) return { open: true, since: dates[since[e]], sells: sellDate(since[e]) };
        const last = rowsOfMonth(e)[1], at = entryRow(last);
        let next;
        if (at > e) next = dateOfRow(at);   // still to come this month
        else if (last + 1 < n) next = dateOfRow(entryRow(rowsOfMonth(last + 1)[1]));   // the next month has rows in the data
        else {   // the next month lies wholly past the data: its market days by the calendar
          const days = [];
          for (let s = marketDayAfter(dates[n - 1], ahead + 1), month = s.slice(0, 7); s.slice(0, 7) === month; s = marketDayAfter(s, 1)) days.push(s);
          next = days[Math.max(0, days.length - day)];
        }
        const now = underHigh(e), high = T[e] / (1 - now / 100);
        return { open: false, next, now, fromPx: high * (1 - underMax / 100), toPx: high * (1 - under / 100) };
      };
      return { day, under, underMax, sellDay, open, since, dayName, sellName, underHigh, windowWhy, exitWhy, status };
    })();
`;
// A log row's fields for the rule's chart panel, and the panel's lines (`own`).
const MONTH_END_CHART_ROW_SNIPPET = `    // A day's chart row for that panel. Each edge is a price too: the 1-year high less the edge.
    const dipChartRow = (i) => {
      if (!(dip.day > 0)) return {};
      const u = dip.underHigh(i), high = u === u ? data.tqqq[i] / (1 - u / 100) : null, far = dip.underMax < 100;
      return {
        dipUnderLine: u === u ? -u : null,
        dipFromLine: -dip.under, dipFromPx: high ? high * (1 - dip.under / 100) : null,
        dipToLine: far ? -dip.underMax : null, dipToPx: far && high ? high * (1 - dip.underMax / 100) : null
      };
    };
`;
const MONTH_END_LINES_SNIPPET = `      const own = [{ key: "dipUnderLine", label: "TQQQ vs 1-year high", unit: "%", group: "Month-end dip", priceKey: "assetPrice" },
        { key: "dipFromLine", label: "Buys from", unit: "%", group: "Month-end dip", priceKey: "dipFromPx" }];
      if (dip.underMax < 100) own.push({ key: "dipToLine", label: "Buys down to", unit: "%", group: "Month-end dip", priceKey: "dipToPx" });
`;
function withMonthEndDip(base, spec) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withMonthEndDip(${spec.name}): ${what} must appear exactly once in the text`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const params = `    { section: "Month-end dip", switch: true, tip: "Trades the idle cash at the turn of the month.\\nBuys TQQQ near a month's end when it is well under its 1-year high, and sells early the next month." },
${monthEndDipParamsSnippet(spec, "The trade is sold at this trading day's close.\\nIf the rules want a fund before then, it is bought as usual.")}`;
  const windows = MONTH_END_WINDOWS_SNIPPET;
  const setup = `    // Month-end dip at this close (the windows are \`dip\`, at the top of run): while a window is
    // open and the rules hold cash, TQQQ is held. Run before Big days, so a rise that sells for a
    // day sells this TQQQ too.
    let dipWhy = "", dipOut = false, dipOn = false, dipLeft = false, dipKept = false, dipKeptWhy = "";   // dipWhy: the rule's reason for a trade at this close; dipOut: its window closed; dipOn: it wants TQQQ; dipLeft: a fund is sold for it; dipKept: it held a sale off
    const monthEndDip = (i, want) => {
      const was = dipOn, open = dip.open[i] === 1;
      dipWhy = ""; dipOut = false; dipLeft = false; dipKept = false;
      dipOn = open && want === "cash";
      if (dipOn) {
        if (held !== "tqqq") { dipWhy = "Month-end dip, " + dip.windowWhy(i); dipLeft = held !== "cash"; }
        else if (!was) { dipKept = true; dipKeptWhy = "Kept TQQQ: the rules sold, but the month-end window is open (" + dip.windowWhy(i) + ")"; }
        return "tqqq";
      }
      if (was && !open && want === "cash") { dipOut = true; dipWhy = dip.exitWhy; }   // the window closed with the rules still in cash: sold at this close
      if (was && tmKept) tmWhy = (open ? "Turnaround Monday takes over the month-end trade: " : "Kept TQQQ: the month-end trade ended, but ") + tmSigName + " closed a Monday under " + tmLevelName(tmLow, i - 1, "low");
      return want;
    };
    // Its chart panel: TQQQ against its 1-year high, in % (0 at the high), with the band's two
    // edges. Its trades are marked there; another rule's (t) in its own.
    const DIP_PANEL = "Month-end dip";
    const dipPanel = (t) => (dipWhy ? DIP_PANEL : t);
${MONTH_END_CHART_ROW_SNIPPET}`;
  // The panel's lines, placed before credit stress like the Big days panel (after it: withBigDay ran first).
  const chartLines = `    // Month-end dip on the chart: a panel of its own while the rule is on.
    if (res.lines && dip.day > 0) {
${MONTH_END_LINES_SNIPPET}      const at = res.lines.findIndex(l => l.group === "Credit stress (NFCI)");
      res.lines = at < 0 ? res.lines.concat(own) : res.lines.slice(0, at).concat(own, res.lines.slice(at));
    }
`;
  const dashboard = `    // Month-end dip on the dashboard: its card, and today's call while its trade is open.
    if (res.signals && dip.day > 0) {
      const row = res.log[res.log.length - 1] || {}, s = dip.status(p.endIdx), inTrade = s.open && !!row.dipTrade && row.held === "TQQQ";
      const band = dip.under + "% to " + dip.underMax + "% under its 1-year high";
      res.signals.cards = (res.signals.cards || []).concat([{ label: "Month-end dip", icon: "clock", tone: inTrade ? "good" : "",
        value: inTrade ? "In a trade" : s.open ? "Window open" : "Waiting",
        sub: inTrade ? "TQQQ since " + row.dipTrade + ", sells at the close of " + s.sells
          : s.open ? "until the close of " + s.sells + "; " + (row.held === "CASH" ? "TQQQ is bought at the next close" : row.held + " is held already")
          : "next check " + s.next + ": in cash, buys TQQQ at " + (dip.underMax < 100 ? s.fromPx.toFixed(2) + " to " + s.toPx.toFixed(2) : s.toPx.toFixed(2) + " or less") + "; now " + (s.now === s.now ? s.now.toFixed(0) + "% under its high" : "n/a"),
        tip: "Trades the idle cash at the turn of the month.\\nBuys TQQQ at the close of the " + dip.dayName + " trading day of a month when it is " + band + ".\\nSells at the close of " + dip.sellName + "." }]);
      if (inTrade && res.signals.decision) {
        const d = res.signals.decision;
        res.signals.decision = { action: "Hold TQQQ", note: "Month-end dip trade since " + row.dipTrade + ", sold at the close of " + s.sells + "; the rules themselves are in cash", tone: "good",
          reasons: (d.reasons || []).concat([{ name: "Month-end dip", val: "open since " + row.dipTrade, tag: "in · TQQQ", lean: "buy" }]) };
      }
    }
`;
  let t = once(base, '    { section: "Execution & costs" },\n', params + '    { section: "Execution & costs" },\n', 'the costs section');
  t = once(t, '  columns: [\n', '  columns: [\n    { key: "dipTrade", label: "Month-end trade", tip: "The day the open Month-end dip window opened, while the rule holds TQQQ. Blank otherwise." },\n', 'the columns list');
  t = once(t, runHeadOf(t), runHeadOf(t) + windows, 'the run method');
  t = once(t, '    for (let i = p.startIdx; i <= p.endIdx; i++) {', setup + '    for (let i = p.startIdx; i <= p.endIdx; i++) {', 'the main loop');
  t = once(t, '          bigDay: bigWhy ? bigWas : null,\n', '          bigDay: bigWhy ? bigWas : null,\n          dipTrade: dipOn ? dates[dip.since[i]] : null,\n          ...dipChartRow(i),\n', 'the log row');
  t = once(t, '          ...(tmWhy ? { firedBy: tmPanel(null) } : {}),\n', '          ...(tmWhy ? { firedBy: tmPanel(null) } : {}),\n          ...(dipKept ? { firedBy: DIP_PANEL } : {}),\n', 'the kept sale\'s panel');
  t = once(t, '      if (tmKept) { if (action === "hold") action = "keep"; note = note ? note + "; " + tmWhy : tmWhy; }   // a sale the Monday trade held off\n',
    '      if (tmKept) { if (action === "hold") action = "keep"; note = note ? note + "; " + tmWhy : tmWhy; }   // a sale the Monday trade held off\n'
    + '      if (dipKept) { if (action === "hold") action = "keep"; note = note ? note + "; " + dipKeptWhy : dipKeptWhy; }   // a sale the month-end window held off\n', 'the kept sale');
  t = once(t, '      want = bigDay(i, want);\n', '      want = monthEndDip(i, want);\n      want = bigDay(i, want);\n', 'the holding decision');
  t = once(t, '      const trigger = bigPanel(i, soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i)));\n', '      const trigger = dipPanel(bigPanel(i, soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i))));\n', 'the trade panel');
  // A trade's reason: Big days' own on its day; the month-end rule's on its buy (after what the rules sold a fund for) and on its exit (before why the rules hold cash); else the rules'.
  t = once(t, 'const reason = (i, w) => bigWhy ? bigWhy : (bigAfter(i) ? bigAfter(i) + "; " : "") + ownReason(i, w);\n',
    'const reason = (i, w) => bigWhy ? bigWhy : !dipWhy ? ruleReason(i, w) : dipOut ? dipWhy + "; " + ruleReason(i, w)\n'
    + '      : (bigAfter(i) ? bigAfter(i) + "; " : "") + (dipLeft ? ownReason(i, "cash") + "; " : "") + dipWhy;\n'
    + '    const ruleReason = (i, w) => (bigAfter(i) ? bigAfter(i) + "; " : "") + ownReason(i, w);\n', 'the trade reason');
  if (!t.endsWith('    return res;\n  }\n}')) throw new Error(`withMonthEndDip(${spec.name}): the text must end with its dashboard`);
  return t.slice(0, -'    return res;\n  }\n}'.length) + chartLines + dashboard + '    return res;\n  }\n}';
}
CODE[53] = withMonthEndDip(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", day: 5, under: 30, underMax: 50, sellDay: 1 });

// ===== #53: a bear exit in place of the floor (the user, 2026-11-20: "can't we
// use nfci strategy rule, where we only sell in prolonged bear markets", then
// "ok do it"). That day the lead closed in on the floor and the floor's sale of
// 30 March 2026, at the user's floor of 11%, had missed a 41% rise in two
// weeks; nothing tested could tell a floor break that goes on from one that
// reverses (about 900 variants), and the asks were a simpler strategy with no
// more drawdown.
//
// The exit is the price exit of the NFCI strategy (#44), on this strategy's
// own median: sold from the first close a set share under the median, while
// the median has risen less than a set rate over three months and TQQQ has
// closed under it a set number of days in a row; bought back at the first
// close above that level.
//
// It shipped at the user's settings (2026-11-21: "review and push with these
// settings"): 26% under the median, the median lower than three months before
// (a rise under 0% a year), 10 closes under it. Since 2010 that has been out
// once, 27 April 2022 to 19 January 2023; not in March 2020, March 2026 or
// November 2026. The round fit at the end of this section moved them the same
// day to 30%, 20% and 15; the figures here are at 26%, 0% and 10.
//
// Q1 2010 to Q4 2025, nothing else changed: 196.9% a year with a 47.1%
// drawdown against 187.7% and 45.7% with the floor as committed, and 180.3%
// and 69.0% with no floor at all. At the NFCI strategy's own 28% / 20% / 10:
// 193.7% and 47.1%. Over 200 settings of the exit (level 18% to 36%, window
// 200 to 300, rate 10% to 40%): 157% to 197%, median 183%. The 90 nearest the
// shipped ones (level 22% to 30%, rate -10% to 20%, 5 to 15 closes) make 178%
// to 197%, median 187%, with drawdowns of 47% to 54%: the shipped values are
// the top of their neighbourhood, so expect its middle. The rate has to stay
// at 20% or under. What it gives up: a fast crash is held through (its deepest
// fall is March 2020, 47% in eight days), one bear market carries its
// evidence, and before 2010 the floor and the deep buy did more (1983-2025:
// 76.9% a year against 87.8%).
//
// The floor, its way back, the re-entry, the deep buy and its guard leave #53
// with their settings; the bare floor and the bare deep buy keep the rules as
// they were, lifted from the text before this change.
const FIT_WITH_FLOOR = CODE[53];
const BEAR_LEVELS_SRC = 'Array.from({ length: 111 }, (_, k) => 5 + 0.5 * k)';
function withBearExit(base, spec) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withBearExit(${spec.name}): ${what} must appear exactly once in the text`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const FLOOR_SECTION = '    { section: "Floor — sell the breakdown", switch: true },\n';
  const params = `    { section: "Bear market — sell the long decline", switch: true, tip: "Sells only in a long, slow fall.\\nIt needs TQQQ far under its median, the median no longer rising, and days in a row under it.\\nA fast crash is held through." },
    { id: "bearUnder", label: "Sell at (% under the median)", tip: "TQQQ is bought back at the first close above this level.\\nThe median is the same one the overextended line uses.\\nOff: no bear exit.", text: "Sell to cash when TQQQ closes {} under its median.", unit: "%", default: ${JSON.stringify(spec.under)}, options:
      [{ value: 0, label: "Off" }].concat(${BEAR_LEVELS_SRC}) },
    { id: "bearSlope", label: "Only if the median rises under (% a year)", tip: "How fast the median rose over the last 3 months, as a yearly rate.\\nA median still climbing means the fall is young.", text: "Only while that median has risen less than {} a year.", unit: "%", when: { bearUnder: ${BEAR_LEVELS_SRC} }, default: ${JSON.stringify(spec.slope)}, options:
      [{ value: 999, label: "any amount" }].concat(Array.from({ length: 101 }, (_, k) => -20 + k)) },
    { id: "bearCloses", label: "Only after closes under the median", tip: "How many days in a row TQQQ must close under the median before it sells.\\n0: no such condition.", text: "And only after {} closes in a row under it.", when: { bearUnder: ${BEAR_LEVELS_SRC} }, default: ${JSON.stringify(spec.closes)}, options:
      Array.from({ length: 61 }, (_, k) => k) },
`;
  const settings = `    // The bear exit: cash while TQQQ sits bearUnder under its median in a long decline (the loop after the median's).
    const bearUnder = (+p.bearUnder || 0) / 100, bearOn = bearUnder > 0;
    const bearSlope = p.bearSlope == null ? 999 : +p.bearSlope, bearCloses = Math.max(0, Math.round(+p.bearCloses || 0));
`;
  const state = `    // The bear exit at each close, from the start of the memory window: sold from the
    // first close under the level (the median less bearUnder) while the exit is armed,
    // back in at the first close above the level. Armed: the median has risen less
    // than bearSlope a year over the last BEAR_SLOPE_DAYS closes, and TQQQ has closed
    // under the median bearCloses times in a row.
    const BEAR_SLOPE_DAYS = 63, BEAR_PANEL = "Bear exit";   // BEAR_PANEL: the chart panel of what arms the exit
    const bearGated = bearOn && bearSlope < 999;   // 999 is "any amount": no limit on the median's rise
    const medianAt = (i) => i >= 0 && rel[i] === rel[i] ? T[i] / (1 + rel[i]) : 0;
    const bearLevel = (i) => medianAt(i) * (1 - bearUnder);
    // The median's rise over those closes as a yearly rate, in percent; 0 until there is an earlier median to compare with.
    // Every close's is kept with the median it is read from (keptSeries, relKey): the loop below asks at each close, and worked it out again each run.
    const slopeOf = (i) => { const now = medianAt(i), was = medianAt(i - BEAR_SLOPE_DAYS); return now > 0 && was > 0 ? (Math.pow(now / was, 252 / BEAR_SLOPE_DAYS) - 1) * 100 : 0; };
    const slopes = bearOn ? keptSeries("medianSlope", T, relKey, () => { const all = new Float64Array(p.endIdx + 1); for (let i = 0; i <= p.endIdx; i++) all[i] = slopeOf(i); return all; }) : null;
    const medianSlope = (i) => (slopes && i >= 0 && i <= p.endIdx ? slopes[i] : slopeOf(i));
    // The same for the chart, blank until there is an earlier median.
    const medianRise = (i) => medianAt(i) > 0 && medianAt(i - BEAR_SLOPE_DAYS) > 0 ? medianSlope(i) : null;
    const bear = new Uint8Array(n), bearArmed = new Uint8Array(n);
    if (bearOn) {
      let sold = false, under = 0;
      for (let i = 0; i <= p.endIdx; i++) {
        const median = medianAt(i);
        if (!(median > 0)) continue;
        under = T[i] < median ? under + 1 : 0;
        bearArmed[i] = medianSlope(i) < bearSlope && under >= bearCloses ? 1 : 0;
        if (!sold) sold = bearArmed[i] === 1 && T[i] < bearLevel(i);
        else if (T[i] > bearLevel(i)) sold = false;
        bear[i] = sold ? 1 : 0;
      }
    }
`;
  const bearName = '"Bear exit (−" + Math.round(bearUnder * 100) + "%)"';
  let t = once(base, FLOOR_SECTION, params + FLOOR_SECTION, 'the floor section');
  // No floor: the lead's lower rules (floor, way back, re-entry, deep buy) never act.
  t = once(t, '    const floor = p.floorLead == null ? 5 : +p.floorLead, floorOn = floor > -9999, floorHold = p.floorHold || "sqqq";\n',
    '    const floor = -9999, floorOn = false, floorHold = "cash";   // no floor here: the bear exit sells instead\n', 'the floor setting');
  t = once(t, '    const dGuard = (+p.deepGuard || 0) / 100, nfTh = +p.nfciVeto || 0;\n', '    const dGuard = (+p.deepGuard || 0) / 100, nfTh = +p.nfciVeto || 0;\n' + settings, 'the defence settings');
  t = once(t, '    const rel = over > 0 || dGuard ? keptSeries(', '    const rel = over > 0 || dGuard || bearOn ? keptSeries(', 'the median loop');
  t = once(t, '    const leadTxt = (x) =>', state + '    const leadTxt = (x) =>', 'the lead wording');
  t = once(t, '      if (w === "tqqq" && vetoNow) w = "cash";\n      return { w, base, overNow, vetoNow };\n',
    '      if (w === "tqqq" && vetoNow) w = "cash";\n'
    + '      // The bear exit: cash through a long decline, whatever the lead says.\n'
    + '      const bearNow = bear[i] === 1;\n'
    + '      if (w === "tqqq" && bearNow) w = "cash";\n'
    + '      return { w, base, overNow, vetoNow, bearNow };\n', 'the choice of holding');
  t = once(t, '        : d.vetoNow !== y.vetoNow ? CREDIT : d.overNow ? PRICE : LEAD;\n', '        : d.bearNow !== y.bearNow ? PRICE : d.vetoNow !== y.vetoNow ? CREDIT : d.overNow ? PRICE : LEAD;\n', 'the panel a trade is marked in');
  t = once(t, 'in: "between the floor and the ceiling"', 'in: "under the ceiling"', 'the zone wording');
  t = once(t, '      : nfTh && data.nfci && data.nfci[i] > nfTh && (state === "in" || state === "deep") ?',
    '      : bear[i] === 1 && (state === "in" || state === "deep") ? "bear exit, TQQQ " + (-rel[i] * 100).toFixed(0) + "% under its " + OW + "-day median in a long decline; back above " + bearLevel(i).toFixed(2)\n'
    + '      : nfTh && data.nfci && data.nfci[i] > nfTh && (state === "in" || state === "deep") ?', 'the credit veto\'s reason');
  t = once(t, '      if (topOn && (state === "in" || state === "deep")) add("Ceiling (" + leadLbl(top) + ")"',
    '      if (bearOn && med) {\n'
    + '        if (bear[i] === 1) add(' + bearName + ', bearLevel(i), "up", wantsT ? "buy" : "", "a close above it ends the bear exit");\n'
    + '        else add(' + bearName + ', bearLevel(i), "down", holdsT && bearArmed[i] === 1 ? "sell" : "", bearArmed[i] === 1 ? "a close under it sells to cash" : "not armed: it sells only in a long decline");\n'
    + '      }\n'
    + '      if (topOn && (state === "in" || state === "deep")) add("Ceiling (" + leadLbl(top) + ")"', 'the ceiling level');
  t = once(t, '        overLine: over > 0 && med ? med * (1 + over) : null,\n',
    '        overLine: over > 0 && med ? med * (1 + over) : null,\n        bearLine: bearOn && med ? bearLevel(i) : null, bearOut: bear[i] === 1 ? 1 : null,\n'
    + '        medianRise: bearGated ? medianRise(i) : null, bearRiseLimit: bearGated ? bearSlope : null,\n', 'the chart row');
  t = once(t, '      : lifted("vetoNow") && w === "tqqq" ?',
    '      : lifted("bearNow") && w === "tqqq" ? "bear exit over, TQQQ closed back above " + bearLevel(i).toFixed(2) + ", " + Math.round(bearUnder * 100) + "% under its " + OW + "-day median; " + stretchNow(i)\n'
    + '      : lifted("vetoNow") && w === "tqqq" ?', 'the reason for a buy after the credit veto');
  t = once(t, '    if (over > 0 || dGuard) lines.push({ key: "medianPrice"', '    if (over > 0 || dGuard || bearOn) lines.push({ key: "medianPrice"', 'the median line');
  t = once(t, '    if (over > 0) lines.push({ key: "overLine", label: "Overextended (+" + Math.round(over * 100) + "%)", group: PRICE });\n',
    '    if (over > 0) lines.push({ key: "overLine", label: "Overextended (+" + Math.round(over * 100) + "%)", group: PRICE });\n'
    + '    if (bearOn) lines.push({ key: "bearLine", label: ' + bearName + ', group: PRICE });\n'
    // What arms the exit, in a panel of its own under the price: the median's rise against the limit it has to be under.
    + '    if (bearGated) lines.push({ key: "medianRise", label: OW + "-day median\'s rise a year", unit: "%", group: BEAR_PANEL }, { key: "bearRiseLimit", label: "Bear exit only under", unit: "%", group: BEAR_PANEL });\n', 'the overextended line');
  t = once(t, 'value: (floorOn ? floor + "%" : "—") + " / " + (topOn ? top + "%" : "—"), sub: "floor · ceiling"', 'value: topOn ? top + "%" : "—", sub: "ceiling"', 'the levels card');
  t = once(t, 'tip: "The leads that sell TQQQ: the floor below, the ceiling above."', 'tip: "The lead at which the money steps aside from TQQQ."', 'the levels card\'s tip');
  return once(t, '    if (nearest) cards.push({ label: "Nearest signal"',
    '    if (bearOn) cards.push({ label: "Bear exit", value: bear[e] === 1 ? "Sold" : bearArmed[e] === 1 ? "Armed" : "Waiting",\n'
    + '      sub: bear[e] === 1 ? "back above " + bearLevel(e).toFixed(2) : "sells under " + bearLevel(e).toFixed(2) + (bearArmed[e] === 1 ? "" : medianSlope(e) < bearSlope ? ", after " + bearCloses + " closes under the median" : ", once the median stops rising"),\n'
    + '      icon: "shield", tone: bear[e] === 1 ? "bad" : "good",\n'
    + '      tip: "Sells in a long decline only: TQQQ " + Math.round(bearUnder * 100) + "% under its " + OW + "-day median, the median no longer rising." });\n'
    + '    if (nearest) cards.push({ label: "Nearest signal"', 'the nearest-signal card');
}
// A strategy without some of its base's settings and sections: their entries leave the params list,
// each with the comment above it. The caller makes sure the rules behind them are off.
function withoutSettings(base, spec) {
  const withoutIds = spec.ids.reduce((text, id) => {
    const head = '\n    { id: "' + id + '", ', at = text.indexOf(head);
    if (at < 0 || text.indexOf(head, at + 1) >= 0) throw new Error(`withoutSettings(${spec.name}): the setting ${id} must appear exactly once in the text`);
    // The entry runs to the next setting, section or comment; the comment lines right above it are its own.
    const before = text.slice(0, at).replace(/(?:\n    \/\/[^\n]*)+$/, '');
    const next = /\n    (?:\{ |\/\/ )|\n  \],/.exec(text.slice(at + 1));
    if (!next) throw new Error(`withoutSettings(${spec.name}): the setting ${id} has no end in the text`);
    return before + text.slice(at + 1 + next.index);
  }, base);
  // A section's line is the same with or without its switch (withSectionSwitches in js/saved-configs.js).
  return spec.sections.reduce((text, section) => {
    const lines = ['', ', switch: true'].map(more => '    { section: "' + section + '"' + more + ' },\n');
    if (lines.reduce((n, line) => n + text.split(line).length - 1, 0) !== 1) throw new Error(`withoutSettings(${spec.name}): the section ${section} must appear exactly once in the text`);
    const line = lines.find(l => text.includes(l)), at = text.indexOf(line);
    return text.slice(0, at) + text.slice(at + line.length);
  }, withoutIds);
}
CODE[53] = withoutSettings(withBearExit(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", under: 26, slope: 0, closes: 10 }),
  { name: "SOXL, TQQQ, QQQ - 1983 fit", ids: ["floorLead", "floorHold", "floorBackDays", "floorBackOver", "floorBackCloses", "reentryLead", "reentryCloses", "deepLead", "deepGuard"], sections: ["Floor — sell the breakdown"] });

// ===== #53: the round fit (the user, 2026-11-21: "publish fit with these") =====
// The defaults are the user's own result of the Fit button's "Best CAGR, round
// numbers", run twice on their copy, the second time on a history from the
// 1980s to date: every fitted number is a round one. Twenty settings moved
// from the values above. Q1 2010 to Q4 2025: 196.8% a year with a 51.9%
// drawdown (May to August 2010) against 196.9% and 47.1% before; 2026 to 19
// November up 586% against 319%, inside the fitted period; 1983-2025 82.0%
// against 76.9%. The bear exit is out in February 2016, December 2018 to
// January 2019 and April 2022 to January 2023, and the Month-end dip, now up
// to 85% under the high, buys TQQQ over each month end of such a decline. The
// bare entries read theirs from FIT_WITH_FLOOR and stay as they were. The card
// (js/strategy-library.js) carries the same numbers.
const FIT_ROUND_DEFAULTS = {
  lookbackDays: 540, topLead: 125, topDays: 20, backLead: 35, bearUnder: 30, bearSlope: 20, bearCloses: 15,
  overPct: 55, overWindow: 255, sqqqMaxDays: 15, nfciVeto: 0.5, soxlLeadDays: 420, soxlLeadEnter: -20, soxlLeadExit: 195,
  pileFloor: "join", bigRise: 10, bigDrop: 25, dipDay: 4, dipUnder: 35, dipUnderMax: 85 };
CODE[53] = withDefaults(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", defaults: FIT_ROUND_DEFAULTS });

// One replacement in a strategy's text; what it replaces has to be there exactly once.
function replacedOnce(text, find, repl, what) {
  const at = text.indexOf(find);
  if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`${what} must appear exactly once in the text`);
  return text.slice(0, at) + repl + text.slice(at + find.length);
}

// ===== #53: a second way to sell SOXL, once its lead turns down (the user,
// 2026-11-22: "there is clear cycle, are you sure we properly leveraging it",
// then "let's integrate it in both") =====
// SOXL's lead over SOXX swings: six times since 2010 it rose from a trough
// under −20% to a high of 150% to 400% and fell back. With hindsight the rise
// holds most of SOXL's gain over TQQQ (x9) and the decline gives it all back.
// A fixed sell level has to guess the high: 195% caught the 2026 top by 8
// points (+477% that year) and 205% would have missed it (+64%). The turn sell
// guesses nothing: SOXL goes back to TQQQ at the first close with the lead a
// set number of points under its highest close since the lead went under the
// buy level, counted once that high has passed a level (in the trough the
// lead moves that many points with no rise behind it).
// It is the dropdown's second choice, and the level stays the default, here
// and in #71, which is built from this text. Why: on the fitted years it
// looks as good or better (Q1 2010 to Q4 2025 at 30 points, counted from 50%:
// 198.0% a year with a 45.7% drawdown against 196.8% and 51.9% at the 195%
// level, six falls of 30% or more against ten; 2026 to 20 November +314%
// against +477%), but about 750 settings of turn-following rules only tie the
// fixed levels there (a plain "over 40%" makes 198.3% / 45.7%), and on years
// the settings had not seen it did not hold up. One fitted copy, return a
// year and deepest fall, the turn sell against a fitted level: fitted on
// earlier years and run on each next year of 2016-2025, 121% / 77% against
// 139% / 80%; fitted on 2018-2026 and run on 2010-2017, 54% / 52% against
// 59% / 63%; fitted on both ends and run on 2014-2021, 56% / 55% against
// 97% / 47%. In #71's shape against its 10% level: 123% / 63% against
// 114% / 65%, 94% / 52% against 89% / 45%, 130% / 37% against 165% / 42%.
// On the rebuilt prices of 1986-2009 it makes 42.4% a year against 45.4%.
// Holding SOXL only while the lead rises, without the buy in the trough,
// lost in every form tried (160 settings). The bare SOXL lead (#67) has no
// such choice: it reads FIT_WITH_FLOOR.
function withSoxlTurnSell(base, spec) {
  const what = (part) => `withSoxlTurnSell(${spec.name}): ${part}`;
  const mode = `    { id: "soxlSell", label: "Back to TQQQ", tip: "At a lead level: sells at the first close with the lead over a set level.\\nThat level has to guess how high the lead will go.\\nOnce its lead turns down: holds SOXL while the lead keeps rising.\\nSells once the lead has fallen a set number of points from its high.", text: "Sell SOXL back to TQQQ {}.", when: { soxlWhen: "lead" }, default: ${JSON.stringify(spec.sell)}, options: [
      { value: "level", label: "at a lead level" }, { value: "turn", label: "once its lead turns down" } ] },
`;
  const turn = `    { id: "soxlTrail", label: "Points under the lead's high", tip: "The high is the lead's highest close since it went under the buy level.\\nExample: at 30, a lead that reached 150% sells at the first close under 120%.", text: "Turned down means {} points under the lead's highest close since SOXL was bought,", when: { soxlWhen: "lead", soxlSell: "turn" }, default: ${JSON.stringify(spec.trail)}, options:
      Array.from({ length: 40 }, (_, k) => 5 + 5 * k) },
    { id: "soxlTrailFrom", label: "Counted once the high is over (%)", tip: "Until the lead has closed over this, SOXL is held whatever the lead does.\\nNear the bottom, the lead swings by tens of points with no real rise behind it.", text: "and only once that high is over {}.", unit: "%", when: { soxlWhen: "lead", soxlSell: "turn" }, default: ${JSON.stringify(spec.from)}, options:
      Array.from({ length: 51 }, (_, k) => -50 + 5 * k) },
`;
  const settings = `    // How SOXL goes back to TQQQ (the Back to TQQQ settings): over the level leadOut, or once the lead has
    // turned down. soxlSellAt: the lead under which the turn sell goes back today (NaN where it cannot yet);
    // soxlHighAt: the lead's highest close since it went under the buy level, kept after the sale for its note.
    const soxlTurn = (p.soxlSell || "level") === "turn", soxlTrail = +p.soxlTrail || 0, soxlTrailFrom = p.soxlTrailFrom == null ? -Infinity : +p.soxlTrailFrom;
    const soxlSellAt = new Float64Array(n).fill(NaN), soxlHighAt = new Float64Array(n).fill(NaN);
    // The lead that sends SOXL back to TQQQ today, for the chart: the level, or the turn sell's; NaN where there is none.
    const soxlOutAt = (i) => soxlTurn ? soxlSellAt[i] : soxlLead[i] === soxlLead[i] ? leadOut : NaN;
`;
  const state = `        // In at the first close with the lead under leadIn. Out at the first close over leadOut or, with
        // the turn sell, at the first close soxlTrail points under the lead's highest close since it went
        // in, counted once that high has passed soxlTrailFrom. A turn sale can come with the lead still
        // under leadIn (a sell line under the buy level, or a lead that drops through both in one
        // close); the next buy then waits for a close at leadIn or over, or the sale would be undone
        // at the next close.
        if (!on) {
          if (soxlLead[i] >= leadIn) soxlSoldUnder = false;
          else if (!soxlSoldUnder) { on = true; soxlHigh = soxlLead[i]; }
        } else {
          if (soxlLead[i] > soxlHigh) soxlHigh = soxlLead[i];
          if (soxlTurn && soxlHigh > soxlTrailFrom) soxlSellAt[i] = soxlHigh - soxlTrail;
          if (soxlTurn ? soxlLead[i] < soxlSellAt[i] : soxlLead[i] > leadOut) { on = false; soxlLastHigh = soxlHigh; soxlSoldUnder = soxlTurn && soxlLead[i] < leadIn; }
        }
        soxlHighAt[i] = on ? soxlHigh : soxlLastHigh;
`;
  let t = replacedOnce(base, '    { id: "soxlLeadExit", ', mode + '    { id: "soxlLeadExit", ', what('the sell level\'s setting'));
  // What the text says of the lead rule's end, where it names the level alone.
  t = replacedOnce(t, 'held from a close under the entry level until one over the exit level', 'held from a close under the buy level until it is sold back, at a level or once the lead turns down', what('the SOXL condition\'s tip'));
  t = replacedOnce(t, '    // entry level until the first close with it over the exit level. The state runs over\n', '    // entry level until it is sold back (the Back to TQQQ settings below). The state runs over\n', what('the lead rule\'s comment'));
  t = replacedOnce(t, 'text: "Back to TQQQ at the first close with the lead over {}.", unit: "%", when: { soxlWhen: "lead" }',
    'text: "Back to TQQQ at the first close with the lead over {}.", unit: "%", when: { soxlWhen: "lead", soxlSell: "level" }', what('the sell level\'s condition'));
  t = replacedOnce(t, '    { id: "soxlDrop", ', turn + '    { id: "soxlDrop", ', what('the setting after the sell level'));
  const levels = '    const LD = Math.max(1, Math.round(+p.soxlLeadDays || 380)), leadIn = p.soxlLeadEnter == null ? -15 : +p.soxlLeadEnter, leadOut = p.soxlLeadExit == null ? 90 : +p.soxlLeadExit;\n';
  t = replacedOnce(t, levels, levels + settings, what('the lead rule\'s levels'));
  t = replacedOnce(t, '      let on = false;\n', '      let on = false, soxlHigh = -Infinity, soxlLastHigh = NaN, soxlSoldUnder = false;\n', what('the lead rule\'s state'));
  t = replacedOnce(t, '        if (!on && soxlLead[i] < leadIn) on = true; else if (on && soxlLead[i] > leadOut) on = false;\n', state, what('the lead rule\'s step'));
  t = replacedOnce(t, '"SOXL\'s lead over SOXX is back over " + leadOut + "% (" + soxlLeadTxt(i) + ")"',
    '(soxlTurn ? "SOXL\'s lead over SOXX turned down: " + soxlLeadTxt(i) + ", " + soxlTrail + " points or more under its high of " + soxlPct(soxlHighAt[i]) : "SOXL\'s lead over SOXX is back over " + leadOut + "% (" + soxlLeadTxt(i) + ")")', what('the sale\'s reason'));
  t = replacedOnce(t, 'soxlLeadOut: soxlLead[i] === soxlLead[i] ? leadOut : null,', 'soxlLeadOut: soxlOutAt(i) === soxlOutAt(i) ? soxlOutAt(i) : null,', what('the chart row\'s sell level'));
  t = replacedOnce(t, 'soxlLeadOutPx: soxlCrossAt(i, leadOut),', 'soxlLeadOutPx: soxlCrossAt(i, soxlOutAt(i)),', what('the chart row\'s sell price'));
  t = replacedOnce(t, '{ key: "soxlLeadOutPx", label: "Back to TQQQ over", group: SOXL_PRICE }', '{ key: "soxlLeadOutPx", label: soxlTurn ? "Back to TQQQ under" : "Back to TQQQ over", group: SOXL_PRICE }', what('the price panel\'s sell line'));
  t = replacedOnce(t, '{ key: "soxlLeadOut", label: "Back to TQQQ over", unit: "%", group: SOXL_PANEL, priceKey: "soxlLeadOutPx" }',
    '{ key: "soxlLeadOut", label: soxlTurn ? "Back to TQQQ under" : "Back to TQQQ over", unit: "%", group: SOXL_PANEL, priceKey: "soxlLeadOutPx" }', what('the lead panel\'s sell line'));
  const cardLevels = '      const sIn = p.soxlLeadEnter == null ? -15 : +p.soxlLeadEnter, sOut = p.soxlLeadExit == null ? 90 : +p.soxlLeadExit;\n';
  t = replacedOnce(t, cardLevels, cardLevels + '      const sTurn = (p.soxlSell || "level") === "turn", sTrail = +p.soxlTrail || 0, sSellAt = lastRow.soxlLeadOut;\n', what('the card\'s levels'));
  return replacedOnce(t, '" days; held for TQQQ from under " + sIn + "% until over " + sOut + "%"',
    '" days; held for TQQQ from under " + sIn + "% until " + (sTurn ? sTrail + " points under its high" + (sSellAt != null ? ", now " + sPct(sSellAt) : "") : "over " + sOut + "%")', what('the card\'s rule'));
}
CODE[53] = withSoxlTurnSell(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", sell: "level", trail: 30, from: 50 });

// ===== #71 — SOXL, TQQQ, QQQ - steady fit (the user, 2026-11-22: "add a paralel
// strategy with these findings") =====
// Fit (#53) with what the study of 21-22 November 2026 found about it, as an
// entry of its own beside it. Built from #53's text at load, so a change to
// Fit reaches it. What differs:
//   - The ceiling is 100% (125 in Fit). 125 is the highest ceiling that still
//     caught the 2025 fall (at 130 the fall of December 2024 to April 2025 is
//     72%), so the fitted value leans on one event. With the settings fitted
//     on earlier years and run on the next (2016-2025), fitted on 2018-2026
//     and run on 2010-2017, and fitted on both ends and run on 2014-2021, a
//     ceiling held at 100 made more than a fitted one in all three; on SPXL,
//     SSO and QLD, which Fit never saw, it made more with a smaller fall.
//   - SOXL goes back to TQQQ at the first close with its lead over 10% (195).
//     The return is flat across the level on 2010-2025 and on 1986-2009, and
//     the falls grow with it. 195 sold SOXL on 22 June 2026 with the lead at
//     203%: from 205 up it never sells, and 2026 is +64% with an 85% fall.
//     The turn sell (withSoxlTurnSell above) is its dropdown's other choice,
//     as in Fit: with it 165.3% a year and a 45.7% drawdown, and SOXL on
//     1,502 closes of 4,025 against 1,052.
//   - No SOXL pile: every contribution goes into the strategy at once. The
//     pile's three settings moved the end value by -0.9% to +0.8%.
//   - The Fit button leaves eleven settings alone (fit: false). The ceiling,
//     its way back and how SOXL is sold (the choice, its level and the turn
//     sell's two numbers): a fit pulls them to the peak of the fitted years.
//     The bear exit, the SQQQ limit and the credit veto: they do nothing
//     since 2010, so a fit there drops them, and they carry the built history
//     before it (1995-1999: 132% a year against 41% without the SQQQ limit;
//     1987: +51% against -7% without the veto).
// Everything else is Fit's, the Month-end dip included. Q1 2010 to Q4 2025:
// 155.6% a year with a 39.3% drawdown against 196.8% and 51.9% for Fit. The
// values 100 and 10 were picked with the whole record in sight. The card
// (js/strategy-library.js) carries the numbers and what to expect.
const STEADY_FIT = "SOXL, TQQQ, QQQ - steady fit";
// A strategy built by withSoxlPile, without the pile: its settings, its log columns and its
// card leave, and its switch is off, so a contribution stays in the strategy's own cash.
function withoutSoxlPile(base, spec) {
  const what = (part) => `withoutSoxlPile(${spec.name}): ${part}`;
  let t = withoutSettings(base, { name: spec.name, ids: ["soxlPile", "pileHandover", "pileFloor"], sections: ["Contributions in SOXL"] });
  t = replacedOnce(t, '    const pileOn = p.soxlPile !== false, pileConfirm = (p.pileHandover || "confirmed") === "confirmed", pileWait = (p.pileFloor || "wait") === "wait";\n',
    '    const pileOn = false, pileConfirm = true, pileWait = true;   // no pile here: every contribution goes into the strategy at once\n', what('the pile\'s settings'));
  t = replacedOnce(t, '    { key: "soxlPile", label: "SOXL pile", tip: "Contributions piled up in SOXL, or waiting in cash, before they join the strategy." },\n    { key: "soxlPut", label: "Put in the pile", tip: "The contributions in the current pile." },\n', '', what('the pile\'s log columns'));
  t = replacedOnce(t, '    // The SOXL pile on the dashboard.\n', '    // SOXL instead of TQQQ on the dashboard.\n', what('the dashboard comment'));
  t = replacedOnce(t, ', pileNow = lastRow.soxlPile || 0, putNow = lastRow.soxlPut || 0;\n      const fmtMoney = (x) => "$" + (x >= 1e6 ? (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? (x / 1e3).toFixed(1) + "K" : x.toFixed(0));\n', ';\n', what('the pile card\'s amounts'));
  return replacedOnce(t, '      res.signals.cards = (res.signals.cards || []).concat([{ label: "SOXL pile", icon: "dollar", tone: pileNow > 0 ? "good" : "",\n'
    + '        value: pileNow > 0 ? fmtMoney(pileNow) : "Empty",\n'
    + '        sub: pileNow > 0 ? fmtMoney(putNow) + " put in; sold for the strategy at the next SQQQ buy" : "contributions buy SOXL while the rules hold TQQQ",\n'
    + '        tip: "Contributions pile up in SOXL while the rules hold TQQQ. The pile goes into the strategy when they switch to SQQQ." }]);\n', '', what('the pile card'));
}
// A strategy whose Fit button leaves some of its settings alone: each gets fit: false, and its tip says so.
const FIT_LEAVES_TIP = "The Fit button leaves it alone.";
function withFitLeaving(base, spec) {
  return spec.ids.reduce((text, id) => {
    const head = `{ id: "${id}", `, what = `withFitLeaving(${spec.name}): the setting ${id}`;
    const flagged = replacedOnce(text, head, head + 'fit: false, ', what);
    // The tip is on the setting's first line, a string in double quotes.
    const at = flagged.indexOf(head), lineEnd = flagged.indexOf('\n', at), line = flagged.slice(at, lineEnd);
    const tip = /tip: "((?:[^"\\]|\\.)*)"/.exec(line);
    if (!tip) throw new Error(`${what} has no tip on its first line`);
    return flagged.slice(0, at) + line.replace(tip[0], () => `tip: "${tip[1]}\\n${FIT_LEAVES_TIP}"`) + flagged.slice(lineEnd);
  }, base);
}
// A strategy whose sections below no longer turn on and off (withSectionSwitches in js/saved-configs.js): the
// Fit button leaves their rules alone, so nothing in them is off.
function withoutSwitches(base, spec) {
  return spec.sections.reduce((text, section) => replacedOnce(text, `{ section: "${section}", switch: true`, `{ section: "${section}"`,
    `withoutSwitches(${spec.name}): the section ${section}`), base);
}
CODE[71] = withoutSwitches(withFitLeaving(withDefaults(withoutSoxlPile(CODE[53], { name: STEADY_FIT }), { name: STEADY_FIT, defaults: { topLead: 100, soxlLeadExit: 10 } }),
  { name: STEADY_FIT, ids: ["topLead", "backLead", "bearUnder", "bearSlope", "bearCloses", "sqqqMaxDays", "nfciVeto", "soxlSell", "soxlLeadExit", "soxlTrail", "soxlTrailFrom"] }),
  { name: STEADY_FIT, sections: ["Ceiling — step aside", "Bear market — sell the long decline", "Defence"] });

// ===== #53: SQQQ late in the week, out of the idle cash (the user, 2026-11-23, on the row "SQQQ
// Thu+Fri out of Fit's idle cash, on top of Monday" of that day's study: "let's do this").
// The study (scratchpad latefit/) laid library #72's
// late-week routine over the strategies that carry Turnaround Monday. Swapping TQQQ for SQQQ
// on their TQQQ days paid only at that routine's fitted settings. What paid at every setting was
// the short leg alone in the strategy's idle cash: SQQQ bought at Wednesday's close and sold at
// Friday's while the rules sit in cash. A down-trend rule on top added nothing (all 72 ways of
// reading the trend were ahead of Fit in both halves, none ahead of taking every week): the
// weeks Fit sits in cash are the falling market the trade wants. In Bare Turnaround Monday's
// cash, which is cash in any market, the same trade loses.
//   - While the rules hold cash, the fund is held over the sessions after the first weekday's
//     through the second's (Thursday and Friday). It is bought at the close before the first of
//     them if the account sat in cash at the close before that as well: a fund sold that day
//     leaves the money in cash for a close, as on any switch.
//   - It is sold at the close of the last of those sessions, or as soon as the rules want
//     anything else; a fund they want is then bought a close later, as on any switch.
//   - A week short of a day keeps the sessions it has. Past the data's last row the market
//     calendar says which day comes next.
// It runs on the holding every other rule settled on, Big days included, so it only ever takes
// cash that nothing else wants. Its trades are marked on the price panel.
// Lump sum, Q1 2010 to Q4 2025: 196.8% a year to 229.9% with the same 51.9% drawdown (2010-17
// 107.4% to 114.6%, 2018-25 324.5% to 406.8%); 2026 to 20 November the same either way, the rules
// having sat in cash on 12 days. 161 trades, 56% of them up, 1.5% each on average: 36 in 2022
// made 162% together (about half of the whole gain), 25 in 2011 43%, 18 in 2018 44%; the 46 of 2015 lost 17% together, the
// worst single one 27% (9 November 2022). Other days: Thursday alone 211.6%, Friday alone 213.3%,
// Wednesday to Monday 223.1%, Monday to Wednesday 192.3%; GLD in SQQQ's place 192.6%. With the
// rule off Fit is, day for day, what it was (scratchpad latebuild/verify.cjs).
// Steady fit (#71) is built from Fit before this is added and takes the rule by a call of its
// own below (the user, the same day, asked whether Steady fit had it: "the word").
//
// Since 2026-11-24 the trade carries four rules of library #72 (Min), each a setting (the user, on
// that day's study of what carries over from Min: "I want 200% version in steady fit, 255% version
// in normal fit integrated and pushed"). All four read TQQQ at the week's first close, the close
// before its first late session:
//   - the weekend check: the fund is held over a weekend only if TQQQ ends the last close before
//     it under that first close. The sale's default day is Monday with it;
//   - the RSI skip: a week that starts with TQQQ's RSI at the level or under is not taken;
//   - the lagging week: such a week is taken for its first day all the same when SOXX's return
//     trails QQQ's;
//   - the down trend: a week is taken only with TQQQ under the median of the closes before it.
// The first three are on in both strategies, the down trend off. Fit, Q1 2010 to Q4 2025: 229.9%
// a year to 253.9% with the same 51.9% drawdown and worst 12 months (2010-17 114.6% to 118.0%,
// 2018-25 406.8% to 474.3%). Steady fit: 175.5% to 202.4%, drawdown 39.3% to 40.8%, worst 12
// months -35% to -39% (2010-17 94.7% to 99.4%, 2018-25 289.7% to 358.4%); with the down trend
// on as well it makes 194.6% with a 39.3% drawdown and a worst 12 months of -4%. Neither strategy
// made a late-week trade in 2026, so that year says nothing. Of 36 ways of putting the four
// together, 8 were ahead of the trade as it was in both halves for Fit and 13 for Steady fit.
// The study itself read a point more (254.9% and 203.3%): its weeks began at the first Wednesday
// of 2010 and left out Monday 4 January 2010, which the rule takes.
// Before 2010, on reconstructed prices, the three rules cost: 1986-2009 Fit 28.0% a year against
// 40.1% with the trade as it was, Steady fit 28.1% against 35.8%; with the down trend on, 46.8%
// and 42.3%. The cards say so.
// With the four switched off and the sale back on Friday the strategies are, row for row, what
// they were (scratchpad fitbuild/verify.cjs).
// A function's source indented for a strategy's run(): the sandbox evals each strategy alone.
const bareFn = (fn) => '    ' + fn.toString().replace(/\n/g, '\n    ');
const LATE_WEEK_FUNDS = ["sqqq", "tqqq", "qqq", "gld", "spy", "qld", "sso", "spxl", "soxl", "soxx", "soxs", "psq", "qid", "brkb"];
const LATE_WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const LATE_WEEK_YES_NO = '[\n      { value: true, label: "Yes" }, { value: false, label: "No" } ]';
function withLateWeekCash(base, spec) {
  const what = (part) => `withLateWeekCash(${spec.name}): ${part}`;
  const days = JSON.stringify(LATE_WEEK_DAYS.map((label, k) => ({ value: k + 1, label })));
  const funds = JSON.stringify(LATE_WEEK_FUNDS);   // a setting of the trade shows only while a fund is picked
  const rules = `    { id: "lateWeekend", label: "Late-week weekend check", tip: "Yes: the fund is kept over a weekend only if TQQQ ends the week under its close on the buying day.", text: "Stay over a weekend only if TQQQ is under that first close: {}.", type: "bool", default: ${spec.weekend}, when: { lateFund: ${funds} }, options: ${LATE_WEEK_YES_NO} },
    { id: "lateRsiSkip", label: "Late-week RSI skip", tip: "Yes: a week is skipped when TQQQ's RSI is at the set level or under on the buying day.\\nA low RSI in a fall means the fall is already steep.", text: "Skip a week for a low RSI: {}.", type: "bool", default: ${spec.rsiSkip}, when: { lateFund: ${funds} }, options: ${LATE_WEEK_YES_NO} },
    { id: "lateRsiDays", label: "Late-week RSI over (days)", tip: "How many trading days TQQQ's RSI covers.", text: "Low is TQQQ's RSI over {} days", default: 10, when: { lateFund: ${funds}, lateRsiSkip: true }, options:
      ${JSON.stringify(Array.from({ length: 99 }, (_, k) => 2 + k))} },
    { id: "lateRsiLevel", label: "Late-week low at or under", tip: "The week is skipped with the RSI at this level or under.", text: "at {} or under.", default: 40, when: { lateFund: ${funds}, lateRsiSkip: true }, options:
      ${JSON.stringify(Array.from({ length: 131 }, (_, k) => 5 + 0.5 * k))} },
    { id: "lateLag", label: "Late-week lagging week", tip: "Yes: a week skipped for a low RSI is still taken for its first day when SOXX's return trails QQQ's.", text: "Still take such a week for a day when SOXX lags QQQ: {}.", type: "bool", default: ${spec.lag}, when: { lateFund: ${funds}, lateRsiSkip: true }, options: ${LATE_WEEK_YES_NO} },
    { id: "lateLagDays", label: "Late-week lag over (days)", tip: "Both returns are measured over this many trading days.", text: "Lagging is SOXX's return over {} days", default: 20, when: { lateFund: ${funds}, lateRsiSkip: true, lateLag: true }, options:
      ${JSON.stringify(Array.from({ length: 59 }, (_, k) => 2 + k).concat(Array.from({ length: 38 }, (_, k) => 65 + 5 * k)))} },
    { id: "lateLagBy", label: "Late-week lag by more than", tip: "How far SOXX's return must trail QQQ's, in percentage points.", text: "under QQQ's by more than {}.", unit: "%", default: 2, when: { lateFund: ${funds}, lateRsiSkip: true, lateLag: true }, options:
      ${JSON.stringify(Array.from({ length: 41 }, (_, k) => 0.5 * k).concat([22, 25, 30, 35, 40]))} },
    { id: "lateTrend", label: "Late-week down trend", tip: "Yes: a week is taken only if TQQQ's close on the buying day is under its median.\\n${spec.trendTip}", text: "Only in a down trend: {}.", type: "bool", default: ${spec.trend}, when: { lateFund: ${funds} }, options: ${LATE_WEEK_YES_NO} },
    { id: "lateTrendDays", label: "Late-week median over (days)", tip: "How many trading days the median covers, not counting the buying day.", text: "A down trend is TQQQ under its {}-day median.", default: ${spec.trendDays}, when: { lateFund: ${funds}, lateTrend: true }, options:
      ${JSON.stringify(Array.from({ length: 59 }, (_, k) => 2 + k).concat(Array.from({ length: 38 }, (_, k) => 65 + 5 * k)))} },
`;
  const params = `    { section: "Late-week SQQQ", switch: true, tip: "${spec.tip}" },
    { id: "lateFund", label: "Held late in the week", tip: "What the idle cash buys for those days. Nothing turns the rule off.", text: "In cash, hold {}", off: "off", default: "${spec.fund}", options:
      ${JSON.stringify([{ value: "off", label: "nothing" }].concat(LATE_WEEK_FUNDS.map(fund => ({ value: fund, label: fund.toUpperCase() }))))} },
    { id: "lateOutDay", label: "Late-week buy at", tip: "The weekday whose close buys the fund.\\nIt buys only if the money was already in cash the day before.", text: "from a {} close", default: ${spec.outDay}, when: { lateFund: ${JSON.stringify(LATE_WEEK_FUNDS)} }, options:
      ${days} },
    { id: "lateBackDay", label: "Late-week sale at", tip: "The weekday whose close sells the fund.\\nThe same day as the buy day means no trade.", text: "to a {} close.", default: ${spec.backDay}, when: { lateFund: ${JSON.stringify(LATE_WEEK_FUNDS)} }, options:
      ${days} },
${rules}`;
  const top = `    // Late-week SQQQ (the Late-week SQQQ settings): while the rules hold cash, the fund is held
    // over the sessions after the first weekday's through the second's. Its settings and its
    // calendar, here at the top of run for the dashboard at its end.
    const lateFund = p.lateFund == null ? "${spec.fund}" : String(p.lateFund), LATE_NAME = lateFund.toUpperCase();
    const LATE_ON = lateFund !== "off";
    if (LATE_ON && !data[lateFund]) throw new Error("No prices for " + LATE_NAME + " (data." + lateFund + ")");
    const LATE_DAYS = ${JSON.stringify(LATE_WEEK_DAYS)};
    const lateOutDay = Math.round(+p.lateOutDay) || ${spec.outDay}, lateBackDay = Math.round(+p.lateBackDay) || ${spec.backDay};
    if (LATE_ON && (!LATE_DAYS[lateOutDay - 1] || !LATE_DAYS[lateBackDay - 1])) throw new Error("The late-week days must be 1 (Monday) to 5 (Friday), not " + p.lateOutDay + " and " + p.lateBackDay);
    const LATE_OUT = LATE_DAYS[lateOutDay - 1], LATE_BACK = LATE_DAYS[lateBackDay - 1];
    const lateSpan = (lateBackDay - lateOutDay + 5) % 5;   // the sessions the fund is held over; none with the same day twice
    const lateDayNumber = ${DAY_NUMBER_FN};
    const lateWeekdayOf = (ymd) => ((lateDayNumber(ymd) + 4) % 7 + 7) % 7;   // 1 = Monday (1970-01-01 was a Thursday)
    // The date of the session after row i: the data's next row, or past its last row the next market day by the calendar.
    const lateNextDate = (i) => {
      if (i + 1 < data.dates.length) return data.dates[i + 1];
      const d = new Date(data.dates[i] + "T00:00:00Z"); let ymd = data.dates[i];
      do { d.setUTCDate(d.getUTCDate() + 1); ymd = d.toISOString().slice(0, 10); } while (!usMarketDay(ymd));
      return ymd;
    };
    // Is the session after close i one the fund is held over: a weekday after the first day's, up to the second's.
    const lateLeg = (i) => { const after = (lateWeekdayOf(lateNextDate(i)) - lateOutDay + 5) % 5; return after >= 1 && after <= lateSpan; };
    // The trade's four rules (the settings after its days), all read on TQQQ at a week's first close, the
    // close before its first late session: the weekend check, the RSI skip, the lagging week, the down trend.
${bareFn(rollingMedian)}
${bareFn(wilderGainLoss)}
${bareFn(wilderRsi)}
    const lateFlag = (value, fallback) => (value == null ? fallback : value === true);   // a yes/no setting, or its default while unset
    const LATE_WEEKEND = lateFlag(p.lateWeekend, ${spec.weekend}), LATE_RSI_SKIP = lateFlag(p.lateRsiSkip, ${spec.rsiSkip}), LATE_LAG = LATE_RSI_SKIP && lateFlag(p.lateLag, ${spec.lag}), LATE_TREND = lateFlag(p.lateTrend, ${spec.trend});
    const LATE_RSI_DAYS = Math.max(2, Math.round(+p.lateRsiDays || 10)), LATE_RSI_LEVEL = p.lateRsiLevel == null ? 40 : +p.lateRsiLevel;
    const LATE_LAG_DAYS = Math.max(1, Math.round(+p.lateLagDays || 20)), LATE_LAG_BY = p.lateLagBy == null ? 2 : +p.lateLagBy;
    const LATE_TREND_DAYS = Math.max(2, Math.round(+p.lateTrendDays || ${spec.trendDays}));
    if (LATE_ON && LATE_LAG && !(data.soxx && data.qqq)) throw new Error("No prices for SOXX and QQQ (data.soxx, data.qqq)");
    const lateT = data.tqqq;
    const lateRsi = LATE_ON && LATE_RSI_SKIP ? keptSeries("rsi", lateT, LATE_RSI_DAYS + "|" + p.endIdx, () => wilderRsi(lateT, LATE_RSI_DAYS, p.endIdx)) : null;
    const lateMedian = LATE_ON && LATE_TREND ? keptSeries("median", lateT, LATE_TREND_DAYS + "|0|" + p.endIdx, () => rollingMedian(lateT, LATE_TREND_DAYS, 0, p.endIdx)) : null;   // lateMedian[j]: the median of the closes ending at row j
    const lateLow = (s) => LATE_RSI_SKIP && lateRsi[s] <= LATE_RSI_LEVEL;   // false while there is no RSI yet
    const lateLags = (s) => LATE_LAG && s >= LATE_LAG_DAYS && data.soxx[s - LATE_LAG_DAYS] > 0 && data.qqq[s - LATE_LAG_DAYS] > 0
      && (data.soxx[s] / data.soxx[s - LATE_LAG_DAYS] - data.qqq[s] / data.qqq[s - LATE_LAG_DAYS]) * 100 < -LATE_LAG_BY;
    const lateDown = (s) => !LATE_TREND || (s > 0 && lateT[s] < lateMedian[s - 1]);
    // The first close of the week the session after close i belongs to: the close before its first late session.
    const lateFirst = (i) => { let k = i; while (k > 0 && lateLeg(k - 1)) k--; return k; };
    // The close inside the week starting at close s with a weekend after it and a late session beyond; -1 for a week without one.
    // A weekend lies between two sessions in a row when the second's weekday is not later in the week than the first's.
    const lateWeekendClose = (s) => {
      for (let k = s + 1; k < data.dates.length && lateLeg(k - 1) && lateLeg(k); k++) if (lateWeekdayOf(lateNextDate(k)) <= lateWeekdayOf(data.dates[k])) return k;
      return -1;
    };
    // May the fund be held over the session after close i: the week's readings at its first close, and inside it the weekend check.
    const lateMay = (i) => {
      const s = lateFirst(i);
      if (!lateDown(s)) return false;
      if (lateLow(s)) return lateLags(s) && i === s;   // a week with a low RSI: skipped, or its first day if SOXX lags
      if (!LATE_WEEKEND) return true;
      const w = lateWeekendClose(s);
      return w < 0 || i < w || lateT[w] < lateT[s];
    };
    // What a purchase's note says of its sale, and what the note of a sale before the weekend adds.
    const LATE_SOLD = (LATE_WEEKEND || LATE_LAG ? "sold by " : "sold at ") + LATE_BACK + "'s close";
    const lateBuyWhy = (i) => {
      const s = lateFirst(i);
      if (lateLow(s)) return "Late-week " + LATE_NAME + " for one day: TQQQ's RSI(" + LATE_RSI_DAYS + ") is low and SOXX lags QQQ; sold at the next close";
      return "Late-week " + LATE_NAME + ": the rules hold cash; sold at " + LATE_BACK + "'s close"
        + (LATE_WEEKEND && lateWeekendClose(s) > i ? ", or before the weekend unless TQQQ is under " + data.dates[s] + "'s close" : "");
    };
    const lateSaleWhy = (i) => { const s = lateFirst(i); return LATE_WEEKEND && lateLeg(i) && !lateLow(s) && i === lateWeekendClose(s) ? ": TQQQ is not under " + data.dates[s] + "'s close" : ""; };
`;
  const setup = `    // Late-week SQQQ at this close: read from the dates and the account's own holding. lateWeek
    // runs last, on what every other rule settled on.
    let lateOn = false, lateSince = "", lateWhy = "", lateOut = false;   // lateOn: the rule holds its fund from this close; lateWhy: its reason for a trade at this close; lateOut: its trade ended with the rules still in cash
    const lateWeek = (i, want) => {
      const was = lateOn;
      lateWhy = ""; lateOut = false;
      // It starts from cash the account already sat in (held is the holding going into this close), and goes on while the rules still want cash.
      lateOn = LATE_ON && want === "cash" && lateLeg(i) && (was || held === "cash") && priceOf(lateFund, i) > 0 && lateMay(i);
      if (lateOn) {
        if (!was) { lateSince = dates[i]; lateWhy = lateBuyWhy(i); }
        return lateFund;
      }
      if (was && want === "cash") { lateOut = true; lateWhy = "Late-week " + LATE_NAME + " exit, " + LATE_DAYS[lateWeekdayOf(dates[i]) - 1] + "'s close" + lateSaleWhy(i); }
      return want;
    };
    // Its trades are marked on the price panel; another rule's (t) in its own.
    const latePanel = (t) => (lateWhy ? PRICE : t);
`;
  const dashboard = `    // Late-week SQQQ on the dashboard: its card, and today's call while its trade is open.
    if (res.signals && LATE_ON && lateSpan > 0) {
      const row = res.log[res.log.length - 1] || {}, inTrade = !!row.lateTrade;
      res.signals.cards = (res.signals.cards || []).concat([{ label: "Late-week " + LATE_NAME, icon: "clock", tone: inTrade ? "good" : "",
        value: inTrade ? "In a trade" : "Waiting",
        sub: inTrade ? LATE_NAME + " since " + row.lateTrade + ", " + LATE_SOLD : "buys at " + LATE_OUT + "'s close while the rules sit in cash",
        tip: "Trades the idle cash late in the week.\\nWhile the rules hold cash, " + LATE_NAME + " is bought at " + LATE_OUT + "'s close and sold at " + LATE_BACK + "'s"
          + (LATE_WEEKEND ? ", or before the weekend unless TQQQ is under its close on the buying day." : ".")
          + (LATE_RSI_SKIP ? "\\nA week that starts with TQQQ's RSI(" + LATE_RSI_DAYS + ") at " + LATE_RSI_LEVEL + " or under is skipped" + (LATE_LAG ? ", or taken for one day when SOXX's return over " + LATE_LAG_DAYS + " days is under QQQ's by more than " + LATE_LAG_BY + "%." : ".") : "")
          + (LATE_TREND ? "\\nOnly weeks that start with TQQQ under its " + LATE_TREND_DAYS + "-day median are taken." : "") }]);
      if (inTrade && res.signals.decision) {
        const d = res.signals.decision;
        res.signals.decision = { action: "Hold " + LATE_NAME, note: "Late-week trade since " + row.lateTrade + ", " + LATE_SOLD + "; the rules themselves are in cash", tone: "good",
          reasons: (d.reasons || []).concat([{ name: "Late-week " + LATE_NAME, val: "open since " + row.lateTrade, tag: "in · " + LATE_NAME, lean: "buy" }]) };
      }
    }
`;
  let t = replacedOnce(base, '    { section: "Execution & costs" },\n', params + '    { section: "Execution & costs" },\n', what('the costs section'));
  t = replacedOnce(t, '  columns: [\n', '  columns: [\n    { key: "lateTrade", label: "Late-week trade", tip: "The day the open late-week trade was bought, while the rule holds its fund. Blank otherwise." },\n', what('the columns list'));
  t = replacedOnce(t, RUN_HEAD_KEEPING, RUN_HEAD_KEEPING + top, what('the run method, one that keeps series (the rule\'s median and RSI are kept)'));
  t = replacedOnce(t, '    for (let i = p.startIdx; i <= p.endIdx; i++) {', setup + '    for (let i = p.startIdx; i <= p.endIdx; i++) {', what('the main loop'));
  t = replacedOnce(t, '      want = bigDay(i, want);\n', '      want = bigDay(i, want);\n      want = lateWeek(i, want);\n', what('the holding decision'));
  t = replacedOnce(t, '      const trigger = dipPanel(bigPanel(i, soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i))));\n', '      const trigger = latePanel(dipPanel(bigPanel(i, soxlSwitch ? SOXL_PANEL : tmPanel(triggerAt(i)))));\n', what('the trade panel'));
  // A trade's reason: the late-week rule's on its buy; on its exit its own, then why the rules hold cash; else as before.
  t = replacedOnce(t, '    const reason = (i, w) => bigWhy ? bigWhy : !dipWhy ? ruleReason(i, w) : dipOut ? dipWhy + "; " + ruleReason(i, w)\n',
    '    const reason = (i, w) => !lateWhy ? rulesReason(i, w) : lateOut ? lateWhy + "; " + rulesReason(i, w) : lateWhy;\n'
    + '    const rulesReason = (i, w) => bigWhy ? bigWhy : !dipWhy ? ruleReason(i, w) : dipOut ? dipWhy + "; " + ruleReason(i, w)\n', what('the trade reason'));
  t = replacedOnce(t, '          dipTrade: dipOn ? dates[dip.since[i]] : null,\n', '          dipTrade: dipOn ? dates[dip.since[i]] : null,\n          lateTrade: lateOn ? lateSince : null,\n', what('the log row'));
  if (!t.endsWith('    return res;\n  }\n}')) throw new Error(what('the text must end with its dashboard'));
  return t.slice(0, -'    return res;\n  }\n}'.length) + dashboard + '    return res;\n  }\n}';
}
const FIT_LATE_WEEK = { name: "SOXL, TQQQ, QQQ - 1983 fit", fund: "sqqq", outDay: 3, backDay: 1, weekend: true, rsiSkip: false, lag: true, trend: true, trendDays: 40,
  trendTip: "On here, at 40 days.",
  tip: "Trades the idle cash late in the week.\\nWhile the rules hold cash, it buys a fund at one weekday's close and sells it at another's." };
CODE[53] = withLateWeekCash(CODE[53], FIT_LATE_WEEK);
// ===== #53: the defaults of 24 November 2026 (the user, pasting the settings of their copy after a
// Fit that day: "set these defaults for fit"). Twenty-one settings moved, the late-week trade's three
// through its own spec above. Steady fit (#71) was built from this strategy's text before these are
// applied and keeps the values it had.
// Lump sum, Q1 2010 to Q4 2025: 170.1% a year (max drawdown 60.7%, August 2022 to January 2023;
// worst 12 months -33.7%) against 253.9% (51.9%, -21.9%) at the defaults before; 2010-17 102.7%
// against 118.0%, 2018-25 259.7% against 474.3%; behind in 11 of those 16 years. 2026 to 23 November
// up 771% against 587%. Over the long history, on reconstructed prices before 2010, they are ahead:
// 1953-2025 56.8% a year against 38.1%, 1983-2025 104.7% against 78.9%, 1986-2009 78.9% against
// 28.0%. A fit of the whole chart: it gives up the years since 2010 for the ones before. The card
// says so (js/strategy-library.js).
// Later that day the user ran "Best CAGR, round numbers" on those and asked for its result ("Also
// set these defaults", with the panel's list of nine changes): lookback 585 days with the start
// averaged over ±55 (555, ±65); ceiling at 110% into SQQQ for at most 65 days (105% into cash); SQQQ
// 9 days at most (3); Month-end dip on the 3rd to last day at 60% under the high (5th, 55%); and a
// switch between two funds at one close, where every default before spread it over two days.
// Lump sum, Q1 2010 to Q4 2025: 202.0% a year (max drawdown 52.4%, July 2024 to January 2025; worst
// 12 months -7.5%) against 170.1% (60.7%, -33.7%); 2010-17 108.8% against 102.7%, 2018-25 336.7%
// against 259.7%; 2026 to 23 November up 1,097% against 771%. 1953-2025 58.3% against 56.8%,
// 1983-2025 108.6% against 104.7%, 1986-2009 72.9% against 78.9%. With the two-day switch kept:
// 190.8% (52.4%, -21.2%), 2026 up 753%.
const FIT_DEFAULTS_2026_11_24 = {
  lookbackDays: 585, startAvgDays: 55, topLead: 110, topHold: "sqqq", topDays: 65, backLead: 30, bearSlope: 999, bearCloses: 35,
  overWindow: 245, sqqqMaxDays: 9, soxlLeadDays: 330, soxlLeadEnter: -75, soxlLeadExit: 325, soxlPile: false,
  bigDrop: 20, dipDay: 3, dipUnder: 60, dipSellDay: 4, splitDays: false };
CODE[53] = withDefaults(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit", defaults: FIT_DEFAULTS_2026_11_24 });
// ===== #74: "SOXL, TQQQ - 2010-2025 fit" (the user, 2026-11-24, after fitting their copy of #53 on Q1
// 2010 to Q4 2025: "create new strategy, call it 2010-2025 fit", then the copy's whole panel: "here ,
// call it soxl,tqqq - 2010-2025 fit") =====
// #53's rules with sixteen defaults moved, fifteen of them to that panel's values: the start averaged
// over ±60 days; SQQQ at the ceiling for 10 days; the bear exit 25% under the median, only while the
// median falls; no limit on days in SQQQ; SOXL's lead over 360 days, held from under -20% until over
// 150%; Big days out after a rise of 8.5%; the Month-end dip from the 10th to last day to the first of
// the next month; the late-week trade in SOXS, with the RSI skip over 7 days and a 45-day down trend.
// The panel read CAGR 304.3%, max drawdown 47.2% (24 April to 31 May 2019), end $532.0T: these values
// with $80K and $3K a month give $532.0T and that drawdown to the day. The numbers are on the card
// (js/strategy-library.js). It is fitted on the years strategies are judged on here, so those years
// are no test of it: the card says so.
// One value is not the panel's: "Go back to TQQQ once the lead is down to" is 40%, where the panel had
// 30% (the user, the same day, on seeing where 30% sits: "ok do 40%"). Four times since 2010 the lead
// bottomed between 27% and 30% (June 2012, December 2018, April 2022, April 2025), and 30% caught each
// by 0.5 to 2.6 points: at 27% the buy of 8 April 2025 is missed and the fit makes 242% a year in place
// of 300%. From 28% to 45% it makes 281% to 302% with the same drawdown.
// Three texts of #53's late-week settings state facts of #53's own trades; #74 carries its own.
const FIT_2010_2025 = "10-25 - SOXL, TQQQ, QQQ";   // was "SOXL, TQQQ - 2010-2025 fit" until 26 November 2026, then "10-25 - SOXL, TQQQ" until 29 November (the user: the counterpart of "84-25 - SOXL, TQQQ, QQQ" should have the same name)
// Since 27 November 2026 the user's pick on the map of 2010-2025 ("also set this as default for a 10-25 strategy"; the
// map: CAGR 353.9%, max drawdown 37.6%), 26 settings moved from the fit of 24 November; 29 differ from #53's. With $80K
// and $3K a month these make a money-weighted 353.2% a year with a 37.6% max drawdown; $100K lump sum 347.7% (41.2%)
// against 287.4% (47.2%) at the settings before. The card has the rest.
// Since 28 November 2026 the user's second pick that day on the same map ("found even better"; the first, "set default for
// this", made $100K lump sum 371.2%, 39.9%), 24 settings moved from the ones before that day: the lookback 500 days (579),
// the start over ±67 (96); the ceiling 133% (109%), SQQQ there 20 days (9), back at 21% (29%); the bear exit 28% under the
// median (25.5%) while it rises less than 0% a year (21%); overextended at 56% (53.5%) over a 253-day median (234); SQQQ
// 85 days at most (42); the NFCI veto at 1.22 (0.5); SOXL's lead turned down 50 points (40) once its high is over 0%
// (40%); Big days out after a rise of 8.5% (10%), in after a fall of 16.5% (20%); the Month-end dip from 51.5% to 73.5%
// under the high (34% to 69%), sold on the next month's 4th day (1st); the late-week fund sold at Tuesday's close
// (Monday's), the RSI over 18 days (6) at 42 (41.5), the lagging week over 15 days (17) by more than 1% (0.5%), the down
// trend off (on). 33 differ from #53's. $100K lump sum 383.3% a year, max drawdown 39.9% (347.7%, 41.2% before), the
// map's; with $80K and $3K a month 387.8%, 37.9% (353.9%, 37.6%).
// The user's third pick on the map of 2010-2025, 29 November 2026 ("set these two as defaults"), 22 moved (the ones before in
// brackets): SQQQ at the ceiling 18 days (20), back at 13% (21%), overextended at 55.5% (56%), SQQQ at most 30 days (85),
// the credit veto 0.98 (1.22); the SOXL lead over 420 days (340) from under -55% (-35%), turned down at 70 points (50) once
// its high is over 100% (0%), the SOXL pile off (on); Big days 8.6% up (8.5%); the month-end dip
// on the 3rd to last day (4th) and not at 81.5% or more under (73.5%); the late-week trade back on Monday (Tuesday), its RSI
// over 43 days (18) at 42.5 (42), its lag over 7 days (15); SOXL after no run-up on (off), read on GLD at 29.5% above its
// closes 325 and 550 trading days back.
// The user's fourth pick on that map, 3 December 2026 ("set these three as default"), run at 0.1% a trade and shipped at
// the library's 0.02%: 7 moved (the ones before in brackets): back from the ceiling at 18% (13%); overextended at 55.2%
// (55.5%); SOXL from under -56% (-55%), back to TQQQ when the lead turns down 45 points (70); the late-week lag over 14
// days (7); the run-up at 28.5% (29.5%) over its closes 325 and 528 back (550). $100K once at 0.1%, the map's: 433.5% a
// year (418.4%), max drawdown 47.2% (47.2%). #133 names all seven, so it keeps its own.
const FIT_2010_2025_DEFAULTS = {
  lookbackDays: 500, startAvgDays: 67, topLead: 133, topDays: 18, backLead: 18, bearUnder: 28, bearSlope: 0, bearCloses: 40, overPct: 55.2, overWindow: 253, sqqqMaxDays: 30, nfciVeto: 0.98,
  soxlLeadDays: 420, soxlLeadEnter: -56, soxlLeadExit: 150, soxlSell: "turn", soxlTrail: 45, soxlTrailFrom: 100, soxlPile: false,
  bigRise: 8.6, bigDrop: 16.5, dipDay: 3, dipUnder: 51.5, dipUnderMax: 81.5, dipSellDay: 4, lateFund: "soxs", lateBackDay: 1, lateRsiSkip: true, lateRsiDays: 43, lateRsiLevel: 42.5, lateLagDays: 14, lateLagBy: 1, lateTrend: false, lateTrendDays: 37,
  runUpSoxl: true, runUpSignal: "gld", runUpLevel: 28.5, runUpNear: 325, runUpFar: 528 };
const FIT_2010_2025_LATE_WEEK = { section: "Late-week SOXS", trendTip: "Off here.",
  tip: "Trades the idle cash late in the week.\\nWhile the rules hold cash, it buys a fund at one weekday's close and sells it at another's." };
// ===== SOXL while semis are cheap (withRunUpSoxl), from Bare Run-up switch =====
// The user, 29 November 2026: "that bare run up switch had interesting edge ... try to integrate strength in our
// frontier strategies where it matches in their weaknesses", then "If we are integrating it either in 10-25 or 84-25
// strategies, their counterparts should also get it", "Ok, let's integrate", "override it". Run-up switch's strongest
// state: SOXL while SOXX is no more than 21.5% above both its closes 294 and 440 trading days back made 324.6% a year
// on 2010-2025. Here that state turns the strategy's final TQQQ (its rules', a Monday or Big-days trade, a late-week
// trade) into SOXL. On the holdings of 2010-2025 (scratchpad mixbt/runup-*.cjs): 10-25 - TQQQ-QQQ floor turns +40.9
// points a year at no extra drawdown, 84-25 - TQQQ-QQQ floor turns +25.1, 84-25 - SOXL, TQQQ, QQQ +28.3; across 45
// nudged signals (lookbacks +-10%, level 16.5-26.5%) at worst +20.4, +12.2 and +10.9, and up in both halves. On
// 10-25 - SOXL, TQQQ it lost 9.1 points (its own lead rule already picks SOXL), so it came in off there. Off, a
// strategy trades as before, row for row. The user's map picks of 29 November ("set these two as defaults") put the
// 10-25 pair on other readings: 10-25 - TQQQ-QQQ floor turns on SOXL at 39% over its closes 50 and 420 back, and
// 10-25 - SOXL, TQQQ, QQQ on, read on GLD at 29.5% over its closes 325 and 550 back. The user's 84-25 picks later that
// day read it on QLD at 44.5% over 175 and 325 back (84-25 - TQQQ-QQQ floor turns) and on SSO at 1% over 126 and 175
// back (84-25 - SOXL, TQQQ, QQQ).
const RU_DAYS = [50, 63, 84, 100, 126, 150, 175, 200, 225, 252, 275, 294, 300, 325, 350, 378, 400, 420, 440, 460, 480, 504, 550, 600, 650, 700, 756];
const RU_FUNDS = ["soxx", "soxl", "qqq", "tqqq", "spy", "sso", "qld", "spxl", "gld", "brkb"];
function withRunUpSoxl(base, spec) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withRunUpSoxl(${spec.name}): ${what} must appear exactly once in the base`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  const on = { runUpSoxl: true };
  const params = `,
    { section: "SOXL after no run-up", switch: true },
    { id: "runUpSoxl", label: "SOXL while the fund has not run up", tip: "Yes: SOXL is held wherever the strategy would hold TQQQ, while the fund below has not run up.\\nNot run up: no more than the level above both its past closes.\\nFrom Bare Run-up switch, whose strongest state this is.", text: "Hold SOXL instead of TQQQ while the fund below has not run up: {}.", type: "bool", default: false, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "runUpSignal", label: "Run-up read on", tip: "The fund whose past closes say whether it has run up.", text: "Not run up: {}'s close is no more than", when: ${JSON.stringify(on)}, default: "soxx", options: ${JSON.stringify(RU_FUNDS.map(f => ({ value: f, label: f.toUpperCase() })))} },
    { id: "runUpLevel", label: "Above by no more than (%)", tip: "How far above its past closes the fund can be without counting as run up.", text: "{} above both its close", unit: "%", when: ${JSON.stringify(on)}, default: 21.5, options: ${JSON.stringify(Array.from({ length: 121 }, (_, k) => k / 2))} },
    { id: "runUpNear", label: "Nearer close (trading days back)", tip: "How many trading days back the nearer past close is.", text: "{} trading days back", when: ${JSON.stringify(on)}, default: 294, options: ${JSON.stringify(RU_DAYS)} },
    { id: "runUpFar", label: "Farther close (trading days back)", tip: "How many trading days back the farther past close is.", text: "and its close {} days back.", when: ${JSON.stringify(on)}, default: 440, options: ${JSON.stringify(RU_DAYS)} }`;
  let t = once(base, '\n  ],\n  columns: [', params + '\n  ],\n  columns: [', 'the end of the settings');
  const priceLine = '    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);\n';
  t = once(t, priceLine, priceLine + `    // SOXL after no run-up (withRunUpSoxl): the fund's close no more than the level above both past closes.
    const RU_ON = p.runUpSoxl === true, RU_SIG_ID = p.runUpSignal || "soxx", RU_SIG = data[RU_SIG_ID];
    const RU_NEAR = Math.max(1, Math.round(+p.runUpNear || 294)), RU_FAR = Math.max(1, Math.round(+p.runUpFar || 440)), RU_LEVEL = p.runUpLevel == null ? 21.5 : +p.runUpLevel;
    if (RU_ON && !RU_SIG) throw new Error("No prices for " + RU_SIG_ID.toUpperCase() + " (data." + RU_SIG_ID + ")");
    const ruAbove = (i, L) => (i - L >= 0 && RU_SIG[i] > 0 && RU_SIG[i - L] > 0 ? (RU_SIG[i] / RU_SIG[i - L] - 1) * 100 : null);
    const ruCheap = (i) => { if (!RU_ON) return false; const a = ruAbove(i, RU_NEAR), b = ruAbove(i, RU_FAR); return a !== null && b !== null && !(a > RU_LEVEL) && !(b > RU_LEVEL); };
`, 'the price lookup');
  const swap = '      if (want === "tqqq" && ruCheap(i) && priceOf("soxl", i) > 0) want = "soxl";\n';
  if (t.includes('      want = lateWeek(i, want);\n')) t = once(t, '      want = lateWeek(i, want);\n', '      want = lateWeek(i, want);\n' + swap, 'the last holding step');
  else t = once(t, '      const want = bigDay(i, tmHold(i, capSq(i, wantNow(i))));\n', '      let want = bigDay(i, tmHold(i, capSq(i, wantNow(i))));\n' + swap, 'the holding decision');
  // The trade's reason: why SOXL, then the rules' own reason (for TQQQ, when the cheap semis alone made it SOXL).
  const r = t.indexOf('const reason = (i, w) => ');
  if (r < 0 || t.indexOf('const reason = (i, w) => ', r + 1) >= 0) throw new Error(`withRunUpSoxl(${spec.name}): the trade reason must appear exactly once in the base`);
  const lineStart = t.lastIndexOf('\n', r) + 1, indent = t.slice(lineStart, r), lineEnd = t.indexOf('\n', r) + 1;
  t = t.slice(0, r) + 'const reasonBeforeRunUp = (i, w) => ' + t.slice(r + 'const reason = (i, w) => '.length, lineEnd)
    + indent + 'const reason = (i, w) => w === "soxl" && ruCheap(i) ? RU_SIG_ID.toUpperCase() + " has not run up: " + ruAbove(i, RU_NEAR).toFixed(1) + "% above its close " + RU_NEAR + " trading days back and " + ruAbove(i, RU_FAR).toFixed(1) + "% above " + RU_FAR + " back, both no more than " + RU_LEVEL + "%; " + reasonBeforeRunUp(i, typeof soxlOnAt !== "undefined" && soxlOnAt[i] ? w : "tqqq") : reasonBeforeRunUp(i, w);\n'
    + t.slice(lineEnd);
  t = once(t, 'action: action, note: note,', 'action: action, note: note, ruNear: RU_ON ? ruAbove(i, RU_NEAR) : null, ruFar: RU_ON ? ruAbove(i, RU_FAR) : null, ruLevel: RU_ON ? RU_LEVEL : null,', 'the log row');
  if (!t.endsWith('    return res;\n  }\n}')) throw new Error(`withRunUpSoxl(${spec.name}): the base must end with its result`);
  return t.slice(0, -'    return res;\n  }\n}'.length)
    // The chart's panel, from the settings: this end can sit in a wrapper outside the run that read them.
    + '    if (p.runUpSoxl === true) { const ruName = (p.runUpSignal || "soxx").toUpperCase(); res.lines.push({ key: "ruNear", label: ruName + " above its close " + Math.max(1, Math.round(+p.runUpNear || 294)) + " days back", unit: "%", group: "Run-up" }, { key: "ruFar", label: ruName + " above its close " + Math.max(1, Math.round(+p.runUpFar || 440)) + " days back", unit: "%", group: "Run-up" }, { key: "ruLevel", label: "Run up over", unit: "%", group: "Run-up" }); }\n'
    + '    return res;\n  }\n}';
}
// Fit gets the setting, off, so its copies below (#74, #76) are built with it; #76 turns it on.
CODE[53] = withRunUpSoxl(CODE[53], { name: "SOXL, TQQQ, QQQ - 1983 fit" });
// A late-week text as #53's spec writes it into the settings, and as #74's does. (The weekend check's tip quoted each
// copy's own Monday averages until 29 November 2026; no tip quotes study figures since.)
const lateWeekTexts = (late) => [
  `{ section: "${late.section}", switch: true, tip: "${late.tip}" }`,
  late.trendTip];
// #53 with other defaults, its two late-week texts swapped for the copy's own (#74, #76).
const fitWithDefaults = (n, name, defaults, late) => lateWeekTexts(Object.assign({ section: "Late-week SQQQ" }, FIT_LATE_WEEK)).reduce(
  (text, was, k) => replacedOnce(text, was, lateWeekTexts(late)[k], `#${n}: #53's late-week text ${k + 1}`),
  withDefaults(CODE[53], { name, defaults }));
CODE[74] = fitWithDefaults(74, FIT_2010_2025, FIT_2010_2025_DEFAULTS, FIT_2010_2025_LATE_WEEK);
// ===== #76: "SOXL, TQQQ, QQQ - 1984-2025 fit" (the user, 2026-11-26, pasting the Fit note and the panel of their
// copy of #53 after a pick on the map of 1984 to 2025: "Set a new 1984-2025 strategy and remove all others soxl
// tqqq qqq strategies that were fit on 1983 today"; #53 is off the catalog since, js/strategy-library.js) =====
// #53's rules with 28 settings moved. The first pick moved 26; later that day the user set a second pick on the same
// map as the defaults ("set this as default": "From the map: 20 settings changed. CAGR 144.4% → 154.3%, max drawdown
// 54.5% → 54.7%"): lookback 555 days with the start averaged over ±49; ceiling at 132% into SQQQ for at most 63
// days, back at 27%; the bear exit 29.5% under the median, only while the median rises less than 10% a year, after
// 7 closes; overextended at 67.5% over a 249-day median; SQQQ 3 days at most; NFCI over 0.27; SOXL's lead over 220
// days, held from under 10% until it turns down 65 points once its high is over -15%, and only at closes with SOXL
// over its 100-day average; the late-week lagging week over 11 days by more than 4.5%, the down trend on a 38-day
// median. From the first pick: Big days 14.5% up, 21.5% down; the Month-end dip from 33% to 68% under the high, sold
// on the next month's first day; the late-week RSI skip at 29.5. These values give the note's max drawdown on 1984
// to 2025, 54.7%, to the decimal, and with $80K and $3K a month a money-weighted 154.2% a year (the note: 154.3%).
// The numbers are on the card. It is fitted on 1984 to 2025, so those years are no test of it.
// The user's third pick on the same map, 29 November 2026 ("set these as defaults"), 20 moved (the ones before in
// brackets): the lookback 563 days (555), ±55 (49); the ceiling 126% (132%), SQQQ there with no limit (63 days), back at
// 28% (27%); SQQQ 14 days at most (3); NFCI over 0.276 (0.27); SOXL's lead over 330 days (220), held from under 20% (10%)
// until it turns down 55 points (65) once its high is over 20% (-15%), only at closes with SOXL over its 200-day average
// (100-day); Big days 10% up (14.5%); the Month-end dip not at 88.5% or more under the high (68%); the late-week RSI
// skip at 29.7 (29.5), the lagging week by more than 5% (4.5%); the run-up read on SSO (SOXX) at 1% (21.5%) above its
// closes 126 (294) and 175 (440) back. The screenshot did not show the map's own numbers.
// The user's fourth pick on that map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade,
// shipped at the library's 0.02%: the lookback 564 days (563) with the start averaged over ±52 (55); SQQQ 16 days at
// most (14); SOXL from a lead under 22% (20%); the run-up against SSO's close 119 trading days back (126). The map's
// measure: 177.6% a year (174.7%), max drawdown 53.4% (53.4%).
const FIT_1984_2025 = "84-25 - SOXL, TQQQ, QQQ";   // was "SOXL, TQQQ, QQQ - 1984-2025 fit", then "1984 - SOXL, TQQQ, QQQ", on 26 November 2026
const FIT_1984_2025_DEFAULTS = {
  lookbackDays: 564, startAvgDays: 52, topLead: 126, topDays: 0, backLead: 28, bearUnder: 29.5, bearSlope: 10, bearCloses: 7, overPct: 67.5, overWindow: 249,
  sqqqMaxDays: 16, nfciVeto: 0.276, soxlLeadDays: 330, soxlLeadEnter: 22, soxlSell: "turn", soxlTrail: 55, soxlTrailFrom: 20, soxlConfirm: 200, bigRise: 10, bigDrop: 21.5,
  dipUnder: 33, dipUnderMax: 88.5, dipSellDay: 1, lateRsiSkip: true, lateRsiLevel: 29.7, lateLagDays: 11, lateLagBy: 5, lateTrendDays: 38,
  // SOXL after no run-up (withRunUpSoxl), on since 29 November 2026; read on SSO at the third pick.
  runUpSoxl: true, runUpSignal: "sso", runUpLevel: 1, runUpNear: 119, runUpFar: 175 };
const FIT_1984_2025_LATE_WEEK = { section: "Late-week SQQQ", trendTip: "On here, at 38 days.",
  tip: "Trades the idle cash late in the week.\\nWhile the rules hold cash, it buys a fund at one weekday's close and sells it at another's." };
CODE[76] = fitWithDefaults(76, FIT_1984_2025, FIT_1984_2025_DEFAULTS, FIT_1984_2025_LATE_WEEK);
// ===== #133: "68-25 - SOXL, TQQQ, QQQ" (the user, 2026-12-01: "create new strategy, call it 68-25 soxl, tqqq, qqq with
// these parameters", pasting the panel of their copy of #74 with the note of a pick on the map of 1968 to 2025: "From the
// map: 31 settings changed. CAGR 59.2% → 108.7%, max drawdown 99.3% → 64.2%. A setting 10% off: at worst CAGR 89.3%,
// max drawdown 83.6%.") =====
// #74's settings with those 31 moved: the lookback 460 days with the start averaged over ±15; the ceiling at 124%, SQQQ
// there for at most 6 days, back at 50%; the bear exit 7.5% under the median, only while it rises less than 23% a year,
// after 11 closes; overextended at 55% over a 252-day median; SQQQ 2 days at most; the credit veto over 0.17; SOXL from a
// lead under -65% until it turns down 130 points once its high is over 90%, and only at closes with SOXL over its 10-day
// average; Big days 9.5% up, 22.5% down; the Month-end dip at any depth under 90.5%, sold on the next month's 3rd day;
// the late-week SOXS bought at Thursday's close, its RSI over 54 days at 34.5, its lagging week over 2 days by more than
// 0.5%; each switch over two days; SOXL after no run-up read on SPY at 32.5% over its closes 440 and 700 trading days
// back. It is fitted on 1968 to 2025, so those years are no test of it.
const FIT_1968_2025 = "68-25 - SOXL, TQQQ, QQQ";
// The user's next pick on that map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade, shipped at
// the library's 0.02%: the bear exit 7% under the median (7.5%), only while it rises less than 29% a year (23%), after 16
// closes (11); overextended at 55.4% (55%); Big days 9.8% up (9.5%); the Month-end dip not at 90.4% or more under (90.5%);
// the run-up at 32.4% (32.5%) over SPY's closes 438 (440) and 700 back. The map's measure: 104.1% a year (102.3%), max
// drawdown 66.2% (73.3%).
const FIT_1968_2025_DEFAULTS = Object.assign({}, FIT_2010_2025_DEFAULTS, {
  lookbackDays: 460, startAvgDays: 15, topLead: 124, topDays: 6, backLead: 50, bearUnder: 7, bearSlope: 29, bearCloses: 16, overPct: 55.4, overWindow: 252, sqqqMaxDays: 2, nfciVeto: 0.17,
  soxlLeadEnter: -65, soxlTrail: 130, soxlTrailFrom: 90, soxlConfirm: 10, bigRise: 9.8, bigDrop: 22.5, dipUnder: 0, dipUnderMax: 90.4, dipSellDay: 3,
  lateOutDay: 4, lateRsiDays: 54, lateRsiLevel: 34.5, lateLagDays: 2, lateLagBy: 0.5, splitDays: true, runUpSignal: "spy", runUpLevel: 32.4, runUpNear: 438, runUpFar: 700 });
// The late-week texts are #74's: the same SOXS trade with the down trend off.
CODE[133] = fitWithDefaults(133, FIT_1968_2025, FIT_1968_2025_DEFAULTS, FIT_2010_2025_LATE_WEEK);
// Steady fit with it, Q1 2010 to Q4 2025: 155.6% a year to 175.5% with the same 39.3% drawdown
// (2010-17 91.1% to 94.7%, 2018-25 241.6% to 289.7%), 2026 the same. It is less steady with it:
// the worst 12 months go from -4.0% to -35.1% (May 2014 to May 2015), and 2015 and 2021 make 8%
// each where they made 34% and 73%. 254 trades, 48% of them up, 0.8% each on average (Steady
// fit sits in cash more than Fit: 2014 has 41 trades, 2021 39). Better in 8 of 17 years, worse
// in 5. Its tip and its card say so.
CODE[71] = withLateWeekCash(CODE[71], { name: STEADY_FIT, fund: "sqqq", outDay: 3, backDay: 1, weekend: true, rsiSkip: true, lag: true, trend: false, trendDays: 30,
  trendTip: "Off here.\\nWith it on: 194.6% a year since 2010 instead of 202.4%, and worst 12 months of −4% instead of −39%.",
  tip: "Trades the idle cash late in the week.\\nWhile the rules hold cash, it buys a fund at one weekday's close and sells it at another's.\\nHere it adds 47 points a year, but the worst 12 months go from −4% to −39%." });

// ===== #55 Seasonal TQQQ, #56 Donchian breakout + ATR stop (the user, 2026-11-09:
// "let's include 2x4", from a search for leveraged-fund strategies the library
// lacked: a calendar rule and a price-channel trend rule, both new mechanisms
// here). Both keep their books like #12/#22 (lev, cash, sh) so the shared
// withdrawal and logging snippets apply.
const MONTH_OPTIONS_SRC = JSON.stringify(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((label, k) => ({ value: k + 1, label })));
// Seasonal TQQQ: the Halloween indicator (Bouman & Jacobsen 2002: November to
// April beats May to October in most markets) and the turn-of-the-month effect
// (Lakonishok & Smidt 1988: the last and first few trading days carry most of
// the month's return), on TQQQ. The window is decided from the calendar alone,
// at the close before each day: hold TQQQ while tomorrow is inside the window,
// cash or QQQ outside it. A switch between two funds takes two days (sell at
// one close, buy at the next) unless "One trade per day" is No. Since 26
// November 2026 the season is the user's pick on the map of 2010-2025 ("set
// this as default"): May through November, cash outside, the Halloween months
// turned around. It was the fit over every month pair and both parking choices,
// October through July (43.3% a year, drawdown 75%, before the trading cost and
// cash interest; the Halloween months November through April made 15.3%). The
// turn's defaults stay the published last 1 and first 3 days: its own fit ran to
// "nearly always in". Since 27 November 2026 the season is the user's pick on the
// map of 2010-2025 rerun with the drawdown taken at every close ("add these three
// too"): July alone, QQQ outside, a switch at one close (27.4% a year with $80K and
// $3K a month, max drawdown 32.4%; May to November with cash made 36.0% with 59.2%). Since 30 November 2026 the
// season is the user's next pick on that map ("set this as default"): May to August, QQQ outside, a switch at one
// close (34.1% a year with $80K and $3K a month, max drawdown 53.4%). Since 2 December 2026 the season is July alone
// again, the user's pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02% ("set this as
// default"): 26.7% a year, max drawdown 32.7% on that map ($100K once; May to August 29.4%, 53.6%).
CODE[55] = `{
  name: "Seasonal TQQQ",
  params: [
    { id: "pattern", label: "Pattern", tip: "The season: TQQQ from the first trading day of the start month to the last of the end month.\\nThe turn: TQQQ through the last few trading days of every month and the first few of the next.", text: "Hold TQQQ by the calendar: {}.", default: "season", options: [
      { value: "season", label: "the season, start month to end month" }, { value: "turn", label: "the turn of every month" } ] },
    { id: "startMonth", label: "Season starts", tip: "The first month of the TQQQ season.\\nThe Halloween indicator buys at the end of October.", text: "The season runs from the first trading day of {}", default: 7, options: ${MONTH_OPTIONS_SRC} },
    { id: "endMonth", label: "Season ends", tip: "The last month of the TQQQ season.\\nThe Halloween indicator sells at the end of April.", text: "to the last trading day of {}.", default: 7, options: ${MONTH_OPTIONS_SRC} },
    { id: "tomBefore", label: "Turn: last days of a month", tip: "With the turn pattern: how many of a month's last trading days TQQQ is held through.", text: "With the turn pattern, hold TQQQ through the last {} trading days of a month", default: 1, options: Array.from({ length: 11 }, (_, k) => k) },
    { id: "tomAfter", label: "Turn: first days of a month", tip: "With the turn pattern: how many of the next month's first trading days TQQQ is held through.", text: "and the first {} trading days of the next.", default: 3, options: Array.from({ length: 11 }, (_, k) => k) },
    { id: "offHold", label: "Outside the window", tip: "What the money is in outside the TQQQ window.", text: "Outside the window hold {}.", default: "qqq", options: [
      { value: "cash", label: "cash" }, { value: "qqq", label: "QQQ" } ] },
    { id: "splitDays", label: "One trade per day", tip: "Yes: a switch between TQQQ and QQQ sells today and buys tomorrow.\\nNo: both at one close.", text: "Spread a switch between two funds over two days: {}.", type: "bool", default: false, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] }
  ],
  columns: [{ key: "inWindow", label: "TQQQ window", tip: "1 while the calendar window holds TQQQ, 0 outside it." }],
  run(data, p) {
    const log = [], lev = data.tqqq, park = data.qqq, dates = data.dates, n = dates.length;
    const PATTERN = p.pattern || "season", M0 = +p.startMonth || 11, M1 = +p.endMonth || 4;
    const B = Math.max(0, Math.round(+p.tomBefore || 0)), A = Math.max(0, Math.round(+p.tomAfter || 0)), OFF = p.offHold || "cash";
    // Each trading day's rank from its month's start (1 = the first) and from its end (0 = the last). The
    // end rank of a day the data has not reached counts the calendar's weekdays left in the month.
    const fromStart = new Int32Array(n), fromEnd = new Int32Array(n);
    for (let i = 0; i < n; i++) fromStart[i] = i > 0 && dates[i - 1].slice(0, 7) === dates[i].slice(0, 7) ? fromStart[i - 1] + 1 : 1;
    for (let i = n - 1; i >= 0; i--) {
      if (i + 1 < n && dates[i + 1].slice(0, 7) === dates[i].slice(0, 7)) fromEnd[i] = fromEnd[i + 1] + 1;
      else if (i + 1 < n) fromEnd[i] = 0;
      else { let c = 0; const d = new Date(dates[i] + "T00:00:00Z"); for (let k = 1; k <= 31; k++) { const e = new Date(d.getTime() + k * 86400000); if (e.getUTCMonth() !== d.getUTCMonth()) break; const w = e.getUTCDay(); if (w !== 0 && w !== 6) c++; } fromEnd[i] = c; }
    }
    const monthIn = (m) => M0 <= M1 ? (m >= M0 && m <= M1) : (m >= M0 || m <= M1);
    // Is trading day i inside the TQQQ window? Day n (tomorrow, past the data) is read from the calendar.
    const inWindow = (i) => {
      if (i >= n) { const d = new Date(dates[n - 1] + "T00:00:00Z"); let e = d; do { e = new Date(e.getTime() + 86400000); } while (e.getUTCDay() === 0 || e.getUTCDay() === 6); if (PATTERN !== "turn") return monthIn(e.getUTCMonth() + 1); return e.getUTCMonth() !== d.getUTCMonth() ? 1 <= A : fromEnd[n - 1] - 1 < B; }
      if (PATTERN === "turn") return fromEnd[i] < B || fromStart[i] <= A;
      return monthIn(+dates[i].slice(5, 7));
    };
    const wantAt = (i) => inWindow(i + 1) ? "TQQQ" : OFF === "qqq" ? "QQQ" : "CASH";
    const priceOf = (h, i) => h === "TQQQ" ? lev[i] : h === "QQQ" ? park[i] : 0;
    let cash = p.initial, sh = 0, held = "CASH", pending = null, prevMonth = null;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = dates[i].slice(0, 7), heldPx = priceOf(held, i);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[dates[i]]) {
        const amt = p.contributions[dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${sellToCoverSnippet([['sh', 'heldPx']])}
      }
      prevMonth = month;
      const want = wantAt(i), windowNow = inWindow(i + 1) ? 1 : 0;
      const why = PATTERN === "turn" ? "the turn of the month" : "the season";
      if (pending) {   // second day of a switch: buy what the calendar wants now
        if (want !== "CASH" && priceOf(want, i) > 0) { sh = cash / priceOf(want, i); cash = 0; held = want; action = "buy"; note = "Bought " + want + ": second day of the switch"; }
        pending = null;
      } else if (want !== held) {
        if (held !== "CASH") { cash += sh * heldPx; sh = 0; action = "sell"; note = "Sold " + held + ": " + (want === "CASH" ? why + " is over" : held === "TQQQ" ? why + " is over; " + want + " is bought " + (p.splitDays === false ? "now" : "tomorrow") : "the TQQQ window opens; TQQQ is bought " + (p.splitDays === false ? "now" : "tomorrow")); held = "CASH";
          if (want !== "CASH") { if (p.splitDays === false && priceOf(want, i) > 0) { sh = cash / priceOf(want, i); cash = 0; held = want; } else pending = want; } }
        else if (priceOf(want, i) > 0) { sh = cash / priceOf(want, i); cash = 0; held = want; action = "buy"; note = "Bought " + want + ": " + (want === "TQQQ" ? "the TQQQ window opens" : "outside the window"); }
      } else if (held !== "CASH" && cash > 0 && heldPx > 0) { sh += cash / heldPx; cash = 0; }
      const px = lev[i], value = sh * priceOf(held, i) + cash;
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: dates[i], value: value, price: px, contributed: contributed, action: action, held: held, note: note, inWindow: windowNow });
    }
    return { log, lines: [{ key: "price", label: "TQQQ price" }] };
  }
}`;
// Donchian breakout with an ATR trailing stop: the Turtle rules (Dennis and
// Eckhardt, 1983; Faith, Way of the Turtle) on TQQQ, read at the close. Buy
// when TQQQ closes above its highest close of the last N days; sell when it
// closes under its lowest close of the last M days or under a stop trailing
// K average daily moves below the highest close since the entry. The channels
// and the average move use closes only (a true range needs highs and lows,
// which the reconstruction before 1985 does not have), so the rule reads the
// same on every day of the chart. Its position before the Entry is replayed
// without trades, so a moved Entry inside a trend starts long. Since 26
// November 2026 the defaults are the user's pick on the map of 2010-2025 ("set
// this default"): a 19-day breakout, a 40-day exit, a stop 4.5 average moves
// below the peak, the moves over 5 days (34.4% a year, drawdown 36%, with the
// cost and cash interest). They were the fit over the option grids: a 15-day
// breakout, a 100-day exit, no stop (37.6% a year, drawdown 81%, before the cost
// and interest); the Turtles' 55/20 with a 3-move stop made 3.0%, 20/10 with a
// 2-move stop 9.2%. Since 27 November 2026 the stop is 4.6 moves, the user's pick on the
// map rerun with the drawdown taken at every close ("add these three too"; 37.0% a year
// with $80K and $3K a month, max drawdown 32.3%; 4.5 made 36.3% with 32.4%). The map
// tries values between a dropdown's steps, so 4.6 joins the half steps. Since 2 December 2026 the stop is 4, the user's
// pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02% ("set this as default"): 33.4% a year,
// max drawdown 34.1% on that map ($100K once; 4.6 made 33.9%, 35.9%). 4.6 stays among the options for saved copies.
CODE[56] = `{
  name: "Donchian breakout + ATR stop",
  params: [
    { id: "entryDays", label: "Buy above the high of (days)", tip: "TQQQ is bought at a close above its highest close of this many prior days.\\nThe Turtles used 20 and 55.", text: "Buy TQQQ when it closes above its highest close of the last {} days.", default: 19, options:
      [5, 10, 15, 19, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200, 220, 250, 300] },
    { id: "exitDays", label: "Sell under the low of (days)", tip: "TQQQ is sold at a close under its lowest close of this many prior days.\\nThe Turtles used 10 and 20.", text: "Sell when it closes under its lowest close of the last {} days,", default: 40, options:
      [3, 5, 7, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150] },
    { id: "atrMult", label: "Stop: average moves below the peak", tip: "The stop trails this many average daily moves under the highest close since the buy.\\nThe Turtles used 2 true ranges.\\nOff: no stop.", text: "or under a stop {} average daily moves below its highest close since the buy.", default: 4, options:
      Array.from({ length: 19 }, (_, k) => +(1 + 0.5 * k).toFixed(1)).concat(4.6).sort((a, b) => a - b).concat([{ value: 0, label: "Off" }]) },
    { id: "atrDays", label: "Average move over (days)", tip: "The stop's unit: TQQQ's average daily move, up or down, over this many days.", text: "The average move covers the last {} days.", default: 5, options:
      [5, 7, 10, 14, 20, 25, 30, 40, 50, 60, 80, 100] }
  ],
  columns: [
    { key: "upper", label: "Buy line", tip: "TQQQ's highest close over the buy period, before today.\\nA close above it buys." },
    { key: "lower", label: "Sell line", tip: "TQQQ's lowest close over the sell period, before today.\\nA close under it sells." },
    { key: "stop", label: "Stop", tip: "The trailing stop: the highest close since the buy, less the set number of average moves.\\nBlank while out." }
  ],
  run(data, p) {
    const log = [], lev = data.tqqq, dates = data.dates, n = dates.length;
    const N = Math.max(1, Math.round(+p.entryDays || 55)), M = Math.max(1, Math.round(+p.exitDays || 20)), AD = Math.max(1, Math.round(+p.atrDays || 20)), K = +p.atrMult || 0;
    // Channel edges from the closes BEFORE each day, and the average absolute daily change through each day.
    const upper = new Float64Array(n).fill(NaN), lower = new Float64Array(n).fill(NaN), atr = new Float64Array(n).fill(NaN);
    for (let i = 1; i < n; i++) {
      if (!(lev[i] > 0)) continue;
      let hi = 0, lo = Infinity, okHi = i - N >= 0, okLo = i - M >= 0;
      for (let k = i - N; okHi && k < i; k++) { if (!(lev[k] > 0)) { okHi = false; break; } if (lev[k] > hi) hi = lev[k]; }
      for (let k = i - M; okLo && k < i; k++) { if (!(lev[k] > 0)) { okLo = false; break; } if (lev[k] < lo) lo = lev[k]; }
      if (okHi) upper[i] = hi; if (okLo) lower[i] = lo;
      if (i - AD >= 0) { let s = 0, ok = true; for (let k = i - AD + 1; k <= i; k++) { if (!(lev[k] > 0 && lev[k - 1] > 0)) { ok = false; break; } s += Math.abs(lev[k] - lev[k - 1]); } if (ok) atr[i] = s / AD; }
    }
    // The rule's state: in or out, the highest close since the buy, the stop. advance() reads one close.
    let invested = false, peak = 0, stopPx = 0, why = "";
    const advance = (i) => {
      const px = lev[i];
      if (!(px > 0)) return "hold";
      if (invested) { if (px > peak) peak = px; stopPx = K > 0 && atr[i] === atr[i] ? peak - K * atr[i] : 0; }
      if (!invested && upper[i] === upper[i] && px > upper[i]) { invested = true; peak = px; stopPx = K > 0 && atr[i] === atr[i] ? px - K * atr[i] : 0; why = "closed above its " + N + "-day high"; return "buy"; }
      if (invested && lower[i] === lower[i] && px < lower[i]) { invested = false; why = "closed under its " + M + "-day low"; return "sell"; }
      if (invested && stopPx > 0 && px < stopPx) { invested = false; why = "closed under the stop, " + K + " average moves below its peak"; return "sell"; }
      return "hold";
    };
    // Memory before the Entry: the rule runs over the prior window without trading, so the first day holds what a running strategy held.
    for (let i = Math.max(1, p.startIdx - 2 * (N + M + AD)); i < p.startIdx; i++) advance(i);
    const wasIn = invested;
    let cash = p.initial, sh = 0, prevMonth = null, holding = false;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "";
      if (p.contributions && p.contributions[dates[i]]) {
        const amt = p.contributions[dates[i]];
        cash += amt; contributed = amt; action = "contribution";
${SELL_SH_TO_COVER}
      }
      prevMonth = month;
      const px = lev[i];
      const step = i === p.startIdx && wasIn ? "buy" : advance(i);
      if (i === p.startIdx && wasIn) { if (px > peak) peak = px; stopPx = K > 0 && atr[i] === atr[i] ? peak - K * atr[i] : 0; why = "was in the trend before the Entry"; }
      if (step === "buy" && !holding && px > 0) { sh = cash / px; cash = 0; holding = true; action = "buy"; note = "Bought TQQQ: " + why; }
      else if (step === "sell" && holding) { cash = sh * px; sh = 0; holding = false; action = "sell"; note = "Sold TQQQ: " + why; }
      else if (holding && cash > 0 && px > 0) { sh += cash / px; cash = 0; }
${WEEKLY_MONTH_END_SNIPPET}
      if (contributed !== 0 || action === "buy" || action === "sell" || logDay)
        log.push({ date: dates[i], value: sh * px + cash, price: px, contributed: contributed, action: action, held: holding ? "TQQQ" : "CASH", note: note,
          upper: upper[i] === upper[i] ? upper[i] : null, lower: lower[i] === lower[i] ? lower[i] : null, stop: holding && stopPx > 0 ? stopPx : null });
    }
    return { log, lines: [{ key: "price", label: "TQQQ price" }, { key: "upper", label: N + "-day high" }, { key: "lower", label: M + "-day low" }, { key: "stop", label: "Stop" }] };
  }
}`;

// ===== The bare entries: the skeleton and #57-#60 (#61-#70 follow below) ======
// The user (2026-11-20): "I want the bare strategies to be added separately in strategy library, and
// add bare in their naming. Start with turnaround monday, credit veto, month-end dip and big days.
// the idea is to explore simplest form of them and see how they are working in current market".
// Each is one rule of the picked strategies (#44-#53) with nothing around it: TQQQ or cash, decided by
// that rule alone at every close. The Monday, Big days and Month-end dip entries run the text their
// generators put into those strategies (the snippets above each generator), so a bare line trades
// the rule those strategies trade; the credit veto is one comparison.
//
// bareStrategy builds an entry from its rule (spec), each part given as source:
//   params, columns   the rule's settings and its log columns;
//   rest              the rule's side between its trades: "cash" (out of TQQQ) for a rule that
//                     buys, "tqqq" for one that sells;
//   park              the wording of the setting that picks what is held while out of TQQQ, for a
//                     rule that can hold another fund there (and its default, cash unless given);
//                     without it the rule is out in cash;
//   out               instead of park, the one fund a rule is out in (the SOXL lead: SOXL);
//   after             settings that follow the out-holding setting, where a rule's sentence reads
//                     better that way;
//   fund              true for a rule that trades a fund picked in its settings (a "fund" setting among
//                     its params) where every other rule trades TQQQ: the run then has FUND and
//                     FUND_NAME, the chart's top panel is that fund's price, and the out-holding
//                     setting lists TQQQ too (#72, at the user's word);
//   splitDefault      false for a rule whose switch between two funds is made at one close unless
//                     its "One trade per day" setting says otherwise (#72, at the user's word);
//   trips             a rule's own way of counting its round trips on the dashboard;
//   setup             what the rule works out before the first day;
//   rule              at each close: `want` ("tqqq" or "cash");
//   why               the note of a trade there, as one expression: it is worked out only at a close whose
//                     row writes it (a trade for the rule's reason, the Entry row), as its words read the
//                     day's numbers as text, which at every close took up to half of a run (#66, 13 December 2026);
//   row               the log row's fields for the rule's chart panel;
//   panel             that panel's name, where the rule's trades are marked;
//   dashboard         after the last day: `lines` (the rule's panel), `card` (the rule's dashboard
//                     card) and `decision` (today's call).
// The signal chart has TQQQ's price on top and the rule's panel under it at full height (the user,
// 2026-11-20: "at the top include tqqq price diagram in sygnal chart, so we can cross compare ...
// same for all bare strategies, the idea is comparing them against tqqq buy hold").
// While a rule is out of TQQQ the money is in cash or, as a setting, in another fund (the user,
// 2026-11-20, at the month-end entry: "have an option to keep other, like qqq, or gld"). A switch
// between two funds then sells at one close and buys at the next, as everywhere in the library,
// unless "One trade per day" is No; the rule is asked again at the second close, so a trade that
// has ended by then buys the other fund back.
// The books are those strategies' books (cash earns interest, every trade pays the trading cost, a
// withdrawal sells what it needs), so a bare line compares with theirs. No rule here remembers
// anything the dates and prices do not hold, so the Entry day holds what a strategy running all
// along would hold, and the first row says why.
// After the rule's own card the dashboard counts its round trips, over the run and over the run's
// last 252 trading days: for a rule that buys, each stretch in TQQQ; for a rule that sells, each
// stretch out of it.
// The funds a bare rule can hold while out of TQQQ: every fund the app carries but TQQQ.
const BARE_PARK_FUNDS = ["qqq", "gld", "spy", "qld", "sso", "spxl", "sqqq", "soxl", "soxx", "soxs", "psq", "qid", "brkb"];
// Every fund the app carries, for a rule whose own fund is a setting (spec.fund), and a list of funds as a setting's options.
const BARE_FUNDS = ["tqqq"].concat(BARE_PARK_FUNDS);
const bareFundOptions = (funds) => funds.map(fund => ({ value: fund, label: fund.toUpperCase() }));
// The out-holding setting of a rule that buys TQQQ for a trade and is out of it the rest of the time.
const BARE_PARK_BETWEEN_TRADES = { label: "Held between trades", tip: "What the money is in while no trade is open.", text: "Between trades hold {}." };
// How a bare rule's round trips are counted on the dashboard unless it brings its own way (spec.trips), as
// source: a rule that buys is paid by a rise of TQQQ while it is in, a rule that sells by a fall while it is out.
// `fundSaid` is the traded fund's name as that source writes it inside a text (bareStrategy).
const bareTripsDefaultSrc = (fundSaid) => '{ up: buys, word: buys ? "up" : "down", label: buys ? "Trades this run" : "Times out this run", lastLabel: buys ? "Trades, last year" : "Times out, last year",'
  + ' tip: (buys ? "Each buy and the sale after it is one trade" : "Each sale and the buy after it is one time out") + ".\\nSecond line: the share of them where ' + fundSaid + ' " + (buys ? "rose" : "fell") + " between the two closes, and its average move, before costs." }';
// A rule whose funds change from close to close (#145's market states) gives, as source: `destOf`, what to hold from
// close i (in place of the fund while in, the out holding otherwise); `awayOf`, whether a round trip is open after it;
// and `splitAlways`, so the two-day switch shows whatever the out holding is (a switch can come between two states'
// funds); `fundCash`, so the fund setting may be cash; `result`, more fields of the run's answer, as source (the notes
// beside its settings, the main chart's strip). Unset, each leaves the skeleton's text as it was.
function bareStrategy(spec) {
  const part = (text) => text.replace(/\n+$/, '');   // a spec part, without the line break it may end with
  // A rule whose fund is a setting (spec.fund, with a "fund" setting among its params) trades that fund in
  // TQQQ's place. The traded fund as the run's source writes it: its id, and its name inside a text.
  const fundId = spec.fund ? 'FUND' : '"tqqq"', fundSaid = spec.fund ? '" + FUND_NAME + "' : 'TQQQ';
  // The two settings of a rule that can hold another fund while out: which, and how a switch is made.
  const parkParam = !spec.park ? '' : `    { id: "park", label: "${spec.park.label}", tip: "${spec.park.tip}", text: "${spec.park.text}", default: "${spec.park.default || 'cash'}", options:
      ${JSON.stringify([{ value: "cash", label: "cash" }].concat(bareFundOptions(spec.fund ? BARE_FUNDS : BARE_PARK_FUNDS)))} },
`;
  const splitParam = !(spec.park || spec.out) ? '' : `    { id: "splitDays", label: "One trade per day", tip: "Yes: a switch between ${spec.fund ? 'two funds' : 'TQQQ and the other fund'} sells today and buys tomorrow.\\nNo: both at one close.", text: "Spread a switch between two funds over two days, selling at one close and buying at the next: {}.", type: "bool", default: ${spec.splitDefault === false ? 'false' : 'true'},${spec.out || spec.splitAlways ? '' : ' when: { park: ' + JSON.stringify(BARE_PARK_FUNDS) + ' },'} options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
`;
  // A rule that can also trade at a day's opening price (spec.opens) gives two functions in its setup: openHold(i), the
  // holding from the open of row i (null when it makes no trade at an open), and openWhy(i), the reason in words.
  const openTrade = !spec.opens ? '' : `      // The trade at today's opening price. A day without one leaves it to the close below.
      let openAction = "", openNote = "";
      const fromOpen = i > p.startIdx ? openHold(i) : null;
      if (fromOpen !== null && fromOpen !== held && [held, fromOpen].every(id => id === "cash" || openOf(id, i) > 0)) {
        if (!p.scoreOnly) openNote = "At the open" + [held, fromOpen].filter(id => id !== "cash").map((id, k) => (k ? ", " : " (") + nameOf(id) + " $" + openOf(id, i).toPrecision(4)).join("") + "): " + openWhy(i);
        if (held !== "cash") { const gross = shares * openOf(held, i), f = gross * cost; cash += gross - f; fee += f; shares = 0; }
        if (fromOpen !== "cash") { const f = cash * cost; shares = (cash - f) / openOf(fromOpen, i); fee += f; cash = 0; }
        openAction = held === "cash" ? "buy" : fromOpen === "cash" ? "sell" : "switch";
        held = fromOpen;
        if (held !== ${fundId} && !tripPx) tripPx = openOf(${fundId}, i);
        else if (held === ${fundId} && tripPx) { trips.push({ end: i, move: openOf(${fundId}, i) / tripPx - 1 }); tripPx = 0; }
      }
      const openMissed = fromOpen !== null && fromOpen !== held;   // due at the open, with no opening price for the day
`;
  const openRow = !spec.opens ? '' : `      if (openMissed && trades) note += "; no opening price on this day, so at the close";
      if (openAction) { note = openNote + (note ? ". At the close: " + note : ""); if (!trades) action = openAction; }
`;
  return `{
  name: "${spec.name}",
  params: [
${part(spec.params)}
${parkParam}${spec.after ? part(spec.after) + '\n' : ''}    { section: "Execution & costs" },
${splitParam}    { id: "cashRate", fit: false, label: "Cash interest (%/yr)", tip: "Yearly rate earned on money held in cash.", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", tip: "Charged on every buy and sell, as a share of the amount traded.", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }
  ],
  columns: [
${part(spec.columns)}
    { key: "assetPrice", label: "${spec.fund ? 'Fund' : 'TQQQ'}", tip: "${spec.fund ? "The traded fund's closing price." : "TQQQ's closing price."}" },
    { key: "fee", label: "Fee", tip: "Trading cost paid on this row's trade." }
  ],
${RUN_HEAD_KEEPING}    const log = [], dates = data.dates, T = data.tqqq;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : (data[id][i] || 0);
    // While the rule is out of TQQQ: cash, or the fund picked to hold in its place. A switch
    // between two funds sells at one close and buys at the next unless that setting is No.
    const OUT = ${spec.out ? spec.out : spec.park ? 'p.park || "' + (spec.park.default || 'cash') + '"' : '"cash"'}, SPLIT = ${spec.splitDefault === false ? 'p.splitDays === true' : 'p.splitDays !== false'};
    if (OUT !== "cash" && !data[OUT]) throw new Error("No prices for " + OUT.toUpperCase() + " (data." + OUT + ")");
    const nameOf = (id) => (id === "cash" ? "cash" : id.toUpperCase());
    // For the dashboard: the out holding's name, today's call while out, and which way that leans.
    const OUT_NAME = nameOf(OUT), OUT_ACTION = OUT === "cash" ? "Stay in cash" : "Hold " + OUT_NAME, OUT_LEAN = OUT === "cash" ? "cash" : "out";
${spec.fund ? '    const FUND = p.fund || "tqqq", FUND_NAME = FUND.toUpperCase();   // the fund the rule trades\n    if (' + (spec.fundCash ? 'FUND !== "cash" && ' : '') + '!data[FUND]) throw new Error("No prices for " + FUND_NAME + " (data." + FUND + ")");\n' : ''}${part(spec.setup)}
    const REST_HOLD = ${spec.rest};   // the rule's side between its trades: "cash" = out of TQQQ, "tqqq" = in it
    const PRICE_PANEL = "${fundSaid} price", RULE_PANEL = ${spec.panel};   // the chart's two panels
    const trips = [];   // the rule's finished round trips: the close each ended at and the move over it
    let tripPx = 0;   // the price where the open round trip began; 0 while none is open
    const tripPrice = (i) => ${spec.trips ? spec.trips.price : spec.fund ? 'priceOf(FUND, i)' : 'T[i]'};   // what a round trip's move is measured on: TQQQ's close unless the rule says otherwise
    let cash = p.initial, shares = 0, held = "cash";
    let invested = p.initial;
    let wasIn = false;   // the rule wanted TQQQ at the prior close
    let pending = "";   // the fund a two-day switch buys at the next close
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (held === "cash" && i > p.startIdx) cash *= 1 + dayRate;
${openTrade}      if (p.contributions && p.contributions[dates[i]]) {
        const amt = p.contributions[dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
${SELL_HELD_TO_COVER}
      }
${part(spec.rule)}
      // What to hold from this close: TQQQ while the rule is in, the out holding otherwise. A
      // switch between two funds rests a day in cash: the sale today, the purchase at the next close.
      const dest = ${spec.destOf || `want === "tqqq" ? ${fundId} : OUT`};
      const twoDays = SPLIT && dest !== held && held !== "cash" && dest !== "cash";
      const target = twoDays ? "cash" : dest;
      const trades = target !== held && (target === "cash" || priceOf(target, i) > 0);
      // The rule's reason, for the two rows that write it: a trade made for it, and the Entry row. A search writes no words.
      const why = !p.scoreOnly && (i === p.startIdx || (trades && !(held === "cash" && pending === target))) ? (${part(spec.why)}) : "";
      if (trades) {
        const soldPx = priceOf(held, i);
        if (held !== "cash" && soldPx > 0) { const gross = shares * soldPx, f = gross * cost; cash += gross - f; fee += f; shares = 0; }
        if (target !== "cash") { const f = cash * cost; shares = (cash - f) / priceOf(target, i); fee += f; cash = 0; }
        action = held === "cash" ? "buy" : target === "cash" ? "sell" : "switch";
        note = held === "cash" && pending === target ? "Bought " + nameOf(target) + ": second day of the switch"
          : why + (twoDays ? "; " + nameOf(dest) + " is bought at the next close" : "");
        held = target; pending = twoDays ? dest : "";
      } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost; shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
        if (action === "contribution") note = "contribution deployed";
      }
      wasIn = want === "tqqq";
      // The account starts at this close, in what the rule holds now.
      if (i === p.startIdx) { action = "start"; note = (held === "cash" ? "In cash" : "Holding " + nameOf(held)) + " at the entry: " + why; }
${openRow}      // A round trip: for a rule that buys, a stretch in TQQQ; for a rule that sells, a stretch out
      // of it. It opens at the close TQQQ is bought (or sold) and ends at the close it is sold (or bought back).
      const away = ${spec.awayOf || `(held === ${fundId}) === (REST_HOLD === "cash")`};
      if (away && !tripPx) tripPx = tripPrice(i);
      else if (!away && tripPx) { trips.push({ end: i, move: tripPrice(i) / tripPx - 1 }); tripPx = 0; }
      const px = priceOf(held, i), stockVal = shares * px;
${WEEKLY_MONTH_END_SNIPPET}
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        // A search (p.scoreOnly) keeps a run's end value and worst fall, read from these five alone.
        if (p.scoreOnly) log.push({ date: dates[i], value: stockVal + cash, held: held.toUpperCase(), shares: shares, cash: cash });
        else
        log.push({
          date: dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: px, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          assetPrice: ${spec.fund ? 'priceOf(FUND, i) > 0 ? priceOf(FUND, i) : null' : 'T[i] > 0 ? T[i] : null'},
          ...(action === "buy" || action === "sell" || action === "switch" ? { firedBy: RULE_PANEL } : {}),   // a trade is marked in the rule's panel
${part(spec.row)}
        });
      }
    }
    if (p.scoreOnly) return { log: log };   // a search reads no dashboard
    // The round trips on the dashboard, over the whole run and over its last 252 trading days: how
    // many, the share that paid, and TQQQ's average move over one. A rule that buys is paid by a
    // rise while it is in; a rule that sells, by a fall while it is out. A card's second line stays
    // within 22 characters: two cards share the panel's width and that line does not wrap.
    const buys = REST_HOLD === "cash";
    const signed = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(Math.abs(x) >= 1 ? 0 : 1) + "%";   // no decimal from 100% on: the card's line is short
    // A rule may count its trips its own way (spec.trips): its labels, the word for a trip that paid, and whether a rise pays.
    const TRIP = ${spec.trips ? JSON.stringify({ up: spec.trips.up, word: spec.trips.word, label: spec.trips.label, lastLabel: spec.trips.lastLabel, tip: spec.trips.tip }) : bareTripsDefaultSrc(fundSaid)};
    const tripsCard = (label, list, tip) => {
      const paid = list.filter(trip => (TRIP.up ? trip.move > 0 : trip.move < 0)).length;
      const average = list.reduce((sum, trip) => sum + trip.move, 0) / list.length;
      return { label: label, icon: "flag", value: list.length ? String(list.length) : "none",
        sub: list.length ? Math.round(100 * paid / list.length) + "% " + TRIP.word + ", " + signed(average) + " each" : "",
        tip: tip };
    };
    const tripCards = [
      tripsCard(TRIP.label, trips, TRIP.tip + "\\nCounted from Entry to Exit."),
      tripsCard(TRIP.lastLabel, trips.filter(trip => trip.end > p.endIdx - 252), TRIP.tip + "\\nCounted over the last year up to Exit.")
    ];
    // Today's call for a rule that is in TQQQ or out of it: what a dashboard says of either.
    const callOf = (inNow, name, reading, note) => ({ action: inNow ? "Hold ${fundSaid}" : OUT_ACTION, tone: inNow ? "good" : buys ? "" : "bad", note: note,
      reasons: [{ name: name, val: reading, tag: inNow ? "in · ${fundSaid}" : OUT_NAME, lean: inNow ? "buy" : OUT_LEAN }] });
${part(spec.dashboard)}
    // The chart: TQQQ's price on top, to read the rule against buy and hold, then the rule's panel at full
    // height. A line that names a panel of its own (a second reading the rule takes, as #72's RSI) keeps it.
    const chartLines = [{ key: "assetPrice", label: "${fundSaid} price", group: PRICE_PANEL }].concat(lines.map(line => Object.assign({ group: RULE_PANEL, tall: true }, line)));
    return { log: log, lines: chartLines, signals: { cards: [card].concat(tripCards), decision: decision }${spec.result ? ", " + spec.result : ""} };
  }
}`;
}

// #57 Bare Turnaround Monday: the Monday rule of #48-#50 and #53 with no strategy to borrow cash
// from. Defaults are the rule as #50 and #53 run it: TQQQ's closes against the prior day's low and
// high. The rule runs over the whole history, so a trade open at the Entry is held from it.
CODE[57] = bareStrategy({
  name: "Bare Turnaround Monday",
  params: `    { id: "tmDay", label: "Buying day", tip: "The weekday whose close can buy. The sale can come on any weekday.", text: "Buy TQQQ at a {} close", default: 1, options: [
      { value: 1, label: "Monday" }, { value: 2, label: "Tuesday" }, { value: 3, label: "Wednesday" }, { value: 4, label: "Thursday" }, { value: 5, label: "Friday" } ] },
    { id: "tmLevels", label: "Buy and sell levels", tip: "The sale comes at the first close over the level.\\nLow and high: the rule as posted on r/TQQQ.\\nClose: any down close on the buying day buys, and the first up close sells.", text: "under the prior day's {}.", default: "hl", options: [
      { value: "hl", label: "low, selling over its high" }, { value: "close", label: "close, selling over it" } ] },
    { id: "tmSignal", label: "Signal fund", tip: "The fund whose closes, lows and highs the rule compares.\\nTQQQ is always the fund bought.", text: "The closes compared are those of {}.", default: "tqqq", options: ${fundOptionsSrc(["tqqq", "qqq", "spy"], [])} },`,   // only the funds with daily highs and lows (HIGH_LOW_FUNDS, js/data.js): the rule compares them
  columns: `    { key: "tmTrade", label: "Open trade", tip: "The day the open trade was bought. Blank when none is open." },`,
  rest: '"cash"',
  park: BARE_PARK_BETWEEN_TRADES,
  panel: 'TM_RULE',
  setup: `    // Turnaround Monday on its own: in TQQQ while the rule is in a trade, out of it otherwise. The
    // buying day is a setting here (the user, 2026-11-20: "make sure day can also be chosen"), and
    // the rule takes that day's name: Turnaround Tuesday, and so on.
    const tmSig = p.tmSignal || "tqqq", tmSigName = tmSig.toUpperCase();
    const tmHL = p.tmLevels !== "close", tmHigh = data[tmSig + "High"], tmLow = data[tmSig + "Low"];
    const tmDay = Math.round(+p.tmDay) || 1, tmDayName = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][tmDay - 1];
    if (!tmDayName) throw new Error("The buying day must be 1 (Monday) to 5 (Friday), not " + p.tmDay);
    const TM_RULE = "Turnaround " + tmDayName;
${turnaroundMondayRuleSnippet("1", "tmDay")}
    // The close the trade open at close i was bought at.
    const tmSince = (i) => { let k = i; while (tmIn[k - 1]) k--; return dates[k]; };`,
  rule: `      const want = tmIn[i] ? "tqqq" : "cash";`,
  why: `tmIn[i] && !tmIn[i - 1] ? TM_RULE + ", " + tmSigName + " closed a " + tmDayName + " under " + tmLevelName(tmLow, i - 1, "low")
        : tmIn[i] ? TM_RULE + " trade open since " + tmSince(i)
        : wasIn ? TM_RULE + " exit, " + tmSigName + " closed above " + tmLevelName(tmHigh, i - 1, "high")
        : "waiting for " + tmSigName + " to close a " + tmDayName + " under " + (tmHL ? "the prior day's low" : "the prior close")`,
  row: `          tmTrade: tmIn[i] ? tmSince(i) : null,
${TM_CHART_ROW}`,
  dashboard: `    const tmOpen = tmIn[p.endIdx] === 1, tmFrom = tmOpen ? tmSince(p.endIdx) : "";
    const tmUp = tmHL ? "the prior day's high" : "the prior close", tmDown = tmHL ? "the prior day's low" : "the prior close";
    const lines = [${turnaroundMondayReadingLine("tmSigName")}].concat(tmHL
      ? [${TM_LEVEL_LINES.hl}]
      : [${TM_LEVEL_LINES.close}]);
    const card = { label: TM_RULE, icon: "clock", tone: tmOpen ? "good" : "",
      value: tmOpen ? "In a trade" : "Waiting",
      sub: tmOpen ? "TQQQ since " + tmFrom : "next check: " + tmDayName,
      tip: "Buys TQQQ when " + tmSigName + " closes a " + tmDayName + " under " + tmDown + ".\\nSells at the first close above " + tmUp + "." };
    const decision = { action: tmOpen ? "Hold TQQQ" : OUT_ACTION, tone: tmOpen ? "good" : "",
      note: tmOpen ? TM_RULE + " trade since " + tmFrom + ", sold at the first close above " + tmUp : "no trade open; the rule looks again at " + tmDayName + "'s close",
      reasons: [{ name: TM_RULE, val: tmOpen ? "open since " + tmFrom : "no trade", tag: tmOpen ? "in · TQQQ" : OUT_NAME, lean: tmOpen ? "buy" : OUT_LEAN }] };`,
});

// #57's defaults since 27 November 2026: the user's pick on the map of 2010-2025 ("set these two as defaults"): a Friday
// close under SPY's prior close buys TQQQ, the first close over it sells, QLD between trades (were Monday, TQQQ's low
// and high, cash). With $80K and $3K a month 43.8% a year, max drawdown 45.9% (before: 29.8%, 31.4%). Since 30 November
// 2026 the user's next pick on that map, with TQQQ's closes frozen ("set this as default"): TQQQ's closes, SOXX between
// trades. 36.7% a year, max drawdown 29.5%. Told that QQQ's closes with SOXX made 38.5% with the same drawdown, the user
// kept TQQQ's. Since 2 December 2026 the user's pick on that map fitted at a 0.1% trading cost and shipped at 0.02% ("set
// this as default"): QQQ's prior-day low and high, QLD between trades (Friday, two days a switch, as before); 36.5% a
// year, max drawdown 48.7% on that map ($100K once; TQQQ's closes with SOXX 26.5%, 37.7%).
CODE[57] = withDefaults(CODE[57], { name: "Bare Turnaround day", defaults: { tmDay: 5, tmLevels: "hl", tmSignal: "qqq", park: "qld" } });

// #58 Bare credit veto: the NFCI rule of #44, #47 and their children as the whole strategy: TQQQ,
// and another fund while the index reads above the level. No price rule lifts it early (#44's "crash
// cycle" release needs #44's crash exit). The dropdown reaches under zero, where the index has spent
// most days since 2010. Since 26 November 2026 the defaults are the user's pick on the map of 2010 to
// 2025 ("set this default for bare credit veto"): over -0.76 SPXL is held, so it holds SPXL on most
// closes; they were 0.4, #44's level, and cash, which since 2010 never traded.
CODE[58] = bareStrategy({
  name: "Bare Credit stress switch",
  params: `    { id: "nfciVeto", label: "Credit veto (NFCI above)", tip: "The Chicago Fed's weekly index of credit stress.\\n0 is average, higher is tighter.\\nEach reading is used a week after its week ends.", text: "Hold TQQQ, and leave it while credit stress (NFCI) is above {}.", default: -0.76, options:
      Array.from({ length: 151 }, (_, k) => +(-1 + 0.02 * k).toFixed(2)) },`,
  columns: `    { key: "nfci", label: "NFCI", tip: "The Chicago Fed's weekly index of credit stress.\\nAbove 0 is tighter than average.\\nEach reading is used a week after its week ends." },`,
  rest: '"tqqq"',
  park: { label: "Held while out", tip: "What the money is in while the veto is on.", text: "While out hold {}.", default: "spxl" },
  panel: '"Credit stress (NFCI)"',
  setup: `    // The credit veto on its own: TQQQ, and out of it while the NFCI reads above the level. data.nfci
    // carries each weekly reading from a week after its week ends; before 1971 there is none.
    if (!data.nfci) throw new Error("The credit veto needs the NFCI readings (data.nfci)");
    const nfTh = p.nfciVeto == null ? -0.76 : +p.nfciVeto;
    const vetoAt = (i) => isFinite(data.nfci[i]) && data.nfci[i] > nfTh;`,
  rule: `      const nf = data.nfci[i], veto = vetoAt(i);
      const want = veto ? "cash" : "tqqq";`,
  why: `veto ? "Credit veto, NFCI " + nf.toFixed(2) + " above " + nfTh
        : !isFinite(nf) ? "no NFCI reading yet"
        : (!wasIn && i > p.startIdx ? "Credit veto lifted, " : "") + "NFCI " + nf.toFixed(2) + " at or under " + nfTh`,
  row: `          nfci: isFinite(nf) ? nf : null, nfciVeto: isFinite(nf) ? nfTh : null,`,
  dashboard: `    const nfNow = data.nfci[p.endIdx], vetoNow = vetoAt(p.endIdx);
    const nfText = isFinite(nfNow) ? (nfNow >= 0 ? "+" : "") + nfNow.toFixed(2) : "n/a";
    const lines = [{ key: "nfci", label: "NFCI", unit: "num" }, { key: "nfciVeto", label: "Credit veto", unit: "num" }];
    const card = { label: RULE_PANEL, icon: "shield", tone: vetoNow ? "bad" : "good",
      value: nfText,
      sub: vetoNow ? "above " + nfTh + ", in " + OUT_NAME : isFinite(nfNow) ? "veto " + nfTh + ", " + (nfTh - nfNow).toFixed(2) + " away" : "no reading yet",
      tip: "The Chicago Fed's weekly index of credit stress, used a week after its week ends.\\nAbove " + nfTh + " the money goes to " + OUT_NAME + ".\\nAt or under it, back to TQQQ." };
    const decision = { action: vetoNow ? OUT_ACTION : "Hold TQQQ", tone: vetoNow ? "bad" : "good",
      note: "NFCI " + nfText + (vetoNow ? " is above " : ", veto at ") + nfTh,
      reasons: [{ name: "Credit (NFCI)", val: nfText + " vs " + nfTh, tag: vetoNow ? "veto · " + OUT_NAME : "calm", lean: vetoNow ? OUT_LEAN : "buy" }] };`,
});

// #59 Bare month-end dip: #53's Month-end dip rule as the whole strategy, with #53's settings.
CODE[59] = bareStrategy({
  name: "Bare month-end dip",
  params: monthEndDipParamsSnippet({ day: 5, under: 30, underMax: 50, sellDay: 1 }, "The trade is sold at this trading day's close.", "Buy TQQQ at the close of the {} trading day of a month."),
  columns: `    { key: "dipTrade", label: "Month-end trade", tip: "The day the open Month-end dip window opened. Blank when none is open." },`,
  rest: '"cash"',
  park: BARE_PARK_BETWEEN_TRADES,
  panel: '"Month-end dip"',
  setup: MONTH_END_WINDOWS_SNIPPET + MONTH_END_CHART_ROW_SNIPPET,
  rule: `      const want = dip.open[i] ? "tqqq" : "cash";`,
  why: `dip.open[i] ? "Month-end dip, " + dip.windowWhy(i) : wasIn ? dip.exitWhy : dip.day > 0 ? "no window open" : "the rule is off"`,
  row: `          dipTrade: dip.open[i] ? dates[dip.since[i]] : null,
          ...dipChartRow(i),`,
  dashboard: `    const lines = [];
    if (dip.day > 0) {
${MONTH_END_LINES_SNIPPET}      lines.push(...own);
    }
    const dipNow = dip.day > 0 ? dip.status(p.endIdx) : null, dipOpen = !!dipNow && dipNow.open;
    const dipBuysAt = dipNow && !dipOpen ? (dip.underMax < 100 ? dipNow.fromPx.toFixed(2) + " to " + dipNow.toPx.toFixed(2) : dipNow.toPx.toFixed(2) + " or less") : "";
    const card = { label: "Month-end dip", icon: "clock", tone: dipOpen ? "good" : "",
      value: !dipNow ? "Off" : dipOpen ? "In a trade" : "Waiting",
      sub: !dipNow ? OUT_NAME + " throughout" : dipOpen ? "until " + dipNow.sells + " close" : "next check " + dipNow.next,
      tip: !dipNow ? "The rule is off: no trade is made." : "Buys TQQQ at the close of the " + dip.dayName + " trading day of a month when it is " + dip.under + "% to " + dip.underMax + "% under its 1-year high.\\nSells at the close of " + dip.sellName + "."
        + (dipOpen ? "\\nThe open trade was bought at the close of " + dipNow.since + "." : "")
        + (dipBuysAt ? "\\nAt the next check it buys with TQQQ at " + dipBuysAt + (dipNow.now === dipNow.now ? ".\\nTQQQ is now " + dipNow.now.toFixed(0) + "% under its high." : ".") : "") };
    const decision = { action: dipOpen ? "Hold TQQQ" : OUT_ACTION, tone: dipOpen ? "good" : "",
      note: !dipNow ? "the rule is off" : dipOpen ? "Month-end dip trade since " + dipNow.since + ", sold at the close of " + dipNow.sells : "no window open; the next check is the close of " + dipNow.next,
      reasons: [{ name: "Month-end dip", val: dipOpen ? "open since " + dipNow.since : "no window", tag: dipOpen ? "in · TQQQ" : OUT_NAME, lean: dipOpen ? "buy" : OUT_LEAN }] };`,
});

// #60 Bare big days: the Big days rule of #48-#50 and #53 as the whole strategy. The rule has two
// halves and each needs the other holding to act on: the rise rule sells TQQQ for a day, the fall
// rule buys it for a day with cash. So the money rests in TQQQ (the default, the half #53 runs)
// or in cash, and the half that has nothing to trade is off.
CODE[60] = bareStrategy({
  name: "Bare big days",
  params: `    { id: "rest", label: "Between big days", tip: "In TQQQ: only a big rise acts. It sells for a day.\\nIn cash: only a big fall acts. It buys for a day.", text: "Between big days hold {}.", default: "tqqq", options: [
      { value: "tqqq", label: "TQQQ" }, { value: "cash", label: "cash" } ] },
    { id: "bigRise", label: "Sell for a day after a rise of (%)", tip: "TQQQ is sold at the close of such a day and bought back at the next close.", text: "After TQQQ rises {} or more in a day, sell and buy back at the next close.", unit: "%", default: 15, when: { rest: "tqqq" }, options:
      ${BIG_DAY_OPTIONS_SRC} },
    { id: "bigDrop", label: "Buy for a day after a fall of (%)", tip: "TQQQ is bought at the close of such a day and sold at the next close.", text: "After TQQQ falls {} or more in a day, buy it and sell at the next close.", unit: "%", default: 15, when: { rest: "cash" }, options:
      ${BIG_DAY_OPTIONS_SRC} },`,
  columns: `    { key: "bigDay", label: "Big day", tip: "TQQQ's move on a day the rule sold or bought for one day. Blank on other days." },`,
  rest: 'REST',
  panel: 'BIG_PANEL',
  setup: `    // Big days on its own. In TQQQ only the rise rule has something to sell, in cash only the fall
    // rule has something to buy with: the half that cannot trade is off.
    const REST = p.rest === "cash" ? "cash" : "tqqq";
    p = Object.assign({}, p, REST === "tqqq" ? { bigDrop: 0 } : { bigRise: 0 });
${bigDaySetupSnippet({ fund: '"tqqq"', long: 'want === "tqqq"' })}`,
  rule: `      const want = bigDay(i, REST);`,
  why: `bigWhy ? bigWhy : bigAfter(i) ? bigAfter(i) + ": back in " + (REST === "tqqq" ? "TQQQ" : "cash") : "between big days"`,
  row: `          bigDay: bigWhy ? bigWas : null,
          ...bigChartRow(i),`,
  dashboard: `    const sells = REST === "tqqq", bigLevel = sells ? bigUp : bigDown, bigActed = bigAt === p.endIdx;
    const bigMoveNow = bigMoveAt(p.endIdx), bigMoveText = "TQQQ " + (bigMoveNow === null ? "n/a" : (bigMoveNow >= 0 ? "+" : "−") + Math.abs(bigMoveNow).toFixed(1) + "%") + " today";
    const bigRule = !(bigLevel > 0) ? "the rule is off" : sells ? "sells for a day at +" + bigUp + "%" : "buys for a day at −" + bigDown + "%";
    const lines = !(bigLevel > 0) ? [] : [{ key: "bigMove", label: "TQQQ close vs prior close", unit: "%", priceKey: "bigClose" },
      sells ? { key: "bigRiseLine", label: "Sell for a day", unit: "%", priceKey: "bigRisePx" }
        : { key: "bigDropLine", label: "Buy for a day", unit: "%", priceKey: "bigDropPx" }];
    const card = { label: "Big days", icon: "activity", tone: bigActed ? (sells ? "bad" : "good") : "",
      value: !(bigLevel > 0) ? "Off" : bigActed ? (sells ? "Out for a day" : "In for a day") : "Waiting",
      sub: bigMoveText,
      tip: !(bigLevel > 0) ? "The rule is off." : sells ? "After TQQQ rises " + bigUp + "% or more in a day it is sold until the next close." : "After TQQQ falls " + bigDown + "% or more in a day it is bought until the next close." };
    const decision = { action: bigActed ? (sells ? "Cash until the next close" : "Hold TQQQ until the next close") : sells ? "Hold TQQQ" : "Stay in cash",
      tone: bigActed ? (sells ? "bad" : "good") : sells ? "good" : "",
      note: bigActed ? bigWhy : "no big day today; " + bigRule,
      reasons: [{ name: "Big days", val: bigMoveText, tag: bigActed ? (sells ? "out" : "in") + " · one day" : sells ? "TQQQ" : "cash", lean: (bigActed ? !sells : sells) ? "buy" : "cash" }] };`,
});

// ===== The basic rules of every library strategy as bare entries (#61-#70, and seven renamed) =====
// The user (2026-11-20): "let's look at all of the strategies we have, took out the basic rules from
// them and include them as bare strategies ... in some case you might just need to rename".
// Every library strategy was read for the rules it is made of.
//   - A rule that was a strategy of its own already kept its entry and got "Bare" into its card
//     name (js/strategy-library.js): #10 the trend line, #19 the golden cross, #26 the overextended
//     line, #55 the season and the turn of the month, #56 the Donchian breakout, #7 dual momentum,
//     #20 volatility targeting. withTqqqPricePanel, at the end, gives the four of them that chart
//     another fund or a percentage TQQQ's price as a first panel, like every bare entry.
//   - A rule that existed only inside bigger strategies is an entry below: #61 crash exit (#41,
//     #44), #62 sell line and #63 buy-back line (#45), #64 ceiling, #65 floor and #66 deep buy (#47
//     and its children), #67 SOXL in place of TQQQ (#52, #53), #68 RSI overheat exit (#15, #23, the
//     SMA engine), #69 RSI(2) dip-buy (#22), #70 MACD (#17).
//   - Left out, because they change another rule and trade nothing alone: the SQQQ day limits, the
//     deep buy guard, the floor's way back (kept inside the bare floor), the half-way re-entry and
//     the slice stop of #45, the trailing stops of #17 and #56, the ease-ins and settlement of the
//     SMA engine, #14's 640-day phase, the spread start of #54, and the SOXL pile, which places
//     contributions. 9sig rebalances a share of the account and stays the entry it is.

// A setting lifted from a host entry by its id, as source, so its options and words stay the
// host's. `changes` replaces properties by name (text, tip, label, default), adding one the host
// lacks; `dropWhen` names settings its "shows only when" refers to that the bare entry lacks.
// Comment lines after the setting are about the host's next one and stay behind.
function hostParam(code, id, changes = {}, dropWhen = []) {
  const opening = '    { id: "' + id + '", ', start = code.indexOf(opening);
  if (start < 0 || code.indexOf(opening, start + 1) >= 0) throw new Error('hostParam: the setting ' + id + ' must appear exactly once in the host');
  const next = code.indexOf('\n    { ', start + 1), close = code.indexOf('\n  ],', start);
  const own = code.slice(start, next >= 0 && next < close ? next : close).split('\n');
  while (/^\s*\/\//.test(own[own.length - 1])) own.pop();
  let text = own.join('\n').replace(/,?\s*$/, ',');
  for (const key of dropWhen) text = text.replace(new RegExp('(when: \\{ )' + key + ': "[^"]*",? ?'), '$1').replace(/ when: \{ ?\},/, '');
  for (const [key, value] of Object.entries(changes)) {
    const property = new RegExp('\\b' + key + ': (?:"(?:[^"\\\\]|\\\\.)*"|[^,\\n]+),');
    text = property.test(text) ? text.replace(property, () => key + ': ' + JSON.stringify(value) + ',') : text.replace(opening, () => opening + key + ': ' + JSON.stringify(value) + ', ');
  }
  return text;
}
// A setting's default in a host entry.
const hostDefault = (code, id) => JSON.parse(/\bdefault: ([^,\n]+),/.exec(hostParam(code, id))[1]);
// A lifted setting without its "Off" choice: a bare entry is its one rule, so the rule cannot be off.
function withoutOff(param) {
  if (!param.includes('label: "Off"') || !param.endsWith(' },')) throw new Error('withoutOff: the setting must have an Off choice and end with its options');
  return param.slice(0, -' },'.length) + '.filter(option => !(option && option.label === "Off")) },';
}

// The median of the positive values among each row's last W, for the rows from `from` to `to`
// (NaN before): a sorted window, one insertion and one removal a row.
function rollingMedian(values, W, from, to) {
  const out = new Float64Array(to + 1).fill(NaN), sorted = [], first = Math.max(0, from - W + 1);
  const placeOf = (v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < v) lo = mid + 1; else hi = mid; } return lo; };
  for (let i = first; i <= to; i++) {
    if (values[i] > 0) sorted.splice(placeOf(values[i]), 0, values[i]);
    if (i - W >= first && values[i - W] > 0) sorted.splice(placeOf(values[i - W]), 1);
    const count = sorted.length;
    if (i >= from && count) out[i] = count % 2 ? sorted[(count - 1) >> 1] : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;
  }
  return out;
}
// Wilder's average gain and loss of a price series over n closes for every row to `to` (NaN until
// n changes exist): plain averages over the first n changes, then smoothed, as the RSI entries
// smooth them. The RSI is read off them, and so is the close that would put it at a level
// (rsiLevel, from the pair of the day before).
function wilderGainLoss(prices, n, to) {
  const gains = new Float64Array(to + 1).fill(NaN), losses = new Float64Array(to + 1).fill(NaN);
  let gain = 0, loss = 0, count = 0;
  for (let i = 1; i <= to; i++) {
    if (!(prices[i] > 0 && prices[i - 1] > 0)) continue;
    const change = prices[i] - prices[i - 1], up = change > 0 ? change : 0, down = change < 0 ? -change : 0;
    if (count < n) { gain += up; loss += down; count++; if (count === n) { gain /= n; loss /= n; } }
    else { gain = (gain * (n - 1) + up) / n; loss = (loss * (n - 1) + down) / n; }
    if (count >= n) { gains[i] = gain; losses[i] = loss; }
  }
  return { gains, losses };
}
// Wilder's RSI of a price series over n closes for every row to `to` (NaN until n changes exist).
function wilderRsi(prices, n, to) {
  const { gains, losses } = wilderGainLoss(prices, n, to);
  return gains.map((gain, i) => (losses[i] === 0 ? 100 : 100 - 100 / (1 + gain / losses[i])));
}
// Both, as the source a bare entry embeds.
const WILDER_RSI_SNIPPET = `${bareFn(wilderGainLoss)}
${bareFn(wilderRsi)}`;

// ----- Rules read on TQQQ's median close (#61-#63) -----
// What the three share: the median for every close from three windows before the Entry, where the
// rule starts running without trading, as #44's does, so the first day holds what a running
// strategy holds; and TQQQ's distance from the line, in %.
const BARE_MEDIAN_SETUP = `${bareFn(rollingMedian)}
    const W = Math.max(2, Math.round(+p.window || 250));
    const warmFrom = Math.max(0, p.startIdx - 3 * W), med = rollingMedian(T, W, Math.max(0, warmFrom - 63), p.endIdx);
    const relAt = (i) => (med[i] > 0 && T[i] > 0 ? (T[i] / med[i] - 1) * 100 : null);
    const relText = (i) => { const x = relAt(i); return x === null ? "n/a" : (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1) + "%"; };
    const MEDIAN_PANEL = "TQQQ vs its " + W + "-day median";`;
const BARE_WINDOW_PARAM = hostParam(CODE[44], "window", { text: "The line is TQQQ's median close over the last {} days.", tip: "How many trading days the median covers.\n250 is about 1 year." });
const BARE_MEDIAN_COLUMN = `    { key: "medRel", label: "vs median", tip: "How far TQQQ's close sits above (+) or below (−) its median, in percent." },`;

// #61 Bare crash exit: #44's exit as the whole strategy. Out of TQQQ from the first close under the
// exit level that comes with a flat median and enough closes under it, until the first close back
// above that level.
CODE[61] = bareStrategy({
  name: "Bare crash exit",
  params: [BARE_WINDOW_PARAM,
    hostParam(CODE[44], "exitPct", { text: "Leave TQQQ on the first close under a level {} from the line,", tip: "The exit level, as a distance from the median: −28 is 28% under it." }),
    hostParam(CODE[44], "slopeGate", { text: "but only while the line rises less than {} a year", tip: "How fast the median rose over the last 3 months, as a yearly rate.\nOff: no such condition." }),
    hostParam(CODE[44], "belowGate", { text: "and after {} closes in a row under the line.", tip: "How many days in a row TQQQ must close under the median.\nOff: no such condition." })].join('\n'),
  park: { label: "Held while out", tip: "What the money is in after the exit.", text: "Hold {} until TQQQ closes back above that level." },
  columns: BARE_MEDIAN_COLUMN,
  rest: '"tqqq"',
  panel: 'MEDIAN_PANEL',
  setup: `${BARE_MEDIAN_SETUP}
    const exitB = (+p.exitPct || 0) / 100, slopeGate = p.slopeGate == null ? 999 : +p.slopeGate, belowGate = +p.belowGate || 0;
    const crashOut = new Uint8Array(p.endIdx + 1);
    for (let i = warmFrom, out = false, below = 0; i <= p.endIdx; i++) {
      if (med[i] > 0 && T[i] > 0) {
        below = T[i] < med[i] ? below + 1 : 0;
        const earlier = i >= 63 ? med[i - 63] : NaN, slope = earlier > 0 ? (Math.pow(med[i] / earlier, 4) - 1) * 100 : 0;   // the median's rise over 63 days, as a yearly rate
        const level = med[i] * (1 + exitB);
        if (!out) out = T[i] < level && (slopeGate === 999 || slope < slopeGate) && (belowGate === 0 || below >= belowGate);
        else if (T[i] > level) out = false;
      }
      crashOut[i] = out ? 1 : 0;
    }`,
  rule: `      const want = crashOut[i] ? "cash" : "tqqq";`,
  why: `crashOut[i] ? "Crash exit, TQQQ " + relText(i) + " against its " + W + "-day median (exit level " + (p.exitPct || 0) + "%)"
        : (!wasIn && i > p.startIdx ? "Back above the crash exit level, " : "") + "TQQQ " + relText(i) + " against its " + W + "-day median"`,
  row: `          medRel: relAt(i), exitLevel: med[i] > 0 ? (+p.exitPct || 0) : null, exitPx: med[i] > 0 ? med[i] * (1 + exitB) : null,`,
  dashboard: `    const outNow = crashOut[p.endIdx] === 1;
    const lines = [{ key: "medRel", label: "TQQQ vs median", unit: "%", priceKey: "assetPrice" }, { key: "exitLevel", label: "Crash exit", unit: "%", priceKey: "exitPx" }];
    const card = { label: "Crash exit", icon: "shield", tone: outNow ? "bad" : "good", value: outNow ? "Out" : "In TQQQ",
      sub: relText(p.endIdx) + " vs " + (p.exitPct || 0) + "%",
      tip: "TQQQ against its " + W + "-day median, and the exit level.\\nA close under the level sells, once the median is flat and enough days closed under it.\\nThe first close back above it buys." };
    const decision = callOf(!outNow, "Crash exit", relText(p.endIdx) + " vs " + (p.exitPct || 0) + "%", outNow ? "out until TQQQ closes back above the exit level" : "TQQQ " + relText(p.endIdx) + " against its median");`,
});

// #62 Bare sell line: #45's sell line as the whole strategy: sold on the first close under it,
// bought back after the closes in a row above it. Without #45's earlier way back for deep
// corrections (the line half way from the low) and without its buy-back line.
CODE[62] = bareStrategy({
  name: "Bare sell line",
  params: [BARE_WINDOW_PARAM,
    hostParam(CODE[45], "exitPct", { text: "Sell TQQQ on the first close under a level {} from the line.", tip: "The sell line, as a distance from the median: −3 is 3% under it." }),
    hostParam(CODE[45], "confirmDays", { text: "Buy back after {} closes in a row above it.", tip: "How many days in a row TQQQ must close above the sell line to buy back.\nA close under it starts the count again." })].join('\n'),
  park: { label: "Held while sold", tip: "What the money is in between the sale and the buy-back.", text: "While sold hold {}." },
  columns: `${BARE_MEDIAN_COLUMN}
    { key: "closesAbove", label: "Closes above", tip: "While sold: how many days in a row TQQQ has closed above the sell line." },`,
  rest: '"tqqq"',
  panel: 'MEDIAN_PANEL',
  setup: `${BARE_MEDIAN_SETUP}
    const exitB = (+p.exitPct || 0) / 100, confirmDays = Math.max(1, Math.round(+p.confirmDays) || 1);
    const soldAt = new Uint8Array(p.endIdx + 1), aboveAt = new Int32Array(p.endIdx + 1);
    for (let i = warmFrom, sold = false, above = 0; i <= p.endIdx; i++) {
      if (med[i] > 0 && T[i] > 0) {
        const level = med[i] * (1 + exitB);
        above = T[i] > level ? above + 1 : 0;
        if (!sold) { if (T[i] < level) { sold = true; above = 0; } }
        else if (above >= confirmDays) sold = false;
      }
      soldAt[i] = sold ? 1 : 0; aboveAt[i] = above;
    }
    const closesText = confirmDays + (confirmDays > 1 ? " closes in a row" : " close");`,
  rule: `      const want = soldAt[i] ? "cash" : "tqqq";`,
  why: `soldAt[i] ? (wasIn ? "Closed under the sell line, " : "Sold, " + aboveAt[i] + " of " + confirmDays + " closes above the sell line, ") + "TQQQ " + relText(i) + " against its " + W + "-day median"
        : (!wasIn && i > p.startIdx ? closesText + " above the sell line, " : "") + "TQQQ " + relText(i) + " against its " + W + "-day median"`,
  row: `          medRel: relAt(i), sellLevel: med[i] > 0 ? (+p.exitPct || 0) : null, sellPx: med[i] > 0 ? med[i] * (1 + exitB) : null,
          ...(soldAt[i] ? { closesAbove: Math.min(aboveAt[i], confirmDays) } : {}),`,
  dashboard: `    const soldNow = soldAt[p.endIdx] === 1;
    const lines = [{ key: "medRel", label: "TQQQ vs median", unit: "%", priceKey: "assetPrice" }, { key: "sellLevel", label: "Sell line", unit: "%", priceKey: "sellPx" }];
    const card = { label: "Sell line", icon: "shield", tone: soldNow ? "bad" : "good", value: soldNow ? "Sold" : "In TQQQ",
      sub: soldNow ? aboveAt[p.endIdx] + " of " + confirmDays + " closes above" : relText(p.endIdx) + " vs " + (p.exitPct || 0) + "%",
      tip: "TQQQ against its " + W + "-day median, and the sell line.\\nThe first close under the line sells.\\nIt buys back after " + closesText + " above it." };
    const decision = callOf(!soldNow, "Sell line", relText(p.endIdx) + " vs " + (p.exitPct || 0) + "%", soldNow ? "sold; buys back after " + closesText + " above the sell line" : "TQQQ " + relText(p.endIdx) + " against its median");`,
});

// #59-#62's defaults since 27 November 2026: the user's picks on the maps of 2010-2025 ("set these as defaults"). With
// $80K and $3K a month, before in brackets: month-end dip 44.1% a year, max drawdown 41.2% (13.4%, 17.2%); big days
// 53.3%, 60.3% (48.5%, 82.6%); crash exit 69.4%, 62.1% (46.3%, 69.9%); sell line 72.7%, 63.6% (37.7%, 48.1%).
CODE[59] = withDefaults(CODE[59], { name: "Bare month-end dip", defaults: { dipDay: 6, dipUnder: 5, dipUnderMax: 68, dipSellDay: 3, park: "soxx" } });
CODE[60] = withDefaults(CODE[60], { name: "Bare big days", defaults: { bigRise: 5 } });
// #61 since 30 November 2026: the user's next pick on that map, with GLD frozen ("set this as default"): a 119-day
// median, 6.4% under it, while it rises less than 99% a year, GLD while out, a switch at one close. $80K and $3K a
// month: 49.2% a year, max drawdown 48.1% (the defaults before, with SOXL while out: 69.6%, 62.1%).
// Since 1 December 2026 the user's next pick ("set this as default"), five moved: a 140-day median (119), 7.5% under
// it (6.4%), while it rises less than 89% a year (99%), BRKB while out (GLD; BRKB was already on the user's copy), a
// switch over two days (one close). $80K and $3K a month: 46.3% a year, max drawdown 51.9% (49.2%, 48.1% before).
// Since 2 December 2026 the user's pick on that map fitted at a 0.1% trading cost and shipped at 0.02% ("set this as
// default"): a 7-day median (140), 8.2% under it (7.5%), the rise limit off (89%), SOXL while out (BRKB); 68.6% a year,
// max drawdown 61.7% on that map (43.7%, 52.0%). At these settings it is #62 at 8.2% in place of 8.5%.
CODE[61] = withDefaults(CODE[61], { name: "Bare Below-median switch", defaults: { window: 7, exitPct: -8.2, slopeGate: 999, belowGate: 1, park: "soxl", splitDays: true } });
CODE[62] = withDefaults(CODE[62], { name: "Bare sell line", defaults: { window: 7, exitPct: -8.5, confirmDays: 1, park: "soxl" } });

// #63 Bare buy-back line: the dip-buy of #45 as a trade of its own. In #45 the line only acts
// while the sell line has sold, and the TQQQ it buys is kept once the price is back above the sell
// line. Alone it needs an end: here the trade runs from the first close at or under the buy-back
// line to the first close above the sell line, the stretch the buy-back adds in #45. Without #45's
// stop on the buy and its second sale under the line.
CODE[63] = bareStrategy({
  name: "Bare buy-back line",
  params: [BARE_WINDOW_PARAM,
    withoutOff(hostParam(CODE[45], "bbPct", { text: "Buy TQQQ at the first close {} from the line or lower.", tip: "The buy-back line, as a distance from the median: −34 is 34% under it." })),
    hostParam(CODE[45], "exitPct", { text: "Sell at the first close above a level {} from the line.", tip: "The trade sells at the first close above this level.\nIn the full buy-back strategy this is the sell line.\nAbove it, that strategy's other rules hold TQQQ anyway." })].join('\n'),
  park: BARE_PARK_BETWEEN_TRADES,
  columns: BARE_MEDIAN_COLUMN,
  rest: '"cash"',
  panel: 'MEDIAN_PANEL',
  setup: `${BARE_MEDIAN_SETUP}
    const bbPct = +p.bbPct, bbB = bbPct / 100, exitB = (+p.exitPct || 0) / 100;
    const boughtAt = new Uint8Array(p.endIdx + 1);
    for (let i = warmFrom, bought = false; i <= p.endIdx; i++) {
      if (med[i] > 0 && T[i] > 0) {
        if (!bought) bought = T[i] <= med[i] * (1 + bbB);
        else if (T[i] > med[i] * (1 + exitB)) bought = false;
      }
      boughtAt[i] = bought ? 1 : 0;
    }`,
  rule: `      const want = boughtAt[i] ? "tqqq" : "cash", openBefore = boughtAt[i - 1] === 1;   // the prior close, so the Entry row of a trade opened earlier says so`,
  why: `boughtAt[i] ? (openBefore ? "Buy-back trade open, " : "At or under the buy-back line (" + bbPct + "%), ") + "TQQQ " + relText(i) + " against its " + W + "-day median"
        : (openBefore ? "Back above the sell line (" + (p.exitPct || 0) + "%), " : "") + "TQQQ " + relText(i) + " against its " + W + "-day median"`,
  row: `          medRel: relAt(i), buyBackLevel: med[i] > 0 ? bbPct : null, buyBackPx: med[i] > 0 ? med[i] * (1 + bbB) : null,
          sellLevel: med[i] > 0 ? (+p.exitPct || 0) : null, sellPx: med[i] > 0 ? med[i] * (1 + exitB) : null,`,
  dashboard: `    const inNow = boughtAt[p.endIdx] === 1;
    const lines = [{ key: "medRel", label: "TQQQ vs median", unit: "%", priceKey: "assetPrice" }, { key: "buyBackLevel", label: "Buy-back line", unit: "%", priceKey: "buyBackPx" }, { key: "sellLevel", label: "Sold above", unit: "%", priceKey: "sellPx" }];
    const vsLine = relText(p.endIdx) + " vs " + (inNow ? (p.exitPct || 0) : bbPct) + "%";   // against the line that trades next
    const card = { label: "Buy-back line", icon: "trendDown", tone: inNow ? "good" : "", value: inNow ? "In a trade" : "Waiting", sub: vsLine,
      tip: "TQQQ against its " + W + "-day median.\\nA close at or under the buy-back line buys.\\nThe first close above the sell line sells." };
    const decision = callOf(inNow, "Buy-back line", vsLine, inNow ? "buy-back trade open; sold at the first close above the sell line" : "waiting for a close at or under the buy-back line");`,
});

// ----- Rules read on TQQQ's lead over QQQ (#64-#66) -----
// The three run #47's own settings, lead and state rules (the STRETCH_ snippets above CODE[47])
// with the other rules switched off, over the whole history, so each close's state is the one a
// strategy running all along is in. Their settings are #53's, lifted with its defaults.
// `off` switches rules off through p; stateAt[i] is 0 in, 1 aside at the ceiling, 2 floor broken,
// 3 deep buy; backLiveAt[i] is 1 while the floor's way back can still buy; `said` holds the words
// of each change.
const bareLeadSetup = (comment, off) => `${comment}
    p = Object.assign({}, p, ${JSON.stringify(off)});
    const n = dates.length, Q = data.qqq, dGuard = 0, rel = [];   // no deep buy guard here
${STRETCH_SETTINGS_SNIPPET}
${STRETCH_LEAD_SNIPPET}
${STRETCH_STATE_SNIPPET}
    const STATES = ["in", "top", "brk", "deep"], stateAt = new Uint8Array(p.endIdx + 1), backLiveAt = new Uint8Array(p.endIdx + 1), said = new Map();
    for (let i = 0; i <= p.endIdx; i++) { advance(i); stateAt[i] = STATES.indexOf(state); backLiveAt[i] = backLive() ? 1 : 0; if (whyIdx === i) said.set(i, why); }
    const leadAt = (i) => (lead[i] === lead[i] ? lead[i] : null);
    const leadSays = (i) => (lead[i] === lead[i] ? "TQQQ is " + leadTxt(lead[i]) : "no lead yet");
    const LEAD_PANEL = "TQQQ vs QQQ";`;
const BARE_LEAD_PARAMS = [hostParam(FIT_WITH_FLOOR, "lookbackDays"), hostParam(FIT_WITH_FLOOR, "startAvgDays")];
const BARE_LEAD_COLUMN = `    { key: "lead", label: "Lead", tip: "TQQQ's growth over the lookback against QQQ's, in %.\\n100 means TQQQ grew twice as much." },`;

// #64 Bare ceiling: aside from the first close with the lead at or over the ceiling until the first
// close with it at or under the back level. #47 holds SQQQ for a set number of days there; here the
// out holding is a setting, cash unless picked.
CODE[64] = bareStrategy({
  name: "Bare ceiling",
  params: BARE_LEAD_PARAMS.concat([withoutOff(hostParam(FIT_WITH_FLOOR, "topLead")), hostParam(FIT_WITH_FLOOR, "backLead")]).join('\n'),
  park: { label: "Held while aside", tip: "What the money is in while stepped aside.", text: "While aside hold {}." },
  columns: BARE_LEAD_COLUMN,
  rest: '"tqqq"',
  panel: 'LEAD_PANEL',
  setup: bareLeadSetup(`    // The ceiling on its own: the floor and the deep buy are off.`, { floorLead: -9999, deepLead: -9999, floorHold: "cash", floorBackDays: 0 }),
  rule: `      const want = stateAt[i] === 1 ? "cash" : "tqqq";`,
  why: `said.get(i) || leadSays(i) + (stateAt[i] === 1 ? ", stepped aside at the ceiling" : "")`,
  row: `          lead: leadAt(i), ceilingLine: lead[i] === lead[i] ? (stateAt[i] === 1 && band ? back : top) : null,`,
  dashboard: `    const asideNow = stateAt[p.endIdx] === 1, levelNow = asideNow && band ? back : top, leadNow = leadAt(p.endIdx);
    const leadVs = leadNow === null ? "no lead yet" : "lead " + leadNow.toFixed(0) + "% vs " + levelNow + "%";
    const lines = [{ key: "lead", label: "TQQQ ahead of QQQ", unit: "%" }, { key: "ceilingLine", label: "Ceiling", unit: "%" }];
    const card = { label: "Ceiling", icon: "trendUp", tone: asideNow ? "bad" : "good", value: asideNow ? "Stepped aside" : "In TQQQ", sub: leadVs,
      tip: "TQQQ's lead over QQQ against the ceiling (" + top + "%).\\nAt or over it, the money steps aside.\\nBack in TQQQ at " + back + "% or under." };
    const decision = callOf(!asideNow, "Ceiling", leadVs, asideNow ? "aside until the lead is down to " + back + "%" : leadSays(p.endIdx));`,
});

// #65 Bare floor: sold from the first close with the lead under the floor until the lead has
// recovered, by the closes in a row at the re-entry level or by #53's way back. No deep buy.
CODE[65] = bareStrategy({
  name: "Bare floor",
  params: BARE_LEAD_PARAMS.concat([withoutOff(hostParam(FIT_WITH_FLOOR, "floorLead")),
    hostParam(FIT_WITH_FLOOR, "floorBackDays", { tip: "A break that reverses within this many days is undone.\nTQQQ is bought back without waiting for the re-entry lead." }, ["floorHold"]), hostParam(FIT_WITH_FLOOR, "floorBackOver", {}, ["floorHold"]), hostParam(FIT_WITH_FLOOR, "floorBackCloses", {}, ["floorHold"]),
    hostParam(FIT_WITH_FLOOR, "reentryLead"), hostParam(FIT_WITH_FLOOR, "reentryCloses")]).join('\n'),
  park: { label: "Held after the break", tip: "What the money is in while the floor is broken.", text: "After the break hold {}." },
  columns: BARE_LEAD_COLUMN,
  rest: '"tqqq"',
  panel: 'LEAD_PANEL',
  setup: bareLeadSetup(`    // The floor on its own: the ceiling and the deep buy are off. The way back needs "cash after the break" in #47; here it runs with any out holding.`, { topLead: 9999, deepLead: -9999, floorHold: "cash" }),
  rule: `      const want = stateAt[i] === 2 ? "cash" : "tqqq";`,
  why: `said.get(i) || leadSays(i) + (stateAt[i] === 2 ? ", the floor is broken" : "")`,
  row: `          lead: leadAt(i), floorLine: lead[i] === lead[i] ? (backLiveAt[i] ? backLevel : stateAt[i] === 2 ? reentry : floor) : null,`,
  dashboard: `    // The level the lead is read against: the way back's while it can still buy (as #47 draws its floor line), else the re-entry level or the floor.
    const brokenNow = stateAt[p.endIdx] === 2, wayBackNow = backLiveAt[p.endIdx] === 1, levelNow = wayBackNow ? backLevel : brokenNow ? reentry : floor, leadNow = leadAt(p.endIdx);
    const inARow = (count) => count + (count > 1 ? " closes in a row" : " close"), daysLeft = backDays - days;   // days: the closes since the break, left by the replay at the last close
    const boughtBackAfter = (wayBackNow ? inARow(backLeft()) + " at " + backLevel + "% or more within " + daysLeft + (daysLeft > 1 ? " days" : " day") + ", or " : "") + inARow(closesNeeded) + " at " + reentry + "% or more";
    const leadVs = leadNow === null ? "no lead yet" : "lead " + leadNow.toFixed(0) + "% vs " + levelNow + "%";
    const lines = [{ key: "lead", label: "TQQQ ahead of QQQ", unit: "%" }, { key: "floorLine", label: "Floor", unit: "%" }];
    const card = { label: "Floor", icon: "trendDown", tone: brokenNow ? "bad" : "good", value: brokenNow ? "Broken" : "In TQQQ", sub: leadVs,
      tip: "TQQQ's lead over QQQ against the floor (" + floor + "%).\\nUnder it, TQQQ is sold.\\nIt is bought back after " + closesNeeded + " closes in a row at " + reentry + "% or more" + (backDays > 0 ? ", or within " + backDays + " days after " + backNeeded + " closes at " + backLevel + "% or more." : ".") };
    const decision = callOf(!brokenNow, "Floor", leadVs, brokenNow ? "sold; bought back after " + boughtBackAfter : leadSays(p.endIdx));`,
});

// #66 Bare deep buy: the deep buy of #47 as a trade of its own. In #47 it only acts while the
// floor is broken, and the TQQQ it buys is kept once the lead has recovered. Alone it needs an end:
// here the trade runs from the close the deep buy is made at to the first close with the lead back
// at the re-entry level, the stretch the deep buy adds. The floor's other settings stay #53's.
CODE[66] = bareStrategy({
  name: "Bare deep buy",
  params: BARE_LEAD_PARAMS.concat([
    withoutOff(hostParam(FIT_WITH_FLOOR, "floorLead", { text: "The deep buy is armed once TQQQ's lead falls under {}.", tip: "In the full strategy, the floor sells here.\nA deep buy can follow while the floor stays broken." })),
    withoutOff(hostParam(FIT_WITH_FLOOR, "deepLead", { text: "Then buy TQQQ at the first close with the lead at {} or lower.", tip: "Negative means TQQQ is behind QQQ." })),
    hostParam(FIT_WITH_FLOOR, "reentryLead", { text: "Sell once the lead is back at {} or more.", tip: "In the full strategy, the lead counts as recovered here.\nFrom there, its other rules hold TQQQ anyway." })]).join('\n'),
  park: BARE_PARK_BETWEEN_TRADES,
  columns: BARE_LEAD_COLUMN,
  rest: '"cash"',
  panel: 'LEAD_PANEL',
  setup: bareLeadSetup(`    // The deep buy on its own: the ceiling is off; the floor runs, with #53's way back and closes, to say when a deep buy can be made.`,
    { topLead: 9999, floorHold: "cash", floorBackDays: hostDefault(FIT_WITH_FLOOR, "floorBackDays"), floorBackOver: hostDefault(FIT_WITH_FLOOR, "floorBackOver"), floorBackCloses: hostDefault(FIT_WITH_FLOOR, "floorBackCloses"), reentryCloses: hostDefault(FIT_WITH_FLOOR, "reentryCloses") }),
  rule: `      const want = stateAt[i] === 3 ? "tqqq" : "cash";`,
  why: `said.get(i) || leadSays(i) + (stateAt[i] === 3 ? ", deep buy held" : stateAt[i] === 2 ? ", armed: the floor is broken" : "")`,
  row: `          lead: leadAt(i), deepLine: lead[i] === lead[i] ? deep : null, soldLine: lead[i] === lead[i] ? reentry : null,`,
  dashboard: `    const stateNow = stateAt[p.endIdx], inNow = stateNow === 3, leadNow = leadAt(p.endIdx);
    const leadVs = leadNow === null ? "no lead yet" : "lead " + leadNow.toFixed(0) + "% vs " + (inNow ? reentry : deep) + "%";
    const lines = [{ key: "lead", label: "TQQQ ahead of QQQ", unit: "%" }, { key: "deepLine", label: "Deep buy", unit: "%" }, { key: "soldLine", label: "Sold at", unit: "%" }];
    const card = { label: "Deep buy", icon: "trendDown", tone: inNow ? "good" : "", value: inNow ? "In a trade" : stateNow === 2 ? "Armed" : "Waiting", sub: leadVs,
      tip: "TQQQ's lead over QQQ.\\nOnce it has fallen under the floor (" + floor + "%), a close at " + deep + "% or lower buys TQQQ.\\nThe trade is sold with the lead back at " + reentry + "% or more." };
    const decision = callOf(inNow, "Deep buy", leadVs, inNow ? "deep buy held until the lead is back at " + reentry + "%" : stateNow === 2 ? "armed: buys at a lead of " + deep + "% or lower" : "not armed: the lead is over the floor");`,
});

// #65's defaults since 27 November 2026: the user's pick on the map of 2010-2025 ("set these two too"): the lead over 252
// days ±51, the floor at 5%, back within 20 days after 4 closes 2 points over it, or after 4 closes at −66% or more,
// SOXL after the break (were 546 ±60, 0%, 3 closes, 35% for 10 closes, cash). With $80K and $3K a month 94.3% a year,
// max drawdown 59.2% (before: 17.9%, 83.2%).
CODE[65] = withDefaults(CODE[65], { name: "Bare floor", defaults: { lookbackDays: 252, startAvgDays: 51, floorLead: 5, floorBackCloses: 4, reentryLead: -66, reentryCloses: 4, park: "soxl" } });
// #63, #64 and #66's defaults since 27 November 2026: the user's picks on the maps of 2010-2025 ("include these three").
// With $80K and $3K a month, before in brackets: buy-back line 48.2% a year, max drawdown 40.1% (18.8%, 61.8%); ceiling
// 103.2%, 69.9% (68.2%, 69.9%); deep buy 83.7%, 69.9% (27.5%, 38.6%).
CODE[63] = withDefaults(CODE[63], { name: "Bare buy-back line", defaults: { window: 120, bbPct: -13, exitPct: -48, park: "qld" } });
// #64 since 1 December 2026, the user's next pick on that map ("set this as default"), four moved: the lead over 582
// days (500) ±97 (±68), aside at 89% (133%), back at 87% (12%). $80K and $3K a month: 114.6% a year, max drawdown
// 71.7% (103.5%, 69.9% before).
CODE[64] = withDefaults(CODE[64], { name: "Bare ceiling", defaults: { lookbackDays: 582, startAvgDays: 97, topLead: 89, backLead: 87, park: "soxs", splitDays: false } });
// #66 since 2 December 2026: the user's next pick on that map ("set this as default"), five moved: the lead over 260
// days (280) ±198 (±193), in at −26.5% (−24.5%), out at 76% (80%), SQQQ between trades (GLD; SQQQ was on the user's
// copy). $80K and $3K a month: 79.2% a year, max drawdown 69.9% (66.3%, 58.2% before).
CODE[66] = withDefaults(CODE[66], { name: "Bare deep buy", defaults: { lookbackDays: 260, startAvgDays: 198, floorLead: -22, deepLead: -26.5, reentryLead: 76, park: "sqqq", splitDays: false } });

// #67 Bare SOXL lead: "SOXL instead of TQQQ" of #52 and #53 as the whole strategy: TQQQ, and SOXL
// from the first close with SOXL's lead over SOXX under the entry level until the first close with
// it over the exit level. The lead loop is theirs (withSoxlPile); the settings are #53's.
CODE[67] = bareStrategy({
  name: "Bare SOXL lead",
  params: [hostParam(FIT_WITH_FLOOR, "soxlLeadDays", { tip: "How many trading days of growth are compared, SOXL's against SOXX's.\n380 is about 18 months." }, ["soxlWhen"]), hostParam(FIT_WITH_FLOOR, "soxlLeadEnter", {}, ["soxlWhen"]), hostParam(FIT_WITH_FLOOR, "soxlLeadExit", {}, ["soxlWhen"])].join('\n'),
  out: '"soxl"',
  trips: { price: 'data.soxl[i] / T[i]', up: true, word: "won", label: "Times in SOXL", lastLabel: "In SOXL, last year",
    tip: "Each stretch in SOXL instead of TQQQ is one time.\nSecond line: the share of them where SOXL beat TQQQ over the stretch, and SOXL's average move against TQQQ's, before costs." },
  columns: `    { key: "soxlLead", label: "SOXL lead", tip: "SOXL's growth over the lookback against SOXX's, in percent." },`,
  rest: '"tqqq"',
  panel: '"SOXL vs SOXX"',
  setup: `    // SOXL in place of TQQQ on its lead over SOXX, over the whole history.
    if (!(data.soxl && data.soxx)) throw new Error("The SOXL lead needs SOXL's and SOXX's prices (data.soxl, data.soxx)");
    const LD = Math.max(1, Math.round(+p.soxlLeadDays || 380)), leadIn = p.soxlLeadEnter == null ? -15 : +p.soxlLeadEnter, leadOut = p.soxlLeadExit == null ? 90 : +p.soxlLeadExit;
    const soxlLead = new Float64Array(p.endIdx + 1).fill(NaN), soxlOnAt = new Uint8Array(p.endIdx + 1);
    for (let i = LD, on = false; i <= p.endIdx; i++) {
      const s0 = data.soxl[i - LD], x0 = data.soxx[i - LD];
      if (!(s0 > 0 && x0 > 0 && data.soxl[i] > 0 && data.soxx[i] > 0)) continue;
      soxlLead[i] = (data.soxl[i] / (s0 * (data.soxx[i] / x0)) - 1) * 100;
      if (!on && soxlLead[i] < leadIn) on = true; else if (on && soxlLead[i] > leadOut) on = false;
      soxlOnAt[i] = on ? 1 : 0;
    }
    const soxlSays = (i) => (soxlLead[i] === soxlLead[i] ? "SOXL's lead over SOXX is " + soxlLead[i].toFixed(0) + "%" : "no SOXL lead yet");`,
  rule: `      const want = soxlOnAt[i] ? "cash" : "tqqq";   // "cash" is out of TQQQ: in SOXL`,
  why: `soxlSays(i) + (soxlOnAt[i] ? (wasIn && i > p.startIdx ? ", under " + leadIn + "%" : ", SOXL held") : !wasIn && i > p.startIdx ? ", over " + leadOut + "%" : "")`,
  row: `          soxlLead: soxlLead[i] === soxlLead[i] ? soxlLead[i] : null, soxlLeadIn: soxlLead[i] === soxlLead[i] ? leadIn : null, soxlLeadOut: soxlLead[i] === soxlLead[i] ? leadOut : null,`,
  dashboard: `    const soxlNow = soxlOnAt[p.endIdx] === 1, leadNow = soxlLead[p.endIdx];
    const leadVs = leadNow === leadNow ? "lead " + leadNow.toFixed(0) + "% vs " + (soxlNow ? leadOut : leadIn) + "%" : "no lead yet";
    const lines = [{ key: "soxlLead", label: "SOXL ahead of SOXX", unit: "%" }, { key: "soxlLeadIn", label: "Hold SOXL under", unit: "%" }, { key: "soxlLeadOut", label: "Back to TQQQ over", unit: "%" }];
    const card = { label: "SOXL instead of TQQQ", icon: "activity", tone: "good", value: soxlNow ? "In SOXL" : "In TQQQ", sub: leadVs,
      tip: "SOXL's growth over " + LD + " trading days against SOXX's.\\nSOXL is held from the first close with the lead under " + leadIn + "% until the first close with it over " + leadOut + "%." };
    const decision = { action: soxlNow ? "Hold SOXL" : "Hold TQQQ", tone: "good", note: soxlSays(p.endIdx) + (soxlNow ? "; SOXL until it is over " + leadOut + "%" : "; TQQQ until it is under " + leadIn + "%"),
      reasons: [{ name: "SOXL vs SOXX", val: leadVs, tag: soxlNow ? "SOXL" : "TQQQ", lean: "buy" }] };`,
});

// ----- Rules read on QQQ's momentum (#68-#70) -----
const BARE_RSI_DAYS = (days, tip) => `    { id: "rsiDays", label: "RSI over (days)", tip: "${tip}", text: "Read QQQ's RSI over {} days.", default: ${days}, options: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 25, 30] },`;
const BARE_RSI_SETUP = `${WILDER_RSI_SNIPPET}
    const RD = Math.max(2, Math.round(+p.rsiDays || 10)), rsi = wilderRsi(data.qqq, RD, p.endIdx);
    const rsiSays = (i) => (rsi[i] === rsi[i] ? "QQQ's RSI(" + RD + ") is " + rsi[i].toFixed(0) : "no RSI yet");
    const RSI_PANEL = "QQQ RSI(" + RD + ")";`;
const BARE_RSI_COLUMN = `    { key: "rsi", label: "RSI", tip: "QQQ's RSI over the days set, 0 to 100." },`;

// #68 Bare RSI overheat: the overheat exit and cool gate of #23 (and of the SMA engine and #15,
// each with its own numbers) as the whole strategy: out of TQQQ from a close with QQQ's RSI at the
// overheat level until the first close with it under the cool level.
CODE[68] = bareStrategy({
  name: "Bare RSI overheat",
  params: [BARE_RSI_DAYS(10, "How many days the RSI looks back.\\nFewer days swing faster."),
    `    { id: "oh", label: "Leave at RSI (≥)", tip: "A close with the RSI at this level or higher leaves TQQQ.", text: "Leave TQQQ when it reaches {}.", default: 85, options: Array.from({ length: 50 }, (_, k) => 50 + k) },`,
    `    { id: "cool", label: "Back at RSI (<)", tip: "TQQQ is bought back at the first close with the RSI under this.", text: "Go back once it is under {}.", default: 60, options: Array.from({ length: 80 }, (_, k) => 20 + k) },`].join('\n'),
  park: { label: "Held while out", tip: "What the money is in while the RSI cools.", text: "While out hold {}." },
  columns: BARE_RSI_COLUMN,
  rest: '"tqqq"',
  panel: 'RSI_PANEL',
  setup: `${BARE_RSI_SETUP}
    const oh = p.oh == null ? 85 : +p.oh, cool = p.cool == null ? 60 : +p.cool;
    const hotAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, hot = false; i <= p.endIdx; i++) {
      if (rsi[i] === rsi[i]) { if (!hot) hot = rsi[i] >= oh; else if (rsi[i] < cool && rsi[i] < oh) hot = false; }
      hotAt[i] = hot ? 1 : 0;
    }`,
  rule: `      const want = hotAt[i] ? "cash" : "tqqq";`,
  why: `rsiSays(i) + (hotAt[i] ? (wasIn && i > p.startIdx ? ", at or over " + oh : ", waiting for it under " + cool) : !wasIn && i > p.startIdx ? ", under " + cool : "")`,
  row: `          rsi: rsi[i] === rsi[i] ? rsi[i] : null, overheatLine: rsi[i] === rsi[i] ? oh : null, coolLine: rsi[i] === rsi[i] ? cool : null,`,
  dashboard: `    const hotNow = hotAt[p.endIdx] === 1, rsiNow = rsi[p.endIdx];
    const rsiVs = rsiNow === rsiNow ? "RSI " + rsiNow.toFixed(0) + " vs " + (hotNow ? cool : oh) : "no RSI yet";
    const lines = [{ key: "rsi", label: "QQQ RSI(" + RD + ")", unit: "num" }, { key: "overheatLine", label: "Overheat", unit: "num" }, { key: "coolLine", label: "Cool", unit: "num" }];
    const card = { label: "RSI overheat", icon: "activity", tone: hotNow ? "bad" : "good", value: hotNow ? "Out" : "In TQQQ", sub: rsiVs,
      tip: "QQQ's RSI over " + RD + " days.\\nAt " + oh + " or higher TQQQ is sold.\\nUnder " + cool + " it is bought back." };
    const decision = callOf(!hotNow, "RSI overheat", rsiVs, hotNow ? "out until the RSI is under " + cool : rsiSays(p.endIdx));`,
});

// #69 Bare RSI(2) dip-buy: Connors' entry and exit of #22 without its trend filter: TQQQ from a
// close with QQQ's RSI(2) under the buy level until the first close with it over the sell level.
CODE[69] = bareStrategy({
  name: "Bare RSI(2) dip-buy",
  params: [BARE_RSI_DAYS(2, "How many days the RSI looks back.\\nConnors' rule uses 2."),
    `    { id: "buy", label: "Buy at RSI (<)", tip: "A close with the RSI under this buys TQQQ.", text: "Buy TQQQ when it drops under {}.", default: 20, options: Array.from({ length: 50 }, (_, k) => 1 + k) },`,
    `    { id: "sell", label: "Sell at RSI (>)", tip: "The first close with the RSI over this sells.", text: "Sell once it is over {}.", default: 95, options: Array.from({ length: 50 }, (_, k) => 50 + k) },`].join('\n'),
  park: BARE_PARK_BETWEEN_TRADES,
  columns: BARE_RSI_COLUMN,
  rest: '"cash"',
  panel: 'RSI_PANEL',
  setup: `${BARE_RSI_SETUP}
    const buyUnder = p.buy == null ? 20 : +p.buy, sellOver = p.sell == null ? 95 : +p.sell;
    const dipAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, held = false; i <= p.endIdx; i++) {
      if (rsi[i] === rsi[i]) { if (!held) held = rsi[i] < buyUnder; else if (rsi[i] > sellOver) held = false; }
      dipAt[i] = held ? 1 : 0;
    }`,
  rule: `      const want = dipAt[i] ? "tqqq" : "cash", openBefore = dipAt[i - 1] === 1;   // the prior close, so the Entry row of a trade opened earlier says so`,
  why: `rsiSays(i) + (dipAt[i] ? (openBefore ? ", trade open until it is over " + sellOver : ", under " + buyUnder) : openBefore ? ", over " + sellOver : "")`,
  row: `          rsi: rsi[i] === rsi[i] ? rsi[i] : null, rsiBuyLine: rsi[i] === rsi[i] ? buyUnder : null, rsiSellLine: rsi[i] === rsi[i] ? sellOver : null,`,
  dashboard: `    const inNow = dipAt[p.endIdx] === 1, rsiNow = rsi[p.endIdx];
    const rsiVs = rsiNow === rsiNow ? "RSI " + rsiNow.toFixed(0) + " vs " + (inNow ? sellOver : buyUnder) : "no RSI yet";
    const lines = [{ key: "rsi", label: "QQQ RSI(" + RD + ")", unit: "num" }, { key: "rsiBuyLine", label: "Buy under", unit: "num" }, { key: "rsiSellLine", label: "Sell over", unit: "num" }];
    const card = { label: "RSI dip-buy", icon: "activity", tone: inNow ? "good" : "", value: inNow ? "In a trade" : "Waiting", sub: rsiVs,
      tip: "QQQ's RSI over " + RD + " days.\\nUnder " + buyUnder + " buys TQQQ.\\nOver " + sellOver + " sells." };
    const decision = callOf(inNow, "RSI dip-buy", rsiVs, inNow ? "trade open until the RSI is over " + sellOver : rsiSays(p.endIdx));`,
});

// #67-#69's defaults since 27 November 2026: the user's picks on the maps of 2010-2025 ("set these as defaults"). With
// $80K and $3K a month, before in brackets: SOXL lead 71.8% a year, max drawdown 62.1% (55.5%, 87.5%); RSI overheat
// and RSI(2) dip-buy both 74.4%, 76.5% (44.1%, 81.6% and 45.9%, 69.3%). At these settings #68 and #69 are one rule:
// TQQQ from QQQ's RSI(6) under 23 until it is over 92, SOXS the rest; they hold the same fund on every close.
CODE[67] = withDefaults(CODE[67], { name: "Bare SOXL lead", defaults: { soxlLeadDays: 100, soxlLeadEnter: -10, soxlLeadExit: -50 } });
// #68 since 30 November 2026: the user's next pick on that map, with GLD frozen ("set this as default"): QQQ's RSI(2), out
// at 51, back under 29, GLD while out, one close. With $80K and $3K a month 41.0% a year, max drawdown 39.5% (the
// defaults before, with SOXS while out: 74.6%, 76.5%). #69 keeps the 27 November settings. Since 2 December 2026 the
// user's pick on that map fitted at a 0.1% trading cost and shipped at 0.02% ("set this as default"): the 27 November
// settings again, RSI(6), out at 92, back under 23, one close, but QQQ while out (SOXS lost 59.8% in 2026 to 1
// December; the user, the same evening: "use these defaults"); so #68 is #69's rule with QQQ in SOXS's place.
CODE[68] = withDefaults(CODE[68], { name: "Bare RSI overheat", defaults: { rsiDays: 6, oh: 92, cool: 23, park: "qqq", splitDays: false } });
CODE[69] = withDefaults(CODE[69], { name: "Bare RSI(2) dip-buy", defaults: { rsiDays: 6, buy: 23, sell: 92, park: "soxs", splitDays: false } });

// #70 Bare MACD: #17's signal without its trailing stop: TQQQ while QQQ's MACD (its fast and slow
// exponential averages of the closes, and the signal line's days: 12, 26 and 9 by default) is above its
// signal line and above zero. The averages run from the data's first close, where #17 starts them 60 days
// before the Entry. The three numbers are settings since 27 November 2026 (the user: "can you make sure
// these three numbers are dropdown and choosable"); they have no ⓘ of their own, so the sentence reads as
// one, "QQQ's MACD (12, 26, 9)", and the held fund's ⓘ at its end says what they are.
CODE[70] = bareStrategy({
  name: "Bare MACD",
  params: `    { id: "fastDays", label: "MACD fast (days)", text: "Hold TQQQ while QQQ's MACD ({},", default: 12, options: Array.from({ length: 39 }, (_, k) => 2 + k) },
    { id: "slowDays", label: "MACD slow (days)", text: "{},", default: 26, options: Array.from({ length: 91 }, (_, k) => 10 + k) },
    { id: "signalDays", label: "MACD signal (days)", text: "{}) is above its signal line and above zero;", default: 9, options: Array.from({ length: 29 }, (_, k) => 2 + k) },`,
  park: { label: "Held while out", tip: "What the money is in while the MACD is under its signal line or under zero.\\nThe three numbers: the fast and slow averages' days, then the signal line's.\\nThe MACD is QQQ's fast exponential average minus its slow one.\\nThe signal line is the MACD's own exponential average.", text: "hold {} otherwise." },
  columns: `    { key: "macd", label: "MACD", tip: "QQQ's fast exponential average close minus its slow one." },
    { key: "macdSignal", label: "Signal", tip: "The MACD's own exponential average, over the signal line's days." },`,
  rest: '"cash"',
  panel: '"QQQ MACD"',
  setup: `    // QQQ's MACD over the whole history: the fast and slow exponential averages, their difference, and its own
    // average over the signal line's days (12, 26 and 9 by default).
    const macdAt = new Float64Array(p.endIdx + 1).fill(NaN), signalAt = new Float64Array(p.endIdx + 1).fill(NaN), bullAt = new Uint8Array(p.endIdx + 1);
    {
      const days = (v, dflt) => Math.max(1, Math.round(v == null ? dflt : +v));
      const kFast = 2 / (days(p.fastDays, 12) + 1), kSlow = 2 / (days(p.slowDays, 26) + 1), kSignal = 2 / (days(p.signalDays, 9) + 1), sig = data.qqq;
      let eFast = 0, eSlow = 0, macd = 0, signal = 0, started = false;
      for (let i = 0; i <= p.endIdx; i++) {
        if (sig[i] > 0) {
          if (!started) { eFast = sig[i]; eSlow = sig[i]; started = true; }
          else { eFast += kFast * (sig[i] - eFast); eSlow += kSlow * (sig[i] - eSlow); macd = eFast - eSlow; signal += kSignal * (macd - signal); }
        }
        if (started) { macdAt[i] = macd; signalAt[i] = signal; bullAt[i] = macd > signal && macd > 0 ? 1 : 0; }
      }
    }
    const macdSays = (i) => (macdAt[i] === macdAt[i] ? "QQQ's MACD " + macdAt[i].toFixed(2) + ", signal line " + signalAt[i].toFixed(2) : "no MACD yet");`,
  rule: `      const want = bullAt[i] ? "tqqq" : "cash";`,
  why: `macdSays(i) + (bullAt[i] ? (wasIn ? "" : ": above its signal line and zero") : wasIn ? (macdAt[i] > 0 ? ": under its signal line" : ": under zero") : "")`,
  row: `          macd: macdAt[i] === macdAt[i] ? macdAt[i] : null, macdSignal: signalAt[i] === signalAt[i] ? signalAt[i] : null, macdZero: macdAt[i] === macdAt[i] ? 0 : null,`,
  dashboard: `    const bullNow = bullAt[p.endIdx] === 1;
    const macdVs = macdAt[p.endIdx] === macdAt[p.endIdx] ? macdAt[p.endIdx].toFixed(2) + " vs " + signalAt[p.endIdx].toFixed(2) : "no MACD yet";
    const lines = [{ key: "macd", label: "QQQ MACD", unit: "num" }, { key: "macdSignal", label: "Signal line", unit: "num" }, { key: "macdZero", label: "Zero", unit: "num" }];
    const card = { label: "MACD", icon: "activity", tone: bullNow ? "good" : "", value: bullNow ? "In TQQQ" : "Out", sub: macdVs,
      tip: "QQQ's MACD against its signal line.\\nTQQQ is held while the MACD is above the signal line and above zero." };
    const decision = callOf(bullNow, "MACD", macdVs, macdSays(p.endIdx));`,
});

// #70's defaults since 27 November 2026: the user's pick on the map of 2010-2025 ("include this", "as default"): SOXX
// outside the signal, a switch at one close (were cash, two days). With $80K and $3K a month 34.6% a year, max drawdown
// 43.5% (before: 21.3%, 29.8%). Since the same evening MACD (4, 40, 14), the user's "use this as default" of the
// Fit window at those numbers (12, 26, 9 before): with $80K and $3K a month 44.3% a year, max drawdown 42.9% (34.7%, 43.5%).
// #70 since 30 November 2026: the user's next pick on that map, with BRKB frozen ("set this as default"): MACD (2, 99, 2),
// BRKB outside the signal, one close. With $80K and $3K a month 42.5% a year, max drawdown 39.5% (the defaults before,
// with SOXX outside: 44.3%, 42.9%).
// #70 since 2 December 2026: the user's pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"): MACD (4, 40, 14), were (2, 99, 2); BRKB outside the signal and one close stay. 36.2% a year,
// max drawdown 35.4% on that map (28.9%, 42.0%): 351 trades in 16 years against 986.
CODE[70] = withDefaults(CODE[70], { name: "Bare MACD", defaults: { fastDays: 4, slowDays: 40, signalDays: 14, park: "brkb", splitDays: false } });

// #72 Min - late-week SQQQ, built as a bare entry and named by the user: first "Short strat -
// late-week SQQQ" ("Just call it short strat - instead of bare"), then "Min" in its place
// (2026-11-24: "instead of starting short strat, start with min"). The user, 2026-11-23: "let's add one bare strategy, in downtrend, buy
// sqqq on wed close and buy tqqq on Fridays close"). From that day's weekday study: with TQQQ under
// its 50-day average its Thursdays and Fridays have been weak since 2010 and its Tuesdays and
// Wednesdays strong. TQQQ is held; in a week where the close the down trend is read on is under its
// line (the average or the median of the closes before it, by a set percentage or more) the money
// moves out of TQQQ at one weekday's close and back into it at another's. Out, it is in SQQQ, or as a setting in cash or
// another fund (the user, same day: "also show the cash option").
// A switch between two funds is made at one close here unless the setting says otherwise (the
// user, same day: "suppose switch can happen in the same day"): with the default closes, Wednesday's
// and Monday's, SQQQ over Thursday, Friday and Monday. With one trade a day the two closes named
// are the closes of the PURCHASES and each sale is the close before: TQQQ sold at Tuesday's close,
// SQQQ bought at Wednesday's and sold at Friday's, TQQQ bought at Monday's, so SQQQ is held over
// Thursday and Friday. Cash has no second leg: TQQQ is sold and bought at the two closes named.
// A week is skipped when RSI is low at the close that would leave TQQQ (the user, same day, on
// seeing that the routine did better without the weeks that began deeply sold: "add it as option").
// The fund traded and the fund the down trend is read on are settings too (the user, same day:
// "make sure I can also choose tqqq, soxl or other tickets, right now it's frozen to tqqq").
// The defaults are the user's, set three times. First, 2026-11-23 ("make this as default"): the
// down trend on QQQ against its 30-day median, back at Friday's close, the skip on with TQQQ's RSI
// over 9 days at 40 or under. Then, that day, on a screenshot of the settings ("set this as
// default"): the down trend on TQQQ itself, back at Monday's close, the RSI over 10 days; the rest
// as before. Q1 2010 to Q4 2025 those made 99.3% a year (max drawdown 58%, worst 12 months -50%)
// and 164% in 2026 to 20 November; the first set made 106.1% (60%, -24%) and 103% in 2026; the
// entry's first defaults (TQQQ's own 50-day average, Friday, no skip) 62.8% (70%). A step down on
// the RSI level (39) made 82% with a drawdown of 69%. (All without the weekend check, below.)
// Last, 2026-11-24, on a screenshot of the settings after a Fit with the weekend check in ("set this
// as default"), the ones in force: the RSI over 9 days again; the rest as before. With the weekend
// check these make 125.2% a year (50%, worst 12 months -18%) and 178% in 2026 to 23 November; the
// RSI over 10 days 120.8% (50%, -30%). The RSI level is a narrow peak: 39 makes 106.9% with a
// drawdown of 76%, 41 makes 102.9%. The card says so.
// The same day the lagging-fund rule went in, on by default (the user, on the falls of 5 and 19-20
// November 2026 in weeks the RSI skipped: "I want a rule, that keeps existing in line, but also
// catches those thursdays falls"): a skipped week is taken for a day when SOXX's 20-day return is
// under QQQ's by more than 2%. With it the defaults make 153.8% a year (51%, worst 12 months -33%)
// and 251% in 2026 to 23 November. A fitted rule, and the card says how fitted.
// A fourth time, the same day, on a screenshot of the settings with both rules in ("set this as
// default"): the RSI over 10 days again; the rest as before. These make 149.1% a year (56%, worst
// 12 months -39%) and 251% in 2026; the RSI over 9 days 153.8% (51%, -33%).
// A fifth time, 27 November 2026, from the map: set further down, after #73 and #75, which are
// built from this code as it was.
// It is a weekly routine: the down trend is read where the week's days out start (at the sale and
// at the purchase with one trade a day) and not again inside them, so the money never leaves TQQQ
// late in a week. It comes back early in one case, the weekend check, on by default since
// 2026-11-24 (the user, on that day's study of where the routine wins and loses: "build it"): at
// the last close before a weekend inside the days out, TQQQ is bought back if it is not under the
// close it was sold at. With it the defaults of that day made 120.8% a year (50%, -30%) and 133%
// in 2026 to 20 November; it was ahead in all 396 versions of the routine tried, in 2010-17 and in
// 2018-25 alike.
// A week short of a day keeps the sessions: the days out are the sessions after the first day
// through the second, so with no session on the second day TQQQ is bought back at the close of
// the last session before it (a close later with one trade a day, when the fund's one session
// leaves no close for its sale). Past the
// last date of the data the weekdays run on in a row: a holiday there is not known yet.
// Each of the two trades is at its day's close or at its open (the user, 17 December 2026, on the two words "close" in the
// settings: "I want to test something, can you add open close dropdown in both of these cases"). An open is a trade at
// that day's opening price on what the close before says: the down trend, the RSI and the lag are read there, as the
// day's own close is not known yet. With the close for both, the default, every trade is as it was.
const LATE_WEEK_TIMES = JSON.stringify([{ value: "close", label: "close" }, { value: "open", label: "open" }]);
CODE[72] = bareStrategy({
  name: "Min - late-week SQQQ",
  fund: true,
  opens: true,
  params: `    { id: "trendFund", label: "Down trend of", tip: "The fund the down trend is measured on.", text: "While {} closes", default: "tqqq", options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
    { id: "trendUnder", label: "Down trend: under the line by", tip: "How far under the line the close must be to count as a down trend.\\n0: any close under the line.\\nA negative number also counts closes up to that far over it.", text: "{} under", unit: "%", off: 0, default: 0, options: [
      -60, -59, -58, -57, -56, -55, -54, -53, -52, -51, -50, -49, -48, -47, -46, -45, -44, -43, -42, -41, -40, -39.5, -39, -38.5, -38, -37.5, -37, -36.5, -36, -35.5, -35, -34.5, -34, -33.5, -33, -32.5, -32, -31.5, -31, -30.5, -30, -29.5, -29, -28.5, -28, -27.5, -27, -26.5, -26, -25.5, -25, -24.5, -24, -23.5, -23, -22.5, -22, -21.5, -21, -20.5, -20, -19.5, -19, -18.5, -18, -17.5, -17, -16.5, -16, -15.5, -15, -14.5, -14, -13.5, -13, -12.5, -12, -11.5, -11, -10.5, -10, -9.5, -9, -8.5, -8, -7.5, -7, -6.5, -6, -5.5, -5, -4.5, -4, -3.5, -3, -2.5, -2, -1.5, -1, -0.5,
      0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 17.5, 18, 18.5, 19, 19.5, 20, 20.5, 21, 21.5, 22, 22.5, 23, 23.5, 24, 24.5, 25, 25.5, 26, 26.5, 27, 27.5, 28, 28.5, 29, 29.5, 30, 30.5, 31, 31.5, 32, 32.5, 33, 33.5, 34, 34.5, 35, 35.5, 36, 36.5, 37, 37.5, 38, 38.5, 39, 39.5, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60] },
    { id: "trendDays", label: "Line over (days)", tip: "How many days before today the line covers.\\n250 is about 1 year.", text: "its {}-day", default: 30, options: [
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200, 205, 210, 215, 220, 225, 230, 235, 240, 245, 250, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480, 490, 500] },
    { id: "trendLine", label: "Line", tip: "The line: the average of those days' closes, or their median, the middle one.\\nWith no down trend the fund is held all week.", text: "{},", default: "median", options: [
      { value: "average", label: "average" }, { value: "median", label: "median" } ] },
    { id: "fund", label: "Fund", tip: "The fund held all week, except on the days out.", text: "move out of {}", default: "tqqq", options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
    { id: "outDay", label: "Out of the fund at", tip: "The weekday the money moves out, if the down trend holds then.\\nWith one trade per day and a fund held in between, the fund is sold a day earlier.\\nThe fund in between is then bought on this weekday.", text: "at a {}", default: 3, options: [
      { value: 1, label: "Monday" }, { value: 2, label: "Tuesday" }, { value: 3, label: "Wednesday" }, { value: 4, label: "Thursday" }, { value: 5, label: "Friday" } ] },
    { id: "outTime", label: "Out at the close or open", tip: "Close: out at that day's close. The down trend is read at that close.\\nOpen: out at that day's opening price. The down trend is read at the close before.\\nA day with no opening price on file trades at its close.", text: "{}", default: "close", when: { splitDays: false }, options: ${LATE_WEEK_TIMES} },
    { id: "backDay", label: "Back in the fund at", tip: "The weekday the fund is bought back.\\nWith one trade per day and a fund held in between, that fund is sold a day earlier.\\nIf the two weekdays are side by side, the fund comes back a day later.\\nThe same weekday and time as the first: no days out.", text: "and back into it at a {}", default: 1, options: [
      { value: 1, label: "Monday" }, { value: 2, label: "Tuesday" }, { value: 3, label: "Wednesday" }, { value: 4, label: "Thursday" }, { value: 5, label: "Friday" } ] },
    { id: "backTime", label: "Back at the close or open", tip: "Close: back at that day's close.\\nOpen: back at that day's opening price.\\nA day with no opening price on file trades at its close.", text: "{}.", default: "close", when: { splitDays: false }, options: ${LATE_WEEK_TIMES} },`,
  park: { label: "Held in between", tip: "What the money is in between the two closes: SQQQ, cash or another fund.", text: "Hold {} in between.", default: "sqqq" },
  splitDefault: false,
  after: `    { id: "weekendCheck", label: "Weekend check", tip: "Yes: buys the fund back before a weekend if it is not under its sale price.\\nIt checks at the last close before a weekend in the days out.\\nNot used with one trade per day and a fund held in between.", text: "Stay out over a weekend only if the fund is under the price it was sold at: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "rsiSkip", label: "Skip a week for a low RSI", tip: "Yes: skips a week, holding the fund through it, when the RSI is low.\\nLow: at the level or under, at the close that would leave the fund.", text: "Skip a week for a low RSI: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "rsiFund", label: "RSI of", tip: "The fund the RSI is measured on.", text: "Low is {}'s", default: "tqqq", when: { rsiSkip: true }, options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
    { id: "rsiDays", label: "RSI over (days)", tip: "How many days the RSI looks back.\\nFewer days swing faster.", text: "RSI over {} days", default: 10, when: { rsiSkip: true }, options: [
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100] },
    { id: "rsiLevel", label: "Low at or under", tip: "The week is skipped with the RSI at this level or under.", text: "at {} or under.", default: 40, when: { rsiSkip: true }, options: [
      5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 17.5, 18, 18.5, 19, 19.5, 20, 20.5, 21, 21.5, 22, 22.5, 23, 23.5, 24, 24.5, 25, 25.5, 26, 26.5, 27, 27.5, 28, 28.5, 29, 29.5, 30, 30.5, 31, 31.5, 32, 32.5, 33, 33.5, 34, 34.5, 35, 35.5, 36, 36.5, 37, 37.5, 38, 38.5, 39, 39.5, 40, 40.5, 41, 41.5, 42, 42.5, 43, 43.5, 44, 44.5, 45, 45.5, 46, 46.5, 47, 47.5, 48, 48.5, 49, 49.5, 50, 50.5, 51, 51.5, 52, 52.5, 53, 53.5, 54, 54.5, 55, 55.5, 56, 56.5, 57, 57.5, 58, 58.5, 59, 59.5, 60, 60.5, 61, 61.5, 62, 62.5, 63, 63.5, 64, 64.5, 65, 65.5, 66, 66.5, 67, 67.5, 68, 68.5, 69, 69.5, 70] },
    { id: "lagTake", label: "Take a lagging week", tip: "Yes: a week skipped for a low RSI is still taken when one fund lags another.\\nLags: its return trails the other's at that close.\\nNot used with one trade per day and a fund held in between.", text: "Still take such a week when a fund lags: {}.", type: "bool", default: true, when: { rsiSkip: true }, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "lagFund", label: "Lagging fund", tip: "The fund whose return is read.", text: "Lagging is {}'s", default: "soxx", when: { rsiSkip: true, lagTake: true }, options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
    { id: "lagDays", label: "Return over (days)", tip: "Both returns cover this many days.", text: "return over {} days", default: 20, when: { rsiSkip: true, lagTake: true }, options:
      ${JSON.stringify(Array.from({ length: 59 }, (_, k) => 2 + k).concat(Array.from({ length: 38 }, (_, k) => 65 + 5 * k)))} },
    { id: "lagVs", label: "Against", tip: "The fund it is compared with.", text: "under {}'s", default: "qqq", when: { rsiSkip: true, lagTake: true }, options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
    { id: "lagBy", label: "By more than", tip: "How far under the other fund's return, in points.", text: "by more than {}.", unit: "%", default: 2, when: { rsiSkip: true, lagTake: true }, options:
      ${JSON.stringify(Array.from({ length: 41 }, (_, k) => 0.5 * k).concat([22, 25, 30, 35, 40]))} },
    { id: "lagHold", label: "Stay out for", tip: "One day: the fund is bought back at the next close, or at the next open if it was sold at an open.\\nThe days before the weekend: bought back at the last close before a weekend, or when the days out end.", text: "Then stay out for {}.", default: "day", when: { rsiSkip: true, lagTake: true }, options: [
      { value: "day", label: "one day" }, { value: "weekend", label: "the days before the weekend" } ] },`,
  columns: `    { key: "lineRel", label: "vs line", tip: "How far the down-trend fund's close is above (+) or below (−) its line, in percent.\\nThe line is the average or median of the days before." },
    { key: "rsi", label: "RSI", tip: "The RSI of the fund and days set, 0 to 100.\\nA week is skipped with it at the level or under.\\nBlank with the skip off." },
    { key: "lag", label: "Lag", tip: "The lagging fund's return minus the other fund's, in points.\\nA skipped week is still taken with it under the level.\\nBlank with that rule off." },`,
  rest: '"tqqq"',
  panel: 'TREND_PANEL',
  setup: `    // The down trend at every close: TQQQ's close against its line, the average or the median of the N
    // closes before it, by more than a set percentage (the user, 2026-11-23: "let me choose how many days
    // (up to 500), let me choose average or median, and let me choose percentage how much").
${bareFn(rollingMedian)}
    // The fund the down trend is read on, and the fund traded (FUND, from the skeleton): TQQQ for both unless
    // picked (the user, 2026-11-23: "make sure I can also choose tqqq, soxl or other tickets, right now it's
    // frozen to tqqq").
    const SIGNAL = p.trendFund || "tqqq", SIG_NAME = SIGNAL.toUpperCase(), S = data[SIGNAL];
    if (!S) throw new Error("No prices for " + SIG_NAME + " (data." + SIGNAL + ")");
    const N = Math.max(2, Math.round(+p.trendDays || 30)), UNDER = +p.trendUnder || 0;   // under zero: the line sits that far over the average or median
    if (p.trendLine != null && p.trendLine !== "average" && p.trendLine !== "median") throw new Error('The line must be "average" or "median", not ' + p.trendLine);
    const LINE = p.trendLine === "average" ? "average" : "median";
    const lineBefore = new Float64Array(p.endIdx + 1).fill(NaN);
    if (LINE === "median") {
      const med = keptSeries("median", S, N + "|0|" + p.endIdx, () => rollingMedian(S, N, 0, p.endIdx));   // med[j]: the median of the N closes ending at row j
      for (let i = N; i <= p.endIdx; i++) lineBefore[i] = med[i - 1];
    } else {
      // The average of the N closes before each row. The sum is taken afresh every N rows and slid in between:
      // carried on from the file's first row it kept the rounding of prices once many orders larger (an
      // inverse fund's history starts near 1e27), and the line came out far from the closes it averages.
      for (let i = N, sum = 0; i <= p.endIdx; i++) {
        if ((i - N) % N === 0) { sum = 0; for (let k = i - N; k < i; k++) sum += S[k]; }
        else sum += S[i - 1] - S[i - N - 1];
        lineBefore[i] = sum / N;
      }
    }
    const levelAt = (i) => lineBefore[i] * (1 - UNDER / 100);   // a close under this is a down trend
    const gapAt = (i) => (lineBefore[i] > 0 && S[i] > 0 ? (S[i] / lineBefore[i] - 1) * 100 : null);
    const signedPct = (x) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1) + "%";
    const gapText = (i) => { const x = gapAt(i); return x === null ? "n/a" : signedPct(x); };
    const downAt = (i) => lineBefore[i] > 0 && S[i] < levelAt(i);
    const TREND_PANEL = SIG_NAME + " vs its " + N + "-day " + LINE;
    // The RSI skip: a week is not taken when the RSI is at the level or under at the close that would leave TQQQ.
${WILDER_RSI_SNIPPET}
${bareFn(rsiLevel)}
    const RSI_SKIP = p.rsiSkip !== false, RSI_FUND = p.rsiFund || "tqqq", RSI_DAYS = Math.max(2, Math.round(+p.rsiDays || 10)), RSI_LEVEL = p.rsiLevel == null ? 40 : +p.rsiLevel;
    if (RSI_SKIP && !data[RSI_FUND]) throw new Error("No prices for " + RSI_FUND.toUpperCase() + " (data." + RSI_FUND + ")");
    const R = data[RSI_FUND];
    const rsi = RSI_SKIP ? keptSeries("rsi", R, RSI_DAYS + "|" + p.endIdx, () => wilderRsi(R, RSI_DAYS, p.endIdx)) : null;
    const RSI_NAME = RSI_FUND.toUpperCase() + "'s RSI(" + RSI_DAYS + ")";
    // The RSI on the chart, in a panel of its own (the user, 2026-11-23: "why is not rsi visible in the
    // short strat chart"): the reading and the level a week is skipped at, with the close of the RSI's
    // fund that would put the RSI on that level today, from the day before's close and averages.
    const RSI_PANEL = RSI_FUND.toUpperCase() + " RSI(" + RSI_DAYS + ")";
    const rsiAverages = RSI_SKIP ? keptSeries("gainLoss", R, RSI_DAYS + "|" + p.endIdx, () => wilderGainLoss(R, RSI_DAYS, p.endIdx)) : null;
    const skipClose = (i) => { const at = i > 0 ? rsiLevel(R[i - 1], rsiAverages.gains[i - 1], rsiAverages.losses[i - 1], RSI_DAYS, RSI_LEVEL) : null; return at > 0 ? at : null; };
    const rsiRow = (i) => (RSI_SKIP && rsi[i] === rsi[i] ? { rsi: rsi[i], rsiSkipLevel: RSI_LEVEL, rsiClose: R[i], rsiSkipClose: skipClose(i) } : {});
    const lowAt = (i) => RSI_SKIP && rsi[i] <= RSI_LEVEL;   // false while there is no RSI yet
    const goAt = (i) => downAt(i) && !lowAt(i);             // a close that may start, or keep, a week's days out
    // The week: the close that moves the money out of TQQQ and the close that brings it back.
    const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const outDay = Math.round(+p.outDay) || 3, backDay = Math.round(+p.backDay) || 1;
    if (!DAY_NAMES[outDay - 1] || !DAY_NAMES[backDay - 1]) throw new Error("The two days must be 1 (Monday) to 5 (Friday), not " + p.outDay + " and " + p.backDay);
    const OUT_DAY = DAY_NAMES[outDay - 1], BACK_DAY = DAY_NAMES[backDay - 1];
    const RULE = "Late-week " + OUT_NAME, OUT_DAYS = (OUT === "cash" ? "Cash" : OUT_NAME) + " days";
    // Each trade at its day's close or at its open; with one trade a day both stay at the close.
    const timeOf = (id) => { if (p[id] != null && p[id] !== "close" && p[id] !== "open") throw new Error('The time of a trade must be "close" or "open", not ' + p[id]); return p[id] === "open" && !SPLIT ? "open" : "close"; };
    const OUT_TIME = timeOf("outTime"), BACK_TIME = timeOf("backTime"), OPENS = OUT_TIME === "open" || BACK_TIME === "open";
    const openOf = (id, i) => data[id + "Open"][i];
    const unopened = !OPENS ? null : [FUND, OUT].find(id => id !== "cash" && !data[id + "Open"]);
    if (unopened) throw new Error("No opening prices for " + unopened.toUpperCase() + " (data." + unopened + "Open)");
    // The days out, from the first trade to the second. The week is ten stretches: 2(d - 1) is weekday d from its open to
    // its close, and the one before it the night into that day. The same moment for both trades
    // leaves none: TQQQ is then held all along. (Neither that nor two days side by side is refused:
    // a run that fails takes its settings off the panel, and the way back with them.)
    const momentOf = (weekday, time) => 2 * (weekday - 1) + (time === "open" ? 0 : 1);
    const outFrom = momentOf(outDay, OUT_TIME), outSpan = (momentOf(backDay, BACK_TIME) - outFrom + 10) % 10;
    const stretchOut = (stretch) => (stretch - outFrom + 10) % 10 < outSpan;
    const DAY_OUT = [0, 1, 2, 3, 4, 5].map(d => d > 0 && stretchOut(2 * (d - 1))), NIGHT_OUT = [0, 1, 2, 3, 4, 5].map(d => d > 0 && stretchOut((2 * (d - 1) + 9) % 10));   // by weekday: its day, and the night into it
    // No days out, and why: the two trades are the same moment, or the fund held in between is the fund itself.
    const NO_DAYS = outSpan === 0 ? "both " + OUT_TIME + "s are set to " + OUT_DAY + "'s" : OUT === FUND ? FUND_NAME + " is also the fund held in between" : "", NONE_OUT = NO_DAYS !== "";
    // The weekday (1 = Monday) of the session at row j: the date's own, or past the data's last date the weekdays in a row.
${DAY_NUMBER_SNIPPET}
    const weekdayOf = (ds) => ((dayNumber(ds) + 4) % 7 + 7) % 7;   // 1970-01-01 was a Thursday
    const lastRow = dates.length - 1;
    const weekdays = keptSeries("weekdays", dates, "all", () => Uint8Array.from(dates, weekdayOf));   // every row's weekday: the rule asks for a row's many times a close
    const sessionDay = (j) => (j <= lastRow ? weekdays[j] : (weekdays[lastRow] - 1 + (j - lastRow)) % 5 + 1);
    // Session j out, from its open to its close, and the night before it. With both trades at a close the two are the same.
    const dayOut = (j) => j >= 0 && DAY_OUT[sessionDay(j)], nightOut = (j) => j >= 0 && NIGHT_OUT[sessionDay(j)];
    // A leg is one week's stretch of days out. It starts at the close before its first session (the first
    // day's close, or the last close before it in a week short of that day) and ends at the close of its last,
    // where TQQQ is bought back. The down trend is read where the leg starts and not again inside it: the
    // routine is weekly. A leg that starts at an open is read at the close before it, and one that ends at an
    // open ends a night later than its last session.
    // startClose(i): the close the leg is read at, for a close i inside the leg or at its start; dayStart(j): for the
    // leg of session j.
    const startClose = (i) => { let k = i; while (dayOut(k)) { if (!nightOut(k)) return k - 1; k--; } return k; };
    const dayStart = (j) => (nightOut(j) ? startClose(j - 1) : j - 1);
    // A leg is ahead of close i, at that close or at the next open, and the close it is read at.
    const legAhead = (i) => nightOut(i + 1) || dayOut(i + 1), aheadStart = (i) => (nightOut(i + 1) ? startClose(i) : i);
    const TWO_DAYS = SPLIT && OUT !== "cash";   // one trade a day, with a fund to hold in between
    // The weekend check (the user, 2026-11-24, on that day's study of the routine: "build it"). In the weeks
    // taken since 2010 (at that day's defaults, the RSI over 10 days) TQQQ's Monday went the way of its
    // Thursday and Friday: down 1.2% on average after a fall, up 1.1% after a rise, in 2010-17 and in
    // 2018-25 alike. So at the last close before a weekend
    // inside a leg, the fund is bought back, and the leg is over, if it is not under the close the leg
    // started at, where it was sold. A leg with no session after the weekend (a holiday on the day back)
    // has no such close, and the day before a weekend that a leg starts at is not one either: only the days
    // out that follow a weekend are given up, never the ones before it (leaving a Friday out after a Thursday
    // rise made 80.6% a year against 99.3%). With one trade a day and a fund held in between there is
    // nothing to act on with the default days: that fund is sold at that close either way and the money is
    // in cash over the day back. The check is left out there for every pair of days.
    const WEEKEND_CHECK = p.weekendCheck !== false && !TWO_DAYS && !NONE_OUT && DAY_OUT[5] && NIGHT_OUT[1];   // on, and the days out have a weekend inside
    const F = data[FUND];
    // What the fund was sold at in the leg read at close s: that close, or the next open (the close of that day without one).
    const soldPx = (s) => (nightOut(s + 1) ? F[s] : openOf(FUND, s + 1) > 0 ? openOf(FUND, s + 1) : F[s + 1]);
    const soldWhen = (s) => (nightOut(s + 1) ? dates[s] + "'s close" : dates[s + 1] + "'s open");
    const priceText = (v) => "$" + (v >= 100 ? v.toFixed(2) : v.toPrecision(4));
    // The close inside the leg starting at close s with a weekend after it and a day out beyond; -1 for a leg without one.
    // A weekend lies between two sessions in a row when the second's weekday is not later in the week than the first's.
    const weekendClose = (s) => { for (let k = s + 1; dayOut(k) && nightOut(k + 1); k++) if (sessionDay(k + 1) <= sessionDay(k)) return k; return -1; };
    // The fund's move, in percent, from the price it was sold at to the close before the weekend.
    const weekendMove = (s) => (F[weekendClose(s)] / soldPx(s) - 1) * 100;
    // From that close on, for a close i inside a leg: the fund was bought back before the weekend.
    const backBefore = (i) => {
      if (!WEEKEND_CHECK || !dayOut(i)) return false;
      const s = startClose(i), w = weekendClose(s);
      return w >= 0 && i >= w && goAt(s) && F[w] >= soldPx(s);
    };
    // The price the fund was sold at, from that close to the one that decides: the level on the chart.
    const soldAt = (i) => {
      if (!WEEKEND_CHECK || !(dayOut(i) || nightOut(i + 1))) return null;
      const s = startClose(i);
      return goAt(s) && i <= weekendClose(s) && soldPx(s) > 0 ? soldPx(s) : null;
    };
    // A skipped week taken all the same (the user, 2026-11-24, on the falls of 5 and 19-20 November 2026,
    // both in weeks the RSI skipped: "I want a rule, that keeps existing in line, but also catches those
    // thursdays falls so we are holding sqqq, instead of tqqq by then"). Of 1,250 conditions read at the
    // close that would leave the fund, one fund's return trailing another's told the skipped weeks that
    // fell from those that bounced (numbers at that day's defaults, the RSI over 9 days; the tips and the card
    // carry them at the defaults in force): where SOXX's 20-day return was under QQQ's by more than 2%, TQQQ fell
    // 3.0% on average on the Thursday in 2010-17, 1.2% in 2018-25 and 2.3% in 2026; where it led by more
    // than 2%, TQQQ rose 1.0%, 3.3% and 2.7%. The fall was the Thursday's (Friday was flat on average in
    // 2010-25), so the week is taken for its first day unless the setting keeps it to the weekend. A week
    // the routine takes anyway is not touched. Left out with one trade a day and a fund held in between,
    // as the weekend check is.
    if (p.lagHold != null && p.lagHold !== "day" && p.lagHold !== "weekend") throw new Error('The stay must be "day" or "weekend", not ' + p.lagHold);
    const LAG_TAKE = RSI_SKIP && p.lagTake !== false && !TWO_DAYS && !NONE_OUT;
    const LAG_FUND = p.lagFund || "soxx", LAG_VS = p.lagVs || "qqq", LAG_DAYS = Math.max(1, Math.round(+p.lagDays || 20)), LAG_BY = p.lagBy == null ? 2 : +p.lagBy, LAG_WEEKEND = p.lagHold === "weekend";
    const lagMissing = [LAG_FUND, LAG_VS].find(id => !data[id]);
    if (LAG_TAKE && lagMissing) throw new Error("No prices for " + lagMissing.toUpperCase() + " (data." + lagMissing + ")");
    const LAG_NAME = LAG_FUND.toUpperCase(), LAG_VS_NAME = LAG_VS.toUpperCase(), LAG_PANEL = LAG_NAME + " vs " + LAG_VS_NAME + ", " + LAG_DAYS + " days", LAG_STAY = LAG_WEEKEND ? "the days before the weekend" : "one day";
    const LA = data[LAG_FUND], LB = data[LAG_VS];
    // The lagging fund's return over the days set less the other fund's, in points; null with the rule off and before both funds have that many closes.
    const lagAt = (i) => (LAG_TAKE && i >= LAG_DAYS && LA[i - LAG_DAYS] > 0 && LB[i - LAG_DAYS] > 0 ? (LA[i] / LA[i - LAG_DAYS] - LB[i] / LB[i - LAG_DAYS]) * 100 : null);
    const lagsAt = (i) => { const x = lagAt(i); return x !== null && x < -LAG_BY; };
    const lagSays = (i) => LAG_NAME + " " + signedPct(lagAt(i)) + " against " + LAG_VS_NAME + " over " + LAG_DAYS + " days";
    // A leg the RSI skipped that the lag takes: its first close is a down trend with a low RSI and the lag.
    const lagLeg = (s) => downAt(s) && lowAt(s) && lagsAt(s);
    // Out from close i in such a leg: over its first day, or with the longer stay every day
    // before the weekend (the whole leg where it has none). A leg that starts at an open has its first day from
    // there to the next open.
    const lagOut = (i) => {
      if (!nightOut(i + 1)) return false;
      const s = startClose(i);
      if (!lagLeg(s)) return false;
      if (!LAG_WEEKEND) return i === (nightOut(s + 1) ? s : s + 1);
      const w = weekendClose(s);
      return w < 0 || i < w;
    };
    // The same over session j, from its open.
    const lagDay = (j) => {
      if (!dayOut(j)) return false;
      const s = dayStart(j);
      if (!lagLeg(s)) return false;
      if (!LAG_WEEKEND) return j === s + 1;
      const w = weekendClose(s);
      return w < 0 || j <= w;
    };
    // A close inside such a leg from which its days out are over: the fund is back.
    const lagBack = (i) => dayOut(i) && lagLeg(startClose(i)) && !lagOut(i);
    const TRADES = ["buy", "sell", "switch"];   // the actions that are trades, for the panel a trade is marked in
    // At one close (and for cash, which has no second leg): out from the leg's first close, if the down trend
    // holds there, to its last, or to the close before the weekend where the check sends the money back. A
    // leg the RSI skipped is out for the days the lag takes.
    const outDirect = (i) => nightOut(i + 1) && (goAt(startClose(i)) ? !backBefore(i) : lagOut(i));
    // Out over session j, from its open: as at the close before it, but for a leg that starts or ends at this open.
    const outByDay = (j) => !NONE_OUT && dayOut(j) && (goAt(dayStart(j)) ? !(nightOut(j) && backBefore(j - 1)) : lagDay(j));
    // The days out begin at the open after close i.
    const outNext = (i) => OPENS && outByDay(i + 1);
    // The skeleton's trade at the open of row i: what is held from it, and why it moves there.
    const openHold = (i) => (!OPENS || NONE_OUT ? null : outByDay(i) ? OUT : FUND);
    const openWhy = (i) => (!outByDay(i) ? (dayOut(i) && lagLeg(dayStart(i)) ? "back from the stay for " + LAG_NAME + "'s lag, " + LAG_STAY : "the week's " + OUT_NAME + " days are over") + " (" + trendSays(i - 1) + ")"
      : lagDay(i) ? "a skipped week taken for " + LAG_STAY + ": " + lagSays(dayStart(i)) + ", more than " + LAG_BY + "% under (" + trendSays(dayStart(i)) + ")"
      : "the week's " + OUT_NAME + " days in a down trend (" + trendSays(dayStart(i)) + ")");
    // One trade a day, with a fund to hold: each purchase stays at its close and the sale is the close before
    // it. TQQQ is sold at the close before the fund's purchase if the down trend holds there; the fund is
    // bought at its close if the trend still holds (TQQQ is bought back there if not), and sold at the close
    // before the leg's last. A leg of one session (the two days side by side, or a week short of a day) has no
    // close before its last that is not its purchase: the fund is then sold at the leg's last close and TQQQ
    // bought a close after its day.
    const legOn = (k) => goAt(k - 1) && goAt(k);
    const outSession = dayOut;   // both trades are at a close here: a session is out together with the night before it
    const outSplit = (i) => {
      if (!outSession(i + 1)) return !outSession(i) && outSession(i + 2) && goAt(i);     // the close before the purchase close; else TQQQ's own days
      if (!outSession(i)) return legOn(i);                                               // the purchase close
      return outSession(i + 2) && legOn(startClose(i));                                  // inside the leg, up to the close before its last
    };
    const outAt = OUT === FUND ? () => false : TWO_DAYS ? outSplit : outDirect;
    // A week the RSI skipped: its first close (or, with one trade a day, the close before) was a down trend with a low RSI.
    const skippedBy = (k) => (lowAt(k) && downAt(k) ? k : TWO_DAYS && lowAt(k - 1) && downAt(k - 1) ? k - 1 : -1);
    const rsiSays = (i) => RSI_NAME + " " + (rsi[i] === rsi[i] ? rsi[i].toFixed(0) : "n/a");
    const trendSays = (i) => SIG_NAME + " " + gapText(i) + " against its " + N + "-day " + LINE + (UNDER > 0 ? ", the down trend starts " + UNDER + "% under it" : UNDER < 0 ? ", the down trend starts " + -UNDER + "% over it" : "") + (RSI_SKIP ? ", " + rsiSays(i) : "");`,
  rule: `      const want = outAt(i) ? "cash" : "tqqq";   // the skeleton's two words: "tqqq" is in the fund, "cash" out of it, in the holding picked
      // The same reason as one plain sentence, for the ⓘ on the strategy's card (a trade row's why): the note has the readings.
      const brief = outAt(i) ? (lagOut(i) ? LAG_NAME + " is " + Math.round(Math.abs(lagAt(startClose(i)))) + "% behind " + LAG_VS_NAME + " over " + LAG_DAYS + " days" : "Down trend: the week's days in " + OUT_NAME + " begin")
        : NONE_OUT ? "No days out of " + FUND_NAME + " are set"
        : outNext(i) ? "The week's days in " + OUT_NAME + " begin at the next open"
        : backBefore(i) ? "Back before the weekend: " + FUND_NAME + " is " + signedPct(weekendMove(startClose(i))) + " since it was sold"
        : lagBack(i) ? (LAG_WEEKEND ? "The days out for " + LAG_NAME + "'s lag are over" : "The day out for " + LAG_NAME + "'s lag is over")
        : RSI_SKIP && legAhead(i) && skippedBy(aheadStart(i)) >= 0 ? "This week is skipped: " + rsiSays(skippedBy(aheadStart(i)))
        : !downAt(i) ? "The down trend is over"
        : legAhead(i) ? "The down trend began too late for this week"
        : "The week's days in " + OUT_NAME + " are over";`,
  why: `outAt(i) ? (lagOut(i) ? "A skipped week taken for " + LAG_STAY + ": " + lagSays(startClose(i)) + ", more than " + LAG_BY + "% under (" + trendSays(i) + ")" : "The week's " + OUT_NAME + " days in a down trend (" + trendSays(i) + ")")
        : NONE_OUT ? "No days out of " + FUND_NAME + ": " + NO_DAYS + " (" + trendSays(i) + ")"
        : outNext(i) ? "The week's " + OUT_NAME + " days begin at the next open (" + trendSays(i) + ")"
        : backBefore(i) ? "Back before the weekend: " + FUND_NAME + " " + signedPct(weekendMove(startClose(i))) + " against " + soldWhen(startClose(i)) + ", where it was sold (" + trendSays(i) + ")"
        : lagBack(i) ? "Back from the stay for " + LAG_NAME + "'s lag, " + LAG_STAY + " (" + trendSays(i) + ")"
        : RSI_SKIP && legAhead(i) && skippedBy(aheadStart(i)) >= 0 ? "Week skipped: " + rsiSays(skippedBy(aheadStart(i))) + " at " + dates[skippedBy(aheadStart(i))] + "'s close, at " + RSI_LEVEL + " or under (" + trendSays(i) + ")"
        : !downAt(i) ? "No down trend: " + trendSays(i)
        : legAhead(i) ? "The down trend began after this week's " + OUT_TIME + " out of " + FUND_NAME + " (" + trendSays(i) + ")"
        : "Down trend, the week's " + FUND_NAME + " days (" + trendSays(i) + ")"`,
  row: `          trendClose: S[i] > 0 ? S[i] : null, lineRel: gapAt(i), trendLevel: lineBefore[i] > 0 ? -UNDER : null, trendPx: lineBefore[i] > 0 ? levelAt(i) : null,
          ...rsiRow(i), soldAt: soldAt(i), lag: lagAt(i), lagLevel: lagAt(i) === null ? null : -LAG_BY,
          // A trade is marked where its rule reads: a purchase the weekend check made on the fund's price, where its
          // level is; a skipped week's sale and purchase in the lag's panel.
          ...(!TRADES.includes(action) ? {} : backBefore(i) ? { firedBy: PRICE_PANEL } : lagOut(i) || lagBack(i) ? { firedBy: LAG_PANEL } : {}),
          ...(TRADES.includes(action) ? { why: brief } : {}),`,
  dashboard: `    const downNow = downAt(p.endIdx), outNow = outAt(p.endIdx), lowNow = lowAt(p.endIdx), backNow = backBefore(p.endIdx), soldNow = soldAt(p.endIdx);
    const lagNow = lagAt(p.endIdx), lagOutNow = lagOut(p.endIdx), lagsNow = lagsAt(p.endIdx), opensNext = !outNow && outNext(p.endIdx);
    // The first day of the run with an opening price for both funds; before it an open trades at the close.
    const firstOpen = !OPENS ? -1 : dates.findIndex((day, i) => i > p.startIdx && [FUND, OUT].every(id => id === "cash" || openOf(id, i) > 0));
    const openGap = !OPENS || (firstOpen >= 0 && firstOpen <= p.startIdx + 1) ? "" : firstOpen < 0 || firstOpen > p.endIdx ? "\\nThere are no opening prices for these days: every trade is at the close." : "\\nOpening prices start on " + dates[firstOpen] + ". Trades before it are at the close.";
    const lines = [{ key: "lineRel", label: SIG_NAME + " vs " + LINE, unit: "%", priceKey: "trendClose" }, { key: "trendLevel", label: "Down trend under", unit: "%", priceKey: "trendPx" }]
      .concat(RSI_SKIP ? [{ key: "rsi", label: RSI_PANEL, unit: "num", group: RSI_PANEL, priceKey: "rsiClose" }, { key: "rsiSkipLevel", label: "Skip at or under", unit: "num", group: RSI_PANEL, priceKey: "rsiSkipClose" }] : [])
      .concat(LAG_TAKE ? [{ key: "lag", label: LAG_NAME + " vs " + LAG_VS_NAME, unit: "%", group: LAG_PANEL }, { key: "lagLevel", label: "Lagging under", unit: "%", group: LAG_PANEL }] : [])
      .concat(WEEKEND_CHECK ? [{ key: "soldAt", label: "Sold at", group: PRICE_PANEL }] : []);
    const card = { label: RULE, icon: "clock", tone: downNow ? "bad" : "good", value: outNow ? OUT_DAYS : NONE_OUT ? "No days out" : backNow ? "Back early" : downNow ? (lowNow ? "RSI low" : FUND_NAME + " days") : "No down trend",
      sub: gapText(p.endIdx) + " vs " + LINE,
      tip: SIG_NAME + "'s close against the " + LINE + " of the " + N + " days before it.\\nDown trend: the close is " + (UNDER > 0 ? "more than " + UNDER + "% under it" : UNDER < 0 ? "less than " + -UNDER + "% over it" : "under it") + ".\\nWith a down trend at " + (OUT_TIME === "open" ? "the close before " + OUT_DAY + "'s open" : OUT_DAY + "'s close") + ", the money moves to " + OUT_NAME + (OUT_TIME === "open" ? " at that open" : "") + ", and back to " + FUND_NAME + " at " + BACK_DAY + "'s " + BACK_TIME
        + (TWO_DAYS ? ".\\nEach buy comes one day after the sale of the other fund." : WEEKEND_CHECK ? ".\\nThe fund comes back early, at the last close before the weekend, if " + FUND_NAME + " is not under its sale price." : ".") + "\\nThe trend is checked only when the days out start.\\nOtherwise " + FUND_NAME + " is held all week."
        + (RSI_SKIP ? "\\nA week is skipped when " + RSI_NAME + " is at " + RSI_LEVEL + " or under at that close. It is " + (rsi[p.endIdx] === rsi[p.endIdx] ? rsi[p.endIdx].toFixed(0) : "n/a") + " now." : "")
        + (LAG_TAKE ? "\\nA skipped week is still taken, for " + LAG_STAY + ", when " + LAG_NAME + "'s return over " + LAG_DAYS + " days is under " + LAG_VS_NAME + "'s by more than " + LAG_BY + "%" + (lagNow === null ? "." : ". The gap is " + signedPct(lagNow) + " now.") : "")
        + openGap + (outSpan === 0 ? "\\nBoth days are set to the same weekday, so there are no days out." : OUT === FUND ? "\\n" + FUND_NAME + " is also the fund held in between, so there are no days out." : "") };
    const decision = callOf(!outNow, RULE, gapText(p.endIdx) + " vs " + LINE,
      lagOutNow ? "a skipped week taken for " + LAG_STAY + ": " + lagSays(startClose(p.endIdx)) + "; " + FUND_NAME + " is bought back at " + (LAG_WEEKEND ? "the last close before the weekend" : "the next " + OUT_TIME)
        : opensNext ? "the week's " + OUT_NAME + " days begin at the next open: " + FUND_NAME + " is sold there"
        : outNow ? "the week's " + OUT_NAME + " days; " + FUND_NAME + " is bought back at " + BACK_DAY + "'s " + BACK_TIME + (soldNow ? ", or before the weekend with a close at " + priceText(soldNow) + " or over" : "")
        : NONE_OUT ? NO_DAYS + ": no days out" : backNow ? "back before the weekend: " + FUND_NAME + " is not under the price it was sold at"
        : downNow ? (lowNow ? "down trend, " + rsiSays(p.endIdx) + (lagsNow ? ", " + lagSays(p.endIdx) + ": a week starting now is taken for " + LAG_STAY : ": a week starting now is skipped") : "down trend: " + FUND_NAME + " until " + OUT_DAY + "'s " + OUT_TIME + (RSI_SKIP ? " (" + rsiSays(p.endIdx) + ")" : "")) : "no down trend: " + FUND_NAME + " all week");`,
});

// ===== #73: #72 with the overextended line of the fits (the user, 2026-11-24, on that day's study of
// the two in one account: "I like this, put it in a separate strategy") =====
// #72 acts in a down trend, the fund under its median. The line acts at the other end: the fund is
// left while it closes more than 54% above the median of its last 242 closes, today's included,
// and bought back at the first close that does not. It is the SQQQ line of #53 and #71, read the
// same way. The two rules almost never act at once: of the 383 closes over the line in 2010-2025,
// #72's rule held SQQQ on 7.
// The defaults since 26 November 2026 are the user's pick on the map of Q1 2010 to Q4 2025 ("set
// this as default for this strategy"): the line at 54% over the 242-day median, and three of #72's
// settings of its own, the down trend under the 41-day median or less than 0.5% over it and the RSI
// over 9 days. Q1 2010 to Q4 2025: 223.9% a year (max drawdown 43%, worst 12 months -7%) against
// 198.3% (56%, -21%) at the defaults until then (#72's own, 55% over the 255-day median, the fits'
// line fitted inside #53 on these same years); 2026 to 25 November +472% against +528%. The 67 stays
// over the line in 2010-2025: SQQQ up in 56, x5.8 in all, x3.7 without the five best.
// withOverextendedLine adds the rule to #72's text, so #72's rules stay written once:
//   - five settings in a section of their own: the rule on or off, the fund read, the level, the
//     median's length, and what is held (SQQQ, cash or another fund);
//   - the week's own days out come first: on them the money is in #72's fund held in between,
//     whatever the line holds, so with the rule off the entry trades as #72 does, row for row;
//   - the line's reading and level as a chart panel of their own, where its trades are marked, a
//     log column, a dashboard card, and its reading among the reasons of today's call.
// The reading needs only the closes, so the Entry day holds what a strategy running all along holds.
function withOverextendedLine(base, spec) {
  const once = (text, find, repl, what) => replacedOnce(text, find, repl, `withOverextendedLine(${spec.name}): ${what}`);
  const shown = { when: { overTake: true } };
  const params = `    { section: "Overextended", switch: true },
    { id: "overTake", label: "Overextended", tip: "Yes: also leaves the fund while a fund closes far above its median.\\nIt buys the fund back at the first close that is not.", text: "Leave the fund while a fund is overextended: {}.", type: "bool", default: true, options: [
      { value: true, label: "Yes" }, { value: false, label: "No" } ] },
    { id: "overFund", label: "Overextended fund", tip: "The fund whose close is checked against its median.", text: "Overextended is {} closing", default: "tqqq", when: { overTake: true }, options:
      ${JSON.stringify(bareFundOptions(BARE_FUNDS))} },
${withoutOff(hostParam(spec.host, "overPct", { ...shown, label: "Overextended by", text: "more than {} above", default: spec.pct, tip: `How far above its median the close must be.` }))}
${hostParam(spec.host, "overWindow", { ...shown, label: "Median over (days)", text: "the median of its last {} closes.", default: spec.days, tip: "How many days the median covers, today included.\n250 is about 1 year." })}
    { id: "overHold", label: "Held overextended", tip: "What the money is in while overextended.\\nOn the week's own days out, the fund held in between comes first.", text: "Hold {} until the first close back under that.", default: "${spec.hold}", when: { overTake: true }, options:
      ${JSON.stringify([{ value: "cash", label: "cash" }].concat(bareFundOptions(BARE_FUNDS)))} },
`;
  const setup = `    // The overextended line: a fund's close against the median of its last closes, today's included, as
    // #53 and #71 read it. Over the level the fund is left; the first close that is not buys it back.
    const OVER_TAKE = p.overTake !== false, OVER_FUND = p.overFund || "tqqq", OVER_NAME = OVER_FUND.toUpperCase(), OVER_HOLD = p.overHold || "${spec.hold}";
    const OVER_PCT = p.overPct == null ? ${spec.pct} : +p.overPct, OVER_DAYS = Math.max(2, Math.round(+p.overWindow || ${spec.days}));
    if (OVER_TAKE && !data[OVER_FUND]) throw new Error("No prices for " + OVER_NAME + " (data." + OVER_FUND + ")");
    if (OVER_TAKE && OVER_HOLD !== "cash" && !data[OVER_HOLD]) throw new Error("No prices for " + OVER_HOLD.toUpperCase() + " (data." + OVER_HOLD + ")");
    const OVER_ON = OVER_TAKE && OVER_HOLD !== FUND;   // nothing to trade where the fund held while overextended is the fund itself
    const OV = data[OVER_FUND], OVER_HOLD_NAME = nameOf(OVER_HOLD), OVER_PANEL = OVER_NAME + " vs its " + OVER_DAYS + "-day median";
    const overMed = OVER_TAKE ? keptSeries("median", OV, OVER_DAYS + "|0|" + p.endIdx, () => rollingMedian(OV, OVER_DAYS, 0, p.endIdx)) : null;   // overMed[j]: the median of the closes ending at row j, that close included
    // The close against that median, in percent; null with the rule off and before the fund has that many closes.
    const overRel = (i) => (OVER_TAKE && i >= OVER_DAYS - 1 && OV[i - OVER_DAYS + 1] > 0 && OV[i] > 0 ? (OV[i] / overMed[i] - 1) * 100 : null);
    const overAt = (i) => { const x = OVER_ON ? overRel(i) : null; return x !== null && x > OVER_PCT; };
    const overSays = (i) => OVER_NAME + " " + (overRel(i) === null ? "n/a" : signedPct(overRel(i))) + " against its " + OVER_DAYS + "-day median";
`;
  let t = base.replace(/^(\s*name:\s*)"[^"]+"/m, (m, pre) => `${pre}"${spec.name}"`);
  t = once(t, '    { section: "Execution & costs" },\n', params + '    { section: "Execution & costs" },\n', 'the settings before the execution section');
  t = once(t, '    { key: "assetPrice", label: "Fund"', `    { key: "overRel", label: "vs median", tip: "How far the overextended fund closed above (+) or below (−) its median, in percent.\\nThe median includes today.\\nBlank with the rule off." },
    { key: "assetPrice", label: "Fund"`, 'the columns');
  t = once(t, '    const REST_HOLD = ', setup + '    const REST_HOLD = ', 'the end of the setup');
  // The rule: out for the line at a close over the level, outside the week's own days out; and the
  // close the line lets go at, when it was the line that held the money at the close before.
  t = once(t, '      const want = outAt(i) ? "cash" : "tqqq";', `      const overHeld = overAt(i) && !outAt(i);
      const overEnded = !overAt(i) && !outAt(i) && i > p.startIdx && overAt(i - 1) && !outAt(i - 1);
      const want = outAt(i) || overHeld ? "cash" : "tqqq";`, 'the rule\'s choice');
  t = once(t, ' ? (outAt(i) ? (lagOut(i) ? ', ` ? (overHeld ? "Overextended: " + overSays(i) + ", more than " + OVER_PCT + "% above it"
        : overEnded ? "Back under the overextended level: " + overSays(i) + ", the level is " + OVER_PCT + "% above it"
        : outAt(i) ? (lagOut(i) ? `, 'the rule\'s note');
  t = once(t, '      const dest = want === "tqqq" ? FUND : OUT;', '      const dest = want === "tqqq" ? FUND : overHeld ? OVER_HOLD : OUT;', 'the holding');
  t = once(t, 'lagOut(i) || lagBack(i) ? { firedBy: LAG_PANEL } : {}),', `lagOut(i) || lagBack(i) ? { firedBy: LAG_PANEL } : {}),
          overRel: overRel(i), overLevel: overRel(i) === null ? null : OVER_PCT, overClose: OVER_TAKE && OV[i] > 0 ? OV[i] : null, overPx: overRel(i) === null ? null : overMed[i] * (1 + OVER_PCT / 100),
          ...(TRADES.includes(action) && (overHeld || overEnded) ? { firedBy: OVER_PANEL } : {}),   // a trade the line made is marked in its panel`, 'the log row');
  // Back from the week's days out at an open, the money goes where the line has it.
  t = once(t, ' : outByDay(i) ? OUT : FUND);', ' : outByDay(i) ? OUT : overAt(i - 1) ? OVER_HOLD : FUND);', 'the holding from an open');
  t = once(t, '    const chartLines = [', `    // The line on the chart and the dashboard: its panel, its card, and its reading among the reasons of today's call.
    const overNow = overAt(p.endIdx), overHeldNow = overNow && !outAt(p.endIdx);
    const overReading = (overRel(p.endIdx) === null ? "n/a" : signedPct(overRel(p.endIdx))) + " vs +" + OVER_PCT + "%";
    const overLines = !OVER_TAKE ? [] : [{ key: "overRel", label: OVER_NAME + " vs median", unit: "%", group: OVER_PANEL, priceKey: "overClose" }, { key: "overLevel", label: "Overextended over", unit: "%", group: OVER_PANEL, priceKey: "overPx" }];
    const overCards = !OVER_TAKE ? [] : [{ label: "Overextended", icon: "activity", tone: overNow ? "bad" : "good", value: !OVER_ON ? "No trades" : overNow ? (OVER_HOLD === "cash" ? "Cash" : OVER_HOLD_NAME) : "Under the level", sub: overReading,
      tip: OVER_NAME + "'s close against its median over the last " + OVER_DAYS + " days, today included.\\nMore than " + OVER_PCT + "% above it, the money is in " + OVER_HOLD_NAME + ".\\nBack in " + FUND_NAME + " at the first close that is not.\\nOn the week's own days out it is in " + OUT_NAME + "."
        + (OVER_ON ? "" : "\\n" + FUND_NAME + " is also the fund held while overextended, so the rule trades nothing.") }];
    const overReason = { name: "Overextended", val: overReading, tag: overNow ? OVER_HOLD_NAME : "in · " + FUND_NAME, lean: !overNow ? "buy" : OVER_HOLD === "cash" ? "cash" : "out" };
    const overDecision = !OVER_ON ? decision
      : overHeldNow ? { action: OVER_HOLD === "cash" ? "Stay in cash" : "Hold " + OVER_HOLD_NAME, tone: "bad", reasons: [overReason].concat(decision.reasons),
          note: "overextended: " + overSays(p.endIdx) + "; " + FUND_NAME + " is bought back at the first close not more than " + OVER_PCT + "% above it" }
      : Object.assign({}, decision, { reasons: decision.reasons.concat([overReason]) });
    const chartLines = [`, 'the chart lines');
  t = once(t, '.concat(lines.map(', '.concat(lines.concat(overLines).map(', 'the chart\'s panels');
  t = once(t, 'cards: [card].concat(tripCards), decision: decision }', 'cards: [card].concat(overCards, tripCards), decision: overDecision }', 'the dashboard');
  return t;
}
// The defaults the user set on 26 November 2026 from the map (the comment above): the line's two in
// the spec, #72's three with withDefaults, so #72 itself keeps its own.
const LATE_WEEK_OVER = "Late-week + overextended SQQQ";
CODE[73] = withDefaults(withOverextendedLine(CODE[72], { name: LATE_WEEK_OVER, host: CODE[71], pct: 54, days: 242, hold: "sqqq" }),
  { name: LATE_WEEK_OVER, defaults: { trendUnder: -0.5, trendDays: 41, rsiDays: 9 } });

// ===== #75: #73 at the settings of the user's copy after a pick on the map of 1984-2025 (the user,
// 2026-11-26, on a screenshot of that copy: "Create this new strategy, call it Late week 84-25 steady
// fit") =====
// Thirteen settings differ from #73's. The first pick moved ten; the user then set a second pick on the same map as
// the defaults (26 November), and a third (27 November: "also set this as default"; the map: CAGR 109.8%, max
// drawdown 70.2%): the down trend under the 28-day median or less than 3.5% over it; the RSI read on SPY over 5 days,
// at 32; the lagging-fund rule on SSO against QLD, over 18 days, by more than 1%, staying out to the weekend; and the
// line read on SOXX, at 44% over its 234-day median. With $80K and $3K a month on 1984-2025 these make a
// money-weighted 109.7% a year with a 70.2% max drawdown. $100K lump sum: 1984-2025 105.8% a year (max drawdown
// 70.2%) against 99.4% (75.1%) at the first pick and 65.2% (99.9%) for #73; Q1 2010 to Q4 2025 111.4% (61.5%)
// against 110.7% (64.8%), 92.8% (62.9%) at the second pick and 223.9% (42.6%). One step either way on any of its
// eight number settings makes 95.3% to 105.9% on 1984-2025 and 98.4% to 112.1% on 2010-2025. Renamed on 27 November
// ("actully just sqqq, keep overextend"). Its tips are #73's: since 29 November 2026 no tip quotes study figures (the
// user: "make sure every text is easier to process").
const LATE_WEEK_84_25 = "84-25 - Late-week + overextended";   // was "Late week 84-25 steady fit", then "1984 - Late-week + overextended SQQQ", then "84-25 - Late-week + overextended SQQQ", on 26-27 November 2026
CODE[75] = withDefaults(CODE[73], { name: LATE_WEEK_84_25, defaults: {
  trendUnder: -3.5, trendDays: 28, rsiFund: "spy", rsiDays: 5, rsiLevel: 32, lagFund: "sso", lagDays: 18, lagVs: "qld", lagBy: 1, lagHold: "weekend",
  overFund: "soxx", overPct: 44, overWindow: 234 } });

// ===== #73 at the user's picks on the map of Q1 2010 to Q4 2025 (27 November 2026, on their copies of #75 at that
// map's best: "also set this as default for 10-25 late week strategy, not default for this name", then "here is a
// screenshot, I want to set it as default for 10-25", "10-25 late week, set it like that") =====
// It holds SOXL, and SOXS in between: the down trend read on QLD, 1% or more under its 26-day median; the RSI on QQQ
// over 10 days at 41.5; since the second pick the lagging rule on SOXS against GLD over 65 days by more than 8% (was
// SOXL against TQQQ over 16 days by more than 3%), for one day; the line on SPXL at 67% over its 390-day median, SOXS
// over it. With $80K and $3K a month a money-weighted 272.8% a year with a 53.4% max drawdown (the map: 273.4%,
// 53.4%); $100K lump sum 264.9% (54.7%) against 285.9% (64.8%) at the first pick. #75 is built from #73 as it was
// before the picks (LATE_WEEK_OVER_BASE, which the tests also read), so it keeps its own settings and name. Its tips
// are the base's plain ones.
// Renamed with the second pick, beside #75 (the user: "rename that counterpart then, I want consistent names").
// The user's third pick on that map, 3 December 2026 ("set these three as default"), run at 0.1% a trade and shipped at
// the library's 0.02%: the lagging rule read on QID (SOXS) against GLD over 105 days (65) by more than 15% (8%). $100K
// once at 0.1%, the map's: 263.9% a year (249.6%), max drawdown 56.0% (55.4%).
const LATE_WEEK_10_25 = "10-25 - Late-week + overextended";   // was "Late-week + overextended SQQQ" until 27 November 2026
const LATE_WEEK_OVER_BASE = CODE[73];
CODE[73] = withDefaults(LATE_WEEK_OVER_BASE, { name: LATE_WEEK_10_25, defaults: {
  trendFund: "qld", trendUnder: 1, trendDays: 26, fund: "soxl", park: "soxs", rsiFund: "qqq", rsiDays: 10, rsiLevel: 41.5, lagFund: "qid", lagDays: 105, lagVs: "gld", lagBy: 15,
  overFund: "spxl", overPct: 67, overWindow: 390, overHold: "soxs" } });

// ===== #72 at the user's pick on the map of Q1 2010 to Q4 2025 (27 November 2026, "set this as default") =====
// Seven settings moved: the down trend under the 30-day median or less than 1.5% over it (was under it); the RSI read
// on QQQ (TQQQ) at 41.5 (40); the lagging-fund rule on SPXL (SOXX) against QLD (QQQ) over 2 days (20) by more than
// 1.5% (2%). With $80K and $3K a month a money-weighted 168.8% a year with a 41.2% max drawdown (the map: 169.2%,
// 41.2%); $100K lump sum 170.4% (41.2%) against 149.1% (55.5%) before. Set here, after #73 and #75, which are built
// from #72 as it was (MIN_LATE_WEEK_BASE, which the tests also read), so they keep their own. The run's fallbacks for
// a missing setting stay as they were: the app hands every run each setting, stored or default. Its tips are the
// base's plain ones.
// Renamed "10-25 - Min - late-week SQQQ" the same day (the user: "Rename this so it says 10-25 min late-week sqqq");
// the code it is built from keeps the old name line (MIN_LATE_WEEK_BASE, #73's base).
const MIN_LATE_WEEK = "10-25 - Min - late-week SQQQ";   // was "Min - late-week SQQQ" until 27 November 2026
const MIN_LATE_WEEK_BASE = CODE[72];
CODE[72] = withDefaults(MIN_LATE_WEEK_BASE, { name: MIN_LATE_WEEK, defaults: {
  trendUnder: -1.5, rsiFund: "qqq", rsiLevel: 41.5, lagFund: "spxl", lagDays: 2, lagVs: "qld", lagBy: 1.5 } });

// #44 at the user's pick on the map of Q1 2010 to Q4 2025, renamed (27 November 2026: "set this for nfci veto and name
// as 10-25 - nfci,overextend,crash"). Ten settings moved: the median over 251 closes (was 250), out over 55.5% (55%)
// into SOXS (SQQQ); the crash exit read on the 210-day moving average (the median itself) at +6% (−28%) into SOXX
// (cash), while that average rises less than 96% a year (20%) and after 2 closes under it (10); the credit veto at
// 0.3 (0.4). With $80K and $3K a month a money-weighted 94.2% a year with a 54.5% max drawdown (82.8%, 60.2% before).
// Set here, after every entry built from #44's code (#48, the bare entries' settings), so they keep theirs; the code
// before (NFCI_VETO_BASE, which the tests also read) keeps the old name line. No setting's tip quotes a default.
const NFCI_10_25 = "10-25 - NFCI, overextend, crash";   // was "NFCI veto" on the card until 27 November 2026
const NFCI_VETO_BASE = CODE[44];
// #44 since 3 December 2026: the user's next pick on the same map, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set these defaults"): the median over 242 closes (251), out over 54% (55.5%); the crash exit on TQQQ's 12-day RSI
// (the 210-day moving average), under 36.25 (50 less 27.5%; was 6% over the average), into SOXL (SOXX), after 3 closes
// in a row under 50 (2). The map 119.9% a year, max drawdown 61.1% (91.4%, 54.6%). #81 below pins the crash line it had.
CODE[44] = withDefaults(NFCI_VETO_BASE, { name: NFCI_10_25, defaults: {
  window: 242, overPct: 54, park: "soxs", crashStat: "rsi", crashWindow: 12, exitPct: -27.5, crashAsset: "soxl", slopeGate: 96, belowGate: 3, nfciTh: 0.3 } });

// #45 at the user's pick on the map of Q1 2010 to Q4 2025, renamed (27 November 2026: "put this as default", then "call
// it 10-25 stretch buyback"; was "SQQQ stretch + buy-back" on the card). Nine settings
// moved: the median over 234 closes (was 250), out over 53.5% (55%) into SOXS (SQQQ); after the sell line GLD (cash),
// back after 35 closes in a row (5), a correction's re-entry line 97% of the way down to its low (50%); the buy-back's
// slice sold 6.5% under its price (20%), two slices a sold-out stretch (1); a switch at one close (over two days).
// With $80K and $3K a month a money-weighted 122.7% a year with a 45.3% max drawdown (100.4%, 49.6% before). Set
// here, after every entry built from #45's code (#49, the bare entries' hosted settings), so they keep theirs; the
// code before (BUY_BACK_BASE, which the tests also read) keeps the old name line. No setting's tip quotes a default.
const BUY_BACK_BASE = CODE[45];
// #40 at the user's pick on the map of Q1 2010 to Q4 2025, renamed (27 November 2026: "set this, add 10-25 at the
// start, just say overextension park"; was "Min - Overextension, SQQQ park" on the card, "Median overextension (250d)"
// in the code). Four settings moved: SOXS when far above the line (SQQQ), the median over 234 closes (250), far above
// at 53.5% (55%), a switch at one close (over two days). With $80K and $3K a month a money-weighted 85.0% a year, max
// drawdown 81.3% (75.5%, 81.3% before). No entry is built from #40's code; the code before (OVER_PARK_BASE) is kept
// for the tests.
const OVER_PARK_BASE = CODE[40];
// #40 since 3 December 2026: the user's next pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set this two as default"): the median over 233 closes (234), far above at 53.2% (53.5%); the map 82.2%, 81.3%
// (81.9%, 81.3%).
CODE[40] = withDefaults(OVER_PARK_BASE, { name: "10-25 - Min - Overextension park", defaults: { park: "soxs", window: 233, overPct: 53.2, splitDays: false } });
// #41 at the user's pick on the map of 2010-2025, 3 December 2026 ("use these defaults"), fitted at a 0.1% trading cost
// and shipped at 0.02%: the median over 251 closes (250), out over 55.5% (55%) into SOXS (SQQQ); the crash exit on a
// 217-day median (the main one), 17.5% under it (28%), into QID (cash), after 56 closes in a row under it (10). The map
// 93.1% a year, max drawdown 60.2% (80.5%, 60.2%). On 2010-2025 the crash exit acts once, April 2022 to January 2023.
// #79 below names all seven itself. The code keeps its old name for saved copies.
CODE[41] = withDefaults(CODE[41], { name: "Median overextension with SQQQ and crash exit", defaults: {
  window: 251, overPct: 55.5, park: "soxs", crashWindow: 217, exitPct: -17.5, crashAsset: "qid", belowGate: 56 } });
// #48 and #49 at the user's picks on the map of Q1 2010 to Q4 2025, renamed (28 November 2026: "set these two / first
// one should be 10-25 extend floor turn / second one should be 10-25 extend buyback turn"; were "NFCI veto + Turnaround
// Monday" and "Buy-back + Turnaround Monday"). Nothing is built from either code; the codes before (NFCI_TURN_BASE,
// BUY_BACK_TURN_BASE) are kept for the tests.
//   #48, thirteen moved: SOXL as the main fund (TQQQ), its 70-day moving average (250-day median), out over 35% (55%)
//   into SOXS (SQQQ); the crash exit on a 110-day median (the main line) at +17.5% (−28%), while it rises less than 105%
//   a year (20%) and after 14 closes under it (10); Big days 5.5% up, 17% down (15%, 15%); a switch at one close (two
//   days). With $80K and $3K a month 170.5% a year, max drawdown 55.5% (100.3%, 58.0% before).
//   #49, twelve moved: the median over 252 closes (250), out over 55.5% (55%) into SOXS (SQQQ); the sell line 1.5% under
//   it (3%), 11 closes to buy back (5), a correction's re-entry line 77% of the way down (50%); the buy-back line 35%
//   under (34%), its slice sold 6% under its price (20%), two slices (one); Big days 8.5% up, 16.4% down (15%, 15%; 16.4
//   lies between the options, as the map can pick); a switch at one close. 147.7% a year, max drawdown 40.9% (123.4%, 47.3%).
const NFCI_TURN_BASE = CODE[48], BUY_BACK_TURN_BASE = CODE[49];
// #48 at the user's next pick on that map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade,
// shipped at the library's 0.02%: Big days out after a rise of 5.3% (5.5%). The map: 159.8% a year (158.4%), max
// drawdown 55.8% (55.8%). #82 is built from #48 and names its own, so it keeps it.
CODE[48] = withDefaults(NFCI_TURN_BASE, { name: "10-25 - Extend floor turn", defaults: {
  asset: "soxl", stat: "sma", window: 70, overPct: 35, park: "soxs", crashStat: "median", crashWindow: 110, exitPct: 17.5, slopeGate: 105, belowGate: 14, bigRise: 5.3, bigDrop: 17, splitDays: false } });
// #49 at the user's next pick on that map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade,
// shipped at the library's 0.02%: out over 55.4% (55.5%), the buy-back line 34.6% under (35%), Big days 9.8% up (8.5%).
// The map's measure: 142.3% a year (139.4%), max drawdown 42.2% (42.2%). #77 is built from #49 and names all three, so
// it keeps its own.
CODE[49] = withDefaults(BUY_BACK_TURN_BASE, { name: "10-25 - Extend buy-back turn", defaults: {
  window: 252, overPct: 55.4, park: "soxs", exitPct: -1.5, confirmDays: 11, dipReentry: 77, bbPct: -34.6, sliceStop: 6, sliceCap: 2, bigRise: 9.8, bigDrop: 16.4, splitDays: false } });
// #50 at the user's pick on the map of Q1 2010 to Q4 2025, renamed (28 November 2026: "set this as default, call it
// 10-25 tqqq-qqq floor turns"; was "TQQQ vs QQQ + Turnaround Monday"). #52 is built from #50's code further up, before
// this, so it keeps the settings before; the code before (TQQQ_QQQ_TURN_BASE) is kept for the tests. Thirteen moved: the
// lookback 553 days (550), the start price over ±66 (65); the ceiling at 124% (125%), SQQQ for at most 18 days (20); the
// floor at 9% (5%), back within 5 days of a break (off) after 2 closes in a row (3) at 2 points over it; the deep buy at
// −32.5% (−30%); the overextended line 53.5% (55%) over the 234-day median (250); Big days 8.6% up, 16.3% down (15%,
// 15%; both lie between the options, as the map can pick); a switch at one close (two days). $100K once 170.4% a year,
// max drawdown 41.2% (144.9%, 40.8% before); with $80K and $3K a month 172.7%, 37.3% (146.7%, 38.3%).
const TQQQ_QQQ_TURN_BASE = CODE[50];
CODE[50] = withDefaults(TQQQ_QQQ_TURN_BASE, { name: "10-25 - TQQQ-QQQ floor turns", defaults: {
  lookbackDays: 553, startAvgDays: 66, topLead: 124, topDays: 18, floorLead: 9, floorBackDays: 5, floorBackCloses: 2, deepLead: -32.5, overPct: 53.5, overWindow: 234, bigRise: 8.6, bigDrop: 16.3, splitDays: false } });
// SOXL after no run-up, on (withRunUpSoxl, above #74); 84-25 - TQQQ-QQQ floor turns below inherits it. The user's pick on
// the map of 2010-2025 the same day ("set these two as defaults"): back at 36% (25%), SQQQ over 55.5% (53.5%) above the
// 251-day median (234), SQQQ at most 155 days (40), Big days 8.5% up (8.6%), a switch over two days (one close), the
// run-up read on SOXL (SOXX) at 39% (21.5%) above its closes 50 (294) and 420 (440) trading days back. The map:
// 275.3% a year, max drawdown 36.8% (214.9%, 39.7%).
// The user's next pick on that map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade, shipped
// at the library's 0.02%: back at 25% (36%), SQQQ over 55.3% (55.5%), Big days 8.6% up (8.5%), the run-up against SOXL's
// close 52 trading days back (50). The map's measure: 267.3% a year (261.3%), max drawdown 36.2% (38.2%). #80 names all
// four, so it keeps its own.
CODE[50] = withDefaults(withRunUpSoxl(CODE[50], { name: "10-25 - TQQQ-QQQ floor turns" }), { name: "10-25 - TQQQ-QQQ floor turns", defaults: {
  runUpSoxl: true, backLead: 25, overPct: 55.3, overWindow: 251, sqqqMaxDays: 155, bigRise: 8.6, splitDays: true, runUpSignal: "soxl", runUpLevel: 39, runUpNear: 52, runUpFar: 420 } });
CODE[45] = withDefaults(BUY_BACK_BASE, { name: "10-25 - Stretch buy-back", defaults: {
  window: 234, overPct: 53.5, park: "soxs", crashAsset: "gld", confirmDays: 35, dipReentry: 97, sliceStop: 6.5, sliceCap: 2, splitDays: false } });

// #77 and #78: #49 and #72 at the user's picks on the map of Q1 1984 to Q4 2025 (28 November 2026, on their copies of
// the two: "Add both of these, call them same name but start with 84-25 instedad of 10-25"). Each is built from the
// 10-25 entry as it is above, so its card can say what moved from that entry.
//   #77, eleven moved from #49: the median over 243 closes (252), out over 54.5% (55.5%) into PSQ (SOXS); the sell line
//   10% above the median (1.5% under it), 3 closes to buy back (11), a correction's re-entry line 10% of the way down
//   (77%); the buy-back line 27.5% under (35%), its slice sold 11.5% under its price (6%), 57 slices (2); Big days 9.5%
//   up, 23.5% down (8.5%, 16.4%). With $80K and $3K a month on 1984-2025 87.7% a year, max drawdown 63.6% (48.4%, 98.9%
//   before; the map: 88.1%, 63.6% and 48.8%, 98.9%). No tip quotes a default.
//   #78, nine moved from #72: QLD held and the down trend read on it (TQQQ, TQQQ), 3% (1.5%) over its 27-day median
//   (30); the RSI over 6 days (10) at 38 (41.5); the lagging rule on GLD (SPXL) by more than 3.5% (1.5%), to the
//   weekend (one day). 72.9% a year, max drawdown 69.5% (62.3%, 99.6%; the map: 73.3%, 69.5% and 62.8%, 99.6%). Its
//   tips are #72's plain ones.
const BUY_BACK_TURN_84_25 = "84-25 - Extend buy-back turn", MIN_LATE_WEEK_84_25 = "84-25 - Min - late-week SQQQ";
// #77 at the user's next pick on the map of 1984-2025, 3 December 2026 ("set these defaults"), run at $100K once and
// 0.1% a trade, shipped at 0.02%: out over 54.4% (54.5%). The map: 80.6% a year (80.1%), max drawdown 64.3% (64.3%).
CODE[77] = withDefaults(CODE[49], { name: BUY_BACK_TURN_84_25, defaults: {
  window: 243, overPct: 54.4, park: "psq", exitPct: 10, confirmDays: 3, dipReentry: 10, bbPct: -27.5, sliceStop: 11.5, sliceCap: 57, bigRise: 9.5, bigDrop: 23.5 } });
// #78 at the user's next pick on the same map, 3 December 2026 ("set these defaults"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: the down trend under the 28-day median (27) or less than 0.5% over it (3%). The map: 57.7% a year
// (57.6%), max drawdown 69.8% (70.9%). #134 is built from #78 and names both, so it keeps its own.
CODE[78] = withDefaults(CODE[72], { name: MIN_LATE_WEEK_84_25, defaults: {
  trendFund: "qld", trendUnder: -0.5, trendDays: 28, fund: "qld", rsiDays: 6, rsiLevel: 38, lagFund: "gld", lagBy: 3.5, lagHold: "weekend" } });
// #134: the user's copy of #78 at their pick on the map of Q1 2010 to Q4 2025 (1 December 2026: "set this as new
// strategy, call it min-late week soxs"). Fourteen moved from #78: SOXL held, the down trend and the RSI read on it
// (QLD, QLD, QQQ), SOXS in the days out (SQQQ), the lag compared with TQQQ (QLD); the map's nine: the down trend 8% or
// more under (−3) the 34-day (27) average (median), no weekend check (yes), the RSI over 15 days (6) at 44 (38), the lag
// read on SOXL (GLD) over 7 days (2) by more than 1.5% (3.5%). With $80K and $3K a month 133.8% a year, max drawdown
// 69.7% (the map: 134.7%, 69.7%; before the nine 61.8%, 73.7%, the map 61.7%, 73.7%). Its tips are #78's.
// The user's next pick on that map, 3 December 2026 ("set these three as default"), run at 0.1% a trade and shipped at
// the library's 0.02%: TQQQ held (SOXL), the down trend and the RSI read on it (SOXL), under the 30-day median (34-day
// average) or less than 1.5% over it (8% or more under), with the weekend check (none); the RSI over 10 days (15) at 40.5
// (44); the lag read on SPY (SOXL) against BRKB (TQQQ) over 5 days (7), for one day (to the weekend). That is 10-25 - Min -
// late-week SQQQ with SOXS in the days out and three readings moved. $100K once at 0.1%, the map's: 173.7% a year
// (121.6%), max drawdown 48.0% (69.8%). The median and the weekend check are #78's own, named here all the same.
CODE[134] = withDefaults(CODE[78], { name: "Min - late-week SOXS", defaults: {
  trendFund: "tqqq", trendUnder: -1.5, trendDays: 30, trendLine: "median", fund: "tqqq", park: "soxs", weekendCheck: true,
  rsiFund: "tqqq", rsiDays: 10, rsiLevel: 40.5, lagFund: "spy", lagDays: 5, lagVs: "brkb", lagBy: 1.5, lagHold: "day" } });
// #79: #41 at the user's pick on the map of Q1 1984 to Q4 2025 (28 November 2026, on their copy of #41: "let's set this
// as default in new strategy and start it with 84-25"). Ten moved: the median over 238 closes (250), out over 54.5%
// (55%) into PSQ (SQQQ); the crash exit read on a 90-day moving average (the main median) at 7% under it (28%), into
// GLD (cash), while that average rises less than 87% a year (20%) and after 4 closes in a row under it (10); a switch
// at one close (over two days). With $80K and $3K a month on 1984-2025 45.7% a year, max drawdown 62.9% (34.7%, 92.3%
// before; the map: 45.8%, 62.9% and 34.8%, 92.3%). #41's settings have no tips.
// #79 at the user's next pick on the same map, 3 December 2026 ("set this two as default"), run at $100K once and 0.1% a
// trade, shipped at 0.02%: the crash exit on the 175-day median (90-day moving average), 4.5% under it (7%), into cash
// (GLD), while it rises less than 48% a year (87%), at the first close under (4). The map: 40.1% a year (41.8%), max
// drawdown 58.6% (62.9%).
CODE[79] = withDefaults(CODE[41], { name: "84-25 - Min - Overextension + crash exit", defaults: {
  window: 238, overPct: 54.5, park: "psq", crashStat: "median", crashWindow: 175, exitPct: -4.5, crashAsset: "cash", slopeGate: 48, belowGate: 1, splitDays: false } });
// #80: #50 at the user's pick on the map of Q1 1984 to Q4 2025 (28 November 2026: "do the same with this, new strategy
// that starts with 80-25 instead of 10-25", read as 84-25 like the others). Nineteen moved: the lookback 557 days (553),
// ±84 (66); the ceiling 106% (124%), SQQQ there with no limit (18), back at 31% (25%); the floor 12% (9%), back within 1
// day (5) after 1 close (2) at 0 points over (2); re-entry after 2 closes (5) at 24% (25%); the deep buy at −50.5%
// (−32.5%), sold 14.5% under (25%); the overextended line 58% (53.5%) over the 231-day median (234); SQQQ at most 18 days
// (40); the credit veto 1.19 (0.5); Big days 13% up, 20.5% down (8.6%, 16.3%). With $80K and $3K a month on 1984-2025
// 95.5% a year, max drawdown 51.5% (71.3%, 86.1% before); the screenshot did not show the map's numbers. No tip quotes a
// default.
// The user's next pick on the same map, 29 November 2026 ("set these as defaults"), 21 moved (the ones before in
// brackets): the lookback 559 days (557), ±77 (84); the ceiling 107% (106%), SQQQ there 10 days at most (no limit); the
// floor at −6% (12%), back within 108 days (1) after 7 closes (1) 0.5 points over (0); re-entry after 14 closes (2) at
// −60% (24%); the deep buy at −57% (−50.5%), sold 19% under (14.5%); the overextended line 59.5% (58%) over the 237-day
// median (231); the credit veto 1.15 (1.19); Big days 14.5% up (13%); a switch over two days (one close); the run-up read
// on QLD (SOXX) at 44.5% (21.5%) above its closes 175 (294) and 325 (440) back. The map: 130.8% a year, max drawdown
// 57.5% (100.8%, 57.5%). The re-entry line sits under the floor (and under the deep buy), so a break buys back after 14
// closes at almost any lead; while the lead stays under the floor it sells again at the next close (the card's note gives
// the counts).
// The user's next pick on the same map, 3 December 2026 ("set these defaults"), run at $100K once and 0.1% a trade, shipped
// at 0.02%: the start over ±78 (77), the overextended line 63.5% (59.5%), the credit veto 0.15 (1.15). The map: 108.8% a
// year (117.4%), max drawdown 60.0% (77.5%): less return for a smaller fall.
CODE[80] = withDefaults(CODE[50], { name: "84-25 - TQQQ-QQQ floor turns", defaults: {
  lookbackDays: 559, startAvgDays: 78, topLead: 107, topDays: 10, backLead: 31, floorLead: -6, floorBackDays: 108, floorBackOver: 0.5, floorBackCloses: 7,
  reentryLead: -60, reentryCloses: 14, deepLead: -57, overPct: 63.5, overWindow: 237, sqqqMaxDays: 18, deepGuard: 19, nfciVeto: 0.15, bigRise: 14.5, bigDrop: 20.5,
  splitDays: true, runUpSignal: "qld", runUpLevel: 44.5, runUpNear: 175, runUpFar: 325 } });
// #81, #82 and #83: #44, #48 and #45 at the user's picks on the map of Q1 1984 to Q4 2025 (28 November 2026: "set these
// defaults for three new strategies, but start with 84-25 like with others"). No tip quotes a default.
//   #81, nine moved from #44: the median over 340 closes (251), out over 74.5% (55.5%) into PSQ (SOXS); the crash exit
//   25% under the 210-day moving average (6% over it) into QID (SOXX), while that average rises less than 37% a year (96%)
//   and after 74 closes in a row under it (2); the credit veto at 0.26 (0.3); a switch at one close (over two days). With
//   $80K and $3K a month on 1984-2025 57.9% a year, max drawdown 64.0% (29.5%, 98.1% before; the map: 57.9%, 64.0% and
//   29.8%, 98.0%).
//   #82, eleven moved from #48: SOXL against its 214-day median (70-day moving average), out over 85% (35%) into QID
//   (SOXS); the crash exit on SOXL's 50-day RSI against 50 (its 110-day median) at 9% over (17.5%), after 22 closes in a
//   row under 50 (14); the credit veto at 0.24 (0.4); Big days 10.5% up, 23% down (5.5%, 17%). 70.7% a year, max
//   drawdown 65.3% (61.3%, 97.3%); the screenshot did not show the map's numbers.
//   #83, eight moved from #45: the median over 243 closes (234), out over 54.5% (53.5%) into PSQ (SOXS); the sell line
//   10% over the median (3% under it), 9 closes to buy back (35), a correction's re-entry line 51% of the way down (97%);
//   the buy-back line 33% under (34%), its slice sold 7% under its price (6.5%). 56.9% a year, max drawdown 52.8%
//   (37.5%, 96.2%; the map: 57.0%, 52.6% and 37.9%, 96.1%: neither the start day nor the contribution day explains
//   the drawdown's 0.2).
// #81 at the user's next pick on the same map, 3 December 2026 ("set this two as default"), run at $100K once and 0.1% a
// trade, shipped at 0.02%: the median over 341 closes (340), out over 73.5% (74.5%); the crash exit on the 208-day moving
// average (210, #44's), while it rises less than 48% a year (37%). The map: 56.1% a year (55.6%), max drawdown 64.1%.
CODE[81] = withDefaults(CODE[44], { name: "84-25 - NFCI, overextend, crash", defaults: {
  crashStat: "sma",   // #44's crash line when #81 was made from it; #44 moved to an RSI on 3 December 2026
  window: 341, overPct: 73.5, park: "psq", crashWindow: 208, exitPct: -25, crashAsset: "qid", slopeGate: 48, belowGate: 74, nfciTh: 0.26, splitDays: false } });
// #82 at the user's next pick on the same map, 3 December 2026 ("set these defaults"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: out over 85% (80%) into BRKB (QID); the crash exit into BRKB (cash) after 17 closes under (22); the
// credit veto 0.22 (0.24); Big days in after a 18.5% fall (23%). The map: 58.0% a year (60.8%), max drawdown 61.4%
// (74.1%).
CODE[82] = withDefaults(CODE[48], { name: "84-25 - Extend floor turn", defaults: {
  stat: "median", window: 214, overPct: 80, park: "brkb", crashStat: "rsi", crashWindow: 50, exitPct: 9, crashAsset: "brkb", belowGate: 17, nfciTh: 0.22, bigRise: 10.5, bigDrop: 18.5 } });
// #83 at the user's next pick on the same map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: out over 54.4% (54.5%) into cash (PSQ); the sell line 9.8% over the median (10%); a correction's
// re-entry line 58% of the way down (51%); the buy-back line 32.9% under (33%); a switch over two days (one close). The
// map: 53.0% a year (52.4%), max drawdown 52.1% (56.2%).
CODE[83] = withDefaults(CODE[45], { name: "84-25 - Stretch buy-back", defaults: {
  window: 243, overPct: 54.4, park: "cash", exitPct: 9.8, confirmDays: 9, dipReentry: 58, bbPct: -32.9, sliceStop: 7, splitDays: true } });

// ===== Bare test entries (#84-#107): the building blocks of 28 November 2026 =====
// The user, on the sheet "TQQQ strategy building blocks (200)" (_raw/, the picks in
// _raw/bare-strategy-candidates.md): "lets implement all of them, first call them bare test, then i
// will try to find optimized values for them in 2010-2025 range and set them as defaults. I want
// whatever can be variable to be variable, for example in #21 tqqq qqq 260 and 60 days and even
// cash would be variable parameters". So every fund, window, level, count and choice in a rule is
// a setting with a wide sweep around the textbook value, and the defaults are the textbook ones
// until the user's fit. Twenty of the twenty-four read one number a day against a level and hold
// the fund set while the rule is in, the fund set for out otherwise: bareReading, on
// bareStrategy. The four that hold a share of the money or pick among several funds (the vote, the
// ladder, the rotation, CPPI) keep their books with MIX_BOOKS_SNIPPET, as the dual momentum entry
// does. Each reading is computed for every close to the Exit, so the Entry holds what a rule that
// had run all along would hold.
const BT = "Bare test - ";
// Numeric sweeps: `from` to `to` by `step`, as numbers.
const btSteps = (from, to, step) => { const out = []; for (let k = 0; from + step * k <= to + 1e-9; k++) out.push(+(from + step * k).toFixed(6)); return out; };
const btSweep = (...parts) => [...new Set([].concat(...parts))].sort((a, b) => a - b);
// Windows in trading days: every day to 30, then wider steps to 750, with the month multiples the
// papers use (63 a quarter, 126 a half year, 252 a year).
const BT_DAYS = btSweep(btSteps(2, 30, 1), btSteps(32, 60, 2), btSteps(65, 120, 5), btSteps(130, 300, 10), btSteps(320, 500, 20), btSteps(550, 750, 50),
  [63, 84, 105, 126, 147, 168, 189, 210, 231, 252, 273, 294, 315, 336, 378, 420, 462, 504],
  // The map tries values between a dropdown's steps: 87, Bare Down-trend late week's line since 3 December 2026.
  [87]);
const BT_HL_FUNDS = ["tqqq", "qqq", "spy"];   // the funds with daily highs and lows (HIGH_LOW_FUNDS, js/data.js)
const BT_FUND_OPTIONS = bareFundOptions(BARE_FUNDS);
const BT_OUT_OPTIONS = [{ value: "cash", label: "cash" }].concat(BT_FUND_OPTIONS);
const BT_SIGNAL_OPTIONS = bareFundOptions(["qqq", "tqqq", "spy"].concat(LONG_FUNDS.filter(fund => !["qqq", "tqqq", "spy"].includes(fund))));
const BT_WHEN = [{ value: "day", label: "every close" }, { value: "week", label: "each week's last close" }, { value: "month", label: "each month's last close" }];
const btHasOption = (options, value) => options.some(option => (option && typeof option === "object" ? option.value : option) === value);
// A setting as source. A default that is not one of its options is an error at load.
const btParam = (id, label, tip, text, def, options, extra = {}) => {
  if (!btHasOption(options, def)) throw new Error(`Bare test: the default ${JSON.stringify(def)} of ${id} is not one of its options`);
  const more = Object.entries(extra).map(([key, value]) => ` ${key}: ${JSON.stringify(value)},`).join("");
  return `    { id: ${JSON.stringify(id)}, label: ${JSON.stringify(label)}, tip: ${JSON.stringify(tip)}, text: ${JSON.stringify(text)},${more} default: ${JSON.stringify(def)}, options: ${JSON.stringify(options)} },`;
};
const btNum = (id, label, tip, text, def, options, unit) => btParam(id, label, tip, text, def, options, unit ? { unit } : {});
const btChoice = (id, label, tip, text, def, choices) => btParam(id, label, tip, text, def, choices);
const btBool = (id, label, tip, text, def) => btParam(id, label, tip, text, def, [{ value: true, label: "Yes" }, { value: false, label: "No" }], { type: "bool" });
const btFundParam = (text) => btChoice("fund", "Fund held", "The fund held while the rule is in.", text, "tqqq", BT_FUND_OPTIONS);
// `tip`: what the words right after the fund mean, where a rule's reading needs saying (#86's steadiness).
const btSignalParam = (text, def = "qqq", options = BT_SIGNAL_OPTIONS, tip = "The fund the rule watches.") => btChoice("signal", "Signal fund", tip, text, def, options);
const btWhenParam = (text = "Checked at {}.", def = "month") => btChoice("when", "Checked", "How often the rule checks and moves the money.\nEvery close, or only the last close of each week or month.", text, def, BT_WHEN);
const btParkOut = (def = "cash") => ({ label: "Held while out", tip: "What the money is in while the rule is out.", text: "While out hold {}.", default: def });

// ---- Arithmetic the readings share, as source each entry embeds ----
// Prefix sums over the daily log returns of a price series to row `to`: of the returns, of their
// squares, of each return times the one before, and a count of the days with a return. A window's
// mean, deviation and lag-1 autocorrelation then cost nothing per close.
function btReturnSums(px, to) {
  const s1 = new Float64Array(to + 2), s2 = new Float64Array(to + 2), rr = new Float64Array(to + 2), n = new Float64Array(to + 2);
  let prev = 0;
  for (let i = 1; i <= to; i++) {
    const ok = px[i] > 0 && px[i - 1] > 0, r = ok ? Math.log(px[i] / px[i - 1]) : 0;
    s1[i + 1] = s1[i] + r; s2[i + 1] = s2[i] + r * r; rr[i + 1] = rr[i] + (ok ? r * prev : 0); n[i + 1] = n[i] + (ok ? 1 : 0);
    prev = ok ? r : 0;
  }
  return { s1, s2, rr, n };
}
// The window of W returns ending at row i: null until W returns exist.
function btWindow(sums, i, W) {
  const a = i - W + 1;
  if (a < 1) return null;
  const n = sums.n[i + 1] - sums.n[a];
  if (n < W || n < 2) return null;
  const mean = (sums.s1[i + 1] - sums.s1[a]) / n, v = Math.max(0, (sums.s2[i + 1] - sums.s2[a]) / n - mean * mean);
  return { n, mean, sd: Math.sqrt(v), v, rr: (sums.rr[i + 1] - sums.rr[a]) / n };
}
// Prefix sums of a daily rate series (percent a year) as a daily rate, 0 where there is no reading.
function btRateSums(rate, to) {
  const s = new Float64Array(to + 2);
  for (let i = 0; i <= to; i++) s[i + 1] = s[i] + (rate && isFinite(rate[i]) ? rate[i] / 100 / 252 : 0);
  return s;
}
// The Fed rate (data.shortRate) for a rule whose setting takes it off a return or adds it to a level
// (#84, #86, #93), so the setting is never a hidden number (the user, 2026-11-30: "what the fuck is
// short rate taken off first, I had noticed it multople timas and never explained or never in signal
// chart"): the words its tooltip ends with, and, as source, a panel of its own under the rule's while
// the setting is Yes, its constant named by `on`. The panel is on an even axis: from 0.04% in 2011 to
// 5.33% in 2023, a log one would give the near-zero years as much room as the rest.
const BT_FED_RATE_NOTE = "Fed rate: the US overnight rate, 0.1% in 2010–15, 5.3% in 2023. Apart from Cash earns.\nWhile Yes, the signal chart shows it.";
const btFedRateLines = (on) => `(${on} ? [{ key: "fedRate", label: "Fed rate", unit: "%", group: "Fed rate", tall: false, linear: true }] : [])`;
const btFedRateRow = (on) => `          ...(${on} && isFinite(data.shortRate[i]) ? { fedRate: data.shortRate[i] } : {}),`;
// The highest value over the last W rows (every row so far when W is 0) and the row it stands at,
// for every row to `to`; values that are not positive do not count. A rising deque.
function btRollingMax(values, W, to) {
  const max = new Float64Array(to + 1).fill(NaN), at = new Int32Array(to + 1).fill(-1), q = [];
  for (let i = 0; i <= to; i++) {
    if (values[i] > 0) { while (q.length && values[q[q.length - 1]] <= values[i]) q.pop(); q.push(i); }
    while (q.length && W > 0 && q[0] <= i - W) q.shift();
    if (q.length) { max[i] = values[q[0]]; at[i] = q[0]; }
  }
  return { max, at };
}
const BT_SUMS_SNIPPET = `${bareFn(btReturnSums)}
${bareFn(btWindow)}`;
const BT_TEXT_SNIPPET = `    const pctText = (x) => (x === null || !isFinite(x) ? "n/a" : (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1) + "%");
    const numText = (x, d) => (x === null || !isFinite(x) ? "n/a" : x.toFixed(d));
    const SIG = p.signal || "qqq", S = data[SIG], SIG_NAME = SIG.toUpperCase();
    if (!S) throw new Error("No prices for " + SIG_NAME + " (data." + SIG + ")");`;
// The simple return of a series over L rows ending at i, in percent, or null.
const BT_RETURN_SNIPPET = `    const retPct = (arr, i, L) => (i - L >= 0 && arr[i] > 0 && arr[i - L] > 0 ? (arr[i] / arr[i - L] - 1) * 100 : null);`;

// A bare rule that reads one number a day against a level, in the fund set while the rule says
// so, in the fund set for out otherwise. The spec's setup (source) defines, for every row to the
// Exit: inAt (1 while the rule is in), readingAt(i) and levelAt(i) (numbers or null). The skeleton
// adds the words: the row's reason, the chart's two lines, the card and today's call.
function bareReading(spec) {
  const unit = spec.unit || "%", fmt = unit === "%" ? "pctText" : "(x) => numText(x, " + (spec.decimals == null ? 2 : spec.decimals) + ")";
  return bareStrategy({
    name: spec.name,
    fund: true,
    params: spec.params.join("\n"),
    park: spec.park || btParkOut(),
    after: spec.after,
    splitDefault: spec.splitDefault,
    columns: `    { key: "reading", label: ${JSON.stringify(spec.column[0])}, tip: ${JSON.stringify(spec.column[1])} },`
      + (spec.levelColumn ? `\n    { key: "level", label: ${JSON.stringify(spec.levelColumn[0])}, tip: ${JSON.stringify(spec.levelColumn[1])} },` : ""),
    rest: spec.rest || '"tqqq"',
    panel: spec.panel,
    setup: `${BT_TEXT_SNIPPET}
${spec.setup}
    const READ_LABEL = ${spec.readLabel}, LEVEL_LABEL = ${spec.levelLabel || "null"}, UNIT = ${JSON.stringify(unit)}, fmt = ${fmt};
    const readText = (i) => fmt(readingAt(i)), levelText = (i) => fmt(levelAt(i));`,
    rule: `      const want = inAt[i] ? "tqqq" : "cash";
      const crossed = i > 0 && inAt[i] !== inAt[i - 1];`,
    why: `(crossed ? (inAt[i] ? "Back in: " : "Out: ") : "") + READ_LABEL + " " + readText(i) + (LEVEL_LABEL ? " against " + levelText(i) : "")`,
    row: `          reading: readingAt(i), level: levelAt(i),` + (spec.row ? "\n" + spec.row : ""),
    dashboard: `    const inNow = inAt[p.endIdx] === 1;
    const lines = [{ key: "reading", label: READ_LABEL, unit: UNIT }].concat(LEVEL_LABEL ? [{ key: "level", label: LEVEL_LABEL, unit: UNIT }] : [], ${spec.lines || "[]"});
    const card = { label: RULE_PANEL, icon: ${JSON.stringify(spec.icon || "activity")}, tone: inNow ? "good" : (buys ? "" : "bad"),
      value: readText(p.endIdx), sub: (inNow ? "in" : "out") + (LEVEL_LABEL ? ", vs " + levelText(p.endIdx) : ", " + OUT_NAME),
      tip: ${spec.tip} };
    const decision = callOf(inNow, RULE_PANEL, readText(p.endIdx) + (LEVEL_LABEL ? " vs " + levelText(p.endIdx) : ""), inNow ? ${spec.inNote} : ${spec.outNote});`,
  });
}

// #84 Time-series momentum (sheet row 28; rows 29 and 39 as settings): in while the signal's return
// over the lookback is above the level, plus what cash earned at the Fed rate over the same days when that is on.
CODE[84] = bareReading({
  name: BT + "Time-series momentum",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s return"),
    btNum("lookback", "Return over (days)", "How many trading days the return covers.\n252 is 1 year, the length the momentum papers use.", "over the last {} days", 252, BT_DAYS),
    btNum("level", "Is above (%)", "The return the signal fund must beat.\n0 is the plain rule.\nA negative number stays in through small losses.", "is above {}", 0, btSteps(-30, 30, 0.5), "%"),
    btBool("hurdle", "Plus the Fed rate", "Yes: the level goes up by what cash earned at the Fed rate over the same days, so the return must beat cash too.\nNo: the level alone.\n" + BT_FED_RATE_NOTE, "plus what cash earned at the Fed rate over those days: {}.", false)],
  unit: "%", icon: "trending-up",
  panel: '"Momentum of " + SIG_NAME', readLabel: 'SIG_NAME + " " + L + "-day return"', levelLabel: 'WITH_RATE ? "Level + Fed rate over " + L + " days" : "Level"',
  column: ["Return", "The signal fund's return over the lookback, in percent."], levelColumn: ["Level", "The return to beat today: the level, plus what cash earned at the Fed rate over the lookback when that is on."],
  lines: btFedRateLines("WITH_RATE"), row: btFedRateRow("WITH_RATE"),
  setup: `${BT_RETURN_SNIPPET}
    const L = Math.max(1, Math.round(+p.lookback) || 252), LEVEL = +p.level || 0, WITH_RATE = p.hurdle === true;
    if (WITH_RATE && !data.shortRate) throw new Error("The Fed-rate hurdle needs the Fed rate (data.shortRate)");
${bareFn(btRateSums)}
    const rateSum = btRateSums(WITH_RATE ? data.shortRate : null, p.endIdx);
    const readingAt = (i) => retPct(S, i, L);
    const levelAt = (i) => (i - L >= 0 ? LEVEL + (rateSum[i + 1] - rateSum[i + 1 - L]) * 100 : null);
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r > levelAt(i) ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s return over the last " + L + " days is above the level" + (WITH_RATE ? " plus what cash earned at the Fed rate over those days" : "") + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the " + L + "-day return is above the level"', outNote: '"the " + L + "-day return is at or under the level"',
});

// #86 Risk-adjusted momentum (row 31; row 95 as a setting): in while the signal's return divided
// by its volatility over the window, as a yearly ratio, is above the level. Called "steadiness" in its texts (the user,
// 2026-12-01: "what the fuck is volatility ... least words most impact, as plain as possible").
CODE[86] = bareReading({
  name: BT + "Risk-adjusted momentum",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s steadiness", "qqq", BT_SIGNAL_OPTIONS, "Steadiness: its daily gain divided by its daily swing.\nSwing: how far it moves on a typical day, up or down.\nExample: +1%, +0.8%, +1.2% is steady: it scores 98. +4%, −3%, +2% ends about the same but swings: it scores 5."),
    btNum("window", "Over (days)", "How many days back it looks.", "over the last {} days", 126, BT_DAYS),
    btNum("level", "Is above", "Hold the fund while steadiness is above this.\n1: a calm rise. 0: any gain. Below 0: even a small fall.", "is above {},", 0.5, btSteps(-2, 4, 0.1)),
    btBool("lessCash", "Less the Fed rate", "Yes: the Fed rate's interest comes off the gain first, so only gain above cash counts.\nNo: the whole gain.\n" + BT_FED_RATE_NOTE, "counting only the gain above the Fed rate: {}.", false)],
  unit: "num", decimals: 2, icon: "trending-up",
  panel: '"Steadiness of " + SIG_NAME', readLabel: 'SIG_NAME + " steadiness, " + W + " days" + (LESS_CASH ? ", above the Fed rate" : "")', levelLabel: '"Level"',
  column: ["Steadiness", "Daily gain divided by daily swing, on a yearly scale.\nExample: +1%, +0.8%, +1.2% scores high; +4%, −3%, +2% scores low."],
  lines: btFedRateLines("LESS_CASH"), row: btFedRateRow("LESS_CASH"),
  setup: `${BT_SUMS_SNIPPET}
${bareFn(btRateSums)}
    const W = Math.max(2, Math.round(+p.window) || 126), LEVEL = +p.level || 0, LESS_CASH = p.lessCash === true;
    if (LESS_CASH && !data.shortRate) throw new Error("The ratio less the Fed rate needs the Fed rate (data.shortRate)");
    const sums = btReturnSums(S, p.endIdx), rateSum = btRateSums(LESS_CASH ? data.shortRate : null, p.endIdx);
    const readingAt = (i) => { const w = btWindow(sums, i, W); if (!w || !(w.sd > 0)) return null; const rf = (rateSum[i + 1] - rateSum[i + 1 - W]) / W; return (w.mean - rf) / w.sd * Math.sqrt(252); };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r > LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s steadiness over the last " + W + " days is above " + LEVEL + (LESS_CASH ? ", counting only the gain above the Fed rate" : "") + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"steadiness is above " + LEVEL', outNote: '"steadiness is at or under " + LEVEL',
});

// #87 Smooth momentum, the frog in the pan (row 33; row 34 as a setting): in while the signal's
// return over the window is above its level and enough of the window's days were up days.
CODE[87] = bareReading({
  name: BT + "Smooth momentum",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s return"),
    btNum("window", "Over (days)", "How many trading days the return and the count of up days cover.", "over the last {} days", 252, BT_DAYS),
    btBool("needReturn", "Return counts", "Yes: both the return and the share of up days count.\nNo: the share of up days alone.", "counting the return at all: {},", true),
    btParam("level", "Is above (%)", "The return the signal fund must beat.", "with that return above {}", 0, btSteps(-30, 30, 0.5), { unit: "%", when: { needReturn: true } }),
    btNum("upShare", "Up days above (%)", "The share of up days must be above this.\nGains made in many small steps keep going.\nGains made in a few jumps fade.", "and more than {} of those days were up days.", 52, btSteps(30, 70, 0.5), "%")],
  unit: "%", icon: "trending-up",
  panel: '"Up days of " + SIG_NAME', readLabel: 'SIG_NAME + " up days in " + W', levelLabel: '"Up-days level"',
  column: ["Up days", "The share of days the signal fund closed up, in percent."],
  lines: '[{ key: "ret", label: SIG_NAME + " " + W + "-day return", unit: "%" }]',
  row: `          ret: retPct(S, i, W),`,
  setup: `${BT_RETURN_SNIPPET}
    const W = Math.max(2, Math.round(+p.window) || 252), LEVEL = +p.level || 0, NEED_RETURN = p.needReturn !== false, UP = +p.upShare || 0;
    const ups = new Float64Array(p.endIdx + 2);
    for (let i = 1; i <= p.endIdx; i++) ups[i + 1] = ups[i] + (S[i] > 0 && S[i - 1] > 0 && S[i] > S[i - 1] ? 1 : 0);
    const readingAt = (i) => (i - W >= 0 ? (ups[i + 1] - ups[i + 1 - W]) / W * 100 : null);
    const levelAt = (i) => UP;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const share = readingAt(i), r = retPct(S, i, W); inAt[i] = share !== null && share > UP && (!NEED_RETURN || (r !== null && r > LEVEL)) ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + (NEED_RETURN ? SIG_NAME + "\'s " + W + "-day return is above " + LEVEL + "% and " : "") + "more than " + UP + "% of the last " + W + " days were up days for " + SIG_NAME + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"up days above " + UP + "%" + (NEED_RETURN ? " and the return above " + LEVEL + "%" : "")', outNote: '"up days at or under " + UP + "%" + (NEED_RETURN ? ", or the return at or under " + LEVEL + "%" : "")',
});

// #88 Distance from the high (row 41; rows 96 and 97 as settings): out once the signal closes more
// than the out level under its high of the window, back once within the back level of it.
CODE[88] = bareReading({
  name: BT + "Distance from the high",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {} closes within"),
    btNum("outPct", "Out beyond (%)", "How far under the high the close must be to leave.", "{} of its highest close", 10, btSteps(0.5, 80, 0.5), "%"),
    btChoice("window", "The high of (days)", "How many days back the high is taken.\nAll days so far: the all-time high.", "of the last {} days.", 252, [{ value: 0, label: "all days so far" }].concat(BT_DAYS)),
    btNum("backPct", "Back within (%)", "Once out, how close to the high the close must come to buy back.\nAt the out level the two are one line.\nLower makes the way back stricter.", "Once out, come back within {} of it.", 7, btSteps(0, 80, 0.5), "%")],
  unit: "%", icon: "trending-down",
  panel: 'SIG_NAME + " under its high"', readLabel: 'SIG_NAME + " under its " + (W ? W + "-day" : "all-time") + " high"', levelLabel: '"Out level"',
  column: ["Under high", "How far the signal fund closed under its high, in percent.\n0 at a new high."],
  lines: '[{ key: "level2", label: "Back level", unit: "%" }]',
  row: `          level2: BACK,`,
  setup: `${bareFn(btRollingMax)}
    const W = Math.max(0, Math.round(+p.window) || 0), OUT_PCT = +p.outPct || 0, BACK = Math.min(OUT_PCT, +p.backPct || 0);
    const high = btRollingMax(S, W, p.endIdx);
    const readingAt = (i) => (high.max[i] > 0 && S[i] > 0 ? (1 - S[i] / high.max[i]) * 100 : null);
    const levelAt = (i) => OUT_PCT;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, out = false; i <= p.endIdx; i++) { const under = readingAt(i); if (under !== null) { if (!out && under > OUT_PCT) out = true; else if (out && under <= BACK) out = false; } inAt[i] = under !== null && !out ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + " closes within " + OUT_PCT + "% of its " + (W ? W + "-day" : "all-time") + " high.\\nFurther under, hold " + OUT_NAME + " until it is back within " + BACK + "%."',
  inNote: '"within " + OUT_PCT + "% of the high"', outNote: '"out until back within " + BACK + "% of the high"',
});

// #89 Short-term reversal (row 58): the fund after a short fall of the signal; the other fund the
// rest of the time. A rule that buys: QQQ is its rest by default.
CODE[89] = bareReading({
  name: BT + "Short-term reversal",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s return"),
    btNum("days", "Return over (days)", "How many trading days the return covers.\nKeep it short: the reversal in the papers lasts days to a month.", "over the last {} days", 5, btSweep(btSteps(1, 30, 1), btSteps(35, 120, 5))),
    btNum("level", "Is under (%)", "The fall that puts the money in. −3 is a 3% fall.", "is under {}.", -3, btSteps(-40, 0, 0.5), "%")],
  rest: '"cash"', park: { label: "Held otherwise", tip: "What the money is in while the signal has not fallen that far.", text: "Otherwise hold {}.", default: "qqq" },
  unit: "%", icon: "rotate-ccw",
  panel: 'SIG_NAME + " " + L + "-day return"', readLabel: 'SIG_NAME + " " + L + "-day return"', levelLabel: '"Fall level"',
  column: ["Return", "The signal fund's return over the days, in percent."],
  setup: `${BT_RETURN_SNIPPET}
    const L = Math.max(1, Math.round(+p.days) || 5), LEVEL = +p.level || 0;
    const readingAt = (i) => retPct(S, i, L);
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s return over the last " + L + " days is under " + LEVEL + "%.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the " + L + "-day return is under " + LEVEL + "%"', outNote: '"the " + L + "-day return is at or over " + LEVEL + "%"',
});

// #90 Volatility switch (row 60; rows 61 to 65, 69, 71 to 73 are other estimators of the same): in
// while the signal's volatility over the window, close to close as a yearly rate, is under the level.
CODE[90] = bareReading({
  name: BT + "Volatility switch",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s volatility"),
    btNum("window", "Over (days)", "How many trading days the volatility covers.", "over the last {} days", 20, BT_DAYS),
    btNum("level", "Is under (%)", "The yearly volatility the signal fund must stay under.\nIt is the deviation of its daily returns times the square root of 252.", "is under {} a year.", 25, btSweep(btSteps(5, 60, 0.5), btSteps(62, 150, 2)), "%")],
  park: btParkOut("qqq"),
  unit: "%", icon: "activity",
  panel: '"Volatility of " + SIG_NAME', readLabel: 'SIG_NAME + " " + W + "-day volatility"', levelLabel: '"Level"',
  column: ["Volatility", "The signal fund's volatility over the days set, as a yearly rate in percent."],
  setup: `${BT_SUMS_SNIPPET}
    const W = Math.max(2, Math.round(+p.window) || 20), LEVEL = +p.level || 0;
    const sums = btReturnSums(S, p.endIdx);
    const readingAt = (i) => { const w = btWindow(sums, i, W); return w ? w.sd * Math.sqrt(252) * 100 : null; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const v = readingAt(i); inAt[i] = v !== null && v < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s " + W + "-day volatility is under " + LEVEL + "% a year.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"volatility under " + LEVEL + "%"', outNote: '"volatility at or over " + LEVEL + "%"',
});

// #91 Volatility trend (rows 66 and 67): in while the signal's short volatility is under its long
// one by the ratio, whatever the level of either.
CODE[91] = bareReading({
  name: BT + "Volatility trend",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s volatility over"),
    btNum("shortDays", "Short window (days)", "How many days the recent volatility covers.", "the last {} days", 10, BT_DAYS),
    btNum("longDays", "Long window (days)", "How many days the longer volatility covers.\nThe recent one is compared with it.", "divided by its volatility over the last {} days", 60, BT_DAYS),
    btNum("level", "Is under", "The recent volatility divided by the longer one.\nUnder 1 means volatility is falling.", "is under {}.", 1, btSteps(0.4, 2.5, 0.02))],
  unit: "num", decimals: 2, icon: "activity",
  panel: '"Volatility trend of " + SIG_NAME', readLabel: 'SIG_NAME + " " + WS + "-day / " + WL + "-day volatility"', levelLabel: '"Level"',
  column: ["Ratio", "The signal fund's short volatility divided by its long one."],
  setup: `${BT_SUMS_SNIPPET}
    const WS = Math.max(2, Math.round(+p.shortDays) || 10), WL = Math.max(2, Math.round(+p.longDays) || 60), LEVEL = +p.level || 0;
    const sums = btReturnSums(S, p.endIdx);
    const readingAt = (i) => { const a = btWindow(sums, i, WS), b = btWindow(sums, i, WL); return a && b && b.sd > 0 ? a.sd / b.sd : null; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s " + WS + "-day volatility is under " + LEVEL + " times its " + WL + "-day one.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the ratio is under " + LEVEL', outNote: '"the ratio is at or over " + LEVEL',
});

// #93 Drift against drag, the Kelly condition (row 76; rows 77 and 78 as settings): a fund at
// leverage L grows at L·μ − L²σ²/2 a day, so 3x beats 1x while μ > 2σ² and beats cash while
// μ > 1.5σ². In while the signal's average daily return over the drift window is more than the
// multiple times its daily variance over the variance window.
CODE[93] = bareReading({
  name: BT + "Drift against drag",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s average daily return"),
    btNum("driftDays", "Return over (days)", "How many trading days the average daily return covers.", "over the last {} days", 252, BT_DAYS),
    btBool("lessRate", "Less the Fed rate", "Yes: the Fed rate's daily share comes off the average daily return, the cost a leveraged fund pays to borrow.\nNo: the whole return.\n" + BT_FED_RATE_NOTE, "less the Fed rate: {},", false),
    btNum("multiple", "Is more than (× variance)", "How many times the daily variance the return must beat.\n2: where 3x beats 1x.\n1.5: where 3x beats cash.\n0: plain momentum.", "is more than {} times", 2, btSteps(0, 6, 0.1)),
    btNum("varDays", "Variance over (days)", "How many trading days the daily variance covers.", "its daily variance over the last {} days.", 63, BT_DAYS)],
  park: btParkOut("qqq"),
  unit: "num", decimals: 2, icon: "divide",
  panel: '"Drift over variance of " + SIG_NAME', readLabel: 'SIG_NAME + " drift" + (LESS_RATE ? " less Fed rate" : "") + " / variance"', levelLabel: '"Multiple"',
  column: ["Drift / variance", "The signal fund's average daily return, less the Fed rate's daily share when that is on, divided by its daily variance.\nEach is taken over its own number of days."],
  lines: btFedRateLines("LESS_RATE"), row: btFedRateRow("LESS_RATE"),
  setup: `${BT_SUMS_SNIPPET}
${bareFn(btRateSums)}
    const WD = Math.max(2, Math.round(+p.driftDays) || 252), WV = Math.max(2, Math.round(+p.varDays) || 63), K = +p.multiple || 0, LESS_RATE = p.lessRate === true;
    if (LESS_RATE && !data.shortRate) throw new Error("The financing hurdle needs the Fed rate (data.shortRate)");
    const sums = btReturnSums(S, p.endIdx), rateSum = btRateSums(LESS_RATE ? data.shortRate : null, p.endIdx);
    const readingAt = (i) => { const d = btWindow(sums, i, WD), v = btWindow(sums, i, WV); if (!d || !v || !(v.v > 0)) return null; const rf = (rateSum[i + 1] - rateSum[i + 1 - WD]) / WD; return (d.mean - rf) / v.v; };
    const levelAt = (i) => K;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r > K ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s average daily return over " + WD + " days" + (LESS_RATE ? ", less the Fed rate," : "") + " is more than " + K + " times its daily variance over " + WV + " days.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"drift above " + K + " times the variance"', outNote: '"drift at or under " + K + " times the variance"',
});

// #94 Autocorrelation regime (row 82; rows 83, 91, 92 and 94 measure the same): in while the
// day-to-day autocorrelation of the signal's returns over the window is at or above the level,
// the trending state leverage compounds in; the other fund while it is below.
CODE[94] = bareReading({
  name: BT + "Autocorrelation regime",
  params: [btFundParam("Hold {}"),
    btSignalParam("while the day-to-day autocorrelation of {}'s returns"),
    btNum("window", "Over (days)", "How many trading days the autocorrelation is measured over.", "over the last {} days", 126, BT_DAYS),
    btNum("level", "Is at or above", "The autocorrelation to reach.\n0 is the line between trending and mean-reverting returns.", "is at or above {}.", 0, btSteps(-0.5, 0.5, 0.01))],
  park: btParkOut("qqq"),
  unit: "num", decimals: 3, icon: "repeat",
  panel: '"Autocorrelation of " + SIG_NAME', readLabel: 'SIG_NAME + " " + W + "-day autocorrelation"', levelLabel: '"Level"',
  column: ["Autocorrelation", "The correlation of the signal fund's daily return with the day before's, over the days set."],
  setup: `${BT_SUMS_SNIPPET}
    const W = Math.max(3, Math.round(+p.window) || 126), LEVEL = +p.level || 0;
    const sums = btReturnSums(S, p.endIdx);
    const readingAt = (i) => { const w = btWindow(sums, i, W); return w && w.v > 0 ? (w.rr - w.mean * w.mean) / w.v : null; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r >= LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while the autocorrelation of " + SIG_NAME + "\'s daily returns over " + W + " days is at or above " + LEVEL + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"autocorrelation at or above " + LEVEL', outNote: '"autocorrelation under " + LEVEL',
});

// #96 Credit change (row 120): out while the NFCI has risen by more than the rise over the weeks,
// whatever its level. The readings are weekly, forward-filled; a week is taken as 5 trading days.
CODE[96] = bareReading({
  name: BT + "Credit change",
  params: [btFundParam("Hold {}"),
    btNum("weeks", "Over (weeks)", "How many weeks back the NFCI is compared with.\nA week is 5 trading days.", "unless the NFCI has risen over the last {} weeks", 8, btSteps(1, 52, 1)),
    btNum("rise", "By more than", "The rise in the NFCI that puts the money out.\nThe index is a z-score: 0.3 is a third of a standard deviation.", "by more than {}.", 0.3, btSteps(0, 2, 0.02))],
  unit: "num", decimals: 2, icon: "shield",
  panel: '"Credit change (NFCI)"', readLabel: '"NFCI change over " + WEEKS + " weeks"', levelLabel: '"Rise level"',
  column: ["NFCI change", "The change in the Chicago Fed's NFCI over the weeks set.\nEach weekly reading is used a week after its week ends."],
  setup: `    if (!data.nfci) throw new Error("The credit change needs the NFCI readings (data.nfci)");
    const WEEKS = Math.max(1, Math.round(+p.weeks) || 8), RISE = +p.rise || 0, BACK = 5 * WEEKS;
    const readingAt = (i) => (i - BACK >= 0 && isFinite(data.nfci[i]) && isFinite(data.nfci[i - BACK]) ? data.nfci[i] - data.nfci[i - BACK] : null);
    const levelAt = (i) => RISE;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const c = readingAt(i); inAt[i] = c === null || c <= RISE ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " unless the NFCI has risen by more than " + RISE + " over the last " + WEEKS + " weeks.\\nThen hold " + OUT_NAME + ".\\nWith no reading the money stays in."',
  inNote: '"credit has not tightened by more than " + RISE + " over " + WEEKS + " weeks"', outNote: '"credit tightened by more than " + RISE + " over " + WEEKS + " weeks"',
});

// #97 Credit spread (rows 122 and 123): out while Moody's Baa yield less the 10-year Treasury is
// above the level, or above its own average over the window.
CODE[97] = bareReading({
  name: BT + "Credit spread",
  params: [btFundParam("Hold {}"),
    btChoice("mode", "Out while the spread is above", "A fixed level in points, or the spread's own average.\nAbove its average means the spread is widening.", "unless the Baa credit spread is above {}", "level", [{ value: "level", label: "a level" }, { value: "average", label: "its own average" }]),
    btParam("level", "The level (points)", "The spread, in percentage points, above which the money is out.\nFor scale: 2.15 is the median since 1986, 6.16 the 2008 peak.", "the level {}.", 3, btSteps(0.5, 8, 0.1), { when: { mode: "level" } }),
    btParam("avgDays", "The average over (days)", "How many days the spread's own average covers.", "the average over the last {} days.", 50, BT_DAYS, { when: { mode: "average" } })],
  unit: "num", decimals: 2, icon: "shield",
  panel: '"Credit spread (Baa − 10y)"', readLabel: '"Baa − 10-year spread"', levelLabel: 'MODE === "average" ? W + "-day average" : "Level"',
  column: ["Spread", "Moody's Baa corporate yield minus the 10-year Treasury yield, in percentage points.\nEach day's reading is used from the next day."],
  setup: `    if (!data.baaSpread) throw new Error("The credit spread needs the Baa spread (data.baaSpread)");
    const MODE = p.mode === "average" ? "average" : "level", LEVEL = +p.level || 0, W = Math.max(2, Math.round(+p.avgDays) || 50);
    const sp = data.baaSpread, sum = new Float64Array(p.endIdx + 2), cnt = new Float64Array(p.endIdx + 2);
    for (let i = 0; i <= p.endIdx; i++) { const ok = isFinite(sp[i]); sum[i + 1] = sum[i] + (ok ? sp[i] : 0); cnt[i + 1] = cnt[i] + (ok ? 1 : 0); }
    const readingAt = (i) => (isFinite(sp[i]) ? sp[i] : null);
    const levelAt = (i) => { if (MODE !== "average") return LEVEL; const a = Math.max(0, i - W + 1), n = cnt[i + 1] - cnt[a]; return n >= W ? (sum[i + 1] - sum[a]) / n : null; };
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const s = readingAt(i), l = levelAt(i); inAt[i] = s === null || l === null || s <= l ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " unless the Baa credit spread is above " + (MODE === "average" ? "its own " + W + "-day average" : LEVEL + " points") + ".\\nThen hold " + OUT_NAME + ".\\nWith no reading the money stays in."',
  inNote: '"the spread is at or under " + (MODE === "average" ? "its average" : LEVEL + " points")', outNote: '"the spread is above " + (MODE === "average" ? "its average" : LEVEL + " points")',
});

// #98 Short rate (rows 79 and 80): in while the short rate is under the level, or while it has not
// risen by more than the points over the months; QLD otherwise by default, the leverage a high
// rate taxes less.
CODE[98] = bareReading({
  name: BT + "Short rate",
  params: [btFundParam("Hold {}"),
    btChoice("mode", "Out while the short rate", "Its level, or how much it has risen over the months.", "unless the short rate {}", "level", [{ value: "level", label: "is above a level" }, { value: "rise", label: "has risen too far" }]),
    btParam("level", "The level (%)", "The yearly rate, in percent, above which the money moves out.\nA 3x fund pays about twice this rate a year to borrow.", "the level {}.", 4, btSteps(0, 12, 0.1), { unit: "%", when: { mode: "level" } }),
    btParam("months", "The rise over (months)", "How many months back the rate is compared with.\nA month is 21 trading days.", "over the last {} months", 12, btSteps(1, 36, 1), { when: { mode: "rise" } }),
    btParam("rise", "By more than (points)", "The rise in the rate, in percentage points, that puts the money out.", "by more than {} points.", 1, btSteps(0.1, 6, 0.1), { when: { mode: "rise" } })],
  park: btParkOut("qld"),
  unit: "%", icon: "percent",
  panel: '"Short rate"', readLabel: 'MODE === "rise" ? "Short rate change over " + MONTHS + " months" : "Short rate"', levelLabel: 'MODE === "rise" ? "Rise level" : "Level"',
  column: ["Short rate", "The Fed Funds rate in percent a year, or the 3-month bill before 1954.\nIn the rise mode: its change over the months, in points.\nEach day's reading is used from the next day."],
  setup: `    if (!data.shortRate) throw new Error("This rule needs the short rate (data.shortRate)");
    const MODE = p.mode === "rise" ? "rise" : "level", LEVEL = +p.level || 0, MONTHS = Math.max(1, Math.round(+p.months) || 12), RISE = +p.rise || 0, BACK = 21 * MONTHS;
    const rate = data.shortRate;
    const readingAt = (i) => (MODE === "rise" ? (i - BACK >= 0 && isFinite(rate[i]) && isFinite(rate[i - BACK]) ? rate[i] - rate[i - BACK] : null) : (isFinite(rate[i]) ? rate[i] : null));
    const levelAt = (i) => (MODE === "rise" ? RISE : LEVEL);
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r === null || (MODE === "rise" ? r <= RISE : r < LEVEL) ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " " + (MODE === "rise" ? "unless the short rate has risen by more than " + RISE + " points over the last " + MONTHS + " months" : "while the short rate is under " + LEVEL + "% a year") + ".\\nOtherwise hold " + OUT_NAME + ".\\nWith no reading the money stays in."',
  inNote: 'MODE === "rise" ? "the rate has not risen by more than " + RISE + " points" : "the rate is under " + LEVEL + "%"', outNote: 'MODE === "rise" ? "the rate rose by more than " + RISE + " points" : "the rate is at or above " + LEVEL + "%"',
});

// #99 IBS, the internal bar strength (row 167; rows 44, 45, 168 and 169 are the same over more
// days): where in its day's range the signal closed. Buy when it closed near the low, sell when
// near the high. A rule that buys. Needs the signal's highs and lows (TQQQ from 2010, QQQ from
// 1985, SPY from 1993); before them the money is out.
CODE[99] = bareReading({
  name: BT + "IBS",
  params: [btFundParam("Buy {}"),
    btSignalParam("at the close when {} closed", "qqq", bareFundOptions(BT_HL_FUNDS)),
    btNum("buyAt", "Buy under", "A close with the IBS under this buys.\nIBS: 0 at the day's low, 1 at its high.", "in the bottom {} of its day's range (its IBS under that),", 0.2, btSteps(0, 1, 0.02)),
    btNum("sellAt", "Sell over", "A close with the IBS over this sells.", "and sell when it closed above {} of the range.", 0.8, btSteps(0, 1, 0.02))],
  rest: '"cash"', park: BARE_PARK_BETWEEN_TRADES,
  unit: "num", decimals: 2, icon: "bar-chart",
  panel: '"IBS of " + SIG_NAME', readLabel: 'SIG_NAME + " IBS"', levelLabel: '"Buy under"',
  column: ["IBS", "Where the signal fund closed in its day's range: 0 at the low, 1 at the high."],
  lines: '[{ key: "level2", label: "Sell over", unit: "num" }]',
  row: `          level2: SELL,`,
  setup: `    const BUY = +p.buyAt || 0, SELL = +p.sellAt || 0, HI = data[SIG + "High"], LO = data[SIG + "Low"];
    if (!HI || !LO) throw new Error("IBS needs " + SIG_NAME + "'s highs and lows (data." + SIG + "High, data." + SIG + "Low)");
    const readingAt = (i) => (isFinite(HI[i]) && isFinite(LO[i]) && HI[i] > LO[i] && S[i] > 0 ? (S[i] - LO[i]) / (HI[i] - LO[i]) : null);
    const levelAt = (i) => BUY;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, inTrade = false; i <= p.endIdx; i++) { const x = readingAt(i); if (x === null) inTrade = false; else if (!inTrade && x < BUY) inTrade = true; else if (inTrade && x > SELL) inTrade = false; inAt[i] = inTrade ? 1 : 0; }`,
  tip: '"Buy " + FUND_NAME + " at the close when " + SIG_NAME + "\'s IBS is under " + BUY + ".\\nSell at the close when it is over " + SELL + ".\\nIBS: where it closed in its day\'s range, 0 at the low, 1 at the high.\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"bought on an IBS under " + BUY + "; sells over " + SELL', outNote: '"waiting for an IBS under " + BUY',
});

// #101 ADX (row 18): in while the signal's directional movement points up and its ADX says the
// trend is strong enough. Wilder's smoothing throughout; needs the signal's highs and lows.
CODE[101] = bareReading({
  name: BT + "ADX",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s ADX", "qqq", bareFundOptions(BT_HL_FUNDS)),
    btNum("days", "Over (days)", "The smoothing length, in days, for the ADX and its +DI and −DI lines.\nWilder used 14.", "over {} days", 14, btSteps(2, 100, 1)),
    btNum("level", "Is above", "The ADX, 0 to 100, above which a trend counts as one.\nWilder's line is 20 to 25.", "is above {}", 20, btSteps(0, 60, 1)),
    btBool("direction", "And it points up", "Yes: +DI must also be above −DI, so the trend points up.\nNo: any strong trend.", "and the trend points up (+DI over −DI): {}.", true)],
  unit: "num", decimals: 1, icon: "compass",
  panel: '"ADX of " + SIG_NAME', readLabel: 'SIG_NAME + " ADX(" + N + ")"', levelLabel: '"Level"',
  column: ["ADX", "Wilder's average directional index of the signal fund, 0 to 100."],
  lines: '[{ key: "pdi", label: "+DI", unit: "num" }, { key: "mdi", label: "−DI", unit: "num" }]',
  row: `          pdi: isFinite(PDI[i]) ? PDI[i] : null, mdi: isFinite(MDI[i]) ? MDI[i] : null,`,
  setup: `    const N = Math.max(2, Math.round(+p.days) || 14), LEVEL = +p.level || 0, DIRECTION = p.direction !== false, HI = data[SIG + "High"], LO = data[SIG + "Low"];
    if (!HI || !LO) throw new Error("ADX needs " + SIG_NAME + "'s highs and lows (data." + SIG + "High, data." + SIG + "Low)");
    const ADX = new Float64Array(p.endIdx + 1).fill(NaN), PDI = new Float64Array(p.endIdx + 1).fill(NaN), MDI = new Float64Array(p.endIdx + 1).fill(NaN);
    let trS = 0, pS = 0, mS = 0, count = 0, dxSum = 0, dxCount = 0, adx = NaN;
    for (let i = 1; i <= p.endIdx; i++) {
      const bar = isFinite(HI[i]) && isFinite(LO[i]) && isFinite(HI[i - 1]) && isFinite(LO[i - 1]) && S[i - 1] > 0;
      if (!bar) { trS = 0; pS = 0; mS = 0; count = 0; dxSum = 0; dxCount = 0; adx = NaN; continue; }
      const tr = Math.max(HI[i] - LO[i], Math.abs(HI[i] - S[i - 1]), Math.abs(LO[i] - S[i - 1]));
      const up = HI[i] - HI[i - 1], down = LO[i - 1] - LO[i], pdm = up > down && up > 0 ? up : 0, mdm = down > up && down > 0 ? down : 0;
      if (count < N) { trS += tr; pS += pdm; mS += mdm; count++; }
      else { trS = trS - trS / N + tr; pS = pS - pS / N + pdm; mS = mS - mS / N + mdm; }
      if (count < N) continue;
      const pdi = trS > 0 ? 100 * pS / trS : 0, mdi = trS > 0 ? 100 * mS / trS : 0, dx = pdi + mdi > 0 ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0;
      if (dxCount < N) { dxSum += dx; dxCount++; if (dxCount === N) adx = dxSum / N; }
      else adx = (adx * (N - 1) + dx) / N;
      PDI[i] = pdi; MDI[i] = mdi; ADX[i] = adx;
    }
    const readingAt = (i) => (isFinite(ADX[i]) ? ADX[i] : null);
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) inAt[i] = isFinite(ADX[i]) && ADX[i] > LEVEL && (!DIRECTION || PDI[i] > MDI[i]) ? 1 : 0;`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s ADX over " + N + " days is above " + LEVEL + (DIRECTION ? " and +DI is above −DI" : "") + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"ADX above " + LEVEL + (DIRECTION ? ", pointing up" : "")', outNote: '"ADX at or under " + LEVEL + (DIRECTION ? ", or pointing down" : "")',
});

// #102 Efficiency ratio (row 20; rows 21 and 22 are other straightness measures): in while the
// signal's net change over the window is a large enough share of the path it took, and up.
CODE[102] = bareReading({
  name: BT + "Efficiency ratio",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s efficiency ratio"),
    btNum("window", "Over (days)", "How many trading days the ratio covers.\nThe ratio: the net change over the sum of the daily changes.", "over the last {} days", 20, btSweep(btSteps(2, 60, 1), btSteps(65, 300, 5))),
    btNum("level", "Is above", "The ratio, 0 to 1.\n1 is a straight line, 0 a path that went nowhere.", "is above {}", 0.3, btSteps(0, 1, 0.02)),
    btBool("needRise", "And it rose", "Yes: the net change over the days must be up.\nNo: a straight fall counts too.", "and the net change is up: {}.", true)],
  unit: "num", decimals: 2, icon: "activity",
  panel: '"Efficiency ratio of " + SIG_NAME', readLabel: 'SIG_NAME + " " + W + "-day efficiency ratio"', levelLabel: '"Level"',
  column: ["Efficiency", "The signal fund's net change divided by the sum of its daily moves, 0 to 1."],
  setup: `    const W = Math.max(2, Math.round(+p.window) || 20), LEVEL = +p.level || 0, NEED_RISE = p.needRise !== false;
    const path = new Float64Array(p.endIdx + 2);
    for (let i = 1; i <= p.endIdx; i++) path[i + 1] = path[i] + (S[i] > 0 && S[i - 1] > 0 ? Math.abs(S[i] - S[i - 1]) : 0);
    const readingAt = (i) => { if (i - W < 0 || !(S[i] > 0) || !(S[i - W] > 0)) return null; const moved = path[i + 1] - path[i + 1 - W]; return moved > 0 ? Math.abs(S[i] - S[i - W]) / moved : 0; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r > LEVEL && (!NEED_RISE || S[i] > S[i - W]) ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s efficiency ratio over " + W + " days is above " + LEVEL + (NEED_RISE ? " and the net change is up" : "") + ".\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"efficiency above " + LEVEL + (NEED_RISE ? ", rising" : "")', outNote: '"efficiency at or under " + LEVEL + (NEED_RISE ? ", or falling" : "")',
});

// #103 Parabolic SAR (row 24): Wilder's stop that trails the price and accelerates while a move
// goes on, flipping sides when the price crosses it. In while the signal is above its SAR.
CODE[103] = bareReading({
  name: BT + "Parabolic SAR",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {} is above its parabolic SAR"),
    btNum("step", "Step", "How much the acceleration grows at each new extreme of the move.\nWilder used 0.02.", "(step {},", 0.02, btSteps(0.005, 0.1, 0.005)),
    btNum("cap", "Cap", "The most the acceleration can reach.\nWilder used 0.2.", "cap {}),", 0.2, btSteps(0.05, 0.5, 0.01)),
    btChoice("on", "Read on", "The closes alone, or the days' highs and lows, as Wilder wrote it.\nHighs and lows start for TQQQ in 2010, QQQ in 1985, SPY in 1993.\nBefore that, the closes are used.", "read on the {}.", "close", [{ value: "close", label: "closes" }, { value: "hl", label: "highs and lows" }])],
  unit: "%", icon: "git-commit",
  panel: '"Parabolic SAR of " + SIG_NAME', readLabel: 'SIG_NAME + " over its SAR"', levelLabel: '"SAR"',
  column: ["vs SAR", "How far the signal fund's close sits above (+) or below (−) its SAR, in percent."],
  setup: `    const STEP = +p.step || 0.02, CAP = Math.max(+p.cap || 0.2, STEP), HL = p.on === "hl", HI = data[SIG + "High"], LO = data[SIG + "Low"];
    if (HL && !(HI && LO)) throw new Error("The SAR on highs and lows needs " + SIG_NAME + "'s (data." + SIG + "High, data." + SIG + "Low)");
    const hiAt = (i) => (HL && isFinite(HI[i]) ? HI[i] : S[i]), loAt = (i) => (HL && isFinite(LO[i]) ? LO[i] : S[i]);
    const SAR = new Float64Array(p.endIdx + 1).fill(NaN), LONG = new Uint8Array(p.endIdx + 1);
    let up = null, sar = 0, ep = 0, af = STEP;
    for (let i = 1; i <= p.endIdx; i++) {
      if (!(S[i] > 0 && S[i - 1] > 0)) { up = null; continue; }
      if (up === null) { up = S[i] >= S[i - 1]; sar = up ? loAt(i - 1) : hiAt(i - 1); ep = up ? hiAt(i) : loAt(i); af = STEP; }
      else {
        sar = sar + af * (ep - sar);
        if (up) { sar = Math.min(sar, loAt(i - 1), i >= 2 ? loAt(i - 2) : loAt(i - 1)); if (loAt(i) < sar) { up = false; sar = ep; ep = loAt(i); af = STEP; } else if (hiAt(i) > ep) { ep = hiAt(i); af = Math.min(CAP, af + STEP); } }
        else { sar = Math.max(sar, hiAt(i - 1), i >= 2 ? hiAt(i - 2) : hiAt(i - 1)); if (hiAt(i) > sar) { up = true; sar = ep; ep = hiAt(i); af = STEP; } else if (loAt(i) < ep) { ep = loAt(i); af = Math.min(CAP, af + STEP); } }
      }
      SAR[i] = sar; LONG[i] = up ? 1 : 0;
    }
    const readingAt = (i) => (isFinite(SAR[i]) && SAR[i] > 0 && S[i] > 0 ? (S[i] / SAR[i] - 1) * 100 : null);
    const levelAt = (i) => (isFinite(SAR[i]) ? 0 : null);
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) inAt[i] = isFinite(SAR[i]) && LONG[i] ? 1 : 0;`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + " is above its parabolic SAR (step " + STEP + ", cap " + CAP + ", on the " + (HL ? "highs and lows" : "closes") + ").\\nBelow it, hold " + OUT_NAME + "."',
  inNote: '"the price is above its SAR"', outNote: '"the price is below its SAR"',
});

// #104 Days since the high (rows 42 and 98): in while the signal's high of the window is young
// enough; back at a new high, or as soon as the high is young again.
CODE[104] = bareReading({
  name: BT + "Days since the high",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s highest close"),
    btChoice("window", "The high of (days)", "How many days back the high is taken.\nAll days so far: the all-time high.", "of the last {} days", 252, [{ value: 0, label: "all days so far" }].concat(BT_DAYS)),
    btNum("age", "Is at most (days old)", "How many trading days old the high may be.\nOlder, and the money is out.", "is at most {} trading days old.", 60, btSweep(btSteps(1, 60, 1), btSteps(65, 500, 5))),
    btChoice("wayBack", "Once out, back", "At a new high, or as soon as the high is young enough again.\nWhen an old high drops out of the period, a younger one becomes the high.", "Once out, back {}.", "newHigh", [{ value: "newHigh", label: "at a new high" }, { value: "age", label: "once the high is young again" }])],
  unit: "num", decimals: 0, icon: "clock",
  panel: '"Age of " + SIG_NAME + "\'s high"', readLabel: '"Days since " + SIG_NAME + "\'s " + (W ? W + "-day" : "all-time") + " high"', levelLabel: '"Age limit"',
  column: ["Days since high", "Trading days since the signal fund's highest close over the days set."],
  setup: `${bareFn(btRollingMax)}
    const W = Math.max(0, Math.round(+p.window) || 0), AGE = Math.max(0, Math.round(+p.age) || 0), NEW_HIGH = p.wayBack !== "age";
    const high = btRollingMax(S, W, p.endIdx);
    const readingAt = (i) => (high.at[i] >= 0 ? i - high.at[i] : null);
    const levelAt = (i) => AGE;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, out = false; i <= p.endIdx; i++) { const d = readingAt(i); if (d !== null) { if (!out && d > AGE) out = true; else if (out && (NEW_HIGH ? d === 0 : d <= AGE)) out = false; } inAt[i] = d !== null && !out ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s " + (W ? W + "-day" : "all-time") + " high is at most " + AGE + " trading days old.\\nOnce it is older, hold " + OUT_NAME + " until " + (NEW_HIGH ? "a new high" : "the high is young enough again") + "."',
  inNote: '"the high is at most " + AGE + " days old"', outNote: '"out until " + (NEW_HIGH ? "a new high" : "the high is " + AGE + " days old or younger")',
});

// #105 Worst day (row 89; rows 86 to 88 and 90 are other shapes of the same recent shocks): out
// while the worst daily move of the fund read, over the window, is below the fall.
CODE[105] = bareReading({
  name: BT + "Worst day",
  params: [btFundParam("Hold {}"),
    btSignalParam("unless {}'s worst day", "tqqq", BT_FUND_OPTIONS),
    btNum("window", "Over (days)", "How many trading days back the worst daily move is looked for.", "over the last {} days", 20, BT_DAYS),
    btNum("fall", "Is below (%)", "The one-day fall that puts the money out.\nIt stays out until that day is older than the days set.", "is below {}.", -10, btSteps(-50, -1, 0.5), "%")],
  unit: "%", icon: "alert-triangle",
  panel: '"Worst day of " + SIG_NAME', readLabel: 'SIG_NAME + " worst day in " + W', levelLabel: '"Fall level"',
  column: ["Worst day", "The fund's worst daily move over the days set, in percent."],
  setup: `${bareFn(btRollingMax)}
    const W = Math.max(1, Math.round(+p.window) || 20), FALL = +p.fall || 0;
    // The worst daily move as the largest of the moves' negatives, shifted up so a rise counts too.
    const flipped = new Float64Array(p.endIdx + 1);
    for (let i = 1; i <= p.endIdx; i++) flipped[i] = S[i] > 0 && S[i - 1] > 0 ? 2 - S[i] / S[i - 1] : 0;
    const worst = btRollingMax(flipped, W, p.endIdx);
    const readingAt = (i) => (i >= W && worst.max[i] > 0 ? (2 - worst.max[i] - 1) * 100 : null);
    const levelAt = (i) => FALL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const w = readingAt(i); inAt[i] = w === null || w >= FALL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " unless " + SIG_NAME + " fell more than " + Math.abs(FALL) + "% in a day within the last " + W + " days.\\nThen hold " + OUT_NAME + "."',
  inNote: '"no day under " + FALL + "% in the window"', outNote: '"a day under " + FALL + "% within the last " + W + " days"',
});

// #106 Gold against stocks (row 109; rows 110 and 111 as settings): out while the safe fund over
// the risk fund is above its own average over the window, or while the safe fund's own return
// over the window is above the level: the flight to safety.
CODE[106] = bareReading({
  name: BT + "Gold against stocks",
  params: [btFundParam("Hold {}"),
    btChoice("signal", "Safe fund", "The fund a flight to safety runs to.", "unless {}", "gld", BT_SIGNAL_OPTIONS),
    btChoice("mode", "Is", "The safe fund against the risk fund, or on its own.", "{}", "ratio", [{ value: "ratio", label: "ahead of the risk fund: their ratio is above its own average" }, { value: "return", label: "up on its own: its return is above the level" }]),
    btParam("riskFund", "Risk fund", "The fund the safe one is measured against in the ratio mode.", "against {}", "spy", BT_SIGNAL_OPTIONS, { when: { mode: "ratio" } }),
    btNum("window", "Over (days)", "How many days the ratio's average, or the safe fund's return, covers.", "over the last {} days,", 200, BT_DAYS),
    btParam("level", "Return above (%)", "In the return mode, the safe fund's return that puts the money out.", "the level {}.", 5, btSteps(0, 50, 0.5), { unit: "%", when: { mode: "return" } })],
  unit: "%", icon: "shield",
  panel: 'SIG_NAME + (MODE === "ratio" ? " / " + RISK_NAME : " return")', readLabel: 'MODE === "ratio" ? SIG_NAME + "/" + RISK_NAME + " over its " + W + "-day average" : SIG_NAME + " " + W + "-day return"', levelLabel: '"Level"',
  column: ["Reading", "Ratio mode: the safe fund over the risk fund, against the ratio's own average, in percent.\nReturn mode: the safe fund's return over the days set."],
  setup: `${BT_RETURN_SNIPPET}
    const MODE = p.mode === "return" ? "return" : "ratio", RISK = p.riskFund || "spy", R = data[RISK], RISK_NAME = RISK.toUpperCase(), W = Math.max(2, Math.round(+p.window) || 200), LEVEL = +p.level || 0;
    if (!R) throw new Error("No prices for " + RISK_NAME + " (data." + RISK + ")");
    const ratio = new Float64Array(p.endIdx + 1), sum = new Float64Array(p.endIdx + 2), cnt = new Float64Array(p.endIdx + 2);
    for (let i = 0; i <= p.endIdx; i++) { const ok = S[i] > 0 && R[i] > 0; ratio[i] = ok ? S[i] / R[i] : 0; sum[i + 1] = sum[i] + (ok ? ratio[i] : 0); cnt[i + 1] = cnt[i] + (ok ? 1 : 0); }
    const readingAt = (i) => { if (MODE === "return") return retPct(S, i, W); const a = Math.max(0, i - W + 1), n = cnt[i + 1] - cnt[a]; return n >= W && ratio[i] > 0 ? (ratio[i] / ((sum[i + 1] - sum[a]) / n) - 1) * 100 : null; };
    const levelAt = (i) => (MODE === "return" ? LEVEL : 0);
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r === null || r <= levelAt(i) ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " unless " + (MODE === "ratio" ? SIG_NAME + " over " + RISK_NAME + " is above its own " + W + "-day average" : SIG_NAME + "\'s " + W + "-day return is above " + LEVEL + "%") + ".\\nThen hold " + OUT_NAME + "."',
  inNote: 'MODE === "ratio" ? SIG_NAME + " is not ahead of " + RISK_NAME : SIG_NAME + " is not up more than " + LEVEL + "%"', outNote: 'MODE === "ratio" ? SIG_NAME + " is ahead of " + RISK_NAME : SIG_NAME + " is up more than " + LEVEL + "%"',
});

// #107 CUSUM (row 184): a change detector with memory that resets. A running sum of the signal's
// daily returns below a reference drift, set back to zero whenever it turns positive, puts the
// money out when it passes the threshold; the mirror sum above the drift brings it back.
CODE[107] = bareReading({
  name: BT + "CUSUM",
  params: [btFundParam("Hold {}"),
    btSignalParam("until the running shortfall of {}'s daily returns"),
    btNum("drift", "Below a drift of (% a day)", "The daily return the sums are measured against.\nA day under minus the drift adds to the shortfall.\nA day over plus the drift adds to the mirror sum.", "below {} a day", 0.1, btSteps(0, 1, 0.01), "%"),
    btNum("threshold", "Passes (%)", "The sum, in percent, that fires an alarm.\nOut on the shortfall, back in on the mirror sum.", "passes {}; back when the mirror sum above the drift passes it.", 5, btSteps(0.5, 40, 0.5), "%")],
  unit: "%", icon: "zap",
  panel: '"CUSUM of " + SIG_NAME', readLabel: 'SIG_NAME + " running sum"', levelLabel: '"Alarm"',
  column: ["Running sum", "While in: the shortfall below the drift, negative, toward the alarm.\nWhile out: the mirror sum above it."],
  setup: `    const K = +p.drift || 0, H = +p.threshold || 0;
    const sumAt = new Float64Array(p.endIdx + 1), lvlAt = new Float64Array(p.endIdx + 1), inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, isIn = true, down = 0, up = 0; i <= p.endIdx; i++) {
      const r = i > 0 && S[i] > 0 && S[i - 1] > 0 ? (S[i] / S[i - 1] - 1) * 100 : 0;
      down = Math.max(0, down - r - K); up = Math.max(0, up + r - K);
      if (isIn && down > H) { isIn = false; down = 0; up = 0; }
      else if (!isIn && up > H) { isIn = true; down = 0; up = 0; }
      inAt[i] = isIn ? 1 : 0; sumAt[i] = isIn ? -down : up; lvlAt[i] = isIn ? -H : H;
    }
    const readingAt = (i) => sumAt[i], levelAt = (i) => lvlAt[i];`,
  tip: '"Hold " + FUND_NAME + " until the running shortfall of " + SIG_NAME + "\'s daily returns below " + K + "% a day passes " + H + "%.\\nThen hold " + OUT_NAME + " until the mirror sum above " + K + "% a day passes " + H + "%."',
  inNote: '"no downside alarm yet"', outNote: '"out since a downside alarm; back on an upside one"',
});

// ===== #115-#119 "Bare test - …": rules this library's own studies found that had no bare form (the user, 29 November
// 2026: "add expiry date, strong friday, steady climb, down-trend late week, first trading day, add option dropdowns
// where applicable and possible ... these newly added ones call them bare test and then name"). Each starts at the rule
// as its study found it, every part a setting. A trade of one session switches at one close by default (a switch over
// two days would buy after the session it is for), the setting kept. The calendar: a close's next session is the next
// row's date (the exchange calendar is known ahead); after the data's last row it is the next weekday, so a holiday
// there is not known.
const BT_CALENDAR_SNIPPET = `${DAY_NUMBER_SNIPPET}
    const weekdayOf = (iso) => ((dayNumber(iso) + 4) % 7 + 7) % 7;   // Sunday 0
    // Session s: a row's date, or past the last row the weekdays after it.
    const sessionDate = (s) => { if (s < dates.length) return dates[s]; const d = new Date(dates[dates.length - 1] + "T12:00:00Z");
      for (let k = dates.length - 1; k < s; k++) do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10); };
    const nextDateOf = (i) => sessionDate(i + 1);`;
const BT_WEEKDAYS = [{ value: 1, label: "Monday" }, { value: 2, label: "Tuesday" }, { value: 3, label: "Wednesday" }, { value: 4, label: "Thursday" }, { value: 5, label: "Friday" }];
const BT_SESSIONS = btSteps(1, 10, 1).map(v => ({ value: v, label: v === 1 ? "1 session" : v + " sessions" }));
const btLevelChoices = (values, unit = "") => values.map(v => ({ value: v, label: v + unit }));

// #115 Expiry day (the calendar study and the hidden-strategy search of 11 November 2026): TQQQ, and SQQQ for the monthly
// options expiry session, the third Friday (the Thursday before when that Friday is a holiday), in weeks that were weak
// going in (TQQQ's 2-day RSI under 50 at the close before). With the Thursday of expiry week as well, the RSI is read
// at the close before the Thursday and kept for the Friday.
CODE[115] = bareReading({
  name: BT + "Expiry day",
  params: [btFundParam("Hold {}"),
    btChoice("span", "Sessions out", "Monthly options expire on the third Friday, or the Thursday before when that Friday is a holiday.\nThe expiry day alone, or the Thursday and Friday of that week.", "except on {}", 1,
      [{ value: 1, label: "the expiry day" }, { value: 2, label: "the Thursday and Friday of expiry week" }]),
    btSignalParam("when {}'s", "tqqq", BT_FUND_OPTIONS),
    btNum("rsiDays", "RSI over (days)", "How many closes the RSI covers.", "RSI over {} days", 2, btSteps(2, 20, 1)),
    btChoice("rsiUnder", "RSI under", "Expiry days are sat out only when the RSI at the close before is under this.\nAny level: every month.", "at the close before is under {}.", 50,
      [{ value: 999, label: "any level" }].concat(btLevelChoices(btSteps(10, 95, 5))))],
  park: btParkOut("sqqq"), splitDefault: false,
  unit: "num", decimals: 0, icon: "calendar",
  panel: '"Expiry day, RSI of " + SIG_NAME', readLabel: 'SIG_NAME + " RSI(" + RD + ")"', levelLabel: 'ANY ? null : "RSI level"',
  column: ["RSI", "The signal fund's RSI at the close."], levelColumn: ["RSI level", "The RSI the expiry days must be under to be sat out."],
  setup: `${WILDER_RSI_SNIPPET}
${BT_CALENDAR_SNIPPET}
    const RD = Math.max(2, Math.round(+p.rsiDays) || 2), LEVEL = +p.rsiUnder, ANY = LEVEL >= 999, SPAN = +p.span;
    if (SPAN !== 1 && SPAN !== 2) throw new Error("Sessions out: no such choice, " + p.span);
    if (!(LEVEL > 0)) throw new Error("RSI under: no such choice, " + p.rsiUnder);
    const rsi = wilderRsi(S, RD, p.endIdx);
    const isThirdFriday = (iso) => weekdayOf(iso) === 5 && +iso.slice(8) >= 15 && +iso.slice(8) <= 21;
    // Session s (a row, or the one after the last row): its date, and whether it is the expiry session.
    const dateAt = sessionDate;
    const expiryAt = (s) => { const iso = dateAt(s); if (isThirdFriday(iso)) return true;
      return s + 1 < dates.length && weekdayOf(iso) === 4 && +iso.slice(8) >= 14 && +iso.slice(8) <= 20 && !isThirdFriday(dates[s + 1]) && dates[s + 1].slice(0, 7) === iso.slice(0, 7) && +dates[s + 1].slice(8) > 21; };
    // The Thursday of expiry week whose next session is the expiry Friday.
    const thursdayBeforeAt = (s) => weekdayOf(dateAt(s)) === 4 && isThirdFriday(dateAt(s + 1));
    const weakAt = (i) => ANY || (rsi[i] === rsi[i] && rsi[i] < LEVEL);
    const readingAt = (i) => (rsi[i] === rsi[i] ? rsi[i] : null);
    const levelAt = (i) => (ANY ? null : LEVEL);
    const inAt = new Uint8Array(p.endIdx + 1).fill(1);
    for (let i = 0; i <= p.endIdx; i++) {
      const s = i + 1;
      if (SPAN === 2 && thursdayBeforeAt(s)) inAt[i] = weakAt(i) ? 0 : 1;
      else if (expiryAt(s)) inAt[i] = SPAN === 2 && i > 0 && thursdayBeforeAt(i) ? inAt[i - 1] : (weakAt(i) ? 0 : 1);
    }`,
  tip: '"Hold " + FUND_NAME + ", and " + OUT_NAME + " on " + (SPAN === 2 ? "the Thursday and Friday of" : "") + " monthly options expiry" + (ANY ? "" : " when " + SIG_NAME + "\'s RSI(" + RD + ") at the close before is under " + LEVEL) + ".\\nExpiry: the third Friday, or the Thursday before when that Friday is a holiday."',
  inNote: '"no expiry session next" + (ANY ? "" : ", or the RSI is not under " + LEVEL)', outNote: '"expiry next" + (ANY ? "" : ", RSI under " + LEVEL)',
});

// #116 Strong Friday (the hidden-strategy search, 11 November 2026): cash, and TQQQ for one session after a Friday
// close above Thursday's high, held to Monday's close.
CODE[116] = bareReading({
  name: BT + "Strong Friday",
  params: [btFundParam("Hold {}"),
    btChoice("hold", "For", "How many sessions the fund is held after the close that buys.", "for {}", 1, BT_SESSIONS),
    btSignalParam("after {}", "tqqq", bareFundOptions(BT_HL_FUNDS)),
    btChoice("day", "Closes on a", "The weekday whose close can buy.", "closes on a {}", 5, BT_WEEKDAYS),
    btChoice("compare", "Over the day before's", "High: the close must clear the day before's high, a strong close.\nClose: any up close.", "over the day before's {}.", "high",
      [{ value: "high", label: "high" }, { value: "close", label: "close" }])],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"', splitDefault: false,
  unit: "%", icon: "trending-up",
  panel: '"Strong " + DAY_NAME + ", " + SIG_NAME', readLabel: 'SIG_NAME + " " + DAY_NAME + " close over the day before\'s " + (BY_HIGH ? "high" : "close")', levelLabel: '"Level"',
  column: ["Over", "On the weekday set: the signal's close over the day before's high (or close), in percent."], levelColumn: ["Level", "Above 0 buys."],
  setup: `    const HOLD = Math.max(1, Math.round(+p.hold) || 1), DAY = Math.round(+p.day), BY_HIGH = p.compare !== "close";
    const DAY_NAME = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][DAY];
    if (!DAY_NAME) throw new Error("Closes on a: no such choice, " + p.day);
    const HIGH = data[SIG + "High"];
    if (BY_HIGH && !HIGH) throw new Error("No daily highs for " + SIG_NAME + " (data." + SIG + "High)");
${DAY_NUMBER_SNIPPET}
    const readingAt = (i) => { if (i < 1 || ((dayNumber(dates[i]) + 4) % 7 + 7) % 7 !== DAY) return null; const ref = BY_HIGH ? HIGH[i - 1] : S[i - 1]; return S[i] > 0 && ref > 0 ? (S[i] / ref - 1) * 100 : null; };
    const levelAt = (i) => 0;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < HOLD && i - k >= 0; k++) { const r = readingAt(i - k); if (r !== null && r > 0) { inAt[i] = 1; break; } }`,
  tip: '"Hold " + FUND_NAME + " for " + HOLD + (HOLD === 1 ? " session" : " sessions") + " after " + SIG_NAME + " closes a " + DAY_NAME + " over the day before\'s " + (BY_HIGH ? "high" : "close") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"a strong " + DAY_NAME + " close within the last " + HOLD + (HOLD === 1 ? " session" : " sessions")', outNote: '"no strong " + DAY_NAME + " close to act on"',
});

// #117 Steady climb (the hidden-strategy search, 11 November 2026): cash, and TQQQ for one session after TQQQ rose 3% to 8%
// over 5 days with its 2-day RSI between 85 and 95.
CODE[117] = bareReading({
  name: BT + "Steady climb",
  params: [btFundParam("Hold {}"),
    btChoice("hold", "For", "How many sessions the fund is held after the close that buys.", "for {}", 1, BT_SESSIONS),
    btSignalParam("after {}", "tqqq", BT_FUND_OPTIONS),
    btNum("days", "Rise over (days)", "How many trading days the rise covers.", "rose over {} days", 5, btSteps(2, 20, 1)),
    btNum("riseMin", "Rise from (%)", "The smallest rise that buys.", "by {}", 3, btSteps(-5, 20, 0.5), "%"),
    btChoice("riseMax", "Rise up to", "The largest rise that buys. A rise beyond it is a spike, not a climb.", "to {}", 8, [{ value: 999, label: "no limit" }].concat(btLevelChoices(btSteps(1, 30, 0.5), "%"))),
    btNum("rsiDays", "RSI over (days)", "How many closes the RSI covers.", "with its RSI over {} days", 2, btSteps(2, 20, 1)),
    btNum("rsiMin", "RSI from", "The lowest RSI that buys.", "from {}", 85, btSteps(0, 99, 1)),
    btNum("rsiMax", "RSI up to", "The highest RSI that buys.", "to {}.", 95, btSteps(1, 100, 1))],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"', splitDefault: false,
  unit: "%", icon: "trending-up",
  panel: '"Steady climb, " + SIG_NAME', readLabel: 'SIG_NAME + " " + N + "-day rise"', levelLabel: '"Rise from"',
  column: ["Rise", "The signal fund's rise over the days set, in percent."], levelColumn: ["Rise from", "The smallest rise that buys."],
  lines: '[{ key: "rsi", label: SIG_NAME + " RSI(" + RD + ")", unit: "num", group: SIG_NAME + " RSI(" + RD + ")" }]',
  row: '          rsi: rsi[i] === rsi[i] ? rsi[i] : null,',
  setup: `${WILDER_RSI_SNIPPET}
${BT_RETURN_SNIPPET}
    const HOLD = Math.max(1, Math.round(+p.hold) || 1), N = Math.max(1, Math.round(+p.days) || 5), RD = Math.max(2, Math.round(+p.rsiDays) || 2);
    const LO = +p.riseMin, HI = +p.riseMax, RLO = +p.rsiMin, RHI = +p.rsiMax;
    if (!(HI > LO)) throw new Error("Steady climb: the rise up to (" + HI + "%) must be above the rise from (" + LO + "%)");
    if (!(RHI > RLO)) throw new Error("Steady climb: the RSI up to (" + RHI + ") must be above the RSI from (" + RLO + ")");
    const rsi = wilderRsi(S, RD, p.endIdx);
    const readingAt = (i) => retPct(S, i, N);
    const levelAt = (i) => LO;
    const climbAt = (i) => { const r = readingAt(i); return r !== null && r >= LO && r <= HI && rsi[i] === rsi[i] && rsi[i] >= RLO && rsi[i] <= RHI; };
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < HOLD && i - k >= 0; k++) if (climbAt(i - k)) { inAt[i] = 1; break; }`,
  tip: '"Hold " + FUND_NAME + " for " + HOLD + (HOLD === 1 ? " session" : " sessions") + " after " + SIG_NAME + " rose " + LO + "% to " + (HI >= 999 ? "any amount" : HI + "%") + " over " + N + " days with its RSI(" + RD + ") between " + RLO + " and " + RHI + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"a steady climb within the last " + HOLD + (HOLD === 1 ? " session" : " sessions")', outNote: '"no steady climb to act on"',
});

// #118 Down-trend late week (the weekday study of 23 November 2026): TQQQ, and cash for Thursday and Friday sessions when
// TQQQ closed under its 50-day average the close before.
// The signal's line over W closes, its median or its average (MEDIAN), for every row to the Exit: NaN until W closes exist.
// Needs W, MEDIAN, S and rollingMedian in scope (#118, #145).
const BT_LINE_SNIPPET = `    const line = new Float64Array(p.endIdx + 1).fill(NaN);
    if (MEDIAN) line.set(keptSeries("median", S, W + "|0|" + p.endIdx, () => rollingMedian(S, W, 0, p.endIdx)));
    else { let sum = 0, n = 0; for (let i = 0; i <= p.endIdx; i++) { if (S[i] > 0) { sum += S[i]; n++; } if (i - W >= 0 && S[i - W] > 0) { sum -= S[i - W]; n--; } if (i >= W - 1 && n === W) line[i] = sum / W; } }`;
const BT_LINE_STATS = [{ value: "mean", label: "average" }, { value: "median", label: "median" }];
const BT_SESSION_SETS = [["45", "Thursday and Friday"], ["4", "Thursday"], ["5", "Friday"], ["345", "Wednesday to Friday"], ["451", "Thursday to Monday"], ["51", "Friday and Monday"],
  ["1", "Monday"], ["2", "Tuesday"], ["3", "Wednesday"], ["12345", "every weekday"]].map(([value, label]) => ({ value, label }));
CODE[118] = bareReading({
  name: BT + "Down-trend late week",
  params: [btFundParam("Hold {}"),
    btChoice("sessions", "Out on", "The weekday sessions sat out in a down trend.", "except on {}", "45", BT_SESSION_SETS),
    btSignalParam("when {}", "tqqq", BT_FUND_OPTIONS),
    btNum("days", "Line over (days)", "How many closes the line covers.", "closed under its {}-day", 50, BT_DAYS),
    btChoice("stat", "Line", "The line the close is read against.", "{} the close before.", "mean", BT_LINE_STATS)],
  park: btParkOut("cash"), splitDefault: false,
  unit: "%", icon: "trending-down",
  panel: '"Down trend, " + SIG_NAME + " vs its " + W + "-day " + STAT_NAME', readLabel: 'SIG_NAME + " vs its " + W + "-day " + STAT_NAME', levelLabel: '"Level"',
  column: ["Vs line", "The signal fund's close against its line, in percent. Under 0 is a down trend."], levelColumn: ["Level", "Under 0, the chosen weekdays are sat out."],
  setup: `${bareFn(rollingMedian)}
${BT_CALENDAR_SNIPPET}
    const W = Math.max(2, Math.round(+p.days) || 50), MEDIAN = p.stat === "median", STAT_NAME = MEDIAN ? "median" : "average";
    const SET = String(p.sessions).split("").map(Number);
    if (!SET.length || SET.some(d => !(d >= 1 && d <= 5))) throw new Error("Out on: no such choice, " + p.sessions);
${BT_LINE_SNIPPET}
    const readingAt = (i) => (line[i] > 0 && S[i] > 0 ? (S[i] / line[i] - 1) * 100 : null);
    const levelAt = (i) => 0;
    const inAt = new Uint8Array(p.endIdx + 1).fill(1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); if (r !== null && r < 0 && SET.includes(weekdayOf(nextDateOf(i)))) inAt[i] = 0; }`,
  tip: '"Hold " + FUND_NAME + ", and " + OUT_NAME + " for the chosen weekday sessions when " + SIG_NAME + " closed under its " + W + "-day " + STAT_NAME + " the close before."',
  inNote: '"no down-trend session next"', outNote: '"a down trend, and the next session is one sat out"',
});

// #119 First trading day (the calendar study, 11 November 2026): cash, and TQQQ for the first session of each month.
// The start day can count from the month's end (the last day, the 2nd to last ...), a turn-of-the-month window; a session's
// place from the month's end counts the rows after it, and after the data's last row the month's remaining weekdays.
// A session's place in its month, as source after BT_CALENDAR_SNIPPET (#119, #145).
const BT_MONTH_PLACE_SNIPPET = `    // A session's place in its month from the start (1 = first) and from the end (-1 = last), for every row and the
    // session after the last; past that the month's remaining weekdays stand in for its sessions.
    const M = dates.length, fromStart = new Int32Array(M + 1), fromEnd = new Int32Array(M + 1);
    for (let s = 0; s <= M; s++) fromStart[s] = s > 0 && sessionDate(s - 1).slice(0, 7) === sessionDate(s).slice(0, 7) ? fromStart[s - 1] + 1 : 1;
    const weekdaysLeftAfter = (iso) => { const d = new Date(iso + "T12:00:00Z"), m = d.getUTCMonth(); let k = 0; for (;;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCMonth() !== m) return k; if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) k++; } };
    for (let s = M; s >= 0; s--) { const iso = sessionDate(s);
      fromEnd[s] = s < M && sessionDate(s + 1).slice(0, 7) === iso.slice(0, 7) ? fromEnd[s + 1] - 1 : (s < M ? -1 : -1 - weekdaysLeftAfter(iso)); }`;
const BT_MONTH_DAYS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map(v => ({ value: v, label: v === -1 ? "last" : v < 0 ? ["", "", "2nd", "3rd", "4th", "5th"][-v] + " to last" : ["", "1st", "2nd", "3rd", "4th", "5th"][v] }));
CODE[119] = bareReading({
  name: BT + "First trading day",
  params: [btFundParam("Hold {}"),
    btChoice("len", "For", "How many sessions the fund is held from the start day.", "for {}", 1, BT_SESSIONS),
    btChoice("start", "From the", "The month's trading day the hold starts on. Counted from the month's end, it starts in the month before.", "from the {} trading day of each month.", 1, BT_MONTH_DAYS)],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"', splitDefault: false,
  unit: "num", decimals: 0, icon: "calendar",
  panel: '"Trading day of the month"', readLabel: '"Next session\'s trading day of the month"',
  column: ["Day of month", "The next session's trading day in its month: 1 is the first."],
  setup: `${BT_CALENDAR_SNIPPET}
    const LEN = Math.max(1, Math.round(+p.len) || 1), START = Math.round(+p.start);
    if (!(START >= 1 && START <= 5) && !(START <= -1 && START >= -5)) throw new Error("From the: no such choice, " + p.start);
    const START_NAME = ${JSON.stringify(Object.fromEntries(BT_MONTH_DAYS.map(o => [o.value, o.label])))}[START];
${BT_MONTH_PLACE_SNIPPET}
    const startsAt = (s) => (START > 0 ? fromStart[s] === START : fromEnd[s] === START);
    const readingAt = (i) => fromStart[i + 1];
    const levelAt = (i) => null;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < LEN && i + 1 - k >= 0; k++) if (startsAt(i + 1 - k)) { inAt[i] = 1; break; }`,
  tip: '"Hold " + FUND_NAME + " for " + LEN + (LEN === 1 ? " session" : " sessions") + " from the " + START_NAME + " trading day of each month.\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"the next session is in the month\'s window"', outNote: '"the next session is outside the month\'s window"',
});

// #120 and #121: the two of the bare search of 29 November 2026 (the user, the same message: "and try to find more bare
// strategies please") that beat random timing with the same days in TQQQ in both halves of 2010-2025.
// #120 Bollinger dip-buy: cash, and TQQQ from a QQQ close under its 10-day lower band (2 deviations under the 10-day
// average) until a close back over the average.
const BT_BAND_EXITS = [{ value: "middle", label: "the middle line" }, { value: "upper", label: "the upper band" }];
CODE[120] = bareReading({
  name: BT + "Bollinger dip-buy",
  params: [btFundParam("Hold {}"),
    btSignalParam("from a close of {}", "qqq", BT_FUND_OPTIONS),
    btNum("deviations", "Under the band by (deviations)", "How many standard deviations under its average the close must be: the lower band.", "more than {} deviations", 2, btSteps(0.5, 4, 0.25)),
    btNum("window", "Band over (days)", "How many closes the average and the deviation cover.", "under its {}-day average", 10, BT_DAYS),
    btChoice("exit", "Until a close over", "The middle line: the average. The upper band: as far over it as the lower band is under.", "until a close over {}.", "middle", BT_BAND_EXITS)],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "num", decimals: 2, icon: "trending-up",
  panel: '"Bollinger band of " + SIG_NAME', readLabel: 'SIG_NAME + " deviations from its " + W + "-day average"', levelLabel: '"Lower band"',
  column: ["Deviations", "The signal's close against its average, in standard deviations: −2 is the usual lower band."], levelColumn: ["Lower band", "The deviations a close must be under to buy."],
  lines: '[{ key: "exitLevel", label: EXIT_UPPER ? "Upper band" : "Middle line", unit: "num" }]',
  row: '          exitLevel: EXIT_UPPER ? K : 0,',
  setup: `    const W = Math.max(2, Math.round(+p.window) || 10), K = +p.deviations, EXIT_UPPER = p.exit === "upper";
    if (!(K > 0)) throw new Error("Under the band by: no such choice, " + p.deviations);
    if (p.exit !== "middle" && p.exit !== "upper") throw new Error("Until a close over: no such choice, " + p.exit);
    // The close's distance from its W-day average in W-day standard deviations (the population deviation, as the bands use).
    const z = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = W - 1; i <= p.endIdx; i++) { let s = 0, s2 = 0, ok = true; for (let k = 0; k < W; k++) { const v = S[i - k]; if (!(v > 0)) { ok = false; break; } s += v; s2 += v * v; }
      if (!ok) continue; const mean = s / W, sd = Math.sqrt(Math.max(0, s2 / W - mean * mean)); if (sd > 0) z[i] = (S[i] - mean) / sd; }
    const readingAt = (i) => (z[i] === z[i] ? z[i] : null);
    const levelAt = (i) => -K;
    const inAt = new Uint8Array(p.endIdx + 1);
    let holding = false;
    for (let i = 0; i <= p.endIdx; i++) { const v = z[i]; if (v === v) { if (!holding && v < -K) holding = true; else if (holding && v > (EXIT_UPPER ? K : 0)) holding = false; } inAt[i] = holding ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " from a close of " + SIG_NAME + " more than " + K + " deviations under its " + W + "-day average until a close over " + (EXIT_UPPER ? "the upper band" : "the average") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"in since a close under the lower band"', outNote: '"no close under the lower band to act on"',
});

// #121 Weekly reversal: cash, and TQQQ for the week after a week QQQ ended down (its last close under the week before's).
// A month in place of the week, or the week after an up week, are settings.
const BT_PERIODS = [{ value: "week", label: "week" }, { value: "month", label: "month" }];
CODE[121] = bareReading({
  name: BT + "Weekly reversal",
  params: [btFundParam("Hold {}"),
    btChoice("period", "For the next", "The fund is held for the next week (or month) after one that ended the way set.", "for the next {}", "week", BT_PERIODS),
    btSignalParam("after one where {}", "qqq", BT_FUND_OPTIONS),
    btChoice("direction", "Ended", "Down: buys after a fall, a reversal. Up: buys after a rise, a continuation.", "ended {}", "down", [{ value: "down", label: "down" }, { value: "up", label: "up" }]),
    btNum("by", "By more than (%)", "How far the period's last close must be under (or over) the last close of the period before.", "by more than {}.", 0, btSweep(btSteps(0, 15, 0.5), [9.2]), "%")],   // 9.2: the user's pick of 3 December 2026, between the steps
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "%", icon: "rotate-ccw",
  panel: '"The " + PERIOD + " of " + SIG_NAME', readLabel: 'SIG_NAME + " over the last " + PERIOD', levelLabel: '"Level"',
  column: ["Period", "The signal's return over the last full week (or month), in percent: its last close against the last close of the one before."], levelColumn: ["Level", "The return a period must end beyond to buy."],
  setup: `${BT_CALENDAR_SNIPPET}
    const MONTH = p.period === "month", PERIOD = MONTH ? "month" : "week", DOWN = p.direction !== "up", BY = +p.by;
    if (p.period !== "week" && p.period !== "month") throw new Error("For the next: no such choice, " + p.period);
    if (p.direction !== "down" && p.direction !== "up") throw new Error("Ended: no such choice, " + p.direction);
    // A row is its period's last when the next session is in another week (Monday to Friday) or month.
    const weekOf = (iso) => Math.floor((dayNumber(iso) + 3) / 7);
    const lastAt = (i) => (MONTH ? nextDateOf(i).slice(0, 7) !== dates[i].slice(0, 7) : weekOf(nextDateOf(i)) !== weekOf(dates[i]));
    const ret = new Float64Array(p.endIdx + 1).fill(NaN), inAt = new Uint8Array(p.endIdx + 1);
    let prevEnd = -1, state = 0, lastRet = NaN;
    for (let i = 0; i <= p.endIdx; i++) {
      if (lastAt(i)) { if (prevEnd >= 0 && S[i] > 0 && S[prevEnd] > 0) { lastRet = (S[i] / S[prevEnd] - 1) * 100; state = (DOWN ? lastRet < -BY : lastRet > BY) ? 1 : 0; } prevEnd = i; }
      ret[i] = lastRet; inAt[i] = state;
    }
    const readingAt = (i) => (ret[i] === ret[i] ? ret[i] : null);
    const levelAt = (i) => (DOWN ? -BY : BY);`,
  tip: '"Hold " + FUND_NAME + " for the " + PERIOD + " after a " + PERIOD + " where " + SIG_NAME + " ended " + (DOWN ? "down" : "up") + " by more than " + BY + "%.\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"the last " + PERIOD + " ended " + (DOWN ? "down" : "up")', outNote: '"the last " + PERIOD + " did not end " + (DOWN ? "down" : "up") + " enough"',
});
// #122-#124: rules found on the web (the user, 29 November 2026: "can you try to find more bare strategies? surf the web and
// really try to find them") that beat random timing with the same days in TQQQ on 2010-2025 and in both its halves, each
// at the rule as published, and the three of the five the user chose ("let's include these three, don't forget to add
// bare-test to them"; Double 7s and Rising short rate left out). The dip-buys read a fund's daily highs and lows (TQQQ, QQQ or SPY).
const BT_DIP_EXITS = [{ value: "high", label: "the day before's high" }, { value: "close", label: "the day before's close" }];
// The state machine of a dip-buy: in from a close the entry allows until a close the exit allows.
const BT_DIP_MACHINE = `    const inAt = new Uint8Array(p.endIdx + 1);
    let holding = false;
    for (let i = 0; i <= p.endIdx; i++) { if (!holding && entryAt(i)) holding = true; else if (holding && exitAt(i)) holding = false; inAt[i] = holding ? 1 : 0; }`;
const BT_HL_SETUP = `    const HIGH = data[SIG + "High"], LOW = data[SIG + "Low"];
    if (!HIGH || !LOW) throw new Error("No daily highs and lows for " + SIG_NAME + " (data." + SIG + "High, data." + SIG + "Low)");
    const hasBar = (i) => i >= 0 && HIGH[i] > 0 && LOW[i] > 0 && S[i] > 0;
    const ibsAt = (i) => (hasBar(i) && HIGH[i] > LOW[i] ? (S[i] - LOW[i]) / (HIGH[i] - LOW[i]) : null);`;
const BT_DIP_EXIT_SETUP = `    if (p.exit !== "high" && p.exit !== "close") throw new Error("Until a close over: no such choice, " + p.exit);
    const EXIT_HIGH = p.exit === "high";
    const overYesterday = (i) => i > 0 && S[i] > 0 && (EXIT_HIGH ? HIGH[i - 1] > 0 && S[i] > HIGH[i - 1] : S[i - 1] > 0 && S[i] > S[i - 1]);`;

// #122 IBS and RSI dip (Quantified Strategies, "Nasdaq (QQQ) Mean Reversion"): cash, and TQQQ from a QQQ close in the bottom
// quarter of its day's range (IBS under 0.25) with its 5-day RSI under 25, until a close over the day before's high.
CODE[122] = bareReading({
  name: BT + "IBS and RSI dip",
  params: [btFundParam("Hold {}"),
    btSignalParam("from a close of {}", "qqq", bareFundOptions(BT_HL_FUNDS)),
    btNum("ibsUnder", "IBS under", "Where the close sits in the day's range: 0 at the low, 1 at the high.", "in the bottom {} of its day's range", 0.25, btSteps(0.05, 0.6, 0.05)),
    btNum("rsiDays", "RSI over (days)", "How many closes the RSI covers.", "with its RSI over {} days", 5, btSteps(2, 20, 1)),
    btNum("rsiUnder", "RSI under", "The RSI the close must be under.", "under {}", 25, btSteps(5, 50, 1)),
    btChoice("exit", "Until a close over", "The day before's high: the textbook exit. Its close: an earlier one.", "until a close over {}.", "high", BT_DIP_EXITS)],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "num", decimals: 2, icon: "trending-up",
  panel: '"IBS of " + SIG_NAME', readLabel: 'SIG_NAME + " IBS"', levelLabel: '"IBS level"',
  column: ["IBS", "Where the close sits in the day's range: 0 at the low, 1 at the high."], levelColumn: ["IBS level", "The IBS a close must be under to buy."],
  lines: '[{ key: "rsi", label: SIG_NAME + " RSI(" + RD + ")", unit: "num", group: SIG_NAME + " RSI(" + RD + ")" }]',
  row: '          rsi: rsi[i] === rsi[i] ? rsi[i] : null,',
  setup: `${WILDER_RSI_SNIPPET}
${BT_HL_SETUP}
${BT_DIP_EXIT_SETUP}
    const IBS = +p.ibsUnder, RD = Math.max(2, Math.round(+p.rsiDays) || 5), RU = +p.rsiUnder;
    const rsi = wilderRsi(S, RD, p.endIdx);
    const readingAt = (i) => ibsAt(i);
    const levelAt = (i) => IBS;
    const entryAt = (i) => { const b = ibsAt(i); return b !== null && b < IBS && rsi[i] === rsi[i] && rsi[i] < RU; };
    const exitAt = overYesterday;
${BT_DIP_MACHINE}`,
  tip: '"Hold " + FUND_NAME + " from a close of " + SIG_NAME + " in the bottom " + IBS + " of its day\'s range with its RSI(" + RD + ") under " + RU + ", until a close over the day before\'s " + (EXIT_HIGH ? "high" : "close") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"in since a close low in its range with a low RSI"', outNote: '"no low close with a low RSI to act on"',
});

// #123 Williams %R dip (Quantified Strategies, "Williams %R strategy, 2 rules"): cash, and TQQQ from a close with QQQ's 5-day
// %R under -90 until a close over the day before's high or a %R over -30.
CODE[123] = bareReading({
  name: BT + "Williams %R dip",
  // The sentence (the user, 12 December 2026, of "Hold TQQQ from a close of SPY with its Williams %R over 6 days under -79
  // until a %R over -80 or a close over the day before's high: Yes": "what the fuck is this text"): what buys, then what
  // sells, the signal fund the subject of both; the %R's meaning with an example in the tip beside its name.
  params: [btFundParam("Buy {}"),
    btSignalParam("when {} closes", "qqq", bareFundOptions(BT_HL_FUNDS)),
    btNum("days", "%R days", "Williams %R: where the close sits between these days' lowest low and highest high.\n-100 at the low, 0 at the high.\nExample: low $90, high $100, close $92: -80.", "with its {}-day Williams %R", 5, btSteps(2, 30, 1)),
    btNum("buyUnder", "Buy under", "A close with the %R under this buys.", "under {}.", -90, btSteps(-99, -50, 1)),
    btNum("sellOver", "Sell over", "A close with the %R over this sells.", "Sell when its %R is over {},", -30, btSteps(-80, -5, 5)),
    btBool("sellOnHigh", "Sell on a close over the day before's high", "Yes: such a close sells too.", "or when it closes over the day before's high: {}.", true)],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "num", decimals: 0, icon: "trending-up",
  panel: '"Williams %R of " + SIG_NAME', readLabel: 'SIG_NAME + " %R(" + N + ")"', levelLabel: '"Buy under"',
  column: ["%R", "Williams %R: -100 is a close at the period's low, 0 at its high."], levelColumn: ["Buy under", "The %R a close must be under to buy."],
  lines: '[{ key: "sellLevel", label: "Sell over", unit: "num" }]',
  row: '          sellLevel: SELL,',
  setup: `${BT_HL_SETUP}
    const N = Math.max(1, Math.round(+p.days) || 5), BUY = +p.buyUnder, SELL = +p.sellOver, ON_HIGH = p.sellOnHigh === true;
    const wr = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = N - 1; i <= p.endIdx; i++) { let hh = -Infinity, ll = Infinity, ok = true; for (let k = 0; k < N; k++) { if (!hasBar(i - k)) { ok = false; break; } hh = Math.max(hh, HIGH[i - k]); ll = Math.min(ll, LOW[i - k]); }
      if (ok && hh > ll) wr[i] = (hh - S[i]) / (hh - ll) * -100; }
    const readingAt = (i) => (wr[i] === wr[i] ? wr[i] : null);
    const levelAt = (i) => BUY;
    const entryAt = (i) => wr[i] === wr[i] && wr[i] < BUY;
    const exitAt = (i) => (wr[i] === wr[i] && wr[i] > SELL) || (ON_HIGH && i > 0 && HIGH[i - 1] > 0 && S[i] > HIGH[i - 1]);
${BT_DIP_MACHINE}`,
  tip: '"Buy " + FUND_NAME + " when " + SIG_NAME + " closes with its " + N + "-day Williams %R under " + BUY + ".\\nSell when its %R is over " + SELL + (ON_HIGH ? ", or when it closes over the day before\'s high" : "") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"in since a %R under " + BUY', outNote: '"no %R under " + BUY + " to act on"',
});

// #124 Rubber band (Quantified Strategies' "Rubber Band" mean reversion; its published rules are behind a paywall, so this
// is the rule as its free articles describe it): cash, and TQQQ from a QQQ close 2.5 average day ranges (of the last 25
// days) under its 10-day high, in the bottom 0.3 of its day's range, until a close over the day before's high.
CODE[124] = bareReading({
  name: BT + "Rubber band",
  params: [btFundParam("Hold {}"),
    btSignalParam("from a close of {}", "qqq", bareFundOptions(BT_HL_FUNDS)),
    btNum("multiple", "Ranges under the high", "How many average day ranges under the recent high the close must be.", "more than {} average day ranges", 2.5, btSteps(0.5, 5, 0.25)),
    btNum("rangeDays", "Range over (days)", "How many days the average high-to-low range covers.", "of the last {} days", 25, btSteps(5, 60, 1)),
    btNum("highDays", "Under the high of (days)", "How many days back the high is taken from.", "under its {}-day high", 10, btSteps(3, 30, 1)),
    btChoice("ibsUnder", "IBS under", "Where the close sits in the day's range: 0 at the low, 1 at the high.\nAny: no such condition.", "in the bottom {} of its day's range", 0.3,
      [{ value: 1.01, label: "any part" }].concat(btSteps(0.05, 0.6, 0.05).map(v => ({ value: v, label: String(v) })))),
    btChoice("exit", "Until a close over", "The day before's high: the textbook exit. Its close: an earlier one.", "until a close over {}.", "high", BT_DIP_EXITS)],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "num", decimals: 2, icon: "trending-up",
  panel: '"Rubber band, " + SIG_NAME', readLabel: 'SIG_NAME + " ranges under its " + HD + "-day high"', levelLabel: '"Buy at"',
  column: ["Ranges under", "How many average day ranges the close is under the recent high."], levelColumn: ["Buy at", "The ranges under the high that buy."],
  setup: `${BT_HL_SETUP}
${BT_DIP_EXIT_SETUP}
    const M = +p.multiple, RN = Math.max(1, Math.round(+p.rangeDays) || 25), HD = Math.max(1, Math.round(+p.highDays) || 10), IBS = +p.ibsUnder;
    const under = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = Math.max(RN, HD) - 1; i <= p.endIdx; i++) { let rs = 0, hh = -Infinity, ok = true;
      for (let k = 0; k < RN; k++) { if (!hasBar(i - k)) { ok = false; break; } rs += HIGH[i - k] - LOW[i - k]; }
      for (let k = 0; ok && k < HD; k++) { if (!hasBar(i - k)) { ok = false; break; } hh = Math.max(hh, HIGH[i - k]); }
      if (ok && rs > 0) under[i] = (hh - S[i]) / (rs / RN); }
    const readingAt = (i) => (under[i] === under[i] ? under[i] : null);
    const levelAt = (i) => M;
    const entryAt = (i) => { const b = ibsAt(i); return under[i] === under[i] && under[i] > M && b !== null && b < IBS; };
    const exitAt = overYesterday;
${BT_DIP_MACHINE}`,
  tip: '"Hold " + FUND_NAME + " from a close of " + SIG_NAME + " more than " + M + " average day ranges (of the last " + RN + " days) under its " + HD + "-day high" + (IBS > 1 ? "" : ", in the bottom " + IBS + " of its day\'s range") + ", until a close over the day before\'s " + (EXIT_HIGH ? "high" : "close") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"in since a stretched close under the high"', outNote: '"no stretched close under the high to act on"',
});


// #125 and #126: two near misses of the bare search of 29 November 2026 (the user, that night: "let's add these two, add as
// test"), each at the rule as the search found it.
// #125 Pullback in an up trend: cash, and TQQQ for 5 sessions after QQQ closes under its lowest close of the 3 before it
// while over its 200-day average.
CODE[125] = bareReading({
  name: BT + "Pullback in an up trend",
  params: [btFundParam("Hold {}"),
    btChoice("hold", "For", "How many sessions the fund is held after the close that buys. Another pullback in that time extends it.", "for {}", 5, BT_SESSIONS),
    btSignalParam("after {}", "qqq", BT_FUND_OPTIONS),
    btNum("lowDays", "Under its lowest close of (days)", "The close must be under the lowest of this many closes before it.", "closes under its lowest close of the {} before it", 3, btSteps(1, 20, 1)),
    btChoice("trendDays", "While over its average of (days)", "The trend filter: the close must be over this average to buy. Off: no filter.", "while over its {}-day average.", 200,
      [{ value: 0, label: "off" }].concat(btSteps(50, 300, 10).map(v => ({ value: v, label: String(v) }))))],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"',
  unit: "%", icon: "trending-up",
  panel: '"Pullback, " + SIG_NAME', readLabel: 'SIG_NAME + " vs its lowest close of the " + N + " before"', levelLabel: '"Level"',
  column: ["Vs low", "The close against the lowest close of the days set before it, in percent. Under 0 is a pullback."], levelColumn: ["Level", "Under 0, with the trend filter met, buys."],
  lines: '(TD ? [{ key: "trend", label: SIG_NAME + " vs its " + TD + "-day average", unit: "%", group: SIG_NAME + " trend" }] : [])',
  row: '          trend: TD && avg[i] > 0 && S[i] > 0 ? (S[i] / avg[i] - 1) * 100 : null,',
  setup: `    const HOLD = Math.max(1, Math.round(+p.hold) || 5), N = Math.max(1, Math.round(+p.lowDays) || 3), TD = Math.round(+p.trendDays) || 0;
    const avg = new Float64Array(p.endIdx + 1).fill(NaN);
    if (TD) { let s = 0, c = 0; for (let i = 0; i <= p.endIdx; i++) { if (S[i] > 0) { s += S[i]; c++; } if (i - TD >= 0 && S[i - TD] > 0) { s -= S[i - TD]; c--; } if (c === TD) avg[i] = s / TD; } }
    const readingAt = (i) => { if (i < N || !(S[i] > 0)) return null; let low = Infinity; for (let k = 1; k <= N; k++) { if (!(S[i - k] > 0)) return null; low = Math.min(low, S[i - k]); } return (S[i] / low - 1) * 100; };
    const levelAt = (i) => 0;
    const pullbackAt = (i) => { const r = readingAt(i); return r !== null && r < 0 && (!TD || (avg[i] > 0 && S[i] > avg[i])); };
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < HOLD && i - k >= 0; k++) if (pullbackAt(i - k)) { inAt[i] = 1; break; }`,
  tip: '"Hold " + FUND_NAME + " for " + HOLD + (HOLD === 1 ? " session" : " sessions") + " after " + SIG_NAME + " closes under its lowest close of the " + N + " before it" + (TD ? " while over its " + TD + "-day average" : "") + ".\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"a pullback within the last " + HOLD + (HOLD === 1 ? " session" : " sessions")', outNote: '"no pullback to act on"',
});

// #126 Down days in a row (the up and down days study of 23 November 2026: the day after 3 down days in a row averaged
// +0.99% for TQQQ): cash, and TQQQ for one session after 3 TQQQ closes in a row each under the close before.
CODE[126] = bareReading({
  name: BT + "Down days in a row",
  params: [btFundParam("Hold {}"),
    btChoice("hold", "For", "How many sessions the fund is held after the close that buys. Another run in that time extends it.", "for {}", 1, BT_SESSIONS),
    btSignalParam("after {}", "tqqq", BT_FUND_OPTIONS),
    btNum("days", "Down closes in a row", "How many closes in a row must each be under the close before.", "closes down {} days in a row.", 3, btSteps(1, 10, 1))],
  park: BARE_PARK_BETWEEN_TRADES, rest: '"cash"', splitDefault: false,
  unit: "num", decimals: 0, icon: "trending-down",
  panel: '"Down closes in a row, " + SIG_NAME', readLabel: 'SIG_NAME + " down closes in a row"', levelLabel: '"Buy at"',
  column: ["Down days", "How many closes in a row the signal fund has closed under the close before."], levelColumn: ["Buy at", "The run of down closes that buys."],
  setup: `    const HOLD = Math.max(1, Math.round(+p.hold) || 1), N = Math.max(1, Math.round(+p.days) || 3);
    const run = new Int32Array(p.endIdx + 1);
    for (let i = 1; i <= p.endIdx; i++) run[i] = S[i] > 0 && S[i - 1] > 0 && S[i] < S[i - 1] ? run[i - 1] + 1 : 0;
    const readingAt = (i) => run[i];
    const levelAt = (i) => N;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < HOLD && i - k >= 0; k++) if (run[i - k] >= N) { inAt[i] = 1; break; }`,
  tip: '"Hold " + FUND_NAME + " for " + HOLD + (HOLD === 1 ? " session" : " sessions") + " after " + SIG_NAME + " closes down " + N + " days in a row.\\nBetween trades hold " + OUT_NAME + "."',
  inNote: '"a run of " + N + " down closes within the last " + HOLD + (HOLD === 1 ? " session" : " sessions")', outNote: '"no run of " + N + " down closes to act on"',
});

// #115 and #116 at the user's picks on the map of 2010-2025 (29 November 2026: "also set these two as default, remove test
// from them"). #115: the Thursday and Friday of expiry week (the expiry day), TQQQ's 5-day RSI (2) under 60 (50); the map
// 69.2% a year, max drawdown 68.4% (56.5%, 78.4%). #116: GLD (TQQQ) for 8 sessions (1) after SPY's (TQQQ's) Tuesday close
// (Friday's) over the day before's high, SOXL between trades (cash); the map 61.3%, 64.3% (15.3%, 13.3%).
CODE[115] = withDefaults(CODE[115], { name: "Bare Expiry day", defaults: { span: 2, rsiDays: 5, rsiUnder: 60 } });
// #116 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this default"): BRKB for the trades (GLD).
CODE[116] = withDefaults(CODE[116], { name: "Bare Strong Friday", defaults: { fund: "brkb", hold: 8, signal: "spy", day: 2, park: "soxl" } });
// #117, #118 and #119 at the user's picks on the same map, the same evening ("set these defaults"). #117: SOXS (TQQQ) for 8
// sessions (1) after SOXL's (TQQQ's) 8-day (5) rise of 13.5% (3%) to 16% (8%) with its 5-day (2) RSI from 55 (85) to 72
// (95), SOXL between trades (cash); the map 140.0%, 72.5% (16.0%, 10.0%). #118: SOXL (TQQQ), SOXS while out (cash),
// Wednesday to Friday (Thursday and Friday), read on QID (TQQQ) against its 2-day (50) average; 102.9%, 79.6% (58.1%,
// 60.5%). #119: TQQQ for 7 sessions (1) from the 5th to last trading day (1st), SOXX between trades (cash), a switch over
// two days (one close); 35.1%, 46.9% (7.6%, 20.2%).
CODE[117] = withDefaults(CODE[117], { name: "Bare Steady climb", defaults: { fund: "soxs", hold: 8, signal: "soxl", days: 8, riseMin: 13.5, riseMax: 16, rsiDays: 5, rsiMin: 55, rsiMax: 72, park: "soxl" } });
// #118 again at the user's pick on the map of 2010-2025 (2 December 2026, "set this as default"), fitted at a 0.1% trading
// cost and shipped at the library's 0.02% (the user: "make sure strategy still sets 0.02% as a transaction cost"): TQQQ
// (SOXL), Thursday and Friday (Wednesday to Friday), read on SPY (QID) against its 85-day (2) median (average), QID while
// out (SOXS), a switch over two days (one close); the map 55.9%, 47.4% at 0.1%.
// Since 3 December 2026 the line is 87 days (85), the user's next pick on that map ("include these two").
CODE[118] = withDefaults(CODE[118], { name: "Bare Down-trend late week", defaults: { fund: "tqqq", sessions: "45", signal: "spy", days: 87, stat: "median", park: "qid", splitDays: true } });
CODE[119] = withDefaults(CODE[119], { name: "Bare First trading day", defaults: { len: 7, start: -5, park: "soxx", splitDays: true } });
// #120 and #121 at the user's picks on the same map, the same night ("set these as defaults"). #120: SOXL (TQQQ) from a
// close of SOXX (QQQ) more than 0.5 deviations (2) under its 3-day (10) average, TQQQ between trades (cash); the map 82.0%,
// 68.6% (20.3%, 51.7%). #121: SOXL (TQQQ) for the week after one TQQQ (QQQ) ended down more than 9% (0%), QLD between
// trades (cash); 45.1%, 48.8% (27.2%, 56.5%).
CODE[120] = withDefaults(CODE[120], { name: "Bare Bollinger dip-buy", defaults: { fund: "soxl", signal: "soxx", deviations: 0.5, window: 3, park: "tqqq" } });
// #121 since 3 December 2026: down by more than 9.2% (9%), the user's pick on the map of 2010-2025 fitted at a 0.1% trading
// cost and shipped at 0.02% ("set this as default").
CODE[121] = withDefaults(CODE[121], { name: "Bare Weekly reversal", defaults: { fund: "soxl", signal: "tqqq", by: 9.2, park: "qld" } });
// #122, #123 and #124 at the user's picks on the same map, the same night ("set these as defaults"). #122: SOXL (TQQQ) from
// a close of TQQQ (QQQ) in the bottom 0.5 (0.25) of its day's range with its 2-day (5) RSI under 35 (25), out over the day
// before's close (high), GLD between trades (cash), one close (two); the map 71.7%, 46.7% (24.2%, 40.5%). #123: SOXL
// (TQQQ) from QQQ's 15-day (5) %R under -51 (-90) until a %R over -75 (-30) or a close over the day before's high, TQQQ
// between trades (cash); 93.3%, 56.1% (30.7%, 41.4%). #124: SOXL (TQQQ) from a TQQQ (QQQ) close more than 0.5 (2.5)
// average ranges of 11 days (25) under its 5-day (10) high, in the bottom 0.55 (0.3) of its range, out over the day
// before's close (high), GLD between trades (cash); 87.1%, 40.0% (29.2%, 44.6%).
// #122 since 3 December 2026: the user's pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"): read on SPY (TQQQ), RSI(13) (2) under 45 (35), out over the day before's high (close), QLD
// between trades (GLD), a switch over two days (one close).
CODE[122] = withDefaults(CODE[122], { name: "Bare IBS and RSI dip", defaults: { fund: "soxl", signal: "spy", ibsUnder: 0.5, rsiDays: 13, rsiUnder: 45, exit: "high", park: "qld", splitDays: true } });
CODE[123] = withDefaults(CODE[123], { name: "Bare Williams %R dip", defaults: { fund: "soxl", days: 15, buyUnder: -51, sellOver: -75, park: "tqqq" } });
// #124 since 3 December 2026: the user's pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"): read on SPY (TQQQ), 3.5 (0.5) ranges of 6 days (11) under its 22-day high (5), IBS under 0.45
// (0.55), out over the day before's high (close), TQQQ between trades (GLD).
CODE[124] = withDefaults(CODE[124], { name: "Bare Rubber band", defaults: { fund: "soxl", signal: "spy", multiple: 3.5, rangeDays: 6, highDays: 22, ibsUnder: 0.45, exit: "high", park: "tqqq" } });
// #126 at the user's pick on the same map ("set this as bare version"): SPXL (TQQQ) for one session after SQQQ (TQQQ)
// closed down 1 day (3) in a row, SOXL between trades (cash), a switch over two days (one close); the map 73.2%, 59.2%
// (21.5%, 31.5%). SQQQ down is a QQQ up day; over two days the session after a single one is spent in cash.
// #125 at the user's pick on the same map ("se this default for 2010-2025"): SOXL (TQQQ) for 1 session (5) after SPXL
// (QQQ) closed under its lowest close of the 6 (3) before it, no trend filter (200-day), TQQQ between trades (cash); the
// map 75.4%, 59.5% (38.4%, 56.8%). #131, its 84-25 copy below, keeps its own settings.
// #125 since 3 December 2026: the user's pick on the map of 2010-2025 fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"): 5 sessions (1) after BRKB (SPXL) closes under its lowest of 5 (6) while over its 210-day average
// (off), BRKB between trades (TQQQ), one close (two days).
// Since 3 December 2026 the user's next pick on the same map ("set this two as default"): the trend average over 207 days
// (210); the map 63.8%, 59.0% (63.5%, 59.0%).
CODE[125] = withDefaults(CODE[125], { name: "Bare Pullback in an up trend", defaults: { fund: "soxl", hold: 5, signal: "brkb", lowDays: 5, trendDays: 207, park: "brkb", splitDays: false } });
CODE[126] = withDefaults(CODE[126], { name: "Bare Down days in a row", defaults: { fund: "spxl", signal: "sqqq", days: 1, park: "soxl", splitDays: true } });

// ---- The four that hold a share of the money or pick among funds, on the mixed-fund books ----
// What they share: the books, the check days, and the move to today's target with the log row.
const BT_MIX_CHECKS = `${NEXT_DATE_SNIPPET}
    const WHEN = p.when || "month";
${DAY_NUMBER_SNIPPET}
    const weekOf = (d) => Math.floor((dayNumber(d) + 3) / 7);
    const isCheck = (i) => WHEN === "day" || (WHEN === "week" ? weekOf(nextDate(i)) !== weekOf(data.dates[i]) : nextDate(i).slice(0, 7) !== data.dates[i].slice(0, 7));`;
const BT_MIX_HEAD = `${MIX_BOOKS_SNIPPET}
${BT_MIX_CHECKS}
    const WHEN_SAID = WHEN === "day" ? "the close" : WHEN === "week" ? "the week's last close" : "the month's last close";
    const pct = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1) + "%";`;
// ---- A lean score: the same rule for a search that reads only a run's end value and worst fall ----
// The Fit search and the map keep two numbers of a run (fitScore: the final value and the max drawdown), yet run()
// also writes each day's holdings, the log's rows and their words. A strategy with score(data, p, memo) is asked
// for the two numbers alone (js/saved-configs.js customWorkerMain); it walks the same days with the same sums and
// writes nothing. It must give what run gives, to the last digit: tests/library-lean-score.cjs holds every entry
// with a score to that. memo is an object the caller keeps between calls on the same prices, for what does not
// depend on the settings (here, which closes are check days).
// The mixed-fund books for a rule that holds one fund at a time: each fund's shares in the order the funds were
// first bought, which is the order run's worth() adds them up in, so each sum comes out as run's does.
const BT_LEAN_BOOKS = `${MIX_RATES_SNIPPET}
    const funds = [], prices = [], shares = [];
    let cash = p.initial;
    const worth = (i) => { let s = cash; for (let k = 0; k < funds.length; k++) s += shares[k] * (prices[k][i] || 0); return s; };
    const buy = (f, spend, px) => {
      let k = funds.indexOf(f);
      if (k < 0) { k = funds.length; funds.push(f); prices.push(data[f]); shares.push(0); }
      shares[k] = shares[k] + (spend - spend * cost) / px; cash -= spend;
    };
    // moveTo for a target of the one fund f, or cash. True when the buy waits for the next close.
    const moveTo = (f, i, oneTradePerDay, buysOnly) => {
      const total = worth(i), at = f === "cash" ? -1 : funds.indexOf(f);
      let sold = false;
      if (!buysOnly) for (let k = 0; k < funds.length; k++) {
        const px = prices[k][i] || 0, keep = k === at ? total : 0, over = shares[k] * px - keep;
        if (px > 0 && shares[k] > 0 && over > total * 1e-9) { shares[k] = keep > 0 ? shares[k] - over / px : 0; cash += over - over * cost; sold = true; }
      }
      if (f === "cash") return false;
      const total2 = worth(i), px = data[f][i] || 0, under = total2 - (at < 0 ? 0 : shares[at]) * px;
      if (!(px > 0 && under > total2 * 1e-9)) return false;
      if (oneTradePerDay && sold) return true;
      const spend = Math.min(cash, under);
      if (spend > 0) buy(f, spend, px);
      return false;
    };
    const deploy = (amt, f, i) => {
      if (f === "cash") return;
      const px = data[f][i] || 0, spend = Math.min(cash, amt);
      if (px > 0 && spend > 0) buy(f, spend, px);
    };
    const cover = (i) => {
      let held = 0;
      for (let k = 0; k < funds.length; k++) held += shares[k] * (prices[k][i] || 0);
      const frac = held > 0 ? Math.min(1, -cash / (held * (1 - cost))) : 0;
      for (let k = 0; k < funds.length; k++) {
        const gross = shares[k] * frac * (prices[k][i] || 0);
        if (gross > 0) { cash += gross * (1 - cost); shares[k] = frac >= 1 ? 0 : shares[k] * (1 - frac); }
      }
      if (cash < 0) cash = 0;
    };`;
// The lean walk over the period for such a rule: decide(i) names the fund the rule wants at close i (null: no
// answer yet), on the check days; before the first, PARK. The worst fall is taken as the page takes a run's, at
// every close on what is held (js/metrics.js computeDailyMaxDrawdownMulti); a period without a day gives no score,
// as a run without a row gives none.
const BT_LEAN_WALK = `    const checks = memo.checks || (memo.checks = {}), check = checks[WHEN] || (checks[WHEN] = Uint8Array.from(data.dates, (d, i) => (isCheck(i) ? 1 : 0)));
    const flows = p.contributions && Object.keys(p.contributions).length ? p.contributions : null;
    let pick = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (check[j]) { pick = decide(j); break; }
    let applied = null, waiting = false, pending = null, peak = -Infinity, fall = 0, value = null;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      let contributed = 0;
      if (i > p.startIdx) cash *= 1 + dayRate;
      if (flows && flows[data.dates[i]]) {
        const amt = flows[data.dates[i]];
        cash += amt; contributed = amt;
        if (cash < 0) cover(i);
      }
      if (check[i]) { const d = decide(i); if (d !== null) pick = d; }
      const fund = pick === null ? PARK : pick;
      if (fund !== applied || waiting) {
        waiting = moveTo(fund, i, p.splitDays, waiting && fund === pending);
        pending = waiting ? fund : null;
        if (!waiting) applied = fund;
      } else if (contributed > 0) deploy(contributed, fund, i);
      value = worth(i);
      if (Number.isFinite(value) && value > 0) {
        if (value > peak) peak = value;
        if (peak > 0) { const dd = (peak - value) / peak; if (dd > fall) fall = dd; }
      }
    }
    if (value === null) return null;
    if (!Number.isFinite(value)) throw new Error("The lean score ended on a value that is not a number");
    return { final: value, dd: fall };`;
// The day's move to `target` (fund: weight) with the reason `why`, then the row. A check day
// rebalances to the target even when it has not changed (the weights drifted with the prices).
const btMixLoop = (rowExtra) => `      const key = JSON.stringify(target);
      if (key !== applied || waiting || rebalance) {
        const first = applied === null, mv = moveTo(target, i, p.splitDays, waiting && key === pendingKey);
        fee += mv.fee; waiting = mv.waiting; pendingKey = waiting ? key : null;
        if (!waiting) applied = key;
        if (mv.sold.length || mv.bought.length) {
          action = first ? "start" : verbOf(mv);
          const moved = (mv.sold.length ? "Sold " + names(mv.sold) : "") + (mv.sold.length && mv.bought.length ? ", bought " : mv.bought.length ? "Bought " : "") + (mv.bought.length ? names(mv.bought) : "");
          note = moved + ": " + why + (mv.waiting ? "; buys " + names(mv.queued) + " at the next close" : "");
        }
      } else if (contributed > 0) fee += deploy(contributed, target, i);
      holdings.push({ date: data.dates[i], h: Object.assign({}, sh), cash: cash });
${WEEKLY_MONTH_END_SNIPPET}
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold") {
        const value = worth(i), main = mainFund(i);
        log.push({ date: data.dates[i], value: value, action: action, note: note, held: heldText(),
          price: main ? priceOf(main, i) : 0, holdingsValue: value - cash, cash: cash, contributed: contributed,
          invested: invested, fee: fee, feesPaid: feesPaid,
${rowExtra}
        });
      }`;
const BT_MIX_DAY_HEAD = `      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      if (i > p.startIdx) cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
        if (cash < 0) { const was = heldText(); fee += cover(i); note = "withdrawal — sold " + was; }
      }`;
const btMixFundCheck = (id, said) => `    if (${id} !== "cash" && !data[${id}]) throw new Error("No prices for " + ${said} + " (data." + ${id} + ")");`;

// #85 Momentum vote (row 30; rows 12 and 197 are the same vote over lines or settings): the share
// of the money in the fund equals the share of the periods over which the signal is up. Its settings read in the
// order the rule runs (the user, 2026-11-29, of the sentence that began "Hold a share of the money in": "naming and
// rule is kind of shit to understand make sure it's easy to process"); the ids are unchanged, so saved copies keep
// their values.
CODE[85] = `{
  name: "${BT}Momentum vote",
  params: [
${btSignalParam("Compare {}'s close today")}
${btNum("count", "Past closes", "How many past closes today's is compared with.\nThey are spread evenly from the nearest to the farthest.", "with {} past closes,", 4, btSteps(2, 12, 1))}
${btNum("shortest", "Nearest (trading days back)", "How many trading days back the nearest past close is.", "from {} trading days back", 63, BT_DAYS)}
${btNum("longest", "Farthest (trading days back)", "How many trading days back the farthest past close is.", "to {} days back.", 252, BT_DAYS)}
${btNum("level", "Above by more than (%)", "Today's close counts against a past close when it is more than this above it.", "For every one of them it is more than {} above,", 0, btSteps(-30, 30, 0.5), "%")}
${btChoice("fund", "Fund when above", "For every past close today's is above, an equal part of the money goes into this fund.", "an equal part of the money goes into {}.", "tqqq", BT_OUT_OPTIONS)}
${btChoice("park", "The rest in", "Where the rest of the money is.", "The rest is in {}.", "cash", BT_OUT_OPTIONS)}
${btChoice("parkCloses", "Hold the rest", "How long the rest is held after each switch into it, at most.\nThe rule's own switch out still comes first.\nAfter that, cash until the rule switches out and back in again.", "Hold it {}.", 0, [{ value: 0, label: "while the rule says so" }].concat([1, 2, 3, 5, 10, 21].map(n => ({ value: n, label: (n === 1 ? "for 1 close" : "for up to " + n + " closes") + " after each switch into it, then cash until the next" }))))}
${btChoice("mixed", "Beats only some", "What the money is in when today's close beats some of the past closes but not all.\nThe split: an equal part per close beaten, as above.", "When it beats only some of them, hold {}.", "split", [{ value: "split", label: "the split" }].concat(BT_OUT_OPTIONS))}
${btWhenParam("Checked, and the split reset, at {}.")}
    ${mixCostParams("Yearly rate earned on money held in cash.")}
  ],
  columns: [
    { key: "votes", label: "Above", tip: "How many of the past closes today's was more than the level above, at the last check." },
    { key: "share", label: "Share", tip: "The share of the money in the fund at the close, in percent." }
  ],
  run(data, p) {
    const log = [], FUND = p.fund || "tqqq", FUND_NAME = FUND.toUpperCase(), SIG = p.signal || "qqq", S = data[SIG], SIG_NAME = SIG.toUpperCase(), PARK = p.park || "cash";
    // The fund can be cash (since 29 November 2026, for #111: SOXL, and cash after SPY run-ups).
    if (FUND !== "cash" && !data[FUND]) throw new Error("No prices for " + FUND_NAME + " (data." + FUND + ")");
    if (!S) throw new Error("No prices for " + SIG_NAME + " (data." + SIG + ")");
${btMixFundCheck("PARK", "PARK.toUpperCase()")}
${BT_MIX_HEAD}
    const a = Math.max(1, Math.round(+p.shortest) || 63), b = Math.max(a, Math.round(+p.longest) || 252), K = Math.max(1, Math.round(+p.count) || 4), LEVEL = (+p.level || 0) / 100;
    const lookbacks = Array.from({ length: K }, (_, k) => Math.round(K === 1 ? a : a + (b - a) * k / (K - 1)));
    const votesAt = (i) => { let v = 0; for (const L of lookbacks) { if (!(i - L >= 0 && S[i] > 0 && S[i - L] > 0)) return null; if (S[i] / S[i - L] - 1 > LEVEL) v++; } return v; };
    // Some but not all beaten: the split, or one holding instead (the user, 2026-11-29: half SOXS and half SOXL "does
    // not do anything more than harm ... it's better to keep cash").
    const MIXED = p.mixed || "split";
    if (MIXED !== "split" && MIXED !== "cash" && !data[MIXED]) throw new Error("No prices for " + MIXED.toUpperCase() + " (data." + MIXED + ")");
    const targetOf = (v) => {
      if (MIXED !== "split" && v !== null && v > 0 && v < K) return MIXED === "cash" ? {} : { [MIXED]: 1 };
      const w = v === null ? 0 : v / K, t = {}; if (w > 0 && FUND !== "cash") t[FUND] = w; if (PARK !== "cash" && w < 1) t[PARK] = 1 - w; return t;
    };
    // Hold the rest only so many closes after each switch into it (the user, 29 November 2026: "buy soxl, go out on
    // the second day, even if spy stays low, then [when it] comes out and sygnals again, then I want to buy again").
    // sinceIn: closes since the votes last fell to none; null without such a switch (at the Entry, say), which holds cash.
    const PARK_CLOSES = Math.max(0, Math.round(+p.parkCloses) || 0);
    let sinceIn = null;
    // The last check before the Entry decides what the Entry holds.
    let votes = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (isCheck(j)) { votes = votesAt(j); break; }
    let applied = null, waiting = false, pendingKey = null, why = votes === null ? "not enough history yet: all in " + (PARK === "cash" ? "cash" : PARK.toUpperCase()) : "above " + votes + " of " + K + " past closes at " + WHEN_SAID;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      let rebalance = false;
      const was = votes;
      if (isCheck(i)) { const v = votesAt(i); if (v !== null) { rebalance = true; why = "above " + v + " of " + K + " past closes at " + WHEN_SAID + " (" + lookbacks.join(", ") + " trading days back)"; votes = v; } }
      if (votes === 0) sinceIn = was !== null && was > 0 ? 0 : (sinceIn === null ? null : sinceIn + 1); else sinceIn = null;
      const spent = PARK_CLOSES > 0 && votes === 0 && (sinceIn === null || sinceIn >= PARK_CLOSES);
      if (spent) { rebalance = true; why = sinceIn === null ? "no switch into " + (PARK === "cash" ? "cash" : PARK.toUpperCase()) + " yet: cash" : "held " + PARK_CLOSES + (PARK_CLOSES === 1 ? " close" : " closes") + " since the switch: cash"; }
      const target = spent ? {} : targetOf(votes);
${btMixLoop(`          votes: votes, share: value > 0 ? (FUND === "cash" ? 100 - (PARK === "cash" ? 0 : (sh[PARK] || 0) * priceOf(PARK, i) / value * 100) : (sh[FUND] || 0) * priceOf(FUND, i) / value * 100) : 0,`)}
    }
    // The count is a plain number and the share a percent: each its own panel (a panel takes one unit).
    return { log, holdings, lines: [{ key: "share", label: (FUND === "cash" ? "Cash" : FUND_NAME) + " share", unit: "%" }, { key: "votes", label: "Past closes beaten (of " + K + ")", unit: "num", group: "Past closes beaten" }] };
  }
}`;

// #92 Leverage ladder (row 74): the 3x fund while the signal's volatility is low, the 2x fund in
// the middle band, the 1x fund (or cash) above it.
CODE[92] = `{
  name: "${BT}Leverage ladder",
  params: [
${btSignalParam("Read {}'s volatility")}
${btNum("window", "Over (days)", "How many trading days the volatility covers.", "over the last {} days.", 20, BT_DAYS)}
${btChoice("fundLow", "Below the first level", "The fund held while volatility is under the first level.", "Hold {} while it is under", "tqqq", BT_OUT_OPTIONS)}
${btNum("level1", "First level (%)", "The yearly volatility, in percent, under which the first fund is held.", "{} a year,", 20, btSweep(btSteps(5, 60, 0.5), btSteps(62, 150, 2)), "%")}
${btChoice("fundMid", "Between the levels", "The fund held between the two levels.", "{} between that and", "qld", BT_OUT_OPTIONS)}
${btNum("level2", "Second level (%)", "The yearly volatility above which the top fund is held.\nAt or under the first level, the two are one line.", "{},", 35, btSweep(btSteps(5, 60, 0.5), btSteps(62, 150, 2)), "%")}
${btChoice("fundHigh", "Above the second level", "The fund held while volatility is above the second level.", "and {} above it.", "qqq", BT_OUT_OPTIONS)}
${btWhenParam("Checked at {}.", "day")}
    ${mixCostParams("Yearly rate earned on money held in cash.")}
  ],
  columns: [
    { key: "vol", label: "Volatility", tip: "The signal fund's volatility over the days set, as a yearly rate in percent." },
    { key: "rung", label: "Rung", tip: "Which band the volatility sat in at the last check: low, middle or high." }
  ],
  run(data, p) {
    const log = [], SIG = p.signal || "qqq", S = data[SIG], SIG_NAME = SIG.toUpperCase();
    if (!S) throw new Error("No prices for " + SIG_NAME + " (data." + SIG + ")");
    const FUNDS = { low: p.fundLow || "tqqq", mid: p.fundMid || "qld", high: p.fundHigh || "qqq" };
    for (const rung of Object.keys(FUNDS)) if (FUNDS[rung] !== "cash" && !data[FUNDS[rung]]) throw new Error("No prices for " + FUNDS[rung].toUpperCase() + " (data." + FUNDS[rung] + ")");
${BT_MIX_HEAD}
${BT_SUMS_SNIPPET}
    const W = Math.max(2, Math.round(+p.window) || 20), L1 = +p.level1 || 0, L2 = Math.max(L1, +p.level2 || 0);
    const sums = btReturnSums(S, p.endIdx);
    const volAt = (i) => { const w = btWindow(sums, i, W); return w ? w.sd * Math.sqrt(252) * 100 : null; };
    const rungOf = (v) => (v === null ? null : v < L1 ? "low" : v > L2 ? "high" : "mid");
    const nameOf = (f) => (f === "cash" ? "cash" : f.toUpperCase());
    let rung = null, v0 = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (isCheck(j)) { v0 = volAt(j); rung = rungOf(v0); break; }
    let applied = null, waiting = false, pendingKey = null, why = rung === null ? "no full window yet: in cash" : SIG_NAME + " volatility " + v0.toFixed(1) + "% at the last check before the Entry: the " + rung + " rung, " + nameOf(FUNDS[rung]);
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      let rebalance = false;
      if (isCheck(i)) { const v = volAt(i), r = rungOf(v); if (r !== null && r !== rung) why = SIG_NAME + " volatility " + v.toFixed(1) + "% at " + WHEN_SAID + ": the " + r + " rung, " + nameOf(FUNDS[r]); if (r !== null) rung = r; }
      const fund = rung === null ? "cash" : FUNDS[rung], target = fund === "cash" ? {} : { [fund]: 1 };
${btMixLoop(`          vol: volAt(i), rung: rung, level1: L1, level2: L2,`)}
    }
    return { log, holdings, lines: [{ key: "vol", label: SIG_NAME + " " + W + "-day volatility", unit: "%" }, { key: "level1", label: "First level", unit: "%" }, { key: "level2", label: "Second level", unit: "%" }] };
  }
}`;

// #95 Four-way rotation (row 114), #270 Three-way rotation and #271 Two-way rotation: at each check the slot whose
// signal fund has the best return over the lookback is held, through the fund set for that slot; the park when the
// best did not beat the level. In #95 a slot whose signal is "none" is out of the race. #270 and #271 have no "none":
// each is the race with its own count of slots (the user, 11 December 2026: "lets remove none for it and also have two
// way rotation as a separate strategy").
const BT_SLOT_SIGNALS = [{ value: "none", label: "none" }].concat(BT_SIGNAL_OPTIONS);
// Slot k of `count`: its signal fund and the fund it holds, as the sentence reads them. With `none`, "none" is one of
// the signal funds.
const btSlot = (k, sig, hold, count, none) => [
  btChoice("sig" + k, "Slot " + k + " signal", "The fund whose return is compared." + (none ? "\nNone takes the slot out of the race." : ""), (k === 1 ? "Compare the returns of {}" : "{}") + (k < count ? "," : "") , sig, none ? BT_SLOT_SIGNALS : BT_SIGNAL_OPTIONS),
  btChoice("hold" + k, "Slot " + k + " holds", "The fund held when this slot's signal leads.", "(when it leads, hold {})" + (k < count ? "," : "."), hold, BT_OUT_OPTIONS)].join("\n");
// What run and score both start from: the settings, the slots in the race and their price checks, and a fund's
// return over the lookback.
const BT_ROTATION_SETTINGS = `L = Math.max(1, Math.round(+p.lookback) || 126), LEVEL = (+p.level || 0) / 100, PARK = p.park || "cash"`;
const btRotationSlots = (slots, none) => `    const slots = [${slots.map((slot, k) => k + 1).join(", ")}].map(k => ({ sig: p["sig" + k]${none ? ' || "none"' : ""}, hold: p["hold" + k] || "cash" }))${none ? '.filter(s => s.sig !== "none")' : ""};
    ${none ? 'if (!slots.length) throw new Error("The rotation needs at least one slot with a signal fund");' : 'slots.forEach((s, k) => { if (!s.sig || s.sig === "none") throw new Error("Slot " + (k + 1) + " needs a signal fund"); });'}
    for (const s of slots) { if (!data[s.sig]) throw new Error("No prices for " + s.sig.toUpperCase() + " (data." + s.sig + ")"); if (s.hold !== "cash" && !data[s.hold]) throw new Error("No prices for " + s.hold.toUpperCase() + " (data." + s.hold + ")"); }
${btMixFundCheck("PARK", "PARK.toUpperCase()")}`;
const BT_ROTATION_RET = `    const ret = (arr, i) => (i - L >= 0 && arr[i - L] > 0 && arr[i] > 0 ? arr[i] / arr[i - L] - 1 : NaN);`;
// The race as a lean score (BT_LEAN_BOOKS): the fund the leader's slot holds, the park when the leader is not over
// the level, no answer while a signal fund has no full lookback. The first of two equal returns leads, as in run.
const btRotationScore = (slots, none) => `  score(data, p, memo) {
    const ${BT_ROTATION_SETTINGS};
${btRotationSlots(slots, none)}
${BT_LEAN_BOOKS}
${BT_MIX_CHECKS}
${BT_ROTATION_RET}
    const decide = (i) => {
      let best = null, lead = 0;
      for (const s of slots) { const r = ret(data[s.sig], i); if (r !== r) return null; if (!best || r > lead) { best = s; lead = r; } }
      return lead > LEVEL ? best.hold : PARK;
    };
${BT_LEAN_WALK}
  }`;
// The rotation under `name`, with one slot for each [signal fund, fund held] of `slots`. With `none`, a slot set to
// "none" is out of the race. Without it every slot races, and a "none" left in a copy saved while #270 had it stops
// the run, naming the slot. With `lean`, the strategy has a score beside its run (the user, 12 December 2026, of
// Bare Four-way rotation: "Can you change it with lean, I'll test it locally").
const btRotation = (name, slots, none, lean) => `{
  name: "${BT}${name}",
  params: [
${btNum("lookback", "Return over (days)", "How many trading days the returns compared cover.", "Over the last {} days:", 126, BT_DAYS)}
${slots.map(([sig, hold], k) => btSlot(k + 1, sig, hold, slots.length, none)).join("\n")}
${btNum("level", "The leader must beat (%)", "The leader's return must be above this.\nOtherwise the money goes to Else hold.", "The leader must be up more than {}, else", 0, btSteps(-30, 30, 0.5), "%")}
${btChoice("park", "Else hold", "What the money is in when no slot's return is above the level.", "hold {}.", "cash", BT_OUT_OPTIONS)}
${btWhenParam("Checked at {}.")}
    ${mixCostParams("Yearly rate earned on money held in cash.")}
  ],
  columns: [
    { key: "leader", label: "Leader", tip: "The slot signal with the best return at the last check." },
    { key: "leadRet", label: "Leader's return", tip: "The leader's return over the lookback, in percent." }
  ],
  run(data, p) {
    const log = [], ${BT_ROTATION_SETTINGS};
${btRotationSlots(slots, none)}
${BT_MIX_HEAD}
${BT_ROTATION_RET}
    const decide = (i) => {
      let best = null;
      for (const s of slots) { const r = ret(data[s.sig], i); if (r !== r) return null; if (!best || r > best.r) best = { sig: s.sig, hold: s.hold, r: r }; }
      const fund = best.r > LEVEL ? best.hold : PARK;
      return { fund: fund, leader: best.sig.toUpperCase(), r: best.r, why: best.sig.toUpperCase() + " led with " + pct(best.r) + " over " + L + " days at " + WHEN_SAID + (best.r > LEVEL ? "" : ", under the level " + pct(LEVEL) + ": " + (PARK === "cash" ? "cash" : PARK.toUpperCase())) };
    };
    let pick = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (isCheck(j)) { pick = decide(j); break; }
    let applied = null, waiting = false, pendingKey = null, why = pick ? pick.why + " (before the Entry)" : "no full lookback yet: in " + (PARK === "cash" ? "cash" : PARK.toUpperCase());
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      let rebalance = false;
      if (isCheck(i)) { const d = decide(i); if (d && (!pick || d.fund !== pick.fund)) why = d.why; if (d) pick = d; }
      const fund = pick ? pick.fund : PARK, target = fund === "cash" ? {} : { [fund]: 1 };
${btMixLoop(`          leader: pick ? pick.leader : null, leadRet: pick ? pick.r * 100 : null,`)}
    }
    return { log, holdings, lines: [{ key: "leadRet", label: "Leader's " + L + "-day return", unit: "%" }] };
  }${lean ? ",\n" + btRotationScore(slots, none) : ""}
}`;
CODE[95] = btRotation("Four-way rotation", [["qqq", "tqqq"], ["spy", "spxl"], ["soxx", "soxl"], ["gld", "gld"]], true, true);
// #270 (the user, 11 December 2026: "let's put three way rotation into the strategy [library], I want to start testing
// it"): the same race with three slots. #271 (the same day): with two.
CODE[270] = btRotation("Three-way rotation", [["qqq", "tqqq"], ["soxx", "soxl"], ["gld", "gld"]]);
CODE[271] = btRotation("Two-way rotation", [["qqq", "tqqq"], ["gld", "gld"]]);

// #100 CPPI, constant-proportion portfolio insurance (row 191): the fund is held in the amount of
// the multiplier times the cushion, the account's value above a floor; the rest in the park.
CODE[100] = `{
  name: "${BT}CPPI",
  params: [
${btChoice("fund", "Fund held", "", "In {}:", "tqqq", BT_FUND_OPTIONS)}
${btNum("multiplier", "Multiplier", "Example: high $100K, so the floor is $87K.\nAt $95K: 7 × ($95K − $87K) = $56K in the fund, $39K in the rest.\nAt $100K: 7 × $13K = $91K in the fund, $9K in the rest.\nIf it comes to more than the account, all of it is in the fund.", "{} × (account − floor).", 3, btSteps(1, 8, 0.25))}
${btNum("floor", "Floor (%)", "At or under the floor, nothing is in the fund.\nExample: 87% of a $100K high is an $87K floor.", "Floor: {}", 80, btSteps(50, 98, 1), "%")}
${btChoice("floorOf", "Of", "Highest value: the floor rises with each new high, and falls only with a withdrawal, by the share of the account taken out.\nStart: the value at the Entry, grown at the cash rate, plus that share of each deposit.", "of {}.", "peak", [{ value: "peak", label: "the account's highest value so far" }, { value: "start", label: "its start value, grown at the cash rate" }])}
${btWhenParam("Reset the split at {}.", "week")}
${btChoice("park", "The rest in", "Where the rest of the money goes.\nAt or under the floor, all of it.", "The rest in {}.", "cash", BT_OUT_OPTIONS)}
    ${mixCostParams("Yearly rate earned on money held in cash, and the floor's growth in the start mode.")}
  ],
  columns: [
    { key: "floorValue", label: "Floor", tip: "The floor in dollars at the close." },
    { key: "share", label: "Share", tip: "The share of the account in the fund at the close, in percent." }
  ],
  run(data, p) {
    const log = [], FUND = p.fund || "tqqq", FUND_NAME = FUND.toUpperCase(), PARK = p.park || "cash";
    if (!data[FUND]) throw new Error("No prices for " + FUND_NAME + " (data." + FUND + ")");
${btMixFundCheck("PARK", "PARK.toUpperCase()")}
${BT_MIX_HEAD}
    const M = +p.multiplier || 3, FLOOR = (+p.floor || 0) / 100, PEAK = p.floorOf !== "start";
    let peak = p.initial, floorStart = p.initial * FLOOR, exposure = null;
    const floorAt = () => (PEAK ? peak * FLOOR : floorStart);
    const exposureAt = (value) => (value > 0 ? Math.max(0, Math.min(1, M * (value - floorAt()) / value)) : 0);
    const targetOf = (e) => { const t = {}; if (e > 0) t[FUND] = e; if (PARK !== "cash" && e < 1) t[PARK] = 1 - e; return t; };
    let applied = null, waiting = false, pendingKey = null, why = "";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      if (!PEAK) { if (i > p.startIdx) floorStart *= 1 + dayRate; floorStart += FLOOR * contributed; }
      const value = worth(i);
      // A withdrawal is no loss: the high comes down by the share of the account taken out, so the floor keeps its place
      // against the account and only the money withdrawn leaves. It used to stay, and $20K out of $60K put the account
      // under its floor, selling everything into the park fund (tests/library-withdrawals.cjs, 3 December 2026).
      if (PEAK && contributed < 0 && value - contributed > 0) peak *= value / (value - contributed);
      if (value > peak) peak = value;
      let rebalance = false;
      if (exposure === null || isCheck(i)) {
        const e = exposureAt(value);
        rebalance = exposure !== null;
        why = "$" + Math.round(Math.max(0, value - floorAt())).toLocaleString("en-US") + " above the $" + Math.round(floorAt()).toLocaleString("en-US") + " floor, " + M + " times that is " + Math.round(e * 100) + "% of the account" + (exposure === null ? "" : ", reset at " + WHEN_SAID);
        exposure = e;
      }
      const target = targetOf(exposure);
${btMixLoop(`          floorValue: floorAt(), share: value > 0 ? (sh[FUND] || 0) * priceOf(FUND, i) / value * 100 : 0,`)}
    }
    return { log, holdings, lines: [{ key: "share", label: FUND_NAME + " share", unit: "%" }] };
  }
}`;

// ---- The Bare test entries the user has fitted: their picks on the map of 2010-2025 as defaults, and "test" out of
// the name (the user, 28 November 2026: "when I make my 2010-25 optimization you can then remove test names"). ----
// #84 (28 November 2026, "Set this as default"), six moved: GLD held (TQQQ) while SPY's (QQQ's) return over 550 days
// (252) is above 30% (0%), SOXL while out (cash), a switch at one close (two days); the short-rate hurdle stays off.
// With $80K and $3K a month on 2010-2025 79.5% a year, max drawdown 73.7% (30.3%, 72.5% before; the map: 80.0%, 73.7%
// and 30.2%, 72.5%). On 1984-2025 it loses everything (a 100% drawdown, 2001 to 2008): fitted to these years.
// The user's second pick on the map of 2010-2025 (29 November 2026, "set this as default"): 552 days (550), 28% (30%),
// the short rate added (off), a switch over two days (one close); the map: 86.0% a year, max drawdown 73.7% (80.0%, 73.7%).
// The user's third pick on that map (30 November 2026, "set this as default"), with TQQQ frozen while out: SQQQ (GLD) while
// BRKB's (SPY's) return over 38 days (552) is above 6% (28%), the short rate off (added), TQQQ while out (SOXL), two days
// per switch as before. With $80K and $3K a month 83.0% a year, max drawdown 69.9% (85.4%, 73.7%); the map read 83.9%.
// #84 above 5.9% (6%): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as default").
CODE[84] = withDefaults(CODE[84], { name: "Bare Return switch", defaults: { fund: "sqqq", signal: "brkb", lookback: 38, level: 5.9, hurdle: false, park: "tqqq", splitDays: true } });
// #86 and #87 (28 November 2026, "set these two"), six moved each, one trade per day kept on:
//   #86: SPXL held (TQQQ) while SOXX's (QQQ's) return over 2 days (126), less the short rate (off), over its volatility
//   is above −2 (0.5), SOXL while out (cash). With $80K and $3K a month on 2010-2025 67.8% a year, max drawdown 54.3%
//   (26.5%, 70.5% before; the map: 68.3%, 54.3% and 26.7%, 70.5%).
//   #87: GLD held (TQQQ) while SPXL's (QQQ's) return over 280 days (252) is above 16.5% (0%) and more than 54% (52%) of
//   those days were up days, SOXL while out (cash). 81.7%, 73.4% (25.1%, 72.5%; the map: 82.2%, 73.4% and 25.0%, 72.4%).
// Since 1 December 2026 the user's next pick on the map ("set this as default"): TQQQ while SOXX's steadiness over 28
// days is above −0.9, the Fed rate not taken off, BRKB while out (were SPXL, 2 days, −2, taken off, SOXL).
// #86 SOXS (TQQQ) while BRKB’s (SOXX’s) 50-day (28) steadiness is above 3.2 (−0.9), SOXL while out (BRKB), one close (two): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as default").
CODE[86] = withDefaults(CODE[86], { name: "Bare Risk-adjusted return switch", defaults: { fund: "soxs", signal: "brkb", window: 50, level: 3.2, lessCash: false, park: "soxl", splitDays: false } });
// #87 SOXS (GLD) while BRKB’s (SPXL’s) 46-day (280) return is above 8.5% (16.5%) with more than 38% (54%) up days, one close (two): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set this three as default").
CODE[87] = withDefaults(CODE[87], { name: "Bare Steady-climb switch", defaults: { fund: "soxs", signal: "brkb", window: 46, level: 8.5, upShare: 38, park: "soxl", splitDays: false } });
// #88 and #89 (28 November 2026, "set these two"), five moved each, one trade per day kept on:
//   #88: the high read on TQQQ (QQQ) over 2 days (252), out more than 2.5% under it (10%), back within 0% (7%), SOXL
//   while out (cash): out after a close 2.5% under the one before, back after a close at or over it. With $80K and $3K
//   a month on 2010-2025 77.4% a year, max drawdown 59.5% (23.8%, 56.8% before; the map: 78.0%, 59.5% and 24.2%,
//   55.8%: neither the start day nor the deposit day gives the map's 55.8).
//   #89: SOXL held (TQQQ) while TQQQ's (QQQ's) 4-day (5) return is under −8% (−3%), SPXL otherwise (QQQ). 63.9%, 45.7%
//   (29.7%, 37.2%; the map: 64.2%, 45.7% and 29.7%, 37.2%).
// #88 read on QLD (TQQQ), out over 3.5% (2.5%) under its 2-day high, back within 0.1% (0%); #108 names all three: since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set this three as default").
CODE[88] = withDefaults(CODE[88], { name: "Bare Distance from the high", defaults: { signal: "qld", outPct: 3.5, window: 2, backPct: 0.1, park: "soxl" } });
// #89 under −7.6% (−8%), TQQQ otherwise (SPXL): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set this three as default").
CODE[89] = withDefaults(CODE[89], { name: "Bare Short-term reversal", defaults: { fund: "soxl", signal: "tqqq", days: 4, level: -7.6, park: "tqqq" } });
// #85, #90 and #91 (28 November 2026, "set these three as default"):
//   #85, nine moved: a share in SOXS (TQQQ) equal to the share of SPY's (QQQ's) 2 lookbacks (4), 200 (63) to 550 (252)
//   days, up more than 30% (0%), counted at every close (each month's last), the rest in SOXL (cash), a switch at one
//   close (two days). With $80K and $3K a month on 2010-2025 81.8% a year, max drawdown 73.7% (32.4%, 69.9% before; the
//   map: 81.9%, 73.7% and 32.6%, 69.9%).
//   #90, five moved: GLD held (TQQQ) while GLD's (QQQ's) 320-day (20) volatility is under 15.5% (25%), SOXL otherwise
//   (QQQ). 74.5%, 54.3% (39.5%, 65.9%; the map: 75.0%, 52.7% and 39.5%, 65.9%). Its worst fall is April to August 2010,
//   where the deposit day weighs: deposits on each month's last close give 51.6%, so the map's 52.7 lies between.
//   #91, seven moved: SOXL held (TQQQ) while SSO's (QQQ's) 13-day (10) volatility is under 1.02 (1) times its 260-day
//   (60) one, GLD otherwise (cash), a switch at one close. 79.6%, 52.9% (31.0%, 71.7%; the map: 80.2%, 52.8% and 30.9%,
//   71.7%).
// The user's pick on the map of 2010-2025, 29 November 2026 ("set these two for 84-25 and bare versions"): SOXX's close
// (SPY's) against 294 (200) and 440 (550) trading days back, 21.5% (30%); TQQQ when above both (SOXS), SQQQ when above
// one (cash), SOXL when above neither. The map: 93.0% a year, max drawdown 64.0% (87.3%, 73.7%).
// #85 more than 21.2% (21.5%); #111-#113 name their own level, and withRunUpSoxl keeps its 21.5: since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as default").
CODE[85] = withDefaults(CODE[85], { name: "Bare Run-up switch", defaults: { fund: "tqqq", signal: "soxx", shortest: 294, longest: 440, count: 2, level: 21.2, when: "day", park: "soxl", mixed: "sqqq", splitDays: false } });
// #111: the same rule with only SOXL and cash (the user, 29 November 2026, on their copy of #85: "this one has an
// interesting edge ... I want just cash and soxl buy and out from the next day, no waiting ... create and I'll test"):
// SOXL while SPY beats neither past close, cash when it beats one or both, every switch at one close.
// Pinned to #85's settings of the day it was made (#85 moved to a new pick later that day), so a saved copy keeps them.
const SPY_RUN_UPS_PINNED = { signal: "spy", count: 2, shortest: 200, longest: 550, level: 30, when: "day" };
CODE[111] = withDefaults(CODE[85], { name: "Bare SOXL, cash after SPY run-ups", defaults: { ...SPY_RUN_UPS_PINNED, fund: "cash", park: "soxl", mixed: "cash", splitDays: false } });
// #112: #111 holding SOXL one close after each switch into it, then cash until SPY runs up and the switch comes again.
CODE[112] = withDefaults(CODE[85], { name: "Bare SOXL for a day after SPY run-ups", defaults: { ...SPY_RUN_UPS_PINNED, fund: "cash", park: "soxl", mixed: "cash", parkCloses: 1, splitDays: false } });
// #113: #85 at the user's pick on the map of Q1 1984 to Q4 2025, a strategy of its own (the same message): SSO's close
// against 4 past closes, 140 to 252 trading days back, 27.5%; QID when above all, TQQQ when above some, GLD when above
// none. The map: 41.3% a year, max drawdown 51.6% (25.9%, 100.0%).
// The user's next pick on that map, 3 December 2026 ("also set these as defaults"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: SPY (SSO) against 8 closes (4) from 130 days back (140) to 252; over 20% (27.5%) above all: SQQQ
// (QID); above none: SQQQ (GLD) for up to 2 closes after each switch into it, then cash (as long as the rule says so);
// a switch over two days (one close). The map: 35.9% a year (34.9%), max drawdown 41.7% (57.8%).
CODE[113] = withDefaults(CODE[85], { name: "84-25 - Bare Run-up switch", defaults: { signal: "spy", count: 8, shortest: 130, longest: 252, level: 20, fund: "sqqq", park: "sqqq", parkCloses: 2, mixed: "tqqq", when: "day", splitDays: true } });
// #114: Bare overextension (#26) with the switch into its short fund only at the close of a chosen weekday (the user,
// 29 November 2026: "let's add rule, as buy sqqq on tuesday close when overextended and make it a dropdown and include
// any day as an option and I will test myself if it has any edge, create it as overextension copy"). While TQQQ is over
// the line and the day has not come, it keeps TQQQ; the way back is #26's, the first close not over the line. "Any day"
// trades as #26 does, row for row. SQQQ as the short fund and Tuesday as the day, as asked.
const OVER_DAYS = ["any", "1", "2", "3", "4", "5"];
const OVER_DAY_NAMES = { any: "any day", 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday" };
CODE[114] = withDefaults([
  ['    { id: "threshold",', `    { id: "entryDay", label: "Switch day", tip: "The weekday whose close the switch into the fund held when out waits for.\\nUntil that close it keeps the main fund. Any day switches at once.", text: "Switch to it only at the close of {}.", default: "any", options: ${JSON.stringify(OVER_DAYS.map(v => ({ value: v, label: v === "any" ? "any day" : "a " + OVER_DAY_NAMES[v] })))} },
    { id: "threshold",`, 'the threshold setting'],
  ['    const cost = (p.tradeCost || 0) / 100;\n', `    const cost = (p.tradeCost || 0) / 100;
    // The switch day (#114): "any", or a weekday, 1 (Monday) to 5 (Friday).
    const ENTRY_DAY = String(p.entryDay);
    if (!${JSON.stringify(OVER_DAYS)}.includes(ENTRY_DAY)) throw new Error("Switch day: no such choice, " + p.entryDay);
    const DAY_NAME = ${JSON.stringify(OVER_DAY_NAMES)}[ENTRY_DAY];
    const entryDayNumber = ${DAY_NUMBER_FN};
    const onEntryDay = (i) => ENTRY_DAY === "any" || String(((entryDayNumber(data.dates[i]) + 4) % 7 + 7) % 7) === ENTRY_DAY;
`, 'the cost line'],
  ['      if (median > 0 && px[i] > 0) want = over > thr ? p.park : p.asset;\n', `      // Over the line, the switch into the fund held when out waits for the switch day's close; the way back does not wait.
      const waiting = median > 0 && px[i] > 0 && over > thr && held !== p.park && !onEntryDay(i);
      if (median > 0 && px[i] > 0) want = over > thr && !waiting ? p.park : p.asset;
      if (waiting && !note) note = "over the line; " + (p.park === "cash" ? "cash" : p.park.toUpperCase()) + " at " + DAY_NAME + "'s close";
`, 'the holding decision'],
  ['        note = "price " + (over >= 0 ? "+" : "−") + Math.abs(over * 100).toFixed(1) + "% vs " + W + "d " + CN;\n',
   '        note = "price " + (over >= 0 ? "+" : "−") + Math.abs(over * 100).toFixed(1) + "% vs " + W + "d " + CN + (want === p.park && ENTRY_DAY !== "any" ? ", at " + DAY_NAME + "\'s close" : "");\n', 'the trade note'],
  ['          action: stretched ? (K === "cash" ? "Stay in cash" : "Buy " + K) : "Buy " + A,\n          note: stretched ? "price is more than " + (p.threshold || 0) + "% above its " + CN : "price is within the normal band",\n',
   '          action: stretched ? (held !== p.park ? "Hold " + A : K === "cash" ? "Stay in cash" : "Buy " + K) : "Buy " + A,\n          note: stretched ? "price is more than " + (p.threshold || 0) + "% above its " + CN + (held !== p.park ? "; " + K + " at the next " + DAY_NAME + "\'s close" : "") : "price is within the normal band",\n', 'the decision'],
  ['            sub: stretched ? "exceeded — out of " + A :', '            sub: stretched ? (held !== p.park ? "exceeded — " + K + " at the next " + DAY_NAME + "\'s close" : "exceeded — out of " + A) :', 'the sell trigger card'],
].reduce((text, [find, repl, what]) => replacedOnce(text, find, repl, `#114: #26's ${what}`), CODE[26]), { name: "Bare overextension, weekday switch", defaults: { park: "sqqq", entryDay: "2" } });
CODE[90] = withDefaults(CODE[90], { name: "Bare Volatility switch", defaults: { fund: "gld", signal: "gld", window: 320, level: 15.5, park: "soxl" } });
// #91 read on BRKB (SSO) over 550 (13) and 440 (260) days, under 1 (1.02), two days a switch (one close): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as defaults").
CODE[91] = withDefaults(CODE[91], { name: "Bare Volatility trend", defaults: { fund: "soxl", signal: "brkb", shortDays: 550, longDays: 440, level: 1, park: "gld", splitDays: true } });
// #92, #93 and #94 (28 November 2026, "set these defaults"):
//   #92, seven moved: SOXX's (QQQ's) 27-day (20) volatility, TQQQ under 37.5% (20%), SOXS (QLD) up to 41% (35%), SOXX
//   above (QQQ), checked at each week's last close (every close). With $80K and $3K a month on 2010-2025 81.9% a year,
//   max drawdown 51.4% (46.8%, 57.2% before; the map: 82.1%, 51.4% and 46.9%, 57.2%).
//   #93, eight moved: SOXL held (TQQQ) while SOXX's (QQQ's) 220-day (252) average daily return less the short rate (not
//   taken off) is more than 3.2 (2) times its 3-day (63) daily variance, GLD otherwise (QQQ), a switch at one close.
//   67.0%, 44.8% (30.3%, 57.0%; the map: 67.7%, 44.8% and 30.5%, 56.9%).
//   #94, four moved: the autocorrelation of QLD's (QQQ's) returns over 16 days (126) at or above −0.08 (0), GLD
//   otherwise (QQQ). 67.9%, 48.5% (20.9%, 70.9%; the map: 68.3%, 48.5% and 21.0%, 70.8%).
// #92 first level 37.8% (37.5%): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as defaults").
CODE[92] = withDefaults(CODE[92], { name: "Bare Volatility ladder", defaults: { signal: "soxx", window: 27, level1: 37.8, fundMid: "soxs", level2: 41, fundHigh: "soxx", when: "week" } });
// #93 GLD (SOXL) while QQQ’s (SOXX’s) 550-day (220) drift less the Fed rate is over 3.9 (3.2) times its 460-day (3) variance, SOXL while out (GLD): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these three as defaults").
CODE[93] = withDefaults(CODE[93], { name: "Bare Drift against drag", defaults: { fund: "gld", signal: "qqq", driftDays: 550, lessRate: true, multiple: 3.9, varDays: 460, park: "soxl", splitDays: false } });
CODE[94] = withDefaults(CODE[94], { name: "Bare Autocorrelation regime", defaults: { signal: "qld", window: 16, level: -0.08, park: "gld" } });
// #96 and #97 (28 November 2026, "set these two"):
//   #96, four moved: QLD held (TQQQ) unless the NFCI rose more than 0.06 (0.3) over 3 weeks (8), SOXL then (cash). With
//   $80K and $3K a month on 2010-2025 52.0% a year, max drawdown 54.4% (32.7%, 81.5% before; the map: 52.3%, 54.3% and
//   32.7%, 81.5%).
//   #97, three moved: GLD held (TQQQ) unless the Baa spread is above 2.1 points (3), SOXL then (cash). 52.5%, 72.5%
//   (30.4%, 81.5%; the map: 53.2%, 72.5% and 30.7%, 81.5%).
CODE[96] = withDefaults(CODE[96], { name: "Bare Credit change", defaults: { fund: "qld", weeks: 3, rise: 0.06, park: "soxl" } });
// #97 since 2 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"): above 2.14 (2.1), TQQQ then (SOXL).
CODE[97] = withDefaults(CODE[97], { name: "Bare Credit spread", defaults: { fund: "gld", level: 2.14, park: "tqqq" } });
// #95, #98 and #99 (28 November 2026, "set these three as default"):
//   #95, eleven moved: returns over 480 days (126); slots SOXX → TQQQ (QQQ → TQQQ), SSO → PSQ (SPY → SPXL), GLD → SOXL
//   (SOXX → SOXL), QQQ → SQQQ (GLD → GLD); the leader up more than 17% (0%), else SOXL (cash); every close (month end);
//   a switch at one close. With $80K and $3K a month on 2010-2025 101.9% a year, max drawdown 54.3% (22.4%, 88.8%
//   before; the map: 103.3%, 52.7% and 22.8%, 88.7%: the fall is April to August 2010, 51.6% with deposits on each
//   month's last close).
//   #98, three moved: TQQQ while the short rate is under 0.2% (4%), GLD otherwise (QLD), a switch at one close. 39.7%,
//   55.0% (36.0%, 80.6%; the map: 39.6%, 55.0% and 35.9%, 80.6%).
//   #99, four moved: SOXL bought (TQQQ) under an IBS of 0.208 (0.2; between the dropdown's steps, as the map picks, and
//   the sidebar shows it in its place: customParamOptionsWithCurrent), GLD between trades (cash), a switch at one close.
//   87.8%, 61.7% (51.3%, 42.2%; the map: 87.9%, 61.7% and 51.4%, 42.2%).
// #95 since 2 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set these two as default"): cash while SSO leads (PSQ), TQQQ while GLD leads (SOXL), up more than 17.2% (17%).
const FOUR_WAY_PICK = { lookback: 480, sig1: "soxx", sig2: "sso", hold2: "cash", sig3: "gld", hold3: "tqqq", sig4: "qqq", hold4: "sqqq", level: 17.2, park: "soxl", when: "day", splitDays: false };
CODE[95] = withDefaults(CODE[95], { name: "Bare Four-way rotation", defaults: FOUR_WAY_PICK });
// #270 started where #95 stands, without its fourth slot (QQQ leads: SQQQ) (11 December 2026: asked which three funds,
// the answer was SOXX, SSO and GLD, the slots whose loss costs #95 most). Since 12 December 2026 its defaults are the
// user's pick on the map of 2010-2025 ("set this as default"), fitted and shipped at a 0.02% trading cost, six settings
// moved (the start ones in brackets): returns over 130 days (480), TQQQ while SPXL leads (SOXX), SQQQ while BRKB leads
// (cash while SSO leads), the leader up more than 6.5% (17.2%), else BRKB (SOXL). The map: 78.5% a year, max drawdown
// 55.6%; a setting 10% off, at worst 39.9% and 70.2%.
CODE[270] = withDefaults(CODE[270], { name: "Bare Three-way rotation", defaults: { lookback: 130, sig1: "spxl", hold1: "tqqq", sig2: "brkb", hold2: "sqqq", sig3: "gld", hold3: "tqqq", level: 6.5, park: "brkb", when: "day", splitDays: false } });
// #271 started where #95 stands, without its third and fourth slots (TQQQ while SOXX leads, cash while SSO leads, the
// leader up more than 17.2% over 480 days, else SOXL). Since 12 December 2026 its defaults are the user's pick on the
// map of 2010-2025 ("set this as defaylt"), fitted and shipped at a 0.02% trading cost, six settings moved (the start
// ones in brackets): returns over 46 days (480), TQQQ while SPY leads (SOXX), SQQQ while BRKB leads (cash while SSO
// leads), the leader up more than 8.5% (17.2%), else TQQQ (SOXL). The map: 84.7% a year, max drawdown 69.9% (55.1%,
// 69.7%); a setting 10% off, at worst 51.6% and 74.4%.
CODE[271] = withDefaults(CODE[271], { name: "Bare Two-way rotation", defaults: { lookback: 46, sig1: "spy", hold1: "tqqq", sig2: "brkb", hold2: "sqqq", level: 8.5, park: "tqqq", when: "day", splitDays: false } });
CODE[98] = withDefaults(CODE[98], { name: "Bare Short rate", defaults: { level: 0.2, park: "gld", splitDays: false } });
// #99 sell over 0.78 (0.8), cash between trades (GLD): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these two as default").
CODE[99] = withDefaults(CODE[99], { name: "Bare IBS", defaults: { fund: "soxl", buyAt: 0.208, sellAt: 0.78, park: "cash", splitDays: false } });
// #100, #101 and #102 (29 November 2026, "set these three as default"):
//   #100, four moved: 5.75 times the cushion (3), the floor at 64% of the peak (80%), the rest in SQQQ (cash), a switch
//   at one close. With $80K and $3K a month on 2010-2025 55.2% a year, max drawdown 45.4% (14.7%, 20.5% before; the
//   map: 55.9%, 45.4% and 14.8%, 20.5%). The trap, on its card: below the floor it holds only SQQQ, which decays, so
//   it can stay there; $100K once fell under the floor for good on 13 September 2010 and ended at $1 (−51.5% a year).
//   #101, six moved: QLD held (TQQQ) while TQQQ's (QQQ's) ADX over 5 days (14) is above 37 (20), either way (up only),
//   SOXL otherwise (cash). 63.4%, 57.9% (9.3%, 52.2%; the map: 63.9%, 57.9% and 9.2%, 52.1%).
//   #102, five moved: SOXL's (QQQ's) efficiency ratio over 17 days (20) above 0.1 (0.3), either way (up only), SOXL
//   otherwise (cash). 71.9%, 66.0% (15.2%, 25.3%; the map: 72.5%, 66.0% and 15.3%, 25.3%).
// Since 1 December 2026 the user's next pick on the map ("set this as default"): GLD (TQQQ), 7 × (account − floor)
// (5.75), the floor at 87% of the high (64%), reset at every close (each week's last), the rest in SOXL (SQQQ). $100K
// once on 2010-2025: 49.2% a year, max drawdown 51.1%, as the map says (−51.5%, 100% before). Under the floor it is all
// SOXL: 22 September to 20 November 2026 it fell 76.5%.
// #100 QQQ (GLD) at 8 (7) × (account − floor), the floor 86% (87%) of the peak, two days a switch (one close): since 3 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these defaults").
CODE[100] = withDefaults(CODE[100], { name: "Bare CPPI", defaults: { fund: "qqq", multiplier: 8, floor: 86, when: "day", park: "soxl", splitDays: true } });
CODE[101] = withDefaults(CODE[101], { name: "Bare ADX", defaults: { fund: "qld", signal: "tqqq", days: 5, level: 37, direction: false, park: "soxl" } });
// #102 SOXS (TQQQ) while BRKB’s (SOXL’s) 45-day (17) ratio is above 0.22 (0.1) and up (either way), TQQQ while out (SOXL): since 2 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these two as default").
CODE[102] = withDefaults(CODE[102], { name: "Bare Efficiency ratio", defaults: { fund: "soxs", signal: "brkb", window: 45, level: 0.22, needRise: true, park: "tqqq" } });
// #103, #104 and #105 (29 November 2026, "set these defaults"):
//   #103, four moved: TQQQ while SPY (QQQ) is above its SAR with step 0.1 (0.02) and cap 0.46 (0.2), SOXL otherwise
//   (cash). With $80K and $3K a month on 2010-2025 75.7% a year, max drawdown 65.8% (25.3%, 60.1% before; the map:
//   75.8%, 65.8% and 25.5%, 60.0%).
//   #104, five moved: QQQ held (TQQQ) while SOXL's (QQQ's) 600-day (252) high is at most 195 (60) trading days old, SOXL
//   otherwise (cash) until a new high. 57.6%, 54.3% (29.3%, 69.9%; the map: 58.0%, 52.7% and 29.5%, 69.9%: the fall is
//   April to August 2010, 51.6% with deposits on each month's last close).
//   #105, five moved: SOXL held (TQQQ) unless QID's (TQQQ's) worst day over 2 days (20) is below −1% (−10%), TQQQ then
//   (cash). 74.8%, 65.6% (37.7%, 71.2%; the map: 74.6%, 65.6% and 37.9%, 71.2%).
CODE[103] = withDefaults(CODE[103], { name: "Bare Parabolic SAR", defaults: { signal: "spy", step: 0.1, cap: 0.46, park: "soxl" } });
// #104 GLD (QQQ) while SPXL’s (SOXL’s) highest close of all days so far (600) is at most 85 (195) days old, TQQQ while out (SOXL): since 3 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these two as defaults").
CODE[104] = withDefaults(CODE[104], { name: "Bare Days since the high", defaults: { fund: "gld", signal: "spxl", window: 0, age: 85, park: "tqqq" } });
// #105 TQQQ (SOXL) unless SOXL’s (QID’s) worst day over 18 days (2) is below −13% (−1%), GLD while out (TQQQ), one close (two days): since 3 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these two as defaults").
CODE[105] = withDefaults(CODE[105], { name: "Bare Worst day", defaults: { fund: "tqqq", signal: "soxl", window: 18, fall: -13, park: "gld", splitDays: false } });
// #106 and #107 (29 November 2026, "set these two new"):
//   #106, four moved: QLD (GLD) against TQQQ (SPY), the ratio against its 2-day (200) average, SOXL while out (cash):
//   TQQQ unless QLD/TQQQ rose at the close, that is unless the Nasdaq fell. With $80K and $3K a month on 2010-2025 80.7%
//   a year, max drawdown 63.6% (5.2%, 74.8% before; the map: 81.6%, 63.6% and 4.9%, 74.7%).
//   #107, four moved: QLD's (QQQ's) daily returns, drift 0.59% (0.1%), alarm at 0.5% (5%), SOXL while out (cash).
//   104.3%, 57.6% (18.3%, 81.4%; the map: 104.9%, 57.6% and 18.6%, 81.4%).
// #106 TQQQ unless BRKB’s (QLD’s) own 46-day (2) return is above 8.5% (its ratio to TQQQ above its average by 5%), SQQQ then (SOXL), one close (two days): since 3 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these defaults").
CODE[106] = withDefaults(CODE[106], { name: "Bare Two-fund ratio switch", defaults: { signal: "brkb", mode: "return", riskFund: "tqqq", window: 46, level: 8.5, park: "sqqq", splitDays: false } });
// #107 read on TQQQ (QLD), drift 0.592% (0.59%), alarm 2% (0.5%): since 3 December 2026 the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at
// 0.02% ("set these defaults").
CODE[107] = withDefaults(CODE[107], { name: "Bare CUSUM", defaults: { signal: "tqqq", drift: 0.592, threshold: 2, park: "soxl" } });
// ===== #135-#144 "Bare test - …": rules from published research (the user, 3 December 2026: "surf the web and list most
// promising 20 candidates for bare strategies, that are genuinely new and don't overlap too much with existing bare
// strategies, I want to see a genuine edge in them", then of that list: "let's do all strong and medium and #16, remember
// to start them with bare test, also remember to include options at relevant places, so it's easy to fit them and see").
// Each at the paper's settings until the user fits it; every fund, window, level and choice is a setting. Intraday
// momentum (the list's #1) waits for the 3:30 pm prices in the data. The papers are named on each card.

// #135 Downside volatility (Wang and Yan, J. Banking & Finance 2021): in while the signal's downside swing, the root
// of the mean of its squared down days (up days count as 0) on a yearly scale, is under the level.
CODE[135] = bareReading({
  name: BT + "Downside volatility",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {}'s downside swing", "qqq", BT_SIGNAL_OPTIONS, "The fund the rule watches.\nDownside swing: how big its down days are; up days count as 0.\nExample: −2%, +3%, −1%, +2% is a downside swing of 1.1% a day, 18% a year."),
    btNum("window", "Over (days)", "How many trading days back it looks.\n21 is a month, the paper's window.", "over the last {} days", 21, BT_DAYS),
    btNum("level", "Is under (%)", "Hold the fund while the downside swing, as a yearly rate, is under this.", "is under {} a year.", 15, btSweep(btSteps(2, 60, 0.5), btSteps(62, 150, 2)), "%")],
  unit: "%", icon: "activity",
  panel: '"Downside swing of " + SIG_NAME', readLabel: 'SIG_NAME + " downside swing, " + W + " days"', levelLabel: '"Level"',
  column: ["Downside swing", "The signal fund's downside swing over the window, a yearly rate in percent: up days count as 0."],
  setup: `
    const W = Math.max(2, Math.round(+p.window) || 21), LEVEL = +p.level || 0;
    // Prefix sums of the squared down-day log returns (up days as 0), and of the days with a return.
    const dn = new Float64Array(p.endIdx + 2), days = new Float64Array(p.endIdx + 2);
    for (let i = 0; i <= p.endIdx; i++) {
      const ok = i > 0 && S[i] > 0 && S[i - 1] > 0, r = ok ? Math.log(S[i] / S[i - 1]) : 0;
      dn[i + 1] = dn[i] + (r < 0 ? r * r : 0); days[i + 1] = days[i] + (ok ? 1 : 0);
    }
    const readingAt = (i) => { const a = i - W + 1; return a >= 1 && days[i + 1] - days[a] === W ? Math.sqrt((dn[i + 1] - dn[a]) / W * 252) * 100 : null; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while " + SIG_NAME + "\'s downside swing over the last " + W + " days is under " + LEVEL + "% a year.\\nUp days count as 0, so a rise with big up days stays in.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the downside swing is under " + LEVEL + "%"', outNote: '"the downside swing is at or over " + LEVEL + "%"',
});
// #135 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default, just call it bare - downside volatility"), five moved: GLD held (TQQQ) while GLD's (QQQ's)
// downside swing over 280 days (21) is under 10.5% a year (15%), TQQQ while out (cash). The map: 52.2% a year, max
// drawdown 43.1% (31.1%, 41.5%).
CODE[135] = withDefaults(CODE[135], { name: "Bare - Downside volatility", defaults: { fund: "gld", signal: "gld", window: 280, level: 10.5, park: "tqqq" } });

// #136 Fed-cycle weeks (Cieslak, Morse and Vissing-Jorgensen, J. Finance 2019): the trading days around each
// scheduled FOMC meeting counted in weeks, week 0 the day before the meeting to three days after, week 1 the next
// five, and so on; in during the even weeks (or the odd ones, as a setting). The meeting days: every scheduled FOMC
// meeting from 1994 to December 2026, its last day, from the Fed's calendars (federalreserve.gov fomccalendars.htm and
// fomchistorical<year>.htm, gathered for the calendar study of 2 December 2026), the 30 of 1994-1999 without a statement
// included. Before 1994 there is no list: no reading, so the out holding. Meetings after December 2026 are to be added.
const FOMC_MEETINGS = ["1994-02-04", "1994-03-22", "1994-05-17", "1994-07-06", "1994-08-16", "1994-09-27", "1994-11-15", "1994-12-20", "1995-02-01", "1995-03-28", "1995-05-23", "1995-07-06", "1995-08-22", "1995-09-26", "1995-11-15", "1995-12-19", "1996-01-31", "1996-03-26", "1996-05-21", "1996-07-03", "1996-08-20", "1996-09-24", "1996-11-13", "1996-12-17", "1997-02-05", "1997-03-25", "1997-05-20", "1997-07-02", "1997-08-19", "1997-09-30", "1997-11-12", "1997-12-16", "1998-02-04", "1998-03-31", "1998-05-19", "1998-07-01", "1998-08-18", "1998-09-29", "1998-11-17", "1998-12-22", "1999-02-03", "1999-03-30", "1999-05-18", "1999-06-30", "1999-08-24", "1999-10-05", "1999-11-16", "1999-12-21", "2000-02-02", "2000-03-21", "2000-05-16", "2000-06-28", "2000-08-22", "2000-10-03", "2000-11-15", "2000-12-19", "2001-01-31", "2001-03-20", "2001-05-15", "2001-06-27", "2001-08-21", "2001-10-02", "2001-11-06", "2001-12-11", "2002-01-30", "2002-03-19", "2002-05-07", "2002-06-26", "2002-08-13", "2002-09-24", "2002-11-06", "2002-12-10", "2003-01-29", "2003-03-18", "2003-05-06", "2003-06-25", "2003-08-12", "2003-09-16", "2003-10-28", "2003-12-09", "2004-01-28", "2004-03-16", "2004-05-04", "2004-06-30", "2004-08-10", "2004-09-21", "2004-11-10", "2004-12-14", "2005-02-02", "2005-03-22", "2005-05-03", "2005-06-30", "2005-08-09", "2005-09-20", "2005-11-01", "2005-12-13", "2006-01-31", "2006-03-28", "2006-05-10", "2006-06-29", "2006-08-08", "2006-09-20", "2006-10-25", "2006-12-12", "2007-01-31", "2007-03-21", "2007-05-09", "2007-06-28", "2007-08-07", "2007-09-18", "2007-10-31", "2007-12-11", "2008-01-30", "2008-03-18", "2008-04-30", "2008-06-25", "2008-08-05", "2008-09-16", "2008-10-29", "2008-12-16", "2009-01-28", "2009-03-18", "2009-04-29", "2009-06-24", "2009-08-12", "2009-09-23", "2009-11-04", "2009-12-16", "2010-01-27", "2010-03-16", "2010-04-28", "2010-06-23", "2010-08-10", "2010-09-21", "2010-11-03", "2010-12-14", "2011-01-26", "2011-03-15", "2011-04-27", "2011-06-22", "2011-08-09", "2011-09-21", "2011-11-02", "2011-12-13", "2012-01-25", "2012-03-13", "2012-04-25", "2012-06-20", "2012-08-01", "2012-09-13", "2012-10-24", "2012-12-12", "2013-01-30", "2013-03-20", "2013-05-01", "2013-06-19", "2013-07-31", "2013-09-18", "2013-10-30", "2013-12-18", "2014-01-29", "2014-03-19", "2014-04-30", "2014-06-18", "2014-07-30", "2014-09-17", "2014-10-29", "2014-12-17", "2015-01-28", "2015-03-18", "2015-04-29", "2015-06-17", "2015-07-29", "2015-09-17", "2015-10-28", "2015-12-16", "2016-01-27", "2016-03-16", "2016-04-27", "2016-06-15", "2016-07-27", "2016-09-21", "2016-11-02", "2016-12-14", "2017-02-01", "2017-03-15", "2017-05-03", "2017-06-14", "2017-07-26", "2017-09-20", "2017-11-01", "2017-12-13", "2018-01-31", "2018-03-21", "2018-05-02", "2018-06-13", "2018-08-01", "2018-09-26", "2018-11-08", "2018-12-19", "2019-01-30", "2019-03-20", "2019-05-01", "2019-06-19", "2019-07-31", "2019-09-18", "2019-10-30", "2019-12-11", "2020-01-29", "2020-04-29", "2020-06-10", "2020-07-29", "2020-09-16", "2020-11-05", "2020-12-16", "2021-01-27", "2021-03-17", "2021-04-28", "2021-06-16", "2021-07-28", "2021-09-22", "2021-11-03", "2021-12-15", "2022-01-26", "2022-03-16", "2022-05-04", "2022-06-15", "2022-07-27", "2022-09-21", "2022-11-02", "2022-12-14", "2023-02-01", "2023-03-22", "2023-05-03", "2023-06-14", "2023-07-26", "2023-09-20", "2023-11-01", "2023-12-13", "2024-01-31", "2024-03-20", "2024-05-01", "2024-06-12", "2024-07-31", "2024-09-18", "2024-11-07", "2024-12-18", "2025-01-29", "2025-03-19", "2025-05-07", "2025-06-18", "2025-07-30", "2025-09-17", "2025-10-29", "2025-12-10", "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09"];
CODE[136] = bareReading({
  name: BT + "Fed-cycle weeks",
  params: [btFundParam("Hold {}"),
    btChoice("weeks", "Weeks held", "Week 0: the day before a Fed meeting to three days after. Week 1: the next five trading days, and so on to the next meeting.\nThe paper: stocks earned their whole premium in weeks 0, 2, 4 and 6.", "in the {} weeks of the Fed's meeting cycle.", "even", [{ value: "even", label: "even" }, { value: "odd", label: "odd" }]),
    btNum("shift", "Week start (days)", "Moves the weeks later (or earlier, below 0) by this many trading days.\n0: week 0 starts the day before the meeting, as the paper counts.", "The weeks start {} trading days from the paper's count.", 0, btSteps(-3, 3, 1))],
  unit: "num", decimals: 0, icon: "calendar",
  panel: '"Week of the Fed cycle"', readLabel: '"Week since the Fed meeting"',
  column: ["Week", "The week of the Fed's meeting cycle at this close: 0 around the meeting, then one more every five trading days."],
  rest: '"cash"',
  setup: `
    const MEETINGS = ${JSON.stringify(FOMC_MEETINGS)}, EVEN = (p.weeks || "even") === "even", SHIFT = Math.round(+p.shift || 0);
    // The row of each meeting day; days after the data's last row are left out.
    const meetingRows = MEETINGS.map(d => data.dates.indexOf(d)).filter(k => k >= 0);
    // The week at row i: from the latest meeting m at or before row i + 1 − SHIFT, floor((i − m + 1 − SHIFT) / 5).
    const weekAt = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = 0, k = -1; i <= p.endIdx; i++) {
      while (k + 1 < meetingRows.length && meetingRows[k + 1] <= i + 1 - SHIFT) k++;
      if (k >= 0) weekAt[i] = Math.floor((i - meetingRows[k] + 1 - SHIFT) / 5);
    }
    const readingAt = (i) => (weekAt[i] === weekAt[i] ? weekAt[i] : null);
    const levelAt = (i) => null;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const w = readingAt(i); inAt[i] = w !== null && (w % 2 === 0) === EVEN ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " in the " + (EVEN ? "even" : "odd") + " weeks of the Fed\'s meeting cycle: week 0 is the day before a meeting to three days after, week 1 the next five trading days.\\nIn the other weeks hold " + OUT_NAME + ". Meetings from 1994 to December 2026; before 1994 there is no reading."',
  inNote: '(EVEN ? "an even" : "an odd") + " week of the Fed cycle"', outNote: '(EVEN ? "an odd" : "an even") + " week of the Fed cycle"',
});
// #136 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this"), two moved: QLD held (TQQQ) in the even weeks and QLD while out (cash). The same fund both ways, so it holds
// QLD on every close: QLD bought and held, the weeks moving nothing. The map: 31.2% a year, max drawdown 63.7% (18.3%, 63.4%).
CODE[136] = withDefaults(CODE[136], { name: "Bare - Fed-cycle weeks", defaults: { fund: "qld", park: "qld" } });

// #137 Fed direction (Jensen, Mercer and Johnson, JFE 1996; Conover et al., FAJ 2005): the last move of the Fed's rate,
// a rise or fall of at least the step over the days set, decides; in after a cut (or a hike, as a setting) until the
// next move the other way. The rate: data.shortRate, the Fed funds effective rate from 1954.
CODE[137] = bareReading({
  name: BT + "Fed direction",
  params: [btFundParam("Hold {}"),
    btChoice("after", "After a", "Cut: hold the fund from a fall of the Fed's rate until the next rise.\nHike: the other way round.", "after a Fed rate {}", "cut", [{ value: "cut", label: "cut" }, { value: "hike", label: "hike" }]),
    btNum("step", "A move is at least (points)", "How far the rate must move to count as a cut or a hike.\nThe Fed moves in steps of 0.25.\nThe daily rate wobbles by a few hundredths, so a small step reads noise.", "of at least {} percentage points", 0.25, btSteps(0.05, 2, 0.05)),
    btNum("days", "Over (days)", "How many trading days the move is measured over: today's rate against the rate that many days back.", "over {} trading days, until the next move the other way.", 21, BT_DAYS)],
  unit: "num", decimals: 2, icon: "percent",
  panel: '"Fed rate move"', readLabel: '"Fed rate change over " + D + " days"', levelLabel: 'AFTER_CUT ? "Cut level" : "Hike level"',
  column: ["Rate change", "The Fed's rate today less its rate the days set back, in percentage points."],
  lines: '[{ key: "fedRate", label: "Fed rate", unit: "%", group: "Fed rate", tall: false, linear: true }]',
  row: `          ...(isFinite(R[i]) ? { fedRate: R[i] } : {}),`,
  setup: `
    const R = data.shortRate;
    if (!R) throw new Error("The rule needs the Fed's rate (data.shortRate)");
    const STEP = Math.abs(+p.step) || 0.25, D = Math.max(1, Math.round(+p.days) || 21), AFTER_CUT = (p.after || "cut") === "cut";
    const readingAt = (i) => (i - D >= 0 && isFinite(R[i]) && isFinite(R[i - D]) ? R[i] - R[i - D] : null);
    const levelAt = (i) => (AFTER_CUT ? -STEP : STEP);
    // The last move: 1 a hike, -1 a cut, 0 none seen yet.
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, last = 0; i <= p.endIdx; i++) {
      const c = readingAt(i);
      if (c !== null && c >= STEP - 1e-9) last = 1; else if (c !== null && c <= -STEP + 1e-9) last = -1;
      inAt[i] = last === (AFTER_CUT ? -1 : 1) ? 1 : 0;
    }`,
  tip: '"Hold " + FUND_NAME + " from a " + (AFTER_CUT ? "cut" : "hike") + " of the Fed\'s rate, a " + (AFTER_CUT ? "fall" : "rise") + " of at least " + STEP + " points over " + D + " trading days, until the next move the other way.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the last Fed move was a " + (AFTER_CUT ? "cut" : "hike")', outNote: '"the last Fed move was a " + (AFTER_CUT ? "hike" : "cut") + ", or none yet"',
});
// #137 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this"), three moved: a move of at least 0.05 points (0.25) over 17 trading days (21), GLD while out (cash). At
// 0.05 the effective rate's daily drift counts as a move, so it turned 93 times in 2010-2025, mostly without a Fed
// decision. The map: 42.4% a year, max drawdown 58.0% (29.3%, 69.9%).
CODE[137] = withDefaults(CODE[137], { name: "Bare - Fed direction", defaults: { step: 0.05, days: 17, park: "gld" } });

// #138 Relative short rate (Campbell 1991, Hodrick 1992; Ang and Bekaert, RFS 2007): the Fed's rate minus its own
// average over the window; in while that is under the level. "Minus" since 3 December 2026: "less" read as "less than"
// (the user, at the sentence: "the fuck is written in here").
CODE[138] = bareReading({
  name: BT + "Relative short rate",
  params: [btFundParam("Hold {}"),
    btNum("window", "Average over (days)", "How many trading days the rate's average covers.\n252 is the paper's 12 months.", "while the Fed's rate minus its average over the last {} days", 252, BT_DAYS),
    btNum("level", "Is under (points)", "Hold the fund while the rate minus its average is under this.\n0: while the rate is under its average.\n−1: while it is more than 1 point under it, as after fast cuts. Example: on 17 March 2020 the rate was 0.25% and its 504-day average 2.00%: −1.75.\nAbove 0 leaves room for a small rise.", "is under {} percentage points.", 0, btSteps(-3, 3, 0.05))],
  unit: "num", decimals: 2, icon: "percent",
  panel: '"Fed rate against its average"', readLabel: '"Fed rate minus its " + W + "-day average"', levelLabel: '"Level"',
  column: ["Rate gap", "The Fed's rate minus its average over the window, in percentage points."],
  lines: '[{ key: "fedRate", label: "Fed rate", unit: "%", group: "Fed rate", tall: false, linear: true }]',
  row: `          ...(isFinite(R[i]) ? { fedRate: R[i] } : {}),`,
  setup: `
    const R = data.shortRate;
    if (!R) throw new Error("The rule needs the Fed's rate (data.shortRate)");
    const W = Math.max(2, Math.round(+p.window) || 252), LEVEL = +p.level || 0;
    const sum = new Float64Array(p.endIdx + 2), have = new Float64Array(p.endIdx + 2);
    for (let i = 0; i <= p.endIdx; i++) { const ok = isFinite(R[i]); sum[i + 1] = sum[i] + (ok ? R[i] : 0); have[i + 1] = have[i] + (ok ? 1 : 0); }
    const readingAt = (i) => { const a = i - W + 1; return a >= 0 && have[i + 1] - have[a] === W ? R[i] - (sum[i + 1] - sum[a]) / W : null; };
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const g = readingAt(i); inAt[i] = g !== null && g < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while the Fed\'s rate minus its average over the last " + W + " days is under " + LEVEL + " points.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the rate minus its average is under " + LEVEL', outNote: '"the rate minus its average is at or over " + LEVEL',
});
// #138 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this"), four moved: SOXL held (TQQQ) while the rate is more than 1.05 points (0) under its 504-day average (252),
// QQQ while out (cash). SOXL only after fast cuts: 18 March 2020 to 11 February 2021 and 15 to 29 December 2025; QQQ on
// 3,782 of 4,025 closes. The map: 32.7% a year, max drawdown 35.1% (22.2%, 69.9%).
// Named "Bare - Fed rate against its average" the same day (the user: "general enough but still clear enough").
CODE[138] = withDefaults(CODE[138], { name: "Bare - Fed rate against its average", defaults: { fund: "soxl", window: 504, level: -1.05, park: "qqq" } });

// #139 Momentum turning points (Goulding, Harvey and Mazzoleni, JFE 2023): a slow and a fast return of the signal
// say one of four states: both up (bull), both down (bear), slow up and fast down (correction), slow down and fast up
// (rebound); each state holds its own fund.
const btStateFund = (id, label, tip, text, def) => btChoice(id, label, tip, text, def, BT_OUT_OPTIONS);
CODE[139] = `{
  name: "${BT}Momentum turning points",
  params: [
${btSignalParam("Read {}'s returns")}
${btNum("slowDays", "Slow return over (days)", "The slow return: over this many trading days.\n252 is the paper's 12 months.", "over the last {} days (slow)", 252, BT_DAYS)}
${btNum("fastDays", "Fast return over (days)", "The fast return: over this many trading days.\n42 is the paper's 2 months.", "and {} days (fast).", 42, BT_DAYS)}
${btStateFund("fundBull", "Both up", "The fund held while both returns are up.", "Both up: hold {}.", "tqqq")}
${btStateFund("fundCorrection", "Slow up, fast down", "A correction: the slow return is up and the fast one down.\nThe paper: staying in paid in US stocks.", "Slow up, fast down: {}.", "qld")}
${btStateFund("fundRebound", "Slow down, fast up", "A rebound: the slow return is down and the fast one up.\nThe paper: getting back in paid.", "Slow down, fast up: {}.", "qld")}
${btStateFund("fundBear", "Both down", "The fund held while both returns are down.", "Both down: {}.", "cash")}
${btWhenParam("Checked at {}.", "month")}
    ${mixCostParams("Yearly rate earned on money held in cash.")}
  ],
  columns: [
    { key: "slow", label: "Slow return", tip: "The signal fund's slow return at the last check, in percent." },
    { key: "fast", label: "Fast return", tip: "The signal fund's fast return at the last check, in percent." },
    { key: "state", label: "State", tip: "Bull (both up), correction (slow up, fast down), rebound (slow down, fast up) or bear (both down), at the last check." }
  ],
  run(data, p) {
    const log = [], SIG = p.signal || "qqq", S = data[SIG], SIG_NAME = SIG.toUpperCase();
    if (!S) throw new Error("No prices for " + SIG_NAME + " (data." + SIG + ")");
    const FUNDS = { bull: p.fundBull || "tqqq", correction: p.fundCorrection || "qld", rebound: p.fundRebound || "qld", bear: p.fundBear || "cash" };
    for (const state of Object.keys(FUNDS)) if (FUNDS[state] !== "cash" && !data[FUNDS[state]]) throw new Error("No prices for " + FUNDS[state].toUpperCase() + " (data." + FUNDS[state] + ")");
${BT_MIX_HEAD}
    const SLOW = Math.max(1, Math.round(+p.slowDays) || 252), FAST = Math.max(1, Math.round(+p.fastDays) || 42);
    const retAt = (i, L) => (i - L >= 0 && S[i] > 0 && S[i - L] > 0 ? S[i] / S[i - L] - 1 : null);
    const stateAt = (i) => { const s = retAt(i, SLOW), f = retAt(i, FAST); if (s === null || f === null) return null; return s > 0 ? (f > 0 ? "bull" : "correction") : (f > 0 ? "rebound" : "bear"); };
    const nameOf = (f) => (f === "cash" ? "cash" : f.toUpperCase());
    const whyOf = (i, st) => SIG_NAME + " " + pct(retAt(i, SLOW)) + " over " + SLOW + " days and " + pct(retAt(i, FAST)) + " over " + FAST + " at " + WHEN_SAID + ": " + st + ", " + nameOf(FUNDS[st]);
    let state = null, at = null;
    for (let j = p.startIdx - 1; j >= 0; j--) if (isCheck(j)) { state = stateAt(j); at = j; break; }
    let applied = null, waiting = false, pendingKey = null, why = state === null ? "no full slow return yet: in cash" : whyOf(at, state) + " (before the Entry)";
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      let rebalance = false;
      if (isCheck(i)) { const st = stateAt(i); if (st !== null && st !== state) why = whyOf(i, st); if (st !== null) { state = st; at = i; } }
      const fund = state === null ? "cash" : FUNDS[state], target = fund === "cash" ? {} : { [fund]: 1 };
${btMixLoop(`          slow: at === null ? null : retAt(at, SLOW) * 100, fast: at === null ? null : retAt(at, FAST) * 100, state: state,`)}
    }
    return { log, holdings, lines: [{ key: "slow", label: SIG_NAME + " " + SLOW + "-day return", unit: "%" }, { key: "fast", label: SIG_NAME + " " + FAST + "-day return", unit: "%" }] };
  }
}`;
// A pick for an entry whose test copies (the 7-21 and 6-25 sets, at the end of this file) were made before it: the pick
// becomes its defaults, and BARE_COPIED_AT keeps the values those settings had until then, which its copies go on
// taking. A copy's own pick names only the settings it moved on its map, so the rest must stay what they were there.
// A later pick of the same entry leaves the values first kept.
const BARE_COPIED_AT = {};
function pickAfterCopies(n, name, pick) {
  BARE_COPIED_AT[n] = { ...Object.fromEntries(Object.keys(pick).map(id => [id, hostDefault(CODE[n], id)])), ...BARE_COPIED_AT[n] };
  CODE[n] = withDefaults(CODE[n], { name, defaults: pick });
}
// #139 since 12 December 2026: the user's pick on the map of 2010-2025 ("set this as default, remove test from title",
// then "sorry, set this instead" with a second map), fitted at a 0.1% trading cost and shipped at 0.02%, with SSO, SOXL,
// SOXS, PSQ and QID left out of the fit. Six settings moved (the paper's in brackets): the slow return over 48 days
// (252), the fast over 63 (42), SQQQ when slow up and fast down (QLD), BRKB when slow down and fast up (QLD), TQQQ when
// both down (cash), a switch at one close (two). The map: 66.2% a year, max drawdown 58.1%; a setting 10% off, at worst
// 48.2% and 75.8%.
pickAfterCopies(139, "Bare - Momentum turning points", { slowDays: 48, fastDays: 63, fundCorrection: "sqqq", fundRebound: "brkb", fundBear: "tqqq", splitDays: false });

// The day's unusualness across several funds (Kritzman and Li, FAJ 2010): each day's moves (log returns of prices,
// changes of a spread) against their means and covariance over the W days before it, as a Mahalanobis distance, and the
// same with the correlations set to 0 (Kinlaw and Turkington, J. Asset Management 2014). Both are divided by the
// number of series, so a typical day reads about 1. NaN until W full days of every series are there, and on a day after
// a window in which a series never moved: its variance is 0, so there is no normal to measure the day against.
// That is counted exactly, move by move: the running sums leave a rounding remainder of about 1e-19 where the variance
// is 0, which passed the singular check and read ±1e13 (the user, 3 December 2026, at turbulence with the Fed's rate
// in: "what are those strange readings"; the Fed's rate stood still for every one of the 252 days before the cut of
// September 2024).
function btTurbulence(series, W, to) {
  const n = series.length, x = series.map(({ v, rate }) => {
    const out = new Float64Array(to + 1).fill(NaN);
    for (let i = 1; i <= to; i++) { const a = v[i - 1], b = v[i]; if (rate ? isFinite(a) && isFinite(b) : a > 0 && b > 0) out[i] = rate ? b - a : Math.log(b / a); }
    return out;
  });
  const full = new Float64Array(to + 1).fill(NaN), diag = new Float64Array(to + 1).fill(NaN);
  const ok = (i) => { for (let k = 0; k < n; k++) if (!(x[k][i] === x[k][i])) return false; return true; };
  const s1 = new Float64Array(n), s2 = new Float64Array(n * n), moved = new Int32Array(n);
  let count = 0;
  const add = (i, sign) => { for (let a = 0; a < n; a++) { s1[a] += sign * x[a][i]; if (x[a][i] !== 0) moved[a] += sign; for (let b = 0; b < n; b++) s2[a * n + b] += sign * x[a][i] * x[b][i]; } count += sign; };
  const m = new Float64Array(n * 2 * n), d = new Float64Array(n);
  for (let i = 1; i <= to; i++) {
    // The window: rows i − W to i − 1, every series there.
    if (i - 1 >= 1 && ok(i - 1)) add(i - 1, 1);
    if (i - 1 - W >= 1 && ok(i - 1 - W)) add(i - 1 - W, -1);
    if (count !== W || !ok(i) || moved.some(k => k === 0)) continue;
    // The covariance, inverted by Gauss-Jordan on [C | I].
    for (let a = 0; a < n; a++) for (let b = 0; b < 2 * n; b++) m[a * 2 * n + b] = b < n ? (s2[a * n + b] - s1[a] * s1[b] / W) / (W - 1) : (b - n === a ? 1 : 0);
    let singular = false;
    for (let c = 0; c < n && !singular; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r * 2 * n + c]) > Math.abs(m[piv * 2 * n + c])) piv = r;
      if (!(Math.abs(m[piv * 2 * n + c]) > 1e-18)) { singular = true; break; }
      if (piv !== c) for (let b = 0; b < 2 * n; b++) { const t = m[c * 2 * n + b]; m[c * 2 * n + b] = m[piv * 2 * n + b]; m[piv * 2 * n + b] = t; }
      const inv = 1 / m[c * 2 * n + c]; for (let b = 0; b < 2 * n; b++) m[c * 2 * n + b] *= inv;
      for (let r = 0; r < n; r++) if (r !== c) { const f = m[r * 2 * n + c]; if (f) for (let b = 0; b < 2 * n; b++) m[r * 2 * n + b] -= f * m[c * 2 * n + b]; }
    }
    if (singular) continue;
    for (let a = 0; a < n; a++) d[a] = x[a][i] - s1[a] / W;
    let q = 0, qd = 0;
    for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) q += d[a] * m[a * 2 * n + n + b] * d[b]; qd += d[a] * d[a] / ((s2[a * n + a] - s1[a] * s1[a] / W) / (W - 1)); }
    full[i] = q / n; diag[i] = qd / n;
  }
  return { full, diag };
}
// The series a turbulence rule reads: the funds set, plus the Baa credit spread when that is on. The Fed's rate was in it
// too until 3 December 2026 (the user: "ok fix"): it moves only on decision days, so every decision after a still spell
// read as off the scale (over 1,000 for the hike of September 2018 on a 40-day normal). The setting keeps its id,
// "withRates", so saved copies and share links that turned it on still do.
const BT_TURB_FUNDS = ["qqq", "spy", "soxx", "gld", "brkb"];
const btTurbParams = (smoothDef) => [
  btBool("withRates", "With credit", "Yes: the day's change in the Baa credit spread counts too (from 1986).\nNo: the five funds alone.", "With the credit spread too: {}.", false),
  btNum("window", "Normal from (days)", "How many trading days back set what a normal day looks like.\n504 is two years.", "Normal is set by the last {} days,", 504, BT_DAYS.filter(d => d >= 20)),
  btNum("smooth", "Averaged over (days)", "The reading is the average of this many days.\n1: the day alone.", "and the reading averaged over {} days.", smoothDef, btSteps(1, 60, 1))];
const BT_TURB_SETUP = `${bareFn(btTurbulence)}
    const WITH_CREDIT = p.withRates === true, W = Math.max(20, Math.round(+p.window) || 504), M = Math.max(1, Math.round(+p.smooth) || 1);
    const names = ${JSON.stringify(BT_TURB_FUNDS)}.concat(WITH_CREDIT ? ["baaSpread"] : []);
    for (const k of names) if (!data[k]) throw new Error("The rule needs " + k + " (data." + k + ")");
    const turb = btTurbulence(names.map(k => ({ v: data[k], rate: k === "baaSpread" })), W, p.endIdx);
    // The average of the last M days of a daily series; NaN until all M are there. Summed day by day, not from running
    // totals: a near-singular window (reconstructed series moving in lockstep before 1994) reads astronomically high,
    // and a running total that carried it would lose every later day to rounding.
    const avgOf = (arr) => { const out = new Float64Array(p.endIdx + 1).fill(NaN);
      for (let i = M - 1; i <= p.endIdx; i++) { let s = 0, k = 0; for (; k < M; k++) { const v = arr[i - k]; if (!(v === v)) break; s += v; } if (k === M) out[i] = s / M; }
      return out; };`;

// #140 Market turbulence: in while the day's unusualness, averaged, is under the level.
CODE[140] = bareReading({
  name: BT + "Market turbulence",
  params: [btFundParam("Hold {}"),
    btNum("level", "Is under", "Hold the fund while the reading is under this.\nA normal day reads about 1; a crash day 10 or more.", "while the day's unusualness across QQQ, SPY, SOXX, GLD and BRKB is under {}.", 1.5, btSweep(btSteps(0.3, 5, 0.05), btSteps(5.5, 20, 0.5))),
    ...btTurbParams(10)],
  unit: "num", decimals: 2, icon: "activity",
  panel: '"Market turbulence"', readLabel: '"Turbulence, " + M + "-day average"', levelLabel: '"Level"',
  column: ["Turbulence", "How unusual the day's moves across the funds were against the window's normal: about 1 on a typical day; averaged over the days set."],
  setup: `${BT_TURB_SETUP}
    const LEVEL = +p.level || 0, smooth = avgOf(turb.full);
    const readingAt = (i) => (smooth[i] === smooth[i] ? smooth[i] : null);
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while the day\'s unusualness across " + names.map(k => k === "baaSpread" ? "the credit spread" : k.toUpperCase()).join(", ") + ", averaged over " + M + " days, is under " + LEVEL + ".\\nA normal day reads about 1.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"turbulence is under " + LEVEL', outNote: '"turbulence is at or over " + LEVEL',
});
// #140 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("include this defaults"): under 1.4 (1.5), the credit spread counted (not), normal from 110 days (504), averaged over
// 4 days (10), QLD while out (cash). The map: 53.4% a year, max drawdown 52.5% (17.0%, 88.1% at the paper's settings).
CODE[140] = withDefaults(CODE[140], { name: "Bare - Market turbulence", defaults: { level: 1.4, withRates: true, window: 110, smooth: 4, park: "qld" } });

// #142 Correlation surprise: the unusualness that comes from the funds moving together in an unusual way, the full
// reading over the one with correlations set to 0, each averaged over the days set: about 1 when the moves fit the usual
// correlations.
CODE[142] = bareReading({
  name: BT + "Correlation surprise",
  params: [btFundParam("Hold {}"),
    btNum("level", "Is under", "Hold the fund while the reading is under this.\n1: the funds move together as usual. Above 1: in an unusual way, whatever the size of the moves.", "while the funds' correlation surprise is under {}.", 1, btSteps(0.3, 4, 0.05)),
    ...btTurbParams(20)],
  unit: "num", decimals: 2, icon: "activity",
  panel: '"Correlation surprise"', readLabel: '"Correlation surprise, " + M + "-day average"', levelLabel: '"Level"',
  column: ["Correlation surprise", "The day's unusualness across the funds over the same with their correlations set to 0: about 1 when they move together as usual; averaged over the days set."],
  setup: `${BT_TURB_SETUP}
    // The two readings each averaged over the days set, then divided: an average of daily ratios leans high, since a
    // quiet day's small divisor gives a large ratio.
    const LEVEL = +p.level || 0, fullAvg = avgOf(turb.full), diagAvg = avgOf(turb.diag), smooth = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = 0; i <= p.endIdx; i++) if (diagAvg[i] > 0) smooth[i] = fullAvg[i] / diagAvg[i];
    const readingAt = (i) => (smooth[i] === smooth[i] ? smooth[i] : null);
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const r = readingAt(i); inAt[i] = r !== null && r < LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while the correlation surprise across " + names.map(k => k === "baaSpread" ? "the credit spread" : k.toUpperCase()).join(", ") + ", averaged over " + M + " days, is under " + LEVEL + ".\\nAbout 1 when they move together as usual.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"correlation surprise is under " + LEVEL', outNote: '"correlation surprise is at or over " + LEVEL',
});
// #142 since 3 December 2026: the user's pick on the map of 2010-2025, shipped at 0.02% ("include this defaults"): GLD held
// (TQQQ) while the surprise is under 1.2 (1), the credit spread counted (not), normal from 46 days (504), SOXL while out
// (cash), a switch at one close (two days). The user's map read 72.7% a year, max drawdown 46.3%: that is these settings
// on the code before the credit fix of the same day, with the Fed's rate still in (reproduced to the decimal). On the
// code as it is the map's measure gives 50.7%, 46.8% (2.0%, 71.3% at the paper's settings).
CODE[142] = withDefaults(CODE[142], { name: "Bare - Correlation surprise", defaults: { fund: "gld", level: 1.2, withRates: true, window: 46, park: "soxl", splitDays: false } });

// A two-state Gaussian hidden Markov model of daily log returns r[a..b] fitted by EM (Baum-Welch) from a fixed start,
// so a fit depends on its window alone: both states at the window's mean, deviations 0.7 and 1.5 times its own, staying
// put 98% and 95% of days. Densities are scaled per day by their larger one, which cancels in the posteriors. Returns
// the states' means, deviations and moves, and the filtered chance of each state at b.
function btHmmFit(r, a, b, iters) {
  const T = b - a + 1;
  let mean = 0, v = 0;
  for (let t = a; t <= b; t++) mean += r[t];
  mean /= T;
  for (let t = a; t <= b; t++) v += (r[t] - mean) * (r[t] - mean);
  const sd = Math.sqrt(v / T) || 1e-4;
  const mu = [mean, mean], sg = [0.7 * sd, 1.5 * sd], A = [[0.98, 0.02], [0.05, 0.95]], pi = [0.5, 0.5];
  const al = new Float64Array(2 * T), be = new Float64Array(2 * T), c = new Float64Array(T), e = new Float64Array(2 * T);
  const dens = () => { for (let t = 0; t < T; t++) { const x = r[a + t], l0 = -0.5 * ((x - mu[0]) / sg[0]) ** 2 - Math.log(sg[0]), l1 = -0.5 * ((x - mu[1]) / sg[1]) ** 2 - Math.log(sg[1]), mx = Math.max(l0, l1); e[2 * t] = Math.exp(l0 - mx); e[2 * t + 1] = Math.exp(l1 - mx); } };
  const forward = () => {
    for (let t = 0; t < T; t++) {
      const p0 = t ? al[2 * t - 2] * A[0][0] + al[2 * t - 1] * A[1][0] : pi[0], p1 = t ? al[2 * t - 2] * A[0][1] + al[2 * t - 1] * A[1][1] : pi[1];
      const w0 = p0 * e[2 * t], w1 = p1 * e[2 * t + 1], s = w0 + w1 || 1e-300;
      al[2 * t] = w0 / s; al[2 * t + 1] = w1 / s; c[t] = s;
    }
  };
  for (let it = 0; it < iters; it++) {
    dens(); forward();
    be[2 * T - 2] = 1; be[2 * T - 1] = 1;
    for (let t = T - 2; t >= 0; t--) for (let k = 0; k < 2; k++) be[2 * t + k] = (A[k][0] * e[2 * t + 2] * be[2 * t + 2] + A[k][1] * e[2 * t + 3] * be[2 * t + 3]) / c[t + 1];
    const g = [0, 0], gx = [0, 0], gFrom = [0, 0], xi = [[0, 0], [0, 0]];
    for (let t = 0; t < T; t++) {
      const g0 = al[2 * t] * be[2 * t], g1 = al[2 * t + 1] * be[2 * t + 1], s = g0 + g1 || 1e-300, x = r[a + t];
      g[0] += g0 / s; g[1] += g1 / s; gx[0] += g0 / s * x; gx[1] += g1 / s * x;
      if (t === 0) { pi[0] = g0 / s; pi[1] = g1 / s; }
      if (t < T - 1) {
        gFrom[0] += g0 / s; gFrom[1] += g1 / s;
        for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) xi[j][k] += al[2 * t + j] * A[j][k] * e[2 * t + 2 + k] * be[2 * t + 2 + k] / c[t + 1];
      }
    }
    for (let k = 0; k < 2; k++) mu[k] = gx[k] / (g[k] || 1e-300);
    const gv = [0, 0];
    for (let t = 0; t < T; t++) { const g0 = al[2 * t] * be[2 * t], g1 = al[2 * t + 1] * be[2 * t + 1], s = g0 + g1 || 1e-300, x = r[a + t]; gv[0] += g0 / s * (x - mu[0]) ** 2; gv[1] += g1 / s * (x - mu[1]) ** 2; }
    for (let k = 0; k < 2; k++) sg[k] = Math.max(1e-4, Math.sqrt(gv[k] / (g[k] || 1e-300)));
    for (let j = 0; j < 2; j++) { const rowSum = xi[j][0] + xi[j][1] || 1e-300; A[j][0] = xi[j][0] / rowSum; A[j][1] = xi[j][1] / rowSum; }
  }
  dens(); forward();
  return { mu, sg, A, last: [al[2 * T - 2], al[2 * T - 1]] };
}
// #141 Two-state regime (Bulla et al., J. Asset Management 2011; Nystrup et al., JPM 2015): refitted at fixed rows
// (every `refit` rows from the data's first, so a reading does not depend on the Entry), on the last `years` of the
// signal's daily returns; between refits the calm state's chance is carried day by day with that fit. Calm: the state
// with the smaller swing. In while the calm chance, averaged over the days set, is above the level.
CODE[141] = bareReading({
  name: BT + "Two-state regime",
  params: [btFundParam("Hold {}"),
    btSignalParam("while {} is likely in its calm state"),
    btNum("years", "Fitted on (years)", "How many years of the signal's daily returns each fit reads.", "(two states fitted on its last {} years of daily returns,", 10, btSteps(2, 30, 1)),
    btNum("refit", "Refitted every (days)", "How often the two states are fitted again, in trading days.\n252 is once a year.", "refitted every {} trading days),", 252, BT_DAYS.filter(d => d >= 21)),
    btNum("level", "Calm chance above", "Hold the fund while the chance of the calm state is above this.\n0.5: whichever state is likelier.", "with a calm chance above {}", 0.5, btSteps(0.05, 0.95, 0.05)),
    btNum("smooth", "Averaged over (days)", "The chance is averaged over this many days.\n1: the day alone. 6 in the paper.", "averaged over {} days.", 6, btSteps(1, 30, 1))],
  unit: "num", decimals: 2, icon: "activity",
  panel: '"Calm state of " + SIG_NAME', readLabel: '"Chance of the calm state, " + M + "-day average"', levelLabel: '"Level"',
  column: ["Calm chance", "The chance that the signal fund is in its calm state, from the two-state model fitted on its returns; averaged over the days set."],
  setup: `${bareFn(btHmmFit)}
    const YEARS = Math.max(1, Math.round(+p.years) || 10), REFIT = Math.max(1, Math.round(+p.refit) || 252), LEVEL = +p.level || 0, M = Math.max(1, Math.round(+p.smooth) || 1), SPAN = YEARS * 252;
    const r = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = 1; i <= p.endIdx; i++) if (S[i] > 0 && S[i - 1] > 0) r[i] = Math.log(S[i] / S[i - 1]);
    // The first row of an unbroken run of returns up to each row.
    const runFrom = new Int32Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) runFrom[i] = r[i] === r[i] ? (i > 0 && r[i - 1] === r[i - 1] ? runFrom[i - 1] : i) : i + 1;
    const calm = new Float64Array(p.endIdx + 1).fill(NaN);
    // Fits only from the last refit row before the warm-up the Entry needs: earlier ones cannot change what it holds.
    const firstFit = Math.max(0, Math.floor((p.startIdx - M - REFIT) / REFIT) * REFIT);
    for (let f = firstFit; f <= p.endIdx; f += REFIT) {
      if (f - SPAN + 1 < runFrom[f]) continue;
      const fit = btHmmFit(r, f - SPAN + 1, f, 25), ck = fit.sg[0] <= fit.sg[1] ? 0 : 1;
      let q0 = fit.last[0], q1 = fit.last[1];
      calm[f] = ck === 0 ? q0 : q1;
      for (let i = f + 1; i < f + REFIT && i <= p.endIdx; i++) {
        if (!(r[i] === r[i])) break;
        const x = r[i], p0 = q0 * fit.A[0][0] + q1 * fit.A[1][0], p1 = q0 * fit.A[0][1] + q1 * fit.A[1][1];
        const l0 = -0.5 * ((x - fit.mu[0]) / fit.sg[0]) ** 2 - Math.log(fit.sg[0]), l1 = -0.5 * ((x - fit.mu[1]) / fit.sg[1]) ** 2 - Math.log(fit.sg[1]), mx = Math.max(l0, l1);
        const w0 = p0 * Math.exp(l0 - mx), w1 = p1 * Math.exp(l1 - mx), s = w0 + w1 || 1e-300;
        q0 = w0 / s; q1 = w1 / s; calm[i] = ck === 0 ? q0 : q1;
      }
    }
    const smooth = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = M - 1; i <= p.endIdx; i++) { let s = 0, ok = true; for (let k = 0; k < M; k++) { const v = calm[i - k]; if (!(v === v)) { ok = false; break; } s += v; } if (ok) smooth[i] = s / M; }
    const readingAt = (i) => (smooth[i] === smooth[i] ? smooth[i] : null);
    const levelAt = (i) => LEVEL;
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const v = readingAt(i); inAt[i] = v !== null && v > LEVEL ? 1 : 0; }`,
  tip: '"Hold " + FUND_NAME + " while the chance that " + SIG_NAME + " is in its calm state, averaged over " + M + " days, is above " + LEVEL + ".\\nThe two states are fitted on its last " + YEARS + " years of daily returns, again every " + REFIT + " trading days.\\nOtherwise hold " + OUT_NAME + "."',
  inNote: '"the calm chance is above " + LEVEL', outNote: '"the calm chance is at or under " + LEVEL',
});
// #141 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("include this defaults"): QLD's calm state (QQQ's), fitted on 15 years (10), refitted every 360 trading days (252), a
// calm chance above 0.4 (0.5) averaged over 12 days (6), GLD while out (cash). The map: 56.9% a year, max drawdown 41.9%
// (31.6%, 54.3%).
CODE[141] = withDefaults(CODE[141], { name: "Bare - Two-state regime", defaults: { signal: "qld", years: 15, refit: 360, level: 0.4, smooth: 12, park: "gld" } });

// #143 Bubble run-up (Greenwood, Shleifer and You, JFE 2019): out once the signal has beaten the market fund by more
// than the level over the lookback, has risen more than its own level over the recent days, and (as a setting) swings
// more than over the year; back in after a fall of the drop set from its highest close since, or after the days set.
CODE[143] = bareReading({
  name: BT + "Bubble run-up",
  params: [btFundParam("Hold {}"),
    btSignalParam("until {}", "soxx", BT_SIGNAL_OPTIONS, "The fund whose run-up is read: an industry against the market, as in the paper."),
    btChoice("versus", "Against", "The market the run-up is measured against.", "has beaten {}", "spy", BT_SIGNAL_OPTIONS),
    btNum("lookback", "Over (days)", "How many trading days the run-up covers.\n504 is the paper's two years.", "over the last {} days", 504, BT_DAYS),
    btNum("level", "By more than (%)", "The run-up: the signal fund's return less the market's over the lookback.\nThe paper: 100% and more, a crash within two years about half the time.", "by more than {}", 100, btSweep(btSteps(10, 300, 5), btSteps(320, 600, 20)), "%"),
    btNum("accelDays", "Rising over (days)", "The run-up must still be speeding: the signal fund's own return over this many recent days is above the level below.", "and has risen over the last {} days", 126, BT_DAYS),
    btNum("accelPct", "By more than (%)", "The signal fund's return over those recent days must be above this.", "by more than {}", 20, btSteps(-20, 150, 5), "%"),
    btBool("volUp", "Swings rising", "Yes: also only while its swings over 63 days are bigger than over 252 days, the paper's third sign.\nNo: the two returns alone.", "with its swings rising: {}.", true),
    btNum("backDrop", "Back after a fall of (%)", "Back in once the signal fund has fallen this far from its highest close since it went out.\nThe paper calls a 40% fall a crash.", "Back in after a fall of {} from its high since", 40, btSteps(5, 80, 5), "%"),
    btChoice("backDays", "Or after (days)", "Back in after this many trading days out, fallen or not.\nNever: only the fall brings it back.", "or after {}.", 252, [{ value: 0, label: "never" }].concat(BT_DAYS.map(d => ({ value: d, label: d + " days" }))))],
  unit: "%", icon: "trending-up",
  panel: '"Run-up of " + SIG_NAME', readLabel: 'SIG_NAME + " less " + VS_NAME + ", " + L + " days"', levelLabel: '"Level"',
  column: ["Run-up", "The signal fund's return less the market's over the lookback, in percentage points."],
  lines: '[{ key: "accel", label: "Return over the recent days", unit: "%" }]',
  row: `          accel: retPct(S, i, AD),`,
  setup: `${BT_RETURN_SNIPPET}
${BT_SUMS_SNIPPET}
    const VS = p.versus || "spy", V = data[VS], VS_NAME = VS.toUpperCase();
    if (!V) throw new Error("No prices for " + VS_NAME + " (data." + VS + ")");
    const L = Math.max(1, Math.round(+p.lookback) || 504), LEVEL = +p.level || 0, AD = Math.max(1, Math.round(+p.accelDays) || 126), ACCEL = +p.accelPct || 0;
    const VOL_UP = p.volUp !== false, DROP = (+p.backDrop || 40) / 100, BACK_DAYS = Math.max(0, Math.round(+p.backDays) || 0);
    const sums = btReturnSums(S, p.endIdx), sd = (i, W) => { const w = btWindow(sums, i, W); return w ? w.sd : null; };
    const readingAt = (i) => { const a = retPct(S, i, L), b = retPct(V, i, L); return a === null || b === null ? null : a - b; };
    const levelAt = (i) => LEVEL;
    const fires = (i) => { const run = readingAt(i), acc = retPct(S, i, AD); if (run === null || acc === null || !(run > LEVEL && acc > ACCEL)) return false; if (!VOL_UP) return true; const s63 = sd(i, 63), s252 = sd(i, 252); return s63 !== null && s252 !== null && s63 > s252; };
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, out = false, since = 0, high = 0; i <= p.endIdx; i++) {
      if (!out && fires(i)) { out = true; since = 0; high = S[i]; }
      else if (out) { since++; high = Math.max(high, S[i] || 0); if (S[i] > 0 && S[i] <= high * (1 - DROP) || (BACK_DAYS && since >= BACK_DAYS)) out = false; }
      inAt[i] = readingAt(i) !== null && !out ? 1 : 0;
    }`,
  tip: '"Hold " + FUND_NAME + " until " + SIG_NAME + " has beaten " + VS_NAME + " by more than " + LEVEL + "% over " + L + " days and risen more than " + ACCEL + "% over " + AD + (VOL_UP ? ", with its swings rising" : "") + ".\\nThen hold " + OUT_NAME + " until it falls " + Math.round(DROP * 100) + "% from its high since" + (BACK_DAYS ? ", or for " + BACK_DAYS + " trading days" : "") + "."',
  inNote: '"no run-up out"', outNote: '"out after a run-up"',
});
// #143 since 4 December 2026: the user's copy at its map ("also set this as default"), twelve moved: SOXL held (TQQQ)
// until TQQQ (SOXX) has beaten QQQ (SPY) by more than 145% (100%) over 600 days (504) and risen more than -5% (20%) over
// 15 days (126), rising swings not counted (counted); back after a fall of 30% (40%) or 18 trading days (252); SOXS while
// out (cash); a switch at one close (two days). The map at 0.1%: 147.1% a year, max drawdown 72.5% (40.0%, 81.7%).
CODE[143] = withDefaults(CODE[143], { name: "Bare - Bubble run-up", defaults: { fund: "soxl", signal: "tqqq", versus: "qqq", lookback: 600, level: 145, accelDays: 15, accelPct: -5, volUp: false, backDrop: 30, backDays: 18, park: "soxs", splitDays: false } });

// #144 Volatility follow or fade (LeBaron, J. Business 1992): when the signal swings more than its usual, the next day
// tends to reverse its move; when it is calmer, to repeat it. At each close: in after a down day when swings are high
// (fade), after an up day when they are low (follow); each mode a setting.
CODE[144] = bareReading({
  name: BT + "Volatility follow or fade",
  params: [btFundParam("Hold {}"),
    btSignalParam("as {}'s day says,"),
    btNum("volDays", "Swing over (days)", "How many trading days the swing covers.", "its swing over the last {} days", 20, BT_DAYS),
    btNum("avgDays", "Against its average over (days)", "The swing is high when it is above its own average over this many days.", "against its average over {} days.", 252, BT_DAYS),
    btChoice("highMode", "Swing high", "Fade: in after a down day, out after an up day.\nFollow: the other way round.", "When the swing is high, {} the day,", "fade", [{ value: "fade", label: "fade" }, { value: "follow", label: "follow" }]),
    btChoice("lowMode", "Swing low", "Follow: in after an up day, out after a down day.\nFade: the other way round.", "when it is low, {} it.", "follow", [{ value: "follow", label: "follow" }, { value: "fade", label: "fade" }])],
  unit: "%", icon: "activity",
  panel: 'SIG_NAME + " swing"', readLabel: 'SIG_NAME + " swing, " + VD + " days"', levelLabel: '"Its " + AV + "-day average"',
  column: ["Swing", "The signal fund's swing over the days set, a yearly rate in percent."],
  levelColumn: ["Average swing", "That swing's own average over the days set."],
  lines: '[{ key: "dayMove", label: "Day\'s move", unit: "%" }]',
  row: `          dayMove: retPct(S, i, 1),`,
  setup: `${BT_RETURN_SNIPPET}
${BT_SUMS_SNIPPET}
    const VD = Math.max(2, Math.round(+p.volDays) || 20), AV = Math.max(2, Math.round(+p.avgDays) || 252);
    const HIGH_FADE = (p.highMode || "fade") === "fade", LOW_FADE = (p.lowMode || "follow") === "fade";
    const sums = btReturnSums(S, p.endIdx);
    const vol = new Float64Array(p.endIdx + 1).fill(NaN);
    for (let i = 0; i <= p.endIdx; i++) { const w = btWindow(sums, i, VD); if (w) vol[i] = w.sd * Math.sqrt(252) * 100; }
    const vs = new Float64Array(p.endIdx + 2), vc = new Float64Array(p.endIdx + 2);
    for (let i = 0; i <= p.endIdx; i++) { const ok = vol[i] === vol[i]; vs[i + 1] = vs[i] + (ok ? vol[i] : 0); vc[i + 1] = vc[i] + (ok ? 1 : 0); }
    const readingAt = (i) => (vol[i] === vol[i] ? vol[i] : null);
    const levelAt = (i) => { const a = i - AV + 1; return a >= 0 && vc[i + 1] - vc[a] === AV ? (vs[i + 1] - vs[a]) / AV : null; };
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) {
      const v = readingAt(i), avg = levelAt(i), move = retPct(S, i, 1);
      if (v === null || avg === null || move === null || move === 0) { inAt[i] = i > 0 ? inAt[i - 1] : 0; continue; }
      const fade = v > avg ? HIGH_FADE : LOW_FADE;
      inAt[i] = (move < 0) === fade ? 1 : 0;
    }`,
  tip: '"Hold " + FUND_NAME + " by " + SIG_NAME + "\'s day: when its " + VD + "-day swing is above its " + AV + "-day average, " + (HIGH_FADE ? "in after a down day (fade)" : "in after an up day (follow)") + "; when below, " + (LOW_FADE ? "in after a down day (fade)" : "in after an up day (follow)") + ".\\nOtherwise hold " + OUT_NAME + ". A flat day keeps what it held."',
  inNote: '"the day and the swing say in"', outNote: '"the day and the swing say out"',
});
// #144 since 3 December 2026: the user's pick on the map of 2010-2025, fitted at a 0.1% trading cost and shipped at 0.02%
// ("set this as default"), four moved: SPY's day (QQQ's), its 7-day swing (20) against its 90-day average (252), SOXL
// while out (cash). The map's measure: 50.8% a year, max drawdown 56.2% (6.2%, 70.9%).
CODE[144] = withDefaults(CODE[144], { name: "Bare - Volatility follow or fade", defaults: { signal: "spy", volDays: 7, avgDays: 90, park: "soxl" } });

// ===== #145 "Bare test - Day pattern": a builder of market states (the user, 4 December 2026). It began as a rule of
// day checks ("Look for the past #X period of #fund, if #X days #median/average is #more/less than #x percent and past
// day return was #big/small #positive/negative ... current date is #first part of month/last part of month etc today is
// #day/fri,thur etc"), gained market states ("if we are in under median price, do this, if we are above it do this, if
// rsi is under that, do that etc", "up to 5 market state") read as If / Else if / Otherwise, lost the checks outside
// them ("just keep dynamic state and just keep otherwise and that's it", "keep executions and costs"), and took them
// back inside the states ("make it possible to add as many ands as possible, also don't remove days ... I want very
// flexible strategy builder", "dont remvoe days months etc, but they should be part of states now").
// Up to four states. A state is up to eight conditions joined by "and" or "or" ("+ and" and "+ or" add one, its × takes
// it out; the user, the same day: "I want to have or options too not only and"), and the fund (or cash) it holds at the
// closes they hold. "and" binds first: A and B or C is (A and B) or C. A condition is one of: a fund's close against its median or
// average line, its RSI or its return over some days, or one day's move, under or over a level; the weekday; the
// place in the month. At each close the first state whose conditions hold acts, State 1 first; when none holds,
// Otherwise holds its fund. "+ state" adds the next state; × takes one out and moves the ones after it up; the eye
// switches one off and keeps its settings. With no state added it holds Otherwise's fund on every close.
// A settings section; `when` hides it, as a setting's `when` does; `more` gives its other fields (a mark, a note, buttons).
const btSection = (name, tip, when, more = {}) => `    { section: ${JSON.stringify(name)}, tip: ${JSON.stringify(tip)}${when ? `, when: ${JSON.stringify(when)}` : ""}${Object.entries(more).map(([key, value]) => `, ${key}: ${JSON.stringify(value)}`).join("")} },`;
// A button among the settings (customActionButtonHtml, js/saved-configs.js).
const btButton = (fields) => `    ${JSON.stringify(fields)},`;
const BT_LINE_LEVELS = btSweep(btSteps(-80, -32, 2), btSteps(-30, 30, 0.5), btSteps(32, 80, 2));
// A condition's kinds: the ones read on a fund over some days, the day move read on one day, and the calendar ones.
const DP_KINDS = [{ value: "median", label: "price vs median line" }, { value: "mean", label: "price vs average line" }, { value: "rsi", label: "RSI" },
  { value: "return", label: "return" }, { value: "move", label: "day move" }, { value: "weekday", label: "weekday" }, { value: "month", label: "day of the month" }];
const DP_OVER_DAYS = ["median", "mean", "rsi", "return"], DP_ON_FUND = DP_OVER_DAYS.concat("move"), DP_IN_PERCENT = ["median", "mean", "return", "move"];
const DP_SIDES = [{ value: "under", label: "under" }, { value: "over", label: "over" }];
const DP_YES_NO = [{ value: false, label: "no" }, { value: true, label: "yes" }];
const DP_JOINS = [{ value: "and", label: "and" }, { value: "or", label: "or" }];
const DP_MOVE_DAYS = btSteps(0, 10, 1).map(d => ({ value: d, label: d === 0 ? "today" : d === 1 ? "the day before" : d + " days before" }));
const DP_WEEKDAYS = BT_SESSION_SETS.filter(o => o.value !== "12345");
const DP_MONTH_SPANS = btSteps(1, 15, 1).map(k => ({ value: k, label: k === 1 ? "first trading day" : "first " + k + " trading days" }))
  .concat(btSteps(1, 15, 1).map(k => ({ value: -k, label: k === 1 ? "last trading day" : "last " + k + " trading days" })));
const DP_STATES = [1, 2, 3, 4], DP_CONDITIONS = [1, 2, 3, 4, 5, 6, 7, 8];
// A condition's settings: its slot ("s1c2": State 1's second condition) followed by each field ("" the kind).
const DP_CONDITION_FIELDS = ["", "Fund", "Days", "Day", "Side", "Level", "Rsi", "Weekday", "Month"];
// A state's settings: its slot ("s1") followed by each field; the first condition is always there, the others added,
// each with its joiner.
const DP_ADDED_FIELDS = ["On", "Join"];
const DP_STATE_FIELDS = ["On", "Hide", "fund"].concat(...DP_CONDITIONS.map(j => (j > 1 ? DP_ADDED_FIELDS : []).concat(DP_CONDITION_FIELDS).map(f => "c" + j + f)));
// A condition: its kind, then what that kind reads. The first opens with `lead` ("If", "Else if"); an added one with
// its joiner, "and" or "or", on a line of its own.
const dpCondition = (c, lead, when, kind) => {
  const of = (kinds) => ({ when: { ...when, [c]: kinds } });
  return [].concat(lead ? [] : [btParam(c + "Join", "And or or", "and: this one must hold too.\nor: it starts another group; the state holds when any group does.", "{}", "and", DP_JOINS, { when, newLine: true })], [
    btParam(c, "Condition", "", (lead ? lead + " " : "") + "{}", kind, DP_KINDS, { when }),
    btParam(c + "Fund", "Fund read", "", "of {}", "qqq", BT_FUND_OPTIONS, of(DP_ON_FUND)),
    btParam(c + "Days", "Over (days)", "", "over {} days", kind === "median" ? 200 : 14, BT_DAYS, of(DP_OVER_DAYS)),
    btParam(c + "Day", "Which day", "", "{}", 0, DP_MOVE_DAYS, of(["move"])),
    btParam(c + "Side", "Under or over", "", "is {}", "under", DP_SIDES, of(DP_ON_FUND)),
    btParam(c + "Level", "Level (%)", "", "{}.", 0, BT_LINE_LEVELS, { unit: "%", ...of(DP_IN_PERCENT) }),
    btParam(c + "Rsi", "RSI level", "", "{}.", 30, btSteps(1, 99, 1), of(["rsi"])),
    btParam(c + "Weekday", "Weekday", "", "is {}.", "1", DP_WEEKDAYS, of(["weekday"])),
    btParam(c + "Month", "Day of the month", "", "is in the {}.", 3, DP_MONTH_SPANS, of(["month"]))]);
};
// A state: its section (its strip colour, its closes and trades, the eye and ×), its conditions, each after the first
// with a ×, "+ and" and "+ or" after the last, the fund it holds, and the button that adds the next state.
const dpState = (k) => {
  const s = "s" + k, on = { [s + "On"]: [true] }, slot = (j) => s + "c" + j, added = (j) => (j === 1 ? on : { ...on, [slot(j) + "On"]: [true] });
  return [
    btSection("State " + k, "", on, { mark: k, note: "state" + k, actions: [
      { icon: "eye", toggle: s + "Hide", title: ["Switch this state off, keeping its settings", "Switch this state back on"], ph: "market-state-eye" },
      { label: "×", title: "Remove this state", shift: { slots: DP_STATES.filter(j => j >= k).map(j => "s" + j), fields: DP_STATE_FIELDS }, ph: "market-state-remove" }] }),
    btParam(s + "On", "State " + k + " added", "", "{}", false, DP_YES_NO, { control: "none", fit: false }),
    btParam(s + "Hide", "State " + k + " switched off", "", "{}", false, DP_YES_NO, { control: "none", fit: false }),
    ...[].concat(...DP_CONDITIONS.map(j => [].concat(
      j > 1 ? [btParam(slot(j) + "On", "State " + k + " condition " + j + " added", "", "{}", false, DP_YES_NO, { control: "none", fit: false })] : [],
      dpCondition(slot(j), j > 1 ? "" : k === 1 ? "If" : "Else if", added(j), j > 1 ? "move" : "median"),
      j > 1 ? [btButton({ button: "×", title: "Remove this condition", shift: { slots: DP_CONDITIONS.filter(i => i >= j).map(slot), fields: DP_ADDED_FIELDS.concat(DP_CONDITION_FIELDS) }, when: added(j), ph: "market-state-condition-remove" })] : [],
      j < DP_CONDITIONS.length ? ["and", "or"].map(join => btButton({ button: "+ " + join, title: join === "and" ? "Add a condition that must hold too" : "Add a condition that starts another group",
        set: { [slot(j + 1) + "On"]: true, [slot(j + 1) + "Join"]: join }, when: { ...added(j), [slot(j + 1) + "On"]: [false] }, ph: "market-state-" + join })) : []))),
    btParam(s + "fund", "Fund held", "What this state holds at the closes its conditions hold.", "Then hold {}.", "tqqq", BT_OUT_OPTIONS, { when: on, newLine: true }),
    ...(k < DP_STATES.length ? [btButton({ button: "+ state", title: "Add a state", set: { ["s" + (k + 1) + "On"]: true }, when: { ...on, ["s" + (k + 1) + "On"]: [false] }, newLine: true, ph: "market-state-add" })] : [])];
};
CODE[145] = bareStrategy({
  name: BT + "Day pattern",
  fund: true, fundCash: true,
  params: [
    btSection("Market states", "Each close is in one state: the first whose conditions hold, State 1 first; when none holds, Otherwise.\nConditions joined by and must all hold; or starts another group, and a state holds when any of its groups does: A and B or C is (A and B) or C.\nA condition: a fund's price against its median or average line, its RSI or its return over some days, or one day's move, under or over a level; the weekday; the place in the month.\nBeside each state: its closes and trades from Entry; its colour marks it on the strip under the main chart.\nThe eye switches a state off and keeps its settings; × removes it."),
    btButton({ button: "+ state", title: "Add a state", set: { s1On: true }, when: { s1On: [false] }, ph: "market-state-add" }),
    ...[].concat(...DP_STATES.map(dpState)),
    btSection("Otherwise", "When no state's conditions hold.", { s1On: [true] }, { mark: 0, note: "state0" }),
    btSection("Fund", "", { s1On: [false] }),
    btParam("fund", "Fund held", "What is held while no state's conditions hold.", "Hold {}.", "tqqq", BT_OUT_OPTIONS)].join("\n"),
  out: '"cash"', rest: '"cash"', splitDefault: false, splitAlways: true,
  columns: `    { key: "state", label: "State", tip: "Which market state acted at the close: 1 to 4, or 0 for Otherwise.\\nBlank while no state is added." },`,
  panel: 'PANEL_NAME',
  setup: `${BT_TEXT_SNIPPET}
${bareFn(rollingMedian)}
${WILDER_RSI_SNIPPET}
${BT_CALENDAR_SNIPPET}
${BT_MONTH_PLACE_SNIPPET}
    // A price series' line over W closes: its median or its average.
    const lineOf = (S, W, MEDIAN) => {
${BT_LINE_SNIPPET}
      return line;
    };
    const KIND_WORDS = { median: "median", mean: "average", rsi: "RSI", return: "return", move: "move", weekday: "weekday", month: "day of the month" };
    const MOVE_DAYS = ${JSON.stringify(Object.fromEntries(DP_MOVE_DAYS.map(o => [o.value, o.label])))};
    const WEEKDAY_NAMES = ${JSON.stringify(Object.fromEntries(DP_WEEKDAYS.map(o => [o.value, o.label])))};
    const MONTH_NAMES = ${JSON.stringify(Object.fromEntries(DP_MONTH_SPANS.map(o => [o.value, o.label])))};
    // A condition (c: "s1c2", State 1's second): whether it holds at each close, in words, and for the ones read on a
    // fund its reading and level for the chart. An error names the setting, after the state and the condition.
    const conditionOf = (c, head) => {
      const KIND = p[c], said = (label) => head + " · " + label;
      if (!KIND_WORDS[KIND]) throw new Error(said("Condition") + ": no such choice, " + KIND);
      if (KIND === "weekday") {
        const NAME = WEEKDAY_NAMES[String(p[c + "Weekday"])];
        if (!NAME) throw new Error(said("Weekday") + ": no such choice, " + p[c + "Weekday"]);
        const DAYS = String(p[c + "Weekday"]).split("").map(Number);
        return { words: "on " + NAME, holdsAt: (i) => DAYS.includes(weekdayOf(dates[i])) };
      }
      if (KIND === "month") {
        const MD = Math.round(+p[c + "Month"]), NAME = MONTH_NAMES[MD];
        if (!NAME) throw new Error(said("Day of the month") + ": no such choice, " + p[c + "Month"]);
        return { words: "in the month's " + NAME, holdsAt: (i) => (MD > 0 ? fromStart[i] <= MD : fromEnd[i] >= MD) };
      }
      const F = p[c + "Fund"] || "qqq", FS = data[F], F_NAME = F.toUpperCase();
      if (!FS) throw new Error(said("Fund read") + ": no prices for " + F_NAME + " (data." + F + ")");
      const SIDE = p[c + "Side"], RSI = KIND === "rsi";
      if (SIDE !== "under" && SIDE !== "over") throw new Error(said("Under or over") + ": no such choice, " + SIDE);
      const LEVEL = RSI ? +p[c + "Rsi"] : +p[c + "Level"] || 0;
      const reading = new Float64Array(p.endIdx + 1).fill(NaN);
      let label;
      if (KIND === "move") {
        const D = Math.round(+p[c + "Day"]);
        if (!MOVE_DAYS[D]) throw new Error(said("Which day") + ": no such choice, " + p[c + "Day"]);
        for (let i = D + 1; i <= p.endIdx; i++) if (FS[i - D] > 0 && FS[i - D - 1] > 0) reading[i] = (FS[i - D] / FS[i - D - 1] - 1) * 100;
        label = F_NAME + "'s move " + MOVE_DAYS[D];
      } else {
        const N = Math.max(2, Math.round(+p[c + "Days"]) || 200);
        if (RSI) reading.set(wilderRsi(FS, N, p.endIdx));
        else if (KIND === "return") { for (let i = N; i <= p.endIdx; i++) if (FS[i] > 0 && FS[i - N] > 0) reading[i] = (FS[i] / FS[i - N] - 1) * 100; }
        else { const ln = lineOf(FS, N, KIND === "median"); for (let i = 0; i <= p.endIdx; i++) if (ln[i] > 0 && FS[i] > 0) reading[i] = (FS[i] / ln[i] - 1) * 100; }
        label = RSI ? F_NAME + " RSI(" + N + ")" : KIND === "return" ? F_NAME + " " + N + "-day return" : F_NAME + " vs its " + N + "-day " + KIND_WORDS[KIND];
      }
      return { label, words: label + " " + SIDE + " " + (RSI ? String(LEVEL) : pctText(LEVEL)), LEVEL, unit: RSI ? "num" : "%", reading,
        holdsAt: (i) => reading[i] === reading[i] && (SIDE === "under" ? reading[i] < LEVEL : reading[i] > LEVEL) };
    };
    // The states added, in order: their conditions, the fund each holds, and whether its eye has it switched off.
    const STATES = [1, 2, 3, 4].filter(k => p["s" + k + "On"] === true).map((k) => {
      const head = "State " + k, HELD = p["s" + k + "fund"] || "tqqq";
      const conditions = [1, 2, 3, 4, 5, 6, 7, 8].filter(j => j === 1 || p["s" + k + "c" + j + "On"] === true).map((j) => {
        const id = "s" + k + "c" + j, join = j === 1 ? "and" : p[id + "Join"];
        if (join !== "and" && join !== "or") throw new Error(head + " · condition " + j + " · And or or: no such choice, " + join);
        return Object.assign(conditionOf(id, head + " · condition " + j), { id, join });
      });
      // "and" binds first: each "or" starts a group, and the state holds where every condition of some group does.
      const groups = conditions.reduce((list, cond) => { if (cond.join === "or") list.push([cond]); else list[list.length - 1].push(cond); return list; }, [[]]);
      if (HELD !== "cash" && !data[HELD]) throw new Error(head + " · Fund held: no prices for " + HELD.toUpperCase() + " (data." + HELD + ")");
      return { k, conditions, off: p["s" + k + "Hide"] === true, holdsAt: (i) => groups.some(group => group.every(cond => cond.holdsAt(i))),
        words: conditions.map((cond, x) => (x ? cond.join + " " : "") + cond.words).join(" "), HELD };
    });
    const ANY_STATE = STATES.length > 0, ACTING = STATES.filter(st => !st.off);
    const READINGS = [].concat(...STATES.map(st => st.conditions.filter(cond => cond.reading).map(cond => Object.assign({ k: st.k }, cond))));
    // What each state holds while it acts; Otherwise (0) the fund setting.
    const heldBy = Object.assign({ 0: FUND }, ...STATES.map(st => ({ [st.k]: st.HELD })));
    // The state acting at each close: the first whose conditions all hold; 0 (Otherwise) when none does.
    const stateAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0; i <= p.endIdx; i++) { const st = ACTING.find(s => s.holdsAt(i)); stateAt[i] = st ? st.k : 0; }
    // A stay in a state's move: the chained daily moves of the funds held.
    const tradeIdx = new Float64Array(p.endIdx + 1).fill(1);
    for (let i = 1; i <= p.endIdx; i++) { const f = heldBy[stateAt[i - 1]], a = priceOf(f, i - 1), z = priceOf(f, i); tradeIdx[i] = tradeIdx[i - 1] * (a > 0 && z > 0 ? z / a : 1); }
    const PANEL_NAME = "Market states";
    const stateName = (s) => (s ? "State " + s : "Otherwise");
    const stateSays = (s) => (s ? "State " + s + " acts: " + STATES.find(st => st.k === s).words : ANY_STATE ? "No state's conditions hold: Otherwise acts" : "No market state is added");`,
  rule: `      const s = stateAt[i], want = "tqqq";`,
  why: `stateSays(s) + "; it holds " + nameOf(heldBy[s])`,
  destOf: 'heldBy[stateAt[i]]',
  awayOf: 'stateAt[i] !== 0',
  trips: { price: "tradeIdx[i]", up: true, word: "up", label: "Stays in a state", lastLabel: "Stays, last year",
    tip: "Each stay in a market state, from the close it starts to the close Otherwise acts again, is one.\nSecond line: the share of them where the funds held rose over the stay, and its average move, before costs." },
  row: `          ...(ANY_STATE ? { state: stateAt[i] } : {}),
          ...Object.assign({}, ...READINGS.map(cond => ({ [cond.id + "Reading"]: cond.reading[i] === cond.reading[i] ? cond.reading[i] : null, [cond.id + "Level"]: cond.LEVEL }))),`,
  dashboard: `    const sNow = stateAt[p.endIdx], holdingNow = heldBy[sNow];
    // The state acting in the rule's panel, where the trades are marked; then each reading against its level, in its
    // state's panel.
    const lines = ANY_STATE ? [{ key: "state", label: "State acting (0: Otherwise)", unit: "num", linear: true }]
      .concat(...READINGS.map(cond => [{ key: cond.id + "Reading", label: "State " + cond.k + ": " + cond.label, unit: cond.unit, group: "State " + cond.k, tall: false },
        { key: cond.id + "Level", label: "State " + cond.k + ": " + cond.label + " level", unit: cond.unit, group: "State " + cond.k, tall: false }])) : [];
    // Each state's closes and trades from the Entry: beside its name in Settings, and in the card's tip. A trade is a
    // close where the fund held changes to a state's fund.
    const closes = {}, bought = {};
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const s = stateAt[i];
      closes[s] = (closes[s] || 0) + 1;
      if (i > p.startIdx && heldBy[s] !== heldBy[stateAt[i - 1]]) bought[s] = (bought[s] || 0) + 1;
    }
    const counted = (n, one) => n.toLocaleString("en-US") + " " + one + (n === 1 ? "" : "s");
    const countsOf = (s) => counted(closes[s] || 0, "close") + ", " + counted(bought[s] || 0, "trade");
    const notes = ANY_STATE ? Object.fromEntries([0].concat(STATES.map(st => st.k)).map(s => ["state" + s, s && STATES.find(st => st.k === s).off ? "switched off" : countsOf(s)])) : null;
    const strip = ANY_STATE ? { key: "state", names: Object.fromEntries([[0, "Otherwise"]].concat(STATES.map(st => [st.k, "State " + st.k + ": " + st.words]))) } : null;
    const statesSaid = ANY_STATE ? "\\nSince Entry: " + [0].concat(ACTING.map(st => st.k)).map(s => stateName(s) + " " + countsOf(s)).join("; ") + "." : "";
    const card = { label: RULE_PANEL, icon: "calendar", tone: holdingNow !== "cash" ? "good" : "", value: stateName(sNow), sub: "holds " + nameOf(holdingNow),
      tip: stateSays(sNow) + ": it holds " + nameOf(holdingNow) + "." + statesSaid };
    const decision = { action: holdingNow === "cash" ? "Stay in cash" : "Hold " + nameOf(holdingNow), tone: holdingNow !== "cash" ? "good" : "",
      note: stateSays(sNow),
      reasons: [{ name: RULE_PANEL, val: stateName(sNow), tag: nameOf(holdingNow), lean: holdingNow === "cash" ? "cash" : "buy" }] };`,
  result: "notes: notes, strip: strip",
});

// #108 and #109: Bare Distance from the high and Bare Four-way rotation at the user's picks on the map of Q1 1984 to Q4
// 2025, each a strategy of its own (29 November 2026: "Put this as a new strategy and call it 84-25 bare distance from
// high", then "also do the same with this, new strategy, 84-25 same name"). Built on the Bare picks above.
//   #108, five moved: SOXL's close (TQQQ's), out more than 39% under (2.5%) the high of the last 90 days (2), back
//   within 19% (0%), GLD while out (SOXL). The map: 33.0% a year, max drawdown 54.0% (26.1%, 99.5%).
//   #109, ten moved: returns over 210 days (480); SSO, SPY, QLD and QQQ compared (SOXX, SSO, GLD, QQQ), QLD's slot
//   holding SOXX (SOXL) and QQQ's SPXL (SQQQ); the leader up more than −18.5% (17%), else SOXX (SOXL); checked at each
//   week's last close (every close), a switch over two days (one close). The map: 39.3% a year, max drawdown 51.6%
//   (30.0%, 99.8%).
// #108 at the user's next pick on the same map, 3 December 2026 ("set this as default"), run at $100K once and 0.1% a
// trade, shipped at 0.02%: BRKB held (TQQQ) and read (SOXL), out more than 24.5% (39%) under the high of the last 150
// days (90), back within 15.5% (19%), SOXL while out (GLD). The map: 31.9% a year (30.9%), max drawdown 54.2% (58.6%).
CODE[108] = withDefaults(CODE[88], { name: "84-25 - Bare Distance from the high", defaults: {
  fund: "brkb", signal: "brkb", outPct: 24.5, window: 150, backPct: 15.5, park: "soxl" } });
// The user's next pick on that map, 3 December 2026 ("also set these as defaults"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: returns over 168 days (210); QLD (SSO), SOXL (SPY), QLD and TQQQ (QQQ) compared, SOXL's slot holding
// BRKB (PSQ) and TQQQ's BRKB (SPXL); the leader up more than -24% (-18.5%), else PSQ (SOXX); checked at each month's last
// close (week's), a switch at one close (two days). QLD is read in two slots: on a tie the first leads, so the second
// (SOXX) never does. The map: 37.8% a year (36.9%), max drawdown 49.0% (51.7%).
CODE[109] = withDefaults(CODE[95], { name: "84-25 - Bare Four-way rotation", defaults: {
  lookback: 168, sig1: "qld", hold1: "tqqq", sig2: "soxl", hold2: "brkb", sig3: "qld", hold3: "soxx", sig4: "tqqq", hold4: "brkb", level: -24, park: "psq", when: "month", splitDays: false } });
// #110: Bare IBS at the user's pick on the same map (the same day: "include this for 84-25"): SPY's day range (QQQ's),
// buy under 0.24 (0.208), sell over 0.54 (0.8), a switch over two days (one close). The screenshot did not show the
// map's numbers. SPY's highs and lows start on 29 January 1993 (QQQ's in October 1985).
// Its sell level moved again the same day, on the user's next run of that map ("update this"): 0.544 (0.54); the map:
// 39.2% a year, max drawdown 53.0% (38.5%, 53.0%).
// BRKB between trades (GLD) since the user's pick of 3 December 2026 ("also set these as defaults"; run at $100K once and
// 0.1% a trade, shipped at 0.02%); the map: 33.8% a year (25.8%), max drawdown 53.2% (55.1%).
CODE[110] = withDefaults(CODE[99], { name: "84-25 - Bare IBS", defaults: { signal: "spy", buyAt: 0.24, sellAt: 0.544, park: "brkb", splitDays: true } });
// #127 and #128: #123 and #118 at the user's picks on the map of Q1 1984 to Q4 2025, strategies of their own (29 November
// 2026: "let's add those two finished strategies as 84-25 - bare ... their names as new strategies"). #127: SPY's (QQQ's)
// %R over 10 days (15) under -93 (-51), sold over -80 (-75), GLD between trades (TQQQ), one close (two); the map 43.2% a
// year, max drawdown 39.3% (35.8%, 99.5%). SPY's highs and lows start in January 1993: it holds GLD until then. #128: QLD
// (SOXL), QID while out (SOXS), Friday and Monday (Wednesday to Friday), read on SOXL (QID); 48.7%, 81.7% (29.0%, 99.7%).
// BRKB between trades (GLD) since the user's pick of 3 December 2026 ("also set these as defaults"; run at $100K once and
// 0.1% a trade, shipped at 0.02%); the map: 45.5% a year (35.4%), max drawdown 43.6% (39.5%).
CODE[127] = withDefaults(CODE[123], { name: "84-25 - Bare Williams %R dip", defaults: { signal: "spy", days: 10, buyUnder: -93, sellOver: -80, sellOnHigh: true, park: "brkb", splitDays: false } });
// It names every setting #118's picks have moved, so a new pick of #118 leaves it as it is (#118's of 2 December 2026
// moved the line, its kind and one trade per day).
// #128 since the user's next pick on that map, 3 December 2026 ("set these defaults"), run at $100K once and 0.1% a trade,
// shipped at 0.02%: BRKB held (QLD), out on Mondays (Fridays and Mondays) after QLD (SOXL) closed under its 3-day (2)
// median (average), QID while out as before. The map: 21.4% a year (32.9%), max drawdown 43.9% (84.0%).
CODE[128] = withDefaults(CODE[118], { name: "84-25 - Bare Down-trend late week", defaults: { fund: "brkb", sessions: "1", signal: "qld", days: 3, stat: "median", park: "qid", splitDays: false } });
// #129, #130 and #131: #65, #117 and #125 at the user's picks on the same map, strategies of their own (29 November 2026:
// "set new 84-25 strategy with this", then "also set these two for 84-25 version"). #129: the start price averaged over
// ±127 days (51), the floor at -30% (5%), back within 20 days after 2 closes (4) 1 point over (2), re-entry after 12
// closes (4) at -69% (-66%), PSQ after the break (SOXL), one close (two); the map 37.7%, 80.2% (29.0%, 100.0%). #130: TQQQ
// (SOXS) for 10 sessions (8) after SQQQ (SOXL) moved over 5 days (8) by -0.5% (13.5%) to 7.5% (16%) with its 2-day (5)
// RSI from 77 (55) to 92 (72), GLD between trades (SOXL), two days (one close); 49.7%, 51.9% (38.1%, 100.0%). #131: GLD
// (TQQQ) for 3 sessions (5) after PSQ (QQQ) closed under its lowest close of the 2 (3) before it while over its 60-day
// (200) average, QLD between trades (cash), one close (two); 31.9%, 56.8% (21.0%, 80.4%).
CODE[129] = withDefaults(CODE[65], { name: "84-25 - Bare floor", defaults: { startAvgDays: 127, floorLead: -30, floorBackOver: 1, floorBackCloses: 2, reentryLead: -69, reentryCloses: 12, park: "psq", splitDays: false } });
// #130 since the user's next pick on that map, 3 December 2026: SQQQ moving -0.3% (-0.5%) to 8% (7.5%) over the 5 days; the
// map at $100K once and 0.1% a trade: 44.5% a year (43.3%), max drawdown 55.5% (60.5%).
CODE[130] = withDefaults(CODE[117], { name: "84-25 - Bare Steady climb", defaults: { fund: "tqqq", hold: 10, signal: "sqqq", days: 5, riseMin: -0.3, riseMax: 8, rsiDays: 2, rsiMin: 77, rsiMax: 92, park: "gld", splitDays: true } });
CODE[131] = withDefaults(CODE[125], { name: "84-25 - Bare Pullback in an up trend", defaults: { fund: "gld", hold: 3, signal: "psq", lowDays: 2, trendDays: 60, park: "qld", splitDays: false } });

// ----- TQQQ's price on the charts of the renamed entries that lack it -----
// #10, #19, #7 and #20 chart the fund or the measure their rule reads. As bare entries they get
// TQQQ's price as the chart's first panel, their own lines under it at full height, and their
// trades marked in their own panel. Nothing they trade changes.
function withTqqqPricePanel(base, panel) {
  const once = (text, find, repl, what) => {
    const at = text.indexOf(find);
    if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`withTqqqPricePanel(${panel}): ${what} must appear exactly once in the base`);
    return text.slice(0, at) + repl + text.slice(at + find.length);
  };
  let t = once(base, '  run(data, p) {\n', '  run(data, p) {\n    const BARE_RULE_PANEL = ' + JSON.stringify(panel) + ';\n    const res = (function (data, p) {\n', 'run(data, p)');
  t = once(t, 'log.push({', 'log.push({ tqqqPrice: data.tqqq[i] > 0 ? data.tqqq[i] : null, ...(["buy", "sell", "switch", "rebalance"].includes(action) ? { firedBy: BARE_RULE_PANEL } : {}),', 'the log row');
  t = once(t, 'columns: [', 'columns: [{ key: "tqqqPrice", label: "TQQQ", tip: "TQQQ\'s closing price." }, ', 'the columns list');
  if (!t.endsWith('\n  }\n}')) throw new Error(`withTqqqPricePanel(${panel}): the base must end with its run method`);
  return t.slice(0, -'\n  }\n}'.length) + '\n    })(data, p);\n'
    + '    res.lines = [{ key: "tqqqPrice", label: "TQQQ price", group: "TQQQ price" }].concat(res.lines.map(line => Object.assign({}, line, { group: BARE_RULE_PANEL, tall: true })));\n'
    + '    return res;\n  }\n}';
}
CODE[10] = withTqqqPricePanel(CODE[10], "Trend line");
CODE[19] = withTqqqPricePanel(CODE[19], "Golden cross");
CODE[7] = withTqqqPricePanel(CODE[7], "Dual momentum");
CODE[20] = withTqqqPricePanel(CODE[20], "Volatility");

// ===== The SMA strategy as code =============================================
// The user (2026-11-04): "I want built in sma panel ... converted into code,
// but still keeping all functionality as is, and the result should stay
// exactly the same." run() below carries the app's own SMA engine
// (js/simulate.js simulateSMA) and the tables it reads (js/data.js) as their
// source text, copied in when this file loads, and calls the engine the way a
// saved SMA strategy's line was computed (js/saved-configs.js, type "sma"):
// both run the same instructions on the same prices. The library's SMA entries
// (#43 and the overfit rows #33-#38) are this code with their own defaults.
//
// In node (the tests, the widget, the backtest harness) the page scripts the
// engine comes from may not be loaded yet: load what is missing.
if (typeof simulateSMA === 'undefined' && typeof require === 'function') {
  const vm = require('vm'), fs = require('fs'), path = require('path');
  if (typeof rollingSMA === 'undefined') vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'simulate.js'), 'utf8'));
}
const SMA_ENGINE_SOURCE = [wilderAverages, rollingSMA, rollingRSI, makeLazyIndicator, precomputeSMASeries, lastOfPeriod,
  getQuarter, getMonth, periodRows, _mondayOf, isWeekEnd, buildFormulaSchedule, simulateSMA].map(String).join('\n')
  + `\nconst SMA_ASSET_COL = ${JSON.stringify(SMA_ASSET_COL)}, SMA_UNLEVERAGED_OF = ${JSON.stringify(SMA_UNLEVERAGED_OF)};`;

// The settings, from the built-in SMA panel (index.html): its values, labels
// and tips, one dropdown per sentence piece. `select` is that panel's dropdown,
// for moving saved SMA strategies and old links over (SMA_PARAM_OF_SELECT);
// it stays out of the strategy's code.
const SMA_SETTINGS = [
  {section: "Signal"},
  {id: "fund",select: "select-sma-underlying",label: "Fund bought",text: "Buy {}",options: [{value: "tqqq",label: "TQQQ"},{value: "qld",label: "QLD"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"},{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"}]},
  {id: "signal",select: "select-sma-asset",label: "Signal from",text: "when {}",options: [{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"},{value: "tqqq",label: "TQQQ"},{value: "qld",label: "QLD"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"}]},
  {id: "window",select: "select-sma-window",label: "Average window (days)",text: "closes above its {}-day average price.",options: [5].concat(Array.from({ length: 18 }, (_, k) => 10 + 10 * k), Array.from({ length: 40 }, (_, k) => 181 + k), Array.from({ length: 22 }, (_, k) => 230 + 10 * k), Array.from({ length: 52 }, (_, k) => 449 + k))},
  {id: "entryBuf",select: "select-sma-entry-buf",label: "Buy buffer (%)",text: "Require at least {} above the average to buy,",unit: "%",options: Array.from({ length: 21 }, (_, k) => +(0.1 * k).toFixed(1)).concat([2.5, 3], Array.from({ length: 81 }, (_, k) => +(3.2 + 0.1 * k).toFixed(1)), Array.from({ length: 39 }, (_, k) => 12 + k))},
  {id: "exitBuf",select: "select-sma-exit-buf",label: "Sell buffer (%)",text: "and {} below it to sell.",unit: "%",options: Array.from({ length: 21 }, (_, k) => +(0.1 * k).toFixed(1)).concat(Array.from({ length: 6 }, (_, k) => +(2.5 + 0.5 * k).toFixed(1)), Array.from({ length: 7 }, (_, k) => 6 + k), Array.from({ length: 81 }, (_, k) => +(12.4 + 0.1 * k).toFixed(1)), Array.from({ length: 30 }, (_, k) => 21 + k))},
  {section: "Confirmation"},
  {id: "confirmBuy",select: "select-sma-confirm-buy",label: "Buy confirmation (days)",text: "Only buy after the signal holds for {} days,",options: [{ value: 0, label: "0 (instant)" }].concat(Array.from({ length: 100 }, (_, k) => 1 + k))},
  {id: "confirmSell",select: "select-sma-confirm-sell",label: "Sell confirmation (days)",text: "and sell after {} days.",options: [{ value: 0, label: "0 (instant)" }].concat(Array.from({ length: 100 }, (_, k) => 1 + k)),tip: "Days in a row the signal must hold before a trade.\nIt stops jumpy in-and-out trading.\nExample: at 3, QQQ must close below the line 3 days in a row to sell.\n0: trade the first day it crosses."},
  {id: "settleDays",select: "select-sma-settle",label: "Settlement days",text: "After any trade, wait {} trading days before the next.",fit: false,options: [{value: 0,label: "0 (instant)"},1,2,3,4,5],tip: "Trading days to wait after a trade before the next one.\nLike a cash account (T+N): money or shares take this long to settle.\nExample: at 2, a Monday sale can buy back on Wednesday at the earliest.\n0: no wait."},
  {section: "RSI", switch: true},
  {id: "rsiSellWindow",select: "select-sma-rsi-oh-window",label: "RSI sell window (days)",text: "Also sell when RSI({})",options: Array.from({ length: 100 }, (_, k) => 2 + k),tip: "How many days the RSI looks back.\nFewer days swing faster. 10 is a common middle.\nRSI runs 0 to 100.\nOver 70 or so, the price often pulls back. Under 30 or so, it often bounces.\nThis is the sell RSI. The buy rule has its own."},
  {id: "rsiSell",select: "select-sma-rsi-oh",label: "RSI sell level",text: "is {}.",options: (Array.from({ length: 190 }, (_, k) => +(5 + 0.5 * k).toFixed(1))).map(v => ({ value: v, label: "above " + v })).concat([{ value: 0, label: "off — never force a sell" }])},
  {id: "rsiBuyWindow",select: "select-sma-rsi-cool-window",label: "RSI buy window (days)",text: "Only buy once RSI({})",options: Array.from({ length: 100 }, (_, k) => 2 + k)},
  {id: "rsiBuy",select: "select-sma-rsi-cool",label: "RSI buy level",text: "is {}.",options: (Array.from({ length: 190 }, (_, k) => +(5 + 0.5 * k).toFixed(1))).map(v => ({ value: v, label: "below " + v })).concat([{ value: 0, label: "at any level (off)" }]),tip: "After a buy signal, waits to buy until the RSI is under this.\nExample: at 40, it waits for a pullback that takes the RSI under 40.\nThe number in RSI( ) is how many days it looks back.\nOff: buy as soon as the buy signal appears."},
  {section: "What to hold when you sell"},
  {id: "outAsset",select: "select-sma-out-asset",label: "Held when out",text: "When out of the market, hold {} instead.",options: ["cash",{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"},{value: "tqqq",label: "TQQQ"},{value: "qld",label: "QLD"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"}],tip: "What the money is in after a sell.\nCash: waits and earns the cash interest.\nQQQ or SPY: the plain market without leverage.\nMuch safer than a 3× fund, and it still grows if the market rises.\nExample: sell TQQQ, hold QQQ, back to TQQQ when the buy signal returns."},
  {id: "cashRate",select: "select-sma-cashrate",label: "Cash interest (%/yr)",text: "That cash earns {} a year.",fit: false,when: {outAsset: "cash"},options: [{value: 0,label: "0.0%"},{value: 0.5,label: "0.5%"},{value: 1,label: "1.0%"},{value: 1.5,label: "1.5%"},{value: 2,label: "2.0%"},{value: 2.5,label: "2.5%"},{value: 3,label: "3.0%"},{value: 3.5,label: "3.5%"},{value: 4,label: "4.0%"},{value: 4.5,label: "4.5%"},{value: 5,label: "5.0%"},{value: 5.5,label: "5.5%"},{value: 6,label: "6.0%"},{value: 6.5,label: "6.5%"},{value: 7,label: "7.0%"},{value: 7.5,label: "7.5%"},{value: 8,label: "8.0%"},{value: 8.5,label: "8.5%"},{value: 9,label: "9.0%"},{value: 9.5,label: "9.5%"},{value: 10,label: "10.0%"},{value: 10.5,label: "10.5%"},{value: 11,label: "11.0%"},{value: 11.5,label: "11.5%"},{value: 12,label: "12.0%"},{value: 12.5,label: "12.5%"},{value: 13,label: "13.0%"},{value: 14,label: "14.0%"},{value: 15,label: "15.0%"},{value: 16,label: "16.0%"},{value: 18,label: "18.0%"},{value: 20,label: "20.0%"}],tip: "Yearly rate earned on money held in cash."},
  {section: "Ease into your trades",tip: "Spreads a buy over days or months, a slice each trading day.\nSells always happen at once.\nExample: Ease out at 5 days sells the primary fund to cash at once.\nIt then buys the backup holding over the next 5 trading days.\nA buy signal before it ends stops it and switches to the primary fund."},
  {id: "easeIn",select: "select-sma-dca-in",label: "Ease in",text: "When you buy, ease into the primary fund over {}.",options: [{ value: 0, label: "instant" }].concat((Array.from({ length: 130 }, (_, k) => 1 + k).concat(Array.from({ length: 6 }, (_, k) => 147 + 21 * k))).map(v => ({ value: v, label: v >= 42 && v % 21 === 0 ? v / 21 + " months" : v + (v === 1 ? " day" : " days") })))},
  {id: "easeOut",select: "select-sma-dca-to-out",label: "Ease out",text: "When you sell, ease into your backup holding over {}.",options: [{ value: 0, label: "instant" }].concat((Array.from({ length: 130 }, (_, k) => 1 + k).concat(Array.from({ length: 6 }, (_, k) => 147 + 21 * k))).map(v => ({ value: v, label: v >= 42 && v % 21 === 0 ? v / 21 + " months" : v + (v === 1 ? " day" : " days") }))),tip: "After a sell, buys the backup holding over this many days or months.\nThe primary fund is sold at once.\nExample: 6 months buys about a sixth of the money each month.\nA buy signal midway stops it and goes back to the primary fund.\nNot used when the money is held in cash while out."},
  {section: "Trading cost"},
  {id: "tradeCost",select: "select-sma-cost",label: "Trading cost (%)",text: "Each buy or sell costs {} in fees and slippage.",unit: "%",fit: false,options: [0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1],tip: "Charged on every buy and sell, as a share of the amount traded."},
  {section: "Bubble insurance", switch: true, tip: "Sells everything to cash when a fund runs far above its average.\nA brake for bubbles like 1999 or late 2021, when a 3× fund is extra risky.\nIt acts whatever the main buy or sell signal says.\nIt always goes to cash. \"What to hold when you sell\" covers normal exits only."},
  {id: "brakeAsset",select: "select-sma-bg-asset",label: "Bubble brake reads",text: "Sell everything to cash when {}",options: [{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"},{value: "tqqq",label: "TQQQ"},{value: "qld",label: "QLD"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"}]},
  {id: "brakePct",select: "select-sma-bg-gtfo",label: "Bubble brake level",text: "is {}",options: (Array.from({ length: 200 }, (_, k) => 1 + k)).map(v => ({ value: v, label: "+" + v + "%" })).concat([{ value: 0, label: "off" }])},
  {id: "brakeWindow",select: "select-sma-bg-window",label: "Bubble brake average (days)",text: "above its {}-day average.",options: [5].concat(Array.from({ length: 16 }, (_, k) => 10 + 10 * k), Array.from({ length: 81 }, (_, k) => 165 + k), Array.from({ length: 26 }, (_, k) => 250 + 10 * k))}
];
const SMA_PARAM_OF_SELECT = Object.fromEntries(SMA_SETTINGS.filter(s => s.id).map(s => [s.select, s.id]));

// The code of an SMA strategy whose settings default to `defaults` ({ id: value }).
function smaStrategyCode(name, defaults) {
  const params = SMA_SETTINGS.map(s => {
    if (!s.id) return s;
    const { select, ...p } = s;
    if (!(s.id in defaults)) throw new Error(`smaStrategyCode(${name}): no default for ${s.id}`);
    return Object.assign(p, { default: defaults[s.id] });
  });
  return `{
  name: ${JSON.stringify(name)},
  params: ${JSON.stringify(params, null, 1).replace(/\n\s*/g, ' ')},
  columns: [
    { key: "signalClose", label: "Signal", tip: "The signal fund's close, the price the rules compare with its average." },
    { key: "average", label: "Average", tip: "The signal fund's moving average over the window." },
    { key: "rsiSell", label: "RSI sell", tip: "RSI over the sell window: a close at or above the sell level sells." },
    { key: "rsiBuy", label: "RSI buy", tip: "RSI over the buy window: a buy waits until it is under the buy level." },
    { key: "brakeGauge", label: "Bubble gauge", tip: "How far the bubble brake's fund sits above its own average, in percent." } ],
  run(data, p) {
    // ---- The app's SMA engine and the tables it reads (js/data.js, js/simulate.js) ----
${SMA_ENGINE_SOURCE}
    // ---- Its inputs, rebuilt from the prices the way the page builds them (js/init.js) ----
    const daily = data.dates.map((date, i) => ({ date, tqqq: data.tqqq[i], qqq: data.qqq[i], spy: data.spy[i], qld: data.qld[i], sso: data.sso[i], spxl: data.spxl[i], sqqq: data.sqqq[i], gld: data.gld[i], soxl: data.soxl[i], soxx: data.soxx[i], soxs: data.soxs[i], psq: data.psq[i], qid: data.qid[i], brkb: data.brkb[i] }));
    const dailyDateToIdx = new Map(data.dates.map((d, i) => [d, i]));
    const quarterlyData = periodRows(daily, getQuarter), monthlyData = periodRows(daily, getMonth);
    let smaAtDailyByKey, smaAtMonthlyByKey, rsiAtDailyByKey, rsiAtMonthlyByKey, dailyRows;
    precomputeSMASeries();
    const entryDate = p.entryDate || data.dates[p.startIdx], exitDate = p.exitDate || data.dates[p.endIdx];
    // The call a saved SMA strategy's line made (js/saved-configs.js), its
    // window pinned to this run's first and last day and its deposits from p.
    // The quarter range only says where the line is sampled (every quarter end
    // inside the window, as on the page); trades and values come from the dates.
    const r = simulateSMA(p.initial, p.monthly, (+p.cashRate || 0) / 100, 0, quarterlyData.length - 1, p.annualRaise, {
      schedule: { byDate: new Map(Object.entries(p.contributions || {})) },
      entryDateOverride: entryDate, exitDateOverride: exitDate,
      smaAsset: p.signal || "qqq", smaWindow: +p.window || 200, underlyingCol: SMA_ASSET_COL[p.fund] || 1,
      entryBufferPct: +p.entryBuf || 0, exitBufferPct: +p.exitBuf || 0,
      rsiOverheatThreshold: +p.rsiSell || 0, rsiCoolThreshold: +p.rsiBuy || 0,
      outAsset: p.outAsset || "cash", dcaInMonths: +p.easeIn || 0, dcaToOutMonths: +p.easeOut || 0,
      bgGtfoPct: +p.brakePct || 0, bgAsset: p.brakeAsset || "qqq", bgWindow: +p.brakeWindow || 0, tradeCostPct: +p.tradeCost || 0,
      rsiOhWindow: +p.rsiSellWindow || 10, rsiCoolWindow: +p.rsiBuyWindow || 10, rebalanceCheck: "daily",
      confirmBuySteps: +p.confirmBuy || 0, confirmSellSteps: +p.confirmSell || 0, settleDays: +p.settleDays || 0,
      emitDD: true, sampleWeekly: !!p.weeklyDisplay,
    });
    return smaResult(r);

    // ---- The engine's result as this strategy's log, holdings, dashboard and lines ----
    function smaResult(r) {
      const sig = p.signal || "qqq", SIG = sig.toUpperCase(), FUND = String(p.fund || "tqqq").toUpperCase();
      const W = +p.window || 200, entryBuf = +p.entryBuf || 0, exitBuf = +p.exitBuf || 0;
      const rsiSellLvl = +p.rsiSell || 0, rsiBuyLvl = +p.rsiBuy || 0, brakeLvl = +p.brakePct || 0;
      const brakeAsset = p.brakeAsset || "qqq", brakeW = +p.brakeWindow || W;
      const avgArr = smaAtDailyByKey[sig + "_" + W] || [], brakeArr = smaAtDailyByKey[brakeAsset + "_" + brakeW] || [];
      const rsiS = rsiAtDailyByKey[sig + "_" + (+p.rsiSellWindow || 10)] || [], rsiB = rsiAtDailyByKey[sig + "_" + (+p.rsiBuyWindow || 10)] || [];
      const num = (v) => (typeof v === "number" && isFinite(v)) ? v : undefined;
      // The signal fund's close today that would put its RSI on a level, from
      // yesterday's Wilder averages (as the app's SMA panel draws it): the level
      // lines name it in brackets, for an order at a price.
      const rsiLevel = (prev, ag, al, n, x) => {
        if (!(x > 0 && x < 100) || !(prev > 0) || ag == null || al == null) return undefined;
        const rs = x / (100 - x), m = n - 1, rise = m * (rs * al - ag);
        return rise >= 0 ? prev + rise : prev - m * (ag / rs - al);
      };
      const wS = rsiSellLvl > 0 ? wilderAverages(data[sig], +p.rsiSellWindow || 10) : null, wB = rsiBuyLvl > 0 ? wilderAverages(data[sig], +p.rsiBuyWindow || 10) : null;
      const rsiLevelPx = (w, n, lvl, i) => w && i > 0 ? rsiLevel(data[sig][i - 1], w.ag[i - 1], w.al[i - 1], n, lvl) : undefined;
      // The readings every log row carries, for the columns and the signal chart.
      const reading = (i) => {
        const a = num(avgArr[i]), b = num(brakeArr[i]), o = { signalClose: data[sig][i] };
        if (a != null) { o.average = a; if (entryBuf > 0) o.buyLine = a * (1 + entryBuf / 100); if (exitBuf > 0) o.sellLine = a * (1 - exitBuf / 100); }
        if (num(rsiS[i]) != null) { o.rsiSell = rsiS[i]; if (rsiSellLvl > 0) { o.rsiSellLevel = rsiSellLvl; o.rsiSellLevelPx = rsiLevelPx(wS, +p.rsiSellWindow || 10, rsiSellLvl, i); } }
        if (num(rsiB[i]) != null) { o.rsiBuy = rsiB[i]; if (rsiBuyLvl > 0) { o.rsiBuyLevel = rsiBuyLvl; o.rsiBuyLevelPx = rsiLevelPx(wB, +p.rsiBuyWindow || 10, rsiBuyLvl, i); } }
        if (b != null && data[brakeAsset][i] > 0) { o.brakeGauge = (data[brakeAsset][i] / b - 1) * 100; o.brakePrice = data[brakeAsset][i]; if (brakeLvl > 0) { o.brakeLevel = brakeLvl; o.brakeLevelPx = b * (1 + brakeLvl / 100); } }
        return o;
      };
      const pct = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2) + "%";
      // Why a trade fired, from the readings on its day, and the panel it marks.
      const why = (e, i, rd) => {
        const gap = rd.average ? (rd.signalClose / rd.average - 1) * 100 : null, vs = gap == null ? "" : SIG + " " + pct(gap) + " vs its " + W + "-day average";
        if (e.action === "BG-GTFO") return ["Sold to cash: the bubble brake, " + brakeAsset.toUpperCase() + " " + pct(rd.brakeGauge || 0) + " vs its " + brakeW + "-day average", "Bubble brake"];
        if (e.action === "BG-CLEAR") return ["Bought " + FUND + ": the bubble brake released, " + vs, "Bubble brake"];
        if (e.action === "EXIT") {
          if (rsiSellLvl > 0 && rd.rsiSell >= rsiSellLvl && !(gap != null && gap < -exitBuf)) return ["Sold " + FUND + ": RSI(" + (+p.rsiSellWindow || 10) + ") " + rd.rsiSell.toFixed(1) + " at or above " + rsiSellLvl, "RSI"];
          return ["Sold " + FUND + " to " + (e.held === "cash" ? "cash" : String(e.held).toUpperCase()) + ": " + vs, SIG + " trend"];
        }
        if (e.action === "ENTER") return ["Bought " + FUND + ": " + vs + (rsiBuyLvl > 0 && rd.rsiBuy != null ? ", RSI(" + (+p.rsiBuyWindow || 10) + ") " + rd.rsiBuy.toFixed(1) : ""), SIG + " trend"];
        if (e.action === "DCA-ADD") return ["Easing in: another slice of " + String(e.held).toUpperCase(), SIG + " trend"];
        return ["", null];
      };
      const ACTION = { START: "start", ENTER: "buy", EXIT: "sell", "BG-GTFO": "sell", "BG-CLEAR": "buy", "DCA-ADD": "ease-in", CONTRIB: "contribution", END: "end" };
      // Which of a day's events names its row: a sale or buy over easing in, over a deposit.
      const RANK = { "BG-GTFO": 5, EXIT: 5, ENTER: 4, "BG-CLEAR": 4, "DCA-ADD": 3, CONTRIB: 2, START: 1, END: 1 };
      const HELD = (h) => h === "cash" ? "CASH" : String(h).toUpperCase();
      const events = new Map();
      for (const e of r.smaLog || []) { if (!events.has(e.date)) events.set(e.date, []); events.get(e.date).push(e); }
      const points = new Map((r.smaPoints || []).map(pt => [pt.date, pt]));
      const holdAt = new Map((r.ddControls || []).map(c => [c.date, c]));
      const days = new Set([...events.keys(), ...points.keys()]);
      if (p.dailyDisplay) for (const c of r.ddControls || []) days.add(c.date);
      const valueOf = (c, i) => { let v = c.cash || 0; for (const a in c.h) v += c.h[a] * (data[a][i] || 0); return v; };
      const log = [];
      // One row per logged day, at the day's closing value: the engine's sampled
      // point, else its holdings after the day.
      for (const date of [...days].sort()) {
        const i = dailyDateToIdx.get(date), rd = reading(i), evs = events.get(date) || [];
        const pt = points.get(date), c = holdAt.get(date);
        const value = pt ? pt.value : c ? valueOf(c, i) : evs[evs.length - 1].total;
        if (!evs.length) { log.push(Object.assign({ date, value, action: "hold", note: "" }, rd)); continue; }
        // The day's events as one row: its main trade, the day's deposits and
        // fees, the holdings after its last event.
        const main = evs.reduce((a, b) => (RANK[b.action] || 0) > (RANK[a.action] || 0) ? b : a), last = evs[evs.length - 1];
        const [note, firedBy] = why(main, i, rd);
        const contributed = evs.reduce((s, e) => s + (e.action === "CONTRIB" ? e.contribAmt || 0 : 0), 0);
        const row = Object.assign({ date, value, action: main.action === "EXIT" && main.held !== "cash" ? "switch" : (ACTION[main.action] || "hold"), note,
          held: HELD(last.held), price: last.price, shares: last.shares, cash: last.cash, fee: evs.reduce((s, e) => s + (e.fee || 0), 0), invested: last.invested }, rd);
        if (contributed) row.contributed = contributed;
        if (firedBy) row.firedBy = firedBy;
        log.push(row);
      }
      const lines = [
        { key: "signalClose", label: SIG + " close", group: SIG + " trend" }, { key: "average", label: W + "-day average", group: SIG + " trend" } ];
      if (entryBuf > 0) lines.push({ key: "buyLine", label: "Buy above (+" + entryBuf + "%)", group: SIG + " trend" });
      if (exitBuf > 0) lines.push({ key: "sellLine", label: "Sell below (−" + exitBuf + "%)", group: SIG + " trend" });
      if (rsiSellLvl > 0 || rsiBuyLvl > 0) {
        // The RSI panel is drawn at full height with one rule on as with both: a reading that swings between 0 and 100 needs the room.
        if (rsiSellLvl > 0) lines.push({ key: "rsiSell", label: "RSI(" + (+p.rsiSellWindow || 10) + ")", unit: "num", group: "RSI", priceKey: "signalClose", tall: true }, { key: "rsiSellLevel", label: "Sell at " + rsiSellLvl, unit: "num", group: "RSI", priceKey: "rsiSellLevelPx" });
        if (rsiBuyLvl > 0) lines.push({ key: "rsiBuy", label: "RSI(" + (+p.rsiBuyWindow || 10) + ")", unit: "num", group: "RSI", priceKey: "signalClose", tall: true }, { key: "rsiBuyLevel", label: "Buy under " + rsiBuyLvl, unit: "num", group: "RSI", priceKey: "rsiBuyLevelPx" });
      }
      if (brakeLvl > 0) lines.push({ key: "brakeGauge", label: brakeAsset.toUpperCase() + " vs " + brakeW + "-day average", unit: "%", group: "Bubble brake", priceKey: "brakePrice" }, { key: "brakeLevel", label: "To cash at +" + brakeLvl + "%", unit: "%", group: "Bubble brake", priceKey: "brakeLevelPx" });
      return { log, holdings: r.ddControls || [], lines, signals: smaSignals() };
    }

    // ---- The dashboard: where each rule stands on the run's last day (as the built-in panel's) ----
    function smaSignals() {
      const di = p.endIdx, sig = p.signal || "qqq", AN = sig.toUpperCase(), W = +p.window || 200;
      const avg = (smaAtDailyByKey[sig + "_" + W] || [])[di];
      if (avg == null) return null;
      const price = data[sig][di], gap = (price / avg - 1) * 100, above = price > avg;
      const entryBuf = +p.entryBuf || 0, exitBuf = +p.exitBuf || 0, ohWin = +p.rsiSellWindow || 10, coolWin = +p.rsiBuyWindow || 10;
      const rsiOh = +p.rsiSell || 0, rsiCool = +p.rsiBuy || 0, bgAsset = p.brakeAsset || "qqq", bgGtfo = +p.brakePct || 0, bgWin = +p.brakeWindow || W;
      const arr = smaAtDailyByKey[sig + "_" + W];
      let runDays = 0;
      for (let j = di; j >= 0; j--) { const s = arr[j]; if (s == null) break; if ((data[sig][j] > s) === above) runDays++; else break; }
      const money = (v) => "$" + (v >= 100 ? v.toFixed(2) : v.toPrecision(4));
      const pctS = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2) + "%";
      const rsiAt = (w) => { const a = rsiAtDailyByKey[sig + "_" + w]; return a && a[di] != null ? a[di] : null; };
      const ohV = rsiAt(ohWin), clV = rsiAt(coolWin);
      const bgArr = smaAtDailyByKey[bgAsset + "_" + bgWin], bgPct = bgArr && bgArr[di] != null ? (data[bgAsset][di] / bgArr[di] - 1) * 100 : null;
      const rsiCard = (label, w, v, thr, cmp) => ({ label: "RSI(" + w + ") · " + label, icon: "activity", value: v == null ? "—" : v.toFixed(1),
        sub: thr <= 0 ? "off" : v == null ? "" : cmp + " " + thr + ((cmp === "above" ? v >= thr : v <= thr) ? " · hit" : ""),
        tone: thr > 0 && v != null && (cmp === "above" ? v >= thr : v <= thr) ? "bad" : undefined,
        tip: "Relative Strength Index of " + AN + " over " + w + " days, a 0 to 100 momentum gauge.\\n" + (cmp === "above" ? "Sell rule: sells when it climbs above the sell level." : "Buy rule: waits until it cools below the buy level before buying back.") });
      const cards = [
        { label: AN + " vs " + W + "-day avg", icon: above ? "trendUp" : "trendDown", value: (above ? "▲ " : "▼ ") + pctS(gap), tone: above ? "good" : "bad",
          sub: money(price) + " vs " + money(avg) + " avg", tip: AN + "'s latest close against its " + W + "-day moving average.\\nAbove it, the trend rule leans in. Below it, out." },
        { label: "Days " + (above ? "above" : "below") + " avg", icon: "clock", value: String(runDays), sub: "since " + AN + " last crossed",
          tip: "How many trading days in a row " + AN + " has stayed on its current side of the moving average." } ];
      if (entryBuf > 0 || exitBuf > 0) cards.push({ label: "Buffer bands", icon: "sliders", value: "+" + entryBuf + "% / −" + exitBuf + "%",
        sub: "buy > " + money(avg * (1 + entryBuf / 100)) + " · sell < " + money(avg * (1 - exitBuf / 100)),
        tip: "Buys only once the price is " + entryBuf + "% above the average.\\nSells only once it is " + exitBuf + "% below." });
      cards.push(rsiCard("sell", ohWin, ohV, rsiOh, "above"), rsiCard("buy", coolWin, clV, rsiCool, "below"));
      if (bgPct != null) cards.push({ label: bgAsset.toUpperCase() + " vs " + bgWin + "-day avg", icon: "shield", value: pctS(bgPct),
        tone: bgGtfo > 0 && bgPct >= bgGtfo ? "bad" : bgPct >= 0 ? "good" : "bad", sub: bgGtfo > 0 && bgPct >= bgGtfo ? "armed — would sell to cash" : bgGtfo > 0 ? "to cash at +" + bgGtfo + "%" : "off",
        tip: "The bubble-insurance gauge: how far " + bgAsset.toUpperCase() + " sits above its own " + bgWin + "-day average." + (bgGtfo > 0 ? "\\nAt +" + bgGtfo + "% the brake sells everything to cash." : "\\nThe brake is off.") });
      const P = String(p.fund || "tqqq").toUpperCase(), backup = p.outAsset || "cash", B = backup === "cash" ? "cash" : backup.toUpperCase();
      const trendIn = gap > entryBuf, hot = rsiOh > 0 && ohV != null && ohV >= rsiOh, blocked = rsiCool > 0 && clV != null && clV >= rsiCool, armed = bgGtfo > 0 && bgPct != null && bgPct >= bgGtfo;
      const reasons = [{ name: "Trend", val: AN + " " + pctS(gap) + " vs " + W + "d", tag: trendIn ? "in · " + P : "out · " + B, lean: trendIn ? "buy" : "out" }];
      if (rsiOh > 0) reasons.push({ name: "Overheat", val: "RSI(" + ohWin + ") " + (ohV == null ? "—" : ohV.toFixed(1)), tag: hot ? "sell ≥" + rsiOh : "clear", lean: hot ? "out" : "buy" });
      if (rsiCool > 0) reasons.push({ name: "Re-entry", val: "RSI(" + coolWin + ") " + (clV == null ? "—" : clV.toFixed(1)), tag: blocked ? "wait <" + rsiCool : "open", lean: blocked ? "out" : "buy" });
      if (bgGtfo > 0) reasons.push({ name: "Bubble", val: bgAsset.toUpperCase() + " " + (bgPct == null ? "—" : pctS(bgPct)), tag: armed ? "cash +" + bgGtfo + "%" : "off", lean: armed ? "cash" : "buy" });
      const easeIn = +p.easeIn || 0;
      const decision = armed ? { action: "Move to cash", note: "the bubble brake overrides the trend", tone: "bad", reasons }
        : trendIn && !hot && !blocked ? { action: "Buy " + P, note: easeIn > 1 ? "eased in over " + easeIn + " trading days" : "all at once", tone: "good", reasons }
        : { action: B === "cash" ? "Stay in cash" : "Buy " + B, note: B === "cash" ? "buy signal is off" : "the backup fund — buy signal is off", tone: "bad", reasons };
      return { cards, decision };
    }
  }
}`;
}

// The library's SMA entries: the app's SMA 200 (#43) and the SMA overfit
// explorer's rows (#33-#38), each at its own settings (its former preset).
// SMA_LIBRARY_NUMBERS also tells js/saved-configs.js which entries a saved SMA
// strategy of the old kind can be a copy of (smaAsCodeConfig).
const SMA_LIBRARY = {
  43: ["SMA 200", {"fund": "tqqq", "signal": "qqq", "window": 200, "entryBuf": 0, "exitBuf": 0, "confirmBuy": 0, "confirmSell": 0, "settleDays": 1, "rsiSellWindow": 9, "rsiSell": 90, "rsiBuyWindow": 7, "rsiBuy": 80, "outAsset": "cash", "cashRate": 2, "easeIn": 15, "easeOut": 15, "tradeCost": 0.02, "brakeAsset": "tqqq", "brakePct": 40, "brakeWindow": 200}],
  // #33 at the user's pick on the map of 2010-2025 (28 November 2026: "also set these two as defaults"), fifteen moved
  // from the explorer's row: fund sso, window 280, exitBuf 1.9, confirmBuy 3, confirmSell 10, rsiSellWindow 3, rsiSell 20,
  // rsiBuyWindow 22, rsiBuy 55, outAsset tqqq, easeIn 10, easeOut 5, brakeAsset tqqq, brakePct 55, brakeWindow 250. With
  // $80K and $3K a month 110.7% a year, max drawdown 49.0% (79.6%, 74.0% before; the map: 111.9%, 49.0% and 79.8%, 74.0%).
  // #33 since 3 December 2026: the user's next pick on the same map, fitted at a 0.1% trading cost and shipped at 0.02%
  // ("set these defaults"): fund sqqq (qid), signal spxl (spy), window 400 (360), entryBuf 10.7 (5), exitBuf 3 (14),
  // rsiSell 21 (23), rsiBuyWindow 4 (3), rsiBuy 29.5 (24), easeIn 28 days (252), brakePct 28 (41), brakeWindow 330 (480),
  // and cashRate 4 (0), the rate the user's copy was fitted with. The map 131.3% a year, max drawdown 73.4% (98.8%, 54.3%).
  33: ["10-25 - SMA · max return", {"fund": "sqqq", "signal": "spxl", "window": 400, "entryBuf": 10.7, "exitBuf": 3, "confirmBuy": 4, "confirmSell": 13, "settleDays": 5, "rsiSellWindow": 2, "rsiSell": 21, "rsiBuyWindow": 4, "rsiBuy": 29.5, "outAsset": "soxl", "cashRate": 2, "easeIn": 28, "easeOut": 0, "tradeCost": 0.02, "brakeAsset": "sso", "brakePct": 28, "brakeWindow": 330}],
  // #34, #36, #37 and #38 since 3 December 2026: cash at 4% (0% in the explorer rows they came from), the rate every
  // other SMA and 9sig entry uses (the user: "set cash 4% for sma please, it should have been 4%").
  34: ["10-25 - SMA · min drawdown", {"fund": "tqqq", "signal": "qqq", "window": 30, "entryBuf": 0.1, "exitBuf": 3.5, "confirmBuy": 3, "confirmSell": 10, "settleDays": 1, "rsiSellWindow": 4, "rsiSell": 65, "rsiBuyWindow": 17, "rsiBuy": 65, "outAsset": "sso", "cashRate": 2, "easeIn": 7, "easeOut": 42, "tradeCost": 0.02, "brakeAsset": "sso", "brakePct": 35, "brakeWindow": 270}],
  // #35 at the user's pick on the map of 1984-2025, 3 December 2026 ("set this as default", "you do what I say please",
  // then the next pick: "set these defaults"), run at $100K once and 0.1% a trade, shipped at 0.02% (the ones before in
  // brackets): QID (SPY) on BRKB's (QQQ's) 120-day average (30), in 9.1% over it (13%), out 1% under (12%), after 3 days
  // in (0) and 39 out (10), 4 days between trades (5); RSI(3) over 31 sells (RSI(6) over 80), RSI(41) under 58.5 to buy
  // (RSI(16) under 70); cash at 4% (0%); eased in over 96 trading days (7) and out over 147, the "7 months" (25); the
  // brake on QQQ (SSO) 27% (30%) over its 330-day average (270). The map: 61.6% a year, max drawdown 62.4% (43.6%, 84.4%
  // at the settings before; the user's copy that morning 57.4%, 62.9%).
  35: ["84-25 - SMA", {"fund": "qid", "signal": "brkb", "window": 120, "entryBuf": 9.1, "exitBuf": 1, "confirmBuy": 3, "confirmSell": 39, "settleDays": 4, "rsiSellWindow": 3, "rsiSell": 31, "rsiBuyWindow": 41, "rsiBuy": 58.5, "outAsset": "tqqq", "cashRate": 2, "easeIn": 96, "easeOut": 147, "tradeCost": 0.02, "brakeAsset": "qqq", "brakePct": 27, "brakeWindow": 330}],
  36: ["SMA · min drawdown 1990–2025", {"fund": "tqqq", "signal": "spxl", "window": 220, "entryBuf": 0, "exitBuf": 5, "confirmBuy": 0, "confirmSell": 10, "settleDays": 0, "rsiSellWindow": 2, "rsiSell": 15, "rsiBuyWindow": 8, "rsiBuy": 45, "outAsset": "cash", "cashRate": 2, "easeIn": 4, "easeOut": 12, "tradeCost": 0.02, "brakeAsset": "sso", "brakePct": 30, "brakeWindow": 270}],
  37: ["SMA · max return 1953–2025", {"fund": "tqqq", "signal": "spxl", "window": 20, "entryBuf": 0.4, "exitBuf": 0.4, "confirmBuy": 0, "confirmSell": 0, "settleDays": 0, "rsiSellWindow": 12, "rsiSell": 80, "rsiBuyWindow": 17, "rsiBuy": 0, "outAsset": "spy", "cashRate": 2, "easeIn": 1, "easeOut": 6, "tradeCost": 0.02, "brakeAsset": "qld", "brakePct": 35, "brakeWindow": 300}],
  38: ["SMA · min drawdown 1953–2025", {"fund": "qld", "signal": "spxl", "window": 20, "entryBuf": 0.5, "exitBuf": 0.3, "confirmBuy": 0, "confirmSell": 0, "settleDays": 1, "rsiSellWindow": 8, "rsiSell": 85, "rsiBuyWindow": 25, "rsiBuy": 75, "outAsset": "cash", "cashRate": 2, "easeIn": 0, "easeOut": 5, "tradeCost": 0.02, "brakeAsset": "qqq", "brakePct": 20, "brakeWindow": 250}]
};
const SMA_LIBRARY_NUMBERS = Object.keys(SMA_LIBRARY).map(Number);
for (const n of SMA_LIBRARY_NUMBERS) CODE[n] = smaStrategyCode(...SMA_LIBRARY[n]);

// ===== The 9sig strategy as code ============================================
// Same recipe as the SMA strategy above (the user, 2026-11-04: "when you
// complete sma, let's get started with 9sig too"): run() carries the app's own
// 9sig engine (js/simulate.js simulate) and the tables and calendars it reads
// (js/data.js, js/utils.js fmt) as their source text, rebuilds them from the
// prices as js/init.js does, and calls the engine the way a saved 9sig
// strategy's line was computed (js/saved-configs.js, type "9sig"). The
// library's 9sig entries (#42 and the overfit rows #27-#32) are this code with
// their own defaults.
if (typeof simulate === 'undefined' && typeof require === 'function') {
  const vm = require('vm'), fs = require('fs'), path = require('path');
  if (typeof rollingSMA === 'undefined') vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'simulate.js'), 'utf8'));
}
if (typeof fmt === 'undefined' && typeof require === 'function') {
  // utils.js touches the window when it loads, so node takes only fmt from it.
  const src = require('fs').readFileSync(require('path').join(__dirname, 'utils.js'), 'utf8'), start = src.indexOf('function fmt(');
  let end = src.indexOf('{', start), depth = 0;
  for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; }
  require('vm').runInThisContext(src.slice(start, end + 1));
}
const NINESIG_ENGINE_SOURCE = [simulate, buildFormulaSchedule, walkWeekEnds, isWeekEnd, _mondayOf, fmt, lastOfPeriod, getQuarter,
  getMonth, getWeek, getYear, periodRows, buildPeriodData, buildMonthsInPeriod, precomputePeriodSeries, precomputeMonthlyByQuarter,
  buildEnvelopeQData, buildExactRangeQData].map(String).join('\n')
  + `\nconst PERIOD_DAYS = ${JSON.stringify(PERIOD_DAYS)}, COL_TO_DAILY_KEY = ${JSON.stringify(COL_TO_DAILY_KEY)}, SMA_ASSET_COL = ${JSON.stringify(SMA_ASSET_COL)};`;

// The settings, from the built-in 9sig panel (index.html, its "what if" part
// included): values, labels and tips; `select` as for SMA_SETTINGS.
const NINESIG_SETTINGS = [
  {section: "Start"},
  {id: "cashPct",select: "select-9sig-cash",label: "Entry cash share (%)",text: "Divide the entry amount into {}",unit: "%",options: Array.from({ length: 101 }, (_, k) => k)},
  {id: "parkAsset",select: "select-9sig-park-asset",label: "Safety slice held in",text: "held as {}",options: ["cash",{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"},{value: "qld",label: "QLD"},{value: "tqqq",label: "TQQQ"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"}],tip: "What the safety slice, your cash share, is held in.\nCash earns the cash interest.\nA fund: new money and rebalances buy into it, and no cash interest is paid.\nA leveraged fund here leverages both slices."},
  {id: "fund",select: "select-9sig-underlying",label: "Fund",text: "and use the rest to buy {}.",options: [{value: "tqqq",label: "TQQQ"},{value: "qld",label: "QLD"},{value: "sso",label: "SSO"},{value: "spxl",label: "SPXL"},{value: "sqqq",label: "SQQQ"},{value: "gld",label: "GLD"},{value: "soxl",label: "SOXL"},{value: "soxx",label: "SOXX"},{value: "soxs",label: "SOXS"},{value: "psq",label: "PSQ"},{value: "qid",label: "QID"},{value: "brkb",label: "BRKB"},{value: "qqq",label: "QQQ"},{value: "spy",label: "SPY"}]},
  {id: "cashRate",select: "select-9sig-cashrate",label: "Cash interest (%/yr)",text: "That parked cash earns {} a year.",fit: false,when: {parkAsset: "cash"},options: [{value: 0,label: "0.0%"},{value: 0.5,label: "0.5%"},{value: 1,label: "1.0%"},{value: 1.5,label: "1.5%"},{value: 2,label: "2.0%"},{value: 2.5,label: "2.5%"},{value: 3,label: "3.0%"},{value: 3.5,label: "3.5%"},{value: 4,label: "4.0%"},{value: 4.5,label: "4.5%"},{value: 5,label: "5.0%"},{value: 5.5,label: "5.5%"},{value: 6,label: "6.0%"},{value: 6.5,label: "6.5%"},{value: 7,label: "7.0%"},{value: 7.5,label: "7.5%"},{value: 8,label: "8.0%"},{value: 8.5,label: "8.5%"},{value: 9,label: "9.0%"},{value: 9.5,label: "9.5%"},{value: 10,label: "10.0%"},{value: 10.5,label: "10.5%"},{value: 11,label: "11.0%"},{value: 11.5,label: "11.5%"},{value: 12,label: "12.0%"},{value: 12.5,label: "12.5%"},{value: 13,label: "13.0%"},{value: 14,label: "14.0%"},{value: 15,label: "15.0%"},{value: 16,label: "16.0%"},{value: 18,label: "18.0%"},{value: 20,label: "20.0%"}],tip: "Yearly rate earned on money held in cash."},
  {section: "Target"},
  {id: "period",select: "select-9sig-period",label: "Rebalance every",text: "Rebalance {}",options: ["weekly","monthly","quarterly","yearly"],tip: "How often you rebalance.\nThe target growth is per period: quarterly at 9% grows the target 9% a quarter.\nClassic 9sig is quarterly at 9%."},
  {id: "growth",select: "select-9sig-growth",label: "Target growth (%)",text: "and grow the target by {}.",unit: "%",options: Array.from({ length: 6 }, (_, k) => +(0.5 + 0.1 * k).toFixed(1)).concat(Array.from({ length: 12 }, (_, k) => +(1.5 + 0.5 * k).toFixed(1)), Array.from({ length: 85 }, (_, k) => +(7.1 + 0.1 * k).toFixed(1)), Array.from({ length: 29 }, (_, k) => +(16 + 0.5 * k).toFixed(1)), Array.from({ length: 120 }, (_, k) => 31 + k)),tip: "How much the target grows each period.\n9% a quarter is standard for 3× funds like TQQQ and SPXL.\nUse less for 2× funds like QLD and SSO."},
  {section: "Crash and rally"},
  {id: "crashDrop",select: "select-9sig-crashdrop",label: "Crash hold after a fall of (%)",text: "In a crash, hold instead of selling once the stock has fallen {}",unit: "%",options: Array.from({ length: 100 }, (_, k) => 1 + k).concat(Array.from({ length: 5 }, (_, k) => 110 + 10 * k), [180])},
  {id: "crashWindow",select: "select-9sig-crashwin",label: "Crash high over the past",text: "below its past {} high.",options: (Array.from({ length: 120 }, (_, k) => 1 + k)).map(v => ({ value: v, label: v % 12 === 0 && v >= 24 ? v / 12 + " years" : v % 3 === 0 ? v / 3 + (v === 3 ? " quarter" : " quarters") : v + (v === 1 ? " month" : " months") })),tip: "How far back the crash rule looks for the high.\nStandard 9sig uses 2 years.\nIn a crash, the usual sell is skipped for up to two rebalances in a row.\nThat avoids selling at the bottom."},
  {id: "spikeTarget",select: "select-9sig-spike-target",label: "Stock share after profits",text: "After a big rally, take profits back down to {}",unit: "%",options: Array.from({ length: 101 }, (_, k) => k)},
  {id: "spike",select: "select-9sig-spike",label: "Rally gain that takes profits (%)",text: "stock once gains hit {} in one period.",unit: "%",options: [{ value: 0, label: "off" }].concat([5, 10].concat(Array.from({ length: 106 }, (_, k) => 15 + k), Array.from({ length: 36 }, (_, k) => 125 + 5 * k), [350, 400, 500])),tip: "A gain this big in one period takes profits.\nIt sells back down to the stock share you picked.\nThis keeps one big spike from leaving you too heavy in the fund.\nOff: let a rally run."},
  {section: "Buying and costs"},
  {id: "buyPower",select: "select-9sig-buypower",label: "Largest buy, share of cash (%)",text: "A buy never spends more than {} of your cash.",unit: "%",options: Array.from({ length: 100 }, (_, k) => 1 + k),tip: "The most of your cash one buy can spend, so you keep some spare.\nStandard 9sig spends 90% and keeps 10%.\n100%: spend all your cash on every buy."},
  {id: "tradeCost",select: "select-9sig-cost",label: "Trading cost (%)",text: "Each rebalance trade costs {} in fees and slippage.",unit: "%",fit: false,options: [0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1],tip: "Charged on every buy and sell, as a share of the amount traded."},
  {section: "What if"},
  {id: "deploy",select: "select-9sig-deploy",label: "Contributions straight into stock (%)",text: "Put {} of each contribution straight into stock.",unit: "%",options: [0].concat(Array.from({ length: 99 }, (_, k) => 2 + k)),tip: "The share of each monthly contribution that buys the fund right away.\n0%: 9sig holds each contribution as cash until the next rebalance.\nThe entry amount is not affected."},
  {id: "rebalancePoint",select: "select-9sig-rebalance-point",label: "Rebalance point (%)",text: "Rebalance {} of the way through each period.",unit: "%",fit: false,options: [0,5,10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,100],tip: "Where in each period the rebalance happens.\n0%: near the start. 100%: near the end.\nUse it to test how much the exact rebalance day matters."},
  {id: "targetBase",select: "select-9sig-target-compound",label: "Target grows from",text: "Grow each period's target from the {}.",options: [{value: "holding",label: "prior holding"},{value: "target",label: "prior target"}],tip: "What the next target grows from: last period's holding or its target.\nExample at 9%: the target was $10,000 and you held $8,000.\nFrom the holding: $8,720. From the target: $10,900."}
];
const NINESIG_PARAM_OF_SELECT = Object.fromEntries(NINESIG_SETTINGS.filter(s => s.id).map(s => [s.select, s.id]));

// `bare`: the engine's target rule on its own (#275). `bare.rails` gives the settings left out and the value each
// runs at, where its rule is off; `bare.title` names the rule in the explanation, which then leaves the rails out.
function nineSigStrategyCode(name, defaults, bare) {
  const rails = bare ? bare.rails : {}, unknown = Object.keys(rails).find(id => !NINESIG_SETTINGS.some(s => s.id === id));
  if (unknown) throw new Error(`nineSigStrategyCode(${name}): no setting ${unknown} to leave out`);
  const kept = NINESIG_SETTINGS.filter(s => !(s.id in rails));
  const params = kept.filter((s, k) => s.id || (kept[k + 1] && kept[k + 1].id)).map(s => {   // a section with no setting left goes too
    if (!s.id) return s;
    const { select, ...p } = s;
    if (!(s.id in defaults)) throw new Error(`nineSigStrategyCode(${name}): no default for ${s.id}`);
    return Object.assign(p, { default: defaults[s.id] });
  });
  return `{
  name: ${JSON.stringify(name)},
  params: ${JSON.stringify(params, null, 1).replace(/\n\s*/g, ' ')},
  columns: [
    { key: "holding", label: "Holding", tip: "What the fund side is worth after the day's trades." },
    { key: "target", label: "Target", tip: "The value the fund side is steered to.\\nLast target grown by the target growth, plus half of new money." },
    { key: "cashValue", label: "Cash side", tip: "The safety slice: cash, or the fund it is parked in." } ],
  series: [
    { key: "holding", label: "Holding", dash: "dot" }, { key: "target", label: "Target", dash: "dash" }, { key: "cashValue", label: "Cash", dash: "dashdot" } ],
  run(data, p) {
${bare ? `    p = Object.assign({}, p, ${JSON.stringify(rails)});   // the rails this rule runs without, each at the value that turns it off\n` : ''}    // ---- The app's 9sig engine and what it reads (js/simulate.js, js/data.js, js/utils.js) ----
${NINESIG_ENGINE_SOURCE}
    // ---- Its inputs, rebuilt from the prices as the page builds them (js/init.js) ----
    const daily = data.dates.map((date, i) => ({ date, tqqq: data.tqqq[i], qqq: data.qqq[i], spy: data.spy[i], qld: data.qld[i], sso: data.sso[i], spxl: data.spxl[i], sqqq: data.sqqq[i], gld: data.gld[i], soxl: data.soxl[i], soxx: data.soxx[i], soxs: data.soxs[i], psq: data.psq[i], qid: data.qid[i], brkb: data.brkb[i] }));
    const dailyDateToIdx = new Map(data.dates.map((d, i) => [d, i]));
    const quarterlyData = periodRows(daily, getQuarter), monthlyData = periodRows(daily, getMonth);
    let weeklyData = null, yearlyData = null, periodDataByName = null, monthsInPeriodByName = null, monthlyByQuarter = null;
    precomputePeriodSeries();
    precomputeMonthlyByQuarter();
    const entryDate = p.entryDate || data.dates[p.startIdx], exitDate = p.exitDate || data.dates[p.endIdx];
    const period = p.period || "quarterly", cd = +p.crashDrop, sp = +p.spike;
    // A quarter window runs on its quarter rows; exact days (the chart's date
    // picker, p.exactWindow, or any window not on quarter ends) run on a calendar
    // of those days, as the page does.
    const qEntry = quarterlyData.findIndex(r => r[0] === entryDate), qExit = quarterlyData.findIndex(r => r[0] === exitDate);
    const exact = !!p.exactWindow || qEntry < 0 || qExit < 0;
    const qa = exact ? 0 : qEntry, qb = exact ? quarterlyData.length - 1 : qExit;
    const opts = {
      ...(exact ? { entryDateOverride: entryDate, exitDateOverride: exitDate } : {}),
      // A real transaction history arrives as dated deposits; the engine also reads
      // them by month. Formula deposits are rebuilt by the engine itself.
      ...(p.depositsFromHistory ? { schedule: historySchedule(p.contributions || {}) } : {}),
      qGrowth: (+p.growth) / 100 || 0.09, underlyingCol: SMA_ASSET_COL[p.fund] || 1,
      crashDropPct: Number.isFinite(cd) ? cd : 30, crashLookbackMonths: +p.crashWindow || 24,
      spikeTriggerPct: Number.isFinite(sp) ? sp : 100, rebalancePeriod: period,
      cashPct: (+p.cashPct || 0) / 100, contribDeployPct: +p.deploy === 1 ? 0.5 : (+p.deploy || 0) / 100,
      targetFromPrevTarget: ["target", "1"].includes(String(p.targetBase)),
      parkAsset: p.parkAsset || "cash", buyThrottlePct: +p.buyPower || 90,
      spikeResetPct: p.spikeTarget == null || p.spikeTarget === "" ? "auto" : String(p.spikeTarget), tradeCostPct: +p.tradeCost || 0,
      sampleQuarterly: p.displayGrain ? (p.displayGrain === "quarterly" && period === "yearly") : (period === "yearly"),
      sampleWeekly: p.displayGrain === "weekly" && period !== "weekly", skipBH: true,
    };
    const rp = +p.rebalancePoint || 0;
    if (rp > 0) { const q = buildEnvelopeQData(period, Math.round(rp / 100 * ((PERIOD_DAYS[period] || 63) - 1)), entryDate, exitDate); if (q && q.length >= 2) opts.qData = q; }
    if (!opts.qData && exact) { const q2 = buildExactRangeQData(period, entryDate, exitDate); if (q2 && q2.length >= 2) opts.qData = q2; }
    const r = simulate(p.initial, p.monthly, (+p.cashRate || 0) / 100, qa, qb, p.annualRaise, opts);
    return nineSigResult(r, opts);

    // Dated deposits in the shape a transaction history has (js/transactions.js).
    function historySchedule(byDateObj) {
      const byDate = new Map(), byMonth = new Map(), list = [], priceDateByMonth = new Map();
      for (const d of Object.keys(byDateObj).sort()) {
        const amount = byDateObj[d], month = d.slice(0, 7);
        byDate.set(d, amount); byMonth.set(month, (byMonth.get(month) || 0) + amount);
        list.push({ date: d, amount }); priceDateByMonth.set(month, d);
      }
      return { byDate, byMonth, list, priceDateByMonth };
    }

    // ---- The engine's result as this strategy's log, holdings, lines and explanation ----
    function nineSigResult(r, opts) {
      const FUND = String(p.fund || "tqqq").toUpperCase(), fundKey = String(p.fund || "tqqq"), PARK = p.parkAsset && p.parkAsset !== "cash" ? String(p.parkAsset).toUpperCase() : "cash";
      // The line: the engine's sample points when it samples, else its rebalance rows (as the page drew it).
      const sampling = opts.sampleQuarterly || opts.sampleWeekly;
      // On a rebalance day the row's values come from the line the page drew (the
      // sample point when sampling, taken after the day's deposit), its trade from the rebalance.
      const rows = new Map();
      for (const l of r.log || []) rows.set(l.date, { l, ev: l });
      for (const l of sampling ? (r.samplePoints || []) : []) { const at = rows.get(l.date); rows.set(l.date, { l, ev: at ? at.ev : null }); }
      const money = (v) => "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
      const verb = (a) => /^BUY/.test(a) ? "buy" : /^SELL/.test(a) ? "sell" : /^RESET/.test(a) ? "reset" : /^START/.test(a) ? "start" : "hold";
      const why = (l) => {
        const a = String(l.action || "");
        if (/^START/.test(a)) return "Started: " + (100 - (+p.cashPct || 0)) + "% in " + FUND + ", " + (+p.cashPct || 0) + "% held as " + PARK;
        if (/^SELL/.test(a)) return "Sold " + a.replace(/^SELL\\s*/, "").replace(/ \\(30d expired\\)/, "") + " of " + FUND + ": above its target" + (/30d expired/.test(a) ? " (the crash hold ran out)" : "");
        if (/^BUY/.test(a)) return "Bought " + a.replace(/^BUY\\s*/, "").replace(/ \\(part\\)/, "") + " of " + FUND + ": under its target" + (/\\(part\\)/.test(a) ? ", capped by the buying power" : "");
        if (/^RESET/.test(a)) return "Took profits: " + FUND + " jumped past the rally level, sold " + a.replace(/^RESET\\s*/, "").replace(/ \\(spike\\)/, "");
        if (/^HOLD \\(30d/.test(a)) return "Held instead of selling: " + FUND + " is in a crash (" + a.replace(/^HOLD /, "") + ")";
        return a === "HOLD" ? "On target, nothing to trade" : "";
      };
      const ACTION = { buy: "rebalance", sell: "rebalance", reset: "rebalance", start: "start", hold: "hold" };
      const holdings = [], log = [];
      for (const date of [...rows.keys()].sort()) {
        const { l, ev } = rows.get(date), i = dailyDateToIdx.get(date);
        // Every row gives the money paid in so far: a rebalance's and a sample point's alike (the signal chart's range
        // return takes each deposit from it).
        const row = { date, value: l.total, holding: l.tqqqVal, target: l.target, cashValue: l.cash, fundPrice: data[fundKey][i], invested: l.invested };
        if (ev) Object.assign(row, { action: ACTION[verb(ev.action)], note: why(ev), held: FUND, price: ev.price, shares: ev.price > 0 ? ev.tqqqVal / ev.price : 0,
          cash: ev.cash, fee: ev.fee || 0, invested: ev.invested });
        else row.action = "hold";
        log.push(row);
      }
      // The drawdown the page measured: the fund's shares and the cash after each rebalance, revalued daily.
      for (const l of r.log || []) holdings.push({ date: l.date, h: { [fundKey]: l.price > 0 ? l.tqqqVal / l.price : 0 }, cash: l.cash });
      // The detail run behind the signal chart's zoom: every day, the holding at that day's close against the target.
      // A day between two rows holds what the latest row holds, a rebalance or a sample point: a sample point is taken
      // after the day's deposit, which the engine puts to work at once (the shares it buys are in its holding), so the
      // holdings after the last rebalance alone would drop that deposit again the next day until the next rebalance.
      if (p.dailyDisplay && log.length) {
        const byDate = new Map(log.map(x => [x.date, x]));
        let at = log[0];
        for (let i = dailyDateToIdx.get(log[0].date); i <= p.endIdx; i++) {   // to the window's last day: after the last row its holdings stand
          const d = data.dates[i];
          if (byDate.has(d)) { at = byDate.get(d); continue; }
          const hv = at.fundPrice > 0 ? at.holding / at.fundPrice * data[fundKey][i] : 0;
          byDate.set(d, { date: d, value: hv + at.cashValue, action: "hold", holding: hv, target: at.target, cashValue: at.cashValue, fundPrice: data[fundKey][i], invested: at.invested });
        }
        log.length = 0; log.push(...[...byDate.values()].sort((a, b) => a.date < b.date ? -1 : 1));
      }
      const lines = [{ key: "holding", label: FUND + " holding" }, { key: "target", label: "Target" }];
      return { log, holdings, lines, explain: nineSigExplain() };
    }

    // ---- "9sig explained": the rules with the current settings (the built-in panel's block) ----
    function nineSigExplain() {
      const ul = String(p.fund || "tqqq").toUpperCase(), g = +p.growth || 9, cd = Number.isFinite(+p.crashDrop) ? +p.crashDrop : 30, spk = +p.spike;
      const cashP = +p.cashPct || 0, stockP = 100 - cashP, bp = +p.buyPower || 90;
      const crashRule = cd >= 100 ? "(30-down protection: off at " + cd + "%)"
        : "When " + ul + " is more than **" + cd + "%** below its 2-year high, **skip selling for up to two quarters in a row** — don't dump in a crash. After two skips, sell anyway.";
      const spikeRule = !(spk > 0) ? "(Spike-reset: off)"
        : "If " + ul + " **gains more than " + spk + "% in a single quarter** and you still hold ≥" + stockP + "% in it, hard-rebalance back to " + stockP + "/" + cashP + " — lock in the windfall.";
      return [
        "## ${bare ? bare.title : '9sig'} explained",
        "**The idea:** each quarter, " + ul + " should grow by " + g + "%. If it grew faster, sell the excess to cash. If slower, buy more with cash. That's it.",
        "## How it actually works",
        "**1. Start.** Put " + stockP + "% of your money in " + ul + ", " + cashP + "% in cash. Write down the value of the " + ul + " side — that's your **target**.",
        "**2. Every quarter, before deciding anything:**",
        "- Grow the target by **" + g + "%**.",
        "- If you added new cash this quarter (monthly contributions), raise the target by **half** of that new cash too.",
        "**3. Now check " + ul + " against the target:**",
        "- **" + ul + " worth more than target?** Sell the excess back to cash.",
        "- **" + ul + " worth less than target?** Buy more from cash to close the gap.",
        "- **Equal?** Hold.",
${bare ? '' : `        "## Safety rails",
        "- **" + bp + "% buying power.** A buy never spends more than " + bp + "% of your cash" + (bp < 100 ? " — you keep some spare cash" : "") + ".",
        "- **30-down no-sell.** " + crashRule,
        "- **Spike reset.** " + spikeRule,
`}        "Monthly contributions always go straight to cash (never directly into " + ul + ") — the quarterly rebalance is what moves money into stock. The target rising by half of new cash keeps it honest: half of every dollar you add is \\"expected\\" to flow into " + ul + " eventually.",
      ].join("\\n\\n");
    }
  }
}`;
}

// The library's 9sig entries: the app's 9sig (#42) and the 9sig overfit
// explorer's rows (#27-#32), each at its own settings (its former preset).
const NINESIG_LIBRARY = {
  42: ["9sig", {"cashPct": 40, "parkAsset": "cash", "fund": "tqqq", "cashRate": 2, "period": "quarterly", "growth": 9, "crashDrop": 30, "crashWindow": 24, "spikeTarget": 60, "spike": 100, "buyPower": 90, "tradeCost": 0.02, "deploy": 0, "rebalancePoint": 0, "targetBase": "holding"}],
  // #27 at the user's pick on the map of 2010-2025 (28 November 2026: "also set these two as defaults"), ten moved from
  // the explorer's row: cashPct 90, parkAsset cash, fund tqqq, growth 130, crashDrop 5, crashWindow 24, spikeTarget 0,
  // spike 25, deploy 75, rebalancePoint 10 (a fit: false setting the user unticked under Freeze). With $80K and $3K a
  // month 75.4% a year, max drawdown 51.2% (54.2%, 69.9% before; the map: 75.9%, 51.0% and 54.6%, 69.9%).
  // #27 since 3 December 2026: the user's next pick on the same map, fitted at a 0.1% trading cost and shipped at 0.02%
  // ("set these defaults"): cashPct 97 (59), growth 52 (51), crashDrop 9 (16), spike 26 (28), rebalancePoint 85 (55),
  // targetBase target (holding). The map said 76.6% a year: it read the monthly rows, whose last is 5 December 2025 at
  // this pick. To 31 December it is 75.5%, max drawdown 52.3% (73.2%, 52.3%).
  27: ["10-25 - 9sig · max return", {"cashPct": 97, "parkAsset": "gld", "fund": "soxl", "cashRate": 2, "period": "monthly", "growth": 52, "crashDrop": 9, "crashWindow": 28, "spikeTarget": 1, "spike": 26, "buyPower": 100, "tradeCost": 0.02, "deploy": 100, "rebalancePoint": 85, "targetBase": "target"}],
  28: ["10-25 - 9sig · min drawdown", {"cashPct": 70, "parkAsset": "qld", "fund": "tqqq", "cashRate": 2, "period": "yearly", "growth": 12, "crashDrop": 25, "crashWindow": 21, "spikeTarget": 0, "spike": 100, "buyPower": 70, "tradeCost": 0.02, "deploy": 0, "rebalancePoint": 10, "targetBase": "holding"}],
  // #29 at the user's pick on the map of 1984-2025, 3 December 2026 ("set these two as defaults"), run at $100K once and
  // 0.1% a trade, shipped at 0.02%: 79% (0%) of the entry held as BRKB (cash), the target grown 33% a year (150%), the
  // crash read on the high of the past 101 months (36), profits taken back down to 4% stock (0%) once gains hit 170%
  // (200%), rebalanced 95% of the way through each year (0%). The map: 31.9% a year (15.7%), max drawdown 50.8% (85.5%);
  // the map left the BRKB slice unrevalued between rebalances: revalued daily the fall is 60.3%, 2007-12-10 to 2009-03-09.
  29: ["84-25 - 9sig", {"cashPct": 79, "parkAsset": "brkb", "fund": "tqqq", "cashRate": 2, "period": "yearly", "growth": 33, "crashDrop": 5, "crashWindow": 101, "spikeTarget": 4, "spike": 170, "buyPower": 100, "tradeCost": 0.02, "deploy": 100, "rebalancePoint": 95, "targetBase": "holding"}],
  30: ["9sig · min drawdown 1990–2025", {"cashPct": 70, "parkAsset": "cash", "fund": "tqqq", "cashRate": 2, "period": "quarterly", "growth": 0.5, "crashDrop": 5, "crashWindow": 60, "spikeTarget": 0, "spike": 250, "buyPower": 70, "tradeCost": 0.02, "deploy": 50, "rebalancePoint": 30, "targetBase": "holding"}],
  31: ["9sig · max return 1953–2025", {"cashPct": 40, "parkAsset": "cash", "fund": "tqqq", "cashRate": 2, "period": "quarterly", "growth": 40, "crashDrop": 25, "crashWindow": 24, "spikeTarget": 0, "spike": 160, "buyPower": 85, "tradeCost": 0.02, "deploy": 100, "rebalancePoint": 30, "targetBase": "target"}],
  32: ["9sig · min drawdown 1953–2025", {"cashPct": 60, "parkAsset": "cash", "fund": "tqqq", "cashRate": 2, "period": "yearly", "growth": 15, "crashDrop": 20, "crashWindow": 48, "spikeTarget": 25, "spike": 50, "buyPower": 50, "tradeCost": 0.02, "deploy": 0, "rebalancePoint": 15, "targetBase": "holding"}]
};
const NINESIG_LIBRARY_NUMBERS = Object.keys(NINESIG_LIBRARY).map(Number);
for (const n of NINESIG_LIBRARY_NUMBERS) CODE[n] = nineSigStrategyCode(...NINESIG_LIBRARY[n]);

// ===== #272-#275 "Bare test - …": rules taken out of the larger strategies (the user, 12 December 2026: "let's explore
// all strategies we have, check if they can be dissasembled into bare strategies and lets try to disassemble and include
// as bare test strategies in our library, don't forget to name bare test to them"). Every rule of every entry was held
// against the bare entries: most have a bare form already (the list above #57, the Bare test blocks), and some change
// another rule and trade nothing alone (the same list's "Left out", the 9sig rails, the ease-ins, the Strategy blend,
// which blends strategies). Four trade alone and had no bare form:
//   #272 Trend band: the bands around a line and the closes in a row of #8, #13 and the SMA engine, checked at every
//        close or at a period's last close as #1 and #18 check. With no band it is Bare trend line (#10), but for a
//        close exactly on the line: at both bands of 0% here, as in #8, and under the line in #10.
//   #273 Lagging fund: Min's rule for a week its RSI skipped (#72, and Fit after it), with no trend and no RSI in front.
//   #274 Fixed mix: a split held and set back on a schedule (#5's 55/45 each quarter, #14's gold share, 9sig's start).
//   #275 Growth target: 9sig's target rule without its crash hold, its rally reset and its buying-power cap.
// Each starts at its host's published or studied settings, every part a setting, until the user's fit.

// How often a rule acts, the quarter and the year included: at every close, or at a period's last close. As source,
// after the entry's own next-date function (`nextDate`, its name): WHEN, isCheck(i) and WHEN_SAID, as BT_MIX_HEAD
// gives them for its three choices. `label`: the setting's name, for a choice it lacks.
const BT_PERIOD_ENDS = BT_WHEN.concat([{ value: "quarter", label: "each quarter's last close" }, { value: "year", label: "each year's last close" }]);
const btPeriodSnippet = (nextDate, dates, def, label) => `    const WHEN = p.when || "${def}";
    const periodDayNumber = ${DAY_NUMBER_FN};
    const PERIOD_OF = { day: null, week: (d) => Math.floor((periodDayNumber(d) + 3) / 7), month: (d) => d.slice(0, 7), quarter: (d) => d.slice(0, 4) + "Q" + Math.ceil(+d.slice(5, 7) / 3), year: (d) => d.slice(0, 4) };
    if (!Object.keys(PERIOD_OF).includes(WHEN)) throw new Error("${label}: no such choice, " + p.when);
    const isCheck = (i) => WHEN === "day" || PERIOD_OF[WHEN](${nextDate}(i)) !== PERIOD_OF[WHEN](${dates}[i]);
    const WHEN_SAID = WHEN === "day" ? "the close" : "the " + WHEN + "'s last close";`;

// #272 Trend band: in after the signal closes the buy band or more above its line, out after it closes the sell band or
// more under it, each on a number of checked closes in a row. The comparisons are #8's and #13's (at or beyond a band).
const BT_BAND_LEVELS = btSteps(0, 15, 0.1);
const BT_CLOSES_IN_A_ROW = btSteps(1, 30, 1).map(v => ({ value: v, label: v === 1 ? "1 close" : v + " closes in a row" }));
CODE[272] = bareReading({
  name: BT + "Trend band",
  params: [btFundParam("Buy {}"),
    btSignalParam("when {} closes"),
    btNum("buyPct", "Buy band (%)", "How far above its line the close must be to buy.\n0: any close at or above the line.", "{} or more above", 1, BT_BAND_LEVELS, "%"),
    btNum("window", "Line over (days)", "How many closes the line covers.\n200 is about 10 months.", "its {}-day", 200, BT_DAYS),
    btChoice("stat", "Line", "The line the close is read against.", "{}", "mean", BT_LINE_STATS),
    btChoice("buyCloses", "To buy, on", "How many checked closes in a row must be that far above the line.", "on {}.", 1, BT_CLOSES_IN_A_ROW),
    btNum("sellPct", "Sell band (%)", "How far under its line the close must be to sell.\n0: any close at or under the line.", "Sell when it closes {} or more under it", 1, BT_BAND_LEVELS, "%"),
    btChoice("sellCloses", "To sell, on", "How many checked closes in a row must be that far under the line.", "on {}.", 1, BT_CLOSES_IN_A_ROW),
    btChoice("when", "Checked", "How often the rule reads the close.\nBetween checks it keeps what it holds.", "Checked at {}.", "day", BT_PERIOD_ENDS)],
  park: btParkOut("cash"), rest: '"cash"',
  unit: "%", icon: "trending-up",
  panel: '"Trend band, " + SIG_NAME', readLabel: 'SIG_NAME + " vs its " + W + "-day " + STAT_NAME', levelLabel: '"Band"',
  column: ["Vs line", "The signal fund's close against its line, in percent."], levelColumn: ["Band", "The band the close is read against: the buy band while out, the sell band while in."],
  setup: `${bareFn(rollingMedian)}
${BT_CALENDAR_SNIPPET}
    const W = Math.max(2, Math.round(+p.window) || 200), MEDIAN = p.stat === "median", STAT_NAME = MEDIAN ? "median" : "average";
    const BUY = Math.max(0, +p.buyPct || 0), SELL = Math.max(0, +p.sellPct || 0), BUY_N = Math.max(1, Math.round(+p.buyCloses) || 1), SELL_N = Math.max(1, Math.round(+p.sellCloses) || 1);
${btPeriodSnippet("nextDateOf", "dates", "day", "Checked")}
${BT_LINE_SNIPPET}
    const readingAt = (i) => (line[i] > 0 && S[i] > 0 ? (S[i] / line[i] - 1) * 100 : null);
    // In after BUY_N checked closes in a row at or over the buy band, out after SELL_N in a row at or under the sell
    // band. Between checks, and with no line yet, it keeps what it holds. It starts out.
    const inAt = new Uint8Array(p.endIdx + 1);
    for (let i = 0, isIn = false, ups = 0, downs = 0; i <= p.endIdx; i++) {
      if (isCheck(i)) {
        const r = readingAt(i);
        ups = r !== null && r >= BUY ? ups + 1 : 0; downs = r !== null && r <= -SELL ? downs + 1 : 0;
        if (!isIn && ups >= BUY_N) isIn = true; else if (isIn && downs >= SELL_N) isIn = false;
      }
      inAt[i] = isIn ? 1 : 0;
    }
    // The band close i is read against: the sell band when the close before held the fund, the buy band otherwise.
    const levelAt = (i) => (i > 0 && inAt[i - 1] ? -SELL : BUY);
    const closesSaid = (n) => (n === 1 ? "1 close" : n + " closes in a row");
    const BUY_SAID = BUY + "% or more above its " + W + "-day " + STAT_NAME + " on " + closesSaid(BUY_N), SELL_SAID = SELL + "% or more under it on " + closesSaid(SELL_N);`,
  tip: '"Buy " + FUND_NAME + " when " + SIG_NAME + " closes " + BUY_SAID + ".\\nSell when it closes " + SELL_SAID + ".\\nChecked at " + WHEN_SAID + ".\\nWhile out hold " + OUT_NAME + "."',
  inNote: '"in until a close " + SELL_SAID', outNote: '"out until a close " + BUY_SAID',
});
// #272 started at Siegel's 1% band around QQQ's 200-day average, cash while out. Since 12 December 2026 its defaults are
// the user's pick on the map of 2010-2025 ("set this as default", "remove test from name"), fitted at a 0.1% trading
// cost and kept at 0.02% here, nine settings moved (the start ones in brackets): SQQQ bought (TQQQ) when QLD (QQQ)
// closes 12.8% (1%) or more above its 300-day (200) average on 7 checked closes in a row (1), sold for TQQQ (cash) at
// 5.4% (1%) under it, checked at each quarter's last close (every close), a switch at one close (two days). The map at
// 0.1%: 76.0% a year, max drawdown 69.9%; a setting 10% off, at worst 64.9% and 69.9%.
CODE[272] = withDefaults(CODE[272], { name: "Bare Trend band", defaults: { fund: "sqqq", signal: "qld", buyPct: 12.8, window: 300, stat: "mean", buyCloses: 7, sellPct: 5.4, sellCloses: 1, when: "quarter", park: "tqqq", splitDays: false } });
// One trade per day shows while out is a fund. The builder's list leaves TQQQ out, for rules that hold TQQQ; #272's
// fund is a setting, and at the pick it holds SQQQ with TQQQ while out, a switch between two funds.
CODE[272] = editSetting(CODE[272], "splitDays", "#272", (entry) => {
  const list = `when: { park: ${JSON.stringify(BARE_PARK_FUNDS)} }`;
  if (!entry.includes(list)) throw new Error("#272: one trade per day no longer shows with " + list);
  return entry.replace(list, `when: { park: ${JSON.stringify(BARE_PARK_FUNDS.concat("tqqq"))} }`);
});

// #273 Lagging fund: the fund, and out for a number of sessions after one fund's return trails another's by more than
// the gap, read at any close or at one weekday's (Min reads Wednesday's). The reading is Min's lagAt.
const BT_READ_CLOSES = [{ value: 0, label: "any close" }].concat(BT_WEEKDAYS.map(day => ({ value: day.value, label: "a " + day.label + " close" })));
CODE[273] = bareReading({
  name: BT + "Lagging fund",
  params: [btFundParam("Hold {},"),
    btChoice("hold", "Out for", "How many sessions it stays out after the close that sells. Another such close in that time extends it.", "but step out for {}", 1, BT_SESSIONS),
    btChoice("signal", "Lagging fund", "The fund whose return is read.", "when {}'s return", "soxx", BT_FUND_OPTIONS),
    btNum("days", "Return over (days)", "Both returns cover this many days.", "over {} days", 20, btSweep(btSteps(1, 60, 1), btSteps(65, 250, 5))),
    btChoice("versus", "Against", "The fund it is compared with.", "is under {}'s", "qqq", BT_FUND_OPTIONS),
    btNum("gap", "By more than", "How far under the other fund's return, in points.", "by more than {}", 2, btSweep(btSteps(0, 20, 0.5), [22, 25, 30, 35, 40]), "%"),
    btChoice("day", "Read at", "The closes the two returns are read at.", "at {}.", 3, BT_READ_CLOSES)],
  park: btParkOut("sqqq"), splitDefault: false,
  unit: "%", icon: "trending-down",
  panel: 'SIG_NAME + " vs " + VS_NAME + ", " + D + " days"', readLabel: 'SIG_NAME + " return less " + VS_NAME + "\'s, " + D + " days"', levelLabel: '"Level"',
  column: ["Gap", "The lagging fund's return over the days set less the other fund's, in points."], levelColumn: ["Level", "Under it, at a close the rule reads, the fund is sold."],
  setup: `${BT_CALENDAR_SNIPPET}
    const HOLD = Math.max(1, Math.round(+p.hold) || 1), D = Math.max(1, Math.round(+p.days) || 20), GAP = +p.gap || 0, DAY = Math.round(+p.day) || 0;
    if (!(DAY >= 0 && DAY <= 5)) throw new Error("Read at: no such choice, " + p.day);
    const VS = p.versus || "qqq", V = data[VS], VS_NAME = VS.toUpperCase(), DAY_SAID = DAY ? "a " + ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][DAY - 1] + " close" : "any close";
    if (!V) throw new Error("No prices for " + VS_NAME + " (data." + VS + ")");
    const readingAt = (i) => (i >= D && S[i] > 0 && V[i] > 0 && S[i - D] > 0 && V[i - D] > 0 ? (S[i] / S[i - D] - V[i] / V[i - D]) * 100 : null);
    const levelAt = (i) => -GAP;
    const lagsAt = (i) => { const r = readingAt(i); return r !== null && r < -GAP && (!DAY || weekdayOf(dates[i]) === DAY); };
    const inAt = new Uint8Array(p.endIdx + 1).fill(1);
    for (let i = 0; i <= p.endIdx; i++) for (let k = 0; k < HOLD && i - k >= 0; k++) if (lagsAt(i - k)) { inAt[i] = 0; break; }
    const HOLD_SAID = HOLD + (HOLD === 1 ? " session" : " sessions");`,
  tip: '"Hold " + FUND_NAME + ", and " + OUT_NAME + " for " + HOLD_SAID + " after " + SIG_NAME + "\'s return over " + D + " days is under " + VS_NAME + "\'s by more than " + GAP + "% at " + DAY_SAID + "."',
  inNote: '"no lag to act on"', outNote: '"a lag within the last " + HOLD_SAID',
});
// #273 started at the settings its study found on 24 November 2026. Since 12 December 2026 its defaults are the user's
// pick on the map of 2010-2025 ("set this as default"), fitted at a 0.1% trading cost and kept at 0.02% here, five
// settings moved (the start ones in brackets): out for 8 sessions (1) after SOXX's return over 26 days (20) is under
// QLD's (QQQ's) by more than 9 points (2) at a Tuesday close (Wednesday). The map at 0.1%: 79.7% a year, max drawdown
// 60.1%; a setting 10% off, at worst 45.9% and 69.0%.
CODE[273] = withDefaults(CODE[273], { name: "Bare Lagging fund", defaults: { fund: "tqqq", hold: 8, signal: "soxx", days: 26, versus: "qld", gap: 9, day: 2, park: "sqqq", splitDays: false } });

// #274 Fixed mix: a share of the account in one fund and the rest in another or in cash, set back to those shares at
// every close or at a period's last close. On the mixed-fund books, as #100.
CODE[274] = `{
  name: "${BT}Fixed mix",
  params: [
${btNum("share", "Share in the fund (%)", "The fund's share of the account at each reset.\nBetween resets it drifts with the prices.", "Hold {}", 55, btSteps(0, 100, 1), "%")}
${btChoice("fund", "Fund", "The fund that share is held in.", "in {}", "tqqq", BT_FUND_OPTIONS)}
${btChoice("park", "The rest in", "Where the rest of the money goes.", "and the rest in {}.", "gld", BT_OUT_OPTIONS)}
${btChoice("when", "Reset", "How often the split is set back to its shares.\nA reset sells what grew past its share and buys what fell under.", "Reset the split at {}.", "quarter", BT_PERIOD_ENDS)}
    ${mixCostParams("Yearly rate earned on money held in cash.")}
  ],
  columns: [
    { key: "share", label: "Share", tip: "The share of the account in the fund at the close, in percent." }
  ],
  run(data, p) {
    const log = [], FUND = p.fund || "tqqq", FUND_NAME = FUND.toUpperCase(), PARK = p.park || "gld", PARK_NAME = PARK === "cash" ? "cash" : PARK.toUpperCase();
    if (!data[FUND]) throw new Error("No prices for " + FUND_NAME + " (data." + FUND + ")");
${btMixFundCheck("PARK", "PARK_NAME")}
${MIX_BOOKS_SNIPPET}
${NEXT_DATE_SNIPPET}
${btPeriodSnippet("nextDate", "data.dates", "quarter", "Reset")}
    const SHARE = +p.share;
    if (!(SHARE >= 0 && SHARE <= 100)) throw new Error("The share in the fund must be 0 to 100, not " + p.share);
    // The split: the fund's share, and the rest in the other fund or left as cash.
    const target = {};
    if (SHARE > 0) target[FUND] = SHARE / 100;
    if (PARK !== "cash" && SHARE < 100) target[PARK] = (target[PARK] || 0) + 1 - SHARE / 100;
    const SPLIT_SAID = SHARE + "% " + FUND_NAME + ", " + (100 - SHARE) + "% " + PARK_NAME;
    let applied = null, waiting = false, pendingKey = null;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
${BT_MIX_DAY_HEAD}
      const rebalance = applied !== null && isCheck(i);
      const why = applied === null ? "the split, " + SPLIT_SAID : "the split set back to " + SPLIT_SAID + " at " + WHEN_SAID;
${btMixLoop(`          share: value > 0 ? (sh[FUND] || 0) * priceOf(FUND, i) / value * 100 : 0, target: SHARE,`)}
    }
    return { log, holdings, lines: [{ key: "share", label: FUND_NAME + " share", unit: "%" }, { key: "target", label: "Share at a reset", unit: "%" }] };
  }
}`;
// #274 started at HedgeFundie's 55/45 each quarter, gold in place of the long bond fund. Since 12 December 2026 its
// defaults are the user's pick on the map of 2010-2025 ("set ths as default"), fitted at a 0.1% trading cost and kept at
// 0.02% here, three settings moved (the start ones in brackets): 71% in TQQQ (55%), the rest in BRKB (GLD), set back at
// each year's last close (each quarter's). The map at 0.1%: 36.8% a year, max drawdown 60.5% (30.4%, 57.7%); a setting
// 10% off, at worst 35.2% and 65.2%.
CODE[274] = withDefaults(CODE[274], { name: "Bare Fixed mix", defaults: { share: 71, fund: "tqqq", park: "brkb", when: "year", splitDays: true } });

// #275 Growth target: 9sig's engine with its rails off and their settings left out. The rails and the value that turns
// each off: a fall of 100% never comes, a rally level of 0 is the engine's "off", and a buy may spend all the cash. The
// two that only say where a rail looks or lands keep 9sig's values, unused. The rest started at 9sig's settings (#42).
// Since 12 December 2026 the defaults are the user's pick on the map of 2010-2025 ("set this as default"), fitted at a
// 0.1% trading cost and kept at 0.02% here, five settings moved (9sig's in brackets): all of it in TQQQ at the start
// (60%), the rest held as GLD (cash), set back each year (quarter), the target grown 36% (9%) from the prior target (the
// prior holding). The map at 0.1%: 44.2% a year, max drawdown 45.7%; a setting 10% off, at worst 39.7% and 57.1%. The
// engine prices a fund on the cash side only when it marks it, at quarter ends: with GLD priced at every close the max
// drawdown is 47.5%.
const NINESIG_RAILS_OFF = { crashWindow: NINESIG_LIBRARY[42][1].crashWindow, spikeTarget: NINESIG_LIBRARY[42][1].spikeTarget, crashDrop: 100, spike: 0, buyPower: 100 };
const GROWTH_TARGET_PICK = { cashPct: 0, parkAsset: "gld", period: "yearly", growth: 36, targetBase: "target" };
const NINESIG_BARE = { 275: ["Bare Growth target", { ...NINESIG_LIBRARY[42][1], ...GROWTH_TARGET_PICK }, { rails: NINESIG_RAILS_OFF, title: "Growth target" }] };
for (const n of Object.keys(NINESIG_BARE)) CODE[n] = nineSigStrategyCode(...NINESIG_BARE[n]);
// Every entry that runs the 9sig engine, for the tests that treat an engine run apart.
const NINESIG_ENGINE_NUMBERS = NINESIG_LIBRARY_NUMBERS.concat(Object.keys(NINESIG_BARE).map(Number));

// ---- A trading cost and cash interest for every entry ----
// The user (2026-11-26): "also make sure all strategies have switching cost and cash percentage", then "and make
// sure they are frozen by default". An entry written without them (the published rules of #1-#25, Bare seasonal,
// Bare Donchian breakout) keeps its books as cash plus share counts, moved by whole-account trades; this puts both
// into those books the way bareStrategy keeps them: cash earns the cash interest each day after the first, and every
// buy and sell pays the trading cost on the amount traded, a switch between two funds on both legs. The row's fee
// is in a Fee column. Each row also says what it holds, its cash and its share count, so its drawdown is taken at
// every daily close (buildCustomDDControls in js/metrics.js) on the cards, in Fit and on the map: without them it was
// taken on the logged rows, trades and month ends, and missed a peak or a trough between them (Composer TQQQ-RSI at an
// RSI cap of 77: 46.0% on the map's month-end rows, 54.8% at the daily closes). Both settings are fit: false, so Fit and the map leave them as they are unless unticked under
// Freeze. Each step names what it must find, and a book it cannot account for is an error at load, not a run that
// trades free.
// Cash earns 2% a year by default in every entry since 18 December 2026 (the user: "Also can you set cash default return 2%
// across all strategies?"), as on the 9sig and SMA panels; 4% before. The cards' figures were measured at 4%.
const COST_CASH_PARAMS = `{ id: "cashRate", fit: false, label: "Cash interest (%/yr)", tip: "Yearly rate earned on money held in cash.", text: "Cash earns {} a year.", unit: "%", default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,10,11,12] },
    { id: "tradeCost", fit: false, label: "Trading cost (%)", tip: "Charged on every buy and sell, as a share of the amount traded.", text: "Each buy and sell costs {} of the amount traded.", unit: "%", default: 0.02, options: [
      0,0.01,0.02,0.03,0.04,0.05,0.06,0.08,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.6,0.75,1] }`;
const FEE_COLUMN = `{ key: "fee", label: "Fee", tip: "Trading cost paid on this row's trade." }`;
function withCostAndCash(code, name) {
  let t = code;
  const step = (what, from, to, least) => {
    const found = (t.match(from) || []).length;
    if (found < (least == null ? 1 : least)) throw new Error(name + ": withCostAndCash found no " + what);
    t = t.replace(from, to);
    return found;
  };
  const closeBefore = (marker, what, insert) => {
    const at = t.indexOf(marker), close = at < 0 ? -1 : t.lastIndexOf("]", at);
    if (close < 0) throw new Error(name + ": withCostAndCash found no " + what);
    t = t.slice(0, close).replace(/\s*$/, "") + ",\n    " + insert + "\n  " + t.slice(close);
  };
  // The two settings at the end of the settings, the Fee column at the end of the columns.
  closeBefore("\n  columns: [", "end of the settings", COST_CASH_PARAMS);
  closeBefore("\n  run(data, p) {", "end of the columns", FEE_COLUMN);
  step("run head", /\n  run\(data, p\) \{\n/, "\n  run(data, p) {\n    const cost = (p.tradeCost || 0) / 100, dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;\n");
  // Each day: no fee yet, and the cash held overnight earns a day's interest.
  if (step("day loop", /(\n(\s*)for \(let i = p\.startIdx; i <= p\.endIdx; i\+\+\) \{\n)/g, "$1$2  let fee = 0;\n$2  if (cash > 0 && i > p.startIdx) cash *= 1 + dayRate;\n") !== 1) throw new Error(name + ": withCostAndCash found more than one day loop");
  // A withdrawal sells enough to cover the cash short after the cost.
  step("withdrawal sale", /\{ const sold = Math\.min\((\w+) \* \(([^|]+?) \|\| 0\), -cash\); if \(sold > 0\) \{ \1 = Math\.max\(0, \1 - sold \/ \2\); cash \+= sold; \} \}/g,
    "{ const sold = Math.min($1 * ($2 || 0), -cash / (1 - cost)); if (sold > 0) { $1 = Math.max(0, $1 - sold / $2); cash += sold * (1 - cost); fee += sold * cost; } }");
  // Buys: all the cash into a fund, and the cash of a contribution into the fund held.
  const buys = step("buy", /\b(sh\w*) (\+?=) cash \/ (\w+(?:\[i\])?|priceOf\(\w+, i\));/g, "{ $1 $2 cash * (1 - cost) / $3; fee += cash * cost; }", 0);   // a block, so it stands where one statement did ("if (a) shT = ...; else ...")
  // Sales: a fund, or every fund held, into cash.
  const sales = step("sale", /\bcash (\+?=) (sh\w* \* \w+(?: \+ sh\w* \* \w+)*);/g, "{ const gross = $2; cash $1 gross * (1 - cost); fee += gross * cost; }", 0);
  // A rebalance to a weight (Bare volatility targeting): the fee on what moves, out of the account before the weight.
  const rebalances = step("rebalance", /\bsh = \(total \* targetW\) \/ px; cash = total - sh \* px;/g,
    "{ const f = Math.abs(total * targetW - sh * px) * cost; fee += f; sh = ((total - f) * targetW) / px; cash = total - f - sh * px; }", 0);
  if (!(buys && sales) && !rebalances) throw new Error(name + ": withCostAndCash found no buy and sale, nor a rebalance");
  // The share counts of the books (one, or two that are never both above zero): their sum is the row's holding.
  const books = (t.match(/let cash = p\.initial,([^;]*);/) || [])[1], shares = books ? [...books.matchAll(/\b(sh\w*) = 0\b/g)].map(m => m[1]) : [];
  if (!shares.length) throw new Error(name + ": withCostAndCash found no share count in the books");
  step("log row", /\blog\.push\(\{ ?/g, "log.push({ fee: fee, cash: cash, shares: " + shares.join(" + ") + ", ");
  // Nothing left that moves money without the cost.
  const free = t.match(/\b(sh\w*) \+?= cash \/ |\bcash \+?= sh\w* \* \w+;|cash \+= sold; \}|sh = \(total \* targetW\)/);
  if (free) throw new Error(name + ": withCostAndCash left a trade without the cost: " + free[0]);
  return t;
}
// #132 Strategy blend: the header's blend rule (js/strategy-blend.js) at every close, as a strategy to try (the user,
// 2026-12-01: "is it possible to add that one blend strategy in strategy library as others? But of course it will be
// a bit different and I am ok to have a button to click to reprocess"). The blend at each close comes from every other
// shown library strategy, which this code cannot run: the page builds that history from one run of each over the
// whole data (js/strategy-library.js buildBlendSeries) and hands it over as data.blend ({ length, funds, parts[fund][i],
// known[i], picks[i]: [[n, share]], names[n] }). Without it, or for other dates, the run stops and says how to build it.
// At each close the books move to the blend's parts after that close, sells and buys at that close, as tested
// (scratchpad blend84/, 2026-12-01); a band that waited for a 1-10 point drift changed nothing, as the funds held change
// on about 200 closes a year. A move that keeps the same funds is a "rebalance".
// "Blend of" (the user, 2026-12-02: "I want to have an option to blend starred strategies so make sure we also have
// that added into the platform"): every strategy, or only the ones starred in the library on this browser. The page
// builds that blend too, from the same runs, and hands it over as data.blend.starred (the same shape); it builds it
// again when a star changes. The stars stay in the browser, so a share link follows the stars of whoever opens it.
// Or the Bare strategies (the user, 4 December 2026: "one thing I want to blend are bare strategies"): data.blend.bare,
// or the 7-21 copies (the user, 2026-12-05: "have a dropdown here, that will choose between bare blend, normal blend and
// 7-21 blend, and I also I want starred blend too"): data.blend.c721. Every set by the one rule (js/strategy-blend.js;
// the user, the same day: "I want the blending rule to be the same for all of them"). The ids are the header's
// (js/strategy-library.js SL_BLEND_SETS), whose eye puts a copy of this entry on the main chart; the entry is off the
// catalog since, so the messages send the reader to the page, not to its card.
const BLEND_LIBRARY_NUMBER = 132;
CODE[BLEND_LIBRARY_NUMBER] = `{
  name: "Strategy blend",
  params: [
${btParam("members", "Blend of", "Every strategy: all the library shows. Starred: only the ones you starred (★) in the library, on this browser.\nExample: 2 starred. Each of the three lists then has both, the steadier one with more of it.\nA share link uses the stars of whoever opens it.\nThe Bare strategies: the ones whose names start with Bare. The 7-21 copies: the Bare strategies fitted on 2007-2021.\nEvery set goes by the same rule.", "Blend of {}.", "all", [{ value: "all", label: "every strategy" }, { value: "starred", label: "the starred strategies" }, { value: "bare", label: "the Bare strategies" }, { value: "721", label: "the 7-21 copies" }], { fit: false })}
    ${mixCostParams("Yearly rate earned on the part of the money the blend keeps in cash.", null)}
  ],
  run(data, p) {
    const all = data.blend;
    if (!all) throw new Error("Strategy blend: the history of the strategies it follows is not built yet. The page builds it by itself, in about 5 seconds, while the blend is on the page.");
    if (all.length !== data.dates.length) throw new Error("Strategy blend: its history has " + all.length + " closes and the data " + data.dates.length + ". The page builds it again by itself; reload the page if it does not.");
    const SETS = { all: { series: all }, starred: { series: all.starred, words: "the starred strategies" }, bare: { series: all.bare, words: "the Bare strategies", none: "no Bare strategy ran" }, "721": { series: all.c721, words: "the 7-21 copies", none: "no 7-21 copy ran" } };
    const set = SETS[p.members];
    if (!set) throw new Error("Strategy blend: Blend of: no such choice, " + p.members);
    const B = set.series;
    if (!B) throw new Error("Strategy blend: the blend of " + set.words + " is not built yet. Reload the page to build it.");
    if (!Object.keys(B.names).length) throw new Error(set.none ? "Strategy blend: " + set.none + ". Reload the page to build it again."
      : "Strategy blend: no strategy is starred in the strategy library on this browser. Star some with ☆ on their cards, or set Blend of to every strategy.");
    const log = [];
${MIX_BOOKS_SNIPPET}
    const pct = (x) => (x * 100).toFixed(1) + "%";
    // The blend after close i as a target { fund: part }: what the parts leave is cash. Before the blend has two years
    // of its strategies' history it does not exist, and the target is all cash.
    const targetAt = (i) => {
      const t = {};
      if (B.known[i]) for (const f of B.funds) if (B.parts[f][i] > 1e-9) t[f] = B.parts[f][i];
      return t;
    };
    const picksText = (i) => B.known[i] ? B.picks[i].map(([n, share]) => B.names[n] + " " + Math.round(share * 100) + "%").join(", ") : "";
    const used = {};   // each fund's largest part over the run, for the lines
    let lastFunds = null, lastPicks = null;
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;
      if (p.contributions && p.contributions[data.dates[i]]) {
        const amt = p.contributions[data.dates[i]];
        cash += amt; contributed = amt; invested += amt; action = "contribution";
        if (cash < 0) { const was = heldText(); fee += cover(i); note = "withdrawal — sold " + was; }
      }
      const target = targetAt(i), funds = Object.keys(target).sort().join("+"), picks = picksText(i);
      for (const f of Object.keys(target)) used[f] = Math.max(used[f] || 0, target[f]);
      const mv = moveTo(target, i, false, false);
      fee += mv.fee;
      const why = picks !== lastPicks ? (picks ? "the blend now follows " + picks : "no blend yet: it needs three years of its strategies' history") : "";
      if (mv.sold.length || mv.bought.length) {
        action = i === p.startIdx ? "start" : funds === lastFunds ? "rebalance" : verbOf(mv);
        const moved = (mv.sold.length ? "Sold " + names(mv.sold) : "") + (mv.sold.length && mv.bought.length ? ", bought " : mv.bought.length ? "Bought " : "") + (mv.bought.length ? names(mv.bought) : "");
        note = (note ? note + "; " : "") + moved + (why ? ": " + why : "");
      } else if (why) note = (note ? note + "; " : "") + why.charAt(0).toUpperCase() + why.slice(1);
      if (i === p.startIdx && action === "hold") action = "start";
      lastFunds = funds; lastPicks = picks;
      holdings.push({ date: data.dates[i], h: Object.assign({}, sh), cash: cash });
${WEEKLY_MONTH_END_SNIPPET}
${END_ROW_ACTION}
      if (contributed !== 0 || logDay || action !== "hold" || note) {
        const value = worth(i), main = mainFund(i);
        log.push({ date: data.dates[i], value: value, action: action, note: note, held: heldText(),
          price: main ? priceOf(main, i) : 0, holdingsValue: value - cash, cash: cash, contributed: contributed,
          invested: invested, fee: fee, feesPaid: feesPaid,
          ...Object.fromEntries(B.funds.map(f => [f + "Part", (target[f] || 0) * 100])) });
      }
    }
    // A line for each fund that made at least 1% of the blend over the run, in one panel on an even axis.
    const lines = B.funds.filter(f => used[f] >= 0.01).sort((a, b) => used[b] - used[a])
      .map(f => ({ key: f + "Part", label: f.toUpperCase() + " share of the blend", unit: "%", group: "Blend holdings", linear: true }));
    return { log, holdings, lines };
  }
}`;

// ===== The 7-21 test copies (the user, 4 December 2026: "can you copy all of current bare strategues and call them 7-21
// test bare and their name, just copy at this point, I intend to optimize thm for 7-21 period to see if they have
// better edges than 10-25") =====
// Each Bare entry the library showed that day, its code and settings as they stood, under a number of its own from
// TEST_721_FIRST in this order, named TEST_721_PREFIX and the rest of its name. [original's number, the rest].
// Until fitted a copy trades at TEST_721_COST (the user, the same day: "can you set 0.1% for transaction cost for each
// of them by defaylt and when I fit/optimize you can set 0.02 as well as remvoe test from their name"). A fitted one
// (TEST_721_PICKS: the user's pick on its map of Q1 2007 to Q4 2021, $100K once, at 0.1% a trade) takes those settings,
// the library's 0.02% and the name TEST_721_FITTED_PREFIX and the rest.
const TEST_721_FIRST = 146, TEST_721_PREFIX = "7-21 test bare - ", TEST_721_FITTED_PREFIX = "7-21 bare - ", TEST_721_COST = 0.1;
const TEST_721_PICKS = {
  // "set this three as default", 4 December 2026. Each map's numbers at 0.1%, the copy's before in brackets:
  // 33.3% a year (32.1%), max drawdown 28.6% (96.4%): 81 trading days (250), TQQQ when SPY did better (BRKB), QQQ when
  // QQQ did (TQQQ), cash when the better one earned less than cash (SOXL).
  146: { lookback: 81, spFund: "tqqq", nqFund: "qqq", park: "cash" },
  // 42.6% (45.6%), 45.2% (54.9%): SPY (SOXX) against its 199-day (276) median (moving average).
  147: { signal: "spy", window: 199, stat: "median" },
  // 18.1% (18.7%), 44.7% (47.8%): a trailing stop 11.5% (15%) under TQQQ's high since the buy.
  148: { trail: 11.5 },
  // "set these three as defaults", the same day.
  // 44.1% (38.7%), 69.9% (69.9%): QQQ's 98-day (73) and 396-day (335) averages (medians).
  149: { fast: 98, slow: 396, stat: "sma" },
  // 28.6% (37.4%), 53.6% (74.5%): sized to swing about 29% (47.5%) a year.
  150: { target: 29 },
  // 36.6% (55.5%), 62.7% (95.1%): SOXX (TQQQ) as the main fund, overextended 12% (54%) above its 70-day (240) median.
  151: { asset: "soxx", threshold: 12, window: 70 },
  // "set this as default", the same day (the maps' first lines were cut off in the screenshot; these are their terms here).
  // 34.1% (24.4%), 60.5% (56.0%): April (July) to August (July).
  152: { startMonth: 4, endMonth: 8 },
  // At 0.02%, as that map ran: 44.9% (26.1%), 60.9% (65.4%): above the highest close of 15 days (19), a stop 8.5 (4)
  // average moves over 80 days (5).
  153: { entryDays: 15, atrMult: 8.5, atrDays: 80 },
  // 39.9% (38.3%), 55.9% (71.7%): a Friday close under the prior close, selling over it (the prior day's low, over its high).
  154: { tmLevels: "close" },
  // "set these new ones as default", the same day.
  // 51.1% (25.5%), 69.9% (95.7%): out while the NFCI is above 0.412 (-0.76), into GLD (SPXL). The NFCI has not been
  // above 0.412 since 2010: from then on it holds TQQQ.
  155: { nfciVeto: 0.412, park: "gld" },
  // 33.4% (27.3%), 36.2% (70.7%): the 10th (6th) to last trading day, 10% (5%) to 41.5% (68%) under the 1-year high,
  // out at the next month's 4th (3rd) trading day, GLD (SOXX) between, a switch at one close (two days).
  156: { dipDay: 10, dipUnder: 10, dipUnderMax: 41.5, dipSellDay: 4, park: "gld", splitDays: false },
  // 52.3% (45.1%), 88.0% (90.1%): out for a day after a rise of 8.2% (5%) or more.
  157: { bigRise: 8.2 },
  // "set these three as defaults", the same day (the maps' first lines cut off again: their terms here).
  // 47.5% (43.8%), 62.5% (95.5%): TQQQ's 360-day (7) median, out under a level 0.5% (-8.2%) from it, only while the
  // median rises less than 0% a year (off), after 2 (1) closes in a row under it, GLD (SOXL) while out.
  158: { window: 360, exitPct: 0.5, slopeGate: 0, belowGate: 2, park: "gld" },
  // 83.2% (71.4%), 95.1% (95.1%): 602 trading days (582), the start averaged over ±103 days (97), aside at a 93% (89%)
  // lead, back at 92% (87%).
  159: { lookbackDays: 602, startAvgDays: 103, topLead: 93, backLead: 92 },
  // 50.8% (50.6%), 42.8% (96.3%): 400 trading days (252), ±34 (51), the floor at 29% (5%), back within 20 days at 0 (2)
  // points over it for 1 close (4), back at -70% (-66%) for 6 closes (4), GLD (SOXL), a switch at one close (two days).
  160: { lookbackDays: 400, startAvgDays: 34, floorLead: 29, floorBackOver: 0, floorBackCloses: 1, reentryLead: -70, reentryCloses: 6, park: "gld", splitDays: false },
  // "st these defaults", the same day.
  // 32.7% (42.1%), 53.1% (95.1%): 1,008 trading days (260), the deep buy at a -85% (-26.5%) lead, out at 52% (76%), QQQ
  // (SQQQ) between, a switch over two days (one close).
  161: { lookbackDays: 1008, deepLead: -85, reentryLead: 52, park: "qqq", splitDays: true },
  // 58.9% (39.0%), 72.3% (95.1%): QQQ's RSI over 25 days (6), out at 80 (92), back under 26 (23), SOXS (QQQ). The map: a
  // setting 10% off at worst -62.9% a year, a 100% drawdown. From 2010 that RSI has not reached 80: it holds TQQQ.
  162: { rsiDays: 25, oh: 80, cool: 26, park: "soxs" },
  // 29.5% (27.7%), 36.5% (73.3%): QQQ's MACD (10, 13, 23) (4, 40, 14), GLD (BRKB) otherwise.
  163: { fastDays: 10, slowDays: 13, signalDays: 23, park: "gld" },
  // "set these defaults", 5 December 2026.
  // 59.2% (37.4%), 51.3% (73.1%): TQQQ (SQQQ) while SOXX's (BRKB's) return over 160 days (38) is above -1% (5.9%) plus
  // the Fed rate over those days (not added), GLD (TQQQ) while out, a switch over two days as before.
  164: { fund: "tqqq", signal: "soxx", lookback: 160, level: -1, hurdle: true, park: "gld", splitDays: true },
  // 87.5% (57.4%), 54.8% (98.4%): TQQQ's (SOXX's) close against 11 (2) past closes from 42 (294) to 440 trading days
  // back, more than 26% (21.2%) above; SOXS (TQQQ) for each one beaten, TQQQ (SQQQ) when above only some, SOXL when above
  // none for up to 2 closes after each switch into it (as long as the rule says so), then cash; checked at each week's
  // last close (every close); a switch over two days (one close). The map was at 94% when the user picked.
  165: { signal: "tqqq", count: 11, shortest: 42, longest: 440, level: 26, fund: "soxs", park: "soxl", parkCloses: 2, mixed: "tqqq", when: "week", splitDays: true },
  // 60.8% (56.6%), 49.6% (96.0%): TQQQ (SOXS) while SOXX's (BRKB's) steadiness over 48 days (50) is above -1.3 (3.2),
  // the whole gain as before, PSQ (SOXL) while out, a switch over two days (one close).
  166: { fund: "tqqq", signal: "soxx", window: 48, level: -1.3, lessCash: false, park: "psq", splitDays: true },
  // 5 December 2026, "set these two as default": 70.8% (43.1%), 69.9% (81.8%): TQQQ held (SOXS) while GLD’s (BRKB’s)
  // return over the last 65 days (46) is above −7.5% (8.5%) and more than 44% (38%) of those days were up days, SOXS
  // (SOXL) while out, a switch over two days (one close).
  167: { fund: "tqqq", signal: "gld", window: 65, level: -7.5, upShare: 44, park: "soxs", splitDays: true },
  // 5 December 2026, "set these two as default": 55.0% (42.7%), 47.8% (95.0%): GLD held (SOXL) while SOXX’s (TQQQ’s)
  // return over the last 45 days (4) is under −4.5% (−7.6%); TQQQ otherwise and a switch over two days as before.
  169: { fund: "gld", signal: "soxx", days: 45, level: -4.5 },
  // 5 December 2026, the scheduled map run, 15,212 tried in 1 min, the map done: 38.9% (29.9%), 36.5% (94.2%): Fund
  // held TQQQ (GLD), Out while the spread is above its own average (a level), The average over 190 (50), Held while out
  // GLD (TQQQ).
  176: { fund: "tqqq", mode: "average", avgDays: 190, park: "gld" },
  // 5 December 2026, the scheduled map run, 122,007 tried in 5 min, the map done: 56.8% (31.2%), 49.4% (96.6%): Signal
  // fund SOXX (QLD), Out beyond 15% (3.5%), The high of 70 (2), Back within 8% (0.1%), Held while out GLD (SOXL), One
  // trade per day No (Yes).
  168: { signal: "soxx", outPct: 15, window: 70, backPct: 8, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 146,586 tried in 8 min, the map done: 80.4% (28.1%), 59.4% (98.3%): Fund
  // held TQQQ (SOXL), Short window 5 (550), Long window 750 (440), Is under 1.62 (1), Held while out SOXS (GLD), One
  // trade per day No (Yes).
  170: { fund: "tqqq", shortDays: 5, longDays: 750, level: 1.62, park: "soxs", splitDays: false },
  // 5 December 2026, the scheduled map run, 188,614 tried in 30 min, stopped at its 30-minute budget: 90.6% (51.3%),
  // 69.9% (86.9%): Signal fund BRKB (SOXX), Over 5 (27), First level 46% (37.8%), Second level 74% (41%), Above the
  // second level SOXL (SOXX), Checked every close (each week's last close), One trade per day No (Yes).
  171: { signal: "brkb", window: 5, level1: 46, level2: 74, fundHigh: "soxl", when: "day", splitDays: false },
  // 5 December 2026, the scheduled map run, 184,460 tried in 30 min, stopped at its 30-minute budget: 59.7% (39.1%),
  // 42.5% (96.8%): Fund held TQQQ (GLD), Signal fund SOXX (QQQ), Return over 150 (550), Less the Fed rate No (Yes), Is
  // more than 1.4 (3.9), Variance over 2 (460), Held while out GLD (SOXL), One trade per day Yes (No).
  172: { fund: "tqqq", signal: "soxx", driftDays: 150, lessRate: false, multiple: 1.4, varDays: 2, park: "gld", splitDays: true },
  // 5 December 2026, the scheduled map run, 127,534 tried in 8 min, the map done: 63.9% (35.4%), 47.1% (80.1%): Fund
  // held SOXL (TQQQ), Signal fund GLD (QLD), Over 440 (16), Is at or above 0 (-0.08).
  173: { fund: "soxl", signal: "gld", window: 440, level: 0 },
  // 5 December 2026, the scheduled map run, 191,652 tried in 30 min, stopped at its 30-minute budget: 112.6% (52.8%),
  // 52.0% (94.7%): Return over 70 (480), Slot 1 holds SOXL (TQQQ), Slot 2 signal QLD (SSO), Slot 2 holds SOXS (cash),
  // Slot 3 signal SPXL (GLD), Slot 3 holds SOXL (TQQQ), Slot 4 signal SPY (QQQ), Slot 4 holds SOXL (SQQQ), The leader
  // must beat -6% (17.2%), Else hold GLD (SOXL).
  174: { lookback: 70, hold1: "soxl", sig2: "qld", hold2: "soxs", sig3: "spxl", hold3: "soxl", sig4: "spy", hold4: "soxl", level: -6, park: "gld" },
  // 5 December 2026, the scheduled map run, 35,775 tried in 1 min, the map done: 51.0% (23.1%), 50.3% (97.4%): Fund
  // held TQQQ (QLD), Over 1 (3), By more than 0.02 (0.06), Held while out GLD (SOXL).
  175: { fund: "tqqq", weeks: 1, rise: 0.02, park: "gld" },
  // 5 December 2026, the scheduled map run, 73,827 tried in 2 min, the map done: 62.9% (61.0%), 53.2% (89.6%): Buy
  // under 0.22 (0.208), Sell over 0.6 (0.78).
  178: { buyAt: 0.22, sellAt: 0.6 },
  // 5 December 2026, the scheduled map run, 40,227 tried in 30 min, stopped at its 30-minute budget: 57.0% (15.8%),
  // 69.9% (96.1%): Fund held TQQQ (QQQ), Multiplier 7 (8), Floor 96% (86%), Of its start value, grown at the cash rate
  // (the account's highest value so far), Checked each month's last close (every close), The rest in SOXS (SOXL).
  179: { fund: "tqqq", multiplier: 7, floor: 96, floorOf: "start", when: "month", park: "soxs" },
  // 5 December 2026, the scheduled map run, 71,560 tried in 2 min, the map done: 43.2% (45.7%), 54.3% (91.3%): Fund
  // held GLD (QLD), Signal fund QQQ (TQQQ), Over 12 (5), Is above 28 (37), Held while out TQQQ (SOXL).
  180: { fund: "gld", signal: "qqq", days: 12, level: 28, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 94,800 tried in 3 min, the map done: 50.0% (59.3%), 41.2% (85.7%): Fund
  // held TQQQ (SOXS), Signal fund SOXX (BRKB), Over 39 (45), Is above 0 (0.22), Held while out GLD (TQQQ).
  181: { fund: "tqqq", signal: "soxx", window: 39, level: 0, park: "gld" },
  // 5 December 2026, the scheduled map run, 31,184 tried in 1 min, the map done: 36.2% (34.9%), 39.9% (96.7%): Signal
  // fund SOXX (SPY), Step 0.03 (0.1), Cap 0.06 (0.46), Held while out GLD (SOXL).
  182: { signal: "soxx", step: 0.03, cap: 0.06, park: "gld" },
  // 5 December 2026, the scheduled map run, 46,851 tried in 1 min, the map done: 58.8% (30.9%), 69.9% (95.1%): Fund
  // held TQQQ (GLD), Signal fund SOXX (SPXL), The high of 115 (all days so far), Is at most 110 (85), Held while out
  // GLD (TQQQ), One trade per day No (Yes).
  183: { fund: "tqqq", signal: "soxx", window: 115, age: 110, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 114,886 tried in 6 min, the map done: 71.2% (34.5%), 55.8% (75.3%): Fund
  // held SOXL (TQQQ), Signal fund SQQQ (SOXL), Over 3 (18), Is below -2.5% (-13%), Held while out cash (GLD).
  184: { fund: "soxl", signal: "sqqq", window: 3, fall: -2.5, park: "cash" },
  // 5 December 2026, the scheduled map run, 43,863 tried in 1 min, the map done: 53.4% (49.5%), 30.4% (71.6%): Safe
  // fund QQQ (BRKB), Is ahead of the risk fund: their ratio is above its own average (up on its own: its return is
  // above the level), Risk fund SOXX (TQQQ), Over 180 (46), Held while out GLD (SQQQ).
  185: { signal: "qqq", mode: "ratio", riskFund: "soxx", window: 180, park: "gld" },
  // 5 December 2026, the scheduled map run, 71,503 tried in 3 min, the map done: 79.1% (71.1%), 69.9% (93.4%): Fund
  // held SOXS (TQQQ), Signal fund QQQ (TQQQ), Below a drift of 0.84% (0.592%), Passes 11% (2%), Held while out TQQQ
  // (SOXL).
  186: { fund: "soxs", signal: "qqq", drift: 0.84, threshold: 11, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 51,614 tried in 4 min, the map done: 19.9% (34.1%), 45.0% (98.1%): Fund
  // held QQQ (TQQQ), Signal fund SSO (TQQQ), RSI over 3 (5), RSI under 20 (60), Held while out SOXL (SQQQ), One trade
  // per day Yes (No).
  187: { fund: "qqq", signal: "sso", rsiDays: 3, rsiUnder: 20, park: "soxl", splitDays: true },
  // 5 December 2026, the scheduled map run, 18,251 tried in 1 min, the map done: 39.4% (32.0%), 65.1% (95.5%): Fund
  // held GLD (BRKB), For 6 sessions (8 sessions), Signal fund QQQ (SPY), Closes on a Friday (Tuesday), Over the day
  // before's close (high), Held between trades TQQQ (SOXL).
  188: { fund: "gld", hold: 6, signal: "qqq", day: 5, compare: "close", park: "tqqq" },
  // 5 December 2026, the scheduled map run, 200,615 tried in 30 min, stopped at its 30-minute budget: 102.5% (44.3%),
  // 49.5% (98.7%): Fund held SQQQ (SOXS), For 5 sessions (8 sessions), Signal fund PSQ (SOXL), Rise over 7 (8), Rise
  // from 4% (13.5%), Rise up to 9.5% (16%), RSI over 8 (5), RSI from 6 (55), RSI up to 62 (72), Held between trades
  // TQQQ (SOXL).
  189: { fund: "sqqq", hold: 5, signal: "psq", days: 7, riseMin: 4, riseMax: 9.5, rsiDays: 8, rsiMin: 6, rsiMax: 62, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 25,090 tried in 1 min, the map done: 65.3% (56.3%), 48.6% (82.7%): Out on
  // Wednesday to Friday (Thursday and Friday), Signal fund SOXX (SPY), Line over 231 (87), Held while out SOXX (QID).
  190: { sessions: "345", signal: "soxx", days: 231, park: "soxx" },
  // 5 December 2026, the scheduled map run, 74,351 tried in 6 min, the map done: 75.3% (39.9%), 69.9% (94.5%): Fund
  // held TQQQ (SOXL), Signal fund BRKB (SOXX), Under the band by 3.75 (0.5), Band over 380 (3), Until a close over the
  // upper band (the middle line), Held between trades SOXS (TQQQ), One trade per day No (Yes).
  191: { fund: "tqqq", signal: "brkb", deviations: 3.75, window: 380, exit: "upper", park: "soxs", splitDays: false },
  // 5 December 2026, the scheduled map run, 38,456 tried in 1 min, the map done: 59.1% (35.5%), 69.9% (89.7%): Fund
  // held SOXS (SOXL), For the next month (week), Signal fund PSQ (TQQQ), Ended up (down), Held between trades TQQQ
  // (QLD).
  192: { fund: "soxs", period: "month", signal: "psq", direction: "up", park: "tqqq" },
  // 5 December 2026, the scheduled map run, 101,699 tried in 5 min, the map done: 67.2% (46.3%), 50.0% (87.2%): IBS
  // under 0.2 (0.5), RSI over 2 (13), RSI under 22 (45), Held between trades cash (QLD).
  193: { ibsUnder: 0.2, rsiDays: 2, rsiUnder: 22, park: "cash" },
  // 5 December 2026, the scheduled map run, 76,086 tried in 2 min, the map done: 73.0% (63.5%), 51.7% (90.9%): Signal
  // fund SPY (QQQ), %R over 3 (15), Under -88 (-51), Until a %R over -5 (-75), Held between trades GLD (TQQQ), One
  // trade per day No (Yes).
  194: { signal: "spy", days: 3, buyUnder: -88, sellOver: -5, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 179,084 tried in 30 min, stopped at its 30-minute budget: 65.9% (57.9%),
  // 39.3% (92.2%): Signal fund QQQ (SPY), Ranges under the high 2.75 (3.5), Range over 48 (6), IBS under 0.1 (0.45),
  // Held between trades cash (TQQQ).
  195: { signal: "qqq", multiple: 2.75, rangeDays: 48, ibsUnder: 0.1, park: "cash" },
  // 5 December 2026, the scheduled map run, 157,157 tried in 15 min, the map done: 69.8% (41.1%), 69.9% (59.4%): Fund
  // held SQQQ (SOXL), Signal fund SQQQ (BRKB), Under its lowest close of 3 (5), While over its average of 160 (207),
  // Held between trades TQQQ (BRKB).
  196: { fund: "sqqq", signal: "sqqq", lowDays: 3, trendDays: 160, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 88,235 tried in 3 min, the map done: 63.2% (32.4%), 61.4% (95.1%): Fund
  // held TQQQ (GLD), Over 2 (280), Is under 21.5% (10.5%), Held while out SOXS (TQQQ).
  197: { fund: "tqqq", window: 2, level: 21.5, park: "soxs" },
  // 5 December 2026, the scheduled map run, 2,362 tried in 0 min, the map done: 37.2% (27.3%), 74.9% (83.1%): Fund held
  // SOXL (QLD), Week start -1 (0), Held while out cash (QLD).
  198: { fund: "soxl", shift: -1, park: "cash" },
  // 5 December 2026, the scheduled map run, 35,624 tried in 2 min, the map done: 60.8% (36.1%), 69.9% (91.2%): A move
  // is at least 1.7 (0.05), Over 9 (17), Held while out SOXS (GLD).
  199: { step: 1.7, days: 9, park: "soxs" },
  // 5 December 2026, the scheduled map run, 53,026 tried in 2 min, the map done: 59.7% (20.7%), 58.1% (95.5%): Fund
  // held QID (SOXL), Average over 40 (504), Is under -0.35 (-1.05), Held while out TQQQ (QQQ).
  200: { fund: "qid", window: 40, level: -0.35, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 196,695 tried in 30 min, stopped at its 30-minute budget: 89.0% (34.0%),
  // 73.6% (69.0%): Signal fund BRKB (QQQ), Slow return over 147 (252), Fast return over 34 (42), Slow up, fast down
  // SOXL (QLD), Slow down, fast up SOXS (QLD), Both down TQQQ (cash), Checked every close (each month's last close),
  // One trade per day No (Yes).
  201: { signal: "brkb", slowDays: 147, fastDays: 34, fundCorrection: "soxl", fundRebound: "soxs", fundBear: "tqqq", when: "day", splitDays: false },
  // 5 December 2026, the scheduled map run, 158,723 tried in 30 min, stopped at its 30-minute budget: 68.9% (42.2%),
  // 69.9% (87.7%): Is under 3.35 (1.4), Normal from 56 (110), Averaged over 17 (4), Held while out SQQQ (QLD), One
  // trade per day No (Yes).
  202: { level: 3.35, window: 56, smooth: 17, park: "sqqq", splitDays: false },
  // 5 December 2026, the scheduled map run, 52,320 tried in 30 min, stopped at its 30-minute budget: 65.8% (44.8%),
  // 40.7% (74.9%): Signal fund BRKB (QLD), Fitted on 4 (15), Refitted every 70 (360).
  203: { signal: "brkb", years: 4, refit: 70 },
  // 5 December 2026, the scheduled map run, 148,705 tried in 30 min, stopped at its 30-minute budget: 57.7% (28.5%),
  // 46.3% (77.7%): Is under 1.3 (1.2), With credit No (Yes), Normal from 34 (46), Averaged over 7 (20), One trade per
  // day Yes (No).
  204: { level: 1.3, withRates: false, window: 34, smooth: 7, splitDays: true },
  // 5 December 2026, the scheduled map run, 200,960 tried in 30 min, stopped at its 30-minute budget: 115.4% (67.3%),
  // 62.8% (98.4%): Fund held TQQQ (SOXL), Signal fund BRKB (TQQQ), Against SPXL (QQQ), Over 460 (600), By more than 10%
  // (145%), Rising over 750 (15), By more than 10% (-5%), Swings rising Yes (No), Back after a fall of 5% (30%), Or
  // after 15 days (18 days).
  205: { fund: "tqqq", signal: "brkb", versus: "spxl", lookback: 460, level: 10, accelDays: 750, accelPct: 10, volUp: true, backDrop: 5, backDays: 15 },
  // 5 December 2026, the scheduled map run, 28,652 tried in 1 min, the map done: 49.9% (29.3%), 48.2% (92.0%): Signal
  // fund SPXL (SPY), Swing over 85 (7), Against its average over 550 (90), Held while out cash (SOXL).
  206: { signal: "spxl", volDays: 85, avgDays: 550, park: "cash" },
  // 5 December 2026, the scheduled map run, 15 tried in 1 min, the map done: 16.9% (32.6%), 53.4% (95.1%): Fund held
  // QQQ (TQQQ).
  207: { fund: "qqq" },
};
const TEST_721_COPIES = [
  [7, "Dual momentum"], [10, "Trend line"], [17, "Petrou weekly MACD"], [19, "Golden cross"],
  [20, "Volatility targeting"], [26, "Overextension"], [55, "Seasonal"], [56, "Donchian breakout"],
  [57, "Turnaround day"], [58, "Credit stress switch"], [59, "Month-end dip"], [60, "Big days"],
  [61, "Below-median switch"], [64, "Ceiling"], [65, "Floor"], [66, "Deep buy"], [68, "RSI overheat"], [70, "MACD"],
  [84, "Return switch"], [85, "Run-up switch"], [86, "Risk-adjusted return switch"], [87, "Steady-climb switch"],
  [88, "Distance from the high"], [89, "Short-term reversal"], [91, "Volatility trend"], [92, "Volatility ladder"],
  [93, "Drift against drag"], [94, "Autocorrelation regime"], [95, "Four-way rotation"], [96, "Credit change"],
  [97, "Credit spread"], [98, "Short rate"], [99, "IBS"], [100, "CPPI"], [101, "ADX"], [102, "Efficiency ratio"],
  [103, "Parabolic SAR"], [104, "Days since the high"], [105, "Worst day"], [106, "Two-fund ratio switch"],
  [107, "CUSUM"], [115, "Expiry day"], [116, "Strong Friday"], [117, "Steady climb"], [118, "Down-trend late week"],
  [120, "Bollinger dip-buy"], [121, "Weekly reversal"], [122, "IBS and RSI dip"], [123, "Williams %R dip"],
  [124, "Rubber band"], [125, "Pullback in an up trend"], [135, "Downside volatility"], [136, "Fed-cycle weeks"],
  [137, "Fed direction"], [138, "Fed rate against its average"], [139, "Momentum turning points"],
  [140, "Market turbulence"], [141, "Two-state regime"], [142, "Correlation surprise"], [143, "Bubble run-up"],
  [144, "Volatility follow or fade"], [145, "Day pattern"]];
// ===== The 6-25 test copies (the user, 5 December 2026: "can you start working on new bare strategies? one that starts
// in 2006 q1 and ends in 2025 q4, call them 6-25 and then strategy names, I want to see if they will be better suited
// for 2025 and pre 2006 than 10-25 or 7-21") =====
// The same Bare entries as the 7-21 copies, each under a number of its own from TEST_625_FIRST in that order, named
// TEST_625_PREFIX and the rest, at TEST_625_COST until fitted; a fitted one (TEST_625_PICKS: the best on its map of Q1
// 2006 to Q4 2025, $100K once, at 0.1% a trade) takes those settings, the library's 0.02% and TEST_625_FITTED_PREFIX.
const TEST_625_FIRST = 208, TEST_625_PREFIX = "6-25 test bare - ", TEST_625_FITTED_PREFIX = "6-25 bare - ", TEST_625_COST = 0.1;
const TEST_625_PICKS = {
  // 5 December 2026, the scheduled map run, 26,400 tried in 1 min, the map done: 34.9% (33.1%), 51.7% (96.4%): Lookback
  // 66 (250), When SPY leads TQQQ (BRKB), When QQQ leads QLD (TQQQ), Held when out GLD (SOXL).
  208: { lookback: 66, spFund: "tqqq", nqFund: "qld", park: "gld" },
  // 5 December 2026, the scheduled map run, 21 tried in 0 min, the map done: 15.1% (15.1%), 47.8% (48.0%): Trailing
  // stop Off (15%).
  210: { trail: 0 },
  // 5 December 2026, the scheduled map run, 16,773 tried in 1 min, the map done: 31.3% (31.6%), 62.1% (69.9%): Fast
  // window 6 (73), Slow window 170 (335).
  211: { fast: 6, slow: 170 },
  // 5 December 2026, the scheduled map run, 17,537 tried in 0 min, the map done: 24.4% (32.3%), 49.2% (74.5%): Target
  // vol 26% (47.5%).
  212: { target: 26 },
  // 5 December 2026, the scheduled map run, 34,715 tried in 1 min, the map done: 33.1% (48.4%), 62.7% (95.1%): Fund
  // traded SOXX (TQQQ), Sell when above line 10% (54%), Center line Moving average (Median), Window 60 (240).
  213: { asset: "soxx", threshold: 10, stat: "sma", window: 60 },
  // 5 December 2026, the scheduled map run, 702 tried in 0 min, the map done: 22.0% (21.7%), 54.4% (56.0%): Season ends
  // August (July).
  214: { endMonth: 8 },
  // 5 December 2026, the scheduled map run, 24,811 tried in 2 min, the map done: 23.3% (24.6%), 33.0% (65.8%): Buy
  // above the high of 35 (19), Sell under the low of 25 (40), Stop: average moves below the peak 4.6 (4).
  215: { entryDays: 35, exitDays: 25, atrMult: 4.6 },
  // 5 December 2026, the scheduled map run, 761 tried in 0 min, the map done: 32.6% (33.3%), 36.1% (71.7%): Buying day
  // Monday (Friday), Buy and sell levels close, selling over it (low, selling over its high), Signal fund TQQQ (QQQ),
  // Held between trades GLD (QLD), One trade per day No (Yes).
  216: { tmDay: 1, tmLevels: "close", tmSignal: "tqqq", park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 2,758 tried in 0 min, the map done: 32.3% (23.1%), 69.9% (95.7%): Credit
  // veto -0.26 (-0.76), Held while out GLD (SPXL).
  217: { nfciVeto: -0.26, park: "gld" },
  // 5 December 2026, the scheduled map run, 33,555 tried in 1 min, the map done: 28.2% (26.5%), 38.6% (73.6%): Buy on
  // trading day 5th to last (6th to last), Under the 1-year high by at least 6.5% (5%), But less than 48% (68%), Held
  // between trades GLD (SOXX), One trade per day No (Yes).
  218: { dipDay: 5, dipUnder: 6.5, dipUnderMax: 48, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 75 tried in 0 min, the map done: 15.4% (33.7%), 52.9% (90.1%): Between big
  // days cash (TQQQ), Buy for a day after a fall of 5% (15%).
  219: { rest: "cash", bigDrop: 5 },
  // 5 December 2026, the scheduled map run, 97,187 tried in 4 min, the map done: 39.8% (44.3%), 58.5% (95.5%): Window
  // 140 (7), Below line -7.5% (-8.2%), Only if line slope below 90% (Off), Held while out GLD (SOXL).
  220: { window: 140, exitPct: -7.5, slopeGate: 90, park: "gld" },
  // 12 December 2026, the user's pick on its map of 2006 to 2025 ("set ths as default and remove test from it"):
  // 63.2% (74.4%), 95.1% (95.1%): Lookback 581 (582), Start averaged over ± 112 (97), TQQQ ahead by at least 91% (89%),
  // Back to TQQQ at lead ≤ 85% (87%), Held while aside SQQQ (SOXS).
  221: { lookbackDays: 581, startAvgDays: 112, topLead: 91, backLead: 85, park: "sqqq" },
  // 5 December 2026, the scheduled map run, 109,360 tried in 5 min, the map done: 36.4% (49.5%), 58.1% (97.1%):
  // Lookback 569 (252), Start averaged over ± 1 (51), Sell at lead under 17% (5%), Back at lead ≥ -65% (-66%), Closes
  // in a row 3 (4), Held after the break GLD (SOXL), One trade per day No (Yes).
  222: { lookbackDays: 569, startAvgDays: 1, floorLead: 17, reentryLead: -65, reentryCloses: 3, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 34,109 tried in 3 min, the map done: 26.6% (50.5%), 53.1% (95.1%): Lookback
  // 1008 (260), Deep buy at lead ≤ -85% (-26.5%), Back at lead ≥ 52% (76%), Held between trades QQQ (SQQQ), One trade
  // per day Yes (No).
  223: { lookbackDays: 1008, deepLead: -85, reentryLead: 52, park: "qqq", splitDays: true },
  // 5 December 2026, the scheduled map run, 35,148 tried in 1 min, the map done: 38.3% (31.7%), 51.2% (95.1%): RSI over
  // 2 (6), Leave at RSI 54 (92), Back at RSI 29 (23), Held while out GLD (QQQ).
  224: { rsiDays: 2, oh: 54, cool: 29, park: "gld" },
  // 5 December 2026, the scheduled map run, 63,567 tried in 2 min, the map done: 26.6% (25.6%), 38.3% (73.3%): MACD
  // fast 7 (4), MACD slow 30 (40), MACD signal 15 (14), Held while out GLD (BRKB).
  225: { fastDays: 7, slowDays: 30, signalDays: 15, park: "gld" },
  // 5 December 2026, the scheduled map run, 181,471 tried in 30 min, stopped at its 30-minute budget: 62.5% (55.8%),
  // 69.9% (74.4%): One trade per day No (Yes).
  226: { splitDays: false },
  // 5 December 2026, the scheduled map run, 186,893 tried in 30 min, stopped at its 30-minute budget: 74.9% (47.3%),
  // 44.2% (98.4%): Signal fund SPXL (SOXX), Past closes 4 (2), Nearest 65 (294), Farthest 250 (440), Above by more than
  // 20% (21.2%), Fund when above SOXS (TQQQ), Hold the rest for up to 3 closes after each switch into it, then cash
  // until the next (while the rule says so), Beats only some TQQQ (SQQQ), Checked each week's last close (every close).
  227: { signal: "spxl", count: 4, shortest: 65, longest: 250, level: 20, fund: "soxs", parkCloses: 3, mixed: "tqqq", when: "week" },
  // 5 December 2026, the scheduled map run, 157,011 tried in 13 min, the map done: 51.0% (60.5%), 64.7% (96.4%): Over
  // 46 (50), Is above 2.4 (3.2), Held while out QLD (SOXL), One trade per day Yes (No).
  228: { window: 46, level: 2.4, park: "qld", splitDays: true },
  // 5 December 2026, the scheduled map run, 157,117 tried in 16 min, the map done: 74.2% (70.4%), 74.0% (83.2%): Is
  // above 8.9% (8.5%), Held while out TQQQ (SOXL).
  229: { level: 8.9, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 87,965 tried in 3 min, the map done: 43.8% (38.1%), 43.6% (96.6%): Signal
  // fund SOXX (QLD), Out beyond 14.5% (3.5%), The high of 160 (2), Back within 9% (0.1%), Held while out GLD (SOXL),
  // One trade per day No (Yes).
  230: { signal: "soxx", outPct: 14.5, window: 160, backPct: 9, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 91,825 tried in 3 min, the map done: 44.1% (47.9%), 56.3% (95.0%): Fund
  // held GLD (SOXL), Signal fund SOXX (TQQQ), Return over 45 (4), Is under -4.5% (-7.6%).
  231: { fund: "gld", signal: "soxx", days: 45, level: -4.5 },
  // 5 December 2026, the scheduled map run, 185,493 tried in 30 min, stopped at its 30-minute budget: 49.3% (46.6%),
  // 35.4% (98.4%): Fund held GLD (SOXL), Signal fund QQQ (BRKB), Short window 280 (550), Long window 65 (440), Is under
  // 1.06 (1), Held while out TQQQ (GLD).
  232: { fund: "gld", signal: "qqq", shortDays: 280, longDays: 65, level: 1.06, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 165,465 tried in 17 min, the map done: 55.4% (60.9%), 49.1% (86.9%): Signal
  // fund BRKB (SOXX), Over 32 (27), First level 19% (37.8%), Between the levels GLD (SOXS), Second level 53% (41%),
  // Above the second level TQQQ (SOXX), Checked every close (each week's last close).
  233: { signal: "brkb", window: 32, level1: 19, fundMid: "gld", level2: 53, fundHigh: "tqqq", when: "day" },
  // 5 December 2026, the scheduled map run, 159,541 tried in 15 min, the map done: 49.9% (50.3%), 49.1% (97.7%): Fund
  // held TQQQ (GLD), Signal fund SOXX (QQQ), Return over 150 (550), Less the Fed rate No (Yes), Is more than 1.4 (3.9),
  // Variance over 2 (460), Held while out GLD (SOXL), One trade per day Yes (No).
  234: { fund: "tqqq", signal: "soxx", driftDays: 150, lessRate: false, multiple: 1.4, varDays: 2, park: "gld", splitDays: true },
  // 5 December 2026, the scheduled map run, 159,189 tried in 15 min, the map done: 60.7% (40.2%), 69.9% (80.2%): Signal
  // fund GLD (QLD), Over 12 (16), Is at or above -0.21 (-0.08), Held while out SQQQ (GLD), One trade per day No (Yes).
  235: { signal: "gld", window: 12, level: -0.21, park: "sqqq", splitDays: false },
  // 5 December 2026, the scheduled map run, 191,869 tried in 30 min, stopped at its 30-minute budget: 66.8% (58.4%),
  // 69.9% (94.7%): Return over 400 (480), Slot 1 signal BRKB (SOXX), Slot 1 holds SOXS (TQQQ), Slot 2 signal GLD (SSO),
  // Slot 3 signal SSO (GLD), Slot 4 holds SOXL (SQQQ), The leader must beat 21.5% (17.2%), Checked each month's last
  // close (every close), One trade per day Yes (No).
  236: { lookback: 400, sig1: "brkb", hold1: "soxs", sig2: "gld", sig3: "sso", hold4: "soxl", level: 21.5, when: "month", splitDays: true },
  // 5 December 2026, the scheduled map run, 38,756 tried in 1 min, the map done: 41.6% (23.7%), 48.2% (97.4%): Fund
  // held TQQQ (QLD), Over 41 (3), By more than 0 (0.06), Held while out GLD (SOXL).
  237: { fund: "tqqq", weeks: 41, rise: 0, park: "gld" },
  // 5 December 2026, the scheduled map run, 15,077 tried in 0 min, the map done: 30.8% (31.3%), 59.0% (94.2%): Fund
  // held TQQQ (GLD), Out while the spread is above its own average (a level), The average over 230 (50), Held while out
  // GLD (TQQQ), One trade per day No (Yes).
  238: { fund: "tqqq", mode: "average", avgDays: 230, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 59,977 tried in 2 min, the map done: 64.3% (55.7%), 59.2% (89.6%): Buy
  // under 0.196 (0.208), Sell over 0.6 (0.78), Held between trades GLD (cash).
  240: { buyAt: 0.196, sellAt: 0.6, park: "gld" },
  // 5 December 2026, the scheduled map run, 173,663 tried in 27 min, the map done: 56.8% (67.0%), 62.2% (87.6%): Is
  // above 0.208 (0.22), Held while out QLD (TQQQ).
  243: { level: 0.208, park: "qld" },
  // 5 December 2026, the scheduled map run, 50,625 tried in 2 min, the map done: 32.4% (34.9%), 43.6% (97.0%): Signal
  // fund SOXL (SPY), Step 0.03 (0.1), Cap 0.05 (0.46), Held while out GLD (SOXL), One trade per day No (Yes).
  244: { signal: "soxl", step: 0.03, cap: 0.05, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 76,823 tried in 3 min, the map done: 48.4% (35.9%), 69.9% (95.1%): Fund
  // held TQQQ (GLD), Signal fund SOXX (SPXL), The high of 115 (all days so far), Is at most 110 (85), Held while out
  // GLD (TQQQ), One trade per day No (Yes).
  245: { fund: "tqqq", signal: "soxx", window: 115, age: 110, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 75,328 tried in 4 min, the map done: 39.8% (36.0%), 49.0% (75.3%): Fund
  // held GLD (TQQQ), Signal fund SOXS (SOXL), Over 400 (18), Is below -29.5% (-13%), Held while out SOXL (GLD), One
  // trade per day Yes (No).
  246: { fund: "gld", signal: "soxs", window: 400, fall: -29.5, park: "soxl", splitDays: true },
  // 5 December 2026, the scheduled map run, 115,771 tried in 5 min, the map done: 67.7% (68.5%), 69.9% (71.6%): Return
  // above 8.9% (8.5%).
  247: { level: 8.9 },
  // 5 December 2026, the scheduled map run, 47,784 tried in 1 min, the map done: 52.1% (54.4%), 54.9% (95.3%): Fund
  // held GLD (TQQQ), Signal fund QLD (TQQQ), Below a drift of 0.76% (0.592%), Passes 1% (2%).
  248: { fund: "gld", signal: "qld", drift: 0.76, threshold: 1 },
  // 5 December 2026, the scheduled map run, 64,860 tried in 5 min, the map done: 19.8% (32.9%), 50.3% (98.1%): Fund
  // held QQQ (TQQQ), Sessions out the expiry day (the Thursday and Friday of expiry week), Signal fund PSQ (TQQQ), RSI
  // under 45 (60), Held while out SOXS (SQQQ).
  249: { fund: "qqq", span: 1, signal: "psq", rsiUnder: 45, park: "soxs" },
  // 5 December 2026, the scheduled map run, 21,242 tried in 2 min, the map done: 30.8% (28.8%), 58.4% (97.1%): Fund
  // held GLD (BRKB), For 10 sessions (8 sessions), Signal fund TQQQ (SPY), Closes on a Wednesday (Tuesday), Over the
  // day before's close (high).
  250: { fund: "gld", hold: 10, signal: "tqqq", day: 3, compare: "close" },
  // 5 December 2026, the scheduled map run, 196,320 tried in 30 min, stopped at its 30-minute budget: 85.7% (61.8%),
  // 59.5% (99.3%): Fund held SQQQ (SOXS), For 7 sessions (8 sessions), Signal fund PSQ (SOXL), Rise over 7 (8), Rise
  // from 3.5% (13.5%), Rise up to 10% (16%), RSI over 4 (5), RSI from 46 (55), RSI up to 62 (72), Held between trades
  // TQQQ (SOXL).
  251: { fund: "sqqq", hold: 7, signal: "psq", days: 7, riseMin: 3.5, riseMax: 10, rsiDays: 4, rsiMin: 46, rsiMax: 62, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 79,208 tried in 4 min, the map done: 44.7% (51.7%), 51.4% (82.7%): Out on
  // Wednesday to Friday (Thursday and Friday), Line over 89 (87), Held while out GLD (QID).
  252: { sessions: "345", days: 89, park: "gld" },
  // 5 December 2026, the scheduled map run, 109,066 tried in 8 min, the map done: 54.4% (36.5%), 52.9% (96.3%): Signal
  // fund BRKB (SOXX), Under the band by 1 (0.5), Band over 2 (3), Held between trades cash (TQQQ).
  253: { signal: "brkb", deviations: 1, window: 2, park: "cash" },
  // 5 December 2026, the scheduled map run, 47,358 tried in 2 min, the map done: 32.6% (33.1%), 60.9% (89.7%): Fund
  // held SQQQ (SOXL), For the next month (week), Signal fund QQQ (TQQQ), By more than 11.5% (9.2%).
  254: { fund: "sqqq", period: "month", signal: "qqq", by: 11.5 },
  // 5 December 2026, the scheduled map run, 156,174 tried in 30 min, stopped at its 30-minute budget: 66.7% (43.3%),
  // 51.3% (87.5%): Signal fund QQQ (SPY), IBS under 0.25 (0.5), RSI over 3 (13), RSI under 32 (45), Held between trades
  // GLD (QLD), One trade per day No (Yes).
  255: { signal: "qqq", ibsUnder: 0.25, rsiDays: 3, rsiUnder: 32, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 93,231 tried in 7 min, the map done: 74.7% (58.3%), 52.7% (90.9%): Signal
  // fund SPY (QQQ), %R over 2 (15), Under -88 (-51), Until a %R over -5 (-75), Held between trades GLD (TQQQ), One
  // trade per day No (Yes).
  256: { signal: "spy", days: 2, buyUnder: -88, sellOver: -5, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 143,088 tried in 12 min, the map done: 66.1% (55.7%), 49.7% (92.2%): Signal
  // fund QQQ (SPY), Ranges under the high 2.25 (3.5), Range over 11 (6), Under the high of 12 (22), IBS under 0.1
  // (0.45), Held between trades GLD (TQQQ), One trade per day No (Yes).
  257: { signal: "qqq", multiple: 2.25, rangeDays: 11, highDays: 12, ibsUnder: 0.1, park: "gld", splitDays: false },
  // 5 December 2026, the scheduled map run, 161,579 tried in 19 min, the map done: 58.6% (48.6%), 69.9% (62.9%): Fund
  // held SQQQ (SOXL), For 2 sessions (5 sessions), Signal fund SQQQ (BRKB), Under its lowest close of 3 (5), While over
  // its average of 150 (207), Held between trades TQQQ (BRKB).
  258: { fund: "sqqq", hold: 2, signal: "sqqq", lowDays: 3, trendDays: 150, park: "tqqq" },
  // 5 December 2026, the scheduled map run, 136,892 tried in 8 min, the map done: 40.3% (34.7%), 43.0% (95.1%): Fund
  // held TQQQ (GLD), Signal fund SOXL (GLD), Over 21 (280), Is under 68% (10.5%), Held while out GLD (TQQQ).
  259: { fund: "tqqq", signal: "soxl", window: 21, level: 68, park: "gld" },
  // 5 December 2026, the scheduled map run, 2,453 tried in 0 min, the map done: 15.6% (23.0%), 52.9% (83.1%): Week
  // start -1 (0), Held while out cash (QLD).
  260: { shift: -1, park: "cash" },
  // 5 December 2026, the scheduled map run, 45,399 tried in 2 min, the map done: 30.3% (30.7%), 55.6% (91.2%): Fund
  // held GLD (TQQQ), A move is at least 0.15 (0.05), Over 34 (17), Held while out QLD (GLD).
  261: { fund: "gld", step: 0.15, days: 34, park: "qld" },
  // 5 December 2026, the scheduled map run, 58,091 tried in 2 min, the map done: 40.9% (18.5%), 63.7% (95.5%): Fund
  // held SQQQ (SOXL), Average over 12 (504), Is under -0.15 (-1.05), Held while out QLD (QQQ).
  262: { fund: "sqqq", window: 12, level: -0.15, park: "qld" },
  // 5 December 2026, the scheduled map run, 193,976 tried in 30 min, stopped at its 30-minute budget: 52.4% (26.4%),
  // 46.2% (72.5%): Signal fund SOXX (QQQ), Slow return over 70 (252), Fast return over 54 (42), Slow down, fast up SOXS
  // (QLD), Both down GLD (cash), One trade per day No (Yes).
  263: { signal: "soxx", slowDays: 70, fastDays: 54, fundRebound: "soxs", fundBear: "gld", splitDays: false },
  // 6 December 2026, the scheduled map run, 20,713 tried in 30 min, stopped at its 30-minute budget: 29.6% (21.4%),
  // 42.5% (96.1%): Fund held BRKB (QQQ), Multiplier 6.75 (8), Floor 84% (86%), The rest in TQQQ (SOXL), One trade per
  // day No (Yes).
  241: { fund: "brkb", multiplier: 6.75, floor: 84, park: "tqqq", splitDays: false },
  // 6 December 2026, the scheduled map run, 119,414 tried in 7 min, the map done: 29.9% (37.8%), 48.3% (91.5%): Fund
  // held GLD (QLD), Signal fund SPY (TQQQ), Over 69 (5), Is above 8 (37), Held while out TQQQ (SOXL).
  242: { fund: "gld", signal: "spy", days: 69, level: 8, park: "tqqq" },
  // 6 December 2026, the scheduled map run, 152,468 tried in 30 min, stopped at its 30-minute budget: 47.9% (39.2%),
  // 48.1% (87.7%): Is under 1.1 (1.4), With credit No (Yes), Normal from 168 (110), Held while out cash (QLD).
  264: { level: 1.1, withRates: false, window: 168, park: "cash" },
  // 6 December 2026, the scheduled map run, 30,139 tried in 30 min, stopped at its 30-minute budget: 44.9% (44.3%),
  // 36.8% (74.9%): Signal fund TQQQ (QLD), Fitted on 29 (15), Refitted every 750 (360), Calm chance above 0.9 (0.4),
  // Averaged over 11 (12).
  265: { signal: "tqqq", years: 29, refit: 750, level: 0.9, smooth: 11 },
  // 6 December 2026, the scheduled map run, 84,992 tried in 11 min, the map done: 53.3% (35.9%), 44.5% (77.7%): Is
  // under 1.25 (1.2), With credit No (Yes), Normal from 34 (46), Averaged over 25 (20).
  266: { level: 1.25, withRates: false, window: 34, smooth: 25 },
  // 6 December 2026, the scheduled map run, 197,736 tried in 30 min, stopped at its 30-minute budget: 88.7% (82.6%),
  // 69.9% (98.9%): Fund held TQQQ (SOXL), Signal fund BRKB (TQQQ), Against SPY (QQQ), Over 300 (600), By more than 15%
  // (145%), Rising over 21 (15), By more than -15% (-5%), Swings rising Yes (No), Back after a fall of 20% (30%), Or
  // after 6 days (18 days).
  267: { fund: "tqqq", signal: "brkb", versus: "spy", lookback: 300, level: 15, accelDays: 21, accelPct: -15, volUp: true, backDrop: 20, backDays: 6 },
  // 6 December 2026, the scheduled map run, 38,429 tried in 3 min, the map done: 36.1% (36.6%), 47.0% (92.6%): Signal
  // fund SSO (SPY), Swing over 480 (7), Against its average over 2 (90), Held while out cash (SOXL).
  268: { signal: "sso", volDays: 480, avgDays: 2, park: "cash" },
  // 6 December 2026, the scheduled map run, 15 tried in 1 min, the map done: 15.5% (25.4%), 53.4% (95.1%): Fund held
  // QQQ (TQQQ).
  269: { fund: "qqq" },
};
// Copies not fitted that are named without "test" at the user's word, their settings and cost as copied: #177 and #239,
// the two Short rate copies, and #209, the 6-25 Trend line copy (12 December 2026, on their maps: "remove test from
// this name", "remove test from this", "remove test from this strategy name").
const TEST_721_NAMED = [177], TEST_625_NAMED = [209, 239];
// Every set of test copies: each copy is its original's code under the set's name and number, with its pick when fitted.
// A copy fitted or `named` takes the fitted prefix.
const BARE_COPY_SETS = [
  { name: "7-21", first: TEST_721_FIRST, prefix: TEST_721_PREFIX, fittedPrefix: TEST_721_FITTED_PREFIX, cost: TEST_721_COST, picks: TEST_721_PICKS, named: TEST_721_NAMED, copies: TEST_721_COPIES, years: "2007\u20132021", copiedOn: "4 December 2026" },
  { name: "6-25", first: TEST_625_FIRST, prefix: TEST_625_PREFIX, fittedPrefix: TEST_625_FITTED_PREFIX, cost: TEST_625_COST, picks: TEST_625_PICKS, named: TEST_625_NAMED, copies: TEST_721_COPIES, years: "2006\u20132025", copiedOn: "5 December 2026" },
];
for (const set of BARE_COPY_SETS) {
  set.copies.forEach(([original, rest], k) => {
    const n = set.first + k, pick = set.picks[n];
    if (!CODE[original]) throw new Error(set.name + " test copies: #" + original + " has no code");
    if (CODE[n]) throw new Error(set.name + " test copies: #" + n + " is taken");
    CODE[n] = withDefaults(CODE[original], { name: (pick || set.named.includes(n) ? set.fittedPrefix : set.prefix) + rest, defaults: { ...BARE_COPIED_AT[original], ...pick } });
  });
  if (Object.keys(set.picks).some(n => !(n - set.first >= 0 && n - set.first < set.copies.length))) throw new Error(set.name + " test copies: a pick for a number that is no copy");
  if (set.named.some(n => !(n - set.first >= 0 && n - set.first < set.copies.length) || set.picks[n])) throw new Error(set.name + " test copies: a name without \"test\" for a number that is no copy, or is fitted");
}
// The cost of the ones not fitted, once every entry has its cost setting (withCostAndCash below gives it to the
// entries written without).
const testCopyCost = (code, cost) => withDefaults(code, { defaults: { tradeCost: cost } });

// Each entry's text before it, for the tests: a saved copy older than the cost has this text, and at a cost of 0
// and no interest the entry must trade as it does.
const COST_CASH_BASE = {};
for (const n of Object.keys(CODE)) {
  if (/"?id"?: "tradeCost"/.test(CODE[n]) && /"?id"?: "cashRate"/.test(CODE[n])) continue;   // written as code or as JSON (the SMA and 9sig entries)
  COST_CASH_BASE[n] = CODE[n];
  CODE[n] = withCostAndCash(CODE[n], "#" + n);
}
for (const set of BARE_COPY_SETS) set.copies.forEach((copy, k) => { const n = set.first + k; if (!set.picks[n]) CODE[n] = testCopyCost(CODE[n], set.cost); });

// Browser global + Node export.
if (typeof window !== 'undefined') {
  window.STRATEGY_CODE = CODE;
  // The test copies' library entries and cards (js/strategy-library.js), set by set.
  window.STRATEGY_CODE_COPIES = BARE_COPY_SETS.map(({ name, first, prefix, fittedPrefix, copies, picks, named, cost, years, copiedOn }) => ({ name, first, prefix, fittedPrefix, copies, fitted: Object.keys(picks).map(Number), named, cost, years, copiedOn }));
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CODE;
  // Reachable from tests without becoming a strategy key.
  Object.defineProperty(module.exports, 'upgradeWithdrawalHandling', { value: upgradeWithdrawalHandling });
  Object.defineProperty(module.exports, 'withCostAndCash', { value: withCostAndCash });
  Object.defineProperty(module.exports, 'COST_CASH_BASE', { value: COST_CASH_BASE });
  // Every set of test copies, each with withCost, its unfitted copies' cost on a code; TEST_721 and TEST_625 by name.
  const sets = BARE_COPY_SETS.map(set => ({ ...set, withCost: (code) => testCopyCost(code, set.cost) }));
  Object.defineProperty(module.exports, 'BARE_COPY_SETS', { value: sets });
  Object.defineProperty(module.exports, 'TEST_721', { value: sets.find(set => set.name === "7-21") });
  Object.defineProperty(module.exports, 'TEST_625', { value: sets.find(set => set.name === "6-25") });
  Object.defineProperty(module.exports, 'LATE_WEEK_OVER_BASE', { value: LATE_WEEK_OVER_BASE });
  Object.defineProperty(module.exports, 'MIN_LATE_WEEK_BASE', { value: MIN_LATE_WEEK_BASE });
  Object.defineProperty(module.exports, 'NFCI_VETO_BASE', { value: NFCI_VETO_BASE });
  Object.defineProperty(module.exports, 'BUY_BACK_BASE', { value: BUY_BACK_BASE });
  Object.defineProperty(module.exports, 'OVER_PARK_BASE', { value: OVER_PARK_BASE });
  Object.defineProperty(module.exports, 'NFCI_TURN_BASE', { value: NFCI_TURN_BASE });
  Object.defineProperty(module.exports, 'BUY_BACK_TURN_BASE', { value: BUY_BACK_TURN_BASE });
  Object.defineProperty(module.exports, 'TQQQ_QQQ_TURN_BASE', { value: TQQQ_QQQ_TURN_BASE });
  Object.defineProperty(module.exports, 'upgradeDailyDisplay', { value: upgradeDailyDisplay });
  Object.defineProperty(module.exports, 'upgradeSavedCode', { value: upgradeSavedCode });
  Object.defineProperty(module.exports, 'libraryEntryOf', { value: libraryEntryOf });
  Object.defineProperty(module.exports, 'codeFingerprint', { value: codeFingerprint });
  Object.defineProperty(module.exports, 'SMA_LIBRARY_NUMBERS', { value: SMA_LIBRARY_NUMBERS });
  Object.defineProperty(module.exports, 'NINESIG_LIBRARY_NUMBERS', { value: NINESIG_LIBRARY_NUMBERS });
  Object.defineProperty(module.exports, 'NINESIG_ENGINE_NUMBERS', { value: NINESIG_ENGINE_NUMBERS });
  Object.defineProperty(module.exports, 'BLEND_LIBRARY_NUMBER', { value: BLEND_LIBRARY_NUMBER });
}
