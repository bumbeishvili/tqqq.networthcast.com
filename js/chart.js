let chart = null;
// How many horizontal gridlines / y-axis labels to draw. Applied both as
// Chart.js's maxTicksLimit (linear) and as an explicit thinning pass after the
// log-scale "nice value" filter, which runs too late for maxTicksLimit to bind.
const Y_TICKS = 8;
// Axis-only money formatting: fmt() pads to a fixed width so columns of numbers
// line up in the tables and tooltips, but on the axis that padding is just
// noise — "$5.000M" says nothing "$5M" doesn't. Trims trailing zeros while
// keeping significant decimals ("$1.500M" → "$1.5M", "$160.3K" unchanged).
// Deliberately NOT applied anywhere else, so table alignment is untouched.
function fmtAxis(v) {
  return String(fmt(v))
    .replace(/(\.\d*[1-9])0+([A-Za-z]*)$/, '$1$2')   // 1.500M → 1.5M
    .replace(/\.0+([A-Za-z]*)$/, '$1');              // 10.00M → 10M
}
// Latest rebalance-log data, surfaced inside the 9sig side panel's table.
// Populated on every render(); cleared when there's not enough data to sim.
let _logData = null;

// ── SMA action markers ────────────────────────────────────────────────────
// Symbols drawn on the SMA line at each real trade (not money-in events).
// Each event type gets its own shape + colour so they're tellable apart, and
// hovering one shows the trade detail. `_smaMarkers` caches on-screen hit-boxes.
const SMA_EVENT_STYLE = {
  ENTER:      { color: "#00b929", shape: "circle",  label: 'Buy' },
  EXIT:       { color: "#ff2d2e", shape: "hexagon", label: 'Sell' },
  'BG-GTFO':  { color: "#b06000", shape: "diamond", label: 'Bubble → cash' },
  'BG-CLEAR': { color: "#023aff", shape: "square",  label: 'Bubble over' },
};
let _smaMarkers = [];
let _smaHoverKey = null;
let _smaLogHideContrib = false; // "hide monthly contributions" checkbox state (sticky across re-renders)

// Toggle the monthly-contribution rows in the SMA transaction log. Flips a class
// on the table wrap (CSS hides .log-row-contrib rows) — no full re-render needed,
// and the state is remembered so it survives the panel re-rendering.
function toggleSmaLogContrib(hide) {
  _smaLogHideContrib = !!hide;
  const body = document.getElementById('strategy-panel-body');
  if (body) body.querySelectorAll('.quarter-table-wrap').forEach(w => w.classList.toggle('hide-contrib', _smaLogHideContrib));
}
let _smaLogHideEase = false; // "hide ease-in slices" checkbox state (collapses DCA-ADD rows)
function toggleSmaLogEase(hide) {
  _smaLogHideEase = !!hide;
  const body = document.getElementById('strategy-panel-body');
  if (body) body.querySelectorAll('.quarter-table-wrap').forEach(w => w.classList.toggle('hide-dca', _smaLogHideEase));
}

// ── Custom-strategy action markers ────────────────────────────────────────
// A custom strategy writes its own log, so the app can't know its internal
// state names. The build prompt pins a small action vocabulary instead — "buy",
// "sell", "switch", "rebalance", "ease-in", "contribution", "hold", "start",
// "end" — and everything here keys off the LEADING word, so a row labelled
// "buy — 3 of 5 slices" still reads as a buy. Only the four trade kinds below
// get a chart symbol; money-in and snapshot rows would just be noise.
const CUSTOM_EVENT_STYLE = {
  buy:       { color: "#00b929", shape: "circle",  label: 'Buy' },
  sell:      { color: "#ff2d2e", shape: "hexagon", label: 'Sell' },
  switch:    { color: "#023aff", shape: "diamond", label: 'Switch' },
  rebalance: { color: "#b06000", shape: "square",  label: 'Rebalance' },
};
// Classify a free-text action into one of the vocabulary kinds. Tolerant on
// purpose: strategies come from an LLM, so near-misses ("exit", "rotate",
// "deposit", "DCA slice") must still land in the right bucket.
function customActionKind(action) {
  const s = String(action == null ? '' : action).trim().toLowerCase();
  if (!s) return 'hold';
  if (/^(contrib|deposit|\+)/.test(s)) return 'contribution';
  if (/^(ease|dca|slice|tranche)/.test(s)) return 'ease';
  if (/^(start|init|open)/.test(s)) return 'start';
  if (/^(end|final)/.test(s)) return 'end';
  if (/^(switch|swap|rotate)/.test(s)) return 'switch';
  if (/^(rebal|trim|adjust)/.test(s)) return 'rebalance';
  if (/^(sell|exit|park)/.test(s)) return 'sell';
  if (/^(buy|enter)/.test(s)) return 'buy';
  if (s.includes('contribution')) return 'contribution';
  if (s.includes('sell')) return 'sell';
  if (s.includes('buy')) return 'buy';
  return 'hold';
}
// Is a custom strategy's log row a trade of its own? The log table's "Strategy trades only" keeps
// it and the library counts it: the kinds the chart marks, the slices of an eased buy, and an
// opening row that holds a fund. A contribution, a snapshot and the closing row are none of these.
function customRowTraded(row) {
  const kind = customActionKind(row && row.action);
  return kind in CUSTOM_EVENT_STYLE || kind === 'ease' || (kind === 'start' && logHoldsFund(row && row.held));
}
// Human label for a custom row's action: the strategy's own text when it wrote
// more than the bare keyword, otherwise the kind's stock label.
function customActionLabel(action) {
  const raw = String(action == null ? '' : action).trim();
  const st = CUSTOM_EVENT_STYLE[customActionKind(raw)];
  if (!raw) return 'Hold';
  if (/[\s—:\-]/.test(raw.slice(1)) && raw.length > (st ? st.label.length + 2 : 6)) {
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }
  return st ? st.label : raw.charAt(0).toUpperCase() + raw.slice(1);
}
// Gain since the previous log row, with any contribution that landed on this
// row removed — so it reads as the holding's own return, like the SMA log's (%).
function customLogGain(log, i) {
  const cur = log[i], prev = i > 0 ? log[i - 1] : null;
  if (!cur || !prev) return null;
  const pv = +prev.value, cv = +cur.value;
  if (!(pv > 0) || !Number.isFinite(cv) || cur.date === prev.date) return null;
  const contrib = Number.isFinite(+cur.contributed) ? +cur.contributed : 0;
  return (cv - pv - contrib) / pv * 100;
}
// The log rows that earn a chart symbol, in log order.
function customMarkerEvents(log) {
  const out = [];
  if (!log) return out;
  for (let i = 0; i < log.length; i++) {
    const r = log[i];
    if (!r || r.date == null || !(+r.value > 0)) continue;
    const st = CUSTOM_EVENT_STYLE[customActionKind(r.action)];
    if (st) out.push({ i: i, row: r, st: st });
  }
  return out;
}

// --- Inflation adjustment ("real $" toggle) ----------------------------------
// When on, every dollar line is expressed in constant start-of-view dollars:
// each point is divided by (1 + rate)^(years since the first label), so the
// chart shows real growth rather than the slice that's just prices rising.
const INFLATION_RATE = 0.03; // ~US long-run average CPI (deflate ~3%/yr)
const _YEAR_MS = 365.25 * 86400000;
function inflationOn() {
  const b = document.getElementById('chart-inflation-toggle');
  return !!b && b.getAttribute('aria-pressed') === 'true';
}
// Deflation multiplier for a date relative to a base date (1 when off / at base).
function inflFactor(date, baseDate) {
  if (!inflationOn() || !baseDate || !date) return 1;
  const years = (Date.parse(date) - Date.parse(baseDate)) / _YEAR_MS;
  return years > 0 ? 1 / Math.pow(1 + INFLATION_RATE, years) : 1;
}
// Deflate every dollar line in place (called each render on freshly-built data,
// so it never compounds). Base date = the first (leftmost) label on screen.
function applyInflationToChart(chart) {
  if (!inflationOn()) return;
  const labels = (chart.data && chart.data.labels) || [];
  if (!labels.length) return;
  const base = labels[0];
  const f = labels.map(d => inflFactor(d, base));
  for (const ds of chart.data.datasets) {
    if (ds && Array.isArray(ds.data)) ds.data = ds.data.map((v, i) => (typeof v === 'number' ? v * (f[i] || 1) : v));
  }
}

// Hover hit-test for the SMA markers: on mousemove over the canvas, find the
// nearest marker within a small radius and show/refresh its detail tooltip.
// While a marker tooltip is up it takes precedence over Chart.js's line hover
// tooltip (hidden here and in externalTooltip) so the two never stack.
// Show the marker detail tooltip anchored above a given marker ({x,y} in canvas
// pixels). Shared by canvas hover and transaction-log row hover.
function showSmaMarkerTooltip(m) {
  const tt = document.getElementById('marker-tooltip');
  if (!tt || !chart) return;
  // Marker tooltip wins over the line tooltip — hide that so the two don't stack.
  const lineTip = document.getElementById('custom-tooltip');
  if (lineTip) lineTip.style.display = 'none';
  const rect = chart.canvas.getBoundingClientRect();
  tt.innerHTML = m.kind === 'strip' ? m.html : (m.kind === 'custom') ? customMarkerTooltipHtml(m) : smaMarkerTooltipHtml(m);
  tt.style.display = 'block';
  // Position above the marker, clamped to the viewport.
  const tw = tt.offsetWidth || 180, th = tt.offsetHeight || 80;
  let left = rect.left + m.x - tw / 2;
  left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
  let top = rect.top + m.y - th - 12;
  if (top < 8) top = rect.top + m.y + 14;
  tt.style.left = left + 'px';
  tt.style.top = top + 'px';
}
function hideSmaMarkerTooltip() {
  const tt = document.getElementById('marker-tooltip');
  if (tt) tt.style.display = 'none';
}
function handleSmaMarkerHover(e) {
  if (!chart) return;
  const rect = chart.canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left, my = e.clientY - rect.top;
  let hit = null, best = 11;
  for (const m of _smaMarkers) {
    const d = Math.hypot(mx - m.x, my - m.y);
    if (d < best) { best = d; hit = m; }
  }
  // Off the markers, a piece of a code strategy's strip names its state (a few pixels' slack above and below).
  if (!hit) {
    const seg = _customStripSegs.find(s => mx >= s.x0 && mx <= s.x1 && my >= s.y0 - 4 && my <= s.y1 + 4);
    if (seg) hit = { kind: 'strip', key: 'strip:' + seg.x0, x: mx, y: seg.y0, html: seg.html };
  }
  const newKey = hit ? hit.key : null;
  if (newKey !== _smaHoverKey) {
    _smaHoverKey = newKey;
    if (chart.draw) chart.draw(); // redraw to grow the hovered symbol
  }
  if (hit) showSmaMarkerTooltip(hit);
  else hideSmaMarkerTooltip();
}

// Marker STROKE color encodes the ASSET a trade is about — same asset,
// same outline, across both the SMA and custom-strategy markers — so a
// chart full of buys/sells also says WHAT was bought or sold. Fill stays
// the action (green buy / red sell). Colors chosen to read at 2px stroke
// against both fills and the light background; 'cash' gets neutral gray;
// unknown/missing held falls back to the old white outline.
// Hues chosen for maximum pairwise separation at stroke width — vivid
// blue / orange / purple / cyan / pink / brown / black / gold / teal / periwinkle / navy /
// maroon / violet / pale pink / slate — and none close to the green/red fills they wrap.
const ASSET_STROKE = {
  tqqq: '#0040ff', qqq: '#ff8c00', spy: '#a020f0', qld: '#00b3e6',
  sso: '#ff1493', spxl: '#6d4c2f', sqqq: '#000000', gld: '#a68f00', soxl: '#00998a', soxx: '#8079d0', soxs: '#1b2a6b', psq: '#480000', qid: '#740490', brkb: '#e090b8', cash: '#5a6472',
};
// A code strategy's strip under the plot, while its panel is open (its run's `strip`: the log column it
// reads and a name for each value): which of its market states each close was in (#145; the user, 2026-12-04: "a thin
// coloured strip under the main chart shows which state each close was in"). Value 0, no state, is grey; the others
// take these colours in order, as the marks beside the states' names in its Settings do. Hovering a piece names it.
const CUSTOM_STRIP_COLORS = ['#b8bdc9', '#e4572e', '#2e86de', '#8e44ad', '#16a085', '#d4a017', '#c2185b'];
const CUSTOM_STRIP_HEIGHT = 6;
// It sits in a gap under the plot, past the axis's tick marks: the dates move down by its height while it shows.
const customStripShows = () => !!(window._openCustomCfgId && (window._customStrips || {})[window._openCustomCfgId]);
const customStripPadding = () => 3 + (customStripShows() ? CUSTOM_STRIP_HEIGHT + 3 : 0);
let _customStripSegs = [];   // the strip's pieces on screen, for the hover: { x0, x1, y0, y1, html }
function drawCustomStrip(c, cfgId) {
  _customStripSegs = [];
  const strip = (window._customStrips || {})[cfgId];
  if (!strip) return;
  // The daily run where it is in (the signal chart's), else the display log's rows.
  const detail = (window._customDetailLogs || {})[cfgId];
  const rows = ((detail && detail.log && detail.log.length) ? detail.log : ((window._customLogs || {})[cfgId] || []))
    .filter(r => r.date != null && r[strip.key] != null);
  const labs = c.data.labels;
  if (!rows.length || !labs || !labs.length) return;
  // Runs of one value, each from its first close to the next run's first close.
  const runs = [];
  for (const r of rows) {
    const v = String(r[strip.key]), last = runs[runs.length - 1];
    if (last && last.v === v) last.to = r.date;
    else runs.push({ v, from: r.date, to: r.date });
  }
  const area = c.chartArea, cx = c.ctx, y0 = area.bottom + (c.scales.x.options.grid.tickLength || 0) + 1, first = labs[0], end = labs[labs.length - 1];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  runs.forEach((run, k) => {
    const until = k + 1 < runs.length ? runs[k + 1].from : run.to;
    if (until < first || run.from > end) return;
    const x0 = Math.max(area.left, chartXForDate(c, run.from)), x1 = Math.min(area.right, chartXForDate(c, until));
    if (x1 - x0 < 0.5) return;
    const n = Number(run.v);
    cx.fillStyle = CUSTOM_STRIP_COLORS[Number.isInteger(n) && n >= 0 ? n % CUSTOM_STRIP_COLORS.length : 0];
    cx.fillRect(x0, y0, x1 - x0, CUSTOM_STRIP_HEIGHT);
    const name = strip.names[run.v] != null ? strip.names[run.v] : run.v;
    _customStripSegs.push({ x0, x1, y0, y1: y0 + CUSTOM_STRIP_HEIGHT,
      html: `<b>${esc(name)}</b><br>${esc(fmtDayMonthYear(run.from))}${run.to !== run.from ? ' to ' + esc(fmtDayMonthYear(run.to)) : ''}` });
  });
}
// 'TQQQ' / 'tqqq+cash' / 'TQQQ+CASH' → the first known ticker's stroke.
function assetStrokeFor(held) {
  if (held == null || held === '') return null;
  const parts = String(held).toLowerCase().split(/[+/,\s]+/);
  for (const p of parts) if (ASSET_STROKE[p]) return ASSET_STROKE[p];
  return null;
}
// The asset a log row's marker is ABOUT: a buy/switch is about what it now
// holds; a sell is about what was just sold — the nearest EARLIER row's
// held (rows log post-trade state, so the sell row itself says 'cash'/park).
function markerAssetFor(log, i, isSell) {
  const heldOf = (r) => (r && r.held != null && r.held !== '') ? String(r.held) : null;
  if (!isSell) return heldOf(log[i]);
  const cur = heldOf(log[i]);
  for (let j = i - 1; j >= 0; j--) {
    const h = heldOf(log[j]);
    if (h && h !== cur) return h; // the thing held BEFORE the sell = what was sold
  }
  return cur; // never held anything else — color by the destination
}
function drawSmaMarker(cx, x, y, style, hovered, strokeColor) {
  const r = hovered ? 7 : 5;
  cx.beginPath();
  switch (style.shape) {
    case 'triUp':   cx.moveTo(x, y - r); cx.lineTo(x - r, y + r * 0.85); cx.lineTo(x + r, y + r * 0.85); cx.closePath(); break;
    case 'triDown': cx.moveTo(x, y + r); cx.lineTo(x - r, y - r * 0.85); cx.lineTo(x + r, y - r * 0.85); cx.closePath(); break;
    case 'hexagon':
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + k * Math.PI / 3;
        const hx = x + r * Math.cos(a), hy = y + r * Math.sin(a);
        if (k === 0) cx.moveTo(hx, hy); else cx.lineTo(hx, hy);
      }
      cx.closePath(); break;
    case 'diamond': cx.moveTo(x, y - r); cx.lineTo(x + r, y); cx.lineTo(x, y + r); cx.lineTo(x - r, y); cx.closePath(); break;
    case 'square':  cx.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); break;
    default:        cx.arc(x, y, r, 0, Math.PI * 2);
  }
  cx.fillStyle = style.color;
  cx.lineWidth = hovered ? 3 : 2.5;
  cx.strokeStyle = strokeColor || (hovered ? "#383874" : "rgba(255,255,255,0.9)");
  cx.fill();
  cx.stroke();
}

// Pixel x for an arbitrary date on the category axis: find the two labels that
// bracket it and interpolate between their pixels, so an event lands on its
// real date rather than snapping to the nearest label.
function chartXForDate(c, date) {
  const labs = c.data.labels, xs = c.scales.x;
  let i = 0;
  while (i + 1 < labs.length && labs[i + 1] <= date) i++;
  if (i >= labs.length - 1) return xs.getPixelForValue(labs.length - 1);
  const x0 = xs.getPixelForValue(i), x1 = xs.getPixelForValue(i + 1);
  const t0 = Date.parse(labs[i]), t1 = Date.parse(labs[i + 1]), t = Date.parse(date);
  const frac = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
  return x0 + (x1 - x0) * Math.max(0, Math.min(1, frac));
}
// Inverse of the above for a plain label index (not an arbitrary date) — the
// nearest label index for a canvas-relative pixel x, used by the chart's
// drag-to-select-a-range feature. Category-axis getValueForPixel already
// returns the nearest index; this just clamps it to a valid range.
function chartIndexForPixel(c, px) {
  const labs = c.data.labels;
  if (!labs || !labs.length) return 0;
  const xs = c.scales.x;
  const v = (xs && typeof xs.getValueForPixel === 'function') ? xs.getValueForPixel(px) : 0;
  const i = Math.round(v);
  return Math.max(0, Math.min(labs.length - 1, Number.isFinite(i) ? i : 0));
}
// Trade markers on the main chart follow the signal chart's rule
// (js/signal-chart.js's MINI_EVENT.marksWithinMs): only on a period under two
// years. On a longer one they stack into columns over the line; the open
// panel's signal chart shows the trades as bands there.
function chartShowsTradeMarks(c) {
  const labels = c.data.labels;
  return labels.length > 1 && Date.parse(labels[labels.length - 1]) - Date.parse(labels[0]) < MINI_EVENT.marksWithinMs;
}
// Markers cluster wherever trades bunch up (both legs of a switch on one day,
// or several trades within a few days at nearly the same portfolio value), so
// they'd stack. Keep x exact and fan the clashing ones vertically: search
// 0, +step, −step, +2·step… for the nearest free slot. `placed` is the
// already-drawn {x, y} list in ascending x.
function spreadMarkerY(placed, x, baseY, area) {
  const MIN = 6; // min center-to-center gap (px); markers are ~10px across
  const clashes = (y) => {
    for (let j = placed.length - 1; j >= 0; j--) {
      if (placed[j].x < x - MIN) break; // x-sorted → nothing further left can clash
      if (Math.hypot(placed[j].x - x, y - placed[j].y) < MIN) return true;
    }
    return false;
  };
  if (!clashes(baseY)) return baseY;
  for (let k = 1; k <= 24; k++) {
    const half = Math.ceil(k / 2) * MIN;
    // Upward (-y) first: markers draw in date order, so the one being
    // displaced is the NEWER of the clashing pair — fanning it upward puts
    // newer above older, instead of the older one sitting on top.
    const cand = baseY + (k % 2 ? -half : half);
    if (cand < area.top + 5 || cand > area.bottom - 5) continue; // stay on-plot
    if (!clashes(cand)) return cand;
  }
  return baseY;
}

function smaMarkerLabel(ev, ulName) {
  const st = SMA_EVENT_STYLE[ev.action];
  if (!st) return ev.action;
  if (ev.action === 'ENTER') return 'Buy ' + ulName;
  if (ev.action === 'EXIT')  return 'Sell ' + ulName;
  return st.label;
}

// A mini SVG of the marker's own shape, so the tooltip visually ties to the
// exact symbol on the chart (same shape + colour).
function markerShapeSvg(shape, color, stroke) {
  const inner = {
    triUp:   '<polygon points="7,1.5 12.5,11.5 1.5,11.5"/>',
    triDown: '<polygon points="7,12.5 1.5,2.5 12.5,2.5"/>',
    hexagon: '<polygon points="7,1 12.2,4 12.2,10 7,13 1.8,10 1.8,4"/>',
    diamond: '<polygon points="7,1 13,7 7,13 1,7"/>',
    square:  '<rect x="2" y="2" width="10" height="10" rx="1.5"/>',
  }[shape] || '<circle cx="7" cy="7" r="5.5"/>';
  return `<svg viewBox="0 0 14 14" width="15" height="15" style="fill:${color};stroke:${stroke || 'rgba(56,56,116,0.35)'};stroke-width:${stroke ? 1.6 : 1}">${inner}</svg>`;
}
// Small stroked row icon for the tooltip metrics.
function mtIco(paths) {
  return `<svg class="mt-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}
function smaMarkerTooltipHtml(m) {
  const ev = m.ev, st = m.st;
  const smaLog = _logData && _logData.smaLog;
  const i = (m.i != null) ? m.i : (smaLog ? smaLog.indexOf(ev) : -1);
  // Same label + gain the table shows for this row, so the tooltip mirrors it.
  const info = (smaLog && i >= 0) ? smaLogRowInfo(smaLog, i, m.ulName)
                                  : { label: smaMarkerLabel(ev, m.ulName), gain: null };
  const held  = (ev.held || ev.state || '').toString().toUpperCase();
  // Deflate to real $ (matching the chart) when the toggle is on.
  const _f = inflFactor(ev.date, chart && chart.data && chart.data.labels && chart.data.labels[0]);
  const total = Math.round((ev.total || 0) * _f);
  const invested = Math.round((ev.invested || 0) * _f);
  const profit = total - invested;
  const date = (typeof fmtLogDate === 'function') ? fmtLogDate(ev.date) : ev.date;
  const gainPill = info.gain != null
    ? `<span class="mt-gain" style="color:${info.gain >= 0 ? 'var(--green-text)' : 'var(--red-text)'};background:${info.gain >= 0 ? 'rgba(0,185,41,0.14)' : 'rgba(255,45,46,0.12)'}">${info.gain >= 0 ? '▲ ' : '▼ '}${Math.abs(info.gain).toFixed(1)}%</span>`
    : '';
  const ICON = {
    box:     '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    dollar:  STAT_ICONS.dollar,
    deposit: '<path d="M12 3v13"/><polyline points="7 11 12 16 17 11"/><line x1="4" y1="21" x2="20" y2="21"/>',
    trend:   profit >= 0 ? STAT_ICONS.trendUp : STAT_ICONS.trendDown,
  };
  const pc = profit >= 0 ? 'var(--green)' : 'var(--red)';
  return `
    <div class="mt-head">
      <span class="mt-shape">${markerShapeSvg(st.shape, st.color, m.stroke)}</span>
      <div class="mt-htext">
        <div class="mt-title" style="color:${st.color}">${info.label}</div>
        <div class="mt-sub">${i >= 0 ? '#' + i + ' · ' : ''}${date}</div>
      </div>
      ${gainPill}
    </div>
    <div class="mt-rows">
      <div class="mt-row"><span class="mt-k">${mtIco(ICON.box)}Holding</span><b>${held}</b></div>
      <div class="mt-row mt-strong"><span class="mt-k">${mtIco(ICON.dollar)}Portfolio</span><b>${fmtFull(total)}</b></div>
      <div class="mt-row"><span class="mt-k">${mtIco(ICON.deposit)}Invested</span><b>${fmtFull(invested)}</b></div>
      <div class="mt-row"><span class="mt-k">${mtIco(ICON.trend)}Profit</span><b style="color:${pc}">${profit >= 0 ? '+' : '−'}${fmtFull(Math.abs(profit))}</b></div>
    </div>`;
}

// Same tooltip, for a custom strategy's action point. The row is whatever the
// strategy logged, so every line is conditional: we show the standard keys it
// filled in (holding, price, cash, portfolio, invested) and skip the rest.
function customMarkerTooltipHtml(m) {
  const r = m.row, st = m.st;
  const log = (window._customLogs || {})[window._openCustomCfgId] || [];
  const gain = customLogGain(log, m.i);
  const labels = chart && chart.data && chart.data.labels;
  const _f = inflFactor(r.date, labels && labels[0]);
  const num = (v) => (Number.isFinite(+v) ? +v : null);
  const total = num(r.value) != null ? Math.round(num(r.value) * _f) : null;
  const invested = num(r.invested) != null ? Math.round(num(r.invested) * _f) : null;
  const cash = num(r.cash) != null ? Math.round(num(r.cash) * _f) : null;
  const price = num(r.price);
  const held = (r.held != null && r.held !== '') ? String(r.held).toUpperCase() : null;
  const date = (typeof fmtLogDate === 'function') ? fmtLogDate(r.date) : r.date;
  const gainPill = gain != null
    ? `<span class="mt-gain" style="color:${gain >= 0 ? 'var(--green-text)' : 'var(--red-text)'};background:${gain >= 0 ? 'rgba(0,185,41,0.14)' : 'rgba(255,45,46,0.12)'}">${gain >= 0 ? '▲ ' : '▼ '}${Math.abs(gain).toFixed(1)}%</span>`
    : '';
  const ICON = {
    box:     '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    tag:     '<path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
    dollar:  STAT_ICONS.dollar,
    deposit: '<path d="M12 3v13"/><polyline points="7 11 12 16 17 11"/><line x1="4" y1="21" x2="20" y2="21"/>',
  };
  const rows = [];
  if (held) rows.push(`<div class="mt-row"><span class="mt-k">${mtIco(ICON.box)}Holding</span><b>${held}</b></div>`);
  if (price != null && price > 0) rows.push(`<div class="mt-row"><span class="mt-k">${mtIco(ICON.tag)}Price</span><b>${fmtLogPrice(price)}</b></div>`);
  if (total != null) rows.push(`<div class="mt-row mt-strong"><span class="mt-k">${mtIco(ICON.dollar)}Portfolio</span><b>${fmtFull(total)}</b></div>`);
  if (cash != null && cash > 0) rows.push(`<div class="mt-row"><span class="mt-k">${mtIco(ICON.dollar)}Cash</span><b>${fmtFull(cash)}</b></div>`);
  if (invested != null) {
    rows.push(`<div class="mt-row"><span class="mt-k">${mtIco(ICON.deposit)}Invested</span><b>${fmtFull(invested)}</b></div>`);
    if (total != null) {
      const profit = total - invested;
      const pc = profit >= 0 ? 'var(--green)' : 'var(--red)';
      const ico = profit >= 0 ? STAT_ICONS.trendUp : STAT_ICONS.trendDown;
      rows.push(`<div class="mt-row"><span class="mt-k">${mtIco(ico)}Profit</span><b style="color:${pc}">${profit >= 0 ? '+' : '−'}${fmtFull(Math.abs(profit))}</b></div>`);
    }
  }
  const note = (r.note != null && r.note !== '') ? `<div class="mt-note">${String(r.note).replace(/[<>&]/g, '')}</div>` : '';
  return `
    <div class="mt-head">
      <span class="mt-shape">${markerShapeSvg(st.shape, st.color, m.stroke)}</span>
      <div class="mt-htext">
        <div class="mt-title" style="color:${st.color}">${customActionLabel(r.action)}</div>
        <div class="mt-sub">#${m.i} · ${date}</div>
      </div>
      ${gainPill}
    </div>
    <div class="mt-rows">${rows.join('')}</div>
    ${note}`;
}

// Build the compact legend chips that sit above the chart. Each chip
// combines an eye-toggle, color dot, dataset name, and (when available)
// the strategy's annualized CAGR. Click toggles dataset visibility, which
// re-renders the legend so the chip's hidden-style stays in sync.
// Main legend order: only the six "primary" strategies. The three 9sig
// supporting lines (TQQQ holding / target / cash) live inside the 9sig
// side-panel instead — see SUB_LEGEND below.
const LEGEND_ORDER = [
  // 9sig (0) and SMA (8) no longer get top-row chips: their home is the
  // Strategy Library ("app canonical" presets, listed first), which spawns
  // them as normal saved strategies. Their datasets/engines stay for the
  // analytics builtins, the overfit explorers and saved presets; init.js
  // force-hides the base lines so a stale localStorage visibility can't
  // resurrect a line that no longer has a chip to toggle it off.
  2,  // Buy & Hold — dataset 2's label + data swap based on
      // #select-bh-underlying (TQQQ / QQQ / SPY).
  7,  // Invested Compounded
];
// Datasets 3 (B&H QQQ), 4 (B&H SPY), 9 (B&H QLD), 10 (B&H SSO),
// and 12 (B&H SPXL) stay in the chart structure so dataset indices don't shift,
// but their chips are hidden — the consolidated dataset 2 chip serves as the
// single B&H entry, with the underlying picked via the sidebar selector.
// When a strategy chip's "more" is clicked, its panel can show nested
// chips for related sub-series. Currently only 9sig has any.
// 9sig sub-series names follow the chosen assets: "TQQQ holding", "TQQQ target",
// and the park fund ("QQQ") or "Cash" when parking in cash.
function nineSigSubLabels() {
  const ul = String(((document.getElementById('select-9sig-underlying') || {}).value) || 'tqqq').toUpperCase();
  const park = String(((document.getElementById('select-9sig-park-asset') || {}).value) || 'cash').toLowerCase();
  return {
    holding: ul + ' holding',
    target: ul + ' target',
    cash: park === 'cash' ? 'Cash' : park.toUpperCase()
  };
}

const SUB_LEGEND = {
  0: [1, 5, 6], // 9sig → TQQQ Holding, TQQQ Target, 9sig Cash
};

// Rounds to n significant figures without ever switching to scientific
// notation (unlike Number.prototype.toPrecision, which does past a few
// digits) — used for the range-select label's %, which can span single
// digits to several thousand percent, so a plain toFixed(k) either shows
// false decimal precision on a big move or rounds a small one to nothing.
function roundToSigFigs(v, n) {
  if (!v) return 0;
  const magnitude = Math.pow(10, n - Math.ceil(Math.log10(Math.abs(v))));
  return Math.round(v * magnitude) / magnitude;
}
// Range-select label numbers: exactly three digits shown for every value —
// "$43.6K", "$775K", "$1.10M", "+52.0%" — so the stacked labels read as one
// table, instead of the app-wide fmt()'s four figures ("$43.58K") next to a
// % that drops its trailing zero ("+52%"). Trailing zeros are kept on purpose:
// the digit count is what keeps the columns lined up.
function toSigDigits(v, sig) {
  if (!v) return (0).toFixed(sig - 1);
  const rounded = roundToSigFigs(v, sig);
  const decimals = Math.max(0, sig - Math.floor(Math.log10(Math.abs(rounded))) - 1);
  return rounded.toFixed(decimals);
}
const RANGE_MONEY_UNITS = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
function fmtRangeMoney(v, sig = 3) {
  const sign = v < 0 ? '-' : '';
  // Round first, then pick the unit: $999,600 at three digits is $1.00M, not $1000K.
  const abs = roundToSigFigs(Math.abs(v), sig);
  const unit = RANGE_MONEY_UNITS.find(([scale]) => abs >= scale);
  return unit ? `${sign}$${toSigDigits(abs / unit[0], sig)}${unit[1]}` : `${sign}$${toSigDigits(abs, sig)}`;
}
function fmtRangePct(p, sig = 3) {
  return toSigDigits(p, sig);
}
// The from → to pair gains digits only when both ends would otherwise print
// as the same value ("$43.6K → $43.6K" says nothing; "$43.58K → $43.62K" does).
function fmtRangeMoneyPair(v1, v2) {
  for (let sig = 3; sig < 6; sig++) {
    const a = fmtRangeMoney(v1, sig), b = fmtRangeMoney(v2, sig);
    if (a !== b || v1 === v2) return [a, b];
  }
  return [fmtRangeMoney(v1, 5), fmtRangeMoney(v2, 5)];
}
// How much time a drag-selected range spans, in the coarsest units that
// still read naturally — "1 year 2 months", "1 month", "1 week", "3 days" —
// rather than a raw day count. Calendar-aware (years/months come from actual
// calendar fields, not a fixed 365/30-day approximation), so e.g. exactly
// one calendar year always reads as "1 year" regardless of leap years.
function formatRangeDuration(fromDate, toDate) {
  const from = new Date(fromDate + 'T00:00:00Z');
  const to = new Date(toDate + 'T00:00:00Z');
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  let months = to.getUTCMonth() - from.getUTCMonth();
  if (to.getUTCDate() < from.getUTCDate()) months--;
  if (months < 0) { years--; months += 12; }
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (years > 0) return months > 0 ? `${plural(years, 'year')} ${plural(months, 'month')}` : plural(years, 'year');
  if (months > 0) return plural(months, 'month');
  const totalDays = Math.round((to - from) / 86400000);
  const weeks = Math.floor(totalDays / 7);
  return weeks > 0 ? plural(weeks, 'week') : plural(Math.max(totalDays, 0), 'day');
}
// Drag-to-select-a-range's per-line % change (see chart.canvas's mousedown/
// mousemove/mouseup handlers, chart creation). EVERY visible line gets a
// value — not just the 4 LEGEND_ORDER ones (that scoping was v1's mistake:
// a saved or custom/library-derived strategy's line never got a value even
// though it's drawn right there on the chart). A hidden line is skipped
// (nothing to show), and a line missing/non-finite/<=0 data at either
// endpoint is skipped too (same guard computeDayChange already uses for the
// day-change badge — reused directly here since the math is identical, just
// start/end instead of yesterday/today). A line that can sit at or under zero
// (`_signed`, the real account's Profit) keeps its change there too: a loss
// at either end is a value, and it used to drop the line from the readout
// (the user, 2026-11-11: "percentage change is not visible for profit line").
function computeRangeChangeByIdx(c, startIdx, endIdx) {
  const out = {};
  c.data.datasets.forEach((ds, i) => {
    if (!ds || ds._isShift || !c.isDatasetVisible(i)) return;
    const delta = (ds._signed ? computeSignedChange : computeDayChange)(ds.data[endIdx], ds.data[startIdx]);
    if (delta) out[i] = delta;
  });
  return out;
}
// The eye that shows or hides a line: open while it shows, struck through while hidden. The legend's chips and the
// header's strategy blend (js/strategy-library.js) both draw it, so it stays one mark.
function eyeIconSvg(isHidden, cls = 'legend-eye') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isHidden
    ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'
    : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'}</svg>`;
}

