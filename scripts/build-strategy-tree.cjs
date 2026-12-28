/*
 * The numbers of the Strategy tree page (strategy-tree.html, js/strategy-tree.js) -> data/strategy-tree.json
 *
 * The user, 21 December 2026: "merge bare strategies, test between 2010-2025 and see which are the best mergable ...
 * basically I want a tree", "i want actual visual tree to check down to 2x leaves", "let's make this tree as part of
 * the website", "we also want most growth for least parameters", then: "we don't want a mechanical merge, we are
 * also interested mapping after merging. but with these limitations, 2010-2025 period" (a picture of the map's Leave
 * out list: LEFT_OUT below). 22 December 2026, with all boxes of trees five deep priced at four months of fits:
 * "let's limit strategy merge up to 3, not up to 5" (SIZES below; a fourth since 28 December 2026), and of the page's
 * three rules: "in here, I also want most growth per transaction count".
 *
 * Every bare strategy of the library is a main strategy once, with a tree for each rule of RULES: most growth, most
 * growth for the fall, most growth for the fewest settings (settings as the library's complexity counts them: the
 * ones in use), and most growth above TQQQ held for the fewest trades (trades as a log's "Strategy trades only"
 * counts them, in the window).
 *
 * A tree grows from fits (scripts/fit-strategy-tree.cjs: the site's map on a box's strategy). A main strategy that
 * has its fit splits into its best combinations with one block more (any other bare strategy, as a sell block
 * or a buy block, on every day or only in an uptrend or a downtrend), each started at the main strategy's fitted
 * settings with the block at its own start settings. Those have their fits. From there only the best go on: for
 * each rule the best fitted combinations of all the trees split again the same way, from their own fitted
 * settings, down to DEPTH strategies (how many split, and into how many: SIZES). The user, 22 December 2026, with
 * the fits of every box of trees three deep priced at four days: "Another idea I was thinking about was just using
 * two blends instead of three", then "can't we continue then over two blends, but only use successfull ones,
 * similarly to how genetic fit works".
 * The two picks of a split add different strategies and give different results, and no combination stands twice in
 * a tree.
 *
 * The funds left out. A main strategy starts at the settings a fit of it starts from with those funds left out (a
 * setting that holds one at its stand-in: the site's own rule, read from the page by scripts/fit-strategy-tree.cjs
 * --starts), and so does a block when it is added. A box's first numbers are of the settings it starts at; a box
 * with a fit shows the fit's numbers and its link adds the strategy with the fit's settings.
 *
 * Every combination is run as the builder builds it, its blocks in the order they were added: the numbers the site
 * shows when a box's link adds it.
 *
 * Each run answers at two last days: the last day of the window (the ranking) and the last day of the prices (the
 * days after the window: days the ranking did not see).
 *
 *   node scripts/build-strategy-tree.cjs            the trees as far as the fits done allow, then the file (the fits'
 *                                                   script writes the file itself after every fit)
 *   node scripts/build-strategy-tree.cjs --bigger   one combination's bigger ones (the form the first line starts,
 *                                                   one process per processor: about a minute each)
 *
 * What a combination splits into is kept in a folder outside the repo, named by the library's stamp, so it is
 * found once and a changed library starts from nothing.
 */
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { spawn } = require('child_process');
const ROOT = path.dirname(__dirname);
const { CODE, data } = require(path.join(ROOT, 'tests', 'library-harness.cjs'));
const { text, fnText, constText, switchParts } = require(path.join(ROOT, 'tests', 'worker-harness.cjs'));
const { stitchCode, stitchName, stitchSettingId, codeFingerprint, STITCH_ROLES, STITCH_GATES, STITCH_LAST_WORD_PARAM } = CODE;

