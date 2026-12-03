"""Daily USD price history per DefiLlama coin id, kept for good in data/price_history.sqlite.

Past prices never change, so each (coin, day) is fetched once; later only the days since the last fetch are asked
for. A separate file from the fetch cache (data/txclass.sqlite), so the web app never waits on a running sync's
write lock. Days a coin has no price for (before it existed) are remembered as covered, so they aren't re-asked.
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

DAY = 86400
MAX_POINTS = 500  # DefiLlama /chart: coins x span per request
FILE = "data/price_history.sqlite"
SCHEMA = """
CREATE TABLE IF NOT EXISTS prices (coin TEXT NOT NULL, day INTEGER NOT NULL, usd REAL NOT NULL, PRIMARY KEY (coin, day));
CREATE TABLE IF NOT EXISTS coverage (coin TEXT PRIMARY KEY, first INTEGER NOT NULL, through INTEGER NOT NULL);
"""
Fetch = Callable[[list[str], int, int], dict[str, Any]]  # (coins, start day, span) -> DefiLlama "coins" object


def _llama(coins: list[str], start: int, span: int) -> dict[str, Any]:
    body = HttpClient(8).request_json("GET", "https://coins.llama.fi/chart/" + ",".join(coins), params={
        "start": start, "span": span, "period": "1d", "searchWidth": "12h"})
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
        until -= until % DAY
        need = {c: min(d - d % DAY, until) for c, d in need.items()}
        with self.lock:
            con = self._db()
            try:
                have = {c: (f, t) for c, f, t in con.execute("SELECT coin, first, through FROM coverage")}
                gaps: dict[tuple[int, int], list[str]] = defaultdict(list)  # (start, days) -> coins
                for c, first in need.items():
                    f, t = have.get(c, (until + DAY, until))  # nothing yet: one gap [first, until]
                    if first < f:
                        gaps[(first, (min(f - DAY, until) - first) // DAY + 1)].append(c)
                    if t < until and c in have:
                        gaps[(t + DAY, (until - t) // DAY)].append(c)
                jobs = []  # (coins, start, span), within the per-request point limit
                for (start, days), coins in gaps.items():
                    for s in range(start, start + days * DAY, MAX_POINTS * DAY):
                        span = min(MAX_POINTS, (start + days * DAY - s) // DAY)
                        per = max(1, MAX_POINTS // span)
                        jobs += [(coins[k:k + per], s, span) for k in range(0, len(coins), per)]
                with ThreadPoolExecutor(8) as pool:
                    results = list(pool.map(self._get, jobs))
                failed = {c for (coins, _s, _n), got in zip(jobs, results) if got is None for c in coins}
                for (coins, s, span), got in zip(jobs, results):
                    if got is None:
                        continue
                    end = s + (span - 1) * DAY
                    rows = [(cid, round(int(p["timestamp"]) / DAY) * DAY, float(p["price"]))
                            for cid, v in got.items() for p in v.get("prices", [])]
                    con.executemany("INSERT OR REPLACE INTO prices VALUES (?,?,?)",
                                    [r for r in rows if s <= r[1] <= end])
                    for c in coins:
                        if c in failed:  # coverage stays contiguous: a missed chunk is asked for again
                            continue
                        f, t = have.get(c, (s, end))
                        have[c] = (min(f, s), max(t, end))
                        con.execute("INSERT OR REPLACE INTO coverage VALUES (?,?,?)", (c, *have[c]))
                con.commit()
                out: dict[str, list[tuple[int, float]]] = {}
                for c, first in need.items():
                    out[c] = [(d, p) for d, p in con.execute(
                        "SELECT day, usd FROM prices WHERE coin=? AND day BETWEEN ? AND ? ORDER BY day",
                        (c, first, until))]
                return out
            finally:
                con.close()

    def _get(self, job: tuple[list[str], int, int]) -> dict[str, Any] | None:
        try:
            return self.fetch(*job)
        except Exception:  # offline or refused: those days are asked for again next time
            return None
