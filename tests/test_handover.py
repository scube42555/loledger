from __future__ import annotations

import dataclasses
from decimal import Decimal as D
from typing import Any

import pytest

from loledger.config import ConfigError, load_settings, load_wallets, parse_gifted, split_gifts
from loledger.handover import apply_handover, handover_tx
from loledger.model import AssetKind, Movement, TxContext
from loledger.overrides import apply_overrides, gift_rules
from loledger.rules import Classified, Cls

T = 1798156799  # 2026-12-24 23:59:59 UTC


def _row(wallet: str, ts: int, amount: str, cp: str = "x", sub: str = "from_eoa", asset: str = "native",
         gas: str | None = None) -> Classified:
    tx = TxContext(chain="Solana", tx_hash=f"t{ts}{wallet}", block=1, timestamp=ts, tx_from=cp, tx_to=wallet,
                   method_id="", function_name="", is_error=False, gas_fee=D(0), value=D(0))
    m = Movement(chain="Solana", tx_hash=tx.tx_hash, leg_id="0", block=1, timestamp=ts, wallet=wallet,
                 asset_id=asset, asset_kind=AssetKind.NATIVE if asset == "native" else AssetKind.ERC20,
                 symbol="SOL" if asset == "native" else "JUNK", decimals=9, amount=D(amount), counterparty=cp,
                 source="txlist")
    return Classified(m, tx, Cls.TRANSFER, sub, "", 1.0, "x", gas_fee_native=D(gas) if gas else None)


def test_gifted_dates() -> None:
    assert parse_gifted("") is None
    assert parse_gifted("2026-12-24") == T  # end of that day, UTC
    assert parse_gifted("2026-12-24T15:00:00-05:00") == 1798142400  # 20:00 UTC
    with pytest.raises(ConfigError):
        parse_gifted("Christmas")


def test_gifted_wallet_is_own_until_then_and_a_recipient_after(tmp_path: Any) -> None:
    p = tmp_path / "a.csv"
    p.write_text("Address,Chain,Label,Gifted\nkid,Solana,Kid Gift,2026-12-24\npal,Solana,Pal Gift,\n")
    own, gifts = split_gifts(load_wallets(p, load_settings()))
    assert [w.address for w in own] == ["kid"] and own[0].gifted == T
    assert [g.address for g in gifts] == ["kid", "pal"]
    before, after = _row("me", T - 10, "-1", cp="kid"), _row("me", T + 10, "-1", cp="kid")
    apply_overrides([before, after], gift_rules(gifts))
    assert before.subtype == "from_eoa" and after.subtype == "gift_sent"  # before: a move to an own wallet
    p.write_text("Address,Chain,Label,Gifted\nmine,Solana,Cold,2026-12-24\n")
    with pytest.raises(ConfigError):
        load_wallets(p, load_settings())


def test_handover_gives_what_is_held_and_drops_later_rows() -> None:
    rows = [_row("kid", T - 100, "3"), _row("kid", T - 90, "-1", cp="stake1", gas="0.01"),
            _row("stake1", T - 90, "1", cp="kid"), _row("stake1", T - 50, "0.05", sub="staking_reward"),
            _row("kid", T - 40, "5", sub="spam_token", asset="junk"), _row("kid", T + 100, "-2"),
            _row("me", T + 100, "-1", cp="kid")]
    out, note = apply_handover(rows, "Solana", "kid", {"kid", "stake1"}, T, "Kid Gift")
    gifts = [r for r in out if r.movement.tx_hash == handover_tx("kid")]
    assert {(r.movement.wallet, r.movement.amount) for r in gifts} == {("kid", D("-1.99")), ("stake1", D("-1.05"))}
    assert all(r.subtype == "gift_sent" and r.movement.counterparty == "kid" and r.movement.timestamp == T
               for r in gifts)
    assert not any(r.movement.wallet == "kid" and r.movement.timestamp > T for r in out)
    assert any(r.movement.wallet == "me" for r in out)  # other wallets untouched
    assert "2 gift row(s), 1 later row(s) dropped" in note
