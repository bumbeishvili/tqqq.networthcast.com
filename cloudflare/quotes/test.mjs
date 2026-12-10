// Drives the worker's handler directly in Node (no wrangler): the origin rules, the
// routes, the symbol checks, the cache and the TSV layout, with real calls to Yahoo
// for the data.
//   node cloudflare/quotes/test.mjs
// With --offline, Yahoo is replaced by a canned chart answer (three 1-minute bars
// from the 09:30 open on 2026-11-05 New York time, a trailing bar 27 seconds into
// the third minute as Yahoo stamps its latest trade, one bar after the close, and
// with the extended-hours bars an after-hours print at 16:10), and the clock is
// pinned to that Thursday afternoon, so the checks are the same at any real hour
// and need no network (the deploy workflow runs it this way).
import worker from './src/worker.mjs';

const OFFLINE = process.argv.includes('--offline');
// Offline, the stub plays three Yahoo moods per symbol: fresh (the default), stale with
// Nasdaq answering (SOXL), stale with Nasdaq failing (SPY); the session clock is pinned
// to a weekday afternoon so the staleness rule is live in the test.
const STALE = { SOXL: 'nasdaq', SPY: 'nasdaq-down' };
const SESSION_CLOCK = Date.UTC(2026, 10, 5, 18, 30);   // 13:30 EST, a Thursday
let nowFixed = SESSION_CLOCK;
let FULLDAY = null;   // the chart meta's fulldayPrice for TQQQ (the overnight print) when set
let CHART_DAY = 0;   // days the Yahoo chart stub's bars are moved on from Thursday 11/5 (1: Friday's bars, as Yahoo serves them all weekend)
let HALF_DAY = false;   // the chart day closes at 13:00 (the day after Thanksgiving)
let PRE_ONLY = false;   // the chart with extended hours holds one bar of the chart day's pre-market, 08:30, and nothing else
// Alpaca's market calendar for November 2026: weekdays, Thanksgiving (11/26) shut, the day after closing at 13:00.
const HOLIDAY = '2026-11-26', EARLY_CLOSE = '2026-11-27';
// The SIP stub's bars, in New York minutes of SIP_DAY: 20:30 the evening before (the break), 21:00 the evening before
// (the overnight session opens), 03:55, 04:00 (pre-market), 09:30, 09:31, 13:05 (after hours on an early close),
// 16:05, and 20:05 (past the window).
const SIP_MINUTES = [-210, -180, 235, 240, 570, 571, 785, 965, 1205];
let SIP_DAY = '2026-11-05', SIP_UNTIL_MIN = Infinity;
if (OFFLINE) {
  const open = Date.UTC(2026, 10, 5, 14, 30) / 1000;   // 2026-11-05 09:30 EST
  // Both clocks the worker reads stand at nowFixed: Date.now() and new Date() with
  // no argument (sessionNow), so the checks read the same at any hour of the real day.
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [nowFixed])); }
    static now() { return nowFixed; }
  };
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    globalThis.__asked = (globalThis.__asked || []).concat(u.hostname + ' ' + decodeURIComponent(u.pathname.split('/').pop()) + ' ' + (u.searchParams.get('symbols') || ''));
    if (u.hostname === 'data.alpaca.markets') {
      if (globalThis.__alpacaDown) return new Response('forbidden', { status: 403 });
      if (u.pathname === '/v2/stocks/bars' && u.searchParams.get('feed') === 'sip') {
        // The many-fund call (tonight's overnight prints): for every fund asked, SIP_DAY's bars as below, from `start`.
        if (globalThis.__sipDown) return new Response('forbidden', { status: 403 });
        const midnight = Date.parse(SIP_DAY + 'T05:00:00Z') / 1000, from = Date.parse(u.searchParams.get('start')) / 1000;
        const list = SIP_MINUTES.filter(m => m <= SIP_UNTIL_MIN).map((m, k) => ({ t: midnight + m * 60, c: 50 + k })).filter(b => b.t >= from)
          .map(b => ({ t: new RealDate(b.t * 1000).toISOString(), o: b.c, h: b.c + 0.5, l: b.c - 0.5, c: b.c, v: 100 }));
        const bars = Object.fromEntries(u.searchParams.get('symbols').split(',').map(s => [s, list]));
        return Response.json({ bars, next_page_token: null });
      }
      if (/\/bars$/.test(u.pathname) && u.searchParams.get('feed') === 'sip') {
        // The consolidated feed (the 23-hour route): a bar at each of SIP_MINUTES of SIP_DAY's window, up to
        // SIP_UNTIL_MIN, as the free plan stops 15 minutes back; closes 50, 51, ... in that order.
        if (globalThis.__sipDown) return new Response('forbidden', { status: 403 });
        const midnight = Date.parse(SIP_DAY + 'T05:00:00Z') / 1000;   // New York midnight, EST
        const bars = SIP_MINUTES.filter(m => m <= SIP_UNTIL_MIN).map((m, k) => ({ t: new RealDate((midnight + m * 60) * 1000).toISOString(), o: 50 + k, h: 50.5 + k, l: 49.5 + k, c: 50 + k, v: 100 + k }));
        return Response.json({ bars, symbol: u.pathname.split('/')[3], next_page_token: null });
      }
      if (/\/bars$/.test(u.pathname)) {
        // two sessions of 1-minute IEX bars: 11/4 (two bars) and 11/5 from 09:30 (three bars, the last in progress)
        const iso = t => new Date(t * 1000).toISOString();
        const bars = [[open - 86400, 40], [open - 86400 + 60, 40.5], [open, 41], [open + 60, 41.5], [open + 120, 42]].map(([t, c]) => ({ t: iso(t), o: c - 0.25, h: c + 0.25, l: c - 0.5, c, v: 777, n: 9, vw: c }));
        return Response.json({ bars, symbol: u.pathname.split('/')[3], next_page_token: null });
      }
      const symbols = (u.searchParams.get('symbols') || '').split(','), trades = {};
      for (const sym of symbols) trades[sym] = { t: new Date(nowFixed - 5000).toISOString().replace('.000Z', '.123456789Z'), p: 40 + sym.length + 0.75, s: 100, x: 'V' };
      return Response.json({ trades });
    }
    if (u.hostname === 'api.alpaca.markets' && u.pathname === '/v2/calendar') {
      if (globalThis.__calendarDown) return new Response('unavailable', { status: 503 });
      const days = [];
      for (let t = Date.parse(u.searchParams.get('start') + 'T00:00:00Z'); t <= Date.parse(u.searchParams.get('end') + 'T00:00:00Z'); t += 86400000) {
        const date = new RealDate(t).toISOString().slice(0, 10), weekday = new RealDate(t).getUTCDay();
        if (weekday === 0 || weekday === 6 || date === HOLIDAY) continue;
        days.push({ date, open: '09:30', close: date === EARLY_CLOSE ? '13:00' : '16:00', session_open: '0400', session_close: date === EARLY_CLOSE ? '1700' : '2000' });
      }
      return Response.json(days);
    }
    if (u.hostname === 'api.nasdaq.com') {
      const symbol = u.pathname.split('/')[3];
      if (STALE[symbol] === 'nasdaq-down') return new Response('blocked', { status: 403 });
      return Response.json({ data: { marketStatus: 'Open', primaryData: { lastSalePrice: '$44.50', lastTradeTimestamp: 'Nov 5, 2026 1:29 PM ET', isRealTime: true } } });
    }
    const symbol = decodeURIComponent(u.pathname.split('/').pop()), prePost = u.searchParams.get('includePrePost') === 'true';
    const tradeAt = STALE[symbol] ? SESSION_CLOCK / 1000 - 70 * 60 : SESSION_CLOCK / 1000 - 30;   // a stale Yahoo print is 70 minutes old, a fresh one 30 seconds
    const px = 40 + symbol.length, TRAIL = 3, POST = 5, day = open + CHART_DAY * 86400, close = day + (HALF_DAY ? 3.5 : 6.5) * 3600;
    if (prePost && PRE_ONLY) return Response.json({ chart: { result: [{ meta: { regularMarketPrice: px + 0.25, chartPreviousClose: px - 1, regularMarketTime: tradeAt, ...(FULLDAY && symbol === 'TQQQ' ? { fulldayPrice: FULLDAY } : {}) },
      timestamp: [day - 3600], indicators: { quote: [{ open: [px - 0.5], high: [px - 0.5], low: [px - 0.7], close: [px - 0.6], volume: [10] }] } }], error: null } });
    // Three session minutes, the trailing print and the 16:00 bar. With the extended-hours
    // bars: an after-hours print at 16:10 as well, except for GLD, whose answer stops before the close.
    const session = [day, day + 60, day + 120, day + 147, close];
    const ts = !prePost ? session : symbol === 'GLD' ? session.slice(0, 4) : session.concat([close + 600]);
    const col = (v, trail, post) => ts.map((_, k) => k === TRAIL ? trail : k === POST ? post : v);
    return Response.json({ chart: { result: [{ meta: { regularMarketPrice: px + 0.25, chartPreviousClose: px - 1, regularMarketTime: tradeAt, exchangeTimezoneName: 'America/New_York', ...(FULLDAY && symbol === 'TQQQ' ? { fulldayPrice: FULLDAY } : {}),
      currentTradingPeriod: { pre: { start: day - 5.5 * 3600, end: day }, regular: { start: day, end: close }, post: { start: close, end: close + 4 * 3600 } } },
      timestamp: ts, indicators: { quote: [{ open: col(px - 0.5, px + 0.25, px - 0.5), high: col(px + 0.5, px + 0.25, px - 0.5), low: col(px - 1, px + 0.25, px - 1), close: col(px, px + 0.25, px - 0.75), volume: col(1000, 0, 10) }] } }], error: null } });
  };
  console.log('offline: Yahoo replaced by a canned chart answer');
}

