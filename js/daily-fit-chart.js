// The daily fits' grid (js/daily-fit.js): one strip for the whole year, a column a trading
// day, a row a start year. The user (2026-12-14): "can you do a single horizontal scrollable
// instead of wrapped like these? in each cell, show the compounded percentage change ...
// Show actual ticker name inside every cell". The rows' names stay in place at the left and
// the days scroll sideways under the months' names and the days' numbers. A cell holds two
// lines of text on its colour; an empty cell is not run yet.
//
// Built on the reusable D3 chart convention (.claude/skills/d3-charts): all state in one
// `attrs` object with chainable accessors, _add() so a re-render updates elements instead of
// appending duplicates, the room taken from the container. The strip is as wide as its days
// and as high as its rows; the container only says how much of it shows at once.
// It only draws: what a cell stands for, its colours, its two lines and the tooltip's text
// belong to the caller, which hears about the pointer through onHover / onLeave.
//
//   new DailyFitChart().container(el).data({ months, rows })
//     .fillOf(cell => colour).inkOf(cell => colour).textsOf(cell => [top, bottom]).render();
//   months: [{ id, label, days: [date] }]
//   rows:   [{ id, label, apart, cells: Map(date -> the caller's cell) }]   apart: a gap above the row
//
// d3 loads deferred (index.html), so nothing here touches it before the first instance is made.
class DailyFitChart {
  constructor() {
    const attrs = {
      id: 'ID' + Math.floor(Math.random() * 1000000),
      svgWidth: 400,       // the container's room: what shows of the strip at once
      svgHeight: 200,      // set from the rows at every render (calculateProperties)
      marginTop: 2,
      marginBottom: 4,
      marginRight: 2,
      marginLeft: 2,
      namesWidth: 92,      // px, the column of the rows' names that stays in place
      container: 'body',
      data: null,
      fillOf: null,        // (cell) => a CSS colour
      inkOf: null,         // (cell) => the colour of its text
      textsOf: null,       // (cell) => [the top line, the bottom line]
      cellWidth: 48,       // px, a day's column: room for a ticker and a percentage
      cellHeight: 34,      // px, a row: two lines of text
      cellGap: 2,          // px between two cells
      cellRadius: 3,
      lineAt: [0.34, 0.72],   // where a cell's two lines stand, as shares of its height
      monthGap: 10,        // px between two months
      apartGap: 8,         // px above a row set apart
      titleHeight: 16,     // px, a month's name
      numberHeight: 14,    // px, the days' numbers
      pictureTitleHeight: 26,   // px, the line of text over a picture of the strip
      picturePad: 12,           // px around a picture
      onHover: null,       // (cell, event) over a cell that is run
      onLeave: null,       // () when the pointer leaves it
      firstRender: true,
      chartWidth: null,
      chartHeight: null,
      layout: null,        // where each day and each row stands (calculateProperties)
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
    this.drawNames();
    this.drawHead();
    this.drawRows();
    this.setState({ firstRender: false });
    return this;
  }

  // Where each day stands along the strip (a gap before each month but the first) and each row down it
  // (a gap above each row set apart).
  calculateProperties() {
    const { marginLeft, marginTop, marginRight, marginBottom, data, cellWidth, cellHeight, monthGap, apartGap, titleHeight, numberHeight } = this.getState();
    const months = data.months.map((month, turn) => ({ id: month.id, label: month.label, turn, count: month.days.length }));
    const monthX = d3.cumsum(months, month => month.count * cellWidth + monthGap).map((end, turn) => end - months[turn].count * cellWidth - monthGap);
    const days = data.months.flatMap((month, turn) => month.days.map((date, at) => ({ id: date, date, number: +date.slice(8), x: monthX[turn] + at * cellWidth })));
    const rowY = d3.cumsum(data.rows, row => (row.apart ? apartGap : 0)).map((gaps, turn) => gaps + turn * cellHeight);
    const head = titleHeight + numberHeight;
    const chartWidth = days.length ? days[days.length - 1].x + cellWidth : 0;
    const chartHeight = head + (data.rows.length ? rowY[rowY.length - 1] + cellHeight : 0);
    this.setState({ chartWidth, chartHeight, svgHeight: chartHeight + marginTop + marginBottom,
      layout: { months: months.map((month, turn) => Object.assign(month, { x: monthX[turn] })), days, rowY, head, stripWidth: chartWidth + marginLeft + marginRight } });
  }

  // Two drawings side by side: the names, which stay, and the strip in a box that scrolls sideways.
  drawSvgAndWrappers() {
    const { d3Container, svgHeight, marginLeft, marginTop, namesWidth, layout } = this.getState();
    const names = d3Container._add('div.strip-names')._add('svg.daily-fit-names').attr('width', namesWidth).attr('height', svgHeight)
      ._add('g.chart').attr('transform', `translate(0,${marginTop})`);
    const svg = d3Container._add('div.strip-scroll')._add('svg.daily-fit-grid').attr('width', layout.stripWidth).attr('height', svgHeight);
    const chart = svg._add('g.chart').attr('transform', `translate(${marginLeft},${marginTop})`);
    this.setState({ svg, chart, names });
  }

  rowsPlaced() {
    const { data, layout } = this.getState();
    return data.rows.map((row, turn) => ({ id: row.id, row, y: layout.head + layout.rowY[turn] }));
  }

  drawNames() {
    const { names, namesWidth, cellHeight, cellGap } = this.getState();
    names._add('text.row-name', this.rowsPlaced())
      .attr('x', namesWidth - 8).attr('y', r => r.y + (cellHeight - cellGap) / 2)
      .attr('text-anchor', 'end').attr('dominant-baseline', 'central').text(r => r.row.label);
  }

  // The months' names, each over its first day, and every day's number over its column.
  drawHead() {
    const { chart, layout, titleHeight, cellWidth, cellGap } = this.getState();
    chart._add('text.month-title', layout.months).attr('x', month => month.x).attr('y', titleHeight - 5).text(month => month.label);
    chart._add('text.day-number', layout.days)
      .attr('x', day => day.x + (cellWidth - cellGap) / 2).attr('y', layout.head - 4).attr('text-anchor', 'middle').text(day => day.number);
  }

  // A row of cells for each start year. _add() reads a function of the parent's datum once, off the first
  // parent, so what differs from row to row is drawn row by row.
  drawRows() {
    const { chart, layout, fillOf, inkOf, textsOf, cellWidth, cellHeight, cellGap, cellRadius, lineAt, onHover, onLeave } = this.getState();
    const width = cellWidth - cellGap, height = cellHeight - cellGap, lineY = lineAt.map(share => height * share);
    chart._add('g.fit-row', this.rowsPlaced()).attr('transform', r => `translate(0,${r.y})`).each(function (r) {
      const line = d3.select(this), cells = layout.days.map(day => Object.assign({ row: r.row, cell: r.row.cells.get(day.date) || null }, day));
      const run = cells.filter(c => c.cell).map(c => Object.assign(c, { texts: textsOf(c.cell), ink: inkOf(c.cell) }));
      line._add('rect.fit-cell', cells)
        .attr('x', c => c.x).attr('y', 0).attr('width', width).attr('height', height).attr('rx', cellRadius)
        .classed('is-waiting', c => !c.cell)
        .style('fill', c => (c.cell ? fillOf(c.cell) : null))   // a style: it must win over the stylesheet's fill of a waiting cell
        .on('mousemove click', (event, c) => { if (c.cell && onHover) onHover(c, event); else if (onLeave) onLeave(); })
        .on('mouseleave', () => { if (onLeave) onLeave(); });
      ['cell-fund', 'cell-change'].forEach((name, k) => {
        line._add('text.' + name, run.filter(c => c.texts[k]))
          .attr('x', c => c.x + width / 2).attr('y', lineY[k]).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .style('fill', c => c.ink).text(c => c.texts[k]);
      });
    });
  }

  // The whole strip as one standalone drawing, for a picture: the names beside every day, the days out of
  // sight too, under a line of text, on `background`. A picture carries no stylesheet, so what the page's
  // stylesheet gives each text and each cell is written onto its copy; the title is written as a month's
  // name is. { text (the SVG), width, height }.
  picture(title, background) {
    const { d3Container, svgHeight, namesWidth, layout, pictureTitleHeight, picturePad } = this.getState();
    const width = namesWidth + layout.stripWidth + 2 * picturePad, height = pictureTitleHeight + svgHeight + 2 * picturePad;
    const root = d3.create('svg').attr('xmlns', 'http://www.w3.org/2000/svg').attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`);
    const STYLES = ['font-family', 'font-size', 'font-weight', 'fill', 'stroke', 'stroke-width'];
    const styled = (copy, live) => { const css = getComputedStyle(live); STYLES.forEach(name => copy.style.setProperty(name, css.getPropertyValue(name))); return copy; };
    root.append('rect').attr('width', width).attr('height', height).attr('fill', background);
    styled(root.append('text').attr('x', picturePad).attr('y', picturePad + pictureTitleHeight / 2).attr('dominant-baseline', 'central').text(title).node(), d3Container.select('.month-title').node());
    ['svg.daily-fit-names', 'svg.daily-fit-grid'].forEach((part, k) => {
      const live = d3Container.select(part).node(), copy = live.cloneNode(true), marks = 'text, rect', copies = copy.querySelectorAll(marks);
      live.querySelectorAll(marks).forEach((node, i) => styled(copies[i], node));
      root.node().appendChild(d3.select(copy).attr('x', picturePad + k * namesWidth).attr('y', picturePad + pictureTitleHeight).node());
    });
    return { text: new XMLSerializer().serializeToString(root.node()), width, height };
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
      // With no data given: one element per parent, carrying the parent's datum
      // (a parent with none gets its class name). No parents, no elements:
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
