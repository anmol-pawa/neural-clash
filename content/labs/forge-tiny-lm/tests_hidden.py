import numpy as np
from nc_test import assert_close, grad_check, numeric_grad

# The first 60 tales of the Lore Corpus training split and the first 12 of the validation split
# (content/datasets/lore.json). A TS test checks both are exact prefixes of their splits.
LORE_TRAIN = (
    "rill the herder lived in gradient gorge. one day at dawn, rill found a curious scroll near the rope "
    "bridge. rill guarded the scroll all the way to token tundra. the ember fox carried rill past the ice"
    " cairn. and so the scroll stayed in gradient gorge.\nsable the herder lived in vector vale. one day i"
    "n the snow, sable found a small scroll near the twin wells. an ember fox came to look at the scroll."
    " at last sable gave the scroll to the ember fox.\nodo the keeper lived in attention atoll. one day af"
    "ter the rain, odo found a curious map near the palm grove. odo counted five maps in the ferry post. "
    "and so the map stayed in attention atoll.\nrill the scribe lived in conv caverns. one day in the snow"
    ", rill found a gentle bell near the echo shaft. the glimmer moth carried rill past the low spring. a"
    "nd so the bell stayed in conv caverns.\nivo the herder lived in attention atoll. one day before the s"
    "torm, ivo found a sleepy rune near the tide pools. a cinder owl came to look at the rune. ivo counte"
    "d three runes in the crystal wall. at last ivo gave the rune to the cinder owl.\npell the herder live"
    "d in gradient gorge. one day at dawn, pell found a quiet bell near the rope bridge. pell counted two"
    " bells in the twin wells. pell smiled, and the ice otter slept by the bell.\njuno the climber lived i"
    "n recurrent rapids. one day after the rain, juno found a curious scroll near the mill wheel. juno sh"
    "owed the scroll to an ember fox. the ember fox mended juno past the ice cairn. juno traded the scrol"
    "l all the way to token tundra. at last juno gave the scroll to the ember fox.\nwend the scribe lived "
    "in token tundra. one day at dusk, wend found an odd oar near the frozen lake. wend counted three oar"
    "s in the ferry post. wend followed the oar all the way to recurrent rapids. at last wend gave the oa"
    "r to the ice otter.\nbrin the herder lived in vector vale. one day after the rain, brin found a curio"
    "us pearl near the twin wells. the reed snake traded brin past the frozen lake. and so the pearl stay"
    "ed in vector vale.\ntamsin the climber lived in token tundra. one day under the moon, tamsin found a "
    "quiet lantern near the split boulder. tamsin counted three lanterns in the twin wells. and so the la"
    "ntern stayed in token tundra.\nivo the ferrier lived in recurrent rapids. one day after the rain, ivo"
    " found an icy map near the eddy pool. the ice otter polished ivo past the twin wells. ivo counted fi"
    "ve maps in the long meadow. at last ivo gave the map to the ice otter.\nkestrel the tinker lived in r"
    "ecurrent rapids. one day after the rain, kestrel found a brave rune near the eddy pool. kestrel foll"
    "owed the rune all the way to vector vale. kestrel counted two runes in the long meadow. kestrel carr"
    "ied the rune all the way to vector vale. and so the rune stayed in recurrent rapids.\nbrin the diver "
    "lived in recurrent rapids. one day under the moon, brin found an odd lantern near the eddy pool. bri"
    "n showed the lantern to an ice otter. brin smiled, and the ice otter slept by the lantern.\njuno the "
    "diver lived in token tundra. one day before the storm, juno found an odd lantern near the frozen lak"
    "e. juno showed the lantern to a frost hare. and so the lantern stayed in token tundra.\nivo the weave"
    "r lived in attention atoll. one day at dawn, ivo found an icy acorn near the palm grove. the tide cr"
    "ab polished ivo past the echo shaft. a tide crab came to look at the acorn. ivo smiled, and the tide"
    " crab slept by the acorn.\nrill the keeper lived in attention atoll. one day at dawn, rill found an o"
    "ld compass near the pearl pedestal. rill mended the compass all the way to recurrent rapids. a reed "
    "snake came to look at the compass. rill showed the compass to a reed snake. rill smiled, and the ree"
    "d snake slept by the compass.\nodo the weaver lived in vector vale. one day in the snow, odo found an"
    " icy oar near the old arrow stone. odo counted four oars in the rope bridge. odo counted six oars in"
    " the rope bridge. at last odo gave the oar to the glimmer moth.\nivo the weaver lived in conv caverns"
    ". one day at dawn, ivo found a brave pearl near the lantern niche. ivo counted five pearls in the st"
    "eep ledge. the reed snake traded ivo past the rope bridge. the reed snake followed ivo past the low "
    "spring. ivo smiled, and the reed snake slept by the pearl.\nrill the keeper lived in vector vale. one"
    " day in the snow, rill found a small map near the twin wells. rill mended the map all the way to rec"
    "urrent rapids. the cinder owl mended rill past the eddy pool. rill showed the map to a cinder owl. a"
    "nd so the map stayed in vector vale.\nbrin the herder lived in token tundra. one day after the rain, "
    "brin found an old bell near the ice cairn. the ember fox polished brin past the palm grove. brin sho"
    "wed the bell to an ember fox. brin counted six bells in the pearl pedestal. and so the bell stayed i"
    "n token tundra.\nkestrel the ferrier lived in conv caverns. one day after the rain, kestrel found a s"
    "mall bell near the lantern niche. a moss toad came to look at the bell. kestrel counted six bells in"
    " the old arrow stone. kestrel showed the bell to a moss toad. kestrel smiled, and the moss toad slep"
    "t by the bell.\nbrin the scribe lived in recurrent rapids. one day under the moon, brin found a gentl"
    "e rune near the mill wheel. brin showed the rune to a frost hare. brin smiled, and the frost hare sl"
    "ept by the rune.\nodo the climber lived in vector vale. one day in the snow, odo found a gentle compa"
    "ss near the long meadow. odo showed the compass to a glimmer moth. odo counted six compasses in the "
    "tide pools. and so the compass stayed in vector vale.\nwend the climber lived in attention atoll. one"
    " day after the rain, wend found a quiet lantern near the tide pools. wend showed the lantern to a gl"
    "immer moth. a glimmer moth came to look at the lantern. at last wend gave the lantern to the glimmer"
    " moth.\njuno the diver lived in vector vale. one day after the rain, juno found an icy rune near the "
    "old arrow stone. juno traded the rune all the way to gradient gorge. juno smiled, and the ember fox "
    "slept by the rune.\nmira the tinker lived in token tundra. one day under the moon, mira found an odd "
    "scroll near the ice cairn. mira showed the scroll to a moss toad. at last mira gave the scroll to th"
    "e moss toad.\ntamsin the climber lived in token tundra. one day in the snow, tamsin found a sleepy pe"
    "arl near the frozen lake. tamsin guarded the pearl all the way to recurrent rapids. tamsin traded th"
    "e pearl all the way to recurrent rapids. the ice otter followed tamsin past the mill wheel. and so t"
    "he pearl stayed in token tundra.\nmira the ferrier lived in conv caverns. one day in the snow, mira f"
    "ound an odd scroll near the echo shaft. mira counted two scrolls in the twin wells. the moss toad me"
    "nded mira past the twin wells. mira followed the scroll all the way to vector vale. and so the scrol"
    "l stayed in conv caverns.\nlark the herder lived in vector vale. one day under the moon, lark found a"
    " brave map near the long meadow. a tide crab came to look at the map. at last lark gave the map to t"
    "he tide crab.\nodo the scribe lived in vector vale. one day at dusk, odo found a sleepy lantern near "
    "the old arrow stone. odo mended the lantern all the way to token tundra. odo smiled, and the tide cr"
    "ab slept by the lantern.\npell the herder lived in token tundra. one day in the snow, pell found an o"
    "ld bell near the frozen lake. pell showed the bell to a reed snake. pell showed the bell to a reed s"
    "nake. pell showed the bell to a reed snake. and so the bell stayed in token tundra.\nmira the herder "
    "lived in recurrent rapids. one day at dusk, mira found an old scroll near the eddy pool. mira mended"
    " the scroll all the way to vector vale. and so the scroll stayed in recurrent rapids.\nbrin the herde"
    "r lived in attention atoll. one day before the storm, brin found a brave lantern near the tide pools"
    ". a cinder owl came to look at the lantern. the cinder owl guarded brin past the ice cairn. brin smi"
    "led, and the cinder owl slept by the lantern.\npell the herder lived in vector vale. one day at dusk,"
    " pell found a quiet compass near the old arrow stone. pell counted three compasses in the frozen lak"
    "e. pell followed the compass all the way to token tundra. pell showed the compass to a reed snake. p"
    "ell smiled, and the reed snake slept by the compass.\nbrin the keeper lived in attention atoll. one d"
    "ay in the snow, brin found an odd kettle near the tide pools. an ember fox came to look at the kettl"
    "e. brin showed the kettle to an ember fox. the ember fox mended brin past the frozen lake. at last b"
    "rin gave the kettle to the ember fox.\ntamsin the scribe lived in token tundra. one day under the moo"
    "n, tamsin found an odd pearl near the frozen lake. a frost hare came to look at the pearl. tamsin co"
    "unted three pearls in the steep ledge. tamsin counted six pearls in the rope bridge. and so the pear"
    "l stayed in token tundra.\nkestrel the climber lived in gradient gorge. one day at dawn, kestrel foun"
    "d a small rune near the steep ledge. kestrel showed the rune to a tide crab. a tide crab came to loo"
    "k at the rune. at last kestrel gave the rune to the tide crab.\nbrin the climber lived in token tundr"
    "a. one day under the moon, brin found a brave lantern near the frozen lake. brin showed the lantern "
    "to an ice otter. an ice otter came to look at the lantern. the ice otter followed brin past the tide"
    " pools. brin smiled, and the ice otter slept by the lantern.\nwend the ferrier lived in attention ato"
    "ll. one day under the moon, wend found an old map near the tide pools. a glimmer moth came to look a"
    "t the map. wend smiled, and the glimmer moth slept by the map.\ntamsin the tinker lived in attention "
    "atoll. one day at dusk, tamsin found a brave map near the tide pools. a cinder owl came to look at t"
    "he map. a cinder owl came to look at the map. tamsin counted six maps in the eddy pool. tamsin smile"
    "d, and the cinder owl slept by the map.\nlark the tinker lived in token tundra. one day in the snow, "
    "lark found a bright lantern near the split boulder. an ember fox came to look at the lantern. lark c"
    "ounted four lanterns in the rope bridge. lark showed the lantern to an ember fox. lark smiled, and t"
    "he ember fox slept by the lantern.\npell the herder lived in gradient gorge. one day in the snow, pel"
    "l found a quiet pearl near the steep ledge. pell counted five pearls in the split boulder. and so th"
    "e pearl stayed in gradient gorge.\nwend the ferrier lived in conv caverns. one day at dusk, wend foun"
    "d a curious acorn near the lantern niche. wend counted four acorns in the frozen lake. wend guarded "
    "the acorn all the way to token tundra. and so the acorn stayed in conv caverns.\njuno the diver lived"
    " in conv caverns. one day under the moon, juno found a bright kettle near the echo shaft. the reed s"
    "nake traded juno past the palm grove. juno traded the kettle all the way to attention atoll. a reed "
    "snake came to look at the kettle. juno smiled, and the reed snake slept by the kettle.\nsable the fer"
    "rier lived in gradient gorge. one day at dusk, sable found a curious pearl near the low spring. a ci"
    "nder owl came to look at the pearl. sable traded the pearl all the way to vector vale. sable counted"
    " two pearls in the old arrow stone. at last sable gave the pearl to the cinder owl.\njuno the ferrier"
    " lived in vector vale. one day after the rain, juno found an icy rune near the old arrow stone. juno"
    " showed the rune to an ice otter. juno traded the rune all the way to gradient gorge. juno showed th"
    "e rune to an ice otter. juno smiled, and the ice otter slept by the rune.\nlark the scribe lived in a"
    "ttention atoll. one day after the rain, lark found a quiet oar near the palm grove. the reed snake m"
    "ended lark past the ferry post. lark showed the oar to a reed snake. lark showed the oar to a reed s"
    "nake. at last lark gave the oar to the reed snake.\nsable the keeper lived in recurrent rapids. one d"
    "ay under the moon, sable found a curious lantern near the eddy pool. sable counted six lanterns in t"
    "he ice cairn. sable smiled, and the cinder owl slept by the lantern.\npell the climber lived in vecto"
    "r vale. one day at dawn, pell found a brave compass near the old arrow stone. pell carried the compa"
    "ss all the way to recurrent rapids. the glimmer moth traded pell past the mill wheel. pell showed th"
    "e compass to a glimmer moth. at last pell gave the compass to the glimmer moth.\nivo the climber live"
    "d in gradient gorge. one day before the storm, ivo found an icy lantern near the low spring. ivo tra"
    "ded the lantern all the way to vector vale. ivo smiled, and the frost hare slept by the lantern.\nlar"
    "k the herder lived in gradient gorge. one day before the storm, lark found a bright lantern near the"
    " low spring. lark followed the lantern all the way to vector vale. lark smiled, and the ember fox sl"
    "ept by the lantern.\nrill the weaver lived in vector vale. one day under the moon, rill found a quiet"
    " map near the long meadow. the ice otter traded rill past the palm grove. rill smiled, and the ice o"
    "tter slept by the map.\nivo the weaver lived in gradient gorge. one day at dusk, ivo found a brave oa"
    "r near the low spring. ivo counted three oars in the old arrow stone. a moss toad came to look at th"
    "e oar. ivo smiled, and the moss toad slept by the oar.\nkestrel the herder lived in recurrent rapids."
    " one day in the snow, kestrel found an old acorn near the ferry post. a tide crab came to look at th"
    "e acorn. kestrel showed the acorn to a tide crab. at last kestrel gave the acorn to the tide crab.\nw"
    "end the ferrier lived in gradient gorge. one day in the snow, wend found a gentle compass near the r"
    "ope bridge. wend counted two compasses in the old arrow stone. the cinder owl traded wend past the l"
    "ong meadow. the cinder owl traded wend past the twin wells. at last wend gave the compass to the cin"
    "der owl.\njuno the tinker lived in recurrent rapids. one day after the rain, juno found an old acorn "
    "near the mill wheel. the moss toad mended juno past the split boulder. juno counted three acorns in "
    "the split boulder. the moss toad followed juno past the split boulder. juno smiled, and the moss toa"
    "d slept by the acorn.\nrill the scribe lived in recurrent rapids. one day in the snow, rill found a b"
    "rave rune near the eddy pool. rill counted six runes in the echo shaft. the reed snake carried rill "
    "past the lantern niche. a reed snake came to look at the rune. rill smiled, and the reed snake slept"
    " by the rune.\nmira the climber lived in recurrent rapids. one day under the moon, mira found an icy "
    "kettle near the ferry post. the tide crab mended mira past the steep ledge. at last mira gave the ke"
    "ttle to the tide crab.\njuno the climber lived in vector vale. one day at dawn, juno found a bright r"
    "une near the long meadow. the ice otter traded juno past the frozen lake. juno mended the rune all t"
    "he way to token tundra. juno mended the rune all the way to token tundra. juno smiled, and the ice o"
    "tter slept by the rune.\nodo the diver lived in vector vale. one day at dawn, odo found an icy map ne"
    "ar the twin wells. odo counted two maps in the mill wheel. the glimmer moth carried odo past the fer"
    "ry post. odo counted two maps in the ferry post. at last odo gave the map to the glimmer moth.\n"
)
LORE_VAL = (
    "tamsin the tinker lived in gradient gorge. one day at dawn, tamsin found a quiet bell near the low s"
    "pring. tamsin showed the bell to an ice otter. the ice otter mended tamsin past the ferry post. and "
    "so the bell stayed in gradient gorge.\nbrin the climber lived in vector vale. one day after the rain,"
    " brin found a bright acorn near the old arrow stone. an ice otter came to look at the acorn. and so "
    "the acorn stayed in vector vale.\nlark the climber lived in vector vale. one day at dawn, lark found "
    "a gentle scroll near the old arrow stone. lark mended the scroll all the way to gradient gorge. lark"
    " carried the scroll all the way to gradient gorge. at last lark gave the scroll to the ember fox.\nri"
    "ll the keeper lived in token tundra. one day before the storm, rill found a sleepy acorn near the fr"
    "ozen lake. an ice otter came to look at the acorn. an ice otter came to look at the acorn. at last r"
    "ill gave the acorn to the ice otter.\nmira the scribe lived in attention atoll. one day under the moo"
    "n, mira found an odd scroll near the pearl pedestal. the cinder owl mended mira past the eddy pool. "
    "mira showed the scroll to a cinder owl. at last mira gave the scroll to the cinder owl.\nodo the tink"
    "er lived in token tundra. one day in the snow, odo found a quiet oar near the frozen lake. the reed "
    "snake guarded odo past the palm grove. a reed snake came to look at the oar. and so the oar stayed i"
    "n token tundra.\ntamsin the climber lived in vector vale. one day after the rain, tamsin found a brav"
    "e acorn near the old arrow stone. a reed snake came to look at the acorn. the reed snake polished ta"
    "msin past the echo shaft. the reed snake mended tamsin past the lantern niche. tamsin smiled, and th"
    "e reed snake slept by the acorn.\nivo the tinker lived in conv caverns. one day at dusk, ivo found a "
    "brave compass near the echo shaft. ivo guarded the compass all the way to gradient gorge. ivo counte"
    "d four compasses in the low spring. and so the compass stayed in conv caverns.\nivo the climber lived"
    " in recurrent rapids. one day before the storm, ivo found an odd compass near the eddy pool. ivo men"
    "ded the compass all the way to gradient gorge. and so the compass stayed in recurrent rapids.\nkestre"
    "l the tinker lived in vector vale. one day at dawn, kestrel found a gentle map near the twin wells. "
    "a tide crab came to look at the map. at last kestrel gave the map to the tide crab.\njuno the climber"
    " lived in vector vale. one day at dawn, juno found an odd oar near the long meadow. the ember fox ca"
    "rried juno past the ice cairn. juno smiled, and the ember fox slept by the oar.\nmira the tinker live"
    "d in attention atoll. one day before the storm, mira found an icy lantern near the tide pools. a ree"
    "d snake came to look at the lantern. mira counted three lanterns in the ice cairn. mira carried the "
    "lantern all the way to token tundra. and so the lantern stayed in attention atoll.\n"
)


