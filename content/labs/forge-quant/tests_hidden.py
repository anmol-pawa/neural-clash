import math

import numpy as np
from nc_test import assert_close, grad_check


def _round_even(v):
    f = math.floor(v)
    d = v - f
    if d < 0.5:
        return f
    if d > 0.5:
        return f + 1
    return f if f % 2 == 0 else f + 1


def _oracle_absmax(xs, bits):
    qmax = 2 ** (bits - 1) - 1
    amax = max([abs(v) for v in xs] + [0.0])
    scale = amax / qmax if amax > 0 else 1.0
    return [min(qmax, max(-qmax, _round_even(v / scale))) for v in xs], scale


def _oracle_affine(xs, bits):
    levels = 2 ** bits - 1
    lo, hi = min(xs + [0.0]), max(xs + [0.0])
    scale = (hi - lo) / levels if hi > lo else 1.0
    zp = min(levels, max(0, _round_even(-lo / scale)))
    return [min(levels, max(0, _round_even(v / scale) + zp)) for v in xs], scale, zp


def _oracle_fake(W, bits, scheme, gran):
    def one(xs):
        if scheme == "absmax":
            q, s = _oracle_absmax(xs, bits)
            return [v * s for v in q]
        q, s, z = _oracle_affine(xs, bits)
        return [(v - z) * s for v in q]
    rows, cols = len(W), len(W[0])
    if gran == "tensor":
        flat = one([v for row in W for v in row])
        return [flat[i * cols:(i + 1) * cols] for i in range(rows)]
    if gran == "channel":
        return [one(list(row)) for row in W]
    return [sum((one(list(row[s:s + gran])) for s in range(0, cols, gran)), []) for row in W]


def _is_int_array(q):
    return np.issubdtype(np.asarray(q).dtype, np.integer)


def test_bits_are_validated():
    for bad in (1, 17, 3.5):
        for fn in (absmax_quantize, affine_quantize):
            try:
                fn(np.array([1.0, -2.0]), bad)
            except ValueError:
                continue
            raise AssertionError(f"{fn.__name__} must raise ValueError for bits={bad}")


def test_absmax_matches_oracle():
    rng = np.random.default_rng(0)
    for bits in (2, 3, 4, 8, 12):
        x = rng.normal(size=37) * 3
        q, scale = absmax_quantize(x, bits)
        oq, oscale = _oracle_absmax(x.tolist(), bits)
        assert _is_int_array(q), f"q must be an integer array, got dtype {np.asarray(q).dtype}"
        assert_close(scale, oscale, rtol=1e-12)
        assert np.asarray(q).tolist() == oq, f"bits={bits}: q differs from the reference"
        qmax = 2 ** (bits - 1) - 1
        assert np.max(np.abs(q)) == qmax, "the largest |x| must map to exactly qmax"


def test_absmax_rounds_half_to_even():
    q, scale = absmax_quantize(np.array([127.0, 0.5, 1.5, 2.5, -0.5, -3.5]), 8)
    assert_close(scale, 1.0)
    assert np.asarray(q).tolist() == [127, 0, 2, 2, 0, -4], f"ties go to the even integer (np.round), got {np.asarray(q).tolist()}"


def test_absmax_all_zero_and_symmetric_range():
    with np.errstate(divide="raise", invalid="raise"):
        q, scale = absmax_quantize(np.zeros(5), 8)
    assert scale == 1.0 and np.asarray(q).tolist() == [0] * 5
    q, _ = absmax_quantize(np.array([-1.0, 1.0, 0.25]), 4)
    assert np.asarray(q).tolist() == [-7, 7, 2], "int4 absmax uses [-7, 7]: the code -8 is left unused so the range is symmetric"


def test_affine_matches_oracle():
    rng = np.random.default_rng(1)
    inputs = [rng.normal(size=29) * 2, rng.uniform(1.3, 5.1, size=11), -rng.uniform(0.5, 4.0, size=9),
              np.array([-0.31, 0.0, 0.02, 7.7]),
              np.array([-1.5, 13.5, 0.0])]  # at int4 the zero point 1.5 rounds to 2 and 13.5 to 14: 16 must clip to 15
    for x in inputs:
        for bits in (2, 4, 8):
            q, scale, zp = affine_quantize(x, bits)
            oq, oscale, ozp = _oracle_affine(x.tolist(), bits)
            assert _is_int_array(q), "q must be an integer array"
            assert isinstance(zp, (int, np.integer)), f"zero_point must be an integer, got {type(zp).__name__}"
            assert_close(scale, oscale, rtol=1e-12)
            assert int(zp) == ozp, f"zero_point {zp} != {ozp}"
            assert np.asarray(q).tolist() == oq, f"bits={bits}: q differs from the reference"
            assert 0 <= np.min(q) and np.max(q) <= 2 ** bits - 1


def test_affine_zero_is_exact():
    for x in (np.array([0.0, 1.3, 2.0, 5.1]), np.array([-4.0, -0.7, 0.0]), np.array([-0.31, 0.0, 7.7])):
        q, scale, zp = affine_quantize(x, 4)
        assert dequantize(q, scale, zp)[x.tolist().index(0.0)] == 0.0, "0.0 must survive the round trip exactly (padding, ReLU zeros)"


def test_dequantize():
    assert_close(dequantize(np.array([0, 4, 15]), 0.5, 4), [-2.0, 0.0, 5.5])
    assert_close(dequantize(np.array([-3, 7]), 0.25), [-0.75, 1.75])


