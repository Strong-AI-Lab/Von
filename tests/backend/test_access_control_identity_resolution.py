from __future__ import annotations

import pytest
from flask import Flask


class _FakeConceptCollection:
    def __init__(self, *docs: dict) -> None:
        self.docs = {doc.get("concept_id"): doc for doc in docs}

    def find_one(self, query: dict, projection: dict | None = None):
        concept_id = query.get("concept_id")
        return self.docs.get(concept_id)


class _BatchOnlyConceptCollection(_FakeConceptCollection):
    def __init__(self, *docs: dict) -> None:
        super().__init__(*docs)
        self.find_calls = 0

    def find(self, query: dict, projection: dict | None = None):
        self.find_calls += 1
        concept_ids = query.get("concept_id", {}).get("$in", [])
        return [
            self.docs[concept_id]
            for concept_id in concept_ids
            if concept_id in self.docs
        ]

    def find_one(self, query: dict, projection: dict | None = None):
        raise AssertionError("relationship sanitisation must use one batch query")


def test_validate_person_concept_uses_raw_exact_lookup(monkeypatch) -> None:
    import src.backend.security.access_control as access_control
    import src.backend.services.concept_service as concept_service

    monkeypatch.setattr(
        concept_service,
        "get_concept_by_concept_id",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            AssertionError(
                "identity validation should not use recursive concept resolution"
            )
        ),
        raising=False,
    )
    monkeypatch.setattr(
        concept_service,
        "_find_concept_by_exact_concept_id",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(
            AssertionError(
                "identity validation should not use finalised concept lookup"
            )
        ),
    )
    monkeypatch.setattr(
        concept_service,
        "_find_raw_concept_by_exact_concept_id",
        lambda concept_id: {
            "concept_id": concept_id,
            "relationships": {"is_an_instance_of": ["#V#person"]},
        },
    )

    assert (
        access_control._validate_person_concept("#V#michael_witbrock")
        == "#V#michael_witbrock"
    )


def test_get_effective_user_concept_id_caches_validated_header(monkeypatch) -> None:
    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    calls: list[str] = []

    def _fake_validate(concept_id: str | None) -> str | None:
        if concept_id is None:
            return None
        calls.append(concept_id)
        return concept_id

    monkeypatch.setattr(access_control, "_validate_person_concept", _fake_validate)

    with app.test_request_context(
        "/von/generate",
        headers={"X-User-Concept-ID": "#V#michael_witbrock"},
    ):
        cache_token = access_control._HEADER_CACHE.set(None)
        try:
            assert (
                access_control.get_effective_user_concept_id() == "#V#michael_witbrock"
            )
            assert (
                access_control.get_effective_user_concept_id() == "#V#michael_witbrock"
            )
            assert access_control.get_authenticated_user_concept_id() is None
        finally:
            access_control._HEADER_CACHE.reset(cache_token)

    assert calls == ["#V#michael_witbrock"]


def test_header_identity_cache_is_request_local(monkeypatch) -> None:
    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    monkeypatch.setattr(
        access_control,
        "_validate_person_concept",
        lambda concept_id: concept_id,
    )

    with app.test_request_context(
        "/von/generate",
        headers={"X-User-Concept-ID": "#V#actor_a"},
    ):
        assert access_control.get_effective_user_concept_id() == "#V#actor_a"

    with app.test_request_context(
        "/von/generate",
        headers={"X-User-Concept-ID": "#V#actor_b"},
    ):
        assert access_control.get_effective_user_concept_id() == "#V#actor_b"


def test_pre_cutover_google_session_without_assurance_has_no_actor_or_org() -> None:
    from flask import session

    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    app.secret_key = "test-secret"
    with app.test_request_context("/von/generate"):
        session["user_concept_id"] = "#V#victim"
        session["user_email"] = "attacker@example.org"
        session["auth_provider"] = "google_oauth"
        session["organisation_concept_id"] = "#V#private_org"

        assert access_control.get_effective_user_concept_id() is None
        assert access_control.get_effective_organisation_concept_id() is None


