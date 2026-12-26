"""Signed browser sessions and synthetic bibliographic data only."""

import json
from pathlib import Path
from unittest.mock import Mock

import mongomock
import pytest
from bs4 import BeautifulSoup
from flask import Flask

from src.backend.db.mongo_client import get_db
from src.backend.integrations.internal_mcp import crossref_metadata
from src.backend.server.routes.private_paper_routes import private_papers_bp

PAGE = "/von/papers"
DOI = "10.5555/synthetic.item"


@pytest.fixture
def library(isolated_window_session_db, monkeypatch):
    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    templates = (
        Path(__file__).resolve().parents[2] / "src/frontend/web/von_interface/templates"
    )
    app = Flask(__name__, template_folder=str(templates))
    app.config.update(TESTING=True, SECRET_KEY="test-only")
    app.register_blueprint(private_papers_bp)
    http = Mock(side_effect=AssertionError("Unexpected external lookup"))
    monkeypatch.setattr(crossref_metadata.requests, "get", http)

    def browser(user="reader", lab="alpha"):
        client = app.test_client()
        if user:
            with client.session_transaction() as session:
                session.update(
                    user_concept_id=f"#V#{user}",
                    organisation_concept_id=f"#V#{lab}",
                    role_in_org="member",
                    auth_provider="google_oauth",
                    von_authentication_assurance="hasVonLoginEmail.v1",
                )
        return client

    return browser, http, db


def form(client):
    page = client.get(PAGE)
    assert page.status_code == 200
    assert page.cache_control.no_store
    return BeautifulSoup(page.data, "html.parser").select_one('input[name="csrf"]')[
        "value"
    ]


def submit(client, action, doi=DOI, **fields):
    return client.post(
        PAGE, data={"csrf": form(client), "doi": doi, "action": action, **fields}
    )


def test_private_capture_and_retrieval(library):
    browser, http, db = library
    owner = browser()
    peer = browser("peer")
    before = submit(peer, "find")
    assert before.status_code == 404
    saved = submit(owner, "save", " https://doi.org/10.5555/Synthetic.Item ")
    assert saved.status_code == 200
    assert "Saved" in saved.text and DOI in saved.text
    assert submit(owner, "save", "doi:10.5555/SYNTHETIC.ITEM").status_code == 200
    assert db.private_papers.count_documents({}) == 1
    assert db.concepts.count_documents({}) == 0
    # Personal references follow the owner, never the active organisation.
    assert DOI in browser(lab="beta").get(PAGE).text
    found = submit(browser(), "find")
    assert found.status_code == 200
    assert f'href="https://doi.org/{DOI}"' in found.text
    for reader in (browser("peer"), browser("other", "beta")):
        assert DOI not in reader.get(PAGE).text
        miss = submit(reader, "find")
        assert miss.status_code == 404
        assert "No matching" in miss.text
    # The same request has an identical response with and without an owner's copy.
    assert submit(peer, "find").data == before.data
    assert submit(peer, "save").status_code == 200
    assert db.private_papers.count_documents({}) == 2
    http.assert_not_called()


def test_session_and_form_are_required_before_any_effect(library, monkeypatch):
    def no_lookup(*args):
        pytest.fail("Private library requests must not look up claimed identities")

    monkeypatch.setattr(
        "src.backend.security.access_control._validate_person_concept", no_lookup
    )
    browser, http, db = library
    guest = browser(None)
    headers = {"X-User-Concept-ID": "#V#reader"}
    assert guest.get(PAGE, headers=headers).status_code == 401
    owner = browser()
    data = {"csrf": form(owner), "action": "save", "doi": DOI, "crossref": "yes"}
    assert guest.post(PAGE, headers=headers, data=data).status_code == 401
    assert browser("peer").post(PAGE, data=data).status_code == 403
    assert (
        owner.post(PAGE, data={**data, "user_concept_id": "#V#peer"}).status_code == 400
    )
    with owner.session_transaction() as session:
        session["user_concept_id"] = "#V#peer"
    assert owner.post(PAGE, data=data).status_code == 403
    with owner.session_transaction() as session:
        session.pop("von_authentication_assurance")
    assert owner.post(PAGE, data=data).status_code == 401
    http.assert_not_called()
    assert db.private_papers.count_documents({}) == 0


def test_opt_in_crossref_enrichment_round_trips_without_html(library):
    browser, http, db = library
    owner = browser()
    assert submit(owner, "save").status_code == 200
    http.side_effect = None
    http.return_value.status_code = 200
    http.return_value.json.return_value = {
        "status": "ok",
        "message": {
            "DOI": DOI.upper(),
            "title": ["Synthetic <script>title</script>"],
            "author": [{"name": "Example Author"}],
            "issued": {"date-parts": [[2024, 2, 1]]},
        },
    }
    assert submit(owner, "save", crossref="yes").status_code == 200
    assert submit(owner, "save", crossref="yes").status_code == 200
    http.assert_called_once()
    assert (
        http.call_args.args[0]
        == "https://api.crossref.org/works/10.5555%2Fsynthetic.item"
    )
    assert http.call_args.kwargs["allow_redirects"] is False
    view = submit(browser(), "find")
    assert "Example Author" in view.text and "2024-02-01" in view.text
    assert "Synthetic &lt;script&gt;" in view.text
    assert "Example Author" not in browser("peer").get(PAGE).text
    assert db.private_papers.count_documents({}) == 1


