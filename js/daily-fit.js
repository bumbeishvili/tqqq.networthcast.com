// A fit made again every day, in the Fit window (js/settings-map.js): its second run, "Fit every day".
// The user (2026-12-14): "It will be kind of grid, that will be run between each year (I'll choose start
// year), till current ... Then the grid should start for chosen year days run, till that year end (or
// current if there is no time). So I'll choose start year, and end year", "this menu should sit inside fit
// modal, also let's not automatically start fit run, instead have a run menu".
//
// The head's two years say what is run. A row for each start year, from the first year to the last (the
// user, the same day, of a grid of 2010 to 2021 whose rows ended at 2020: "I also want 2021 to be in here,
// so same year fit also goes in"), but for the years unticked over the strip (the user, 2026-12-15: "can I
// choose which years I want to run, like toggle them, I might want 2010, 2022, nd 2025 only"). A column for
// each trading day of the last year. A cell: the settings
// are fitted from the row's start year to the close before that day, by the map's own search (mapFill,
// with the window's choices: goal, shape, frozen settings, funds left out, money), and the cell shows the
// fund those settings hold that day. The last year's own row is fitted on that year's days so far: a few
// days at its start, and none on its first day, where the settings stay as they are. Under the fund a cell
// says what its row made since the year's first day: each day's gain with that day's settings, a change
// of settings paying the trading cost on the money it moves between funds. One row more keeps the settings
// as they are, and one holds TQQQ (the user, 2026-12-14: "in each cell, show the compounded percentage
// change", "Show actual ticker name inside every cell", "Also show BH TQQQ as one of the row").
//
// One run for many days. A search asks for the same sets day after day, and a run to a later day holds
// the run to an earlier one. So a row's days share their runs a month at a time (a block): a set is run once, to the block's
// last day, and the worker answers for every day of the block from that one run (p.scoreEnds, scoresAtEnds
// in js/saved-configs.js). A day's search is then made again from its start, its draws tied to their place
// (map.placed), and finds most of its runs kept. Not every strategy's runs can be shared: one whose own run
// ends another way than a longer run passes that day gives other numbers. Before a block shares a run, a
// few sets are run both ways on its days (dailyFitProbe), and after each day the best set, the settings as
// they are and a few more are run again the day's own way (dailyFitDay). One number off, and every day
// is run on its own from the start, which the window says.
// A long run is read two ways (scoresAtEnds). As it is, a strategy that returns its holdings answers only
// the days it wrote a row on: 10-25 - SOXL, TQQQ, QQQ writes one on a trade and at a month's end, so a day's
// fit ran most of its sets again. Told to write a row every day (scoreEveryDay) it answers every day. A block
// reads its runs that way when the probe finds it right and worth it; one number off that way, and the fits
// made that way are made again from runs read as they are (dailyShareLess).
//
// What is made is kept while the page lives (_dailyRows), by all it stands on, so a run that was stopped
// goes on, and a year added keeps the other rows. Nothing is stored and nothing rides in a share link.
const DAILY_YOURS = 'Your settings';
const DAILY_CASH = 'cash';
const DAILY_HOLD_FUND = 'tqqq';      // the last row holds it (MAP_HOLD_LABEL), as the map's yellow point does
const DAILY_COST_ID = 'tradeCost';   // the library's setting for what a buy or a sell costs, in percent of the amount
const DAILY_OWN = 'own';             // a shared run's answer for a day: ask the day's own run
const DAILY_PROBE_SETS = 6;          // sets drawn at random and run both ways, beside the settings as they are, before a block shares a run
const DAILY_CHECKS = [1 / 3, 1 / 2, 1];   // the places along a day's dots of the ones run again the day's own way, beside the best and the settings as they are
const DAILY_KEEP_DAYS = 3;           // a shared run that no day asked for in this many days is let go
const DAILY_ROWS_KEPT = 60;          // rows kept for the page, the last used last
const DAILY_TIP_CHANGES = 4;         // changed settings a cell's tip lists before "and N more"
const DAILY_PACE_FROM = 2;           // fits made in this run before the time left is said
const DAILY_PCT_WHOLE_FROM = 10;     // a cell's percentage is written whole from here, with a decimal under it
const DAILY_RAMP_STEPS = 6;          // colours along each side of the legend's ramp, from no change to the extreme
const DAILY_RUN_TIP = [
  'A row is a start year. A column is a day of the last year.',
  'For each day the settings are fitted from the row\'s start year to the close before it. It is the same search as Fit.',
  'A cell shows the fund those settings hold that day, and what the row made since the year\'s first day.',
  'Color by day\'s change: the cell shows what the held fund made that day.',
  'A change of settings pays the trading cost on the money it moves.',
  'Untick a start year over the strip to leave its row out.',
  'Stop keeps what is made. Run goes on from there.',
].join('\n');
const DAILY_OFF = {
  panel: 'The built-in panels run on the page. Fit every day needs a code strategy.',
  day: 'It runs on whole years. Take the exact day off first.',
  money: 'This strategy adds its own money, so a day\'s gain cannot be told from its deposits.',
  years: 'The last year is before the first. The last year\'s days are the ones run.',
};