def test_google_session_with_login_email_assurance_has_its_bound_actor() -> None:
    from flask import session

    import src.backend.security.access_control as access_control
    from src.backend.security.authentication_assurance import (
        AUTHENTICATION_ASSURANCE_SESSION_KEY,
        GOOGLE_OAUTH_LOGIN_EMAIL_ASSURANCE,
    )

    app = Flask(__name__)
    app.secret_key = "test-secret"
    with app.test_request_context("/von/generate"):
        session["user_concept_id"] = "#V#alice"
        session["user_email"] = "alice@example.org"
        session["auth_provider"] = "google_oauth"
        session[AUTHENTICATION_ASSURANCE_SESSION_KEY] = (
            GOOGLE_OAUTH_LOGIN_EMAIL_ASSURANCE
        )

        assert access_control.get_effective_user_concept_id() == "#V#alice"


def test_explicit_anonymous_actor_suppresses_ambient_identity_without_a_source(
    monkeypatch,
) -> None:
    from flask import session

    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    app.secret_key = "test-secret"
    monkeypatch.setattr(
        access_control,
        "_validate_person_concept",
        lambda concept_id: concept_id,
    )

    with app.test_request_context("/tree"):
        session["user_concept_id"] = "#V#ambient_user"
        session["organisation_concept_id"] = "#V#ambient_org"
        with access_control.override_current_actor(None, None):
            assert access_control.get_effective_user_concept_id_with_source() == (
                None,
                None,
            )
            assert access_control.get_authenticated_user_concept_id() is None
            assert access_control.get_effective_organisation_concept_id() is None
            assert access_control.should_enforce_access_control() is True
        with access_control.override_current_actor("#V#trusted", None):
            assert access_control.get_authenticated_user_concept_id() == "#V#trusted"

        assert access_control.get_effective_user_concept_id() == "#V#ambient_user"


def test_visibility_evaluator_is_rebuilt_for_each_request_after_revocation(
    monkeypatch,
) -> None:
    from flask import session

    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    app.secret_key = "test-secret"
    collection = _FakeConceptCollection(
        {
            "concept_id": "#V#team_note",
            "relationships": {"specific_to_org": ["#V#sail"]},
        }
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: collection)

    with app.test_request_context("/first"):
        session["user_concept_id"] = "#V#member"
        session["organisation_concept_id"] = "sail"
        assert access_control.can_access_concept("#V#team_note") is True

    collection.docs["#V#team_note"]["relationships"] = {
        "specific_to_org": ["#V#other_org"]
    }

    with app.test_request_context("/second"):
        session["user_concept_id"] = "#V#member"
        session["organisation_concept_id"] = "sail"
        assert access_control.can_access_concept("#V#team_note") is False


def test_visibility_evaluator_can_be_invalidated_within_one_request(
    monkeypatch,
) -> None:
    from flask import session

    import src.backend.security.access_control as access_control

    app = Flask(__name__)
    app.secret_key = "test-secret"
    collection = _FakeConceptCollection(
        {
            "concept_id": "#V#team_note",
            "relationships": {"specific_to_org": ["#V#sail"]},
        }
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: collection)

    with app.test_request_context("/same-turn"):
        session["user_concept_id"] = "#V#member"
        session["organisation_concept_id"] = "sail"
        assert access_control.can_access_concept("#V#team_note") is True

        collection.docs["#V#team_note"]["relationships"] = {
            "specific_to_org": ["#V#other_org"]
        }
        assert access_control.can_access_concept("#V#team_note") is True

        access_control.invalidate_current_access_evaluator()
        assert access_control.can_access_concept("#V#team_note") is False


def test_can_access_concept_respects_organisation_visibility(monkeypatch) -> None:
    import src.backend.security.access_control as access_control

    collection = _FakeConceptCollection(
        {
            "concept_id": "#V#team_note",
            "relationships": {"specific_to_org": ["#V#sail"]},
        }
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: collection)

    with (
        access_control.override_current_user("#V#member"),
        access_control.override_current_organisation("#V#sail"),
    ):
        assert access_control.can_access_concept("#V#team_note") is True

    with (
        access_control.override_current_user("#V#member"),
        access_control.override_current_organisation("#V#other_org"),
    ):
        assert access_control.can_access_concept("#V#team_note") is False