def test_invalid_identifier_and_mismatched_metadata_do_not_create_papers(library):
    browser, http, db = library
    owner = browser()
    for invalid in (
        "",
        "not a DOI",
        "https://example.test/10.5555/other",
        "10.5555/a%00b",
    ):
        assert submit(owner, "save", invalid, crossref="yes").status_code == 400
    http.assert_not_called()
    http.side_effect = None
    http.return_value.status_code = 200
    http.return_value.json.return_value = {
        "status": "ok",
        "message": {"DOI": "10.5555/wrong", "title": ["Unrelated"]},
    }
    refused = submit(owner, "save", crossref="yes")
    assert refused.status_code == 502
    assert "Unrelated" not in refused.text
    assert db.private_papers.count_documents({}) == 0


def test_failed_enrichment_preserves_reference_and_find_never_contacts_provider(
    library,
):
    browser, http, db = library
    owner = browser()
    assert submit(owner, "save").status_code == 200
    before = db.private_papers.find_one({})
    assert submit(owner, "find", crossref="yes").status_code == 200
    http.assert_not_called()
    http.side_effect = crossref_metadata.requests.Timeout()
    assert submit(owner, "save", crossref="yes").status_code == 502
    assert db.private_papers.find_one({}) == before
    assert submit(browser(), "find").status_code == 200
    http.assert_called_once()


def reference(client, action, value, **extra):
    return client.post(
        PAGE, data={"csrf": form(client), "reference": value, "action": action, **extra}
    )


@pytest.mark.parametrize(
    "first,second,expected",
    [
        (DOI, "https://doi.org/10.5555/Synthetic.Item", f"https://doi.org/{DOI}"),
        (
            "arXiv:2401.12345v2",
            "https://arxiv.org/pdf/2401.12345v2.pdf",
            "https://arxiv.org/abs/2401.12345v2",
        ),
        (
            "hep-th/9901001",
            "https://arxiv.org/abs/hep-th/9901001",
            "https://arxiv.org/abs/hep-th/9901001",
        ),
        (
            "PMID: 12345678",
            "https://pubmed.ncbi.nlm.nih.gov/12345678/",
            "https://pubmed.ncbi.nlm.nih.gov/12345678/",
        ),
    ],
)
def test_reference_aliases_are_private_and_reopen(library, first, second, expected):
    browser, http, db = library
    owner, peer = browser(), browser("peer")
    miss = reference(peer, "find", second)
    assert miss.status_code == 404
    assert reference(owner, "save", first).status_code == 200
    assert reference(owner, "save", second).status_code == 200
    assert db.private_papers.count_documents({}) == 1
    reopened = browser(lab="other")
    found = reference(reopened, "find", second)
    assert found.status_code == 200
    assert f'href="{expected}"' in found.text and expected in reopened.get(PAGE).text
    assert reference(peer, "find", second).data == miss.data
    assert expected not in peer.get(PAGE).text
    assert reference(peer, "save", second).status_code == 200
    assert db.private_papers.count_documents({}) == 2
    assert db.concepts.count_documents({}) == 0
    http.assert_not_called()


def test_explicit_citation_is_private_inert_text(library):
    browser, http, db = library
    text = "Example (2026). <script>test</script> https://example.test/a"
    owner = browser()
    assert reference(owner, "save", text, kind="citation").status_code == 200
    assert (
        reference(owner, "save", text.replace(" ", "  "), kind="citation").status_code
        == 200
    )
    found = reference(browser(), "find", text, kind="citation")
    article = BeautifulSoup(found.data, "html.parser").select_one("article")
    assert text in article.get_text() and not article.select("a,script")
    assert reference(browser("peer"), "find", text, kind="citation").status_code == 404
    assert "Example (2026)" not in browser("peer").get(PAGE).text
    assert db.private_papers.count_documents({}) == 1
    http.assert_not_called()


def test_unknown_or_ambiguous_reference_never_contacts_a_provider(library):
    browser, http, db = library
    client = browser()
    for value in (
        "arXiv:2401.12345v0",
        "PMID:abc",
        "arXiv:2413.12345",
        "https://arxiv.org.example/abs/2401.12345",
        "https://example.test/2401.12345",
        "10.5555/../other",
        "PMID:123?extra",
        "text\x00",
    ):
        assert reference(client, "save", value).status_code == 400
    for extra in (
        {"doi": DOI},
        {"kind": "other"},
        {"crossref": "yes"},
        {"owner": "#V#other"},
    ):
        assert reference(client, "save", "arXiv:2401.12345", **extra).status_code == 400
    assert (
        reference(client, "save", DOI, kind="citation", crossref="yes").status_code
        == 400
    )
    assert db.private_papers.count_documents({}) == 0
    http.assert_not_called()


def test_legacy_and_typed_keys_do_not_collide(library):
    browser, http, db = library
    owner = browser()
    db.private_papers.insert_one(
        {
            "_id": {"owner": "#V#reader", "doi": DOI},
            "owner": "#V#reader",
            "doi": DOI,
            "source_uri": f"https://doi.org/{DOI}",
            "title": "Already saved",
        }
    )
    assert "Already saved" in reference(owner, "find", DOI).text
    assert reference(owner, "save", DOI).status_code == 200
    assert reference(owner, "save", DOI, kind="citation").status_code == 200
    for value in ("2401.12345", "2401.12345v2"):
        assert reference(owner, "save", value).status_code == 200
    assert db.private_papers.count_documents({}) == 4
    assert "Already saved" in submit(owner, "find", DOI).text
    http.assert_not_called()


