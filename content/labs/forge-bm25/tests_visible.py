from nc_test import assert_close

NOTE = "Refunds take\nfive days. Ask  Mira first."


def test_chunks_are_exact_slices():
    chunks = chunk_fixed(NOTE, 3)
    assert [NOTE[s:e] for s, e in chunks] == ["Refunds take\nfive", "days. Ask  Mira", "first."]


def test_overlap_repeats_words():
    chunks = chunk_fixed(NOTE, 4, 2)
    assert [NOTE[s:e] for s, e in chunks] == ["Refunds take\nfive days.", "five days. Ask  Mira", "Ask  Mira first."]


def test_pack_keeps_sentences_whole():
    text = "Mira owns refunds. They take five days. Ask first."
    chunks = pack_units(text, text_units(text), 7)
    assert [text[s:e] for s, e in chunks] == ["Mira owns refunds. They take five days.", "Ask first."]


def test_index_counts_terms():
    index = build_index([["refund", "day", "refund"], ["day"]])
    assert index["postings"] == {"refund": [(0, 2)], "day": [(0, 1), (1, 1)]}
    assert index["lengths"] == [3, 1]
    assert_close(index["avg_length"], 2.0)


def test_rare_word_beats_common_word():
    docs = [["travel", "budget"], ["travel", "visa"], ["travel", "hotel"]]
    assert search(build_index(docs), ["travel", "visa"], 2) == [1, 0]


def test_recall_and_mrr():
    # Two needed facts. Chunk 0 states neither, chunk 1 states fact 0, chunk 2 states both.
    stated = [set(), {0}, {0, 1}]
    assert_close(recall_at_k([0, 1, 2], stated, 2, 2), 0.5)
    assert_close(mean_reciprocal_rank([[0, 1, 2], [2, 0, 1]], [stated, stated]), 0.75)
