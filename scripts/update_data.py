#!/usr/bin/env python3
"""
Fetches daily closing prices for QQQ, QLD, TQQQ, SPY, SSO, SPXL, SQQQ, and
GLD from Yahoo Finance and short-term interest rates from FRED, then writes them
as TSV files consumed by index.html.

Two modes. The default (no flags, what the cron runs) is an incremental
refresh: replace the post-IPO tail of the price TSVs with fresh yfinance
bars, copy the committed pre-IPO synthesized prefix through untouched, and
add the newest rows of the signal series the strategies read live (the NFCI
weeks, the Fed Funds days into short-rates.tsv, the Baa-spread days), each
failure-tolerant. --rebuild runs the full synthesis below. --refresh-rates
on its own re-pulls the three rate files in full and adds the newest NFCI and
Baa-spread rows; nothing else does.
--high-low-history rewrites the high/low files' pre-launch rows (QQQ from
^NDX bars, TQQQ derived from QQQ's) from the committed price files; the
default refresh then copies those rows through like the price files' prefix.

Pre-IPO history is fabricated by walking actual daily index values backward
from each ETF's first real trading day, applying the leveraged-return-minus-
expense formula PLUS the financing-cost correction for leveraged ETFs:

    synth[t-1] = synth[t] / (1 + L × ret − (L-1) × rate_daily − expense_daily)

The (L-1) × rate_daily term reflects the interest cost real leveraged ETFs
pay on the borrowed portion of their notional exposure. Empirically the
naive formula (no rate term) overstates real TQQQ by ≈2 × short_rate per
year — verified by regressing 2010-present naive-vs-real drift against Fed
Funds rate: slope 1.998 (theory predicts exactly 2.0), R² 0.97.

Sources used:

  ^NDX  base series   ← local ^ndx_d.csv (Stooq, back to 1938-01-03), NOT
                          committed to the repo. read_ndx_csv() returns [] when
                          it is absent, so a --rebuild without it reaches only
                          as far back as yfinance ^NDX (1985-10-01). Merged with
                          yfinance ^NDX, which overrides the CSV on overlaps.
  ^GSPC, ^SP500TR, QQQ, QLD, TQQQ, SPY, SSO, SPXL, SQQQ, QQQ-raw  ← yfinance
  DFF  (daily 1954+)  ← FRED  — Fed Funds Effective Rate, the swap-counterparty
                                financing reference for leveraged ETFs
  TB3MS (monthly 1934+) ← FRED — 3-month T-bill, used as the pre-1954 proxy

Synthesis formulas:

  QQQ  pre-1999       ← extended ^NDX                (1× − QQQ expense)
  QLD  pre-1999       ← extended ^NDX                (2× − 1×rate − QLD exp)
  QLD  1999 → 2006    ← derived NDX-TR               (2× − 1×rate − QLD exp)
  TQQQ pre-1999       ← extended ^NDX                (3× − 2×rate − TQQQ exp)
  TQQQ 1999 → 2010    ← derived NDX-TR               (3× − 2×rate − TQQQ exp)
                        = ^NDX × QQQ_adj / QQQ_raw
  SPY  pre-1988       ← ^GSPC, clipped to NDX start  (1× − SPY expense)
  SPY  1988 → 1993    ← ^SP500TR                     (1× − SPY expense)
  SSO  pre-1988       ← ^GSPC                        (2× − 1×rate − SSO exp)
  SSO  1988 → 2006    ← ^SP500TR                     (2× − 1×rate − SSO exp)
  SPXL pre-1988       ← ^GSPC                        (3× − 2×rate − SPXL exp)
  SPXL 1988 → 2008    ← ^SP500TR                     (3× − 2×rate − SPXL exp)
  SQQQ pre-1999       ← extended ^NDX                (inverse model, below)
  SQQQ 1999 → 2010    ← derived NDX-TR               (inverse model, below)
  PSQ, QID pre-2006   ← QQQ's returns + QQQ's fee    (inverse model at -1x, -2x; INVERSE_QQQ)
  GLD  pre-2004       ← daily gold prices            (1× − GLD expense;
                        see gold_history for the sources)

The three ^GSPC fallbacks are clipped to the extended-^NDX start date, not to
1985. With ^ndx_d.csv present that is 1938, and the committed TSVs carry it
from their 1953 first row. So every S&P-based series is price-only for roughly
35 years, not for a couple of years — see the bias note below.

QQQ and SPY have leverage 1, so (L-1) × rate = 0 — no financing-cost term.
QLD, TQQQ, SSO, and SPXL get the rate correction, each at the benchmark rate
plus its own swap spread (see the calibration block below). SQQQ is inverse
and earns rather than pays: it uses walk_backward_inverse(), not walk_backward().

The local ^ndx_d.csv extends pre-1985 history. The actual NASDAQ-100 index
didn't exist before 1985-01-31, so values before that are a back-reconstruction
by the data provider. Treat pre-1985 synth QQQ/TQQQ as "what would have been"
not "what was".

The "derived NDX-TR" trick: real QQQ_adj returns ≈ NDX-TR − QQQ_exp; real
QQQ_raw (split-adjusted only, no dividend reinvestment) returns ≈ NDX − QQQ_exp.
Multiplying ^NDX × (QQQ_adj/QQQ_raw) cancels the QQQ_exp from both sides and
recovers a daily NDX-TR series straight from real market data — not an
annualized estimate. This is what lets the TQQQ 1999-2010 phase track real
TQQQ to within QQQ's small tracking error instead of the −0.6%/yr structural
drift you'd get from chaining through QQQ_adj directly.

Known biases (after the financing-cost correction and swap spreads):

  - For pre-1999 QQQ, QLD, TQQQ, and SQQQ we have only ^NDX (price-only) —
    Yahoo lists ^XNDX (NDX Total Return) but serves no history for it;
    NASDAQ.com's API, NASDAQ Data Link, Stooq, Tiingo, EODHD, Alpha Vantage
    all gate it. Dividends contributed 0.690 pp/yr to QQQ over 1999-2026,
    so pre-1999 synth QQQ runs ~0.7%/yr light and synth TQQQ ~2%/yr.
  - SPY, SSO, and SPXL use price-only ^GSPC from the files' 1953 start to
    ^SP500TR's 1988-01-04 first bar. The ^SP500TR-vs-^GSPC premium shrinks
    as dividend yields fall: 3.97 pp/yr over 1988-1990, 3.70 over 1988-1993,
    2.92 over 1988-2000, 1.82 over 2000-2010, 2.30 over the full 1988-2026
    overlap. The windows next to the gap are the applicable ones and
    pre-1988 yields were higher still, so the 1953-1988 stretch runs
    ~3.7-4.0 pp/yr light at 1×, and L × that leveraged. Longest-span bias
    in the dataset.
  - Swap spreads (TQQQ_SWAP_SPREAD etc.) now carry what used to be logged
    here as an unmodeled ~1.3 pp/yr residual. TQQQ's 0.65%/yr was fitted to
    absorb that residual outright, so nothing measurable is left over for
    TQQQ. QLD/SSO/SPXL spreads are unregressed estimates: their residual is
    unmeasured, not zero.
  - Still unmodeled inside those estimates: NAV-vs-market price deviation
    and daily rebalancing slippage on QLD, SSO, and SPXL.

Usage:
    python3 scripts/update_data.py                    # incremental price refresh
    python3 scripts/update_data.py --refresh-rates    # re-pull FRED rate TSVs
    python3 scripts/update_data.py --rebuild          # full synthesis from scratch
    python3 scripts/update_data.py --gold-history     # rewrite synthetic-gld.tsv only
    python3 scripts/update_data.py --split-registry   # add every split Yahoo lists to data/splits.tsv
    python3 scripts/update_data.py --brkb-history     # rewrite synthetic-brkb.tsv only
"""
import bisect
import csv
import io
import math
import os
import re
import sys
import time
import urllib.request
from datetime import timedelta

from split_guard import RECENT_DAYS, note_splits, plan_refresh

try:
    import yfinance as yf
except ImportError:
    print("yfinance not installed. Run: pip install yfinance")
    sys.exit(1)

basedir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # the repo root; this script lives in scripts/

QQQ_EXPENSE_DAILY  = 0.0020   / 252  # 0.20%   annual
QLD_EXPENSE_DAILY  = 0.0095   / 252  # 0.95%   annual (ProShares Ultra QQQ, 2×)
TQQQ_EXPENSE_DAILY = 0.0088   / 252  # 0.88%   annual
SPY_EXPENSE_DAILY  = 0.000945 / 252  # 0.0945% annual
SSO_EXPENSE_DAILY  = 0.0087   / 252  # 0.87%   annual (ProShares Ultra S&P500, 2×)
SPXL_EXPENSE_DAILY = 0.0095   / 252  # 0.95%   annual (Direxion Daily S&P500 Bull 3×)
GLD_EXPENSE_DAILY  = 0.0040   / 252  # 0.40%   annual (SPDR Gold Shares)
SOXL_EXPENSE_DAILY = 0.0075   / 252  # 0.75%   annual (Direxion Daily Semiconductor Bull 3×)
SOXX_EXPENSE_DAILY = 0.0035   / 252  # 0.35%   annual (iShares Semiconductor ETF, 1×)
# === Swap-spread calibration ==============================================
# Real leveraged ETFs pay their swap counterparty something HIGHER than the
# bare Fed Funds rate. The spread reflects counterparty risk premium, swap
# desk margin, and product-specific friction. Empirically calibrated by
# regressing real (yfinance) returns against the naive (L × index − (L-1)×DFF
# − TER) prediction:
#   QLD  (2×): 0.50%/yr   — uncalibrated estimate; ProShares-standard 2× is
#                            the most liquid leverage tier, tighter swap pricing
#                            than 3×. Refine via regression once a few years of
#                            real data have been logged against the naive synth.
#   SSO  (2× S&P): 0.50%/yr — uncalibrated estimate; SPY swaps are the deepest
#                            equity-swap market, so we mirror QLD's 2× spread.
#   TQQQ (3×): 0.65%/yr   — original code's residual 1.3 pp/yr ÷ 2
#   SPXL (3× S&P): 0.50%/yr — uncalibrated estimate; SPY 3× swaps are tighter
#                            than QQQ-based 3× because S&P swaps are deeper.
QLD_SWAP_SPREAD   = 0.005
SSO_SWAP_SPREAD   = 0.005
TQQQ_SWAP_SPREAD  = 0.0065
# SOXL's prefix runs on the price-only PHLX index (^SOX), so its fitted term is
# an effective spread: the real swap spread less the dividends the index leaves
# out (about 1%/yr for semiconductors, 3 pp at 3×). Fitted on 2010-03-11 to
# 2021-05-31, the years SOXL tracked ^SOX before moving to the ICE Semiconductor
# Index: the forward replay then matches the real fund's end value (median daily
# error 0.105%, worst rolling year 17.6%). At 0 it runs 3.6 pp/yr light.
SOXL_SWAP_SPREAD  = -0.0181
SPXL_SWAP_SPREAD  = 0.005

# === Inverse (-3x) model, calibrated ======================================
# A -3x fund is short 3 units of index and therefore sits on (1+L)=4 units of
# cash earning the short rate. Regressing (real SQQQ daily + 3 x NDX-TR daily)
# on the daily short rate over 2010-02-11..2026-07-31 gives a slope of 4.028 --
# theory predicts exactly 4.0 -- and an intercept of -1.537 %/yr covering the
# 0.95 % management fee plus swap spread and rebalancing slippage.
# Replaying the fitted model forward from SQQQ's first real close tracks the
# real fund to within -6.4 % / +1.9 % cumulative over 16.5 years.
SQQQ_INVERSE_LEVERAGE = 3
SQQQ_CASH_MULTIPLE    = 4.028      # fitted; theory = L + 1
SQQQ_DRAG_DAILY       = -6.099e-05 # fitted intercept (~ -1.537 %/yr)
# SOXS (Direxion Daily Semiconductor Bear 3x, 2010-03-11+) by the same model on
# the semiconductor index (semis_index). Fitted over SOXS_FIT_WINDOW, the years
# the fund tracked the PHLX index before moving to the ICE Semiconductor Index
# (as SOXL did). The index is price-only, so the drag also carries the dividends
# a short pays (about 1%/yr for semiconductors, 3 pp at -3x) on top of the fee,
# the swap spread and slippage. --soxs-history prints the regression and how the
# replayed model tracks the real fund each time it runs (inverse_fit, inverse_replay).
SOXS_INVERSE_LEVERAGE = 3
SOXS_CASH_MULTIPLE    = 4.0        # theory = L + 1; rates sat near zero for most of the window, so the fitted slope (4.577) says little
SOXS_DRAG_DAILY       = -2.8964e-04 # the drag at which the replay ends level with the real fund (~ -7.30 %/yr; the regression's intercept is -8.17 %/yr)
SOXS_FIT_WINDOW       = ('2010-03-11', '2021-05-31')
# PSQ (ProShares Short QQQ, -1x, 2006-06-21+) and QID (ProShares UltraShort QQQ,
# -2x, 2006-07-13+) by the same model on the Nasdaq-100 (qqq_index): the committed
# QQQ file's daily returns with QQQ's fee added back, which is the total-return
# index from QQQ's 1999 launch and the price-only ^NDX the QQQ prefix was built
# from before it (the index SQQQ's two phases use). The cash multiple is theory's
# L + 1; the drag is the one at which the replay over the fund's real years ends
# level with the real fund. --psq-history / --qid-history print the regression
# and the replay each time they run (write_inverse_qqq_file).
INVERSE_QQQ = {
    # Fitted 2026-11-28: cash multiple 1.950 (theory 2), regression drag -0.898 %/yr; level drag -0.978 %/yr (fee 0.95%).
    'PSQ': {'leverage': 1, 'cash_multiple': 2.0, 'drag_daily': -3.8808e-05, 'fit_window': ('2006-06-21', '2026-10-30')},
    # Fitted 2026-11-28: cash multiple 2.891 (theory 3), regression drag -1.296 %/yr; level drag -1.385 %/yr (fee 0.95% + spread).
    'QID': {'leverage': 2, 'cash_multiple': 3.0, 'drag_daily': -5.4947e-05, 'fit_window': ('2006-07-13', '2026-10-30')},
}

