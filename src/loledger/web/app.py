"""Local web app: portfolio, accounts (add / re-sync wallets), per-year tax report with exports and Form 1099-DA
import.

Run with `loledger serve` (binds to 127.0.0.1 only). Everything is computed locally from classified.csv
and manual.yaml; the only outbound calls are DefiLlama price lookups and, once per form, the blank IRS PDFs.
"""

from __future__ import annotations

import re
import time
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlencode

from markupsafe import Markup, escape
from flask import Flask, Response, abort, jsonify, redirect, render_template, request, send_from_directory, url_for

from .. import form1099da, taxdocs, taxestimate
from ..config import GIFT_LABEL, display_address, norm_address
from ..taxforms import EXPORTS, box_summary
from . import accounts as acc
from . import nfts as nft
from . import spend
from . import transactions as txn
from ..costbasis import PARKED
from .data import CATEGORIES, AppData, account_label, account_ref

TAX_YEAR_COOKIE = "tax_year"  # last tax report viewed: the "Tax reports" menu opens it


def money(v: Any, signed: bool = False, cents: bool = True) -> str:
    if v is None:
        return "—"
    d = Decimal(str(v))
    s = f"{abs(d):,.2f}" if cents else f"{abs(d):,.0f}"
    if d < 0:
        return f"-${s}"
    return f"+${s}" if signed and d > 0 else f"${s}"


def qty(v: Any) -> str:
    d = Decimal(str(v))
    if d == 0:
        return "0"
    if abs(d) >= 1000:
        return f"{d:,.2f}"
    if abs(d) >= 1:
        return f"{d:,.4f}".rstrip("0").rstrip(".")
    return f"{d:.8f}".rstrip("0").rstrip(".")


def price(v: Any) -> str:
    if v is None:
        return "—"
    d = Decimal(str(v))
    if d >= 1:
        return f"${d:,.2f}"
    if d >= Decimal("0.01"):
        return f"${d:,.4f}"
    return f"${d:.8f}".rstrip("0")


SHORT_ID = re.compile(r"[\w#]+…[\w#]*")


def ago(ts: Any, now: float | None = None) -> str:
    """'just now', '5 min ago', '3 h ago', '4 days ago', else the date."""
    t = int(ts)
    d = (time.time() if now is None else now) - t
    if d < 90:
        return "just now"
    if d < 90 * 60:
        return f"{round(d / 60)} min ago"
    if d < 36 * 3600:
        return f"{round(d / 3600)} h ago"
    if d < 14 * 86400:
        return f"{round(d / 86400)} days ago"
    return datetime.fromtimestamp(t, UTC).strftime("%b %d, %Y")


def xid(full: Any, head: int = 10, tail: int = 6, cls: str = "") -> Markup:
    """A long id (address, tx, order) shown shortened; a click shows it in full (base.html)."""
    full = str(full or "")
    if len(full) <= head + tail + 1:
        return Markup(f'<code class="{escape(cls)}">{escape(full)}</code>')
    short = full[:head] + "…" + (full[-tail:] if tail else "")
    return Markup(f'<code class="xid {escape(cls)}" data-full="{escape(full)}" title="{escape(full)} (click to show it all)">'
                  f"{escape(short)}</code>")


def xbtn(label: str, acct: str) -> Markup:
    """A ⤢ button after an account label that shortens an id: it shows the label with the full id (base.html)."""
    ref = account_ref(acct)
    if "…" not in label or not ref or not SHORT_ID.search(label):
        return Markup("")
    full = SHORT_ID.sub(lambda _: ref, label, count=1)
    return Markup(f'<button type="button" class="xid-btn" data-full="{escape(full)}" title="{escape(ref)}">⤢</button>')