def test_untrusted_fields_and_account_switch_block_manual_capture(library):
    browser, http, db = library
    client = browser()
    payload = {
        "csrf": form(client),
        "action": "save",
        "reference": "Example field notes",
        "kind": "citation",
    }
    assert (
        client.post(PAGE, data={**payload, "reference": ["one", "two"]}).status_code
        == 400
    )
    assert (
        client.post(
            PAGE, data={**payload, "source_uri": "https://example.test/"}
        ).status_code
        == 400
    )
    assert client.post(PAGE, data={**payload, "reference": " "}).status_code == 400
    with client.session_transaction() as session:
        session["user_concept_id"] = "#V#other"
    assert client.post(PAGE, data=payload).status_code == 403
    assert browser(None).post(PAGE, data=payload).status_code == 401
    assert db.private_papers.count_documents({}) == 0
    http.assert_not_called()


def test_reference_beyond_recent_list_is_still_retrievable(library):
    browser, http, _ = library
    owner = browser()
    original = "Example: a field report"
    assert reference(owner, "save", original, kind="citation").status_code == 200
    for number in range(1, 22):
        assert reference(owner, "save", f"PMID:{number}").status_code == 200
    reopened = browser()
    recent = reopened.get(PAGE)
    assert len(BeautifulSoup(recent.data, "html.parser").select("article")) == 20
    assert original not in recent.text
    assert reference(reopened, "find", original, kind="citation").status_code == 200
    http.assert_not_called()


def search_library(client, query, **fields):
    return client.post(
        PAGE,
        data={"csrf": form(client), "action": "search", "query": query, **fields},
    )


def test_search_reopens_older_reference_without_disclosing_other_libraries(library):
    browser, http, db = library
    owner, peer = browser(), browser("peer")
    before = search_library(peer, "fieLd (A)")
    assert before.status_code == 200
    assert "No matches" in before.text
    marker = "Unpublished field (A) report, 2026"
    assert reference(owner, "save", marker, kind="citation").status_code == 200
    for number in range(1, 22):
        assert reference(owner, "save", f"PMID:{number}").status_code == 200
    reopened = browser(lab="other")
    assert marker not in reopened.get(PAGE).text
    found = search_library(reopened, "fieLd (A)")
    assert found.status_code == 200 and found.cache_control.no_store
    assert marker in found.text and "PMID:" not in found.text
    assert search_library(peer, "fieLd (A)").data == before.data
    assert marker not in search_library(reopened, ".*").text
    broad = search_library(reopened, "1")
    assert "Showing the 20" not in broad.text
    assert "PMID:1" in broad.text
    assert db.private_papers.count_documents({}) == 22
    http.assert_not_called()


def test_search_saved_metadata_and_ids_without_external_queries(library):
    browser, http, db = library
    owner = browser()
    assert reference(owner, "save", DOI).status_code == 200
    db.private_papers.update_one(
        {"owner": "#V#reader", "doi": DOI},
        {
            "$set": {
                "title": "Migration of eels",
                "authors": ["Sam Example", "Lee Brown"],
            }
        },
    )
    assert reference(owner, "save", "arxiv:2410.12345").status_code == 200
    assert reference(owner, "save", "PMID:12345").status_code == 200
    for word in ("eels", "lee brown", "SYNTHETIC."):
        assert DOI in search_library(owner, word).text
    for term in ("arXiv:2410.12345", "PMID:12345"):
        assert term in search_library(owner, term).text
    found = search_library(owner, "12345")
    assert "arXiv:2410.12345" in found.text and "PMID:12345" in found.text
    assert search_library(owner, "<script>").text.count("<script>") == 0
    http.assert_not_called()


def test_search_boundary_requires_current_actor_and_rejects_extra_fields(library):
    browser, http, db = library
    owner = browser()
    data = {"action": "search", "csrf": form(owner), "query": "draft"}
    guest = browser(None)
    assert (
        guest.post(
            PAGE, data=data, headers={"X-User-Concept-ID": "#V#reader"}
        ).status_code
        == 401
    )
    assert browser("peer").post(PAGE, data=data).status_code == 403
    for extra in (
        {"owner": "#V#other"},
        {"crossref": "yes"},
        {"query": ["one", "two"]},
        {"query": "  "},
        {"query": "a" * 257},
        {"reference": "draft"},
    ):
        assert owner.post(PAGE, data={**data, **extra}).status_code == 400
    with owner.session_transaction() as session:
        session["user_concept_id"] = "#V#other"
    assert owner.post(PAGE, data=data).status_code == 403
    assert db.private_papers.count_documents({}) == 0
    http.assert_not_called()


def test_common_phrase_returns_bounded_matches_without_others(library):
    browser, http, _ = library
    owner = browser()
    for i in range(21):
        assert (
            reference(owner, "save", f"Study {i}", kind="citation").status_code == 200
        )
    assert (
        reference(
            browser("peer"), "save", "Study private peer", kind="citation"
        ).status_code
        == 200
    )
    result = search_library(owner, "Study")
    assert len(BeautifulSoup(result.data, "html.parser").select("article")) == 20
    assert "Showing the 20" in result.text and "private peer" not in result.text
    assert "Study 0" in search_library(owner, "Study 0").text
    http.assert_not_called()


def note_fields(response):
    assert response.status_code == 200
    article = BeautifulSoup(response.data, "html.parser").select_one("article")
    editor = article.select_one("form")
    assert editor is not None, "No way to annotate a saved reference"
    assert editor["method"] == "post" and editor["action"] == PAGE
    return {element["name"]: element["value"] for element in editor.select("input")}


