/*
 * The Strategy tree page's numbers (data/strategy-tree.json, made by scripts/build-strategy-tree.cjs with the fits
 * of scripts/fit-strategy-tree.cjs; the page is strategy-tree.html). Pure Node. Checks:
 *   1. the file is of the library as it is now (its stamp) and lists the bare strategies the catalog shows: after a
 *      changed default the file must be made again, and this says so before the page does;
 *   2. the file holds only boxes that have had their fit: each rule has one tree for a main strategy at most, the
 *      best first, one best box in each (a combination where the tree has one), no combination twice in a tree,
 *      a strategy marked ready has its combinations, and no tree is deeper or wider than the script grows it;
 *   3. for each rule, the best box of its first and of its last tree, built again as the builder builds it when
 *      its link adds it to the site, at the fit's settings, which the page puts in the link: the same growth,
 *      fall, days after the window, settings in use and trades.
 *
 *   node tests/strategy-tree.cjs
 */
const fs = require('fs');
const { OUT, STAMP, DEPTH, SIZES, bare, numbersOf, newWorker } = require('../scripts/build-strategy-tree.cjs');
const file = JSON.parse(fs.readFileSync(OUT, 'utf8'));

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : '   ' + detail}`); };
const ways = (box, way = [box]) => [way].concat((box.children || []).flatMap(child => ways(child, way.concat([child]))));
const said = (way) => way.map(box => file.strategies[box.s].name).join(' + ');

console.log('1. the file and the library');
ck('the file is of the library as it is now', file.library === STAMP, `the file ${file.library}, the library ${STAMP}: node scripts/build-strategy-tree.cjs`);
ck('it names the rule the page opens on', file.rules.some(rule => rule.id === file.first), String(file.first));
ck(`it lists the ${bare.length} bare strategies of the catalog`, JSON.stringify(file.strategies.map(({ n, name }) => ({ n, name }))) === JSON.stringify(bare));

console.log('2. the trees');
for (const rule of file.rules) {
  const trees = rule.trees, all = trees.map(tree => ways(tree));
  ck(`${rule.id}: one tree for a main strategy at most`, trees.length <= bare.length && new Set(trees.map(tree => tree.s)).size === trees.length, `${trees.length} trees`);
  ck(`${rule.id}: the best first`, trees.every((tree, k) => !k || tree.score <= trees[k - 1].score));
  ck(`${rule.id}: one best box in each tree, a combination where it has one`, all.every(list => { const best = list.filter(way => way[way.length - 1].best); return best.length === 1 && (list.length === 1 || best[0].length > 1); }));
  ck(`${rule.id}: every box has its fit`, all.every(list => list.every(way => way[way.length - 1].fit)));
  ck(`${rule.id}: a strategy that is ready has its combinations (${trees.filter(tree => tree.ready).length} ready)`, trees.every(tree => !tree.ready || (tree.children || []).length > 0));
  // A combination is its main strategy and its set of blocks, whatever the order they were added in.
  const keyOf = (way) => way.slice(1).map(box => box.s + box.role + box.gate).sort().join('|') + '/' + (way[way.length - 1].last || '');
  ck(`${rule.id}: no combination twice in a tree`, all.every(list => new Set(list.map(keyOf)).size === list.length));
  // The boxes that split into a size, among all the rule's trees: no more of them than the rule grows, none into more than that size's count.
  const bySize = [trees];
  while (bySize[bySize.length - 1].some(box => (box.children || []).length)) bySize.push(bySize[bySize.length - 1].flatMap(box => box.children || []));
  const wide = bySize.slice(0, -1).map((level, k) => ({ size: k + 2, split: level.filter(box => (box.children || []).length) })).filter(({ size, split }) => !SIZES[size] || split.length > (SIZES[size].grow || bare.length) || split.some(box => box.children.length > SIZES[size].split));
  ck(`${rule.id}: no tree deeper or wider than the trees are grown (${bySize.map(level => level.length).join(' / ')} boxes by size)`, bySize.length <= DEPTH && !wide.length, wide.map(({ size, split }) => `of ${size}: ${split.length} boxes split, the widest into ${Math.max(...split.map(box => box.children.length))}`).join('; '));
}

console.log('3. boxes built again');
const worker = newWorker();
for (const rule of file.rules) {
  for (const way of [rule.trees[0], rule.trees[rule.trees.length - 1]].map(tree => ways(tree).find(w => w[w.length - 1].best))) {
    const box = way[way.length - 1], now = box.fit, got = numbersOf(way, now.params, worker);
    const same = got && Math.abs(got.cagr - now.cagr) < 0.006 && Math.abs(got.dd - now.dd) < 0.006 && Math.abs(got.after - now.after) < 0.006 && got.settings === now.settings && got.trades === now.trades;
    ck(`${rule.id}: ${said(way)}`, same, got ? `${got.cagr.toFixed(2)}% / ${got.dd.toFixed(2)} / ${got.after.toFixed(2)} / ${got.settings} / ${got.trades} against ${now.cagr} / ${now.dd} / ${now.after} / ${now.settings} / ${now.trades}` : 'no result');
  }
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok');
process.exit(failures ? 1 : 0);