const OUT = path.join(ROOT, 'data', 'strategy-tree.json');
const WINDOW = ['2010-01-01', '2025-12-31'];   // the Fit window's own years
// The funds no strategy of the tree may hold, as the map's Leave out list has them (the user's picture, 21 December
// 2026): TQQQ, QQQ, SPY, BRK.B and cash are what is left.
const LEFT_OUT = ['qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid'];
const INITIAL = 10000;
// The trees by size (how many strategies a combination holds). split: how many combinations of that size a box one
// strategy smaller splits into. grow: for each rule, how many of the fitted boxes one strategy smaller split, the
// best ones (no number: every one, as each main strategy gets its combinations of two).
// Of two and of three: 5 each since 22 December 2026 (it was 2; the user: "should not there be at least 67 blends or
// less per strategy? why just two branch", then "can we do 5 instead?"). Of four: since 28 December 2026, the user
// with every box three deep fitted: "From third level, let's choose top 5 and find 4th level for them too, but keep
// only 3 options max, instead of 5."
const SIZES = { 2: { split: 5 }, 3: { grow: 12, split: 5 }, 4: { grow: 5, split: 3 } };
const DEPTH = Math.max(...Object.keys(SIZES).map(Number));
// PICKS: how many of a combination's bigger ones are kept for each rule, the best first; a tree takes the first of
// them that it has no like of, as many as the size splits into.
const PICKS = 24;
const FALL_FLOOR = 1;   // percent: a combination nearly always in cash falls by almost nothing, and its growth for the fall has no bound
// trades: with all the growth counted for each trade, TQQQ bought once and held (one trade, 40% a year for it) was the
// best box of all 68 trees (22 December 2026). So it is the growth above TQQQ held (HELD_CAGR) for each trade, and a
// combination that makes no more than TQQQ held ranks by how far under it is.
const RULES = { growth: (s) => s.cagr, ratio: (s) => s.cagr / Math.max(s.dd, FALL_FLOOR), settings: (s) => s.cagr / Math.max(s.settings, 1),
  trades: (s) => { const over = s.cagr - HELD_CAGR; return over > 0 ? over / Math.max(s.trades, 1) : over; } };
// The rule the page opens on, and the one whose list the fits follow, a main strategy at a time (the user, 22
// December 2026, of the page's four rules: "only this one makes sense to me"; "can we have strategy by strategy, so
// it's clear progress").
const FIRST = 'ratio';
const ROLES = STITCH_ROLES.map(role => role.value), GATES = STITCH_GATES.map(gate => gate.value);
const SAME = 1e-9;      // two runs whose last values are this close are one run: the block never took over
// The builder's names for a block's kind among a combination's settings (js/strategy-library-code.js).
const { STITCH_ROLE_OFF, stitchRoleId } = (() => { const src = text('strategy-library-code.js'); return new Function([constText(src, 'STITCH_ROLE_OFF'), constText(src, 'stitchRoleId')].join('\n') + '\nreturn { STITCH_ROLE_OFF, stitchRoleId };')(); })();

