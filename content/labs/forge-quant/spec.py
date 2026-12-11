"""Starter file shown to the player. toy_weights is given; write the rest."""
import numpy as np


def toy_weights(rows, cols, seed=0, std=0.02):
    """Fixed stand-in weight matrix (rows = output channels), used by the tests (given)."""
    return np.random.default_rng(seed).normal(size=(rows, cols)) * std


def absmax_quantize(x, bits):
    """Symmetric (absmax) quantisation of the array x to signed `bits`-bit integers.

    qmax = 2**(bits-1) - 1, scale = max|x| / qmax (use scale 1.0 if x is all zeros),
    q = clip(round(x / scale), -qmax, qmax) as integers. Round half to even, like np.round.
    Return (q, scale). Raise ValueError unless bits is an integer in [2, 16].
    """
    raise NotImplementedError


def affine_quantize(x, bits):
    """Asymmetric (affine, min-max) quantisation of x to unsigned `bits`-bit integers.

    Widen the range to include 0: lo = min(0, min x), hi = max(0, max x). levels = 2**bits - 1,
    scale = (hi - lo) / levels (1.0 if hi == lo), zero_point = clip(round(-lo / scale), 0, levels) as an int,
    q = clip(round(x / scale) + zero_point, 0, levels) as integers.
    Return (q, scale, zero_point). Raise ValueError unless bits is an integer in [2, 16].
    """
    raise NotImplementedError


def dequantize(q, scale, zero_point=0):
    """Map integers back to real values: (q - zero_point) * scale, as floats."""
    raise NotImplementedError


def fake_quant(W, bits, scheme="absmax", granularity="channel"):
    """Quantise then dequantise a weight matrix W (rows = output channels). Returns a float matrix like W.

    scheme is "absmax" or "affine". granularity picks how many values share one scale:
      "tensor"  - one scale for the whole matrix
      "channel" - one scale per row
      an int g  - one scale per contiguous group of g columns within each row (g must divide the columns,
                  else ValueError)
    """
    raise NotImplementedError


def quant_linear(x, W, b, bits, scheme="absmax", granularity="channel"):
    """A linear layer that stores its weights quantised: y = x @ W_hat.T + b, W_hat = fake_quant(W, ...).

    x is (n, in), W is (out, in), b is (out,). Return (y, cache) where cache is whatever backward needs.
    """
    raise NotImplementedError


def quant_linear_backward(dy, cache):
    """Gradients of the layer above with respect to x and b, given dy = d loss / d y. Return (dx, db)."""
    raise NotImplementedError


def relative_error(Y, Y_hat):
    """Relative Frobenius error ||Y - Y_hat|| / ||Y|| (just ||Y - Y_hat|| if Y is all zeros), as a float."""
    raise NotImplementedError


def effective_bits(bits, group_size, scale_bits=16, zero_point_bits=0):
    """Storage bits per weight once each group of `group_size` weights also stores its scale
    (and, for affine, its zero point)."""
    raise NotImplementedError


def pack_int4(q):
    """Pack signed int4 values (each in [-8, 7], else ValueError) two per byte into a uint8 array.

    Element 2k goes in the LOW nibble of byte k and element 2k+1 in the HIGH nibble, each as its 4-bit two's
    complement. An odd count is padded with a 0 nibble. pack_int4([1, -1]) is [0xF1].
    """
    raise NotImplementedError


def unpack_int4(packed, n):
    """Inverse of pack_int4: return the first n signed values as an int array."""
    raise NotImplementedError
