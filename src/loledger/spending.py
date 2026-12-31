"""Bank and card lines (banking.py) -> spending by month and category.

Every line gets a kind:
  spending   money spent (a refund is negative spending in its category)
  income     paychecks, tax refunds, interest, other deposits
  transfer   between the user's own accounts: bank-to-bank, and paying a card whose statements are imported
             (the purchases are counted on the card, so the payment is not spending again)
  investing  money to or from a brokerage or crypto exchange
A card whose statements are not imported (no lines of its own) is spending when it is paid.

Rules, first match wins: the user's own `spending.yaml` (gitignored; sample in spending.example.yaml), then the
issuer's category (Amex downloads carry one; the 2024 Amex PDFs don't, so a merchant seen in a download keeps that
category), then the built-in keyword rules below. What nothing matches is "Uncategorized".
"""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field, replace
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import yaml

from .banking import AMEX, BankTxn, Books

RULES_FILE = Path("spending.yaml")
CASH_FILE = Path("spending_cash.yaml")
LINES_FILE = Path("spending_lines.yaml")
CASH_ACCOUNT = "Cash"
CASH = "Cash"

TRANSFER, INVESTING = "Transfer", "Investing"
UNCATEGORIZED = "Uncategorized"
KINDS = ("spending", "income", "transfer", "investing")

# (pattern, category): case-insensitive regex over the description. "Income: …" categories are income.
BUILTIN: list[tuple[str, str]] = [
    # between own accounts (bank side and card side); own card payments are added per run (`own_card_rules`)
    (r"\b(online|scheduled)\b.*\btransfer (to|from)\b", TRANSFER),
    (r"\boverdraft protection (to|from)\b", TRANSFER),
    (r"electronic payment received|autopay payment|mobile payment - thank", TRANSFER),
    (r"keep ?the ?change (transfer|credit)", TRANSFER),
    # investing
    (r"\bgemini\b|coinbase|crypto\.com|binance|\bokx\b|kraken|schwab|ally invest|robinhood|fidelity|vanguard|"
     r"\bmexc\b|e\*trade|webull", INVESTING),
    # income
    (r"des:direct dep|des:payroll|\bpayroll\b", "Income: Paychecks"),
    (r"tax ref", "Income: Tax refunds"),
    (r"^interest earned", "Income: Interest"),
    (r"zelle payment from|mobile .*deposit|\bdeposit\b", "Income: Other deposits"),
    # spending
    (r"loancare|mission servicing|mortgage|\bhoa\b|homeowners|rent payment", "Housing"),
    (r"truist bank|auto loan|car payment", "Loans"),
    (r"electric|natural gas|\bwater\b|sewer|duke energy|propane|sanitation", "Utilities"),
    (r"at&t|verizon|t-mobile|spectrum|comcast|xfinity|charter comm", "Phone & internet"),
    (r"liberty mutual|geico|state farm|progressive|allstate|insurance", "Insurance"),
    (r"usataxpymt|irs des|sc dept rev|scdor|county tax|tax payment", "Taxes"),
    (r"law firm|attorney|\blegal\b", "Legal"),
    (r"barclaycard|mbna|capital one|discover|chase card|citi card|synchrony", "Other credit cards"),
    (r"\batm\b.*withdr|withdrwl|cash withdrawal", "Cash"),
    (r"^check #", "Checks"),
    (r"zelle payment to|venmo|cash app|^online banking transfer conf#", "Payments to people"),
    (r"maintenance fee|overdraft item fee|service fee|non-bank of america atm fee|late fee|interest charge|"
     r"finance charge|credit adjustment|credit for amex error", "Fees & interest"),
    (r"ingles|publix|aldi|food lion|kroger|bi-lo|lidl|trader joe|harris teeter|whole foods|sam'?s club|costco", "Groceries"),
    (r"wendy|mcdonald|pizza|domino|chick-fil|starbucks|^tst\*|restaurant|grill|cafe|taco|burger|chicken|subway|"
     r"bojangles|zaxby|waffle|sonic|dunkin|arby|panera|chipotle|doordash|ubereats|grubhub|bar & |denny|\bkfc\b|"
     r"pizzeria|restauran|\bthai\b|mexican|sushi|bbq|diner", "Dining"),
    (r"^qt\b|quiktrip|spinx|\bshell\b|exxon|\bbp\b|circle k|racetrac|sunoco|marathon|citgo|royal farms|short stop|"
     r"parking|toll|auto ", "Gas & auto"),
    (r"walgreens|\bcvs\b|pharmacy|eyecare|dental|medical|doctor|clinic|hospital|urgent care|optometr|radiology|"
     r"labcorp|quest diag|novant|prisma health|\bhealth\b", "Health"),
    (r"digitalocean|youtube|google|netflix|spotify|tradingview|nintendo|apple\.com|microsoft|openai|anthropic|"
     r"hulu|disney|patreon|github|adobe|dropbox|icloud", "Subscriptions & software"),
    (r"axs\.com|ticketmaster|festival|concert|cinema|theatre|theater|steam|playstation", "Entertainment"),
    (r"airline|delta air|united air|american air|southwest|hotel|hilton|marriott|airbnb|expedia", "Travel"),
    (r"amazon|amzn|lowe'?s|wal-?mart|target|home depot|best buy|ebay|etsy|dollar general|ollie|tj ?maxx|ross ",
     "Shopping"),
]

