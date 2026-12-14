// Analytics dashboard. First chart is a (period × ending year) heatmap of a
// chosen strategy's final value. Coloring is derived from the cell value's
// ratio to the "invested-compounded" baseline — i.e., what the same money
// would have grown to if just left in cash earning the configured rate.
//   derived = cellValue / investedCompounded     (≥ 1 = beat cash, < 1 = lost)
// Globally (across all cells, all columns) we find max(log(derived)) and
// min(log(derived)). Each cell's intensity sits on a diverging scale:
//   derived = 1   → 0.5 (neutral slate, break-even)
//   derived ↑     → toward 1   (green, beat baseline)
//   derived ↓     → toward 0   (red, lost vs baseline)
// Because the divider is the *same* number that already appears on the main
// chart's "Invested Compounded" line, cells are directly comparable across
// columns of very different absolute scale.

// Heatmap period columns: full data range. With 1953→present data this
// is ~88 columns and naturally grows by 1 each year. The per-row sim
// optimization keeps build time linear in years, so even at the maximum
// triangular cell count (~years²/2) the build stays fast.

// === STRATEGY_REGISTRY ====================================================
// Single source of truth for everything strategy-shaped: label, where its
// per-quarter array lives in a `simulate()` result, how to project a scalar
// value out of one of those records, whether it skips the entry quarter
// (BH variants do — they start at qi=1), and the earliest quarterly index
// for which it has usable data (used to clamp the date-range slider and the
// heatmap when a limited-history strategy is active).
//
// Adding a new strategy is one row here + the simulate logic. No more
// editing six parallel switch statements.
//
// Notes on the points shape per strategy:
//   '9sig'      → sim.log[i].total           (also adopts log's other fields)
//   'bh-*'      → sim.{bh,qqq,spy,qld,sso,spxl}Points[i].value, skips entry quarter
//   'sma'       → sim.smaPoints[i].value, includes entry, has .state
// Map a side-panel underlying selector to its earliest valid quarterly
// index. TQQQ is synthesized to the 1953 data start so the floor is always 0.
function _earliestQIdxForUnderlyingSelect(_selectId) {
  return 0;
}

