/*
 * The blends: their one rule (js/strategy-blend.js) and the library entry that follows it (CODE[132]).
 *   1. Known answers: a window's return, score and swing on a made-up fund and on cash, the lists split by steadiness,
 *      the growth between picks, the first close of a month.
 *   2. The history against a second, step-by-step reckoning of the rule on the fixture's six members: the picks at the
 *      first close of each month from their raw holdings and prices, each share grown with its strategy between.
 *   3. The entry holds the blend's parts after every close, and its value compounds as they do.
 *   4. It says what is wrong without the history, or with one for other dates.
 *   5. Blend of the starred strategies.
 *   6. Blend of the Bare strategies and of the 7-21 copies: the same rule on their tracks, the entry holding them, and
 *      what it says without them.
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
  // A fund that rises 1% on even closes and falls 0.5% on odd ones, over 900 closes.
  const T = 900, dates = Array.from({ length: T }, (_, i) => new Date(Date.UTC(2000, 0, 3) + i * 864e5).toISOString().slice(0, 10));
  const px = [100]; for (let i = 1; i < T; i++) px.push(px[i - 1] * (i % 2 ? 1.01 : 0.995));
  const d = { dates, fund: px };
  const held = B.blendTrack([{ date: dates[0], h: { fund: 1 }, cash: 0 }], 4, d);
  const t = T - 1, L = 252, logs = []; for (let i = t - L; i < t; i++) logs.push(Math.log(px[i + 1] / px[i]));
  const mean = logs.reduce((a, x) => a + x, 0) / L, sd = Math.sqrt(logs.reduce((a, x) => a + (x - mean) ** 2, 0) / L);
  const w = B.blendWindowAt(held, t, L);
  ck('a fund held all window: its return', near(w.ret, px[t] / px[t - L] - 1));
  ck('a fund held all window: its score is the window\'s log growth', near(w.score, Math.log(px[t] / px[t - L]), 1e-10), `${w.score} vs ${Math.log(px[t] / px[t - L])}`);
  ck('a fund held all window: its swing is the deviation of its daily log growth', near(w.swing, sd, 1e-7), `${w.swing} vs ${sd}`);
  const cash = B.blendTrack([{ date: dates[0], h: {}, cash: 1000 }], 4, d), wc = B.blendWindowAt(cash, t, L);
  ck('cash all window: its return is the interest, its score that growth', near(wc.ret, Math.pow(1.04, L / 252) - 1) && near(wc.score, L * Math.log(1.04) / 252, 1e-9));
  ck('cash all window: its swing is the floor', near(wc.swing, Math.sqrt(B.BLEND_MIN_VARIANCE)), String(wc.swing));
  ck('a window longer than the history is unknown', B.blendWindowAt(held, 100, 252) === null);
  ck('the rule\'s windows are 1, 2 and 3 years and its lists hold 5', B.BLEND_WINDOWS.join() === '252,504,756' && B.BLEND_TOP === 5);
  const late = B.blendTrack([{ date: dates[300], h: { fund: 1 }, cash: 0 }], 4, d);
  // Float residue: cash a billionth of a dollar under zero is no cash (Bare volatility targeting, September 2025).
  const residue = B.blendTrack([{ date: dates[0], h: { fund: 1 }, cash: -9.3e-10 }], 4, d);
  ck('cash within half a cent of zero is none: the window is known', B.blendWindowAt(residue, t, L) !== null && near(B.blendWindowAt(residue, t, L).ret, w.ret));
  ck('real negative cash still leaves the parts unknown', B.blendHoldingParts({ h: { fund: 1 }, cash: -1 }, d, t) === null);
  ck('a window reaching before the first holdings is unknown', B.blendWindowAt(late, 400, 252) === null && B.blendWindowAt(late, 560, 252) !== null);

  // Lists: the top 5 by score in each window, ties in the items' order, split in proportion to 1 / swing.
  const win = (score, swing) => Object.fromEntries(B.BLEND_WINDOWS.map(L => [L, { ret: 0, score, swing }]));
  // Third to fifth place are a tie of four at 3: the first three of them in order make it.
  const items = [win(1, 1), win(5, 1), null, win(3, 2), win(3, 1), win(2, 1), win(4, 4), win(3, 1), win(3, 1)].map(windows => ({ windows }));
  const shares = B.blendShares(items);
  // In: items 1, 3, 4, 6, 7 with swings 1, 2, 1, 4, 1: parts 1, 1/2, 1, 1/4, 1 of 3.75.
  const want = [0, 1, 0, 0.5, 1, 0, 0.25, 1, 0].map(x => x / 3.75);
  ck('the lists take the top 5, break a tie by order and split by steadiness', shares.every((x, i) => near(x.share, want[i], 1e-12)), shares.map(x => x.share.toFixed(4)).join(','));
  ck('the shares add up to 1', near(shares.reduce((a, x) => a + x.share, 0), 1));
  ck('no known item: no blend', B.blendShares([{ windows: null }]) === null);
  // Between picks: a share grows with its strategy, and the shares are parts of their whole again.
  const later = B.blendSharesAt([{ windows: win(5, 1), grow: 2 }, { windows: win(4, 1), grow: 1 }]);
  ck('between picks a share grows with its strategy', near(later[0].share, 2 / 3, 1e-12) && near(later[1].share, 1 / 3, 1e-12) && near(later[0].picked, 0.5, 1e-12), later.map(x => x.share).join(','));
  ck('a track\'s growth between two closes', near(B.blendGrowth(held, t - 10, t), px[t] / px[t - 10], 1e-12));
  // The first close of each month picks: 3 Jan 2000 opens the data, 1 Feb 2000 opens February.
  ck('the first close of a month, and the pick close of a close in it', B.blendNewMonth(dates, 0) && !B.blendNewMonth(dates, 1) && B.blendNewMonth(dates, 29) && B.blendPickClose(dates, 40) === 29 && B.blendPickClose(dates, 29) === 29,
    `${dates[29]} ${B.blendPickClose(dates, 40)}`);
}

// ---- 2. The history against a step-by-step reckoning ----
const members = blendFixtureMembers(data);
const series = data.blend;
{
  // Each member's holdings parts and growth at a close, from its daily holdings and the prices directly (no prefix sums).
  const runs = members.map(m => m.track);
  const partsAt = (track, t) => track.known[t] ? Object.fromEntries(track.funds.map(f => [f, track.part[f][t]])) : null;
  const cashDays = members.map(m => Math.pow(1 + (defaultsOf(strategyOf(m.n)).cashRate || 0) / 100, 1 / 252));
  const growthAt = (i, t) => { const p = partsAt(runs[i], t); if (!p) return NaN; const inFunds = Object.values(p).reduce((a, x) => a + x, 0); return Object.entries(p).reduce((a, [f, x]) => a + x * data[f][t + 1] / data[f][t], 0) + (1 - inFunds) * cashDays[i]; };
  // A member's windows at close t: return, score (log growth, rounded as the rule rounds it, so a tie is a tie here
  // too) and swing; null unless all are known.
  const windowsAt = (i, t) => {
    if (!partsAt(runs[i], t)) return null;
    const out = {};
    for (const L of B.BLEND_WINDOWS) {
      if (t - L < 0) return null;
      const logs = [];
      for (let u = t - L; u < t; u++) { const g = growthAt(i, u); if (!(g > 0)) return null; logs.push(Math.log(g)); }
      const sum = logs.reduce((a, x) => a + x, 0), mean = sum / L, v = Math.max(logs.reduce((a, x) => a + (x - mean) ** 2, 0) / L, B.BLEND_MIN_VARIANCE);
      out[L] = { score: Math.round(sum * 1e12) / 1e12, swing: Math.sqrt(v) };
    }
    return out;
  };
  let weights = null, picks = 0, wrongPicks = 0, wrongKnown = 0, worst = 0;
  for (let t = 0; t < data.dates.length; t++) {
    let picked = null;
    if (!weights || data.dates[t].slice(0, 7) !== data.dates[t - 1].slice(0, 7)) {
      const items = members.map((m, i) => windowsAt(i, t));
      if (items.some(Boolean)) {
        picked = members.map(() => 0);
        for (const L of B.BLEND_WINDOWS) {
          const best = items.map((x, i) => [x, i]).filter(([x]) => x).sort((p, q) => q[0][L].score - p[0][L].score || p[1] - q[1]).slice(0, B.BLEND_TOP);
          const sum = best.reduce((a, [x]) => a + 1 / x[L].swing, 0);
          best.forEach(([x, i]) => { picked[i] += 1 / x[L].swing / sum / B.BLEND_WINDOWS.length; });
        }
      }
    }
    if (picked) {
      weights = picked;
      picks++;
      const listed = Object.fromEntries(series.picks[t] || []);
      // To 1e-10: the rule's swing comes from running sums and this one's from the window itself; with cash at 2% (18
      // December 2026) one pick's parts differed by 1.5e-12 for that alone.
      if (members.some((m, i) => !near(weights[i], listed[m.n] || 0, 1e-10))) wrongPicks++;
    } else if (weights) {
      const grown = weights.map((w, i) => { const g = growthAt(i, t - 1); return w * (g > 0 && isFinite(g) ? g : 1); }), sum = grown.reduce((a, x) => a + x, 0);
      weights = grown.map(x => x / sum);
    }
    if (!!weights !== !!series.known[t]) { wrongKnown++; continue; }
    if (!weights) continue;
    const parts = {};
    members.forEach((m, i) => { if (weights[i] > 0) for (const [f, x] of Object.entries(partsAt(runs[i], t) || {})) parts[f] = (parts[f] || 0) + x * weights[i]; });
    for (const f of series.funds) worst = Math.max(worst, Math.abs(series.parts[f][t] - (parts[f] || 0)));
  }
  ck(`the history matches a step-by-step reckoning: the monthly picks and the parts at every close (${picks} picks)`, picks > 300 && wrongPicks === 0 && wrongKnown === 0 && worst < 1e-9,
    `${wrongPicks} picks differ, ${wrongKnown} closes known on one side only, largest gap in a part ${worst}`);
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
  // The cost alone: no cash interest on either side (a month's picks trade little; 4% on the cash outweighs 0.02% a trade).
  const withCost = entry.run(data, { ...defaultsOf(entry), cashRate: 0, initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: start, endIdx: end, entryDate: data.dates[start], exitDate: data.dates[end] });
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
  ck('without the history it stops and says the page builds it', /not built/.test(message(without)) && /builds it by itself/.test(message(without)), message(without));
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
  // The setting's example: with 2 starred and both scored, each of the three lists has both, the steadier one with more.
  const both = starred.picks.findIndex(list => list && list.length === 2);
  ck('the tip\'s example: 2 starred, both scored, both in the blend, the shares adding up to 1', both > 0 && starred.picks[both].every(([, share]) => share > 0) && near(starred.picks[both][0][1] + starred.picks[both][1][1], 1, 1e-12), JSON.stringify(starred.picks[both]));
  ck('the tip says so', /the steadier one with more/.test(strategyOf(N).params.find(sp => sp.id === 'members').tip || JSON.stringify(strategyOf(N).params.find(sp => sp.id === 'members'))));
  const allRun = entry.run(withStarred, { ...p, members: 'all' }), plain = entry.run(data, { ...p, members: 'all' });
  ck('every strategy: the starred blend beside it changes nothing', allRun.log[allRun.log.length - 1].value === plain.log[plain.log.length - 1].value);
  const message = (d) => { try { entry.run(d, p); return ''; } catch (e) { return e.message; } };
  const none = { ...data, blend: { ...series, starred: B.blendSeries([], data) } };
  ck('starred, none starred: it stops and says to star some', /no strategy is starred/.test(message(none)), message(none));
  ck('starred, not built: it stops and says to reload', /starred strategies is not built/.test(message(data)) && /Reload the page/.test(message(data)), message(data));
}

// ---- 6. Blend of the Bare strategies and of the 7-21 copies ----
// The user, 4 December 2026: "one thing I want to blend are bare strategies"; 5 December: "have a dropdown here, that
// will choose between bare blend, normal blend and 7-21 blend", "I want the blending rule to be the same for all of
// them". The page makes data.blend.bare and data.blend.c721 from those members' tracks by the one rule; here the
// fixture's four Bare members, and the first two 7-21 copies that return their daily holdings.
{
  const bareMembers = members.filter(m => B.isBareBlendMember(m.name));
  const copies = [];
  for (let n = 146; n <= 207 && copies.length < 2; n++) { try { copies.push(...blendFixtureMembers(data, [n])); } catch (e) {} }
  ck('the fixture has four Bare members and two 7-21 copies (by their code names)', bareMembers.length === 4 && copies.length === 2 && copies.every(m => B.is721BlendMember(m.name)), [...bareMembers, ...copies].map(m => m.name).join(', '));
  const sets = [['bare', bareMembers, 'the Bare strategies', /^Bare /, /no Bare strategy ran/], ['721', copies, 'the 7-21 copies', /^7-21 /, /no 7-21 copy ran/]];
  for (const [id, list, label, named, none] of sets) {
    const own = B.blendSeries(list, data), key = id === 'bare' ? 'bare' : 'c721';
    const withSet = { ...data, blend: { ...series, [key]: own } };
    const first = own.known.indexOf(1), start = Math.max(0, first - 30), end = data.dates.length - 1;
    const p = { ...defaultsOf(entry), members: id, tradeCost: 0, cashRate: 0, initial: 10000, monthly: 0, annualRaise: 0, contributions: {}, startIdx: start, endIdx: end, entryDate: data.dates[start], exitDate: data.dates[end] };
    const res = entry.run(withSet, p);
    let off = 0;
    res.holdings.forEach((h, k) => {
      const t = start + k;
      if (!own.known[t]) return;
      const value = Object.entries(h.h).reduce((a, [f, sh]) => a + sh * data[f][t], h.cash);
      for (const f of new Set([...own.funds, ...Object.keys(h.h)])) off = Math.max(off, Math.abs((h.h[f] || 0) * data[f][t] / value - (own.parts[f] ? own.parts[f][t] : 0)));
    });
    ck(`${label}: after every close it holds that blend's parts`, first > 0 && off < 1e-9, 'largest gap ' + off);
    const notes = res.log.map(r => r.note || '');
    ck(`${label}: before the blend it waits three years, and its notes name only its members`, notes.some(n => /needs three years of its strategies' history/.test(n))
      && notes.filter(n => /follows /.test(n)).every(n => n.replace(/^.*follows /, '').split(', ').every(x => named.test(x))), notes.find(n => /follows /.test(n)));
    ck(`${label}: the setting offers it`, strategyOf(N).params.find(sp => sp.id === 'members').options.some(o => o.value === id && o.label === label));
    const message = (d, q = p) => { try { entry.run(d, q); return ''; } catch (e) { return e.message; } };
    ck(`${label}, not built: it stops and says to reload`, new RegExp(label + ' is not built').test(message(data)) && /Reload the page/.test(message(data)), message(data));
    ck(`${label}, none ran: it stops and says so`, none.test(message({ ...data, blend: { ...series, [key]: B.blendSeries([], data) } })));
    if (id === 'bare') ck('Blend of, no such choice: it stops and names it', /Blend of: no such choice, some/.test(message(withSet, { ...p, members: 'some' })), message(withSet, { ...p, members: 'some' }));
  }
}

console.log(failures ? `\n${failures} check(s) failed` : 'library blend: all checks passed');
process.exitCode = failures ? 1 : 0;
