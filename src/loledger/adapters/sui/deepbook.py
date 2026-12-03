"""DeepBook v3 balance managers: an account of their own under the wallet that owns them.

A balance manager (BM) holds coins outside the wallet; its orders trade inside it. The wallet's own history shows
deposits and withdrawals (balance_manager::BalanceEvent) and fills where the wallet was the taker, but a resting
(maker) order is filled by someone else's transaction. Those are found from the BM's per-pool account record
(a dynamic field of the pool's accounts table): every version of it is written by the tx that changed it, including
each maker fill, so the versions' transactions hold every OrderFilled the BM took part in.

Fetched (cached in the store; versions refreshed on --refresh, a tx's events and a pool's layout never change):
  owner of each BM the wallet moved coins into; per (pool, BM) the account's versions; the OrderFilled events of
  the versions' transactions the wallet didn't send; the BM's idle balances. Saved per wallet as
  ("sui-deepbook", "state", {"wallet"}), which normalize and the web app read without network.
"""

from __future__ import annotations

import base64
import logging
import time
from collections import defaultdict
from typing import Any

from ...store import Store

log = logging.getLogger(__name__)

SRC = "sui-deepbook"
POOL_Q = "query($a: SuiAddress!){ object(address:$a){ asMoveObject{ contents{ type{repr} json } } } }"
FIELDS_Q = ("query($a: SuiAddress!, $after: String){ address(address:$a){ dynamicFields(first: 50, after: $after){ "
            "pageInfo{ hasNextPage endCursor } nodes{ name{ type{repr} json } value{ ... on MoveValue{ type{repr} json } } } } } }")
FIELD_Q = ('query($a: SuiAddress!, $n: Base64!){ address(address:$a){ dynamicField(name:{type:"0x2::object::ID", bcs:$n})'
           '{ address } } }')
VERSIONS_Q = ("query($a: SuiAddress!, $after: String){ objectVersions(address:$a, first: 50, after:$after){ "
              "pageInfo{ hasNextPage endCursor } nodes{ version previousTransaction{ digest } "
              "asMoveObject{ contents{ json } } } } }")
TX_Q = ("query($d: String!, $after: String){ transaction(digest:$d){ sender{ address } effects{ timestamp "
        "checkpoint{ sequenceNumber } events(first: 50, after: $after){ pageInfo{ hasNextPage endCursor } "
        "nodes{ contents{ type{repr} json } } } } } }")
MAX_EVENT_PAGES = 40


def hex0x(t: str) -> str:
    """A Move type name as events print it (no 0x) -> the coin type id used for Sui legs."""
    return t if t.startswith("0x") else "0x" + t


