// The settings map's scatter (js/settings-map.js): one dot per set of
// settings, its max drawdown across and its CAGR up, with dashed lines through
// the settings as they are that split the plot in four.
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all
// state in one `attrs` object with chainable accessors, _add() so a re-render
// updates elements instead of appending duplicates, width taken from the
// container and redrawn on resize. A map holds thousands of dots, so they go
// on canvases under the SVG, which carries the axes, the marks and the
// pointer. It only draws: what a dot stands for and the tooltip's text belong
// to the caller, which hears about the pointer through onHover / onLeave /
// onPick.
//
//   new SettingsMapChart().container(el).svgHeight(360).data(dots).now({ x, y }).render();
//   dots: [{ id, x, y, size }]   x, y in percent; size 0..1 (bigger = larger dot) or null (a plain small dot)
//
// A map that fills itself is rendered again and again with a few more dots each
// time. Keep each dot's object from one render to the next, in the same order,
// with the new dots at the end: the dots already on a canvas then stay there
// and only what changed is painted (drawDots, SettingsMapDots). Any other data
// is drawn right too, by painting everything again.
//
// Colours come from CSS custom properties on the plot (.settings-map-plot in
// styles.css), read at every render. d3 loads deferred (index.html), so
// nothing here touches it before the first instance is made.
class SettingsMapChart {
  constructor() {
    const attrs = {
      id: 'ID' + Math.floor(Math.random() * 1000000),
      svgWidth: 400,
      svgHeight: 360,
      marginTop: 12,       // half a tick label's height on a phone's larger type, so the top label is whole
      marginBottom: 36,
      marginRight: 10,
      marginLeft: 58,      // the tick labels and, along the edge, the y axis' name
      container: 'body',
      data: null,
      now: null,           // { x, y }: the dashed lines cross here; none without it
      picked: null,        // the picked dot's id: a ring around it
      link: null,          // { x, y }: a second point the picked dot is tied to with a line
      linkLabel: '',       // the name written at that point
      frontier: null,      // [{ x, y }] by x: a step line through them
      tie: null,           // (x) => y, both in percent: a dashed curve across the plot, over the dots (the results as good as the best one)
      tieStep: 2,          // px between the curve's points
      flags: null,         // [{ id, x, y, label, kind }]: named places, each a ring with its name; kind: a class of its own for the two
      xTitle: 'max drawdown',
      yTitle: 'CAGR',
      nowLabel: 'Now',
      betterLabel: 'Better on both',   // in the quarter up and to the left of `now`
      worseLabel: 'Worse on both',     // in the quarter down and to the right
      resetLabel: 'Reset zoom',        // the button in the plot's corner while zoomed in
      emptyText: '',       // shown in place of the plot while there is no dot
      dotRadius: 2,        // px, a dot with no size
      edgeWidth: [0.75, 1.25],   // px, the line around a dot with no size and around a sized one
      sizeRadius: [3.5, 9],   // px, a sized dot at 0 and at 1 (by area)
      hitRadius: 14,       // px around the pointer in which the nearest dot counts
      interactive: true,   // false: a picture alone, with no hover, pick or zoom
      padShare: 0.06,      // empty room around the dots, as a share of their spread
      maxZoom: 80,
      wheelK: 0.002,       // a wheel step scales the view by 2^(-deltaY × wheelK), as the site's other charts do
      onHover: null,       // (dot, event) while the pointer is near a dot
      onLeave: null,       // () when it is near none, or leaves
      onPick: null,        // (dot or null) on a click or tap
      transform: null,     // the zoom's d3 transform; null until the first render
      zoom: null,          // the d3 zoom behaviour, made on the first render
      hovered: null,       // the id of the dot under the pointer
      painted: null,       // what the dots' canvases hold: { frame, marks, count, plain, sized } (drawDots)
      spare: null,         // a canvas the size of the others, never shown: a box that is painted again is painted there first (SettingsMapDots)
      firstRender: true,
      chartWidth: null,
      chartHeight: null,
    };

    this.getState = () => attrs;
    this.setState = (d) => Object.assign(attrs, d);

    // A chainable getter/setter per state key.
    Object.keys(attrs).forEach((key) => {
      this[key] = function (_) {
        if (!arguments.length) return attrs[key];
        attrs[key] = _;
        return this;
      };
    });

    this.initializeEnterExitUpdatePattern();
  }

  render() {
    this.setDynamicContainer();
    this.calculateProperties();
    this.drawCanvasAndSvg();
    this.calculateScales();
    this.draw();
    this.drawPointerLayer();
    return this;
  }

  // Everything that moves with the zoom, without the wiring: what a zoom or a pan redraws.
  draw() {
    this.applyZoom();
    this.drawDots();
    this.drawAxes();
    this.drawNow();
    this.drawFlags();
    this.drawMarks();
    this.drawZoomReset();
    return this;
  }

  calculateProperties() {
    const { marginLeft, marginTop, marginRight, marginBottom, svgWidth, svgHeight } = this.getState();
    this.setState({
      chartWidth: Math.max(0, svgWidth - marginRight - marginLeft),
      chartHeight: Math.max(0, svgHeight - marginBottom - marginTop),
    });
  }

