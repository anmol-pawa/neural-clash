from nc_test import assert_close


def test_pretokenize_keeps_the_leading_space_on_the_word():
    assert pretokenize("the fox, the owl.") == ["the", " fox", ",", " the", " owl", "."]
    assert "".join(pretokenize("a  b\nc")) == "a  b\nc"


def test_merge_pair_is_non_overlapping_left_to_right():
    assert merge_pair([0, 0, 0], 0, 0, 9) == [9, 0]
    assert merge_pair([1, 2, 1, 2, 3], 1, 2, 7) == [7, 7, 3]


def test_first_merge_is_the_most_frequent_pair():
    vocab, merges = train_bpe("low low low lot", 1)
    assert vocab[:5] == [" ", "l", "o", "t", "w"]  # base characters in sorted order
    assert len(merges) == 1 and vocab[5] == "lo"   # "lo" is in all four words; "ow" in three


def test_round_trip():
    text = "the owl sang to the owls."
    vocab, merges = train_bpe(text, 10)
    ids = encode(vocab, merges, text)
    assert decode(vocab, ids) == text
    assert len(ids) < len(text)  # merges compress
    assert_close(len(vocab), len(set(text)) + len(merges))
