import math
import random

import numpy as np
from nc_test import assert_close

VOCAB = (
    "river stone lantern copper orchard meadow signal harbor engine ledger winter amber falcon thistle "
    "quarry beacon willow cinder marble canyon harvest compass velvet ember glacier pepper saddle tunnel "
    "violet anchor bramble crystal dune fable garnet hollow ivory juniper kettle lumen"
).split()


def _words(rng, n):
    return [rng.choice(VOCAB) for _ in range(n)]


def _mutate(words, n, rng):
    words = list(words)
    for i in rng.sample(range(len(words)), n):
        words[i] = rng.choice(VOCAB)
    return words


# ---- independent oracles (plain loops, written differently from the expected solution) ----

def _o_norm(text):
    out, gap = [], False
    for ch in text.lower():
        if ch.isspace():
            gap = True
        else:
            if gap and out:
                out.append(" ")
            gap = False
            out.append(ch)
    return "".join(out)


def _o_shingles(text, k):
    t = _o_norm(text)
    out = set()
    i = 0
    while i + k <= len(t):
        out.add(t[i:i + k])
        i += 1
    return out


def _o_jaccard(a, b):
    union = a | b
    return 1.0 if not union else len(a & b) / len(union)


def _o_signature(sset, params):
    sig = []
    for a, b in params:
        best = MERSENNE
        for s in sset:
            v = (a * shingle_id(s) + b) % MERSENNE
            if v < best:
                best = v
        sig.append(best)
    return sig


def _o_candidates(sigs, bands, rows):
    out = []
    for i in range(len(sigs)):
        for j in range(i + 1, len(sigs)):
            if any(sigs[i][b * rows:(b + 1) * rows] == sigs[j][b * rows:(b + 1) * rows] for b in range(bands)):
                out.append((i, j))
    return out


def _o_near_dedup(docs, k, bands, rows, threshold, seed):
    params = make_hash_params(bands * rows, seed)
    sets = [_o_shingles(d, k) for d in docs]
    sigs = [_o_signature(s, params) for s in sets]
    adj = {i: [] for i in range(len(docs))}
    for i, j in _o_candidates(sigs, bands, rows):
        if _o_jaccard(sets[i], sets[j]) >= threshold:
            adj[i].append(j)
            adj[j].append(i)
    keep, seen = [], set()
    for i in range(len(docs)):
        if i in seen:
            continue
        keep.append(i)
        stack = [i]
        seen.add(i)
        while stack:
            for nb in adj[stack.pop()]:
                if nb not in seen:
                    seen.add(nb)
                    stack.append(nb)
    return keep


def _corpus(seed, n_base=12, words=40):
    """Seeded documents with planted exact and near duplicates (and some unrelated ones)."""
    rng = random.Random(seed)
    docs = []
    for _ in range(n_base):
        base = _words(rng, words)
        docs.append(" ".join(base))
        r = rng.random()
        if r < 0.3:
            docs.append(" ".join(_mutate(base, rng.randint(1, 3), rng)))
        elif r < 0.45:
            docs.append(" ".join(w.upper() if rng.random() < 0.2 else w for w in base) + "  ")
        elif r < 0.6:
            docs.append(" ".join(_mutate(base, rng.randint(6, 12), rng)))
    rng.shuffle(docs)
    return docs


# ---- normalisation and exact dedup ----

def test_normalize_text_cases():
    for t in ["  A\tb\n\nC  ", "", "   ", "MiXeD Case", "tab\tand\r\nnewline", "x"]:
        assert normalize_text(t) == _o_norm(t), t


def test_exact_dedup_keeps_first_in_order():
    docs = ["b", "A  a", "B", "a a", "c", "\tb\n", "C"]
    assert exact_dedup(docs) == [0, 1, 4]
    assert exact_dedup([]) == []
    rng = random.Random(3)
    docs = [" ".join(_words(rng, 3)) for _ in range(30)]
    docs += [d.upper() + " " for d in docs[:10]]
    rng.shuffle(docs)
    expect, seen = [], set()
    for i, d in enumerate(docs):
        if _o_norm(d) not in seen:
            seen.add(_o_norm(d))
            expect.append(i)
    assert exact_dedup(docs) == expect


