/*
 * The Strategy tree's fits (strategy-tree.html; the trees are made by scripts/build-strategy-tree.cjs).
 *
 * The user, 21 December 2026: "we don't want a mechanical merge, we are also interested mapping after merging. but
 * with these limitations, 2010-2025 period" (the map's Leave out list: LEFT_OUT in the trees' script). Asked how
 * much to fit, with one full fit measured at 10 minutes for a combination of 2 and over 25 for one of 5: "All boxes,
 * full fit, but if it's less than 70% cagr, then stop after 5 minutes", then "If it's less than 50% cagr stop after
 * 3 minutes". 22 December 2026, after the first fits (the best of 4 in 7 was there within 2 minutes; the other 3
 * still gained at minutes 9, 22 and 30), to "stop a fit when its best has not moved for 10 minutes": "yes let's do it".
 * The same day, asked how 14 days could be 10 hours, to a wait of 2 minutes and not 10 (on the 12 fits kept by then:
 * 8 end the same and 4 end 0.2 to 9 points of growth lower, at 3 minutes a box, so 4 days and not 14): "yes".
 * That wait is counted in the page's own processor time, as minutes of every processor at work: the first fit under
 * it ran beside other work at a sixth of the pace, and 2 minutes by the clock held a sixth of the search measured.
 * Then: "Another idea I was thinking about was just using two blends instead of three", and "can't we continue then
 * over two blends, but only use successfull ones, similarly to how genetic fit works". So the fits go by size: every
 * main strategy, then the combinations of two the trees' script grows from those fits, then the ones it grows from
 * the best of them (its SIZES), each started at its parent's fitted settings.
 * Asked whether the page's file should be written by itself (a write into the repo reloads the pages a local server
 * has open): "on every strategy change". So the file is made again after every fit and every time the trees grow.
 * Then, of fits that came in all over the page's list: "can we have strategy by strategy, so it's clear progress". So
 * the boxes of a size are fitted a main strategy at a time, in the order of the list the page opens on. Of the
 * page's four rules: "only this one makes sense to me" (the one it opens on). So that rule's boxes are fitted first,
 * its bigger combinations too, then the other rules'. And of the two combinations a strategy had: "can we do 5
 * instead?" (SIZES in the trees' script).
 *
 * A fit here is the site's own: the page, served from this folder, with the box's strategy added as the box's link
 * adds it, its map opened on the trees' years with the funds left out, and left to search (the map uses every
 * processor, so one fit at a time). The best it finds is run again here by the site's worker: the same growth and
 * fall, or the fit is kept as a fault and gives the box nothing; so is one whose map did not start at the numbers
 * the worker gives the box's strategy. A fit that ends gives the box its settings and its numbers the next time the trees' script makes the
 * file (--file). A fit is free to change a block's kind and days too, or to turn a block off, as on the site.
 *
 *   node scripts/fit-strategy-tree.cjs --starts   each bare strategy's settings where a fit of it starts (a minute);
 *                                                 the trees' script needs them first
 *   node scripts/fit-strategy-tree.cjs            the fits, a size at a time, a main strategy at a time; goes on where it stopped
 *   node scripts/fit-strategy-tree.cjs --status   how many are done, and what ended them
 *
 * To stop it at once: pkill -f fit-strategy-tree (the fit in work is not kept); Ctrl+C lets that fit end first.
 * Some hundreds of fits: a day or two. Everything is kept outside the repo (the trees' script's FITS), one file a fit, named
 * by the box and a stamp of its own strategy: a fit holds while that strategy does, whatever else the library changes.
 */
const fs = require('fs'), http = require('http'), https = require('https'), os = require('os'), path = require('path'), zlib = require('zlib');
const tree = require('./build-strategy-tree.cjs');
const { ROOT, bare } = tree;

