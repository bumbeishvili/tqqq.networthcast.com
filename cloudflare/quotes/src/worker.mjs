// Live-price proxy for tqqq.networthcast.com, a Cloudflare Worker.
//
// The site's history lives in git (data/*.tsv, refreshed by the GitHub Action);
// this worker serves what git should not: the latest price of each fund and
// today's intraday bars, read from Yahoo's chart endpoint, which sends no CORS
// header and so cannot be called from the page itself.
//
//   GET /quotes                      every fund in SYMBOLS; outside the regular session a quote
//                                    also carries `extended`, the latest pre-market or after-hours print
//   GET /quotes?symbols=TQQQ,SOXL    a subset
//   GET /bars/TQQQ?range=1d&interval=1m             intraday bars as JSON (ranges and intervals in BAR_RANGES)
//   GET /bars/TQQQ?range=1d&interval=1m&format=tsv  the same bars in the layout of data/intraday/tqqq-today-1m.tsv
//                                                   (bar open time in New York, regular session only), for the intraday page
//   GET /bars/TQQQ?range=1d&interval=1m&format=tsv&hours=all
//                                    the latest trading day's 23 hours instead: from 21:00 the evening before, when the
//                                    overnight session opens, to 20:00, when after hours ends, each row with its Session
//   Bars come from Alpaca's IEX feed when the keys are present (X-Source: alpaca), else Yahoo. The 23 hours come
//   from Alpaca's consolidated (SIP) feed, which the free plan serves up to 15 minutes back, and the IEX feed after
//   that, which trades from 08:00 to 17:00 only: outside those hours the last 15 minutes are missing.
//
// Who may call it: pages on https://tqqq.networthcast.com and pages served from
// localhost or 127.0.0.1 on any port (Live Server, the test server, the desktop
// widget's local copy). Every other Origin, and a request without one, gets 403
// and no CORS header. The Origin header is set by browsers and can be typed by
// a script, so this keeps other sites' pages out; it is not authentication. What
// bounds the upstream load is the cache: one Yahoo call per symbol per minute per
// edge location, whatever the number of visitors, plus the symbol allowlist.
//
// Caching: a Map in the isolate (always) and the Cache API (where the platform
// offers it; on a workers.dev hostname it may not store). Both hold the answer for
// QUOTE_TTL / BARS_TTL seconds; the browser may reuse a response for BROWSER_TTL.

