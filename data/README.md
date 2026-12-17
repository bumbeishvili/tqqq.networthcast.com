# Long-history price data for TQQQ, QLD, QQQ, SPY, SSO, SPXL, SQQQ, PSQ, QID, GLD, SOXL, SOXX, SOXS, and BRK.B

Daily closing prices for thirteen ETFs and Berkshire Hathaway's Class B share, going back decades before any of them existed, plus the short-term interest rate series the reconstruction runs on. These files feed the [Strategies Simulator](https://tqqq.networthcast.com). They're published here so you can run your own backtests without redoing the synthesis.

## ETF launch dates

- **SPY** — January 1993
- **QQQ** — March 1999
- **SSO** (2× S&P 500, ProShares Ultra S&P500) — June 2006
- **QLD** (2× Nasdaq-100, ProShares Ultra QQQ) — June 2006
- **PSQ** (−1× Nasdaq-100, ProShares Short QQQ) — June 2006
- **QID** (−2× Nasdaq-100, ProShares UltraShort QQQ) — July 2006
- **SPXL** (3× S&P 500, Direxion Daily S&P500 Bull 3x) — November 2008
- **TQQQ** (3× Nasdaq-100) — February 2010
- **SQQQ** (−3× Nasdaq-100, ProShares UltraPro Short QQQ) — February 2010
- **GLD** (SPDR Gold Shares, gold bullion) — November 2004
- **SOXL** (3× semiconductors, Direxion Daily Semiconductor Bull 3X) — March 2010
- **SOXX** (iShares Semiconductor ETF, 1×) — July 2001
- **SOXS** (−3× semiconductors, Direxion Daily Semiconductor Bear 3X) — March 2010
- **BRK.B** (Berkshire Hathaway Class B, a stock; `brkb` in the app) — May 1996

Everything before a fund's launch date is reconstructed. The script walks the longer-lived index backward from launch day, applying the same daily arithmetic the fund itself runs on: leverage, expense ratio, financing cost on the borrowed leg, swap-counterparty spread. What comes out is a continuous "what it would have looked like" series. None of it happened, because the funds didn't exist. It is what the math says their daily prices would have done given the underlying index and the short-term rates of each era.

> **The price files start January 2, 1953.** `synthetic-soxl.tsv` and `synthetic-soxx.tsv` began on May 4, 1994, the first day of the semiconductor index they are built from, until November 10, 2026; their rows before that day now come from a stand-in for the index (see their rows in the table below). The rate files go back further; `short-rates.tsv` starts in 1934. 1953 is where daily data gets clean, since the NYSE ran Saturday sessions before then. That start date lives in the committed TSVs themselves. `scripts/update_data.py` has no trimming step, and its daily refresh copies whatever pre-IPO prefix is already on disk.

## "How do you approximate TQQQ before it existed?"

The most-asked question about this dataset. The copy-paste answer:

> **Short version: the real Nasdaq-100 history with TQQQ's actual daily costs applied.** TQQQ delivers 3× the index's *daily* move. For each day before the fund existed, take that day's index return, multiply by 3, and subtract the running costs: the 0.88%/yr management fee, plus interest on the borrowed 2× at that day's real short-term rate + 0.65% swap spread. The interest is the larger cost. At 1980s rates it ran 15–35 percentage points a year, and that drag is what a plain "3× the index" backtest misses.
>
> Underlying data, era by era:
>
> - **2010 → now:** real TQQQ prices (Yahoo Finance). No reconstruction.
> - **1999–2010:** real Nasdaq-100 including dividends. Checked within 0.2%/yr against Nasdaq's official total-return index (XNDX, on FRED).
> - **1985–1999:** real Nasdaq-100, price-only (Yahoo `^NDX`). Dividends are missing, so a 3× fund runs about 2%/yr light.
> - **1971–1985:** the Nasdaq-100 didn't exist yet. This stretch comes from Stooq's back-extension, which matches the real Nasdaq Composite (FRED) within 0.01%/yr over the full 14 years, so it is the measured Composite carrying an NDX label.
> - **1953–1971:** no Nasdaq index of any kind existed. This part is Stooq's own construction, undocumented, with nothing real to check it against. Treat it as a hypothetical.
> - **Interest rates for the financing cost:** Fed Funds daily from 1954, 3-month T-bills back to 1934 (both FRED).
>
> Sanity check: the same formula run from 2010 onward tracks the real fund. That overlap is what calibrated the 0.65% swap spread.