def _oracle_windows(ids, context, pad=0):
    X, y = [], []
    for i in range(len(ids)):
        row = []
        for j in range(i - context, i):
            row.append(ids[j] if j >= 0 else pad)
        X.append(row)
        y.append(ids[i])
    return np.array(X, dtype=np.int64).reshape(len(ids), context), np.array(y, dtype=np.int64)


def _oracle_logits(params, X):
    """Plain loops: concatenate embeddings oldest first, tanh layer, output layer."""
    out = []
    for row in X:
        e = np.concatenate([params["E"][t] for t in row])
        h = np.tanh(e @ params["W1"] + params["b1"])
        out.append(h @ params["W2"] + params["b2"])
    return np.array(out)


def _oracle_nll(logits, y):
    total = 0.0
    for z, t in zip(logits, y):
        m = max(z)
        total += -(z[t] - m - np.log(sum(np.exp(v - m) for v in z)))
    return total / len(y)


def _random_model(seed, vocab=7, context=3, d_embed=2, hidden=5):
    m = TinyLM(vocab, context, d_embed, hidden, seed=seed)
    r = np.random.default_rng(100 + seed)
    for k in m.params:  # non-zero biases and larger output weights so every gradient path is exercised
        m.params[k] = r.normal(size=m.params[k].shape)
    return m


