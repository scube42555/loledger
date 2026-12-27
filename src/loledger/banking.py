"""Bank and credit card statements -> one list of money movements, for the Spending page.

Files live under exports/banks/<bank>/…: Bank of America eStatement PDFs (one folder per account, named like
"Adv Plus Checking - 1234"), American Express statement PDFs and its activity CSV downloads. Every PDF is checked
against its own summary (beginning balance + every line = ending balance); a statement that doesn't add up is
reported, never silently used half-read.

Amounts are from the account holder's side: negative = money out (a purchase, a bill paid), positive = money in
(a deposit, a refund, a card payment received by the card).
"""

from __future__ import annotations

import csv
import hashlib
import logging
import re
import contextlib
import json
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, replace
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

log = logging.getLogger(__name__)

BANKS_DIR = Path("exports/banks")
CACHE_FILE = Path("data/bank_statements.json")
AMEX = "Amex"
PARSER = 1  # bump when a parser learns a layout: cached statement reads are redone

_DATE = r"(\d{2}/\d{2}/\d{2})"
_MONEY = r"(-?\$?-?[\d,]+\.\d{2})"


@dataclass(frozen=True, slots=True)
class BankTxn:
    account: str        # e.g. "BofA Adv Plus Checking ·1234", "Amex"
    date: date
    description: str
    amount: Decimal     # negative = money out of this account
    section: str = ""   # the statement's own section, e.g. "Other subtractions", "New Charges"
    category: str = ""  # the issuer's category when it gives one (Amex CSV)
    ref: str = ""       # the issuer's id when it gives one (Amex Reference), else "" (dedupe by content)
    source: str = ""    # file it came from

    @property
    def key(self) -> str:
        """Stable id: the issuer's reference, else a hash of account, date, description and amount (plus a
        copy number for identical lines in one statement, set by `_number_copies`)."""
        if self.ref:
            return f"{self.account}|{self.ref}"
        raw = f"{self.account}|{self.date.isoformat()}|{self.description}|{self.amount}"
        return hashlib.sha1(raw.encode()).hexdigest()[:16]


@dataclass
class Statement:
    path: Path
    account: str
    start: date | None = None
    end: date | None = None
    opening: Decimal | None = None
    closing: Decimal | None = None
    txns: list[BankTxn] = field(default_factory=list)
    problem: str = ""   # set when the statement doesn't reconcile (its lines are still kept, flagged)


def _money(s: str) -> Decimal:
    s = s.replace("$", "").replace(",", "")
    neg = s.count("-") % 2 == 1
    return -Decimal(s.replace("-", "")) if neg else Decimal(s.replace("-", ""))


def _mdy(s: str) -> date:
    return datetime.strptime(s, "%m/%d/%y").date()


def _long_date(s: str) -> date:
    return datetime.strptime(" ".join(s.replace(",", " ").split()), "%B %d %Y").date()


def _pdf_lines(path: Path) -> list[str]:
    """Text lines in layout order. pypdf first; some statements (Amex from mid-2024) give it no text at all, so
    then poppler's pdftotext -layout, if installed."""
    from pypdf import PdfReader
    logging.getLogger("pypdf").setLevel(logging.ERROR)
    lines = [ln for p in PdfReader(str(path)).pages for ln in p.extract_text(extraction_mode="layout").splitlines()
             if ln.strip()]
    if lines:
        return lines
    import shutil
    import subprocess
    if shutil.which("pdftotext") is None:
        return []
    res = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=False)
    return [ln for ln in res.stdout.splitlines() if ln.strip()]


# --- Bank of America -------------------------------------------------------------------------------------------

