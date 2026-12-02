/*
 * The Strategy blend: its rule (js/strategy-blend.js) and the library entry that follows it (CODE[132]).
 *   1. Known answers: a window's return and score on a made-up fund, a strategy in cash scoring 0, the lists.
 *   2. The history against a second, step-by-step reckoning of the rule on the fixture's six members.
 *   3. The entry holds the blend's parts after every close, and its value compounds as they do.
 *   4. It says what is wrong without the history, or with one for other dates.
 *
 *   node tests/library-blend.cjs
 */
const path = require('path');
const { CODE, data, strategyOf, defaultsOf } = require('./library-harness.cjs');
const B = require(path.join(__dirname, '../js/strategy-blend.js'));
const { blendFixtureMembers } = require('./blend-fixture.cjs');

let failures = 0;
const ck = (name, ok, detail) => { if (!ok) { failures++; console.log('  FAIL  ' + name + (detail ? '   ' + detail : '')); } };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

// ---- 1. Known answers ----
{
  // A fund that rises 1% on even closes and falls 0.5% on odd ones, over 600 closes.
  const T = 600, dates = Array.from({ length: T }, (_, i) => new Date(Date.UTC(2000, 0, 3) + i * 864e5).toISOString().slice(0, 10));
  const px = [100]; for (let i = 1; i < T; i++) px.push(px[i - 1] * (i % 2 ? 1.01 : 0.995));
  const d = { dates, fund: px };
  const held = B.blendTrack([{ date: dates[0], h: { fund: 1 }, cash: 0 }], 4, d);
  const t = T - 1, L = 252, logs = []; for (let i = t - L; i < t; i++) logs.push(Math.log(px[i + 1] / px[i]));
  const mean = logs.reduce((a, x) => a + x, 0) / L, sd = Math.sqrt(logs.reduce((a, x) => a + (x - mean) ** 2, 0) / L);
  const w = B.blendWindowAt(held, t, L);
  ck('a fund held all window: its return', near(w.ret, px[t] / px[t - L] - 1));
  ck('a fund held all window: its score is (mean daily log return less the cash rate\'s) / deviation', near(w.score, (mean - Math.log(1.04) / 252) / sd, 1e-7), `${w.score} vs ${(mean - Math.log(1.04) / 252) / sd}`);
  const cash = B.blendTrack([{ date: dates[0], h: {}, cash: 1000 }], 4, d), wc = B.blendWindowAt(cash, t, L);
  ck('cash all window: its return is the interest', near(wc.ret, Math.pow(1.04, L / 252) - 1));
  ck('cash all window: it scores 0', Math.abs(wc.score) < 1e-6, String(wc.score));
  ck('a window longer than the history is unknown', B.blendWindowAt(held, 100, 252) === null);
  const late = B.blendTrack([{ date: dates[300], h: { fund: 1 }, cash: 0 }], 4, d);
  // Float residue: cash a billionth of a dollar under zero is no cash (Bare volatility targeting, September 2025).
  const residue = B.blendTrack([{ date: dates[0], h: { fund: 1 }, cash: -9.3e-10 }], 4, d);
  ck('cash within half a cent of zero is none: the window is known', B.blendWindowAt(residue, t, L) !== null && near(B.blendWindowAt(residue, t, L).ret, w.ret));
  ck('real negative cash still leaves the parts unknown', B.blendHoldingParts({ h: { fund: 1 }, cash: -1 }, d, t) === null);
  ck('a window reaching before the first holdings is unknown', B.blendWindowAt(late, 400, 252) === null && B.blendWindowAt(late, 560, 252) !== null);

  // Lists: scores per window; the top BLEND_TOP of each; ties in the items' order; unknown items get nothing.
  const score = (s) => Object.fromEntries(B.BLEND_WINDOWS.map(L => [L, { ret: 0, score: s }]));
  // Fifth place is a tie of three at 3: the first two of them in order make it.
  const items = [score(1), score(5), null, score(3), score(3), score(2), score(4), score(3), score(3)].map(windows => ({ windows }));
  const shares = B.blendShares(items);
  ck('the lists take the top 5 and break a tie by order', shares.map(s => +(s.share * B.BLEND_WINDOWS.length * B.BLEND_TOP).toFixed(9)).join(',') === '0,3,0,3,3,0,3,3,0',
    shares.map(s => s.share.toFixed(3)).join(','));
  ck('the shares add up to 1', near(shares.reduce((a, s) => a + s.share, 0), 1));
  ck('no known item: no blend', B.blendShares([{ windows: null }]) === null);
}

