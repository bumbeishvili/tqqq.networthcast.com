/*
 * The stitcher: a builder where library strategies are put together as blocks and fitted as one strategy. The user,
 * 21 December 2026: "I want to create some kind of strategy assembler/stitcker, where I will drag drops strategies
 * and then click fit/run that will start fitting", then, of the first window (two lists side by side): "I want to
 * make it visual, where we'll drag and drop boxes in strategy builder. For example we might wanna to attach strategy
 * that controls ceiling, or floors, or we might want to add calendar based strategy, or event based strategy, but in
 * downtrend or uptrend etc", and of the second (three places with sentences and a dropdown on each block): "needs to
 * be much more visual, logical, and needs to get rid of text slope".
 * Its way in is "combine library strategies" in the "+ custom" dropdown of the sidebar's top line (index.html).
 *
 * So the build is a picture, and a block's place says all there is to say about it. Rows: Sell on top (a block there
 * is followed on days when it holds less stock; the role "exit" in the code), the main strategy in the middle, Buy at
 * the bottom (followed when it holds more; "fill"). Columns: Uptrend, Always, Downtrend, the days on which the block
 * works. A line ties every block to the main one. There are no sentences on the picture: a word on each row and
 * column, a plus in an empty place, and the rest in the tips (title) and behind the ⓘ.
 * Left: every library strategy the catalog shows that has code, as a block with the icon and the colour of its kind
 * (STRATEGY_KINDS in js/strategy-library.js), and the kinds as a filter. Its rule is its tip.
 * A block gets into a place by a drag, or by a click: it lands in the place that is marked (a click in a place marks
 * it). Dragged onto the main place it becomes the main strategy, and the one that was there takes its place.
 * Fit saves the build as a strategy of the user's own, on the chart with the others, and opens its Fit window with the
 * map filling (openSharedMap in js/settings-map.js). The same build fitted again opens the strategy made before.
 * The build and the name stay between openings and reloads (localStorage).
 * The words on the page are plain ones (the user, 21 December 2026: "figure out a better text from user's perspective,
 * plain, easy, non native"): "combine", "main", "sell", "buy". "Stitch" stays a word of the code.
 *
 * A saved stitched strategy keeps the list it was made of (cfg.stitch: the main strategy first), its name line
 * (cfg.stitchName) and a fingerprint of its code. At load, one whose code is still as made takes the code its list
 * gives today, so it runs its strategies' current library code, as an unedited copy of a library strategy does
 * (refreshStitchedCopies).
 */
const STITCH_LIST_KEY = 'tqqq-stitch-list';
const STITCH_MAIN = 'main';
const STITCH_MAIN_TITLE = 'Main', STITCH_MAIN_TIP = 'The strategy that is followed, unless a block takes over';
// The picture's columns, from the left: the days a block works on (STITCH_GATES), the ones for every day in the middle.
const STITCH_COLUMNS = ['up', STITCH_GATE_ALWAYS, 'down'];
// Drawings on a 24 by 24 grid, as path data: a kind of strategy, a row, a column.
const STITCH_ICONS = {
  trend: 'M3 17l6-6 4 4 8-8M14 7h7v7', ceiling: 'M3 5h18M12 20V10M8 14l4-4 4 4', floor: 'M3 19h18M12 4v10M8 10l4 4 4-4',
  calendar: 'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4', event: 'M13 2L4 14h7l-1 8 9-12h-7z', swings: 'M2 12q2.5-9 5 0t5 0 5 0 5 0',
  mix: 'M12 3a9 9 0 1 0 9 9h-9zM15 3.6A9 9 0 0 1 20.4 9H15z', complete: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  exit: 'M12 4v15M6 13l6 6 6-6', fill: 'M12 20V5M6 11l6-6 6 6', [STITCH_MAIN]: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  up: 'M3 17l6-6 4 4 8-8M14 7h7v7', down: 'M3 7l6 6 4-4 8 8M14 17h7v-7', [STITCH_GATE_ALWAYS]: 'M3 12h18M17 8l4 4-4 4M7 8l-4 4 4 4',
};
const STITCH_WIRE_INSET = 14;   // how far from the main block's corner a line may end, in px
const stitchIcon = (key) => `<svg class="stitch-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${STITCH_ICONS[key]}"/></svg>`;
const STITCH_TIP = 'Build one strategy from library strategies.\nMain: the strategy that is followed.\nSell: a block here takes over on days when it holds less stock.\nBuy: a block here takes over on days when it holds more stock.\nUptrend, Downtrend: the block works only on those days. The trend is QQQ against its average.\n' + STITCH_STOCK_TEXT + '\nFit tries the settings of all the blocks together and shows the best.';