_BOFA_SECTIONS = {
    "deposits and other additions": "Deposits and other additions",
    "atm and debit card subtractions": "ATM and debit card subtractions",
    "other subtractions": "Other subtractions",
    "other subtractions - continued": "Other subtractions",
    "withdrawals and other subtractions": "Other subtractions",
    "checks": "Checks",
    "service fees": "Service fees",
}
_BOFA_LINE = re.compile(rf"^\s*{_DATE}\s+(\S.*?)\s+{_MONEY}\s*$")
_BOFA_CHECK = re.compile(rf"{_DATE}\s+(\d+)\*?\s+{_MONEY}")
_BOFA_PERIOD = re.compile(r"for (\w+ \d{1,2}, \d{4}) to (\w+ \d{1,2}, \d{4})")
_BOFA_OPEN = re.compile(rf"^\s*Beginning balance on .*?{_MONEY}\s*$")
_BOFA_CLOSE = re.compile(rf"^\s*Ending balance on .*?{_MONEY}\s*$")
_STOP = re.compile(r"^\s*(Total |Note your Ending|Braille|Daily ledger|Subtotal|continued on the next page|"
                   r".*! +Account #|Page \d+ of)", re.IGNORECASE)


def bofa_account_name(folder: str) -> str:
    """"Adv Plus Checking - 1234" -> "BofA Adv Plus Checking ·1234"."""
    m = re.match(r"(.*?)\s*-\s*(\d{4})$", folder.strip())
    return f"BofA {m.group(1)} ·{m.group(2)}" if m else f"BofA {folder.strip()}"


def parse_bofa_pdf(path: Path, account: str) -> Statement:
    st = Statement(path=path, account=account)
    section = ""
    last: list[str] | None = None  # description pieces of the line being continued
    rows: list[tuple[date, list[str], Decimal, str]] = []
    for ln in _pdf_lines(path):
        s = ln.strip()
        if st.start is None and (m := _BOFA_PERIOD.search(s)):
            st.start, st.end = _long_date(m.group(1)), _long_date(m.group(2))
        if st.opening is None and (m := _BOFA_OPEN.match(ln)):
            st.opening = _money(m.group(1))
            continue
        if st.closing is None and (m := _BOFA_CLOSE.match(ln)):
            st.closing = _money(m.group(1))
            continue
        head = _BOFA_SECTIONS.get(s.lower())
        if head:
            section, last = head, None
            continue
        if not section:
            continue
        if s.startswith("Date ") or s == "Date":
            continue
        if _STOP.match(ln):
            if s.lower().startswith("total") or "braille" in s.lower():
                section = "" if not s.lower().startswith("total # of") else section
            last = None
            continue
        if section == "Checks":
            hits = _BOFA_CHECK.findall(ln)
            for d, num, amt in hits:
                rows.append((_mdy(d), [f"Check #{num}"], _money(amt), section))
            last = None
            continue
        if m := _BOFA_LINE.match(ln):
            pieces = [" ".join(m.group(2).split())]
            rows.append((_mdy(m.group(1)), pieces, _money(m.group(3)), section))
            last = pieces
        elif last is not None and ln[:1].isspace():
            last.append(" ".join(s.split()))
    for d, pieces, amt, sec in rows:
        st.txns.append(BankTxn(account=account, date=d, description=" ".join(pieces), amount=amt, section=sec,
                               source=str(path)))
    if st.opening is None or st.closing is None:
        st.problem = "beginning or ending balance not found"
    else:
        net = sum((t.amount for t in st.txns), Decimal(0))
        if st.opening + net != st.closing:
            st.problem = (f"lines add up to {net:+,.2f} but the balance went {st.opening:,.2f} → {st.closing:,.2f} "
                          f"({st.closing - st.opening:+,.2f})")
    return st


# --- American Express ------------------------------------------------------------------------------------------

_AMEX_LINE = re.compile(rf"^\s*{_DATE}\*?\s+(\S.*?)\s+{_MONEY}\s*$")
_AMEX_PREV = re.compile(rf"Previous Balance\s+{_MONEY}")
_AMEX_NEW = re.compile(rf"New Balance\s+{_MONEY}")
_AMEX_CLOSING = re.compile(r"Closing Date\s+(\d{2}/\d{2}/\d{2})")
_AMEX_SECTIONS = ("Payments", "Credits", "New Charges", "Detail", "Fees", "Interest Charged")