# Amex download category -> ours
AMEX_CATEGORIES: list[tuple[str, str]] = [
    ("Merchandise & Supplies-Groceries", "Groceries"),
    ("Merchandise & Supplies-Wholesale Stores", "Groceries"),
    ("Merchandise & Supplies-Pharmacies", "Health"),
    ("Business Services-Health Care Services", "Health"),
    ("Restaurant-", "Dining"),
    ("Transportation-", "Gas & auto"),
    ("Communications-", "Phone & internet"),
    ("Business Services-Internet Services", "Subscriptions & software"),
    ("Business Services-Legal Services", "Legal"),
    ("Business Services-", "Services"),
    ("Entertainment-", "Entertainment"),
    ("Travel-", "Travel"),
    ("Fees & Adjustments-", "Fees & interest"),
    ("Other-Education", "Education"),
    ("Other-Charities", "Gifts & charity"),
    ("Merchandise & Supplies-", "Shopping"),
    ("Other-", "Other"),
]


@dataclass(frozen=True, slots=True)
class Item:
    txn: BankTxn
    kind: str       # one of KINDS
    category: str   # spending category, "Income: …", Transfer or Investing
    rule: str       # what decided it: "your rule …", "Amex category …", "built-in …"
    label: str = "" # from your rule, e.g. "Garbage pickup", "VPN"
    offset: bool = False  # the Cash side of a cash expense you logged: in the totals, not listed

    @property
    def month(self) -> str:
        return self.txn.date.strftime("%Y-%m")

    @property
    def spent(self) -> Decimal:
        """Money spent (positive); a refund is negative."""
        return -self.txn.amount if self.kind == "spending" else Decimal(0)


@dataclass(frozen=True, slots=True)
class AmountRule:
    """spending.yaml `checks:` entry: a check (or, with `match`, any line containing that text) whose amount is
    between low and high dollars gets this category and label. For payees a check doesn't name (garbage pickup)."""
    category: str
    low: Decimal
    high: Decimal
    label: str = ""
    match: str = "check #"


@dataclass
class Rules:
    merchants: list[tuple[str, str, str]] = field(default_factory=list)   # (regex, category, label)
    amounts: list[AmountRule] = field(default_factory=list)
    lines: dict[str, tuple[str, str]] = field(default_factory=dict)        # line key -> (category, label), set per line


def load_lines(path: Path = LINES_FILE) -> dict[str, tuple[str, str]]:
    """spending_lines.yaml: one line's category (and label) set on the Spending page, by line key (`BankTxn.key`):
    <key>: {category: Health, label: Prescription, line: "2026-03-14 · Amex · GROCERYCO #12 … · -24.10"}.
    Checked before every rule."""
    if not path.exists():
        return {}
    try:
        doc = yaml.safe_load(path.read_text().expandtabs(4)) or {}
    except yaml.YAMLError as e:
        raise ValueError(f"{path} can't be read: {getattr(e, 'problem', None) or e}") from e
    out: dict[str, tuple[str, str]] = {}
    for k, v in (doc.items() if isinstance(doc, dict) else []):
        if isinstance(v, dict) and v.get("category"):
            out[str(k)] = (str(v["category"]), str(v.get("label") or ""))
    return out


