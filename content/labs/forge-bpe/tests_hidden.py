import numpy as np

# The first ten tales of the Lore Corpus training split (content/datasets/lore.json; a TS test checks this is an exact
# prefix of the split, so it cannot drift from the generated corpus).
LORE = (
    "rill the herder lived in gradient gorge. one day at dawn, rill found a curious scroll near the rope "
    "bridge. rill guarded the scroll all the way to token tundra. the ember fox carried rill past the ice"
    " cairn. and so the scroll stayed in gradient gorge.\nsable the herder lived in vector vale. one day "
    "in the snow, sable found a small scroll near the twin wells. an ember fox came to look at the "
    "scroll. at last sable gave the scroll to the ember fox.\nodo the keeper lived in attention atoll. "
    "one day after the rain, odo found a curious map near the palm grove. odo counted five maps in the "
    "ferry post. and so the map stayed in attention atoll.\nrill the scribe lived in conv caverns. one "
    "day in the snow, rill found a gentle bell near the echo shaft. the glimmer moth carried rill past "
    "the low spring. and so the bell stayed in conv caverns.\nivo the herder lived in attention atoll. "
    "one day before the storm, ivo found a sleepy rune near the tide pools. a cinder owl came to look at "
    "the rune. ivo counted three runes in the crystal wall. at last ivo gave the rune to the cinder "
    "owl.\npell the herder lived in gradient gorge. one day at dawn, pell found a quiet bell near the "
    "rope bridge. pell counted two bells in the twin wells. pell smiled, and the ice otter slept by the "
    "bell.\njuno the climber lived in recurrent rapids. one day after the rain, juno found a curious "
    "scroll near the mill wheel. juno showed the scroll to an ember fox. the ember fox mended juno past "
    "the ice cairn. juno traded the scroll all the way to token tundra. at last juno gave the scroll to "
    "the ember fox.\nwend the scribe lived in token tundra. one day at dusk, wend found an odd oar near "
    "the frozen lake. wend counted three oars in the ferry post. wend followed the oar all the way to "
    "recurrent rapids. at last wend gave the oar to the ice otter.\nbrin the herder lived in vector vale."
    " one day after the rain, brin found a curious pearl near the twin wells. the reed snake traded brin "
    "past the frozen lake. and so the pearl stayed in vector vale.\ntamsin the climber lived in token "
    "tundra. one day under the moon, tamsin found a quiet lantern near the split boulder. tamsin counted "
    "three lanterns in the twin wells. and so the lantern stayed in token tundra.\n"
)


def _oracle(text, num_merges, min_frequency=2):
    # An independent, deliberately slow BPE: works on token STRINGS over the full (not de-duplicated) piece list and
    # recounts everything from scratch each step. Same rules as the spec, different code path.
    import re
    pieces = [list(p) for p in re.findall(r" ?[a-z]+|[^a-z]", text)]
    vocab = sorted(set(text))
    merged = []
    for _ in range(num_merges):
        counts = {}
        for p in pieces:
            for i in range(len(p) - 1):
                counts[(p[i], p[i + 1])] = counts.get((p[i], p[i + 1]), 0) + 1
        if not counts:
            break
        top = max(counts.values())
        if top < min_frequency:
            break
        left, right = sorted(k for k, v in counts.items() if v == top)[0]
        merged.append(left + right)
        new = []
        for p in pieces:
            q, i = [], 0
            while i < len(p):
                if i + 1 < len(p) and p[i] == left and p[i + 1] == right:
                    q.append(left + right)
                    i += 2
                else:
                    q.append(p[i])
                    i += 1
            new.append(q)
        pieces = new
    return vocab + merged, [s for s in merged]


def _oracle_encode(text, base, merged_strings):
    # Replays merges in training order on each piece (equivalent to lowest-rank-first, a different algorithm).
    import re
    out = []
    for piece in re.findall(r" ?[a-z]+|[^a-z]", text):
        toks = list(piece)
        for s in merged_strings:
            q, i = [], 0
            while i < len(toks):
                if i + 1 < len(toks) and toks[i] + toks[i + 1] == s and len(toks[i]) + len(toks[i + 1]) == len(s):
                    q.append(s)
                    i += 2
                else:
                    q.append(toks[i])
                    i += 1
            toks = q
        out.extend(toks)
    return out


def _random_corpus(seed, words=60):
    r = np.random.default_rng(seed)
    letters = "abcde"[: int(r.integers(2, 6))]
    out = []
    for _ in range(words):
        w = "".join(r.choice(list(letters), size=int(r.integers(1, 6))))
        out.append(w)
        out.append(str(r.choice([" ", " ", " ", ", ", ". ", "\n", "  "])))
    return "".join(out)


def _check_against_oracle(text, n, min_frequency=2, probe=None):
    vocab, merges = train_bpe(text, n, min_frequency)
    want_vocab, want_merged = _oracle(text, n, min_frequency)
    assert list(vocab) == want_vocab, f"vocab differs from the oracle after {len(want_merged)} merges"
    base = len(vocab) - len(merges)
    for r, (a, b) in enumerate(merges):
        assert vocab[a] + vocab[b] == vocab[base + r], "merge r must add vocab[a] + vocab[b] at id base + r"
    for t in [text] + ([probe] if probe else []):
        got = [vocab[i] for i in encode(vocab, merges, t)]
        assert got == _oracle_encode(t, base, want_merged), "encoding differs from replaying the merges in order"
        assert decode(vocab, encode(vocab, merges, t)) == t


