"""Reference solution for Forge 21: preference tuning (reward-model loss and DPO)."""
import numpy as np


def toy_logits(T, V, seed=0):
    """Fixed stand-in logits (T, V) for one response, used by the tests (given)."""
    return np.random.default_rng(seed).normal(size=(T, V)) * 2.0


def log_sigmoid(x):
    """Stable log sigma(x) = -softplus(-x), elementwise. Finite for any finite x."""
    x = np.asarray(x, dtype=float)
    return np.minimum(x, 0.0) - np.log1p(np.exp(-np.abs(x)))


def sigmoid(x):
    """Stable logistic sigma(x), elementwise."""
    x = np.asarray(x, dtype=float)
    e = np.exp(-np.abs(x))
    return np.where(x >= 0, 1.0 / (1.0 + e), e / (1.0 + e))


def sequence_logprob(logits, tokens, mask):
    """Sum over the response positions (mask == 1) of log softmax(logits[t])[tokens[t]].

    Returns (logp, grad) where grad = d logp / d logits, shape (T, V).
    """
    logits = np.asarray(logits, dtype=float)
    tokens = np.asarray(tokens, dtype=int)
    mask = np.asarray(mask, dtype=float)
    shifted = logits - logits.max(axis=1, keepdims=True)
    log_probs = shifted - np.log(np.exp(shifted).sum(axis=1, keepdims=True))
    rows = np.arange(len(tokens))
    logp = float(np.sum(mask * log_probs[rows, tokens]) / max(mask.sum(), 1.0))
    grad = -np.exp(log_probs)  # d log p[t, tok] / d logits[t] = onehot(tok) - softmax
    grad[rows, tokens] += 1.0
    grad *= mask[:, None]  # prompt positions contribute nothing
    return logp, grad


def reward_model_loss(r_chosen, r_rejected):
    """Bradley-Terry loss, the batch mean of -log sigma(r_chosen - r_rejected).

    Returns {"loss", "d_chosen", "d_rejected", "accuracy"}; the gradients are of the mean loss.
    """
    rc = np.asarray(r_chosen, dtype=float)
    rr = np.asarray(r_rejected, dtype=float)
    n = rc.size
    margin = rc - rr
    g = sigmoid(-margin) / n
    return {
        "loss": float(-np.mean(log_sigmoid(margin))),
        "d_chosen": -g,
        "d_rejected": g,
        "accuracy": float(np.mean(margin > 0)),
    }


def dpo_loss(policy_chosen, policy_rejected, ref_chosen, ref_rejected, beta):
    """DPO on a batch of pairs of summed response log-probabilities.

    Implicit reward: beta * (log pi - log pi_ref). Margin z = reward_chosen - reward_rejected.
    Loss: the batch mean of -log sigma(z). Gradients are of the mean loss with respect to the policy log-probs.
    """
    if beta <= 0:
        raise ValueError("beta must be positive")
    pc = np.asarray(policy_chosen, dtype=float)
    pr = np.asarray(policy_rejected, dtype=float)
    reward_chosen = beta * (pc - np.asarray(ref_chosen, dtype=float))
    reward_rejected = beta * (pr - np.asarray(ref_rejected, dtype=float))
    margin = reward_chosen - reward_rejected
    n = pc.size
    w = beta * sigmoid(-margin) / n  # largest on pairs the policy currently ranks the wrong way
    return {
        "loss": float(-np.mean(log_sigmoid(margin))),
        "d_chosen": -w,
        "d_rejected": w,
        "reward_chosen": reward_chosen,
        "reward_rejected": reward_rejected,
        "margin": margin,
        "accuracy": float(np.mean(margin > 0)),
    }