let _stitcher = null;   // the open window: { el, query, kind, zone, dragged, sized }
// The build: the main strategy (a library number, or null), the blocks attached to it ({ n, role, gate }), and the
// name typed for the combined strategy (null: named after its strategies).
let stitchPicked = { main: null, blocks: [], name: null };

// The library strategies a build can hold: the ones the catalog shows that have code.
const stitchChoices = () => STRATEGY_LIBRARY.filter(entry => !entry.hidden && strategyHasCode(entry.n));
const stitchEntry = (n) => STRATEGY_LIBRARY.find(entry => entry.n === n);
// A strategy's kind. Every strategy of the list has one: a card without it is a fault of the library, said aloud.
function stitchKind(entry) {
  const kind = STRATEGY_KINDS.find(k => k.value === entry.kind);
  if (!kind) throw new Error(`The library strategy ${entry.name} has no kind (js/strategy-library.js)`);
  return kind;
}
// A place of the picture as one word, and back: "main", or a block's role and days ("exit:up").
const stitchZoneKey = (role, gate) => role + ':' + gate;
const stitchZoneOf = (key) => { const [role, gate] = key.split(':'); return { role, gate }; };
// The build as a list, the main strategy first: what a saved strategy keeps (cfg.stitch).
const stitchListNow = () => [{ n: stitchPicked.main }].concat(stitchPicked.blocks.map(({ n, role, gate }) => ({ n, role, gate })));
// A list as stitchCode takes it: each strategy under the name its card carries today. A list saved before blocks
// had days works on every day.
const stitchParts = (list) => list.map(({ n, role, gate }, place) => (place ? { n, role, gate: gate || STITCH_GATE_ALWAYS, name: stitchEntry(n).name } : { n, name: stitchEntry(n).name }));
const stitchNameNow = () => (stitchPicked.name != null && stitchPicked.name.trim() ? stitchPicked.name.trim() : stitchName(stitchListNow().map(part => stitchEntry(part.n).name)));

function readStitchPicked() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(STITCH_LIST_KEY)); } catch (e) {}
  const choices = new Set(stitchChoices().map(entry => entry.n)), roles = STITCH_ROLES.map(role => role.value), gates = STITCH_GATES.map(gate => gate.value);
  // The shape kept before the builder: one list, the main strategy first, a role on each and no days.
  const old = stored && Array.isArray(stored.list) ? stored.list.filter(part => part) : null;
  const main = old ? (old[0] || {}).n : stored ? stored.main : null;
  const blocks = (old ? old.slice(1) : stored && Array.isArray(stored.blocks) ? stored.blocks : []).filter(part => part && choices.has(part.n) && roles.includes(part.role))
    .map(({ n, role, gate }) => ({ n, role, gate: gates.includes(gate) ? gate : STITCH_GATE_ALWAYS }));
  return { main: choices.has(main) ? main : null, blocks, name: stored && typeof stored.name === 'string' ? stored.name : null };
}
function keepStitchPicked() {
  try { localStorage.setItem(STITCH_LIST_KEY, JSON.stringify(stitchPicked)); } catch (e) {}
}

