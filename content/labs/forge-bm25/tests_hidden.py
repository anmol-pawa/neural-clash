import math
import random

from nc_test import assert_close

RUNBOOK = """# Restart the queue

Page the on-call engineer first. Never restart twice within 3.5 minutes!

## Steps

1. Drain the workers. Wait for zero.
2. Restart `queue-main`.

| Queue | Owner |
| --- | --- |
| main | Tomas |
"""


def _raises(fn, *args):
    try:
        fn(*args)
    except ValueError:
        return True
    return False


def _random_docs(rng, n, vocab="abcdefgh"):
    # Skewed on purpose: "a" is in most documents, "h" in few.
    weights = [2.0 ** -i for i in range(len(vocab))]
    return [rng.choices(vocab, weights, k=rng.randint(0, 14)) for _ in range(n)]


def _slow_scores(docs, query, k1, b):
    """BM25 straight from the definition: scan every document for every query token."""
    avg = sum(map(len, docs)) / len(docs)
    out = []
    for doc in docs:
        score = 0.0
        for t in query:
            tf = doc.count(t)
            if tf:
                df = sum(t in other for other in docs)
                rarity = math.log(1 + (len(docs) - df + 0.5) / (df + 0.5))
                score += rarity * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(doc) / avg))
        out.append(score)
    return out


def test_fixed_chunks_match_the_definition():
    rng = random.Random(25)
    for _ in range(200):
        n = rng.randint(1, 30)
        text = rng.choice(["", " ", "\n"]) + "".join(f"w{i}" + rng.choice([" ", "\n", "  ", "\n\n"]) for i in range(n))
        size = rng.randint(1, 9)
        overlap = rng.randrange(size)
        chunks = [tuple(c) for c in chunk_fixed(text, size, overlap)]
        got = [text[s:e].split() for s, e in chunks]
        words = text.split()
        want, i = [words[:size]], 0
        while i + size < n:
            i += size - overlap
            want.append(words[i:i + size])
        assert got == want, f"{n} words, size {size}, overlap {overlap}: got {got}"
        assert all(text[s:e] == text[s:e].strip() for s, e in chunks), "a chunk starts and ends on a word"


def test_fixed_chunks_edge_cases():
    assert chunk_fixed("", 5) == [] and chunk_fixed(" \n ", 5) == []
    for size, overlap in [(0, 0), (-1, 0), (3, 3), (3, 4), (3, -1)]:
        assert _raises(chunk_fixed, "a b c d", size, overlap), f"size {size}, overlap {overlap} must raise ValueError"


def test_pack_units_never_cuts_or_loses_a_unit():
    units = text_units(RUNBOOK)
    for size in range(1, 40):
        chunks = pack_units(RUNBOOK, units, size)
        inside = [[u for u in units if s <= u[0] and u[1] <= e] for s, e in chunks]
        assert [u for group in inside for u in group] == units, f"size {size}: every unit belongs to exactly one chunk"
        counts = [sum(len(RUNBOOK[s:e].split()) for s, e in group) for group in inside]
        for i, (group, n) in enumerate(zip(inside, counts)):
            assert n <= size or len(group) == 1, f"size {size}: chunk {i} has {n} words"
            if i:
                s, e = group[0]
                assert counts[i - 1] + len(RUNBOOK[s:e].split()) > size, f"size {size}: chunk {i} would have fitted before"


def test_pack_units_edge_cases():
    assert pack_units("", [], 5) == []
    assert _raises(pack_units, "a b", [(0, 3)], 0)


def test_index_matches_a_scan():
    rng = random.Random(7)
    for _ in range(50):
        docs = _random_docs(rng, rng.randint(1, 12))
        index = build_index(docs)
        want = {t: [(i, d.count(t)) for i, d in enumerate(docs) if t in d] for d in docs for t in d}
        assert {t: [tuple(p) for p in ps] for t, ps in index["postings"].items()} == want
        assert list(index["lengths"]) == [len(d) for d in docs]
        assert_close(index["avg_length"], sum(map(len, docs)) / len(docs))
    empty = build_index([])
    assert not empty["postings"] and not empty["lengths"] and empty["avg_length"] == 0


def test_idf_falls_with_df_and_stays_positive():
    values = [idf(10, df) for df in range(11)]
    assert all(x > y for x, y in zip(values, values[1:])), "a rarer term weighs more"
    assert values[-1] > 0, "a term in every document still weighs a little"
    assert_close(idf(3, 1), math.log(1 + 2.5 / 1.5))


