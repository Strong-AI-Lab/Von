"""Private personal paper library, independent of shared ontology publication."""

import hashlib
import json
import os
import secrets
from contextlib import ExitStack
from io import BytesIO
from pathlib import PureWindowsPath
from tempfile import SpooledTemporaryFile
from unicodedata import normalize

from flask import Blueprint, Response, render_template, request, send_file, session
from pymongo.errors import PyMongoError
from werkzeug.exceptions import RequestEntityTooLarge

from ...security.access_control import (
    AUTHENTICATED_SESSION_ACTOR_SOURCE,
    get_effective_user_concept_id_with_source,
)
from ...services.computer_file_copy_service import (
    FileCopyTypeUnavailable,
    require_upload_type,
)
from ...services.conversation_image_service import MAX_IMAGE_BYTES, store_image
from ...services.file_bytes_text_projection_service import (
    MAX_TEXT_CHARS,
    extract_file_bytes_text_projection,
)
from ...services.private_paper_service import (
    CitationUnavailable,
    ReferenceConflict,
    correct_private_reference,
    export_private_papers,
    library_page,
    private_paper,
    private_pdf_uploads,
    read_private_pdf,
    update_private_note,
    update_private_pdf,
)
from ...services.private_reference import Reference, parse_reference

private_papers_bp = Blueprint("private_papers", __name__)


@private_papers_bp.after_request
def protect_library(response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; "
        "form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
    )
    return response


def _valid_version(value: str) -> bool:
    return 1 <= len(value) <= 10 and value.isascii() and value.isdecimal()


def _session_actor() -> str | None:
    actor, source = get_effective_user_concept_id_with_source(allow_legacy=False)
    return actor if source == AUTHENTICATED_SESSION_ACTOR_SOURCE else None


def start_library_session() -> None:
    """Bind forms at login so a delayed first page cannot reissue a login cookie."""
    actor = _session_actor()
    if actor:
        session["paper_form_owner"] = actor
        session["paper_form_token"] = secrets.token_urlsafe(32)


@private_papers_bp.post("/von/papers/session")
def check_library_session():
    """Confirm a rendered page still belongs to this session without loading papers."""
    actor = _session_actor()
    token = session.get("paper_form_token")
    if (
        not actor
        or session.get("paper_form_owner") != actor
        or not token
        or set(request.form) != {"csrf"}
        or len(request.form.getlist("csrf")) != 1
        or not secrets.compare_digest(request.form["csrf"].encode(), token.encode())
    ):
        return "", 403
    return "", 204


def _citation_download(actor: str, reference: Reference | None) -> Response | None:
    # Stage the file so a database failure cannot send a partial library.
    with ExitStack() as cleanup:
        output = cleanup.enter_context(SpooledTemporaryFile(max_size=1024 * 1024))
        if not export_private_papers(actor, output, reference=reference):
            return None
        size = output.tell()
        output.seek(0)
        response = send_file(
            output,
            as_attachment=True,
            download_name="references.json",
            mimetype="application/vnd.citationstyles.csl+json",
            conditional=False,
            etag=False,
        )
        response.content_length = size
        response.headers["X-Content-Type-Options"] = "nosniff"
        cleanup.pop_all()  # The response's file wrapper now closes the file.
        return response


