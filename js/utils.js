
// The type scale for touch screens: styles.css sets --ui-scale to 1 on a
// desktop and 1.25 on a coarse-pointer screen (phones, tablets, a folding
// phone's inner panel), and every CSS font size is calc(Npx * var(--ui-scale)).
// Text drawn by hand follows it through these: readUiScale() once the
// stylesheet is in (both pages call it first thing), uiScale() wherever a
// pixel size is written, canvasFont() for a canvas context's font string.
let _uiScale = 1;
function readUiScale() {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'));
  _uiScale = v > 0 ? v : 1;
  if (typeof Chart !== 'undefined' && Chart.defaults && Chart.defaults.font) Chart.defaults.font.size = 12 * _uiScale;
  return _uiScale;
}
function uiScale() { return _uiScale; }
function canvasFont(weight, px, family) { return weight + ' ' + (px * _uiScale).toFixed(2) + 'px ' + family; }
// Wrapping text drawn by hand, on the main chart's canvas and in the signal chart's SVG. Both
// take widthOf(text), the width of a string in whatever unit the caller's column is in.
// A word wider than the column by itself, in pieces that fit: cut where each stops fitting, so
// nothing is clipped.
function cutToWidth(word, maxWidth, widthOf) {
  if (widthOf(word) <= maxWidth || word.length === 1) return [word];
  let head = word.length - 1;
  while (head > 1 && widthOf(word.slice(0, head)) > maxWidth) head--;
  return [word.slice(0, head)].concat(cutToWidth(word.slice(head), maxWidth, widthOf));
}
// Words on as few lines as a column allows, those lines as even as they can be (so the last
// one is never a lone short word). A line is [its first word, its last].
function wrapWords(words, maxWidth, widthOf) {
  // A run of neighbouring words' width, measured once however often it is asked for.
  const known = new Map();
  const runWidth = (first, last) => {
    const key = first * words.length + last;
    if (!known.has(key)) known.set(key, widthOf(words.slice(first, last + 1).join(' ')));
    return known.get(key);
  };
  // Words fill a line while it stays within `width`.
  const fill = (width) => words.reduce((lines, word, at) => {
    const line = lines[lines.length - 1];
    if (line && runWidth(line[0], at) <= width) line[1] = at;
    else lines.push([at, at]);
    return lines;
  }, []);
  const lines = fill(maxWidth);
  if (lines.length < 2) return lines;
  // The same number of lines in the narrowest column that still gives it: every run of
  // neighbouring words that fits is a column width worth trying, narrowest first.
  const widths = words.flatMap((word, first) => words.slice(first).map((next, more) => runWidth(first, first + more)));
  const narrowest = widths.filter(width => width <= maxWidth).sort((a, b) => a - b).find(width => fill(width).length === lines.length);
  return fill(narrowest);
}
// Text for a canvas, wrapped as above and measured in the context's current font.
function wrapCanvasText(cx, text, maxWidth) {
  const widthOf = (s) => cx.measureText(s).width;
  const words = text.split(/\s+/).filter(Boolean).flatMap(word => cutToWidth(word, maxWidth, widthOf));
  return wrapWords(words, maxWidth, widthOf).map(([first, last]) => words.slice(first, last + 1).join(' '));
}

