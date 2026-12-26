"""CSL JSON for a personal library, using only saved bibliographic fields."""

import re
from collections.abc import Iterable
from datetime import date
from hashlib import sha256
from typing import BinaryIO

from jinja2.utils import htmlsafe_json_dumps

from .private_reference import parse_reference


def _date_parts(value: str) -> list[int] | None:
    if not re.fullmatch(r"[0-9]{4}(?:-[0-9]{2}){0,2}", value):
        return None
    parts = [int(part) for part in value.split("-")]
    try:
        date(*(parts + [1] * (3 - len(parts))))
    except ValueError:
        return None
    return parts


def _citation(item: dict) -> dict:
    # DOI records predate the typed identifiers. Reconstruct the provider
    # URL instead of trusting a stored link or interpreting free text as one.
    kind = item.get("kind", "doi")
    value = item.get("doi" if kind == "doi" else "value")
    if not isinstance(value, str) or not value:
        raise RuntimeError("Missing saved reference")
    raw = f"PMID:{value}" if kind == "pmid" else value
    ref = parse_reference(raw, citation=kind == "citation")
    if not ref or ref.kind != kind or ref.value != value:
        raise RuntimeError("Invalid saved reference")

    # A stable citation key must not include the library owner's database ID.
    key = sha256(value.encode()).hexdigest()[:20]
    label = f"arXiv:{value}" if kind == "arxiv" else raw
    record: dict[str, object] = {"id": f"{kind}-{key}", "type": "document"}
    if ref.source_uri:
        record["URL"] = ref.source_uri
    if kind == "pmid":
        record["PMID"] = value
    if kind == "arxiv":
        record["type"] = "article"
    if kind == "doi":
        record["DOI"] = value
        title = item.get("title")
        label = title if isinstance(title, str) and title.strip() else f"DOI:{value}"
        names = item.get("authors")
        if isinstance(names, list) and names:
            # Crossref names were saved as display strings. Do not guess surnames.
            authors = [
                {"literal": name}
                for name in names
                if isinstance(name, str) and name.strip()
            ]
            if authors:
                record["author"] = authors
        published = item.get("publication_date")
        if isinstance(published, str) and (parts := _date_parts(published)):
            record["issued"] = {"date-parts": [parts]}
    record["title"] = label
    return record


def write_csl_json(stream: BinaryIO, papers: Iterable[dict]) -> int:
    """Finish a complete UTF-8 document before starting a browser download."""
    stream.write(b"[")
    count = 0
    for item in papers:
        if count:
            stream.write(b",\n")
        # Use JSON escapes for markup characters. HTML entities in the title
        # itself would print literally in a rendered bibliography.
        encoded = htmlsafe_json_dumps(_citation(item), ensure_ascii=False)
        stream.write(encoded.encode("utf-8"))
        count += 1
    stream.write(b"]\n")
    return count
