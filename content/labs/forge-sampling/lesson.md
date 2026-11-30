# Forge 15: decoding, from logits to text

A language model never outputs text. At every step it outputs one logit per vocabulary id, and something outside the model decides which id comes next. That something is the decoder, and the same trained weights can sound dull, creative, repetitive or unhinged depending only on how you decode. You will build the standard toolbox and the exact conventions the hidden tests use.

## Greedy and why it is not enough

Greedy decoding takes the argmax every step. It is deterministic and cheap, and it is the right default for short factual answers or code a test will check. Its weaknesses are well known: it locks into loops ("the owl saw the owl saw the owl"), and it can miss a sequence whose first token looked slightly worse but whose continuation is far more likely. Ties go to the lower id here so two correct implementations always agree.

## Temperature

Divide the logits by T before the softmax. T below 1 sharpens the distribution toward the argmax; T above 1 flattens it toward uniform; T approaching 0 is greedy. Temperature does not change the ranking of ids, only how much the tail gets sampled. Work in log space: subtract the max logit before exponentiating, or a logit of 1000 overflows to infinity and the whole row becomes nan.

## Truncation: top-k and top-p

Even at T = 1, thousands of individually unlikely ids together hold real probability, and one bad draw from that tail can derail a sentence. Truncation removes the tail before sampling. Top-k keeps the k most likely ids. Top-p (nucleus) keeps the smallest set of most likely ids whose mass reaches p, including the id that crosses p, so the set grows when the model is unsure and shrinks when it is confident. Both renormalise what is left. When both are on, this Lab applies top-k first and top-p second; the other order gives a different distribution, and the hidden tests check which one you used.

## Repetition penalty

The multiplicative penalty divides a positive logit by the penalty and multiplies a negative one by it, so every id already in the context (prompt included) becomes less likely. Dividing a negative logit would move it toward zero and make the id more likely: a classic bug. This form penalises each id once; additive frequency penalties instead grow with every repeat. Penalties are a blunt tool: they also punish words a good answer must repeat, such as a name.

## Sampling with an explicit uniform

Sampling takes a uniform u in [0, 1) and returns the first id whose cumulative probability exceeds u. Passing u in, instead of calling a random generator inside, makes generation reproducible: fix the seed and the text is identical, which is what lets the hidden tests compare your output token for token and check that 20,000 seeded draws land within a few standard deviations of the target probabilities.

## Beam search

Beam search keeps the beam_width best partial sequences by summed log-probability, extends each by every id, and keeps the best again. Width 1 is greedy; an unlimited width is exhaustive search. Finished hypotheses (ending in eos) stop growing. Summed log-probabilities always favour short outputs, so the final ranking divides by length to the power length_penalty. Beam search shines when there is one right answer (translation, constrained formats). For open-ended text it tends to produce bland, repetitive output: the most likely sequence is often not the most human one, which is why chat models usually sample.

## Honest limits

These are the textbook strategies. Production systems add more (min-p, typical sampling, constrained decoding to a grammar or JSON schema, speculative decoding for speed), and which knobs a hosted model exposes varies by provider and model. The trade-off stays the same: determinism and accuracy on one side, diversity on the other. Measure it with evals on your task instead of guessing a temperature.

Further reading: the nucleus sampling paper (Holtzman et al., "The Curious Case of Neural Text Degeneration") and the CTRL paper (Keskar et al.) for the repetition penalty.