// A JS Date → "HH:MM", local time. Same zero-padding as the header's data
// stamp (js/init.js) — pulled out so any other "as of" label
// (e.g. a custom strategy's signal-metrics panel) can show the identical
// fetch time without duplicating the pad logic.
function fmtTimeHHMM(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const pad2 = (n) => n < 10 ? '0' + n : '' + n;
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function qLabel(dateStr) {
  const y = dateStr.substring(0, 4);
  const m = parseInt(dateStr.substring(5, 7));
  const q = m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
  return q + ' ' + y;
}

// "YYYY-MM-DD" → "1 Oct 26" — short human date used in the rebalance log.
// We add ONE calendar day before formatting so each row reads as the
// period it kicks off (rebalances happen on the last trading day of one
// period, "30 Sep 26" close, but they set up the next period — labeling
// them "1 Oct 26" matches user intuition that Q4 starts in October, not
// in late September). Works the same way for weekly/monthly/yearly: end
// of one period → "first day of the next".
const _LOG_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// A moment as the header's data time says it, in the viewer's zone: "30 Nov, 17:31".
const localDayTime = (d) => `${d.getDate()} ${_LOG_MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// The key that turns a wheel into a zoom and a drag into a pan on the charts
// (js/signal-chart.js, js/chart.js): ⌘ on a Mac, Ctrl elsewhere. A trackpad
// pinch arrives as a Ctrl + wheel, so it zooms too.
const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl';
const modKeyHeld = e => e.metaKey || e.ctrlKey;

// "YYYY-MM-DD" → "Sep 2012". Kept for callers that want month/year resolution.
function fmtMonthYear(dateStr) {
  if (!dateStr || dateStr.length < 7) return '';
  const y = dateStr.substring(0, 4);
  const m = parseInt(dateStr.substring(5, 7), 10);
  if (!(m >= 1 && m <= 12)) return y;
  return _LOG_MONTHS[m - 1] + ' ' + y;
}

// "YYYY-MM-DD" → "12 Feb 2023". Used by fmtDDRange so the drawdown label
// pinpoints the exact peak/trough day (every path that feeds it has daily or
// at worst rebalance-end-day precision — never a smearing).
function fmtDayMonthYear(dateStr) {
  if (!dateStr || dateStr.length < 10) return fmtMonthYear(dateStr);
  const y = dateStr.substring(0, 4);
  const m = parseInt(dateStr.substring(5, 7), 10);
  const d = parseInt(dateStr.substring(8, 10), 10);
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return fmtMonthYear(dateStr);
  return d + ' ' + _LOG_MONTHS[m - 1] + ' ' + y;
}

// Formats a max-drawdown percentage (0-100 scale, e.g. 78.9) as "−78.9%".
// Past -90% it switches to 4 decimal places: on a leveraged fund the gap
// between -99.9% (0.1% of capital survives) and -99.99% (0.01% survives) is a
// 10x difference in what's actually left, and 1-decimal rounding erases it.
function fmtDD(pct) {
  if (!(pct > 0)) return '0.0%';
  return '−' + pct.toFixed(pct > 90 ? 4 : 1) + '%';
}

// Peak-to-trough date range for a drawdown label, e.g. "12 Feb 2023–4 Jun 2024".
// Returns '' if either date is missing (so callers can append without nesting).
function fmtDDRange(peakDate, troughDate) {
  if (!peakDate || !troughDate) return '';
  const a = fmtDayMonthYear(peakDate), b = fmtDayMonthYear(troughDate);
  if (!a || !b) return '';
  return a === b ? a : a + '–' + b;
}
function fmtLogDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  // UTC-anchored to avoid DST quirks shifting the day. Show the logged trading
  // day exactly as stored — the engine records each event on the actual trading
  // day it executes (date: mDate, priced at that day's close), so no offset.
  // (A previous +1-day shift here made Friday trades render as Saturday and
  // pre-holiday trades render on the holiday — real trades, wrong labels.)
  const dt = new Date(dateStr + 'T00:00:00Z');
  if (Number.isNaN(dt.getTime())) return dateStr;
  const d = dt.getUTCDate();
  const m = dt.getUTCMonth();
  const y = String(dt.getUTCFullYear()).slice(2);
  return `${d} ${_LOG_MONTHS[m]} ${y}`;
}

// Display name for the 9sig strategy. The canonical 9sig (quarterly, 9%
// The 9sig strategy's display name is always the static label "9sig" — it no
// longer changes to "sig" when the parameters are tweaked. (Names are not
// derived from parameters anywhere; saved strategies are renameable instead.)
function nineSigName() {
  return '9sig';
}

// Logarithmic slider for initial investment: slider 0-1000 maps to $0-$100M
// slider 0 = $0, slider 1-1000 = log scale from $100 to $100M
function sliderToInitial(s) {
  if (s <= 0) return 0;
  // Map 1-1000 to log($100) - log($100M) = 2 - 8
  const minLog = 2, maxLog = 8; // 10^2=100, 10^8=100M
  const logVal = minLog + (s / 1000) * (maxLog - minLog);
  const raw = Math.pow(10, logVal);
  // Round: $100 under $10K, $1K under $100K, $10K under $1M, $100K under $10M, $1M above
  if (raw < 10000) return Math.round(raw / 100) * 100;
  if (raw < 100000) return Math.round(raw / 1000) * 1000;
  if (raw < 1000000) return Math.round(raw / 10000) * 10000;
  if (raw < 10000000) return Math.round(raw / 100000) * 100000;
  return Math.round(raw / 1000000) * 1000000;
}

function initialToSlider(v) {
  if (v <= 0) return 0;
  const minLog = 2, maxLog = 8;
  const logVal = Math.log10(Math.max(v, 100));
  return Math.round(((logVal - minLog) / (maxLog - minLog)) * 1000);
}

// Logarithmic slider for monthly contribution: slider 0 maps to $0, and slider
// 1-1000 maps to $50-$1M with contribution-friendly rounding (fine steps low,
// coarse steps high). Semantic (dollar) values are what get stored/shared, so
// the curve can change without breaking saved state — mirrors the rate slider.
const MONTHLY_MIN = 50;
const MONTHLY_MAX = 1000000;
const MONTHLY_LOG_MIN   = Math.log10(MONTHLY_MIN);
const MONTHLY_LOG_RANGE = Math.log10(MONTHLY_MAX) - MONTHLY_LOG_MIN;
const MONTHLY_TIERS     = [[1500, 50], [10000, 100], [100000, 1000], [Infinity, 10000]];

function sliderToMonthly(s) {
  if (!Number.isFinite(s) || s <= 0) return 0;
  const raw = 10 ** (MONTHLY_LOG_MIN + ((Math.min(s, 1000) - 1) / 999) * MONTHLY_LOG_RANGE);
  const [, step] = MONTHLY_TIERS.find(([cap]) => raw < cap);
  return Math.min(MONTHLY_MAX, Math.round(raw / step) * step);
}

function monthlyToSlider(v) {
  if (!Number.isFinite(v) || v <= 0) return 0;
  const norm = (Math.log10(Math.min(v, MONTHLY_MAX)) - MONTHLY_LOG_MIN) / MONTHLY_LOG_RANGE;
  return Math.round(Math.max(1, Math.min(1000, 1 + norm * 999)));
}

// Quadratic-curve mapping for the cash-interest-rate slider: slider position
// 0–1000 maps to rate 0–100 %. The squared curve packs fine resolution into
// the realistic 0–10 % range (where most users live) while the upper third
// of the slider sweeps quickly through extreme rates — "moves faster at the
// end" per the design intent.
//   slider 200  ≈  4 %
//   slider 500  =  25 %
//   slider 707  ≈  50 %
//   slider 1000 = 100 %
function sliderToRate(s) {
  if (s <= 0) return 0;
  const norm = Math.max(0, Math.min(1, s / 1000));
  // Snap to 0.5% increments at the function boundary so every consumer
  // (chart, analytics, share URL, displayed value) sees the same clean
  // value — without this, the integer slider position round-trips back
  // through the quadratic curve as a fractional rate like 5.52%.
  return Math.round(norm * norm * 100 * 2) / 2;
}
function rateToSlider(r) {
  if (r <= 0) return 0;
  const norm = Math.sqrt(Math.max(0, Math.min(100, r)) / 100);
  return Math.round(norm * 1000);
}

function fmt(n) {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const sig4 = v => (v >= 100 ? v.toFixed(1) : v >= 10 ? v.toFixed(2) : v.toFixed(3));
  if (abs >= 1e12) return sign + '$' + sig4(abs / 1e12) + 'T';
  if (abs >= 1e9)  return sign + '$' + sig4(abs / 1e9)  + 'B';
  if (abs >= 1e6)  return sign + '$' + sig4(abs / 1e6)  + 'M';
  if (abs >= 1e3)  return sign + '$' + sig4(abs / 1e3)  + 'K';
  return sign + '$' + Math.round(abs);
}

function fmtFull(n) {
  return fmt(n);
}

// Day-over-day change for the chart's end-label change badge (js/chart.js's
// endLabelPlugin) — {pct, abs} or null if either side is missing/non-finite/
// non-positive (a short-history asset with no data yet on one of the last two
// trading days, or a stale/zero column). Shared between js/chart.js (native
// lines) and js/saved-configs.js (saved/custom configs) so both compute the
// "is this delta even meaningful" guard identically.
function computeDayChange(todayVal, ydayVal) {
  if (typeof todayVal !== 'number' || !isFinite(todayVal) || todayVal <= 0) return null;
  if (typeof ydayVal !== 'number' || !isFinite(ydayVal) || ydayVal <= 0) return null;
  return { pct: (todayVal - ydayVal) / ydayVal * 100, abs: todayVal - ydayVal };
}
// The change between two readings of a line that can sit at or under zero
// (the real account's Profit, a `_signed` line), where zero and a loss are
// real values, not missing data. The dollars always; the percent against the
// size of the starting value, so its sign is the move's direction (−$2K to
// +$3K is +250%), and none from a start of exactly zero. From a start above
// zero it is computeDayChange's figure.
function computeSignedChange(endVal, startVal) {
  if (typeof endVal !== 'number' || !isFinite(endVal)) return null;
  if (typeof startVal !== 'number' || !isFinite(startVal)) return null;
  const abs = endVal - startVal;
  return { pct: startVal === 0 ? null : abs / Math.abs(startVal) * 100, abs };
}
// The day-change badge's figures: the percent alone, "+1.2%" (the desktop
// widget, after its portfolio value), or with the dollars, "+1.2% · +$1.23K"
// (js/chart.js's end labels, in parentheses).
function fmtDayChangePct(delta) {
  return `${delta.pct >= 0 ? '+' : ''}${delta.pct.toFixed(1)}%`;
}
function fmtDayChange(delta) {
  return `${fmtDayChangePct(delta)} · ${delta.pct >= 0 ? '+' : ''}${fmtFull(delta.abs)}`;
}

// Max drawdown of a REAL account's value readings, adjusted for external
// flows (deposits/withdrawals) — a naive peak-to-trough on raw balances
// counts a withdrawal as a "loss" and a deposit as a "recovery", which is
// exactly wrong for the "My portfolio" line (a $55K withdrawal is not a 60%
// drawdown). Builds a time-weighted return index: between consecutive
// readings, growth = (V_now - netFlowsBetween) / V_prev — flows move the
// balance but not the index — then takes peak-to-trough on the index.
// points: [{date, value}] ascending; flows: [{date, amount}] ascending
// (deposits positive, withdrawals negative; flows on a reading's own date
// count as landing just before that reading, matching how the readings
// themselves include same-day deposits). Returns { pct, peakDate, troughDate }.
function computeFlowAdjustedDrawdown(points, flows) {
  if (!points || points.length < 2) return { pct: 0, peakDate: null, troughDate: null };
  let fi = 0;
  // Skip flows at-or-before the first reading — the index starts there.
  while (fi < (flows ? flows.length : 0) && flows[fi].date <= points[0].date) fi++;
  let index = 1, peak = 1, peakDate = points[0].date;
  let maxDD = 0, ddPeakDate = null, ddTroughDate = null;
  for (let i = 1; i < points.length; i++) {
    let flow = 0;
    while (fi < (flows ? flows.length : 0) && flows[fi].date <= points[i].date) { flow += flows[fi].amount; fi++; }
    const prevV = points[i - 1].value;
    if (prevV > 0 && isFinite(points[i].value)) {
      index *= Math.max(0, (points[i].value - flow) / prevV);
    } // non-positive/broken reading: hold the index (can't measure growth across it)
    if (index > peak) { peak = index; peakDate = points[i].date; }
    const dd = peak > 0 ? 1 - index / peak : 0;
    if (dd > maxDD) { maxDD = dd; ddPeakDate = peakDate; ddTroughDate = points[i].date; }
  }
  return { pct: maxDD, peakDate: ddPeakDate, troughDate: ddTroughDate };
}

// Marks a holdings snapshot ({assetKey: shares, ...} + cash) at the PREVIOUS
// trading day's close — the day-change badge's "yesterday" side. This is a
// deliberate REPRICE of today's end-state holdings, not a second simulation
// with the exit moved back a day: the engines book contributions/compounding
// by walking monthlyData MONTH-rows, and the current partial month's row is
// dated at the latest trading day — so a sim that ends yesterday silently
// drops the ENTIRE current month's contributions and compounding step, and
// that whole month then shows up in the "one day" delta (with a real
// transaction history that was thousands of dollars of pure artifact). A
// reprice is exact whenever nothing traded today, immune to that artifact
// entirely, and on a day something DID trade it still gives the
// brokerage-style number (market movement on what you now hold, deposits
// excluded). Returns null when the daily data can't support it.
function repriceAtPrevTradingDay(holdings, cash) {
  if (typeof daily === 'undefined' || !daily || daily.length < 2) return null;
  const yRow = daily[daily.length - 2];
  let total = (typeof cash === 'number' && isFinite(cash)) ? cash : 0;
  for (const k of Object.keys(holdings || {})) {
    const sh = holdings[k];
    if (!(sh > 0)) continue;
    const p = yRow[k];
    if (!(p > 0)) return null; // asset with no close yesterday — can't reprice honestly
    total += sh * p;
  }
  return total;
}

// The move of the same end-state holdings from the latest close to the funds'
// latest extended-hours prints (js/data.js's applyLiveQuotes keeps them on
// window._liveExtended): the value at the prints over the value at the close,
// with the prints' session. The badge names this pre-market or after-hours
// move while the files stand at a close (the user, 2026-11-06). Null without
// prints, and null when a held fund has no print: its close in the print's
// place would pass off part of the move as none.
// With the next close at those prints in the rows (a provisional row, js/data.js
// addProvisionalRow) the runs carry the move themselves, a switch at that close
// included, so this stands aside: null, and the caller's session change (to the
// provisional row) is the move, named by its session (provisionalSession).
function extendedMoveOf(holdings, cash) {
  const live = window._liveExtended;
  if (!live || typeof daily === 'undefined' || !daily || !daily.length) return null;
  if (provisionalSession()) return null;
  const row = daily[daily.length - 1];
  let atClose = (typeof cash === 'number' && isFinite(cash)) ? cash : 0, atPrint = atClose;
  for (const k of Object.keys(holdings || {})) {
    const sh = holdings[k];
    if (!(sh > 0)) continue;
    const print = live.prints[k];
    if (!print || !(row[k] > 0)) return null;
    atClose += sh * row[k];
    atPrint += sh * print.price;
  }
  return atClose > 0 ? { session: live.session, ratio: atPrint / atClose } : null;
}

// ===== Colour separation (OKLab) ========================================
// How far apart two colours read, measured the way the dataviz validator
// measures it: Euclidean distance in OKLab ×100, once as seen ("normal") and
// once under the Machado, Oliveira and Fernandes (2009) protan and deutan
// simulations at full severity ("cvd" is the smaller of the two). The
// validator's floors are 15 normal and 6 cvd. The signal mini chart in
// js/saved-configs.js uses this to keep its lines apart from the strategy's
// own colour. Anything that is not a 6-digit hex colour reads as infinitely
// far, so an odd colour string never changes which colours a chart gets.
const CVD_SIMULATION = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
function colorSeparation(hexA, hexB) {
  const linear = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255)
      .map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  };
  const simulate = ([r, g, b], M) => M.map(row => Math.max(0, Math.min(1, row[0] * r + row[1] * g + row[2] * b)));
  const oklab = ([r, g, b]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  };
  const a = linear(hexA), b = linear(hexB);
  if (!a || !b) return { normal: Infinity, cvd: Infinity };
  const distance = (x, y) => { const p = oklab(x), q = oklab(y); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  return {
    normal: distance(a, b),
    cvd: Math.min(...Object.values(CVD_SIMULATION).map(M => distance(simulate(a, M), simulate(b, M)))),
  };
}

// Pre-render small letter-badge canvases for the Adaptive transition markers:
// "9" on a cyan circle when switching to 9sig, "T" on a red circle when
// switching to all-in TQQQ. Chart.js accepts a HTMLCanvasElement as pointStyle.
function makeLetterBadge(letter, color) {
  const dpr = window.devicePixelRatio || 1;
  const size = 22;
  const c = document.createElement('canvas');
  c.width = size * dpr;
  c.height = size * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  // filled circle background
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  // letter on top — chart-bg color for contrast
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Open Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, size / 2, size / 2 + 1);
  return c;
}
const switchIcon9sig = makeLetterBadge('9', '#45818e');
const switchIconTqqq = makeLetterBadge('T', '#ff2d2e');


// ---- share-link payload compression -----------------------------------
// A shared custom strategy carries its entire source. Written the old way —
// JSON, percent-encoded, then percent-encoded AGAIN by URLSearchParams — one
// strategy came to 34,000 characters, and servers reject a URL long before
// that ("URI too long"). Deflating the JSON and writing it in base64url gets
// the same strategy to ~4,500 characters: base64url uses only [A-Za-z0-9-_],
// so URLSearchParams leaves it untouched — no escaping tax on top.
//
// Both helpers return null when the browser has no CompressionStream (or the
// payload is corrupt), so callers fall back to the plain `sc` param.
function u8ToB64url(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlToU8(str) {
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
async function packSharePayload(str) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([new TextEncoder().encode(str)]).stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return u8ToB64url(new Uint8Array(buf));
  } catch (e) { return null; }
}
async function unpackSharePayload(packed) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([b64urlToU8(packed)]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new TextDecoder().decode(buf);
  } catch (e) { return null; }
}

// ===== Transaction-log CSV export =======================================
// Shared by every log table (SMA / 9sig / Buy & Hold / Invested Compounded /
// custom strategies) — one download button, one export path, so a column
// added to any table is exported for free instead of needing its own scraper.

// A table's own DOM is the source of truth for what's currently ON SCREEN
// (respects the "hide monthly contributions" / "hide ease-in slices" toggles,
// which just CSS-hide rows rather than removing them), so export reads from
// the rendered <table> rather than re-deriving columns from the raw log array.
// One cell of a CSV file: quoted when it holds a comma, a quote or a line break.
const csvCell = (s) => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
// Rows of cells as a CSV file's text.
const rowsToCsv = (rows) => rows.map(row => row.map(cell => csvCell(String(cell))).join(',')).join('\n');
function tableToCsv(table) {
  const clean = (s) => s.replace(/ⓘ/g, '').replace(/\s+/g, ' ').trim();
  const header = Array.from(table.querySelectorAll('thead th')).map(th => clean(th.textContent));
  const rows = Array.from(table.querySelectorAll('tbody tr'))
    .filter(tr => getComputedStyle(tr).display !== 'none')
    .map(tr => Array.from(tr.children).map(td => clean(td.textContent)));
  return rowsToCsv([header, ...rows]);
}
// Hands a blob to the browser as a file to save.
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 200);
}
function downloadTextFile(content, filename, mime) {
  downloadBlob(new Blob([content], { type: mime + ';charset=utf-8;' }), filename);
}
// `btn` is the download button inside a `.log-section` wrapper (see
// logSectionHeaderHtml) that also contains the <table> to export — walking
// from the button rather than a global selector means each log section
// downloads its OWN table even when several are open on the page at once.
function downloadLogCsv(btn) {
  const section = btn.closest('.log-section');
  const table = section && section.querySelector('table');
  if (!table) return;
  const titleEl = section.querySelector('.strategy-panel-section-label span');
  const title = (titleEl ? titleEl.textContent : 'transaction-log').trim();
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(tableToCsv(table), `tqqq-${slug}-${stamp}.csv`, 'text/csv');
}
// "Strategy trades only": one checkbox above every log table that has trades
// of the strategy's own. Ticked, it leaves the rows where the strategy bought
// or sold by its rules (each table builder tags them LOG_TRADE_ROW) and drops
// the snapshots, the contributions and what new money bought. The choice is
// one for all log tables and holds across re-renders. The CSV download takes
// the rows on screen, so it follows the checkbox.
const LOG_TRADE_ROW = 'log-row-trade';
let _logTradesOnly = false;
function toggleLogTradesOnly(on) {
  _logTradesOnly = !!on;
  // Only a section with the checkbox is filtered: a log with no trades keeps its rows.
  document.querySelectorAll('.log-trades-toggle').forEach(label => {
    label.closest('.log-section').classList.toggle('trades-only', _logTradesOnly);
    label.querySelector('input').checked = _logTradesOnly;
  });
}
// The class of a log table's section wrapper, given how many of its rows are the strategy's trades.
const logSectionClass = (tradeCount) => 'log-section' + (_logTradesOnly && tradeCount > 0 ? ' trades-only' : '');
function logTradesToggleHtml(tradeCount) {
  if (!(tradeCount > 0)) return '';
  return `
    <label class="log-contrib-toggle log-trades-toggle">
      <input type="checkbox" onchange="toggleLogTradesOnly(this.checked)" ${_logTradesOnly ? 'checked' : ''}>
      Strategy trades only (${tradeCount})
    </label>`;
}
// The row of checkboxes above a log table.
const logTogglesRowHtml = (...toggles) => `<div style="display:flex;gap:16px;flex-wrap:wrap">${toggles.join('')}</div>`;
// A table row's class attribute from the classes that apply to it.
function logRowClassAttr(...names) {
  const classes = names.filter(Boolean).join(' ');
  return classes ? ` class="${classes}"` : '';
}
// Does a row's Holding name a fund? An opening row that does is the strategy's first purchase.
function logHoldsFund(held) {
  const name = String(held == null ? '' : held).trim().toUpperCase();
  return name !== '' && name !== 'CASH';
}

// Header row shared by every log table: the section title plus a small CSV
// download button, right-aligned. The `.log-section` wrapper around title +
// toggles + table is what lets downloadLogCsv() find "this table", not just
// "the first table on the page" — see its comment above.
function logSectionHeaderHtml(title, marginTop) {
  return `<div class="strategy-panel-section-label" style="margin-top:${marginTop == null ? 24 : marginTop}px;display:flex;align-items:center;justify-content:space-between;gap:12px">
    <span>${title}</span>
    <button type="button" class="log-csv-btn" onclick="downloadLogCsv(this)" title="Download as CSV" aria-label="Download CSV">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      CSV
    </button>
  </div>`;
}
