# Forge 19: the pre-training data pipeline

A language model learns from whatever text it is fed, so most of the work in pre-training happens before the first gradient step. A raw web crawl is full of copies, near copies, boilerplate, menus, spam and code dumps. A data pipeline turns that crawl into a training mix. In this Lab you build the four stages that almost every pipeline has: exact dedup, near-dup dedup, a quality filter and a mixture sampler.

## Exact dedup

Many pages are byte-for-byte or nearly byte-for-byte copies: mirrors, syndicated articles, the same licence text on a thousand repos. Normalise first (lower-case, collapse whitespace), then keep the first document of each group with the same normalised text. At scale the set holds a hash of each document rather than the text, but the idea is the same. Keeping the first copy, in input order, makes the result deterministic and easy to test.

## Near-duplicate dedup with MinHash and LSH

Most copies are not exact. A changed date, a different footer or one edited sentence is enough to defeat exact matching. Near-dup dedup compares documents as sets of character k-shingles (every substring of length k). The similarity of two sets is their Jaccard index, |A and B| / |A or B|.

Comparing every pair is quadratic, which is impossible for billions of documents. MinHash fixes the cost of one comparison. Take a random hash function h and record the smallest h over a document's shingles. If h behaves like a random ordering of all shingles, the chance that two sets have the same minimum is exactly their Jaccard index: the minimum over the union is equally likely to be any element, and the two minimums match exactly when that element is in both sets. Cheap hash families only approximate a random ordering, which is close enough in practice. With many independent hash functions, the fraction of matching positions in two signatures estimates the Jaccard index. Your hash family is h(x) = (a x + b) mod p with p = 2^61 - 1. The product a x needs about 93 bits, so it must be done in Python integers. In int64 numpy it overflows silently, which one of the wrong versions shows.

Locality-sensitive hashing (LSH) removes the all-pairs loop. Cut each signature into b bands of r rows and hash each band into buckets. Two documents become candidates if they agree on every row of at least one band. If their Jaccard index is s, that happens with probability 1 - (1 - s^r)^b, an S-shaped curve that rises steeply near (1/b)^(1/r). With 16 bands of 4 rows, the steep point is 0.5. Raising r makes the filter stricter; raising b makes it more forgiving. The T3 solver (`lib/solvers/pretrain.ts`) computes this curve, and a test checks that your LSH produces it.

LSH only proposes pairs. Your pipeline then checks each candidate's true Jaccard against the threshold, so a lucky band collision cannot delete a distinct document. Confirmed pairs join documents into clusters. A chain of small edits (a close to b, b close to c) puts all three in one cluster even when a and c are not close, and only the lowest index of each cluster survives. A greedy pass that compares documents only with kept ones would miss the end of the chain.

## A heuristic quality filter

After dedup, simple rules remove a lot of junk cheaply: too few words, words that are too short or too long on average, too few words containing a letter, too many markup symbols, too many repeated lines. Each rule targets a kind of page you can picture: a navigation bar, a table of numbers, a templated listing. The thresholds in this Lab are illustrative. Real pipelines tune them by inspecting what each rule removes, and many now add a learned classifier on top. Reporting which rule fired, rather than a single yes or no, is what makes that tuning possible.

## Mixtures and temperature sampling

The cleaned data comes from sources of very different sizes: a huge web crawl, a smaller set of books, a small amount of code or of a low-resource language. Sampling in proportion to size lets the biggest source dominate. Sampling uniformly repeats the small sources many times. The usual compromise samples source i with probability proportional to size_i^alpha. With alpha = 1 sampling follows size, alpha = 0 is uniform, and values in between flatten the mix. (Writing alpha = 1/T gives the same idea as a temperature.) Compute it in log space so that huge sizes cannot overflow.

The weights decide how many epochs each source gets: weight x total tokens / size. A flattened mix can mean many passes over a small source, and too many repeats hurt more than they help. That is the trade-off to state in an interview. Drawing from the mix uses inverse-CDF sampling: one uniform number, one search over the running sum.

## What this Lab does and does not show

Nothing here is differentiable, so there are no gradient checks. Instead, the hidden tests compare your code against independent loop oracles on seeded corpora with planted copies, probe every boundary, and check the statistics: MinHash agreement against the true Jaccard, and sampled frequencies against the weights. Real pipelines also do language identification, PII and toxicity filtering, URL blocklists, benchmark decontamination and model-based scoring, and they run on distributed dataflow engines rather than in one Python loop.

Further reading: Broder, "On the resemblance and containment of documents" (1997); Leskovec, Rajaraman and Ullman, *Mining of Massive Datasets*, chapter 3; Lee et al., "Deduplicating Training Data Makes Language Models Better" (2022); Rae et al., "Scaling Language Models: Methods, Analysis & Insights from Training Gopher" (2021), appendix on quality filtering; Conneau and Lample, "Cross-lingual Language Model Pretraining" (2019), on temperature-scaled language sampling; Penedo et al., "The FineWeb Datasets" (2024).
