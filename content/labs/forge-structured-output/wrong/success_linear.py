"""Reference solution for Forge 24: structured output (schema validation and the validate-repair-retry loop)."""
import json
import math
import re


class ScriptedModel:
    """A SIMULATED model (a test double, not an LLM): reply i is outputs[i]; after the script runs out it repeats the
    last reply. It records every prompt it was sent, so tests can check what the retry loop fed back. Given."""

    def __init__(self, outputs):
        if not outputs:
            raise ValueError("a scripted model needs at least one output")
        self.outputs = list(outputs)
        self.prompts = []

    def __call__(self, prompt):
        self.prompts.append(prompt)
        return self.outputs[min(len(self.prompts) - 1, len(self.outputs) - 1)]


def _reject_constant(name):
    raise ValueError(f"{name} is not valid JSON")


def type_of(value):
    """The JSON type name of a parsed value: null, boolean, integer, number, string, array or object.

    bool is checked before int (in Python, True is an int). A float with no fractional part counts as an integer,
    as in JSON Schema (and as in JavaScript, where 2.0 and 2 are the same value)."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "integer" if math.isfinite(value) and value.is_integer() else "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    raise TypeError(f"not a JSON value: {type(value).__name__}")


def validate(value, schema, path="$"):
    """Every error in `value` against the schema, as 'path: message' strings, in document order ([] means valid).

    The schema is a dict in a JSON-Schema subset. "type" is one of null, boolean, integer, number, string, array,
    object ("number" also accepts integers). Wrong type: return just [f"{path}: expected {want}, got {actual}"] and
    stop. Otherwise collect, in this order:
      string:  enum -> "must be one of a|b|c"; minLength -> "shorter than N"; maxLength -> "longer than N"
      number/integer: minimum -> "below minimum N"; maximum -> "above maximum N"
      array:   minItems -> "fewer than N items"; maxItems -> "more than N items"; then each item against "items"
               at path f"{path}[{i}]"
      object:  each key in "required" that is missing -> f"{path}.{key}: required"; then each key of the value in
               order: validate it against "properties"[key] at f"{path}.{key}", or, if it has no property schema and
               "additionalProperties" is False, f"{path}.{key}: not allowed"
    The root path is "$"; N is printed as Python prints the schema's number."""
    t = type_of(value)
    want = schema["type"]
    if not (t == want or (want == "number" and t == "integer")):
        return [f"{path}: expected {want}, got {t}"]
    errors = []
    if want == "string":
        if "enum" in schema and value not in schema["enum"]:
            errors.append(f"{path}: must be one of {'|'.join(schema['enum'])}")
        if "minLength" in schema and len(value) < schema["minLength"]:
            errors.append(f"{path}: shorter than {schema['minLength']}")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errors.append(f"{path}: longer than {schema['maxLength']}")
    elif want in ("number", "integer"):
        if "minimum" in schema and value < schema["minimum"]:
            errors.append(f"{path}: below minimum {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            errors.append(f"{path}: above maximum {schema['maximum']}")
    elif want == "array":
        if "minItems" in schema and len(value) < schema["minItems"]:
            errors.append(f"{path}: fewer than {schema['minItems']} items")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errors.append(f"{path}: more than {schema['maxItems']} items")
        if "items" in schema:
            for i, item in enumerate(value):
                errors.extend(validate(item, schema["items"], f"{path}[{i}]"))
    elif want == "object":
        for key in schema.get("required", []):
            if key not in value:
                errors.append(f"{path}.{key}: required")
        props = schema.get("properties", {})
        for key, item in value.items():
            if key in props:
                errors.extend(validate(item, props[key], f"{path}.{key}"))
            elif schema.get("additionalProperties", True) is False:
                errors.append(f"{path}.{key}: not allowed")
    return errors


def strip_fence(raw):
    """Remove one surrounding markdown code fence (```json ... ```); otherwise return raw stripped."""
    m = re.fullmatch(r"```[a-zA-Z]*\n([\s\S]*?)\n?```", raw.strip())
    return m.group(1) if m else raw.strip()


def parse_reply(raw, schema):
    """Parse and validate one reply. Returns (value, failure, errors): failure is None when valid, "parse" when the
    text is not strict JSON, "schema" when it parses but breaks the schema.

    Strip one code fence first. Python's json.loads accepts NaN, Infinity and -Infinity, which are not JSON: pass a
    parse_constant that raises ValueError. On a parse failure return (None, "parse", ["$: not valid JSON (<reason>)"]);
    on a schema failure return (value, "schema", errors); when valid return (value, None, [])."""
    try:
        value = json.loads(strip_fence(raw), parse_constant=_reject_constant)
    except ValueError as e:
        return None, "parse", [f"$: not valid JSON ({e})"]
    errors = validate(value, schema)
    return (value, None, []) if not errors else (value, "schema", errors)


def escape_untrusted(text):
    """Escape &, < and > so quoted text cannot close or open a tag."""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def repair_prompt(prompt, raw, errors):
    """The prompt for the next attempt: the original prompt, the failed reply (escaped, inside <previous> tags) and
    every error on its own '- ' line."""
    lines = [prompt, "", "Your previous reply was rejected.", "<previous>", escape_untrusted(raw), "</previous>", "Errors:"]
    lines += [f"- {e}" for e in errors]
    lines.append("Reply again with only the corrected JSON.")
    return "\n".join(lines)


def generate_structured(model, prompt, schema, max_attempts):
    """Call model(prompt) up to max_attempts times. After a failure, the next call gets repair_prompt(prompt, reply,
    errors), always built from the ORIGINAL prompt so it does not grow with every retry. Returns a dict with
    ok, value (the parsed value, or None), and attempts: a list of (raw, failure, errors) tuples."""
    if not isinstance(max_attempts, int) or isinstance(max_attempts, bool) or max_attempts < 1:
        raise ValueError("max_attempts must be a positive integer")
    attempts = []
    current = prompt
    for _ in range(max_attempts):
        raw = model(current)
        value, failure, errors = parse_reply(raw, schema)
        attempts.append((raw, failure, errors))
        if failure is None:
            return {"ok": True, "value": value, "attempts": attempts}
        current = repair_prompt(prompt, raw, errors)
    return {"ok": False, "value": None, "attempts": attempts}


def retry_stats(p, k):
    """For independent attempts that each succeed with probability p, capped at k attempts:
    (P(success) = 1 - (1-p)^k, expected calls = (1 - (1-p)^k) / p, or k when p = 0)."""
    if not 0 <= p <= 1:
        raise ValueError("p must be in [0, 1]")
    if not isinstance(k, int) or k < 1:
        raise ValueError("k must be a positive integer")
    fail = (1 - p) ** k
    return min(1.0, k * p), (k if p == 0 else (1 - fail) / p)


def attempts_for_target(p, target):
    """The smallest k with 1 - (1-p)^k >= target (p in (0, 1], target in (0, 1))."""
    if not 0 < p <= 1:
        raise ValueError("p must be in (0, 1]")
    if not 0 < target < 1:
        raise ValueError("target must be in (0, 1)")
    if p == 1:
        return 1
    k = max(1, math.ceil(math.log(1 - target) / math.log(1 - p) - 1e-12))
    while 1 - (1 - p) ** k < target:
        k += 1
    while k > 1 and 1 - (1 - p) ** (k - 1) >= target:
        k -= 1
    return k