// Build legend-chip HTML for a list of dataset indices. Used by both the
// main top-of-chart legend and the strategy side-panel's nested chips.
function buildLegendChipsHtml(indices, opts) {
  if (!chart) return '';
  const includeMore = !(opts && opts.noMore);
  const cagrMap = window._cagrByDatasetIdx || {};
  const metrics = window._strategyMetrics || {};
  // Drag-to-select-a-range override: while a selection is active, the top
  // row shows that range's % change instead of full-period CAGR (same row,
  // same positive/negative coloring — just a different source number and
  // label). Only ever set for LEGEND_ORDER's indices (computeRangeChangeByIdx),
  // so a sub-chip (e.g. a 9sig sub-series) never picks one up by accident.
  const rangeMap = window._rangeChangeByIdx || null;
  const out = [];
  for (const i of indices) {
    const ds = chart.data.datasets[i];
    if (!ds || ds._isShift) continue;
    const isHidden = !chart.isDatasetVisible(i);
    const dotColor = typeof ds.borderColor === 'string' ? ds.borderColor : "#7a7aa6";
    const rangeDelta = rangeMap && rangeMap[i];
    const primaryLabel = rangeDelta ? 'Range' : 'CAGR';
    const primaryVal = rangeDelta ? rangeDelta.pct : cagrMap[i];
    const m = metrics[i];
    // Two-line metrics block: CAGR (or Range, see above) row on top, max
    // drawdown below. Each row is "label value" so users can tell them apart
    // at a glance. Only rendered for main-strategy chips that have computed
    // metrics.
    let metricsHtml = '';
    if (primaryVal !== undefined && Number.isFinite(primaryVal)) {
      const primarySign = primaryVal >= 0 ? '+' : '';
      const primaryCls  = primaryVal >= 0 ? 'positive' : 'negative';
      const primaryStr  = `${primarySign}${primaryVal.toFixed(1)}%`;
      let ddRow = '';
      if (m && Number.isFinite(m.maxDD)) {
        const ddStr = fmtDD(m.maxDD);
        const ddRange = (typeof fmtDDRange === 'function') ? fmtDDRange(m.ddPeak, m.ddTrough) : '';
        const rangeHtml = ddRange ? `<span class="legend-metric-range">${ddRange}</span>` : '';
        ddRow = `
          <div class="legend-metric-row">
            <span class="legend-metric-label">DD</span>
            <span class="legend-metric-value negative">${ddStr}</span>${m.ddYear ? yearDDHtml(m.ddYear) : ''}
            ${rangeHtml}
          </div>`;
      }
      metricsHtml = `
        <div class="legend-metrics">
          <div class="legend-metric-row">
            <span class="legend-metric-label">${primaryLabel}</span>
            <span class="legend-metric-value ${primaryCls}">${primaryStr}</span>${m && Number.isFinite(m.cagrYear) ? yearCagrHtml(m.cagrYear) : ''}
          </div>
          ${ddRow}
        </div>`;
    }
    const moreBtn = includeMore
      ? `<button type="button" class="legend-more" aria-label="Open details panel" title="Open details panel">
           <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><polyline points="17 9 14 12 17 15"/></svg>
         </button>`
      : '';
    out.push(
      `<div class="legend-chip${isHidden ? ' legend-hidden' : ''}" data-idx="${i}" role="button" tabindex="0" title="Click the eye or name to show or hide">
        ${eyeIconSvg(isHidden)}
        <span class="legend-dot" style="background:${dotColor}"></span>
        <span class="legend-name">${ds.label}</span>
        ${metricsHtml}
        ${moreBtn}
      </div>`
    );
  }
  return out.join('');
}

function renderChartLegend() {
  const host = document.getElementById('chart-legend');
  if (!host || !chart) return;
  host.innerHTML = buildLegendChipsHtml(LEGEND_ORDER);
  // The header's strategy blend shows its line's CAGR and drawdown while its eye shows it (js/strategy-library.js).
  if (typeof slUpdateMixEye === 'function') slUpdateMixEye();
}

let _currentPanelIdx = null;

// Strategy rules panel for 9sig — recomputed each time it's rendered so it
// reflects the user's current underlying, growth %, 30-down threshold, and
// spike-reset trigger. Plain-English version designed so a non-technical
// reader can follow it without referencing the original Jason Kelly book.
function buildNineSigRulesHtml() {
  const ul   = ((document.getElementById('select-9sig-underlying') || {}).value || 'tqqq').toUpperCase();
  const g    = +((document.getElementById('select-9sig-growth')    || {}).value) || 9;
  const name = (typeof nineSigName === 'function') ? nineSigName() : (g + 'sig');
  const cd   = +((document.getElementById('select-9sig-crashdrop') || {}).value) || 30;
  const sp   = +((document.getElementById('select-9sig-spike')     || {}).value);
  const cashP  = +((document.getElementById('select-9sig-cash') || {}).value) || 0;
  const stockP = 100 - cashP;
  const bp     = +((document.getElementById('select-9sig-buypower') || {}).value) || 90;

  const crashRule = cd >= 100
    ? `<span style="color:var(--text-muted)">(30-down protection: off at ${cd}%)</span>`
    : `When ${ul} is more than <b>${cd}%</b> below its 2-year high, <b>skip selling for up to two quarters in a row</b> — don't dump in a crash. After two skips, sell anyway.`;
  const spikeRule = sp <= 0
    ? `<span style="color:var(--text-muted)">(Spike-reset: off)</span>`
    : `If ${ul} <b>gains more than ${sp}% in a single quarter</b> and you still hold ≥${stockP}% in it, hard-rebalance back to ${stockP}/${cashP} — lock in the windfall.`;

  return `
    <div class="strategy-panel-section-label">${name} explained</div>
    <div class="strategy-rules">
      <div style="margin-bottom:10px;color:var(--text)">
        <b>The idea:</b> each quarter, ${ul} should grow by ${g}%. If it grew faster, sell the excess to cash. If slower, buy more with cash. That's it.
      </div>

      <div style="margin-top:14px;font-weight:600;color:var(--text)">How it actually works</div>
      <div style="margin-top:6px">
        <b>1. Start.</b> Put ${stockP}% of your money in ${ul}, ${cashP}% in cash. Write down the value of the ${ul} side — that's your <b>target</b>.
      </div>
      <div style="margin-top:6px">
        <b>2. Every quarter, before deciding anything:</b>
        <ul style="margin:4px 0 0 18px;padding:0">
          <li>Grow the target by <b>${g}%</b>.</li>
          <li>If you added new cash this quarter (monthly contributions), raise the target by <b>half</b> of that new cash too.</li>
        </ul>
      </div>
      <div style="margin-top:6px">
        <b>3. Now check ${ul} against the target:</b>
        <ul style="margin:4px 0 0 18px;padding:0">
          <li><b>${ul} worth more than target?</b> Sell the excess back to cash.</li>
          <li><b>${ul} worth less than target?</b> Buy more from cash to close the gap.</li>
          <li><b>Equal?</b> Hold.</li>
        </ul>
      </div>

      <div style="margin-top:14px;font-weight:600;color:var(--text)">Safety rails</div>
      <div style="margin-top:6px">
        &bull; <b>${bp}% buying power.</b> A buy never spends more than ${bp}% of your cash${bp < 100 ? ' — you keep some spare cash' : ''}.
      </div>
      <div style="margin-top:6px">
        &bull; <b>30-down no-sell.</b> ${crashRule}
      </div>
      <div style="margin-top:6px">
        &bull; <b>Spike reset.</b> ${spikeRule}
      </div>

      <div style="margin-top:14px;font-size:calc(11px * var(--ui-scale));color:var(--text-muted);line-height:1.5">
        Monthly contributions always go straight to cash (never directly into ${ul}) — the quarterly rebalance is what moves money into stock. The target rising by half of new cash keeps it honest: half of every dollar you add is "expected" to flow into ${ul} eventually.
      </div>
    </div>
  `;
}

// Inline icon set (Feather-style, stroke = currentColor) for the metric cards.
const STAT_ICONS = {
  trendUp:   '<path d="M22 7l-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  trendDown: '<path d="M22 17l-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
  dollar:    '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  flag:      '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  clock:     '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  sliders:   '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  activity:  '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  shield:    '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
};
function statIcon(name) {
  return `<span class="strategy-stat-icon"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${STAT_ICONS[name] || ''}</svg></span>`;
}
// One metric card: icon + label head, big value, optional sub-line. `tip`
// adds a hover-info (?) next to the label using the shared .info-icon tooltip.
// `delta` is an optional { text, tone } badge shown next to the value — e.g.
// a custom strategy reporting how much a reading moved since yesterday.
// `tone` is a pre-resolved CSS class ('positive'/'negative'/''), same as
// `valueCls` — callers resolve raw tone strings ('good'/'bad'/...) before
// passing them in, so this stays a plain rendering function.
function statCard(label, icon, value, valueCls, sub, tip, delta) {
  const info = tip ? ` <span class="info-icon" tabindex="0" data-tip="${tip}">ⓘ</span>` : '';
  const deltaHtml = delta && delta.text ? ` <span class="strategy-stat-delta ${delta.tone || ''}">${delta.text}</span>` : '';
  return `<div class="strategy-stat">
      <div class="strategy-stat-head"><span class="strategy-stat-label">${label}${info}</span>${statIcon(icon)}</div>
      <div class="strategy-stat-value ${valueCls || ''}">${value}${deltaHtml}</div>
      ${sub ? `<div class="strategy-stat-range">${sub}</div>` : ''}
    </div>`;
}

// Live signal dashboard for the SMA strategy — reads the current control
// values and reports where the signal stands as of the most recent trading
// day: the signal asset vs its moving average, how long it's been on that
// side, the RSI gauges, and the bubble-insurance gauge. Recomputed whenever the
// SMA panel re-renders, so it tracks whatever knobs the user is turning.
function buildSignalMetricsHtml() {
  if (typeof daily === 'undefined' || !daily || !daily.length) return '';
  if (typeof smaAtDailyByKey === 'undefined' || !smaAtDailyByKey) return '';
  const g = (id) => (document.getElementById(id) || {}).value;
  const smaAsset = (g('select-sma-asset') || 'qqq').toLowerCase();
  const win      = +g('select-sma-window') || 200;
  const ohWin    = +g('select-sma-rsi-oh-window') || 10;
  const coolWin  = +g('select-sma-rsi-cool-window') || 10;
  const rsiOh    = +g('select-sma-rsi-oh') || 0;
  const rsiCool  = +g('select-sma-rsi-cool') || 0;
  const bgAsset  = (g('select-sma-bg-asset') || 'qqq').toLowerCase();
  const bgGtfo   = +g('select-sma-bg-gtfo') || 0;
  // The bubble brake has its OWN moving-average window; fall back to the main SMA
  // window when unset (mirrors the engine's `bgWindow = +opts.bgWindow || smaWindow`).
  const bgWin    = +g('select-sma-bg-window') || win;
  const entryBuf = +g('select-sma-entry-buf') || 0;
  const exitBuf  = +g('select-sma-exit-buf') || 0;

  const di = daily.length - 1;
  const dateStr = daily[di].date;
  const smaArr = smaAtDailyByKey[smaAsset + '_' + win];
  if (!smaArr || smaArr[di] == null) return '';
  const price = daily[di][smaAsset];
  const sma   = smaArr[di];
  const pct   = (price / sma - 1) * 100;
  const above = price > sma;
  // Consecutive trading days the signal asset has been on its current side.
  let days = 0;
  for (let j = di; j >= 0; j--) {
    const s = smaArr[j]; if (s == null) break;
    if ((daily[j][smaAsset] > s) === above) days++; else break;
  }
  // Entry/exit buffer bands — how far the price still is from the trigger.
  const enterAt = sma * (1 + entryBuf / 100);
  const exitAt  = sma * (1 - exitBuf / 100);

  const AN = smaAsset.toUpperCase();
  const red = (t) => `<span style="color:var(--red)">${t}</span>`;

  const rsiCard = (label, w, thr, cmp, tip) => {
    const arr = (typeof rsiAtDailyByKey !== 'undefined' && rsiAtDailyByKey) ? rsiAtDailyByKey[smaAsset + '_' + w] : null;
    const v = arr && arr[di] != null ? arr[di] : null;
    const vStr = v == null ? '—' : v.toFixed(1);
    let sub;
    if (thr <= 0) sub = 'off';
    else if (v == null) sub = '';
    else { const hit = cmp === 'above' ? v >= thr : v <= thr; sub = hit ? red(`${cmp} ${thr} · hit`) : `${cmp} ${thr}`; }
    return statCard(`RSI(${w}) · ${label}`, 'activity', vStr, '', sub, tip);
  };

  const cards = [];
  cards.push(statCard(`${AN} vs ${win}-day avg`, above ? 'trendUp' : 'trendDown',
    `${above ? '▲' : '▼'} ${above ? '+' : '−'}${Math.abs(pct).toFixed(2)}%`,
    above ? 'positive' : 'negative',
    `${fmtLogPrice(price)} vs ${fmtLogPrice(sma)} avg`,
    `The signal ticker's latest close against its ${win}-day moving average.&#10;Above = the trend rule is in and holds the 3× fund. Below = out.&#10;This is the main buy and sell signal.`));
  cards.push(statCard(`Days ${above ? 'above' : 'below'} avg`, 'clock', String(days), '',
    `since ${AN} last crossed`,
    `Trading days in a row ${AN} has stayed on this side of the moving average.&#10;That is how long the current trend signal has held.`));
  if (entryBuf > 0 || exitBuf > 0) cards.push(statCard('Buffer bands', 'sliders',
    `+${entryBuf}% / −${exitBuf}%`, '',
    `buy &gt; ${fmtLogPrice(enterAt)} · sell &lt; ${fmtLogPrice(exitAt)}`,
    `The prices your buffers set.&#10;You buy only once the price is ${entryBuf}% above the average. You sell only once it is ${exitBuf}% below.&#10;The gap between them stops flip-flopping at the line.`));
  cards.push(rsiCard('sell', ohWin, rsiOh, 'above',
    `Relative Strength Index of ${AN} over ${ohWin} days: a 0–100 momentum gauge.&#10;How it's calculated:&#10;1. Take each day's change from the previous close. Split it into up moves and down moves.&#10;2. Keep a ${ohWin}-day Wilder-smoothed average of each: newAvg = (prevAvg × ${ohWin - 1} + today) ÷ ${ohWin}.&#10;3. RS = avg gain ÷ avg loss.&#10;4. RSI = 100 − 100 ÷ (1 + RS).&#10;50 = ups and downs balanced. Above about 70 = ran up fast. Below about 30 = sold off hard.&#10;Sell rule: sell when RSI climbs above your overheat level${rsiOh > 0 ? ` (${rsiOh})` : ''}.`));
  cards.push(rsiCard('buy', coolWin, rsiCool, 'below',
    `Relative Strength Index of ${AN} over ${coolWin} days: a 0–100 momentum gauge.&#10;How it's calculated:&#10;1. Take each day's change from the previous close. Split it into up moves and down moves.&#10;2. Keep a ${coolWin}-day Wilder-smoothed average of each: newAvg = (prevAvg × ${coolWin - 1} + today) ÷ ${coolWin}.&#10;3. RS = avg gain ÷ avg loss.&#10;4. RSI = 100 − 100 ÷ (1 + RS).&#10;50 = ups and downs balanced. Above about 70 = ran up fast. Below about 30 = sold off hard.&#10;Buy rule: wait until RSI cools below your level${rsiCool > 0 ? ` (${rsiCool})` : ''} before buying back, so you don't buy at an overheated top.`));

  const bgArr = smaAtDailyByKey[bgAsset + '_' + bgWin];
  if (bgArr && bgArr[di] != null) {
    const bp = daily[di][bgAsset], bs = bgArr[di];
    const babove = (bp / bs - 1) * 100;
    const armed = bgGtfo > 0 && babove >= bgGtfo;
    const sub = armed ? red('⚠ armed — would sell to cash')
              : (bgGtfo > 0 ? `to cash at +${bgGtfo}%` : 'off');
    cards.push(statCard(`${bgAsset.toUpperCase()} vs ${bgWin}-day avg`, 'shield',
      `${babove >= 0 ? '+' : '−'}${Math.abs(babove).toFixed(2)}%`,
      armed ? 'negative' : (babove >= 0 ? 'positive' : 'negative'), sub,
      `Bubble insurance gauge: how far ${bgAsset.toUpperCase()} sits above its own ${bgWin}-day average.&#10;${bgGtfo > 0 ? `At +${bgGtfo}%, the brake sells everything to cash, whatever the main signal says.` : 'The brake is off. No cash trigger is set.'}`));
  }

  // --- "Right now" decision -------------------------------------------------
  // Fold every live signal into the single action a fresh lump sum would take
  // today, and show what each metric is individually pushing toward. Mirrors the
  // engine's evalSignal + bodyguard for an entry from flat.
  const primary = (g('select-sma-underlying') || smaAsset).toLowerCase();
  const backup  = (g('select-sma-out-asset') || 'cash').toLowerCase();
  const easeIn  = +g('select-sma-dca-in') || 0;
  const P = primary.toUpperCase();
  const B = backup === 'cash' ? 'cash' : backup.toUpperCase();
  const rk = (w) => (typeof rsiAtDailyByKey !== 'undefined' && rsiAtDailyByKey) ? rsiAtDailyByKey[smaAsset + '_' + w] : null;
  const ohA = rk(ohWin), clA = rk(coolWin);
  const ohV = ohA && ohA[di] != null ? ohA[di] : null;
  const clV = clA && clA[di] != null ? clA[di] : null;
  const bgPct = (bgArr && bgArr[di] != null) ? (daily[di][bgAsset] / bgArr[di] - 1) * 100 : null;
  const pctStr = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;

  const trendIn = pct > entryBuf;
  const hot     = rsiOh > 0 && ohV != null && ohV >= rsiOh;
  const blocked = rsiCool > 0 && clV != null && clV >= rsiCool;
  const armed   = bgGtfo > 0 && bgPct != null && bgPct >= bgGtfo;

  const rV = (v, d = 1) => v == null ? '—' : v.toFixed(d);
  const reasons = [];
  reasons.push({ lean: trendIn ? 'buy' : 'out', name: 'Trend',
    val: `${AN} ${pctStr(pct)} vs ${win}d`, tag: trendIn ? `in · ${P}` : `out · ${B}` });
  if (rsiOh > 0) reasons.push({ lean: hot ? 'out' : 'buy', name: 'Overheat',
    val: `RSI(${ohWin}) ${rV(ohV)}`, tag: hot ? `sell ≥${rsiOh}` : 'clear' });
  if (rsiCool > 0) reasons.push({ lean: blocked ? 'out' : 'buy', name: 'Re-entry',
    val: `RSI(${coolWin}) ${rV(clV)}`, tag: blocked ? `wait <${rsiCool}` : 'open' });
  if (bgGtfo > 0) reasons.push({ lean: armed ? 'cash' : 'buy', name: 'Bubble',
    val: `${bgAsset.toUpperCase()} ${bgPct == null ? '—' : pctStr(bgPct)}`, tag: armed ? `cash +${bgGtfo}%` : 'off' });

  let action, cls, note;
  if (armed) { action = 'Move to cash'; cls = 'cash'; note = 'the bubble brake overrides the trend'; }
  else if (trendIn && !hot && !blocked) { action = `Buy ${P}`; cls = 'buy'; note = easeIn > 1 ? `eased in over ${easeIn} trading days` : 'all at once'; }
  else { const inCash = B === 'cash'; action = inCash ? 'Stay in cash' : `Buy ${B}`; cls = 'hold'; note = inCash ? 'buy signal is off' : 'the backup fund — buy signal is off'; }

  const decisionHtml = `
    <div class="strategy-panel-section-label" style="margin-top:22px">Right now</div>
    <div class="signal-decision">
      <div class="sd-hero sd-${cls}">
        <span class="sd-hero-lead">Lump sum today</span>
        <span class="sd-hero-action">${action}</span>
        ${note ? `<span class="sd-hero-note">${note}</span>` : ''}
      </div>
      <div class="sd-signals">${reasons.map(r => `<div class="sd-sig sd-lean-${r.lean}"><span class="sd-dot"></span><span class="sd-sig-name">${r.name}</span><span class="sd-sig-val">${r.val}</span><span class="sd-sig-tag">${r.tag}</span></div>`).join('')}</div>
    </div>`;

  return `
    <div class="strategy-panel-section-label" style="margin-top:24px">Signal metrics <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--text-muted)">· as of ${fmtLogDate(dateStr)}</span></div>
    <div class="strategy-stats">${cards.join('')}</div>
    ${decisionHtml}`;
}

// One smaLog row → { label, gain%, colour-class }. Shared by the transaction-log
// TABLE and the chart marker TOOLTIP so both always read identically. `label`
// names both legs of a trade (what was sold / bought); `gain` is the holding's
// own return since the previous action (null when it isn't meaningful — the
// second leg of a same-day switch); `ac` is the sell/buy/hold colour class.
function smaLogRowInfo(smaLog, i, ulName) {
  const l = smaLog[i];
  const prev = i > 0 ? smaLog[i - 1] : null;
  const held = (l.held || l.state || '').toString().toUpperCase();
  const from = prev ? (prev.held || prev.state || '').toString().toUpperCase() : '';
  const swap = (a, b) => a === 'CASH' ? `Buy ${b}`
                       : b === 'CASH' ? `Sell ${a} → cash`
                       : `Sell ${a} → buy ${b}`;
  const LABEL = {
    START: 'Start', ENTER: 'Buy ' + ulName, EXIT: 'Sell ' + ulName,
    'BG-GTFO': 'Bubble → cash', 'BG-CLEAR': 'Bubble over', END: 'End of range',
  };
  let label;
  switch (l.action) {
    case 'CONTRIB':  label = '+ ' + fmtFull(Math.round(l.contribAmt || 0)); break;
    case 'DCA-ADD':  label = `Buy more ${held}`; break; // an ease top-up slice
    case 'ENTER':
    case 'EXIT':     label = swap(from, held); break;
    case 'BG-GTFO':  label = `Bubble: sell ${from} → cash`; break;
    case 'BG-CLEAR': label = `Bubble over: buy ${held}`; break;
    default:         label = LABEL[l.action] || l.action; // START / END
  }
  let gain = null;
  // Skip the (%) when the previous row is the SAME day — that's the other leg of
  // a switch (sell then buy), so the gain would span a zero-length interval.
  if (prev && prev.total > 0 && l.date !== prev.date) {
    const contrib = (l.invested || 0) - (prev.invested || 0);
    gain = (l.total - prev.total - contrib) / prev.total * 100;
  }
  const ac = (l.action === 'EXIT' || l.action === 'BG-GTFO') ? 'action-sell'
           : (l.action === 'ENTER' || l.action === 'DCA-ADD') ? 'action-buy' : 'action-hold';
  return { label, gain, ac };
}

// Is an smaLog row a trade of the strategy's own ("Strategy trades only" keeps
// it)? The trades the chart marks, the slices of an eased buy, and an opening
// row that buys a fund; a contribution and the closing snapshot are neither.
function smaRowTraded(l) {
  return l.action in SMA_EVENT_STYLE || l.action === 'DCA-ADD' || (l.action === 'START' && logHoldsFund(l.held || l.state));
}

// Event-driven log table for the SMA strategy. Shows one row per actual
// trade (ENTER / EXIT) — not one row per quarter — because SMA only does
// something when the signal flips. Most quarters would just be noise.
function buildSmaLogTableHtml(smaLog) {
  if (!smaLog || smaLog.length === 0) return '';
  // The leveraged ETF the SMA strategy holds when "in" (TQQQ).
  const ulName = ((document.getElementById('select-sma-underlying') || {}).value || 'tqqq').toUpperCase();
  const rows = smaLog.map((l, i) => {
    // Action label, gain %, and colour class come from the shared helper so the
    // table and the chart marker tooltip always read identically.
    const { label: actionLabel, gain, ac } = smaLogRowInfo(smaLog, i, ulName);
    let gainCell = '';
    if (gain != null) {
      const gc = gain >= 0 ? 'action-buy' : 'action-sell';
      gainCell = ` <span class="${gc}">(${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)}%)</span>`;
    }
    // Trade rows have a chart marker (keyed by this row's index, i); tag them so
    // hovering the row can highlight that action point on the chart. START / END
    // rows have no marker. CONTRIB rows are tagged separately so the "hide
    // monthly" checkbox can collapse them.
    const hasMarker = !!(SMA_EVENT_STYLE[l.action] && l.total > 0);
    const cls = hasMarker ? 'log-row-mk'
              : l.action === 'CONTRIB' ? 'log-row-contrib'
              : l.action === 'DCA-ADD' ? 'log-row-dca' : '';
    const trAttr = logRowClassAttr(cls, smaRowTraded(l) ? LOG_TRADE_ROW : '') + (hasMarker ? ` data-mkey="${i}"` : '');
    // Fee paid on this row's trade. Sub-$1 fees keep 2 decimals; $0 shows a dash.
    const feeStr = !l.fee ? '—' : l.fee >= 1 ? fmtFull(Math.round(l.fee)) : '$' + l.fee.toFixed(2);
    // Allocation mix: what % sits in the fund you hold (primary TQQQ or the backup)
    // vs cash. Mid-ease you're split, e.g. "58% SPXL · 42% cash".
    const mixTot = l.total || 0;
    const pctFund = mixTot > 0 ? (l.stockVal || 0) / mixTot * 100 : 0;
    const pctCash = mixTot > 0 ? (l.cash || 0) / mixTot * 100 : 0;
    const mixParts = [];
    if (pctFund >= 0.5) mixParts.push(`${Math.round(pctFund)}% ${(l.held || '').toUpperCase()}`);
    if (pctCash >= 0.5) mixParts.push(`${Math.round(pctCash)}% cash`);
    const mixStr = mixParts.length ? mixParts.join(' · ') : (mixTot > 0 ? '100% cash' : '—');
    return `<tr${trAttr}>
      <td>${i}</td>
      <td>${fmtLogDate(l.date)}</td>
      <td class="${ac}">${actionLabel}${gainCell}</td>
      <td>${(l.held || l.state).toUpperCase()}</td>
      <td class="log-mix">${mixStr}</td>
      <td>${l.shares > 0 ? fmtLogPrice(l.stockVal / l.shares) : '—'}</td>
      <td>${fmtLogShares(l.shares)}</td>
      <td>${fmtFull(Math.round(l.stockVal))}</td>
      <td>${fmtFull(Math.round(l.cash))}</td>
      <td>${fmtFull(Math.round(l.total))}</td>
      <td>${fmtFull(l.invested)}</td>
      <td>${feeStr}</td>
    </tr>`;
  }).join('');
  const contribCount = smaLog.filter(l => l.action === 'CONTRIB').length;
  const easeCount = smaLog.filter(l => l.action === 'DCA-ADD').length;
  const totalFee = smaLog.reduce((s, l) => s + (l.fee || 0), 0);
  // Share of calendar time spent in each holding — weighted by the days between
  // events (the holding is constant between two log rows). Uses the same
  // held-asset resolution as the Holding column.
  const holdMs = {}; let holdTot = 0;
  for (let i = 0; i < smaLog.length - 1; i++) {
    const a = (smaLog[i].held || smaLog[i].state || 'cash').toUpperCase();
    const dt = Date.parse(smaLog[i + 1].date) - Date.parse(smaLog[i].date);
    if (dt > 0) { holdMs[a] = (holdMs[a] || 0) + dt; holdTot += dt; }
  }
  const holdChips = holdTot > 0 ? Object.entries(holdMs).sort((a, b) => b[1] - a[1]).map(([a, ms]) => {
    const yrs = ms / 31557600000; // 365.25 d
    return `<span style="margin-right:16px;white-space:nowrap"><b style="color:var(--text)">${a}</b> ${(ms / holdTot * 100).toFixed(1)}% <span style="opacity:.55">(${yrs >= 1 ? yrs.toFixed(1) + 'y' : Math.round(yrs * 12) + 'mo'})</span></span>`;
  }).join('') : '';
  const holdSummary = holdChips ? `<div style="font-size:calc(12px * var(--ui-scale));color:var(--text-muted);margin-top:10px"><span style="font-weight:600;color:var(--text);margin-right:8px">Time in each holding:</span>${holdChips}</div>` : '';
  const contribToggle = contribCount > 0 ? `
    <label class="log-contrib-toggle">
      <input type="checkbox" onchange="toggleSmaLogContrib(this.checked)" ${_smaLogHideContrib ? 'checked' : ''}>
      Hide monthly contributions (${contribCount})
    </label>` : '';
  const easeToggle = easeCount > 0 ? `
    <label class="log-contrib-toggle">
      <input type="checkbox" onchange="toggleSmaLogEase(this.checked)" ${_smaLogHideEase ? 'checked' : ''}>
      Hide ease-in slices (${easeCount})
    </label>` : '';
  const tradeCount = smaLog.filter(smaRowTraded).length;
  return `
    <div class="${logSectionClass(tradeCount)}">
    ${logSectionHeaderHtml('SMA Transaction Log')}
    ${logTogglesRowHtml(logTradesToggleHtml(tradeCount), contribToggle, easeToggle)}
    <div class="quarter-table-wrap${_smaLogHideContrib ? ' hide-contrib' : ''}${_smaLogHideEase ? ' hide-dca' : ''}">
      <table>
        <thead>
          <tr>
            <th># <span class="info-icon" tabindex="0" data-tip="Event number.&#10;0 is your first position. Each trade and each monthly contribution adds 1.">ⓘ</span></th>
            <th>Date <span class="info-icon" tabindex="0" data-tip="The trading day of this event.&#10;The log lists only days the strategy did something. Days it just held are not shown.">ⓘ</span></th>
            <th>Action <span class="info-icon" tabindex="0" data-tip="What the strategy did that day:&#10;• Start = your first position&#10;• Sell A → cash = sold your holding to cash&#10;• Buy B = bought B&#10;• Buy more B = one part of a spread-out buy, with its own fee. 'Hide ease-in slices' hides these&#10;• + $X = a monthly contribution went in&#10;• Bubble: sell A → cash = the bubble brake sold everything to cash&#10;• Bubble over: buy B = the brake let go and bought back in&#10;• End of range = a final snapshot on your last day, no trade. Its Total matches the chart's end&#10;A switch is 2 lines on one day, a sell then a buy. Each pays the trading cost.&#10;The (%) is the holding's own gain or loss since the previous action, without contributions. Green is up, red is down.">ⓘ</span></th>
            <th>Holding <span class="info-icon" tabindex="0" data-tip="What you owned right after this trade:&#10;• ${ulName} = the 3× fund, fully invested&#10;• QQQ / SPY = a plain, unleveraged fund, much safer&#10;• CASH = out of the market&#10;This can differ from the trend signal. When the bubble brake fires, the trend may still say 'in' while you sit in cash.">ⓘ</span></th>
            <th>Mix <span class="info-icon" tabindex="0" data-tip="How your money is split after this trade: primary fund (${ulName}) or backup fund, and cash.&#10;During a spread-out buy you're partly in. Example: '58% SPXL · 42% cash' while the backup buy fills in.">ⓘ</span></th>
            <th>Fund Price <span class="info-icon" tabindex="0" data-tip="Closing price that day of the fund in the Holding column.&#10;That is your primary fund when in, your backup fund when out.&#10;Blank (—) when you hold cash. Fund Price × Fund Shares = Stock Val.">ⓘ</span></th>
            <th>Fund Shares <span class="info-icon" tabindex="0" data-tip="Shares of the fund in the Holding column after this trade.&#10;0 only when you're fully in cash, as after every bubble-brake or sell-to-cash trade.">ⓘ</span></th>
            <th>Stock Val <span class="info-icon" tabindex="0" data-tip="Dollar value of the fund you held: everything in the portfolio except cash.">ⓘ</span></th>
            <th>Cash <span class="info-icon" tabindex="0" data-tip="Cash after this trade. It earns the cash interest rate until it's invested again.">ⓘ</span></th>
            <th>Total <span class="info-icon" tabindex="0" data-tip="Your whole portfolio that day: fund value + cash.&#10;The strategy's line on the chart shows this number.">ⓘ</span></th>
            <th>Invested <span class="info-icon" tabindex="0" data-tip="Money you had put in by this date: your starting amount plus every contribution so far.&#10;Total minus Invested is your profit.">ⓘ</span></th>
            <th>Fee <span class="info-icon" tabindex="0" data-tip="Trading cost paid on this trade: your fee % × the amount traded.&#10;Every sell and every part of a spread-out buy pays it.&#10;Contributions, Start and End of range pay nothing (—).">ⓘ</span></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${holdSummary}
    </div>
  `;
}

