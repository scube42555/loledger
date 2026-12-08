"""Reclaim pages: a Gelato order's cancel arguments rebuilt from its placing tx's cached receipt."""

from __future__ import annotations

from pathlib import Path

from eth_abi.abi import encode

from loledger.decode.evm_orders import GELATO_DEPOSIT
from loledger.store import Store
from loledger.web.reclaim import CANCEL, gelato_order

OWNER = "0x" + "11" * 20
KEY = "0x" + "ab" * 32


def test_gelato_cancel_args_come_from_the_deposit_event(tmp_path: Path) -> None:
    order = encode(["address", "uint256"], ["0x" + "33" * 20, 2015])
    data = encode(["uint256", "address", "address", "address", "bytes", "bytes32"],
                  [10**18, "0x" + "44" * 20, "0x" + "55" * 20, "0x" + "66" * 20, order, b"\x00" * 32])
    log = {"address": "0x" + "77" * 20, "topics": [GELATO_DEPOSIT, KEY, "0x" + "00" * 12 + "11" * 20, "0x" + "00" * 12 + OWNER[2:]],
           "data": "0x" + data.hex()}
    db = tmp_path / "s.sqlite"
    Store(db).put_raw("rpc:43114", "eth_getTransactionReceipt", {"key": "0xtx"}, {"logs": [log]})
    o = gelato_order(db, 43114, "0xtx", KEY)
    assert o is not None and o.owner == OWNER and o.amount == 10**18 and o.min_return == 2015
    assert o.router == "0x" + "77" * 20 and o.module == "0x" + "44" * 20 and o.input_token == "0x" + "55" * 20
    cancel = bytes.fromhex(o.calls()["cancel"][2:])
    assert cancel[:4] == CANCEL and cancel[4:] == encode(["address", "address", "address", "address", "bytes"],
                                                         [o.module, o.input_token, OWNER, o.witness, order])
    assert gelato_order(db, 43114, "0xother", KEY) is None and gelato_order(db, 1, "0xtx", KEY) is None
