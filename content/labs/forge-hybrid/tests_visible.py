import numpy as np

from nc_test import assert_close

DOCS = [d.split() for d in ["car engine wheel", "auto engine wheel", "car engine", "auto wheel", "soup spoon bowl", "soup bowl"]]


def test_tfidf_weights():
    vocab, idf = fit_tfidf([["a", "a", "b"], ["a", "c"]])
    assert vocab == {"a": 0, "b": 1, "c": 2}
    rare = np.log(3 / 2) + 1
    assert_close(idf, [1.0, rare, rare])
    X = tfidf_matrix(vocab, idf, [["a", "a", "b"], ["zebra"]])
    row = np.array([1 + np.log(2), rare, 0.0])
    assert_close(X, [row / np.linalg.norm(row), [0.0, 0.0, 0.0]])


def test_lsa_links_words_that_never_meet():
    vocab, idf = fit_tfidf(DOCS)
    X = tfidf_matrix(vocab, idf, DOCS)
    q = tfidf_matrix(vocab, idf, [["car"]])
    components, _ = fit_lsa(X, 2)
    assert components.shape == (2, len(vocab))
    assert_close(cosine_scores(q, X)[0, 3], 0.0)
    scores = cosine_scores(embed(components, q), embed(components, X))[0]
    assert scores[3] > 0.9, "'auto wheel' should be close to 'car' with two dimensions"


def test_top_k():
    assert top_k([0.2, 0.9, 0.0, 0.9], 3) == [1, 3, 0]
    assert top_k([0.2, 0.9, 0.5, 0.9], 2, allowed={0, 2}) == [2, 0]


def test_rrf_rewards_agreement():
    # Item 1 is second in both lists: 2/62. Items 0 and 2 are first in one: 1/61.
    assert rrf([[0, 1], [2, 1]]) == [1, 0, 2]


def test_hybrid_uses_ranks_not_scores():
    lexical = [30.0, 20.0, 0.0]
    dense = [0.0, 0.7, 0.8]
    assert hybrid_search(lexical, dense, 2) == [1, 0]