# === Financing-cost model =================================================
# A leveraged ETF holding $1 of investor NAV achieves $L of index exposure by
# borrowing the extra $(L-1) of synthetic exposure via total-return swap. The
# bank charges interest on that borrowed amount; the fund's cash collateral
# earns roughly the same short rate, leaving a net daily drag of
# (L-1) × short_rate. Empirically verified against 2010-present TQQQ data:
# regression of (naive synth − real) on Fed Funds rate gives slope ≈ 2.0
# (theory predicts exactly 2 for L=3), R² ≈ 0.97.
# Rate source: FRED DFF (Fed Funds Effective, daily from 1954) + TB3MS
# (3-month T-bill, monthly from 1934) as pre-Fed-Funds-market proxy.
DFF_START   = '1954-07-01'
# Moody's Baa yield less the 10-year Treasury (FRED BAA10Y, daily). Not a
# synthesis input: the strategies read it as data.baaSpread (js/data.js aligns
# it to trading days, each day's reading used from the next). Chosen over the
# ICE BofA high-yield spread (BAMLH0A0HYM2) on 2026-11-28 because FRED now
# serves only that series' last three years.
BAA10Y_START = '1986-01-02'
TBMS_START  = '1934-01-01'

DATA_DIR = 'data'
# Every split of every fund: Fund, Day, Split, Noted. The refresh adds a row
# when it meets a split (yahoo_splits), and the workflow names a new row in the
# commit subject. Reasons and rules: scripts/split_guard.py.
SPLIT_REGISTRY = 'splits.tsv'

# How FRED requests name themselves (fetch_fred). FRED serves this and
# Python's default label; it stalls a bare "Mozilla/5.0" until timeout.
FRED_USER_AGENT = 'tqqq-networthcast-data-updater (+https://tqqq.networthcast.com)'

tickers = [
    ('QQQ',    'synthetic-qqq.tsv'),
    ('QLD',    'synthetic-qld.tsv'),
    ('TQQQ',   'synthetic-tqqq.tsv'),
    ('SPY',    'spy.tsv'),
    ('SSO',    'synthetic-sso.tsv'),
    ('SPXL',   'synthetic-spxl.tsv'),
    ('SQQQ',   'synthetic-sqqq.tsv'),
    ('GLD',    'synthetic-gld.tsv'),
    ('SOXL',   'synthetic-soxl.tsv'),
    ('SOXX',   'synthetic-soxx.tsv'),
    ('SOXS',   'synthetic-soxs.tsv'),
    ('PSQ',    'synthetic-psq.tsv'),
    ('QID',    'synthetic-qid.tsv'),
    ('BRK-B',  'synthetic-brkb.tsv'),
]
# Daily highs and lows of the funds the Turnaround Monday rule can read (its
# signal: a Monday close under the prior day's low buys, a close over the
# prior day's high sells). Real bars from each fund's launch, from the same
# download as the closes; js/data.js places them against the price file's
# close. Before a launch, a synthesized prefix (high_low_history below), which
# the daily refresh copies through like the price files' prefix.
high_low = {
    'TQQQ': 'tqqq-hl.tsv',
    'QQQ':  'qqq-hl.tsv',
    'SPY':  'spy-hl.tsv',
}
# Where each fund's pre-launch highs and lows come from: an index's own bars,
# or another fund's bars at a leverage (build_high_low_files). ^NDX bars on
# Yahoo start 1985-10-01; ^IXIC's before late 1984 repeat the close, so no
# range reaches further back. SPY has none yet: real bars only, from 1993.
high_low_history = {
    'QQQ':  {'index': '^NDX'},
    'TQQQ': {'from': 'QQQ', 'leverage': 3},
}
# Every fund's opening prices, one file: Date, then per fund the open as a
# percent over (+) or under (-) the same day's close, real bars only. Set
# against the close of its own bar, an open needs no split or dividend
# adjustment; js/data.js places it on the price file's close, and works out a
# leveraged fund's opens before its launch from the fund it follows.
OPENS_FILE = 'opens.tsv'
# GLD before its 2004-11-18 launch is gold's own price less GLD's fee
# (build_gld_prefix), on a daily gold price stitched from these sources:
#   2000-08-30 → 2004-11-17  Yahoo GC=F, front-month gold futures
#   1968-06-18 → 1998-12-30  Bundesbank: the Frankfurt Stock Exchange fixing,
#                            DM per kg, turned into dollars per ounce at the
#                            same day's Frankfurt DM/USD rate
#   the rest, from 1953      monthly London prices from datahub's public-domain
#                            gold-prices file (World Bank Pink Sheet from 1960,
#                            Timothy Green's yearly averages before). Each
#                            month's price sits on the 15th, the days between
#                            follow a straight line in log price, so these
#                            stretches (1953 to June 1968, 1999 to August 2000)
#                            have no daily swings.
# The LBMA's daily London fix (1968+) would be the better source, but its site
# blocks scripted downloads, and FRED dropped its copy in 2022.
# SOXL before its 2010-03-11 launch is the PHLX Semiconductor index (^SOX, Yahoo,
# from 1994-05-04) walked backward at 3× with financing, like TQQQ from ^NDX
# (build_soxl_prefix). No semiconductor index with daily history exists before
# the index's own launch in December 1993. Before ^SOX's first Yahoo day the
# index is stood in for by Ken French's "Chips" industry portfolio: CRSP's
# value-weighted daily return of every listed US electronic-equipment company
# (SIC 3622, 3661-3666, 3669-3679, 3810, 3812; semiconductors are 3674),
# dividends and delisted companies included, daily from July 1926. Its returns
# are scaled by french_beta, the index's daily beta to it where both exist
# (1.17 over 1994-2001, 1.10 over 2001-2010, 1.04 over 2010-2021, 1.15 since;
# daily R² 0.79 to 0.91). So both files start on the price files' first day.
# The stand-in is rough: its level ran 4.5 points a year under the index in
# 1994-2001 and 4.5 over a real semiconductor fund (Fidelity Select
# Electronics) in 1985-1994, and it is calmer than semiconductors were
# (research/soxl-history/).
soxl_history = {
    'index':         '^SOX',
    'french_zip':    'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/49_Industry_Portfolios_daily_CSV.zip',
    'french_column': 'Chips',
    'french_beta':   1.15,
}
# SOXX before its 2001-07-13 launch is the same index less SOXX's fee, at 1x, no
# financing (build_soxx_prefix): the 1x leg of the SOXL vs SOXX strategy, as QQQ
# is of TQQQ vs QQQ. ^SOX is price-only, so the prefix runs about 1%/yr light.
TROY_OUNCES_PER_KG = 32.1507466
gold_history = {
    'futures':              'GC=F',
    'frankfurt_dem_per_kg': 'https://api.statistiken.bundesbank.de/rest/data/BBEX3/D.XAU.DEM.EA.AC.C01?format=csv&lang=en',
    'dem_per_usd':          'https://api.statistiken.bundesbank.de/rest/data/BBEX3/D.USD.DEM.AA.AC.000?format=csv&lang=en',
    'monthly_usd':          'https://raw.githubusercontent.com/datasets/gold-prices/main/data/monthly.csv',
}


def cell(value):
    return float(value.iloc[0]) if hasattr(value, 'iloc') else float(value)


def normalize_ts(ts):
    """Snap a pandas Timestamp to tz-naive midnight so dates from yfinance
    (tz-aware) match dates from the local CSV (tz-naive)."""
    import pandas as pd
    if hasattr(ts, 'tz') and ts.tz is not None:
        ts = ts.tz_localize(None)
    return pd.Timestamp(ts.year, ts.month, ts.day)


def df_to_pairs(df):
    """yfinance DataFrame -> list of (tz-naive Timestamp, close), chronological."""
    return [(normalize_ts(date), cell(row['Close'])) for date, row in df.iterrows()]


def read_ndx_csv():
    """Read local ^ndx_d.csv (Stooq-style: Date,Open,High,Low,Close,Volume).
    Returns [(tz-naive Timestamp, close)] sorted by date."""
    import pandas as pd
    csv_path = os.path.join(basedir, '^ndx_d.csv')
    if not os.path.exists(csv_path):
        return []
    pairs = []
    with open(csv_path) as f:
        next(f)
        for line in f:
            parts = line.strip().split(',')
            if len(parts) < 5:
                continue
            try:
                pairs.append((pd.Timestamp(parts[0]), float(parts[4])))
            except (ValueError, TypeError):
                continue
    pairs.sort(key=lambda x: x[0])
    return pairs


def extend_with_csv(yf_pairs, csv_pairs):
    """Use yfinance values wherever they exist; fall back to CSV for older
    dates that yfinance doesn't cover."""
    yf_map = dict(yf_pairs)
    yf_first = min(yf_map.keys()) if yf_map else None
    if yf_first is None:
        return csv_pairs
    pre = [(d, c) for d, c in csv_pairs if d < yf_first]
    return pre + sorted(yf_map.items())


def fmt_close(value):
    """12 significant figures, general format. Preserves precision for the
    very small values that show up at the start of long backward synthesis
    chains (e.g., TQQQ 1938 ≈ 1e-9). Falls back to scientific notation when
    fixed decimals would lose information."""
    return f'{value:.12g}'


def read_rate_tsv(path):
    """Inverse of write_rate_tsv: parse a cached rate TSV back into
    [(Timestamp, value_percent)]. Used as a fallback when FRED is
    unreachable so the daily refresh doesn't crash."""
    import pandas as pd
    out = []
    if not os.path.exists(path):
        return out
    with open(path) as f:
        next(f, None)  # skip header
        for line in f:
            parts = line.rstrip('\n').split('\t')
            if len(parts) < 2:
                continue
            try:
                date_str = parts[0].split(' ')[0]
                m, d, y = date_str.split('/')
                out.append((pd.Timestamp(int(y), int(m), int(d)), float(parts[1])))
            except (ValueError, TypeError):
                continue
    return out


def fetch_fred(series_id, start_date, fallback_path=None, attempts=3, force_remote=False):
    """Return a FRED daily/monthly rate series as [(Timestamp, value_percent)].

    Cache-first: if `fallback_path` exists and has rows, return it without
    touching the network. The series we use (DFF, TB3MS) are historical
    rates — their pre-today values never change, and today's value barely
    matters for the synthesis. The cron should not depend on FRED's uptime.

    `force_remote=True` (set via the --refresh-rates CLI flag) bypasses the
    cache and pulls from FRED with retry + final cache fallback on failure.
    Use this when you genuinely need fresh rates (e.g. updating the rate
    TSVs committed alongside the price data)."""
    import pandas as pd
    if not force_remote and fallback_path and os.path.exists(fallback_path):
        cached = read_rate_tsv(fallback_path)
        if cached:
            print(f"  FRED {series_id}: using cached {os.path.basename(fallback_path)} ({len(cached)} rows; pass --refresh-rates to re-fetch)")
            return cached
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}&cosd={start_date}"
    last_err = None
    for attempt in range(1, attempts + 1):
        try:
            print(f"Fetching FRED {series_id} (attempt {attempt}/{attempts})...")
            # FRED's bot screen stalls a request that claims to be a bare
            # "Mozilla/5.0" browser until it times out (NFCI stuck at
            # 2026-08-28 for two months); an honest client name gets through.
            req = urllib.request.Request(url, headers={'User-Agent': FRED_USER_AGENT})
            raw = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
            out = []
            reader = csv.reader(io.StringIO(raw))
            next(reader)  # header row: observation_date,SERIES
            for row in reader:
                if len(row) < 2 or row[1].strip() in ('', '.'):
                    continue
                try:
                    out.append((pd.Timestamp(row[0]), float(row[1])))
                except (ValueError, TypeError):
                    continue
            if out:
                return out
            last_err = "empty response"
        except Exception as e:
            last_err = e
            print(f"  FRED {series_id} attempt {attempt} failed: {e}")
        if attempt < attempts:
            time.sleep(2 ** attempt)  # 2s, 4s backoff
    if fallback_path and os.path.exists(fallback_path):
        cached = read_rate_tsv(fallback_path)
        if cached:
            print(f"  FRED {series_id} unreachable ({last_err}); using cached {os.path.basename(fallback_path)} ({len(cached)} rows)")
            return cached
    raise RuntimeError(f"FRED {series_id} fetch failed after {attempts} attempts and no usable fallback: {last_err}")