@pytest.mark.parametrize(
    "value,kind",
    [
        (DOI, "identifier"),
        ("arXiv:2401.12345v2", "identifier"),
        ("PMID:12345678", "identifier"),
        ('A & B. "The first report" (2026).', "citation"),
    ],
)
def test_private_note_reopens_and_is_searchable_without_network(library, value, kind):
    browser, http, db = library
    owner = browser()
    saved = reference(owner, "save", value, kind=kind)
    form_data = note_fields(saved)
    marker = "Mātauranga (2026)"
    note = marker + "\r\n</textarea><script>private</script> https://example.test/"
    result = owner.post(PAGE, data={**form_data, "note": note})
    assert result.status_code == 200 and result.cache_control.no_store
    assert "Note saved" in result.text
    reopened = browser(lab="other")
    for response in (
        reopened.get(PAGE),
        reference(reopened, "find", value, kind=kind),
        search_library(reopened, "mĀtauranga (2026)"),
        reference(reopened, "save", value, kind=kind),
    ):
        assert response.status_code == 200
        article = BeautifulSoup(response.data, "html.parser").select_one("article")
        assert article.select_one(".private-note").text == note.replace("\r\n", "\n")
        assert not article.select("script, a[href='https://example.test/']")
        assert note_fields(response)["version"] != form_data["version"]
    assert db.private_papers.count_documents({}) == 1
    assert db.concepts.count_documents({}) == 0
    http.assert_not_called()


def test_private_note_update_cannot_disclose_or_create_a_reference(library):
    browser, http, db = library
    owner, peer = browser(), browser("peer")
    payload = {
        "action": "note",
        "reference": DOI,
        "kind": "identifier",
        "note": "Private",
        "version": "0",
        "csrf": form(peer),
    }
    before = peer.post(PAGE, data=payload)
    assert before.status_code == 404
    data = note_fields(submit(owner, "save"))
    marker = "Unpublished review"
    assert owner.post(PAGE, data={**data, "note": marker}).status_code == 200
    after = peer.post(PAGE, data=payload)
    assert after.status_code == 404 and after.data == before.data
    assert peer.post(PAGE, data={**data, "note": "rewrite"}).status_code == 403
    assert (
        browser(None)
        .post(PAGE, data=payload, headers={"X-User-Concept-ID": "#V#reader"})
        .status_code
        == 401
    )
    assert db.private_papers.count_documents({}) == 1
    assert marker not in submit(peer, "save").text
    assert "No matches" in search_library(peer, marker).text
    assert peer.post(PAGE, data=payload).status_code == 200
    assert marker in submit(owner, "find").text
    assert marker not in submit(peer, "find").text
    http.assert_not_called()


def test_stale_note_and_removal_preserve_the_current_version(library):
    browser, http, db = library
    owner = browser()
    edit = note_fields(submit(owner, "save"))
    first = owner.post(PAGE, data={**edit, "note": "First draft"})
    assert first.status_code == 200
    latest = owner.post(PAGE, data={**note_fields(first), "note": "Revised draft"})
    assert latest.status_code == 200
    for text in ("Older draft", ""):
        stale = owner.post(PAGE, data={**note_fields(first), "note": text})
        assert stale.status_code == 409
        assert "Revised draft" in stale.text and text in stale.text
        assert "Revised draft" in browser().get(PAGE).text
    removed = owner.post(PAGE, data={**note_fields(latest), "note": ""})
    assert removed.status_code == 200 and "Note removed" in removed.text
    assert owner.post(PAGE, data={**edit, "note": "Resurrect"}).status_code == 409
    assert "No matches" in search_library(browser(), "draft").text
    assert db.private_papers.count_documents({}) == 1
    assert "note" not in db.private_papers.find_one({})
    assert DOI in submit(owner, "find").text
    http.assert_not_called()


def test_note_and_crossref_metadata_remain_independent(library):
    browser, http, db = library
    owner = browser()
    edit = note_fields(submit(owner, "save"))
    text = "My unpublished title"
    note = {**edit, "note": text}
    assert owner.post(PAGE, data=note).status_code == 200
    # Retrying a successful save does not advance the version.
    retry = owner.post(PAGE, data=note)
    assert note_fields(retry)["version"] == "1"
    http.assert_not_called()
    http.side_effect = None
    http.return_value.status_code = 200
    http.return_value.json.return_value = {
        "status": "ok",
        "message": {"DOI": DOI, "title": ["Publisher title"]},
    }
    enriched = submit(owner, "save", crossref="yes")
    assert enriched.status_code == 200
    assert text in enriched.text and "Publisher title" in enriched.text
    assert note_fields(enriched)["version"] == "1"
    removed = owner.post(PAGE, data={**note_fields(retry), "note": ""})
    assert "Note removed" in removed.text and "Publisher title" in removed.text
    stored = db.private_papers.find_one({})
    assert stored["title"] == "Publisher title" and "note" not in stored
    http.assert_called_once()
    assert text not in repr(http.call_args)


def test_note_validation_precedes_writes_and_account_switch_denies_stale_form(library):
    browser, http, db = library
    owner = browser()
    fields = note_fields(submit(owner, "save"))
    before = db.private_papers.find_one({})
    valid = {**fields, "note": "An edit"}
    for invalid in (
        {"version": "-1"},
        {"version": "0.0"},
        {"version": "0" * 5000},
        {"note": "x" * 2049},
        {"note": "a\x00b"},
        {"note": ["a", "b"]},
        {"reference": "bad"},
        {"kind": "unknown"},
        {"owner": "#V#peer"},
        {"crossref": "yes"},
        {"title": "Fake provider"},
        {"doi": DOI},
    ):
        assert owner.post(PAGE, data={**valid, **invalid}).status_code == 400
    with owner.session_transaction() as session:
        session["user_concept_id"] = "#V#peer"
    rejected = owner.post(PAGE, data=valid)
    assert rejected.status_code == 403 and "An edit" not in rejected.text
    assert db.private_papers.find_one({}) == before
    http.assert_not_called()