// ---- What is run ----
// The plan from the head's years as they read (an end that follows the chart: the chart's year):
// { first, last, years: the start years from the first to the last, rows: those of them that are ticked (none is
// a plan too: the rows that need no fit still show), days: the last year's trading days that have a close before
// them, money }, or { off: why not }.
function dailyFitPlan(map) {
  const choices = fitChoices();
  if (fitIsPanel(map.key)) return { off: DAILY_OFF.panel };
  if (map.stop || map.frozen) return { off: map.stop || MAP_FROZEN_TEXT };
  if (FIT_YEAR_ENDS.some(end => fitDayOf(choices, end))) return { off: DAILY_OFF.day };
  const money = fitMoneyOf(choices, map.key);
  if (!money) return { off: DAILY_OFF.money };
  const chart = fitChartPeriod(), firstYear = fitYearList()[0];
  const [first, last] = [chart.entryIdx, chart.exitIdx].map((chartIdx, i) => (choices[FIT_YEAR_ENDS[i].id] ? Math.max(+choices[FIT_YEAR_ENDS[i].id], firstYear) : fitYearOfQuarter(chartIdx)));
  if (last < first) return { off: DAILY_OFF.years };
  const { dates } = buildCustomData(), days = d3.range(1, dates.length).filter(i => +dates[i].slice(0, 4) === last).map(i => dates[i]);
  if (!days.length) return { off: `The prices have no day of ${last}.` };
  const years = d3.range(first, last + 1), out = dailyYearsOut(choices);
  return { first, last, years, rows: years.filter(year => !out.has(year)), days, money };
}
// The start years left out, as they are kept ("2011,2012"): a year that comes into the head's years later is run.
const dailyYearsOut = (choices) => new Set(String(choices.yearsOut || '').split(',').filter(Boolean).map(Number));
// Years ticked or unticked over the strip: kept, and the window worked out again as after any change in it
// (redoMap): what was running goes on with the rows ticked now, and what is made for a row is kept.
function setDailyYears(map, years, ticked) {
  const choices = fitChoices(), was = Array.from(dailyYearsOut(choices));
  const out = ticked ? was.filter(year => !years.includes(year)) : [...new Set(was.concat(years))];
  keepFitChoices(Object.assign(choices, { yearsOut: out.sort(d3.ascending).join(',') }));
  redoMap(map);
}
// The start years that are run, in words: 'start years 2010 to 2026', 'start years 2010, 2022, 2025',
// 'start year 2022', 'no start year'.
function dailyYearsText(plan) {
  const { rows } = plan, n = rows.length;
  return !n ? 'no start year' : n === 1 ? `start year ${rows[0]}` : `start years ${rows[n - 1] - rows[0] === n - 1 ? `${rows[0]} to ${rows[n - 1]}` : rows.join(', ')}`;
}
// All a grid's cells stand on, a row's start year aside: the strategy's code and settings, which of them are
// free, the funds left out, the search's choices, the money, and the year whose days are run.
function dailyFitStamp(map, plan) {
  const { job } = map, cfg = savedConfigs.find(c => c.id === map.key);
  return JSON.stringify([map.key, cfg.code, job.cur, job.space.map(s => s.id), job.out, fitPlanOf(fitChoices()), plan.money.initial, plan.money.monthly, plan.last]);
}
// The cells kept for the page, by a row's stamp: Map(day -> cell). A cell: { date, values (the settings held
// that day), best (they are the day's best set; false: no set could be the best and the settings stayed as they
// are; null: nothing was fitted, in the row that keeps the settings and on a day with no day to fit on), cagr,
// dd, tried (of the day's fit), gain (the day's, as a ratio), held
// and after ({ fund: share of the money } at the close before and at the day's close; null where the run does
// not say), live (made while its close was the latest one), everyDay (its fit read its shared runs off rows
// written every day) }.
const _dailyRows = new Map();
function dailyKeptCells(stamp) {
  const cells = _dailyRows.get(stamp) || new Map();
  _dailyRows.delete(stamp);
  _dailyRows.set(stamp, cells);
  return cells;
}
// The window's daily fits for its choices as they are now (setMapJob calls it with every new job):
// map.daily = { plan, stamp, rows: [{ id, label, year, apart, cells }], yours (the row that keeps the settings
// as they are, run from the first year), error, unshared (what was seen, once the runs cannot be shared),
// everyDayOff (what was seen, once a run that writes a row every day gave a day another number than its own run),
// run (while it runs), version (it grows with every cell) }.
function setDailyFit(map) {
  const plan = dailyFitPlan(map), state = map.daily = { plan, stamp: '', rows: [], yours: null, error: null, unshared: null, everyDayOff: null, run: null, version: 0 };
  if (plan.off) return;
  const stamp = state.stamp = dailyFitStamp(map, plan);
  const row = (id, label, year, apart) => ({ id: String(id), label, year, apart, cells: dailyKeptCells(stamp + '|' + id) });
  state.rows = plan.rows.map(year => row(year, String(year), year, false));
  state.yours = row('yours-' + plan.first, DAILY_YOURS, plan.first, true);
  while (_dailyRows.size > Math.max(DAILY_ROWS_KEPT, state.rows.length + 1)) _dailyRows.delete(_dailyRows.keys().next().value);
}
const dailyFitRunning = (map) => !!(map.daily && map.daily.run);
const dailyTotal = (state) => state.rows.length * state.plan.days.length;
const dailyDone = (state) => d3.sum(state.rows, row => state.plan.days.filter(date => row.cells.has(date)).length);