def build_combined_rates(dff_pairs, tbms_pairs):
    """Combine FRED DFF (daily, 1954+) with TB3MS (monthly, 1934+ as pre-1954
    proxy) into a single weekday-resolution series. Holidays carry forward
    the previous trading day's rate. Returns [(Timestamp, value_percent)]."""
    import pandas as pd
    dff_map  = dict(dff_pairs)
    tbms_map = dict(tbms_pairs)

    def tbms_lookup(d):
        # TB3MS is anchored on the 1st of the month — forward-fill within month.
        return tbms_map.get(pd.Timestamp(d.year, d.month, 1))

    end = max(d for d, _ in dff_pairs)
    combined = []
    d = pd.Timestamp(1934, 1, 2)
    last_dff = None
    last_tb  = tbms_map.get(pd.Timestamp(1934, 1, 1), 0.72)
    while d <= end:
        if d.weekday() < 5:  # weekdays only
            if d in dff_map:
                last_dff = dff_map[d]
                v = last_dff
            elif last_dff is not None:
                v = last_dff  # forward-fill DFF on holidays
            else:
                tb = tbms_lookup(d)
                if tb is not None: last_tb = tb
                v = last_tb
            combined.append((d, v))
        d += timedelta(days=1)
    return combined


def write_rate_tsv(path, rows):
    """Write a rate series in the same Date \\t Rate TSV format as price TSVs."""
    with open(path, 'w') as f:
        f.write("Date\tRate\n")
        for d, v in rows:
            f.write(f"{d.month}/{d.day}/{d.year} 16:00:00\t{v:.4f}\n")


def append_new_readings(existing, fetched):
    """The NFCI file with the weeks after its last row added from `fetched`;
    no existing row is rewritten.

    The Chicago Fed re-estimates the index's whole history every week: the
    week of 2020-04-03 read 0.07 when it was published, 0.34 in 2022, 0.51 in
    April 2025 and 0.31 in November 2026. A file replaced from FRED each week
    lets a backtest's past credit-veto days move with the data vintage (run on
    the April 2025 file, the NFCI veto strategy showed 82.6% a year for
    2010-2025 instead of 88.0%). So the committed file holds, from 2011-05-20
    (the first reading the index was published live with), each week's value
    as first published (ALFRED, built 2026-11-10), and before that the history
    as FRED had it that day; each run adds only newer weeks, at the value FRED
    shows when they first appear. See research/recheck/nfci/ and
    research/recheck/vintage/."""
    if not existing:
        return fetched
    last = existing[-1][0]
    return existing + [(d, v) for d, v in fetched if d > last]


# The signal series the strategies read live (js/data.js: data.nfci,
# data.shortRate, data.baaSpread), kept current by the cron's incremental run
# and by --refresh-rates. Each returns the rows written. A pull starts a month
# before the file's last row (FRED is asked for little), and only the rows
# after that last row are added; a missing file gets the whole series.
def _fred_since(existing, series_start):
    return series_start if not existing else (existing[-1][0] - timedelta(days=30)).strftime('%Y-%m-%d')


def refresh_nfci(data_dir):
    path = os.path.join(data_dir, 'nfci.tsv')
    rows = append_new_readings(read_rate_tsv(path), fetch_fred('NFCI', '1971-01-01', force_remote=True))
    write_rate_tsv(path, rows)
    return rows


def refresh_baa_spread(data_dir):
    path = os.path.join(data_dir, 'baa-spread.tsv')
    have = read_rate_tsv(path)
    rows = append_new_readings(have, fetch_fred('BAA10Y', _fred_since(have, BAA10Y_START), force_remote=True))
    write_rate_tsv(path, rows)
    return rows


def refresh_short_rates(data_dir, full=False):
    """fed-funds-effective.tsv with the Fed Funds days after its last row (the
    whole series again when `full`), t-bill-3mo.tsv re-pulled when `full`, and
    short-rates.tsv rebuilt from the two (build_combined_rates, the same
    derivation --rebuild uses, so the rows before today come out as committed)."""
    dff_path = os.path.join(data_dir, 'fed-funds-effective.tsv')
    have = read_rate_tsv(dff_path)
    fetched = fetch_fred('DFF', DFF_START if full else _fred_since(have, DFF_START), force_remote=True)
    dff_rows = fetched if full else append_new_readings(have, fetched)
    write_rate_tsv(dff_path, dff_rows)
    tbms_path = os.path.join(data_dir, 't-bill-3mo.tsv')
    tbms_rows = fetch_fred('TB3MS', TBMS_START, fallback_path=tbms_path, force_remote=full)
    if full:
        write_rate_tsv(tbms_path, tbms_rows)
    combined = build_combined_rates(dff_rows, tbms_rows)
    write_rate_tsv(os.path.join(data_dir, 'short-rates.tsv'), combined)
    return combined


def refresh_signal_series(data_dir, full_rates=False):
    """The three signal series, each on its own: FRED downtime on one leaves
    that file as committed and the run goes on, so a price refresh never
    breaks on a signal pull."""
    for name, refresh in (('nfci.tsv', lambda: refresh_nfci(data_dir)),
                          ('short-rates.tsv', lambda: refresh_short_rates(data_dir, full=full_rates)),
                          ('baa-spread.tsv', lambda: refresh_baa_spread(data_dir))):
        try:
            rows = refresh()
            print(f"  {name}: {len(rows)} rows, through {rows[-1][0].strftime('%Y-%m-%d')}")
        except Exception as e:
            print(f"  {name}: FRED unreachable ({e}); leaving committed TSV untouched")


def walk_backward(source_pairs, anchor_date, anchor_price, leverage, expense_daily, rate_map=None, rate_spread=0.0):
    """Anchor at (anchor_date, anchor_price) and walk source returns backward
    to fabricate target closes for every source date < anchor_date.

    For a leveraged target (leverage > 1), pass `rate_map` (date → percent
    short rate). The formula then includes the financing-cost term
    (L-1) × rate_daily that real leveraged ETFs pay on the borrowed leg.
    Without `rate_map`, the unmodelled financing cost makes the synthesis
    too high by ~2×rate per year — wildly inaccurate in high-rate eras.

    If source contains anchor_date, anchoring is exact (no 1-day lag) and the
    anchor row itself is excluded from the output. Otherwise the anchor is
    placed on the last source date < anchor_date and the entire synth series
    is shifted forward ~1 trading day (the original kludge).

    Returns (rows, pairs):
      rows  = [(date_str_for_tsv, close)]
      pairs = [(Timestamp, close)] — for chaining into a downstream synthesis
    """
    pre = [(d, c) for d, c in source_pairs if d <= anchor_date]
    n = len(pre)
    if n < 2:
        return [], []
    synth = [0.0] * n
    synth[-1] = anchor_price
    financing_mult = leverage - 1  # 0 for L=1 (no leverage, no cost), 2 for L=3
    for i in range(n - 1, 0, -1):
        ret = (pre[i][1] - pre[i - 1][1]) / pre[i - 1][1]
        # Financing cost charged for the period from pre[i-1] → pre[i]. We
        # apply one trading day's worth of (L-1)×rate, using the rate as of
        # the earlier date (or most recent prior weekday).
        financing_daily = 0.0
        if rate_map is not None and financing_mult > 0:
            rate_pct = rate_lookup(rate_map, pre[i - 1][0])
            # Effective swap rate = benchmark rate + per-product spread.
            # Most products use the bare benchmark (spread=0).
            financing_daily = financing_mult * ((rate_pct / 100.0) + rate_spread) / 252.0
        synth[i - 1] = max(synth[i] / (1 + leverage * ret - financing_daily - expense_daily), 0)
    exact = pre[-1][0] == anchor_date
    output_n = n - 1 if exact else n
    pairs = [(pre[i][0], synth[i]) for i in range(output_n)]
    rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in pairs]
    return rows, pairs


def walk_forward(source_pairs, anchor_date, anchor_price, leverage, expense_daily, rate_map=None):
    """Mirror of walk_backward. Used for fully-synthetic series
    where there's no real ETF anchor for the forward window — we run the
    same leverage formula past the anchor instead of stopping at a real
    first-trading-day price.

    Returns (rows, pairs) including the anchor row (unlike walk_backward,
    which excludes the anchor when it falls exactly on the source date)."""
    post = [(d, c) for d, c in source_pairs if d >= anchor_date]
    n = len(post)
    if n < 2:
        return [], []
    synth = [0.0] * n
    synth[0] = anchor_price
    financing_mult = leverage - 1
    for i in range(1, n):
        ret = (post[i][1] - post[i - 1][1]) / post[i - 1][1]
        financing_daily = 0.0
        if rate_map is not None and financing_mult > 0:
            rate_pct = rate_lookup(rate_map, post[i - 1][0])
            financing_daily = financing_mult * (rate_pct / 100.0) / 252.0
        synth[i] = max(synth[i - 1] * (1 + leverage * ret - financing_daily - expense_daily), 0)
    pairs = [(post[i][0], synth[i]) for i in range(n)]
    rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in pairs]
    return rows, pairs


# Inverse funds don't fit walk_backward's long formula: instead of paying
# financing on a borrowed leg, a -3x fund sits on (1+L) units of cash EARNING
# the short rate. The leverage, the cash multiple and the daily drag are fitted
# against the real fund: SQQQ's by default, SOXS's passed in (build_soxs_prefix).
def walk_backward_inverse(source_pairs, anchor_date, anchor_price, rate_map,
                          leverage=SQQQ_INVERSE_LEVERAGE, cash_multiple=SQQQ_CASH_MULTIPLE, drag_daily=SQQQ_DRAG_DAILY):
    pre = [(d, c) for d, c in source_pairs if d <= anchor_date]
    n = len(pre)
    if n < 2:
        return [], []
    synth = [0.0] * n
    synth[-1] = anchor_price
    for i in range(n - 1, 0, -1):
        ret = (pre[i][1] - pre[i - 1][1]) / pre[i - 1][1]
        r_daily = (rate_lookup(rate_map, pre[i - 1][0]) / 100.0) / 252.0
        step = (-leverage * ret) + cash_multiple * r_daily + drag_daily
        synth[i - 1] = max(synth[i] / (1 + step), 0) if (1 + step) > 0 else 0
    exact = pre[-1][0] == anchor_date
    output_n = n - 1 if exact else n
    pairs = [(pre[i][0], synth[i]) for i in range(output_n)]
    rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in pairs]
    return rows, pairs


def inverse_days(real_pairs, index_pairs, rate_map, window):
    """The days of `window` (first, last; ISO dates) both series have, as
    [(fund return, index return, daily short rate)], each from the day before
    in the same list: what the inverse model is fitted on and replayed over."""
    index = dict(index_pairs)
    days = [(d, c, index[d]) for d, c in real_pairs if d in index and window[0] <= d.strftime('%Y-%m-%d') <= window[1]]
    return [(c / days[i - 1][1] - 1, x / days[i - 1][2] - 1, (rate_lookup(rate_map, days[i - 1][0]) / 100.0) / 252.0)
            for i, (d, c, x) in enumerate(days) if i > 0]


def inverse_fit(days, leverage):
    """Least squares of (fund return + leverage x index return) on the daily
    short rate over inverse_days: (cash multiple, drag a day), the inverse
    model's two fitted numbers."""
    xs = [r for _, _, r in days]
    ys = [fund + leverage * index for fund, index, _ in days]
    mean_x, mean_y = sum(xs) / len(xs), sum(ys) / len(ys)
    slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys)) / sum((x - mean_x) ** 2 for x in xs)
    return slope, mean_y - slope * mean_x


