import numpy as np
from nc_test import assert_close, grad_check


def test_scale_and_param_count():
    assert_close(lora_scale(16, 8), 2.0)
    assert_close(lora_scale(16, 16, rslora=True), 4.0)
    assert lora_param_count(512, 512, 8) == 8192


def test_starts_equal_to_the_base_layer():
    W = init_base(4, 3, seed=0)
    layer = LoRALinear(W, r=2, alpha=4)
    x = np.random.default_rng(0).normal(size=(5, 4))
    assert_close(layer.forward(x), x @ W.T)
    assert np.all(layer.B == 0)


def test_gradient_of_B():
    layer = LoRALinear(init_base(4, 3, seed=1), r=2, alpha=3)
    layer.B = np.random.default_rng(2).normal(size=(3, 2))
    x = np.random.default_rng(3).normal(size=(5, 4))
    gy = np.random.default_rng(4).normal(size=(5, 3))
    grads = layer.backward(x, gy)
    base = layer.B.copy()

    def f(v):
        layer.B = v
        out = float(np.sum(layer.forward(x) * gy))
        layer.B = base
        return out

    grad_check(f, base, grads["B"])


def test_merge_keeps_the_output():
    layer = LoRALinear(init_base(4, 3, seed=1), r=2, alpha=3)
    layer.B = np.random.default_rng(2).normal(size=(3, 2))
    x = np.random.default_rng(3).normal(size=(5, 4))
    before = layer.forward(x)
    layer.merge()
    assert_close(layer.forward(x), before)