def create_app(root: Path, pre: str = "hifo", post: str = "hifo") -> Flask:
    app = Flask(__name__, template_folder="templates", static_folder="static")
    app.config["MAX_CONTENT_LENGTH"] = 32 * 1024 * 1024
    data = AppData(root, pre, post)
    syncer = acc.Syncer(root, data.refresh, data.settings, lambda: data.profile.closed_accounts, data.new_unpaired)
    app.jinja_env.filters.update(money=money, qty=qty, price=price, addr=display_address, xid=xid, xbtn=xbtn,
                                 datefmt=lambda ts: datetime.fromtimestamp(int(ts), UTC).strftime("%Y-%m-%d"),
                                 datetime=lambda ts: datetime.fromtimestamp(int(ts), UTC).strftime("%Y-%m-%d %H:%M"),
                                 ago=ago)
    logos = {f.stem for f in (Path(__file__).parent / "static" / "chains").glob("*.webp")}

    def chain_logo(chain: str) -> str:
        """URL of the chain's logo (static/chains/<name>.webp, from DefiLlama's icon set), or "" for none."""
        name = chain.lower()
        return url_for("static", filename=f"chains/{name}.webp") if name in logos else ""

    app.jinja_env.globals["chain_logo"] = chain_logo

    @app.context_processor
    def common() -> dict[str, Any]:
        return {"years": data.years(), "loaded": data.loaded, "methods": (data.pre, data.post),
                "syncing": syncer.busy}

    def exchanges() -> list[str]:
        """Exchange accounts with activity (not listed in addresses.csv)."""
        return sorted({a for a, _ in data.accounts() if "|" not in a and not a.startswith(PARKED)})

    @app.get("/")
    def index() -> Any:
        return redirect(url_for("portfolio"))

    @app.get("/portfolio")
    def portfolio() -> str:
        account = request.args.get("account", "")
        a = data.assets(account)
        tax = []
        for y in data.years():
            s = data.year_summary(y)
            tax.append({"year": y, "gains": s["total"], "income": s["income"], "carry_in": sum(s["carry_in"]),
                        "deducted": s["deducted"], "carry_out": sum(s["carry_out"])})
        held, n_spam = nft.held(root / "classified.csv", data.settings, account)
        taxdocs.scan_folder(root)  # 1099-DIV / INT PDFs dropped into exports/tax_docs/
        return render_template("portfolio.html", a=a, account=account, accounts=data.accounts(), tax=tax,
                               show_all=request.args.get("all") == "1", nfts=held, nft_spam=n_spam,
                               income=data.income_stats(account))

    RANGES = {"1d": 86400, "1w": 7 * 86400, "1m": 30 * 86400, "6m": 182 * 86400, "1y": 365 * 86400}

    @app.get("/portfolio/history")
    def portfolio_history() -> Response:
        """Market value and cost basis over a range: ?range=1d|1w|1m|6m|1y|all, ?start=&end= (unix seconds), or
        ?from=YYYY-MM-DD&to=YYYY-MM-DD."""
        now = int(time.time())
        rng = request.args.get("range", "all")
        try:
            if request.args.get("start"):
                start, end = int(request.args["start"]), int(request.args.get("end") or now + 1)
            elif request.args.get("from"):
                start = int(datetime.fromisoformat(request.args["from"]).replace(tzinfo=UTC).timestamp())
                to = request.args.get("to") or ""
                end = int(datetime.fromisoformat(to).replace(tzinfo=UTC).timestamp()) + 86399 if to else now + 1
            else:
                start, end = (now - RANGES[rng] if rng in RANGES else 0), now + 1
        except ValueError:
            abort(400, "dates must be YYYY-MM-DD (start/end: unix seconds)")
        if end <= start:
            abort(400, "the range ends before it starts")
        return jsonify(data.value_series(start, end))

    def _nft(key: str) -> nft.Nft:
        if not nft.safe_key(key):
            abort(404)
        found = next((n for n in nft.held(root / "classified.csv", data.settings)[0] if n.key == key), None)
        if found is None:
            abort(404, "not an NFT you hold")
        return found

    @app.get("/nfts/<key>/meta")
    def nft_meta(key: str) -> Response:
        """The NFT's name, description and image (fetched once, then from data/nft_cache/)."""
        if request.args.get("retry"):
            nft.forget(root, key)
        m = nft.metadata(root, data.settings, _nft(key))
        return jsonify({**m, "image": url_for("nft_image", key=key) if m.get("image") else "",
                        "external": nft.live_link(str(m.get("external") or ""))})

    @app.get("/nfts/<key>/image")
    def nft_image(key: str) -> Response:
        """The cached image, served as an untrusted file (no scripts, even in an SVG)."""
        m = nft.metadata(root, data.settings, _nft(key))
        if not m.get("image"):
            abort(404)
        resp = send_from_directory((root / nft.CACHE).resolve(), m["image"], max_age=86400)
        resp.headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        return resp

    # -- accounts ----------------------------------------------------------------------------------
    @app.get("/accounts")
    def accounts(error: str = "", form: dict[str, str] | None = None) -> str:
        values = data.account_values()
        held = data.account_assets()
        locked = data.locked()  # open orders, stake, vaults: under the account that funded them
        wallets = acc.read_wallets(root, data.settings)
        nft_count: dict[str, int] = {}  # engine account -> NFTs held (spam left out)
        for held_nft in nft.held(root / "classified.csv", data.settings)[0]:
            for k, _ in held_nft.wallets:
                nft_count[k] = nft_count.get(k, 0) + 1
        groups: dict[str, list[dict[str, Any]]] = {}
        seen: set[str] = set()
        for w in sorted((w for w in wallets if not w.gift), key=lambda w: (w.label.lower(), w.address)):
            keys = [k for k in data.wallet_accounts(w.chain, w.address, w.label) if k in values]
            dup = bool(keys) and all(k in seen for k in keys)  # e.g. two addr1 rows of one Cardano wallet
            seen.update(keys)
            v = {"mv": sum((values[k]["mv"] for k in keys), Decimal(0)),
                 "cost": sum((values[k]["cost"] for k in keys), Decimal(0)),
                 "assets": sum(values[k]["assets"] for k in keys)} if not dup and (keys or (w.supported and not w.gift)) \
                else None  # synced but empty -> $0; gift recipients and unsupported chains -> "—"
            assets = [] if dup else sorted((a for k in keys for a in held.get(k, [])),
                                           key=lambda a: (-(a["mv"] or 0), a["symbol"]))
            groups.setdefault(w.chain, []).append({"w": w, "v": v, "dup": dup, "account": keys[0] if keys else "",
                                                   "assets": assets,
                                                   "nfts": 0 if dup else sum(nft_count.get(k, 0) for k in
                                                                             data.wallet_accounts(w.chain, w.address,
                                                                                                  w.label))})
        subs = acc.sub_accounts(root, data.settings, wallets)  # Solana stake accounts, under their wallet
        by_addr = {w.address: w for w in wallets}
        for rs in groups.values():
            for r in rs:
                r["subs"] = []
                for sa in subs.get(r["w"].key, []) if not r["dup"] else []:
                    others = [by_addr[p] for p in sa.parents if p != r["w"].address and p in by_addr]
                    sv = values.get(sa.key)
                    r["subs"].append({
                        "s": sa, "v": sv, "counted": sa.parents[0] == r["w"].address,  # shared: counted once
                        "also": others, "assets": sorted(held.get(sa.key, []), key=lambda a: (-(a["mv"] or 0), a["symbol"])),
                        # still synced while the account itself or any of its wallets is active
                        "skipped": sa.paused or not any(not by_addr[p].inactive for p in sa.parents if p in by_addr)})
                r["sub_mv"] = sum((x["v"]["mv"] for x in r["subs"] if x["v"] and x["counted"]), Decimal(0))
                r["locked"] = [] if r["dup"] else [x for k in data.wallet_accounts(r["w"].chain, r["w"].address,
                                                                                   r["w"].label) for x in locked.get(k, [])]
                r["sub_mv"] += sum((x["mv"] for x in r["locked"]), Decimal(0))
                r["locked_mv"] = sum((x["mv"] for x in r["locked"]), Decimal(0))
                r["sub_open"] = [x for x in r["subs"] if x["s"].known and not x["s"].closed]
        for rs in groups.values():  # largest balance first; gift / unsupported / duplicate rows ("—") last
            rs.sort(key=lambda r: (r["v"] is None, r["w"].gift, -((r["v"]["mv"] if r["v"] else 0) + r["sub_mv"]),
                                   r["w"].label.lower(), r["w"].address))
            for r in rs:  # shown as $0 (value rounds to whole dollars): folded under one "zero-balance" row
                r["zero"] = r["v"] is not None and r["v"]["mv"] + r["sub_mv"] < Decimal("0.5")
                r["hidden"] = r["zero"] or (r["w"].inactive and r["v"] is not None)  # inactive: skipped by syncs
        api_live = set(acc.api_exchanges(data.settings))

        def ex_source(name: str) -> str:
            c = data.settings.chains.get(name)
            if c is not None and c.export and name in api_live:
                return f"API (keys in .env) + export files in {c.export}"
            if c is not None and c.export:
                return f"export files in {c.export}"
            return "API (keys in .env)" if c is not None else ""

        closed = data.profile.closed_accounts
        ex: list[dict[str, Any]] = sorted(({"name": e, "v": values.get(e), "assets": held.get(e, []),
                                            "locked": locked.get(e, []),
                                            "source": ex_source(e), "last": data.last_activity.get(e),
                                            "closed": str((closed[e].get("date") if isinstance(closed[e], dict)
                                                           else closed[e]) if e in closed else "")}
                                           for e in exchanges()),
                                          key=lambda e: (-(e["v"]["mv"] if e["v"] else 0), e["name"]))  # largest first
        chain_mv = {c: sum((r["v"]["mv"] + r["sub_mv"] for r in rs if r["v"]), Decimal(0)) for c, rs in groups.items()}
        order = sorted(groups, key=lambda c: (-chain_mv[c], c))
        names: dict[str, str] = {}  # an address listed on several chains: all its rows
        for w in wallets:
            n = f"{w.label} ({w.chain})" if w.label else f"{w.chain} {display_address(w.address)}"
            names[w.address] = f"{names[w.address]} · {n}" if w.address in names else n
        unpaired = [(names.get(k, k), v) for k, v in data.unpaired().items()]
        gifts = gift_recipients(wallets)
        synced = data.last_synced(wallets, [e["name"] for e in ex])
        return render_template("accounts.html", groups=[(c, groups[c], chain_mv[c]) for c in order], exchanges=ex,
                               synced=synced,
                               unpaired=unpaired, gifts=gifts, can_sync=any(g.sync for _, gaps in unpaired for g in gaps),
                               chains=acc.chain_choices(data.settings), job=syncer.job, error=error,
                               alerts=[{**a, "unpaired": a["text"].startswith("Unpaired:")} for a in acc.load_alerts(root)],
                               form=form or {}, n_wallets=len(wallets), total=sum(chain_mv.values(), Decimal(0))
                               + sum((e["v"]["mv"] for e in ex if e["v"]), Decimal(0)))

    @app.get("/deepbook/withdraw")
    def deepbook_withdraw() -> str:
        """Withdraw what a DeepBook balance manager holds to its owner wallet: built and simulated in the browser,
        signed in the user's own Sui wallet (static/js/deepbook_withdraw.js). Nothing here holds a key."""
        from ..adapters.sui.deepbook import PACKAGE, SUI

        x = data.deepbook.get(f"Sui|{request.args.get('bm', '')}")
        if x is None:
            abort(404)
        owner = x["owner"].split("|", 1)[1]
        coins = {i["coin"]: [i["symbol"], i["decimals"]] for i in x["settled"] + x["idle"]}
        coins.setdefault(SUI, ["SUI", 9])
        cfg = {"bm": x["bm"], "owner": owner, "package": PACKAGE, "coins": coins,
               "settled": [{k: str(v) for k, v in i.items()} for i in x["settled"]],
               "idle": [{k: str(v) for k, v in i.items()} for i in x["idle"]]}
        return render_template("deepbook_withdraw.html", x=x, cfg=cfg, owner=owner, label=data.label(x["owner"]),
                               checked=datetime.fromtimestamp(x["fetched"], UTC).strftime("%Y-%m-%d %H:%M UTC")
                               if x.get("fetched") else "")

    @app.get("/gelato/cancel")
    def gelato_cancel() -> str:
        """Cancel an open Gelato limit order and get its coins back: checked and estimated in the browser through the
        user's own wallet, which sends it (static/js/gelato_cancel.js). Nothing here holds a key."""
        from .reclaim import gelato_order

        oid = request.args.get("order", "")
        placed = data.order_tx.get(oid) if oid.startswith("gelato:") else None
        chain = data.settings.chains.get(placed[0]) if placed else None
        if placed is None or chain is None or chain.chain_id is None:
            abort(404)
        o = gelato_order(root / "data" / "txclass.sqlite", chain.chain_id, placed[1], oid.removeprefix("gelato:"))
        if o is None:
            return render_template("message.html", title="Order details not found", message=(
                "The transaction that placed this order isn't in the local store, so its cancel can't be built. "
                "Re-sync the wallet that placed it on the Accounts page, then try again."))
        acct = f"{placed[0]}|{o.owner}"
        cfg = {"chainId": hex(chain.chain_id), "chain": chain.name, "owner": display_address(o.owner),
               "router": o.router, "token": o.input_token, "amount": str(o.amount), "calls": o.calls(),
               "explorer": chain.explorer_web, "native": chain.native_symbol}
        return render_template("gelato_cancel.html", cfg=cfg, o=o, oid=oid, chain=chain.name, label=data.label(acct),
                               terms=data.orders.get(oid, ("", ""))[1], placed=placed[1])

    def gift_recipients(wallets: list[acc.Wallet]) -> list[dict[str, Any]]:
        """The Gift rows of addresses.csv (plus any other address a gift_sent leg went to), each with the lots given
        to it: FMV at the gift, and the basis and acquisition date the recipient carries over."""
        by_cp = data.gifts_by_recipient()
        out: list[dict[str, Any]] = []
        listed: set[str] = set()

        def entry(label: str, chain: str, address: str, ds: list[Any]) -> dict[str, Any]:
            lots = [{"ts": datetime.fromtimestamp(d.ts, UTC), "from": data.label(d.acct),
                     "symbol": data.symbol.get(d.fam, d.fam.upper()), "qty": d.lot.qty, "fmv": d.proceeds,
                     "basis": d.lot.cost, "acq": datetime.fromtimestamp(d.lot.acq, UTC), "tx": d.tx} for d in ds]
            sends: dict[tuple[str, str], list[dict[str, Any]]] = {}  # one gift = one asset sent in one tx
            for x in lots:
                sends.setdefault((x["tx"], x["symbol"]), []).append(x)
            gifts = [{**ls[0], "lots": sorted(ls, key=lambda x: x["acq"]),
                      "qty": sum((x["qty"] for x in ls), Decimal(0)), "fmv": sum((x["fmv"] for x in ls), Decimal(0)),
                      "basis": sum((x["basis"] for x in ls), Decimal(0)),
                      "first": min(x["acq"] for x in ls), "last": max(x["acq"] for x in ls)} for ls in sends.values()]
            gifts.sort(key=lambda x: (x["ts"], x["symbol"]))
            return {"label": label, "chain": chain, "address": address, "gifts": gifts,
                    "fmv": sum((x["fmv"] for x in lots), Decimal(0)), "basis": sum((x["basis"] for x in lots), Decimal(0)),
                    "years": sorted({x["ts"].year for x in lots}, reverse=True)}

        for w in wallets:
            if w.gift:
                key = norm_address(w.address)
                out.append(entry(w.label, w.chain, w.address, [] if key in listed else by_cp.get(key, [])))
                listed.add(key)
        for cp, ds in by_cp.items():  # gift_sent legs to an address not listed as a Gift (e.g. an overrides.yaml rule)
            if cp not in listed:
                out.append(entry("(not in addresses.csv)" if cp else "(recipient unknown)", "", cp, ds))
        # one entity per person: the label without the word "Gift" ("Aydin Gift" on Solana, Ethereum and Bitcoin)
        people: dict[str, dict[str, Any]] = {}
        for g in out:
            name = re.sub(r"\s+", " ", re.sub(r"^[\s\-–—:·,(]+|[\s\-–—:·,)]+$", "",
                                              GIFT_LABEL.sub(" ", g["label"]).replace("()", ""))).strip() or g["label"]
            key = name.lower() if g["chain"] else f"\0{g['address']}"  # unlisted addresses stay on their own
            p = people.setdefault(key, {"name": name, "addresses": [], "fmv": Decimal(0), "basis": Decimal(0),
                                        "n": 0, "years": set()})
            p["addresses"].append(g)
            p["fmv"] += g["fmv"]
            p["basis"] += g["basis"]
            p["n"] += len(g["gifts"])
            p["years"] |= set(g["years"])
        res = list(people.values())
        for p in res:
            chains: dict[str, dict[str, Any]] = {}  # the person's addresses, sub-grouped by chain
            for g in p["addresses"]:
                c = chains.setdefault(g["chain"] or "—", {"chain": g["chain"] or "—", "addresses": [], "fmv": Decimal(0),
                                                           "basis": Decimal(0), "n": 0, "years": set()})
                c["addresses"].append(g)
                c["fmv"] += g["fmv"]
                c["basis"] += g["basis"]
                c["n"] += len(g["gifts"])
                c["years"] |= set(g["years"])
            for c in chains.values():
                c["addresses"].sort(key=lambda g: (-g["fmv"], g["address"]))
                c["years"] = sorted(c["years"], reverse=True)
            p["chains"] = sorted(chains.values(), key=lambda c: (-c["fmv"], c["chain"]))
            p["years"] = sorted(p["years"], reverse=True)
        res.sort(key=lambda p: (-p["fmv"], p["name"].lower()))
        return res

    @app.get("/accounts/gifts.pdf")
    def gift_report() -> Any:
        """A PDF of the gifts sent to one person (giftreport.build), to share with them."""
        from .giftreport import build

        name = request.args.get("name", "")
        person = next((p for p in gift_recipients(acc.read_wallets(root, data.settings)) if p["name"] == name and p["n"]),
                      None)
        if person is None:
            abort(404)
        onchain = {t.tx: lg.onchain for t in data.transactions() for lg in t.legs if lg.onchain}  # exchange sends
        body = build(person, request.args.get("basis") == "1", datetime.now(UTC), onchain)
        fname = re.sub(r"[^\w\-]+", "_", f"gifts_to_{name}").strip("_") + ".pdf"
        return Response(body, mimetype="application/pdf", headers={"Content-Disposition": f'attachment; filename="{fname}"'})

    @app.post("/accounts/add")
    def account_add() -> Any:
        f = {k: request.form.get(k, "").strip() for k in ("chain", "chain_other", "address", "label")}
        chain = f["chain_other"] if f["chain"] == "__other" else f["chain"]
        try:
            chain, address = acc.validate(data.settings, chain, f["address"], acc.read_wallets(root, data.settings),
                                         f["label"])
        except ValueError as e:
            return accounts(error=str(e), form=f), 400
        acc.append_wallet(root, chain, address, f["label"])
        if request.form.get("sync") and not syncer.busy:
            w = next(x for x in acc.read_wallets(root, data.settings) if x.chain == chain and x.address == address)
            if w.supported and not w.gift:
                syncer.sync_one(w)
        return redirect(url_for("accounts"))

    @app.post("/accounts/sync")
    def account_sync() -> Any:
        try:
            if request.form.get("all"):
                syncer.sync_all()
            elif request.form.get("unpaired"):
                names = [k for k, gaps in data.unpaired().items() if any(g.sync for g in gaps)]
                if not names:
                    abort(400, "no transfers are missing their other side")
                syncer.sync_accounts(names, f"Sync {len(names)} account(s) missing a side of a transfer")
            elif request.form.get("exchange"):
                if request.form["exchange"] not in exchanges():
                    abort(400, "unknown exchange")
                if request.form["exchange"] in data.profile.closed_accounts:
                    abort(400, "this account is closed (tax_profile.yaml closed_accounts)")
                syncer.sync_exchange(request.form["exchange"])
            else:
                chain, address = request.form.get("chain", ""), request.form.get("address", "")
                w = next((x for x in acc.read_wallets(root, data.settings)
                          if x.chain == chain and x.address == address), None)
                if w is None or not w.supported or w.gift:
                    abort(400, "this wallet can't be synced")
                syncer.sync_one(w)
        except RuntimeError as e:
            return accounts(error=str(e)), 409
        return redirect(url_for("accounts"))

    @app.post("/accounts/status")
    def account_status() -> Any:
        """Mark a wallet inactive (Sync all and follow-up syncs skip it; its stored history stays) or active again."""
        chain, address = request.form.get("chain", ""), request.form.get("address", "")
        wallets = acc.read_wallets(root, data.settings)
        if syncer.busy:
            return accounts(error="Wait for the running sync to finish before changing a wallet."), 409
        try:
            if request.form.get("sub"):  # a stake account under a wallet: paused in sync.yaml
                acc.set_sub_paused(root, data.settings, wallets, address, request.form.get("inactive") == "1")
                return redirect(url_for("accounts"))
            w = next((x for x in wallets if x.chain == chain and x.address == address), None)
            if w is None or w.gift:
                abort(400, "unknown wallet")
            acc.set_inactive(root, data.settings, w, request.form.get("inactive") == "1")
        except ValueError as e:
            return accounts(error=str(e)), 400
        data.reset_unpaired()
        return redirect(url_for("accounts"))

    @app.post("/accounts/alerts/dismiss")
    def alerts_dismiss() -> Any:
        """Dismiss one sync warning (id) or all of them."""
        acc.dismiss_alerts(root, None if request.form.get("all") else [request.form.get("id", "")])
        return redirect(url_for("accounts"))

    @app.get("/accounts/sync/status")
    def sync_status() -> Response:
        return jsonify(syncer.job.status(request.args.get("since", 0, type=int)) if syncer.job else None)

    @app.get("/accounts/sync/log")
    def sync_log() -> Response:
        """The whole log of the current (or, after a restart, the last) sync, as plain text."""
        if syncer.job:
            text = f"{syncer.job.title}\n" + "\n".join(syncer.job.log) + "\n"
        elif (root / acc.LAST_LOG).exists():
            text = (root / acc.LAST_LOG).read_text()
        else:
            abort(404, "no sync has run yet")
        return Response(text, mimetype="text/plain")

    # -- tax reports --------------------------------------------------------------------------------
    @app.get("/tax")
    def tax_latest() -> Any:
        ys = data.years()
        if not ys:
            return render_template("message.html", title="No tax years yet",
                                   message="No disposals or income found in classified.csv.")
        last = request.cookies.get(TAX_YEAR_COOKIE, "")
        year = int(last) if last.isdigit() and int(last) in ys else max(ys)
        return redirect(url_for("tax", year=year))

    def _estimate(year: int, docs: list[taxdocs.TaxDoc]) -> tuple[taxestimate.Estimate, taxestimate.Dividends] | None:
        if not taxestimate.show_for(year):
            return None
        div = taxestimate.dividends(year, docs)  # imported 1099-DIVs + what's typed for forms not imported yet
        est = taxestimate.estimate(data.tax_year(year), qdiv=div.total,
                                   other_income=taxestimate.load_inputs(year).get("other_income"))
        return est, div

    @app.get("/tax/<int:year>")
    def tax(year: int) -> Any:
        if year not in data.years():
            abort(404)
        s = data.year_summary(year)
        forms = [(f, form1099da.reconcile(f, data.tax_year(year).lines)) for f in form1099da.load_forms(year)]
        tabs = {"irs": "IRS Forms", "software": "Tax Filing Software", "csv": "CSV Reports"}
        ys = sorted(data.years())
        i = ys.index(year)
        prev_y, next_y = (ys[i - 1] if i > 0 else None), (ys[i + 1] if i + 1 < len(ys) else None)
        found = taxdocs.scan_folder(root)  # PDFs dropped into exports/tax_docs/
        docs = taxdocs.load(root, year)
        est = _estimate(year, docs)
        resp = app.make_response(render_template(
            "tax.html", s=s, cats=CATEGORIES, exports=EXPORTS, tabs=tabs, forms=forms, prev_y=prev_y, next_y=next_y,
            docs=docs, doc_totals=taxdocs.year_totals(docs), found=found,
            proceeds=data.profile.proceeds, boxes=box_summary(data.tax_year(year)),
            est=est[0] if est else None, div=est[1] if est else None,
            statuses=taxestimate.STATUSES,
            da_exchanges=exchanges() or ["Gemini", "Coinbase", "Crypto.com"]))
        resp.set_cookie(TAX_YEAR_COOKIE, str(year), max_age=365 * 86400, samesite="Lax", httponly=True)
        return resp

    @app.get("/tax/<int:year>/export/<key>")
    def export(year: int, key: str) -> Response:
        if key not in {e.key for e in EXPORTS}:
            abort(404)
        name, body = data.export(year, key)
        if not body:
            abort(404, "nothing to report for this export")
        mime = "application/pdf" if name.endswith(".pdf") else "text/csv"
        return Response(body, mimetype=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})

    @app.post("/settings/proceeds")
    def set_proceeds() -> Any:
        choice = request.form.get("proceeds", "records")
        if choice not in ("records", "1099da"):
            abort(400)
        data.set_proceeds(choice)
        return redirect(request.referrer or url_for("portfolio"))

    @app.post("/tax/<int:year>/estimate")
    def set_estimate(year: int) -> Any:
        if not taxestimate.show_for(year):
            abort(400, "the estimate is only for years not yet filed")
        qdiv = taxestimate.parse_amount(request.form.get("qualified_dividends", ""))
        other = taxestimate.parse_amount(request.form.get("other_income", ""), blank=None)
        if qdiv is None or (other is None and request.form.get("other_income", "").strip()):
            abort(400, "enter a dollar amount, e.g. 2,500")
        taxestimate.save_dividends(year, qdiv, taxdocs.load(root, year))
        taxestimate.save_input(year, "other_income", other)
        return redirect(url_for("tax", year=year) + "#estimate")

    # -- other tax documents: 1099-DIV / 1099-INT (from the tax report page of their year) -------------
    def _doc(year: int, doc_id: str) -> taxdocs.TaxDoc:
        doc = taxdocs.get(root, year, doc_id) if re.fullmatch(r"[0-9a-f]{12}", doc_id) else None
        if doc is None:
            abort(404)
        return doc

    @app.post("/tax/<int:year>/docs")
    def doc_add(year: int) -> Any:
        f = request.files.get("file")
        payer = request.form.get("payer", "")
        try:
            doc = (taxdocs.import_pdf(root, year, payer, f.filename or "1099.pdf", f.read()) if f and f.filename
                   else taxdocs.new_manual(root, year, payer))
        except Exception as e:  # unreadable PDF: say so
            return render_template("message.html", title="Could not read this PDF", message=str(e)), 400
        return redirect(url_for("doc_edit", year=year, doc_id=doc.id))

    @app.get("/tax/<int:year>/docs/<doc_id>")
    def doc_edit(year: int, doc_id: str, error: str = "") -> str:
        return render_template("taxdoc.html", doc=_doc(year, doc_id), boxes=taxdocs.BOXES, error=error)

    @app.post("/tax/<int:year>/docs/<doc_id>")
    def doc_save(year: int, doc_id: str) -> Any:
        doc = _doc(year, doc_id)
        doc.payer = request.form.get("payer", doc.payer).strip() or doc.payer
        bad = taxdocs.set_boxes(doc, request.form.to_dict())
        if bad:
            return doc_edit(year, doc_id, error="Not a dollar amount: " + ", ".join(bad)), 400
        doc.notes = []  # checked by the user
        taxdocs.save(root, doc)
        return redirect(url_for("tax", year=year) + "#docs")

    @app.get("/tax/<int:year>/docs/<doc_id>/pdf")
    def doc_pdf(year: int, doc_id: str) -> Response:
        _doc(year, doc_id)
        path = (root / taxdocs.DATA_DIR / str(year)).resolve()
        if not (path / f"{doc_id}.pdf").exists():
            abort(404)
        return send_from_directory(path, f"{doc_id}.pdf", mimetype="application/pdf")

    @app.post("/tax/<int:year>/docs/<doc_id>/delete")
    def doc_delete(year: int, doc_id: str) -> Any:
        _doc(year, doc_id)
        taxdocs.delete(root, year, doc_id)
        return redirect(url_for("tax", year=year) + "#docs")

    # -- transactions -----------------------------------------------------------------------------
    @app.post("/transactions/spam")
    def transactions_spam() -> Any:
        """Mark a received token as spam (or undo that): overrides.yaml + classified.csv, then reload."""
        from . import spam

        back = request.form.get("next", "")
        back = back if back.startswith("/transactions") else url_for("transactions")
        m = spam.Mark(*(request.form.get(k, "") for k in ("chain", "tx", "wallet", "token")))
        if syncer.busy:
            msg = "A sync is running: try again when it finishes."
        elif request.form.get("undo"):
            msg = f"Undone: {m.token} is no longer marked as spam." if spam.unmark(root, m) else "Nothing to undo."
            data.refresh()
        else:
            msg = (f"{m.token} marked as spam (saved in overrides.yaml). Tick Include spam to see it or undo it."
                   if spam.mark(root, m) else "That receipt wasn't found in classified.csv.")
            data.refresh()
        return redirect(back + ("&" if "?" in back else "?") + urlencode({"notice": msg}))

    @app.get("/transactions")
    def transactions() -> str:
        txs = data.transactions()
        f = txn.Filters.parse(request.args)
        hits = f.apply(txs)
        pages = max(1, -(-len(hits) // txn.PAGE))
        page = min(max(request.args.get("page", 1, type=int) or 1, 1), pages)
        accts = sorted({(t.acct, t.label) for t in txs}, key=lambda a: a[1].lower())
        assets = [(a, a) for a in sorted({lg.token for t in txs if t.kind != "Spam" for lg in t.legs}, key=str.lower)]
        def qs(**over: Any) -> str:
            """This page's query string (every value of a multi-select kept) with some keys replaced; no page."""
            pairs = [(k, v) for k, v in request.args.items(multi=True) if k != "page" and v and k not in over]
            return urlencode(pairs + [(k, v) for k, v in over.items() if v is not None])

        return render_template("transactions.html", txs=hits[(page - 1) * txn.PAGE:page * txn.PAGE], total=len(hits),
                               all=len(txs), page=page, pages=pages, f=f, qs=qs, accounts=accts, assets=assets,
                               chains=[(c, c) for c in sorted({t.chain for t in txs})], kinds=[(k, k) for k in txn.KINDS],
                               value=sum((t.value for t in hits), Decimal(0)),
                               fees=sum((t.fee_usd or 0 for t in hits), Decimal(0)),
                               explorers={c.name: c.explorer_web for c in data.settings.chains.values() if c.explorer_web},
                               notice=request.args.get("notice", ""),
                               here=url_for("transactions") + "?" + urlencode([(k, v) for k, v in request.args.items(multi=True)
                                                                               if k != "notice"]))

    @app.get("/spending")
    def spending() -> str:
        ctx = spend.build(root, request.args)

        def qs(**over: Any) -> str:
            """This page's query string with some keys replaced (None drops one)."""
            keep = {k: v for k, v in request.args.items() if v and k not in over}
            return urlencode({**keep, **{k: v for k, v in over.items() if v is not None}})

        return render_template("spending.html", qs=qs, **ctx)

    def _spending_back(anchor: str = "list") -> str:
        back = request.form.get("back", "")
        return (back if back.startswith("/spending") else url_for("spending")).split("#")[0] + "#" + anchor

    @app.post("/spending/cash")
    def spending_cash() -> Any:
        """Log a cash expense, then back to the same view."""
        f = request.form
        try:
            spend.add_cash(root, f.get("date", ""), f.get("amount", ""), f.get("category", ""), f.get("note", ""),
                           received=f.get("direction") == "received")
        except ValueError as e:
            back = _spending_back("cash").split("#")[0]
            sep = "&" if "?" in back else "?"
            return redirect(f"{back}{sep}{urlencode({'cash_error': str(e)})}#cash")
        return redirect(_spending_back("cash"))

    @app.post("/spending/cash/delete")
    def spending_cash_delete() -> Any:
        spend.delete_cash(root, request.form.get("id", ""))
        return redirect(_spending_back())

    @app.post("/spending/recurring")
    def spending_recurring() -> Any:
        """Say how a merchant's charges repeat (or that they don't), then back to the same view."""
        f = request.form
        try:
            if f.get("action") == "add":
                spend.add_subscription(root, f.get("name", ""), f.get("amount", ""), f.get("every", ""), f.get("start", ""))
            elif f.get("action") == "remove":
                spend.remove_subscription(root, f.get("key", ""))
            elif f.get("action") == "rename":
                spend.set_name(root, f.get("key", ""), f.get("name", ""))
            elif "amount" in f:
                spend.set_change(root, f.get("key", ""), f.get("amount", ""), f.get("from", ""))
            else:
                spend.set_repeat(root, f.get("key", ""), f.get("every", ""), f.get("line", ""))
        except ValueError as e:
            back = _spending_back("forecast").split("#")[0]
            sep = "&" if "?" in back else "?"
            return redirect(f"{back}{sep}{urlencode({'fc_error': str(e)})}#forecast")
        return redirect(_spending_back(quote(f.get("anchor", "") or "forecast", safe="-")))

    @app.post("/spending/line")
    def spending_line() -> Any:
        """Set one line's category and label (or clear it), then back to the same view (and row)."""
        f = request.form
        key = f.get("key", "")
        if key:
            spend.set_line(root, key, "" if f.get("clear") else f.get("category", ""), f.get("label", ""), f.get("line", ""))
        return redirect(_spending_back(quote("n-" + key, safe="-")))

    @app.post("/spending/note")
    def spending_note() -> Any:
        """Save the comment on one bank / card line, then back to the same view (and row)."""
        key = request.form.get("key", "")
        if key:
            spend.save_note(root, key, request.form.get("note", ""), request.form.get("line", ""))
        back = request.form.get("back", "")
        if not back.startswith("/spending"):  # same-site only
            back = url_for("spending")
        return redirect(back.split("#")[0] + "#n-" + quote(key, safe=""))

    @app.get("/transactions.csv")
    def transactions_csv() -> Response:
        hits = txn.Filters.parse(request.args).apply(data.transactions())
        return Response(txn.to_csv(hits), mimetype="text/csv",
                        headers={"Content-Disposition": "attachment; filename=transactions.csv"})

    @app.post("/refresh")
    def refresh() -> Any:
        data.refresh()
        return redirect(request.referrer or url_for("portfolio"))

    # -- 1099-DA (imported from the tax report page of its year) ----------------------------------------
    @app.get("/1099-da")
    def da_list() -> Any:  # old menu link: forms now live on each year's tax report
        ys = [y for y in data.years() if y >= 2025]
        y = max(ys) if ys else max(data.years(), default=datetime.now(UTC).year)
        return redirect(url_for("tax", year=y) + "#da")

    @app.post("/1099-da")
    def da_upload() -> Any:
        f = request.files.get("file")
        if not f or not f.filename:
            abort(400, "choose a file")
        year = int(request.form["year"])
        if year < 2025:
            abort(400, "Form 1099-DA starts with tax year 2025")
        account = request.form["account"]
        try:
            form = form1099da.import_file(year, account, f.filename, f.read())
        except ValueError as e:
            return render_template("message.html", title="Could not read this 1099-DA", message=str(e)), 400
        data._years.pop(year, None)  # box assignment depends on imported 1099-DAs
        return redirect(url_for("da_detail", year=year, form_id=form.id))

    @app.get("/1099-da/<int:year>/<form_id>")
    def da_detail(year: int, form_id: str) -> str:
        form = next((f for f in form1099da.load_forms(year) if f.id == form_id), None)
        if form is None:
            abort(404)
        r = form1099da.reconcile(form, data.tax_year(year).lines) if year in data.years() else None
        return render_template("da_detail.html", form=form, r=r, label=account_label(form.account, {}),
                               proceeds=data.profile.proceeds)

    @app.post("/1099-da/<int:year>/<form_id>/delete")
    def da_delete(year: int, form_id: str) -> Any:
        form1099da.delete_form(year, form_id)
        data._years.pop(year, None)
        return redirect(url_for("tax", year=year) + "#da")

    return app


def serve(root: Path, host: str = "127.0.0.1", port: int = 8765, pre: str = "hifo", post: str = "hifo") -> None:
    if host not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("refusing to listen on a non-local address: this app shows private financial data")
    app = create_app(root, pre, post)
    print(f"Portfolio and tax reports: http://{host}:{port}/  (Ctrl+C to stop)")
    app.run(host=host, port=port, debug=False, use_reloader=False)
