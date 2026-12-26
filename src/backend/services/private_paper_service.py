"""Personal references. Saving a citation conveys no publication authority."""

import re
from dataclasses import dataclass
from typing import BinaryIO
from uuid import uuid4

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from ..db.mongo_client import get_private_papers_collection
from ..integrations.internal_mcp.crossref_metadata import (
    fetch_crossref_doi_metadata,
)
from ..utils.time_utils import utc_now
from .private_citation_export import write_csl_json
from .private_reference import Reference, parse_reference


class CitationUnavailable(Exception):
    """The provider did not verify this exact DOI."""


_PAGE_SIZE = 20


@dataclass(frozen=True)
class PaperPage:
    entries: list[dict]
    newer: bool
    older: bool


def _search_terms(query: str) -> list[dict]:
    """Match literal text or a recognised provider link without contacting it."""
    if not query.strip() or len(query) > 256 or not query.isprintable():
        raise ValueError("Invalid library search")
    literal = re.compile(re.escape(query), re.IGNORECASE)
    terms = [{field: literal} for field in ("title", "authors", "doi", "value", "note")]
    # Recognise complete pasted identifiers and provider links as on exact lookup.
    reference = parse_reference(query)
    if reference:
        if reference.kind == "doi":
            terms.append({"doi": reference.value})
        else:
            terms.append({"kind": reference.kind, "value": reference.value})
    return terms


def _page_boundary(anchor: dict, newer: bool) -> dict:
    # Use the same BSON ordering as the index. An ordinary _id range query
    # would exclude legacy embedded IDs when the boundary is an ObjectId.
    op = "$gt" if newer else "$lt"
    saved = anchor.get("saved_at")
    ranges = [{"saved_at": saved, "$expr": {op: ["$_id", {"$literal": anchor["_id"]}]}}]
    if saved is not None:
        ranges.append({"saved_at": {op: saved}})
        if not newer:
            ranges.append({"saved_at": None})
    elif newer:
        ranges.append({"saved_at": {"$ne": None}})
    return {"$or": ranges}


def library_page(
    owner: str,
    *,
    query: str | None = None,
    boundary: Reference | None = None,
    revision: str | None = None,
    newer: bool = False,
) -> PaperPage | None:
    """Browse one personal library, resolving boundaries inside the same scope."""
    if not owner:
        raise ValueError("A library owner is required")
    papers = get_private_papers_collection()
    scope: dict = {"owner": owner}
    if query is not None:
        scope["$or"] = _search_terms(query)
    if boundary is not None:
        anchor = papers.find_one(
            {**scope, **_reference_key(owner, boundary), **_revision_filter(revision)},
            {"_id": 1, "saved_at": 1},
        )
        if anchor is None:
            return None
        scope = {"$and": [scope, _page_boundary(anchor, newer)]}

    direction = 1 if newer else -1
    rows = list(
        papers.find(scope)
        .sort([("saved_at", direction), ("_id", direction)])
        .limit(_PAGE_SIZE + 1)
    )
    if not rows and boundary is not None:
        return None
    entries = rows[:_PAGE_SIZE]
    if newer:
        entries.reverse()
        return PaperPage(entries, newer=len(rows) > _PAGE_SIZE, older=True)
    return PaperPage(entries, newer=boundary is not None, older=len(rows) > _PAGE_SIZE)


def _reference_key(owner: str, reference: Reference) -> dict:
    # Legacy DOIs use a separate field. Do not use an immutable Mongo _id
    # as the current bibliographic identity.
    if reference.kind == "doi":
        return {"owner": owner, "doi": reference.value}
    return {"owner": owner, "kind": reference.kind, "value": reference.value}


def _revision_filter(revision: str | None) -> dict:
    # Old note and PDF forms predate reference corrections.
    if revision is None:
        return {}
    return {"revision": {"$exists": False} if revision == "0" else revision}


class ReferenceConflict(Exception):
    """A reference changed or a proposed correction would merge entries."""


