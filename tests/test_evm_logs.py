"""Gnosis-style fetching from eth_getLogs (no explorer), and the registry additions it needs."""

from __future__ import annotations

from typing import Any

from loledger.adapters.evm import logs as L
from loledger.config import load_settings
from loledger.store import Store

S = load_settings(None)
W = "0x" + "a" * 40
OTHER = "0x" + "b" * 40


def word(n: int) -> str:
    return hex(n)[2:].rjust(64, "0")


def test_transfer_events_become_explorer_style_rows() -> None:
    chain = S.chains["Gnosis"]
    ex = L.LogsExplorer(chain, Store(":memory:"), http=None)  # type: ignore[arg-type]
    logs = [
        {"transactionHash": "0x01", "logIndex": "0x0", "blockNumber": "0x10", "address": "0xTOKEN",
         "topics": [L.TRANSFER, L._topic(OTHER), L._topic(W)], "data": "0x" + word(5 * 10**18)},       # ERC-20
        {"transactionHash": "0x02", "logIndex": "0x3", "blockNumber": "0x11", "address": "0xPOAP",
         "topics": [L.TRANSFER, L._topic("0x" + "0" * 40), L._topic(W), "0x" + word(1234567)], "data": "0x"},  # 721
        {"transactionHash": "0x03", "logIndex": "0x1", "blockNumber": "0x11", "address": "0xMULTI",   # 1155 batch
         "topics": [L.BATCH, L._topic(OTHER), L._topic(OTHER), L._topic(W)],
         "data": "0x" + word(64) + word(160) + word(2) + word(7) + word(8) + word(2) + word(1) + word(3)},
    ]
    calls: list[Any] = []

    def rpc(method: str, params: list[Any]) -> Any:
        calls.append(method)
        if method == "eth_getLogs":  # every query returns all three: the (tx, log index) key de-duplicates
            return logs
        if method == "eth_getBlockByNumber":
            return {"timestamp": hex(1_700_000_000 + int(params[0], 16))}
        if method == "eth_call":
            return "0x" + word(32) + word(3) + b"TOK".hex().ljust(64, "0") if params[0]["data"] != L.DECIMALS \
                else "0x" + word(18)
        raise AssertionError(method)

    ex.rpc = rpc  # type: ignore[method-assign]
    rows = ex._scan(W, 0, 100)
    assert [(r["value"], r["tokenDecimal"], r["tokenSymbol"]) for r in rows["tokentx"]] == [(str(5 * 10**18), "18", "TOK")]
    assert [(r["tokenID"], r["from"]) for r in rows["tokennfttx"]] == [("1234567", "0x" + "0" * 40)]
    assert [(r["tokenID"], r["tokenValue"], r["to"]) for r in rows["token1155tx"]] == [("7", "1", W), ("8", "3", W)]
    assert rows["tokentx"][0]["timeStamp"] == str(1_700_000_000 + 16)


def test_registry_nft_collections_and_symbols_faked_here() -> None:
    from loledger.registry import load_registry

    reg = load_registry("Gnosis")
    assert reg.contracts["0x22c1f6050e56d2876009903609a2cc3fef83b415"].kind == "nft_collection"
    assert {"shib", "wxdai"} <= reg.canonical_symbols  # normalised (lower-case) symbols