function toggleStrategyStitcher() {
  if (_stitcher) closeStrategyStitcher(); else openStrategyStitcher();
}
function openStrategyStitcher() {
  stitchPicked = readStitchPicked();
  const el = document.createElement('div');
  el.className = 'modal fit-modal stitch-modal';
  el.innerHTML = `<div class="modal-backdrop" data-stitch-close></div>`
    + `<div class="modal-content fit-window stitch-window" role="dialog" aria-modal="true" aria-label="Combine strategies">`
    + `<div class="fit-window-head"><h3>Combine strategies</h3><span class="info-icon" tabindex="0" data-tip-wide data-tip="${_escHtml(STITCH_TIP)}">ⓘ</span>`
    + `<span class="fit-window-name"></span><button type="button" class="modal-close" data-stitch-close aria-label="Close">×</button></div>`
    + `<div class="fit-window-body stitch-body">`
    + `<div class="stitch-library"><input type="search" class="stitch-search" placeholder="Search" aria-label="Search strategies">`
    + `<div class="stitch-kinds" role="group" aria-label="Kind of strategy"></div><div class="stitch-items"></div></div>`
    + `<div class="stitch-canvas"></div></div>`
    + `<div class="fit-window-foot"><input type="text" class="stitch-name" spellcheck="false" placeholder="Name" aria-label="Name of the combined strategy">`
    + `<span class="stitch-status" role="status"></span><button type="button" class="fit-run-btn stitch-fit-btn" data-stitch-fit>Fit</button></div></div>`;
  document.body.appendChild(el);
  document.body.classList.add('modal-open');
  _stitcher = { el, query: '', kind: null, zone: stitchPicked.main == null ? STITCH_MAIN : stitchZoneKey(STITCH_ROLES[0].value, STITCH_GATE_ALWAYS), dragged: null, sized: null };
  el.addEventListener('click', onStitcherClick);
  el.addEventListener('input', onStitcherInput);
  el.addEventListener('dragstart', onStitcherDragStart);
  el.addEventListener('dragover', onStitcherDragOver);
  el.addEventListener('dragleave', onStitcherDragLeave);
  el.addEventListener('drop', onStitcherDrop);
  el.addEventListener('dragend', clearStitchDropMark);
  document.addEventListener('keydown', _stitcherKey, true);
  // The lines are drawn again whenever the picture's room changes: the window resized, a name wrapped.
  _stitcher.sized = new ResizeObserver(drawStitchWires);
  _stitcher.sized.observe(el.querySelector('.stitch-canvas'));
  showStitchKinds();
  showStitchItems();
  showStitchBuild();
  // On a narrow screen the picture is wider than its room: it opens on its middle, where the main strategy is.
  const canvas = el.querySelector('.stitch-canvas');
  canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
}
function closeStrategyStitcher() {
  if (!_stitcher) return;
  _stitcher.sized.disconnect();
  _stitcher.el.remove();
  _stitcher = null;
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', _stitcherKey, true);
}
function _stitcherKey(e) {
  if (e.key !== 'Escape') return;
  e.stopPropagation();   // this Escape is spent: the page's other Escape handlers stay out of it
  closeStrategyStitcher();
}

