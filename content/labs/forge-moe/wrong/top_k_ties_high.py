"""Reference solution for Forge 18: a mixture-of-experts layer."""
import math

import numpy as np


def init_moe(d_model, n_experts, d_hidden, seed=0):
    """The fixed initialisation every MoELayer uses (given).
    Wr (d_model, n_experts): router. W1 (n_experts, d_model, d_hidden), W2 (n_experts, d_hidden, d_model): experts."""
    rng = np.random.default_rng(seed)
    return {
        "Wr": rng.normal(size=(d_model, n_experts)) / np.sqrt(d_model),
        "W1": rng.normal(size=(n_experts, d_model, d_hidden)) / np.sqrt(d_model),
        "W2": rng.normal(size=(n_experts, d_hidden, d_model)) / np.sqrt(d_hidden),
    }


def softmax_rows(z):
    """Row-wise softmax of z (N, E); stays finite for logits in the thousands."""
    z = np.asarray(z, dtype=float)
    e = np.exp(z - z.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)


def top_k_route(probs, k, renormalise=True):
    """Pick each token's k most likely experts. Returns (idx, gates), both (N, k): idx[t] lists expert ids
    most likely first, ties to the lower id. gates[t, j] = probs[t, idx[t, j]], divided by the sum of the
    k chosen probabilities when renormalise is True."""
    probs = np.asarray(probs, dtype=float)
    if not 1 <= k <= probs.shape[1]:
        raise ValueError("k must be between 1 and the number of experts")
    idx = np.argsort(-probs[:, ::-1], axis=1, kind="stable")[:, :k]
    idx = probs.shape[1] - 1 - idx
    gates = np.take_along_axis(probs, idx, axis=1)
    if renormalise:
        gates = gates / gates.sum(axis=1, keepdims=True)
    return idx, gates


def expert_capacity(n_tokens, n_experts, capacity_factor, k=1):
    """Slots per expert: ceil(capacity_factor * n_tokens * k / n_experts)."""
    return math.ceil(capacity_factor * n_tokens * k / n_experts)


def dispatch(idx, n_experts, capacity):
    """keep (N, k) bool: which assignments fit in their expert's capacity. Slots are filled choice-major:
    every token's first choice (in token order), then every token's second choice, and so on. An expert
    that is full drops the rest of the assignments sent to it."""
    idx = np.asarray(idx)
    N, k = idx.shape
    keep = np.zeros((N, k), dtype=bool)
    used = np.zeros(n_experts, dtype=np.int64)
    for j in range(k):
        for t in range(N):
            e = idx[t, j]
            if used[e] < capacity:
                used[e] += 1
                keep[t, j] = True
    return keep


def balance_loss(probs, idx, n_experts):
    """Switch-style load-balancing loss n_experts * sum_i f_i * P_i. f_i is the share of all N * k routing
    choices that picked expert i (before any capacity drop); P_i is the mean router probability of expert i.
    It equals 1 when routing is perfectly uniform."""
    probs = np.asarray(probs, dtype=float)
    idx = np.asarray(idx)
    f = np.bincount(idx.ravel(), minlength=n_experts) / idx.size
    P = probs.mean(axis=0)
    return float(n_experts * np.sum(f * P))


class MoELayer:
    """A sparse feed-forward layer. Each token is sent to its top-k experts; expert e computes
    tanh(x @ W1[e]) @ W2[e]; the output is the gate-weighted sum over the kept assignments.
    Dropped assignments contribute nothing (the block's residual connection carries the token on)."""

    def __init__(self, d_model, n_experts, d_hidden, k=2, capacity_factor=1.25, renormalise=True, seed=0):
        self.d_model, self.n_experts, self.d_hidden = d_model, n_experts, d_hidden
        self.k, self.capacity_factor, self.renormalise = k, capacity_factor, renormalise
        self.params = init_moe(d_model, n_experts, d_hidden, seed)

    def route(self, x):
        """(probs, idx, gates, keep) for tokens x (N, d_model)."""
        x = np.asarray(x, dtype=float)
        probs = softmax_rows(x @ self.params["Wr"])
        idx, gates = top_k_route(probs, self.k, self.renormalise)
        cap = expert_capacity(x.shape[0], self.n_experts, self.capacity_factor, self.k)
        return probs, idx, gates, dispatch(idx, self.n_experts, cap)

    def forward(self, x):
        """MoE output (N, d_model)."""
        x = np.asarray(x, dtype=float)
        _, idx, gates, keep = self.route(x)
        W1, W2 = self.params["W1"], self.params["W2"]
        y = np.zeros_like(x)
        for e in range(self.n_experts):
            rows, slots = np.nonzero((idx == e) & keep)
            if rows.size:
                h = np.tanh(x[rows] @ W1[e]) @ W2[e]
                np.add.at(y, rows, gates[rows, slots][:, None] * h)
        return y

    def loss_and_grads(self, x, dy, alpha=0.01):
        """L = sum(forward(x) * dy) + alpha * balance_loss. Returns (L, grads) with keys Wr, W1, W2 and x:
        the exact gradient of L for the current (locally fixed) routing. Do not change self.params."""
        x = np.asarray(x, dtype=float)
        dy = np.asarray(dy, dtype=float)
        N, E = x.shape[0], self.n_experts
        Wr, W1, W2 = self.params["Wr"], self.params["W1"], self.params["W2"]
        probs, idx, gates, keep = self.route(x)
        y = np.zeros_like(x)
        dgate = np.zeros_like(gates)
        gW1, gW2, gx = np.zeros_like(W1), np.zeros_like(W2), np.zeros_like(x)
        for e in range(E):
            rows, slots = np.nonzero((idx == e) & keep)
            if not rows.size:
                continue
            xe = x[rows]
            a = np.tanh(xe @ W1[e])
            h = a @ W2[e]
            g = gates[rows, slots][:, None]
            np.add.at(y, rows, g * h)
            dgate[rows, slots] = np.sum(dy[rows] * h, axis=1)
            dh = g * dy[rows]
            gW2[e] = a.T @ dh
            du = (dh @ W2[e].T) * (1 - a ** 2)
            gW1[e] = xe.T @ du
            np.add.at(gx, rows, du @ W1[e].T)
        # gates -> router logits
        if self.renormalise:
            # gates are the softmax of the chosen logits only
            dsel = gates * (dgate - np.sum(gates * dgate, axis=1, keepdims=True))
            dz = np.zeros_like(probs)
            np.put_along_axis(dz, idx, dsel, axis=1)
        else:
            b = np.zeros_like(probs)
            np.put_along_axis(b, idx, dgate, axis=1)
            dz = probs * (b - np.sum(probs * b, axis=1, keepdims=True))
        # balance loss: only P depends on the parameters (f is a count)
        f = np.bincount(idx.ravel(), minlength=E) / idx.size
        c = np.broadcast_to(alpha * E * f / N, probs.shape)
        dz = dz + probs * (c - np.sum(probs * c, axis=1, keepdims=True))
        gWr = x.T @ dz
        gx = gx + dz @ Wr.T
        loss = float(np.sum(y * dy) + alpha * balance_loss(probs, idx, E))
        return loss, {"Wr": gWr, "W1": gW1, "W2": gW2, "x": gx}
