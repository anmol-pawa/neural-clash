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
    raise NotImplementedError


def exact_dedup(docs):
    """Indices of the documents to keep: the first document of each group whose normalized texts are equal,
    in input order."""
    raise NotImplementedError


def shingles(text, k):
    """The set of character k-shingles (substrings of length k) of normalize_text(text).
    A text shorter than k has no shingles."""
    raise NotImplementedError


def jaccard(a, b):
    """|a & b| / |a | b|; two empty sets count as identical (1.0)."""
    raise NotImplementedError


def minhash_signature(shingle_set, hash_params):
    """One value per hash function: min over the set of (a * shingle_id(s) + b) % MERSENNE.
    An empty set gets MERSENNE in every position. Returns a list of Python ints."""
    raise NotImplementedError


def lsh_candidates(signatures, bands, rows):
    """Candidate pairs (i, j), i < j, sorted, without repeats: documents whose signatures agree on every row
    of at least one band. Band b covers positions b * rows to (b + 1) * rows - 1.
    Raise ValueError unless bands * rows equals the signature length."""
    raise NotImplementedError


def near_dedup(docs, k=5, bands=16, rows=4, threshold=0.7, seed=0):
    """Indices of the documents to keep after near-duplicate removal.
    1. shingles(doc, k) and a MinHash signature with make_hash_params(bands * rows, seed).
    2. lsh_candidates, then keep only the pairs whose true Jaccard is >= threshold (LSH proposes, Jaccard decides).
    3. Confirmed pairs join documents into clusters (connected components); keep the lowest index of each cluster.
    Returns the kept indices in increasing order."""
    raise NotImplementedError


def quality_filter(doc):
    """Heuristic quality rules. Returns the list of rule names the document fails, in this order:
    "too_short"       fewer than 20 words (words = doc.split())
    "word_length"     mean word length outside [3, 10]
    "non_alpha"       fewer than 80% of words contain a letter
    "symbols"         ('#' count + '{' count + '}' count) / words above 0.1
    "repeated_lines"  among non-empty stripped lines, the share that repeat an earlier line is above 0.3
    A document with no words fails only "too_short". Keep a document when the list is empty."""
    raise NotImplementedError


def mixture_weights(sizes, alpha):
    """Sampling weights p_i proportional to sizes[i] ** alpha (alpha = 1: by size; 0 < alpha < 1 flattens
    toward uniform; alpha = 0: uniform). Must stay finite for sizes near 1e300. Returns a numpy array."""
    raise NotImplementedError


def sample_sources(weights, u):
    """Inverse-CDF sampling: for each u in [0, 1), the source i with cdf[i-1] <= u < cdf[i], where cdf is the
    running sum of weights. If rounding leaves cdf[-1] below u, return the last source. Returns a numpy int array."""
    raise NotImplementedError


def epochs_per_source(sizes, weights, total_tokens):
    """How many times each source is seen in a run of total_tokens drawn with weights: weights * total / sizes."""
    raise NotImplementedError