def test_scores_match_the_definition():
    rng = random.Random(11)
    for _ in range(120):
        docs = _random_docs(rng, rng.randint(2, 15)) + [["a"]]
        query = rng.choices("abcdefghz", k=rng.randint(0, 5))
        k1, b = rng.choice([(1.2, 0.75), (0.0, 0.75), (2.0, 0.0), (0.5, 1.0)])
        got = bm25_scores(build_index(docs), query, k1, b)
        assert_close(got, _slow_scores(docs, query, k1, b), msg=f"query {query}, k1={k1}, b={b}")


def test_term_frequency_saturates():
    docs = [["x"] * n + ["pad"] * (50 - n) for n in (1, 2, 10, 40)]
    s = bm25_scores(build_index(docs), ["x"])
    assert s[0] < s[1] < s[2] < s[3], "more matches score higher"
    assert s[3] < 2.2 * s[0], "but with equal lengths the gain can never pass k1 + 1 = 2.2 times"


def test_shorter_document_wins_on_equal_counts():
    docs = [["visa"] + ["pad"] * 20, ["visa", "pad"], ["pad"] * 5]
    assert search(build_index(docs), ["visa"], 5) == [1, 0]


def test_repeated_and_unknown_query_tokens():
    index = build_index([["a", "b"], ["b", "c"], ["c"]])
    once, twice = bm25_scores(index, ["a"]), bm25_scores(index, ["a", "a"])
    assert_close(twice[0], 2 * once[0])
    assert_close(bm25_scores(index, ["zebra", "a"]), once)
    assert search(index, ["zebra"], 3) == [], "nothing matches, so there are no results"
    assert search(index, [], 3) == []


def test_search_order_ties_and_k():
    rng = random.Random(3)
    for _ in range(80):
        docs = _random_docs(rng, 10) + [["a"], ["a"], ["a"]]
        index = build_index(docs)
        query = rng.choices("abcdefgh", k=2)
        scores = bm25_scores(index, query)
        want = sorted((d for d in range(len(docs)) if scores[d] > 0), key=lambda d: (-scores[d], d))
        for k in (1, 3, 50):
            assert search(index, query, k) == want[:k]


def test_facts_must_be_whole_and_in_the_right_document():
    facts = [[("a", 10, 20)], [("a", 30, 40), ("b", 5, 9)]]
    chunks = [("a", 0, 20), ("a", 10, 40), ("a", 0, 19), ("a", 11, 35), ("b", 5, 9), ("b", 6, 50), ("c", 0, 99)]
    got = [set(x) for x in stated_facts(chunks, facts)]
    assert got == [{0}, {0, 1}, set(), set(), {1}, set(), set()]


def test_recall_counts_each_fact_once():
    stated = [{0}, {0}, set(), {1, 2}]
    for ranked, k, want in [([0, 1, 2, 3], 1, 1 / 4), ([0, 1, 2, 3], 2, 1 / 4), ([0, 1, 2, 3], 4, 3 / 4), ([3, 0], 10, 3 / 4), ([], 5, 0)]:
        assert_close(recall_at_k(ranked, stated, 4, k), want)
    assert _raises(recall_at_k, [0], stated, 0, 3) and _raises(recall_at_k, [0], stated, 1, 0)


def test_mrr_keeps_failures_in_the_mean():
    stated = [set(), {0}, {1}, {0, 1}]
    assert_close(mean_reciprocal_rank([[1, 2, 3]], [stated]), 1.0)
    assert_close(mean_reciprocal_rank([[0, 0, 2, 1], [0], [], [3]], [stated] * 4), (1 / 3 + 0 + 0 + 1) / 4)
    assert _raises(mean_reciprocal_rank, [], [])


def test_whole_pipeline_finds_the_facts_that_blind_cuts_destroy():
    needles = ["Never restart twice within 3.5 minutes!", "| main | Tomas |"]
    facts = [[("runbook", RUNBOOK.index(n), RUNBOOK.index(n) + len(n))] for n in needles]
    questions = ["How many minutes between a restart twice?", "Is Tomas the owner of main?"]

    def run(spans):
        chunks = [("runbook", s, e) for s, e in spans]
        index = build_index([tokenize(RUNBOOK[s:e]) for s, e in spans])
        return [recall_at_k(search(index, tokenize(q), 3), stated_facts(chunks, [f]), 1, 3) for q, f in zip(questions, facts)]

    assert run(chunk_fixed(RUNBOOK, 6))[0] == 0, "cutting every six words splits the first fact, so no chunk can state it"
    assert run(pack_units(RUNBOOK, text_units(RUNBOOK), 12)) == [1, 1]
