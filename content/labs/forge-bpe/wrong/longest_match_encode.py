import re

PRETOKEN = re.compile(r" ?[a-z]+|[^a-z]")


def pretokenize(text):
    return PRETOKEN.findall(text)


def merge_pair(tokens, a, b, new_id):
    out, i = [], 0
    while i < len(tokens):
        if i + 1 < len(tokens) and tokens[i] == a and tokens[i + 1] == b:
            out.append(new_id)  # non-overlapping, left to right: "aaa" -> "aa" "a"
            i += 2
        else:
            out.append(tokens[i])
            i += 1
    return out


def train_bpe(text, num_merges, min_frequency=2):
    vocab = sorted(set(text))
    index = {c: i for i, c in enumerate(vocab)}
    piece_counts = {}
    for p in pretokenize(text):
        piece_counts[p] = piece_counts.get(p, 0) + 1
    words = [([index[c] for c in p], n) for p, n in piece_counts.items()]
    merges = []
    for _ in range(num_merges):
        counts = {}
        for toks, n in words:
            for pair in zip(toks, toks[1:]):
                counts[pair] = counts.get(pair, 0) + n  # weighted by how often the piece occurs
        if not counts:
            break
        best = min(counts, key=lambda p: (-counts[p], vocab[p[0]], vocab[p[1]]))
        if counts[best] < min_frequency:
            break
        new_id = len(vocab)
        vocab.append(vocab[best[0]] + vocab[best[1]])
        merges.append(best)
        words = [(merge_pair(toks, best[0], best[1], new_id), n) for toks, n in words]
    return vocab, merges


def encode(vocab, merges, text):
    base = len(vocab) - len(merges)
    index = {vocab[i]: i for i in range(base)}
    rank = {pair: r for r, pair in enumerate(merges)}
    out = []
    for piece in pretokenize(text):
        toks = []
        for c in piece:
            if c not in index:
                raise ValueError(f"character {c!r} is not in the base vocabulary")
            toks.append(index[c])
        lookup = {s: i for i, s in enumerate(vocab)}
        toks, i = [], 0
        while i < len(piece):
            j = len(piece)
            while piece[i:j] not in lookup:
                j -= 1
            toks.append(lookup[piece[i:j]])  # greedy longest prefix, not BPE
            i = j
        out.extend(toks)
    return out


def decode(vocab, ids):
    parts = []
    for i in ids:
        if not 0 <= i < len(vocab):
            raise ValueError(f"token id {i} is out of range")
        parts.append(vocab[i])
    return "".join(parts)
