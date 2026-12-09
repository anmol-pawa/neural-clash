# Forge 21: Preference tuning

Supervised fine-tuning teaches a model to copy good answers. Preference tuning teaches it to rank answers: for one prompt, people (or a judge) compare two responses and say which one is better. That is often easier to collect than a perfect demonstration, and it captures qualities that are hard to write down, such as tone, helpfulness and when to refuse. This Lab builds the two losses that sit at the centre of it, the reward-model loss behind RLHF and Direct Preference Optimisation (DPO), plus the numerically careful pieces they stand on.

## Step 0: two stable building blocks

Every loss here is -log sigma(something). Written naively as log(1 / (1 + e^-x)), it overflows when x is very negative, and when x is large and positive it rounds to exactly 0 and loses the small value you need. The stable form is log sigma(x) = min(x, 0) - log1p(e^-|x|). The exponent is never positive, and log1p keeps the precision. The tests run with numpy overflow errors switched on, so a formula that only looks right fails.

## Step 1: how likely is a response?

A language model scores a whole response by the sum of the log-probabilities of its tokens, each conditioned on everything before it. Only the response counts: the prompt is the same for both answers in a pair, so its tokens are masked out. It is a sum, not a mean. Averaging changes the objective and the length bias, and some later methods do it on purpose, but then it is a different loss. The gradient of one token's log-probability with respect to its row of logits is onehot(token) - softmax(row). That is the same shape you met in cross-entropy, with the sign flipped.

## Step 2: the Bradley-Terry reward model

Classic RLHF first trains a reward model r(prompt, response). The Bradley-Terry model says the chance that the chosen answer beats the rejected one is sigma(r_c - r_r). Maximising the likelihood of the labels gives the loss -log sigma(r_c - r_r). Its gradient is -sigma(r_r - r_c) on the chosen score: the push is strongest on pairs the model currently ranks the wrong way and fades on pairs it already gets right. Only differences matter, so adding a constant to every reward changes nothing. Your reward model is trained by gradient descent in a hidden test and must recover the direction of a hidden reward.

## Step 3: DPO, without a separate reward model

RLHF then maximises reward with a KL penalty that keeps the policy close to a reference model, usually the SFT model. For that objective the best policy has a closed form: pi*(y) is proportional to pi_ref(y) exp(r(y) / beta). DPO turns this around. Any policy defines an implicit reward beta log(pi(y) / pi_ref(y)) (up to a per-prompt constant that cancels in a pair), so you can put that into the Bradley-Terry loss and train the policy directly:

loss = -log sigma(beta [(log pi(y_c) - log pi_ref(y_c)) - (log pi(y_r) - log pi_ref(y_r))]).

There is no reward model, no sampling and no PPO loop. You need two forward passes per response (policy and frozen reference) and one loss. Beta sets how far the policy may move: a small beta lets the margin grow cheaply, so the policy drifts further from the reference. The reference is not optional. Without it, the loss rewards simply pushing the rejected answer's probability down as far as it will go. With it, the policy is judged by how much it has changed. At step 0 the policy equals the reference, so every margin is 0, the loss is log 2 and accuracy is 0: a tie is not a win.

The last hidden test checks the derivation itself. With preferences drawn from a known reward over four responses, gradient descent on your DPO loss lands on pi_ref exp(r / beta) / Z, the KL-optimal policy, to four digits.

## What this Lab does and does not show

Implicit-reward accuracy on held-out pairs is a useful training signal, but it is not quality: a policy can widen margins by making both answers less likely, and offline preference data says nothing about responses the policy invents later. Real pipelines check generations with evals as well (Act III). The T4 solver (`lib/solvers/tuning.ts`) has the same losses for single pairs, plus the KL-shaped RLHF reward and PPO's clipped objective; a test checks that this Lab agrees with it.

Further reading: Bradley and Terry, "Rank analysis of incomplete block designs" (1952); Christiano et al., "Deep reinforcement learning from human preferences" (2017); Ouyang et al., "Training language models to follow instructions with human feedback" (2022); Rafailov et al., "Direct Preference Optimization: Your Language Model is Secretly a Reward Model" (2023).
