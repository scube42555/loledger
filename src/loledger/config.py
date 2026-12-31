"""Settings loading: chain configuration from settings.yaml, secrets from the environment / .env."""

from __future__ import annotations

import csv
import json
import logging
import os
import re
import time
import zlib
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, datetime
from importlib import resources
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

ROUTESCAN_URL = "https://api.routescan.io/v2/network/mainnet/evm/{chain_id}/etherscan/api"
ETHERSCAN_URL = "https://api.etherscan.io/v2/api"
KOIOS_URL = "https://api.koios.rest/api/v1"

log = logging.getLogger(__name__)


class ConfigError(Exception):
    pass


def display_address(a: str) -> str:
    """How to show an address: EVM ones in EIP-55 checksum case (internally they are lower-cased), others as is."""
    if len(a) == 42 and a[:2].lower() == "0x" and all(c in "0123456789abcdefABCDEF" for c in a[2:]):
        from eth_utils.address import to_checksum_address

        return str(to_checksum_address(a))
    return a


def norm_address(a: object) -> str:
    """EVM (0x…) addresses are compared lower-cased; base58/bech32 ones (Solana, Bitcoin) are case-sensitive."""
    s = str(a).strip()
    return s.lower() if s.lower().startswith("0x") else s


@dataclass(frozen=True, slots=True)
class ChainConfig:
    name: str
    kind: str  # "evm" | "cardano"
    aliases: tuple[str, ...]
    chain_id: int | None
    native_symbol: str
    native_decimals: int
    wrapped_native: str | None
    explorer: str  # "routescan" | "etherscan" | "rpc_logs" (EVM chains without a usable explorer)
    explorer_rps: float
    rpc_url: str | None
    rpc_rps: float
    atomic_reconcile: bool = False  # Avalanche: detect C<->X/P atomic imports/exports
    price_chain: str = ""  # DefiLlama coin prefix, e.g. "avax"
    native_price_id: str = ""  # e.g. "coingecko:avalanche-2"
    rpc_batch: int = 20  # max JSON-RPC calls per batch (free RPC tiers cap this)
    dust_native: str = "0"  # unsolicited native inflows at or below this are spam dust (0 = off)
    history_start: str = "2020-01-01"  # exchanges: earliest day to read
    export: str = ""  # file-based exchanges: export file or folder
    parser: str = ""  # file-based exchanges: parser name (mexc | gemini)
    tz_hours: float = 0.0  # file-based exchanges: hours to subtract to get UTC
    deposit_addresses: tuple[str, ...] = ()  # exchanges: the user's own deposit addresses there
    credit_subtype: str = ""  # exchanges: what bare credits are (user-confirmed), e.g. staking_reward
    beacon_withdrawals: bool = False  # Ethereum: fetch consensus-layer withdrawals (Etherscan only)
    explorer_web: str = ""  # the block explorer's website (EVM: links to an NFT's page, /nft/<contract>/<id>)
    rpc_fallback: tuple[str, ...] = ()  # EVM: RPCs tried in order when rpc_url rate-limits, errors or returns null

    @property
    def explorer_url(self) -> str:
        if self.explorer == "routescan":
            return ROUTESCAN_URL.format(chain_id=self.chain_id)
        if self.explorer == "etherscan":
            return ETHERSCAN_URL
        if self.explorer == "koios":
            return KOIOS_URL
        if self.explorer in ("mempool", "blockcypher", "kaspa"):
            return self.explorer
        if self.explorer == "rpc_logs":  # no explorer API: the RPC's eth_getLogs (adapters/evm/logs.py)
            return self.rpc_url or ""
        raise ConfigError(f"unknown explorer {self.explorer!r} for chain {self.name}")

    def explorer_api_key(self) -> str | None:
        if self.explorer == "etherscan":
            key = os.environ.get("ETHERSCAN_API_KEY") or None
            if key is None:
                raise ConfigError(
                    f"{self.name} uses the Etherscan API but ETHERSCAN_API_KEY is not set (.env)"
                )
            return key
        if self.explorer == "koios":
            return os.environ.get("KOIOS_API_KEY") or None
        return os.environ.get("ROUTESCAN_API_KEY") or None


