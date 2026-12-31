# CLAUDE.md

Guide for working on **loledger** ("Loledger by Scube"). It fetches the user's full on-chain and exchange
history, classifies every token movement, runs a cost-basis engine, and produces IRS tax forms plus a local
web app. User-facing docs (setup, private files, commands, output columns) live in `README.md`. This file
covers how the code fits together and the rules to keep when changing it.

## Commands

```bash
.venv/bin/pip install -e '.[dev]'
.venv/bin/pytest -q                  # no network: fake transports + hand-built fixtures (tests/fakes.py, tests/fixtures/)
.venv/bin/mypy src tests             # strict; keep it clean
loledger --addresses addresses.csv --out classified.csv    # = `loledger run`: fetch (cache-first) + classify
loledger run --addresses addresses.csv --refresh           # also pick up new activity (tail page of each history)
loledger run --addresses addresses.csv --only OKX          # fetch just this wallet/chain/exchange; the rest from the store
loledger basis | tax --year 2025 | serve | verify | reconcile | compare --coinledger <csv>
```

- Run everything from the project root. `overrides.yaml`, `manual.yaml`, `tax_profile.yaml`, `data/` and
  `exports/` are all resolved relative to the working directory.
- `python -m loledger.cli …` is the same as the `loledger` script. The web app's sync uses it.
- Never commit the user's data. `addresses.csv`, `overrides.yaml`, `manual.yaml`, `tax_profile.yaml`,
  `exchange_deposits.yaml`, `classified*`, `basis/`, `tax/`, `exports/` and `data/` are gitignored and are the
  user's real financial records. Change the `*.example.*` samples instead.

## Pipeline

```
fetch ──► normalize ──► rules ──► decode ──► prices ──► match ──► classified.csv ──► costbasis ──► taxforms / web
(cache)   (movements)   (1.0)    (orders)   (USD)      (<1.0)
```

