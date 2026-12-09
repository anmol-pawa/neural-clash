import math

import numpy as np
from nc_test import assert_close, grad_check


def _pairs(n, seed, spread=3.0):
    rng = np.random.default_rng(seed)
    return tuple(rng.normal(size=n) * spread - 20.0 for _ in range(4))


def test_log_sigmoid_matches_math_and_is_stable():
    xs = np.linspace(-30, 30, 61)
    assert_close(log_sigmoid(xs), [-math.log1p(math.exp(-v)) for v in xs], rtol=1e-12)
    with np.errstate(over="raise", divide="raise", invalid="raise"):
        out = log_sigmoid(np.array([-1000.0, -745.5, 40.0, 1000.0]))
    assert np.all(np.isfinite(out)), f"log_sigmoid must stay finite, got {out}"
    assert_close(out[:2], [-1000.0, -745.5], rtol=1e-12)
    assert_close(out[2], -math.exp(-40.0), rtol=1e-9, atol=0.0, msg="log_sigmoid(40) lost all precision;")
    assert out[3] == 0.0


def test_sigmoid_values_and_stability():
    xs = np.linspace(-30, 30, 61)
    assert_close(sigmoid(xs), [1 / (1 + math.exp(-v)) for v in xs], rtol=1e-12)
    with np.errstate(over="raise", divide="raise", invalid="raise"):
        out = sigmoid(np.array([-1000.0, 0.0, 1000.0]))
    assert_close(out, [0.0, 0.5, 1.0], atol=0.0)


def _oracle_logprob(logits, tokens, mask):
    total = 0.0
    for t, (row, tok, m) in enumerate(zip(logits, tokens, mask)):
        if m:
            top = max(row)
            total += row[tok] - top - math.log(sum(math.exp(v - top) for v in row))
    return total


CASES = [
    # T, V, seed, prompt length
    (6, 5, 0, 2),
    (4, 7, 1, 0),
    (8, 3, 2, 5),
]


def _case(T, V, seed, n_prompt):
    rng = np.random.default_rng(seed + 100)
    tokens = rng.integers(0, V, size=T)
    mask = np.array([0] * n_prompt + [1] * (T - n_prompt))
    return toy_logits(T, V, seed), tokens, mask


def test_sequence_logprob_matches_loop_oracle():
    for cfg in CASES:
        logits, tokens, mask = _case(*cfg)
        logp, _ = sequence_logprob(logits, tokens, mask)
        assert_close(logp, _oracle_logprob(logits.tolist(), tokens.tolist(), mask.tolist()), rtol=1e-12)


def test_sequence_logprob_is_a_sum_not_a_mean():
    logits, tokens, mask = _case(*CASES[1])
    one, _ = sequence_logprob(logits[:2], tokens[:2], mask[:2])
    two, _ = sequence_logprob(np.vstack([logits[:2], logits[:2]]), np.concatenate([tokens[:2], tokens[:2]]),
                              np.ones(4))
    assert_close(two, 2 * one, rtol=1e-12, msg="repeating the response must double its log-probability;")


def test_sequence_logprob_is_stable_for_huge_logits():
    logits, tokens, mask = _case(*CASES[0])
    with np.errstate(over="raise", divide="raise", invalid="raise"):
        big, grad = sequence_logprob(logits * 300 + 5000.0, tokens, mask)
    assert np.isfinite(big) and np.all(np.isfinite(grad))
    assert_close(big, _oracle_logprob((logits * 300 + 5000.0).tolist(), tokens.tolist(), mask.tolist()), rtol=1e-9)


def test_sequence_logprob_gradient():
    for cfg in CASES:
        logits, tokens, mask = _case(*cfg)
        _, grad = sequence_logprob(logits, tokens, mask)
        grad_check(lambda v: sequence_logprob(v, tokens, mask)[0], logits, grad)
        assert np.all(grad[mask == 0] == 0), "prompt positions must get exactly zero gradient"
        assert_close(grad.sum(axis=1), np.zeros(len(tokens)), atol=1e-12, msg="each row of onehot - softmax sums to 0;")


