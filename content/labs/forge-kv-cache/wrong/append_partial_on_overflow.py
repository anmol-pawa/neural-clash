import numpy as np


def rope(x, positions, base=10000.0):
    """Rotary position embedding (given). x (..., T, D) with D even; positions (T,) absolute token positions.
    Pair (2i, 2i+1) at position p is rotated by the angle p * base^(-2i/D), as in Forge 11."""
    x = np.asarray(x, dtype=float)
    D = x.shape[-1]
    angle = np.asarray(positions, dtype=float)[:, None] * base ** (-2 * np.arange(D // 2)[None, :] / D)
    c, s = np.cos(angle), np.sin(angle)
    a, b = x[..., 0::2], x[..., 1::2]
    out = np.empty_like(x)
    out[..., 0::2] = a * c - b * s
    out[..., 1::2] = a * s + b * c
    return out


def softmax_rows(s):
    """Stable softmax over the last axis (masked entries already -inf; every row keeps at least one key)."""
    z = s - s.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


class KVCache:
    """Preallocated per-layer cache of keys and values, each (n_kv_heads, max_len, d_head)."""

    def __init__(self, n_kv_heads, d_head, max_len):
        self.K = np.zeros((n_kv_heads, max_len, d_head))
        self.V = np.zeros((n_kv_heads, max_len, d_head))
        self.max_len = max_len
        self.length = 0

    def append(self, k, v):
        """k, v (n_kv_heads, t, d_head). Raise ValueError (cache unchanged) on a shape mismatch or overflow."""
        k, v = np.asarray(k, dtype=float), np.asarray(v, dtype=float)
        if k.shape != v.shape or k.ndim != 3 or k.shape[0] != self.K.shape[0] or k.shape[2] != self.K.shape[2]:
            raise ValueError("k and v must both be (n_kv_heads, t, d_head)")
        t = k.shape[1]
        room = self.max_len - self.length
        self.K[:, self.length:self.length + min(t, room)] = k[:, :room]
        self.V[:, self.length:self.length + min(t, room)] = v[:, :room]
        self.length += min(t, room)
        if t > room:
            raise ValueError("KV cache overflow")

    def keys(self):
        return self.K[:, :self.length]

    def values(self):
        return self.V[:, :self.length]


class CachedSelfAttention:
    """Causal self-attention with RoPE and grouped-query heads, usable with or without a KV cache."""

    def __init__(self, d_model, n_heads, n_kv_heads=None, seed=0):
        n_kv_heads = n_heads if n_kv_heads is None else n_kv_heads
        if d_model % n_heads != 0:
            raise ValueError("d_model must be divisible by n_heads")
        if n_heads % n_kv_heads != 0:
            raise ValueError("n_heads must be divisible by n_kv_heads")
        if (d_model // n_heads) % 2 != 0:
            raise ValueError("RoPE needs an even head size")
        self.d, self.h, self.h_kv = d_model, n_heads, n_kv_heads
        self.dh = d_model // n_heads
        rng = np.random.default_rng(seed)
        s = np.sqrt(d_model)
        self.Wq = rng.normal(size=(d_model, d_model)) / s
        self.Wk = rng.normal(size=(d_model, n_kv_heads * self.dh)) / s
        self.Wv = rng.normal(size=(d_model, n_kv_heads * self.dh)) / s
        self.Wo = rng.normal(size=(d_model, d_model)) / s

    def new_cache(self, max_len):
        return KVCache(self.h_kv, self.dh, max_len)

    def _heads(self, a, n):
        T = a.shape[0]
        return a.reshape(T, n, self.dh).transpose(1, 0, 2)  # (n, T, dh)

    def _attend(self, q, K, V, q_pos):
        """q (h, t, dh) at absolute positions q_pos; K, V (h_kv, L, dh) at positions 0..L-1."""
        group = self.h // self.h_kv
        K = np.repeat(K, group, axis=0)  # query head j reads kv head j // group
        V = np.repeat(V, group, axis=0)
        scores = q @ np.swapaxes(K, -1, -2) / np.sqrt(self.dh)
        keep = np.arange(K.shape[1])[None, :] <= np.asarray(q_pos)[:, None]  # (t, L): key position <= query position
        A = softmax_rows(np.where(keep, scores, -np.inf))
        out = A @ V  # (h, t, dh)
        return out.transpose(1, 0, 2).reshape(q.shape[1], self.d) @ self.Wo

    def _qkv(self, x, pos):
        x = np.asarray(x, dtype=float)
        q = rope(self._heads(x @ self.Wq, self.h), pos)
        k = rope(self._heads(x @ self.Wk, self.h_kv), pos)
        v = self._heads(x @ self.Wv, self.h_kv)
        return q, k, v

    def forward_full(self, x):
        """x (T, d_model) -> (T, d_model). Full causal recompute, no cache."""
        pos = np.arange(np.asarray(x).shape[0])
        q, k, v = self._qkv(x, pos)
        return self._attend(q, k, v, pos)

    def forward_cached(self, x, cache):
        """x (t, d_model): the next t tokens, at positions cache.length .. cache.length + t - 1.
        Appends their keys and values to the cache and returns their outputs (t, d_model)."""
        pos = cache.length + np.arange(np.asarray(x).shape[0])
        q, k, v = self._qkv(x, pos)
        cache.append(k, v)
        return self._attend(q, cache.keys(), cache.values(), pos)


def kv_cache_bytes(n_layers, n_kv_heads, d_head, seq_len, batch=1, bytes_per_elem=2):
    """Memory of a full KV cache: keys AND values for every layer, kv head, position and sequence."""
    return 2 * n_layers * n_kv_heads * d_head * seq_len * batch * bytes_per_elem


def decode_work(prompt_len, new_tokens, cached):
    """Work to produce new_tokens tokens after a prompt (one forward pass per new token).
    Returns (kv_rows, score_entries): token rows pushed through the K/V projections, and causal
    attention scores computed, summed over all steps. Without a cache every step reruns the whole
    prefix; with a cache the prompt is prefilled once and each later step adds one token."""
    if prompt_len < 1 or new_tokens < 0:
        raise ValueError("need prompt_len >= 1 and new_tokens >= 0")
    P, n = prompt_len, new_tokens
    if n == 0:
        return (0, 0)
    if not cached:
        lens = [P + i for i in range(n)]
        return (sum(lens), sum(L * (L + 1) // 2 for L in lens))
    rows = P + (n - 1)
    scores = P * (P + 1) // 2 + sum(P + i + 1 for i in range(n - 1))
    return (rows, scores)