def test_uncertain_note_write_preserves_draft_and_retry_is_safe(library, monkeypatch):
    from pymongo.errors import ConnectionFailure

    browser, http, db = library
    owner = browser()
    draft = "<em>Unconfirmed draft</em>"
    payload = {**note_fields(submit(owner, "save")), "note": draft}
    real_update = db.private_papers.find_one_and_update

    def lose_response(*args, **kwargs):
        real_update(*args, **kwargs)
        raise ConnectionFailure("Simulated connection loss")

    with monkeypatch.context() as patch:
        patch.setattr(db.private_papers, "find_one_and_update", lose_response)
        uncertain = owner.post(PAGE, data=payload)
    assert uncertain.status_code == 503 and "Note saved" not in uncertain.text
    assert "Unconfirmed draft" in uncertain.text and "<em>" not in uncertain.text
    retry = owner.post(PAGE, data=payload)
    assert note_fields(retry)["version"] == "1"
    assert "Note saved" in retry.text
    assert "Unconfirmed draft" in browser().get(PAGE).text
    http.assert_not_called()


def test_library_waits_for_session_confirmation_before_first_display(library):
    browser, _, _ = library
    owner = browser()
    for response in (submit(owner, "save"), owner.get(PAGE)):
        page = BeautifulSoup(response.data, "html.parser")
        assert DOI in page.select_one("main[hidden]").text
        assert not page.select_one("#library-check").has_attr("hidden")
        assert page.select_one("#library-check button").has_attr("hidden")
    guest = BeautifulSoup(browser(None).get(PAGE).data, "html.parser")
    assert "Sign in" in guest.select_one("main:not([hidden])").text
    assert not guest.select_one("#library-check")


def test_open_tab_check_only_confirms_the_current_signed_form(library):
    browser, http, db = library
    owner = browser()
    token = form(owner)
    payload = {"csrf": token}
    url = PAGE + "/session"
    check = owner.post(url, data=payload)
    assert check.status_code == 204 and not check.data and check.cache_control.no_store
    assert "Set-Cookie" not in check.headers
    headers = {"X-User-Concept-ID": "#V#reader"}
    for other in (browser(None), browser("peer"), browser()):
        reply = other.post(url, data=payload, headers=headers)
        assert reply.status_code == 403 and not reply.data
    for invalid in ({}, {"csrf": [token, token]}, {**payload, "owner": "#V#reader"}):
        assert owner.post(url, data=invalid).status_code == 403
    with owner.session_transaction() as session:
        session["organisation_concept_id"] = "#V#beta"
    assert owner.post(url, data=payload).status_code == 204
    with owner.session_transaction() as session:
        session["user_concept_id"] = "#V#peer"
    assert owner.post(url, data=payload, headers=headers).status_code == 403
    assert db.private_papers.count_documents({}) == 0
    http.assert_not_called()


def download_citations(client, **fields):
    return client.post(
        PAGE, data={"csrf": form(client), "action": "export_all", **fields}
    )


def csl_records(response):
    with response:
        assert response.status_code == 200
        assert response.mimetype == "application/vnd.citationstyles.csl+json"
        assert (
            response.headers["Content-Disposition"]
            == "attachment; filename=references.json"
        )
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.cache_control.no_store and response.cache_control.private
        assert "ETag" not in response.headers
        return json.loads(response.data)


def test_export_reads_only_saved_bibliography_across_workspaces(library):
    browser, http, db = library
    owner = browser()
    saved = submit(owner, "save")
    assert (
        owner.post(
            PAGE, data={**note_fields(saved), "note": "Private observation"}
        ).status_code
        == 200
    )
    db.private_papers.update_one(
        {"owner": "#V#reader", "doi": DOI},
        {
            "$set": {
                "title": "Mātauranga <script> & science",
                "authors": ["Hēmi Example", "Research group"],
                "publication_date": "2026-02",
                "source_uri": "https://untrusted.example/legacy",
                "metadata_source": "internal provenance",
            }
        },
    )
    raw = 'Ngā Kete (2025). "A" & <img src=x> – field book.'
    assert reference(owner, "save", raw, kind="citation").status_code == 200
    assert reference(owner, "save", DOI, kind="citation").status_code == 200
    assert reference(owner, "save", "arXiv:2401.12345v2").status_code == 200
    assert reference(owner, "save", "PMID:23456789").status_code == 200
    assert (
        reference(browser("peer"), "save", "Peer only", kind="citation").status_code
        == 200
    )
    reopened = browser(lab="beta")
    before = list(db.private_papers.find())
    response = download_citations(reopened)
    records = csl_records(response)
    assert len({r["id"] for r in records}) == len(records) == 5
    for hidden in (
        "#V#",
        "Private observation",
        "Peer only",
        "internal provenance",
        "untrusted.example",
        "<script>",
        "<img",
        "note_version",
        "saved_at",
        form(reopened),
    ):
        assert hidden not in response.text
    doi = next(r for r in records if "DOI" in r)
    assert doi["DOI"] == DOI and doi["URL"] == f"https://doi.org/{DOI}"
    assert doi["title"] == "Mātauranga <script> & science"
    assert doi["author"] == [{"literal": "Hēmi Example"}, {"literal": "Research group"}]
    assert doi["issued"] == {"date-parts": [[2026, 2]]}
    assert any(r["title"] == raw and "URL" not in r for r in records)
    assert any(r.get("URL") == "https://arxiv.org/abs/2401.12345v2" for r in records)
    assert any(r.get("PMID") == "23456789" for r in records)
    single = download_citations(
        reopened, action="export", kind="identifier", reference=DOI
    )
    assert csl_records(single) == [doi]
    assert list(db.private_papers.find()) == before
    http.assert_not_called()