// The bare strategies on the catalog, from the cards themselves (js/strategy-library.js up to the line that hides).
const bare = (() => {
  const cards = text('strategy-library.js'), mark = cards.indexOf('STRATEGY_LIBRARY.forEach(e => { if (HIDDEN_NAME_PREFIXES');
  if (mark < 0) throw new Error('build-strategy-tree: js/strategy-library.js no longer hides its entries where this script reads the cards');
  const ctx = vm.createContext({ window: { STRATEGY_CODE: CODE, STRATEGY_CODE_COPIES: [] } });
  vm.runInContext(cards.slice(0, cards.indexOf('\n', mark)) + '\n;this.cards = STRATEGY_LIBRARY;', ctx);
  return ctx.cards.filter(card => !card.hidden && CODE[card.n] && /^Bare\b/.test(card.name)).map(card => ({ n: card.n, name: card.name }));
})();
// Every bare strategy in one combined code: the first the main strategy, each other a block of the kind `role`.
const allParts = (m, role = ROLES[0]) => [bare[m], ...bare.filter((_, k) => k !== m).map(other => ({ ...other, role, gate: GATES[0] }))];
// The same as a way through a tree (the form codeOf reads): the first strategy, then every other as a block.
const everyWay = () => bare.map((_, s) => (s ? { s, role: ROLES[0], gate: GATES[0] } : { s }));
// The library the numbers are of: every bare strategy's code and the builder's, in one stamp. The page makes the same
// stamp from the files it loaded (libraryStamp in js/strategy-tree.js) and says so when they differ.
const STAMP = codeFingerprint(stitchCode(allParts(0), stitchName([bare[0].name])));
// What is kept outside the repo. WORK: of this library, these funds left out and these years (the start settings,
// the last day, and what each combination splits into: GROWN). FITS: the fits of every library there has been.
// A fit is of one box's own strategy (fitFile), so it holds while that strategy does, whatever else the library
// changes: a bare strategy's default changes often, and the fits take weeks.
const named = (parts) => codeFingerprint(JSON.stringify(parts)).replace(/\W/g, '-');
const KEPT = path.join(os.homedir(), '.cache', 'tqqq-strategy-tree');
const WORK = path.join(KEPT, named([STAMP, LEFT_OUT, WINDOW, INITIAL]));
const STARTS = path.join(WORK, 'starts.json'), GROWN = path.join(WORK, 'grown'), FITS = path.join(KEPT, 'fits');
// Each strategy's settings where a fit of it starts with the funds left out: [{ id: value }] in `bare`'s order, only
// the settings that differ from the strategy's own. Read from the page (scripts/fit-strategy-tree.cjs --starts),
// here at the first use: that step itself reads this file before there are any.
let startsKept = null;
const starts = () => {
  if (startsKept) return startsKept;
  if (!fs.existsSync(STARTS)) throw new Error(`build-strategy-tree: no start settings for this library and these funds (${STARTS}). First: node scripts/fit-strategy-tree.cjs --starts`);
  const kept = JSON.parse(fs.readFileSync(STARTS, 'utf8'));
  if (kept.length !== bare.length) throw new Error(`build-strategy-tree: ${STARTS} holds ${kept.length} strategies, the catalog ${bare.length}`);
  return (startsKept = kept);
};

// The last day of the numbers is the last day there was when the trees were begun, kept with them: the fits go on
// for days while new days come in, and every box of the file must end on one day.
const LAST_DAY = path.join(WORK, 'last-day.txt');
// The run is a fit's own. The site's map on these years puts the money in at the close before them (the end of the
// quarter before the first: fitPeriodDates in js/saved-configs.js) and counts the years from that close to the last
// (fitChartSpan), so a box says what the map says of the same combination. Measured 22 December 2026 on a box of 5:
// with the money in at the first close of the years the map's 128.62% a year was 129.57% here; so, 128.62% to 11 places.
const { dates } = data, START = dates.findIndex(d => d >= WINDOW[0]) - 1, END = dates.findIndex(d => d > WINDOW[1]) - 1;
if (START < 0) throw new Error(`build-strategy-tree: the prices have no close before ${WINDOW[0]}`);
const LAST = fs.existsSync(LAST_DAY) ? dates.indexOf(fs.readFileSync(LAST_DAY, 'utf8').trim()) : dates.length - 1;
if (LAST < END) throw new Error(`build-strategy-tree: ${LAST_DAY} names no day of the prices after ${WINDOW[1]}`);
const YEARS = (new Date(dates[END]) - new Date(dates[START])) / (365.25 * 86400000);
const cagrOf = (grown) => (Math.pow(grown, 1 / YEARS) - 1) * 100;
const HELD_CAGR = cagrOf(data.tqqq[END] / data.tqqq[START]);   // TQQQ held through the window

// A top-level const of the site's code that runs over several lines.
const longConst = (src, name) => { const from = src.indexOf(`\nconst ${name} = `), to = src.indexOf(';\n', from); if (from < 0 || to < 0) throw new Error('build-strategy-tree: the site has no const ' + name); return src.slice(from + 1, to + 1); };
// Is a row of a strategy's log a trade of its own? The site's rule, run here (customRowTraded in js/chart.js: what a
// log's "Strategy trades only" keeps and counts).
const rowTraded = (() => { const chart = text('chart.js'); return new Function([longConst(chart, 'CUSTOM_EVENT_STYLE'), fnText(chart, 'customActionKind'), fnText(text('utils.js'), 'logHoldsFund'), fnText(chart, 'customRowTraded')].join('\n') + '\nreturn customRowTraded;')(); })();