def inverse_replay(days, leverage, cash_multiple, drag_daily):
    """The model run forward over inverse_days beside the real fund: (model's
    end value over the fund's, median absolute daily error, widest gap of the
    two cumulative values on the way)."""
    model, real, errors, widest = 1.0, 1.0, [], 0.0
    for fund, index, rate in days:
        step = -leverage * index + cash_multiple * rate + drag_daily
        model, real = model * (1 + step), real * (1 + fund)
        errors.append(abs(step - fund))
        widest = max(widest, abs(model / real - 1))
    return model / real, sorted(errors)[len(errors) // 2], widest


def inverse_level_drag(days, leverage, cash_multiple):
    """The daily drag at which the model, replayed over inverse_days, ends level
    with the real fund: found by halving, the end value falling as the drag does."""
    low, high = -0.01, 0.01
    for _ in range(60):
        middle = (low + high) / 2
        if inverse_replay(days, leverage, cash_multiple, middle)[0] > 1:
            high = middle
        else:
            low = middle
    return (low + high) / 2


def rate_lookup(rate_map, d, fallback_days=10):
    """Return the rate (percent) for date d, falling back to the most recent
    prior weekday if d itself is a weekend/holiday. Returns 0 if no rate
    within the fallback window — should not happen for our 1934+ coverage."""
    import pandas as pd
    if d in rate_map:
        return rate_map[d]
    for delta in range(1, fallback_days + 1):
        prev = d - pd.Timedelta(days=delta)
        if prev in rate_map:
            return rate_map[prev]
    return 0.0


def fetch(ticker, auto_adjust=True):
    print(f"Fetching {ticker}{' (raw)' if not auto_adjust else ''}...")
    return yf.download(ticker, period="max", auto_adjust=auto_adjust, progress=False)


def read_price_tsv(path):
    """Inverse of the price TSV writer: parse a synthetic-*.tsv back into
    [(Timestamp, close)]. Used by the incremental refresh path to preserve
    the (already permanently synthesized) pre-IPO prefix while replacing
    the post-IPO real-data tail with fresh yfinance values."""
    import pandas as pd
    out = []
    if not os.path.exists(path):
        return out
    with open(path) as f:
        next(f, None)  # header
        for line in f:
            parts = line.rstrip('\n').split('\t')
            if len(parts) < 2:
                continue
            try:
                date_str = parts[0].split(' ')[0]
                m, d, y = date_str.split('/')
                out.append((pd.Timestamp(int(y), int(m), int(d)), float(parts[1])))
            except (ValueError, TypeError):
                continue
    return out


# Yahoo serves adjusted closes as float32, so two fetches minutes apart disagree
# from about the 8th significant digit. Written at %.12g that turned every run
# into a ~16k-line rewrite of prices that had not moved — measured across two
# back-to-back runs, the largest such wobble was 1.4e-06 relative. Anything at or
# under NOISE_REL is treated as the same price and the existing line is reused
# byte-for-byte, so a commit only appears when a price really changed. A genuine
# move is orders of magnitude larger: one cent on a $24 close is 4e-04, and a
# dividend re-adjustment rescales history by ~1e-03.
NOISE_REL = 5e-6


def prior_cells(path, width):
    """The rows of the TSV a writer is about to replace, by date: {date_str: [cell, ...]} for every row with
    `width` cells after its date. Empty for a file not written yet."""
    prior = {}
    if os.path.exists(path):
        with open(path) as f:
            next(f, None)  # header
            for line in f:
                parts = line.rstrip('\n').split('\t')
                if len(parts) == width + 1:
                    prior[parts[0]] = parts[1:]
    return prior


def kept_cell(old, value):
    """`old` verbatim when it is the same price as `value` within noise (NOISE_REL), else `value` formatted."""
    if old is not None:
        try:
            old_val = float(old)
        except ValueError:
            return fmt_close(value)
        if old_val == value or abs(value - old_val) <= NOISE_REL * abs(old_val):
            return old
    return fmt_close(value)


def write_price_tsv(path, prefix_pairs, real_df):
    """Write Date\\tClose with synthesized prefix rows first, then real
    yfinance bars. Shared by both rebuild and incremental modes."""
    prior = prior_cells(path, 1)

    def render(date_str, value):
        """The previous line verbatim when the price is unchanged within noise."""
        return kept_cell(prior.get(date_str, [None])[0], value)

    with open(path, 'w') as f:
        f.write('Date\tClose\n')
        for d, c in prefix_pairs:
            date_str = f'{d.month}/{d.day}/{d.year} 16:00:00'
            f.write(f'{date_str}\t{render(date_str, c)}\n')
        for date, row in real_df.iterrows():
            date_str = date.strftime('%-m/%-d/%Y 16:00:00')
            f.write(f'{date_str}\t{render(date_str, cell(row["Close"]))}\n')


def parse_tsv_date(date_str):
    """'3/10/1999 16:00:00' -> Timestamp('1999-03-10'), the TSVs' date format."""
    import pandas as pd
    m, d, y = date_str.split(' ')[0].split('/')
    return pd.Timestamp(int(y), int(m), int(d))


def read_high_low_tsv(path):
    """Rows of a *-hl.tsv as [(Timestamp, high, low, close)], file order."""
    rows = []
    if not os.path.exists(path):
        return rows
    with open(path) as f:
        next(f, None)  # header
        for line in f:
            date_str, high, low, close = line.rstrip('\n').split('\t')
            rows.append((parse_tsv_date(date_str), float(high), float(low), float(close)))
    return rows


def opens_column(ticker):
    """A fund's column in OPENS_FILE: its id on the site, 'BRK-B' -> 'BRKB'."""
    return ticker.replace('-', '')


def opens_of(real_df):
    """A yfinance download as {date string: the open against that day's close, in percent}."""
    rows = ((normalize_ts(date), cell(row['Open']), cell(row['Close'])) for date, row in real_df.iterrows())
    return {f'{d.month}/{d.day}/{d.year}': f'{(o / c - 1) * 100:.3f}' for d, o, c in rows if o > 0 and c > 0}


def write_opens_tsv(path, opens_by_ticker):
    """Write OPENS_FILE: a row a day, a column a fund, blank where a fund has no
    bar. A fund missing from opens_by_ticker (its download failed) keeps the
    column it had."""
    columns = [opens_column(ticker) for ticker, _ in tickers]
    by_day = {}
    if os.path.exists(path):
        with open(path) as f:
            header = next(f).rstrip('\n').split('\t')[1:]
            fresh = {opens_column(ticker) for ticker in opens_by_ticker}
            for line in f:
                day, *cells = line.rstrip('\n').split('\t')
                by_day[day] = {column: value for column, value in zip(header, cells) if value and column not in fresh}
    for ticker, opens in opens_by_ticker.items():
        for day, value in opens.items():
            by_day.setdefault(day, {})[opens_column(ticker)] = value
    days = sorted((day for day, cells in by_day.items() if cells), key=parse_tsv_date)
    with open(path, 'w') as f:
        f.write('\t'.join(['Date'] + columns) + '\n')
        for day in days:
            f.write('\t'.join([day] + [by_day[day].get(column, '') for column in columns]) + '\n')
    print(f"  {os.path.basename(path)}: {len(days)} days, {days[0]} to {days[-1]}")


def real_high_low_rows(real_df):
    """A yfinance download as [(Timestamp, high, low, close)]."""
    return [(normalize_ts(date), cell(row['High']), cell(row['Low']), cell(row['Close']))
            for date, row in real_df.iterrows()]


def write_high_low_tsv(path, prefix_rows, real_df):
    """Write Date\\tHigh\\tLow\\tClose: the synthesized pre-launch rows
    (build_high_low_files), then every real yfinance bar (high_low above). The
    bar's own close rides along so js/data.js places the high and low against
    the price file's close as ratios, and a difference in dividend adjustment
    between the two files cannot shift them (the first copies, from Yahoo's
    chart API, sat up to 0.7% off the price files).

    A value unchanged within noise keeps its line's text (kept_cell), as the
    price files do. Without that, every hourly run rewrote thousands of past
    rows with Yahoo's float noise (up to 1.4e-6 of the price on 2026-11-30),
    and a rule on a knife edge of a day's high or low flipped a trade: Bare
    IBS's 1984-2025 return moved from 39.0% to 39.1%."""
    prior = prior_cells(path, 3)
    with open(path, 'w') as f:
        f.write('Date\tHigh\tLow\tClose\n')
        for d, high, low, close in prefix_rows + real_high_low_rows(real_df):
            date_str = f'{d.month}/{d.day}/{d.year} 16:00:00'
            old = prior.get(date_str, [None, None, None])
            f.write(f'{date_str}\t' + '\t'.join(kept_cell(o, v) for o, v in zip(old, (high, low, close))) + '\n')


def index_high_low_prefix(index_df, first_real):
    """A fund's rows before its launch from its index's own bars. js/data.js
    reads a row's high and low as ratios to the row's close, so the index's
    levels serve as they are. Days Yahoo serves without a full bar are left
    out; the app then falls back to the prior close for that day."""
    return [r for r in real_high_low_rows(index_df) if r[0] < first_real and r[1] > 0 and r[2] > 0 and r[3] > 0]


def leveraged_high_low_prefix(base_rows, base_close, fund_close, leverage, first_real):
    """A daily-reset leveraged fund's high and low before its launch, from its
    base fund's bars. At any moment of a day the fund is worth its prior close
    times (1 + leverage x the base's move since the prior close), less the
    day's costs, so at the base's high it is at its own high (for a leverage
    above 0). The costs are read off the two price files' closes:
    (1 + leverage x the base's daily return) - the fund's daily return.

    Checked where both have real bars (TQQQ from QQQ, 2010-02-12 to
    2026-11-03, 4,207 days): within 0.04% of TQQQ's real high and low on the
    median day, 0.23% on 95% of days, and "a close under the prior day's low"
    agrees on 99.6% of days."""
    base_ratio = {d: (high / close, low / close) for d, high, low, close in base_rows}
    days = sorted(d for d in fund_close if d < first_real)
    rows = []
    for prev, d in zip(days, days[1:]):
        if d not in base_ratio or prev not in base_close or d not in base_close:
            continue
        b0, b1, f0, f1 = base_close[prev], base_close[d], fund_close[prev], fund_close[d]
        costs = 1 + leverage * (b1 / b0 - 1) - f1 / f0
        high_ratio, low_ratio = base_ratio[d]
        at = lambda ratio: f0 * (1 + leverage * (b1 * ratio / b0 - 1) - costs)
        rows.append((d, at(high_ratio), at(low_ratio), f1))
    return rows


def fetch_high_low_indexes():
    """The index downloads high_low_history reads, by symbol."""
    return {how['index']: fetch(how['index']) for how in high_low_history.values() if 'index' in how}


def build_high_low_files(real_by_ticker, index_dfs):
    """Write every *-hl.tsv: the pre-launch rows high_low_history describes,
    then the real bars. Leveraged funds read their base fund's rows (its
    prefix included) and the two committed price files, so the price TSVs
    must be written first."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    rows_by_ticker = {}
    # Funds built from another fund's bars go after the ones they read.
    for ticker in sorted(high_low, key=lambda t: 'from' in high_low_history.get(t, {})):
        filename = high_low[ticker]
        real_df = real_by_ticker[ticker]
        first_real = normalize_ts(real_df.index[0])
        how = high_low_history.get(ticker)
        if how is None:
            prefix = []
        elif 'index' in how:
            prefix = index_high_low_prefix(index_dfs[how['index']], first_real)
        else:
            base = how['from']
            base_close = dict(read_price_tsv(os.path.join(data_dir, price_file[base])))
            fund_close = dict(read_price_tsv(os.path.join(data_dir, price_file[ticker])))
            prefix = leveraged_high_low_prefix(rows_by_ticker[base], base_close, fund_close, how['leverage'], first_real)
        write_high_low_tsv(os.path.join(data_dir, filename), prefix, real_df)
        rows_by_ticker[ticker] = prefix + real_high_low_rows(real_df)
        start = prefix[0][0] if prefix else first_real
        print(f"  {filename}: {len(prefix)} synthesized + {len(real_df)} real bars, from {start.strftime('%Y-%m-%d')}")


def fetch_text(url):
    """A URL's body as text, requested under the updater's own name."""
    print(f"Fetching {url}...")
    req = urllib.request.Request(url, headers={'User-Agent': FRED_USER_AGENT})
    return urllib.request.urlopen(req, timeout=120).read().decode('utf-8-sig')


def read_bundesbank_csv(text):
    """A Bundesbank time-series CSV as {Timestamp: value}. Its data rows start
    with an ISO date, and '.' marks a day without a value; the rest is notes."""
    import pandas as pd
    return {pd.Timestamp(row[0]): float(row[1]) for row in csv.reader(io.StringIO(text))
            if len(row) >= 2 and re.fullmatch(r'\d{4}-\d{2}-\d{2}', row[0]) and row[1] != '.'}


def read_monthly_gold_csv(text):
    """datahub's monthly gold file (Date as YYYY-MM, Price) as
    [(15th of the month, dollars per ounce)]."""
    import pandas as pd
    reader = csv.reader(io.StringIO(text))
    next(reader)  # header row: Date,Price
    return [(pd.Timestamp(f'{row[0]}-15'), float(row[1])) for row in reader]


def frankfurt_gold_usd(dem_per_kg, dem_per_usd):
    """The Frankfurt fixing in dollars per troy ounce, on days with both quotes."""
    return sorted((d, dem / dem_per_usd[d] / TROY_OUNCES_PER_KG)
                  for d, dem in dem_per_kg.items() if d in dem_per_usd)


def gold_prices_on(days, daily_sources, monthly):
    """Gold's price on each of `days`, as [(Timestamp, price)].

    Inside a daily source's span, its latest price on or before the day (a
    market holiday repeats the prior fix). Elsewhere, the monthly prices joined
    by straight lines in log price, with each span's first and last price among
    them, so a stretch meets the daily data on both sides without a jump.
    Before the first monthly price, that price."""
    spans = [(source[0][0], source[-1][0], [d for d, _ in source], source) for source in daily_sources]
    knots = sorted([(d, p) for d, p in monthly if not any(first <= d <= last for first, last, _, _ in spans)]
                   + [point for source in daily_sources for point in (source[0], source[-1])])
    knot_days = [d for d, _ in knots]
    out = []
    for day in days:
        span = next((s for s in spans if s[0] <= day <= s[1]), None)
        if span is not None:
            out.append((day, span[3][bisect.bisect_right(span[2], day) - 1][1]))
            continue
        k = bisect.bisect_right(knot_days, day)
        if k == 0:
            out.append((day, knots[0][1]))
            continue
        (d0, p0), (d1, p1) = knots[k - 1], knots[k]
        out.append((day, p0 * (p1 / p0) ** ((day - d0) / (d1 - d0))))
    return out


def build_gld_prefix(gld_df, days):
    """GLD's rows before its launch, as [(Timestamp, close)]: gold_prices_on
    the given trading days (the QQQ file's, so every price file shares one
    calendar), walked back from GLD's first close at leverage 1 less GLD's
    fee."""
    dem_per_kg = read_bundesbank_csv(fetch_text(gold_history['frankfurt_dem_per_kg']))
    dem_per_usd = read_bundesbank_csv(fetch_text(gold_history['dem_per_usd']))
    monthly = read_monthly_gold_csv(fetch_text(gold_history['monthly_usd']))
    futures = df_to_pairs(fetch(gold_history['futures']))
    first_real = normalize_ts(gld_df.index[0])
    gold = gold_prices_on([d for d in days if d <= first_real],
                          [frankfurt_gold_usd(dem_per_kg, dem_per_usd), futures], monthly)
    _, pairs = walk_backward(gold, first_real, cell(gld_df['Close'].iloc[0]),
                             leverage=1, expense_daily=GLD_EXPENSE_DAILY)
    return pairs


def write_gld_file(gld_df):
    """synthetic-gld.tsv from scratch: build_gld_prefix on the committed QQQ
    file's trading days, then GLD's real closes."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    days = [d for d, _ in read_price_tsv(os.path.join(data_dir, price_file['QQQ']))]
    prefix = build_gld_prefix(gld_df, days)
    write_price_tsv(os.path.join(data_dir, price_file['GLD']), prefix, gld_df)
    print(f"  {price_file['GLD']}: {len(prefix)} synthesized + {len(gld_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {gld_df.index[-1].strftime('%Y-%m-%d')}")


