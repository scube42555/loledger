"""Marking a received token as spam from the Transactions page: overrides.yaml + classified.csv, and Undo."""

from __future__ import annotations

import csv
from pathlib import Path

from loledger.overrides import load_overrides
from loledger.web import spam

HEAD = "chain,tx_hash,leg_id,wallet,token,amount,classification,subtype,reason\n"
TX = "0x00ab" + "0" * 60


def _rows(p: Path) -> list[dict[str, str]]:
    with p.open(newline="") as f:
        return list(csv.DictReader(f))


def test_mark_writes_a_rule_and_the_rows_and_undo_puts_both_back(tmp_path: Path) -> None:
    (tmp_path / "classified.csv").write_text(
        HEAD + f"Avalanche,{TX},l1,0xw,FERRARI,1000000,TRANSFER,from_eoa,inflow only\n"
        f"Avalanche,{TX},l2,0xw,FERRARI,-5,TRANSFER,to_eoa,sent back\n"
        f"Avalanche,{TX},l3,0xw,AVAX,0.1,TRANSFER,from_eoa,real\n")
    mine = "# my own rule\n- chain: Ethereum\n  tx_hash: \"0x01\"\n  classification: OTHER\n  subtype: payment\n"
    (tmp_path / "overrides.yaml").write_text(mine)
    m = spam.Mark("Avalanche", TX, "0xw", "FERRARI")
    assert spam.mark(tmp_path, m) and spam.marks(tmp_path) == {m}
    rows = _rows(tmp_path / "classified.csv")
    assert [r["subtype"] for r in rows] == ["spam_marked", "to_eoa", "from_eoa"]  # only the receipt of that token
    rules = load_overrides(tmp_path / "overrides.yaml")  # still one valid list, read by every later run
    assert rules[1]["tx_hash"] == TX and rules[1]["direction"] == "in" and rules[1]["subtype"] == "spam_marked"
    assert spam.mark(tmp_path, m)  # twice: still one rule
    assert len(load_overrides(tmp_path / "overrides.yaml")) == 2
    assert spam.unmark(tmp_path, m) and spam.marks(tmp_path) == set()
    assert (tmp_path / "overrides.yaml").read_text() == mine  # the user's own text untouched
    r = _rows(tmp_path / "classified.csv")[0]
    assert (r["classification"], r["subtype"], r["reason"]) == ("TRANSFER", "from_eoa", "inflow only")
    assert not spam.mark(tmp_path, spam.Mark("Avalanche", TX, "0xw", "NOPE"))
