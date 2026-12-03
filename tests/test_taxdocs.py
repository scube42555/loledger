"""Forms 1099-DIV / 1099-INT: boxes read from a PDF's text, edited, totalled."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

from loledger import taxdocs

# the layout of one broker's consolidated 1099 (amount run into the box number), made-up amounts
CONSOLIDATED = """Form 1099 Composite
Dividends and Distributions 2025 Form1099DIV OMB No. 1545-0110
1,250.401a- Total Ordinary Dividends (includes amount shown on 1b)
980.121b- Qualified Dividends
12.002a- Total Capital Gain Distributions (includes lines 2b, 2c, 2d)
0.003- Nondividend Distributions
4- Federal Income Tax Withheld 0.00
0.0012- Exempt-Interest Dividends
Interest Income 2025 Form1099INT OMB No. 1545-0112
33.501- Interest Income
5.003- Interest on US Savings Bonds & Treasury Obligations
4- Federal Income Tax Withheld 1.25
0.008- Tax-Exempt Interest (includes box 9)
Proceeds from Broker 2025 Form 1099-B
1a- Description of property 100.00
Dividends and Distributions - Details of Form 1099-DIV 2025
Total Ordinary Dividends 999.99
1099-DIV Instructions for Recipient
Box 1a. Shows total ordinary dividends that are taxable.
"""

# the plain layout: box, label, amount
PLAIN = """2025 Form 1099-INT
Interest Income
1 Interest income $2,345.67
4 Federal income tax withheld $0.00
8 Tax-exempt interest $10.00
"""


def test_consolidated_layout_reads_both_forms_and_ignores_other_sections() -> None:
    forms, year = taxdocs.parse_text(CONSOLIDATED)
    assert year == 2025
    assert forms["1099-DIV"] == {"1a": "1250.40", "1b": "980.12", "2a": "12.00", "3": "0.00", "4": "0.00",
                                 "12": "0.00"}
    assert forms["1099-INT"] == {"1": "33.50", "3": "5.00", "4": "1.25", "8": "0.00"}  # 1099-B and details skipped


# one broker's older statement, as layout-mode text: the two forms side by side (made-up amounts)
SIDE_BY_SIDE = "\n".join(left.ljust(100) + right for left, right in [
    ("     DIVIDENDS AND DISTRIBUTIONS        2021 Form 1099-DIV*      OMB No. 1545-0110",
     "INTEREST INCOME              2021 Form 1099-INT*         OMB No. 1545-0112"),
    ("     1a- Total Ordinary Dividends (includes amount shown on 1b, 2e)        628.52",
     "1- Interest Income                                         12.34"),
    ("     1b- Qualified Dividends                                                625.45",
     "3- Interest on U.S. Savings Bonds & Treasury Obligations   1.00"),
    ("     2a- Total Capital Gain Distributions (includes lines 2b, 2c, 2d, 2f) 37.02",
     "4- Federal Income Tax Withheld                              0.00")])


def test_side_by_side_forms_are_read_as_columns() -> None:
    forms, year = taxdocs.parse_text(SIDE_BY_SIDE)
    assert year == 2021
    assert forms == {"1099-DIV": {"1a": "628.52", "1b": "625.45", "2a": "37.02"},
                     "1099-INT": {"1": "12.34", "3": "1.00", "4": "0.00"}}


def test_plain_layout() -> None:
    forms, year = taxdocs.parse_text(PLAIN)
    assert year == 2025 and forms == {"1099-INT": {"1": "2345.67", "4": "0.00", "8": "10.00"}}


def test_taxable_counts_dividends_distributions_and_taxable_interest_only() -> None:
    d = taxdocs.TaxDoc("x", 2025, "Bank", taxdocs.parse_text(CONSOLIDATED)[0])
    assert d.taxable == Decimal("1250.40") + Decimal("12.00") + Decimal("33.50") + Decimal("5.00")
    assert d.withheld == Decimal("1.25") and d.qualified_dividends == Decimal("980.12")


def test_edit_save_load_delete(tmp_path: Path) -> None:
    d = taxdocs.new_manual(tmp_path, 2025, " Ally ")
    bad = taxdocs.set_boxes(d, {"1099-DIV:1a": "$1,000.50", "1099-DIV:1b": "", "1099-INT:1": "abc"})
    assert bad == ["1099-INT box 1 (Interest income)"]
    taxdocs.save(tmp_path, d)
    [back] = taxdocs.load(tmp_path, 2025)
    assert back.payer == "Ally" and back.forms == {"1099-DIV": {"1a": "1000.50"}}
    assert taxdocs.year_totals([back])["taxable"] == Decimal("1000.50")
    taxdocs.delete(tmp_path, 2025, d.id)
    assert taxdocs.load(tmp_path) == []


def test_import_rejects_a_non_pdf(tmp_path: Path) -> None:
    try:
        taxdocs.import_pdf(tmp_path, 2025, "x", "a.csv", b"a,b\n")
    except ValueError as e:
        assert "PDF" in str(e)
    else:
        raise AssertionError("expected a ValueError")


def test_drop_folder_adds_each_new_pdf_once_and_remembers_removals(tmp_path: Path, monkeypatch: object) -> None:
    import pytest

    mp: pytest.MonkeyPatch = monkeypatch  # type: ignore[assignment]
    mp.setattr(taxdocs, "read_pdf", lambda body, layout=False: body.decode()[4:])  # "%PDF" + the text
    drop = tmp_path / taxdocs.DROP_DIR
    (drop / "Ally Invest").mkdir(parents=True)
    (drop / "Ally Invest" / "consolidated.pdf").write_text("%PDF" + CONSOLIDATED)
    (drop / "bank_interest_2024.pdf").write_text("%PDF" + PLAIN.replace("2025 Form 1099-INT", "Form 1099-INT"))
    (drop / "statement.pdf").write_text("%PDF nothing here")
    msgs = taxdocs.scan_folder(tmp_path)
    assert sorted(msgs) == ["exports/tax_docs/Ally Invest/consolidated.pdf: added to 2025 as Ally Invest",
                            "exports/tax_docs/bank_interest_2024.pdf: added to 2024 as bank interest 2024",
                            "exports/tax_docs/statement.pdf: no 1099-DIV or 1099-INT found in it"]
    [ally] = taxdocs.load(tmp_path, 2025)
    assert ally.notes and ally.source.endswith("consolidated.pdf") and ally.qualified_dividends == Decimal("980.12")
    assert (tmp_path / taxdocs.DATA_DIR / "2025" / f"{ally.id}.pdf").exists()
    assert taxdocs.scan_folder(tmp_path) == []  # nothing new
    taxdocs.delete(tmp_path, 2025, ally.id)
    assert taxdocs.scan_folder(tmp_path) == [] and taxdocs.load(tmp_path, 2025) == []  # removed stays removed
    mp.setattr(taxdocs, "PARSER", taxdocs.PARSER + 1)  # a better parser: what it set aside is read again
    assert taxdocs.scan_folder(tmp_path) == ["exports/tax_docs/statement.pdf: no 1099-DIV or 1099-INT found in it"]
