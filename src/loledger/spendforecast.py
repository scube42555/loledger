"""Spending forecast: recurring charges (subscriptions, bills, yearly renewals) found in the bank and card lines,
plus the typical rest of the spending, projected over the coming months, with a heads-up for months that will
cost noticeably more (usually yearly renewals falling due).

Recurring charges are grouped by merchant (`merchant_key`: the description's first words, reference codes
dropped, so "GOOGLE *FI WMB2QG" and "GOOGLE *FI 4MDB8T" are one merchant). A group repeats:
  monthly    gaps around a month (3+ charges)
  quarterly  gaps around three months (3+ charges)
  yearly     gaps around a year (2+ charges)
A charge seen only once can't be told apart from a one-off purchase: you mark it (and correct any group) on the
Spending page, saved in `spending_recurring.yaml` (gitignored) by merchant key:
  chartsite pro: {every: year, line: "2026-03-14 · Amex · CHARTSITE*PRO NEW YORK · -199.00"}
every: month | quarter | year | none (not recurring: never forecast, counted in the typical spending).
A recurring charge that has missed its due date by more than its grace (judged against the newest line of its
account, so statements not downloaded yet don't end it) has ended.
"""

from __future__ import annotations

import calendar
import re
import statistics
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

import yaml

from .spending import CASH, Item

RECURRING_FILE = Path("spending_recurring.yaml")
EVERY = ("month", "quarter", "year")
EVERY_LABEL = {"month": "monthly", "quarter": "quarterly", "year": "yearly", "none": "not recurring"}
MONTHS_STEP = {"month": 1, "quarter": 3, "year": 12}
GRACE = {"month": timedelta(days=20), "quarter": timedelta(days=45), "year": timedelta(days=45)}
HORIZON = 12            # months forecast, starting next month
SOON = timedelta(days=30)
# a month is flagged when the renewals (yearly and quarterly charges) due in it come to at least this much
ALERT_MIN = Decimal(100)
PROCESSORS = {"paypal", "pp", "sq", "tst", "sp", "py", "pos", "purchase", "recurring", "checkcard", "debit", "card"}
SUBSCRIPTIONS = "Subscriptions & software"


def merchant_key(it: Item) -> str:
    """The merchant a line is grouped under: its label when a rule gives one ("Garbage pickup"), else the first two
    words of the description with reference codes (any word with a digit) and payment processors dropped."""
    if it.label:
        return it.label.lower()
    words = []
    for w in re.split(r"[\s*]+", it.txn.description.lower()):
        if any(c.isdigit() for c in w):
            continue
        words += re.sub(r"[^a-z&']+", " ", w).split()
    words = [w for w in words if w not in PROCESSORS] or words
    return " ".join(words[:2])


def display_name(key: str) -> str:
    """'acme insurance' -> 'Acme Insurance'; short words and ones with '&' in capitals ('AT&T', 'AAA')."""
    return " ".join(w.upper() if len(w) <= 3 or "&" in w else w.capitalize() for w in key.split())


def add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    y, m = d.year + y, m + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def month_key(d: date) -> str:
    return d.strftime("%Y-%m")


# -- your marks -------------------------------------------------------------------------------------------------
def load_marks(path: Path = RECURRING_FILE) -> dict[str, str]:
    """spending_recurring.yaml -> {merchant key: month | quarter | year | none}. An unreadable file raises ValueError."""
    if not path.exists():
        return {}
    try:
        doc = yaml.safe_load(path.read_text().expandtabs(4)) or {}
    except yaml.YAMLError as e:
        raise ValueError(f"{path} can't be read: {getattr(e, 'problem', None) or e}") from e
    out: dict[str, str] = {}
    for k, v in (doc.items() if isinstance(doc, dict) else []):
        every = str((v.get("every") if isinstance(v, dict) else v) or "").strip().lower()
        every = {"monthly": "month", "quarterly": "quarter", "yearly": "year", "annual": "year", "annually": "year",
                 "no": "none", "never": "none", "false": "none"}.get(every, every)
        if every in (*EVERY, "none"):
            out[str(k).strip().lower()] = every
    return out