def test_can_access_concept_uses_same_user_or_org_semantics(monkeypatch) -> None:
    import src.backend.security.access_control as access_control

    collection = _FakeConceptCollection(
        {
            "concept_id": "#V#mixed_scope_note",
            "relationships": {
                "specific_to_user": ["#V#owner"],
                "#V#specific_to_organisation": ["#V#sail"],
            },
        }
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: collection)

    with (
        access_control.override_current_user("#V#member"),
        access_control.override_current_organisation("#V#sail"),
    ):
        assert access_control.can_access_concept("#V#mixed_scope_note") is True

    with (
        access_control.override_current_user("#V#member"),
        access_control.override_current_organisation("#V#other_org"),
    ):
        assert access_control.can_access_concept("#V#mixed_scope_note") is False


def test_visibility_filter_requires_no_user_or_org_restrictions_for_global() -> None:
    import src.backend.security.access_control as access_control
    from src.backend.security.visibility_predicates import (
        CANONICAL_SPECIFIC_TO_ORG_PREDICATE,
        CANONICAL_SPECIFIC_TO_USER_PREDICATE,
        SPECIFIC_TO_ORG_PREDICATES_READ,
        SPECIFIC_TO_USER_PREDICATES,
    )

    with (
        access_control.override_current_user("#V#member"),
        access_control.override_current_organisation("#V#sail"),
    ):
        visibility_filter = access_control.build_visibility_filter()

    assert isinstance(visibility_filter, dict)
    clauses = visibility_filter["$or"]
    unrestricted_clause = clauses[0]
    unrestricted_fields = [
        next(iter(part["$or"][0])) for part in unrestricted_clause["$and"]
    ]
    for predicate in (
        *SPECIFIC_TO_USER_PREDICATES,
        *SPECIFIC_TO_ORG_PREDICATES_READ,
    ):
        assert f"relationships.{predicate}" in unrestricted_fields
    assert {
        f"relationships.{CANONICAL_SPECIFIC_TO_USER_PREDICATE}": {"$in": ["#V#member"]}
    } in clauses
    assert {
        f"relationships.{CANONICAL_SPECIFIC_TO_ORG_PREDICATE}": {"$in": ["#V#sail"]}
    } in clauses


def test_filter_accessible_concept_ids_uses_batch_visibility_semantics(
    monkeypatch,
) -> None:
    mongomock = pytest.importorskip("mongomock")
    import src.backend.security.access_control as access_control

    client = mongomock.MongoClient()
    concepts = client.db.concepts
    concepts.insert_many(
        [
            {"concept_id": "#V#global_note", "relationships": {}},
            {
                "concept_id": "#V#owner_note",
                "relationships": {"specific_to_user": ["#V#owner"]},
            },
            {
                "concept_id": "#V#team_note",
                "relationships": {"specific_to_org": ["#V#sail"]},
            },
            {
                "concept_id": "#V#other_note",
                "relationships": {"specific_to_user": ["#V#other_user"]},
            },
        ]
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: concepts)

    with access_control.override_current_actor(
        user_concept_id="#V#owner",
        organisation_concept_id="#V#sail",
    ):
        allowed = access_control.filter_accessible_concept_ids(
            [
                "#V#global_note",
                "#V#owner_note",
                "#V#team_note",
                "#V#other_note",
                "#V#missing_note",
            ]
        )

    assert allowed == {"#V#global_note", "#V#owner_note", "#V#team_note"}


def test_sanitize_concept_document_batches_relationship_visibility_checks(
    monkeypatch,
) -> None:
    import src.backend.security.access_control as access_control

    collection = _BatchOnlyConceptCollection(
        {"concept_id": "#V#batch_global_target", "relationships": {}},
        {
            "concept_id": "#V#batch_team_target",
            "relationships": {"specific_to_org": ["#V#sail"]},
        },
        {
            "concept_id": "#V#batch_private_target",
            "relationships": {"specific_to_user": ["#V#other_user"]},
        },
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: collection)
    source = {
        "concept_id": "#V#batch_source",
        "relationships": {
            "related_to": [
                "#V#batch_global_target",
                "#V#batch_team_target",
                "#V#batch_private_target",
                "#V#batch_missing_target",
            ],
            "nested_evidence": {
                "target": "#V#batch_team_target",
            },
        },
    }

    with access_control.override_current_actor(
        user_concept_id="#V#member",
        organisation_concept_id="#V#sail",
    ):
        sanitised = access_control.sanitize_concept_document(source)

    assert sanitised is not None
    assert sanitised["relationships"] == {
        "related_to": ["#V#batch_global_target", "#V#batch_team_target"],
        "nested_evidence": {"target": "#V#batch_team_target"},
    }
    assert collection.find_calls == 1


