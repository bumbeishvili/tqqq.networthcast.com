// ---- The settings map ----
// The user (2026-11-25), with a picture of a bubble chart split in four: "Is
// there a way to build CAGR & Drawdown graph for the strategy, similar to
// this, I'd imagine it will take some time, but many processes could be shared
// across so it is actually quicker". And, on the first build, which had its
// own button and a Run for a minute: "i want that map button inside fit modal,
// and I want it to run itself and check all settings itself ... not just wait
// for fit button, but itself finding some new strategies".
//
// The Fit button beside a strategy's settings opens a window with one dot for every set of the
// strategy's settings that has been run on the chart's period and money: its
// max drawdown across, its CAGR up (js/settings-map-chart.js draws it). Dashed
// lines through the settings as they are split the plot in four; a set up and
// to the left of them is better on both counts. The dots are the key's kept
// runs (fitRunStore in js/saved-configs.js), kept while the page lives. The
// settings frozen in the column stay as they are. Since 27 November 2026 the
// button opens this window itself: the Fit window, whose Map button it was, is
// gone (the user: "let's get rid of actual fit functionality altogether and
// when clicking on fit, directly open map window").
//
// The window opens with nothing running (the user, 2026-12-14: "let's not automatically start
// fit run"), on two cards: Fit, the map below, and Fit every day, a fit made again each
// day of a year from each start year (js/daily-fit.js), which takes the map's place in the
// window when it is picked ("The window's two runs" below). Until that day the map filled
// itself from the moment it opened. A map opened by a share link still starts by itself
// (openSharedMap).
// Once started the map fills itself, and goes on until nothing new shows (mapFill):
//   1. The settings as they are, then every setting at each of its values with
//      the others held.
//   2. The search of the kept choices (fitChoices: its goal, limit, shape and
//      numbers, as the Fit window last had them), run without setting
//      anything. On Cliff the same search runs on a plateau as well: a plateau
//      fit finds steady sets far
//      better than the rounds below do (2026-11-25, Late-week + overextended:
//      after six minutes of rounds the checked sets' frontier held 187% at
//      66% and 192% at 68%, CAGR at drawdown, where a plateau fit had 191% at
//      60%). "Fewest settings" is never run here: it is many searches in a row.
//   3. Rounds, each of three steps.
//      Breeding: new sets made from the frontier (the sets no other beats on
//      both counts), one with one to three settings moved, or two mixed.
//      Settings drawn at random are of no use: on Late-week + overextended 400
//      of them had a median CAGR of 17% against 212% for the settings as they
//      were, and none beat those on both counts.
//      Checking a frontier set (mapNextCheck): all its neighbours are run,
//      each setting at the values within a tenth of its own, as a plateau fit
//      counts them (fitPlateauSetting). That says how the set holds with a
//      setting a little off. Every set on the frontier gets its check, the
//      frontier being read as the numbers show it, to a tenth of a point.
//      A step toward a steadier set (mapNextSteadier): from a checked set,
//      away from its weakest neighbour, and that set checked. The sets on the
//      frontier mostly stand on a cliff (2026-11-25: of 24 frontier sets
//      checked on Late-week + overextended, the ones at a 40% drawdown had a
//      neighbour at 71%).
//   It is done after MAP_STALL_ROUNDS rounds in a row that had nothing to
//   check and moved no frontier. Stop holds it, Resume goes on.
// Funds left out (the "Leave out" list under Freeze; "Fit: funds left out" in js/saved-configs.js): the
// user (2026-12-11), "Can we have the possibility to mark what funds we don't want to take part in fit?".
// A search never gives a free setting a fund left out, and a kept run that holds one is no dot. Where the
// settings as they are hold one, free or frozen, or a free setting is over its most (fitMax), they stay on
// the map as "Now" alone (dot.out): not on a frontier, never the best, no parent of a new set. The search
// then works from job.base, those settings with each such fund at its stand-in (FIT_STAND_IN), and a
// setting that does not show rests there too.
// A checked set is drawn larger the better it holds (mapHolds): a small dot
// stands on a cliff, a large one on a plateau; an unchecked one is pale. A
// picked dot is tied by a dotted line to its worst result among its
// neighbours, is checked ahead of the others if it was not, shows the whole
// strategy as its Settings read with each changed value struck through beside
// the new one, and "Use" sets it.
//
// The user (2026-11-25), on the second build: "Remove the fuck the shape and
// its fucking slop language", "Remove plateau tab", "instead of saying pick a
// dot for its settings, just show it as minimal legend, small dot and big
// dot, also explain what connecting line is", "info icon on the map is also
// shit slop, use deslopped brief, nicely formatted small non alien human
// earthly text", and of More: "could not we do it by default". So: one view,
// a legend, no More (the map already runs to its end by itself), and every
// text the reader sees in short everyday words, one thought a line.
const MAP_BREED = 48;              // sets bred in a round
const MAP_BREED_TRIES = 20;        // draws at a set not run yet, for each set wanted
const MAP_MOVES = [0.7, 0.95];     // a bred set moves one setting up to the first share of the draws, two up to the second, else three
const MAP_MIX_SHARE = 0.35;        // bred sets mixed from two frontier sets
const MAP_NEAR_SHARE = 0.6;        // a number's moves that go to a value close by in its list; the rest go to any value
// Rounds in a row with nothing to check and no frontier moved, after which the map is done. With 12
// it was done too soon (2026-11-25, Late-week + overextended: the second and third More after
// "Done", 12 rounds each, still put new sets on both frontiers; the three after those did not).
// 60 until the user's "Maybe also increase stopping threshold, like to 120" (2026-11-26).
const MAP_STALL_ROUNDS = 120;
const MAP_SHOWN = 10;              // two results differ from a tenth of a point on, as the numbers read
const MAP_NEAR_BEST = 12;          // the dots that make the most after MAP_BEST_YEARS, the nearest to the green line: a share of each round's sets is bred from them
const MAP_BEST_SHARE = 0.5;        // that share
const MAP_CLIMB_STEPS = [1, 2, 4, 8, 16];   // the places either way along a number setting's list a climb tries
const MAP_CLIMB_PASSES = 20;       // a climb stops after this many passes over the settings, if it has not come to rest
const MAP_KICK_SETTINGS = [2, 5];  // a kick moves this many of the best's settings, at least and at most
const MAP_KICK_NEAR = 0.6;         // of a number setting's kicks, the share to a value near its own,
const MAP_KICK_REACH = 0.15;       // within this share of its list's length either way; the rest to any value
const MAP_PUSH_STALL = 20;         // kicks from the best in a row with no new best, after which a part of a round's climbs start elsewhere
const MAP_PUSH_TURNS = ['far', 'hill', 'far'];   // those climbs, in turn: from a set drawn at random, or a kick from a kept hill
const MAP_HILLS = 8;               // hills kept, the highest
const MAP_CLIMB_WORKERS = 4;       // a climb keeps about this many workers busy: a pool of more has a round make its climbs side by side
const MAP_PROGRESS = { star: 0.1, fit: 0.4, stall: 0.1 };   // the shares of the percentage for the first step, the search, and the quiet rounds at the end; the checks take the rest
const MAP_WORST_LABEL = 'worst case';   // and of the end of a picked dot's dotted line
const MAP_REDRAW_MS = 400;         // the window follows a running map this often
const MAP_CHART_SHARE = 0.85;      // the chart's height against its width (a wide screen's chart is as tall as the screen allows),
const MAP_CHART_MIN = 300;         // at least this many px (a phone's chart is narrow),
const MAP_CHART_CHROME = 220;      // and at most the screen's height less what the window needs besides: its head, the legend, the buttons
const MAP_HIT_PX = { fine: 14, coarse: 22 };   // how near a dot the pointer, or a finger, has to be
const MAP_FROZEN_TEXT = 'Every setting is frozen.';
const MAP_INVERTED_TEXT = 'The last year is before the first.', MAP_INVERTED_DAYS_TEXT = 'The last day is not after the first.';
const MAP_MONEY_TEXT = 'Set the money: amounts of 0 or more, not both 0.';
// What the reader sees, in everyday words, a thought a line (a tip keeps its line breaks).
const MAP_NEAR_PCT = FIT_PLATEAU_REACH * 100;   // how far a setting is moved for a check, in percent
const MAP_TIP = [
  'Each dot is one combination of settings.',
  'Right: deeper max drawdown. Up: higher CAGR.',
  'A dot up and left of the dashed lines beats your settings on both CAGR and max drawdown.',
  'The map tries new combinations by itself until it finds nothing better.',
  'Click a dot to see its settings. Use puts them on your strategy.',
  'Zoom: ⌘ or Ctrl + scroll, or pinch. Drag to move.',
].join('\n');
const MAP_PLATEAU_TIP = [
  'Plateau: the result stays good when a setting is a little off.',
  `To test it, each setting is moved ${MAP_NEAR_PCT}% up and down, one at a time.`,
  'The bigger the dot, the less its result drops in that test.',
  'Cliff: a small change makes it much worse.',
].join('\n');
const MAP_UNTESTED_TIP = 'Not tested yet with a setting a little off.\nClick it to test it now.';
const MAP_BEST_YEARS = 7;   // the time over which the best is judged: the max drawdown at its start, the CAGR after it (2.5, then 5, then 7 at the user's word, 2026-11-26)
const MAP_BEST_MIN_CAGR = 12;   // % a year: a dot under this is never the best (the user, 2026-11-26: "make sure the cagr under 12 never wins")
const MAP_BEST_LABEL = 'Best';   // the combination that makes the most in that time, the green point
// What the map does, in the order it does it, in plain words (the user, 2026-11-26, of a version with "bred",
// "climbs" and "steps along its list": "what the fuckery slope is this").
const MAP_RUN_TIP = [
  'The map keeps trying new settings. Every result is a dot.',
  'First it changes your settings one at a time.',
  'Then it starts from the best dot and moves one setting at a time. It keeps each move that helps.',
  'Each round it also tries mixes of the dots near the best, and random changes to the best.',
  `It stops when ${MAP_STALL_ROUNDS} rounds in a row find nothing better. Stop pauses it, Resume goes on.`,
].join('\n');
const MAP_FREEZE_TIP = [
  'Tick a value to freeze it: the map keeps it as it is.',
  'The map then only tries settings with that value.',
].join('\n');
// The stand-ins as the tip lists them: "SOXL: TQQQ, else QQQ", a line for each list of them (FIT_STAND_IN). Made
// when the file loads, before d3 (loaded with defer) is there, so in plain code.
const mapStandInLines = () => {
  const word = (fund) => (fund === 'cash' ? 'cash' : fund.toUpperCase()), said = (fund) => FIT_STAND_IN[fund].map(word).join(', else ');
  return [...new Set(Object.keys(FIT_STAND_IN).map(said))].map(to => `${Object.keys(FIT_STAND_IN).filter(f => said(f) === to).map(word).join(', ')}: ${to}`);
};
const MAP_OUT_TIP = [
  'Tick a fund to keep it out of the search.',
  'A setting that holds it takes this in its place:',
  ...mapStandInLines(),
  'A frozen setting that can take none of them keeps its fund.',
  'The ticks stay for every map, until you take them off.',
].join('\n');
const MAP_OUT_NOW_TEXT = 'They hold a fund you left out, or a number over its top, so they cannot be the best.';
const MAP_LINK_TIP = 'Share a link that opens this map and starts it running.';
const MAP_IDLE_TEXT = 'Nothing run yet. Press Run.';
// The window's views: the opening cards and its two runs, with the window's name while each is shown.
const MAP_VIEWS = { start: { title: 'Fit' }, map: { title: 'Map', name: 'Fit' }, daily: { title: 'Daily fits', name: 'Fit every day' } };
const MAP_HOLD_LABEL = 'B&H TQQQ';   // buy and hold TQQQ, the yellow point
// The legend: what a dot's look says. The named points and the lines over the dots had keys too, each group under
// its name, until the user marked them out (2026-12-12: "remvoe marked"); the chart names its points itself.
const MAP_LEGEND = [
  { mark: 'dot is-pale', name: 'not tested', tip: MAP_UNTESTED_TIP },
  { mark: 'dot is-small', name: 'cliff' },
  { mark: 'dot is-big', name: 'plateau', tip: MAP_PLATEAU_TIP },
];
let _map = null;   // the open window: { el, key, picked, chart, job, space, plans, floor, ask, doneKey, years, dots, byResult, twins, failed, version, places, fronts, most, drawn, run }, and what keeps the dots up with the runs: { read, count, waiting, woken, checked, near, marks } (mapSync)

