// The Strategy tree's picture (strategy-tree.html, js/strategy-tree.js): a main strategy at the left, and to the right
// of every box the two boxes that add one block to it, down to the last column. The user, 2026-12-21: "i want actual
// visual tree to check down to 2x leaves", "let's not have expand collapse functionality", then, of the page in the
// site: "give it a heavy visual treet so it sits within website style, also make it more compact so it can fit
// single page".
//
// So the whole tree takes the room its container has, in both directions: the last column's boxes share the height,
// the columns share the width, and nothing scrolls while a box keeps its least size (boxMinWidth, boxMinHeight). Under
// that the picture keeps the least size and its container scrolls.
//
// A box is a link (an <a> over the drawing, so its text cuts as text does): a band in its block's colour with the
// block's mark and the mark of the days it works on, then the strategy's name over its figures. The lines are an SVG
// under the boxes. The way from the main strategy to the best last box is drawn in the accent, the way to the box
// under the pointer in the text's colour. The marks are said in words once, in the corner under the main strategy,
// which no box ever takes.
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all state in one `attrs` object with
// chainable accessors, _add() so a re-render updates elements instead of appending duplicates, the size taken from
// the container and redrawn on resize. It only draws: the names, the marks, the figures and the links come from the
// caller.
//
//   new StrategyTreeChart().container(el).data({ columns, key, root }).render();
//   columns: ['Main', '2 combined', ...]                      one word over each column
//   key:     [{ mark, kind, word }]                           the marks in words (kind: as a box's, 'best' or '')
//   root:    { id, name, kind, mark, kindTitle, days, daysTitle, figures: [{ text, tone, title }], best, link, children }
//            kind: 'main' or a block's kind (the band's colour, styles: .tree-box--<kind>); mark: the band's sign;
//            days: the sign of the days the block works on ('' for every day); figures: the first is the headline;
//            tone: 'up', 'down' or '' ; link: a promise of the box's address, or null for a box that is no link.
class StrategyTreeChart {
  constructor() {
    const attrs = {
      id: 'ID' + Math.floor(Math.random() * 1000000),
      svgWidth: 400,
      svgHeight: 300,
      container: 'body',
      data: null,
      headHeight: 22,        // px for the words over the columns
      linkGap: 22,           // px of line between a box and the boxes it splits into
      boxGap: 5,             // px between two boxes of the last column
      boxMinWidth: 168,
      boxMinHeight: 30,      // two lines of a box's text
      boxMaxHeight: 50,
      firstRender: true,
    };
    this.getState = () => attrs;
    this.setState = (d) => Object.assign(attrs, d);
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
    this.drawColumns();
    this.drawKey();
    this.drawLinks();
    this.drawBoxes();
    this.setState({ firstRender: false });
    return this;
  }

  // Where every box goes: the last column's boxes evenly down the height, a box with boxes to its right at their middle.
  calculateProperties() {
    const { data, svgWidth, svgHeight, headHeight, linkGap, boxGap, boxMinWidth, boxMinHeight, boxMaxHeight } = this.getState();
    const root = d3.hierarchy(data.root), leaves = root.leaves().length, columns = root.height + 1;
    const width = Math.max(svgWidth, columns * boxMinWidth + (columns - 1) * linkGap);
    const height = Math.max(svgHeight, headHeight + leaves * (boxMinHeight + boxGap));
    const boxWidth = (width - (columns - 1) * linkGap) / columns, slot = (height - headHeight) / leaves;
    const boxHeight = Math.min(boxMaxHeight, slot - boxGap);
    d3.cluster().size([height - headHeight, 1]).separation(() => 1)(root);
    const nodes = root.descendants();
    nodes.forEach((node) => {
      node.id = node.data.id;
      node.left = node.depth * (boxWidth + linkGap);
      node.middle = headHeight + node.x;
    });
    // A way: the boxes from the main strategy to a box, by id.
    const wayTo = (node) => new Set(node.ancestors().map(a => a.id));
    const best = nodes.find(node => node.data.best);
    this.setState({ nodes, links: root.links().map(link => ({ ...link, id: link.target.id })), width, height, boxWidth, boxHeight, columns, wayTo, bestWay: best ? wayTo(best) : new Set() });
  }

  drawSvgAndWrappers() {
    const { d3Container, width, height } = this.getState();
    const stage = d3Container._add('div.tree-stage').style('width', width + 'px').style('height', height + 'px');
    const svg = stage._add('svg.tree-lines').attr('width', width).attr('height', height);
    const chart = svg._add('g.chart');
    const boxes = stage._add('div.tree-boxes');
    this.setState({ stage, svg, chart, boxes });
  }