@private_papers_bp.route("/von/papers", methods=["GET", "POST"])
def library():
    actor = _session_actor()
    if not actor:
        return render_template(
            "private_papers.html", error="Sign in to Von to open your papers."
        ), 401

    # Bind even a form left open through an account change to its original actor.
    if session.get("paper_form_owner") != actor or not session.get("paper_form_token"):
        start_library_session()
    token = session["paper_form_token"]

    def page(status=200, **values):
        return render_template("private_papers.html", csrf=token, **values), status

    draft = None
    uploading = False
    try:
        if request.method != "POST":
            return page(listing=library_page(actor))
        # Bound multipart parsing as well as the file read. Preserve a lower site limit.
        limit = MAX_IMAGE_BYTES + 65536
        if request.max_content_length is None or request.max_content_length > limit:
            request.max_content_length = limit
        data = request.form
        if not secrets.compare_digest(data.get("csrf", "").encode(), token.encode()):
            return page(403, error="Reopen My papers and try again.")
        action = data.get("action")
        if request.files and action != "upload_pdf":
            return page(400, error="Invalid paper request.")
        if any(len(data.getlist(key)) != 1 for key in data):
            return page(400, error="Invalid paper request.")
        kind = data.get("kind", "identifier")
        revision = data.get("revision")
        if revision is not None and not (
            1 <= len(revision) <= 32 and revision.isascii() and revision.isalnum()
        ):
            return page(400, error="Invalid reference revision.")
        if action in {"search", "older", "newer"}:
            fields = {"csrf", "action"}
            boundary = None
            if action != "search":
                fields.update({"reference", "kind", "revision"})
                if kind not in {"identifier", "citation"}:
                    return page(400, error="Invalid page request.")
                boundary = parse_reference(
                    data.get("reference", ""), citation=kind == "citation"
                )
                if not boundary:
                    return page(400, error="Invalid page request.")
            query = None
            if action == "search" or "query" in data:
                fields.add("query")
                query = normalize("NFC", " ".join(data.get("query", "").split()))
                if not query or len(query) > 256 or not query.isprintable():
                    return page(400, error="Enter up to 256 characters to search.")
            if set(data) != fields:
                return page(400, error="Invalid page request.")
            listing = library_page(
                actor,
                query=query,
                boundary=boundary,
                revision=revision,
                newer=action == "newer",
            )
            if listing is None:
                return page(
                    404,
                    query=query or "",
                    error="This page is unavailable. Reopen Recent papers or search again.",
                )
            return page(listing=listing, query=query or "")
        if action == "correct":
            if (
                set(data)
                != {
                    "csrf",
                    "action",
                    "kind",
                    "reference",
                    "revision",
                    "replacement",
                    "new_kind",
                    "note_version",
                    "pdf_version",
                }
                or kind not in {"identifier", "citation"}
                or data["new_kind"] not in {"identifier", "citation"}
            ):
                return page(400, error="Invalid correction request.")
            original = parse_reference(data["reference"], citation=kind == "citation")
            replacement = parse_reference(
                data["replacement"], citation=data["new_kind"] == "citation"
            )
            if not original or not all(
                _valid_version(data[field]) for field in ("note_version", "pdf_version")
            ):
                return page(400, error="Invalid correction request.")
            if not replacement or original == replacement:
                return page(
                    400,
                    error="Enter a different valid identifier or citation.",
                    draft=data["replacement"][:2048],
                )
            paper, saved = correct_private_reference(
                actor,
                original,
                replacement,
                revision=data["revision"],
                note_version=int(data["note_version"]),
                pdf_version=int(data["pdf_version"]),
            )
            if not paper:
                return page(404, error="No matching reference in your library.")
            if not saved:
                return page(
                    409,
                    paper=paper,
                    draft=data["replacement"],
                    error="The entry changed. Review it before correcting the reference.",
                )
            return page(paper=paper, corrected=True)
        if action in {
            "choose_pdf",
            "upload_pdf",
            "link_pdf",
            "unlink_pdf",
            "download_pdf",
            "read_pdf",
        }:
            fields = {"csrf", "action", "kind", "reference"}
            if revision is not None:
                fields.add("revision")
            if action != "choose_pdf":
                fields.add("version")
            if action == "link_pdf":
                fields.add("file_id")
            if set(data) != fields or kind not in {"identifier", "citation"}:
                return page(400, error="Invalid PDF request.")
            reference = parse_reference(data["reference"], citation=kind == "citation")
            version = data.get("version", "0")
            if not reference or not _valid_version(version):
                return page(400, error="Invalid PDF request.")
            file_id = data.get("file_id")
            if action == "upload_pdf":
                if (
                    set(request.files) != {"pdf"}
                    or len(request.files.getlist("pdf")) != 1
                ):
                    return page(400, error="Choose one PDF.")
                # Check before creating a file. The conditional link below also
                # protects against another tab winning during the upload.
                paper = private_paper(actor, reference, save=False)
                if not paper:
                    return page(404, error="Reference or PDF unavailable.")
                if (
                    paper.get("pdf")
                    or paper.get("pdf_version", 0) != int(version)
                    or (revision is not None and paper.get("revision", "0") != revision)
                ):
                    return page(
                        409,
                        paper=paper,
                        error="The entry changed. No file was uploaded.",
                    )
                upload = request.files["pdf"]
                name = PureWindowsPath(upload.filename or "").name
                content = upload.read(MAX_IMAGE_BYTES + 1)
                if len(content) > MAX_IMAGE_BYTES:
                    raise RequestEntityTooLarge()
                if (
                    not name
                    or len(name) > 255
                    or not name.isprintable()
                    or not name.lower().endswith(".pdf")
                    or not content.startswith(b"%PDF-")
                ):
                    return page(
                        400, paper=paper, error="Choose a PDF with a .pdf filename."
                    )
                uploading = True
                try:
                    stored = store_image(
                        data=content,
                        filename=name,
                        user_concept_id=actor,
                        content_type="application/pdf",
                    )
                except ValueError as exc:
                    raise RuntimeError("Could not verify the stored copy") from exc
                file_id = stored["concept_id"]
            if action in {"upload_pdf", "link_pdf", "unlink_pdf"}:
                paper, saved = update_private_pdf(
                    actor,
                    reference,
                    version=int(version),
                    file_id=file_id,
                    revision=revision,
                )
                if paper is None:
                    if uploading:
                        raise RuntimeError("Could not verify the uploaded PDF")
                    return page(404, error="Reference or PDF unavailable.")
                if not saved:
                    return page(
                        409,
                        paper=paper,
                        error=(
                            "The PDF was uploaded but the entry changed. Check your recent uploads."
                            if uploading
                            else "The PDF link changed. Review the current entry below."
                        ),
                    )
                return page(
                    paper=paper,
                    pdf_status="PDF linked" if paper.get("pdf") else "PDF unlinked",
                )
            paper = private_paper(actor, reference, save=False)
            if not paper:
                return page(404, error="Reference or PDF unavailable.")
            if action == "choose_pdf":
                # Keep existing files usable even if new uploads need setup.
                try:
                    require_upload_type()
                except FileCopyTypeUnavailable:
                    upload_enabled = False
                else:
                    upload_enabled = True
                return page(
                    paper=paper,
                    choices=private_pdf_uploads(actor),
                    upload_enabled=upload_enabled,
                )
            pdf = paper.get("pdf")
            if (
                not pdf
                or paper.get("pdf_version") != int(version)
                or (revision is not None and paper.get("revision", "0") != revision)
            ):
                return page(404, error="Reference or PDF unavailable.")
            result = read_private_pdf(actor, pdf["file_id"])
            if not result or result[0]["sha256"] != pdf["sha256"]:
                return page(404, error="Reference or PDF unavailable.")
            if action == "read_pdf":
                # Only project the verified original. Keep the text request-local.
                preview = extract_file_bytes_text_projection(
                    data=result[1],
                    content_type="application/pdf",
                    original_filename="paper.pdf",
                    max_text_chars=MAX_TEXT_CHARS,
                )
                return page(paper=paper, preview=preview)
            response = send_file(
                BytesIO(result[1]),
                as_attachment=True,
                download_name="paper.pdf",
                mimetype="application/pdf",
                conditional=False,
                etag=False,
            )
            response.headers["X-Content-Type-Options"] = "nosniff"
            return response
        if action in {"export", "export_all"}:
            reference = None
            if action == "export":
                fields = {"csrf", "action", "kind", "reference"}
                if set(data) != fields or kind not in {"identifier", "citation"}:
                    return page(400, error="Invalid citation request.")
                reference = parse_reference(
                    data["reference"], citation=kind == "citation"
                )
                if not reference:
                    return page(400, error="Invalid citation request.")
            elif set(data) != {"csrf", "action"}:
                return page(400, error="Invalid citation request.")

            download = _citation_download(actor, reference)
            if download is None:
                return page(404, error="No matching reference in your library.")
            return download
        if action == "note":
            if set(data) - {"revision"} != {
                "csrf",
                "action",
                "kind",
                "reference",
                "version",
                "note",
            } or kind not in {"identifier", "citation"}:
                return page(400, error="Invalid note request.")
            reference = parse_reference(data["reference"], citation=kind == "citation")
            version = data["version"]
            if not reference or not _valid_version(version):
                return page(400, error="Invalid note request.")
            note = normalize(
                "NFC", data["note"].replace("\r\n", "\n").replace("\r", "\n")
            )
            if len(note) > 2048 or not note.replace("\n", "").isprintable():
                return page(400, error="Enter up to 2048 characters of plain text.")
            draft = note.strip()
            paper, saved = update_private_note(
                actor, reference, version=int(version), note=draft, revision=revision
            )
            if paper is None:
                return page(404, error="No matching reference in your library.")
            if not saved:
                return page(
                    409,
                    paper=paper,
                    draft=draft,
                    error="This note changed elsewhere. Your edit was not saved. Review the current entry below.",
                )
            return page(
                paper=paper, note_status="Note saved" if draft else "Note removed"
            )
        if (
            action not in {"find", "save"}
            or kind not in {"identifier", "citation"}
            or data.keys() - {"reference", "kind", "doi", "action", "csrf", "crossref"}
            or ("reference" in data) == ("doi" in data)
            or data.get("crossref") not in {None, "yes"}
        ):
            return page(400, error="Invalid paper request.")
        # Continue accepting signed forms opened before the identifier field changed.
        raw = data.get("reference", data.get("doi", ""))
        reference = parse_reference(raw, citation=kind == "citation")
        if not reference or ("doi" in data and reference.kind != "doi"):
            return page(
                400,
                error="Enter a DOI, arXiv ID or PMID, or choose citation text.",
                reference=raw[:2048],
                kind=kind,
            )
        save = action == "save"
        enrich = save and "crossref" in data
        values = {"reference": raw, "kind": kind}
        if enrich and reference.kind != "doi":
            return page(400, error="Untick Crossref to save without a DOI.", **values)
        paper = private_paper(actor, reference, save=save, crossref=enrich)
        if not paper:
            return page(404, error="No matching reference in your library.", **values)
        return page(paper=paper, saved=save, **values)
    except RequestEntityTooLarge:
        return page(
            413,
            error="The upload is too large. Choose a PDF up to 8 MiB or the site limit.",
        )
    except FileCopyTypeUnavailable:
        return page(
            503,
            error="Uploads need site setup. Ask the operator to enable file uploads.",
        )
    except ReferenceConflict as exc:
        return page(409, error=str(exc))
    except CitationUnavailable:
        return page(
            502,
            **values,
            error="Crossref could not verify this citation. Your library is unchanged. You can save just the DOI.",
        )
    except (PyMongoError, RuntimeError, OSError):
        if uploading:
            return page(
                503,
                error="Could not verify the PDF link. Reopen the reference and check recent uploads before retrying.",
            )
        return page(
            503,
            draft=draft,
            error="Could not verify your library. Try finding the reference again.",
        )


