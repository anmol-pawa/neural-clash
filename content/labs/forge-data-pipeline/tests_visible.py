import numpy as np
from nc_test import assert_close


def test_exact_dedup_ignores_case_and_spacing():
    docs = ["Hello  World", "hello world", "Goodbye", "  HELLO world \n"]
    assert normalize_text(docs[0]) == "hello world"
    assert exact_dedup(docs) == [0, 2]


def test_shingles_and_jaccard():
    assert shingles("Abcd", 3) == {"abc", "bcd"}
    assert shingles("ab", 3) == set()
    assert_close(jaccard({"a", "b"}, {"b", "c"}), 1 / 3)


def test_minhash_and_lsh_find_the_copy():
    params = make_hash_params(8, seed=1)
    docs = ["the river carries silt to the sea", "the river carries silt to the sea!", "a quiet field of wheat"]
    sigs = [minhash_signature(shingles(d, 4), params) for d in docs]
    assert len(sigs[0]) == 8
    assert (0, 1) in lsh_candidates(sigs, 4, 2)
    assert near_dedup(docs, k=4, bands=4, rows=2, threshold=0.7, seed=1) == [0, 2]


def test_quality_filter_flags_a_short_doc():
    assert quality_filter("too short to keep") == ["too_short"]


def test_mixture_and_sampling():
    w = mixture_weights([300, 100], 1.0)
    assert_close(w, [0.75, 0.25])
    assert_close(mixture_weights([300, 100], 0.0), [0.5, 0.5])
    assert np.asarray(sample_sources(w, [0.0, 0.74, 0.75, 0.99])).tolist() == [0, 0, 1, 1]
    assert_close(epochs_per_source([300, 100], w, 800), [2.0, 2.0])
