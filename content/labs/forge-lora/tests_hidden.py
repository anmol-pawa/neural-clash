import math

import numpy as np
from nc_test import assert_close, grad_check

CONFIGS = [
    # d_in, d_out, r, alpha, rslora, seed, n
    (6, 5, 2, 4.0, False, 0, 7),
    (8, 3, 3, 6.0, True, 1, 4),
    (5, 7, 1, 2.5, False, 2, 6),
    (4, 4, 4, 1.0, True, 3, 5),
]


def _layer(d_in, d_out, r, alpha, rslora, seed, n, trained=True):
    """A layer whose B is non-zero (as after some training), plus inputs and an upstream gradient."""
    layer = LoRALinear(init_base(d_in, d_out, seed), r, alpha, rslora=rslora, seed=seed + 10)
    rng = np.random.default_rng(seed + 20)
    if trained:
        layer.B = rng.normal(size=(d_out, r))
    x = rng.normal(size=(n, d_in))
    gy = rng.normal(size=(n, d_out))
    return layer, x, gy


def _oracle_forward(W, A, B, scale, x):
    """Plain loops: y[t, o] = sum_i W[o, i] x[t, i] + scale * sum_j B[o, j] sum_i A[j, i] x[t, i]."""
    n, d_in = x.shape
    d_out, r = B.shape
    y = np.zeros((n, d_out))
    for t in range(n):
        h = [sum(A[j, i] * x[t, i] for i in range(d_in)) for j in range(r)]
        for o in range(d_out):
            y[t, o] = sum(W[o, i] * x[t, i] for i in range(d_in)) + scale * sum(B[o, j] * h[j] for j in range(r))
    return y


def test_scale_lora_and_rslora():
    for alpha, r in [(16, 8), (32, 16), (8, 1), (5, 4)]:
        assert_close(lora_scale(alpha, r), alpha / r, rtol=1e-14)
        assert_close(lora_scale(alpha, r, rslora=True), alpha / math.sqrt(r), rtol=1e-14)
    for bad in (0, -2):
        try:
            lora_scale(8, bad)
        except ValueError:
            continue
        raise AssertionError(f"lora_scale accepted rank {bad}")


def test_param_count_is_small():
    assert lora_param_count(4096, 4096, 8) == 65536
    assert lora_param_count(4096, 11008, 16) == 16 * (4096 + 11008)
    assert lora_param_count(4096, 4096, 8) / (4096 * 4096) < 0.004
    layer = LoRALinear(init_base(6, 5), r=2, alpha=4)
    assert lora_param_count(6, 5, 2) == layer.A.size + layer.B.size


def test_init_shapes_and_b_is_zero():
    for d_in, d_out, r, alpha, rslora, seed, n in CONFIGS:
        W = init_base(d_in, d_out, seed)
        layer = LoRALinear(W, r, alpha, rslora=rslora, seed=seed)
        assert layer.A.shape == (r, d_in) and layer.B.shape == (d_out, r)
        assert np.all(layer.B == 0), "B must start at zero"
        assert_close(layer.A, np.random.default_rng(seed).normal(size=(r, d_in)) / np.sqrt(d_in), rtol=1e-12)
        assert_close(layer.scale, alpha / math.sqrt(r) if rslora else alpha / r, rtol=1e-14)
        x = np.random.default_rng(seed).normal(size=(n, d_in))
        assert_close(layer.forward(x), x @ W.T, rtol=1e-12, atol=1e-14, msg="at init the adapter must change nothing")


def test_rank_bounds_raise():
    W = init_base(4, 3)
    for r in (0, 4):
        try:
            LoRALinear(W, r, 1.0)
        except ValueError:
            continue
        raise AssertionError(f"LoRALinear accepted rank {r} for a 3x4 weight")


def test_forward_matches_loop_oracle():
    for cfg in CONFIGS:
        layer, x, _ = _layer(*cfg)
        assert_close(layer.forward(x), _oracle_forward(layer.W, layer.A, layer.B, layer.scale, x), rtol=1e-11)


def test_delta_value_and_rank():
    for cfg in CONFIGS:
        layer, _, _ = _layer(*cfg)
        assert_close(layer.delta(), layer.scale * layer.B @ layer.A, rtol=1e-12)
        assert np.linalg.matrix_rank(layer.delta()) <= layer.r


def _check_param(layer, x, gy, name, analytic):
    base = getattr(layer, name).copy()

    def f(v):
        setattr(layer, name, v)
        out = float(np.sum(layer.forward(x) * gy))
        setattr(layer, name, base)
        return out

    grad_check(f, base, analytic)


