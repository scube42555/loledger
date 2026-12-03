from __future__ import annotations

from decimal import Decimal

from loledger.costbasis import Leg
from loledger.web.data import fiat_balances


def _leg(acct: str, fam: str, amount: str) -> Leg:
    return Leg(0, acct, 0, "tx", "w", acct, fam.upper(), fam, Decimal(amount), None, "SWAP", "exchange_trade",
               "", "", "")


def test_usd_cash_per_exchange_from_its_usd_legs() -> None:
    legs = [_leg("Gemini", "usd", "1000"), _leg("Gemini", "usd", "-400.50"), _leg("Gemini", "btc", "1"),
            _leg("Kraken", "usd", "0.004"),  # dust
            _leg("MEXC", "usd", "5"),  # closed
            _leg("Coinbase", "usd", "100"), _leg("Coinbase", "usd", "-100")]  # spent
    assert fiat_balances(legs, {"MEXC": "2025-08-01"}) == {"Gemini": Decimal("599.50")}


def _bare(res: object) -> object:
    from loledger.web.data import AppData

    d = AppData.__new__(AppData)
    d.res = res  # type: ignore[assignment]
    d.timeline, d.price_ids = {}, {}

    class NoPrices:  # offline: the user's own prices are used
        def daily(self, need: object, until: int) -> dict[str, list[tuple[int, float]]]:
            return {}

        hourly = hourly_past = daily

    d.price_history = NoPrices()  # type: ignore[assignment]
    return d


def test_income_average_is_over_the_last_12_complete_months() -> None:
    from datetime import UTC, datetime

    from loledger.costbasis import Income, Result

    def at(day: str, usd: str) -> Income:
        return Income(int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp()), "A", "eth", Decimal(1),
                      Decimal(usd), "staking_reward", "t")

    res = Result(income=[at("2025-11-30", "999"),  # 13 months back: out
                         at("2025-12-01", "120"), at("2026-06-15", "60"), at("2026-11-30", "60"),
                         at("2026-12-01", "7")])  # this month: shown, not averaged
    s = _bare(res).income_stats(today=datetime(2026, 12, 2, tzinfo=UTC))  # type: ignore[attr-defined]
    assert (s["first"], s["last"], s["total"], s["avg"]) == ("2025-12", "2026-11", Decimal(240), Decimal(20))
    assert s["ytd_months"] == 11 and s["ytd_avg"] == Decimal(120) / 11
    assert s["this_month"] == Decimal(7) and len(s["months"]) == 12
    assert _bare(res).income_stats("B", today=datetime(2026, 12, 2, tzinfo=UTC))["total"] == 0  # type: ignore[attr-defined]


def test_value_series_uses_each_days_holdings_and_own_prices_offline() -> None:
    from datetime import UTC, datetime

    from loledger.costbasis import Result

    def ts(day: str) -> int:
        return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp())

    res = Result(daily={"2026-01-01": {"eth": (Decimal(1), Decimal(100))},
                        "2026-01-03": {"eth": (Decimal(2), Decimal(250))}})
    d = _bare(res)
    d.timeline = {"eth": [(ts("2026-01-01"), Decimal(1000)), (ts("2026-01-03"), Decimal(1500))]}  # type: ignore[attr-defined]
    pts = d.value_series(ts("2025-12-01"), ts("2026-01-05"), points=5)  # type: ignore[attr-defined]
    assert pts[0]["t"] == ts("2026-01-01")  # starts at the first holding, not before
    assert [(p["mv"], p["cost"]) for p in pts] == [(1000, 100), (1000, 100), (3000, 250), (3000, 250), (3000, 250)]
    assert all(b["t"] - a["t"] == 86400 for a, b in zip(pts, pts[1:]))  # 4 days in 4 steps
