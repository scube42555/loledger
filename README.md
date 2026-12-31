# loledger — on-chain transaction classifier

`loledger` takes a list of wallets, fetches their full on-chain history and labels every token
movement. The labels are transfers, swaps, limit-order placement/fill/cancel, LP deposit and
withdraw, staking, spam and so on. Each label comes with a confidence score and a reason that names
the rule or evidence behind it. The tool links orders to their fills and LP deposits to their
withdrawals, prices everything in USD at the time it happened, and writes a summary report.

Supported:
- **EVM:** Avalanche C-Chain, Ethereum, Base, Polygon, Arbitrum, Gnosis (token and NFT transfers only, read from
  the chain's RPC: no free explorer covers it).
- **Other chains:** Cardano, Solana, Sui, Algorand, Injective, Cosmos Hub, dYdX, Hedera, Chia, Bitcoin, Doge, Kaspa.
- **Exchanges:** Crypto.com, OKX and Gemini through their APIs (read-only keys in `.env`), and MEXC, Gemini, OKX,
  Binance.US and Coinbase through export files in `exports/`. You can drop newer exports next to older ones:
  overlapping date ranges are merged and each transaction is counted once.

Wallets on other chains (Osmosis, for example) can still be listed. They are skipped with a warning, and
their events can be entered in `manual.yaml`.

**Cosmos Hub** needs a list of each wallet's transactions in `exports/cosmos/transactions.csv` (columns
`Address,Height,Hash`, plus an optional `Explorer` note). Public Cosmos nodes only keep about the last year,
and the one public archive node can't search by address. So copy each transaction's block height and hash
from a block explorer; the shortened form the explorer shows (`75EFBE5E...A176736671`) is enough. Every
listed transaction is then fetched in full from the archive node. `loledger verify` compares the result with
the live balance, which shows whether any transaction is missing from the list.

**dYdX** is found by address on a public archive node, so no list is needed. Ethereum DYDX migrated through
the bridge is credited without a transaction of its own: list the bridge acknowledgement's full hash in
`exports/dydx/transactions.csv` and the credit is rebuilt from it. Unstaked DYDX returns to the wallet when
its 21-day unbonding ends; it shows up from the first sync after that date.

On top of the classification, a cost-basis engine produces IRS Form 8949, Schedule D and Schedule 1,
import files for tax software, and a local web app (portfolio, accounts, tax reports).

## Setup

```bash
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cp .env.example .env        # only needed for chains whose explorer requires a key
```

| Variable | Needed for |
|---|---|
| `ETHERSCAN_API_KEY` | Ethereum / Arbitrum (Etherscan V2). The free tier does **not** cover Avalanche or Base. |
| `CRYPTOCOM_API_KEY`, `CRYPTOCOM_API_SECRET` | Crypto.com Exchange account (read-only key). |
| `OKX_API_KEY`, `OKX_API_SECRET`, `OKX_API_PASSPHRASE` | OKX account (read-only key). US accounts use us.okx.com, the default; set `OKX_API_BASE` for another OKX site. |
| `GEMINI_API_KEY`, `GEMINI_API_SECRET` | Gemini account (read-only "Auditor" key). Adds what happened after your Gemini export. |
| `BINANCEUS_API_KEY`, `BINANCEUS_API_SECRET` | Binance.US account (read-only key). Adds each deposit and withdrawal's network, address and on-chain tx id, which the export lacks, plus any activity it doesn't have. |
| `ROUTESCAN_API_KEY` | Optional; raises Routescan limits (Avalanche works without it). |
| `KOIOS_API_KEY` | Optional; raises Koios limits (the public tier works without it). |

`.env`, `data/`, all `classified*` outputs and wallet export files (`eternl-*`) are gitignored.

## Private files

Your own data stays out of git (see `.gitignore`). Start from the samples:

| File | Sample | Holds |
|---|---|---|
| `addresses.csv` | `addresses.example.csv` | your wallets / accounts (rows labelled "Gift" are recipients, not yours; sends to them, including exchange withdrawals, are gifts) |
| `sync.yaml` | (written by the Accounts page) | stake accounts paused from syncing |
| `overrides.yaml` | `overrides.example.yaml` | user-confirmed facts applied after classification |
| `manual.yaml` | `manual.example.yaml` | events on chains whose history can't be fetched |
| `tax_profile.yaml` | `tax_profile.example.yaml` | name, filing status, 1099-DA brokers, loss carryovers (an `ssn:` is optional: the PDFs leave it fillable) |
| `exchange_deposits.yaml` | `exchange_deposits.example.yaml` | your own deposit addresses at exchanges |
| `spending.yaml` | `spending.example.yaml` | your categories for bank and card lines on the Spending page |
| `spending_notes.yaml` | (written by the Spending page) | your comments on bank and card lines |
| `spending_cash.yaml` | (written by the Spending page) | cash you spent or received |
| `spending_recurring.yaml` | (written by the Spending page) | how your charges repeat (monthly, quarterly, yearly, not recurring) |
| `spending_lines.yaml` | (written by the Spending page) | one line's category and label, set by you (beats every rule) |
| `.env` | `.env.example` | API keys |