  // Four canvases the size of the plot, one on another, under an SVG the size of the chart. From the
  // back: the ground (the shaded quarters, the grid, the frontier's line), the plain dots, the sized
  // dots, and the tie curve. The dots have canvases to themselves: a map holds a hundred thousand of
  // them and more come every moment, so the ones painted stay and only what changed is painted
  // (drawDots). Setting a canvas' size wipes it, so it is set only when it changes. A canvas the
  // browser lost and gave back is empty: the dots are painted again from nothing.
  drawCanvasAndSvg() {
    const { d3Container, svgWidth, svgHeight, marginLeft, marginTop, chartWidth, chartHeight } = this.getState();
    const plot = d3Container._add('div.settings-map-plot').style('position', 'relative').style('height', svgHeight + 'px');
    const ratio = window.devicePixelRatio || 1, width = Math.round(chartWidth * ratio), height = Math.round(chartHeight * ratio);
    const layer = (name) => {
      const node = plot._add('canvas.settings-map-' + name)
        .style('position', 'absolute').style('left', marginLeft + 'px').style('top', marginTop + 'px')
        .style('width', chartWidth + 'px').style('height', chartHeight + 'px')
        .on('contextrestored', () => { this.setState({ painted: null }); this.draw(); })
        .node();
      if (node.width !== width || node.height !== height) { node.width = width; node.height = height; }
      return node.getContext('2d');
    };
    const layers = { ground: layer('ground'), plain: layer('plain'), sized: layer('sized'), tie: layer('tie') };
    const spare = this.getState().spare || document.createElement('canvas');
    if (spare.width !== width || spare.height !== height) { spare.width = width; spare.height = height; }
    const svg = plot._add('svg.settings-map-svg')
      .attr('width', svgWidth).attr('height', svgHeight)
      .style('position', 'absolute').style('left', 0).style('top', 0)
      .attr('role', 'img');
    const chart = svg._add('g.chart').attr('transform', `translate(${marginLeft},${marginTop})`);
    const colour = (name) => getComputedStyle(plot.node()).getPropertyValue(name).trim();
    this.setState({ plot, layers, spare, svg, chart, ratio, colours: {
      dot: colour('--map-dot'), dotEdge: colour('--map-dot-edge'), dotSized: colour('--map-dot-sized'), dotSizedEdge: colour('--map-dot-sized-edge'),
      better: colour('--map-better'), worse: colour('--map-worse'), grid: colour('--map-grid'), frontier: colour('--map-frontier'), tie: colour('--map-tie'),
    } });
  }

  // The dots' spread with a little room around it, drawdown never under zero.
  // The zoom then takes its part of that (applyZoom). While zoomed in the frame
  // holds still, so dots that come in later appear where they belong in the view
  // instead of moving it (the user, 2026-11-26: "make sure when new ones
  // discovered added they does not shift zoomd in result"); back at the whole
  // map (Reset zoom, or zoomed all the way out) it takes every dot in again.
  calculateScales() {
    const { data, now, link, flags, chartWidth, chartHeight, padShare, transform, x0: heldX, y0: heldY } = this.getState();
    if (transform && transform.k > 1 && heldX && heldY) {
      heldX.range([0, chartWidth]); heldY.range([chartHeight, 0]);
      return;
    }
    // One pass over the points with nothing built: a filling map asks this of every dot at every redraw.
    let xLow = Infinity, xHigh = -Infinity, yLow = Infinity, yHigh = -Infinity;
    const take = (p) => {
      const px = p.x, py = p.y;
      if (px != null) { if (px < xLow) xLow = px; if (px > xHigh) xHigh = px; }
      if (py != null) { if (py < yLow) yLow = py; if (py > yHigh) yHigh = py; }
    };
    const dots = data || [];
    for (let i = 0; i < dots.length; i++) take(dots[i]);
    [].concat(now || [], link || [], flags || []).forEach(take);
    const spread = (lo, hi, floor) => {
      if (!(lo <= hi)) return [0, 100];   // no point
      const pad = Math.max((hi - lo) * padShare, 1);
      return [Math.max(floor, lo - pad), hi + pad];
    };
    const x0 = d3.scaleLinear().domain(spread(xLow, xHigh, 0)).range([0, chartWidth]);
    const y0 = d3.scaleLinear().domain(spread(yLow, yHigh, -Infinity)).range([chartHeight, 0]);
    this.setState({ x0, y0 });
  }

  // The svg is marked while zoomed in: a finger then pans the plot instead of scrolling the window (styles.css).
  applyZoom() {
    const { x0, y0, svg } = this.getState();
    const transform = this.getState().transform || d3.zoomIdentity;
    svg.classed('is-zoomed', transform.k > 1);
    this.setState({ transform, x: transform.rescaleX(x0), y: transform.rescaleY(y0) });
  }