def _events(node: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    return [(e["contents"]["type"]["repr"], e["contents"]["json"]) for e in (node["effects"].get("events") or {}).get("nodes") or []]


def _bm_of(j: dict[str, Any]) -> str:
    return str(j.get("balance_manager_id") or j.get("deepbook_balance_manager_id") or "")


def candidates(wallet: str, history: list[dict[str, Any]]) -> dict[str, set[str]]:
    """BMs the wallet itself moved coins into or out of -> the pools their orders used (from the wallet's txs)."""
    bms: dict[str, set[str]] = {}
    for t in history:
        if ((t.get("sender") or {}).get("address") or "") != wallet:
            continue
        for ty, j in _events(t):
            if ty.endswith("::balance_manager::BalanceEvent"):
                bms.setdefault(_bm_of(j), set())
    for t in history:
        for _, j in _events(t):
            if _bm_of(j) in bms and j.get("pool_id"):
                bms[_bm_of(j)].add(str(j["pool_id"]))
            for k in ("maker_balance_manager_id", "taker_balance_manager_id"):
                if str(j.get(k, "")) in bms and j.get("pool_id"):
                    bms[str(j[k])].add(str(j["pool_id"]))
    return bms


class DeepBookFetcher:
    def __init__(self, client: Any, store: Store, refresh: bool) -> None:
        self.c, self.store, self.refresh = client, store, refresh

    def _cached(self, endpoint: str, key: dict[str, Any], get: Any, *, volatile: bool = False) -> Any:
        hit = self.store.get_raw(SRC, endpoint, key, allow_tail=not self.refresh)
        if hit is None:
            hit = get()
            if hit is not None:
                self.store.put_raw(SRC, endpoint, key, hit, is_tail=volatile)
        return hit

    def _object(self, addr: str) -> dict[str, Any]:
        o = (self.c.query(POOL_Q, {"a": addr}).get("object") or {}).get("asMoveObject") or {}
        c = o.get("contents") or {}
        return {"type": (c.get("type") or {}).get("repr", ""), "json": c.get("json") or {}}

    def _fields(self, addr: str) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        after = None
        while True:
            d = (self.c.query(FIELDS_Q, {"a": addr, "after": after}).get("address") or {}).get("dynamicFields") or {}
            out += d.get("nodes") or []
            if not (d.get("pageInfo") or {}).get("hasNextPage"):
                return out
            after = d["pageInfo"]["endCursor"]

    def pool(self, pool: str) -> dict[str, Any]:
        """Base / quote coin types and the accounts table of a pool (fixed for the pool's life)."""
        def get() -> dict[str, Any] | None:
            o = self._object(pool)
            if "::pool::Pool<" not in o["type"]:
                return None
            base, quote = [x.strip() for x in o["type"].split("Pool<", 1)[1].rstrip(">").split(",")]
            inner = self._fields(o["json"]["inner"]["id"])[0]["value"]["json"]
            return {"base": base, "quote": quote, "accounts": inner["state"]["accounts"]["id"]}
        return dict(self._cached("pool", {"pool": pool}, get) or {})

    def account_versions(self, table: str, bm: str) -> list[dict[str, Any]]:
        """Every version of the BM's account record in one pool: [{version, digest, json}] oldest first."""
        field = self._cached("account_field", {"table": table, "bm": bm}, lambda: (
            (self.c.query(FIELD_Q, {"a": table, "n": base64.b64encode(bytes.fromhex(bm[2:])).decode()})
             .get("address") or {}).get("dynamicField") or {}).get("address"))
        if not field:
            return []

        def get() -> list[dict[str, Any]]:
            out: list[dict[str, Any]] = []
            after = None
            while True:
                d = self.c.query(VERSIONS_Q, {"a": field, "after": after})["objectVersions"]
                for n in d["nodes"]:
                    j = ((n.get("asMoveObject") or {}).get("contents") or {}).get("json") or {}
                    out.append({"version": int(n["version"]), "digest": (n.get("previousTransaction") or {}).get("digest", ""),
                                "json": j.get("value", j)})
                if not d["pageInfo"]["hasNextPage"]:
                    return out
                after = d["pageInfo"]["endCursor"]
        return list(self._cached("account_versions", {"field": field}, get, volatile=True))

    def tx_fills(self, digest: str) -> dict[str, Any]:
        """A tx's sender, time and OrderFilled events (all pages)."""
        def get() -> dict[str, Any]:
            fills: list[dict[str, Any]] = []
            after, head = None, None
            for _ in range(MAX_EVENT_PAGES):
                t = self.c.query(TX_Q, {"d": digest, "after": after})["transaction"]
                head = head or t
                ev = t["effects"]["events"]
                fills += [n["contents"]["json"] for n in ev["nodes"]
                          if n["contents"]["type"]["repr"].endswith("::order_info::OrderFilled")]
                if not ev["pageInfo"]["hasNextPage"]:
                    break
                after = ev["pageInfo"]["endCursor"]
            assert head is not None
            eff = head["effects"]
            return {"digest": digest, "sender": (head.get("sender") or {}).get("address", ""), "timestamp": eff["timestamp"],
                    "checkpoint": int((eff.get("checkpoint") or {}).get("sequenceNumber") or 0), "fills": fills}
        return dict(self._cached("tx_fills", {"d": digest}, get))

    def idle(self, bm: str) -> dict[str, int]:
        """Coins sitting in the BM itself (not in an order, not unsettled in a pool)."""
        def get() -> dict[str, int]:
            bag = self._object(bm)["json"].get("balances", {}).get("id")
            out: dict[str, int] = {}
            for n in self._fields(bag) if bag else []:
                ct = n["name"]["type"]["repr"].split("BalanceKey<", 1)[-1].rstrip(">")
                v = n["value"]["json"]
                out[ct] = int(v.get("value", 0) if isinstance(v, dict) else v)
            return out
        return dict(self._cached("idle", {"bm": bm}, get, volatile=True))

    def state(self, wallet: str, history: list[dict[str, Any]]) -> dict[str, Any]:
        own = {t["digest"] for t in history}
        bms: dict[str, Any] = {}
        foreign: dict[str, dict[str, Any]] = {}
        for bm, pools in sorted(candidates(wallet, history).items()):
            owner = self._cached("owner", {"bm": bm}, lambda bm=bm: self._object(bm)["json"].get("owner"))
            if owner != wallet:
                continue
            entry: dict[str, Any] = {"pools": {}, "idle": self.idle(bm)}
            for pool in sorted(pools):
                info = self.pool(pool)
                if not info:
                    continue
                vers = self.account_versions(info["accounts"], bm)
                for v in vers:
                    if v["digest"] and v["digest"] not in own and v["digest"] not in foreign:
                        foreign[v["digest"]] = self.tx_fills(v["digest"])
                entry["pools"][pool] = {"base": info["base"], "quote": info["quote"],
                                        "account": vers[-1]["json"] if vers else {}}
            bms[bm] = entry
        keep = {d: t for d, t in foreign.items()
                if any(str(f.get(k)) in bms for f in t["fills"] for k in ("maker_balance_manager_id", "taker_balance_manager_id"))}
        st = {"wallet": wallet, "fetched": int(time.time()), "bms": bms, "foreign": keep}
        _open_orders(st, history, self.c.coin_metadata)
        self.store.put_raw(SRC, "state", {"wallet": wallet}, st)
        n_fills = sum(1 for t in keep.values() for f in t["fills"] if str(f.get("maker_balance_manager_id")) in bms)
        if bms:
            log.info("  deepbook: %d balance manager(s), %d maker fill(s) in others' txs", len(bms), n_fills)
        return st


def _open_orders(st: dict[str, Any], history: list[dict[str, Any]], meta_of: Any) -> None:
    """Per pool: the open orders (side, price, quantity, filled so far, when placed), from the wallet's own
    OrderPlaced events and every fill; plus each coin's symbol and decimals."""
    placed: dict[str, dict[str, Any]] = {}
    for t in history:
        for ty, j in _events(t):
            if ty.endswith(("::order_info::OrderPlaced", "::order_info::OrderInfo")) and j.get("order_id"):
                p = placed.setdefault(str(j["order_id"]), {"ts": _ts(t["effects"]["timestamp"])})
                p.update({"bid": j.get("is_bid") in (True, "true", "True"), "price": int(j["price"])})
                if ty.endswith("OrderInfo"):  # whole order, part of it taken at once
                    p["qty"], p["taker"] = int(j.get("original_quantity") or 0), int(j.get("executed_quantity") or 0)
                elif "taker" not in p:  # only the part left resting
                    p["qty"], p["taker"] = int(j.get("placed_quantity") or 0), 0
    filled: dict[str, int] = defaultdict(int)
    for f in fills_of(set(st["bms"]), history, st):
        filled[str(f["fill"]["maker_order_id"])] += int(f["fill"]["base_quantity"])
    for e in st["bms"].values():
        for p in e["pools"].values():
            p["meta"] = {ct: list(meta_of(ct)) if ct != SUI else ["SUI", 9] for ct in (p["base"], p["quote"])}
            p["open"] = [{"id": oid, **placed.get(oid, {}), "filled": filled.get(oid, 0) + placed.get(oid, {}).get("taker", 0)}
                         for oid in (p["account"].get("open_orders") or {}).get("contents", [])]
        e["idle_meta"] = {ct: list(meta_of(hex0x(ct))) if hex0x(ct) != SUI else ["SUI", 9] for ct in e["idle"]}


SUI = "0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI"
PACKAGE = "0x2c8d603bc51326b8c13cef9dd07031a408a48dddb541963357661df5d3204809"  # DeepBook v3, original id


def summary(st: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """BM -> what it holds, for display: open orders (side, price, remaining, locked coin), filled but not yet
    withdrawn amounts per pool (settled), and coins idle in the BM."""
    from decimal import Decimal

    out: dict[str, dict[str, Any]] = {}
    for bm, e in (st.get("bms") or {}).items():
        orders, settled = [], []
        for pool, p in e["pools"].items():
            (bs, bd), (qs, qd) = p["meta"][p["base"]], p["meta"][p["quote"]]
            for o in p.get("open", []):
                if "price" not in o:
                    continue
                price = Decimal(o["price"]) / Decimal(10) ** 9 * Decimal(10) ** (bd - qd)
                left = Decimal(o["qty"] - o["filled"]).scaleb(-bd)
                orders.append({"side": "Buy" if o["bid"] else "Sell", "base": bs, "quote": qs, "price": price,
                               "qty": Decimal(o["qty"]).scaleb(-bd), "left": left, "since": o.get("ts"),
                               "locked": (left * price, qs) if o["bid"] else (left, bs)})
            acct = p["account"]
            for k, ct, (sym, dec) in (("base", p["base"], (bs, bd)), ("quote", p["quote"], (qs, qd)), ("deep", DEEP, ("DEEP", 6))):
                v = int((acct.get("settled_balances") or {}).get(k, 0)) - int((acct.get("owed_balances") or {}).get(k, 0))
                if v:
                    settled.append({"amount": Decimal(v).scaleb(-dec), "symbol": sym, "pool_name": f"{bs}/{qs}",
                                    "pool": pool, "base": p["base"], "quote": p["quote"], "coin": ct, "raw": v,
                                    "decimals": dec})
        idle = [{"amount": Decimal(v).scaleb(-e["idle_meta"][ct][1]), "symbol": e["idle_meta"][ct][0], "coin": hex0x(ct),
                 "raw": v, "decimals": e["idle_meta"][ct][1]} for ct, v in e["idle"].items() if v]
        out[bm] = {"orders": orders, "settled": settled, "idle": idle, "fetched": st.get("fetched")}
    return out


WEB_FILE = "deepbook_state.json"


def save_for_web(data_dir: Any, wallet: str, st: dict[str, Any]) -> None:
    """The display summary of every wallet's BMs, in data/deepbook_state.json (the web app reads no store)."""
    import json
    from pathlib import Path

    path = Path(data_dir) / WEB_FILE
    allw = json.loads(path.read_text()) if path.exists() else {}
    allw[wallet] = {"fetched": st.get("fetched"), "bms": {bm: json.loads(json.dumps(v, default=str))
                                                          for bm, v in summary(st).items()}}
    if not st.get("bms"):
        allw.pop(wallet, None)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(allw, indent=1))


def load_state(store: Store, wallet: str) -> dict[str, Any]:
    return dict(store.get_raw(SRC, "state", {"wallet": wallet}) or {})


def fills_of(bms: set[str], history: list[dict[str, Any]], st: dict[str, Any]) -> list[dict[str, Any]]:
    """Every OrderFilled a BM in bms took part in: [{digest, timestamp(s), checkpoint, sender, idx, fill}]."""
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for t in history:
        fs = [j for ty, j in _events(t) if ty.endswith("::order_info::OrderFilled")]
        for i, f in enumerate(fs):
            if {str(f.get("maker_balance_manager_id")), str(f.get("taker_balance_manager_id"))} & bms:
                out.append({"digest": t["digest"], "ts": _ts(t["effects"]["timestamp"]), "sender": (t.get("sender") or {}).get("address", ""),
                            "checkpoint": int((t["effects"].get("checkpoint") or {}).get("sequenceNumber") or 0), "idx": i, "fill": f})
        seen.add(t["digest"])
    for d, t in (st.get("foreign") or {}).items():
        if d in seen:
            continue
        for i, f in enumerate(t["fills"]):
            if {str(f.get("maker_balance_manager_id")), str(f.get("taker_balance_manager_id"))} & bms:
                out.append({"digest": d, "ts": _ts(t["timestamp"]), "sender": t["sender"], "checkpoint": t["checkpoint"],
                            "idx": i, "fill": f})
    return sorted(out, key=lambda x: (x["ts"], x["digest"], x["idx"]))


def side_deltas(fill: dict[str, Any], bm: str, base: str, quote: str) -> list[tuple[str, int, str]]:
    """(coin type, raw change, role) for one BM in one fill: what it got, what it gave, the fee it paid.
    Maker or taker; a bid buys base with quote. A fee not paid in DEEP is taken from the coin the side receives."""
    out: list[tuple[str, int, str]] = []
    b, q = int(fill["base_quantity"]), int(fill["quote_quantity"])
    for side in ("maker", "taker"):
        if str(fill.get(f"{side}_balance_manager_id")) != bm:
            continue
        bid = bool(fill["taker_is_bid"]) == (side == "taker")
        out += [(base, b, "in"), (quote, -q, "out")] if bid else [(base, -b, "out"), (quote, q, "in")]
        fee = int(fill.get(f"{side}_fee") or 0)
        if fee:
            deep = fill.get(f"{side}_fee_is_deep") in (True, "true", "True")
            out.append((DEEP if deep else (base if bid else quote), -fee, "fee"))
    return out


DEEP = "0xdeeb7a4662eec9f2f3def03fb937a663dddaa2e215b8078a284d026b7946c270::deep::DEEP"


def balance_events(t: dict[str, Any], bms: set[str]) -> dict[tuple[str, str], int]:
    """(BM, coin type) -> raw net amount moved INTO the BM by this tx (withdrawals negative)."""
    net: dict[tuple[str, str], int] = defaultdict(int)
    for ty, j in _events(t):
        if ty.endswith("::balance_manager::BalanceEvent") and _bm_of(j) in bms:
            amt = int(j["amount"])
            net[(_bm_of(j), hex0x(str(j["asset"])))] += amt if j.get("deposit") in (True, "true", "True") else -amt
    return {k: v for k, v in net.items() if v}


def _ts(s: str) -> int:
    from datetime import datetime

    return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())


