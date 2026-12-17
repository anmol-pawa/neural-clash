from nc_test import assert_close

TICKET = {
    "type": "object",
    "properties": {
        "priority": {"type": "string", "enum": ["low", "high"]},
        "minutes": {"type": "integer", "minimum": 0},
    },
    "required": ["priority", "minutes"],
    "additionalProperties": False,
}


def test_valid_ticket_has_no_errors():
    assert validate({"priority": "high", "minutes": 15}, TICKET) == []


def test_errors_carry_paths():
    assert validate({"priority": "urgent", "minutes": -5}, TICKET) == [
        "$.priority: must be one of low|high",
        "$.minutes: below minimum 0",
    ]


def test_parse_reply_strips_a_fence():
    value, failure, errors = parse_reply('```json\n{"priority": "low", "minutes": 3}\n```', TICKET)
    assert (value, failure, errors) == ({"priority": "low", "minutes": 3}, None, [])


def test_retry_recovers_on_second_attempt():
    model = ScriptedModel(['{"priority": "high"}', '{"priority": "high", "minutes": 2}'])
    out = generate_structured(model, "File a ticket.", TICKET, 3)
    assert out["ok"] and out["value"] == {"priority": "high", "minutes": 2}
    assert [a[1] for a in out["attempts"]] == ["schema", None]
    assert "- $.minutes: required" in model.prompts[1], "the second prompt must quote the error"


def test_retry_stats():
    success, calls = retry_stats(0.6, 3)
    assert_close(success, 0.936)
    assert_close(calls, 1.56)