def save_line(key: str, category: str, label: str = "", line: str = "", path: Path = LINES_FILE) -> None:
    """Set one line's category and label, or with an empty category go back to the rules."""
    doc: dict[str, Any] = {}
    if path.exists():
        try:
            d = yaml.safe_load(path.read_text().expandtabs(4)) or {}
            doc = d if isinstance(d, dict) else {}
        except yaml.YAMLError:
            raise ValueError(f"{path} can't be read: fix it by hand first") from None
    category, label = " ".join(category.split()), " ".join(label.split())[:60]
    if category:
        doc[key] = {"category": category, **({"label": label} if label else {}), **({"line": line} if line else {})}
    else:
        doc.pop(key, None)
    tmp = path.with_suffix(".tmp")
    tmp.write_text("# One line's category (and label), set on the Spending page (gitignored). Keyed by line;\n"
                   "# checked before every rule. Remove an entry to let the rules decide again.\n"
                   + (yaml.safe_dump(doc, sort_keys=True, allow_unicode=True, width=120) if doc else ""))
    tmp.replace(path)


def _loose(text: str) -> str:
    """Plain-text rule -> regex that ignores spacing: issuers print one merchant both ways ("GOOGLE *FI", "GOOGLE*FI")."""
    return r"\s*".join(re.escape(c) for c in text if not c.isspace())


def load_rules(path: Path = RULES_FILE) -> Rules:
    """spending.yaml: `merchants:` {text or /regex/: category, or {category, label}} (plain text matches anywhere,
    ignoring case and spaces) and
    `checks:` [{between: [low, high], category, label, match}]."""
    if not path.exists():
        return Rules()
    try:
        # YAML forbids tabs; one typed between a category and its comment shouldn't drop every rule
        doc = yaml.safe_load(path.read_text().expandtabs(4)) or {}
    except yaml.YAMLError as e:
        mark = getattr(e, "problem_mark", None)
        where = f" at line {mark.line + 1}" if mark is not None else ""
        why = getattr(e, "problem", None) or str(e).splitlines()[0]
        raise ValueError(f"{path} can't be read{where}: {why}") from e
    if not isinstance(doc, dict):
        raise ValueError(f"{path} must have a merchants: or checks: section")
    out = Rules()
    for pat, cat in (doc.get("merchants") or {}).items():
        pat = str(pat)
        if not (pat.startswith("/") and pat.endswith("/") and len(pat) > 2):
            pat = _loose(pat)
        else:
            pat = pat[1:-1]
        label = ""
        if isinstance(cat, dict):  # {category: …, label: …}
            if not cat.get("category"):
                raise ValueError(f"{path}: merchant {pat!r} needs a category: (or just the category as its value)")
            cat, label = cat["category"], str(cat.get("label") or "")
        out.merchants.append((pat, str(cat), label))
    for i, r in enumerate(doc.get("checks") or [], 1):
        try:
            low, high = (Decimal(str(x)) for x in r["between"])
            out.amounts.append(AmountRule(category=str(r["category"]), low=min(low, high), high=max(low, high),
                                          label=str(r.get("label") or ""), match=str(r.get("match") or "check #")))
        except (KeyError, TypeError, ValueError, ArithmeticError) as e:
            raise ValueError(f"{path}: checks entry {i} needs between: [low, high] and category: ({e})") from e
    return out


def _merchant(desc: str) -> str:
    """Merchant key for carrying a download's category to a PDF line of the same merchant: first two words,
    digits and punctuation dropped."""
    words = re.sub(r"[^a-z&' ]+", " ", desc.lower()).split()
    return " ".join(words[:2])


def _amex_category(cat: str) -> str:
    for prefix, ours in AMEX_CATEGORIES:
        if cat.startswith(prefix):
            return ours
    return ""


def _kind(category: str) -> str:
    if category == TRANSFER:
        return "transfer"
    if category == INVESTING:
        return "investing"
    if category.startswith("Income"):
        return "income"
    return "spending"


