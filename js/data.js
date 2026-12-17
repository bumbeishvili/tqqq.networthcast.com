// Parse "M/D/YYYY HH:MM:SS" -> "YYYY-MM-DD", auto-detect delimiter (tab or comma)
function parseDataFile(text) {
  const lines = text.trim().split(/\r?\n/).slice(1);
  const sep = lines[0].includes('\t') ? '\t' : ',';
  return lines.map(line => {
    const [dateStr, close] = line.split(sep);
    const parts = dateStr.split(' ')[0].split('/');
    const m = parts[0].padStart(2, '0');
    const d = parts[1].padStart(2, '0');
    const y = parts[2];
    return [y + '-' + m + '-' + d, parseFloat(close)];
  });
}

// The daily GitHub Action rewrites these TSVs in place, so a fixed query
// string (the old `?v=baked`) just pinned every browser to a stale copy.
// `cache: 'no-cache'` revalidates on each load: a few bytes for a 304 when the
// file is unchanged, fresh bytes the moment the cron publishes new data.
// Where the data files live: beside the page, unless the page sets
// window.TQQQ_DATA_BASE first (the desktop widget's local copy of widget.html
// reads the live site's files).
const DATA_BASE = (typeof window !== 'undefined' && window.TQQQ_DATA_BASE) || '';
async function fetchDataText(file) {
  const resp = await fetch(DATA_BASE + 'data/' + file, { cache: 'no-cache' });
  if (!resp.ok) throw new Error('Failed to load ' + file + ' (HTTP ' + resp.status + ')');
  return resp.text();
}
async function loadSeries(file) { return parseDataFile(await fetchDataText(file)); }

// When the data files were last refreshed: data/last-updated.txt, a UTC stamp
// the update workflow writes in the same commit as the data it describes.
async function loadDataFetchedAt() {
  const text = (await fetchDataText('last-updated.txt')).trim();
  const stamp = new Date(text);
  if (Number.isNaN(stamp.getTime())) throw new Error('data/last-updated.txt holds no date: "' + text + '"');
  return stamp;
}

// The data's latest row is a day still trading when the refresh that wrote it
// came on that day, before the close in New York: its price is the price so
// far, not a close. Returns the minutes from that refresh to the close, or
// null when the row holds a close. A half day (a 1 pm close) still reads as
// trading until the refresh after 4 pm.
const MARKET_CLOSE_NY_MIN = 16 * 60;
const NY_CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function minutesBeforeClose(lastDate, fetchedAt) {
  if (!(fetchedAt instanceof Date)) return null;
  const part = Object.fromEntries(NY_CLOCK.formatToParts(fetchedAt).map(p => [p.type, p.value]));
  const nyDate = `${part.year}-${part.month}-${part.day}`, nyMin = +part.hour * 60 + +part.minute;
  // A day after the prices' own (a provisional row at after-hours prices, addProvisionalRow): its close is still ahead.
  if (lastDate > nyDate) return Math.round((Date.parse(lastDate) - Date.parse(nyDate)) / 60000) + MARKET_CLOSE_NY_MIN - nyMin;
  return nyDate === lastDate && nyMin < MARKET_CLOSE_NY_MIN ? MARKET_CLOSE_NY_MIN - nyMin : null;
}

