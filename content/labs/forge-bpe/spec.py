"""Starter file shown to the player."""
import re

# A word with its optional leading space, or any single other character (space, comma, period, newline).
PRETOKEN = re.compile(r" ?[a-z]+|[^a-z]")


def pretokenize(text):
    """Cut text into pieces with PRETOKEN. "".join(pretokenize(t)) == t. Merges never cross a piece boundary."""
    raise NotImplementedError


def merge_pair(tokens, a, b, new_id):
    """Return a NEW list where each non-overlapping (a, b), scanned left to right, becomes new_id.
    [a, a, a] with (a, a) -> [new_id, a]."""
    raise NotImplementedError


def train_bpe(text, num_merges, min_frequency=2):
    """Return (vocab, merges).
    vocab: list of token strings. Ids 0..n-1 are the distinct characters of text in sorted (code-point) order;
           merge r adds the string vocab[a] + vocab[b] at id n + r.
    merges: list of (a, b) id pairs in the order they were learned.
    Each step: count every adjacent pair inside every piece, weighted by how many times the piece occurs in text.
    Merge the most frequent pair; ties go to the smallest vocab[a], then the smallest vocab[b].
    Stop after num_merges merges, or as soon as the best pair occurs fewer than min_frequency times."""
    raise NotImplementedError


def encode(vocab, merges, text):
    """Token ids for text. Per piece: start from characters, then repeatedly apply the LOWEST-RANK merge present
    (merge_pair, id = len(vocab) - len(merges) + rank) until none applies. Raise ValueError on an unknown character."""
    raise NotImplementedError


def decode(vocab, ids):
    """Concatenate the token strings. Raise ValueError on an id outside the vocabulary."""
    raise NotImplementedError