def bm_movements(chain: Any, wallet: str, history: list[dict[str, Any]], st: dict[str, Any], meta_of: Any
                 ) -> tuple[dict[str, list[Any]], dict[str, Any]]:
    """Legs of each BM the wallet owns, from the BM's side: "dbm:" = coins moved in/out by the wallet's own tx
    (the wallet's matching leg is classified as a transfer to its own BM), "dbfill:<role>:" = what a fill gave,
    got or cost (summed per tx). Plus TxContexts for fills in other people's txs."""
    from decimal import Decimal

    from ...model import NATIVE_ASSET, AssetKind, Movement, TxContext, scale
    from .normalize import SUI_TYPE

    bms = set(st.get("bms") or {})
    out: dict[str, list[Movement]] = {bm: [] for bm in bms}
    txs: dict[str, TxContext] = {}

    def leg(bm: str, digest: str, ts: int, chk: int, ct: str, raw: int, lid: str, cp: str) -> Movement:
        native = ct == SUI_TYPE
        sym, dec = ("SUI", 9) if native else meta_of(ct)
        return Movement(chain=chain.name, tx_hash=digest, leg_id=f"{lid}:{ct[-24:]}", block=chk, timestamp=ts, wallet=bm,
                        asset_id=NATIVE_ASSET if native else ct, asset_kind=AssetKind.NATIVE if native else AssetKind.ERC20,
                        symbol=sym, decimals=dec, amount=scale(raw, dec), counterparty=cp, source="deepbook")

    for t in history:
        ts, chk = _ts(t["effects"]["timestamp"]), int((t["effects"].get("checkpoint") or {}).get("sequenceNumber") or 0)
        for (bm, ct), raw in sorted(balance_events(t, bms).items()):
            out[bm].append(leg(bm, t["digest"], ts, chk, ct, raw, "dbm", wallet))
    per: dict[tuple[str, str], dict[tuple[str, str], int]] = defaultdict(lambda: defaultdict(int))
    meta: dict[str, dict[str, Any]] = {}
    for f in fills_of(bms, history, st):
        meta[f["digest"]] = f
        for bm in bms:
            p = (st["bms"][bm]["pools"] or {}).get(str(f["fill"]["pool_id"]))
            if p:
                for ct, raw, role in side_deltas(f["fill"], bm, p["base"], p["quote"]):
                    per[(f["digest"], bm)][(ct, role)] += raw
    own = {t["digest"] for t in history}
    for (digest, bm), deltas in per.items():
        f = meta[digest]
        for (ct, role), raw in sorted(deltas.items()):
            if raw:
                out[bm].append(leg(bm, digest, f["ts"], f["checkpoint"], ct, raw, f"dbfill:{role}", f"deepbook:{str(f['fill']['pool_id'])[:18]}"))
        if digest not in own:
            txs[digest] = TxContext(chain=chain.name, tx_hash=digest, block=f["checkpoint"], timestamp=f["ts"],
                                    tx_from=f["sender"], tx_to="deepbook", method_id="", function_name="deepbook fill (maker)",
                                    is_error=False, gas_fee=Decimal(0), value=Decimal(0), meta={"events": []})
    return out, txs