// A repeatable random source (mulberry32): the same kept runs breed the same sets.
function mapRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mapPick = (rand, list) => list[Math.floor(rand() * list.length)];
// A seed from a text (FNV-1a), for draws tied to what they are for: a fit made again every day
// (js/daily-fit.js) draws the same sets for the same row and day.
const mapSeedOf = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };

// A frontier: the items no other beats on both counts (a higher final value with no deeper
// drawdown). It is kept as its places from the smallest drawdown up, the final value rising with
// it: [{ item, at: { final, dd } }]. An item joins when no place has as small a drawdown with as
// high a final value, and the places it beats on both counts go. True when it joined. Of two
// items with the very same result the first one added holds the place. A map holds tens of
// thousands of dots and gains more every second, so its frontiers are kept up one dot at a
// time (mapSync) instead of being sorted out again.
function mapFrontAdd(front, item, at) {
  let lo = 0, hi = front.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (front[mid].at.dd <= at.dd) lo = mid + 1; else hi = mid; }
  // front[lo - 1]: the place with the deepest drawdown that is no deeper than the item's, and so the highest final value among those
  if (lo && front[lo - 1].at.final >= at.final) return false;
  const from = lo && front[lo - 1].at.dd === at.dd ? lo - 1 : lo;
  let to = lo;
  while (to < front.length && front[to].at.final <= at.final) to++;
  front.splice(from, to - from, { item, at });
  return true;
}
const mapFrontPlaces = (items, of) => { const front = []; items.forEach(item => mapFrontAdd(front, item, of(item))); return front; };
// The frontier of a list, from the smallest drawdown up. of(item) gives its { final, dd }.
const mapFrontier = (items, of) => mapFrontPlaces(items, of).map(place => place.item);

// A setting as the map moves it: with a plateau's neighbours (near, of fitPlateauSetting) and its
// numeric values in order.
function mapSetting(s) {
  const numbered = s.values.map(v => ({ v, x: s.number(v) })).filter(o => o.x != null).sort((a, b) => a.x - b.x);
  return Object.assign(fitPlateauSetting(Object.assign({ all: s.values }, s)), { numbered });
}
// Another value for a setting. A number mostly goes to one close by in its list, one place away
// half the time, two a quarter, and so on; else, and for a named choice, to any of the others.
function mapOtherValue(s, value, rand) {
  const others = s.values.filter(v => String(v) !== String(value));
  if (!others.length) return value;
  const x = s.number(value);
  if (x == null || s.numbered.length < 2 || rand() >= MAP_NEAR_SHARE) return mapPick(rand, others);
  const at = d3.leastIndex(s.numbered, o => Math.abs(o.x - x));
  let places = 1;
  while (rand() < 0.5) places++;
  const to = s.numbered[Math.max(0, Math.min(s.numbered.length - 1, at + (rand() < 0.5 ? -places : places)))].v;
  return String(to) === String(value) ? mapPick(rand, others) : to;
}
// A setting that does not show under a set of values has no say in its result, so it goes back to
// where it stands now: two sets that run the same are then one set. Twice over, for a setting
// shown by one that is itself hidden.
function mapSettled(space, cur, values) {
  const out = Object.assign({}, values);
  for (let pass = 0; pass < 2; pass++) space.forEach((s) => { if (!s.shown(out)) out[s.id] = cur[s.id]; });
  return out;
}
// One new set from the parents: one of them with one to three of its shown settings moved, or two
// of them mixed setting by setting, with one setting moved.
function mapChild(space, cur, parents, rand) {
  const a = mapPick(rand, parents).values, mixed = parents.length > 1 && rand() < MAP_MIX_SHARE;
  const child = Object.assign({}, a);
  if (mixed) { const b = mapPick(rand, parents).values; space.forEach((s) => { if (rand() < 0.5) child[s.id] = b[s.id]; }); }
  const draw = rand(), moves = mixed || draw < MAP_MOVES[0] ? 1 : draw < MAP_MOVES[1] ? 2 : 3, moved = new Set();
  for (let k = 0; k < moves; k++) {
    // A setting moves once: a second move could put it back.
    const open = space.filter(s => s.values.length > 1 && !moved.has(s.id) && s.shown(child));
    if (!open.length) break;
    const s = mapPick(rand, open);
    child[s.id] = mapOtherValue(s, child[s.id], rand);
    moved.add(s.id);
  }
  return mapSettled(space, cur, child);
}
// A set's neighbours as a plateau counts them, over the settings that show under it: each at the
// values near its own ({ s, v }), one at a time. A generator: a check mostly ends at the first
// neighbour not run yet.
function* mapMoves(space, values) {
  for (const s of space) {
    if (!s.shown(values)) continue;
    for (const v of s.near(values[s.id])) yield { s, v };
  }
}
// How well a checked set holds among its neighbours, from 0 to 1: the smaller of the share of its
// CAGR that the worst of them keeps, and of its max drawdown against the deepest of theirs.
function mapHolds(dot) {
  const cagrKept = dot.cagr > 0 ? Math.max(0, dot.flatCagr) / dot.cagr : 0;
  const ddKept = dot.flat.dd > 0 ? dot.r.dd / dot.flat.dd : 1;
  return Math.max(0, Math.min(1, cagrKept, ddKept));
}

