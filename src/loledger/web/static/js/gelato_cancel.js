// Cancel an open Gelato limit order (EVM) and get its coins back, sent from the user's own browser wallet
// (EIP-6963 / window.ethereum). The calldata comes from the server (built from the order's placing tx);
// this checks the order on-chain through the wallet, estimates the fee, then asks the wallet to send it.
// Plain JS, no build step.
const $ = (id) => document.getElementById(id);
const cfg = JSON.parse($("cancel-data").textContent);
const norm = (a) => (a || "").toLowerCase();
let provider = null, from = null, core = null, gas = null;

function log(msg, cls = "") {
  const p = document.createElement("p");
  p.className = cls;
  p.textContent = msg;
  $("log").appendChild(p);
}

const word = (hex, i) => hex.slice(2 + 64 * i, 2 + 64 * (i + 1));
const addrOf = (hex) => "0x" + word(hex, 0).slice(24);
const big = (hex) => BigInt(hex && hex !== "0x" ? hex : "0x0");
const pad = (a) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
function str(hex) {  // an ABI-encoded string (or a bytes32 one)
  if (!hex || hex === "0x") return "";
  const h = hex.slice(2);
  if (h.length === 64) return decodeURIComponent(h.replace(/(00)+$/, "").replace(/(..)/g, "%$1"));
  const len = Number(BigInt("0x" + h.slice(64, 128)));
  return decodeURIComponent(h.slice(128, 128 + len * 2).replace(/(..)/g, "%$1"));
}
function fmt(raw, dec) {
  const s = raw.toString().padStart(dec + 1, "0");
  const whole = s.slice(0, s.length - dec), frac = s.slice(s.length - dec).replace(/0+$/, "");
  return whole + (frac ? "." + frac : "");
}
const call = (to, data) => provider.request({ method: "eth_call", params: [{ to, data }, "latest"] });

function discover() {  // EIP-6963: every injected wallet announces itself; fall back to window.ethereum
  return new Promise((resolve) => {
    const found = [];
    window.addEventListener("eip6963:announceProvider", (e) => found.push(e.detail));
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      if (!found.length && window.ethereum) found.push({ info: { name: "Browser wallet" }, provider: window.ethereum });
      resolve(found);
    }, 400);
  });
}

async function connect() {
  $("connect").disabled = true;
  try {
    const found = await discover();
    if (!found.length) throw new Error("No EVM wallet found in this browser. Open this page where MetaMask, Rabby or Core is installed.");
    if (found.length > 1 && !provider) {
      $("wallets").hidden = false;
      $("wallet-list").replaceChildren(...found.map((w) => {
        const b = document.createElement("button");
        b.className = "btn small";
        b.textContent = w.info.name;
        b.onclick = () => { provider = w.provider; $("wallets").hidden = true; connect(); };
        return b;
      }));
      $("connect").disabled = false;
      return;
    }
    provider = provider || found[0].provider;
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    from = accounts.find((a) => norm(a) === norm(cfg.owner));
    if (!from) {
      throw new Error(`The wallet is connected, but not with the account that placed this order (${cfg.owner.slice(0, 10)}…). ` +
                      "Switch to that account in the wallet and connect again.");
    }
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: cfg.chainId }] });
    } catch (e) {
      throw new Error(`Switch the wallet to ${cfg.chain} (chain id ${Number(cfg.chainId)}) and connect again: ${e.message || e}`);
    }
    log(`Connected: account ${from.slice(0, 10)}…${from.slice(-6)} (the order's owner) on ${cfg.chain}.`, "ok");
    await check();
  } catch (e) {
    log(String(e.message || e), "err");
    $("connect").disabled = false;
  }
}

async function check() {
  core = addrOf(await call(cfg.router, cfg.calls.pine_core));
  if (big(await call(core, cfg.calls.exists)) !== 1n) {
    log("This order no longer exists on-chain: it was already filled or cancelled. Nothing to do; re-sync the wallet to book it.", "err");
    return;
  }
  const vault = addrOf(await call(core, cfg.calls.vault));
  const [bal, dec, sym] = await Promise.all([
    call(cfg.token, "0x70a08231" + pad(vault)), call(cfg.token, "0x313ce567"), call(cfg.token, "0x95d89b41")]);
  const decimals = Number(big(dec)), symbol = str(sym) || "tokens";
  $("held").textContent = `${fmt(big(bal), decimals)} ${symbol}`;
  gas = big(await provider.request({ method: "eth_estimateGas", params: [{ from, to: core, data: cfg.calls.cancel }] }));
  const price = big(await provider.request({ method: "eth_gasPrice" }));
  const have = big(await provider.request({ method: "eth_getBalance", params: [from, "latest"] }));
  const fee = gas * price, need = (gas * 12n / 10n) * price * 2n;  // the wallet reserves limit x max fee (~2x the price)
  $("fee").textContent = `about ${fmt(fee, 18)} ${cfg.native} (${gas} gas at ${fmt(price, 9)} gwei); the wallet holds ${fmt(have, 18)} ${cfg.native}`;
  log(`Order found on-chain; cancelling returns ${fmt(big(bal), decimals)} ${symbol} to your wallet. The network accepted a trial run of the cancel.`, "ok");
  if (have < need) {
    log(`The wallet may not hold enough ${cfg.native} for the fee: send it at least ${fmt(need - have, 18)} ${cfg.native} ` +
        `(wallets set aside about twice the current price), then press Connect again.`, "err");
    $("connect").disabled = false;
    return;
  }
  $("sign").disabled = false;
}

async function sign() {
  $("sign").disabled = true;
  try {
    const hash = await provider.request({ method: "eth_sendTransaction", params: [{
      from, to: core, data: cfg.calls.cancel, gas: "0x" + (gas * 12n / 10n).toString(16) }] });
    log(`Sent: transaction ${hash}. Re-sync the wallet on the Accounts page to book it.`, "ok");
    if (cfg.explorer) {
      const a = document.createElement("a");
      a.href = `${cfg.explorer}/tx/${hash}`;
      a.textContent = "View it on the explorer";
      a.target = "_blank";
      a.rel = "noopener";
      $("log").appendChild(a);
    }
  } catch (e) {
    log(`Not sent: ${e.message || e}`, "err");
    $("sign").disabled = false;
  }
}

$("connect").addEventListener("click", connect);
$("sign").addEventListener("click", sign);