// When a fit ends: the map done, the budget out, too little found early, or a best that stays as it is (the user's
// three rules). The first two count the clock; the last counts the search done (workOf).
const BUDGET_MINUTES = 30, EARLY = [{ minutes: 3, under: 50 }, { minutes: 5, under: 70 }], QUIET_MINUTES = 2;
const POLL_MS = 5000, PACE_FITS = 20, CORES = os.cpus().length, SAME_POINTS = 0.1;   // the map's best and the worker's run of it must agree within this (percent points)
// The page's scripts are the CDN's: without the network no page opens. The run then waits for it, asking this often.
const CDN = 'https://cdnjs.cloudflare.com/', NETWORK_WAIT_MS = 60000;
const YEARS = tree.WINDOW.map(day => day.slice(0, 4)), OUT_FUNDS = tree.LEFT_OUT.join(',');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.tsv': 'text/tab-separated-values', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const log = (...words) => console.log(new Date().toLocaleString('en-GB'), ...words);

// The site from this folder, as the public one is: no private data, nothing from the network but the page's libraries.
async function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(ROOT + path.sep) || /[\\/](data[\\/]local|\.git|\.env)/.test(file.slice(ROOT.length)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((ready, failed) => server.once('error', failed).listen(0, '127.0.0.1', ready));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
// A page on a share link that holds one saved strategy, and that strategy's id once the page has run it.
async function openWith(base, shared, found) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: !process.argv.includes('--headed'), handleSIGINT: false });   // Ctrl+C is this script's: the fit in work ends first
  // A page that does not open leaves no browser behind: 26 Dec 2026, an hour with no network left 101 of them (9 GB).
  try {
    const context = await browser.newContext({ viewport: { width: 1400, height: 950 }, serviceWorkers: 'block' });
    await context.route('**/*', route => { const url = route.request().url(); return (url.startsWith(base) || url.startsWith(CDN)) ? route.continue() : route.abort(); });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/index.html#scz=${zlib.deflateRawSync(Buffer.from(JSON.stringify([shared]))).toString('base64url')}`, { waitUntil: 'domcontentloaded' });
    const id = await page.waitForFunction(([by, value]) => {
      const cfg = typeof savedConfigs !== 'undefined' && savedConfigs.find(c => c[by] === value), result = cfg && window._customResults && window._customResults[cfg.id];
      return result && !result.pending ? cfg.id : null;
    }, found, { timeout: 300000, polling: 500 }).then(handle => handle.jsonValue());
    await page.evaluate(([out, fromYear, toYear]) => keepFitChoices(Object.assign(fitChoices(), { out, fromYear, toYear })), [OUT_FUNDS, ...YEARS]);
    // The search done so far, in minutes of every processor at work: the page's processor time (its map's workers are
    // threads of it) over the processors there are. A machine busy with other work gives a fit less of it a minute.
    const chrome = await browser.newBrowserCDPSession();
    const workOf = async () => (await chrome.send('SystemInfo.getProcessInfo')).processInfo.filter(p => p.type === 'renderer').reduce((sum, p) => sum + p.cpuTime, 0) / 60 / CORES;
    return { page, id, errors, workOf, close: () => browser.close() };
  } catch (error) { await browser.close().catch(() => {}); throw error; }   // the page's error is the one to tell
}
// A box's strategy as a share link carries it: a main strategy alone by its library number, a combination as a
// custom strategy with the builder's code (sharedOf in js/strategy-tree.js is the page's own).
const sharedOf = (way, params) => (way.length === 1 ? { type: 'custom', name: tree.nameOf(way), params, lib: bare[way[0].s].n } : { type: 'custom', name: tree.nameOf(way), params, code: tree.codeOf(way) });
const foundBy = (way) => (way.length === 1 ? ['libraryN', bare[way[0].s].n] : ['code', tree.codeOf(way)]);

