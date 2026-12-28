// Saved strategy configurations.
//
// A "saved config" is a frozen snapshot of one base strategy's knobs (9sig /
// SMA / Buy & Hold / Invested Compounded). It renders as its own independent
// chart line + a pill in the Parameters panel, with the SAME signature as the
// top legend pills (eye toggle, color dot, name, CAGR/DD) plus per-pill save +
// delete. Editing reuses the existing shared sidebar: opening a config loads
// its numbers into the live controls; saving writes the current controls back.
//
// Only the strategy-specific knobs are frozen — initial investment, monthly
// contribution and the entry/exit date range stay global and apply to every
// pill (including saved ones).

const LS_SAVED_KEY = '9sig-saved-configs';

// Strategy-knob control IDs per type. These are the values captured into a
// saved config; everything else (initial / monthly / dates) stays global.
const CONFIG_PARAM_IDS = {
  '9sig': ['select-9sig-underlying', 'select-9sig-growth', 'select-9sig-crashdrop',
           'select-9sig-crashwin', 'select-9sig-spike', 'select-9sig-period',
           'select-9sig-cash', 'select-9sig-cashrate', 'select-9sig-buypower',
           'select-9sig-deploy', 'select-9sig-target-compound','select-9sig-park-asset','select-9sig-rebalance-point','select-9sig-spike-target','select-9sig-cost'],
  'sma':  ['select-sma-asset', 'select-sma-window', 'select-sma-underlying',
           'select-sma-cashrate', 'select-sma-entry-buf', 'select-sma-exit-buf',
           'select-sma-out-asset',
           'select-sma-bg-gtfo', 'select-sma-bg-asset', 'select-sma-bg-window', 'select-sma-cost'],
  'bh':   ['select-bh-underlying'],
  'invested': ['slider-rate'],
};

// Distinct-ish palette for config lines. Picked to avoid clashing too hard
// with the fixed base-strategy hues.
const CONFIG_COLORS = ['#e879f9', '#f59e0b', '#34d399', '#fb7185', '#60a5fa',
                       '#c084fc', '#f97316', '#2dd4bf', '#a78bfa', '#f43f5e',
                       '#84cc16', '#38bdf8'];

let savedConfigs = [];
// Which saved strategy (if any) is currently loaded into the shared sidebar for
// editing. When set, edits auto-save to it and the panel shows no save button
// (saved strategies can't be forked); when null, the sidebar edits the main/base
// strategy. Exposed on window so chart.js can clear it when a base panel opens.
window._editingConfigId = null;

// The saved list as it is in localStorage now. A custom strategy has no entry in CONFIG_PARAM_IDS (its params
// are the ones its own code declares, not sidebar control ids), so it has to be allowed through explicitly, or
// every custom strategy would be written to localStorage and then dropped on the next page load.
function readStoredConfigs() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_SAVED_KEY));
    return Array.isArray(arr) ? arr.filter(c => c && c.type && (c.type === 'custom' || CONFIG_PARAM_IDS[c.type])) : [];
  } catch (e) { return []; }
}

// Two windows of the site share one saved list (the user, 2026-11-27: "if I have two windows and set one click
// one strategy from one window and click it from second window, second usually overwrites first ... make sure
// overwrite only happens if they are same strategies"). Each window keeps the list as it last read it from
// storage or wrote it there (its base), so a save can tell its own changes from another window's:
//   a strategy changed or added here      this window's version
//   a strategy this window left alone     the stored version, another window's change if it made one, or
//                                         none if another window deleted it
//   a strategy only the store has         another window added it: kept; it was deleted here if the base has it
// The order stays this window's, unless only another window moved the strategies. Another window's saves also
// reach this one as they happen (the storage event below), so the merge matters only for a save made before
// that window's news arrived.
let _savedBase = { ids: [], texts: new Map() };
const savedConfigText = cfg => JSON.stringify(cfg);
function rememberSavedBase(list) {
  _savedBase = { ids: list.map(c => c.id), texts: new Map(list.map(c => [c.id, savedConfigText(c)])) };
}
function mergeSavedConfigs(mine, theirs) {
  const base = _savedBase.texts, mineIds = new Set(mine.map(c => c.id)), theirsById = new Map(theirs.map(c => [c.id, c]));
  const kept = mine.flatMap((cfg) => {
    const text = savedConfigText(cfg);
    if (base.get(cfg.id) !== text) return [cfg];   // changed or added here
    const stored = theirsById.get(cfg.id);
    // Unchanged here: the store's, when another window changed it (the same as here: this window's own object, so a
    // save swaps nothing that something still holds, as an open map's Use did: 4 December 2026); or deleted elsewhere.
    return stored ? [savedConfigText(stored) === text ? cfg : stored] : [];
  });
  const merged = kept.concat(theirs.filter(c => !mineIds.has(c.id) && !base.has(c.id)));
  const movedHere = mine.map(c => c.id).filter(id => base.has(id)).join() !== _savedBase.ids.filter(id => mineIds.has(id)).join();
  if (!movedHere) {
    const at = new Map(theirs.map((c, k) => [c.id, k])), place = c => (at.has(c.id) ? at.get(c.id) : Infinity);
    merged.sort((a, b) => place(a) - place(b));   // stable: strategies new here keep their order at the end
  }
  return merged;
}
savedConfigs = readStoredConfigs();
rememberSavedBase(savedConfigs);

function persistSavedConfigs() {
  // Configs loaded from a share-link arrive as `_transient`: they render on
  // the chart so the recipient can see them, but they're NOT written to
  // localStorage until the user explicitly clicks "Save" on the banner. So
  // every persist filters transient entries out — only saved-for-real configs
  // end up in localStorage.
  const mine = savedConfigs.filter(c => !c._transient), merged = mergeSavedConfigs(mine, readStoredConfigs());
  try { localStorage.setItem(LS_SAVED_KEY, JSON.stringify(merged)); } catch (e) {}
  rememberSavedBase(merged);
  // Another window's strategies came in with the merge: this window shows them too.
  if (merged.length !== mine.length || merged.some((cfg, k) => cfg !== mine[k])) adoptSavedConfigs(merged);
}
// This window's list becomes `stored` (with its own changes not saved yet, merged), its share-link strategies
// kept, and the page is drawn again once. A strategy whose panel is open and that another window deleted closes it.
let _savedRedraw = 0;
function adoptSavedConfigs(stored) {
  savedConfigs = stored.concat(savedConfigs.filter(c => c._transient));
  const gone = id => id && !savedConfigs.some(c => c.id === id);
  if (gone(window._editingConfigId)) window._editingConfigId = null;
  if (gone(window._openCustomCfgId) && typeof closeStrategyPanel === 'function') closeStrategyPanel();
  if (!_savedRedraw && typeof render === 'function') _savedRedraw = requestAnimationFrame(() => { _savedRedraw = 0; render(); });
}
// Another window saved the list: take its strategies now, so this window's next save starts from them.
window.addEventListener('storage', (e) => {
  if (e.key !== LS_SAVED_KEY) return;
  const stored = readStoredConfigs();
  adoptSavedConfigs(mergeSavedConfigs(savedConfigs.filter(c => !c._transient), stored));
  rememberSavedBase(stored);
});
function getSavedConfigs() { return savedConfigs; }

// --- per-line color (base strategies + saved strategies) ----------------
// Saved strategies store their colour on the config (cfg.color). Base
// strategies are canonical, so their colour override is SESSION-ONLY — it's
// kept in memory but never persisted, so a refresh restores the default hue.
// Buy & Hold's default is the picked fund's colour (js/data.js FUND_COLORS),
// so a saved Buy & Hold SOXL is orange like every other SOXL line.
const DEFAULT_BASE_COLORS = { '9sig': '#45818e', 'invested': '#bf9000', 'sma': '#c64eff' };
const BASE_COLOR_DATASET_IDX = { '9sig': 0, 'bh': 2, 'invested': 7, 'sma': 8 };
window._lineColorOverrides = {};
function bhUnderlying() { return ((document.getElementById('select-bh-underlying') || {}).value) || 'tqqq'; }
function getBaseColor(type) {
  const ov = window._lineColorOverrides || {};
  if (type === 'bh') return ov.bh || FUND_COLORS[bhUnderlying()];
  return ov[type] || DEFAULT_BASE_COLORS[type] || '#7a7aa6';
}
function setBaseColor(type, color) {
  window._lineColorOverrides = window._lineColorOverrides || {};
  window._lineColorOverrides[type] = color;
}
// Apply any base-strategy colour overrides to their datasets. Called from
// render() — only touches the main line of each base strategy.
function applyBaseColorOverrides(chart) {
  if (!chart || !chart.data) return;
  const ov = window._lineColorOverrides || {};
  for (const [type, idx] of Object.entries(BASE_COLOR_DATASET_IDX)) {
    if (ov[type] && chart.data.datasets[idx]) chart.data.datasets[idx].borderColor = ov[type];
  }
}
// 9sig's supporting lines (Holding / Target / Cash) share the 9sig line colour
// and are told apart only by stroke width + dash pattern (dotted vs long-dash
// vs dash-dot). Called from render() so it tracks the current 9sig colour.
function applyNineSigFamily(chart) {
  if (!chart || !chart.data) return;
  const color = getBaseColor('9sig'); // datasets 1/5/6 are ALWAYS the main 9sig's
  const ds = chart.data.datasets;
  if (ds[0]) ds[0].borderColor = color;                                                          // 9sig (solid, thick)
  if (ds[1]) { ds[1].borderColor = color; ds[1].borderDash = [2, 2];        ds[1].borderWidth = 1.5; }       // Holding — dotted
  if (ds[5]) { ds[5].borderColor = color; ds[5].borderDash = [9, 4];        ds[5].borderWidth = 1.5; }       // Target — long dash
  if (ds[6]) { ds[6].borderColor = color; ds[6].borderDash = [2, 4, 9, 4];  ds[6].borderWidth = 1.5; ds[6].fill = false; } // Cash — dash-dot
}
// Per-saved-9sig sub-series (Holding/Target/Cash). Like the envelope, each saved
// strategy owns its breakdown lines, drawn from ITS params and tied to it — so
// they persist correctly (no flipping to the canonical base on close). Toggled
// via cfg.subShown[key]; the main 9sig keeps its own datasets 1/5/6.
// The dash of a strategy's extra lines on the main chart, a saved 9sig's
// breakdown and a code strategy's `series` alike.
const SERIES_DASH = { dot: [2, 2], dash: [9, 4], dashdot: [2, 4, 9, 4] };
const CONFIG_SUB_DEFS = [
  { key: 'holding', label: 'Holding', src: 'tqqqVal', dash: SERIES_DASH.dot },
  { key: 'target',  label: 'Target',  src: 'target',  dash: SERIES_DASH.dash },
  { key: 'cash',    label: 'Cash',    src: 'cash',    dash: SERIES_DASH.dashdot },
];
// Label a sub-series from the config's own chosen assets: "TQQQ holding",
// "TQQQ target", and the park fund (e.g. "QQQ") — or "Cash" when the park is cash.
function configSubLabel(def, cfg) {
  const p = (cfg && cfg.params) || {};
  const ul = String(p['select-9sig-underlying'] || 'tqqq').toUpperCase();
  const park = String(p['select-9sig-park-asset'] || 'cash').toLowerCase();
  if (def.key === 'holding') return ul + ' holding';
  if (def.key === 'target')  return ul + ' target';
  if (def.key === 'cash')    return park === 'cash' ? 'Cash' : park.toUpperCase();
  return def.label;
}
// One eye-toggle chip bound to cfg.subShown[key] (the shared .cfg-sub-chip
// click handler flips it, persists, and re-renders). `defaultOn` is what an
// unset key means: 9sig breakdown lines start hidden (main-chart clutter). A
// signal chart's lines have their eyes on the chart's own end labels
// (js/signal-chart.js), which carry the same class and data.
function _configSubChipHtml(cfg, key, label, dotColor, defaultOn) {
  const sv = (cfg.subShown || {})[key];
  const on = sv == null ? !!defaultOn : !!sv;
  return `<div class="legend-chip cfg-sub-chip${on ? '' : ' legend-hidden'}" data-config-id="${cfg.id}" data-config-sub="${_escHtml(key)}" role="button" tabindex="0" title="Show / hide">
    <svg class="legend-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${on ? MINI_EYE.open : MINI_EYE.off}</svg>
    <span class="legend-dot" style="background:${dotColor || cfg.color}"></span>
    <span class="legend-name">${_escHtml(label)}</span>
  </div>`;
}
// Sub-series chips for a saved 9sig (toggle cfg.subShown[key], persisted).
function buildConfigSubChipsHtml(cfg) {
  return CONFIG_SUB_DEFS.map(def => _configSubChipHtml(cfg, def.key, configSubLabel(def, cfg), null, false)).join('');
}
// --- the detail run behind the zoom ---------------------------------------
// The display log holds one plain "hold" row a week or a month (the transaction
// table renders every row and the main chart wants no more), so a zoom into
// one month would show four points per line. The chart therefore gets a second
// run of the same code, settings, money and Entry with p.dailyDisplay set, which
// logs every day; the library snippet and the prompt both honour the flag. It
// runs on past the main chart's Exit to the data's latest day (customDetailCtx),
// so the chart can be moved forward from the main chart's range on the same
// account, deposits and holdings (the user, 2026-11-22: "I can make signal
// chart to go past in time, but I can't make it to go forward from main
// chart"). Cached per signature beside the display result and used only here;
// a strategy that ignores the flag returns its ordinary log.
window._customDetailLogs = window._customDetailLogs || {};   // cfgId → { sig, log | null while running, holdings } (holdings: the run's per-day holdings, for the chart's tooltip)
// The main run's ctx with its Exit on the data's latest day, named the way the
// main window is named (an exact day when the window is exact, else the last
// quarter), so the engines read the window as they do for the main run
// (computeCustomGlobals's exactWindow). The run reaches the latest row, so it
// follows a live price (customDataStamp).
function customDetailCtx(ctx) {
  const exact = !!(ctx.entryDateOverride || ctx.exitDateOverride);
  const exit = exact ? { exitDateOverride: daily[daily.length - 1].date } : { exitIdx: quarterlyData.length - 1 };
  return Object.assign({}, ctx, exit, { isLatestDaySelected: true });
}
function customDetailLog(cfg) {
  const ctx = window._customCtx, shown = (window._customResults || {})[cfg.id];
  if (!ctx || !shown || shown.error) return null;
  const detailCtx = customDetailCtx(ctx), sig = customSig(cfg, detailCtx);
  const have = window._customDetailLogs[cfg.id];
  if (have && have.sig === sig) return have.log;
  // A new live price (the signature's data stamp) keeps the last log on screen
  // until the run with the price is in; any other change (settings, the range)
  // draws the display log until then, since the old log shows the old rules.
  const carried = have && have.log && _sigSansStamp(have.sig) === _sigSansStamp(sig) ? have.log : null;
  if (shown.sig !== customSig(cfg, ctx)) return carried;   // the display run is still catching up; its arrival re-renders the panel
  window._customDetailLogs[cfg.id] = { sig, log: carried, holdings: carried ? have.holdings : null };
  postCustomJob(cfg, cfg.params || {}, Object.assign({}, computeCustomGlobals(cfg, detailCtx), { dailyDisplay: true }), (msg, err) => {
    const slot = window._customDetailLogs[cfg.id];
    if (!slot || slot.sig !== sig) return;   // superseded by a newer signature
    slot.log = (!err && msg && Array.isArray(msg.log)) ? msg.log : [];
    slot.holdings = (!err && msg && Array.isArray(msg.holdings)) ? msg.holdings : null;
    if (window._openCustomCfgId !== cfg.id) return;
    _miniChartRerender();
    // The main chart's strip reads this daily run too (drawCustomStrip).
    if (window._customStrips[cfg.id] && typeof chart !== 'undefined' && chart && chart.draw) chart.draw();
  });
  return carried;
}
// The years before the main chart's range, for the panel's signal chart: the
// same code and settings over the whole history in the data, logged daily,
// on a plain $10,000 with no contributions (the chart draws the strategy's
// lines and trades, which follow prices; it never shows this run's money).
// Cached per signature; its arrival redraws the open panel.
const CUSTOM_HISTORY_MONEY = 10000;
window._customHistoryLogs = window._customHistoryLogs || {};   // cfgId → { sig, log | null while running, holdings }
function customHistoryLog(cfg) {
  const ctx = { initial: CUSTOM_HISTORY_MONEY, monthly: 0, annualRaise: 0, entryDateOverride: daily[0].date, exitDateOverride: daily[daily.length - 1].date, contribSchedule: null };
  const sig = customSig(cfg, ctx);
  const have = window._customHistoryLogs[cfg.id];
  if (have && have.sig === sig) return have.log;
  window._customHistoryLogs[cfg.id] = { sig, log: null, holdings: null };
  postCustomJob(cfg, cfg.params || {}, Object.assign({}, computeCustomGlobals(cfg, ctx), { dailyDisplay: true }), (msg, err) => {
    const slot = window._customHistoryLogs[cfg.id];
    if (!slot || slot.sig !== sig) return;   // superseded by a newer signature
    slot.log = (!err && msg && Array.isArray(msg.log)) ? msg.log : [];
    slot.holdings = (!err && msg && Array.isArray(msg.holdings)) ? msg.holdings : null;
    if (window._openCustomCfgId === cfg.id) _miniChartRerender();
  });
  return null;
}
// What the signal chart draws: the detail run (the main run carried on to the
// data's latest day; the display log until it is in, and for good when it
// failed), after the history run's rows from before its first day, so the
// chart reaches from the data's start to its latest day whatever the main
// chart's Entry and Exit. It rests on the main run's own range (home) and
// zooms out over the rest.
function customSignalChartView(cfg, displayLog) {
  const detail = customDetailLog(cfg);
  const main = detail && detail.length ? detail : displayLog;
  if (!main.length) return { log: main, home: null, holdings: null, runs: null };
  // The main run's last day: the display log's last row (the detail log runs on past it).
  const exitRow = displayLog.length ? displayLog[displayLog.length - 1] : main[main.length - 1];
  const home = { t0: Date.parse(main[0].date), t1: Date.parse(exitRow.date) };
  const history = customHistoryLog(cfg);
  const before = history ? history.filter(r => r.date < main[0].date) : [];
  // The per-day holdings beside each log, for the tooltip: the detail run's
  // when its log is the one shown, else the display run's; the history run's
  // before the main run's first day.
  const detailSlot = window._customDetailLogs[cfg.id], historySlot = window._customHistoryLogs[cfg.id];
  const mainHoldings = detailSlot && detailSlot.log === main ? detailSlot.holdings : ((window._customResults || {})[cfg.id] || {}).holdings;
  const beforeHoldings = history && historySlot && historySlot.log === history && historySlot.holdings ? historySlot.holdings.filter(e => e.date < main[0].date) : [];
  const holdings = mainHoldings ? beforeHoldings.concat(mainHoldings) : null;
  // The two runs the log joins, for the chart's own return over a dragged
  // range (js/signal-chart.js's _miniRunReturn): the history run counts up to
  // the main run's first day, the main run from there.
  const runs = before.length ? [{ rows: history, until: main[0].date }, { rows: main }] : [{ rows: main }];
  return { log: before.concat(main), home, holdings, runs };
}
// A code strategy's signal chart for the panel, `width` px wide: that view,
// drawn. The panel's first draw and the chart's own redraw both come here,
// so both hand the chart the same log, home view, holdings and runs.
function customSignalChartHtml(cfg, lines, width) {
  const view = customSignalChartView(cfg, (window._customLogs || {})[cfg.id] || []);
  return buildCustomLinesChartHtml(cfg, lines, view.log, width, { home: view.home, holdings: view.holdings, runs: view.runs });
}

// The strategy panel as the signal chart's host (js/signal-chart.js): redraw
// just the chart svg of the open panel (nothing else in the panel) from the
// current width, log and zoom — a custom strategy's, or a built-in SMA or
// 9sig panel's (js/chart.js's nativeSignalChart).
function redrawPanelSignalChart() {
  const body = document.getElementById('strategy-panel-body');
  if (!body || !body.clientWidth) return;
  const svg = body.querySelector('.custom-lines-chart');
  if (!svg) return;
  const id = window._openCustomCfgId;
  let html = '';
  if (id) {
    const cfg = savedConfigs.find(c => c.id === id);
    const auxLines = (window._customLines || {})[id] || [];
    if (!cfg || !auxLines.length) return;
    html = customSignalChartHtml(cfg, auxLines, body.clientWidth);
  } else {
    const signal = nativeSignalChart(_currentPanelIdx);
    if (!signal) return;
    html = buildCustomLinesChartHtml(signal.cfg, signal.lines, signal.log, body.clientWidth, { home: signal.home, holdings: signal.holdings });
  }
  if (!html) return;
  const tpl = document.createElement('div');
  tpl.innerHTML = html;
  svg.replaceWith(tpl.firstElementChild);
}
setMiniChartHost(redrawPanelSignalChart);
// The strategy a signal chart's chips and grips belong to, by the id they carry: a saved one, or a base line's
// stand-in (js/chart.js's nativeSignalCfg), kept in memory rather than with the saved strategies.
function signalChartCfgOf(id) {
  return savedConfigs.find(c => c.id === id) || (/^base-/.test(id) && _currentPanelIdx != null ? nativeSignalCfg(_currentPanelIdx) : null);
}
// The order the viewer moved the chart's panels into (js/signal-chart.js "Moving panels"): kept with the strategy,
// as its lines' eyes are (cfg.subShown), so it lasts and stays out of share links (sharedConfigOf); then the chart
// is drawn again in it.
setMiniPanelOrderHost((cfgId, order) => {
  const cfg = signalChartCfgOf(cfgId);
  if (!cfg) throw new Error(`The signal chart's panels were moved, but strategy ${cfgId} is not on the page.`);
  cfg.panelOrder = order;
  persistSavedConfigs();
  redrawPanelSignalChart();
});

// Colour the sidebar picker should show: the saved strategy's colour when one
// is being edited, otherwise the base strategy's (override or default).
function currentLineColor(type) {
  if (window._editingConfigId) {
    const cfg = savedConfigs.find(c => c.id === window._editingConfigId);
    if (cfg) return cfg.color;
  }
  return getBaseColor(type);
}
// Google Workspace standard palette (Docs / Sheets / Slides): 10 columns ×
// 8 rows — grayscale, standard saturated, 3 tint rows, 3 shade rows.
const COLOR_SWATCHES = [
  '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
  '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
  '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
  '#dd7e6b', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#a2c4c9', '#a4c2f4', '#9fc5e8', '#b4a7d6', '#d5a6bd',
  '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0',
  '#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#3d85c6', '#674ea7', '#a64d79',
  '#85200c', '#990000', '#b45f06', '#bf9000', '#38761d', '#134f5c', '#1155cc', '#0b5394', '#351c75', '#741b47',
  '#5b0f00', '#660000', '#783f04', '#7f6000', '#274e13', '#0c343d', '#1c4587', '#073763', '#20124d', '#4c1130',
];
let _colorPickerOriginal = null; // actual dataset border colour when the popup opened (for cancel/revert)

function buildColorPickerHtml(type) {
  const color = currentLineColor(type);
  const hex = String(color || '').replace(/^#/, '').toLowerCase();
  const swatches = COLOR_SWATCHES.map(c =>
    `<button type="button" class="lc-swatch${c.toLowerCase() === '#' + hex ? ' is-sel' : ''}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`
  ).join('');
  return `
    <div class="config-colorbar">
      <span class="config-colorbar-label">Line color</span>
      <button type="button" id="line-color-trigger" class="line-color-trigger" style="background:${color}" aria-label="Pick line color" title="Pick line color"></button>
      <div id="line-color-pop" class="line-color-pop" hidden>
        <div class="lc-swatches">${swatches}</div>
        <div class="lc-row">
          <span class="lc-hash">#</span>
          <input type="text" id="lc-hex" class="lc-hex" maxlength="6" spellcheck="false" value="${hex}" aria-label="Hex color">
          <button type="button" id="lc-ok" class="lc-ok">OK</button>
        </div>
      </div>
    </div>`;
}

// The colour the picker should display (saved strategy's, or base override/default).
function activeLineColor() {
  if (window._editingConfigId) {
    const cfg = savedConfigs.find(c => c.id === window._editingConfigId);
    if (cfg) return cfg.color;
  }
  const type = (typeof getOpenPanelKey === 'function') ? getOpenPanelKey() : null;
  return type ? getBaseColor(type) : '#7a7aa6';
}
// The actual borderColor currently on the chart for the active line (so cancel
// restores it exactly — e.g. Invested Compounded's faint default).
function currentDatasetBorderColor() {
  if (typeof chart === 'undefined' || !chart) return activeLineColor();
  if (window._editingConfigId) {
    const i = chart.data.datasets.findIndex(d => d._configId === window._editingConfigId && !d._isShift);
    if (i >= 0) return chart.data.datasets[i].borderColor;
  } else {
    const type = (typeof getOpenPanelKey === 'function') ? getOpenPanelKey() : null;
    const idx = type ? BASE_COLOR_DATASET_IDX[type] : -1;
    if (idx >= 0 && chart.data.datasets[idx]) return chart.data.datasets[idx].borderColor;
  }
  return activeLineColor();
}
function normHex(v) {
  const s = String(v || '').trim().replace(/^#/, '');
  return /^[0-9a-fA-F]{6}$/.test(s) ? ('#' + s.toLowerCase()) : null;
}
function setColorUI(hex) {
  const trig = document.getElementById('line-color-trigger');
  if (trig) trig.style.background = hex;
  const inp = document.getElementById('lc-hex');
  if (inp && normHex(inp.value) !== hex) inp.value = hex.replace(/^#/, '');
  document.querySelectorAll('#line-color-pop .lc-swatch').forEach(s =>
    s.classList.toggle('is-sel', (s.dataset.color || '').toLowerCase() === hex.toLowerCase()));
}
function openColorPopup() {
  const pop = document.getElementById('line-color-pop');
  const trig = document.getElementById('line-color-trigger');
  if (!pop || !trig) return;
  _colorPickerOriginal = currentDatasetBorderColor();
  pop.hidden = false;
  // Fixed-position + anchor to the trigger so the panel's overflow:auto can't
  // clip it; nudge back inside the viewport if it would overflow an edge.
  const r = trig.getBoundingClientRect();
  pop.style.top = (r.bottom + 6) + 'px';
  pop.style.left = r.left + 'px';
  const pr = pop.getBoundingClientRect();
  if (pr.right > window.innerWidth - 8) pop.style.left = Math.max(8, window.innerWidth - 8 - pr.width) + 'px';
  if (pr.bottom > window.innerHeight - 8) pop.style.top = Math.max(8, r.top - 6 - pr.height) + 'px';
}
function closeColorPopup(revert) {
  const pop = document.getElementById('line-color-pop');
  if (pop) pop.hidden = true;
  if (revert) {
    if (_colorPickerOriginal != null) applyColorPreview(_colorPickerOriginal);
    setColorUI(activeLineColor());
  }
  _colorPickerOriginal = null;
}
// Live preview while the user moves through the native picker — recolours the
// chart without persisting or rebuilding the panel (so the picker stays open).
function applyColorPreview(color) {
  if (typeof chart === 'undefined' || !chart) return;
  if (window._editingConfigId) {
    chart.data.datasets.forEach(ds => {
      if (ds._configId === window._editingConfigId) {
        ds.borderColor = ds._isShift ? fadeColor(color, 0.13) : color;
      }
    });
  } else {
    const type = (typeof getOpenPanelKey === 'function') ? getOpenPanelKey() : null;
    const idx = type ? BASE_COLOR_DATASET_IDX[type] : -1;
    if (idx >= 0 && chart.data.datasets[idx]) chart.data.datasets[idx].borderColor = color;
    if (type === '9sig') {
      // 9sig's supporting lines share its colour.
      [1, 5, 6].forEach(i => { if (chart.data.datasets[i]) chart.data.datasets[i].borderColor = color; });
    }
  }
  chart.update('none');
}
// Commit (persist) the chosen colour — fired by the OK button.
function commitLineColor(color) {
  if (window._editingConfigId) {
    const cfg = savedConfigs.find(c => c.id === window._editingConfigId);
    if (cfg) { cfg.color = color; persistSavedConfigs(); }
  } else {
    const type = (typeof getOpenPanelKey === 'function') ? getOpenPanelKey() : null;
    if (type) setBaseColor(type, color);
  }
  if (typeof render === 'function') render();
}

// --- params capture / apply --------------------------------------------
function captureParams(type) {
  const out = {};
  for (const id of CONFIG_PARAM_IDS[type] || []) {
    const el = document.getElementById(id);
    if (!el) continue;
    out[id] = (el.type === 'checkbox') ? (el.checked ? '1' : '0') : el.value;
  }
  return out;
}
function applyParams(type, params) {
  for (const id of CONFIG_PARAM_IDS[type] || []) {
    const el = document.getElementById(id);
    if (!el || !(id in params)) continue;
    if (el.type === 'checkbox') { el.checked = (params[id] === '1' || params[id] === true); continue; }
    el.value = params[id];
    // Keep the `selected` attribute in sync (mirrors preview-dropdown's
    // setSelectValue): re-inserting a <select> during a panel rebuild otherwise
    // snaps it back to whichever option still carries selected="".
    if (el.tagName === 'SELECT') {
      const v = String(params[id]);
      for (const o of el.options) { if (o.value === v) o.setAttribute('selected', ''); else o.removeAttribute('selected'); }
    }
  }
}
function pget(p, id, dflt) { return (p && id in p) ? p[id] : dflt; }
function ulColFromVal(v) { return v === 'qqq' ? 2 : v === 'spy' ? 3 : v === 'qld' ? 4 : v === 'sso' ? 5 : v === 'spxl' ? 6 : v === 'sqqq' ? 7 : v === 'gld' ? 8 : v === 'soxl' ? 9 : v === 'soxx' ? 10 : v === 'soxs' ? 11 : v === 'psq' ? 12 : v === 'qid' ? 13 : v === 'brkb' ? 14 : 1; }

// Canonical (HTML-default) value of every strategy knob, snapshotted ONCE at
// load. This must NOT be re-read live: picking a value from a bar-preview
// dropdown calls setSelectValue, which sets selected="" on the chosen option —
// so afterwards `defaultSelected` would report the user's pick as the default,
// and resetting the main strategy would "reset" to the edit instead of the real
// default. Strategy knobs aren't persisted, so at load they're at their defaults.
const CANONICAL_DEFAULTS = (function captureCanonicalDefaults() {
  const out = {};
  for (const type in CONFIG_PARAM_IDS) {
    for (const id of CONFIG_PARAM_IDS[type]) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (el.type === 'checkbox') { out[id] = el.defaultChecked ? '1' : '0'; }
      else if (el.tagName === 'SELECT') {
        let def = null;
        for (const o of el.options) if (o.defaultSelected) { def = o.value; break; }
        out[id] = (def != null) ? def : (el.options.length ? el.options[0].value : el.value);
      } else { out[id] = el.defaultValue; }
    }
  }
  return out;
})();
// The canonical (HTML-default) value of each control — used to reset a base
// strategy to its defaults. Served from the load-time snapshot above.
function captureDefaultParams(type) {
  const out = {};
  for (const id of CONFIG_PARAM_IDS[type] || []) {
    if (id in CANONICAL_DEFAULTS) out[id] = CANONICAL_DEFAULTS[id];
  }
  return out;
}
function paramsEqual(a, b, type) {
  for (const id of CONFIG_PARAM_IDS[type] || []) {
    if (String(a[id]) !== String(b[id])) return false;
  }
  return true;
}

// Step-resample [{date,value}] onto the chart's label dates (same approach as
// the SMA alignment in chart.js): for each label take the latest point
// at-or-before it, so a config whose rebalance grain differs from the chart
// x-axis still aligns and its endpoint matches the pill's stat.
function resampleByDate(points, labels) {
  if (!points || !points.length) return labels.map(() => null);
  let j = 0;
  return labels.map(d => {
    while (j + 1 < points.length && points[j + 1].date <= d) j++;
    return points[j].value;
  });
}

// Same step-resample, but for STALE data shown while a fresh worker run is
// pending (see computeCustomSeries). A slider/param change can move the label
// range past what the stale points actually cover — plain resampleByDate would
// forward-fill the last known value across that whole gap, drawing a flat line
// pinned at the old endpoint instead of showing "this hasn't been computed for
// the new range yet." Null outside the stale points' own date coverage instead,
// so the chart just shows a gap until the real result arrives.
function resampleByDateClamped(points, labels) {
  if (!points || !points.length) return labels.map(() => null);
  const minD = points[0].date, maxD = points[points.length - 1].date;
  let j = 0;
  return labels.map(d => {
    if (d < minD || d > maxD) return null;
    while (j + 1 < points.length && points[j + 1].date <= d) j++;
    return points[j].value;
  });
}

// ===== Custom (user / LLM-written) strategies ==========================
// A custom strategy is a saved config of type 'custom' carrying pasted JS in
// cfg.code. The code must evaluate to { name, params, run(data, p) } (or a bare
// run function). New strategies start empty — the build modal walks the user
// through describe → prompt → paste.

// Prompt the user copies into ChatGPT / Claude (their description is injected at
// the end). Deliberately exhaustive so the model has everything the app passes,
// needs and expects — leaving no room for guesswork.
const CUSTOM_PROMPT = `You are writing ONE backtest strategy for a charting app. Output a single JavaScript object and nothing else.

=== OUTPUT FORMAT (strict) ===
- Reply with the object literal inside ONE fenced code block (\`\`\`js ... \`\`\`) and NOTHING
  else — no prose or explanation before or after the block. The code block matters: chat
  interfaces mangle bare code (curly "smart" quotes, reflowed lines), and a fenced block is
  what keeps every character intact for copy-paste.
- Inside the block: the FIRST character must be {  and the LAST character must be }
- Do NOT wrap it in parentheses, assign it to a variable, or use module.exports / export default.
- Pure, synchronous, deterministic JavaScript. NOT allowed: import/require, async/await,
  fetch/XMLHttpRequest, setTimeout/setInterval, DOM access, Math.random, or any global other than
  the two arguments (data, p). Never throw — guard against missing or zero prices.
- Keep it FAST. It re-runs on every UI change, and once per dropdown option every time the user opens
  one of your dropdowns (30+ extra full runs). Carry rolling sums / incremental state forward day to
  day; never re-scan history inside the daily loop.

=== THE OBJECT SHAPE ===
{
  name: "Short human name",
  params:  [ ... ],   // the sidebar dropdowns — see PARAMS
  columns: [ ... ],   // labels + tooltips for your log's columns — see COLUMNS
  lines:   [ ... ],   // toggleable chart lines for your computed levels — see LINES
  // money: "own",    // only when the rule decides its own deposits — see OWN MONEY
  run(data, p) {
    // build the portfolio value over time — see RETURN — and report where the
    // rules stand on the final day — see SIGNALS
    return { log: log, signals: { cards: [ ... ], decision: { ... } } };
  }
}

=== PARAMS: one dropdown per knob the DESCRIPTION actually specifies ===
Each param becomes a dropdown in the sidebar; the chosen value arrives in run() as p.<id>.
Shape:  { id, label, text, options: [...], default: <one of the options> }
- "text" is the sentence the setting reads as in the sidebar, with {} where its dropdown sits:
  text: "Sell when TQQQ closes {} above its median."   Write it as a plain rule, one sentence,
  so the settings read top to bottom as the strategy. "label" stays a short name for the setting.
- Add unit: "%" to a percent setting: every plain number on its dropdown then reads "55%". A
  labelled option ({ value: 0, label: "Off" }) keeps its label.
- "id" must be a valid JS identifier. Options may be numbers, strings, or { value, label } objects
  ({ value: "tqqq", label: "TQQQ" } shows a label but passes "tqqq"). Keep labels PLAIN — the bare
  ticker. Do not decorate them ("TQQQ · 3x Nasdaq" is noise; write "TQQQ").
- For an on/off toggle use options: [true, false].
- A long list scans badly — group it: insert { section: "Label" } entries (no id) between params
  and they render as sub-headers ("Holdings", "Signal lines", "Execution & costs").
- An optional "tip" string on a param (or a section entry) renders an ⓘ hover note at the end of
  its sentence: one or two plain sentences saying what the setting does. No filler.
- Add fit: false to a setting that describes the market or the account rather than the rule
  (trading cost, cash interest, how a switch is executed). The sidebar's Fit button searches every
  other setting but a choice of funds for the best result and leaves these alone unless the user
  unfreezes them in its menu.
- A rule that holds a fund of its own while it is on says so: holds: "soxl" on its setting ("Hold SOXL
  instead of TQQQ while ...: {}"). With that fund left out of a fit, the fit keeps the rule off.
- Add fitMax: 10 to a count of closes or days in a row that a trade waits for ("Buy back after {}
  closes in a row above the line."). Fit then tries it only up to 10; the dropdown keeps its options.
- A setting whose option switches its rule off should say so: label that option "Off" (or
  "No limit", "never"), make it a yes/no setting whose No is off, or add off: <that option's value>
  to the setting. Fit's "fewest settings" goals take rules out through it, and a setting that is
  off, or hidden by when, counts as not in use.
- A section that holds one rule can say switch: true ({ section: "Label", switch: true }). It then
  starts with a "Turned on / off" line; off, the run gets each of its settings that has an off
  value at that value. Mark it only when those off values turn the whole section off. A setting
  in it that other rules read too takes switch: false and stays in use.
- Add when: { otherId: value } (or [values]) to a setting that only matters while another setting
  holds that value: it shows only then. Example: when: { outAsset: "cash" } on the cash interest.

*** THE TEST EVERY PARAM MUST PASS ***
Point at the words in my description that this knob comes from. If you cannot, DO NOT ADD IT.
A short description gets a short settings list. Five well-chosen knobs beat eleven.
Never invent a mechanism just to have something to tune — every added knob is a rule I did not ask
for, silently changing what my strategy does.

*** ONE EXCEPTION — median and moving average are interchangeable ***
Whenever a rule uses a rolling MEDIAN or a MOVING AVERAGE, add one extra param that lets the user
swap the statistic, defaulting to whichever one the description names:
  { id: "stat", label: "Center line", text: "Use the {} of those closes as the line.", options: [
    { value: "sma", label: "Moving average" }, { value: "median", label: "Median" } ], default: "sma" }
Compute the level with the chosen statistic over the SAME window (the example below shows a rolling
window kept as a running sum AND a sorted array, so both are cheap). This knob is wanted even though
the description names only one of the two.

Concretely, DO NOT add unless I mentioned it:
- a re-entry / buy-back threshold  → if I gave one exit rule, re-entry is simply that rule going
  false. Do not invent a separate level for it.
- a cross buffer / dead-zone / confirmation days  → only if I said "buffer", "confirm", "wait N days".
- a "signal read from" ticker  → read the signal off the traded fund. Only make this a param if I
  explicitly said to measure one thing and trade another (e.g. "SPY's 200-day, trade TQQQ").
- extra overlays, stops, filters, ease-in slices, min-hold periods  → only if named.

WHAT DOES BECOME A PARAM:
1. The traded fund. If I named one, it is the DEFAULT and the options are just the sensible
   alternatives (tqqq, qld, spxl, sso, qqq, spy — plus sqqq when hedging/inverse exposure fits
   the described strategy, gld when gold fits it, soxl or soxx when semiconductors fit it, soxs
   when inverse semiconductor exposure fits it, psq or qid when a milder inverse Nasdaq-100
   position than sqqq's fits it, and brkb when Berkshire Hathaway's stock fits it).
   In run() index by the chosen id:
     const px = data[p.asset];   (NOT data.tqqq)
2. What is held when OUT — only if the strategy has an out-state. Options must include "cash":
     options: ["cash", "qqq", "spy", "sso", "qld"], default: "cash".
   "cash" means hold dollars, buy nothing. Guard for it (data["cash"] does not exist).
3. Every threshold, window, percentage and lookback I DID state — "55% above", "250-day median",
   "300 SMA" each become a dropdown, never baked into the code as a literal.
4. "Cash interest (%/yr)" ([0,0.5,1,...,6,7,8], text: "Cash earns {} a year.", unit: "%", fit: false) — only when cash can actually be held, so parked
   money is not silently dead.
5. ALWAYS include a trading-cost dropdown, exactly this one (it matches the app's other strategies):
     { id: "tradeCost", label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.",
       unit: "%", fit: false, default: 0.1, options: [0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1] }
   Charge it as a percentage of the dollar amount TRADED, on every leg of every trade — each sell,
   each buy, both halves of a switch, and every ease-in slice — deduct it from the proceeds (or from
   the cash being deployed), and log it as "fee" on that row. A strategy that trades often has to pay
   for it, so never leave this out and never default it to 0.

FEW KNOBS, BUT EACH ONE FINELY GRADED. Opening a dropdown re-runs the whole strategy once per option
and draws each option's final value as a bar, so the user can scan the range at a glance. That only
works if the spread is fine: aim for 15–40 options per numeric knob
([20,30,40,...,300,320,350,400] beats [100,200,300] every time); never ship a 2–3 option numeric
knob. Centre the range on the value I gave and sweep well past it in both directions, spaced tighter
near the middle and looser at the extremes, so the bars show me whether my number was actually the
right one.

=== INPUTS: data (every array has the SAME length and is aligned by index i) ===
data.dates : array of ISO "YYYY-MM-DD" strings, ascending. TRADING days only, so they are NOT
             consecutive calendar days (weekends and holidays are skipped).
data.tqqq  : daily closing price of TQQQ  (3x Nasdaq-100), synthesized back to 1953
data.qqq   : daily closing price of QQQ   (Nasdaq-100)
data.spy   : daily closing price of SPY   (S&P 500)
data.qld   : daily closing price of QLD   (2x Nasdaq-100, ProShares Ultra QQQ)
data.sso   : daily closing price of SSO   (2x S&P 500, ProShares Ultra S&P500)
data.spxl  : daily closing price of SPXL  (3x S&P 500, Direxion Daily S&P500 Bull 3x)
data.sqqq  : daily closing price of SQQQ  (-3x Nasdaq-100 INVERSE — rises when QQQ falls), synthesized back to 1953
data.gld   : daily closing price of GLD   (SPDR Gold Shares, gold bullion). Real from 2004-11-18; before that gold's
             own price less GLD's 0.40% fee, back to 1953. Gold was pegged near $35 until 1968, and monthly prices
             fill 1953 to June 1968 and 1999 to August 2000, so those stretches have no daily swings.
data.soxl  : daily closing price of SOXL  (3x semiconductors, Direxion Daily Semiconductor Bull 3x). Real from
             2010-03-11, SOXL's first trading day; before that the PHLX Semiconductor index (^SOX) at 3x with
             financing, back to 1994-05-04, where that index starts. From 1953 to then a stand-in carries it:
             the daily return of all listed US electronic-equipment companies (Ken French's "Chips" industry)
             times 1.15. That stretch is rough: treat a result that rests on SOXL before 1994 as a sketch.
data.soxx  : daily closing price of SOXX  (iShares Semiconductor ETF, 1x). Real from 2001-07-13, SOXX's first
             trading day; before that the PHLX Semiconductor index (^SOX) less SOXX's fee, back to 1994-05-04,
             where that index starts; from 1953 to then the same stand-in as SOXL's, at 1x.
data.soxs  : daily closing price of SOXS  (-3x semiconductors INVERSE, Direxion Daily Semiconductor Bear 3x — rises
             when semiconductors fall). Real from 2010-03-11, SOXS's first trading day; before that the same index
             and stand-in as SOXL's at -3x, back to 1953, as rough before 1994 as SOXL's. Its price that far back
             is astronomically large (about 8e27 in 1953): only its day-to-day moves mean anything, and a sum
             carried forward from those years loses today's closes to rounding. Average a window of data.soxs
             from that window's own closes.
data.psq   : daily closing price of PSQ   (-1x Nasdaq-100 INVERSE, ProShares Short QQQ — rises when QQQ falls).
             Real from 2006-06-21, PSQ's first trading day; before that the Nasdaq-100 at -1x with its cash
             earning the short rate, back to 1953. Its 1953 price is about 9,000: only its day-to-day moves
             mean anything that far back.
data.qid   : daily closing price of QID   (-2x Nasdaq-100 INVERSE, ProShares UltraShort QQQ — rises when QQQ
             falls). Real from 2006-07-13, QID's first trading day; before that the Nasdaq-100 at -2x the same
             way, back to 1953. Its price that far back is very large (about 3e9 in 1953): only its
             day-to-day moves mean anything, and a sum carried forward from those years loses today's closes
             to rounding. Average a window of data.qid from that window's own closes.
data.brkb  : daily closing price of BRKB  (Berkshire Hathaway Class B, BRK.B: a single stock, not a fund, 1x; it pays
             no dividend, so the close is the whole return). Real from 1996-05-09, the B share's first trading day;
             from 1980-03-17 to then the Class A share's daily moves. Before 1980 only one price a year is
             Berkshire's (the shareholder letter's yearly market value, from 1964), and the days between those
             prices move as SPY did; before September 1964 SPY's moves alone, back to 1953. So a fall inside a
             year before 1980 is the S&P's, not Berkshire's: treat a result that rests on BRKB before 1980 as a
             sketch.
data.nfci  : Chicago Fed National Financial Conditions Index, weekly since 1971, forward-filled onto
             trading days with a 7-day publication lag (no look-ahead). NOT a price: a z-score-like
             level where above 0 = tighter-than-average financial conditions, above +0.5 = credit
             stress. From May 2011 each reading is the value first published (the Chicago Fed revises
             the history every week; the file is never rewritten), and none of them is above 0.07.
             NaN before 1971 — ALWAYS guard with isFinite() before comparing.
data.shortRate : the US short-term interest rate, percent a year (3.88 means 3.88%): the Fed Funds effective
             rate daily from July 1954, the 3-month Treasury bill monthly before that, back to 1934. Each
             day's rate is used from the NEXT trading day (the Fed publishes it the next morning), so at a
             close you see the prior day's. It is what a leveraged fund pays to borrow: TQQQ's financing
             drag is about 2 × this rate a year, QLD's about 1 ×. NaN before 1934 and when the file did not
             load — guard with isFinite().
data.baaSpread : Moody's Baa corporate bond yield minus the 10-year Treasury yield, in percentage points
             (2.5 means 2.5 points), daily from 1986-01-02, each day's reading used from the NEXT trading
             day. A credit-stress gauge: median 2.3 since 2010 and 2.15 since 1986, low 1.16 (March 1989),
             3.9 in October 2002, 6.16 at the peak on 4 December 2008, 4.31 on 23 March 2020, 2.42 at most
             in 2022. NaN before 1986 — guard with isFinite().
data.tqqqHigh, data.tqqqLow, data.qqqHigh, data.qqqLow, data.spyHigh, data.spyLow : each day's
             high and low of that fund, on the same scale as its closes. Real bars only: NaN
             before TQQQ's 2010-02-11, QQQ's 1999-03-10 and SPY's 1993-01-29. Guard with
             isFinite() and say in your rule what stands in before then.
- data[id] works for any of those ids, which is how an asset dropdown gets used.
- Prices are positive numbers; a few of the earliest values may be 0 (missing history) — guard divisions.
- The arrays span the FULL history. You MAY read indices before p.startIdx for warm-up (e.g. to seed a
  moving average), but only push LOG rows for indices within [p.startIdx, p.endIdx].

=== INPUTS: p ===
p.initial       : starting cash, available at p.startIdx (number)
p.contributions : { "YYYY-MM-DD": amount } — every day money moves. Always an object
                  (empty {} when the user contributes nothing at all — never null). Usually
                  one positive entry per calendar month (the classic monthly-DCA case), but
                  when the user has uploaded their OWN real transaction history it's whatever
                  they actually did: irregular dates, skipped months, and NEGATIVE amounts for
                  withdrawals. THIS is the source of truth for contributions, not a formula
                  you compute yourself. On each day you simulate:
                    var amt = p.contributions[data.dates[i]] || 0;
                    if (amt !== 0) { cash += amt; contributed = amt; action = "contribution"; }
                  A withdrawal can leave cash below 0. Settle it the same day, straight after
                  that line: cash has already paid what it could, so sell just enough of what
                  you hold at that day's close to bring cash back to 0 (charge your trading
                  cost on the sale if you model one). If the whole account cannot cover it,
                  sell everything and set cash to 0. Every day ends with cash at 0 or above.
                  The example at the bottom shows the block.
p.monthly, p.annualRaise : the sidebar's "monthly contribution" + "% raise per year"
                  SLIDER SETTINGS (numbers). When the user has uploaded a real transaction
                  history these do NOT describe it — they keep their slider values while
                  p.contributions carries the real deposits. Never use them to compute
                  contribution amounts; p.contributions already has the exact number for
                  every date and is the only source that's always correct.
p.startIdx      : first index to simulate (inclusive)
p.endIdx        : last index to simulate (inclusive)
p.entryDate     : equals data.dates[p.startIdx];   p.exitDate equals data.dates[p.endIdx]
p.weeklyDisplay : true when the chart's shared axis is at weekly resolution (a run under ~10 years),
                  false/undefined otherwise (a longer run, still monthly). Controls ONLY how often you
                  push a "hold" snapshot row — see "When to push a row" below. Don't change any trading
                  decision based on it; it's a display-density flag, not a strategy input.
p.dailyDisplay  : true on the app's second run of your code for the signal chart in the side panel,
                  which the user can zoom into day by day; undefined on the main run. Then push a
                  snapshot row EVERY day. Same rule as p.weeklyDisplay: logging density only, never
                  a trading input, and the trades must come out identical on both runs.
p.<yourId>      : the user's chosen value for each param you declared (already typed for you:
                  number for numeric options, boolean for [true, false], string otherwise)

=== RETURN: return { log } — and make every row say as much as possible ===
"log" is an array in ASCENDING date order. "date" and "value" are the only REQUIRED keys, but a bare
log makes a useless table: fill in everything that applies, because each key becomes a column.
  date        : a string taken from data.dates (so it lines up with the chart's time axis)
  value       : TOTAL portfolio value that day = cash + market value of every holding (positive)
  action      : what happened — use the exact vocabulary below, the app keys off it
  note        : free-text detail for the row, e.g. "price 62% over median" or "3 of 5 slices"
  held        : what you own right after this row, uppercase — "TQQQ", "SPY", "CASH", or "TQQQ+CASH".
                Fill it on EVERY row: the app also colors each trade marker's outline by this
                asset (buys by what was bought, sells by what was previously held), so a
                missing/wrong held makes the chart's markers unreadable.
  price       : close price of the asset in "held" that day (0 / omit on cash rows)
  shares      : share count of that asset after the trade
  holdingsValue : dollar value of everything you hold that isn't cash
  cash        : dollars sitting in cash after this row
  invested    : cumulative money put in so far (initial + every contribution to date, withdrawals subtracted)
  contributed : money added on THIS row — negative for a withdrawal, 0 when none
  fee         : trading cost paid on this row, if you model one (0 when none)
- Also log the numbers the DECISION was made from, one key per asset/indicator you consulted, so the
  user can see why the rule fired — e.g. signalPrice, signalMedian, assetPrice, parkPrice, abovePct.
  Use stable key names (assetPrice, parkPrice) rather than ticker-specific ones, since the ticker is
  a dropdown.
- Number formatting follows the key name: a key containing "price" prints as a price, "share" as a
  share count, "pct" as a percentage, anything else as dollars. Name keys accordingly. A key you
  also draw as a chart line with unit: "%" or unit: "num" (see lines below) prints in that unit.

action vocabulary (lowercase, exactly these words; the app draws chart markers and filters from them):
  "start"        — the opening snapshot on your first simulated day
  "buy"          — moved cash into a fund
  "sell"         — moved a fund into cash
  "switch"       — swapped one fund straight for another
  "rebalance"    — adjusted an existing mix without fully switching
  "ease-in"      — one slice of a deliberately phased buy (many small rows)
  "contribution" — money landed or left (a deposit, or a withdrawal with contributed < 0), no trade decision
  "hold"         — periodic snapshot, nothing traded
  "end"          — final snapshot on p.endIdx, when nothing else happened that day
You may append detail after the word ("buy — 3 of 5 slices"); the app matches on the leading word.

When to push a row:
- ALWAYS on p.startIdx ("start") and on p.endIdx ("end"). A trade on p.endIdx keeps its own word
  ("buy", "sell"…): the data's last day is today, and the chart marks that trade as the action to take
  at today's close. Write: if (i === p.endIdx && action === "hold") action = "end";
- ALWAYS for every trade, every rebalance, and every ease-in slice.
- ALWAYS for every day in p.contributions, deposit or withdrawal (action "contribution", contributed = that day's amount).
- Plus at least one "hold" snapshot per month when p.weeklyDisplay is false/undefined — or per WEEK
  when p.weeklyDisplay is true — or EVERY day when p.dailyDisplay is true (the signal chart's detail
  run). Skipping this on a weekly run is the single most common way a strategy
  ends up looking "blocky" next to the built-in engines: the chart step-resamples your sparse log onto
  its own weekly axis, so any week you didn't log renders as a flat line even though the real price kept
  moving. A cheap correct check inside your day loop (mirrors what the run() function already tracks):
    var monthEnd = i === p.endIdx || data.dates[i + 1].slice(0, 7) !== data.dates[i].slice(0, 7);
    var weekEnd = p.weeklyDisplay && (i === p.endIdx ||
      Math.floor((Date.parse(data.dates[i]) / 86400000 + 3) / 7) !== Math.floor((Date.parse(data.dates[i + 1]) / 86400000 + 3) / 7));
    if (contributed || action !== "hold" || monthEnd || weekEnd || p.dailyDisplay) { /* push the row */ }
  Those two checks are for logging only. A rule that TRADES at a month or week end must not count
  p.endIdx as one: past the last row, take the next weekday as the next date, so the latest day
  trades only when it really ends the month or week.

=== COLUMNS: tooltips for your table ===
Optional but strongly wanted: a top-level "columns" array describing your log's keys. Each entry is
  { key: "<the log key>", label: "Short header", tip: "Plain-English explanation" }
The tip appears behind an ⓘ next to the column header, so write it for someone who has never read the
code: what the number means, when it's blank, and how it relates to the other columns. The app already
has tips for the standard keys (date, value, action, held, price, shares, cash, invested, contributed,
fee) — describe those only if your strategy uses them unusually, and always describe your own keys.

=== LINES: the signal mini chart for your computed levels ===
Every level a rule trades against goes on the chart: each entry line, each exit line, each switch or
hedge level, and the center they are measured from. The user must see at a glance where the next
trade fires, without working it out from the rule text. Before you finish, go through your rules one
by one and name the line each one's trades cross: a level on a price is a line in that price's
group; a rule on anything else (an index such as data.nfci, a percent, a close against the prior
close) gets a group of its own with that reading as its first line and its threshold as a line; a
stop or target that exists only while a position is open is a line that logs null while flat. Only
timing has no line (checked at month end, N days held, N closes in a row), and its trade note says
which timing fired. A rule with no line is a bug. Declare them as lines:
  lines: [ { key: "assetPrice", label: "TQQQ price" }, { key: "median", label: "Median (250d)" },
           { key: "upper", label: "Sell above (+55%)" }, { key: "lower", label: "Buy back below (−28%)" } ]
- "key" names a numeric field you add to EVERY log row once the value exists (median: 405.2 — the raw
  number, same units you compare against), so the line runs unbroken through the whole run. A level
  logged only on trade days, or only while the price is near it, is invisible most of the time. Rows
  before the warm-up simply omit the key; the line starts where the data does. A level that only
  applies while a condition holds (a buy-back line behind a slope gate, say) keeps its always-on line
  AND adds a second one that logs null on the other days: that one breaks where the gate fails and
  the hover leaves it out, so the user sees both the level and when the rule was live.
- A rule written as a percentage ("sell 5% under the median") still gets its own line, at the price
  it resolves to (median × 0.95): the user compares prices, not percentages.
- Declared lines draw together in a small "Signal chart" inside the strategy's side panel, on their
  own scale — never on the main portfolio chart — each with an eye-toggle (all shown by default).
  Declare only levels a rule actually uses, in raw units, no rescaling.
- The price being compared (the fund your rule reads, which may differ from the fund you trade) is
  the FIRST line, so the user can watch it cross your levels: { key: "assetPrice", label: "TQQQ price" }.
- The chart adds TQQQ's price itself, in a panel at the bottom, whenever no line of yours draws
  TQQQ's close: do not declare TQQQ's price only to have it there.
- Colours are the chart's: a line whose label starts with a fund's ticker ("TQQQ price", "SPY 430-day
  return", "TQQQ ahead of QQQ") draws in that fund's colour, the same colour the fund has on every
  chart; every other line takes the chart's level palette in the order declared.
- A rule on a percent that is no price (a volatility, a share of the account) draws in percent: give
  its lines unit: "%" and log the percent itself (40 for 40%). An index reading that is neither (a
  stress index such as data.nfci) takes unit: "num". Do not mix units inside one group.
- Rules on different things go in separate groups, one panel each, stacked on one date axis: give
  each line group: "<short name>" (lines without one form the first panel). Panels stack in the
  order their groups first appear in lines: declare first the group whose rules trade most, last
  the one that trades least (a credit veto that rarely fires). Two funds' prices are
  different things, and so are a price, a percent and an index. A group needs a level of its own:
  a fund your rule only trades, with no level on it, gets no line. Each group's FIRST line is what its
  levels are compared with. On each trade row, firedBy: "<group name>" names the group whose rule
  fired the trade: its mark goes in that panel only (a sale on the median line shows nothing on a
  stress index). A trade row without firedBy is marked in the first panel, on the group's first line;
  markOn: "<line key>" puts the mark on that line of the panel instead (the fund that took the lead). A trade row may also
  carry why: "<one plain sentence>", the reason alone, in everyday words with its number
  (why: "SOXX is 16% behind QQQ over 20 days"): on the day of the trade the strategy's card
  names the trade and the ⓘ beside it says this line. Without it the ⓘ says the note's first
  clause.
  Example, a rule on
  TQQQ's median and on TQQQ's lead over QQQ:
    { key: "assetPrice", label: "TQQQ price", group: "TQQQ price" }, { key: "median", label: "Median (250d)", group: "TQQQ price" },
    { key: "leadPct", label: "TQQQ ahead of QQQ", unit: "%", group: "TQQQ vs QQQ" }, { key: "ceiling", label: "Ceiling", unit: "%", group: "TQQQ vs QQQ" }
  A later group draws at a quarter of the first panel's height with up to three lines, taller with
  more; tall: true on one of its lines draws it at full height (a second fund's price over its
  relative pricing, say). A percent group draws on a log axis unless a line in it reaches zero or
  below; linear: true on one of its lines draws it on an even axis (an interest rate that sits near
  zero for years). Max 6 lines per group, 8 groups.
  priceKey: "floorPx" on a line names the price its level sits at, logged under that key: the chart
  writes it in brackets after the line's name, "Floor ($50.22)", so an order can be set at it. For a
  level relative to another fund (TQQQ's lead over QQQ) log the close the two reach together, QQQ
  moving a third of TQQQ's move from the prior close: that price holds through the day, where the
  close that reads the level at QQQ's price right now moves with QQQ. Log null when there is none.

=== OWN MONEY: a rule that decides how much goes in (only when the rule says so) ===
Most strategies trade the money the app hands them (p.initial, p.contributions). Some rules decide the
deposits themselves: "buy 1 share every week, 2 when the price is under its 50-day average". For those,
put money: "own" at the top level of your object, next to params, and then:
- Ignore p.initial and p.contributions. Start with cash = 0.
- On each deposit add the amount to cash, make the trade your rule calls for, and log that row with
  contributed = the amount (negative takes money out) and invested = the running total. Every deposit
  gets its own row, the first one included.
- Everything else is as above: value is cash plus what you hold, and the action words, rows and lines
  are the same.
While such a strategy is shown, the app runs every line on the chart on your deposits and measures your
CAGR on them; the user's own Initial Investment and Monthly Contribution are off meanwhile.

=== SIGNALS: the live dashboard (do this — it is what users check first) ===
Return a "signals" object alongside your log describing WHERE EVERY RULE STANDS ON THE FINAL DAY of
the run, so the user can see what the strategy would do with fresh money today without reading the log.
  return { log: log, signals: { cards: [...], decision: {...} } }
Compute it from the values you already have on the last bar (p.endIdx) — no second pass.

cards: 4–6 gauges, each { label, value, sub, tip, tone, icon }
  label — short, e.g. "QQQ vs 200-day avg"
  value — the headline number as a STRING you format: "▲ +6.42%", "77", "44.4"
  sub   — the supporting line under it: "$740.86 vs $696.17 avg", "since QQQ last crossed"
  tip   — plain-English explanation for the ⓘ: what it measures and which way it pushes the decision
  tone  — "good" (green) / "bad" (red) / omit for neutral. Colour the STATE, not the sign: a gauge
          sitting safely below its sell trigger is "good" even when the number is negative.
  icon  — one of: trendUp trendDown clock sliders activity shield dollar flag
  Give one card per rule your strategy actually uses (trend, each oscillator, each override, any
  band/buffer), so every knob in your params has a visible live reading.

decision: what a lump sum would do TODAY — { action, note, tone, reasons: [...] }
  action  — the verdict in 2–4 words: "Buy TQQQ", "Stay in cash", "Move to cash"
  note    — why, in a short clause: "eased in over 15 trading days", "buy signal is off"
  tone    — "good" if the action is to be invested, "bad" if it is to sit out/de-risk
  reasons — one row per rule, each { name, val, tag, lean }:
      name "Trend" · val "QQQ +6.42% vs 200d" · tag "in · TQQQ" · lean "buy"
      lean is one of "buy" "out" "cash" "hold" and colours the row's dot.
  The decision must AGREE with the rules you coded — derive it from the same variables, don't restate
  the description.

=== SERIES and EXPLAIN: extra lines on the main chart, and your rules in words ===
- series: [{ key, label, dash }] declares dollar lines that belong on the main portfolio chart beside
  your strategy's line (what the fund side holds, a target it steers to, the cash side). Log the value
  under its key on every row; dash is "dot", "dash" or "dashdot". Each gets an eye chip in the side
  panel and starts hidden. Prices, percents and indexes go in lines (the signal chart), never here.
- explain: a string you return from run() that walks through your rules with the current settings,
  shown under the log. Blank lines split blocks; "## " starts a heading, "- " a list item; **bold**
  marks the numbers that matter. Plain text only.

=== HOLDINGS: a strategy that can hold several funds at once ===
If your strategy can hold more than one fund on the same day (easing from one fund into another,
a slice in a second fund), also return holdings: one entry per trading day of the run, after that
day's trades: { date, h: { tqqq: shares, qqq: shares }, cash }. The max drawdown is then revalued
from them at every daily close. Leave it out when each log row holds one fund (held + shares + cash).

=== HOW THE CHART USES THE LOG ===
- Every "buy" / "sell" / "switch" / "rebalance" row is drawn as a symbol on your strategy's line at
  that date, and hovering it shows that row's detail. Rows tagged "contribution", "ease-in", "hold",
  "start" and "end" get no symbol, so the chart stays readable.
- The log table lists every row with checkboxes to hide the "contribution" and "ease-in" rows.
- Hovering a table row lights up its symbol on the chart and pops the same detail — which only works
  if the row carries the fields above (held, price, value, invested…), so fill them in.

=== HOW THE SIMULATION WORKS ===
- You manage cash and holdings yourself in local variables — nothing is auto-invested.
- Trade at that day's close, data[<id>][i]. tqqq, qld, sso, spxl, soxl, sqqq, soxs and qid are ALREADY leveraged
  products; do not invent additional borrowing or leverage. sqqq, soxs, qid and psq are INVERSE (sqqq and soxs -3x,
  qid -2x, psq -1x): sqqq, qid and psq gain when the Nasdaq falls, soxs when semiconductors fall, and each bleeds in
  any rising or sideways market, the -3x funds worst, so it only makes sense as a short-lived hedge leg.
- Add p.monthly of new cash at each new month (grown by p.annualRaise per calendar year).
- Decide each day using only data up to that day (no look-ahead / no future prices).

=== IF MY STRATEGY NAMES A KNOWN STRATEGY ===
- If my description references a named or published strategy (e.g. "9sig" / "9 Sig", "dual momentum",
  "HFEA", "risk parity", "200-day SMA timing", "Dalio All-Weather"), look it up — search the web if you
  have browsing — and implement its ACTUAL, correct rules and parameters. Do not guess from the name.

=== A COMPLETE, WORKING EXAMPLE (for reference — do NOT just copy it) ===
{
  name: "Trend filter (fund vs park)",
  // It implements this description: "hold TQQQ while QQQ is above its 200-day average with a 1%
  // cross buffer, park in cash otherwise". Note every param traces to those words — the signal
  // ticker is a param ONLY because the description measures QQQ but trades TQQQ, and the buffer
  // is a param ONLY because the description asks for one. Nothing else was invented.
  params: [
    { id: "asset", label: "Fund traded", text: "Hold {} while the trend is up.", default: "tqqq", options: [
      { value: "tqqq", label: "TQQQ" }, { value: "qld", label: "QLD" },
      { value: "spxl", label: "SPXL" }, { value: "sso", label: "SSO" },
      { value: "qqq",  label: "QQQ" },  { value: "spy", label: "SPY" } ] },
    { id: "park", label: "Held when out", text: "Hold {} while it is down.", default: "cash", options: [
      { value: "cash", label: "Cash" }, { value: "qqq", label: "QQQ" },
      { value: "spy",  label: "SPY" },  { value: "sso", label: "SSO" } ] },
    { id: "signal", label: "Signal read from", text: "The trend is up while {} closes above its line.", default: "qqq", options: [
      { value: "qqq", label: "QQQ" }, { value: "spy", label: "SPY" }, { value: "tqqq", label: "TQQQ" } ] },
    { id: "window", label: "Window (days)", text: "The line covers the last {} days.", default: 200, options: [
      20,30,40,50,60,70,80,90,100,110,120,130,140,150,160,170,180,190,200,
      210,220,230,240,250,260,270,280,300,320,350,400] },
    // The one always-wanted extra knob (see PARAMS): median and moving average
    // are interchangeable center lines, defaulting to what the description names.
    { id: "stat", label: "Center line", text: "Use the {} of those closes as the line.", options: [
      { value: "sma", label: "Moving average" }, { value: "median", label: "Median" } ], default: "sma" },
    { id: "band", label: "Cross buffer (%)", text: "A cross counts once the close is {} past the line.", unit: "%", default: 1, options: [
      0,0.25,0.5,0.75,1,1.25,1.5,1.75,2,2.5,3,3.5,4,4.5,5,6,7,8,10] },
    { id: "cashRate", label: "Cash interest (%/yr)", text: "Cash earns {} a year.", unit: "%", fit: false, default: 2, options: [
      0,0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,7,8] },
    { id: "tradeCost", label: "Trading cost (%)", text: "Each buy and sell costs {} of the amount traded.", unit: "%", fit: false, default: 0.1, options: [
      0,0.01,0.02,0.03,0.05,0.1,0.15,0.2,0.25,0.3,0.5,0.75,1] }
  ],
  columns: [
    { key: "signalPrice", label: "Signal", tip: "Closing price of the fund the trend is read from. Usually the plain index, which can differ from the fund you trade." },
    { key: "signalSma", label: "Center", tip: "The signal fund's center line over the Window you set. A moving average or median, per the Center line setting. Above it: in the trend. Below it: out." },
    { key: "abovePct", label: "Above line", tip: "How far the price is above (+) or below (−) its line. It trades once this passes your buffer." }
  ],
  lines: [
    { key: "signalPrice", label: "Signal price" },    // the close the rule reads — first, so crossings show
    { key: "signalSma", label: "Center line" },       // the level the trend rule compares against — see LINES
    { key: "enterLine", label: "Enter above (+band)" },
    { key: "exitLine", label: "Exit below (−band)" }
  ],
  run(data, p) {
    const log = [];
    const sig = data[p.signal] || data.qqq;
    const W = p.window, band = (p.band || 0) / 100;
    const cost = (p.tradeCost || 0) / 100;
    const dayRate = Math.pow(1 + (p.cashRate || 0) / 100, 1 / 252) - 1;
    const priceOf = (id, i) => (id === "cash" || !data[id]) ? 0 : data[id][i];
    let cash = p.initial, shares = 0, held = "cash";
    let sma = 0, above = 0;                                   // last bar's readings, for the signals block
    let invested = p.initial;
    // Rolling center line: seed once from the warm-up window, then add/drop one
    // day at a time. The window lives as a running sum (the average) AND a
    // sorted array (the median) so the Center line param is free either way.
    const useMed = p.stat === "median";
    let sum = 0, n = 0;
    const win = [];
    const lb = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; };
    const ins = (v) => { win.splice(lb(v), 0, v); sum += v; n++; };
    const rem = (v) => { const k = lb(v); if (k < win.length && win[k] === v) { win.splice(k, 1); sum -= v; n--; } };
    for (let k = Math.max(0, p.startIdx - W + 1); k <= p.startIdx; k++) if (sig[k] > 0) ins(sig[k]);
    for (let i = p.startIdx; i <= p.endIdx; i++) {
      if (i > p.startIdx) {
        if (sig[i] > 0) ins(sig[i]);
        const out = i - W;
        if (out >= 0 && sig[out] > 0) rem(sig[out]);
      }
      const month = data.dates[i].slice(0, 7);
      let contributed = 0, action = "hold", note = "", fee = 0;
      cash *= 1 + dayRate;                                    // idle cash earns interest
      const amt = p.contributions[data.dates[i]] || 0;        // a deposit, or a withdrawal when negative
      if (amt !== 0) {
        cash += amt; contributed = amt; invested += amt; action = "contribution";
<<withdrawal rule>>
      }
      sma = n > 0 ? (useMed ? (n % 2 ? win[(n - 1) >> 1] : (win[n / 2 - 1] + win[n / 2]) / 2) : sum / n) : 0; // hoisted: the signals block below reads the last bar's values
      above = sma > 0 ? sig[i] / sma - 1 : 0;
      let want = held;
      if (sma > 0) {
        if (above > band) want = p.asset;
        else if (above < -band) want = p.park;
      }
      if (want !== held) {                                    // one leg out, one leg in
        const oldPx = priceOf(held, i);
        if (held !== "cash" && oldPx > 0) {                   // sell leg pays the cost
          const gross = shares * oldPx, f = gross * cost;
          cash += gross - f; fee += f; shares = 0;
        }
        const newPx = priceOf(want, i);
        if (want !== "cash" && newPx > 0) {                   // buy leg pays it too
          const f = cash * cost;
          shares = (cash - f) / newPx; fee += f; cash = 0;
        }
        action = held === "cash" ? "buy" : want === "cash" ? "sell" : "switch";
        note = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(1) + "% vs " + (useMed ? "median" : "SMA");
        held = want;
      } else if (held !== "cash" && cash > 0 && priceOf(held, i) > 0) {
        const f = cash * cost;                                // deploying new cash is a buy
        shares += (cash - f) / priceOf(held, i); fee += f; cash = 0;
      }
      const px = priceOf(held, i);
      const stockVal = shares * px;
      const monthEnd = i === p.endIdx || data.dates[i + 1].slice(0, 7) !== month;
      if (i === p.startIdx) action = "start";
      if (i === p.endIdx && action === "hold") action = "end";
      if (contributed !== 0 || monthEnd || p.dailyDisplay || action !== "hold") {
        log.push({
          date: data.dates[i], value: stockVal + cash, action: action, note: note,
          held: held.toUpperCase(), price: px, shares: shares, holdingsValue: stockVal,
          cash: cash, contributed: contributed, invested: invested, fee: fee,
          signalPrice: sig[i], signalSma: sma, abovePct: above * 100,
          enterLine: sma * (1 + band), exitLine: sma * (1 - band)   // the two levels the rule fires on
        });
      }
    }
    // Live dashboard for the last bar — same variables the loop just used.
    const inTrend = above > band;
    const pctStr = (above >= 0 ? "+" : "−") + Math.abs(above * 100).toFixed(2) + "%";
    const A = p.asset.toUpperCase(), K = p.park === "cash" ? "cash" : p.park.toUpperCase();
    return {
      log: log,
      signals: {
        cards: [
          { label: p.signal.toUpperCase() + " vs " + p.window + "-day " + (useMed ? "median" : "avg"),
            value: (inTrend ? "▲ " : "▼ ") + pctStr, tone: inTrend ? "good" : "bad",
            icon: inTrend ? "trendUp" : "trendDown",
            sub: sig[p.endIdx].toFixed(2) + " vs " + sma.toFixed(2) + (useMed ? " median" : " avg"),
            tip: "The signal fund's last close against its " + p.window + "-day moving average. Above it: hold " + A + ". Below it: move to " + K + "." },
          { label: "Cross buffer", value: "±" + (p.band || 0) + "%", icon: "sliders",
            sub: p.band ? "dead zone around the average" : "no buffer — trades on any cross",
            tip: "How far past the average the price must move before it trades. A wider buffer means fewer whipsaw trades, but later entries and exits." }
        ],
        decision: {
          action: inTrend ? "Buy " + A : (K === "cash" ? "Stay in cash" : "Buy " + K),
          note: inTrend ? "price is above the average" : "trend signal is off",
          tone: inTrend ? "good" : "bad",
          reasons: [
            { name: "Trend", val: p.signal.toUpperCase() + " " + pctStr + " vs " + p.window + "d",
              tag: inTrend ? "in · " + A : "out · " + K, lean: inTrend ? "buy" : "out" }
          ]
        }
      }
    };
  }
}

=== MY STRATEGY (write code that implements THIS) ===
<<describe your strategy here>>`;

// Inject the user's plain-English description into the structured prompt, and
// the library's own withdrawal block (js/strategy-library-code.js) into the
// worked example. The example and the library strategies then share one source
// text for that rule, so what the prompt teaches is what the library runs.
function buildCustomPrompt(desc) {
  const d = (desc || '').trim();
  return CUSTOM_PROMPT
    .replace('<<withdrawal rule>>', () => SELL_HELD_TO_COVER)
    .replace('<<describe your strategy here>>', d || '<<describe your strategy here>>');
}

let _customDataCache = null;
function buildCustomData() {
  if (_customDataCache) return _customDataCache;
  if (typeof daily === 'undefined' || !daily) return { dates: [], tqqq: [], qqq: [], spy: [], qld: [], sso: [], spxl: [], sqqq: [], gld: [], soxl: [], soxx: [], soxs: [], psq: [], qid: [], brkb: [] };
  const dates = daily.map(d => d.date);
  _customDataCache = {
    dates,
    tqqq:  daily.map(d => d.tqqq),
    qqq:   daily.map(d => d.qqq),
    spy:   daily.map(d => d.spy),
    qld:   daily.map(d => d.qld),
    sso:   daily.map(d => d.sso),
    spxl:  daily.map(d => d.spxl),
    sqqq:  daily.map(d => d.sqqq || 0),
    gld:   daily.map(d => d.gld || 0),
    soxl:  daily.map(d => d.soxl || 0),
    soxx:  daily.map(d => d.soxx || 0),
    soxs:  daily.map(d => d.soxs || 0),
    psq:   daily.map(d => d.psq || 0),
    qid:   daily.map(d => d.qid || 0),
    brkb:  daily.map(d => d.brkb || 0),
    // Chicago Fed NFCI (weekly, aligned to daily with a 7-day publication
    // lag in js/data.js). NaN before 1971 or if the fetch failed — strategy
    // code must treat non-finite as "no signal".
    nfci:  (typeof nfciDaily !== 'undefined' && nfciDaily) ? nfciDaily : daily.map(() => NaN),
    // The short rate and Moody's Baa credit spread (js/data.js
    // buildShortRateDaily, buildBaaSpreadDaily: each day's reading used from
    // the next day). NaN before each series starts or if its fetch failed.
    shortRate: (typeof shortRateDaily !== 'undefined' && shortRateDaily) ? shortRateDaily : daily.map(() => NaN),
    baaSpread: (typeof baaSpreadDaily !== 'undefined' && baaSpreadDaily) ? baaSpreadDaily : daily.map(() => NaN),
    // Daily highs and lows of TQQQ, QQQ and SPY (js/data.js's
    // buildHighLowDaily): tqqqHigh, tqqqLow, qqqHigh, ... NaN before each
    // fund's first real bar. A page that did not load them leaves the keys out,
    // and code that needs them (Turnaround Monday) stops with an error.
    ...((typeof highLowDaily !== 'undefined' && highLowDaily) ? highLowDaily : {}),
    // Daily opening prices of every fund (js/data.js's buildOpenDaily): tqqqOpen, qqqOpen, ... NaN where none is known.
    // Left out when they did not load, and code that needs them stops with an error.
    ...((typeof openDaily !== 'undefined' && openDaily) ? openDaily : {}),
    // The Strategy blend's history (js/strategy-blend.js blendDataFor): built on this page from one run of each library
    // strategy, null until then or when built for other dates. Only the library's Strategy blend reads it.
    blend: blendDataFor(dates),
  };
  return _customDataCache;
}
// After the daily rows change (a live price from the quotes proxy): the next
// custom run rebuilds the data and the worker receives it again, and the runs
// that read the latest row run again (customDataStamp in their signature).
let _customDataVersion = 0;
function invalidateCustomData() { rebuildCustomData(); _customDataVersion++; }
// The data object made again and sent to the worker again, its prices as they were: a newly built Strategy blend
// history (js/strategy-library.js buildBlendSeries). The runs that read it run again by customBlendStamp.
function rebuildCustomData() { _customDataCache = null; _customDataSent = false; }
// What a run's signature takes from the Strategy blend's history: when it was built, and when its blend of the starred
// strategies was (made again when a star changes), for code that reads it (data.blend), so such a run is made again
// once either is built again; nothing for other code.
const customBlendStamp = (code) => codeReadsBlend(code) ? 'blend' + (_blendBuilt ? _blendBuilt.series.builtAt + '/' + _blendBuilt.series.starred.builtAt : '') : '';
// The data a run's result stands on, for its signature (customSig): the
// data's version while the run's window reaches the latest row, which a live
// price moves between the files' refreshes, so the result follows the price
// (the user, 2026-11-06: the signal chart kept the file's close). Nothing for
// a run that ends earlier, whose result holds: the day-change badge's run to
// yesterday's close, and the panel chart's history run, of which the chart
// draws only the rows before the main run's range.
function customDataStamp(ctx) { return ctx.isLatestDaySelected ? 'data' + _customDataVersion : ''; }
// A signature without its data stamp, its last field: two that agree on it
// differ only in the live price.
const _sigSansStamp = sig => sig.slice(0, sig.lastIndexOf('|'));

// === Sandboxed execution ================================================
// Custom strategy code is NEVER evaluated on the main thread. It runs inside a
// Web Worker: no DOM, no window/document, no localStorage/cookies, no access to
// the page — and we additionally remove fetch / XMLHttpRequest / WebSocket /
// importScripts, plus a wall-clock timeout that kills runaway loops. The only
// input is public market data, so even hostile shared code can't read anything
// sensitive or reach the network. That makes running a stranger's strategy safe.
//
// A strategy run's end state, which the main thread marks at extended-hours prints for the day's change
// (extendedMoveOf, js/utils.js): a multi-fund strategy's last holdings entry; else the last row's held fund and shares
// with its cash; else, for a row that only names what the whole value sits in ("TQQQ", "CASH", or "TQQQ + CASH" with
// `share`, the fund's percent of the value), that value at the fund's close. Null when the log says none of this.
// res: what the strategy's run returned; log: its rows; data: the data it ran on (dates and a close series per fund).
// The worker gets it as source text (newCustomWorker) for a sidebar strategy's run; the library cards call it for
// theirs (js/strategy-library.js slNowFor).
function runEndHoldings(res, log, data) {
  if (res && Array.isArray(res.holdings) && res.holdings.length) {
    var lastHeld = res.holdings[res.holdings.length - 1], endH = {}, hk;
    for (hk in lastHeld.h) if (typeof lastHeld.h[hk] === 'number') endH[hk] = lastHeld.h[hk];
    return { h: endH, cash: typeof lastHeld.cash === 'number' ? lastHeld.cash : 0 };
  }
  if (!log.length || typeof log[log.length - 1].held !== 'string') return null;
  var lastRow = log[log.length - 1], rowH = {};
  var names = lastRow.held.toLowerCase().split('+').map(function (s) { return s.trim(); });
  var fund = names.filter(function (s) { return s !== 'cash'; });
  if (fund.length > 1) return null;   // one row's shares or share cannot be split between two funds
  if (typeof lastRow.cash === 'number') {
    // The fund by its own name: a "TQQQ + CASH" row's shares are TQQQ's (they went under "tqqq + cash" until
    // 2026-11-29, so such a strategy's day change never moved to the extended-hours prints).
    if (fund.length && lastRow.shares > 0) rowH[fund[0]] = lastRow.shares;
    return { h: rowH, cash: lastRow.cash };
  }
  if (typeof lastRow.value !== 'number') return null;
  var part = names.length === 1 ? (fund.length ? 1 : 0) : lastRow.share / 100;
  var di = data.dates.lastIndexOf(lastRow.date);
  if (part >= 0 && part <= 1 && (!fund.length || (data[fund[0]] && data[fund[0]][di] > 0))) {
    if (fund.length && part > 0) rowH[fund[0]] = lastRow.value * part / data[fund[0]][di];
    return { h: rowH, cash: lastRow.value * (1 - part) };
  }
  return null;
}

// The function below is stringified (never called on the main thread) and runs
// inside the worker.
function customWorkerMain() {
  // Strip anything that could exfiltrate, persist, or spawn more workers.
  ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'indexedDB', 'caches',
   'Notification', 'SharedWorker', 'Worker', 'BroadcastChannel'].forEach(function (k) {
    try { self[k] = undefined; } catch (e) {}
  });
  var DATA = null, DATA_ROWS = null;   // DATA_ROWS: DATA as daily row objects, built on first need
  function dataRows() {
    if (!DATA_ROWS) DATA_ROWS = DATA.dates.map(function (d, i) {
      return { date: d, tqqq: DATA.tqqq[i], qqq: DATA.qqq[i], spy: DATA.spy[i], qld: DATA.qld[i], sso: DATA.sso[i], spxl: DATA.spxl[i], sqqq: DATA.sqqq[i], gld: DATA.gld[i], soxl: DATA.soxl[i], soxx: DATA.soxx[i], soxs: DATA.soxs[i], psq: DATA.psq[i], qid: DATA.qid[i], brkb: DATA.brkb[i] };
    });
    return DATA_ROWS;
  }
  // A run's final value and max drawdown, as the main thread's fitScore reads them off a full answer: the last
  // finite value among the rows with a date; the drawdown of the returned holdings revalued at every daily
  // close, else of the rows' held, shares and cash so revalued, else of the rows' values. Null with no value.
  // What a run returned as its rows, and of them the ones with a date.
  function rawLogOf(res) {
    var rawLog = Array.isArray(res) ? res : (res && Array.isArray(res.log) ? res.log : null);
    if (!rawLog) throw new Error('Your function must return an array of { date, value } (or { log: [...] }).');
    return rawLog;
  }
  function datedRows(rawLog) {
    var rows = [], ri;
    for (ri = 0; ri < rawLog.length; ri++) if (rawLog[ri] && rawLog[ri].date != null) rows.push(rawLog[ri]);
    return rows;
  }
  function needDrawdownMeasures() {
    if (typeof computeDailyMaxDrawdownMulti !== 'function' || typeof buildCustomDDControls !== 'function' || typeof computeMaxDrawdown !== 'function') {
      throw new Error('This page cannot score a run in its worker: the drawdown measures (js/metrics.js, js/analytics.js) are not loaded.');
    }
  }
  // The last finite value among dated rows, or null.
  function finalOf(rows) {
    var final = null, ri;
    for (ri = rows.length - 1; ri >= 0 && final == null; ri--) { var fv = rows[ri].value; if (typeof fv === 'number' && isFinite(fv)) final = fv; }
    return final;
  }
  function scoreOf(rawLog, res) {
    needDrawdownMeasures();
    var rows = datedRows(rawLog), final = finalOf(rows);
    if (final == null) return null;
    var dd = null;
    if (res && Array.isArray(res.holdings) && res.holdings.length) dd = computeDailyMaxDrawdownMulti(res.holdings, dataRows());
    if (!dd) { var controls = buildCustomDDControls(rows); if (controls) dd = computeDailyMaxDrawdownMulti(controls, dataRows()); }
    if (!dd) dd = computeMaxDrawdown(rows.map(function (r) { return r.value; }), rows.map(function (r) { return r.date; }));
    return { final: final, dd: dd.pct };
  }
  // One run's two numbers at several last days (js/daily-fit.js fits the same settings on a run of last days).
  // p.scoreEnds: rows of the price history, rising, the last one the run's own last day. The answer holds two
  // numbers for each of them: the final value and the max drawdown scoreOf gives the run that stops on that day
  // (the day's own run).
  //   A run to a later day writes the rows of a run to an earlier one up to that day: a rule reads nothing
  //   after the close it is at. The own run writes one row more, on its last day.
  //   The own run's drawdown is its holdings valued at each close, its last close by that last row. So the
  //   closes before a day are valued here on the long run's holdings, and the day itself on what the own
  //   run holds at its end.
  //   What it holds at its end is known from the long run where the holdings in force are of that very day or
  //   hold no cash: cash earns interest day by day, and a run books it only where it writes a row. For a
  //   strategy whose holdings are read off its rows, any other day's last row comes from a second run that
  //   writes a row every day (p.dailyDisplay: the same days and sums, more rows).
  //   A strategy that returns its holdings has its final value read off its last row all the same (scoreOf),
  //   and that row can be days old (9sig as code writes one a quarter: its own run's final value is then the
  //   value of days ago). So such a run answers a day only where it wrote a row on that very day, with that
  //   row's value; any other day is answered with [NaN, -1], "ask the day's own run".
  //   A day before the run's first value is [NaN, the fall so far].
  // p.scoreEveryDay: a strategy that returns its holdings is read off its run that writes a row every day, alone.
  //   The long run of 10-25 - SOXL, TQQQ, QQQ writes a row on a trade and at a month's end, so it answered 33
  //   of 260 days and every other day's fit ran each of its sets again: the second day of a fit from 2010 took
  //   203,297 runs for 152,286 sets, more than its first (15 December 2026). Its run that writes a row every
  //   day has each day's own two numbers (533 of 533 days). Not every strategy's has: the last row of Bare
  //   Growth target's own run is off its longer run's row of that day, a digit on some settings and percents
  //   on others, and so is 9sig's as code with monthly money. So the caller says when (js/daily-fit.js asks
  //   both ways on the days it is about to fit, dailyFitProbe).
  // tests/daily-fit-shared-runs.cjs holds library entries to this, answer by answer.
  function scoresAtEnds(mod, p, memo) {
    needDrawdownMeasures();
    var ends = p.scoreEnds, k;
    if (!Array.isArray(ends) || !ends.length || ends[ends.length - 1] !== p.endIdx) throw new Error('scoreEnds must end on the run\'s own last day.');
    for (k = 1; k < ends.length; k++) if (!(ends[k] > ends[k - 1])) throw new Error('scoreEnds must rise.');
    // Holdings at a close, as computeDailyMaxDrawdownMulti values them.
    function worth(c, row) { var v = c.cash || 0, h = c.h || {}, a; for (a in h) { var px = row[a]; if (px > 0) v += h[a] * px; } return v; }
    var daily = dataRows();
    // One run read at every last day: { out (two numbers a day), open (the days it cannot say), fromRows (its
    // holdings are read off its rows), rows }.
    function read(res) {
      var rows = datedRows(rawLogOf(res)), fromRows = !(res && Array.isArray(res.holdings) && res.holdings.length);
      var controls = fromRows ? buildCustomDDControls(rows) : res.holdings;
      if (!controls || !controls.length) throw new Error('This run cannot be scored at several last days: it does not say what it holds.');
      var startDate = controls[0].date, out = [], open = [], i;
      var ci = 0, di = 0, peak = -Infinity, maxDD = 0, final = NaN, rowValue = {};
      if (!fromRows) for (i = 0; i < rows.length; i++) if (typeof rows[i].value === 'number' && isFinite(rows[i].value)) rowValue[rows[i].date] = rows[i].value;
      for (i = 0; i < ends.length; i++) {
        var day = DATA.dates[ends[i]], before = null;
        for (; di < daily.length && daily[di].date <= day; di++) {
          var row = daily[di];
          if (row.date === day) before = { peak: peak, maxDD: maxDD };   // the walk up to the close before
          if (row.date < startDate) continue;
          while (ci + 1 < controls.length && controls[ci + 1].date <= row.date) ci++;
          var v = worth(controls[ci], row);
          if (!isFinite(v) || v <= 0) continue;
          final = v;
          if (v > peak) peak = v;
          if (peak > 0 && (peak - v) / peak > maxDD) maxDD = (peak - v) / peak;
        }
        var held = controls[ci].date === day || !controls[ci].cash, known = !isFinite(final) || (held && (fromRows || day in rowValue));
        out.push(known ? (fromRows || !isFinite(final) ? final : rowValue[day]) : NaN, known ? maxDD : -1);
        if (!known) open.push({ k: i, day: day, row: daily[ends[i]], before: before });
      }
      return { out: out, open: open, fromRows: fromRows, rows: rows };
    }
    var everyDay = {}, key, every = null;
    for (key in p) everyDay[key] = p[key];
    everyDay.dailyDisplay = true;
    if (p.scoreEveryDay) {
      every = read(mod.run(DATA, everyDay, memo));
      if (!every.fromRows) return every.out;
    }
    var plain = read(mod.run(DATA, p, memo)), out = plain.out, open = plain.open;
    if (!open.length || !plain.fromRows) return out;
    var daysRows = every ? every.rows : datedRows(rawLogOf(mod.run(DATA, everyDay, memo))), byDate = {}, bi;
    for (bi = 0; bi < daysRows.length; bi++) byDate[daysRows[bi].date] = daysRows[bi];
    for (k = 0; k < open.length; k++) {
      var o = open[k], last = byDate[o.day], own = last ? buildCustomDDControls([last]) : null;
      if (!own || typeof last.value !== 'number' || !isFinite(last.value)) continue;   // no row of that day: its own run is asked
      var value = worth(own[0], o.row), top = o.before.peak, fall = o.before.maxDD;
      if (isFinite(value) && value > 0) {
        if (value > top) top = value;
        if (top > 0 && (top - value) / top > fall) fall = (top - value) / top;
      }
      out[2 * o.k] = last.value;
      out[2 * o.k + 1] = fall;
    }
    return out;
  }
  function sanitize(raw) {
    var s = String(raw || '').trim();
    var f = s.match(/```[a-zA-Z0-9]*\s*([\s\S]*?)```/);
    if (f) s = f[1].trim();
    s = s.replace(/^\s*(?:module\.exports\s*=|export\s+default|const\s+\w+\s*=|let\s+\w+\s*=|var\s+\w+\s*=)\s*/, '').trim();
    s = s.replace(/;\s*$/, '').trim();
    return s;
  }
  function asMod(m) {
    if (typeof m === 'function') return { name: null, run: m, params: undefined };
    if (m && typeof m.run === 'function') return { name: m.name || null, run: m.run, params: m.params, columns: m.columns, lines: m.lines, series: m.series, money: m.money, score: typeof m.score === 'function' ? m.score : null };
    return null;
  }
  // Column metadata ({ key, label, tip }) the strategy declares for its log —
  // accepted either top-level on the object or on run()'s return. Sanitized to
  // plain strings here so nothing but data crosses back out of the sandbox.
  function readColumns(raw) {
    if (!Array.isArray(raw)) return null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var c = raw[i];
      if (!c) continue;
      if (typeof c === 'string') { out.push({ key: c }); continue; }
      if (c.key == null) continue;
      out.push({
        key: String(c.key),
        label: c.label != null ? String(c.label) : null,
        tip: c.tip != null ? String(c.tip) : (c.tooltip != null ? String(c.tooltip) : null),
      });
    }
    return out.length ? out : null;
  }
  // Auxiliary chart lines ({ key, label }) the strategy declares — each key
  // names a numeric field its log rows carry (e.g. a signal line like a
  // median and its overextension threshold). Toggled from the strategy's
  // panel like 9sig's Holding/Target/Cash. Same sanitize-to-primitives rule
  // as readColumns; capped so a runaway declaration can't flood the chart:
  // 6 lines a group, 8 groups (a group is a panel of its own, see LINES). A combined strategy (stitchCode in
  // js/strategy-library-code.js) draws the panels of each of its strategies: its lines name the strategy they are
  // from (of), and the 8 groups count for each.
  // Dollar lines for the main chart, beside the strategy's own line (series in the
  // prompt): { key, label, dash: "dot" | "dash" | "dashdot" }, at most 6.
  function readSeries(raw) {
    if (!Array.isArray(raw)) return null;
    var out = [];
    for (var i = 0; i < raw.length && out.length < 6; i++) {
      var s = raw[i];
      if (!s || s.key == null) continue;
      out.push({ key: String(s.key), label: s.label != null ? String(s.label).slice(0, 60) : String(s.key),
        dash: ['dot', 'dash', 'dashdot'].indexOf(s.dash) >= 0 ? s.dash : 'dash' });
    }
    return out.length ? out : null;
  }
  // The strategy's own explanation with its current settings (explain in the
  // prompt): plain text, kept as text; the page renders its light markup.
  function readExplain(raw) {
    return typeof raw === 'string' && raw.trim() ? raw.slice(0, 8000) : null;
  }
  // Short lines a strategy shows beside its settings, by name ({ key: text }; a section's `note` names one).
  function readNotes(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = {}, n = 0, key;
    for (key in raw) if (n < 50 && typeof raw[key] === 'string' && raw[key].trim()) { out[String(key).slice(0, 40)] = raw[key].slice(0, 200); n++; }
    return n ? out : null;
  }
  // A strip along the main chart's foot: the log column it reads ({ key }) and a name for each value ({ names }).
  function readStrip(raw) {
    if (!raw || typeof raw.key !== 'string' || !raw.names || typeof raw.names !== 'object') return null;
    var names = {}, n = 0, v;
    for (v in raw.names) if (n < 12 && typeof raw.names[v] === 'string') { names[String(v)] = raw.names[v].slice(0, 160); n++; }
    return n ? { key: raw.key.slice(0, 40), names: names } : null;
  }
  function readLines(raw) {
    if (!Array.isArray(raw)) return null;
    var out = [], perGroup = {}, groups = {};
    for (var i = 0; i < raw.length; i++) {
      var l = raw[i];
      if (!l) continue;
      var line;
      if (typeof l === 'string') line = { key: l, label: l };
      else {
        if (l.key == null) continue;
        line = { key: String(l.key), label: l.label != null ? String(l.label) : String(l.key) };
        if (l.unit === '%' || l.unit === 'num') line.unit = l.unit;   // a percent or plain-number line (see LINES in the prompt)
        if (l.group != null && String(l.group).trim()) line.group = String(l.group).trim().slice(0, 40);
        if (l.tall === true) line.tall = true;   // its panel at full height (see LINES in the prompt)
        if (l.linear === true) line.linear = true;   // its panel on an even axis (see LINES in the prompt)
        if (typeof l.priceKey === 'string' && l.priceKey.trim()) line.priceKey = l.priceKey.trim().slice(0, 40);   // the log key with the level's price, shown in brackets (see LINES in the prompt)
      }
      var g = line.group || '', owner = typeof l.of === 'number' ? l.of : '';
      if (!(g in perGroup)) { if ((groups[owner] || 0) >= 8) continue; perGroup[g] = 0; groups[owner] = (groups[owner] || 0) + 1; }   // 8 panels: the 1983 fit draws price, lead, Monday, SOXL price, SOXL lead, Big days, Month-end dip and NFCI
      if (perGroup[g] >= 6) continue;
      perGroup[g]++;
      out.push(line);
    }
    return out.length ? out : null;
  }
  // Live signal dashboard the strategy reports for its LAST evaluated day:
  // { cards: [{ label, value, sub, tip, tone, icon, delta: { text, tone } }],
  // decision: { action, note, tone, reasons: [{ name, val, tag, lean }] } }.
  // Same sanitize-to-primitives rule as readColumns — only plain strings (or,
  // for `delta`, a plain {text,tone} pair of strings) cross back out of the
  // sandbox.
  function readSignals(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var S = function (v) { return v == null ? null : String(v); };
    var cards = [], i, c, delta;
    if (Array.isArray(raw.cards)) {
      for (i = 0; i < raw.cards.length && cards.length < 12; i++) {
        c = raw.cards[i];
        if (!c || c.label == null) continue;
        delta = (c.delta && typeof c.delta === 'object' && c.delta.text != null)
          ? { text: S(c.delta.text), tone: S(c.delta.tone) } : null;
        cards.push({ label: S(c.label), value: S(c.value), sub: S(c.sub),
                     tip: S(c.tip), tone: S(c.tone), icon: S(c.icon), delta: delta });
      }
    }
    var d = null, reasons = [], r;
    if (raw.decision && typeof raw.decision === 'object') {
      if (Array.isArray(raw.decision.reasons)) {
        for (i = 0; i < raw.decision.reasons.length && reasons.length < 10; i++) {
          r = raw.decision.reasons[i];
          if (!r || r.name == null) continue;
          reasons.push({ name: S(r.name), val: S(r.val), tag: S(r.tag), lean: S(r.lean) });
        }
      }
      d = { action: S(raw.decision.action), note: S(raw.decision.note),
            tone: S(raw.decision.tone), reasons: reasons };
    }
    if (!cards.length && !d) return null;
    return { cards: cards, decision: d, asOf: S(raw.asOf) };
  }
  function evalMod(code) {
    var base = sanitize(code), cands = [base], t = base, k;
    for (k = 0; k < 4 && /^\(/.test(t) && /\)$/.test(t); k++) { t = t.slice(1, -1).trim(); cands.push(t); }
    var fo = Math.min.apply(null, ['{', '('].map(function (c) { var i = base.indexOf(c); return i < 0 ? Infinity : i; }));
    var lc = Math.max(base.lastIndexOf('}'), base.lastIndexOf(')'));
    if (isFinite(fo) && fo > 0 && lc > fo) cands.push(base.slice(fo, lc + 1));
    var fb = base.indexOf('{'), lb = base.lastIndexOf('}');
    if (fb >= 0 && lb > fb) cands.push(base.slice(fb, lb + 1));
    if (base.length > 4 && /^\(\{/.test(base) && /\}\)$/.test(base)) cands.push(base.slice(2, -2).trim());
    var mod = null, lastErr;
    for (var ci = 0; ci < cands.length; ci++) {
      var c = cands[ci]; if (!c) continue;
      try { var r = asMod((new Function('"use strict"; return (' + c + '\n);'))()); if (r) { mod = r; break; } } catch (e) { lastErr = e; }
      try { var r2 = asMod((new Function('"use strict";\n' + c + '\n'))()); if (r2) { mod = r2; break; } } catch (e2) { lastErr = e2; }
    }
    if (!mod) throw new Error('Could not read a strategy — it must be a function run(data, p) or an object with one (no surrounding text or code fences). ' + (lastErr ? lastErr.message : ''));
    return mod;
  }
  function coerce(sp, raw) {
    // options: [true, false] declares a toggle (CUSTOM_PROMPT's documented
    // shape) — without this check the string branch below turned the value
    // into "true"/"false", both truthy, so `if (p.myToggle)` was always on.
    var boolish = (sp.type === 'bool' || sp.type === 'boolean') ||
      (Array.isArray(sp.options) && typeof sp.options[0] === 'boolean') ||
      (typeof sp.default === 'boolean');
    if (boolish) return raw === true || raw === 'true' || raw === '1' || raw === 1;
    var numeric = (sp.type === 'number') || ('min' in sp) || ('max' in sp) || ('step' in sp) || (Array.isArray(sp.options) && typeof sp.options[0] === 'number') || (typeof sp.default === 'number');
    if (numeric) { var n = Number(raw); return isFinite(n) ? n : (sp.default != null ? sp.default : 0); }
    return raw != null ? String(raw) : (sp.default != null ? String(sp.default) : '');
  }
  // A strategy asks for the day's money by date at every close (p.contributions[date]) and nearly every answer is
  // none. V8 answers "none" slowly from a small plain object (no amount to a dozen: 0.40 ms over sixteen years of
  // closes, a fifth of a short strategy's run) and quickly from an object it keeps as a hash table (0.06 ms), which
  // an object becomes when a property that is not its newest is deleted. What the object holds stays as it was.
  var TABLE_KEYS = [Symbol('first'), Symbol('second')];
  function asLookupTable(o) {
    o[TABLE_KEYS[0]] = 0; o[TABLE_KEYS[1]] = 0;
    delete o[TABLE_KEYS[0]]; delete o[TABLE_KEYS[1]];
    return o;
  }
  // The last code text read, its strategy and its settings; memo is what that strategy's run and its score keep
  // between calls on these prices (new with the code, and with the prices): each takes it as its third argument.
  var compiled = { code: null, mod: null, schema: null, memo: {} };
  self.onmessage = function (e) {
    var msg = e.data || {};
    if (msg.type === 'data') { DATA = msg.data; DATA_ROWS = null; compiled.memo = {}; return; }
    if (msg.type !== 'run') return;
    var out;
    try {
      // The strategy is read and its settings copied once for each code text: a Fit search or a map sends
      // the same code thousands of times, and reading it again each time took a good part of every run.
      if (msg.code !== compiled.code) {
        var fresh = evalMod(msg.code), copy = Array.isArray(fresh.params) ? fresh.params : [];
        try { copy = JSON.parse(JSON.stringify(copy)); } catch (e0) { copy = []; }
        // The sections marked to turn on and off get their switches here (withSectionSwitches).
        compiled = { code: msg.code, mod: fresh, schema: withSectionSwitches(copy), memo: {} };
      }
      var mod = compiled.mod, schema = compiled.schema;
      var p = {}, g = msg.globals || {}, key;
      for (key in g) p[key] = g[key];
      if (p.contributions && typeof p.contributions === 'object') asLookupTable(p.contributions);
      var raw = msg.rawParams || {};
      for (var si = 0; si < schema.length; si++) {
        var sp = schema[si];
        if (sp && sp.id != null) p[sp.id] = coerce(sp, (raw && (sp.id in raw)) ? raw[sp.id] : sp.default);
      }
      applySectionSwitches(schema, p, coerce);
      // A caller that keeps a run's final value and max drawdown alone says so to the run (p.scoreOnly). A run may
      // then write only what scoreOf reads: each row's date and value and, when it returns no holdings, the
      // row's held, shares and cash; with holdings, a control point only where they change. The rows' words
      // and chart readings were half of a run and most of its objects, and seven workers clearing those away
      // at once ran no faster than five (13 December 2026).
      if (msg.answer === 'score') p.scoreOnly = true;
      // A caller that names several last days (p.scoreEnds) gets the two numbers at each from the one run
      // (scoresAtEnds). Always by run(): a score of its own answers for one last day.
      if (msg.answer === 'score' && p.scoreEnds) {
        self.postMessage({ reqId: msg.reqId, ends: scoresAtEnds(mod, p, compiled.memo) });
        return;
      }
      // A strategy with a score of its own (score(data, p, memo): the same rule as its run, walked for the end
      // value and the worst fall alone; js/strategy-library-code.js, "A lean score") answers a 'score' call with
      // it: no rows, no holdings and no words are written for a search that would drop them. null is a run
      // without a row; anything else must be the two numbers scoreOf gives for that run.
      if (msg.answer === 'score' && mod.score) {
        var lean = mod.score(DATA, p, compiled.memo);
        if (lean !== null && !(lean && typeof lean.final === 'number' && isFinite(lean.final) && typeof lean.dd === 'number' && isFinite(lean.dd))) {
          throw new Error('score(data, p, memo) must return { final, dd } as two numbers, or null.');
        }
        self.postMessage({ reqId: msg.reqId, score: lean === null ? null : { final: lean.final, dd: lean.dd } });
        return;
      }
      var res = mod.run(DATA, p, compiled.memo);
      var rawLog = rawLogOf(res);
      // A caller that keeps only the final value and the max drawdown (the Fit search and the map) asks
      // for those alone (answer: 'score'), measured as the main thread's fitScore measures a full answer:
      // two numbers go back where most of a megabyte went, and the pool's workers stop waiting on the
      // main thread to unpack them.
      if (msg.answer === 'score') {
        self.postMessage({ reqId: msg.reqId, score: scoreOf(rawLog, res) });
        return;
      }
      // A caller that follows one set of settings from day to day (js/daily-fit.js) asks for the run's end
      // alone (answer: 'end'): its final value, and what it holds then (runEndHoldings; null where the rows
      // do not say).
      if (msg.answer === 'end') {
        var endRows = datedRows(rawLog);
        self.postMessage({ reqId: msg.reqId, end: { final: finalOf(endRows), holdings: runEndHoldings(res, endRows, DATA) } });
        return;
      }
      // A caller that reads only each row's value asks for that alone
      // (answer: 'values' — the analytics windows' pooled runs). A full-history
      // answer is megabytes of rows, holdings and lines, and the main thread
      // unpacks answers one at a time, so the whole answer made a pool of
      // workers little faster than one. The rows kept are the ones the full
      // answer's log keeps: a primitive date, a numeric value.
      if (msg.answer === 'values') {
        var values = [];
        for (var vi = 0; vi < rawLog.length; vi++) {
          var vr = rawLog[vi]; if (!vr || vr.date == null) continue;
          var vd = typeof vr.date;
          if ((vd === 'number' || vd === 'string' || vd === 'boolean') && typeof vr.value === 'number') values.push({ date: vr.date, value: vr.value });
        }
        // Whether the strategy brings its own money rides along: the caller
        // must know those values answer to deposits of the strategy's own.
        self.postMessage({ reqId: msg.reqId, log: values, money: mod.money === 'own' ? 'own' : null });
        return;
      }
      var log = [];
      for (var li = 0; li < rawLog.length; li++) {
        var row = rawLog[li]; if (!row || row.date == null) continue;
        var o = {}, rk;
        for (rk in row) { var rv = row[rk]; if (typeof rv === 'number' || typeof rv === 'string' || typeof rv === 'boolean') o[rk] = rv; }
        log.push(o);
      }
      // A strategy that can hold several funds at once returns its holdings
      // after each day (holdings: [{ date, h: { fund: shares }, cash }]); its
      // drawdown is revalued from them at every daily close, as the chart's
      // built-in lines are, and only that result goes back.
      var holdingsDD = null;
      if (res && Array.isArray(res.holdings) && res.holdings.length && typeof computeDailyMaxDrawdownMulti === 'function') {
        holdingsDD = computeDailyMaxDrawdownMulti(res.holdings, dataRows());
      }
      // The run's end state, which the main thread marks at extended-hours prints (runEndHoldings).
      var endHoldings = runEndHoldings(res, log, DATA);
      // The per-day holdings themselves, for the signal chart's tooltip
      // (what is held at a date): each entry's date, cash and numeric shares.
      var holdings = null;
      if (res && Array.isArray(res.holdings) && res.holdings.length) {
        holdings = [];
        for (var hi = 0; hi < res.holdings.length; hi++) {
          var he = res.holdings[hi]; if (!he || he.date == null) continue;
          var hh = {}, hf; for (hf in (he.h || {})) if (typeof he.h[hf] === 'number' && he.h[hf] > 0) hh[hf] = he.h[hf];
          holdings.push({ date: he.date, cash: typeof he.cash === 'number' ? he.cash : 0, h: hh });
        }
      }
      out = { reqId: msg.reqId, schema: schema, name: mod.name || null, log: log, holdingsDD: holdingsDD, endHoldings: endHoldings, holdings: holdings,
              columns: readColumns(res && res.columns) || readColumns(mod.columns),
              signals: readSignals(res && res.signals),
              lines: readLines(res && res.lines) || readLines(mod.lines),
              series: readSeries(res && res.series) || readSeries(mod.series),
              explain: readExplain(res && res.explain),
              notes: readNotes(res && res.notes),
              strip: readStrip(res && res.strip),
              // "own": the strategy brings its own money (see ownMoneyCtx).
              money: mod.money === 'own' ? 'own' : null,
              totalContributed: (res && typeof res.totalContributed === 'number') ? res.totalContributed : null };
    } catch (err) {
      // The settings go back with the error when the code itself was read: a setting can be what stopped the run, and
      // the panel has to show it for it to be changed (a Three-way rotation copy saved with a slot's signal at "none",
      // after "none" left that entry on 11 December 2026: the panel showed the error and no setting to set right).
      out = { reqId: msg.reqId, error: (err && err.message) ? err.message : String(err), schema: compiled.code === msg.code ? compiled.schema : null };
    }
    self.postMessage(out);
  };
}

// --- main-thread orchestration of the sandbox --------------------------
window._customLogs = window._customLogs || {};
window._customErrors = window._customErrors || {};
window._customSchemas = window._customSchemas || {};
window._customColumns = window._customColumns || {}; // cfgId -> [{ key, label, tip }] the strategy declared
window._customLines = window._customLines || {};     // cfgId -> [{ key, label }] auxiliary chart lines the strategy declared
window._customSeries = window._customSeries || {};   // cfgId -> [{ key, label, dash }] its dollar lines for the main chart (readSeries)
window._customExplain = window._customExplain || {}; // cfgId -> its explanation text (readExplain)
window._customNotes = window._customNotes || {};     // cfgId -> { key: text } shown beside its settings (readNotes)
window._customStrips = window._customStrips || {};   // cfgId -> { key, names }: the main chart's strip (readStrip)
window._customSignals = window._customSignals || {}; // cfgId -> { cards, decision } live signal dashboard
window._customResults = window._customResults || {}; // cfgId -> { sig, log, schema, name, error, totalContributed, endHoldings }
window._customYesterdayResults = window._customYesterdayResults || {}; // cfgId -> { sig, value, error } — day-over-day change badge, see scheduleCustomYesterdayRun
const CUSTOM_TIMEOUT_MS = 4000;
let _customWorker = null, _customWorkerSeq = 0, _customDataSent = false;
const _customPending = {};   // reqId -> { cfgId, sig, timer }
const _customRunTimers = {}; // cfgId -> { sig, t }
// Whether a run of this strategy is waiting to start or under way.
const customRunInFlight = (cfgId) => !!_customRunTimers[cfgId] || Object.values(_customPending).some(p => p.cfgId === cfgId);

// A fresh sandbox worker running customWorkerMain: the live line's worker and
// each of the Fit search's pool (fitPool).
let _customWorkerSource = { src: null, url: null };   // the worker's source text and its blob address
function newCustomWorker() {
  // The drawdown measures go in as their source (js/metrics.js, js/analytics.js), so a strategy's returned
  // holdings are measured as the chart's own lines are, and a 'score' answer (fitScore's two numbers) is
  // measured in the worker as the main thread measures a full one. A page without them (analytics.js is not
  // on the widget's) gives a worker that cannot answer 'score': such a run fails with its reason.
  const dd = [typeof computeDailyMaxDrawdownMulti === 'function' ? computeDailyMaxDrawdownMulti.toString() : '',
    typeof buildCustomDDControls === 'function' ? 'var DD_ASSET_KEYS = ' + JSON.stringify(DD_ASSET_KEYS) + ';\n' + buildCustomDDControls.toString() : '',
    typeof computeMaxDrawdown === 'function' ? computeMaxDrawdown.toString() : '',
    runEndHoldings.toString()].join('\n') + '\n';
  // The section switches, as the page reads them (withSectionSwitches) and with the off values it reads (fitOffValue).
  const switches = ['var FIT_OFF_LABELS = ' + JSON.stringify(FIT_OFF_LABELS) + ';', 'var fitStored = ' + fitStored.toString() + ';',
    customParamOptions.toString(), fitOffValue.toString(), 'var SECTION_SWITCH_PREFIX = ' + JSON.stringify(SECTION_SWITCH_PREFIX) + ';',
    'var SECTION_SWITCH_OPTIONS = ' + JSON.stringify(SECTION_SWITCH_OPTIONS) + ';', withSectionSwitches.toString(), applySectionSwitches.toString()].join('\n') + '\n';
  const src = dd + switches + '(' + customWorkerMain.toString() + ')()';
  // One address for the page while the source stays the same: an address made for each worker was never let
  // go, and a Fit pool makes a worker for every core at each start.
  if (_customWorkerSource.src !== src) _customWorkerSource = { src, url: URL.createObjectURL(new Blob([src], { type: 'application/javascript' })) };
  return new Worker(_customWorkerSource.url);
}
function ensureCustomWorker() {
  if (_customWorker) return _customWorker;
  try {
    const w = newCustomWorker();
    w.onmessage = onCustomWorkerMessage;
    w.onerror = function () { try { w.terminate(); } catch (e) {} _customWorker = null; _customDataSent = false; };
    _customWorker = w;
    _customDataSent = false;
  } catch (e) { _customWorker = null; }
  return _customWorker;
}
function sendCustomData() {
  const w = ensureCustomWorker();
  if (!w || _customDataSent) return;
  w.postMessage({ type: 'data', data: buildCustomData() });
  _customDataSent = true;
}
function customSig(cfg, ctx) {
  // Contribution schedule (real transaction history or its formula-derived
  // fallback) and the exact-date overrides all feed computeCustomGlobals()'s
  // `contributions`/`entryDate`/`exitDate` below — previously missing here
  // entirely, so editing a transaction's amount/date (without also changing
  // initial/monthly/annualRaise/the coarse quarter slider) left this sig
  // unchanged and the worker cache silently kept serving the stale result.
  const schedKey = (ctx.contribSchedule && ctx.contribSchedule.list)
    ? ctx.contribSchedule.list.map(r => r.date + ':' + r.amount).join(',') : '';
  // ctx.displayGrain also feeds computeCustomGlobals()'s weeklyDisplay — same
  // staleness risk as the fields above if left out (a window crossing the
  // 10y threshold without any of the other fields changing would keep
  // serving a cached result computed at the old log density).
  // A strategy that brings its own money ignores the chart's (ownMoneyCtx), so
  // the chart switching to its deposits must not re-run it.
  const ownMoney = ((window._customResults || {})[cfg.id] || {}).money === 'own';
  const money = ownMoney ? [] : [ctx.initial, ctx.monthly, ctx.annualRaise];
  return [cfg.code || '', JSON.stringify(cfg.params || {}), ...money,
    ctx.simEntryIdx, ctx.exitIdx, ctx.entryDateOverride || '', ctx.exitDateOverride || '', ownMoney ? '' : schedKey, ctx.displayGrain || '', customBlendStamp(cfg.code), customDataStamp(ctx)].join('|');
}
// --- strategies that bring their own money --------------------------------
// A custom strategy whose code declares money: "own" decides its own deposits
// (CUSTOM_PROMPT's OWN MONEY section): it ignores p.initial and
// p.contributions and logs every deposit as `contributed` on its row. It is
// measured on those deposits, and while one is shown the chart runs every
// line on them, the way it runs them on a transaction history (js/chart.js's
// render), with the money controls off (js/transactions.js's
// renderOwnMoneyState).
function ownMoneyDeposits(log) {
  return (log || []).filter(r => r && r.date != null && Number.isFinite(+r.contributed) && +r.contributed !== 0)
    .map(r => ({ date: String(r.date), amount: +r.contributed }));
}
// The money a run is measured on when it brings its own: its deposits as a
// transaction history entered on `entryDate` (js/transactions.js's
// _txStateFromRows, txEffectiveForEntry). No deposits is an empty schedule,
// so nothing falls back to the monthly slider.
function ownMoneyCtx(ctx, log, entryDate) {
  const deposits = ownMoneyDeposits(log);
  const eff = deposits.length
    ? txEffectiveForEntry(_txStateFromRows(deposits, 'strategy'), entryDate, ctx.rate)
    : { initial: 0, schedule: { byDate: new Map(), byMonth: new Map(), list: [], priceDateByMonth: new Map() } };
  return { ...ctx, initial: eff.initial, monthly: 0, annualRaise: 0, contribSchedule: eff.schedule,
    totalContributed: deposits.reduce((sum, d) => sum + d.amount, 0) };
}
// The shown custom strategy that brings its own money, with its latest run's
// log: the first such in the saved list when several are shown. null when none
// is, or before its first run reports back.
function ownMoneyStrategy() {
  for (const c of savedConfigs) {
    if (c.type !== 'custom' || c.hidden) continue;
    const res = (window._customResults || {})[c.id];
    if (res && !res.error && res.money === 'own') return { cfg: c, log: res.log || [] };
  }
  return null;
}
function computeCustomGlobals(cfg, ctx) {
  let entryDate = null, exitDate = null, startIdx = 0, endIdx = 0;
  if (typeof quarterlyData !== 'undefined' && quarterlyData) {
    // ctx.entryDateOverride/exitDateOverride (the exact-date picker, or a real
    // transaction history's entry date) previously weren't threaded through
    // here at all — custom strategies only ever saw the coarse quarter-snapped
    // date. Fixed in js/chart.js's cfgCtx construction.
    entryDate = ctx.entryDateOverride || (quarterlyData[ctx.simEntryIdx] || [])[0];
    exitDate  = ctx.exitDateOverride  || (quarterlyData[ctx.exitIdx] || [])[0];
  }
  if (typeof dailyDateToIdx !== 'undefined' && dailyDateToIdx) {
    const s = dailyDateToIdx.get(entryDate), en = dailyDateToIdx.get(exitDate);
    if (s != null) startIdx = s;
    if (en != null) endIdx = en;
  }
  const dlen = (typeof daily !== 'undefined' && daily) ? daily.length : 0;
  if (!endIdx) endIdx = Math.max(0, dlen - 1);
  // Contribution schedule as a plain {date: amount} object — postMessage-safe
  // and simple for a strategy to index by data.dates[i] (see CUSTOM_PROMPT's
  // p.contributions docs). Real transaction history (js/transactions.js) when
  // active, else the same formula-derived schedule the built-in engines use
  // (js/simulate.js's buildFormulaSchedule) — so a strategy written against
  // p.contributions behaves identically whether or not a real history is
  // loaded. buildCustomContributions (js/simulate.js) is the shared builder —
  // also called from strategy-library.js's slRunCode, so the two can't
  // silently diverge on what p.contributions contains the way they once did.
  const contributions = buildCustomContributions(ctx.monthly, ctx.annualRaise, entryDate, exitDate, ctx.contribSchedule);
  // Tells the strategy to log at week resolution instead of just month-end —
  // see CUSTOM_PROMPT's p.weeklyDisplay docs. Without this a custom line logs
  // sparsely (once a month) and gets step-resampled onto the chart's shared
  // axis, which reads as a blocky/stepped line next to the built-in engines'
  // smooth weekly sampling once ctx.displayGrain (js/chart.js) floors at
  // weekly for a <10y window.
  const weeklyDisplay = ctx.displayGrain === 'weekly';
  // What the app's own engines needed to know beyond the dates and deposits,
  // so the code versions of the SMA and 9sig strategies run them exactly as
  // the built-in panels did: whether the window is exact days (else quarter
  // ends), whether the deposits come from a real transaction history (else
  // the monthly formula), and the chart's display grain.
  const exactWindow = !!(ctx.entryDateOverride || ctx.exitDateOverride);
  const depositsFromHistory = !!ctx.contribSchedule;
  return { initial: ctx.initial, monthly: ctx.monthly, annualRaise: ctx.annualRaise, startIdx, endIdx, entryDate, exitDate, contributions, weeklyDisplay,
    exactWindow, depositsFromHistory, displayGrain: ctx.displayGrain || null };
}
// Day-over-day change badge for a custom/library-derived config (see
// js/chart.js's isLatestDaySelected/prevTradingDayDate on ctx, and
// endLabelPlugin which reads window._customYesterdayResults to draw it).
// Only called once TODAY's line for this cfg is itself settled/non-stale
// (the caller checks cached.sig === sig first) — sequences the yesterday job
// BEHIND the live line's own job on the same single-threaded worker, so a
// background delta fetch never delays the visible line's own update.
// Reuses scheduleCustomRun's existing per-cfg dedup/throttle/signature-cache/
// timeout machinery via a synthetic id, instead of a parallel job queue.
function scheduleCustomYesterdayRun(cfg, ctx) {
  if (!ctx.isLatestDaySelected || !ctx.prevTradingDayDate) return;
  if (!cfg.code || !String(cfg.code).trim()) return;
  // Its window ends on yesterday's close, which no live price moves (customDataStamp).
  const yesterdayCtx = Object.assign({}, ctx, { exitDateOverride: ctx.prevTradingDayDate, isLatestDaySelected: false });
  const sig = customSig(cfg, yesterdayCtx);
  const cached = window._customYesterdayResults[cfg.id];
  if (cached && cached.sig === sig) return; // already have this one
  scheduleCustomRun({ ...cfg, id: cfg.id + '::yday' }, sig, computeCustomGlobals(cfg, yesterdayCtx));
}
// Throttled (not debounced) so a slider drag updates the line WHILE you're
// still dragging, not only once you let go. A plain debounce resets its timer
// on every event, and a continuous drag fires events faster than the timer's
// delay — so the timer never actually elapses until the drag stops, which is
// exactly why custom strategies looked frozen until slide-end. A throttle
// instead fires on a steady cadence (CUSTOM_THROTTLE_MS) throughout the drag.
//
// Also skips scheduling entirely while a request for this cfg is already in
// flight, rather than queuing another one behind it — a Worker processes
// messages one at a time, so queuing here would just rebuild the same lag one
// level down (the chart "catching up" through a backlog of now-stale values
// after you stop). onCustomWorkerMessage always calls render() when the
// in-flight one resolves, which re-derives the (by-then possibly newer) sig
// and calls back in here — so the freshest value is retried automatically the
// moment the worker frees up, with no extra bookkeeping needed here.
const _customLastFireAt = {}; // cfgId -> Date.now() of the last actual worker post
const CUSTOM_THROTTLE_MS = 150;
function scheduleCustomRun(cfg, sig, globals) {
  for (const k in _customPending) if (_customPending[k].cfgId === cfg.id && _customPending[k].sig === sig) return;
  if (_customRunTimers[cfg.id] && _customRunTimers[cfg.id].sig === sig) return;
  for (const k in _customPending) if (_customPending[k].cfgId === cfg.id) return; // busy — let it resolve, render() will retry
  if (_customRunTimers[cfg.id]) clearTimeout(_customRunTimers[cfg.id].t);
  const wait = Math.max(0, CUSTOM_THROTTLE_MS - (Date.now() - (_customLastFireAt[cfg.id] || 0)));
  _customRunTimers[cfg.id] = { sig, t: setTimeout(function () {
    delete _customRunTimers[cfg.id];
    _customLastFireAt[cfg.id] = Date.now();
    runCustomInWorker(cfg, sig, globals);
  }, wait) };
}
function runCustomInWorker(cfg, sig, globals) {
  // A day-change-badge job (synthetic '::yday' id, see scheduleCustomYesterdayRun)
  // must record its failures in ITS cache, not _customResults — a stray
  // '::yday'-keyed error entry there is never read, and leaving the yesterday
  // cache empty would let the next render() re-dispatch the same failing job
  // forever (each timeout → render → cache miss → dispatch again).
  const isYday = cfg.id.endsWith('::yday');
  const failTo = (error) => {
    if (isYday) window._customYesterdayResults[cfg.id.slice(0, -6)] = { sig, value: null, error };
    else window._customResults[cfg.id] = { sig, log: [], schema: (window._customSchemas[cfg.id] || []), error };
    if (typeof render === 'function') render();
  };
  const w = ensureCustomWorker();
  if (!w) { failTo('Sandbox (Web Worker) unavailable in this browser.'); return; }
  sendCustomData();
  const reqId = ++_customWorkerSeq;
  const timer = setTimeout(function () {
    delete _customPending[reqId];
    try { w.terminate(); } catch (e) {}
    _customWorker = null; _customDataSent = false; // rebuilt on next use
    failTo('Strategy timed out — possible infinite loop.');
  }, CUSTOM_TIMEOUT_MS);
  _customPending[reqId] = { cfgId: cfg.id, sig, timer };
  w.postMessage({ type: 'run', reqId: reqId, code: cfg.code, globals: globals, rawParams: cfg.params || {} });
}
// One-off sandbox run for a bar preview (a param override). Result goes to `cb`,
// NOT into the main result cache, so it never disturbs the live line.
//
// These are QUEUED. A fine-grained dropdown has 30-40 options, and posting all
// of them at once into the single worker would start every job's timeout clock
// at post time — so the ones still waiting their turn would "time out" without
// having run, and take the worker down with them. Two in flight keeps the
// worker saturated without that.
const CUSTOM_PREVIEW_INFLIGHT = 2;
const _customPreviewQueue = [];
let _customPreviewInFlight = 0;
function runCustomPreview(cfg, overrides, globals, cb) {
  _customPreviewQueue.push({ cfg, overrides, globals, cb });
  pumpCustomPreviewQueue();
}
function clearCustomPreviewQueue() { _customPreviewQueue.length = 0; }
function pumpCustomPreviewQueue() {
  while (_customPreviewInFlight < CUSTOM_PREVIEW_INFLIGHT && _customPreviewQueue.length) {
    startCustomPreview(_customPreviewQueue.shift());
  }
}
function startCustomPreview(job) {
  _customPreviewInFlight++;
  postCustomJob(job.cfg, Object.assign({}, job.cfg.params || {}, job.overrides), job.globals, (msg, err) => {
    _customPreviewInFlight--;
    try { job.cb(msg, err); } finally { pumpCustomPreviewQueue(); }
  });
}
// Post one sandbox run whose result goes to `cb(msg, err)` and nowhere else —
// bar previews and the signal chart's detail run (customDetailLog) use it.
// Called at most once; a timeout takes the worker down, as for any job.
function postCustomJob(cfg, rawParams, globals, cb) {
  const w = ensureCustomWorker();
  if (!w) { cb(null, 'no-sandbox'); return; }
  sendCustomData();
  const reqId = ++_customWorkerSeq;
  let settled = false;
  const finish = (msg, err) => {
    if (settled) return;
    settled = true;
    cb(msg, err);
  };
  const timer = setTimeout(function () {
    delete _customPending[reqId];
    try { w.terminate(); } catch (e) {}
    _customWorker = null; _customDataSent = false;
    finish(null, 'timeout');
  }, CUSTOM_TIMEOUT_MS);
  _customPending[reqId] = { cb: finish, timer };
  w.postMessage({ type: 'run', reqId: reqId, code: cfg.code, globals: globals, rawParams: rawParams });
}
function onCustomWorkerMessage(e) {
  const msg = e.data || {};
  const pend = _customPending[msg.reqId];
  if (!pend) return; // stale or timed-out
  clearTimeout(pend.timer);
  delete _customPending[msg.reqId];
  if (pend.cb) { pend.cb(msg, msg.error); return; } // bar-preview run
  // Day-over-day change badge job (see scheduleCustomYesterdayRun) — only the
  // final value matters, and it changes nothing in chart.data, so a cheap
  // no-animation update repaints the label overlay without re-running full
  // render()'s sig checks (and risking recursively triggering more of these).
  if (pend.cfgId.endsWith('::yday')) {
    const baseId = pend.cfgId.slice(0, -6);
    const log = msg.log || [];
    const last = log.length ? log[log.length - 1] : null;
    window._customYesterdayResults[baseId] = {
      sig: pend.sig,
      value: (last && typeof last.value === 'number' && isFinite(last.value)) ? last.value : null,
      error: msg.error || null,
    };
    if (typeof chart !== 'undefined' && chart) chart.update('none');
    return;
  }
  window._customResults[pend.cfgId] = {
    sig: pend.sig, log: msg.log || [], schema: msg.schema || [], holdingsDD: msg.holdingsDD || null, endHoldings: msg.endHoldings || null, holdings: msg.holdings || null,
    columns: msg.columns || null, signals: msg.signals || null, lines: msg.lines || null, series: msg.series || null, explain: msg.explain || null,
    notes: msg.notes || null, strip: msg.strip || null,
    name: msg.name || null, error: msg.error || null, money: msg.money || null,
    totalContributed: (typeof msg.totalContributed === 'number') ? msg.totalContributed : null,
  };
  window._customSchemas[pend.cfgId] = msg.schema || [];
  window._customColumns[pend.cfgId] = msg.columns || null;
  window._customSignals[pend.cfgId] = msg.signals || null;
  window._customLines[pend.cfgId] = msg.lines || null;
  window._customSeries[pend.cfgId] = msg.series || null;
  window._customExplain[pend.cfgId] = msg.explain || null;
  window._customNotes[pend.cfgId] = msg.notes || null;
  window._customStrips[pend.cfgId] = msg.strip || null;
  // Adopt the name the strategy's own code declares (`name: "…"`) — but only
  // while the config still wears its auto-generated "Custom strategy" placeholder,
  // so a name the user typed themselves is never overwritten.
  const namedCfg = savedConfigs.find(c => c.id === pend.cfgId);
  if (namedCfg && msg.name && /^Custom strategy( \(\d+\))?$/.test(namedCfg.name)) {
    const trimmed = String(msg.name).replace(/\s+/g, ' ').trim();
    if (trimmed) {
      namedCfg.name = uniqueName(trimmed, namedCfg.id);
      persistSavedConfigs();
      if (window._editingConfigId === namedCfg.id && typeof setPanelTitle === 'function') setPanelTitle(namedCfg.name);
    }
  }
  if (typeof render === 'function') render(); // now a cache hit → no new run
}

// Schema comes from the worker (we never evaluate strategy code on the main thread).
function getCustomSchema(cfg) { return (window._customSchemas || {})[cfg.id] || []; }
// Coerce a stored/raw param value to the type implied by its schema entry.
function coerceCustomVal(sp, raw) {
  // Mirrors the worker's coerce() (customWorkerMain above) — keep the two in
  // sync, including the options:[true,false] toggle detection: without it a
  // declared boolean arrived as the string "true"/"false" (both truthy).
  const boolish = (sp.type === 'bool' || sp.type === 'boolean')
    || (Array.isArray(sp.options) && typeof sp.options[0] === 'boolean')
    || (typeof sp.default === 'boolean');
  if (boolish) return raw === true || raw === 'true' || raw === '1' || raw === 1;
  const numericHint = (sp.type === 'number') || ('min' in sp) || ('max' in sp) || ('step' in sp)
    || (Array.isArray(sp.options) && typeof sp.options[0] === 'number')
    || (typeof sp.default === 'number');
  if (numericHint) { const n = Number(raw); return Number.isFinite(n) ? n : (sp.default != null ? sp.default : 0); }
  return raw != null ? String(raw) : (sp.default != null ? String(sp.default) : '');
}
function customParamValue(cfg, sp) {
  const stored = cfg.params && (sp.id in cfg.params) ? cfg.params[sp.id] : sp.default;
  return coerceCustomVal(sp, stored);
}

// Money-weighted CAGR (%) for a saved/custom config, using the shared chart
// contribution schedule (ctx) and the config's own final value. The x-axis
// labels span the same dates as the main strategy, so labels[0]/labels[last]
// give the contribution window. Falls back to the simple end/contributed CAGR
// when metrics.js isn't loaded or the span is unknown.
function cfgMoneyWeightedCAGR(ctx, finalV) {
  const labels = ctx.labels || [];
  const startDate = labels.length ? labels[0] : null;
  const endDate = labels.length ? labels[labels.length - 1] : null;
  if (typeof moneyWeightedCAGR === 'function' && startDate && endDate) {
    return moneyWeightedCAGR(ctx.initial, ctx.monthly, ctx.annualRaise, startDate, endDate,
      ctx.years, finalV, (typeof monthlyData !== 'undefined' ? monthlyData : null), ctx.totalContributed,
      ctx.contribSchedule);
  }
  return (ctx.years > 0 && ctx.totalContributed > 0 && finalV > 0)
    ? (Math.pow(finalV / ctx.totalContributed, 1 / ctx.years) - 1) * 100 : 0;
}

// A custom log's max drawdown revalued at every daily close, or null when its
// rows don't all carry held/shares/cash (buildCustomDDControls). The panel's
// Max DD and the Fit search both read it, so a fit minimises the number shown.
// With `from`, read from that close on (the year so far).
function customDailyDrawdown(log, from) {
  const ddCtrl = (typeof buildCustomDDControls === 'function') ? buildCustomDDControls(log) : null;
  const dailyRows = (typeof daily !== 'undefined' && daily) ? daily : null;
  return (ddCtrl && dailyRows && typeof computeDailyMaxDrawdownMulti === 'function')
    ? computeDailyMaxDrawdownMulti(ddCtrl, dailyRows, from) : null;
}
// Turn a (worker-computed) log into a label-aligned series + stats. No code eval.
//   holdingsDD, holdings: the worker's drawdown from the strategy's own holdings, and those holdings (null without)
function customSeriesResult(log, ctx, error, tcOverride, stale, holdingsDD, holdings) {
  const labels = ctx.labels;
  if (error) return { data: labels.map(() => null), cagr: 0, maxDD: 0, start: 0, end: 0, ddPeak: null, ddTrough: null, dayEvent: null, held: null };
  const points = (log || [])
    .filter(r => r && r.date != null && typeof r.value === 'number' && Number.isFinite(r.value))
    .map(r => ({ date: String(r.date), value: r.value }))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const series = stale ? resampleByDateClamped(points, labels) : resampleByDate(points, labels);
  // Stale/clamped series can end (or start) in a null gap — fall back to the
  // nearest real value rather than letting the stat pills read as 0.
  const lastReal = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]; return 0; };
  const firstReal = (arr) => { for (let i = 0; i < arr.length; i++) if (arr[i] != null) return arr[i]; return 0; };
  const finalV = series.length ? lastReal(series) : 0;
  const startV = series.length ? firstReal(series) : 0;
  // Drawdown is revalued at EVERY daily close, same as the built-in engines —
  // never on `series` (chart-label grain steps over intra-label troughs) and
  // never on the log alone (a strategy logging only trades + month ends misses
  // intra-month troughs). Falls back to log grain, then label grain, when the
  // strategy doesn't emit held/shares/cash. CAGR is money-weighted, unaffected.
  const cagr = cfgMoneyWeightedCAGR(ctx, finalV), cagrYear = cagrSoFarThisYear(labels, series, ctx, cagr);
  const ddVals = points.map(p => p.value), ddDates = points.map(p => p.date);
  // The drawdown from a close on (none: the whole run): the strategy's holdings, else its rows, else its values.
  const dailyRows = (typeof daily !== 'undefined' && daily) ? daily : null;
  const measureDD = (from) => ((holdings && dailyRows ? computeDailyMaxDrawdownMulti(holdings, dailyRows, from) : customDailyDrawdown(log, from))
    || (typeof computeMaxDrawdown === 'function' ? computeMaxDrawdown(ddVals.length ? ddVals : series, ddVals.length ? ddDates : labels, from) : null));
  const dd = holdingsDD || measureDD() || { pct: 0, peakDate: null, troughDate: null };
  const ddYear = maxDDSoFarThisYear(points.length ? points[points.length - 1].date : null, measureDD);
  // The trade at the latest day's close and the fund held at the end, for the card (js/signal-chart.js
  // dayEventOf, heldAtEnd). None from a log that is being run again: it may be yesterday's.
  return { data: series, cagr, cagrYear, maxDD: dd.pct * 100, ddYear, start: startV, end: finalV, ddPeak: dd.peakDate, ddTrough: dd.troughDate, dayEvent: stale ? null : dayEventOf(log), held: stale ? null : heldAtEnd(log) };
}

// Custom strategy series — served from the worker-result cache. On a cache miss
// (new code/params/range) it schedules a sandboxed run and, until that returns,
// shows the last good line over whatever date range it actually covers — not
// flat-filled past its own coverage, so a slider drag shows a gap instead of a
// stale line pinned at the old endpoint (see resampleByDateClamped).
function computeCustomSeries(cfg, ctx) {
  window._customCtx = ctx; // shared by the bar-preview popup
  if (!cfg.code || !String(cfg.code).trim()) {
    window._customErrors[cfg.id] = null;
    window._customLogs[cfg.id] = [];
    return customSeriesResult([], ctx, true);
  }
  const sig = customSig(cfg, ctx);
  const cached = window._customResults[cfg.id];
  if (cached && cached.sig === sig) {
    window._customErrors[cfg.id] = cached.error || null;
    window._customLogs[cfg.id] = cached.log || [];
    window._customSchemas[cfg.id] = cached.schema || [];
    window._customColumns[cfg.id] = cached.columns || null;
    window._customSignals[cfg.id] = cached.signals || null;
    window._customLines[cfg.id] = cached.lines || null;
    window._customSeries[cfg.id] = cached.series || null;
    window._customExplain[cfg.id] = cached.explain || null;
    window._customNotes[cfg.id] = cached.notes || null;
    window._customStrips[cfg.id] = cached.strip || null;
    // Today's line is settled — safe to also fetch yesterday's for the
    // day-over-day change badge (endLabelPlugin), sequenced behind it.
    scheduleCustomYesterdayRun(cfg, ctx);
    return customSeriesResult(cached.log, cached.money === 'own' ? ownMoneyCtx(ctx, cached.log, ctx.entryDateForSim) : ctx, cached.error, cached.totalContributed, false, cached.holdingsDD, cached.holdings);
  }
  scheduleCustomRun(cfg, sig, computeCustomGlobals(cfg, ctx));
  window._customErrors[cfg.id] = null; // computing…
  window._customLogs[cfg.id] = (cached && cached.log) || [];
  const staleCtx = cached && cached.money === 'own' ? ownMoneyCtx(ctx, cached.log, ctx.entryDateForSim) : ctx;
  return customSeriesResult(cached ? cached.log : [], staleCtx, null, cached ? cached.totalContributed : null, true, cached ? cached.holdingsDD : null, cached ? cached.holdings : null);
}

// Run the right engine for a config and return its label-aligned series + stats.
function computeConfigSeries(cfg, ctx) {
  if (cfg.type === 'custom') return computeCustomSeries(cfg, ctx);
  const { initial, monthly, annualRaise, simEntryIdx, exitIdx, labels, years, totalContributed,
          entryDateOverride, exitDateOverride, contribSchedule, displayGrain,
          isLatestDaySelected, prevTradingDayDate, entryDateForSim } = ctx;
  // Shared by every branch below — a real uploaded transaction history
  // (js/transactions.js) or the exact-date picker override, threaded through
  // exactly like render() already does for the main/base lines (js/chart.js).
  // Previously missing here entirely: a saved/derived 9sig/SMA/Buy&Hold/
  // Invested Compounded line fell back to the OLD monthly-formula schedule
  // and the quarter-snapped entry date, silently ignoring both overrides.
  const _dateOverrideOpts = (entryDateOverride || exitDateOverride)
    ? { entryDateOverride, exitDateOverride } : {};
  // entryDateOverride/exitDateOverride alone have NO effect on simulate() —
  // it only re-derives entryIdx/exitIdx from them when a custom qData is
  // ALSO present (js/simulate.js's `qData !== quarterlyData` gate). Buy &
  // Hold and Invested Compounded have no "period" concept of their own (they
  // always run on plain quarterlyData), so this exact-range qData is what
  // makes the override actually apply for them — same fallback chart.js's
  // render() uses for the main line.
  const _bhExactQData = ((entryDateOverride || exitDateOverride) && typeof buildExactRangeQData === 'function')
    ? buildExactRangeQData('quarterly',
        entryDateOverride || (quarterlyData[simEntryIdx] && quarterlyData[simEntryIdx][0]),
        exitDateOverride  || (quarterlyData[exitIdx]    && quarterlyData[exitIdx][0]))
    : null;
  const _bhQDataOpts = (_bhExactQData && _bhExactQData.length >= 2) ? { qData: _bhExactQData } : {};
  // Day-over-day change badge for this saved config (see js/chart.js's
  // isLatestDaySelected/prevTradingDayDate on ctx, and endLabelPlugin which
  // draws it). "Yesterday" = today's END-STATE HOLDINGS marked at the
  // previous trading day's close via repriceAtPrevTradingDay (js/utils.js —
  // its comment explains why a reprice, not an exit-shifted second sim: the
  // engines' month-row contribution walk makes an exit-shifted sim drop the
  // whole current month, which then shows up as a fake one-day move).
  // Returns a RAW yesterday value (deflated to real $ when the inflation
  // toggle is on) — endLabelPlugin diffs it against whichever TODAY value is
  // current at draw time, same as the async custom-strategy path in
  // computeCustomSeries. The holdings themselves are cached too
  // (window._configEndHoldings): outside the session the badge marks them at
  // the funds' extended-hours prints instead (extendedMoveOf). Invested
  // Compounded gets no badge (a monthly-stepped synthetic baseline has no
  // meaningful daily change).
  const ydayFromHoldings = (holdings, cash) => {
    if (!isLatestDaySelected || !prevTradingDayDate || typeof repriceAtPrevTradingDay !== 'function') return null;
    const v = repriceAtPrevTradingDay(holdings, cash);
    if (v == null) return null;
    const defl = (typeof inflationOn === 'function' && inflationOn() && typeof inflFactor === 'function')
      ? inflFactor(prevTradingDayDate, labels[0]) : 1;
    return v * defl;
  };
  window._configDayChange = window._configDayChange || {};
  window._configEndHoldings = window._configEndHoldings || {};
  let endState = null; // { h, cash }: the run's end-state holdings, set per-branch below, both caches written once after

  const p = cfg.params || {};
  let points = null;
  let subPoints = null; // 9sig Holding/Target/Cash breakdown (for its sub-series)
  let dayEvent = null;  // the trade at the latest day's close, for the card (js/chart.js nineSigDayEvent, smaDayEvent)
  let contributed = null; // what the run put in: its initial plus contributions
  // #3 Daily-drawdown control points (date/shares/cash) + the daily price field
  // to revalue against. Filled per strategy below; null → fall back to the
  // rebalance-grain series drawdown (e.g. Invested Compounded, custom).
  let ddControls = null, ddKey = null;
  // Multi-asset drawdown control points (SMA can hold leveraged + out-asset +
  // cash at once). When set, takes precedence over the single-asset path.
  let ddMulti = null;
  const UL_KEY = { 1: 'tqqq', 2: 'qqq', 3: 'spy', 4: 'qld', 5: 'sso', 6: 'spxl', 7: 'sqqq', 8: 'gld', 9: 'soxl', 10: 'soxx', 11: 'soxs', 12: 'psq', 13: 'qid', 14: 'brkb' };

  if (cfg.type === '9sig') {
    const cd = +pget(p, 'select-9sig-crashdrop', 30);
    const sp = +pget(p, 'select-9sig-spike', 100);
    const opts = {
      schedule: contribSchedule,
      ..._dateOverrideOpts,
      qGrowth: (+pget(p, 'select-9sig-growth', 9)) / 100 || 0.09,
      underlyingCol: ulColFromVal(pget(p, 'select-9sig-underlying', 'tqqq')),
      crashDropPct: Number.isFinite(cd) ? cd : 30,
      crashLookbackMonths: +pget(p, 'select-9sig-crashwin', 24) || 24,
      spikeTriggerPct: Number.isFinite(sp) ? sp : 100,
      rebalancePeriod: pget(p, 'select-9sig-period', 'quarterly') || 'quarterly',
      cashPct: (+pget(p, 'select-9sig-cash', 40) || 0) / 100,
      contribDeployPct: pget(p, 'select-9sig-deploy', '0') === '1' ? 0.5 : (+pget(p, 'select-9sig-deploy', '0') || 0) / 100,
      targetFromPrevTarget: ['target', '1'].includes(pget(p, 'select-9sig-target-compound', 'holding')),
      parkAsset: pget(p, 'select-9sig-park-asset', 'cash') || 'cash',
      buyThrottlePct: +pget(p, 'select-9sig-buypower', 90) || 90,
      spikeResetPct: pget(p, 'select-9sig-spike-target', 'auto') || 'auto',
      tradeCostPct: +pget(p, 'select-9sig-cost', 0) || 0,
    };
    // Rebalance point: shift the schedule to N% through each period.
    // entryDateOverride/exitDateOverride ALONE have no effect on simulate() —
    // it only re-derives entryIdx/exitIdx from them when a custom qData is
    // ALSO present (js/simulate.js's `qData !== quarterlyData` gate). So
    // both this qData and the exact-range fallback below prefer the override
    // dates over the quarter-snapped ones, same as chart.js's render().
    const _entryDateForQ = entryDateOverride || (quarterlyData[simEntryIdx] && quarterlyData[simEntryIdx][0]);
    const _exitDateForQ  = exitDateOverride  || (quarterlyData[exitIdx]    && quarterlyData[exitIdx][0]);
    const _rp = +pget(p, 'select-9sig-rebalance-point', 0) || 0;
    if (_rp > 0 && typeof buildEnvelopeQData === 'function' && typeof PERIOD_DAYS !== 'undefined') {
      const _pd = PERIOD_DAYS[opts.rebalancePeriod] || 63;
      const _off = Math.round(_rp / 100 * (_pd - 1));
      const _q = buildEnvelopeQData(opts.rebalancePeriod, _off, _entryDateForQ, _exitDateForQ);
      if (_q && _q.length >= 2) opts.qData = _q;
    }
    // No rebalance-point qData claimed one — if an exact-date override is
    // active, build the day-precision qData that makes it actually apply
    // (same fallback chart.js's render() uses for the main line).
    if (!opts.qData && (entryDateOverride || exitDateOverride) && typeof buildExactRangeQData === 'function') {
      const _q2 = buildExactRangeQData(opts.rebalancePeriod, _entryDateForQ, _exitDateForQ);
      if (_q2 && _q2.length >= 2) opts.qData = _q2;
    }
    // This config's period coarser than the chart's shared axis grain (see
    // js/chart.js's cfgCtx.displayGrain) → get in-between value snapshots at
    // that grain so its line/sub-series don't lose resolution relative to
    // everything else sharing this axis. Falls back to the old
    // yearly-only-vs-quarterly rule if displayGrain wasn't supplied (a
    // caller other than chart.js's render(), e.g. a stale cached ctx shape).
    opts.sampleQuarterly = displayGrain ? (displayGrain === 'quarterly' && opts.rebalancePeriod === 'yearly') : (opts.rebalancePeriod === 'yearly');
    opts.sampleWeekly = displayGrain === 'weekly' && opts.rebalancePeriod !== 'weekly';
    const cashRate = (+pget(p, 'select-9sig-cashrate', 2) || 0) / 100;
    const r = simulate(initial, monthly, cashRate, simEntryIdx, exitIdx, annualRaise, opts);
    contributed = r.totalContributed;
    // Driven by the same sampleQuarterly/sampleWeekly flags set above, not by
    // whether samplePoints happens to be non-empty — see the 'bh'/'invested'
    // branches below for why a duck-typed check is the wrong call here.
    const seriesRows = (opts.sampleQuarterly || opts.sampleWeekly) ? r.samplePoints : (r.log || []);
    points = seriesRows.map(l => ({ date: l.date, value: l.total }));
    subPoints = {
      holding: seriesRows.map(l => ({ date: l.date, value: l.tqqqVal })),
      target:  seriesRows.map(l => ({ date: l.date, value: l.target })),
      cash:    seriesRows.map(l => ({ date: l.date, value: l.cash })),
    };
    ddControls = (r.log || []).map(l => ({ date: l.date, shares: l.price > 0 ? l.tqqqVal / l.price : 0, cash: l.cash }));
    ddKey = UL_KEY[opts.underlyingCol] || 'tqqq';
    dayEvent = nineSigDayEvent(r.log, opts);
    if (window._editingConfigId === cfg.id) window._editingConfigSim = { type: '9sig', log: r.log, bhPoints: r.bhPoints, qqqPoints: r.qqqPoints, spyPoints: r.spyPoints, qldPoints: r.qldPoints, ssoPoints: r.ssoPoints, spxlPoints: r.spxlPoints, sqqqPoints: r.sqqqPoints, gldPoints: r.gldPoints, soxlPoints: r.soxlPoints, soxxPoints: r.soxxPoints, soxsPoints: r.soxsPoints, psqPoints: r.psqPoints, qidPoints: r.qidPoints, brkbPoints: r.brkbPoints };
    const _sigLast = (r.log && r.log.length) ? r.log[r.log.length - 1] : null;
    if (_sigLast && typeof daily !== 'undefined' && daily && daily.length) {
      const _sigShares = _sigLast.price > 0 ? _sigLast.tqqqVal / _sigLast.price : 0;
      const _parkKey = (opts.parkAsset || 'cash').toLowerCase();
      const _todayRow = daily[daily.length - 1];
      if (_parkKey === 'cash') {
        endState = { h: { [ddKey]: _sigShares }, cash: _sigLast.cash };
      } else if (_todayRow[_parkKey] > 0) {
        const _h = { [ddKey]: _sigShares };
        _h[_parkKey] = (_h[_parkKey] || 0) + _sigLast.cash / _todayRow[_parkKey];
        endState = { h: _h, cash: 0 };
      }
    }
  } else if (cfg.type === 'sma') {
    const opts = {
      schedule: contribSchedule,
      ..._dateOverrideOpts,
      smaAsset: pget(p, 'select-sma-asset', 'qqq') || 'qqq',
      smaWindow: +pget(p, 'select-sma-window', 200) || 200,
      underlyingCol: ulColFromVal(pget(p, 'select-sma-underlying', 'tqqq')),
      entryBufferPct: +pget(p, 'select-sma-entry-buf', 0) || 0,
      exitBufferPct: +pget(p, 'select-sma-exit-buf', 0) || 0,
      outAsset: pget(p, 'select-sma-out-asset', 'cash') || 'cash',
      bgGtfoPct: +pget(p, 'select-sma-bg-gtfo', 0) || 0,
      bgAsset: pget(p, 'select-sma-bg-asset', 'qqq') || 'qqq',
      bgWindow: +pget(p, 'select-sma-bg-window', 0) || 0,
      tradeCostPct: +pget(p, 'select-sma-cost', 0) || 0,
      rebalanceCheck: 'daily',
      emitDD: true,
      // smaPoints (js/simulate.js) is otherwise only pushed on quarter-end
      // dates regardless of window length — same displayGrain-driven weekly
      // fill-out as the main SMA line (js/chart.js) and the 9sig branch above.
      sampleWeekly: displayGrain === 'weekly',
    };
    const cashRate = (+pget(p, 'select-sma-cashrate', 2) || 0) / 100;
    const r = simulateSMA(initial, monthly, cashRate, simEntryIdx, exitIdx, annualRaise, opts);
    contributed = r.totalContributed;
    points = (r.smaPoints || []).map(pt => ({ date: pt.date, value: pt.value }));
    // Full multi-asset holdings per step → honest daily-revalued max drawdown.
    ddMulti = r.ddControls || null;
    dayEvent = smaDayEvent(r.smaLog, opts);
    if (window._editingConfigId === cfg.id) window._editingConfigSim = { type: 'sma', smaLog: r.smaLog, smaPoints: r.smaPoints, ddControls: r.ddControls };
    const _smaCtlLast = (ddMulti && ddMulti.length) ? ddMulti[ddMulti.length - 1] : null;
    if (_smaCtlLast) endState = { h: _smaCtlLast.h, cash: _smaCtlLast.cash };
  } else if (cfg.type === 'bh') {
    // Same in-between snapshotting the main Buy & Hold line gets (js/chart.js's
    // sigOpts) — without it this config's line falls back to bhPoints' native
    // quarterly resolution and looks stepped next to the weekly-dense main line.
    const bhOpts = {
      schedule: contribSchedule, ..._dateOverrideOpts, ..._bhQDataOpts,
      // No sampleQuarterly: raw bh points are already quarterly (see `arr`
      // below) — building quarter-end samples here would be wasted work.
      sampleWeekly: displayGrain === 'weekly',
    };
    const r = simulate(initial, monthly, 0, simEntryIdx, exitIdx, annualRaise, bhOpts);
    contributed = r.totalContributed;
    const key = pget(p, 'select-bh-underlying', 'tqqq');
    const rawArr = key === 'sqqq' ? (r.sqqqPoints || [])
              : key === 'gld' ? (r.gldPoints || [])
              : key === 'soxl' ? (r.soxlPoints || [])
              : key === 'soxx' ? (r.soxxPoints || [])
              : key === 'soxs' ? (r.soxsPoints || [])
              : key === 'psq' ? (r.psqPoints || [])
              : key === 'qid' ? (r.qidPoints || [])
              : key === 'brkb' ? (r.brkbPoints || [])
              : key === 'qqq' ? r.qqqPoints
              : key === 'spy' ? r.spyPoints
              : key === 'qld' ? (r.qldPoints || [])
              : key === 'sso' ? (r.ssoPoints || [])
              : key === 'spxl' ? (r.spxlPoints || [])
              : r.bhPoints;
    const sampleArr = key === 'sqqq' ? r.sqqqSample
              : key === 'gld' ? r.gldSample
              : key === 'soxl' ? r.soxlSample
              : key === 'soxx' ? r.soxxSample
              : key === 'soxs' ? r.soxsSample
              : key === 'psq' ? r.psqSample
              : key === 'qid' ? r.qidSample
              : key === 'brkb' ? r.brkbSample
              : key === 'qqq' ? r.qqqSample
              : key === 'spy' ? r.spySample
              : key === 'qld' ? r.qldSample
              : key === 'sso' ? r.ssoSample
              : key === 'spxl' ? r.spxlSample
              : r.bhSample;
    // Weekly grain ONLY. At quarterly grain the raw points are already at
    // the axis's own resolution (bh runs on quarterly qData rows), and the
    // sample series is actually WORSE there: buyHold()'s quarter-end sample
    // rows stop at the last completed quarter, missing the final
    // partial-quarter point rawArr carries — which left this line's tail
    // frozen at the previous quarter-end value (and the day-change badge
    // comparing today's real holdings against that stale value).
    const arr = displayGrain === 'weekly' ? sampleArr : rawArr;
    points = (arr || []).map(pt => ({ date: pt.date, value: pt.value }));
    // Drawdown control needs real per-step share counts, which only the raw
    // (quarterly) points carry — the dense sample rows are value-only.
    ddControls = (rawArr || []).map(pt => ({ date: pt.date, shares: pt.shares, cash: 0 }));
    ddKey = key === 'qqq' ? 'qqq' : key === 'spy' ? 'spy' : key === 'qld' ? 'qld' : key === 'sso' ? 'sso' : key === 'spxl' ? 'spxl' : key === 'sqqq' ? 'sqqq' : key === 'gld' ? 'gld' : key === 'soxl' ? 'soxl' : key === 'soxx' ? 'soxx' : key === 'soxs' ? 'soxs' : key === 'psq' ? 'psq' : key === 'qid' ? 'qid' : key === 'brkb' ? 'brkb' : 'tqqq';
    if (window._editingConfigId === cfg.id) window._editingConfigSim = { type: 'bh', log: r.log, bhPoints: r.bhPoints, qqqPoints: r.qqqPoints, spyPoints: r.spyPoints, qldPoints: r.qldPoints, ssoPoints: r.ssoPoints, spxlPoints: r.spxlPoints, sqqqPoints: r.sqqqPoints, gldPoints: r.gldPoints, soxlPoints: r.soxlPoints, soxxPoints: r.soxxPoints, soxsPoints: r.soxsPoints, psqPoints: r.psqPoints, qidPoints: r.qidPoints, brkbPoints: r.brkbPoints };
    const _bhLast = (rawArr && rawArr.length) ? rawArr[rawArr.length - 1] : null;
    if (_bhLast && _bhLast.shares > 0) endState = { h: { [ddKey]: _bhLast.shares }, cash: 0 };
  } else if (cfg.type === 'invested') {
    const rate = (typeof sliderToRate === 'function' ? sliderToRate(+pget(p, 'slider-rate', 0)) : 0) / 100;
    const investedOpts = {
      baselineRate: rate, schedule: contribSchedule, ..._dateOverrideOpts, ..._bhQDataOpts,
      sampleQuarterly: displayGrain === 'quarterly',
      sampleWeekly: displayGrain === 'weekly',
    };
    const r = simulate(initial, monthly, 0, simEntryIdx, exitIdx, annualRaise, investedOpts);
    contributed = r.totalContributed;
    const seriesRows = (displayGrain === 'quarterly' || displayGrain === 'weekly') ? r.samplePoints : (r.log || []);
    points = seriesRows.map(l => ({ date: l.date, value: l.investedCompounded }));
    if (window._editingConfigId === cfg.id) window._editingConfigSim = { type: 'invested', log: r.log };
    // No day-change badge for Invested Compounded — see ydayFromHoldings'
    // comment above.
  }
  window._configDayChange[cfg.id] = endState ? ydayFromHoldings(endState.h, endState.cash) : null;
  window._configEndHoldings[cfg.id] = endState;
  const held = endState ? mainHolding(endState) : null;

  const data = resampleByDate(points, labels);
  const finalV = data.length ? data[data.length - 1] : 0;
  const startV = data.length ? data[0] : 0;
  // #2 Money-weighted (IRR) return — same contribution schedule as the main
  // chart; only this strategy's final value differs.
  const cagr = cfgMoneyWeightedCAGR(ctx, finalV), cagrYear = cagrSoFarThisYear(labels, data, ctx, cagr);
  // #3 Daily-sampled drawdown when we have control points to revalue daily;
  // otherwise fall back to the rebalance-grain series drawdown.
  const dailyRows = (typeof daily !== 'undefined' && daily) ? daily : null;
  // The drawdown from a close on (none: the whole run), so the year so far is read the same way.
  const measureDD = (from) => (ddMulti && ddMulti.length && dailyRows && typeof computeDailyMaxDrawdownMulti === 'function')
    ? computeDailyMaxDrawdownMulti(ddMulti, dailyRows, from)
    : (ddControls && ddControls.length && dailyRows && typeof computeDailyMaxDrawdown === 'function')
    ? computeDailyMaxDrawdown(ddControls, dailyRows, ddKey, from)
    : ((typeof computeMaxDrawdown === 'function') ? computeMaxDrawdown(data, labels, from) : { pct: 0, peakDate: null, troughDate: null });
  const dd = measureDD(), ddYear = maxDDSoFarThisYear(labels[labels.length - 1], measureDD);
  return { data, cagr, cagrYear, maxDD: dd.pct * 100, ddYear, start: startV, end: finalV, subPoints, ddPeak: dd.peakDate, ddTrough: dd.troughDate, contributed, dayEvent, held };
}
// What a built-in engine's run holds at its end, for its card (heldAtEnd, js/signal-chart.js): the
// largest of its holdings by value at the latest prices, cash by its name. end: { h: { fund: shares }, cash }.
function mainHolding(end) {
  const prices = daily[daily.length - 1];
  const parts = Object.entries(end.h).map(([fund, shares]) => ({ name: fund.toUpperCase(), value: shares * prices[fund] })).concat({ name: 'cash', value: end.cash });
  // Plain JS: this runs in the page's first render, which d3 (loaded deferred, and not at all by the widget) may not be there for.
  const most = parts.reduce((best, part) => (part.value > best.value ? part : best));
  return most.value > 0 ? most.name : null;
}

function fadeColor(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// --- chart dataset sync (called from render() in chart.js) -------------
function removeConfigDatasets(chart) {
  if (!chart || !chart.data) return;
  for (let i = chart.data.datasets.length - 1; i >= 0; i--) {
    if (chart.data.datasets[i]._configLine) chart.data.datasets.splice(i, 1);
  }
}
function appendConfigDatasets(chart, ctx) {
  if (!chart || !chart.data) return;
  window._configMetrics = {};
  // Recomputed below if the edited config is among these; the side panel uses it
  // to show the EDITED strategy's stats/log (the base sim is canonical now).
  window._editingConfigSim = null;
  for (const cfg of savedConfigs) {
    const s = computeConfigSeries(cfg, ctx);
    window._configMetrics[cfg.id] = { cagr: s.cagr, cagrYear: s.cagrYear, maxDD: s.maxDD, ddYear: s.ddYear || null, start: s.start, end: s.end, ddPeak: s.ddPeak, ddTrough: s.ddTrough, event: s.dayEvent || null, held: s.held || null };
    chart.data.datasets.push({
      label: cfg.name,
      data: s.data,
      borderColor: cfg.color,
      backgroundColor: 'transparent',
      fill: false,
      tension: 0.3,
      pointRadius: 0,
      pointHitRadius: 10,
      borderWidth: 2,
      hidden: !!cfg.hidden,
      _configLine: true,
      _configId: cfg.id,
    });
    chart.setDatasetVisibility(chart.data.datasets.length - 1, !cfg.hidden);

    // Per-strategy sub-series (Holding/Target/Cash) — each saved 9sig owns its
    // own breakdown lines, drawn from its sim, shown per cfg.subShown[key]. They
    // persist (tied to the strategy), so they never flip to the canonical base.
    if (cfg.type === '9sig' && s.subPoints && cfg.subShown) {
      for (const def of CONFIG_SUB_DEFS) {
        if (!cfg.subShown[def.key]) continue;
        chart.data.datasets.push({
          label: cfg.name + ' · ' + configSubLabel(def, cfg),
          data: resampleByDate(s.subPoints[def.key], ctx.labels),
          borderColor: cfg.color, borderDash: def.dash, borderWidth: 1.5,
          backgroundColor: 'transparent', fill: false, tension: def.key === 'target' ? 0 : 0.3,
          pointRadius: 0, pointHitRadius: 10, hidden: !!cfg.hidden,
          _configLine: true, _configId: cfg.id, _configSub: def.key,
        });
        chart.setDatasetVisibility(chart.data.datasets.length - 1, !cfg.hidden);
      }
    }

    // A code strategy's dollar lines for the main chart (its `series`), shown
    // per cfg.subShown["main:" + key] like a saved 9sig's breakdown above: the
    // user, 2026-11-04, "widen features in the main chart ... for custom
    // strategies". The key is prefixed so a series and a signal-chart line of
    // the same name toggle apart.
    const series = cfg.type === 'custom' ? (window._customSeries || {})[cfg.id] : null;
    if (series && cfg.subShown) {
      const logRows = (window._customLogs || {})[cfg.id] || [];
      for (const sd of series) {
        if (!cfg.subShown['main:' + sd.key]) continue;
        const pts = logRows.filter(r => typeof r[sd.key] === 'number' && isFinite(r[sd.key])).map(r => ({ date: r.date, value: r[sd.key] }));
        chart.data.datasets.push({
          label: cfg.name + ' · ' + sd.label,
          data: resampleByDate(pts, ctx.labels),
          borderColor: cfg.color, borderDash: SERIES_DASH[sd.dash], borderWidth: 1.5,
          backgroundColor: 'transparent', fill: false, tension: 0.3,
          pointRadius: 0, pointHitRadius: 10, hidden: !!cfg.hidden,
          _configLine: true, _configId: cfg.id, _configSub: 'main:' + sd.key,
        });
        chart.setDatasetVisibility(chart.data.datasets.length - 1, !cfg.hidden);
      }
    }

    // A custom strategy's declared signal lines (`lines: [{key,label}]`)
    // deliberately do NOT join the main chart: they're price-scale values
    // ($50–$80) squashed unreadably under six-figure portfolio lines. They
    // render as a mini chart inside the strategy's own panel instead — see
    // buildCustomLinesChartHtml.
  }
  appendActualPortfolioDatasets(chart, ctx);
}

// The real account's lines from the user's transaction file (js/transactions.js's
// TX_LINES): "My portfolio", the ACTUAL account value readings (the optional
// third column, state.actualPoints); Invested, the money put in by each day;
// and Profit, the difference. What IS, drawn next to what could have been
// (every strategy). Flagged _configLine so removeConfigDatasets strips them
// each render and the index-keyed hidden-list persistence skips them, exactly
// like saved-config lines; the endLabelPlugin / tooltip / range-select all pick
// them up generically. Colours, shared with the desktop widget's top chart
// (js/widget-page.js): teal, a neutral slate for the money in, and the signal
// chart's magenta (js/signal-chart.js CUSTOM_MINI_COLORS) for Profit. By colorSeparation
// the slate sits at least 20 apart as seen and 11 in the worst colour-blind
// view from every line this chart draws; the widget's earlier orange sat 4
// from 9sig's Cash and 3 (colour-blind) from Buy & Hold TQQQ.
const TX_ACTUAL_COLOR = '#0d9488';
const TX_INVESTED_COLOR = '#334155';
const TX_PROFIT_COLOR = '#a21caf';
// The running total of `flows` at each of `dates`, both in date order.
function cumulativeFlowsAt(flows, dates) {
  let next = 0, sum = 0;
  return dates.map(d => {
    while (next < flows.length && flows[next].date <= d) sum += flows[next++].amount;
    return sum;
  });
}
function appendActualPortfolioDatasets(chart, ctx) {
  // The sidebar's day-change dropdown lists the saved strategies, which any
  // render may have added or removed.
  if (typeof renderTxSummary === 'function') renderTxSummary();
  window._txDay = null;
  // The real account cannot run on a strategy's own deposits, so it steps
  // aside while one funds the chart (js/chart.js's render).
  if (window._ownMoneyCfgId) return;
  const s = window._txSchedule;
  // The ENTRY-AWARE view (js/chart.js stashes window._txEffective each
  // render): a mid-history entry re-anchors the lines at the cutoff lump and
  // drops earlier readings/flows. Falls back to the raw state when absent.
  const eff = window._txEffective || s;
  if (!s || !eff) return;
  const labels = ctx.labels;
  // Null before the account existed — back-filling would draw a flat line
  // through history it wasn't in. After the last reading the forward-fill
  // stands: the latest known value carries to the right edge, so the end
  // labels and the "what is, today" comparison exist.
  const nullBefore = (values, from) => values.map((v, i) => (labels[i] < from ? null : v));
  // Money in: the (entry-aware) initial lump at the entry, then every later flow.
  const flows = [{ date: eff.entryDate || s.entryDate, amount: eff.initial }, ...eff.schedule.list];
  const firstMoney = flows.find(f => f.amount !== 0);
  const series = { invested: firstMoney ? nullBefore(cumulativeFlowsAt(flows, labels), firstMoney.date) : null };
  const pts = eff.actualPoints || [];
  if (pts.length) {
    series.actual = nullBefore(resampleByDate(pts, labels), pts[0].date);
    // Profit at each reading is its value minus the money in by that day,
    // carried forward like the value, so a deposit after the latest reading
    // doesn't show as a loss.
    const investedAtReading = cumulativeFlowsAt(flows, pts.map(p => p.date));
    const profitPts = pts.map((p, i) => ({ date: p.date, value: p.value - investedAtReading[i] }));
    series.profit = nullBefore(resampleByDate(profitPts, labels), pts[0].date);
    // The day-change badges' inputs (js/chart.js's txLineDayChange), when the
    // latest reading is on the chart's last day and that day is the latest
    // session: an older reading is not today's value, so it gets no badge.
    const today = labels[labels.length - 1];
    if (ctx.isLatestDaySelected && pts[pts.length - 1].date === today) {
      window._txDay = {
        portfolio: pts[pts.length - 1].value,
        invested: investedAtReading[investedAtReading.length - 1],
        flowToday: flows.filter(f => f.date === today).reduce((sum, f) => sum + f.amount, 0),
        move: txFollowMove(txFollowKey(s), ctx),
      };
    }
  }
  const styles = {
    actual:   { borderColor: TX_ACTUAL_COLOR, borderWidth: 2.5, tension: 0.3 }, // the user's REAL line — visually primary
    invested: { borderColor: TX_INVESTED_COLOR, borderWidth: 2, tension: 0 }, // a step per deposit
    profit:   { borderColor: TX_PROFIT_COLOR, borderWidth: 2, tension: 0.3, _signed: true }, // a loss plots below zero (js/chart.js's clampChartMin)
  };
  for (const line of TX_LINES) {
    if (!series[line.key] || s[line.flag] === false) continue;
    chart.data.datasets.push({
      label: line.label,
      data: series[line.key],
      ...styles[line.key],
      backgroundColor: 'transparent',
      fill: false,
      pointRadius: 0,
      pointHitRadius: 10,
      _configLine: true,
      _actualLine: true,
      _txDay: line.dayChange ? line.key : null,
    });
    chart.setDatasetVisibility(chart.data.datasets.length - 1, true);
  }
}
// The day's move of the strategy the account follows (js/transactions.js's
// txFollowKey), as js/chart.js's txFollowPct reads it at draw time: a Buy &
// Hold's is its ticker's close-to-close move (with its one share, for the
// move to an extended-hours print); a line on the chart (the 9sig or SMA
// panel, a saved strategy) is read off its own badge; a library strategy
// runs here as a temporary strategy, which fills the same day-change caches a
// saved one does, and keeps its latest value in the chart's units.
function txFollowMove(key, ctx) {
  if (key.startsWith('bh-')) {
    const ticker = key.slice(3);
    const yday = repriceAtPrevTradingDay({ [ticker]: 1 }, 0), today = daily[daily.length - 1][ticker];
    return { pct: yday > 0 && today > 0 ? (today / yday - 1) * 100 : null, holdings: { [ticker]: 1 } };
  }
  if (key in STRATEGY_KEY_TO_DATASET_IDX) return { idx: STRATEGY_KEY_TO_DATASET_IDX[key] };
  if (key.startsWith('cfg:')) return { cfgId: key.slice(4) };
  const n = +key.slice(4);
  const cfg = { ...libraryEntryConfig(STRATEGY_LIBRARY.find(s => s.n === n)), id: 'tx-follow-lib-' + n };
  const labels = ctx.labels;
  const defl = inflationOn() ? inflFactor(labels[labels.length - 1], labels[0]) : 1;
  return { cfgId: cfg.id, today: computeConfigSeries(cfg, ctx).end * defl };
}

// --- naming -------------------------------------------------------------
// Default names are PLAIN type labels — they don't encode (or track) the
// strategy's parameters. The user can rename a saved strategy to anything.
const BASE_LABELS = { '9sig': '9sig', 'sma': 'SMA', 'bh': 'Buy & Hold', 'invested': 'Invested Compounded', 'custom': 'Custom strategy' };
function genBaseName(type) {
  return BASE_LABELS[type] || type;
}
// Ensure a name is unique among saved configs, appending " (2)", " (3)"… on
// collision. `exceptId` lets an in-place rename keep its own current name.
function uniqueName(desired, exceptId) {
  const existing = new Set(savedConfigs.filter(c => c.id !== exceptId).map(c => c.name));
  let name = desired, n = 2;
  while (existing.has(name)) name = `${desired} (${n++})`;
  return name;
}
function nextConfigColor() {
  const used = new Set(savedConfigs.map(c => c.color));
  for (const c of CONFIG_COLORS) if (!used.has(c)) return c;
  return CONFIG_COLORS[savedConfigs.length % CONFIG_COLORS.length];
}

// --- CRUD ---------------------------------------------------------------
function saveConfigFromType(type) {
  if (!CONFIG_PARAM_IDS[type]) return;
  const params = captureParams(type);
  // Default name is a plain type label ("9sig", "SMA", …) — unless the user typed
  // one into the panel title before saving. Names never auto-change with params;
  // the user can rename freely at any time.
  const desired = window._pendingConfigName || genBaseName(type);
  window._pendingConfigName = null;
  const cfg = {
    id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type,
    name: uniqueName(desired),
    params,
    // Keep the main strategy's colour — the saved strategy is its variant, not a
    // differently-coloured line.
    color: (typeof getBaseColor === 'function') ? getBaseColor(type) : nextConfigColor(),
    hidden: false,
  };
  savedConfigs.push(cfg);
  persistSavedConfigs();
  // After saving we're editing the COPY, not the main strategy: its controls stay
  // loaded so further tweaks auto-save into it (and it shows no "Save as strategy"
  // button). The MAIN strategy is reset to its defaults — automatically, because
  // the base line is frozen to canonical while a saved strategy is edited — and
  // its line is hidden so the copy stands alone on the chart.
  window._editingConfigId = cfg.id;
  setPanelTitle(cfg.name);
  setBaseStrategyVisibility(type, false);
  if (typeof render === 'function') render();
  flashSaveSuccess(cfg.id);
}
// Show / hide a base strategy's chart line (and its 9sig sub-series + envelope),
// persisting the choice the same way the legend toggles do.
function setBaseStrategyVisibility(type, visible) {
  if (typeof chart === 'undefined' || !chart) return;
  const idx = (typeof PANEL_IDX_BY_KEY !== 'undefined') ? PANEL_IDX_BY_KEY[type] : null;
  if (idx == null) return;
  chart.setDatasetVisibility(idx, visible);
  if (!visible && typeof SUB_LEGEND !== 'undefined' && SUB_LEGEND[idx]) {
    for (const s of SUB_LEGEND[idx]) chart.setDatasetVisibility(s, false);
  }
  if (typeof saveSliders === 'function') saveSliders();
}
// While a saved (non-custom) strategy is open in the shared sidebar, mirror the
// live control values into it on every render — so its line updates the instant
// the user changes a dropdown, with no separate "Update" step. The NAME is left
// alone (it doesn't track the params). Custom strategies edit their own params
// directly, so they're skipped here.
function syncEditingConfig() {
  const id = window._editingConfigId;
  if (!id) return;
  const cfg = savedConfigs.find(c => c.id === id);
  if (!cfg || cfg.type === 'custom' || !CONFIG_PARAM_IDS[cfg.type]) return;
  const next = captureParams(cfg.type);
  let changed = false;
  for (const k of CONFIG_PARAM_IDS[cfg.type]) {
    if (String((cfg.params || {})[k]) !== String(next[k])) { changed = true; break; }
  }
  if (!changed) return;
  cfg.params = next;
  persistSavedConfigs();
}

// --- base line vs. saved strategy: keep them from mixing ----------------
// The top pills (9sig / SMA / B&H / Invested) are FIXED canonical references.
// While a saved strategy is open for editing, the live sidebar controls belong
// to THAT strategy's line, not the base. So just before render() simulates the
// base line we swap the edited type's knob controls to their canonical (HTML
// default) values, then put the user's edits straight back afterwards. The swap
// is fully synchronous (no repaint in between) so the sidebar never flickers,
// and the saved-strategy line is computed from cfg.params — never the controls —
// so it keeps showing the edits. Net effect: editing a saved 9sig moves only the
// saved line; the canonical 9sig line stays put.
let _baseFreezeSnapshot = null;
function freezeBaseForEditing() {
  _baseFreezeSnapshot = null;
  // The ONE base type currently being drafted — its panel open AND we're not
  // editing a saved strategy — keeps its live controls (that's the draft line).
  // EVERY other base type is a fixed canonical reference, so swap its knobs to
  // canonical for the base-line sim. This covers: editing a saved base strategy
  // (freeze that type), editing a CUSTOM strategy (freeze all — no base draft),
  // and idle (freeze all → bases never show leftover params from a prior edit).
  const draftType = (!window._editingConfigId && typeof getOpenPanelKey === 'function')
    ? getOpenPanelKey() : null;
  const snap = {};
  for (const type in CONFIG_PARAM_IDS) {
    if (type === draftType) continue; // active draft keeps its live controls
    for (const cid of CONFIG_PARAM_IDS[type]) {
      if (cid in snap) continue;
      const el = document.getElementById(cid);
      if (!el) continue;
      const def = CANONICAL_DEFAULTS[cid];
      if (def == null) continue;
      snap[cid] = (el.type === 'checkbox') ? el.checked : el.value;
      if (el.type === 'checkbox') el.checked = (def === '1');
      else el.value = def;
    }
  }
  _baseFreezeSnapshot = Object.keys(snap).length ? snap : null;
}
function restoreBaseAfterEditing() {
  if (!_baseFreezeSnapshot) return;
  const snap = _baseFreezeSnapshot;
  _baseFreezeSnapshot = null;
  for (const cid in snap) {
    const el = document.getElementById(cid);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = snap[cid];
    else el.value = snap[cid];
  }
}
// Put a base strategy's knob controls back to their canonical defaults. Called
// when a base panel is opened or closed so the base line never inherits leftover
// values from a saved strategy that was previously loaded into the sidebar —
// "open sig tqqq" always starts from a clean canonical copy.
function resetBaseControlsToCanonical(type) {
  if (!CONFIG_PARAM_IDS[type]) return;
  applyControlParams(type, captureDefaultParams(type));
}
// Set a panel's knob controls to `params` and bring the readouts that depend
// on them up to date.
function applyControlParams(type, params) {
  applyParams(type, params);
  if (typeof refresh9sigDisplayLabels === 'function') refresh9sigDisplayLabels();
  if (typeof update9sigCashSpans === 'function') update9sigCashSpans();
  if (typeof updateSmaCashRateVisibility === 'function') updateSmaCashRateVisibility();
  if (typeof syncBgSmaWindowLabel === "function") syncBgSmaWindowLabel();
  if (typeof updateDeployAvailability === 'function') updateDeployAvailability();
  if (typeof window.refreshPreviewTriggers === 'function') window.refreshPreviewTriggers();
}
// What "Reset to default" returns a 9sig, SMA, Buy & Hold or Invested panel
// to: a copy of a library preset goes back to the preset (found by its
// library stamp, or by its name for a copy saved before presets were
// stamped), anything else to the canonical defaults.
function strategyDefaultParams(type, cfg) {
  const defaults = captureDefaultParams(type);
  if (!cfg || typeof STRATEGY_LIBRARY === 'undefined') return defaults;
  const name = String(cfg.name || '').replace(/ \(\d+\)$/, '');
  const entry = STRATEGY_LIBRARY.find(e => e.preset && e.preset.type === type
    && (cfg.libraryN != null ? e.n === +cfg.libraryN : e.name === name));
  return entry ? { ...defaults, ...entry.preset.params } : defaults;
}
// The saved strategy of this type open in the panel, or null for the base line.
function savedConfigInPanel(type) {
  return (window._editingConfigId && savedConfigs.find(c => c.id === window._editingConfigId && c.type === type)) || null;
}
// "Reset to default" on a 9sig, SMA, Buy & Hold or Invested panel. The render
// that follows saves a saved strategy's new values (syncEditingConfig).
// What "Reset to default" sets a built-in panel to: every setting's default, a frozen one as it
// stands now. The user (2026-11-25): "reset, should not reset frozen properties".
function panelResetParams(type) {
  const now = captureParams(type), frozen = fitFrozenIds('panel:' + type);
  return Object.assign(strategyDefaultParams(type, savedConfigInPanel(type)), Object.fromEntries(Object.keys(now).filter(id => frozen.has(id)).map(id => [id, now[id]])));
}
function resetPanelToDefaults(type) {
  setFitNoteText('panel:' + type, null);
  applyControlParams(type, panelResetParams(type));
  if (typeof saveSliders === 'function') saveSliders();
  if (typeof render === 'function') render();
}
// "Reset to default" on a code strategy: cfg.params holds only the settings
// the user changed, so dropping one puts it back to its declared default. A
// frozen setting keeps what it holds (panelResetParams).
function resetCustomToDefaults(cfgId) {
  const cfg = savedConfigs.find(c => c.id === cfgId);
  if (!cfg) return;
  const frozen = fitFrozenIds(cfg.id);
  cfg.params = Object.fromEntries(Object.entries(cfg.params || {}).filter(([id]) => frozen.has(id)));
  delete cfg.fitNote;
  persistSavedConfigs();
  if (typeof render === 'function') render();
}
// Create a new (empty) custom strategy and open the build modal. The describe →
// prompt → paste flow happens in the modal; the sidebar only shows the result.
function createCustomStrategy() {
  const cfg = {
    id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: 'custom',
    name: uniqueName('Custom strategy'),
    code: '',
    desc: '',
    params: {},
    color: nextConfigColor(),
    hidden: false,
  };
  savedConfigs.push(cfg);
  window._editingConfigId = cfg.id;
  persistSavedConfigs();
  if (typeof render === 'function') render();
  openCustomBuilder(cfg.id, true);
}

// ===== Custom-strategy build modal (describe → generate → paste) =========
let _builderId = null, _builderPhase = 'describe', _builderIsNew = false;
function openCustomBuilder(cfgId, isNew) {
  const cfg = savedConfigs.find(c => c.id === cfgId);
  if (!cfg) return;
  _builderId = cfgId;
  _builderIsNew = !!isNew;
  // New strategies start at "describe"; editing an existing one jumps to the
  // prompt/paste step (it already has code).
  _builderPhase = (isNew || !cfg.code) ? 'describe' : 'generate';
  renderCustomBuilder();
}
function closeCustomBuilder(cancelled) {
  const modal = document.getElementById('custom-builder-modal');
  if (modal) modal.remove();
  const id = _builderId, isNew = _builderIsNew;
  _builderId = null; _builderIsNew = false;
  // Abandoning a brand-new strategy before any code is applied removes it.
  if (cancelled && isNew) {
    const cfg = savedConfigs.find(c => c.id === id);
    if (cfg && !cfg.code) deleteConfig(id);
  }
}
function renderCustomBuilder() {
  const cfg = savedConfigs.find(c => c.id === _builderId);
  if (!cfg) return;
  let modal = document.getElementById('custom-builder-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'sc-modal-overlay';
    modal.id = 'custom-builder-modal';
    document.body.appendChild(modal);
  }
  const err = (window._customErrors || {})[cfg.id];
  let inner;
  if (_builderPhase === 'describe') {
    inner = `
      <div class="builder-modal">
        <div class="sc-modal-title">Describe your strategy</div>
        <div class="wip-note">⚠ Custom strategies are a work in progress — their results may still change.</div>
        <div class="builder-help">In plain English, describe your strategy in as much detail as you can. You can base it on any of these tickers — <b>TQQQ</b>, <b>QLD</b>, <b>QQQ</b>, <b>SPY</b>, <b>SSO</b>, <b>SPXL</b>, <b>SQQQ</b> (inverse −3×), <b>GLD</b> (gold), <b>SOXL</b> (3× semiconductors), <b>SOXX</b> (1× semiconductors), <b>SOXS</b> (inverse −3× semiconductors), <b>PSQ</b> (inverse −1×), <b>QID</b> (inverse −2×), <b>BRKB</b> (Berkshire Hathaway Class B) — plus entry/exit rules, thresholds, and how monthly contributions are handled.</div>
        <textarea id="builder-desc" class="builder-textarea" placeholder="e.g. Hold TQQQ. At each month-end, if QQQ closed below its 200-day moving average, move everything to cash; when it closes back above, buy TQQQ again. Add the monthly contribution to whatever I'm holding.">${_escHtml(cfg.desc || '')}</textarea>
        <div class="builder-actions">
          <button type="button" class="sc-modal-btn" data-builder-cancel>Cancel</button>
          <button type="button" class="sc-modal-btn primary" data-builder-complete>Complete →</button>
        </div>
      </div>`;
  } else {
    inner = `
      <div class="builder-modal">
        <div class="sc-modal-title">Generate &amp; paste</div>
        <div class="builder-help">Copy the prompt, paste it into <b>ChatGPT</b> or <b>Claude</b> and send. Then copy its reply and paste it below.</div>
        <button type="button" class="custom-copy-btn" data-builder-copy>Copy prompt for ChatGPT / Claude</button>
        <div class="builder-step-label">Paste the reply here</div>
        ${(err && cfg.code) ? `<div class="custom-error"><b>Couldn't run it:</b> ${_escHtml(err)}</div>` : ''}
        <div class="code-editor">
          <div class="code-editor-gutter" aria-hidden="true"></div>
          <div class="code-editor-scroll">
            <pre class="code-editor-hl" aria-hidden="true"><code></code></pre>
            <textarea id="builder-code" class="code-editor-input" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="Paste the strategy code here…">${_escHtml(cfg.code || '')}</textarea>
          </div>
        </div>
        <div class="builder-actions">
          <button type="button" class="sc-modal-btn" data-builder-back>← Back</button>
          <button type="button" class="sc-modal-btn primary" data-builder-apply>Apply &amp; show</button>
        </div>
      </div>`;
  }
  modal.innerHTML = inner;
  const codeTa = modal.querySelector('#builder-code');
  if (codeTa) initCodeEditor(codeTa);
  const focusEl = modal.querySelector('textarea');
  if (focusEl) focusEl.focus();
}

// --- Custom-strategy code editor: syntax highlighting + auto-format ----------
// Lightweight JS tokenizer. Output is HTML-escaped; it only drives colors, so a
// mis-tokenized edge case (e.g. a regex literal) is cosmetic and never touches
// the textarea's actual value.
const _CODE_KW = new Set(('const let var function return if else for while do switch case break continue ' +
  'new typeof instanceof in of delete void this null true false undefined class extends super import ' +
  'export default try catch finally throw async await yield').split(' '));
function _highlightJS(src) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let out = '', i = 0; const n = src.length;
  const push = (cls, txt) => { out += cls ? `<span class="tk-${cls}">${esc(txt)}</span>` : esc(txt); };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; push('cmt', src.slice(i, j)); i = j; continue; }
    if (c === '/' && src[i + 1] === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; push('cmt', src.slice(i, j)); i = j; continue; }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === c) break; j++; } j = Math.min(j + 1, n); push('str', src.slice(i, j)); i = j; continue; }
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) { let j = i + 1; while (j < n && /[0-9a-fA-FxXeE._+-]/.test(src[j])) j++; push('num', src.slice(i, j)); i = j; continue; }
    if (/[A-Za-z_$]/.test(c)) { let j = i + 1; while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++; const w = src.slice(i, j); let k = j; while (k < n && (src[k] === ' ' || src[k] === '\t')) k++; const cls = _CODE_KW.has(w) ? 'kw' : (src[k] === '(' ? 'fn' : (/[A-Z]/.test(w[0]) ? 'cls' : null)); push(cls, w); i = j; continue; }
    if (/[{}()\[\].,;]/.test(c)) { push('pn', c); i++; continue; }
    if (/[+\-*/%=<>!&|^~?:]/.test(c)) { push('op', c); i++; continue; }
    push(null, c); i++;
  }
  return out;
}

// Turn <textarea id="builder-code"> into a highlighted, auto-formatting editor.
// The textarea stays the real input (native paste/undo/caret/selection); a synced
// <pre> behind it renders the colors. js-beautify (CDN, loaded deferred) reformats
// on paste and on blur — whitespace only, so it can never change what the code does.
function initCodeEditor(ta) {
  const scroll = ta.parentElement;                 // .code-editor-scroll
  const pre = scroll && scroll.querySelector('.code-editor-hl');
  const code = pre && pre.querySelector('code');
  if (!code) return;
  const editor = scroll.parentElement;             // .code-editor
  const gutter = editor && editor.querySelector('.code-editor-gutter');
  let lastLines = -1;
  const paintGutter = () => {
    if (!gutter) return;
    const lines = ta.value.split('\n').length;
    if (lines === lastLines) return;           // only rebuild when the count changes
    lastLines = lines;
    let g = ''; for (let k = 1; k <= lines; k++) g += k + '\n';
    gutter.textContent = g;
  };
  const paint = () => { code.innerHTML = _highlightJS(ta.value) + '\n'; paintGutter(); };
  const sync = () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; if (gutter) gutter.scrollTop = ta.scrollTop; };
  const format = () => {
    const v = ta.value.trim();
    if (v && typeof js_beautify === 'function') {
      try {
        const f = js_beautify(v, { indent_size: 2, brace_style: 'collapse,preserve-inline', space_in_empty_paren: true, end_with_newline: false });
        if (f && f !== ta.value) ta.value = f;
      } catch (e) { /* unparseable draft — leave it exactly as typed */ }
    }
    paint(); sync();
  };
  ta.addEventListener('input', paint);
  ta.addEventListener('scroll', sync);
  ta.addEventListener('paste', () => setTimeout(format, 0));
  ta.addEventListener('blur', format);
  if (ta.value.trim()) format(); else paint();
  sync();
}

// A saved strategy and a share link both carry a custom strategy's code as it
// was on the day they were made. These two bring that code up to date:
// a copy of a library strategy takes the library's current code for that entry
// (refreshLibraryCopies) and, if the entry was renamed, its current name
// (refreshedLibraryName), and any custom code gets the library's current
// withdrawal handling and daily-detail logging (js/strategy-library-code.js's
// upgradeSavedCode). upgradeSavedCustomCode handles what is already in
// savedConfigs, withCurrentCustomCode a share link's entries.
//
// They go together. Share-link entries are matched against saved strategies by
// their code text (importSharedConfigs' duplicate check, which compares names
// too, and resolveSharedConfigId), so upgrading one side alone would import a
// user's own older link as a duplicate of the strategy they already have. Both
// are called from js/init.js, which loads after the library code; this file
// loads before it.
//
// A library copy is recognised by its entry number, stamped when it was added
// (addStrategyFromLibrary), or for copies made before the stamp existed by the
// name line of its code (libraryEntryOf). A copy whose code no longer matches
// the fingerprint taken when it was made was edited by the user and is left
// alone. The code a refresh replaces is kept on the config as codeBefore.
const libraryEntryNumber = cfg => (cfg.libraryN != null ? +cfg.libraryN : libraryEntryOf(cfg.code));
function refreshedLibraryCopy(cfg) {
  if (typeof STRATEGY_CODE === 'undefined' || !cfg || cfg.type !== 'custom' || !cfg.code) return null;
  const n = libraryEntryNumber(cfg);
  if (n == null || !STRATEGY_CODE[n]) return null;
  const edited = cfg.libraryN != null && cfg.libraryFingerprint && cfg.libraryFingerprint !== codeFingerprint(cfg.code);
  if (edited) return null;
  const code = STRATEGY_CODE[n];
  const entry = (typeof STRATEGY_LIBRARY !== 'undefined') ? STRATEGY_LIBRARY.find(e => e.n === n) : null;
  // The description refreshes on its own too, unless it was edited in the
  // builder (its fingerprint no longer matches the stamp). Copies made before
  // the stamp existed count as unedited, as they did for the code.
  const descEdited = cfg.libraryDescFingerprint && cfg.libraryDescFingerprint !== codeFingerprint(cfg.desc || '');
  const desc = entry && !descEdited ? entry.rules : cfg.desc;
  return { n, code, desc, changed: code !== cfg.code || cfg.libraryN == null || desc !== cfg.desc };
}
// The name a copy should wear after its library entry was renamed, or null to
// keep its own: a copy still named after one of the entry's formerNames
// (js/strategy-library.js) takes the current name, with any " (2)" suffix
// uniqueName gave a second copy kept. Separate from refreshedLibraryCopy
// because it also applies to copies whose code the user edited: the name
// still came from the library.
function refreshedLibraryName(cfg) {
  if (typeof STRATEGY_LIBRARY === 'undefined' || !cfg || cfg.type !== 'custom' || !cfg.code) return null;
  const n = libraryEntryNumber(cfg);
  const entry = STRATEGY_LIBRARY.find(e => e.n === n);
  const [, base, suffix] = /^(.*?)( \(\d+\))?$/.exec(cfg.name || '');
  return entry && entry.formerNames && entry.formerNames.includes(base) ? entry.name + (suffix || '') : null;
}
// The stamp a library copy carries (addStrategyFromLibrary, applyLibraryRefresh):
// the entry it came from, and fingerprints of its code and description as they
// were then. Share links carry it (shareConfig in js/controls.js) and imports
// keep it (importSharedConfigs), so the receiving page can tell an edited copy,
// kept as sent, from an unedited one, brought up to the current library code.
// Without it every shared copy counted as unedited and arrived with the
// library's code, the sender's edits gone. {} for a config without a stamp.
const LIBRARY_STAMP_KEYS = ['libraryN', 'libraryFingerprint', 'libraryDescFingerprint'];
function libraryStampOf(cfg) {
  return Object.fromEntries(LIBRARY_STAMP_KEYS.filter(key => cfg[key] != null).map(key => [key, cfg[key]]));
}
// A saved strategy as a share link carries it (shareConfig in
// js/controls.js). A copy of a library code strategy whose code is still the
// library's goes by its library number, `lib`, with its description only when
// the sender changed it: the code is the bulk of a link, and the recipient's
// page has it. Changed code goes in full, with the library stamp. Settings
// (params) always ride along; they hold only what the sender changed.
function sharedConfigOf(c) {
  const o = { type: c.type, name: c.name, params: c.params || {}, color: c.color };
  if (c.fitFreeze && Object.keys(c.fitFreeze).length) o.fitFreeze = c.fitFreeze;   // Fit's frozen settings, where they differ from the usual ones
  if (c.type !== 'custom') return o;
  const n = libraryEntryNumber(c);
  const entry = n != null && typeof STRATEGY_LIBRARY !== 'undefined' ? STRATEGY_LIBRARY.find(e => e.n === n) : null;
  if (entry && STRATEGY_CODE[n] && c.code === STRATEGY_CODE[n]) {
    o.lib = n;
    if ((c.desc || '') !== (entry.rules || '')) o.desc = c.desc || '';
    return o;
  }
  return { ...o, code: c.code || '', desc: c.desc || '', ...libraryStampOf(c) };
}
// The SMA and 9sig strategies are code strategies since 2026-11-04
// (js/strategy-library-code.js smaStrategyCode / nineSigStrategyCode, the user:
// "converted into code ... the result should stay exactly the same"). A saved or
// shared one of the old built-in kind (type "sma" / "9sig", its settings keyed by
// the panel's dropdown ids) becomes that code with the same settings: a copy of a
// library entry, found by its library number or, for copies older than the stamp,
// its name, keeps that entry; any other takes the app's own entry's code (SMA 200,
// 9sig), every setting given explicitly. A 9sig's shown breakdown lines stay shown
// as the code's main-chart series.
const BUILT_IN_AS_CODE = {
  sma: { numbers: () => SMA_LIBRARY_NUMBERS, paramOf: () => SMA_PARAM_OF_SELECT, fallback: 43, sub: {} },
  '9sig': { numbers: () => NINESIG_LIBRARY_NUMBERS, paramOf: () => NINESIG_PARAM_OF_SELECT, fallback: 42,
    sub: { holding: 'main:holding', target: 'main:target', cash: 'main:cashValue' } },
};
function builtInAsCodeConfig(c) {
  const kind = c && BUILT_IN_AS_CODE[c.type];
  if (!kind) return c;
  const numbers = kind.numbers(), paramOf = kind.paramOf();
  const baseName = String(c.name || '').replace(/ \(\d+\)$/, '');
  const entry = STRATEGY_LIBRARY.find(e => numbers.includes(e.n) && (c.libraryN != null ? e.n === +c.libraryN : e.name === baseName))
    || STRATEGY_LIBRARY.find(e => e.n === kind.fallback);
  const code = STRATEGY_CODE[entry.n], params = {}, subShown = {};
  for (const [select, value] of Object.entries(c.params || {})) if (paramOf[select]) params[paramOf[select]] = value;
  for (const [key, on] of Object.entries(c.subShown || {})) if (kind.sub[key]) subShown[kind.sub[key]] = on;
  return { ...c, type: 'custom', code, desc: entry.rules || '', params, subShown, libraryN: entry.n,
    libraryFingerprint: codeFingerprint(code), libraryDescFingerprint: codeFingerprint(entry.rules || '') };
}
// The reverse, on arrival: a `lib` entry takes this page's library code and,
// unless the link brought its own, the library description, stamped as an
// unedited copy. A number this library lacks is skipped with a console
// warning, and stays as a null so the link's indices (spc, cfg:<n>) still line up.
function expandLibraryShares(arr) {
  return arr.map(builtInAsCodeConfig).map(c => {
    if (!c || c.type !== 'custom' || c.lib == null) return c;
    const n = +c.lib, code = STRATEGY_CODE[n], entry = STRATEGY_LIBRARY.find(e => e.n === n);
    if (!code || !entry) { console.warn(`Share link: library strategy ${n} is not in this library, skipped.`); return null; }
    const { lib, ...rest } = c;
    return { ...rest, code, desc: c.desc != null ? c.desc : entry.rules, libraryN: n,
      libraryFingerprint: codeFingerprint(code), libraryDescFingerprint: codeFingerprint(entry.rules || '') };
  });
}
function applyLibraryRefresh(cfg, up) {
  if (up.code !== cfg.code) { cfg.codeBefore = cfg.code; cfg.code = up.code; }
  cfg.desc = up.desc;
  cfg.libraryN = up.n;
  cfg.libraryFingerprint = codeFingerprint(up.code);
  cfg.libraryDescFingerprint = codeFingerprint(cfg.desc || '');
}
function upgradeSavedCustomCode() {
  let changed = false;
  savedConfigs = savedConfigs.map(c => {
    if (!BUILT_IN_AS_CODE[c.type]) return c;
    if (!c._transient) changed = true;
    return builtInAsCodeConfig(c);
  });
  for (const c of savedConfigs) {
    const up = refreshedLibraryCopy(c);
    if (up && up.changed) { applyLibraryRefresh(c, up); if (!c._transient) changed = true; }
    const name = refreshedLibraryName(c);
    if (name) { c.name = name; if (!c._transient) changed = true; }
  }
  const outdated = savedConfigs
    .filter(c => c.type === 'custom' && c.code)
    .map(c => ({ cfg: c, code: upgradeSavedCode(c.code) }))
    .filter(u => u.code !== u.cfg.code);
  outdated.forEach(u => { u.cfg.code = u.code; });
  if (changed || outdated.some(u => !u.cfg._transient)) persistSavedConfigs();
}
function withCurrentCustomCode(entries) {
  return entries.map(c => {
    if (!(c && c.type === 'custom' && c.code)) return c;
    const copy = { ...c };
    const up = refreshedLibraryCopy(copy);
    if (up && up.changed) applyLibraryRefresh(copy, up);
    const name = refreshedLibraryName(copy);
    if (name) copy.name = name;
    copy.code = upgradeSavedCode(copy.code);
    return copy;
  });
}

// Merge saved strategies carried in a share link. Custom code is safe to run
// because it executes in the sandboxed worker. Deduped by content signature so
// reloading the same link doesn't pile up copies.
function importSharedConfigs(arr) {
  if (!Array.isArray(arr)) return;
  const sig = (c) => `${c.type}|${c.name || ''}|${c.code || ''}|${JSON.stringify(c.params || {})}`;
  const existing = new Set(savedConfigs.map(sig));
  for (const c of arr) {
    if (!c || !c.type || existing.has(sig(c))) continue;
    const cfg = {
      id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: c.type,
      // Keep the shared name (it may be a name the author chose); fall back to the
      // plain type label.
      name: uniqueName(c.name || genBaseName(c.type)),
      params: c.params || {},
      color: c.color || nextConfigColor(),
      hidden: !!c.hidden,
      // Transient: shown on the chart this session but NOT written to localStorage.
      // The recipient clicks "Save" on the banner to keep them locally.
      _transient: true,
    };
    if (c.type === 'custom') { cfg.code = c.code || ''; cfg.desc = c.desc || ''; Object.assign(cfg, libraryStampOf(c)); } // safe to run: sandboxed
    if (c.fitFreeze && typeof c.fitFreeze === 'object') cfg.fitFreeze = fitFreezeFromShared(c.fitFreeze);
    savedConfigs.push(cfg);
    existing.add(sig(c));
  }
}

// Which saved strategy (if any) has its panel open right now, as an INDEX into
// `list` — a share link only serialises ACTIVE (non-hidden) strategies, so the
// caller passes that same filtered array, keeping the index a valid reference
// into what's actually in the link. Defaults to the full savedConfigs for any
// other caller that wants the plain "which one is open" answer. Covers custom
// panels (which leave _currentPanelIdx null) and saved base-type panels alike.
function openSavedConfigIndex(list) {
  const id = window._openCustomCfgId || window._editingConfigId;
  if (!id) return -1;
  return (list || savedConfigs).findIndex(c => c.id === id);
}
// Resolve a shared-array entry back to a LOCAL config id after import. Cannot
// match on the dedup signature: importSharedConfigs runs the name through
// uniqueName(), so a name collision renames the copy. Match on the parts that
// survive — type + code + params — and prefer a just-imported (transient) hit
// over an identical strategy the recipient already had.
function resolveSharedConfigId(entry) {
  if (!entry || !entry.type) return null;
  const key = (c) => `${c.type}|${c.code || ''}|${JSON.stringify(c.params || {})}`;
  const want = key(entry);
  const hits = savedConfigs.filter(c => key(c) === want);
  if (!hits.length) return null;
  return (hits.find(c => c._transient) || hits[0]).id;
}

// Convert every currently-transient (share-link) config into a regular saved
// strategy and write to localStorage. Triggered by the "Save" banner button.
function saveSharedStrategies() {
  let changed = false;
  for (const c of savedConfigs) {
    if (c._transient) { delete c._transient; changed = true; }
  }
  if (changed) {
    persistSavedConfigs();
    renderSavedConfigPills();
  }
}

// Green success flash after a save/update. The save bar gets rebuilt by the
// render() above, so we flash the freshly-rendered primary button (briefly
// swapping its label to a checkmark) plus the saved pill in the Parameters
// panel as a second confirmation that it landed there.
function flashSaveSuccess(configId) {
  const btn = document.querySelector('.config-savebar .config-savebar-btn.primary');
  if (btn) {
    const restore = btn.textContent;
    btn.classList.add('flash-success');
    btn.textContent = '✓ Saved';
    setTimeout(() => {
      if (!btn.isConnected) return; // panel rebuilt meanwhile — leave the new button alone
      btn.classList.remove('flash-success');
      btn.textContent = restore;
    }, 1100);
  }
  if (configId) {
    const pill = document.querySelector(`.saved-config-pill[data-config-id="${configId}"]`);
    if (pill) { pill.classList.add('flash-success'); setTimeout(() => pill.classList.remove('flash-success'), 1100); }
  }
}
function deleteConfig(id) {
  savedConfigs = savedConfigs.filter(c => c.id !== id);
  if (window._editingConfigId === id) window._editingConfigId = null;
  // If the deleted strategy's custom editor is open, close the panel.
  if (window._openCustomCfgId === id && typeof closeStrategyPanel === 'function') closeStrategyPanel();
  persistSavedConfigs();
  if (typeof render === 'function') render();
}
// Rename a saved strategy to whatever the user typed (deduped against the others).
function renameConfig(id, name) {
  const cfg = savedConfigs.find(c => c.id === id);
  if (!cfg) return;
  const trimmed = (name || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return;
  const next = uniqueName(trimmed, id);
  if (next === cfg.name) return;
  cfg.name = next;
  persistSavedConfigs();
  if (typeof render === 'function') render();
}
function toggleConfigVisibility(id) {
  const cfg = savedConfigs.find(c => c.id === id);
  if (!cfg) return;
  cfg.hidden = !cfg.hidden;
  persistSavedConfigs();
  // Full re-render so the strategy's main line AND its alternate-runs band
  // (created only while visible) appear/disappear together.
  if (typeof render === 'function') render();
  else renderSavedConfigPills();
}
// Load a saved config into the shared sidebar controls and open its panel for
// editing. The base/live strategy of the same type now reflects these numbers
// (shared-sidebar model) — the config's own frozen line still shows the
// last-saved version until the user hits Update.
function openConfigForEdit(id) {
  const cfg = savedConfigs.find(c => c.id === id);
  if (!cfg) return;
  window._pendingConfigName = null;
  // Custom strategies have their own panel (code editor + generated controls).
  if (cfg.type === 'custom') {
    window._editingConfigId = id;
    if (typeof openCustomPanel === 'function') openCustomPanel(id);
    return;
  }
  applyParams(cfg.type, cfg.params);
  if (typeof refresh9sigDisplayLabels === 'function') refresh9sigDisplayLabels();
  if (typeof update9sigCashSpans === 'function') update9sigCashSpans();
  if (typeof updateSmaCashRateVisibility === 'function') updateSmaCashRateVisibility();
  if (typeof syncBgSmaWindowLabel === "function") syncBgSmaWindowLabel();
  if (typeof updateDeployAvailability === 'function') updateDeployAvailability();
  if (typeof saveSliders === 'function') saveSliders();
  window._editingConfigId = id;
  if (typeof render === 'function') render();
  if (typeof window.refreshPreviewTriggers === 'function') window.refreshPreviewTriggers();
  if (typeof openPanelByKey === 'function') openPanelByKey(cfg.type);
  // openStrategyPanel sets the title to the base strategy label — override it
  // with the saved strategy's own (auto-derived) name.
  setPanelTitle(cfg.name);
}

// --- editable panel title (= strategy name) ----------------------------
// The name is free-form: whatever the user types becomes the strategy's name.
// It never changes on its own when parameters are tweaked.
function setPanelTitle(text) {
  const el = document.getElementById('strategy-panel-title');
  if (el && el.textContent !== text) el.textContent = text;
}
function commitPanelTitle(text) {
  const name = (text || '').replace(/\s+/g, ' ').trim();
  if (window._editingConfigId) {
    const cfg = savedConfigs.find(c => c.id === window._editingConfigId);
    if (cfg) {
      if (name) { renameConfig(cfg.id, name); setPanelTitle(cfg.name); }
      else setPanelTitle(cfg.name); // empty → revert to existing name
    }
  } else {
    // Editing a base strategy that isn't saved yet — remember the typed name so
    // the next "Save as strategy" uses it.
    window._pendingConfigName = name || null;
  }
}
(function wirePanelTitle() {
  const el = document.getElementById('strategy-panel-title');
  if (!el) return;
  let focusValue = '';
  el.addEventListener('focus', () => { focusValue = el.textContent; });
  el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); el.textContent = focusValue; el.blur(); }
  });
  el.addEventListener('blur', () => commitPanelTitle(el.textContent));
})();

// --- the panel's star, beside the name ---------------------------------
// The strategy being edited gets its library entry's star when it was taken from the library: the same button as the
// entry's library card, so starring it here also fills the star on the card. The sidebar rows have none (the user,
// 2026-11-29, of the stars there: "remove from here").
// js/chart.js openStrategyPanel / openCustomPanel call it once the edited strategy is set.
function syncPanelStar() {
  const slot = document.getElementById('strategy-panel-star');
  const cfg = window._editingConfigId ? savedConfigs.find(c => c.id === window._editingConfigId) : null;
  slot.innerHTML = cfg && starableLibraryN(cfg.libraryN) ? starButtonHtml(+cfg.libraryN, 'strategy-panel-star') : '';
}
(function wirePanelStar() {
  const slot = document.getElementById('strategy-panel-star');
  if (!slot) return;   // the widget page has no panel
  slot.addEventListener('click', (e) => {
    const star = e.target.closest('[data-star-n]');
    if (star) slToggleStar(+star.getAttribute('data-star-n'));
  });
})();

// --- in-sidebar save bar (rendered by renderStrategyPanelBody) ---------
function buildPanelSaveBarHtml(type) {
  if (!CONFIG_PARAM_IDS[type]) return '';
  // Editing a SAVED strategy auto-saves live (see syncEditingConfig) and can't be
  // forked — so it shows no save button. Only the main/base strategy offers
  // "Save as strategy", which spins off a new saved strategy. "Reset to
  // default" sits in the Settings header (buildNativeSettingsHeaderHtml).
  if (savedConfigInPanel(type)) return '';
  return `
    <div class="config-savebar">
      <button type="button" class="config-savebar-btn primary" data-sc-savenew="${type}" title="Save settings as a new strategy">Save as strategy</button>
    </div>`;
}
// A built-in panel's Settings header, above its controls (js/chart.js
// renderStrategyPanelBody), as code strategies have one: Fit where the panel
// can be searched (FIT_PANELS), then "Reset to default", greyed out while
// every setting it would change is at its default (a frozen one is left alone) or a fit is running; the last fit's result under it.
function buildNativeSettingsHeaderHtml(type) {
  if (!CONFIG_PARAM_IDS[type]) return '';
  const key = 'panel:' + type;
  const atDefaults = paramsEqual(captureParams(type), panelResetParams(type), type);
  const note = buildFitNoteFor(key);
  return `<div class="strategy-panel-section-label settings-head"><span>Settings</span><span class="settings-actions">`
    + `${FIT_PANELS[type] ? buildFitButtonHtml(key) : ''}`
    + `<button type="button" class="settings-reset-btn" data-sc-reset="${type}"${atDefaults ? ' disabled' : ''}>Reset to default</button>`
    + `</span></div>${note}`;
}
// A setting changed by hand shows in the panel's note as it is now; the note goes only once every setting is back at its default.
document.addEventListener('change', (e) => {
  for (const type of Object.keys(FIT_PANELS)) if ((CONFIG_PARAM_IDS[type] || []).includes(e.target.id)) dropSpentFitNote('panel:' + type);
}, true);

// --- Parameters-panel pill list ----------------------------------------
// The colour of a card's day event, by the trade's kind: the log tables' own classes for a buy
// and a sale; a switch and a rebalance keep the card's accent.
const SC_EVENT_CLASS = { buy: 'action-buy', sell: 'action-sell' };
// A card's trade in words (dayEventWords), on one line: a card too narrow for the words cuts them with "…" (the
// user, 2026-11-26: "Make sure its one line").
function dayEventHtml(event) {
  return `<span class="sc-event-text">${_escHtml(dayEventWords(event))}</span>`;
}
// What a strategy does at the latest close, as one line: its trade there (js/signal-chart.js dayEventOf), where the
// money goes in the trade's colour, and no more (why, and whether the price is final, are in the card's ⓘ); on a day
// without a trade the fund it holds, paler (heldAtEnd; the user, 2026-11-26: "it should say Currently TQQQ"). The
// sidebar rows (buildConfigPillHtml) and the library cards (js/strategy-library.js buildStrategyCards) both show it.
// '' with neither.
function holdingLineHtml(event, held) {
  if (event) return `<div class="sc-event"><b class="sc-event-move${SC_EVENT_CLASS[event.kind] ? ' ' + SC_EVENT_CLASS[event.kind] : ''}">${dayEventHtml(event)}</b></div>`;
  return held ? `<div class="sc-holding">Currently ${_escHtml(held)}</div>` : '';
}
// The day's change after a card's trade or fund, as its line's end label has it (configDayChange in js/chart.js): the
// percent, small (the user, 2026-11-27: "Lets also add todays change in percentage under today held funds in small
// fonts as above 2026"). Empty without one. What it is goes in the card's ⓘ (dayChangeTip).
function dayChangeHtml(delta) {
  return delta ? `<span class="sc-day-value ${delta.pct >= 0 ? 'positive' : 'negative'}">${fmtDayChangePct(delta)}</span>` : '';
}
// Since which close: "change since the 24 Nov close", or outside the session "after hours change since the 25 Nov close"
// (the latest real close: a provisional row at those prints is not one, latestRealRow).
function dayChangeTip(delta) {
  const close = (date) => _miniCloseName(Date.parse(date), false);
  return delta.session ? `${EXTENDED_SESSION_NAMES[delta.session]} change since ${close(latestRealRow().date)}`
    : `change since ${close(daily[daily.length - 2].date)}`;
}
const cardDayChangeHtml = (cfgId) => `<span class="sc-day" data-day-change-for="${cfgId}">${dayChangeHtml(configDayChange(cfgId))}</span>`;
// The card's one ⓘ (the user, 2026-11-27: "just have a single info icon and list everything in here"): each figure the
// card shows, as it shows it, then what it is, in the card's order, and on a day it trades the trade's reason and
// whether its price is final. The same conditions as the card's own figures (buildConfigPillHtml).
function cardTipText(cfgId) {
  const m = (window._configMetrics || {})[cfgId] || {}, lines = [];
  const sentence = (text) => (/[.!?]$/.test(text) ? text : text + '.');
  if (Number.isFinite(m.cagr)) {
    if (Number.isFinite(m.cagrYear)) lines.push(`${fmtWholePct(m.cagrYear)}: ${yearCagrTip()}`);
    if (Number.isFinite(m.maxDD)) {
      const range = fmtDDRange(m.ddPeak, m.ddTrough);
      lines.push(`${fmtCardDD(m.maxDD)}: max drawdown${range ? ', ' + range.replace('–', ' to ') : ''}`);
      if (m.ddYear) lines.push(`${fmtCardDD(m.ddYear.pct)}: ${yearDDTip(m.ddYear)}`);
    }
  }
  if (m.event) lines.push(`${dayEventWords(m.event)}.${m.event.why ? ' ' + sentence(m.event.why) : ''}`, dayEventClose(m.event));
  const delta = m.event || m.held ? configDayChange(cfgId) : null;
  if (delta) lines.push(`${fmtDayChangePct(delta)}: ${dayChangeTip(delta)}`);
  return lines.join('\n');
}
// The cards' day changes, and the ⓘ that lists them, redrawn where they moved (js/chart.js's endLabelPlugin, after each
// chart update: a yesterday run or a newer extended-hours print repaints only the chart).
function refreshCardDayChanges() {
  for (const el of document.querySelectorAll('.saved-config-pill .sc-day[data-day-change-for]')) {
    const html = dayChangeHtml(configDayChange(el.dataset.dayChangeFor));
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  for (const icon of document.querySelectorAll('.saved-config-pill [data-card-tip-for]')) {
    const tip = cardTipText(icon.dataset.cardTipFor);
    if (icon.getAttribute('data-tip') !== tip) icon.setAttribute('data-tip', tip);
  }
}
function buildConfigPillHtml(cfg) {
  const m = (window._configMetrics || {})[cfg.id] || {};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hidden = !!cfg.hidden;
  // One ⓘ for the card, after its last number (cardTipText); after the trade or fund when the card has no numbers.
  const tip = cardTipText(cfg.id);
  const icon = tip ? `<span class="info-icon sc-info" tabindex="0" data-card-tip-for="${cfg.id}" data-tip="${esc(tip)}">ⓘ</span>` : '';
  // The numbers on one line: CAGR and DD, each with its year so far beside it.
  let metrics = '';
  if (Number.isFinite(m.cagr)) {
    const cagrSign = m.cagr >= 0 ? '+' : '';
    const cagrCls = m.cagr >= 0 ? 'positive' : 'negative';
    const ddStr = Number.isFinite(m.maxDD) ? fmtCardDD(m.maxDD) : '';
    const ddRange = (typeof fmtDDRange === 'function') ? fmtDDRange(m.ddPeak, m.ddTrough) : '';
    metrics = `
      <div class="sc-metrics">
        <span class="sc-metric"><span class="sc-metric-label">CAGR</span> <span class="sc-metric-value ${cagrCls}">${fmtWholePct(m.cagr)}</span>${Number.isFinite(m.cagrYear) ? yearCagrHtml(m.cagrYear, null) : ''}${ddStr ? '' : icon}</span>
        ${ddStr ? `<span class="sc-metric"><span class="sc-metric-label">DD</span> <span class="sc-metric-value negative">${ddStr}</span>${m.ddYear ? yearDDHtml(m.ddYear, null) : ''}${icon}</span>` : ''}
      </div>`;
  }
  // The day's trade, or on a day without one the fund held now.
  const eventHtml = holdingLineHtml(m.event, m.held);
  // The day's change right after it.
  const nowHtml = eventHtml ? `<div class="sc-now">${eventHtml}${cardDayChangeHtml(cfg.id)}${metrics ? '' : icon}</div>` : '';
  const eyeSvg = hidden
    ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'
    : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>';
  return `
    <div class="saved-config-pill${hidden ? ' is-hidden' : ''}" data-config-id="${cfg.id}" draggable="true" title="Click to show / hide on chart">
      <div class="sc-top">
        <span class="sc-handle-col">
          <button type="button" class="sc-eye" aria-label="Toggle visibility" title="Show / hide on chart">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${eyeSvg}</svg>
          </button>
          <span class="sc-drag" aria-label="Drag to reorder" title="Drag to reorder">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>
          </span>
        </span>
        <span class="sc-dot" style="background:${cfg.color}"></span>
        <span class="sc-name">${esc(cfg.name)}</span>
      </div>
      ${metrics}
      <div class="sc-foot">
        ${nowHtml}
        <div class="sc-actions">
          <button type="button" class="sc-edit" title="Edit in sidebar" aria-label="Edit">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button type="button" class="sc-delete" title="Delete strategy" aria-label="Delete">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    </div>`;
}
function renderSavedConfigPills() {
  const host = document.getElementById('saved-configs');
  if (!host) return;
  if (!savedConfigs.length) {
    host.innerHTML = '';
    host.hidden = true;
    return;
  }
  host.hidden = false;
  // Shared-link configs aren't auto-saved — they're only kept locally if the
  // user clicks "Save" on this banner. (Without the click they'll disappear
  // when the recipient leaves the page; with it they're written to localStorage
  // like any other saved strategy.)
  const transientN = savedConfigs.reduce((n, c) => n + (c._transient ? 1 : 0), 0);
  const banner = transientN > 0 ? `
    <div class="shared-strategies-banner">
      <span class="ssb-text">${transientN} shared strateg${transientN === 1 ? 'y' : 'ies'} from the link — won't be kept unless you save.</span>
      <button type="button" class="ssb-save" id="save-shared-strategies">Save${transientN > 1 ? ' all' : ''}</button>
    </div>` : '';
  host.innerHTML = `
    ${banner}
    <div class="saved-configs-list">${savedConfigs.map(buildConfigPillHtml).join('')}</div>`;
  setupConfigDragReorder();
}

// Which pill the dragged one should land before, given the cursor's Y. Returns
// the first pill whose vertical midpoint sits below the cursor (null = append).
function _dragAfterPill(list, y) {
  const els = [...list.querySelectorAll('.saved-config-pill:not(.dragging)')];
  let closest = null, closestOffset = -Infinity;
  for (const el of els) {
    const box = el.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closestOffset) { closestOffset = offset; closest = el; }
  }
  return closest;
}

// Commit a new saved-strategy order (array of config ids) → reorder savedConfigs,
// persist, and redraw the chart (dataset/legend order follows savedConfigs).
function reorderSavedConfigs(idOrder) {
  const byId = new Map(savedConfigs.map(c => [c.id, c]));
  const next = [];
  for (const id of idOrder) { const c = byId.get(id); if (c) { next.push(c); byId.delete(id); } }
  for (const c of savedConfigs) if (byId.has(c.id)) next.push(c); // safety: keep any stragglers
  const changed = next.length !== savedConfigs.length || next.some((c, i) => c !== savedConfigs[i]);
  if (!changed) return;
  savedConfigs = next;
  persistSavedConfigs();
  if (typeof render === 'function') render();
  renderSavedConfigPills();
}

// Drag-to-reorder for the saved-strategy list. Wired once on the stable host
// (delegation survives innerHTML rebuilds). Dragging is gated to the grip handle
// so clicking a pill still toggles its visibility. The dragged pill is moved in
// the DOM live during dragover; the new order is committed on drop.
function setupConfigDragReorder() {
  const host = document.getElementById('saved-configs');
  if (!host || host._dragWired) return;
  host._dragWired = true;
  let fromHandle = false;
  host.addEventListener('mousedown', (e) => { fromHandle = !!(e.target.closest && e.target.closest('.sc-drag')); });
  host.addEventListener('dragstart', (e) => {
    const pill = e.target.closest && e.target.closest('.saved-config-pill');
    if (!pill || !fromHandle) { e.preventDefault(); return; } // only the grip starts a drag
    pill.classList.add('dragging');
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', pill.dataset.configId); } catch (_) {} }
  });
  host.addEventListener('dragover', (e) => {
    const list = host.querySelector('.saved-configs-list');
    const dragging = list && list.querySelector('.saved-config-pill.dragging');
    if (!dragging) return;
    e.preventDefault();
    const after = _dragAfterPill(list, e.clientY);
    if (after == null) { if (list.lastElementChild !== dragging) list.appendChild(dragging); }
    else if (after !== dragging) list.insertBefore(dragging, after);
  });
  host.addEventListener('drop', (e) => { if (host.querySelector('.saved-config-pill.dragging')) e.preventDefault(); });
  host.addEventListener('dragend', () => {
    fromHandle = false;
    const list = host.querySelector('.saved-configs-list');
    if (!list) return;
    const dragging = list.querySelector('.saved-config-pill.dragging');
    if (dragging) dragging.classList.remove('dragging');
    reorderSavedConfigs([...list.querySelectorAll('.saved-config-pill')].map(el => el.dataset.configId));
  });
}

// --- custom strategy sidebar -------------------------------------------
const _escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Normalize a param's choices into [{ value, label }]. Supports an explicit
// options list, a true/false toggle, or a min/max/step range (sampled to ≤24).
function customParamOptions(sp) {
  if (Array.isArray(sp.options) && sp.options.length) {
    return sp.options.map(o => (o && typeof o === 'object')
      ? { value: o.value, label: (o.label != null ? o.label : o.value) }
      : { value: o, label: o });
  }
  if (sp.type === 'bool' || sp.type === 'boolean') {
    return [{ value: true, label: 'Yes' }, { value: false, label: 'No' }];
  }
  if (('min' in sp) || ('max' in sp) || sp.type === 'number') {
    let min = Number(sp.min), max = Number(sp.max), step = Number(sp.step);
    if (!Number.isFinite(min)) min = 0;
    if (!Number.isFinite(max)) max = min + 10;
    if (!Number.isFinite(step) || step <= 0) step = (max - min) / 10 || 1;
    let n = Math.floor((max - min) / step) + 1;
    if (n > 24) { step = (max - min) / 23; n = 24; }
    if (n < 1) n = 1;
    const out = [];
    for (let i = 0; i < n; i++) { const v = +(min + i * step).toFixed(6); out.push({ value: v, label: String(v) }); }
    return out;
  }
  return [{ value: sp.default, label: String(sp.default) }];
}
// How an option reads on the sidebar dropdown and in its popup: its label,
// with the param's `unit` ("%", " days") after each plain number, so a
// percent setting shows "125%" the way the 9sig dropdowns show "40%". An
// option with a label of its own ("Off", "No limit") keeps it as it is.
function customOptionText(sp, o) {
  const plainNumber = String(o.label) === String(o.value) && o.value !== '' && Number.isFinite(Number(o.value));
  return sp.unit != null && plainNumber ? String(o.label) + String(sp.unit) : String(o.label);
}
function customOptionLabel(sp, val) {
  const m = customParamOptions(sp).find(o => String(o.value) === String(val));
  return customOptionText(sp, m || { value: val, label: String(val) });
}
// The dropdown's options, plus the current value in its place when it lies
// between them (Fit can set such a value), so the popup shows it selected.
function customParamOptionsWithCurrent(sp, cur) {
  const opts = customParamOptions(sp);
  const x = Number(cur);
  if (opts.some(o => String(o.value) === String(cur)) || !Number.isFinite(x) || !opts.every(o => typeof o.value === 'number')) return opts;
  const plain = opts.map((o, i) => ({ o, i })).filter(({ o }) => String(o.label) === String(o.value));
  if (!plain.length) return opts;
  const descending = plain.length > 1 && plain[1].o.value < plain[0].o.value;
  const after = plain.find(({ o }) => descending ? o.value < x : o.value > x);
  const at = after ? after.i : plain[plain.length - 1].i + 1;
  return opts.slice(0, at).concat([{ value: x, label: x }], opts.slice(at));
}
// The sentence a param reads as, with {} where its dropdown sits: its `text`,
// or else its label, with a unit in brackets moved after the dropdown
// ("Lookback (trading days)" reads "Lookback {} trading days").
function customParamSentence(sp) {
  if (sp.text != null && String(sp.text).includes('{}')) return String(sp.text);
  const label = String(sp.label || sp.id);
  const m = label.match(/^(.*\S)\s*\(([^()]+)\)\s*$/);
  if (m && /^(%|(trading )?(days|weeks|months|years)\b)/.test(m[2])) return m[1] + ' {}' + (m[2][0] === '%' ? '' : ' ') + m[2];
  return label + ' {}';
}
// A code strategy's explanation (`explain`), rendered from its light markup:
// blocks split by blank lines; "## " starts a heading (the first one titles the
// section), "- " lines make a list, anything else a paragraph; **bold** inline.
// Everything is escaped first, so the text can carry no HTML of its own.
function buildExplainHtml(text) {
  const inline = (s) => _escHtml(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const blocks = String(text).split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  let title = 'How it works';
  if (blocks.length && blocks[0].startsWith('## ')) title = blocks.shift().slice(3).trim();
  const out = [];
  let items = [];
  const flush = () => { if (items.length) { out.push(`<ul class="explain-list">${items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>`); items = []; } };
  for (const b of blocks) {
    const lines = b.split('\n');
    if (lines.every(l => l.trim().startsWith('- '))) { items.push(...lines.map(l => l.trim().slice(2))); continue; }
    flush();
    out.push(b.startsWith('## ') ? `<div class="explain-heading">${inline(b.slice(3).trim())}</div>` : `<div class="explain-text">${inline(b)}</div>`);
  }
  flush();
  return `<div class="strategy-rules-wrap" style="margin-top:24px"><div class="strategy-panel-section-label">${inline(title)}</div><div class="strategy-rules">${out.join('')}</div></div>`;
}
// A setting with when: { otherId: value or [values] } shows only while those
// settings hold one of the values (the user, 2026-11-04: the SMA panel's cash
// interest shows only when the money sits in cash).
function customParamShown(cfg, schema, sp) {
  if (!sp.when) return true;
  return Object.entries(sp.when).every(([id, want]) => {
    const other = schema.find(s => s && s.id === id);
    return !!other && [].concat(want).map(String).includes(String(customParamValue(cfg, other)));
  });
}
// The sections of a strategy's settings that are switched off, which read dimmed (the user,
// 2026-11-23: "dim out the section if it's no longer active like defence in this case"): a section
// turned off by its switch (withSectionSwitches), or one that shows at least one setting, every one of
// them on the value that switches it off (fitOffValue).
function customOffSections(cfg, schema) {
  const sections = schema.reduce((list, sp) => {
    if (sp && sp.id == null && sp.section) list.push({ section: sp, settings: [], turnedOff: false });
    else if (sp && sp.control === 'switch' && list.length) list[list.length - 1].turnedOff = customParamValue(cfg, sp) === false;
    else if (sp && sp.id != null && list.length && customParamShown(cfg, schema, sp)) list[list.length - 1].settings.push(sp);
    return list;
  }, []);
  const isOff = (sp) => { const value = fitOffValue(sp); return value !== undefined && String(fitStored(customParamValue(cfg, sp))) === String(value); };
  return new Set(sections.filter(s => s.turnedOff || (s.settings.length && s.settings.every(isOff)) || customSectionHidden(cfg, schema, s.section)).map(s => s.section));
}
// A section hidden by its eye (an action { toggle: id }): that setting is true. It stays on screen, dimmed.
function customSectionHidden(cfg, schema, section) {
  return (section.actions || []).some(act => act.toggle && customParamValue(cfg, schema.find(s => s && s.id === act.toggle) || { id: act.toggle, default: false }) === true);
}
// The buttons a code strategy's settings can carry besides its dropdowns (the user, 2026-12-04, of #145's market
// states: "If / Else if / Otherwise", a state added with "+ state", a condition with "+ and", each with an eye and a ×):
//   { button: "+ state", title, set, when, newLine }   a button among the settings, shown while its `when` holds;
//   a section's actions: [{ icon: "eye", toggle: id, title: [shown, hidden] }, { label: "×", title, set }]
//                                                      buttons at the end of the section's name.
// `set` gives settings new values: a value, "@otherId" for that setting's value as it is now (read before any is
// written, so states can move up a slot), or null for the default. `shift: { slots, fields }` is such a `set` for a
// list of slots (setting ids are a slot followed by a field): each slot takes the next one's values and the last
// goes back to its defaults, so × takes one out of the middle. `toggle` flips a true/false setting (the eye).
// `ph` names the button for the analytics.
function customShiftSet({ slots, fields }) {
  const set = {};
  slots.forEach((slot, i) => fields.forEach((field) => { set[slot + field] = i + 1 < slots.length ? '@' + slots[i + 1] + field : null; }));
  return set;
}
function customActionButtonHtml(cfg, schema, act, index, k) {
  const at = `data-cp-cfg="${_escHtml(cfg.id)}" data-cp-act="${index}"${k == null ? '' : ` data-cp-act-k="${k}"`}${act.ph ? ` data-ph-capture-attribute-action="${_escHtml(act.ph)}"` : ''}`;
  if (act.icon === 'eye') {
    const hidden = customParamValue(cfg, schema.find(s => s && s.id === act.toggle) || { id: act.toggle, default: false }) === true;
    const title = [].concat(act.title || ['Hide', 'Show'])[hidden ? 1 : 0];
    return `<button type="button" class="cp-act cp-eye" ${at} aria-pressed="${hidden}" aria-label="${_escHtml(title)}" title="${_escHtml(title)}"><span class="cp-eye-icon" aria-hidden="true"></span></button>`;
  }
  const label = act.button || act.label;
  return `<button type="button" class="cp-act${act.button ? ' cp-act-add' : ''}" ${at}${act.title ? ` title="${_escHtml(act.title)}" aria-label="${_escHtml(act.title)}"` : ''}>${_escHtml(label)}</button>`;
}
function applyCustomAction(cfg, schema, act) {
  const params = cfg.params = cfg.params || {};
  const specOf = (id) => schema.find(s => s && s.id === id);
  if (act.toggle) {
    const sp = specOf(act.toggle);
    if (!sp) throw new Error('Settings button: no setting ' + act.toggle + ' to switch');
    params[act.toggle] = customParamValue(cfg, sp) !== true;
  } else {
    const next = Object.entries(act.shift ? customShiftSet(act.shift) : act.set || {}).map(([id, value]) => {
      const target = specOf(id), from = typeof value === 'string' && value.startsWith('@') ? specOf(value.slice(1)) : null;
      if (!target || (typeof value === 'string' && value.startsWith('@') && !from)) throw new Error('Settings button: no setting ' + (target ? value.slice(1) : id));
      const v = from ? customParamValue(cfg, from) : value;
      return [id, v === null || String(v) === String(coerceCustomVal(target, target.default)) ? null : v];
    });
    for (const [id, v] of next) { if (v === null) delete params[id]; else params[id] = typeof v === 'boolean' ? v : String(v); }
  }
  dropSpentFitNote(cfg.id);
  persistSavedConfigs();
  if (typeof render === 'function') render();
}
// Each param reads as a sentence with its bar-preview dropdown inline, like
// the 9sig panel, and a section's sentences run on as one paragraph; the popup runs the strategy once per option (in the
// sandbox) and shows each option's final value as a proportional bar.
// A setting's dropdown, its value as it stands: the bar-preview popup opens from it (openCustomParamPopup).
function customParamDropdownHtml(cfg, sp) {
  return `<button type="button" class="pdrop-trigger inline-select cp-trigger" data-cp-cfg="${_escHtml(cfg.id)}" data-cp-id="${_escHtml(sp.id)}" aria-label="${_escHtml(sp.label || sp.id)}">`
    + `<span class="pdrop-trigger-label">${_escHtml(customOptionLabel(sp, customParamValue(cfg, sp)))}</span><span class="pdrop-caret">▾</span></button>`;
}
// A section's title is written only with something under it (the user, 2026-12-28, of a combined strategy whose
// "Execution & costs" sections showed no setting, their one setting left being for a fund other than cash: "having
// section title, but nothing under it"). rows: each entry's markup in turn, '' for one not shown; heads: where the
// sections start among them, { at, own } (own: the title carries a control or a note of its own, and stays).
function dropEmptySections(rows, heads) {
  heads.forEach((head, k) => {
    const end = k + 1 < heads.length ? heads[k + 1].at : rows.length;
    if (!head.own && !rows.slice(head.at + 1, end).some(Boolean)) rows[head.at] = '';
  });
  return rows;
}
function buildCustomControlsHtml(cfg, schema) {
  if (!schema || !schema.length) return '';
  const off = customOffSections(cfg, schema), notes = (window._customNotes || {})[cfg.id] || {};
  let section = null;   // the section the settings being written sit under
  const heads = [];     // where each section starts among the rows (dropEmptySections)
  const rows = schema.map((sp, index) => {
    if (!sp) return '';
    // { section: "Label" } entries (no id) group the params under sub-headers
    // so a long settings list reads in blocks instead of one flat scan.
    // An optional `tip` becomes the shared ⓘ hover tooltip at the end of the line.
    // A section with `when` shows only while it holds, as a setting's does (#145's market states: a state's section
    // while that state is on; its settings carry the same `when`). Its `note` names a line of the run's `notes`,
    // shown after its name (a state's closes and trades); `mark` a colour of the main chart's strip (CUSTOM_STRIP_COLORS).
    // `newLine` starts an entry on a line of its own; `control: "none"` keeps a setting off the screen (an eye's).
    const tip = sp.tip != null && String(sp.tip).trim() ? `<span class="info-icon" tabindex="0" data-tip="${_escHtml(String(sp.tip))}">ⓘ</span>` : '';
    const br = sp.newLine ? '<br class="cp-break">' : '';
    if (sp.button) return customParamShown(cfg, schema, sp) ? br + customActionButtonHtml(cfg, schema, sp, index) : '';
    if (sp.id == null) {
      if (!sp.section) return '';
      section = sp;
      const head = { at: index, own: false };
      heads.push(head);
      if (!customParamShown(cfg, schema, sp)) return '';
      const mark = sp.mark != null && typeof CUSTOM_STRIP_COLORS !== 'undefined' ? `<span class="cp-mark" style="background:${CUSTOM_STRIP_COLORS[sp.mark % CUSTOM_STRIP_COLORS.length]}"></span>` : '';
      const note = sp.note && notes[sp.note] ? `<span class="cp-head-note">${_escHtml(notes[sp.note])}</span>` : '';
      // A section's switch (withSectionSwitches) sits right after its name, at full strength while the rest of the
      // section is dimmed: it turns it on again.
      const sw = schema.find(s => s && s.control === 'switch' && s.id === SECTION_SWITCH_PREFIX + sp.section);
      const swHtml = sw ? `<span class="cp-head-switch">${customParamDropdownHtml(cfg, sw)}</span>` : '';
      const acts = (sp.actions || []).map((act, k) => customActionButtonHtml(cfg, schema, act, index, k)).join('');
      const name = `${_escHtml(sp.section)}${tip ? ' ' + tip : ''}`;
      head.own = !!(note || acts || swHtml);
      if (!mark && !note && !acts && !swHtml) return `<div class="custom-param-group${off.has(sp) ? ' off' : ''}">${name}</div>`;
      return `<div class="custom-param-group${off.has(sp) ? ' off' : ''} has-acts"><span class="cp-head-name">${mark}${name}</span>${swHtml}${note}${acts ? `<span class="cp-head-acts">${acts}</span>` : ''}</div>`;
    }
    if (sp.control === 'none' || sp.control === 'switch' || !customParamShown(cfg, schema, sp)) return '';
    // A setting other rules read too (switch: false) stays bright in a section turned off: it is still in use.
    const line = 'custom-param-line' + (off.has(section) && sp.switch !== false ? ' off' : '');
    const sentence = customParamSentence(sp), at = sentence.indexOf('{}');
    const before = sentence.slice(0, at), after = sentence.slice(at + 2);
    const dropdown = customParamDropdownHtml(cfg, sp);
    if (!tip) return `${br}<span class="${line}">${_escHtml(before)}${dropdown}${_escHtml(after)}</span>`;
    // The ⓘ stays on the line of the sentence's last word (or of the dropdown,
    // when only punctuation follows it) instead of wrapping onto a line alone.
    const cut = after.lastIndexOf(' ');
    const tail = (cut >= 0 ? _escHtml(after.slice(cut + 1)) : dropdown + _escHtml(after)) + ' ' + tip;
    return `${br}<span class="${line}">${_escHtml(before)}${cut >= 0 ? dropdown + _escHtml(after.slice(0, cut + 1)) : ''}<span class="cp-tail">${tail}</span></span>`;
  });
  return `<div class="custom-params">${dropEmptySections(rows, heads).join(' ')}</div>`;
}

// ---- bar-preview popup for a custom param ------------------------------
let _cpOpen = null; // { trigger, popup, cfgId, paramId }
window._customPreviewCache = window._customPreviewCache || {}; // key -> final value

function positionCpPopup(popup, trigger) {
  const r = trigger.getBoundingClientRect();
  const pw = Math.max(r.width, 240);
  let left = r.left;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - 8 - pw;
  if (left < 8) left = 8;
  popup.style.left = left + 'px';
  popup.style.minWidth = pw + 'px';
  const below = window.innerHeight - r.bottom - 8;
  if (below < 180 && r.top > below) {
    popup.style.top = ''; popup.style.bottom = (window.innerHeight - r.top + 4) + 'px';
    popup.style.maxHeight = Math.min(340, r.top - 8) + 'px';
  } else {
    popup.style.bottom = ''; popup.style.top = (r.bottom + 4) + 'px';
    popup.style.maxHeight = Math.min(340, below) + 'px';
  }
}
function closeCustomParamPopup() {
  if (!_cpOpen) return;
  _cpOpen.popup.remove();
  _cpOpen.trigger.classList.remove('pdrop-open');
  _cpOpen = null;
  document.removeEventListener('mousedown', _cpDocDown, true);
  document.removeEventListener('keydown', _cpKeyDown, true);
  window.removeEventListener('resize', _cpReposition);
  window.removeEventListener('scroll', _cpReposition, true);
}
function _cpReposition() { if (_cpOpen) positionCpPopup(_cpOpen.popup, _cpOpen.trigger); }
function _cpKeyDown(e) { if (e.key === 'Escape') closeCustomParamPopup(); }
function _cpDocDown(e) {
  if (_cpOpen && !_cpOpen.popup.contains(e.target) && e.target !== _cpOpen.trigger && !_cpOpen.trigger.contains(e.target)) closeCustomParamPopup();
}
// A code strategy's setting set to one of its choices, by hand: kept, shown in the map's note as it is now (the note
// goes once every setting is back at its default), the chart drawn again.
function setCustomParamOption(cfg, sp, o) {
  cfg.params = cfg.params || {};
  cfg.params[sp.id] = (typeof o.value === 'boolean') ? o.value : String(o.value);
  dropSpentFitNote(cfg.id);
  persistSavedConfigs();
  if (typeof render === 'function') render();
}
function openCustomParamPopup(trigger, cfg, sp) {
  if (_cpOpen && _cpOpen.trigger === trigger) { closeCustomParamPopup(); return; }
  closeCustomParamPopup();
  const cur = customParamValue(cfg, sp);
  const opts = customParamOptionsWithCurrent(sp, cur);
  const popup = document.createElement('div');
  popup.className = 'pdrop-popup';
  popup.innerHTML = `<div class="pdrop-head">final value if chosen</div>` + opts.map((o, i) =>
    `<div class="pdrop-row${String(o.value) === String(cur) ? ' selected' : ''}" data-cp-i="${i}">
       <span class="pdrop-rlabel">${_escHtml(customOptionText(sp, o))}</span>
       <span class="pdrop-track"><span class="pdrop-fill"></span></span>
       <span class="pdrop-rval">…</span>
     </div>`).join('');
  document.body.appendChild(popup);
  let maxW = 0; popup.querySelectorAll('.pdrop-rlabel').forEach(el => { maxW = Math.max(maxW, el.offsetWidth); });
  if (maxW > 0) popup.style.setProperty('--pdrop-label-w', Math.ceil(maxW) + 'px');
  positionCpPopup(popup, trigger);
  trigger.classList.add('pdrop-open');
  _cpOpen = { trigger, popup, cfgId: cfg.id, paramId: sp.id };
  popup.addEventListener('click', (e) => {
    const row = e.target.closest('.pdrop-row'); if (!row) return;
    const i = +row.getAttribute('data-cp-i');
    const o = opts[i]; if (!o) return;
    const c = savedConfigs.find(x => x.id === cfg.id);
    if (c) setCustomParamOption(c, sp, o);
    closeCustomParamPopup();
  });
  const sel = popup.querySelector('.pdrop-row.selected');
  if (sel) popup.scrollTop = Math.max(0, sel.offsetTop - (popup.clientHeight - sel.offsetHeight) / 2);
  document.addEventListener('mousedown', _cpDocDown, true);
  document.addEventListener('keydown', _cpKeyDown, true);
  window.addEventListener('resize', _cpReposition);
  window.addEventListener('scroll', _cpReposition, true);
  computeCustomParamBars(cfg, sp, opts, popup);
}
// Run the strategy once per option (in the sandbox) and draw the bars.
function computeCustomParamBars(cfg, sp, opts, popup) {
  const ctx = window._customCtx;
  if (!ctx || !cfg.code) return;
  const globals = computeCustomGlobals(cfg, ctx);
  clearCustomPreviewQueue(); // a previously-open dropdown's pending sweep is dead weight now
  const finals = new Array(opts.length).fill(null);
  // The runs are queued through one worker, so a 40-option sweep trickles in —
  // redraw on every result instead of waiting for the last one.
  const draw = () => { if (_cpOpen && _cpOpen.popup === popup) cpFillBars(popup, finals); };
  opts.forEach((o, i) => {
    const overrides = {}; overrides[sp.id] = (typeof o.value === 'boolean') ? o.value : String(o.value);
    const merged = Object.assign({}, cfg.params || {}, overrides);
    // globals.contributions/entryDate/exitDate (the transaction schedule and
    // its exact-date bounds) previously weren't part of this key — the same
    // staleness bug as customSig() above, just for the per-option bar preview
    // instead of the live line: editing transactions without also moving
    // startIdx/endIdx/initial/monthly/annualRaise left old bars on screen.
    const contribKey = globals.contributions ? JSON.stringify(globals.contributions) : '';
    const key = [cfg.code, JSON.stringify(merged), globals.startIdx, globals.endIdx, globals.initial, globals.monthly, globals.annualRaise,
      globals.entryDate || '', globals.exitDate || '', contribKey, globals.displayGrain || '', globals.exactWindow ? 1 : 0, globals.depositsFromHistory ? 1 : 0, customBlendStamp(cfg.code), customDataStamp(ctx)].join('|');
    const cached = window._customPreviewCache[key];
    if (cached != null) { finals[i] = cached; draw(); return; }
    runCustomPreview(cfg, overrides, globals, (msg) => {
      let fv = 0;
      if (msg && msg.log && msg.log.length) {
        for (let k = msg.log.length - 1; k >= 0; k--) { const v = msg.log[k].value; if (typeof v === 'number' && isFinite(v)) { fv = v; break; } }
      }
      window._customPreviewCache[key] = fv;
      finals[i] = fv;
      draw();
    });
  });
  draw();
}
function cpFillBars(popup, finals) {
  const rows = Array.from(popup.querySelectorAll('.pdrop-row'));
  const maxT = Math.max(0, ...finals.map(f => f || 0));
  // Crown a winner only once every option is back — mid-sweep the leader keeps
  // changing, and a jumping highlight reads as a glitch.
  const complete = finals.every(f => f != null);
  const bestIdx = finals.indexOf(maxT);
  rows.forEach((row, i) => {
    const t = finals[i];
    const pct = (maxT > 0 && t != null) ? Math.max(1.5, (t / maxT) * 100) : 0;
    const fill = row.querySelector('.pdrop-fill'); const val = row.querySelector('.pdrop-rval');
    if (fill) fill.style.width = pct + '%';
    if (val) val.textContent = (t == null) ? '…' : ((typeof fmt === 'function') ? fmt(Math.round(t)) : String(Math.round(t)));
    row.classList.toggle('best', complete && i === bestIdx && maxT > 0);
  });
}

// ---- Fit: search a strategy's settings for the best CAGR or lowest drawdown ----
// The user (2026-11-04): a Fit button in the sidebar, "Best CAGR" and "Lowest
// drawdown", that finds the best settings and sets them. Since 2026-11-25 the
// button opens a window with the choices in the order they are made ("What a
// fit is asked for" below): what to freeze, the goal, the limit the other
// measure has to keep, cliff or plateau, round or any numbers, the fewest or
// any settings, then Run. Settings marked fit: false (trading cost, cash
// interest, how a switch is executed) stay as they are unless the user
// unfreezes them, and any other setting can be frozen ("Fit: frozen settings").
//
// The search runs on the chart's current period and money, like the bar
// previews. Each setting in turn tries every option with the others held and
// keeps the best; passes repeat until one changes nothing. Then each numeric
// setting tries the values between its pick and the options next to it (whole
// numbers for whole-number lists, fifths of the gap otherwise), so the result
// can land between the dropdown's options. The runs go to a pool of sandbox
// workers, one per spare core. The drawdown goal counts only settings over
// its floor: the least CAGR typed in the window, else buy & hold of the fund
// the strategy holds most (the user's pick: the plain lowest drawdown ends in
// cash). It then runs the whole search again with the drawdown held where it
// landed (to FIT_DD_TOL) for the highest CAGR within it (the user,
// 2026-11-05: "highest cagr for lowest drawdown that beats buy hold");
// before that, CAGR broke only exact ties.
const FIT_MAX_PASSES = 4;
const FIT_JOB_TIMEOUT_MS = 15000;
const FIT_BETWEEN_MAX = 20;   // values tried on each side of a pick, between the options
const FIT_DD_TOL = 0.001;     // the second stage's room over the drawdown found: 0.1 of a point, what the note shows
const FIT_LIMIT_RETRIES = 3;  // tries at getting past a rest short of the limit (fitSearch)
const FIT_LIMIT_EASE = 0.05;  // how much each try eases the limit under where the settings stand
// ---- The note the map's Use leaves under Settings ----
// Kept until "Reset to default" (the user, 2026-12-03: "when I click use from map and then leave window, previous
// overrides gets hidden, can you make sure they stay indefinitely, even if I refresh, unless reset to default is
// clicked"). Its first line, the map's numbers at the last Use, is kept with the strategy: a code strategy's
// cfg.fitNote (saved with it, not put in share links), the 9sig or SMA strategy open in its panel likewise. A panel's
// base line keeps it in memory: its settings themselves go back to the defaults on a reload (js/init.js restores only
// the money and the dates), so the note lives as long as they do. The list under it is every setting that differs from
// its default, read as the settings stand: a second Use adds to it, a setting changed by hand shows as it is now, and
// nothing drops out. With every setting back at its default there is nothing left to show, and the note goes with it.
// key: a code strategy's cfg id, or "panel:9sig" / "panel:sma".
const _panelFitNotes = {};
// The saved strategy a key's note is kept on, or null for a panel's base line.
const fitNoteCfg = (key) => (fitIsPanel(key) ? savedConfigInPanel(key.slice(6)) : savedConfigs.find(c => c.id === key)) || null;
function fitNoteText(key) {
  const cfg = fitNoteCfg(key);
  if (cfg) return cfg.fitNote || null;
  return fitIsPanel(key) ? _panelFitNotes[key] || null : null;
}
// text: the map's line to keep, or null to clear the note.
function setFitNoteText(key, text) {
  const cfg = fitNoteCfg(key);
  if (cfg) {
    if (text) cfg.fitNote = text; else delete cfg.fitNote;
    persistSavedConfigs();
  } else if (fitIsPanel(key)) {
    if (text) _panelFitNotes[key] = text; else delete _panelFitNotes[key];
  }
}
// Every setting of a key that differs from its default, as its dropdown reads: [{ label, from, to }].
function fitOverridesOf(key) {
  if (fitIsPanel(key)) {
    const type = key.slice(6), pf = window.previewFit;
    if (!pf) return [];
    const now = captureParams(type), defaults = strategyDefaultParams(type, savedConfigInPanel(type));
    return pf.settings(type).map(s => document.getElementById(s.id))
      .filter(el => el && el.id in defaults && String(now[el.id]) !== String(defaults[el.id]))
      .map(el => ({ label: pf.name(el.id), from: selectOptionText(el, defaults[el.id]), to: selectOptionText(el, now[el.id]) }));
  }
  const cfg = savedConfigs.find(c => c.id === key);
  if (!cfg) return [];
  const schema = getCustomSchema(cfg), defaultOf = sp => coerceCustomVal(sp, sp.default);
  return schema.filter(sp => sp && sp.id != null && String(customParamValue(cfg, sp)) !== String(defaultOf(sp)))
    .map(sp => ({ label: fitLabel(schema, sp), from: customOptionLabel(sp, defaultOf(sp)), to: customOptionLabel(sp, customParamValue(cfg, sp)) }));
}
// After a setting is changed by hand: the note stays unless every setting is back at its default.
function dropSpentFitNote(key) {
  if (fitNoteText(key) && !fitOverridesOf(key).length) setFitNoteText(key, null);
}
// The note under a key's Settings, or '' when there is none.
function buildFitNoteFor(key) {
  const text = fitNoteText(key), changes = text ? fitOverridesOf(key) : [];
  return changes.length ? buildFitNoteHtml({ text, changes }) : '';
}

// ---- Fit: frozen settings ----
// The user (2026-11-23): "I want to be able to select parameters that can be frozen, so inside each
// menu, have a settings arrow ... where I will be able to select non default freeze parameters (I can
// also unfreeze it) and run the fit command based on that". Fit leaves a frozen setting as it is.
// Frozen unless chosen otherwise: the settings marked fit: false (trading cost, cash interest, how a
// switch is executed, and whatever a strategy marks so itself) and every choice of funds. What the user chose is kept as the
// differences from that, { settingId: true (frozen) | false (fitted) }, so a setting a strategy gains
// later takes its own default: on a strategy as cfg.fitFreeze, saved and shared with it; for the 9sig
// and SMA panels under the panel's key in localStorage (LS_FIT_FREEZE_KEY) and in a share link's `fz`.
const LS_FIT_FREEZE_KEY = 'tqqq_fit_freeze_v1';
const fitIsPanel = (key) => key.startsWith('panel:');
let _fitPanelFreeze = null;   // { 'panel:9sig': choices, 'panel:sma': choices }, read once
function fitPanelFreeze() {
  // localStorage can be missing or throw (private mode): the panels' choices then last the session.
  if (!_fitPanelFreeze) { try { _fitPanelFreeze = JSON.parse(localStorage.getItem(LS_FIT_FREEZE_KEY)) || {}; } catch (e) { _fitPanelFreeze = {}; } }
  return _fitPanelFreeze;
}
// The settings Fit can work on for a key (those with more than one choice), each with whether it is
// frozen unless chosen otherwise. A choice of funds is frozen too (fitIsFundChoice), and a rule whose own fund is
// left out (fitRuleOff): the user (2026-12-18) "make sure similar settings are frozen", of a fit whose funds were
// frozen at TQQQ and cash.
function fitSettings(key) {
  if (fitIsPanel(key)) {
    return window.previewFit.settings(key.slice(6))
      .map(s => Object.assign({ el: document.getElementById(s.id) }, s))
      .filter(s => s.el && !s.el.disabled && s.el.options.length > 1)
      .map(s => ({ id: s.id, frozenByDefault: !s.fit || fitIsFundChoice(Array.from(s.el.options, o => o.value)) }));
  }
  const cfg = savedConfigs.find(c => c.id === key), schema = cfg ? getCustomSchema(cfg) : [], out = fitOutFunds(fitChoices());
  return schema.filter(sp => sp && sp.id != null && sp.control !== 'none' && customParamOptions(sp).length > 1)
    .map(sp => ({ id: sp.id, frozenByDefault: sp.fit === false || fitIsFundChoice(customParamOptions(sp).map(o => o.value)) || fitRuleOff(out, sp) !== undefined }));
}
// The strategy as the Freeze list shows it, the way its Settings read: section names ({ heading })
// and sentences ({ parts }), a sentence being its text pieces with a { id, value } where a setting's
// value sits. Every setting is there, also one Settings hides for now (a `when` that does not hold,
// a hidden line of a panel): Fit can change it all the same. A panel's sentences each take a line
// (`block`), as in the panel; a code strategy's run on.
function fitFreezeLines(key) {
  if (fitIsPanel(key)) {
    const selects = window.previewFit.settings(key.slice(6)).map(s => document.getElementById(s.id)).filter(Boolean);
    const lines = new Set(selects.map((el) => {
      const line = el.closest('.adaptive-line');
      if (!line) throw new Error('Fit: ' + el.id + ' is not inside an .adaptive-line, so the Freeze list has no sentence to show it in');
      return line;
    }));
    return Array.from(lines).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .map(line => ({ block: true, parts: fitLineParts(line) }));
  }
  const cfg = savedConfigs.find(c => c.id === key), schema = cfg ? getCustomSchema(cfg) : [];
  // A section's switch (withSectionSwitches) is a value on the section's own line, not a line of its own.
  const slotOf = (sp) => ({ id: sp.id, value: customOptionLabel(sp, customParamValue(cfg, sp)) });
  return schema.filter(sp => sp && ((sp.id != null && sp.control !== 'none' && sp.control !== 'switch') || sp.section)).map((sp) => {
    if (sp.id == null) {
      const sw = schema.find(s => s && s.control === 'switch' && s.id === SECTION_SWITCH_PREFIX + sp.section);
      return { heading: String(sp.section), sp, slot: sw ? slotOf(sw) : null };
    }
    const sentence = customParamSentence(sp), at = sentence.indexOf('{}');
    return { parts: [sentence.slice(0, at), slotOf(sp), sentence.slice(at + 2)], sp };
  });
}
// The pieces of a panel's sentence, read off its markup (an .adaptive-line of index.html): the text
// as it stands, a { id, value } where a select sits; the ⓘ icons and the dropdown buttons are left out.
function fitLineParts(node) {
  return Array.from(node.childNodes).flatMap((child) => {
    if (child.nodeType === Node.TEXT_NODE) return [child.textContent];
    if (child.nodeType !== Node.ELEMENT_NODE || child.matches('.info-icon, button')) return [];
    if (child.matches('select')) {
      const chosen = child.options[child.selectedIndex];   // none while the select holds a value its list lacks (an old link's)
      return [{ id: child.id, value: chosen ? chosen.textContent.trim() : child.value }];
    }
    return fitLineParts(child);
  });
}
function fitFreezeChoices(key) {
  if (fitIsPanel(key)) return fitPanelFreeze()[key] || {};
  const cfg = savedConfigs.find(c => c.id === key);
  return (cfg && cfg.fitFreeze) || {};
}
const fitFrozen = (choices, setting) => (setting.id in choices ? choices[setting.id] === true : setting.frozenByDefault);
// How many settings are frozen or fitted against their default (what Reset would undo), and the
// notice beside "Freeze" that says so; '' for none.
const fitFreezeChanged = (settings, choices) => settings.filter(s => s.id in choices).length;
const fitFreezeNotice = (changed) => (changed ? changed + ' changed' : '');
function setFitFreezeChoices(key, choices) {
  if (fitIsPanel(key)) {
    const all = fitPanelFreeze();
    if (Object.keys(choices).length) all[key] = choices; else delete all[key];
    try { localStorage.setItem(LS_FIT_FREEZE_KEY, JSON.stringify(all)); } catch (e) {}
  } else {
    const cfg = savedConfigs.find(c => c.id === key);
    if (Object.keys(choices).length) cfg.fitFreeze = choices; else delete cfg.fitFreeze;
    persistSavedConfigs();
    // The strategy's open panel reads the frozen settings (its per-parameter figures, "Reset to default").
    if (window._openCustomCfgId === key) renderCustomPanelBody(key);
  }
}
// One setting frozen or fitted: kept only where that differs from its default.
function setFitFrozen(key, setting, frozen) {
  const choices = Object.assign({}, fitFreezeChoices(key));
  if (frozen === setting.frozenByDefault) delete choices[setting.id]; else choices[setting.id] = frozen;
  setFitFreezeChoices(key, choices);
}
// The ids Fit may change for a key: null when the strategy has no setting with a choice, an empty
// set when every one is frozen.
function fitFreeIds(key) {
  const settings = fitSettings(key), choices = fitFreezeChoices(key);
  return settings.length ? new Set(settings.filter(s => !fitFrozen(choices, s)).map(s => s.id)) : null;
}
// The ids frozen for a key now: what a search, the map and "Reset to default" leave as they are.
function fitFrozenIds(key) {
  const choices = fitFreezeChoices(key);
  return new Set(fitSettings(key).filter(s => fitFrozen(choices, s)).map(s => s.id));
}
// A setting's choices as its Freeze dropdown lists them ({ value, text }, the value as text), the
// one set now (a value between the options, which a fit can set, in its place) and its name.
function fitSettingChoices(key, id) {
  if (fitIsPanel(key)) {
    const el = document.getElementById(id);
    return { name: window.previewFit.name(id), now: el.value, options: Array.from(el.options).filter(o => !o.disabled).map(o => ({ value: o.value, text: o.textContent.trim() })) };
  }
  const cfg = savedConfigs.find(c => c.id === key), sp = getCustomSchema(cfg).find(p => p && p.id === id), now = customParamValue(cfg, sp);
  return { name: String(sp.label || sp.id), now: String(now), options: customParamOptionsWithCurrent(sp, now).map(o => ({ value: String(o.value), text: customOptionText(sp, o) })) };
}
// A setting set from a Freeze list's dropdown, the way its own dropdown in Settings sets it: a
// panel's select as a click in its popup sets it (its change handlers keep it, put it in the share
// link and draw the chart), a code strategy's choice as its popup sets it.
function setFitSettingValue(key, id, value) {
  if (fitIsPanel(key)) {
    window.pickPreviewValue(document.getElementById(id), value);
    return;
  }
  const cfg = savedConfigs.find(c => c.id === key), sp = getCustomSchema(cfg).find(p => p && p.id === id);
  const option = customParamOptionsWithCurrent(sp, customParamValue(cfg, sp)).find(o => String(o.value) === value);
  if (!option) throw new Error(`Freeze: ${value} is not a choice of ${id}`);
  setCustomParamOption(cfg, sp, option);
}
// A value in a Freeze list: its tick box (ticked = frozen; boxAttr names the list's own attribute)
// and, for a frozen setting, a plain dropdown of its choices that sets it on the strategy
// (setFitSettingValue). The user (2026-11-26): "I want to be able to choose other option for
// frozen settings ... it could be a simple dropdown, not data driven. The idea is to quickly
// change frozen settings and map to start regenerating if I notice any mistake on my side, I
// don't want to close, change and open again". A free setting's value is the search's to change:
// it stays as `text` (markup) shows it.
function fitFreezeValueHtml(key, setting, frozen, text, boxAttr) {
  const box = `<input type="checkbox" ${boxAttr}="${_escHtml(setting.id)}"${frozen ? ' checked' : ''}>`;
  if (!frozen) return `<label class="fit-freeze-value">${box}${text}</label>`;
  const { name, now, options } = fitSettingChoices(key, setting.id);
  const pick = `<select class="fit-freeze-pick" data-fit-set-id="${_escHtml(setting.id)}" aria-label="${_escHtml(name)}">`
    + options.map(o => `<option value="${_escHtml(o.value)}"${o.value === now ? ' selected' : ''}>${_escHtml(o.text)}</option>`).join('') + `</select>`;
  return `<label class="fit-freeze-value">${box}${pick}</label>`;
}
// A shared strategy's choices: true / false by setting id, nothing else.
const fitFreezeFromShared = (choices) => Object.fromEntries(Object.entries(choices).filter(([, frozen]) => typeof frozen === 'boolean'));
// The panels' choices in a share link: "select-9sig-cost:0,select-sma-window:1" (the setting's id,
// then 1 frozen / 0 fitted). '' when there are none.
function fitFreezeShareParam() {
  return Object.values(fitPanelFreeze()).flatMap(choices => Object.entries(choices).map(([id, frozen]) => id + ':' + (frozen ? 1 : 0))).join(',');
}
// A link's choices replace this page's until it is reloaded without the link; like a link's
// strategies, they are stored only once the reader changes one (setFitFreezeChoices).
function restoreFitFreezeFromShare(text) {
  const panelOf = new Map(Object.keys(FIT_PANELS).flatMap(kind => window.previewFit.settings(kind).map(s => [s.id, 'panel:' + kind])));
  const all = {};
  text.split(',').forEach((part) => {
    const at = part.lastIndexOf(':'), id = part.slice(0, at), mark = part.slice(at + 1), key = panelOf.get(id);
    if (!key || (mark !== '0' && mark !== '1')) return;   // a setting or a mark this version does not know: left out
    (all[key] = all[key] || {})[id] = mark === '1';
  });
  _fitPanelFreeze = all;
}

// Sandbox workers sharing a job queue; run() resolves with the worker's
// message, or null when the run failed, timed out or the pool was closed.
// run(code, globals, rawParams, answer): answer 'values' asks the worker for
// each row's date and value alone (see customWorkerMain). data: the prices the
// workers run on (buildCustomData), as they stood when the search was set up. size: how many it has.
// ask(): the same run with the worker's message whole, a failed run's too ({ error }), for a caller
// that has to say why a run failed; null when it timed out or the pool was closed.
function fitPool(data) {
  const size = Math.max(1, (navigator.hardwareConcurrency || 4) - 1);   // every core but one (was at most 6, 2026-11-26)
  const spawn = () => { const w = newCustomWorker(); w.postMessage({ type: 'data', data }); return w; };
  const slots = Array.from({ length: size }, () => ({ w: spawn(), finish: null }));
  const queue = [];
  let seq = 0, closed = false;
  const pump = () => {
    for (const slot of slots) {
      if (closed || slot.finish || !queue.length) continue;
      const job = queue.shift(), reqId = ++seq;
      const timer = setTimeout(() => { slot.w.terminate(); slot.w = spawn(); slot.finish(null); }, FIT_JOB_TIMEOUT_MS);
      slot.finish = (msg) => { clearTimeout(timer); slot.finish = null; job.resolve(msg); pump(); };
      slot.w.onmessage = (e) => { if (e.data && e.data.reqId === reqId && slot.finish) slot.finish(e.data); };
      slot.w.postMessage({ type: 'run', reqId, code: job.code, globals: job.globals, rawParams: job.rawParams, answer: job.answer });
    }
  };
  const ask = (code, globals, rawParams, answer) => new Promise(resolve => {
    if (closed) { resolve(null); return; }
    queue.push({ code, globals, rawParams, answer, resolve });
    pump();
  });
  return {
    size,
    ask,
    run: (code, globals, rawParams, answer) => ask(code, globals, rawParams, answer).then(msg => (msg && msg.error ? null : msg)),
    close: () => {
      if (closed) return;
      closed = true;
      queue.splice(0).forEach(job => job.resolve(null));
      slots.forEach(s => { s.w.terminate(); if (s.finish) s.finish(null); });
    },
  };
}

// The final value and max drawdown (the panel's own measure) of one run: a 'score' answer's own two
// numbers (measured in the worker the same way), else read off the full answer.
function fitScore(msg) {
  if (msg && 'score' in msg) return msg.score;
  const log = msg && msg.log;
  if (!log || !log.length) return null;
  let final = null;
  for (let k = log.length - 1; k >= 0 && final == null; k--) { const v = log[k].value; if (typeof v === 'number' && isFinite(v)) final = v; }
  if (final == null) return null;
  const dd = msg.holdingsDD || customDailyDrawdown(log) || computeMaxDrawdown(log.map(r => r.value), log.map(r => r.date));
  return { final, dd: dd.pct };
}

// Is a better than b by the rule? rule: { goal, minFinal, maxDd, ddCap }. A failed run is never
// better.
// goal 'cagr': the higher final value wins among results whose drawdown is within maxDd
// (Infinity: any drawdown). One within it beats one past it; past it the smaller drawdown wins,
// so a search that starts past the limit comes down to it.
// goal 'dd': the smaller drawdown wins among results over minFinal, the final value the least
// acceptable CAGR stands for. One over it beats one under it; under it the higher final value
// wins, so a search that starts under it climbs.
// goal 'cagrAt', the drawdown goal's second stage: keeps the drawdown found, up to ddCap, and
// takes the higher final value within it.
// goal 'score', the settings map's search from its best dot (js/settings-map.js): the higher score
// wins (rule.scoreOf, what $1 becomes after the map's years), the higher final value on a tie. It
// has no limit (minFinal -Infinity).
function fitBetter(rule, a, b) {
  if (!a) return false;
  if (!b) return true;
  const more = a.final > b.final * (1 + 1e-9), sameFinal = Math.abs(a.final - b.final) <= b.final * 1e-9;
  const shallower = a.dd < b.dd - 1e-9, sameDd = Math.abs(a.dd - b.dd) <= 1e-9;
  if (rule.goal === 'score') {
    const sa = rule.scoreOf(a), sb = rule.scoreOf(b), higher = sa > sb * (1 + 1e-12), same = !higher && !(sb > sa * (1 + 1e-12));
    return higher || (same && more);
  }
  if (rule.goal === 'cagr') {
    const aIn = a.dd <= rule.maxDd, bIn = b.dd <= rule.maxDd;
    if (aIn !== bIn) return aIn;
    return aIn ? more || (sameFinal && shallower) : shallower || (sameDd && more);
  }
  const aOver = a.final > rule.minFinal, bOver = b.final > rule.minFinal;
  if (aOver !== bOver) return aOver;
  if (!aOver) return more;
  if (rule.goal === 'cagrAt') {
    const aIn = a.dd <= rule.ddCap, bIn = b.dd <= rule.ddCap;
    if (aIn !== bIn) return aIn;
    return aIn ? more || (sameFinal && shallower) : shallower;
  }
  return shallower || (sameDd && more);
}
// Does a result meet the rule's limit: a drawdown within maxDd for 'cagr', a final value over minFinal for 'dd'?
const fitReached = (rule, r) => !!r && (rule.goal === 'cagr' ? r.dd <= rule.maxDd : r.final > rule.minFinal);

// ---- Plateau ----
// The Fit window's "Plateau" (the user, 2026-11-25: "then I am choosing if I want a cliff or
// plateau"). A cliff fit takes each result on its own word, so it can settle on one high bar
// between low ones. A plateau fit judges a value by its neighbours as well: by the lowest final
// value and the deepest drawdown among the value and the setting's values near it, the others
// held. A value's neighbours are the setting's other numeric choices within FIT_PLATEAU_REACH of
// it either way, and the nearest one on each side however far (a list's end has one side). A
// named choice (a fund, Yes/No, Off) has none and stands for itself.
// What a plateau fit goes by, reports and holds to its limit (fitFlatAt) is the worst over every
// setting's neighbours at once, one setting moved at a time. The values between a dropdown's
// options are not tried: they tune to a peak.
const FIT_PLATEAU_REACH = 0.1;
const FIT_PLATEAU_CHECKS = 3;   // values of one setting checked with every setting's neighbours before a round moves on
// The worst of several results, measure by measure; null when there is none.
function fitWorst(results) {
  const ok = results.filter(Boolean);
  return ok.length ? { final: d3.min(ok, r => r.final), dd: d3.max(ok, r => r.dd) } : null;
}
// One setting of a plateau fit: near(v) lists a value's neighbours, scan every value a round measures
// along it (the candidates and their neighbours, which a round fit's candidates leave out).
function fitPlateauSetting(s) {
  const numbered = s.all.map(v => ({ v, x: s.number(v) })).filter(o => o.x != null).sort((a, b) => a.x - b.x);
  const near = (v) => {
    const x = s.number(v);
    if (x == null) return [];
    const reach = FIT_PLATEAU_REACH * Math.abs(x), below = numbered.filter(o => o.x < x), above = numbered.filter(o => o.x > x);
    const side = (others, nearest) => { const within = others.filter(o => Math.abs(o.x - x) <= reach); return within.length ? within : nearest ? [nearest] : []; };
    return side(below, below[below.length - 1]).concat(side(above, above[0])).map(o => o.v);
  };
  const scan = [...new Map(s.values.flatMap(v => [v].concat(near(v))).map(v => [String(v), v])).values()];
  return Object.assign({}, s, { near, scan, between: () => [] });
}
// A set of values with one setting moved to a neighbour of its value ({ s, v }).
const fitMoved = (values, move) => Object.assign({}, values, { [move.s.id]: move.v });
// A set of values as a plateau fit judges it, from its own result and its neighbours' (moves with
// their result r, null for a failed run): the worst of them all. own: its own result. low and
// deep: the neighbour with the lowest final value and the one with the deepest drawdown, the
// setting moved and the value it stands at ({ id, value }; label and to as the note names them),
// or null where the settings' own result is the worst.
function fitFlatOf(own, moves) {
  const met = moves.filter(m => m.r);
  const spot = (m, worse) => (m && worse(m.r) ? { id: m.s.id, value: m.v, label: m.s.label, to: m.s.text(m.v) } : null);
  return Object.assign(fitWorst(moves.map(m => m.r).concat(own)), { own,
    low: spot(d3.least(met, m => m.r.final), r => r.final < own.final), deep: spot(d3.greatest(met, m => m.r.dd), r => r.dd > own.dd) });
}
// The same with the runs made: null when the set's own run failed.
async function fitFlatAt(space, values, measure) {
  const own = await measure(Object.assign({}, values));
  if (!own) return null;
  const moves = space.flatMap(s => s.near(values[s.id]).map(v => ({ s, v })));
  const results = await Promise.all(moves.map(m => measure(fitMoved(values, m))));
  return fitFlatOf(own, moves.map((m, i) => Object.assign(m, { r: results[i] })));
}
// A set of values as the fit judges it: on a plateau with its neighbours, else by its own run.
const fitJudge = (quest, space, values) => quest.rule.plateau ? fitFlatAt(space, values, quest.measure) : quest.measure(Object.assign({}, values));

// A value as the dropdown stores it (strings, booleans as they are).
const fitStored = (v) => typeof v === 'boolean' ? v : String(v);
const fitDecimals = (v) => (String(v).split('.')[1] || '').length;

// Values between a numeric pick and the plain options on either side of it.
function fitBetween(sp, picked) {
  const opts = customParamOptions(sp);
  if (!opts.every(o => typeof o.value === 'number')) return [];
  const plain = opts.filter(o => String(o.label) === String(o.value)).map(o => o.value).sort((a, b) => a - b);
  const x = Number(picked), k = plain.indexOf(x);
  if (k < 0) return [];
  const whole = plain.every(v => Number.isInteger(v)), out = new Set();
  for (const nb of [plain[k - 1], plain[k + 1]]) {
    if (nb == null) continue;
    const gap = nb - x;
    if (whole) {
      const n = Math.min(Math.abs(gap) - 1, FIT_BETWEEN_MAX);
      for (let i = 1; i <= n; i++) out.add(Math.round(x + gap * i / (n + 1)));
    } else {
      const d = Math.max(fitDecimals(x), fitDecimals(nb)) + 1;
      for (let i = 1; i < 5; i++) out.add(+(x + gap * i / 5).toFixed(d));
    }
  }
  out.delete(x);
  return [...out].map(fitStored);
}

// ---- Fit: funds left out ----
// The user (2026-12-11), of a map whose best set held SQQQ while TQQQ led: "Can we have the possibility to mark what
// funds we don't want to take part in fit?". A fund left out is taken from the values a search may give a free
// setting, in every setting that lists it. A setting that holds a fund left out, free or frozen, takes its stand-in
// in the search (FIT_STAND_IN; fitBase, fitSwaps): the user (2026-12-18): "no soxl, or soxs, or even sqqq. Where
// soxl is used, use tqqq instead, where sqqq is used, use cash instead". A free setting whose stand-in it cannot
// take starts at the first value it may take; a frozen one keeps its fund. The settings as they are stay on the
// map as its "Now", but a set that holds a fund left out is never a result. The funds are kept with the window's
// choices (fitChoices, `out`), for every map and in a share link, as the years are: a fund is left out because the
// user does not want to hold it, whichever strategy is on the map.
// The funds there are, in the order the lists show them: those with a daily price (DD_ASSET_KEYS, js/metrics.js).
const fitFundList = () => Object.keys(DD_ASSET_KEYS);
// What a fund left out gives way to, the first of its list that the setting has and that is not left out too: the
// like fund at the same leverage (TQQQ for a 3x fund, the other 2x fund for a 2x one), then its own market's plain
// fund (QQQ for a Nasdaq or a chip fund, SPY for an S&P one); cash for a fund that wins when the market falls (SQQQ,
// SOXS, PSQ, QID) and for gold. One stand-in each left a frozen setting on its fund where it could not take that one
// (QLD with SSO left out too; SPXL in a list with no TQQQ): the user (2026-12-22), of a strategy still on QLD with
// QLD left out: "did not I tell you to replace".
const FIT_STAND_IN = { soxl: ['tqqq', 'qqq'], spxl: ['tqqq', 'spy'], qld: ['sso', 'qqq'], sso: ['qld', 'spy'], soxx: ['qqq'], brkb: ['spy'], gld: ['cash'], sqqq: ['cash'], soxs: ['cash'], psq: ['cash'], qid: ['cash'] };
// Is a setting with these values a choice of funds (a fund among them: "SQQQ or cash" too)? Fit freezes one unless
// told otherwise.
const fitIsFundChoice = (values) => values.some(v => fitFundList().includes(String(v)));
// A value's stand-in among a setting's values, with these funds left out: null when the value is no fund left out,
// or none of its stand-ins is among the values and kept.
function fitStandIn(out, values, value) {
  const list = out.has(String(value)) ? FIT_STAND_IN[String(value)] || [] : [];
  for (const to of list) { const found = out.has(to) ? undefined : values.find(v => String(v) === to); if (found !== undefined) return found; }
  return null;
}
// The frozen settings that hold a fund left out, at their stand-ins: { id: value }. settings: { id, values } of each.
const fitSwaps = (out, settings, cur) => Object.fromEntries(settings.map(s => [s.id, fitStandIn(out, s.values, cur[s.id])]).filter(([, to]) => to !== null));
// A rule with a fund of its own (holds on its setting: "Hold SOXL instead of TQQQ while ...: {}") with that fund left
// out: the setting's off value, the rule with its fund's stand-in in its place; undefined for any other setting. A
// free one may take that value alone (fitRuleOnly), a frozen one runs at it, and Fit freezes it unless told otherwise.
const fitRuleOff = (out, sp) => (sp.holds !== undefined && out.has(sp.holds) ? fitOffValue(sp) : undefined);
function fitRuleOnly(out, sp, s) {
  const off = fitRuleOff(out, sp);
  return off === undefined ? s : Object.assign({}, s, { values: [off], left: new Set(s.values.filter(v => String(v) !== String(off)).map(String)) });
}
// The funds the choices leave out, as a set, and a set as the choices keep it (the funds' own order, so two ways
// of ticking the same funds are one text). A name that is no fund is not kept.
const fitOutFunds = (choices) => new Set(String(choices.out || '').split(',').filter(Boolean));
const fitOutText = (funds) => fitFundList().filter(fund => funds.has(fund)).join(',');
// One fund left out or let back in, kept with the choices.
function setFitOutFund(fund, out) {
  const choices = fitChoices(), funds = fitOutFunds(choices);
  if (out) funds.add(fund); else funds.delete(fund);
  keepFitChoices(Object.assign(choices, { out: fitOutText(funds) }));
}
// The funds among the choices of a key's settings, in the funds' own order: those its Leave out list shows.
function fitFundsOf(key) {
  const listed = new Set(fitSettings(key).flatMap(s => fitSettingChoices(key, s.id).options.map(o => o.value)));
  return fitFundList().filter(fund => listed.has(fund));
}
// A free setting as a search takes it with funds left out: its values without them, and `left`, the ones taken
// away. A setting that lists none of them is as it was. One with no value to take keeps the value it has (now).
function fitWithout(out, s, now) {
  const left = s.values.filter(v => out.has(String(v)));
  if (!left.length) return s;
  const values = s.values.filter(v => !out.has(String(v)));
  return values.length ? Object.assign({}, s, { values, left: new Set(left.map(String)) }) : Object.assign({}, s, { values: [now] });
}
// A free setting with a most a fit may give it (fitMax on the setting, as "closes in a row": the user, 2026-12-18,
// "like only buy after x closes it should be less than 10"): its values and the ones between them up to that.
// `over` is the most. A value over it is left out as a fund is (fitLeftOut).
function fitUpTo(max, s) {
  if (max === undefined) return s;
  const fits = (v) => !(Number(v) > max), values = s.values.filter(fits);
  if (!values.length) throw new Error(`Fit: ${s.id} has no value up to ${max}`);
  return Object.assign({}, s, { values, between: v => s.between(v).filter(fits), over: max });
}
// Does a setting hold a fund left out, or a value over its most, at this value?
const fitLeftOut = (s, value) => (!!s.left && s.left.has(String(value))) || (s.over !== undefined && Number(value) > s.over);
// Where a search starts, and where a setting that does not show rests: the settings as they stand (cur), a free
// one that holds a fund left out at its stand-in, else at the first value it may take, one over its most at the
// most it may take, and the frozen ones that hold a fund left out at their stand-ins (swaps, fitSwaps). With no
// fund left out and no most it is cur.
const fitBase = (cur, space, out, swaps) => Object.assign({}, cur, swaps, Object.fromEntries(space.filter(s => fitLeftOut(s, cur[s.id]))
  .map(s => [s.id, s.over !== undefined && Number(cur[s.id]) > s.over ? s.values.reduce((a, v) => (Number(v) > Number(a) ? v : a)) : fitStandIn(out, s.values, cur[s.id]) ?? s.values[0]])));
// What a job's runs, climbs and end are kept under besides its settings: the values left out and the most, by
// setting, and the frozen settings' stand-ins.
const fitOutKey = (space, swaps) => JSON.stringify([space.filter(s => s.left || s.over !== undefined).map(s => [s.id, Array.from(s.left || []), s.over]), swaps]);

// ---- What a fit is asked for ----
// The user (2026-11-25): "Fit is clearly hierarchical, so can we treat it that way, let's make a
// fit a modal, where, I'll have option what to freeze, then ... first I am choosing what I am
// optimizing for, CAGR or drawdown, then ... min acceptable cagr or max acceptable drawdown, then
// ... a cliff or plateau, then ... round numbers or whatever is most optimal, then ... fewest
// settings or optimal settings. And then finally I will click run for fitting." Before that the
// Fit menu listed eight ready combinations (two goals, each plain, on round numbers, for the
// fewest settings, or both).
// A plan is what the window hands the search:
//   goal     'cagr': the highest CAGR. 'dd': the smallest max drawdown, then the highest CAGR at it.
//   limit    what the other measure has to keep, in percent, or null. For 'cagr' the deepest
//            drawdown accepted (null: any). For 'dd' the least CAGR accepted (null: more than
//            buy & hold of the fund the strategy holds most, the user's pick of 2026-11-04).
//   plateau  false ("Cliff"): the best result, however narrow the peak it stands on. true: a
//            value is judged with its neighbours ("Plateau" above).
//   round    only round values ("Round fit" below).
//   fewest   the fewest settings that keep 95% of the best found ("Fewest settings" below).
// The window's choices as they are kept (FIT_CHOICES_KEY): the two limits as typed, one for each
// goal, and the two years ("Fit years" below), '' while one follows the chart.
// v2: the years open on 2010 to 2025 (the user, 2026-11-25: "when fitting let's set default to
// 2010-2025"). Choices kept under v1 held '' for both, which was the default then and reads as
// "the chart's" now, so they are left behind.
// v3: ten funds are left out unless the user lets them in (the user, 2026-12-18: "also set this as
// default, when fitting for all strategies, leave out should be like this exactly"). Choices kept
// under v2 held out '' (none), the default then: they are read without it (fitChoices).
const FIT_CHOICES_KEY = 'tqqq_fit_choices_v3', FIT_CHOICES_V2_KEY = 'tqqq_fit_choices_v2';
// out: the funds left out of every search ("Fit: funds left out" below), as "sqqq,soxs"; '' for none.
// initial, monthly: the money a map runs on, as typed in its head ("Fit money" below).
// fromDay, toDay: an exact day in the place of an end's year ("Fit years" below), '' for none.
// colorBy: what colours a cell of the daily fits (DAILY_COLOR_BY in js/daily-fit.js). yearsOut: the start
// years the daily fits leave out, as "2011,2012" (dailyYearsOut there); '' for none. Neither changes a fit
// nor rides in a link (FIT_SHARED_CHOICES).
const FIT_CHOICES_DEFAULT = { goal: 'cagr', maxDd: '', minCagr: '', shape: 'cliff', numbers: 'optimal', settings: 'optimal', fromYear: '2010', toYear: '2025', out: 'sso,spxl,sqqq,gld,soxl,soxx,soxs,psq,qid,brkb', initial: '10000', monthly: '0', fromDay: '', toDay: '', colorBy: 'performance', yearsOut: '' };
// The window's choices as sentences, a dropdown where each choice sits ({}), the way a strategy's
// settings read. The user (2026-11-25): "let's use similar wording as we do in strategies and
// similar dropdowns. This will say, fit the current strategy between 2010-2025 period (both
// dropdowns), optimize for highest cagr, max drawdown of , lowest drawdown and minimum cagr of.
// Shape (does not matter, or it's plateu), numbers should be optimal/rounded, parameters used
// should be optimal/fewest possible".
// The limit that goes with each goal follows the goal in its sentence: which of the choices holds
// it, its words, its name (for a screen reader) and what an empty box means.
const FIT_LIMITS = {
  cagr: { id: 'maxDd', name: 'Max drawdown', text: ' with a max drawdown of {}', empty: 'any',
    tip: ['Skips settings with a deeper max drawdown than this.', 'Empty: any drawdown.'].join('\n') },
  dd: { id: 'minCagr', name: 'Min CAGR', text: ' with a minimum CAGR of {}', empty: 'buy & hold',
    tip: ['Skips settings that make less than this a year.', 'Empty: they must beat buy & hold of the fund the strategy holds most.'].join('\n') },
};
// The sentences with one choice of two, in the order they are made; the goal's ends with its limit.
const FIT_ROWS = [
  { id: 'goal', name: 'Optimize', text: 'Optimize for {}', options: [['cagr', 'the highest CAGR'], ['dd', 'the lowest drawdown']],
    tip: ['The highest CAGR: the settings that make the most a year.', 'The lowest drawdown: the smallest max drawdown, then the highest CAGR at that drawdown.', "Both use the map's years and money."].join('\n') },
  { id: 'shape', name: 'Shape', text: 'The shape {}.', options: [['cliff', 'does not matter'], ['plateau', 'must be a plateau']],
    tip: ['Does not matter: the best result, even if a small change ruins it (a cliff).', `A plateau: the best result that still holds with any one setting ${FIT_PLATEAU_REACH * 100}% off.`, 'The limit must hold then too.'].join('\n') },
  { id: 'numbers', name: 'Numbers', text: 'Numbers should be {}.', options: [['optimal', 'optimal'], ['round', 'rounded']],
    tip: ['Optimal: any value. Where the shape does not matter, also values between a dropdown\'s options.', 'Rounded: only round values. Multiples of 5 from 10 up, whole or half numbers below.'].join('\n') },
  { id: 'settings', name: 'Settings', text: 'Settings used should be {}.', options: [['optimal', 'optimal'], ['fewest', 'the fewest possible']],
    tip: ['Optimal: every setting may be used.', 'The fewest possible: as few settings in use as keep 95% of the best result.', 'That takes about ten times as long.'].join('\n') },
];
// What was typed as a limit: a number over zero, else none.
const fitLimitOf = (text) => { const n = parseFloat(String(text).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
// What was typed as an amount of money: a number of 0 or more ("$10,000" reads as 10000), else none.
const fitAmountOf = (text) => { const typed = String(text).replace(/[$,\s]/g, ''); return /^\d+(\.\d+)?$/.test(typed) ? +typed : null; };
const fitPlanOf = (choices) => ({ goal: choices.goal, limit: fitLimitOf(choices[FIT_LIMITS[choices.goal].id]),
  plateau: choices.shape === 'plateau', round: choices.numbers === 'round', fewest: choices.settings === 'fewest' });
// The choices a share link brought with its map (useSharedFitChoices), for this visit: they stand
// until the reader changes one in the Fit window, and only then is anything kept.
let _fitChoicesShared = null;
// The choices of the last fit, for the window to open on. localStorage can be missing or throw (private mode): the defaults then.
function fitChoices() {
  if (_fitChoicesShared) return Object.assign({}, _fitChoicesShared);
  let kept = null;
  try {
    kept = JSON.parse(localStorage.getItem(FIT_CHOICES_KEY));
    if (!kept) { kept = JSON.parse(localStorage.getItem(FIT_CHOICES_V2_KEY)); if (kept) delete kept.out; }
  } catch (e) {}
  return Object.assign({}, FIT_CHOICES_DEFAULT, kept);
}
function keepFitChoices(choices) {
  _fitChoicesShared = null;
  try { localStorage.setItem(FIT_CHOICES_KEY, JSON.stringify(choices)); } catch (e) {}
}
// The choices as a share link carries them, in this order, and back. A link is typed by anyone:
// a choice of two that is neither of them, a limit that is no number, a year that is no year, a
// day that is no date, funds left out that are not a list of funds and money that is no amount
// each fall back to the default. A link made before a choice was added ends short of it: that
// choice takes its default.
const FIT_SHARED_CHOICES = ['goal', 'maxDd', 'minCagr', 'shape', 'numbers', 'settings', 'fromYear', 'toYear', 'out', 'initial', 'monthly', 'fromDay', 'toDay'];
const fitChoicesShareParam = () => { const choices = fitChoices(); return JSON.stringify(FIT_SHARED_CHOICES.map(id => choices[id])); };
function useSharedFitChoices(text) {
  let values;
  try { values = JSON.parse(text); } catch (e) { throw new Error('The link\'s map choices (mc) are not readable: ' + text); }
  if (!Array.isArray(values)) throw new Error('The link\'s map choices (mc) are not a list: ' + text);
  const allowed = Object.fromEntries(FIT_ROWS.map(row => [row.id, row.options.map(([value]) => value)]));
  const valid = (id, value) => (id in allowed ? allowed[id].includes(value)
    : /Year$/.test(id) ? value === '' || /^\d{4}$/.test(value)
    : /Day$/.test(id) ? value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value)
    : id === 'out' ? fitOutText(fitOutFunds({ out: value })) === value
    : id === 'initial' || id === 'monthly' ? fitAmountOf(value) !== null
    : value === '' || fitLimitOf(value) !== null);
  _fitChoicesShared = Object.assign({}, FIT_CHOICES_DEFAULT, Object.fromEntries(FIT_SHARED_CHOICES.map((id, k) => [id, String(values[k] == null ? '' : values[k])]).filter(([id, value]) => valid(id, value))));
}
// The final value a CAGR stands for on the chart's period and money: cagrOf goes from a final value
// to its CAGR and rises with it, so the value is found by halving, over powers of ten.
const FIT_FINAL_POWERS = [-2, 60];
function fitFinalAtCagr(cagrOf, pct) {
  let [lo, hi] = FIT_FINAL_POWERS;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (cagrOf(Math.pow(10, mid)) < pct) lo = mid; else hi = mid; }
  return Math.pow(10, hi);
}
// The drawdown goal's floor: the final value a result has to end over, and the words the note
// puts it in. The least CAGR typed in the window, else buy & hold of the fund held most
// (hold: { fund, final }).
function fitFloor(plan, cagrOf, hold) {
  if (plan.limit != null) return { final: fitFinalAtCagr(cagrOf, plan.limit), ask: `at ${plan.limit}% a year or more`, short: `make less than ${plan.limit}% a year`, none: `made ${plan.limit}% a year` };
  const bh = `buy & hold ${hold.fund.toUpperCase()} (${cagrOf(hold.final).toFixed(1)}% a year)`;
  return { final: hold.final, ask: `that still beats ${bh}`, short: `don't beat ${bh}`, none: `beat ${bh}` };
}

// ---- Fit years ----
// The user (2026-11-25): "I want to add option to set fit years, start of the year and end of the
// year, if current year is chosen use latest day. By default it should use existing slider, but
// if it's changed option, then make sure changed one stays."
// The window's Years row: a first and a last year. It opens on 2010 to 2025
// (FIT_CHOICES_DEFAULT). An end set to its first choice ('' in the choices) is the chart's own
// Entry or Exit; a picked year stays, kept with the other choices, whatever the chart's period
// does afterwards. A first year starts at the year's
// start (the chart's Entry on its first quarter), a last year ends at the year's end (Exit on its
// last quarter), which for the year not over yet is the latest day. A fit on picked years runs
// as it would with the chart's Entry and Exit moved there: quarter ends, and the map's money ("Fit money" below).
// An exact day (the user, 2026-12-14: "apart from the years, I have the option to set specific
// day, if I want, not by default, but some kind of advanced option or something, like we have for
// slider"): the small calendar button beside each year, the one the chart's Entry and Exit have
// (js/date-picker.js). A picked day stands in the place of that end's year: the first day is the
// close the run starts at, the last day the close it ends at, as the chart's own exact days are.
// Picking a year again (or the foot of the calendar) drops the day.
const FIT_YEAR_ENDS = [
  { id: 'fromYear', name: 'First year', day: 'fromDay', dayName: 'first day' },
  { id: 'toYear', name: 'Last year', day: 'toDay', dayName: 'last day' },
];
// The value of a year dropdown's first choice while an exact day stands in the year's place.
const FIT_DAY_OPTION = 'day';
const fitYearOfQuarter = (idx) => +quarterlyData[idx][0].slice(0, 4);
// The chart's own period as its sliders hold it (render keeps them inside the data and in order).
const fitChartPeriod = () => ({ entryIdx: +document.getElementById('slider-entry').value, exitIdx: +document.getElementById('slider-exit').value });
// The first quarter a period may start in, as for the chart's Entry: later than the data's start
// while a line with a shorter history is shown.
const fitFirstQuarter = () => (typeof effectiveEntryMinQIdx === 'function' ? effectiveEntryMinQIdx() : 0);
// The years to pick from: from the first quarter allowed to the data's last.
const fitYearList = () => d3.range(fitYearOfQuarter(fitFirstQuarter()), fitYearOfQuarter(quarterlyData.length - 1) + 1);
// The first close a period may start at: the one before the first quarter allowed.
const fitFirstClose = () => quarterlyData[Math.max(fitFirstQuarter() - 1, 0)][0];
// The exact day kept for an end, or '' for none. A day the price data does not hold (a link typed
// by hand) counts as none, as the chart takes its own exact days; a first day from before the
// data allowed reads as the first close there is, as a kept first year does.
function fitDayOf(choices, end) {
  const day = choices[end.day];
  if (!day || !dailyDateToIdx.has(day)) return '';
  return end.id === 'fromYear' && day < fitFirstClose() ? fitFirstClose() : day;
}
// One end of the years as a dropdown, in the map's head: its
// first choice the chart's own Entry or Exit, set off from the years by a line. It reads as its
// year alone (the user, 2026-11-25: "just say years, no chart"). A kept first year from before
// the data allowed reads as the first year there is. After it the calendar button for an exact
// day (its picture is the one beside the chart's Entry); with a day picked the dropdown reads as
// that day, ahead of its other choices, and the button is lit. end: one of FIT_YEAR_ENDS.
function fitYearPickHtml(end, choices) {
  const chart = fitChartPeriod(), years = fitYearList(), chartEnd = end.id === 'fromYear' ? chart.entryIdx : chart.exitIdx;
  const day = fitDayOf(choices, end), picked = day ? FIT_DAY_OPTION : choices[end.id] ? String(Math.max(+choices[end.id], years[0])) : '';
  const follows = !day && !choices[end.id], dayTitle = `Pick an exact ${end.dayName}`;
  return `<select class="inline-select fit-year" data-fit-year="${end.id}" aria-label="${end.name}" title="${end.name}${follows ? ': follows the chart, ' + qLabel(quarterlyData[chartEnd][0]) : ''}">`
    + (day ? `<option value="${FIT_DAY_OPTION}" selected>${fmtDayMonthYear(day)}</option><hr>` : '')
    + `<option value=""${picked ? '' : ' selected'}>${fitYearOfQuarter(chartEnd)}</option><hr>`
    + years.map(y => `<option value="${y}"${picked === String(y) ? ' selected' : ''}>${y}</option>`).join('') + `</select>`
    + `<button type="button" class="date-pick-btn fit-day-pick${day ? ' is-active' : ''}" data-fit-day="${end.id}" title="${dayTitle}" aria-label="${dayTitle}">${document.getElementById('entry-date-pick').innerHTML}</button>`;
}
// A year picked in an end's dropdown, as the choices keep it: the year stands and the end's exact
// day goes. The day's own choice (FIT_DAY_OPTION) changes nothing.
function fitChoicesWithYear(choices, endId, value) {
  const end = FIT_YEAR_ENDS.find(e => e.id === endId);
  return value === FIT_DAY_OPTION ? choices : Object.assign({}, choices, { [end.id]: value, [end.day]: '' });
}
// An end's exact day for the calendar (js/date-picker.js's target), for the strategy `key`: it
// opens on the close that end stands on now, offers the trading days on its side of the other
// end from the first close allowed, and keeps the day picked with the choices. Its foot's button
// goes back to the year. changed(): what the window does once the choices are kept.
function fitDayTarget(end, key, changed) {
  const first = end.id === 'fromYear';
  // The two closes the choices stand on now; with both ends on the chart, the chart's own quarters.
  const closes = () => { const period = fitPeriodOf(fitChoices(), key); return fitPeriodDates(period && !period.chart ? period : fitChartPeriod()); };
  const keep = (day) => { keepFitChoices(Object.assign(fitChoices(), { [end.day]: day })); changed(); };
  return {
    id: end.day,
    picked: () => fitDayOf(fitChoices(), end),
    opensOn: () => { const { entryDate, exitDate } = closes(); return first ? entryDate : exitDate; },
    allows: (day) => { const { entryDate, exitDate } = closes(); return first ? day >= fitFirstClose() && day < exitDate : day > entryDate; },
    pick: keep,
    clear: () => keep(''),
    clearText: 'use the year',
  };
}
// The period and the money the choices stand for, for the strategy `key`. Years: { entryIdx,
// exitIdx } as the chart's sliders would hold them (entryIdx: the first quarter that runs), `text`
// naming them for the notes, and `inverted` when they end before they start (a picked year against
// an end that follows the chart). An end with an exact day: `entryDay` / `exitDay` hold it ('' for
// none) and its index is the quarter the day is in, where the chart's slider stands for such a day.
// Both ends on the chart: { chart: true }, the chart's period as it
// is, exact days included. `money`: the map's own (fitMoneyOf), or null for the chart's. null in
// all: the chart's period and the chart's money.
function fitPeriodOf(choices, key) {
  const money = fitMoneyOf(choices, key), [entryDay, exitDay] = FIT_YEAR_ENDS.map(end => fitDayOf(choices, end));
  if (!choices.fromYear && !choices.toYear && !entryDay && !exitDay) return money ? { chart: true, text: null, inverted: false, money } : null;
  const chart = fitChartPeriod(), first = fitFirstQuarter(), quarters = d3.range(first, quarterlyData.length);
  // A first year before the data allowed starts where the data does.
  const entryIdx = entryDay ? quarterIdxForDate(entryDay) : choices.fromYear ? (quarters.find(q => fitYearOfQuarter(q) >= +choices.fromYear) ?? quarters[quarters.length - 1]) : chart.entryIdx;
  const exitIdx = exitDay ? quarterIdxForDate(exitDay) : choices.toYear ? (d3.max(quarters.filter(q => fitYearOfQuarter(q) <= +choices.toYear)) ?? first) : chart.exitIdx;
  const named = (day, year, chartEnd) => (day ? fmtDayMonthYear(day) : year || qLabel(quarterlyData[chartEnd][0]));
  const text = `${named(entryDay, choices.fromYear, chart.entryIdx)} to ${named(exitDay, choices.toYear, chart.exitIdx)}`;
  const { entryDate, exitDate } = fitPeriodDates({ entryIdx, exitIdx, entryDay, exitDay });
  return { entryIdx, exitIdx, entryDay, exitDay, text, inverted: entryDate >= exitDate, money };
}
// The two closes a period runs between, and the quarter index its run starts on (the one before
// its first quarter, as for the chart's Entry): an end's exact day, else its quarter's end.
function fitPeriodDates(period) {
  const simEntryIdx = period.entryIdx > 0 ? period.entryIdx - 1 : period.entryIdx;
  return { simEntryIdx, entryDate: period.entryDay || quarterlyData[simEntryIdx][0], exitDate: period.exitDay || quarterlyData[period.exitIdx][0] };
}
// What the chart measures a CAGR on, for a period (js/chart.js render): the days its main 9sig
// line's log starts and ends on, the years between them, and that run's paid-in total. At the
// quarterly grain those days are the period's own; at a finer one they are that grain's days
// around it. A fit on picked years takes them from the same dates-only run the chart makes, so
// its numbers are the ones the chart shows when its period is moved there.
// days: { entryDate, exitDate } for a period with an exact day (both closes, as the chart hands
// both on once one end is exact), else null. The main line's run then steps on its grain's days
// between the two closes (buildExactRangeQData), as render's does; the run for a finer axis
// (ownSteps) gets the two closes alone and finds its steps itself, as render's does.
const fitChartDates = (money, monthly, annualRaise, simEntryIdx, exitIdx, grain, days, ownSteps) => {
  const steps = days && !ownSteps ? buildExactRangeQData(grain, days.entryDate, days.exitDate) : [];
  return simulate(money.initial, monthly, 0, simEntryIdx, exitIdx, annualRaise, { rebalancePeriod: grain, skipBH: true, schedule: money.contribSchedule,
    ...(days ? { entryDateOverride: days.entryDate, exitDateOverride: days.exitDate } : {}), ...(steps.length >= 2 ? { qData: steps } : {}) });
};
function fitChartSpan(money, monthly, annualRaise, simEntryIdx, exitIdx, days) {
  const grain = window._editingConfigId ? 'quarterly' : document.getElementById('select-9sig-period').value;
  const run = fitChartDates(money, monthly, annualRaise, simEntryIdx, exitIdx, grain, days, false), dates = run.log.map(row => row.date);
  const first = dates[0], last = dates[dates.length - 1];
  return { grain, dates, first, last, totalContributed: run.totalContributed, years: dates.length > 1 ? (new Date(last) - new Date(first)) / (365.25 * 86400000) : 1 };
}
// The chart's context for a strategy's runs (js/chart.js's cfgCtx), moved to a period: what it
// would hold with Entry and Exit on those quarters, or on the exact days picked. Only what a search reads is worked out again:
// the dates, the money for that entry (moneyForEntry), the axis' days, the years and the paid-in
// total behind the CAGR (fitChartSpan), the log's grain, and whether the period reaches the latest day.
// With the map's own money (period.money, "Fit money" below) that money stands in for the chart's.
// On the chart's own period (period.chart) the dates stay as they are and only the money changes.
function fitPeriodCtx(ctx, period) {
  const own = period.money, monthly = own ? own.monthly : ctx.monthly, annualRaise = own ? 0 : ctx.annualRaise;
  if (period.chart) {
    const paidIn = contributionTotal(own.initial, monthly, annualRaise, ctx.labels[0], ctx.labels[ctx.labels.length - 1], monthlyData);
    return { ...ctx, initial: own.initial, monthly, annualRaise, contribSchedule: undefined, totalContributed: paidIn };
  }
  const { simEntryIdx, entryDate, exitDate } = fitPeriodDates(period), exitIdx = period.exitIdx;
  const days = period.entryDay || period.exitDay ? { entryDate, exitDate } : null;
  const money = own ? { initial: own.initial, contribSchedule: undefined } : moneyForEntry(entryDate, sliderToInitial(+document.getElementById('slider-initial').value), ctx.rate);
  const span = fitChartSpan(money, monthly, annualRaise, simEntryIdx, exitIdx, days);
  const displayGrain = chartDisplayPeriod(document.getElementById('select-9sig-period').value, _yearsSpan(entryDate, exitDate));
  // The axis the chart would draw: the main line's own days, or a finer grain's when one is shown.
  const labels = displayGrain === span.grain ? span.dates : fitChartDates(money, monthly, annualRaise, simEntryIdx, exitIdx, displayGrain, days, true).log.map(row => row.date);
  // The chart's own exact days give way to the period's: a picked year is a quarter's end, a picked day both closes.
  const { entryDateOverride, exitDateOverride, ...rest } = ctx;
  const lastDay = daily[daily.length - 1].date, dayBefore = daily[daily.length - 2].date;
  return { ...rest, initial: money.initial, monthly, annualRaise, contribSchedule: money.contribSchedule,
    ...(days ? { entryDateOverride: entryDate, exitDateOverride: exitDate } : {}),
    simEntryIdx, exitIdx, labels, entryDateForSim: entryDate, years: span.years, totalContributed: span.totalContributed,
    displayGrain, isLatestDaySelected: exitDate === lastDay && entryDate < dayBefore };
}
// The CAGR of a final value on a built-in panel's params for a period (window.previewFit.base):
// the chart's own measure for the panels (js/chart.js's _mwCagrOfFinal), on that period's span.
function fitCagrOfBase(base) {
  const days = base.hasExactOverride ? { entryDate: base.entryDateOverride, exitDate: base.exitDateOverride } : null;
  const span = fitChartSpan({ initial: base.initial, contribSchedule: base.schedule }, base.monthly, base.annualRaise, base.simEntryIdx, base.exitIdx, days);
  return f => moneyWeightedCAGR(base.initial, base.monthly, base.annualRaise, span.first, span.last, span.years, f, monthlyData, span.totalContributed, base.schedule);
}

// ---- Fit money ----
// The user (2026-12-12), of the map's head: "can you add entry and monthly contribution here too ,
// set it 10000 default, and 0 monthly", "so i can choose fit params here right away". A map runs
// on its own money, typed in its head beside the years and kept with the other choices: an amount
// at the start and an amount each month, the same every month (the chart's yearly raise takes no
// part). It opens on $10,000 and $0 (FIT_CHOICES_DEFAULT). The chart's money sliders and a loaded
// transaction history take no part in a map.
const FIT_MONEY = [{ id: 'initial', label: 'Initial', name: 'Initial investment' }, { id: 'monthly', label: 'Monthly', name: 'Monthly contribution' }];
// One of the two amounts as a box in the map's head. part: one of FIT_MONEY.
const fitMoneyBoxHtml = (part, choices) => `<label class="fit-money">${part.label} $<input type="text" inputmode="decimal" autocomplete="off" class="fit-money-box"`
  + ` data-fit-money="${part.id}" value="${_escHtml(choices[part.id])}" aria-label="${part.name}" title="${part.name}"${fitAmountOf(choices[part.id]) === null ? ' aria-invalid="true"' : ''}></label>`;
const fitDollars = (amount) => '$' + amount.toLocaleString('en-US');
// The money the choices stand for: { initial, monthly }, `text` naming it for the notes, and `bad`
// when a box holds no amount or both hold 0 (nothing to invest). null while a strategy that brings
// its own money funds the chart (ownMoneyStrategy), or the strategy `key` is one: its deposits are
// the money then, and the head shows no boxes.
function fitMoneyOf(choices, key) {
  const result = (window._customResults || {})[key];
  if (ownMoneyStrategy() || (result && !result.error && result.money === 'own')) return null;
  const initial = fitAmountOf(choices.initial), monthly = fitAmountOf(choices.monthly);
  const bad = initial === null || monthly === null || initial + monthly === 0;
  const text = bad ? null : !monthly ? `${fitDollars(initial)} once` : !initial ? `${fitDollars(monthly)} a month` : `${fitDollars(initial)} and ${fitDollars(monthly)} a month`;
  return { initial, monthly, bad, text };
}

// ---- Round fit ----
// The user (2026-11-21): "add option for fit, but in rounded numbers". A round
// fit runs the same search over round values only, by the rule the library's
// defaults were rounded with (2026-11-04): from 10 up a multiple of 5; under
// 10 a whole number, or a half where the setting's list has decimals; under 1
// only 0 or 0.5. A value is judged by the number it stands for
// (space[].number); a named choice ("Off", a fund, Yes/No) has none and stays
// in the search.
function fitIsRound(x, halves) {
  const a = Math.abs(x);
  if (a >= 10) return a % 5 === 0;
  if (a >= 1) return Number.isInteger(a) || (halves && a % 0.5 === 0);
  return a === 0 || a === 0.5;
}
// The first number in an option's text ("26%", "above 10", "1 quarter"), or null for one that reads as a word.
const fitShownNumber = (text) => { const m = /-?\d+(?:\.\d+)?/.exec(String(text).replace('−', '-')); return m ? +m[0] : null; };
// One setting of a round fit: its round values and named choices, the round
// values between its options, and snap(v), the round value nearest to one that
// is not round. The search starts from the snapped values, so every setting
// ends on a round one. A setting with no round value keeps the value it has.
function fitRoundSetting(s) {
  const halves = s.values.some(v => { const x = s.number(v); return x != null && !Number.isInteger(x); });
  const keeps = (v) => { const x = s.number(v); return x == null || fitIsRound(x, halves); };
  const values = s.values.filter(keeps);
  const numbers = values.filter(v => s.number(v) != null);
  const snap = (v) => (keeps(v) || !numbers.length) ? v : d3.least(numbers, c => Math.abs(s.number(c) - s.number(v)));
  return Object.assign({}, s, { values, between: v => s.between(v).filter(keeps), snap });
}

// The drawdown goal's hurdle: buy & hold of the fund the strategy holds most
// in its current run, with the map's money (the bar previews' B&H finals),
// over the fit's years when they are set (period, fitPeriodOf).
function fitHurdle(cfg, period) {
  const rows = {};
  ((window._customLogs || {})[cfg.id] || []).forEach(r => {
    const h = typeof r.held === 'string' ? r.held.toLowerCase() : '';
    if (h && h !== 'cash') rows[h] = (rows[h] || 0) + 1;
  });
  const fund = Object.keys(rows).sort((a, b) => rows[b] - rows[a])[0];
  const finals = fund && typeof window.previewBhFinals === 'function' ? window.previewBhFinals(period) : null;
  return finals && finals[fund] > 0 ? { fund, final: finals[fund] } : { fund: fund || null, final: null };
}

// One percentage for the whole search (the user: "can we have a clear
// progress"): the rounds share the first 90%, a quarter of it each, and a
// round that changes nothing jumps to 90%; the values between the options
// take the last 10%.
const FIT_ROUNDS_SHARE = 0.9;
function fitPercent(f) {
  const part = f.total ? f.done / f.total : 0;
  const share = f.phase === 'between'
    ? FIT_ROUNDS_SHARE + (1 - FIT_ROUNDS_SHARE) * part
    : FIT_ROUNDS_SHARE * (f.round - 1 + part) / FIT_MAX_PASSES;
  // The drawdown goal's two stages split the percentage in half. A search for the fewest settings is
  // many searches in a row: each has its stretch of the whole (f.base, f.span).
  const stages = f.stages || 1, stage = f.stage || 1;
  // It never goes back: a search that starts its rounds again (a retry short of the limit) holds the percentage it had (f.most).
  f.most = Math.max(f.most || 0, Math.min(99, Math.floor(100 * (f.base + f.span * (stage - 1 + share) / stages))));
  return f.most;
}

// The search, shared by code strategies and the built-in panels. space lists
// the settings it may change: { id, values, between(v) } with each setting's
// candidate values and the values between the options next to a pick (none
// for a built-in <select>, which can only hold its options; none on a
// plateau), and on a plateau near(v) and scan (fitPlateauSetting).
// quest: { rule, measure, cagrOf }: what the fit is after (fitBetter's rule,
// with plateau: true for a plateau fit) and measure(values), which resolves
// to { final, dd } or null. cur holds every setting, is where the search
// starts, and ends on the search's picks. Resolves to the result of those as
// the fit judges it (fitJudge).
async function fitSearch(state, space, cur, quest) {
  const { rule, measure } = quest;
  let stage = rule.goal, ddCap = Infinity, limit = { minFinal: rule.minFinal, maxDd: rule.maxDd };
  const better = (a, b) => fitBetter(Object.assign({}, rule, limit, { goal: stage, ddCap }), a, b);
  let best = await fitJudge(quest, space, cur);
  // One setting's values measured with the others held: each value (as text) with its result.
  const along = async (s, values) => {
    const results = await Promise.all(values.map(v => measure(Object.assign({}, cur, { [s.id]: v }))
      .then(r => { state.done++; return r; })));
    return new Map(values.map((v, i) => [String(v), results[i]]));
  };
  // One setting tries its values with the others held; the best stays.
  const sweep = async (s, values) => {
    const tries = values.filter(v => String(v) !== String(cur[s.id]));
    const got = await along(s, tries);
    if (state.stopped) return false;
    let pick = null;
    tries.forEach((v) => { if (better(got.get(String(v)), pick === null ? best : got.get(String(pick)))) pick = v; });
    if (pick === null) return false;
    cur[s.id] = pick;
    best = got.get(String(pick));
    return true;
  };
  // The same on a plateau. Each value is first judged with its neighbours along this setting
  // alone, which the runs above give for free, and then with the two weakest neighbours of the
  // settings as they stand (best.low, best.deep), run with this value: two runs more. Both are
  // part of what the value comes to with every setting's neighbours counted (fitFlatAt), so that
  // can be no better than they say. The values that beat the settings as they stand on that
  // count are checked in full, best first, up to FIT_PLATEAU_CHECKS of them, and the first that
  // still beats them stays.
  const sweepFlat = async (s) => {
    const got = await along(s, s.scan);
    if (state.stopped) return false;
    const stretch = (v) => got.get(String(v)) ? fitWorst([v].concat(s.near(v)).map(u => got.get(String(u)))) : null;
    const weak = [best && best.low, best && best.deep].filter(spot => spot && spot.id !== s.id);
    const withWeak = async (c) => ({ v: c.v, r: fitWorst((await Promise.all(weak.map(spot => measure(Object.assign({}, cur, { [s.id]: c.v, [spot.id]: spot.value }))))).concat(c.r)) });
    const along1 = s.values.filter(v => String(v) !== String(cur[s.id])).map(v => ({ v, r: stretch(v) })).filter(c => better(c.r, best));
    const hopes = (await Promise.all(along1.map(withWeak))).filter(c => better(c.r, best))
      .sort((a, b) => (better(a.r, b.r) ? -1 : better(b.r, a.r) ? 1 : 0)).slice(0, FIT_PLATEAU_CHECKS);
    if (state.stopped) return false;
    for (const hope of hopes) {
      const whole = await fitFlatAt(space, Object.assign({}, cur, { [s.id]: hope.v }), measure);
      if (state.stopped) return false;
      if (!better(whole, best)) continue;
      cur[s.id] = hope.v;
      best = whole;
      return true;
    }
    return false;
  };
  // The rounds over the options, then the values between the options next to each pick.
  // state.settled: the rounds ended on one that changed nothing and the step between the options
  // moved nothing, so the same search from here would change nothing either.
  const search = async () => {
    let rested = false, moved = false;
    for (let round = 1; round <= FIT_MAX_PASSES && !state.stopped; round++) {
      Object.assign(state, { round, done: 0, total: d3.sum(space, s => (rule.plateau ? s.scan : s.values).length) });
      let changed = false;
      for (const s of space) { if (state.stopped) break; if (await (rule.plateau ? sweepFlat(s) : sweep(s, s.values))) changed = true; }
      if (!changed) { rested = true; break; }
    }
    if (!state.stopped) {
      const between = space.map(s => ({ s, values: s.between(cur[s.id]) }));
      Object.assign(state, { phase: 'between', done: 0, total: d3.sum(between, b => b.values.length) });
      for (const b of between) { if (state.stopped) break; if (await sweep(b.s, b.values)) moved = true; }
    }
    state.settled = rested && !moved;
  };
  await search();
  // Short of its limit the search can come to rest where no single move brings the settings nearer
  // to it, though moves that help the goal itself would open a way (seen 2026-11-25: asked for a
  // plateau at 180% a year it rested at 179.8%; asked for 175% it found one at 205.8%). So the
  // limit is eased to a little under where the settings stand, which they then meet (the CAGR, or
  // the drawdown, they have, less FIT_LIMIT_EASE of it for each try so far), the search runs for
  // the goal within that, and then by the real limit again. Up to FIT_LIMIT_RETRIES tries.
  for (let k = 1; k <= FIT_LIMIT_RETRIES && best && !fitReached(rule, best) && !state.stopped; k++) {
    const ease = 1 - FIT_LIMIT_EASE * k;
    limit = rule.goal === 'dd' ? { minFinal: fitFinalAtCagr(quest.cagrOf, quest.cagrOf(best.final) * ease), maxDd: rule.maxDd } : { minFinal: rule.minFinal, maxDd: best.dd / ease };
    Object.assign(state, { phase: 'rounds', round: 1, done: 0, total: 0 });
    await search();
    limit = { minFinal: rule.minFinal, maxDd: rule.maxDd };
    Object.assign(state, { phase: 'rounds', round: 1, done: 0, total: 0 });
    await search();
  }
  // The drawdown goal's second stage (the user, 2026-11-05: "highest cagr for
  // lowest drawdown that beats buy hold"): the drawdown found is held, to
  // FIT_DD_TOL, and the search runs again for the highest CAGR within it.
  if (rule.goal === 'dd' && !state.stopped && fitReached(rule, best)) {
    stage = 'cagrAt'; ddCap = best.dd + FIT_DD_TOL;
    Object.assign(state, { stage: 2, phase: 'rounds', round: 1, done: 0, total: 0 });
    await search();
  }
  return best;
}
// ---- Settings in use ----
// A setting is in use while it shows (its `when` holds; a panel setting's rule is on) and is not
// switched off. The library's complexity score counts them (strategyComplexity).
// The value that switches a setting off, if one does: its own mark (off: value), a yes/no setting's
// No, or an option that reads as off ("Off", "No limit", "never", "off — …", "… (off)"). A setting
// Fit leaves alone unless told otherwise (fit: false: a cost, how a trade is executed) has none: it
// is no rule.
const FIT_OFF_LABELS = ['off', 'no limit', 'never'];
function fitOffValue(sp) {
  if (sp.fit === false) return undefined;
  if (sp.off !== undefined) return fitStored(sp.off);
  const reads = (o) => { const label = String(o.label).trim().toLowerCase(); return FIT_OFF_LABELS.includes(label) || label.startsWith('off ') || label.endsWith('(off)'); };
  const options = customParamOptions(sp), hit = options.find(o => o.value === false) || options.find(reads);
  return hit ? fitStored(hit.value) : undefined;
}
// Does a code strategy's setting show with these values? As customParamShown, but a value between the
// options (a fit can land there) counts with the options `when` lists: only an option `when` leaves
// out hides the setting.
function fitShownWith(schema, sp, values) {
  if (sp.switchedBy && values[sp.switchedBy] === false) return false;
  if (!sp.when) return true;
  return Object.entries(sp.when).every(([id, want]) => {
    const other = schema.find(s => s && s.id === id);
    if (!other) return false;
    const wanted = [].concat(want).map(String);
    return !customParamOptions(other).some(o => String(o.value) === String(values[id]) && !wanted.includes(String(o.value)));
  });
}
const fitInUse = (s, values) => s.shown(values) && !(s.off !== undefined && String(values[s.id]) === String(s.off));
// A code strategy's setting as the search and the complexity score read it: its choices, the value
// that switches it off, and whether it shows with a set of values.
const customSettingSpace = (schema, sp) => ({ id: sp.id, values: customParamOptions(sp).map(o => fitStored(o.value)),
  off: fitOffValue(sp), shown: values => fitShownWith(schema, sp, values) });
// How complex a strategy is (the user, 2026-11-24: "how complex are the strategies"), from the
// settings in use as counted above: how many there are, and points that weigh
// each by its choices, one point for each doubling of them. A yes/no switch is 1 point, a list of ten
// funds about 3, a number with a hundred values about 7: a number gives a fit far more room than a
// switch, and no weight is picked by hand.
function strategyComplexity(space, values) {
  const used = space.filter(s => fitInUse(s, values));
  return { settings: used.length, points: d3.sum(used, s => Math.log2(s.values.length)) };
}
// A code strategy's settings in use at a config's values (a config with none stored is the strategy at its
// defaults), of those `counts` lets through: how many, and their points (strategyComplexity). A setting with one
// choice is never one, nor a section's switch: it reaches no run its section's off values do not.
function customSettingsInUse(schema, cfg, counts) {
  const all = schema.filter(sp => sp && sp.id != null);
  const values = Object.fromEntries(all.map(sp => [sp.id, fitStored(customParamValue(cfg, sp))]));
  const rules = all.filter(sp => counts(sp) && sp.control !== 'switch' && customParamOptions(sp).length > 1);
  return strategyComplexity(rules.map(sp => customSettingSpace(schema, sp)), values);
}
// A code strategy's complexity at a config's values. Costs and execution (fit: false) are no rule and are left out.
const customComplexity = (schema, cfg) => customSettingsInUse(schema, cfg, sp => sp.fit !== false);
// ---- Section switches ----
// The user (2026-12-18): "I also want to explore ability to turn on or off multiple strategy sections, so strategies
// have more flexibility, like big days or month end dip", and of which: "Only rules it has". A section of a code
// strategy's settings marked `switch: true` starts with a setting of its own, "Turned on." or "Turned off.". Off, the
// run gets each setting of the section that has an off value (fitOffValue) at that value; the settings keep what they
// hold, for when it is turned on again. A strategy marks a section only where its off values turn it off as a whole,
// and marks a setting of it that other rules read too with switch: false (tests/section-switches.cjs runs every
// library entry with each switch off to check). A search changes a switch like any setting and Freeze holds it. A
// section turned off takes no part in a search (fitShownWith); the switch is no parameter (customSettingsInUse). The
// worker adds the switches to the settings it reads off the code (customWorkerMain), from these functions' source,
// so the page and every run see the same ones.
const SECTION_SWITCH_PREFIX = 'on:';
const SECTION_SWITCH_OPTIONS = [{ value: true, label: 'on' }, { value: false, label: 'off' }];
// The settings with each switch after its section's name. A setting of a switched section names its switch
// (switchedBy); a switch lists the off values it sets ({ id: value }, offs).
function withSectionSwitches(schema) {
  const out = [], ids = new Set();
  let sw = null;
  schema.forEach((sp) => {
    if (sp && sp.id == null && sp.section) {
      out.push(sp);
      sw = null;
      if (!sp.switch) return;
      const id = SECTION_SWITCH_PREFIX + sp.section;
      if (ids.has(id)) throw new Error('Two sections named "' + sp.section + '" have switch: true; each switch needs a section name of its own.');
      ids.add(id);
      sw = { id, label: 'On or off', text: 'Turned {}.', tip: 'Off: the run leaves out every rule of this section. Its settings stay as they are for when it is turned on again.',
        default: true, options: SECTION_SWITCH_OPTIONS.map(o => Object.assign({}, o)), control: 'switch', offs: {} };
      // A section that shows only while a `when` holds (a stitched strategy's layer, while its role is not Off) keeps
      // its switch out of a search the same way.
      if (sp.when) sw.when = sp.when;
      out.push(sw);
      return;
    }
    // A setting that other rules read too says switch: false: it stays in use with its section turned off.
    if (sp && sp.id != null && sw && sp.switch !== false) {
      const off = fitOffValue(sp);
      sp.switchedBy = sw.id;
      if (off !== undefined) sw.offs[sp.id] = off;
    }
    out.push(sp);
  });
  const empty = out.find(sp => sp && sp.control === 'switch' && !Object.keys(sp.offs).length);
  if (empty) throw new Error('The section "' + empty.id.slice(SECTION_SWITCH_PREFIX.length) + '" has switch: true, but none of its settings has an off value to turn it off with.');
  return out;
}
// A run's settings (p) with every section turned off at its off values, each read as its setting reads (coerce).
function applySectionSwitches(schema, p, coerce) {
  schema.forEach((sw) => {
    if (!sw || sw.control !== 'switch' || p[sw.id] !== false) return;
    Object.keys(sw.offs).forEach((id) => { p[id] = coerce(schema.find(sp => sp && sp.id === id), sw.offs[id]); });
  });
  return p;
}
// What a plan asks of the search, as fitBetter reads it. floor: the drawdown goal's floor (fitFloor).
const fitRuleOf = (plan, floor) => ({ goal: plan.goal, plateau: plan.plateau, minFinal: plan.goal === 'dd' ? floor.final : -Infinity,
  maxDd: plan.goal === 'cagr' && plan.limit != null ? plan.limit / 100 : Infinity });
// The settings as a plan's search takes them: round values alone for a round fit, with their
// neighbours on a plateau. Every setting keeps its whole list (all): a plateau reads a value's
// neighbours off it, also those a round fit leaves out.
function fitSpaceOf(plan, space) {
  const whole = space.map(s => Object.assign({ all: s.values }, s)), rounded = plan.round ? whole.map(fitRoundSetting) : whole;
  return plan.plateau ? rounded.map(fitPlateauSetting) : rounded;
}
// ---- Runs kept for the page ----
// The user (2026-11-25, asking for the settings map): "many processes could be shared across so
// it is actually quicker". Every finished run of a key's settings is kept while the page lives,
// under the settings it ran with: a second fit, and the map (js/settings-map.js), take what an
// earlier search ran instead of running it again, and the map draws them all. A key's store is
// dropped when what its results stand on changes (the stamp): the strategy's code, the chart's
// period and money, the data, and for a panel its frozen settings. A failed run is not kept: it
// may have been cut short by Stop. A long map is tens of thousands of runs, so a run is kept under
// its values alone (fitRunKey) and only the last FIT_RUN_STORES keys worked on keep their runs.
const FIT_RUN_STORES = 4;
const _fitRuns = new Map();   // key -> { stamp, ids, done: Map(fitRunKey -> { values, r: { final, dd } }), log: the runs' keys in the order they were kept }, the last used last
// ids: the settings a run's values hold, in the order its key lists them.
function fitRunStore(key, stamp, ids) {
  const kept = _fitRuns.get(key), store = kept && kept.stamp === stamp ? kept : { stamp, ids, done: new Map(), log: [] };
  _fitRuns.delete(key);
  _fitRuns.set(key, store);
  while (_fitRuns.size > FIT_RUN_STORES) _fitRuns.delete(_fitRuns.keys().next().value);
  return store;
}
// What a store keeps a set of values under: each setting's value in the store's order, as text.
const fitRunKey = (store, values) => JSON.stringify(store.ids.map(id => values[id]));
// measure(values) for one search: a run the store holds comes from there; any other is run once
// in this search, a failed one too, and kept when it gives a result.
const fitMeasure = (store, run) => {
  const asked = new Map();
  return (values) => {
    const k = fitRunKey(store, values), kept = store.done.get(k);
    if (kept) return Promise.resolve(kept.r);
    if (!asked.has(k)) asked.set(k, Promise.resolve(run(values)).then((r) => { if (r) fitKeepRun(store, k, values, r); return r; }));
    return asked.get(k);
  };
};
// A run kept in a store: under its key, and at the end of the store's list of keys. The list is for a
// reader that follows a store as it grows (the map, mapSync in js/settings-map.js): it knows how far
// it has read, and reads the new runs alone.
function fitKeepRun(store, k, values, r) {
  if (!store.done.has(k)) store.log.push(k);
  store.done.set(k, { values: Object.assign({}, values), r });
}
// ---- What a search works on ----
// A key's settings as Fit and the map (js/settings-map.js) search them:
//   cur      every setting's value as it stands (a panel: the free ones)
//   base     where a search starts, and the frozen settings' values in every run: cur, a setting that holds a fund
//            left out at its stand-in, a rule that holds one off (fitRuleOff), a free one over its most at that (fitBase)
//   space    the settings that may change: { id, label, values, between(v), text(v), number(v), off, shown(values) };
//            with funds left out, values without them and `left`, the ones taken away (fitWithout); with a most
//            (fitMax), values up to it and `over`, the most (fitUpTo)
//   out      the values left out and the stand-ins, as one text (fitOutKey)
//   settings every setting of the strategy, in its order, the frozen ones too: { id, name (the
//            strategy's own name for it), now (its value as it stands), text(v) }
//   cagrOf   from a final value to its CAGR on the chart's period and money
//   store    the key's kept runs (fitRunStore)
//   apply    (values, changed settings): sets them on the strategy
//   start    (live) opens the runs: { measure(values) -> { final, dd } or null, close(), wide }. live()
//            tells whether the search still goes on; a panel's runs end when it does not. wide: how
//            many runs it makes at once (a pool's workers; 1 for a panel, whose engine runs on the page).
// A code strategy's runs go to the sandbox worker pool, on the prices as they stood when the job
// was set up.
// own: for a caller that keeps and makes the runs itself (a fit made again every day, js/daily-fit.js):
// own(globals, ids) gives the job's { store, start }, in the place of the key's kept runs and a pool of
// its own (customFitRuns). The job also says what its runs are on (globals).
function customFitRuns(cfg, ctx, globals, ids) {
  // The prices as they stand now: every run of this job is on them, also one started after a live price came in.
  const data = buildCustomData(), store = fitRunStore(cfg.id, [cfg.code, JSON.stringify(globals), customDataStamp(ctx)].join('|'), ids);
  return { store, start: () => {
    const pool = fitPool(data);
    return { measure: fitMeasure(store, p => pool.run(cfg.code, globals, p, 'score').then(fitScore)), close: pool.close, wide: pool.size };
  } };
}
function customFitJob(cfg, ctx, free, own) {
  const schema = getCustomSchema(cfg), params = schema.filter(sp => sp && sp.id != null && free.has(sp.id));
  const globals = computeCustomGlobals(cfg, ctx), cur = {};
  schema.forEach(sp => { if (sp && sp.id != null) cur[sp.id] = fitStored(customParamValue(cfg, sp)); });
  // The number a value stands for: a plain numeric option's own value, a number between the options, or null for a named choice.
  const numberOf = (sp) => {
    const options = new Map(customParamOptions(sp).map(o => [String(o.value), typeof o.value === 'number' && String(o.label) === String(o.value) ? o.value : null]));
    const between = (v) => typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
    return v => options.has(String(v)) ? options.get(String(v)) : between(v);
  };
  const { store, start } = (own || ((g, ids) => customFitRuns(cfg, ctx, g, ids)))(globals, Object.keys(cur));
  const out = fitOutFunds(fitChoices());
  const space = params.map(sp => fitUpTo(sp.fitMax, fitRuleOnly(out, sp, fitWithout(out, { ...customSettingSpace(schema, sp), label: fitLabel(schema, sp),
    between: v => fitBetween(sp, v), text: v => customOptionLabel(sp, v), number: numberOf(sp) }, cur[sp.id]))));
  const frozen = fitSettings(cfg.id).filter(s => !free.has(s.id)).map(s => schema.find(sp => sp && sp.id === s.id));
  const ruleOffs = frozen.map(sp => [sp.id, fitRuleOff(out, sp)]).filter(([id, off]) => off !== undefined && String(off) !== String(cur[id]));
  const swaps = Object.assign(fitSwaps(out, frozen.map(sp => ({ id: sp.id, values: customParamOptions(sp).map(o => fitStored(o.value)) })), cur), Object.fromEntries(ruleOffs));
  return {
    key: cfg.id, cur, store, space, base: fitBase(cur, space, out, swaps), out: fitOutKey(space, swaps), globals, start,
    settings: schema.filter(sp => sp && sp.id != null).map(sp => ({ id: sp.id, name: String(sp.label || sp.id), now: cur[sp.id], text: v => customOptionLabel(sp, v) })),
    cagrOf: f => cfgMoneyWeightedCAGR(ctx, f),
    // On the strategy as the page has it now: another window's change swaps its object while a search or a map is open.
    apply: (values, changed) => {
      const now = savedConfigs.find(c => c.id === cfg.id);
      if (!now) throw new Error('Fit: the strategy ' + cfg.name + ' is no longer saved');
      now.params = now.params || {};
      changed.forEach(s => { now.params[s.id] = values[s.id]; });
      persistSavedConfigs();
    },
  };
}
// The built-in panels Fit can search, and the select naming the fund each buys
// (the drawdown goal's buy & hold hurdle).
const FIT_PANELS = { '9sig': { fund: 'select-9sig-underlying' }, sma: { fund: 'select-sma-underlying' } };
const FIT_YIELD_MS = 25;
// A built-in 9sig or SMA panel. Their engines run on the page, so the runs go
// one at a time with a pause every FIT_YIELD_MS for the progress and Stop.
// Which selects may change, their names and one run's result come from
// js/preview-dropdown.js (window.previewFit), which owns those engines' option
// previews; which of them are frozen is the user's choice (fitFreeIds).
function nativeFitJob(type, free, period) {
  const pf = window.previewFit, key = 'panel:' + type;
  const selects = Array.from(free, id => document.getElementById(id));
  const base = pf.base(type, period), cur = {};
  selects.forEach(el => { cur[el.id] = el.value; });
  const optionsOf = (el) => Array.from(el.options).filter(o => !o.disabled).map(o => o.value);
  // A panel setting that belongs to a rule (pf.needs) shows while that rule's setting is not off; a frozen one is read off the page.
  const ruleOn = (id, values) => { const rule = pf.needs(id); return !rule || String(rule in values ? values[rule] : document.getElementById(rule).value) !== String(pf.off(rule)); };
  // The stamp leaves the free settings' own values out of account (each read at its first option), so a fit's change keeps the store.
  // The engines read the prices as they are at each run: a live price that comes in while a search or an open map goes on
  // moves its later runs by that much, as it always did within one fit; the next search starts a new store.
  // A frozen select that holds a fund left out runs at its stand-in (fitSwaps): it is set in every run, and a run is
  // kept under it too, so the settings as they are (cur, which leaves it to the page) are a run of their own.
  const out = fitOutFunds(fitChoices());
  const frozen = fitSettings(key).filter(s => !free.has(s.id)).map(s => document.getElementById(s.id));
  const swaps = fitSwaps(out, frozen.map(el => ({ id: el.id, values: optionsOf(el) })), Object.fromEntries(frozen.map(el => [el.id, el.value])));
  const ids = selects.map(el => el.id).concat(Object.keys(swaps));
  const store = fitRunStore(key, [pf.stamp(type, base, Object.fromEntries(selects.map(el => [el.id, optionsOf(el)[0]]))), ids.join(','), _customDataVersion].join('|'), ids);
  // A select's value can be in another unit than its text ("1 quarter" is 3 months), so a round fit goes by the text.
  const space = selects.map(el => fitWithout(out, { id: el.id, label: pf.name(el.id), values: optionsOf(el),
    between: () => [], text: v => selectOptionText(el, v), number: v => fitShownNumber(selectOptionText(el, v)),
    off: pf.off(el.id), shown: values => ruleOn(el.id, values) }, cur[el.id]));
  return {
    key, cur, store, space, base: fitBase(cur, space, out, swaps), out: fitOutKey(space, swaps),
    settings: pf.settings(type).map(s => document.getElementById(s.id)).filter(Boolean).map(el => ({ id: el.id, name: pf.name(el.id), now: el.value, text: v => selectOptionText(el, v) })),
    // On picked years the chart's measure moved there; on the chart's own, its measure as it is, with the map's money where it has its own.
    cagrOf: !period ? f => window._mwCagrOfFinal(f) : period.chart ? window._mwCagrOn({ initial: base.initial, monthly: base.monthly, annualRaise: base.annualRaise, contribSchedule: base.schedule }) : fitCagrOfBase(base),
    apply: (values) => {
      applyControlParams(type, Object.assign(captureParams(type), values));
      if (typeof saveSliders === 'function') saveSliders();
    },
    start: (live) => {
      let chain = Promise.resolve(), lastYield = performance.now();
      const runOne = (values) => (chain = chain.then(async () => {
        if (performance.now() - lastYield > FIT_YIELD_MS) { await new Promise(r => setTimeout(r, 0)); lastYield = performance.now(); }
        if (!live()) return null;
        try { return pf.measure(type, base, values); } catch (e) { console.error('Fit: a run failed', e); return null; }
      }));
      return { measure: fitMeasure(store, runOne), close: () => {}, wide: 1 };
    },
  };
}
// What can be searched for a key right now: { job } (customFitJob / nativeFitJob), { frozen: true }
// when every setting is frozen, or null when there is nothing to search (no such strategy, no
// setting with a choice, the chart not drawn yet). period: the map's years and money (fitPeriodOf),
// or null for the chart's period and money as they are. own: a code strategy's runs kept and made by
// the caller (customFitJob); a panel's engine runs on the page and has no such runs.
function fitJobFor(key, period, own) {
  const free = fitFreeIds(key);
  if (fitIsPanel(key)) {
    const type = key.slice(6);
    if (own) throw new Error('Fit: a built-in panel\'s runs cannot be made by the caller');
    if (!FIT_PANELS[type] || !window.previewFit || free === null) return null;
    return free.size ? { job: nativeFitJob(type, free, period) } : { frozen: true };
  }
  const cfg = savedConfigs.find(c => c.id === key), ctx = window._customCtx;
  if (!cfg || !cfg.code || !ctx || free === null) return null;
  return free.size ? { job: customFitJob(cfg, period ? fitPeriodCtx(ctx, period) : ctx, free, own) } : { frozen: true };
}
// The drawdown goal's floor for a key and a plan: the least CAGR typed, else buy & hold of the
// fund a code strategy holds most, or of the fund a panel buys. { floor } (null for the CAGR goal), or
// { lacking: true, fund } when no least CAGR was typed and there is no buy & hold line to beat.
function fitFloorFor(key, plan, cagrOf, period) {
  if (plan.goal !== 'dd') return { floor: null };
  const hold = plan.limit != null ? null : fitIsPanel(key) ? fitPanelHold(key.slice(6), period) : fitHurdle(savedConfigs.find(c => c.id === key), period);
  if (hold && !(hold.final > 0)) return { lacking: true, fund: hold.fund };
  return { floor: fitFloor(plan, cagrOf, hold) };
}
// Buy & hold of the fund a panel buys, with the map's money, over the fit's years when they are set.
function fitPanelHold(type, period) {
  const fund = document.getElementById(FIT_PANELS[type].fund).value;
  return { fund, final: window.previewBhFinals(period)[fund] };
}

// A setting's name for the change list: its section's head ("Ceiling" of
// "Ceiling — step aside") and its label without the unit in brackets, so two
// settings with similar labels in different sections read apart.
function fitLabel(schema, sp) {
  let section = '';
  for (const s of schema) {
    if (s === sp) break;
    if (s && s.id == null && s.section) section = String(s.section).split(' — ')[0];
  }
  const name = String(sp.label || sp.id).replace(/\s*\([^()]*\)\s*$/, '');
  return section ? `${section} · ${name}` : name;
}
// A select's option text for a value, or the value itself when no option has it.
function selectOptionText(el, v) {
  const o = Array.from(el.options).find(x => x.value === String(v));
  return o ? o.textContent.trim() : String(v);
}
// Each changed setting, old → new, as its dropdown reads (the user: "a quick summary of what changed").
const buildFitChangesHtml = (changes) => changes.length
  ? `<ul class="fit-changes">${changes.map(c => `<li>${_escHtml(c.label)}: ${_escHtml(c.from)} → <b>${_escHtml(c.to)}</b></li>`).join('')}</ul>` : '';
// The result under Settings: what moved, then each changed setting.
function buildFitNoteHtml(note) {
  return `<div class="fit-note">${_escHtml(note.text)}${buildFitChangesHtml(note.changes)}</div>`;
}
// What a note says first when the numbers after it are not for the chart's period and money: the
// map's years where they are picked, and its own money (period: fitPeriodOf's).
function fitOnNote(period) {
  const years = period && period.text ? `On ${period.text}` : '', money = period && period.money ? `with ${period.money.text}` : '';
  const said = [years, money].filter(Boolean).join(' ');
  return said ? said[0].toUpperCase() + said.slice(1) + '. ' : '';
}
// A result's two numbers as the notes write them.
const fitCagrText = (cagrOf, r) => cagrOf(r.final).toFixed(1) + '%';
const fitDdText = (r) => (r.dd * 100).toFixed(1) + '%';

// The Fit button beside "Reset to default": it opens the map of the strategy's settings (js/settings-map.js). Since
// 27 November 2026 there is no Fit window (the user: "let's get rid of actual fit functionality altogether and when
// clicking on fit, directly open map window").
const FIT_BUTTON_TIP = ['Opens the map: every combination of settings as a dot.', 'Click a dot, then Use to set its settings.'].join('\n');
function buildFitButtonHtml(key) {
  return `<span class="settings-fit-wrap"><button type="button" class="settings-reset-btn settings-fit-btn" data-fit-key="${_escHtml(key)}">Fit</button>`
    + `<span class="info-icon" tabindex="0" data-tip="${_escHtml(FIT_BUTTON_TIP)}">ⓘ</span></span>`;
}
// Whose settings the map is of, for its head: a strategy's name, a built-in panel's label.
const fitKeyName = (key) => fitIsPanel(key) ? BASE_LABELS[key.slice(6)] : savedConfigs.find(c => c.id === key).name;
// The strategy as its Settings read (fitFreezeLines), as markup: section names and sentences, with
// valueHtml(slot) written where a setting's value sits (slot: { id, value }, the value as its
// dropdown reads). The map's column puts a tick box there, and for a dot that changes it the old
// value struck through with the new one beside it (js/settings-map.js).
// shownAt(sp): whether a section with `when` is listed (a market state not added is left out unless the map's dot adds
// it); inside such a section a setting with `when` is listed by it too, as the panel shows it (a state's RSI level only
// while it reads the RSI). Everything is listed by default.
function buildFitStrategyHtml(key, valueHtml, shownAt = () => true) {
  // A sentence's pieces in a row. Text that touches a value ("RSI(" before it; "-day", "'s", a comma
  // or a full stop after it) is written with the value, so a line never breaks between the two.
  const sentence = (parts) => {
    const isSlot = (part) => part != null && typeof part !== 'string';
    const pieces = parts.map((part, i) => {
      if (isSlot(part)) return part;
      const text = part.replace(/\s+/g, ' ');
      const head = isSlot(parts[i - 1]) ? text.match(/^\S*/)[0] : '', rest = text.slice(head.length);
      const tail = isSlot(parts[i + 1]) ? rest.match(/\S*$/)[0] : '';
      return { head, body: rest.slice(0, rest.length - tail.length), tail };
    });
    return pieces.map((piece, i) => {
      if (!isSlot(parts[i])) return _escHtml(piece.body);
      const before = isSlot(parts[i - 1]) || i === 0 ? '' : pieces[i - 1].tail, after = isSlot(parts[i + 1]) || i === parts.length - 1 ? '' : pieces[i + 1].head;
      return `<span class="fit-freeze-glued">${_escHtml(before)}${valueHtml(piece)}${_escHtml(after)}</span>`;
    }).join('');
  };
  // A heading with `when` is listed while it holds; under one, a setting with `when` too, and one without always, as
  // the panel shows them (#145: "Otherwise" and "Trade" head the same settings, one or the other shown).
  let conditional = false;   // whether the section the lines sit under has `when`
  const heads = [];          // where each section starts among the lines: one with no line listed has no title (dropEmptySections)
  const rows = fitFreezeLines(key).map((line, at) => {
    if (line.heading != null) {
      conditional = !!line.sp.when;
      heads.push({ at, own: !!line.slot });
      if (conditional && !shownAt(line.sp)) return '';
      return line.slot ? `<div class="fit-freeze-section has-switch"><span>${_escHtml(line.heading)}</span><span class="fit-freeze-switch">${valueHtml(line.slot)}</span></div>`
        : `<div class="fit-freeze-section">${_escHtml(line.heading)}</div>`;
    }
    if (conditional && line.sp.when && !shownAt(line.sp)) return '';
    const tag = line.block ? 'div' : 'span';
    return `<${tag} class="fit-freeze-line">${sentence(line.parts)}</${tag}>`;
  });
  return dropEmptySections(rows, heads).join(' ');
}

// Built-in header labels + tooltips for the log keys the build prompt asks a
// strategy to write. Following the contract therefore buys an SMA-quality
// table for free; the strategy's own `columns` metadata overrides any of these
// and supplies the labels/tips for whatever extra keys it invented.
const CUSTOM_LOG_COLS = {
  date:          { label: 'Date', tip: "The trading day of this row.\nThe log lists only days with a trade, a contribution or a regular update." },
  action:        { label: 'Action', tip: "What the strategy did that day.\n• Switch: one fund straight into another\n• Ease-in: one part of a buy spread over time\n• Hold: a regular update, no trade\nTrades show as a symbol on the chart line. Hover the row to light it up.\nThe (%) is the holding's own gain or loss since the row above, contributions left out." },
  note:          { label: 'Note', tip: "The strategy's own note on this row.\nUsually why it traded." },
  held:          { label: 'Holding', tip: "What you held after this line.\nCASH means out of the market." },
  price:         { label: 'Price', tip: "Closing price that day of the fund in the Holding column.\nBlank when in cash.\nPrice × Shares = Holdings." },
  shares:        { label: 'Shares', tip: "Shares you held after this line.\n0 when all in cash." },
  holdingsValue: { label: 'Holdings', tip: "Dollar value of everything you hold that isn't cash." },
  stockVal:      { label: 'Holdings', tip: "Dollar value of everything you hold that isn't cash." },
  cash:          { label: 'Cash', tip: "Dollars in cash after this line." },
  value:         { label: 'Total', tip: "Your whole portfolio that day: holdings plus cash.\nThe chart line plots this number." },
  invested:      { label: 'Invested', tip: "All the money you put in by this date.\nThe starting amount plus every contribution.\nTotal minus Invested is your profit." },
  contributed:   { label: 'New $', tip: "New cash added on this row. Blank when nothing went in." },
  fee:           { label: 'Fee', tip: "Trading cost paid on this trade, if the strategy charges one." },
};
// Left-to-right column order for the known keys; anything else follows in
// first-seen order.
const CUSTOM_LOG_ORDER = ['date', 'action', 'note', 'held', 'price', 'shares',
  'holdingsValue', 'stockVal', 'cash', 'value', 'invested', 'contributed', 'fee'];

// "Hide monthly contributions" / "Hide ease-in slices" for a custom strategy's
// log — same pair the SMA log has. Flips a class on the table wrap (CSS drops
// the rows), so there's no re-render, and the state sticks across re-renders.
let _customLogHideContrib = false, _customLogHideEase = false;
function toggleCustomLogContrib(hide) {
  _customLogHideContrib = !!hide;
  const body = document.getElementById('strategy-panel-body');
  if (body) body.querySelectorAll('.custom-log-wrap').forEach(w => w.classList.toggle('hide-contrib', _customLogHideContrib));
}
function toggleCustomLogEase(hide) {
  _customLogHideEase = !!hide;
  const body = document.getElementById('strategy-panel-body');
  if (body) body.querySelectorAll('.custom-log-wrap').forEach(w => w.classList.toggle('hide-dca', _customLogHideEase));
}

const fmtLogSignedPercent = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';

// Format one cell. A key the strategy also draws as a chart line in percent or
// as a plain reading (`unit`: "%" or "num", e.g. a lead, an RSI, the NFCI)
// prints in that unit. Otherwise by key name: "price" → a price,
// "share"/"unit"/"qty" → a share count, "pct"/"percent" → a percentage,
// anything else numeric → dollars. The build prompt spells this rule out, so
// strategies name their keys for it.
function fmtCustomLogCell(k, v, unit) {
  if (v == null || v === '') return '';
  const lk = String(k).toLowerCase();
  if (lk === 'date') return _escHtml(typeof fmtLogDate === 'function' ? fmtLogDate(String(v)) : v);
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '—';
    if (unit === '%') return fmtLogSignedPercent(v);
    if (unit === 'num') return (v < 0 ? '−' : '') + String(+Math.abs(v).toFixed(2));
    // Price-like keys keep per-share precision — that covers the indicator
    // levels a strategy logs alongside the price it compared them against.
    if (/price|sma|ema|median|avg|mean/.test(lk)) return v > 0 ? ((typeof fmtLogPrice === 'function') ? fmtLogPrice(v) : '$' + v.toFixed(2)) : '—';
    if (lk.includes('share') || lk.includes('unit') || lk.includes('qty')) return (typeof fmtLogShares === 'function') ? fmtLogShares(v) : String(+v.toFixed(2));
    if (lk.includes('pct') || lk.includes('percent')) return fmtLogSignedPercent(v);
    if ((lk.includes('contrib') || lk.includes('deposit') || lk === 'fee') && v === 0) return '';
    return (typeof fmtFull === 'function') ? fmtFull(Math.round(v)) : String(Math.round(v));
  }
  return _escHtml(v);
}

// The strategy's own log, as a table that reads like the SMA one: numbered
// rows, a tooltip on every column header, colour-coded actions with the gain
// since the previous row, checkboxes to collapse contribution / ease-in rows,
// and trade rows wired to their chart marker (data-mkey, handled in chart.js).
// `lines` are the chart lines the strategy declared: a key drawn in percent or
// as a plain reading prints that way in the table too.
// Row keys the table leaves out: a trade row's why is the note in a few words, written for the
// strategy's card (js/signal-chart.js dayEventOf), and the Note column has the note itself.
const CUSTOM_LOG_CARD_KEYS = ['why'];
function buildCustomLogTableHtml(log, columns, lines) {
  if (!log || !log.length) return '';
  const lineUnit = Object.fromEntries((lines || []).filter(ln => ln && (ln.unit === '%' || ln.unit === 'num')).map(ln => [ln.key, ln.unit]));
  // Column metadata: built-ins, overridden by whatever the strategy declared.
  const meta = {};
  for (const k in CUSTOM_LOG_COLS) meta[k] = CUSTOM_LOG_COLS[k];
  const declaredOrder = [];
  for (const c of (columns || [])) {
    if (!c || !c.key) continue;
    const base = meta[c.key] || {};
    meta[c.key] = { label: c.label || base.label || null, tip: c.tip || base.tip || null };
    declaredOrder.push(c.key);
  }
  // Keys actually present, ordered: known keys first (fixed order), then the
  // ones the strategy declared, then anything else in first-seen order.
  const present = [];
  const seen = new Set();
  for (const row of log) { if (!row) continue; for (const k of Object.keys(row)) if (!seen.has(k) && !CUSTOM_LOG_CARD_KEYS.includes(k)) { seen.add(k); present.push(k); } }
  const rank = (k) => {
    const i = CUSTOM_LOG_ORDER.indexOf(k);
    if (i >= 0) return i;
    const j = declaredOrder.indexOf(k);
    return j >= 0 ? 100 + j : 200 + present.indexOf(k);
  };
  const keys = present.slice().sort((a, b) => rank(a) - rank(b));

  // Header for a key the strategy didn't label: split camelCase into words and
  // shout the indicator acronyms, so "signalSma" reads "Signal SMA".
  const ACRONYMS = { sma: 'SMA', ema: 'EMA', rsi: 'RSI', atr: 'ATR', macd: 'MACD', dd: 'DD', pct: '%', qqq: 'QQQ', spy: 'SPY', tqqq: 'TQQQ' };
  const titleOf = (k) => (meta[k] && meta[k].label) || k
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_]+/)
    .map(w => ACRONYMS[w.toLowerCase()] || (w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
  const tipOf = (k) => {
    const t = meta[k] && meta[k].tip;
    return t ? _escHtml(String(t)).replace(/\n/g, '&#10;') : null;
  };
  const th = (label, tip) => `<th>${_escHtml(label)}${tip ? ` <span class="info-icon" tabindex="0" data-tip="${tip}">ⓘ</span>` : ''}</th>`;
  const head = th('#', "Row number, starting at 0.&#10;The last number is how many events the strategy logged.")
    + keys.map(k => th(titleOf(k), tipOf(k))).join('');

  const kindOf = (r) => (typeof customActionKind === 'function') ? customActionKind(r && r.action) : 'hold';
  const ACT_CLASS = { buy: 'action-buy', sell: 'action-sell', switch: 'action-switch', rebalance: 'action-rebal',
                      ease: 'action-buy', contribution: 'action-hold', start: 'action-hold', end: 'action-hold', hold: 'action-hold' };
  let contribCount = 0, easeCount = 0, tradeCount = 0;
  const body = log.map((row, i) => {
    const kind = kindOf(row);
    if (kind === 'contribution') contribCount++;
    if (kind === 'ease') easeCount++;
    const isTrade = customRowTraded(row);   // a trade of the strategy's own: "Strategy trades only" keeps it
    if (isTrade) tradeCount++;
    const hasMarker = !!(typeof CUSTOM_EVENT_STYLE !== 'undefined' && CUSTOM_EVENT_STYLE[kind] && +((row || {}).value) > 0);
    const cls = hasMarker ? 'log-row-mk' : kind === 'contribution' ? 'log-row-contrib' : kind === 'ease' ? 'log-row-dca' : '';
    const trAttr = logRowClassAttr(cls, isTrade ? LOG_TRADE_ROW : '') + (hasMarker ? ` data-mkey="${i}"` : '');
    const cells = keys.map(k => {
      if (k !== 'action') return `<td>${fmtCustomLogCell(k, row ? row[k] : null, lineUnit[k])}</td>`;
      // Action cell: the strategy's own label, coloured by kind, with the gain
      // since the previous row — the same treatment the SMA log gives it.
      const label = (typeof customActionLabel === 'function') ? customActionLabel(row && row.action) : _escHtml((row && row.action) || '');
      const gain = (typeof customLogGain === 'function') ? customLogGain(log, i) : null;
      const gainCell = gain == null ? '' :
        ` <span class="${gain >= 0 ? 'action-buy' : 'action-sell'}">(${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)}%)</span>`;
      return `<td class="${ACT_CLASS[kind] || 'action-hold'}">${_escHtml(label)}${gainCell}</td>`;
    }).join('');
    return `<tr${trAttr}><td>${i}</td>${cells}</tr>`;
  }).join('');

  // Share of calendar time spent in each holding, weighted by the gap between
  // rows (the holding is constant between two rows).
  let holdSummary = '';
  if (keys.includes('held')) {
    const holdMs = {}; let holdTot = 0;
    for (let i = 0; i < log.length - 1; i++) {
      const a = String((log[i] && log[i].held) || '').toUpperCase();
      if (!a) continue;
      const dt = Date.parse(log[i + 1].date) - Date.parse(log[i].date);
      if (dt > 0) { holdMs[a] = (holdMs[a] || 0) + dt; holdTot += dt; }
    }
    const chips = holdTot > 0 ? Object.entries(holdMs).sort((a, b) => b[1] - a[1]).map(([a, ms]) => {
      const yrs = ms / 31557600000; // 365.25 d
      return `<span style="margin-right:16px;white-space:nowrap"><b style="color:var(--text)">${_escHtml(a)}</b> ${(ms / holdTot * 100).toFixed(1)}% <span style="opacity:.55">(${yrs >= 1 ? yrs.toFixed(1) + 'y' : Math.round(yrs * 12) + 'mo'})</span></span>`;
    }).join('') : '';
    if (chips) holdSummary = `<div style="font-size:calc(12px * var(--ui-scale));color:var(--text-muted);margin-top:10px"><span style="font-weight:600;color:var(--text);margin-right:8px">Time in each holding:</span>${chips}</div>`;
  }

  const contribToggle = contribCount > 0 ? `
    <label class="log-contrib-toggle">
      <input type="checkbox" onchange="toggleCustomLogContrib(this.checked)" ${_customLogHideContrib ? 'checked' : ''}>
      Hide monthly contributions (${contribCount})
    </label>` : '';
  const easeToggle = easeCount > 0 ? `
    <label class="log-contrib-toggle">
      <input type="checkbox" onchange="toggleCustomLogEase(this.checked)" ${_customLogHideEase ? 'checked' : ''}>
      Hide ease-in slices (${easeCount})
    </label>` : '';
  const wrapCls = 'custom-log-wrap' + (_customLogHideContrib ? ' hide-contrib' : '') + (_customLogHideEase ? ' hide-dca' : '');
  return `
    <div class="${logSectionClass(tradeCount)}">
    ${logSectionHeaderHtml(`Transaction Log (${log.length} rows)`, 18)}
    ${logTogglesRowHtml(logTradesToggleHtml(tradeCount), contribToggle, easeToggle)}
    <div class="${wrapCls}"><table class="custom-log"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    ${holdSummary}
    </div>`;
}

// Sidebar for a custom strategy — focuses on the RESULT (settings + an Edit
// button that reopens the build modal). The describe/prompt/paste flow lives in
// the modal, not here.
// Live signal dashboard for a CUSTOM strategy — the same cards + "Right now"
// block the SMA panel shows, but driven by whatever the strategy reported in
// its run() return (`signals`). Reuses statCard/.signal-decision from chart.js
// so both panels stay visually identical for free.
// tone → colour class: 'good'/'positive' green, 'bad'/'negative' red, else neutral.
function buildCustomSignalMetricsHtml(signals, asOfDate) {
  if (!signals) return '';
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toneCls = (t) => {
    const v = String(t || '').toLowerCase();
    if (v === 'good' || v === 'positive' || v === 'up') return 'positive';
    if (v === 'bad' || v === 'negative' || v === 'down' || v === 'warn') return 'negative';
    return '';
  };
  const ICONS = { trendUp: 1, trendDown: 1, dollar: 1, flag: 1, clock: 1, sliders: 1, activity: 1, shield: 1 };
  let html = '';

  const cards = (signals.cards || []).filter(c => c && c.label);
  if (cards.length && typeof statCard === 'function') {
    const asOf = signals.asOf || asOfDate;
    // Same fetch timestamp the header's data stamp uses (see
    // js/init.js), just the HH:MM part — the trading-day date already comes
    // from the strategy's own log, so only the time is worth adding here.
    const timeStr = (window._dataFetchedAt && typeof fmtTimeHHMM === 'function')
      ? ', ' + fmtTimeHHMM(window._dataFetchedAt) : '';
    const stamp = asOf
      ? ` <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--text-muted)">· as of ${esc(
          (typeof fmtLogDate === 'function') ? fmtLogDate(asOf) : asOf)}${timeStr}</span>`
      : '';
    const body = cards.map(c => statCard(
      esc(c.label),
      ICONS[c.icon] ? c.icon : 'activity',
      esc(c.value != null ? c.value : '—'),
      toneCls(c.tone),
      c.sub ? esc(c.sub) : '',
      c.tip ? esc(c.tip) : '',
      c.delta && c.delta.text ? { text: esc(c.delta.text), tone: toneCls(c.delta.tone) } : null
    )).join('');
    html += `<div class="strategy-panel-section-label" style="margin-top:24px">Signal metrics${stamp}</div>
      <div class="strategy-stats">${body}</div>`;
  }

  const d = signals.decision;
  if (d && (d.action || (d.reasons && d.reasons.length))) {
    const cls = toneCls(d.tone) === 'positive' ? 'buy'
              : toneCls(d.tone) === 'negative' ? 'cash' : 'hold';
    const rows = (d.reasons || []).filter(r => r && r.name).map(r => {
      const lean = ['buy', 'out', 'cash', 'hold'].includes(String(r.lean || '').toLowerCase())
        ? String(r.lean).toLowerCase() : 'hold';
      return `<div class="sd-sig sd-lean-${lean}"><span class="sd-dot"></span>` +
             `<span class="sd-sig-name">${esc(r.name)}</span>` +
             `<span class="sd-sig-val">${esc(r.val || '')}</span>` +
             `<span class="sd-sig-tag">${esc(r.tag || '')}</span></div>`;
    }).join('');
    html += `
      <div class="strategy-panel-section-label" style="margin-top:22px">Right now</div>
      <div class="signal-decision">
        <div class="sd-hero sd-${cls}">
          <span class="sd-hero-lead">Lump sum today</span>
          <span class="sd-hero-action">${esc(d.action || '—')}</span>
          ${d.note ? `<span class="sd-hero-note">${esc(d.note)}</span>` : ''}
        </div>
        ${rows ? `<div class="sd-signals">${rows}</div>` : ''}
      </div>`;
  }
  return html;
}

// The CAGR and the max drawdown beside them, per parameter (the user, 2026-12-12: "let's have drawdown per parameter
// and cagr per parameter , but keep frozen parameters into account"): each divided by how many settings in use a fit
// may change, over the chart's period like the figures beside them. A frozen setting is no parameter: freezing one
// (the map's Freeze list) takes it out of the count. Nothing for a strategy with no parameter.
function perParameterStatsHtml(cfg, m) {
  const schema = getCustomSchema(cfg), frozen = fitFrozenIds(cfg.id), free = fitFreeIds(cfg.id) || new Set();
  const inUse = ids => customSettingsInUse(schema, cfg, sp => ids.has(sp.id)).settings;
  const count = inUse(free), left = inUse(frozen);
  if (!count) return '';
  const counted = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const per = v => Number.isFinite(v) ? `${(v / count).toFixed(1)}%` : '—';
  const meaning = `Parameters: the settings in use that Fit may change.${left ? `&#10;Not counted: ${counted(left, 'frozen setting')} (Fit, Freeze).` : ''}`;
  const stat = (label, tip, value, sub) => `<div class="custom-stat"><span>${label} <span class="info-icon" tabindex="0" data-tip="${tip}&#10;${meaning}">ⓘ</span></span><b>${value}</b>${sub ? `<div class="custom-stat-range">${sub}</div>` : ''}</div>`;
  return stat('CAGR per parameter', `CAGR ÷ parameters: ${m.cagr.toFixed(1)}% ÷ ${count}.`, per(m.cagr), counted(count, 'parameter'))
    + stat('Drawdown per parameter', `Max drawdown ÷ parameters: ${Math.abs(m.maxDD).toFixed(1)}% ÷ ${count}.`, per(Math.abs(m.maxDD)), '');
}

function renderCustomPanelBody(cfgId) {
  const body = document.getElementById('strategy-panel-body');
  if (!body) return;
  const cfg = savedConfigs.find(c => c.id === cfgId);
  if (!cfg) return;
  // A base panel may have injected its live controls (e.g. the 9sig knobs) into
  // the body. Move them back to their hidden host BEFORE we overwrite innerHTML —
  // otherwise they're destroyed, and render() then reads null and falls back to
  // wrong defaults, so the main 9sig line stops resetting correctly.
  if (typeof detachLiveControls === 'function') detachLiveControls();
  const _scrollTop = body.scrollTop;
  // A settings button or dropdown with the focus keeps it through the redraw (an eye pressed from the keyboard: the
  // run it starts draws the panel again when it comes back).
  const focused = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
  const focusKey = focused && ['data-cp-act', 'data-cp-act-k', 'data-cp-id'].filter(a => focused.hasAttribute(a)).map(a => `[${a}="${CSS.escape(focused.getAttribute(a))}"]`).join('');
  const err = (window._customErrors || {})[cfgId];

  let html = '';

  html += `<div class="wip-note">⚠ Custom strategies are a work in progress — their results may still change.</div>`;
  // Line-colour picker. The whole picker chain (currentLineColor / activeLineColor /
  // currentDatasetBorderColor / commitLineColor) already keys off
  // window._editingConfigId, which openCustomPanel sets — so a custom strategy
  // needs nothing beyond rendering the control here, and its choice persists to
  // cfg.color like any saved strategy's.
  if (typeof buildColorPickerHtml === 'function') html += buildColorPickerHtml(cfg.type);
  html += `<button type="button" id="custom-edit-builder" class="custom-edit-btn">Edit strategy</button>`;
  // The description stays in the Edit strategy dialog only: the settings read
  // as sentences and library entries show their rules (the user, 2026-11-04).
  if (err) html += `<div class="custom-error"><b>Couldn't run it:</b> ${_escHtml(err)} <span class="custom-error-hint">— click Edit strategy to fix the code.</span></div>`;

  // CAGR / Max DD (when the strategy ran successfully).
  const m = (window._configMetrics || {})[cfgId];
  if (!err && m && Number.isFinite(m.cagr)) {
    const cagrCls = m.cagr >= 0 ? 'positive' : 'negative';
    const ddStr = Number.isFinite(m.maxDD) ? fmtDD(m.maxDD) : '—';
    const ddRange = (typeof fmtDDRange === 'function') ? fmtDDRange(m.ddPeak, m.ddTrough) : '';
    const ddRangeHtml = ddRange ? `<div class="custom-stat-range">${ddRange}</div>` : '';
    html += `
      <div class="custom-stats">
        <div class="custom-stat"><span>CAGR</span><b class="${cagrCls}">${m.cagr >= 0 ? '+' : ''}${m.cagr.toFixed(1)}%</b></div>
        ${Number.isFinite(m.cagrYear) ? `<div class="custom-stat"><span>${dataYear()} so far</span><b class="${m.cagrYear >= 0 ? 'positive' : 'negative'}">${fmtWholePct(m.cagrYear)}</b></div>` : ''}
        <div class="custom-stat"><span>Max DD</span><b class="negative">${ddStr}</b>${ddRangeHtml}${m.ddYear ? `<div class="custom-stat-range">${dataYear()} so far: ${fmtCardDD(m.ddYear.pct)}</div>` : ''}</div>
        ${perParameterStatsHtml(cfg, m)}
      </div>`;
  }

  // Its dollar lines for the main chart (`series`), each behind an eye chip.
  const mainSeries = (window._customSeries || {})[cfgId];
  if (!err && mainSeries && mainSeries.length) {
    html += `<div class="strategy-panel-section-label" style="margin-top:14px">Lines on the main chart</div>
      <div class="legend-chip-group">${mainSeries.map(sd => _configSubChipHtml(cfg, 'main:' + sd.key, sd.label, null, false)).join('')}</div>`;
  }

  // Generated controls from the strategy's `params` (what it declared configurable).
  // Each change is passed back into run() as p.<id>.
  const schema = getCustomSchema(cfg), controls = buildCustomControlsHtml(cfg, schema);
  if (controls) {
    // "Reset to default" leaves a frozen setting as it is, so it has nothing to do while every other one is at its default.
    const frozen = fitFrozenIds(cfg.id);
    const atDefaults = schema.every(sp => sp.id == null || frozen.has(sp.id) || String(customParamValue(cfg, sp)) === String(coerceCustomVal(sp, sp.default)));
    const fitNote = buildFitNoteFor(cfg.id);
    html += `<div class="strategy-panel-section-label settings-head" style="margin-top:14px"><span>Settings</span>`
      + `<span class="settings-actions">${buildFitButtonHtml(cfg.id)}`
      + `<button type="button" class="settings-reset-btn" data-custom-reset="${_escHtml(cfg.id)}"${atDefaults ? ' disabled' : ''}>Reset to default</button></span></div>${fitNote}${controls}`;
  }

  // The signal mini chart: the lines the strategy declares (`lines:` in its
  // code) drawn on their own scale in the panel; the eye on each of its end
  // labels hides that line.
  const auxLines = (window._customLines || {})[cfgId] || null;
  if (auxLines && auxLines.length) {
    html += `<div class="strategy-panel-section-label" style="margin-top:14px">Signal chart</div>
      ${customSignalChartHtml(cfg, auxLines, body.clientWidth)}`;
  }

  // Live signal dashboard (whatever the strategy reported in `signals`), then
  // its own log — with the column labels/tooltips it declared in `columns`.
  const _cLog = (window._customLogs || {})[cfgId] || [];
  html += buildCustomSignalMetricsHtml((window._customSignals || {})[cfgId] || null,
                                       _cLog.length ? _cLog[_cLog.length - 1].date : null);
  html += buildCustomLogTableHtml(_cLog, (window._customColumns || {})[cfgId] || null, auxLines);
  // Its explanation with the current settings (`explain`), after the log as the 9sig panel had it.
  const explain = (window._customExplain || {})[cfgId];
  if (!err && explain) html += buildExplainHtml(explain);

  body.innerHTML = html;
  body.scrollTop = _scrollTop;
  if (focusKey) {
    const again = body.querySelector(focusKey + (focused.hasAttribute('data-cp-act-k') ? '' : ':not([data-cp-act-k])'));
    if (again) again.focus({ preventScroll: true });
  }
  // Width changes (open transition, drag-resize) re-render the signal chart
  // so its text descale always matches the real width — see _miniChartResizeObs.
  if (_miniChartResizeObs && !body._miniObserved) {
    _miniChartResizeObs.observe(body);
    body._miniObserved = true;
  }
}

// --- styled delete confirmation (replaces the native confirm()) --------
function showDeleteDialog(cfg) {
  closeDeleteDialog();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const overlay = document.createElement('div');
  overlay.className = 'sc-modal-overlay';
  overlay.id = 'sc-delete-modal';
  overlay._configId = cfg.id;
  overlay.innerHTML = `
    <div class="sc-modal" role="dialog" aria-modal="true" aria-labelledby="sc-modal-title">
      <div class="sc-modal-title" id="sc-modal-title">Delete strategy</div>
      <div class="sc-modal-body">Delete “<b>${esc(cfg.name)}</b>”? This can’t be undone.</div>
      <div class="sc-modal-actions">
        <button type="button" class="sc-modal-btn" data-sc-cancel>Cancel</button>
        <button type="button" class="sc-modal-btn danger" data-sc-confirm>Delete</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const cancel = overlay.querySelector('[data-sc-cancel]');
  if (cancel) cancel.focus();
}
function closeDeleteDialog() {
  const m = document.getElementById('sc-delete-modal');
  if (m) m.remove();
}

// --- styled unsaved-changes confirmation (panel close with dirty knobs) -
function showUnsavedDialog(type, onSave, onDiscard) {
  closeUnsavedDialog();
  const label = (typeof genBaseName === 'function') ? genBaseName(type) : type;
  const overlay = document.createElement('div');
  overlay.className = 'sc-modal-overlay';
  overlay.id = 'sc-unsaved-modal';
  overlay.innerHTML = `
    <div class="sc-modal" role="dialog" aria-modal="true" aria-labelledby="sc-unsaved-title">
      <div class="sc-modal-title" id="sc-unsaved-title">Save changes?</div>
      <div class="sc-modal-body">You’ve edited the <b>${label}</b> strategy. The base strategy doesn’t persist edits — closing will reset it to defaults. Save your changes as a new strategy first?</div>
      <div class="sc-modal-actions">
        <button type="button" class="sc-modal-btn" data-sc-unsaved-discard>Close</button>
        <button type="button" class="sc-modal-btn primary" data-sc-unsaved-save>Save</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('[data-sc-unsaved-save]').addEventListener('click', () => { closeUnsavedDialog(); if (onSave) onSave(); });
  overlay.querySelector('[data-sc-unsaved-discard]').addEventListener('click', () => { closeUnsavedDialog(); if (onDiscard) onDiscard(); });
  const save = overlay.querySelector('[data-sc-unsaved-save]');
  if (save) save.focus();
}
function closeUnsavedDialog() {
  const m = document.getElementById('sc-unsaved-modal');
  if (m) m.remove();
}

// Esc closes the dialog. Capture phase + stopImmediatePropagation so it wins
// over the strategy-panel's own Esc handler.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (document.getElementById('sc-delete-modal')) { e.stopImmediatePropagation(); closeDeleteDialog(); return; }
  if (document.getElementById('sc-unsaved-modal')) { e.stopImmediatePropagation(); closeUnsavedDialog(); return; }
  if (document.getElementById('custom-builder-modal')) { e.stopImmediatePropagation(); closeCustomBuilder(true); return; }
}, true);

// --- delegated event handling ------------------------------------------
// Hex field in the custom colour popup → live preview when it's a valid colour.
document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'lc-hex') {
    const h = normHex(e.target.value);
    if (h) { applyColorPreview(h); setColorUI(h); }
  }
});


document.addEventListener('click', (e) => {
  const tgt = e.target;
  if (!tgt || !tgt.closest) return;
  // "Save shared strategies" banner — persists the share-link strategies that
  // are currently transient (rendering on the chart but not in localStorage).
  if (tgt.closest('#save-shared-strategies')) { saveSharedStrategies(); return; }
  // Sub-series chip for a saved 9sig → toggle that strategy's own Holding/Target/
  // Cash line (persisted on the config, so it never flips to the canonical base).
  const subChip = tgt.closest('.cfg-sub-chip');
  if (subChip) {
    const cfg = signalChartCfgOf(subChip.getAttribute('data-config-id'));
    const key = subChip.getAttribute('data-config-sub');
    if (cfg && key) {
      cfg.subShown = cfg.subShown || {};
      // Flip from the chip's RENDERED state, not the stored flag — an unset
      // key defaults differently per chip kind (9sig lines start hidden, a
      // custom signal chart starts shown), and the chip already knows which.
      cfg.subShown[key] = subChip.classList.contains('legend-hidden');
      persistSavedConfigs();
      if (typeof render === 'function') render();
    }
    return;
  }
  // Delete-confirmation modal.
  if (tgt.closest('[data-sc-confirm]')) {
    const m = document.getElementById('sc-delete-modal');
    const id = m && m._configId;
    closeDeleteDialog();
    if (id) deleteConfig(id);
    return;
  }
  if (tgt.closest('[data-sc-cancel]')) { closeDeleteDialog(); return; }
  if (tgt.closest('#sc-delete-modal')) { if (!tgt.closest('.sc-modal')) closeDeleteDialog(); return; }
  // Custom line-color popup. Picking a swatch applies it immediately and closes
  // the popup; the hex field still previews live and commits via OK.
  const pop = document.getElementById('line-color-pop');
  const popOpen = pop && !pop.hidden;
  if (tgt.closest('#line-color-trigger')) { popOpen ? closeColorPopup(true) : openColorPopup(); return; }
  if (popOpen) {
    const sw = tgt.closest('#line-color-pop .lc-swatch');
    if (sw) { const c = sw.dataset.color; closeColorPopup(false); commitLineColor(c); return; }
    if (tgt.closest('#lc-ok')) {
      const inp = document.getElementById('lc-hex');
      const hex = normHex(inp && inp.value) || _colorPickerOriginal || activeLineColor();
      closeColorPopup(false);
      commitLineColor(hex);
      return;
    }
    if (tgt.closest('#line-color-pop')) return; // click inside popup (hex field, etc.)
    closeColorPopup(true); // click anywhere outside → cancel + revert
    return;
  }
  // A button among a code strategy's settings, or at the end of a section's name (customActionButtonHtml).
  const cpAct = tgt.closest('[data-cp-act]');
  if (cpAct) {
    const cfg = savedConfigs.find(c => c.id === cpAct.getAttribute('data-cp-cfg')), schema = cfg ? getCustomSchema(cfg) : [];
    const entry = schema[+cpAct.getAttribute('data-cp-act')], k = cpAct.getAttribute('data-cp-act-k');
    const act = entry && (k == null ? entry : (entry.actions || [])[+k]);
    // The panel is drawn again; a button with the focus keeps it there (renderCustomPanelBody).
    if (cfg && act) applyCustomAction(cfg, schema, act);
    return;
  }
  // Bar-preview dropdown for a custom param.
  const cpTrig = tgt.closest('.cp-trigger');
  if (cpTrig) {
    const cfg = savedConfigs.find(c => c.id === cpTrig.getAttribute('data-cp-cfg'));
    const sp = cfg && getCustomSchema(cfg).find(s => s && String(s.id) === cpTrig.getAttribute('data-cp-id'));
    if (cfg && sp) openCustomParamPopup(cpTrig, cfg, sp);
    return;
  }
  // New custom strategy → open the build modal.
  if (tgt.closest('#new-custom-strategy')) { createCustomStrategy(); return; }
  // Sidebar "Edit strategy" → reopen the build modal for the open custom strategy.
  if (tgt.closest('#custom-edit-builder')) {
    if (window._editingConfigId) openCustomBuilder(window._editingConfigId, false);
    return;
  }
  // Build modal: cancel / complete / back / copy prompt / apply.
  if (tgt.closest('[data-builder-cancel]')) { closeCustomBuilder(true); return; }
  if (tgt.closest('[data-builder-complete]')) {
    const cfg = savedConfigs.find(c => c.id === _builderId);
    const d = document.getElementById('builder-desc');
    if (cfg) { cfg.desc = d ? d.value : ''; persistSavedConfigs(); }
    _builderPhase = 'generate';
    renderCustomBuilder();
    return;
  }
  if (tgt.closest('[data-builder-back]')) {
    const cfg = savedConfigs.find(c => c.id === _builderId);
    const c = document.getElementById('builder-code');
    if (cfg && c) { cfg.code = c.value; persistSavedConfigs(); } // keep the draft
    _builderPhase = 'describe';
    renderCustomBuilder();
    return;
  }
  const bCopy = tgt.closest('[data-builder-copy]');
  if (bCopy) {
    const cfg = savedConfigs.find(c => c.id === _builderId);
    const promptText = buildCustomPrompt(cfg ? cfg.desc : '');
    const done = () => {
      bCopy.textContent = 'Copied ✓ — paste into ChatGPT / Claude';
      bCopy.classList.add('flash-success');
      setTimeout(() => { if (bCopy.isConnected) { bCopy.textContent = 'Copy prompt for ChatGPT / Claude'; bCopy.classList.remove('flash-success'); } }, 2400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(promptText).then(done).catch(() => window.prompt('Copy this prompt:', promptText));
    else window.prompt('Copy this prompt:', promptText);
    return;
  }
  if (tgt.closest('[data-builder-apply]')) {
    const cfg = savedConfigs.find(c => c.id === _builderId);
    const c = document.getElementById('builder-code');
    if (!cfg || !c) return;
    cfg.code = c.value;
    persistSavedConfigs();
    const id = cfg.id, isNew = _builderIsNew;
    closeCustomBuilder(false);
    if (typeof render === 'function') render();                      // schedules the sandboxed run
    // A new strategy's panel opens at the default quarter of the page, however
    // wide an earlier panel was dragged (js/controls.js's resetPanelWidth).
    if (isNew && typeof resetPanelWidth === 'function') resetPanelWidth();
    if (typeof openCustomPanel === 'function') openCustomPanel(id);  // sidebar shows the line/log (or an error) when it returns
    return;
  }

  // In-sidebar save bar.
  const savenew = e.target.closest('[data-sc-savenew]');
  if (savenew) { saveConfigFromType(savenew.getAttribute('data-sc-savenew')); return; }
  const reset = e.target.closest('[data-sc-reset]');
  if (reset) { resetPanelToDefaults(reset.getAttribute('data-sc-reset')); return; }
  const resetCustom = e.target.closest('[data-custom-reset]');
  if (resetCustom) { resetCustomToDefaults(resetCustom.getAttribute('data-custom-reset')); return; }
  // Fit: the button opens the map of the key's settings, as Map in the Fit window did (the user, 2026-11-27: "when
  // clicking on fit, directly open map window as if I clicked map battom from fit modal").
  const fitBtn = e.target.closest('[data-fit-key]');
  if (fitBtn) { openMapWindow(fitBtn.getAttribute('data-fit-key')); return; }

  // Parameters-panel config pills.
  const pill = e.target.closest('.saved-config-pill');
  if (!pill) return;
  const id = pill.dataset.configId;
  if (e.target.closest('.sc-drag'))   return; // drag handle: reorder only, never toggle
  if (e.target.closest('.info-icon')) return; // a tip is read, on a phone by a tap
  if (e.target.closest('.sc-edit'))   { openConfigForEdit(id); return; }
  if (e.target.closest('.sc-delete')) {
    const cfg = savedConfigs.find(c => c.id === id);
    if (cfg) showDeleteDialog(cfg);
    return;
  }
  // Like the top legend chips: clicking anywhere else on the pill — including
  // the name — toggles the line's visibility. Names are auto-derived from the
  // strategy's parameters, so there's nothing to rename.
  toggleConfigVisibility(id);
});
