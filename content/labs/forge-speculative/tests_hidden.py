import itertools
import math

import numpy as np
from nc_test import assert_close


def _dirichlet(rng, v, zeros=0):
    p = rng.gamma(0.7, size=v)
    if zeros:
        p[rng.choice(v, size=zeros, replace=False)] = 0.0
    return p / p.sum()


def _raises(fn, *args):
    try:
        fn(*args)
    except ValueError:
        return True
    return False


def test_acceptance_rate_matches_a_loop():
    assert_close(acceptance_rate([0.5, 0.3, 0.2], [0.5, 0.3, 0.2]), 1.0)
    assert_close(acceptance_rate([1.0, 0.0], [0.0, 1.0]), 0.0)
    rng = np.random.default_rng(0)
    for _ in range(20):
        p, q = _dirichlet(rng, 6), _dirichlet(rng, 6)
        want = sum(min(a, b) for a, b in zip(p, q))
        assert_close(acceptance_rate(p, q), want, rtol=1e-12)
        tv = 0.5 * sum(abs(a - b) for a, b in zip(p, q))
        assert_close(acceptance_rate(p, q), 1 - tv, rtol=1e-12, msg="acceptance = 1 - total variation")


def test_distributions_are_validated():
    good = [0.5, 0.5]
    bad = [[0.7, 0.7], [1.2, -0.2], [float("nan"), 1.0], [0.5, 0.25, 0.25]]
    for b in bad:
        for fn in (acceptance_rate, residual, output_law):
            assert _raises(fn, b, good), f"{fn.__name__} must raise ValueError for p={b}"
            assert _raises(fn, good, b), f"{fn.__name__} must raise ValueError for q={b}"


def test_residual_values_and_edge_case():
    rng = np.random.default_rng(1)
    for _ in range(20):
        p, q = _dirichlet(rng, 5), _dirichlet(rng, 5)
        r = np.asarray(residual(p, q), dtype=float)
        raw = np.array([max(0.0, a - b) for a, b in zip(p, q)])
        assert_close(r, raw / raw.sum(), rtol=1e-12)
        assert np.all(r[q >= p] == 0.0), "the residual is zero wherever the draft already covers the target"
    p = np.array([0.25, 0.75])
    assert_close(residual(p, p.copy()), p, msg="when p == q there is nothing left over: return p")


