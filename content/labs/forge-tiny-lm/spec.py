"""Starter file shown to the player. ALPHABET, encode, decode, init_params and Adam are given; write the rest."""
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
    X[i] holds the `context` ids just before position i, oldest first, left-padded with `pad`; y[i] = ids[i].
    X[i] must never contain ids[i] itself."""
    raise NotImplementedError


class TinyLM:
    """A character MLP language model. For each row of X: look up the embedding of every context id in E,
    concatenate them oldest first into one vector of length context * d_embed, then
    h = tanh(e @ W1 + b1) and logits = h @ W2 + b2."""

    def __init__(self, vocab, context, d_embed, hidden, seed=0):
        self.vocab, self.context, self.d_embed, self.hidden = vocab, context, d_embed, hidden
        self.params = init_params(vocab, context, d_embed, hidden, seed)

    def forward(self, X):
        """Logits (N, vocab) for contexts X (N, context)."""
        raise NotImplementedError

    def loss(self, X, y):
        """Mean cross-entropy over the rows, in nats. Must stay finite for logits in the thousands."""
        raise NotImplementedError

    def loss_and_grads(self, X, y):
        """Return (loss, grads): grads has the same keys and shapes as self.params and holds the gradient
        of the mean loss. Do not change self.params here."""
        raise NotImplementedError


def train(model, ids, steps, batch_size=64, lr=1e-2, seed=0):
    """Minibatch Adam on make_windows(ids, model.context). Create rng = np.random.default_rng(seed) and Adam(model.params, lr)
    once; each step draws idx = rng.integers(0, N, size=batch_size), computes loss_and_grads on those rows and calls
    opt.step. Return the list of per-step training losses."""
    raise NotImplementedError


def perplexity(model, ids):
    """exp(mean negative log-likelihood per character) over EVERY character of ids, with contexts padded as in
    make_windows, so it is directly comparable with the n-gram baselines."""
    raise NotImplementedError


def next_char_probs(model, text):
    """Probabilities (vocab,) of the next character after `text`: use its last `context` characters,
    left-padded with newlines (id 0) when the text is shorter."""
    raise NotImplementedError
