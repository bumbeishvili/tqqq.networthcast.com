/*
 * The signal series a code strategy reads beside the prices: data.nfci, data.shortRate and data.baaSpread
 * (js/data.js buildLaggedDaily; js/saved-configs.js buildCustomData; the two rate series since 28 November
 * 2026, when the user asked for the short rate and a credit spread: "Lets add short rate, what about fred
 * baml..."). Pure Node — no browser/server. Checks:
 *   1. buildLaggedDaily on a toy calendar: NaN before the first usable reading, a reading usable `lag` days
 *      after its date and not before, forward-filled over days without one, the last reading carried to the end;
 *   2. on the committed files, at every trading day of the last 400, each series equals the file's latest
 *      reading dated at least `lag` days before (7 for the NFCI, 1 for the rates), read back here from the TSV
 *      apart from js/data.js;
 *   3. the files' shape: the Baa spread starts 2 January 1986 and the short rate 2 January 1934, both daily
 *      (no gap of a week or more apart from the Baa file's blank days), both finite on the last trading day;
 *   4. the test harness, the app's data object and the builder prompt agree: every data.* key the prompt
 *      documents is built by buildCustomData, and the harness's data has the same keys.
 *
 *   node tests/data-signal-series.cjs
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { data } = require('./library-harness.cjs');   // runs js/data.js in this context: buildLaggedDaily is a global here

let failures = 0;
const ck = (name, ok, detail) => {
  if (ok) return;
  failures++;
  console.log('  FAIL  ' + name + (detail ? '   ' + detail : ''));
};
const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || a === b;

// ---- 1. The alignment on a toy calendar ----
{
  const days = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13', '2026-01-14'].map(date => ({ date }));
  const rows = [['2026-01-05', 1], ['2026-01-06', 2], ['2026-01-09', 3]];   // no reading on the 7th, 8th, 12th on
  const lag1 = buildLaggedDaily(days, rows, 1), lag7 = buildLaggedDaily(days, rows, 7);
  ck('lag 1: NaN on the first day, then the prior day\'s reading, forward-filled, the last carried to the end',
    [NaN, 1, 2, 2, 2, 3, 3, 3].every((v, k) => same(v, lag1[k])), JSON.stringify(lag1));
  ck('lag 7: a reading dated the 5th is first usable on the 12th', [NaN, NaN, NaN, NaN, NaN, 1, 2, 2].every((v, k) => same(v, lag7[k])), JSON.stringify(lag7));
  ck('an empty series gives NaN throughout', buildLaggedDaily(days, [], 1).every(v => Number.isNaN(v)));
}

// ---- 2. The committed files, read back here ----
const tsv = file => fs.readFileSync(path.join(ROOT, 'data', file), 'utf8').trim().split(/\r?\n/).slice(1).map(line => {
  const [stamp, value] = line.split('\t'), [m, d, y] = stamp.split(' ')[0].split('/');
  return [`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, +value];
});
const shift = (iso, days) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - days); return t.toISOString().slice(0, 10); };
const latestBefore = (rows, iso) => { let v = NaN; for (const [d, x] of rows) { if (d > iso) break; v = x; } return v; };
const SERIES = [['nfci', 'nfci.tsv', 7], ['shortRate', 'short-rates.tsv', 1], ['baaSpread', 'baa-spread.tsv', 1]];
const { dates } = data, last = dates.length - 1;
for (const [key, file, lag] of SERIES) {
  const rows = tsv(file);
  ck(`data.${key} has one value per trading day`, Array.isArray(data[key]) && data[key].length === dates.length, data[key] && data[key].length);
  const off = [];
  for (let i = last - 399; i <= last; i++) {
    const expect = latestBefore(rows, shift(dates[i], lag));
    if (!same(expect, data[key][i])) off.push(`${dates[i]}: ${data[key][i]} (file ${expect})`);
  }
  ck(`data.${key}: each of the last 400 days reads the file's latest reading from ${lag} day${lag > 1 ? 's' : ''} before or earlier`, off.length === 0, off.slice(0, 3).join(', '));
  const first = rows[0][0], firstUse = dates.findIndex(d => d >= shift(first, -lag));
  ck(`data.${key} is NaN before ${first} + ${lag} day${lag > 1 ? 's' : ''} and a number from there`, data[key].slice(0, firstUse).every(v => Number.isNaN(v)) && isFinite(data[key][firstUse]), `${dates[firstUse]}: ${data[key][firstUse]}`);
}

// ---- 3. The files' shape ----
{
  const baa = tsv('baa-spread.tsv'), rates = tsv('short-rates.tsv');
  ck('baa-spread.tsv starts on 1986-01-02', baa[0][0] === '1986-01-02', baa[0][0]);
  ck('short-rates.tsv starts on 1934-01-02', rates[0][0] === '1934-01-02', rates[0][0]);
  const gapDays = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const widest = rows => rows.slice(1).reduce((w, r, k) => Math.max(w, gapDays(rows[k][0], r[0])), 0);
  ck('neither file has a gap of a week or more', widest(baa) < 7 && widest(rates) < 7, `baa ${widest(baa)}, rates ${widest(rates)}`);
  ck('both files hold a number for every row', baa.every(r => isFinite(r[1])) && rates.every(r => isFinite(r[1])));
  ck('the Baa spread stays between 0.5 and 10 points', baa.every(r => r[1] > 0.5 && r[1] < 10));
  ck('both series are a number on the last trading day', isFinite(data.shortRate[last]) && isFinite(data.baaSpread[last]), `${data.shortRate[last]}, ${data.baaSpread[last]}`);
}

// ---- 4. The prompt's contract against buildCustomData and the harness ----
{
  const src = fs.readFileSync(path.join(ROOT, 'js/saved-configs.js'), 'utf8');
  const prompt = src.slice(src.indexOf('const CUSTOM_PROMPT = `'), src.indexOf('=== INPUTS: p ==='));
  const documented = [...new Set([...prompt.matchAll(/^data\.(\w+)/gm)].map(m => m[1]).concat([...prompt.matchAll(/, data\.(\w+)/g)].map(m => m[1])))];
  const built = src.slice(src.indexOf('function buildCustomData()'), src.indexOf('let _customDataVersion'));
  const missing = documented.filter(key => !new RegExp(`\\b${key}:`).test(built) && !(key.endsWith('High') || key.endsWith('Low')));
  ck(`every data key the prompt documents is built (${documented.length} keys)`, documented.includes('shortRate') && documented.includes('baaSpread') && missing.length === 0, missing.join());
  const harnessMissing = documented.filter(key => !(key in data));
  ck('the harness builds the same keys', harnessMissing.length === 0, harnessMissing.join());
}

console.log(failures ? `${failures} failure(s)` : 'data-signal-series: all checks pass');
process.exit(failures ? 1 : 0);
