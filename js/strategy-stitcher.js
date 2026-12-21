/*
 * The stitcher: a window where library strategies are put in a list and fitted as one strategy. The user, 21 December
 * 2026: "I want to create some kind of strategy assembler/stitcker, where I will drag drops strategies and then click
 * fit/run that will start fitting". Its way in is "stitch from existing" in the "+ custom" dropdown of the sidebar's top line (index.html).
 *
 * Left: every library strategy the catalog shows that has code. Right: the list. A strategy gets into the list by a
 * drag or a click, and moves in it by a drag or its arrows. The first is the base; each one after it is a layer with
 * a role, exit or fill (stitchCode in js/strategy-library-code.js writes the strategy and holds the rule).
 * The words on the page are plain ones (the user, 21 December 2026: "figure out a better text from user's perspective,
 * plain, easy, non native"): the feature is "combine strategies", the base is "Main", a layer is followed "when it
 * holds less" (exit) or "when it holds more" (fill). "Stitch" stays a word of the code.
 * Fit saves the list as a strategy of the user's own, on the chart with the others, and opens its Fit window with the
 * map filling (openSharedMap in js/settings-map.js). The same list fitted again opens the strategy made before.
 * The list and the name stay between openings and reloads (localStorage).
 *
 * A saved stitched strategy keeps the list it was made of (cfg.stitch), its name line (cfg.stitchName) and a
 * fingerprint of its code. At load, one whose code is still as made takes the code its list gives today, so it runs
 * its strategies' current library code, as an unedited copy of a library strategy does (refreshStitchedCopies).
 */
const STITCH_LIST_KEY = 'tqqq-stitch-list';
const STITCH_NEW_ROLE = STITCH_ROLES[0].value;   // a strategy added to the list starts as an exit
const STITCH_TIP = 'Pick strategies from the library. Together they work as one strategy.\n' + STITCH_STOCK_TEXT + '\nFit tries the settings of all of them together and shows the best.';
const STITCH_EMPTY_TEXT = 'Click a strategy in the list, or drag it here. The first one is the main strategy.';
// How the list works, in the lines under it.
const STITCH_HOW = ['The combined strategy holds what strategy 1 holds.', 'A strategy under it takes over on the days you pick: when it holds less stock than the ones above it, or when it holds more.'];
const STITCH_MAIN = { name: 'Main', tip: 'The combined strategy holds what this strategy holds, unless one under it takes over' };
const STITCH_FIT_TEXT = 'Fit puts the combined strategy on the chart and looks for its best settings.';

let _stitcher = null;   // the open window: { el, query, dragged }
// The strategies picked, in order ({ n, role }), and the name typed for the stitched strategy (null: named after them).
let stitchPicked = { list: [], name: null };

// The library strategies a list can hold: the ones the catalog shows that have code.
const stitchChoices = () => STRATEGY_LIBRARY.filter(entry => !entry.hidden && strategyHasCode(entry.n));
const stitchEntry = (n) => STRATEGY_LIBRARY.find(entry => entry.n === n);
// The list as stitchCode takes it: each strategy under the name its card carries today.
const stitchParts = (list) => list.map(({ n, role }) => ({ n, role, name: stitchEntry(n).name }));
const stitchNameNow = () => (stitchPicked.name != null && stitchPicked.name.trim() ? stitchPicked.name.trim() : stitchName(stitchPicked.list.map(part => stitchEntry(part.n).name)));

function readStitchPicked() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(STITCH_LIST_KEY)); } catch (e) {}
  const choices = new Set(stitchChoices().map(entry => entry.n)), roles = STITCH_ROLES.map(role => role.value);
  const list = (stored && Array.isArray(stored.list) ? stored.list : []).filter(part => part && choices.has(part.n) && roles.includes(part.role)).map(({ n, role }) => ({ n, role }));
  return { list, name: stored && typeof stored.name === 'string' ? stored.name : null };
}
function keepStitchPicked() {
  try { localStorage.setItem(STITCH_LIST_KEY, JSON.stringify(stitchPicked)); } catch (e) {}
}

