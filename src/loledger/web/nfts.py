"""NFTs the user holds (ERC-721 / ERC-1155 on EVM chains), for the Portfolio page.

What is held comes from classified.csv: net inflows per (chain, wallet, contract:token id), spam left out. Spam NFTs
are only counted: their metadata and images point at scam sites, so nothing about them is ever fetched.
Metadata and images are fetched on demand (when the page shows the card), from the token's own tokenURI / uri via
the chain's RPC, then cached under data/nft_cache/ so each is fetched once. Images are served from that cache by
this app (the browser never contacts the NFT's host), as untrusted files: a CSP sandbox stops SVG scripts.
"""

from __future__ import annotations

import base64
import csv
import json
import logging
import re
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path
from typing import Any
from urllib.parse import unquote_to_bytes

import httpx

from ..config import Settings, display_address

log = logging.getLogger(__name__)

CACHE = "data/nft_cache"
NFT_ID = re.compile(r"^(0x[0-9a-fA-F]{40}):(\d+)$")
TOKEN_URI, URI_1155 = "0xc87b56dd", "0x0e89341c"
MAX_JSON, MAX_IMAGE = 2_000_000, 15_000_000
IPFS_GATEWAY = "https://ipfs.io/ipfs/"
# sites an NFT's metadata may still link to that now only redirect to a homepage (POAP retired its token pages)
DEAD_HOSTS = {"app.poap.xyz", "collectors.poap.xyz", "poap.gallery"}
IMAGE_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp",
               "image/svg+xml": "svg", "image/avif": "avif"}


@dataclass
class Nft:
    chain: str
    contract: str
    token_id: str
    collection: str  # the symbol/name the transfer carried
    qty: Decimal = Decimal(0)
    wallets: list[tuple[str, str]] = field(default_factory=list)  # (engine account, label) holding it
    acquired: str = ""  # first inflow, YYYY-MM-DD
    how: str = ""  # subtype of that inflow (airdrop, market, ...)
    explorer: str = ""  # the token's page on the chain's block explorer

    @property
    def key(self) -> str:
        return f"{self.chain}-{self.contract}-{self.token_id}".lower()


def held(path: Path, settings: Settings, account: str = "") -> tuple[list[Nft], int]:
    """(NFTs held now, number of spam NFTs held and not shown). account: one engine account ("chain|address")."""
    from ..costbasis import account as acct_of

    if not path.exists():
        return [], 0
    evm = {n for n, c in settings.chains.items() if c.kind == "evm"}
    qty: dict[tuple[str, str, str], Decimal] = {}
    info: dict[tuple[str, str, str], dict[str, str]] = {}
    spam: dict[tuple[str, str, str], Decimal] = {}
    with path.open(newline="") as f:
        for r in csv.DictReader(f):
            m = NFT_ID.match(r["token_address"])
            if r["chain"] not in evm or not m or not r["amount"]:
                continue
            a = acct_of(r["chain"], r["wallet"])
            if account and a != account:
                continue
            k = (r["chain"], a, r["token_address"].lower())
            if r["subtype"].startswith("spam"):
                spam[k] = spam.get(k, Decimal(0)) + Decimal(r["amount"])
                continue
            qty[k] = qty.get(k, Decimal(0)) + Decimal(r["amount"])
            if k not in info and Decimal(r["amount"]) > 0:
                info[k] = {"label": r["wallet_label"] or display_address(r["wallet"]), "token": r["token"],
                           "date": r["date_utc"][:10], "how": r["subtype"] or r["classification"].lower()}
    out: dict[tuple[str, str], Nft] = {}
    for (chain, a, tid), q in qty.items():
        if q <= 0 or (chain, a, tid) not in info:
            continue
        i = info[(chain, a, tid)]
        contract, token_id = tid.split(":")
        web = settings.chains[chain].explorer_web
        n = out.setdefault((chain, tid), Nft(chain, contract, token_id, i["token"], acquired=i["date"], how=i["how"],
                                             explorer=f"{web}/nft/{contract}/{token_id}" if web else ""))
        n.qty += q
        n.wallets.append((a, i["label"]))
        n.acquired = min(n.acquired, i["date"])
    return (sorted(out.values(), key=lambda n: (n.acquired, n.chain, n.contract, int(n.token_id))),
            sum(1 for q in spam.values() if q > 0))


# -- metadata and images, fetched once ------------------------------------------------------------
def _dir(root: Path) -> Path:
    d = root / CACHE
    d.mkdir(parents=True, exist_ok=True)
    return d


def _url(u: str) -> str:
    """ipfs:// and ar:// as https gateways; anything else as given."""
    if u.startswith("ipfs://"):
        return IPFS_GATEWAY + u[7:].removeprefix("ipfs/")
    if u.startswith("ar://"):
        return "https://arweave.net/" + u[5:]
    return u


