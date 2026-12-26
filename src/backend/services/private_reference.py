"""Parse one private library reference without looking it up or granting access."""

import re
from dataclasses import dataclass
from unicodedata import normalize
from urllib.parse import quote

from ..integrations.internal_mcp.crossref_metadata import normalise_doi


@dataclass(frozen=True)
class Reference:
    kind: str
    value: str
    source_uri: str | None = None


# Match a whole identifier, never an incidental substring of a link or citation.
# Keep version suffixes: a researcher may need the exact version they cited.
_ARXIV = re.compile(
    r"(?P<prefix>arxiv:\s*|https?://arxiv\.org/(?:abs|pdf)/)?"
    r"(?P<id>(?:[0-9]{2}(?:0[1-9]|1[0-2])\.[0-9]{4,5}|"
    r"[a-z][a-z.-]*/[0-9]{2}(?:0[1-9]|1[0-2])[0-9]{3})(?:v[1-9][0-9]*)?)"
    r"(?P<pdf>\.pdf)?",
    re.ASCII | re.IGNORECASE,
)
_PUBMED = re.compile(
    r"(?:pmid:\s*|https?://pubmed\.ncbi\.nlm\.nih\.gov/)([1-9][0-9]{0,8})/?",
    re.ASCII | re.IGNORECASE,
)


def parse_reference(raw: str, *, citation: bool = False) -> Reference | None:
    if not isinstance(raw, str) or len(raw) > 2048:
        return None
    if citation:
        text = normalize("NFC", " ".join(raw.split()))
        return Reference("citation", text) if text and text.isprintable() else None

    value = raw.strip()
    if not value.isprintable():
        return None
    doi = normalise_doi(value)
    if (
        doi
        and len(doi) <= 512
        and doi.isprintable()
        and normalise_doi(doi) == doi
        and not {".", ".."}.intersection(doi.split("/"))
    ):
        return Reference("doi", doi, "https://doi.org/" + quote(doi, safe="/"))

    if len(value) > 128:
        return None
    arxiv = _ARXIV.fullmatch(value)
    if arxiv:
        if arxiv["pdf"] and not (arxiv["prefix"] or "").lower().endswith("/pdf/"):
            return None
        identifier = arxiv["id"].lower()
        return Reference("arxiv", identifier, "https://arxiv.org/abs/" + identifier)
    pmid = _PUBMED.fullmatch(value)
    if pmid:
        return Reference("pmid", pmid[1], f"https://pubmed.ncbi.nlm.nih.gov/{pmid[1]}/")
    return None