const BASE = 'https://tqqq-quotes.example.workers.dev';
const ctx = { waitUntil: p => p };
const call = (path, { origin, method = 'GET', env = {} } = {}) => worker.fetch(new Request(BASE + path, { method, headers: origin ? { Origin: origin } : {} }), env, ctx);
let failed = 0;
const check = (name, ok, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); if (!ok) failed++; };

const site = 'https://tqqq.networthcast.com', local = 'http://127.0.0.1:5500';

let r = await call('/quotes', { origin: site }); let b = await r.json();
const n = Object.keys(b.quotes || {}).length, prices = Object.values(b.quotes || {}).map(q => q.price);
check('site origin: /quotes answers 200 with fourteen quotes', r.status === 200 && n === 14 && prices.every(p => p > 0), r.status + ' ' + n + ' quotes, TQQQ ' + JSON.stringify(b.quotes && b.quotes.TQQQ));
if (OFFLINE) {
  // Berkshire's Class B share: asked for as BRK-B at Yahoo, answered as the site's BRKB.
  const yahooAsked = (globalThis.__asked || []).filter(a => a.startsWith('query1.finance.yahoo.com '));
  check('BRKB: Yahoo asked for BRK-B, never BRKB; the answer keyed BRKB', yahooAsked.some(a => / BRK-B /.test(a)) && !yahooAsked.some(a => / BRKB /.test(a)) && b.quotes.BRKB && b.quotes.BRKB.price > 0 && !b.quotes['BRK-B'], yahooAsked.filter(a => /BRK/.test(a)).join(' | '));
}
check('site origin: CORS header names the origin', r.headers.get('Access-Control-Allow-Origin') === site && r.headers.get('Vary') === 'Origin');
check('first call was a cache miss', r.headers.get('X-Cache') === 'MISS');

