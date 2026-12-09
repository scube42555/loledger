"""Data behind the local web app: one cost-basis run (re-run on 'Refresh'), live prices, per-year tax views."""

from __future__ import annotations

import bisect
import csv
import json
import threading
import time
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from collections.abc import Iterable
from typing import Any

from ..config import display_address, load_settings, norm_address
from ..costbasis import FIAT, PARKED, Disposal, Engine, Flag, Leg, Result, load as load_legs
from ..http import HttpClient
from ..reconcile import family
from .. import taxdocs
from ..taxforms import EXPORTS, Profile, TaxYear, build_year, carryover_out, year_notes
from .pricehist import HOURLY_DAYS, PriceHistory

D0 = Decimal(0)
DAILY_FROM = 7 * 86400 + 3600  # chart ranges longer than this use daily prices; up to a week (1D, 1W) hourly
INCOME_CATEGORY = {
    "airdrop": "Airdrop", "unsolicited_dust": "Airdrop", "promotional_gift": "Airdrop",
    "yield_interest": "Interest",
    "farming_reward": "Mining", "pool_reward": "Mining",
    "staking_reward": "Staking", "beacon_reward": "Staking", "proposer_reward": "Staking",
    "staking_reward_withdrawal": "Staking", "protocol_reward": "Staking", "governance_reward": "Staking",
    "validator_reward": "Staking", "beacon_withdrawal": "Staking",
    "claim": "Income", "exchange_credit": "Income", "deposit_refund_excess": "Income",
}
CATEGORIES = ["Airdrop", "Interest", "Mining", "Staking", "Income", "Other"]


def account_label(acct: str, labels: dict[str, str], orders: dict[str, tuple[str, str]] | None = None) -> str:
    """Readable name for an engine account key (wallet, exchange, or a parked bucket). Long ids are shortened
    ("0x7decf2d0…"); `account_ref` gives the full one."""
    if acct.startswith("escrow:"):
        ref = acct.removeprefix("escrow:")
        proto, _, oid = ref.rpartition(":")  # "gelato:0x…", "cardano:<tx>#<ix>", or a bare placing tx
        if not proto and orders:
            proto = orders.get(ref, ("", ""))[0]
        return f"Open order ({proto.split('-')[0] or 'DEX'} {oid[:10]}…)"
    if acct.startswith("staked:"):
        return f"Staked ({acct.split(':')[1]})"
    if acct.startswith("offlist:"):
        return {"dydx-chain": "dYdX chain (staked)"}.get(acct.split(":", 1)[1], acct.split(":", 1)[1])
    if acct.startswith(("deposit:", "xp-chain:", "vault:")):
        kind = {"deposit": "Stake deposit", "xp-chain": "Avalanche X/P-chain", "vault": "Yield vault"}[acct.split(":")[0]]
        return f"{kind} ({acct.split(':')[1]})"
    if "|" not in acct:
        return acct
    chain, addr = acct.split("|", 1)
    lab = labels.get(f"{chain}|{addr}") or labels.get(addr)
    addr = display_address(addr)
    return f"{lab} ({chain})" if lab else f"{chain} {addr[:6]}…{addr[-4:]}"


def account_ref(acct: str) -> str:
    """The full id an account label shortens: an order's id / placing tx, or a wallet's address ("" for none)."""
    if acct.startswith("escrow:"):
        return acct.removeprefix("escrow:").rpartition(":")[2]
    if "|" in acct:
        return display_address(acct.split("|", 1)[1])
    return ""


def account_kind(acct: str) -> str:
    """What kind of place an engine account is: Wallet, Exchange, or a parked bucket (staked, open order, …)."""
    if "|" in acct:
        return "Wallet"
    for prefix, kind in (("escrow:", "Open order"), ("staked:", "Staked"), ("deposit:", "Stake deposit"),
                         ("vault:", "Yield vault"), ("xp-chain:", "X/P-Chain"), ("offlist:", "Off-chain")):
        if acct.startswith(prefix):
            return kind
    return "Exchange"


def source_summary(kinds: list[str]) -> str:
    """'3 wallets, 2 exchanges, 1 staked' (most common first)."""
    plural = {"Wallet": "wallets", "Exchange": "exchanges", "Open order": "open orders"}
    counts: dict[str, int] = defaultdict(int)
    for k in kinds:
        counts[k] += 1
    return ", ".join(f"{n} {k.lower() if n == 1 else plural.get(k, k.lower())}"
                     for k, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))


def fiat_balances(legs: Iterable[Leg], closed: dict[str, Any] | None = None) -> dict[str, Decimal]:
    """Exchange account -> USD cash held: the sum of its USD legs (fiat carries no lots in the cost basis engine).
    Closed accounts and balances under half a cent are left out."""
    bal: dict[str, Decimal] = defaultdict(Decimal)
    for lg in legs:
        if lg.fam in FIAT:
            bal[lg.acct] += lg.amount
    return {a: q for a, q in bal.items() if q >= Decimal("0.005") and a not in (closed or {})}


