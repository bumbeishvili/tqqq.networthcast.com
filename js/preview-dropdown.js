// Preview dropdowns for the 9sig panel.
//
// Each listed <select> is replaced by a custom trigger button + popup. When
// the popup opens, every option value is run through the 9sig simulation —
// holding ALL other params at their current UI values — and the final
// portfolio value is drawn as a proportional bar next to the option. That
// lets the user scan a whole selector's range and pick the value (or value
// range) that performs best, without changing one knob at a time.
//
// The native <select> stays in the DOM (hidden) as the single source of
// truth. Picking a row writes the value back to it and dispatches 'change',
// so all existing wiring (render, save, share, restore) is untouched.

(function () {
  // Every previewable <select>, with how its option value overrides the right
  // strategy's param bag. `kind` picks the simulation engine:
  //   '9sig' → simulate(), final = log total
  //   'sma'  → simulateSMA(), final = smaPoints value
  //   'bh'   → Buy & Hold; all four underlyings' finals come from ONE 9sig sim
  //            (no per-option resim), so no `apply` is needed.
  // `name` is the setting's name in the Fit summary (js/saved-configs.js
  // nativeFitJob); `fit: false` keeps a cost or execution setting (trading
  // cost, cash interest, settlement days, the rebalance point) out of the search.
  const PREVIEW_SELECTS = {
    'select-9sig-cash':       { kind: '9sig', name: 'Entry cash share', apply: (p, v) => { p.cashPct = (+v || 0) / 100; } },
    'select-9sig-underlying': { kind: '9sig', name: 'Fund', apply: (p, v) => { p.underlyingCol = ulColFromVal(v); } },
    'select-9sig-cashrate':   { kind: '9sig', name: 'Cash interest', fit: false, apply: (p, v) => { p.cashRate = (+v || 0) / 100; } },
    'select-9sig-period':     { kind: '9sig', name: 'Rebalance every', apply: (p, v) => { p.rebalancePeriod = v; } },
    'select-9sig-growth':     { kind: '9sig', name: 'Target growth', apply: (p, v) => { p.qGrowth = (+v || 0) / 100; } },
    'select-9sig-crashdrop':  { kind: '9sig', name: "Crash hold after a fall of", off: '100', apply: (p, v) => { p.crashDropPct = +v; } },
    'select-9sig-crashwin':   { kind: '9sig', name: 'Crash high over the past', needs: 'select-9sig-crashdrop', apply: (p, v) => { p.crashLookbackMonths = +v; } },
    'select-9sig-spike':      { kind: '9sig', name: 'Rally gain that takes profits', off: '0', apply: (p, v) => { p.spikeTriggerPct = +v; } },
    'select-9sig-buypower':   { kind: '9sig', name: 'Largest buy, share of cash', apply: (p, v) => { p.buyThrottlePct = +v; } },
    'select-9sig-park-asset': { kind: '9sig', name: 'Cash held in', apply: (p, v) => { p.parkAsset = v; } },
    'select-9sig-deploy':     { kind: '9sig', name: 'Contributions straight into stock', off: '0', apply: (p, v) => { p.contribDeployPct = (+v || 0) / 100; } },
    'select-9sig-target-compound': { kind: '9sig', name: 'Target grows from', apply: (p, v) => { p.targetFromPrevTarget = v === 'target'; } },
    'select-9sig-rebalance-point': { kind: '9sig', name: 'Rebalance point', fit: false, apply: (p, v) => { p.rebalPct = +v || 0; } },
    'select-9sig-spike-target': { kind: '9sig', name: 'Stock share after profits', needs: 'select-9sig-spike', apply: (p, v) => { p.spikeResetPct = v; } },
    'select-9sig-cost':       { kind: '9sig', name: 'Trading cost', fit: false, apply: (p, v) => { p.tradeCostPct = +v || 0; } },
    'select-bh-underlying':   { kind: 'bh' },
    'select-sma-underlying':  { kind: 'sma', name: 'Fund bought', apply: (p, v) => { p.underlyingCol = ulColFromVal(v); } },
    'select-sma-asset':       { kind: 'sma', name: 'Signal from', apply: (p, v) => { p.smaAsset = v; } },
    'select-sma-window':      { kind: 'sma', name: 'Average window', apply: (p, v) => { p.smaWindow = +v; } },
    'select-sma-cashrate':    { kind: 'sma', name: 'Cash interest', fit: false, apply: (p, v) => { p.cashRate = (+v || 0) / 100; } },
    'select-sma-entry-buf':   { kind: 'sma', name: 'Buy buffer', off: '0', apply: (p, v) => { p.entryBufferPct = +v; } },
    'select-sma-exit-buf':    { kind: 'sma', name: 'Sell buffer', off: '0', apply: (p, v) => { p.exitBufferPct = +v; } },
    'select-sma-rsi-oh':      { kind: 'sma', name: 'RSI sell level', off: '0', apply: (p, v) => { p.rsiOverheatThreshold = +v; } },
    'select-sma-rsi-cool':    { kind: 'sma', name: 'RSI buy-back level', off: '0', apply: (p, v) => { p.rsiCoolThreshold = +v; } },
    'select-sma-out-asset':   { kind: 'sma', name: 'Held when out', apply: (p, v) => { p.outAsset = v; } },
    'select-sma-dca-in':      { kind: 'sma', name: 'Ease in over', off: '0', apply: (p, v) => { p.dcaInMonths = +v; } },
    'select-sma-dca-to-out':  { kind: 'sma', name: 'Ease out over', off: '0', apply: (p, v) => { p.dcaToOutMonths = +v; } },
    'select-sma-bg-gtfo':     { kind: 'sma', name: 'Bubble brake level', off: '0', apply: (p, v) => { p.bgGtfoPct = +v; } },
    'select-sma-bg-asset':    { kind: 'sma', name: 'Bubble brake reads', needs: 'select-sma-bg-gtfo', apply: (p, v) => { p.bgAsset = v; } },
    'select-sma-bg-window':   { kind: 'sma', name: 'Bubble brake average', needs: 'select-sma-bg-gtfo', apply: (p, v) => { p.bgWindow = +v; } },
    'select-sma-cost':        { kind: 'sma', name: 'Trading cost', fit: false, apply: (p, v) => { p.tradeCostPct = +v; } },
    'select-sma-rsi-oh-window':   { kind: 'sma', name: 'RSI sell window', needs: 'select-sma-rsi-oh', apply: (p, v) => { p.rsiOhWindow = +v; } },
    'select-sma-rsi-cool-window': { kind: 'sma', name: 'RSI buy-back window', needs: 'select-sma-rsi-cool', apply: (p, v) => { p.rsiCoolWindow = +v; } },
    'select-sma-confirm-buy':     { kind: 'sma', name: 'Buy confirmation', off: '0', apply: (p, v) => { p.confirmBuySteps = +v; } },
    'select-sma-confirm-sell':    { kind: 'sma', name: 'Sell confirmation', off: '0', apply: (p, v) => { p.confirmSellSteps = +v; } },
    'select-sma-settle':          { kind: 'sma', name: 'Settlement days', fit: false, apply: (p, v) => { p.settleDays = +v; } },
  };
  const PREVIEW_SELECT_IDS = Object.keys(PREVIEW_SELECTS);

  // Shared base params (initial / monthly / raise / window), incl. the
  // "enter at quarter start" entry shift — mirrors chart.js render(). Also
  // mirrors render()'s exact-day override handling (js/date-picker.js) so a
  // preview bar reflects what you'd ACTUALLY get, not the quarter-snapped
  // number, whenever an override is active.
  // period: { entryIdx, exitIdx } in place of the chart's Entry and Exit, on
  // quarter ends, or on the exact days it holds (entryDay, exitDay; the map's
  // years and days, js/saved-configs.js fitPeriodOf): the params as they would
  // be with the sliders moved there and those days picked.
  // { chart: true } keeps the chart's own Entry and Exit. period.money
  // { initial, monthly }: the map's own money in place of the chart's, the
  // same amount every month and no transaction history ("Fit money" there).
  function readBaseParams(period) {
    const moved = period && !period.chart, own = period ? period.money : null;
    let entryIdx = moved ? period.entryIdx : +document.getElementById('slider-entry').value;
    let exitIdx  = moved ? period.exitIdx : +document.getElementById('slider-exit').value;
    const maxIdx = quarterlyData.length - 1;
    if (!Number.isFinite(entryIdx) || entryIdx < 0) entryIdx = 0;
    if (!Number.isFinite(exitIdx)  || exitIdx  < 0) exitIdx  = maxIdx;
    if (entryIdx > maxIdx) entryIdx = maxIdx;
    if (exitIdx  > maxIdx) exitIdx  = maxIdx;
    const simEntryIdx = entryIdx > 0 ? entryIdx - 1 : entryIdx;
    let entryOverride = moved ? period.entryDay || '' : (document.getElementById('entry-exact-date') || {}).value || '';
    let exitOverride  = moved ? period.exitDay || ''  : (document.getElementById('exit-exact-date')  || {}).value || '';
    if (entryOverride && (!dailyDateToIdx || !dailyDateToIdx.has(entryOverride))) entryOverride = '';
    if (exitOverride  && (!dailyDateToIdx || !dailyDateToIdx.has(exitOverride)))  exitOverride  = '';
    if (entryOverride && exitOverride && entryOverride >= exitOverride) { entryOverride = ''; exitOverride = ''; }
    // A real uploaded transaction history (js/transactions.js) overrides the
    // Initial Investment slider and hands every preview its own real
    // contribution schedule — mirrors render()'s same override in chart.js
    // (including the entry-aware re-derivation via txEffectiveForEntry), so
    // a bar preview never reads a different "initial"/contribution reality
    // than what the main line is actually showing.
    const _entryDateForSim = entryOverride || (quarterlyData[simEntryIdx] && quarterlyData[simEntryIdx][0]) || null;
    let txEff = null;
    if (!own && window._txSchedule && typeof txEffectiveForEntry === 'function') {
      const _rate = (typeof sliderToRate === 'function' ? sliderToRate(+document.getElementById('slider-rate').value) : 0) / 100;
      txEff = txEffectiveForEntry(window._txSchedule, _entryDateForSim, _rate);
    }
    return {
      initial:     own ? own.initial : txEff ? txEff.initial : sliderToInitial(+document.getElementById('slider-initial').value),
      monthly:     own ? own.monthly : sliderToMonthly(+document.getElementById('slider-monthly').value),
      annualRaise: own ? 0 : +document.getElementById('slider-raise').value / 100,
      schedule:    txEff ? txEff.schedule : undefined,
      simEntryIdx,
      exitIdx,
      entryDateOverride: entryOverride || (quarterlyData[simEntryIdx] && quarterlyData[simEntryIdx][0]) || null,
      exitDateOverride:  exitOverride  || (quarterlyData[exitIdx]    && quarterlyData[exitIdx][0])    || null,
      hasExactOverride: !!(entryOverride || exitOverride),
    };
  }
  const _num = (id, d) => { const el = document.getElementById(id); const n = el ? +el.value : NaN; return Number.isFinite(n) ? n : d; };
  const _str = (id, d) => { const el = document.getElementById(id); return el && el.value != null ? el.value : d; };

  function read9sigParams(period) {
    return Object.assign(readBaseParams(period), {
      baselineRate:  sliderToRate(+document.getElementById('slider-rate').value) / 100,
      cashRate:      _num('select-9sig-cashrate', 0) / 100,
      underlyingCol: ulColFromVal(_str('select-9sig-underlying', 'tqqq')),
      rebalancePeriod: _str('select-9sig-period', 'quarterly'),
      rebalPct: _num('select-9sig-rebalance-point', 0),
      // The other ~11 select-9sig-* knobs — was a third hand-typed copy of the
      // same field list as js/chart.js's sigOpts / js/analytics.js's
      // _underlyingAndGrowth, now the shared read9sigBaseOpts() all three call.
    }, (typeof read9sigBaseOpts === 'function' ? read9sigBaseOpts() : {}));
  }

  function readSmaParams(period) {
    return Object.assign(readBaseParams(period), {
      cashRate:      _num('select-sma-cashrate', 0) / 100,
      underlyingCol: (function () { const v = _str('select-sma-underlying', 'tqqq'); return v === 'qqq' ? 2 : v === 'spy' ? 3 : v === 'qld' ? 4 : v === 'sso' ? 5 : v === 'spxl' ? 6 : v === 'sqqq' ? 7 : v === 'gld' ? 8 : v === 'soxl' ? 9 : v === 'soxx' ? 10 : v === 'soxs' ? 11 : v === 'psq' ? 12 : v === 'qid' ? 13 : v === 'brkb' ? 14 : 1; })(),
      smaAsset:      _str('select-sma-asset', 'qqq'),
      smaWindow:     _num('select-sma-window', 200),
      // The other ~17 select-sma-* knobs — was a third hand-typed copy of the
      // same field list as js/chart.js's smaOpts / js/analytics.js's
      // _smaParamsForAnalytics, now the shared readSmaBaseOpts() all three call.
    }, (typeof readSmaBaseOpts === 'function' ? readSmaBaseOpts() : {}));
  }

  function nineSigRun(p) {
    let _qd;
    if (p.rebalPct > 0 && typeof buildEnvelopeQData === 'function' && typeof PERIOD_DAYS !== 'undefined') {
      const pd = PERIOD_DAYS[p.rebalancePeriod] || 63;
      const off = Math.round(p.rebalPct / 100 * (pd - 1));
      const q = buildEnvelopeQData(p.rebalancePeriod, off, p.entryDateOverride, p.exitDateOverride);
      if (q && q.length >= 2) _qd = q;
    }
    // Exact-day override qData — only when the rebalance-point path above
    // hasn't already claimed one (that path is itself already anchored at
    // p.entryDateOverride/p.exitDateOverride, so it's automatically exact too).
    if (!_qd && p.hasExactOverride && typeof buildExactRangeQData === 'function') {
      const q2 = buildExactRangeQData(p.rebalancePeriod, p.entryDateOverride, p.exitDateOverride);
      if (q2 && q2.length >= 2) _qd = q2;
    }
    return simulate(p.initial, p.monthly, p.cashRate, p.simEntryIdx, p.exitIdx, p.annualRaise, {
      schedule: p.schedule,
      ...(_qd ? { qData: _qd } : {}),
      ...(p.hasExactOverride ? { entryDateOverride: p.entryDateOverride, exitDateOverride: p.exitDateOverride } : {}),
      qGrowth: p.qGrowth, underlyingCol: p.underlyingCol, crashDropPct: p.crashDropPct,
      crashLookbackMonths: p.crashLookbackMonths, spikeTriggerPct: p.spikeTriggerPct,
      rebalancePeriod: p.rebalancePeriod, cashPct: p.cashPct, contribDeployPct: p.contribDeployPct,
      targetFromPrevTarget: p.targetFromPrevTarget,
      buyThrottlePct: p.buyThrottlePct, parkAsset: p.parkAsset, spikeResetPct: p.spikeResetPct, tradeCostPct: p.tradeCostPct, baselineRate: p.baselineRate, skipBH: true,
    });
  }
  const nineSigFinalOf = (r) => (r.log && r.log.length) ? r.log[r.log.length - 1].total : 0;
  function nineSigFinal(p) { return nineSigFinalOf(nineSigRun(p)); }
  // emitDD: the dense holdings the daily drawdown reads (the Fit search wants
  // them; a bar preview needs only the final value).
  function smaRun(p, emitDD) {
    return simulateSMA(p.initial, p.monthly, p.cashRate, p.simEntryIdx, p.exitIdx, p.annualRaise, {
      schedule: p.schedule, emitDD: !!emitDD,
      smaAsset: p.smaAsset, smaWindow: p.smaWindow, underlyingCol: p.underlyingCol,
      entryBufferPct: p.entryBufferPct, exitBufferPct: p.exitBufferPct,
      rsiOverheatThreshold: p.rsiOverheatThreshold, rsiCoolThreshold: p.rsiCoolThreshold,
      outAsset: p.outAsset, dcaInMonths: p.dcaInMonths, dcaToOutMonths: p.dcaToOutMonths,
      bgGtfoPct: p.bgGtfoPct, bgAsset: p.bgAsset, bgWindow: p.bgWindow, tradeCostPct: p.tradeCostPct,
      rsiOhWindow: p.rsiOhWindow, rsiCoolWindow: p.rsiCoolWindow,
      rebalanceCheck: p.rebalanceCheck, confirmBuySteps: p.confirmBuySteps, confirmSellSteps: p.confirmSellSteps, settleDays: p.settleDays,
      ...(p.hasExactOverride ? { entryDateOverride: p.entryDateOverride, exitDateOverride: p.exitDateOverride } : {}),
    });
  }
  const smaFinalOf = (r) => (r.smaPoints && r.smaPoints.length) ? r.smaPoints[r.smaPoints.length - 1].value : 0;
  function smaFinal(p) { return smaFinalOf(smaRun(p)); }
  // A panel's params with some of its selects at other values (each select's own `apply`).
  function withValues(base, values) {
    const p = Object.assign({}, base);
    for (const id in values) PREVIEW_SELECTS[id].apply(p, values[id]);
    return p;
  }
  // The Fit search's hooks for the built-in panels (js/saved-configs.js
  // nativeFitJob): the selects it may change, their names, the panel's params
  // as they stand (the chart's window, money and transactions, as the bar
  // previews read them), and one run's final value and max drawdown, measured
  // at every daily close as the chart's own drawdown is (js/chart.js).
  window.previewFit = {
    // A panel's settings, each with whether Fit tunes it unless the user freezes it.
    settings: (kind) => PREVIEW_SELECT_IDS.filter(id => PREVIEW_SELECTS[id].kind === kind).map(id => ({ id, fit: PREVIEW_SELECTS[id].fit !== false })),
    name: (id) => PREVIEW_SELECTS[id].name,
    // For Fit's "fewest settings": the value that switches a setting's rule off, and the rule's setting a setting belongs to.
    off: (id) => PREVIEW_SELECTS[id].off,
    needs: (id) => PREVIEW_SELECTS[id].needs,
    // period: the Fit window's years in place of the chart's Entry and Exit (readBaseParams).
    base: (kind, period) => kind === 'sma' ? readSmaParams(period) : read9sigParams(period),
    // What a run's result stands on besides the settings in `values`, as text: the panel's params
    // with those set. Runs with the same stamp and settings give the same result (the kept runs).
    stamp: (kind, base, values) => JSON.stringify(withValues(base, values)),
    measure(kind, base, values) {
      const p = withValues(base, values);
      if (kind === 'sma') {
        const r = smaRun(p, true);
        return { final: smaFinalOf(r), dd: computeDailyMaxDrawdownMulti(r.ddControls, daily).pct };
      }
      const r = nineSigRun(p), fund = String(values['select-9sig-underlying'] || _str('select-9sig-underlying', 'tqqq'));
      return { final: nineSigFinalOf(r), dd: computeDailyMaxDrawdown(nineSigDDControls(r.log), daily, fund).pct };
    },
  };
  // One 9sig sim (no skipBH) yields every Buy & Hold line at once.
  // period: as for readBaseParams.
  function bhRun(period) {
    const p = read9sigParams(period);
    let _qd;
    if (p.hasExactOverride && typeof buildExactRangeQData === 'function') {
      const q2 = buildExactRangeQData(p.rebalancePeriod, p.entryDateOverride, p.exitDateOverride);
      if (q2 && q2.length >= 2) _qd = q2;
    }
    return simulate(p.initial, p.monthly, p.cashRate, p.simEntryIdx, p.exitIdx, p.annualRaise, {
      schedule: p.schedule,
      ...(_qd ? { qData: _qd } : {}),
      ...(p.hasExactOverride ? { entryDateOverride: p.entryDateOverride, exitDateOverride: p.exitDateOverride } : {}),
      qGrowth: p.qGrowth, underlyingCol: p.underlyingCol, crashDropPct: p.crashDropPct,
      crashLookbackMonths: p.crashLookbackMonths, spikeTriggerPct: p.spikeTriggerPct,
      rebalancePeriod: p.rebalancePeriod, cashPct: p.cashPct, contribDeployPct: p.contribDeployPct,
      buyThrottlePct: p.buyThrottlePct, parkAsset: p.parkAsset, baselineRate: p.baselineRate,
    });
  }
  const lastVal = (arr) => (arr && arr.length) ? arr[arr.length - 1].value : 0;
  // Buy & hold TQQQ over a period, with the chart's money or the map's own: its final value, and its max drawdown
  // revalued at every daily close, as the chart's own Buy & Hold TQQQ line measures it. The
  // settings map marks it (js/settings-map.js).
  function bhTqqq(period) {
    const points = bhRun(period).bhPoints || [];
    return { final: lastVal(points), dd: computeDailyMaxDrawdown(points.map(pt => ({ date: pt.date, shares: pt.shares, cash: 0 })), daily, 'tqqq').pct };
  }
  function bhFinals(period) {
    const r = bhRun(period);
    return { tqqq: lastVal(r.bhPoints), qqq: lastVal(r.qqqPoints), spy: lastVal(r.spyPoints), qld: lastVal(r.qldPoints), sso: lastVal(r.ssoPoints), spxl: lastVal(r.spxlPoints), sqqq: lastVal(r.sqqqPoints), gld: lastVal(r.gldPoints), soxl: lastVal(r.soxlPoints), soxx: lastVal(r.soxxPoints), soxs: lastVal(r.soxsPoints), psq: lastVal(r.psqPoints), qid: lastVal(r.qidPoints), brkb: lastVal(r.brkbPoints) };
  }

  // Final values for every option of `select`, by its preview kind.
  function totalsFor(select) {
    const spec = PREVIEW_SELECTS[select.id];
    const opts = Array.from(select.options);
    if (spec.kind === 'bh') {
      const f = bhFinals();
      return opts.map(o => f[o.value] || 0);
    }
    const read = spec.kind === 'sma' ? readSmaParams : read9sigParams;
    const run  = spec.kind === 'sma' ? smaFinal : nineSigFinal;
    const base = read();
    return opts.map(o => {
      const p = Object.assign({}, base);
      try { spec.apply(p, o.value); return run(p); } catch (e) { return 0; }
    });
  }

  // ---- popup singleton ----------------------------------------------------
  let openState = null; // { select, popup, trigger }

  function closePopup() {
    if (!openState) return;
    openState.popup.remove();
    openState.trigger.classList.remove('pdrop-open');
    openState = null;
    document.removeEventListener('mousedown', onDocDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onReposition);
    window.removeEventListener('scroll', onScroll, true);
  }
  // Position the fixed popup under (or above) its trigger, clamped to the
  // viewport. Called on open and again whenever the page/panel scrolls or
  // resizes, so the popup stays glued to the trigger instead of closing.
  function positionPopup(popup, trigger) {
    const r = trigger.getBoundingClientRect();
    const pw = Math.max(r.width, 260);
    let left = r.left;
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - 8 - pw;
    if (left < 8) left = 8;
    popup.style.left = left + 'px';
    popup.style.minWidth = pw + 'px';
    popup.style.top = '';
    popup.style.bottom = '';
    const maxH = 340;
    const below = window.innerHeight - r.bottom - 8;
    if (below < 180 && r.top > below) {
      popup.style.bottom = (window.innerHeight - r.top + 4) + 'px';
      popup.style.maxHeight = Math.min(maxH, r.top - 8) + 'px';
    } else {
      popup.style.top = (r.bottom + 4) + 'px';
      popup.style.maxHeight = Math.min(maxH, below) + 'px';
    }
  }
  // On page/panel scroll, keep the popup glued to its trigger rather than
  // closing it (a wheel gesture over a non-scrollable popup scrolls the
  // panel behind it, which used to dismiss the popup on the first scroll).
  // The popup's own internal list scroll is ignored. Close only if the
  // trigger has scrolled out of view entirely.
  function onScroll(e) {
    if (!openState) return;
    if (e.target === openState.popup || (openState.popup.contains && openState.popup.contains(e.target))) return;
    const r = openState.trigger.getBoundingClientRect();
    const offscreen = r.bottom < 0 || r.top > window.innerHeight || (r.width === 0 && r.height === 0);
    if (offscreen) { closePopup(); return; }
    positionPopup(openState.popup, openState.trigger);
  }
  function onReposition() {
    if (openState) positionPopup(openState.popup, openState.trigger);
  }
  function onDocDown(e) {
    if (openState && !openState.popup.contains(e.target) && e.target !== openState.trigger && !openState.trigger.contains(e.target)) {
      closePopup();
    }
  }
  function onKeyDown(e) { if (e.key === 'Escape') closePopup(); }

  function optionText(select, value) {
    const o = Array.from(select.options).find(o => o.value === value);
    return o ? o.textContent : value;
  }

  function openPopup(select, trigger) {
    if (openState && openState.select === select) { closePopup(); return; }
    closePopup();
    const popup = document.createElement('div');
    popup.className = 'pdrop-popup';
    // Build a row per option immediately (bars filled after compute).
    const opts = Array.from(select.options);
    popup.innerHTML = `<div class="pdrop-head">final value if chosen</div>` + opts.map(o =>
      `<div class="pdrop-row${o.value === select.value ? ' selected' : ''}" data-value="${o.value}">
         <span class="pdrop-rlabel">${o.textContent}</span>
         <span class="pdrop-track"><span class="pdrop-fill"></span></span>
         <span class="pdrop-rval">…</span>
       </div>`).join('');
    document.body.appendChild(popup);

    // Lock every row's label column to the widest label so all bar tracks
    // line up (each row is its own grid, so without this they'd size apart).
    let maxLabelW = 0;
    popup.querySelectorAll('.pdrop-rlabel').forEach(el => { maxLabelW = Math.max(maxLabelW, el.offsetWidth); });
    if (maxLabelW > 0) popup.style.setProperty('--pdrop-label-w', Math.ceil(maxLabelW) + 'px');

    // Position under (or above) the trigger, clamped to the viewport.
    positionPopup(popup, trigger);

    trigger.classList.add('pdrop-open');
    openState = { select, popup, trigger };

    // Row click → write back to the native select.
    popup.addEventListener('click', (e) => {
      const row = e.target.closest('.pdrop-row');
      if (!row) return;
      pickValue(select, row.dataset.value);
      closePopup();
    });

    // Scroll the selected row into view within the popup's own scroll only,
    // so we never nudge an ancestor (which the scroll handler would react to).
    const sel = popup.querySelector('.pdrop-row.selected');
    if (sel) {
      const target = sel.offsetTop - (popup.clientHeight - sel.offsetHeight) / 2;
      popup.scrollTop = Math.max(0, target);
    }

    document.addEventListener('mousedown', onDocDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onScroll, true);

    // Compute totals after the popup paints so the click feels instant.
    setTimeout(() => {
      if (!openState || openState.popup !== popup) return; // closed/changed
      let totals;
      try { totals = totalsFor(select); } catch (e) { return; }
      const rows = Array.from(popup.querySelectorAll('.pdrop-row'));
      const maxT = Math.max(0, ...totals);
      // Highlight EVERY row tied for the top, not just the first. Ties are
      // judged on the shown value so the colouring always matches what the
      // user reads — if two bars display the same number, both go green.
      const maxLabel = fmt(Math.round(maxT));
      // Plateau detection: mark rows as "same as above" ONLY when they're part
      // of a genuine flat run (3+ consecutive identical values) — e.g. a
      // bubble-insurance threshold too high to ever trigger across a whole
      // range. A lone duplicate (just two equal adjacent rows) isn't a plateau
      // and a solitary "=" reads as a glitch, so it's left unmarked.
      const labels = totals.map(t => fmt(Math.round(t)));
      const isPlateauRepeat = new Array(labels.length).fill(false);
      for (let a = 0; a < labels.length;) {
        let b = a;
        while (b + 1 < labels.length && labels[b + 1] === labels[a]) b++;
        if (b - a + 1 >= 3) for (let k = a + 1; k <= b; k++) isPlateauRepeat[k] = true;
        a = b + 1;
      }
      rows.forEach((row, i) => {
        const t = totals[i];
        const pct = maxT > 0 ? Math.max(1.5, (t / maxT) * 100) : 0;
        const fill = row.querySelector('.pdrop-fill');
        const val  = row.querySelector('.pdrop-rval');
        fill.style.width = pct + '%';
        val.textContent = labels[i];
        if (maxT > 0 && labels[i] === maxLabel) row.classList.add('best');
        row.classList.toggle('pdrop-repeat', isPlateauRepeat[i]);
      });
    }, 0);
  }

  // Update the trigger's displayed label from the select's current value.
  // The trigger is re-found from the select's wrapper so this is robust to
  // panel rebuilds that move the nodes around.
  function syncTrigger(select) {
    const wrap = select.closest('.pdrop');
    const trigger = wrap && wrap.querySelector('.pdrop-trigger');
    if (!trigger) return;
    const labelEl = trigger.querySelector('.pdrop-trigger-label');
    if (labelEl) labelEl.textContent = optionText(select, select.value);
  }

  // Set a select's value durably: update both the property AND the `selected`
  // attribute so the choice survives DOM moves (re-inserting a <select> whose
  // option still carries the original `selected` attribute can otherwise snap
  // it back to that default).
  function setSelectValue(select, v) {
    select.value = v;
    Array.from(select.options).forEach(o => {
      if (o.value === v) o.setAttribute('selected', '');
      else o.removeAttribute('selected');
    });
  }
  // A choice made for a select, as a click on a popup's row makes it, and as a
  // Freeze list's dropdown makes it (js/saved-configs.js setFitSettingValue):
  // set durably, then announced. render() (via the change handler) rebuilds
  // the panel, which moves the <select>; renderStrategyPanelBody snapshots +
  // restores the value across that move, so it sticks. The trigger label is
  // synced last.
  function pickValue(select, v) {
    if (select.value === v) return;
    setSelectValue(select, v);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    syncTrigger(select);
  }
  window.pickPreviewValue = pickValue;

  // Wrap one native select with a trigger button. The select stays in the
  // DOM (hidden) and authoritative.
  function enhance(select) {
    if (!select || select.dataset.pdropEnhanced) return;
    select.dataset.pdropEnhanced = '1';

    const wrap = document.createElement('span');
    wrap.className = 'pdrop';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pdrop-trigger inline-select';
    trigger.innerHTML = `<span class="pdrop-trigger-label"></span><span class="pdrop-caret">▾</span>`;

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(trigger);
    select.classList.add('pdrop-native-hidden');

    syncTrigger(select);
    trigger.addEventListener('click', (e) => { e.preventDefault(); openPopup(select, trigger); });
    // Keep the trigger text in sync if the value changes elsewhere (URL
    // restore, analytics dispatch, panel rebuild, etc.).
    select.addEventListener('change', () => syncTrigger(select));
  }

  // Copying settings sentences: left to the browser, each dropdown copies as
  // its hidden select, its label and its caret on lines of their own. A
  // selection holding a dropdown copies as the sentences read instead: each
  // dropdown as its current value, one line per sentence, no ⓘ marks.
  const LINE_TAGS = /^(DIV|P|LI|TR|H[1-6]|SECTION|ARTICLE|UL|OL|TABLE)$/;
  // A cloned select keeps its options' markup, not the live choice, so the
  // value is read from the page's own select when it has an id.
  function selectedText(select) {
    const live = select.id ? document.getElementById(select.id) : null;
    const s = live && live.tagName === 'SELECT' ? live : select;
    const o = s.options[s.selectedIndex];
    return o ? o.text : '';
  }
  function sentenceText(node, out) {
    node.childNodes.forEach(n => {
      if (n.nodeType === Node.TEXT_NODE) { out.push(n.nodeValue.replace(/\s+/g, ' ')); return; }
      if (n.nodeType !== Node.ELEMENT_NODE || n.matches('.info-icon, .pdrop-caret, script, style, [hidden]')) return;
      if (n.matches('.pdrop-trigger')) { const label = n.querySelector('.pdrop-trigger-label'); out.push((label || n).textContent); return; }
      if (n.tagName === 'SELECT') { if (!n.classList.contains('pdrop-native-hidden')) out.push(selectedText(n)); return; }
      if (n.tagName === 'BR') { out.push('\n'); return; }
      if (n.tagName === 'TD' || n.tagName === 'TH') out.push('\t');
      const line = LINE_TAGS.test(n.tagName);
      if (line) out.push('\n');
      sentenceText(n, out);
      if (line) out.push('\n');
    });
  }
  document.addEventListener('copy', (e) => {
    const sel = window.getSelection();
    if (!e.clipboardData || !sel || sel.isCollapsed || !sel.rangeCount) return;
    const frag = sel.getRangeAt(0).cloneContents();
    if (!frag.querySelector('.pdrop-trigger, select')) return;
    const out = [];
    sentenceText(frag, out);
    const text = out.join('').split('\n')
      .map(l => l.replace(/[  ]+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim())
      .filter(l => l)
      .join('\n');
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
  });

  function init() {
    PREVIEW_SELECT_IDS.forEach(id => enhance(document.getElementById(id)));
  }
  // Lets other code (e.g. init.js after URL/localStorage restore, which sets
  // select values WITHOUT dispatching 'change') refresh every trigger label.
  // Buy & hold final values per fund, with the chart's money and period: the
  // Fit search's drawdown hurdle (js/saved-configs.js fitHurdle).
  window.previewBhFinals = bhFinals;
  window.previewBhTqqq = bhTqqq;
  window.refreshPreviewTriggers = function () {
    PREVIEW_SELECT_IDS.forEach(id => { const s = document.getElementById(id); if (s) syncTrigger(s); });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