def save_mark(key: str, every: str, line: str = "", path: Path = RECURRING_FILE) -> None:
    """Set how a merchant repeats (every = month | quarter | year | none), or with every = "" go back to detecting it
    from the lines. Rewrites spending_recurring.yaml atomically; entries keep the line they were marked from."""
    doc: dict[str, Any] = {}
    if path.exists():
        try:
            d = yaml.safe_load(path.read_text().expandtabs(4)) or {}
            doc = d if isinstance(d, dict) else {}
        except yaml.YAMLError:
            raise ValueError(f"{path} can't be read: fix it by hand first") from None
    key = key.strip().lower()
    if not key:
        return
    if every in (*EVERY, "none"):
        old = doc.get(key)
        prev: dict[str, Any] = old if isinstance(old, dict) else {}
        doc[key] = {"every": every, **({"line": line or prev.get("line")} if line or prev.get("line") else {})}
    elif every == "":
        doc.pop(key, None)
    else:
        raise ValueError(f"unknown repeat {every!r}")
    tmp = path.with_suffix(".tmp")
    tmp.write_text("# How your charges repeat, set on the Spending page (gitignored). Keyed by merchant;\n"
                   "# every: month | quarter | year | none (not recurring). Remove an entry to let the page detect it.\n"
                   + (yaml.safe_dump(doc, sort_keys=True, allow_unicode=True, width=120) if doc else ""))
    tmp.replace(path)


# -- detection ---------------------------------------------------------------------------------------------------
@dataclass
class Recurring:
    key: str
    name: str                # for display: the rule's label, else the merchant key in title case
    description: str         # the newest line's description
    category: str
    account: str
    every: str               # month | quarter | year
    source: str              # "detected" | "you"
    amount: Decimal          # expected per charge
    last: date
    next: date               # first expected charge after today
    charges: int
    ended: bool = False
    items: list[Item] = field(default_factory=list)

    @property
    def per_year(self) -> Decimal:
        return self.amount * 12 / MONTHS_STEP[self.every]

    @property
    def label(self) -> str:
        return EVERY_LABEL[self.every]


def _charges(items: list[Item]) -> list[tuple[date, Decimal]]:
    """One charge per day (lines of the same merchant on one day are one charge), refunds netted."""
    by: dict[date, Decimal] = defaultdict(Decimal)
    for it in items:
        by[it.txn.date] += it.spent
    return sorted((d, v) for d, v in by.items() if v > 0)


def detect_every(charges: list[tuple[date, Decimal]]) -> str:
    """month | quarter | year from the gaps between the last few charges, or "" when they don't repeat evenly."""
    recent = charges[-7:]
    if len(recent) < 2:
        return ""
    gaps = [(b[0] - a[0]).days for a, b in zip(recent, recent[1:])]
    g = statistics.median(gaps)
    def steady(lo: int, hi: int) -> bool:
        return sum(lo <= x <= hi for x in gaps) >= max(1, round(len(gaps) * 0.7))
    if 26 <= g <= 35 and steady(20, 40) and (len(recent) >= 3 or recent[0][1] == recent[1][1]):
        return "month"  # 3+ charges, or 2 of the same amount (a new subscription)
    if len(recent) >= 3 and 80 <= g <= 100 and steady(70, 110):
        return "quarter"
    if 350 <= g <= 380 and steady(335, 395):
        return "year"
    return ""


def _amount(charges: list[tuple[date, Decimal]], every: str) -> Decimal:
    if every == "year" or len(charges) < 3:
        return charges[-1][1]
    return Decimal(statistics.median([v for _, v in charges[-3:]]))


def find_recurring(items: list[Item], marks: dict[str, str], today: date) -> tuple[list[Recurring], set[str]]:
    """Recurring charges (active and ended) and the merchant keys they cover (so the typical spending leaves them
    out). Only spending lines count; cash, unlabelled checks and offsets never repeat on their own."""
    newest: dict[str, date] = {}
    for it in items:
        newest[it.txn.account] = max(newest.get(it.txn.account, it.txn.date), it.txn.date)
    groups: dict[str, list[Item]] = defaultdict(list)
    for it in items:
        if it.kind == "spending" and not it.offset and it.category != CASH:
            k = merchant_key(it)
            if k and k != "check":
                groups[k].append(it)
    out: list[Recurring] = []
    covered: set[str] = set()
    for k, its in groups.items():
        mark = marks.get(k, "")
        if mark == "none":
            continue
        ch = _charges(its)
        if not ch:
            continue
        every = mark or detect_every(ch)
        if not every:
            continue
        covered.add(k)
        last_d = ch[-1][0]
        nxt = add_months(last_d, MONTHS_STEP[every])
        acct = max(its, key=lambda it: it.txn.date).txn.account
        ended = newest.get(acct, last_d) > nxt + GRACE[every]
        n = 1
        while nxt <= today:
            n += 1
            nxt = add_months(last_d, MONTHS_STEP[every] * n)
        latest = max(its, key=lambda it: it.txn.date)
        out.append(Recurring(key=k, name=latest.label or display_name(k), description=latest.txn.description, category=latest.category, account=acct,
                             every=every, source="you" if mark else "detected", amount=_amount(ch, every), last=last_d,
                             next=nxt, charges=len(ch), ended=ended, items=its))
    out.sort(key=lambda r: (r.ended, -r.per_year))
    return out, covered


