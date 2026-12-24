# tqqq.networthcast.com

Backtests for TQQQ and related funds on daily prices rebuilt back to 1953.

Live: https://tqqq.networthcast.com

**Library.** Search, then Try puts a strategy on the chart.

![Searching the strategy library and adding a strategy to the chart](images/readme-library.gif)

**Chart.** ⌘ + scroll zooms the period, ⌘ + drag slides it, double-click resets it.

![Zooming and sliding the period on the main chart](images/readme-chart.gif)

**Settings.** Each dropdown shows what every value would have made.

![A settings dropdown with a bar for each value, then a pick](images/readme-settings.gif)

**Fit.** Each combination of settings tried is a dot: CAGR up, max drawdown across.

![The settings map filling with dots](images/readme-map.gif)

**Signal chart.** The rule lines on the price, and each trade where its rule fired.

![Hovering and zooming the signal chart](images/readme-signal.gif)

**Analytics.** Every start year by years held, coloured against a baseline.

![Hovering the analytics grid](images/readme-analytics.gif)

**[Intraday](experiments/tqqq-intraday.html).** Every session's 5-minute path since 2016, with filters.

![Hovering, measuring and filtering intraday paths](images/readme-intraday.gif)

**[Strategy tree](strategy-tree.html).** Library strategies combined up to three deep, 2010–2025. A click on a box adds that combination to the simulator.

**[Desktop widget](widget/README.md).** Today's intraday path and a strategy's signal chart.

![The desktop widget](images/readme-widget.png)

## Run it

Static files: serve the repo root (`python3 -m http.server`) and open `index.html`.

## Layout

| Path | |
|---|---|
| `index.html`, `js/`, `styles.css` | The site. Vercel serves `main`. |
| `data/` | Price, rate and intraday series ([data/README.md](data/README.md)) |
| `experiments/` | The intraday page |
| `widget.html`, `widget/` | The desktop widget |
| `manifest.webmanifest`, `sw.js` | The installable app. `sw.js` stays at the root. |
| `scripts/` | Data updaters |
| `tests/` | Node checks |
| `research/` | Notes and scripts behind the library |
| `old/v1/` | The first version. Old share links redirect there. |

## Data

```bash
python3 -m venv .venv && .venv/bin/pip install yfinance
.venv/bin/python3 scripts/update_data.py                  # prices
.venv/bin/python3 scripts/update_data.py --refresh-rates  # FRED: short rates, NFCI, Baa spread
```

`--rebuild` and the `--<fund>-history` flags rebuild series from scratch: [data/README.md](data/README.md).

[update-data.yml](.github/workflows/update-data.yml) refreshes prices and intraday bars hourly on weekdays, 09:30–17:30 ET, and commits what changed.
