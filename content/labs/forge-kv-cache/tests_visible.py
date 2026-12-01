import numpy as np
from nc_test import assert_close


def test_cache_grows_one_block_at_a_time():
    c = KVCache(2, 4, max_len=5)
    assert c.length == 0 and c.keys().shape == (2, 0, 4)
    c.append(np.ones((2, 3, 4)), np.zeros((2, 3, 4)))
    c.append(2 * np.ones((2, 1, 4)), np.ones((2, 1, 4)))
    assert c.length == 4
    assert c.keys().shape == (2, 4, 4) and c.values().shape == (2, 4, 4)
    assert_close(c.keys()[:, 3], 2 * np.ones((2, 4)))


def test_token_by_token_decoding_equals_full_recompute():
    att = CachedSelfAttention(8, 2, seed=3)
    x = np.random.default_rng(0).normal(size=(5, 8))
    full = att.forward_full(x)
    cache = att.new_cache(5)
    rows = [att.forward_cached(x[i:i + 1], cache) for i in range(5)]
    assert_close(np.concatenate(rows), full, rtol=1e-9, atol=1e-12)


def test_kv_cache_bytes_counts_keys_and_values():
    # 2 layers, 1 kv head of size 4, 10 positions, batch 1, fp16: 2 * 2 * 1 * 4 * 10 * 2 bytes
    assert kv_cache_bytes(2, 1, 4, 10) == 320


def test_decode_work_small_case():
    # prompt of 2, generate 2: without a cache the passes see 2 then 3 tokens; with one, 2 then 1.
    assert decode_work(2, 2, cached=False) == (5, 3 + 6)
    assert decode_work(2, 2, cached=True) == (3, 3 + 3)