// Per-share price formatter — synthetic prices span tiny (1953) to large.
function fmtLogPrice(p) {
  if (!Number.isFinite(p) || p <= 0) return '–';
  if (p >= 1000) return '$' + p.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (p >= 1)    return '$' + p.toFixed(2);
  if (p >= 0.01) return '$' + p.toFixed(4);
  return '$' + p.toPrecision(2);
}
// Share-count formatter (a quantity, not dollars — no $).
function fmtLogShares(n) {
  if (!Number.isFinite(n)) return '–';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
  if (n >= 1)   return n.toFixed(2);
  return n.toFixed(4);
}

// Tooltip shown on a log's last (current-period) row. That period hasn't
// closed yet, so its values are the latest daily snapshot and move until the
// period ends.
const LOG_LATEST_TIP = "Latest reading. This period hasn't closed yet.&#10;The price is a snapshot from a couple of hours into the trading day. It can move a lot in the remaining 6 hours or so and may differ from the close.&#10;It updates with each next day's data.";
function latestBadge(isLast) {
  return isLast ? ` <span class="info-icon" tabindex="0" data-tip="${LOG_LATEST_TIP}">ⓘ</span>` : '';
}

// Per-period "new money in" for a log: first period = the initial lump sum,
// later periods = the contributions that landed during that period (derived
// from the running cumulative `invested`). All strategies share the same
// contribution schedule, so this is computed once from the 9sig log.
function newMoneyPerPeriod(log) {
  return log.map((l, i) => (i === 0 ? l.invested : l.invested - log[i - 1].invested));
}

// Generic per-period log for strategies without a bespoke table (Buy & Hold,
// Invested Compounded). Columns: Date · Type · New $ · Value. `typeFor(i, nm)`
// returns the row's Type label; `valueAt(i)` the portfolio value that period.
function buildSimpleLogTableHtml(title, log, valueAt, typeFor) {
  if (!log || !log.length) return '';
  const nm = newMoneyPerPeriod(log);
  const last = log.length - 1;
  const rows = log.map((l, i) => `<tr${i === last ? ' class="log-latest"' : ''}>
      <td>${i}</td>
      <td>${fmtLogDate(l.date)}</td>
      <td>${typeFor(i, nm[i])}${latestBadge(i === last)}</td>
      <td>${nm[i] > 0 ? fmtFull(Math.round(nm[i])) : '—'}</td>
      <td>${fmtFull(Math.round(valueAt(i)))}</td>
    </tr>`).join('');
  return `
    <div class="log-section">
    ${logSectionHeaderHtml(title)}
    <div class="quarter-table-wrap">
      <table>
        <thead><tr><th># <span class="info-icon" tabindex="0" data-tip="Period number, starting at 0.">ⓘ</span></th><th>Date</th><th>Type</th><th>New $</th><th>Value</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    </div>
  `;
}

// Buy & Hold log. Columns: Date · Type · New $ · {UL} Price · {UL} Shares ·
// Value. `series` is the selected underlying's point array (carries price +
// shares per period). With no contributions the intermediate rows are just
// the price path, so we collapse to the buy (first) and latest (last) rows.
function buildBuyHoldLogTableHtml(title, log, series, ulName) {
  if (!log || !log.length || !series || !series.length) return '';
  const nm = newMoneyPerPeriod(log);
  const n = log.length;
  const last = n - 1;
  const hasContrib = nm.some((m, i) => i > 0 && m > 0);
  const indices = hasContrib ? log.map((_, i) => i) : (n > 1 ? [0, last] : [0]);
  const rows = indices.map(i => {
    const s = series[i] || {};
    const type = i === 0 ? 'Initial buy'
               : hasContrib ? (nm[i] > 0 ? 'Monthly investment' : 'Hold')
               : 'Latest';
    // Buy & hold trades once, at the start; every later purchase is new money's.
    return `<tr${logRowClassAttr(i === last ? 'log-latest' : '', i === 0 ? LOG_TRADE_ROW : '')}>
      <td>${i}</td>
      <td>${fmtLogDate(log[i].date)}</td>
      <td>${type}${latestBadge(i === last)}</td>
      <td>${nm[i] > 0 ? fmtFull(Math.round(nm[i])) : '—'}</td>
      <td>${fmtLogPrice(s.price)}</td>
      <td>${fmtLogShares(s.shares)}</td>
      <td>${fmtFull(Math.round(s.value || 0))}</td>
    </tr>`;
  }).join('');
  const tradeCount = 1;   // the initial buy
  return `
    <div class="${logSectionClass(tradeCount)}">
    ${logSectionHeaderHtml(title)}
    ${logTogglesRowHtml(logTradesToggleHtml(tradeCount))}
    <div class="quarter-table-wrap">
      <table>
        <thead><tr><th># <span class="info-icon" tabindex="0" data-tip="Period number, counting every period. The first buy is 0.&#10;With no contributions the table shows only the first and last periods, so the numbers can jump.">ⓘ</span></th><th>Date</th><th>Type</th><th>New $</th><th>${ulName} Price</th><th>${ulName} Shares</th><th>Value</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    </div>
  `;
}

// Is a 9sig log row a trade of the strategy's own ("Strategy trades only"
// keeps it)? A rebalance that sold, bought or reset after a spike, and the
// opening purchase; a rebalance that held and the latest snapshot are neither.
function nineSigRowTraded(l) {
  return /^(SELL|BUY|RESET)/.test(l.action) || (l.action === 'START' && l.tqqqVal > 0);
}

function buildLogTableHtml(d) {
  if (!d || !d.log || !d.log.length) return '';
  // Column names follow whichever underlying the 9sig run trades (TQQQ).
  const ulName = ((document.getElementById('select-9sig-underlying') || {}).value || 'tqqq').toUpperCase();
  const nm = newMoneyPerPeriod(d.log);
  const fmtPrice = fmtLogPrice;
  const fmtShares = fmtLogShares;
  const lastIdx = d.log.length - 1;
  const rows = d.log.map((l, i) => {
    const ac = l.action.startsWith('SELL') ? 'action-sell' : l.action.startsWith('BUY') ? 'action-buy' : 'action-hold';
    const shares = l.price > 0 ? l.tqqqVal / l.price : 0;
    const type = i === 0 ? 'Initial' : 'Rebalance';
    return `<tr${logRowClassAttr(i === lastIdx ? 'log-latest' : '', nineSigRowTraded(l) ? LOG_TRADE_ROW : '')}>
      <td>${i}</td>
      <td>${fmtLogDate(l.date)}</td>
      <td>${type}${latestBadge(i === lastIdx)}</td>
      <td>${nm[i] > 0 ? fmtFull(Math.round(nm[i])) : '—'}</td>
      <td>${fmtPrice(l.price)}</td>
      <td>${fmtShares(shares)}</td>
      <td>${fmtFull(Math.round(l.tqqqVal))}</td>
      <td style="color:#d9631a">${fmtFull(Math.round(l.target))}</td>
      <td>${fmtFull(Math.round(l.cash))}</td>
      <td>${fmtFull(Math.round(l.total))}</td>
      <td>${!l.fee ? '—' : (l.fee >= 1 ? fmtFull(Math.round(l.fee)) : '+$' + l.fee.toFixed(2))}</td>
      <td class="${ac} log-action">${l.action}</td>
    </tr>`;
  }).join('');
  const tradeCount = d.log.filter(nineSigRowTraded).length;
  return `
    <div class="${logSectionClass(tradeCount)}">
    ${logSectionHeaderHtml('Rebalance Log')}
    ${logTogglesRowHtml(logTradesToggleHtml(tradeCount))}
    <div class="quarter-table-wrap">
      <table>
        <thead>
          <tr>
            <th># <span class="info-icon" tabindex="0" data-tip="Rebalance number.&#10;0 is your first position. Each rebalance adds 1, so the last number is the count of rebalances.">ⓘ</span></th>
            <th>Date</th>
            <th>Type</th>
            <th>New $</th>
            <th>${ulName} Price</th>
            <th>${ulName} Shares</th>
            <th>${ulName} Val</th>
            <th>Target</th>
            <th>Cash</th>
            <th>Total Portfolio</th>
            <th>Fee <span class="info-icon" tabindex="0" data-tip="Trading cost paid on this rebalance: your fee % × the dollars traded.&#10;It applies to sells, buys, spike resets and any contribution put straight into stock.&#10;A HOLD pays nothing (—).">ⓘ</span></th>
            <th class="log-action">Action</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    </div>
  `;
}

// Render the 4-stat grid (CAGR / Start / End / Max DD) for one dataset idx.
// Stats come from window._strategyMetrics, populated each render(). Returns
// an empty string when there are no metrics for the idx.
function renderStatsGrid(idx) {
  let m = (window._strategyMetrics || {})[idx];
  // When a saved strategy is open for editing, the panel describes THAT strategy,
  // not the canonical base line — show its own metrics instead. (The top legend
  // chip keeps reading _strategyMetrics, so it still shows the canonical base.)
  const ecid = window._editingConfigId;
  if (ecid && typeof getSavedConfigs === 'function') {
    const cfg = getSavedConfigs().find(c => c.id === ecid);
    if (cfg && cfg.type !== 'custom' && PANEL_IDX_BY_KEY[cfg.type] === idx) {
      const cm = (window._configMetrics || {})[ecid];
      if (cm) m = { cagr: cm.cagr, cagrYear: cm.cagrYear, start: cm.start, end: cm.end, maxDD: cm.maxDD, ddPeak: cm.ddPeak, ddTrough: cm.ddTrough, ddYear: cm.ddYear };
    }
  }
  if (!m) return '';
  const cagrSign = m.cagr >= 0 ? '+' : '';
  const cagrCls  = m.cagr >= 0 ? 'positive' : 'negative';
  const cagrStr  = Number.isFinite(m.cagr) ? `${cagrSign}${m.cagr.toFixed(1)}%` : '–';
  const ddStr    = fmtDD(m.maxDD);
  const ddRange  = (typeof fmtDDRange === 'function') ? fmtDDRange(m.ddPeak, m.ddTrough) : '';
  const ddRangeHtml = ddRange ? `<div class="strategy-stat-range">${ddRange}</div>` : '';
  return `
    <div class="strategy-stats">
      ${statCard('CAGR', m.cagr >= 0 ? 'trendUp' : 'trendDown', cagrStr, cagrCls, Number.isFinite(m.cagrYear) ? `${dataYear()} so far: ${fmtWholePct(m.cagrYear)}` : '',
        'Money-weighted yearly growth rate (IRR).&#10;Each dollar counts by how long it was invested, so early money counts more than in a simple end ÷ start rate.')}
      ${statCard('Starting Balance', 'dollar', fmtFull(Math.round(m.start)), '', '',
        'Value at the start of the selected period: the initial amount put to work.')}
      ${statCard('Ending Balance', 'flag', fmtFull(Math.round(m.end)), '', '',
        'Portfolio value at the end of the selected period.&#10;The strategy line ends here on the chart.')}
      ${statCard('Max Drawdown', 'trendDown', ddStr, 'negative', [ddRange, m.ddYear ? `${dataYear()} so far: ${fmtCardDD(m.ddYear.pct)}` : ''].filter(Boolean).join('<br>'),
        'The worst drop from a peak to a low in this period.&#10;Checked at every daily close, so crashes within a quarter count.&#10;The dates below show when it happened.')}
    </div>
  `;
}

// Map of dataset idx → IDs of "live" control blocks that get appended into
// the panel body for that strategy. The actual elements live in a hidden
// host outside the panel so they keep their state/listeners across the
// frequent body re-renders fired by refreshAllLegends().
const PANEL_LIVE_CONTROLS = {
  0: ['9sig-controls', 'what-if-controls'],  // 9sig sidebar: strategy knobs + "what if" experiments (envelope + deploy)
  2: ['bh-controls'],                        // Buy & Hold sidebar: underlying selector (consolidated chip)
  7: ['invested-controls'],                  // Invested Compounded sidebar: the cash interest-rate slider
  8: ['sma-controls'],                       // SMA sidebar: asset + window + underlying selectors
};
const ALL_LIVE_CONTROL_IDS = Array.from(
  new Set(Object.values(PANEL_LIVE_CONTROLS).flat())
);

// Move any currently-injected live control nodes back to their hidden
// hosts. Must be called before replacing innerHTML, otherwise the children
// would be discarded along with the body's old contents.
function detachLiveControls() {
  for (const id of ALL_LIVE_CONTROL_IDS) {
    const node = document.getElementById(id);
    if (!node) continue;
    const host = document.getElementById(id + '-host');
    if (host && node.parentNode !== host) host.appendChild(node);
  }
}

// While a range input that lives INSIDE the panel is being dragged, its
// continuous `input` events fire render() → refreshAllLegends() → this
// function, which would detach + re-prepend the control mid-drag and break
// the drag. Suppress the rebuild during the drag; a final rebuild runs on
// release (see the mouseup/touchend handlers below).
let _suppressPanelRebuild = false;
function _onPanelControlDragStart(e) {
  const t = e.target;
  if (t && t.closest && t.closest('.strategy-panel-content')
      && t.matches && t.matches('input[type="range"]')) {
    _suppressPanelRebuild = true;
  }
}
function _onPanelControlDragEnd() {
  if (!_suppressPanelRebuild) return;
  _suppressPanelRebuild = false;
  if (_currentPanelIdx !== null) renderStrategyPanelBody(_currentPanelIdx);
}
document.addEventListener('mousedown', _onPanelControlDragStart);
document.addEventListener('mouseup', _onPanelControlDragEnd);
document.addEventListener('touchstart', _onPanelControlDragStart, { passive: true });
document.addEventListener('touchend', _onPanelControlDragEnd);

function renderStrategyPanelBody(idx) {
  const body = document.getElementById('strategy-panel-body');
  if (!body || !chart) return;
  // Don't clobber the panel while a slider inside it is being dragged.
  if (_suppressPanelRebuild) return;
  // Snapshot every live-control <select> value before the DOM moves below.
  // Re-inserting a <select> reverts it to its `selected`-attribute default
  // in some browsers, which would silently undo the user's last pick (the
  // chart already rendered with the new value, but the select + its preview
  // trigger would snap back). We restore the snapshot after re-attaching.
  const _selSnap = [];
  for (const id of ALL_LIVE_CONTROL_IDS) {
    const node = document.getElementById(id);
    if (node) node.querySelectorAll('select').forEach(s => _selSnap.push([s, s.value]));
  }
  // Preserve scroll position across the innerHTML rebuild — otherwise toggling
  // a sub-series chip (or any re-render) snaps the sidebar back to the top.
  const _scrollTop = body.scrollTop;
  // Detach hosted controls before clobbering innerHTML.
  detachLiveControls();
  let html = '';
  // Line-color picker + save/update bar for saved strategies (saved-configs.js).
  // Appear right under the live controls (which get prepended below).
  if (PANEL_KEY_BY_IDX[idx] != null) {
    if (typeof buildColorPickerHtml === 'function') html += buildColorPickerHtml(PANEL_KEY_BY_IDX[idx]);
    if (typeof buildPanelSaveBarHtml === 'function') html += buildPanelSaveBarHtml(PANEL_KEY_BY_IDX[idx]);
  }
  // Sub-series chips (9sig's Holding/Target/Cash). When editing a SAVED 9sig the
  // chips toggle THAT strategy's own breakdown lines (per-strategy, persistent —
  // see buildConfigSubChipsHtml); otherwise they toggle the main's datasets 1/5/6.
  const subs = SUB_LEGEND[idx];
  const editingSavedOfType = window._editingConfigId && typeof getSavedConfigs === 'function'
    && getSavedConfigs().find(c => c.id === window._editingConfigId && c.type === PANEL_KEY_BY_IDX[idx]);
  if (subs && subs.length) {
    const chipsHtml = editingSavedOfType && typeof buildConfigSubChipsHtml === 'function'
      ? buildConfigSubChipsHtml(editingSavedOfType)
      : buildLegendChipsHtml(subs, { noMore: true });
    html += `
      <div class="strategy-panel-section-label">Sub-series</div>
      <div class="legend-chip-group">${chipsHtml}</div>
    `;
  }
  html += renderStatsGrid(idx);
  // The signal chart, as custom strategies have one (nativeSignalChart); the
  // eye on each of its end labels hides that line.
  const signal = nativeSignalChart(idx);
  if (signal) {
    html += `<div class="strategy-panel-section-label" style="margin-top:14px">Signal chart</div>`
      + buildCustomLinesChartHtml(signal.cfg, signal.lines, signal.log, body.clientWidth, { home: signal.home, holdings: signal.holdings });
  }
  // 9sig-specific content: log first, then the "explained" rules block
  // (rules are reference material; the live log is what the user usually
  // wants to scan after tweaking the controls).
  if (idx === 0) {
    html += buildLogTableHtml(_logData);
    html += `<div class="strategy-rules-wrap" style="margin-top:24px">${buildNineSigRulesHtml()}</div>`;
  }
  // Buy & Hold (idx 2): per-period log of the selected underlying's value.
  // No rebalancing — Type is "Monthly investment" when a contribution lands,
  // else "Hold".
  if (idx === 2 && _logData && _logData.log) {
    const bhKey = ((document.getElementById('select-bh-underlying') || {}).value) || 'tqqq';
    const bhSeries = bhKey === 'qqq'  ? _logData.qqqPoints
                   : bhKey === 'spy'  ? _logData.spyPoints
                   : bhKey === 'qld'  ? _logData.qldPoints
                   : bhKey === 'sso'  ? _logData.ssoPoints
                   : bhKey === 'spxl' ? _logData.spxlPoints
                   : bhKey === 'sqqq' ? _logData.sqqqPoints
                   : bhKey === 'gld'  ? _logData.gldPoints
                   : bhKey === 'soxl' ? _logData.soxlPoints
                   : bhKey === 'soxx' ? _logData.soxxPoints
                   : bhKey === 'soxs' ? _logData.soxsPoints
                   : bhKey === 'psq'  ? _logData.psqPoints
                   : bhKey === 'qid'  ? _logData.qidPoints
                   : bhKey === 'brkb' ? _logData.brkbPoints
                   :                    _logData.bhPoints;
    html += buildBuyHoldLogTableHtml('Buy & Hold Log', _logData.log, bhSeries, bhKey.toUpperCase());
  }
  // Invested Compounded (idx 7): contributions parked in interest-bearing cash.
  if (idx === 7 && _logData && _logData.log) {
    html += buildSimpleLogTableHtml('Invested Compounded Log', _logData.log,
      (i) => _logData.log[i].investedCompounded,
      (i, m) => i === 0 ? 'Initial' : (m > 0 ? 'Monthly investment' : 'Interest'));
  }
  // SMA-specific content: live signal dashboard + event-driven transaction log.
  if (idx === 8) {
    html += buildSignalMetricsHtml();
    if (_logData && _logData.smaLog) html += buildSmaLogTableHtml(_logData.smaLog);
  }
  body.innerHTML = html;
  // Re-attach live control nodes for this idx (if any). Configuration
  // controls live at the TOP of the panel — above stats/rules/log — so they
  // don't get buried under long content like the rebalance log.
  const liveIds = PANEL_LIVE_CONTROLS[idx];
  if (liveIds) {
    // Reverse so successive prepends preserve the declared order.
    for (const id of [...liveIds].reverse()) {
      const node = document.getElementById(id);
      if (node) body.prepend(node);
    }
  }
  // Restore any <select> values the DOM moves reverted.
  for (const [s, v] of _selSnap) { if (s.value !== v) s.value = v; }
  // The Settings header above the controls, read from the restored values:
  // Fit and Reset to default (js/saved-configs.js).
  if (PANEL_KEY_BY_IDX[idx] != null && typeof buildNativeSettingsHeaderHtml === 'function') {
    body.insertAdjacentHTML('afterbegin', buildNativeSettingsHeaderHtml(PANEL_KEY_BY_IDX[idx]));
  }
  // Preview-dropdown trigger labels read the (now-correct) select values.
  if (typeof window.refreshPreviewTriggers === 'function') window.refreshPreviewTriggers();
  // Restore the pre-rebuild scroll position.
  body.scrollTop = _scrollTop;
  // Width changes (docking, the divider) redraw the signal chart so its text
  // stays the right size (js/signal-chart.js's _miniChartResizeObs).
  if (_miniChartResizeObs && !body._miniObserved) {
    _miniChartResizeObs.observe(body);
    body._miniObserved = true;
  }
}

// ── Signal charts for the built-in SMA and 9sig panels ─────────────────────
// The signal chart custom strategies have (js/signal-chart.js), for the two
// built-in engines, so every strategy in the library shows one, the presets
// included (SMA 200, 9sig, the overfit rows). The panel's strategy is the one
// its controls hold: the base line's, or the saved strategy being edited,
// whose run _logData carries then.
//   SMA: the signal ticker's daily close, its N-day average and the buffer
//   lines around it, from the daily arrays the engine itself reads
//   (dailyRows, smaAtDailyByKey), over the whole history. Each RSI rule gets
//   the RSI itself in a panel of its own, as the library's SMA entries have
//   (the user, 2026-11-23: RSI "visible in the sygnal chars everywehrere
//   where it's used"): the reading and its level, which names in brackets
//   the close that would put the RSI on it (rsiLevel). The bubble brake is
//   its ticker's average plus the trigger, with that ticker's own close when
//   it is not the signal ticker. Then the run's trades, and those of a run on
//   $10,000 over the years before it, so zooming out shows them too. The
//   chart rests on the main run's range.
//   9sig: the fund holding against the signal line, daily. The holding is the
//   shares each rebalance left times that day's close (the main chart's
//   drawdown revalues it the same way); the line runs from each rebalance's
//   target to the next one's. Its trades are the rebalances that bought or
//   sold.
// Rows follow the custom log's shape: one per day with the line values and
// what is held, and a trade row in the chart's vocabulary (buy, sell) with
// the portfolio value and a note wherever the engine traded.
const NATIVE_HISTORY_MONEY = 10000;
// The SMA panel's strategy settings, as render() hands them to the engine.
function smaPanelOpts() {
  return {
    smaAsset: ((document.getElementById('select-sma-asset') || {}).value || 'qqq').toLowerCase(),
    smaWindow: +((document.getElementById('select-sma-window') || {}).value) || 200,
    underlyingCol: ulColFromVal((document.getElementById('select-sma-underlying') || {}).value),
    ...readSmaBaseOpts(),
  };
}
// The panel's ticker as the trade text shows it; cash stays lowercase.
const _heldName = h => (!h || h === 'cash') ? 'cash' : String(h).toUpperCase();
// The SMA run over the years before the main run, on $10,000 and no
// contributions (the chart shows its trades, which follow prices, never its
// money): its trades before the main run's first day. One run per settings
// and start, kept until either changes.
let _smaHistory = { key: null, trades: [] };
function smaHistoryTrades(o, start) {
  const key = JSON.stringify(o) + '|' + start;
  if (_smaHistory.key === key) return _smaHistory.trades;
  const first = dailyRows[0][0];
  const r = first < start
    ? simulateSMA(NATIVE_HISTORY_MONEY, 0, 0, 0, quarterlyData.length - 1, 0, { ...o, entryDateOverride: first, exitDateOverride: start })
    : null;
  _smaHistory = { key, trades: r && r.smaLog ? r.smaLog.filter(t => t.date < start) : [] };
  return _smaHistory.trades;
}
// The close each day that would put RSI(w) of a price series at x: from the
// day before's close and Wilder averages (data.js's wilderAverages, the
// smoothing the engine's RSI uses). null until the RSI exists. Kept per
// series, window and threshold, since the whole history is drawn.
const _rsiLevelCache = new Map();
function rsiLevelSeries(col, w, x) {
  const key = col + '|' + w + '|' + x;
  if (_rsiLevelCache.has(key)) return _rsiLevelCache.get(key);
  const closes = dailyRows.map(r => r[col]);
  const { ag, al } = wilderAverages(closes, w);
  const out = closes.map((_, i) => i > 0 && ag[i - 1] != null ? rsiLevel(closes[i - 1], ag[i - 1], al[i - 1], w, x) : null);
  _rsiLevelCache.set(key, out);
  return out;
}
// An SMA trade in the chart's vocabulary, with what the lines say about it.
// The engine logs no reasons, so a note is written only where the day's
// closes show one: a buy closing over the buy line, a sell under the sell
// line or with RSI at its overheat level, the bubble brake and its release.
// Selling to cash is the sell leg of a move; buying the out ticker is its buy
// leg. A sale on the RSI is marked in the RSI's panel (firedBy).
const SMA_RSI_PANEL = 'RSI';
function smaChartTrade(t, o, price, c, overheat) {
  const A = o.smaAsset.toUpperCase(), W = o.smaWindow;
  const kind = t.action === 'ENTER' || t.action === 'BG-CLEAR' ? 'buy'
    : t.action === 'EXIT' || t.action === 'BG-GTFO' ? (t.held === 'cash' ? 'sell' : 'buy') : null;
  if (!kind) return null;
  let note = '', fired = null;
  if (t.action === 'BG-GTFO') note = `Bubble brake: ${o.bgAsset.toUpperCase()} ${o.bgGtfoPct}% or more over its ${o.bgWindow || W}-day average`;
  else if (t.action === 'BG-CLEAR') note = 'Bubble brake off';
  else if (t.action === 'EXIT' && t.held !== 'cash') note = `Parked in ${_heldName(t.held)} while out`;
  else if (c != null && kind === 'buy' && price > c * (1 + o.entryBufferPct / 100)) note = `${A} closed over its ${W}-day average${o.entryBufferPct > 0 ? ` +${o.entryBufferPct}%` : ''}`;
  else if (c != null && kind === 'sell' && price < c * (1 - o.exitBufferPct / 100)) note = `${A} closed under its ${W}-day average${o.exitBufferPct > 0 ? ` -${o.exitBufferPct}%` : ''}`;
  else if (overheat != null && kind === 'sell' && price >= overheat) { note = `RSI(${o.rsiOhWindow}) of ${A} at or over ${o.rsiOverheatThreshold}`; fired = SMA_RSI_PANEL; }
  return { action: kind, held: _heldName(t.held), value: t.total, note, ...(fired ? { firedBy: fired } : {}) };
}
function smaSignalChart() {
  const smaLog = _logData && _logData.smaLog;
  if (!smaLog || smaLog.length < 2 || !dailyRows || !smaAtDailyByKey) return null;
  const o = smaPanelOpts();
  const center = smaAtDailyByKey[o.smaAsset + '_' + o.smaWindow];
  if (!center) return null;
  const col = SMA_ASSET_COL[o.smaAsset] || SMA_ASSET_COL.qqq;
  const bgCol = SMA_ASSET_COL[o.bgAsset] || SMA_ASSET_COL.qqq;
  const bgCenter = o.bgGtfoPct > 0 ? smaAtDailyByKey[o.bgAsset + '_' + (o.bgWindow || o.smaWindow)] : null;
  const overheat = o.rsiOverheatThreshold > 0 ? rsiLevelSeries(col, o.rsiOhWindow, o.rsiOverheatThreshold) : null;
  const cool = o.rsiCoolThreshold > 0 ? rsiLevelSeries(col, o.rsiCoolWindow, o.rsiCoolThreshold) : null;
  // The RSI each rule reads, per daily index, as the engine reads it.
  const rsiSell = overheat ? rsiAtDailyByKey[o.smaAsset + '_' + o.rsiOhWindow] : null;
  const rsiBuy = cool ? rsiAtDailyByKey[o.smaAsset + '_' + o.rsiCoolWindow] : null;
  // A bubble brake read on another fund gets a panel of its own (a line's
  // group, js/signal-chart.js): that fund's price against its bubble line.
  // The panels are named once there is more than the price's: the RSI's, the
  // bubble brake's own.
  const ownPanel = bgCenter && bgCol !== col;
  const main = ownPanel || overheat || cool ? o.smaAsset.toUpperCase() : undefined, bubble = ownPanel ? o.bgAsset.toUpperCase() : main;
  const lines = [{ key: 'assetPrice', label: `${o.smaAsset.toUpperCase()} price`, group: main }, { key: 'center', label: `${o.smaWindow}-day average`, group: main }];
  if (o.entryBufferPct > 0) lines.push({ key: 'buyLine', label: `Buy line (+${o.entryBufferPct}%)`, group: main });
  if (o.exitBufferPct > 0) lines.push({ key: 'sellLine', label: `Sell line (-${o.exitBufferPct}%)`, group: main });
  // The RSI panel is drawn at full height (tall) with one rule on as with both: a reading that swings between 0 and 100 needs the room.
  if (overheat) lines.push({ key: 'rsiSell', label: `RSI(${o.rsiOhWindow})`, unit: 'num', group: SMA_RSI_PANEL, priceKey: 'assetPrice', tall: true },
    { key: 'rsiSellLevel', label: `Sell at ${o.rsiOverheatThreshold}`, unit: 'num', group: SMA_RSI_PANEL, priceKey: 'rsiSellLevelPx' });
  if (cool) lines.push({ key: 'rsiBuy', label: `RSI(${o.rsiCoolWindow})`, unit: 'num', group: SMA_RSI_PANEL, priceKey: 'assetPrice', tall: true },
    { key: 'rsiBuyLevel', label: `Buy under ${o.rsiCoolThreshold}`, unit: 'num', group: SMA_RSI_PANEL, priceKey: 'rsiBuyLevelPx' });
  if (ownPanel) lines.push({ key: 'bubblePrice', label: `${o.bgAsset.toUpperCase()} price`, group: bubble });
  if (bgCenter) lines.push({ key: 'bubbleLine', label: `${o.bgAsset.toUpperCase()} bubble line (+${o.bgGtfoPct}%)`, group: bubble });   // in the price's panel when it has none of its own: a line's group places it, wherever it stands in the list
  const start = smaLog[0].date, end = smaLog[smaLog.length - 1].date;
  const trades = smaHistoryTrades(o, start).concat(smaLog);
  const rows = [];
  let k = 0, held = 'cash';
  for (let i = 0; i < dailyRows.length && dailyRows[i][0] <= end; i++) {
    const date = dailyRows[i][0], price = dailyRows[i][col], c = center[i];
    const day = {
      date, assetPrice: price, center: c,
      buyLine: c != null && o.entryBufferPct > 0 ? c * (1 + o.entryBufferPct / 100) : null,
      sellLine: c != null && o.exitBufferPct > 0 ? c * (1 - o.exitBufferPct / 100) : null,
      rsiSell: rsiSell && rsiSell[i] != null ? rsiSell[i] : null,
      rsiSellLevel: rsiSell && rsiSell[i] != null ? o.rsiOverheatThreshold : null,
      rsiSellLevelPx: overheat ? overheat[i] : null,
      rsiBuy: rsiBuy && rsiBuy[i] != null ? rsiBuy[i] : null,
      rsiBuyLevel: rsiBuy && rsiBuy[i] != null ? o.rsiCoolThreshold : null,
      rsiBuyLevelPx: cool ? cool[i] : null,
      bubblePrice: bgCenter && bgCol !== col ? dailyRows[i][bgCol] : null,
      bubbleLine: bgCenter && bgCenter[i] != null ? bgCenter[i] * (1 + o.bgGtfoPct / 100) : null,
    };
    let traded = false;
    for (; k < trades.length && trades[k].date <= date; k++) {
      const t = trades[k];
      held = _heldName(t.held);
      const trade = t.date === date ? smaChartTrade(t, o, price, c, overheat && overheat[i]) : null;
      // The bubble brake's trades are marked in its own panel when it has one.
      if (trade) { rows.push({ ...day, ...trade, ...(bubble && /^BG-/.test(t.action) ? { firedBy: bubble } : {}) }); traded = true; }
    }
    if (!traded) rows.push({ ...day, held });
  }
  // The engine's control points (date, shares per fund, cash) are the
  // holdings the chart's tooltip names.
  return { lines, rows, home: { t0: Date.parse(start), t1: Date.parse(end) }, holdings: _logData.smaControls || null };
}
// A 9sig rebalance as the signal chart's trade row, or null for a row that trades nothing. The
// rebalance's own words: "BUY $12.3K", "SELL $8.1K (30d expired)", "RESET $40K (spike)". A
// sell's row holds cash, so the trade reads "Sell TQQQ". UL: the fund it trades. why: the reason
// in a few words, with the amount, for a saved 9sig's card (dayEventOf, js/signal-chart.js).
function nineSigChartTrade(r, UL) {
  const amount = (String(r.action).match(/\$[^\s)]+/) || [''])[0], verb = String(r.action).split(' ')[0];
  if (verb === 'BUY') return { action: 'buy', value: r.total, why: `Buy ${amount}: the holding is under the signal line`, note: `Bought ${amount} of ${UL}: the holding was under the signal line${/\(part\)/.test(r.action) ? '; cash ran short' : ''}` };
  if (verb === 'SELL') return { action: 'sell', held: 'cash', value: r.total, why: `Sell ${amount}: the holding is over the signal line`, note: `Sold ${amount} of ${UL}: the holding was over the signal line${/expired/.test(r.action) ? '; the crash rule\'s skipped sells ran out' : ''}` };
  if (verb === 'RESET') return { action: 'sell', held: 'cash', value: r.total, why: `Sell ${amount}: ${UL} doubled in a quarter`, note: `Spike reset: ${UL} doubled in a quarter, sold ${amount} back to 60%` };
  return null;
}
// ---- The day's event of a built-in engine ----
// A saved 9sig or SMA strategy's trade at the latest day's close, for its card (dayEventOf,
// js/signal-chart.js), from the engine's own log and the settings it ran on (o). Each hands
// dayEventOf the trade's row as the signal chart writes it, after a row that says what was held
// before it.
// 9sig: its last rebalance, when that falls on the data's latest day and the day closes the
// period. On any other day it is the rebalance the engine would make if the period ended today.
function nineSigDayEvent(log, o) {
  const r = log && log[log.length - 1];
  if (!r || r.date !== daily[daily.length - 1].date || !closesPeriod(r.date, PERIOD_KEY_BY_NAME[o.rebalancePeriod])) return null;
  const UL = (COL_TO_DAILY_KEY[o.underlyingCol] || 'tqqq').toUpperCase(), trade = nineSigChartTrade(r, UL);
  return trade ? dayEventOf([{ date: r.date, held: UL }, { date: r.date, held: UL, ...trade }]) : null;
}
// SMA: what it traded on the data's latest day. A move from one fund to another is two rows in
// its log, a sale and a buy: the card says it as one switch, with the first reason either gives.
function smaDayEvent(smaLog, o) {
  const i = dailyRows.length - 1, day = dailyRows[i][0], first = (smaLog || []).findIndex(t => t.date === day);
  if (first < 0) return null;
  const col = SMA_ASSET_COL[o.smaAsset] || SMA_ASSET_COL.qqq, center = smaAtDailyByKey[o.smaAsset + '_' + o.smaWindow];
  const overheat = o.rsiOverheatThreshold > 0 ? rsiLevelSeries(col, o.rsiOhWindow, o.rsiOverheatThreshold) : null;
  const legs = smaLog.slice(first).map(t => smaChartTrade(t, o, dailyRows[i][col], center ? center[i] : null, overheat && overheat[i])).filter(Boolean);
  if (!legs.length) return null;
  const from = _heldName(first ? smaLog[first - 1].held : 'cash'), last = legs[legs.length - 1], switched = from !== 'cash' && last.held !== 'cash' && from !== last.held;
  return dayEventOf([{ date: day, held: from }, { date: day, held: last.held, value: last.value, action: switched ? 'switch' : legs[0].action, note: legs.map(leg => leg.note).find(Boolean) || '' }]);
}
function nineSigSignalChart() {
  const log = _logData && _logData.log;
  if (!log || log.length < 2 || !daily || !dailyDateToIdx) return null;
  const key = COL_TO_DAILY_KEY[ulColFromVal((document.getElementById('select-9sig-underlying') || {}).value)] || 'tqqq';
  const UL = key.toUpperCase();
  // Keys apart from a saved 9sig's own sub-series (CONFIG_SUB_DEFS: holding,
  // target, cash), which share cfg.subShown with these lines' chips.
  const lines = [{ key: 'sigHolding', label: `${UL} holding` }, { key: 'sigLine', label: 'Signal line' }];
  const i0 = dailyDateToIdx.get(log[0].date), i1 = dailyDateToIdx.get(log[log.length - 1].date);
  if (i0 == null || i1 == null) return null;
  const rows = [], holdings = [];
  let k = 0;
  for (let i = i0; i <= i1; i++) {
    const date = daily[i].date;
    while (k + 1 < log.length && log[k + 1].date <= date) k++;
    const r = log[k], next = log[k + 1];
    const shares = r.price > 0 ? r.tqqqVal / r.price : 0, holding = shares * daily[i][key];
    const signal = next && r.target > 0 && next.target > 0
      ? r.target * Math.pow(next.target / r.target, (Date.parse(date) - Date.parse(r.date)) / (Date.parse(next.date) - Date.parse(r.date)))
      : r.target;
    // What the chart's tooltip names as the holding: the fund's shares and the
    // cash on every day, a sell's included (its row is held 'cash' below).
    holdings.push({ date, cash: r.cash, h: { [key]: shares } });
    const day = { date, sigHolding: holding, sigLine: signal, held: UL };
    rows.push({ ...day, ...(date === r.date ? nineSigChartTrade(r, UL) : null) });
  }
  // The engine's last period ends on the data's latest day. Unless the
  // calendar says that day closes the period, a rebalance there is the one it
  // would make if the period ended today: projected, so the signal chart
  // offers no action for it, and its note says so.
  const period = (document.getElementById('select-9sig-period') || {}).value || 'quarterly';
  const last = rows[rows.length - 1];
  if (last.action && last.date === daily[daily.length - 1].date && !closesPeriod(last.date, PERIOD_KEY_BY_NAME[period])) {
    last.projected = true;
    last.note += `; the rebalance if the ${period.replace(/ly$/, '')} ended today`;
  }
  return { lines, rows, home: null, holdings };
}
// A base line's chart's stand-in strategy, one per base line for the page's
// life: which signal lines it shows (subShown) and the order its panels were
// moved into (panelOrder); a saved strategy keeps both itself, as a custom
// strategy does.
const _baseSignalCfgs = {};
// The cfg a built-in panel's chart, its line chips and its panel grips read:
// the saved strategy being edited, or the base line's stand-in, keyed
// 'base-sma' / 'base-9sig' (js/saved-configs.js signalChartCfgOf finds either).
function nativeSignalCfg(idx) {
  const saved = window._editingConfigId && typeof getSavedConfigs === 'function' ? getSavedConfigs().find(c => c.id === window._editingConfigId) : null;
  if (saved) { saved.subShown = saved.subShown || {}; return saved; }
  const id = 'base-' + PANEL_KEY_BY_IDX[idx];
  const ds = chart && chart.data.datasets[idx];
  const cfg = _baseSignalCfgs[id] = _baseSignalCfgs[id] || { id, subShown: {} };
  cfg.color = ds && typeof ds.borderColor === 'string' ? ds.borderColor : null;
  return cfg;
}
// The open built-in panel's signal chart: its cfg, lines, rows and home view;
// null for a panel without one.
function nativeSignalChart(idx) {
  const built = idx === 8 ? smaSignalChart() : idx === 0 ? nineSigSignalChart() : null;
  if (!built) return null;
  return { cfg: nativeSignalCfg(idx), lines: built.lines, log: built.rows, home: built.home, holdings: built.holdings || null };
}

