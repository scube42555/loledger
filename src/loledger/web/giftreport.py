"""A PDF record of the gifts sent to one recipient, to share with them: each asset, every gift's date, quantity and
fair market value at the gift, and optionally the donor's basis and acquisition dates the recipient carries over."""

from __future__ import annotations

import io
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from ..config import display_address


def _money(v: Decimal) -> str:
    return f"${v:,.2f}"


def _qty(v: Decimal) -> str:
    s = f"{v:,.8f}".rstrip("0").rstrip(".")
    return s or "0"


def _date(d: datetime) -> str:
    return d.strftime("%b %d, %Y")


def long_term_from(acq: datetime) -> datetime:
    """The first day a coin acquired on acq counts as held more than one year (IRC § 1222): the day after the
    anniversary (Feb 29 -> Mar 1 of the next year, then the day after)."""
    try:
        anniv = acq.replace(year=acq.year + 1)
    except ValueError:
        anniv = acq.replace(year=acq.year + 1, month=3, day=1) - timedelta(days=1)
    return anniv + timedelta(days=1)


def term(gift: dict[str, Any], today: datetime) -> str:
    """Long- or short-term as of today, counting the donor's holding period (IRC § 1223(2)) from each lot's
    acquisition date; for a part still short-term, the date the whole gift becomes long-term."""
    lots = gift.get("lots") or [{"qty": gift["qty"], "acq": gift["first"]}]
    short = [x for x in lots if long_term_from(x["acq"]).date() > today.date()]
    if not short:
        return "Long-term"
    until = _date(max(long_term_from(x["acq"]) for x in short))
    if len(short) == len(lots):
        return f"Short-term; long-term from {until}"
    sq = sum((x["qty"] for x in short), Decimal(0))
    return f"{_qty(gift['qty'] - sq)} long-term; {_qty(sq)} short-term, long-term from {until}"


def below_basis(gift: dict[str, Any]) -> bool:
    """Any part of the gift (a lot: one purchase or reward) worth less than the donor's basis for it at the gift."""
    return any(x["fmv"] < x["basis"] for x in gift.get("lots") or [gift])


def gifts_by_asset(person: dict[str, Any]) -> list[dict[str, Any]]:
    """The person's gifts (app.gift_recipients) grouped by asset, largest FMV first; each gift carries its chain
    and receiving address."""
    by: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for c in person["chains"]:
        for a in c["addresses"]:
            for g in a["gifts"]:
                by[g["symbol"]].append({**g, "chain": a["chain"], "address": a["address"]})
    out: list[dict[str, Any]] = []
    for sym, gs in by.items():
        gs.sort(key=lambda g: (g["ts"], g["tx"]))
        qty = sum((g["qty"] for g in gs), Decimal(0))
        fmv = sum((g["fmv"] for g in gs), Decimal(0))
        out.append({"symbol": sym, "gifts": gs, "qty": qty, "fmv": fmv,
                    "basis": sum((g["basis"] for g in gs), Decimal(0))})
    out.sort(key=lambda x: (-x["fmv"], x["symbol"]))
    return out