  // On the canvases, back to front: the two shaded quarters, the grid and the frontier's step line
  // (the ground); the plain dots; the sized ones; the tie curve.
  //
  // What the dots' canvases hold is kept (painted): the frame it was painted in, a mark for every
  // dot of the data, in its order ({ d, x, y, size (the dot as it was read), px, py, r, shown (in
  // view), seq (its place in the data's order) }), and the two canvases' dots (SettingsMapDots).
  // While the frame holds, a dot that is still as it was keeps its mark and is not painted again;
  // the dots that came, left, moved or took a size are painted in or wiped off where they lie.
  // Everything is painted again when the frame changed (a zoom, another size, a dot outside the
  // axes), and when a new dot stands before one that was there (the marks' places are then counted
  // again). A canvas is painted again by itself when that is less work than its changes
  // (SettingsMapDots.again).
  drawDots() {
    const { layers, spare, data, x, y, ratio, chartWidth, chartHeight, colours, dotRadius, sizeRadius, edgeWidth, painted } = this.getState();
    this.drawGround();
    this.drawTie();
    const radius = d3.scaleSqrt().domain([0, 1]).range(sizeRadius).clamp(true);
    const frame = [x.domain(), y.domain(), chartWidth, chartHeight, ratio, dotRadius, sizeRadius, edgeWidth, colours.dot, colours.dotEdge, colours.dotSized, colours.dotSizedEdge].join('|');
    const held = painted && painted.frame === frame && painted.plain.cx === layers.plain && painted.sized.cx === layers.sized ? painted : null;
    const markOf = (d, seq) => {
      const px = x(d.x), py = y(d.y), r = d.size == null ? dotRadius : radius(d.size);
      return { d, x: d.x, y: d.y, size: d.size, px, py, r, seq, shown: px >= -r && px <= chartWidth + r && py >= -r && py <= chartHeight + r };
    };
    // The old marks are gone through once, in step with the data. A dot found among them, as it was or changed, keeps
    // its place (seq); a new one takes the next. A dot found among them after a new one: the order broke.
    // A map that fills itself gives every old dot in its place and the new ones after them: the marks' list is
    // then kept and added to, with nothing built for a dot that is as it was.
    const dots = data || [], came = [], left = [];
    let marks = [], count = 0, whole = !held;
    const inPlace = (old) => { if (old.length > dots.length) return false; for (let i = 0; i < old.length; i++) if (old[i].d !== dots[i]) return false; return true; };
    if (held && inPlace(held.marks)) {
      ({ marks, count } = held);
      const kept = marks.length;
      for (let i = 0; i < kept; i++) {
        const was = marks[i], d = dots[i];
        if (was.x === d.x && was.y === d.y && was.size === d.size) continue;
        left.push(was); came.push(marks[i] = markOf(d, was.seq));
      }
      for (let i = kept; i < dots.length; i++) { const mark = markOf(dots[i], count++); came.push(mark); marks.push(mark); }
    } else if (held) {
      const old = held.marks;
      let at = 0, late = false;
      ({ count } = held);
      for (const d of dots) {
        let mark = null, seq = null;
        while (at < old.length && !mark && seq === null) {
          const was = old[at++];
          if (was.d === d && was.x === d.x && was.y === d.y && was.size === d.size) mark = was;
          else { left.push(was); if (was.d === d) seq = was.seq; }
        }
        if (mark || seq !== null) whole = whole || late;
        else { seq = count++; late = true; }
        if (!mark) { mark = markOf(d, seq); came.push(mark); }
        marks.push(mark);
      }
      while (at < old.length) left.push(old[at++]);
    }
    if (whole) { marks = dots.map((d, i) => markOf(d, i)); count = marks.length; }
    const look = { ratio, width: chartWidth, height: chartHeight };
    const canvases = {
      plain: { on: m => m.shown && m.size == null, look: { fill: colours.dot, edge: colours.dotEdge, lineWidth: edgeWidth[0], reach: dotRadius } },
      sized: { on: m => m.shown && m.size != null, look: { fill: colours.dotSized, edge: colours.dotSizedEdge, lineWidth: edgeWidth[1], reach: sizeRadius[1] } },
    };
    const now = { frame, marks, count };
    Object.entries(canvases).forEach(([name, canvas]) => {
      now[name] = whole ? new SettingsMapDots(layers[name], spare.getContext('2d'), Object.assign({}, look, canvas.look)) : held[name];
      if (whole || !now[name].change(left.filter(canvas.on), came.filter(canvas.on))) now[name].all(marks.filter(canvas.on));
    });
    this.setState({ painted: now });
  }

  // A layer's context, set to the plot's own px.
  layerContext(name) {
    const { layers, ratio } = this.getState(), cx = layers[name];
    cx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return cx;
  }