  drawColumns() {
    const { stage, data, boxWidth, linkGap, headHeight } = this.getState();
    stage._add('div.tree-columns').style('height', headHeight + 'px')
      ._add('span.tree-column', data.columns.map((text, k) => ({ id: 'column' + k, text, k })))
      .style('left', d => d.k * (boxWidth + linkGap) + 'px').style('width', boxWidth + 'px')
      .text(d => d.text);
  }

  drawKey() {
    const { stage, data, boxWidth } = this.getState();
    const item = stage._add('div.tree-key').style('width', boxWidth + 'px')._add('span.tree-key-item', data.key.map((entry, k) => ({ ...entry, id: 'key' + k })));
    item._add('span.tree-key-mark').attr('class', d => `tree-key-mark${d.kind ? ' tree-key-mark--' + d.kind : ''}`).text(d => d.mark);
    item._add('span.tree-key-word').text(d => d.word);
  }

  drawLinks() {
    const { chart, links, boxWidth, bestWay } = this.getState();
    const curve = d3.linkHorizontal().source(d => [d.source.left + boxWidth, d.source.middle]).target(d => [d.target.left, d.target.middle]);
    chart._add('path.tree-link', links).attr('d', curve).classed('tree-link--best', d => bestWay.has(d.target.id));
    // The best way's lines over the others, so no grey line crosses them.
    chart.selectAll('path.tree-link--best').raise();
  }

  drawBoxes() {
    const { boxes, chart, nodes, boxWidth, boxHeight, wayTo } = this.getState();
    const box = boxes._add('a.tree-box', nodes)
      .attr('class', d => `tree-box tree-box--${d.data.kind}${d.data.best ? ' tree-box--best' : ''}`)
      .attr('target', '_blank').attr('rel', 'noopener')
      .attr('title', d => d.data.tip)
      .style('left', d => d.left + 'px').style('top', d => d.middle - boxHeight / 2 + 'px')
      .style('width', boxWidth + 'px').style('height', boxHeight + 'px');
    // A box's address comes when it is packed; a box without one is drawn faded and leads nowhere.
    box.each(function (d) {
      const a = d3.select(this).attr('href', null).classed('tree-box--no-link', true);
      if (!d.data.link) return;
      d.data.link.then((href) => { if (d3.select(this).datum() === d) a.attr('href', href).classed('tree-box--no-link', false); });
    });
    const band = box._add('span.tree-box-band');
    band._add('span.tree-box-mark').attr('title', d => d.data.kindTitle).text(d => d.data.mark);
    band._add('span.tree-box-days').attr('title', d => d.data.daysTitle).text(d => d.data.days);
    const body = box._add('span.tree-box-body');
    body._add('span.tree-box-name').text(d => d.data.name);
    // Each box's own figures: _add gives a function of the data the first box's datum only, so one box at a time.
    body._add('span.tree-box-figures').each(function (d) {
      d3.select(this)._add('span.tree-figure', d.data.figures.map((figure, k) => ({ ...figure, id: 'figure' + k })))
        .attr('class', figure => `tree-figure${figure.tone ? ' tree-figure--' + figure.tone : ''}`)
        .attr('title', figure => figure.title).text(figure => figure.text);
    });
    // The way to the box under the pointer, or the one with the keyboard's focus.
    const light = (way) => {
      boxes.selectAll('a.tree-box').classed('tree-box--on-way', d => !!way && way.has(d.id));
      chart.selectAll('path.tree-link').classed('tree-link--on-way', d => !!way && way.has(d.target.id)).filter(d => !!way && way.has(d.target.id)).raise();
    };
    box.on('pointerenter focus', (event, d) => light(wayTo(d))).on('pointerleave blur', () => light(null));
  }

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
      if (!bindData) bindData = container.datum() ? (d) => [d] : [className];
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
      if (className == 'not-good') {
        selection.attr('stroke', 'red').attr('stroke-width', 10);
        selection.selectAll('title').data(['not-good']).join('title').text("You don't have a class set for this element!");
      }
      return selection;
    };
  }

  // The container's own size is the picture's: its width as in every chart here, and its height too. Whole pixels,
  // so the picture never passes its container by a part of one and brings a scroll bar. The container is watched
  // itself, not the window: the head over it grows when its fonts arrive or its line breaks.
  setDynamicContainer() {
    const attrs = this.getState();
    const d3Container = d3.select(attrs.container);
    const measure = () => {
      const rect = d3Container.node().getBoundingClientRect(), before = [attrs.svgWidth, attrs.svgHeight];
      if (rect.width > 0) attrs.svgWidth = Math.floor(rect.width);
      if (rect.height > 0) attrs.svgHeight = Math.floor(rect.height);
      return before[0] !== attrs.svgWidth || before[1] !== attrs.svgHeight;
    };
    measure();
    if (attrs.firstRender) new ResizeObserver(() => { if (measure()) this.render(); }).observe(d3Container.node());
    this.setState({ d3Container });
  }
}
