/** Decks a guardian can fight with (ids of `content/decks/*.json`). */
export type GuardianDeckId = "python-port" | "linalg" | "calculus" | "probability" | "classic" | "metrics" | "nn" | "cnn" | "seq" | "drift" | "attention" | "tokens" | "pretrain" | "tuning" | "serving" | "prompting" | "retrieval";

/** Static description of a guardian: which deck, Lab and art its three trials use. Pure data so the UI and tests share it. */
export interface GuardianDef {
  id: string;
  /** Route segment under /guardian ("" for the first guardian). */
  slug: string;
  name: string;
  badge: string;
  region: string;
  spriteId: string;
  labId: string;
  /** Battle backdrop theme. */
  theme: "grid" | "vale" | "gorge" | "peaks" | "grove" | "market" | "nest" | "caverns" | "rapids" | "atoll" | "tundra" | "peaks-pretrain" | "terraces" | "interchange" | "plaza" | "reef";
  /** Deck the Read trial draws from (resolved by `lib/guardian/decks.ts`). */
  deckId: GuardianDeckId;
  deckLabel: string;
  trials: { read: string; write: string; generalise: string };
  lessonsHref: string;
}

export const PYTHON_GUARDIAN: GuardianDef = {
  id: "guardian:python-port",
  slug: "",
  name: "Warden Indent",
  badge: "Indent Badge",
  region: "the Python Port",
  spriteId: "warden-indent",
  labId: "py-moving-average",
  theme: "grid",
  deckId: "python-port",
  deckLabel: "Python",
  trials: { read: "you can read Python", write: "implement the function", generalise: "build something that generalises" },
  lessonsHref: "/learn",
};

export const VALE_GUARDIAN: GuardianDef = {
  id: "guardian:vector-vale",
  slug: "vale",
  name: "Warden Basis",
  badge: "Basis Badge",
  region: "Vector Vale",
  spriteId: "warden-basis",
  labId: "pca-svd",
  theme: "vale",
  deckId: "linalg",
  deckLabel: "linear algebra",
  trials: { read: "you can read the geometry of a matrix", write: "implement PCA with an SVD", generalise: "build something that generalises" },
  lessonsHref: "/learn",
};

export const GORGE_GUARDIAN: GuardianDef = {
  id: "guardian:gradient-gorge",
  slug: "gorge",
  name: "Warden Chain",
  badge: "Chain Badge",
  region: "Gradient Gorge",
  spriteId: "warden-chain",
  labId: "forge-value",
  theme: "gorge",
  deckId: "calculus",
  deckLabel: "calculus and optimisation",
  trials: { read: "you can read a gradient step", write: "build reverse-mode autodiff", generalise: "build something that generalises" },
  lessonsHref: "/learn",
};

export const PEAKS_GUARDIAN: GuardianDef = {
  id: "guardian:probability-peaks",
  slug: "peaks",
  name: "Warden Bell",
  badge: "Bell Badge",
  region: "Probability Peaks",
  spriteId: "warden-bell",
  labId: "prob-mle",
  theme: "peaks",
  deckId: "probability",
  deckLabel: "probability and statistics",
  trials: { read: "you can reason about uncertainty", write: "implement Gaussian MLE and a bootstrap", generalise: "build something that generalises" },
  lessonsHref: "/learn",
};

export const GROVE_GUARDIAN: GuardianDef = {
  id: "guardian:classic-grove",
  slug: "grove",
  name: "Warden Split",
  badge: "Split Badge",
  region: "Classic Grove",
  spriteId: "warden-split",
  labId: "classic-cluster",
  theme: "grove",
  deckId: "classic",
  deckLabel: "classical machine learning",
  trials: { read: "you can choose and diagnose a classical model", write: "implement k-NN, k-means and a Gini split", generalise: "build something that generalises" },
  lessonsHref: "/learn",
};

export const LEAKAGE_BOSS: GuardianDef = {
  id: "guardian:leakage",
  slug: "leakage",
  name: "Leakage",
  badge: "Clean Split Badge",
  region: "the Metric Market",
  spriteId: "leakage",
  labId: "metrics-rank",
  theme: "market",
  deckId: "metrics",
  deckLabel: "evaluation and metrics",
  trials: { read: "you can spot where the test set leaked", write: "implement ranking metrics and calibration error", generalise: "score honestly on data the model never saw" },
  lessonsHref: "/learn",
};