  // The ground: the two shaded quarters and, once there is a dot, the grid and the frontier's step line.
  drawGround() {
    const { data, now, frontier, x, y, chartWidth, chartHeight, colours } = this.getState();
    const cx = this.layerContext('ground');
    cx.clearRect(0, 0, chartWidth, chartHeight);
    if (now) {
      const nx = Math.max(0, Math.min(chartWidth, x(now.x))), ny = Math.max(0, Math.min(chartHeight, y(now.y)));
      cx.fillStyle = colours.better; cx.fillRect(0, 0, nx, ny);
      cx.fillStyle = colours.worse; cx.fillRect(nx, ny, chartWidth - nx, chartHeight - ny);
    }
    if (!(data && data.length)) return;
    cx.strokeStyle = colours.grid; cx.lineWidth = 1;
    cx.beginPath();
    x.ticks(6).forEach((t) => { const px = Math.round(x(t)) + 0.5; cx.moveTo(px, 0); cx.lineTo(px, chartHeight); });
    y.ticks(6).forEach((t) => { const py = Math.round(y(t)) + 0.5; cx.moveTo(0, py); cx.lineTo(chartWidth, py); });
    cx.stroke();
    if (frontier && frontier.length > 1) {
      cx.strokeStyle = colours.frontier; cx.lineWidth = 1;
      cx.beginPath();
      frontier.forEach((p, i) => {
        if (!i) { cx.moveTo(x(p.x), y(p.y)); return; }
        cx.lineTo(x(p.x), y(frontier[i - 1].y));   // across at the last height, then up
        cx.lineTo(x(p.x), y(p.y));
      });
      cx.stroke();
    }
  }

  // The tie curve, over the dots on a canvas of its own (none while the plot has no dot). It is worked
  // out at every few px across the plot as it is zoomed, so it stays smooth at
  // any zoom. Where it has no value (a drawdown of 100% or more) it breaks. A point far off the plot
  // is held a plot's height past its edge: the canvas cuts the line there, and its slope inside
  // the plot changes over one step at most.
  drawTie() {
    const { data, tie, tieStep, x, y, chartWidth, chartHeight, colours } = this.getState();
    const cx = this.layerContext('tie');
    cx.clearRect(0, 0, chartWidth, chartHeight);
    if (!tie || !(data && data.length)) return;
    cx.strokeStyle = colours.tie; cx.lineWidth = 1.5; cx.setLineDash([5, 3]);
    cx.beginPath();
    let on = false;
    for (let px = 0; px <= chartWidth + tieStep; px += tieStep) {
      const py = y(tie(x.invert(px)));
      if (!Number.isFinite(py)) { on = false; continue; }
      const held = Math.max(-chartHeight, Math.min(2 * chartHeight, py));
      if (on) cx.lineTo(px, held); else cx.moveTo(px, held);
      on = true;
    }
    cx.stroke();
    cx.setLineDash([]);
  }

  drawAxes() {
    const { chart, x, y, chartWidth, chartHeight, marginLeft, marginRight, xTitle, yTitle, data, emptyText } = this.getState();
    const empty = !(data && data.length);
    const percent = (scale) => { const f = scale.tickFormat(6); return v => f(v).replace(/,/g, '').replace('−', '-') + '%'; };
    const fx = percent(x), fy = percent(y);
    // A label at the plot's right end is set against the chart's edge, so it is never cut.
    const EDGE = 16, atEdge = (d) => x(d) > chartWidth - EDGE;
    chart._add('g.x-axis')._add('text.x-tick', empty ? [] : x.ticks(6))
      .attr('x', d => (atEdge(d) ? chartWidth + marginRight : x(d))).attr('y', chartHeight + 15).attr('text-anchor', d => (atEdge(d) ? 'end' : 'middle')).text(fx);
    chart._add('g.y-axis')._add('text.y-tick', empty ? [] : y.ticks(6))
      .attr('x', -7).attr('y', d => y(d)).attr('dy', '0.32em').attr('text-anchor', 'end').text(fy);
    chart._add('text.x-title', empty ? [] : [xTitle]).attr('x', chartWidth).attr('y', chartHeight + 30).attr('text-anchor', 'end').text(d => d);
    // Up along the left edge, clear of the tick labels.
    chart._add('text.y-title', empty ? [] : [yTitle]).attr('transform', `translate(${-marginLeft + 4},0) rotate(-90)`)
      .attr('x', 0).attr('y', 0).attr('dy', '0.7em').attr('text-anchor', 'end').text(d => d);
    chart._add('text.empty-text', empty && emptyText ? [emptyText] : [])
      .attr('x', chartWidth / 2).attr('y', chartHeight / 2).attr('text-anchor', 'middle').text(d => d);
  }