const ORIGINS = [/^https:\/\/tqqq\.networthcast\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const SYMBOLS = ['TQQQ', 'QQQ', 'SPY', 'QLD', 'SSO', 'SPXL', 'SQQQ', 'GLD', 'SOXL', 'SOXX', 'SOXS', 'PSQ', 'QID', 'BRKB'];
// Where a feed's symbol is not the site's name: Berkshire's Class B share is BRKB here (the site's key, with no
// dot), BRK-B at Yahoo, BRK.B at Alpaca and at Nasdaq, where it is a stock (assetclass=stocks; the funds are etf).
// The answer keeps the site's name.
const FEED_SYMBOLS = { BRKB: { yahoo: 'BRK-B', alpaca: 'BRK.B', nasdaq: 'BRK.B', nasdaqClass: 'stocks' } };
const feedSymbol = (symbol, feed) => (FEED_SYMBOLS[symbol] && FEED_SYMBOLS[symbol][feed]) || symbol;
const nasdaqClass = (symbol) => (FEED_SYMBOLS[symbol] && FEED_SYMBOLS[symbol].nasdaqClass) || 'etf';
const BAR_RANGES = { '1d': ['1m', '5m'], '5d': ['5m'] };
const QUOTE_TTL = 60, BARS_TTL = 60, BROWSER_TTL = 20;
const UPSTREAM = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const USER_AGENT = 'Mozilla/5.0 (compatible; tqqq.networthcast.com quotes proxy)';
// Yahoo's whole US feed froze for over an hour on 2026-11-05 (every symbol's last
// trade stuck at 12:10:50 ET while the market traded on). When a quote's trade time
// is more than STALE_MS old during New York session hours, Nasdaq's public quote
// feed is asked instead, and its price and time are used when it says the market
// is open and its print is newer. Yahoo's prior close stays, since the overlay's
// guard compares it with the files, and the answer says which source the price is from.
// With Alpaca keys present (below), Alpaca's trade is the price in session and this is the fallback.
const STALE_MS = 3 * 60 * 1000, NASDAQ = 'https://api.nasdaq.com/api/quote/', NASDAQ_TIMEOUT_MS = 4000;
// Alpaca's IEX feed is the live price during session hours: one call for every
// symbol, official and real-time on the free plan (IEX's own trades, which for
// these funds print many times a second). The keys are worker secrets
// (ALPACA_API_KEY, ALPACA_API_SECRET, uploaded by the deploy workflow from the
// repository's secrets); without them the Yahoo and Nasdaq path runs as before.
const ALPACA = 'https://data.alpaca.markets/v2/stocks/trades/latest', ALPACA_BARS = 'https://data.alpaca.markets/v2/stocks/', ALPACA_TIMEOUT_MS = 4000;
const ALPACA_TIMEFRAME = { '1m': '1Min', '5m': '5Min' }, ALPACA_LOOKBACK_DAYS = { '1d': 6, '5d': 10 };   // enough calendar days to hold the sessions asked for
// Alpaca's market calendar, on its trading API with the same keys: the days the market trades and their open and
// close (13:00 on an early close). Without the keys, or when it fails, every weekday counts, 09:30 to 16:00.
const ALPACA_CALENDAR = 'https://api.alpaca.markets/v2/calendar', CALENDAR_SPAN_DAYS = 14, CALENDAR_TTL_MS = 6 * 3600 * 1000;
const NASDAQ_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const NY_PARTS = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const JSON_TYPE = 'application/json', TSV_TYPE = 'text/tab-separated-values; charset=utf-8';
// The TSV layout's session window, bar open times in New York (scripts/update_intraday_today.py).
const SESSION_OPEN_MIN = 9 * 60 + 30, SESSION_LAST_BAR_MIN = 15 * 60 + 59;
const NEW_YORK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const memory = new Map();   // key -> { until, text, type, source }

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin');
    if (!ORIGINS.some(re => re.test(origin || ''))) return reply(403, { error: 'this proxy answers pages on tqqq.networthcast.com and localhost only' });
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return reply(405, { error: 'GET only' }, cors);
    const url = new URL(request.url);
    let route;
    if (url.pathname === '/quotes') route = quotesRoute(url);
    else if (url.pathname.startsWith('/bars/')) route = barsRoute(url);
    else return reply(404, { error: 'no such route; use /quotes or /bars/SYMBOL' }, cors);
    if (route.error) return reply(400, { error: route.error }, cors);

    const key = url.origin + route.key;
    const cached = await fromCache(key);
    if (cached) return respond(cached.text, cached.type, cors, 'HIT', 200, cached.source);
    const { ok, text, type, source } = await route.build(env);
    if (ok) await toCache(key, text, type, route.ttl, ctx, source);
    return respond(text, type, cors, 'MISS', ok ? 200 : 502, source);
  },
};

function quotesRoute(url) {
  const want = url.searchParams.get('symbols');
  const symbols = want ? want.split(',').map(s => s.trim().toUpperCase()).filter(Boolean) : SYMBOLS;
  const unknown = symbols.filter(s => !SYMBOLS.includes(s));
  if (unknown.length) return { error: 'unknown symbol ' + unknown.join(', ') + '; allowed: ' + SYMBOLS.join(', ') };
  const list = [...new Set(symbols)].sort();
  return {
    key: '/quotes?symbols=' + list.join(','),
    ttl: QUOTE_TTL,
    build: async (env) => {
      const calendar = await marketCalendar(env), inSession = sessionNow(new Date(), calendar), quotes = {}, errors = {};
      const trades = inSession ? await alpacaTrades(list, env) : {};
      const sip = !inSession && overnightNow(new Date(), calendar) ? await sipOvernightPrints(list, env, new Date()) : {};
      await Promise.all(list.map(async symbol => {
        try {
          const q = quoteOf(await chart(symbol, '1d', '1d'));
          const quote = trades[symbol] ? withTrade(q, trades[symbol], 'alpaca')
            : inSession && q.time && Date.now() - Date.parse(q.time) > STALE_MS ? await freshen(symbol, q) : q;
          const extended = inSession ? null : await extendedOf(symbol, q, new Date(), calendar, sip[symbol]);
          quotes[symbol] = extended ? { ...quote, extended } : quote;
        }
        catch (e) { errors[symbol] = String(e.message || e); }
      }));
      const ok = Object.keys(errors).length === 0;
      return { ok, type: JSON_TYPE, text: JSON.stringify({ fetchedAt: new Date().toISOString(), calendar: calendar ? 'alpaca' : 'weekdays', quotes, ...(ok ? {} : { errors }) }) };
    },
  };
}

