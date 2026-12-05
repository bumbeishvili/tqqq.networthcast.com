// The header's Strategy blend as a bump chart (js/strategy-library.js slMixBump): a column for each day (the close
// before, now, the next close if prices stay where they are), a dot for each fund at its rank that day (largest share
// at the top), a line for each fund from day to day. The user, 2026-12-05, with a picture of a rank chart: "can we
// display it in a ordered sequence chart".
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all state in one `attrs` object with
// chainable accessors, _add() so a re-render updates elements instead of appending duplicates, width taken from the
// container and redrawn on resize. It only draws: the words, the shares and the colours come from the caller.
//
//   new BlendBumpChart().container(el).data({ columns, items }).render();
//   columns: [{ id, label, note, opener, accent, ariaLabel }]   (note: a second, smaller line under the label;
//            opener: the label opens the blend's window, with ariaLabel; accent: the label in amber)
//   items:   [{ id, name, color, nodes: [{ col, rank, value, move }] }]   (value: "47%"; move: { text, up } or null)
// A fund's name goes beside its dot in the first column and in the last; a fund in neither has it in its label above
// its dot in the middle one.
//
// d3 loads deferred (index.html), so nothing here touches it before the first instance is made.
class BlendBumpChart {
  constructor() {
    const attrs = {
      id: 'ID' + Math.floor(Math.random() * 1000000),
      svgWidth: 400,
      svgHeight: 0,          // set on every render from the number of ranks
      maxWidth: 560,         // the most of the container's width it takes, centred in it
      container: 'body',
      data: null,
      headerHeight: 30,      // the columns' labels: two lines
      rowGap: 24,            // px between ranks: room for a label above a dot between two lines
      topRoom: 16,           // above the first rank: the middle column's labels sit over their dots
      bottomRoom: 6,
      dotRadius: 4,
      labelGap: 8,           // px between a dot and its label beside it
      firstRender: true,
      columnX: null,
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
    this.drawSvgAndWrappers();
    this.drawSideLabels();
    this.placeColumns();
    this.drawColumnLabels();
    this.drawLines();
    this.drawDots();
    this.drawMiddleLabels();
    return this;
  }

  calculateProperties() {
    const { data, headerHeight, rowGap, topRoom, bottomRoom } = this.getState();
    const ranks = d3.max(data.items.flatMap(item => item.nodes.map(n => n.rank))) ?? 0;
    this.setState({ svgHeight: headerHeight + topRoom + ranks * rowGap + bottomRoom + 4 });
  }

  drawSvgAndWrappers() {
    const { d3Container, svgWidth, svgHeight } = this.getState();
    const svg = d3Container._add('svg.bump-svg')
      .attr('width', svgWidth)
      .attr('height', svgHeight)
      .attr('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    const chart = svg._add('g.chart');
    this.setState({ svg, chart });
  }

  // A rank's height.
  yOf(rank) {
    const { headerHeight, topRoom, rowGap } = this.getState();
    return headerHeight + topRoom + rank * rowGap;
  }

  // The labels beside the first column's dots and the last's: "47% SQQQ", the share then the fund in its colour.
  // Drawn first, then measured: the columns stand clear of the widest on each side.
  drawSideLabels() {
    const { chart, data } = this.getState();
    const last = data.columns.length - 1;
    const sides = data.items.flatMap(item => item.nodes.filter(n => n.col === 0 || n.col === last)
      .map(n => ({ id: `${item.id}-${n.col}`, item, node: n, side: n.col === 0 ? 'start' : 'end' })));
    const labels = chart._add('text.bump-side', sides)
      .attr('text-anchor', d => d.side === 'start' ? 'end' : 'start')
      .attr('dy', '0.35em');
    // Children with no data given take their label's own (_add): one of each per label.
    labels._add('tspan.bump-value').text(d => d.node.value + ' ');
    labels._add('tspan.bump-name').text(d => d.item.name).style('fill', d => d.item.color);
    const widest = (side) => d3.max(labels.filter(d => d.side === side).nodes(), n => n.getComputedTextLength()) || 0;
    this.setState({ sideLabels: labels, startRoom: widest('start'), endRoom: widest('end') });
  }

  // The columns spread between the side labels.
  placeColumns() {
    const { data, svgWidth, startRoom, endRoom, labelGap, dotRadius, sideLabels } = this.getState();
    const x0 = startRoom + labelGap + dotRadius + 2, x1 = svgWidth - endRoom - labelGap - dotRadius - 2;
    const columnX = d3.scalePoint().domain(d3.range(data.columns.length)).range([x0, x1]);
    sideLabels
      .attr('x', d => columnX(d.node.col) + (d.side === 'start' ? -1 : 1) * (labelGap + dotRadius))
      .attr('y', d => this.yOf(d.node.rank));
    this.setState({ columnX });
  }

  // Each column's words over it, a second line under them when it has a note. The first column's are anchored to its
  // left edge's room and the last's to the right edge, so long words stay inside the drawing.
  drawColumnLabels() {
    const { chart, data, columnX, svgWidth } = this.getState();
    const labels = chart._add('text.bump-col', data.columns)
      .attr('text-anchor', 'middle')
      .attr('tabindex', d => d.opener ? 0 : null)
      .attr('role', d => d.opener ? 'button' : null)
      .attr('aria-label', d => d.opener ? d.ariaLabel : null)
      .classed('sl-mix-flag', d => d.opener)
      .classed('is-now', d => d.accent);
    labels._add('tspan.bump-col-label').text(d => d.label);
    labels._add('tspan.bump-col-note').attr('dy', '1.15em').text(d => d.note || '');
    labels._add('title.bump-col-title').text(d => d.opener ? 'Click to open additional details' : '');
    labels.each(function (d, i) {
      const width = this.getBBox().width, x = Math.min(Math.max(columnX(i), width / 2), svgWidth - width / 2);
      d3.select(this).attr('y', 11);
      d3.select(this).selectAll('tspan').attr('x', x);
    });
  }

  // A fund's line through the days it has a dot on, broken where it has none.
  drawLines() {
    const { chart, data, columnX } = this.getState();
    const line = d3.line().curve(d3.curveBumpX).x(n => columnX(n.col)).y(n => this.yOf(n.rank));
    const runs = data.items.flatMap(item => {
      const nodes = d3.sort(item.nodes, n => n.col), out = [];
      for (const n of nodes) {
        const run = out[out.length - 1];
        if (run && run.nodes[run.nodes.length - 1].col === n.col - 1) run.nodes.push(n);
        else out.push({ id: `${item.id}-${n.col}`, item, nodes: [n] });
      }
      return out.filter(run => run.nodes.length > 1);
    });
    chart._add('path.bump-line', runs).attr('d', d => line(d.nodes)).style('stroke', d => d.item.color);
    chart.selectAll('path.bump-line').lower();
  }

  drawDots() {
    const { chart, data, columnX, dotRadius } = this.getState();
    const dots = data.items.flatMap(item => item.nodes.map(n => ({ id: `${item.id}-${n.col}`, item, node: n })));
    chart._add('circle.bump-dot', dots)
      .attr('cx', d => columnX(d.node.col))
      .attr('cy', d => this.yOf(d.node.rank))
      .attr('r', dotRadius)
      .style('fill', d => d.item.color);
  }

  // The middle columns' shares over their dots, with the day's move after them; the fund's name too when its line
  // reaches neither side.
  drawMiddleLabels() {
    const { chart, data, columnX } = this.getState();
    const last = data.columns.length - 1;
    const middle = data.items.flatMap(item => {
      const named = item.nodes.some(n => n.col === 0 || n.col === last);
      return item.nodes.filter(n => n.col > 0 && n.col < last).map(n => ({ id: `${item.id}-${n.col}`, item, node: n, named }));
    });
    const labels = chart._add('text.bump-mid', middle)
      .attr('text-anchor', 'middle')
      .attr('x', d => columnX(d.node.col))
      .attr('y', d => this.yOf(d.node.rank) - 7);
    labels._add('tspan.bump-value').text(d => d.node.value);
    labels._add('tspan.bump-name').text(d => d.named ? '' : ' ' + d.item.name).style('fill', d => d.item.color);
    labels._add('tspan.bump-move').text(d => d.node.move ? ' ' + d.node.move.text : '')
      .classed('positive', d => !!d.node.move && d.node.move.up).classed('negative', d => !!d.node.move && !d.node.move.up);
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

  // The container's width (up to maxWidth) is the chart's width, now and after every resize.
  setDynamicContainer() {
    const attrs = this.getState();
    const d3Container = d3.select(attrs.container);
    const measure = () => {
      const rect = d3Container.node().getBoundingClientRect();
      if (rect.width > 0) attrs.svgWidth = Math.min(rect.width, attrs.maxWidth);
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