def test_fake_quant_matches_oracle_everywhere():
    W = toy_weights(6, 12, seed=2)
    W[1, 5] = 0.3
    for scheme in ("absmax", "affine"):
        for gran in ("tensor", "channel", 4, 3, 12):
            for bits in (4, 8):
                got = fake_quant(W, bits, scheme, gran)
                assert_close(got, _oracle_fake(W.tolist(), bits, scheme, gran), rtol=1e-12, atol=1e-15,
                             msg=f"{scheme}/{gran}/int{bits}:")


def test_fake_quant_rejects_bad_settings():
    W = toy_weights(2, 6)
    for kwargs in ({"granularity": 4}, {"granularity": 0}, {"scheme": "minmax"}):
        try:
            fake_quant(W, 4, **kwargs)
        except ValueError:
            continue
        raise AssertionError(f"fake_quant must raise ValueError for {kwargs}")


def test_absmax_error_is_at_most_half_a_step():
    W = toy_weights(8, 32, seed=5)
    for gran, starts in (("channel", [0]), (8, [0, 8, 16, 24])):
        W_hat = fake_quant(W, 4, "absmax", gran)
        size = 32 if gran == "channel" else gran
        for i in range(8):
            for s in starts:
                block = W[i, s:s + size]
                step = np.max(np.abs(block)) / 7
                assert np.max(np.abs(W_hat[i, s:s + size] - block)) <= step / 2 + 1e-15


def test_one_outlier_ruins_per_tensor_scales():
    W = toy_weights(16, 64, seed=3)
    W[3, 10] = 1.6  # 80 standard deviations
    x = np.random.default_rng(4).normal(size=(32, 64))
    Y = x @ W.T
    others = [i for i in range(16) if i != 3]

    def err(gran):
        Y_hat = x @ fake_quant(W, 8, "absmax", gran).T
        return relative_error(Y[:, others], Y_hat[:, others])

    e_t, e_c, e_g = err("tensor"), err("channel"), err(32)
    assert e_t > 0.1, f"with one scale for the tensor, the outlier should wreck the other rows (got {e_t:.4f})"
    assert e_c < e_t / 10 and e_g < e_t / 10, f"per-channel {e_c:.4f} and group-32 {e_g:.4f} should isolate the outlier"


def test_int4_costs_about_eighteen_times_int8():
    W = toy_weights(16, 64, seed=3)
    x = np.random.default_rng(4).normal(size=(32, 64))
    Y = x @ W.T
    e8 = relative_error(Y, x @ fake_quant(W, 8, "absmax", "channel").T)
    e4 = relative_error(Y, x @ fake_quant(W, 4, "absmax", "channel").T)
    assert 0 < e8 < 0.01
    assert 12 < e4 / e8 < 26, f"the step grows by 127/7 ~ 18x from int8 to int4; error ratio was {e4 / e8:.1f}"


def test_quant_linear_forward_uses_quantised_weights():
    W, b = toy_weights(5, 8, seed=6), np.linspace(-1, 1, 5)
    x = np.random.default_rng(7).normal(size=(3, 8))
    for scheme, gran in (("absmax", "channel"), ("affine", 4), ("absmax", "tensor")):
        y, _ = quant_linear(x, W, b, 4, scheme, gran)
        assert_close(y, x @ np.array(_oracle_fake(W.tolist(), 4, scheme, gran)).T + b, rtol=1e-12)


def test_quant_linear_gradients():
    rng = np.random.default_rng(8)
    W, b = toy_weights(4, 6, seed=9, std=0.5), rng.normal(size=4)
    x, dy = rng.normal(size=(5, 6)), rng.normal(size=(5, 4))
    for scheme, gran in (("absmax", "channel"), ("affine", 3), ("absmax", "tensor")):
        _, cache = quant_linear(x, W, b, 4, scheme, gran)
        dx, db = quant_linear_backward(dy, cache)
        grad_check(lambda v: float(np.sum(quant_linear(v, W, b, 4, scheme, gran)[0] * dy)), x, dx)
        grad_check(lambda v: float(np.sum(quant_linear(x, W, v, 4, scheme, gran)[0] * dy)), b, db)


def test_relative_error():
    assert_close(relative_error(np.array([[3.0, 4.0]]), np.array([[3.0, 3.0]])), 0.2, rtol=1e-12)
    assert_close(relative_error(np.zeros((2, 2)), np.array([[0.0, 3.0], [4.0, 0.0]])), 5.0, rtol=1e-12)
    assert relative_error(np.ones(3), np.ones(3)) == 0.0


def test_effective_bits():
    assert_close(effective_bits(4, 128), 4.125, rtol=1e-12)
    assert_close(effective_bits(4, 64, 16, 16), 4.5, rtol=1e-12)
    assert_close(effective_bits(8, 32), 8.5, rtol=1e-12)
    assert_close(effective_bits(4, 32, 8, 0), 4.25, rtol=1e-12)


def test_pack_layout_and_round_trip():
    p = pack_int4([1, -1, 7, -8, 3])
    assert np.asarray(p).dtype == np.uint8, "packed bytes must be uint8"
    assert np.asarray(p).tolist() == [0xF1, 0x87, 0x03], f"got {[hex(v) for v in np.asarray(p).tolist()]}"
    rng = np.random.default_rng(10)
    for n in (1, 2, 9, 64):
        q = rng.integers(-8, 8, size=n)
        p = pack_int4(q)
        assert len(p) == (n + 1) // 2, "two values per byte"
        assert np.asarray(unpack_int4(p, n)).tolist() == q.tolist()


def test_pack_rejects_out_of_range():
    for bad in ([8], [-9], [0, 16]):
        try:
            pack_int4(bad)
        except ValueError:
            continue
        raise AssertionError(f"pack_int4 must raise ValueError for {bad}")
