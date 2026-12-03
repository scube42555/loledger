"""RpcClient: keys one node can't answer (null, error, rate-limited) go to the next configured node."""

from __future__ import annotations

import dataclasses
import json
from typing import Any

import httpx

from loledger.adapters.evm.fetch import RpcClient
from loledger.http import HttpClient
from loledger.store import Store

from .fakes import CHAIN

PRUNED, ARCHIVE, LIMITED = "https://pruned.test", "https://archive.test", "https://limited.test"


def _client(answer: dict[str, Any]) -> tuple[RpcClient, list[str]]:
    seen: list[str] = []

    def handle(req: httpx.Request) -> httpx.Response:
        url = f"{req.url.scheme}://{req.url.host}"
        seen.append(url)
        if url == LIMITED:
            return httpx.Response(429)
        body = json.loads(req.content)
        calls = body if isinstance(body, list) else [body]
        out = [{"jsonrpc": "2.0", "id": c["id"], "result": answer[url](c["params"][0])} for c in calls]
        return httpx.Response(200, json=out if isinstance(body, list) else out[0])

    http = HttpClient(0, client=httpx.Client(transport=httpx.MockTransport(handle)), sleep=lambda s: None,
                      max_attempts=2)
    chain = dataclasses.replace(CHAIN, rpc_url=LIMITED, rpc_fallback=(PRUNED, ARCHIVE), rpc_batch=10)
    return RpcClient(chain, Store(":memory:"), http), seen


def test_nulls_go_to_next_node_and_limited_node_is_dropped() -> None:
    rpc, seen = _client({PRUNED: lambda h: {"h": h} if h == "0xnew" else None, ARCHIVE: lambda h: {"h": h}})
    got = rpc.call_many("eth_getTransactionReceipt", ["0xnew", "0xold"], lambda h: [h])
    assert got == {"0xnew": {"h": "0xnew"}, "0xold": {"h": "0xold"}}
    assert seen.count(LIMITED) == 2 and seen.count(ARCHIVE) == 1  # only the pruned node's null went on
    assert rpc.url == PRUNED
    seen.clear()
    rpc.call_many("eth_getTransactionReceipt", ["0xother"], lambda h: [h])
    assert LIMITED not in seen  # dropped for the rest of the run