1. **Fetch** (`adapters/<chain>/fetch.py`): every API response is cached in SQLite (`data/txclass.sqlite`,
   `store.py`), so re-runs make no network calls. `--refresh` re-fetches only the newest page.
   - **EVM:** Routescan/Etherscan account lists plus an RPC receipt per tx. A full page is cut before its last
     block, so no rows are lost or duplicated even though the explorer gives no log index.
     RPC calls (`RpcClient`) go to `rpc_url`, then each `rpc_fallback` node for the keys still unanswered (null =
     pruned, or an error); a node that stays rate-limited/unreachable is dropped for the rest of the run.
     Chains with no usable free explorer (Gnosis) use `explorer: rpc_logs` (`adapters/evm/logs.py`): the token
     transfers come from the RPC's own eth_getLogs (Transfer / TransferSingle / TransferBatch to or from the wallet),
     shaped as tokentx / tokennfttx / token1155tx rows and cached with the block read through (refresh reads only
     newer blocks). Plain native transfers and the wallet's token-less sends aren't visible (warned if nonce > 0).
   - **Avalanche atomic C↔P/X imports/exports** (`adapters/evm/atomic.py`): found by comparing computed
     balances against `balancehistory` and bisecting to the exact block.
   - **Cardano:** Koios `account_txs` + `tx_info` + `datum_info`. A wallet is a stake key; addr1 rows resolve
     to it. An address with no stake key (enterprise, or a script such as a 2-of-2 bridge lock) is a wallet of its own,
     fetched by `address_txs` (`fetch.is_stake`); its outputs are its funds even when the payment part is a script,
     and when a key wallet signs and pays the fee for spending it, that fee comes off the signer's leg, not the lock's. Partial-fill txs that never pay the wallet are found by walking back from the final fill.
   - **Solana:** each wallet's stake accounts are found in its history (`stake_accounts`, cached per wallet as
     `solana_stake_accounts`) and fetched as accounts of their own, with per-epoch inflation rewards. Don't list
     them in addresses.csv. Rewards of completed epochs are cached per (epoch, stake account)
     (`getInflationReward/account`), so any subset of accounts hits the cache. One `getMultipleAccounts` call per
     sync records each stake account's state (`solana_stake_state`: lamports, None = closed). A closed account that
     was already fetched after closing is skipped, as is one paused in `sync.yaml`; funding it again reopens it.
   - **Other chains:** Sui, Algorand, Injective, Hedera, Chia, and UTXO chains (Bitcoin, Doge, Kaspa).
   - **Cosmos SDK chains** (`adapters/cosmos/`, per-chain `PROFILES` in `fetch.py`): Cosmos Hub and dYdX.
     dYdX's archive (Polkachu) allows tx search by address. Its Ethereum-bridge credits have no tx: they are rebuilt
     from the proposer's MsgAcknowledgeBridges (listed by full hash in `exports/dydx/transactions.csv`) at
     ack height + `delay_blocks`, as `bridge:<event id>`. Unbonding completions are booked only once their
     completion time has passed.
     Cosmos Hub: public nodes prune history and the CryptoCrew archive node has address
     search disabled. So the wallet's txs come from `exports/cosmos/transactions.csv` (height + the explorer's
     shortened hash). Each is resolved by hashing the block's txs (RPC `/block`), then fetched with REST GetTx.
     Both SDK result layouts are converted (per-message `logs` ≤ 0.47; flat events with `msg_index` ≥ 0.50) and
     fed to the Cosmos SDK normalizer shared with Injective (`adapters/injective/normalize.py`, parameterized
     by native denom). IBC receipts are relayed by third parties: the counterparty becomes `ibc:<sender>`, and
     the relayer's memo is kept out of the spam rule's `note`.
   - **Exchanges** (`adapters/exchange/`): Crypto.com through its API (keys in `.env`). MEXC, Gemini, OKX,
     Binance.US and Coinbase through export files under `exports/` (paths and parsers in `settings.yaml`).
     These aren't listed in addresses.csv.
     - **OKX** also reads its API (`okx.py`, us.okx.com by default; a key only works on the OKX site it was made
       on). The API keeps about 3 months, so fetched bills accumulate in the store by bill id. They are shaped
       like export rows and merged in `files.parse_okx` (bill ids match the exports; API rows win, carrying the
       on-chain tx hash and withdrawal fee).
     - **Gemini** also reads its API (`gemini.py`, read-only Auditor key). The export stays the base. API
       trades (`/v1/mytrades`, all pairs since a timestamp) and transfers (`/v1/transfers`, including internal
       "Staking Yield" credits) are fetched from a few days before the newest known record and accumulated in the
       store. `files.parse_gemini` adds only those the export lacks: trades by tid (= the export's Trade ID),
       transfers by (ms timestamp, currency, amount). Live USD can differ by cents, because the export rounds
       amounts for display.
     - **Binance.US** also reads its API (`binanceus.py`, read-only key). Its export has no on-chain details, so
       `files.parse_binanceus` fills each export transfer (same coin and amount, nearest within 6 h) with the API's
       network, address and tx id, and adds completed transfers and trade fills (by order id) the export lacks. Records
       accumulate in the store. USD pairs were delisted in 2023 and return no fills, so the export stays the base.
     - **Overlapping export files must never double count.** Merge by the exchange's row id where one exists
       (OKX bill id, Binance.US Transaction_Id). Otherwise use `files.merge_rows`: identical rows within one file
       are separate records, and across files a record counts as often as the file with the most copies has it.
       Keep this rule for every new export parser.
2. **Normalize** (`adapters/<chain>/normalize.py`): one signed leg per asset and counterparty, from the
   wallet's point of view (`model.py`: `Movement`, `TxContext`).
   - **EVM:** wrap and unwrap legs come from WETH9 events.
   - **Cardano:** a tx a wallet signed but that was stored by another wallet's fetch (past the signer's own cached
     `account_txs`, `KoiosClient.cached_through`) is classified `OTHER/awaiting_sync` (fee only) until the signer syncs.
     Also: an output belongs to the wallet only if its payment part is a key. Legs are netted per
     counterparty, and fee, deposit, reward and mint legs are added so every tx reconciles exactly.
3. **Rules** (`rules.py`): deterministic, confidence 1.0, applied in order: failed → spam → wrap → yield → LP
   → swap / signed-order fill → escrow order → transfer, bridge, airdrop or claim.
   Spam includes a fake send: an unregistered ERC-20 the wallet never received (`RuleContext.held`) leaving it in a tx
   it didn't send (a real token can be pulled by an approved spender, but only one the wallet holds).
   Cross-wallet passes after them (`cli.cmd_run`): `link_same_tx_internal` (an amount sent that lands in another
   listed wallet in the same tx), `link_own_sponsor` (an own wallet really loses a coin to another own wallet that
   booked it from someone else, e.g. the min-ADA a sponsor wallet put into a Cardano airdrop claim; a coin the
   sponsor only passed through stays as booked), and, once exchange deposits are linked, `mark_account_rent`
   (Solana: native sent with a token to the same counterparty = rent for its new token account, a fee; Cardano: min-ADA
   sent with a token to an exchange deposit address, which credits only the token = `deposit_min_ada`, a fee).
