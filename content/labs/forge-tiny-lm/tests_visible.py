import numpy as np
from nc_test import assert_close, grad_check


def test_windows_small_case():
    X, y = make_windows([4, 5, 6], 2)
    assert np.array_equal(X, [[0, 0], [0, 4], [4, 5]])
    assert np.array_equal(y, [4, 5, 6])


def test_untrained_shapes_and_uniform_loss():
    m = TinyLM(30, 3, 4, 8, seed=0)
    X, y = make_windows(encode("the fox"), 3)
    assert np.asarray(m.forward(X)).shape == (7, 30)
    for k in m.params:
        m.params[k] = np.zeros_like(m.params[k])
    assert_close(m.loss(X, y), np.log(30))
    assert_close(perplexity(m, encode("the fox")), 30.0)


def test_output_bias_gradient():
    m = TinyLM(6, 2, 2, 3, seed=1)
    X, y = np.array([[1, 2], [3, 3]]), np.array([0, 5])
    _, grads = m.loss_and_grads(X, y)
    base = m.params["b2"].copy()

    def f(v):
        m.params["b2"] = v
        out = m.loss(X, y)
        m.params["b2"] = base
        return out

    grad_check(f, base, grads["b2"])


def test_training_lowers_the_loss():
    m = TinyLM(30, 3, 4, 16, seed=0)
    losses = train(m, encode("the ember fox carried the bell. " * 8), 60, batch_size=32, lr=0.03, seed=0)
    assert len(losses) == 60 and losses[-1] < losses[0] - 0.5