function barsRoute(url) {
  const symbol = decodeURIComponent(url.pathname.slice('/bars/'.length)).toUpperCase();
  if (!SYMBOLS.includes(symbol)) return { error: 'unknown symbol ' + symbol + '; allowed: ' + SYMBOLS.join(', ') };
  const range = url.searchParams.get('range') || '1d', interval = url.searchParams.get('interval') || '1m', format = url.searchParams.get('format') || 'json';
  const hours = url.searchParams.get('hours') || 'regular';
  if (!BAR_RANGES[range] || !BAR_RANGES[range].includes(interval)) return { error: 'range/interval must be one of ' + Object.entries(BAR_RANGES).map(([r, is]) => r + ' with ' + is.join(' or ')).join('; ') };
  if (format !== 'json' && format !== 'tsv') return { error: 'format must be json or tsv' };
  if (hours !== 'regular' && hours !== 'all') return { error: 'hours must be regular or all' };
  if (hours === 'all' && range !== '1d') return { error: 'hours=all goes with range=1d' };
  if (hours === 'all') return windowBarsRoute(symbol, interval, format);
  return {
    key: '/bars/' + symbol + '?range=' + range + '&interval=' + interval + '&format=' + format,
    ttl: BARS_TTL,
    build: async (env) => {
      // Alpaca's bars first (the keys present), Yahoo's otherwise or on any Alpaca failure.
      let bars = await alpacaBars(symbol, range, interval, env), source = 'alpaca';
      if (!bars) {
        source = 'yahoo';
        let result;
        try { result = await chart(symbol, range, interval); }
        catch (e) { return { ok: false, type: JSON_TYPE, text: JSON.stringify({ fetchedAt: new Date().toISOString(), symbol, error: String(e.message || e) }) }; }
        bars = yahooBars(result);
      }
      if (format === 'tsv') {
        const inSession = b => { const ny = newYork(b.t), minute = ny.hour * 60 + ny.minute; return minute >= SESSION_OPEN_MIN && minute <= SESSION_LAST_BAR_MIN; };
        return { ok: true, type: TSV_TYPE, text: barsTsv(bars.filter(inSession), false), source };
      }
      return { ok: true, type: JSON_TYPE, source, text: JSON.stringify({ fetchedAt: new Date().toISOString(), symbol, range, interval, timezone: 'America/New_York', source,
        bars: bars.map(b => ({ t: new Date(b.t * 1000).toISOString(), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })) }) };
    },
  };
}

// The pipeline's TSV layout: one row per minute, bar open time in New York. Yahoo's last bar is stamped with the
// latest trade's second and can share a minute with the bar in progress; it then updates that row (close, high,
// low) instead of adding one. withSession adds a Session column from each bar's `session`.
function barsTsv(bars, withSession) {
  const byMinute = new Map();
  for (const b of bars) {
    const t = b.t - b.t % 60, row = byMinute.get(t);
    if (!row) byMinute.set(t, { stamp: newYork(t).stamp, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, session: b.session });
    else { row.h = Math.max(row.h, b.h); row.l = Math.min(row.l, b.l); row.c = b.c; row.v = Math.max(row.v, b.v); }
  }
  const rows = ['Date\tOpen\tHigh\tLow\tClose\tVolume' + (withSession ? '\tSession' : '')];
  for (const r of byMinute.values()) rows.push(r.stamp + '\t' + [r.o, r.h, r.l, r.c].map(v => v.toFixed(4)).join('\t') + '\t' + Math.round(r.v) + (withSession ? '\t' + r.session : ''));
  return rows.join('\n') + '\n';
}

