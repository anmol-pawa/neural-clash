import math

import numpy as np

from nc_test import assert_close


def _raises(fn, *args):
    try:
        fn(*args)
    except ValueError:
        return True
    return False


def _random_docs(rng, n, vocab="abcdefgh"):
    # Skewed on purpose: "a" is in most documents, "h" in few. Some documents are empty.
    p = 2.0 ** -np.arange(len(vocab))
    return [list(rng.choice(list(vocab), size=rng.integers(0, 14), p=p / p.sum())) for _ in range(n)]


def test_idf_matches_a_scan():
    rng = np.random.default_rng(1)
    for _ in range(40):
        docs = _random_docs(rng, int(rng.integers(1, 12))) + [["a", "a"]]
        vocab, idf = fit_tfidf(docs)
        assert list(vocab) == list(dict.fromkeys(t for d in docs for t in d)), "columns follow first appearance"
        assert list(vocab.values()) == list(range(len(vocab)))
        want = [math.log((1 + len(docs)) / (1 + sum(t in d for d in docs))) + 1 for t in vocab]
        assert_close(idf, want)


def test_a_term_in_every_document_keeps_weight():
    _, idf = fit_tfidf([["a", "b"], ["a"], ["a", "c"]])
    assert_close(idf[0], 1.0)


def test_rows_match_the_definition():
    rng = np.random.default_rng(2)
    for _ in range(40):
        docs = _random_docs(rng, 8) + [["a", "b"]]
        vocab, idf = fit_tfidf(docs)
        other = _random_docs(rng, 3) + [["a", "zebra", "a", "a"]]
        X = tfidf_matrix(vocab, idf, other)
        assert X.shape == (len(other), len(vocab))
        for row, d in zip(X, other):
            want = np.array([(1 + math.log(d.count(t))) * idf[j] if t in d else 0.0 for t, j in vocab.items()])
            length = math.sqrt(float(want @ want))
            assert_close(row, want / length if length else want)


def test_text_with_no_known_word_is_a_zero_row():
    vocab, idf = fit_tfidf([["a", "b"], ["b"]])
    X = tfidf_matrix(vocab, idf, [["zebra"], []])
    assert np.all(X == 0), "no nan and no weight"


def _matrix(rng, rows, cols, singular):
    """A matrix with known, well separated singular values."""
    U, _ = np.linalg.qr(rng.normal(size=(rows, len(singular))))
    V, _ = np.linalg.qr(rng.normal(size=(cols, len(singular))))
    return (U * np.array(singular)) @ V.T, V


def test_lsa_keeps_the_strongest_directions():
    rng = np.random.default_rng(3)
    singular = [5.0, 3.0, 2.0, 1.0]
    for rows, cols in [(9, 6), (6, 11)]:
        X, V = _matrix(rng, rows, cols, singular)
        for dims in (1, 2, 3, 4):
            C, energy = fit_lsa(X, dims)
            assert C.shape == (dims, cols)
            assert_close(C @ C.T, np.eye(dims), atol=1e-8)
            # Signs are arbitrary, so compare the projection matrices.
            assert_close(C.T @ C, V[:, :dims] @ V[:, :dims].T, atol=1e-8)
            assert_close(energy, sum(s * s for s in singular[:dims]) / sum(s * s for s in singular), atol=1e-8)


def test_lsa_drops_noise_directions():
    X, _ = _matrix(np.random.default_rng(4), 8, 7, [4.0, 2.0])
    C, energy = fit_lsa(X, 5)
    assert C.shape == (2, 7), f"the matrix has rank 2, got {C.shape[0]} components"
    assert_close(energy, 1.0, atol=1e-8)
    C, energy = fit_lsa(np.zeros((3, 4)), 2)
    assert C.shape == (0, 4) and energy == 0
    assert _raises(fit_lsa, X, 0) and _raises(fit_lsa, X, -1)


def test_all_dimensions_give_tfidf_cosine_back():
    rng = np.random.default_rng(5)
    docs = _random_docs(rng, 12) + [["a", "b"]]
    vocab, idf = fit_tfidf(docs)
    X = tfidf_matrix(vocab, idf, docs)
    C, _ = fit_lsa(X, 99)
    E = embed(C, X)
    assert E.shape == (len(docs), C.shape[0])
    assert_close(E @ E.T, X @ X.T, atol=1e-8)
    assert_close(cosine_scores(E, E), X @ X.T, atol=1e-8)


def test_cosine_ignores_length_and_survives_zero_rows():
    rng = np.random.default_rng(6)
    Q, D = rng.normal(size=(3, 4)), rng.normal(size=(5, 4))
    want = [[float(q @ d) / math.sqrt(float(q @ q) * float(d @ d)) for d in D] for q in Q]
    assert_close(cosine_scores(Q, D), want)
    assert_close(cosine_scores(Q * 7, D * 0.01), want)
    Q[1] = 0
    D[2] = 0
    S = cosine_scores(Q, D)
    assert np.all(S[1] == 0) and np.all(S[:, 2] == 0), "a zero row has cosine 0 with everything"