// ---- What the window shows ----
// A strategy's rule in a line, for its tip: the first line of its card's rules.
const stitchRuleLine = (entry) => String(entry.rules || '').split('\n')[0];
// The kinds as a filter over the list: all of them, or one.
function showStitchKinds() {
  const counts = new Map();
  for (const entry of stitchChoices()) counts.set(stitchKind(entry).value, (counts.get(entry.kind) || 0) + 1);
  const chip = (value, inside, tip) => `<button type="button" class="stitch-kind-chip${_stitcher.kind === value ? ' on' : ''}"${value ? ` data-kind="${value}"` : ''} data-stitch-kind="${value || ''}" aria-pressed="${_stitcher.kind === value}" title="${_escHtml(tip)}">${inside}</button>`;
  _stitcher.el.querySelector('.stitch-kinds').innerHTML = chip(null, 'All', 'Every strategy')
    + STRATEGY_KINDS.filter(kind => counts.has(kind.value)).map(kind => chip(kind.value, stitchIcon(kind.value) + _escHtml(kind.label), `${kind.does} (${counts.get(kind.value)})`)).join('');
}
function showStitchItems() {
  const words = _stitcher.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = stitchChoices().filter(entry => (!_stitcher.kind || entry.kind === _stitcher.kind) && words.every(word => entry.name.toLowerCase().includes(word)));
  _stitcher.el.querySelector('.stitch-items').innerHTML = found.map(entry => `<button type="button" class="stitch-item" draggable="true" data-kind="${stitchKind(entry).value}" data-stitch-add="${entry.n}" title="${_escHtml(stitchKind(entry).label + ': ' + stitchRuleLine(entry))}">`
    + `${stitchIcon(entry.kind)}<span class="stitch-item-name">${_escHtml(entry.name)}</span></button>`).join('');
}
// A block of the picture: the main strategy (at: "main") or the attached block at place `at` of stitchPicked.blocks.
function stitchBlockHtml(n, at, block) {
  const entry = stitchEntry(n), kind = stitchKind(entry);
  return `<div class="stitch-block${block ? '' : ' main'}" draggable="true" data-kind="${kind.value}" data-stitch-block="${at}"${block ? ` data-role="${block.role}"` : ''} title="${_escHtml(kind.label + ': ' + stitchRuleLine(entry))}">`
    + `${stitchIcon(kind.value)}<span class="stitch-block-name">${_escHtml(entry.name)}</span>`
    + `<button type="button" class="stitch-remove" data-stitch-remove="${at}" title="Remove" aria-label="Remove">×</button></div>`;
}
// A place of the picture: its blocks, or a plus while it is empty. The marked place is where a click in the list lands.
function stitchCellHtml(key, role, inside, tip) {
  return `<div class="stitch-cell${_stitcher.zone === key ? ' picked' : ''}" data-role="${role}" data-stitch-zone="${key}" title="${_escHtml(tip)}">${inside || '<span class="stitch-plus" aria-hidden="true">+</span>'}</div>`;
}
function showStitchBuild() {
  const { el } = _stitcher, { main, blocks } = stitchPicked;
  const gates = STITCH_COLUMNS.map(value => STITCH_GATES.find(gate => gate.value === value));
  const head = (key, title, tip, more = '') => `<div class="stitch-head${more}" data-head="${key}" title="${_escHtml(tip)}">${stitchIcon(key)}<span>${_escHtml(title)}</span></div>`;
  const row = (role) => head(role.value, role.name, role.label, ' side') + gates.map((gate) => {
    const inside = blocks.map((block, at) => (block.role === role.value && block.gate === gate.value ? stitchBlockHtml(block.n, at, block) : '')).join('');
    return stitchCellHtml(stitchZoneKey(role.value, gate.value), role.value, inside, `${role.label}. ${gate.label}.`);
  }).join('');
  el.querySelector('.stitch-canvas').innerHTML = `<div class="stitch-build"><span></span>` + gates.map(gate => head(gate.value, gate.name, gate.label)).join('')
    + row(STITCH_ROLES[0])
    + head(STITCH_MAIN, STITCH_MAIN_TITLE, STITCH_MAIN_TIP, ' side') + stitchCellHtml(STITCH_MAIN, STITCH_MAIN, main == null ? '' : stitchBlockHtml(main, STITCH_MAIN, null), STITCH_MAIN_TIP)
    + row(STITCH_ROLES[1]) + `<svg class="stitch-wires" aria-hidden="true"></svg></div>`;
  const name = el.querySelector('.stitch-name');
  if (document.activeElement !== name) name.value = main == null ? '' : stitchNameNow();
  name.disabled = main == null;
  el.querySelector('[data-stitch-fit]').disabled = main == null;
  showStitchStatus('');
  drawStitchWires();
}
// A line from every attached block to the main strategy, in the colour of the block's row. It ends on the main
// block's edge under (or over) the block where it can, else at the nearer corner, so lines from the side columns
// fan out. The drawing covers the picture (.stitch-build) and takes its size: it scrolls with the blocks and adds
// nothing to scroll.
function drawStitchWires() {
  if (!_stitcher) return;
  const build = _stitcher.el.querySelector('.stitch-build'), svg = build.querySelector('.stitch-wires'), main = build.querySelector('.stitch-block.main');
  const box = build.getBoundingClientRect();
  const at = (node) => { const b = node.getBoundingClientRect(); return { x: b.left - box.left + b.width / 2, left: b.left - box.left, right: b.right - box.left, top: b.top - box.top, bottom: b.bottom - box.top }; };
  if (!main) { svg.innerHTML = ''; return; }
  const m = at(main);
  svg.innerHTML = [...build.querySelectorAll('.stitch-block[data-role]')].map((node) => {
    const b = at(node), above = b.bottom <= m.top, from = above ? b.bottom : b.top, to = above ? m.top : m.bottom, mid = (from + to) / 2;
    const x = Math.min(Math.max(b.x, m.left + STITCH_WIRE_INSET), m.right - STITCH_WIRE_INSET);
    return `<path class="stitch-wire" data-role="${node.getAttribute('data-role')}" d="M${b.x},${from} C${b.x},${mid} ${x},${mid} ${x},${to}"/>`;
  }).join('');
}
// The foot says something only when a fit is refused.
function showStitchStatus(text) {
  _stitcher.el.querySelector('.stitch-status').textContent = text;
}