export const SWARM_BOSS: GuardianDef = {
  id: "guardian:imbalance-swarm",
  slug: "swarm",
  name: "Imbalance Swarm",
  badge: "Minority Badge",
  region: "the Metric Market",
  spriteId: "imbalance-swarm",
  labId: "metrics-classify",
  theme: "market",
  deckId: "metrics",
  deckLabel: "evaluation and metrics",
  trials: { read: "you can see past a 99% accuracy banner", write: "implement precision, recall, AUC and a cost-based threshold", generalise: "catch the rare class on data the model never saw" },
  lessonsHref: "/learn",
};

export const NEST_GUARDIAN: GuardianDef = {
  id: "guardian:neuron-nest",
  slug: "nest",
  name: "Dimwarden",
  badge: "Live Gradient Badge",
  region: "the Neuron Nest",
  spriteId: "dimwarden",
  labId: "forge-mlp",
  theme: "nest",
  deckId: "nn",
  deckLabel: "neural networks",
  trials: { read: "you can diagnose a network that will not train", write: "build an MLP whose gradients check out", generalise: "keep the gradient alive through every layer" },
  lessonsHref: "/learn",
};

export const CAVERNS_GUARDIAN: GuardianDef = {
  id: "guardian:conv-caverns",
  slug: "caverns",
  name: "Scanwarden",
  badge: "Shared Kernel Badge",
  region: "the Conv Caverns",
  spriteId: "scanwarden",
  labId: "forge-conv",
  theme: "caverns",
  deckId: "cnn",
  deckLabel: "convolutional networks",
  trials: { read: "you can read a conv stack's shapes, receptive field and cost", write: "build Conv2D and MaxPool2D whose gradients check out", generalise: "reuse one kernel at every position" },
  lessonsHref: "/learn",
};

export const RAPIDS_GUARDIAN: GuardianDef = {
  id: "guardian:recurrent-rapids",
  slug: "rapids",
  name: "Loopwyrm",
  badge: "Unrolled Badge",
  region: "the Recurrent Rapids",
  spriteId: "loopwyrm",
  labId: "forge-rnn",
  theme: "rapids",
  deckId: "seq",
  deckLabel: "sequence models",
  trials: { read: "you can trace an RNN, its gates and its gradient through time", write: "build an RNN with BPTT and a GRU cell whose gradients check out", generalise: "carry the state across a long sequence without losing it" },
  lessonsHref: "/learn",
};

export const DRIFT_BOSS: GuardianDef = {
  id: "guardian:drift",
  slug: "drift",
  name: "Drift",
  badge: "Steady Course Badge",
  region: "the Recurrent Rapids",
  spriteId: "drift",
  labId: "forge-rnn",
  theme: "rapids",
  deckId: "drift",
  deckLabel: "drift monitoring",
  trials: { read: "you can tell a vanishing gradient from a drifting input", write: "build the recurrent core whose gradients check out", generalise: "stay on course when the data slides away from what you trained on" },
  lessonsHref: "/learn",
};

export const ATOLL_GUARDIAN: GuardianDef = {
  id: "guardian:attention-atoll",
  slug: "atoll",
  name: "Heedray",
  badge: "Softmax Badge",
  region: "the Attention Atoll",
  spriteId: "heedray",
  labId: "forge-attention",
  theme: "atoll",
  deckId: "attention",
  deckLabel: "attention and transformers",
  trials: { read: "you can read an attention map and a mask", write: "build masked multi-head attention that passes gradient checks", generalise: "keep the maths right when the sequence, heads or mask change" },
  lessonsHref: "/learn",
};

export const TUNDRA_GUARDIAN: GuardianDef = {
  id: "guardian:token-tundra",
  slug: "tundra",
  name: "Mergodon",
  badge: "Merge Badge",
  region: "the Token Tundra",
  spriteId: "mergodon",
  labId: "forge-bpe",
  theme: "tundra",
  deckId: "tokens",
  deckLabel: "tokens and language modelling",
  trials: { read: "you can count tokens, trace a BPE merge and read a decoding knob", write: "train BPE merges that encode and decode losslessly", generalise: "keep the tokenizer right on text it has never seen" },
  lessonsHref: "/learn",
};