// --starts: every bare strategy in one combined strategy, all its blocks on, and the settings the site's fit would
// start it from with the funds left out (the job's base: a setting that holds a fund left out at its stand-in).
async function starts() {
  const site = await serve(), way = tree.everyWay();
  const { page, id, errors, close } = await openWith(site.base, sharedOf(way, {}), foundBy(way));
  try {
    const moved = await page.evaluate((cid) => {
      const found = fitJobFor(cid, fitPeriodOf(fitChoices(), cid), () => ({ store: null, start: null }));
      if (!found || !found.job) throw new Error('the site has no fit to start for the combined strategy');
      const { base, cur } = found.job;
      return Object.keys(base).filter(key => String(base[key]) !== String(cur[key])).map(key => [key, base[key], cur[key]]);
    }, id);
    const kept = bare.map(() => ({}));
    for (const [key, to] of moved) {
      const own = /^m(\d+)_(.+)$/.exec(key);
      if (!own || !bare[+own[1]]) throw new Error(`fit-strategy-tree: the start moves ${key}, which is no strategy's own setting`);
      kept[+own[1]][own[2]] = to;
    }
    fs.mkdirSync(tree.WORK, { recursive: true });
    fs.writeFileSync(tree.STARTS, JSON.stringify(kept));
    // A strategy that still holds a fund left out at its start (a frozen fund with no stand-in) can give no fit.
    const held = await page.evaluate(([cid, out]) => {
      const cfg = savedConfigs.find(c => c.id === cid), base = fitJobFor(cid, fitPeriodOf(fitChoices(), cid), () => ({ store: null, start: null })).job.base;
      return getCustomSchema(cfg).filter(sp => sp && sp.id != null && out.includes(String(base[sp.id]))).map(sp => [sp.id, String(base[sp.id])]);
    }, [id, tree.LEFT_OUT]);
    log(`${tree.STARTS}: ${moved.length} settings moved in ${kept.filter(k => Object.keys(k).length).length} of ${bare.length} strategies`);
    moved.forEach(([key, to, from]) => { const own = /^m(\d+)_(.+)$/.exec(key); console.log(`  ${bare[+own[1]].name}: ${own[2]} ${from} -> ${to}`); });
    console.log(`settings still on a fund left out: ${held.length}`);
    held.forEach(([key, fund]) => { const own = /^m(\d+)_(.+)$/.exec(key); console.log(`  ${own ? bare[+own[1]].name + ': ' + own[2] : key} = ${fund}`); });
    if (errors.length) throw new Error('fit-strategy-tree: the page had errors: ' + errors.slice(0, 3).join(' | '));
  } finally { await close(); site.close(); }
}

// The boxes of the trees as they are now, each strategy once: the boxes of the rule the page opens on first (the
// trees' FIRST; the user of the four rules, 2026-12-22: "only this one makes sense to me"), then the other rules';
// of a rule the smaller first (the bigger grow from their fits), of a size a main strategy at a time, in the order
// of the list the page opens on (the best tree first).
function boxes(trees) {
  const list = [], seen = new Set(), first = tree.FIRST;
  const place = new Map(trees[first].slice().sort((a, b) => tree.scoreOf(first, b) - tree.scoreOf(first, a)).map((top, k) => [top.way[0].s, k]));
  Object.keys(trees).forEach((rule, r) => trees[rule].forEach((top) => {
    const walk = (box) => { list.push({ way: box.way, last: box.last, start: box.start, file: box.file, order: [rule === first ? 0 : 1, box.way.length, place.get(top.way[0].s), r] }); box.children.forEach(walk); };
    walk(top);
  }));
  list.sort((a, b) => { for (let k = 0; k < a.order.length; k++) if (a.order[k] !== b.order[k]) return a.order[k] - b.order[k]; return 0; });
  return list.filter(box => { if (seen.has(box.file)) return false; seen.add(box.file); return true; });
}
// The boxes still to come, at most: for each rule, the combinations of the sizes its trees have not grown to yet (a
// box that will stand in the trees of several rules is counted in each).
function toCome(trees) {
  let most = 0;
  for (const tops of Object.values(trees)) {
    let level = tops;
    for (let size = 2; size <= tree.DEPTH; size++) {
      const { grow, split } = tree.SIZES[size], done = level.filter(box => box.children.length).length;
      // With no number to grow by, every box splits when its fit comes; else that many of the rule's best do. The
      // ones that have split are in the trees already.
      most += Math.max((grow || level.length) - done, 0) * split;
      level = level.flatMap(box => box.children);
    }
  }
  return most;
}

// Whether the CDN answers now.
const online = () => new Promise((answer) => {
  const ask = https.get(CDN, { timeout: 10000 }, (reply) => { reply.resume(); answer(true); });
  ask.on('timeout', () => ask.destroy()).on('error', () => answer(false));
});

