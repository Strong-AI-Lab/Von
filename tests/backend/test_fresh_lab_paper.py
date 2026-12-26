"""Characterise ordinary paper entry and publication on a fresh mock store."""

from urllib.parse import quote

import mongomock
from flask import Flask

from src.backend.db.mongo_client import get_db
from src.backend.server.routes.concept_routes import concept_bp
from src.backend.services import ontology_publication_authority_service as authority
from src.backend.services import window_session_context_service as windows
from src.backend.services.namespace_service import derive_namespace_for_actor
from src.backend.services.paper_representation_workflow_vontology_service import (
    SCHOLARLY_ARTICLE_METADATA_REPRESENTATION_WORKFLOW_ID,
    bootstrap_canonical_paper_representation_workflows,
)
from src.backend.services.text_value_service import upsert_text_for_concept
from src.backend.workflows.action_registry import WorkflowEnvironment
from src.backend.workflows.durable import registry_factory
from src.backend.workflows.engine import WorkflowExecutor
from src.backend.workflows.vontology_loader import (
    load_workflow_definition_from_vontology,
)

LAB = "#V#synthetic_lab_a"
OWNER = "#V#synthetic_paper_reader"
PUBLISHER = "#V#synthetic_lab_publisher"
ARTICLE = "#V#scholarly_article"
API = "/api/concepts/"


def test_fresh_lab_paper(isolated_window_session_db, monkeypatch):
    monkeypatch.setenv("VON_EVENT_WORKFLOW_INTEGRATION_ENABLE", "0")
    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    assert db.concepts.count_documents({}) == 0
    assert bootstrap_canonical_paper_representation_workflows()["success"]
    app = Flask(__name__)
    app.secret_key = "isolated-test-session"
    app.register_blueprint(concept_bp, url_prefix=API.rstrip("/"))

    def member(actor, lab=LAB):
        namespace = derive_namespace_for_actor(actor, lab)
        db.concepts.update_one(
            {"concept_id": lab}, {"$setOnInsert": {"relationships": {}}}, upsert=True
        )
        db.concepts.insert_one(
            {
                "concept_id": actor,
                "relationships": {
                    "#V#memberOfVonOrg": [lab],
                    "is_an_instance_of": ["#V#person"],
                },
            }
        )
        client = app.test_client()
        with client.session_transaction() as session:
            session.update(
                user_concept_id=actor,
                organisation_concept_id=lab,
                namespace=namespace,
                auth_provider="browser_test_fixture",
                role_in_org="member",
            )
        window = actor[3:] + "-window"
        windows.set_window_organisation(window, lab, "member", namespace, actor)
        client.environ_base["HTTP_X_VON_WINDOW_SESSION"] = window
        return client

    owner = member(OWNER)
    peer = member("#V#synthetic_lab_peer")
    other = member("#V#synthetic_other_reader", "#V#synthetic_lab_b")
    assert not authority.resolve_live_semantic_roles(OWNER)

    def create(client, title, parent, kind="instance", **fields):
        payload = dict(name=title, kind=kind, parent_concept_ids=[parent], **fields)
        response = client.post(API, json=payload)
        result = response.get_json()
        assert response.status_code == 201, result
        assert result["canonical_read_back"]["verified"]
        return result["concept"]["concept_id"]

    def read_paper(reader, path, abstract, allowed):
        record = reader.get(path)
        texts = reader.get(
            path + "/texts", query_string={"predicate": "hasDescription"}
        )
        assert texts.status_code == 200
        if allowed:
            assert record.status_code == 200
            assert record.get_json()["description"] == abstract
            assert abstract in [row["text"] for row in texts.get_json()["texts"]]
        else:
            assert record.status_code == 404
            assert abstract not in record.get_data(as_text=True)
            assert texts.get_json()["texts"] == []

    # Same name, kind and parent payloads as the Vontology tab in the guide.
    domain = create(owner, "Synthetic Graphs", "#V#thing", "type")
    subtype = create(owner, "Synthetic Topology", domain, "type")
    private_id = create(owner, "Synthetic Graph Paper", subtype)
    private_path = API + quote(private_id, safe="")
    relationships = owner.get(private_path).get_json()["relationships"]
    assert relationships["#V#specific_to_user"] == [OWNER]
    assert subtype in relationships["is_an_instance_of"]
    private_text = (
        "Only the owner should see vertex delta 297.\n"
        "A. Example, 2025-01-02, https://example.test/synthetic-paper"
    )
    assert (
        owner.patch(
            private_path + "/description", json={"description": private_text}
        ).status_code
        == 200
    )
    read_paper(owner, private_path, private_text, True)
    read_paper(peer, private_path, private_text, False)
    read_paper(other, private_path, private_text, False)

    # A denied publication must not silently become a private record.
    payload = {
        "name": "Synthetic Lab Paper",
        "kind": "instance",
        "parent_concept_ids": [ARTICLE],
        "scope_mode": "organisation_general",
    }
    denied = owner.post(API, json=payload)
    assert denied.status_code == 403
    assert denied.get_json()["changed"] is False
    assert (
        denied.get_json()["error_code"]
        == "organisation_ontology_admin_authority_required"
    )
    assert db.concepts.find_one({"concept_id": "#V#synthetic_lab_paper"}) is None

    # Separate positive control with only the exact lab role, never a global role.
    publisher = member(PUBLISHER)
    upsert_text_for_concept(
        subject_concept_id=PUBLISHER,
        predicate=authority.AUTHORITY_ROLE_PREDICATE,
        text=authority.authority_role_storage_text(
            authority.ORGANISATION_ONTOLOGY_ADMINISTRATOR_ROLE, LAB
        ),
        lang="en-NZ",
    )
    shared_text = "Only this lab should see vertex gamma 592."
    shared_id = create(
        publisher,
        payload["name"],
        ARTICLE,
        scope_mode=payload["scope_mode"],
        description=shared_text,
    )
    shared_path = API + quote(shared_id, safe="")
    assert peer.get(shared_path).get_json()["relationships"][
        "#V#specific_to_organisation"
    ] == [LAB]
    read_paper(owner, shared_path, shared_text, True)
    read_paper(peer, shared_path, shared_text, True)
    read_paper(other, shared_path, shared_text, False)

    # An explicit global request must not publish on a regular member’s authority.
    definition = load_workflow_definition_from_vontology(
        SCHOLARLY_ARTICLE_METADATA_REPRESENTATION_WORKFLOW_ID
    )
    assert definition is not None
    result = WorkflowExecutor(
        registry=registry_factory.build_durable_action_registry(), max_transitions=40
    ).run(
        definition,
        environment=WorkflowEnvironment(
            llm_client=None,
            user_namespace=derive_namespace_for_actor(OWNER, LAB),
            user_concept_id=OWNER,
            org_concept_id=LAB,
        ),
        data={
            "paper_metadata": {
                "title": "Synthetic DOI Paper",
                "doi": "10.5555/synthetic-graph",
            },
            "paper_instance_scope_mode": "global_general",
            "require_representation_evidence_summary": False,
        },
    )
    assert not result.completed
    assert result.data["paper_instance_scope_mode"] == "global_general"
    assert (
        result.data["last_action_error"] == "global_ontology_admin_authority_required"
    )
    target = result.data["paper_external_identity_concept_id"]
    assert target and db.concepts.find_one({"concept_id": target}) is None
