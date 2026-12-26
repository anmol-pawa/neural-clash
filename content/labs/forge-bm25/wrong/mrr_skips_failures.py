"""Known-wrong version for forge-bm25: must fail the tests."""
import math
import re

STOP = set((
    "a about after all am an and any are as at be because been before by can could did do does during each every "
    "for from get gets had has have here how i if in into is it its just like may me more most much many must my "
    "need no nobody not of off on once one or our out over own s same should so some someone still such t than "
    "that the their them then there these they this those to too under until up us was we were what when where "
    "whether which while who will with within without would you your "
).split())


def tokenize(text):
    """Lowercase content words in order, repeats kept, stop words dropped and common endings removed, so "releases" and
    "release" match. Crude on purpose. Given."""
    words = [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]
    return [re.sub(r"(?:ies|es|s|ed|ing|e|y)$", "", w) if len(w) > 4 else re.sub(r"s$", "", w) for w in words]


def text_units(text):
    """(start, end) of every sentence, heading, list item and table row, in order, without surrounding whitespace. A line
    break always ends a unit; inside a line, so does . ! or ? before a space and a capital, digit or backtick. Given."""
    out = []

    def add(start, end):
        piece = text[start:end]
        if piece.strip():
            out.append((start + len(piece) - len(piece.lstrip()), end - len(piece) + len(piece.rstrip())))

    for line in re.finditer(r"[^\n]+", text):
        start, stop = line.span()
        marker = re.match(r"\s*[0-9]+\.\s+", line.group())
        scan = start + (marker.end() if marker else 0)
        for m in re.finditer(r"[.!?][\"')\]]*\s+(?=[\"'(\[]?[A-Z0-9`])", text[scan:stop]):
            add(start, scan + m.end())
            start = scan + m.end()
        add(start, stop)
    return out


def chunk_fixed(text, size, overlap=0):
    """Windows of `size` words that advance by size - overlap words, as a list of (start, end) character offsets.

    A word is a run of non-whitespace characters. A chunk runs from its first word's start to its last word's end, so
    text[start:end] is the exact source text, line breaks included. Stop as soon as a chunk reaches the last word: the
    final chunk may be shorter, but it is never contained in the one before it. No words: []. Raise ValueError unless
    size >= 1 and 0 <= overlap < size."""
    if size < 1 or not 0 <= overlap < size:
        raise ValueError("need size >= 1 and 0 <= overlap < size")
    words = [m.span() for m in re.finditer(r"\S+", text)]
    chunks = []
    for i in range(0, len(words), size - overlap):
        last = min(i + size, len(words))
        chunks.append((words[i][0], words[last - 1][1]))
        if last == len(words):
            break
    return chunks


def pack_units(text, units, size):
    """Pack consecutive units (spans from text_units) greedily into chunks of at most `size` words, as (start, end) offsets.

    A unit joins the current chunk if the total stays <= size; otherwise it starts a new chunk. A unit is never cut, so one
    that is longer than `size` on its own becomes its own oversized chunk. Raise ValueError unless size >= 1."""
    if size < 1:
        raise ValueError("need size >= 1")
    chunks = []
    used = 0
    for start, end in units:
        n = len(text[start:end].split())
        if chunks and used + n <= size:
            chunks[-1] = (chunks[-1][0], end)
            used += n
        else:
            chunks.append((start, end))
            used = n
    return chunks


def build_index(docs):
    """Inverted index over `docs`, a list of token lists. Returns a dict:
      postings:   term -> [(doc index, times the term occurs in that doc), ...], one pair per doc, by rising doc index
      lengths:    number of tokens in each doc
      avg_length: mean of lengths (0.0 when there are no docs)"""
    postings = {}
    for i, tokens in enumerate(docs):
        counts = {}
        for t in tokens:
            counts[t] = counts.get(t, 0) + 1
        for t, tf in counts.items():
            postings.setdefault(t, []).append((i, tf))
    lengths = [len(tokens) for tokens in docs]
    avg_length = sum(lengths) / len(lengths) if lengths else 0.0
    return {"postings": postings, "lengths": lengths, "avg_length": avg_length}


def idf(n_docs, df):
    """ln(1 + (N - df + 0.5) / (df + 0.5)), where df is the number of docs that contain the term. Never negative."""
    return math.log(1 + (n_docs - df + 0.5) / (df + 0.5))


def bm25_scores(index, query, k1=1.2, b=0.75):
    """The BM25 score of every doc for `query`, a list of tokens. Each query token adds, to every doc in its postings,

        idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * length / avg_length))

    A token that appears twice in the query counts twice. A token that no doc contains adds nothing. Walk only the
    postings of the query's tokens, not every doc."""
    lengths, avg = index["lengths"], index["avg_length"]
    scores = [0.0] * len(lengths)
    for t in query:
        plist = index["postings"].get(t, [])
        weight = idf(len(lengths), len(plist))
        for d, tf in plist:
            norm = 1 - b + b * lengths[d] / avg
            scores[d] += weight * tf * (k1 + 1) / (tf + k1 * norm)
    return scores


def search(index, query, k):
    """The indices of the k best docs, best first; equal scores go to the lower index. Docs that score 0 match nothing and are
    not results, so the list may be shorter than k."""
    scores = bm25_scores(index, query)
    hits = [d for d, s in enumerate(scores) if s > 0]
    return sorted(hits, key=lambda d: (-scores[d], d))[:k]


def stated_facts(chunks, facts):
    """Which facts each chunk states: one set of fact numbers per chunk.

    A chunk is (doc, start, end). facts[f] is the list of places, each also (doc, start, end), where fact f is stated. A chunk
    states f if it is in the same doc as one of those places and holds that place whole. Half a sentence does not count."""
    return [
        {f for f, places in enumerate(facts) if any(doc == d and start <= s and e <= end for d, s, e in places)}
        for doc, start, end in chunks
    ]


def recall_at_k(ranked, stated, n_facts, k):
    """Share of the question's n_facts facts that the first k results state, together. A fact stated by two of them counts once.
    `ranked` lists chunk indices, best first; `stated` comes from stated_facts. Raise ValueError if n_facts < 1 or k < 1."""
    if n_facts < 1 or k < 1:
        raise ValueError("need n_facts >= 1 and k >= 1")
    found = set()
    for c in ranked[:k]:
        found |= stated[c]
    return len(found) / n_facts


def mean_reciprocal_rank(rankings, stateds):
    """Mean over questions of 1 / (rank of the first result that states any needed fact), ranks starting at 1. A question whose
    ranking holds no such result adds 0 and still counts in the mean. rankings[q] pairs with stateds[q]. Raise ValueError
    when there are no questions."""
    if not rankings:
        raise ValueError("no questions to average")
    total = 0.0
    for ranked, stated in zip(rankings, stateds):
        for rank, c in enumerate(ranked, start=1):
            if stated[c]:
                total += 1 / rank
                break
    found = sum(any(stated[c] for c in ranked) for ranked, stated in zip(rankings, stateds))
    return total / found if found else 0.0