// One box's fit.
async function fit(site, box, worker) {
  const start = box.start, name = tree.nameOf(box.way), first = tree.numbersOf(box.way, start, worker);
  const { page, id, errors, workOf, close } = await openWith(site.base, sharedOf(box.way, start), foundBy(box.way));
  try {
    // No map: a strategy with no setting a fit may change is done as it is. (A strategy that has one and no map is a
    // fault of this run: thrown, and tried again on the next start.)
    const opened = await page.evaluate((cid) => {
      openMapWindow(cid, true);
      if (typeof _map !== 'undefined' && _map && _map.job) return 'map';
      const found = fitJobFor(cid, fitPeriodOf(fitChoices(), cid), () => ({ store: null, start: null }));
      return found && found.job ? 'no map' : 'nothing';
    }, id);
    if (opened === 'no map') throw new Error('the map did not open');
    if (opened === 'nothing') return { name, stop: 'nothing to fit', minutes: 0, tried: 0, best: first && { ...first, params: start } };
    // What the map has at a look: all a fit is kept from, so a page that dies later leaves the best it had.
    const look = (halt) => page.evaluate((halt) => {
      if (halt && _map.run) stopMapWork(_map);
      const { job } = _map, best = mapBestDot(_map), now = mapNowDot(_map), side = (dot) => (dot ? { cagr: dot.cagr, dd: dot.r.dd * 100, value: mapDotValue(dot) } : null);
      // Every setting the best has another value for, as Use would set them (useMapDot).
      const changed = best ? job.settings.filter(s => s.id in best.values && String(best.values[s.id]) !== String(job.cur[s.id])).map(s => [s.id, best.values[s.id]]) : [];
      return { done: mapIsDone(_map), running: !!_map.run, tried: _map.dots.size, free: job.space.length, map: side(best), now: side(now), changed };
    }, halt);
    const started = Date.now(), minutesIn = () => (Date.now() - started) / 60000, workAtStart = await workOf();
    const climb = [];   // [minute, the best's worth by the map's own measure, its growth, its fall, the search done by then] at each look where the best was another
    let found = null, work = 0, stop = null, died = false;
    page.on('crash', () => { died = true; });
    while (!stop) {
      await new Promise(next => setTimeout(next, POLL_MS));
      // A long map can take the page's memory: the fit then ends there, on the last look.
      try { found = await look(false); work = await workOf() - workAtStart; } catch (error) { if (!died || !found) throw error; stop = `the page died after ${Math.round(minutesIn())} minutes`; break; }
      const minutes = minutesIn(), best = found.map, early = EARLY.find(rule => minutes >= rule.minutes && !(best && best.cagr >= rule.under));
      if (best && !(climb.length && climb[climb.length - 1][1] === best.value)) climb.push([+minutes.toFixed(2), best.value, best.cagr, best.dd, +work.toFixed(2)]);
      const quiet = work - (climb.length ? climb[climb.length - 1][4] : 0) >= QUIET_MINUTES;
      stop = found.done && !found.running ? 'done' : early ? `under ${early.under}% after ${early.minutes} minutes` : quiet ? `no gain for ${QUIET_MINUTES} minutes of search` : minutes >= BUDGET_MINUTES ? `${BUDGET_MINUTES} minutes` : null;
    }
    const minutes = minutesIn();
    if (!died) found = await look(true);
    const out = { name, stop, minutes: +minutes.toFixed(2), work: +work.toFixed(2), tried: found.tried, free: found.free, now: found.now, map: found.map, climb, best: null };
    if (errors.length) out.errors = errors.slice(0, 5);
    // The map's Now is the strategy as the link added it: what the worker here gives it, or the two do not run alike.
    const near = (a, b) => !!a && !!b && Math.abs(a.cagr - b.cagr) <= SAME_POINTS && Math.abs(a.dd - b.dd) <= SAME_POINTS;
    if (!near(found.now, first)) out.fault = { said: 'the map did not start at the numbers the worker here gives', here: first };
    else if (found.map) {
      const params = Object.assign({}, start, Object.fromEntries(found.changed)), got = tree.numbersOf(box.way, params, worker);
      if (near(got, found.map)) out.best = { ...got, params };
      else out.fault = { said: 'the worker here does not give the map\'s best', here: got };
    }
    return out;
  } finally { await close(); }
}

// The page's file from the trees and the fits as they are now. A file that cannot be written does not end the fits.
function writePage(trees) {
  try { tree.assemble(trees || tree.treesNow().trees); } catch (error) { log(`FAILED to write the page's file: ${String(error.message || error).slice(0, 300)}`); }
}