def test_export_all_includes_entries_beyond_the_recent_page(library):
    browser, http, _ = library
    owner = browser()
    for number in range(1, 23):
        assert reference(owner, "save", f"PMID:{number}").status_code == 200
    assert (
        len(BeautifulSoup(owner.get(PAGE).data, "html.parser").select("article")) == 20
    )
    records = csl_records(download_citations(owner))
    assert {r["PMID"] for r in records} == {str(n) for n in range(1, 23)}
    http.assert_not_called()


def test_citation_download_denies_guests_and_other_accounts_without_disclosure(library):
    browser, http, _ = library
    owner, peer = browser(), browser("peer")
    request = {"action": "export", "kind": "identifier", "reference": DOI}
    before = download_citations(peer, **request)
    assert before.status_code == 404
    assert submit(owner, "save").status_code == 200
    after = download_citations(peer, **request)
    assert after.status_code == 404 and after.data == before.data
    assert "Content-Disposition" not in after.headers
    assert download_citations(peer).status_code == 404
    data = {"csrf": form(owner), "action": "export_all"}
    guest = browser(None)
    assert (
        guest.post(
            PAGE, headers={"X-User-Concept-ID": "#V#reader"}, data=data
        ).status_code
        == 401
    )
    assert peer.post(PAGE, data=data).status_code == 403
    for extra in (
        {"owner": "#V#peer"},
        {"note": "secret"},
        {"crossref": "yes"},
        {"reference": DOI},
        {"action": "export"},
        {"action": ["export", "export_all"]},
    ):
        assert owner.post(PAGE, data={**data, **extra}).status_code == 400
    with owner.session_transaction() as session:
        session["user_concept_id"] = "#V#peer"
    assert owner.post(PAGE, data=data).status_code == 403
    http.assert_not_called()


def test_export_does_not_offer_a_partial_or_malformed_download(library, monkeypatch):
    from pymongo.errors import ConnectionFailure

    browser, http, db = library
    owner = browser()
    assert submit(owner, "save").status_code == 200
    assert reference(owner, "save", "PMID:1234").status_code == 200
    cursor_type = type(db.private_papers.find({}))
    next_row = cursor_type.__next__
    calls = 0

    def interrupted(cursor):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise ConnectionFailure("Interrupted during export")
        return next_row(cursor)

    data = {"csrf": form(owner), "action": "export_all"}
    with monkeypatch.context() as patch:
        patch.setattr(cursor_type, "__next__", interrupted)
        result = owner.post(PAGE, data=data)
    assert calls == 2 and result.status_code == 503
    assert "Content-Disposition" not in result.headers
    assert DOI not in result.text and "PMID:1234" not in result.text
    assert len(csl_records(owner.post(PAGE, data=data))) == 2
    http.assert_not_called()


def test_export_handles_large_metadata_and_omits_invalid_dates(library):
    browser, http, db = library
    owner = browser()
    for index in range(5):
        doi = f"{DOI}.{index}"
        assert submit(owner, "save", doi).status_code == 200
        db.private_papers.update_one(
            {"owner": "#V#reader", "doi": doi},
            {
                "$set": {
                    "publication_date": "2026-02-29",
                    "authors": [f"{i} " + "Ā" * 490 for i in range(500)],
                }
            },
        )
    response = download_citations(owner)
    records = csl_records(response)
    assert int(response.headers["Content-Length"]) == len(response.data) > 1024 * 1024
    assert len(records) == 5
    for record in records:
        assert "issued" not in record
        assert len(record["author"]) == 500
        assert record["title"] == "DOI:" + record["DOI"]
    http.assert_not_called()


def correction_fields(response):
    article = BeautifulSoup(response.data, "html.parser").select_one("article")
    action = article.select_one('input[value="correct"]')
    assert action is not None, "No way to correct a saved reference"
    editor = action.find_parent("form")
    assert editor["method"] == "post" and editor["action"] == PAGE
    return {field["name"]: field["value"] for field in editor.select("input")}


@pytest.mark.parametrize(
    "original,kind,replacement,new_kind,expected",
    [
        (
            DOI,
            "identifier",
            "https://doi.org/10.5555/Corrected",
            "identifier",
            "10.5555/corrected",
        ),
        ("PMID:987", "identifier", "arXiv:2401.12345v2", "identifier", "2401.12345v2"),
        (
            "2401.12345",
            "identifier",
            "A revised <study>",
            "citation",
            "A revised <study>",
        ),
        ("A typo", "citation", "PMID:987", "identifier", "987"),
    ],
)
def test_correct_reference_reopens_without_publishing(
    library, original, kind, replacement, new_kind, expected
):
    browser, http, db = library
    owner = browser()
    saved = reference(owner, "save", original, kind=kind)
    before_note = correction_fields(saved)
    marked = owner.post(PAGE, data={**note_fields(saved), "note": "Keep this note"})
    details = {"new_kind": new_kind, "replacement": replacement}
    assert owner.post(PAGE, data={**before_note, **details}).status_code == 409
    before = db.private_papers.find_one({})
    fields = {**correction_fields(marked), **details}
    corrected = owner.post(PAGE, data=fields)
    assert corrected.status_code == 200 and "Reference corrected" in corrected.text
    assert "Keep this note" in corrected.text and "<study>" not in corrected.text
    after = db.private_papers.find_one({})
    assert after["_id"] == before["_id"] and after["saved_at"] == before["saved_at"]
    assert db.private_papers.count_documents({}) == 1
    reopened = browser(lab="second")
    assert reference(reopened, "find", original, kind=kind).status_code == 404
    found = reference(reopened, "find", replacement, kind=new_kind)
    assert found.status_code == 200 and "Keep this note" in found.text
    assert "Keep this note" in search_library(reopened, expected).text
    records = csl_records(download_citations(reopened))
    assert len(records) == 1 and expected in str(records[0])
    assert "Keep this note" not in str(records)
    assert owner.post(PAGE, data=fields).status_code == 404
    assert db.concepts.count_documents({}) == 0
    http.assert_not_called()


