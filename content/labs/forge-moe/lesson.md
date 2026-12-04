# Forge 18: mixture of experts

The feed-forward block holds most of a transformer's parameters, and every token pays for all of them. A mixture-of-experts (MoE) layer replaces that one block with several smaller ones, the experts, plus a tiny router that sends each token to only a few of them. The model can then hold many more parameters than any single token uses. Total parameters set what the model can store; active parameters set what each token costs. That split is the whole point, and it is what the T3 cost solver means by "total vs active".

## The router and the gates

The router is one matrix: logits = x @ Wr, one logit per expert, then a softmax. Each token keeps its k most likely experts (top-k; k = 1 or 2 is typical), and its output is the gate-weighted sum of those experts' outputs. There are two common gate conventions, and you implement both:

Raw probabilities (top-1 Switch style): the gate is the router probability itself. A token routed with probability 0.4 gets 0.4 of its expert's output, which is how the router learns: the gate is a differentiable path from the loss back to the router.

Renormalised gates (common for top-2): divide the chosen probabilities by their sum, so the gates add up to 1. This equals a softmax over just the k chosen logits. With k = 1 it makes every gate exactly 1, so the expert outputs carry no gradient to the router at all. One of the hidden tests proves this. The router then learns only from the balance loss, which is why top-1 designs keep the raw probability.

The choice of experts is a discrete step (argsort). It has no gradient, and it does not need one: for a small nudge to the weights the same experts stay chosen. That is why the finite-difference checks in this Lab work, and why they check the gradient of the layer with the routing held fixed.

## Capacity: a fixed budget per expert

Accelerators want fixed shapes, so each expert gets a fixed number of slots: capacity = ceil(capacity_factor x tokens x k / experts). A capacity factor of 1.0 is exactly enough if routing is perfectly even; 1.25 leaves headroom. Assignments beyond an expert's capacity are dropped. The token is not lost, because the residual connection around the block carries it on unchanged, but it skips this layer's computation.

The order in which slots are filled is part of the design. Here they are filled choice-major: every token's first choice, then every token's second choice. A first choice should never lose its slot to somebody's backup.

## Load balancing

Left alone, a router collapses. A few experts get slightly better early, get sent more tokens, get better still, and the rest starve. The Switch-style auxiliary loss pushes back: n_experts x sum_i f_i x P_i, where f_i is the share of routing choices that went to expert i and P_i is its mean router probability. It is 1 for perfectly even routing and n_experts for total collapse. f is a count and has no gradient, so the loss acts through P: it lowers the probability of experts that are already busy. Count f before the capacity drop. Counting only the survivors hides the imbalance you are trying to fix.

## What this Lab does and does not show

You build one layer and check it exactly: against loop oracles, and with finite differences on every parameter. It does not train a large MoE. Real systems add expert parallelism (experts on different devices, with an all-to-all exchange of tokens), router noise or z-losses for stability, and newer balancing schemes that avoid an auxiliary loss. Total vs active parameters, capacity and dropped tokens are computed by the T3 solver (`lib/solvers/pretrain.ts`), and a test checks that your Lab agrees with it.

Further reading: Shazeer et al., "Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer" (2017); Lepikhin et al., "GShard" (2020); Fedus, Zoph and Shazeer, "Switch Transformers" (2021); Jiang et al., "Mixtral of Experts" (2024).