# ---- shingles, Jaccard, MinHash ----

def test_shingles_match_oracle():
    rng = random.Random(4)
    for k in (1, 3, 5, 9):
        for _ in range(10):
            t = " ".join(_words(rng, rng.randint(0, 6)))
            assert set(shingles(t, k)) == _o_shingles(t, k), (t, k)
    assert shingles("abc", 3) == {"abc"}
    assert shingles("abc", 4) == set()


def test_jaccard_values():
    assert_close(jaccard(set(), set()), 1.0)
    assert_close(jaccard({"x"}, set()), 0.0)
    assert_close(jaccard({1, 2, 3}, {2, 3, 4, 5}), 0.4)


def test_minhash_matches_oracle_exactly():
    params = make_hash_params(24, seed=5)
    rng = random.Random(5)
    for _ in range(8):
        s = _o_shingles(" ".join(_words(rng, 12)), 5)
        got = [int(v) for v in minhash_signature(s, params)]
        assert got == _o_signature(s, params)
    assert [int(v) for v in minhash_signature(set(), params)] == [MERSENNE] * 24


def test_minhash_has_no_overflow():
    # a is up to 2**61 and shingle ids up to 2**32: the product needs about 93 bits, so it must be exact
    # Python-integer arithmetic. int64 numpy maths wraps around silently and gives a different minimum.
    params = [((1 << 61) - 2, 12345), ((1 << 60) + 7, 0)]
    s = {"zzzz", "qqqq", "été!"}
    assert [int(v) for v in minhash_signature(s, params)] == _o_signature(s, params)


def test_minhash_agreement_estimates_jaccard():
    params = make_hash_params(256, seed=11)
    rng = random.Random(11)
    for n_changed in (2, 6, 12, 20):
        base = _words(rng, 40)
        a, b = _o_shingles(" ".join(base), 5), _o_shingles(" ".join(_mutate(base, n_changed, rng)), 5)
        sa, sb = minhash_signature(a, params), minhash_signature(b, params)
        est = sum(int(x) == int(y) for x, y in zip(sa, sb)) / 256
        assert abs(est - _o_jaccard(a, b)) < 0.1, (n_changed, est, _o_jaccard(a, b))


# ---- LSH ----

def test_lsh_candidates_match_oracle():
    rng = random.Random(6)
    for bands, rows in ((4, 2), (2, 4), (8, 1), (1, 8)):
        sigs = [[rng.randrange(3) for _ in range(8)] for _ in range(14)]
        got = [tuple(int(v) for v in p) for p in lsh_candidates(sigs, bands, rows)]
        assert got == _o_candidates(sigs, bands, rows), (bands, rows)


def test_lsh_band_boundaries():
    # Documents 0 and 1 agree on positions 2 and 3 only: one band of rows (2, 3) when rows = 2,
    # but no full band when the bands are (0, 1, 2) and (3, 4, 5).
    sigs = [[1, 2, 3, 4, 5, 6], [9, 9, 3, 4, 9, 9]]
    assert [tuple(p) for p in lsh_candidates(sigs, 3, 2)] == [(0, 1)]
    assert list(lsh_candidates(sigs, 2, 3)) == []
    assert list(lsh_candidates([[7, 7], [7, 7], [7, 7]], 1, 2)) == [(0, 1), (0, 2), (1, 2)]


def test_lsh_rejects_bad_band_shape():
    for bands, rows in ((3, 3), (2, 5), (4, 1)):
        try:
            lsh_candidates([[0] * 8, [1] * 8], bands, rows)
        except ValueError:
            continue
        raise AssertionError(f"bands={bands}, rows={rows} on length-8 signatures must raise ValueError")


# ---- near dedup ----

def test_near_dedup_matches_oracle_on_seeded_corpora():
    for seed, (bands, rows, thr) in enumerate([(16, 4, 0.7), (8, 2, 0.6), (20, 5, 0.8), (4, 1, 0.5)]):
        docs = _corpus(100 + seed)
        got = [int(i) for i in near_dedup(docs, k=5, bands=bands, rows=rows, threshold=thr, seed=seed)]
        assert got == _o_near_dedup(docs, 5, bands, rows, thr, seed), (seed, bands, rows, thr)


