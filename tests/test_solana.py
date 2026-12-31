"""Solana normalization from balance deltas (hand-built jsonParsed transactions)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from loledger.adapters.solana.normalize import main_program, normalize
from loledger.config import load_settings

SOL = load_settings().chains["Solana"]
W, X = "Wa11et1111111111111111111111111111111111111", "Other11111111111111111111111111111111111111"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
JUP = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"


def tx(sig: str, keys: list[str], pre: list[int], post: list[int], fee: int = 5000, *, programs: list[str] | None = None,
       pre_tok: list[dict[str, Any]] | None = None, post_tok: list[dict[str, Any]] | None = None, err: Any = None) -> dict[str, Any]:
    return {"slot": 1, "blockTime": 1_700_000_000,
            "transaction": {"signatures": [sig], "message": {"accountKeys": [{"pubkey": k} for k in keys],
                                                               "instructions": [{"programId": p, "accounts": []} for p in programs or []]}},
            "meta": {"fee": fee, "err": err, "preBalances": pre, "postBalances": post,
                     "preTokenBalances": pre_tok or [], "postTokenBalances": post_tok or [], "innerInstructions": []}}


def tok(idx: int, owner: str, mint: str, raw: int, dec: int = 6) -> dict[str, Any]:
    return {"accountIndex": idx, "owner": owner, "mint": mint, "uiTokenAmount": {"amount": str(raw), "decimals": dec}}


def test_sol_send_excludes_fee_and_swap_has_both_legs() -> None:
    send = tx("s1", [W, X], [10_000_000_000, 0], [8_999_995_000, 1_000_000_000], programs=["11111111111111111111111111111111"])
    moves, txs = normalize(SOL, W, [send], {})
    [m] = moves
    assert m.amount == Decimal("-1") and txs["s1"].gas_fee == Decimal("0.000005")
    swap = tx("s2", [W, "WATA111111111111111111111111111111111111111"], [2_000_000_000, 0], [999_995_000, 0],
              programs=["ComputeBudget111111111111111111111111111111", JUP],
              pre_tok=[tok(1, W, USDC, 0)], post_tok=[tok(1, W, USDC, 150_000_000)])
    moves, txs = normalize(SOL, W, [swap], {USDC: "USDC"})
    assert {(m.symbol, m.amount) for m in moves} == {("SOL", Decimal("-1")), ("USDC", Decimal("150"))}
    assert main_program(swap) == JUP and txs["s2"].tx_to == JUP


def test_received_tokens_and_failed_tx() -> None:
    recv = tx("r1", [X, "WATA111111111111111111111111111111111111111"], [5_000_000_000, 2_039_280], [4_999_995_000, 2_039_280],
              pre_tok=[tok(1, W, USDC, 0)], post_tok=[tok(1, W, USDC, 5_000_000)])
    moves, txs = normalize(SOL, W, [recv], {USDC: "USDC"})
    assert [(m.symbol, m.amount) for m in moves] == [("USDC", Decimal("5"))] and txs["r1"].tx_from == X
    fail = tx("f1", [W], [1_000_000, ], [995_000], err={"InstructionError": [0, "Custom"]})
    moves, txs = normalize(SOL, W, [fail], {})
    assert moves == [] and txs["f1"].is_error and txs["f1"].gas_fee == Decimal("0.000005")


def test_stake_account_discovery_and_epoch_rewards() -> None:
    from decimal import Decimal

    from loledger.adapters.solana.fetch import STAKE_PROGRAM, stake_accounts
    from loledger.adapters.solana.normalize import stake_reward_movements
    from loledger.config import load_settings
    from loledger.rules import RuleContext, classify_group
    from loledger.registry import load_registry

    w, acct = "Wa11et1111111111111111111111111111111111111", "StakeAcct111111111111111111111111111111111"
    tx = {"meta": {}, "transaction": {"message": {"instructions": [
        {"program": "system", "parsed": {"type": "createAccount",
                                         "info": {"source": w, "newAccount": acct, "owner": STAKE_PROGRAM}}},
        {"program": "stake", "parsed": {"type": "delegate", "info": {"stakeAccount": acct, "stakeAuthority": w}}},
        {"program": "stake", "parsed": {"type": "delegate", "info": {"stakeAccount": "NotMine", "stakeAuthority": "x"}}},
    ]}}}
    assert stake_accounts(w, [tx]) == [acct]
    chain = load_settings().chains["Solana"]
    moves, txs = stake_reward_movements(chain, acct, [(600, 157_396_733, 1_700_000_000)])
    assert moves[0].amount == Decimal("0.157396733") and moves[0].wallet == acct
    ctx = RuleContext(chain=chain, wallets={w, acct}, registry=load_registry("Solana", {}))
    rows = classify_group(acct, txs[moves[0].tx_hash], moves, ctx)
    assert [(r.classification.value, r.subtype) for r in rows] == [("OTHER", "staking_reward")]


class _Rpc:
    """Fake SolanaClient.rpc: records calls; a reward is 1000 + len(account name); live lamports per account."""

    def __init__(self, live: dict[str, int | None] | None = None) -> None:
        self.calls: list[tuple[str, Any]] = []
        self.live = live or {}

    def __call__(self, method: str, params: list[Any]) -> Any:
        self.calls.append((method, params[0]))
        if method == "getInflationReward":
            return [{"amount": 1000 + len(a), "effectiveSlot": 1} for a in params[0]]
        if method == "getMultipleAccounts":
            return {"value": [None if self.live.get(a) is None else {"lamports": self.live[a]} for a in params[0]]}
        raise AssertionError(method)


def _client(store: Any, rpc: _Rpc) -> Any:
    from loledger.adapters.solana.fetch import SolanaClient

    c = SolanaClient(load_settings(None).chains["Solana"], store)
    c.rpc = rpc  # type: ignore[method-assign]
    return c


def test_reward_cache_is_per_account_and_old_set_entries_are_split() -> None:
    from loledger.store import Store

    store = Store(":memory:")
    # the old layout: one entry per (epoch, sorted set of accounts), answers in that order
    store.put_raw("solana-rpc", "getInflationReward", {"epoch": 500, "accounts": ["Aaa", "Bbb"]},
                  [{"amount": 7, "effectiveSlot": 1}, None])
    rpc = _Rpc()
    c = _client(store, rpc)
    assert c.inflation_rewards(["Bbb"], 500, final=True) == [None]  # a subset: answered from the split cache
    assert c.inflation_rewards(["Aaa"], 500, final=True) == [{"amount": 7, "effectiveSlot": 1}]
    assert rpc.calls == []
    assert store.get_raw("solana-rpc", "getInflationReward", {"epoch": 500, "accounts": ["Aaa", "Bbb"]}) is None
    # a new account in a cached epoch: only it is asked for, and the order of the answer follows the request
    assert c.inflation_rewards(["Ccc", "Aaa"], 500, final=True) == [{"amount": 1003, "effectiveSlot": 1},
                                                                     {"amount": 7, "effectiveSlot": 1}]
    assert rpc.calls == [("getInflationReward", ["Ccc"])]
    c.inflation_rewards(["Aaa", "Ccc"], 500, final=True)
    assert len(rpc.calls) == 1
    c.inflation_rewards(["Aaa"], 900, final=False)  # the running epoch: never cached
    c.inflation_rewards(["Aaa"], 900, final=False)
    assert len(rpc.calls) == 3


def test_closed_and_paused_stake_accounts_are_not_refetched(monkeypatch: Any) -> None:
    from loledger import cli
    from loledger.adapters.solana import fetch
    from loledger.config import WalletSpec
    from loledger.store import Store

    chain = load_settings(None).chains["Solana"]
    store = Store(":memory:")
    rpc = _Rpc(live={"OPEN1": 5_000_000})  # CLOSED1 no longer exists; PAUSE1 is open but paused
    rpc.live["PAUSE1"] = 2_000_000
    fetched: list[str] = []
    def history(self: Any, a: str) -> list[Any]:
        fetched.append(a)
        return []

    monkeypatch.setattr(fetch.SolanaClient, "history", history)
    monkeypatch.setattr(fetch, "stake_accounts", lambda w, h: ["CLOSED1", "OPEN1", "PAUSE1"])
    monkeypatch.setattr(fetch.SolanaClient, "rpc", lambda self, m, p: rpc(m, p))
    monkeypatch.setattr(cli, "_solana_stake_rewards", lambda client, hist, closed=None: {})
    monkeypatch.setattr(fetch, "resolve_symbols", lambda store, mints: {})
    ws = [WalletSpec("PARENT", chain, "Main")]
    cli._fetch_solana(chain, ws, store, {"PAUSE1"})
    assert fetched == ["PARENT", "CLOSED1", "OPEN1"]  # closed: fetched once more, to have its full history
    fetched.clear()
    cli._fetch_solana(chain, ws, store, {"PAUSE1"})
    assert fetched == ["PARENT", "OPEN1"]  # closed and already fetched since: skipped from now on
    state: dict[str, Any] = {a: store.get_raw("txclass", "solana_stake_state", {"account": a})
                             for a in ("CLOSED1", "OPEN1", "PAUSE1")}
    assert (state["CLOSED1"]["lamports"], state["CLOSED1"]["closed_synced"]) == (None, True)
    assert state["PAUSE1"]["lamports"] == 2_000_000  # recorded for the Accounts page even though not fetched
    rpc.live["CLOSED1"] = 1  # funded again: open, fetched again
    fetched.clear()
    cli._fetch_solana(chain, ws, store, set())
    assert fetched == ["PARENT", "CLOSED1", "OPEN1", "PAUSE1"]


def test_a_failed_wallet_fetch_keeps_its_stored_stake_accounts(monkeypatch: Any) -> None:
    from loledger import cli
    from loledger.adapters.solana import fetch
    from loledger.config import WalletSpec
    from loledger.store import Store

    chain = load_settings(None).chains["Solana"]
    store = Store(":memory:")
    store.put_raw("txclass", "solana_stake_accounts", {"wallet": "PARENT"}, ["OPEN1"])
    rpc = _Rpc(live={"OPEN1": 5_000_000})
    fetched: list[str] = []
    def history(self: Any, a: str) -> list[Any]:
        if a == "PARENT":
            raise TimeoutError("The read operation timed out")
        fetched.append(a)
        return []

    monkeypatch.setattr(fetch.SolanaClient, "history", history)
    monkeypatch.setattr(fetch.SolanaClient, "rpc", lambda self, m, p: rpc(m, p))
    monkeypatch.setattr(cli, "_solana_stake_rewards", lambda client, hist, closed=None: {})
    monkeypatch.setattr(fetch, "resolve_symbols", lambda store, mints: {})
    cli._fetch_solana(chain, [WalletSpec("PARENT", chain, "Main")], store, set())
    assert store.get_raw("txclass", "solana_stake_accounts", {"wallet": "PARENT"}) == ["OPEN1"]
    assert fetched == ["OPEN1"]  # its stake accounts are still synced


def test_missing_slot_in_long_term_storage_is_retried() -> None:
    import pytest

    from loledger.adapters.solana.fetch import _check
    from loledger.http import TransientError

    with pytest.raises(TransientError):
        _check({"error": {"code": -32009, "message": "Slot 456192000 was skipped, or missing in long-term storage"}})
    with pytest.raises(RuntimeError):
        _check({"error": {"code": -32602, "message": "Invalid param"}})