// Strategy detail side panel — opens when a legend chip's more-button is
// clicked. Title is the strategy name; body shows nested chips for any
// sub-series defined in SUB_LEGEND (e.g. 9sig's TQQQ holding/target/cash).
// ── Detail-panel emphasis ─────────────────────────────────────────────────
// When a strategy's detail sidebar is open, make its line stand out: double its
// stroke width and dim every OTHER line to 50% opacity. Dimming the border
// colour also dims that line's endpoint dot + label (they read borderColor).
function withAlpha(color, a) {
  if (typeof color !== 'string') return color;
  if (color[0] === '#') {
    let h = color.slice(1);
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) { const p = m[1].split(',').map(s => s.trim()); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
  return color;
}
// Which dataset does the open detail panel belong to? -1 = no panel open.
function activePanelDatasetIdx() {
  if (!chart || !chart.data) return -1;
  // Editing a saved/custom config → its OWN line is the active one (the base
  // line the shared sidebar sits on may be hidden). Match the main config line,
  // not its sub-series / envelope ghosts.
  const cid = window._editingConfigId || window._openCustomCfgId;
  if (cid) {
    const i = chart.data.datasets.findIndex(d => d && d._configId === cid && !d._configSub && !d._isShift);
    if (i >= 0) return i;
  }
  if (typeof _currentPanelIdx !== 'undefined' && _currentPanelIdx != null) return _currentPanelIdx;
  return -1;
}
function applyPanelEmphasis(doUpdate) {
  if (!chart || !chart.data) return;
  const ds = chart.data.datasets;
  const activeIdx = activePanelDatasetIdx();
  const active = activeIdx >= 0;
  // The open strategy's own extra lines (a saved or code strategy's Holding /
  // Target / Cash and other series, the base 9sig's datasets 1/5/6) belong to
  // it, so they keep full strength while everyone else's lines dim (the user,
  // 2026-11-04: "these lines are visible, but they are faded").
  const activeCfgId = active && ds[activeIdx] ? ds[activeIdx]._configId : null;
  const ownLines = new Set(active && typeof SUB_LEGEND !== 'undefined' && SUB_LEGEND[activeIdx] ? SUB_LEGEND[activeIdx] : []);
  ds.forEach((d, i) => {
    if (!d) return;
    // Refresh the canonical colour whenever the line isn't currently dimmed, so
    // line-colour overrides get picked up. Width isn't touched elsewhere, so
    // capture it just once.
    if (!d._emphDimmed && typeof d.borderColor === 'string') d._emphBaseC = d.borderColor;
    if (d._emphBaseW == null) d._emphBaseW = (d.borderWidth != null ? d.borderWidth : 1);
    const isActive = active && i === activeIdx;
    const isOwn = (activeCfgId != null && d._configSub && d._configId === activeCfgId) || ownLines.has(i);
    const isDim = active && !isActive && !isOwn;
    // The active SMA line, while the SMA panel is open, is fully replaced by the
    // detailed quarter+transaction overlay drawn in the marker plugin — so hide
    // its coarse smooth Chart.js line (0 width). The overlay draws at 2× itself.
    // Applies whether the active line is the base SMA (idx 8) or a saved SMA
    // config's own line — both open panel idx 8. A custom strategy's panel does
    // the same thing with its own log-detail overlay.
    const hideCoarse = isActive && ((typeof _currentPanelIdx !== 'undefined' && _currentPanelIdx === 8) || !!window._openCustomCfgId);
    d.borderWidth = hideCoarse ? 0 : (isActive ? d._emphBaseW * 2 : d._emphBaseW);
    if (d._emphBaseC) d.borderColor = isDim ? withAlpha(d._emphBaseC, 0.5) : d._emphBaseC;
    d._emphDimmed = isDim;
  });
  if (doUpdate !== false && chart.update) chart.update('none');
}

// A library "Try" marks the new config as editing WITHOUT opening the sidebar,
// so its line renders emphasized (bold, others dimmed). With no panel open
// there was previously no way out of that state short of opening and closing
// the sidebar — a click on the page background now dismisses it. Clicks inside
// panels, modals, pills, chips or form controls are left alone (and the Try
// click itself lands inside the library modal, so it can't self-dismiss).
document.addEventListener('click', (e) => {
  if (!window._editingConfigId) return;
  const panel = document.getElementById('strategy-panel');
  if (panel && panel.classList.contains('is-open')) return; // panel flows own the state
  const t = e.target;
  if (t && t.closest && t.closest('#strategy-panel, #saved-configs, #strategy-library-modal, .modal, .sc-modal-overlay, button, .legend-chip, select, input, label')) return;
  window._editingConfigId = null;
  applyPanelEmphasis();
});

function openStrategyPanel(idx) {
  const panel = document.getElementById('strategy-panel');
  const title = document.getElementById('strategy-panel-title');
  if (!panel) return;
  window._openCustomCfgId = null; // a base panel is opening, not a custom one
  const ds = chart && chart.data.datasets[idx];
  if (title && ds) title.textContent = ds.label;
  syncPanelStar();
  _currentPanelIdx = idx;
  renderStrategyPanelBody(idx);
  panel.classList.add('is-open');
  panel.setAttribute('aria-hidden', 'false');
  syncPanelDock();
  applyPanelEmphasis();
}
// Open the custom-strategy editor panel (code + generated controls + log).
function openCustomPanel(cfgId) {
  const panel = document.getElementById('strategy-panel');
  if (!panel) return;
  _currentPanelIdx = null;
  window._openCustomCfgId = cfgId;
  window._editingConfigId = cfgId;
  const cfg = (typeof getSavedConfigs === 'function') ? getSavedConfigs().find(c => c.id === cfgId) : null;
  const title = document.getElementById('strategy-panel-title');
  if (title && cfg) title.textContent = cfg.name;
  syncPanelStar();
  if (typeof renderCustomPanelBody === 'function') renderCustomPanelBody(cfgId);
  panel.classList.add('is-open');
  panel.setAttribute('aria-hidden', 'false');
  syncPanelDock();
  applyPanelEmphasis();
}
function closeStrategyPanel() {
  const panel = document.getElementById('strategy-panel');
  if (!panel) return;
  // Closing the panel means nothing is being edited — so the base lines must go
  // back to their fixed canonical state. Reset whichever base type's knobs were
  // loaded in the sidebar (a saved strategy left its params there) so the base
  // line doesn't keep showing those edits once the panel is gone.
  const openKey = getOpenPanelKey();
  if (openKey && typeof resetBaseControlsToCanonical === 'function') resetBaseControlsToCanonical(openKey);
  window._editingConfigId = null;
  window._pendingConfigName = null;
  window._openCustomCfgId = null;
  _currentPanelIdx = null;
  panel.classList.remove('is-open');
  panel.setAttribute('aria-hidden', 'true');
  syncPanelDock();
  if (openKey && typeof render === 'function') render();
  applyPanelEmphasis(); // restore all lines to full width/opacity
}
// From 680px wide the open panel docks: it moves into .layout as the first
// column, beside the chart, instead of floating over the page, so its signal
// chart and the main chart can be read and used together (styles.css,
// body.panel-docked). The controls card it replaces hides, and the card's
// contribution controls move into the header's free space so the money stays
// adjustable. The line was 901px until 2026-11-11: on a fold phone's inner
// screen (700 to 900px wide) the panel then covered the whole page with
// nothing to drag. Under 680px, a phone, the panel stays a full-width
// overlay: a split would leave neither side readable. Each moved element
// leaves a comment node in its usual spot, and undocking puts it back there.
const PANEL_DOCK_MQ = window.matchMedia('(min-width: 680px)');
const _panelDockSpots = new Map();
function _dockMove(el, parent, before) {
  const spot = document.createComment(`#${el.id} sits here while the strategy panel is not docked`);
  el.replaceWith(spot);
  _panelDockSpots.set(el, spot);
  parent.insertBefore(el, before);
}
function _dockReturn(el) {
  _panelDockSpots.get(el).replaceWith(el);
  _panelDockSpots.delete(el);
}
function syncPanelDock() {
  const panel = document.getElementById('strategy-panel');
  if (!panel) return;
  const dock = panel.classList.contains('is-open') && PANEL_DOCK_MQ.matches;
  if (dock === document.body.classList.contains('panel-docked')) return;
  const layout = document.querySelector('.layout');
  const header = document.querySelector('.header');
  const contrib = document.getElementById('contrib-controls');
  if (dock) {
    _dockMove(panel, layout, layout.firstChild);
    _dockMove(contrib, header, header.querySelector('.header-actions'));
  } else {
    _dockReturn(panel);
    _dockReturn(contrib);
  }
  document.body.classList.toggle('panel-docked', dock);
  // The docked width is clamped against the layout; the header's height
  // changed with the controls moving in or out.
  if (typeof applyPanelWidth === 'function') applyPanelWidth();
  fitChartHeight();
}
PANEL_DOCK_MQ.addEventListener('change', syncPanelDock);
// Gated close: when a BASE panel has edits that differ from canonical defaults,
// closing would silently reset them — so warn first. Editing a saved strategy
// auto-syncs live, so no warning is needed there.
function attemptCloseStrategyPanel() {
  const key = getOpenPanelKey();
  const editingSaved = window._editingConfigId
    && typeof getSavedConfigs === 'function'
    && getSavedConfigs().some(c => c.id === window._editingConfigId && c.type === key);
  const dirty = key && !editingSaved
    && typeof captureParams === 'function'
    && typeof captureDefaultParams === 'function'
    && typeof paramsEqual === 'function'
    && !paramsEqual(captureParams(key), captureDefaultParams(key), key);
  if (!dirty) { closeStrategyPanel(); return; }
  showUnsavedDialog(key,
    () => { if (typeof saveConfigFromType === 'function') saveConfigFromType(key); closeStrategyPanel(); },
    () => closeStrategyPanel());
}

// Stable keys for the openable strategy panels, so a share link can capture
// which sidebar was open without depending on dataset indices (which shift
// between versions). Used by shareConfig (controls.js) + restore (init.js).
const PANEL_KEY_BY_IDX = { 0: '9sig', 2: 'bh', 7: 'invested', 8: 'sma' };
const PANEL_IDX_BY_KEY = { '9sig': 0, 'bh': 2, 'invested': 7, 'sma': 8 };
function getOpenPanelKey() {
  return (_currentPanelIdx != null) ? (PANEL_KEY_BY_IDX[_currentPanelIdx] || null) : null;
}
function openPanelByKey(key) {
  const idx = PANEL_IDX_BY_KEY[key];
  if (idx != null) openStrategyPanel(idx);
}

// Re-render whichever legend surface(s) need updating after a visibility
// toggle — main legend always; the side panel's nested chips when open.
function refreshAllLegends() {
  renderChartLegend();
  // While a zoom or pan gesture re-runs the period every frame, the open panel
  // waits: rebuilding it each frame (its log, its signal chart) would make the
  // gesture crawl. The gesture's end renders it once (endZoomGesture).
  if (!_zoomGesture) {
    if (_currentPanelIdx !== null) renderStrategyPanelBody(_currentPanelIdx);
    if (window._openCustomCfgId && typeof renderCustomPanelBody === 'function') renderCustomPanelBody(window._openCustomCfgId);
  }
  if (typeof renderSavedConfigPills === 'function') renderSavedConfigPills();
}

// The x-axis date grain is the FINEST rebalance period among the 9sig strategies
// that will actually be drawn — the main 9sig (if its line is visible) plus every
// visible saved 9sig. Coarser strategies step-resample onto it without losing
// detail, and (crucially) it doesn't flip when the main resets on save/close.
// `livePeriod` is the edited strategy's own period (the main line uses it when the
// main is the one being drawn; otherwise the main is canonical/hidden).
const _PERIOD_RANK = { weekly: 0, monthly: 1, quarterly: 2, yearly: 3 };
function _finerPeriod(a, b) {
  if (!a) return b;
  if (!b) return a;
  return (_PERIOD_RANK[a] ?? 2) <= (_PERIOD_RANK[b] ?? 2) ? a : b;
}
// Whole-year span between two 'YYYY-MM-DD' dates — used only to decide the
// chart's sampling floor below, so an approximate 365.25-day year is fine.
function _yearsSpan(entryDate, exitDate) {
  if (!entryDate || !exitDate) return Infinity;
  const a = new Date(entryDate + 'T00:00:00Z'), b = new Date(exitDate + 'T00:00:00Z');
  return (b - a) / (365.25 * 24 * 3600 * 1000);
}
function chartDisplayPeriod(livePeriod, spanYears) {
  let p = null;
  // Main 9sig line: its period is the live (draft) period when we're editing the
  // main, or canonical quarterly when a saved strategy is being edited.
  const mainVisible = chart ? chart.isDatasetVisible(0) : false;
  if (mainVisible) p = window._editingConfigId ? 'quarterly' : livePeriod;
  if (typeof getSavedConfigs === 'function') {
    for (const c of getSavedConfigs()) {
      if (c.type === '9sig' && !c.hidden) {
        p = _finerPeriod(p, (c.params && c.params['select-9sig-period']) || 'quarterly');
      }
    }
  }
  // Floor the x-axis at QUARTERLY normally, or WEEKLY for a short (<10y)
  // window — a coarser strategy is still drawn/hovered at the floor's
  // resolution via the sim's sampleQuarterly/sampleWeekly snapshots (see
  // js/simulate.js). Go finer than the floor only when an even-finer
  // strategy (monthly / weekly) is actually visible.
  const floor = (spanYears != null && spanYears < 10) ? 'weekly' : 'quarterly';
  return _finerPeriod(p || livePeriod || floor, floor);
}

// Zoom and pan on the main chart move Entry and Exit, with the signal chart's
// gestures (js/signal-chart.js): ⌘/Ctrl + scroll narrows or widens the period
// around the date under the cursor (near the right edge that edge stays put),
// out as far as the visible strategies' history goes; ⌘/Ctrl + drag slides
// it; a double-click or Reset zoom brings back the Entry and Exit from before
// the zoom; Latest → slides the period to end on the latest day. Each step
// re-runs the strategies for the new period, as moving the slider does, so
// every line restarts at the initial investment on the new Entry and the
// legend's figures cover the new period. A plain drag still measures a range.
const CHART_ZOOM = { minSpanMs: 90 * 86400000, wheelK: 0.002, rightAnchorPx: 200, uiGapPx: 30, settleMs: 250 };
// The window (ms) the zoom last set, kept exact so trackpad-sized wheel steps
// add up between the trading days it snaps to, and `range`, the 'entry|exit'
// it became. render() drops it, with _zoomHome, once Entry or Exit changes
// some other way.
let _zoomWindow = null;
// The Entry/Exit inputs from before the zoom began; Reset puts them back.
let _zoomHome = null;
const ZOOM_INPUT_IDS = ['slider-entry', 'slider-exit', 'entry-exact-date', 'exit-exact-date'];
// Set while a ⌘/Ctrl + drag slides the period: where it started.
let _chartPan = null;
// Set while two fingers zoom and slide the period: the period, the fingers'
// distance and the date under their midpoint when the second finger landed.
let _chartPinch = null;
// A screen worked by finger: the zoom's hint names the pinch instead of a key.
const TOUCH_SCREEN = window.matchMedia('(hover: none) and (pointer: coarse)');
// True while a wheel or drag gesture changes the period every frame: the open
// strategy panel waits until the gesture ends (refreshAllLegends).
let _zoomGesture = false, _zoomSettleTimer = null, _zoomRenderRaf = null;
// The widest period: the earliest Entry the slider allows for the visible
// strategies (effectiveEntryMinQIdx; the sim enters at the end of the quarter
// before it) to the latest day.
function zoomBounds() {
  const floorIdx = typeof effectiveEntryMinQIdx === 'function' ? effectiveEntryMinQIdx() : 0;
  return { T0: Date.parse(quarterlyData[Math.max(0, floorIdx - 1)][0]), T1: Date.parse(daily[daily.length - 1].date) };
}
// The window a gesture starts from: the zoom's own, or the period on the chart.
function currentZoomWindow() {
  return _zoomWindow || { t0: Date.parse(chart._periodDates[0]), t1: Date.parse(chart._periodDates[1]) };
}
// The first trading day on or after time t.
function _firstDayFrom(t) {
  let lo = 0, hi = daily.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (Date.parse(daily[m].date) < t) lo = m + 1; else hi = m; }
  return lo;
}
// Set Entry and Exit to the window t0..t1 (ms) the way the date picker sets an
// exact day: snapped to trading days, the slider thumbs moved to their
// quarters. An Exit on the latest day clears its exact date instead, so the
// period keeps ending on the latest day as new data arrives. Rendered on the
// next frame, so a burst of wheel or drag events costs one run.
function setPeriodFromZoom(t0, t1) {
  if (!_zoomHome) _zoomHome = Object.fromEntries(ZOOM_INPUT_IDS.map(id => [id, document.getElementById(id).value]));
  const last = daily.length - 1;
  const entry = daily[_firstDayFrom(t0)].date;
  let x = _firstDayFrom(t1);
  if (Date.parse(daily[x].date) > t1) x--;
  const exit = daily[x].date;
  _zoomWindow = { t0, t1, range: entry + '|' + exit };
  document.getElementById('entry-exact-date').value = entry;
  document.getElementById('slider-entry').value = quarterIdxForDate(entry);
  document.getElementById('exit-exact-date').value = x === last ? '' : exit;
  document.getElementById('slider-exit').value = x === last ? quarterlyData.length - 1 : quarterIdxForDate(exit);
  if (!_zoomRenderRaf) _zoomRenderRaf = requestAnimationFrame(() => { _zoomRenderRaf = null; render(); });
}
// A wheel gesture ends once the wheel has been still for settleMs, a drag on
// mouseup. Then the period is saved and the open panel catches up.
function zoomGestureStep() {
  _zoomGesture = true;
  clearTimeout(_zoomSettleTimer);
  _zoomSettleTimer = setTimeout(endZoomGesture, CHART_ZOOM.settleMs);
}
function endZoomGesture() {
  clearTimeout(_zoomSettleTimer);
  if (_zoomRenderRaf) { cancelAnimationFrame(_zoomRenderRaf); _zoomRenderRaf = null; }
  _zoomGesture = false;
  saveSliders();
  render();
}
// Reset zoom and a double-click: the Entry and Exit from before the zoom.
function resetChartZoom() {
  if (!_zoomHome) return;
  for (const id of ZOOM_INPUT_IDS) document.getElementById(id).value = _zoomHome[id];
  _zoomHome = null;
  _zoomWindow = null;
  endZoomGesture();
}
// Latest →: the same length of period, ending on the latest day.
function zoomToLatest() {
  const { T1 } = zoomBounds(), cur = currentZoomWindow();
  setPeriodFromZoom(T1 - (cur.t1 - cur.t0), T1);
  endZoomGesture();
}
// − and +, a touch screen's zoom: the period halves or doubles with its end
// where it is (the user, 25 November 2026: "let's have a different zoom, like
// buttons or slider, that will zoom from the end of the chart"; on their phone
// a pinch still zoomed the browser's own page, which a browser set to always
// allow zooming does whatever the page asks).
function zoomFromEnd(factor) {
  const { T0, T1 } = zoomBounds(), cur = currentZoomWindow();
  const span = Math.max(Math.min(CHART_ZOOM.minSpanMs, T1 - T0), Math.min(cur.t1 - T0, (cur.t1 - cur.t0) * factor));
  setPeriodFromZoom(cur.t1 - span, cur.t1);
  endZoomGesture();
}
// The controls in the chart's bottom-right corner (index.html #chart-zoom-ui):
// a hint, and Latest → and Reset zoom after a zoom. The hint's wordings,
// longest first, go on to fitChartZoomUi, which shows the first that fits.
function renderChartZoomUi() {
  const hint = document.getElementById('chart-zoom-hint');
  const latest = document.getElementById('chart-zoom-latest');
  const reset = document.getElementById('chart-zoom-reset');
  if (!hint || !latest || !reset) return;
  reset.hidden = !_zoomHome;
  latest.hidden = !_zoomHome || chart._periodDates[1] === daily[daily.length - 1].date;
  // A touch screen has − and + in the hint's place; each is off where it has nowhere to go.
  const { T0, T1 } = zoomBounds(), cur = currentZoomWindow();
  document.getElementById('chart-zoom-steps').hidden = !TOUCH_SCREEN.matches;
  document.getElementById('chart-zoom-in').disabled = cur.t1 - cur.t0 <= Math.min(CHART_ZOOM.minSpanMs, T1 - T0);
  document.getElementById('chart-zoom-out').disabled = cur.t0 <= T0;
  hint._wordings = TOUCH_SCREEN.matches ? [] : [_zoomHome ? `${MOD_KEY} + drag to pan` : `${MOD_KEY} + scroll to zoom`];
}
// The width the visible zoom buttons take, which the end-label margin keeps
// for them (endLabelPlugin); 0 when none shows. The − and + pair counts as one.
function chartZoomButtonsWidth() {
  const ui = document.getElementById('chart-zoom-ui');
  if (!ui) return 0;
  const widths = [...ui.children].filter(el => el.id !== 'chart-zoom-hint' && !el.hidden).map(el => el.offsetWidth);
  // On a phone-width chart the buttons stack (styles.css), so they are as wide as the widest.
  if (getComputedStyle(ui).flexDirection === 'column') return Math.max(0, ...widths);
  return widths.reduce((w, width) => w + width, 0) + Math.max(0, widths.length - 1) * parseFloat(getComputedStyle(ui).columnGap);
}
// The controls get the room right of the last x-axis label; the hint takes
// the longest wording that fits there, or is dropped (the buttons' tooltips
// carry the instructions). Measured only when the wordings or the room
// changed, not on every hover redraw.
function fitChartZoomUi(c) {
  const ui = document.getElementById('chart-zoom-ui'), hint = document.getElementById('chart-zoom-hint');
  if (!ui || !hint || !hint._wordings || !c.chartArea) return;
  const room = Math.round(c.width - c.chartArea.right - CHART_ZOOM.uiGapPx);
  const key = [hint._wordings.join('/'), room, document.getElementById('chart-zoom-latest').hidden, document.getElementById('chart-zoom-reset').hidden].join('|');
  if (ui._fitKey === key) return;
  ui._fitKey = key;
  hint.hidden = false;
  for (const wording of hint._wordings) {
    hint.textContent = wording;
    if (ui.offsetWidth <= room) return;
  }
  hint.hidden = true;
}
// The chart's minimum plottable value is 1. Values below 1 (e.g. a strategy fully
// out of cash → Cash = 0) are raised to 1 so they always render: on a log axis 0
// can't be plotted (log of 0 is undefined) and the line would vanish; 1 keeps it
// continuous at the very bottom ("simulate zero"). Real gaps (null) are left alone.
// A line that can go below zero (the real account's Profit, flagged `_signed`)
// keeps its values. On the linear axis, which then starts at its lowest value
// instead of 0 (an unset minimum rounds down to a whole tick step: -$50K for a
// -$6K dip). On the log axis, which has no place under $1, they switch it to
// the signed log axis (registerSignedLogScale) for as long as one is there.
const CHART_MIN = 1;
function clampChartMin(chart) {
  if (!chart || !chart.data) return;
  const y = chart.options.scales.y, log = y.type !== 'linear';
  let lowest = 0, signedUnder = false;
  for (const ds of chart.data.datasets) {
    const d = ds.data;
    if (!d) continue;
    for (let i = 0; i < d.length; i++) {
      if (typeof d[i] !== 'number' || d[i] >= CHART_MIN) continue;
      if (!ds._signed) d[i] = CHART_MIN;
      else { signedUnder = true; lowest = Math.min(lowest, d[i]); }
    }
  }
  if (log) y.type = signedUnder ? 'signedLogarithmic' : 'logarithmic';
  else y.min = lowest;
}
// The log axis with room for a loss. A value v sits at
// sign(v) · log10(1 + |v| / c), where c is the largest loss on screen rounded
// up to a 1-2-5 step ($500 for a -$340 dip). Far above c, where the
// strategies' balances are, that is the log axis's shape; from -c to c it is
// close to linear, so a profit crossing zero draws as one unbroken line
// instead of diving through every decade between $1,000 and $1. With no loss
// on screen (Profit hidden from the legend until the next render) c is 1 and
// the axis is a log one.
// Registered when the chart is first built: the desktop widget's page loads
// this file without Chart.js.
function registerSignedLogScale() {
  const stepOf = v => Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
  const roundUp = v => Math.ceil(v / stepOf(v) - 1e-9) * stepOf(v);     // 57K → 60K
  const roundDown = v => Math.floor(v / stepOf(v) + 1e-9) * stepOf(v);  // 340 → 300
  const step125 = v => [1, 2, 5, 10].map(m => m * stepOf(v)).find(s => s >= v * (1 - 1e-9));   // 340 → 500
  const next125 = v => { const m = Math.round(v / stepOf(v)); return (m === 1 ? 2 : m === 2 ? 5 : 10) * stepOf(v); };
  class SignedLogScale extends Chart.LinearScale {
    static id = 'signedLogarithmic';
    _toAxis(v) { return Math.sign(v) * Math.log10(1 + Math.abs(v) / this._c); }
    _fromAxis(a) { return Math.sign(a) * this._c * (Math.pow(10, Math.abs(a)) - 1); }
    determineDataLimits() {
      super.determineDataLimits();
      this._c = this.min < 0 ? step125(-this.min) : 1;
    }
    // Bounds as the log axis rounds them: -c under a loss, else the lowest
    // value rounded down; the highest rounded up. Ticks at -c and zero, then
    // the 1-2-5 steps from c (or the first one over the lower bound) up,
    // thinned evenly to Y_TICKS in all with both ends kept.
    buildTicks() {
      const lo = this.min < 0 ? -this._c : this.min > 0 ? roundDown(this.min) : 0;
      const hi = roundUp(Math.max(this.max, this._c));
      const fixed = lo < 0 ? [lo, 0] : lo === 0 ? [0] : [];
      const steps = [];
      for (let v = step125(lo > 0 ? lo : this._c); v <= hi * (1 + 1e-9); v = next125(v)) steps.push(v);
      const room = Y_TICKS - fixed.length;
      const kept = steps.length <= room ? steps : Array.from({ length: room }, (_, i) => steps[Math.round(i * (steps.length - 1) / (room - 1))]);
      this.min = this.start = lo;
      this.max = this.end = hi;
      return fixed.concat([...new Set(kept)]).map(value => ({ value }));
    }
    configure() {
      super.configure();
      this._axisStart = this._toAxis(this.min);
      this._axisRange = this._toAxis(this.max) - this._axisStart;
    }
    getPixelForValue(value) {
      return value === null || isNaN(value) ? NaN : this.getPixelForDecimal((this._toAxis(value) - this._axisStart) / this._axisRange);
    }
    getValueForPixel(pixel) {
      return this._fromAxis(this._axisStart + this.getDecimalForPixel(pixel) * this._axisRange);
    }
  }
  Chart.register(SignedLogScale);
}
// Single delegated click handler — the legend HTML gets replaced on every
// render, so attaching here once on document avoids leaks/duplicate
// listeners while still working after re-renders.
document.addEventListener('click', (e) => {
  // More-button click → open the side panel for this strategy. Check this
  // first so we don't also fire the visibility toggle.
  const moreBtn = e.target.closest('.legend-more');
  if (moreBtn) {
    const chip = moreBtn.closest('.legend-chip[data-idx]');
    // Opening a base strategy's sidebar means we're editing the live config,
    // not a saved one — clear the saved-config edit target + any pending name.
    window._editingConfigId = null;
    window._pendingConfigName = null;
    if (chip) {
      const idx = +chip.dataset.idx;
      // "Open sig tqqq" = start from a clean canonical copy: reset this type's
      // knob controls so the base line doesn't inherit a saved strategy's params
      // that may still be loaded in the sidebar from a previous edit.
      const key = PANEL_KEY_BY_IDX[idx];
      if (key && typeof resetBaseControlsToCanonical === 'function') resetBaseControlsToCanonical(key);
      // The main strategy may have been auto-hidden by a previous save — re-show
      // it so you're not editing an invisible line.
      if (key && typeof setBaseStrategyVisibility === 'function') setBaseStrategyVisibility(key, true);
      openStrategyPanel(idx);
      if (typeof render === 'function') render();
    }
    return;
  }
  // Side-panel close button → close. Clicking the backdrop does NOT close
  // the panel: the user can keep tweaking strategy knobs in the sidebar and
  // see the chart update behind it without losing the panel each time they
  // click on the chart area. Use the × button or Esc to dismiss.
  if (e.target.closest('.strategy-panel-close')) {
    attemptCloseStrategyPanel();
    return;
  }
  // Anywhere else on the chip → toggle dataset visibility; its ⓘ (the year so far's) is read, on a phone by a tap.
  if (e.target.closest('.info-icon')) return;
  const chip = e.target.closest('.legend-chip[data-idx]');
  if (!chip || !chart) return;
  const idx = +chip.dataset.idx;
  if (!Number.isFinite(idx)) return;
  const nextVisible = !chart.isDatasetVisible(idx);
  chart.setDatasetVisibility(idx, nextVisible);
  // Re-showing the MAIN strategy resets it to its defaults — it's a fixed
  // canonical reference, not a place edits persist. Skip when a saved strategy of
  // this type is being edited (the base is already frozen canonical and its
  // controls belong to that saved strategy, so resetting would corrupt it).
  let forceRender = false;
  const baseKey = PANEL_KEY_BY_IDX[idx];
  if (nextVisible && baseKey != null) {
    const editingSavedOfType = window._editingConfigId
      && typeof getSavedConfigs === 'function'
      && getSavedConfigs().some(c => c.id === window._editingConfigId && c.type === baseKey);
    if (!editingSavedOfType && typeof resetBaseControlsToCanonical === 'function') {
      resetBaseControlsToCanonical(baseKey);
      forceRender = true;
    }
  }
  // When the user hides a parent chip, cascade-hide its sub-series too —
  // otherwise the orphaned Holding/Target/Cash lines would stay on the
  // chart with no parent line to anchor them. Showing the parent does NOT
  // auto-reveal sub-series (they're hidden by default and toggled via the
  // side panel).
  if (!nextVisible) {
    const subs = SUB_LEGEND[idx];
    if (subs) for (const sIdx of subs) chart.setDatasetVisibility(sIdx, false);
  }
  // The main 9sig's visibility changes which strategies the x-axis grain is
  // computed from (chartDisplayPeriod), so the chart must be fully recomputed.
  if (idx === 0) forceRender = true;
  // If we're going to render() anyway, do NOT also run an animated chart.update()
  // first: when the label count changes (e.g. 17↔62) the in-flight animated
  // update fights render()'s update('none') and leaves stale, looped line paths
  // ("going back in time"). Persist + render once, cleanly.
  if (forceRender) {
    if (typeof saveSliders === 'function') saveSliders();
    render();
    return;
  }
  // Snap (no animation) rather than animate. An animated toggle animates the
  // line's points and the y-axis bounds on separate tracks, so a just-shown line
  // — especially on a rapid hide→show before the prior animation settles — is
  // drawn at its true values while the viewport hasn't grown to fit it yet, and
  // it overflows off-screen. update('none') recomputes the scale and redraws in
  // one synchronous pass, so the line and its viewport are always in sync.
  chart.update('none');
  refreshAllLegends();
  // Persist so a plain page refresh keeps the same legend visibility mix.
  if (typeof saveSliders === 'function') saveSliders();
  // If the just-toggled dataset has a limited history (e.g. SMA),
  // re-render so the date-range floor recomputes and the slider snaps
  // forward if it was sitting before the new floor.
  if (typeof DATASET_IDX_TO_STRATEGY_KEY !== 'undefined') {
    const stratKey = DATASET_IDX_TO_STRATEGY_KEY[idx];
    const e = (stratKey != null && typeof earliestQIdxOf === 'function') ? earliestQIdxOf(stratKey) : 0;
    if (e > 0) render();
  }
});

