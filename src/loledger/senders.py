"""Who sent an on-chain transaction: the addresses that paid into it, looked up by tx hash on its chain.

Used after a sync to find the wallet behind an exchange deposit (exchanges report the deposit's tx hash and network,
but not the sending address). Every answer is cached in the store, so a lookup is made once per tx; `offline` uses
only what is cached. Returns None when the chain has no lookup here, or the lookup failed (the caller falls back).
"""

from __future__ import annotations

import logging
from typing import Any

from .config import ChainConfig, Settings
from .http import HttpClient
from .store import Store

log = logging.getLogger(__name__)

TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"


def evm_senders(tx: dict[str, Any] | None, receipt: dict[str, Any] | None) -> set[str] | None:
    """The tx's signer and the `from` of every token Transfer in it (a contract can move the user's tokens)."""
    if not tx:
        return None
    out = {str(tx.get("from") or "").lower()} - {""}
    for lg in (receipt or {}).get("logs") or []:
        t = lg.get("topics") or []
        if len(t) >= 3 and str(t[0]).lower() == TRANSFER:
            out.add("0x" + str(t[1])[-40:].lower())
    return out


def solana_senders(tx: dict[str, Any] | None) -> set[str] | None:
    """The tx's signers (jsonParsed account keys marked signer)."""
    if not tx:
        return None
    keys = ((tx.get("transaction") or {}).get("message") or {}).get("accountKeys") or []
    return {str(k.get("pubkey")) for k in keys if isinstance(k, dict) and k.get("signer")}


def cardano_senders(info: dict[str, Any] | None) -> set[str] | None:
    """Every input's address and stake key."""
    if not info:
        return None
    out: set[str] = set()
    for i in info.get("inputs") or []:
        a = ((i.get("payment_addr") or {}).get("bech32")) or ""
        out |= {x for x in (a, i.get("stake_addr") or "") if x}
    return out


class Senders:
    """lookup(chain name, tx hash) -> sending addresses, or None (no lookup for this chain, or it failed)."""

    def __init__(self, settings: Settings, store: Store, *, offline: bool = False) -> None:
        self.settings = settings
        self.store = store
        self.offline = offline

    def __call__(self, chain_name: str, txid: str) -> set[str] | None:
        chain = self.settings.chains.get(chain_name)
        txid = txid.strip()
        if chain is None or not txid:
            return None
        try:
            if chain.kind == "evm":
                return self._evm(chain, txid if txid.startswith("0x") else "0x" + txid)
            if chain.kind == "solana":
                return self._solana(chain, txid)
            if chain.kind == "cardano":
                return self._cardano(chain, txid.removeprefix("0x").lower())
        except Exception as e:  # a failed lookup only means falling back to syncing the chain's wallets
            log.warning("sender lookup failed for %s tx %s: %s: %s", chain_name, txid[:18], type(e).__name__, str(e)[:120])
        return None

    def _evm(self, chain: ChainConfig, h: str) -> set[str] | None:
        from .adapters.evm.fetch import RpcClient

        h = h.lower()
        source = f"rpc:{chain.chain_id}"
        tx = self.store.get_raw(source, "eth_getTransactionByHash", {"key": h})
        rc = self.store.get_raw(source, "eth_getTransactionReceipt", {"key": h})
        if (tx is None or rc is None) and not self.offline and chain.rpc_url:
            rpc = RpcClient(chain, self.store, HttpClient(chain.rpc_rps or 2))
            tx = tx or rpc.call_many("eth_getTransactionByHash", [h], lambda k: [k]).get(h)
            rc = rc or rpc.call_many("eth_getTransactionReceipt", [h], lambda k: [k]).get(h)
        return evm_senders(tx, rc)

    def _solana(self, chain: ChainConfig, sig: str) -> set[str] | None:
        from .adapters.solana.fetch import SolanaClient

        tx = self.store.get_raw("solana-rpc", "getTransaction", {"sig": sig})
        if tx is None and not self.offline and chain.rpc_url:
            tx = SolanaClient(chain, self.store).transaction(sig)
        return solana_senders(tx)

    def _cardano(self, chain: ChainConfig, h: str) -> set[str] | None:
        from .adapters.cardano.fetch import KoiosClient

        info = self.store.get_raw("koios", "tx_info", {"tx": h})
        if info is None and not self.offline:
            info = KoiosClient(chain, self.store).tx_info([h]).get(h)
        return cardano_senders(info)