def fetch_french_industry(url, column):
    """One industry's value-weighted daily returns from Ken French's 49-industry
    file, as [(Timestamp, return)], the return a fraction."""
    import zipfile
    import pandas as pd
    req = urllib.request.Request(url, headers={'User-Agent': FRED_USER_AGENT})
    raw = urllib.request.urlopen(req, timeout=120).read()
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        lines = archive.read(archive.namelist()[0]).decode('latin-1').splitlines()
    start = next(i for i, line in enumerate(lines) if 'Average Value Weighted Returns' in line)
    k = [c.strip() for c in lines[start + 1].split(',')].index(column)
    out = []
    for line in lines[start + 2:]:
        parts = line.split(',')
        day = parts[0].strip()
        if not re.fullmatch(r'\d{8}', day):
            break   # the value-weighted block ends at the first line that is not a day
        value = float(parts[k])
        if value <= -99:
            raise ValueError(f"French {column}: no return on {day}")
        out.append((pd.Timestamp(int(day[:4]), int(day[4:6]), int(day[6:])), value / 100.0))
    return out


_semis_index = {}


def semis_index(days):
    """The semiconductor index on the given trading days (the QQQ file's), as
    [(Timestamp, level)]: ^SOX from its first Yahoo day, and before that a level
    walked back from ^SOX's first close on French's Chips returns times
    french_beta (soxl_history). A French day the price files' calendar lacks
    (1975-02-28) is compounded into the next day the files have. Fetched once
    per run."""
    key = (days[0], days[-1], len(days))
    if key in _semis_index:
        return _semis_index[key]
    wanted = set(days)
    sox = [(d, c) for d, c in df_to_pairs(fetch(soxl_history['index'])) if d in wanted]
    first_day, level = sox[0]
    chips = fetch_french_industry(soxl_history['french_zip'], soxl_history['french_column'])
    beta = soxl_history['french_beta']
    early_days = sorted(d for d in wanted if d <= first_day)
    by_day = [(d, r) for d, r in chips if early_days[0] < d <= first_day]
    early, at = [], len(by_day) - 1
    for i in range(len(early_days) - 1, 0, -1):
        growth, used = 1.0, 0
        while at >= 0 and by_day[at][0] > early_days[i - 1]:
            growth *= 1 + beta * by_day[at][1]
            at -= 1
            used += 1
        if not used:
            raise ValueError(f"French {soxl_history['french_column']}: no return between "
                             f"{early_days[i - 1].date()} and {early_days[i].date()}")
        level /= growth
        early.append((early_days[i - 1], level))
    _semis_index[key] = early[::-1] + sox
    return _semis_index[key]


def build_soxl_prefix(soxl_df, days, rate_map):
    """SOXL's rows before its launch, as [(Timestamp, close)]: the semiconductor
    index on the given trading days (the QQQ file's; semis_index), walked back
    from SOXL's first close at 3× with financing at the short rate plus
    SOXL_SWAP_SPREAD and SOXL's fee."""
    first_real = normalize_ts(soxl_df.index[0])
    sox = [(d, c) for d, c in semis_index(days) if d <= first_real]
    _, pairs = walk_backward(sox, first_real, cell(soxl_df['Close'].iloc[0]),
                             leverage=3, expense_daily=SOXL_EXPENSE_DAILY,
                             rate_map=rate_map, rate_spread=SOXL_SWAP_SPREAD)
    return pairs


def build_soxx_prefix(soxx_df, days):
    """SOXX's rows before its launch: the semiconductor index on the given
    trading days (semis_index) walked back from SOXX's first close at 1x less
    SOXX's fee."""
    first_real = normalize_ts(soxx_df.index[0])
    sox = [(d, c) for d, c in semis_index(days) if d <= first_real]
    _, pairs = walk_backward(sox, first_real, cell(soxx_df['Close'].iloc[0]), leverage=1, expense_daily=SOXX_EXPENSE_DAILY)
    return pairs


def write_soxx_file(soxx_df):
    """synthetic-soxx.tsv from scratch: build_soxx_prefix on the committed QQQ file's trading days, then SOXX's real closes."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    days = [d for d, _ in read_price_tsv(os.path.join(data_dir, price_file['QQQ']))]
    prefix = build_soxx_prefix(soxx_df, days)
    write_price_tsv(os.path.join(data_dir, price_file['SOXX']), prefix, soxx_df)
    print(f"  {price_file['SOXX']}: {len(prefix)} synthesized + {len(soxx_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {soxx_df.index[-1].strftime('%Y-%m-%d')}")


def write_soxl_file(soxl_df):
    """synthetic-soxl.tsv from scratch: build_soxl_prefix on the committed QQQ
    file's trading days with the committed short rates, then SOXL's real closes."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    days = [d for d, _ in read_price_tsv(os.path.join(data_dir, price_file['QQQ']))]
    rate_map = dict(read_rate_tsv(os.path.join(data_dir, 'short-rates.tsv')))
    prefix = build_soxl_prefix(soxl_df, days, rate_map)
    write_price_tsv(os.path.join(data_dir, price_file['SOXL']), prefix, soxl_df)
    print(f"  {price_file['SOXL']}: {len(prefix)} synthesized + {len(soxl_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {soxl_df.index[-1].strftime('%Y-%m-%d')}")


def build_soxs_prefix(soxs_df, days, rate_map):
    """SOXS's rows before its launch, as [(Timestamp, close)]: the semiconductor
    index on the given trading days (semis_index) walked back from SOXS's first
    close by the inverse model at SOXS's fitted numbers."""
    first_real = normalize_ts(soxs_df.index[0])
    sox = [(d, c) for d, c in semis_index(days) if d <= first_real]
    _, pairs = walk_backward_inverse(sox, first_real, cell(soxs_df['Close'].iloc[0]), rate_map,
                                     leverage=SOXS_INVERSE_LEVERAGE, cash_multiple=SOXS_CASH_MULTIPLE, drag_daily=SOXS_DRAG_DAILY)
    return pairs


def write_soxs_file(soxs_df):
    """synthetic-soxs.tsv from scratch: build_soxs_prefix on the committed QQQ
    file's trading days with the committed short rates, then SOXS's real closes.
    Prints the model's fit to the real fund over SOXS_FIT_WINDOW first."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    days = [d for d, _ in read_price_tsv(os.path.join(data_dir, price_file['QQQ']))]
    rate_map = dict(read_rate_tsv(os.path.join(data_dir, 'short-rates.tsv')))
    fit_days = inverse_days(df_to_pairs(soxs_df), semis_index(days), rate_map, SOXS_FIT_WINDOW)
    slope, drag = inverse_fit(fit_days, SOXS_INVERSE_LEVERAGE)
    end, median_error, widest = inverse_replay(fit_days, SOXS_INVERSE_LEVERAGE, SOXS_CASH_MULTIPLE, SOXS_DRAG_DAILY)
    print(f"  SOXS model over {SOXS_FIT_WINDOW[0]}..{SOXS_FIT_WINDOW[1]} ({len(fit_days)} days): fitted cash multiple "
          f"{slope:.3f} (used {SOXS_CASH_MULTIPLE}), fitted drag {drag:.4e} a day = {drag * 252 * 100:.3f} %/yr "
          f"(used {SOXS_DRAG_DAILY:.4e})")
    with_theory = sum(fund + SOXS_INVERSE_LEVERAGE * index - SOXS_CASH_MULTIPLE * rate for fund, index, rate in fit_days) / len(fit_days)
    print(f"  drag with the cash multiple held at {SOXS_CASH_MULTIPLE}: {with_theory:.4e} a day = {with_theory * 252 * 100:.3f} %/yr")
    level = inverse_level_drag(fit_days, SOXS_INVERSE_LEVERAGE, SOXS_CASH_MULTIPLE)
    print(f"  drag at which the replay ends level with the real fund: {level:.4e} a day = {level * 252 * 100:.3f} %/yr")
    print(f"  replay with the numbers used: model ends at {end:.4f} of the real fund, median daily error "
          f"{median_error * 100:.3f}%, widest gap on the way {widest * 100:.1f}%")
    prefix = build_soxs_prefix(soxs_df, days, rate_map)
    write_price_tsv(os.path.join(data_dir, price_file['SOXS']), prefix, soxs_df)
    print(f"  {price_file['SOXS']}: {len(prefix)} synthesized + {len(soxs_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {soxs_df.index[-1].strftime('%Y-%m-%d')}")


def qqq_index(qqq_pairs):
    """The Nasdaq-100 on the QQQ file's days, as [(Timestamp, level)]: each day
    QQQ's return with QQQ's fee added back (INVERSE_QQQ). Only the moves mean
    anything; the first day stands at 1."""
    out, level = [(qqq_pairs[0][0], 1.0)], 1.0
    for (_, before), (day, close) in zip(qqq_pairs, qqq_pairs[1:]):
        level *= close / before + QQQ_EXPENSE_DAILY
        out.append((day, level))
    return out


def inverse_qqq_prefix(ticker, real_df, qqq_pairs, rate_map):
    """PSQ's or QID's rows before its launch, as [(Timestamp, close)]: qqq_index
    walked back from the fund's first close by the inverse model at its numbers
    in INVERSE_QQQ."""
    spec, first_real = INVERSE_QQQ[ticker], normalize_ts(real_df.index[0])
    index = [(d, c) for d, c in qqq_index(qqq_pairs) if d <= first_real]
    _, pairs = walk_backward_inverse(index, first_real, cell(real_df['Close'].iloc[0]), rate_map,
                                     leverage=spec['leverage'], cash_multiple=spec['cash_multiple'], drag_daily=spec['drag_daily'])
    return pairs


def write_inverse_qqq_file(ticker, real_df):
    """synthetic-psq.tsv or synthetic-qid.tsv from scratch: inverse_qqq_prefix on
    the committed QQQ file with the committed short rates, then the fund's real
    closes. Prints the model's fit to the real fund over its fit window first."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file, spec = dict(tickers), INVERSE_QQQ[ticker]
    qqq_pairs = read_price_tsv(os.path.join(data_dir, price_file['QQQ']))
    rate_map = dict(read_rate_tsv(os.path.join(data_dir, 'short-rates.tsv')))
    leverage, cash_multiple, drag_daily, window = spec['leverage'], spec['cash_multiple'], spec['drag_daily'], spec['fit_window']
    fit_days = inverse_days(df_to_pairs(real_df), qqq_index(qqq_pairs), rate_map, window)
    slope, drag = inverse_fit(fit_days, leverage)
    print(f"  {ticker} model over {window[0]}..{window[1]} ({len(fit_days)} days): fitted cash multiple {slope:.3f} "
          f"(used {cash_multiple}), fitted drag {drag:.4e} a day = {drag * 252 * 100:.3f} %/yr")
    level = inverse_level_drag(fit_days, leverage, cash_multiple)
    print(f"  drag at which the replay ends level with the real fund: {level:.4e} a day = {level * 252 * 100:.3f} %/yr (used {drag_daily:.4e})")
    end, median_error, widest = inverse_replay(fit_days, leverage, cash_multiple, drag_daily)
    print(f"  replay with the numbers used: model ends at {end:.4f} of the real fund, median daily error "
          f"{median_error * 100:.3f}%, widest gap on the way {widest * 100:.1f}%")
    prefix = inverse_qqq_prefix(ticker, real_df, qqq_pairs, rate_map)
    write_price_tsv(os.path.join(data_dir, price_file[ticker]), prefix, real_df)
    print(f"  {price_file[ticker]}: {len(prefix)} synthesized + {len(real_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {real_df.index[-1].strftime('%Y-%m-%d')}")