Exchange exports (`exports/`), the database (`data/`), imported 1099-DAs and all generated reports are git-ignored too.

## Input: `addresses.csv`

```csv
Address,Chain,Label
0x1111111111111111111111111111111111111111,Avalanche,main
addr1q...,Cardano,Eternl
stake1u...,Cardano,
```

- `Address` is required. EVM addresses can be any case.
- Cardano rows can be `addr1…` payment addresses or `stake1…` stake addresses. A payment address
  is resolved to its stake key, because a Cardano wallet is a stake key.
- `Chain` is matched case-insensitively against the chain name, its aliases, or its chain id in
  `src/loledger/settings.yaml`.
- `Label` is optional and is copied into the outputs.
- `Status` is optional. `inactive` (or `deprecated`, `archived`, `retired`, `dormant`) marks a wallet you no longer
  use: `run`/`fetch` skip it (its stored history is still classified) unless it is named with `--only <address>`
  or `--include-inactive` is given. The Accounts page sets it with the ⏸ / ▶ button.
- `Gifted` is optional, for a "Gift" row only: a wallet you set up for someone and kept (device and keys) until you
  handed it over on that date (`YYYY-MM-DD` = the end of that day, UTC, or an ISO date-time). Until then it is your
  wallet: it is fetched (Solana stake accounts included), sends to it are transfers between your wallets, and what it
  earns is your income. At the handover everything in it is one gift per asset at that moment's value; its later
  activity is left out, and sends after are gifts.

## Usage

```bash
loledger --addresses addresses.csv --out classified.csv   # full pipeline (= `loledger run …`)
loledger fetch  --addresses addresses.csv                # fetch + cache + normalize only
loledger verify --addresses addresses.csv                # computed vs live on-chain balances
loledger movements --out movements.csv                   # dump the normalized legs
loledger compare --coinledger exports/coinledger.io/<export>.csv   # validation-only report
```

`compare` checks `classified.csv` against a CoinLedger export and writes `coinledger_comparison.md`
and `coinledger_comparison.csv`. It never feeds CoinLedger data into the classifier.
- **On-chain events** are matched by tx id, per wallet, falling back to asset + amount + time.
- **Exchanges** are compared by daily net flow per asset, because CoinLedger splits orders into fills.
- **Differences** are reported for classification, amounts and income per year. Differences that only
  exist because CoinLedger has no matching category (orders, spam, LP) are listed separately.

Useful flags:
- `--refresh` re-fetches only the newest page of each history, to pick up new activity.
- `--only NAME …` fetches just those wallets, chains or exchanges (address, chain or exchange name) and
  re-classifies the rest from the local store. The Re-sync buttons in the web app use this.
- `--no-prices` skips USD enrichment.
- `--no-match` skips heuristic matching.
- `--chain X` overrides the Chain column for every row.
- `--summary path.md` changes where the summary is written.

Every API response is cached in `data/txclass.sqlite`. Re-running after a rule change makes no
network calls; the run prints its cache hits and misses. Delete that file to start over.

## Outputs

**`classified.csv`** has one row per movement leg, plus one gas-only row for each wallet-sent tx
that moved nothing (approvals, cancels, failed txs, delegation).

