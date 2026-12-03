"""USD price history per DefiLlama coin id, in data/price_history.sqlite: daily prices kept for good, hourly prices
for the last HOURLY_DAYS days (the 1D / 1W chart ranges; older hours are deleted).

Past prices never change, so each (coin, day or hour) is fetched once; later only the time since the last fetch is
asked for. A separate file from the fetch cache (data/txclass.sqlite), so the web app never waits on a running sync's
write lock. Times a coin has no price for (before it existed) are remembered as covered, so they aren't re-asked.
"""

from __future__ import annotations

import sqlite3
import threading
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from ..http import HttpClient

DAY, HOUR = 86400, 3600
HOURLY_DAYS = 8
MAX_POINTS = 500  # DefiLlama /chart: coins x span per request
FILE = "data/price_history.sqlite"
SCHEMA = """
CREATE TABLE IF NOT EXISTS prices (coin TEXT NOT NULL, day INTEGER NOT NULL, usd REAL NOT NULL, PRIMARY KEY (coin, day));
CREATE TABLE IF NOT EXISTS coverage (coin TEXT PRIMARY KEY, first INTEGER NOT NULL, through INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hourly (coin TEXT NOT NULL, hour INTEGER NOT NULL, usd REAL NOT NULL, PRIMARY KEY (coin, hour));
CREATE TABLE IF NOT EXISTS hourly_coverage (coin TEXT PRIMARY KEY, first INTEGER NOT NULL, through INTEGER NOT NULL);
"""
TABLES = {DAY: ("prices", "day", "coverage"), HOUR: ("hourly", "hour", "hourly_coverage")}
Fetch = Callable[[list[str], int, int, int], dict[str, Any]]  # (coins, start, span, unit) -> DefiLlama "coins"


def _llama(coins: list[str], start: int, span: int, unit: int) -> dict[str, Any]:
    period, width = ("1d", "12h") if unit == DAY else ("1h", "30m")
    body = HttpClient(8).request_json("GET", "https://coins.llama.fi/chart/" + ",".join(coins), params={
        "start": start, "span": span, "period": period, "searchWidth": width})
    return dict((body or {}).get("coins", {}))


class PriceHistory:
    def __init__(self, root: Path, fetch: Fetch = _llama) -> None:
        self.path = root / FILE
        self.fetch = fetch
        self.lock = threading.Lock()

    def _db(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self.path, timeout=30)
        con.executescript(SCHEMA)
        return con

    def daily(self, need: dict[str, int], until: int) -> dict[str, list[tuple[int, float]]]:
        """coin -> [(day, usd)] from each coin's first needed day through `until` (day starts, UTC). What isn't
        stored yet is fetched first; a failed request leaves its days to the next call."""
        return self._series(DAY, need, until)

    def hourly(self, need: dict[str, int], now: int) -> dict[str, list[tuple[int, float]]]:
        """coin -> [(hour, usd)] through the last complete hour, for at most the last HOURLY_DAYS days."""
        until = now - now % HOUR - HOUR
        return self._series(HOUR, need, until, keep_from=until - HOURLY_DAYS * DAY)

    def hourly_past(self, need: dict[str, int], until: int) -> dict[str, list[tuple[int, float]]]:
        """Hourly prices for a span older than the kept window (a chart moved back in time): fetched, not stored."""
        until -= until % HOUR
        need = {c: min(d - d % HOUR, until) for c, d in need.items()}
        groups: dict[int, list[str]] = defaultdict(list)
        for c, first in need.items():
            groups[first].append(c)
        jobs = []
        for first, coins in groups.items():
            span = min(MAX_POINTS, (until - first) // HOUR + 1)
            per = max(1, MAX_POINTS // span)
            jobs += [(coins[k:k + per], first, span) for k in range(0, len(coins), per)]
        out: dict[str, list[tuple[int, float]]] = {c: [] for c in need}
        with ThreadPoolExecutor(8) as pool:
            for got in pool.map(lambda j: self._get(j, HOUR), jobs):
                for cid, v in (got or {}).items():
                    if cid in out:
                        out[cid] = sorted((round(int(p["timestamp"]) / HOUR) * HOUR, float(p["price"]))
                                          for p in v.get("prices", []))
        return out

    def _series(self, unit: int, need: dict[str, int], until: int,
                keep_from: int | None = None) -> dict[str, list[tuple[int, float]]]:
        table, col, cov = TABLES[unit]
        until -= until % unit
        need = {c: min(max(d - d % unit, keep_from or d - d % unit), until) for c, d in need.items()}
        with self.lock:
            con = self._db()
            try:
                if keep_from is not None:  # only a recent window is kept
                    con.execute(f"DELETE FROM {table} WHERE {col} < ?", (keep_from,))
                    con.execute(f"DELETE FROM {cov} WHERE through < ?", (keep_from,))
                    con.execute(f"UPDATE {cov} SET first = ? WHERE first < ?", (keep_from, keep_from))
                have = {c: (f, t) for c, f, t in con.execute(f"SELECT coin, first, through FROM {cov}")}
                gaps: dict[tuple[int, int], list[str]] = defaultdict(list)  # (start, points) -> coins
                for c, first in need.items():
                    f, t = have.get(c, (until + unit, until))  # nothing yet: one gap [first, until]
                    if first < f:
                        gaps[(first, (min(f - unit, until) - first) // unit + 1)].append(c)
                    if t < until and c in have:
                        gaps[(t + unit, (until - t) // unit)].append(c)
                jobs = []  # (coins, start, span), within the per-request point limit
                for (start, n), coins in gaps.items():
                    for s in range(start, start + n * unit, MAX_POINTS * unit):
                        span = min(MAX_POINTS, (start + n * unit - s) // unit)
                        per = max(1, MAX_POINTS // span)
                        jobs += [(coins[k:k + per], s, span) for k in range(0, len(coins), per)]
                with ThreadPoolExecutor(8) as pool:
                    results = list(pool.map(lambda j: self._get(j, unit), jobs))
                failed = {c for (coins, _s, _n), got in zip(jobs, results) if got is None for c in coins}
                for (coins, s, span), got in zip(jobs, results):
                    if got is None:
                        continue
                    end = s + (span - 1) * unit
                    rows = [(cid, round(int(p["timestamp"]) / unit) * unit, float(p["price"]))
                            for cid, v in got.items() for p in v.get("prices", [])]
                    con.executemany(f"INSERT OR REPLACE INTO {table} VALUES (?,?,?)",
                                    [r for r in rows if s <= r[1] <= end])
                    for c in coins:
                        if c in failed:  # coverage stays contiguous: a missed chunk is asked for again
                            continue
                        f, t = have.get(c, (s, end))
                        have[c] = (min(f, s), max(t, end))
                        con.execute(f"INSERT OR REPLACE INTO {cov} VALUES (?,?,?)", (c, *have[c]))
                con.commit()
                out: dict[str, list[tuple[int, float]]] = {}
                for c, first in need.items():
                    out[c] = [(d, p) for d, p in con.execute(
                        f"SELECT {col}, usd FROM {table} WHERE coin=? AND {col} BETWEEN ? AND ? ORDER BY {col}",
                        (c, first, until))]
                return out
            finally:
                con.close()

    def _get(self, job: tuple[list[str], int, int], unit: int) -> dict[str, Any] | None:
        try:
            return self.fetch(*job, unit)
        except Exception:  # offline or refused: those days are asked for again next time
            return None
