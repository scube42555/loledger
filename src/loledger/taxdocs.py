"""Other tax documents: Forms 1099-DIV and 1099-INT (dividends and interest from outside crypto).

A broker's PDF (often a "consolidated 1099" holding several forms) is read as text and each form's boxes are
picked up by their printed names, best-effort; the user checks and corrects them before saving, or enters them by
hand. Saved under data/tax_docs/<year>/<id>.json (private, git-ignored), with the original file next to it.

PDFs can also be dropped into exports/tax_docs/ (any subfolder; the folder name, or else the file name, becomes the
payer): scan_folder() adds each new one (by content hash) to the year printed on it, marked to be checked. A form
removed in the app is remembered (data/tax_docs/ignored.json), so it isn't added again from the folder.

Used by the tax page (listed per year; qualified dividends + capital gain distributions feed the tax estimate)
and the Portfolio's average monthly taxable amount (taxable() spread evenly over the year's months: the forms
give yearly totals, not payment dates).
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import uuid
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

DATA_DIR = "data/tax_docs"
DROP_DIR = "exports/tax_docs"
PARSER = 2  # bump when the parser learns a new layout: files it set aside are read again
D0 = Decimal(0)

# form -> [(box, label, phrases that name it on the form; the first is the label's own wording)]
BOXES: dict[str, list[tuple[str, str, tuple[str, ...]]]] = {
    "1099-DIV": [
        ("1a", "Total ordinary dividends", ("ordinary dividends",)),
        ("1b", "Qualified dividends", ("qualified dividends",)),
        ("2a", "Total capital gain distributions", ("capital gain distr", "capital gain distributions")),
        ("3", "Nondividend distributions", ("nondividend distributions",)),
        ("4", "Federal income tax withheld", ("federal income tax withheld", "income tax withheld")),
        ("5", "Section 199A dividends", ("199a dividends",)),
        ("7", "Foreign tax paid", ("foreign tax paid",)),
        ("12", "Exempt-interest dividends", ("exempt-interest dividends", "exempt interest dividends")),
    ],
    "1099-INT": [
        ("1", "Interest income", ("interest income",)),
        ("3", "Interest on U.S. savings bonds and Treasury obligations", ("savings bonds", "treasury obligations")),
        ("4", "Federal income tax withheld", ("federal income tax withheld", "income tax withheld")),
        ("8", "Tax-exempt interest", ("tax-exempt interest", "tax exempt interest")),
    ],
}
FORMS = tuple(BOXES)
MONEY = re.compile(r"\(?-?\$?\s?\d[\d,]*\.\d{2}\)?")  # may run into the box number: "490.961a-"
SECTION = {"1099-DIV": re.compile(r"1099[\s-]*DIV", re.I), "1099-INT": re.compile(r"1099[\s-]*INT", re.I)}
OTHER_SECTION = re.compile(r"1099[\s-]*(B|MISC|OID|DA|K|R|G|NEC)\b|instructions for recipient|details of", re.I)
YEAR = re.compile(r"\b(20\d\d)\s*Form\s*1099", re.I)


@dataclass
class TaxDoc:
    id: str
    year: int
    payer: str
    forms: dict[str, dict[str, str]]  # "1099-DIV" -> {box: amount}
    filename: str = ""
    imported: str = ""
    text_year: int | None = None  # the tax year printed on the PDF, when found
    notes: list[str] = field(default_factory=list)
    sha: str = ""  # of the PDF: a file in the drop folder already added (or removed) isn't added again
    source: str = ""  # where it came from: the drop folder path, or "" for an upload / typed in

    def box(self, form: str, box: str) -> Decimal:
        try:
            return Decimal(self.forms.get(form, {}).get(box) or "0")
        except InvalidOperation:
            return D0

    @property
    def ordinary_dividends(self) -> Decimal:
        return self.box("1099-DIV", "1a")

    @property
    def qualified_dividends(self) -> Decimal:
        return self.box("1099-DIV", "1b")

    @property
    def capital_gain_distributions(self) -> Decimal:
        return self.box("1099-DIV", "2a")

    @property
    def interest(self) -> Decimal:
        """Taxable interest: box 1 plus box 3 (U.S. bonds: federally taxable, though not by the states)."""
        return self.box("1099-INT", "1") + self.box("1099-INT", "3")

    @property
    def withheld(self) -> Decimal:
        return self.box("1099-DIV", "4") + self.box("1099-INT", "4")

    @property
    def taxable(self) -> Decimal:
        """What is federally taxable: ordinary dividends (1a, which includes 1b), capital gain distributions (2a)
        and taxable interest. Not: nondividend distributions (a return of capital) or tax-exempt amounts."""
        return self.ordinary_dividends + self.capital_gain_distributions + self.interest


def _amount(s: str) -> Decimal | None:
    t = s.strip().replace("$", "").replace(",", "").replace(" ", "")
    neg = t.startswith("(") and t.endswith(")")
    try:
        d = Decimal(t.strip("()"))
    except InvalidOperation:
        return None
    return -d if neg else d


def parse_text(text: str) -> tuple[dict[str, dict[str, str]], int | None]:
    """{form: {box: amount}} from a PDF's text, and the tax year printed with "Form 1099", if any. Within each form's
    section, the first line naming a box that also carries an amount wins (summaries come before detail pages).
    Forms printed side by side (a header line naming both, as layout-mode text gives them) are read as columns: each
    later line is cut where the second form's header column starts."""
    found: dict[str, dict[str, str]] = {}
    cols: list[tuple[int, str]] = []  # (start index, form) of each column; one column = [(0, form)]
    years = [int(y) for y in YEAR.findall(text)]
    for line in text.splitlines():
        if OTHER_SECTION.search(line):
            cols = []
            continue
        heads = sorted((m.start(), form) for form, rx in SECTION.items() for m in rx.finditer(line))
        if len({f for _, f in heads}) > 1:  # side by side: split before each later header's column
            cols = [(0, heads[0][1])]
            prev = heads[0][0]
            for pos, form in heads[1:]:
                if form != cols[-1][1]:  # the column starts after the widest gap since the previous header
                    gaps = list(re.finditer(r" {2,}", line[prev:pos]))
                    widest = max(gaps, key=lambda g: len(g.group(0)), default=None)
                    cols.append((prev + widest.end() - 2 if widest else pos, form))
                    prev = pos
            continue
        if heads:
            cols = [(0, heads[-1][1])]
        for i, (start, form) in enumerate(cols):
            end = cols[i + 1][0] if i + 1 < len(cols) else len(line)
            _read_boxes(line[start:end], form, found)
    return found, (max(set(years), key=years.count) if years else None)


