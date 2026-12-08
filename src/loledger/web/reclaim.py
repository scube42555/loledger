"""Getting coins back out of DeFi contracts: the facts a reclaim page needs, read from the local store.

Gelato limit orders (EVM): the input sits in a per-order vault until the order fills or its owner cancels it.
`GelatoPineCore.cancelOrder(module, inputToken, owner, witness, data)` (owner only) sends it back. Those arguments are
the ones the order was placed with, in the router's DepositToken event, read here from the placing tx's cached receipt.
The page (static/js/gelato_cancel.js) checks the order on-chain, estimates the cancel through the user's own browser
wallet, and has the wallet send it. Nothing here holds a key.
"""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

from eth_abi.abi import decode as abi_decode
from eth_abi.abi import encode as abi_encode
from eth_utils.crypto import keccak

from ..decode.evm_orders import GELATO_DEPOSIT
from ..store import canonical_params

ERC20_BALANCE = keccak(text="balanceOf(address)")[:4]
CANCEL = keccak(text="cancelOrder(address,address,address,address,bytes)")[:4]
EXISTS = keccak(text="existOrder(address,address,address,address,bytes)")[:4]
VAULT = keccak(text="vaultOfOrder(address,address,address,address,bytes)")[:4]
PINE_CORE = keccak(text="gelatoPineCore()")[:4]


@dataclass(frozen=True)
class GelatoOrder:
    key: str
    router: str
    module: str
    input_token: str
    owner: str
    witness: str
    data: bytes
    amount: int
    output_token: str
    min_return: int

    def _args(self) -> bytes:
        return abi_encode(["address", "address", "address", "address", "bytes"],
                          [self.module, self.input_token, self.owner, self.witness, self.data])

    def calls(self) -> dict[str, str]:
        """Calldata the page sends: cancel (to the PineCore), and the read-only checks."""
        return {"cancel": "0x" + (CANCEL + self._args()).hex(), "exists": "0x" + (EXISTS + self._args()).hex(),
                "vault": "0x" + (VAULT + self._args()).hex(), "pine_core": "0x" + PINE_CORE.hex(),
                "owner_balance": "0x" + (ERC20_BALANCE + abi_encode(["address"], [self.owner])).hex()}


def _receipt(store: Path, chain_id: int, tx: str) -> dict[str, Any] | None:
    if not store.exists():
        return None
    con = sqlite3.connect(f"file:{store}?mode=ro", uri=True)
    try:
        row = con.execute("SELECT body FROM raw_responses WHERE source=? AND endpoint=? AND params=?",
                          (f"rpc:{chain_id}", "eth_getTransactionReceipt", canonical_params({"key": tx}))).fetchone()
    finally:
        con.close()
    return json.loads(row[0]) if row else None


def gelato_order(store: Path, chain_id: int, tx: str, key: str) -> GelatoOrder | None:
    """The order's arguments from the DepositToken event of its placing tx (None if that receipt isn't cached)."""
    rc = _receipt(store, chain_id, tx)
    for lg in (rc or {}).get("logs", []):
        t = lg.get("topics") or []
        if len(t) > 3 and t[0] == GELATO_DEPOSIT and t[1].lower() == key.lower():
            amount, module, token, witness, data, _secret = abi_decode(
                ["uint256", "address", "address", "address", "bytes", "bytes32"], bytes.fromhex(lg["data"][2:]))
            out_token, min_return = abi_decode(["address", "uint256"], bytes(data))
            owner = "0x" + t[3][-40:]
            return GelatoOrder(t[1], lg["address"].lower(), str(module).lower(), str(token).lower(), owner,
                               str(witness).lower(), bytes(data), int(amount), str(out_token).lower(), int(min_return))
    return None


def scaled(raw: int, decimals: int) -> Decimal:
    return Decimal(raw).scaleb(-decimals)