const STRATEGY_REGISTRY = {
  '9sig':    { label: '9sig', pointsKey: 'log',                valueOf: (p) => p.total, prependStart: false,
               labelFn: () => ((typeof nineSigName === 'function') ? nineSigName() : '9sig'),
               earliestQIdxFn: () => _earliestQIdxForUnderlyingSelect('select-9sig-underlying') },
  'bh-tqqq': { label: 'B&H TQQQ', pointsKey: 'bhPoints',       valueOf: (p) => p.value, prependStart: true  },
  'bh-qqq':  { label: 'B&H QQQ',  pointsKey: 'qqqPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-spy':  { label: 'B&H SPY',  pointsKey: 'spyPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-qld':  { label: 'B&H QLD',  pointsKey: 'qldPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-sso':  { label: 'B&H SSO',  pointsKey: 'ssoPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-spxl': { label: 'B&H SPXL', pointsKey: 'spxlPoints',     valueOf: (p) => p.value, prependStart: true  },
  'bh-sqqq': { label: 'B&H SQQQ', pointsKey: 'sqqqPoints',     valueOf: (p) => p.value, prependStart: true  },
  'bh-gld':  { label: 'B&H GLD',  pointsKey: 'gldPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-soxl': { label: 'B&H SOXL', pointsKey: 'soxlPoints',     valueOf: (p) => p.value, prependStart: true  },
  'bh-soxx': { label: 'B&H SOXX', pointsKey: 'soxxPoints',     valueOf: (p) => p.value, prependStart: true  },
  'bh-soxs': { label: 'B&H SOXS', pointsKey: 'soxsPoints',     valueOf: (p) => p.value, prependStart: true  },
  'bh-psq':  { label: 'B&H PSQ',  pointsKey: 'psqPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-qid':  { label: 'B&H QID',  pointsKey: 'qidPoints',      valueOf: (p) => p.value, prependStart: true  },
  'bh-brkb': { label: 'B&H BRKB', pointsKey: 'brkbPoints',     valueOf: (p) => p.value, prependStart: true  },
  'sma':     { label: 'SMA', pointsKey: 'smaPoints',           valueOf: (p) => p.value, prependStart: false,
               // SMA depends on the current asset+window — earliest valid
               // quarter is when the SMA series first becomes non-null.
               earliestQIdxFn: () => {
                 let minQ = 0;
                 if (typeof smaAtMonthlyByKey !== 'undefined' && smaAtMonthlyByKey
                     && typeof monthlyData !== 'undefined' && monthlyData
                     && typeof quarterlyData !== 'undefined' && quarterlyData) {
                   const a = (document.getElementById('select-sma-asset')  || {}).value || 'qqq';
                   const w = +((document.getElementById('select-sma-window') || {}).value) || 200;
                   const series = smaAtMonthlyByKey[a + '_' + w];
                   if (series) {
                     let firstM = -1;
                     for (let i = 0; i < series.length; i++) if (series[i] != null) { firstM = i; break; }
                     if (firstM >= 0) {
                       const date = monthlyData[firstM][0];
                       for (let q = 0; q < quarterlyData.length; q++) if (quarterlyData[q][0] >= date) { minQ = q; break; }
                     }
                   }
                 }
                 return minQ;
               } },
};

// Earliest quarterly index where each strategy has usable history. Computed
// once after quarterlyData loads (called from init). Strategies without a
// `firstNonZeroCol` start at index 0.
let earliestQIdxByStrategy = {};

function recomputeEarliestQIdx() {
  earliestQIdxByStrategy = {};
  if (typeof quarterlyData === 'undefined' || !quarterlyData) return;
  for (const [key, spec] of Object.entries(STRATEGY_REGISTRY)) {
    if (spec.firstNonZeroCol == null) {
      earliestQIdxByStrategy[key] = 0;
      continue;
    }
    let idx = 0;
    for (let i = 0; i < quarterlyData.length; i++) {
      if ((quarterlyData[i][spec.firstNonZeroCol] || 0) > 0) { idx = i; break; }
    }
    earliestQIdxByStrategy[key] = idx;
  }
}

// Resolve a strategy's earliest valid quarterly index. Strategies whose
// earliest changes with current UI state (e.g. SMA with its asset+window
// selectors) provide an `earliestQIdxFn`; static ones use the precomputed
// `earliestQIdxByStrategy` map.
function earliestQIdxOf(key) {
  const spec = STRATEGY_REGISTRY[key];
  if (!spec) return 0;
  if (typeof spec.earliestQIdxFn === 'function') return spec.earliestQIdxFn();
  return earliestQIdxByStrategy[key] || 0;
}

// Lowest entry index allowed given which strategy datasets are currently
// visible on the main chart. Used to clamp the date-range slider so the
// chart doesn't show "all zeros until the first available quarter" for any
// limited-history series.
//
// `extraKeys` lets the heatmap pass in its currently-selected strategy and
// baseline without those needing to be visible on the chart.
function effectiveEntryMinQIdx(extraKeys) {
  let min = 0;
  if (typeof chart !== 'undefined' && chart) {
    for (const [keyStr, idx] of Object.entries(STRATEGY_KEY_TO_DATASET_IDX)) {
      if (!chart.isDatasetVisible(idx)) continue;
      const e = earliestQIdxOf(keyStr);
      if (e > min) min = e;
    }
  }
  if (Array.isArray(extraKeys)) {
    for (const k of extraKeys) {
      const e = earliestQIdxOf(k);
      if (e > min) min = e;
    }
  }
  return min;
}

// Map analytics-strategy keys back to chart dataset indices (used by the
// data-range clamping logic in chart.js).
const STRATEGY_KEY_TO_DATASET_IDX = {
  '9sig':    0,
  'bh-tqqq': 2,
  'bh-qqq':  3,
  'bh-spy':  4,
  'sma':     8,
  'bh-qld':  9,
  'bh-sso':  10,
  'bh-spxl': 11, // envelope shifts start at 12
};

// Reverse map. Cheap to build at module load.
const DATASET_IDX_TO_STRATEGY_KEY = Object.fromEntries(
  Object.entries(STRATEGY_KEY_TO_DATASET_IDX).map(([k, v]) => [v, k])
);

// Backwards-compat label map. Existing callers refer to STRATEGY_LABELS;
// it's a Proxy so reads always re-run the registry's labelFn (if any),
// which lets dynamic names like "15sig" stay live as the user toggles.
const STRATEGY_LABELS = new Proxy({}, {
  get(_, k) {
    const s = STRATEGY_REGISTRY[k];
    if (!s) return undefined;
    return (typeof s.labelFn === 'function') ? s.labelFn() : s.label;
  },
});

// Update static "9sig" labels in the analytics modal (buttons + dropdown
// option). The metric pill row already re-reads on every render, so this
// only handles the strategy/baseline pickers whose textContent lives in
// raw HTML. Safe to call any time; no-op if elements aren't mounted yet.
function refresh9sigDisplayLabels() {
  const nm = ((typeof nineSigName === 'function') ? nineSigName() : '9sig');
  const btn = document.querySelector('#analytics-strategy-options button[data-strat="9sig"]');
  if (btn) btn.textContent = nm;
  const opt = document.querySelector('#analytics-baseline option[value="9sig"]');
  if (opt) opt.textContent = nm;
}

let analyticsStrategy = '9sig';
let analyticsBaseline = 'compounded';
let analyticsCustomTarget = 1000000; // default $1M when "Custom Target ($)" is selected
let analyticsCustomGrowthPct = 20;   // default 20%/yr when "Custom Growth (%)" is selected
let analyticsYearMin = null;         // null = uncapped low end (earliest data year); else earliest start year to draw as a row
let analyticsYearMax = null;         // null = uncapped high end (latest data year); else latest start year to draw as a row
let analyticsBuildEpoch = 0;
let analyticsRefreshTimer = null;

// Full (minYear, maxYear) span covered by the loaded data — the heatmap's
// natural row range before the user's start-year filter is applied. Shared by
// buildHeatmap() (to know the uncapped range) and refreshAnalyticsPickers()
// (to bound the year-range slider).
function _analyticsYearSpan() {
  if (typeof quarterlyData === 'undefined' || !quarterlyData || !quarterlyData.length) return null;
  let minYear = Infinity, maxYear = -Infinity;
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (y < minYear) minYear = y;
    if (y > maxYear) maxYear = y;
  }
  return { minYear, maxYear, span: maxYear - minYear };
}

// Position/size the highlighted span between the two year-range handles.
// Native <input type=range> has no selected-range styling of its own, so this
// is a plain absolutely-positioned bar driven off the same min/max the thumbs
// already show — kept in a helper since both the picker refresh and the drag
// handler need to repaint it.
function _updateYearRangeFill(minInput, maxInput, fill) {
  const trackMin = +minInput.min, trackMax = +minInput.max;
  const span = trackMax - trackMin;
  if (!(span > 0)) { fill.style.left = '0%'; fill.style.width = '0%'; return; }
  const loPct = (+minInput.value - trackMin) / span * 100;
  const hiPct = (+maxInput.value - trackMin) / span * 100;
  fill.style.left = loPct + '%';
  fill.style.width = (hiPct - loPct) + '%';
}

// A start-year dual slider: two overlapping range inputs (.period-dual-range in
// styles.css), the bar between their thumbs and a "lo–hi" label, found by id
// prefix — the heatmap's ('analytics') and the years-held window's
// ('years-held'). A bound is null while its thumb rests on the data's own end,
// so an open-ended range keeps following the data as years are added.
function yearRangeControl(prefix) {
  const minInput = document.getElementById(prefix + '-year-min-input');
  const maxInput = document.getElementById(prefix + '-year-max-input');
  const paint = () => {
    document.getElementById(prefix + '-year-range-display').textContent = minInput.value + '–' + maxInput.value;
    _updateYearRangeFill(minInput, maxInput, document.getElementById(prefix + '-year-range-fill'));
  };
  return {
    // Put the thumbs at (yearMin, yearMax), each pulled inside the data's
    // years. Returns the pair as it now stands.
    show(yearMin, yearMax) {
      const span = _analyticsYearSpan();
      if (!span || span.span < 1) return { yearMin, yearMax };
      if (yearMin != null && yearMin < span.minYear) yearMin = span.minYear;
      if (yearMax != null && yearMax > span.maxYear) yearMax = span.maxYear;
      minInput.min = maxInput.min = String(span.minYear);
      minInput.max = maxInput.max = String(span.maxYear);
      minInput.value = String(yearMin != null ? yearMin : span.minYear);
      maxInput.value = String(yearMax != null ? yearMax : span.maxYear);
      paint();
      return { yearMin, yearMax };
    },
    // After a thumb moved: the other one is pushed along rather than crossed,
    // so the range never inverts. Returns the new pair.
    read(movedMin) {
      let lo = parseInt(minInput.value, 10), hi = parseInt(maxInput.value, 10);
      if (movedMin && lo > hi) { hi = lo; maxInput.value = String(hi); }
      if (!movedMin && hi < lo) { lo = hi; minInput.value = String(lo); }
      paint();
      const span = _analyticsYearSpan();
      return { yearMin: (span && lo <= span.minYear) ? null : lo, yearMax: (span && hi >= span.maxYear) ? null : hi };
    },
  };
}

// Show/hide the ", for start years <min>–<max>" sentence chunk. Hidden in
// Custom Growth (% per year) mode: the spiral draws no start-year rows and
// the percent slider takes the sentence space instead.
function _setYearRangeVisible(visible) {
  for (const id of ['analytics-year-range-label', 'analytics-year-range', 'analytics-year-range-display']) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (visible) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
  }
}

const BASELINE_LABELS = {
  'compounded':  'Compounded Cash',
  'bh-spy':      'B&H SPY',
  'bh-qqq':      'B&H QQQ',
  '9sig':        '9sig',
  'bh-tqqq':     'B&H TQQQ',
  'custom':      'Custom Target',
  'custom-pct':  'Custom Growth % per year',
};

// Parse user-entered amounts like "$1M", "1m", "100k", "$1,000,000", "10000".
function parseAmount(str) {
  if (typeof str !== 'string') return NaN;
  const cleaned = str.replace(/[$,\s]/g, '').trim();
  if (!cleaned) return NaN;
  const m = cleaned.match(/^([\d.]+)\s*([kKmMbB])?$/);
  if (!m) return NaN;
  const mult = m[2] ? { k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()] : 1;
  return parseFloat(m[1]) * mult;
}

// === Saved-strategy keys in the heatmap ===================================
// Built-in strategies use plain keys ('9sig', 'bh-tqqq', 'sma', 'compounded',
// 'custom', 'custom-pct'). Saved/custom strategies (from saved-configs.js) are
// addressed by 'cfg:<id>'. Both the left strategy picker and the right baseline
// picker accept either kind; the grid runs each strategy with ITS OWN settings
// (saved params for saved strategies, live sidebar values for built-ins).
const CFG_KEY_PREFIX = 'cfg:';
function isCfgKey(k) { return typeof k === 'string' && k.indexOf(CFG_KEY_PREFIX) === 0; }
function cfgFromKey(k) {
  if (!isCfgKey(k) || typeof getSavedConfigs !== 'function') return null;
  const id = k.slice(CFG_KEY_PREFIX.length);
  return getSavedConfigs().find(c => c.id === id) || null;
}
// Human label for any heatmap key (built-in, baseline, or saved config).
function analyticsKeyLabel(key) {
  if (key === 'compounded') return 'Compounded Cash';
  if (key === 'custom')     return 'Custom Target';
  if (key === 'custom-pct') return 'Custom Growth % per year';
  if (isCfgKey(key)) { const c = cfgFromKey(key); return c ? c.name : 'Saved'; }
  return STRATEGY_LABELS[key] || key || 'Adaptive';
}
function escA(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Built-in strategies offered in the heatmap dropdowns. Returns [value, label]
// pairs. Mirrors the four default main-chart chips: 9sig, the active B&H
// (whatever ticker the user picked), and SMA — plus Compounded Cash (added
// separately in the baseline dropdown's "Baseline" group). Saved configs go
// in their own group via refreshAnalyticsPickers().
function _visibleBuiltinStrategies() {
  refresh9sigDisplayLabels();
  const bhUL = ((document.getElementById('select-bh-underlying') || {}).value || 'tqqq').toLowerCase();
  return [
    ['9sig',        analyticsKeyLabel('9sig')],
    ['bh-' + bhUL,  'B&H ' + bhUL.toUpperCase()],
    ['sma',         'SMA'],
  ];
}

// Populate the two sentence dropdowns: "Visualize <strategy> in heatmap, colored
// by it vs performance of <comparison>." Both list the built-in strategies
// currently visible on the main chart plus every saved strategy; the comparison
// additionally offers Compounded Cash and the Custom Target / Growth baselines.
// Called when the analytics modal opens. Falls back to a sensible default when a
// previously-selected option no longer exists.
function refreshAnalyticsPickers() {
  const configs = (typeof getSavedConfigs === 'function') ? getSavedConfigs() : [];
  const visibleBuiltins = _visibleBuiltinStrategies();
  const mkOpt = (val, label, selectedVal) => `<option value="${escA(val)}"${val === selectedVal ? ' selected' : ''}>${escA(label)}</option>`;
  // The B&H "Buys" pill can point a picker at any 'bh-*' variant, not just the
  // sidebar's ticker — include the selected variant so the picker still shows it.
  const isBhKey = (k) => typeof k === 'string' && k.indexOf('bh-') === 0 && !!STRATEGY_REGISTRY[k];
  const builtinGroup = (selVal) => {
    const list = visibleBuiltins.slice();
    if (isBhKey(selVal) && !list.some(([k]) => k === selVal)) list.push([selVal, analyticsKeyLabel(selVal)]);
    return `<optgroup label="Strategies">${list.map(([v, l]) => mkOpt(v, l, selVal)).join('')}</optgroup>`;
  };
  const savedGroup = (selVal) => configs.length ? `<optgroup label="Saved">${configs.map(c => mkOpt(CFG_KEY_PREFIX + c.id, c.name, selVal)).join('')}</optgroup>` : '';

  // ----- "Visualize <X>" — the strategy the grid plots -----
  const stratSel = document.getElementById('analytics-strategy');
  if (stratSel) {
    // Resolve the current strategy to something that exists in the list.
    const exists = isCfgKey(analyticsStrategy) ? !!cfgFromKey(analyticsStrategy)
                                               : visibleBuiltins.some(([k]) => k === analyticsStrategy) || isBhKey(analyticsStrategy);
    if (!exists) analyticsStrategy = (visibleBuiltins[0] && visibleBuiltins[0][0]) || (configs[0] ? CFG_KEY_PREFIX + configs[0].id : '9sig');
    stratSel.innerHTML = builtinGroup(analyticsStrategy) + savedGroup(analyticsStrategy);
    stratSel.value = analyticsStrategy;
  }

  // ----- "vs performance of <Y>" — the comparison / colour baseline -----
  const baseSel = document.getElementById('analytics-baseline');
  if (baseSel) {
    if (isCfgKey(analyticsBaseline) && !cfgFromKey(analyticsBaseline)) analyticsBaseline = 'compounded';
    baseSel.innerHTML =
      `<optgroup label="Baseline">${mkOpt('compounded', 'Compounded Cash', analyticsBaseline)}</optgroup>` +
      builtinGroup(analyticsBaseline) +
      savedGroup(analyticsBaseline) +
      `<optgroup label="Custom">${mkOpt('custom', 'Custom Target ($)', analyticsBaseline)}${mkOpt('custom-pct', 'Custom Growth (% per year)', analyticsBaseline)}</optgroup>`;
    baseSel.value = analyticsBaseline;
  }

  // ----- ", for start years <min>–<max>" — filters which start-year rows the grid draws -----
  ({ yearMin: analyticsYearMin, yearMax: analyticsYearMax } = yearRangeControl('analytics').show(analyticsYearMin, analyticsYearMax));
  _setYearRangeVisible(analyticsBaseline !== 'custom-pct');
}

// Default the two pickers to whatever is actually on the main chart right
// now — the best- (top) and worst- (bottom) performing VISIBLE lines by
// final value — instead of a fixed '9sig' vs Compounded Cash that has
// nothing to do with what the user is currently looking at. Called every
// time the modal opens (see toggleAnalytics), before refreshAnalyticsPickers
// reads analyticsStrategy/analyticsBaseline to build the dropdowns.
function pickAnalyticsDefaultsFromChart() {
  const picks = analyticsChartPicks(analyticsStrategy);
  if (!picks) return; // nothing visible on the chart — leave the previous selection
  analyticsStrategy = picks.strategy;
  if (picks.baseline) analyticsBaseline = picks.baseline;
}
// The picks themselves: { strategy, baseline } as heatmap keys, or null when
// the chart shows no line. `strategy` stays `currentStrategy` when no visible
// line can be one; `baseline` is undefined when no other line is visible.
function analyticsChartPicks(currentStrategy) {
  if (typeof chart === 'undefined' || !chart || !chart.data) return null;
  const bhUL = ((document.getElementById('select-bh-underlying') || {}).value || 'tqqq').toLowerCase();
  const baseIdx = (typeof BASE_COLOR_DATASET_IDX !== 'undefined') ? BASE_COLOR_DATASET_IDX : {};
  const candidates = [];

  // Built-in strategies, keyed the same way the dropdowns are. Compounded
  // Cash is baseline-only (it's never offered as the "strategy" to visualize
  // — see _visibleBuiltinStrategies), flagged here so it's excluded below.
  const baseEntries = [
    ['9sig', baseIdx['9sig'], false],
    ['bh-' + bhUL, baseIdx['bh'], false],
    ['sma', baseIdx['sma'], false],
    ['compounded', baseIdx['invested'], true],
  ];
  for (const [key, idx, isBaselineOnly] of baseEntries) {
    if (idx == null || !chart.isDatasetVisible(idx)) continue;
    const m = (window._strategyMetrics || {})[idx];
    if (m && Number.isFinite(m.end)) candidates.push({ key, end: m.end, isBaselineOnly });
  }

  // Saved strategies. window._configMetrics is keyed by cfg.id directly (see
  // appendConfigDatasets) — no chart-dataset-index bookkeeping needed here.
  const configs = (typeof getSavedConfigs === 'function') ? getSavedConfigs() : [];
  for (const cfg of configs) {
    if (cfg.hidden) continue;
    const m = (window._configMetrics || {})[cfg.id];
    if (m && Number.isFinite(m.end)) candidates.push({ key: CFG_KEY_PREFIX + cfg.id, end: m.end, isBaselineOnly: false });
  }

  if (!candidates.length) return null;

  const picks = { strategy: currentStrategy, baseline: undefined };
  // Top = the best-performing visible line eligible to BE the strategy.
  const stratCandidates = candidates.filter(c => !c.isBaselineOnly);
  if (stratCandidates.length) {
    picks.strategy = stratCandidates.reduce((a, b) => b.end > a.end ? b : a).key;
  }
  // Bottom = the worst-performing visible line, excluding whatever just got
  // picked as the strategy (comparing a line against itself is meaningless).
  const baseCandidates = candidates.filter(c => c.key !== picks.strategy);
  if (baseCandidates.length) {
    picks.baseline = baseCandidates.reduce((a, b) => b.end < a.end ? b : a).key;
  }
  return picks;
}

// Generic per-strategy accessors driven by STRATEGY_REGISTRY. Each strategy
// declares which key on the simulate() result holds its array and how to
// project a scalar value off a record; these helpers do the rest.
function _strategyArray(sim, key) {
  const spec = STRATEGY_REGISTRY[key];
  return spec && sim ? sim[spec.pointsKey] : null;
}

// Pull a baseline value out of a simulate() result for the chosen divisor.
// 'compounded' is the cash-only baseline plotted as "Invested Compounded";
// 'custom' / 'custom-pct' are special-cased; everything else delegates to
// the strategy registry.
function baselineFinalValue(sim, key) {
  if (key === 'custom')     return analyticsCustomTarget;
  if (key === 'custom-pct') return 0; // handled separately at color time (cell-to-cell comparison)
  if (key === 'compounded' || !STRATEGY_REGISTRY[key]) {
    const a = sim && sim.log;
    return a && a.length ? a[a.length - 1].investedCompounded : 0;
  }
  return strategyFinalValue(sim, key);
}

// Same as baselineFinalValue but reads the value at a specific quarter
// offset within a sim (used by the heatmap's per-row optimization where one
// simulate() covers many cells, each at a different exit quarter).
function baselineValueAtOffset(sim, key, offset) {
  if (key === 'custom')     return analyticsCustomTarget;
  if (key === 'custom-pct') return 0;
  if (key === 'compounded' || !STRATEGY_REGISTRY[key]) {
    const a = sim && sim.log;
    return a && a[offset] ? a[offset].investedCompounded : 0;
  }
  return strategyValueAtOffset(sim, key, offset);
}

// Same as strategyFinalValue but reads the value at a specific quarter
// offset within a sim. Mirrors the per-cell sim's "final" semantics for the
// heatmap's row-shared sim.
function strategyValueAtOffset(sim, strat, offset) {
  const spec = STRATEGY_REGISTRY[strat] || STRATEGY_REGISTRY['9sig'];
  const arr = sim && sim[spec.pointsKey];
  return arr && arr[offset] ? spec.valueOf(arr[offset]) : 0;
}

// For a row-shared sim, return the strategy's full per-quarter value array
// (so we can compute a max-drawdown prefix once and answer every cell's
// drawdown in O(1)).
function strategyValueArray(sim, strat) {
  const spec = STRATEGY_REGISTRY[strat] || STRATEGY_REGISTRY['9sig'];
  const arr = sim && sim[spec.pointsKey];
  return arr ? arr.map(spec.valueOf) : [];
}

// Prefix max-drawdown: out[i] = { pct, peakIdx, troughIdx } observed across
// series[0..i]. Lets the heatmap answer maxDD per cell in O(1) after one
// linear pass over the row's full strategy series. peakIdx/troughIdx point
// back into `series` so the cell tooltip can render the date range.
function computeMaxDDPrefix(series) {
  const out = new Array(series.length);
  let peak = -Infinity, peakIdx = -1, maxDD = 0, bestPeakIdx = -1, bestTroughIdx = -1;
  for (let i = 0; i < series.length; i++) {
    const v = series[i];
    if (Number.isFinite(v)) {
      if (v > peak) { peak = v; peakIdx = i; }
      if (peak > 0) {
        const dd = (peak - v) / peak;
        if (dd > maxDD) { maxDD = dd; bestPeakIdx = peakIdx; bestTroughIdx = i; }
      }
    }
    out[i] = { pct: maxDD, peakIdx: bestPeakIdx, troughIdx: bestTroughIdx };
  }
  return out;
}

// Pull the chosen strategy's final value out of a simulate() result.
function strategyFinalValue(sim, strat) {
  const spec = STRATEGY_REGISTRY[strat] || STRATEGY_REGISTRY['9sig'];
  const arr = sim && sim[spec.pointsKey];
  return arr && arr.length ? spec.valueOf(arr[arr.length - 1]) : 0;
}

// Extract the per-quarter value series of a strategy from a simulate() result.
// Used to compute max drawdown.
function strategySeries(sim, strat) {
  return strategyValueArray(sim, strat);
}

// Max drawdown of a value series: largest peak-to-trough decline expressed as
// a positive fraction (e.g. 0.42 = 42%). Returns 0/null for monotonically
// growing series like the cash-only baseline. When `dates` is provided
// (label-aligned with `series`), also returns peakDate/troughDate so the UI
// can render the "Sep 2012 – Aug 2014" range that bracketed the drawdown.
// With `from` (a date, and `dates`) it is read from the last point at or before that date on: the year so far
// (maxDDSoFarThisYear in js/metrics.js).
function computeMaxDrawdown(series, dates, from) {
  const empty = { pct: 0, peakIdx: -1, troughIdx: -1, peakDate: null, troughDate: null };
  if (!series || series.length < 2) return empty;
  let first = 0;
  if (from && dates) while (first + 1 < series.length && dates[first + 1] <= from) first++;
  let peak = -Infinity, peakIdx = -1, maxDD = 0, bestPeakIdx = -1, bestTroughIdx = -1;
  for (let i = first; i < series.length; i++) {
    const v = series[i];
    if (!Number.isFinite(v)) continue;
    if (v > peak) { peak = v; peakIdx = i; }
    if (peak > 0) {
      const dd = (peak - v) / peak;
      if (dd > maxDD) { maxDD = dd; bestPeakIdx = peakIdx; bestTroughIdx = i; }
    }
  }
  const dateAt = (i) => (dates && i >= 0 && i < dates.length) ? dates[i] : null;
  return {
    pct:        maxDD,
    peakIdx:    bestPeakIdx,
    troughIdx:  bestTroughIdx,
    peakDate:   dateAt(bestPeakIdx),
    troughDate: dateAt(bestTroughIdx),
  };
}

// 3 significant figures, with K/M/B suffix. No currency symbol.
function fmt3sig(n) {
  if (!Number.isFinite(n) || n === 0) return '0';
  let suffix = '', v = n;
  const abs = Math.abs(n);
  if      (abs >= 1e9) { suffix = 'B'; v = n / 1e9; }
  else if (abs >= 1e6) { suffix = 'M'; v = n / 1e6; }
  else if (abs >= 1e3) { suffix = 'K'; v = n / 1e3; }
  const av = Math.abs(v);
  let s;
  if      (av >= 100) s = v.toFixed(0);
  else if (av >= 10)  s = v.toFixed(1);
  else                s = v.toFixed(2);
  return s + suffix;
}

function isAnalyticsOpen() {
  const m = document.getElementById('analytics-modal');
  return m && !m.hasAttribute('hidden');
}

function toggleAnalytics(opts) {
  const modal = document.getElementById('analytics-modal');
  const willOpen = modal.hasAttribute('hidden');
  if (willOpen) {
    modal.removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
    // Skipped when restoring an explicit as/ab selection from a share link
    // (js/init.js passes skipAutoPick: true there) — auto-picking here would
    // immediately overwrite the just-restored analyticsStrategy/Baseline with
    // "best/worst currently-visible chart line," silently discarding what
    // was actually shared before refreshAnalyticsPickers() ever reads it.
    if (!(opts && opts.skipAutoPick)) pickAnalyticsDefaultsFromChart(); // default to whatever's actually on the chart right now
    refreshAnalyticsPickers(); // list built-in + saved strategies in both pickers
    buildHeatmap();
  } else {
    modal.setAttribute('hidden', '');
    document.body.style.overflow = '';
    // Abort any in-progress heatmap build so we don't keep simulating ~3,500
    // cells in the background while the modal isn't even visible.
    analyticsBuildEpoch++;
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isAnalyticsOpen()) toggleAnalytics();
});

// Snapshot the analytics chart (header + full grid) and download as PNG.
async function downloadAnalytics() {
  const stamp = new Date().toISOString().slice(0, 10);
  const baseStr = analyticsBaseline === 'custom'
    ? `custom-${Math.round(analyticsCustomTarget)}`
    : analyticsBaseline;
  return downloadChartImage('analytics-modal', 'analytics-heatmap', `tqqq-analytics-${analyticsStrategy}-vs-${baseStr}-${stamp}.png`);
}

// Snapshot a chart modal — its header and the whole of its chart area
// (`wrapId`), scrolled-out parts included — and download it as `filename`.
// Elements marked data-capture="skip" (controls that only make sense live) are
// left out of the picture.
// Two complications handled:
//  1. The grid lives inside nested flex/scroll containers — every level needs
//     `overflow: visible` and unbounded sizing to expose the full content.
//  2. html2canvas renders native <select> controls inconsistently (text shifts
//     down). We swap each select for a styled <strong> showing the selected
//     option's text just for the duration of the capture, then restore.
async function downloadChartImage(modalId, wrapId, filename) {
  if (typeof html2canvas !== 'function') {
    alert('Image library still loading — please try again in a moment.');
    return;
  }
  const modal = document.getElementById(modalId);
  const target = modal.querySelector('.analytics-chart');
  if (!target) return;

  const expandTargets = [
    modal.querySelector('.modal-content'),
    modal.querySelector('.modal-body'),
    target,
    document.getElementById(wrapId),
  ].filter(Boolean);
  const origStyles = expandTargets.map(el => ({
    el,
    overflow:  el.style.overflow,
    maxHeight: el.style.maxHeight,
    height:    el.style.height,
    flex:      el.style.flex,
  }));
  expandTargets.forEach(el => {
    el.style.overflow  = 'visible';
    el.style.maxHeight = 'none';
    el.style.height    = 'auto';
    el.style.flex      = '0 0 auto';
  });

  // Swap each <select> for a <strong> with the selected option's display text.
  const selectSwaps = [];
  target.querySelectorAll('select').forEach(sel => {
    const opt = sel.options[sel.selectedIndex];
    const repl = document.createElement('strong');
    repl.textContent = opt ? opt.text : sel.value;
    repl.style.cssText = 'color: var(--text); font-weight: 600; font-family: "JetBrains Mono", monospace; font-size:calc(10px * var(--ui-scale)); padding: 0 4px;';
    sel.style.display = 'none';
    sel.parentNode.insertBefore(repl, sel);
    selectSwaps.push({ sel, repl });
  });
  const skipped = [...target.querySelectorAll('[data-capture="skip"]')];
  skipped.forEach(el => el.setAttribute('hidden', ''));

  // Let layout settle after style changes.
  await new Promise(r => requestAnimationFrame(r));

  try {
    const fullW = Math.max(target.scrollWidth, target.offsetWidth);
    const fullH = Math.max(target.scrollHeight, target.offsetHeight);
    const canvas = await html2canvas(target, {
      backgroundColor: '#f5f6fb',
      scale: 2,
      logging: false,
      useCORS: true,
      width:        fullW,
      height:       fullH,
      windowWidth:  fullW,
      windowHeight: fullH,
    });
    canvas.toBlob(blob => downloadBlob(blob, filename), 'image/png');
  } catch (err) {
    console.error('Download failed:', err);
    alert('Download failed: ' + err.message);
  } finally {
    selectSwaps.forEach(({ sel, repl }) => {
      repl.remove();
      sel.style.display = '';
    });
    skipped.forEach(el => el.removeAttribute('hidden'));
    origStyles.forEach(({ el, overflow, maxHeight, height, flex }) => {
      el.style.overflow  = overflow;
      el.style.maxHeight = maxHeight;
      el.style.height    = height;
      el.style.flex      = flex;
    });
  }
}

// "Visualize <strategy>" dropdown — pick the strategy the grid plots.
document.addEventListener('change', (e) => {
  if (!e.target || e.target.id !== 'analytics-strategy') return;
  const next = e.target.value;
  if (!next || next === analyticsStrategy) return;
  analyticsStrategy = next;
  buildHeatmap();
});

// A saved strategy's parameter dropdown (rendered per-strategy below the
// sentence). Editing it updates that config's own params, persists, keeps the
// main chart in sync, and rebuilds the grid.
document.addEventListener('change', (e) => {
  const sel = e.target;
  if (!sel || !sel.classList || !sel.classList.contains('cfg-metric-select')) return;
  const cfg = cfgFromKey(CFG_KEY_PREFIX + sel.dataset.cfgId);
  if (!cfg) return;
  cfg.params = cfg.params || {};
  cfg.params[sel.dataset.paramId] = sel.value;
  // While this config is OPEN FOR EDITING in the sidebar, render() runs
  // syncEditingConfig(), which captures the SIDEBAR's control values back
  // over cfg.params — silently reverting the edit just made here (the grid
  // "worked once then stopped reacting": it reacted only until the config
  // entered editing mode). Mirror the new value into the sidebar control so
  // the sync captures the same value instead of the stale one.
  // Custom configs are exempt: syncEditingConfig() skips them, and their param
  // ids are schema-defined names, not page element ids — a name that happened
  // to match some unrelated DOM id would clobber that control.
  if (cfg.type !== 'custom' && typeof window !== 'undefined' && window._editingConfigId === cfg.id) {
    const pageEl = document.getElementById(sel.dataset.paramId);
    if (pageEl) pageEl.value = sel.value;
  }
  if (typeof persistSavedConfigs === 'function') persistSavedConfigs();
  if (typeof render === 'function') render();
  buildHeatmap();
});

// Metric pills are "Label <select>value</select>". Clicking the label (or any
// non-select part of the pill) used to do nothing — only the value opened the
// dropdown. Make the WHOLE pill a full dropdown: open the inner select on a
// click anywhere in the pill. (Clicks landing on the <select> itself open it
// natively, so we skip those to avoid a double-open.)
document.addEventListener('click', (e) => {
  const pill = e.target.closest && e.target.closest('.analytics-metrics .metric');
  if (!pill) return;
  if (e.target.tagName === 'SELECT') return;
  const sel = pill.querySelector('select');
  if (sel && typeof sel.showPicker === 'function') { try { sel.showPicker(); } catch (_) {} }
});

// Baseline selector: changes the divisor used to compute cell coloring.
document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'analytics-baseline') {
    analyticsBaseline = e.target.value;
    const customInput = document.getElementById('analytics-baseline-custom-input');
    const pctInput    = document.getElementById('analytics-baseline-pct-input');
    const pctDisplay  = document.getElementById('analytics-baseline-pct-display');
    if (customInput) customInput.setAttribute('hidden', '');
    if (pctInput)    pctInput.setAttribute('hidden', '');
    if (pctDisplay)  pctDisplay.setAttribute('hidden', '');
    if (analyticsBaseline === 'custom' && customInput) {
      customInput.removeAttribute('hidden');
      customInput.value = fmtFull(analyticsCustomTarget);
    } else if (analyticsBaseline === 'custom-pct' && pctInput) {
      pctInput.removeAttribute('hidden');
      pctInput.value = String(analyticsCustomGrowthPct);
      if (pctDisplay) {
        pctDisplay.removeAttribute('hidden');
        pctDisplay.textContent = (analyticsCustomGrowthPct >= 0 ? '+' : '') + analyticsCustomGrowthPct + '%';
      }
    }
    _setYearRangeVisible(analyticsBaseline !== 'custom-pct');
    buildHeatmap();
  }
});

// Custom-target input: parse + rebuild on change/blur.
document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'analytics-baseline-custom-input') {
    const v = parseAmount(e.target.value);
    if (Number.isFinite(v) && v > 0) {
      analyticsCustomTarget = v;
      e.target.value = fmtFull(v); // re-format to canonical
      buildHeatmap();
    }
  }
});

// Custom growth-percentage slider: ranges from -100% to +100%, rebuilds the
// chart on every drag step. Spiral mode is fast enough that live rebuild is
// fine — the chart re-renders without flicker.
document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'analytics-baseline-pct-input') {
    const v = parseFloat(e.target.value);
    if (!Number.isFinite(v)) return;
    analyticsCustomGrowthPct = v;
    const display = document.getElementById('analytics-baseline-pct-display');
    if (display) display.textContent = (v >= 0 ? '+' : '') + v + '%';
    buildHeatmap();
  }
});

