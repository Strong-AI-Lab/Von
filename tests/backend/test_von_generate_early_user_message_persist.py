"""Tests for JVNAUTOSCI-1423: early user message persistence.

Verifies that the user message is persisted to chat history immediately
after the chat-history lookup, BEFORE orchestrator/LLM work begins.
"""

import pytest
from flask import Flask

_VERSION_INFO = {
    "schema_version": "runtime_code_version.v1",
    "version": "test-version+gabcd1234",
    "source": "test",
    "legacy_app_version": "legacy-test-version",
    "git_commit": "abcd1234abcd1234abcd1234abcd1234abcd1234",
    "git_short_commit": "abcd1234",
    "git_branch": "test-branch",
    "git_dirty": False,
}


class _StubLLM:
    def __init__(self):
        self.calls = []

    def generate(self, prompt, context, model):
        self.calls.append({"prompt": prompt, "context": list(context), "model": model})
        return "test response"

    def generate_with_tools(self, prompt, available_tools, *, context, model, **kwargs):
        from src.backend.languagemodels.structured_tool_calling.types import LLMResponse

        return LLMResponse(text_response=self.generate(prompt, context, model))


class _MessageRecorder:
    """Records add_message_to_history calls in order."""

    def __init__(self):
        self.calls: list[dict] = []

    def __call__(self, *args, **kwargs):
        # Positional: user_id, session_id, message
        entry = {}
        if len(args) >= 3:
            entry["user_id"] = args[0]
            entry["session_id"] = args[1]
            entry["message"] = args[2]
        elif len(args) >= 1:
            entry["user_id"] = args[0]
        entry.update(kwargs)
        self.calls.append(entry)

    @property
    def user_message_calls(self) -> list[dict]:
        return [
            c for c in self.calls
            if isinstance(c.get("message"), dict) and c["message"].get("role") == "user"
        ]

    @property
    def assistant_message_calls(self) -> list[dict]:
        return [
            c for c in self.calls
            if isinstance(c.get("message"), dict) and c["message"].get("role") == "assistant"
        ]


@pytest.fixture()
def recorder():
    return _MessageRecorder()


@pytest.fixture()
def app(monkeypatch, recorder):
    from src.backend.server.routes.von_routes import von_bp

    llm = _StubLLM()

    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.get_llm_client",
        lambda **_kwargs: llm,
    )
    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.get_active_model_name",
        lambda *args, **kwargs: "test-model",
    )
    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.get_runtime_code_version_info",
        lambda: dict(_VERSION_INFO),
    )
    monkeypatch.setattr(
        "src.backend.security.access_control.get_effective_user_concept_id",
        lambda: "#V#test_user",
    )
    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.chat_history_service.add_message_to_history",
        recorder,
    )
    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.chat_history_service.get_chat_history",
        lambda *_args, **_kwargs: [],
    )
    monkeypatch.setattr(
        "src.backend.services.chat_auxiliary_prompt_service.get_user_specific_prompt_fragments",
        lambda _user_id, **_kwargs: [],
    )

    flask_app = Flask(__name__)
    flask_app.secret_key = "test-secret"
    flask_app.register_blueprint(von_bp, url_prefix="/von")
    flask_app.config["CONTEXT"] = []
    flask_app.config["INTERNAL_MCP_ORCHESTRATOR"] = None
    flask_app.config["INTERNAL_MCP_GATEWAY"] = None
    flask_app.config["TEST_LLM"] = llm

    return flask_app


def test_user_message_persisted_exactly_once(app, recorder):
    """User message must appear exactly once in history calls — the early persist."""
    client = app.test_client()

    resp = client.post("/von/generate", json={"prompt": "Hello early persist"})
    assert resp.status_code == 200

    user_calls = recorder.user_message_calls
    assert len(user_calls) == 1, (
        f"Expected exactly 1 user-message persist call, got {len(user_calls)}: "
        f"{[c['message'] for c in user_calls]}"
    )
    assert user_calls[0]["message"]["content"] == "Hello early persist"
    assert user_calls[0]["message"]["role"] == "user"


