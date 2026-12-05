"""Starter file shown to the player. shingle_id, make_hash_params and MERSENNE are given; write the rest."""
import math
import random

import numpy as np

MERSENNE = (1 << 61) - 1  # the prime modulus of the MinHash hash family


def shingle_id(s):
    """32-bit FNV-1a hash of a shingle's UTF-8 bytes (given): the integer each MinHash function hashes."""
    h = 0x811C9DC5
    for byte in s.encode("utf-8"):
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return h


def make_hash_params(num_perm, seed=0):
    """num_perm (a, b) pairs for the hash functions h(x) = (a * x + b) % MERSENNE (given)."""
    rng = random.Random(seed)
    return [(rng.randrange(1, MERSENNE), rng.randrange(0, MERSENNE)) for _ in range(num_perm)]


def normalize_text(text):
    """Lower-case, turn every run of whitespace into one space, strip both ends."""
    return " ".join(text.lower().split())


def exact_dedup(docs):
    """Indices of the documents to keep: the first document of each group whose normalized texts are equal,
    in input order."""
    seen = set()
    keep = []
    for i, doc in enumerate(docs):
        key = normalize_text(doc)
        if key not in seen:
            seen.add(key)
            keep.append(i)
    return keep


def shingles(text, k):
    """The set of character k-shingles (substrings of length k) of normalize_text(text).
    A text shorter than k has no shingles."""
    t = normalize_text(text)
    return {t[i:i + k] for i in range(len(t) - k + 1)}


def jaccard(a, b):
    """|a & b| / |a | b|; two empty sets count as identical (1.0)."""
    if not a and not b:
        return 1.0
    inter = len(a & b)
    return inter / (len(a) + len(b) - inter)


def minhash_signature(shingle_set, hash_params):
    """One value per hash function: min over the set of (a * shingle_id(s) + b) % MERSENNE.
    An empty set gets MERSENNE in every position. Returns a list of Python ints."""
    ids = [shingle_id(s) for s in shingle_set]
    if not ids:
        return [MERSENNE] * len(hash_params)
    xs = np.array(ids, dtype=np.int64)
    with np.errstate(over="ignore"):
        return [int(np.min((np.int64(a) * xs + np.int64(b)) % np.int64(MERSENNE))) for a, b in hash_params]


def lsh_candidates(signatures, bands, rows):
    """Candidate pairs (i, j), i < j, sorted, without repeats: documents whose signatures agree on every row
    of at least one band. Band b covers positions b * rows to (b + 1) * rows - 1.
    Raise ValueError unless bands * rows equals the signature length."""
    if signatures and bands * rows != len(signatures[0]):
        raise ValueError("bands * rows must equal the signature length")
    pairs = set()
    for b in range(bands):
        buckets = {}
        for i, sig in enumerate(signatures):
            buckets.setdefault(tuple(sig[b * rows:(b + 1) * rows]), []).append(i)
        for ids in buckets.values():
            for x in range(len(ids)):
                for y in range(x + 1, len(ids)):
                    pairs.add((ids[x], ids[y]))
    return sorted(pairs)


def near_dedup(docs, k=5, bands=16, rows=4, threshold=0.7, seed=0):
    """Indices of the documents to keep after near-duplicate removal.
    1. shingles(doc, k) and a MinHash signature with make_hash_params(bands * rows, seed).
    2. lsh_candidates, then keep only the pairs whose true Jaccard is >= threshold (LSH proposes, Jaccard decides).
    3. Confirmed pairs join documents into clusters (connected components); keep the lowest index of each cluster.
    Returns the kept indices in increasing order."""
    params = make_hash_params(bands * rows, seed)
    sets = [shingles(d, k) for d in docs]
    sigs = [minhash_signature(s, params) for s in sets]
    parent = list(range(len(docs)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, j in lsh_candidates(sigs, bands, rows):
        if jaccard(sets[i], sets[j]) >= threshold:
            ri, rj = find(i), find(j)
            if ri != rj:
                parent[max(ri, rj)] = min(ri, rj)
    return [i for i in range(len(docs)) if find(i) == i]


def quality_filter(doc):
    """Heuristic quality rules. Returns the list of rule names the document fails, in this order:
    "too_short"       fewer than 20 words (words = doc.split())
    "word_length"     mean word length outside [3, 10]
    "non_alpha"       fewer than 80% of words contain a letter
    "symbols"         ('#' count + '{' count + '}' count) / words above 0.1
    "repeated_lines"  among non-empty stripped lines, the share that repeat an earlier line is above 0.3
    A document with no words fails only "too_short". Keep a document when the list is empty."""
    words = doc.split()
    if not words:
        return ["too_short"]
    failed = []
    if len(words) < 20:
        failed.append("too_short")
    mean_len = sum(len(w) for w in words) / len(words)
    if mean_len < 3 or mean_len > 10:
        failed.append("word_length")
    if sum(any(c.isalpha() for c in w) for w in words) / len(words) < 0.8:
        failed.append("non_alpha")
    if (doc.count("#") + doc.count("{") + doc.count("}")) / len(words) > 0.1:
        failed.append("symbols")
    lines = [ln.strip() for ln in doc.splitlines() if ln.strip()]
    seen, repeats = set(), 0
    for ln in lines:
        if ln in seen:
            repeats += 1
        seen.add(ln)
    if lines and repeats / len(lines) > 0.3:
        failed.append("repeated_lines")
    return failed


def mixture_weights(sizes, alpha):
    """Sampling weights p_i proportional to sizes[i] ** alpha (alpha = 1: by size; 0 < alpha < 1 flattens
    toward uniform; alpha = 0: uniform). Must stay finite for sizes near 1e300. Returns a numpy array."""
    logw = alpha * np.log(np.asarray(sizes, dtype=float))
    w = np.exp(logw - logw.max())
    return w / w.sum()


def sample_sources(weights, u):
    """Inverse-CDF sampling: for each u in [0, 1), the source i with cdf[i-1] <= u < cdf[i], where cdf is the
    running sum of weights. If rounding leaves cdf[-1] below u, return the last source. Returns a numpy int array."""
    cdf = np.cumsum(np.asarray(weights, dtype=float))
    idx = np.searchsorted(cdf, np.asarray(u, dtype=float), side="right")
    return np.minimum(idx, len(cdf) - 1)


def epochs_per_source(sizes, weights, total_tokens):
    """How many times each source is seen in a run of total_tokens drawn with weights: weights * total / sizes."""
    return np.asarray(weights, dtype=float) * total_tokens / np.asarray(sizes, dtype=float)