const isStrategyStitcherOpen = () => !!_stitcher;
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
    + `<div class="stitch-library"><input type="search" class="stitch-search" placeholder="Search strategies" aria-label="Search strategies"><div class="stitch-items"></div></div>`
    + `<div class="stitch-side"><div class="stitch-stack"></div>`
    + `<div class="stitch-how">${STITCH_HOW.map(line => `<span>${_escHtml(line)}</span>`).join('')}</div>`
    + `<label class="stitch-name-line">Name <input type="text" class="stitch-name" spellcheck="false"></label></div></div>`
    + `<div class="fit-window-foot"><span class="stitch-status" role="status"></span><button type="button" class="fit-run-btn stitch-fit-btn" data-stitch-fit>Fit</button></div></div>`;
  document.body.appendChild(el);
  document.body.classList.add('modal-open');
  _stitcher = { el, query: '', dragged: null };
  el.addEventListener('click', onStitcherClick);
  el.addEventListener('change', onStitcherChange);
  el.addEventListener('input', onStitcherInput);
  el.addEventListener('dragstart', onStitcherDragStart);
  el.addEventListener('dragover', onStitcherDragOver);
  el.addEventListener('dragleave', onStitcherDragLeave);
  el.addEventListener('drop', onStitcherDrop);
  el.addEventListener('dragend', clearStitchDropMark);
  document.addEventListener('keydown', _stitcherKey, true);
  showStitchItems();
  showStitchStack();
}
function closeStrategyStitcher() {
  if (!_stitcher) return;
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
// A strategy's rule in a line, for the list: the first line of its card's rules.
const stitchRuleLine = (entry) => String(entry.rules || '').split('\n')[0];
function showStitchItems() {
  const words = _stitcher.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = stitchChoices().filter(entry => words.every(word => entry.name.toLowerCase().includes(word)));
  _stitcher.el.querySelector('.stitch-items').innerHTML = found.length
    ? found.map(entry => `<button type="button" class="stitch-item" draggable="true" data-stitch-add="${entry.n}" title="${_escHtml(stitchRuleLine(entry))}">`
      + `<span class="stitch-item-name">${_escHtml(entry.name)}</span><span class="stitch-item-rule">${_escHtml(stitchRuleLine(entry))}</span></button>`).join('')
    : `<div class="stitch-none">No strategy has that name.</div>`;
}
function showStitchStack() {
  const { el } = _stitcher, list = stitchPicked.list, last = list.length - 1;
  const roleHtml = (part, at) => (at
    ? `<select class="stitch-role" data-stitch-role="${at}" aria-label="When to follow it">${STITCH_ROLES.map(role => `<option value="${role.value}" title="${_escHtml(role.label)}"${role.value === part.role ? ' selected' : ''}>${_escHtml(role.name)}</option>`).join('')}</select>`
    : `<span class="stitch-base" title="${_escHtml(STITCH_MAIN.tip)}">${_escHtml(STITCH_MAIN.name)}</span>`);
  el.querySelector('.stitch-stack').innerHTML = list.length
    ? list.map((part, at) => `<div class="stitch-row" draggable="true" data-stitch-at="${at}">`
      + `<span class="stitch-grip" aria-hidden="true">⋮⋮</span><span class="stitch-place">${at + 1}</span>`
      + `<span class="stitch-row-name" title="${_escHtml(stitchRuleLine(stitchEntry(part.n)))}">${_escHtml(stitchEntry(part.n).name)}</span><span class="stitch-row-tools">${roleHtml(part, at)}`
      + `<button type="button" class="stitch-move" data-stitch-move="${at}" data-by="-1" title="Move up" aria-label="Move up"${at ? '' : ' disabled'}>↑</button>`
      + `<button type="button" class="stitch-move" data-stitch-move="${at}" data-by="1" title="Move down" aria-label="Move down"${at < last ? '' : ' disabled'}>↓</button>`
      + `<button type="button" class="stitch-remove" data-stitch-remove="${at}" title="Remove from the list" aria-label="Remove">×</button></span></div>`).join('')
    : `<div class="stitch-empty">${_escHtml(STITCH_EMPTY_TEXT)}</div>`;
  const name = el.querySelector('.stitch-name');
  if (document.activeElement !== name) name.value = list.length ? stitchNameNow() : '';
  name.disabled = !list.length;
  el.querySelector('[data-stitch-fit]').disabled = !list.length;
  showStitchStatus(list.length ? STITCH_FIT_TEXT : '');
}
function showStitchStatus(text, failed) {
  const status = _stitcher.el.querySelector('.stitch-status');
  status.textContent = text;
  status.classList.toggle('failed', !!failed);
}

// ---- Changes to the list ----
// A strategy from the library into the list at place `at` (the end by default).
function addToStitch(n, at = stitchPicked.list.length) {
  stitchPicked.list.splice(at, 0, { n, role: STITCH_NEW_ROLE });
  keepStitchPicked();
  showStitchStack();
}
// The strategy at place `from` to place `to`, counted in the list as it stands before the move.
function moveInStitch(from, to) {
  const list = stitchPicked.list;
  if (from === to || from + 1 === to || !list[from]) return;
  const [part] = list.splice(from, 1);
  list.splice(to > from ? to - 1 : to, 0, part);
  keepStitchPicked();
  showStitchStack();
}
function onStitcherClick(e) {
  const on = (selector) => e.target.closest(selector);
  if (on('[data-stitch-close]')) { closeStrategyStitcher(); return; }
  if (on('[data-stitch-fit]')) { fitStitch(); return; }
  const add = on('[data-stitch-add]'), move = on('[data-stitch-move]'), remove = on('[data-stitch-remove]');
  if (add) addToStitch(+add.getAttribute('data-stitch-add'));
  else if (move) { const at = +move.getAttribute('data-stitch-move'), by = +move.getAttribute('data-by'); moveInStitch(at, by < 0 ? at - 1 : at + 2); }
  else if (remove) { stitchPicked.list.splice(+remove.getAttribute('data-stitch-remove'), 1); keepStitchPicked(); showStitchStack(); }
}
function onStitcherChange(e) {
  const role = e.target.closest('[data-stitch-role]');
  if (!role) return;
  stitchPicked.list[+role.getAttribute('data-stitch-role')].role = role.value;
  keepStitchPicked();
}
function onStitcherInput(e) {
  if (e.target.classList.contains('stitch-search')) { _stitcher.query = e.target.value; showStitchItems(); return; }
  if (e.target.classList.contains('stitch-name')) { stitchPicked.name = e.target.value.trim() ? e.target.value : null; keepStitchPicked(); }
}

// ---- Drag and drop ----
// What is dragged: a strategy of the library ({ n }) or a row of the list ({ from }). It lands in the list at the
// place the pointer is over: before the row whose upper half it is on, else after the last row above it.
function onStitcherDragStart(e) {
  const item = e.target.closest('[data-stitch-add]'), row = e.target.closest('[data-stitch-at]');
  if (!item && !row) return;
  _stitcher.dragged = item ? { n: +item.getAttribute('data-stitch-add') } : { from: +row.getAttribute('data-stitch-at') };
  e.dataTransfer.effectAllowed = item ? 'copy' : 'move';
  e.dataTransfer.setData('text/plain', item ? item.textContent : row.textContent);   // Firefox starts no drag without data
}
function stitchDropPlace(e) {
  const rows = [..._stitcher.el.querySelectorAll('.stitch-row')];
  const before = rows.findIndex((row) => { const box = row.getBoundingClientRect(); return e.clientY < box.top + box.height / 2; });
  return before < 0 ? rows.length : before;
}
function clearStitchDropMark() {
  if (!_stitcher) return;
  _stitcher.el.querySelectorAll('.drop-before, .drop-after, .drop-here').forEach(node => node.classList.remove('drop-before', 'drop-after', 'drop-here'));
}
function onStitcherDragOver(e) {
  const stack = e.target.closest('.stitch-side');
  if (!stack || !_stitcher.dragged) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = _stitcher.dragged.n != null ? 'copy' : 'move';
  clearStitchDropMark();
  const rows = _stitcher.el.querySelectorAll('.stitch-row'), at = stitchDropPlace(e);
  if (!rows.length) _stitcher.el.querySelector('.stitch-stack').classList.add('drop-here');
  else if (at < rows.length) rows[at].classList.add('drop-before');
  else rows[rows.length - 1].classList.add('drop-after');
}
function onStitcherDragLeave(e) {
  const stack = e.target.closest('.stitch-side');
  if (stack && !stack.contains(e.relatedTarget)) clearStitchDropMark();
}
function onStitcherDrop(e) {
  const stack = e.target.closest('.stitch-side'), dragged = _stitcher.dragged;
  if (!stack || !dragged) return;
  e.preventDefault();
  const at = stitchDropPlace(e);
  clearStitchDropMark();
  _stitcher.dragged = null;
  if (dragged.n != null) addToStitch(dragged.n, at); else moveInStitch(dragged.from, at);
}

// ---- Fit ----
// The stitched strategy's rules, as its panel shows them.
function stitchRules(parts) {
  const role = (part) => STITCH_ROLES.find(r => r.value === part.role);
  const said = (label) => label.charAt(0).toLowerCase() + label.slice(1);
  return ['Library strategies combined into one. Each day this strategy holds what one of them holds.']
    .concat(parts.map((part, at) => `${at + 1}. ${part.name}: ${at ? said(role(part).label) : 'the main strategy. It is followed unless one under it takes over'}.`))
    .concat(['The rules of each strategy are on its card in the strategy library.']).join('\n');
}
// The list saved as a strategy of the user's own, or the one saved before from the same list and name; then its Fit
// window, the map filling. What stitchCode refuses (a name the library uses) is said in the window's foot.
function fitStitch() {
  const parts = stitchParts(stitchPicked.list), name = stitchNameNow();
  let code;
  try { code = stitchCode(parts, name); } catch (err) { showStitchStatus(err.message.replace(/^stitchCode: /, ''), true); return; }
  let cfg = savedConfigs.find(c => c.type === 'custom' && c.code === code);
  if (!cfg) {
    cfg = { type: 'custom', name: uniqueName(name), params: {}, code, desc: stitchRules(parts),
      id: 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), color: nextConfigColor(), hidden: false,
      stitch: stitchPicked.list.map(({ n, role }) => ({ n, role })), stitchName: name, stitchFingerprint: codeFingerprint(code) };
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