// ---- The window's dots ----
// A result's CAGR, worked out once and kept with the runs (store.cagrs, by final value). It is a
// money-weighted rate found by halving, and a map opens on thousands of results: 4,500 of them
// took 0.66 s on each opening (2026-11-25, Late-week + overextended).
function mapCagr(job, r) {
  const kept = job.store.cagrs || (job.store.cagrs = new Map());
  if (!kept.has(r.final)) kept.set(r.final, job.cagrOf(r.final));
  return kept.get(r.final);
}
// A dot: { id (the set's key in the store, fitRunKey), n (its place among the dots, in the order they came),
// values, r: { final, dd }, cagr, differs (how many settings
// are not as they stand now), flat (its plateau judgement, fitFlatOf, once checked), flatCagr,
// waits (the first neighbour a check still lacks), mark (the dot as the chart takes it, mapMark) }.
// What a search may not change stays as it is: a kept run with another value for a frozen setting
// than job.base gives it is no dot. Nor is one that holds a fund left out (map.barred), but for the
// settings as they are: those are a dot apart (out: true) where they hold one or a frozen setting is
// at its stand-in in job.base, on no frontier and no twin of another. Two runs with the very
// same result are one dot, the one nearer to the settings as
// they are (a fit's runs can differ in a setting that does not show, which changes nothing).
//
// A map holds a hundred thousand dots and more, and this is called many times a second, so it goes
// over the new alone: the runs kept since its last call (the store lists them in the order they came,
// store.log; map.read is how many it has read), and for a check the dots that are new and the dots
// whose wait is over (map.waiting: the dots that wait for a run, by the run's key; map.woken: the runs
// that failed since the last call, which end a wait as a kept run does).
function mapSync(map) {
  const { job, dots } = map;
  if (!job) { map.picked = null; return; }
  const { store } = job, held = mapHeld(job), nowId = fitRunKey(store, job.cur), due = [];
  for (; map.read < store.log.length; map.read++) {
    const id = store.log[map.read], dot = mapTake(map, id, held, nowId);
    if (dot) due.push(dot);
    mapWake(map, id, due);
  }
  map.woken.splice(0).forEach(id => mapWake(map, id, due));
  // In the dots' own order, as a pass over every dot would check them.
  due.sort((a, b) => a.n - b.n).forEach((dot) => {
    if (dots.get(dot.id) !== dot) return;   // it gave way to its twin in this call
    if (!mapCheckDot(map, dot)) { mapWait(map, dot); return; }
    dot.mark.size = mapHolds(dot);
    map.checked.add(dot);
    mapPlace(map, dot, true);
    map.version++;
  });
  if (map.picked && !dots.has(map.picked)) map.picked = null;   // the picked dot gave way to its twin
}
// A kept run taken in: the dot it makes, or null where it makes none.
// held: the frozen settings' values (mapHeld); nowId: the key of the settings as they are.
function mapTake(map, id, held, nowId) {
  const { job, dots, byResult } = map, { cur, store } = job, kept = store.done.get(id), isNow = id === nowId;
  const holds = held.every(([h, value]) => String(kept.values[h]) === String(value));
  if (dots.has(id) || map.twins.has(id) || map.barred.has(id) || (!holds && !isNow)) return null;
  const out = !holds || job.space.some(s => fitLeftOut(s, kept.values[s.id]));
  if (out && !isNow) { map.barred.add(id); return null; }
  // A frozen setting at its stand-in is a setting changed too.
  const differs = out ? 0 : job.space.filter(s => String(kept.values[s.id]) !== String(cur[s.id])).length + held.filter(([h, value]) => String(value) !== String(cur[h])).length;
  const same = mapResultKey(kept.r), twin = out ? null : byResult.get(same);
  if (twin && twin.differs <= differs) { map.twins.add(id); return null; }
  if (twin) mapDrop(map, twin);
  const dot = Object.assign({ id, n: map.count++, values: kept.values, r: kept.r, cagr: mapCagr(job, kept.r), differs, flat: null, flatCagr: null, waits: null, away: null }, out ? { out: true } : {});
  // Its mark for the chart. A dot that takes its twin's place takes its mark too: the very same spot, so the
  // chart has nothing to paint. (As a new mark it would be wiped off under its pile and painted on top of it.
  // Measured on 13 December 2026 on Bare Four-way rotation: about fifty twins a redraw, up to 336, which
  // had the chart paint every dot again in a third of the redraws, 0.6 s each at 335,000 dots.)
  if (twin) dot.mark = Object.assign(twin.mark, mapMark(dot));
  else map.marks.push(dot.mark = mapMark(dot));
  dots.set(id, dot);
  if (!out) byResult.set(same, dot);
  mapPlace(map, dot, false);
  if (map.near) mapNearAdd(map.near, dot);
  map.version++;
  return dot;
}
// A dot gives way to its twin, a run with the very same result nearer to the settings as they are.
// Each list it was on is made again at its next reading: a frontier it held a place on, and the dots
// nearest the best. The checked sets' frontiers are made again every time, from the checked dots in
// the dots' own order: a place two of them tie for is held by the one checked first until a dot
// leaves, and from then on by the one that came first.
function mapDrop(map, dot) {
  map.dots.delete(dot.id);
  map.twins.add(dot.id);
  map.checked.delete(dot);
  if (map.near && map.near.includes(dot)) map.near = null;
  Object.entries(MAP_FRONTS).forEach(([name, front]) => {
    const places = map.places[name];
    if (places && (front.checked || places.some(place => place.item === dot))) map.places[name] = null;
  });
}
// A dot that lacks a neighbour for its check waits for that run (dot.waits, set by mapCheckDot).
function mapWait(map, dot) {
  const waiting = map.waiting.get(dot.waits);
  if (waiting) waiting.push(dot); else map.waiting.set(dot.waits, [dot]);
}
// A run has come, or failed: the dots that waited for it go on the list of those to check (due).
function mapWake(map, id, due) {
  const waiting = map.waiting.get(id);
  if (!waiting) return;
  map.waiting.delete(id);
  for (const dot of waiting) due.push(dot);
}
// A run failed while the map works: no check waits for it.
function mapFailed(map, id) {
  if (map.failed.has(id)) return;
  map.failed.add(id);
  map.woken.push(id);
}
// A dot is checked once every neighbour of its set has been run, or has failed: it then has its
// plateau judgement. Until then it remembers the first neighbour it waits for. True when this
// call checked it.
function mapCheckDot(map, dot) {
  const { store } = map.job, known = (id) => store.done.has(id) || map.failed.has(id);
  if (dot.flat || (dot.waits && !known(dot.waits))) return false;
  const moves = [];
  for (const move of mapMoves(map.space, dot.values)) {
    const id = fitRunKey(store, fitMoved(dot.values, move));
    if (!known(id)) { dot.waits = id; return false; }
    moves.push(Object.assign(move, { r: store.done.has(id) ? store.done.get(id).r : null }));
  }
  dot.flat = fitFlatOf(dot.r, moves);
  dot.flatCagr = mapCagr(map.job, dot.flat);
  dot.waits = null;
  return true;
}
const mapDotList = (map) => Array.from(map.dots.values());
const mapNowDot = (map) => (map.job ? map.dots.get(fitRunKey(map.job.store, map.job.cur)) : null) || null;
// ---- The best dot: the one that makes the most after MAP_BEST_YEARS ----
// The user (2026-11-26), with a write-up that scores a result by its recovery time: "I want a clear
// definition of the best strategy and worst one ... it should just highlight best strategy (with green
// color, that has the best ratio for this time penalty), from there also display the line, that will
// show which points are closest to best strategies". The years to earn back the max drawdown were the
// first measure. A ratio, it favoured dots near 0% drawdown ("Cagr 9% with 2.4% drawdown is much worse
// than cagr 42 with 32% drawdown"); asked which pairs tie, the user gave the rule that replaced it: "I
// think it's about 2.5 year period, suppose you got your drawdown at the start of year right away, so
// the best cagr is the one that fixes it in 2.5 years period or sooner and has the best cagr overall
// aftr that time passes". The same day: "let's use 5 years instead of 2.5 years for the best ratio", then "Let's put
// the limit to 7 years, instead of 5, so drawdown initially then 7 years and whichever has best cagr wins. Also make
// sure the cagr under 12 never wins".
// What $1 becomes after MAP_BEST_YEARS with the max drawdown (a share, 0.3) at the start and the CAGR
// (in percent) after it: (1 − dd) × (1 + CAGR)^years. The most is the best, the least the worst; under
// $1 the drawdown is not earned back in that time. Over 7 years 42% at a 32% drawdown makes $7.92, 9%
// at 2.4% $1.78.
function mapBestValue(cagr, dd) {
  return (1 - dd) * Math.pow(Math.max(0, 1 + cagr / 100), MAP_BEST_YEARS);
}
const mapDotValue = (dot) => mapBestValue(dot.cagr, dot.r.dd);
// A dot that can be the best: one with a CAGR of MAP_BEST_MIN_CAGR or more that holds no fund left out.
const mapCanBeBest = (dot) => dot.cagr >= MAP_BEST_MIN_CAGR && !dot.out;
// The dot that makes the most of those that can be the best (of two that make the same, the one that
// came first), or null with none: the head of the dots nearest the best.
const mapBestDot = (map) => mapNearBest(map)[0] || null;
// The curve of results that make `value` after MAP_BEST_YEARS: the CAGR it takes at a max drawdown of
// x percent, both in percent. It starts above zero, bends up gently and then steeply toward a 100%
// drawdown. Every dot lies on it or under it, the best one on it.
const mapTieCagr = (value) => (x) => (Math.pow(value / (1 - x / 100), 1 / MAP_BEST_YEARS) - 1) * 100;
function mapMoneyText(value) {
  return '$' + (value < 100 ? value.toFixed(2) : Math.round(value).toLocaleString('en-US'));
}
const mapValueText = (value) => `$1 becomes ${mapMoneyText(value)} after ${MAP_BEST_YEARS} years`;
const mapOwn = (dot) => dot.r, mapFlat = (dot) => dot.flat;
// A dot's result, and its worst among its neighbours, as the numbers show them: in tenths of a
// point. Two sets that read the same are one place on the frontier.
const mapShownOwn = (dot) => ({ final: Math.round(dot.cagr * MAP_SHOWN), dd: Math.round(dot.r.dd * 100 * MAP_SHOWN) });
const mapShownFlat = (dot) => ({ final: Math.round(dot.flatCagr * MAP_SHOWN), dd: Math.round(dot.flat.dd * 100 * MAP_SHOWN) });
// The map's four frontiers: of every set by its own result (own) and of the checked sets by
// their worst (flat), each also as the numbers show it (shownOwn, shownFlat).
const MAP_FRONTS = { own: { of: mapOwn, checked: false }, shownOwn: { of: mapShownOwn, checked: false }, flat: { of: mapFlat, checked: true }, shownFlat: { of: mapShownFlat, checked: true } };
// A new dot takes its place on the frontiers of every set; a dot just checked, on those of the checked sets.
// Not on a frontier that is being made again at its next reading (mapFronts), nor the settings as they are
// with a fund left out, which are on no frontier.
function mapPlace(map, dot, checked) {
  if (dot.out) return;
  Object.entries(MAP_FRONTS).forEach(([name, front]) => { if (front.checked === checked && map.places[name]) mapFrontAdd(map.places[name], dot, front.of(dot)); });
}
// The frontiers as lists of dots, read off once for each state of the dots (map.version). One that is to
// be made again (map.places holds null for it: at the start, and after a dot left, mapDrop) is made from
// the dots in their own order.
function mapFronts(map) {
  Object.entries(MAP_FRONTS).forEach(([name, front]) => {
    if (map.places[name]) return;
    const from = front.checked ? Array.from(map.checked).sort((a, b) => a.n - b.n) : mapDotList(map);
    map.places[name] = mapFrontPlaces(from.filter(dot => !dot.out), front.of);
    map.fronts = null;
  });
  if (!map.fronts || map.fronts.version !== map.version) {
    map.fronts = Object.assign({ version: map.version }, Object.fromEntries(Object.entries(map.places).map(([name, front]) => [name, front.map(place => place.item)])));
  }
  return map.fronts;
}
// What the frontiers read as: it changes when a round has moved one of them by an amount that shows.
const mapFrontMark = (map) => { const fronts = mapFronts(map), mark = (front, of) => front.map((dot) => { const o = of(dot); return o.dd + ':' + o.final; }).join(' ');
  return mark(fronts.shownOwn, mapShownOwn) + ' | ' + mark(fronts.shownFlat, mapShownFlat); };