// Year-range dual slider: filters which start-year ROWS the grid draws to
// [min, max]. Two overlapping native inputs (see .period-dual-range in
// styles.css) — each handler pushes the other input past it rather than
// letting them cross, so the range never inverts. Filtering rows (not period
// columns) is what makes the grid visibly react to every drag — a period-length
// filter left whole rows empty whenever a recent start year hadn't lived long
// enough yet to reach the selected holding length.
document.addEventListener('input', (e) => {
  const isMin = e.target && e.target.id === 'analytics-year-min-input';
  const isMax = e.target && e.target.id === 'analytics-year-max-input';
  if (!isMin && !isMax) return;
  ({ yearMin: analyticsYearMin, yearMax: analyticsYearMax } = yearRangeControl('analytics').read(isMin));
  buildHeatmap();
});

// The page's money sliders, by the key the sentence dropdowns carry, with how a
// dollar or percent value becomes a slider position.
const MONEY_SLIDERS = {
  initial: { id: 'slider-initial', toSlider: (v) => initialToSlider(v) },
  monthly: { id: 'slider-monthly', toSlider: (v) => monthlyToSlider(v) },
  raise:   { id: 'slider-raise',   toSlider: (v) => v },
  rate:    { id: 'slider-rate',    toSlider: (v) => rateToSlider(v) },
};
// Set one of them and let the page react as if the user had dragged it: the
// main chart redraws and the value is saved.
function setMoneySlider(key, value) {
  const slider = MONEY_SLIDERS[key];
  const el = document.getElementById(slider.id);
  el.value = String(slider.toSlider(value));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

// Metric dropdowns inside the modal — change feeds back to the underlying
// page slider/select, dispatches the appropriate event so the main chart
// updates and localStorage saves, then rebuilds the heatmap. (The years-held
// window's dropdowns share the class and have their own handler.)
document.addEventListener('change', (e) => {
  if (!e.target || !e.target.classList || !e.target.classList.contains('metric-select')) return;
  if (!e.target.closest('#analytics-modal')) return;
  const key = e.target.dataset.metricKey;
  const rawValue = e.target.value;
  const fireChange = (id, val) => {
    const el = document.getElementById(id);
    el.value = String(val);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // B&H "Buys" pill: the underlying IS the analytics key ('bh-tqqq' →
  // 'bh-qqq'), so the pill switches only ITS OWN side's key — strategy and
  // comparison can hold different B&H tickers (B&H QQQ vs B&H SQQQ). The
  // sidebar select is deliberately left alone: the grid reads each 'bh-*'
  // key's own price column, so exploring an underlying here needn't touch
  // the main chart's B&H line.
  if (key === 'bu') {
    const nk = 'bh-' + String(rawValue).toLowerCase();
    if (e.target.dataset.side === 'baseline') analyticsBaseline = nk;
    else analyticsStrategy = nk;
    refreshAnalyticsPickers();
    buildHeatmap();
    return;
  }
  // Strategy-specific pills (tu/td/tw/sa/sw/...) dispatch through the def map.
  const def = STRATEGY_METRIC_DEFS[key];
  if (def) {
    fireChange(def.elementId, def.kind === 'string' ? rawValue : parseFloat(rawValue));
    buildHeatmap();
    return;
  }
  const value = parseFloat(rawValue);
  if (!Number.isFinite(value)) return;
  if (MONEY_SLIDERS[key]) setMoneySlider(key, value);
  buildHeatmap();
});

// Cross-hair hover: highlight the row + column of the hovered cell, and show
// the rich tooltip. Listeners live on the (stable) heatmap wrapper, so they
// survive every rebuild without re-wiring.
(function setupHeatmapHover() {
  const grid = document.getElementById('analytics-heatmap');
  const tooltip = document.getElementById('heatmap-tooltip');
  if (!grid || !tooltip) return;

  function clearHighlights() {
    grid.querySelectorAll('.row-hover, .col-hover').forEach(el => el.classList.remove('row-hover', 'col-hover'));
  }
  function applyHighlights(r, c) {
    if (r) grid.querySelectorAll(`[data-r="${r}"]`).forEach(el => el.classList.add('row-hover'));
    if (c) grid.querySelectorAll(`[data-c="${c}"]`).forEach(el => el.classList.add('col-hover'));
  }
  function hideTooltip() { tooltip.setAttribute('hidden', ''); }
  function positionTooltip(td, e) {
    // Anchor the tooltip below+right of the *cell* so it never overlaps the
    // highlighted row's horizontal band or the highlighted column's vertical
    // band. Falls back to cursor coords if no cell rect.
    const margin = 14;
    tooltip.style.left = '0px'; tooltip.style.top = '0px';
    const rect = tooltip.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let x, y;
    if (td) {
      const cr = td.getBoundingClientRect();
      x = cr.right  + margin;
      y = cr.bottom + margin;
      // Flip to the left of the cell if it would overflow right.
      if (x + rect.width > vw - 8) x = cr.left - rect.width - margin;
      // Flip above the cell if it would overflow bottom.
      if (y + rect.height > vh - 8) y = cr.top - rect.height - margin;
    } else {
      x = e.clientX + margin;
      y = e.clientY + margin;
    }
    tooltip.style.left = Math.max(4, x) + 'px';
    tooltip.style.top  = Math.max(4, y) + 'px';
  }
  // Column-header tooltip: aggregates every cell in the hovered column
  // (period = N-year horizon, regardless of start year). Shows median / mean /
  // min / max for final $, money-weighted-ish CAGR, and worst-drawdown — plus a
  // decile bar chart so the user can see "if you started in a top-10% year,
  // your median outcome was X; bottom 10%, it was Y."
  function fillColumnHeaderTooltip(th) {
    const period = +th.dataset.c;
    if (!Number.isFinite(period) || period <= 0) return false;
    // Gather cells with valid data in this column.
    const cells = grid.querySelectorAll('td.heatmap-cell:not(.empty)[data-c="' + period + '"]');
    const samples = [];
    cells.forEach(td => {
      const v = +td.dataset.value;
      const sy = +td.dataset.r;
      if (Number.isFinite(v) && v > 0 && Number.isFinite(sy)) {
        samples.push({ year: sy, value: v, dd: +td.dataset.maxDd, ddPeak: td.dataset.ddPeak || null, ddTrough: td.dataset.ddTrough || null });
      }
    });
    if (samples.length === 0) return false;

    // Compute total contributed for this horizon (same for every cell in the
    // column → comparing cells by simple CAGR ≡ comparing by final $).
    const initial = sliderToInitial(+document.getElementById('slider-initial').value);
    const monthly = sliderToMonthly(+document.getElementById('slider-monthly').value) || 0;
    const raise   = (+document.getElementById('slider-raise').value || 0) / 100;
    let contributed = initial;
    for (let y = 0; y < period; y++) contributed += 12 * monthly * Math.pow(1 + raise, y);
    // CAGR per cell: simple end/contributed annualization. Easy to read, and
    // monotone with final $ within a single column.
    for (const s of samples) {
      s.cagr = contributed > 0 && s.value > 0 ? (Math.pow(s.value / contributed, 1 / period) - 1) * 100 : 0;
    }

    // Stats helpers.
    const sortAsc = arr => arr.slice().sort((a, b) => a - b);
    const median = sortedArr => {
      const n = sortedArr.length;
      if (n === 0) return 0;
      return n % 2 ? sortedArr[(n - 1) >> 1] : (sortedArr[n / 2 - 1] + sortedArr[n / 2]) / 2;
    };
    const mean = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    const stat = arr => {
      const s = sortAsc(arr);
      return { median: median(s), mean: mean(arr), min: s[0], max: s[s.length - 1] };
    };
    const valStat  = stat(samples.map(s => s.value));
    const cagrStat = stat(samples.map(s => s.cagr));
    const ddArr    = samples.map(s => Number.isFinite(s.dd) ? s.dd : 0);
    const ddStat   = stat(ddArr);
    // For Worst/Best DD, find the sample that produced the extreme so we can
    // show its peak-to-trough date range under the percentage in the header.
    const byDdAsc  = samples.slice().sort((a, b) => (a.dd || 0) - (b.dd || 0));
    const bestDdSample  = byDdAsc[0];
    const worstDdSample = byDdAsc[byDdAsc.length - 1];
    // The starting years that produced the extremes (for "best/worst $" labels).
    const byVal = samples.slice().sort((a, b) => a.value - b.value);
    const worstYear = byVal[0].year, bestYear = byVal[byVal.length - 1].year;

    // Deciles of final $, sorted best → worst. For each decile, report its
    // MEDIAN final $ (the user's framing: "median performance in the top 10%,
    // then in the next 10%, ..."). Columns with fewer than 10 cells just leave
    // some deciles empty — bars are scaled to whatever's present.
    const n = samples.length;
    const sortedDesc = samples.map(s => s.value).sort((a, b) => b - a);
    const decileMedians = [];
    for (let d = 0; d < 10; d++) {
      const lo = Math.floor(d * n / 10);
      const hi = Math.floor((d + 1) * n / 10);
      if (lo >= hi) { decileMedians.push(null); continue; }
      decileMedians.push(median(sortAsc(sortedDesc.slice(lo, hi))));
    }
    // Compact dollar format for the value labels — fits in ~50px at 10px font.
    const fmtBarLabel = (v) => {
      if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
      if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
      if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
      return '$' + Math.round(v);
    };
    const haveAny = decileMedians.some(v => v != null && v > 0);
    const dMax = haveAny ? Math.max(...decileMedians.filter(v => v != null && v > 0)) : 1;
    // Vertical row layout: each decile is a horizontal bar in its own row,
    // stacked top (best) to bottom (worst). Plain-English row label on the
    // left, bar in the middle, $ value pinned at the end of the bar.
    const decileLabels = [
      'Top 10%', '10–20%', '20–30%', '30–40%', '40–50%',
      '50–60%', '60–70%', '70–80%', '80–90%', 'Bottom 10%',
    ];
    const w = 360;
    const padX = 4;
    const padY = 4;
    const rowH = 15;
    const rowGap = 3;
    const leftLabelW = 72;   // "Bottom 10%" worst-case width at font-size 10
    const valueLabelW = 64;  // "$1.4M" worst-case width with breathing room
    const barAreaX = padX + leftLabelW;
    const barAreaW = w - padX * 2 - leftLabelW - valueLabelW;
    const h = padY * 2 + 10 * rowH + 9 * rowGap;
    let rows = '';
    for (let i = 0; i < 10; i++) {
      const v = decileMedians[i];
      const y = padY + i * (rowH + rowGap);
      const labelY = y + rowH - 4;
      // Left label: "Top 10%", "10–20%", … "Bottom 10%" (right-aligned).
      rows += `<text x="${padX + leftLabelW - 6}" y="${labelY}" text-anchor="end" font-size="10" font-family="JetBrains Mono" fill="#94a3b8">${decileLabels[i]}</text>`;
      if (v == null || v <= 0) continue;
      const barLen = Math.max(2, (v / dMax) * barAreaW);
      // Green at top decile → red at bottom (hue 130 → 0).
      const hue = Math.round(130 - i * 13);
      rows += `<rect x="${barAreaX}" y="${y}" width="${barLen.toFixed(1)}" height="${rowH}" fill="hsl(${hue}, 65%, 48%)" rx="1">`
            + `<title>${decileLabels[i]} of start years: median ${fmtFull(Math.round(v))}</title>`
            + `</rect>`;
      // $ value pinned just past the bar's right edge.
      rows += `<text x="${(barAreaX + barLen + 4).toFixed(1)}" y="${labelY}" text-anchor="start" font-family="JetBrains Mono" font-size="10" font-weight="600" fill="#383874">${fmtBarLabel(v)}</text>`;
    }
    const svg = `<svg class="tt-decile-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${rows}</svg>`;

    const fmtMoney = (v) => fmtFull(Math.round(v));
    const fmtPct   = (v) => (v >= 0 ? '+' : '') + v.toFixed(1) + '%';
    const fmtDDWithRange = (v, s) => {
      const main = fmtDD(v * 100);
      const range = (s && typeof fmtDDRange === 'function') ? fmtDDRange(s.ddPeak, s.ddTrough) : '';
      return range ? `${main}<span class="tt-hdr-stat-range">${range}</span>` : main;
    };

    tooltip.innerHTML = `
      <button class="tt-close" type="button" aria-label="Close" data-tt-close>&times;</button>
      <div class="tt-period">
        <span>${period}-year horizon</span>
      </div>
      <div class="tt-hdr-stats">
        <div class="tt-hdr-stat-row">
          <span class="tt-hdr-stat-label">Final $</span>
          <span class="tt-hdr-stat-cell"><span>Median</span><b>${fmtMoney(valStat.median)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Mean</span><b>${fmtMoney(valStat.mean)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Min (${worstYear})</span><b>${fmtMoney(valStat.min)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Max (${bestYear})</span><b>${fmtMoney(valStat.max)}</b></span>
        </div>
        <div class="tt-hdr-stat-row">
          <span class="tt-hdr-stat-label">CAGR</span>
          <span class="tt-hdr-stat-cell"><span>Median</span><b>${fmtPct(cagrStat.median)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Mean</span><b>${fmtPct(cagrStat.mean)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Min</span><b>${fmtPct(cagrStat.min)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Max</span><b>${fmtPct(cagrStat.max)}</b></span>
        </div>
        <div class="tt-hdr-stat-row">
          <span class="tt-hdr-stat-label">Drawdown</span>
          <span class="tt-hdr-stat-cell"><span>Median</span><b>${fmtDD(ddStat.median * 100)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Mean</span><b>${fmtDD(ddStat.mean * 100)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Worst</span><b>${fmtDDWithRange(ddStat.max, worstDdSample)}</b></span>
          <span class="tt-hdr-stat-cell"><span>Best</span><b>${fmtDDWithRange(ddStat.min, bestDdSample)}</b></span>
        </div>
      </div>
      <div class="tt-decile-title">Median final $ if your start year landed in&hellip;</div>
      ${svg}
    `;
    return true;
  }

  // Kick off the sandboxed run for a custom strategy behind the hovered cell,
  // then re-fill the tooltip once the points land (only if still hovered).
  let _warming = null;
  function warmCustomTooltip(td, startYear, period) {
    if (!isCfgKey(analyticsStrategy)) return;
    const cfg = cfgFromKey(analyticsStrategy);
    if (!cfg || cfg.type !== 'custom' || typeof analyticsCodeRun !== 'function') return;
    const rng = _cellRange(startYear, period);
    if (!rng) return;
    const m = _analyticsMoneyInputs();
    const tag = cfg.id + '|' + startYear + ':' + period;
    if (_warming === tag) return;
    _warming = tag;
    analyticsCodeRun(cfg, m.initial, m.monthly, m.annualRaise, rng.entryIdx, rng.exitIdx).then(() => {
      _warming = null;
      const still = grid.querySelector(`td[data-yp="${startYear}:${period}"]`);
      if (still && still.classList.contains('cell-hover') || (still && !tooltip.hasAttribute('hidden'))) fillTooltip(still);
    });
  }

  function fillTooltip(td) {
    const startYear = +td.dataset.r;
    const period    = +td.dataset.c;
    const endYear   = +td.dataset.endYear;
    const value     = +td.dataset.value;
    const derived   = +td.dataset.derived;
    const maxDD     = +td.dataset.maxDd;
    const ddPeak    = td.dataset.ddPeak   || null;
    const ddTrough  = td.dataset.ddTrough || null;
    const stratLabel = analyticsKeyLabel(analyticsStrategy);

    // Run (or reuse cached) simulate() for this exact (startYear, period)
    // range so we can render the same line chart that spiral mode uses.
    const cellSim = getCellSim(startYear, period);

    // For custom-pct, the baseline depends on the previous cell's value;
    // for everything else, the cell's `derived` field already encodes the
    // baseline → strategy ratio so we can recover the baseline directly.
    let baselineVal = derived > 0 ? value / derived : 0;
    if (analyticsBaseline === 'custom-pct') {
      const prevPeriod = period - 1;
      let prevValue = +(sliderToInitial(+document.getElementById('slider-initial').value));
      if (prevPeriod > 0) {
        const prevTd = grid.querySelector(`td[data-yp="${startYear}:${prevPeriod}"]`);
        if (prevTd && prevTd.dataset.value) prevValue = +prevTd.dataset.value;
      }
      baselineVal = prevValue * (1 + analyticsCustomGrowthPct / 100);
    }

    // Build the line chart, overlaying the baseline series so the user
    // can see the comparison curve, not just the ratio number.
    let lineChart = '';
    if (cellSim) {
      const series = analyticsTooltipPoints(analyticsStrategy, cellSim, baselineVal, null, startYear, period, false);
      // Custom strategy with nothing cached yet: run it, then redraw this same
      // cell's tooltip if the pointer is still on it.
      if (!series.length) warmCustomTooltip(td, startYear, period);
      if (series.length >= 2) {
        const baselineSeries = analyticsTooltipPoints(analyticsBaseline, cellSim, baselineVal, series, startYear, period, true);
        lineChart = buildTooltipLineChart(series, {
          baselineSeries: (baselineSeries && baselineSeries.length && analyticsBaseline !== analyticsStrategy) ? baselineSeries : null,
        });
      }
    }
    const ddStr = fmtDD(maxDD * 100);
    const ddRange = (typeof fmtDDRange === 'function') ? fmtDDRange(ddPeak, ddTrough) : '';
    const ddRangeHtml = ddRange ? ` <span class="tt-dd-range">${ddRange}</span>` : '';

    tooltip.innerHTML = `
      <button class="tt-close" type="button" aria-label="Close" data-tt-close>&times;</button>
      <div class="tt-period">
        <span>${escA(stratLabel)} &middot; INVESTED ${startYear} &middot; ${period}Y</span>
        <span class="tt-dd">DD ${ddStr}${ddRangeHtml}</span>
      </div>
      <div class="tt-strat">${fmtFull(Math.round(value))} <span style="color:var(--text-muted);font-size:calc(11px * var(--ui-scale));font-weight:500">(ended ${endYear})</span></div>
      ${lineChart}
    `;
  }

  // Touch / coarse-pointer devices don't get hover events reliably — tapping
  // a cell fires emulated mousemove + mouseleave in quick succession which
  // would flash the tooltip closed. Detect once and switch to a sticky,
  // click-driven flow on those devices.
  const isTouch = window.matchMedia && window.matchMedia('(hover: none)').matches;

  if (!isTouch) {
    grid.addEventListener('mousemove', (e) => {
      // Spiral mode owns its own tooltip lifecycle on each <rect>; don't let
      // this grid-level handler hide what the spiral just showed.
      if (e.target && e.target.closest && e.target.closest('.spiral-svg')) return;
      const cell = e.target.closest('td.heatmap-cell, th[data-r], th[data-c]');
      if (!cell || !grid.contains(cell)) {
        clearHighlights();
        hideTooltip();
        return;
      }
      clearHighlights();
      applyHighlights(cell.dataset.r, cell.dataset.c);
      if (cell.matches('td.heatmap-cell:not(.empty)') && cell.dataset.value != null) {
        fillTooltip(cell);
        tooltip.removeAttribute('hidden');
        positionTooltip(cell, e);
      } else if (cell.matches('th[data-c]') && cell.dataset.c != null && fillColumnHeaderTooltip(cell)) {
        tooltip.removeAttribute('hidden');
        positionTooltip(cell, e);
      } else {
        hideTooltip();
      }
    });
    grid.addEventListener('mouseleave', () => {
      clearHighlights();
      hideTooltip();
    });
  }

  // Click handler — primary trigger on touch devices, also active on desktop
  // (a tap or stylus click works the same as hover there).
  grid.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.spiral-svg')) return;
    const headerCell = e.target.closest('th[data-c]');
    if (headerCell && grid.contains(headerCell) && headerCell.dataset.c != null) {
      clearHighlights();
      applyHighlights(null, headerCell.dataset.c);
      if (fillColumnHeaderTooltip(headerCell)) {
        tooltip.removeAttribute('hidden');
        positionTooltip(headerCell, e);
      }
      return;
    }
    const cell = e.target.closest('td.heatmap-cell:not(.empty)');
    if (!cell || !grid.contains(cell) || cell.dataset.value == null) return;
    clearHighlights();
    applyHighlights(cell.dataset.r, cell.dataset.c);
    fillTooltip(cell);
    tooltip.removeAttribute('hidden');
    positionTooltip(cell, e);
  });

  // Close button (rendered inside fillTooltip's HTML) — hides the sticky
  // tooltip on touch devices. Also handles the case where it's tapped on
  // desktop.
  tooltip.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('[data-tt-close]')) {
      clearHighlights();
      hideTooltip();
    }
  });

  // Tap outside the heatmap on touch devices → dismiss sticky tooltip.
  if (isTouch) {
    document.addEventListener('click', (e) => {
      if (tooltip.hasAttribute('hidden')) return;
      if (e.target.closest('#heatmap-tooltip')) return;
      if (e.target.closest('#analytics-heatmap')) return;
      clearHighlights();
      hideTooltip();
    });
  }
})();

