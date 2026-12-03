"""NFTs held (spam left out) and the metadata/image cache."""

from __future__ import annotations

import json
from pathlib import Path

from loledger.config import load_settings
from loledger.web import nfts

S = load_settings(None)
HEAD = "chain,date_utc,wallet,wallet_label,token,token_address,amount,classification,subtype\n"
POAP = "0x22c1f6050e56d2876009903609a2cc3fef83b415"
W = "0x" + "a" * 40


def test_held_nfts_net_of_transfers_with_spam_only_counted(tmp_path: Path) -> None:
    p = tmp_path / "classified.csv"
    p.write_text(HEAD
                 + f"Gnosis,2022-09-22 10:00:00,{W},Main,POAP,{POAP}:1234567,1,OTHER,airdrop\n"
                 + f"Ethereum,2024-01-06 10:00:00,{W},Main,ENS,0x{'d' * 40}:42,1,SWAP,market\n"
                 + f"Ethereum,2024-02-01 10:00:00,{W},Main,ENS,0x{'d' * 40}:42,-1,TRANSFER,to_eoa\n"   # sold on
                 + f"Polygon,2023-01-01 10:00:00,{W},Main,$1000 USDC,0x{'e' * 40}:1,1,OTHER,spam_nft\n"
                 + f"Polygon,2023-01-02 10:00:00,{W},Main,Voucher,0x{'f' * 40}:7,1,OTHER,spam_nft\n"
                 + f"Polygon,2023-01-03 10:00:00,{W},Main,Voucher,0x{'f' * 40}:7,-1,OTHER,spam_nft\n"  # burnt
                 + f"Solana,2023-01-01 10:00:00,Sol1,Sol,X,0x{'1' * 40}:1,1,TRANSFER,from_eoa\n"     # not EVM
                 + f"Ethereum,2024-01-06 10:00:00,{W},Main,USDC,0x{'2' * 40},5,TRANSFER,from_eoa\n")  # a token
    held, spam = nfts.held(p, S)
    assert [(n.chain, n.token_id, n.how, n.wallets) for n in held] == [
        ("Gnosis", "1234567", "airdrop", [(f"Gnosis|{W}", "Main")])]
    assert spam == 1  # only spam still held is counted
    assert held[0].explorer == f"https://gnosisscan.io/nft/{POAP}/1234567"
    assert nfts.held(p, S, account=f"Ethereum|{W}") == ([], 0)


def test_metadata_is_read_once_from_the_cache_and_keys_are_checked(tmp_path: Path) -> None:
    n = nfts.Nft("Gnosis", POAP, "1234567", "POAP")
    cache = tmp_path / nfts.CACHE
    cache.mkdir(parents=True)
    (cache / f"{n.key}.json").write_text(json.dumps({"name": "Merge", "image": f"{n.key}.png", "error": ""}))
    assert nfts.metadata(tmp_path, S, n)["name"] == "Merge"  # no network: answered from the cache
    assert nfts.safe_key(n.key) and not nfts.safe_key("../../etc-passwd")
    nfts.forget(tmp_path, n.key)
    assert not list(cache.iterdir())


def test_ipfs_and_data_links_and_image_sniffing() -> None:
    assert nfts._url("ipfs://Qm123/meta.json") == "https://ipfs.io/ipfs/Qm123/meta.json"
    assert nfts._url("ipfs://ipfs/Qm123") == "https://ipfs.io/ipfs/Qm123"
    assert nfts._data_uri('data:application/json;utf8,{"name":"x%20y"}') == (b'{"name":"x y"}', "application/json")
    assert nfts._sniff(b"\x89PNG\r\n") == "png" and nfts._sniff(b"<svg xmlns=''>") == "svg"
    assert nfts._sniff(b"<html><script>") == ""  # not a picture: refused


def test_links_to_retired_poap_pages_are_dropped() -> None:
    assert nfts.live_link("https://app.poap.xyz/token/1234567") == ""  # now only redirects to poap.xyz
    assert nfts.live_link("https://example.org/nft/1") == "https://example.org/nft/1"
    assert nfts.live_link("javascript:alert(1)") == ""
