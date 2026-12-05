// The blends' rule, one for every blend: the header's (js/strategy-library.js slMixMarkup, of whichever set its
// dropdown picks) and the library's Strategy blend entry (its history, built by js/strategy-library.js buildBlendSeries
// and handed to code strategies as data.blend). Browser: plain globals. Node: module.exports, for the tests.
//
// The rule (the user, 2026-12-05: "I want the blending rule to be the same for all of them, so find the most
// consistent and robust rule"): at the first close of each month, for each of the last 1, 2 and 3 years, the 5
// strategies with the best return over it make a list. Each list is a third of the blend, split between its 5 by how
// little they swing day to day: each a part in proportion to 1 / the deviation of its daily log growth over that
// window, so one that swings half as much gets twice the part. Until the next month's first close each part grows with
// its strategy. Returns count cash at each strategy's own interest.
// Of 2,019 rules tried on three sets (the header blend's members, the Bare strategies, the 7-21 copies) over
// 1990-1999, 2000-2006, 2010-2017, 2018-2025 and 2026, fifteen cells (scratchpad blend721/robust-sets.cjs,
// robust-family.cjs), it had the best worst, lower-quartile and mean rank, and its neighbours on the grid (top 3 or 8,
// 1, 1.5 and 2 years) ranked close behind. It replaced two rules: the header's (at every close, the top 5 over 1, 1.5
// and 2 years by return above cash over swing) and the Bare blend's (weekly, the top 20 over 21 closes by return
// above cash over the swing of the down days).

const BLEND_WINDOWS = [252, 504, 756];   // closes: about 1, 2 and 3 years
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
// growth from each close to the next at those parts, cash at its interest (`s1`, `s2`; and `lg`, that growth itself,
// 0 where unknown, for a part's growth between picks), with a count of the closes whose growth is unknown (`bad`: no
// parts there, or growth not above zero).
function blendTrack(controls, cashRate, data, from = 0) {
  const T = data.dates.length, n = T - from;
  const funds = [...new Set(controls.flatMap(c => Object.keys(c.h).filter(f => c.h[f] > 0)))];
  const part = Object.fromEntries(funds.map(f => [f, new Float64Array(n)]));
  const known = new Uint8Array(n), s1 = new Float64Array(n + 1), s2 = new Float64Array(n + 1), lg = new Float64Array(n), bad = new Int32Array(n + 1);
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
    s1[k + 1] = s1[k] + x; s2[k + 1] = s2[k] + x * x; lg[k] = x; bad[k + 1] = bad[k] + (ok ? 0 : 1);
  }
  return { from, funds, part, known, s1, s2, lg, bad, cashLog: Math.log(1 + cashRate / 100) / 252 };
}

// A track's window of L closes to close t: { ret, score, swing }, its return, the rule's score (the window's log
// growth) and its swing (the deviation of its daily log growth, at least BLEND_MIN_VARIANCE's root); null when its
// parts at t or its growth on any close of the window is unknown. The score is rounded to 12 decimals: two strategies
// that held the same over the whole window score the same, though their running sums, which differ before it, leave
// noise in the 16th digit, and a tie must go to the library's order (blendShares).
function blendWindowAt(track, t, L) {
  const k = t - track.from;
  if (k - L < 0 || k >= track.known.length || !track.known[k] || track.bad[k] - track.bad[k - L] > 0) return null;
  const sum = track.s1[k] - track.s1[k - L], mean = sum / L;
  const variance = Math.max((track.s2[k] - track.s2[k - L]) / L - mean * mean, BLEND_MIN_VARIANCE);
  return { ret: Math.exp(sum) - 1, score: Math.round(sum * 1e12) / 1e12, swing: Math.sqrt(variance) };
}

