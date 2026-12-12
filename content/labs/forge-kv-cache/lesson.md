# Forge 16: the KV cache

A decoder generates one token per forward pass. Done naively, pass number 50 recomputes the queries, keys and values of all 49 earlier tokens even though nothing about them changed: causal attention means a token's key and value depend only on that token and its position, never on what comes after it. The KV cache keeps those keys and values from earlier passes, so each new pass only projects the new token and lets its single query read the stored rows. Every production LLM server does this. You will build one, prove it changes nothing about the outputs, and count what it saves.

## What is cached, and why not the queries

A new token's query is used once, by that token, in that pass, then never again, so it is not worth keeping. Its key and value are read by every later token. So the cache stores K and V per layer, with shape (kv heads, positions, head size), and grows by one position per generated token. Outputs of earlier tokens are not recomputed at all: they were already emitted.

## Positions are absolute

With rotary embeddings the key at position u is rotated by an angle proportional to u before it is cached, and the query at position p is rotated by p, so their dot product depends on p - u. The new tokens in a pass therefore start at position cache.length, not 0. Restarting positions per chunk is the most common KV-cache bug, and it is silent: the code runs, the shapes are right, and the text just gets worse. That is why the main test here is an equality, not a shape check.

## One attention routine for prefill and decode

Serving has two phases. Prefill pushes the whole prompt through in one pass (many queries, cache empty). Decode adds one token per pass (one query, cache full). Chunked prefill splits a long prompt into pieces. If you write the causal rule in absolute positions (query at p may read key at u when u <= p), one routine handles all three. The bug to avoid is a mask built as if the chunk started at 0: a lone decode token would then see only the oldest key.

## Grouped-query attention

The cache is often the largest thing in GPU memory during serving, and it scales with the number of key/value heads. Multi-query attention shares one K/V head among all query heads; grouped-query attention shares each K/V head among a group. Query head j reads K/V head j // group. With 32 query heads and 8 K/V heads the cache is 4 times smaller, at a usually small quality cost that is measured, not assumed. The memory is

bytes = 2 x layers x kv heads x head size x positions x batch x bytes per element

where the 2 is keys plus values. For 32 layers, 8 K/V heads of size 128, 8,192 positions, a batch of 4 and 16-bit numbers, that is exactly 4 GiB, before the weights. Your kv_cache_bytes must reproduce it.

## What the cache saves, counted

Without a cache, the pass that sees L tokens does L rows of K/V projection and L(L+1)/2 causal scores, so producing n tokens costs work that grows with n cubed in the scores. With a cache each decode step does one row and L scores, so per-token cost grows linearly with context instead of quadratically. decode_work counts both exactly; The speed-up bench below the editor (unlocked once the hidden checks pass) times both on your own code, beside these exact ratios.

## Honest limits

The cache trades compute for memory, and long contexts move the bottleneck to memory capacity and bandwidth: each decode step must read the whole cache. Real servers add paging (fixed-size cache blocks, so many requests share GPU memory without fragmentation), prefix sharing between requests with the same system prompt, eviction or sliding windows, and quantised caches. Those are covered conceptually in the Interchange; here the goal is a cache that is exactly right.

Further reading: the multi-query attention paper (Shazeer, "Fast Transformer Decoding: One Write-Head is All You Need"), the grouped-query attention paper (Ainslie et al.), and the PagedAttention paper (Kwon et al.).
