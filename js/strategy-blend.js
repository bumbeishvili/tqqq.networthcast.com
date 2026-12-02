// The Strategy blend's rule, shared by the header's blend (js/strategy-library.js slMixMarkup) and the library's
// Strategy blend entry (its history, built by js/strategy-library.js buildBlendSeries and handed to code strategies
// as data.blend). Browser: plain globals. Node: module.exports, for the tests.
//
// The rule (the user, 2026-12-01, after the 1984 test of the blend: "Yes switch please"): at each close every
// strategy is scored over the last 1, 1.5 and 2 years by its return above its own cash interest, divided by how much
// it swings day to day (the mean and the deviation of its daily log growth). The 5 best of each window make a list;
// each list is a third of the blend, split evenly between its 5, and the blend holds what they hold after that close.
// It replaced the top 5 by plain return over the last 2, 4 and 8 weeks, which lost 15% a year in 2000-2009 with a 95%
// fall (62% a year 1984-2025); this one made 113% a year with a 39% fall (scratchpad blend84/, 2026-12-01). A
// strategy sitting in cash scores 0: its return is its cash interest.

const BLEND_WINDOWS = [252, 378, 504];   // closes: about 1, 1.5 and 2 years
const BLEND_TOP = 5;
// A variance under this is a strategy that did not move (cash the whole window): its deviation is taken as this
// floor's root, so its score stays finite.
const BLEND_MIN_VARIANCE = 1e-12;

// Holdings { h, cash } as parts of their value at close `idx` of `data` (the latest by default): [[fund, part]], cash
// as 'cash'. null when a held fund has no close there or the cash is under zero: parts that would not add up to the
// value. Cash within half a cent of zero is none: float residue (Bare volatility targeting carried -$0.0000000009 for
// 21 closes of September 2025, which left it out of the blend for two years, found 2026-12-01).
const BLEND_CASH_RESIDUE = 0.005;
function blendHoldingParts(end, data, idx = data.dates.length - 1) {
  const values = Object.entries(end.h).filter(([, shares]) => shares > 0).map(([fund, shares]) => [fund, shares * (data[fund] ? data[fund][idx] : NaN)]);
  if (Math.abs(end.cash) >= BLEND_CASH_RESIDUE) values.push(['cash', end.cash]);
  if (!values.every(([, value]) => value >= 0)) return null;
  const total = values.reduce((sum, [, value]) => sum + value, 0);
  return total > 0 ? values.map(([fund, value]) => [fund, value / total]) : null;
}

// A strategy's track over the closes `from` to the last of `data`, from its holdings through time (`controls`,
// [{ date, h, cash }], the last one on or before a close standing at it) and its cash interest (percent a year):
// its holdings parts at each close (`part[fund][k]`, `known[k]`, for close from + k) and prefix sums of its daily log
// growth from each close to the next at those parts, cash at its interest (`s1`, `s2`), with a count of the closes
// whose growth is unknown (`bad`: no parts there, or growth not above zero).
function blendTrack(controls, cashRate, data, from = 0) {
  const T = data.dates.length, n = T - from;
  const funds = [...new Set(controls.flatMap(c => Object.keys(c.h).filter(f => c.h[f] > 0)))];
  const part = Object.fromEntries(funds.map(f => [f, new Float64Array(n)]));
  const known = new Uint8Array(n), s1 = new Float64Array(n + 1), s2 = new Float64Array(n + 1), bad = new Int32Array(n + 1);
  const cashDay = Math.pow(1 + cashRate / 100, 1 / 252);
  let ci = -1;
  for (let k = 0; k < n; k++) {
    const t = from + k;
    while (ci + 1 < controls.length && controls[ci + 1].date <= data.dates[t]) ci++;
    const parts = ci >= 0 ? blendHoldingParts(controls[ci], data, t) : null;
    let g = NaN;
    if (parts) {
      known[k] = 1;
      for (const [f, p] of parts) if (f !== 'cash') part[f][k] = p;
      if (t + 1 < T) g = parts.reduce((sum, [f, p]) => sum + p * (f === 'cash' ? cashDay : data[f][t + 1] / data[f][t]), 0);
    }
    const ok = g > 0 && isFinite(g), x = ok ? Math.log(g) : 0;
    s1[k + 1] = s1[k] + x; s2[k + 1] = s2[k] + x * x; bad[k + 1] = bad[k] + (ok ? 0 : 1);
  }
  return { from, funds, part, known, s1, s2, bad, cashLog: Math.log(1 + cashRate / 100) / 252 };
}

