"""Binance.US account activity through the REST API (read-only key: BINANCEUS_API_KEY / BINANCEUS_API_SECRET).

The 'Transaction Tax Report' export stays the base. Its transfers have no on-chain details, so the API adds them:
- /sapi/v1/capital/withdraw/history and /sapi/v1/capital/deposit/hisrec (at most 90 days per request): each record's
  network, address and on-chain tx id. files.parse_binanceus fills these into the matching export row (same coin and
  amount, close in time) and adds the records the export doesn't have.
- /api/v3/myTrades (one symbol per request): fills of orders the export doesn't have (by order id).
Records are accumulated in the store (by id), so history stays complete across syncs.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import os
import time
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlencode

import httpx

from ...config import ConfigError
from ...http import TransientError
from ...store import Store

log = logging.getLogger(__name__)
SOURCE = "binanceus-api"
BASE = "https://api.binance.us"
START_MS = int(datetime(2019, 9, 1, tzinfo=UTC).timestamp() * 1000)  # Binance.US opened in September 2019
WINDOW_MS = 89 * 86_400_000  # the transfer history endpoints allow 90 days per request
OVERLAP_MS = 7 * 86_400_000
QUOTES = ("USD", "USDT", "USDC", "BUSD", "BTC", "ETH")


def has_keys() -> bool:
    return bool(os.environ.get("BINANCEUS_API_KEY") and os.environ.get("BINANCEUS_API_SECRET"))


def sign(secret: str, query: str) -> str:
    return hmac.new(secret.encode(), query.encode(), hashlib.sha256).hexdigest()


def _ms(rec: dict[str, Any]) -> int:
    """A transfer record's time: deposits give insertTime (ms), withdrawals applyTime ('YYYY-MM-DD HH:MM:SS', UTC)."""
    if rec.get("insertTime"):
        return int(rec["insertTime"])
    return int(datetime.strptime(str(rec["applyTime"]), "%Y-%m-%d %H:%M:%S").replace(tzinfo=UTC).timestamp() * 1000)


class BinanceUSClient:
    def __init__(self, store: Store, client: httpx.Client | None = None) -> None:
        if not has_keys():
            raise ConfigError("BINANCEUS_API_KEY / BINANCEUS_API_SECRET not set (.env)")
        self.key, self.secret = os.environ["BINANCEUS_API_KEY"], os.environ["BINANCEUS_API_SECRET"]
        self.store = store
        self.client = client or httpx.Client(timeout=60)

    def get(self, path: str, signed: bool = True, **params: Any) -> Any:
        for attempt in range(5):
            p = dict(params)
            if signed:
                p.update(timestamp=int(time.time() * 1000), recvWindow=10000)
                q = urlencode(p)
                url = f"{BASE}{path}?{q}&signature={sign(self.secret, q)}"
            else:
                url = f"{BASE}{path}" + (f"?{urlencode(p)}" if p else "")
            try:
                r = self.client.get(url, headers={"X-MBX-APIKEY": self.key})
                if r.status_code in (418, 429) or r.status_code >= 500:
                    raise TransientError(f"HTTP {r.status_code}")
                body = r.json()
                if r.status_code >= 400:
                    raise ValueError(f"Binance.US API error {r.status_code}: {body}")
                time.sleep(0.1)
                return body
            except (TransientError, httpx.TransportError) as e:
                if attempt == 4:
                    raise
                log.warning("  binance.us %s: retry after %s", path, e)
                time.sleep(2 ** attempt)
        raise AssertionError("unreachable")

    def stored(self) -> dict[str, list[dict[str, Any]]]:
        return {k: list(self.store.get_raw(SOURCE, k, {}) or []) for k in ("deposits", "withdrawals", "trades")}

    def _accumulate(self, endpoint: str, rows: list[dict[str, Any]], key: str) -> list[dict[str, Any]]:
        seen = {str(r[key]): r for r in (self.store.get_raw(SOURCE, endpoint, {}) or [])}
        new = sum(1 for r in rows if str(r[key]) not in seen)
        seen.update({str(r[key]): r for r in rows})
        merged = sorted(seen.values(), key=lambda r: (int(r["time"]) if "time" in r else _ms(r), str(r[key])))
        self.store.put_raw(SOURCE, endpoint, {}, merged)
        log.info("  binance.us %s: %d fetched, %d new, %d kept", endpoint, len(rows), new, len(merged))
        return merged

    def _transfers(self, path: str, since_ms: int) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        now = int(time.time() * 1000)
        t = since_ms
        while t < now:
            end = min(t + WINDOW_MS, now)
            out += self.get(path, startTime=t, endTime=end) or []
            t = end
        return out

    def _symbols(self, assets: set[str]) -> dict[str, tuple[str, str]]:
        """The listed (and delisted) trading pairs among `assets` × QUOTES: symbol -> (base, quote)."""
        info = self.get("/api/v3/exchangeInfo", signed=False)
        return {s["symbol"]: (s["baseAsset"], s["quoteAsset"]) for s in info.get("symbols", [])
                if s["baseAsset"] in assets and s["quoteAsset"] in QUOTES and s["baseAsset"] != s["quoteAsset"]}

    def fetch(self, assets: set[str]) -> dict[str, list[dict[str, Any]]]:
        """assets: coins the account is known to have held (from the export); trades are read for their pairs."""
        have = self.stored()
        newest = max([_ms(r) for k in ("deposits", "withdrawals") for r in have[k]], default=0)
        since = max(START_MS, newest - OVERLAP_MS) if newest else START_MS
        deposits = self._transfers("/sapi/v1/capital/deposit/hisrec", since)
        withdrawals = self._transfers("/sapi/v1/capital/withdraw/history", since)
        coins = set(assets) | {r["coin"] for r in deposits + withdrawals + have["deposits"] + have["withdrawals"]}
        coins |= {b["asset"] for b in self.balances_raw() if float(b["free"]) + float(b["locked"]) > 0}
        last_id: dict[str, int] = {}
        for tr in have["trades"]:
            last_id[tr["symbol"]] = max(last_id.get(tr["symbol"], -1), int(tr["id"]))
        trades: list[dict[str, Any]] = []
        for sym, (base, quote) in sorted(self._symbols(coins).items()):
            frm = last_id.get(sym, -1) + 1
            while True:
                page = self.get("/api/v3/myTrades", symbol=sym, fromId=frm, limit=1000) or []
                trades += [{**p, "baseAsset": base, "quoteAsset": quote} for p in page]
                if len(page) < 1000:
                    break
                frm = max(int(p["id"]) for p in page) + 1
        # deposit records have no id of their own: tx id + coin + amount + time identify one
        deposits = [{**d, "key": f"{d.get('txId')}:{d['coin']}:{d['amount']}:{d['insertTime']}"} for d in deposits]
        return {"deposits": self._accumulate("deposits", deposits, "key"),
                "withdrawals": self._accumulate("withdrawals", withdrawals, "id"),
                "trades": self._accumulate("trades", [{**t, "key": f"{t['symbol']}:{t['id']}"} for t in trades], "key")}

    def balances_raw(self) -> list[dict[str, Any]]:
        return list((self.get("/api/v3/account") or {}).get("balances") or [])