def _add_k_perplexity(train_text, eval_text, n, k=0.1):
    """The project's add-k character n-gram baseline (lib/datasets/lore.ts), recounted independently."""
    V = len(ALPHABET)
    if n == 0:
        return float(V)
    pad = "\n" * (n - 1)
    counts = {}
    tr = pad + train_text
    for i in range(n - 1, len(tr)):
        row = counts.setdefault(tr[i - n + 1:i], [0] * V)
        row[ALPHABET.index(tr[i])] += 1
    ev = pad + eval_text
    total = 0.0
    for i in range(n - 1, len(ev)):
        row = counts.get(ev[i - n + 1:i])
        c = row[ALPHABET.index(ev[i])] if row else 0
        s = sum(row) if row else 0
        total -= np.log((c + k) / (s + k * V))
    return float(np.exp(total / len(eval_text)))


def test_windows_match_the_oracle():
    r = np.random.default_rng(0)
    for context in (1, 2, 3, 5, 8):
        for n in (1, 3, 4, 9, 20):
            ids = r.integers(0, 30, size=n)
            X, y = make_windows(ids, context)
            Xo, yo = _oracle_windows(list(ids), context)
            assert np.asarray(X).shape == (n, context), f"X shape {np.asarray(X).shape} for n={n}, context={context}"
            assert np.array_equal(X, Xo) and np.array_equal(y, yo), f"windows differ for n={n}, context={context}"
    X, y = make_windows([5, 6, 7], 2, pad=29)
    assert np.array_equal(X, [[29, 29], [29, 5], [5, 6]]), "pad must fill the missing history"


