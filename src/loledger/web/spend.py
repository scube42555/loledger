"""Spending page: bank and card statements (banking.py) categorized (spending.py), by month."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import yaml

from .. import banking
from .. import spending as sp
from .. import spendforecast as sf

NOTES_FILE = Path("spending_notes.yaml")
OLD_NOTES_FILE = Path("data/spending_notes.json")
SLOTS = 8          # chart colours: the 7 largest categories (over all months, so a filter never repaints one) + Other
LIST_LIMIT = 500
OTHER = "__other"  # category filter: everything the chart folds into Other


@dataclass
class Filters:
    period: str = "12m"   # 12m (last 12 months, this one included), YYYY, or all
    month: str = ""
    category: str = ""
    account: str = ""
    kind: str = "spending"
    q: str = ""
    span: str = ""        # "all": the line list covers every month, whatever period the charts show

    @classmethod
    def parse(cls, args: Any) -> Filters:
        f = cls(period=args.get("period", "12m") or "12m", month=args.get("month", ""), category=args.get("category", ""),
                account=args.get("account", ""), kind=args.get("kind", "spending"), q=args.get("q", "").strip(),
                span="all" if args.get("span") == "all" else "")
        if f.kind not in (*sp.KINDS, "all"):
            f.kind = "spending"
        return f


def _read_notes(root: Path) -> dict[str, Any]:
    p = root / NOTES_FILE
    if p.exists():
        try:
            d = yaml.safe_load(p.read_text()) or {}
        except yaml.YAMLError:
            return {}
        return d if isinstance(d, dict) else {}
    old = root / OLD_NOTES_FILE  # where comments were kept before: moved on first read
    if old.exists():
        try:
            d = json.loads(old.read_text())
        except (ValueError, OSError):
            return {}
        return {str(k): {"note": str(v)} for k, v in d.items()} if isinstance(d, dict) else {}
    return {}


def load_notes(root: Path) -> dict[str, str]:
    """Your comments on bank and card lines, by line key (`BankTxn.key`)."""
    out: dict[str, str] = {}
    for k, v in _read_notes(root).items():
        note = v.get("note") if isinstance(v, dict) else v
        if note:
            out[str(k)] = str(note)
    return out


def save_note(root: Path, key: str, note: str, line: str = "") -> None:
    """Set (or, when empty, remove) the comment on one line, in spending_notes.yaml (written atomically). Each entry
    also records the line it belongs to, so the file reads on its own."""
    notes = _read_notes(root)
    note = " ".join(note.split())[:500]
    if note:
        prev = notes.get(key)
        notes[key] = {"note": note, "line": line or (prev.get("line", "") if isinstance(prev, dict) else "")}
        if not notes[key]["line"]:
            del notes[key]["line"]
    else:
        notes.pop(key, None)
    p = root / NOTES_FILE
    tmp = p.with_suffix(".tmp")
    tmp.write_text("# Your comments on Spending page lines (written by the page; gitignored).\n"
                   + (yaml.safe_dump(notes, sort_keys=True, allow_unicode=True, width=120) if notes else ""))
    tmp.replace(p)
    (root / OLD_NOTES_FILE).unlink(missing_ok=True)


def line_text(it: sp.Item) -> str:
    t = it.txn
    return f"{t.date.isoformat()} · {t.account} · {t.description} · {t.amount}"


def months_for(period: str, every: list[str], today: date) -> list[str]:
    if period == "all":
        return every
    if period.isdigit() and len(period) == 4:
        return [m for m in every if m.startswith(period)]
    y, m = today.year, today.month
    out = []
    for _ in range(12):
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    return [x for x in reversed(out) if x in every]


def build(root: Path, args: Any, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    books = banking.load(root / banking.BANKS_DIR, root / banking.CACHE_FILE)
    rules_error = ""
    try:
        rules = sp.load_rules(root / sp.RULES_FILE)
    except ValueError as e:
        rules, rules_error = sp.Rules(), str(e)
    try:
        rules.lines = sp.load_lines(root / sp.LINES_FILE)
    except ValueError as e:
        rules_error = (rules_error + "; " if rules_error else "") + str(e)
    items = sp.categorize(books, rules)
    try:
        cash = sp.load_cash(root / sp.CASH_FILE)
    except ValueError as e:
        cash, rules_error = [], (rules_error + "; " if rules_error else "") + str(e)
    items += sp.cash_items(cash)
    try:
        marks = sf.load_marks(root / sf.RECURRING_FILE)
        changes = sf.load_changes(root / sf.RECURRING_FILE)
        added = sf.load_added(root / sf.RECURRING_FILE)
        names = sf.load_names(root / sf.RECURRING_FILE)
    except ValueError as e:
        marks, changes, added, names = {}, {}, [], {}
        rules_error = (rules_error + "; " if rules_error else "") + str(e)
    fc = sf.forecast(items, marks, today, changes, added, names)
    repeating = {r.key: r for r in fc.recurring if not r.ended}
    notes = load_notes(root)
    f = Filters.parse(args)
    every = sp.all_months(items)
    months = months_for(f.period, every, today)
    summary = sp.summarize(items, months)
    this_month = today.strftime("%Y-%m")
    complete = [m for m in months if m < this_month]
    spent_complete = sum((sum(summary.spent[m].values(), Decimal(0)) for m in complete), Decimal(0))
    total_spent = sum((v for _, v in summary.categories), Decimal(0))
    total_income = sum(summary.income.values(), Decimal(0))
    total_invested = sum(summary.invested.values(), Decimal(0))

    # colours follow the category: rank over every month, not the period shown
    overall = sp.summarize(items, every).categories
    top = [c for c, v in overall if v > 0][:SLOTS - 1]
    shown = [c for c in top if any(summary.spent[m].get(c) for m in months)]
    other = [c for c, _ in summary.categories if c not in top]
    series = [{"label": c, "slot": top.index(c) + 1,
               "data": [float(summary.spent[m].get(c, 0)) for m in months]} for c in shown]
    if other:
        series.append({"label": "Other", "slot": SLOTS,
                       "data": [float(sum((summary.spent[m].get(c, Decimal(0)) for c in other), Decimal(0))) for m in months]})

    rows = []
    for m in months:
        s = sum(summary.spent[m].values(), Decimal(0))
        rows.append({"month": m, "spent": s, "income": summary.income[m], "invested": summary.invested[m],
                     "net": summary.income[m] - s, "partial": m >= this_month})

    keep = set(months)
    listed = set(every) if f.span == "all" else keep
    hits = [it for it in items if it.month in listed and not it.offset
            and (f.kind == "all" or it.kind == f.kind)
            and (not f.month or it.month == f.month)
            and (not f.category or it.category == f.category
                 or f.category == OTHER and it.kind == "spending" and it.category not in top)
            and (not f.account or it.txn.account == f.account)
            and (not f.q or f.q.lower() in f"{it.txn.description} {it.label} {notes.get(it.txn.key, '')}".lower())]
    hits.sort(key=lambda it: (it.txn.date, it.txn.description), reverse=True)
    n_months = max(len(complete), 1)
    years = sorted({m[:4] for m in every}, reverse=True)
    return {
        "periods": [("12m", "Last 12 months"), *((y, y) for y in years), ("all", "All")],
        "f": f, "months": months, "rows": rows, "series": series, "years": years,
        "categories": [{"name": c, "total": v, "avg": v / len(months) if months else Decimal(0),
                        "share": (v / total_spent * 100) if total_spent else Decimal(0)} for c, v in summary.categories],
        "avg_spent": spent_complete / n_months, "n_complete": len(complete),
        "total_spent": total_spent, "total_income": total_income, "total_invested": total_invested,
        "notes": notes, "line_text": line_text, "items": hits[:LIST_LIMIT], "n_items": len(hits), "items_total": sum((it.txn.amount for it in hits), Decimal(0)),
        "accounts": sorted({t.account for t in books.txns} | ({sp.CASH_ACCOUNT} if cash else set())),
        "all_categories": sorted({it.category for it in items}), "other_value": OTHER,
        "other_names": other,
        "spend_categories": sorted({it.category for it in items if it.kind == "spending" and it.category != sp.CASH}),
        "today": today.isoformat(), "n_cash": len(cash),
        "fc": fc, "repeating": repeating, "rec_names": names, "marks": marks, "mkey": sf.merchant_key,
        "month_name": lambda m: date(int(m[:4]), int(m[5:7]), 1).strftime("%B %Y"), "every_label": sf.EVERY_LABEL,
        "fc_series": [{"label": "Typical other spending", "slot": 8, "data": [float(m.typical) for m in fc.months]},
                      {"label": "Monthly bills & subscriptions", "slot": 3, "data": [float(m.monthly) for m in fc.months]},
                      {"label": "Yearly & quarterly renewals", "slot": 1, "data": [float(m.renewals) for m in fc.months]}],
        "fc_due": [[f"{x.rec.name[:40]} {x.when:%b %-d}: ${x.amount:,.0f}" for x in m.due if x.rec.every != "month"]
                   for m in fc.months],
        "coverage": sp.coverage(books), "problems": books.problems,
        "uncategorized": sum(1 for it in items if it.category == sp.UNCATEGORIZED and it.month in keep),
        "has_rules": (root / sp.RULES_FILE).exists(), "line_set": rules.lines, "rules_error": rules_error, "empty": not books.txns,
    }


def set_repeat(root: Path, key: str, every: str, line: str = "") -> None:
    """How a merchant's charges repeat (month | quarter | year | none), or "" to detect it again."""
    sf.save_mark(key, every, line, root / sf.RECURRING_FILE)