def correct_private_reference(
    owner: str,
    original: Reference,
    replacement: Reference,
    *,
    revision: str,
    note_version: int,
    pdf_version: int,
) -> tuple[dict | None, bool]:
    """Move only the bibliographic key, preserving this entry's private work."""
    if original == replacement:
        raise ValueError("A correction requires a different reference")
    papers = get_private_papers_collection(writing_reference=True)
    key = _reference_key(owner, original)
    target = _reference_key(owner, replacement)
    expected = {
        **key,
        **_revision_filter(revision),
        "note_version": note_version or {"$exists": False},
        "pdf_version": pdf_version or {"$exists": False},
    }
    # A verified title or author list belongs to the previous DOI only.
    remove = {
        name: ""
        for name in (
            "doi",
            "kind",
            "value",
            "title",
            "authors",
            "publication_date",
            "metadata_source",
        )
        if name not in target
    }
    try:
        stored = papers.find_one_and_update(
            expected,
            {
                "$set": {
                    **target,
                    "source_uri": replacement.source_uri,
                    "revision": uuid4().hex,
                },
                "$unset": remove,
            },
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError as exc:
        raise ReferenceConflict(
            "That reference is already in your library. Both entries are unchanged."
        ) from exc
    if stored is None:
        return papers.find_one(key), False
    if any(stored.get(field) != value for field, value in target.items()):
        raise RuntimeError("Could not verify the corrected reference")
    return stored, True


def export_private_papers(
    owner: str, stream: BinaryIO, *, reference: Reference | None
) -> int:
    """Export one saved reference or the full library, excluding private notes."""
    if not isinstance(owner, str) or not owner.strip():
        raise ValueError("A library owner is required")
    query = (
        _reference_key(owner, reference) if reference is not None else {"owner": owner}
    )
    fields = {
        "_id": 0,
        "kind": 1,
        "value": 1,
        "doi": 1,
        "title": 1,
        "authors": 1,
        "publication_date": 1,
    }
    with (
        get_private_papers_collection()
        .find(query, fields)
        .sort("saved_at", -1) as papers
    ):
        return write_csl_json(stream, papers)


def update_private_note(
    owner: str,
    reference: Reference,
    *,
    version: int,
    note: str,
    revision: str | None = None,
) -> tuple[dict | None, bool]:
    """Change an existing personal entry only if the displayed note is current."""
    key = _reference_key(owner, reference)
    papers = get_private_papers_collection()
    # Legacy entries have no version. Retain the counter on removal so an old
    # add form can never resurrect a cleared note.
    expected = version if version else {"$exists": False}
    change = {"$set": {"note": note}} if note else {"$unset": {"note": ""}}
    stored = papers.find_one_and_update(
        {**key, **_revision_filter(revision), "note_version": expected},
        {**change, "$inc": {"note_version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if stored is None:
        # A retry after a lost response may already have the desired value.
        current = papers.find_one(key)
        return current, current is not None and current.get("note", "") == note and (
            revision is None or current.get("revision", "0") == revision
        )
    if stored.get("note", "") != note:
        raise RuntimeError("Could not verify the saved note")
    return stored, True


def private_paper(
    owner: str, reference: Reference, *, save: bool, crossref: bool = False
) -> dict | None:
    """Find by personal identity, optionally creating or enriching a reference."""
    if crossref and reference.kind != "doi":
        raise ValueError("Crossref requires a DOI")
    papers = get_private_papers_collection(writing_reference=save)
    value = reference.value
    key = _reference_key(owner, reference)
    current = papers.find_one(key)
    if not save or (current and (not crossref or current.get("title"))):
        return current

    updates = {
        "$setOnInsert": {
            "saved_at": utc_now(),
            "revision": uuid4().hex,
            "source_uri": reference.source_uri,
        }
    }
    if crossref:
        result = fetch_crossref_doi_metadata(value)
        if result.get("exact_doi_verified") is not True or result.get("doi") != value:
            raise CitationUnavailable
        updates["$set"] = {
            "title": result["title"],
            "authors": result["author_names"],
            "publication_date": result["publication_date"],
            "metadata_source": result["metadata_source"],
        }
    if current:
        # A correction may have completed while the provider was responding.
        # Never reinsert the original or enrich a newly created replacement.
        stored = papers.find_one_and_update(
            {
                **key,
                "_id": current["_id"],
                **_revision_filter(current.get("revision", "0")),
            },
            {"$set": updates["$set"]},
            return_document=ReturnDocument.AFTER,
        )
        if not stored:
            raise ReferenceConflict(
                "The reference changed during lookup. Reopen your library."
            )
        if not stored.get("title"):
            raise RuntimeError("Could not verify the saved reference")
        return stored
    try:
        papers.update_one(key, updates, upsert=True)
    except DuplicateKeyError:
        # A competing insert may have saved the DOI without the requested citation.
        papers.update_one(key, updates)
    stored = papers.find_one(key)
    if not stored or (crossref and not stored.get("title")):
        raise RuntimeError("Could not verify the saved reference")
    return stored


def private_pdf_uploads(owner: str, *, file_id: str | None = None) -> list[dict]:
    """Only personal user uploads, never shared files or imported attachments."""
    from ..db.repositories.concepts_repository import ConceptsRepository
    from ..security.visibility_predicates import (
        get_specific_to_org_values,
        get_specific_to_user_values,
    )

    if not owner:
        return []
    query = {
        "attributes.user_concept_id": owner,
        "attributes.namespace": owner,
        "attributes.organisation_concept_id": {"$exists": False},
        "attributes.conversation_image": True,
        "attributes.image_provenance.kind": "user_upload",
        "attributes.content_type": "application/pdf",
    }
    if file_id is not None:
        query["concept_id"] = file_id
    uploads = ConceptsRepository.find(
        query,
        {
            "concept_id": 1,
            "relationships": 1,
            "attributes.original_filename": 1,
            "attributes.uploaded_at": 1,
            "attributes.size_bytes": 1,
            "attributes.sha256": 1,
        },
        sort=[("_id", -1)],
        limit=1 if file_id is not None else 20,
    )
    choices = []
    for upload in uploads:
        visibility = upload.get("relationships")
        if get_specific_to_user_values(visibility) != [
            owner
        ] or get_specific_to_org_values(visibility):
            continue
        attrs = upload["attributes"]
        choices.append(
            {
                "file_id": upload["concept_id"],
                "filename": attrs.get("original_filename") or "paper.pdf",
                "size": attrs.get("size_bytes"),
                "uploaded_at": attrs.get("uploaded_at"),
                "sha256": attrs.get("sha256"),
            }
        )
    return choices


def read_private_pdf(owner: str, file_id: str) -> tuple[dict, bytes] | None:
    """Verify current visibility, provenance and original bytes at each use."""
    from .conversation_image_service import load_image

    if not isinstance(file_id, str) or not file_id:
        return None
    files = private_pdf_uploads(owner, file_id=file_id)
    if not files:
        return None
    try:
        info, data = load_image(file_id, owner)
    except (PermissionError, ValueError):
        return None
    if (
        info["content_type"] != "application/pdf"
        or info["provenance"].get("kind") != "user_upload"
        or info["sha256"] != files[0]["sha256"]
        or not data.startswith(b"%PDF-")
    ):
        return None
    return files[0], data


def update_private_pdf(
    owner: str,
    reference: Reference,
    *,
    version: int,
    file_id: str | None,
    revision: str | None = None,
) -> tuple[dict | None, bool]:
    """Only link to an empty slot. Unlinking never changes the upload."""
    pdf = None
    if file_id is not None:
        result = read_private_pdf(owner, file_id)
        if not result:
            return None, False
        pdf, _ = result
    key = _reference_key(owner, reference)
    papers = get_private_papers_collection()
    expected = version if version else {"$exists": False}
    change = {"$set": {"pdf": pdf}} if pdf else {"$unset": {"pdf": ""}}
    stored = papers.find_one_and_update(
        {
            **key,
            **_revision_filter(revision),
            "pdf_version": expected,
            "pdf": {"$exists": pdf is None},
        },
        {**change, "$inc": {"pdf_version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if stored is None:
        return papers.find_one(key), False
    if stored.get("pdf") != pdf:
        raise RuntimeError("Could not verify the PDF link")
    return stored, True
