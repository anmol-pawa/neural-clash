import math

import numpy as np
from nc_test import assert_close, grad_check


def test_log_sigmoid_values():
    assert_close(log_sigmoid(np.array([0.0])), [-math.log(2)])
    assert_close(log_sigmoid(np.array([-1000.0, 1000.0])), [-1000.0, 0.0])


def test_sequence_logprob_skips_the_prompt():
    logits = toy_logits(4, 3, seed=0)
    logp, grad = sequence_logprob(logits, [0, 2, 1, 1], [0, 0, 1, 1])
    lsm = logits - np.log(np.exp(logits).sum(axis=1, keepdims=True))
    assert_close(logp, lsm[2, 1] + lsm[3, 1])
    assert np.all(grad[:2] == 0), "prompt positions get no gradient"


def test_reward_model_loss_one_pair():
    out = reward_model_loss(np.array([2.0]), np.array([1.0]))
    assert_close(out["loss"], -math.log(1 / (1 + math.exp(-1.0))))
    assert out["accuracy"] == 1.0


def test_dpo_starts_at_log_two():
    pc, pr = np.array([-5.0, -7.0]), np.array([-6.0, -4.0])
    out = dpo_loss(pc, pr, pc.copy(), pr.copy(), beta=0.1)
    assert_close(out["loss"], math.log(2))
    assert out["accuracy"] == 0.0, "a policy equal to the reference has margin 0 on every pair"


def test_dpo_gradient_of_chosen():
    rng = np.random.default_rng(0)
    pc, pr, rc, rr = (rng.normal(size=4) * 3 for _ in range(4))
    out = dpo_loss(pc, pr, rc, rr, beta=0.5)
    grad_check(lambda v: dpo_loss(v, pr, rc, rr, 0.5)["loss"], pc, out["d_chosen"])