@private_papers_bp.route("/von/papers/review/<ticket>", methods=["GET", "POST"])
def citation_review(ticket):
    """Share an immutable citation copy, only from a confirmed destination window."""
    from itsdangerous import BadData

    from ...security.access_control import get_effective_organisation_concept_id
    from ...services.ontology_authority_membership_coordination_service import (
        organisation_membership_scope_barrier,
    )
    from ...services.organisation_membership_service import (
        resolve_user_organisation_membership,
    )
    from ...services.research_chat import review_citation
    from ...services.scoped_assertion_service import store_text_assertion

    actor = _session_actor()
    if not actor or os.environ.get("VON_RESEARCH_CHAT_ENABLE") != "1":
        return "", 404
    request.max_content_length = 4096
    try:
        target, name, citation = review_citation(actor, ticket)
        if request.method == "GET":
            return render_template(
                "review_citation.html",
                group=name,
                target=target,
                citation=citation,
                csrf=session["paper_form_token"],
            )

        if (
            not request.headers.get("X-Von-Window-Session")
            or get_effective_organisation_concept_id() != target
            or request.files
            or set(request.form) != {"action", "csrf"}
            or request.form.getlist("action") != ["publish"]
            or len(request.form.getlist("csrf")) != 1
            or not secrets.compare_digest(
                request.form["csrf"].encode(), session["paper_form_token"].encode()
            )
        ):
            return "", 403

        with organisation_membership_scope_barrier(actor, target):
            if not resolve_user_organisation_membership(actor, target):
                return "", 403
            text = json.dumps(citation, sort_keys=True, ensure_ascii=False)
            result = store_text_assertion(
                text=text,
                scope_mode="organisation",
                acting_user_concept_id=actor,
                organisation_concept_id=target,
                allow_reassertion=False,
                source_event_id="citation-" + hashlib.sha256(text.encode()).hexdigest(),
            )
        saved = result["canonical_read_back"]
        if (
            saved["status"] != "asserted"
            or saved["object_text"]["text"] != text
            or saved["scope"]["audience_keys"] != ["org:" + target]
            or saved["provenance"]["asserted_by_user_concept_id"] != actor
        ):
            return "", 409
        return {
            "status": "shared",
            "target": target,
            "changed": result["changed"],
            "assertion_id": saved["assertion_id"],
            "remote_receipt": None,
        }
    except (BadData, PermissionError):
        return "", 404
    except (PyMongoError, RuntimeError):
        return "", 503
