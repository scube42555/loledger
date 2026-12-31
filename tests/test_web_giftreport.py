from datetime import UTC, datetime
from decimal import Decimal as D
import io
from typing import Any

from pypdf import PdfReader

from loledger.web.giftreport import build, gifts_by_asset, long_term_from, term


def _gift(ts: str, sym: str, qty: str, fmv: str, basis: str, tx: str) -> dict[str, Any]:
    t = datetime.fromisoformat(ts).replace(tzinfo=UTC)
    return {"ts": t, "symbol": sym, "qty": D(qty), "fmv": D(fmv), "basis": D(basis), "tx": tx,
            "first": t, "last": t, "lots": []}


PERSON = {"name": "Pat", "n": 3, "chains": [
    {"chain": "Solana", "addresses": [{"chain": "Solana", "address": "SoLAddr1", "gifts": [
        _gift("2025-12-03T10:00:00", "SOL", "4", "560", "120", "sig1"),
        _gift("2025-12-01T10:00:00", "SOL", "1", "140", "30", "sig0")]}]},
    {"chain": "Bitcoin", "addresses": [{"chain": "Bitcoin", "address": "bc1qxyz", "gifts": [
        _gift("2026-11-30T18:39:00", "BTC", "0.002", "100", "110", "okx:onchain_withdrawal:1")]}]}]}


def test_gifts_by_asset_groups_and_averages() -> None:
    a = gifts_by_asset(PERSON)
    assert [x["symbol"] for x in a] == ["SOL", "BTC"]
    assert a[0]["qty"] == 5 and a[0]["fmv"] == 700
    assert [g["tx"] for g in a[0]["gifts"]] == ["sig0", "sig1"]  # by date
    assert a[0]["gifts"][0]["chain"] == "Solana"


def _text(pdf: bytes) -> str:
    return "".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf)).pages)


def test_pdf_lists_gifts_with_and_without_basis() -> None:
    now = datetime(2026, 12, 30, tzinfo=UTC)
    with_b = _text(build(PERSON, True, now, {"okx:onchain_withdrawal:1": "abc123hash"}))
    assert "Record of gifts to Pat" in with_b and "Prepared Dec 30, 2026" in with_b
    assert "$700.00" in with_b and "$560.00" in with_b and "FMV each" not in with_b
    assert "Donor's basis" in with_b and "$260.00" in with_b
    assert "$100.00 *" in with_b and "no gain or loss" in with_b
    assert "abc123hash" in with_b and "okx:onchain" not in with_b
    without = _text(build(PERSON, False, now))
    assert "Donor's basis" not in without and "$260.00" not in without and "no gain or loss" not in without


def _d(s: str) -> datetime:
    return datetime.fromisoformat(s).replace(tzinfo=UTC)


def test_long_term_starts_the_day_after_the_anniversary() -> None:
    assert long_term_from(_d("2024-06-10")) == _d("2025-06-11")
    assert long_term_from(_d("2024-02-29")) == _d("2025-03-01")


def test_term_per_lot_as_of_a_date() -> None:
    g: dict[str, Any] = {"qty": D("3"), "first": _d("2023-06-10"), "lots": [
        {"qty": D("2"), "acq": _d("2023-06-10")}, {"qty": D("1"), "acq": _d("2026-11-15")}]}
    assert term(g, _d("2026-12-30")) == "2 long-term; 1 short-term, long-term from Nov 16, 2027"
    assert term(g, _d("2027-11-16")) == "Long-term"
    assert term({**g, "lots": g["lots"][1:]}, _d("2026-12-30")) == "Short-term; long-term from Nov 16, 2027"
    assert term({"qty": D("1"), "first": _d("2020-01-01"), "lots": []}, _d("2026-12-30")) == "Long-term"


def test_pdf_notes_explain_when_tax_is_due() -> None:
    txt = _text(build(PERSON, False, datetime(2026, 12, 30, tzinfo=UTC)))
    assert "When tax is due" in txt and "1001(a)" in txt and "Term at Dec 30, 2026" in txt
    assert "Long-term" in txt  # fixture lots acquired on the gift dates, Dec 2025, more than a year before


def test_below_basis_looks_at_each_lot() -> None:
    from loledger.web.giftreport import below_basis

    g: dict[str, Any] = {"fmv": D(100), "basis": D(50), "lots": [{"fmv": D(90), "basis": D(20)}, {"fmv": D(10), "basis": D(30)}]}
    assert below_basis(g)
    assert not below_basis({**g, "lots": g["lots"][:1]})
    assert below_basis({"fmv": D(1), "basis": D(2), "lots": []})
