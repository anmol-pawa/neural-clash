# Forge 20: LoRA

Fine-tuning every weight of a large model is expensive in a way that has little to do with the maths. Each trainable parameter needs its gradient and two Adam moments next to it, and every task you tune for leaves you with a full copy of the model to store and serve. Low-rank adaptation (LoRA) keeps the pre-trained weight W frozen and learns a small correction next to it:

y = x W^T + scale * (x A^T) B^T, where A is (r, d_in), B is (d_out, r) and the rank r is tiny (4 to 64 is common).

The update to the layer is delta = scale * B A. It has the shape of W, but its rank is at most r, and it costs only r (d_in + d_out) parameters. For a 4096 x 4096 projection at r = 8 that is 65,536 trainable numbers instead of about 16.8 million, under 0.4% of the layer. The T4 memory solver (`lib/solvers/tuning.ts`) turns this into gigabytes for a whole model.

## Why B starts at zero

A starts random and B starts at zero, so at step 0 the product B A is zero and the adapted model is exactly the pre-trained model. Training begins from the model you trust, not from a randomly perturbed copy of it. If you set both to zero, nothing ever learns: dB depends on A and dA depends on B, so both gradients would be zero forever. One zero is a neutral start; two zeros are a dead adapter. The first gradient step therefore moves only B, which a hidden test checks.

## The scale: alpha and rank

The update is multiplied by scale = alpha / r. The point is to let you change r without retuning the learning rate: alpha stays fixed while you try different ranks. Rank-stabilised LoRA (rsLoRA) argues that dividing by r shrinks the update too much at large ranks and uses alpha / sqrt(r) instead. You implement both.

## Backward with a frozen base

Call h = x A^T. The chain rule gives dB = scale * gy^T h and dA = scale * (gy B)^T x. The input still needs its full gradient, gy W + scale * (gy B) A, because earlier layers are training too. W gets no gradient and no optimiser state, and that is where the memory goes away. Every gradient in this Lab is checked with finite differences.

## Merging: zero extra latency

For serving, fold the update in: W' = W + scale * B A. The merged layer is an ordinary linear layer again, with no extra matmul, and it can be unmerged exactly to swap in another task's adapter. The tests check that merging changes no output and no gradient, that merging twice is harmless, and that you never train a merged layer: its W would keep an update that no longer matches A and B.

## What rank buys you

A rank-r adapter can only express rank-r changes. The best possible fit to a target change D is its best rank-r approximation, and by the Eckart-Young theorem its squared error is the sum of D's squared singular values beyond the r-th. The last two hidden tests train your layer by gradient descent. A rank-2 adapter learns a rank-2 change exactly. On a full-rank change it stops at the Eckart-Young bound for every r, and never goes below it. LoRA works well in practice because fine-tuning updates often seem to need far less rank than the full matrix, but that is an empirical finding about real tasks, not a guarantee: when a task needs a big change, a small r underfits.

## What this Lab does and does not show

You build one adapted layer and check it exactly. Real setups put adapters on several projections in every block (often the attention projections, sometimes the MLP too), use a dropout on the adapter input, and with QLoRA keep the frozen base in 4-bit NF4 while A and B train in higher precision. The memory numbers for those variants come from the T4 solver; a test checks that this Lab's forward, backward, merge and parameter count agree with it.

Further reading: Hu et al., "LoRA: Low-Rank Adaptation of Large Language Models" (2021); Dettmers et al., "QLoRA: Efficient Finetuning of Quantized LLMs" (2023); Kalajdzievski, "A Rank Stabilization Scaling Factor for Fine-Tuning with LoRA" (2023); Eckart and Young, "The approximation of one matrix by another of lower rank" (1936).
