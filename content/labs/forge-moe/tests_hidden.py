import math

import numpy as np
from nc_test import assert_close, grad_check


def _oracle_softmax(row):
    m = max(row)
    e = [math.exp(v - m) for v in row]
    s = sum(e)
    return [v / s for v in e]


def _oracle_route(probs, k, renormalise):
    idx, gates = [], []
    for row in probs:
        order = sorted(range(len(row)), key=lambda i: (-row[i], i))[:k]
        g = [row[i] for i in order]
        if renormalise:
            s = sum(g)
            g = [v / s for v in g]
        idx.append(order)
        gates.append(g)
    return np.array(idx), np.array(gates)


def _oracle_dispatch(idx, n_experts, capacity):
    N, k = len(idx), len(idx[0])
    keep = [[False] * k for _ in range(N)]
    used = [0] * n_experts
    for j in range(k):
        for t in range(N):
            e = int(idx[t][j])
            if used[e] < capacity:
                used[e] += 1
                keep[t][j] = True
    return np.array(keep)


def _oracle_forward(params, x, k, cf, renormalise):
    """Plain loops over tokens and choices, independent of the vectorised layer."""
    N, d = x.shape
    E = params["Wr"].shape[1]
    probs = np.array([_oracle_softmax(list(x[t] @ params["Wr"])) for t in range(N)])
    idx, gates = _oracle_route(probs, k, renormalise)
    cap = math.ceil(cf * N * k / E)
    keep = _oracle_dispatch(idx, E, cap)
    y = np.zeros((N, d))
    for t in range(N):
        for j in range(k):
            if keep[t, j]:
                e = idx[t, j]
                y[t] += gates[t, j] * (np.tanh(x[t] @ params["W1"][e]) @ params["W2"][e])
    counts = np.bincount(idx.ravel(), minlength=E) / idx.size
    bal = E * float(np.sum(counts * probs.mean(axis=0)))
    return y, bal, keep


CONFIGS = [
    # d, E, h, k, cf, renormalise, seed, N
    (6, 4, 5, 2, 1.25, True, 0, 12),
    (6, 4, 5, 1, 1.0, True, 1, 10),
    (8, 8, 4, 2, 0.6, True, 2, 16),
    (5, 3, 6, 2, 0.75, False, 3, 9),
    (6, 4, 5, 1, 0.5, False, 4, 12),
    (4, 6, 3, 3, 1.0, True, 5, 8),
]


def test_softmax_matches_oracle_and_is_stable():
    rng = np.random.default_rng(0)
    z = rng.normal(size=(7, 5)) * 3
    assert_close(softmax_rows(z), [_oracle_softmax(list(r)) for r in z], rtol=1e-12)
    big = np.array([[1000.0, 999.0, -1000.0], [-800.0, -801.0, -799.0]])
    p = softmax_rows(big)
    assert np.all(np.isfinite(p))
    assert_close(p, [_oracle_softmax(list(r)) for r in big], rtol=1e-12)


def test_top_k_matches_oracle_with_ties():
    rng = np.random.default_rng(1)
    for k in (1, 2, 3):
        for ren in (True, False):
            # quantised probabilities create many exact ties
            raw = rng.integers(1, 4, size=(20, 6)).astype(float)
            probs = raw / raw.sum(axis=1, keepdims=True)
            idx, gates = top_k_route(probs, k, ren)
            want_idx, want_gates = _oracle_route(probs, k, ren)
            assert np.array_equal(np.asarray(idx), want_idx), f"k={k}: expert ids (ties go to the lower id)"
            assert_close(gates, want_gates, rtol=1e-12)


def test_top_k_rejects_bad_k():
    p = np.full((2, 3), 1 / 3)
    for k in (0, 4):
        try:
            top_k_route(p, k)
        except ValueError:
            continue
        raise AssertionError(f"k={k} should raise ValueError")


def test_capacity_values():
    cases = [((8, 4, 1.25, 1), 3), ((10, 4, 1.0, 2), 5), ((7, 3, 1.0, 1), 3), ((16, 8, 2.0, 2), 8), ((5, 4, 0.5, 1), 1), ((12, 4, 1.5, 2), 9)]
    for args, want in cases:
        assert expert_capacity(*args) == want, f"expert_capacity{args}"


def test_dispatch_matches_choice_major_oracle():
    rng = np.random.default_rng(2)
    for trial in range(40):
        E, k, N = int(rng.integers(2, 6)), int(rng.integers(1, 3)), int(rng.integers(3, 14))
        idx = np.array([rng.permutation(E)[:k] for _ in range(N)])
        cap = int(rng.integers(0, N))
        assert np.array_equal(np.asarray(dispatch(idx, E, cap), dtype=bool), _oracle_dispatch(idx, E, cap)), f"trial {trial}"


def test_first_choices_outrank_second_choices():
    # token 0's second choice (expert 1) must lose to token 1's first choice (expert 1)
    keep = np.asarray(dispatch(np.array([[0, 1], [1, 0]]), 2, 1), dtype=bool)
    assert keep.tolist() == [[True, False], [True, False]]