def parse_amex_pdf(path: Path, account: str) -> Statement:
    """Amex statement: dated lines under Payments / Credits / New Charges / Fees / Interest Charged. Charges are
    printed positive (money out of the card holder's pocket), payments and credits negative; flipped here."""
    st = Statement(path=path, account=account)
    section = ""
    detail = False  # transaction detail starts at "Payments and Credits" / "New Charges" detail headings
    for ln in _pdf_lines(path):
        s = ln.strip()
        if st.opening is None and (m := _AMEX_PREV.search(s)):
            st.opening = -_money(m.group(1))  # a balance owed is money the holder is short
        if st.closing is None and (m := _AMEX_NEW.search(s)):
            st.closing = -_money(m.group(1))
        if st.end is None and (m := _AMEX_CLOSING.search(s)):
            st.end = _mdy(m.group(1))
        if s in ("Payments and Credits", "New Charges", "Fees", "Interest Charged"):
            detail = True
            section = s
            continue
        if s.startswith(("Payments ", "Payments")) and s.split()[0] == "Payments" and s.endswith("Amount"):
            section = "Payments"
        elif s.startswith("Credits") and s.endswith("Amount"):
            section = "Credits"
        if not detail:
            continue
        if s.startswith("Total") or s.startswith("20") and "Fees and Interest Totals" in s:
            continue
        if "Fees and Interest Totals Year-to-Date" in s:
            detail = False
            continue
        if m := _AMEX_LINE.match(ln):
            cols = re.split(r"\s{2,}", m.group(2).strip())
            st.txns.append(BankTxn(account=account, date=_mdy(m.group(1)), description=cols[0],
                                   amount=-_money(m.group(3)), section=section, source=str(path)))
    if st.opening is None or st.closing is None:
        st.problem = "previous or new balance not found"
    else:
        net = sum((t.amount for t in st.txns), Decimal(0))
        if st.opening + net != st.closing:
            st.problem = (f"lines add up to {net:+,.2f} but the balance went {-st.opening:,.2f} → {-st.closing:,.2f} "
                          f"owed ({st.opening - st.closing:+,.2f})")
    return st


