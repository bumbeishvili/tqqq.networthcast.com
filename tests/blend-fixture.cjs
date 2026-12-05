/*
 * A Strategy blend history for the Node tests (data.blend, js/strategy-blend.js), so the tests that run every library
 * entry run the Strategy blend (CODE[132]) too. The page builds it from every shown library entry
 * (js/strategy-library.js buildBlendSeries); this one comes from six entries that return their daily holdings, built
 * the same way: each run once over all of `data` with the library's money ($10K, then $1K at each new month), read
 * into a track, then the blend at every close.
 *
 *   const { blendFixture } = require('./blend-fixture.cjs');
 *   data.blend = blendFixture(data);
 */
const path = require('path');
const { blendTrack, blendSeries } = require(path.join(__dirname, '../js/strategy-blend.js'));
const CODE = require(path.join(__dirname, '../js/strategy-library-code.js'));

const MEMBERS = [7, 14, 85, 92, 95, 100];
const defaultOf = param => (param.default && typeof param.default === 'object' && 'value' in param.default) ? param.default.value : param.default;

// A member's holdings through time, as the page reads a daily holdings list (js/saved-configs.js runEndHoldings).
const controlsOf = (holdings) => holdings.map(e => ({ date: e.date, h: Object.fromEntries(Object.entries(e.h || {}).filter(([, v]) => typeof v === 'number')), cash: typeof e.cash === 'number' ? e.cash : 0 }));

// The members' tracks over `data`, in the order given (MEMBERS by default): { n, name, track }.
function blendFixtureMembers(data, numbers = MEMBERS) {
  const ei = data.dates.length - 1;
  const contributions = Object.fromEntries(data.dates.filter((d, i) => i > 0 && d.slice(0, 7) !== data.dates[i - 1].slice(0, 7)).map(d => [d, 1000]));
  return numbers.map(n => {
    const strategy = new Function('"use strict"; return (' + CODE[n] + '\n);')();
    const params = Object.fromEntries(strategy.params.filter(p => p.id != null).map(p => [p.id, defaultOf(p)]));
    const res = strategy.run(data, { ...params, initial: 10000, monthly: 1000, annualRaise: 0, contributions, startIdx: 0, endIdx: ei, entryDate: data.dates[0], exitDate: data.dates[ei] });
    if (!res.holdings || !res.holdings.length) throw new Error(`blend fixture: #${n} returned no daily holdings`);
    return { n, name: strategy.name, track: blendTrack(controlsOf(res.holdings), params.cashRate || 0, data) };
  });
}
const blendFixture = (data) => Object.assign(blendSeries(blendFixtureMembers(data), data), { builtAt: 0, leftOut: [] });

module.exports = { blendFixture, blendFixtureMembers, controlsOf, MEMBERS };