@dataclass
class Prices:
    usd: dict[str, Decimal]
    change24: dict[str, float]
    spark: dict[str, list[float]]
    fetched: float


class AppData:
    def __init__(self, root: Path, pre: str = "hifo", post: str = "hifo") -> None:
        self.root = root
        self.pre, self.post = pre, post
        self.lock = threading.Lock()
        self.settings = load_settings(None)
        self._prices: Prices | None = None
        self.price_history = PriceHistory(root)
        self.proceeds_choice = ""  # set on the tax page; overrides tax_profile.yaml until the server stops
        self.refresh()

    # -- loading -------------------------------------------------------------------------------
    def refresh(self) -> None:
        with self.lock:
            classified = self.root / "classified.csv"
            self.profile = Profile.load(self.root / "tax_profile.yaml")
            legs = load_legs(classified, self.root / "manual.yaml")
            self.res: Result = Engine(pre=self.pre, post=self.post, closures=self.profile.closed_accounts,
                                      gifts=self.profile.gifts_received).run(legs)
            self.cash = fiat_balances(legs, self.profile.closed_accounts)
            if self.proceeds_choice:
                self.profile.proceeds = self.proceeds_choice
            self.loaded = datetime.now(UTC)
            self._years: dict[int, TaxYear] = {}
            self._txs: list[Any] | None = None
            self._unpaired: dict[str, list[Any]] | None = None
            self._synced: dict[str, int] | None = None
            self._read_classified(classified)
            self._labels = self._read_labels()
        threading.Thread(target=self._warm_all_time, daemon=True).start()

    def _warm_all_time(self) -> None:
        """Fetch the all-time chart's price history in the background (the slowest range, ~10 s)."""
        try:
            self.value_series(0, int(time.time()) + 1)
        except Exception:
            pass

    def _read_labels(self) -> dict[str, str]:
        out: dict[str, str] = {}
        p = self.root / "addresses.csv"
        if p.exists():
            for r in csv.DictReader(open(p, newline="")):
                a, c, lab = (r.get("Address") or "").strip(), (r.get("Chain") or "").strip(), (r.get("Label") or "").strip()
                if a and lab:
                    out[f"{c}|{a.lower() if a.startswith('0x') else a}"] = lab
                    out.setdefault(a.lower() if a.startswith("0x") else a, lab)
        self.wallet_by_label: dict[tuple[str, str], set[str]] = defaultdict(set)  # (chain, label) -> wallet ids
        with open(self.root / "classified.csv", newline="") as f:
            for r in csv.DictReader(f):
                if r["wallet_label"]:
                    self.wallet_by_label[(r["chain"], r["wallet_label"])].add(r["wallet"].split("#")[0])
                    out.setdefault(f"{r['chain']}|{r['wallet'].split('#')[0]}", r["wallet_label"].replace(" · rewards", ""))
        self.deepbook: dict[str, dict[str, Any]] = {}  # "Sui|<balance manager>" -> owner account + what it holds
        db = self.root / "data" / "deepbook_state.json"
        for w, v in (json.loads(db.read_text()) if db.exists() else {}).items():
            owner = f"Sui|{w.lower() if w.startswith('0x') else w}"
            for bm, x in v.get("bms", {}).items():
                self.deepbook[f"Sui|{bm}"] = {"owner": owner, "bm": bm, "fetched": v.get("fetched"), **x}
                out.setdefault(f"Sui|{bm}", f"DeepBook account · {out.get(owner, w[:10])}")
        return out

    def _read_classified(self, path: Path) -> None:
        """Price timeline per asset family, and a price-feed id per family for live prices."""
        from ..decode.exchanges import exchange_price_ids

        ex_ids = exchange_price_ids()
        timeline: dict[str, list[tuple[int, Decimal]]] = defaultdict(list)
        ids: dict[str, tuple[int, str]] = {}  # fam -> (priority, id)
        symbol: dict[str, str] = {}
        from ..costbasis import account

        last: dict[str, int] = defaultdict(int)  # engine account -> latest activity in the data
        orders: dict[str, tuple[str, str]] = {}  # order id / placing tx -> (protocol, order terms)
        self.order_tx: dict[str, tuple[str, str, str]] = {}  # order id -> (chain, placing tx, wallet)
        gift_to: dict[tuple[str, ...], str] = {}  # (tx, acct, fam) and (tx, fam) of a gift_sent leg -> recipient
        with open(path, newline="") as f:
            for r in csv.DictReader(f):
                acct = account(r["chain"], r["wallet"])
                last[acct] = max(last[acct], int(r["timestamp"]))
                if r["classification"] == "ORDER_PLACED":
                    for k in (r["order_id"], r["tx_hash"]):
                        if k:
                            orders.setdefault(k, (r["protocol"], r["order_details"]))
                    if r["order_id"]:
                        self.order_tx.setdefault(r["order_id"], (r["chain"], r["tx_hash"], r["wallet"]))
                to = r.get("withdrawal_address") or r["counterparty"]  # sent from an exchange: where it went
                if r["subtype"].split(":")[0] == "gift_sent" and to:
                    cp, gf = norm_address(to), family(r["token"])
                    gift_to[(r["tx_hash"], acct, gf)] = cp
                    gift_to.setdefault((r["tx_hash"], gf), cp)
                if not r["usd_price"] or r["subtype"].startswith("spam"):
                    continue
                fam = family(r["token"])
                timeline[fam].append((int(r["timestamp"]), Decimal(r["usd_price"])))
                symbol.setdefault(fam, fam.upper())
                chain = self.settings.chains.get(r["chain"])
                cand: tuple[int, str] | None = None
                if r["token"].upper() in ex_ids:
                    cand = (0, ex_ids[r["token"].upper()])
                elif chain is not None and r["token_address"] == "native" and chain.native_price_id:
                    cand = (1, chain.native_price_id)
                elif chain is not None and chain.price_chain and r["token_address"] not in ("", "native"):
                    cand = (2, f"{chain.price_chain}:{r['token_address']}")
                if cand and (fam not in ids or cand[0] < ids[fam][0]):
                    ids[fam] = cand
        manual = self.root / "manual.yaml"  # user-confirmed events may name a price feed (e.g. a staked airdrop)
        if manual.exists():
            import yaml

            for e in yaml.safe_load(manual.read_text()) or []:
                fam = family(str(e.get("token", "")))
                if e.get("price_id"):
                    ids[fam] = (-1, str(e["price_id"]))
                    symbol.setdefault(fam, fam.upper())
                if e.get("usd") and e.get("amount"):
                    ts = int(datetime.fromisoformat(str(e["date"])).replace(tzinfo=UTC).timestamp())
                    timeline[fam].append((ts, abs(Decimal(str(e["usd"])) / Decimal(str(e["amount"])))))
        for v in timeline.values():
            v.sort()
        self.last_activity = {a: datetime.fromtimestamp(ts, UTC) for a, ts in last.items()}
        self.timeline = dict(timeline)
        self.price_ids = {f: v[1] for f, v in ids.items()}
        self.symbol = symbol
        self.gift_to = gift_to
        self.orders = orders

    def own_label(self, chain: str, addr: str) -> str:
        """The label of one of the user's listed accounts (a wallet, a Cardano stake key, a gift recipient), else ""."""
        a = addr.split("#")[0]
        k = a.lower() if a.startswith("0x") else a
        return self._labels.get(f"{chain}|{k}") or self._labels.get(k, "") if k else ""

    def label(self, acct: str) -> str:
        return account_label(acct, self._labels, self.orders)

    def gifts_by_recipient(self) -> dict[str, list[Disposal]]:
        """Lots given away (Result.gifts: one per lot, proceeds = FMV at the gift), keyed by the recipient's address
        (norm_address). A gift whose recipient isn't known (e.g. a manual.yaml entry) is keyed ""."""
        out: dict[str, list[Disposal]] = defaultdict(list)
        for d in self.res.gifts:
            out[self.gift_to.get((d.tx, d.acct, d.fam)) or self.gift_to.get((d.tx, d.fam), "")].append(d)
        for ds in out.values():
            ds.sort(key=lambda d: (d.ts, d.fam, d.lot.acq))
        return dict(out)

    def price_at(self, fam: str, ts: int) -> Decimal | None:
        tl = self.timeline.get(fam)
        if not tl:
            return None
        i = bisect.bisect_right(tl, (ts, Decimal("Infinity"))) - 1
        return tl[i][1] if i >= 0 else None

    # -- live prices (DefiLlama, 5 minute cache) ------------------------------------------------------
    def prices(self, fams: list[str]) -> Prices:
        if self._prices and time.time() - self._prices.fetched < 300 and all(
                f in self._prices.usd or f not in self.price_ids for f in fams):
            return self._prices
        ids = {f: self.price_ids[f] for f in fams if f in self.price_ids}
        usd: dict[str, Decimal] = {}
        chg: dict[str, float] = {}
        spark: dict[str, list[float]] = {}
        http = HttpClient(3)
        rev = defaultdict(list)
        for f, i in ids.items():
            rev[i].append(f)
        keys = sorted(rev)
        try:
            for k in range(0, len(keys), 60):
                chunk = ",".join(keys[k:k + 60])
                cur = (http.request_json("GET", f"https://coins.llama.fi/prices/current/{chunk}") or {}).get("coins", {})
                for cid, v in cur.items():
                    for f in rev.get(cid, []):
                        usd[f] = Decimal(str(v["price"]))
                pct = (http.request_json("GET", f"https://coins.llama.fi/percentage/{chunk}",
                                         params={"period": "24h", "lookForward": "false"}) or {}).get("coins", {})
                for cid, v in pct.items():
                    for f in rev.get(cid, []):
                        chg[f] = float(v)
                ch = (http.request_json("GET", f"https://coins.llama.fi/chart/{chunk}",
                                        params={"span": 8, "period": "1d"}) or {}).get("coins", {})
                for cid, v in ch.items():
                    for f in rev.get(cid, []):
                        spark[f] = [float(p["price"]) for p in v.get("prices", [])]
        except Exception:  # offline: fall back to the last price seen in the history
            pass
        for f in fams:
            if f not in usd:
                p = self.price_at(f, int(time.time()))
                if p is not None:
                    usd[f] = p
        self._prices = Prices(usd, chg, spark, time.time())
        return self._prices

    # -- transactions -----------------------------------------------------------------------------
    def transactions(self) -> list[Any]:
        """Every known transaction (classified.csv + manual.yaml), newest first; built on first use per load."""
        from ..costbasis import manual_rows
        from .transactions import build

        with self.lock:
            if self._txs is None:
                with open(self.root / "classified.csv", newline="") as f:
                    rows = list(csv.DictReader(f)) + manual_rows(self.root / "manual.yaml")
                natives = {c.name: c.native_symbol for c in self.settings.chains.values()}
                self._txs = build(rows, self.label, natives, self.res.leg_basis, self.res.unpaired, self.own_label)
            return self._txs

    def unpaired(self) -> dict[str, list[Any]]:
        """Known accounts missing their side of a transfer anywhere in the history (see accounts.unpaired)."""
        from .accounts import read_wallets, unpaired_now

        with self.lock:
            if self._unpaired is None:
                self._unpaired = unpaired_now(self.root, self.settings, read_wallets(self.root, self.settings),
                                              self.profile.closed_accounts)
            return self._unpaired

    def new_unpaired(self, before: set[tuple[str, str, str, str]]) -> list[str]:
        """Transfers in classified.csv but not in `before` (a sync's additions) that are still unpaired after it:
        sends whose coins never reached a known account, receipts with no send. One line each, largest first."""
        out: list[tuple[Decimal, str]] = []
        with self.lock:
            unp = {k: v for k, v in self.res.unpaired.items()}
            with open(self.root / "classified.csv", newline="") as f:
                for n, r in enumerate(csv.DictReader(f)):
                    u = unp.get((n, r["tx_hash"]))
                    if u is None or (r["chain"], r["tx_hash"], r["leg_id"], r["wallet"]) in before:
                        continue
                    sign, q, cost = u
                    try:
                        amt, usd = abs(Decimal(r["amount"])), Decimal(r["usd_value_at_time"] or 0)
                    except ArithmeticError:
                        amt, usd = Decimal(0), Decimal(0)
                    val = abs(usd) * q / amt if amt else cost
                    who = r.get("withdrawal_address") or r["counterparty"] or "an address not in addresses.csv"
                    where = r["wallet_label"] or r["chain"]
                    what = (f"sent {q.normalize():f} {r['token']} from {where} to {who}, which isn't a known account"
                            if sign < 0 else
                            f"received {q.normalize():f} {r['token']} on {where} from {who}, with no matching send "
                            f"in a known account (booked at its value on arrival)")
                    out.append((val, f"{r['date_utc'][:10]}: {what}; ${val:,.2f} ({r['tx_hash'][:24]}…)"))
        return [t for _v, t in sorted(out, key=lambda x: -x[0])]

    def last_synced(self, wallets: list[Any], exchanges: list[str]) -> dict[str, int]:
        """When each account was last fetched (see accounts.last_synced); worked out once per load."""
        from .accounts import last_synced

        with self.lock:
            if self._synced is None:
                self._synced = last_synced(self.root, wallets, exchanges, lambda w: [
                    w.address, *(k.split("|", 1)[1] for k in self.wallet_accounts(w.chain, w.address, w.label))])
            return self._synced

    def reset_unpaired(self) -> None:
        """addresses.csv changed (e.g. a wallet marked inactive): recompute on the next page load."""
        with self.lock:
            self._unpaired = None

    # -- portfolio --------------------------------------------------------------------------------
    def accounts(self) -> list[tuple[str, str]]:
        accts = sorted({a for (a, f), lots in self.res.holdings.items() if lots and "@" not in f} | set(self.cash))
        return [(a, self.label(a)) for a in accts]

    def account_values(self) -> dict[str, dict[str, Any]]:
        """Engine account -> current market value, cost basis and number of assets held."""
        by: dict[str, dict[str, Any]] = defaultdict(lambda: {"mv": D0, "cost": D0, "assets": 0, "unpriced": 0})
        held: dict[tuple[str, str], Decimal] = {}
        for (acct, fam), lots in self.res.holdings.items():
            if "@" in fam or not lots:
                continue
            q = sum((lot.qty for lot in lots), D0)
            if q <= 0:
                continue
            held[(acct, fam)] = q
            by[acct]["cost"] += sum((lot.cost for lot in lots), D0)
        px = self.prices(sorted({f for _, f in held}))
        for (acct, fam), q in held.items():
            v = by[acct]
            v["assets"] += 1
            p = px.usd.get(fam)
            if p is None:
                v["unpriced"] += 1
            else:
                v["mv"] += q * p
        for acct, q in self.cash.items():  # USD cash at face value
            v = by[acct]
            v["assets"] += 1
            v["cost"] += q
            v["mv"] += q
        return dict(by)

    def account_assets(self) -> dict[str, list[dict[str, Any]]]:
        """Engine account -> the assets it holds (symbol, qty, cost, price, value), largest value first."""
        held: dict[str, dict[str, list[Decimal]]] = defaultdict(lambda: defaultdict(lambda: [D0, D0]))
        for (acct, fam), lots in self.res.holdings.items():
            if "@" in fam:
                continue
            for lot in lots:
                x = held[acct][fam]
                x[0] += lot.qty
                x[1] += lot.cost
        px = self.prices(sorted({f for v in held.values() for f in v}))
        out: dict[str, list[dict[str, Any]]] = {}
        for acct, fams in held.items():
            rows: list[dict[str, Any]] = []
            for fam, (q, cost) in fams.items():
                if q <= 0:
                    continue
                p = px.usd.get(fam)
                mv = None if p is None else q * p
                rows.append({"fam": fam, "symbol": self.symbol.get(fam, fam.upper()), "qty": q, "cost": cost,
                             "price": p, "mv": mv, "dust": cost < Decimal("0.01") and (mv is None or mv < Decimal("0.01"))})
            out[acct] = rows
        for acct, q in self.cash.items():  # USD cash at face value
            out.setdefault(acct, []).append({"fam": "usd", "symbol": "USD", "qty": q, "cost": q, "price": Decimal(1),
                                             "mv": q, "dust": q < Decimal("0.01")})
        for rows in out.values():
            rows.sort(key=lambda r: (-(r["mv"] or 0), r["symbol"]))
        return out

    def locked(self) -> dict[str, list[dict[str, Any]]]:
        """Account -> what it has parked outside itself and still there (open DEX orders, stake, vaults, coins on an
        off-list chain): one entry per bucket, under the account that put the most into it. As booked from the
        synced history: an order filled or cancelled since the last sync still shows."""
        held = self.account_assets()
        kinds = {"staked": "Staked", "deposit": "Stake deposit", "vault": "Yield vault",
                 "xp-chain": "Avalanche X/P-chain", "offlist": "Bridged to an unsupported chain"}
        out: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for key, rows in held.items():
            rows = [r for r in rows if not r["dust"]]
            if key in self.deepbook and rows:  # a DeepBook balance manager: its own account, owned by one wallet
                x = self.deepbook[key]
                fetched = datetime.fromtimestamp(x["fetched"], UTC).strftime("%Y-%m-%d %H:%M UTC") if x.get("fetched") else ""
                out[x["owner"]].append({
                    "key": key, "what": "DeepBook account", "ref": x["bm"], "terms": "", "assets": rows, "also": [],
                    "since": "", "deepbook": x, "checked": fetched,
                    "mv": sum((r["mv"] or D0 for r in rows), D0), "cost": sum((r["cost"] for r in rows), D0)})
                continue
            if not key.startswith(PARKED) or not rows:
                continue
            src = self.res.parked_from.get(key, {})
            owner = max(src, key=lambda a: src[a]) if src else ""
            since = self.res.parked_since.get(key)
            if key.startswith("escrow:"):
                ref = key.removeprefix("escrow:")
                protocol, terms = self.orders.get(ref, ("", ""))
                what = f"Open order · {protocol or ref.split(':')[0] or 'DEX'}"
                ref = ref.split(":")[-1]
            else:
                kind, _, rest = key.partition(":")
                what, ref, terms = kinds.get(kind, kind), rest.split(":")[0], ""
            out[owner].append({
                "key": key, "what": what, "ref": ref, "terms": terms, "assets": rows,
                "since": datetime.fromtimestamp(since, UTC).strftime("%Y-%m-%d") if since else "",
                "also": [self.label(a) for a in src if a != owner],
                "mv": sum((r["mv"] or D0 for r in rows), D0), "cost": sum((r["cost"] for r in rows), D0)})
        for v in out.values():
            v.sort(key=lambda x: -x["mv"])
        return dict(out)

    def wallet_accounts(self, chain: str, address: str, label: str) -> list[str]:
        """Engine accounts behind an addresses.csv row (a Cardano addr1 row is booked under its stake key)."""
        keys = {f"{chain}|{address.lower() if address.startswith('0x') else address}"}
        if chain == "Cardano" and label and address.startswith("addr1"):
            keys |= {f"{chain}|{w}" for w in self.wallet_by_label.get((chain, label), set())}
        return sorted(keys)

    def assets(self, account: str = "") -> dict[str, Any]:
        agg: dict[str, list[Decimal]] = defaultdict(lambda: [D0, D0])
        per_acct: dict[str, dict[str, list[Decimal]]] = defaultdict(lambda: defaultdict(lambda: [D0, D0]))
        for (acct, fam), lots in self.res.holdings.items():
            if "@" in fam or (account and acct != account):
                continue
            for lot in lots:
                a = agg[fam]
                a[0] += lot.qty
                a[1] += lot.cost
                b = per_acct[fam][acct]
                b[0] += lot.qty
                b[1] += lot.cost
        fams = [f for f, (q, _) in agg.items() if q > 0]
        px = self.prices(fams)
        rows: list[dict[str, Any]] = []
        cash = {a: q for a, q in self.cash.items() if not account or a == account}
        if cash:  # USD cash on exchanges: $1, cost basis = face value
            total = sum(cash.values(), D0)
            rows.append({"fam": "usd", "symbol": "USD", "qty": total, "cost": total, "cost_per_unit": Decimal(1),
                         "price": Decimal(1), "mv": total, "unrealized": D0, "chg24": None, "spark": [], "cash": True,
                         "holders": [{"account": a, "label": self.label(a), "kind": account_kind(a),
                                      "chain": "", "qty": q, "cost": q, "mv": q, "unrealized": D0,
                                      "share": float(q / total * 100)}
                                     for a, q in sorted(cash.items(), key=lambda kv: -kv[1])],
                         "sources": source_summary([account_kind(a) for a in cash])})
        for f in fams:
            q, cost = agg[f]
            p = px.usd.get(f)
            mv = None if p is None else q * p
            holders: list[dict[str, Any]] = []
            for acct, (aq, ac) in sorted(per_acct[f].items(), key=lambda kv: -kv[1][0]):
                if aq <= 0:
                    continue
                amv = None if p is None else aq * p
                src = self.res.parked_from.get(acct, {}) if acct.startswith(PARKED) else {}
                funded = [(a, self.label(a)) for a in sorted(src, key=lambda a: -src[a])]
                holders.append({"account": acct, "label": self.label(acct), "kind": account_kind(acct),
                                "funded": funded,
                                "chain": acct.split("|", 1)[0] if "|" in acct else "", "qty": aq, "cost": ac,
                                "mv": amv, "unrealized": None if amv is None else amv - ac,
                                "share": float(aq / q * 100) if q else 0.0})
            rows.append({"fam": f, "symbol": self.symbol.get(f, f.upper()), "qty": q, "cost": cost,
                         "cost_per_unit": cost / q if q else D0, "price": p, "mv": mv,
                         "unrealized": None if mv is None else mv - cost, "chg24": px.change24.get(f),
                         "spark": px.spark.get(f, []), "holders": holders,
                         "sources": source_summary([h["kind"] for h in holders])})
        total_mv = sum((r["mv"] for r in rows if r["mv"] is not None), D0)
        for r in rows:
            r["alloc"] = float(r["mv"] / total_mv * 100) if r["mv"] and total_mv else 0.0
        rows.sort(key=lambda r: -(r["mv"] or 0))
        return {"rows": rows, "mv": total_mv, "cost": sum((r["cost"] for r in rows), D0),
                "priced_at": datetime.fromtimestamp(px.fetched, UTC)}

    # -- value over a chosen range (Portfolio chart zoom) ------------------------------------------
    def value_series(self, start: int, end: int, points: int = 90) -> list[dict[str, Any]]:
        """Market value and cost basis at `points` evenly spaced times in [start, end] (unix seconds), plus "now" when
        end is in the future. Holdings: the engine's end-of-day snapshots. Prices: DefiLlama's history at those
        times, else the last price seen in the user's own transactions; "now" uses live prices."""
        now = int(time.time())
        first = min(self.res.daily) if self.res.daily else ""
        if first:
            start = max(start, int(datetime.fromisoformat(first).replace(tzinfo=UTC).timestamp()))
        end = min(end, now)
        if end <= start:
            return []
        unit = 3600 if end - start <= DAILY_FROM else 86400  # whole hours (a week or less) or days
        step = max(1, -(-(end - start) // ((max(2, points) - 1) * unit))) * unit
        times = list(range(start, end + 1, step))
        days = sorted(self.res.daily)
        held = []
        for t in times:
            i = bisect.bisect_right(days, datetime.fromtimestamp(t, UTC).strftime("%Y-%m-%d")) - 1
            held.append(self.res.daily[days[i]] if i >= 0 else {})
        # price history only for what is worth asking for: over $1 and 0.1% of the total at some point (own prices)
        peak: dict[str, Decimal] = defaultdict(Decimal)
        top = D0
        for t, h in zip(times, held):
            tot = D0
            for f, (q, _c) in h.items():
                p0 = self.price_at(f, t) if q > 0 and f not in FIAT else None
                if p0 is not None:
                    peak[f] = max(peak[f], q * p0)
                    tot += q * p0
            top = max(top, tot)
        fams = sorted(f for f, v in peak.items() if v > 1 and v >= top / 1000)
        need: dict[str, int] = {}  # coin -> first time it is needed
        for t, h in zip(times, held):
            for f in fams:
                if f in self.price_ids and h.get(f, (D0, D0))[0] > 0:
                    need.setdefault(self.price_ids[f], t)
        # stored in data/price_history.sqlite: daily for good, hourly for the last week or so
        if unit == 86400:
            stored = self.price_history.daily(need, now - 86400)
        elif start >= now - HOURLY_DAYS * 86400 + 3600:
            stored = self.price_history.hourly(need, now)
        else:  # a short range further back (the chart moved back in time): hourly, fetched for this view only
            stored = self.price_history.hourly_past(need, end)
        hist = {f: stored.get(self.price_ids[f], []) for f in fams if f in self.price_ids}
        out = []
        for t, h in zip(times, held):
            mv = cost = D0
            for f, (q, c) in h.items():
                if f in FIAT:
                    continue
                cost += c
                tl = hist.get(f)
                p = None
                if tl:
                    j = bisect.bisect_right(tl, (t + min(step, 86400) // 2, float("inf"))) - 1
                    p = Decimal(str(tl[j][1])) if j >= 0 else None
                if p is None:
                    p = self.price_at(f, t)
                if p is not None:
                    mv += q * p
            out.append({"t": t, "mv": float(mv), "cost": float(cost)})
        if end >= now - 60 and self.res.daily:  # today, at live prices
            cur = self.res.daily[days[-1]]
            live = self.prices([f for f, (q, _c) in cur.items() if q > 0 and f not in FIAT])
            mv = sum((q * live.usd[f] for f, (q, _c) in cur.items() if f in live.usd and f not in FIAT), D0)
            cost = sum((c for f, (_q, c) in cur.items() if f not in FIAT), D0)
            out.append({"t": now, "mv": float(mv), "cost": float(cost)})
        return out

    # -- income ------------------------------------------------------------------------------------
    def income_stats(self, account: str = "", today: datetime | None = None) -> dict[str, Any]:
        """What is taxable, by calendar month: realized gains (Form 8949 lines, as on the Tax page: net of losses,
        futures P&L included), crypto income (USD at receipt) and, for all accounts, dividends and interest from
        imported 1099-DIV / 1099-INT (taxdocs: a year's total spread evenly over its months). avg/total/months: the
        last 12 complete months; "all": every complete month since the first with any, as [month, gains, income,
        dividends + interest] (the page averages over the period picked). account: one engine account, or all."""
        today = today or datetime.now(UTC)
        gains: dict[str, Decimal] = defaultdict(Decimal)
        income: dict[str, Decimal] = defaultdict(Decimal)
        for y in self.years():
            ty = self.tax_year(y)
            for ln in ty.lines:
                if not account or ln.account == account:
                    gains[datetime.fromtimestamp(ln.sold_ts, UTC).strftime("%Y-%m")] += ln.gain
            for x in ty.income_rows:
                if not account or x.acct == account:
                    income[datetime.fromtimestamp(x.ts, UTC).strftime("%Y-%m")] += x.usd
        other: dict[str, Decimal] = defaultdict(Decimal)
        if not account:
            for doc in taxdocs.load(self.root):
                for mm in range(1, 13):
                    other[f"{doc.year:04d}-{mm:02d}"] += doc.taxable / 12
        y, m = today.year, today.month
        cur = y * 12 + m - 1

        def label(k: int) -> str:
            return f"{k // 12:04d}-{k % 12 + 1:02d}"

        start = min((int(k[:4]) * 12 + int(k[5:]) - 1 for k in (*gains, *income) if k < label(cur)), default=cur)
        every = [[label(k), float(gains.get(label(k), D0)), float(income.get(label(k), D0)),
                  float(other.get(label(k), D0))] for k in range(start, cur)]
        months = [label(k) for k in range(cur - 12, cur)]
        rows: list[dict[str, Any]] = [{"month": mo, "gains": gains.get(mo, D0), "income": income.get(mo, D0),
                                       "other": other.get(mo, D0),
                                       "usd": gains.get(mo, D0) + income.get(mo, D0) + other.get(mo, D0)}
                                      for mo in months]
        g12 = sum((gains.get(mo, D0) for mo in months), D0)
        i12 = sum((income.get(mo, D0) for mo in months), D0)
        o12 = sum((other.get(mo, D0) for mo in months), D0)
        now = today.strftime("%Y-%m")
        return {"avg": (g12 + i12 + o12) / 12, "total": g12 + i12 + o12, "gains": g12, "income": i12, "other": o12,
                "months": rows, "first": months[0], "last": months[-1], "all": every, "has_other": bool(other),
                "this_month": gains.get(now, D0) + income.get(now, D0), "this_month_label": now}

    # -- tax years --------------------------------------------------------------------------------
    def years(self) -> list[int]:
        ys = {datetime.fromtimestamp(d.ts, UTC).year for d in self.res.disposals}
        ys |= {datetime.fromtimestamp(x.ts, UTC).year for x in self.res.income}
        return sorted(ys, reverse=True)

    def set_proceeds(self, choice: str) -> None:
        with self.lock:
            self.proceeds_choice = self.profile.proceeds = choice
            self._years = {}

    def tax_year(self, year: int) -> TaxYear:
        if year not in self._years:
            self._years[year] = build_year(self.res, year, self.profile, self.root / "classified.csv")
        return self._years[year]

    def year_summary(self, year: int) -> dict[str, Any]:
        ty = self.tax_year(year)
        st = sum((ln.gain for ln in ty.lines if ln.term == "short"), D0)
        lt = sum((ln.gain for ln in ty.lines if ln.term == "long"), D0)
        cats = {c: D0 for c in CATEGORIES}
        for typ, usd in ty.income.items():
            cats[INCOME_CATEGORY.get(typ, "Other")] += usd
        gifts_in = sum((x.usd or D0 for x in self.res.flags if x.what.startswith("gift received")
                        and datetime.fromtimestamp(x.ts, UTC).year == year), D0)
        gifts_out = sum((d.proceeds for d in self.res.gifts if datetime.fromtimestamp(d.ts, UTC).year == year), D0)
        # cumulative realized gains through the year (daily), for the chart
        daily: dict[str, Decimal] = defaultdict(Decimal)
        for ln in ty.lines:
            daily[datetime.fromtimestamp(ln.sold_ts, UTC).strftime("%Y-%m-%d")] += ln.gain
        run = D0
        series = []
        for day in sorted(daily):
            run += daily[day]
            series.append({"t": day, "v": float(run)})
        flags = sorted((r for r in map(self._flag_row, self.res.flags) if r["date"].startswith(f"{year}-")),
                       key=lambda r: r["date"])
        return {"year": year, "st": st, "lt": lt, "total": st + lt, "income": ty.income_total, "cats": cats,
                "gifts_in": gifts_in, "gifts_out": gifts_out, "series": series, "lines": len(ty.lines),
                "sched_d": ty.sched_d, "carry_in": ty.carry_in, "carry_out": carryover_out(
                    ty.sched_d["7"], ty.sched_d["15"], self.profile.loss_limit),
                "deducted": -ty.sched_d.get("21", D0), "flags": flags, "notes": year_notes(ty),
                "boxes": ty.box_totals(), "eoy_cost": sum((lot.cost for lots in ty.positions.values() for lot in lots), D0)}

    def _flag_row(self, f: Flag) -> dict[str, Any]:
        """One basis_flags.csv item for the tax page: a carried-out-of-the-books lot ("transit") is dated and
        placed by the tx it left by (its ref is "<account> <subtype> <date> <tx>"); the tx links to the Transactions page."""
        parts = f.tx.split()
        date = datetime.fromtimestamp(f.ts, UTC).strftime("%Y-%m-%d")  # a transit flag's ts is the lot's acquisition
        acct = f.acct
        if f.acct == "transit" and len(parts) == 4:
            acct, date = parts[0], parts[2]
        tx = "" if f.tx.startswith("closed:") or not parts else parts[-1]
        return {"date": date, "account": self.label(acct),
                "asset": f.fam, "qty": f.qty, "usd": f.usd, "issue": f.what, "tx": tx}

    def export(self, year: int, key: str) -> tuple[str, bytes]:
        e = next(x for x in EXPORTS if x.key == key)
        return e.filename.format(year=year), e.make(self.tax_year(year))
