"""Stored daily price history: each (coin, day) fetched once; later calls ask only for the new days."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from loledger.web.pricehist import DAY, FILE, HOUR, HOURLY_DAYS, PriceHistory

D0 = 1_700_000_000 - 1_700_000_000 % DAY


def _fake(calls: list[tuple[list[str], int, int]], fail: set[int] | None = None) -> Any:
    def fetch(coins: list[str], start: int, span: int, unit: int = DAY) -> dict[str, Any]:
        assert unit == DAY
        calls.append((coins, start, span))
        if fail and start in fail:
            raise OSError("offline")
        return {c: {"prices": [{"timestamp": start + k * DAY + 30, "price": (start + k * DAY - D0) / DAY}
                               for k in range(span) if start + k * DAY >= D0 + (2 * DAY if c == "new" else 0)]}
                for c in coins}
    return fetch


def test_fetched_once_then_only_new_days(tmp_path: Path) -> None:
    calls: list[tuple[list[str], int, int]] = []
    ph = PriceHistory(tmp_path, _fake(calls))
    got = ph.daily({"eth": D0, "new": D0}, D0 + 9 * DAY)
    assert got["eth"] == [(D0 + k * DAY, float(k)) for k in range(10)]
    assert got["new"][0] == (D0 + 2 * DAY, 2.0)  # no price before it existed
    assert calls == [(["eth", "new"], D0, 10)]  # both in one request (2 x 10 points)
    calls.clear()
    assert ph.daily({"eth": D0 + 3 * DAY, "new": D0}, D0 + 9 * DAY + 5)["eth"][0] == (D0 + 3 * DAY, 3.0)
    assert calls == []  # all stored, including the days "new" has no price for
    ph.daily({"eth": D0 - 2 * DAY}, D0 + 12 * DAY)
    assert sorted(calls) == [(["eth"], D0 - 2 * DAY, 2), (["eth"], D0 + 10 * DAY, 3)]  # only the two gaps


def test_long_history_is_split_and_a_failed_chunk_is_retried(tmp_path: Path) -> None:
    calls: list[tuple[list[str], int, int]] = []
    ph = PriceHistory(tmp_path, _fake(calls, fail={D0 + 500 * DAY}))
    got = ph.daily({"btc": D0}, D0 + 699 * DAY)
    assert sorted((s, n) for _c, s, n in calls) == [(D0, 500), (D0 + 500 * DAY, 200)]
    assert len(got["btc"]) == 500
    calls.clear()
    ph.fetch = _fake(calls)
    assert len(PriceHistory(tmp_path, ph.fetch).daily({"btc": D0}, D0 + 699 * DAY)["btc"]) == 700
    assert calls  # the missed chunk was asked for again


def test_hourly_keeps_only_the_last_days_and_fetches_new_hours(tmp_path: Path) -> None:
    calls: list[tuple[list[str], int, int, int]] = []

    def fetch(coins: list[str], start: int, span: int, unit: int) -> dict[str, Any]:
        calls.append((coins, start, span, unit))
        return {c: {"prices": [{"timestamp": start + k * HOUR, "price": 1.0} for k in range(span)]} for c in coins}

    ph = PriceHistory(tmp_path, fetch)
    now = D0 + 20 * DAY + 1800  # half past the hour
    got = ph.hourly({"eth": now - 2 * DAY}, now)
    assert got["eth"][0][0] == now - 1800 - 2 * DAY and got["eth"][-1][0] == now - 1800 - HOUR  # last complete hour
    assert calls == [(["eth"], now - 1800 - 2 * DAY, 48, HOUR)]
    calls.clear()
    later = now + 3 * HOUR
    ph.hourly({"eth": later - DAY}, later)
    assert calls == [(["eth"], now - 1800, 3, HOUR)]  # just the new hours
    calls.clear()
    much_later = now + 30 * DAY  # everything stored is now too old: deleted, and asked for again
    got = ph.hourly({"eth": much_later - 30 * DAY}, much_later)
    assert got["eth"][0][0] == much_later - 1800 - HOUR - HOURLY_DAYS * DAY  # clipped to the kept window
    with sqlite3.connect(tmp_path / FILE) as con:
        assert con.execute("SELECT MIN(hour) FROM hourly").fetchone()[0] >= much_later - 1800 - HOUR - HOURLY_DAYS * DAY


def test_hourly_past_is_fetched_for_the_view_and_not_stored(tmp_path: Path) -> None:
    calls: list[tuple[list[str], int, int, int]] = []

    def fetch(coins: list[str], start: int, span: int, unit: int) -> dict[str, Any]:
        calls.append((coins, start, span, unit))
        return {c: {"prices": [{"timestamp": start + k * HOUR + 5, "price": 2.0} for k in range(span)]} for c in coins}

    ph = PriceHistory(tmp_path, fetch)
    got = ph.hourly_past({"eth": D0, "btc": D0 + HOUR}, D0 + DAY)
    assert sorted(calls) == [(["btc"], D0 + HOUR, 24, HOUR), (["eth"], D0, 25, HOUR)]
    assert got["eth"][0] == (D0, 2.0) and len(got["btc"]) == 24
    assert not (tmp_path / FILE).exists()  # nothing written
