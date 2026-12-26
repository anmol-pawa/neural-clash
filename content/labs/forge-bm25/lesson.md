# Forge 25: BM25 search

A model can only quote your company's refund rule if the rule is in its prompt. Retrieval is the part that puts it there: cut the documents into chunks, index them, and fetch the few chunks that match the question. This Lab builds that part with word matching alone, and then the two numbers that tell you whether it works.

There is no model here, real or simulated. Everything you write is plain Python, and it is the baseline that any vector search has to beat.

## Step 1: chunks that remember where they came from

`chunk_fixed` slides a window of `size` words over the text. Return character offsets, not rebuilt strings. With offsets, `text[start:end]` is the exact source, so you can cite it, highlight it, and check whether a chunk really holds a fact. If you split into words and join them with spaces, the first line break already puts every later offset in the wrong place.

A blind window can cut a sentence in half, and then no chunk states that fact. There are two common repairs:

- **Overlap:** each window repeats the end of the last one, so a sentence cut by one window can be whole in the next. The index gets bigger. Stop once a window reaches the last word, or you add a final chunk that only repeats text you already have.
- **Cut at sentence ends:** `pack_units` fills each chunk with whole sentences, list items and table rows. A sentence longer than the budget stays in one piece. Going over the budget once is better than losing the fact.

On the game's Lumen Labs Handbook (84 practice questions, 71 of them answerable from it; chunks of up to 30 words indexed with their document's title), your code gives:

| Chunks | Facts cut per question | Recall@5 |
| --- | --- | --- |
| 30 words, no overlap | 0.37 | 0.58 |
| 30 words, overlap 15 | 0.00 | 0.77 |
| whole sentences, up to 30 | 0.00 | 0.78 |

These documents are short, so treat this as evidence about cut facts, not as advice on chunk size.

## Step 2: the inverted index

Scanning every document for every query is wasteful, because most documents share no word with the question. An inverted index stores, for each term, its **postings**: which documents contain it, and how often. A query then reads only the lists of its own words. The length of a postings list is the term's **document frequency**, provided each document appears once. Append a pair per occurrence and a word repeated in one document suddenly looks common everywhere.

## Step 3: BM25, one idea at a time

Start with "count the matching words" and repair what goes wrong.

**Rare words say more.** In a travel handbook, "travel" separates nothing and "visa" separates a lot. Weight each term by

idf = ln(1 + (N - df + 0.5) / (df + 0.5))

where N is the number of documents and df is how many contain the term. With N = 3, df = 1, 2 and 3 give 0.98, 0.47 and 0.13. The `1 +` keeps the weight positive. Without it, a term found in more than half of the documents gets a negative weight, and matching it would push a document *down*.

**Repeats help less and less.** Ten mentions of "refund" are not ten times the evidence. BM25 uses tf × (k1 + 1) / (tf + k1). With k1 = 1.2, counts of 1, 2, 3 and 10 are worth 1.00, 1.38, 1.57 and 1.96, and no count can reach 2.2. Setting k1 = 0 ignores repeats altogether.

**Long documents match by accident.** More words mean more chance matches, so k1 is multiplied by 1 - b + b × length / average length. A document longer than average needs more mentions for the same credit. b = 0 switches this off and b = 1 applies it fully.

Put together, each query token adds idf × tf × (k1 + 1) / (tf + k1 × (1 - b + b × length / average length)).

Try it on three tiny documents:

1. `Refund policy. Refunds take five days. A refund over 50 credits needs approval.`
2. `Travel policy. Book travel early.`
3. `Visa letters. Ask the travel desk.`

For the query `travel visa`, document 2 scores 0.70 and document 3 scores 1.64. Document 2 says "travel" twice, but "visa" is the rare word and only document 3 has it. Document 1 scores 0, so it is **not a result**. Return only documents that matched something: padding the list to k hands the model irrelevant text for a question the corpus cannot answer.

The defaults k1 = 1.2 and b = 0.75 are a common starting point, not a law. On the handbook, changing them hardly matters. Tune them on your own questions.

## Step 4: measure facts, not chunks

If you count relevant *chunks*, a pipeline with overlap gets paid twice for the same sentence, and you cannot compare two chunk sizes. So count **facts**. A chunk states a fact only if it holds the whole sentence, list item or row, in the right document. Some facts are stated in more than one place, and any of those places will do.

- **Recall@k:** the share of the needed facts that the first k chunks state together. Each fact counts once. It asks: could the model answer from this prompt at all?
- **MRR (mean reciprocal rank):** the mean of 1 / rank of the first useful chunk. It asks: how far down is the first help? A question with no useful chunk adds 0 and stays in the average. Leave it out, and a retriever that fails on half of the questions can still score a perfect 1.

MRR looks only at the first useful chunk, so for a question that needs two facts it can be perfect while recall@k is one half. Report both.

## Where this sits in real systems

Lexical search is strong when the question and the document share exact words: error codes, product names, clause numbers. It cannot see that "time off" and "vacation" mean the same thing. Embedding search aims at that gap, and Forge 26 builds a small version of it. Whether combining the two helps depends on the corpus, so measure it.

In an interview, expect three follow-ups. Why does BM25 saturate? What happens to idf and the average length when documents are added or deleted? How would you tell a chunking failure (no chunk holds the fact) from a ranking failure (a chunk holds it, but too far down)? You now have code that answers the last one.

The Retrieval Reef solver (`lib/solvers/retrieval.ts`) uses the same formulas, and a test checks that this Lab agrees with it on the whole handbook. Nothing here is differentiable, so there are no gradient checks.

Further reading: Robertson and Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond"; Manning, Raghavan and Schütze, "Introduction to Information Retrieval".
