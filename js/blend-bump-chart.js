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
// a middle column's figures sit on the lines in place of dots, set as a small table so every row starts and ends at the
// same place, a dot on their left in the price state's colour, pulsing while the prices are live or extended-hours
// prints, with no word over the column (now is the one between the days named at the sides). Where
// the sides have no room for the days' words, the chart goes without them (the user, 2026-12-05, of the words over a
// squeezed chart: "remvoe this on smaller screens").
// Ranks here are much closer than the columns, so a change of rank bends in an S about as wide as it is tall, in the
// middle of the stretch of line between two days, flat either side: every crossing in a stretch comes at its middle.
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all state in one `attrs` object with
// chainable accessors, _add() so a re-render updates elements instead of appending duplicates, width taken from the
// container and redrawn on resize. It only draws: the words, the shares and the colours come from the caller. The text
// wears the page's text colours and the lines and dots their funds' colours faded (styles.css .bump-*), so the header
// stays quiet beside the main chart (the user, 2026-12-05: "colors here are too punchy, and it takes attention away,
// try to dim out them, main attention still should stay on the chart").
//
//   new BlendBumpChart().container(el).data({ columns, items }).render();
//   columns: [{ id, label, note, opener, accent, ariaLabel, live, liveTitle }]   (note: a second, smaller line under the
//            label; opener: the label opens the blend's window, with ariaLabel; accent: the label in amber; live: the
//            price state of a middle column's figures, 'live' or 'extended' to pulse, else still; liveTitle: that state
//            in words, their hover)
//   items:   [{ id, name, color, nodes: [{ col, rank, value, name, move }] }]   (value: "47%"; name: a first or last
//            day's own name, beside its dot; move: { text, up } or null)
// An item's name goes in its figures in the middle column only (the user, 2026-12-05: "Let's display fund names in the
// center only"); an item with no figures there has it beside its dots instead, or nothing would name it. A first or
// last day's own name stands beside its dot whatever the middle has (the header's blend: "Balanced" where now is
// "Offensive").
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
      wordGap: 4,            // px between a middle figure's share, fund and move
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
      const unnamed = !item.nodes.some(n => n.col > 0 && n.col < last);
      return item.nodes.filter(n => n.col === 0 || n.col === last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n,
        name: n.name != null ? n.name : unnamed ? item.name : '', side: n.col === 0 ? 'start' : 'end' }));
    });
    const texts = labels._add('text.bump-side', sides).attr('text-anchor', d => d.side === 'start' ? 'end' : 'start').attr('dy', '0.35em');
    // Children with no data given take their parent's own (_add): one of each per label.
    texts._add('tspan.bump-value').text(d => d.node.value + (d.name ? ' ' : ''));
    texts._add('tspan.bump-name').text(d => d.name);
    const widest = (side) => d3.max(texts.filter(d => d.side === side).nodes(), t => t.getComputedTextLength()) || 0;
    // Half a rank's figures' height: a rank's centre stands that far in from the drawing's top and bottom edges.
    const tall = d3.max(texts.nodes(), t => t.getBBox().height) || 0;
    this.setState({ sideTexts: texts, startRoom: widest('start'), endRoom: widest('end'), halfRow: tall / 2 });
  }

  // A middle column's figures on the lines, as a small table: the share right-aligned, the fund's name, the day's move
  // right-aligned, every row as wide as the widest, so the lines from the left all end at the same place and the lines
  // to the right all start at the same place (the user, 2026-12-05: "make sure funds list starts and ends on the same
  // space"). A dot on their left in the price state's colour pulses while the prices are live or extended-hours
  // prints (the user: "only keep circle in the center pulsing to show latest price"); a hover says the state in words.
  drawMiddleLabels() {
    const { labels, data, liveRadius, midGap, wordGap } = this.getState();
    const last = data.columns.length - 1;
    const middle = data.items.flatMap(item => item.nodes.filter(n => n.col > 0 && n.col < last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n })));
    const groups = labels._add('g.bump-mid', middle)
      .classed('is-live', d => data.columns[d.node.col].live === 'live')
      .classed('is-extended', d => data.columns[d.node.col].live === 'extended');
    groups._add('title.bump-mid-title').text(d => data.columns[d.node.col].liveTitle || '');
    groups._add('circle.bump-now-pulse');
    groups._add('circle.bump-now');
    const part = (className, anchor, text) => groups._add(`text.${className}`).attr('text-anchor', anchor).attr('dy', '0.35em').text(text);
    const values = part('bump-mid-value', 'end', d => d.node.value);
    const names = part('bump-mid-name', 'start', d => d.item.name);
    const moves = part('bump-mid-move', 'end', d => d.node.move ? d.node.move.text : '')
      .classed('positive', d => !!d.node.move && d.node.move.up).classed('negative', d => !!d.node.move && !d.node.move.up);
    const widest = (texts) => d3.max(texts.nodes(), t => t.getComputedTextLength()) || 0;
    const moveWidth = widest(moves);
    // Each part's place from the row's left edge: the dot's centre, the share's right edge, the name's left edge, and
    // the row's width, where the move ends.
    const dotX = liveRadius, valueEnd = liveRadius * 2 + midGap + widest(values), nameX = valueEnd + wordGap;
    const width = nameX + widest(names) + (moveWidth ? wordGap + moveWidth : 0);
    this.setState({ midGroups: groups, midPlaces: { dotX, valueEnd, nameX }, midWidth: width });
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
    // Their height as placed: the label's line (measured alone: after a draw the note stands under it), and the note's
    // line under it.
    const colTall = (d3.max(texts.nodes(), t => t.querySelector('tspan.bump-col-label').getBBox().height) || 0) + (data.columns.some(d => d.note) ? this.getState().noteGap : 0);
    this.setState({ colTexts: texts, colTall, colWidths: texts.nodes().map(t => d3.max([...t.querySelectorAll('tspan')], line => line.getComputedTextLength())) });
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
    // A middle row runs midWidth centred on its column; its line out starts midGap after it.
    const gapMin = Math.max(s.colGapMin, midWidth / 2 + s.midGap + lineRoom + dotRadius);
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
    // Side layout: the days' words stand centred on the ranks, a note under each; over a rank or two they are the taller,
    // and the drawing grows to hold them, the ranks centred in it (the header's blend has a single one).
    const rowsTall = 2 * (s.padY + s.halfRow) + ranks * s.rowGap;
    const height = side ? Math.max(rowsTall, s.colTall + 2 * s.padY) : rowsTall;
    const top = (height - ranks * s.rowGap) / 2;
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

  // The middle rows centred on their column, all alike: where the lines meet them (from its column, `midIn` the dot's
  // centre, `midOut` midGap after the row) is the same for every row.
  positionMiddleLabels() {
    const { midGroups, columnX, midGap, liveRadius, midPlaces, midWidth } = this.getState();
    const left = -midWidth / 2;
    midGroups.attr('transform', d => `translate(${columnX(d.node.col)},${this.yOf(d.node.rank)})`);
    midGroups.selectAll('circle').attr('cx', left + midPlaces.dotX).attr('cy', 0).attr('r', liveRadius);
    midGroups.select('text.bump-mid-value').attr('x', left + midPlaces.valueEnd);
    midGroups.select('text.bump-mid-name').attr('x', left + midPlaces.nameX);
    midGroups.select('text.bump-mid-move').attr('x', left + midWidth);
    this.setState({ midIn: left + midPlaces.dotX, midOut: left + midWidth + midGap });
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

  // A fund's line from each day it is in to the next, if that is the next day: from a dot's centre or the middle rows'
  // right edge to the next dot (a middle row's live dot). Level when its rank stays; else flat, a round S in the
  // middle of the stretch (bendBase + bendStretch × its climb, up to the whole stretch), flat again.
  drawLines() {
    const { lines, data, columnX, midIn, midOut, bendBase, bendStretch } = this.getState();
    const last = data.columns.length - 1, middle = (n) => n.col > 0 && n.col < last;
    const path = (a, b) => {
      const x0 = columnX(a.col) + (middle(a) ? midOut : 0), x1 = columnX(b.col) + (middle(b) ? midIn : 0), y0 = this.yOf(a.rank), y1 = this.yOf(b.rank);
      if (y0 === y1) return `M${x0},${y0}H${x1}`;
      const mid = (x0 + x1) / 2, half = Math.min(x1 - x0, bendBase + bendStretch * Math.abs(y1 - y0)) / 2;
      return `M${x0},${y0}H${mid - half}C${mid},${y0} ${mid},${y1} ${mid + half},${y1}H${x1}`;
    };
    const steps = data.items.flatMap(item => d3.pairs(d3.sort(item.nodes, n => n.col)).filter(([a, b]) => b.col === a.col + 1).map(([a, b]) => ({ id: `${item.id}-${a.col}`, item, a, b })));
    lines._add('path.bump-line', steps).attr('d', d => path(d.a, d.b)).style('--fund', d => d.item.color);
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
      .style('--fund', d => d.item.color);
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