@dataclass(frozen=True, slots=True)
class Settings:
    db_path: Path
    chains: dict[str, ChainConfig]
    matching: dict[str, Any] = field(default_factory=dict)

    def resolve_chain(self, value: str) -> ChainConfig:
        v = value.strip().lower()
        for chain in self.chains.values():
            if v == chain.name.lower() or v in chain.aliases or v == str(chain.chain_id):
                return chain
        raise ConfigError(f"unknown chain {value!r}; known: {', '.join(self.chains)}")


def _chain_from_dict(name: str, d: dict[str, Any]) -> ChainConfig:
    return ChainConfig(
        name=name,
        kind=str(d["kind"]),
        aliases=tuple(str(a).lower() for a in d.get("aliases", [])),
        chain_id=int(d["chain_id"]) if d.get("chain_id") is not None else None,
        native_symbol=str(d["native_symbol"]),
        native_decimals=int(d.get("native_decimals", 18)),
        wrapped_native=str(d["wrapped_native"]).lower() if d.get("wrapped_native") else None,
        explorer=str(d.get("explorer", "")),
        explorer_rps=float(d.get("explorer_rps", 2)),
        rpc_url=d.get("rpc_url"),
        rpc_rps=float(d.get("rpc_rps", 4)),
        atomic_reconcile=bool(d.get("atomic_reconcile", False)),
        price_chain=str(d.get("price_chain", "")),
        native_price_id=str(d.get("native_price_id", "")),
        beacon_withdrawals=bool(d.get("beacon_withdrawals", False)),
        explorer_web=str(d.get("explorer_web", "")).rstrip("/"),
        history_start=str(d.get("history_start", "2020-01-01")),
        export=str(d.get("export", "")),
        parser=str(d.get("parser", "")),
        tz_hours=float(d.get("tz_hours", 0) or 0),
        deposit_addresses=tuple(norm_address(a) for a in d.get("deposit_addresses") or []),
        credit_subtype=str(d.get("credit_subtype", "")),
        rpc_batch=int(d.get("rpc_batch", 20)),
        rpc_fallback=tuple(str(u) for u in d.get("rpc_fallback") or []),
        dust_native=str(d.get("dust_native", "0")),
    )


def load_settings(path: Path | None = None) -> Settings:
    load_dotenv()
    if path is None:
        text = resources.files("loledger").joinpath("settings.yaml").read_text()
    else:
        text = path.read_text()
    raw = yaml.safe_load(text)
    chains = {name: _chain_from_dict(name, d) for name, d in raw["chains"].items()}
    private = Path("exchange_deposits.yaml")  # git-ignored: the user's own deposit addresses per exchange
    if private.exists():
        from dataclasses import replace

        for name, addrs in (yaml.safe_load(private.read_text()) or {}).items():
            if name in chains:
                extra = tuple(norm_address(a) for a in addrs or [])
                chains[name] = replace(chains[name], deposit_addresses=chains[name].deposit_addresses + extra)
    return Settings(db_path=Path(raw.get("db_path", "data/txclass.sqlite")), chains=chains,
                    matching=dict(raw.get("matching") or {}))


@dataclass(frozen=True, slots=True)
class WalletSpec:
    address: str  # lowercased for EVM
    chain: ChainConfig
    label: str
    gift: bool = False  # label says "Gift": a recipient of the user's gifts, not one of the user's wallets
    inactive: bool = False  # Status column says inactive: skipped by full syncs, its stored history still used
    # Gifted column (a Gift wallet only): the user held it (keys and all) until this moment (unix seconds), so it is
    # one of the user's wallets until then; everything in it is given away at that moment, and sends after are gifts
    gifted: int | None = None


GIFT_LABEL = re.compile(r"\bgift\b", re.IGNORECASE)
INACTIVE = "inactive"  # what the web app writes in addresses.csv's Status column
INACTIVE_STATUSES = frozenset({INACTIVE, "deprecated", "archived", "retired", "dormant"})


def is_inactive(status: str) -> bool:
    """addresses.csv Status: an inactive wallet isn't fetched unless named (`--only <address>`)."""
    return status.strip().lower() in INACTIVE_STATUSES


SYNC_FILE = "sync.yaml"  # git-ignored: sub-accounts (Solana stake accounts) the user paused from syncing


def load_paused(root: Path = Path(".")) -> set[str]:
    """Addresses of sub-accounts not listed in addresses.csv (e.g. Solana stake accounts) that syncs skip:
    `paused:` in sync.yaml. Listed wallets are paused with addresses.csv's Status column instead."""
    p = root / SYNC_FILE
    if not p.exists():
        return set()
    d = yaml.safe_load(p.read_text()) or {}
    return {str(a).strip() for a in (d.get("paused") or []) if str(a).strip()}