def _read_boxes(seg: str, section: str, found: dict[str, dict[str, str]]) -> None:
    low = seg.lower()
    for box, _label, phrases in BOXES[section]:
        if box in found.get(section, {}) or not any(p in low for p in phrases):
            continue
        if box == "1a" and "qualified" in low and "ordinary" not in low:
            continue
        if section == "1099-INT" and box == "1" and "tax-exempt" in low.replace("tax exempt", "tax-exempt"):
            continue
        m = MONEY.search(seg)
        amt = _amount(m.group(0)) if m else None
        if amt is not None:
            found.setdefault(section, {})[box] = f"{amt:f}"
        return


def read_pdf(body: bytes, layout: bool = False) -> str:
    import logging

    from pypdf import PdfReader

    logging.getLogger("pypdf").setLevel(logging.ERROR)
    pages = PdfReader(io.BytesIO(body)).pages
    return "\n".join(((p.extract_text(extraction_mode="layout") if layout else p.extract_text()) or "") for p in pages)


def parse_pdf(body: bytes) -> tuple[dict[str, dict[str, str]], int | None]:
    """parse_text of the PDF's plain text; if that finds nothing (e.g. text that comes out a word per line), of its
    layout-mode text instead."""
    forms, year = parse_text(read_pdf(body))
    if not forms:
        forms, year2 = parse_text(read_pdf(body, layout=True))
        year = year or year2
    return forms, year


def _dir(root: Path, year: int) -> Path:
    d = root / DATA_DIR / str(year)
    d.mkdir(parents=True, exist_ok=True)
    return d


def import_pdf(root: Path, year: int, payer: str, filename: str, body: bytes) -> TaxDoc:
    """Read a 1099 PDF and save what was found (to be checked on the edit page)."""
    if body[:4] != b"%PDF":
        raise ValueError("that isn't a PDF file")
    forms, text_year = parse_pdf(body)
    notes = []
    if not forms:
        notes.append("No 1099-DIV or 1099-INT amounts were found in this PDF: enter them from the form.")
    if text_year is not None and text_year != year:
        notes.append(f"The PDF looks like a {text_year} form, but it is being added to {year}.")
    doc = TaxDoc(uuid.uuid4().hex[:12], year, payer.strip() or "Unnamed payer", forms, Path(filename).name,
                 datetime.now(UTC).strftime("%Y-%m-%d %H:%M"), text_year, notes, hashlib.sha256(body).hexdigest())
    save(root, doc)
    (_dir(root, year) / f"{doc.id}.pdf").write_bytes(body)
    return doc


def new_manual(root: Path, year: int, payer: str) -> TaxDoc:
    doc = TaxDoc(uuid.uuid4().hex[:12], year, payer.strip() or "Unnamed payer", {},
                 imported=datetime.now(UTC).strftime("%Y-%m-%d %H:%M"))
    save(root, doc)
    return doc