4. **Decode** (`decode/`): order lifecycles.
   - **EVM** (`evm_orders.py`): KyberSwap by order hash, Gelato through the per-order vault.
   - **Cardano** (`cardano_orders.py`, `cardano_datums.py`): linked exactly by which tx spends the order
     UTxO. Datums are decoded for MuesliSwap, Minswap V1/V2, Spectrum and VyFi.
   - **Sui** (`sui_orders.py`): DeepTrade limit orders (escrow per order id; settled by the owner's/keeper's cancel,
     a keeper's flash-loan fill, or a later claim of a partial fill's target). DeepBook v3 balance managers
     (`adapters/sui/deepbook.py`) are accounts of their own (`Sui|<bm>`, labelled "DeepBook account · <wallet>"):
     coins the wallet moves in/out (BalanceEvent) are transfers between own accounts (`to_/from_balance_manager`,
     the BM side `balance_manager`; a DeepTrade front-end charge beyond the deposit is a `dex_fee`), and every fill is
     a SWAP/`deepbook_fill` inside the BM. Maker fills happen in other traders' txs: they are found from the versions of
     the BM's account record in each pool (each version is written by the tx that changed it), whose OrderFilled events
     are cached per digest. The sync also saves the BM's live state (open orders, filled-but-unwithdrawn, idle coins)
     in the store and `data/deepbook_state.json` (shown on the Accounts page). A withdrawal out of a BM is scheduled after
     that second's fills (`Engine.run`), so a deposit/fill/withdraw in one tx books in that order.
     `/deepbook/withdraw?bm=` (linked from the Accounts entry when something is filled-but-unwithdrawn or idle) builds a
     withdraw-everything tx (proof as owner, `pool::withdraw_settled_amounts` per pool, `withdraw_all` per coin, to the
     owner) in the browser with the latest DeepBook package version, simulates it, and has the user's own wallet sign it
     (Wallet Standard; the server holds no key). The browser code is `web/jssrc/deepbook_withdraw.mjs`, bundled with
     pinned versions into `web/static/js/deepbook_withdraw.js` by `scripts/build_js.sh` (rebuild after editing it).
   - **Exchanges** (`exchanges.py`): exchange deposits and withdrawals are linked to wallet txs by tx hash,
     falling back to amount/time/deposit address.
5. **Prices** (`prices.py`, `enrich.py`): DefiLlama, cached per coin per hour. The fallbacks are
   `price_aliases` in the registry and the price implied by the wallet's own fills.
6. **Overrides** (`overrides.py`): user-confirmed facts from `overrides.yaml`, plus gift rules (an
   addresses.csv label containing "Gift" marks a recipient: never fetched, and sends to it are gifts, including an
   exchange withdrawal whose reported destination (`tx.meta["address"]`) is the recipient; its fee row stays a fee).
   A Cardano Byron address (Ae2…/DdzFF…, checksum-validated by `config.is_byron_address`) may be listed only as a gift
   recipient: it has no stake key to fetch by.
   A Gift row with a `Gifted` date (`WalletSpec.gifted`) is a wallet the user held until handing it over: own until then
   (`split_gifts` returns it in both lists; gift rules carry `after:` = that time), and `handover.apply_handover` (in
   `cmd_run`, before prices) drops its and its Solana stake accounts' later rows and adds one gift_sent row per
   account and asset still held (tx `handover:<address>`).
7. **Match** (`match.py`): heuristic pairing of what's still unlinked, always confidence < 1.0, greedy and
   one-to-one. Tuned under `matching:` in `settings.yaml`.
8. **Outputs** (`report.py`, `positions.py`): `classified.csv`, `classified_positions.csv` and
   `classified_summary.md`.

After classification:
- `costbasis.py` holds the lots, disposals, income, transfers between own accounts and the 2025 per-wallet
  allocation. Account key: the exchange name, or `chain|address`. Parked buckets are `escrow:`, `staked:`,
  `deposit:`, `vault:`, `xp-chain:` and `offlist:`.
- `taxforms.py` builds the tax-year view (`build_year`). Exports are registered in the `EXPORTS` list,
  which drives both `loledger tax` and the web download dialog. It fills the official IRS PDFs (downloaded
  once into `data/irs_forms/`). Values are printed as a text layer and the form fields are removed, except
  boxes left empty (`keep` in `_fill_pages`): those stay fillable, so the user can complete the PDF in a viewer.
  The Form 8949 name/SSN header is a single field shared by every page.
- `form1099da.py`: 1099-DA import and reconciliation (stored in `data/1099da/`). `reconcile()["breakdown"]` splits
  the proceeds difference into parts that add up exactly (sales the form doesn't list, rows we lack, units differ,
  proceeds differ, sub-$1 rounding); the tax page and the 1099-DA page show it.