def test_access_controlled_cursor_prewarms_relationships_in_bounded_batches(
    monkeypatch,
) -> None:
    import src.backend.db.repositories.concepts_repository as concepts_repository

    documents = [
        {
            "concept_id": f"#V#batch_cursor_source_{index}",
            "relationships": {"related_to": [f"#V#batch_cursor_target_{index}"]},
        }
        for index in range(130)
    ]
    prewarmed_batches: list[list[str]] = []

    def _record_prewarm(batch: list[dict]) -> None:
        prewarmed_batches.append([str(doc["concept_id"]) for doc in batch])

    monkeypatch.setattr(
        concepts_repository,
        "prewarm_concept_relationship_access",
        _record_prewarm,
    )
    monkeypatch.setattr(
        concepts_repository,
        "sanitize_concept_document",
        lambda doc: doc,
    )

    returned = list(concepts_repository._AccessControlledCursor(iter(documents)))

    assert returned == documents
    assert [len(batch) for batch in prewarmed_batches] == [64, 64, 2]


def test_access_controlled_cursor_resolves_actor_scope_once_per_batch(
    monkeypatch,
) -> None:
    import src.backend.db.repositories.concepts_repository as concepts_repository
    import src.backend.security.access_control as access_control

    documents = [
        {
            "concept_id": f"#V#batch_scope_source_{index}",
            "relationships": {},
        }
        for index in range(130)
    ]
    calls = {"user": 0, "organisation": 0}

    def _current_user() -> str:
        calls["user"] += 1
        return "#V#member"

    def _current_organisation() -> str:
        calls["organisation"] += 1
        return "#V#sail"

    monkeypatch.setattr(access_control, "should_enforce_access_control", lambda: True)
    monkeypatch.setattr(access_control, "get_effective_user_concept_id", _current_user)
    monkeypatch.setattr(
        access_control,
        "get_effective_organisation_concept_id",
        _current_organisation,
    )

    access_control.invalidate_current_access_evaluator()
    try:
        returned = list(concepts_repository._AccessControlledCursor(iter(documents)))
    finally:
        access_control.invalidate_current_access_evaluator()

    assert returned == documents
    assert calls == {"user": 3, "organisation": 3}


def test_window_session_organisation_context_controls_visibility(
    monkeypatch, isolated_window_session_db
) -> None:
    mongomock = pytest.importorskip("mongomock")
    from flask import session

    import src.backend.security.access_control as access_control
    import src.backend.services.window_session_context_service as window_context
    from src.backend.services.window_session_context_service import (
        set_window_organisation,
    )

    window_context._window_session_store = None
    set_window_organisation(
        "ws_sail",
        "university_of_auckland_strong_ai_lab",
        "member",
        "#V#michael_witbrock@university_of_auckland_strong_ai_lab",
        "#V#michael_witbrock",
    )

    client = mongomock.MongoClient()
    concepts = client.db.concepts
    concepts.insert_one(
        {
            "concept_id": "#V#von_catalyst_dev_vm_operator_manual",
            "relationships": {
                "#V#specific_to_organisation": [
                    "#V#university_of_auckland_strong_ai_lab"
                ]
            },
        }
    )
    monkeypatch.setattr(access_control, "get_concepts_collection", lambda: concepts)

    app = Flask(__name__)
    app.secret_key = "test-secret"
    with app.test_request_context(
        "/vontology/api/vontology/node_content",
        headers={"X-Von-Window-Session": "ws_sail"},
    ):
        session["user_concept_id"] = "#V#michael_witbrock"
        session["organisation_concept_id"] = "other_org"
        assert (
            access_control.get_effective_organisation_concept_id()
            == "#V#university_of_auckland_strong_ai_lab"
        )
        assert (
            access_control.describe_concept_access(
                "#V#von_catalyst_dev_vm_operator_manual"
            )["accessible"]
            is True
        )