// Called from chart.js render() after a parameter change. Debounced so the
// expensive simulation grid only runs after the user stops adjusting.
function refreshAnalytics() {
  if (!isAnalyticsOpen()) return;
  if (analyticsRefreshTimer) clearTimeout(analyticsRefreshTimer);
  analyticsRefreshTimer = setTimeout(buildHeatmap, 300);
}

// Common dropdown options per metric. The current value is always inserted
// into the option list (sorted) if it isn't already there, so any value the
// user has set on the page sliders shows up correctly even if it's not in
// the canonical list.
const METRIC_OPTS = {
  initial: [0, 100, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 35000, 50000, 75000, 100000, 150000, 200000, 250000, 350000, 500000, 750000, 1000000, 1500000, 2000000, 3000000, 5000000, 10000000],
  monthly: [0, 50, 100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000],
  raise:   [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10, 12, 15, 20],
  rate:    [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100],
  sa:      ['qqq', 'spy', 'tqqq', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  sw:      [100, 150, 200, 250],
  // SMA enrichment: hysteresis buffers + RSI overheat exit.
  seb:     [0, 1, 2, 3, 4, 5],
  sxb:     [0, 1, 2, 3, 4, 5],
  sro:     [0, 60, 70, 80, 90],
  src:     [0, 40, 50, 60, 70],
  // SMA out-asset, DCA ladders, bodyguard rules.
  soa:     ['cash', 'qqq', 'spy', 'tqqq', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  sbga:    ['qqq', 'spy', 'tqqq', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  sdi:     [0, 3, 6, 12],
  sdo:     [0, 3, 6, 12],
  sbg:     [0, 30, 35, 40, 45, 50],
  // 9sig: which leveraged ETF to trade, and signal-line growth.
  nu:      ['tqqq', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  ng:      [0.5, 0.6, 0.7, 0.8, 0.9, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150],
  // 9sig rule customization:
  //   nc = 30-down no-sell drop % below 2-yr high (≥100 effectively disables)
  //   ns = spike-reset trigger (quarterly gain %; 0 disables)
  nc:      [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110, 120, 130, 140, 150, 180],
  nbp:     [50, 60, 70, 75, 80, 85, 90, 95, 100],
  npa:     ['cash', 'qqq', 'spy', 'qld', 'tqqq', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  ncw:     [3, 6, 9, 12, 15, 18, 21, 24, 36, 48, 60],
  ns:      [0, 25, 50, 60, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 225, 250, 275, 300, 350, 400, 500],
  np:      ['weekly', 'monthly', 'quarterly', 'yearly'],
  nh:      [0, 10, 20, 30, 40, 50, 60, 70, 80, 90],
  // SMA: which leveraged ETF the strategy holds when the signal is "in".
  su:      ['tqqq', 'qld', 'sso', 'spxl', 'qqq', 'spy', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  // Buy & Hold: which ETF is bought and held.
  bu:      ['tqqq', 'qld', 'qqq', 'spy', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'],
  // Per-strategy parked-cash interest rates (% per year).
  nr:      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 16, 18, 20],
  scr:     [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 16, 18, 20],
};

// Per-metric definition for the analytics-modal settings bar. The bar
// auto-renders pills for whichever metrics are currently relevant (see
// STRATEGY_METRICS below). Each def says:
//   - which page-level <select>/<input> mirrors this metric (so the change
//     handler can dispatch back to the real control),
//   - how to format the option labels,
//   - whether the value is numeric (parsed with parseFloat) or a string
//     ('qqq'/'spy' style).
const STRATEGY_METRIC_DEFS = {
  sa:  { label: 'Signal',     elementId: 'select-sma-asset',       fmt: v => String(v).toUpperCase(),     kind: 'string' },
  sw:  { label: 'SMA window', elementId: 'select-sma-window',      fmt: x => `${x}d`,                     kind: 'number' },
  su:  { label: 'Holds',      elementId: 'select-sma-underlying',  fmt: v => String(v).toUpperCase(),     kind: 'string' },
  seb: { label: 'Entry buf',  elementId: 'select-sma-entry-buf',   fmt: x => x === 0 ? '0' : `+${x}%`,    kind: 'number' },
  sxb: { label: 'Exit buf',   elementId: 'select-sma-exit-buf',    fmt: x => x === 0 ? '0' : `−${x}%`,    kind: 'number' },
  sro: { label: 'RSI exit',    elementId: 'select-sma-rsi-oh',     fmt: x => x === 0 ? 'off' : `>${x}`,   kind: 'number' },
  src: { label: 'RSI buy-gate', elementId: 'select-sma-rsi-cool',   fmt: x => x === 0 ? 'off' : `<${x}`,   kind: 'number' },
  scr: { label: 'Cash rate',  elementId: 'select-sma-cashrate',    fmt: x => `${x.toFixed(1)}%`,           kind: 'number' },
  soa: { label: 'Out asset',  elementId: 'select-sma-out-asset',   fmt: v => String(v).toUpperCase(),      kind: 'string' },
  sdi: { label: 'DCA in',     elementId: 'select-sma-dca-in',      fmt: x => x === 0 ? 'instant' : x <= 30 ? `${x}d` : `${Math.round(x / 21)}mo`, kind: 'number' },
  sdo: { label: 'DCA to out', elementId: 'select-sma-dca-to-out',  fmt: x => x === 0 ? 'instant' : x <= 30 ? `${x}d` : `${Math.round(x / 21)}mo`, kind: 'number' },
  sbg: { label: 'Bubble→cash', elementId: 'select-sma-bg-gtfo',    fmt: x => x === 0 ? 'off' : `+${x}%`,    kind: 'number' },
  sbga:{ label: 'Bubble ticker', elementId: 'select-sma-bg-asset', fmt: v => String(v).toUpperCase(),      kind: 'string' },
  nu: { label: 'Trades',     elementId: 'select-9sig-underlying',fmt: v => String(v).toUpperCase(), kind: 'string' },
  ng: { label: 'Signal +',   elementId: 'select-9sig-growth',    fmt: x => `${x}%`,                 kind: 'number' },
  nc: { label: '30-down',    elementId: 'select-9sig-crashdrop', fmt: x => x >= 100 ? 'off' : `-${x}%`, kind: 'number' },
  ncw:{ label: 'Peak lookback', elementId: 'select-9sig-crashwin', fmt: x => x % 12 === 0 ? `${x/12}y` : `${x/3}q`, kind: 'number' },
  ns: { label: 'Spike',      elementId: 'select-9sig-spike',     fmt: x => x === 0 ? 'off' : `+${x}%/q`, kind: 'number' },
  np: { label: 'Rebalance',  elementId: 'select-9sig-period',    fmt: v => String(v),                    kind: 'string' },
  nh: { label: 'Cash %',     elementId: 'select-9sig-cash',      fmt: x => `${x}%`,                      kind: 'number' },
  nr: { label: 'Cash rate',  elementId: 'select-9sig-cashrate',  fmt: x => `${x.toFixed(1)}%`,            kind: 'number' },
  nbp:{ label: 'Buy power',  elementId: 'select-9sig-buypower',  fmt: x => `${x}%`,                       kind: 'number' },
  npa:{ label: 'Park as',    elementId: 'select-9sig-park-asset', fmt: v => String(v).toUpperCase(),       kind: 'string' },
  bu: { label: 'Buys',       elementId: 'select-bh-underlying',  fmt: v => String(v).toUpperCase(),       kind: 'string' },
};

// Which metric keys each strategy exposes in the analytics settings bar.
// Strategies without an entry get no extra pills (the base initial / monthly /
// raise / rate row still renders unconditionally).
const STRATEGY_METRICS = {
  '9sig': ['nu', 'ng', 'np', 'nh', 'nr', 'nc', 'ncw', 'ns', 'nbp', 'npa'],
  'sma':  ['su', 'sa', 'sw', 'scr', 'seb', 'sxb', 'sro', 'src', 'soa', 'sdi', 'sdo', 'sbg', 'sbga'],
  // All 'bh-*' keys share this entry (builtinParamPillsHtml normalizes the key).
  'bh':   ['bu'],
};

function metricSelect(key, label, current, fmt, dim, extraAttrs) {
  const def = STRATEGY_METRIC_DEFS[key];
  const isString = def && def.kind === 'string';
  const base = METRIC_OPTS[key].slice();
  const same = (a, b) => isString ? String(a) === String(b) : Math.abs(a - b) < 1e-9;
  if (current != null && !base.some(v => same(v, current))) base.push(current);
  base.sort((a, b) => isString ? String(a).localeCompare(String(b)) : a - b);
  const optionsHtml = base.map(v =>
    `<option value="${v}"${current != null && same(v, current) ? ' selected' : ''}>${fmt(v)}</option>`
  ).join('');
  const cls = dim ? 'metric metric--dim' : 'metric';
  return `<span class="${cls}" title="${dim ? 'Not currently affecting the result' : ''}">${label} <select class="metric-select" data-metric-key="${key}"${extraAttrs || ''}>${optionsHtml}</select></span>`;
}

// Reverse map: a config-param <select> id → its metric key (for label + options).
const ELEMENT_ID_TO_METRIC = (() => {
  const out = {};
  for (const k in STRATEGY_METRIC_DEFS) out[STRATEGY_METRIC_DEFS[k].elementId] = k;
  return out;
})();

// Parameter dropdowns for a BUILT-IN strategy — the existing sidebar-backed
// metric pills (editing them drives the page selects, like before).
function builtinParamPillsHtml(key, side) {
  // Buy & Hold keys carry the underlying ('bh-tqqq', 'bh-qqq', …) — they all
  // expose the same single pill, so look them up under the shared 'bh' entry.
  const metricsKey = key.indexOf('bh-') === 0 ? 'bh' : key;
  return (STRATEGY_METRICS[metricsKey] || []).map(k => {
    const def = STRATEGY_METRIC_DEFS[k];
    const el = def && document.getElementById(def.elementId);
    if (!el) return '';
    // The B&H underlying lives in the analytics key, so show the key's value,
    // not the sidebar's — and stamp which side of the sentence the pill sits
    // on, so its change handler moves only that side's key (letting strategy
    // and comparison hold two different B&H tickers).
    const cur = k === 'bu' ? key.slice(3)
      : def.kind === 'string' ? el.value : +el.value;
    const attrs = k === 'bu' ? ` data-side="${side || 'strategy'}"` : '';
    return metricSelect(k, def.label, cur, def.fmt, false, attrs);
  }).join('');
}

// Parameter dropdowns for a SAVED strategy — bound to the config's own params
// (not the sidebar). Options are cloned from the matching sidebar <select> so
// each dropdown offers exactly the same choices the sidebar would. Editing one
// updates cfg.params (see the .cfg-metric-select change handler). Custom-code
// strategies build theirs from the schema their code declares — the same one
// the sidebar's bar-preview dropdowns use.
function cfgParamPillsHtml(cfg) {
  if (!cfg) return '';
  if (cfg.type === 'custom') {
    // Schema arrives from the sandbox worker after the strategy's first run;
    // until then there's nothing to render and the bar shows "no parameters".
    const schema = (typeof getCustomSchema === 'function') ? getCustomSchema(cfg) : [];
    return schema.map(sp => {
      if (!sp || sp.id == null || sp.control === 'none') return '';
      const cur = customParamValue(cfg, sp);
      const opts = customParamOptions(sp).map(o =>
        `<option value="${escA(o.value)}"${String(o.value) === String(cur) ? ' selected' : ''}>${escA(o.label)}</option>`
      ).join('');
      return `<span class="metric">${escA(sp.label || sp.id)} <select class="metric-select cfg-metric-select" data-cfg-id="${escA(cfg.id)}" data-param-id="${escA(sp.id)}">${opts}</select></span>`;
    }).join('');
  }
  if (cfg.type === 'invested') {
    // Its one param is the cash interest rate, stored as a POSITION on the
    // page's rate slider (consumers decode it with sliderToRate). The pill
    // shows the canonical percent list; option VALUES are slider positions so
    // the shared cfg-metric-select handler can store them verbatim.
    const stored = (cfg.params && 'slider-rate' in cfg.params) ? +cfg.params['slider-rate']
      : +((document.getElementById('slider-rate') || {}).value || 0);
    const curPct = (typeof sliderToRate === 'function') ? sliderToRate(stored) : 0;
    const pcts = METRIC_OPTS.rate.slice();
    if (!pcts.some(p => Math.abs(p - curPct) < 1e-9)) { pcts.push(curPct); pcts.sort((a, b) => a - b); }
    const fmtPct = (x) => (x % 1 === 0 ? x.toFixed(0) : x.toFixed(1)) + '%';
    const opts = pcts.map(p =>
      `<option value="${rateToSlider(p)}"${Math.abs(p - curPct) < 1e-9 ? ' selected' : ''}>${fmtPct(p)}</option>`
    ).join('');
    return `<span class="metric">Cash interest rate <select class="metric-select cfg-metric-select" data-cfg-id="${escA(cfg.id)}" data-param-id="slider-rate">${opts}</select></span>`;
  }
  const ids = (typeof CONFIG_PARAM_IDS !== 'undefined' && CONFIG_PARAM_IDS[cfg.type]) || [];
  const out = [];
  for (const elementId of ids) {
    const src = document.getElementById(elementId);
    if (!src || src.tagName !== 'SELECT') continue; // only <select> params become dropdowns
    const cur = (cfg.params && elementId in cfg.params) ? String(cfg.params[elementId]) : String(src.value);
    const mk = ELEMENT_ID_TO_METRIC[elementId];
    const label = mk ? STRATEGY_METRIC_DEFS[mk].label : elementId.replace(/^select-/, '').replace(/-/g, ' ');
    const opts = [...src.options].map(o =>
      `<option value="${escA(o.value)}"${String(o.value) === cur ? ' selected' : ''}>${escA(o.textContent)}</option>`
    ).join('');
    out.push(`<span class="metric">${escA(label)} <select class="metric-select cfg-metric-select" data-cfg-id="${escA(cfg.id)}" data-param-id="${escA(elementId)}">${opts}</select></span>`);
  }
  return out.join('');
}

// Parameter dropdowns for either side of the sentence (built-in or saved).
// side: 'strategy' | 'baseline' — which sentence slot the pills belong to.
function strategyParamPillsHtml(key, side) {
  return isCfgKey(key) ? cfgParamPillsHtml(cfgFromKey(key)) : builtinParamPillsHtml(key, side);
}

// A bare value-dropdown for the investment clause of the sentence ("…the entry
// amount of [X]…"). Reuses the metric-select change handler (which drives the
// page slider) via the data-metric-key; numeric options only.
function sentenceMetricSelect(key, current, fmt, dim) {
  const base = METRIC_OPTS[key].slice();
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  if (current != null && !base.some(v => same(v, current))) base.push(current);
  base.sort((a, b) => a - b);
  const opts = base.map(v => `<option value="${v}"${current != null && same(v, current) ? ' selected' : ''}>${fmt(v)}</option>`).join('');
  return `<select class="metric-select as-metric${dim ? ' as-metric--dim' : ''}" data-metric-key="${key}" title="Applies to every strategy in the run">${opts}</select>`;
}

// A percent option's label: whole numbers bare, else one decimal.
const fmtPctOption = (x) => (x % 1 === 0 ? x.toFixed(0) : x.toFixed(1)) + '%';

// Investment inputs live inline in a sentence ("…with the entry amount of
// [X] and monthly investment of [Y] increasing yearly by [Z]"). They apply to
// every strategy in the run; editing one drives the matching page slider.
// Fills the three slots '<prefix>-initial-slot', '-monthly-slot', '-raise-slot'
// (the heatmap's 'analytics', the years-held window's 'years-held').
function renderMoneySlots(prefix, initial, monthly, annualRaise) {
  const setSlot = (name, html) => { document.getElementById(prefix + '-' + name + '-slot').innerHTML = html; };
  setSlot('initial', sentenceMetricSelect('initial', initial, fmtFull, initial <= 0));
  setSlot('monthly', sentenceMetricSelect('monthly', monthly, fmtFull, monthly <= 0));
  setSlot('raise',   sentenceMetricSelect('raise', annualRaise * 100, fmtPctOption, monthly <= 0 || annualRaise <= 0));
}

function renderAnalyticsMetrics(initial, monthly, annualRaise, rate, strategy) {
  const m = document.getElementById('analytics-metrics');
  if (!m) return;
  const pct = fmtPctOption;
  const dimRate = (initial <= 0 && monthly <= 0);

  renderMoneySlots('analytics', initial, monthly, annualRaise);

  // First strategy's own parameters. (Global investment inputs — Initial /
  // Monthly / Annual raise — live in the sidebar; they're not repeated here.)
  const stratParams = strategyParamPillsHtml(strategy, 'strategy');

  // Comparison's parameters: a real strategy's knobs, the Compounded-Cash rate,
  // or nothing for the Custom Target/Growth baselines (those edit inline in the
  // sentence). 'custom-pct' is spiral mode and has no second-strategy params.
  let compParams = '';
  if (analyticsBaseline === 'compounded') compParams = metricSelect('rate', 'Cash interest rate', rate * 100, pct, dimRate);
  else if (analyticsBaseline === 'custom' || analyticsBaseline === 'custom-pct') compParams = '';
  else compParams = strategyParamPillsHtml(analyticsBaseline, 'baseline');

  const sName = escA(analyticsKeyLabel(strategy));
  const cName = escA(analyticsKeyLabel(analyticsBaseline));
  const groups = [
    `<div class="ap-group"><span class="ap-label">With <b>${sName}</b>'s parameters</span>${stratParams || '<span class="ap-none">no parameters</span>'}</div>`,
  ];
  // Spiral mode (custom-pct) has no "vs strategy" — skip the comparison group.
  if (analyticsBaseline !== 'custom-pct') {
    groups.push(`<div class="ap-group"><span class="ap-label">vs <b>${cName}</b>'s parameters</span>${compParams || '<span class="ap-none">no parameters</span>'}</div>`);
  }
  m.innerHTML = groups.join('');
}

// Position the shared #heatmap-tooltip near the cursor (with viewport-edge
// flipping). Used by spiral-mode hover.
function positionSpiralTooltip(tooltip, e) {
  const margin = 14;
  tooltip.style.left = '0px';
  tooltip.style.top  = '0px';
  const r  = tooltip.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  let x = e.clientX + margin;
  let y = e.clientY + margin;
  if (x + r.width  > vw - 8) x = e.clientX - r.width  - margin;
  if (y + r.height > vh - 8) y = e.clientY - r.height - margin;
  tooltip.style.left = Math.max(4, x) + 'px';
  tooltip.style.top  = Math.max(4, y) + 'px';
}

// Render the rich tooltip for a spiral-mode bar hover.
// The "amount" answer is: "if I'd started investing in this year with my
// current params, what's my portfolio worth today?" — we run a fresh
// simulate() from start-of-year → most recent quarter (lazily cached per
// year) and show its final value plus a small SVG line chart of the full
// growth trajectory.
function showSpiralTooltip(tooltip, e, d, threshold) {
  const stratLabel = analyticsKeyLabel(analyticsStrategy);
  const sign       = d.pct >= 0 ? '+' : '';
  const hit        = d.pct >= threshold;
  const hitColor   = hit ? '#00b929' : '#ff2d2e';
  const tag        = d.partial ? ' (YTD)' : '';
  const thrSign    = threshold >= 0 ? '+' : '';
  const thrTxt     = `${thrSign}${threshold}%`;

  // Strategy series for "started investing this year" (built-in or saved cfg).
  let startBalance  = 0;
  let todayValue    = 0;
  let lineChart     = '';
  let yearsLater    = 0;
  let endYearLabel  = '';
  const series = spiralSeriesForYear(d.year);
  if (series && series.length) {
    startBalance  = series[0].value;
    todayValue    = series[series.length - 1].value;
    lineChart     = buildTooltipLineChart(series);
    const endY    = parseInt(series[series.length - 1].date.substring(0, 4));
    yearsLater    = endY - d.year;
    endYearLabel  = String(endY);
  }

  tooltip.innerHTML = `
    <div class="tt-period">${escA(stratLabel)} &middot; STARTED ${d.year}</div>
    <div class="tt-strat">${fmtFull(Math.round(todayValue))}${yearsLater > 0 ? ` <span style="color:var(--text-muted);font-size:calc(11px * var(--ui-scale));font-weight:500">(${yearsLater}y later, ${endYearLabel})</span>` : ''}</div>
    ${lineChart}
    <div class="tt-foot">
      <span>${d.year}${tag} alone: <strong style="color:var(--text)">${sign}${d.pct.toFixed(2)}%</strong></span>
      <span class="tt-dd" style="color:${hitColor}">vs ${thrTxt} ${hit ? '✓' : '✗'}</span>
    </div>
  `;
  tooltip.removeAttribute('hidden');
  positionSpiralTooltip(tooltip, e);
}

// Extract the strategy's quarterly (date, value) pairs from a simulate()
// result. Used by the spiral to get per-year portfolio values.
//
// `simulate()` builds bhPoints / qqqPoints / spyPoints starting from qi = 1
// (it skips the entry quarter), while log includes qi = 0. We normalize by
// prepending the entry-quarter snapshot to the BH variants so every series
// starts at the user's actual starting balance — otherwise per-year YoY math
// downstream would use Q1 of year Y as Y's start instead of Q4 of (Y-1),
// reading as ~9-month growth instead of full-year.
function strategyDateValues(sim, strat) {
  const spec = STRATEGY_REGISTRY[strat] || STRATEGY_REGISTRY['9sig'];
  const arr = sim && sim[spec.pointsKey];
  if (!arr || !arr.length) return [];
  // Normalize each record to { date, value, ...optional state }.
  const pts = arr.map(p => {
    const out = { date: p.date, value: spec.valueOf(p) };
    if (p.state != null) out.state = p.state;
    return out;
  });
  // BH variants skip qi=0 in simulate(); prepend the entry-quarter snapshot
  // so per-year YoY math downstream reads as full years.
  if (spec.prependStart && sim.log && sim.log.length && pts[0].date !== sim.log[0].date) {
    return [{ date: sim.log[0].date, value: sim.log[0].total }, ...pts];
  }
  return pts;
}

// Quarterly (date, value) pairs for the heatmap's currently selected
// baseline. Mirrors strategyDateValues for strategy-shaped baselines and
// adds: 'compounded' (invested-cash growth), 'custom' (flat dollar target),
// 'custom-pct' (per-cell flat target derived from prior cell × (1+pct)).
function baselineDateValues(sim, key, cellBaselineVal, stratSeries) {
  if (!sim) return [];
  if (key === '9sig' || key === 'bh-tqqq' || key === 'bh-qld' || key === 'bh-qqq' || key === 'bh-spy' || key === 'bh-sso' || key === 'bh-spxl' || key === 'bh-sqqq' || key === 'bh-gld' || key === 'bh-soxl' || key === 'bh-soxx' || key === 'bh-soxs' || key === 'bh-psq' || key === 'bh-qid' || key === 'bh-brkb' || key === 'sma') {
    return strategyDateValues(sim, key);
  }
  if (key === 'compounded') {
    return sim.log ? sim.log.map(l => ({ date: l.date, value: l.investedCompounded })) : [];
  }
  // 'custom' (dollar target) or 'custom-pct' (cell-derived target). Both
  // are rendered as a flat horizontal line at the target value.
  if (key === 'custom' || key === 'custom-pct') {
    const target = key === 'custom' ? analyticsCustomTarget : cellBaselineVal;
    if (!Number.isFinite(target) || target <= 0 || !stratSeries || stratSeries.length < 2) return [];
    return [
      { date: stratSeries[0].date,                   value: target },
      { date: stratSeries[stratSeries.length - 1].date, value: target },
    ];
  }
  return [];
}

// Cache for the spiral's full-range simulate() result so that dragging the
// percentage slider (which only changes the colour threshold, not the sim
// inputs) doesn't trigger a fresh simulation each frame.
let _spiralSim = null;
let _spiralSimKey = null;

// Cache for the rendered spiral SVG. When only the threshold changes (slider
// drag), we skip the full SVG rebuild and just repaint the bar colors.
let _spiralRenderKey = null;
let _spiralBarsSel   = null;
let _spiralPoints    = null;

// Per-start-year simulate() cache for the spiral tooltip — computes lazily
// on first hover, reused for repeat hovers. Invalidated when sim params
// change (same key as the full-range sim cache).
let _perYearSims    = new Map();
let _perYearSimsKey = null;

// Read the per-strategy underlying selectors and the 9sig signal-growth
// selector off the side-panel UI. Mirror of the helper in chart.js's render().
function _underlyingAndGrowth() {
  // ulColFromVal is the canonical asset->column mapping (js/saved-configs.js).
  const ulSel = (id) => ulColFromVal((document.getElementById(id) || {}).value);
  // rebalancePeriod is deliberately a plain DOM read here, NOT part of
  // read9sigBaseOpts() — analytics.js has no "editing freezes to canonical
  // quarterly" concept, so it never needs anything but the raw control value.
  const np = ((document.getElementById('select-9sig-period')    || {}).value) || 'quarterly';
  const nineSigCashRate = (+((document.getElementById('select-9sig-cashrate') || {}).value) || 0) / 100;
  const smaCashRate     = (+((document.getElementById('select-sma-cashrate')  || {}).value) || 0) / 100;
  const base = read9sigBaseOpts();
  return {
    sigUlCol: ulSel('select-9sig-underlying'),
    smaUlCol: ulSel('select-sma-underlying'),
    ...base,
    rebalancePeriod: np,
    nineSigTradeCostPct: base.tradeCostPct,
    nineSigCashRate,
    smaCashRate,
  };
}

// Helper for analytics sim sites: run simulate() and (only when the SMA
// strategy is in play either as the heatmap strategy or as its baseline)
// also run simulateSMA() and attach its result. Avoids paying for the SMA
// loop in the common case where it isn't displayed.
// `keys`: the lines the caller draws; the heatmap's two sides when left out.
function _smaParamsForAnalytics(keys) {
  const usesSMA = (keys || [analyticsStrategy, analyticsBaseline]).includes('sma');
  if (!usesSMA) return null;
  const { smaUlCol } = _underlyingAndGrowth();
  return {
    smaAsset:      (document.getElementById('select-sma-asset')  || {}).value || 'qqq',
    smaWindow:     +((document.getElementById('select-sma-window') || {}).value) || 200,
    underlyingCol: smaUlCol,
    ...(typeof readSmaBaseOpts === 'function' ? readSmaBaseOpts() : {}),
  };
}

function _runAnalyticsSim(initial, monthly, rate, entryIdx, exitIdx, annualRaise, opts, keys) {
  // Inject the page-level underlying + qGrowth + rule choices into opts so
  // the main sim runs on whatever the user picked. Caller-provided opts win.
  // `rate` here is the Invested Compounded baseline rate; 9sig and SMA each
  // use their own parked-cash rate (mirrors chart.js render()).
  const _ug = _underlyingAndGrowth();
  const { sigUlCol, qGrowth, crashDropPct, crashLookbackMonths, spikeTriggerPct, rebalancePeriod, cashPct, contribDeployPct, targetFromPrevTarget, buyThrottlePct, parkAsset, spikeResetPct, nineSigTradeCostPct, nineSigCashRate, smaCashRate } = _ug;
  opts = Object.assign({ underlyingCol: sigUlCol, qGrowth, crashDropPct, crashLookbackMonths, spikeTriggerPct, rebalancePeriod, cashPct, contribDeployPct, targetFromPrevTarget, buyThrottlePct, parkAsset, spikeResetPct, tradeCostPct: nineSigTradeCostPct, baselineRate: rate }, opts);
  const sim = simulate(initial, monthly, nineSigCashRate, entryIdx, exitIdx, annualRaise, opts);
  const smaP = _smaParamsForAnalytics(keys);
  if (smaP) {
    const r = simulateSMA(initial, monthly, smaCashRate, entryIdx, exitIdx, annualRaise, smaP);
    sim.smaPoints = r.smaPoints;
  }
  return sim;
}

// ===== Saved-strategy series for the heatmap ==============================
// A saved strategy runs with ITS OWN settings (cfg.params), independent of the
// sidebar — so the grid compares each strategy on the terms it was saved with.
// Parameter strategies (9sig / SMA / B&H / Invested) run synchronously here;
// code strategies go through the sandboxed worker (analyticsCodeRun, async).

// Quarterly (date, value) points for a PARAMETER-based saved config over an
// arbitrary [entryIdx, exitIdx] quarterly range. Side-effect-free: it never
// touches window._editingConfigSim / the custom-worker cache, so it can't
// disturb the live chart. Mirrors saved-configs.js computeConfigSeries' engine
// selection, reusing its global pget / ulColFromVal helpers.
function analyticsConfigPoints(cfg, initial, monthly, rate, annualRaise, entryIdx, exitIdx) {
  if (!cfg || typeof simulate !== 'function') return [];
  const p = cfg.params || {};
  const get = (typeof pget === 'function') ? pget : (pp, id, d) => (pp && id in pp) ? pp[id] : d;
  const ul  = ulColFromVal;
  if (cfg.type === '9sig') {
    const cd = +get(p, 'select-9sig-crashdrop', 30), sp = +get(p, 'select-9sig-spike', 100);
    const opts = {
      qGrowth: (+get(p, 'select-9sig-growth', 9)) / 100 || 0.09,
      underlyingCol: ul(get(p, 'select-9sig-underlying', 'tqqq')),
      crashDropPct: Number.isFinite(cd) ? cd : 30,
      crashLookbackMonths: +get(p, 'select-9sig-crashwin', 24) || 24,
      spikeTriggerPct: Number.isFinite(sp) ? sp : 100,
      rebalancePeriod: get(p, 'select-9sig-period', 'quarterly') || 'quarterly',
      cashPct: (+get(p, 'select-9sig-cash', 40) || 0) / 100,
      contribDeployPct: get(p, 'select-9sig-deploy', '0') === '1' ? 0.5 : (+get(p, 'select-9sig-deploy', '0') || 0) / 100,
      targetFromPrevTarget: ['target', '1'].includes(get(p, 'select-9sig-target-compound', 'holding')),
      buyThrottlePct: +get(p, 'select-9sig-buypower', 90) || 90,
      parkAsset: get(p, 'select-9sig-park-asset', 'cash') || 'cash',
      spikeResetPct: get(p, 'select-9sig-spike-target', 'auto') || 'auto',
      tradeCostPct: +get(p, 'select-9sig-cost', 0) || 0,
    };
    const cashRate = (+get(p, 'select-9sig-cashrate', 4) || 0) / 100;
    const r = simulate(initial, monthly, cashRate, entryIdx, exitIdx, annualRaise, opts);
    return (r.log || []).map(l => ({ date: l.date, value: l.total }));
  }
  if (cfg.type === 'sma') {
    const opts = {
      smaAsset: get(p, 'select-sma-asset', 'qqq') || 'qqq',
      smaWindow: +get(p, 'select-sma-window', 200) || 200,
      underlyingCol: ul(get(p, 'select-sma-underlying', 'tqqq')),
      entryBufferPct: +get(p, 'select-sma-entry-buf', 0) || 0,
      exitBufferPct: +get(p, 'select-sma-exit-buf', 0) || 0,
      rsiOverheatThreshold: +get(p, 'select-sma-rsi-oh', 0) || 0,
      rsiCoolThreshold: +get(p, 'select-sma-rsi-cool', 0) || 0,
      outAsset: get(p, 'select-sma-out-asset', 'cash') || 'cash',
      dcaInMonths: +get(p, 'select-sma-dca-in', 0) || 0,
      dcaToOutMonths: +get(p, 'select-sma-dca-to-out', 0) || 0,
      bgGtfoPct: +get(p, 'select-sma-bg-gtfo', 0) || 0,
      bgAsset: get(p, 'select-sma-bg-asset', 'qqq') || 'qqq',
      bgWindow: +get(p, 'select-sma-bg-window', 0) || 0,
      tradeCostPct: +get(p, 'select-sma-cost', 0) || 0,
      rsiOhWindow: +get(p, 'select-sma-rsi-oh-window', 10) || 10,
      rsiCoolWindow: +get(p, 'select-sma-rsi-cool-window', 10) || 10,
      rebalanceCheck: 'daily',
      confirmBuySteps: +get(p, 'select-sma-confirm-buy', 0) || 0,
      confirmSellSteps: +get(p, 'select-sma-confirm-sell', 0) || 0,
      settleDays: +get(p, 'select-sma-settle', 0) || 0,
    };
    const cashRate = (+get(p, 'select-sma-cashrate', 4) || 0) / 100;
    const r = simulateSMA(initial, monthly, cashRate, entryIdx, exitIdx, annualRaise, opts);
    return (r.smaPoints || []).map(pt => ({ date: pt.date, value: pt.value }));
  }
  if (cfg.type === 'bh') {
    const r = simulate(initial, monthly, 0, entryIdx, exitIdx, annualRaise, {});
    const key = get(p, 'select-bh-underlying', 'tqqq');
    const arr = r[STRATEGY_REGISTRY['bh-' + key].pointsKey];   // the picked fund's own line, by the registry: every fund, where a chain of its own stopped at SPXL
    return (arr || []).map(pt => ({ date: pt.date, value: pt.value }));
  }
  if (cfg.type === 'invested') {
    const irate = (typeof sliderToRate === 'function' ? sliderToRate(+get(p, 'slider-rate', 0)) : 0) / 100;
    const r = simulate(initial, monthly, 0, entryIdx, exitIdx, annualRaise, { baselineRate: irate });
    return (r.log || []).map(l => ({ date: l.date, value: l.investedCompounded }));
  }
  return [];
}

// Cache of code-strategy worker logs, keyed by (cfg code+params, money inputs,
// range). Avoids re-running the sandbox on every rebuild (e.g. switching the
// baseline). Cleared implicitly by key changes.
let _analyticsCodeCache = new Map();
function analyticsCodeCacheKey(cfg, initial, monthly, annualRaise, entryIdx, exitIdx) {
  return [cfg.id, cfg.code || '', JSON.stringify(cfg.params || {}), initial, monthly, annualRaise, entryIdx, exitIdx].join('|');
}
// A sandbox run's answer as (date, value) points; [] when the run failed.
function analyticsCodePoints(msg) {
  if (!msg || !Array.isArray(msg.log)) return [];
  return msg.log
    .filter(r => r && r.date != null && typeof r.value === 'number' && Number.isFinite(r.value))
    .map(r => ({ date: String(r.date), value: r.value }));
}
// Run a CODE-based saved config in the sandboxed worker over [entryIdx, exitIdx]
// and resolve to its (date, value) points. Uses runCustomPreview so the run
// never lands in the live chart's result cache. Resolves [] on error/timeout.
function analyticsCodeRun(cfg, initial, monthly, annualRaise, entryIdx, exitIdx) {
  const ck = analyticsCodeCacheKey(cfg, initial, monthly, annualRaise, entryIdx, exitIdx);
  if (_analyticsCodeCache.has(ck)) return Promise.resolve(_analyticsCodeCache.get(ck));
  return new Promise((resolve) => {
    if (!cfg.code || !String(cfg.code).trim() || typeof runCustomPreview !== 'function' || typeof computeCustomGlobals !== 'function') {
      _analyticsCodeCache.set(ck, []); resolve([]); return;
    }
    const globals = computeCustomGlobals(cfg, { initial, monthly, annualRaise, simEntryIdx: entryIdx, exitIdx });
    runCustomPreview(cfg, {}, globals, (msg, err) => {
      noteOwnMoney(cfg, msg);
      const pts = err ? [] : analyticsCodePoints(msg);
      _analyticsCodeCache.set(ck, pts);
      resolve(pts);
    });
  });
}

// ----- Code strategies, every row at once ---------------------------------
// A heatmap build asks a code strategy for one run per start-year row. Through
// the page's single sandbox worker those go one after another (73 rows of a
// 50 ms strategy: 3.5 s). warmAnalyticsCodeRuns posts them all to a pool of
// sandbox workers instead (fitPool in js/saved-configs.js, one worker per
// spare core) and stores each answer in the cache above, so the row loop that
// follows finds its runs waiting. The workers send back each row's date and
// value alone; the points are the ones analyticsCodeRun would have kept.

// Below this many missing runs the pool is not worth starting: each of its
// workers is handed its own copy of the price data first.
const ANALYTICS_POOL_MIN_RUNS = 8;
//   keys: the build's lines (only saved code strategies are run here)
//   rowRanges: [[entryIdx, exitIdx]] — each row's run
//   isCurrent(): false once a newer build has taken over. The pool is the
//     build's own and is closed at the first answer after that, so a
//     superseded build's runs do not hold up the next one's; nothing is
//     cached from a closed pool (its unanswered runs come back empty).
//   onProgress(runsBack, runsPosted)
// Resolves when every posted run is back or dropped.
async function warmAnalyticsCodeRuns(keys, rowRanges, money, isCurrent, onProgress) {
  const { initial, monthly, annualRaise } = money;
  const codeConfigs = [...new Set(keys)].filter(isCfgKey).map(cfgFromKey)
    .filter(cfg => cfg && cfg.type === 'custom' && cfg.code && String(cfg.code).trim());
  const missing = codeConfigs.flatMap(cfg => rowRanges
    .map(([entryIdx, exitIdx]) => ({ cfg, entryIdx, exitIdx, ck: analyticsCodeCacheKey(cfg, initial, monthly, annualRaise, entryIdx, exitIdx) }))
    .filter(run => !_analyticsCodeCache.has(run.ck)));
  if (missing.length < ANALYTICS_POOL_MIN_RUNS) return;
  const pool = fitPool(buildCustomData());
  let dropped = false, back = 0;
  await Promise.all(missing.map(({ cfg, entryIdx, exitIdx, ck }) => {
    const globals = computeCustomGlobals(cfg, { initial, monthly, annualRaise, simEntryIdx: entryIdx, exitIdx });
    // The row loop reads only each row's value, so that is all the workers send back.
    return pool.run(cfg.code, globals, cfg.params || {}, 'values').then(msg => {
      if (dropped) return;
      if (!isCurrent()) { dropped = true; pool.close(); return; }
      noteOwnMoney(cfg, msg);
      _analyticsCodeCache.set(ck, analyticsCodePoints(msg));
      onProgress(++back, missing.length);
    });
  }));
  if (!dropped) pool.close();
}

// Saved code strategies seen to bring their own deposits (money: "own"), by
// config id. Their value series answers to those deposits, not to the money a
// window's sentence sets, so a return measured against the sentence's money
// would mean nothing (the years-held window gives such a strategy no line).
const _analyticsOwnMoneyIds = new Set();
function noteOwnMoney(cfg, msg) {
  if (msg && msg.money === 'own') _analyticsOwnMoneyIds.add(cfg.id);
}
// True for a saved strategy's key once a run here, or the main chart's own run
// of it, has shown that it brings its own money.
function analyticsBringsOwnMoney(key) {
  if (!isCfgKey(key)) return false;
  const id = key.slice(CFG_KEY_PREFIX.length);
  return _analyticsOwnMoneyIds.has(id) || ((window._customResults || {})[id] || {}).money === 'own';
}

// Synchronous peek at the memoized worker result — the tooltip is built inline
// on hover and cannot await, so a custom strategy can only draw once its run
// has landed in the cache.
function analyticsCodeCached(cfg, initial, monthly, annualRaise, entryIdx, exitIdx) {
  const ck = analyticsCodeCacheKey(cfg, initial, monthly, annualRaise, entryIdx, exitIdx);
  return _analyticsCodeCache.has(ck) ? _analyticsCodeCache.get(ck) : null;
}

// Quarter-aligned value array for any heatmap key over one heatmap row's range.
// Returns a number[] indexed by quarter offset from entryIdx (so cell value =
// arr[exitIdx - entryIdx], and computeMaxDDPrefix works directly on it).
//   ctx: { builtinSim, entryIdx, maxExitIdx, rowDates, initial, monthly, rate, annualRaise }
async function analyticsRowSeries(key, ctx) {
  const { builtinSim, entryIdx, maxExitIdx, rowDates } = ctx;
  const zeros = () => rowDates.map(() => 0);
  let points;
  if (key === 'custom') {
    return rowDates.map(() => analyticsCustomTarget); // flat dollar target line
  } else if (key === 'compounded') {
    points = (builtinSim && builtinSim.log) ? builtinSim.log.map(l => ({ date: l.date, value: l.investedCompounded })) : [];
  } else if (isCfgKey(key)) {
    const cfg = cfgFromKey(key);
    if (!cfg) return zeros();
    points = (cfg.type === 'custom')
      ? await analyticsCodeRun(cfg, ctx.initial, ctx.monthly, ctx.annualRaise, entryIdx, maxExitIdx)
      : analyticsConfigPoints(cfg, ctx.initial, ctx.monthly, ctx.rate, ctx.annualRaise, entryIdx, maxExitIdx);
  } else {
    points = strategyDateValues(builtinSim, key);
  }
  if (!points || !points.length) return zeros();
  const arr = resampleByDate(points, rowDates);
  return arr.map(v => (Number.isFinite(v) ? v : 0));
}

// Quarterly entry/exit index pair for a heatmap cell (startYear, period),
// mirroring getCellSim's anchoring (entry = last quarter of the prior year).
function _cellRange(startYear, period) {
  const endYear = startYear + period - 1;
  let prevYearLast = -1, firstOfStart = -1, lastOfEnd = -1;
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (y === startYear - 1) prevYearLast = i;
    if (y === startYear && firstOfStart === -1) firstOfStart = i;
    if (y === endYear) lastOfEnd = i;
    if (y > endYear) break;
  }
  const entryIdx = prevYearLast >= 0 ? prevYearLast : firstOfStart;
  const exitIdx  = lastOfEnd;
  return (entryIdx < 0 || exitIdx < 0 || exitIdx <= entryIdx) ? null : { entryIdx, exitIdx };
}
// Money inputs (initial / monthly / raise / cash rate) read off the sidebar —
// shared by the tooltip's cfg series builders.
function _analyticsMoneyInputs() {
  return {
    initial: sliderToInitial(+document.getElementById('slider-initial').value),
    monthly: sliderToMonthly(+document.getElementById('slider-monthly').value),
    annualRaise: +document.getElementById('slider-raise').value / 100,
    rate: sliderToRate(+document.getElementById('slider-rate').value) / 100,
  };
}
// (date, value) series for the tooltip's mini line chart. Built-in keys read
// from the shared cell sim; saved PARAMETER configs run their own sim for the
// cell range; saved CODE configs return [] (the worker is async — we skip the
// mini chart for them rather than block the hover).
function analyticsTooltipPoints(key, cellSim, baselineVal, stratSeries, startYear, period, isBaseline) {
  if (isCfgKey(key)) {
    const cfg = cfgFromKey(key);
    if (!cfg) return [];
    const rng = _cellRange(startYear, period);
    if (!rng) return [];
    const m = _analyticsMoneyInputs();
    // Custom code runs in the worker (async), so serve the memoized result;
    // a miss returns [] and the caller kicks off the run + redraws.
    if (cfg.type === 'custom') {
      return analyticsCodeCached(cfg, m.initial, m.monthly, m.annualRaise, rng.entryIdx, rng.exitIdx) || [];
    }
    return analyticsConfigPoints(cfg, m.initial, m.monthly, m.rate, m.annualRaise, rng.entryIdx, rng.exitIdx);
  }
  return isBaseline
    ? baselineDateValues(cellSim, key, baselineVal, stratSeries)
    : strategyDateValues(cellSim, key);
}

// Quarterly entry/exit pair for "started investing in startYear → latest data".
// Mirrors getYearStartSim's anchoring. Used by the spiral (custom-pct) mode for
// saved strategies, which need their own range-scoped sim.
function _yearStartRange(startYear) {
  let entryIdx = -1, firstOfYear = -1;
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (y === startYear - 1) entryIdx = i;
    if (y === startYear && firstOfYear === -1) firstOfYear = i;
    if (y > startYear) break;
  }
  if (entryIdx < 0) entryIdx = firstOfYear;
  const exitIdx = quarterlyData.length - 1;
  return (entryIdx < 0 || exitIdx <= entryIdx) ? null : { entryIdx, exitIdx };
}
// (date, value) series for the spiral when investing from startYear onward.
// Built-in strategies use the cached year-start sim; saved PARAMETER configs run
// their own; saved CODE configs return [] (spiral skips the mini chart for them).
function spiralSeriesForYear(startYear) {
  if (isCfgKey(analyticsStrategy)) {
    const cfg = cfgFromKey(analyticsStrategy);
    if (!cfg || cfg.type === 'custom') return [];
    const rng = _yearStartRange(startYear);
    if (!rng) return [];
    const m = _analyticsMoneyInputs();
    return analyticsConfigPoints(cfg, m.initial, m.monthly, m.rate, m.annualRaise, rng.entryIdx, rng.exitIdx);
  }
  const startSim = getYearStartSim(startYear);
  return startSim ? strategyDateValues(startSim, analyticsStrategy) : [];
}

// Per-(startYear, period) simulate() cache for the heatmap-cell tooltip.
// Populated lazily on first hover of each cell, reused after that.
let _cellSims    = new Map();
let _cellSimsKey = null;

// Run simulate() for a heatmap cell's exact (startYear, period) range and
// cache the result. Cell entries are anchored at "start of startYear" (= end
// of previous year's last quarter) through end of (startYear + period - 1).
function getCellSim(startYear, period) {
  const initial      = sliderToInitial(+document.getElementById('slider-initial').value);
  const monthly      = sliderToMonthly(+document.getElementById('slider-monthly').value);
  const annualRaise  = +document.getElementById('slider-raise').value / 100;
  const rate         = sliderToRate(+document.getElementById('slider-rate').value) / 100;

  const smaP = _smaParamsForAnalytics();
  const _ug = _underlyingAndGrowth();
  const key = JSON.stringify({ initial, monthly, rate, annualRaise, sma: smaP, ul: _ug.sigUlCol, qg: _ug.qGrowth, cd: _ug.crashDropPct, cw: _ug.crashLookbackMonths, sp: _ug.spikeTriggerPct, np: _ug.rebalancePeriod, ch: _ug.cashPct, dp: _ug.contribDeployPct, tc: _ug.targetFromPrevTarget, ncr: _ug.nineSigCashRate, scr: _ug.smaCashRate, nbp: _ug.buyThrottlePct, pa: _ug.parkAsset, srp: _ug.spikeResetPct, ntc: _ug.nineSigTradeCostPct });
  if (_cellSimsKey !== key) {
    _cellSims    = new Map();
    _cellSimsKey = key;
  }
  const cellKey = startYear + ':' + period;
  if (_cellSims.has(cellKey)) return _cellSims.get(cellKey);

  const endYear = startYear + period - 1;
  let prevYearLast = -1, firstOfStart = -1, lastOfEnd = -1;
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (y === startYear - 1) prevYearLast = i;
    if (y === startYear && firstOfStart === -1) firstOfStart = i;
    if (y === endYear) lastOfEnd = i;
    if (y > endYear) break;
  }
  const entryIdx = prevYearLast >= 0 ? prevYearLast : firstOfStart;
  const exitIdx  = lastOfEnd;
  if (entryIdx < 0 || exitIdx < 0 || exitIdx <= entryIdx) return null;

  const sim = _runAnalyticsSim(initial, monthly, rate, entryIdx, exitIdx, annualRaise, {});
  _cellSims.set(cellKey, sim);
  return sim;
}

// Run simulate() from "start of `startYear`" to the latest available
// quarter, with the user's current sliders. Lazy + cached.
function getYearStartSim(startYear) {
  const initial      = sliderToInitial(+document.getElementById('slider-initial').value);
  const monthly      = sliderToMonthly(+document.getElementById('slider-monthly').value);
  const annualRaise  = +document.getElementById('slider-raise').value / 100;
  const rate         = sliderToRate(+document.getElementById('slider-rate').value) / 100;

  const smaP = _smaParamsForAnalytics();
  const _ug = _underlyingAndGrowth();
  const key = JSON.stringify({ initial, monthly, rate, annualRaise, sma: smaP, ul: _ug.sigUlCol, qg: _ug.qGrowth, cd: _ug.crashDropPct, cw: _ug.crashLookbackMonths, sp: _ug.spikeTriggerPct, np: _ug.rebalancePeriod, ch: _ug.cashPct, dp: _ug.contribDeployPct, tc: _ug.targetFromPrevTarget, ncr: _ug.nineSigCashRate, scr: _ug.smaCashRate, nbp: _ug.buyThrottlePct, pa: _ug.parkAsset, srp: _ug.spikeResetPct, ntc: _ug.nineSigTradeCostPct });
  if (_perYearSimsKey !== key) {
    _perYearSims    = new Map();
    _perYearSimsKey = key;
  }
  if (_perYearSims.has(startYear)) return _perYearSims.get(startYear);

  // Entry: last quarter of (startYear - 1) (= start of startYear), or first
  // quarter of startYear if no prior year exists.
  let entryIdx = -1;
  let firstOfYear = -1;
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (y === startYear - 1) entryIdx = i;
    if (y === startYear && firstOfYear === -1) firstOfYear = i;
    if (y > startYear) break;
  }
  if (entryIdx < 0) entryIdx = firstOfYear;
  if (entryIdx < 0) return null;
  const exitIdx = quarterlyData.length - 1;
  if (exitIdx <= entryIdx) return null;

  const sim = _runAnalyticsSim(initial, monthly, rate, entryIdx, exitIdx, annualRaise, {});
  _perYearSims.set(startYear, sim);
  return sim;
}

// Spiral tooltip's mini chart. Top strip is a per-year YoY bar chart
// (positive bars rise above the 0% baseline, negative drop below — bar
// height proportional to |YoY %|). Bottom is the actual portfolio line
// over time, with start/end value labels pinned at the line endpoints.
function buildTooltipLineChart(series, opts) {
  opts = opts || {};
  const width  = opts.width  || 340;
  const height = opts.height || 168; // larger to fit the bigger fonts
  // Optional second series rendered as a dashed muted line — used by the
  // heatmap tooltip to overlay the comparison baseline (e.g. compounded
  // cash, B&H SPY, custom target) on top of the strategy line so the user
  // can eyeball the relationship instead of just reading the ratio number.
  const baselineSeries = opts.baselineSeries || null;
  if (!series || series.length < 2) return '';

  // Group series by year → {year, startIdx, endIdx, startVal, endVal, pct}.
  const yearGroups = [];
  let cur = null;
  for (let i = 0; i < series.length; i++) {
    const y = parseInt(series[i].date.substring(0, 4));
    if (!cur || cur.year !== y) {
      cur = { year: y, startIdx: i, endIdx: i, startVal: series[i].value, endVal: series[i].value };
      yearGroups.push(cur);
    } else {
      cur.endIdx = i;
      cur.endVal = series[i].value;
    }
  }
  // YoY base is the *previous* year's last value (≈ Dec 31 prev year, which
  // is "start of this year"). Without this, the first rendered year would
  // measure Q1→Q4 only and undercount the full-year growth. The first group
  // (often just the prepended entry-quarter snapshot) has no prior year, so
  // it falls back to its own startVal — that group is then filtered out
  // below since rendering a single-point year as a bar is meaningless.
  yearGroups.forEach((g, i) => {
    const prev = yearGroups[i - 1];
    const base = prev ? prev.endVal : g.startVal;
    g.pct = base > 0 ? (g.endVal / base - 1) * 100 : 0;
  });

  // Layout: top bar-chart strip, gap, then line chart, then x-axis labels.
  const padX        = 4;
  const barTop      = 10;
  const barH        = 36;
  const baselineY   = barTop + barH / 2;        // 0% line in bar strip
  const lineTop     = barTop + barH + 10;       // breathing space
  const xAxisH      = 18;                       // strip reserved for year labels
  const lineBot     = height - xAxisH - 2;
  const lineH       = lineBot - lineTop;

  const w   = width - padX * 2;
  const dx  = w / (series.length - 1);
  const xAt = i => padX + i * dx;

  // Bars scaled to the largest |YoY %| seen (capped at 200 to keep extreme
  // years from collapsing all other bars).
  let maxAbsPct = 1;
  for (const g of yearGroups) {
    const a = Math.abs(g.pct);
    if (a > maxAbsPct) maxAbsPct = a;
  }
  maxAbsPct = Math.min(maxAbsPct, 200);
  const halfBarSpace = barH / 2 - 3;
  const barScale     = halfBarSpace / maxAbsPct;

  let bars = '';
  let barLabels = '';
  for (let i = 0; i < yearGroups.length; i++) {
    const g     = yearGroups[i];
    const prev  = yearGroups[i - 1];
    const next  = yearGroups[i + 1];
    // Don't paint a bar for the entry-quarter snapshot group (one data point,
    // no prior year, used only as the YoY baseline for the next year).
    if (i === 0 && g.startIdx === g.endIdx) continue;
    // Left edge: midpoint between previous year's last sample and this
    // year's first sample, or chart's left edge if this is the first year.
    const xLeft  = prev ? (xAt(prev.endIdx) + xAt(g.startIdx)) / 2 : xAt(0);
    // Right edge: midpoint between this year's last sample and next year's
    // first sample, or chart's right edge if this is the final year.
    const xRight = next ? (xAt(g.endIdx) + xAt(next.startIdx)) / 2 : xAt(series.length - 1);
    // Tiny 1px gap between adjacent bars so the histogram reads as discrete
    // years instead of one continuous strip.
    const bw     = Math.max(0.5, xRight - xLeft - 1);

    const mag      = Math.min(Math.abs(g.pct), 200);
    const bh       = mag * barScale;
    const positive = g.pct >= 0;
    const by       = positive ? baselineY - bh : baselineY;
    const fill     = positive ? '#00b929' : '#ff2d2e';
    bars += `<rect x="${xLeft.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${fill}"/>`;

    if (bw > 22) {
      const lbl   = (positive ? '+' : '') + Math.round(g.pct) + '%';
      const cx    = (xLeft + xRight) / 2;
      const ly    = positive ? Math.max(9, by - 2)
                             : Math.min(barTop + barH - 1, by + bh + 9);
      const color = positive ? '#86efac' : '#fca5a5';
      barLabels += `<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono" font-size="9" font-weight="600" fill="${color}" stroke="rgba(255,255,255,0.97)" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${lbl}</text>`;
    }
  }

  // 0% baseline through the bar strip.
  const baseline = `<line x1="${padX}" y1="${baselineY.toFixed(1)}" x2="${(width - padX).toFixed(1)}" y2="${baselineY.toFixed(1)}" stroke="rgba(56,56,116,0.14)" stroke-width="0.5"/>`;

  // Line chart of portfolio value across the same x-range. The y-scale
  // expands to include the baseline series too so both lines fit cleanly.
  let mn = Infinity, mx = -Infinity;
  for (const p of series) {
    if (p.value < mn) mn = p.value;
    if (p.value > mx) mx = p.value;
  }
  if (baselineSeries && baselineSeries.length) {
    for (const p of baselineSeries) {
      if (Number.isFinite(p.value)) {
        if (p.value < mn) mn = p.value;
        if (p.value > mx) mx = p.value;
      }
    }
  }
  if (mx <= mn) mx = mn + 1;
  const yLineAt = v => lineTop + (1 - (v - mn) / (mx - mn)) * lineH;

  let line = '';
  for (let i = 0; i < series.length; i++) {
    line += (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yLineAt(series[i].value).toFixed(1) + ' ';
  }
  const area = `M${xAt(0).toFixed(1)},${lineBot.toFixed(1)} ` + line.replace(/^M/, 'L') + `L${xAt(series.length - 1).toFixed(1)},${lineBot.toFixed(1)} Z`;

  // Baseline overlay: dashed muted line spanning the same x-range. Aligned by
  // DATE, not index — a custom strategy logs on its own cadence while built-ins
  // are quarterly, so index matching silently degraded the baseline to a flat
  // line whenever a custom strategy was on either side of the comparison.
  // Start / end markers + value labels at the line endpoints. Decide whether
  // to place each label above or below the dot based on which side has more
  // breathing room (so labels don't crash into the bar strip or the bottom).
  // We need the strategy endpoint Y *first* so the baseline label below can
  // dodge it when the two endpoint values are close together.
  const startX = xAt(0),                     startY = yLineAt(series[0].value);
  const endX   = xAt(series.length - 1),     endY   = yLineAt(series[series.length - 1].value);
  const labelAbove = (cy) => cy - lineTop > lineH * 0.45;
  const stratLabelAbove = labelAbove(endY);
  const startLabelY = labelAbove(startY) ? startY - 6 : startY + 12;
  const endLabelY   = stratLabelAbove    ? endY   - 6 : endY   + 12;

  let baselinePath = '';
  let baselineEndLabel = '';
  if (baselineSeries && baselineSeries.length) {
    let bPath = '';
    const dated = baselineSeries.filter(b => b && b.date != null && Number.isFinite(b.value));
    if (dated.length > 1 && series[0] && series[0].date != null) {
      // Step through the baseline in lockstep with the strategy's dates,
      // carrying the last known value forward between baseline samples.
      let bi = 0;
      for (let i = 0; i < series.length; i++) {
        const d = series[i].date;
        while (bi + 1 < dated.length && dated[bi + 1].date <= d) bi++;
        if (dated[bi].date > d) continue;      // baseline starts later than the strategy
        bPath += (bPath === '' ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yLineAt(dated[bi].value).toFixed(1) + ' ';
      }
    } else if (baselineSeries.length === series.length) {
      for (let i = 0; i < baselineSeries.length; i++) {
        const v = baselineSeries[i].value;
        if (!Number.isFinite(v)) continue;
        bPath += (bPath === '' ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yLineAt(v).toFixed(1) + ' ';
      }
    } else {
      // Genuinely a flat target (custom $ / % baselines carry no dates).
      const v = baselineSeries[baselineSeries.length - 1].value;
      if (Number.isFinite(v)) {
        const yy = yLineAt(v).toFixed(1);
        bPath = `M${xAt(0).toFixed(1)},${yy} L${xAt(series.length - 1).toFixed(1)},${yy}`;
      }
    }
    if (bPath) {
      baselinePath = `<path d="${bPath}" fill="none" stroke="rgba(56,56,116,0.55)" stroke-width="1.2" stroke-dasharray="3,3"/>`;
      // Dollar-value tag pinned at the right end of the dashed line — shows
      // the baseline's endpoint value so the user can compare it against the
      // strategy's end value at a glance. To avoid collision with the
      // strategy's endpoint label when the two endpoints are vertically close,
      // we anchor the baseline label on the OPPOSITE side of its dot (and
      // further left horizontally) — the two labels never overlap.
      const lastV = baselineSeries[baselineSeries.length - 1].value;
      if (Number.isFinite(lastV)) {
        const yEndB = yLineAt(lastV);
        const xEndB = xAt(series.length - 1);
        const endpointsClose = Math.abs(yEndB - endY) < 26;
        // Default: 4px above. On collision: flip to the side opposite the
        // strategy label, with an extra 4px buffer.
        let yLbl;
        if (endpointsClose) {
          // Baseline goes on the opposite side from strategy's label.
          yLbl = stratLabelAbove ? yEndB + 14 : yEndB - 8;
        } else {
          yLbl = yEndB - 4;
        }
        // Also shift baseline label further left so its right edge ends before
        // the strategy label's right edge (strategy is anchored at xEnd-15).
        const xLbl = xEndB - 18;
        baselineEndLabel = `<text x="${xLbl.toFixed(1)}" y="${yLbl.toFixed(1)}" text-anchor="end" font-family="JetBrains Mono" font-size="11" font-weight="600" fill="rgba(56,56,116,0.85)" stroke="rgba(255,255,255,0.98)" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${fmtFull(Math.round(lastV))}</text>`;
      }
    }
  }
  const startTxt = fmtFull(Math.round(series[0].value));
  const endTxt   = fmtFull(Math.round(series[series.length - 1].value));
  const endpoints = `
    <circle cx="${startX.toFixed(1)}" cy="${startY.toFixed(1)}" r="2.6" fill="#8676ff"/>
    <circle cx="${endX.toFixed(1)}"   cy="${endY.toFixed(1)}"   r="2.6" fill="#8676ff"/>
    <text x="${(startX + 4).toFixed(1)}" y="${startLabelY.toFixed(1)}" text-anchor="start" font-family="JetBrains Mono" font-size="12" font-weight="700" fill="#383874" stroke="rgba(255,255,255,0.98)" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${startTxt}</text>
    <text x="${(endX - 15).toFixed(1)}"  y="${endLabelY.toFixed(1)}"   text-anchor="end"   font-family="JetBrains Mono" font-size="12" font-weight="700" fill="#383874" stroke="rgba(255,255,255,0.98)" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${endTxt}</text>
  `;

  // X-axis: year labels under each bar. Show every label when there's room
  // (≤ ~10 years), otherwise sample every Nth label and always include the
  // last so the right edge is anchored.
  const renderableYears = yearGroups.filter((g, i) => !(i === 0 && g.startIdx === g.endIdx));
  const xAxisLabelStep  = Math.max(1, Math.ceil(renderableYears.length / 10));
  const xAxisY          = lineBot + 13;
  let xAxis = '';
  renderableYears.forEach((g, i) => {
    const isLast = (i === renderableYears.length - 1);
    if (i % xAxisLabelStep !== 0 && !isLast) return;
    const cx = (xAt(g.startIdx) + xAt(g.endIdx)) / 2;
    xAxis += `<text x="${cx.toFixed(1)}" y="${xAxisY.toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono" font-size="9" fill="rgba(122,122,166,0.85)" stroke="rgba(255,255,255,0.96)" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke">${g.year}</text>`;
  });
  // Subtle x-axis baseline.
  const xAxisLine = `<line x1="${padX}" y1="${(lineBot + 1).toFixed(1)}" x2="${(width - padX).toFixed(1)}" y2="${(lineBot + 1).toFixed(1)}" stroke="rgba(122,122,166,0.18)" stroke-width="0.5"/>`;

  return `<svg class="tt-line-chart" width="${width}" height="${height}" style="display:block;margin:6px 0">
    ${bars}
    ${baseline}
    <path d="${area}" fill="rgba(134,118,255,0.18)"/>
    ${baselinePath}
    <path d="${line}" fill="none" stroke="#8676ff" stroke-width="1.5"/>
    ${barLabels}
    ${baselineEndLabel}
    ${endpoints}
    ${xAxisLine}
    ${xAxis}
  </svg>`;
}

function getSpiralSim(initial, monthly, rate, annualRaise, opts) {
  const smaP = _smaParamsForAnalytics();
  const _ug  = _underlyingAndGrowth();
  const key = JSON.stringify({
    initial, monthly, rate, annualRaise,
    sma: smaP,
    ul: _ug.sigUlCol,
    qg: _ug.qGrowth,
    cd: _ug.crashDropPct,
    cw: _ug.crashLookbackMonths,
    sp: _ug.spikeTriggerPct,
    np: _ug.rebalancePeriod,
    ch: _ug.cashPct, dp: _ug.contribDeployPct, ncr: _ug.nineSigCashRate, scr: _ug.smaCashRate, nbp: _ug.buyThrottlePct, pa: _ug.parkAsset, srp: _ug.spikeResetPct, ntc: _ug.nineSigTradeCostPct,
  });
  if (_spiralSimKey === key && _spiralSim) return _spiralSim;
  _spiralSim    = _runAnalyticsSim(initial, monthly, rate, 0, quarterlyData.length - 1, annualRaise, opts);
  _spiralSimKey = key;
  return _spiralSim;
}

// Spiral chart for "Custom Growth (% per year)" mode. Uses D3 with the
// canonical "spiral path + getPointAtLength" technique (Stack Overflow's
// reference implementation): build a smooth radial spiral as a single SVG
// path, then walk along it placing one rect per data point at the right
// angle. One bar per year: the year-over-year change in the *first trading
// day's price* of the chosen strategy's underlying asset. Oldest year at
// the center, newest at the outer edge.
//
// Renders directly into `#analytics-heatmap` (mutates the DOM).
function renderSpiralChart(sim, seriesOverride) {
  const grid = document.getElementById('analytics-heatmap');
  if (!grid) return;
  if (typeof d3 === 'undefined') {
    grid.innerHTML = '<div class="spiral-loading">D3 still loading — try again in a moment.</div>';
    return;
  }

  // Fast path: if the underlying sim, strategy, and DOM SVG are still the
  // same as the last render, ONLY the threshold can have changed. In that
  // case we just repaint the bar fills against the new threshold — no rebuild,
  // no resampling, no DOM churn. Makes the slider feel instant.
  const renderKey  = _spiralSimKey + '|' + analyticsStrategy;
  const stillMounted = grid.querySelector('.spiral-svg');
  if (renderKey === _spiralRenderKey && _spiralBarsSel && stillMounted) {
    const t = analyticsCustomGrowthPct;
    _spiralBarsSel.style('fill', d => d.pct >= t ? '#00b929' : '#ff2d2e');
    return;
  }

  // Strategy's quarterly (date, value) series. Built-in strategies read from the
  // precomputed full-range sim; saved strategies pass a precomputed override.
  const series = (seriesOverride && seriesOverride.length) ? seriesOverride : strategyDateValues(sim, analyticsStrategy);
  if (!series.length) {
    grid.innerHTML = '<div class="spiral-loading">Not enough data for this strategy.</div>';
    return;
  }

  // Build year → strategy value at end of year. Each year's last quarterly
  // entry wins (Q4 close = Dec 31), so this captures end-of-year portfolio
  // value. For the in-progress latest year, the "end" is whatever the most
  // recent quarterly snapshot is (partial-YTD).
  const yearEndValue = new Map();
  for (const item of series) {
    const y = parseInt(item.date.substring(0, 4));
    yearEndValue.set(y, item.value);
  }
  const years = Array.from(yearEndValue.keys()).sort((a, b) => a - b);

  // One bar per year (skip the first, no prior year-end to compare against).
  // Each bar is labeled with the year it measures: bar "2025" = growth from
  // start of 2025 to start of 2026 (= Dec 31 2024 portfolio → Dec 31 2025).
  // The latest in-progress year compares Dec 31 last-year → most recent
  // quarterly snapshot, so it reads as partial-YTD.
  const lastSeriesEntry = series[series.length - 1];
  const lastMonth = parseInt(lastSeriesEntry.date.substring(5, 7));
  const lastDay   = parseInt(lastSeriesEntry.date.substring(8, 10));
  const latestYearComplete = (lastMonth === 12 && lastDay >= 28);

  const points = [];
  for (let i = 1; i < years.length; i++) {
    const yPrev = years[i - 1], yCur = years[i];
    const startV = yearEndValue.get(yPrev);
    const endV   = yearEndValue.get(yCur);
    if (!(startV > 0 && endV > 0)) continue;
    const isLast = (i === years.length - 1);
    points.push({
      year:      yCur,
      pct:       (endV / startV - 1) * 100,
      prevPrice: startV, // strategy value at start of yCur
      price:     endV,   // strategy value at end of yCur (or latest, if partial)
      partial:   isLast && !latestYearComplete,
    });
  }
  if (!points.length) {
    grid.innerHTML = '<div class="spiral-loading">Not enough data.</div>';
    return;
  }

  // Mount point — fill the existing heatmap container.
  grid.innerHTML = '<div class="spiral-wrap"></div>';
  const wrap   = grid.querySelector('.spiral-wrap');
  const w      = wrap.clientWidth  || 600;
  const h      = wrap.clientHeight || 600;
  const size   = Math.max(300, Math.min(w, h));
  const r      = size / 2 - 40;

  // Spiral params: oldest at center, exactly 4 full turns clockwise so the
  // path ends at 12 o'clock (the latest year sits at the top of the figure).
  const start       = 0;
  const end         = 2.0;
  const numSpirals  = 4;
  // Negative angle → wind in the opposite direction. With d3.lineRadial's
  // angle convention (0 at 12 o'clock, positive = one direction), negating
  // here flips the spiral's progression so chronological order (oldest at
  // center → newest at outer edge) winds clockwise as viewed on screen.
  const theta       = (rr) => -numSpirals * Math.PI * rr;
  const radius      = d3.scaleLinear().domain([start, end]).range([40, r]);

  const svg = d3.select(wrap).append('svg')
    .attr('width', size)
    .attr('height', size)
    .attr('class', 'spiral-svg');
  const g = svg.append('g')
    .attr('transform', `translate(${size / 2},${size / 2})`);

  // Draw the underlying spiral as a path so we can walk along it.
  const samples    = d3.range(start, end + 0.001, (end - start) / 1000);
  const spiralLine = d3.lineRadial()
    .curve(d3.curveCardinal)
    .angle(theta)
    .radius(radius);
  const path = g.append('path')
    .datum(samples)
    .attr('id', 'spiral-guide')
    .attr('d', spiralLine)
    .style('fill', 'none')
    .style('stroke', 'rgba(122,122,166,0.18)')
    .style('stroke-width', 1);

  const spiralLength = path.node().getTotalLength();
  const N            = points.length;
  const barWidth = 48;

  // Compressed height range with a log curve, so a +200% year isn't
  // visually 10× a +20% year — they read as the same "kind of bar" with
  // a small magnitude hint.
  const minBarH  = 18;
  const maxBarH  = 41;
  const logCap   = Math.log1p(200);
  const heightFor = (pctMag) => minBarH + (Math.log1p(Math.min(pctMag, 200)) / logCap) * (maxBarH - minBarH);
  const threshold = analyticsCustomGrowthPct;

  // Build each bar as a *polygon that follows the actual spiral segment*.
  // For each bar we sample the spiral guide path at several points across
  // the bar's arc-length width, push each sample perpendicular to the local
  // tangent by ±height/2, and connect them as a closed polygon. The bar's
  // centerline therefore traces the spiral exactly, and the inner/outer
  // edges stay parallel to the spiral even on the tightly-wound inner turns.
  const SAMPLES_PER_BAR = 6;

  // Sample the spiral path with linear extrapolation past either endpoint —
  // ensures bars at the very start or end (e.g. the latest year sitting at
  // 12 o'clock) render as complete polygons instead of collapsing because
  // their out-of-range samples got clamped to the same endpoint.
  function spiralPointAt(lp) {
    if (lp >= 0 && lp <= spiralLength) return path.node().getPointAtLength(lp);
    if (lp > spiralLength) {
      const end  = path.node().getPointAtLength(spiralLength);
      const back = path.node().getPointAtLength(Math.max(0, spiralLength - 1));
      const overshoot = lp - spiralLength;
      return { x: end.x + (end.x - back.x) * overshoot, y: end.y + (end.y - back.y) * overshoot };
    }
    // lp < 0
    const start = path.node().getPointAtLength(0);
    const fwd   = path.node().getPointAtLength(Math.min(spiralLength, 1));
    return { x: start.x + (start.x - fwd.x) * (-lp), y: start.y + (start.y - fwd.y) * (-lp) };
  }

  const bars = g.selectAll('path.spiral-bar')
    .data(points)
    .enter()
    .append('path')
    .attr('class', 'spiral-bar')
    .each(function (d, i) {
      const linePer = N > 1 ? (i / (N - 1)) * spiralLength : 0;
      const pos     = path.node().getPointAtLength(linePer);
      const ahead   = path.node().getPointAtLength(Math.min(linePer + 1, spiralLength));
      d.x = pos.x;
      d.y = pos.y;
      d.a = Math.atan2(ahead.y - pos.y, ahead.x - pos.x) * 180 / Math.PI;
      d.dist = Math.hypot(pos.x, pos.y) || 1;
      d.linePer = linePer;
    })
    .attr('d', d => {
      const h     = heightFor(Math.abs(d.pct));
      const halfH = h / 2;
      // Sample the spiral guide across the bar's arc-length range, using
      // linear extrapolation past either endpoint so the start/end bars are
      // complete polygons (no collapse on out-of-range clamping).
      const inner = []; // edge facing the spiral center
      const outer = []; // edge facing outward
      for (let s = 0; s <= SAMPLES_PER_BAR; s++) {
        const t  = (s / SAMPLES_PER_BAR - 0.5) * barWidth; // -halfBar..+halfBar
        const lp = d.linePer + t;
        const p  = spiralPointAt(lp);
        const q  = spiralPointAt(lp + 0.75);
        const tx = q.x - p.x, ty = q.y - p.y;
        const tlen = Math.hypot(tx, ty) || 1;
        // Perpendicular to the local tangent (rotate +90°).
        let nx = -ty / tlen;
        let ny =  tx / tlen;
        // Make sure nx,ny points OUTWARD (radially away from origin) so
        // "outer" stays consistent across the bar (otherwise the polygon
        // self-intersects when the spiral curves heavily).
        const radDot = nx * p.x + ny * p.y;
        if (radDot < 0) { nx = -nx; ny = -ny; }
        outer.push([p.x + nx * halfH, p.y + ny * halfH]);
        inner.push([p.x - nx * halfH, p.y - ny * halfH]);
      }
      let pathD = `M ${outer[0][0].toFixed(2)} ${outer[0][1].toFixed(2)}`;
      for (let k = 1; k < outer.length; k++) pathD += ` L ${outer[k][0].toFixed(2)} ${outer[k][1].toFixed(2)}`;
      for (let k = inner.length - 1; k >= 0; k--) pathD += ` L ${inner[k][0].toFixed(2)} ${inner[k][1].toFixed(2)}`;
      return pathD + ' Z';
    })
    .style('fill', d => d.pct >= threshold ? '#00b929' : '#ff2d2e')
    .style('stroke', 'none')
    .attr('data-year', d => d.year)
    .attr('data-pct',  d => d.pct.toFixed(2));

  // Custom rich tooltip on hover (same .tt-* classes as the heatmap grid
  // tooltip) — appears instantly, follows the cursor.
  const tooltip = document.getElementById('heatmap-tooltip');
  if (tooltip) {
    bars
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) { showSpiralTooltip(tooltip, event, d, threshold); })
      .on('mousemove',  function (event)    { if (!tooltip.hasAttribute('hidden')) positionSpiralTooltip(tooltip, event); })
      .on('mouseleave', function ()         { tooltip.setAttribute('hidden', ''); });
  }

  // Percent text *inside* each bar — small and bold, white for contrast on
  // green/red. Same tangent-rotation + auto-flip logic as year labels.
  g.selectAll('text.spiral-pct')
    .data(points)
    .enter()
    .append('text')
    .attr('class', 'spiral-pct')
    .attr('x', d => d.x)
    .attr('y', d => d.y)
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'middle')
    .style('font', '700 8.4px "JetBrains Mono", monospace')
    .style('fill', '#ffffff')
    .style('pointer-events', 'none')
    .attr('transform', d => {
      const flip = d.a > 90 || d.a < -90;
      return `rotate(${flip ? d.a + 180 : d.a},${d.x},${d.y})`;
    })
    .text(d => (d.pct >= 0 ? '+' : '') + Math.round(d.pct) + '%');

  // Per-bar year labels. Each label sits just outside its bar along the
  // *radial-outward* direction (computed directly from origin → bar vector),
  // so labels always end up on the side facing away from the spiral center
  // — including the last year, which sits above the figure's top. The
  // rotation matches the local tangent so labels read "along" the spiral,
  // and we auto-flip 180° on the back half of each turn so no label ends up
  // upside-down.
  g.selectAll('text.spiral-year')
    .data(points)
    .enter()
    .append('text')
    .attr('class', 'spiral-year')
    .each(function (d) {
      const dist   = Math.hypot(d.x, d.y) || 1;
      const offset = heightFor(Math.abs(d.pct)) / 2 + 9;
      d.tx = d.x + (d.x / dist) * offset;
      d.ty = d.y + (d.y / dist) * offset;
    })
    .attr('x', d => d.tx)
    .attr('y', d => d.ty)
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'middle')
    .style('font', '8.4px "JetBrains Mono", monospace')
    .style('fill', 'rgba(122,122,166,0.75)')
    .style('pointer-events', 'none')
    .attr('transform', d => {
      const flip = d.a > 90 || d.a < -90;
      return `rotate(${flip ? d.a + 180 : d.a},${d.tx},${d.ty})`;
    })
    .text(d => d.year);

  // Cache the rendered chart so the next slider-only change can repaint
  // colors instead of rebuilding from scratch.
  _spiralRenderKey = renderKey;
  _spiralBarsSel   = bars;
  _spiralPoints    = points;
}

// WCAG relative luminance / contrast ratio, used to pick and then dim the
// heatmap's cell text. Module-level so the per-cell loop isn't rebuilding them
// thousands of times.
const _wcagLum = (c) => {
  const s = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
};
const _wcagRatio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// The heat colour of a ratio among the ratios on show, as [r, g, b]: the heatmap's cells, and the daily
// fits' strip (js/daily-fit.js). ld: the ratio's log; minLogD (0 or under) and maxLogD (0 or over): the
// lowest and the highest log on show. A diverging palette anchored at a ratio of 1: red-500 (#ff2d2e) →
// slate-600 (#475569) → green-500 (#00b929), log-spaced, each side reaching its own extreme. A sqrt-based
// curve makes small deviations from the midpoint produce strong visible color shifts — "slight red" and
// "slight green" cells are clearly distinguishable from each other and from the neutral midpoint.
function heatRgb(ld, minLogD, maxLogD) {
  let intensity = 0.5;
  if (ld >= 0 && maxLogD > 0) intensity = 0.5 + 0.5 * (ld / maxLogD);
  else if (ld < 0 && minLogD < 0) intensity = 0.5 - 0.5 * (ld / minLogD);
  intensity = Math.max(0, Math.min(1, intensity));
  const delta = intensity - 0.5;
  const curvedDelta = Math.sign(delta) * Math.pow(Math.abs(delta) * 2, 0.5) * 0.5;
  const t = 0.5 + curvedDelta;
  if (t < 0.5) {
    const u = t * 2;
    return [Math.round(239 + (71 - 239) * u), Math.round(68 + (85 - 68) * u), Math.round(68 + (105 - 68) * u)];
  }
  const u = (t - 0.5) * 2;
  return [Math.round(71 + (34 - 71) * u), Math.round(85 + (197 - 85) * u), Math.round(105 + (94 - 105) * u)];
}

// The heatmap's cells: one per (start year, years held) the data covers.
//   yearMin, yearMax: the start years to keep (null = the data's own end)
//   keys: the lines drawn from them — no cell starts before one's history does
// Null with under two years of data, else
//   cells:   [{ year, period, entryIdx, exitIdx, value }], newest start year first
//   lookup:  'year:period' -> cell
//   periods: [1, 2, …] — the years-held columns
function analyticsCellPlan(yearMin, yearMax, keys) {
  // Year -> first/last quarter index.
  const yearFirst = new Map();
  const yearLast  = new Map();
  for (let i = 0; i < quarterlyData.length; i++) {
    const y = parseInt(quarterlyData[i][0].substring(0, 4));
    if (!yearFirst.has(y)) yearFirst.set(y, i);
    yearLast.set(y, i);
  }
  const allYears = Array.from(yearFirst.keys()).sort((a, b) => a - b);
  if (allYears.length < 2) return null;
  const minYear = allYears[0];
  const maxYear = allYears[allYears.length - 1];
  const periods = [];
  for (let p = 1; p <= (maxYear - minYear); p++) periods.push(p);
  // Row filter: which start-year rows to draw. Unlike a period-length filter,
  // this directly determines the row set, so the grid visibly shrinks/grows
  // with the slider instead of leaving rows that can't reach a long enough
  // holding period sitting empty.
  const rowMinYear = yearMin != null ? Math.max(minYear, yearMin) : minYear;
  const rowMaxYear = yearMax != null ? Math.min(maxYear, yearMax) : maxYear;

  // Build the list of valid (startYear, period) cells. The row is the year
  // you started investing; the column is "N years later". Entry anchors at
  // the *last trading day of the previous year* — that's effectively the
  // first close of the starting year, matching what a normal person means by
  // "I invested at the start of 2025". For the earliest year in the dataset
  // (no prior year exists), we fall back to the first quarter of the starting
  // year. We include the latest year (maxYear) even when only partial data
  // exists for it — its row will just show fewer columns / partial-year values.
  // Floor entry by the most-restrictive of (selected heatmap strategy,
  // selected heatmap baseline) — and ONLY those. The main chart's legend
  // visibility is independent of the heatmap's range.
  let floorEntryIdx = 0;
  for (const k of keys) {
    if (!k) continue;
    const e = (typeof earliestQIdxOf === 'function') ? earliestQIdxOf(k) : 0;
    if (e > floorEntryIdx) floorEntryIdx = e;
  }

  const cells = [];
  for (let sy = rowMaxYear; sy >= rowMinYear; sy--) {
    for (const p of periods) {
      const endYear = sy + p - 1;
      if (endYear > maxYear) continue;
      if (!yearLast.has(endYear)) continue;
      const entryIdx = (sy > minYear && yearLast.has(sy - 1))
        ? yearLast.get(sy - 1)
        : yearFirst.get(sy);
      if (entryIdx == null) continue;
      if (entryIdx < floorEntryIdx) continue;
      const exitIdx  = yearLast.get(endYear);
      if (exitIdx - entryIdx < 1) continue; // need at least one quarter of span
      cells.push({ year: sy, period: p, entryIdx, exitIdx, value: 0 });
    }
  }
  const lookup = new Map();
  for (const c of cells) lookup.set(c.year + ':' + c.period, c);
  return { cells, lookup, periods, rowMinYear, rowMaxYear };
}

// Runs every line in `keys` once for each start-year row of `cells` and hands
// the row to onRow.
//   keys: heatmap keys (built-in, 'compounded', 'custom', 'cfg:<id>')
//   money: { initial, monthly, rate, annualRaise }
//   isCurrent(): false once a newer build has taken over — the run stops there
//   onProgress(cellsDone, cellsTotal)
//   onRow({ rowCells, entryIdx, rowDates, seriesByKey }): seriesByKey maps each
//     key to its value series, quarter-aligned from the row's entry, so a
//     cell's value is series[cell.exitIdx - entryIdx].
// Resolves true when every row ran, false when it stopped early.
async function analyticsRunRows({ cells, keys, money, isCurrent, onProgress, onRow }) {
  const { initial, monthly, rate, annualRaise } = money;
  // The count shown only climbs: the code strategies' pooled runs fill it
  // first, then the rows catch up underneath it.
  let shownDone = 0;
  const progress = (done) => { shownDone = Math.max(shownDone, done); onProgress(shownDone, cells.length); };
  progress(0);

  // Per-row optimization: every cell with the same start year shares the
  // same entryIdx, and simulate() is forward-only — so one sim from
  // entryIdx → max(exitIdx in row) gives every shorter cell's answer too.
  // Cuts ~2640 sims down to ~88 sims, with each cell sampled at the right
  // quarter offset. Plus simulate's monthly-contribution loops now use the
  // O(1) monthlyByQuarter index, so each sim is also faster.
  const cellsByRow = new Map();
  for (const c of cells) {
    let arr = cellsByRow.get(c.year);
    if (!arr) { arr = []; cellsByRow.set(c.year, arr); }
    arr.push(c);
  }

  // Code strategies first, every row's run at once (warmAnalyticsCodeRuns).
  const rowRanges = [...cellsByRow.values()].map(rowCells => [rowCells[0].entryIdx, Math.max(...rowCells.map(c => c.exitIdx))]);
  await warmAnalyticsCodeRuns(keys, rowRanges, money, isCurrent, (back, posted) => progress(Math.floor(cells.length * back / posted)));
  if (!isCurrent()) return false;

  // The shared built-in sim is only needed when a line is a built-in strategy
  // or the 'compounded' baseline; if every line is saved/custom we skip it.
  const keyNeedsBuiltin = (k) => k === 'compounded' || (!isCfgKey(k) && k !== 'custom' && k !== 'custom-pct');
  const needBuiltinSim = keys.some(keyNeedsBuiltin);
  let processed = 0;
  let rowsProcessed = 0;
  const totalRows = cellsByRow.size;
  for (const [, rowCells] of cellsByRow) {
    const entryIdx = rowCells[0].entryIdx;
    let maxExitIdx = entryIdx;
    for (const c of rowCells) if (c.exitIdx > maxExitIdx) maxExitIdx = c.exitIdx;

    // One built-in sim per row covers every built-in strategy + 'compounded'
    // baseline. Saved strategies run with their own params via
    // analyticsRowSeries — synchronously for parameter strategies, through
    // the sandboxed worker for code strategies (hence the awaits below).
    const sim = needBuiltinSim ? _runAnalyticsSim(initial, monthly, rate, entryIdx, maxExitIdx, annualRaise, {}, keys) : null;
    const rowDates = [];
    for (let i = entryIdx; i <= maxExitIdx; i++) rowDates.push(quarterlyData[i][0]);
    const seriesCtx = { builtinSim: sim, entryIdx, maxExitIdx, rowDates, initial, monthly, rate, annualRaise };

    const seriesByKey = new Map();
    for (const key of keys) {
      seriesByKey.set(key, await analyticsRowSeries(key, seriesCtx));
      if (!isCurrent()) return false;
    }
    onRow({ rowCells, entryIdx, rowDates, seriesByKey });
    processed += rowCells.length;

    rowsProcessed++;
    // Yield once per row instead of per cell — far fewer rAF round-trips
    // than the old chunked-by-30-cells approach.
    progress(processed);
    if (rowsProcessed % 8 === 0 || rowsProcessed === totalRows) {
      await new Promise(r => requestAnimationFrame(r));
      if (!isCurrent()) return false;
    }
  }
  return true;
}

async function buildHeatmap() {
  if (!quarterlyData) return;
  const epoch = ++analyticsBuildEpoch;
  const grid = document.getElementById('analytics-heatmap');
  const progEl = document.getElementById('analytics-progress');
  const progBar = document.getElementById('analytics-progress-bar');
  const progText = document.getElementById('analytics-progress-text');
  // The two sides this build draws, held for its whole run.
  const strat = analyticsStrategy, baseline = analyticsBaseline;

  // Mirror render()'s parameter pull
  const initial = sliderToInitial(+document.getElementById('slider-initial').value);
  const monthly = sliderToMonthly(+document.getElementById('slider-monthly').value);
  const annualRaise = +document.getElementById('slider-raise').value / 100;
  const rate = sliderToRate(+document.getElementById('slider-rate').value) / 100;
  const opts = {};

  renderAnalyticsMetrics(initial, monthly, annualRaise, rate, analyticsStrategy);

  // Spiral mode: run a single full-history simulate() with the user's
  // current params (initial / monthly / raise / cash rate) and feed its
  // strategy-value series into the spiral. The sim is cached by params, so
  // dragging the threshold slider only repaints — no resim.
  if (analyticsBaseline === 'custom-pct') {
    progEl.setAttribute('hidden', '');
    const fullSim = getSpiralSim(initial, monthly, rate, annualRaise, opts);
    // Saved strategies run with their own params over the full history; built-ins
    // read straight off fullSim inside renderSpiralChart.
    let override = null;
    if (isCfgKey(analyticsStrategy)) {
      const cfg = cfgFromKey(analyticsStrategy);
      const lastQ = quarterlyData.length - 1;
      if (cfg) {
        override = (cfg.type === 'custom')
          ? await analyticsCodeRun(cfg, initial, monthly, annualRaise, 0, lastQ)
          : analyticsConfigPoints(cfg, initial, monthly, rate, annualRaise, 0, lastQ);
      } else {
        override = [];
      }
      if (epoch !== analyticsBuildEpoch) return;
    }
    renderSpiralChart(fullSim, override);
    return;
  }

  const plan = analyticsCellPlan(analyticsYearMin, analyticsYearMax, [strat, baseline]);
  if (!plan) { grid.classList.remove('loading'); grid.textContent = 'Not enough data.'; return; }
  const { cells, lookup, periods, rowMinYear, rowMaxYear } = plan;

  // Reuse the existing skeleton if its structure matches the expected cell
  // set — then we don't blow away the previous run's values + colors when
  // the user changes a parameter. The new build overwrites each cell
  // in-place as its sim completes; until then the old colors stay visible.
  const expectedYps = new Set();
  for (const c of cells) expectedYps.add(c.year + ':' + c.period);
  const existingTable = grid.querySelector('table.heatmap-table');
  let canReuse = !!existingTable;
  if (canReuse) {
    const existingTds = existingTable.querySelectorAll('td.heatmap-cell[data-yp]');
    if (existingTds.length !== expectedYps.size) {
      canReuse = false;
    } else {
      for (const td of existingTds) {
        if (!expectedYps.has(td.dataset.yp)) { canReuse = false; break; }
      }
    }
  }
  if (!canReuse) {
    // First open (or structure changed) → render empty skeleton.
    const headerHTML = '<tr><th></th>' + periods.map(p => `<th data-c="${p}">${p}y</th>`).join('') + '</tr>';
    const bodyParts = [];
    for (let sy = rowMaxYear; sy >= rowMinYear; sy--) {
      bodyParts.push(`<tr><th data-r="${sy}">${sy}</th>`);
      for (const p of periods) {
        const c = lookup.get(sy + ':' + p);
        bodyParts.push(c
          ? `<td class="heatmap-cell" data-yp="${sy}:${p}" data-r="${sy}" data-c="${p}"></td>`
          : `<td class="heatmap-cell empty" data-r="${sy}" data-c="${p}"></td>`);
      }
      bodyParts.push('</tr>');
    }
    grid.innerHTML = '<table class="heatmap-table"><thead>' + headerHTML + '</thead><tbody>' + bodyParts.join('') + '</tbody></table>';
  }
  grid.classList.remove('loading');
  // Heatmap-mode rebuild wipes the spiral SVG → invalidate its cache.
  _spiralRenderKey = null;
  _spiralBarsSel   = null;
  _spiralPoints    = null;
  const cellRefs = new Map();
  grid.querySelectorAll('td.heatmap-cell[data-yp]').forEach(td => cellRefs.set(td.dataset.yp, td));

  progEl.removeAttribute('hidden');
  const ran = await analyticsRunRows({
    cells,
    keys: [strat, baseline],
    money: { initial, monthly, rate, annualRaise },
    isCurrent: () => epoch === analyticsBuildEpoch,
    onProgress: (done, total) => {
      progBar.style.width = ((done / total) * 100).toFixed(1) + '%';
      progText.textContent = done + ' / ' + total;
    },
    onRow: ({ rowCells, entryIdx, rowDates, seriesByKey }) => {
    const stratSeries = seriesByKey.get(strat), baseSeries = seriesByKey.get(baseline);
    const ddPrefix    = computeMaxDDPrefix(stratSeries);

    for (const c of rowCells) {
      const offset = c.exitIdx - entryIdx;
      c.value   = stratSeries[offset] || 0;
      const baseline = baseSeries[offset] || 0;
      c.derived = baseline > 0 && c.value > 0 ? c.value / baseline : 0;
      const ddInfo = ddPrefix[offset] || { pct: 0, peakIdx: -1, troughIdx: -1 };
      c.maxDD     = ddInfo.pct;
      c.ddPeak    = (ddInfo.peakIdx   >= 0 && rowDates[ddInfo.peakIdx])   || null;
      c.ddTrough  = (ddInfo.troughIdx >= 0 && rowDates[ddInfo.troughIdx]) || null;

      const td = cellRefs.get(c.year + ':' + c.period);
      if (td) {
        const endYear = c.year + c.period - 1;
        td.innerHTML = `<span class="cell-val">${fmt3sig(c.value)}</span><span class="cell-year">${endYear}</span>`;
        td.dataset.value   = String(c.value);
        td.dataset.derived = String(c.derived);
        td.dataset.endYear = String(endYear);
        td.dataset.maxDd   = String(c.maxDD);
        td.dataset.ddPeak   = c.ddPeak   || '';
        td.dataset.ddTrough = c.ddTrough || '';
      }
    }
    },
  });
  if (!ran) return;

  // Global log-derived range for the diverging color scale.
  let minLogD = 0, maxLogD = 0;
  for (const c of cells) {
    if (c.derived > 0) {
      const ld = Math.log(c.derived);
      if (ld < minLogD) minLogD = ld;
      if (ld > maxLogD) maxLogD = ld;
    }
  }

  // Apply colors: diverging palette anchored at derived = 1 (intensity 0.5).
  // Above 1 gradates toward green, below 1 toward red, log-spaced so a 4×
  // baseline cell looks the same regardless of period length or scale.
  for (const c of cells) {
    const td = cellRefs.get(c.year + ':' + c.period);
    if (!td) continue;
    let r, g, b;
    if (analyticsBaseline === 'custom') {
      // Binary mode for "Custom Target": flat green if the cell hit the goal,
      // flat red if not. No gradient — the question is binary ("did I get
      // there?") so the color should be too.
      if (c.value >= analyticsCustomTarget) { r = 34;  g = 197; b = 94;  } // #00b929
      else                                  { r = 239; g = 68;  b = 68;  } // #ff2d2e
    } else if (analyticsBaseline === 'custom-pct') {
      // Year-over-year growth check: did this cell's value increase by ≥ X%
      // vs the same starting year's previous-period cell (one column to the
      // left)? Each column represents +1 year of holding, so this measures
      // growth during that single year. Period 1 has no prior column, so it
      // falls back to comparing against the entry point (initial investment).
      const prevC = c.period > 1 ? lookup.get(c.year + ':' + (c.period - 1)) : null;
      const prevValue = prevC ? prevC.value : initial;
      const threshold = prevValue * (1 + analyticsCustomGrowthPct / 100);
      if (prevValue > 0 && c.value >= threshold) { r = 34;  g = 197; b = 94;  } // green
      else                                       { r = 239; g = 68;  b = 68;  } // red
    } else {
      // The diverging palette (heatRgb); a cell with no ratio sits at the neutral midpoint.
      [r, g, b] = heatRgb(c.derived > 0 ? Math.log(c.derived) : 0, minLogD, maxLogD);
    }
    td.style.background = `rgb(${r},${g},${b})`;
    // Every stop on these palettes (red 239,68,68 · slate 71,85,105 · green
    // 34,197,94) is mid-to-dark, so the page's Night Blue body colour is
    // unreadable on top of them. Pick the text colour from the cell's own
    // relative luminance (WCAG formula) rather than assuming one or the other.
    const L = _wcagLum([r, g, b]);
    // Always white, by request — one ink across the whole grid reads as a
    // single surface instead of flipping polarity partway down a column.
    const ink = [255, 255, 255];
    // Then dim toward the cell as far as 4.5:1 allows. At full strength the
    // grid is a wall of shouting digits, but the mid-palette cells have no
    // contrast to spare — so cells with headroom recede and cells without stay
    // at full strength. Alpha rather than a flat hex keeps each cell's text
    // tinted by the colour underneath it.
    let alpha = 1;
    for (let a = 0.72; a <= 1.001; a += 0.02) {
      const mix = [0, 1, 2].map(k => ink[k] * a + [r, g, b][k] * (1 - a));
      if (_wcagRatio(_wcagLum(mix), L) >= 4.5) { alpha = a; break; }
    }
    td.style.color = `rgba(${ink[0]},${ink[1]},${ink[2]},${alpha.toFixed(2)})`;
  }

  progEl.setAttribute('hidden', '');
}