  // The settings as they are: dashed lines across the plot, a ring where they
  // cross with its name, and a name in each shaded quarter that has room for it.
  drawNow() {
    const { chart, now, x, y, chartWidth, chartHeight, nowLabel, betterLabel, worseLabel } = this.getState();
    const layer = chart._add('g.now').attr('pointer-events', 'none');
    const nx = now ? x(now.x) : 0, ny = now ? y(now.y) : 0;
    const xIn = !!now && nx >= 0 && nx <= chartWidth, yIn = !!now && ny >= 0 && ny <= chartHeight;
    layer._add('line.now-line-x', xIn ? ['x'] : []).attr('x1', nx).attr('x2', nx).attr('y1', 0).attr('y2', chartHeight);
    layer._add('line.now-line-y', yIn ? ['y'] : []).attr('x1', 0).attr('x2', chartWidth).attr('y1', ny).attr('y2', ny);
    layer._add('circle.now-ring', xIn && yIn ? ['ring'] : []).attr('cx', nx).attr('cy', ny).attr('r', 5.5);
    // The name sits up and to the right of the ring, or on the other side at the plot's edge.
    const right = nx < chartWidth - 40, up = ny > 16;
    layer._add('text.now-label', xIn && yIn ? [nowLabel] : [])
      .attr('x', nx + (right ? 8 : -8)).attr('y', ny + (up ? -8 : 14)).attr('text-anchor', right ? 'start' : 'end').text(d => d);
    // A quarter gets its name while it is wide and tall enough to hold it clear of the lines.
    const ROOM = { w: 110, h: 30 };
    const better = !!now && Math.min(nx, chartWidth) >= ROOM.w && Math.min(ny, chartHeight) >= ROOM.h;
    const worse = !!now && chartWidth - Math.max(nx, 0) >= ROOM.w && chartHeight - Math.max(ny, 0) >= ROOM.h;
    layer._add('text.quarter-label', [].concat(better ? { id: 'better', text: betterLabel, x: 6, y: 6, anchor: 'start' } : [],
      worse ? { id: 'worse', text: worseLabel, x: chartWidth - 6, y: chartHeight - 8, anchor: 'end' } : []))
      .attr('x', d => d.x).attr('y', d => d.y).attr('dy', d => (d.id === 'better' ? '0.7em' : 0)).attr('text-anchor', d => d.anchor).text(d => d.text);
  }

  // The named places in view: a ring, and the name beside it on the side with room. None while
  // the plot has no dot: it has no axes then, and the empty text holds its middle.
  drawFlags() {
    const { chart, flags, data, x, y, chartWidth, chartHeight } = this.getState();
    const seen = (data && data.length ? flags || [] : []).map(f => Object.assign({}, f, { px: x(f.x), py: y(f.y) })).filter(f => f.px >= 0 && f.px <= chartWidth && f.py >= 0 && f.py <= chartHeight);
    const layer = chart._add('g.flags').attr('pointer-events', 'none');
    // _add sets the class anew at each render: a flag's own kind goes on after it.
    const kindOf = (name) => (f) => name + (f.kind ? ' ' + f.kind : '');
    layer._add('circle.flag-ring', seen).attr('class', kindOf('flag-ring')).attr('cx', f => f.px).attr('cy', f => f.py).attr('r', 5.5);
    const left = (f) => f.px > 40;   // the name goes left of the ring, away from the name of the settings as they are
    layer._add('text.flag-label', seen).attr('class', kindOf('flag-label')).attr('x', f => f.px + (left(f) ? -8 : 8)).attr('y', f => f.py + (f.py > 16 ? -8 : 14))
      .attr('text-anchor', f => (left(f) ? 'end' : 'start')).text(f => f.label);
  }

  // The picked dot's ring, its line to `link` with that end's name, and the ring under the pointer.
  drawMarks() {
    const { chart, data, picked, link, linkLabel, hovered, x, y, chartWidth, chartHeight } = this.getState();
    const layer = chart._add('g.marks').attr('pointer-events', 'none');
    const inPlot = (p) => p && x(p.x) >= 0 && x(p.x) <= chartWidth && y(p.y) >= 0 && y(p.y) <= chartHeight;
    const pick = picked == null ? null : (data || []).find(d => d.id === picked);
    const tied = pick && link && (inPlot(pick) || inPlot(link));
    layer._add('line.pick-link', tied ? ['link'] : [])
      .attr('x1', pick ? x(pick.x) : 0).attr('y1', pick ? y(pick.y) : 0).attr('x2', link ? x(link.x) : 0).attr('y2', link ? y(link.y) : 0);
    const ended = tied && inPlot(link), ex = link ? x(link.x) : 0, ey = link ? y(link.y) : 0;
    layer._add('circle.pick-link-end', ended ? ['end'] : []).attr('cx', ex).attr('cy', ey).attr('r', 3);
    // The name goes past the end, away from the picked dot, and turns back where the plot's edge is near.
    const NAME_ROOM = 80, right = ex + NAME_ROOM <= chartWidth, below = ey + 16 <= chartHeight;
    layer._add('text.pick-link-label', ended && linkLabel ? [linkLabel] : [])
      .attr('x', ex + (right ? 7 : -7)).attr('y', ey + (below ? 12 : -7)).attr('text-anchor', right ? 'start' : 'end').text(d => d);
    layer._add('circle.pick-ring', inPlot(pick) ? ['pick'] : []).attr('cx', pick ? x(pick.x) : 0).attr('cy', pick ? y(pick.y) : 0).attr('r', 7);
    const over = hovered == null ? null : (data || []).find(d => d.id === hovered);
    layer._add('circle.hover-ring', inPlot(over) && hovered !== picked ? ['hover'] : []).attr('cx', over ? x(over.x) : 0).attr('cy', over ? y(over.y) : 0).attr('r', 7);
  }