// ---- Filling the map ----
// The sets new ones are bred from: the frontier, and the frontier of the checked sets by their
// worst result, so the sets that hold have offspring too.
const mapParents = (map) => { const fronts = mapFronts(map); return [...new Set(fronts.own.concat(fronts.flat))]; };
// The dots nearest the green line: of those that can be the best, the MAP_NEAR_BEST that make the most after
// MAP_BEST_YEARS, the most first, and of two that make the same the one that came first. The list is kept
// up one dot at a time (mapNearAdd in mapTake), and made again from every dot after one of its own left
// (mapDrop). It is the map's own list: a caller reads it and leaves it as it is.
function mapNearBest(map) {
  if (!map.near) { map.near = []; map.dots.forEach(dot => mapNearAdd(map.near, dot)); }
  return map.near;
}
// A dot takes its place among the dots nearest the green line, if it has one: after those that make as much.
function mapNearAdd(near, dot) {
  if (!mapCanBeBest(dot)) return;
  const value = mapDotValue(dot);
  let at = near.length;
  while (at && mapDotValue(near[at - 1]) < value) at--;
  if (at >= MAP_NEAR_BEST) return;
  near.splice(at, 0, dot);
  near.length = Math.min(near.length, MAP_NEAR_BEST);
}
// Up to `count` sets not run yet: a share (MAP_BEST_SHARE) bred from the dots nearest the green
// line, so the map looks above it most where it is likeliest to find a new best, the rest from the parents.
function mapBreed(map, rand, count) {
  const { job } = map, parents = mapParents(map), near = mapNearBest(map), sets = new Map();
  if (!parents.length) return [];
  const breed = (from, upTo) => {
    for (let tries = 0; sets.size < upTo && tries < count * MAP_BREED_TRIES; tries++) {
      const child = mapChild(map.space, job.base, from, rand), id = fitRunKey(job.store, child);
      if (!job.store.done.has(id) && !map.failed.has(id)) sets.set(id, child);
    }
  };
  if (near.length) breed(near, Math.round(count * MAP_BEST_SHARE));
  breed(parents, count);
  return Array.from(sets.values());
}
// ---- Pushing the best dot up ----
// The user (2026-11-26): "are we somehow able to drive mapping process to improve the best strategy
// in map", then of the green line: "by best I mean above this line", then "So we did not improve
// anything in finding the best variant quality wise. I am most interested in that". From the best
// dot the map climbs: each shown setting tries a few values along its list with the others held, the
// one that makes most after MAP_BEST_YEARS stays, until a pass moves nothing. Then, every round, a
// kick: a few of the best's settings moved at random, and a climb from there (since 13 December 2026
// only while that pays: "The push once the best has been climbed from", below). Measured against the
// map's earlier search (Fit's own, every value of every setting) in the benchmark of 2026-11-26
// (scratchpad search/bench.cjs, the same 20,000 runs each, the middle of three starts): 84-25 -
// Late-week + overextended $1,301 against $1,147, 84-25 - SOXL, TQQQ, QQQ $12,188 against $7,745,
// Min the same $569; after 2,000 runs $720 against $218 and $5,914 against $1,082. A dot climbed
// from, and where its climb rests, are kept with the runs (store.mapClimbed, with the free settings
// and the frozen values), so a map opened again does not climb from them again.
// A result under MAP_BEST_MIN_CAGR scores nothing: the search then climbs by the final value alone until it is over.
const mapBestRule = (job) => ({ goal: 'score', plateau: false, minFinal: -Infinity, maxDd: Infinity, scoreOf: (r) => { const cagr = mapCagr(job, r); return cagr >= MAP_BEST_MIN_CAGR ? mapBestValue(cagr, r.dd) : -Infinity; } });
// What a search stands on: the settings that are free, the frozen values and the funds left out.
const mapSearchKey = (job) => JSON.stringify([job.space.map(s => s.id), mapHeld(job), job.out]);
const mapClimbKey = (map, dot) => JSON.stringify([dot.id, mapSearchKey(map.job)]);
const mapClimbedOf = (job) => job.store.mapClimbed || (job.store.mapClimbed = new Set());
// The best dot while the map has not searched from it, else null.
function mapUnclimbedBest(map) {
  const best = mapBestDot(map);
  return best && !mapClimbedOf(map.job).has(mapClimbKey(map, best)) ? best : null;
}
// The values a climb tries for a setting from `own`: a number MAP_CLIMB_STEPS places either way along its
// list, a named choice every other value.
function mapClimbValues(s, own) {
  const x = s.number(own);
  if (x == null || s.numbered.length < 2) return s.values.filter(v => String(v) !== String(own));
  const k = d3.leastIndex(s.numbered, o => Math.abs(o.x - x));
  return MAP_CLIMB_STEPS.flatMap(d => [k - d, k + d]).filter(i => i >= 0 && i < s.numbered.length).map(i => s.numbered[i].v).filter(v => String(v) !== String(own));
}
const mapShuffled = (list, rand) => { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
// A climb from `values`: each shown setting in turn, in a random order, tries its climb values with the
// others held, and the one that scores higher than where the climb stands stays; until a pass moves
// nothing (or MAP_CLIMB_PASSES). Resolves to where it rests: { values, r }.
// A setting has a handful of tries and the climb waits for them before the next setting's, so a pool's
// workers stood idle a third of a climb, and the climb is three quarters of a map's time (13 December 2026:
// 242 of a round's 316 ms, the workers 63% busy in it). So while it waits, the tries of the settings that
// come next in the pass are asked for ahead of their turn, from where the climb stands: enough of them that
// every worker has a run (run.wide). A setting that moves the climb leaves the ones asked ahead of it as
// sets the map has run all the same, and its followers are tried again from the new place. The steps and
// their order are those of a climb that asks for nothing ahead; a job that makes one run at a time asks for none.
// wide: the runs it may have going at once. Climbs made side by side (mapPush) fill the pool between them and
// ask for nothing ahead (1).
async function mapStepClimb(map, measure, values, rand, wide = map.run.wide) {
  const { job, run } = map, rule = mapBestRule(job);
  const triesOf = (s, cur) => mapClimbValues(s, cur[s.id]).map(v => mapSettled(map.space, job.base, Object.assign({}, cur, { [s.id]: v })));
  const open = (s, cur) => s.values.length > 1 && s.shown(cur);
  // The runs this climb asked for that the map did not have, by key: counted when asking ahead, awaited at the end.
  const fresh = new Map();
  const ask = (set) => {
    const id = fitRunKey(job.store, set), unknown = !fresh.has(id) && !job.store.done.has(id), asked = measure(set);
    if (unknown) fresh.set(id, asked);
    return asked;
  };
  // The tries of the settings after place `from` of the pass, until `wide` of them are runs the map did not have.
  const askAhead = (order, from, cur) => {
    let ahead = 0;
    for (let k = from; k < order.length && ahead < wide; k++) {
      if (!open(order[k], cur)) continue;
      for (const set of triesOf(order[k], cur)) { ask(set); if (fresh.has(fitRunKey(job.store, set))) ahead++; }
    }
  };
  let cur = mapSettled(map.space, job.base, values), r = await measure(cur);
  for (let pass = 0; pass < MAP_CLIMB_PASSES && !run.stopped; pass++) {
    let moved = false;
    const order = mapShuffled(map.space, rand);
    for (let at = 0; at < order.length; at++) {
      const s = order[at];
      if (run.stopped) break;
      if (!open(s, cur)) continue;
      const tries = triesOf(s, cur), asked = tries.map(ask);
      if (wide > 1) askAhead(order, at + 1, cur);
      const results = await Promise.all(asked);
      let k = -1;
      results.forEach((x, i) => { if (fitBetter(rule, x, k < 0 ? r : results[k])) k = i; });
      if (k >= 0) { cur = tries[k]; r = results[k]; moved = true; }
    }
    if (!moved) break;
  }
  // The runs asked ahead and left behind by a move are the map's too: the climb ends when they have.
  await Promise.all(fresh.values());
  return { values: cur, r };
}
// A climb from a dot: it and where the climb rests are marked climbed from.
async function mapClimb(map, measure, from, rand) {
  const { job, run } = map, rest = await mapStepClimb(map, measure, from.values, rand);
  if (run.stopped) return;
  mapClimbedOf(job).add(mapClimbKey(map, from));
  mapClimbedOf(job).add(mapClimbKey(map, { id: fitRunKey(job.store, rest.values) }));
  mapSync(map);
}
// A kick from the best: MAP_KICK_SETTINGS of its shown settings moved at random, a number mostly to a value
// within MAP_KICK_REACH of its list's length of its own, else any value; then a climb from there.
function mapKicked(map, values, rand) {
  const out = Object.assign({}, values), [least, most] = MAP_KICK_SETTINGS, k = least + Math.floor(rand() * (most - least + 1));
  for (const s of mapShuffled(map.space.filter(t => t.values.length > 1 && t.shown(out)), rand).slice(0, k)) {
    const x = s.number(out[s.id]);
    if (x != null && s.numbered.length > 1 && rand() < MAP_KICK_NEAR) {
      const i = d3.leastIndex(s.numbered, o => Math.abs(o.x - x)), span = Math.max(2, Math.round(s.numbered.length * MAP_KICK_REACH));
      out[s.id] = s.numbered[Math.max(0, Math.min(s.numbered.length - 1, i + Math.round((rand() * 2 - 1) * span)))].v;
    } else out[s.id] = mapPick(rand, s.values);
  }
  return mapSettled(map.space, map.job.base, out);
}
// ---- The push once the best has been climbed from ----
// The user (2026-12-13), with the map of 10-25 - Min - Overextension + crash exit over 1984-2025 run twice
// side by side, one build 2.5 times the other's speed and its best the lower ($3.73 after 570,000 sets
// against $4.26 after 182,000): "as if we are running in the same place but faster", and "strategy haven't
// found anything in the last 80% of the run". Until then every round kicked the best and climbed from there.
// Measured that day on that map (scratchpad mapspeed, seven minutes a run, the best in what $1 makes):
//   Six runs came to rest on six hills: $3.88, $4.24 and $5.90 at 290 rounds, $4.17, $4.27 and $4.56 at
//   610 to 740 rounds. The quicker three stood still for their last 270 seconds, 450 to 500 rounds each.
//   Of 233 kicks from the best 6 came to rest above it, 13 on it and 169 on a hill more than a tenth lower.
//   The highest hill ($4.80 to $5.90) differs from the others in four settings that have to move together.
//   No kick reached it from another hill, nor a climb from any of 50 frontier sets, nor from the best of
//   400 sets with three or four neighbouring settings drawn at random (190 climbs from two hills).
//   A climb from a set drawn at random did, 3 times in 1,065, at 320 to 450 runs a climb. What such a set
//   scores before its climb says nothing: the two that reached it started under MAP_BEST_MIN_CAGR.
//   Two climbs side by side that ask for nothing ahead: 2.83 climbs a second on seven workers, against
//   1.93 for one that asks ahead (a move leaves the runs asked ahead of it behind) and 2.52 for three.
// So a round's climbs all kick the best until MAP_PUSH_STALL kicks in a row have brought no new best. From
// then on a climb kicks the best with a chance of MAP_PUSH_STALL over that count of kicks, which falls as
// the kicks go on bringing nothing, and starts elsewhere otherwise (MAP_PUSH_TURNS). 'far': a climb from a
// set drawn at random; where it rests is kept as a hill when it has a score. 'hill': a kick from one of the
// kept hills, the higher the likelier, and the hill moves to where that climb rests when it scores higher.
// A hill that overtakes the best is the best from then on, and the best it overtook is kept as a hill. The
// hills (the MAP_HILLS highest) and the count of kicks are kept with the runs (store.mapPush) for the
// settings that are free, as the climbed dots are.
// The kicks do not end after the first few: on Bare Four-way rotation over 2010-2025 the best of the search
// before this one came at its 57th kick, the 56 before it having brought nothing (three runs of three). A
// first build that left the best after 10 kicks for one climb in four reached that best by 63,000 sets in
// two runs of four and by 260,000 in all four, against 34,000 before.
function mapPushOf(map) {
  const { store } = map.job, all = store.mapPush || (store.mapPush = new Map()), key = mapSearchKey(map.job);
  if (!all.has(key)) all.set(key, { best: null, was: null, own: null, since: 0, turn: 0, hills: [] });
  return all.get(key);
}
// A hill: where a climb came to rest, { values, r, score (by the best's rule), result (its key among the dots) }.
const mapHill = (rule, rest) => ({ values: rest.values, r: rest.r, score: rest.r ? rule.scoreOf(rest.r) : -Infinity, result: rest.r ? mapResultKey(rest.r) : null });
// A set drawn at random: every free setting at any of its values.
function mapAnySet(map, rand) {
  const any = Object.assign({}, map.job.base);
  map.space.forEach((s) => { if (s.values.length > 1) any[s.id] = mapPick(rand, s.values); });
  return mapSettled(map.space, map.job.base, any);
}
// One of the hills, highest first: the first half the time, the second a quarter, and so on.
function mapPickHill(hills, rand) {
  let at = 0;
  while (at < hills.length - 1 && rand() < 0.5) at++;
  return hills[at];
}
// A round's climbs when the best has been climbed from: as many side by side as keep the pool busy.
async function mapPush(map, measure, rand) {
  const best = mapBestDot(map);
  if (!best) return false;
  const { job, run } = map, push = mapPushOf(map), rule = mapBestRule(job);
  if (push.best !== best.id) {
    // A new best. Put there by a hill of this push, the best before it goes on as a hill.
    if (push.was && push.own === mapResultKey(best.r)) push.hills.push(push.was);
    Object.assign(push, { best: best.id, since: 0 });
  }
  push.was = mapHill(rule, best);
  const hills = push.hills.filter(hill => hill.result !== push.was.result).sort((a, b) => b.score - a.score);
  const climbs = Math.max(1, Math.round(run.wide / MAP_CLIMB_WORKERS));
  const turns = Array.from({ length: climbs }, () => {
    if (push.since < MAP_PUSH_STALL || rand() < MAP_PUSH_STALL / push.since) { push.since++; return { from: mapKicked(map, best.values, rand) }; }
    const turn = MAP_PUSH_TURNS[push.turn++ % MAP_PUSH_TURNS.length];
    const hill = turn === 'hill' && hills.length ? mapPickHill(hills, rand) : null;
    return { elsewhere: true, hill, from: hill ? mapKicked(map, hill.values, rand) : mapAnySet(map, rand) };
  });
  const rests = await Promise.all(turns.map(turn => mapStepClimb(map, measure, turn.from, rand, climbs > 1 ? 1 : run.wide)));
  if (run.stopped) return false;
  let over = null;   // the highest rest above the best that no kick from the best itself made
  turns.forEach((turn, i) => {
    const rest = mapHill(rule, rests[i]);
    mapClimbedOf(job).add(mapClimbKey(map, { id: fitRunKey(job.store, rest.values) }));
    if (!turn.elsewhere || rest.score === -Infinity) return;
    if (!turn.hill) hills.push(rest);
    else if (rest.score > turn.hill.score) Object.assign(turn.hill, rest);
    if (rest.score > push.was.score && !(over && over.score >= rest.score)) over = rest;
  });
  push.own = over ? over.result : null;
  const kept = new Set();
  push.hills = hills.sort((a, b) => b.score - a.score).filter(hill => !kept.has(hill.result) && kept.add(hill.result)).slice(0, MAP_HILLS);
  mapSync(map);
  return true;
}
// The next frontier set to check: an unchecked one of the frontier as the numbers show it; first
// those that beat the settings as they are on both counts; of them the one furthest on the plot
// from every checked set (each axis taken against the frontier's spread), so the checks spread
// over the frontier before they fill it in. null when the whole frontier is checked.
function mapNextCheck(map) {
  const front = mapFronts(map).shownOwn, now = mapNowDot(map);
  const open = front.filter(dot => !dot.flat);
  if (!open.length) return null;
  const { checked } = map;
  const spread = (of) => Math.max(d3.max(front, of) - d3.min(front, of), 1e-9), across = spread(d => d.r.dd), up = spread(d => d.cagr);
  const gap = (dot) => (checked.size ? d3.min(checked, c => Math.hypot((dot.r.dd - c.r.dd) / across, (dot.cagr - c.cagr) / up)) : Infinity);
  const beats = now ? open.filter(dot => dot.r.final > now.r.final && dot.r.dd < now.r.dd) : [];
  return d3.greatest(beats.length ? beats : open, gap);
}
// A step from a checked set toward a steadier one: the setting its weakest neighbour moved
// (spot: flat.low or flat.deep), put at its nearest value from which that weak value is out of
// reach, on the far side of the set's own value. null when the setting has no such value.
function mapStepAway(map, dot, spot) {
  const s = map.space.find(o => o.id === spot.id), own = s.number(dot.values[s.id]), weak = s.number(spot.value);
  const far = s.numbered.filter(o => (own > weak ? o.x > own : o.x < own) && !s.near(o.v).some(v => String(v) === String(spot.value)));
  const to = d3.least(far, o => Math.abs(o.x - own));
  return to ? mapSettled(map.space, map.job.base, Object.assign({}, dot.values, { [s.id]: to.v })) : null;
}
// The next set to check for the checked sets' own frontier (the one "Plateau" draws): a step
// away from the weakest neighbour of a set on it, the sets with the highest worst CAGR first.
// Values alone, as the set may not have been run. null when every such step has been checked.
function mapNextSteadier(map) {
  const front = mapFronts(map).shownFlat.slice().sort((a, b) => b.flat.final - a.flat.final);
  for (const dot of front) {
    // A set's two steps are worked out once: they follow from its check alone.
    dot.away = dot.away || [dot.flat.low, dot.flat.deep].map((spot) => { const values = spot && mapStepAway(map, dot, spot); return values && { values, id: fitRunKey(map.job.store, values) }; }).filter(Boolean);
    const step = dot.away.find(({ id }) => !map.failed.has(id) && !map.twins.has(id) && !(map.dots.has(id) && map.dots.get(id).flat));
    if (step) return step.values;
  }
  return null;
}
// A set and its neighbours run, so that it can be checked (mapCheckDot).
const mapCheck = (map, values, measure) => Promise.all([measure(Object.assign({}, values))]
  .concat(Array.from(mapMoves(map.space, values), move => measure(fitMoved(values, move)))));
// The key of a result among the dots (two sets with the very same result are one dot).
const mapResultKey = (r) => r.final + '|' + r.dd;
// What a search's result is kept under, with the runs (store.mapFits): the settings it could
// change, where each stood when it started, and the plan. A fit starts from the settings as they
// are, so one from another start is another search.
// The frozen settings' values a job stands on, [[id, value]], those that hold a fund left out at their
// stand-ins (job.base): a code strategy keeps one store of runs whatever they are, so a map's dots, its
// searches and its end are each for these values.
const mapHeld = (job) => { const free = new Set(job.space.map(s => s.id)); return Object.entries(job.base).filter(([id]) => !free.has(id)); };
const mapPlanKey = (job, plan) => JSON.stringify([job.space.map(s => [s.id, job.base[s.id]]), plan, mapHeld(job), job.out]);
// The results of the searches run so far on these runs, by mapPlanKey: a result's key among the
// dots (mapResultKey), or null where nothing met the limit.
const mapFitsOf = (job) => job.store.mapFits || (job.store.mapFits = {});
const mapSearched = (map, plan) => mapPlanKey(map.job, plan) in mapFitsOf(map.job);
// One of the map's searches (map.plans), run on its own runs with nothing set on the strategy.
// Its result is kept with the runs, so a window opened later on the same choices has it without
// searching. run.fit is what fitSearch keeps its progress in; it stops with the map.
async function mapFitStage(map, measure, plan) {
  const { job, run } = map, rule = fitRuleOf(plan, map.floor), space = fitSpaceOf(plan, job.space), cur = Object.assign({}, job.base);
  if (plan.round) space.forEach((s) => { cur[s.id] = s.snap(cur[s.id]); });
  run.fit = { get stopped() { return run.stopped; }, stage: 1, stages: plan.goal === 'dd' ? 2 : 1, phase: 'rounds', round: 1, done: 0, total: 0, base: 0, span: 1 };
  const best = await fitSearch(run.fit, space, cur, { rule, measure, cagrOf: job.cagrOf });
  if (run.stopped) return;
  mapSync(map);
  // Nothing met the limit: there is no result to mark.
  mapFitsOf(job)[mapPlanKey(job, plan)] = fitReached(rule, best) ? mapResultKey(job.store.done.get(fitRunKey(job.store, cur)).r) : null;
}
// The map filling itself: see the head of this file. over() says when to hold: Stop, or the
// window closed. Resolves to true when it is done: nothing left to check and no frontier moved
// for MAP_STALL_ROUNDS rounds, or every set there is has been run. map.run carries what the
// progress reads: step ('star', 'fit', 'rounds'), star { done, all }, searched, fit and stalled.
async function mapFill(map, measure, over) {
  const { job, space, run } = map, { cur, base } = job, rand = mapRandom(job.store.done.size + 1);
  run.step = 'star';
  // The settings as they are, and where the search starts: the same set unless they hold a fund left out.
  await Promise.all([cur, base].map(values => measure(Object.assign({}, values))));
  const star = space.filter(s => s.shown(base)).map(s => s.values.filter(v => String(v) !== String(base[s.id])).map(v => Object.assign({}, base, { [s.id]: v })));
  run.star = { done: 0, all: d3.sum(star, sets => sets.length) };
  for (const sets of star) {
    if (over()) return false;
    await Promise.all(sets.map(measure));
    run.star.done += sets.length;
  }
  // From the best dot, a climb for one above the green line, and again from what it finds: first, so the
  // best is pushed up early. The first step's runs are made dots here, not left to the redraw's ticker: a
  // first step quicker than a tick (or a run with no ticker, as the benchmark's) would find no best.
  run.step = 'best';
  mapSync(map);
  for (let best = mapUnclimbedBest(map); best; best = mapUnclimbedBest(map)) {
    await mapClimb(map, measure, best, rand);
    if (over()) return false;
  }
  if (map.ask) {
    run.step = 'fit';
    run.searched = 0;
    for (const plan of map.plans) {
      if (!mapSearched(map, plan)) await mapFitStage(map, measure, plan);
      if (over()) return false;
      run.searched++;
    }
  }
  // The rounds below came to their end before on these settings and this plan (in its other shape, or from another start): only the searches were missing.
  if (job.store.mapDone === map.doneKey) return true;
  run.step = 'rounds';
  while (!over()) {
    mapSync(map);
    const before = mapFrontMark(map);
    // The dot the column shows is checked ahead of everything else: the clicked one, else the best.
    const shown = map.picked ? map.dots.get(map.picked) : mapBestDot(map);
    if (shown && !shown.flat) await mapCheck(map, shown.values, measure);
    if (over()) return false;
    const sets = mapBreed(map, rand, MAP_BREED);
    await Promise.all(sets.map(measure));
    if (over()) return false;
    mapSync(map);
    const onFrontier = mapNextCheck(map);
    if (onFrontier) await mapCheck(map, onFrontier.values, measure);
    if (over()) return false;
    mapSync(map);
    const steadier = mapNextSteadier(map);
    if (steadier) await mapCheck(map, steadier, measure);
    if (over()) return false;
    mapSync(map);
    // A new best, from the bred sets or the checks: a climb from it; else the round's push (mapPush).
    const climbed = mapUnclimbedBest(map);
    if (climbed) await mapClimb(map, measure, climbed, rand);
    else await mapPush(map, measure, rand);
    if (over()) return false;
    mapSync(map);
    const quiet = !onFrontier && !steadier && !climbed && mapFrontMark(map) === before;
    run.stalled = quiet ? run.stalled + 1 : 0;
    if (run.stalled >= MAP_STALL_ROUNDS || (quiet && !sets.length)) return true;   // no set left to breed: every set there is has been run
  }
  return false;
}
// How far a map filling itself has come, in percent: the first step, the search, then the share
// of the frontier that is checked and the quiet rounds that end it. It never goes back (map.most).
function mapPercent(map) {
  const { run } = map, P = MAP_PROGRESS;
  const star = !run.star ? 0 : run.star.all ? run.star.done / run.star.all : 1;
  const share = () => {
    if (run.step === 'star') return P.star * star;
    if (run.step === 'fit') return P.star + P.fit * (run.searched + (run.fit ? fitPercent(run.fit) / 100 : 0)) / map.plans.length;
    if (run.step === 'best') return P.star;
    const front = mapFronts(map).shownOwn, checks = front.length ? front.filter(mapFlat).length / front.length : 1;
    return P.star + P.fit + (1 - P.star - P.fit - P.stall) * checks + P.stall * run.stalled / MAP_STALL_ROUNDS;
  };
  map.most = Math.max(map.most, Math.min(99, Math.floor(100 * share())));
  return map.most;
}
// Work on a map: it filling itself ('fill'), or the check of a picked dot while it is held
// ('check'). It opens the job's runs, keeps the window following them and closes them at the
// end. A run that fails while the work goes on is remembered (map.failed), so a check does
// not wait for it. A map that is not the open window's (a day's map of js/daily-fit.js) is
// worked on the same way and draws nothing.
async function mapWork(map, kind, work) {
  if (map.run || !map.job) return;
  const { job } = map, run = map.run = { kind, stopped: false, step: null, star: null, searched: 0, fit: null, stalled: 0, measure: null, close: null, wide: 1, ended: null };
  const show = () => { if (_map === map) showMap(); };
  const runs = job.start(() => !run.stopped);
  if (!(runs.wide >= 1)) throw new Error('Map: the job does not say how many runs it makes at once (wide)');
  run.close = runs.close;
  run.wide = runs.wide;
  run.measure = (values) => runs.measure(values).then((r) => { if (!r && !run.stopped) mapFailed(map, fitRunKey(job.store, values)); return r; });
  const ticker = setInterval(() => { mapSync(map); show(); }, MAP_REDRAW_MS);
  run.ended = work(run.measure, () => run.stopped).catch((e) => { console.error('Map: the run stopped on an error', e); }).then(() => {
    clearInterval(ticker);
    runs.close();
    map.run = null;
    if (_map !== map) return;
    mapSync(map);
    showMap();
  });
  show();
  await run.ended;
}
// The map fills itself; a map that comes to its end is marked as done for the settings that were free and the search it ran (map.doneKey).
const startMapFill = (map) => mapWork(map, 'fill', async (measure, over) => { if (await mapFill(map, measure, over)) map.job.store.mapDone = map.doneKey; });
// Done: the rounds came to their end (store.mapDone), every search of this window has its result, and the best dot has been searched from.
const mapIsDone = (map) => !!map.job && map.job.store.mapDone === map.doneKey && (!map.ask || map.plans.every(plan => mapSearched(map, plan))) && !mapUnclimbedBest(map);
// Stop the window's work and wait for it to wind down.
function stopMapWork(map) {
  const { run } = map;
  if (!run) return Promise.resolve();
  run.stopped = true;
  run.close();
  return run.ended;
}

// ---- The window ----
// The window's job and dots, from the settings, the frozen ones and the kept runs as they are now,
// and the searches it will run (setMapPlan). found: what fitJobFor gave for the key ({} for years
// that end before they start and money that is not set, which have no job); period: the head's years and
// money (fitPeriodOf), which the job was made for.
function setMapJob(map, found, period) {
  const job = found.job || null;
  Object.assign(map, { job, frozen: !!found.frozen, stop: mapStopOf(period), space: job ? job.space.map(mapSetting) : [], on: fitOnNote(period),
    dots: new Map(), byResult: new Map(), twins: new Set(), barred: new Set(), failed: new Set(), version: 0, fronts: null, most: 0, drawn: null,
    places: Object.fromEntries(Object.keys(MAP_FRONTS).map(name => [name, null])), read: 0, count: 0, waiting: new Map(), woken: [], checked: new Set(), near: null, marks: [],
    funds: fitFundsOf(map.key) });
  // Buy and hold TQQQ over the same years with the same money (the user, 2026-11-25: "also include
  // buy hold tqqq point as yellow in the map, for given period whatever was drawdown and cagr").
  const hold = job ? window.previewBhTqqq(period) : null;
  map.hold = hold && hold.final > 0 ? hold : null;
  setMapPlan(map, period);
  mapSync(map);
  if (map.el) setDailyFit(map);   // the window's map: the daily fits of the same choices (js/daily-fit.js)
}
// The searches a map runs, from the kept choices as they are now (fitChoices): their plan without
// "fewest settings", and on Cliff the same plan on a plateau after it.
function setMapPlan(map, period) {
  const { job } = map, plan = Object.assign(fitPlanOf(fitChoices()), { fewest: false });
  const floor = job ? fitFloorFor(map.key, plan, job.cagrOf, period) : { lacking: true };
  Object.assign(map, { floor: floor.floor || null, ask: !floor.lacking,
    // What a done map goes with: the settings that were free, the plan whatever its shape (the rounds do not depend on the shape), the frozen settings' values, and the funds left out.
    doneKey: job ? job.space.map(s => s.id).join(',') + '|' + JSON.stringify(Object.assign({}, plan, { plateau: null })) + '|' + JSON.stringify(mapHeld(job)) + '|' + job.out : '',
    plans: plan.plateau ? [plan] : [plan, Object.assign({}, plan, { plateau: true })] });
}
const mapTipIcon = (tip) => `<span class="info-icon" tabindex="0" data-tip-wide data-tip="${_escHtml(tip)}">ⓘ</span>`;
// The head names the strategy and the years it is mapped on, in two year dropdowns (the user,
// 2026-11-26: "also can you make sure we also have year filters for the map?"), then the money it
// is mapped with, in two boxes (the user, 2026-12-12: "can you add entry and monthly contribution
// here too"; "Fit money" in js/saved-configs.js). No boxes while a strategy's own deposits are the
// money (fitMoneyOf gives none).
// choices: the kept choices (fitChoices), which the years and the money are part of.
// Each year has its calendar button for an exact day (fitYearPickHtml); a day picked or dropped
// writes the two dropdowns again (showMapYears), since a dropdown with a day reads as that day.
const mapYearsHtml = (choices) => `${fitYearPickHtml(FIT_YEAR_ENDS[0], choices)} to ${fitYearPickHtml(FIT_YEAR_ENDS[1], choices)}`;
const showMapYears = (map) => { map.el.querySelector('.map-years').innerHTML = mapYearsHtml(fitChoices()); };
function buildMapWindowHtml(key, choices) {
  return `<div class="modal-backdrop" data-map-close></div>`
    + `<div class="modal-content fit-window map-window" role="dialog" aria-modal="true" aria-label="Map">`
    + `<div class="fit-window-head"><h3 class="map-title">${MAP_VIEWS.map.title}</h3>${mapTipIcon(MAP_TIP)}<span class="fit-window-name">${_escHtml(fitKeyName(key))}</span>`
    + `<span class="map-years">${mapYearsHtml(choices)}</span>`
    + (fitMoneyOf(choices, key) ? `<span class="map-money">${FIT_MONEY.map(part => fitMoneyBoxHtml(part, choices)).join('')}</span>` : '')
    + `<button type="button" class="modal-close" data-map-close aria-label="Close">×</button></div>`
    + `<div class="fit-window-body map-body"><div class="map-main"><div class="map-chart"></div>`
    + `<div class="map-legend">${MAP_LEGEND.map(key => `<span class="map-key"><i class="map-key-${key.mark}"></i>${_escHtml(key.name)}${key.tip ? mapTipIcon(key.tip) : ''}</span>`).join('')}</div>`
    + `<div class="map-start" hidden></div><div class="daily-fit" hidden></div></div>`
    + `<div class="map-side"><div class="map-detail"></div></div></div>`
    + `<div class="fit-window-foot map-foot"><span class="map-status"><span class="map-count"></span>${mapTipIcon(MAP_RUN_TIP)}</span>`
    + `<button type="button" class="map-link-btn" data-map-link title="${_escHtml(MAP_LINK_TIP)}" aria-label="Share">${document.getElementById('analytics-share').innerHTML}</button>`
    + `<button type="button" class="fit-run-btn map-run-btn" data-map-run></button></div></div>`
    + `<div class="map-tip" hidden></div>`;
}
// ---- The map in a share link ----
// The user (2026-11-25): "make sure that map view is linkable, so when I share the link and
// other people open it it will start processing accordingly". An open map rides in the page's
// share link (shareConfig, js/controls.js) as `mp`, whose map it is (a panel by its name, a
// saved strategy by its place among those the link carries, as `spc` names the open panel), and
// `mc`, the kept choices it runs on (fitChoices). What is frozen travels as it always did: a
// strategy's ticks with the strategy, a panel's in `fz`. The runs themselves do not travel: the
// reader's map starts from nothing and fills itself.
// shared: the strategies the link carries, in its order. Null with no map open, or one of a
// strategy the link leaves out (a hidden one).
function mapShareParams(shared) {
  if (!_map) return null;
  const at = fitIsPanel(_map.key) ? _map.key.slice(6) : shared.findIndex(c => c.id === _map.key);
  return at === -1 ? null : { mp: String(at), mc: fitChoicesShareParam() };
}
// On arrival (js/init.js): the link's choices are taken for this visit, and the map opens as soon
// as its strategy can be mapped. A code strategy's settings come back with its first run, so the
// way in is tried again until then, for a minute at most; a reader who opened a map by hand
// meanwhile is left alone.
const MAP_LINK_WAIT = { everyMs: 250, tries: 240 };
function openSharedMap(key, choicesText) {
  if (fitIsPanel(key) && !FIT_PANELS[key.slice(6)]) throw new Error('The link names a map of an unknown panel: ' + key.slice(6));
  if (choicesText) useSharedFitChoices(choicesText);
  let tries = 0;
  const attempt = () => {
    if (_map) return;
    openMapWindow(key, true);
    if (!_map && ++tries < MAP_LINK_WAIT.tries) setTimeout(attempt, MAP_LINK_WAIT.everyMs);
  };
  attempt();
}
// What stops a map before any run, in the words the chart shows: years (or exact days) that end before they start,
// or money that is no amount. null when nothing does.
const mapStopOf = (period) => (!period ? null : period.inverted ? (period.entryDay || period.exitDay ? MAP_INVERTED_DAYS_TEXT : MAP_INVERTED_TEXT) : period.money && period.money.bad ? MAP_MONEY_TEXT : null);
// What fitJobFor gives for the key on these years and this money, or {} (no job, the window still opens) while
// something stops the map: the head's dropdowns and boxes are the way to set it right.
const mapJobFor = (key, period) => (mapStopOf(period) ? {} : fitJobFor(key, period));
// Opened by the Fit button, with nothing running, on its two choices as two cards (showMapStart; the user,
// 2026-12-14: "when I click fit, in the modal show two rectangles options, one pointing to normal fit, another
// pointing to fit every day part"), and nothing else of the window while both can run (showMap). A card starts
// its fit (startMapRun). start: the map is
// shown and fills itself at once, as a share link's does (openSharedMap), unless it was done before on the
// same choices.
function openMapWindow(key, start) {
  // Before the prices are loaded there is no period to read: nothing to map yet (openSharedMap tries again).
  if (!quarterlyData) return;
  const choices = fitChoices(), period = fitPeriodOf(choices, key), found = mapJobFor(key, period);
  if (!found) return;   // nothing to map: no such strategy, no setting with a choice, or the chart not drawn yet
  closeMapWindow();
  const el = document.createElement('div');
  el.className = 'modal fit-modal map-modal';
  const map = _map = { el, key, picked: null, chart: null, run: null, view: start ? 'map' : START_VIEW, daily: null };
  el.innerHTML = buildMapWindowHtml(key, choices);
  document.body.appendChild(el);
  document.body.classList.add('modal-open');
  el.addEventListener('click', onMapWindowClick);
  el.addEventListener('change', onMapWindowChange);
  document.addEventListener('keydown', _mapWindowKey, true);
  setMapJob(map, found, period);
  showMap();
  if (start && !mapIsDone(map)) startMapFill(map);
}
async function closeMapWindow() {
  const map = _map;
  if (!map) return;
  _map = null;
  map.el.remove();
  [map.chart, map.dailyChart].filter(Boolean).forEach(chart => chart.release());   // else the page keeps every closed window's charts, dots and boxes
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', _mapWindowKey, true);
  await Promise.all([stopMapWork(map), stopDailyFit(map)]);
}
// Escape closes the window alone: the key stops here, so the panel under it stays open. With the
// calendar of an exact day open, it closes that alone.
function _mapWindowKey(e) {
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  if (!window.closeDatePicker()) closeMapWindow();
}
// ---- The window's two runs ----
// Fit and Fit every day (MAP_VIEWS): each says in a line what it will do on the head's years as they stand,
// or why it cannot. The window opens on them as two cards (showMapStart), and a card shows its view and
// starts its run. From then on the foot's button belongs to the view on the screen: it runs it, goes on with
// a run that was stopped, or stops it. There is no menu of the two in the window (the user, 2026-12-15, of the
// menu the button used to open, once the cards were there: "the fuck is this, did not I say to not t have");
// the other run is reached by opening the window again.
const START_VIEW = 'start', DAILY_VIEW = 'daily';
function mapRunItems(map) {
  const period = fitPeriodOf(fitChoices(), map.key), tried = map.dots.size, off = map.stop || (map.frozen ? MAP_FROZEN_TEXT : null);
  const on = period && period.text ? period.text : 'the chart\'s period';
  const fit = off ? { off } : { text: mapIsDone(map) ? `Done: ${tried.toLocaleString('en-US')} tried on ${on}.` : `The best settings for ${on}.${tried ? ` Goes on from ${tried.toLocaleString('en-US')} tried.` : ''}` };
  return [Object.assign({ id: 'map' }, fit), Object.assign({ id: DAILY_VIEW }, dailyFitItem(map))];
}
// The window as it opens: the two runs as two cards, each a button with its name and its line under it.
// Written only when a line changes (a year picked in the head changes what each will run). True when every
// card can run: the cards then stand alone (showMap).
function showMapStart(map) {
  const items = mapRunItems(map), html = items.map(item => `<button type="button" class="map-start-card" data-map-start="${item.id}"${item.off ? ' disabled' : ''}>`
    + `<b>${_escHtml(MAP_VIEWS[item.id].name)}</b><span>${_escHtml(item.off || item.text)}</span></button>`).join('');
  if (map.startHtml !== html) {
    map.startHtml = html;
    map.el.querySelector('.map-start').innerHTML = html;
  }
  return items.every(item => !item.off);
}
// A run's view, and its run unless that is done.
function startMapRun(map, view) {
  map.view = view;
  hideMapTip();
  showMap();
  if (view === DAILY_VIEW) startDailyFit(map);
  else if (!mapIsDone(map)) startMapFill(map);
}
// What runs in the window now: 'map' (the map filling itself), 'daily', or null.
const mapRunning = (map) => (map.run && map.run.kind === 'fill' ? 'map' : dailyFitRunning(map) ? DAILY_VIEW : null);
// The foot's button: it stops what runs, else it runs the view on the screen.
function onMapRunButton(map) {
  const running = mapRunning(map);
  if (running === 'map') stopMapWork(map);
  else if (running === DAILY_VIEW) stopDailyFit(map);
  else startMapRun(map, map.view);
}
function onMapWindowClick(e) {
  const map = _map, on = (selector) => e.target.closest(selector);
  if (!map) return;
  if (on('[data-map-close]')) { closeMapWindow(); return; }
  if (on('[data-map-run]')) { onMapRunButton(map); return; }
  const start = on('[data-map-start]');
  if (start) { startMapRun(map, start.getAttribute('data-map-start')); return; }
  if (onDailyFitClick(map, on)) return;   // the daily view's own buttons (js/daily-fit.js)
  if (on('[data-map-link]')) { shareConfig(true); return; }   // the page's share link, which names the open map (mapShareParams), to the share sheet where there is one
  if (on('[data-map-clear]')) { pickMapDot(null); return; }
  if (on('[data-map-use]')) { useMapDot(map); return; }
  const dayButton = on('[data-fit-day]');
  if (dayButton) pickMapDay(map, dayButton);
}
// The calendar for an end's exact day, opened by the button beside its year. A day picked there,
// or dropped at its foot, is kept with the choices (fitDayTarget), shows in the head and runs the map again.
function pickMapDay(map, button) {
  const end = FIT_YEAR_ENDS.find(e => e.id === button.getAttribute('data-fit-day'));
  window.openDatePicker(fitDayTarget(end, map.key, () => { if (_map !== map) return; showMapYears(map); redoMap(map); }), button);
}
// A dot picked on the chart (null: none). Unchecked, it is checked ahead of the others: a map
// filling itself takes its neighbours into its queue at once; a held one runs them alone.
async function pickMapDot(id) {
  const map = _map, dot = id ? map.dots.get(id) : null;
  map.picked = id;
  hideMapTip();
  if (dot && !dot.flat && map.run && map.run.kind === 'fill') mapCheck(map, dot.values, map.run.measure);
  showMap();
  if (map.run && map.run.kind === 'check') await stopMapWork(map);
  if (!dot || dot.flat || _map !== map || map.picked !== id) return;
  await mapWork(map, 'check', measure => mapCheck(map, dot.values, measure));
}
// The dot the column on the right shows, and Use puts on the strategy: the clicked one; until one is clicked the best
// (the user, 2026-11-26: "when strategy search is happening, make sure by default best is chosen on the right"); before
// any dot, the settings as they are. null while every setting is frozen (no job) or before the first run.
function mapShownDot(map) {
  if (!map.job) return null;
  return (map.picked ? map.dots.get(map.picked) : null) || mapBestDot(map) || mapNowDot(map);
}
// The shown set put on the strategy, with a note under Settings as a fit leaves one (the user, 2026-11-26, of Use with
// the best shown and no dot clicked: "this happens when I click use, but If I select green and then click it works").
// The note's line is kept with the strategy until Reset to default, and lists every setting off its default
// (setFitNoteText, fitOverridesOf in js/saved-configs.js).
function useMapDot(map) {
  const { job } = map, dot = mapShownDot(map), now = mapNowDot(map);
  // Every setting the dot has another value for: the free ones it changed and the frozen ones at their stand-ins.
  const changed = job.settings.filter(s => s.id in dot.values && String(dot.values[s.id]) !== String(job.cur[s.id]));
  if (!changed.length) return;
  const one = (text, was) => (was ? was + ' → ' : '') + text;
  const moved = `CAGR ${one(fitCagrText(job.cagrOf, dot.r), now && fitCagrText(job.cagrOf, now.r))}, max drawdown ${one(fitDdText(dot.r), now && fitDdText(now.r))}`;
  job.apply(dot.values, changed);
  setFitNoteText(job.key, `${map.on}From the map: ${changed.length} setting${changed.length > 1 ? 's' : ''} changed. ${moved}.${dot.flat ? ' ' + mapWorstText(job, dot) : ''}`);
  closeMapWindow();
  render();
}

// ---- What the window shows ----
// The chart, the picked dot's lines and the foot: all that moves while a map fills.
function showMap() {
  const map = _map, { view } = map;
  map.el.querySelector('.map-title').textContent = MAP_VIEWS[view].title;
  Object.entries({ '.map-start': START_VIEW, '.map-chart': 'map', '.map-legend': 'map', '.daily-fit': DAILY_VIEW }).forEach(([part, its]) => { map.el.querySelector(part).hidden = view !== its; });
  // On the opening cards the years, the money, the column and the foot wait for a card to be picked (the user,
  // 2026-12-14, of those parts there: "don't need to show this at this point"). A card that cannot run brings
  // the years, the money and the column back: what stops it is set right in them (a year, an amount, a tick
  // under Freeze). The foot's button runs a view, and the cards are none: it stays away.
  const cards = view === START_VIEW, alone = cards && showMapStart(map);
  map.el.classList.toggle('is-cards', cards);
  map.el.classList.toggle('is-alone', alone);
  if (view === DAILY_VIEW) showDailyFit(map); else if (view === 'map') drawMap();
  showMapDetail();
  showMapFoot();
}
// Where a dot stands, and where its worst result among its neighbours does, in percent.
const mapOwnAt = (dot) => ({ x: dot.r.dd * 100, y: dot.cagr });
const mapFlatAt = (dot) => ({ x: dot.flat.dd * 100, y: dot.flatCagr });
// A dot as the chart takes it: one object for the dot's life, which the chart knows again at the next
// drawing and so paints once (js/settings-map-chart.js). A tested dot's size is how it holds: it is set
// when the dot is checked (mapSync). The chart is given the marks in the order their dots came
// (map.marks), a dot that took its twin's place standing where the twin stood (mapTake).
const mapMark = (dot) => Object.assign({ id: dot.id, size: dot.flat ? mapHolds(dot) : null }, mapOwnAt(dot));
function drawMap() {
  const map = _map, box = map.el.querySelector('.map-chart');
  if (!map.chart) {
    map.chart = new SettingsMapChart().container(box).linkLabel(MAP_WORST_LABEL)
      .hitRadius(window.matchMedia('(pointer: coarse)').matches ? MAP_HIT_PX.coarse : MAP_HIT_PX.fine)
      .onHover(showMapTip).onLeave(hideMapTip)
      // A click on a dot picks it. A click on empty plot does nothing: a pick is let go with the column's Clear
      // (the user, 2026-11-25: "make sure click can be discarded explicitly via button and not by empty area click on chart").
      .onPick((dot) => { if (dot) pickMapDot(dot.id); });
  }
  // Asked for many times a second while the map fills itself: drawn again only when the dots, the pick or the room changed.
  const width = box.getBoundingClientRect().width;
  const state = [map.version, map.picked, width, window.innerHeight, map.frozen, !!map.run].join('|');
  if (map.drawn === state) return;
  map.drawn = state;
  const picked = map.picked ? map.dots.get(map.picked) : null;
  mapPlot(map, map.chart)
    .svgHeight(Math.round(Math.max(MAP_CHART_MIN, Math.min(width * MAP_CHART_SHARE, window.innerHeight - MAP_CHART_CHROME))))
    .picked(picked ? picked.id : null)
    // The picked set tied to its worst result among its neighbours.
    .link(picked && picked.flat ? mapFlatAt(picked) : null)
    .emptyText(map.stop || (map.frozen ? MAP_FROZEN_TEXT : map.run ? 'Mapping…' : MAP_IDLE_TEXT))
    .render();
}
// A map on a chart: its dots (a tested one sized by how it holds), the line through the ones with
// the highest CAGR, the settings as they are, the best dot with the curve of results as good, and
// buy & hold TQQQ.
function mapPlot(map, chart) {
  const now = mapNowDot(map), best = mapBestDot(map), { hold } = map;
  return chart
    .data(map.marks)
    .frontier(mapFronts(map).own.map(mapOwnAt))
    .now(now ? mapOwnAt(now) : null)
    .tie(best ? mapTieCagr(mapDotValue(best)) : null)
    // Named places: the best dot in green and buy & hold TQQQ in yellow.
    .flags([].concat(best ? Object.assign({ id: 'best', kind: 'best', label: MAP_BEST_LABEL }, mapOwnAt(best)) : [],
      hold ? { id: 'hold', kind: 'hold', label: MAP_HOLD_LABEL, x: hold.dd * 100, y: map.job.cagrOf(hold.final) } : []));
}
// A set's worst result among its neighbours, in the words the window uses: short and plain (the user, 2026-11-26, of
// "Worst case with one setting 10% off: ...": "easy to understand words, just barely").
const mapWorstText = (job, dot) => `A setting ${MAP_NEAR_PCT}% off: at worst CAGR ${fitCagrText(job.cagrOf, dot.flat)}, max drawdown ${fitDdText(dot.flat)}.`;
// A dot's numbers on hover: its own, its worst case once checked, and how many settings it changes.
function showMapTip(point, event) {
  const map = _map, dot = map.dots.get(point.id), { cagrOf } = map.job;
  placeMapTip(map, `<b>CAGR ${fitCagrText(cagrOf, dot.r)} · max drawdown ${fitDdText(dot.r)}</b>`
    + (dot.flat ? `<span>worst case: ${fitCagrText(cagrOf, dot.flat)} · ${fitDdText(dot.flat)}</span>` : '')
    + `<span>${dot === mapBestDot(map) ? 'best: ' : ''}${mapValueText(mapDotValue(dot))}</span>`
    + `<span>${dot.differs ? dot.differs + ' setting' + (dot.differs > 1 ? 's' : '') + ' changed' : 'your settings now'}</span>`, event);
}
// The window's tip with these lines, beside the pointer and inside the screen.
function placeMapTip(map, html, event) {
  const tip = map.el.querySelector('.map-tip');
  tip.innerHTML = html;
  tip.hidden = false;
  const GAP = 14, box = tip.getBoundingClientRect();
  const left = event.clientX + GAP + box.width > window.innerWidth ? event.clientX - GAP - box.width : event.clientX + GAP;
  tip.style.left = Math.max(4, left) + 'px';
  tip.style.top = Math.max(4, Math.min(window.innerHeight - box.height - 4, event.clientY + GAP)) + 'px';
}
function hideMapTip() {
  if (_map) _map.el.querySelector('.map-tip').hidden = true;
}
// Beside the chart, in a column that scrolls by itself (under it on a narrow screen): a set's
// numbers, its worst case, and the whole strategy as its Settings read, which is the Freeze list
// too: a tick box on each value a search can change (redoMap). The set is the dot that was
// clicked, a value it changes struck through with the new one beside it, with Use and Clear
// (which lets the dot go); until one is clicked, the best dot (the settings as they are before any). The user (2026-11-25), of the search's result picked for
// the reader when it came in: "make sure this does not open without clicking, it appeared
// sudden", and "display clicked strategy it's own scrollable container on the right". Written
// only when it changes: it is asked for many times a second while a map fills, and a button
// rebuilt under the pointer would lose its click.
function showMapDetail() {
  const map = _map, box = map.el.querySelector('.map-detail'), html = mapDetailHtml(map);
  if (map.detailHtml === html) return;
  map.detailHtml = html;
  box.innerHTML = html;
}
function mapDetailHtml(map) {
  const { job } = map;   // none while every setting is frozen: the column is then the Freeze list alone
  // Only the map's own view shows a dot: on the opening cards and the daily fits the column is the Freeze and Leave out lists alone.
  const plain = map.view !== 'map', picked = job && !plain && map.picked ? map.dots.get(map.picked) : null, dot = plain ? null : mapShownDot(map);
  const free = new Map(job ? job.space.map(s => [s.id, s]) : []);
  const settings = fitSettings(map.key), byId = new Map(settings.map(s => [s.id, s])), choices = fitFreezeChoices(map.key);
  // A value as it is, or where the dot changes it the one it has now struck through with the dot's
  // beside it. One a search can change carries a tick box: ticked, it is frozen (Freeze).
  // After it: a free setting's most (fitMax), or the stand-in a frozen one runs at (job.base).
  const value = (slot) => {
    const s = free.get(slot.id), setting = byId.get(slot.id);
    const text = !dot || !s || String(dot.values[s.id]) === String(job.cur[s.id]) ? `<span class="map-value">${_escHtml(slot.value)}</span>`
      : `<s class="map-old">${_escHtml(slot.value)}</s> <b class="map-new">${_escHtml(s.text(dot.values[s.id]))}</b>`;
    const swap = job && !s && slot.id in job.base && String(job.base[slot.id]) !== String(job.cur[slot.id]) ? job.settings.find(x => x.id === slot.id) : null;
    const after = s && s.over !== undefined ? ` <span class="fit-freeze-note">up to ${_escHtml(s.text(s.over))}</span>`
      : swap ? ` <span class="fit-freeze-note" title="Left out, so the map runs it as this.">→ ${_escHtml(swap.text(job.base[slot.id]))}</span>` : '';
    return setting ? fitFreezeValueHtml(map.key, setting, fitFrozen(choices, setting), text, 'data-map-freeze-id') + after : text + after;
  };
  const best = dot ? mapBestDot(map) : null;
  const notes = !dot ? [] : [dot.differs ? '' : 'Your settings now.', dot.out ? MAP_OUT_NOW_TEXT : '',
    best && dot !== best ? `Not the best: $1 ends at ${mapMoneyText(mapDotValue(dot))}, the best's at ${mapMoneyText(mapDotValue(best))}.` : '',
    dot.flat ? mapWorstText(job, dot) : (picked || dot === best) && map.run ? `Testing it with each setting ${MAP_NEAR_PCT}% off…` : ''].filter(Boolean);
  const changed = fitFreezeChanged(settings, choices);
  // A section shown only while a setting holds (#145's market states), and the settings in it, are listed while they show now or at this dot.
  const cfg = savedConfigs.find(c => c.id === map.key), schema = cfg ? getCustomSchema(cfg) : [];
  const nowValues = Object.fromEntries(schema.filter(sp => sp && sp.id != null).map(sp => [sp.id, fitStored(customParamValue(cfg, sp))]));
  const shownAt = (sp) => fitShownWith(schema, sp, nowValues) || (!!dot && fitShownWith(schema, sp, Object.assign({}, nowValues, dot.values)));
  // A dot other than the settings now: each number with the one now struck through before it, as its settings are
  // below (the user, 2026-11-27: "can you also do a strikethrough from current/now variant for cagr and max drawdown?").
  const now = dot && dot.differs ? mapNowDot(map) : null;
  const figure = (text, nowText) => (now && nowText !== text ? `<span class="map-figure"><s class="map-old">${nowText}</s> <b class="map-new">${text}</b></span>` : `<b>${text}</b>`);
  return (dot ? `<div class="map-detail-head"><span>CAGR ${figure(fitCagrText(job.cagrOf, dot.r), now && fitCagrText(job.cagrOf, now.r))}, max drawdown ${figure(fitDdText(dot.r), now && fitDdText(now.r))}</span>`
    + (dot.differs ? '<button type="button" class="map-use-btn" data-map-use>Use</button>' : '')
    + (picked ? '<button type="button" class="map-clear-btn" data-map-clear>Clear</button>' : '') + '</div>' : '')
    + notes.map(note => `<div class="map-near">${_escHtml(note)}</div>`).join('')
    // The strategy's name over its settings, so the column copied as text says whose they are (the user,
    // 2026-11-27: "make sure name is also displayed just above freeze, so I can easliy copu paste").
    + `<div class="map-name">${_escHtml(fitKeyName(map.key))}</div>`
    + `<div class="map-strategy"><div class="map-freeze-head"><b>Freeze</b>${mapTipIcon(MAP_FREEZE_TIP)}<span class="fit-freeze-notice">${fitFreezeNotice(changed)}</span></div>`
    + buildFitStrategyHtml(map.key, value, shownAt) + '</div>' + mapOutHtml(map);
}
// The Leave out list under Freeze: the funds the strategy's settings list (map.funds), a tick box each. A
// ticked fund is left out of the search (fitOutFunds). '' for a strategy whose settings list no fund.
function mapOutHtml(map) {
  if (!map.funds.length) return '';
  const out = fitOutFunds(fitChoices()), left = map.funds.filter(fund => out.has(fund)).length;
  return `<div class="map-strategy map-out"><div class="map-freeze-head"><b>Leave out</b>${mapTipIcon(MAP_OUT_TIP)}<span class="fit-freeze-notice">${left ? left + ' left out' : ''}</span></div>`
    + map.funds.map(fund => `<label class="fit-freeze-value"><input type="checkbox" data-map-out="${_escHtml(fund)}"${out.has(fund) ? ' checked' : ''}>${_escHtml(fund.toUpperCase())}</label>`).join(' ') + '</div>';
}
// The frozen settings or the years changed: the map is worked out again for the settings that are
// free now, on the years picked now. The user (2026-11-25): "I want freeze component to also
// appear, in the map component, in place of strategy, just add a checkbox that will freeze a
// specific setting and then map will rerun/reevaluate". What is running stops; the dots that
// keep every frozen setting as it is stay (a code strategy's runs are kept whatever is frozen; a
// panel's start over), and the map fills itself again unless it was done for these settings and
// years. A strategy's runs are kept for one set of years (fitRunStore): other years start the map
// over, and so does going back to years mapped before.
// Years that end before they start have nothing to map: the chart says so until they are set right.
// Changes made in a row: the last one's turn is the one that goes on.
// Since the window opens with nothing running (2026-12-14) a change starts nothing by itself: what
// was running when it came (map.rerun: the map or the daily fits) runs again on the new choices.
async function redoMap(map) {
  const turn = map.turn = (map.turn || 0) + 1;
  map.rerun = map.rerun || mapRunning(map);
  await Promise.all([stopMapWork(map), stopDailyFit(map)]);
  if (_map !== map || map.turn !== turn) return;
  const period = fitPeriodOf(fitChoices(), map.key), rerun = map.rerun;
  map.rerun = null;
  setMapJob(map, mapJobFor(map.key, period), period);
  showMap();
  if (rerun === DAILY_VIEW) startDailyFit(map);
  else if (rerun && map.job && !mapIsDone(map)) startMapFill(map);
}
// A tick on a value in the column freezes its setting, an empty box lets the map change it, and a
// frozen setting's dropdown sets it on the strategy. A year picked in the head is kept with the
// choices (keepFitChoices), so the next map opens on it, and drops that end's exact day
// (fitChoicesWithYear); so are an amount typed in the head, as
// typed (one that is no amount is marked, and the chart says what is missing), and a fund ticked
// under Leave out (setFitOutFund). Each runs the map again.
function onMapWindowChange(e) {
  const map = _map, box = e.target.closest('[data-map-freeze-id]'), year = e.target.closest('[data-fit-year]'), set = e.target.closest('[data-fit-set-id]'), fund = e.target.closest('[data-map-out]');
  const money = e.target.closest('[data-fit-money]');
  if (!map || onDailyFitChange(map, e)) return;   // the daily view's own choice (js/daily-fit.js) runs nothing again
  if (money) {
    const typed = money.value.trim();
    keepFitChoices(Object.assign(fitChoices(), { [money.getAttribute('data-fit-money')]: typed }));
    money.toggleAttribute('aria-invalid', fitAmountOf(typed) === null);
    redoMap(map);
    return;
  }
  if (fund) {
    setFitOutFund(fund.getAttribute('data-map-out'), fund.checked);
    redoMap(map);
    return;
  }
  if (set) {
    setFitSettingValue(map.key, set.getAttribute('data-fit-set-id'), set.value);
    redoMap(map);
    return;
  }
  if (year) {
    const before = fitChoices(), after = fitChoicesWithYear(before, year.getAttribute('data-fit-year'), year.value);
    keepFitChoices(after);
    if (FIT_YEAR_ENDS.some(end => before[end.day] !== after[end.day])) showMapYears(map);   // a dropped day leaves its dropdown
    redoMap(map);
    return;
  }
  if (!box) return;
  setFitFrozen(map.key, fitSettings(map.key).find(s => s.id === box.getAttribute('data-map-freeze-id')), box.checked);
  redoMap(map);
}
// The foot: how far the shown view has come (the combinations the map has tried, or the daily
// fits made), what its run does (the ⓘ), and the button. While a fit runs the button shows its
// progress and stops it; otherwise it reads Run and runs the view on the screen: its title says what
// that is, or why it cannot, and a map that is done has nothing left to run.
function showMapFoot() {
  const map = _map, button = map.el.querySelector('[data-map-run]'), tried = map.dots.size, running = mapRunning(map), daily = map.view === DAILY_VIEW;
  const done = mapIsDone(map) && running !== 'map';
  map.el.querySelector('.map-count').textContent = daily ? dailyFitCountText(map) : map.view === 'map' && tried ? `${tried.toLocaleString('en-US')} tried${done ? '. Done.' : ''}` : '';
  map.el.querySelector('.map-status .info-icon').setAttribute('data-tip', daily ? DAILY_RUN_TIP : MAP_RUN_TIP);
  const pct = running === 'map' ? mapPercent(map) : running ? dailyFitPercent(map) : 0;
  button.textContent = running === 'map' ? `Mapping ${pct}% · Stop` : running ? `${dailyFitRunText(map)} · Stop` : 'Run';
  button.classList.toggle('running', !!running);
  button.style.setProperty('--fit-pct', pct + '%');
  const item = running ? null : mapRunItems(map).find(it => it.id === map.view);
  button.title = item ? item.off || item.text : '';
  button.disabled = (!!map.run && !running) || (!!item && (!!item.off || (item.id === 'map' && done)));   // a picked dot is being checked; or nothing to run
}