- `pdfforms.py`: generic fillable-PDF filling (`fill`), overlay for forms without fields (SCDOR), and
  `assemble` for mailing packets. `assemble` flattens filled values with qpdf and draws multi-line boxes itself,
  word-wrapped (qpdf would cut them to one line). Boxes left empty stay fillable, named `<part>-<field>`.
  `add_blank_fields` adds fillable boxes to forms that have none (SCDOR), at measured rects (a 4th tuple element n
  makes a text box a comb of n cells). A field named
  `shared_<x>` stays one field across a whole packet (the SSN typed once fills every form). It must not set
  NeedAppearances, or qpdf redraws SC Schedule AMD's barcode field as plain digits.
  - Amended-return packets are built OUTSIDE `src/`, by the user's own gitignored scripts in
    `exports/amended/`: `fill_*.py` (one per form and year, calling `pdfforms.fill`/`overlay`) write the
    parts, then `build_packets.py` assembles them in mailing order. `AMENDMENT_NOTES.md` there explains the
    filings. Look there before changing anything packet-related, and re-run those scripts after changing
    `pdfforms`. They hold the user's personal data, so never copy their contents into tracked files.
- `reconcile.py` checks custody (holdings vs live balances). `coinledger.py` writes the CoinLedger
  comparison report.

## Web app (`loledger serve`, 127.0.0.1 only)

- `web/app.py` holds the routes. `web/data.py` (`AppData`) holds one cost-basis run, live prices (5-minute
  cache) and per-year `TaxYear` caches. Clear `_years[year]` when anything that affects a year changes.