  // While zoomed in: a button in the plot's top right corner that goes back to the whole map. It
  // sits over the pointer's rect, so a click on it is its own.
  drawZoomReset() {
    const { chart, transform, chartWidth, resetLabel } = this.getState();
    const PAD = { x: 7, y: 4 }, GAP = 6;
    const button = chart._add('g.zoom-reset', transform.k > 1 ? [resetLabel] : []).attr('role', 'button').raise()
      .on('click', () => this.resetZoom());
    const box = button._add('rect.zoom-reset-box').attr('rx', 6);
    const text = button._add('text.zoom-reset-text').attr('text-anchor', 'end').attr('x', chartWidth - GAP - PAD.x).attr('y', GAP + PAD.y).attr('dy', '0.8em').text(d => d);
    if (button.empty()) return;
    const size = text.node().getBBox();
    box.attr('x', size.x - PAD.x).attr('y', size.y - PAD.y).attr('width', size.width + 2 * PAD.x).attr('height', size.height + 2 * PAD.y);
  }

  // The dot at a point of the plot, or null. A point inside dots' areas is the biggest of them,
  // the nearest centre among equals (the user, 2026-11-26: "small circle center might be close,
  // but if big circle area covers click area, activate big circle, so priority"). A point outside
  // every dot is the dot whose centre is nearest among those whose edge is within hitRadius.
  dotAt(px, py) {
    const { painted, hitRadius } = this.getState();
    let inside = null, insideAway = Infinity, near = null, least = Infinity;
    for (const m of painted ? painted.marks : []) {   // a plain loop: this runs on every pointer move, over every dot
      if (!m.shown) continue;
      const away = Math.hypot(m.px - px, m.py - py);
      if (away <= m.r && (!inside || m.r > inside.r || (m.r === inside.r && away < insideAway))) { inside = m; insideAway = away; }
      if (away - m.r <= hitRadius && away < least) { least = away; near = m.d; }
    }
    return inside ? inside.d : near;
  }

  // A rect over the plot owns the pointer: the ring and the caller's tooltip
  // follow a mouse, a click or tap picks the dot under it, and the zoom lives
  // on it. Zoom: ⌘/Ctrl + wheel or a pinch; a drag pans once zoomed in (a
  // finger otherwise scrolls the window); the button of drawZoomReset goes back
  // to the whole map. A double click does nothing of its own: it would pick a
  // dot on its way.
  drawPointerLayer() {
    const { chart, chartWidth, chartHeight, maxZoom, wheelK, firstRender, interactive } = this.getState();
    if (!interactive) return;
    const catcher = chart._add('rect.pointer-catch').attr('x', 0).attr('y', 0).attr('width', chartWidth).attr('height', chartHeight).attr('fill', 'transparent');
    const here = (event) => { const [px, py] = d3.pointer(event, catcher.node()); return this.dotAt(px, py); };
    const hover = (dot, event) => {
      if ((dot ? dot.id : null) !== this.getState().hovered) { this.setState({ hovered: dot ? dot.id : null }); this.drawMarks(); }
      const { onHover, onLeave } = this.getState();
      if (dot && onHover) onHover(dot, event);
      if (!dot && onLeave) onLeave();
    };
    catcher
      .on('pointermove', (event) => { if (event.pointerType === 'mouse') hover(here(event), event); })
      .on('pointerleave', (event) => { if (event.pointerType === 'mouse') hover(null, event); })
      .on('click', (event) => { const { onPick } = this.getState(); if (onPick) onPick(here(event)); });

    const zoomed = () => this.getState().transform.k > 1;
    const zoom = this.getState().zoom || d3.zoom()
      .filter((event) => {
        if (event.type === 'wheel') return event.ctrlKey || event.metaKey;
        if (event.type === 'dblclick') return false;
        if (event.type.startsWith('touch')) return event.touches.length > 1 || zoomed();
        return !event.button && zoomed();
      })
      // d3 scales a wheel step tenfold while Ctrl is down, which is right for a pinch and far too fast for a mouse wheel with the key held.
      .wheelDelta(event => -event.deltaY * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : wheelK))
      .on('zoom', (event) => {
        const leaving = this.getState().transform.k > 1 && event.transform.k <= 1;
        this.setState({ transform: event.transform });
        if (leaving) this.calculateScales();   // back at the whole map: the frame held while zoomed takes in the dots that came since
        this.draw();
      });
    zoom.scaleExtent([1, maxZoom]).extent([[0, 0], [chartWidth, chartHeight]]).translateExtent([[0, 0], [chartWidth, chartHeight]]);
    this.setState({ zoom });
    if (firstRender) {
      catcher.call(zoom);
      this.setState({ firstRender: false });
    }
    chart.select('g.zoom-reset').raise();
  }

  // Back to the whole map.
  resetZoom() {
    const { chart, zoom } = this.getState();
    chart.select('rect.pointer-catch').call(zoom.transform, d3.zoomIdentity);
    return this;
  }

  // selection._add('tag.class', data): enter + exit + update in one call, so
  // render() can run any number of times. Objects are tracked by `id`.
  initializeEnterExitUpdatePattern() {
    d3.selection.prototype._add = function (classSelector, data, params) {
      const container = this;
      const split = classSelector.split('.');
      const elementTag = split[0];
      const className = split[1] || 'not-good';
      const exitTransition = params?.exitTransition;
      const enterTransition = params?.enterTransition;

      let bindData = data;
      if (typeof data === 'function') bindData = data(container.datum());
      if (bindData && !Array.isArray(bindData)) bindData = [bindData];
      // With no data given: one element per parent, carrying the parent's datum
      // (a parent with none gets its class name). No parents, no elements —
      // selection.datum() would throw on an empty selection.
      if (!bindData) bindData = container.empty() ? [] : (container.datum() ? (d => [d]) : [className]);

      let selection = container.selectAll(elementTag + '.' + className).data(bindData, (d, i) => {
        if (typeof d === 'object' && d.id) return d.id;
        return i;
      });
      if (exitTransition) exitTransition(selection);
      else selection.exit().remove();
      const enterSelection = selection.enter().append(elementTag);
      if (enterTransition) enterTransition(enterSelection);
      selection = enterSelection.merge(selection);
      selection.attr('class', className);

      if (className === 'not-good') {
        selection.attr('stroke', 'red').attr('stroke-width', 10);
        selection.selectAll('title').data(['not-good']).join('title').text("You don't have a class set for this element!");
      }
      return selection;
    };
  }

  // The container's width is the chart's width, now and after every resize.
  setDynamicContainer() {
    const attrs = this.getState();
    const d3Container = d3.select(attrs.container);
    const measure = () => {
      const rect = d3Container.node().getBoundingClientRect();
      if (rect.width > 0) attrs.svgWidth = rect.width;
    };
    measure();
    d3.select(window).on('resize.' + attrs.id, () => {
      if (!d3Container.node().isConnected) return;   // the window was closed
      measure();
      this.render();
    });
    this.setState({ d3Container });
  }

  // The chart's window is closed: it stops following the page's size. Until then the page holds the chart by
  // that listener, and with it all it drew and the window it stood in (15 December 2026: three windows opened
  // and closed, three charts, maps and windows still in memory).
  release() {
    d3.select(window).on('resize.' + this.getState().id, null);
  }
}