def test_correction_denial_and_conflict_preserve_both_entries(library):
    browser, http, db = library
    owner, peer = browser(), browser("peer")
    saved = submit(owner, "save")
    data = {
        **correction_fields(saved),
        "new_kind": "identifier",
        "replacement": "PMID:123",
    }
    assert reference(owner, "save", "PMID:123").status_code == 200
    before = list(db.private_papers.find())
    headers = {"X-User-Concept-ID": "#V#reader"}
    assert browser(None).post(PAGE, data=data, headers=headers).status_code == 401
    assert peer.post(PAGE, data=data, headers=headers).status_code == 403
    token = form(peer)
    denied, absent = (
        peer.post(
            PAGE, data={**data, "csrf": token, "reference": value}, headers=headers
        )
        for value in (DOI, "10.5555/absent")
    )
    assert denied.status_code == absent.status_code == 404
    assert denied.data == absent.data and DOI not in denied.text
    for changes in (
        {"owner": "#V#peer"},
        {"replacement": "not an identifier"},
        {"replacement": DOI.upper()},
        {"new_kind": "url"},
        {"crossref": "yes"},
        {"revision": ["1", "2"]},
        {"note_version": "-1"},
    ):
        assert owner.post(PAGE, data={**data, **changes}).status_code == 400
    conflict = owner.post(PAGE, data=data)
    assert conflict.status_code == 409 and "Both entries are unchanged" in conflict.text
    assert list(db.private_papers.find()) == before
    # Another person's entry must never block this owner's correction.
    assert reference(peer, "save", "PMID:456").status_code == 200
    assert owner.post(PAGE, data={**data, "replacement": "PMID:456"}).status_code == 200
    assert db.private_papers.count_documents({"value": "456"}) == 2
    http.assert_not_called()


def test_correct_legacy_record_clears_metadata_and_fences_stale_edits(library):
    browser, http, db = library
    owner = browser()
    db.private_papers.insert_one(
        {
            "_id": {"owner": "#V#reader", "doi": DOI},
            "owner": "#V#reader",
            "doi": DOI,
            "title": "Old title",
            "authors": ["Old author"],
            "metadata_source": "Crossref",
            "publication_date": "2025",
            "source_uri": f"https://doi.org/{DOI}",
        }
    )
    saved = submit(owner, "find")
    data = {
        **correction_fields(saved),
        "new_kind": "identifier",
        "replacement": "10.5555/revised",
    }
    assert owner.post(PAGE, data=data).status_code == 200
    row = db.private_papers.find_one({})
    assert not {"title", "authors", "metadata_source", "publication_date"}.intersection(
        row
    )
    assert "Old title" not in str(csl_records(download_citations(owner)))
    assert submit(owner, "save").status_code == 200
    assert owner.post(PAGE, data=data).status_code == 409
    assert (
        owner.post(PAGE, data={**note_fields(saved), "note": "stale"}).status_code
        == 409
    )
    assert db.private_papers.count_documents({}) == 2
    assert db.private_papers.count_documents({"note": {"$exists": True}}) == 0
    http.assert_not_called()


def test_private_reference_uniqueness_is_required_for_writes(library, monkeypatch):
    from pymongo.errors import OperationFailure

    browser, _, db = library
    owner = browser()
    token = form(owner)
    original = db.private_papers.create_index

    def unavailable(keys, **options):
        if options.get("unique"):
            raise OperationFailure("synthetic index unavailable")
        return original(keys, **options)

    with monkeypatch.context() as patch:
        patch.setattr(db.private_papers, "create_index", unavailable)
        assert (
            owner.post(
                PAGE, data={"csrf": token, "action": "save", "doi": DOI}
            ).status_code
            == 503
        )
        assert not db.private_papers.count_documents({})
        assert owner.get(PAGE).status_code == 200
    assert submit(owner, "save").status_code == 200
    assert db.private_papers.index_information()["owner_reference"]["unique"]


def test_late_metadata_cannot_recreate_corrected_doi(library, monkeypatch):
    from src.backend.services import private_paper_service

    browser, http, db = library
    owner = browser()
    fields = correction_fields(submit(owner, "save"))

    def delayed_lookup(value):
        assert value == DOI
        edit = owner.post(
            PAGE, data={**fields, "new_kind": "identifier", "replacement": "PMID:202"}
        )
        assert edit.status_code == 200
        return {
            "exact_doi_verified": True,
            "doi": value,
            "title": "Old title",
            "author_names": [],
            "publication_date": None,
            "metadata_source": "fixture",
        }

    monkeypatch.setattr(
        private_paper_service, "fetch_crossref_doi_metadata", delayed_lookup
    )
    late = submit(owner, "save", crossref="yes")
    assert late.status_code == 409
    assert submit(owner, "find").status_code == 404
    assert db.private_papers.count_documents({}) == 1
    assert "Old title" not in reference(owner, "find", "PMID:202").text
    http.assert_not_called()


def page_fields(response, action):
    assert response.status_code == 200
    root = BeautifulSoup(response.data, "html.parser")
    control = root.select_one(f'input[name="action"][value="{action}"]')
    assert control is not None, f"No way to browse {action} papers"
    navigation = control.find_parent("form")
    assert navigation["method"] == "post" and navigation["action"] == PAGE + "#results"
    assert root.select_one("#results")
    return {field["name"]: field["value"] for field in navigation.select("input")}


