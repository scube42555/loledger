"""Who sent a transaction: parsing each chain's answer, and the cached lookup."""

from __future__ import annotations

from loledger.config import load_settings
from loledger.senders import TRANSFER, Senders, cardano_senders, evm_senders, solana_senders
from loledger.store import Store

A, B = "0x" + "a" * 40, "0x" + "b" * 40


def test_evm_senders_are_the_signer_and_every_token_transfer_sender() -> None:
    rc = {"logs": [{"topics": [TRANSFER, "0x" + "0" * 24 + "b" * 40, "0x" + "0" * 24 + "c" * 40], "data": "0x1"},
                   {"topics": ["0xother"]}]}
    assert evm_senders({"from": A.upper().replace("0X", "0x")}, rc) == {A, B}
    assert evm_senders(None, rc) is None


def test_solana_signers_and_cardano_inputs() -> None:
    tx = {"transaction": {"message": {"accountKeys": [{"pubkey": "Sig1", "signer": True},
                                                      {"pubkey": "Dest", "signer": False}]}}}
    assert solana_senders(tx) == {"Sig1"}
    info = {"inputs": [{"payment_addr": {"bech32": "addr1x"}, "stake_addr": "stake1y"},
                       {"payment_addr": {"bech32": "addr1z"}, "stake_addr": None}]}
    assert cardano_senders(info) == {"addr1x", "stake1y", "addr1z"}


def test_lookup_uses_the_store_offline_and_says_none_when_it_cannot_tell() -> None:
    s = load_settings(None)
    store = Store(":memory:")
    h = "0x" + "1" * 64
    eth = s.chains["Ethereum"]
    store.put_raw(f"rpc:{eth.chain_id}", "eth_getTransactionByHash", {"key": h}, {"from": A})
    store.put_raw(f"rpc:{eth.chain_id}", "eth_getTransactionReceipt", {"key": h}, {"logs": []})
    look = Senders(s, store, offline=True)
    assert look("Ethereum", h.upper().replace("0X", "0x")) == {A}
    assert look("Ethereum", "0x" + "2" * 64) is None  # not cached, offline
    assert look("Bitcoin", "ab" * 32) is None  # no lookup for this chain
    assert look("NoSuchChain", h) is None
