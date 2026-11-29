// Generates content/datasets/lore.json: the Lore Corpus, the original in-repo text the Token Tundra labs train BPE and the
// tiny language model on (GDD §5.3, CUR T2, ARCH §2 datasets). Every word is produced by the seeded grammar below; nothing
// is copied from anywhere. `--check` fails if the committed JSON is stale (used by tests/lore.test.ts).
//
// Generating process (documented so a learner can reason about what an LM can and cannot learn from it):
//   1. A tale is 4-6 sentences. Sentence 1 introduces a hero (name + role + home region). Sentence 2 gives the hero an
//      object found at a landmark of that region. Then 1-3 middle sentences pick from five templates, each re-using the
//      tale's hero, object, creature or region. A closing sentence picks one of three endings that again re-use them.
//   2. Long-range structure: the hero's name, the object and the creature are chosen once per tale and repeated, so a
//      model that reads context can predict them and a fixed-order n-gram mostly cannot. Local structure: "a" vs "an"
//      follows the next word's first letter; each region has its own landmarks; counted objects take a plural ("s", or "es" after s).
//   3. Choices are uniform over the lists below, from mulberry32 seeded with SEED. Tales are shuffled and split by whole
//      tale (80/10/10 train/val/test), so no sentence of one tale leaks across splits.
//   4. Alphabet: lowercase a-z, space, period, comma and newline (30 symbols). Tales are separated by one newline.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const OUT = new URL("../../content/datasets/lore.json", import.meta.url);
const SEED = 1729;
const TALES = 240;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ["pell", "sable", "rill", "wend", "mira", "odo", "tamsin", "brin", "juno", "kestrel", "ivo", "lark"];
const ROLES = ["keeper", "diver", "scribe", "ferrier", "climber", "weaver", "tinker", "herder"];
const REGIONS = {
  "vector vale": ["old arrow stone", "long meadow", "twin wells"],
  "gradient gorge": ["steep ledge", "rope bridge", "low spring"],
  "recurrent rapids": ["mill wheel", "eddy pool", "ferry post"],
  "attention atoll": ["pearl pedestal", "palm grove", "tide pools"],
  "token tundra": ["ice cairn", "frozen lake", "split boulder"],
  "conv caverns": ["crystal wall", "echo shaft", "lantern niche"],
};
const CREATURES = ["frost hare", "ember fox", "moss toad", "cinder owl", "reed snake", "glimmer moth", "tide crab", "ice otter"];
const OBJECTS = ["lantern", "map", "pearl", "rune", "kettle", "compass", "scroll", "bell", "acorn", "oar"];
const ADJS = ["quiet", "bright", "old", "small", "brave", "sleepy", "curious", "icy", "odd", "gentle"];
const TIMES = ["at dawn", "at dusk", "in the snow", "under the moon", "before the storm", "after the rain"];
const NUMBERS = ["two", "three", "four", "five", "six"];
const VERBS = ["carried", "followed", "mended", "guarded", "traded", "polished"];

const an = (word) => ("aeiou".includes(word[0]) ? "an" : "a");
const plural = (word) => (/(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`);

function tale(r) {
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const name = pick(NAMES), role = pick(ROLES), creature = pick(CREATURES), object = pick(OBJECTS);
  const regions = Object.keys(REGIONS);
  const home = pick(regions);
  let away = pick(regions);
  while (away === home) away = pick(regions);
  const adj = pick(ADJS);
  const s = [];
  s.push(`${name} the ${role} lived in ${home}.`);
  s.push(`one day ${pick(TIMES)}, ${name} found ${an(adj)} ${adj} ${object} near the ${pick(REGIONS[home])}.`);
  const middle = [
    () => `${an(creature)} ${creature} came to look at the ${object}.`,
    () => `${name} showed the ${object} to ${an(creature)} ${creature}.`,
    () => `${name} ${pick(VERBS)} the ${object} all the way to ${away}.`,
    () => `the ${creature} ${pick(VERBS)} ${name} past the ${pick(REGIONS[away])}.`,
    () => `${name} counted ${pick(NUMBERS)} ${plural(object)} in the ${pick(REGIONS[away])}.`,
  ];
  const m = 1 + Math.floor(r() * 3);
  for (let i = 0; i < m; i++) s.push(pick(middle)());
  const endings = [
    () => `and so the ${object} stayed in ${home}.`,
    () => `${name} smiled, and the ${creature} slept by the ${object}.`,
    () => `at last ${name} gave the ${object} to the ${creature}.`,
  ];
  s.push(pick(endings)());
  return s.join(" ");
}

function build() {
  const r = rng(SEED);
  const tales = Array.from({ length: TALES }, () => tale(r));
  // Fisher-Yates shuffle with the same stream, then split by whole tale.
  for (let i = tales.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [tales[i], tales[j]] = [tales[j], tales[i]];
  }
  const nVal = Math.round(TALES * 0.1), nTest = Math.round(TALES * 0.1);
  const test = tales.slice(0, nTest), val = tales.slice(nTest, nTest + nVal), train = tales.slice(nTest + nVal);
  const join = (xs) => xs.join("\n") + "\n";
  return {
    name: "Lore Corpus",
    version: 1,
    seed: SEED,
    alphabet: "\n ,.abcdefghijklmnopqrstuvwxyz",
    tales: { train: train.length, val: val.length, test: test.length },
    process:
      "Seeded grammar (scripts/data/gen-lore.mjs): 4-6 sentence tales; hero, object and creature are chosen once per tale and repeated (long-range structure); a/an agreement, per-region landmarks and plural counts (local structure); split 80/10/10 by whole tale.",
    train: join(train),
    val: join(val),
    test: join(test),
  };
}

const json = JSON.stringify(build(), null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(OUT, "utf8") !== json) {
    console.error(`${OUT.pathname} is stale: run node scripts/data/gen-lore.mjs`);
    process.exit(1);
  }
  console.log("lore corpus up to date");
} else {
  mkdirSync(new URL(".", OUT), { recursive: true });
  writeFileSync(OUT, json);
  console.log("wrote content/datasets/lore.json");
}