def visible_references(response):
    view = BeautifulSoup(response.data, "html.parser")
    return [
        article.select_one('input[name="reference"]')["value"]
        for article in view.select("article")
    ]


def test_browse_and_search_entire_library_without_offset_drift(library):
    browser, http, db = library
    owner = browser()
    for i in range(1, 44):
        assert reference(owner, "save", f"PMID:{8100 + i}").status_code == 200
    assert reference(owner, "save", DOI).status_code == 200
    assert reference(browser("peer"), "save", "PMID:8199").status_code == 200
    reopened = browser(lab="other")
    first = reopened.get(PAGE)
    older = page_fields(first, "older")
    assert 'value="newer"' not in first.text
    assert reference(owner, "save", "PMID:8198").status_code == 200
    middle = reopened.post(PAGE, data=older)
    last = reopened.post(PAGE, data=page_fields(middle, "older"))
    assert 'value="older"' not in last.text
    export = BeautifulSoup(last.data, "html.parser").select(
        'article input[value="export"]'
    )[-1]
    fields = {
        node["name"]: node["value"]
        for node in export.find_parent("form").select("input")
    }
    assert csl_records(reopened.post(PAGE, data=fields))[0]["PMID"] == "8101"
    assert len(csl_records(download_citations(reopened))) == 45
    expected = [f"PMID:{i}" for i in range(8143, 8100, -1)]
    assert visible_references(first) + visible_references(middle) + visible_references(
        last
    ) == [DOI, *expected]
    back = reopened.post(PAGE, data=page_fields(last, "newer"))
    assert visible_references(back) == visible_references(middle)
    newest = reopened.post(PAGE, data=page_fields(back, "newer"))
    assert visible_references(newest) == visible_references(first)
    inserted = reopened.post(PAGE, data=page_fields(newest, "newer"))
    assert visible_references(inserted) == ["PMID:8198"]
    assert "Showing the most recent paper." in inserted.text

    matches = search_library(reopened, "81")
    next_page = reopened.post(PAGE, data=page_fields(matches, "older"))
    end = reopened.post(PAGE, data=page_fields(next_page, "older"))
    assert visible_references(matches) + visible_references(
        next_page
    ) + visible_references(end) == ["PMID:8198", *expected]
    assert visible_references(
        reopened.post(PAGE, data=page_fields(end, "newer"))
    ) == visible_references(next_page)
    assert db.private_papers.count_documents({}) == 46
    http.assert_not_called()


def test_browse_tied_save_times_and_undated_legacy_entries(library):
    from datetime import UTC, datetime

    browser, http, db = library
    owner = browser()
    # New records use ObjectId. Older versions embedded the reference in _id.
    instant = datetime(2026, 1, 8, tzinfo=UTC)
    for number in range(65):
        doi = f"10.5555/study-{number:02d}"
        item = {
            "owner": "#V#reader",
            "doi": doi,
            "source_uri": f"https://doi.org/{doi}",
        }
        if number < 40:
            item["saved_at"] = instant
        if number >= 21:
            item["_id"] = {"owner": "#V#reader", "doi": doi}
        db.private_papers.insert_one(item)
    page = owner.get(PAGE)
    batches = [visible_references(page)]
    for _ in range(3):
        page = owner.post(PAGE, data=page_fields(page, "older"))
        batches.append(visible_references(page))
    assert [len(part) for part in batches] == [20, 20, 20, 5]
    assert {item for part in batches for item in part} == {
        f"10.5555/study-{number:02d}" for number in range(65)
    }
    for batch in reversed(batches[:-1]):
        page = owner.post(PAGE, data=page_fields(page, "newer"))
        assert visible_references(page) == batch
    http.assert_not_called()


def test_paging_denies_foreign_missing_or_changed_boundaries(library):
    browser, http, db = library
    owner, peer = browser(), browser("peer")
    marker = 'Reading "study" <draft>'
    for i in range(21):
        assert (
            reference(owner, "save", f"{marker} {i}", kind="citation").status_code
            == 200
        )
    result = search_library(owner, marker)
    fields = page_fields(result, "older")
    assert fields["query"] == marker
    assert visible_references(owner.post(PAGE, data=fields)) == [marker + " 0"]
    assert owner.post(PAGE, data={**fields, "query": "different"}).status_code == 404
    headers = {"X-User-Concept-ID": "#V#reader"}
    assert browser(None).post(PAGE, data=fields, headers=headers).status_code == 401
    assert peer.post(PAGE, data=fields, headers=headers).status_code == 403
    token = form(peer)
    denied, absent = (
        peer.post(
            PAGE, data={**fields, "csrf": token, "reference": value}, headers=headers
        )
        for value in (fields["reference"], "absent")
    )
    assert denied.status_code == absent.status_code == 404
    assert denied.data == absent.data and not visible_references(denied)
    for invalid in (
        {"owner": "#V#reader"},
        {"query": ["a", "b"]},
        {"reference": ""},
        {"kind": "url"},
        {"offset": "20"},
    ):
        assert owner.post(PAGE, data={**fields, **invalid}).status_code == 400
    anchor = reference(owner, "find", fields["reference"], kind="citation")
    edit = {
        **correction_fields(anchor),
        "replacement": "PMID:804",
        "new_kind": "identifier",
    }
    assert owner.post(PAGE, data=edit).status_code == 200
    assert (
        reference(owner, "save", fields["reference"], kind="citation").status_code
        == 200
    )
    assert owner.post(PAGE, data=fields).status_code == 404
    assert db.private_papers.count_documents({}) == 22
    http.assert_not_called()
