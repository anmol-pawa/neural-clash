# Forge 24: Structured output

A model that writes prose for a person can be a little sloppy. A model that writes data for a program cannot be. When a ticket router expects `{"priority": "high", "minutes": 15}` and gets `Sure! It's high priority, about 15 min.`, the program downstream crashes, or worse, guesses. This Lab builds the guard that sits between the two: a **validator** that says exactly what is wrong with a reply, and a **validate-repair-retry loop** that sends those errors back to the model and tries again within a fixed budget.

There is no live model here. `ScriptedModel` is a **simulated** test double: it plays back a fixed list of replies and records every prompt it receives, so the tests can check what your loop fed back.

## Step 1: types, with Python's two traps

JSON has seven kinds of value: null, boolean, integer, number, string, array and object. Write `type_of` to name them. Python sets two traps:

- `True` is an `int` (bool is a subclass). Check bool **before** int, or a boolean will pass as an integer and `1` will look like a valid flag.
- `json.loads("4.0")` gives the float `4.0`. JSON Schema says a number with no fractional part is an integer, and in JavaScript `4.0` and `4` are the same value anyway. So a finite float with `is_integer()` is an "integer". A "number" field accepts integers too.

## Step 2: report every error, with a path

`validate` checks a small, documented subset of JSON Schema: `type`, `enum`, `minLength`/`maxLength`, `minimum`/`maximum` (inclusive), `items`, `minItems`/`maxItems`, `properties`, `required` and `additionalProperties`. Two design choices matter more than the keywords:

- **Collect every error, not just the first.** Each retry is a full model call. If the reply has three problems and you report one, you pay for three round trips instead of one.
- **Give each error a path** like `$.items[1].qty`. "Expected integer" helps nobody; `$.items[1].qty: expected integer, got number` tells the model exactly what to change.

If the type itself is wrong, report that one error and stop: checking the length of something that is not an array only adds noise. `required` means *present*. A field whose value is `0`, `false` or `""` is present, and checking truthiness instead is a classic bug. `additionalProperties: false` catches the field the model invented or misspelt (`Priority` next to `priority`).

## Step 3: parse strictly

`parse_reply` strips one code fence around the whole reply (models often wrap JSON in a markdown code fence labelled `json`, which is harmless), then parses. Python's `json.loads` has a third trap: by default it accepts `NaN`, `Infinity` and `-Infinity`, which are **not** JSON. Your service would accept them, and the next service, written in another language, would choke. Pass a `parse_constant` that raises. Tell the two failure kinds apart: a *parse* failure (not JSON at all) and a *schema* failure (JSON, but the wrong shape). They need different fixes, and in production you would count them separately.

Only strip a fence that wraps the **whole** reply. Digging a JSON block out of a chatty answer feels helpful, but it hides the fact that the model ignored "reply with JSON only", and the chatter may contain something you needed to see.

## Step 4: the repair prompt

On a failure, the next prompt is the original prompt plus the rejected reply and the error list. The rejected reply is **untrusted text**: it came out of a model that may have read a hostile document. Escape it before you quote it, so a reply containing `</previous>` cannot close the block and pose as instructions. Escaping makes the boundary unambiguous. It reduces injection risk but does not remove it (Safety Sanctum goes further).

Build every repair prompt from the **original** prompt, not from the last repair prompt. Otherwise the prompt grows with each retry, you pay for every stale error again, and the model sees a pile of complaints about replies it has already replaced.

## Step 5: the loop and its budget

`generate_structured` calls the model at most `max_attempts` times, stops at the first valid reply and returns the **parsed** value (callers should never parse twice). If each attempt independently succeeds with probability p, then with a cap of k attempts:

- P(success) = 1 - (1 - p)^k, because all k attempts must fail for the loop to fail;
- expected calls = 1 + (1 - p) + ... + (1 - p)^(k-1) = (1 - (1 - p)^k) / p, because attempt i+1 happens only if the first i all failed.

Adding probabilities (k × p) is wrong: the events overlap. Using 1/p ignores the cap. `attempts_for_target` turns the formula around: the smallest k that reaches a target success rate. Real retries are not independent (a model that misunderstands the schema tends to keep misunderstanding it), so treat these numbers as an optimistic bound and measure the real retry rate.

## Where this sits in real systems

As of December 2026, the major hosted model APIs offer a structured-output or strict tool-calling mode that constrains decoding to a JSON Schema, and open inference servers can do the same by compiling the schema into a grammar. Each supports a different subset of JSON Schema. Constrained decoding guarantees the *shape*. It does not guarantee the *content*: a truncated reply, a refusal, a valid enum value that is simply the wrong answer, or a number outside a business rule the schema could not express all still get through. So production code still validates, still distinguishes failure kinds, still caps retries and still logs every failure for the eval set. This Lab's validator is the part you keep whichever mode you use.

The Prompt Plaza solver (`lib/solvers/prompting.ts`) implements the same validator and retry maths, and a test checks that this Lab agrees with it. There are no differentiable operations here, so there are no gradient checks.

Further reading: the JSON Schema specification (json-schema.org), and your model provider's current documentation on structured outputs and tool calling.
