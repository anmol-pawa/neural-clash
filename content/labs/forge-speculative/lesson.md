# Forge 23: Speculative decoding

Decoding one token at a time is memory-bound: each step reads every weight of the model to produce a single token, and the GPU's arithmetic units mostly wait. Scoring five tokens in one forward pass costs about the same as scoring one, because the weights are read once either way. Speculative decoding exploits that. A small, cheap **draft** model guesses the next few tokens, and the large **target** model checks all of them in one pass. When the guesses are good you get several tokens for the price of one target pass. The surprising part, and the one this Lab proves with tests, is that a careful accept/reject rule makes the output distribution **exactly** the target's. Nothing is approximated.

## Step 1: how often does a guess survive?

Let p be the target's next-token distribution and q the draft's. The draft proposes x ~ q, and we keep it with probability min(1, p(x) / q(x)). Averaged over x that is the sum over x of min(p(x), q(x)), the overlap of the two distributions, which equals 1 minus their total variation distance. Call it alpha. A draft identical to the target has alpha = 1. A draft that never proposes what the target wants has alpha = 0.

## Step 2: what to emit after a rejection

If we simply drew again from p after a rejection, tokens the draft already proposes often would be counted twice. The fix is the **residual** max(0, p - q), renormalised: exactly the probability mass the draft under-covers. Now add up the two ways a token x can come out. Either it was drafted and kept, with probability q(x) × min(1, p(x)/q(x)) = min(p(x), q(x)). Or something was rejected (probability 1 - alpha) and the residual produced x. The two terms sum to p(x). Your `output_law` computes that sum, and a hidden test checks it equals p on dozens of random pairs, including ones with zeros. A second test does the same thing by integrating your `verify_token` over a grid of random numbers, so the identity has to hold for the code you actually wrote, not just the formula.

## Step 3: a whole round

With gamma drafted tokens, the target runs once over the prefix plus all gamma guesses and returns gamma + 1 distributions, one per position. Verify left to right. At the first rejection, emit the residual sample and **stop**: every later guess was drafted for a prefix that no longer exists. If all gamma survive, the last target row is still unused, so draw one **bonus** token from it for free. Each round therefore emits between 1 and gamma + 1 tokens and always costs exactly one target pass. A hidden test runs your full decoder thousands of times on a small context-dependent target and checks that the sequences it produces have the same distribution as sampling the target directly.

## Step 4: is it worth it?

If each guess is kept independently with probability alpha, a round emits 1 + alpha + alpha^2 + ... + alpha^gamma tokens on average: the k-th guess counts only when all earlier ones were kept, and the target always adds one token of its own. The independence is a simplification, since real acceptance depends on how predictable each position is, but it gives the right shape. A hidden test measures your decoder's tokens per pass and compares it with the formula. Drafting is not free. If one draft step costs c target passes, the speed-up is the expected tokens divided by gamma × c + 1. Longer drafts give diminishing returns because alpha^k shrinks, while the drafting cost grows linearly. So there is a best gamma, and with a poor draft (low alpha) or a costly one (high c), speculation makes decoding **slower**.

## Step 5: greedy decoding is a special case

At temperature 0 both distributions are one-hot. The rule then keeps the draft exactly when it matches the target's argmax, and otherwise emits the target's argmax (the residual is the target's one-hot). Your general code handles this with no special branch, and a test checks it.

## What this Lab does and does not show

The Lab works on explicit probability vectors over a tiny vocabulary, with toy models given as functions. Real systems batch the verification pass, reuse the KV cache across rounds, and roll back cache entries for rejected tokens. Variants replace the separate draft model with extra prediction heads on the target or with a draft tree verified in one pass. Every one of them still needs an acceptance rule, and that rule decides whether the output is lossless. The T5 solver (`lib/solvers/serving.ts`) implements the same rule and formulas, and a test checks that this Lab agrees with it. There are no differentiable operations here (sampling is discrete), so there are no gradient checks; the correctness checks are distributional instead.

Further reading: Leviathan, Kalman and Matias, "Fast Inference from Transformers via Speculative Decoding" (2023); Chen et al., "Accelerating Large Language Model Decoding with Speculative Sampling" (2023); Cai et al., "Medusa" (2024); Li et al., "EAGLE" (2024).