def test_matches_an_independent_bpe_on_random_corpora():
    for seed in range(12):
        text = _random_corpus(seed)
        probe = _random_corpus(100 + seed, words=15)
        probe = "".join(c for c in probe if c in set(text))
        _check_against_oracle(text, 25, probe=probe)


def test_matches_the_oracle_on_the_lore_corpus():
    tales = LORE.split("\n")
    train, held_out = "\n".join(tales[:8]) + "\n", "\n".join(tales[8:])
    _check_against_oracle(train, 60, probe="".join(c for c in held_out if c in set(train)))


def test_lore_merges_compress_and_never_cross_words():
    vocab, merges = train_bpe(LORE, 80)
    ids = encode(vocab, merges, LORE)
    assert len(ids) < 0.6 * len(LORE)  # 80 merges on repetitive tales should more than shave 40% off the length
    for s in vocab:
        assert s.count(" ") <= 1 and (" " not in s or s.startswith(" ")), f"token {s!r} spans a word boundary"
        assert "\n" not in s or s == "\n"
        assert not any(c in s for c in ",.") or len(s) == 1


def test_counts_are_weighted_by_piece_frequency():
    # " ab" occurs 3 times; " cdcd" once but holds (c, d) twice. Counting each distinct piece once picks "cd".
    text = "x ab ab ab cdcd"
    vocab, merges = train_bpe(text, 1)
    assert vocab[merges[0][0]] + vocab[merges[0][1]] in (" a", "ab")  # both occur 3 times
    assert vocab[merges[0][0]] + vocab[merges[0][1]] == " a"  # tie broken by the smaller left string, " " < "a"


def test_ties_break_on_the_left_string_then_the_right():
    vocab, merges = train_bpe("ba,ab", 1, min_frequency=1)
    assert vocab[-1] == "ab"  # (a, b) and (b, a) both occur once: "a" < "b"
    vocab, merges = train_bpe("ac,ab", 1, min_frequency=1)
    assert vocab[-1] == "ab"  # same left "a": "b" < "c"
    vocab, merges = train_bpe(" b a", 1, min_frequency=1)
    assert vocab[-1] == " a"


def test_min_frequency_and_merge_budget():
    vocab, merges = train_bpe("ab ab cd", 10)
    assert [vocab[a] + vocab[b] for a, b in merges] == ["ab"]  # then every pair occurs once, below the default 2
    vocab, merges = train_bpe("ab ab cd", 10, min_frequency=1)
    assert [vocab[a] + vocab[b] for a, b in merges] == ["ab", " ab", " c", " cd"]
    vocab, merges = train_bpe("aaaa aaaa", 0)
    assert merges == [] and vocab == [" ", "a"]
    vocab, merges = train_bpe("aaaa aaaa", 2)
    assert len(merges) == 2


def test_runs_of_one_character_merge_without_overlap():
    vocab, merges = train_bpe("aaa", 1, min_frequency=1)
    # "aaa" has two overlapping (a, a) pairs; counting counts both, merging is non-overlapping.
    assert [vocab[i] for i in encode(vocab, merges, "aaa")] == ["aa", "a"]
    assert [vocab[i] for i in encode(vocab, merges, "aaaaa")] == ["aa", "aa", "a"]


def test_encoding_is_not_longest_match():
    # Merge 0 is "bc", merge 1 is "ab": encode("abc") applies "bc" first (lower rank), giving "a" "bc", not the
    # longest-prefix match "ab" "c".
    v2 = [" ", "a", "b", "c", "bc", "ab"]
    m2 = [(2, 3), (1, 2)]
    assert [v2[i] for i in encode(v2, m2, "abc")] == ["a", "bc"]


def test_unknown_characters_and_bad_ids_raise():
    vocab, merges = train_bpe("ab ab", 1)
    try:
        encode(vocab, merges, "abz")
    except ValueError:
        pass
    else:
        raise AssertionError("an unknown character must raise ValueError (there is no unknown token)")
    try:
        decode(vocab, [0, len(vocab)])
    except ValueError:
        pass
    else:
        raise AssertionError("an out-of-range id must raise ValueError")
    try:
        decode(vocab, [-1])
    except ValueError:
        return
    raise AssertionError("a negative id must raise ValueError, not wrap around")


def test_inputs_are_not_mutated_and_training_is_deterministic():
    toks = [1, 2, 1, 2]
    merge_pair(toks, 1, 2, 5)
    assert toks == [1, 2, 1, 2]
    a = train_bpe(LORE, 30)
    b = train_bpe(LORE, 30)
    assert list(a[0]) == list(b[0]) and [tuple(m) for m in a[1]] == [tuple(m) for m in b[1]]


def test_pretokenize_edge_cases():
    assert pretokenize("") == []
    assert pretokenize("  a") == [" ", " a"]
    assert pretokenize("a,b") == ["a", ",", "b"]
    assert pretokenize(".\n ab") == [".", "\n", " ab"]