// One canvas' dots, kept up as dots come and go.
//
// Each dot is painted by itself, see-through, with a thin line around it, so dots lying on one another
// add up: the darker a spot, the more results meet there (the user, 2026-11-25: "Is it possible them to
// have a opacity of stroke or something so I can clearly see where they converge?"). One fill for them
// all would paint a pile of fifty like a single dot. The order they are painted in is one: the larger
// first, so a small one is never hidden under a large one, and of two as large the one that comes first
// in the data (a mark's seq).
//
// The canvas always holds what painting every dot in that order onto a blank canvas gives:
//   - a dot that comes with none to be painted after it where it lies is painted on top;
//   - any other dot that comes, and a dot that leaves, has its box painted again (again): a box is a
//     dot's reach in the canvas' own pixels, a pixel wider all round.
// The dots lie in a grid of cells as wide as the largest dot's box, so the dots that can reach a dot's
// box are those of its cell and the eight around it. A cell knows its smallest dot and its last one,
// which mostly tells without a look at its dots that none is painted after a new one.
//
// cx: the canvas' context. spare: the context of a canvas of the same size that is never shown. look:
// { ratio (canvas pixels to a px), fill, edge, lineWidth, reach (the largest radius a dot can have, px),
// width, height (the plot's, px) }. A mark: { px, py, r, seq }.
class SettingsMapDots {
  constructor(cx, spare, look) {
    // How far apart two dots' centres can be, on either axis, with their boxes still meeting: each box is rounded outward by under two pixels a side.
    const slack = look.lineWidth + 4 / look.ratio;
    Object.assign(this, { cx, spare, look, slack, cell: 2 * look.reach + slack, cells: new Map(), count: 0 });   // count: the dots on the canvas
    this.dress(cx);
    cx.imageSmoothingEnabled = false;   // a box comes over from the spare canvas pixel for pixel
  }

  // The order the dots are painted in, as a sort takes it: under zero when a is painted before b.
  static order(a, b) { return b.r - a.r || a.seq - b.seq; }

  // A context set to paint this canvas' dots: the plot's px, the dots' colours.
  dress(cx) {
    const { look } = this;
    cx.setTransform(look.ratio, 0, 0, look.ratio, 0, 0);
    cx.fillStyle = look.fill; cx.strokeStyle = look.edge; cx.lineWidth = look.lineWidth;
  }

  paint(cx, m) {
    cx.beginPath(); cx.arc(m.px, m.py, m.r, 0, 2 * Math.PI); cx.fill(); cx.stroke();
  }

