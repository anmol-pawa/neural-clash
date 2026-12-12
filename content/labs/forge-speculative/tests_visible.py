import numpy as np
from nc_test import assert_close


def test_acceptance_rate_is_the_overlap():
    assert_close(acceptance_rate([0.5, 0.3, 0.2], [0.2, 0.3, 0.5]), 0.7)


def test_residual_keeps_what_the_draft_under_covers():
    assert_close(residual([0.5, 0.3, 0.2], [0.2, 0.3, 0.5]), [1.0, 0.0, 0.0])


def test_output_law_is_the_target():
    p, q = np.array([0.1, 0.6, 0.3]), np.array([0.5, 0.25, 0.25])
    assert_close(output_law(p, q), p)


def test_verify_keeps_or_resamples():
    p, q = [0.2, 0.8], [0.5, 0.5]
    assert verify_token(p, q, 0, 0.3, 0.5) == (0, True)
    assert verify_token(p, q, 0, 0.5, 0.5) == (1, False)


def test_expected_tokens():
    assert_close(expected_tokens(0.8, 4), 3.3616)