// The 23-hour day (the user, 7 December 2026: "from today, trade hours became 23h"): the trading day's bars from
// 21:00 on the evening before, when the overnight session opens, to 20:00, when after hours ends; the hour between
// is a break with no trading. Alpaca's SIP feed holds every session's trades, overnight included (bars every
// 5 minutes from 21:00 Sunday 6 December 2026, none from 20:00 to 21:00); the free plan serves it up to 15 minutes
// back, and the IEX feed, live, fills in after that. Yahoo's chart (pre-market to after hours, no overnight) when
// both Alpaca calls fail.
const WINDOW_FROM = 21 * 60;   // New York minute, on the evening before the trading day
// The trading day whose window holds `now`: the next one from 21:00 on the evening before it, else the latest one up
// to today (all day on a weekend or a holiday, and between 20:00 and 21:00).
function windowDay(now, calendar) {
  const { day, minute } = nyClock(now);
  if (minute >= WINDOW_FROM && marketDay(calendar, day + 1)) return day + 1;
  let back = day;
  while (!marketDay(calendar, back)) back--;
  return back;
}
// A bar's session in the window of the trading day `day`, by its New York clock and that day's hours; null outside
// the window.
function windowSession(epochSeconds, day, calendar) {
  const c = nyClock(new Date(epochSeconds * 1000)), hours = marketDay(calendar, day) || { open: REGULAR_FROM, close: POST_FROM };
  if (c.day === day - 1) return c.minute >= WINDOW_FROM ? 'overnight' : null;
  if (c.day !== day || c.minute >= OVERNIGHT_FROM) return null;
  return c.minute < PRE_FROM ? 'overnight' : c.minute < hours.open ? 'pre' : c.minute < hours.close ? 'regular' : 'post';
}
function windowBarsRoute(symbol, interval, format) {
  return {
    key: '/bars/' + symbol + '?range=1d&interval=' + interval + '&format=' + format + '&hours=all',
    ttl: BARS_TTL,
    build: async (env) => {
      const calendar = await marketCalendar(env), day = windowDay(new Date(), calendar);
      const [sip, iex] = await Promise.all(['sip', 'iex'].map(feed => alpacaWindowBars(symbol, interval, env, day, feed)));
      let bars, source = 'alpaca';
      if (sip || iex) {
        // IEX only after the last SIP bar: the SIP bar is the whole market's minute, the IEX one a single venue's.
        const lastSip = sip && sip.length ? sip[sip.length - 1].t : -Infinity;
        bars = (sip || []).concat((iex || []).filter(b => b.t > lastSip));
      } else {
        source = 'yahoo';
        let result;
        try { result = await chart(symbol, '1d', interval, true); }
        catch (e) { return { ok: false, type: JSON_TYPE, text: JSON.stringify({ fetchedAt: new Date().toISOString(), symbol, error: String(e.message || e) }) }; }
        bars = yahooBars(result);
      }
      bars = bars.map(b => ({ ...b, session: windowSession(b.t, day, calendar) })).filter(b => b.session);
      if (format === 'tsv') return { ok: true, type: TSV_TYPE, text: barsTsv(bars, true), source };
      return { ok: true, type: JSON_TYPE, source, text: JSON.stringify({ fetchedAt: new Date().toISOString(), symbol, range: '1d', interval, hours: 'all', day: isoDay(day), timezone: 'America/New_York', source,
        bars: bars.map(b => ({ t: new Date(b.t * 1000).toISOString(), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, session: b.session })) }) };
    },
  };
}

// A bar's open time in New York: "M/D/YYYY HH:MM:SS" as the committed intraday files write it, plus the hour and minute for the session filter.
function newYork(epochSeconds) {
  const p = {};
  for (const { type, value } of NEW_YORK.formatToParts(new Date(epochSeconds * 1000))) p[type] = value;
  const hour = +p.hour % 24;   // some engines print midnight as 24
  return { hour, minute: +p.minute, stamp: p.month + '/' + p.day + '/' + p.year + ' ' + String(hour).padStart(2, '0') + ':' + p.minute + ':' + p.second };
}

// One chart call to Yahoo. The chart endpoint needs no cookie or crumb (the quote endpoint does).
// prePost: the pre-market and after-hours bars too (the regular session only otherwise).
async function chart(symbol, range, interval, prePost = false) {
  const res = await fetch(UPSTREAM + encodeURIComponent(feedSymbol(symbol, 'yahoo')) + '?range=' + range + '&interval=' + interval + '&includePrePost=' + prePost + '&events=splits',
    { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } });
  if (!res.ok) throw new Error('upstream HTTP ' + res.status);
  const data = await res.json();
  const result = data && data.chart && data.chart.result && data.chart.result[0];
  if (!result) throw new Error((data && data.chart && data.chart.error && data.chart.error.description) || 'upstream returned no result');
  return result;
}
// A chart answer's bars as [{ t (epoch seconds, the bar's start), o, h, l, c, v }], a bar with no close left out and
// a missing open, high or low taken as its close.
function yahooBars(result) {
  const q = result.indicators.quote[0], ts = result.timestamp || [], bars = [];
  for (let i = 0; i < ts.length; i++) if (q.close[i] != null) bars.push({ t: ts[i], o: q.open[i] == null ? q.close[i] : q.open[i], h: q.high[i] == null ? q.close[i] : q.high[i], l: q.low[i] == null ? q.close[i] : q.low[i], c: q.close[i], v: q.volume[i] || 0 });
  return bars;
}