@pytest.mark.parametrize("mixed", [False, True])
def test_generate_retains_native_image_only_and_mixed_output(app, recorder, monkeypatch, mixed, isolated_window_session_db):
    import base64
    import io
    from PIL import Image
    from src.backend.services import conversation_image_service as images
    from src.backend.services.conversation_output_service import openai_visible_parts
    from src.backend.languagemodels.structured_tool_calling.types import LLMResponse

    stream = io.BytesIO()
    Image.new("RGB", (16, 12), "navy").save(stream, "PNG")
    data = stream.getvalue()
    provider_items = [{"type": "image_generation_call", "id": "ig-route", "status": "completed",
                       "result": base64.b64encode(data).decode()}]
    if mixed:
        def text(ident, value):
            return {"type": "message", "id": ident, "content": [{"type": "output_text", "text": value}]}
        provider_items = [text("before", "Before."), *provider_items, text("after", "After.")]
    provider_items.append({"type": "message", "id": "empty-final", "content": [
        {"type": "output_text", "text": ""},
    ]})
    parts = openai_visible_parts({"id": "resp-route", "model": "fixture", "output": provider_items})
    monkeypatch.setattr(images, "store_image", lambda **kw: {
        "concept_id": "#V#route-image", **images.inspect_image(data), "provenance": kw["provenance"]})
    calls = []
    def generate_with_tools(*args, **kwargs):
        calls.append(kwargs)
        return LLMResponse(text_response="Before.\nAfter." if mixed else "", content_parts=parts)
    monkeypatch.setattr(app.config["TEST_LLM"], "generate_with_tools", generate_with_tools, raising=False)
    with app.test_client() as client:
        with client.session_transaction() as sess:
            sess["user_concept_id"] = "#V#test_user"
            sess["namespace"] = "#V#test_user"
        response = client.post("/von/generate", json={"prompt": "Draw a useful scene."})
    assert response.status_code == 200
    body = response.get_json()
    assert body["success"] is True
    assert len(calls) == 1
    assert len(body["image_attachments"]) == 1
    expected = ["text_block", "image", "text_block"] if mixed else ["image"]
    visible = [e for e in body["display_elements"]["elements"] if e["channel"] == "screen"]
    assert [e["element_type"] for e in visible] == expected
    assert not any(issue["category"] == "display_elements"
                   for issue in body["turn_output_health"]["issues"])
    saved = recorder.assistant_message_calls[-1]["message"]
    assert saved["content_parts"] == body["content_parts"]
    assert saved["image_attachments"][0]["sha256"] == images.inspect_image(data)["sha256"]
    assert base64.b64encode(data).decode() not in str(body)


def test_user_message_persisted_before_assistant(app, recorder):
    """User message must be persisted before the assistant response."""
    client = app.test_client()

    resp = client.post("/von/generate", json={"prompt": "Order test"})
    assert resp.status_code == 200

    all_calls = recorder.calls
    user_indices = [
        i for i, c in enumerate(all_calls)
        if isinstance(c.get("message"), dict) and c["message"].get("role") == "user"
    ]
    assistant_indices = [
        i for i, c in enumerate(all_calls)
        if isinstance(c.get("message"), dict) and c["message"].get("role") == "assistant"
    ]

    assert len(user_indices) >= 1, "No user message persist call found"
    assert len(assistant_indices) >= 1, "No assistant message persist call found"
    assert user_indices[0] < assistant_indices[0], (
        f"User message (index {user_indices[0]}) must come before "
        f"assistant message (index {assistant_indices[0]})"
    )


def test_early_persist_failure_falls_back_to_downstream(app, monkeypatch, recorder):
    """If early persist fails, the downstream path should still persist the user message."""
    call_count = {"early": 0}

    original_recorder_call = recorder.__call__

    def _fail_on_first_user(*args, **kwargs):
        msg = args[2] if len(args) >= 3 else kwargs.get("message", {})
        if isinstance(msg, dict) and msg.get("role") == "user":
            call_count["early"] += 1
            if call_count["early"] == 1:
                raise RuntimeError("Simulated early persist failure")
        original_recorder_call(*args, **kwargs)

    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.chat_history_service.add_message_to_history",
        _fail_on_first_user,
    )

    client = app.test_client()
    resp = client.post("/von/generate", json={"prompt": "Fallback test"})
    assert resp.status_code == 200

    # The first attempt failed, but fallback should have retried
    assert call_count["early"] >= 2, (
        f"Expected at least 2 user-message persist attempts (1 early fail + 1 fallback), "
        f"got {call_count['early']}"
    )