// ---- Changes to the build ----
// A strategy of the library into the place `key`. In the main place it is the main strategy from now on; a click
// in the list then lands the next strategies in the first place for blocks.
function addToStitch(n, key) {
  if (key === STITCH_MAIN) { stitchPicked.main = n; if (_stitcher.zone === STITCH_MAIN) _stitcher.zone = stitchZoneKey(STITCH_ROLES[0].value, STITCH_GATE_ALWAYS); }
  else stitchPicked.blocks.push({ n, ...stitchZoneOf(key) });
  keepStitchPicked();
  showStitchBuild();
}
// A block of the picture (`at`: "main", or its place among the attached blocks) into the place `key`. An attached
// block dropped on the main place changes places with the main strategy; the main strategy dropped among the
// attached blocks leaves the main place empty.
function moveInStitch(at, key) {
  const { blocks } = stitchPicked;
  if (at === STITCH_MAIN) {
    if (key === STITCH_MAIN || stitchPicked.main == null) return;
    blocks.push({ n: stitchPicked.main, ...stitchZoneOf(key) });
    stitchPicked.main = null;
  } else if (key === STITCH_MAIN) {
    const block = blocks[at], was = stitchPicked.main;
    stitchPicked.main = block.n;
    if (was == null) blocks.splice(at, 1); else block.n = was;
  } else Object.assign(blocks[at], stitchZoneOf(key));
  keepStitchPicked();
  showStitchBuild();
}
function removeFromStitch(at) {
  if (at === STITCH_MAIN) stitchPicked.main = null; else stitchPicked.blocks.splice(at, 1);
  keepStitchPicked();
  showStitchBuild();
}
// A block's place as its attribute names it: "main", or a number.
const stitchPlace = (text) => (text === STITCH_MAIN ? STITCH_MAIN : +text);
function onStitcherClick(e) {
  const on = (selector) => e.target.closest(selector);
  if (on('[data-stitch-close]')) { closeStrategyStitcher(); return; }
  if (on('[data-stitch-fit]')) { fitStitch(); return; }
  const add = on('[data-stitch-add]'), kind = on('[data-stitch-kind]'), remove = on('[data-stitch-remove]'), zone = on('[data-stitch-zone]');
  if (add) addToStitch(+add.getAttribute('data-stitch-add'), _stitcher.zone);
  else if (kind) { _stitcher.kind = kind.getAttribute('data-stitch-kind') || null; showStitchKinds(); showStitchItems(); }
  else if (remove) removeFromStitch(stitchPlace(remove.getAttribute('data-stitch-remove')));
  else if (zone) { _stitcher.zone = zone.getAttribute('data-stitch-zone'); showStitchBuild(); }   // a click in a place marks it for the next click in the list
}
function onStitcherInput(e) {
  if (e.target.classList.contains('stitch-search')) { _stitcher.query = e.target.value; showStitchItems(); return; }
  if (e.target.classList.contains('stitch-name')) { stitchPicked.name = e.target.value.trim() ? e.target.value : null; keepStitchPicked(); }
}

