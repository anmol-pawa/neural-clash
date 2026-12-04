import numpy as np
from nc_test import assert_close, grad_check


def test_softmax_and_top2_gates():
    p = softmax_rows([[2.0, 1.0, 0.0, 1.0]])
    assert_close(p.sum(), 1.0)
    idx, gates = top_k_route(p, 2)
    assert np.asarray(idx).tolist() == [[0, 1]]  # experts 1 and 3 tie: the lower id wins
    assert_close(np.asarray(gates).sum(), 1.0)
    _, raw = top_k_route(p, 2, renormalise=False)
    assert_close(raw, p[:, [0, 1]])


def test_capacity_and_dispatch():
    assert expert_capacity(8, 4, 1.25, 1) == 3
    idx = np.array([[0], [0], [0], [1]])
    assert np.asarray(dispatch(idx, 2, 2), dtype=bool).ravel().tolist() == [True, True, False, True]


def test_balance_loss_uniform_is_one():
    probs = np.full((4, 2), 0.5)
    assert_close(balance_loss(probs, np.array([[0], [1], [0], [1]]), 2), 1.0)


def test_forward_shape_and_expert_gradient():
    m = MoELayer(4, 3, 5, k=2, seed=0)
    x = np.random.default_rng(0).normal(size=(6, 4))
    dy = np.random.default_rng(1).normal(size=(6, 4))
    assert np.asarray(m.forward(x)).shape == (6, 4)
    _, grads = m.loss_and_grads(x, dy, alpha=0.0)
    base = m.params["W2"].copy()

    def f(v):
        m.params["W2"] = v
        out = m.loss_and_grads(x, dy, 0.0)[0]
        m.params["W2"] = base
        return out

    grad_check(f, base, grads["W2"])