  // A dot's cell, by its place across and down (a dot in view lies no further than one cell outside the plot).
  cellAt(across, down) { return (across + 1) * 65536 + down + 1; }
  placeOf(m) { return [Math.floor(m.px / this.cell), Math.floor(m.py / this.cell)]; }
  put(m) {
    const [across, down] = this.placeOf(m), key = this.cellAt(across, down), cell = this.cells.get(key);
    this.count++;
    if (!cell) { this.cells.set(key, { marks: [m], least: m.r, last: m.seq }); return; }
    cell.marks.push(m); cell.least = Math.min(cell.least, m.r); cell.last = Math.max(cell.last, m.seq);
  }
  take(m) {
    const [across, down] = this.placeOf(m), key = this.cellAt(across, down), cell = this.cells.get(key), at = cell ? cell.marks.indexOf(m) : -1;
    if (at < 0) throw new Error('Settings map: a dot to wipe off is not on its canvas.');
    cell.marks.splice(at, 1);
    this.count--;
    if (!cell.marks.length) { this.cells.delete(key); return; }
    cell.least = Infinity; cell.last = -Infinity;
    for (const o of cell.marks) { cell.least = Math.min(cell.least, o.r); cell.last = Math.max(cell.last, o.seq); }
  }
  // The dots whose box can meet m's, m itself among them once it is put. after: only those painted after m.
  near(m, after) {
    const [across, down] = this.placeOf(m), found = [];
    for (let i = across - 1; i <= across + 1; i++) for (let j = down - 1; j <= down + 1; j++) {
      const cell = this.cells.get(this.cellAt(i, j));
      if (!cell || (after && (cell.least > m.r || (cell.least === m.r && cell.last < m.seq)))) continue;
      for (const o of cell.marks) {
        const reach = m.r + o.r + this.slack;
        if (Math.abs(o.px - m.px) < reach && Math.abs(o.py - m.py) < reach && (!after || SettingsMapDots.order(m, o) < 0)) found.push(o);
      }
    }
    return found;
  }

  // Every dot painted onto the blank canvas, in order.
  all(marks) {
    const { cx, look } = this;
    cx.clearRect(0, 0, look.width, look.height);
    this.cells.clear();
    this.count = 0;
    marks.slice().sort(SettingsMapDots.order).forEach((m) => { this.paint(cx, m); this.put(m); });
  }

  // The dots that left are wiped off and the dots that came are painted in. False, with the canvas left
  // for all() to paint, when painting every dot again is no more work than that (again).
  change(left, came) {
    const boxes = left.slice();   // the dots whose boxes are painted again
    if (boxes.length >= this.count) return false;   // every dot leaves (other data): nothing to keep
    left.forEach(m => this.take(m));
    for (const m of came) {
      const under = this.near(m, true).length > 0;
      this.put(m);
      if (under) boxes.push(m); else this.paint(this.cx, m);
    }
    return !boxes.length || this.again(boxes);
  }

  // The boxes of these dots painted again, from the dots as they lie now. Every dot that reaches into
  // one of the boxes is painted in order onto the spare canvas, which is as large as this one and
  // takes the same px, so a dot gets there the very pixels it gets here; then each box is wiped here
  // and copied over from the spare, pixel for pixel. Only the boxes are read off the spare, and they
  // are wiped there first: what the dots leave around them stays, and is never read. (Painting the
  // dots here, inside the boxes alone, cuts them at a box's edge, and a cut dot's edge pixels come
  // out rounded another way than a whole dot's: measured on 13 December 2026, up to 33 of 255 off in
  // a colour where many dots lie on one another.)
  // The work is a dot painted for each that reaches into a box, and a copy for each box. False, with
  // nothing painted, once that is as much as painting every dot of the canvas: in a pile a box holds
  // thousands of dots, and a few hundred boxes there are the whole pile many times over.
  again(marks) {
    const { cx, spare, look } = this, { width, height } = cx.canvas;
    const boxes = marks.map((m) => {
      const reach = m.r + look.lineWidth / 2;
      const x = Math.max(0, Math.floor((m.px - reach) * look.ratio) - 1), y = Math.max(0, Math.floor((m.py - reach) * look.ratio) - 1);
      return { x, y, w: Math.min(width, Math.ceil((m.px + reach) * look.ratio) + 1) - x, h: Math.min(height, Math.ceil((m.py + reach) * look.ratio) + 1) - y };
    }).filter(b => b.w > 0 && b.h > 0);
    const reaching = new Set();
    for (const m of marks) {
      this.near(m, false).forEach(o => reaching.add(o));
      if (reaching.size + boxes.length >= this.count) return false;
    }
    spare.setTransform(1, 0, 0, 1, 0, 0);
    boxes.forEach(b => spare.clearRect(b.x, b.y, b.w, b.h));
    this.dress(spare);
    Array.from(reaching).sort(SettingsMapDots.order).forEach(o => this.paint(spare, o));
    cx.save();
    cx.setTransform(1, 0, 0, 1, 0, 0);
    boxes.forEach((b) => { cx.clearRect(b.x, b.y, b.w, b.h); cx.drawImage(spare.canvas, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h); });
    cx.restore();
    return true;
  }
}