def categorize(books: Books, rules: Rules | None = None) -> list[Item]:
    rules = rules or Rules()
    user = [(re.compile(p, re.IGNORECASE), c, lab) for p, c, lab in rules.merchants]
    builtin = [(re.compile(p, re.IGNORECASE), c) for p, c in BUILTIN]
    accounts = {t.account for t in books.txns}
    # paying an imported card is a transfer to it; a card not imported stays "Other credit cards" (spending)
    own_cards = [re.compile(r"american express|amex epayment|\bamex\b", re.IGNORECASE)] if AMEX in accounts else []
    learned: dict[str, str] = {}
    for t in books.txns:
        if t.category and (c := _amex_category(t.category)):
            learned.setdefault(_merchant(t.description), c)
    out: list[Item] = []
    for t in books.txns:
        desc = t.description
        cat, rule, label = "", "", ""
        if t.key in rules.lines:
            cat, label = rules.lines[t.key]
            rule = "you set this line"
        for rx, c, lab in ([] if cat else user):
            if rx.search(desc):
                cat, rule, label = c, f"your rule “{rx.pattern}”", lab
                break
        if not cat:
            for ar in rules.amounts:
                if ar.match.lower() in desc.lower() and ar.low <= abs(t.amount) <= ar.high:
                    cat, label = ar.category, ar.label
                    rule = f"your checks rule: {ar.match.strip()} of ${ar.low}–${ar.high}" + (f" ({ar.label})" if ar.label else "")
                    break
        if not cat and t.account != AMEX and any(rx.search(desc) for rx in own_cards):
            cat, rule = TRANSFER, "payment to a card whose statements are imported"
        if not cat and t.section in ("Fees", "Interest Charged", "Service fees"):
            cat, rule = "Fees & interest", f"statement section “{t.section}”"
        if not cat:
            for rx, c in builtin[:3]:  # transfers first: a card payment line may name a merchant
                if rx.search(desc):
                    cat, rule = c, "built-in transfer rule"
                    break
        if not cat and t.category and (c := _amex_category(t.category)):
            cat, rule = c, f"Amex category “{t.category}”"
        if not cat and (c := learned.get(_merchant(desc), "")):
            cat, rule = c, "Amex category of the same merchant"
        if not cat:
            for rx, c in builtin[3:]:
                if rx.search(desc):
                    cat, rule = c, f"built-in rule “{rx.pattern[:40]}”"
                    break
        if not cat:
            cat, rule = (UNCATEGORIZED if t.amount < 0 or t.account == AMEX else "Income: Other deposits"), "no rule matched"
        kind = _kind(cat)
        if kind == "income" and t.amount < 0:  # e.g. a deposit returned: still income, negative
            pass
        out.append(Item(txn=t, kind=kind, category=cat, rule=rule, label=label))
    return out


@dataclass
class Summary:
    months: list[str]                                   # "YYYY-MM", oldest first
    spent: dict[str, dict[str, Decimal]]                # month -> category -> spent
    income: dict[str, Decimal]
    invested: dict[str, Decimal]                        # money sent to brokerages/exchanges, net
    categories: list[tuple[str, Decimal]]               # over the months shown, largest first


@dataclass(frozen=True, slots=True)
class CashEntry:
    id: str
    date: date
    amount: Decimal   # spent, positive
    category: str
    note: str = ""
    received: bool = False  # cash that came in (a gift): income, and more cash to spend


def load_cash(path: Path = CASH_FILE) -> list[CashEntry]:
    """spending_cash.yaml: cash you spent, logged on the Spending page (or by hand):
    - {id, date: 2026-12-20, amount: 20, category: Dining, note: tip}
    - {id, date: 2026-12-25, amount: 100, category: "Income: Gifts", note: from grandma, received: true}"""
    if not path.exists():
        return []
    try:
        doc = yaml.safe_load(path.read_text().expandtabs(4)) or []
    except yaml.YAMLError as e:
        raise ValueError(f"{path} can't be read: {getattr(e, 'problem', None) or e}") from e
    out: list[CashEntry] = []
    for i, r in enumerate(doc if isinstance(doc, list) else [], 1):
        try:
            d = r["date"] if isinstance(r["date"], date) else date.fromisoformat(str(r["date"]))
            out.append(CashEntry(id=str(r.get("id") or f"line{i}"), date=d, amount=abs(Decimal(str(r["amount"]))),
                                 category=str(r["category"]), note=str(r.get("note") or ""),
                                 received=bool(r.get("received"))))
        except (KeyError, TypeError, ValueError, ArithmeticError) as e:
            raise ValueError(f"{path}: entry {i} needs date, amount and category ({e})") from e
    return out


