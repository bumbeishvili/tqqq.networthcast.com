// The header's Strategy blend as a bump chart (js/strategy-library.js slMixBump): a column for each day (the close
// before, now, the next close if prices stay where they are), each fund at its rank that day (largest share at the
// top), a line for each fund from day to day. The user, 2026-12-05, with a picture of a rank chart: "can we display it
// in a ordered sequence chart", then "make it much more compact and tidy, most important now could sit in between
// lines not above it", then "still too much space in here. Remove this at the top", "make padding between line/texts
// smaller", "curve of this should be similar to what it was", then "how many times should I say to change the
// curvature of lines similar to my attached" and "I want this kind of rounded curve so it's clear where they cross"
// (their rank chart: rows about as far apart as its columns, so each change of rank is one round S across the gap),
// and of the live mark: "display pulsing dot or rectangle in the center texts", "I meant on the side, like left or
// right".
//
// The first and last columns are dots with "47% SQQQ" beside them, their days' words beside those, out at the sides;
// a middle column's figures sit on the lines in place of dots, a dot on their left in the live badge's colour, pulsing
// while the prices are live, with no word over the column (now is the one between the days named at the sides). Where
// the sides have no room for the days' words, the chart goes without them (the user, 2026-12-05, of the words over a
// squeezed chart: "remvoe this on smaller screens").
// Ranks here are much closer than the columns, so a change of rank bends in an S about as wide as it is tall, in the
// middle of the stretch of line between two days, flat either side: every crossing in a stretch comes at its middle.
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all state in one `attrs` object with
// chainable accessors, _add() so a re-render updates elements instead of appending duplicates, width taken from the
// container and redrawn on resize. It only draws: the words, the shares and the colours come from the caller.
//
//   new BlendBumpChart().container(el).data({ columns, items }).render();
//   columns: [{ id, label, note, opener, accent, ariaLabel, live }]   (note: a second, smaller line under the label;
//            opener: the label opens the blend's window, with ariaLabel; accent: the label in amber; live: the price
//            state of a middle column's figures, 'live' or 'extended' to pulse, else still)
//   items:   [{ id, name, color, nodes: [{ col, rank, value, move }] }]   (value: "47%"; move: { text, up } or null)
// A fund's name goes in its figures in the middle column only (the user, 2026-12-05: "Let's display fund names in the
// center only"); a fund with no figures there has it beside its dots instead, or nothing would name it.
//
// d3 loads deferred (index.html), so nothing here touches it before the first instance is made.
class BlendBumpChart {
  constructor() {
    const attrs = {
      id: 'ID' + Math.floor(Math.random() * 1000000),
      svgWidth: 400,         // the container's width when measured; the drawing's own once laid out
      svgHeight: 0,
      maxWidth: 560,         // the widest it is drawn with the days' words over the columns
      container: 'body',
      data: null,
      rowGap: 15,            // px between ranks
      dotRadius: 3.5,
      labelGap: 4,           // px between a dot and its figures beside it
      dayGap: 12,            // px between the side figures and the day's words beyond them
      colGapMin: 84,         // px between columns: the least that leaves a line visible either side of the middle figures
      colGapMax: 120,
      lineRoom: 26,          // px of line the middle figures leave on each side, at the least
      noteGap: 11,           // px from a day's words to its note under them
      padY: 2,               // px from the room above to the first rank's figures, and from the last rank's to the bottom
      midGap: 4,             // px between a middle figure and the lines that meet it, and between its live dot and it
      liveRadius: 3,         // the middle column's live dots
      bendStretch: 2.2,      // an S's width for each px it climbs or falls… (the user: "more curve please")
      bendBase: 24,          // …plus this, up to the whole stretch of line
      layout: null,
      room: null,            // a function giving the width it may take; the container's width without one
      needWidth: 0,          // set by each layout: the least width the top layout needs, its figures clear of each other
      afterRender: null,     // called with the chart after each draw, a resize's included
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
    this.drawSvgAndWrappers();
    this.drawSideLabels();
    this.drawMiddleLabels();
    this.drawColumnLabels();
    this.calculateLayout();
    this.positionSideLabels();
    this.positionMiddleLabels();
    this.positionColumnLabels();
    this.drawLines();
    this.drawDots();
    const { afterRender } = this.getState();
    if (afterRender) afterRender(this);
    return this;
  }

  drawSvgAndWrappers() {
    const { d3Container } = this.getState();
    const svg = d3Container._add('svg.bump-svg');
    const chart = svg._add('g.chart');
    // Lines under everything, dots over them, the figures on top.
    const lines = chart._add('g.bump-lines'), dots = chart._add('g.bump-dots'), labels = chart._add('g.bump-labels');
    this.setState({ svg, chart, lines, dots, labels });
  }

  // The figures beside the first column's dots and the last's: the share, "47%", and the fund in its colour after it
  // only when the fund has no figures in a middle column. Drawn first, then measured: the layout makes room for the
  // widest on each side.
  drawSideLabels() {
    const { labels, data } = this.getState();
    const last = data.columns.length - 1;
    const sides = data.items.flatMap(item => {
      const named = !item.nodes.some(n => n.col > 0 && n.col < last);
      return item.nodes.filter(n => n.col === 0 || n.col === last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n, named, side: n.col === 0 ? 'start' : 'end' }));
    });
    const texts = labels._add('text.bump-side', sides).attr('text-anchor', d => d.side === 'start' ? 'end' : 'start').attr('dy', '0.35em');
    // Children with no data given take their parent's own (_add): one of each per label.
    texts._add('tspan.bump-value').text(d => d.node.value + (d.named ? ' ' : ''));
    texts._add('tspan.bump-name').text(d => d.named ? d.item.name : '').style('fill', d => d.item.color);
    const widest = (side) => d3.max(texts.filter(d => d.side === side).nodes(), t => t.getComputedTextLength()) || 0;
    // Half a rank's figures' height: a rank's centre stands that far in from the drawing's top and bottom edges.
    const tall = d3.max(texts.nodes(), t => t.getBBox().height) || 0;
    this.setState({ sideTexts: texts, startRoom: widest('start'), endRoom: widest('end'), halfRow: tall / 2 });
  }

  // A middle column's figures on the lines: the share, the fund's name, the day's move, with a dot on their left in the price state's colour that pulses while the prices are live or extended-hours
  // prints. The line from the left ends at the dot; the one to the right starts after the figures.
  drawMiddleLabels() {
    const { labels, data } = this.getState();
    const last = data.columns.length - 1;
    const middle = data.items.flatMap(item => item.nodes.filter(n => n.col > 0 && n.col < last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n })));
    const groups = labels._add('g.bump-mid', middle)
      .classed('is-live', d => data.columns[d.node.col].live === 'live')
      .classed('is-extended', d => data.columns[d.node.col].live === 'extended');
    groups._add('circle.bump-now-pulse');
    groups._add('circle.bump-now');
    const texts = groups._add('text.bump-mid-text').attr('text-anchor', 'start').attr('dy', '0.35em');
    texts._add('tspan.bump-value').text(d => d.node.value);
    texts._add('tspan.bump-name').text(d => ' ' + d.item.name).style('fill', d => d.item.color);
    texts._add('tspan.bump-move').text(d => d.node.move ? ' ' + d.node.move.text : '')
      .classed('positive', d => !!d.node.move && d.node.move.up).classed('negative', d => !!d.node.move && !d.node.move.up);
    this.setState({ midGroups: groups, midWidth: d3.max(texts.nodes(), t => t.getComputedTextLength()) || 0 });
  }

  // Each day's words, a note under them when it has one. The last day's open the blend's window when the caller says so.
  drawColumnLabels() {
    const { labels, data } = this.getState();
    const texts = labels._add('text.bump-col', data.columns)
      .attr('tabindex', d => d.opener ? 0 : null)
      .attr('role', d => d.opener ? 'button' : null)
      .attr('aria-label', d => d.opener ? d.ariaLabel : null)
      .classed('sl-mix-flag', d => d.opener)
      .classed('is-now', d => d.accent);
    texts._add('tspan.bump-col-label').text(d => d.label);
    texts._add('tspan.bump-col-note').text(d => d.note || '');
    texts._add('title.bump-col-title').text(d => d.opener ? 'Click to open additional details' : '');
    // A day's width: its wider line (the label and the note are measured apart: before they are placed they run on),
    // shown again first, as a draw that left them out hid them and hidden text measures nothing.
    texts.attr('display', null);
    this.setState({ colTexts: texts, colWidths: texts.nodes().map(t => d3.max([...t.querySelectorAll('tspan')], line => line.getComputedTextLength())) });
  }

  // The columns' places. Side layout when the days' words fit beside the figures within the room: the columns as far
  // apart as colGapMax allows, down to colGapMin. Else top layout: the columns spread over the room (up to maxWidth, at
  // least needWidth), with no days' words.
  calculateLayout() {
    const s = this.getState();
    const { data, svgWidth: room, dotRadius, labelGap, dayGap, colWidths, startRoom, endRoom, midWidth, lineRoom } = s;
    const n = data.columns.length, last = n - 1;
    const ranks = d3.max(data.items.flatMap(item => item.nodes.map(node => node.rank))) ?? 0;
    const leftEdge = startRoom + labelGap + dotRadius, rightEdge = endRoom + labelGap + dotRadius;
    const gapMin = Math.max(s.colGapMin, (midWidth + s.liveRadius * 2 + s.midGap * 2) / 2 + lineRoom + dotRadius);
    const sideFixed = colWidths[0] + dayGap + leftEdge + rightEdge + dayGap + colWidths[last];
    const gap = n > 1 ? Math.min(s.colGapMax, (room - sideFixed) / (n - 1)) : 0;
    const side = n > 1 && gap >= gapMin;
    const needWidth = leftEdge + rightEdge + 4 + gapMin * (n - 1);
    let x0, width;
    if (side) {
      x0 = colWidths[0] + dayGap + leftEdge;
      width = sideFixed + gap * (n - 1);
    } else {
      width = Math.max(needWidth, Math.min(room, s.maxWidth));
      x0 = leftEdge + 2;
    }
    const xLast = side ? x0 + gap * (n - 1) : width - rightEdge - 2;
    const columnX = d3.scalePoint().domain(d3.range(n)).range([x0, xLast]);
    const top = s.padY + s.halfRow;
    const height = top + ranks * s.rowGap + s.halfRow + s.padY;
    this.setState({ layout: side ? 'side' : 'top', columnX, needWidth, top, ranks, svgHeight: height });
    s.svg.attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`);
    this.setState({ drawnWidth: width });
  }

  // A rank's height.
  yOf(rank) {
    const { top, rowGap } = this.getState();
    return top + rank * rowGap;
  }

  positionSideLabels() {
    const { sideTexts, columnX, labelGap, dotRadius } = this.getState();
    sideTexts
      .attr('x', d => columnX(d.node.col) + (d.side === 'start' ? -1 : 1) * (labelGap + dotRadius))
      .attr('y', d => this.yOf(d.node.rank));
  }

  // Each middle figure centred on its column with its dot: the dot's centre and the figures' right edge kept by node,
  // where the lines meet them.
  positionMiddleLabels() {
    const { midGroups, columnX, midGap, liveRadius } = this.getState();
    const ends = new Map();
    midGroups.attr('transform', d => `translate(${columnX(d.node.col)},${this.yOf(d.node.rank)})`);
    midGroups.each(function (d) {
      const text = d3.select(this).select('text.bump-mid-text'), width = text.node().getComputedTextLength();
      const left = -(liveRadius * 2 + midGap + width) / 2, dotX = left + liveRadius;
      d3.select(this).selectAll('circle').attr('cx', dotX).attr('cy', 0).attr('r', liveRadius);
      text.attr('x', left + liveRadius * 2 + midGap);
      ends.set(d.node, { in: dotX, out: left + liveRadius * 2 + midGap + width + midGap });
    });
    this.setState({ midEnds: ends });
  }

  // Side layout: the first day's words right-aligned left of its figures, the last day's left-aligned right of its
  // figures, both centred on the ranks; a middle day's words left out. Top layout: none.
  positionColumnLabels() {
    const { colTexts, colWidths, layout, data, drawnWidth, ranks, noteGap } = this.getState();
    const last = data.columns.length - 1, middleY = (this.yOf(0) + this.yOf(ranks)) / 2;
    colTexts.each((d, i, nodes) => {
      const text = d3.select(nodes[i]), hasNote = !!d.note;
      let x, anchor, y;
      if (layout === 'side' && (i === 0 || i === last)) {
        anchor = i === 0 ? 'end' : 'start';
        x = i === 0 ? colWidths[0] : drawnWidth - colWidths[last];
        y = middleY - (hasNote ? noteGap / 2 : 0) + 4;
      } else {
        text.attr('display', 'none');
        return;
      }
      text.attr('display', null).attr('text-anchor', anchor);
      text.select('tspan.bump-col-label').attr('x', x).attr('y', y);
      text.select('tspan.bump-col-note').attr('x', x).attr('y', y + noteGap);
    });
  }

  // A fund's line through the days it is in, broken where it is not: one smooth curve through all its points (monotone
  // in x, as the user's rank chart draws them), level through a point between two level steps, slanting through one
  // where it keeps rising or falling. A line of two points bends level at both ends, as a straight slant reads badly.
  // A fund's line from each day it is in to the next, if that is the next day: from a dot's centre or a middle figure's
  // right edge to the next dot (a middle figure's live dot). Level when its rank stays; else flat, a round S in the
  // middle of the stretch (bendBase + bendStretch × its climb, up to the whole stretch), flat again.
  drawLines() {
    const { lines, data, columnX, midEnds, bendBase, bendStretch } = this.getState();
    const to = (n) => midEnds.has(n) ? columnX(n.col) + midEnds.get(n).in : columnX(n.col);
    const path = (a, b) => {
      const x0 = midEnds.has(a) ? columnX(a.col) + midEnds.get(a).out : columnX(a.col), x1 = to(b), y0 = this.yOf(a.rank), y1 = this.yOf(b.rank);
      if (y0 === y1) return `M${x0},${y0}H${x1}`;
      const mid = (x0 + x1) / 2, half = Math.min(x1 - x0, bendBase + bendStretch * Math.abs(y1 - y0)) / 2;
      return `M${x0},${y0}H${mid - half}C${mid},${y0} ${mid},${y1} ${mid + half},${y1}H${x1}`;
    };
    const steps = data.items.flatMap(item => d3.pairs(d3.sort(item.nodes, n => n.col)).filter(([a, b]) => b.col === a.col + 1).map(([a, b]) => ({ id: `${item.id}-${a.col}`, item, a, b })));
    lines._add('path.bump-line', steps).attr('d', d => path(d.a, d.b)).style('stroke', d => d.item.color);
  }

  // Dots on the first and last columns; a middle column's figures stand in for its dots.
  drawDots() {
    const { dots, data, columnX, dotRadius } = this.getState();
    const last = data.columns.length - 1;
    const ends = data.items.flatMap(item => item.nodes.filter(n => n.col === 0 || n.col === last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n })));
    dots._add('circle.bump-dot', ends)
      .attr('cx', d => columnX(d.node.col))
      .attr('cy', d => this.yOf(d.node.rank))
      .attr('r', dotRadius)
      .style('fill', d => d.item.color);
  }

  // selection._add('tag.class', data): enter + exit + update in one call, so render() can run any number of times.
  // Objects are tracked by `id`.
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
      // With no data given: one element per parent, carrying the parent's datum (a parent with none gets its class
      // name). No parents, no elements: selection.datum() would throw on an empty selection.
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

  // The room the layout has (`room`, else the container's width), now and after every resize.
  setDynamicContainer() {
    const attrs = this.getState();
    const d3Container = d3.select(attrs.container);
    const measure = () => {
      const width = attrs.room ? attrs.room() : d3Container.node().getBoundingClientRect().width;
      if (width > 0) attrs.svgWidth = width;
    };
    measure();
    d3.select(window).on('resize.' + attrs.id, () => {
      // Nothing to redraw when the container has left the page (the bar was made again into a new one).
      if (!d3Container.node().isConnected) return;
      measure();
      this.render();
    });
    this.setState({ d3Container });
  }
}