// Esc closes the side panel too.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const panel = document.getElementById('strategy-panel');
  if (panel && panel.classList.contains('is-open')) attemptCloseStrategyPanel();
});

// Desktop-only: size .chart-container to fill whatever vertical space is
// actually left below the fold, without pushing the page tall enough to
// scroll. A pure-CSS stretch chain (body → grid → flex → flex-grow) turned
// out to fight itself — nested auto-height containers don't reliably clamp
// to "available space, no more" — so this measures the real rendered layout
// instead. It's exact in one pass: nothing above or below the chart depends
// on the chart's OWN height, only on how much taller/shorter it makes the
// page, so "how far is the entry/exit block's bottom edge from where it
// should end" IS the exact amount to grow or shrink the chart by.
let _chartFitRaf = null;
function fitChartHeight() {
  if (_chartFitRaf) return; // coalesce bursts (resize, rapid render() calls)
  _chartFitRaf = requestAnimationFrame(() => {
    _chartFitRaf = null;
    // Mobile/tablet keep their fixed 420px, unless the strategy panel is docked beside the chart (680px
    // and wider): then the chart fills the screen's height as on a desktop, and the panel's column with
    // it. Until 28 November 2026 a docked chart stayed 420px there and left the screen's lower part blank.
    if (window.innerWidth <= 900 && !document.body.classList.contains('panel-docked')) return;
    const container = document.querySelector('.chart-container');
    const controlGroup = document.querySelector('.right-col .control-group');
    if (!container || !controlGroup) return;
    const bodyPadBottom = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const target = window.innerHeight - bodyPadBottom - 4; // 4px margin against sub-pixel rounding
    const delta = target - controlGroup.getBoundingClientRect().bottom;
    const current = container.getBoundingClientRect().height;
    const next = Math.max(420, Math.min(1100, current + delta));
    if (Math.abs(next - current) < 1) return; // avoid redundant style writes
    document.documentElement.style.setProperty('--chart-fit-height', next + 'px');
  });
}
window.addEventListener('resize', fitChartHeight);

// The chart measures its own text before drawing it: the right margin kept for the
// end-of-line labels is the widest label, and a name too wide for it is wrapped. The first
// measuring can come before the page's fonts are in, and the fallback font's widths then stay
// in the layout while the text is drawn in the real font: a margin some pixels off, and a name
// wrapped at one place for the margin and at another on screen. So when fonts finish loading
// the chart lays itself out again.
document.fonts.addEventListener('loadingdone', () => { if (chart) chart.update('none'); });

// The ~15 select-sma-* knobs simulateSMA() needs beyond asset/window/underlying
// (those three differ by caller — see below). Both the main chart's live SMA
// line (render(), this file) and the analytics heatmap's SMA runs
// (js/analytics.js's _smaParamsForAnalytics) read this same set with the same
// defaults — shared here so a newly-added select-sma-* control (see .claude/CLAUDE.md's
// "Adding a new configurable control" checklist) only needs updating in one
// place, not two independently-typed copies that can quietly drift apart —
// the same failure shape this session already found and fixed three times
// (customSig, the param-bar preview cache, slRunCode).
function readSmaBaseOpts() {
  return {
    entryBufferPct:       +((document.getElementById('select-sma-entry-buf') || {}).value) || 0,
    exitBufferPct:        +((document.getElementById('select-sma-exit-buf')  || {}).value) || 0,
    rsiOverheatThreshold: +((document.getElementById('select-sma-rsi-oh')   || {}).value) || 0,
    rsiCoolThreshold:     +((document.getElementById('select-sma-rsi-cool') || {}).value) || 0,
    outAsset:       ((document.getElementById('select-sma-out-asset') || {}).value) || 'cash',
    dcaInMonths:    +((document.getElementById('select-sma-dca-in')      || {}).value) || 0,
    dcaToOutMonths: +((document.getElementById('select-sma-dca-to-out')  || {}).value) || 0,
    bgGtfoPct:      +((document.getElementById('select-sma-bg-gtfo')     || {}).value) || 0,
    bgAsset:        ((document.getElementById('select-sma-bg-asset')     || {}).value) || 'qqq',
    bgWindow:       +((document.getElementById('select-sma-bg-window')   || {}).value) || 0,
    tradeCostPct:   +((document.getElementById('select-sma-cost')        || {}).value) || 0,
    rsiOhWindow:    +((document.getElementById('select-sma-rsi-oh-window')   || {}).value) || 10,
    rsiCoolWindow:  +((document.getElementById('select-sma-rsi-cool-window') || {}).value) || 10,
    rebalanceCheck: 'daily',
    confirmBuySteps:  +((document.getElementById('select-sma-confirm-buy')  || {}).value) || 0,
    confirmSellSteps: +((document.getElementById('select-sma-confirm-sell') || {}).value) || 0,
    settleDays:       +((document.getElementById('select-sma-settle')       || {}).value) || 0,
  };
}

// The select-9sig-* knobs simulate() needs, shared the same way readSmaBaseOpts()
// is above — chart.js's live 9sig line, analytics.js's heatmap 9sig runs, and
// preview-dropdown.js's bar previews all read this same set with the same
// defaults. underlyingCol and rebalancePeriod are deliberately NOT here: each
// caller derives them differently (chart.js's rebalancePeriod freezes to
// canonical quarterly while a saved config is being edited — analytics.js and
// preview-dropdown.js have no such concept — so folding it into the shared
// object would paper over a real behavioral difference, not just syntax).
function read9sigBaseOpts() {
  const crashDropPct    = +((document.getElementById('select-9sig-crashdrop') || {}).value);
  const spikeTriggerPct = +((document.getElementById('select-9sig-spike')     || {}).value);
  return {
    qGrowth:             +((document.getElementById('select-9sig-growth') || {}).value) / 100 || 0.09,
    crashDropPct:        Number.isFinite(crashDropPct) ? crashDropPct : 30,
    crashLookbackMonths: +((document.getElementById('select-9sig-crashwin') || {}).value) || 24,
    spikeTriggerPct:     Number.isFinite(spikeTriggerPct) ? spikeTriggerPct : 100,
    cashPct:             (+((document.getElementById('select-9sig-cash') || {}).value) || 0) / 100,
    contribDeployPct:    (+((document.getElementById('select-9sig-deploy') || {}).value) || 0) / 100,
    targetFromPrevTarget: ((document.getElementById('select-9sig-target-compound') || {}).value) === 'target',
    buyThrottlePct:      +((document.getElementById('select-9sig-buypower') || {}).value) || 90,
    parkAsset:           ((document.getElementById('select-9sig-park-asset') || {}).value) || 'cash',
    spikeResetPct:       ((document.getElementById('select-9sig-spike-target') || {}).value) || 'auto',
    tradeCostPct:        +((document.getElementById('select-9sig-cost') || {}).value) || 0,
  };
}

// The money a period that starts on entryDate runs on: the Initial Investment
// slider's, unless something else funds the chart.
//  - A shown custom strategy that brings its own money funds every line with
//    its deposits, ahead of a transaction history (ownMoneyStrategy). The
//    sliders' values stay as they are, unused, until it is hidden.
//  - A real uploaded transaction history is re-derived for this entry date
//    (js/transactions.js's txEffectiveForEntry).
// { initial, contribSchedule (none: the monthly formula), ownMoney (that
// strategy, or null), txEffective (the history's view at this entry, or null) }.
// render() uses it for the chart's period, the Fit window for its years
// (js/saved-configs.js's fitPeriodCtx).
function moneyForEntry(entryDate, sliderInitial, rate) {
  const ownMoney = typeof ownMoneyStrategy === 'function' ? ownMoneyStrategy() : null;
  if (ownMoney) {
    const m = ownMoneyCtx({ rate }, ownMoney.log, entryDate);
    return { initial: m.initial, contribSchedule: m.contribSchedule, ownMoney, txEffective: null };
  }
  const eff = window._txSchedule && typeof txEffectiveForEntry === 'function' ? txEffectiveForEntry(window._txSchedule, entryDate, rate) : null;
  return eff ? { initial: eff.initial, contribSchedule: eff.schedule, ownMoney: null, txEffective: eff }
    : { initial: sliderInitial, contribSchedule: undefined, ownMoney: null, txEffective: null };
}

// Day-over-day change for dataset i's end label. Every source caches a raw
// YESTERDAY value — window._ydayValueByIdx for the native lines (fixed
// indices, populated fresh every render()), window._configDayChange for
// saved 9sig/sma/bh configs, window._customYesterdayResults for custom/
// library-derived ones (filled in asynchronously by a worker round-trip) —
// and the delta is computed HERE, at draw time, against whatever TODAY
// value the chart is actually drawing. That keeps both sides of the diff
// in the same units (the chart's values are deflated in place when the
// inflation toggle is on; a precomputed nominal-today delta silently mixed
// nominal and real dollars), and a today-value change between the
// yesterday-fetch and this draw self-corrects instead of showing a stale
// pairing.
//
// Outside the regular session the same end-state holdings (cached beside
// the yesterday values: window._endHoldingsByIdx, window._configEndHoldings,
// a custom run's endHoldings) are marked at the funds' latest pre-market or
// after-hours prints instead (extendedMoveOf, js/utils.js), and the badge
// names that session's move, "(after hours +1.3% · +$74.8K)" (the user,
// 2026-11-06: not the previous day's change, the after-hours change). The
// session's own change stands while there are no prints, and for a line
// holding a fund without one.
const endHoldingsFor = (i, ds) => {
  if (window._endHoldingsByIdx && (i in window._endHoldingsByIdx)) return window._endHoldingsByIdx[i];
  if (ds && ds._configSub) return null;
  const cfgId = ds && ds._configId;
  if (!cfgId) return null;
  if (window._configEndHoldings && (cfgId in window._configEndHoldings)) return window._configEndHoldings[cfgId];
  const cr = window._customResults && window._customResults[cfgId];
  return cr && !cr.error ? cr.endHoldings : null;
};
const withSession = (delta, session) => delta ? { ...delta, session } : null;
const extendedChangeFor = (i, ds, todayVal) => {
  const end = endHoldingsFor(i, ds);
  const move = end ? extendedMoveOf(end.h, end.cash) : null;
  return move ? withSession(computeDayChange(todayVal * move.ratio, todayVal), move.session) : null;
};
const sessionChangeFor = (i, ds, todayVal) => {
  if (window._ydayValueByIdx && (i in window._ydayValueByIdx)) {
    return computeDayChange(todayVal, window._ydayValueByIdx[i]);
  }
  // Sub-series (9sig Holding/Target/Cash, a custom strategy's declared
  // lines) share their parent's _configId — without this guard they'd diff
  // their own value against the PARENT line's cached yesterday total.
  if (ds && ds._configSub) return null;
  const cfgId = ds && ds._configId;
  if (!cfgId) return null;
  if (window._configDayChange && (cfgId in window._configDayChange)) {
    return computeDayChange(todayVal, window._configDayChange[cfgId]);
  }
  const cy = window._customYesterdayResults && window._customYesterdayResults[cfgId];
  if (cy && !cy.error) return computeDayChange(todayVal, cy.value);
  return null;
};
// With the next close at extended-hours prints in the rows (provisionalSession), the session's change is the move to
// those prints, and the badge names their session as an extended move's does.
const dayChangeFor = (i, ds, todayVal) => {
  if (ds && ds._txDay) return txLineDayChange(ds._txDay, todayVal);
  return extendedChangeFor(i, ds, todayVal) || withSession(sessionChangeFor(i, ds, todayVal), provisionalSession());
};
// The real account's sheet records values but no holdings, so its day move
// is borrowed from the strategy it follows (window._txDay.move, see
// js/saved-configs.js's txFollowMove): that strategy's own badge percent,
// or a Buy & Hold's fixed one. { pct, session }, the session set when the
// move is to an extended-hours print; null without a move.
const txFollowPct = () => {
  const move = window._txDay.move;
  if ('pct' in move) {
    const ext = move.holdings ? extendedMoveOf(move.holdings, 0) : null;
    return ext ? { pct: (ext.ratio - 1) * 100, session: ext.session } : { pct: move.pct, session: provisionalSession() };
  }
  const last = chart.data.labels.length - 1;
  const i = 'idx' in move ? move.idx : chart.data.datasets.findIndex(d => d._configId === move.cfgId && !d._configSub);
  const delta = i >= 0
    ? dayChangeFor(i, chart.data.datasets[i], chart.data.datasets[i].data[last])
    : dayChangeFor(-1, { _configId: move.cfgId }, move.today); // a library strategy: no line, its run's value
  return delta ? { pct: delta.pct, session: delta.session } : null;
};
// Portfolio's and Profit's day change: the followed move applied to the
// latest reading less today's deposit gives yesterday's portfolio, and
// yesterday's profit is that less what was in by yesterday. An
// extended-hours move runs the other way, forward from the reading, which
// stands at the close. Scaled into the chart's units (real $ when the
// inflation toggle is on) through todayVal.
const txLineDayChange = (line, todayVal) => {
  const day = window._txDay;
  const move = day && txFollowPct();
  if (!move || move.pct == null) return null;
  if (move.session) {
    const printed = day.portfolio * (1 + move.pct / 100);
    const [today, next] = line === 'actual'
      ? [day.portfolio, printed]
      : [day.portfolio - day.invested, printed - day.invested];
    return withSession(computeDayChange(todayVal * next / today, todayVal), move.session);
  }
  const ydayPortfolio = (day.portfolio - day.flowToday) / (1 + move.pct / 100);
  const [today, yday] = line === 'actual'
    ? [day.portfolio, ydayPortfolio]
    : [day.portfolio - day.invested, ydayPortfolio - (day.invested - day.flowToday)];
  return computeDayChange(todayVal, todayVal * yday / today);
};
// A saved strategy's day change as its line's end label has it ({ pct, abs, session }, or null): only while the
// chart ends on the latest day, against its line's value there, in the chart's units. Its card shows the percent
// (js/saved-configs.js's dayChangeHtml).
function configDayChange(cfgId) {
  if (!chart || !chart._isLatestDaySelected) return null;
  const i = chart.data.datasets.findIndex(ds => ds._configId === cfgId && !ds._configSub);
  if (i < 0) return null;
  const ds = chart.data.datasets[i];
  return dayChangeFor(i, ds, ds.data[chart.data.labels.length - 1]);
}