def test_gradients_match_finite_differences():
    for cfg in CONFIGS:
        layer, x, gy = _layer(*cfg)
        g = layer.backward(x, gy)
        _check_param(layer, x, gy, "A", g["A"])
        _check_param(layer, x, gy, "B", g["B"])
        grad_check(lambda v: float(np.sum(layer.forward(v) * gy)), x, g["x"])


def test_no_gradient_for_the_frozen_base():
    layer, x, gy = _layer(*CONFIGS[0])
    g = layer.backward(x, gy)
    assert set(g) == {"A", "B", "x"}, f"backward returned keys {sorted(g)}; W is frozen and gets no gradient"


def test_first_step_moves_only_b():
    layer, x, gy = _layer(*CONFIGS[0], trained=False)
    g = layer.backward(x, gy)
    assert np.all(g["A"] == 0), "with B = 0, dA = scale (gy B)^T x is exactly zero"
    assert np.linalg.norm(g["B"]) > 1e-3, "dB must be non-zero at init, or the adapter can never start learning"
    _check_param(layer, x, gy, "B", g["B"])


def test_training_never_touches_w():
    layer, x, gy = _layer(*CONFIGS[1], trained=False)
    W0 = layer.W.copy()
    for _ in range(5):
        layer.step(layer.backward(x, gy), 0.1)
    assert np.array_equal(layer.W, W0), "W changed during training"
    assert np.linalg.norm(layer.B) > 0


def test_merge_unmerge_round_trip():
    for cfg in CONFIGS:
        layer, x, gy = _layer(*cfg)
        W0 = layer.W.copy()
        y = layer.forward(x)
        g = layer.backward(x, gy)
        layer.merge()
        assert layer.merged
        assert_close(layer.W, W0 + layer.scale * layer.B @ layer.A, rtol=1e-12)
        assert_close(layer.forward(x), y, rtol=1e-11)
        gm = layer.backward(x, gy)
        for k in ("A", "B", "x"):
            assert_close(gm[k], g[k], rtol=1e-11, msg=f"merged d{k}")
        layer.merge()
        assert_close(layer.forward(x), y, rtol=1e-11, msg="a second merge must change nothing")
        layer.unmerge()
        assert not layer.merged
        assert_close(layer.W, W0, rtol=1e-12, atol=1e-14)
        layer.unmerge()
        assert_close(layer.W, W0, rtol=1e-12, atol=1e-14, msg="unmerge on an unmerged layer must change nothing")


def test_merge_leaves_the_callers_weight_alone():
    W = init_base(5, 4, seed=8)
    saved = W.copy()
    layer = LoRALinear(W, 2, 3.0, seed=1)
    layer.B = np.ones((4, 2))
    layer.merge()
    assert np.array_equal(W, saved), "merge changed the array passed in: copy W in __init__"


def test_step_refuses_while_merged():
    layer, x, gy = _layer(*CONFIGS[2])
    layer.merge()
    try:
        layer.step(layer.backward(x, gy), 0.1)
    except RuntimeError:
        return
    raise AssertionError("step trained a merged layer")


def _fit(D, r, iters=1500, lr=0.2):
    d_out, d_in = D.shape
    W0 = init_base(d_in, d_out, 3)
    layer = LoRALinear(W0, r, 2.0, seed=1)
    X = np.eye(d_in)  # loss = 0.5 ||W0 + delta - (W0 + D)||_F^2
    target = X @ (W0 + D).T
    for _ in range(iters):
        gy = layer.forward(X) - target
        layer.step(layer.backward(X, gy), lr)
    gy = layer.forward(X) - target
    return 0.5 * float(np.sum(gy**2)), layer, W0


def test_low_rank_target_is_learned_exactly():
    rng = np.random.default_rng(7)
    D = 0.4 * rng.normal(size=(5, 2)) @ rng.normal(size=(2, 6))
    loss, layer, W0 = _fit(D, 2)
    assert loss < 1e-12, f"a rank-2 adapter should fit a rank-2 change, loss {loss:.3g}"
    assert np.array_equal(layer.W, W0)


def test_full_rank_target_stops_at_the_best_rank_r_fit():
    D = 0.5 * np.random.default_rng(7).normal(size=(5, 6))
    tail = np.linalg.svd(D, compute_uv=False)
    for r in (1, 2, 3):
        bound = 0.5 * float(np.sum(tail[r:] ** 2))  # Eckart-Young: the best rank-r approximation's error
        loss, _, _ = _fit(D, r)
        assert loss >= bound * (1 - 1e-9), "beat the Eckart-Young bound: the update cannot have rank <= r"
        assert_close(loss, bound, rtol=1e-6)