# ---- BRK.B: Berkshire Hathaway's Class B share ----
# Real from 1996-05-09. Before that the Class A share's moves: a B share was 1/30 of an A share until the
# 50-for-1 split of 2010-01-21 and is 1/1500 since, and Yahoo's B history is split-adjusted, so the A share's
# daily closes from 1980-03-17 walk B back from its first close. Before 1980 no daily prices are published.
# The shareholder letter's table "Annual Percentage Change in Per-Share Market Value of Berkshire"
# (BERKSHIRE_MARKET_VALUE: the 2023 letter, berkshirehathaway.com/letters/2023ltr.pdf, page 16) gives one
# price a year back to September 1964; between two of them each day moves as the S&P did that day (the
# committed spy.tsv) plus one steady drift that lands the period on its price (bridge_to). Before September
# 1964 the S&P's moves alone. A stand-in, as SOXL's before 1994 is: before 1980 only the yearly prices are
# Berkshire's own (the user, 2026-11-30, chose this over the S&P alone and over a fund that starts in 1980).
# The letter's note: "Data are for calendar years with these exceptions: 1965 and 1966, year ended 9/30;
# 1967, 15 months ended 12/31." Each entry is a period's end and the change over the period ending there.
# 1980 gives the price at the end of 1979: the A share's real close at the end of 1980 over that year's
# change. 1981 to 1985 check the A share's real year ends against the letter (write_brkb_file prints them).
BERKSHIRE_MARKET_VALUE = [
    ('1964-09-30', None),
    ('1965-09-30', 49.5), ('1966-09-30', -3.4), ('1967-12-31', 13.3), ('1968-12-31', 77.8), ('1969-12-31', 19.4),
    ('1970-12-31', -4.6), ('1971-12-31', 80.5), ('1972-12-31', 8.1), ('1973-12-31', -2.5), ('1974-12-31', -48.7),
    ('1975-12-31', 2.5), ('1976-12-31', 129.3), ('1977-12-31', 46.8), ('1978-12-31', 14.5), ('1979-12-31', 102.5),
    ('1980-12-31', 32.8), ('1981-12-31', 31.8), ('1982-12-31', 38.4), ('1983-12-31', 69.0), ('1984-12-31', -2.7),
    ('1985-12-31', 93.7)]
BRKB_FIRST_A_YEAR_END = '1980-12-31'   # the letter's last period before which the A share's closes take over


def closes_on(pairs, days):
    """For each of the sorted trading days, the close of the last of the date-sorted (day, close) pairs on or
    before it (None before the first pair): a series on another calendar lined up with this one."""
    out, k = [], -1
    for d in days:
        while k + 1 < len(pairs) and pairs[k + 1][0] <= d:
            k += 1
        out.append(pairs[k][1] if k >= 0 else None)
    return out


def day_on_or_before(days, iso):
    """The index of the last of the sorted trading days on or before the date `iso` ('1979-12-31')."""
    import pandas as pd
    i = bisect.bisect_right(days, pd.Timestamp(iso)) - 1
    if i < 0:
        raise ValueError(f'no trading day on or before {iso}')
    return i


def bridge_to(index_closes, start_price, end_price):
    """Prices on a run of days from start_price on the first to end_price on the last: each day the index's own
    move (index_closes, one a day, the first and last included), times the one steady factor a day that makes the
    path end there."""
    moves = [index_closes[k] / index_closes[k - 1] for k in range(1, len(index_closes))]
    step = math.exp((math.log(end_price / start_price) - sum(math.log(m) for m in moves)) / len(moves))
    prices = [start_price]
    for move in moves:
        prices.append(prices[-1] * move * step)
    prices[-1] = end_price   # the rounding of the product aside
    return prices


def build_brkb_prefix(brkb_df, brka_df, days, spy_pairs):
    """BRK.B's rows on `days` before its first real close: the A share's closes scaled to B's first close back to
    1980, the letter's yearly prices with the S&P's daily moves between them back to September 1964, the S&P's
    moves before (see BERKSHIRE_MARKET_VALUE)."""
    first_b, b0 = normalize_ts(brkb_df.index[0]), cell(brkb_df['Close'].iloc[0])
    a_pairs = df_to_pairs(brka_df)
    spy, a = closes_on(spy_pairs, days), closes_on(a_pairs, days)
    i_b = bisect.bisect_left(days, first_b)          # B's first day: the prefix ends the day before
    i_a = bisect.bisect_left(days, a_pairs[0][0])    # the A share's first day
    if days[i_b] != first_b or a[i_b] is None:
        raise ValueError(f'BRK-B: its first day {first_b:%Y-%m-%d} is not a trading day of the QQQ file with an A close')
    scale = b0 / a[i_b]
    price = [None] * i_b
    for i in range(i_a, i_b):
        price[i] = a[i] * scale
    # The yearly prices: from the A share's close at the end of 1980 back through the letter's changes.
    ends = [(day_on_or_before(days, iso), pct) for iso, pct in BERKSHIRE_MARKET_VALUE if iso <= BRKB_FIRST_A_YEAR_END]
    at = [None] * len(ends)
    at[-1] = a[ends[-1][0]] * scale
    for k in range(len(ends) - 1, 0, -1):
        at[k - 1] = at[k] / (1 + ends[k][1] / 100)
    # Between two yearly prices, and from the end of 1979 to the A share's first close, the S&P's moves bridged.
    marks = [(i, p) for (i, _), p in zip(ends[:-1], at[:-1])] + [(i_a, price[i_a])]
    for (i0, p0), (i1, p1) in zip(marks, marks[1:]):
        price[i0:i1 + 1] = bridge_to(spy[i0:i1 + 1], p0, p1)
    # Before the first yearly price, the S&P's moves alone, walked back from it.
    for i in range(marks[0][0], 0, -1):
        price[i - 1] = price[i] * spy[i - 1] / spy[i]
    return list(zip(days[:i_b], price))


def write_brkb_file(brkb_df, brka_df):
    """synthetic-brkb.tsv from scratch: build_brkb_prefix on the committed QQQ file's trading days with the
    committed SPY file's moves, then BRK.B's real closes. Prints the checks first: the A share's real year ends
    against the letter's changes (1981-1985), and how B's first close stands against A's over 1,500."""
    data_dir = os.path.join(basedir, DATA_DIR)
    price_file = dict(tickers)
    days = [d for d, _ in read_price_tsv(os.path.join(data_dir, price_file['QQQ']))]
    spy_pairs = read_price_tsv(os.path.join(data_dir, price_file['SPY']))
    a = closes_on(df_to_pairs(brka_df), days)
    year_end = dict(BERKSHIRE_MARKET_VALUE)
    for iso in ['1981-12-31', '1982-12-31', '1983-12-31', '1984-12-31', '1985-12-31']:
        prev = f'{int(iso[:4]) - 1}-12-31'
        real = (a[day_on_or_before(days, iso)] / a[day_on_or_before(days, prev)] - 1) * 100
        print(f"  BRK-A {iso[:4]}: {real:+.1f}% from its closes, {year_end[iso]:+.1f}% in the letter")
    first_b = normalize_ts(brkb_df.index[0])
    print(f"  BRK-B's first close {first_b:%Y-%m-%d}: {cell(brkb_df['Close'].iloc[0]):.2f}, BRK-A / 1500 that day "
          f"{a[day_on_or_before(days, f'{first_b:%Y-%m-%d}')] / 1500:.2f}")
    prefix = build_brkb_prefix(brkb_df, brka_df, days, spy_pairs)
    for iso in ['1953-01-02', '1964-09-30', '1969-12-31', '1974-12-31', '1979-12-31', '1980-03-17', '1996-05-08']:
        d, c = prefix[day_on_or_before(days, iso)]
        print(f"  {d:%Y-%m-%d}: {c:.6g}")
    write_price_tsv(os.path.join(data_dir, price_file['BRK-B']), prefix, brkb_df)
    print(f"  {price_file['BRK-B']}: {len(prefix)} synthesized + {len(brkb_df)} real, "
          f"{prefix[0][0].strftime('%Y-%m-%d')} to {brkb_df.index[-1].strftime('%Y-%m-%d')}")


def yahoo_splits(ticker):
    """Every split Yahoo lists for `ticker`, oldest first, as (day, shares
    ratio: 3.0 for a 3-for-1, 0.2 for a 1-for-5 reverse). Each one that
    data/splits.tsv has no row for is added to it."""
    listed = [(normalize_ts(day), float(shares)) for day, shares in yf.Ticker(ticker).splits.items()]
    stamp = time.strftime('found %Y-%m-%d %H:%M UTC', time.gmtime())
    days = [(f'{day:%Y-%m-%d}', shares) for day, shares in listed]
    for fund, day, split, _ in note_splits(os.path.join(basedir, DATA_DIR, SPLIT_REGISTRY), ticker, days, stamp):
        print(f"  !! SPLIT {fund} {split} on {day}: added to {SPLIT_REGISTRY}")
    return listed


def incremental_refresh():
    """Default daily-cron path. The synthesized pre-IPO prefix of each TSV
    lives in the committed file; we only need to refresh the post-IPO
    real-data tail with fresh yfinance bars (and pick up any Yahoo backfill
    corrections to existing real rows). The prefix follows whatever factor
    Yahoo applied to the history since the last run (a dividend), and a split
    is carried through the day Yahoo's history takes to settle: plan_refresh
    in split_guard.py.

    No ^NDX, no ^SOX, no synthesis logic — those are bootstrap-only concerns
    (use --rebuild). Daily runs touch the ETF TSVs plus the failure-tolerant
    refresh of the signal series (NFCI, the short rate, the Baa spread; see
    below)."""
    data_dir = os.path.join(basedir, DATA_DIR)
    opens = {}
    for ticker, filename in tickers:
        path = os.path.join(data_dir, filename)
        if not os.path.exists(path):
            print(f"  {filename}: missing — run with --rebuild to bootstrap")
            continue
        real_df = fetch(ticker)
        if real_df.empty:
            print(f"  {filename}: yfinance returned no rows; leaving TSV untouched")
            continue
        first_real = normalize_ts(real_df.index[0])
        fresh = df_to_pairs(real_df)
        opens[ticker] = opens_of(real_df)

        def recent_split():
            # A second request, made only when the history looks unusual. If it
            # fails the rows are written as served, and the log says why.
            try:
                listed = yahoo_splits(ticker)
            except Exception as e:
                print(f"  !! {ticker}: Yahoo's split list did not load ({e})")
                return None
            recent = [s for s in listed if 0 <= (fresh[-1][0] - s[0]).days <= RECENT_DAYS]
            return recent[-1] if recent else None

        plan = plan_refresh(read_price_tsv(path), fresh, recent_split)
        last = real_df.index[-1].strftime('%Y-%m-%d')
        if plan.note:
            print(f"  !! {ticker}: {plan.note}")
        if plan.kept is not None:
            write_price_tsv(path, plan.kept, real_df.iloc[plan.start:])
            print(f"  {filename}: {len(plan.kept)} kept + {len(real_df) - plan.start} from Yahoo, through {last}")
        if ticker in high_low:
            hl_path = os.path.join(data_dir, high_low[ticker])
            hl_prefix = [r for r in read_high_low_tsv(hl_path) if r[0] < first_real]
            write_high_low_tsv(hl_path, hl_prefix, real_df)
            print(f"  {high_low[ticker]}: {len(hl_prefix)} preserved + {len(real_df)} real bars, through {last}")
    if opens:
        write_opens_tsv(os.path.join(data_dir, OPENS_FILE), opens)

    # The signal series are LIVE decision inputs (the credit veto reads the
    # NFCI; since 2026-11-28 strategies can read the short rate and the Baa
    # spread), so the cron keeps them current, each by adding the rows after
    # its file's last row. FRED downtime must never break the price refresh
    # above: a failed pull leaves that TSV untouched (refresh_signal_series).
    refresh_signal_series(data_dir)