def test_windows_never_contain_the_target():
    ids = np.arange(1, 13)
    X, y = make_windows(ids, 4)
    for i in range(len(ids)):
        assert y[i] not in X[i], f"row {i} sees its own target {y[i]}: that is leakage, the loss would be near zero"
        assert X[i][-1] == (ids[i - 1] if i > 0 else 0), "the newest context id must be the one just before the target"


def test_forward_matches_the_loop_oracle():
    for seed, cfg in enumerate([(7, 3, 2, 5), (30, 4, 3, 8), (11, 1, 4, 6), (30, 8, 10, 16)]):
        m = _random_model(seed, *cfg)
        X = np.random.default_rng(seed).integers(0, cfg[0], size=(9, cfg[1]))
        got = m.forward(X)
        assert np.asarray(got).shape == (9, cfg[0])
        assert_close(got, _oracle_logits(m.params, X), rtol=1e-10, atol=1e-12, msg=f"config {cfg}:")


def test_loss_matches_the_oracle_and_is_stable():
    m = _random_model(4, 30, 4, 3, 8)
    X = np.random.default_rng(5).integers(0, 30, size=(15, 4))
    y = np.random.default_rng(6).integers(0, 30, size=15)
    assert_close(m.loss(X, y), _oracle_nll(m.forward(X), y), rtol=1e-10)
    m.params["b2"] = np.linspace(-3000.0, 3000.0, 30)  # logits in the thousands
    with np.errstate(over="raise", invalid="raise", divide="raise"):
        big = m.loss(X, y)
    assert np.isfinite(big), "the loss overflowed: subtract the row max before exp"
    assert_close(big, _oracle_nll(m.forward(X), y), rtol=1e-9)