export const PRETRAIN_GUARDIAN: GuardianDef = {
  id: "guardian:pretrain-peaks",
  slug: "pretrain",
  name: "Routhorn",
  badge: "Router Badge",
  region: "Pretrain Peaks",
  spriteId: "routhorn",
  labId: "forge-moe",
  theme: "peaks-pretrain",
  deckId: "pretrain",
  deckLabel: "pre-training at scale",
  trials: { read: "you can budget FLOPs, memory and tokens, and read a scaling law", write: "build a mixture-of-experts layer whose router, capacity drops and balance loss pass gradient checks", generalise: "keep the routing right when experts, k or capacity change" },
  lessonsHref: "/learn",
};

export const TERRACES_GUARDIAN: GuardianDef = {
  id: "guardian:tuning-terraces",
  slug: "terraces",
  name: "Graftox",
  badge: "Graft Badge",
  region: "Tuning Terraces",
  spriteId: "graftox",
  labId: "forge-lora",
  theme: "terraces",
  deckId: "tuning",
  deckLabel: "fine-tuning and alignment",
  trials: { read: "you can size LoRA and QLoRA, read a preference loss, and choose between prompting, RAG and fine-tuning", write: "build a LoRA layer whose frozen base stays frozen and whose adapter gradients and merge pass the checks", generalise: "keep the adapter right when rank, alpha or the base shape change" },
  lessonsHref: "/learn",
};

export const INTERCHANGE_GUARDIAN: GuardianDef = {
  id: "guardian:inference-interchange",
  slug: "interchange",
  name: "Cachelon",
  badge: "Locker Badge",
  region: "Inference Interchange",
  spriteId: "cachelon",
  labId: "forge-kv-cache",
  theme: "interchange",
  deckId: "serving",
  deckLabel: "inference and serving",
  trials: { read: "you can size a KV cache, tell a compute-bound prefill from a memory-bound decode, and weigh batching, quantisation and speculative decoding", write: "build a KV cache whose incremental decode matches full recompute, token for token", generalise: "keep the cache right when the prompt length, head count or decode steps change" },
  lessonsHref: "/learn",
};

export const PLAZA_GUARDIAN: GuardianDef = {
  id: "guardian:prompt-plaza",
  slug: "plaza",
  name: "Mandibrace",
  badge: "Strict Parse Badge",
  region: "Prompt Plaza",
  spriteId: "mandibrace",
  labId: "forge-structured-output",
  theme: "plaza",
  deckId: "prompting",
  deckLabel: "prompt engineering",
  trials: { read: "you can keep untrusted text in its slot, budget tokens and retries, and ship a prompt revision on evidence", write: "build a schema validator and a capped validate-repair-retry loop", generalise: "train a model that holds up on data it has not seen" },
  lessonsHref: "/learn",
};

export const REEF_GUARDIAN: GuardianDef = {
  id: "guardian:retrieval-reef",
  slug: "reef",
  name: "Rankraken",
  badge: "Cited Evidence Badge",
  region: "Retrieval Reef",
  spriteId: "rankraken",
  labId: "forge-hybrid",
  theme: "reef",
  deckId: "retrieval",
  deckLabel: "retrieval for RAG",
  trials: { read: "you can keep a fact whole in its chunk, read a ranking metric, and tell a missed retrieval from a wrong answer", write: "build hybrid search: embeddings, a filter before the top-k cut, and rank fusion", generalise: "train a model that holds up on data it has not seen" },
  lessonsHref: "/learn",
};

export const GUARDIANS: readonly GuardianDef[] = [PYTHON_GUARDIAN, VALE_GUARDIAN, GORGE_GUARDIAN, PEAKS_GUARDIAN, GROVE_GUARDIAN, LEAKAGE_BOSS, SWARM_BOSS, NEST_GUARDIAN, CAVERNS_GUARDIAN, RAPIDS_GUARDIAN, DRIFT_BOSS, ATOLL_GUARDIAN, TUNDRA_GUARDIAN, PRETRAIN_GUARDIAN, TERRACES_GUARDIAN, INTERCHANGE_GUARDIAN, PLAZA_GUARDIAN, REEF_GUARDIAN];

export const guardianHref = (g: GuardianDef) => (g.slug ? `/guardian/${g.slug}` : "/guardian");

