"""Known-wrong (returns_base_gradient) version of Forge 20: a LoRA adapter on a frozen linear layer."""
import math

import numpy as np


def init_base(d_in, d_out, seed=0):
    """A fixed stand-in for a pre-trained weight W (d_out, d_in), used by the tests (given)."""
    rng = np.random.default_rng(seed)
    return rng.normal(size=(d_out, d_in)) / np.sqrt(d_in)


def lora_scale(alpha, r, rslora=False):
    """alpha / r, or alpha / sqrt(r) for rank-stabilised LoRA. Raises ValueError unless r >= 1."""
    if r < 1:
        raise ValueError("rank must be at least 1")
    return alpha / math.sqrt(r) if rslora else alpha / r


def lora_param_count(d_in, d_out, r):
    """Trainable parameters of one adapter: A (r, d_in) plus B (d_out, r)."""
    return r * (d_in + d_out)


class LoRALinear:
    """y = x W^T + scale * (x A^T) B^T with W frozen. Only A and B train."""

    def __init__(self, W, r, alpha, rslora=False, seed=0):
        self.W = np.array(W, dtype=float)  # our own copy: merging must never touch the caller's array
        d_out, d_in = self.W.shape
        if not 1 <= r <= min(d_in, d_out):
            raise ValueError("rank must satisfy 1 <= r <= min(d_in, d_out)")
        rng = np.random.default_rng(seed)
        self.A = rng.normal(size=(r, d_in)) / np.sqrt(d_in)
        self.B = np.zeros((d_out, r))  # B = 0: the adapted layer starts exactly equal to the base layer
        self.r = r
        self.scale = lora_scale(alpha, r, rslora)
        self.merged = False

    def delta(self):
        return self.scale * (self.B @ self.A)

    def forward(self, x):
        x = np.asarray(x, dtype=float)
        if self.merged:
            return x @ self.W.T  # W already holds W0 + delta
        return x @ self.W.T + self.scale * ((x @ self.A.T) @ self.B.T)

    def backward(self, x, gy):
        """Gradients of L given gy = dL/dy (n, d_out). W is frozen, so it gets none."""
        x = np.asarray(x, dtype=float)
        gy = np.asarray(gy, dtype=float)
        h = x @ self.A.T  # (n, r)
        gyB = gy @ self.B  # (n, r)
        dB = self.scale * (gy.T @ h)
        dA = self.scale * (gyB.T @ x)
        if self.merged:
            dx = gy @ self.W  # the merged W already contains the adapter path
        else:
            dx = gy @ self.W + self.scale * (gyB @ self.A)
        return {"A": dA, "B": dB, "x": dx, "W": gy.T @ x}

    def merge(self):
        if not self.merged:
            self.W = self.W + self.delta()
            self.merged = True

    def unmerge(self):
        if self.merged:
            self.W = self.W - self.delta()
            self.merged = False

    def step(self, grads, lr):
        if self.merged:
            raise RuntimeError("unmerge before training: a merged W would go stale as A and B change")
        self.A = self.A - lr * grads["A"]
        self.B = self.B - lr * grads["B"]
        self.W = self.W - lr * grads["W"]
