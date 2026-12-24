// The Strategy tree page (strategy-tree.html; Resources > Strategy tree). The user, 2026-12-21: "merge bare
// strategies, test between 2010-2025 and see which are the best mergable ... basically I want a tree", "that I can
// see wht's the best strategies, that depict 5 merged strategies", "when I click on the node, it will redirect me ...
// with that strategy mix automatically added as a new strategy", then "let's make this tree as part of the website".
//
// The numbers are made ahead (scripts/build-strategy-tree.cjs -> data/strategy-tree.json): for each rule the tree
// under every bare strategy of the library, the best combination first. The file holds only the boxes that have had
// their fit (the site's map on the same years and funds, scripts/fit-strategy-tree.cjs), each with the fit's settings
// and numbers. This file lists the main strategies that are ready (fitted, and each of their first combinations
// too: the user, 2026-12-22, "why does it show unready ones"), draws the chosen one's tree
// (js/strategy-tree-chart.js) and gives every box its link.
//
// A box's link is the site's own share link: one saved strategy in the fragment's `scz` (js/controls.js; read by
// importSharedConfigs in js/saved-configs.js, which adds it as a strategy that is kept only when saved). The main
// strategy alone travels by its library number, a combination as a custom strategy with the name, the code and the
// rules the builder gives it, both with the settings the box's numbers are of (stitchCode and stitchName in js/strategy-library-code.js, stitchRules in
// js/strategy-stitcher.js): the page loads the site's files and runs the builder itself, so nothing of it is written
// twice and a link holds the very strategy its box's numbers are of.
//
// In a function of its own: the site's files fill the page's names, and a name used twice stops a script.
(() => {
  const DATA_FILE = 'data/strategy-tree.json';
  const SITE = './';            // the backtesting platform: this page's own folder
  const SHARE_KEY = 'scz';      // a share link's saved strategies (SHARE_FRAGMENT_PARAMS in js/controls.js)
  // The rules of the file, in words (the file says which one a visit opens on: its `first`).
  const RULE_WORDS = { growth: 'Most growth', ratio: 'Most growth for the fall', settings: 'Most growth per setting', trades: 'Most growth per trade' };
  const RULE_TIPS = { growth: 'Growth a year', ratio: 'Growth a year for each point of the biggest fall', settings: 'Growth a year for each setting in use', trades: 'Growth a year above TQQQ held, for each trade' };
  // The marks of a box: its block's kind (STITCH_ROLES) in the band, the days it works on (STITCH_GATES) at the right.
  const MAIN_KIND = 'main', MAIN_MARK = '●', ROLE_MARK = { exit: '↓', fill: '↑' }, GATE_MARK = { up: '↗', down: '↘' };
  const BEST_MARK = '★', FALL_MARK = '▾', SETTINGS_MARK = '⚙', TRADES_MARK = '⇄';
  const READY_WORD = 'Ready', READY_TIP = 'Strategies fitted with their combinations / all strategies';
  const FALL_WORD = 'Fall';
  const OFF_KIND = 'off', OFF_MARK = '○', OFF_WORD = 'Off';   // a block a fit turned off (STITCH_ROLE_OFF)
  const MINUS = '−';

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pct = (v) => Math.round(v) + '%';
  const signed = (v) => (v >= 0 ? '+' : MINUS) + Math.abs(Math.round(v)) + '%';
  const year = (date) => +date.slice(0, 4);
  // What stops the page, said on the page: a broken tree must not look like a working one.
  function fail(text) { const note = document.getElementById('tree-failed'); note.textContent = text; note.hidden = false; }

  let file = null, ruleId = null, chosen = null, chart = null;
  const ruleNow = () => file.rules.find(rule => rule.id === ruleId);
  const strategyOf = (box) => file.strategies[box.s];
  const partOf = (strategy) => ({ n: strategy.n, name: strategy.name });   // as the builder takes a strategy
  const bestOf = (box) => (box.best ? box : (box.children || []).map(bestOf).find(Boolean));
  // The days after the window, as their years: "2026".
  const afterWord = () => { const first = year(file.to) + 1, last = year(file.last); return last > first ? `${first}–${String(last).slice(2)}` : String(first); };

  // The library the page loaded, as the file's maker stamps the one it ran (STAMP in scripts/build-strategy-tree.cjs).
  const libraryStamp = (strategies) => codeFingerprint(stitchCode(
    [partOf(strategies[0])].concat(strategies.slice(1).map(s => ({ ...partOf(s), role: STITCH_ROLES[0].value, gate: STITCH_GATES[0].value }))), stitchName([strategies[0].name])));

  // A box's strategy as a share link carries a saved one.
  function sharedOf(way) {
    const box = way[way.length - 1], params = box.fit.params;
    if (way.length === 1) return { type: 'custom', name: strategyOf(box).name, params, lib: strategyOf(box).n };
    const parts = way.map((b, k) => (k ? { ...partOf(strategyOf(b)), role: b.role, gate: b.gate } : partOf(strategyOf(b)))), name = stitchName(parts.map(part => part.name));
    return { type: 'custom', name, params, code: stitchCode(parts, name), desc: stitchRules(parts) };
  }
  let packFailed = false;
  const linkOf = (way) => packSharePayload(JSON.stringify([sharedOf(way)])).then((packed) => {
    if (!packed) { if (!packFailed) { packFailed = true; fail('This browser cannot pack a strategy into a link: the boxes are not links.'); } throw new Error('strategy tree: the link of a box could not be packed'); }
    return `${SITE}#${SHARE_KEY}=${packed}`;
  });

  // A figure of a box or a row: the growth a year, the biggest fall, the settings in use, the trades in the window
  // (as a log's "Strategy trades only" counts them), the days after the window.
  const figuresOf = (box) => { const now = box.fit; return [
    { text: pct(now.cagr), tone: '', title: `Growth a year, ${year(file.from)}–${year(file.to)}` },
    { text: FALL_MARK + pct(now.dd), tone: 'down', title: 'Biggest fall' },
    { text: SETTINGS_MARK + now.settings, tone: '', title: `${now.settings} settings` },
    { text: TRADES_MARK + now.trades, tone: '', title: `${now.trades} trades, ${year(file.from)}–${year(file.to)}` },
    { text: `${afterWord()} ${signed(now.after)}`, tone: now.after >= 0 ? 'up' : 'down', title: `${afterWord()}, to ${file.last}` },
  ]; };
  const named = (list, value) => list.find(item => item.value === value);
  // The block at a place of a box's way, as the box's strategy has it: the kind and the days it was found with, or
  // the ones its fit gave it (a fit may change both, or turn the block off).
  function blockAt(way, place) {
    const set = way[way.length - 1].fit ? way[way.length - 1].fit.params : {};
    return { role: set[stitchRoleId(place)] ?? way[place].role, gate: set[stitchGateId(place)] ?? way[place].gate };
  }
  const blockMarks = (block) => (block.role === STITCH_ROLE_OFF ? OFF_MARK : ROLE_MARK[block.role] + (GATE_MARK[block.gate] || ''));
  // A box's whole strategy in a line, for its tip: the main strategy, then each block with its marks.
  const wayWords = (way) => way.map((box, place) => (place ? blockMarks(blockAt(way, place)) + ' ' : '') + strategyOf(box).name).join('  +  ');
  // A box of the file as the chart draws it.
  function drawn(way, id) {
    const box = way[way.length - 1], block = way.length > 1 ? blockAt(way, way.length - 1) : null, off = !!block && block.role === STITCH_ROLE_OFF;
    const role = block && !off ? named(STITCH_ROLES, block.role) : null, gate = block && !off ? named(STITCH_GATES, block.gate) : null;
    return {
      id, name: strategyOf(box).name, tip: wayWords(way), best: !!box.best,
      kind: off ? OFF_KIND : role ? role.value : MAIN_KIND, mark: off ? OFF_MARK : role ? ROLE_MARK[role.value] : MAIN_MARK, kindTitle: off ? OFF_WORD : role ? role.label : STITCH_MAIN_TIP,
      days: gate ? (GATE_MARK[gate.value] || '') : '', daysTitle: gate ? gate.label : '',
      figures: figuresOf(box), link: linkOf(way).catch((error) => { console.error(error); return null; }),
      children: (box.children || []).map((child, k) => drawn(way.concat([child]), `${id}-${k}`)),
    };
  }
  const depthOf = (box) => 1 + Math.max(0, ...(box.children || []).map(depthOf));

  function drawRules() {
    const at = document.getElementById('tree-rule'); at.textContent = '';
    file.rules.forEach((rule) => {
      const b = el('button', 'tree-rule-button', RULE_WORDS[rule.id]);
      b.type = 'button'; b.title = RULE_TIPS[rule.id]; b.setAttribute('aria-pressed', String(rule.id === ruleId));
      b.onclick = () => { ruleId = rule.id; draw(); };
      at.append(b);
    });
  }
  // The list: the strategies that are ready, the best first, under the count of them.
  const listed = () => ruleNow().trees.filter(tree => tree.ready);
  function drawList() {
    const trees = listed(), at = document.getElementById('tree-list'); at.textContent = '';
    const head = el('div', 'tree-list-head'); head.title = READY_TIP;
    head.append(el('span', 'tree-held-name', READY_WORD), el('span', 'tree-figure', `${trees.length} / ${file.strategies.length}`));
    at.append(head);
    trees.forEach((tree, k) => {
      const best = bestOf(tree), row = el('button', 'tree-row' + (tree.s === chosen ? ' tree-row--on' : ''));
      row.type = 'button'; row.title = strategyOf(tree).name;
      row.style.setProperty('--share', Math.max(0, tree.score / trees[0].score * 100).toFixed(1) + '%');
      const figures = el('span', 'tree-row-figures');
      figuresOf(best).slice(0, 2).forEach(figure => { const f = el('span', 'tree-figure' + (figure.tone ? ' tree-figure--' + figure.tone : ''), figure.text); f.title = figure.title; figures.append(f); });
      row.append(el('span', 'tree-row-rank', String(k + 1)), el('span', 'tree-row-name', strategyOf(tree).name), figures);
      row.onclick = () => { chosen = tree.s; draw(); };
      at.append(row);
    });
    const on = at.querySelector('.tree-row--on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function drawTree() {
    const tree = ruleNow().trees.find(t => t.s === chosen);
    if (!tree) return;   // no strategy is ready yet
    const columns = Array.from({ length: depthOf(tree) }, (_, k) => (k ? `${k + 1} combined` : STITCH_MAIN_TITLE));
    if (!chart) chart = new StrategyTreeChart().container('#tree-chart');
    const root = drawn([tree], 'box'), hasOff = (node) => node.kind === OFF_KIND || node.children.some(hasOff);
    chart.data({ columns, key: keyWords(hasOff(root)), root }).render();
  }
  function draw() {
    // The tree on show stays through a change of rule; at first it is the list's first.
    if (!ruleNow().trees.some(t => t.s === chosen)) chosen = (listed()[0] || {}).s;
    drawRules(); drawList(); drawTree();
  }
  // The marks in words, for the chart's corner. `off`: the tree has a block that a fit turned off.
  const keyWords = (off) => [{ mark: MAIN_MARK, kind: MAIN_KIND, word: STITCH_MAIN_TITLE }, { mark: BEST_MARK, kind: 'best', word: 'Best' }]
    .concat(STITCH_ROLES.map(role => ({ mark: ROLE_MARK[role.value], kind: role.value, word: role.name })))
    .concat(STITCH_GATES.filter(gate => GATE_MARK[gate.value]).map(gate => ({ mark: GATE_MARK[gate.value], kind: '', word: gate.name })))
    .concat([{ mark: FALL_MARK, kind: '', word: FALL_WORD }, { mark: SETTINGS_MARK, kind: '', word: 'Settings' }, { mark: TRADES_MARK, kind: '', word: 'Trades' }])
    .concat(off ? [{ mark: OFF_MARK, kind: OFF_KIND, word: OFF_WORD }] : []);
  // The strategy every box stands against: TQQQ held over the same days.
  function drawHeld() {
    const held = document.getElementById('tree-held');
    held.append(el('span', 'tree-held-years', `${year(file.from)}–${year(file.to)}`), el('span', 'tree-held-name', 'TQQQ held'));
    [{ text: pct(file.tqqq.cagr), tone: '' }, { text: FALL_MARK + pct(file.tqqq.dd), tone: 'down' }, { text: `${afterWord()} ${signed(file.tqqq.after)}`, tone: file.tqqq.after >= 0 ? 'up' : 'down' }]
      .forEach(figure => held.append(el('span', 'tree-figure' + (figure.tone ? ' tree-figure--' + figure.tone : ''), figure.text)));
  }

  fetch(DATA_FILE, { cache: 'no-cache' }).then((got) => {
    if (!got.ok) throw new Error(`${DATA_FILE}: ${got.status}`);
    return got.json();
  }).then((read) => {
    file = read;
    ruleId = file.first;
    if (libraryStamp(file.strategies) !== file.library) fail('The library changed after these numbers were made: a box may add a strategy with other numbers.');
    drawHeld(); draw();
  }).catch((error) => { fail('The tree did not load: ' + error.message); throw error; });
})();