def save_cash(entries: list[CashEntry], path: Path = CASH_FILE) -> None:
    rows = [{"id": e.id, "date": e.date.isoformat(), "amount": float(e.amount) if e.amount != int(e.amount) else int(e.amount),
             "category": e.category, **({"note": e.note} if e.note else {}), **({"received": True} if e.received else {})}
            for e in sorted(entries, key=lambda e: (e.date, e.id))]
    tmp = path.with_suffix(".tmp")
    tmp.write_text("# Cash you spent, logged on the Spending page (gitignored). Each moves its amount out of the\n"
                   "# Cash category (your ATM withdrawals) into its own category, so nothing counts twice.\n"
                   + (yaml.safe_dump(rows, sort_keys=False, allow_unicode=True) if rows else ""))
    tmp.replace(path)


def cash_items(entries: list[CashEntry]) -> list[Item]:
    """Each logged cash expense: spending in its category, and the same amount taken off Cash (the withdrawals,
    already counted as spending), so the total stays right and Cash shrinks to what isn't logged yet. Cash received
    (a gift) is income and, like a withdrawal, adds to Cash until what it bought is logged."""
    out: list[Item] = []
    for e in entries:
        if e.received:
            # income; and like a withdrawal it is cash to spend, counted under Cash until you log what it bought
            t = BankTxn(account=CASH_ACCOUNT, date=e.date, description=e.note or "Cash received", amount=e.amount,
                        section="cash", ref=f"cash:{e.id}", source=str(CASH_FILE))
            cat = e.category if e.category.startswith("Income") else f"Income: {e.category}"
            out.append(Item(txn=t, kind="income", category=cat, rule="cash you logged as received"))
            out.append(Item(txn=replace(t, amount=-e.amount, ref=f"cash:{e.id}:offset"), kind="spending", category=CASH,
                            rule="cash received, not yet logged as spent", offset=True))
            continue
        t = BankTxn(account=CASH_ACCOUNT, date=e.date, description=e.note or "Cash", amount=-e.amount,
                    section="cash", ref=f"cash:{e.id}", source=str(CASH_FILE))
        out.append(Item(txn=t, kind=_kind(e.category), category=e.category, rule="cash you logged"))
        out.append(Item(txn=replace(t, amount=e.amount, ref=f"cash:{e.id}:offset"), kind="spending", category=CASH,
                        rule=f"logged as {e.category}", offset=True))
    return out


def summarize(items: list[Item], months: list[str]) -> Summary:
    keep = set(months)
    spent: dict[str, dict[str, Decimal]] = {m: defaultdict(Decimal) for m in months}
    income: dict[str, Decimal] = {m: Decimal(0) for m in months}
    invested: dict[str, Decimal] = {m: Decimal(0) for m in months}
    totals: dict[str, Decimal] = defaultdict(Decimal)
    for it in items:
        m = it.month
        if m not in keep:
            continue
        if it.kind == "spending":
            spent[m][it.category] += it.spent
            totals[it.category] += it.spent
        elif it.kind == "income":
            income[m] += it.txn.amount
        elif it.kind == "investing":
            invested[m] -= it.txn.amount
    cats = sorted(totals.items(), key=lambda kv: -kv[1])
    return Summary(months=months, spent={m: dict(v) for m, v in spent.items()}, income=income, invested=invested,
                   categories=cats)


def all_months(items: list[Item]) -> list[str]:
    if not items:
        return []
    lo, hi = min(it.txn.date for it in items), max(it.txn.date for it in items)
    out, y, m = [], lo.year, lo.month
    while (y, m) <= (hi.year, hi.month):
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def coverage(books: Books) -> list[dict[str, Any]]:
    """Per account: first and last day it has lines for, statements read, and any statement that didn't add up."""
    out: list[dict[str, Any]] = []
    for acct in sorted({t.account for t in books.txns} | {s.account for s in books.statements}):
        ds = [t.date for t in books.txns if t.account == acct]
        sts = [s for s in books.statements if s.account == acct]
        out.append({"account": acct, "first": min(ds) if ds else None, "last": max(ds) if ds else None,
                    "statements": len(sts), "lines": len(ds), "problems": [s for s in sts if s.problem]})
    return out