def test_gradients_match_finite_differences():
    m = _random_model(7)
    X = np.array([[1, 1, 2], [3, 0, 3], [6, 6, 6], [2, 5, 1], [0, 0, 4], [4, 1, 1]])
    y = np.array([2, 3, 6, 0, 4, 1])
    loss, grads = m.loss_and_grads(X, y)
    assert_close(loss, m.loss(X, y), rtol=1e-12)
    assert set(grads) == set(m.params), f"grads keys {sorted(grads)} must match params {sorted(m.params)}"
    for k in m.params:
        base = m.params[k].copy()

        def f(v, k=k):
            m.params[k] = v
            out = m.loss(X, y)
            m.params[k] = base
            return out

        try:
            grad_check(f, base, grads[k])
        except AssertionError as e:
            raise AssertionError(f"d loss / d {k}: {e}")


def test_embedding_gradient_accumulates_repeated_characters():
    m = _random_model(8)
    X = np.array([[3, 3, 3]])  # one character three times in one context
    y = np.array([1])
    _, grads = m.loss_and_grads(X, y)
    base = m.params["E"].copy()

    def f(v):
        m.params["E"] = v
        out = m.loss(X, y)
        m.params["E"] = base
        return out

    assert_close(grads["E"], numeric_grad(f, base), rtol=1e-5, atol=1e-8,
                 msg="row 3 of dE must sum all three uses (np.add.at, not dE[X] += ...):")