// Live prices from the quotes proxy (cloudflare/quotes, a Cloudflare Worker that
// answers this site and localhost only). The committed files carry each fund up to
// the last hourly refresh; the proxy carries the price now, 1-2 seconds behind the
// tape and cached a minute. applyLiveQuotes lays them over the last daily row, or
// appends today's row when the files have none yet, and keeps the day's highs and
// lows in step for the Monday rule. One guard per fund: Yahoo's prior close must
// agree with the file's close before that day, or the two are on different
// adjustment bases (a split, as SOXX on 2026-11-05) and the fund keeps the file's
// price. The intraday page keeps its own copy of the URL (experiments/tqqq-intraday.html).
const QUOTES_PROXY = 'https://tqqq-quotes.infoicy.workers.dev';
const LIVE_FUNDS = ['tqqq', 'qqq', 'spy', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb'];
const LIVE_PREV_CLOSE_TOLERANCE = 0.03;
// Outside the regular session a quote carries `extended`: the fund's latest
// pre-market, after-hours or overnight print, its time and its change against
// the close (the proxy's README). The names the pages give the sessions.
const EXTENDED_SESSION_NAMES = { pre: 'pre-market', post: 'after hours', overnight: 'overnight' };
async function loadLiveQuotes() {
  const resp = await fetch(QUOTES_PROXY + '/quotes', { cache: 'no-store' });
  if (!resp.ok) throw new Error('The quotes proxy answered HTTP ' + resp.status);
  return resp.json();
}
// New York's regular session by the clock: a weekday, 09:30 to 16:00 (holidays
// included; the feed's own trade time tells those apart).
function nyInSession(now = new Date()) {
  const part = Object.fromEntries(NY_CLOCK.formatToParts(now).map(p => [p.type, p.value]));
  const weekday = new Date(`${part.year}-${part.month}-${part.day}T12:00:00Z`).getUTCDay();
  const nyMin = +part.hour * 60 + +part.minute;
  return weekday >= 1 && weekday <= 5 && nyMin >= 9 * 60 + 30 && nyMin < MARKET_CLOSE_NY_MIN;
}
// A live time that lags the clock by more than five minutes while New York is in
// session: the quote feed has stalled (Yahoo froze for over an hour on 2026-11-05).
// Outside session hours an old time is the last close and normal.
const LIVE_STALL_MS = 5 * 60 * 1000;
function liveStalled(asOf, now = new Date()) {
  return nyInSession(now) && now.getTime() - asOf.getTime() > LIVE_STALL_MS;
}
// The New York weekday of a close, for the header's "(Friday's close)".
const NY_WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long' });
// What the prices stand at: 'live' while New York trades and the feed keeps up, 'extended' at a pre-market, after-hours
// or overnight print, 'stalled' when the feed lags in session, 'close' otherwise (the files alone, or a live time
// outside the session). words: the header's note after the time ("live", "after hours", "Friday's close"), null for
// the files alone. asOf: the time the prices stand at; isLive: whether the live prices applied; extended: their
// extended-hours print, if any. The header (js/init.js showDataTime) and the strategy blend's
// chart (js/strategy-library.js slMixBump) both read it.
function priceState(asOf, isLive, extended) {
  if (isLive && extended) return { kind: 'extended', words: EXTENDED_SESSION_NAMES[extended.session] };
  if (isLive && liveStalled(asOf)) return { kind: 'stalled', words: 'live, feed stalled' };
  if (isLive && nyInSession()) return { kind: 'live', words: 'live' };
  return { kind: 'close', words: isLive ? NY_WEEKDAY.format(asOf) + "'s close" : null };
}
function nyDateOf(d) {
  const part = Object.fromEntries(NY_CLOCK.formatToParts(d).map(p => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}`;
}
// Returns null when no fund took a live price; else { date, asOf, applied, skipped, appended, extended }.
// highLowRows: the raw [date, high, low, close] rows per Monday-rule fund, updated in place.
// opens: every fund's opens by date (parseOpensFile), updated in place. In a session's first minutes the feed can still
// carry the day before's open: one outside the day's own low and high is left out until the feed has today's.
// extended: the funds' latest extended-hours prints, { session, time, prints: { tqqq: { session,
// price, time, changePct }, ... } } with the latest print's session and time, for the funds whose
// regular price applied (a fund on another basis is off in both); null when none printed. The
// rows never take these prints: a strategy reads closes, and the print is named beside them.
function applyLiveQuotes(dailyArr, highLowRows, live, opens) {
  const quotes = (live && live.quotes) || {};
  let asOf = null;
  for (const fund of LIVE_FUNDS) {
    const q = quotes[fund.toUpperCase()];
    if (q && q.price > 0 && q.time) { const t = new Date(q.time); if (!Number.isNaN(t.getTime()) && (!asOf || t > asOf)) asOf = t; }
  }
  if (!asOf || !dailyArr.length) return null;
  const date = nyDateOf(asOf), last = dailyArr[dailyArr.length - 1];
  if (date < last.date) return null;   // the files are newer than the quotes
  const appended = date > last.date;
  const row = appended ? { ...last, date } : last;
  if (appended) dailyArr.push(row);
  const prev = dailyArr[dailyArr.length - 2];
  const applied = [], skipped = [];
  for (const fund of LIVE_FUNDS) {
    const q = quotes[fund.toUpperCase()];
    if (!q || !(q.price > 0)) { skipped.push({ fund, why: 'no quote' }); continue; }
    if (nyDateOf(new Date(q.time)) !== date) { skipped.push({ fund, why: 'its latest trade is from ' + nyDateOf(new Date(q.time)) }); continue; }
    const fileClose = prev ? prev[fund] : 0;
    if (!(fileClose > 0) || !(q.prevClose > 0) || Math.abs(q.prevClose / fileClose - 1) > LIVE_PREV_CLOSE_TOLERANCE) {
      skipped.push({ fund, why: "Yahoo's prior close " + q.prevClose + " against the file's " + fileClose + ', another adjustment basis' });
      continue;
    }
    row[fund] = q.price;
    applied.push(fund);
    if (opens && opens[fund]) {
      if (q.open > 0 && q.open >= q.low && q.open <= q.high) opens[fund].set(date, q.open / q.price);
      else opens[fund].delete(date);
    }
    const rows = highLowRows && highLowRows[fund];
    if (rows) {
      const hl = [date, q.high > 0 ? q.high : q.price, q.low > 0 ? q.low : q.price, q.price], k = rows.length - 1;
      if (k >= 0 && rows[k][0] === date) rows[k] = hl; else if (k < 0 || rows[k][0] < date) rows.push(hl);
    }
  }
  if (!applied.length) { if (appended) dailyArr.pop(); return null; }
  let extended = null;
  for (const fund of applied) {
    const x = quotes[fund.toUpperCase()].extended;
    if (!x || !(x.price > 0) || !x.time || !(x.session in EXTENDED_SESSION_NAMES)) continue;
    if (!extended) extended = { session: x.session, time: x.time, prints: {} };
    else if (Date.parse(x.time) > Date.parse(extended.time)) { extended.session = x.session; extended.time = x.time; }
    extended.prints[fund] = { session: x.session, price: x.price, time: x.time, changePct: x.changePct };
  }
  return { date, asOf, applied, skipped, appended, extended };
}

// ---- The next close at extended-hours prices ----
// The user, 2026-12-03: "when doing after hours, and open is not yet clear, I want after hours price to be considered,
// since blending does not seem to work otherwise", and for where: "Everywhere". Outside the regular session, with the
// funds' pre-market, after-hours or overnight prints in (applyLiveQuotes' `extended`), a row for the next trading day
// after the latest close stands in for that close: each fund at its print, a fund with no print at its close. Every run
// reads it as it reads a live price in session, so the strategies, their cards, the library and the blend show what
// they would do if the next close came at these prices. The row carries `provisional`: the prints' session and time.
// The Monday rule's high and low rows get the print as that day's high, low and close, and the opens as its open. The
// row comes off before each poll's quotes are laid on and goes back with the newer prints (applyLiveAndNextClose).
// A print counts only from after the latest close: a pre-market print still in the feed after the close is not one.
function nyMinuteOf(d) {
  const part = Object.fromEntries(NY_CLOCK.formatToParts(d).map(p => [p.type, p.value]));
  return +part.hour * 60 + +part.minute;
}
const printAfterClose = (time, closeDate) => {
  const t = new Date(time), day = nyDateOf(t);
  return day > closeDate || (day === closeDate && nyMinuteOf(t) >= MARKET_CLOSE_NY_MIN);
};
// The next day the exchange trades after a date, by its holiday calendar (usMarketDay, js/strategy-library-code.js).
function nextMarketDay(dateStr) {
  if (typeof usMarketDay !== 'function') throw new Error('nextMarketDay needs usMarketDay (js/strategy-library-code.js): the exchange calendar is not loaded');
  const d = new Date(dateStr + 'T00:00:00Z');
  do d.setUTCDate(d.getUTCDate() + 1); while (!usMarketDay(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}
// Adds the row from `extended` (applyLiveQuotes'), if any print is from after the latest close. Returns it, or null.
function addProvisionalRow(dailyArr, highLowRows, extended, opens) {
  const last = dailyArr[dailyArr.length - 1];
  if (!extended || !last) return null;
  if (last.provisional) throw new Error('addProvisionalRow: the latest row is a provisional one already');
  const prints = Object.entries(extended.prints).filter(([, x]) => printAfterClose(x.time, last.date));
  if (!prints.length) return null;
  const time = prints.reduce((t, [, x]) => (Date.parse(x.time) > Date.parse(t) ? x.time : t), prints[0][1].time);
  const session = prints.find(([, x]) => x.time === time)[1].session;
  const row = { ...last, date: nextMarketDay(last.date), provisional: { session, time } };
  for (const [fund, x] of prints) row[fund] = x.price;
  dailyArr.push(row);
  for (const [fund, rows] of Object.entries(highLowRows || {})) if (row[fund] > 0) rows.push([row.date, row[fund], row[fund], row[fund]]);
  for (const byDate of Object.values(opens || {})) byDate.set(row.date, 1);
  return row;
}
// Takes the provisional row off, if the latest row is one: { row, highLow } to put back, else null.
function removeProvisionalRow(dailyArr, highLowRows, opens) {
  const last = dailyArr[dailyArr.length - 1];
  if (!last || !last.provisional) return null;
  dailyArr.pop();
  const highLow = {};
  for (const [fund, rows] of Object.entries(highLowRows || {})) if (rows.length && rows[rows.length - 1][0] === last.date) highLow[fund] = rows.pop();
  for (const byDate of Object.values(opens || {})) byDate.delete(last.date);
  return { row: last, highLow };
}
// The live quotes onto the rows (applyLiveQuotes), then outside the regular session the next close at the funds'
// prints. What applyLiveQuotes returns, with `provisional` (the row added, or null); null when no live price applied,
// with the rows as they were.
function applyLiveAndNextClose(dailyArr, highLowRows, live, opens) {
  const removed = removeProvisionalRow(dailyArr, highLowRows, opens);
  const applied = applyLiveQuotes(dailyArr, highLowRows, live, opens);
  if (!applied) {
    if (removed) {
      dailyArr.push(removed.row);
      for (const [fund, entry] of Object.entries(removed.highLow)) highLowRows[fund].push(entry);
      for (const byDate of Object.values(opens || {})) byDate.set(removed.row.date, 1);
    }
    return null;
  }
  applied.provisional = nyInSession() ? null : addProvisionalRow(dailyArr, highLowRows, applied.extended, opens);
  return applied;
}
// The session of the prints the latest row stands on ('pre', 'post', 'overnight') when it is a provisional one, else
// null. Reads the page's `daily`.
function provisionalSession() {
  const last = typeof daily !== 'undefined' && Array.isArray(daily) ? daily[daily.length - 1] : null;
  return last && last.provisional ? last.provisional.session : null;
}
// The prices a provisional row stands on, as words: "after-hours prices".
const SESSION_PRICES = { pre: 'pre-market prices', post: 'after-hours prices', overnight: 'overnight prices' };
// The latest close the files or the session made: the row before a provisional one, else the latest.
function latestRealRow() {
  return daily[daily.length - (provisionalSession() ? 2 : 1)];
}

// One colour per fund, wherever a fund's own series draws: the main chart's
// Buy & Hold line, a signal chart's line named after the fund ("TQQQ price",
// "SPY 430-day return"; js/signal-chart.js fundOfLine) on the site and in the
// desktop widget. TQQQ keeps the red its Buy & Hold line has always had; the
// rest were picked against the signal chart's level palette (js/signal-chart.js
// CUSTOM_MINI_COLORS) with js/utils.js colorSeparation, so a fund's line and
// the levels beside it stay apart as seen and in colour-blind views (OKLab ΔE
// 15 and 6, the dataviz validator's floors), as do the funds that share a
// panel in the library (SPY and QQQ). TQQQ beside SPY or GLD is a red/green
// pair, told apart by the end labels.
const FUND_COLORS = { tqqq: '#ff2d2e', qqq: '#0b6399', spy: '#00b929', qld: '#7c3aed', sso: '#c026d3', spxl: '#be185d', sqqq: '#7f1d1d', gld: '#a16207', soxl: '#e8890b', soxx: '#0ea5e9', soxs: '#1f2937', psq: '#0000a0', qid: '#5c0074', brkb: '#0c6442' };

// Daily highs and lows (data/<fund>-hl.tsv, written by scripts/update_data.py) of the
// funds the Turnaround Monday rule can read. A row also carries its bar's own
// close, and a high or low goes onto the price file's close of that day as a
// ratio to it, so a difference in dividend adjustment between the two files
// cannot move it. NaN on days without a real bar: TQQQ before 2010-02-11, QQQ
// before 1999-03-10, SPY before 1993-01-29.
const HIGH_LOW_FUNDS = ['tqqq', 'qqq', 'spy'];
let highLowDaily = null; // populated by init()
function parseHighLowFile(text) {
  return text.trim().split(/\r?\n/).slice(1).map(line => {
    const [dateStr, high, low, close] = line.split('\t');
    const [m, d, y] = dateStr.split(' ')[0].split('/');
    return [y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'), +high, +low, +close];
  });
}
async function loadHighLow(fund) { return parseHighLowFile(await fetchDataText(fund + '-hl.tsv')); }
// { tqqqHigh, tqqqLow, qqqHigh, qqqLow, spyHigh, spyLow }, aligned to dailyArr.
function buildHighLowDaily(dailyArr, rowsByFund) {
  const out = {};
  for (const f of HIGH_LOW_FUNDS) {
    const byDate = new Map(rowsByFund[f].map(r => [r[0], r]));
    const onClose = col => dailyArr.map(d => { const r = byDate.get(d.date); return r && r[3] > 0 && d[f] > 0 ? d[f] * r[col] / r[3] : NaN; });
    out[f + 'High'] = onClose(1);
    out[f + 'Low'] = onClose(2);
  }
  return out;
}

// Daily opening prices of every fund (data/opens.tsv, written by scripts/update_data.py): each cell is the open as a
// percent over or under the same day's close, so it goes onto the price file's close whatever the adjustment. Real bars
// only. { tqqq: Map(date -> open / close), ... }
function parseOpensFile(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/).map(line => line.split('\t'));
  const rows = lines.map(([day, ...cells]) => {
    const [m, d, y] = day.split('/');
    return { date: y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'), cells };
  });
  return Object.fromEntries(header.slice(1).map((fund, k) => [fund.toLowerCase(), new Map(rows.filter(r => r.cells[k]).map(r => [r.date, 1 + r.cells[k] / 100]))]));
}
let openDaily = null; // populated by init()
async function loadOpens() { return parseOpensFile(await fetchDataText('opens.tsv')); }
// The fund a leveraged or inverse fund follows, and how many times its day's move: for its opens before its launch.
const OPEN_FROM = { tqqq: ['qqq', 3], qld: ['qqq', 2], sqqq: ['qqq', -3], psq: ['qqq', -1], qid: ['qqq', -2], spxl: ['spy', 3], sso: ['spy', 2], soxl: ['soxx', 3], soxs: ['soxx', -3] };
// { tqqqOpen, qqqOpen, ... }, aligned to dailyArr. A day before a fund's first real bar takes the open of the fund it
// follows at its leverage, as the closes of those days are made; NaN where that fund has none either.
function buildOpenDaily(dailyArr, opens) {
  return Object.fromEntries(LIVE_FUNDS.map(fund => {
    const own = opens[fund] || new Map(), first = own.keys().next().value, [base, times] = OPEN_FROM[fund] || [];
    const follow = (d, i) => {
      const prev = dailyArr[i - 1], ratio = base && opens[base] ? opens[base].get(d.date) : undefined;
      // From the base's open to its close the base moves (1 - ratio) of its close, the fund `times` that share of the base's prior close.
      return ratio > 0 && prev && prev[base] > 0 && prev[fund] > 0 && d[fund] > 0 ? d[fund] + prev[fund] * times * (ratio - 1) * d[base] / prev[base] : NaN;
    };
    return [fund + 'Open', dailyArr.map((d, i) => {
      const ratio = own.get(d.date);
      if (ratio > 0 && d[fund] > 0) return d[fund] * ratio;
      return first === undefined || d.date < first ? follow(d, i) : NaN;
    })];
  }));
}

async function loadQQQDaily()  { return loadSeries('synthetic-qqq.tsv'); }
async function loadNFCIWeekly() { return loadSeries('nfci.tsv'); }
async function loadQLDDaily()  { return loadSeries('synthetic-qld.tsv'); }
async function loadTQQQDaily() { return loadSeries('synthetic-tqqq.tsv'); }
async function loadSPYDaily()  { return loadSeries('spy.tsv'); }
async function loadSSODaily()  { return loadSeries('synthetic-sso.tsv'); }
async function loadSPXLDaily() { return loadSeries('synthetic-spxl.tsv'); }
async function loadSQQQDaily() { return loadSeries('synthetic-sqqq.tsv'); }
async function loadGLDDaily()  { return loadSeries('synthetic-gld.tsv'); }
async function loadSOXLDaily() { return loadSeries('synthetic-soxl.tsv'); }
async function loadSOXXDaily() { return loadSeries('synthetic-soxx.tsv'); }
async function loadSOXSDaily() { return loadSeries('synthetic-soxs.tsv'); }
async function loadPSQDaily()  { return loadSeries('synthetic-psq.tsv'); }
async function loadQIDDaily()  { return loadSeries('synthetic-qid.tsv'); }
async function loadBRKBDaily() { return loadSeries('synthetic-brkb.tsv'); }

// Merge daily TSVs by date. The synthetic TSVs already contain synthesized
// pre-inception rows (baked by scripts/update_data.py), so this is a straight join —
// no synthesis here. monthlyData column layout:
//   [date, tqqq, qqq, spy, qld, sso, spxl, sqqq, gld, soxl, soxx, soxs, psq, qid, brkb]
//   (cols 0..14, the order of js/simulate.js COL_TO_DAILY_KEY).
function buildDaily(qqqDaily, tqqqDaily, spyDaily, qldDaily, ssoDaily, spxlDaily, sqqqDaily, gldDaily, soxlDaily, soxxDaily, soxsDaily, psqDaily, qidDaily, brkbDaily) {
  const tqqqMap = new Map(tqqqDaily.map(d => [d[0], d[1]]));
  const spyMap  = new Map(spyDaily.map(d => [d[0], d[1]]));
  const qldMap  = qldDaily  ? new Map(qldDaily.map(d  => [d[0], d[1]])) : null;
  const ssoMap  = ssoDaily  ? new Map(ssoDaily.map(d  => [d[0], d[1]])) : null;
  const spxlMap = spxlDaily ? new Map(spxlDaily.map(d => [d[0], d[1]])) : null;
  const sqqqMap = sqqqDaily ? new Map(sqqqDaily.map(d => [d[0], d[1]])) : null;
  const gldMap  = gldDaily  ? new Map(gldDaily.map(d  => [d[0], d[1]])) : null;
  const soxlMap = soxlDaily ? new Map(soxlDaily.map(d => [d[0], d[1]])) : null;
  const soxxMap = soxxDaily ? new Map(soxxDaily.map(d => [d[0], d[1]])) : null;
  const soxsMap = soxsDaily ? new Map(soxsDaily.map(d => [d[0], d[1]])) : null;
  const psqMap  = psqDaily  ? new Map(psqDaily.map(d  => [d[0], d[1]])) : null;
  const qidMap  = qidDaily  ? new Map(qidDaily.map(d  => [d[0], d[1]])) : null;
  const brkbMap = brkbDaily ? new Map(brkbDaily.map(d => [d[0], d[1]])) : null;
  const result = [];
  for (const [date, qqqPrice] of qqqDaily) {
    const tqqqPrice = tqqqMap.get(date);
    if (tqqqPrice != null) {
      result.push({
        date,
        qqq:  qqqPrice,
        tqqq: tqqqPrice,
        spy:  spyMap.get(date) || 0,
        qld:  qldMap  ? (qldMap.get(date)  || 0) : 0,
        sso:  ssoMap  ? (ssoMap.get(date)  || 0) : 0,
        spxl: spxlMap ? (spxlMap.get(date) || 0) : 0,
        sqqq: sqqqMap ? (sqqqMap.get(date) || 0) : 0,
        gld:  gldMap  ? (gldMap.get(date)  || 0) : 0,
        soxl: soxlMap ? (soxlMap.get(date) || 0) : 0,
        soxx: soxxMap ? (soxxMap.get(date) || 0) : 0,
        soxs: soxsMap ? (soxsMap.get(date) || 0) : 0,
        psq:  psqMap  ? (psqMap.get(date)  || 0) : 0,
        qid:  qidMap  ? (qidMap.get(date)  || 0) : 0,
        brkb: brkbMap ? (brkbMap.get(date) || 0) : 0,
      });
    }
  }
  // A fund with no close on a day gets the nearest one it has: the last known
  // close after a day it lags (the hourly refresh lands one file at a time;
  // a lagging GLD file drew it at -100% on 2026-11-04), and the first known
  // close before its history starts (no committed file needs that since
  // synthetic-soxl.tsv and synthetic-soxx.tsv reached 1953 on 2026-11-10;
  // data/README.md). So a 0 reaches an engine only for a fund with no data at
  // all, and a price before a fund's first row is flat, never 0.
  for (const key of ['spy', 'qld', 'sso', 'spxl', 'sqqq', 'gld', 'soxl', 'soxx', 'soxs', 'psq', 'qid', 'brkb']) {
    let last = 0;
    for (const row of result) { if (row[key] > 0) last = row[key]; else if (last > 0) row[key] = last; }
    const first = result.find(row => row[key] > 0);
    if (first) for (const row of result) { if (row[key] > 0) break; row[key] = first[key]; }
  }
  return result;
}

let daily; // populated by init()

// A dated signal series (the weekly NFCI, a daily rate or spread) aligned to
// the trading days. Each reading becomes usable `lagDays` calendar days after
// its date, then forward-fills until the next one — so a backtest never reads
// a number before the market could have known it. NaN before the first usable
// reading.
function buildLaggedDaily(dailyArr, rows, lagDays) {
  const avail = rows.map(([d, v]) => {
    const t = new Date(d + 'T00:00:00Z');
    t.setUTCDate(t.getUTCDate() + lagDays);
    return [t.toISOString().slice(0, 10), v];
  });
  const out = new Array(dailyArr.length);
  let j = 0, cur = NaN;
  for (let i = 0; i < dailyArr.length; i++) {
    while (j < avail.length && avail[j][0] <= dailyArr[i].date) { cur = avail[j][1]; j++; }
    out[i] = cur;
  }
  return out;
}
// Chicago Fed NFCI (weekly): each value usable 7 calendar days after its
// observation date (the Fed publishes the following Wednesday for the week
// ending Friday). NaN before the first usable release (1971).
let nfciDaily = null; // populated by init()
function buildNfciDaily(dailyArr, nfciRows) { return buildLaggedDaily(dailyArr, nfciRows, 7); }
// Two more signal series the strategies read (data.shortRate, data.baaSpread
// in js/saved-configs.js buildCustomData), each day's reading usable from the
// next calendar day, since each is published the next morning: at a close a
// strategy sees the prior day's. The short rate (data/short-rates.tsv): the
// Fed Funds effective rate daily from 1954, the 3-month bill before it, back
// to 1934, percent a year. The Baa spread (data/baa-spread.tsv): Moody's Baa
// corporate yield less the 10-year Treasury, percentage points, daily from
// 1986. Both written by scripts/update_data.py.
let shortRateDaily = null, baaSpreadDaily = null; // populated by init()
async function loadShortRates() { return loadSeries('short-rates.tsv'); }
async function loadBaaSpread() { return loadSeries('baa-spread.tsv'); }
function buildShortRateDaily(dailyArr, rows) { return buildLaggedDaily(dailyArr, rows, 1); }
function buildBaaSpreadDaily(dailyArr, rows) { return buildLaggedDaily(dailyArr, rows, 1); }

// === Derive quarterly and monthly from daily ===
function lastOfPeriod(daily, periodFn) {
  const groups = {};
  daily.forEach(d => {
    const key = periodFn(d.date);
    groups[key] = d; // last one wins
  });
  return Object.values(groups);
}

function getQuarter(dateStr) {
  const m = parseInt(dateStr.substring(5, 7));
  const q = m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
  return dateStr.substring(0, 4) + '-' + q;
}

function getMonth(dateStr) {
  return dateStr.substring(0, 7);
}

// Each quarter's or month's last daily row as [date, tqqq, qqq, spy, qld, sso,
// spxl, sqqq, gld, soxl, soxx, soxs, psq, qid, brkb]: the page's quarterlyData and monthlyData (js/init.js), and the
// same rows the code version of the SMA strategy rebuilds in its sandbox
// (js/strategy-library-code.js smaStrategyCode).
function periodRows(daily, periodFn) {
  return lastOfPeriod(daily, periodFn).map(d => [d.date, d.tqqq, d.qqq, d.spy, d.qld, d.sso, d.spxl, d.sqqq, d.gld, d.soxl, d.soxx, d.soxs, d.psq, d.qid, d.brkb]);
}

function getYear(dateStr) {
  return dateStr.substring(0, 4);
}

// ISO week key for a YYYY-MM-DD date string. Used to bucket daily entries
// into trading-week groups so weekly rebalancing has stable period boundaries.
function getWeek(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  // Adjust to nearest Thursday (ISO week algorithm) then read year+week.
  const day = (d.getUTCDay() + 6) % 7;          // Mon=0 ... Sun=6
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const diff = (d - firstThursday) / 86400000;
  const week = 1 + Math.round((diff - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

// The rebalance periods by the names the 9sig period setting uses.
const PERIOD_KEY_BY_NAME = { weekly: getWeek, monthly: getMonth, quarterly: getQuarter, yearly: getYear };
// The weekday after a date: the next trading day as far as the calendar can
// tell, for the day past the data's end.
function nextWeekday(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}
// Whether the data's latest day closes its period (a PERIOD_KEY_BY_NAME
// function) by the calendar. The engines take the latest day as its period's
// end either way; when it is not, a trade there is the one the rule would
// make if the period ended today. A period whose last weekday is a holiday
// is closed a day late, once the next row exists.
function closesPeriod(dateStr, periodFn) { return periodFn(nextWeekday(dateStr)) !== periodFn(dateStr); }

// Period-name → trading days per period. Used both for envelope-shift sizing
// (how many "rebalance-day-of-period" variants to render) and for the simulate
// loop's per-period growth-rate scaling.
const PERIOD_DAYS = { weekly: 5, monthly: 21, quarterly: 63, yearly: 252 };

let quarterlyData, monthlyData; // populated by init()
// Built on demand by precomputePeriodSeries() — same shape as quarterlyData
// (one row per period, last trading-day price in that period).
let weeklyData = null, yearlyData = null;
let periodDataByName = null;     // { weekly, monthly, quarterly, yearly }
let monthsInPeriodByName = null; // { period: [ [monthly indices], ... ] }
let dailyDateToIdx; // populated by init()
// monthlyByQuarter[qi] = indices into monthlyData whose date falls in
// (quarterlyData[qi-1].date, quarterlyData[qi].date]. Replaces simulate()'s
// hot per-quarter scan of all of monthlyData with an O(1) lookup of the 2-3
// monthly entries that actually matter for that quarter. Computed once after
// data load. Only used when simulate runs against the default quarterlyData;
// envelope-shifted runs fall back to the linear scan.
let monthlyByQuarter = null;

// Build periodData (one entry per period, last trading day in that period)
// for the named period. Mirrors the existing monthlyData / quarterlyData
// shape — same columns, same date format. Called once after `daily` loads.
function buildPeriodData(periodFn) {
  return lastOfPeriod(daily, periodFn).map(d => [d.date, d.tqqq, d.qqq, d.spy, d.qld, d.sso, d.spxl, d.sqqq, d.gld, d.soxl, d.soxx, d.soxs, d.psq, d.qid, d.brkb]);
}

// Build the months-in-period index for the given periodData. monthsInPeriod[i]
// is the list of monthlyData indices whose date falls in
// (periodData[i-1].date, periodData[i].date]. Same semantics as the existing
// monthlyByQuarter cache — drives the contribution loop in simulate().
function buildMonthsInPeriod(periodData) {
  if (!periodData || !monthlyData) return null;
  const out = new Array(periodData.length);
  out[0] = [];
  let mIdx = 0;
  while (mIdx < monthlyData.length && monthlyData[mIdx][0] <= periodData[0][0]) mIdx++;
  for (let pi = 1; pi < periodData.length; pi++) {
    const cur = periodData[pi][0];
    const list = [];
    while (mIdx < monthlyData.length && monthlyData[mIdx][0] <= cur) {
      list.push(mIdx);
      mIdx++;
    }
    out[pi] = list;
  }
  return out;
}

function precomputePeriodSeries() {
  if (!daily || !monthlyData) return;
  weeklyData    = buildPeriodData(getWeek);
  yearlyData    = buildPeriodData(getYear);
  periodDataByName = {
    weekly:    weeklyData,
    monthly:   monthlyData,
    quarterly: quarterlyData,
    yearly:    yearlyData,
  };
  monthsInPeriodByName = {
    weekly:    buildMonthsInPeriod(weeklyData),
    monthly:   buildMonthsInPeriod(monthlyData),
    quarterly: null, // set after precomputeMonthlyByQuarter
    yearly:    buildMonthsInPeriod(yearlyData),
  };
}

function precomputeMonthlyByQuarter() {
  if (!quarterlyData || !monthlyData) { monthlyByQuarter = null; return; }
  const out = new Array(quarterlyData.length);
  out[0] = [];
  let mIdx = 0;
  // Skip months at-or-before the first quarter (they don't belong to any window).
  while (mIdx < monthlyData.length && monthlyData[mIdx][0] <= quarterlyData[0][0]) mIdx++;
  for (let qi = 1; qi < quarterlyData.length; qi++) {
    const curDate = quarterlyData[qi][0];
    const list = [];
    while (mIdx < monthlyData.length && monthlyData[mIdx][0] <= curDate) {
      list.push(mIdx);
      mIdx++;
    }
    out[qi] = list;
  }
  monthlyByQuarter = out;
  if (monthsInPeriodByName) monthsInPeriodByName.quarterly = out;
}
// Build a custom qData array for the select-9sig-rebalance-point-% feature.
// The run STARTS at the canonical entry date with the same $10K allocation
// (anchoring the chart visually), then rebalances every `period_days`
// trading days starting at `entry + dayOffset` — dayOffset comes from the
// user's chosen % through the period, so this is "rebalance N% into each
// period instead of exactly at the boundary." dayOffset=period_days
// collapses to the canonical schedule.
//
// Date-anchored rather than shifting every row's date/price back by N days:
// for periods longer than ~1 quarter, a date shift moves the entry
// backwards, so the sim would run for a window before the chart's first
// label and the line would show up far above $10K at the chart's leftmost x.
function buildEnvelopeQData(period, dayOffset, entryDate, exitDate) {
  if (!daily || !dailyDateToIdx) return [];
  const entryDailyIdx = dailyDateToIdx.get(entryDate);
  if (entryDailyIdx == null) return [];
  const periodDays = PERIOD_DAYS[period] || 63;
  const entryD = daily[entryDailyIdx];
  const rowFor = (d) => [d.date, d.tqqq, d.qqq, d.spy, d.qld, d.sso, d.spxl, d.sqqq, d.gld, d.soxl, d.soxx, d.soxs, d.psq, d.qid, d.brkb];
  const result = [rowFor(entryD)];
  let dailyIdx = entryDailyIdx + Math.max(1, dayOffset);
  while (dailyIdx < daily.length) {
    const d = daily[dailyIdx];
    if (exitDate && d.date > exitDate) break;
    result.push(rowFor(d));
    dailyIdx += periodDays;
  }
  return result;
}

// Day-precision entry/exit override qData (calendar picker). Unlike
// buildEnvelopeQData above (which walks in fixed periodDays increments, built
// for the rebalance-point-% sensitivity feature), this keeps every
// IN-BETWEEN rebalance pinned to its real period-end date — only the two
// boundary rows shift off the period grid, to the exact day picked. Row
// shape matches buildEnvelopeQData / quarterlyData: [date, tqqq, qqq, spy,
// qld, sso, spxl].
function buildExactRangeQData(period, entryDate, exitDate) {
  if (!daily || !dailyDateToIdx) return [];
  const eIdx = dailyDateToIdx.get(entryDate);
  const xIdx = dailyDateToIdx.get(exitDate);
  if (eIdx == null || xIdx == null || eIdx >= xIdx) return [];
  const src = (periodDataByName && periodDataByName[period]) || quarterlyData;
  const rowFor = (d) => [d.date, d.tqqq, d.qqq, d.spy, d.qld, d.sso, d.spxl, d.sqqq, d.gld, d.soxl, d.soxx, d.soxs, d.psq, d.qid, d.brkb];
  const result = [rowFor(daily[eIdx])];
  for (const p of src) { if (p[0] > entryDate && p[0] < exitDate) result.push(p); }
  result.push(rowFor(daily[xIdx]));
  return result;
}

// === Simple Moving Average precomputation ===
// Used by the SMA timing strategy: at each rebalance check, compare the
// signal asset's close to its N-day SMA on the same day. If above → hold
// TQQQ; if below → move to cash (cash bucket accrues the configured rate).
//
// We precompute the full daily SMA series for every (asset, window) pair
// the UI exposes, then sample at each monthly-data entry so the strategy
// loop is an O(months) walk with no per-step recomputation. The heatmap
// runs many simulations so this matters.
// Every moving-average window offered in the SMA dropdown (10…300 by 10). Each
// window's SMA series is precomputed per asset below, so this MUST stay in sync
// with the #select-sma-window options in index.html — a window that's offered
// but not precomputed here silently backtests to $0.
const SMA_WINDOWS = Array.from({ length: 30 }, (_, i) => (i + 1) * 10);
const SMA_ASSETS  = ['qqq', 'spy'];
// RSI periods the UI exposes: every day from 2 (very twitchy) to 30 (very
// smooth). Precomputed for each so the preview bars can sweep the whole range.
const RSI_WINDOWS = Array.from({ length: 29 }, (_, i) => i + 2); // 2,3,…,30
// Monthly-resolution signals (default rebalance grain) and daily-resolution
// signals (used when the SMA strategy checks daily). Keyed 'asset_window'.
let smaAtMonthlyByKey = null;   // { 'qqq_200': [sma per monthlyData entry, or null] }
let smaAtDailyByKey   = null;   // { 'qqq_200': [sma per daily entry, or null] }
let rsiAtMonthlyByKey = null;   // { 'qqq_10':  [rsi per monthlyData entry, or null] }
let rsiAtDailyByKey   = null;   // { 'qqq_10':  [rsi per daily entry, or null] }
// `daily` in the same row shape as monthlyData ([date, tqqq, qqq, spy, qld,
// sso, spxl]) so the SMA loop can step over days when checking daily.
let dailyRows = null;

// The average of each row's last `window` values, null until a full window of positive ones.
// The sum is taken afresh from the window's own values every `window` rows and slid in between. Carried
// on from the series' first row it kept the rounding of prices that were once many orders larger: an
// inverse fund's reconstructed history falls from about 1e27 (SOXS in 1953) or 1e15 (SQQQ) to 1e2,
// and its 200-day average came out trillions away (SOXS) or 18% off (SQQQ, 2026).
function rollingSMA(values, window) {
  const out = new Array(values.length);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if ((i + 1) % window === 0) {
      sum = 0; count = 0;
      for (let k = i - window + 1; k <= i; k++) if (values[k] > 0) { sum += values[k]; count++; }
    } else {
      const v = values[i];
      if (v > 0) { sum += v; count++; }
      if (i >= window) {
        const drop = values[i - window];
        if (drop > 0) { sum -= drop; count--; }
      }
    }
    out[i] = count === window ? sum / window : null;
  }
  return out;
}

// Wilder-smoothed average gain and loss per daily index, null until enough
// history accumulates: what rollingRSI reads its RSI from, and where the
// signal chart's RSI level lines start (js/strategy-library-code.js's
// rsiLevel takes yesterday's pair).
function wilderAverages(values, window) {
  const ag = new Array(values.length).fill(null), al = new Array(values.length).fill(null);
  if (values.length < window + 1) return { ag, al };
  let gainSum = 0, lossSum = 0;
  for (let i = 1; i <= window; i++) {
    const d = values[i] - values[i-1];
    if (d > 0) gainSum += d; else lossSum -= d;
  }
  let avgGain = gainSum / window;
  let avgLoss = lossSum / window;
  ag[window] = avgGain; al[window] = avgLoss;
  for (let i = window + 1; i < values.length; i++) {
    const d = values[i] - values[i-1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    // Wilder's smoothing: prior average × (window-1) + new value, all over window.
    avgGain = (avgGain * (window - 1) + g) / window;
    avgLoss = (avgLoss * (window - 1) + l) / window;
    ag[i] = avgGain; al[i] = avgLoss;
  }
  return { ag, al };
}
// Wilder-smoothed RSI. Returns array of RSI values per daily index, null
// until enough history accumulates. Default window 10 trading days — matches
// the "TFTLT" Reddit strategy's overheat threshold convention.
function rollingRSI(values, window) {
  const { ag, al } = wilderAverages(values, window);
  return ag.map((g, i) => g == null ? null : al[i] === 0 ? 100 : 100 - (100 / (1 + g / al[i])));
}

// Build a pair of LAZY, memoizing lookup objects (daily + monthly) for one
// indicator. Nothing is computed up front — the first time a caller reads an
// `asset_window` key (e.g. smaAtDailyByKey['qqq_200']), that asset's series is
// computed once via computeFn(dailyValues, window), cached, and returned; the
// monthly variant additionally samples it onto month-end positions. This means
// offering 30 SMA windows × 2 assets costs nothing until a window is actually
// used, and opening a preview that sweeps every window pays only for the ones
// it reads. Call sites are unchanged: they still index these like plain maps.
function makeLazyIndicator(seriesByAsset, toMonthly, computeFn) {
  const dailyBase = {};   // key -> computed daily series (shared by both proxies)
  const computeDaily = (key) => {
    if (key in dailyBase) return dailyBase[key];
    const us = String(key).lastIndexOf('_');
    if (us <= 0) return (dailyBase[key] = undefined);
    const asset = key.slice(0, us);
    const w = +key.slice(us + 1);
    if (!(w > 0) || !seriesByAsset[asset]) return (dailyBase[key] = undefined);
    return (dailyBase[key] = computeFn(seriesByAsset[asset], w));
  };
  const lazyGet = (cache, key, monthly) => {
    if (typeof key !== 'string' || key.indexOf('_') < 0) return cache[key];
    if (key in cache) return cache[key];
    const d = computeDaily(key);
    return (cache[key] = d === undefined ? undefined : (monthly ? toMonthly(d) : d));
  };
  return {
    daily:   new Proxy({}, { get: (t, k) => lazyGet(t, k, false) }),
    monthly: new Proxy({}, { get: (t, k) => lazyGet(t, k, true)  }),
  };
}

function precomputeSMASeries() {
  smaAtMonthlyByKey = null; smaAtDailyByKey = null;
  rsiAtMonthlyByKey = null; rsiAtDailyByKey = null;
  dailyRows = null;
  if (!daily || !monthlyData || !dailyDateToIdx) return;
  // Sample a full daily series onto monthlyData positions.
  const toMonthly = (dailyArr) => monthlyData.map(([date]) => {
    const idx = dailyDateToIdx.get(date);
    return idx != null ? dailyArr[idx] : null;
  });
  // All six tradeable series get a lazy SMA/RSI source, so the SMA signal (QQQ/
  // SPY) AND the bubble-insurance gauge (any ticker the user picks) can be
  // measured against their own moving average. Nothing is computed until read.
  const seriesByAsset = {
    qqq:  daily.map(d => d.qqq),  spy:  daily.map(d => d.spy),
    tqqq: daily.map(d => d.tqqq), qld:  daily.map(d => d.qld),
    sso:  daily.map(d => d.sso),  spxl: daily.map(d => d.spxl),
    sqqq: daily.map(d => d.sqqq), gld:  daily.map(d => d.gld),
    soxl: daily.map(d => d.soxl), soxx: daily.map(d => d.soxx),
    soxs: daily.map(d => d.soxs),
    psq:  daily.map(d => d.psq),  qid:  daily.map(d => d.qid),
    brkb: daily.map(d => d.brkb),
  };

  const sma = makeLazyIndicator(seriesByAsset, toMonthly, rollingSMA);
  smaAtDailyByKey = sma.daily; smaAtMonthlyByKey = sma.monthly;
  const rsi = makeLazyIndicator(seriesByAsset, toMonthly, rollingRSI);
  rsiAtDailyByKey = rsi.daily; rsiAtMonthlyByKey = rsi.monthly;

  dailyRows = daily.map(d => [d.date, d.tqqq, d.qqq, d.spy, d.qld, d.sso, d.spxl, d.sqqq, d.gld, d.soxl, d.soxx, d.soxs, d.psq, d.qid, d.brkb]);
}
