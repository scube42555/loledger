"""A wallet the user set up for someone and held (device, keys) until handing it over: addresses.csv Gift label plus
a Gifted date (config.WalletSpec.gifted). Until then it is one of the user's wallets, so what it earned (staking
rewards) is the user's income; at the handover everything in it, stake accounts included, is given away as one gift
per asset at that moment's FMV; what it does after is the recipient's business and drops out of the books."""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime
from decimal import Decimal

from .model import NATIVE_ASSET, AssetKind, Movement, TxContext
from .rules import Classified, Cls

D0 = Decimal(0)


def handover_tx(address: str) -> str:
    return f"handover:{address}"


def apply_handover(rows: list[Classified], chain: str, address: str, accounts: set[str], ts: int,
                   label: str) -> tuple[list[Classified], str]:
    """rows without the handed-over accounts' rows after ts, plus one gift_sent row per account and asset still held
    at ts (balance = its classified legs less the gas it paid; spam left out). Returns (rows, a note for the log)."""
    keep: list[Classified] = []
    bal: dict[tuple[str, str], Decimal] = defaultdict(lambda: D0)
    info: dict[tuple[str, str], tuple[AssetKind, str, int]] = {}
    native: dict[str, tuple[AssetKind, str, int]] = {}
    dropped = 0
    for r in rows:
        m = r.movement
        if m.chain != chain or m.wallet not in accounts:
            keep.append(r)
            continue
        if m.timestamp > ts:
            dropped += 1
            continue
        keep.append(r)
        if m.asset_kind == AssetKind.NATIVE:
            native[m.wallet] = (m.asset_kind, m.symbol, m.decimals)
        if r.gas_fee_native:
            bal[(m.wallet, NATIVE_ASSET)] -= r.gas_fee_native
        if r.subtype.startswith("spam") or r.classification == Cls.FAILED:
            continue
        bal[(m.wallet, m.asset_id)] += m.amount
        info[(m.wallet, m.asset_id)] = (m.asset_kind, m.symbol, m.decimals)
    day = datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%d")
    tx = TxContext(chain=chain, tx_hash=handover_tx(address), block=0, timestamp=ts, tx_from=address, tx_to=address,
                   method_id="", function_name="handover", is_error=False, gas_fee=D0, value=D0)
    n = 0
    for (acct, asset), q in sorted(bal.items()):
        if q <= 0:
            continue
        kind, sym, dec = info.get((acct, asset)) or native.get(acct) or (AssetKind.NATIVE, "", 0)
        if not sym:
            continue
        m = Movement(chain=chain, tx_hash=tx.tx_hash, leg_id=f"handover:{asset}", block=0, timestamp=ts, wallet=acct,
                     asset_id=asset, asset_kind=kind, symbol=sym, decimals=dec, amount=-q, counterparty=address,
                     source="handover")
        keep.append(Classified(m, tx, Cls.OTHER, "gift_sent", "", 1.0,
                               f"gift to {label}: the wallet (held by you until then) was handed over on {day}; "
                               "everything it held is given at that moment's value", leg_role="out"))
        n += 1
    return keep, f"handover of {label} ({chain} {address}) on {day}: {n} gift row(s), {dropped} later row(s) dropped"