def save_paused(root: Path, paused: dict[str, str]) -> None:
    """Write sync.yaml: {address: label (written as a comment)}."""
    lines = ["# loledger: sub-accounts (e.g. Solana stake accounts found under a wallet) that syncs skip.",
             "# Edited by the Accounts page (⏸ / ▶); their stored history is still used.", "paused:"]
    lines += [f"  - {a}" + (f"  # {lab}" if lab else "") for a, lab in sorted(paused.items(), key=lambda x: x[1])]
    (root / SYNC_FILE).write_text("\n".join(lines if paused else lines[:2] + ["paused: []"]) + "\n")


SYNC_TIMES = "data/sync_times.json"  # when each account was last fetched (the Accounts page's "Last synced")


def sync_key(chain: str, kind: str, address: str) -> str:
    """An account's key in sync_times.json: chain|address (EVM lower-cased), or an exchange's name alone."""
    return f"{chain}|{address.lower() if kind == 'evm' else address}" if address else chain


def load_sync_times(root: Path = Path(".")) -> dict[str, int]:
    p = root / SYNC_TIMES
    try:
        return {str(k): int(v) for k, v in json.loads(p.read_text()).items()} if p.exists() else {}
    except (OSError, ValueError, AttributeError):
        return {}


def mark_synced(keys: list[str], root: Path = Path("."), at: int | None = None) -> None:
    """Record that these accounts (sync_key) were fetched now."""
    if not keys:
        return
    cur = load_sync_times(root)
    now = int(time.time()) if at is None else at
    cur.update({k: now for k in keys})
    p = root / SYNC_TIMES
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(cur, indent=1, sort_keys=True))
    tmp.replace(p)


def split_gifts(ws: list[WalletSpec]) -> tuple[list[WalletSpec], list[WalletSpec]]:
    """(own wallets, gift recipients). Gift recipients are never fetched or counted as the user's funds;
    sends to them are classified as gifts. A Gift wallet with a Gifted date is in both: the user's own until then
    (fetched and classified), a recipient after."""
    return [w for w in ws if not w.gift or w.gifted is not None], [w for w in ws if w.gift]


def parse_gifted(v: str) -> int | None:
    """addresses.csv Gifted: a date (the wallet was handed over at the end of that day, UTC) or an ISO date-time
    (UTC unless it gives an offset). Blank = None."""
    v = v.strip()
    if not v:
        return None
    try:
        if len(v) == 10:
            d = datetime.strptime(v, "%Y-%m-%d").replace(tzinfo=UTC)
            return int(d.timestamp()) + 86399
        d = datetime.fromisoformat(v)
        return int((d if d.tzinfo else d.replace(tzinfo=UTC)).timestamp())
    except ValueError:
        raise ConfigError(f"Gifted {v!r} is not a date (YYYY-MM-DD) or ISO date-time") from None


