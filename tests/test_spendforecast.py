from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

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


def test_a_bill_with_extra_payments_still_repeats_and_a_new_payee_replaces_it() -> None:
    # mortgage at servicer A with two extra principal payments, moved to servicer B in August
    a = monthly("ACME LOANS Bill Payment", "1410", LAST12[:7], day=23) + [
        item("2026-04-07", "ACME LOANS Bill Payment", "250", category="Housing"),
        item("2026-05-26", "ACME LOANS Bill Payment", "250", category="Housing")]
    b = monthly("NEWBANK MORTGAGE Bill Payment", "1653", LAST12[7:11], day=21)
    other = [item(f"{m}-{d:02d}", "KROGER #1", "100", category="Groceries") for m in LAST12[:11] for d in (3, 12, 24)]
    fc = sf.forecast(a + b + other, {}, TODAY)
    recs = {r.key: r for r in fc.recurring}
    assert recs["acme loans"].ended and recs["acme loans"].every == "month"
    assert not recs["newbank mortgage"].ended
    # the old servicer's payments aren't "typical" spending on top of the new one's forecast
    assert fc.typical == Decimal(300)  # groceries only (lines start in January: 11 complete months)


def test_price_change_from_a_date(tmp_path: Path) -> None:
    p = tmp_path / "spending_recurring.yaml"
    intro = item("2026-12-26", "TUNESCO.COM#8005551234 NY", "1.99", label="Music streaming")
    sf.save_mark("music streaming", "month", path=p)
    sf.save_change("music streaming", "$12", "2027-02", path=p)
    assert sf.load_changes(p) == {"music streaming": (date(2027, 2, 1), Decimal(12))}
    fc = sf.forecast([intro], sf.load_marks(p), TODAY, sf.load_changes(p))
    by_month = {m.month: m.monthly for m in fc.months}
    assert by_month["2027-01"] == Decimal("1.99") and by_month["2027-02"] == Decimal(12)
    assert fc.recurring[0].per_year == Decimal(144)
    sf.save_mark("music streaming", "", path=p)  # back to detecting: the price change stays
    assert sf.load_marks(p) == {} and "music streaming" in sf.load_changes(p)
    sf.save_change("music streaming", "", "", path=p)  # nothing left: the entry goes
    assert not sf.load_changes(p) and "music" not in p.read_text()


def test_added_subscription_counts_until_its_charge_is_on_a_statement(tmp_path: Path) -> None:
    p = tmp_path / "spending_recurring.yaml"
    sf.save_added("LiveConcerts", "$119.99", "year", "2026-12-30", path=p)
    old = item("2024-08-15", "LIVECONCERTS FESTIVAL", "32", category="Entertainment")  # before start: not its charge
    fc = sf.forecast([old], {}, TODAY, {}, sf.load_added(p))
    (rec,) = fc.recurring
    assert rec.source == "added" and rec.next == date(2027, 12, 30) and rec.amount == Decimal("119.99")
    assert [m.month for m in fc.alerts] == ["2027-12"]
    # the charge lands on a statement: that merchant carries on yearly, the hand entry stops counting
    real = item("2026-12-31", "STREAM*LIVECONCERTS.COM 8005551234", "119.99")
    fc = sf.forecast([old, real], {}, TODAY, {}, sf.load_added(p))
    (rec,) = fc.recurring
    assert rec.source == "you" and rec.every == "year" and rec.items == [real] and rec.next == date(2027, 12, 31)
    sf.remove_entry("liveconcerts", p)
    assert sf.load_added(p) == []
    with pytest.raises(ValueError, match="name"):
        sf.save_added(" ", "1", "year", "2026-12-30", path=p)


def test_lines_you_set_split_a_shop_into_its_own_recurring_charge(tmp_path: Path) -> None:
    from loledger import spending as sp
    from loledger.banking import Books
    p = tmp_path / "spending_lines.yaml"
    shop = [BankTxn(account="Amex", date=date(2026, m, d), description="GROCERYCO MARKETS #200 TOWN SC",
                    amount=-Decimal(a), ref=f"r{m}-{d}")
            for m in range(1, 12) for d, a in ((4, "80"), (11, "61"), (19, "95"), (27, "70"))]
    rx = [BankTxn(account="Amex", date=date(2026, m, 15), description="GROCERYCO MARKETS #200 TOWN SC",
                  amount=-Decimal("12.50"), ref=f"rx{m}") for m in range(1, 12)]
    for t in rx:
        sp.save_line(t.key, "Health", "Prescription", f"{t.date} · {t.amount}", p)
    assert sp.load_lines(p)[rx[0].key] == ("Health", "Prescription")
    items = sp.categorize(Books(txns=shop + rx, statements=[]), sp.Rules(lines=sp.load_lines(p)))
    tagged = [it for it in items if it.txn.ref.startswith("rx")]
    assert {(it.category, it.label, it.rule) for it in tagged} == {("Health", "Prescription", "you set this line")}
    fc = sf.forecast(items, {}, TODAY)
    recs = {r.key: r for r in fc.recurring}
    assert recs["prescription"].every == "month" and recs["prescription"].amount == Decimal("12.50")
    assert "groceryco markets" not in recs  # the shopping trips stay ordinary spending
    sp.save_line(rx[0].key, "", path=p)  # clear: back to the rules
    assert rx[0].key not in sp.load_lines(p)


def test_your_own_name_for_a_recurring_charge(tmp_path: Path) -> None:
    p = tmp_path / "spending_recurring.yaml"
    items = monthly("PAYPAL *VIDEOCO CHAN8005551234 CA", "3.23", LAST12)
    assert sf.forecast(items, {}, TODAY).recurring[0].name == "Videoco CA"
    sf.save_name("videoco ca", "  Cooking   channel ", p)
    rec = sf.forecast(items, sf.load_marks(p), TODAY, names=sf.load_names(p)).recurring[0]
    assert rec.name == "Cooking channel" and rec.source == "detected"  # a name alone doesn't change the cadence
    sf.save_name("videoco ca", "", p)
    assert sf.load_names(p) == {} and "videoco" not in p.read_text()