function render() {
  if (!quarterlyData) return; // data not loaded yet
  // Live-edit: mirror sidebar changes into the open saved strategy before the
  // config lines are computed, so its line/label track the dropdowns instantly.
  if (typeof syncEditingConfig === 'function') syncEditingConfig();
  // The chart's x-axis grain must not flip when the main strategy resets on save.
  // Capture the EDITED strategy's period now (controls, before the freeze swaps
  // them to canonical); chartPeriod() below picks the finest grain among visible
  // 9sig strategies so the axis stays stable and represents them all.
  const _livePeriod = ((document.getElementById('select-9sig-period') || {}).value) || 'quarterly';
  // …then freeze the base line of the edited type to its canonical defaults so
  // the fixed top pill doesn't track the controls (which now belong to the saved
  // strategy). Restored just before the panel/legends are rebuilt below.
  if (typeof freezeBaseForEditing === 'function') freezeBaseForEditing();
  let initial = sliderToInitial(+document.getElementById('slider-initial').value);
  const monthly = sliderToMonthly(+document.getElementById('slider-monthly').value);
  const annualRaise = +document.getElementById('slider-raise').value / 100;
  // (When a real transaction history is active, `initial` and the schedule
  // are overridden BELOW, once entryDateForSim is known — the effective view
  // depends on where the user put the entry.)
  let contribSchedule = undefined;
  // `rate` is the Invested Compounded baseline rate (the slider in that
  // sidebar). 9sig and SMA each have their own parked-cash rate now.
  const rate = sliderToRate(+document.getElementById('slider-rate').value) / 100;
  const nineSigCashRate = (+((document.getElementById('select-9sig-cashrate') || {}).value) || 0) / 100;
  const smaCashRate     = (+((document.getElementById('select-sma-cashrate')  || {}).value) || 0) / 100;
  const logScale = document.getElementById('chart-log-toggle').getAttribute('aria-pressed') === 'true';
  let entryIdx = +document.getElementById('slider-entry').value;
  let exitIdx = +document.getElementById('slider-exit').value;

  // Clamp to valid range — saved values from a prior dataset may be stale.
  const maxIdx = quarterlyData.length - 1;
  if (!Number.isFinite(entryIdx) || entryIdx < 0) entryIdx = 0;
  if (!Number.isFinite(exitIdx)  || exitIdx  < 0) exitIdx  = maxIdx;
  if (entryIdx > maxIdx) entryIdx = maxIdx;
  if (exitIdx  > maxIdx) exitIdx  = maxIdx;

  // Strategy-aware floor: if a limited-history series is visible, bump the
  // entry forward so the chart doesn't show "$0 until first data point" for
  // that line.
  const floorIdx = (typeof effectiveEntryMinQIdx === 'function') ? effectiveEntryMinQIdx() : 0;
  if (entryIdx < floorIdx) entryIdx = floorIdx;

  if (entryIdx >= exitIdx) {
    exitIdx  = Math.min(entryIdx + 1, maxIdx);
    entryIdx = Math.min(entryIdx, exitIdx - 1);
    if (entryIdx < 0) entryIdx = 0;
  }
  document.getElementById('slider-entry').value = entryIdx;
  document.getElementById('slider-exit').value  = exitIdx;
  // "Enter at quarter start" shift: the slider pick maps to a quarter's LAST
  // trading day in quarterlyData; we want deployment to happen at the END of
  // the prior quarter (= effective START of the chosen quarter) so the picked
  // quarter actually runs through the strategy. Applied once here and passed
  // to every sim (main + envelope + SMA) so all return arrays stay aligned to
  // the same x-axis. The unshifted `entryIdx` is kept for the display label.
  const simEntryIdx = entryIdx > 0 ? entryIdx - 1 : entryIdx;
  // Update the dual-range UI in case clamping moved the entry handle.
  if (window._dualRange && typeof window._dualRange.updateUI === 'function') {
    window._dualRange.updateUI();
  }

  // Exact-day override (calendar picker, js/date-picker.js). Cleared
  // automatically the instant the coarse slider is dragged — see
  // initDualRange()'s onChanged() in controls.js.
  let entryOverride = (document.getElementById('entry-exact-date') || {}).value || '';
  let exitOverride  = (document.getElementById('exit-exact-date')  || {}).value || '';
  // Defensive: a restored/shared value might point at a non-trading day or an
  // inverted range (hand-edited URL, stale localStorage from a shorter data
  // window). Silently fall back to quarter-snapped rather than breaking render.
  if (entryOverride && (!dailyDateToIdx || !dailyDateToIdx.has(entryOverride))) entryOverride = '';
  if (exitOverride  && (!dailyDateToIdx || !dailyDateToIdx.has(exitOverride)))  exitOverride  = '';
  if (entryOverride && exitOverride && entryOverride >= exitOverride) { entryOverride = ''; exitOverride = ''; }
  const entryDateForSim = entryOverride || (quarterlyData[simEntryIdx] && quarterlyData[simEntryIdx][0]);
  const exitDateForSim  = exitOverride  || (quarterlyData[exitIdx]    && quarterlyData[exitIdx][0]);
  // A real uploaded transaction history, re-derived for THIS entry date
  // (js/transactions.js's txEffectiveForEntry): entry before the first
  // transaction → $0 start with every transaction as a dated flow; entry
  // mid-history → the portfolio's actual value at the cutoff (or the
  // Invested-Compounded balance when no actual column) becomes the initial
  // lump and only later transactions remain as flows. The underlying data
  // never changes. Stashed on window so appendActualPortfolioDatasets (the
  // "My portfolio" line) reads the SAME view this render simulated with.
  const sliderInitial = initial;
  const money = moneyForEntry(entryDateForSim, sliderInitial, rate), ownMoney = money.ownMoney;
  initial = money.initial;
  contribSchedule = money.contribSchedule;
  window._txEffective = money.txEffective;
  window._ownMoneyCfgId = ownMoney ? ownMoney.cfg.id : null;
  if (typeof renderOwnMoneyState === 'function') renderOwnMoneyState(ownMoney);
  // Day-over-day change badge (endLabelPlugin) only makes sense when the chart
  // is actually showing the most recent data — a historical exit date has no
  // "since yesterday" to speak of. prevTradingDayDate stays null (and the
  // badge stays off) if there's under 2 days of daily data, or if the entry
  // date is at/after "yesterday" (buildExactRangeQData's own eIdx>=xIdx guard
  // would return [] for that range anyway — checked explicitly here instead
  // of relying on that to degrade gracefully downstream).
  const prevTradingDayDate = (typeof daily !== 'undefined' && daily && daily.length >= 2)
    ? daily[daily.length - 2].date : null;
  let isLatestDaySelected = !!(prevTradingDayDate && typeof daily !== 'undefined' && daily &&
    exitDateForSim === daily[daily.length - 1].date);
  if (isLatestDaySelected && entryDateForSim >= prevTradingDayDate) isLatestDaySelected = false;
  const entryPickBtn = document.getElementById('entry-date-pick');
  const exitPickBtn  = document.getElementById('exit-date-pick');
  if (entryPickBtn) entryPickBtn.classList.toggle('is-active', !!entryOverride);
  if (exitPickBtn)  exitPickBtn.classList.toggle('is-active', !!exitOverride);

  document.getElementById('disp-initial').textContent = fmtFull(ownMoney ? sliderInitial : initial);
  document.getElementById('disp-monthly').textContent = fmtFull(monthly);
  // Annual increase is now a dropdown that shows its own value — no separate display.
  const _dispRaise = document.getElementById('disp-raise');
  if (_dispRaise) { const raiseVal = annualRaise * 100; _dispRaise.textContent = (raiseVal % 1 === 0 ? raiseVal.toFixed(0) : raiseVal.toFixed(1)) + '%'; }
  const rv = (rate * 100);
  // Rate is always 0.5%-snapped (see sliderToRate), so 1 decimal place is enough.
  document.getElementById('disp-rate').textContent = rv.toFixed(1) + '%';
  document.getElementById('disp-entry').textContent = entryOverride ? fmtDayMonthYear(entryOverride) : qLabel(quarterlyData[entryIdx][0]);
  document.getElementById('disp-exit').textContent  = exitOverride  ? fmtDayMonthYear(exitOverride)  : qLabel(quarterlyData[exitIdx][0]);
  if (window.refreshPeriodThumbLabels) refreshPeriodThumbLabels();

  // Per-strategy underlying + 9sig signal-growth from their side-panel selects.
  // SMA has its own selector because its only relationship to the leveraged
  // ETF is "hold it or not".
  // Column index in quarterlyData: 1=TQQQ, 4=QLD, 5=SSO, 6=SPXL. ulColFromVal
  // is the canonical asset->column mapping (js/saved-configs.js) — this used
  // to be its own reimplementation of the same ternary chain.
  const ulSel = (id) => ulColFromVal((document.getElementById(id) || {}).value);
  const sigUlCol = ulSel('select-9sig-underlying');
  const smaUlCol = ulSel('select-sma-underlying');
  // qGrowth, crashDropPct, crashLookbackMonths, spikeTriggerPct, cashPct,
  // contribDeployPct, targetFromPrevTarget, buyThrottlePct, parkAsset,
  // spikeResetPct, tradeCostPct — see read9sigBaseOpts() above.
  const _sig9Base = read9sigBaseOpts();
  // Two distinct periods, deliberately decoupled for correctness:
  //   • mainPeriod  — the period the MAIN 9sig line is actually SIMULATED at:
  //     its own live period (or canonical quarterly while a saved config is
  //     being edited). This must NOT depend on what else is visible, or the main
  //     line + its metrics would be computed at the wrong rebalance frequency.
  //   • displayGrain — the FINEST rebalance period among the visible 9sig lines.
  //     Used only for the shared x-axis so no visible strategy loses detail; a
  //     coarser line is step-resampled onto it (identity when the grains match).
  const mainPeriod   = window._editingConfigId ? 'quarterly' : _livePeriod;
  const displayGrain = chartDisplayPeriod(_livePeriod, _yearsSpan(entryDateForSim, exitDateForSim));
  // A zoom's session (Reset, the exact window) ends once Entry or Exit is
  // changed some other way (setPeriodFromZoom).
  if (_zoomWindow && _zoomWindow.range !== entryDateForSim + '|' + exitDateForSim) { _zoomWindow = null; _zoomHome = null; }

  // Rebalance point: % of the way through each period where the check happens
  // (0 = start, 100 = end). Maps to a trading-day offset and shifts the schedule
  // via buildEnvelopeQData(). Only builds a custom schedule when > 0 so the
  // default keeps the fast period-boundary path.
  const _rebalPct = (+((document.getElementById('select-9sig-rebalance-point') || {}).value) || 0);
  let _rebalQData = null;
  if (_rebalPct > 0 && typeof buildEnvelopeQData === 'function' && typeof PERIOD_DAYS !== 'undefined') {
    const _pd = PERIOD_DAYS[mainPeriod] || 63;
    const _off = Math.round(_rebalPct / 100 * (_pd - 1));
    const _q = buildEnvelopeQData(mainPeriod, _off, entryDateForSim, exitDateForSim);
    if (_q && _q.length >= 2) _rebalQData = _q;
  }
  // Exact-day override qData — only when the rebalance-point feature above
  // hasn't already claimed qData (that path is itself already anchored at
  // entryDateForSim/exitDateForSim, so it's automatically day-exact too).
  let _exactQData = null;
  if (!_rebalQData && (entryOverride || exitOverride) && typeof buildExactRangeQData === 'function') {
    const _q2 = buildExactRangeQData(mainPeriod, entryDateForSim, exitDateForSim);
    if (_q2 && _q2.length >= 2) _exactQData = _q2;
  }

  const sigOpts = {
    ..._sig9Base,
    schedule: contribSchedule,
    ...(_rebalQData ? { qData: _rebalQData } : _exactQData ? { qData: _exactQData } : {}),
    ...((entryOverride || exitOverride) ? { entryDateOverride: entryDateForSim, exitDateOverride: exitDateForSim } : {}),
    underlyingCol: sigUlCol,
    rebalancePeriod: mainPeriod,
    // mainPeriod coarser than the shared axis grain → ask the sim for
    // in-between value snapshots at that grain so the line/hover don't lose
    // resolution. Mutually exclusive: displayGrain is only ever one or the
    // other (js/chart.js's chartDisplayPeriod floors at weekly for a <10y
    // window, quarterly otherwise).
    sampleQuarterly: displayGrain === 'quarterly' && mainPeriod === 'yearly',
    sampleWeekly: displayGrain === 'weekly' && mainPeriod !== 'weekly',
    // Invested Compounded baseline (computed inside this sim) uses the global
    // rate; the 9sig parked cash uses its own rate (passed as the 3rd arg).
    baselineRate: rate,
  };
  const { log, bhPoints, qqqPoints, spyPoints, qldPoints, ssoPoints, spxlPoints, sqqqPoints, gldPoints, soxlPoints, soxxPoints, soxsPoints, psqPoints, qidPoints, brkbPoints, totalContributed,
          samplePoints, bhSample, qqqSample, spySample, qldSample, ssoSample, spxlSample, sqqqSample, gldSample, soxlSample, soxxSample, soxsSample, psqSample, qidSample, brkbSample } = simulate(initial, monthly, nineSigCashRate, simEntryIdx, exitIdx, annualRaise, sigOpts);
  // For each line, the points fed to the chart: the quarter-end snapshots when
  // the run is coarser than the axis (yearly), else the rebalance-grain points.
  // Driven by the SAME sampleQuarterly/sampleWeekly flags passed to simulate()
  // above, not by whether samp happens to be non-empty — a duck-typed check
  // would silently fall back to the coarser pts if the sampling path ever
  // breaks, hiding a bug instead of surfacing it as a visibly wrong line.
  const wantsSample = sigOpts.sampleQuarterly || sigOpts.sampleWeekly;
  const pick = (samp, pts) => wantsSample ? samp : pts;
  const sigPts = pick(samplePoints, log);
  const bhPtsD = pick(bhSample, bhPoints);
  const qqqPtsD = pick(qqqSample, qqqPoints);
  const spyPtsD = pick(spySample, spyPoints);
  const qldPtsD = pick(qldSample, qldPoints);
  const ssoPtsD = pick(ssoSample, ssoPoints);
  const spxlPtsD = pick(spxlSample, spxlPoints);
  const sqqqPtsD = pick(sqqqSample, sqqqPoints);
  const gldPtsD = pick(gldSample, gldPoints);
  const soxlPtsD = pick(soxlSample, soxlPoints);
  const soxxPtsD = pick(soxxSample, soxxPoints);
  const soxsPtsD = pick(soxsSample, soxsPoints);
  const psqPtsD = pick(psqSample, psqPoints);
  const qidPtsD = pick(qidSample, qidPoints);
  const brkbPtsD = pick(brkbSample, brkbPoints);

  // Shared x-axis. When the display grain matches the main's own period (the
  // common case) the labels ARE the main log's dates and every series maps 1:1
  // (byte-identical to before). When a finer-period strategy is visible, the
  // axis dates come from a dates-only sim at the finer grain and each line is
  // step-resampled onto them — so lines stay aligned without ever changing the
  // period a strategy is computed at.
  const sameGrain = (displayGrain === mainPeriod);
  // sigOpts.qData (rebalance-point / exact-date-override) is built at
  // mainPeriod's grain — dropped here so this dates-only sim resolves its own
  // qData from periodDataByName[displayGrain] instead of silently inheriting
  // mainPeriod's (coarser) dates. Left in, this collapsed the whole shared
  // axis to mainPeriod's resolution any time an exact-date override was
  // active — e.g. every transaction-history-backed run (js/transactions.js's
  // applyTxEntryDate always sets the exact-date override), never weekly.
  // entryDateOverride/exitDateOverride stay, so the exact entry/exit dates
  // are still honored via simulate()'s own re-derivation into that qData.
  const { qData: _sigOptsQData, ...sigOptsForLabels } = sigOpts;
  const labels = sameGrain
    ? log.map(l => l.date)
    : simulate(initial, monthly, nineSigCashRate, simEntryIdx, exitIdx, annualRaise,
        Object.assign({}, sigOptsForLabels, { rebalancePeriod: displayGrain, skipBH: true, sampleQuarterly: false, sampleWeekly: false })).log.map(l => l.date);
  const onLabels = (arr, valOf) => sameGrain
    ? arr.map(valOf)
    : resampleByDate((arr || []).map(a => ({ date: a.date, value: valOf(a) })), labels);

  // SMA timing strategy: same entry/exit window, same contributions, just
  // a different in/out rule. Independent of 9sig's quarterly rebalance —
  // it lives off the precomputed SMA-at-monthly map keyed by asset+window.
  const smaAsset  = (document.getElementById('select-sma-asset')  || {}).value || 'qqq';
  const smaWindow = +((document.getElementById('select-sma-window') || {}).value) || 200;
  const smaOpts = {
    smaAsset, smaWindow, underlyingCol: smaUlCol,
    schedule: contribSchedule,
    ...readSmaBaseOpts(),
    ...((entryOverride || exitOverride) ? { entryDateOverride: entryDateForSim, exitDateOverride: exitDateForSim } : {}),
    emitDD: true, // dense per-step multi-asset control points for an accurate max-drawdown
    // smaPoints (the chart-rendered series) is otherwise only pushed on
    // quarter-end dates regardless of window length — this fills it out to
    // weekly resolution on a <10y window, same idea as 9sig's sampleWeekly.
    sampleWeekly: displayGrain === 'weekly',
  };
  const { smaPoints, smaLog, ddControls: smaDdControls } = simulateSMA(initial, monthly, smaCashRate, simEntryIdx, exitIdx, annualRaise, smaOpts);

  if (log.length < 1) {
    if (chart) { chart.destroy(); chart = null; }
    _logData = null;
    if (typeof restoreBaseAfterEditing === 'function') restoreBaseAfterEditing();
    refreshAllLegends();
    return;
  }

  const finalLog = log[log.length - 1];
  const finalBH = bhPoints[bhPoints.length - 1].value;
  const finalQQQ = qqqPoints[qqqPoints.length - 1].value;
  const finalSPY = spyPoints[spyPoints.length - 1].value;
  const finalQLD  = qldPoints  && qldPoints.length  ? qldPoints[qldPoints.length - 1].value   : 0;
  const finalSSO  = ssoPoints  && ssoPoints.length  ? ssoPoints[ssoPoints.length - 1].value   : 0;
  const finalSPXL = spxlPoints && spxlPoints.length ? spxlPoints[spxlPoints.length - 1].value : 0;
  const finalSQQQ = sqqqPoints && sqqqPoints.length ? sqqqPoints[sqqqPoints.length - 1].value : 0;
  const finalGLD  = gldPoints  && gldPoints.length  ? gldPoints[gldPoints.length - 1].value   : 0;
  const finalSOXL = soxlPoints && soxlPoints.length ? soxlPoints[soxlPoints.length - 1].value : 0;
  const finalSOXX = soxxPoints && soxxPoints.length ? soxxPoints[soxxPoints.length - 1].value : 0;
  const finalSOXS = soxsPoints && soxsPoints.length ? soxsPoints[soxsPoints.length - 1].value : 0;
  const finalPSQ  = psqPoints  && psqPoints.length  ? psqPoints[psqPoints.length - 1].value   : 0;
  const finalQID  = qidPoints  && qidPoints.length  ? qidPoints[qidPoints.length - 1].value   : 0;
  const finalBRKB = brkbPoints && brkbPoints.length ? brkbPoints[brkbPoints.length - 1].value : 0;
  const finalSMA  = smaPoints  && smaPoints.length  ? smaPoints[smaPoints.length - 1].value   : 0;
  const years = log.length > 1 ? (new Date(log[log.length-1].date) - new Date(log[0].date)) / (365.25*86400000) : 1;
  // Simple end/start growth — kept for the sub-series fallback (their CAGR is the
  // annualized growth of their own balance, not a contribution-based return).
  const cagr = (end, start) => years > 0 && start > 0 ? (Math.pow(end / start, 1 / years) - 1) * 100 : 0;
  // #2 Money-weighted (IRR) return for the headline strategies: weights each
  // contributed dollar by how long it was invested, instead of pretending the
  // whole `totalContributed` was deposited on day one. Same contribution
  // schedule for every strategy — only the final value differs.
  const _monthRows = (typeof monthlyData !== 'undefined' ? monthlyData : null);
  const _mw = (finalValue) => moneyWeightedCAGR(
    initial, monthly, annualRaise, log[0].date, finalLog.date,
    years, finalValue, _monthRows, totalContributed,
    contribSchedule);
  // The same CAGR for any final value on this window and money: the Fit
  // search's result line for the 9sig and SMA panels (js/saved-configs.js).
  window._mwCagrOfFinal = _mw;
  // The same measure on this window with other money { initial, monthly,
  // annualRaise, contribSchedule }: a map of a panel on the chart's own period
  // with its own money (js/saved-configs.js's "Fit money").
  window._mwCagrOn = (money) => {
    const paidIn = contributionTotal(money.initial, money.monthly, money.annualRaise, log[0].date, finalLog.date, _monthRows, money.contribSchedule);
    return (finalValue) => moneyWeightedCAGR(money.initial, money.monthly, money.annualRaise, log[0].date, finalLog.date,
      years, finalValue, _monthRows, paidIn, money.contribSchedule);
  };
  const ret9 = _mw(finalLog.total);
  const retBH = _mw(finalBH);
  const retQQQ = _mw(finalQQQ);
  const retSPY = _mw(finalSPY);
  const retQLD  = _mw(finalQLD);
  const retSSO  = _mw(finalSSO);
  const retSPXL = _mw(finalSPXL);
  const retSQQQ = _mw(finalSQQQ);
  const retGLD  = _mw(finalGLD);
  const retSOXL = _mw(finalSOXL);
  const retSOXX = _mw(finalSOXX);
  const retSOXS = _mw(finalSOXS);
  const retPSQ  = _mw(finalPSQ);
  const retQID  = _mw(finalQID);
  const retBRKB = _mw(finalBRKB);
  const retSMA  = _mw(finalSMA);
  const retInv = _mw(finalLog.investedCompounded);

  // Consolidated Buy & Hold chip (dataset 2) — picks one of the four B&H
  // series based on #select-bh-underlying. We swap the dataset's data + CAGR
  // here so the legend chip and chart line reflect the user's choice without
  // requiring any new dataset indices.
  const bhKey = ((document.getElementById('select-bh-underlying') || {}).value) || 'tqqq';
  // Legend chip / chart line / panel header all read this single label —
  // "Buy & Hold" is intentionally generic (the active underlying is visible
  // via the sidebar selector itself).
  const bhPicked =
    bhKey === 'qqq'  ? { series: qqqPoints,         ret: retQQQ }  :
    bhKey === 'spy'  ? { series: spyPoints,         ret: retSPY }  :
    bhKey === 'qld'  ? { series: qldPoints || [],   ret: retQLD }  :
    bhKey === 'sso'  ? { series: ssoPoints || [],   ret: retSSO }  :
    bhKey === 'spxl' ? { series: spxlPoints || [],  ret: retSPXL } :
    bhKey === 'sqqq' ? { series: sqqqPoints || [],  ret: retSQQQ } :
    bhKey === 'gld'  ? { series: gldPoints || [],   ret: retGLD }  :
    bhKey === 'soxl' ? { series: soxlPoints || [],  ret: retSOXL } :
    bhKey === 'soxx' ? { series: soxxPoints || [],  ret: retSOXX } :
    bhKey === 'soxs' ? { series: soxsPoints || [],  ret: retSOXS } :
    bhKey === 'psq'  ? { series: psqPoints || [],   ret: retPSQ }  :
    bhKey === 'qid'  ? { series: qidPoints || [],   ret: retQID }  :
    bhKey === 'brkb' ? { series: brkbPoints || [],  ret: retBRKB } :
                       { series: bhPoints,          ret: retBH }   ;

  // Static, plain strategy labels — they don't encode (or change with) the
  // chosen parameters. The active underlying / window / rate are visible via the
  // sidebar selectors instead.
  const LBL_9SIG = '9sig';
  const LBL_SMA  = 'SMA';
  // Buy & Hold spells out the underlying it's actually holding (default TQQQ →
  // "Buy & Hold TQQQ"; follows #select-bh-underlying when switched).
  const LBL_BH   = 'Buy & Hold ' + bhKey.toUpperCase();
  const LBL_INV  = 'Invested Compounded';
  bhPicked.label = LBL_BH;

  // CAGR per dataset index. Dataset 2 reads from whichever B&H series the
  // user selected (consolidated chip — see bhKey / bhPicked above).
  window._cagrByDatasetIdx = {
    0: ret9,
    2: bhPicked.ret,
    7: retInv,
    8: retSMA,
  };

  // Day-over-day change badge (drawn by endLabelPlugin, gated on
  // isLatestDaySelected computed above near exitDateForSim). Each line's
  // "yesterday" side is today's END-STATE HOLDINGS marked at the previous
  // trading day's close — repriceAtPrevTradingDay (js/utils.js) explains why
  // a reprice, not a second exit-shifted simulation (the engines' month-row
  // contribution walk makes an exit-shifted sim drop the whole current
  // month, which then masquerades as a one-day move). Stored as raw
  // yesterday VALUES (deflated to real $ when the inflation toggle is on) —
  // endLabelPlugin's dayChangeFor diffs each against whatever TODAY value
  // the chart is actually drawing, so both sides are always in the same
  // (nominal or deflated) units. The holdings themselves are kept too
  // (window._endHoldingsByIdx): outside the session the badge names their
  // move to the funds' extended-hours prints instead (extendedMoveOf).
  // Invested Compounded gets no badge: it's a monthly-stepped synthetic
  // baseline with no meaningful close-to-close daily change.
  window._ydayValueByIdx = {};
  window._endHoldingsByIdx = {};
  if (isLatestDaySelected) {
    const defl = inflationOn() ? inflFactor(prevTradingDayDate, labels[0]) : 1;
    const recordEndState = (idx, h, cash) => {
      window._endHoldingsByIdx[idx] = { h, cash };
      const yday = repriceAtPrevTradingDay(h, cash);
      if (yday != null) window._ydayValueByIdx[idx] = yday * defl;
    };
    const _todayRow = daily[daily.length - 1];
    // 9sig: shares from the final snapshot row; park side is either plain
    // cash or park-asset shares re-derived from the row's (already
    // park-repriced) cash mirror at today's park price.
    const sigUlKey = COL_TO_DAILY_KEY[sigUlCol];   // the fund 9sig trades, by its column: every fund, where a map of its own stopped at SPXL
    const sigShares = finalLog.price > 0 ? finalLog.tqqqVal / finalLog.price : 0;
    const parkKey = (_sig9Base.parkAsset || 'cash').toLowerCase();
    if (parkKey === 'cash') {
      recordEndState(0, { [sigUlKey]: sigShares }, finalLog.cash);
    } else if (_todayRow[parkKey] > 0) {
      const h = { [sigUlKey]: sigShares };
      h[parkKey] = (h[parkKey] || 0) + finalLog.cash / _todayRow[parkKey];
      recordEndState(0, h, 0);
    }
    // Consolidated Buy & Hold: pure shares, no cash. (bhKeyName is declared
    // further below — normalize bhKey locally instead of reordering.)
    const _bhK = ['qqq', 'spy', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'].includes(bhKey) ? bhKey : 'tqqq';
    const bhLast = bhPicked.series[bhPicked.series.length - 1];
    if (bhLast && bhLast.shares > 0) recordEndState(2, { [_bhK]: bhLast.shares }, 0);
    // SMA: full multi-asset end state from the drawdown control points
    // (emitDD is always on for the main SMA line).
    const smaCtlLast = smaDdControls && smaDdControls.length ? smaDdControls[smaDdControls.length - 1] : null;
    if (smaCtlLast) recordEndState(8, smaCtlLast.h, smaCtlLast.cash);
  }

  // Chart. Series come from the display points (quarter snapshots for a yearly
  // run, else rebalance-grain), step-resampled onto the shared x-axis.
  const totalD = onLabels(sigPts, l => l.total);
  const tqqqValD = onLabels(sigPts, l => l.tqqqVal);
  const cashD = onLabels(sigPts, l => l.cash);
  const bhD = onLabels(bhPtsD, b => b.value);
  const qqqD = onLabels(qqqPtsD, q => q.value);
  const spyD = onLabels(spyPtsD, s => s.value);
  const qldD = onLabels(qldPtsD, p => p.value);
  const ssoD = onLabels(ssoPtsD, p => p.value);
  const spxlD = onLabels(spxlPtsD, p => p.value);
  const sqqqD = onLabels(sqqqPtsD, p => p.value);
  // smaPoints are snapshotted at quarter-ends, but the chart x-axis follows
  // the 9sig rebalancePeriod grain (labels). Step-resample onto labels so the
  // SMA line aligns and its endpoint matches the stats/preview, which read
  // smaPoints[last]. For each label date take the latest smaPoint at-or-before
  // it; if labels start before the first smaPoint, hold the first value.
  let _smaJ = 0;
  const smaAligned = labels.map(d => {
    if (!smaPoints || !smaPoints.length) return null;
    while (_smaJ + 1 < smaPoints.length && smaPoints[_smaJ + 1].date <= d) _smaJ++;
    return smaPoints[_smaJ];
  });
  const smaD  = smaAligned.map(p => p ? p.value : null);
  const smaStates = smaAligned.map(p => p ? p.state : null);
  const invD = onLabels(sigPts, l => l.investedCompounded);
  const targetD = onLabels(sigPts, l => l.target);
  // Data fed into the consolidated B&H slot (dataset 2) — display points for the
  // selected underlying (quarter snapshots for a yearly run, else rebalance grain).
  const bhActiveD = onLabels(
    bhKey === 'qqq' ? qqqPtsD : bhKey === 'spy' ? spyPtsD : bhKey === 'qld' ? qldPtsD : bhKey === 'sso' ? ssoPtsD : bhKey === 'spxl' ? spxlPtsD : bhKey === 'sqqq' ? sqqqPtsD : bhKey === 'gld' ? gldPtsD : bhKey === 'soxl' ? soxlPtsD : bhKey === 'soxx' ? soxxPtsD : bhKey === 'soxs' ? soxsPtsD : bhKey === 'psq' ? psqPtsD : bhKey === 'qid' ? qidPtsD : bhKey === 'brkb' ? brkbPtsD : bhPtsD,
    p => p.value);

  // Per-dataset stats shown inside the strategy side panel (CAGR / starting
  // balance / ending balance / max drawdown). Main strategies reuse their
  // money-weighted CAGR (vs total contributed); sub-series fall back to the
  // annualized growth rate of their own balance.
  const seriesByIdx = {
    0: totalD, 1: tqqqValD, 2: bhActiveD,
    5: targetD, 6: cashD, 7: invD, 8: smaD,
  };
  const mainCagrIdx = window._cagrByDatasetIdx;
  // #3 Daily-sampled drawdown: revalue each holding at every daily close
  // (between rebalances shares & cash are constant) so an intra-period crash
  // counts. Reconstruct "control points" per dataset from the sims that produced
  // them. Step series (Target/Cash) and the deterministic Invested baseline
  // keep their rebalance-grain drawdown — they don't move between rebalances.
  const dailyRows = (typeof daily !== 'undefined' && daily) ? daily : null;
  const UL_KEY = { 1: 'tqqq', 2: 'qqq', 3: 'spy', 4: 'qld', 5: 'sso', 6: 'spxl', 7: 'sqqq', 8: 'gld', 9: 'soxl', 10: 'soxx', 11: 'soxs', 12: 'psq', 13: 'qid', 14: 'brkb' };
  const sigKey = UL_KEY[sigUlCol] || 'tqqq';
  const bhKeyName = bhKey === 'qqq' ? 'qqq' : bhKey === 'spy' ? 'spy' : bhKey === 'qld' ? 'qld' : bhKey === 'sso' ? 'sso' : bhKey === 'spxl' ? 'spxl' : bhKey === 'sqqq' ? 'sqqq' : bhKey === 'gld' ? 'gld' : bhKey === 'soxl' ? 'soxl' : bhKey === 'soxx' ? 'soxx' : bhKey === 'soxs' ? 'soxs' : bhKey === 'psq' ? 'psq' : bhKey === 'qid' ? 'qid' : bhKey === 'brkb' ? 'brkb' : 'tqqq';
  // Each line's drawdown as a measure from a close on (none: the whole run), so the year so far is read the same way.
  const ddMeasureByIdx = {};
  if (dailyRows) {
    const nineSigControls = nineSigDDControls(log);
    const holdingControls = log.map(l => ({ date: l.date, shares: l.price > 0 ? l.tqqqVal / l.price : 0, cash: 0 }));
    ddMeasureByIdx[0] = (from) => computeDailyMaxDrawdown(nineSigControls, dailyRows, sigKey, from);
    ddMeasureByIdx[1] = (from) => computeDailyMaxDrawdown(holdingControls, dailyRows, sigKey, from);
    if (bhPicked.series && bhPicked.series.length && bhPicked.series[0].shares != null) {
      const bhControls = bhPicked.series.map(pt => ({ date: pt.date, shares: pt.shares, cash: 0 }));
      ddMeasureByIdx[2] = (from) => computeDailyMaxDrawdown(bhControls, dailyRows, bhKeyName, from);
    }
    if (smaDdControls && smaDdControls.length) {
      // The SMA strategy can hold the leveraged fund, a different out-asset (e.g.
      // SPXL), and cash at once. Revalue each real per-asset holding at its own
      // daily price — the single-asset path mis-valued the summed share count
      // (which becomes the SPXL count when out) against the TQQQ price.
      ddMeasureByIdx[8] = (from) => computeDailyMaxDrawdownMulti(smaDdControls, dailyRows, from);
    }
  }
  window._strategyMetrics = {};
  for (const [idxStr, series] of Object.entries(seriesByIdx)) {
    if (!series || !series.length) continue;
    const i     = +idxStr;
    const start = series[0];
    const end   = series[series.length - 1];
    const cagrVal = mainCagrIdx[i] !== undefined
      ? mainCagrIdx[i]
      : (years > 0 && start > 0 ? (Math.pow(end / start, 1 / years) - 1) * 100 : 0);
    const measureDD = ddMeasureByIdx[i] || ((from) => computeMaxDrawdown(series, labels, from));
    const dd = measureDD();
    window._strategyMetrics[i] = {
      cagr:  cagrVal,
      // A money-weighted CAGR counts the contributions as the whole one does; a plain one (a line's own balance) none.
      cagrYear: cagrSoFarThisYear(labels, series, mainCagrIdx[i] !== undefined ? { initial, monthly, annualRaise, contribSchedule } : { initial: start, monthly: 0, annualRaise: 0, contribSchedule: null }, cagrVal),
      start,
      end,
      maxDD:    dd.pct * 100,
      ddPeak:   dd.peakDate,
      ddTrough: dd.troughDate,
      ddYear:   maxDDSoFarThisYear(labels[labels.length - 1], measureDD),
    };
  }
  // Shared context for saved-config lines (saved-configs.js). They reuse the
  // global initial/monthly/date-range; only their own strategy knobs are frozen.
  // entryDateOverride/exitDateOverride: previously NOT threaded through to
  // custom/saved strategies at all — computeCustomGlobals only ever saw the
  // coarse quarter-snapped date, a pre-existing gap. A real transaction
  // history relies on the exact-date override to set the entry date, so this
  // needed fixing for custom strategies to see the same entry date the main
  // chart already does.
  const cfgCtx = {
    // rate: the Invested Compounded baseline, for re-deriving a transaction
    // history at another entry date (js/saved-configs.js's ownMoneyCtx).
    initial, monthly, annualRaise, rate, simEntryIdx, exitIdx, labels, years, totalContributed,
    ...((entryOverride || exitOverride) ? { entryDateOverride: entryDateForSim, exitDateOverride: exitDateForSim } : {}),
    contribSchedule,
    // The chart's shared x-axis grain (js/chart.js's chartDisplayPeriod) — a
    // saved 9sig config coarser than this needs the same sampleQuarterly/
    // sampleWeekly synthetic snapshots the main line requests above, or its
    // line loses resolution relative to everything else sharing this axis.
    displayGrain,
    // Day-over-day change badge (see isLatestDaySelected/prevTradingDayDate
    // above, near exitDateForSim, and endLabelPlugin which draws it) —
    // entryDateForSim passed unconditionally (not just when an override is
    // active) since computeConfigSeries needs the exact entry date regardless
    // to build its own "yesterday" qData.
    isLatestDaySelected, prevTradingDayDate, entryDateForSim,
  };
  if (chart) {
    // externalTooltip (defined once, at chart creation below) is a stable
    // callback Chart.js keeps calling on every render — it can't close over
    // THIS render's displayGrain, so the current value is stashed on the
    // chart instance instead and read fresh from there on each hover.
    chart._displayGrain = displayGrain;
    // Same "stable callback needs this render's value" reason as
    // _displayGrain above — endLabelPlugin reads these fresh each draw.
    chart._isLatestDaySelected = isLatestDaySelected;
    chart._prevTradingDayDate = prevTradingDayDate;
    // The period on screen, where a zoom gesture starts from (currentZoomWindow).
    chart._periodDates = [entryDateForSim, exitDateForSim];
    // Strip saved-config datasets up front so the envelope length math below
    // (which assumes datasets end at the envelope block) stays correct.
    if (typeof removeConfigDatasets === 'function') removeConfigDatasets(chart);
    chart.data.labels = labels;
    // Strategy labels are static plain names (no parameter encoding).
    const subLbl = nineSigSubLabels();
    chart.data.datasets[0].label = LBL_9SIG;
    chart.data.datasets[1].label = subLbl.holding;
    chart.data.datasets[2].label = LBL_BH; // consolidated B&H chip
    chart.data.datasets[5].label = subLbl.target;
    chart.data.datasets[6].label = subLbl.cash;
    chart.data.datasets[7].label = LBL_INV;
    chart.data.datasets[8].label = LBL_SMA;
    chart.data.datasets[0].data = totalD;
    chart.data.datasets[1].data = tqqqValD;
    chart.data.datasets[2].data = bhActiveD;
    chart.data.datasets[2].borderColor = FUND_COLORS[bhKey];   // the picked fund's colour; a session override (applyBaseColorOverrides below) still wins
    // Datasets 3 (B&H QQQ), 4 (B&H SPY), 9 (B&H QLD), 10 (B&H SSO) are kept
    // zeroed and hidden — dataset 2 above serves as the consolidated B&H slot now.
    chart.data.datasets[3].data = []; chart.data.datasets[3].hidden = true;
    chart.data.datasets[4].data = []; chart.data.datasets[4].hidden = true;
    chart.data.datasets[5].data = targetD;
    chart.data.datasets[6].data = cashD;
    chart.data.datasets[7].data = invD;
    chart.data.datasets[8].data = smaD;
    chart.data.datasets[8]._smaStates = smaStates;
    chart.data.datasets[9].data = []; chart.data.datasets[9].hidden = true;
    chart.data.datasets[10].data = []; chart.data.datasets[10].hidden = true;
    chart.data.datasets[11].data = []; chart.data.datasets[11].hidden = true;
    if (typeof appendConfigDatasets === 'function') appendConfigDatasets(chart, cfgCtx);
    if (typeof applyBaseColorOverrides === 'function') applyBaseColorOverrides(chart);
    if (typeof applyNineSigFamily === 'function') applyNineSigFamily(chart);
    applyInflationToChart(chart); // deflate all lines to real $ when the toggle is on
    chart.options.scales.y.type = logScale ? 'logarithmic' : 'linear';
    chart.options.scales.y.beginAtZero = !logScale;
    // Linear is anchored at 0; the log axis auto-scales (dynamic min). Values below
    // 1 are raised to 1 (clampChartMin) so zeros still plot on log instead of being
    // dropped (log of 0 is undefined) — the dynamic min then includes them.
    chart.options.scales.y.min = logScale ? undefined : 0;
    chart.options.scales.x.ticks.padding = customStripPadding();
    clampChartMin(chart);
    applyPanelEmphasis(false); // keep the open panel's line emphasized across re-renders
    renderChartZoomUi();
    chart.update('none');
  } else {
  const ctx = document.getElementById('mainChart').getContext('2d');

  // Hue map — Orion light theme (each chosen for contrast on a white plot area).
  // The Buy & Hold slots wear their fund's colour (js/data.js FUND_COLORS, the
  // same colour the fund's line has on a signal chart); slot 2 follows the
  // fund picked in #select-bh-underlying at render.
  //   0  9sig          teal        #45818e
  //   1  9sig Holding  deep blue   #023aff
  //   2  B&H (picked)  the fund's  FUND_COLORS[bhKey]
  //   3  B&H QQQ       blue        FUND_COLORS.qqq
  //   4  B&H SPY       green       FUND_COLORS.spy
  //   5  9sig Target   orange      #d9631a
  //   6  9sig Cash     dark amber  #b06000
  //   7  Invested Comp faint navy  rgba(56,56,116,0.35)
  //   8  SMA           purple-deep #c64eff
  //   9  B&H QLD       violet      FUND_COLORS.qld
  //  10  B&H SSO       fuchsia     FUND_COLORS.sso
  //  11  B&H SPXL      pink        FUND_COLORS.spxl
  const lineColors = ["#45818e", "#023aff", FUND_COLORS[bhKey], FUND_COLORS.qqq, FUND_COLORS.spy, "#d9631a", "#b06000", "#bf9000", "#c64eff", FUND_COLORS.qld, FUND_COLORS.sso, FUND_COLORS.spxl];
  // Day-over-day change badge colors — mirror styles.css's --green-text/
  // --red-text. Hardcoded to match this file's existing convention for canvas
  // colors (lineColors above); there's no CSS-custom-property-reading idiom
  // anywhere else in this file, and no theme toggle to keep in sync with.
  const DELTA_POS_COLOR = '#067d21';
  const DELTA_NEG_COLOR = '#c81e1f';
  // Range-select midpoint label (rangeSelectPlugin below) — the % draws
  // bigger than the "(from → to)" part, since it's the number that actually
  // answers "how much did this move."
  const RANGE_PCT_FONT = canvasFont(700, 10, '"JetBrains Mono", monospace');
  const RANGE_REST_FONT = canvasFont(600, 8, '"JetBrains Mono", monospace');
  const _sub = nineSigSubLabels();
  const lineNames  = [LBL_9SIG, _sub.holding, LBL_BH, 'B&H QQQ', 'B&H SPY', _sub.target, _sub.cash, LBL_INV, LBL_SMA, 'B&H QLD', 'B&H SSO', 'B&H SPXL'];
  // Match the borderDash on the corresponding chart dataset; null = solid.
  //   2 B&H TQQQ   [6,3]       medium dash
  //   3 B&H QQQ    [8,4]       long dash
  //   4 B&H SPY    [2,5]       sparse dots
  //  10 B&H QLD    [5,2,2,2]   dash-dot
  //  11 B&H SSO    [5,2,2,2]   dash-dot
  //  12 B&H SPXL   [5,2,2,2]   dash-dot
  const lineDashes = [null, [2,2], [6,3], [8,4], [2,5], [4,4], null, [3,3], null, [5,2,2,2], [5,2,2,2], [5,2,2,2]];

  // Touch / coarse-pointer detection — once at chart creation time. On those
  // devices Chart.js's tap-to-show tooltip is followed by an immediate
  // opacity=0 dismissal as soon as the finger lifts, so we make the tooltip
  // sticky and require an explicit close (× button or tap outside) instead.
  const isTouchChart = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
  let chartTooltipPinned = false;

  // Drag-to-select a range on the chart (mouse/desktop only for v1 — a touch
  // drag would fight the page's own scroll and needs its own deliberate
  // gesture design, a separate follow-up). rangeSelectStart/End are label
  // INDICES (not pixels) once resolved. Releasing the mouse normally clears
  // it (a live preview, not something that persists until dismissed);
  // holding Shift at release pins it instead (see the mouseup handler
  // below). null start = no selection at all.
  let rangeSelectStart = null, rangeSelectEnd = null, rangeSelectDragging = false;
  let rangeSelectRAF = null;
  const hasRangeSelection = () => rangeSelectStart != null && rangeSelectEnd != null;
  const clearRangeSelection = () => {
    if (!hasRangeSelection() && !rangeSelectDragging) return;
    rangeSelectStart = null; rangeSelectEnd = null; rangeSelectDragging = false;
    window._rangeChangeByIdx = null;
    renderChartLegend();
    if (chart) chart.update('none');
  };
  // Exposed so js/controls.js's share-link builder can read a pinned
  // selection (there's nothing to read if the closure vars above stay
  // private to this render() call) and js/init.js can restore one on load —
  // same "stash on chart / expose a function" split this file already uses
  // for chart._displayGrain and similar cross-scope needs.
  window.getPinnedRangeDates = () => {
    if (!hasRangeSelection() || !chart || !chart.data) return null;
    const labels = chart.data.labels;
    const lo = Math.min(rangeSelectStart, rangeSelectEnd), hi = Math.max(rangeSelectStart, rangeSelectEnd);
    return (labels[lo] && labels[hi]) ? [labels[lo], labels[hi]] : null;
  };
  window.pinRangeSelection = (fromDate, toDate) => {
    if (!chart || !chart.data || !chart.data.labels) return false;
    const labels = chart.data.labels;
    const i1 = labels.indexOf(fromDate), i2 = labels.indexOf(toDate);
    // Exact dates may not land on the CURRENT chart's label grid (e.g. the
    // display grain floored coarser than it was for the sharer, or the
    // entry/exit range shifted) — no-op rather than pinning a wrong range.
    if (i1 < 0 || i2 < 0) return false;
    rangeSelectStart = i1; rangeSelectEnd = i2; rangeSelectDragging = false;
    window._rangeChangeByIdx = computeRangeChangeByIdx(chart, Math.min(i1, i2), Math.max(i1, i2));
    renderChartLegend();
    chart.update('none');
    return true;
  };

  const externalTooltip = (context) => {
    const { chart: c, tooltip } = context;
    const el = document.getElementById('custom-tooltip');
    // An action-point marker tooltip takes precedence: while one is up, keep the
    // line hover tooltip hidden so the two never stack on top of each other.
    if (_smaHoverKey !== null) { el.style.display = 'none'; return; }
    // Same idea for an active/in-progress range selection — its shaded
    // overlay + legend-chip readout would visually collide with the normal
    // hover tooltip otherwise.
    if (rangeSelectDragging || hasRangeSelection()) { el.style.display = 'none'; return; }
    // Nor while a ⌘/Ctrl + drag pans the chart.
    if (_chartPan || _chartPinch) { el.style.display = 'none'; return; }
    if (tooltip.opacity === 0) {
      if (isTouchChart && chartTooltipPinned) return; // stay open until dismissed
      el.style.display = 'none';
      return;
    }
    if (isTouchChart) chartTooltipPinned = true;

    const idx = tooltip.dataPoints?.[0]?.dataIndex;
    if (idx == null) return;

    const ds = c.data.datasets;
    const date = c.data.labels[idx];

    const rgba = (col, a) => {
      if (col.startsWith('rgba')) return col.replace(/,\s*[\d.]+\s*\)$/, `,${a})`);
      const m = col.match(/^#([0-9a-f]{6})$/i);
      if (!m) return col;
      const n = parseInt(m[1], 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    };

    // Iterate every real dataset (skip the envelope `_shift_*` ghosts). Prefer
    // each dataset's live borderColor/borderDash so colour overrides + the
    // shared 9sig-family colour show up here; fall back to the init arrays.
    const colorFor = (i) => (typeof ds[i].borderColor === 'string' ? ds[i].borderColor : null) || lineColors[i] || "#7a7aa6";
    const dashFor  = (i) => ds[i].borderDash || lineDashes[i] || null;
    const items = ds
      .map((d, i) => ({ i, n: d.label, v: d.data ? d.data[idx] : null, col: colorFor(i), dash: dashFor(i) }))
      .filter(({ i, v }) => !ds[i]._isShift && c.isDatasetVisible(i) && v != null && !Number.isNaN(v))
      .sort((a, b) => b.v - a.v);
    const maxV = Math.max(0, ...items.map(it => it.v));

    // One card per visible line, each anchored at its own point on the
    // hovered date. Every card gets the same width, so the tinted fill
    // (value / max) reads as a bar chart across cards, the way the rows did
    // in the old single box. The width is the widest card's natural width,
    // capped at TT_CARD_MAX; longer names ellipsize.
    // On a touch screen a card is the value alone, small (the user, 25 November
    // 2026: "Remove these tooltips on mobile and just show value, in very
    // compact form"): a full card is as wide as a phone's chart and covered the
    // lines it reads. Its tint and its leader line say whose value it is.
    const valuesOnly = isTouchChart;
    const TT_CARD_MAX = 320, TT_CARD_GAP = valuesOnly ? 2 : 4, TT_CARD_LEAD = valuesOnly ? 10 : 16;
    const panelRect = c.canvas.closest('.panel').getBoundingClientRect();
    const canvasRect = c.canvas.getBoundingClientRect();
    const toPanelX = x => x + canvasRect.left - panelRect.left;
    const toPanelY = y => y + canvasRect.top - panelRect.top;
    const hoverX = toPanelX(tooltip.caretX);
    const areaTop = toPanelY(c.chartArea.top), areaBottom = toPanelY(c.chartArea.bottom);

    const cards = items.map(({ i, n, v, col, dash }) => {
      const pct = maxV > 0 ? Math.max(0, (v / maxV) * 100) : 0;
      const dashAttr = dash ? `stroke-dasharray="${dash.join(',')}"` : '';
      const sample = `<svg width="20" height="4" style="flex-shrink:0;overflow:visible">
        <line x1="0" y1="2" x2="20" y2="2" stroke="${col}" stroke-width="2" stroke-linecap="round" ${dashAttr}/>
      </svg>`;
      const pointY = toPanelY(c.getDatasetMeta(i).data[idx].y);
      const value = `<span class="tt-val">${fmtFull(Math.round(v))}</span>`;
      const html = valuesOnly ? `
        <div class="tt-card tt-card-value" style="border-color:${rgba(col, 0.6)}">
          <div class="tt-fill" style="width:100%;background:${rgba(col, 0.20)}"></div>
          ${value}
        </div>` : `
        <div class="tt-card">
          <div class="tt-fill" style="width:${pct}%;background:${rgba(col, 0.20)}"></div>
          <div class="tt-row">
            <div class="tt-row-left">${sample}<span class="tt-name" title="${n}">${n}</span></div>
            ${value}
          </div>
        </div>`;
      return { html, pointY, col };
    });

    // See the ttDateLabel note in git history: quarter labels collapse finer
    // points, so use the real date unless the shared axis really is quarterly.
    // Reads c._displayGrain (stashed fresh each render), not a closed-over one.
    const ttDateLabel = c._displayGrain === 'quarterly' ? qLabel(date) : fmtDayMonthYear(date);
    el.innerHTML = `
      <svg class="tt-leaders" width="${panelRect.width}" height="${panelRect.height}"></svg>
      <div class="tt-date-chip">${ttDateLabel}<button class="tt-close" type="button" aria-label="Close" data-tt-close>&times;</button></div>
      ${cards.map(card => card.html).join('')}`;
    el.style.display = 'block';

    // Shared width from the widest natural card, then lay the cards out.
    const cardEls = Array.from(el.querySelectorAll('.tt-card'));
    // Fractional width, rounded up: offsetWidth truncates, and a card set
    // half a pixel narrower than its text ellipsizes the last letter.
    const naturalWidth = Math.ceil(Math.max(...cardEls.map(card => card.getBoundingClientRect().width)));
    const cardWidth = Math.min(TT_CARD_MAX, naturalWidth);
    cardEls.forEach(card => { card.style.width = cardWidth + 'px'; });
    const cardHeight = cardEls[0]?.offsetHeight || 0;

    // Cards go right of the hover line, or left when that would overflow.
    let cardLeft = hoverX + TT_CARD_LEAD;
    if (cardLeft + cardWidth > panelRect.width - 8) cardLeft = hoverX - TT_CARD_LEAD - cardWidth;
    if (cardLeft < 8) cardLeft = 8;

    // Each card wants to centre on its point. Sort by that, push overlapping
    // cards down, then pull the stack back up if it runs past the plot's
    // bottom edge. Points near each other end up as a tidy stack with leader
    // lines back to their dots.
    const order = cards.map((card, k) => ({ k, top: card.pointY - cardHeight / 2 })).sort((a, b) => a.top - b.top);
    order.forEach((o, j) => { if (j) o.top = Math.max(o.top, order[j - 1].top + cardHeight + TT_CARD_GAP); });
    for (let j = order.length - 1; j >= 0; j--) {
      const bound = j === order.length - 1 ? areaBottom - cardHeight : order[j + 1].top - cardHeight - TT_CARD_GAP;
      order[j].top = Math.min(order[j].top, bound);
    }
    if (order.length && order[0].top < areaTop) {
      const shift = areaTop - order[0].top;
      order.forEach(o => { o.top += shift; });
    }

    const leaders = el.querySelector('.tt-leaders');
    const attachX = cardLeft > hoverX ? cardLeft : cardLeft + cardWidth;
    order.forEach(({ k, top }) => {
      cardEls[k].style.left = cardLeft + 'px';
      cardEls[k].style.top = top + 'px';
      const cardMidY = top + cardHeight / 2;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', hoverX); line.setAttribute('y1', cards[k].pointY);
      line.setAttribute('x2', attachX); line.setAttribute('y2', cardMidY);
      line.setAttribute('stroke', cards[k].col);
      leaders.appendChild(line);
    });

    // Date chip sits just below the plot, over the x-axis labels and centred
    // on the hover line like a crosshair readout, kept inside the panel.
    const chip = el.querySelector('.tt-date-chip');
    const chipWidth = chip.offsetWidth;
    chip.style.left = Math.max(8, Math.min(panelRect.width - chipWidth - 8, hoverX - chipWidth / 2)) + 'px';
    chip.style.top = (areaBottom + 4) + 'px';
  };

  // Wire the tooltip's close button and outside-tap dismissal once. The
  // tooltip element is stable so we can attach listeners here at chart
  // creation time rather than on every render.
  const ttEl = document.getElementById('custom-tooltip');
  const dismissChartTooltip = () => {
    chartTooltipPinned = false;
    if (ttEl) ttEl.style.display = 'none';
  };
  if (ttEl && !ttEl._closeWired) {
    ttEl._closeWired = true;
    ttEl.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-tt-close]')) {
        dismissChartTooltip();
      }
    });
    if (isTouchChart) {
      document.addEventListener('click', (e) => {
        if (!chartTooltipPinned) return;
        if (e.target.closest('#custom-tooltip')) return;
        if (e.target.closest('#mainChart'))      return;
        dismissChartTooltip();
      });
    }
  }

  // Plugin: draw end-of-line labels directly on canvas
  // The day's change as the end label words it: in full, "(-8.4% · -$483.6K)"; on a phone-width
  // chart the percent alone. Outside the regular session either names the session first.
  const deltaSession = (delta) => delta.session ? EXTENDED_SESSION_NAMES[delta.session] + ' ' : '';
  const deltaLabelText = (delta) => `(${deltaSession(delta)}${fmtDayChange(delta)})`;
  const deltaPercentText = (delta) => deltaSession(delta) + fmtDayChangePct(delta);
  // The end-of-line labels' column in its two layouts, compact (a phone-width window) and
  // full. Both draw a line's name over its value, with the day's change beside the value while
  // the chart ends on the latest day. Compact is the smaller: until 25 November 2026 it drew
  // the name alone, and the user, on the phone: "Does not show most important, value and
  // percent change".
  //   namePx, valuePx, badgePx   the font sizes of the name, the value and the day's change
  //   touchScaled            whether a touch screen's type scale enlarges them. Compact stays
  //                          at its sizes (the user, 24 November 2026: "Ok to reduce font size
  //                          here"): at the scale's 10px a phone's label column took 130px of
  //                          a canvas 333px wide, and most names needed two lines.
  //   badgeText              how the day's change is worded
  //   marginMin, marginMax   the floor and the ceiling of the right margin kept for the labels
  //   marginGaps             END_LABEL_GAP plus the room kept past the text
  //   gap                    the least distance between the anchors of two one-line labels
  // A name too wide for the widest margin wraps onto more lines (the user, 24 November 2026:
  // "Wrap chart texts"; on a phone "LATE-WEEK + OVEREXTENDED SQQQ" ran 51px past the canvas
  // edge, and a long name of the user's own was cut on a desktop too). A name that fits it,
  // even with none of the room past the text left, stays on one line as it always did.
  const END_LABEL_GAP = 8;   // from the plot's right edge to the labels' text
  const END_LABEL_BADGE_GAP = 5;   // from the value to the day's change on the same row
  const END_LABEL = {
    compact: { namePx: 8, valuePx: 10, badgePx: 9, touchScaled: false, badgeText: deltaPercentText, marginMin: 40, marginMax: 130, marginGaps: 12, gap: 24 },
    full: { namePx: 9, valuePx: 11, badgePx: 9, touchScaled: true, badgeText: deltaLabelText, marginMin: 100, marginMax: 260, marginGaps: 16, gap: 26 },
  };
  // The layout goes by the chart's own width: a chart this wide or narrower gets the compact one.
  // It went by the window's (600px) until 28 November 2026, when the user, on a fold's inner screen
  // with the strategy panel docked beside a chart 363px wide: "can you fix this unusable space issue
  // on smaller width screens". The full layout's labels took 253px of it and left the plot 42px.
  // A phone's chart, about the window less 24px, keeps the compact layout it had.
  const END_LABEL_COMPACT_MAX_W = 600;
  const endLabelSpec = (c) => (c.width <= END_LABEL_COMPACT_MAX_W ? END_LABEL.compact : END_LABEL.full);
  // A font size of the layout on screen, and the three fonts.
  const endLabelPx = (spec, px) => px * (spec.touchScaled ? uiScale() : 1);
  const endLabelNamePx = (spec) => endLabelPx(spec, spec.namePx);
  const endLabelFont = (spec) => `600 ${endLabelNamePx(spec).toFixed(2)}px "Open Sans", sans-serif`;
  const endLabelValueFont = (spec) => `500 ${endLabelPx(spec, spec.valuePx).toFixed(2)}px "JetBrains Mono", monospace`;
  const endLabelBadgeFont = (spec) => `600 ${endLabelPx(spec, spec.badgePx).toFixed(2)}px "JetBrains Mono", monospace`;
  // A label's name as drawn: upper case, on the lines its column allows, with the widest
  // line's width. Leaves the context on the name's font.
  const endLabelName = (cx, spec, name) => {
    cx.font = endLabelFont(spec);
    const lines = wrapCanvasText(cx, name.toUpperCase(), spec.marginMax - END_LABEL_GAP);
    return { lines, width: Math.max(0, ...lines.map(line => cx.measureText(line).width)) };
  };
  // From one line of a wrapped name to the next.
  const endLabelLineHeight = (spec) => Math.round(endLabelNamePx(spec) * 1.2);
  // A label as drawn: its name's lines, its value, and the day's change (only while the chart
  // ends on the latest day: a historical exit has no "since yesterday"). The change sits beside
  // the value, or on a row of its own under it when the two are wider than the column may be,
  // so the margin's ceiling clips neither. `width` is the widest row's.
  const endLabelParts = (c, cx, spec, i, ds, val) => {
    const name = endLabelName(cx, spec, ds.label || lineNames[i] || '');
    const value = fmtFull(Math.round(val));
    cx.font = endLabelValueFont(spec);
    const valueW = cx.measureText(value).width;
    const delta = c._isLatestDaySelected ? dayChangeFor(i, ds, val) : null;
    if (!delta) return { lines: name.lines, value, valueW, badge: null, width: Math.max(name.width, valueW) };
    const text = spec.badgeText(delta);
    cx.font = endLabelBadgeFont(spec);
    const badgeW = cx.measureText(text).width, besideW = valueW + END_LABEL_BADGE_GAP + badgeW;
    const under = besideW > spec.marginMax - END_LABEL_GAP;
    return { lines: name.lines, value, valueW, badge: { text, up: delta.pct >= 0, under }, width: Math.max(name.width, under ? Math.max(valueW, badgeW) : besideW) };
  };
  const endLabelPlugin = {
    id: 'endLabels',
    // The cards carry the same day changes: a yesterday run or a newer extended-hours print repaints
    // only the chart (chart.update), so the cards' figures follow it here.
    afterUpdate() {
      if (typeof refreshCardDayChanges === 'function') refreshCardDayChanges();
    },
    // Size the reserved right margin to whatever the widest current label
    // actually needs, measured with the same fonts afterDraw renders with.
    // A fixed pixel guess (the old approach) works until a longer strategy
    // name shows up — library additions and user-typed custom-strategy names
    // are unbounded, so a hardcoded number is guaranteed to clip again
    // eventually. Runs every layout pass, before the chart area is computed,
    // so the wider margin takes effect in the same pass it's measured in.
    beforeLayout(c) {
      const lastIdx = c.data.labels.length - 1;
      if (lastIdx < 0) return;
      const cx = c.ctx;
      // A phone-width chart gets the compact layout (END_LABEL, endLabelSpec).
      const spec = endLabelSpec(c);
      let maxW = 0;
      c.data.datasets.forEach((ds, i) => {
        if (ds._isShift || !c.isDatasetVisible(i)) return;
        const val = ds.data[lastIdx];
        if (typeof val !== 'number' || !isFinite(val)) return;
        maxW = Math.max(maxW, endLabelParts(c, cx, spec, i, ds, val).width);
      });
      if (maxW === 0) return;
      // The gap from the plot edge to the text and breathing room past it
      // (marginGaps); clamped so one absurdly long custom-strategy name can't
      // eat the plot: a name too wide for the ceiling wraps (endLabelName), so
      // the ceiling never clips one. Compact mode's ceiling is lower than
      // desktop's: its plot is a phone's.
      // After a zoom the margin also keeps room under the labels for its buttons.
      const buttonsW = Math.ceil(chartZoomButtonsWidth()), zoomW = buttonsW ? buttonsW + CHART_ZOOM.uiGapPx : 0;
      c.options.layout.padding.right = Math.max(zoomW,
        Math.max(spec.marginMin, Math.min(spec.marginMax, Math.round(maxW) + spec.marginGaps)));
    },
    afterDraw(c) {
      const { ctx: cx, chartArea: area } = c;
      if (!area) return;
      // Park the "deinflated $" pill just inside the plot's top-left corner, so
      // it clears the y-axis value labels no matter how wide they get.
      const inflBtn = document.getElementById('chart-inflation-toggle');
      if (inflBtn) {
        const bx = Math.round(area.left + 4), by = Math.round(area.top + 4);
        if (inflBtn._lx !== bx || inflBtn._ly !== by) {
          inflBtn.style.left = bx + 'px'; inflBtn.style.top = by + 'px';
          inflBtn._lx = bx; inflBtn._ly = by;
        }
      }
      fitChartZoomUi(c);
      const spec = endLabelSpec(c);
      const lineHeight = endLabelLineHeight(spec);
      // The value's row to a change drawn under it.
      const valueRowHeight = Math.round(endLabelPx(spec, spec.valuePx) * 1.2);
      const lastIdx = c.data.labels.length - 1;
      if (lastIdx < 0) return;

      const items = c.data.datasets.map((ds, i) => {
        if (ds._isShift) return null;
        if (!c.isDatasetVisible(i)) return null;
        const meta = c.getDatasetMeta(i);
        const pt = meta.data[lastIdx];
        if (!pt) return null;
        const val = ds.data[lastIdx];
        // Position from the SCALE, not from pt.y. pt.y is the ANIMATED pixel,
        // and (as the visibility-toggle comment below notes) point positions and
        // y-axis bounds animate on separate tracks — so during the entry
        // animation a label laid out from pt.y lands against a viewport that has
        // not finished growing. That put low-value lines like Invested
        // Compounded at the TOP of the stack on first paint, with a long leader
        // line back down to the real point, until any interaction forced a
        // settled redraw. getPixelForValue is the settled position at all times.
        const ys = c.scales.y;
        let y = pt.y;
        if (ys && typeof ys.getPixelForValue === 'function' && typeof val === 'number' && isFinite(val)) {
          // Log scales have no pixel for <= 0; keep the animated value there.
          if (!(ys.type === 'logarithmic' && val <= 0)) {
            const py = ys.getPixelForValue(val);
            if (isFinite(py)) y = py;
          }
        }
        // Prefer the live dataset label + borderColor so dynamic names
        // ("15sig", "SMA 150"), colour overrides, and the shared 9sig-family
        // colour all show without a chart rebuild. Fall back to the init arrays.
        const color = (typeof ds.borderColor === 'string' ? ds.borderColor : null) || lineColors[i] || "#7a7aa6";
        // The room the label takes above and below its anchor: half the layout's
        // gap each way for a one-line name over its value, plus the name's further
        // lines above and a day's change drawn under the value below.
        const parts = endLabelParts(c, cx, spec, i, ds, val);
        const up = spec.gap / 2 + (parts.lines.length - 1) * lineHeight;
        const down = spec.gap / 2 + (parts.badge && parts.badge.under ? valueRowHeight : 0);
        return { y, origY: y, i, color, parts, up, down };
      }).filter(Boolean);

      // Sort by y position and de-overlap: two neighbours' anchors stay at least
      // the upper one's room below plus the lower one's room above apart.
      items.sort((a, b) => a.y - b.y);
      const apart = (k) => items[k - 1].down + items[k].up;
      // A label's anchor stays this far inside the plot's top and bottom.
      const highest = (it) => area.top + 10 + it.up - spec.gap / 2;
      const lowest = (it) => area.bottom - 5 - (it.down - spec.gap / 2);
      // Push down pass
      for (let k = 1; k < items.length; k++) {
        if (items[k].y - items[k - 1].y < apart(k)) {
          items[k].y = items[k - 1].y + apart(k);
        }
      }
      // Push up pass if overflowing bottom
      let maxY = items.length ? lowest(items[items.length - 1]) : 0;
      for (let k = items.length - 1; k >= 0; k--) {
        if (items[k].y > maxY) items[k].y = maxY;
        if (k > 0) maxY -= apart(k);
      }
      // Final clamp
      items.forEach(it => {
        if (it.y < highest(it)) it.y = highest(it);
        if (it.y > lowest(it)) it.y = lowest(it);
      });

      cx.save();
      const x = area.right + END_LABEL_GAP;
      const activeI = activePanelDatasetIdx(); // -1 when no detail panel is open
      items.forEach(it => {
        const isActive = it.i === activeI;
        // Connector line from chart edge to label
        cx.beginPath();
        cx.strokeStyle = it.color;
        cx.lineWidth = 1;
        cx.setLineDash([2, 2]);
        // Anchor the connector to the same settled position the label was laid
        // out from — reading the animated point here would draw the leader from
        // somewhere the line isn't yet.
        const origY = it.origY;
        cx.moveTo(area.right, origY);
        cx.lineTo(x - 2, it.y);
        cx.stroke();
        cx.setLineDash([]);

        // Dot at line end — the emphasized strategy gets a bigger one.
        cx.beginPath();
        cx.arc(area.right, origY, isActive ? 5 : 3, 0, Math.PI * 2);
        cx.fillStyle = it.color;
        cx.fill();

        const { lines, value, valueW, badge } = it.parts;
        // Label name: its last line sits on the anchor, the lines before it stack above.
        cx.font = endLabelFont(spec);
        cx.fillStyle = it.color;
        cx.globalAlpha = 0.88;   // light theme: 0.7 washed labels out on white
        cx.textBaseline = 'bottom';
        lines.forEach((line, n) => cx.fillText(line, x, it.y - 1 - (lines.length - 1 - n) * lineHeight));
        cx.globalAlpha = 1;

        // Value
        cx.font = endLabelValueFont(spec);
        cx.fillStyle = it.color;
        cx.textBaseline = 'top';
        cx.fillText(value, x, it.y + 1);

        // Day-over-day change badge: right after the value, or under it
        // (endLabelParts).
        if (badge) {
          cx.font = endLabelBadgeFont(spec);
          cx.fillStyle = badge.up ? DELTA_POS_COLOR : DELTA_NEG_COLOR;
          cx.globalAlpha = 0.95;
          if (badge.under) cx.fillText(badge.text, x, it.y + 1 + valueRowHeight);
          else cx.fillText(badge.text, x + valueW + END_LABEL_BADGE_GAP, it.y + 2);
          cx.globalAlpha = 1;
        }
      });
      cx.restore();
    }
  };

  // Draw the SMA action markers on top of the line, and cache their hit-boxes
  // for hover. Positioned by interpolating each event's date between the two
  // category labels that bracket it (x) and its portfolio value (y).
  const smaMarkerPlugin = {
    id: 'smaMarkers',
    afterDatasetsDraw(c) {
      _smaMarkers = [];
      const SMA_IDX = 8;
      // Markers + detailed line appear only while the SMA panel is open — the
      // base SMA panel OR a saved SMA config (both open panel idx 8). Draw them
      // against whichever line is the active one (base 8, or the config's own
      // line, which is what's visible when a saved strategy is open).
      if (typeof _currentPanelIdx === 'undefined' || _currentPanelIdx !== SMA_IDX) return;
      const TARGET = activePanelDatasetIdx();
      if (TARGET < 0 || !c.isDatasetVisible || !c.isDatasetVisible(TARGET)) return;
      const log = _logData && _logData.smaLog;
      const labs = c.data.labels;
      if (!log || !log.length || !labs || !labs.length) return;
      const xs = c.scales.x, ys = c.scales.y, area = c.chartArea;
      const ulName = ((document.getElementById('select-sma-underlying') || {}).value || 'tqqq').toUpperCase();
      // Same interpolation as the standalone chartXForDate(c, date) above —
      // aliased locally since this plugin calls it in a tight loop.
      const xForDate = (date) => chartXForDate(c, date);
      const cx = c.ctx;
      cx.save();

      // When the SMA panel is open, overlay a DETAILED line that threads through
      // the quarterly points AND every logged event (trades, contributions, the
      // end snapshot). The base Chart.js line only has quarter-grain points, so
      // between quarters it draws straight; this shows the real transaction-level
      // kinks. Drawn in the SMA line's own colour/width so it reads as the line.
      if (c.data.datasets[TARGET]) {
        const smaDs = c.data.datasets[TARGET];
        const arr = smaDs.data || [];
        const pts = [];
        for (let i = 0; i < labs.length; i++) if (arr[i] != null) pts.push({ x: xs.getPixelForValue(i), v: arr[i] });
        for (const ev of log) if (ev.total > 0) pts.push({ x: xForDate(ev.date), v: ev.total * inflFactor(ev.date, labs[0]) });
        pts.sort((a, b) => a.x - b.x);
        if (pts.length > 1) {
          cx.beginPath();
          cx.moveTo(pts[0].x, ys.getPixelForValue(pts[0].v));
          for (let k = 1; k < pts.length; k++) cx.lineTo(pts[k].x, ys.getPixelForValue(pts[k].v));
          cx.strokeStyle = (typeof smaDs.borderColor === 'string' ? smaDs.borderColor : "#ff708b");
          // Coarse line is hidden (width 0 while this panel is open), so size the
          // overlay from the stored base width at the same 2× emphasis.
          cx.lineWidth = (smaDs._emphBaseW || 2) * 2;
          cx.lineJoin = 'round';
          cx.stroke();
        }
      }

      if (!chartShowsTradeMarks(c)) { cx.restore(); return; }
      const hoveredKey = _smaHoverKey;
      // Markers cluster wherever trades bunch up — a switch's two legs on one day,
      // or several trades within a few days at nearly the same portfolio value —
      // so they'd stack on top of each other. Keep each marker's x (its date)
      // exact, and when one would land too close to an already-placed marker, fan
      // it vertically around the line: search 0, +step, −step, +2·step… for the
      // nearest free slot. Dates stay honest; overlaps spread up/down the line.
      const MIN = 6;     // min center-to-center gap (px). Markers are ~10px across,
                         // so this lets them overlap by ~half — fine, and it keeps
                         // clusters compact instead of fanning far up/down the line.
      const placed = []; // {x, y} already drawn this pass, in ascending x (date order)
      let win = 0;       // sliding-window start: placed[<win] are >MIN px left of px
      // Only markers within MIN px horizontally can clash — and placed is x-sorted
      // (dates are chronological), so we scan just the window [win, end).
      const clashes = (y) => {
        for (let j = win; j < placed.length; j++) {
          if (Math.hypot(placed[j].x - clashX, y - placed[j].y) < MIN) return true;
        }
        return false;
      };
      let clashX = 0;
      let hovered = null; // draw the highlighted marker LAST so it sits on top
      for (let li = 0; li < log.length; li++) {
        const ev = log[li];
        const st = SMA_EVENT_STYLE[ev.action];
        if (!st || !(ev.total > 0)) continue; // skip START / CONTRIB / END / money-in
        const px = xForDate(ev.date);
        if (px < area.left - 2 || px > area.right + 2) continue;
        const basePy = ys.getPixelForValue(ev.total * inflFactor(ev.date, labs[0]));
        if (!(basePy >= area.top - 2 && basePy <= area.bottom + 2)) continue;
        clashX = px;
        while (win < placed.length && placed[win].x < px - MIN) win++;
        let py = basePy;
        for (let k = 1; k <= 24 && clashes(py); k++) {
          const half = Math.ceil(k / 2) * MIN;
          // Upward first — the displaced marker is the newer one (date-order
          // draw), and newer should stack above older, not under it.
          const cand = basePy + (k % 2 ? -half : half); // −MIN, +MIN, −2MIN, +2MIN…
          if (cand < area.top + 5 || cand > area.bottom - 5) continue; // stay on-plot
          if (!clashes(cand)) { py = cand; break; }
        }
        // Key by the smaLog row index — unique even when a switch puts two
        // same-date, same-action (EXIT) legs on the chart, and it matches the
        // table row's data-mkey so row hover can highlight this exact marker.
        const key = String(li);
        // Outline colored by the asset this trade is about (buy → what was
        // bought, sell → what was sold) — see ASSET_STROKE.
        const isSell = ev.action === 'EXIT' || ev.action === 'BG-GTFO';
        const stroke = assetStrokeFor(markerAssetFor(log, li, isSell));
        if (key === hoveredKey) hovered = { px, py, st, stroke }; // defer — draw on top below
        else drawSmaMarker(cx, px, py, st, false, stroke);
        _smaMarkers.push({ x: px, y: py, ev, st, ulName, key, i: li, stroke });
        placed.push({ x: px, y: py });
      }
      // The highlighted marker draws last (over any overlapping neighbours) and
      // enlarged so it clearly stands out of a cluster.
      if (hovered) drawSmaMarker(cx, hovered.px, hovered.py, hovered.st, true, hovered.stroke);
      cx.restore();
    }
  };

  // The same treatment for a custom strategy while ITS panel is open: a
  // transaction-detail overlay threaded through the logged rows, plus a symbol
  // at every trade row. The two plugins never both draw — the SMA one needs
  // panel idx 8, this one needs an open custom panel (which sets idx to null).
  const customMarkerPlugin = {
    id: 'customMarkers',
    afterDatasetsDraw(c) {
      const cfgId = window._openCustomCfgId;
      if (!cfgId) { _customStripSegs = []; return; }
      const TARGET = activePanelDatasetIdx();
      if (TARGET < 0 || !c.isDatasetVisible || !c.isDatasetVisible(TARGET)) { _customStripSegs = []; return; }
      c.ctx.save();
      drawCustomStrip(c, cfgId);
      c.ctx.restore();
      const log = (window._customLogs || {})[cfgId] || [];
      const labs = c.data.labels;
      if (!log.length || !labs || !labs.length) return;
      const xs = c.scales.x, ys = c.scales.y, area = c.chartArea, cx = c.ctx;
      const ds = c.data.datasets[TARGET];
      cx.save();

      // Detail line — the Chart.js line only carries label-grain points, so it
      // draws straight between them; this threads through every logged row so
      // the real transaction-level kinks show. Its coarse line is hidden
      // (width 0) while the panel is open, so draw at the same 2× emphasis.
      const pts = [];
      const arr = (ds && ds.data) || [];
      for (let i = 0; i < labs.length; i++) if (arr[i] != null) pts.push({ x: xs.getPixelForValue(i), v: arr[i] });
      for (const r of log) if (+r.value > 0 && r.date != null) pts.push({ x: chartXForDate(c, r.date), v: +r.value * inflFactor(r.date, labs[0]) });
      pts.sort((a, b) => a.x - b.x);
      if (pts.length > 1 && ds) {
        cx.beginPath();
        cx.moveTo(pts[0].x, ys.getPixelForValue(pts[0].v));
        for (let k = 1; k < pts.length; k++) cx.lineTo(pts[k].x, ys.getPixelForValue(pts[k].v));
        cx.strokeStyle = (typeof ds.borderColor === 'string' ? ds.borderColor : "#c64eff");
        cx.lineWidth = (ds._emphBaseW || 2) * 2;
        cx.lineJoin = 'round';
        cx.stroke();
      }

      if (!chartShowsTradeMarks(c)) { cx.restore(); return; }
      const hoveredKey = _smaHoverKey;
      const placed = [];
      let hovered = null; // the highlighted marker draws last, on top of its cluster
      for (const ev of customMarkerEvents(log)) {
        const px = chartXForDate(c, ev.row.date);
        if (px < area.left - 2 || px > area.right + 2) continue;
        const basePy = ys.getPixelForValue(+ev.row.value * inflFactor(ev.row.date, labs[0]));
        if (!(basePy >= area.top - 2 && basePy <= area.bottom + 2)) continue;
        const py = spreadMarkerY(placed, px, basePy, area);
        const key = String(ev.i);
        const isSell = customActionKind(ev.row.action) === 'sell';
        const stroke = assetStrokeFor(markerAssetFor(log, ev.i, isSell));
        if (key === hoveredKey) hovered = { px, py, st: ev.st, stroke };
        else drawSmaMarker(cx, px, py, ev.st, false, stroke);
        _smaMarkers.push({ x: px, y: py, st: ev.st, key, i: ev.i, row: ev.row, kind: 'custom', stroke });
        placed.push({ x: px, y: py });
      }
      if (hovered) drawSmaMarker(cx, hovered.px, hovered.py, hovered.st, true, hovered.stroke);
      cx.restore();
    }
  };

  // Shaded overlay for the chart's drag-to-select-a-range feature (see the
  // mousedown/mousemove/mouseup handlers below, chart creation). Reads the
  // SAME rangeSelectStart/End closure variables those handlers set — this
  // plugin only draws, it never computes the selection itself.
  const rangeSelectPlugin = {
    id: 'rangeSelect',
    afterDraw(c) {
      if (!hasRangeSelection() && !rangeSelectDragging) return;
      if (rangeSelectStart == null || rangeSelectEnd == null) return;
      const area = c.chartArea;
      if (!area) return;
      const xs = c.scales.x;
      const lo = Math.min(rangeSelectStart, rangeSelectEnd);
      const hi = Math.max(rangeSelectStart, rangeSelectEnd);
      const x1 = xs.getPixelForValue(lo), x2 = xs.getPixelForValue(hi);
      const cx = c.ctx;
      cx.save();
      cx.fillStyle = 'rgba(134, 118, 255, 0.12)'; // same purple family as the app's accent
      cx.fillRect(Math.min(x1, x2), area.top, Math.abs(x2 - x1) || 1, area.bottom - area.top);
      cx.strokeStyle = 'rgba(134, 118, 255, 0.5)';
      cx.lineWidth = 1;
      cx.beginPath();
      cx.moveTo(x1, area.top); cx.lineTo(x1, area.bottom);
      cx.moveTo(x2, area.top); cx.lineTo(x2, area.bottom);
      cx.stroke();
      cx.restore();

      // Start/end dates at the top of the shaded region, each pinned to its
      // OWN boundary line (not one combined label centered over the whole
      // range) — same pill styling as the per-line labels below, date-only,
      // so each reads as that boundary's own header. On a narrow selection
      // the two pills (each naturally centered on x1/x2) would collide —
      // detected and, if so, spread symmetrically around the range's
      // midpoint with a fixed gap instead of letting them overlap.
      cx.save();
      cx.font = canvasFont(600, 9, '"JetBrains Mono", monospace');
      const rH = 15, rY = area.top + 8, rPadX = 5, rGap = 4;
      const startLabel = fmtDayMonthYear(c.data.labels[lo]);
      const endLabel = fmtDayMonthYear(c.data.labels[hi]);
      const stw = cx.measureText(startLabel).width, etw = cx.measureText(endLabel).width;
      const srw = stw + rPadX * 2, erw = etw + rPadX * 2;
      let scx = x1, ecx = x2;
      if (x1 + srw / 2 + rGap > x2 - erw / 2) {
        const midX = (x1 + x2) / 2;
        scx = midX - rGap / 2 - srw / 2;
        ecx = midX + rGap / 2 + erw / 2;
      }
      [[startLabel, stw, srw, scx], [endLabel, etw, erw, ecx]].forEach(([dLabel, dtw, drw, dx]) => {
        const drx = dx - drw / 2, dry = rY - rH / 2;
        cx.fillStyle = 'rgba(255,255,255,0.92)';
        cx.strokeStyle = 'rgba(134, 118, 255, 0.6)';
        cx.lineWidth = 1;
        if (typeof cx.roundRect === 'function') {
          cx.beginPath(); cx.roundRect(drx, dry, drw, rH, 6); cx.fill(); cx.stroke();
        } else {
          cx.fillRect(drx, dry, drw, rH); cx.strokeRect(drx, dry, drw, rH);
        }
        cx.fillStyle = '#5b4fc4';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText(dLabel, dx, rY + 1);
      });

      // How much time the range covers ("1 year 2 months", "1 week", …) —
      // centered under the two date pills, its own row so it never has to
      // compete with them for horizontal room on a narrow selection.
      const durLabel = formatRangeDuration(c.data.labels[lo], c.data.labels[hi]);
      cx.font = canvasFont(600, 9, '"JetBrains Mono", monospace');
      const durMidX = (x1 + x2) / 2;
      const durTw = cx.measureText(durLabel).width;
      const durY = rY + rH + 8;
      const durRx = durMidX - durTw / 2 - rPadX, durRy = durY - rH / 2, durRw = durTw + rPadX * 2;
      cx.fillStyle = 'rgba(255,255,255,0.92)';
      cx.strokeStyle = 'rgba(134, 118, 255, 0.6)';
      cx.lineWidth = 1;
      if (typeof cx.roundRect === 'function') {
        cx.beginPath(); cx.roundRect(durRx, durRy, durRw, rH, 6); cx.fill(); cx.stroke();
      } else {
        cx.fillRect(durRx, durRy, durRw, rH); cx.strokeRect(durRx, durRy, durRw, rH);
      }
      cx.fillStyle = '#5b4fc4';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(durLabel, durMidX, durY + 1);
      cx.restore();

      // Per-line readout: a circle where each visible legend line crosses
      // each boundary (its actual value at the range's start/end), a
      // straight chord connecting that line's own two circles (the net
      // move, not the squiggly path between), and that line's own % change
      // labeled at the chord's midpoint. window._rangeChangeByIdx is kept
      // fresh by the mousedown/mousemove/mouseup handlers below (recomputed
      // on every drag tick before this draw runs) — this plugin only draws
      // it, same "computed elsewhere, read fresh here" split as the shaded
      // region above.
      const rangeMap = window._rangeChangeByIdx;
      if (!rangeMap) return;
      const ys = c.scales.y;
      if (!ys) return;

      // Pass 1: chords + circles at each line's REAL value positions (these
      // must never move — they mark actual data points), while collecting
      // each label's natural midpoint for pass 2's de-overlap. All labels
      // share the same x (the range's midpoint), so overlap is a
      // one-dimensional vertical stacking problem — same push-apart idea
      // endLabelPlugin already uses for its own end-of-line labels.
      cx.save();
      const mx = (x1 + x2) / 2;
      const items = [];
      for (const key of Object.keys(rangeMap)) {
        const i = +key;
        const delta = rangeMap[i];
        if (!delta) continue;
        const ds = c.data.datasets[i];
        if (!ds || !c.isDatasetVisible(i)) continue;
        const v1 = ds.data[lo], v2 = ds.data[hi];
        if (typeof v1 !== 'number' || !isFinite(v1) || typeof v2 !== 'number' || !isFinite(v2)) continue;
        const py1 = ys.getPixelForValue(v1), py2 = ys.getPixelForValue(v2);
        if (!isFinite(py1) || !isFinite(py2)) continue; // log scale has no pixel for <=0
        const color = (typeof ds.borderColor === 'string' ? ds.borderColor : null) || lineColors[i] || '#7a7aa6';

        // Chord: the straight net-change line between this line's own two
        // circles, distinct from (and drawn over) its actual squiggly path.
        cx.strokeStyle = color;
        cx.lineWidth = 1.5;
        cx.setLineDash([4, 3]);
        cx.beginPath();
        cx.moveTo(x1, py1);
        cx.lineTo(x2, py2);
        cx.stroke();
        cx.setLineDash([]);

        // Circles at each boundary crossing.
        [[x1, py1], [x2, py2]].forEach(([px, py]) => {
          cx.beginPath();
          cx.arc(px, py, 4, 0, Math.PI * 2);
          cx.fillStyle = color;
          cx.fill();
          cx.lineWidth = 1.5;
          cx.strokeStyle = '#fff';
          cx.stroke();
        });

        // Label text — leads with the % change, then the from/to values and
        // the signed difference in brackets, e.g. "+52.0% ($43.6K → $66.3K,
        // +$22.7K)". Every number shows three digits (fmtRangeMoney/
        // fmtRangePct: 168.3 → 168, 57.2 stays) so stacked labels line up
        // digit for digit; the from/to pair only gains digits when it would
        // otherwise print as the same value.
        // The % draws in a bigger font than the bracket part — it's the
        // number that actually answers "how much did this move," the bracket
        // is supporting detail.
        // The sign is the move's direction. A line that started at exactly $0
        // (the real account's Profit on its first day) has no percent, so its
        // pill shows the bracket alone, in the same column as the others'.
        const up = delta.abs >= 0, pctSign = up ? '+' : '-';
        const pctText = delta.pct == null ? '' : `${pctSign}${fmtRangePct(Math.abs(delta.pct))}%`;
        const [fromStr, toStr] = fmtRangeMoneyPair(v1, v2);
        const restText = ` (${fromStr} → ${toStr}, ${pctSign}${fmtRangeMoney(Math.abs(delta.abs))})`;
        cx.font = RANGE_PCT_FONT;
        const pctW = cx.measureText(pctText).width;
        cx.font = RANGE_REST_FONT;
        const restW = cx.measureText(restText).width;
        items.push({ my: (py1 + py2) / 2, pctText, pctW, restText, restW, tw: pctW + restW, color, pos: up });
      }

      // Pass 2: de-overlap the label Y positions, then draw the pills.
      const LABEL_H = 14, LABEL_GAP = LABEL_H + 2;
      items.sort((a, b) => a.my - b.my);
      for (let k = 1; k < items.length; k++) {
        if (items[k].my - items[k - 1].my < LABEL_GAP) items[k].my = items[k - 1].my + LABEL_GAP;
      }
      for (let k = items.length - 1; k >= 0; k--) {
        const maxY = area.bottom - 5 - (items.length - 1 - k) * LABEL_GAP;
        if (items[k].my > maxY) items[k].my = maxY;
      }
      // Every pill takes the same width and the same two columns — the % is
      // right-aligned in the first column, the bracket starts at one shared x
      // in the second — so the stack reads top-down like a table: same
      // position, same meaning, on every line.
      const padX = 4;
      const pctColW = Math.max(...items.map(it => it.pctW));
      const restColW = Math.max(...items.map(it => it.restW));
      const tableW = pctColW + restColW;
      items.forEach(it => {
        const rx = mx - tableW / 2 - padX, ry = it.my - LABEL_H / 2, rw = tableW + padX * 2;
        cx.fillStyle = 'rgba(255,255,255,0.92)';
        cx.strokeStyle = it.color;
        cx.lineWidth = 1;
        if (typeof cx.roundRect === 'function') {
          cx.beginPath(); cx.roundRect(rx, ry, rw, LABEL_H, 6); cx.fill(); cx.stroke();
        } else {
          cx.fillRect(rx, ry, rw, LABEL_H); cx.strokeRect(rx, ry, rw, LABEL_H);
        }
        // Text color is green/red by sign (matches the day-change badge's
        // convention) — the pill's border stays the line's own color so
        // it's still clear which line a label belongs to when several are
        // stacked close together.
        cx.fillStyle = it.pos ? DELTA_POS_COLOR : DELTA_NEG_COLOR;
        cx.textBaseline = 'middle';
        const tableStartX = mx - tableW / 2;
        cx.textAlign = 'right';
        cx.font = RANGE_PCT_FONT;
        cx.fillText(it.pctText, tableStartX + pctColW, it.my + 1);
        cx.textAlign = 'left';
        cx.font = RANGE_REST_FONT;
        cx.fillText(it.restText, tableStartX + pctColW, it.my + 1);
      });
      cx.restore(); // also resets textAlign/textBaseline for whatever draws next
    }
  };

  registerSignedLogScale();
  chart = new Chart(ctx, {
    type: 'line',
    plugins: [endLabelPlugin, smaMarkerPlugin, customMarkerPlugin, rangeSelectPlugin],
    data: {
      labels,
      datasets: [
        {
          label: LBL_9SIG,
          data: totalD,
          borderColor: "#45818e",
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2.5,
          hidden: true
        },
        {
          label: nineSigSubLabels().holding,
          data: tqqqValD,
          borderColor: "#023aff",
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 1.5,
          borderDash: [2, 2],
          hidden: true
        },
        {
          // Consolidated Buy & Hold slot — label, data and colour swap based on
          // #select-bh-underlying. Default = TQQQ.
          label: bhPicked.label,
          data: bhActiveD,
          borderColor: FUND_COLORS[bhKey],
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [6, 3]
        },
        {
          label: 'B&H QQQ',
          data: [],
          borderColor: FUND_COLORS.qqq,
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [8, 4],
          hidden: true
        },
        {
          label: 'B&H SPY',
          data: [],
          borderColor: FUND_COLORS.spy,
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [2, 5],
          hidden: true
        },
        {
          label: nineSigSubLabels().target,
          data: targetD,
          borderColor: "#d9631a",
          backgroundColor: 'transparent',
          fill: false,
          tension: 0,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 1.5,
          borderDash: [4, 4],
          hidden: true
        },
        {
          label: nineSigSubLabels().cash,
          data: cashD,
          borderColor: "#b06000",
          backgroundColor: "rgba(176,96,0,0.05)",
          fill: true,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 1.5,
          hidden: true
        },
        {
          label: LBL_INV,
          data: invD,
          borderColor: '#bf9000',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 1.5,
          borderDash: [3, 3]
        },
        {
          label: LBL_SMA,
          data: smaD,
          borderColor: "#c64eff",
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          hidden: true,
          _smaStates: smaStates
        },
        {
          label: 'B&H QLD',
          data: [],
          borderColor: FUND_COLORS.qld,
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [5, 2, 2, 2],
          hidden: true,
        },
        {
          label: 'B&H SSO',
          data: [],
          borderColor: FUND_COLORS.sso,
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [5, 2, 2, 2],
          hidden: true,
        },
        {
          label: 'B&H SPXL',
          data: [],
          borderColor: FUND_COLORS.spxl,
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 2,
          borderDash: [5, 2, 2, 2],
          hidden: true,
        },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      // Snap rather than animate — the same reasoning as the visibility-toggle
      // update('none') below. Chart.js animates point positions and y-axis
      // bounds on separate tracks, so during any animated frame the lines, the
      // viewport and the end-of-line labels all disagree about where a value
      // sits. Every one of those frames is a chance to paint a line or label
      // somewhere it doesn't belong, and it self-corrects on the next
      // interaction — which is exactly the "crazy on refresh, fine once I touch
      // it" behaviour. With animation off there is no intermediate state to get
      // wrong: data, scale and labels are always mutually consistent.
      animation: false,
      interaction: { mode: 'index', intersect: false },
      // Reserve space on the right edge for the end-of-line strategy labels.
      // This is just the seed value for the very first layout pass — the
      // endLabels plugin's beforeLayout hook measures the actual current
      // labels (name+value on desktop, name-only "compact" mode on phone
      // width) and overwrites this every render, so it stays correct as
      // strategies/names change. See that plugin for the real sizing logic.
      // left/bottom clear the "log" pill, which CSS parks in the plot's
      // bottom-left corner: padding.left pushes chartArea.left right so the
      // first date label moves off it, padding.bottom lifts chartArea.bottom so
      // the "$0" label rises above it.
      layout: { padding: { right: window.innerWidth <= 600 ? 50 : 140, left: 26, bottom: 12 } },
      plugins: {
        legend: { display: false }, // replaced with custom #chart-legend chips
        tooltip: {
          enabled: false,
          external: externalTooltip
        }
      },
      scales: {
        x: {
          ticks: {
            color: '#383874',
            font: { size: 10 * uiScale() },
            // Fewer ticks on narrow viewports: 10 labels across a ~350px-wide
            // mobile plot forces a steep rotation, and the resulting label
            // height ate into the LOG toggle's fixed bottom-left position
            // (they sit only a few px apart — see .chart-log-toggle CSS).
            maxTicksLimit: window.innerWidth <= 600 ? 6 : 10,
            padding: customStripPadding(),   // room for a code strategy's strip (drawCustomStrip)
            // Year and month; a window under about a year (a zoom, or a short
            // Entry → Exit) gets whole dates, since its weekly ticks would
            // repeat months.
            callback: function(val) {
              const d = this.getLabelForValue(val);
              if (!d) return '';
              const days = (Date.parse(this.getLabelForValue(this.max)) - Date.parse(this.getLabelForValue(this.min))) / 86400000;
              return days < 400 ? d : d.substring(0, 7);
            }
          },
          grid: { color: "rgba(197,193,236,0.3)" }, border: { color: "#c5c1ec" }
        },
        y: {
          type: logScale ? 'logarithmic' : 'linear',
          beginAtZero: !logScale,
          min: logScale ? undefined : 0, // linear anchored at 0; log auto-scales
          ticks: {
            color: '#383874',
            font: { family: 'JetBrains Mono', size: 10 * uiScale() },
            // Four gridlines is enough to read a level off; eleven turned the
            // axis into a ruler competing with the lines it's measuring.
            maxTicksLimit: Y_TICKS,
            callback: v => fmtAxis(v)
          },
          // On log scale, Chart.js generates a tick at every 1..9 × 10^n which
          // is way too dense. Keep only "nice" ticks (1, 2, 5 × 10^n) so the
          // axis stays readable. The signed log axis makes its own.
          afterBuildTicks: (scale) => {
            if (scale.type !== 'logarithmic') return;
            scale.ticks = scale.ticks.filter(t => {
              const v = t.value;
              if (v <= 0) return false;
              const exp = Math.floor(Math.log10(v));
              const m = v / Math.pow(10, exp);
              return Math.abs(m - 1) < 0.05 || Math.abs(m - 2) < 0.05 || Math.abs(m - 5) < 0.05;
            });
            // maxTicksLimit is applied while ticks are GENERATED, so the filter
            // above can still leave more than Y_TICKS on a log axis. Thin what
            // survives, evenly, always keeping the first and last.
            if (scale.ticks.length > Y_TICKS) {
              const src = scale.ticks, out = [];
              for (let k = 0; k < Y_TICKS; k++) {
                out.push(src[Math.round(k * (src.length - 1) / (Y_TICKS - 1))]);
              }
              scale.ticks = out.filter((t, k, a) => a.indexOf(t) === k);
            }
          },
          grid: { color: "rgba(197,193,236,0.3)" }, border: { color: "#c5c1ec" }
        }
      }
    }
  });
  // See the matching assignment in the `if (chart)` branch above — this is
  // the first-creation half of the same stash.
  chart._displayGrain = displayGrain;
  chart._isLatestDaySelected = isLatestDaySelected;
  chart._prevTradingDayDate = prevTradingDayDate;
  chart._periodDates = [entryDateForSim, exitDateForSim];
  // First successful chart creation — the loading overlay (index.html) has
  // done its job. This branch only runs once per page load (subsequent
  // render() calls take the `if (chart)` update path above), so no separate
  // "have we hidden it yet" flag is needed.
  document.getElementById('chart-loading')?.setAttribute('hidden', '');
  if (typeof appendConfigDatasets === 'function') appendConfigDatasets(chart, cfgCtx);
  if (typeof applyBaseColorOverrides === 'function') applyBaseColorOverrides(chart);
  if (typeof applyNineSigFamily === 'function') applyNineSigFamily(chart);
  applyInflationToChart(chart); // deflate all lines to real $ when the toggle is on
  clampChartMin(chart);
  renderChartZoomUi();
  chart.update('none');
  // SMA action-marker hover (chart is created exactly once, so attach here).
  chart.canvas.addEventListener('mousemove', handleSmaMarkerHover);
  chart.canvas.addEventListener('mouseleave', () => {
    const tt = document.getElementById('marker-tooltip');
    if (tt) tt.style.display = 'none';
    if (_smaHoverKey !== null) { _smaHoverKey = null; if (chart.draw) chart.draw(); }
  });

  // Drag-to-select a range on the chart: click-drag the plot area to shade a
  // range and show each visible legend-chip line's % change over exactly
  // that window (buildLegendChipsHtml's rangeOverride). Mouse/desktop only —
  // see the isTouchChart comment above for why touch isn't wired up here.
  // mousedown is canvas-scoped (only a press that actually starts inside the
  // chart begins a selection); mousemove/mouseup are document-scoped, the
  // same pattern this file already uses for panel-control dragging
  // (_onPanelControlDragStart/End) — a drag should keep tracking even if the
  // pointer leaves the canvas mid-gesture, and definitely finish on mouseup
  // wherever that lands.
  chart.canvas.addEventListener('mousedown', (e) => {
    // With ⌘/Ctrl held the drag pans a zoom instead (the handlers below).
    if (isTouchChart || !chart.chartArea || modKeyHeld(e)) return;
    const rect = chart.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const area = chart.chartArea;
    if (mx < area.left || mx > area.right || my < area.top || my > area.bottom) return;
    rangeSelectDragging = true;
    rangeSelectStart = chartIndexForPixel(chart, mx);
    rangeSelectEnd = rangeSelectStart;
  });
  const updateRangeSelectionLive = () => {
    if (rangeSelectRAF) return;
    rangeSelectRAF = requestAnimationFrame(() => {
      rangeSelectRAF = null;
      if (!hasRangeSelection()) return;
      window._rangeChangeByIdx = computeRangeChangeByIdx(chart,
        Math.min(rangeSelectStart, rangeSelectEnd), Math.max(rangeSelectStart, rangeSelectEnd));
      renderChartLegend();
      chart.update('none');
    });
  };
  document.addEventListener('mousemove', (e) => {
    if (!rangeSelectDragging || !chart.chartArea) return;
    const rect = chart.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const area = chart.chartArea;
    const clampedX = Math.max(area.left, Math.min(area.right, mx));
    // Whether this counts as "a real drag" at mouseup is judged by comparing
    // the RESOLVED indices (below), not by tracking raw pixel movement here —
    // robust regardless of how few/coalesced the intermediate mousemove
    // events turn out to be (a fast real drag, or a testing tool that
    // synthesizes sparse move events, both still land on the right label).
    rangeSelectEnd = chartIndexForPixel(chart, clampedX);
    updateRangeSelectionLive();
  });
  // Releasing the mouse normally clears the selection — the readout is a
  // live-while-dragging preview, not something you have to dismiss. Holding
  // Shift at release keeps it pinned instead (e.g. to read the numbers at
  // leisure or grab a screenshot) — dismissed later via Escape, a click
  // outside the chart, or starting a fresh drag.
  document.addEventListener('mouseup', (e) => {
    if (!rangeSelectDragging) return;
    rangeSelectDragging = false;
    if (rangeSelectStart === rangeSelectEnd) {
      // Resolved to the same label as the start — a plain click or a
      // sub-pixel nudge, not a real drag. Clears instead of leaving a
      // zero-width selection pinned.
      clearRangeSelection();
      return;
    }
    if (e.shiftKey) {
      // Recompute once more so the pinned selection definitely reflects the
      // final mouse position even if the last rAF-throttled update was
      // still pending.
      window._rangeChangeByIdx = computeRangeChangeByIdx(chart,
        Math.min(rangeSelectStart, rangeSelectEnd), Math.max(rangeSelectStart, rangeSelectEnd));
      renderChartLegend();
      chart.update('none');
      return;
    }
    clearRangeSelection();
  });
  // Escape dismisses a pinned selection (shift-drag) or cancels an
  // in-progress one (released some other way, or the user wants out before
  // letting go).
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (hasRangeSelection() || rangeSelectDragging)) clearRangeSelection();
  });
  // A click entirely outside the chart also dismisses a pinned selection —
  // same outside-tap-dismiss idea as the custom tooltip's own dismissal.
  // The Share buttons are exempt: sharing a pinned range is the main reason
  // to pin one (shareConfig() carries it as rf/rt), so the click that shares
  // it must not simultaneously dismiss it.
  document.addEventListener('click', (e) => {
    if (!hasRangeSelection()) return;
    if (e.target && e.target.closest && (e.target.closest('#mainChart') || e.target.closest('#chart-zoom-ui') || e.target.closest('#share-btn') || e.target.closest('#analytics-share'))) return;
    clearRangeSelection();
  });

  // Zoom and pan move Entry and Exit (setPeriodFromZoom). ⌘/Ctrl + wheel over
  // the chart scales the period by 2^(-deltaY × wheelK) around the date under
  // the cursor, never under minSpanMs or past zoomBounds; within
  // rightAnchorPx of the plot's right edge the pivot is that edge, so zooming
  // near the latest value keeps Exit in place. passive: false so the page
  // neither scrolls nor zooms itself. A pinned range is dismissed: its dates
  // belong to the period being left.
  chart.canvas.addEventListener('wheel', (e) => {
    if (!modKeyHeld(e) || !chart.chartArea) return;
    e.preventDefault();
    const { T0, T1 } = zoomBounds(), full = T1 - T0;
    const cur = currentZoomWindow(), span = cur.t1 - cur.t0;
    const scale = Math.pow(2, -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : CHART_ZOOM.wheelK));
    const next = Math.max(Math.min(CHART_ZOOM.minSpanMs, full), Math.min(full, span / scale));
    if (next === span) return;
    clearRangeSelection();
    const area = chart.chartArea, x = e.clientX - chart.canvas.getBoundingClientRect().left;
    const nearRight = area.right - x <= Math.min(CHART_ZOOM.rightAnchorPx, (area.right - area.left) / 2);
    // Where the cursor sits along the period; near the right edge, the edge.
    const frac = nearRight ? 1 : Math.max(0, Math.min(1, (x - area.left) / (area.right - area.left)));
    const pivot = cur.t0 + frac * span;
    let n0 = pivot - frac * next, n1 = pivot + (1 - frac) * next;
    if (n0 < T0) { n0 = T0; n1 = T0 + next; }
    if (n1 > T1) { n1 = T1; n0 = T1 - next; }
    zoomGestureStep();
    setPeriodFromZoom(n0, n1);
  }, { passive: false });
  // ⌘/Ctrl + drag slides the period, following the cursor pixel for pixel and
  // stopping at either end of zoomBounds (the whole history has nowhere to go).
  chart.canvas.addEventListener('mousedown', (e) => {
    if (!modKeyHeld(e) || !chart.chartArea) return;
    const { T0, T1 } = zoomBounds(), cur = currentZoomWindow(), area = chart.chartArea;
    if (cur.t1 - cur.t0 >= T1 - T0) return;
    e.preventDefault();
    clearRangeSelection();
    _chartPan = { clientX: e.clientX, t0: cur.t0, t1: cur.t1, msPerPx: (cur.t1 - cur.t0) / (area.right - area.left) };
    _zoomGesture = true;
    document.body.classList.add('chart-panning');
    document.getElementById('custom-tooltip').style.display = 'none';
  });
  document.addEventListener('mousemove', (e) => {
    if (!_chartPan) return;
    const { T0, T1 } = zoomBounds();
    const shift = Math.max(T0 - _chartPan.t0, Math.min(T1 - _chartPan.t1, (_chartPan.clientX - e.clientX) * _chartPan.msPerPx));
    setPeriodFromZoom(_chartPan.t0 + shift, _chartPan.t1 + shift);
  });
  document.addEventListener('mouseup', () => {
    if (!_chartPan) return;
    _chartPan = null;
    document.body.classList.remove('chart-panning');
    endZoomGesture();
  });
  chart.canvas.addEventListener('dblclick', resetChartZoom);
  // By finger: two fingers on the chart zoom and slide the period, as ⌘/Ctrl +
  // wheel and ⌘/Ctrl + drag do for a mouse (the user, 24 November 2026: a
  // pinch on the chart zoomed the whole screen). The period scales with the
  // fingers' distance, and the date that was under their midpoint stays under
  // it, so the same two fingers also slide the period. One finger keeps its
  // jobs: across the chart it reads values, up or down it scrolls the page
  // (touch-action: pan-y on the canvas, styles.css, which is also what keeps
  // the browser's own pinch zoom off the chart).
  const fingers = new Map();   // pointerId → where that finger is
  const fingersNow = () => { const [a, b] = [...fingers.values()]; return { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, midX: (a.x + b.x) / 2 }; };
  // How far along the plot, 0 at its left edge to 1 at its right, a screen x is.
  const alongPlot = (clientX) => { const area = chart.chartArea; return (clientX - chart.canvas.getBoundingClientRect().left - area.left) / (area.right - area.left); };
  chart.canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !chart.chartArea) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size !== 2) return;
    const cur = currentZoomWindow(), now = fingersNow();
    _chartPinch = { t0: cur.t0, t1: cur.t1, dist: now.dist, pivot: cur.t0 + alongPlot(now.midX) * (cur.t1 - cur.t0) };
    _zoomGesture = true;
    clearRangeSelection();
    // The first finger put up that day's values, which stay until closed on a touch screen.
    dismissChartTooltip();
  });
  chart.canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!_chartPinch || fingers.size !== 2) return;
    const { T0, T1 } = zoomBounds(), full = T1 - T0, now = fingersNow();
    const next = Math.max(Math.min(CHART_ZOOM.minSpanMs, full), Math.min(full, (_chartPinch.t1 - _chartPinch.t0) * _chartPinch.dist / now.dist));
    let n0 = _chartPinch.pivot - alongPlot(now.midX) * next, n1 = n0 + next;
    if (n0 < T0) { n0 = T0; n1 = T0 + next; }
    if (n1 > T1) { n1 = T1; n0 = T1 - next; }
    setPeriodFromZoom(n0, n1);
  });
  // A finger lifted, or taken by the page's scroll: with fewer than two the pinch is over.
  const fingerGone = (e) => {
    if (!fingers.delete(e.pointerId) || !_chartPinch) return;
    _chartPinch = null;
    // Nor do the fingers leave a day picked: the redraw would put its values back up.
    chart.tooltip.setActiveElements([], { x: 0, y: 0 });
    endZoomGesture();
  };
  chart.canvas.addEventListener('pointerup', fingerGone);
  chart.canvas.addEventListener('pointercancel', fingerGone);
  const zoomReset = document.getElementById('chart-zoom-reset');
  zoomReset.title = `Go back to the Entry and Exit from before the zoom. ${MOD_KEY} + scroll to zoom, ${MOD_KEY} + drag to pan.`;
  zoomReset.addEventListener('click', resetChartZoom);
  document.getElementById('chart-zoom-latest').addEventListener('click', zoomToLatest);
  document.getElementById('chart-zoom-in').addEventListener('click', () => zoomFromEnd(0.5));
  document.getElementById('chart-zoom-out').addEventListener('click', () => zoomFromEnd(2));

  // Reverse link: hovering a transaction-log row highlights that trade's action
  // point on the chart. Rows carry data-mkey = their smaLog index, which is the
  // marker's key, so we just set _smaHoverKey and redraw. Delegated on the
  // (static) panel body so it survives the table being re-rendered.
  const panelBody = document.getElementById('strategy-panel-body');
  if (panelBody) {
    const setRowHover = (key) => {
      if (_smaHoverKey === key) return;
      _smaHoverKey = key;
      // Redraw first so the marker plugin rebuilds _smaMarkers with fresh screen
      // positions, then show that marker's tooltip (or hide it on row-leave / a
      // marker that isn't currently on-screen).
      if (chart && chart.draw) chart.draw();
      if (key == null) { hideSmaMarkerTooltip(); return; }
      const m = _smaMarkers.find(mk => mk.key === key);
      if (m) showSmaMarkerTooltip(m);
      else hideSmaMarkerTooltip();
    };
    panelBody.addEventListener('mouseover', (ev) => {
      const row = ev.target.closest('tr[data-mkey]');
      if (row) setRowHover(row.getAttribute('data-mkey'));
    });
    panelBody.addEventListener('mouseout', (ev) => {
      const row = ev.target.closest('tr[data-mkey]');
      // Ignore moves between cells of the same row; only clear on actually leaving.
      if (row && !(ev.relatedTarget && row.contains(ev.relatedTarget))) setRowHover(null);
    });
  }
  } // end else (first render)

  // Stash latest data for the side-panel log tables. Normally this is the
  // canonical base simulation; but when a saved strategy is open for editing the
  // panel describes THAT strategy, so swap in its (separately computed) sim.
  _logData = { log, bhPoints, qqqPoints, spyPoints, qldPoints, ssoPoints, spxlPoints, sqqqPoints, gldPoints, soxlPoints, soxxPoints, soxsPoints, psqPoints, qidPoints, brkbPoints, smaLog, smaControls: smaDdControls };
  if (window._editingConfigId && window._editingConfigSim) {
    const cs = window._editingConfigSim;
    _logData = {
      log:        cs.log        || log,
      bhPoints:   cs.bhPoints   || bhPoints,
      qqqPoints:  cs.qqqPoints  || qqqPoints,
      spyPoints:  cs.spyPoints  || spyPoints,
      qldPoints:  cs.qldPoints  || qldPoints,
      ssoPoints:  cs.ssoPoints  || ssoPoints,
      spxlPoints: cs.spxlPoints || spxlPoints,
      sqqqPoints: cs.sqqqPoints || sqqqPoints,
      gldPoints:  cs.gldPoints  || gldPoints,
      soxlPoints: cs.soxlPoints || soxlPoints,
      soxxPoints: cs.soxxPoints || soxxPoints,
      soxsPoints: cs.soxsPoints || soxsPoints,
      psqPoints:  cs.psqPoints  || psqPoints,
      qidPoints:  cs.qidPoints  || qidPoints,
      brkbPoints: cs.brkbPoints || brkbPoints,
      smaLog:    cs.smaLog     || smaLog,
      smaControls: cs.ddControls || smaDdControls,
    };
  }
  // The marker plugin reads _logData.smaLog, which is only finalized here —
  // after the chart's update/draw above ran with the PREVIOUS render's data.
  // Repaint once so the markers reflect this render's events (no one-frame lag).
  if (chart && chart.draw) chart.draw();

  // Base line is drawn — put the user's in-progress edits back on the controls
  // before the sidebar/legends rebuild from them (so the panel shows the edits,
  // not the canonical values we briefly swapped in for the base simulation).
  if (typeof restoreBaseAfterEditing === 'function') restoreBaseAfterEditing();
  // disp-rate is computed early (during the brief base-sim freeze it can read the
  // canonical rate); re-sync it to the slider's restored value so the Invested
  // panel's % label always matches its slider — even while editing that config.
  const _drEl = document.getElementById('disp-rate');
  if (_drEl) { const _rr = sliderToRate(+document.getElementById('slider-rate').value); _drEl.textContent = _rr.toFixed(1) + '%'; }

  // Compact legend chips (eye + name + CAGR) above the chart. Also re-renders
  // the open side panel if any (so its log table stays in sync with sliders).
  refreshAllLegends();

  if (typeof refreshAnalytics === 'function') refreshAnalytics();
  if (typeof refreshYearsHeld === 'function') refreshYearsHeld();

  fitChartHeight();
}