def candidates(items: list[Item], marks: dict[str, str], covered: set[str], today: date) -> list[Item]:
    """Subscription charges seen once in the last 13 months that you haven't said anything about: they may renew
    (monthly, or yearly in a year's time). Newest first."""
    since = add_months(today, -13)
    groups: dict[str, list[Item]] = defaultdict(list)
    for it in items:
        if it.kind == "spending" and not it.offset and it.txn.amount < 0:
            groups[merchant_key(it)].append(it)
    out = []
    for k, its in groups.items():
        if k in covered or k in marks or not k:
            continue
        recent = [it for it in its if it.txn.date >= since]
        if len(recent) == 1 and len(its) == 1 and recent[0].category == SUBSCRIPTIONS:
            out.append(recent[0])
    out.sort(key=lambda it: it.txn.date, reverse=True)
    return out


# -- forecast ----------------------------------------------------------------------------------------------------
@dataclass
class Due:
    when: date
    rec: Recurring


@dataclass
class Month:
    month: str
    typical: Decimal          # the rest of the spending: average of the last 12 complete months
    monthly: Decimal          # monthly recurring charges due
    renewals: Decimal         # yearly and quarterly charges due
    due: list[Due]

    @property
    def total(self) -> Decimal:
        return self.typical + self.monthly + self.renewals


@dataclass
class Forecast:
    months: list[Month]
    typical: Decimal
    typical_months: int
    recurring: list[Recurring]
    soon: list[Due]
    alerts: list[Month]
    candidates: list[Item]
    average: Decimal          # the forecast's average month

    @property
    def per_year(self) -> Decimal:
        return sum((r.per_year for r in self.recurring if not r.ended), Decimal(0))


def typical_spending(items: list[Item], covered: set[str], today: date) -> tuple[Decimal, int]:
    """Average monthly spending outside the recurring charges, over the last 12 complete months that have lines."""
    this = month_key(today)
    by: dict[str, Decimal] = defaultdict(Decimal)
    first = min((it.txn.date for it in items), default=today)
    for it in items:
        if it.kind != "spending" or it.month >= this:
            continue
        if not it.offset and it.category != CASH and merchant_key(it) in covered:
            continue
        by[it.month] += it.spent
    months: list[str] = []
    d = add_months(today.replace(day=1), -1)
    while len(months) < 12 and month_key(d) >= month_key(first):
        months.append(month_key(d))
        d = add_months(d, -1)
    if not months:
        return Decimal(0), 0
    return sum((by.get(m, Decimal(0)) for m in months), Decimal(0)) / len(months), len(months)


def forecast(items: list[Item], marks: dict[str, str], today: date) -> Forecast:
    recs, covered = find_recurring(items, marks, today)
    typical, n = typical_spending(items, covered, today)
    start = add_months(today.replace(day=1), 1)
    end = add_months(start, HORIZON)
    keys = [month_key(add_months(start, i)) for i in range(HORIZON)]
    due: dict[str, list[Due]] = {k: [] for k in keys}
    soon: list[Due] = []
    for r in recs:
        if r.ended:
            continue
        d, i = r.next, 1
        while d < end:
            if d - today <= SOON:
                soon.append(Due(d, r))
            if d >= start:
                due[month_key(d)].append(Due(d, r))
            d = add_months(r.next, MONTHS_STEP[r.every] * i)
            i += 1
    months = []
    for k in keys:
        ds = sorted(due[k], key=lambda x: (x.when, x.rec.name))
        months.append(Month(month=k, typical=typical, due=ds,
                            monthly=sum((x.rec.amount for x in ds if x.rec.every == "month"), Decimal(0)),
                            renewals=sum((x.rec.amount for x in ds if x.rec.every != "month"), Decimal(0))))
    avg = sum((m.total for m in months), Decimal(0)) / len(months)
    alerts = [m for m in months if m.renewals >= ALERT_MIN]
    soon.sort(key=lambda x: (x.when, x.rec.name))
    return Forecast(months=months, typical=typical, typical_months=n, recurring=recs, soon=soon, alerts=alerts,
                    candidates=candidates(items, marks, covered, today), average=avg)