## The files

| File | Real history starts | Synthesized portion |
| --- | --- | --- |
| **synthetic-qqq.tsv** | March 10, 1999, when QQQ launched. Real dividend-adjusted Yahoo Finance data from there on. | Before 1999, built from the Nasdaq-100 index (`^NDX`) minus QQQ's 0.20 %/yr expense ratio. No financing cost; QQQ is not leveraged. |
| **synthetic-qld.tsv** | June 21, 2006, when QLD (ProShares Ultra QQQ, 2×) launched. | Pre-2006: `(1 + 2 × NDX_daily − 1 × (short_rate + 0.50%)/yr − 0.95%/yr expense)`. 1999–2006 uses derived NDX-TR; before 1999 it falls back to price-only `^NDX`. |
| **synthetic-tqqq.tsv** | February 11, 2010, when TQQQ launched. | Pre-2010: `(1 + 3 × NDX_daily − 2 × (short_rate + 0.65%)/yr − 0.88%/yr expense)`. For 1999–2010 the underlying is derived NDX-TR (real Nasdaq movement plus actual dividends). Before 1999 it falls back to price-only `^NDX`, since dividend data doesn't reach that far. |
| **spy.tsv** | January 29, 1993, when SPY launched. | 1988–1993 uses the real S&P 500 Total Return index (`^SP500TR`). Before 1988 it falls back to plain `^GSPC`, since `^SP500TR`'s Yahoo history starts 1988-01-04. No financing cost; SPY is not leveraged. |
| **synthetic-sso.tsv** | June 21, 2006, when SSO (ProShares Ultra S&P500, 2×) launched. | Pre-2006: `(1 + 2 × SP500_daily − 1 × (short_rate + 0.50%)/yr − 0.87%/yr expense)`. 1988–2006 uses real `^SP500TR`, earlier years price-only `^GSPC`. |
| **synthetic-spxl.tsv** | November 5, 2008, when SPXL (Direxion Daily S&P500 Bull 3x) launched. | Pre-2008: `(1 + 3 × SP500_daily − 2 × (short_rate + 0.50%)/yr − 0.95%/yr expense)`. 1988–2008 uses real `^SP500TR`, earlier years price-only `^GSPC`. |
| **synthetic-sqqq.tsv** | February 11, 2010, when SQQQ launched. | Pre-2010 uses the inverse model `(1 − 3 × NDX_daily + 4.028 × short_rate/yr − 1.537 %/yr)`. An inverse fund borrows nothing. It is short 3 units and sits on (1+L)=4 units of cash *earning* the short rate. Both coefficients are fitted against real SQQQ 2010–2026: the rate slope came out 4.028 against a theoretical 4.0, and the −1.537 %/yr intercept covers the 0.95 % fee plus swap spread and slippage. Replayed forward from launch, the model tracks the real fund to within −6.4 % / +1.9 % cumulative over 16.5 years. |
| **synthetic-gld.tsv** | November 18, 2004, when GLD launched. | Before 2004: gold's own daily price minus GLD's 0.40 %/yr expense ratio, on the same trading days as the other files. Gold prices by stretch: Yahoo gold futures (`GC=F`) from August 30, 2000; the Bundesbank's daily Frankfurt Stock Exchange fixing (DM per kg, converted at that day's Frankfurt DM/USD rate) from June 18, 1968 to December 30, 1998; monthly London prices (World Bank Pink Sheet from 1960, Timothy Green's yearly averages before, via datahub's public-domain `gold-prices` file) for 1953 to June 1968 and 1999 to August 2000. Each month's price sits on the 15th, with a straight line in log price between, so those two stretches have no daily swings. Gold was pegged near $35 an ounce until 1968. Checks: the Frankfurt fixing in dollars lands within 0.2% of the World Bank monthly London price on the median month (1968–1998, 367 months), and gold futures ran 0.48 pp/yr above real GLD over 2004–2026, close to GLD's fee. The LBMA's daily London fix would be the better source for 1968–2000, but its site blocks scripted downloads and FRED dropped its copy in 2022. |
| **synthetic-soxl.tsv** | March 11, 2010, when SOXL (Direxion Daily Semiconductor Bull 3X) launched. | May 4, 1994 to March 10, 2010: the PHLX Semiconductor index (Yahoo `^SOX`, price-only) walked backward at 3×: `(1 + 3 × SOX_daily − 2 × (short_rate − 1.81%)/yr − 0.75%/yr expense)`. The −1.81 %/yr is an effective spread fitted on March 2010 to May 2021, the years SOXL tracked `^SOX` before moving to the ICE Semiconductor Index: it nets the swap spread against the dividends the price-only index leaves out (about 1 %/yr for semiconductors, 3 pp at 3×). Replayed forward over that window, the formula lands on the real fund's end value, with a median daily error of 0.105 % and a worst rolling year of 17.6 %; at a spread of 0 it runs 3.6 pp/yr light. **January 2, 1953 to May 3, 1994:** no semiconductor index has daily history before `^SOX`, so the index is stood in for by Ken French's "Chips" industry portfolio (CRSP's value-weighted daily return of every listed US electronic-equipment company, SIC 3622, 3661–3666, 3669–3679, 3810, 3812, semiconductors being 3674; dividends and delisted companies included; daily from 1926) with each day's return multiplied by 1.15, the index's daily beta to it where both exist (1.17 over 1994–2001, 1.10 over 2001–2010, 1.04 over 2010–2021, 1.15 since; daily R² 0.79–0.91), then put through the same 3× formula. This stretch is rough. Over 1994–2001 the stand-in ran 4.5 pp/yr under the index at 1×; over 1985–1994 French's series ran 4.5 pp/yr over a real semiconductor fund (Fidelity Select Electronics, monthly correlation 0.905); at 3× such a gap is three times as large. The stand-in is also calmer than semiconductors were (20–24 %/yr against 27 % for the Fidelity fund), so the 3× decay is understated, and before about 1960 the industry is radio, television and electrical-equipment makers. Checks and scripts: `research/soxl-history/`. |
| **synthetic-soxx.tsv** | July 13, 2001, when SOXX (iShares Semiconductor ETF) launched. Real dividend-adjusted Yahoo Finance data from there on. | May 4, 1994 to July 12, 2001: the PHLX Semiconductor index (`^SOX`) less SOXX's 0.35 %/yr expense ratio, no financing. The index is price-only, so the prefix runs about 1 %/yr light. January 2, 1953 to May 3, 1994: the same stand-in for the index as SOXL's (French's Chips industry × 1.15), less the fee, with the same caveats. SOXX is the 1× leg of the SOXL rule in the library's SOXL, TQQQ VS QQQ, Mon Turns strategy (SOXL's lead over SOXX), as QQQ is of TQQQ vs QQQ. |
| **synthetic-soxs.tsv** | March 11, 2010, when SOXS (Direxion Daily Semiconductor Bear 3X) launched. Real dividend-adjusted Yahoo Finance data from there on, through ten reverse splits. | Before launch: the same semiconductor index as SOXL's (`^SOX` from May 4, 1994, French's Chips industry × 1.15 before), walked backward by the inverse model `(1 − 3 × SOX_daily + 4 × short_rate/yr − 7.30 %/yr)`. The fund is short 3 units and earns the short rate on 4 units of cash. The −7.30 %/yr is the drag at which the model, replayed over March 2010 to May 2021 (the years SOXS tracked `^SOX`), ends level with the real fund: median daily error 0.115 %, widest gap on the way 4.4 %. It is larger than SQQQ's because the index is price-only (a short pays the dividends, about 3 pp/yr at −3×) and semiconductor swaps cost more; SOXL and SOXS together lost 6.2 %/yr in those years against 3.4 %/yr for TQQQ and SQQQ. The cash multiple is held at the theoretical 4: rates sat near zero for most of the window, so the regression's slope (4.58) says little. The price walked back to 1953 is astronomically large (7.9e27), as SQQQ's is: only its day-to-day moves mean anything. `--soxs-history` prints the fit each time it runs. |
| **synthetic-psq.tsv** | June 21, 2006, when PSQ (ProShares Short QQQ) launched. Real dividend-adjusted Yahoo Finance data from there on. | Before launch: the Nasdaq-100 walked backward by the inverse model `(1 − 1 × NDX_daily + 2 × short_rate/yr − 0.978 %/yr)`. The index is the QQQ file's daily return with QQQ's 0.20 %/yr fee added back: the total-return index from QQQ's March 1999 launch, the price-only `^NDX` the QQQ prefix was built from before it (the index SQQQ's two phases use). The cash multiple is theory's L + 1 (the regression over June 2006 to October 2026 gives 1.950); the −0.978 %/yr is the drag at which the model, replayed over those years, ends level with the real fund (PSQ's fee is 0.95 %): median daily error 0.043 %, widest gap on the way 4.5 %. `--psq-history` prints the fit each time it runs. |
| **synthetic-qid.tsv** | July 13, 2006, when QID (ProShares UltraShort QQQ) launched. Real dividend-adjusted Yahoo Finance data from there on, through its reverse splits. | Before launch: the same index at −2×, `(1 − 2 × NDX_daily + 3 × short_rate/yr − 1.385 %/yr)`: the regression over July 2006 to October 2026 gives a cash multiple of 2.891 against theory's 3; the drag is the level one, median daily error 0.064 %, widest gap 10.7 %. The price walked back to 1953 is large (3.2e9): only its day-to-day moves mean anything. `--qid-history` prints the fit each time it runs. |
| **synthetic-brkb.tsv** | May 9, 1996, when Berkshire Hathaway issued its Class B shares. Real Yahoo Finance data (`BRK-B`) from there on; Berkshire pays no dividend, so the close is the whole return. Split 50-for-1 on January 21, 2010 (in `splits.tsv`). | March 17, 1980 to May 8, 1996: the Class A share's daily closes (`BRK-A`, Yahoo's history starts there) walked back from B's first close. A B share was 1/30 of an A share until 2010 and is 1/1500 since, so A's moves are B's; on B's first day it closed at $23.20 against A / 1500 = $23.33. Before 1980 there are no published daily prices. The shareholder letter's table "Annual Percentage Change in Per-Share Market Value of Berkshire" (the 2023 letter, page 16) gives one price a year from September 1964: each period ends on its price, and between two of them each day moves as `spy.tsv` did that day plus one steady drift that lands the period on its price. The letter's periods: 1965 and 1966 end on September 30, 1967 runs 15 months to December 31, the rest are calendar years. Before September 1964 the S&P's daily moves alone. So before 1980 only the yearly prices are Berkshire's; the days between them are the S&P's shape, and a fall inside a year is the S&P's, not Berkshire's. The letter's changes for 1981–1985 match the A share's own year-end closes to the tenth of a percent, which is how the letter's price was checked against the A share. `--brkb-history` prints that check each time it runs. |
| **fed-funds-effective.tsv** | Daily, July 1, 1954 onward. | None. FRED series `DFF`. Supplies the financing cost on the leveraged leg from 1954. |
| **t-bill-3mo.tsv** | Monthly, January 1934 onward. | None. FRED series `TB3MS`. The pre-Fed-Funds-market short-rate proxy for 1934–1953. |
| **short-rates.tsv** | Daily, January 2, 1934 onward. | Derived: `DFF` where it exists, `TB3MS` forward-filled where it doesn't. The only rate file the synthesis reads. Since November 28, 2026 the strategies read it too, as `data.shortRate` (percent a year; each day's rate is used from the next trading day, since the Fed publishes it the next morning), and the daily cron adds the newest Fed Funds days to `fed-funds-effective.tsv` and rebuilds this file from it. |
| **nfci.tsv** | Weekly, January 8, 1971 onward. | None. FRED series `NFCI` — the Chicago Fed National Financial Conditions Index, a 105-input composite where above 0 means tighter-than-average conditions.  It feeds the NFCI-credit-veto strategy in the app, which aligns it to trading days with a 7-day publication lag. **Rows are written once and never rewritten** (since November 10, 2026). The Chicago Fed re-estimates the whole history every week: the week of April 3, 2020 read 0.07 when published, 0.34 in 2022, 0.51 in April 2025 and 0.31 in November 2026, and a file replaced from FRED each week let a backtest's past credit-veto days move with the vintage (on the April 2025 file the NFCI veto + Turnaround Monday strategy showed 82.6 % a year for 2010–2025 instead of 88.0 %). So from May 20, 2011, the first reading the index was published live with, each row is the value as first published, read from ALFRED as it stood on the Friday the app starts using it (803 of 807 on the Friday after the week's end; the other four came out one or two weeks late, around Hurricane Sandy in 2012 and the year-end holidays of 2019 and 2022); before that the rows are FRED's history as of November 10, 2026. The daily cron (failure-tolerant) and `--refresh-rates` only add the weeks after the file's last row. No first-published reading since 2011 is above 0.07. |
| **baa-spread.tsv** | Daily, January 2, 1986 onward. | None. FRED series `BAA10Y`: Moody's seasoned Baa corporate bond yield less the 10-year Treasury constant-maturity yield, in percentage points. A credit-stress gauge the strategies read as `data.baaSpread`, each day's reading used from the next trading day. Days FRED leaves blank (holidays) have no row. The daily cron and `--refresh-rates` add the days after the file's last row. Chosen over the ICE BofA high-yield spread (`BAMLH0A0HYM2`) on November 28, 2026 because FRED now serves only that series' last three years. |
| **splits.tsv** | Every split of every fund: `Fund`, `Day`, `Split` (`3-for-1`, `1-for-5 reverse`), `Noted`. 43 rows from Yahoo's list as of November 24, 2026. | None. The price files are already adjusted for every split in it. The daily refresh adds a row when it meets a new split, and that run's commit subject starts with `SPLIT`, for example `SPLIT SOXX 3-for-1 (2026-11-05). Refresh market data …`. See "Splits and dividends" under Auto-refresh. |