def test_user_message_contains_author_user_id(app, recorder):
    """Early-persisted user message must include the author_user_id field."""
    client = app.test_client()

    resp = client.post("/von/generate", json={"prompt": "Author check"})
    assert resp.status_code == 200

    user_calls = recorder.user_message_calls
    assert len(user_calls) >= 1
    assert user_calls[0]["message"].get("author_user_id") == "#V#test_user"


def test_assistant_message_still_persisted(app, recorder):
    """Assistant response must still be persisted after early user persist."""
    client = app.test_client()

    resp = client.post("/von/generate", json={"prompt": "Assistant check"})
    assert resp.status_code == 200

    assistant_calls = recorder.assistant_message_calls
    assert len(assistant_calls) >= 1, "No assistant message was persisted"
    assert assistant_calls[0]["message"]["content"] == "test response"


def test_generate_continues_when_chat_history_context_read_is_transient(
    app, monkeypatch, recorder
):
    from src.backend.services.chat_history_service import ChatHistoryServiceError

    llm = app.config.get("TEST_LLM")

    def _raise_transient_history(*_args, **_kwargs):
        raise ChatHistoryServiceError("read circuit open for 3.0s")

    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.chat_history_service.get_chat_history",
        _raise_transient_history,
    )

    client = app.test_client()
    resp = client.post("/von/generate", json={"prompt": "Transient history"})

    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload["response"] == "test response"
    assert recorder.user_message_calls
    assert llm.calls
    assert all(
        call.get("role") == "system" for call in llm.calls[-1]["context"]
    )


def test_steering_normal_generate_admission_and_history(app, recorder, monkeypatch):
    from flask import g
    from src.backend.server.routes import von_routes
    from src.backend.languagemodels.structured_tool_calling.types import LLMResponse

    model_contexts = []

    def generate_with_tools(*_args, **kwargs):
        model_contexts.append(kwargs['context'])
        return LLMResponse(text_response='Revised response')

    monkeypatch.setattr(app.config['TEST_LLM'], 'generate_with_tools', generate_with_tools, raising=False)
    original = von_routes.execute_adaptive_turn
    receipts = []

    def execute_with_incoming_steer(**kwargs):
        token = getattr(g, von_routes._TURN_ADMISSION_CONTEXT_KEY)
        assert token.queue_id and token.attempt_id
        with app.app_context(), app.test_client() as sender:
            with sender.session_transaction() as sess:
                sess['user_concept_id'] = '#V#test_user'
                sess['namespace'] = '#V#test_user'
            url = f'/von/api/chat_prompt_queue/{token.queue_id}/steering'
            response = sender.post(url, json={
                'attempt_id': token.attempt_id, 'submission_id': 'normal-route',
                'text': 'Use the revised scope',
            })
            assert response.status_code == 200
        result = original(**kwargs)
        with app.app_context(), app.test_client() as sender:
            with sender.session_transaction() as sess:
                sess['user_concept_id'] = '#V#test_user'
                sess['namespace'] = '#V#test_user'
            receipts.extend(sender.get(url).json['items'])
        return result

    monkeypatch.setattr(von_routes, 'execute_adaptive_turn', execute_with_incoming_steer)
    with app.test_client() as client:
        with client.session_transaction() as sess:
            sess['user_concept_id'] = '#V#test_user'
            sess['namespace'] = '#V#test_user'
        response = client.post('/von/generate', json={'prompt': 'Original scope'})
    assert response.status_code == 200
    assert response.json['response'] == 'Revised response'
    assert any(message.get('role') == 'user' and message.get('content') == 'Use the revised scope'
               for context in model_contexts for message in context)
    assert [entry['message']['content'] for entry in recorder.user_message_calls] == ['Original scope', 'Use the revised scope']
    assert receipts[0]['status'] == 'delivered'
