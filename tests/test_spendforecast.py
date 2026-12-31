from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

from loledger import spendforecast as sf
from loledger.banking import BankTxn
from loledger.spending import Item

TODAY = date(2026, 12, 30)


def item(d: str, desc: str, amount: str, category: str = "Subscriptions & software", account: str = "Amex",
         label: str = "") -> Item:
    t = BankTxn(account=account, date=date.fromisoformat(d), description=desc, amount=-Decimal(amount))
    return Item(txn=t, kind="spending", category=category, rule="test", label=label)


def monthly(desc: str, amount: str, months: list[str], day: int = 5, **kw: str) -> list[Item]:
    return [item(f"{m}-{day:02d}", desc, amount, **kw) for m in months]


LAST12 = [f"2026-{m:02d}" for m in range(1, 13)]


def test_merchant_key_drops_reference_codes_and_processors() -> None:
    assert sf.merchant_key(item("2026-01-01", "GOOGLE *FI WMB2QG G.CO/HELPPAY# CA", "55")) == "google fi"
    assert sf.merchant_key(item("2026-01-01", "GOOGLE *FI 4MDB8T G.CO/HELPPAY# CA", "55")) == "google fi"
    assert sf.merchant_key(item("2026-01-01", "PAYPAL *NINTENDO 4029357733", "10")) == "nintendo"
    assert sf.merchant_key(item("2026-01-01", "Check #1234", "70", label="Garbage pickup")) == "garbage pickup"
    assert sf.display_name("at&t uverse") == "AT&T Uverse"


def test_detect_every() -> None:
    d = date.fromisoformat
    one = Decimal(10)
    assert sf.detect_every([(d("2026-01-05"), one), (d("2026-02-04"), one), (d("2026-03-06"), one)]) == "month"
    # two charges a month apart: monthly only when they are the same amount (a new subscription)
    assert sf.detect_every([(d("2026-11-10"), one), (d("2026-12-10"), one)]) == "month"
    assert sf.detect_every([(d("2026-11-10"), one), (d("2026-12-10"), Decimal(40))]) == ""
    assert sf.detect_every([(d("2025-11-08"), one), (d("2026-11-08"), one)]) == "year"
    assert sf.detect_every([(d("2026-03-02"), one), (d("2026-06-03"), one), (d("2026-09-02"), one)]) == "quarter"
    assert sf.detect_every([(d("2026-01-05"), one), (d("2026-01-20"), one), (d("2026-05-01"), one)]) == ""


def test_forecast_monthly_yearly_and_alert() -> None:
    items = (monthly("NETFLIX.COM", "15.49", LAST12)
             + [item("2025-11-08", "Amazon Prime*AB12 Amzn.com/bill WA", "139"),
                item("2026-11-08", "Amazon Prime*CD34 Amzn.com/bill WA", "149")]
             + [item(f"{m}-{d:02d}", "KROGER #123", "100", category="Groceries")
                for m in ["2025-12", *LAST12[:10]] for d in (3, 12, 24)])
    fc = sf.forecast(items, {}, TODAY)
    recs = {r.key: r for r in fc.recurring}
    assert recs["netflix com"].every == "month" and recs["netflix com"].amount == Decimal("15.49")
    prime = recs["amazon prime"]
    assert prime.every == "year" and prime.amount == Decimal(149) and prime.next == date(2027, 11, 8)
    # the rest: groceries (several a month: not a bill) in 11 of the last 12 complete months (Dec 2025 – Nov 2026)
    assert "kroger" not in recs and fc.typical == Decimal(3300) / 12
    nov = next(m for m in fc.months if m.month == "2027-11")
    assert nov.renewals == Decimal(149) and nov.monthly == Decimal("15.49")
    assert [m.month for m in fc.alerts] == ["2027-11"]
    assert fc.months[0].month == "2027-01" and len(fc.months) == sf.HORIZON
    assert [x.rec.key for x in fc.soon] == ["netflix com"]  # Jan 5, within 30 days


def test_a_missed_charge_ends_it_but_a_late_statement_does_not() -> None:
    # Hulu last charged in June; the card has lines through December: ended
    items = monthly("HULU 877-8244858", "8", LAST12[:6]) + [item("2026-12-20", "SHELL OIL 123", "40", category="Gas & auto")]
    recs, _ = sf.find_recurring(items, {}, TODAY)
    assert recs[0].ended
    # same, but nothing from that card after June (statements not downloaded yet): still running
    recs, _ = sf.find_recurring(monthly("HULU 877-8244858", "8", LAST12[:6]), {}, TODAY)
    assert not recs[0].ended


def test_marks_override_detection_and_candidates() -> None:
    tv = item("2026-11-27", "CHARTSITE*PRO NEW YORK NY", "199.00")
    one_off = item("2026-10-01", "BEST BUY 00123", "500", category="Shopping")
    items = [tv, one_off] + monthly("SPOTIFY USA", "11.99", LAST12)
    fc = sf.forecast(items, {}, TODAY)
    assert [c.txn.description for c in fc.candidates] == [tv.txn.description]  # subscriptions only
    fc = sf.forecast(items, {"chartsite pro": "year", "spotify usa": "none"}, TODAY)
    assert not fc.candidates
    recs = {r.key: r for r in fc.recurring}
    assert "spotify usa" not in recs
    assert recs["chartsite pro"].source == "you" and recs["chartsite pro"].next == date(2027, 11, 27)
    assert [m.month for m in fc.alerts] == ["2027-11"]
    # "not recurring" lines count in the typical spending, recurring ones don't (lines start in January: 11 months)
    assert fc.typical_months == 11 and fc.typical == (Decimal("11.99") * 11 + 500) / 11


def test_save_and_load_marks(tmp_path: Path) -> None:
    p = tmp_path / "spending_recurring.yaml"
    sf.save_mark("ChartSite Pro", "year", "2026-11-27 · Amex · CHARTSITE*PRO · -199.00", p)
    sf.save_mark("spotify usa", "none", path=p)
    assert sf.load_marks(p) == {"chartsite pro": "year", "spotify usa": "none"}
    sf.save_mark("chartsite pro", "month", path=p)  # keeps the line it was first marked from
    assert "CHARTSITE" in p.read_text()
    sf.save_mark("spotify usa", "", path=p)  # back to detecting
    assert sf.load_marks(p) == {"chartsite pro": "month"}
    p.write_text("netflix: {every: Monthly}\nhulu: yearly\nbad: sometimes\n")
    assert sf.load_marks(p) == {"netflix": "month", "hulu": "year"}


def test_add_months_clamps() -> None:
    assert sf.add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert sf.add_months(date(2026, 11, 30), 3) == date(2027, 2, 28)