# === CLI =================================================================
# Default mode: incremental refresh (fast, yfinance-only, no FRED). Used by
# the daily GitHub Actions cron. Pre-IPO synthesized history stays as-is.
# --rebuild: regenerate every TSV from scratch via the backward-synthesis
# pipeline. Needs FRED + index data. Only run when adding a new ticker or
# fixing the synthesis itself.
import argparse
_argp = argparse.ArgumentParser(description='Refresh ETF price TSVs.')
_argp.add_argument('--rebuild', action='store_true',
                   help='Full synthesis from scratch (uses cached FRED rates by '
                        'default — historical rates do not change). Default is '
                        'incremental yfinance refresh.')
_argp.add_argument('--refresh-rates', action='store_true',
                   help='Re-fetch FRED DFF + TB3MS from the network and overwrite '
                        'data/fed-funds-effective.tsv + data/t-bill-3mo.tsv + '
                        'data/short-rates.tsv; data/nfci.tsv and data/baa-spread.tsv '
                        'only gain the rows after their last row (their history is '
                        'never rewritten). On its own it touches nothing else; with '
                        '--rebuild the synthesis uses the fresh rates. Use to '
                        'refresh the committed rate/signal data; not needed for '
                        'synthesis (historical rates do not change).')
_argp.add_argument('--high-low-history', action='store_true',
                   help='Rewrite the high/low files with their pre-launch rows '
                        '(QQQ from ^NDX bars, TQQQ from QQQ at 3x; see '
                        'high_low_history) built from the committed price files. '
                        'Nothing else is touched.')
_argp.add_argument('--soxl-history', action='store_true',
                   help='Rewrite synthetic-soxl.tsv: SOXL\'s real closes plus its '
                        'pre-launch rows from the PHLX Semiconductor index at 3×, '
                        'and before the index from Ken French\'s Chips industry '
                        '(see soxl_history), on the committed QQQ file\'s trading '
                        'days and short rates. Nothing else is touched.')
_argp.add_argument('--soxx-history', action='store_true',
                   help='Rewrite synthetic-soxx.tsv: SOXX\'s real closes plus its '
                        'pre-launch rows from the PHLX Semiconductor index at 1x '
                        'less its fee, and before the index from Ken French\'s '
                        'Chips industry, on the committed QQQ file\'s trading days.')
_argp.add_argument('--soxs-history', action='store_true',
                   help='Rewrite synthetic-soxs.tsv: SOXS\'s real closes plus its '
                        'pre-launch rows from the semiconductor index at -3x by the '
                        'inverse model (cash earning the short rate, fitted drag), '
                        'on the committed QQQ file\'s trading days and short rates. '
                        'Prints the model\'s fit to the real fund. Nothing else is touched.')
_argp.add_argument('--psq-history', action='store_true',
                   help='Rewrite synthetic-psq.tsv: PSQ\'s real closes plus its '
                        'pre-launch rows from the Nasdaq-100 at -1x by the inverse '
                        'model (see INVERSE_QQQ), on the committed QQQ file and short '
                        'rates. Prints the model\'s fit to the real fund. Nothing else is touched.')
_argp.add_argument('--qid-history', action='store_true',
                   help='Rewrite synthetic-qid.tsv the same way at -2x (QID).')
_argp.add_argument('--brkb-history', action='store_true',
                   help='Rewrite synthetic-brkb.tsv: BRK.B\'s real closes plus its '
                        'rows before 1996 from the Class A share back to 1980 and, '
                        'before, the shareholder letter\'s yearly prices with the '
                        'S&P\'s daily moves between them (see BERKSHIRE_MARKET_VALUE), '
                        'on the committed QQQ file\'s trading days. Nothing else is touched.')
_argp.add_argument('--gold-history', action='store_true',
                   help='Rewrite synthetic-gld.tsv: GLD\'s real closes plus its '
                        'pre-launch rows from gold prices (see gold_history), on '
                        'the committed QQQ file\'s trading days. Nothing else is '
                        'touched.')
_argp.add_argument('--split-registry', action='store_true',
                   help='Add to data/splits.tsv every split Yahoo lists for '
                        'every fund that the file has no row for. Run it when '
                        'a fund is added. Nothing else is touched.')
_args = _argp.parse_args()

if _args.split_registry:
    for ticker, _ in tickers:
        print(f"  {ticker}: {len(yahoo_splits(ticker))} splits listed")
    print("Done.")
    sys.exit(0)

if _args.high_low_history:
    build_high_low_files({t: fetch(t) for t in high_low}, fetch_high_low_indexes())
    print("Done.")
    sys.exit(0)

if _args.gold_history:
    write_gld_file(fetch('GLD'))
    print("Done.")
    sys.exit(0)

if _args.soxl_history:
    write_soxl_file(fetch('SOXL'))
    print("Done.")
    sys.exit(0)

if _args.soxx_history:
    write_soxx_file(fetch('SOXX'))
    print("Done.")
    sys.exit(0)

if _args.soxs_history:
    write_soxs_file(fetch('SOXS'))
    print("Done.")
    sys.exit(0)

if _args.brkb_history:
    write_brkb_file(fetch('BRK-B'), fetch('BRK-A'))
    print("Done.")
    sys.exit(0)

if _args.psq_history or _args.qid_history:
    for ticker in [t for t, asked in (('PSQ', _args.psq_history), ('QID', _args.qid_history)) if asked]:
        write_inverse_qqq_file(ticker, fetch(ticker))
    print("Done.")
    sys.exit(0)

if _args.refresh_rates and not _args.rebuild:
    # The rate files in full and the signal series' newest rows, nothing else.
    # Before 2026-11-28 the flag acted only beside --rebuild; alone it ran the
    # incremental refresh, which never pulled a rate file.
    refresh_signal_series(os.path.join(basedir, DATA_DIR), full_rates=True)
    print("Done.")
    sys.exit(0)

if not _args.rebuild:
    incremental_refresh()
    print("Done.")
    sys.exit(0)


# === REBUILD MODE: full synthesis from scratch ===========================
# Everything below this line is the original bootstrap pipeline that builds
# pre-IPO synthesized history by walking index returns backward from each
# ETF's first real trading day.
qqq_df          = fetch('QQQ')                              # auto-adjusted (TR)
qqq_raw_df      = fetch('QQQ', auto_adjust=False)           # split-adjusted only
qld_df          = fetch('QLD')                              # ProShares 2× QQQ, 2006-06-21+
tqqq_df         = fetch('TQQQ')
spy_df          = fetch('SPY')
sso_df          = fetch('SSO')                              # ProShares 2× S&P500, 2006-06-21+
spxl_df         = fetch('SPXL')                             # Direxion 3× S&P500, 2008-11-05+
gld_df          = fetch('GLD')                              # SPDR Gold Shares, 2004-11-18+
sqqq_df         = fetch('SQQQ')                             # ProShares UltraPro Short QQQ, 2010-02-11+
soxl_df         = fetch('SOXL')                             # Direxion 3× semiconductors, 2010-03-11+
soxx_df         = fetch('SOXX')                             # iShares Semiconductor, 2001-07-13+
soxs_df         = fetch('SOXS')                             # Direxion -3× semiconductors, 2010-03-11+
psq_df          = fetch('PSQ')                              # ProShares Short QQQ (-1×), 2006-06-21+
qid_df          = fetch('QID')                              # ProShares UltraShort QQQ (-2×), 2006-07-13+
brkb_df         = fetch('BRK-B')                            # Berkshire Hathaway Class B, 1996-05-09+
brka_df         = fetch('BRK-A')                            # Berkshire Hathaway Class A, 1980-03-17+ (BRK.B's moves before 1996)
ndx_df          = fetch('^NDX')
gspc_df         = fetch('^GSPC')
sp500tr_df      = fetch('^SP500TR')

ndx_pairs       = extend_with_csv(df_to_pairs(ndx_df), read_ndx_csv())
qqq_pairs       = df_to_pairs(qqq_df)                       # = QQQ_adj
sp500tr_pairs   = df_to_pairs(sp500tr_df)
ndx_start       = ndx_pairs[0][0] if ndx_pairs else df_to_pairs(ndx_df)[0][0]
gspc_clipped    = [(d, c) for d, c in df_to_pairs(gspc_df) if d >= ndx_start]

# Fetch FRED short-rate series for financing-cost correction. Done after the
# yfinance pulls so that if FRED rate-limits us, we still have fresh price
# data; the synthesis just falls back to the naive formula until next run.
dff_pairs       = fetch_fred('DFF',   DFF_START,  fallback_path=os.path.join(basedir, DATA_DIR, 'fed-funds-effective.tsv'), force_remote=_args.refresh_rates)  # daily 1954+
tbms_pairs      = fetch_fred('TB3MS', TBMS_START, fallback_path=os.path.join(basedir, DATA_DIR, 't-bill-3mo.tsv'),           force_remote=_args.refresh_rates)  # monthly 1934+
# Chicago Fed NFCI (weekly, 1971+). Not a synthesis input — it feeds the
# NFCI-credit-veto strategy in the app (js/data.js aligns it to trading days
# with a 7-day publication lag). Refreshed alongside the rate files, by adding
# the weeks after the committed file's last row (append_new_readings).
nfci_pairs      = fetch_fred('NFCI',  '1971-01-01', fallback_path=os.path.join(basedir, DATA_DIR, 'nfci.tsv'),               force_remote=_args.refresh_rates)  # weekly 1971+
# Moody's Baa spread (daily, 1986+; BAA10Y_START), a strategy input like the NFCI, refreshed the same way.
baa_pairs       = fetch_fred('BAA10Y', BAA10Y_START, fallback_path=os.path.join(basedir, DATA_DIR, 'baa-spread.tsv'),        force_remote=_args.refresh_rates)  # daily 1986+
combined_rates  = build_combined_rates(dff_pairs, tbms_pairs)
rate_map        = dict(combined_rates)                      # Timestamp → percent

# Build derived NDX-TR pairs: ^NDX × QQQ_adj / QQQ_raw, only for dates where
# all three are available (1999-03-10 onwards). Real daily data on both sides.
ndx_map     = dict(ndx_pairs)
qqq_adj_map = {d: cell(row['Adj Close']) for d, row in qqq_raw_df.iterrows()}
qqq_raw_map = {d: cell(row['Close'])     for d, row in qqq_raw_df.iterrows()}
ndx_tr_pairs = []
for d in sorted(qqq_adj_map):
    if d in ndx_map and d in qqq_raw_map and qqq_raw_map[d] > 0:
        ndx_tr_pairs.append((d, ndx_map[d] * qqq_adj_map[d] / qqq_raw_map[d]))

# ---- QQQ pre-1999 (single phase, ^NDX) ----
qqq_prefix_rows, _ = walk_backward(
    ndx_pairs,
    anchor_date=qqq_df.index[0],
    anchor_price=cell(qqq_df['Close'].iloc[0]),
    leverage=1,
    expense_daily=QQQ_EXPENSE_DAILY,
)