def test_near_dedup_verifies_candidates():
    # With a single 1-row band, any two documents whose MinHash agree in that one position are candidates:
    # that is a cheap, very noisy filter. The exact Jaccard check must throw the false positives out.
    rng = random.Random(21)
    base = _words(rng, 30)
    docs = [" ".join(base), " ".join(_mutate(base, 12, rng)), " ".join(_mutate(base, 14, rng))]
    params = make_hash_params(1, seed=0)
    sets = [_o_shingles(d, 5) for d in docs]
    sigs = [_o_signature(s, params) for s in sets]
    false_pos = [(i, j) for i, j in _o_candidates(sigs, 1, 1) if _o_jaccard(sets[i], sets[j]) < 0.8]
    seed = 0
    while not false_pos:
        seed += 1
        params = make_hash_params(1, seed=seed)
        sigs = [_o_signature(s, params) for s in sets]
        false_pos = [(i, j) for i, j in _o_candidates(sigs, 1, 1) if _o_jaccard(sets[i], sets[j]) < 0.8]
    assert [int(i) for i in near_dedup(docs, k=5, bands=1, rows=1, threshold=0.8, seed=seed)] == [0, 1, 2]


def test_near_dedup_clusters_are_transitive():
    # a ~ b and b ~ c above the threshold, but a and c are not: all three are one cluster, keep only a.
    rng = random.Random(7)
    a = _words(rng, 40)
    b = _mutate(a, 4, random.Random(1))
    c = _mutate(b, 4, random.Random(2))
    A, B, C = (_o_shingles(" ".join(x), 5) for x in (a, b, c))
    assert _o_jaccard(A, B) >= 0.7 and _o_jaccard(B, C) >= 0.7 and _o_jaccard(A, C) < 0.7
    docs = [" ".join(c), "unrelated words about " + " ".join(_words(rng, 30)), " ".join(a), " ".join(b)]
    assert [int(i) for i in near_dedup(docs, k=5, bands=32, rows=2, threshold=0.7, seed=3)] == [0, 1]


def test_near_dedup_keeps_the_lowest_index():
    base = "the lantern by the harbor burned all winter long while the ledger filled with amber notes"
    docs = ["a different document on canyon quarry marble and dune", base + ".", base, base + "!"]
    assert [int(i) for i in near_dedup(docs, k=4, bands=16, rows=2, threshold=0.8, seed=2)] == [0, 1]


# ---- quality filter ----

def _doc(words, per_line=10):
    return "\n".join(" ".join(words[i:i + per_line]) for i in range(0, len(words), per_line))


def test_quality_filter_boundaries():
    good = [VOCAB[i % len(VOCAB)] for i in range(20)]
    assert quality_filter(_doc(good)) == []                          # exactly 20 words is enough
    assert quality_filter(_doc(good[:19])) == ["too_short"]
    assert quality_filter("") == ["too_short"]
    assert quality_filter("   \n  ") == ["too_short"]
    # mean word length exactly 3 and exactly 10 pass; just outside fails
    assert quality_filter(" ".join(["abc"] * 20)) == []
    assert quality_filter(" ".join(["abcdefghij"] * 20)) == []
    assert quality_filter(" ".join(["abc"] * 19 + ["ab"])) == ["word_length"]
    assert quality_filter(" ".join(["abcdefghij"] * 19 + ["abcdefghijk"])) == ["word_length"]


def test_quality_filter_ratios():
    words = [VOCAB[i % len(VOCAB)] for i in range(16)]
    assert quality_filter(" ".join(words + ["1234"] * 4)) == []                # exactly 80% contain a letter
    assert quality_filter(" ".join(words[:15] + ["1234"] * 5)) == ["non_alpha"]
    assert quality_filter(" ".join(words[:15] + ["v2.0"] * 5)) == []          # a word with a digit and a letter counts