def test_loss_and_grads_leave_params_unchanged():
    m = _random_model(9)
    before = {k: v.copy() for k, v in m.params.items()}
    m.loss_and_grads(np.array([[1, 2, 3], [4, 5, 6]]), np.array([0, 1]))
    for k in before:
        assert_close(m.params[k], before[k], rtol=0, atol=0, msg=f"params[{k}] changed:")


def test_train_follows_the_specified_schedule():
    ids = encode(LORE_TRAIN[:600])
    m = TinyLM(30, 3, 4, 8, seed=2)
    ref = TinyLM(30, 3, 4, 8, seed=2)
    losses = train(m, ids, 6, batch_size=16, lr=0.05, seed=11)
    # the same schedule replayed here: one rng, one Adam, rng.integers per step
    X, y = _oracle_windows(list(ids), 3)
    rng = np.random.default_rng(11)
    opt = Adam(ref.params, lr=0.05)
    want = []
    for _ in range(6):
        idx = rng.integers(0, len(y), size=16)
        loss, grads = ref.loss_and_grads(X[idx], y[idx])
        opt.step(ref.params, grads)
        want.append(loss)
    assert len(losses) == 6, f"train must return one loss per step, got {len(losses)}"
    assert_close(losses, want, rtol=1e-9, msg="per-step losses:")
    for k in ref.params:
        assert_close(m.params[k], ref.params[k], rtol=1e-9, atol=1e-12, msg=f"params[{k}] after training:")