async function fits() {
  const site = await serve(), worker = tree.newWorker();
  fs.mkdirSync(tree.FITS, { recursive: true });
  let stopping = false;
  process.on('SIGINT', () => { stopping = true; log('stopping after this fit'); });
  process.on('SIGTERM', () => { log('stopped; the fit in work is not kept'); process.exit(143); });
  try {
    // A fit at a time: the trees grown from the fits there are, the page's file, then the fit of the first box that
    // has none. So a rule's bigger combinations come as soon as the boxes they grow from have their fits, before
    // the boxes of the rules after it.
    const failed = new Set();
    let known = null;
    for (;;) {
      const trees = await tree.grow(), list = boxes(trees), left = list.filter(box => !fs.existsSync(box.file));
      if (list.length !== known) { known = list.length; log(`${list.length} boxes, ${left.length} to fit, at most ${toCome(trees)} more to come; kept in ${tree.FITS}`); }
      writePage(trees);
      const box = left.find(one => !failed.has(one.file));
      if (stopping) break;
      if (!box) { if (left.length) log(`no fit of the ${left.length} left was made: stopped`); break; }
      let got;
      try { got = await fit(site, box, worker); } catch (error) {
        log(`FAILED ${tree.nameOf(box.way)}: ${String(error.message || error).slice(0, 300)}`);
        // With no network that is no box's fault: the run waits for it and fits the same box again. (26 Dec 2026:
        // an hour without it, and the 101 boxes left failed in a row.)
        if (await online()) { failed.add(box.file); continue; }   // not kept: tried again at the next start
        log('no network: the fits wait for it');
        while (!stopping && !(await online())) await new Promise(next => setTimeout(next, NETWORK_WAIT_MS));
        if (!stopping) log('the network is back');
        continue;
      }
      fs.writeFileSync(box.file, JSON.stringify(Object.assign({ way: box.way, last: box.last, at: new Date().toISOString(), lastDay: tree.lastDay }, got)));
      const said = got.best ? `${got.best.cagr.toFixed(1)}% / ${got.best.dd.toFixed(1)}%, ${got.best.settings} settings` : got.fault ? 'FAULT: ' + got.fault.said : 'nothing';
      log(`${got.name}: ${said} (first ${got.now ? got.now.cagr.toFixed(1) + '% / ' + got.now.dd.toFixed(1) + '%' : '-'}); ${got.tried} tried in ${got.minutes} min (${got.work} of search), ${got.stop}`);
    }
  } finally { site.close(); }
}

function status() {
  const { trees, missing } = tree.treesNow(), list = boxes(trees), done = list.filter(box => fs.existsSync(box.file)).map(box => JSON.parse(fs.readFileSync(box.file, 'utf8')));
  const minutes = done.reduce((sum, f) => sum + f.minutes, 0), stops = {}, more = toCome(trees);
  // The pace is that of the newest fits: the rules that end a fit have changed between runs.
  const newest = done.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, PACE_FITS), pace = newest.length ? newest.reduce((sum, f) => sum + f.minutes, 0) / newest.length : 0;
  done.forEach(f => { const why = f.fault ? 'fault' : f.stop; stops[why] = (stops[why] || 0) + 1; });
  const total = list.length + more;
  console.log(`${done.length} of ${list.length} boxes fitted, at most ${more} more to come (${(done.length / total * 100).toFixed(1)}% of ${total}); ${(minutes / 60).toFixed(1)} hours of fits; at the pace of the newest ${newest.length} (${pace.toFixed(1)} minutes a box) at most ${((total - done.length) * pace / 60).toFixed(0)} hours left`);
  for (let size = 1; size <= tree.DEPTH; size++) { const of = list.filter(box => box.way.length === size); console.log(`  ${size} ${size > 1 ? 'combined' : 'alone'}: ${of.filter(box => fs.existsSync(box.file)).length} of ${of.length}`); }
  if (missing.length) console.log(`  ${missing.length} fitted boxes not split yet`);
  Object.entries(stops).forEach(([why, count]) => console.log(`  ${count}: ${why}`));
}

(process.argv.includes('--starts') ? starts() : process.argv.includes('--status') ? Promise.resolve(status()) : fits()).catch((error) => { console.error(error); process.exit(1); });