if (OFFLINE) {
  const soxl = b.quotes.SOXL, spy = b.quotes.SPY, tqqq = b.quotes.TQQQ;
  check('stale Yahoo + Nasdaq open: Nasdaq price and time, Yahoo prior close kept, source nasdaq', soxl.source === 'nasdaq' && soxl.price === 44.5 && soxl.time === '2026-11-05T18:29:00.000Z' && soxl.prevClose === 43 && soxl.yahooTime && !soxl.stale, JSON.stringify(soxl));
  check('stale Yahoo + Nasdaq failing: Yahoo quote marked stale', spy.source === 'yahoo' && spy.stale === true && spy.price === 43.25, JSON.stringify(spy));
  check('fresh Yahoo: untouched, no source field', tqqq.source === undefined && tqqq.stale === undefined, JSON.stringify(tqqq));
  check('in session: no extended-hours field', tqqq.extended === undefined);
  // After the close: the latest after-hours print, its time and its change against the close; the regular quote as it was.
  nowFixed = Date.UTC(2026, 10, 5, 21, 10);   // 16:10 EST; the session's cache entries have aged out
  let rp = await call('/quotes?symbols=TQQQ,GLD', { origin: site }); let bp = await rp.json();
  const pt = bp.quotes.TQQQ, pg = bp.quotes.GLD;
  check('after the close: extended names the post-session print, its time and its change against the close; the regular price kept', pt.price === 44.25 && pt.source === undefined && pt.extended && pt.extended.session === 'post' && pt.extended.price === 43.25 && pt.extended.time === '2026-11-05T21:10:00.000Z' && Math.abs(pt.extended.changePct - (43.25 / 44.25 - 1) * 100) < 1e-9, JSON.stringify(pt));
  check('after the close, a fund with no print after it: no extended field', pg.extended === undefined && pg.price === 43.25, JSON.stringify(pg));
  // After midnight the bars are still Thursday's: the after-hours print stands, classified by its own clock.
  nowFixed = Date.UTC(2026, 10, 6, 6, 30);   // 01:30 EST, Friday
  rp = await call('/quotes?symbols=TQQQ,GLD', { origin: site }); bp = await rp.json();
  check('after midnight: Thursday\'s after-hours print still named, with its own time', bp.quotes.TQQQ.extended && bp.quotes.TQQQ.extended.session === 'post' && bp.quotes.TQQQ.extended.price === 43.25 && bp.quotes.TQQQ.extended.time === '2026-11-05T21:10:00.000Z', JSON.stringify(bp.quotes.TQQQ.extended));
  check('after midnight: a fund whose last bar is a session bar has no extended field', bp.quotes.GLD.extended === undefined, JSON.stringify(bp.quotes.GLD.extended));
  // Overnight: the meta's fulldayPrice differs from the last bar, so it is the print, timed when read.
  FULLDAY = 44.9; nowFixed = Date.UTC(2026, 10, 6, 6, 32);   // two minutes on: the cache entry has aged out
  rp = await call('/quotes?symbols=TQQQ,GLD', { origin: site }); bp = await rp.json();
  const on = bp.quotes.TQQQ.extended;
  check('overnight: fulldayPrice is the print, session overnight, timed when read, change against the regular price', on && on.session === 'overnight' && on.price === 44.9 && on.time === '2026-11-06T06:32:00.000Z' && Math.abs(on.changePct - (44.9 / 44.25 - 1) * 100) < 1e-9, JSON.stringify(on));
  check('overnight: a fund without a fulldayPrice has no extended field', bp.quotes.GLD.extended === undefined, JSON.stringify(bp.quotes.GLD.extended));
  // 20:02 Thursday with fulldayPrice at the last bar: nothing has traded overnight yet, the after-hours print stands.
  FULLDAY = 43.25; nowFixed = Date.UTC(2026, 10, 6, 1, 2);   // 20:02 EST, Thursday
  rp = await call('/quotes?symbols=TQQQ', { origin: site }); bp = await rp.json();
  check('20:02 with fulldayPrice at the last bar: the after-hours print stands', bp.quotes.TQQQ.extended && bp.quotes.TQQQ.extended.session === 'post' && bp.quotes.TQQQ.extended.price === 43.25 && bp.quotes.TQQQ.extended.time === '2026-11-05T21:10:00.000Z', JSON.stringify(bp.quotes.TQQQ.extended));
  // A feed still serving Thursday's bars on Friday evening: a session has opened since, so the bar is no print.
  FULLDAY = null; nowFixed = Date.UTC(2026, 10, 6, 21, 30);   // 16:30 EST, Friday
  rp = await call('/quotes?symbols=TQQQ', { origin: site }); bp = await rp.json();
  check('Friday evening with Thursday\'s bars: a session has opened since, no extended field', bp.quotes.TQQQ.extended === undefined, JSON.stringify(bp.quotes.TQQQ.extended));
  // The weekend, with Friday's bars as Yahoo serves them: Friday's after-hours print stands until Monday's open;
  // Saturday night has no overnight session, so a differing fulldayPrice is not a print; Sunday night it is.
  CHART_DAY = 1; FULLDAY = 44.9;
  const friPost = { session: 'post', price: 43.25, time: '2026-11-06T21:10:00.000Z' };
  const sameAs = (x, want) => !!x && x.session === want.session && x.price === want.price && x.time === want.time;
  nowFixed = Date.UTC(2026, 10, 8, 2, 0);   // 21:00 EST, Saturday
  rp = await call('/quotes?symbols=TQQQ', { origin: site }); bp = await rp.json();
  check('Saturday night: no overnight session, Friday\'s after-hours print stands', sameAs(bp.quotes.TQQQ.extended, friPost), JSON.stringify(bp.quotes.TQQQ.extended));
  nowFixed = Date.UTC(2026, 10, 8, 14, 0);   // 09:00 EST, Sunday
  rp = await call('/quotes?symbols=TQQQ', { origin: site }); bp = await rp.json();
  check('Sunday: Friday\'s after-hours print still stands', sameAs(bp.quotes.TQQQ.extended, friPost), JSON.stringify(bp.quotes.TQQQ.extended));
  nowFixed = Date.UTC(2026, 10, 9, 2, 0);   // 21:00 EST, Sunday
  rp = await call('/quotes?symbols=TQQQ', { origin: site }); bp = await rp.json();
  check('Sunday night: fulldayPrice is the overnight print', sameAs(bp.quotes.TQQQ.extended, { session: 'overnight', price: 44.9, time: '2026-11-09T02:00:00.000Z' }), JSON.stringify(bp.quotes.TQQQ.extended));
  // The market calendar (Alpaca's, with the keys). Thanksgiving week: the bars are Wednesday 11/25's, as Yahoo served them
  // until Friday's open; Thursday is shut, Friday closes at 13:00.
  const KEYS_CAL = { ALPACA_API_KEY: 'k', ALPACA_API_SECRET: 's' };
  const wedPost = { session: 'post', price: 43.25, time: '2026-11-25T21:10:00.000Z' };
  CHART_DAY = 20; FULLDAY = null;
  nowFixed = Date.UTC(2026, 10, 26, 17, 0);   // 12:00 EST, Thanksgiving
  globalThis.__calendarDown = true;
  rp = await call('/quotes?symbols=TQQQ,SPY', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('Thanksgiving, the calendar down: every weekday counts, so the day counts as a session and Wednesday\'s print is dropped', bp.calendar === 'weekdays' && bp.quotes.TQQQ.extended === undefined, bp.calendar + ' ' + JSON.stringify(bp.quotes.TQQQ.extended));
  globalThis.__calendarDown = false;
  rp = await call('/quotes?symbols=TQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('Thanksgiving with the calendar: the market is shut, Wednesday\'s after-hours print stands', bp.calendar === 'alpaca' && sameAs(bp.quotes.TQQQ.extended, wedPost), bp.calendar + ' ' + JSON.stringify(bp.quotes.TQQQ.extended));
  // Friday 08:52, the bars still Wednesday's and fulldayPrice moving: the pre-market print is fulldayPrice, timed when read.
  FULLDAY = 48.41; nowFixed = Date.UTC(2026, 10, 27, 13, 52);   // 08:52 EST
  rp = await call('/quotes?symbols=TQQQ,GLD', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  const pre = bp.quotes.TQQQ.extended;
  check('pre-market without a bar of its own: fulldayPrice is the print, session pre, timed when read, change against the close', sameAs(pre, { session: 'pre', price: 48.41, time: '2026-11-27T13:52:00.000Z' }) && Math.abs(pre.changePct - (48.41 / 44.25 - 1) * 100) < 1e-9 && bp.quotes.TQQQ.price === 44.25, JSON.stringify(bp.quotes.TQQQ));
  check('pre-market: a fund without a fulldayPrice whose last bar is a session bar has no extended field', bp.quotes.GLD.extended === undefined, JSON.stringify(bp.quotes.GLD.extended));
  rp = await call('/quotes?symbols=TQQQ,QQQ', { origin: site }); bp = await rp.json();
  check('pre-market without the keys (weekdays): fulldayPrice is the print as well', bp.calendar === 'weekdays' && sameAs(bp.quotes.TQQQ.extended, { session: 'pre', price: 48.41, time: '2026-11-27T13:52:00.000Z' }), JSON.stringify(bp.quotes.TQQQ.extended));
  FULLDAY = 43.25; nowFixed = Date.UTC(2026, 10, 27, 13, 54);
  rp = await call('/quotes?symbols=TQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('pre-market with fulldayPrice at Wednesday\'s last bar: nothing traded since, the after-hours print stands', sameAs(bp.quotes.TQQQ.extended, wedPost), JSON.stringify(bp.quotes.TQQQ.extended));
  // A pre-market with its own bar (08:30): the timed bar is the print, not fulldayPrice.
  CHART_DAY = 22; PRE_ONLY = true; FULLDAY = 48.41; nowFixed = Date.UTC(2026, 10, 27, 13, 56);
  rp = await call('/quotes?symbols=TQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('pre-market with a bar of its own: that bar is the print, with its time', sameAs(bp.quotes.TQQQ.extended, { session: 'pre', price: 43.4, time: '2026-11-27T13:30:00.000Z' }), JSON.stringify(bp.quotes.TQQQ.extended));
  PRE_ONLY = false; HALF_DAY = true; FULLDAY = null;
  // The 13:00 close: at 12:00 the session runs (Alpaca's trade is the price); at 13:30 it has closed, no trade
  // replaces the close, and the 13:10 bar is an after-hours print.
  nowFixed = Date.UTC(2026, 10, 27, 17, 0);   // 12:00 EST
  rp = await call('/quotes?symbols=TQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('early close, 12:00: in session, the Alpaca trade is the price, no extended field', bp.quotes.TQQQ.source === 'alpaca' && bp.quotes.TQQQ.extended === undefined, JSON.stringify(bp.quotes.TQQQ));
  nowFixed = Date.UTC(2026, 10, 27, 18, 30);   // 13:30 EST
  rp = await call('/quotes?symbols=TQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('early close, 13:30: the session is over, the close stands and the 13:10 bar is the after-hours print', bp.quotes.TQQQ.source === undefined && bp.quotes.TQQQ.price === 44.25 && sameAs(bp.quotes.TQQQ.extended, { session: 'post', price: 43.25, time: '2026-11-27T18:10:00.000Z' }), JSON.stringify(bp.quotes.TQQQ));
  // Thanksgiving night runs overnight (Friday trades); the night before it does not (Thursday is shut).
  HALF_DAY = false; CHART_DAY = 20; FULLDAY = 44.9;
  nowFixed = Date.UTC(2026, 10, 26, 2, 0);   // 21:00 EST, Wednesday (back in time: other symbols, so no answer above is reused)
  rp = await call('/quotes?symbols=TQQQ,SSO', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('the night before Thanksgiving: no overnight session, Wednesday\'s after-hours print stands', sameAs(bp.quotes.TQQQ.extended, wedPost), JSON.stringify(bp.quotes.TQQQ.extended));
  nowFixed = Date.UTC(2026, 10, 27, 2, 0);   // 21:00 EST, Thanksgiving
  rp = await call('/quotes?symbols=TQQQ,QLD', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('Thanksgiving night: Friday trades, so fulldayPrice is the overnight print', sameAs(bp.quotes.TQQQ.extended, { session: 'overnight', price: 44.9, time: '2026-11-27T02:00:00.000Z' }), JSON.stringify(bp.quotes.TQQQ.extended));
  // Overnight with fulldayPrice stuck at the regular close (SOXL and SOXS on 9 Dec 2026): Alpaca's SIP bar since 20:00
  // is the print, timed at its end; Yahoo's print wins when it has moved; without the SIP bar the after-hours print
  // stands. Each call asks for a fund set of its own: the clock goes back from Thanksgiving here, so an earlier
  // answer for the same set would still be in the cache. Thursday 11/5's bars, Friday 01:40-01:46 EST; the SIP stub's bar since Thursday 20:00 is 20:05, close 58.
  const thuPost = { session: 'post', price: 43.25, time: '2026-11-05T21:10:00.000Z' }, sipBar = { session: 'overnight', price: 58, time: '2026-11-06T01:06:00.000Z' };
  CHART_DAY = 0; SIP_DAY = '2026-11-05'; FULLDAY = 44.25;
  nowFixed = Date.UTC(2026, 10, 6, 6, 40);
  rp = await call('/quotes?symbols=TQQQ,GLD,PSQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  const sipPrint = bp.quotes.TQQQ.extended;
  check('overnight, fulldayPrice at the close: the SIP bar is the print, timed at its end, source alpaca, change against the close',
    sameAs(sipPrint, sipBar) && sipPrint.source === 'alpaca' && Math.abs(sipPrint.changePct - (58 / 44.25 - 1) * 100) < 1e-9 && bp.quotes.TQQQ.price === 44.25, JSON.stringify(bp.quotes.TQQQ));
  check('overnight, a fund without a fulldayPrice: the SIP bar is its print too', sameAs(bp.quotes.GLD.extended, sipBar), JSON.stringify(bp.quotes.GLD.extended));
  FULLDAY = 44.9; nowFixed = Date.UTC(2026, 10, 6, 6, 42);
  rp = await call('/quotes?symbols=TQQQ,GLD,QID', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('overnight, fulldayPrice moved off the close: Yahoo\'s print wins over the SIP bar', sameAs(bp.quotes.TQQQ.extended, { session: 'overnight', price: 44.9, time: '2026-11-06T06:42:00.000Z' }) && bp.quotes.TQQQ.extended.source === undefined, JSON.stringify(bp.quotes.TQQQ.extended));
  FULLDAY = 44.25; nowFixed = Date.UTC(2026, 10, 6, 6, 44);
  rp = await call('/quotes?symbols=TQQQ,GLD,SPXL', { origin: site }); bp = await rp.json();
  check('overnight, fulldayPrice at the close, no keys: no print from it, Thursday\'s after-hours print stands', sameAs(bp.quotes.TQQQ.extended, thuPost), JSON.stringify(bp.quotes.TQQQ.extended));
  globalThis.__sipDown = true; nowFixed = Date.UTC(2026, 10, 6, 6, 46);
  rp = await call('/quotes?symbols=TQQQ,GLD,SQQQ', { origin: site, env: KEYS_CAL }); bp = await rp.json();
  check('overnight, fulldayPrice at the close, SIP down: Thursday\'s after-hours print stands', sameAs(bp.quotes.TQQQ.extended, thuPost) && bp.quotes.GLD.extended === undefined, JSON.stringify(bp.quotes.TQQQ.extended));
  globalThis.__sipDown = false;
  CHART_DAY = 0; FULLDAY = null; nowFixed = SESSION_CLOCK;
  // with Alpaca keys: its trade is the in-session price for every symbol, Yahoo's prior close kept; a down Alpaca falls back to the path above
  const KEYS = { ALPACA_API_KEY: 'k', ALPACA_API_SECRET: 's' };
  let ra = await call('/quotes?symbols=TQQQ,SOXL,SPY&x=alpaca', { origin: site, env: KEYS }); let ba = await ra.json();
  const at = ba.quotes.TQQQ, as = ba.quotes.SOXL;
  check('alpaca keys: price and time from the IEX trade, source alpaca, prior close from Yahoo', at.source === 'alpaca' && at.price === 44.75 && at.time === '2026-11-05T18:29:55.123Z' && at.prevClose === 43 && at.yahooTime, JSON.stringify(at));
  check('alpaca keys: a stale Yahoo symbol takes the Alpaca trade before Nasdaq', as.source === 'alpaca' && as.price === 44.75, JSON.stringify(as));
  globalThis.__alpacaDown = true;
  ra = await call('/quotes?symbols=TQQQ,SOXL&x=alpaca-down', { origin: site, env: KEYS }); ba = await ra.json();
  check('alpaca down: fresh Yahoo stands, stale Yahoo goes to Nasdaq', ba.quotes.TQQQ.source === undefined && ba.quotes.SOXL.source === 'nasdaq', JSON.stringify(ba.quotes));
  globalThis.__alpacaDown = false;
}
r = await call('/quotes', { origin: local }); b = await r.json();
check('localhost:5500 origin: 200, served from the cache', r.status === 200 && r.headers.get('X-Cache') === 'HIT' && r.headers.get('Access-Control-Allow-Origin') === local);
r = await call('/quotes', { origin: 'http://localhost:8766' });
check('localhost on another port: allowed', r.status === 200);
r = await call('/quotes', { origin: 'https://evil.example.com' });
check('other site: 403 and no CORS header', r.status === 403 && !r.headers.get('Access-Control-Allow-Origin'));
r = await call('/quotes', { origin: 'https://tqqq.networthcast.com.evil.example' });
check('look-alike host: 403', r.status === 403);
r = await call('/quotes', { origin: 'http://tqqq.networthcast.com' });
check('plain http on the site host: 403 (the site is https)', r.status === 403);
r = await call('/quotes');
check('no Origin header (address bar, curl): 403', r.status === 403);
r = await call('/quotes', { origin: site, method: 'OPTIONS' });
check('preflight from the site: 204 with the CORS headers', r.status === 204 && r.headers.get('Access-Control-Allow-Methods') === 'GET, OPTIONS');
r = await call('/quotes', { origin: site, method: 'POST' });
check('POST: 405', r.status === 405);
r = await call('/quotes?symbols=TQQQ,NOPE', { origin: site }); b = await r.json();
check('unknown symbol: 400 naming it', r.status === 400 && /NOPE/.test(b.error));
r = await call('/quotes?symbols=soxl,%20TQQQ', { origin: site }); b = await r.json();
check('subset, any case and spacing: the two quotes only', r.status === 200 && Object.keys(b.quotes).sort().join() === 'SOXL,TQQQ');
r = await call('/bars/TQQQ?range=1d&interval=1m', { origin: site }); b = await r.json();
const bar = (b.bars || [])[0];
check('bars: 200 with 1-minute bars carrying t/o/h/l/c/v', r.status === 200 && (b.bars || []).length > 0 && bar && ['t', 'o', 'h', 'l', 'c', 'v'].every(k => k in bar), (b.bars || []).length + ' bars, first ' + JSON.stringify(bar));
const jsonBars = (b.bars || []).length;

// the TSV layout of data/intraday/tqqq-today-1m.tsv
r = await call('/bars/TQQQ?range=1d&interval=1m&format=tsv', { origin: site }); const tsv = await r.text();
const lines = tsv.trim().split('\n'), rowRe = /^\d{1,2}\/\d{1,2}\/\d{4} \d{2}:\d{2}:\d{2}\t\d+\.\d{4}\t\d+\.\d{4}\t\d+\.\d{4}\t\d+\.\d{4}\t\d+$/;
const stampOf = line => line.split('\t')[0], clockOf = line => stampOf(line).split(' ')[1];
const minuteOf = line => { const [h, m] = clockOf(line).split(':'); return +h * 60 + +m; };
check('tsv: 200 as tab-separated text, from Yahoo without keys', r.status === 200 && /^text\/tab-separated-values/.test(r.headers.get('Content-Type')) && r.headers.get('X-Cache') === 'MISS' && r.headers.get('X-Source') === 'yahoo');
check('tsv: header line as the committed file', lines[0] === 'Date\tOpen\tHigh\tLow\tClose\tVolume');
check('tsv: every row "M/D/YYYY HH:MM:SS" + four 4-decimal prices + integer volume', lines.length > 1 && lines.slice(1).every(l => rowRe.test(l)), (lines.length - 1) + ' rows, first ' + JSON.stringify(lines[1]) + ', last ' + JSON.stringify(lines[lines.length - 1]));
check('tsv: rows inside 09:30-15:59 New York only', lines.slice(1).every(l => minuteOf(l) >= 9 * 60 + 30 && minuteOf(l) <= 15 * 60 + 59));
check('tsv: one row per minute, stamped on the minute', lines.slice(1).every(l => clockOf(l).endsWith(':00')) && new Set(lines.slice(1).map(stampOf)).size === lines.length - 1);
check('tsv: no more rows than JSON bars (the close print after 15:59 drops out)', lines.length - 1 <= jsonBars);
if (OFFLINE) {
  check('tsv offline: the three session minutes from 09:30 on 11/5/2026, the 16:00 bar dropped', lines.length === 4 && lines[1].startsWith('11/5/2026 09:30:00\t') && lines[3].startsWith('11/5/2026 09:32:00\t'), lines.slice(1).map(l => l.split('\t')[0]).join(' | '));
  check('tsv offline: 4-decimal prices and the volume as written by the pipeline', lines[1] === '11/5/2026 09:30:00\t43.5000\t44.5000\t43.0000\t44.0000\t1000', lines[1]);
  check('tsv offline: the trailing bar updated its minute (close 44.25, open/high/low/volume kept)', lines[3] === '11/5/2026 09:32:00\t43.5000\t44.5000\t43.0000\t44.2500\t1000', lines[3]);
}
r = await call('/bars/TQQQ?range=1d&interval=1m&format=tsv', { origin: local });
check('tsv: second call served from the cache with its type', r.status === 200 && r.headers.get('X-Cache') === 'HIT' && /^text\/tab-separated-values/.test(r.headers.get('Content-Type')));
r = await call('/bars/TQQQ?format=csv', { origin: site });
check('bars with an unknown format: 400', r.status === 400);

r = await call('/bars/TQQQ?range=1mo&interval=1d', { origin: site });
check('bars with a range outside the list: 400', r.status === 400);
r = await call('/bars/AAPL', { origin: site });
check('bars for a symbol outside the list: 400', r.status === 400);
r = await call('/nothing', { origin: site });
check('unknown route: 404', r.status === 404);

// The Alpaca bars last: the cache key is the route and its parameters, keys or not, so these run on
// symbols the Yahoo checks above did not touch.
if (OFFLINE) {
  const KEYS = { ALPACA_API_KEY: 'k', ALPACA_API_SECRET: 's' };
  let ra, ba;
  // bars from Alpaca: the latest session only for 1d, the pipeline's TSV layout, X-Source on both forms; Yahoo when Alpaca is down
  ra = await call('/bars/QQQ?range=1d&interval=1m&format=tsv', { origin: site, env: KEYS }); const tsvA = await ra.text(); const linesA = tsvA.trim().split('\n');
  check('alpaca bars tsv: X-Source alpaca, three rows of 11/5 only, IEX volume as given', ra.headers.get('X-Source') === 'alpaca' && linesA.length === 4 && linesA[1] === '11/5/2026 09:30:00\t40.7500\t41.2500\t40.5000\t41.0000\t777' && linesA[3].startsWith('11/5/2026 09:32:00\t'), linesA.join(' | '));
  ra = await call('/bars/QQQ?range=1d&interval=1m', { origin: site, env: KEYS }); ba = await ra.json();
  check('alpaca bars json: source alpaca, three bars, ISO times', ba.source === 'alpaca' && ra.headers.get('X-Source') === 'alpaca' && ba.bars.length === 3 && ba.bars[0].t === '2026-11-05T14:30:00.000Z', JSON.stringify(ba.bars[0]));
  ra = await call('/bars/QQQ?range=5d&interval=5m', { origin: site, env: KEYS }); ba = await ra.json();
  check('alpaca bars 5d: both sessions', ba.bars.length === 5, ba.bars.length + ' bars');
  globalThis.__alpacaDown = true;
  ra = await call('/bars/SPY?range=1d&interval=1m&format=tsv', { origin: site, env: KEYS }); const tsvY = await ra.text();
  check('alpaca down: bars from Yahoo, X-Source yahoo', ra.headers.get('X-Source') === 'yahoo' && tsvY.trim().split('\n').length === 4, 'status ' + ra.status + ' source ' + ra.headers.get('X-Source') + ' cache ' + ra.headers.get('X-Cache') + ' | ' + tsvY.slice(0, 160).replace(/\n/g, ' / '));
  globalThis.__alpacaDown = false;

  // The 23 hours (hours=all): the window from 21:00 the evening before to 20:00, each row with its session. One fund a
  // check, so no answer comes from the cache of another.
  const windowRows = async (symbol) => {
    const res = await call(`/bars/${symbol}?range=1d&interval=1m&format=tsv&hours=all`, { origin: site, env: KEYS });
    const rows = (await res.text()).trim().split('\n');
    return { res, head: rows[0], rows: rows.slice(1).map(l => { const f = l.split('\t'); return { stamp: f[0], close: +f[4], session: f[6] }; }) };
  };
  const said = rows => rows.map(r => `${r.stamp} ${r.close} ${r.session}`).join(' | ');
  nowFixed = Date.UTC(2026, 10, 5, 18, 30); SIP_DAY = '2026-11-05'; SIP_UNTIL_MIN = 571;   // 13:30, SIP 15 minutes back
  let w = await windowRows('QLD');
  check('hours=all: the TSV header gains a Session column', w.head === 'Date\tOpen\tHigh\tLow\tClose\tVolume\tSession', w.head);
  check('hours=all in session: SIP from 21:00 the evening before (the 20:30 bar out), IEX after the last SIP bar only',
    w.res.headers.get('X-Source') === 'alpaca' && said(w.rows) === '11/4/2026 21:00:00 51 overnight | 11/5/2026 03:55:00 52 overnight | 11/5/2026 04:00:00 53 pre | 11/5/2026 09:30:00 54 regular | 11/5/2026 09:31:00 55 regular | 11/5/2026 09:32:00 42 regular', said(w.rows));
  nowFixed = Date.UTC(2026, 10, 5, 22, 0); SIP_UNTIL_MIN = Infinity;   // 17:00
  w = await windowRows('SSO');
  check('hours=all after the close: the after-hours bar is post, the 20:05 bar past the window is out, no IEX bar before the last SIP one',
    said(w.rows) === '11/4/2026 21:00:00 51 overnight | 11/5/2026 03:55:00 52 overnight | 11/5/2026 04:00:00 53 pre | 11/5/2026 09:30:00 54 regular | 11/5/2026 09:31:00 55 regular | 11/5/2026 13:05:00 56 regular | 11/5/2026 16:05:00 57 post', said(w.rows));
  nowFixed = Date.UTC(2026, 10, 27, 20, 0); SIP_DAY = '2026-11-27'; SIP_UNTIL_MIN = 785;   // 15:00 on the day after Thanksgiving, closed at 13:00
  w = await windowRows('SPXL');
  check('hours=all on an early close: the overnight from Thanksgiving evening, 13:05 already after hours',
    said(w.rows) === '11/26/2026 21:00:00 51 overnight | 11/27/2026 03:55:00 52 overnight | 11/27/2026 04:00:00 53 pre | 11/27/2026 09:30:00 54 regular | 11/27/2026 09:31:00 55 regular | 11/27/2026 13:05:00 56 post', said(w.rows));
  nowFixed = Date.UTC(2026, 10, 5, 18, 30); SIP_DAY = '2026-11-05'; SIP_UNTIL_MIN = Infinity;
  globalThis.__sipDown = true;
  w = await windowRows('SQQQ');
  check('hours=all with the SIP feed refused: the IEX bars of the window alone', w.res.headers.get('X-Source') === 'alpaca' && said(w.rows) === '11/5/2026 09:30:00 41 regular | 11/5/2026 09:31:00 41.5 regular | 11/5/2026 09:32:00 42 regular', said(w.rows));
  globalThis.__alpacaDown = true;
  w = await windowRows('SOXS');
  check('hours=all with Alpaca down: Yahoo\'s pre-market to after hours, the 16:00 bar after hours', w.res.headers.get('X-Source') === 'yahoo' && w.rows.map(r => `${r.stamp.split(' ')[1]} ${r.session}`).join(' | ') === '09:30:00 regular | 09:31:00 regular | 09:32:00 regular | 16:00:00 post | 16:10:00 post', said(w.rows));
  globalThis.__alpacaDown = false; globalThis.__sipDown = false;
  // The window's trading day, as the JSON names it.
  const windowDayAt = async (symbol, utc) => { nowFixed = utc; return (await (await call(`/bars/${symbol}?range=1d&interval=5m&hours=all`, { origin: site, env: KEYS })).json()).day; };
  const days = [
    ['Thursday 20:30, the break: Thursday', 'PSQ', Date.UTC(2026, 10, 6, 1, 30), '2026-11-05'],
    ['Thursday 21:30: Friday', 'QID', Date.UTC(2026, 10, 6, 2, 30), '2026-11-06'],
    ['Saturday noon: Friday', 'BRKB', Date.UTC(2026, 10, 7, 17, 0), '2026-11-06'],
    ['Sunday 22:00: Monday', 'GLD', Date.UTC(2026, 10, 9, 3, 0), '2026-11-09'],
    ['the evening before Thanksgiving, 21:30: Wednesday still', 'SOXX', Date.UTC(2026, 10, 26, 2, 30), '2026-11-25'],
    ['Thanksgiving evening, 21:30: Friday', 'SOXL', Date.UTC(2026, 10, 27, 2, 30), '2026-11-27'],
  ];
  for (const [name, symbol, utc, want] of days) { const got = await windowDayAt(symbol, utc); check('hours=all window day, ' + name, got === want, got); }
  r = await call('/bars/TQQQ?range=5d&interval=5m&hours=all', { origin: site });
  check('hours=all with a range other than 1d: 400', r.status === 400);
  r = await call('/bars/TQQQ?hours=some', { origin: site });
  check('hours other than regular or all: 400', r.status === 400);
}
console.log(failed ? failed + ' check(s) failed' : 'all checks passed');
process.exit(failed ? 1 : 0);