// ---- The run ----
// It goes until every cell is made, an error, or Stop. Stop closes the workers, so a search under way ends at
// once; what was made stays.
function startDailyFit(map) {
  const state = map.daily;
  if (!state || state.plan.off || state.run) return;
  const run = state.run = { stopped: false, pool: null, dayMap: null, ended: null, made: 0, started: performance.now() };
  state.error = null;
  const ticker = setInterval(() => { if (_map === map) showMap(); }, MAP_REDRAW_MS);
  run.ended = dailyFitWork(map, state, run)
    .catch((e) => { console.error('Fit every day: the run stopped on an error', e); state.error = e && e.message ? e.message : String(e); })
    .then(() => {
      clearInterval(ticker);
      if (run.pool) run.pool.close();
      state.run = null;
      state.version++;
      if (_map === map) showMap();
    });
  if (_map === map) showMap();
}
// Stops the run and waits for it to wind down. Nothing to do with none running.
function stopDailyFit(map) {
  const run = map.daily && map.daily.run;
  if (!run) return Promise.resolve();
  run.stopped = true;
  if (run.dayMap) stopMapWork(run.dayMap);
  if (run.pool) run.pool.close();
  return run.ended;
}
// A long loop on the page lets the window breathe every FIT_YIELD_MS.
function dailyBreath(ctx) {
  if (performance.now() - ctx.breath < FIT_YIELD_MS) return null;
  return new Promise(resolve => setTimeout(() => { ctx.breath = performance.now(); resolve(); }, 0));
}
async function dailyFitWork(map, state, run) {
  const cfg = savedConfigs.find(c => c.id === map.key), data = buildCustomData(), pool = run.pool = fitPool(data);
  const ctx = { map, state, run, cfg, data, pool, at: new Map(data.dates.map((date, i) => [date, i])), globals: new Map(), breath: performance.now(), restart: false, live: () => !run.stopped };
  const days = state.plan.days.filter(date => ctx.at.has(date));
  // A cell made while its close was the latest one: the price may have moved since, so its day is followed again.
  for (const row of state.rows.concat(state.yours)) for (const cell of Array.from(row.cells.values()).filter(c => c.live)) {
    if (!await dailyFollow(ctx, row, cell)) return;
    state.version++;
  }
  // The settings as they are, day by day: no fit, two runs a day.
  const cur = Object.assign({}, map.job.cur), waits = [];
  let failure = null;
  for (const date of days.filter(day => !state.yours.cells.has(day))) {
    await dailyBreath(ctx);
    if (!ctx.live()) return;
    const cell = { date, values: cur, best: null, cagr: null, dd: null, tried: 0 };
    waits.push(dailyFollow(ctx, state.yours, cell).then((made) => { if (made) { state.yours.cells.set(date, cell); state.version++; } }, (e) => { failure = failure || e; }));
  }
  await Promise.all(waits);
  if (failure) throw failure;
  // The fits, day by day, every start year in turn: the grid grows a column at a time, so the rows can be
  // compared at any moment. A row's runs are shared a month at a time (dailyOpenBlock). Runs that turn out
  // not to share start it over.
  const months = d3.groups(days, date => date.slice(0, 7)).map(([, monthDays]) => monthDays);
  const pass = async () => {
    for (const monthDays of months) {
      const work = state.rows.map(row => ({ row, days: monthDays, block: null }));
      for (const date of monthDays) for (const turn of work) {
        if (turn.row.cells.has(date)) continue;
        await dailyFitCell(ctx, turn, date);
        if (!ctx.live() || ctx.restart) return;
      }
    }
  };
  do { ctx.restart = false; await pass(); } while (ctx.restart && ctx.live());
}
// What fitJobFor gives a row for a fit that ends on `lastDay`: the head's choices with the row's start year
// and that exact last day. own: who keeps and makes its runs (customFitJob).
const dailyPeriod = (ctx, year, lastDay) => { const [from, to] = FIT_YEAR_ENDS; return fitPeriodOf(Object.assign({}, fitChoices(), { [from.id]: String(year), [from.day]: '', [to.id]: '', [to.day]: lastDay }), ctx.map.key); };
function dailyFound(ctx, year, lastDay, own) {
  const period = dailyPeriod(ctx, year, lastDay), found = fitJobFor(ctx.map.key, period, own);
  if (!found || !found.job) throw new Error(`No fit from ${year} to ${lastDay}: the strategy has nothing to search.`);
  const { globals } = found.job;
  if (globals.exitDate !== lastDay || globals.endIdx !== ctx.at.get(lastDay)) throw new Error(`The fit from ${year} to ${lastDay} would end on ${globals.exitDate}.`);
  return { found, period };
}
const dailyStore = (ids) => ({ stamp: '', ids, done: new Map(), log: [] });
// What a run from a row's start year to `lastDay` is told (computeCustomGlobals), as the fit to that day is.
function dailyGlobals(ctx, year, lastDay) {
  const key = year + '|' + lastDay;
  if (!ctx.globals.has(key)) ctx.globals.set(key, dailyFound(ctx, year, lastDay, (globals, ids) => ({ store: dailyStore(ids), start: null })).found.job.globals);
  return ctx.globals.get(key);
}
// A shared run's answer for the day at place k: { final, dd }, DAILY_OWN, or null (no value by that day).
const dailyReadDay = (ends, k) => (Number.isFinite(ends[2 * k]) ? { final: ends[2 * k], dd: ends[2 * k + 1] } : ends[2 * k + 1] === -1 ? DAILY_OWN : null);
// The runs of one day's search (a job's start): a set the block holds is answered from there; any other
// is run to the block's last day and kept with its numbers at every day. Where that run cannot say (cash
// waiting between two rows, a set that fails on the long run) the day's own run is asked. A block that
// does not share asks the day's own run for every set.
function dailyRuns(ctx, block, k, store, globals) {
  const { pool, cfg } = ctx;
  const own = (values) => pool.run(cfg.code, globals, values, 'score').then(fitScore);
  const ofDay = (ends, values) => { const r = dailyReadDay(ends, k); return r === DAILY_OWN ? own(values) : r; };
  const shared = (values) => {
    const key = fitRunKey(store, values), kept = block.runs.get(key);
    if (kept) { kept.asked = k; return Promise.resolve(ofDay(kept.ends, values)); }
    return pool.run(cfg.code, block.long, values, 'score').then((msg) => {
      if (!msg || !msg.ends) return own(values);
      const ends = Float64Array.from(msg.ends);
      block.runs.set(key, { ends, asked: k });
      return ofDay(ends, values);
    });
  };
  return { measure: fitMeasure(store, block.shared ? shared : own), close: () => {}, wide: pool.size };
}
// One cell: the row's fit for a day, from the row's block of the month (opened when the day is not in it).
// turn: { row, days (the month's), block }.
async function dailyFitCell(ctx, turn, date) {
  const { state, run, data, at } = ctx, { row } = turn, closeBefore = data.dates[at.get(date) - 1];
  // The first day of the row's own year: the close before it is the row's start, so there is no day to fit on.
  if (row.year === state.plan.last && date === state.plan.days[0] && dailyPeriod(ctx, row.year, closeBefore).inverted) {
    const cell = { date, values: Object.assign({}, ctx.map.job.cur), best: null, cagr: null, dd: null, tried: 0 };
    if (!await dailyFollow(ctx, row, cell)) return;
    row.cells.set(date, cell);
    state.version++;
    run.made++;
    return;
  }
  if (!turn.block || !turn.block.at.has(date)) {
    turn.block = await dailyOpenBlock(ctx, row, turn.days.filter(day => day >= date && !row.cells.has(day)));
    if (!turn.block) return;   // stopped, or the runs do not share and the fits start over
  }
  const { block } = turn, k = block.at.get(date);
  await dailyFitDay(ctx, row, block, k, block.jobs[k]);
  if (!ctx.live() || ctx.restart) return;
  // The day's job goes with its cell: its store holds every set the day's search tried, as many as a map's.
  // Kept to the month's end they filled the tab's memory (the user, 2026-12-15, of a tab that died after 55
  // minutes of five start years: "something leaking"; two start years of 6-25 bare - Ceiling held 110 MB more
  // after each cell).
  block.jobs[k] = null;
  block.runs.forEach((kept, key) => { if (kept.asked <= k - DAILY_KEEP_DAYS) block.runs.delete(key); });
}
// A row's block for days of one month: as many of them, from the first, as can share a long run. Those are
// days whose runs are told the same but for their last day (a period that grows past ten years changes the
// rows a run writes). block: { shared, runs: Map(set -> { ends, asked }), long (what the run to the block's
// last day is told; with scoreEveryDay when its days are read off rows written every day), jobs (a day's fit
// job each, null once its cell is made: dailyFitCell), at: Map(day -> its place) }. null when it was stopped
// or the fits start over (dailyShareLess).
async function dailyOpenBlock(ctx, row, days) {
  const { state, data, at } = ctx, slot = { block: null }, all = [];
  for (const [k, day] of days.entries()) {
    await dailyBreath(ctx);
    if (!ctx.live()) return null;
    const made = dailyFound(ctx, row.year, data.dates[at.get(day) - 1], (globals, ids) => { const store = dailyStore(ids); return { store, start: () => dailyRuns(ctx, slot.block, k, store, globals) }; });
    all.push(Object.assign({ day, globals: made.found.job.globals }, made));
  }
  const firstEnd = all[0].globals.exitDate;
  const told = (g) => JSON.stringify(Object.assign({}, g, { endIdx: 0, exitDate: '', contributions: Object.entries(g.contributions || {}).filter(([date]) => date <= firstEnd).sort() }));
  const first = told(all[0].globals), cut = all.findIndex(job => told(job.globals) !== first), jobs = cut === -1 ? all : all.slice(0, cut);
  const block = slot.block = { shared: !state.unshared, runs: new Map(), jobs, at: new Map(jobs.map((job, k) => [job.day, k])),
    long: Object.assign({}, jobs[jobs.length - 1].globals, { scoreEnds: jobs.map(job => job.globals.endIdx) }) };
  if (!block.shared) return block;
  const everyDay = Object.assign({}, block.long, { scoreEveryDay: true });
  const seen = await dailyFitProbe(ctx, state.everyDayOff ? [block.long] : [block.long, everyDay], jobs);
  if (!ctx.live()) return null;
  const [plain, every] = seen;
  // Rows written every day: taken when every answer is right and they answer more days, or the run as it is is off.
  if (every && !every.off && every.answered && (every.answered > plain.answered || plain.off)) { block.long = everyDay; return block; }
  // Off that way: fits made that way start over; with none made, the block goes on with its runs read as they are.
  if (every && every.off && dailyShareLess(ctx, true, every.off)) { ctx.restart = true; return null; }
  if (plain.off) { dailyShareLess(ctx, false, plain.off); ctx.restart = true; return null; }
  return block;
}
// A shared answer against the day's own run's message: true when they are not the same two numbers.
function dailyDiffers(shared, msg) {
  if (msg.error) return true;   // the long run gave the day a result and its own run fails
  const own = fitScore(msg);
  return shared === null ? own !== null : !own || !Object.is(own.final, shared.final) || !Object.is(own.dd, shared.dd);
}
// Before a block shares a run: the settings as they are and DAILY_PROBE_SETS sets drawn at random, each run
// to every day of the block on its own, and to the block's last day each way a long run can be told (tolds:
// as it is, and with a row every day). For each way: { off (what differed first, in words; null when every
// answer is the day's own run's to the last digit), answered (the days it answered) }.
async function dailyFitProbe(ctx, tolds, jobs) {
  const { pool, cfg } = ctx, { job } = jobs[0].found, rand = mapRandom(mapSeedOf('probe ' + tolds[0].entryDate + ' ' + tolds[0].exitDate));
  const sets = [job.cur].concat(d3.range(DAILY_PROBE_SETS).map(() => Object.assign({}, job.cur, Object.fromEntries(job.space.map(s => [s.id, mapPick(rand, s.values)])))));
  const ask = (told, values) => pool.ask(cfg.code, told, values, 'score');
  const answers = await Promise.all(sets.map(values => Promise.all([Promise.all(tolds.map(told => ask(told, values))), Promise.all(jobs.map(j => ask(j.globals, values)))])));
  if (!ctx.live()) return null;
  const seen = tolds.map((told, way) => {
    let answered = 0, off = null;
    answers.forEach(([longs, owns], s) => {
      const long = longs[way];
      if (!long || long.error || !long.ends) return;   // such a set is run day by day (dailyRuns)
      owns.forEach((msg, k) => {
        const shared = dailyReadDay(long.ends, k);
        if (!msg || shared === DAILY_OWN) return;
        answered++;
        if (!off && dailyDiffers(shared, msg)) off = `${jobs[k].day}, ${s ? 'a random set' : 'your settings'}: ${shared ? shared.final : 'no value'} from the long run, ${msg.error || (msg.score ? msg.score.final : 'no value')} from its own`;
      });
    });
    return { off, answered };
  });
  const first = answers[0][0][0];
  if (!seen[0].answered && answers.every(([longs]) => !longs[0] || longs[0].error)) throw new Error('No set runs on these days, your settings included: ' + ((first && first.error) || 'the run took too long'));
  return seen;
}
// A shared run gave a day another number than the day's own run. Read off rows written every day (everyDay):
// the fits made that way are dropped, and the long runs are read as they are from here on. Read as it is: the
// runs cannot be shared, every fit made so far is dropped, and each day is run on its own. Gives the number
// of fits dropped.
function dailyShareLess(ctx, everyDay, seen) {
  const { state } = ctx;
  state[everyDay ? 'everyDayOff' : 'unshared'] = seen;
  const dropped = d3.sum(state.rows, row => Array.from(row.cells.values()).filter(cell => !everyDay || cell.everyDay).filter(cell => row.cells.delete(cell.date)).length);
  state.version++;
  return dropped;
}
// One day's fit: the map's own search on the day's period, off the window (a map of its own that draws
// nothing), then the day's cell from its best set, or from the settings as they are when no set can be the best.
async function dailyFitDay(ctx, row, block, k, job) {
  const { state, run, map, pool, cfg } = ctx;
  const dayMap = run.dayMap = { key: map.key, picked: null, run: null, placed: true };
  setMapJob(dayMap, job.found, job.period);
  if (dayMap.stop || !dayMap.job) throw new Error(`No fit for ${job.day}: ${dayMap.stop || 'the strategy has nothing to search'}`);
  let ended = false, failure = null;
  await mapWork(dayMap, 'fill', (measure, over) => mapFill(dayMap, measure, over).then((done) => { ended = done; }, (e) => { failure = e; }));
  run.dayMap = null;
  if (failure) throw failure;
  if (!ctx.live()) return;
  if (!ended) throw new Error(`The search for ${job.day} stopped before its end.`);
  mapSync(dayMap);
  const best = mapBestDot(dayMap), now = mapNowDot(dayMap), dots = mapDotList(dayMap);
  if (block.shared) {
    // The sets that decide the day, and a few more: their numbers must be their own run's.
    const checked = [...new Set([best, now].concat(DAILY_CHECKS.map(share => dots[Math.floor((dots.length - 1) * share)])).filter(Boolean))];
    const owns = await Promise.all(checked.map(dot => pool.ask(cfg.code, job.globals, dot.values, 'score')));
    if (!ctx.live()) return;
    const at = owns.findIndex((msg, i) => msg && dailyDiffers(checked[i].r, msg));
    if (at !== -1) {
      dailyShareLess(ctx, !!block.long.scoreEveryDay, `${job.day}: ${checked[at].r.final} from the long run, ${owns[at].error || (owns[at].score ? owns[at].score.final : 'no value')} from its own`);
      ctx.restart = true;   // the day is fitted again, another way
      return;
    }
  }
  const shown = best || now;
  const cell = { date: job.day, values: Object.assign({}, best ? best.values : dayMap.job.cur), best: !!best, cagr: shown ? shown.cagr : null, dd: shown ? shown.r.dd : null, tried: dayMap.dots.size,
    everyDay: block.shared && !!block.long.scoreEveryDay };
  if (!await dailyFollow(ctx, row, cell)) return;
  row.cells.set(job.day, cell);
  state.version++;
  run.made++;
}
// What a run holds at its end, valued at close i: known when every fund it names has a price there.
const dailyKnown = (data, holdings, i) => !!holdings && Object.keys(holdings.h).every(fund => data[fund] && data[fund][i] > 0);
const dailyParts = (data, holdings, i) => Object.entries(holdings.h).map(([fund, shares]) => [fund, shares * data[fund][i]]).concat([[DAILY_CASH, holdings.cash]]);
const dailyWorth = (data, holdings, i) => d3.sum(dailyParts(data, holdings, i), part => part[1]);
// { fund: its share of the money }, the funds and the cash that hold any.
function dailyShares(data, holdings, i) {
  const parts = dailyParts(data, holdings, i).filter(part => part[1] > 0), total = d3.sum(parts, part => part[1]);
  return Object.fromEntries(parts.map(([fund, worth]) => [fund, worth / total]));
}
// A cell's day with its settings: their run to the close before and to the day's close (answer 'end': the
// final value and what is held). The gain is what the holdings are worth at the two closes, money paid in
// that day taken off; where a run does not say what it holds, its rows' last values. False when stopped.
async function dailyFollow(ctx, row, cell) {
  const { pool, cfg, data, at } = ctx, t = at.get(cell.date), closes = [t - 1, t];
  const globals = closes.map(i => dailyGlobals(ctx, row.year, data.dates[i]));
  const answers = await Promise.all(globals.map(g => pool.ask(cfg.code, g, cell.values, 'end')));
  if (!ctx.live()) return false;
  const failed = answers.find(msg => !msg || msg.error);
  if (failed !== undefined) throw new Error(`${row.label}, ${cell.date}: the run with the day's settings failed: ${failed ? failed.error : 'it took too long'}`);
  const ends = answers.map(msg => msg.end), known = ends.every((end, i) => dailyKnown(data, end.holdings, closes[i]));
  const worth = ends.map((end, i) => (known ? dailyWorth(data, end.holdings, closes[i]) : end.final));
  const paidIn = Number(globals[1].contributions[cell.date]) || 0;
  if (!(worth[0] > 0) || !Number.isFinite(worth[1])) throw new Error(`${row.label}, ${cell.date}: the run has no value there (${worth[0]} at the close before, ${worth[1]} at the close).`);
  const [held, after] = known ? ends.map((end, i) => dailyShares(data, end.holdings, closes[i])) : [null, null];
  Object.assign(cell, { gain: (worth[1] - paidIn) / worth[0], held, after, live: t === data.dates.length - 1 });
  return true;
}

