// Withdraw everything a DeepBook balance manager holds (filled-but-unsettled amounts in its pools, and idle coins)
// to the wallet that owns it, signed in the user's own Sui wallet (Slush) through the Wallet Standard.
// Bundled to ../static/js/deepbook_withdraw.js by scripts/build_js.sh (no CDN at run time).
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Transaction } from "@mysten/sui/transactions";
import { getWallets } from "@mysten/wallet-standard";

const GRAPHQL = "https://graphql.mainnet.sui.io/graphql";
const CHAIN = "sui:mainnet";
const SIGN = "sui:signAndExecuteTransaction";

const $ = (id) => document.getElementById(id);
const cfg = JSON.parse($("withdraw-data").textContent);
const client = new SuiGraphQLClient({ url: GRAPHQL, network: "mainnet" });
let wallet = null, account = null, built = null;

function log(msg, cls = "") {
  const p = document.createElement("p");
  p.className = cls;
  p.textContent = msg;
  $("log").appendChild(p);
}

const norm = (a) => (a || "").toLowerCase();

async function latestPackage() {
  // DeepBook's newest package version (pools only accept recent ones); cfg.package is the original id
  const r = await client.query({
    query: `query($a: SuiAddress!) { packageVersions(address: $a, last: 1) { nodes { address version } } }`,
    variables: { a: cfg.package },
  });
  const n = r.data?.packageVersions?.nodes?.[0];
  if (!n) throw new Error("could not look up the DeepBook package");
  return n;
}

function build(pkg) {
  const tx = new Transaction();
  tx.setSender(cfg.owner);
  const proof = tx.moveCall({ target: `${pkg}::balance_manager::generate_proof_as_owner`, arguments: [tx.object(cfg.bm)] });
  const pools = new Map();
  for (const s of cfg.settled) pools.set(s.pool, s);
  for (const s of pools.values()) {
    tx.moveCall({ target: `${pkg}::pool::withdraw_settled_amounts`, typeArguments: [s.base, s.quote],
                  arguments: [tx.object(s.pool), tx.object(cfg.bm), proof] });
  }
  const coins = [...new Set([...cfg.settled.map((s) => s.coin), ...cfg.idle.map((i) => i.coin)])];
  const out = coins.map((ct) => tx.moveCall({ target: `${pkg}::balance_manager::withdraw_all`, typeArguments: [ct],
                                               arguments: [tx.object(cfg.bm)] }));
  tx.transferObjects(out, cfg.owner);
  return tx;
}

async function connect() {
  $("connect").disabled = true;
  try {
    const found = getWallets().get().filter((w) => w.features[SIGN] && w.chains.some((c) => c === CHAIN));
    if (!found.length) throw new Error("No Sui wallet found in this browser. Open this page in the browser where Slush is installed.");
    wallet = found.find((w) => /slush/i.test(w.name)) || found[0];
    const res = await wallet.features["standard:connect"].connect();
    const accts = res.accounts?.length ? res.accounts : wallet.accounts;
    account = accts.find((a) => norm(a.address) === norm(cfg.owner));
    if (!account) {
      throw new Error(`${wallet.name} is connected, but not with the owner of this DeepBook account (${cfg.owner.slice(0, 10)}…). ` +
                      "Switch to that account in the wallet and connect again.");
    }
    log(`Connected: ${wallet.name}, account ${account.address.slice(0, 10)}…${account.address.slice(-6)} (the owner).`, "ok");
    await simulate();
  } catch (e) {
    log(String(e.message || e), "err");
    $("connect").disabled = false;
  }
}

async function simulate() {
  const pkg = await latestPackage();
  log(`DeepBook package version ${pkg.version} (${pkg.address.slice(0, 10)}…).`);
  built = build(pkg.address);
  const sim = await client.core.simulateTransaction({ transaction: built, include: { balanceChanges: true, effects: true } });
  const t = sim.Transaction || sim.FailedTransaction || sim;
  const ok = t.effects?.status?.success ?? t.status?.success;
  if (ok === false) {
    log(`Simulation failed: ${JSON.stringify(t.effects?.status?.error || t.status?.error)}. Nothing was sent.`, "err");
    return;
  }
  const rows = (t.balanceChanges || []).filter((b) => norm(b.address) === norm(cfg.owner));
  const tbody = $("sim-rows");
  tbody.innerHTML = "";
  for (const b of rows) {
    const meta = cfg.coins[b.coinType] || [b.coinType.split("::").pop(), 0];
    const tr = document.createElement("tr");
    const amt = Number(b.amount) / 10 ** meta[1];
    tr.innerHTML = `<td></td><td class="r"></td>`;
    tr.children[0].textContent = meta[0] + (b.coinType.endsWith("::sui::SUI") ? " (net of the network fee)" : "");
    tr.children[1].textContent = (amt > 0 ? "+" : "") + amt.toLocaleString(undefined, { maximumFractionDigits: 9 });
    tbody.appendChild(tr);
  }
  $("sim").hidden = false;
  $("sign").disabled = false;
  log("Simulated on the network: the amounts above are what your wallet would receive. Review them, then sign in your wallet.");
}

async function sign() {
  $("sign").disabled = true;
  try {
    const r = await wallet.features[SIGN].signAndExecuteTransaction({ transaction: built, account, chain: CHAIN });
    log(`Sent: transaction ${r.digest}. Re-sync the wallet on the Accounts page to book it.`, "ok");
    const a = document.createElement("a");
    a.href = `https://suiscan.xyz/mainnet/tx/${r.digest}`;
    a.textContent = "View it on Suiscan";
    a.target = "_blank";
    a.rel = "noopener";
    $("log").appendChild(a);
  } catch (e) {
    log(`Not sent: ${e.message || e}`, "err");
    $("sign").disabled = false;
  }
}

$("connect").addEventListener("click", connect);
$("sign").addEventListener("click", sign);
