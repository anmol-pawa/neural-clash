"""Known-wrong version of Forge 17 (see meta.json)."""
import numpy as np

ALPHABET = "\n ,.abcdefghijklmnopqrstuvwxyz"  # the Lore Corpus alphabet; id 0 is the newline that separates tales
INDEX = {c: i for i, c in enumerate(ALPHABET)}


def encode(text):
    """Character ids under ALPHABET (given)."""
    return np.array([INDEX[c] for c in text], dtype=np.int64)


def decode(ids):
    """The inverse of encode (given)."""
    return "".join(ALPHABET[int(i)] for i in ids)


def init_params(vocab, context, d_embed, hidden, seed=0):
    """The fixed initialisation every TinyLM uses (given), so runs are reproducible and comparable.
    E (vocab, d_embed), W1 (context * d_embed, hidden), b1 (hidden,), W2 (hidden, vocab), b2 (vocab,)."""
    rng = np.random.default_rng(seed)
    return {
        "E": rng.normal(size=(vocab, d_embed)),
        "W1": rng.normal(size=(context * d_embed, hidden)) / np.sqrt(context * d_embed),
        "b1": np.zeros(hidden),
        "W2": rng.normal(size=(hidden, vocab)) * (0.1 / np.sqrt(hidden)),
        "b2": np.zeros(vocab),
    }


class Adam:
    """Adam with bias correction (given; you wrote AdamW in Forge 7). step(params, grads) updates params in place."""

    def __init__(self, params, lr=1e-2, beta1=0.9, beta2=0.999, eps=1e-8):
        self.lr, self.beta1, self.beta2, self.eps, self.t = lr, beta1, beta2, eps, 0
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}

    def step(self, params, grads):
        self.t += 1
        for k in params:
            self.m[k] = self.beta1 * self.m[k] + (1 - self.beta1) * grads[k]
            self.v[k] = self.beta2 * self.v[k] + (1 - self.beta2) * grads[k] ** 2
            m_hat = self.m[k] / (1 - self.beta1 ** self.t)
            v_hat = self.v[k] / (1 - self.beta2 ** self.t)
            params[k] -= self.lr * m_hat / (np.sqrt(v_hat) + self.eps)


def make_windows(ids, context, pad=0):
    """Teacher-forcing pairs for every position. Returns X (N, context) int and y (N,) int with N = len(ids):
    X[i] holds the `context` ids just before position i (left-padded with `pad` at the start), y[i] = ids[i]."""
    ids = np.asarray(ids, dtype=np.int64)
    padded = np.concatenate([np.full(context, pad, dtype=np.int64), ids])
    X = np.stack([padded[j:j + len(ids)] for j in range(context)], axis=1) if context else np.zeros((len(ids), 0), np.int64)
    return X, ids.copy()


def _log_softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    return z - np.log(np.exp(z).sum(axis=-1, keepdims=True))


class TinyLM:
    """A character MLP language model: embed each context id, concatenate (oldest first), tanh hidden layer, logits."""

    def __init__(self, vocab, context, d_embed, hidden, seed=0):
        self.vocab, self.context, self.d_embed, self.hidden = vocab, context, d_embed, hidden
        self.params = init_params(vocab, context, d_embed, hidden, seed)

    def _forward(self, X):
        p = self.params
        X = np.asarray(X, dtype=np.int64)
        e = p["E"][X].reshape(len(X), self.context * self.d_embed)
        h = np.tanh(e @ p["W1"] + p["b1"])
        return X, e, h, h @ p["W2"] + p["b2"]

    def forward(self, X):
        """Logits (N, vocab) for contexts X (N, context)."""
        return self._forward(X)[3]

    def loss(self, X, y):
        """Mean cross-entropy in nats, stable for any logits."""
        lp = _log_softmax(self.forward(X))
        return float(-lp[np.arange(len(y)), np.asarray(y)].mean())

    def loss_and_grads(self, X, y):
        """(loss, grads) with grads[k] the gradient of the mean loss for each params[k]."""
        p = self.params
        X, e, h, z = self._forward(X)
        y = np.asarray(y)
        n = len(y)
        lp = _log_softmax(z)
        loss = float(-lp[np.arange(n), y].mean())
        dz = np.exp(lp)
        dz[np.arange(n), y] -= 1.0
        dz /= n
        grads = {"W2": h.T @ dz, "b2": dz.sum(axis=0)}
        da = (dz @ p["W2"].T) * (1.0 - h * h)
        grads["W1"] = e.T @ da
        grads["b1"] = da.sum(axis=0)
        de = (da @ p["W1"].T).reshape(n, self.context, self.d_embed)
        dE = np.zeros_like(p["E"])
        np.add.at(dE, X, de)  # a character that appears twice must get both contributions
        grads["E"] = dE
        return loss, grads


def train(model, ids, steps, batch_size=64, lr=1e-2, seed=0):
    """Minibatch Adam on make_windows(ids, model.context). Each step draws
    rng.integers(0, N, size=batch_size) from rng = np.random.default_rng(seed). Returns the per-step training losses."""
    X, y = make_windows(ids, model.context)
    rng = np.random.default_rng(seed)
    opt = Adam(model.params, lr=lr)
    losses = []
    for _ in range(steps):
        idx = rng.integers(0, len(y), size=batch_size)
        loss, grads = model.loss_and_grads(X[idx], y[idx])
        opt.step(model.params, grads)
        losses.append(loss)
    return losses


def perplexity(model, ids):
    """exp(mean NLL per character) over every character of ids, contexts padded as in make_windows."""
    X, y = make_windows(ids, model.context)
    X, y = X[model.context:], y[model.context:]
    return float(np.exp(model.loss(X, y)))


def next_char_probs(model, text):
    """Next-character distribution (vocab,) after `text`: the last `context` characters, left-padded with newlines."""
    ids = encode(text)[-model.context:] if model.context else np.zeros(0, np.int64)
    ctx = np.concatenate([np.zeros(model.context - len(ids), dtype=np.int64), ids])
    return np.exp(_log_softmax(model.forward(ctx[None, :])[0]))