// ---- What the window shows ----
const dailyFundName = (fund) => (fund === null ? 'Not known' : fund === DAILY_CASH ? 'Cash' : fund.toUpperCase());
// A fund as a cell writes it: its ticker.
const dailyFundTicker = (fund) => (fund === null ? '?' : fund.toUpperCase());
// The fund that holds the most of the money (null: not known).
const dailyMainFund = (shares) => (shares ? d3.greatest(Object.entries(shares), part => part[1])[0] : null);
const dailyPct = (ratio, digits) => { const pct = (ratio - 1) * 100; return (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(digits) + '%'; };
const dailyMonth = (date) => d3.utcFormat('%b %Y')(d3.utcParse('%Y-%m-%d')(date));
// A cell's figure as it is written: '+2.4%', '−12%'.
const dailyFigureText = (ratio) => dailyPct(ratio, +(Math.abs(ratio - 1) * 100).toFixed(1) < DAILY_PCT_WHOLE_FROM ? 1 : 0);
// The strip's colours that are neither a fund's nor the heat scale's, read off the daily view's box (--daily-<name> in styles.css).
const dailyTones = (box) => { const css = getComputedStyle(box); return (name) => css.getPropertyValue('--daily-' + name).trim(); };
const dailyFundColor = (fund, tone) => (fund === DAILY_CASH ? tone('cash') : (fund && FUND_COLORS[fund]) || tone('unknown'));
// What colours a cell (the user, 2026-12-14: "have a setting called collor by and we choose either fund or
// performance"; of performance, later that day: "it should be dynamic based on total complete values, so most
// negative most red, most positive most green, heatmap basically, similar to what we have in heatmap
// analytics"; and a third: "add possibility to show how well the prediction was ... what it held that day and
// how did it move that day, heatmap colors that"). Each choice: the figure a cell writes under its fund (a
// ratio; null where there is none), and what paints the rows on show: a cell's fill, the ink of its text, and
// the legend. The first is what the window opens on; the choice is kept with the window's others
// (fitChoices().colorBy).
const dailyRgb = (rgb) => `rgb(${rgb.join(',')})`;
const dailySwatch = (fill, name) => `<span class="map-key"><i class="daily-fit-swatch" style="background:${fill}"></i>${_escHtml(name)}</span>`;
// A heat map of the choice's figure: the analytics grid's colours (heatRgb in js/analytics.js) over every
// cell on show: the lowest figure the reddest, the highest the greenest, no change the slate between them.
// The scale moves as cells come. White text, as on that grid. A figure of nothing left has no log: it takes
// the red end. The legend is the scale itself, from the lowest figure to the highest. said: what the figure is.
const dailyHeatPaint = (said) => (shown, tone, figure) => {
  const logs = shown.flatMap(row => Array.from(row.cells.values(), figure)).filter(ratio => ratio > 0).map(Math.log);
  const lo = Math.min(0, ...logs), hi = Math.max(0, ...logs), heat = (ld) => dailyRgb(heatRgb(ld, lo, hi)), lost = dailyRgb(heatRgb(-1, -1, 0));
  const side = (end) => (end ? d3.range(1, DAILY_RAMP_STEPS + 1).map(k => end * k / DAILY_RAMP_STEPS) : []);
  const stops = side(lo).reverse().concat(0, side(hi)).map(ld => `${heat(ld)} ${((ld - lo) / (hi - lo) * 100).toFixed(1)}%`);
  const fillOf = (day) => { const ratio = figure(day); return ratio === null ? tone('unknown') : ratio > 0 ? heat(Math.log(ratio)) : lost; };
  return { fillOf, inkOf: () => tone('ink-light'),
    legend: hi > lo ? `<span class="map-key">${said}: ${dailyFigureText(Math.exp(lo))}<i class="daily-fit-ramp" style="background:linear-gradient(to right, ${stops.join(', ')})"></i>${dailyFigureText(Math.exp(hi))}</span>` : '' };
};
// Each cell in its fund's colour. Its text takes the ink that stands out more on it (WCAG contrast, _wcagLum
// and _wcagRatio in js/analytics.js).
function dailyFundPaint(shown, tone) {
  const lum = (color) => { const { r, g, b } = d3.rgb(color); return _wcagLum([r, g, b]); }, inks = ['ink-light', 'ink-dark'].map(tone), inkOn = new Map();
  const fillOf = (day) => dailyFundColor(day.fund, tone);
  const inkOf = (day) => { const fill = fillOf(day); if (!inkOn.has(fill)) inkOn.set(fill, d3.greatest(inks, ink => _wcagRatio(lum(fill), lum(ink)))); return inkOn.get(fill); };
  const seen = new Set(shown.flatMap(row => Array.from(row.cells.values(), day => day.fund)));
  return { fillOf, inkOf, legend: Object.keys(FUND_COLORS).concat(DAILY_CASH, null).filter(fund => seen.has(fund)).map(fund => dailySwatch(dailyFundColor(fund, tone), dailyFundName(fund))).join('') };
}
const dailyMade = (day) => day.made, dailyDayGain = (day) => day.cell.gain;
const DAILY_COLOR_BY = [
  { id: 'performance', name: 'performance', figure: dailyMade, paint: dailyHeatPaint('Since the first day') },
  { id: 'day', name: 'day\'s change', figure: dailyDayGain, paint: dailyHeatPaint('The day') },
  { id: 'fund', name: 'fund', figure: dailyMade, paint: dailyFundPaint },
];
const dailyColorBy = () => { const kept = fitChoices().colorBy; return DAILY_COLOR_BY.find(by => by.id === kept) || DAILY_COLOR_BY[0]; };
// The line over the strip: the start years with a tick box each (written again when they change), then what
// colours a cell and the picture's button, the analytics window's (its icon too).
const dailyBarHtml = () => `<span class="daily-fit-years"></span><span class="daily-fit-tools"><label class="daily-fit-color">Color by <select class="inline-select" data-daily-color aria-label="Color by">`
  + DAILY_COLOR_BY.map(by => `<option value="${by.id}">${by.name}</option>`).join('') + '</select></label>'
  + `<button type="button" class="modal-icon-btn" data-daily-image title="Download as image" aria-label="Download">${document.getElementById('analytics-download').innerHTML}</button></span>`;
// A ticked year is run. With more than one year, two buttons tick them all or none.
const dailyYearsHtml = (plan) => 'Start years '
  + plan.years.map(year => `<label class="fit-freeze-value"><input type="checkbox" data-daily-year="${year}"${plan.rows.includes(year) ? ' checked' : ''}>${year}</label>`).join(' ')
  + (plan.years.length > 1 ? ['all', 'none'].map(which => ` <button type="button" class="daily-fit-all" data-daily-years="${which}">${which}</button>`).join('') : '');
// The strip as a picture (the user, 2026-12-14: "have a possibility to download the image"): the whole year,
// the days out of sight too, under a line that names the strategy and what was run. It is drawn onto a
// canvas at DAILY_IMAGE.scale, or the largest scale a canvas surely takes: its side and its area have
// limits (the lowest among browsers: 16,384 px a side, and 16,777,216 px in all on a phone), and a year is long.
const DAILY_IMAGE = { scale: 2, side: 16384, area: 16777216 };
async function downloadDailyFit(map) {
  const { plan } = map.daily;
  const picture = map.dailyChart.picture(`${fitKeyName(map.key)}: fitted every day of ${plan.last}, ${dailyYearsText(plan)}`, getComputedStyle(map.el.querySelector('.modal-content')).backgroundColor);
  const scale = Math.min(DAILY_IMAGE.scale, DAILY_IMAGE.side / picture.width, Math.sqrt(DAILY_IMAGE.area / (picture.width * picture.height)));
  const url = URL.createObjectURL(new Blob([picture.text], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('the browser could not read the drawing')); image.src = url; });
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(`the browser could not make a picture of ${canvas.width} by ${canvas.height} px`);
    downloadBlob(blob, `tqqq-daily-fits-${plan.first}-${plan.last}-${new Date().toISOString().slice(0, 10)}.png`);
  } catch (e) {
    console.error('Fit every day: the picture failed', e);
    alert('Download failed: ' + e.message);
  } finally {
    URL.revokeObjectURL(url);
  }
}
// A click in the window (onMapWindowClick; on: the element of a selector the click was on): true when it was
// on one of the daily view's own buttons.
function onDailyFitClick(map, on) {
  const every = on('[data-daily-years]');
  if (on('[data-daily-image]')) downloadDailyFit(map);
  else if (every) setDailyYears(map, map.daily.plan.years, every.getAttribute('data-daily-years') === 'all');
  else return false;
  return true;
}
// A change in the window (onMapWindowChange): true when it was the daily view's own. A start year ticked or
// unticked changes the rows that are run. What colours a cell is kept and drawn; nothing is run again.
function onDailyFitChange(map, e) {
  const select = e.target.closest('[data-daily-color]'), year = e.target.closest('[data-daily-year]');
  if (year) { setDailyYears(map, [+year.getAttribute('data-daily-year')], year.checked); return true; }
  if (!select) return false;
  keepFitChoices(Object.assign(fitChoices(), { colorBy: select.value }));
  showMap();
  return true;
}
// The row that holds DAILY_HOLD_FUND through the year, from the prices: every day, with nothing run.
function dailyHoldRow(plan) {
  const data = buildCustomData(), prices = data[DAILY_HOLD_FUND], at = new Map(data.dates.map((date, i) => [date, i])), cells = new Map();
  let made = 1;
  plan.days.forEach((date) => {
    const i = at.get(date), gain = prices[i] / prices[i - 1];
    if (!(gain > 0)) throw new Error(`${MAP_HOLD_LABEL}: no price on ${date} or the day before.`);
    made *= gain;
    cells.set(date, { cell: { date, gain, held: { [DAILY_HOLD_FUND]: 1 }, best: null, cagr: null }, fund: DAILY_HOLD_FUND, changed: false, moved: 0, paid: 0, made, changes: [] });
  });
  return { id: 'hold', label: MAP_HOLD_LABEL, apart: false, fitted: false, cells };
}
// The rows as the strip reads them: each cell with its main fund, the settings that changed from the day
// before, the share of the money that change moved between funds (0 to 2: all of it sold and all of it
// bought), what that cost, and what the row made since the year's first day (made: the days' gains one
// on the other, each change's cost taken off; null from a day that is not run on, where the days no longer
// follow each other). The row that keeps the settings never changes them. The last row holds TQQQ.
function dailyShownRows(map) {
  const state = map.daily, { job } = map;
  return state.rows.concat(state.yours).map((row) => {
    const cells = new Map();
    let prev = null, made = 1;
    state.plan.days.forEach((date) => {
      const cell = row.cells.get(date);
      if (cell) {
        const changes = prev ? job.space.filter(s => String(cell.values[s.id]) !== String(prev.values[s.id])) : [];
        const funds = changes.length && prev.after && cell.held ? [...new Set(Object.keys(prev.after).concat(Object.keys(cell.held)))] : [];
        const moved = d3.sum(funds, fund => Math.abs((cell.held[fund] || 0) - (prev.after[fund] || 0))), cost = Number(cell.values[DAILY_COST_ID]) / 100;
        const paid = Number.isFinite(cost) ? moved * cost : 0;
        made = made === null ? null : made * (1 - paid) * cell.gain;
        cells.set(date, { cell, fund: dailyMainFund(cell.held), changed: changes.length > 0, moved, paid, made,
          changes: changes.map(s => `${s.label}: ${s.text(prev.values[s.id])} → ${s.text(cell.values[s.id])}`) });
      } else made = null;
      prev = cell || null;
    });
    return { id: row.id, label: row.label, apart: row.apart, fitted: row !== state.yours, cells };
  }).concat(dailyHoldRow(state.plan));
}
// What the window says over the grid: why nothing runs, an error, runs that could not be shared, what a
// change of settings costs here, days whose fund is not known.
function dailyNotes(map, shown) {
  const state = map.daily, { plan } = state;
  if (plan.off) return [{ text: plan.off }];
  const made = d3.sum(state.rows.concat(state.yours), row => row.cells.size), unknown = d3.sum(shown, row => Array.from(row.cells.values()).filter(day => day.fund === null).length);
  return [
    state.error ? { text: 'Stopped on an error: ' + state.error, bad: true } : null,
    !made && !state.run && !state.error ? { text: MAP_IDLE_TEXT } : null,
    state.unshared ? { text: 'This strategy\'s runs differ by their last day, so every day is run on its own. It is slower. Seen on ' + state.unshared + '.' } : null,
    made && !(DAILY_COST_ID in map.job.cur) ? { text: 'This strategy has no trading cost setting, so a change of settings costs nothing here.' } : null,
    unknown ? { text: `${unknown} day${unknown > 1 ? 's' : ''}: the run does not say which fund it holds.` } : null,
  ].filter(Boolean);
}
// A cell on hover: the day and the row, what is held, the day's gain and the row's since the first day,
// the fit behind it and what it changed.
function dailyCellTip(d) {
  const { cell, changes, moved, paid, made } = d.cell, held = cell.held ? Object.entries(cell.held).sort((a, b) => b[1] - a[1]).map(([fund, share]) => `${dailyFundName(fund)} ${Math.round(share * 100)}%`).join(', ') : dailyFundName(null);
  const listed = changes.slice(0, DAILY_TIP_CHANGES).concat(changes.length > DAILY_TIP_CHANGES ? `and ${changes.length - DAILY_TIP_CHANGES} more` : []);
  return [`<b>${fmtDayMonthYear(cell.date)} · ${_escHtml(d.row.fitted ? 'from ' + d.row.label : d.row.label)}</b>`,
    `Held: ${_escHtml(held)}`, `Day: ${dailyPct(cell.gain, 1)}`, made === null ? '' : `Since the first day: ${dailyPct(made, 1)}`,
    cell.best === false ? 'No set could be the best: your settings stay.' : cell.best === null && d.row.fitted ? 'No day to fit on yet: your settings stay.' : '',
    cell.best !== null && cell.cagr !== null ? `Fit to the close before: CAGR ${cell.cagr.toFixed(1)}% · max drawdown ${(cell.dd * 100).toFixed(1)}% · ${cell.tried.toLocaleString('en-US')} tried` : '',
    changes.length ? `Settings changed: ${listed.map(_escHtml).join('; ')}` : '',
    moved > 0 ? `${Math.round(moved * 50)}% of the money changed funds, cost ${(paid * 100).toFixed(2)}%` : '']
    .filter(Boolean).map((line, i) => (i ? `<span>${line}</span>` : line)).join('');
}
// The daily view: what colours a cell, the notes, the strip and its legend. Asked for many times a second
// while a run goes on, it is drawn again only when a cell came, the run started or ended, or the colours changed.
function showDailyFit(map) {
  const box = map.el.querySelector('.daily-fit'), state = map.daily, PARTS = ['bar', 'notes', 'chart', 'legend'];
  if (!box.firstChild) box.innerHTML = PARTS.map(part => `<div class="daily-fit-${part}"></div>`).join('');
  const [bar, notes, chart, legend] = PARTS.map(part => box.querySelector('.daily-fit-' + part)), by = dailyColorBy();
  const drawn = [state.stamp, state.version, !!state.run, state.error, state.plan.off, by.id, state.rows.map(row => row.id).join()].join('|');
  if (map.dailyDrawn === drawn) return;
  map.dailyDrawn = drawn;
  const off = !!state.plan.off, shown = off ? [] : dailyShownRows(map);
  notes.innerHTML = dailyNotes(map, shown).map(note => `<div class="daily-fit-note${note.bad ? ' is-bad' : ''}">${_escHtml(note.text)}</div>`).join('');
  [bar, chart, legend].forEach((part) => { part.hidden = off; });
  if (off) return;
  if (!bar.firstChild) bar.innerHTML = dailyBarHtml();
  bar.querySelector('[data-daily-color]').value = by.id;
  const years = dailyYearsHtml(state.plan);
  if (map.dailyYears !== years) bar.querySelector('.daily-fit-years').innerHTML = map.dailyYears = years;
  const paint = by.paint(shown, dailyTones(box), by.figure);
  map.dailyChart = map.dailyChart || new DailyFitChart().container(chart)
    .onHover((d, event) => placeMapTip(map, dailyCellTip(d), event)).onLeave(hideMapTip);
  map.dailyChart.fillOf(paint.fillOf).inkOf(paint.inkOf).textsOf((day) => { const ratio = by.figure(day); return [dailyFundTicker(day.fund), ratio === null ? '' : dailyFigureText(ratio)]; })
    .data({ months: d3.groups(state.plan.days, date => date.slice(0, 7)).map(([id, days]) => ({ id, label: dailyMonth(days[0]), days })), rows: shown }).render();
  legend.innerHTML = paint.legend + (shown.some(row => row.cells.size < state.plan.days.length) ? '<span class="map-key"><i class="daily-fit-swatch is-waiting"></i>Not run yet</span>' : '');
}