// The latest price and the prior close as Yahoo adjusts them today. A page that
// overlays `price` on the committed history should first check that `prevClose`
// agrees with its own last close: when they differ by more than a few percent the
// history is on another adjustment basis (a split, as SOXX on 2026-11-05) and the
// overlay must wait for the refreshed files.
function quoteOf(result) {
  const m = result.meta, q = result.indicators.quote[0], last = (result.timestamp || []).length - 1;
  const price = m.regularMarketPrice, prevClose = m.chartPreviousClose;
  const split = result.events && result.events.splits ? Object.values(result.events.splits).map(s => ({ date: new Date(s.date * 1000).toISOString().slice(0, 10), ratio: s.splitRatio })) : [];
  return {
    price,
    prevClose,
    changePct: prevClose > 0 ? (price / prevClose - 1) * 100 : null,
    time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
    open: last >= 0 ? q.open[last] : null,
    high: last >= 0 ? q.high[last] : null,
    low: last >= 0 ? q.low[last] : null,
    volume: last >= 0 ? q.volume[last] : null,
    ...(split.length ? { splitToday: split } : {}),
  };
}

// Outside the regular session the latest print is an extended-hours one. Yahoo's
// chart with the pre-market and after-hours bars (04:00 to the open and the close
// to 20:00 New York) stamps its last bar with the latest trade, whatever the
// interval; the session it falls in is read off the bar's own New York clock: the
// meta's currentTradingPeriod rolls to the next day at midnight while the bars
// stay the last session's, which made the after-hours print vanish from the site
// after midnight (the user, 2026-11-06). The overnight session (20:00-04:00, Blue
// Ocean, on the nights before a trading day) has no bars; its latest print is the
// meta's fulldayPrice, which carries no time, so the print carries the time it was
// read, and only on the nights it runs (a Friday or Saturday night has none).
// The pre-market can have no bars either: on 27 Nov 2026, the day after
// Thanksgiving, Yahoo's chart still ended at Wednesday 19:55 at 09:00 while the
// fund traded (the user: "is the live data working currently? can't see
// anything"); there too fulldayPrice is the print, unless a bar of this
// pre-market is there. Some funds' fulldayPrice stays at the regular close all
// night: on 9 Dec 2026 at 02:20 New York Yahoo gave SOXL and SOXS their Tuesday
// closes (SOXL 32.65) while SOXL traded at 30.94 overnight (the user: "why is not
// soxl overnight price showing"). A fulldayPrice equal to the regular close is
// therefore no print; overnight, the latest bar on Alpaca's consolidated feed
// (`sip`, from sipOvernightPrints) stands in, marked `source: "alpaca"`, and
// without one the after-hours print stands. A print stands until a regular session opens after it:
// Thursday's after-hours print is still there after midnight, Friday's all
// weekend, and Wednesday's all Thanksgiving, as Yahoo's own page shows it; a bar
// from before the latest open is a lagging feed and no print. The quote keeps the
// regular session's price, time and prior close (the files' basis); `extended`
// adds the session, the print, its time and its change against the regular price.
// Null when there is no such print (a fund nobody traded) or when the call fails:
// the regular quote stands on its own.
const EXTENDED_INTERVAL = '5m';
const PRE_FROM = 4 * 60, REGULAR_FROM = 9 * 60 + 30, POST_FROM = 16 * 60, OVERNIGHT_FROM = 20 * 60;   // New York minutes of day
// An instant on New York's clock: the day as a count since 1970-01-01, its weekday (0 Sunday) and the minute of the day.
function nyClock(date) {
  const p = {}; for (const { type, value } of NY_PARTS.formatToParts(date)) p[type] = value;
  const day = Date.UTC(+p.year, +p.month - 1, +p.day) / 86400000;
  return { day, weekday: (day + 4) % 7, minute: (+p.hour % 24) * 60 + +p.minute };   // day 0 was a Thursday
}
const isoDay = day => new Date(day * 86400000).toISOString().slice(0, 10);
const clockMinutes = text => { const [h, m] = String(text).split(':'); return +h * 60 + +m; };
// The market calendar for the days around today: { from, to, days: Map(day -> { open, close }) } in New York
// minutes, a day the market is shut absent from `days`; kept for CALENDAR_TTL_MS. Null without the keys or on
// any failure, and the clock's weekday rule stands in.
let calendarMemo = null;   // { until, calendar }
async function marketCalendar(env) {
  const key = env && env.ALPACA_API_KEY, secret = env && env.ALPACA_API_SECRET;
  if (!key || !secret) return null;
  if (calendarMemo && calendarMemo.until > Date.now()) return calendarMemo.calendar;
  const today = nyClock(new Date()).day, from = today - CALENDAR_SPAN_DAYS, to = today + CALENDAR_SPAN_DAYS;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ALPACA_TIMEOUT_MS);
    const res = await fetch(ALPACA_CALENDAR + '?start=' + isoDay(from) + '&end=' + isoDay(to), { headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, 'Accept': 'application/json' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) return null;
    const days = new Map(list.map(d => [Date.parse(d.date + 'T00:00:00Z') / 86400000, { open: clockMinutes(d.open), close: clockMinutes(d.close) }]));
    const calendar = { from, to, days };
    calendarMemo = { until: Date.now() + CALENDAR_TTL_MS, calendar };
    return calendar;
  } catch (e) { return null; }
}
// A day's regular hours { open, close } in New York minutes, or null when the market is shut that day: the
// calendar's answer for the days it covers, the weekday rule otherwise.
function marketDay(calendar, day) {
  if (calendar && day >= calendar.from && day <= calendar.to) return calendar.days.get(day) || null;
  const weekday = (day + 4) % 7;
  return weekday === 0 || weekday === 6 ? null : { open: REGULAR_FROM, close: POST_FROM };
}
// Whether a regular session opened after `from` and by `to`.
function sessionOpenedBetween(from, to, calendar) {
  const a = nyClock(from), b = nyClock(to);
  for (let day = a.day; day <= b.day; day++) {
    const hours = marketDay(calendar, day);
    if (hours && (day > a.day || a.minute < hours.open) && (day < b.day || b.minute >= hours.open)) return true;
  }
  return false;
}
// The overnight session by the clock: from 20:00 to 04:00 the next morning, when that morning is a trading day.
function overnightNow(now, calendar) {
  const { day, minute } = nyClock(now);
  return minute >= OVERNIGHT_FROM ? !!marketDay(calendar, day + 1) : minute < PRE_FROM && !!marketDay(calendar, day);
}
// The pre-market by the clock: from 04:00 to the open on a trading day.
function preMarketNow(now, calendar) {
  const { day, minute } = nyClock(now), hours = marketDay(calendar, day);
  return !!hours && minute >= PRE_FROM && minute < hours.open;
}
// The session a bar falls in by its New York clock (the after-hours from the day's close, 13:00 on an early
// close); null for a regular-session bar.
function barSession(epochSeconds, calendar) {
  const { day, minute } = nyClock(new Date(epochSeconds * 1000)), hours = marketDay(calendar, day) || { open: REGULAR_FROM, close: POST_FROM };
  return minute >= hours.close && minute < OVERNIGHT_FROM ? 'post' : minute >= PRE_FROM && minute < hours.open ? 'pre' : null;
}
async function extendedOf(symbol, q, now = new Date(), calendar = null, sip = null) {
  if (!(q.price > 0)) return null;
  let result;
  try { result = await chart(symbol, '1d', EXTENDED_INTERVAL, true); } catch (e) { return null; }
  const ts = result.timestamp || [], close = (result.indicators.quote[0] || {}).close || [];
  let last = ts.length - 1;
  while (last >= 0 && !(close[last] > 0)) last--;
  const bar = last >= 0 && !sessionOpenedBetween(new Date(ts[last] * 1000), now, calendar)
    ? { session: barSession(ts[last], calendar), price: close[last], time: new Date(ts[last] * 1000).toISOString() } : null;
  // Overnight, or in a pre-market with no bar of its own: fulldayPrice, when something traded since the last bar and
  // it has moved off the regular close; overnight without such a fulldayPrice, the consolidated feed's latest bar.
  const late = overnightNow(now, calendar) ? 'overnight' : preMarketNow(now, calendar) ? 'pre' : null;
  const fullday = result.meta.fulldayPrice, yahooMoved = fullday > 0 && fullday !== q.price;
  const fromFullday = late && yahooMoved && !(bar && bar.session === late) && (!bar || fullday !== bar.price);
  const fromSip = late === 'overnight' && !yahooMoved && sip && sip.price > 0;
  const print = fromFullday ? { session: late, price: fullday, time: now.toISOString() }
    : fromSip ? { session: 'overnight', price: sip.price, time: sip.time, source: 'alpaca' }
    : bar && bar.session ? bar : null;
  return print && { ...print, changePct: (print.price / q.price - 1) * 100 };
}
// New York session hours: a trading day, from its open to its close.
function sessionNow(now = new Date(), calendar = null) {
  const { day, minute } = nyClock(now), hours = marketDay(calendar, day);
  return !!hours && minute >= hours.open && minute < hours.close;
}
// A New York wall-clock time ("Nov 5, 2026 1:24 PM ET", as Nasdaq writes it) as an ISO instant.
function nasdaqTimeToIso(text) {
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) (\d{1,2}):(\d{2}) (AM|PM) ET$/.exec(String(text || '').trim());
  if (!m || !(m[1] in MONTHS)) return null;
  const hour = (+m[4] % 12) + (m[6] === 'PM' ? 12 : 0);
  const guess = Date.UTC(+m[3], MONTHS[m[1]], +m[2], hour, +m[5]);   // the wall time read as UTC
  const p = {}; for (const { type, value } of NY_PARTS.formatToParts(new Date(guess))) p[type] = value;
  const wallAtGuess = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return new Date(guess + (guess - wallAtGuess)).toISOString();   // shift by New York's offset at that moment
}
// The latest IEX trade per symbol from Alpaca: { SYM: { price, time } }, empty without keys or on any failure.
async function alpacaTrades(symbols, env) {
  const key = env && env.ALPACA_API_KEY, secret = env && env.ALPACA_API_SECRET;
  if (!key || !secret) return {};
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ALPACA_TIMEOUT_MS);
    const siteName = Object.fromEntries(symbols.map(symbol => [feedSymbol(symbol, 'alpaca'), symbol]));
    const res = await fetch(ALPACA + '?feed=iex&symbols=' + encodeURIComponent(Object.keys(siteName).join(',')), { headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, 'Accept': 'application/json' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return {};
    const trades = ((await res.json()) || {}).trades || {}, out = {};
    for (const [symbol, t] of Object.entries(trades)) if (t && t.p > 0 && t.t) out[siteName[symbol] || symbol] = { price: t.p, time: new Date(t.t).toISOString() };
    return out;
  } catch (e) { return {}; }
}
// Tonight's latest print per fund on Alpaca's consolidated feed (SIP, which holds the overnight trades), for the funds
// whose Yahoo fulldayPrice stays at the close overnight: { symbol: { price, time } }, the latest 1-minute bar since
// 20:00 New York, timed at that bar's end (the free plan serves SIP 15 minutes behind, so the time is the bar's, not
// the clock's). One call for every fund: fourteen funds at one bar a minute for eight hours stay under one page of
// 10,000 bars. {} without the keys or on any failure; a fund with no bar tonight is absent.
async function sipOvernightPrints(symbols, env, now) {
  const key = env && env.ALPACA_API_KEY, secret = env && env.ALPACA_API_SECRET;
  if (!key || !secret) return {};
  const { minute } = nyClock(now), sinceOpen = (minute - OVERNIGHT_FROM + 24 * 60) % (24 * 60);
  const start = now.getTime() - sinceOpen * 60000 - now.getTime() % 60000;   // 20:00:00 New York (whole hours from UTC)
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ALPACA_TIMEOUT_MS);
    const siteName = Object.fromEntries(symbols.map(symbol => [feedSymbol(symbol, 'alpaca'), symbol]));
    const res = await fetch(ALPACA_BARS + 'bars?symbols=' + encodeURIComponent(Object.keys(siteName).join(',')) + '&timeframe=1Min&start=' + encodeURIComponent(new Date(start).toISOString()) + '&limit=10000&feed=sip&adjustment=raw&sort=asc',
      { headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, 'Accept': 'application/json' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return {};
    const bars = ((await res.json()) || {}).bars || {}, out = {};
    for (const [name, list] of Object.entries(bars)) {
      const last = (Array.isArray(list) ? list : []).filter(b => b && b.c > 0 && b.t && Date.parse(b.t) >= start).at(-1);
      if (last) out[siteName[name] || name] = { price: last.c, time: new Date(Date.parse(last.t) + 60000).toISOString() };
    }
    return out;
  } catch (e) { return {}; }
}
// Alpaca's IEX bars for the sessions a range asks for (the latest session for 1d,
// the last five for 5d), as [{ t (epoch seconds, the bar's start), o, h, l, c, v }];
// null without keys, on failure, or when nothing came back. IEX's volume is IEX's
// share of the day only; the prices are the IEX tape's, printed many times a minute.
async function alpacaBars(symbol, range, interval, env) {
  const list = await alpacaBarList(symbol, interval, new Date(Date.now() - ALPACA_LOOKBACK_DAYS[range] * 86400000).toISOString(), 'iex', env);
  if (!list || !list.length) return null;
  const sessions = [...new Set(list.map(b => newYork(b.t).stamp.split(' ')[0]))];
  const keep = new Set(sessions.slice(range === '5d' ? -5 : -1));
  return list.filter(b => keep.has(newYork(b.t).stamp.split(' ')[0]));
}
// One feed's bars (sip or iex) for the window of the trading day `day` and the evening before it, from midnight UTC
// on that evening's day (19:00 or 20:00 in New York the day before, ahead of the window's 21:00); windowSession picks
// the window's own. Null without keys or on failure, [] when nothing traded.
function alpacaWindowBars(symbol, interval, env, day, feed) {
  return alpacaBarList(symbol, interval, isoDay(day - 1) + 'T00:00:00Z', feed, env);
}
// Alpaca's bars of one symbol and feed from `start` (ISO) to the latest the plan serves, as [{ t (epoch seconds, the
// bar's start), o, h, l, c, v }] in time order; [] when none, null without keys or on any failure. Unadjusted: the
// day's prices as they traded, as the quotes are.
async function alpacaBarList(symbol, interval, start, feed, env) {
  const key = env && env.ALPACA_API_KEY, secret = env && env.ALPACA_API_SECRET;
  if (!key || !secret) return null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ALPACA_TIMEOUT_MS);
    const res = await fetch(ALPACA_BARS + encodeURIComponent(feedSymbol(symbol, 'alpaca')) + '/bars?timeframe=' + ALPACA_TIMEFRAME[interval] + '&start=' + encodeURIComponent(start) + '&limit=10000&feed=' + feed + '&adjustment=raw&sort=asc',
      { headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, 'Accept': 'application/json' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (((await res.json()) || {}).bars || []).filter(b => b && b.c > 0 && b.t).map(b => ({ t: Math.floor(Date.parse(b.t) / 1000), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }));
  } catch (e) { return null; }
}
// A Yahoo quote with a newer trade from another feed on it: the price and time
// change, the day's range widens if need be, the prior close stays (the overlay's
// guard compares it with the files), and the answer names the source.
function withTrade(q, trade, source) {
  if (!(trade.price > 0) || !trade.time || (q.time && Date.parse(trade.time) <= Date.parse(q.time))) return q;
  return { ...q, price: trade.price, time: trade.time, changePct: q.prevClose > 0 ? (trade.price / q.prevClose - 1) * 100 : null,
    high: Math.max(q.high || 0, trade.price) || trade.price, low: q.low > 0 ? Math.min(q.low, trade.price) : trade.price, source, yahooTime: q.time };
}
// Nasdaq's quote for a symbol whose Yahoo quote has gone stale: the price and time
// are replaced when Nasdaq reports the market open and a newer print; otherwise the
// Yahoo quote comes back marked stale. Nasdaq's feed answers browser-like requests only.
async function freshen(symbol, q) {
  const stale = { ...q, stale: true, source: 'yahoo' };
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), NASDAQ_TIMEOUT_MS);
    const res = await fetch(NASDAQ + encodeURIComponent(feedSymbol(symbol, 'nasdaq')) + '/info?assetclass=' + nasdaqClass(symbol), { headers: { 'User-Agent': NASDAQ_UA, 'Accept': 'application/json' }, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return stale;
    const data = ((await res.json()) || {}).data || {}, pd = data.primaryData || {};
    const price = parseFloat(String(pd.lastSalePrice || '').replace(/[$,]/g, '')), time = nasdaqTimeToIso(pd.lastTradeTimestamp);
    if (data.marketStatus !== 'Open' || !(price > 0) || !time || Date.parse(time) <= Date.parse(q.time)) return stale;
    return withTrade(q, { price, time }, 'nasdaq');
  } catch (e) { return stale; }
}