def parse_amex_csv(path: Path, account: str) -> list[BankTxn]:
    """Amex "activity.csv" download: Date, Description, Amount (charges positive), …, Reference, Category."""
    out: list[BankTxn] = []
    with path.open(newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if not (r.get("Date") and r.get("Amount")):
                continue
            ref = (r.get("Reference") or "").strip().strip("'")
            out.append(BankTxn(account=account, date=datetime.strptime(r["Date"].strip(), "%m/%d/%Y").date(),
                               description=" ".join((r.get("Description") or "").split()),
                               amount=-_money(r["Amount"].strip()), section="", category=(r.get("Category") or "").strip(),
                               ref=ref, source=str(path)))
    return out


def _number_copies(txns: Iterable[BankTxn]) -> list[BankTxn]:
    """Identical lines in one statement are separate purchases (two coffees): number the copies so each keeps its
    own key. Across files the same line counts once per copy (overlapping downloads never double count)."""
    seen: dict[tuple[str, str], int] = {}
    out: list[BankTxn] = []
    for t in txns:
        if t.ref:
            out.append(t)
            continue
        k = (t.source, t.key)
        n = seen.get(k, 0)
        seen[k] = n + 1
        out.append(replace(t, ref=f"{t.key}#{n}") if n else t)
    return out


@dataclass
class Books:
    txns: list[BankTxn]
    statements: list[Statement]

    @property
    def problems(self) -> list[Statement]:
        return [s for s in self.statements if s.problem]


def _to_json(st: Statement) -> dict[str, Any]:
    return {"account": st.account, "start": st.start and st.start.isoformat(), "end": st.end and st.end.isoformat(),
            "opening": None if st.opening is None else str(st.opening),
            "closing": None if st.closing is None else str(st.closing), "problem": st.problem,
            "txns": [[t.date.isoformat(), t.description, str(t.amount), t.section] for t in st.txns]}


def _from_json(path: Path, d: dict[str, Any]) -> Statement:
    st = Statement(path=path, account=d["account"], problem=d["problem"],
                   start=date.fromisoformat(d["start"]) if d["start"] else None,
                   end=date.fromisoformat(d["end"]) if d["end"] else None,
                   opening=None if d["opening"] is None else Decimal(d["opening"]),
                   closing=None if d["closing"] is None else Decimal(d["closing"]))
    st.txns = [BankTxn(account=st.account, date=date.fromisoformat(x[0]), description=x[1], amount=Decimal(x[2]),
                       section=x[3], source=str(path)) for x in d["txns"]]
    return st


def _cached(path: Path, account: str, parse: Callable[[Path, str], Statement], cache: dict[str, Any]) -> Statement:
    """A statement PDF never changes once issued: its read is kept per (path, size, mtime, PARSER)."""
    stat = path.stat()
    sig = f"{stat.st_size}:{stat.st_mtime_ns}:{PARSER}:{account}"
    hit = cache.get(str(path))
    if hit and hit.get("sig") == sig:
        return _from_json(path, hit["st"])
    st = parse(path, account)
    cache[str(path)] = {"sig": sig, "st": _to_json(st)}
    return st


def load(root: Path = BANKS_DIR, cache_file: Path | None = CACHE_FILE) -> Books:
    """Every statement and download under exports/banks, merged without double counting."""
    cache: dict[str, Any] = {}
    if cache_file is not None and cache_file.exists():
        with contextlib.suppress(ValueError, OSError):
            cache = json.loads(cache_file.read_text())
    before = json.dumps(cache, sort_keys=True)
    statements: list[Statement] = []
    downloads: list[BankTxn] = []
    bofa = root / "bofa"
    if bofa.is_dir():
        for acct_dir in sorted(p for p in bofa.iterdir() if p.is_dir()):
            name = bofa_account_name(acct_dir.name)
            for f in sorted(acct_dir.rglob("*.pdf")):
                statements.append(_cached(f, name, parse_bofa_pdf, cache))
    amex = root / "amex"
    if amex.is_dir():
        for f in sorted(amex.rglob("*.pdf")):
            statements.append(_cached(f, AMEX, parse_amex_pdf, cache))
        for f in sorted(amex.rglob("*.csv")):
            downloads.extend(parse_amex_csv(f, AMEX))
    cache = {k: v for k, v in cache.items() if Path(k).exists()}
    if cache_file is not None and json.dumps(cache, sort_keys=True) != before:
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(json.dumps(cache))
    for s in statements:
        if s.problem:
            log.warning("%s: %s", s.path, s.problem)
    out = _number_copies(t for s in statements for t in s.txns)
    # a statement is complete for its period: a download line dated inside one is already in it
    covered = _coverage(statements)
    seen: set[str] = set()
    for t in downloads:
        if t.key in seen or any(a <= t.date <= b for a, b in covered.get(t.account, [])):
            continue
        seen.add(t.key)
        out.append(t)
    out.sort(key=lambda t: (t.date, t.account, t.description))
    return Books(txns=out, statements=statements)


def _coverage(statements: list[Statement]) -> dict[str, list[tuple[date, date]]]:
    """Per account, the date ranges its statements cover. An Amex statement prints only its closing date: it
    covers the day after the previous one's closing (or its own earliest line) through its closing."""
    out: dict[str, list[tuple[date, date]]] = {}
    by: dict[str, list[Statement]] = {}
    for s in statements:
        if s.end is not None:
            by.setdefault(s.account, []).append(s)
    for acct, ss in by.items():
        ss.sort(key=lambda s: s.end or date.min)
        prev: date | None = None
        for s in ss:
            assert s.end is not None
            first = s.start or (prev + timedelta(days=1) if prev else min((t.date for t in s.txns), default=s.end))
            out.setdefault(acct, []).append((first, s.end))
            prev = s.end
    return out
