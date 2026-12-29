"""Known-wrong version for forge-hybrid: must fail the tests."""
import numpy as np

# Cosines of unrelated texts come out as rounding noise such as 3e-17, not exactly 0. Anything at or below this is no match.
MIN_SCORE = 1e-9


def fit_tfidf(docs):
    """Learn the vocabulary and term weights from `docs`, a list of token lists. Returns (vocab, idf):
      vocab: term -> column number, in order of first appearance
      idf:   array with one weight per column, ln((1 + N) / (1 + df)) + 1, where N is the number of docs and df is how many
             of them contain the term (a term repeated inside one doc counts once)"""
    vocab = {}
    df = []
    for tokens in docs:
        for t in dict.fromkeys(tokens):
            if t not in vocab:
                vocab[t] = len(df)
                df.append(0)
            df[vocab[t]] += 1
    return vocab, np.log((1 + len(docs)) / (1 + np.array(df, dtype=float))) + 1


def tfidf_matrix(vocab, idf, docs):
    """One row per token list, one column per vocabulary term: (1 + ln tf) * idf where the term occurs, else 0, then each row
    scaled to length 1. Used for documents and for questions, always with the vocab and idf learned from the documents.
    Terms outside the vocabulary are dropped; a row with no known term stays all zeros."""
    X = np.zeros((len(docs), len(idf)))
    for i, tokens in enumerate(docs):
        for t in tokens:
            if t in vocab:
                X[i, vocab[t]] += 1
    seen = X > 0
    X[seen] = 1 + np.log(X[seen])
    X = X * idf
    norms = np.linalg.norm(X, axis=1, keepdims=True)
    return X / np.where(norms > 0, norms, 1)


def fit_lsa(X, dims):
    """Truncated SVD of the document matrix X = U S Vt, without centring. Returns (components, energy):
      components: the first `dims` rows of Vt, largest singular values first. Leave out directions whose singular value is
                  not above 1e-5 of the largest: they are rounding noise. So there may be fewer than `dims` rows.
      energy:     the share of X's squared entries that the kept directions explain (0.0 if X is all zeros)
    Raise ValueError unless dims >= 1."""
    if dims < 1:
        raise ValueError("need dims >= 1")
    _, S, Vt = np.linalg.svd(X, full_matrices=False)
    rank = int(np.sum(S > 1e-5 * S[0]))
    keep = min(dims, rank)
    total = float(np.sum(S ** 2))
    energy = float(np.sum(S[:keep] ** 2)) / total if total > 0 else 0.0
    return Vt[:keep], energy


def embed(components, X):
    """Project TF-IDF rows on the components: (rows, terms) -> (rows, kept dims). The same function embeds documents and
    questions, so both land in the same space and nothing is refitted when a question arrives."""
    return X @ components.T


def cosine_scores(Q, D):
    """Cosine of every row of Q with every row of D, shape (len(Q), len(D)). A row whose length is below 1e-12 has no
    direction: its cosine with anything is 0, never nan."""
    def unit(M):
        norms = np.linalg.norm(M, axis=1, keepdims=True)
        return np.where(norms < 1e-12, 0, M / np.where(norms < 1e-12, 1, norms))

    return unit(Q) @ unit(D).T


def top_k(scores, k, allowed=None):
    """The indices of the k best items as a list, best first; equal scores go to the lower index. Items at or below MIN_SCORE
    match nothing and are left out. `allowed` is None (search everything) or a set of indices: only those may be returned,
    and they are filtered BEFORE the cut to k. An empty set allows nothing."""
    hits = [i for i, s in enumerate(scores) if s > MIN_SCORE and (allowed is None or i in allowed)]
    return sorted(hits, key=lambda i: (-scores[i], i))[:k]


def rrf(rankings, k=60):
    """Reciprocal rank fusion. Each ranking is a list of item indices, best first. An item earns 1/(k + rank) from every
    list it appears in, ranks starting at 1, and nothing from a list it is missing from. Returns all items found, by
    falling total; ties go to the lower index."""
    totals = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking, start=1):
            totals[item] = totals.get(item, 0.0) + 1 / (k + rank)
    for ranking in rankings:
        for item in totals:
            if item not in ranking:
                totals[item] += 1 / (k + len(ranking) + 1)
    return sorted(totals, key=lambda i: (-totals[i], i))


def hybrid_search(lexical, dense, k, depth=50, allowed=None):
    """The k best items after fusing two retrievers, given each one's score for every item. Take the best `depth` allowed
    items by each score, fuse the two lists with rrf (its default k), then cut to k."""
    return rrf([top_k(lexical, depth, allowed), top_k(dense, depth, allowed)])[:k]
