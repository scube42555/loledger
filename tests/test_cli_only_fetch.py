"""`run --only <wallet>` fetches that wallet but must still treat the user's other wallets on the chain as theirs."""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

import pytest

from loledger import cli
from loledger.config import load_settings, load_sync_times
from loledger.store import Store


def test_only_one_wallet_still_knows_the_other_wallets_on_its_chain(tmp_path: Path,
                                                                    monkeypatch: pytest.MonkeyPatch) -> None:
    (tmp_path / "addresses.csv").write_text("Address,Chain,Label\nstake1mid,Cardano,Mid\nstake1air,Cardano,Air\n"
                                            "xch1aaa,Chia,A\nxch1bbb,Chia,B\n")
    seen: dict[str, Any] = {}
    monkeypatch.setattr(cli, "_fetch_cardano", lambda args, chain, ws, store, everyone=None: seen.update(
        cardano=[w.address for w in ws], everyone=[w.address for w in everyone or []]))
    monkeypatch.setattr(cli, "_fetch_chia", lambda chain, ws, store: seen.update(chia=[w.address for w in ws]))
    args = argparse.Namespace(addresses=str(tmp_path / "addresses.csv"), chain=None, only=["stake1mid", "xch1aaa"],
                              refresh=False)
    monkeypatch.chdir(tmp_path)  # no exports/ here: exchanges contribute nothing
    cli.cmd_fetch(args, load_settings(None), Store(":memory:"))
    assert seen["cardano"] == ["stake1mid"]  # only the selected wallet is fetched ...
    assert seen["everyone"] == ["stake1mid", "stake1air"]  # ... but its legs are attributed against all of them
    assert seen["chia"] == ["xch1aaa", "xch1bbb"]  # pooled spends pair across all Chia wallets: fetch them all


def test_inactive_wallets_are_fetched_only_when_named(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    (tmp_path / "addresses.csv").write_text("Address,Chain,Label,Status\nSoLive,Solana,Live,\n"
                                            "SoOld,Solana,Old stakes,inactive\nSoGone,Solana,Gone,Deprecated\n")
    fetched: list[list[str]] = []
    monkeypatch.setattr(cli, "_fetch_solana", lambda chain, ws, store, paused=None: fetched.append([w.address for w in ws]))
    monkeypatch.setattr(cli, "_fetch_exchanges", lambda settings, store: False)  # no live exchange APIs
    monkeypatch.setattr(cli, "_load_file_exchanges", lambda settings, store, only=None, synced=None: [])
    monkeypatch.chdir(tmp_path)

    def fetch(only: list[str] | None = None, include: bool = False) -> list[str]:
        fetched.clear()
        cli.cmd_fetch(argparse.Namespace(addresses="addresses.csv", chain=None, only=only, refresh=True,
                                         include_inactive=include), load_settings(None), Store(":memory:"))
        return [a for ws in fetched for a in ws]

    assert fetch() == ["SoLive"]  # Sync all
    assert fetch(["Solana"]) == ["SoLive"]  # a whole chain
    assert fetch(["SoOld"]) == ["SoOld"]  # its own Re-sync forces it
    times = load_sync_times()  # each fetch records the accounts it fetched (sync_times.json)
    assert set(times) == {"Solana|SoLive", "Solana|SoOld"}
    assert fetch(include=True) == ["SoLive", "SoOld", "SoGone"]