def test_top_k_matches_a_full_sort():
    rng = np.random.default_rng(7)
    for _ in range(100):
        n = int(rng.integers(1, 15))
        scores = rng.integers(-2, 5, size=n) / 4  # many ties
        allowed = None if rng.random() < 0.3 else set(np.flatnonzero(rng.random(n) < 0.5).tolist())
        k = int(rng.integers(1, 8))
        pool = [i for i in range(n) if scores[i] > 0 and (allowed is None or i in allowed)]
        want = sorted(pool, key=lambda i: (-scores[i], i))[:k]
        assert list(top_k(scores, k, allowed)) == want


def test_rounding_noise_is_not_a_result():
    assert list(top_k(np.array([3e-17, 0.4, -2e-17, 0.0]), 4)) == [1]


def test_filter_comes_before_the_cut():
    scores = [0.9, 0.8, 0.7, 0.6, 0.5]
    assert list(top_k(scores, 2, {3, 4})) == [3, 4], "two allowed items match, so two must come back"
    assert list(top_k(scores, 2, set())) == [], "an empty set allows nothing"


def test_rrf_matches_exact_fractions():
    from fractions import Fraction

    rng = np.random.default_rng(8)
    for _ in range(100):
        lists = [rng.permutation(9)[: rng.integers(0, 9)].tolist() for _ in range(int(rng.integers(1, 4)))]
        k = int(rng.choice([0, 1, 10, 60]))
        totals = {i: sum(Fraction(1, k + ls.index(i) + 1) for ls in lists if i in ls) for ls0 in lists for i in ls0}
        got = list(rrf(lists, k))
        assert sorted(got) == sorted(totals), "every item found by any list appears once"
        for a, b in zip(got, got[1:]):
            # Totals that are equal as fractions can differ in the last bit as floats: accept either order for those.
            simple = max(sum(a in ls for ls in lists), sum(b in ls for ls in lists)) == 1
            assert totals[a] > totals[b] or (totals[a] == totals[b] and (a < b or not simple)), f"{lists}, k={k}: {got}"


def test_rrf_constant_sets_how_much_first_place_counts():
    assert list(rrf([[0, 1], [2, 1]], 60)) == [1, 0, 2], "60: agreement wins"
    assert list(rrf([[5, 1, 2], [3, 1, 4]], 0)) == [1, 3, 5, 2, 4], "0: 1/2 + 1/2 ties with 1/1, lower index first"
    assert list(rrf([[0, 9, 1], [2, 8, 1]], 0)) == [0, 2, 1, 8, 9], "0: two third places (2/3) lose to one first place"
    assert list(rrf([[], [4, 3]])) == [4, 3]
    assert list(rrf([])) == []


def test_missing_items_earn_nothing():
    # Item 7 leads a list of one; items 0 and 1 are in the long list only. Rank 1 beats rank 2, and no list adds a consolation.
    assert list(rrf([[0, 1, 2, 3], [7]])) == [0, 7, 1, 2, 3]
    assert list(rrf([[1, 2, 3, 0], [0]], 0)) == [0, 1, 2, 3]
    assert list(rrf([[4, 5], [6, 5, 7, 8, 9]], 1)) == [5, 4, 6, 7, 8, 9]


def _slow_hybrid(lexical, dense, k, depth, allowed):
    n = len(lexical)
    total = [0.0] * n
    for scores in (lexical, dense):
        pool = [i for i in range(n) if scores[i] > 1e-9 and (allowed is None or i in allowed)]
        for rank, i in enumerate(sorted(pool, key=lambda i: (-scores[i], i))[:depth], start=1):
            total[i] += 1 / (60 + rank)
    return sorted((i for i in range(n) if total[i] > 0), key=lambda i: (-total[i], i))[:k]


def test_hybrid_matches_a_slow_version():
    rng = np.random.default_rng(9)
    for _ in range(150):
        n = int(rng.integers(3, 25))
        lexical = np.where(rng.random(n) < 0.4, 0, rng.gamma(2, 5, n))
        dense = rng.uniform(-0.3, 1, n)
        allowed = None if rng.random() < 0.4 else set(np.flatnonzero(rng.random(n) < 0.5).tolist())
        k, depth = int(rng.integers(1, 6)), int(rng.integers(3, 12))
        got = list(hybrid_search(lexical, dense, k, depth, allowed))
        assert got == _slow_hybrid(lexical, dense, k, depth, allowed), f"k={k}, depth={depth}, allowed={allowed}"


def test_hybrid_does_not_care_about_score_scale():
    rng = np.random.default_rng(10)
    lexical, dense = rng.gamma(2, 5, 30), rng.uniform(0, 1, 30)
    want = list(hybrid_search(lexical, dense, 10))
    assert list(hybrid_search(lexical * 1000, dense, 10)) == want
    assert list(hybrid_search(lexical, dense ** 3, 10)) == want


def test_hybrid_fuses_deep_lists():
    # Item 2 is third for both retrievers. Fusing only the top 1 of each list would never see it.
    lexical = [9.0, 8.0, 7.0, 0.0, 0.0]
    dense = [0.0, 0.0, 0.7, 0.9, 0.8]
    assert list(hybrid_search(lexical, dense, 1)) == [2]