- **Pages:**
  - **Portfolio:** `/portfolio?account=…`. Its NFTs section (`web/nfts.py`) lists ERC-721/1155 held (net of
    classified.csv legs, spam only counted). Each card's metadata and image are fetched on demand from the token's
    tokenURI / uri (chain RPC; ipfs:// via ipfs.io), cached in `data/nft_cache/` (network errors aren't cached), and
    served by `/nfts/<key>/image` with a sandbox CSP. Spam NFTs are never fetched (their links are scam sites).
    The value chart (`/portfolio/history?range=1d|1w|1m|6m|1y|all`, `start`/`end` unix seconds, or `from`/`to` dates;
    `AppData.value_series`; ◀ ▶ and the arrow keys shift the window by its own length, never past now): holdings
    from the engine's end-of-day snapshots (`Result.daily`), ~90 points. Prices come from `data/price_history.sqlite`
    (`web/pricehist.py`: per-coin coverage, only times not yet stored are fetched from DefiLlama; its own file so a
    running sync's write lock never blocks it): daily prices kept for good, and hourly prices for the last
    `HOURLY_DAYS` (older hours deleted), used by ranges of up to a week that lie within that window (1D, 1W). A
    week-or-less range further back gets hourly prices fetched for that view only (`PriceHistory.hourly_past`).
    The last point uses live prices. "Avg monthly taxable" = `AppData.income_stats`: realized gains from the tax years' Form 8949 lines
    (so they follow the proceeds choice, futures P&L included) plus income rows plus imported 1099-DIV/INT (all
    accounts only), by month (last 12 complete months; `all` = every complete month as [month, gains, income,
    dividends + interest], averaged on the page over the period picked).
    Cards link to the token on the chain's explorer (`explorer_web`/nft/<contract>/<id>); the metadata's own link
    shows only when not on a retired site (`nfts.DEAD_HOSTS`: POAP's token pages now redirect to poap.xyz).
  - **Accounts:** `/accounts`, backed by `web/accounts.py`. Wallets are grouped by chain (largest balance first) and read straight
    from addresses.csv, with exchanges listed separately. The Add form appends to addresses.csv. Re-sync
    runs the CLI in a background subprocess, one job at a time (`Syncer`). For one wallet that's
    `fetch --refresh` on `data/sync_one.csv` and then `run`; for all wallets it's `run --refresh`. Then
    `AppData.refresh()` reloads, and the page polls `/accounts/sync/status`. One wallet or exchange syncs with
    `run --only <address|exchange>` (a wallet adds --refresh). Only that one is fetched. Everything else is
    re-classified from the store, which gives the same output as a full run in ~20 s instead of minutes.
    After a one-account sync, `accounts.counterparts` diffs classified.csv against the pre-sync leg keys: new,
    unlinked transfers whose other side is a known account still missing that tx (exchange from a
    `to_/from_exchange:<venue>` subtype, wallet from the counterparty or an exchange row's `withdrawal_address`)
    get a follow-up `run --refresh --only <those>`; repeated on each round's new transfers until a round finds
    nothing. Each account syncs at most once per job (worst case ≈ Sync All). Gifts, unsupported chains, closed
    exchanges are skipped.
    Also queued: the wallet of an `awaiting_sync` row, and for a deposit from an unrecognised sender the exchanges
    with API keys (`accounts.api_exchanges`). Exchanges are also found from payout addresses learned from matched
    withdrawals.
    An on-chain exchange deposit (`deposit_from_chain`, unlinked) names no sender, only its tx hash and network
    (classified.csv `onchain_tx` / `onchain_network`; network missing = the one listed chain where the token is native).
    `senders.Senders` asks that chain who sent it (EVM: tx `from` + Transfer senders in the receipt; Solana: signers;
    Cardano: inputs; cached in the store like any fetch), and the sender, if listed, is synced. Can't look it up (no
    hash, no lookup for the chain, failed): every listed wallet on that chain is synced (`fallback`, follow-ups only).
    An outside sender syncs nothing. The whole-history check uses an offline lookup (cache only, read-only store).
    The Accounts page also runs the same check over the whole history (`accounts.unpaired`, cached per load in
    `AppData.unpaired`; unknown senders excluded) and offers "Sync these accounts" (`Syncer.sync_accounts`).
    A side counts as present by tx hash on any id the wallet uses (Cardano: listed addr1 + stake key) or, for
    chains with a tx id per side (Chia), by a mirror leg (same time, amount, pointing back).
    An exchange withdrawal's destination chain comes from its `withdrawal_network` (`accounts.network_chain`), else
    the one listed chain where the token is native; a network the address isn't listed on is shown but not synced
    (`Gap.sync`). The sync log keeps every line (`SyncJob.status(since)` hands out new ones; `data/last_sync.log`).
    Inactive wallets (addresses.csv `Status` = inactive, toggled by ⏸/▶ through `accounts.set_inactive`, which adds
    the column if missing and rewrites no other cell) are skipped by `cmd_fetch` unless named by address in `--only`
    or `--include-inactive` is given; their stored history is still classified. Their gaps show as `Gap.sync=False`.
    Sub-accounts (Solana stake accounts, `accounts.sub_accounts`, read from the store without network) are listed
    folded under each wallet that controls them, with Open / Closed from the last sync. Their own ⏸ is saved in the
    git-ignored `sync.yaml` (`config.load_paused`/`save_paused`), not addresses.csv. An open one that is not synced
    (paused, or every wallet controlling it inactive) gets a warning chip, also on the folded zero-balance line.
    After every sync job, `accounts.paused_hits` lists the job's new transfers whose other side is a paused account
    (inactive wallet, paused stake account; exchange withdrawals by `withdrawal_address`), except accounts synced in
    that job. They go to `data/sync_alerts.json` and stay on the Accounts page until dismissed (`/accounts/alerts/dismiss`).
    Then, after the reload, the job's new legs still in `Result.unpaired` (`AppData.new_unpaired`, "Unpaired: …") go to
    the log and the same alerts, linked to the Transactions page's Unpaired filter.
    "Last synced" per account: `cmd_fetch` writes `data/sync_times.json` (`config.mark_synced`; wallets only with
    --refresh, since otherwise they come from the cache; exchanges whenever re-read). An account fetched before that
    file existed falls back to its newest cached response naming it (`accounts.last_synced`); Solana, Chia and Cosmos
    histories aren't cached by address, so they show "—" until their next sync.
    A wallet's expanded row also lists what it has locked in DeFi (`AppData.locked`): every parked engine account
    (`costbasis.PARKED`: open orders, stake, vaults, off-list chains) still holding coins, under the account that moved
    the most into it (`Result.parked_from` / `parked_since`, recorded by `Engine.move`), with the order's protocol and
    terms from its ORDER_PLACED rows. Its value is added under the wallet's own ("+ $x locked in DeFi") and to the totals.
    The Portfolio's holder rows show the same funding ("from <wallet>"). An open Gelato order there links to
    `/gelato/cancel?order=gelato:<key>` (`web/reclaim.py`: the cancelOrder arguments from the DepositToken event in the
    placing tx's cached receipt; `static/js/gelato_cancel.js`, plain JS, checks existOrder / vault balance / gas through
    the user's EIP-6963 wallet and has it send the cancel; the server holds no key).
    Gift recipients (addresses.csv "Gift" labels) have their own section, not the chain groups, one entry per person
    (the label minus the word "Gift", so "Aydin Gift" on three chains is one entry), sub-grouped by chain, then each gift sent there
    (`AppData.gifts_by_recipient`, `Result.gifts` matched to the gift_sent leg's counterparty), FMV at the gift and
    the HIFO lots it used (basis + acquired date the recipient carries over).
  - **Transactions:** `/transactions`, backed by `web/transactions.py`. classified.csv + manual.yaml rows are
    grouped into one transaction per (chain, tx, account), given a plain-language type (`kind_of`), and filtered
    server-side from GET params (account, chain, asset, type: each repeatable = any of them, via the checkbox
    dropdowns; date range, USD value, search, spam), 100 per page. Subtype wins over the generic transfer
    classes in `kind_of` (bridges -> Bridge, swap-service legs -> Sent / Received (swap)). `_swap_sides` ties a
    swap service's two sides together by linked tx hash (`Tx.other`, shown under each one's movement); a side on one of
    the user's exchanges is a Withdrawal (swap) or Deposit (swap) instead.
    `/transactions.csv` downloads the filtered set, one row per leg. Built once per load (`AppData.transactions`).
    Each leg shows its cost basis and the lots behind it (quantity, acquired, basis each; `Result.leg_basis`, recorded
    by the engine per (row in classified.csv + manual.yaml as `costbasis.load` reads them, tx) from the lots each
    move/sale/acquisition used; a sale before 2025 uses the universal lots, as filed; fee and gas legs aside). Pieces
    of one lot (same lot id, which splits keep) are merged.
    A leg whose counterparty is one of the user's listed accounts shows its label (`AppData.own_label`; CSV
    `counterparty_label`). Min-ADA and pass-through legs don't set a transaction's type unless they are all it has.
    An unpaired receipt of a token with no price, or worth under a cent (dust, e.g. address poisoning), has a "Mark as
    spam" button (`web/spam.py`, POST
    `/transactions/spam`): it appends a self-contained block to overrides.yaml (chain + tx + wallet + token, direction
    in, subtype `spam_marked`, plus `was_*` = the rows before) and sets the same rows in classified.csv, so no re-run is
    needed. With "Include spam" ticked, a marked row shows "marked spam by you" and Undo (removes the block exactly,
    restores the rows). Refused while a sync runs. The rest of overrides.yaml is never rewritten.
    The Unpaired filter (`unpaired=out|in|any`, sort `unpaired` = largest unpaired part) lists transfers with no other
    side: `Result.unpaired` per leg (row, tx): sends whose lots stayed in transit to the end (-1), receipts booked as
    unknown_source (+1). An exchange withdrawal's counterparty shows its `withdrawal_address` when the export has one.
  - **Spending:** `/spending`, backed by `web/spend.py`. `banking.py` reads `exports/banks/`: BofA eStatement PDFs (folder
    per account, `bofa_account_name`), Amex statement PDFs and activity CSVs (`AMEX`). Text via pypdf layout mode, else
    poppler `pdftotext -layout` (mid-2024 Amex PDFs give pypdf no text). Every PDF must reconcile (opening + lines =
    closing; `Statement.problem` otherwise, shown on the page). Reads are cached per file in `data/bank_statements.json`
    (bump `PARSER` when a parser changes). A download line dated inside a statement's period is dropped (the statement
    has it); identical lines in one statement stay separate. `spending.py` gives each line a kind (spending / income /
    transfer / investing) and category: `spending.yaml` rules, then transfer rules (paying an imported card = transfer),
    then the Amex category (carried to 2024 PDF lines of the same merchant), then `BUILTIN` keyword rules. Before all of
    them: one line's own category/label set on the page (`Rules.lines`, gitignored `spending_lines.yaml` by `BankTxn.key`,
    `sp.save_line`, POST `/spending/line`); a label is also the forecast's merchant key, so tagged lines group together.
    A `merchants:` value may be `{category, label}`; spending.yaml `checks:` (`AmountRule`) matches a check (or `match:` text) by amount range, with a label (a payee a
    check doesn't name). Comments per line (`BankTxn.key`) are in `spending_notes.yaml` (moved from the old `data/spending_notes.json` on first save) (`spend.save_note`, POST
    `/spending/note`); search covers them. A spending.yaml that can't be read shows a notice, never an error page.
    Cash logged on the page goes in `spending_cash.yaml` (`CashEntry`, `spend.add_cash`): a cash expense is spending in its
    category plus an `offset` Item taking the same amount off Cash (ATM withdrawals, already spending), so totals don't
    change; cash received (`received: true`) is income plus an offset adding to Cash. Offsets count but aren't listed. Chart colours
    follow the category's all-time rank (`--s1`..`--s8` in app.css, ordered so stacked neighbours stay apart under colour-blindness: check with the dataviz validator before changing; slot 8 = Other).
    "Coming months" (`spendforecast.py`, `#forecast`): spending lines grouped by `merchant_key` (rule label, else the
    description's first two words minus digit-bearing codes and processors like PAYPAL); `detect_every` reads the
    cadence from the gaps (monthly 3+ charges or 2 equal, quarterly 3+, yearly 2+; failing that, again with only the
    charges within 25% of the median, so a bill with extra payments still repeats). A group is ended once its account
    has lines past the due date + `GRACE` (so undownloaded statements don't end it). The forecast = `typical_spending`
    (last 12 complete months minus every recurring group, ended ones too) + charges due per month for `HORIZON` months
    from next month; months with ≥ `ALERT_MIN` of yearly/quarterly renewals are the page-top heads-up. The user's
    repeat marks (month/quarter/year/none, by merchant key) are in the gitignored `spending_recurring.yaml`
    (`save_mark`; `name:` = your display name, `save_name`; POST `/spending/recurring`); "Seen once" = single Subscriptions charges in 13 months with no mark.
    Same file: `amount:` + `from:` = a known price change (`Recurring.amount_on`), and `added: true` entries = a
    subscription not on a statement yet (`load_added`), forecast from `start` until a spending line matching its name
    (dated from 5 days before) appears; that line's merchant then takes its cadence, so it never counts twice.
- **Other tax documents** (`taxdocs.py`, routes `/tax/<year>/docs…`, `taxdoc.html`): Forms 1099-DIV / 1099-INT added
    on the year's tax page. A PDF (often a consolidated 1099) is read as text and each box picked up by its printed name
    within its form's section (other 1099 sections, detail pages and instructions skipped; the amount may run into the
    box number, "490.961a-"; two forms printed side by side are cut into columns at the widest gap between their
    headers; text that comes out a word per line is re-read in pypdf's layout mode); the user checks the boxes on the
    edit page. Stored in `data/tax_docs/<year>/` with the
    PDF. PDFs dropped into `exports/tax_docs/` are added by `scan_folder` (on tax and portfolio page loads) to the
    year printed on them, payer = subfolder (else file) name, once per content hash; files that aren't a DIV/INT, have
    no year, or were removed in the app are remembered in `data/tax_docs/ignored.json` (the first two tagged with
    `PARSER`: bump it when the parser learns a layout, and they're read again). They feed the Portfolio's monthly taxable average (`taxable`: 1a + 2a + INT 1 + 3, a year spread over its
    months) and the estimate's qualified dividends (1b + 2a, `taxestimate.dividends`): an amount typed there before a 1099-DIV is imported is dropped when one is (`qualified_dividends_docs` records the forms present when it was typed), and one typed after is added for forms not imported yet. Not on any generated IRS form.
  - **Tax reports:** `/tax` redirects to the last year viewed (the `tax_year` cookie) or else the most recent
    year. `/tax/<year>` has ←/→ buttons and arrow-key navigation, the export dialog, the Form 8949 summary
    totals, and the year's Form 1099-DA section (add, reconcile, remove).
    Its "Items to review" section lists the engine's flags (`Result.flags`, the same as `basis/basis_flags.csv`) dated
    in that year (`AppData._flag_row`: a carried-out-of-the-books lot is dated and placed by the tx it left by, not its
    acquisition), each linked to its transaction. `/1099-da` only redirects there.
- Shortened ids: `xid` (a filter: `<code class="xid">`, click shows it in full) and `xbtn` (a ⤢ after an account
  label that shortens one, expanding to `account_ref`); the click handler is in `base.html`.
- Templates are in `web/templates/` (`base.html` holds the header, nav, theme switcher and the shared
  `lineChart`). The logo is `_logo.html` (inline SVG coloured by the `--logo-a`/`--logo-b` CSS variables),
  with `static/favicon.svg`. Styles are in `static/app.css` (light/dark through CSS variables; keep both
  themes working).
- To check a UI change visually: start `loledger serve --port 8799` in the background, then run
  `chromium --headless --screenshot=… --window-size=1400,2000 http://127.0.0.1:8799/<page>`.
  Stop that server when done (`pkill -f "serve --port 8799"`): a background server outlives the session and
  keeps serving stale code. The user's own server runs on the default port (8765); never touch it.

## Tax and accounting rules (user decisions: don't change without asking)

- **Method:** HIFO across all wallets (universal) through 2024, matching the returns as filed. From
  2025-01-01, HIFO per wallet/account after a Rev. Proc. 2024-28 allocation of unused basis that traces each
  unit to the wallet that held it.
- **Network fees** paid in crypto, including on self-transfers, are small taxable disposals at FMV.
- **Gifts received** use FMV on arrival unless `tax_profile.yaml` `gifts_received` gives the donor's basis
  (inherited by the donor: FMV at death, always long-term, "INHERITED" in 8949 col (b)). When the gift was worth
  less than that basis, sales follow IRC 1015's dual-basis rule (`Engine.dispose`).
- **Swap services** (`exchanger_swap_out/in`, and the engine's assumed swaps): the coin sent is a sale. From 2026-01-01
  (`SWAP_FEE_FROM`) its proceeds are the value received (`Leg.realized`, `swap_proceeds`), so the service's cut is a
  loss; before that, its own value, as 2024 and 2025 were filed. The coin received is booked at its own value.
- **Not taxable:** bridges, wraps (ETH↔WETH) and transfers between own wallets. DEX limit orders are
  placement → fill, not withdraw/deposit.
- **ETH validator income** is booked at each withdrawal sweep, with no daily accrual. Solana and Cardano
  rewards are booked per epoch credit.
- **Form 8949 boxes:** C/F through 2024. From 2025, H/K for 1099-DA brokers (G/J when the form reports basis)
  and I/L for everything else. Futures P&L goes in C/F.
- **CoinLedger is validation-only.** Its data never feeds classification or basis; `compare` reports
  differences and nothing more.
- **Gas** goes in the `gas_fee_native`/`gas_fee_usd` columns, not in separate fee rows. Always fetch full
  history.
- **Unsupported chains** (e.g. Osmosis) still belong in addresses.csv. They're skipped with a warning and their
  events go in `manual.yaml` until an adapter exists.

## Extending

- **Unknown contract or script in the summary:** add it to `registry/evm_<chain>.yaml` (`kind` is one of
  router, settlement, order_book, order_router, escrow, lp_pool, lp_nft, bridge, yield_vault, staking,
  exchange, spam_distributor, limit_order_protocol, nft_collection). `nft_collection` marks a genuine collection
  (e.g. POAP) so NFTs minted to the wallet aren't classed as spam. `fake_unless_listed: [symbols]` makes tokens using
  a well-known symbol at an address not under `tokens` fakes (spam). For Cardano, add it to `registry/cardano.yaml`
  under `scripts`.
- **Missing price:** add an entry to `price_aliases` in the chain's registry file.
- **New EVM chain:** add a block to `settings.yaml` (chain id, explorer, RPC, DefiLlama `price_chain`,
  `native_price_id`, `explorer_web` = the explorer's website, used for NFT card links) and a registry YAML for it.
- **New non-EVM chain:** add `adapters/<chain>/{fetch,normalize}.py` producing `Movement`/`TxContext`. Wire
  it into `cli.py` (`cmd_fetch`, the `cmd_run` chain loop, and `cmd_verify` for live balances) and add tests
  with fixtures. Ask which wallets and DEXes were used on the chain before writing decoders.
- **New exchange export:** add a `parse_<name>` in `adapters/exchange/files.py`, register it in the `parsers`
  dict in `cli._load_file_exchanges`, add a `settings.yaml` block
  (`kind: exchange`, `export`, `parser`, `tz_hours`), and add the name to `EXCHANGES` in `costbasis.py`.
- **New tax export:** write a `(TaxYear) -> bytes` function in `taxforms.py` and append an `Export(...)` to
  `EXPORTS` (tab `irs`, `software` or `csv`). It then shows up in the CLI and the web dialog.

## Gotchas

- The `"txclass"` namespace in `store.put_raw`/`get_raw` and the `data/txclass.sqlite` file name predate the
  rename to loledger. Keep them: renaming orphans the user's cache.
- Money is `Decimal` throughout. Round to cents per Form 8949 line (`_cents`) before summing, so the box
  totals equal the sum of the lines.
  IRS form pages (8949, Schedule D, Schedule 1) print whole dollars (`_dollars`, half-up); a line that adds
  amounts is summed in cents and only its total rounded (IRS rule). The 8949 statement keeps cents. Fill form pages
  by field number or name, never by field order: some years' forms omit shaded boxes (2024 Schedule D, 1a/8a (g)).
- EVM addresses are lower-cased internally (compare with `config.norm_address`; base58/bech32 stay case-sensitive)
  and shown in EIP-55 checksum case (`config.display_address`, the `addr` template filter). User files keep
  the case typed: never rewrite addresses.csv or exchange_deposits.yaml lower-cased.
- `run --only <wallet>` fetches just that wallet, but Cardano legs are still normalized against ALL the user's
  Cardano wallets (counterparties resolve to stake keys at normalize time), and Chia fetches every Chia wallet
  (pooled spends pair across them; coin lists aren't cached). Keep this for any adapter that resolves own
  wallets at fetch time, or a one-wallet sync books transfers to the user's other wallets as external.
- Exchange records are matched to wallet legs with `decode/exchanges.norm_symbol`, which applies renames
  (`RENAMED`, e.g. MATIC → POL) on top of `registry.norm_symbol`.
- `verify` mismatches on spoofed/spam tokens are expected: their balances don't follow Transfer events.