Yahoo's `^NDX` history starts in 1985, which is also when the Nasdaq-100 index itself began. `scripts/update_data.py` reaches further back by merging a local `^ndx_d.csv` from Stooq, and **that file is not committed to this repo**. Without it, `read_ndx_csv()` returns nothing and a from-scratch `--rebuild` stops where Yahoo stops. The 1953-onward history in the committed TSVs was generated while the CSV was present.

The pre-1985 prefix splits into two very different stretches. **1971–1985 is real data in disguise**: checked against the actual Nasdaq Composite (FRED series `NASDAQCOM`, daily from the index's first day in February 1971), the Stooq reconstruction tracks it to within 0.01 pp/yr CAGR over the full 14 years and never diverges more than 0.3% over any rolling year — it is effectively the measured Composite wearing an NDX label. **Before 1971 no Nasdaq index of any kind existed** (the market traded OTC), so the 1953–1971 stretch is Stooq's own undocumented construction with nothing real to check it against. Read that stretch, and only that stretch, as a rough hypothetical.

## Daily highs and lows

`qqq-hl.tsv`, `tqqq-hl.tsv` and `spy-hl.tsv` hold each day's high, low and close (`Date	High	Low	Close`). The app reads a row's high and low as ratios to the row's close and applies them to the price file's close, so a difference in dividend adjustment between the files can't shift them.

| File | Real bars start | Before that |
| --- | --- | --- |
| **qqq-hl.tsv** | March 10, 1999 | From October 1, 1985: the Nasdaq-100's own daily bars (Yahoo `^NDX`). |
| **tqqq-hl.tsv** | February 11, 2010 | From October 1, 1985: derived from QQQ's bars. A daily 3× fund is worth its prior close × (1 + 3 × QQQ's move since QQQ's prior close), less the day's costs, so it reaches its high when QQQ reaches its high. The day's costs come from the two price files' closes. Checked over February 12, 2010 to November 3, 2026, where both funds have real bars: within 0.04% of TQQQ's real high and low on the median day, and within 0.23% on 95% of days. |
| **spy-hl.tsv** | January 29, 1993 | Nothing yet. |

No file has a high or low before October 1985. Yahoo's Nasdaq Composite (`^IXIC`) bars before late 1984 repeat the close, so there is no intraday range to use. On a day with no high or low, the app's Turnaround Monday rule compares with the prior close instead.

## Daily opening prices

`opens.tsv` has one row a day and one column a fund. Each cell is the fund's open as a percent over (+) or under (-) the same day's close, from real bars only, so it needs no split or dividend adjustment: the open is the price file's close × (1 + cell / 100).

For a day before a leveraged fund's first real open, the app works it out from the fund it follows: the prior close plus that fund's overnight move × the leverage. On January 4, 2016 to December 16, 2026, where both are known, the worked-out open is within 0.05% of the real one on the median day for the Nasdaq and S&P funds, and within 0.23% for SOXL and SOXS. A day with no open in either fund has none, and a strategy set to trade at an open then trades at that day's close.

## The financing-cost correction

A 3× ETF holding $1 of investor NAV produces $3 of index exposure. It borrows the other $2 from a bank through a total-return swap and pays interest on that $2 every day. Its own $1 of collateral earns roughly the same short rate, so the two partly cancel:

```
financing_drag_daily ≈ (L − 1) × short_rate_daily
                     = 2 × short_rate_daily   (for L=3, i.e. TQQQ)
```

None of this appears in the published expense ratio. ProShares lists 0.88 %/year for TQQQ, which is the management fee on its own. At any non-zero short rate the financing term is the larger of the two. Measured against real TQQQ from 2010 on:

- Regressing (naive synthesis − real TQQQ) on the Fed Funds rate over 16 years gives slope **1.998** and R² **0.97**. Theory predicts exactly 2.0.
- 2023, Fed Funds at 5 %: real TQQQ came in **11.3 percentage points** below a synthesis with no financing term, against a predicted 2 × 5 % = 10 %.
- 2010–2015, Fed Funds near zero: drag of about 1.3 %/year.

Skip the correction and a pre-2010 backtest runs optimistic wherever rates were high. Fed Funds sat between 7 % and 19 % through the 1970s and early 80s, which costs TQQQ 15–35 percentage points a year to financing alone.

## Swap-counterparty spread

The model above has the fund paying Fed Funds × (L−1). No counterparty actually lends at Fed Funds. They lend at Fed Funds plus a spread covering their risk premium and desk margin.

TQQQ's and SOXL's spreads are calibrated against their own funds: regress the no-spread synthesis against the real fund, then take the spread that closes the residual to about zero over the fitting window. QLD, SSO and SPXL carry TQQQ's result across by leverage tier, and have never been regressed against their own funds.

| ETF | Leverage | TER (mgmt fee) | Spread used | Basis |
|---|---|---|---|---|
| **QLD**  | 2× (NDX) | 0.95 % | 0.50 %/yr | estimate; standard ProShares 2× tier, not regressed |
| **SSO**  | 2× (SPX) | 0.87 % | 0.50 %/yr | estimate; mirrors QLD's 2× spread, not regressed |
| **TQQQ** | 3× (NDX) | 0.88 % | 0.65 %/yr | calibrated on 2010–present: the 1.3 pp/yr residual ÷ (L−1) = 2 |
| **SPXL** | 3× (SPX) | 0.95 % | 0.50 %/yr | estimate; S&P 3× swaps assumed tighter than NDX, not regressed |
| **SOXL** | 3× (SOX) | 0.75 % | −1.81 %/yr, effective | calibrated on March 2010–May 2021 against the price-only `^SOX`; negative because it also stands in for the dividends the index leaves out |

## How accurate is the synthesized portion?

Four biases survive the financing-cost correction.

**1. Nasdaq dividends before 1999.** For pre-1999 QQQ, QLD, TQQQ, and SQQQ there is only `^NDX`, which is price-only. The official NDX Total Return index (`^XNDX`) only begins March 4, 1999 — **FRED serves its full daily history free** (series [`NASDAQXNDX`](https://fred.stlouisfed.org/data/NASDAQXNDX); Yahoo lists the symbol but returns no history, and NASDAQ.com's API, NASDAQ Data Link, Stooq, Tiingo, EODHD, and Alpha Vantage all gate it) — so no total-return series reaches before 1999 outside institutional data like CRSP. Dividends contributed 0.690 pp/year to QQQ from its 1999 launch to today, so pre-1999 synthetic QQQ runs about 0.7 %/year light and synthetic TQQQ about 2 %/year (3 × that). SOXL's 1994–2010 prefix is price-only too, but its fitted spread already carries the average dividend gap of 2010–2021; what the fit cannot carry is the index's own drift from the fund's, which reached 17.6 % in the worst rolling year of that window.

**2. S&P dividends before 1988.** SPY, SSO, and SPXL run on price-only `^GSPC` from the files' 1953 start to 1988-01-04. How big that gap is depends on the window you measure `^SP500TR` against `^GSPC` over, because the S&P dividend yield has fallen steadily:

| Window | TR premium |
|---|--:|
| 1988–1990 | 3.97 pp/yr |
| 1988–1993 | 3.70 pp/yr |
| 1988–2000 | 2.92 pp/yr |
| 2000–2010 | 1.82 pp/yr |
| 1988–2026 (full overlap) | 2.30 pp/yr |

The years next to the missing stretch are the ones that apply, and pre-1988 yields were higher still, so **3.7–4.0 pp/year** is the correction for 1953–1988. The full-overlap 2.30 is a floor. Leveraged series run light by L × that. Thirty-five years of every S&P-based series sit under this one, which makes it the largest bias in the dataset by span.

**3. Swap-counterparty spread.** Modeled and applied per the table above. TQQQ's 0.65 %/yr was fitted to absorb the whole measured 1.3 pp/yr residual, so nothing measurable is left over there. QLD, SSO, and SPXL use unregressed estimates. Their residual is unmeasured rather than zero.

**4. Operational drag the spread doesn't capture.** NAV-versus-market price deviation and daily-rebalancing slippage. TQQQ's calibrated spread already swallows whatever this came to over 2010–2026. For the other three it sits inside the gap their estimated spreads fail to close, and nobody has measured that gap.

Net direction on TQQQ before 2010, against what real TQQQ would have done had it existed:

- **Low-rate eras** (mid-1950s): flat to slightly light. The dividend gap outweighs the small operational drag.
- **Moderate-rate eras** (most of the history): 1–3 pp/year high.
- **High-rate eras** (1970s–80s): the rate effect is corrected now, leaving the operational component at 2–3 pp/year high.

From 2010 (TQQQ, SQQQ, SOXL, SOXS), 2008 (SPXL), 2006 (QLD, SSO, PSQ, QID), 2004 (GLD), 2001 (SOXX), 1999 (QQQ), 1996 (BRK.B; the Class A share's real moves from 1980), and 1993 (SPY) onward the prices are real and dividend-adjusted. Backtests confined to the last 15–30 years carry no synthesis bias at all.

### Checked against official sources (August 2026)

Three independent audits against series this dataset does not use:

- **QQQ vs the official NDX Total Return index** (FRED `NASDAQXNDX`), March 1999 – August 2026: our QQQ series lags XNDX by **−0.208 %/yr** over 27.4 years — QQQ's 0.20 % expense ratio, to within a basis point. The dividend adjustment is verified.
- **synthetic-tqqq 1999–2010 vs an official-XNDX rebuild**: re-running the documented formula on FRED's official total-return index instead of the derived NDX-TR lands within **0.16 %/yr**, worst cumulative divergence 2.3 % across the decade.
- **The pre-1985 prefix vs the real Nasdaq Composite** (FRED `NASDAQCOM`), 1971–1985: CAGR gap **0.01 pp/yr**, no rolling 1-year window diverging more than 0.3 % (details in the section above).

None of these moved anything, which is the point: where the synthesis can be checked against an official series, it matches.

## How to use the data

### Direct download

Fetch any file straight from GitHub:

| File | URL |
| --- | --- |
| QQQ  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qqq.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qqq.tsv) |
| QLD  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qld.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qld.tsv) |
| TQQQ | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-tqqq.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-tqqq.tsv) |
| SPY  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/spy.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/spy.tsv) |
| SSO  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-sso.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-sso.tsv) |
| SPXL | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-spxl.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-spxl.tsv) |
| SQQQ | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-sqqq.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-sqqq.tsv) |
| GLD  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-gld.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-gld.tsv) |
| SOXL | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxl.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxl.tsv) |
| SOXX | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxx.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxx.tsv) |
| SOXS | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxs.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-soxs.tsv) |
| PSQ  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-psq.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-psq.tsv) |
| QID  | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qid.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-qid.tsv) |
| BRK.B | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-brkb.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/synthetic-brkb.tsv) |
| Fed Funds Effective Rate (daily, 1954+) | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/fed-funds-effective.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/fed-funds-effective.tsv) |
| 3-month T-bill (monthly, 1934+) | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/t-bill-3mo.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/t-bill-3mo.tsv) |
| Combined daily short rates (1934+) | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/short-rates.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/short-rates.tsv) |
| Baa − 10-year Treasury spread (daily, 1986+) | [https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/baa-spread.tsv](https://raw.githubusercontent.com/bumbeishvili/tqqq.networthcast.com/refs/heads/main/data/baa-spread.tsv) |

`raw.githubusercontent.com` sits behind a CDN with its own cache TTL and enforces GitHub's unauthenticated rate limit. A client polling it in a tight loop will get stale bytes or a 429. Fetch once a day and cache locally.

### File format

Plain tab-separated, two columns:

```
Date	Close              ← price files (Close column)
1/2/2025 16:00:00	38.93
1/3/2025 16:00:00	40.79
...

Date	Rate               ← rate files (Rate column, value in % per year)
7/1/1954 16:00:00	1.1300
7/2/1954 16:00:00	1.2500
...
```

- One row per trading day, or per month for `t-bill-3mo.tsv`.
- The time is always `16:00:00`, the New York 4 PM close.
- Closes are US dollars. Rates are annual percentages.
- Dates use unpadded `M/D/YYYY`.

## Auto-refresh

`.github/workflows/update-data.yml` fires hourly on weekdays (`30 13-22 * * 1-5`) and gates each fire to 09:00–17:30 ET, so nine runs land per trading day: one at the open, seven through the session, one after the close. Each run executes `scripts/update_data.py` in its default incremental mode and commits `data/*.tsv` only when the bytes changed, which makes holidays a no-op.

Incremental mode touches the **fourteen price files and the three high/low files**, and adds the newest rows of the three signal series the strategies read live: the NFCI weeks, the Fed Funds days (then `short-rates.tsv` is rebuilt from them), the Baa-spread days. It pulls fresh yfinance bars for the post-IPO tail of each ETF, keeps the committed pre-IPO prefix (times whatever factor Yahoo applied to the fund's history since the last run, see below), and contacts FRED only for those three series, each failure-tolerant: a pull that fails leaves that file as committed. The rate files' full re-pull is by hand:

```bash
python3 scripts/update_data.py --refresh-rates      # re-pull DFF + TB3MS from FRED in full, add the newest NFCI and Baa-spread rows
python3 scripts/update_data.py --high-low-history   # rebuild the high/low files' pre-launch rows from the committed price files
python3 scripts/update_data.py --gold-history       # rebuild synthetic-gld.tsv (real GLD plus its gold-price prefix)
python3 scripts/update_data.py --soxl-history       # rebuild synthetic-soxl.tsv (real SOXL plus its 3× ^SOX prefix)
python3 scripts/update_data.py --soxx-history       # rebuild synthetic-soxx.tsv (real SOXX plus its ^SOX prefix)
python3 scripts/update_data.py --soxs-history       # rebuild synthetic-soxs.tsv (real SOXS plus its −3× ^SOX prefix); prints the model's fit
python3 scripts/update_data.py --psq-history        # rebuild synthetic-psq.tsv (real PSQ plus its −1× Nasdaq-100 prefix); prints the model's fit
python3 scripts/update_data.py --qid-history        # rebuild synthetic-qid.tsv (real QID plus its −2× Nasdaq-100 prefix); prints the model's fit
python3 scripts/update_data.py --brkb-history       # rebuild synthetic-brkb.tsv (real BRK.B, the A share before 1996, the letter's yearly prices before 1980); prints the checks
python3 scripts/update_data.py --rebuild            # full re-synthesis; needs ^ndx_d.csv for pre-1985
python3 scripts/update_data.py --split-registry     # add every split Yahoo lists to splits.tsv; run it when a fund is added
```

Only `t-bill-3mo.tsv` lags the price files now (monthly, and read only before 1954). `short-rates.tsv` follows the Fed Funds days the cron adds; before November 28, 2026 it refreshed by hand and trailed the price files by months.

### Splits and dividends

Yahoo re-scales a fund's whole adjusted history when the fund pays a dividend (by about 0.1 %) or splits (by the split's ratio). The refresh handles both in `scripts/split_guard.py`:

- **Dividend.** The reconstructed rows before the fund's launch are multiplied by the same factor Yahoo applied, so the fund's first real day keeps meeting them.
- **Split.** For about a day after a split, Yahoo's history is not in one piece. On SOXX's 3-for-1 of November 5, 2026 it served, in turn, the new price on the old history (a false −68 % day), an unevenly adjusted history, three recent rows back on the old basis (a false +189 % and −70 %), and the right history the next morning. On such a day the refresh keeps the file's own rows before the split day, multiplied once by the split's price factor, and takes only Yahoo's rows from the split day on. It goes back to Yahoo's history when that agrees with the file's again.
- **The mark.** A split is added to `splits.tsv` and named at the start of that run's commit subject.

A split-sized move with no split in Yahoo's list is written as served, with a line in the run's log. `tests/split-guard-replay.py` replays the SOXX day from this repo's history.

Found a bug in the synthesis? Open an issue, or send a PR against `scripts/update_data.py`.

## A note on synthetic backtesting

These are reconstructions. QQQ and TQQQ were not around for most of the market cycles people want to test against, and this is the best available substitute, but read it in that spirit. A strategy that looks great in 1973 or 2000 has a what-if behind it, not a track record.

Absolute CAGRs from pre-2010 backtests carry both dividend gaps above: roughly 2 pp/year on Nasdaq series before 1999, and 3.7–4.0 pp/year × leverage on S&P series before 1988. Both push the same direction for every strategy holding the same underlying, so a ranking of strategies against each other survives much better than any one of their quoted CAGRs.