def test_window_session_personal_context_does_not_inherit_flask_organisation() -> None:
    from flask import session

    import src.backend.security.access_control as access_control
    import src.backend.services.window_session_context_service as window_context
    from src.backend.services.window_session_context_service import (
        WindowSessionContext,
        WindowSessionStore,
    )

    window_context._window_session_store = WindowSessionStore()
    window_context._window_session_store.set(
        WindowSessionContext(
            window_session_id="ws_personal",
            user_id="#V#michael_witbrock",
            organisation_concept_id=None,
            role_in_org=None,
            namespace="#V#michael_witbrock",
        )
    )

    app = Flask(__name__)
    app.secret_key = "test-secret"
    with app.test_request_context(
        "/api/tasks/",
        headers={"X-Von-Window-Session": "ws_personal"},
    ):
        session["user_concept_id"] = "#V#michael_witbrock"
        session["organisation_concept_id"] = "#V#other_tab_org"

        assert access_control.get_effective_organisation_concept_id() is None


@pytest.mark.parametrize("marker", [None, {}, {"mode": "future"}])
def test_unrecognised_access_scope_never_inherits_legacy_grants(monkeypatch, marker):
    import mongomock

    from src.backend.db.repositories.concepts_repository import ConceptsRepository
    from src.backend.security import access_control as access

    coll = mongomock.MongoClient().db.concepts
    monkeypatch.setattr(ConceptsRepository, "collection", staticmethod(lambda: coll))
    monkeypatch.setattr(access, "get_concepts_collection", lambda: coll)
    hidden = "#V#guarded_note"
    visible = "#V#ordinary_note"
    grants = {"specific_to_user": ["#V#reader"], "specific_to_org": ["#V#lab"]}
    doc = {"concept_id": hidden, "access_scope": marker, "relationships": grants}
    coll.insert_many([doc, {"concept_id": visible, "relationships": grants}])

    for user, org in [
        ("#V#reader", "#V#lab"),
        ("#V#reader", "#V#other"),
        ("#V#peer", "#V#lab"),
    ]:
        with access.override_current_actor(user, org):
            assert access.can_access_concept(visible)
            assert not access.can_access_concept(hidden)
            assert access.filter_accessible_concept_ids([hidden, visible]) == {visible}
            assert access.sanitize_concept_document(doc) is None
            assert access.describe_concept_access(hidden)["exists"] is False
            assert (
                ConceptsRepository.find_one({"concept_id": hidden}, {"_id": 1}) is None
            )
            assert ConceptsRepository.count_documents({}) == 1
            assert list(ConceptsRepository.aggregate([{"$count": "n"}])) == [{"n": 1}]
            result = ConceptsRepository.update_one(
                {"concept_id": hidden}, {"$set": {"name": "changed"}}
            )
            assert result.matched_count == 0
    assert "name" not in coll.find_one({"concept_id": hidden})


def test_signed_concept_lookup_hides_unsupported_scope(isolated_window_session_db):
    import mongomock

    from src.backend.db.mongo_client import get_db
    from src.backend.server.routes.concept_routes import concept_bp

    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    app = Flask(__name__)
    app.config.update(TESTING=True, SECRET_KEY="isolated-test-only")
    app.register_blueprint(concept_bp, url_prefix="/api/concepts")
    actor = "#V#reader"
    db.concepts.insert_one(
        {"concept_id": actor, "relationships": {"is_an_instance_of": ["#V#person"]}}
    )
    client = app.test_client()
    with client.session_transaction() as session:
        session.update(user_concept_id=actor, auth_provider="browser_test_fixture")
    path = "/api/concepts/%23V%23sample_record"
    missing = client.get(path)
    assert missing.status_code == 404
    db.concepts.insert_one(
        {
            "concept_id": "#V#sample_record",
            "name": "Synthetic protected title",
            "relationships": {"specific_to_user": [actor]},
            "access_scope": {"mode": "future"},
        }
    )
    protected = client.get(path)
    assert (protected.status_code, protected.data) == (404, missing.data)
    db.concepts.update_one(
        {"concept_id": "#V#sample_record"}, {"$unset": {"access_scope": ""}}
    )
    assert client.get(path).status_code == 200
