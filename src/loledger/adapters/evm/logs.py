"""Explorer stand-in for EVM chains with no free explorer API (Gnosis: Etherscan's free tier excludes it, Routescan
doesn't serve it, Blockscout redirects to Gnosisscan): the wallet's token transfers come from the RPC's own
eth_getLogs (Transfer / TransferSingle / TransferBatch with the wallet as sender or recipient), shaped like the
explorer's tokentx / tokennfttx / token1155tx rows so the rest of the EVM pipeline is unchanged.

Not visible this way: plain native-coin transfers and internal transactions (no event), and the transactions the
wallet sent that moved no token. Their count is known (the nonce), so a wallet that sent any is warned about.
Each list is cached with the block it was read through; a refresh reads only the blocks after that.
"""

from __future__ import annotations

import logging
from typing import Any

from ...config import ChainConfig
from ...http import HttpClient
from ...store import Store

log = logging.getLogger(__name__)

TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"  # ERC-20 and ERC-721
SINGLE = "0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62"  # ERC-1155 TransferSingle
BATCH = "0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb"  # ERC-1155 TransferBatch
SYMBOL, NAME, DECIMALS = "0x95d89b41", "0x06fdde03", "0x313ce567"
Row = dict[str, Any]


def _topic(addr: str) -> str:
    return "0x" + addr.lower()[2:].rjust(64, "0")


def _addr(topic: str) -> str:
    return "0x" + topic[-40:].lower()


def _words(data: str) -> list[int]:
    h = data[2:]
    return [int(h[i:i + 64], 16) for i in range(0, len(h), 64)]


def _abi_text(h: str) -> str:
    """An eth_call result that is an ABI string, or an old-style bytes32 one."""
    b = bytes.fromhex(h[2:]) if h and h != "0x" else b""
    if len(b) == 32:
        return b.rstrip(b"\0").decode(errors="replace")
    if len(b) >= 64:
        off = int.from_bytes(b[:32], "big")
        n = int.from_bytes(b[off:off + 32], "big") if off + 32 <= len(b) else 0
        return b[off + 32:off + 32 + n].decode(errors="replace")
    return ""


