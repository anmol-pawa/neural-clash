import itertools
import math

import numpy as np
from nc_test import assert_close

# ---- Independent oracles: plain-Python loops, a different code path from the expected numpy solution. ----


def _o_softmax(z):
    m = max(z)
    e = [math.exp(v - m) for v in z]
    s = sum(e)
    return [v / s for v in e]


def _o_order(p):
    return sorted(range(len(p)), key=lambda i: (-p[i], i))


def _o_norm(p, keep):
    s = sum(p[i] for i in keep)
    return [p[i] / s if i in keep else 0.0 for i in range(len(p))]


def _o_probs(z, prev, T, k, top_p, pen):
    seen = set(prev)
    z = [(v / pen if v > 0 else v * pen) if i in seen else v for i, v in enumerate(z)]
    if T == 0:
        b = max(range(len(z)), key=lambda i: (z[i], -i))
        p = [1.0 if i == b else 0.0 for i in range(len(z))]
    else:
        p = _o_softmax([v / T for v in z])
    if k is not None:
        p = _o_norm(p, set(_o_order(p)[:k]))
    if top_p is not None:
        keep, c = set(), 0.0
        for i in _o_order(p):
            if p[i] <= 0:
                break
            keep.add(i)
            c += p[i]
            if c >= top_p - 1e-12:
                break
        p = _o_norm(p, keep)
    return p


def _o_sample(p, u):
    c, last = 0.0, None
    for i, v in enumerate(p):
        if v <= 0:
            continue
        c += v
        last = i
        if u < c:
            return i
    return last


def _bigram(seed, vocab=6):
    W = np.random.default_rng(seed).normal(0, 1.5, (vocab, vocab))
    start = np.random.default_rng(seed + 1000).normal(0, 1.5, vocab)
    return lambda prefix: (start if len(prefix) == 0 else W[prefix[-1]]).copy()


def _raises(fn, *args):
    try:
        fn(*args)
    except ValueError:
        return True
    return False


# ---- Building blocks ----


def test_log_softmax_is_stable_on_huge_logits():
    z = np.array([1000.0, 999.0, -1000.0])
    out = log_softmax(z)
    assert np.all(np.isfinite(out[:2])), "log_softmax overflowed: subtract the max before exp"
    assert_close(out[:2], [-math.log1p(math.exp(-1)), -1 - math.log1p(math.exp(-1))])
    assert_close(apply_temperature(np.array([-800.0, -801.0]), 0.5), _o_softmax([-1600.0, -1602.0]))


def test_greedy_ties_go_to_the_lower_id_and_return_int():
    g = greedy(np.array([0.0, 2.0, -1.0, 2.0]))
    assert g == 1 and isinstance(g, int)


def test_temperature_matches_oracle_and_limits():
    rng = np.random.default_rng(3)
    for _ in range(20):
        z = rng.normal(0, 3, 7)
        T = float(rng.uniform(0.2, 3.0))
        assert_close(apply_temperature(z, T), _o_softmax(list(z / T)), atol=1e-12)
    z = np.array([1.0, 3.0, 2.0])
    assert apply_temperature(z, 0.01)[1] > 0.999  # cold -> greedy
    assert_close(apply_temperature(z, 1e6), np.full(3, 1 / 3), atol=1e-5)  # hot -> uniform
    assert _raises(apply_temperature, z, 0.0) and _raises(apply_temperature, z, -1.0)


def test_top_k_ties_and_edges():
    p = np.array([0.1, 0.3, 0.3, 0.2, 0.1])
    assert_close(top_k_filter(p, 1), [0, 1, 0, 0, 0])  # tie between ids 1 and 2 -> keep 1
    assert_close(top_k_filter(p, 4), [0.1 / 0.9, 0.3 / 0.9, 0.3 / 0.9, 0.2 / 0.9, 0])  # tie between 0 and 4 -> keep 0
    assert_close(top_k_filter(p, 50), p)
    assert _raises(top_k_filter, p, 0)
    assert np.all(p == [0.1, 0.3, 0.3, 0.2, 0.1]), "filters must not modify their input"