def save(root: Path, doc: TaxDoc) -> None:
    (_dir(root, doc.year) / f"{doc.id}.json").write_text(json.dumps(asdict(doc), indent=1))


def load(root: Path, year: int | None = None) -> list[TaxDoc]:
    base = root / DATA_DIR
    if not base.exists():
        return []
    out = []
    for p in sorted(base.glob(f"{year if year is not None else '*'}/*.json")):
        d = json.loads(p.read_text())
        out.append(TaxDoc(**d))
    return sorted(out, key=lambda d: (d.year, d.payer.lower(), d.imported))


def get(root: Path, year: int, doc_id: str) -> TaxDoc | None:
    return next((d for d in load(root, year) if d.id == doc_id), None)


def delete(root: Path, year: int, doc_id: str) -> None:
    doc = get(root, year, doc_id)
    if doc is not None and doc.source:  # don't add it from the drop folder again
        ign = _ignored(root)
        ign[doc.sha] = f"removed in the app ({doc.source})"
        _save_ignored(root, ign)
    for p in (root / DATA_DIR / str(year)).glob(f"{doc_id}.*"):
        p.unlink()


def _ignored(root: Path) -> dict[str, str]:
    p = root / DATA_DIR / "ignored.json"
    return dict(json.loads(p.read_text())) if p.exists() else {}


def _save_ignored(root: Path, ign: dict[str, str]) -> None:
    p = root / DATA_DIR / "ignored.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(ign, indent=1))


def scan_folder(root: Path) -> list[str]:
    """Add each new PDF in exports/tax_docs/ (recursively). Returns one message per file added or set aside.
    A file is read once: added, or remembered as not a 1099-DIV / INT (or with no year) until it changes."""
    base = root / DROP_DIR
    if not base.is_dir():
        return []
    known = {d.sha for d in load(root) if d.sha}
    ign = {k: v for k, v in _ignored(root).items() if k not in known}  # a file set aside once, since added
    out = []
    for f in sorted(base.rglob("*")):
        if f.suffix.lower() != ".pdf" or not f.is_file():
            continue
        body = f.read_bytes()
        sha = hashlib.sha256(body).hexdigest()
        why = ign.get(sha, "")
        if sha in known or why.startswith(("removed", f"v{PARSER}|")):
            continue
        ign.pop(sha, None)  # set aside by an older parser: read again
        rel = str(f.relative_to(root))
        try:
            forms, text_year = parse_pdf(body)
        except Exception as e:  # unreadable PDF
            ign[sha] = f"v{PARSER}|{rel}: could not be read ({type(e).__name__})"
            out.append(ign[sha].split("|", 1)[1])
            continue
        path_year = next((int(y) for y in reversed(re.findall(r"(?<!\d)(20\d\d)(?!\d)", rel))), None)
        year = text_year or path_year
        if not forms:
            ign[sha] = f"v{PARSER}|{rel}: no 1099-DIV or 1099-INT found in it"
        elif year is None:
            ign[sha] = f"v{PARSER}|{rel}: no tax year printed on it or in its name; upload it on the right year's tax page"
        if sha in ign:
            out.append(ign[sha].split("|", 1)[1])
            continue
        assert year is not None
        payer = f.parent.name if f.parent != base else re.sub(r"[_\s]+", " ", f.stem).strip()
        doc = TaxDoc(uuid.uuid4().hex[:12], year, payer, forms, f.name,
                     datetime.now(UTC).strftime("%Y-%m-%d %H:%M"), text_year,
                     [f"Added from {rel}: check the boxes (and the payer name) against the PDF."], sha, rel)
        save(root, doc)
        (_dir(root, doc.year) / f"{doc.id}.pdf").write_bytes(body)
        known.add(sha)
        out.append(f"{rel}: added to {doc.year} as {payer}")
    if ign != _ignored(root):
        _save_ignored(root, ign)
    return out


def set_boxes(doc: TaxDoc, values: dict[str, str]) -> list[str]:
    """Update boxes from a form post ("1099-DIV:1a" -> "490.96"; blank clears). Returns the fields not understood."""
    bad = []
    for form, boxes in BOXES.items():
        for box, label, _ in boxes:
            raw = values.get(f"{form}:{box}", "").strip()
            if not raw:
                doc.forms.get(form, {}).pop(box, None)
                continue
            amt = _amount(raw)
            if amt is None:
                bad.append(f"{form} box {box} ({label})")
                continue
            doc.forms.setdefault(form, {})[box] = f"{amt:f}"
    doc.forms = {f: b for f, b in doc.forms.items() if b}
    return bad


def year_totals(docs: list[TaxDoc]) -> dict[str, Decimal]:
    keys = ("ordinary_dividends", "qualified_dividends", "capital_gain_distributions", "interest", "withheld",
            "taxable")
    return {k: sum((getattr(d, k) for d in docs), D0) for k in keys}