// A track's window of L closes to close t: { ret, score }, its return and its score; null when its parts at t or its
// growth on any close of the window is unknown. The score is rounded to 12 decimals: two strategies that held the same
// over the whole window score the same, though their running sums, which differ before it, leave noise in the 16th
// digit, and a tie must go to the library's order (blendShares).
function blendWindowAt(track, t, L) {
  const k = t - track.from;
  if (k - L < 0 || k >= track.known.length || !track.known[k] || track.bad[k] - track.bad[k - L] > 0) return null;
  const sum = track.s1[k] - track.s1[k - L], mean = sum / L;
  const variance = Math.max((track.s2[k] - track.s2[k - L]) / L - mean * mean, BLEND_MIN_VARIANCE);
  return { ret: Math.exp(sum) - 1, score: Math.round((mean - track.cashLog) / Math.sqrt(variance) * 1e12) / 1e12 };
}

// The blend from each item's windows ({ windows: { [L]: { ret, score } } }, items in the library's order; an item with
// none, null): for each window the BLEND_TOP best scores (ties in that order), each list 1/BLEND_WINDOWS.length of the
// blend, split evenly. Returns each item's share and the windows whose list it made (`topIn`), in the items' order.
function blendShares(items) {
  const out = items.map(() => ({ share: 0, topIn: new Set() }));
  const ranked = items.map((item, i) => [item, i]).filter(([item]) => item.windows);
  if (!ranked.length) return null;
  for (const L of BLEND_WINDOWS) {
    const best = [...ranked].sort((a, b) => b[0].windows[L].score - a[0].windows[L].score).slice(0, BLEND_TOP);
    for (const [, i] of best) { out[i].share += 1 / best.length / BLEND_WINDOWS.length; out[i].topIn.add(L); }
  }
  return out;
}

// An item's windows at close t from its track: { [L]: { ret, score } } over BLEND_WINDOWS, null unless all are known.
function blendWindowsAt(track, t) {
  const windows = {};
  for (const L of BLEND_WINDOWS) {
    const w = blendWindowAt(track, t, L);
    if (!w) return null;
    windows[L] = w;
  }
  return windows;
}

// The blend at every close of `data` from the strategies' tracks (each { n, name, track } with its track from close 0,
// in the library's order): `parts[fund]` (its part of the blend after each close), `known` (whether the blend exists
// there), and `picks` (the strategies in it, [[n, share]], largest first). Made empty by blendSeriesStart and filled a
// stretch of closes at a time by blendSeriesFill, so the page can pause between stretches; blendSeries does both.
function blendSeriesStart(strategies, data) {
  const T = data.dates.length, funds = [...new Set(strategies.flatMap(s => s.track.funds))];
  return { length: T, lastDate: data.dates[T - 1], funds, parts: Object.fromEntries(funds.map(f => [f, new Float64Array(T)])),
    known: new Uint8Array(T), picks: new Array(T).fill(null), names: Object.fromEntries(strategies.map(s => [s.n, s.name])) };
}
// Closes `from` to `to` (not included) of the series.
function blendSeriesFill(series, strategies, from, to) {
  for (let t = from; t < to; t++) {
    const shares = blendShares(strategies.map(s => ({ windows: blendWindowsAt(s.track, t) })));
    if (!shares) continue;
    series.known[t] = 1;
    const list = [];
    shares.forEach(({ share }, i) => {
      if (!(share > 0)) return;
      const track = strategies[i].track;
      for (const f of track.funds) series.parts[f][t] += share * track.part[f][t];
      list.push([strategies[i].n, share]);
    });
    series.picks[t] = list.sort((a, b) => b[1] - a[1]);
  }
  return series;
}
const blendSeries = (strategies, data) => blendSeriesFill(blendSeriesStart(strategies, data), strategies, 0, data.dates.length);

// ---- The built history on this page (the browser; js/strategy-library.js builds it) ----
// { series (blendSeries' result plus builtAt, the time it was built, leftOut, the strategies that failed to run, and
//   starred, the same for the starred strategies alone, with the library numbers it took as members),
//   version: the data version (_customDataVersion) its prices are from, data and span: the data and the closes it ran
//   on, starredTracks: the starred strategies' tracks by number, for the next star }. null until built.
let _blendBuilt = null;
// The history as a code strategy reads it (data.blend, js/saved-configs.js buildCustomData): the built one while it
// covers exactly these dates, else null, and the strategy says to build it.
function blendDataFor(dates) {
  const s = _blendBuilt && _blendBuilt.series;
  return s && s.length === dates.length && s.lastDate === dates[dates.length - 1] ? s : null;
}
// Whether code reads the blend's history: such a strategy runs again once it is built again (customBlendStamp).
const codeReadsBlend = (code) => /\bdata\.blend\b/.test(code || '');

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BLEND_WINDOWS, BLEND_TOP, BLEND_MIN_VARIANCE, blendHoldingParts, blendTrack, blendWindowAt, blendWindowsAt, blendShares, blendSeriesStart, blendSeriesFill, blendSeries, blendDataFor, codeReadsBlend };
}
