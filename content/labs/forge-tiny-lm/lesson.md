# Forge 17: a tiny language model

Everything in the Tundra so far has been plumbing around a model: a tokenizer (Forge 14), decoders (Forge 15) and a cache (Forge 16). Now you build the model itself, train it on the Lore Corpus, and hold it to an honest standard: it has to beat the counting models on text it has never seen.

The model is the classic neural language model from before transformers: look up an embedding for each of the last few characters, concatenate them, pass the result through one tanh layer, and read off one logit per character. With 8 characters of context, 10-dimensional embeddings and 96 hidden units it has 10,986 parameters. It is small on purpose: it trains in seconds, in your browser, and every idea it uses carries straight over to a transformer.

## Teacher forcing, and the leak to avoid

Training a language model is ordinary classification. Every position in the text becomes one example: the input is the characters just before it, the label is the character at it. That is teacher forcing: the model always conditions on the true history, never on its own guesses. make_windows builds every (context, target) pair at once. The start of the text has no history, so pad it with the newline id that separates tales, exactly as the n-gram baselines do.

The one bug that matters here is an off-by-one that puts the target inside its own window. Nothing crashes, and the loss drops towards zero, which looks like success. A loss that is too good to be true is a leakage alarm, the same lesson as the Leakage fight, in a new costume.

## Forward, loss and backward

The forward pass is three lines once the shapes are clear. E[X] has shape (rows, context, d_embed); reshaping to (rows, context x d_embed) keeps each character's vector whole and in order, oldest first. The loss is the mean cross-entropy, computed with a stable log-softmax because a confident model produces large logits.

Backward is the Forge 5 MLP again with one new piece: the embedding table. Each row of E receives the sum of the gradients from every place its character was used. That is a scatter-add, and NumPy's fancy-index += silently keeps only one of the repeated writes. The finite-difference check on a context like "aaa" is there to catch exactly that.

## Train, then measure on held-out text

train is minibatch Adam on random rows, with the batch indices drawn from one seeded generator, so a run can be repeated exactly. Your training loss is not the result. The result is perplexity on the validation tales: exp of the mean negative log-likelihood per character, in nats. Perplexity 30 means the model is as unsure as a uniform guess over the alphabet; perplexity 1 means it is never surprised.

The hidden test trains your model for 1,000 steps on 60 tales and compares its validation perplexity with the add-k (k = 0.1) character n-gram models for every n from 0 to 7, fitted to the same 60 tales. Your model must beat the best of them. The baselines are recomputed inside the test, never typed in.

## What the comparison does and does not show

A count model with n = 5 is a strong opponent on a corpus this regular, and it gets stronger if you tune its smoothing: with k = 0.01 the 5-gram beats this tiny model at this training budget. That is not a flaw in the Lab; it is the point of a baseline. A fair comparison tunes the baseline as carefully as the model, and reports both. The neural model's advantages are elsewhere: it shares statistics between similar contexts through its embeddings, its size does not grow with the number of distinct contexts seen, and it can be made deeper or wider, given more context, and trained longer. The transformer you built in the Atoll is the same idea with attention in place of a fixed window.

next_char_probs is the bridge back to Forge 15: feed its output to your sampler and the companion starts telling tales of its own.

Further reading: Bengio et al., "A Neural Probabilistic Language Model" (2003); Chen and Goodman's study of n-gram smoothing techniques; Karpathy's makemore series for a walk-through of the same model family.