def test_output_law_equals_target_everywhere():
    rng = np.random.default_rng(2)
    for k in range(40):
        p = _dirichlet(rng, 7, zeros=k % 3)
        q = _dirichlet(rng, 7, zeros=(k // 3) % 3)
        assert_close(output_law(p, q), p, rtol=1e-12, atol=1e-12, msg="speculative sampling must be lossless")


def test_verify_threshold_is_p_over_q():
    p, q = [0.3, 0.7], [0.5, 0.5]
    assert verify_token(p, q, 0, 0.59, 0.1) == (0, True)
    assert verify_token(p, q, 0, 0.61, 0.1) == (1, False)
    assert verify_token(p, q, 1, 0.999, 0.1) == (1, True), "p/q above 1 means the draft is always kept"
    assert verify_token([0.6, 0.4], [0.2, 0.8], 1, 0.6, 0.99) == (0, False), "a rejection resamples from the residual"


def test_verify_rejects_impossible_draft():
    assert _raises(verify_token, [0.5, 0.5], [1.0, 0.0], 1, 0.1, 0.1), "q[drafted] == 0 is impossible: raise ValueError"


def _grid_law(p, q, n=60):
    v = len(p)
    law = np.zeros(v)
    grid = (np.arange(n) + 0.5) / n
    for x in range(v):
        if q[x] == 0:
            continue
        for u in grid:
            for ur in grid:
                tok, _ = verify_token(p, q, x, u, ur)
                law[tok] += q[x] / (n * n)
    return law


def test_verify_token_output_law_by_integration():
    # integrate the player's own verify_token over (u, u_res) on a grid: the emitted law must be the target
    cases = [([0.1, 0.6, 0.3], [0.5, 0.25, 0.25]), ([0.7, 0.2, 0.1], [0.1, 0.1, 0.8]), ([0.0, 0.5, 0.5], [0.6, 0.4, 0.0])]
    for p, q in cases:
        law = _grid_law(np.array(p), np.array(q))
        assert np.max(np.abs(law - np.array(p))) < 0.03, f"p={p}, q={q}: verify_token emits {np.round(law, 3).tolist()}"


def test_greedy_case_keeps_only_matching_argmax():
    p, q = [0.0, 1.0, 0.0], [1.0, 0.0, 0.0]
    assert verify_token(p, q, 0, 0.0, 0.5) == (1, False), "with one-hot target and draft, a mismatch emits the target token"
    assert verify_token(p, p, 1, 0.999, 0.5) == (1, True)


def test_round_stops_at_first_rejection():
    p_rows = [[0.9, 0.1], [0.05, 0.95], [0.5, 0.5], [0.5, 0.5]]
    q_rows = [[0.5, 0.5], [0.9, 0.1], [0.5, 0.5]]
    tokens, n_acc = speculative_round(p_rows, q_rows, [0, 0, 1], [0.1, 0.5, 0.0], 0.3, 0.0)
    assert (list(tokens), n_acc) == ([0, 1], 1), f"got {tokens}, {n_acc}: verify left to right and stop at the first rejection"


def test_round_bonus_token_comes_from_the_target():
    p_rows = [[0.5, 0.5, 0.0], [0.0, 0.5, 0.5], [0.0, 0.0, 1.0]]
    q_rows = [[0.5, 0.5, 0.0], [0.0, 0.5, 0.5]]
    tokens, n_acc = speculative_round(p_rows, q_rows, [1, 2], [0.2, 0.7], 0.0, 0.4)
    assert (list(tokens), n_acc) == ([1, 2, 2], 2), f"got {tokens}, {n_acc}: all kept, so add a bonus from p_rows[gamma]"


def test_round_validates_lengths():
    assert _raises(speculative_round, [[1.0]], [[1.0]], [0], [0.1], 0.1, 0.1), "need gamma + 1 target rows"
    assert _raises(speculative_round, [[1.0], [1.0]], [[1.0]], [0], [0.1, 0.2], 0.1, 0.1), "need gamma uniforms"


V = 3
_TARGET = np.array([[0.6, 0.3, 0.1], [0.1, 0.2, 0.7], [0.3, 0.4, 0.3]])
_DRAFT = np.array([0.2, 0.5, 0.3])


def _target(ctx):
    return _TARGET[ctx[-1]]


def _draft(ctx):
    return _DRAFT


def _exact_law(prefix, n):
    law = {}
    for seq in itertools.product(range(V), repeat=n):
        prob, last = 1.0, prefix[-1]
        for t in seq:
            prob *= _TARGET[last][t]
            last = t
        law[seq] = prob
    return law


def test_decode_output_law_matches_the_target_model():
    for gamma, seed in ((1, 3), (3, 4)):
        rng = np.random.default_rng(seed)
        runs, n = 5000, 3
        counts = {}
        for _ in range(runs):
            seq, _ = speculative_decode(_target, _draft, [0], gamma, n, rng)
            counts[tuple(seq)] = counts.get(tuple(seq), 0) + 1
        exact = _exact_law([0], n)
        tv = 0.5 * sum(abs(counts.get(s, 0) / runs - pr) for s, pr in exact.items())
        assert tv < 0.045, f"gamma={gamma}: sequences differ from sampling the target directly (TV {tv:.3f})"


def test_decode_count_and_rounds():
    rng = np.random.default_rng(5)
    seq, rounds = speculative_decode(_target, _target, [0], 3, 10, rng)
    assert len(seq) == 10 and all(0 <= t < V for t in seq)
    assert rounds == 3, f"a draft identical to the target is always kept: 10 tokens in ceil(10 / 4) = 3 rounds, got {rounds}"
    assert _raises(speculative_decode, _target, _draft, [0], 0, 5, rng)


def test_tokens_per_round_matches_the_formula():
    p, q = np.array([0.5, 0.3, 0.2]), np.array([0.3, 0.3, 0.4])
    alpha = float(np.minimum(p, q).sum())
    rng = np.random.default_rng(6)
    seq, rounds = speculative_decode(lambda c: p, lambda c: q, [0], 4, 4000, rng)
    measured = len(seq) / rounds
    assert abs(measured - expected_tokens(alpha, 4)) / expected_tokens(alpha, 4) < 0.04, (
        f"measured {measured:.3f} tokens per target pass, formula {expected_tokens(alpha, 4):.3f}")


def test_expected_tokens_values():
    assert_close(expected_tokens(0.0, 5), 1.0)
    assert_close(expected_tokens(1.0, 5), 6.0)
    for a in (0.3, 0.75, 0.95):
        for g in (1, 4, 7):
            assert_close(expected_tokens(a, g), sum(a ** i for i in range(g + 1)), rtol=1e-12)
    for bad in ((1.2, 3), (-0.1, 3), (0.5, -1), (0.5, 2.5)):
        assert _raises(expected_tokens, *bad), f"expected_tokens{bad} must raise ValueError"


def test_speedup_and_optimal_gamma():
    assert_close(speedup(0.8, 4, 0.05), 3.3616 / 1.2)
    for a, c in ((0.9, 0.05), (0.8, 0.1), (0.6, 0.2), (0.5, 0.02), (0.95, 0.0)):
        sp = [sum(a ** i for i in range(g + 1)) / (g * c + 1) for g in range(1, 17)]
        g_best = 1 + max(range(16), key=lambda i: (sp[i] > max(sp) - 1e-12, -i))
        g, s = optimal_gamma(a, c)
        assert g == g_best and math.isclose(s, sp[g_best - 1], rel_tol=1e-12), f"alpha={a}, c={c}: got gamma {g}"
    g, s = optimal_gamma(0.3, 0.5)
    assert g == 1 and s < 1, "a poor draft that costs half a target pass makes decoding slower"
