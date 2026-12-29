# Forge 26: Hybrid search

BM25 only sees shared words. Ask about "time off" and a page that says "vacation" scores nothing. In this Lab you give every text a position in a space, so that texts about the same thing can be close without sharing a word. Then you merge that ranking with BM25's.

The embeddings here come from linear algebra, not from a pretrained model. They know only what the documents themselves show. That makes them small enough to build in one sitting, and easy to test.

## Step 1: TF-IDF rows

Turn each document into one row with a column per known term. The weight is (1 + ln tf) × idf, so repeats help less and less, and rare terms count more. This idf is ln((1 + N) / (1 + df)) + 1. The final `+ 1` leaves a term that is in every document with a weight of 1 instead of wiping it out. It is not the BM25 idf from Forge 25; both are common choices.

Then scale every row to length 1. Long documents no longer dominate, and the dot product of two rows is their cosine.

A question gets the same treatment, with the vocabulary and idf **learned from the documents**. Recompute idf from the question and the two sides no longer share a scale. Words the documents never used are dropped. If nothing is left, the row stays zero: do not divide by its length.

## Step 2: LSA, or embeddings from an SVD

Latent semantic analysis factors the document matrix, X = U S Vᵀ, and keeps only the strongest directions. The rows of Vᵀ are directions in term space. Words that keep the same company load on the same direction.

Six tiny documents show the effect:

1. `car engine wheel`
2. `auto engine wheel`
3. `car engine`
4. `auto wheel`
5. `soup spoon bowl`
6. `soup bowl`

No document holds both "car" and "auto", so for the question `car`, TF-IDF gives document 4 a cosine of exactly 0. With LSA it depends on how many dimensions you keep:

| Dimensions kept | Cosine of `car` with document 4 | With document 3 |
| --- | --- | --- |
| 2 | 1.00 | 1.00 |
| 3 | -0.17 | 0.99 |
| 5 | -0.10 | 0.83 |
| 6 | 0.00 | 0.76 |

With two dimensions, one direction stands for vehicles and one for soup, and the link appears. With all six, LSA is TF-IDF cosine again. The gain comes from what you **throw away**, and so does the damage: at two dimensions, "car" and "auto" can no longer be told apart. The number of dimensions is a setting to choose on practice questions.

Four details matter:

- **Do not centre the columns.** Subtracting the mean first gives PCA. LSA factors the matrix as it is.
- **Use one projection for both sides.** `embed` multiplies by the same components for documents and questions, so a new question needs no new SVD.
- **Signs are arbitrary.** The SVD may return a direction or its opposite. Cosines do not change, because both sides flip together. Never compare embeddings from two separate fits.
- **Drop rounding noise.** A matrix of rank 2 has two real directions. The rest have singular values near 1e-16 and point nowhere useful.

The **energy** is the share of X's squared entries that you kept. It tells you how well you rebuild X, not how well you search.

## Step 3: cosine and top-k

Cosine is the dot product after both vectors are scaled to length 1. A zero vector has no direction, so give it cosine 0. If you let nan through, every comparison with it is false and the sort order means nothing.

`top_k` has three traps:

- **Noise is not a match.** Unrelated texts get cosines like 3e-17. Use a small threshold, not `> 0`.
- **Filter before you cut.** Suppose the user may see only documents in force today. If you take the best 5 and then filter, blocked documents use up places and you may return 2 results, or none.
- **An empty filter is not "no filter".** In Python, `not set()` is true. If you test `not allowed`, a user who may see nothing gets everything.

## Step 4: reciprocal rank fusion

BM25 scores have no upper limit, and cosines stop at 1. Add them and BM25 decides almost everything. Reciprocal rank fusion (RRF) uses only positions: an item earns 1 / (k + rank) from each list that contains it.

Take the lists `[0, 1]` and `[2, 1]` with k = 60. Item 1 is second in both and earns 2/62 = 0.0323. Items 0 and 2 are first in one and earn 1/61 = 0.0164. Agreement wins. With k = 0, item 1 earns 1/2 + 1/2 and items 0 and 2 earn 1 each, so all three tie. A small k makes first place count for more, and k = 60 is the value from the paper that introduced RRF.

Fuse deep lists (50 here) and cut to k at the end. An item that both retrievers rank just below your k may be the best answer of all, and fusing only the top k of each would never see it.

## Does it help? Measure

Your code, on the game's Lumen Labs Handbook: 608 sections and 1,347 distinct terms. 100 dimensions keep 63% of the energy and 200 keep 82%. The dimensions were chosen on practice questions, and these are the results on 107 held-out questions:

| Pipeline | Recall@5 | MRR | First result is enough |
| --- | --- | --- | --- |
| BM25 | 0.81 | 0.76 | 0.63 |
| LSA, 200 dimensions | 0.79 | 0.70 | 0.55 |
| BM25 + LSA, fused | 0.77 | 0.70 | 0.55 |
| BM25, version filter | 0.82 | 0.77 | 0.64 |
| Fused, version filter | 0.83 | 0.72 | 0.57 |

Hybrid search does **not** beat BM25 here. For the first place alone, fusion gains 3 questions and loses 11 (exact McNemar p = 0.057). RRF trusts both lists equally, so a weaker list can pull a correct first result down.

Keep the claim as narrow as the evidence. This LSA learned from a few hundred short sections. The table says nothing about embeddings pretrained on large text collections, which bring knowledge of language from outside your documents. What carries over is the method: a baseline, held-out questions, and a paired test before you add a moving part.

## In an interview

Expect these follow-ups. Why fuse ranks and not scores? Where do you apply a permission filter, and what goes wrong if you do it last? Your hybrid search made the first result worse: what next? One good answer is to keep the fused list for recall and rerank its top results with a model that reads the question and the text together. On this handbook, with the version filter on, the game's small reranker repairs the first place that fusion spoils.

This Lab compares the question with every section, which is fine for hundreds of texts. Large collections use approximate nearest-neighbour indexes, which give up a little recall for speed.

The solver (`lib/solvers/denseRetrieval.ts`) uses the same formulas, and a test checks that this Lab agrees with it on the whole handbook. Nothing is trained by gradient descent here, so there are no gradient checks.

Further reading: Deerwester and others, "Indexing by Latent Semantic Analysis" (1990); Cormack, Clarke and Büttcher, "Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods" (2009).