// ---- Drag and drop ----
// What is dragged: a strategy of the library ({ n }) or a block of the picture ({ at }). It lands in the place the
// pointer is over.
function onStitcherDragStart(e) {
  const item = e.target.closest('[data-stitch-add]'), block = e.target.closest('[data-stitch-block]');
  if (!item && !block) return;
  _stitcher.dragged = item ? { n: +item.getAttribute('data-stitch-add') } : { at: stitchPlace(block.getAttribute('data-stitch-block')) };
  e.dataTransfer.effectAllowed = item ? 'copy' : 'move';
  e.dataTransfer.setData('text/plain', (item || block).textContent);   // Firefox starts no drag without data
}
function clearStitchDropMark() {
  if (!_stitcher) return;
  _stitcher.el.querySelectorAll('.drop-here').forEach(node => node.classList.remove('drop-here'));
}
function onStitcherDragOver(e) {
  const zone = e.target.closest('[data-stitch-zone]');
  if (!zone || !_stitcher.dragged) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = _stitcher.dragged.n != null ? 'copy' : 'move';
  if (zone.classList.contains('drop-here')) return;
  clearStitchDropMark();
  zone.classList.add('drop-here');
}
function onStitcherDragLeave(e) {
  const zone = e.target.closest('[data-stitch-zone]');
  if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('drop-here');
}
function onStitcherDrop(e) {
  const zone = e.target.closest('[data-stitch-zone]'), dragged = _stitcher.dragged;
  if (!zone || !dragged) return;
  e.preventDefault();
  _stitcher.dragged = null;
  const key = zone.getAttribute('data-stitch-zone');
  if (dragged.n != null) addToStitch(dragged.n, key); else moveInStitch(dragged.at, key);
}

// ---- Fit ----
// The combined strategy's rules, as its panel shows them.
function stitchRules(parts) {
  const said = (list, value) => list.find(one => one.value === value).label;
  return ['Library strategies combined into one. Each day this strategy holds what one of them holds.']
    .concat(parts.map((part, at) => `${at + 1}. ${part.name}. ${at ? `${said(STITCH_ROLES, part.role)}. ${said(STITCH_GATES, part.gate)}.` : `${STITCH_MAIN_TIP}.`}`))
    .concat(['The rules of each strategy are on its card in the strategy library.']).join('\n');
}
// The build saved as a strategy of the user's own, or the one saved before from the same build and name; then its
// Fit window, the map filling. What stitchCode refuses (a name the library uses) is said in the window's foot.
function fitStitch() {
  const list = stitchListNow(), parts = stitchParts(list), name = stitchNameNow();
  let code;
  try { code = stitchCode(parts, name); } catch (err) { showStitchStatus(err.message.replace(/^stitchCode: /, '')); return; }
  let cfg = savedConfigs.find(c => c.type === 'custom' && c.code === code);
  if (!cfg) {
    cfg = { type: 'custom', name: uniqueName(name), params: {}, code, desc: stitchRules(parts),
      id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), color: nextConfigColor(), hidden: false,
      stitch: list, stitchName: name, stitchFingerprint: codeFingerprint(code) };
    savedConfigs.push(cfg);
    persistSavedConfigs();
    renderSavedConfigPills();
    render();
  }
  closeStrategyStitcher();
  openSharedMap(cfg.id);
}

// ---- Saved stitched strategies at load ----
// Called from js/init.js beside upgradeSavedCustomCode. A list that names a strategy the library no longer has, or
// that the library's code of today cannot be stitched from, is left as it is, with a warning in the console: its
// saved code still runs, and one saved strategy must not stop the page from loading.
function refreshStitchedCopies() {
  let changed = false;
  for (const cfg of savedConfigs) {
    if (cfg.type !== 'custom' || !Array.isArray(cfg.stitch) || cfg.stitchFingerprint !== codeFingerprint(cfg.code)) continue;
    if (!cfg.stitch.every(part => stitchEntry(part.n) && strategyHasCode(part.n))) continue;
    let code;
    try { code = stitchCode(stitchParts(cfg.stitch), cfg.stitchName); } catch (err) { console.warn(`Stitched strategy "${cfg.name}" keeps its saved code: ${err.message}`); continue; }
    if (code === cfg.code) continue;
    cfg.codeBefore = cfg.code;
    cfg.code = code;
    cfg.stitchFingerprint = codeFingerprint(code);
    if (!cfg._transient) changed = true;
  }
  if (changed) persistSavedConfigs();
}
