"""Starter file shown to the player. init_base is given; write the rest."""
import math

import numpy as np


def init_base(d_in, d_out, seed=0):
    """A fixed stand-in for a pre-trained weight W (d_out, d_in), used by the tests (given)."""
    rng = np.random.default_rng(seed)
    return rng.normal(size=(d_out, d_in)) / np.sqrt(d_in)


def lora_scale(alpha, r, rslora=False):
    """alpha / r, or alpha / sqrt(r) for rank-stabilised LoRA (rsLoRA). Raise ValueError unless r >= 1."""
    raise NotImplementedError


def lora_param_count(d_in, d_out, r):
    """Trainable parameters of one adapter: A (r, d_in) plus B (d_out, r)."""
    raise NotImplementedError


class LoRALinear:
    """A frozen linear layer y = x W^T plus a trainable low-rank update: y = x W^T + scale * (x A^T) B^T.

    W (d_out, d_in) is the pre-trained weight. Keep your own float copy of it and never train it.
    A (r, d_in) = np.random.default_rng(seed).normal(size=(r, d_in)) / sqrt(d_in); B (d_out, r) starts at zero.
    scale = lora_scale(alpha, r, rslora). Raise ValueError unless 1 <= r <= min(d_in, d_out).
    """

    def __init__(self, W, r, alpha, rslora=False, seed=0):
        raise NotImplementedError

    def delta(self):
        """The update scale * B @ A, shape (d_out, d_in). Its rank is at most r."""
        raise NotImplementedError

    def forward(self, x):
        """x (n, d_in) -> (n, d_out). Unmerged: compute the low-rank path as (x A^T) B^T, without forming B @ A.
        Merged: self.W already contains the update."""
        raise NotImplementedError

    def backward(self, x, gy):
        """Given gy = dL/dy (n, d_out), return {"A": dA, "B": dB, "x": dx}. W is frozen: no gradient for it.
        The result must be the same whether or not the layer is merged."""
        raise NotImplementedError

    def merge(self):
        """Fold the update into self.W for inference (zero extra latency). Calling it twice changes nothing."""
        raise NotImplementedError

    def unmerge(self):
        """Take the update back out of self.W. Calling it on an unmerged layer changes nothing."""
        raise NotImplementedError

    def step(self, grads, lr):
        """Plain gradient descent on A and B. Raise RuntimeError while merged: the merged W would go stale."""
        raise NotImplementedError
