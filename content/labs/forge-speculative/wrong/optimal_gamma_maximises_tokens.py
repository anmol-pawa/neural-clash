"""Reference solution for Forge 23 (speculative decoding)."""
import numpy as np


def sample_from(probs, u):
    """Inverse-CDF sample: the first index whose running sum exceeds u (u in [0, 1)). Given."""
    acc = 0.0
    for i, p in enumerate(probs):
        acc += float(p)
        if u < acc:
            return i
    for i in range(len(probs) - 1, -1, -1):
        if probs[i] > 0:
            return i
    return len(probs) - 1


def _check_dist(p, name):
    p = np.asarray(p, dtype=float)
    if p.ndim != 1 or p.size == 0:
        raise ValueError(f"{name} must be a non-empty 1-D distribution")
    if not np.all(np.isfinite(p)) or np.any(p < 0):
        raise ValueError(f"{name} has a negative or non-finite entry")
    if abs(float(p.sum()) - 1.0) > 1e-9:
        raise ValueError(f"{name} must sum to 1")
    return p


def _check_pair(p, q):
    p, q = _check_dist(p, "p"), _check_dist(q, "q")
    if p.shape != q.shape:
        raise ValueError("p and q must cover the same vocabulary")
    return p, q


def acceptance_rate(p, q):
    p, q = _check_pair(p, q)
    return float(np.minimum(p, q).sum())


def residual(p, q):
    p, q = _check_pair(p, q)
    r = np.maximum(0.0, p - q)
    z = float(r.sum())
    return p.copy() if z <= 1e-15 else r / z


def output_law(p, q):
    p, q = _check_pair(p, q)
    a = float(np.minimum(p, q).sum())
    return np.minimum(p, q) + (1.0 - a) * residual(p, q)


def verify_token(p, q, drafted, u, u_res):
    p, q = _check_pair(p, q)
    if q[drafted] <= 0:
        raise ValueError("the drafted token must have positive draft probability")
    if u < p[drafted] / q[drafted]:
        return int(drafted), True
    return int(sample_from(residual(p, q), u_res)), False


def speculative_round(p_rows, q_rows, drafted, us, u_res, u_bonus):
    gamma = len(drafted)
    if len(q_rows) != gamma or len(us) != gamma or len(p_rows) != gamma + 1:
        raise ValueError("need gamma draft rows, gamma uniforms and gamma + 1 target rows")
    tokens = []
    for i in range(gamma):
        tok, ok = verify_token(p_rows[i], q_rows[i], drafted[i], us[i], u_res)
        tokens.append(tok)
        if not ok:
            return tokens, i
    tokens.append(int(sample_from(_check_dist(p_rows[gamma], "p"), u_bonus)))
    return tokens, gamma


def speculative_decode(target, draft, prefix, gamma, n_new, rng):
    if not isinstance(gamma, (int, np.integer)) or gamma < 1:
        raise ValueError("gamma must be a positive integer")
    out, rounds = [], 0
    while len(out) < n_new:
        ctx = list(prefix) + out
        drafted, q_rows = [], []
        for _ in range(gamma):
            q = np.asarray(draft(ctx + drafted), dtype=float)
            q_rows.append(q)
            drafted.append(sample_from(q, rng.random()))
        p_rows = [np.asarray(target(ctx + drafted[:i]), dtype=float) for i in range(gamma + 1)]
        us = rng.random(gamma)
        tokens, _ = speculative_round(p_rows, q_rows, drafted, us, rng.random(), rng.random())
        out.extend(tokens)
        rounds += 1
    return out[:n_new], rounds


def expected_tokens(alpha, gamma):
    if not 0.0 <= alpha <= 1.0:
        raise ValueError("alpha must be in [0, 1]")
    if not isinstance(gamma, (int, np.integer)) or gamma < 0:
        raise ValueError("gamma must be a non-negative integer")
    if alpha == 1.0:
        return float(gamma + 1)
    return (1.0 - alpha ** (gamma + 1)) / (1.0 - alpha)


def speedup(alpha, gamma, c):
    return expected_tokens(alpha, gamma) / (gamma * c + 1.0)


def optimal_gamma(alpha, c, max_gamma=16):
    best_g, best_s = 1, speedup(alpha, 1, c)
    for g in range(2, max_gamma + 1):
        s = speedup(alpha, g, c)
        if expected_tokens(alpha, g) > expected_tokens(alpha, best_g) + 1e-12:
            best_g, best_s = g, s
    return best_g, best_s
