"""Known-wrong version for Forge 22 (weight quantisation)."""
import numpy as np


def toy_weights(rows, cols, seed=0, std=0.02):
    """Fixed stand-in weight matrix (rows = output channels), used by the tests (given)."""
    return np.random.default_rng(seed).normal(size=(rows, cols)) * std


def _check_bits(bits):
    if not isinstance(bits, (int, np.integer)) or isinstance(bits, bool) or not 2 <= bits <= 16:
        raise ValueError("bits must be an integer in [2, 16]")


def absmax_quantize(x, bits):
    _check_bits(bits)
    x = np.asarray(x, dtype=float)
    qmax = 2 ** (bits - 1) - 1
    amax = float(np.max(np.abs(x))) if x.size else 0.0
    scale = amax / qmax if amax > 0 else 1.0
    q = np.clip(np.round(x / scale), -qmax, qmax).astype(np.int32)
    return q, scale


def affine_quantize(x, bits):
    _check_bits(bits)
    x = np.asarray(x, dtype=float)
    levels = 2 ** bits - 1
    lo = min(0.0, float(np.min(x))) if x.size else 0.0
    hi = max(0.0, float(np.max(x))) if x.size else 0.0
    scale = (hi - lo) / levels if hi > lo else 1.0
    zero_point = int(np.clip(np.round(-lo / scale), 0, levels))
    q = np.clip(np.round(x / scale) + zero_point, 0, levels).astype(np.int32)
    return q, scale, zero_point


def dequantize(q, scale, zero_point=0):
    return (np.asarray(q, dtype=float) - zero_point) * scale


def _fake(x, bits, scheme):
    if scheme == "absmax":
        q, s = absmax_quantize(x, bits)
        return dequantize(q, s)
    if scheme == "affine":
        q, s, z = affine_quantize(x, bits)
        return dequantize(q, s, z)
    raise ValueError("scheme must be 'absmax' or 'affine'")


def fake_quant(W, bits, scheme="absmax", granularity="channel"):
    W = np.asarray(W, dtype=float)
    rows, cols = W.shape
    if granularity == "tensor":
        return _fake(W.ravel(), bits, scheme).reshape(rows, cols)
    if granularity == "channel":
        return np.stack([_fake(row, bits, scheme) for row in W]) if rows else W.copy()
    g = granularity
    if isinstance(g, bool) or not isinstance(g, (int, np.integer)) or g < 1 or cols % g != 0:
        raise ValueError("granularity must be 'tensor', 'channel' or a group size that divides the columns")
    if rows % g != 0:
        raise ValueError('group size must divide the rows')
    out = np.empty_like(W)
    for j in range(cols):
        for s in range(0, rows, g):
            out[s:s + g, j] = _fake(W[s:s + g, j], bits, scheme)
    return out


def quant_linear(x, W, b, bits, scheme="absmax", granularity="channel"):
    W_hat = fake_quant(W, bits, scheme, granularity)
    y = x @ W_hat.T + b
    return y, (x, W_hat)


def quant_linear_backward(dy, cache):
    _, W_hat = cache
    return dy @ W_hat, dy.sum(axis=0)


def relative_error(Y, Y_hat):
    Y, Y_hat = np.asarray(Y, dtype=float), np.asarray(Y_hat, dtype=float)
    norm = np.linalg.norm(Y)
    diff = np.linalg.norm(Y - Y_hat)
    return float(diff / norm) if norm > 0 else float(diff)


def effective_bits(bits, group_size, scale_bits=16, zero_point_bits=0):
    return bits + (scale_bits + zero_point_bits) / group_size


def pack_int4(q):
    q = np.asarray(q).astype(np.int64)
    if q.size and (q.min() < -8 or q.max() > 7):
        raise ValueError("int4 values must lie in [-8, 7]")
    nib = (q & 0xF).astype(np.uint8)
    if nib.size % 2:
        nib = np.append(nib, np.uint8(0))
    return (nib[0::2] | (nib[1::2] << 4)).astype(np.uint8)


def unpack_int4(packed, n):
    packed = np.asarray(packed, dtype=np.uint8)
    nib = np.empty(packed.size * 2, dtype=np.int64)
    nib[0::2] = packed & 0xF
    nib[1::2] = packed >> 4
    nib = np.where(nib >= 8, nib - 16, nib)
    return nib[:n].astype(np.int32)