| Column | Meaning |
|---|---|
| `chain`, `timestamp`, `date_utc`, `block`, `tx_hash`, `leg_id` | where and when (`leg_id` = log index / UTxO leg) |
| `wallet`, `wallet_label` | EVM address or Cardano stake key |
| `direction`, `token`, `token_address`, `amount` | signed amount (+ in, − out), decimals applied |
| `counterparty` | other side of the leg (address, script address, or `cardano:rewards` / `avalanche:atomic` …) |
| `usd_value_at_time`, `usd_price`, `price_source` | `defillama`, `defillama:<alias>` (fallback id), `implied:own_fill(Nd)` |
| `classification`, `subtype`, `leg_role` | see below; `leg_role` ∈ in, out, fee, min_ada, order, passthrough |
| `linked_tx_hash` | the other half of an order / LP / heuristic pair |
| `order_id`, `order_details` | `kyber:<hash>`, `gelato:<key>`, `cardano:<tx#idx>`; decoded terms, fill price vs limit |
| `protocol`, `confidence`, `reason` | 1.0 = deterministic; < 1.0 = spam/heuristic; reason says why |
| `withdrawal_address`, `withdrawal_network` | exchange withdrawals: the destination address and network the exchange reports (network blank when the export doesn't say) |
| `gas_fee_native`, `gas_fee_usd` | on the first row of each tx the wallet paid for |
| `tx_from`, `tx_to`, `utxo_ref`, `datum_summary` | raw context (Cardano: UTxO refs and a generic datum summary) |

Classifications:
- **`TRANSFER` / `INTERNAL_TRANSFER`**: to or from an outside party / between two listed wallets.
- **`SWAP`**: atomic swap in one tx. The subtype is `market`, or `limit_order_fill` when a third
  party executed it.
- **`ORDER_PLACED` / `ORDER_FILLED` / `ORDER_CANCELLED`**: the order lifecycle. Placement subtypes
  look like `<kind>:<outcome>`, e.g. `limit:partial→filled` or `market:cancelled`.
- **`LP_DEPOSIT` / `LP_WITHDRAW` / `LP_FEES_CLAIMED`**
- **`FAILED`**: a reverted tx. Only gas was paid.
- **`OTHER`**, with a subtype:
  - `wrap` / `unwrap`
  - `bridge_in` / `bridge_out`
  - `atomic_import` / `atomic_export` (Avalanche C↔P/X)
  - `yield_deposit` / `yield_withdraw`
  - `staking_reward_withdrawal`, `stake_registration`, `delegation`
  - `airdrop`
  - `spam_address_poisoning` / `spam_fake_token` / `spam_link_token` / `spam_nft`
  - `approval`, `contract_call:<fn>`

**`classified_positions.csv`** lists LP, yield-vault and Avalanche P/X-Chain positions. For each one
it gives the amounts and USD value deposited and withdrawn, the cost basis (fees included) and the
realized P&L once the position is closed.

**`classified_summary.md`** contains:
- per-wallet totals and gas
- class counts
- order outcomes per venue
- unresolved orders
- heuristic matches
- the positions table
- rows to review (confidence below 1.0)
- unregistered contracts and scripts
- price coverage

## Cost basis, tax forms and the web app

```bash
loledger basis                       # lots, gains, income -> basis/
loledger tax --year 2025             # every export for the year -> tax/ (with a README of what to file)
loledger serve                       # http://127.0.0.1:8765/ (local only)
```

The web app has five pages:
- **Portfolio:** holdings at live prices, cost basis and unrealized gain, per asset and per account, and the NFTs
  you hold (e.g. POAPs), with their artwork. Spam NFTs are counted but never loaded. The value chart zooms to 1D, 1W, 1M,
  6M, 1Y, all time or a custom range, and ◀ ▶ (or the arrow keys) step to the previous / next range of the same length (prices are kept in `data/price_history.sqlite`: daily for good, hourly for
  the last 8 days, so each is fetched once). "Avg monthly taxable" averages realized gains (net of losses, as on the Tax reports page) plus crypto income
  (USD at receipt) plus dividends and interest from any 1099-DIV / 1099-INT added on the Tax reports page, over complete months: the last 12, 24 or 36, a calendar year, or
  all time (picked next to it, remembered); "by month" lists each month. Loss carryovers aren't applied.
- **Accounts:** wallets grouped by chain, with value per wallet. You can add a wallet (it is appended to
  `addresses.csv`), re-sync one wallet, or re-sync everything. A sync runs the same `loledger` commands as
  above and shows their output live (every line; "open full log" shows it as text, and the last sync's log is
  kept in `data/last_sync.log`). When a one-account sync brings in a transfer to or from another of your
  accounts (a wallet in `addresses.csv`, or an exchange) that doesn't have its side of it yet, that account is
  synced right after, and so on along the chain until no new account turns up. Each account is synced at
  most once, so at worst this is a Sync All (gift recipients and closed accounts are skipped).
  ⏸ marks a wallet inactive: Re-sync all and the follow-up syncs skip it, while its own ↻ Re-sync still fetches
  it; ▶ makes it active again. A Solana wallet's stake accounts are found by its syncs (don't list them in
  `addresses.csv`) and shown folded under it as Open or Closed. Closed ones are no longer re-fetched; an open
  one can be paused with its own ⏸ (saved in `sync.yaml`), and is flagged if it is still open on-chain.
  A deposit from an address nobody recognises also syncs the exchanges you have API keys for (it may be one of
  their withdrawals). A Cardano transaction one wallet signed but another wallet's sync fetched shows as
  "Needs sync" (only its fee is known) until the signing wallet is synced, which happens automatically.
  If any transfer in your whole history is missing its other side in one of your known accounts, the page lists
  them under "Transfers missing their other side" with a button that syncs those accounts. A deposit to an exchange is
  only recognised before the exchange has it when its deposit address is in `exchange_deposits.yaml`.