def test_balance_loss_matches_oracle():
    rng = np.random.default_rng(3)
    for k in (1, 2):
        probs = softmax_rows(rng.normal(size=(15, 5)) * 2)
        idx, _ = top_k_route(probs, k)
        f = np.bincount(np.asarray(idx).ravel(), minlength=5) / (15 * k)
        assert_close(balance_loss(probs, idx, 5), 5 * np.sum(f * probs.mean(axis=0)), rtol=1e-12)
    # perfectly uniform routing scores exactly 1
    probs = np.full((8, 4), 0.25)
    idx = np.array([[t % 4, (t + 1) % 4] for t in range(8)])
    assert_close(balance_loss(probs, idx, 4), 1.0, rtol=1e-12)
    # collapse onto one expert scores n_experts
    probs = np.tile([1.0, 0.0, 0.0, 0.0], (6, 1))
    assert_close(balance_loss(probs, np.zeros((6, 1), dtype=int), 4), 4.0, rtol=1e-12)


def test_balance_counts_choices_before_capacity_drop():
    m = MoELayer(4, 4, 3, k=1, capacity_factor=0.25, seed=7)
    x = np.random.default_rng(7).normal(size=(12, 4))
    probs, idx, _, keep = m.route(x)
    assert not np.all(keep), "this setting must drop tokens"
    f = np.bincount(np.asarray(idx).ravel(), minlength=4) / 12
    assert_close(balance_loss(probs, idx, 4), 4 * np.sum(f * np.asarray(probs).mean(axis=0)), rtol=1e-12)


def test_forward_matches_loop_oracle():
    for d, E, h, k, cf, ren, seed, N in CONFIGS:
        m = MoELayer(d, E, h, k=k, capacity_factor=cf, renormalise=ren, seed=seed)
        x = np.random.default_rng(100 + seed).normal(size=(N, d)) * 1.5
        want, _, keep = _oracle_forward(m.params, x, k, cf, ren)
        assert_close(m.forward(x), want, rtol=1e-10, atol=1e-12)
        assert_close(np.asarray(m.route(x)[3], dtype=bool), keep)


def test_dropped_tokens_get_zero_output():
    m = MoELayer(4, 2, 3, k=1, capacity_factor=0.25, seed=9)
    x = np.random.default_rng(9).normal(size=(8, 4))
    keep = np.asarray(m.route(x)[3], dtype=bool)
    y = m.forward(x)
    assert (~keep[:, 0]).sum() >= 4
    assert_close(y[~keep[:, 0]], np.zeros(((~keep[:, 0]).sum(), 4)))


def test_loss_value_and_no_mutation():
    for d, E, h, k, cf, ren, seed, N in CONFIGS[:4]:
        m = MoELayer(d, E, h, k=k, capacity_factor=cf, renormalise=ren, seed=seed)
        rng = np.random.default_rng(200 + seed)
        x, dy = rng.normal(size=(N, d)), rng.normal(size=(N, d))
        before = {key: v.copy() for key, v in m.params.items()}
        loss, grads = m.loss_and_grads(x, dy, alpha=0.2)
        y, bal, _ = _oracle_forward(before, x, k, cf, ren)
        assert_close(loss, np.sum(y * dy) + 0.2 * bal, rtol=1e-10)
        for key in before:
            assert np.array_equal(m.params[key], before[key]), f"loss_and_grads changed params[{key!r}]"
            assert np.asarray(grads[key]).shape == before[key].shape
        assert np.asarray(grads["x"]).shape == x.shape


def _check_all_grads(m, x, dy, alpha):
    _, grads = m.loss_and_grads(x, dy, alpha)
    for key in ("Wr", "W1", "W2"):
        base = m.params[key].copy()

        def f(v, key=key, base=base):
            m.params[key] = v
            out = m.loss_and_grads(x, dy, alpha)[0]
            m.params[key] = base
            return out

        grad_check(f, base, grads[key], tol=1e-6)
    grad_check(lambda v: m.loss_and_grads(v, dy, alpha)[0], x, grads["x"], tol=1e-6)


def test_finite_difference_gradients_every_config():
    for d, E, h, k, cf, ren, seed, N in CONFIGS:
        m = MoELayer(d, E, h, k=k, capacity_factor=cf, renormalise=ren, seed=seed)
        rng = np.random.default_rng(300 + seed)
        _check_all_grads(m, rng.normal(size=(N, d)), rng.normal(size=(N, d)), alpha=0.5)


def test_finite_difference_gradients_balance_only():
    # with dy = 0 only the balance term is left: its gradient must still reach Wr and x
    m = MoELayer(5, 4, 3, k=2, capacity_factor=1.0, seed=11)
    x = np.random.default_rng(11).normal(size=(9, 5))
    _, grads = m.loss_and_grads(x, np.zeros((9, 5)), alpha=1.0)
    assert np.linalg.norm(grads["Wr"]) > 1e-3
    _check_all_grads(m, x, np.zeros((9, 5)), alpha=1.0)


def test_top1_renormalised_router_learns_only_from_balance():
    m = MoELayer(5, 4, 3, k=1, capacity_factor=2.0, renormalise=True, seed=12)
    rng = np.random.default_rng(12)
    x, dy = rng.normal(size=(10, 5)), rng.normal(size=(10, 5))
    _, grads = m.loss_and_grads(x, dy, alpha=0.0)
    assert_close(grads["Wr"], np.zeros_like(m.params["Wr"]), atol=1e-12)
    _, grads = m.loss_and_grads(x, dy, alpha=0.5)
    assert np.linalg.norm(grads["Wr"]) > 1e-4


def test_large_inputs_stay_finite():
    m = MoELayer(4, 3, 3, k=2, seed=13)
    x = np.random.default_rng(13).normal(size=(6, 4)) * 1e3
    assert np.all(np.isfinite(m.forward(x)))
    loss, grads = m.loss_and_grads(x, np.ones((6, 4)), alpha=0.1)
    assert np.isfinite(loss) and all(np.all(np.isfinite(g)) for g in grads.values())