def test_top_p_keeps_the_crossing_id_in_probability_order():
    p = np.array([0.1, 0.4, 0.05, 0.3, 0.15])
    assert_close(top_p_filter(p, 0.5), [0, 0.4 / 0.7, 0, 0.3 / 0.7, 0])
    assert_close(top_p_filter(p, 0.4), [0, 1, 0, 0, 0])  # exactly reaching p is enough
    assert_close(top_p_filter(p, 0.7), [0, 0.4 / 0.7, 0, 0.3 / 0.7, 0])
    assert_close(top_p_filter(np.array([0.5, 0.5, 0.0]), 1.0), [0.5, 0.5, 0])
    assert_close(top_p_filter(np.array([0.3, 0.3, 0.4]), 0.5), [0.3 / 0.7, 0, 0.4 / 0.7])  # tie -> lower id
    assert _raises(top_p_filter, p, 0.0) and _raises(top_p_filter, p, 1.5)


def test_repetition_penalty_always_makes_seen_ids_less_likely():
    z = np.array([2.0, -2.0, 1.0, 0.5])
    out = repetition_penalty(z, [0, 1, 1, 1], 2.0)
    assert_close(out, [1.0, -4.0, 1.0, 0.5])  # once per id, however often it was seen
    assert_close(z, [2.0, -2.0, 1.0, 0.5], msg="input changed:")
    assert_close(repetition_penalty(z, [], 3.0), z)
    assert_close(repetition_penalty(z, [0, 1], 1.0), z)
    p_before = apply_temperature(z, 1.0)
    p_after = apply_temperature(out, 1.0)
    assert p_after[0] < p_before[0] and p_after[1] < p_before[1]


def test_sampling_boundaries_and_zero_mass():
    p = np.array([0.0, 0.5, 0.0, 0.5])
    assert sample_from(p, 0.0) == 1  # a zero-probability id never wins, even at u = 0
    assert sample_from(p, 0.5) == 3  # u equal to the cumulative mass moves on
    assert sample_from(p, 0.999999) == 3
    assert sample_from(np.array([0.3, 0.3, 0.4 - 1e-15]), 1 - 1e-16) == 2  # rounding gap below 1 -> last id
    assert sample_from(np.array([0.3, 0.7 - 1e-12, 0.0]), 1 - 1e-13) == 1  # ... the last id with NON-zero mass
    assert _raises(sample_from, p, 1.0) and _raises(sample_from, p, -0.1)


# ---- Composed pipeline and seeded distribution tests ----