class LogsExplorer:
    """The ExplorerClient methods EvmFetcher uses, answered from eth_getLogs."""

    def __init__(self, chain: ChainConfig, store: Store, http: HttpClient, *, refresh_tail: bool = False) -> None:
        if not chain.rpc_url:
            raise ValueError(f"no rpc_url configured for {chain.name}")
        self.chain = chain
        self.store = store
        self.http = http
        self.refresh = refresh_tail
        self.url = chain.rpc_url
        self.source = f"rpclogs:{chain.chain_id}"
        self._found: dict[str, dict[str, list[Row]]] = {}

    def rpc(self, method: str, params: list[Any]) -> Any:
        body = self.http.request_json("POST", self.url, json_body={"jsonrpc": "2.0", "id": 1, "method": method,
                                                                    "params": params})
        if "error" in body:
            raise RuntimeError(f"{self.chain.name} rpc {method}: {body['error']}")
        return body.get("result")

    # -- the ExplorerClient interface --------------------------------------------------------------
    def account_rows(self, action: str, address: str) -> list[Row]:
        if action in ("txlist", "txlistinternal"):
            if action == "txlist":
                sent = int(self.rpc("eth_getTransactionCount", [address, "latest"]), 16)
                if sent:
                    log.warning("  %s %s sent %d transaction(s): without an explorer only those that moved a token "
                                "are seen (no plain %s sends or their gas)", self.chain.name, address[:10], sent,
                                self.chain.native_symbol)
            return []
        return self._rows(address).get(action, [])

    def balance_at(self, address: str, block: int) -> int:
        raise NotImplementedError(f"{self.chain.name}: no balance history without an explorer")

    def mined_blocks(self, address: str) -> list[Row]:
        return []

    def contract_name(self, address: str) -> str:
        return ""

    # -- reading the logs ----------------------------------------------------------------------------
    def _rows(self, address: str) -> dict[str, list[Row]]:
        a = address.lower()
        if a in self._found:
            return self._found[a]
        cached = self.store.get_raw(self.source, "transfers", {"address": a}) or {}
        through = int(cached.get("through", -1))
        rows: dict[str, list[Row]] = {k: list(v) for k, v in (cached.get("rows") or {}).items()}
        if through < 0 or self.refresh:
            head = int(self.rpc("eth_blockNumber", []), 16)
            new = self._scan(a, through + 1, head)
            for k, v in new.items():
                rows.setdefault(k, []).extend(v)
            self.store.put_raw(self.source, "transfers", {"address": a}, {"through": head, "rows": rows})
        self._found[a] = rows
        log.info("  %s %s: %s", self.chain.name, address[:10],
                 ", ".join(f"{k} {len(rows.get(k, []))}" for k in ("tokentx", "tokennfttx", "token1155tx")))
        return rows

    def _scan(self, a: str, start: int, end: int) -> dict[str, list[Row]]:
        t = _topic(a)
        logs: dict[tuple[str, str], dict[str, Any]] = {}  # (tx, log index) -> log: a self-transfer matches twice
        for topics in ([TRANSFER, t], [TRANSFER, None, t], [[SINGLE, BATCH], None, t], [[SINGLE, BATCH], None, None, t]):
            for lg in self._logs(topics, start, end):
                logs[(lg["transactionHash"], lg["logIndex"])] = lg
        blocks = sorted({int(lg["blockNumber"], 16) for lg in logs.values()})
        ts = {b: int(self.rpc("eth_getBlockByNumber", [hex(b), False])["timestamp"], 16) for b in blocks}
        out: dict[str, list[Row]] = {"tokentx": [], "tokennfttx": [], "token1155tx": []}
        for lg in sorted(logs.values(), key=lambda g: (int(g["blockNumber"], 16), int(g["logIndex"], 16))):
            tp, c, b = lg["topics"], lg["address"].lower(), int(lg["blockNumber"], 16)
            base = {"hash": lg["transactionHash"], "blockNumber": str(b), "timeStamp": str(ts[b]),
                    "contractAddress": c, "logIndex": str(int(lg["logIndex"], 16))}
            if tp[0] == TRANSFER and len(tp) == 3:  # ERC-20: amount in data
                sym, dec = self._token(c)
                out["tokentx"].append({**base, "from": _addr(tp[1]), "to": _addr(tp[2]),
                                       "value": str(_words(lg["data"])[0] if lg["data"] != "0x" else 0),
                                       "tokenSymbol": sym, "tokenDecimal": str(dec)})
            elif tp[0] == TRANSFER and len(tp) == 4:  # ERC-721: token id indexed
                out["tokennfttx"].append({**base, "from": _addr(tp[1]), "to": _addr(tp[2]),
                                          "tokenID": str(int(tp[3], 16)), "tokenSymbol": self._token(c)[0]})
            elif tp[0] in (SINGLE, BATCH) and len(tp) == 4:
                w = _words(lg["data"])
                if tp[0] == SINGLE:
                    pairs = [(w[0], w[1])]
                else:  # (ids[], values[]): two offsets, then each array as length + items
                    i0, i1 = w[0] // 32, w[1] // 32
                    ids, vals = w[i0 + 1:i0 + 1 + w[i0]], w[i1 + 1:i1 + 1 + w[i1]]
                    pairs = list(zip(ids, vals))
                for tid, v in pairs:
                    out["token1155tx"].append({**base, "from": _addr(tp[2]), "to": _addr(tp[3]), "tokenID": str(tid),
                                               "tokenValue": str(v), "tokenSymbol": self._token(c)[0]})
        return out

    def _logs(self, topics: list[Any], start: int, end: int) -> list[dict[str, Any]]:
        """eth_getLogs over [start, end], halving the range when the node refuses it as too large."""
        if start > end:
            return []
        try:
            return list(self.rpc("eth_getLogs", [{"fromBlock": hex(start), "toBlock": hex(end), "topics": topics}]))
        except RuntimeError as e:
            if end - start < 1000 or not any(w in str(e).lower() for w in ("range", "limit", "too many", "exceed")):
                raise
            mid = (start + end) // 2
            return self._logs(topics, start, mid) + self._logs(topics, mid + 1, end)

    def _token(self, contract: str) -> tuple[str, int]:
        """(symbol, decimals), read once per contract; "?" / 0 when the contract doesn't say."""
        c = self.store.get_raw(self.source, "token", {"contract": contract})
        if c is None:
            def call(sel: str) -> str:
                try:
                    return str(self.rpc("eth_call", [{"to": contract, "data": sel}, "latest"]) or "")
                except RuntimeError:
                    return ""
            sym = _abi_text(call(SYMBOL)) or _abi_text(call(NAME)) or "?"
            d = call(DECIMALS)
            c = {"symbol": "".join(ch for ch in sym if ch.isprintable())[:32] or "?",
                 "decimals": int(d, 16) if d and d != "0x" and len(d) <= 66 else 0}
            self.store.put_raw(self.source, "token", {"contract": contract}, c)
        return str(c["symbol"]), int(c["decimals"])