// ---- 2. The history against a step-by-step reckoning ----
const members = blendFixtureMembers(data);
const series = data.blend;
{
  // Each member's holdings parts and growth at a close, from its daily holdings directly (no prefix sums).
  const runs = members.map(m => m.track);
  const partsAt = (track, t) => track.known[t] ? Object.fromEntries(track.funds.map(f => [f, track.part[f][t]])) : null;
  const growthAt = (track, t, cashDay) => { const p = partsAt(track, t); if (!p) return NaN; const inFunds = Object.values(p).reduce((a, x) => a + x, 0); return Object.entries(p).reduce((a, [f, x]) => a + x * data[f][t + 1] / data[f][t], 0) + (1 - inFunds) * cashDay; };
  const cashRates = members.map(m => defaultsOf(strategyOf(m.n)).cashRate || 0);
  let checked = 0, wrong = 0;
  for (let t = 0; t < data.dates.length; t += 97) {
    const items = members.map((m, i) => {
      if (!partsAt(runs[i], t)) return { windows: null };
      const windows = {};
      for (const L of B.BLEND_WINDOWS) {
        if (t - L < 0) return { windows: null };
        const logs = [];
        for (let u = t - L; u < t; u++) { const g = growthAt(runs[i], u, Math.pow(1 + cashRates[i] / 100, 1 / 252)); if (!(g > 0)) return { windows: null }; logs.push(Math.log(g)); }
        const mean = logs.reduce((a, x) => a + x, 0) / L, v = Math.max(logs.reduce((a, x) => a + (x - mean) ** 2, 0) / L, B.BLEND_MIN_VARIANCE);
        // Rounded to 12 decimals as the rule does, so a tie is a tie here too.
        windows[L] = { ret: Math.exp(logs.reduce((a, x) => a + x, 0)) - 1, score: Math.round((mean - Math.log(1 + cashRates[i] / 100) / 252) / Math.sqrt(v) * 1e12) / 1e12 };
      }
      return { windows };
    });
    const known = items.some(x => x.windows);
    if (known !== !!series.known[t]) { wrong++; continue; }
    if (!known) continue;
    checked++;
    // Lists from these scores, ties broken by order.
    const count = new Array(members.length).fill(0);
    for (const L of B.BLEND_WINDOWS) items.map((x, i) => [x, i]).filter(([x]) => x.windows).sort((a, b) => b[0].windows[L].score - a[0].windows[L].score || a[1] - b[1]).slice(0, B.BLEND_TOP).forEach(([, i]) => count[i]++);
    const total = count.reduce((a, x) => a + x, 0);
    const picks = Object.fromEntries(series.picks[t]);
    if (members.some((m, i) => !near(count[i] / total, picks[m.n] || 0, 1e-12))) { wrong++; if (process.env.DEBUG) console.log(data.dates[t], JSON.stringify(series.picks[t]), count.join(','), items.map(x => x.windows ? B.BLEND_WINDOWS.map(L => x.windows[L].score.toPrecision(17)).join('/') : '-').join(' | ')); continue; }
    const parts = {};
    members.forEach((m, i) => { if (count[i]) for (const [f, x] of Object.entries(partsAt(runs[i], t))) parts[f] = (parts[f] || 0) + x * count[i] / total; });
    if (series.funds.some(f => !near(series.parts[f][t], parts[f] || 0))) wrong++;
  }
  ck('the history matches a step-by-step reckoning at every 97th close', wrong === 0 && checked > 100, `${wrong} wrong of ${checked} checked`);
  ck('the history covers every close', series.length === data.dates.length && series.lastDate === data.dates[data.dates.length - 1]);
}

// ---- 3. The entry follows the blend ----
const N = CODE.BLEND_LIBRARY_NUMBER, entry = strategyOf(N);
{
  const first = series.known.indexOf(1), start = first - 30, end = data.dates.length - 1;
  const res = entry.run(data, { ...defaultsOf(entry), tradeCost: 0, cashRate: 0, initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: start, endIdx: end, entryDate: data.dates[start], exitDate: data.dates[end] });
  let off = 0, cashBefore = true;
  res.holdings.forEach((h, k) => {
    const t = start + k, value = Object.entries(h.h).reduce((a, [f, sh]) => a + sh * data[f][t], h.cash);
    if (!series.known[t]) { if (Object.values(h.h).some(sh => sh > 0)) cashBefore = false; return; }
    for (const f of new Set([...series.funds, ...Object.keys(h.h)])) off = Math.max(off, Math.abs((h.h[f] || 0) * data[f][t] / value - (series.parts[f] ? series.parts[f][t] : 0)));
  });
  ck('before the blend exists it holds cash', cashBefore);
  ck('after every close it holds the blend\'s parts (no cost)', off < 1e-9, 'largest gap ' + off);
  // Its value compounds as the parts do: cash at no interest, no cost.
  let v = 10000;
  for (let t = start; t < end; t++) if (series.known[t]) v *= series.funds.reduce((a, f) => a + series.parts[f][t] * data[f][t + 1] / data[f][t], 0) + 1 - series.funds.reduce((a, f) => a + series.parts[f][t], 0);
  ck('its value compounds as the blend\'s parts do', near(res.log[res.log.length - 1].value, v, 1e-9), `${res.log[res.log.length - 1].value} vs ${v}`);
  const withCost = entry.run(data, { ...defaultsOf(entry), initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: start, endIdx: end, entryDate: data.dates[start], exitDate: data.dates[end] });
  ck('the default cost takes something off', withCost.log[withCost.log.length - 1].value < res.log[res.log.length - 1].value);
  const lineKeys = res.lines.map(l => l.key);
  ck('a line for each fund that made 1% of the blend, all in one panel', lineKeys.length > 0 && res.lines.every(l => l.group === 'Blend holdings' && l.unit === '%' && l.linear === true) && lineKeys.every(k => res.log.some(r => r[k] > 0)), lineKeys.join(','));
  ck('its first row is the start', res.log[0].action === 'start' && res.log[0].date === data.dates[start]);
}

