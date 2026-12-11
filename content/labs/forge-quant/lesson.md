# Forge 22: Weight quantisation

A model's weights are usually trained in 16- or 32-bit floats. At inference time most of the cost of generating a token is reading those weights from memory (you met this as "decode is memory-bound" in the serving solvers). Store each weight in 8 or 4 bits instead and there are two to four times fewer bytes to move, so a model fits on a smaller GPU and each decode step gets faster. The price is a rounding error in every weight. This Lab builds the standard ways of paying that price and measures what it costs.

## Step 1: absmax, the symmetric scheme

Pick a scale so the largest magnitude in a block maps to the largest code: scale = max|x| / qmax, with qmax = 2^(b-1) - 1 (127 for int8, 7 for int4). Then q = round(x / scale), and you get the value back as q × scale. The range is symmetric, so the code -128 (or -8) is left unused. Every value lands within half a step of where it started, and a hidden test checks that bound. Rounding matters. Truncating moves everything toward zero. Rounding halves upward adds a small bias that does not average out over millions of weights. numpy's np.round sends halves to the even integer, and the tests expect exactly that.

## Step 2: affine, when the values are lopsided

Absmax wastes half its codes on a block that is all positive (activations after a ReLU, for example). The affine scheme maps the block's actual range [lo, hi] onto the unsigned codes 0 to 2^b - 1 and stores an integer zero point z, so that x is approximately (q - z) × scale. Widen the range to include 0 first. Then 0.0 is represented exactly, which matters because padding and ReLU zeros must stay zero. The zero point is an integer code. It is not a float offset. Clip the codes as well, because rounding the zero point and the value separately can push the top code one past the end.

## Step 3: granularity, or who shares a scale

One scale for the whole tensor is the cheapest to store, but one large weight sets the step for everyone. A hidden test plants a single weight 80 standard deviations out, and with one scale per tensor the other rows lose most of their precision. One scale per output channel (per row) confines the damage to that row. One scale per group of g columns within a row confines it further, which is why 4-bit formats are usually group-wise. Every scale has to be stored too: with 16-bit scales, groups of 128 cost 4 + 16/128 = 4.125 bits per weight, and groups of 32 cost 4.5. That metadata is the "effective bits" you compute.

## Step 4: measure the damage where it counts

The error in a weight matters only through the outputs it changes, so the Lab measures the relative error of the layer's output, ||XW^T - XW_hat^T|| / ||XW^T||, on real inputs. Going from int8 to int4 makes the step about 127/7, or roughly 18 times, larger, and the measured error grows by about the same factor. Your quantised linear layer runs on W_hat, so its backward pass must use W_hat too. That is what the finite-difference check verifies. The rounding itself has zero gradient almost everywhere. Training through it (quantisation-aware training) needs a trick such as the straight-through estimator, which is beyond this Lab.

## Step 5: two weights per byte

numpy has no 4-bit type, so int4 weights are packed two per byte: the first in the low nibble and the second in the high one, each as a 4-bit two's complement. Unpacking has to sign-extend, or -1 comes back as 15. Real kernels pick their own layout, and a kernel that reads a different one silently computes garbage. That is why the layout is part of the specification.

## What this Lab does and does not show

This is round-to-nearest weight-only quantisation with plain scales. Production methods add more. Some calibrate on sample data and correct the remaining columns as they go (GPTQ). Some rescale salient channels using activation statistics (AWQ). Some keep outlier features in 16 bits (LLM.int8()). Some use non-uniform 4-bit codes matched to a normal distribution (NF4, which you met in the QLoRA memory maths). Activation and KV-cache quantisation are separate problems. The T5 solver (`lib/solvers/serving.ts`) implements the same schemes, and a test checks that this Lab agrees with it.

Further reading: Jacob et al., "Quantization and Training of Neural Networks for Efficient Integer-Arithmetic-Only Inference" (2018); Dettmers et al., "LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale" (2022); Frantar et al., "GPTQ" (2023); Lin et al., "AWQ" (2024); Dettmers et al., "QLoRA" (2023).