def test_reward_model_loss_values():
    rng = np.random.default_rng(7)
    rc, rr = rng.normal(size=9) * 2, rng.normal(size=9) * 2
    out = reward_model_loss(rc, rr)
    assert_close(out["loss"], np.mean([math.log1p(math.exp(-(a - b))) for a, b in zip(rc, rr)]), rtol=1e-12)
    assert_close(out["accuracy"], np.mean(rc > rr), rtol=0, atol=0)


def test_reward_model_gradients():
    rng = np.random.default_rng(8)
    rc, rr = rng.normal(size=6) * 2, rng.normal(size=6) * 2
    out = reward_model_loss(rc, rr)
    grad_check(lambda v: reward_model_loss(v, rr)["loss"], rc, out["d_chosen"])
    grad_check(lambda v: reward_model_loss(rc, v)["loss"], rr, out["d_rejected"])


def test_reward_model_ties_and_extremes():
    out = reward_model_loss(np.array([1.0, 2.0, 1000.0, -1000.0]), np.array([1.0, 1.0, -1000.0, 1000.0]))
    assert out["accuracy"] == 0.5, "a tie is not a correct ranking"
    assert np.isfinite(out["loss"]) and np.all(np.isfinite(out["d_chosen"]))
    assert_close(out["loss"], (math.log(2) + math.log1p(math.exp(-1)) + 0.0 + 2000.0) / 4, rtol=1e-12)
    assert_close(out["d_chosen"][3], -0.25, rtol=1e-12, msg="a confidently wrong pair has the steepest gradient;")


def _oracle_dpo(pc, pr, rc, rr, beta):
    loss, d_c = [], []
    for a, b, c, d in zip(pc, pr, rc, rr):
        z = beta * ((a - c) - (b - d))
        loss.append(math.log1p(math.exp(-z)))
        d_c.append(-beta / (1 + math.exp(z)) / len(pc))
    return float(np.mean(loss)), np.array(d_c)


def test_dpo_values_and_implicit_rewards():
    for n, seed, beta in [(5, 0, 0.1), (8, 1, 0.5), (3, 2, 2.0)]:
        pc, pr, rc, rr = _pairs(n, seed)
        out = dpo_loss(pc, pr, rc, rr, beta)
        loss, d_c = _oracle_dpo(pc, pr, rc, rr, beta)
        assert_close(out["loss"], loss, rtol=1e-12)
        assert_close(out["d_chosen"], d_c, rtol=1e-10)
        assert_close(out["reward_chosen"], beta * (pc - rc), rtol=1e-12)
        assert_close(out["reward_rejected"], beta * (pr - rr), rtol=1e-12)
        assert_close(out["margin"], out["reward_chosen"] - out["reward_rejected"], rtol=1e-12)
        assert_close(out["accuracy"], np.mean(out["margin"] > 0), rtol=0, atol=0)


def test_dpo_gradients_match_finite_differences():
    for n, seed, beta in [(5, 3, 0.1), (4, 4, 1.0)]:
        pc, pr, rc, rr = _pairs(n, seed, spread=8.0)
        out = dpo_loss(pc, pr, rc, rr, beta)
        grad_check(lambda v: dpo_loss(v, pr, rc, rr, beta)["loss"], pc, out["d_chosen"])
        grad_check(lambda v: dpo_loss(pc, v, rc, rr, beta)["loss"], pr, out["d_rejected"])


def test_dpo_needs_the_reference():
    pc, pr, rc, rr = _pairs(6, 5)
    a = dpo_loss(pc, pr, rc, rr, 0.5)
    b = dpo_loss(pc, pr, rc + 1.0, rr - 1.0, 0.5)
    assert b["loss"] > a["loss"], "a reference that already prefers the chosen answers must leave less to learn"
    assert_close(b["margin"], a["margin"] - 1.0, rtol=1e-12)


def test_dpo_at_the_reference():
    pc, pr, _, _ = _pairs(4, 6)
    out = dpo_loss(pc, pr, pc.copy(), pr.copy(), 0.2)
    assert_close(out["loss"], math.log(2), rtol=1e-12)
    assert_close(out["d_chosen"], np.full(4, -0.2 / 2 / 4), rtol=1e-12)
    assert out["accuracy"] == 0.0