def test_trained_model_beats_every_ngram_baseline_on_validation():
    tr, va = encode(LORE_TRAIN), encode(LORE_VAL)
    m = TinyLM(30, 8, 10, 96, seed=0)
    losses = train(m, tr, 1000, batch_size=64, lr=1e-2, seed=1)
    assert np.mean(losses[-100:]) < np.mean(losses[:100]) - 1.0, "the training loss barely moved"
    ppl = perplexity(m, va)
    baselines = {n: _add_k_perplexity(LORE_TRAIN, LORE_VAL, n) for n in range(8)}
    best_n = min(baselines, key=baselines.get)
    assert ppl < baselines[best_n], (
        f"validation perplexity {ppl:.3f} does not beat the best add-k n-gram ({best_n}-gram, {baselines[best_n]:.3f})"
    )


def test_perplexity_scores_every_character():
    m = TinyLM(30, 5, 3, 4, seed=0)
    for k in m.params:
        m.params[k] = np.zeros_like(m.params[k])
    assert_close(perplexity(m, encode("the ember fox.")), 30.0, rtol=1e-12, msg="a model with all-zero weights is uniform:")
    m = _random_model(10, 30, 5, 3, 4)
    ids = encode(LORE_VAL[:200])
    X, y = _oracle_windows(list(ids), 5)
    assert_close(perplexity(m, ids), np.exp(_oracle_nll(_oracle_logits(m.params, X), y)), rtol=1e-9,
                 msg="perplexity must be exp(mean NLL) over all 200 characters, padded:")


def test_next_char_probs_uses_the_last_context_characters():
    m = _random_model(11, 30, 4, 3, 6)
    p = next_char_probs(m, "the ember fox")
    assert np.asarray(p).shape == (30,) and abs(float(np.sum(p)) - 1.0) < 1e-12 and np.all(np.asarray(p) > 0)
    z = _oracle_logits(m.params, [list(encode(" fox"))])[0]
    assert_close(p, np.exp(z - z.max()) / np.exp(z - z.max()).sum(), rtol=1e-10, msg="context ' fox':")
    z = _oracle_logits(m.params, [[0, 0] + list(encode("ab"))])[0]
    assert_close(next_char_probs(m, "ab"), np.exp(z - z.max()) / np.exp(z - z.max()).sum(), rtol=1e-10,
                 msg="a short text is left-padded with newlines:")


def test_same_seed_same_model():
    a, b = TinyLM(30, 3, 4, 8, seed=5), TinyLM(30, 3, 4, 8, seed=5)
    ids = encode(LORE_TRAIN[:300])
    la, lb = train(a, ids, 5, 8, 0.01, seed=3), train(b, ids, 5, 8, 0.01, seed=3)
    assert la == lb