// ---- The card's line and the foot ----
// The line of "Fit every day" on its card and on the Run button's title: what it will run on the head's years, or why it cannot.
function dailyFitItem(map) {
  const state = map.daily, { plan } = state;
  if (plan.off) return { off: plan.off };
  const total = dailyTotal(state), done = dailyDone(state), said = dailyYearsText(plan), count = (n) => n.toLocaleString('en-US');
  if (!total) return { text: `No start year is ticked: only your settings are run on the ${plan.days.length} days of ${plan.last}.` };
  return { text: `${said[0].toUpperCase()}${said.slice(1)}. ${plan.rows.length > 1 ? 'Each is' : 'It is'} fitted again on every day of ${plan.last} (${plan.days.length} days): ${count(total)} fits.`
    + (done === total ? ' Done.' : done ? ` Goes on from ${count(done)}.` : '') };
}
// How far the running fits have come, in percent: the cells made and the share of the day under way.
function dailyFitPercent(map) {
  const state = map.daily, total = dailyTotal(state), day = state.run && state.run.dayMap;
  return total ? Math.min(99, Math.floor(100 * (dailyDone(state) + (day && day.run ? mapPercent(day) / 100 : 0)) / total)) : 0;
}
const dailyFitRunText = (map) => `Fitting ${dailyFitPercent(map)}%`;
// The time left at this run's pace, once it has made a few fits: ' · about 2 h 10 min left'.
function dailyLeftText(state) {
  const { run } = state;
  if (run.made < DAILY_PACE_FROM) return '';
  const minutes = Math.ceil((performance.now() - run.started) / run.made * (dailyTotal(state) - dailyDone(state)) / 60000), hours = Math.floor(minutes / 60);
  return ` · about ${hours ? `${hours} h ` : ''}${minutes % 60} min left`;
}
// The foot's count in the daily view: the fits made and the time left (the user, 2026-12-14: "just show how
// many fits are done how much is left time wise").
function dailyFitCountText(map) {
  const state = map.daily, total = dailyTotal(state), done = dailyDone(state);
  if (state.plan.off || !total || (!done && !state.run)) return '';
  return `${done.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} fits` + (state.run ? dailyLeftText(state) : done === total ? '. Done.' : '');
}