def load_wallets(path: Path, settings: Settings, chain_override: str | None = None) -> list[WalletSpec]:
    """Read addresses.csv. Columns (case-insensitive): address (required), chain, label, status ("inactive"),
    gifted (a Gift wallet the user held until that date: see WalletSpec.gifted)."""
    with path.open(newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames is None:
            raise ConfigError(f"{path} is empty")
        cols = {c.strip().lower(): c for c in reader.fieldnames}
        if "address" not in cols:
            raise ConfigError(f"{path} needs an 'Address' column; found {reader.fieldnames}")
        wallets: list[WalletSpec] = []
        seen: set[tuple[str, str]] = set()
        unsupported: Counter[str] = Counter()
        for row in reader:
            addr = (row.get(cols["address"]) or "").strip()
            if not addr:
                continue
            chain_name = chain_override or (row.get(cols["chain"], "") if "chain" in cols else "")
            if not chain_name:
                raise ConfigError(f"no chain for {addr}: add a Chain column or pass --chain")
            try:
                chain = settings.resolve_chain(chain_name)
            except ConfigError:
                unsupported[chain_name.strip()] += 1  # e.g. Kaspa: no adapter yet; skip, don't abort
                continue
            if chain.kind == "evm":
                if not (addr.startswith("0x") and len(addr) == 42):
                    raise ConfigError(f"{addr!r} is not an EVM address (chain {chain.name})")
                addr = addr.lower()
            elif chain.kind == "injective" and addr.startswith("0x") and len(addr) == 42:
                addr = evm_to_bech32(addr, "inj")  # same key: Injective accounts are Ethereum-style (eth_secp256k1)
            label = (row.get(cols["label"], "") if "label" in cols else "").strip()
            if chain.kind == "cardano" and not addr.startswith(("addr1", "stake1")):
                if not is_byron_address(addr):
                    raise ConfigError(f"{addr!r} is not a mainnet Cardano address (addr1…, stake1…, or Byron Ae2…/DdzFF…)")
                if not GIFT_LABEL.search(label):
                    raise ConfigError(f"{addr!r} is a Byron address: it can be listed only as a Gift recipient "
                                      "(loledger reads Cardano wallets by stake key, which Byron addresses don't have)")
            if (chain.name, addr) in seen:
                continue
            seen.add((chain.name, addr))
            status = (row.get(cols["status"], "") if "status" in cols else "") or ""
            gift = bool(GIFT_LABEL.search(label))
            gifted = parse_gifted((row.get(cols["gifted"], "") if "gifted" in cols else "") or "")
            if gifted is not None and not gift:
                raise ConfigError(f"{addr}: a Gifted date needs a Gift label (the wallet's recipient)")
            if gifted is not None and chain.kind == "cardano" and is_byron_address(addr):
                raise ConfigError(f"{addr}: a Byron address can't be fetched, so it can't have a Gifted date")
            wallets.append(WalletSpec(address=addr, chain=chain, label=label, gift=gift, inactive=is_inactive(status),
                                      gifted=gifted))
    for name, n in unsupported.items():
        log.warning("skipping %d row(s) for chain %r: no adapter (supported: %s)", n, name, ", ".join(settings.chains))
    return wallets


_BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def _cbor_head(b: bytes, i: int) -> tuple[int, int, int]:
    """(major type, argument, next index) of the CBOR item head at b[i]."""
    major, info = b[i] >> 5, b[i] & 0x1F
    if info < 24:
        return major, info, i + 1
    n = {24: 1, 25: 2, 26: 4, 27: 8}.get(info)
    if n is None or i + 1 + n > len(b):
        raise ValueError("bad CBOR head")
    return major, int.from_bytes(b[i + 1:i + 1 + n], "big"), i + 1 + n


def is_byron_address(addr: str) -> bool:
    """A mainnet Cardano Byron address (Icarus Ae2…, Daedalus DdzFF…): base58 CBOR [#24(payload), crc32(payload)]."""
    if not addr.startswith(("Ae2", "DdzFF")) or any(c not in _BASE58 for c in addr):
        return False
    n = 0
    for c in addr:
        n = n * 58 + _BASE58.index(c)
    b = n.to_bytes((n.bit_length() + 7) // 8, "big")
    try:
        major, count, i = _cbor_head(b, 0)
        tag_major, tag, i = _cbor_head(b, i)
        str_major, size, i = _cbor_head(b, i)
        payload = b[i:i + size]
        crc_major, crc, end = _cbor_head(b, i + size)
    except (ValueError, IndexError):
        return False
    return ((major, count, tag_major, tag, str_major, crc_major) == (4, 2, 6, 24, 2, 0) and len(payload) == size
            and end == len(b) and zlib.crc32(payload) == crc)


_BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"


def evm_to_bech32(addr: str, hrp: str) -> str:
    """0x… account bytes -> bech32 (BIP-173) address with the given prefix, e.g. Injective's inj1…."""
    acc = bits = 0
    data: list[int] = []
    for b in bytes.fromhex(addr[2:]):
        acc, bits = (acc << 8) | b, bits + 8
        while bits >= 5:
            bits -= 5
            data.append((acc >> bits) & 31)
    if bits:
        data.append((acc << (5 - bits)) & 31)
    values = [ord(x) >> 5 for x in hrp] + [0] + [ord(x) & 31 for x in hrp] + data + [0] * 6
    chk = 1
    for v in values:
        top = chk >> 25
        chk = (chk & 0x1FFFFFF) << 5 ^ v
        for i, g in enumerate((0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3)):
            chk ^= g if (top >> i) & 1 else 0
    chk ^= 1
    return hrp + "1" + "".join(_BECH32[d] for d in data + [(chk >> 5 * (5 - i)) & 31 for i in range(6)])
