import numpy as np


def log_softmax(logits):
    z = np.asarray(logits, dtype=float)
    m = np.max(z)
    return z - m - np.log(np.sum(np.exp(z - m)))  # shift by the max: exp never overflows


def greedy(logits):
    return int(np.argmax(logits))  # np.argmax returns the FIRST maximum, so ties go to the lower id


def apply_temperature(logits, temperature):
    if not temperature > 0:
        raise ValueError("temperature must be > 0 (use greedy for T = 0)")
    return np.exp(log_softmax(np.asarray(logits, dtype=float) / temperature))


def _rank(probs):
    # Highest probability first; a stable sort on -p keeps equal probabilities in id order.
    return np.argsort(-np.asarray(probs, dtype=float), kind="stable")


def _keep(probs, ids):
    p = np.asarray(probs, dtype=float)
    out = np.zeros_like(p)
    out[ids] = p[ids]
    total = out.sum()
    if not total > 0:
        raise ValueError("nothing left to sample after filtering")
    return out / total


def top_k_filter(probs, k):
    if not (isinstance(k, (int, np.integer)) and k >= 1):
        raise ValueError("k must be a positive integer")
    p = np.asarray(probs, dtype=float)
    out = np.zeros_like(p)
    ids = _rank(p)[:k]
    out[ids] = p[ids]
    return out  # BUG: never renormalised


def top_p_filter(probs, p):
    if not 0 < p <= 1:
        raise ValueError("p must be in (0, 1]")
    probs = np.asarray(probs, dtype=float)
    order = _rank(probs)
    order = order[probs[order] > 0]
    cum = np.cumsum(probs[order])
    n = int(np.searchsorted(cum, p - 1e-12)) + 1  # include the id whose mass crosses p
    return _keep(probs, order[:n])


def repetition_penalty(logits, previous, penalty):
    if not penalty > 0:
        raise ValueError("penalty must be > 0")
    z = np.array(logits, dtype=float)
    seen = np.unique(np.asarray(list(previous), dtype=int))
    if seen.size:
        v = z[seen]
        z[seen] = np.where(v > 0, v / penalty, v * penalty)  # always LESS likely, once per id
    return z


def sample_from(probs, u):
    if not 0 <= u < 1:
        raise ValueError("u must be in [0, 1)")
    probs = np.asarray(probs, dtype=float)
    ids = np.flatnonzero(probs > 0)
    if ids.size == 0:
        raise ValueError("all probabilities are zero")
    cum = np.cumsum(probs[ids])
    i = int(np.searchsorted(cum, u, side="right"))  # first id whose cumulative mass EXCEEDS u
    return int(ids[min(i, ids.size - 1)])  # u in the rounding gap just below 1 -> last id


def next_token_probs(logits, previous=(), temperature=1.0, top_k=None, top_p=None, penalty=1.0):
    z = repetition_penalty(logits, previous, penalty) if penalty != 1 else np.array(logits, dtype=float)
    if temperature == 0:
        probs = np.zeros_like(z)
        probs[greedy(z)] = 1.0
    else:
        probs = apply_temperature(z, temperature)
    if top_k is not None:
        probs = top_k_filter(probs, top_k)
    if top_p is not None:
        probs = top_p_filter(probs, top_p)
    return probs


def generate(model, prompt, max_new_tokens, us=(), eos=None, temperature=1.0, top_k=None, top_p=None, penalty=1.0):
    seq = list(prompt)
    out = []
    us = iter(us)
    for _ in range(max_new_tokens):
        probs = next_token_probs(model(seq), seq, temperature, top_k, top_p, penalty)  # penalty sees prompt + output
        tok = greedy(probs) if temperature == 0 else sample_from(probs, next(us))
        seq.append(tok)
        out.append(tok)
        if tok == eos:
            break
    return out


def beam_search(model, prompt, beam_width, max_new_tokens, eos=None, length_penalty=0.0):
    if not (isinstance(beam_width, (int, np.integer)) and beam_width >= 1):
        raise ValueError("beam_width must be a positive integer")
    live = [([], 0.0)]
    finished = []
    for _ in range(max_new_tokens):
        if not live:
            break
        candidates = []
        for tokens, score in live:
            lp = log_softmax(model(list(prompt) + tokens))
            for tok in range(lp.size):
                if np.isfinite(lp[tok]):
                    candidates.append((tokens + [tok], score + float(lp[tok])))
        candidates.sort(key=lambda c: (-c[1], c[0]))  # summed log-prob, then the smaller sequence
        live = []
        for c in candidates[:beam_width]:
            (finished if c[0][-1] == eos else live).append(c)

    def final(c):
        return c[1] if length_penalty == 0 else c[1] / max(1, len(c[0])) ** length_penalty

    return sorted(finished + live, key=lambda c: (-final(c), c[0]))
