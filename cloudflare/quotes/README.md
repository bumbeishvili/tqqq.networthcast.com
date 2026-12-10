# Live-price proxy (Cloudflare Worker)

The site's price history is committed to git by the GitHub Action. This worker serves the part that should not be committed hourly: each fund's latest price and today's intraday bars, read from Yahoo's chart endpoint (which sends no CORS header, so the page cannot call it itself), cached for a minute at the edge.

## Routes

| route | answer |
| --- | --- |
| `GET /quotes` | `{ fetchedAt, quotes: { TQQQ: { price, prevClose, changePct, time, open, high, low, volume }, ... } }` for the thirteen funds in `SYMBOLS` |
| `GET /quotes?symbols=TQQQ,SOXL` | the same for a subset |
| `GET /bars/TQQQ?range=1d&interval=1m` | `{ symbol, range, interval, timezone, bars: [{ t, o, h, l, c, v }] }`; `range` 1d with 1m or 5m bars, 5d with 5m |
| `GET /bars/TQQQ?range=1d&interval=1m&format=tsv` | the same bars in the layout of `data/intraday/tqqq-today-1m.tsv` (`Date Open High Low Close Volume`, the bar's open time in New York as `M/D/YYYY HH:MM:SS`, regular session 09:30-15:59 only, four decimals, integer volume): today's session for the intraday page, at most a minute old. Outside market days it is the last session, as the committed file is. |
| `GET /bars/TQQQ?range=1d&interval=1m&format=tsv&hours=all` | the latest trading day's 23 hours instead (`hours=all` goes with `range=1d`, as JSON or TSV): from 21:00 on the evening before, when the overnight session opens, to 20:00, when after hours ends, with a seventh column `Session` (`overnight`, `pre`, `regular`, `post`; JSON bars carry `session`, and the JSON names the trading `day`). The trading day is the next one from 21:00 on the evening before it, else the latest one (all weekend, on a holiday and from 20:00 to 21:00). The bars are Alpaca's consolidated (SIP) feed, which the free plan serves up to 15 minutes back, then the IEX feed's after the last SIP bar; IEX trades from 08:00 to 17:00 only, so outside those hours the last 15 minutes are missing. Yahoo's chart with extended hours (no overnight) when both Alpaca calls fail. |

Bars come from Alpaca's IEX feed when the worker holds the keys (`X-Source: alpaca` on the response; 1d is the latest session, 5d the last five), from Yahoo otherwise or when Alpaca fails (`X-Source: yahoo`). IEX's volume is IEX's share of the day, not the consolidated tape; the intraday page does not read it.

The intraday page (`experiments/tqqq-intraday.html`) reads today's session from this TSV route once its `QUOTES_PROXY` constant holds the deployed URL; until then it reads the committed file the hourly pipeline writes.

During the regular session (below) the price and time come from Alpaca's IEX feed (one call for every symbol; official, real-time on the free plan) when the worker holds the keys `ALPACA_API_KEY` and `ALPACA_API_SECRET`, which the deploy workflow uploads from the repository's secrets; such a quote carries `source: "alpaca"` and `yahooTime`. Yahoo still frames it: prior close, day range, and the official close outside the session.

When Alpaca is unavailable and Yahoo's trade time is more than three minutes old during New York session hours (its whole US feed froze for over an hour on 2026-11-05), the quote is refetched from Nasdaq's public quote feed and carries `source: "nasdaq"` with `yahooTime`; if Nasdaq cannot answer, the Yahoo quote comes back with `stale: true`. A fresh quote has no `source` field.

The regular session is a trading day's open to its close from Alpaca's market calendar (`/v2/calendar` on its trading API, same keys, kept six hours): a holiday has none, an early close ends at 13:00. Without the keys or when the calendar fails, every weekday counts, 09:30-16:00. The answer says which: `calendar: "alpaca"` or `"weekdays"`.

Outside the regular session a quote also carries `extended: { session, price, time, changePct }` when the fund has printed in the pre-market (`session: "pre"`, 04:00 to the open), after hours (`"post"`, the close to 20:00) or overnight (`"overnight"`, 20:00-04:00, the Blue Ocean session on the nights before a trading day): the latest such print, its time, and its change against the regular `price`, which stays the session's close. Pre-market and after-hours prints are the last bar of Yahoo's chart with extended hours, classified by the bar's New York clock, and stand until a regular session opens after them (so Thursday's after-hours print is still there after midnight, Friday's all weekend, and Wednesday's all Thanksgiving, as Yahoo's own page shows it; a bar from before the latest open is a lagging feed and no print). The overnight print is the chart meta's `fulldayPrice`, which has no bars and no time, so it carries the time the proxy read it, and is read only on the nights that session runs. A `fulldayPrice` equal to the regular close is no print: some funds keep it at the close all night (on 9 Dec 2026 SOXL and SOXS showed Tuesday's close at 02:20 New York while SOXL traded 5% lower). Overnight, those funds take the latest 1-minute bar since 20:00 on Alpaca's consolidated (SIP) feed instead, timed at the bar's end (the free plan serves it 15 minutes behind) and marked `source: "alpaca"`; without the keys or that bar, the after-hours print stands. In the pre-market `fulldayPrice` is the print too when the chart holds no bar of that pre-market: on 27 Nov 2026, the day after Thanksgiving, Yahoo's chart still ended at Wednesday 19:55 at 09:00 while the funds traded. A fund without such a print has no `extended` field. The site's header says "(after hours)" or "(pre-market)" with that time, the signal chart's price lines name the print under their label, the main chart's end-label badges (and the desktop widget's portfolio badge) give each strategy's move from the close to the prints instead of the session's change, and the intraday page pulses the print at its chart's start.

`prevClose` is Yahoo's prior close on Yahoo's current adjustment basis. A page overlaying `price` on the committed files should compare `prevClose` with its own last close first: a gap of more than a few percent means the files are on another basis (a split, as SOXX on 2026-11-05) and the overlay has to wait for the refreshed files. When Yahoo reports a split in the requested range the quote carries `splitToday`.

## Who may call it

Pages on `https://tqqq.networthcast.com`, and pages served from `localhost` or `127.0.0.1` on any port. Any other `Origin`, and a request without one, gets `403` and no CORS header, so no other site's page can read or trigger it. The `Origin` header is a browser promise, so a script can send any value: this is a gate for web pages, not authentication. The upstream load is bounded by the cache (one Yahoo call per symbol per minute per edge location) and by the symbol allowlist. Edit `ORIGINS` and `SYMBOLS` at the top of `src/worker.mjs` to change either.

## Deploy

Automatic: a push to `main` that touches `cloudflare/quotes/**` runs `.github/workflows/deploy-quotes-proxy.yml`, which checks the handler in Node (offline, no Yahoo calls) and deploys with Cloudflare's wrangler action. The hourly data commits never touch this folder, so they never trigger it. The workflow needs two repository secrets (GitHub: Settings → Secrets and variables → Actions):

| secret | where it comes from |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → the "Edit Cloudflare Workers" template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → the Account ID in the right-hand column |
| `ALPACA_API_KEY`, `ALPACA_API_SECRET` | already present for the data workflow; uploaded to the worker as secrets by the deploy |

The first deploy prints the `https://tqqq-quotes.<account>.workers.dev` URL in the workflow log; it stays the same afterwards. "Run workflow" on the Actions page deploys without a push.

By hand, once logged in:

```
cd cloudflare/quotes
npx wrangler login        # once, opens the browser
npx wrangler deploy       # prints https://tqqq-quotes.<account>.workers.dev
```

Free plan: 100,000 requests a day, which at one call a minute per open tab is about 70 tabs open all day. For a hostname on the networthcast.com zone, see the `routes` line in `wrangler.toml`.

## Test

Without an account, the handler runs in Node against the real Yahoo endpoint:

```
node cloudflare/quotes/test.mjs
```

With wrangler, the worker runs in the real runtime locally:

```
npx wrangler dev --port 8787
curl -H "Origin: http://127.0.0.1:5500" "http://127.0.0.1:8787/quotes?symbols=TQQQ"
curl -i -H "Origin: https://elsewhere.example" "http://127.0.0.1:8787/quotes"   # 403
```

A deployed worker answers the same `curl` lines on its workers.dev URL. The address bar sends no `Origin`, so it shows the 403 by design.