// A code strategy's settings in use, as the library's complexity counts them (customComplexity in js/saved-configs.js,
// the site's own functions, run here; of d3 they use the sum alone).
const settingsInUse = (() => {
  const saved = text('saved-configs.js');
  const customComplexity = new Function('d3', [switchParts(), fnText(saved, 'coerceCustomVal'), fnText(saved, 'customParamValue'), fnText(saved, 'fitShownWith'), constText(saved, 'fitInUse'),
    longConst(saved, 'customSettingSpace'), fnText(saved, 'strategyComplexity'), fnText(saved, 'customSettingsInUse'), constText(saved, 'customComplexity')].join('\n') + '\nreturn customComplexity;')({ sum: (list, of) => list.reduce((total, x) => total + of(x), 0) });
  return (code, params) => customComplexity(new Function('"use strict"; return (' + code + '\n);')().params, { params }).settings;
})();

// The site's own worker for a custom strategy (customWorkerMain in js/saved-configs.js), run here.
const newWorker = () => {
  const saved = text('saved-configs.js'), metrics = text('metrics.js'), analytics = text('analytics.js');
  const sent = [], self = { postMessage: (m) => sent.push(m) };
  new Function('self', [fnText(metrics, 'computeDailyMaxDrawdownMulti'), constText(metrics, 'DD_ASSET_KEYS'), fnText(metrics, 'buildCustomDDControls'),
    fnText(analytics, 'computeMaxDrawdown'), fnText(saved, 'runEndHoldings'), switchParts()].join('\n') + '\n(' + fnText(saved, 'customWorkerMain') + ')()')(self);
  self.onmessage({ data: { type: 'data', data } });
  const globals = { initial: INITIAL, monthly: 0, annualRaise: 0, contributions: {}, startIdx: START, entryDate: dates[START], endIdx: LAST, exitDate: dates[LAST], scoreEnds: [END, LAST] };
  const ask = (code, rawParams, answer) => {
    self.onmessage({ data: { type: 'run', reqId: 1, code, globals, rawParams, ...answer } });
    const got = sent.pop();
    if (got.error) throw new Error(got.error);
    return got;
  };
  // What a run answers: yearly growth and worst fall in the window (percent), and the growth after it.
  const run = (code, rawParams) => {
    const [final, dd, later] = ask(code, rawParams, { answer: 'score' }).ends;
    if (!(final > 0) || !(later > 0) || !(dd >= 0)) return null;
    return { final, cagr: cagrOf(final / INITIAL), dd: dd * 100, after: (later / final - 1) * 100 };
  };
  // Its trades in the window. A run for a score writes no words, so this is a run of its own, with its whole log.
  run.trades = (code, rawParams) => ask(code, rawParams).log.filter(row => String(row.date) <= dates[END] && rowTraded(row)).length;
  return run;
};