- **Transactions:** every transaction, filterable by account, chain, asset, type, date range, USD value and
  free text, with each leg's classification on click and a CSV download of the filtered set.
- **Spending:** monthly spending by category from your bank and credit card statements, with income, money to and
  from brokerages and exchanges, and every line (filter by type, category, month, account or merchant). Put Bank of
  America eStatement PDFs in `exports/banks/bofa/<account name> - <last 4>/` (any subfolders, e.g. by year) and
  American Express statement PDFs or activity CSV downloads in `exports/banks/amex/`. Each PDF is checked against its
  own balances. Transfers between your accounts and payments to an imported card aren't spending (the card's
  purchases are). Categories come from Amex's own, then built-in merchant rules; correct them in `spending.yaml`
  (by merchant, or a check by its amount range, e.g. a bill paid by check; either can add a label shown beside the line). ✎ next to a line adds a comment
  (kept in `spending_notes.yaml`, searchable). The same ✎ sets one line's own category and label ("This line is …", kept in
  `spending_lines.yaml`), e.g. a pharmacy fill paid at the grocery store; lines with the same label are one merchant for the
  forecast, so monthly refills are found as a recurring charge.
  Cash you spend (a tip, a meal) or receive (a gift) is added on the same page and kept in `spending_cash.yaml`: an
  expense moves its amount out of Cash (your ATM withdrawals) into its category, so nothing counts twice.
  "Coming months" forecasts the next 12 months: your typical spending outside recurring charges (average of the last
  12 complete months) plus the subscriptions and bills that repeat, found from the gaps between a merchant's charges
  (monthly, quarterly or yearly; one that misses its date has stopped). A month whose yearly or quarterly renewals
  come to $100 or more gets a heads-up at the top of the page. A subscription charged only once so far is listed
  under "Seen once" to mark Monthly / Yearly / No; any merchant's repeat can be changed (its menu, or ✎ on a line),
  kept in `spending_recurring.yaml`. A known price change (an introductory rate ending) is set under ✎ price change,
  and a subscription you just signed up for, not on a statement yet, is added by hand until its charge shows up.
  Statements are read once and kept in `data/bank_statements.json`.
- **Tax reports:** opens the last year you viewed, or the most recent one. ←/→ (buttons or arrow keys)
  switch years. Each year shows its summary, the Form 8949 summary totals, the downloads (IRS PDFs,
  TaxAct/TurboTax files, summary totals, CSV reports), and its Form 1099-DA section, where you add the
  forms your exchanges send and reconcile them against your records. Its "Dividends & interest" section takes
  your bank's or broker's 1099-DIV / 1099-INT (upload the PDF, even a consolidated 1099, or drop it into
  `exports/tax_docs/`, one subfolder per payer, e.g. `exports/tax_docs/Ally Invest/`: the boxes are read for you to
  check; or type them in); they're kept in `data/tax_docs/` and counted in the Portfolio's monthly average and
  the estimate's qualified dividends. A year whose return isn't due yet also
  gets an estimated federal tax table. It shows the extra tax the year's crypto adds (after the loss carryover)
  for married filing jointly, married filing separately and single, with your other taxable income at the start
  of each bracket. With `state: SC` in `tax_profile.yaml` it adds the South Carolina tax too (Act 110 rules
from 2026). Credits are not included. Boxes on the card take the year's expected non-crypto income
  (before deductions) and qualified dividends (saved in `data/tax_estimate.yaml`). With other income entered,
  a "Your estimate" row gives the tax for that income and the brackets you land in.

**E-filing with totals only.** Some software takes summary totals per Form 8949 box instead of importing
every sale (Cash App Taxes, IRS Free File Fillable Forms). For those, enter the rows from
`form_8949_summary_totals_<year>.csv` as one line per box, then mail the line-by-line statement (the pages
after the first in the consolidated Form 8949) with Form 8453.

Not tax advice: review with a tax professional before filing.

## Development

See [`CLAUDE.md`](CLAUDE.md) for the architecture, the project's accounting rules, how to extend it (new
chains, exchanges, contracts, exports), and the test commands.
