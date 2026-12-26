"""Opaque pagination tokens have one wire representation."""

import pytest

from src.backend.services.opaque_cursor_service import (
    OpaqueCursorError,
    decode_opaque_cursor,
    encode_opaque_cursor,
)


def test_cursor_round_trip_requires_canonical_encoding():
    payload = {"offset": 7}
    token = encode_opaque_cursor(purpose="test", payload=payload)
    assert decode_opaque_cursor(cursor=token, purpose="test") == payload
    for malformed in (token + "=", token + "!", "Ā" + token):
        with pytest.raises(OpaqueCursorError):
            decode_opaque_cursor(cursor=malformed, purpose="test")