// A box's strategy as the site has it when the box's link adds it. `way`: the strategies from the main one to the
// box's own, by their place in `bare`, a block with its kind and days ({ s, role, gate }).
// Its code: the library's own for a main strategy alone, else built as the builder builds it, its own strategies
// alone, in the order they were added.
const partsOf = (way) => way.map((box, place) => (place ? { ...bare[box.s], role: box.role, gate: box.gate } : bare[box.s]));
const nameOf = (way) => (way.length === 1 ? bare[way[0].s].name : stitchName(way.map(box => bare[box.s].name)));
const codes = new Map();
const codeOf = (way) => {
  const key = way.map(box => [box.s, box.role, box.gate].join(',')).join('|');
  if (!codes.has(key)) codes.set(key, way.length === 1 ? CODE[bare[way[0].s].n] : stitchCode(partsOf(way), nameOf(way)));
  return codes.get(key);
};
// A strategy's start settings as a combination of `size` strategies names them, the strategy at `place`.
const ownStart = (s, place, size) => Object.fromEntries(Object.entries(starts()[s]).map(([id, value]) => [size === 1 ? id : stitchSettingId(place, id), value]));
// Strategies at their start settings, no fit before: a main strategy alone (and the combined one of --starts).
const startParams = (way, last) => Object.assign({}, ...way.map((box, place) => ownStart(box.s, place, way.length)), last ? { [STITCH_LAST_WORD_PARAM.id]: last } : {});
// Where a combination one block bigger starts: the settings its parent has now (`params`: its fit's), the added
// strategy's start settings, and the kind of block that wins a day both kinds would take, where it was found with
// one. (paramsOf in js/strategy-tree.js is the page's own.)
const grownStart = (way, params, add, last) => Object.assign({}, way.length === 1 ? Object.fromEntries(Object.entries(params).map(([id, value]) => [stitchSettingId(0, id), value])) : params,
  ownStart(add.s, way.length, way.length + 1), last ? { [STITCH_LAST_WORD_PARAM.id]: last } : {});
// Its numbers at given settings: the run's, the settings in use and the trades.
function numbersOf(way, params, run = newWorker()) {
  const code = codeOf(way), got = run(code, params);
  return got && { cagr: got.cagr, dd: got.dd, after: got.after, settings: settingsInUse(code, params), trades: run.trades(code, params) };
}
// A box's name among the files kept: its strategies in the order added. A fit's: the kind that wins too, then a
// stamp of all the fit is of (the strategy's code, where the fit starts, the funds left out, the years, the money).
const inFiles = (way) => way.map((box, place) => (place ? `${bare[box.s].n}-${box.role}-${box.gate}` : bare[box.s].n)).join('_');
const fitFiles = new Map();   // a stamp reads the whole code: made once for a box (the fits' script asks for every box after every fit)
const fitFile = (way, last, start) => {
  const key = JSON.stringify([way, last, start]);
  if (!fitFiles.has(key)) fitFiles.set(key, path.join(FITS, inFiles(way) + (last ? '_last-' + last : '') + '.' + named([codeOf(way), start, LEFT_OUT, WINDOW, INITIAL]) + '.json'));
  return fitFiles.get(key);
};
const rulesText = Object.entries(RULES).map(([id, rule]) => id + rule);
const grownFile = (way, params) => path.join(GROWN, inFiles(way) + '.' + named([way, params, rulesText, PICKS, FALL_FLOOR, dates[START], dates[LAST]]) + '.json');

// Every combination one block bigger than `way` at the settings `params`: for each rule its PICKS best, the best
// first, each with its numbers where it starts.
function biggerOf(way, params) {
  const run = newWorker(), kindAt = (place) => params[stitchRoleId(place)] ?? way[place].role;
  const kinds = new Set(way.slice(1).map((_, k) => kindAt(k + 1))), used = new Set(way.map(box => box.s)), found = [];
  for (let s = 0; s < bare.length; s++) {
    if (used.has(s)) continue;
    // The parent as a combination with this strategy runs it: the added block turned off.
    const off = { s, role: ROLES[0], gate: GATES[0] }, parent = run(codeOf(way.concat([off])), { ...grownStart(way, params, off, null), [stitchRoleId(way.length)]: STITCH_ROLE_OFF });
    if (!parent) throw new Error(`build-strategy-tree: ${nameOf(way)} gives no result with ${bare[s].name} beside it turned off`);
    for (const role of ROLES) for (const gate of GATES) {
      const add = { s, role, gate }, code = codeOf(way.concat([add]));
      // `last`: the kind of block that wins a day both kinds would take, tried both ways where it has both kinds.
      for (const last of ROLES.every(kind => kind === role || kinds.has(kind)) ? ROLES : [null]) {
        const start = grownStart(way, params, add, last), got = run(code, start);
        if (!got || Math.abs(got.final / parent.final - 1) < SAME) continue;
        const one = { ...add, ...(last ? { last } : {}), cagr: got.cagr, dd: got.dd, after: got.after };
        // The settings in use and the trades (a run with its whole log): counted when a rule reads them.
        let settings, trades;
        Object.defineProperty(one, 'settings', { enumerable: true, get: () => (settings ??= settingsInUse(code, start)) });
        Object.defineProperty(one, 'trades', { enumerable: true, get: () => (trades ??= run.trades(code, start)) });
        found.push(one);
      }
    }
  }
  return Object.fromEntries(Object.keys(RULES).map(rule => [rule, found.slice().sort((a, b) => RULES[rule](b) - RULES[rule](a)).slice(0, PICKS).map(one => ({ ...one }))]));
}