// ---- 4. Without the history, or with one for other dates ----
{
  const p = { ...defaultsOf(entry), initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: 100, endIdx: 200 };
  const without = { ...data, blend: null }, otherDates = { ...data, blend: { ...series, length: series.length - 1 } };
  const message = (d) => { try { entry.run(d, p); return ''; } catch (e) { return e.message; } };
  ck('without the history it stops and says where to build it', /not built/.test(message(without)) && /Reprocess/.test(message(without)), message(without));
  ck('with a history for other dates it stops and says so', /closes and the data/.test(message(otherDates)), message(otherDates));
  ck('the module sees which code reads the history', B.codeReadsBlend(CODE[N]) && !B.codeReadsBlend(CODE[7]));
}

// ---- 5. Blend of the starred strategies ----
// The page makes data.blend.starred from the starred members' tracks alone (js/strategy-library.js); here two of the
// fixture's six stand for the starred ones.
{
  const STARRED = [14, 92];
  const starred = B.blendSeries(members.filter(m => STARRED.includes(m.n)), data);
  const withStarred = { ...data, blend: { ...series, starred } };
  ck('the setting is there and blends every strategy by default', defaultsOf(entry).members === 'all');
  const first = starred.known.indexOf(1), start = first - 30, end = data.dates.length - 1;
  const p = { ...defaultsOf(entry), members: 'starred', tradeCost: 0, cashRate: 0, initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: start, endIdx: end, entryDate: data.dates[start], exitDate: data.dates[end] };
  const res = entry.run(withStarred, p);
  let off = 0;
  res.holdings.forEach((h, k) => {
    const t = start + k;
    if (!starred.known[t]) return;
    const value = Object.entries(h.h).reduce((a, [f, sh]) => a + sh * data[f][t], h.cash);
    for (const f of new Set([...starred.funds, ...Object.keys(h.h)])) off = Math.max(off, Math.abs((h.h[f] || 0) * data[f][t] / value - (starred.parts[f] ? starred.parts[f][t] : 0)));
  });
  ck('starred: after every close it holds the starred blend\'s parts', off < 1e-9, 'largest gap ' + off);
  // Each "follows …" list, with every starred name and its share taken out, leaves only the commas between them.
  const names = members.filter(m => STARRED.includes(m.n)).map(m => m.name);
  const lists = res.log.flatMap(r => [...(r.note || '').matchAll(/follows (.*)$/g)].map(m => m[1]));
  const rest = lists.map(list => names.reduce((left, name) => left.split(name + ' ').map(x => x.replace(/^\d+%/, '')).join(''), list).replace(/, /g, '')).filter(Boolean);
  ck('starred: its notes name only the starred strategies', lists.length > 0 && rest.length === 0, `${lists.length} lists; not starred: ${rest.slice(0, 3).join(' | ')}`);
  // The setting's example: with 2 starred and both scored, each of the three lists has both, so each is half the blend.
  const both = starred.picks.findIndex(list => list && list.length === 2);
  ck('the tip\'s example: 2 starred, both scored, half the blend each', both > 0 && starred.picks[both].every(([, share]) => near(share, 0.5, 1e-12)), JSON.stringify(starred.picks[both]));
  const allRun = entry.run(withStarred, { ...p, members: 'all' }), plain = entry.run(data, { ...p, members: 'all' });
  ck('every strategy: the starred blend beside it changes nothing', allRun.log[allRun.log.length - 1].value === plain.log[plain.log.length - 1].value);
  const message = (d) => { try { entry.run(d, p); return ''; } catch (e) { return e.message; } };
  const none = { ...data, blend: { ...series, starred: B.blendSeries([], data) } };
  ck('starred, none starred: it stops and says to star some', /no strategy is starred/.test(message(none)), message(none));
  ck('starred, not built: it stops and says to reprocess', /starred strategies is not built/.test(message(data)) && /Reprocess/.test(message(data)), message(data));
}

console.log(failures ? `\n${failures} check(s) failed` : 'library blend: all checks passed');
process.exitCode = failures ? 1 : 0;