def test_next_token_probs_matches_oracle_on_random_settings():
    rng = np.random.default_rng(15)
    for case in range(60):
        z = rng.normal(0, 2.5, 8)
        prev = list(rng.integers(0, 8, int(rng.integers(0, 5))))
        T = [0, 0.3, 0.7, 1.0, 1.8][case % 5]
        k = [None, 1, 3, 5][case % 4]
        tp = [None, 0.5, 0.9][case % 3]
        pen = [1.0, 1.3, 2.0][(case // 3) % 3]
        got = next_token_probs(z, prev, temperature=T, top_k=k, top_p=tp, penalty=pen)
        assert_close(got, _o_probs(list(z), prev, T, k, tp, pen), atol=1e-12, msg=f"case {case}:")


def test_filter_order_is_top_k_then_top_p():
    z = np.log(np.array([0.4, 0.3, 0.2, 0.1]))
    # top-k(2) gives 0.571/0.429, then top-p(0.5) keeps only id 0. The other order would keep two ids.
    assert_close(next_token_probs(z, top_k=2, top_p=0.5), [1, 0, 0, 0])


def test_seeded_draws_follow_the_distribution():
    p = np.array(_o_probs([1.2, 0.3, -0.5, 2.0, 0.0], [], 0.8, 4, None, 1.0))
    us = np.random.default_rng(2024).random(20000)
    draws = [sample_from(p, float(u)) for u in us[:2000]]
    assert draws == [_o_sample(list(p), float(u)) for u in us[:2000]], "draws differ from inverse-CDF on the same u"
    counts = np.bincount([sample_from(p, float(u)) for u in us], minlength=5)
    assert counts[2] == 0, "top-k removed id 2 but it was still sampled"
    sigma = np.sqrt(20000 * p * (1 - p))
    assert np.all(np.abs(counts - 20000 * p) <= 4.5 * sigma + 1), f"frequencies {counts / 20000} vs {p}"


def test_generate_matches_oracle_with_fixed_uniforms():
    for seed in range(8):
        model = _bigram(seed)
        us = list(np.random.default_rng(100 + seed).random(12))
        opts = dict(temperature=0.9, top_k=4, top_p=0.95, penalty=1.4)
        got = generate(model, [2, 3], 12, us, eos=5, **opts)
        seq, want = [2, 3], []
        for u in us:
            t = _o_sample(_o_probs(list(model(seq)), seq, 0.9, 4, 0.95, 1.4), u)
            seq.append(t)
            want.append(t)
            if t == 5:
                break
        assert got == want, f"seed {seed}: {got} != {want}"


def test_generate_penalty_sees_the_prompt():
    model = lambda prefix: np.array([3.0, 2.9, 0.0])
    assert generate(model, [0], 1, temperature=0, penalty=2.0) == [1]  # id 0 is in the prompt, so it is penalised
    assert generate(model, [], 3, temperature=0, penalty=2.0) == [0, 1, 0]


def test_generate_stops_after_eos_and_greedy_ignores_us():
    model = _bigram(4)
    full = generate(model, [1], 15, temperature=0)
    eos = full[3]
    got = generate(model, [1], 15, temperature=0, eos=eos)
    assert got == full[: full.index(eos) + 1]


# ---- Beam search ----


def _exhaustive(model, prompt, length):
    best = []
    vocab = len(model(list(prompt)))
    for seq in itertools.product(range(vocab), repeat=length):
        lp = sum(log_softmax(model(list(prompt) + list(seq[:i])))[seq[i]] for i in range(length))
        best.append((list(seq), float(lp)))
    return sorted(best, key=lambda c: (-c[1], c[0]))


def test_full_width_beam_is_exhaustive_search():
    for seed in range(5):
        model = _bigram(seed, vocab=4)
        want = _exhaustive(model, [0], 3)
        got = beam_search(model, [0], 64, 3)
        assert [g[0] for g in got[:5]] == [w[0] for w in want[:5]], f"seed {seed}"
        assert_close([g[1] for g in got[:5]], [w[1] for w in want[:5]])


def test_beam_width_one_is_greedy():
    for seed in range(5):
        model = _bigram(seed)
        (tokens, lp), = beam_search(model, [1], 1, 6)
        assert tokens == generate(model, [1], 6, temperature=0)
        assert_close(lp, sum(log_softmax(model([1] + tokens[:i]))[t] for i, t in enumerate(tokens)))


def test_beam_scores_are_summed_log_probs_over_the_whole_sequence():
    table = {(): [0.55, 0.45, 0.0], (0,): [0.34, 0.33, 0.33], (1,): [0.9, 0.05, 0.05]}
    model = lambda prefix: np.log(np.array(table.get(tuple(prefix[-1:]), [1 / 3] * 3)) + 1e-300)
    got = beam_search(model, [], 2, 2)
    assert got[0][0] == [1, 0], f"best {got[0][0]}: rank by the total, not the latest step"
    assert_close(got[0][1], math.log(0.45 * 0.9))


def test_beam_retires_eos_and_length_penalty_reranks():
    # Token 2 is eos. It is likely right away; longer sequences are each a bit less likely in total.
    table = {(): [0.3, 0.3, 0.4], (0,): [0.0, 0.9, 0.1], (1,): [0.9, 0.0, 0.1]}
    model = lambda prefix: np.log(np.array(table.get(tuple(prefix[-1:]), [0.45, 0.45, 0.1])) + 1e-300)
    raw = beam_search(model, [], 2, 3, eos=2)
    assert raw[0] == ([2], math.log(0.4)) or (raw[0][0] == [2] and abs(raw[0][1] - math.log(0.4)) < 1e-9)
    assert all(t[-1] != 2 or 2 not in t[:-1] for t, _ in raw), "a finished beam kept growing"
    assert all(len(t) == 1 or t[-1] != 2 for t, _ in raw if t[0] == 2), "eos beams must stop"
    norm = beam_search(model, [], 2, 3, eos=2, length_penalty=1.0)
    assert norm[0][0] == [0, 1, 0], f"with length normalisation the long, confident path wins, got {norm[0][0]}"
    assert_close(norm[0][1], math.log(0.3 * 0.9 * 0.9))
    assert _raises(beam_search, model, [], 0, 3)