# ---- TQQQ: two-phase to avoid double-deducting QQQ expense pre-1999 ----
# Phase 1: 1999 → 2010, walk through derived NDX-TR (real daily ^NDX × QQQ_adj
# / QQQ_raw). The QQQ_exp on both sides cancels, leaving a clean NDX-TR daily
# return — closer to real TQQQ's swap-tracking behavior than chaining through
# real QQQ_adj alone (which would over-deduct 3*QQQ_exp = 0.6%/yr).
# rate_map is passed in so the synthesis subtracts (L-1)×rate financing cost
# per day, matching how real leveraged ETFs operate. Without this, synthesis
# would overstate real TQQQ by ~2×rate per year (huge in 1970s-80s high-rate
# eras, small in 2010-2021 ZIRP era).
phase1_rows, phase1_pairs = walk_backward(
    ndx_tr_pairs,
    anchor_date=tqqq_df.index[0],
    anchor_price=cell(tqqq_df['Close'].iloc[0]),
    leverage=3,
    expense_daily=TQQQ_EXPENSE_DAILY,
    rate_map=rate_map,
    rate_spread=TQQQ_SWAP_SPREAD,
)
# Phase 2: pre-1999, walk through ^NDX directly anchored on phase 1's earliest
# synth value. Net daily error ~ -3*dividend_yield = ~-1.5-2%/yr (price-only).
if phase1_pairs:
    p2_anchor_date, p2_anchor_price = phase1_pairs[0]
    phase2_rows, _ = walk_backward(
        ndx_pairs, p2_anchor_date, p2_anchor_price,
        leverage=3, expense_daily=TQQQ_EXPENSE_DAILY,
        rate_map=rate_map,
        rate_spread=TQQQ_SWAP_SPREAD,
    )
    tqqq_prefix_rows = phase2_rows + phase1_rows
else:
    tqqq_prefix_rows = phase1_rows


# ---- QLD: real ProShares 2× QQQ from 2006-06-21, synthesized prefix ----
# Mirrors the TQQQ two-phase chain but with leverage=2, expense=0.95%/yr,
# and ~half the swap spread (2× swaps are the most liquid leverage tier).
qld_phase1_rows, qld_phase1_pairs = walk_backward(
    ndx_tr_pairs,
    anchor_date=qld_df.index[0],
    anchor_price=cell(qld_df['Close'].iloc[0]),
    leverage=2,
    expense_daily=QLD_EXPENSE_DAILY,
    rate_map=rate_map,
    rate_spread=QLD_SWAP_SPREAD,
)
if qld_phase1_pairs:
    qld_p2_d, qld_p2_p = qld_phase1_pairs[0]
    qld_phase2_rows, _ = walk_backward(
        ndx_pairs, qld_p2_d, qld_p2_p,
        leverage=2, expense_daily=QLD_EXPENSE_DAILY,
        rate_map=rate_map,
        rate_spread=QLD_SWAP_SPREAD,
    )
    qld_prefix_rows = qld_phase2_rows + qld_phase1_rows
else:
    qld_prefix_rows = qld_phase1_rows




# ---- SPY: two-phase to use real S&P TR data where available ----
# Phase 1: 1988 → 1993, walk through ^SP500TR (real total-return index)
spy_phase1_rows, spy_phase1_pairs = walk_backward(
    sp500tr_pairs,
    anchor_date=spy_df.index[0],
    anchor_price=cell(spy_df['Close'].iloc[0]),
    leverage=1,
    expense_daily=SPY_EXPENSE_DAILY,
)
# Phase 2: 1985 → 1987, walk through ^GSPC (price-only fallback)
if spy_phase1_pairs:
    s2_anchor_date, s2_anchor_price = spy_phase1_pairs[0]
    spy_phase2_rows, _ = walk_backward(
        gspc_clipped, s2_anchor_date, s2_anchor_price,
        leverage=1, expense_daily=SPY_EXPENSE_DAILY,
    )
    spy_prefix_rows = spy_phase2_rows + spy_phase1_rows
else:
    spy_prefix_rows = spy_phase1_rows


# ---- SSO: real ProShares 2× S&P500 from 2006-06-21, synthesized prefix ----
# Mirrors QLD's two-phase chain but on the S&P 500. Phase 1 walks back through
# ^SP500TR (real S&P total-return index, 1988+); phase 2 falls back to ^GSPC
# (price-only, the only signal we have pre-1988). The missing dividends cost
# ~3.7-4.0 pp/yr at 1× in the years adjacent to the gap, so ~2× that here.
sso_phase1_rows, sso_phase1_pairs = walk_backward(
    sp500tr_pairs,
    anchor_date=sso_df.index[0],
    anchor_price=cell(sso_df['Close'].iloc[0]),
    leverage=2,
    expense_daily=SSO_EXPENSE_DAILY,
    rate_map=rate_map,
    rate_spread=SSO_SWAP_SPREAD,
)
if sso_phase1_pairs:
    sso_p2_d, sso_p2_p = sso_phase1_pairs[0]
    sso_phase2_rows, _ = walk_backward(
        gspc_clipped, sso_p2_d, sso_p2_p,
        leverage=2, expense_daily=SSO_EXPENSE_DAILY,
        rate_map=rate_map,
        rate_spread=SSO_SWAP_SPREAD,
    )
    sso_prefix_rows = sso_phase2_rows + sso_phase1_rows
else:
    sso_prefix_rows = sso_phase1_rows


# ---- SPXL: real Direxion 3× S&P500 from 2008-11-05, synthesized prefix ----
# Same shape as SSO but leverage=3 and a higher financing-cost burden.
spxl_phase1_rows, spxl_phase1_pairs = walk_backward(
    sp500tr_pairs,
    anchor_date=spxl_df.index[0],
    anchor_price=cell(spxl_df['Close'].iloc[0]),
    leverage=3,
    expense_daily=SPXL_EXPENSE_DAILY,
    rate_map=rate_map,
    rate_spread=SPXL_SWAP_SPREAD,
)
if spxl_phase1_pairs:
    spxl_p2_d, spxl_p2_p = spxl_phase1_pairs[0]
    spxl_phase2_rows, _ = walk_backward(
        gspc_clipped, spxl_p2_d, spxl_p2_p,
        leverage=3, expense_daily=SPXL_EXPENSE_DAILY,
        rate_map=rate_map,
        rate_spread=SPXL_SWAP_SPREAD,
    )
    spxl_prefix_rows = spxl_phase2_rows + spxl_phase1_rows
else:
    spxl_prefix_rows = spxl_phase1_rows


# ---- SQQQ: real ProShares UltraPro Short QQQ (-3x) from 2010-02-11 ----
sqqq_p1_rows, sqqq_p1_pairs = walk_backward_inverse(
    ndx_tr_pairs, sqqq_df.index[0], cell(sqqq_df['Close'].iloc[0]), rate_map)
if sqqq_p1_pairs:
    sq_d, sq_p = sqqq_p1_pairs[0]
    sqqq_p2_rows, _ = walk_backward_inverse(ndx_pairs, sq_d, sq_p, rate_map)
    sqqq_prefix_rows = sqqq_p2_rows + sqqq_p1_rows
else:
    sqqq_prefix_rows = sqqq_p1_rows


# ---- GLD: real SPDR Gold Shares from 2004-11-18, gold-price prefix ----
# On QQQ's trading days, so the files share one calendar (build_gld_prefix).
qqq_days = [parse_tsv_date(s) for s, _ in qqq_prefix_rows] + [normalize_ts(d) for d in qqq_df.index]
gld_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in build_gld_prefix(gld_df, qqq_days)]

# ---- SOXL: real from 2010-03-11, 3× the semiconductor index with financing before (semis_index) ----
soxl_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in build_soxl_prefix(soxl_df, qqq_days, rate_map)]
soxx_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in build_soxx_prefix(soxx_df, qqq_days)]
soxs_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in build_soxs_prefix(soxs_df, qqq_days, rate_map)]

# ---- PSQ and QID: real from 2006, the Nasdaq-100 at -1x / -2x by the inverse model before (INVERSE_QQQ) ----
# On the QQQ series this run builds, its prefix and then its real closes.
qqq_built = [(parse_tsv_date(s), c) for s, c in qqq_prefix_rows] + df_to_pairs(qqq_df)
psq_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in inverse_qqq_prefix('PSQ', psq_df, qqq_built, rate_map)]
qid_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in inverse_qqq_prefix('QID', qid_df, qqq_built, rate_map)]

# ---- BRK.B: real from 1996-05-09, the A share before, the letter's yearly prices before 1980 (BERKSHIRE_MARKET_VALUE) ----
spy_built = [(parse_tsv_date(s), c) for s, c in spy_prefix_rows] + df_to_pairs(spy_df)
brkb_prefix_rows = [(d.strftime('%-m/%-d/%Y 16:00:00'), c) for d, c in build_brkb_prefix(brkb_df, brka_df, qqq_days, spy_built)]


prefix_by_ticker = {'QQQ': qqq_prefix_rows, 'QLD': qld_prefix_rows,
                    'TQQQ': tqqq_prefix_rows, 'SPY': spy_prefix_rows,
                    'SSO': sso_prefix_rows, 'SPXL': spxl_prefix_rows,
                    'SQQQ': sqqq_prefix_rows, 'GLD': gld_prefix_rows, 'SOXL': soxl_prefix_rows, 'SOXX': soxx_prefix_rows, 'SOXS': soxs_prefix_rows,
                    'PSQ': psq_prefix_rows, 'QID': qid_prefix_rows, 'BRK-B': brkb_prefix_rows}
real_by_ticker   = {'QQQ': qqq_df, 'QLD': qld_df, 'TQQQ': tqqq_df, 'SPY': spy_df,
                    'SSO': sso_df, 'SPXL': spxl_df, 'SQQQ': sqqq_df, 'GLD': gld_df, 'SOXL': soxl_df, 'SOXX': soxx_df, 'SOXS': soxs_df,
                    'PSQ': psq_df, 'QID': qid_df, 'BRK-B': brkb_df}

data_dir = os.path.join(basedir, DATA_DIR)
os.makedirs(data_dir, exist_ok=True)

for ticker, filename in tickers:
    data = real_by_ticker[ticker]
    prefix_rows = prefix_by_ticker.get(ticker, [])
    path = os.path.join(data_dir, filename)

    with open(path, 'w') as f:
        f.write('Date\tClose\n')
        for date_str, close in prefix_rows:
            f.write(f'{date_str}\t{fmt_close(close)}\n')
        for date, row in data.iterrows():
            date_str = date.strftime('%-m/%-d/%Y 16:00:00')
            f.write(f'{date_str}\t{fmt_close(cell(row["Close"]))}\n')

    if prefix_rows:
        first = prefix_rows[0][0].split(' ')[0]
        last = data.index[-1].strftime('%Y-%m-%d')
        print(f"  {filename}: {len(prefix_rows)} synthesized + {len(data)} real, {first} to {last}")
    else:
        start = data.index[0].strftime('%Y-%m-%d')
        end = data.index[-1].strftime('%Y-%m-%d')
        print(f"  {filename}: {len(data)} rows, {start} to {end}")

build_high_low_files(real_by_ticker, fetch_high_low_indexes())
write_opens_tsv(os.path.join(data_dir, OPENS_FILE), {ticker: opens_of(df) for ticker, df in real_by_ticker.items()})

# === Write rate files =====================================================
# Same TSV format as the price files so they're trivial to load with the same
# parser. Daily granularity post-1954, monthly forward-filled pre-1954.
write_rate_tsv(os.path.join(data_dir, 'fed-funds-effective.tsv'), dff_pairs)
write_rate_tsv(os.path.join(data_dir, 't-bill-3mo.tsv'),          tbms_pairs)
write_rate_tsv(os.path.join(data_dir, 'short-rates.tsv'),         combined_rates)
nfci_pairs = append_new_readings(read_rate_tsv(os.path.join(data_dir, 'nfci.tsv')), nfci_pairs)
write_rate_tsv(os.path.join(data_dir, 'nfci.tsv'),                nfci_pairs)
baa_pairs = append_new_readings(read_rate_tsv(os.path.join(data_dir, 'baa-spread.tsv')), baa_pairs)
write_rate_tsv(os.path.join(data_dir, 'baa-spread.tsv'),          baa_pairs)
print(f"  fed-funds-effective.tsv: {len(dff_pairs)} daily rows, {dff_pairs[0][0].strftime('%Y-%m-%d')} to {dff_pairs[-1][0].strftime('%Y-%m-%d')}")
print(f"  t-bill-3mo.tsv:          {len(tbms_pairs)} monthly rows, {tbms_pairs[0][0].strftime('%Y-%m-%d')} to {tbms_pairs[-1][0].strftime('%Y-%m-%d')}")
print(f"  short-rates.tsv:         {len(combined_rates)} daily rows, {combined_rates[0][0].strftime('%Y-%m-%d')} to {combined_rates[-1][0].strftime('%Y-%m-%d')}")
print(f"  nfci.tsv:                {len(nfci_pairs)} weekly rows, {nfci_pairs[0][0].strftime('%Y-%m-%d')} to {nfci_pairs[-1][0].strftime('%Y-%m-%d')}")
print(f"  baa-spread.tsv:          {len(baa_pairs)} daily rows, {baa_pairs[0][0].strftime('%Y-%m-%d')} to {baa_pairs[-1][0].strftime('%Y-%m-%d')}")

print("Done.")
