"""Mark a received token as spam from the Transactions page, and undo it.

A mark is an overrides.yaml rule (chain + tx + wallet + token, direction in) appended as a self-contained block, so
every later run applies it. The same change is made to classified.csv at once, so the page shows it without a re-run.
The block also keeps what the rows were before (`was_*`: ignored by overrides.apply_overrides), so Undo can put them
back the same way. The rest of overrides.yaml (the user's own rules and comments) is never rewritten.
"""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass
from pathlib import Path

import yaml

OVERRIDES = "overrides.yaml"
CLASSIFIED = "classified.csv"
SUBTYPE = "spam_marked"
REASON = "marked as spam on the Transactions page"
HEAD = "# marked as spam on the Transactions page; Undo there removes this block"


@dataclass(frozen=True)
class Mark:
    chain: str
    tx: str
    wallet: str
    token: str

    def matches(self, r: dict[str, str]) -> bool:
        return (r["chain"], r["tx_hash"], r["wallet"], r["token"]) == (self.chain, self.tx, self.wallet, self.token) \
            and not r["amount"].startswith("-") and r["amount"].strip("0.") != ""


def _q(v: str) -> str:
    return json.dumps(v)  # a JSON string is a valid double-quoted YAML scalar (a 0x… hash stays a string)


def _block(m: Mark, was: tuple[str, str, str]) -> str:
    return "\n".join([HEAD, f"- chain: {_q(m.chain)}", f"  tx_hash: {_q(m.tx)}", f"  wallet: {_q(m.wallet)}",
                      f"  token: {_q(m.token)}", "  direction: in", "  classification: OTHER",
                      f"  subtype: {SUBTYPE}", f"  reason: {_q(REASON)}", f"  was_classification: {_q(was[0])}",
                      f"  was_subtype: {_q(was[1])}", f"  was_reason: {_q(was[2])}"]) + "\n"


def _blocks(text: str) -> list[tuple[str, Mark, tuple[str, str, str]]]:
    """(exact text, mark, what it was) of every block this module wrote."""
    out = []
    parts = text.split(HEAD + "\n")
    for p in parts[1:]:
        lines = p.splitlines(keepends=True)
        body = []
        for i, line in enumerate(lines):
            if i and not line.startswith("  "):
                break
            body.append(line)
        raw = "".join(body)
        try:
            [d] = yaml.safe_load(raw)
        except (ValueError, TypeError, yaml.YAMLError):
            continue
        out.append((HEAD + "\n" + raw, Mark(str(d["chain"]), str(d["tx_hash"]), str(d["wallet"]), str(d["token"])),
                    (str(d.get("was_classification", "")), str(d.get("was_subtype", "")), str(d.get("was_reason", "")))))
    return out


def marks(root: Path) -> set[Mark]:
    p = root / OVERRIDES
    return {m for _t, m, _w in _blocks(p.read_text())} if p.exists() else set()


def _rewrite(root: Path, m: Mark, cls: str, sub: str, reason: str) -> tuple[str, str, str] | None:
    """Set the matching classified.csv rows; returns what the first of them was (None: no such row)."""
    p = root / CLASSIFIED
    with p.open(newline="") as f:
        rd = csv.DictReader(f)
        cols, rows = list(rd.fieldnames or []), list(rd)
    was = None
    for r in rows:
        if m.matches(r):
            was = was or (r["classification"], r["subtype"], r["reason"])
            r["classification"], r["subtype"], r["reason"] = cls, sub, reason
    if was is not None:
        tmp = p.with_suffix(".csv.tmp")
        with tmp.open("w", newline="") as f:
            w = csv.DictWriter(f, cols)
            w.writeheader()
            w.writerows(rows)
        tmp.replace(p)
    return was


def mark(root: Path, m: Mark) -> bool:
    """Mark this received token as spam. False when classified.csv has no such receipt."""
    if m in marks(root):
        return True
    was = _rewrite(root, m, "OTHER", SUBTYPE, f"user-confirmed: {REASON}")
    if was is None:
        return False
    p = root / OVERRIDES
    text = p.read_text() if p.exists() else ""
    sep = "" if not text or text.endswith("\n\n") else ("\n" if text.endswith("\n") else "\n\n")
    p.write_text(text + sep + _block(m, was))
    return True


def unmark(root: Path, m: Mark) -> bool:
    """Undo a mark: its block leaves overrides.yaml and the rows get back what they were."""
    p = root / OVERRIDES
    if not p.exists():
        return False
    text = p.read_text()
    for raw, mk, was in _blocks(text):
        if mk == m:
            cut = "\n" + raw if "\n\n" + raw in text else raw  # with the blank line mark() put before it
            p.write_text(text.replace(cut, "", 1))
            _rewrite(root, m, *was)
            return True
    return False
