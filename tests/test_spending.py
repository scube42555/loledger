"""Bank / card statements -> spending (made-up statement text; no real data)."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from loledger import banking
from loledger import spending as sp

BOFA = """\
Your Adv Plus Banking
for October 1, 2026 to October 31, 2026                                Account number: 0000 0000 1234
Beginning balance on October 1, 2026                                           $5,000.00
Ending balance on October 31, 2026                                  $4,930.05
Deposits and other additions
Date           Description                                                     Amount
10/05/26       Online Banking transfer from SAV 5678 Confirmation# 0000000001                     3,000.00
10/07/26       ACME CORP DES:DIRECT DEP ID:123 INDN:DOE                                           1,000.00
               ID:9111036170 PPD
Total deposits and other additions                                 $4,000.00
Braille and Large Print Request - call us
Other subtractions
Date     Description                                                     Amount
10/19/26  CITY ELECTRIC COMPANY Bill Payment                                     -15.20
10/23/26  AMERICAN EXPRESS Bill Payment                                   -1,100.00
10/24/26  Gemini Trust Com DES:GeminiPay ID: INDN:Doe                    -2,943.75
Total other subtractions                                      -$4,058.95
Checks
Date                 Check #                Amount            Date        Check #        Amount
10/02/26        103                  -5.00                   10/03/26        104           -6.00
Total checks               -$11.00
"""

AMEX = """\
Closing Date 06/28/24
                                       Previous Balance                      $500.00
                                       New Balance                           $194.90