// The pick from each item's windows ({ windows: { [L]: { ret, score, swing } } }, items in the library's order; an
// item with none, null): for each window the BLEND_TOP best scores (ties in that order), each list
// 1/BLEND_WINDOWS.length of the blend, split between its members in proportion to 1 / swing. Returns each item's share
// and the windows whose list it made (`topIn`), in the items' order.
function blendShares(items) {
  const out = items.map(() => ({ share: 0, topIn: new Set() }));
  const ranked = items.map((item, i) => [item, i]).filter(([item]) => item.windows);
  if (!ranked.length) return null;
  for (const L of BLEND_WINDOWS) {
    const best = [...ranked].sort((a, b) => b[0].windows[L].score - a[0].windows[L].score).slice(0, BLEND_TOP);
    const steady = best.map(([item]) => 1 / item.windows[L].swing), sum = steady.reduce((a, x) => a + x, 0);
    best.forEach(([, i], k) => { out[i].share += steady[k] / sum / BLEND_WINDOWS.length; out[i].topIn.add(L); });
  }
  return out;
}
// The first close of a month, when the blend picks again: one whose month differs from the close before's.
const blendNewMonth = (dates, t) => t === 0 || dates[t].slice(0, 7) !== dates[t - 1].slice(0, 7);
// The close the blend last picked at, on or before close t: the first close of t's month.
function blendPickClose(dates, t) {
  let r = t;
  while (!blendNewMonth(dates, r)) r--;
  return r;
}
// A track's growth from close r to close t: its parts held from each close to the next, cash at its interest.
function blendGrowth(track, r, t) {
  let x = 0;
  for (let u = r; u < t; u++) x += track.lg[u - track.from];
  return Math.exp(x);
}
// The blend at a close between picks, from each item's windows at the close it last picked at and its growth since
// ({ windows, grow }, in the library's order): each one's share then, grown with it and taken as a part of the whole,
// with `picked`, its share at the pick, and `topIn`, the windows whose list it made. null when none was known then.
function blendSharesAt(items) {
  const picked = blendShares(items);
  if (!picked) return null;
  const total = picked.reduce((a, x, i) => a + x.share * items[i].grow, 0);
  return picked.map((x, i) => ({ share: x.share * items[i].grow / total, picked: x.share, topIn: x.topIn }));
}

// An item's windows at close t from its track: { [L]: { ret, score, swing } } over BLEND_WINDOWS, null unless all are
// known.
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
// there), and `picks` (the strategies in it as last picked, [[n, share at the pick]], largest first). Made empty by
// blendSeriesStart and filled a stretch of closes at a time by a blendFiller, so the page can pause between stretches;
// blendSeries does both.
function blendSeriesStart(strategies, data) {
  const T = data.dates.length, funds = [...new Set(strategies.flatMap(s => s.track.funds))];
  return { length: T, lastDate: data.dates[T - 1], funds, parts: Object.fromEntries(funds.map(f => [f, new Float64Array(T)])),
    known: new Uint8Array(T), picks: new Array(T).fill(null), names: Object.fromEntries(strategies.map(s => [s.n, s.name])) };
}
// A filler of a series over closes `from` to `to` (not included), as the rule goes: at the first close of each month
// (and at the first close any strategy is known) the pick, the strategies' shares (blendShares); between, each share
// grows with its strategy from the close before and the shares are taken as parts of their whole again. It keeps the
// shares from one stretch of closes to the next, so one filler fills one series. `picks` at a close are the strategies
// as last picked, with their shares then: the list changes only when they change.
function blendFiller(dates) {
  let weights = null, picks = null;
  return (series, strategies, from, to) => {
    for (let t = from; t < to; t++) {
      const shares = !weights || blendNewMonth(dates, t) ? blendShares(strategies.map(s => ({ windows: blendWindowsAt(s.track, t) }))) : null;
      if (shares) {
        weights = shares.map(x => x.share);
        picks = strategies.map((s, i) => [s.n, weights[i]]).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
      } else if (!weights) continue;   // no strategy known yet: no blend
      else {
        let sum = 0;
        strategies.forEach((s, i) => { if (weights[i] > 0) { weights[i] *= Math.exp(s.track.lg[t - 1 - s.track.from]); sum += weights[i]; } });
        for (let i = 0; i < weights.length; i++) weights[i] /= sum;
      }
      series.known[t] = 1;
      strategies.forEach((s, i) => { if (weights[i] > 0) for (const f of s.track.funds) series.parts[f][t] += weights[i] * s.track.part[f][t]; });
      series.picks[t] = picks;
    }
    return series;
  };
}
const blendSeries = (strategies, data) => blendFiller(data.dates)(blendSeriesStart(strategies, data), strategies, 0, data.dates.length);

// ---- The sets the blends can be of (js/strategy-library.js SL_BLEND_SETS) ----
// The Bare strategies: names starting "Bare". The 7-21 copies: names starting "7-21 bare - " or "7-21 test bare - ".
const isBareBlendMember = (name) => /^Bare /.test(name);
const is721BlendMember = (name) => /^7-21 (test )?bare - /.test(name);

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
  module.exports = { BLEND_WINDOWS, BLEND_TOP, BLEND_MIN_VARIANCE, blendHoldingParts, blendTrack, blendWindowAt, blendWindowsAt, blendShares, blendNewMonth, blendPickClose, blendGrowth, blendSharesAt,
    blendSeriesStart, blendFiller, blendSeries, isBareBlendMember, is721BlendMember, blendDataFor, codeReadsBlend };
}
