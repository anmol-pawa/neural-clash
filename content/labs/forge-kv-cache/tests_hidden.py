import numpy as np
from nc_test import assert_close


def _rng(s):
    return np.random.default_rng(s)


def _oracle_weights(d_model, n_heads, n_kv, seed):
    rng = np.random.default_rng(seed)
    dh = d_model // n_heads
    s = np.sqrt(d_model)
    Wq = rng.normal(size=(d_model, d_model)) / s
    Wk = rng.normal(size=(d_model, n_kv * dh)) / s
    Wv = rng.normal(size=(d_model, n_kv * dh)) / s
    Wo = rng.normal(size=(d_model, d_model)) / s
    return Wq, Wk, Wv, Wo


def _oracle_rotate(vec, p, base=10000.0):
    # one vector at position p, written with complex numbers (independent of the matrix form)
    D = vec.shape[0]
    z = vec[0::2] + 1j * vec[1::2]
    z = z * np.exp(1j * p * base ** (-2 * np.arange(D // 2) / D))
    out = np.empty(D)
    out[0::2], out[1::2] = z.real, z.imag
    return out


def _oracle(x, d_model, n_heads, n_kv, seed):
    """Plain loops: full causal self-attention with RoPE and grouped kv heads."""
    Wq, Wk, Wv, Wo = _oracle_weights(d_model, n_heads, n_kv, seed)
    T, dh = x.shape[0], d_model // n_heads
    group = n_heads // n_kv
    q, k, v = x @ Wq, x @ Wk, x @ Wv
    ctx = np.zeros((T, d_model))
    for j in range(n_heads):
        g = j // group
        for t in range(T):
            qt = _oracle_rotate(q[t, j * dh:(j + 1) * dh], t)
            sc = []
            for u in range(t + 1):
                ku = _oracle_rotate(k[u, g * dh:(g + 1) * dh], u)
                sc.append(qt @ ku / np.sqrt(dh))
            sc = np.array(sc)
            w = np.exp(sc - sc.max())
            w /= w.sum()
            ctx[t, j * dh:(j + 1) * dh] = sum(w[u] * v[u, g * dh:(g + 1) * dh] for u in range(t + 1))
    return ctx @ Wo


CONFIGS = [(8, 2, 2, 0), (8, 4, 2, 1), (12, 6, 3, 2), (8, 4, 1, 3), (16, 4, 4, 4), (24, 4, 2, 5)]


def test_hidden_full_forward_matches_a_loop_oracle():
    for d, h, hkv, seed in CONFIGS:
        x = _rng(10 + seed).normal(size=(7, d))
        att = CachedSelfAttention(d, h, hkv, seed=seed)
        assert_close(att.forward_full(x), _oracle(x, d, h, hkv, seed), rtol=1e-8, atol=1e-10)


def test_hidden_default_kv_heads_is_plain_multi_head():
    x = _rng(20).normal(size=(6, 8))
    assert_close(CachedSelfAttention(8, 4, seed=7).forward_full(x), _oracle(x, 8, 4, 4, 7), rtol=1e-8, atol=1e-10)


def test_hidden_incremental_decoding_equals_full_recompute():
    for d, h, hkv, seed in CONFIGS:
        x = _rng(30 + seed).normal(size=(9, d))
        att = CachedSelfAttention(d, h, hkv, seed=seed)
        want = _oracle(x, d, h, hkv, seed)
        cache = att.new_cache(12)
        got = [att.forward_cached(x[:3], cache)]  # prefill a 3-token prompt
        got += [att.forward_cached(x[i:i + 1], cache) for i in range(3, 9)]  # then one token per step
        assert_close(np.concatenate(got), want, rtol=1e-8, atol=1e-10)


def test_hidden_any_chunking_gives_the_same_outputs():
    d, h, hkv, seed = 12, 6, 2, 9
    x = _rng(40).normal(size=(11, d))
    want = _oracle(x, d, h, hkv, seed)
    for trial in range(6):
        r = _rng(50 + trial)
        cuts = sorted(set(r.integers(1, 11, size=r.integers(1, 5)).tolist()))
        bounds = [0] + cuts + [11]
        att = CachedSelfAttention(d, h, hkv, seed=seed)
        cache = att.new_cache(11)
        got = np.concatenate([att.forward_cached(x[a:b], cache) for a, b in zip(bounds, bounds[1:])])
        assert_close(got, want, rtol=1e-8, atol=1e-10, msg=f"chunks {bounds}")


def test_hidden_cache_holds_rotated_keys_and_plain_values():
    d, h, hkv, seed = 8, 4, 2, 11
    x = _rng(60).normal(size=(5, d))
    att = CachedSelfAttention(d, h, hkv, seed=seed)
    cache = att.new_cache(8)
    att.forward_cached(x[:2], cache)
    att.forward_cached(x[2:3], cache)
    att.forward_cached(x[3:5], cache)
    Wq, Wk, Wv, Wo = _oracle_weights(d, h, hkv, seed)
    dh = d // h
    K, V = cache.keys(), cache.values()
    assert K.shape == (hkv, 5, dh) and V.shape == (hkv, 5, dh)
    assert cache.length == 5
    for g in range(hkv):
        for t in range(5):
            assert_close(K[g, t], _oracle_rotate((x @ Wk)[t, g * dh:(g + 1) * dh], t), rtol=1e-9, atol=1e-12)
            assert_close(V[g, t], (x @ Wv)[t, g * dh:(g + 1) * dh], rtol=1e-9, atol=1e-12)


def test_hidden_grouped_query_shrinks_the_cache():
    att = CachedSelfAttention(16, 8, 2, seed=0)
    cache = att.new_cache(4)
    att.forward_cached(_rng(61).normal(size=(4, 16)), cache)
    assert cache.keys().shape == (2, 4, 2)
    assert att.Wk.shape == (16, 4) and att.Wv.shape == (16, 4) and att.Wq.shape == (16, 16)


def test_hidden_bad_head_counts_raise():
    for args in [(10, 4, 4), (8, 4, 3), (12, 6, 4), (12, 4, 2)]:
        try:
            CachedSelfAttention(*args)
        except ValueError:
            continue
        raise AssertionError(f"CachedSelfAttention{args} should raise ValueError")


def test_hidden_overflow_raises_and_leaves_the_cache_alone():
    c = KVCache(1, 2, max_len=3)
    c.append(np.ones((1, 2, 2)), np.ones((1, 2, 2)))
    try:
        c.append(np.ones((1, 2, 2)), np.ones((1, 2, 2)))
    except ValueError:
        pass
    else:
        raise AssertionError("appending past max_len must raise ValueError")
    assert c.length == 2 and c.keys().shape == (1, 2, 2)
    for k, v in [(np.ones((2, 1, 2)), np.ones((2, 1, 2))), (np.ones((1, 1, 3)), np.ones((1, 1, 3))), (np.ones((1, 1, 2)), np.ones((1, 2, 2)))]:
        try:
            c.append(k, v)
        except ValueError:
            continue
        raise AssertionError(f"append of shapes {k.shape}, {v.shape} must raise ValueError")
    assert c.length == 2


def test_hidden_cache_stores_copies():
    c = KVCache(1, 2, max_len=4)
    k = np.ones((1, 1, 2))
    v = np.ones((1, 1, 2))
    c.append(k, v)
    k[...] = 7.0
    v[...] = 7.0
    assert_close(c.keys(), np.ones((1, 1, 2)))
    assert_close(c.values(), np.ones((1, 1, 2)))


def test_hidden_long_decode_is_stable_with_huge_activations():
    d, h, hkv, seed = 8, 2, 1, 13
    x = 400.0 * _rng(70).normal(size=(6, d))  # scores in the thousands
    att = CachedSelfAttention(d, h, hkv, seed=seed)
    full = att.forward_full(x)
    cache = att.new_cache(6)
    inc = np.concatenate([att.forward_cached(x[i:i + 1], cache) for i in range(6)])
    assert np.all(np.isfinite(full)) and np.all(np.isfinite(inc))
    assert_close(inc, full, rtol=1e-7, atol=1e-6)


def test_hidden_kv_cache_bytes():
    assert kv_cache_bytes(2, 1, 4, 10) == 320
    # 32 layers, 8 kv heads of 128, 8192 positions, batch 4, fp16: exactly 4 GiB
    assert kv_cache_bytes(32, 8, 128, 8192, batch=4, bytes_per_elem=2) == 4 * 2 ** 30
    assert kv_cache_bytes(1, 2, 3, 5, batch=7, bytes_per_elem=1) == 2 * 2 * 3 * 5 * 7
    # grouped-query attention: 4x fewer kv heads, 4x less memory
    assert kv_cache_bytes(24, 32, 64, 4096) == 4 * kv_cache_bytes(24, 8, 64, 4096)


def _work_oracle(P, n, cached):
    rows = scores = 0
    length = 0
    for step in range(n):
        if cached:
            new = P if step == 0 else 1
            for i in range(new):
                length += 1
                rows += 1
                scores += length  # the new query attends to every key so far, itself included
        else:
            L = P + step
            rows += L
            scores += L * (L + 1) // 2
    return rows, scores


def test_hidden_decode_work_matches_step_by_step_counting():
    for P in (1, 2, 5, 16):
        for n in (0, 1, 2, 7, 30):
            for cached in (False, True):
                assert tuple(decode_work(P, n, cached)) == _work_oracle(P, n, cached), (P, n, cached)
    for bad in [(0, 3), (4, -1)]:
        try:
            decode_work(*bad, cached=True)
        except ValueError:
            continue
        raise AssertionError(f"decode_work{bad} must raise ValueError")
