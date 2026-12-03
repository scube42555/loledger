"""Sui order lifecycle: DeepTrade limit orders (escrowed, linked by order_id) and DeepBook v3 orders
through a BalanceManager (linked by balance_manager_id). Everything else -> shared rules.

DeepTrade (limit_order::OrderPlacedEvent / OrderCanceledEvent): every order ends in an
OrderCanceledEvent carrying remaining_pay_amount / remaining_target_amount, whether the owner
cancelled, the keeper expired it, or the keeper filled it (cancel_order_by_keeper + flash loan).
filled = total_pay - remaining_pay  -> filled | partial | cancelled, exact.
DeepBook v3: a balance manager (BM) is an account of its own (adapters/sui/deepbook.py). Coins the wallet moves
into or out of its BM are transfers between own accounts; the BM's fills (maker fills come from other people's
txs) are trades inside it, booked by classify_balance_manager.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from ..adapters.sui.deepbook import hex0x
from ..adapters.sui.normalize import SUI_TYPE
from ..model import NATIVE_ASSET, Movement, TxContext, scale
from ..rules import Classified, Cls, RuleContext, _with_gas, classify_group

SUI_COIN = "0000000000000000000000000000000000000000000000000000000000000002::sui::SUI"


def _coin_matches(leg: Movement, coin: str) -> bool:
    c = coin.lower().removeprefix("0x")
    if leg.asset_id == NATIVE_ASSET:
        return c.endswith("::sui::sui") or c == SUI_COIN.lower()
    return leg.asset_id.lower().removeprefix("0x") == c or leg.asset_id.lower().endswith(c)


@dataclass
class DtOrder:
    order_id: str
    pay_coin: str
    target_coin: str
    total_pay: int
    rate: str
    expire_ms: int
    placed_tx: str
    rows: list[Classified] = field(default_factory=list)
    outcome: str = ""
    settled: list[str] = field(default_factory=list)


def _ev(tx: TxContext, suffix: str, wallet: str, owner_key: str) -> list[dict[str, Any]]:
    return [e["json"] for e in tx.meta.get("events", []) if e["type"].split("<")[0].endswith(suffix)
            and str(e["json"].get(owner_key, "")) == wallet]


def classify_sui_wallet(wallet: str, moves: list[Movement], txs: dict[str, TxContext], ctx: RuleContext,
                        bms: set[str] | None = None) -> list[Classified]:
    """bms: the wallet's own DeepBook balance managers (adapters/sui/deepbook.py)."""
    bms = bms or set()
    groups: dict[str, list[Movement]] = defaultdict(list)
    for m in moves:
        groups[m.tx_hash].append(m)
    for h, t in txs.items():
        if t.tx_from == wallet and h not in groups:
            groups[h] = []
    orders: dict[str, DtOrder] = {}
    out: list[Classified] = []
    for h in sorted(groups, key=lambda h: (txs[h].timestamp, txs[h].block, h)):
        tx, legs = txs[h], groups[h]
        placed = _ev(tx, "::limit_order::OrderPlacedEvent", wallet, "owner")
        cancels = _ev(tx, "::limit_order::OrderCanceledEvent", wallet, "owner")
        # keeper fills (flash loan of the escrow, target repaid to the owner) and later claims of a partial fill's target
        settles = [(e["json"], "keeper fill") for e in tx.meta.get("events", [])
                   if e["type"].split("<")[0].endswith("::limit_order::FlashLoanEvent") and str(e["json"].get("owner")) == wallet
                   and str(e["json"].get("order_id")) in orders] + \
                  [(e["json"], "target claimed") for e in tx.meta.get("events", [])
                   if e["type"].split("<")[0].endswith("::limit_order::ClaimTargetCoinEvent") and str(e["json"].get("order_id")) in orders]
        bm_net: dict[str, Decimal] = defaultdict(Decimal)  # asset -> net amount into the wallet's own BMs
        bm_cp: dict[str, str] = {}
        for e in tx.meta.get("events", []):
            j = e["json"]
            if e["type"].endswith("::balance_manager::BalanceEvent") and str(j.get("balance_manager_id")) in bms:
                ct = hex0x(str(j["asset"]))
                key = NATIVE_ASSET if ct == SUI_TYPE else ct
                dec = 9 if key == NATIVE_ASSET else next((m.decimals for m in legs if m.asset_id == key), -1)
                if dec < 0:
                    continue
                amt = scale(int(j["amount"]), dec)
                bm_net[key] += amt if j.get("deposit") in (True, "true", "True") else -amt
                bm_cp[key] = str(j["balance_manager_id"])
        bm_net = defaultdict(Decimal, {k: v for k, v in bm_net.items() if v})
        calls = tx.meta.get("calls", [])
        rows: list[Classified] = []

        def row(m: Movement, cls: Cls, sub: str, reason: str, *, proto: str, role: str, oid: str = "",
                linked: str = "", details: str = "") -> Classified:
            r = Classified(m, tx, cls, sub, proto, 1.0, reason, role, linked)
            r.order_id, r.order_details = oid, details
            rows.append(r)
            return r

        if placed:
            ids = []
            for p in placed:
                o = DtOrder(str(p["order_id"]), str(p["pay_coin"]), str(p["target_coin"]), int(p["total_pay_amount"]),
                            str(p.get("rate", "")), int(p.get("expire_ts") or 0), h)
                orders[o.order_id] = o
                ids.append(o)
            for m in legs:
                o = next((x for x in ids if _coin_matches(m, x.pay_coin)), ids[0])
                exp = datetime.fromtimestamp(o.expire_ms / 1000, UTC).strftime("%Y-%m-%d") if o.expire_ms else "-"
                r = row(m, Cls.ORDER_PLACED, "deeptrade_limit", f"DeepTrade limit order {o.order_id[:12]}… placed (escrowed)",
                        proto="deeptrade", role="order" if m.amount < 0 else "change", oid=f"deeptrade:{o.order_id}",
                        details=f"pay {o.total_pay} raw {o.pay_coin.split('::')[-1]} for {o.target_coin.split('::')[-1]} "
                                f"at rate {o.rate}; expires {exp}")
                o.rows.append(r)
        elif cancels:
            for c in cancels:
                found = orders.get(str(c["order_id"]))
                if found is None:
                    continue
                o = found
                remaining = int(c.get("remaining_pay_amount") or 0)
                filled = o.total_pay - remaining
                outcome = "cancelled" if filled <= 0 else ("filled" if remaining == 0 else "partial")
                by = "keeper" if tx.tx_from != wallet else "owner"
                o.outcome = outcome if by == "owner" or outcome != "cancelled" else "expired_or_cancelled_by_keeper"
                o.settled.append(h)
                pct = f"{filled * 100 / o.total_pay:.1f}%" if o.total_pay else "?"
                for m in legs:
                    if _coin_matches(m, o.target_coin) and m.amount > 0:
                        row(m, Cls.ORDER_FILLED, "deeptrade_limit", f"DeepTrade order {o.order_id[:12]}… filled {pct} "
                            f"(settled by {by})", proto="deeptrade", role="in", oid=f"deeptrade:{o.order_id}", linked=o.placed_tx)
                    elif _coin_matches(m, o.pay_coin) and m.amount > 0:
                        row(m, Cls.ORDER_CANCELLED, "deeptrade_limit", f"DeepTrade order {o.order_id[:12]}… remaining pay "
                            f"returned (cancel reason {c.get('cancel_reason')}, by {by})", proto="deeptrade", role="refund",
                            oid=f"deeptrade:{o.order_id}", linked=o.placed_tx)
                for r in o.rows:
                    r.linked_tx_hash = r.linked_tx_hash or h
            used = {id(r.movement) for r in rows}
            rest = [m for m in legs if id(m) not in used]
            if rest:
                rows.extend(classify_group(wallet, tx, rest, ctx))
        elif settles and not cancels:
            hit: list[DtOrder] = []
            for ev, how in settles:
                o = orders[str(ev["order_id"])]
                hit.append(o)
                if how == "keeper fill" and int(ev.get("remaining_amount") or 0) == 0 and not o.outcome:
                    o.outcome = "filled"
                o.settled.append(h)
            for m in legs:
                o2 = next((o for o in hit if _coin_matches(m, o.target_coin)), None)
                if o2 is not None and m.amount > 0:
                    row(m, Cls.ORDER_FILLED, "deeptrade_limit", f"DeepTrade order {o2.order_id[:12]}… "
                        f"{'filled by the keeper' if any(x[1] == 'keeper fill' for x in settles) else 'filled part claimed'}",
                        proto="deeptrade", role="in", oid=f"deeptrade:{o2.order_id}", linked=o2.placed_tx)
                else:
                    rows.extend(classify_group(wallet, tx, [m], ctx))
            for o in hit:
                for r in o.rows:
                    r.linked_tx_hash = r.linked_tx_hash or h
        elif bm_net:
            # coins moved between the wallet and its own DeepBook balance managers (their trades are booked in the
            # BM's own account, classify_balance_manager); what the wallet paid beyond that is the front end's fee
            fee_call = any("dt_order" in c or "fee_manager" in c for c in calls)
            for m in legs:
                key = NATIVE_ASSET if m.asset_id == NATIVE_ASSET else m.asset_id
                moved = -bm_net.get(key, Decimal(0))  # wallet side: into a BM is negative
                if not moved:
                    rows.extend(classify_group(wallet, tx, [m], ctx))
                    continue
                part = replace(m, amount=moved, leg_id=m.leg_id + ":bm", counterparty=bm_cp.get(key, m.counterparty))
                row(part, Cls.TRANSFER, "to_balance_manager" if moved < 0 else "from_balance_manager",
                    f"{'into' if moved < 0 else 'out of'} the wallet's DeepBook balance manager {part.counterparty[:12]}…",
                    proto="deepbook-v3", role="out" if moved < 0 else "in")
                extra = m.amount - moved
                if extra and fee_call:
                    row(replace(m, amount=extra, leg_id=m.leg_id + ":fee"), Cls.OTHER, "dex_fee",
                        "DeepTrade order fee (paid beyond the balance manager deposit)" if extra < 0 else
                        "DeepTrade order fee refunded", proto="deeptrade", role="fee")
                elif extra:
                    rows.extend(classify_group(wallet, tx, [replace(m, amount=extra, leg_id=m.leg_id + ":rest")], ctx))
        else:
            rows.extend(classify_group(wallet, tx, legs, ctx))
        out.extend(_with_gas(rows, wallet, tx) if rows and rows[0].movement.source != "gas" else rows)
        if not rows and tx.tx_from == wallet:
            out.extend(classify_group(wallet, tx, [], ctx))
    for o in orders.values():
        outcome = o.outcome or "open"
        for r in o.rows:
            r.subtype = f"deeptrade_limit:{outcome}"
    return out


def classify_balance_manager(bm: str, owner: str, moves: list[Movement], txs: dict[str, TxContext]) -> list[Classified]:
    """A DeepBook balance manager's own legs: transfers with its wallet ("dbm:") and fills ("dbfill:<role>:")."""
    out: list[Classified] = []
    for m in sorted(moves, key=lambda m: (m.timestamp, m.tx_hash, not m.leg_id.startswith("dbm:"), m.leg_id)):
        tx = txs.get(m.tx_hash)
        if tx is None:
            continue
        if m.leg_id.startswith("dbm:"):
            out.append(Classified(m, tx, Cls.TRANSFER, "balance_manager", "deepbook-v3", 1.0,
                                  f"{'from' if m.amount > 0 else 'to'} its wallet {owner[:12]}…", "in" if m.amount > 0 else "out"))
        else:
            role = m.leg_id.split(":")[1]
            what = {"in": "received", "out": "paid", "fee": "trading fee"}[role]
            maker = tx.tx_from != owner
            out.append(Classified(m, tx, Cls.SWAP, "deepbook_fill", "deepbook-v3", 1.0,
                                  f"DeepBook order fill ({'maker: filled by another trader' if maker else 'taker'}): {what}",
                                  role))
    return out
