import numpy as np
from nc_test import assert_close, grad_check


def test_absmax_int8():
    q, scale = absmax_quantize(np.array([0.5, -1.27, 0.0]), 8)
    assert_close(scale, 0.01)
    assert q.tolist() == [50, -127, 0]


def test_affine_keeps_zero_exact():
    q, scale, zp = affine_quantize(np.array([-1.0, 0.0, 3.0]), 4)
    assert_close(scale, 4 / 15)
    assert zp == 4 and q.tolist() == [0, 4, 15]
    assert dequantize(q, scale, zp)[1] == 0.0


def test_per_channel_beats_per_tensor_when_rows_differ():
    W = toy_weights(4, 8, seed=0)
    W[0] *= 50
    err_t = np.abs(fake_quant(W, 4, "absmax", "tensor") - W)[1:].mean()
    err_c = np.abs(fake_quant(W, 4, "absmax", "channel") - W)[1:].mean()
    assert err_c < err_t


def test_quant_linear_gradient_of_x():
    W, b = toy_weights(3, 4, seed=1), np.zeros(3)
    x = np.random.default_rng(1).normal(size=(2, 4))
    dy = np.random.default_rng(2).normal(size=(2, 3))
    _, cache = quant_linear(x, W, b, 4)
    dx, _ = quant_linear_backward(dy, cache)
    grad_check(lambda v: float(np.sum(quant_linear(v, W, b, 4)[0] * dy)), x, dx)


def test_pack_two_values():
    assert pack_int4([1, -1]).tolist() == [0xF1]
    assert unpack_int4(pack_int4([1, -1]), 2).tolist() == [1, -1]