def add_subscription(root: Path, name: str, amount: str, every: str, start: str) -> None:
    sf.save_added(name, amount, every, start, root / sf.RECURRING_FILE)


def remove_subscription(root: Path, key: str) -> None:
    sf.remove_entry(key, root / sf.RECURRING_FILE)


def set_line(root: Path, key: str, category: str, label: str = "", line: str = "") -> None:
    """One line's category and label (empty category: back to the rules)."""
    sp.save_line(key, category, label, line, root / sp.LINES_FILE)


def set_name(root: Path, key: str, name: str) -> None:
    sf.save_name(key, name, root / sf.RECURRING_FILE)


def set_change(root: Path, key: str, amount: str, start: str) -> None:
    """A known price change for a recurring charge (empty amount removes it)."""
    sf.save_change(key, amount, start, root / sf.RECURRING_FILE)


def add_cash(root: Path, when: str, amount: str, category: str, note: str, received: bool = False) -> None:
    """Log one cash expense (raises ValueError with a readable message)."""
    import secrets
    try:
        d = date.fromisoformat(when)
    except ValueError:
        raise ValueError("Enter the date the cash was spent.") from None
    try:
        amt = abs(Decimal(amount.replace("$", "").replace(",", "").strip()))
    except ArithmeticError:
        raise ValueError("Enter the amount, e.g. 20 or 12.50.") from None
    if not amt:
        raise ValueError("Enter the amount, e.g. 20 or 12.50.")
    category = " ".join(category.split()) or ("Income: Gifts" if received else "")
    if not category:
        raise ValueError("Pick or type a category.")
    if received and not category.startswith("Income"):
        category = f"Income: {category}"
    entries = sp.load_cash(root / sp.CASH_FILE)
    entries.append(sp.CashEntry(id=secrets.token_hex(4), date=d, amount=amt, category=category,
                                note=" ".join(note.split())[:200], received=received))
    sp.save_cash(entries, root / sp.CASH_FILE)


def delete_cash(root: Path, entry_id: str) -> None:
    entries = sp.load_cash(root / sp.CASH_FILE)
    sp.save_cash([e for e in entries if e.id != entry_id], root / sp.CASH_FILE)