def test_quality_filter_symbol_ratio():
    sym = [VOCAB[i % len(VOCAB)] for i in range(20)]
    assert quality_filter(" ".join(sym[:18] + ["#tag", "x{y"])) == []           # 2 / 20 = 0.1 passes
    assert quality_filter(" ".join(sym[:18] + ["#tag", "{y}"])) == ["symbols"]  # 3 / 20 fails


def test_quality_filter_repeated_lines():
    line = "the copper engine hums under the willow"
    other = [" ".join(VOCAB[i:i + 7]) for i in range(0, 35, 7)]
    unique = " ".join(VOCAB[35:42])
    ok = "\n".join(other[:5] + [line] * 2 + ["", "  "] + other[:2] + [unique])  # 10 lines, 3 repeats = 0.3
    assert quality_filter(ok) == []
    bad = "\n".join(other[:4] + [line] * 4 + ["", ""] + other[:2])            # 10 lines, 5 repeats
    assert quality_filter(bad) == ["repeated_lines"]
    # lines are stripped before comparing, so these four spellings of one line are three repeats
    spaced = "\n".join(other[:4] + ["  " + line, line + " ", " " + line + " ", line] + other[:2])
    assert quality_filter(spaced) == ["repeated_lines"]


def test_quality_filter_reports_rules_in_order():
    junk = "\n".join(["## {} ## 12 34"] * 6)  # 30 words, all short, no letters, symbol-heavy, repeated
    assert quality_filter(junk) == ["word_length", "non_alpha", "symbols", "repeated_lines"]
    short_junk = "## {} ## 12"
    assert quality_filter(short_junk) == ["too_short", "word_length", "non_alpha", "symbols"]


# ---- mixtures ----

def test_mixture_weights_formula():
    sizes = [5e9, 1e9, 2e8, 3e7]
    for alpha in (0.0, 0.3, 0.5, 0.7, 1.0, 1.5):
        w = np.array(sizes) ** alpha
        assert_close(mixture_weights(sizes, alpha), w / w.sum(), rtol=1e-10)
    w = np.asarray(mixture_weights(sizes, 0.5))
    assert w[-1] > 3e7 / sum(sizes)  # alpha < 1 up-weights the smallest source


def test_mixture_weights_stable_for_huge_sizes():
    w = np.asarray(mixture_weights([1e300, 1e299, 1e290], 2.0), dtype=float)
    assert np.all(np.isfinite(w))
    assert_close(w, np.array([1.0, 1e-2, 1e-20]) / 1.01000000000000000001, rtol=1e-9)
    w = np.asarray(mixture_weights([1e-300, 1e-301], 3.0), dtype=float)
    assert_close(w, np.array([1.0, 1e-3]) / 1.001, rtol=1e-9)


def test_sample_sources_boundaries():
    w = [0.25, 0.25, 0.5]
    u = [0.0, 0.2499, 0.25, 0.4999, 0.5, 0.75, 0.999999]
    assert np.asarray(sample_sources(w, u)).tolist() == [0, 0, 1, 1, 2, 2, 2]
    # a source with zero weight is never picked, even at its own boundary
    assert np.asarray(sample_sources([0.5, 0.0, 0.5], [0.5, 0.49, 0.51])).tolist() == [2, 0, 2]
    # weights that sum a little below 1: the last source takes the remainder
    assert np.asarray(sample_sources([0.25, 0.25, 0.25, 0.2499999], [0.99999995])).tolist() == [3]


def test_sample_sources_frequencies():
    sizes = [8e9, 2e9, 5e8]
    w = np.asarray(mixture_weights(sizes, 0.6))
    u = np.random.default_rng(0).random(200_000)
    counts = np.bincount(np.asarray(sample_sources(w, u)), minlength=3) / u.size
    assert_close(counts, w, atol=0.005)


def test_epochs_per_source():
    sizes = [8e9, 2e9, 5e8]
    w = np.asarray(mixture_weights(sizes, 0.6))
    assert_close(epochs_per_source(sizes, w, 1e10), w * 1e10 / np.array(sizes), rtol=1e-12)
    # sampling by size (alpha = 1) sees every source the same number of times
    w1 = mixture_weights(sizes, 1.0)
    e = np.asarray(epochs_per_source(sizes, w1, 2.1e10))
    assert_close(e, [2.0, 2.0, 2.0])