Payments and Credits
Payments                                                                                         Amount
06/21/24*      ELECTRONIC PAYMENT RECEIVED-THANK                                       -$500.00
New Charges
06/03/24       WENDY'S                         ANYTOWN               SC                 $14.90
06/10/24       FOOD LION #12 0000              ANYTOWN               SC                 $40.00
06/10/24       FOOD LION #12 0000              ANYTOWN               SC                 $40.00
06/11/24       MYSTERY SHOP                    SOMEWHERE             SC                $100.00
Fees
Total Fees for this Period                                                              $0.00
"""


@pytest.fixture
def banks(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    texts = {"bofa.pdf": BOFA, "amex.pdf": AMEX}
    monkeypatch.setattr(banking, "_pdf_lines", lambda p: [ln for ln in texts[p.name].splitlines() if ln.strip()])
    acct = tmp_path / "banks" / "bofa" / "Adv Plus Banking - 1234" / "2026"
    acct.mkdir(parents=True)
    (acct / "bofa.pdf").write_bytes(b"x")
    amex = tmp_path / "banks" / "amex"
    (amex / "2024").mkdir(parents=True)
    (amex / "2024" / "amex.pdf").write_bytes(b"x")
    (amex / "2025").mkdir()
    (amex / "2025" / "activity.csv").write_text(
        "Date,Description,Amount,Extended Details,Appears On Your Statement As,Address,City/State,Zip Code,Country,Reference,Category\n"
        "06/10/2024,FOOD LION #12,40.00,,,,,,,'R0',Merchandise & Supplies-Groceries\n"  # inside the PDF's period
        "01/06/2025,FOOD LION #12,50.00,,,,,,,'R1',Merchandise & Supplies-Groceries\n"
        "01/07/2025,THE CORNER BISTRO,20.00,,,,,,,'R2',Restaurant-Restaurant\n"
        "01/07/2025,THE CORNER BISTRO,20.00,,,,,,,'R2',Restaurant-Restaurant\n"  # same Reference: once
        "01/08/2025,AMAZON.COM,-5.00,,,,,,,'R3',Merchandise & Supplies-Internet Purchase\n")
    return tmp_path


def test_bofa_statement_reconciles_with_continuations_and_two_column_checks(banks: Path) -> None:
    st = banking.parse_bofa_pdf(next((banks / "banks/bofa").rglob("*.pdf")), "BofA Adv Plus Banking ·1234")
    assert st.problem == "" and st.start == date(2026, 10, 1) and st.end == date(2026, 10, 31)
    descs = [t.description for t in st.txns]
    assert "ACME CORP DES:DIRECT DEP ID:123 INDN:DOE ID:9111036170 PPD" in descs  # wrapped line joined
    assert not any("Braille" in d for d in descs)
    assert [t.amount for t in st.txns if t.section == "Checks"] == [Decimal("-5.00"), Decimal("-6.00")]


def test_unbalanced_statement_is_flagged(banks: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(banking, "_pdf_lines", lambda p: BOFA.replace("-15.20", "-16.20").splitlines())
    st = banking.parse_bofa_pdf(Path("x.pdf"), "BofA")
    assert "add up" in st.problem


def test_amex_pdf_and_csv_merge_without_double_counting(banks: Path) -> None:
    books = banking.load(banks / "banks", banks / "cache.json")
    assert books.problems == []
    amex = [t for t in books.txns if t.account == banking.AMEX]
    assert sum(1 for t in amex if t.description.startswith("FOOD LION") and t.date.year == 2024) == 2  # two real buys
    assert [t.ref for t in amex if t.date.year == 2025] == ["R1", "R2", "R3"]  # R0 is in the statement, R2 once
    assert next(t for t in amex if t.description.startswith("WENDY")).amount == Decimal("-14.90")
    again = banking.load(banks / "banks", banks / "cache.json")  # from the cache
    assert [t.key for t in again.txns] == [t.key for t in books.txns]


def test_categories_kinds_and_rules(banks: Path, tmp_path: Path) -> None:
    rules = tmp_path / "spending.yaml"
    rules.write_text('merchants:\n  "mystery shop": Hobbies\n')
    items = sp.categorize(banking.load(banks / "banks", None), sp.load_rules(rules))

    class By:
        def __getitem__(self, start: str) -> sp.Item:
            [hit] = [it for it in items if it.txn.description.startswith(start) and it.txn.date.year != 2025
                     or it.txn.description == start]
            return hit
    by = By()
    assert by["Online Banking transfer from"].kind == "transfer"
    assert by["AMERICAN EXPRESS Bill Payment"].kind == "transfer"  # the card's lines are imported
    assert by["ELECTRONIC PAYMENT"].kind == "transfer"
    assert by["Gemini"].kind == "investing"
    assert by["ACME CORP"].category == "Income: Paychecks"
    assert by["CITY ELECTRIC"].category == "Utilities"
    assert by["MYSTERY SHOP"].category == "Hobbies"
    assert by["WENDY'S"].category == "Dining"
    assert {it.category for it in items if it.txn.description.startswith("FOOD LION") and it.txn.date.year == 2024} == {"Groceries"}  # 2024 PDF line: Amex category learned from CSV
    refund = by["AMAZON.COM"]
    assert refund.kind == "spending" and refund.spent == Decimal("-5.00")
    s = sp.summarize(items, ["2025-01"])
    assert s.spent["2025-01"] == {"Groceries": Decimal("50.00"), "Dining": Decimal("20.00"), "Shopping": Decimal("-5.00")}


def test_spending_page_context(banks: Path) -> None:
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    args: dict[str, Any] = {"period": "all", "kind": "spending"}
    ctx = __import__("loledger.web.spend", fromlist=["build"]).build(banks, args, today=date(2026, 12, 27))
    assert ctx["n_complete"] == len(ctx["months"]) and not ctx["problems"]
    assert ctx["total_spent"] == sum((c["total"] for c in ctx["categories"]), Decimal(0))
    assert all(1 <= s["slot"] <= 8 for s in ctx["series"])


def test_unreadable_rules_file_is_reported_not_fatal(tmp_path: Path) -> None:
    bad = tmp_path / "spending.yaml"
    bad.write_text('merchants:\n  "/a\\. b/": Taxes\n')
    with pytest.raises(ValueError, match="can't be read"):
        sp.load_rules(bad)


def test_checks_rule_by_amount_range(banks: Path, tmp_path: Path) -> None:
    rules = tmp_path / "spending.yaml"
    rules.write_text("checks:\n  - between: [4, 5.5]\n    category: Services\n    label: Garbage pickup\n")
    items = sp.categorize(banking.load(banks / "banks", None), sp.load_rules(rules))
    checks = {it.txn.description: (it.category, it.label) for it in items if it.txn.description.startswith("Check")}
    assert checks == {"Check #103": ("Services", "Garbage pickup"), "Check #104": ("Checks", "")}
    rules.write_text("checks:\n  - category: Services\n")
    with pytest.raises(ValueError, match="between"):
        sp.load_rules(rules)


def test_notes_are_saved_removed_and_searchable(banks: Path) -> None:
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    ctx = spend.build(banks, {"period": "all", "kind": "all"}, today=date(2026, 12, 27))
    key = next(it.txn.key for it in ctx["items"] if it.txn.description.startswith("CITY ELECTRIC"))
    spend.save_note(banks, key, "  winter   heating ")
    assert spend.load_notes(banks) == {key: "winter heating"}
    hits = spend.build(banks, {"period": "all", "kind": "all", "q": "heating"}, today=date(2026, 12, 27))["items"]
    assert [it.txn.key for it in hits] == [key]
    spend.save_note(banks, key, "")
    assert spend.load_notes(banks) == {}


def test_notes_move_from_the_old_json_file(tmp_path: Path) -> None:
    from loledger.web import spend
    (tmp_path / "data").mkdir()
    (tmp_path / "data" / "spending_notes.json").write_text('{"k1": "old one", "k2": "keep"}')
    assert spend.load_notes(tmp_path) == {"k1": "old one", "k2": "keep"}
    spend.save_note(tmp_path, "k1", "new one", "2026-12-02 · Bank · Check #1 · -75.00")
    assert not (tmp_path / "data" / "spending_notes.json").exists()
    assert spend.load_notes(tmp_path) == {"k1": "new one", "k2": "keep"}
    assert "2026-12-02 · Bank · Check #1" in (tmp_path / "spending_notes.yaml").read_text()


def test_tabs_in_the_rules_file_are_tolerated(tmp_path: Path) -> None:
    f = tmp_path / "spending.yaml"
    f.write_text('merchants:\n  "anthropic": Subscriptions & software\n  "cypher": Gifts\t\t# a gift\n')
    assert [c for _, c, _ in sp.load_rules(f).merchants] == ["Subscriptions & software", "Gifts"]


def test_merchant_rule_with_a_label(banks: Path, tmp_path: Path) -> None:
    f = tmp_path / "spending.yaml"
    f.write_text('merchants:\n  "wendy": {category: Dining, label: Lunch}\n  "mystery": Hobbies\n')
    items = sp.categorize(banking.load(banks / "banks", None), sp.load_rules(f))
    got = {it.txn.description: (it.category, it.label) for it in items
           if it.txn.description.startswith(("WENDY", "MYSTERY"))}
    assert got == {"WENDY'S": ("Dining", "Lunch"), "MYSTERY SHOP": ("Hobbies", "")}
    f.write_text('merchants:\n  "wendy": {label: Lunch}\n')
    with pytest.raises(ValueError, match="needs a category"):
        sp.load_rules(f)


def test_plain_text_rules_ignore_spacing(tmp_path: Path) -> None:
    import re
    f = tmp_path / "spending.yaml"
    f.write_text('merchants:\n  "GOOGLE *FI": Phone & internet\n')
    [(pat, _, _)] = sp.load_rules(f).merchants
    for desc in ("GOOGLE *FI 2XCV3M G.CO/HELPPAY# CA", "GOOGLE*FI 28CF47 GOO G.CO HELPPAY#"):
        assert re.search(pat, desc, re.IGNORECASE)
    assert not re.search(pat, "PAYPAL *GOOGLE YOUTUBE SU", re.IGNORECASE)


def test_cash_expense_moves_spending_out_of_cash(banks: Path) -> None:
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    args = {"period": "all", "kind": "spending"}
    before = spend.build(banks, args, today=date(2026, 12, 27))
    spend.add_cash(banks, "2026-11-08", "$20.00", "Dining", " tip ")
    with pytest.raises(ValueError, match="amount"):
        spend.add_cash(banks, "2026-11-08", "lots", "Dining", "")
    after = spend.build(banks, args, today=date(2026, 12, 27))
    cats = {c["name"]: c["total"] for c in after["categories"]}
    assert after["total_spent"] == before["total_spent"]  # moved, not added
    assert cats["Dining"] == {c["name"]: c["total"] for c in before["categories"]}.get("Dining", 0) + 20
    assert cats["Cash"] == Decimal("-20.00")  # no withdrawal in the fixture: shows as cash not withdrawn here
    [row] = [it for it in after["items"] if it.txn.account == sp.CASH_ACCOUNT]  # the offset isn't listed
    assert (row.txn.description, row.category, row.txn.amount) == ("tip", "Dining", Decimal("-20.00"))
    spend.delete_cash(banks, row.txn.ref[5:])
    assert sp.load_cash(banks / sp.CASH_FILE) == []


def test_cash_gift_is_income_and_cash_to_spend(banks: Path) -> None:
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    args = {"period": "all", "kind": "spending"}
    before = spend.build(banks, args, today=date(2026, 12, 27))
    spend.add_cash(banks, "2026-11-01", "100", "", "from grandma", received=True)
    spend.add_cash(banks, "2026-11-02", "30", "Dining", "")
    after = spend.build(banks, args, today=date(2026, 12, 27))
    assert after["total_income"] == before["total_income"] + 100
    assert after["total_spent"] == before["total_spent"] + 100  # the gift's cash counts as spent until logged
    cats = {c["name"]: c["total"] for c in after["categories"]}
    assert cats["Cash"] == Decimal("70") and cats["Dining"] >= Decimal("30")  # 70 of the gift not logged yet
    [gift] = [e for e in sp.load_cash(banks / sp.CASH_FILE) if e.received]
    assert gift.category == "Income: Gifts"


def test_other_filter_lists_categories_outside_the_top_seven(banks: Path) -> None:
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    ctx = spend.build(banks, {"period": "all", "category": spend.OTHER}, today=date(2026, 12, 27))
    top = {s["label"] for s in ctx["series"]} - {"Other"}
    assert ctx["items"] and all(it.kind == "spending" and it.category not in top for it in ctx["items"])


def test_page_builds_a_forecast_and_saves_repeat_marks(banks: Path) -> None:
    from loledger import spendforecast as sf
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    ctx = spend.build(banks, {"period": "all", "kind": "spending"}, today=date(2026, 12, 27))
    assert len(ctx["fc"].months) == sf.HORIZON and len(ctx["fc_series"][0]["data"]) == sf.HORIZON
    it = ctx["items"][0]
    key = ctx["mkey"](it)
    spend.set_repeat(banks, key, "year", spend.line_text(it))
    ctx = spend.build(banks, {"period": "all", "kind": "spending"}, today=date(2026, 12, 27))
    assert ctx["marks"] == {key: "year"} and ctx["repeating"][key].source == "you"
    (banks / sf.RECURRING_FILE).write_text("a: [unclosed\n")  # a broken file is a notice, not an error page
    assert "spending_recurring.yaml" in spend.build(banks, {}, today=date(2026, 12, 27))["rules_error"]


def test_span_all_widens_only_the_list(banks: Path) -> None:
    from loledger.web import spend
    (banks / "exports").mkdir()
    (banks / "banks").rename(banks / "exports" / "banks")
    today = date(2026, 12, 27)
    period = spend.build(banks, {"kind": "all"}, today=today)
    wide = spend.build(banks, {"kind": "all", "span": "all"}, today=today)
    assert wide["months"] == period["months"]  # the charts keep the last 12 months
    assert {it.txn.date.year for it in wide["items"]} > {it.txn.date.year for it in period["items"]}