async function fromCache(key) {
  const hit = memory.get(key);
  if (hit && hit.until > Date.now()) return hit;
  const cache = edgeCache();
  if (!cache) return null;
  const res = await cache.match(new Request(key));
  if (!res) return null;
  const entry = { until: Date.now() + 5000, text: await res.text(), type: res.headers.get('Content-Type') || JSON_TYPE, source: res.headers.get('X-Source') || undefined };   // a short memory copy, the edge copy keeps its own age
  memory.set(key, entry);
  return entry;
}

async function toCache(key, text, type, ttl, ctx, source) {
  memory.set(key, { until: Date.now() + ttl * 1000, text, type, source });
  const cache = edgeCache();
  if (!cache) return;
  const put = cache.put(new Request(key), new Response(text, { headers: { 'Content-Type': type, 'Cache-Control': 's-maxage=' + ttl, ...(source ? { 'X-Source': source } : {}) } })).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(put); else await put;
}

function edgeCache() { return (typeof caches !== 'undefined' && caches.default) || null; }

// X-Source names the feed the bars came from (the TSV layout has no room for it).
function respond(text, type, cors, cacheState, status = 200, source) {
  return new Response(text, { status, headers: { ...cors, 'Content-Type': type, 'Cache-Control': 'public, max-age=' + BROWSER_TTL, 'X-Cache': cacheState, ...(source ? { 'X-Source': source } : {}) } });
}

function reply(status, body, cors = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': JSON_TYPE, 'Cache-Control': 'no-store' } });
}