// Each main strategy's numbers at its start settings, kept: [{ cagr, dd, after, settings, trades }] in `bare`'s order.
function mainsNow() {
  const file = path.join(WORK, 'mains-' + named([starts(), dates[START], dates[LAST]]) + '.json');
  if (!fs.existsSync(file)) {
    const run = newWorker();
    fs.writeFileSync(file, JSON.stringify(bare.map((strategy, m) => {
      const got = numbersOf([{ s: m }], startParams([{ s: m }], null), run);
      if (!got) throw new Error(`build-strategy-tree: ${strategy.name} gives no result at its start settings`);
      return got;
    })));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// The trees as the fits done allow them: { trees: { rule: [box] }, missing: [the combinations that could split and
// have not been split yet] }. A box: its way, where it starts, its numbers there, its fit's file and the fit when it
// has one, its children.
function treesNow() {
  const mains = mainsNow(), fitAt = new Map(), trees = {}, missing = new Map();
  const fitOf = (file) => { if (!fitAt.has(file)) fitAt.set(file, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null); return fitAt.get(file); };
  const boxOf = (way, last, start, numbers) => { const file = fitFile(way, last, start); return { way, last, start, cagr: numbers.cagr, dd: numbers.dd, after: numbers.after, settings: numbers.settings, trades: numbers.trades, file, fit: fitOf(file), children: [] }; };
  const keyOf = (way, last) => way.slice(1).map(box => box.s + box.role + box.gate).sort().join('|') + '/' + (last || ''), resultOf = (numbers) => numbers.cagr.toFixed(6) + '|' + numbers.dd.toFixed(6);
  for (const rule of Object.keys(RULES)) {
    const score = (box) => RULES[rule](nowOf(box));
    trees[rule] = bare.map((_, m) => boxOf([{ s: m }], null, startParams([{ s: m }], null), mains[m]));
    // What a tree holds: no combination twice, no result twice (twin strategies as a block would show one combination under two names).
    const held = new Map(trees[rule].map(tree => [tree, { keys: new Set(), results: new Set() }]));
    let level = trees[rule].map(tree => ({ box: tree, tree })), whole = true;   // whole: every box of this size there will be is in `level`
    for (let size = 2; size <= DEPTH && level.length; size++) {
      const sized = SIZES[size], fitted = level.filter(at => at.box.fit);
      whole = whole && fitted.length === level.length;
      // Who splits: every main strategy that has its fit; from combinations on, the rule's sized.grow best with different
      // results (two strategies combined from either side are often one result), once all of that size have their fit.
      const best = () => { const seen = new Set(), out = []; for (const at of level.slice().sort((a, b) => score(b.box) - score(a.box))) { const result = resultOf(nowOf(at.box)); if (out.length < sized.grow && !seen.has(result)) { seen.add(result); out.push(at); } } return out; };
      const parents = !sized.grow ? fitted : whole ? best() : [], next = [];
      for (const at of parents) {
        const params = paramsNow(at.box), file = grownFile(at.box.way, params);
        if (!fs.existsSync(file)) { missing.set(file, { way: at.box.way, params, file }); whole = false; continue; }
        const picks = JSON.parse(fs.readFileSync(file, 'utf8'))[rule], taken = [], has = held.get(at.tree);
        for (const pick of picks) {
          if (taken.length === sized.split) break;
          const way = at.box.way.concat([{ s: pick.s, role: pick.role, gate: pick.gate }]), key = keyOf(way, pick.last), result = resultOf(pick);
          if (has.keys.has(key) || has.results.has(result) || taken.some(other => other.s === pick.s)) continue;
          taken.push(pick); has.keys.add(key); has.results.add(result);
          const child = boxOf(way, pick.last || null, grownStart(at.box.way, params, pick, pick.last), pick);
          at.box.children.push(child); next.push({ box: child, tree: at.tree });
        }
        if (taken.length < sized.split && picks.length === PICKS) throw new Error(`build-strategy-tree: the ${PICKS} best kept for ${nameOf(at.box.way)} (${rule}) do not give its tree ${sized.split} new ones`);
      }
      level = next;
    }
  }
  return { trees, missing: [...missing.values()] };
}
// What a box stands for now: its fit's numbers and settings, else the ones it starts at.
const nowOf = (box) => (box.fit && box.fit.best) || box;
const paramsNow = (box) => (box.fit && box.fit.best ? box.fit.best.params : box.start);
// A tree's best box by a rule: its best combination by what each stands for now (a tree with no combination yet:
// its main strategy). `fitted`: among the boxes that have had their fit, the only ones the page shows; that score
// ranks the page's list. Without it a box still to fit counts with the numbers it starts at: that score sets the
// order of the fits.
const isFitted = (box) => !!(box.fit && box.fit.best);
const bestOf = (rule, tree, fitted) => { const every = (box) => [box].concat(box.children.filter(child => !fitted || isFitted(child)).flatMap(every)), all = every(tree); return (all.length > 1 ? all.slice(1) : all).reduce((a, b) => (RULES[rule](nowOf(b)) > RULES[rule](nowOf(a)) ? b : a)); };
const scoreOf = (rule, tree, fitted) => RULES[rule](nowOf(bestOf(rule, tree, fitted)));

// The combinations that can split, each in a process of its own, as many at a time as the machine has processors to spare.
function split(jobs) {
  fs.mkdirSync(GROWN, { recursive: true });
  const left = jobs.slice(), atOnce = Math.max(1, os.availableParallelism() - 2);
  console.log(`${jobs.length} to split, ${atOnce} at a time; kept in ${GROWN}`);
  return new Promise((resolve, reject) => {
    let running = 0, failed = false;
    const next = () => {
      if (failed) return;
      if (!left.length) { if (!running) resolve(); return; }
      const job = left.shift(); running++;
      spawn(process.execPath, [__filename, '--bigger', JSON.stringify(job)], { stdio: 'inherit' }).on('exit', (exitCode) => {
        running--;
        if (exitCode) { failed = true; reject(new Error(`build-strategy-tree: the split of ${nameOf(job.way)} stopped with code ${exitCode}`)); return; }
        next();
      });
    };
    for (let k = 0; k < atOnce; k++) next();
  });
}
// The trees grown as far as the fits done allow.
async function grow() {
  if (!fs.existsSync(LAST_DAY)) fs.writeFileSync(LAST_DAY, dates[LAST]);
  for (;;) {
    const made = treesNow();
    if (!made.missing.length) return made.trees;
    await split(made.missing);
  }
}

// The file the page reads: for each rule the trees with the best combination first, that box marked (a tree with no
// combination yet: its main strategy). A box with a fit holds it beside its first numbers, and stands for the fit's
// from then on.
function assemble(trees) {
  const round = (v) => +v.toFixed(2);
  // A box that stands in the trees of several rules is one box, and its fit one fit.
  const counted = new Set(), fitted = new Set();
  const count = (box) => { counted.add(box.file); if (isFitted(box)) fitted.add(box.file); box.children.forEach(count); };
  Object.values(trees).forEach(list => list.forEach(count));
  let run = null;
  // The file holds the boxes that have had their fit and no other (the user, 2026-12-22, of a list of every
  // strategy, most with the numbers from before a fit: "why does it show unready ones").
  const shown = (box, best) => {
    const fit = box.fit, own = box.way[box.way.length - 1];
    // A fit kept from before the last day moved: its settings run again to this file's last day, and kept so.
    if (fit.lastDay !== dates[LAST]) {
      const got = numbersOf(box.way, fit.best.params, run || (run = newWorker()));
      if (!got) throw new Error(`build-strategy-tree: the fit kept in ${box.file} no longer runs`);
      Object.assign(fit.best, got); fit.lastDay = dates[LAST];
      fs.writeFileSync(box.file, JSON.stringify(fit));
    }
    const out = { s: own.s, ...(own.role ? { role: own.role, gate: own.gate } : {}), ...(box.last ? { last: box.last } : {}), cagr: round(box.cagr), dd: round(box.dd), after: round(box.after), settings: box.settings, trades: box.trades };
    out.fit = { cagr: round(fit.best.cagr), dd: round(fit.best.dd), after: round(fit.best.after), settings: fit.best.settings, trades: fit.best.trades, params: fit.best.params, stop: fit.stop };
    if (box === best) out.best = true;
    const children = box.children.filter(isFitted);
    if (children.length) out.children = children.map(child => shown(child, best));
    return out;
  };
  const rules = Object.keys(RULES).map(rule => ({ id: rule, trees: trees[rule].filter(isFitted).map(tree => {
    const top = shown(tree, bestOf(rule, tree, true));
    top.score = +scoreOf(rule, tree, true).toFixed(4);   // what the page's list is ranked by, and the length of a row's bar
    // On the page's list once the strategy and each of its first combinations have had their fit.
    if (tree.children.length && tree.children.every(isFitted)) top.ready = true;
    return top;
  }).sort((a, b) => b.score - a.score) }));
  const held = data.tqqq, peakFall = (from, to) => { let peak = 0, worst = 0; for (let i = from; i <= to; i++) { peak = Math.max(peak, held[i]); worst = Math.max(worst, 1 - held[i] / peak); } return worst * 100; };
  const file = {
    made: new Date().toISOString().slice(0, 10), entry: dates[START], from: dates[START + 1], to: dates[END], last: dates[LAST], initial: INITIAL, library: STAMP, leftOut: LEFT_OUT, first: FIRST,
    tqqq: { cagr: round(HELD_CAGR), dd: round(peakFall(START, END)), after: round((held[LAST] / held[END] - 1) * 100) },
    strategies: bare, rules,
  };
  // Written beside the fits and moved in whole: the fits' script writes it after every fit, and a page that reads
  // it then must not find half a file.
  const part = path.join(KEPT, path.basename(OUT) + '.part');
  fs.writeFileSync(part, JSON.stringify(file));
  fs.renameSync(part, OUT);
  console.log(`${OUT}: ${Math.round(fs.statSync(OUT).size / 1024)} KB, ${fitted.size} of ${counted.size} boxes with a fit`);
}

// Run as a program it makes the file; read by the fits' script and by a test (tests/strategy-tree.cjs) it gives what
// the file is made with.
const at = process.argv.indexOf('--bigger');
if (require.main !== module) module.exports = { ROOT, OUT, STAMP, WORK, STARTS, FITS, WINDOW, LEFT_OUT, RULES, FIRST, DEPTH, SIZES, scoreOf, lastDay: dates[LAST], bare, everyWay, nameOf, codeOf, numbersOf, newWorker, treesNow, grow, assemble };
else if (at > 0) {
  const job = JSON.parse(process.argv[at + 1]), t0 = Date.now();
  fs.writeFileSync(job.file + '.part', JSON.stringify(biggerOf(job.way, job.params)));
  fs.renameSync(job.file + '.part', job.file);
  console.log(`${nameOf(job.way)}: split in ${Math.round((Date.now() - t0) / 1000)} s`);
} else grow().then(assemble);
