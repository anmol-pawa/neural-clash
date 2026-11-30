import numpy as np
from nc_test import assert_close


def test_greedy_and_log_softmax():
    assert greedy(np.array([1.0, 3.0, 3.0, 0.0])) == 1  # a tie goes to the lower id
    assert_close(np.exp(log_softmax(np.array([1.0, 2.0, 3.0]))).sum(), 1.0)


def test_temperature_sharpens_and_flattens():
    z = np.array([2.0, 1.0, 0.0])
    cold, warm = apply_temperature(z, 0.5), apply_temperature(z, 2.0)
    assert cold[0] > apply_temperature(z, 1.0)[0] > warm[0]
    assert_close(warm.sum(), 1.0)


def test_filters_renormalise():
    p = np.array([0.5, 0.2, 0.2, 0.1])
    assert_close(top_k_filter(p, 2), [5 / 7, 2 / 7, 0, 0])
    assert_close(top_p_filter(p, 0.6), [5 / 7, 2 / 7, 0, 0])  # 0.5 < 0.6, so the crossing id (0.2) is kept


def test_inverse_cdf_sampling():
    p = np.array([0.25, 0.5, 0.25])
    assert [sample_from(p, u) for u in (0.0, 0.2, 0.25, 0.7, 0.75, 0.99)] == [0, 0, 1, 1, 2, 2]


def test_beam_finds_a_better_sequence_than_greedy():
    # After the prompt, token 0 looks best (0.6) but every continuation of it is uncertain;
    # token 1 (0.4) is followed by a near-certain token.
    table = {(): [0.6, 0.4], (0,): [0.5, 0.5], (1,): [0.05, 0.95]}
    model = lambda prefix: np.log(np.array(table[tuple(prefix)]))
    assert generate(model, [], 1, temperature=0) == [0]
    best_tokens, best_lp = beam_search(model, [], 2, 2)[0]
    assert best_tokens == [1, 1]
    assert_close(best_lp, np.log(0.4 * 0.95))