def _get(client: httpx.Client, url: str, limit: int) -> tuple[bytes, str]:
    with client.stream("GET", url, follow_redirects=True) as r:
        r.raise_for_status()
        body = b""
        for chunk in r.iter_bytes():
            body += chunk
            if len(body) > limit:
                raise ValueError(f"larger than {limit // 1_000_000} MB")
        return body, r.headers.get("content-type", "").split(";")[0].strip().lower()


def _data_uri(u: str) -> tuple[bytes, str]:
    head, _, data = u.partition(",")
    mime = head[5:].split(";")[0].lower()
    return (base64.b64decode(data) if ";base64" in head else unquote_to_bytes(data)), mime


def _abi_string(h: str) -> str:
    b = bytes.fromhex(h[2:]) if h.startswith("0x") else b""
    if len(b) < 64:
        return ""
    off = int.from_bytes(b[:32], "big")
    n = int.from_bytes(b[off:off + 32], "big")
    return b[off + 32:off + 32 + n].decode(errors="replace")


def metadata(root: Path, settings: Settings, n: Nft) -> dict[str, Any]:
    """{name, description, image (cache file name or ""), external (a page for it), error}; cached."""
    p = _dir(root) / f"{n.key}.json"
    if p.exists():
        return dict(json.loads(p.read_text()))
    meta: dict[str, Any] = {"name": "", "description": "", "image": "", "external": "", "error": ""}
    chain = settings.chains.get(n.chain)
    try:
        if chain is None or not chain.rpc_url:
            raise ValueError(f"no RPC for {n.chain}")
        with httpx.Client(timeout=20, headers={"User-Agent": "loledger"}) as client:
            arg = hex(int(n.token_id))[2:].rjust(64, "0")
            uri = ""
            for sel in (TOKEN_URI, URI_1155):
                r = client.post(chain.rpc_url, json={"jsonrpc": "2.0", "id": 1, "method": "eth_call",
                                                     "params": [{"to": n.contract, "data": sel + arg}, "latest"]})
                uri = _abi_string(str(r.json().get("result") or ""))
                if uri:
                    break
            if not uri:
                raise ValueError("the contract gives no metadata link")
            uri = uri.replace("{id}", arg)  # ERC-1155 template
            body, _ = _data_uri(uri) if uri.startswith("data:") else _get(client, _url(uri), MAX_JSON)
            d = json.loads(body)
            meta["name"] = str(d.get("name") or "")[:200]
            meta["description"] = str(d.get("description") or "")[:4000]
            meta["external"] = str(d.get("home_url") or d.get("external_url") or "")[:500]
            img = str(d.get("image_url") or d.get("image") or "")
            if not img and d.get("image_data"):
                img = "data:image/svg+xml;utf8," + str(d["image_data"])
            if img:
                data, mime = _data_uri(img) if img.startswith("data:") else _get(client, _url(img), MAX_IMAGE)
                ext = IMAGE_TYPES.get(mime) or _sniff(data)
                if not ext:
                    raise ValueError(f"the image isn't a picture ({mime or 'unknown type'})")
                name = f"{n.key}.{ext}"
                (_dir(root) / name).write_bytes(data)
                meta["image"] = name
    except Exception as e:  # shown on the card
        meta["error"] = f"{type(e).__name__}: {str(e)[:200]}"
        log.info("nft %s: %s", n.key, meta["error"])
        if isinstance(e, httpx.TransportError):  # network trouble (blocked host, timeout): try again next time
            host = e.request.url.host if getattr(e, "_request", None) is not None else "its host"
            meta["error"] = f"couldn't reach {host} (offline, or blocked by your network); tried again next time"
            return meta
    p.write_text(json.dumps(meta))  # a broken or missing link is kept, so it isn't retried on every page load
    return meta


def _sniff(b: bytes) -> str:
    if b.startswith(b"\x89PNG"):
        return "png"
    if b[:3] == b"\xff\xd8\xff":
        return "jpg"
    if b[:4] == b"GIF8":
        return "gif"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "webp"
    if b.lstrip()[:5].lower() in (b"<?xml", b"<svg ") or b"<svg" in b[:500].lower():
        return "svg"
    return ""


def live_link(url: str) -> str:
    """The metadata's own link to the NFT, unless it is http(s) on a retired site."""
    u = httpx.URL(url) if url.startswith(("http://", "https://")) else None
    return url if u is not None and u.host not in DEAD_HOSTS else ""


def forget(root: Path, key: str) -> None:
    """Drop a cached entry (to fetch it again)."""
    d = _dir(root)
    for f in d.glob(f"{key}.*"):
        f.unlink()


def safe_key(key: str) -> bool:
    return bool(re.fullmatch(r"[a-z0-9 ]+-0x[0-9a-f]{40}-\d+", key))