def build(person: dict[str, Any], basis: bool, today: datetime,
          onchain: dict[str, str] | None = None) -> bytes:
    """onchain: an exchange record's id -> the blockchain transaction it sent (shown instead of the record id)."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import landscape, letter
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    st = getSampleStyleSheet()
    small = ParagraphStyle("small", parent=st["Normal"], fontSize=7, leading=8.5)
    tx_style = ParagraphStyle("tx", parent=small, fontName="Courier", fontSize=6, leading=7, wordWrap="CJK")
    note = ParagraphStyle("note", parent=st["Normal"], fontSize=8, leading=10, textColor=colors.HexColor("#444444"), spaceAfter=3)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(letter), leftMargin=36, rightMargin=36, topMargin=36,
                            bottomMargin=36, title=f"Gifts to {person['name']}")
    assets = gifts_by_asset(person)
    story: list[Any] = [Paragraph(f"Record of gifts to {person['name']}", st["Title"]),
                        Paragraph(f"Prepared {_date(today)}", st["Normal"]),
                        Spacer(1, 10)]
    grid: list[Any] = [("FONTSIZE", (0, 0), (-1, -1), 8), ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e6e6e6")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#cccccc"))]

    # summary: one row per asset, then per calendar year
    head = ["Asset", "Gifts", "Quantity", "FMV at gift"] + (["Donor's basis"] if basis else [])
    data: list[list[Any]] = [head]
    for a in assets:
        data.append([a["symbol"], str(len(a["gifts"])), _qty(a["qty"]), _money(a["fmv"])] + ([_money(a["basis"])] if basis else []))
    total = sum((a["fmv"] for a in assets), Decimal(0))
    data.append(["Total", str(sum(len(a["gifts"]) for a in assets)), "", _money(total)]
                + ([_money(sum((a["basis"] for a in assets), Decimal(0)))] if basis else []))
    t = Table(data, repeatRows=1, hAlign="LEFT", colWidths=[80, 45, 110, 95] + ([95] if basis else []))
    t.setStyle(TableStyle(grid + [("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                                  ("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.black),
                                  ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold")]))
    story += [t, Spacer(1, 8)]
    years: dict[int, Decimal] = defaultdict(Decimal)
    for a in assets:
        for g in a["gifts"]:
            years[g["ts"].year] += g["fmv"]
    if len(years) > 1:
        story += [Paragraph("FMV given by year: " + " · ".join(f"{y}: {_money(v)}" for y, v in sorted(years.items())),
                            st["Normal"]), Spacer(1, 4)]

    # one section per asset: every gift
    for a in assets:
        story += [Spacer(1, 8), Paragraph(f"{a['symbol']} &mdash; {len(a['gifts'])} gift"
                                          f"{'s' if len(a['gifts']) != 1 else ''}", st["Heading3"])]
        head = ["Date (UTC)", "Network", "Quantity", "FMV at gift", f"Term at {_date(today)}"]
        widths = [66, 56, 80, 72, 120]
        if basis:
            head += ["Donor's basis", "Acquired"]
            widths += [68, 92]
        head += ["Received at / transaction"]
        widths += [720 - sum(widths)]
        data = [head]
        for g in a["gifts"]:
            dual = basis and below_basis(g)  # worth less than the donor's basis: a gain/loss window
            row: list[Any] = [_date(g["ts"]), g["chain"], _qty(g["qty"]), _money(g["fmv"]) + (" *" if dual else ""),
                              Paragraph(term(g, today), small)]
            if basis:
                acq = _date(g["first"]) + (f" – {_date(g['last'])}" if g["last"].date() != g["first"].date() else "")
                row += [_money(g["basis"]), Paragraph(acq, small)]
            tx = (onchain or {}).get(g["tx"], g["tx"])
            what = ("wallet handed over: everything held in it then" if tx.startswith("handover:") else f"tx {tx}")
            row.append(Paragraph(f"{display_address(g['address']) if g['address'] else ''}<br/>{what}", tx_style))
            data.append(row)
        if len(a["gifts"]) > 1:
            data.append(["Total", "", _qty(a["qty"]), _money(a["fmv"]), ""]
                        + ([_money(a["basis"]), ""] if basis else []) + [""])
        t = Table(data, repeatRows=1, hAlign="LEFT", colWidths=widths)
        style = grid + [("ALIGN", (2, 0), (3, -1), "RIGHT")]  # quantity, FMV
        if basis:
            style.append(("ALIGN", (5, 0), (5, -1), "RIGHT"))  # donor's basis
        if len(a["gifts"]) > 1:
            style += [("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.black),
                      ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold")]
        t.setStyle(TableStyle(style))
        story.append(t)

    notes = ["<b>When tax is due.</b> Receiving these coins was not taxable to you. You owe tax only when you sell, "
             "trade or spend them, on your return for the year of that sale.",
             "<b>Taxable gain.</b> Gain (or loss) = amount realized &minus; your basis (IRC § 1001(a)). The amount realized is "
             "what you receive (cash, or the market value of what you trade the coins for) less selling fees. Your "
             "basis is the donor's basis for the units you sell (IRC § 1015(a)); if you sell only part of a gift, use "
             "the basis of the units sold. "
             + ("The donor's basis for each gift is shown above." if basis
                else "Ask the donor for their basis before you sell."),
             f"<b>Long-term or short-term.</b> A gain is long-term if the coins were held more than one year (IRC § 1222), "
             "counting the donor's time holding them (IRC § 1223(2)). Long-term gains are taxed at lower rates "
             "(0%, 15% or 20%); short-term gains are taxed as ordinary income. The Term column shows each gift as of "
             f"{_date(today)}; a part still short-term becomes long-term on the date shown."]
    if basis:
        notes.append("<b>Acquired.</b> Where a gift came from several purchases, the acquisition dates span them; the "
                     "Term column accounts for each purchase.")
        if any(below_basis(g) for a in assets for g in a["gifts"]):
            notes.append("<b>*</b> All or part of the gift (some of the purchases or rewards it came from) was worth less "
                         "than the donor's basis for it at the gift. For those coins your basis depends on how "
                         "you later sell (IRC § 1015(a)): above the donor's basis, your gain is measured from the "
                         "donor's basis; below the FMV at the gift, your loss is measured from that FMV, and for that "
                         "loss your holding period starts the day after the gift; anywhere in between, there is no gain "
                         "or loss.")
    notes += ["<b>FMV</b> is the USD market price at the time of each gift (hourly market data) times the quantity "
              "received. Network fees paid by the donor are not part of the gift.",
              "Sources: IRS Publication 551, Basis of Assets (Property Received as a Gift), and Publication 544, Sales "
              "and Other Dispositions of Assets. This summary is a record of the gifts, not tax advice."]
    story += [Spacer(1, 14), Paragraph("Notes", st["Heading4"])]
    story += [Paragraph(f"{i}. {n}", note) for i, n in enumerate(notes, 1)]
    doc.build(story)
    return buf.getvalue()