def test_dpo_is_stable_and_rejects_bad_beta():
    with np.errstate(over="raise", divide="raise", invalid="raise"):
        out = dpo_loss(np.array([0.0, -3000.0]), np.array([-3000.0, 0.0]), np.zeros(2), np.zeros(2), 1.0)
    assert_close(out["loss"], 1500.0, rtol=1e-12)
    assert np.all(np.isfinite(out["d_chosen"]))
    for beta in (0.0, -0.1):
        try:
            dpo_loss(np.zeros(1), np.zeros(1), np.zeros(1), np.zeros(1), beta)
        except ValueError:
            continue
        raise AssertionError(f"dpo_loss accepted beta = {beta}")


def test_dpo_through_the_logits():
    """Chain rule: d loss / d logits = d loss / d logp * d logp / d logits, checked end to end."""
    beta = 0.3
    chosen, rejected = _case(*CASES[0]), _case(5, 5, 9, 2)
    ref_c, ref_r = -6.0, -5.5

    def loss_of(lc, lr):
        pc, _ = sequence_logprob(lc, chosen[1], chosen[2])
        pr, _ = sequence_logprob(lr, rejected[1], rejected[2])
        return dpo_loss(np.array([pc]), np.array([pr]), np.array([ref_c]), np.array([ref_r]), beta)

    pc, gc = sequence_logprob(chosen[0], chosen[1], chosen[2])
    pr, gr = sequence_logprob(rejected[0], rejected[1], rejected[2])
    out = loss_of(chosen[0], rejected[0])
    grad_check(lambda v: loss_of(v, rejected[0])["loss"], chosen[0], out["d_chosen"][0] * gc)
    grad_check(lambda v: loss_of(chosen[0], v)["loss"], rejected[0], out["d_rejected"][0] * gr)


def test_reward_model_learns_hidden_preferences():
    rng = np.random.default_rng(11)
    w_true = np.array([2.0, -1.0, 0.5, 0.0])
    fa, fb = rng.normal(size=(400, 4)), rng.normal(size=(400, 4))
    a_wins = rng.random(400) < 1 / (1 + np.exp(-(fa - fb) @ w_true))
    fc, fr = np.where(a_wins[:, None], fa, fb), np.where(a_wins[:, None], fb, fa)
    w = np.zeros(4)
    for _ in range(300):
        out = reward_model_loss(fc @ w, fr @ w)
        w -= 2.0 * (fc.T @ out["d_chosen"] + fr.T @ out["d_rejected"])
    cos = w @ w_true / (np.linalg.norm(w) * np.linalg.norm(w_true))
    assert cos > 0.97, f"the learned reward direction is off (cosine {cos:.3f})"
    assert reward_model_loss(fc @ w, fr @ w)["loss"] < reward_model_loss(fc @ np.zeros(4), fr @ np.zeros(4))["loss"] - 0.1


def test_dpo_population_optimum_is_the_kl_optimal_policy():
    """With Bradley-Terry preferences from a reward r, minimising DPO over a softmax policy gives
    pi*(y) proportional to pi_ref(y) exp(r(y) / beta): the closed form that DPO's derivation inverts."""
    beta = 0.5
    r = np.array([1.0, 0.2, -0.4, 0.6])
    ref = np.array([0.1, 0.4, 0.3, 0.2])
    K = len(r)
    a_idx, b_idx = np.array([(a, b) for a in range(K) for b in range(K) if a != b]).T
    weight = 1 / (1 + np.exp(-(r[a_idx] - r[b_idx])))  # P(a preferred over b)
    theta = np.zeros(K)
    for _ in range(4000):
        logpi = theta - np.log(np.sum(np.exp(theta)))
        out = dpo_loss(logpi[a_idx], logpi[b_idx], np.log(ref[a_idx]), np.log(ref[b_idx]), beta)
        n = len(a_idx)
        g_logpi = np.zeros(K)
        np.add.at(g_logpi, a_idx, weight * out["d_chosen"] * n)
        np.add.at(g_logpi, b_idx, weight * out["d_rejected"] * n)
        pi = np.exp(logpi)
        theta -= 0.5 * (g_logpi - pi * g_logpi.sum())  # chain through log-softmax
    pi = np.exp(theta - np.log(np.sum(np.exp(theta))))
    target = ref * np.exp(r / beta)
    assert_close(pi, target / target.sum(), rtol=1e-4, msg="DPO did not reach pi_ref exp(r / beta) / Z;")
