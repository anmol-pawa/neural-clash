# Forge 14: a byte-pair-encoding tokenizer

Your companion's attention layers work on vectors, and the embedding table turns **integer ids** into those vectors. Something has to turn text into ids first. That something is the tokenizer, and almost every production language model uses a subword scheme descended from **byte-pair encoding (BPE)**. You will build one and train it on the Lore Corpus.

## Why subwords

**Characters** never meet an unknown symbol, but sequences get long. Attention cost grows with the square of the length, and the model must spend layers rebuilding words.

**Whole words** give short sequences, but the vocabulary explodes and any new word ("tundrafox") becomes an unknown token.

**Subwords** sit in between: common words become one token, rare ones split into reusable pieces, and nothing is ever unknown as long as every base symbol is in the vocabulary.

## Training: merge the most frequent pair, repeat

Start with one token per character. Count every pair of neighbouring tokens across the corpus, merge the most frequent pair into a new token, and repeat. Each merge adds one vocabulary entry and is remembered in order: merge `r` is the `r`-th most useful compression the data suggested. After a few hundred merges on our tales, words like ` the` and ` scroll` are single tokens while rare names stay split.

Three details decide whether two implementations agree exactly, and the hidden tests check all of them:

**Pre-tokenisation.** Before counting, the text is cut into pieces: a word with its optional leading space, or any other single character. Merges never cross a piece, so no token glues two words together or sticks a full stop to a word. Real tokenizers use richer patterns, but the idea is the same.

**Weighted counts.** Count each distinct piece once and multiply by how often it occurs. That gives the same totals as scanning the whole text and is much faster.

**Deterministic ties.** When two pairs have the same count, the one whose left string is smaller wins, then the smaller right string. Without a rule, the result depends on dictionary order and two runs can disagree.

Merging is left to right and **non-overlapping**: `aaa` with the merge `(a, a)` becomes `aa a`, never three tokens.

## Encoding new text

To encode, split into pieces, start from characters, and repeatedly apply the **lowest-rank** merge present in the piece. That is the same as replaying the merges in training order. It is *not* the same as greedily matching the longest vocabulary string, which is a classic wrong answer (the tests include a case where the two disagree). Decoding is a concatenation, so `decode(encode(t)) == t` for any text over the base characters.

## What it costs and what it buys

Fewer tokens per character means more text fits in a context window and each request costs less, because hosted models bill per token. The ratio depends on the tokenizer *and* the language: text unlike the training corpus splits into many more tokens. Measure `len(text) / len(ids)` on your own data rather than trusting a rule of thumb.

## Honest limits

This lab's tokenizer works on characters of a 30-symbol alphabet and raises on anything else. Production tokenizers usually run BPE over **bytes**, so any string (any language, emoji, code) encodes without an unknown token. **WordPiece** picks merges by a likelihood score instead of a raw count, and **Unigram** tokenizers start from a large vocabulary and prune it. All three are subword schemes; the trade-offs (vocabulary size against sequence length, multilingual fairness, odd splits of numbers) are the same.

**Interview signal:** "walk me through BPE training", "why do LLMs struggle to count letters in a word" (they see tokens, not characters), "how would you estimate the token cost of a workload" and "why does the same text cost more tokens in some languages" come up in applied-AI loops. A strong answer names the merge loop, the tie and pre-tokenisation rules, and measures compression on real data.
