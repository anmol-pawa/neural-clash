import { mapSprite, type TileLegend } from "./tilemap";
import { PYTHON_PORT_TILES } from "./tiles/python-port-tiles";
import { LAB_TILES } from "./tiles/lab-tiles";
import { VECTOR_VALE_TILES } from "./tiles/vector-vale-tiles";
import { GRADIENT_GORGE_TILES } from "./tiles/gradient-gorge-tiles";
import { CLASSIC_GROVE_TILES } from "./tiles/classic-grove-tiles";
import { METRIC_MARKET_TILES } from "./tiles/metric-market-tiles";
import { NEURON_NEST_TILES } from "./tiles/neuron-nest-tiles";
import { CONV_CAVERNS_TILES } from "./tiles/conv-caverns-tiles";
import { RECURRENT_RAPIDS_TILES } from "./tiles/recurrent-rapids-tiles";
import { ATOLL_TILES } from "./tiles/atoll-tiles";
import { TOKEN_TUNDRA_TILES } from "./tiles/token-tundra-tiles";
import { PRETRAIN_PEAKS_TILES } from "./tiles/pretrain-peaks-tiles";
import { TUNING_TERRACES_TILES } from "./tiles/tuning-terraces-tiles";
import { INFERENCE_INTERCHANGE_TILES } from "./tiles/inference-interchange-tiles";
import { PROMPT_PLAZA_TILES } from "./tiles/prompt-plaza-tiles";
import { RETRIEVAL_REEF_TILES } from "./tiles/retrieval-reef-tiles";
import { PROBABILITY_PEAKS_TILES } from "./tiles/probability-peaks-tiles";

/** Python Port, the harbour town where the game starts. */
export const PORT_LEGEND: TileLegend = {
  g: "grass", G: "grass-alt", f: "flowers", p: "path", w: "water", s: "shore", T: "tree-top", t: "tree-trunk",
  F: "fence", S: "sign", L: "lamp", "<": "roof-left", "=": "roof", ">": "roof-right", W: "wall", N: "window", D: "door", X: "statue", B: "bench",
};
export const PORT_GRID: readonly string[] = [
  "TTgGggfgggTTgggggggg",
  "ttgggg<==>gggggTTggg",
  "gggfgg<==>ggfgggttgg",
  "ggggggWNDWgggggggggg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgXgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppppppgggg",
  "gggGgggggggpgggggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const PORT_PREVIEW = mapSprite("python-port-preview", "PYTHON PORT (preview)", PYTHON_PORT_TILES, PORT_GRID, PORT_LEGEND);

/** Okafor's Lab: whiteboards and windows on the back wall, servers, desks, the Training Rig on a rug. */
export const LAB_LEGEND: TileLegend = {
  f: "floor", a: "floor-alt", w: "wall", b: "wall-base", n: "window", "[": "board-left", "]": "board-right", d: "desk-papers", m: "monitor",
  s: "server", P: "plant", k: "bookshelf", R: "rig", "(": "rug-left", r: "rug", ")": "rug-right", D: "door", c: "coffee",
};
export const LAB_GRID: readonly string[] = [
  "wnwwwnww[]wwnwwk",
  "wwwwwwwwwwwwwwwk",
  "bbbbbbbbbbbbbbbb",
  "PafafafafaffaffP",
  "afssfafmdffsssfa",
  "fafafa(rrr)afafc",
  "affmdf(rRr)fafaf",
  "fafafa(rrr)fafaf",
  "afadfafafafmdafa",
  "fPfafafafafafaPf",
  "bbbbbbbbDDbbbbbb",
];
export const LAB_PREVIEW = mapSprite("lab-preview", "OKAFOR'S LAB (preview)", LAB_TILES, LAB_GRID, LAB_LEGEND);

/** Vector Vale: a crystal valley with a shrine, basis obelisks and the guardian's arena pad. */
export const VALE_LEGEND: TileLegend = {
  g: "grass", G: "grass-alt", f: "flowers", p: "path", w: "water", s: "shore", T: "tree-top", t: "tree-trunk",
  F: "fence", S: "sign", L: "lamp", "<": "roof-left", "=": "roof", ">": "roof-right", W: "wall", N: "window", D: "door", X: "statue", B: "bench", A: "pad",
};
export const VALE_GRID: readonly string[] = [
  "TTgGggfgggTTgggggggg",
  "ttgggg<==>gggggTTggg",
  "gggfgg<==>ggfgggttgg",
  "ggggggWNDWgggggggggg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgXgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppAAppgggg",
  "gggGgggggggpAAgggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const VALE_PREVIEW = mapSprite("vector-vale-preview", "VECTOR VALE (preview)", VECTOR_VALE_TILES, VALE_GRID, VALE_LEGEND);

/** Gradient Gorge: a canyon with a descent river, contour-etched ground, rock spires and the guardian's pad. Same tile names as the Vale. */
export const GORGE_LEGEND: TileLegend = VALE_LEGEND;
export const GORGE_GRID: readonly string[] = [
  "TTgGggfgggTTgggggggg",
  "ttgggg<==>gggggTTggg",
  "gggfgg<==>ggfgggttgg",
  "ggggggWNDWgggggggggg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgXgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppAAppgggg",
  "gggGgggggggpAAgggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const GORGE_PREVIEW = mapSprite("gradient-gorge-preview", "GRADIENT GORGE (preview)", GRADIENT_GORGE_TILES, GORGE_GRID, GORGE_LEGEND);

/** Probability Peaks: a snowy ridge with a glacial stream, ice histogram columns and the guardian's pad. Same tile names as the Vale. */
export const PEAKS_LEGEND: TileLegend = VALE_LEGEND;
export const PEAKS_GRID: readonly string[] = [
  "TTTTgggfgggggTTTTggg",
  "ttttgg<==>ggggttttgg",
  "gggfgg<==>ggfgggggfg",
  "ggggggWNDWgggggggggg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgXgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppAAppgggg",
  "gggGgggggggpAAgggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const PEAKS_PREVIEW = mapSprite("probability-peaks-preview", "PROBABILITY PEAKS (preview)", PROBABILITY_PEAKS_TILES, PEAKS_GRID, PEAKS_LEGEND);

/** Classic Grove: a mossy forest of decision trees with a brook and the guardian's pad. Same tile names as the Vale. */
export const GROVE_LEGEND: TileLegend = VALE_LEGEND;
export const GROVE_GRID: readonly string[] = [
  "TTTTgggGgggggTTTTggg",
  "ttttgg<==>ggggttttgg",
  "gggfgg<==>ggfgggggfg",
  "ggggggWNDWgggggggggg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgXgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppAAppgggg",
  "gggGgggggggpAAgggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const GROVE_PREVIEW = mapSprite("classic-grove-preview", "CLASSIC GROVE (preview)", CLASSIC_GROVE_TILES, GROVE_GRID, GROVE_LEGEND);

/** Metric Market: a bazaar of awnings around a mosaic plaza, a canal and the guardian's threshold-dial pad. Same tile names as the Vale. */
export const MARKET_LEGEND: TileLegend = VALE_LEGEND;
export const MARKET_GRID: readonly string[] = GROVE_GRID;
export const MARKET_PREVIEW = mapSprite("metric-market-preview", "METRIC MARKET (preview)", METRIC_MARKET_TILES, MARKET_GRID, MARKET_LEGEND);

/** Neuron Nest: a twilight thicket with synapse-threaded moss, a signal stream and the guardian's 2-3-1 network pad. Same tile names as the Vale. */
export const NEST_LEGEND: TileLegend = VALE_LEGEND;
export const NEST_GRID: readonly string[] = GROVE_GRID;
export const NEST_PREVIEW = mapSprite("neuron-nest-preview", "NEURON NEST (preview)", NEURON_NEST_TILES, NEST_GRID, NEST_LEGEND);

/** Conv Caverns: a crystal cave of pixel-gridded rock, a stream and the guardian's kernel-sweep pad. Same tile names as the Vale. */
export const CAVERNS_LEGEND: TileLegend = VALE_LEGEND;
export const CAVERNS_GRID: readonly string[] = GROVE_GRID;
export const CAVERNS_PREVIEW = mapSprite("conv-caverns-preview", "CONV CAVERNS (preview)", CONV_CAVERNS_TILES, CAVERNS_GRID, CAVERNS_LEGEND);

/** Recurrent Rapids: a river valley of loops (willows, rapids, boardwalks, a mill wheel) and the guardian's three-cell state pad. Same tile names as the Vale. */
export const RAPIDS_LEGEND: TileLegend = VALE_LEGEND;
export const RAPIDS_GRID: readonly string[] = GROVE_GRID;
export const RAPIDS_PREVIEW = mapSprite("recurrent-rapids-preview", "RECURRENT RAPIDS (preview)", RECURRENT_RAPIDS_TILES, RAPIDS_GRID, RAPIDS_LEGEND);

/** Attention Atoll: a coral atoll ringed by lagoon. Palms, a pearl pedestal (the query shell), a softmax-row signboard and the guardian's query/key pearl pad. Same tile names as the Vale. */
export const ATOLL_LEGEND: TileLegend = VALE_LEGEND;
export const ATOLL_GRID: readonly string[] = [
  "TTgGgggfggggTTgggTTg",
  "ttgggg<==>gggttgggtt",
  "gggfgg<==>ggfgggggfg",
  "ggggggWNDWgggggXggSg",
  "FFFgggppppppppppgggg",
  "gSgggLpgBgpgBgpLgggf",
  "gggfggpggggpggpgGggg",
  "ggggggppppppAAppgggg",
  "gggGgggggggpAAgggfgg",
  "sssssssssspppsssssss",
  "wwwwwwwwwwpppwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const ATOLL_PREVIEW = mapSprite("attention-atoll-preview", "ATTENTION ATOLL (preview)", ATOLL_TILES, ATOLL_GRID, ATOLL_LEGEND);

/** Token Tundra: a snowfield where text freezes into blocks. Pine stands, an ice-brick token road, a frozen meltwater inlet, a token totem, the BPE merge signboard and the guardian's four-token merge pad. Same tile names as the Vale. */
export const TUNDRA_LEGEND: TileLegend = VALE_LEGEND;
export const TUNDRA_GRID: readonly string[] = [
  "TTTgGgggggTTggTTTTgg",
  "tttgg<==>gttgfttttgg",
  "gfggg<==>gggggggXggG",
  "ggggSWNDWggFFFFgggfg",
  "gggpppppppppppppppgg",
  "TTgpggLggggggBgggpgT",
  "ttgpgggggfgggggggpgt",
  "gggpppppAApppppppgfg",
  "gGgggggfAAggpggGgggg",
  "ssssssgggggsppssssss",
  "wwwwwwsssssswpwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const TUNDRA_PREVIEW = mapSprite("token-tundra-preview", "TOKEN TUNDRA (preview)", TOKEN_TUNDRA_TILES, TUNDRA_GRID, TUNDRA_LEGEND);

/** Pretrain Peaks: an alpine quarry where a corpus is sieved and refined. Fir stands, a scree road of data shards, compute braziers, the scaling-law signboard, the dedup cairn, an ore cart, a glacier stream and the guardian's four-expert router pad. Same tile names as the Vale. */
export const PRETRAIN_LEGEND: TileLegend = VALE_LEGEND;
export const PRETRAIN_GRID: readonly string[] = [
  "TTgTGgggggTgggTTgTgg",
  "ttgtg<==>gtgfgttgtgG",
  "gfggg<==>ggggggggXgg",
  "gggSgWNDWgFFFgggggfg",
  "GggppppppppppppppggT",
  "TggpgLgBggggggLgpggt",
  "tgfpggggggfgggggpgfg",
  "gggppppppAApppppppgg",
  "ggGgggfggAAggpgggGgg",
  "sssssssgggggspsssssg",
  "wwwwwwwssssswpwwwwws",
  "wwwwwwwwwwwwwwwwwwww",
];
export const PRETRAIN_PREVIEW = mapSprite("pretrain-peaks-preview", "PRETRAIN PEAKS (preview)", PRETRAIN_PEAKS_TILES, PRETRAIN_GRID, PRETRAIN_LEGEND);

/** Tuning Terraces: an autumn hillside of flooded rice terraces. Frost-grey stone steps (the frozen base) climb through the paddies past red maples, the adapter signboard, the preference balance, the distillation tea service and the guardian's outer-product pad. Same tile names as the Vale. */
export const TERRACES_LEGEND: TileLegend = VALE_LEGEND;
export const TERRACES_GRID: readonly string[] = [
  "TTgfgg<==>ggTTgfgTTg",
  "ttggggWNDWggttgXgttG",
  "gSgLgggpgggLggggpgfg",
  "FFFFggpppppppppppgGg",
  "sssssspssssssssspsss",
  "wwwwwwpwwwwwwwwwpwww",
  "ssssssppppppppppppss",
  "gLgfggpggAAgggfggLgg",
  "gggggBpggAAgggggggfg",
  "ssssssssssssssssssss",
  "wwwwwwwwwwwwwwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const TERRACES_PREVIEW = mapSprite("tuning-terraces-preview", "TUNING TERRACES (preview)", TUNING_TERRACES_TILES, TERRACES_GRID, TERRACES_LEGEND);

/** Inference Interchange: a rail interchange at dusk. Platforms with tactile edges run between ginkgo trees and a neon canal, past the station hall (ticket windows, K|V doors), the prefill/decode departure board, the speculative gate, the KV-cache lockers and the guardian's continuous-batching pad. Same tile names as the Vale. */
export const INTERCHANGE_LEGEND: TileLegend = VALE_LEGEND;
export const INTERCHANGE_GRID: readonly string[] = [
  "TTgfgTT<====>gTTgfgT",
  "ttgggttWNWDNWgttgggt",
  "gSgLgggpppppggLggXgG",
  "FFFFFpppppppppppFFFF",
  "pppppppppppppppppppp",
  "gLgfgggpgBgBgpggLgfg",
  "gggggggpggggggpggggG",
  "TTgGgggppppAAppggTTg",
  "ttgggfgggggAAggfgttg",
  "ssssssssssssssssssss",
  "wwwwwwwwwwwwwwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const INTERCHANGE_PREVIEW = mapSprite("inference-interchange-preview", "INFERENCE INTERCHANGE (preview)", INFERENCE_INTERCHANGE_TILES, INTERCHANGE_GRID, INTERCHANGE_LEGEND);

/** Prompt Plaza: a printers' square in full sun. Two print shops face a limestone square with the template board, the validator press, the context-budget type case and the guardian's voting pad, between jacaranda trees and an ink-teal canal. Same tile names as the Vale. */
export const PLAZA_LEGEND: TileLegend = VALE_LEGEND;
export const PLAZA_GRID: readonly string[] = [
  "TTg<==>gTTg<====>gTT",
  "ttgWNDWgttgWNWDNWgtt",
  "gSgfgpgfggfgggpgfgSg",
  "FFFggpppppppppppgFFF",
  "gGgLppppppppppppLgGg",
  "TTggppXppAAppBppggTT",
  "ttggpppppAApppppggtt",
  "ggfLppppppppppppLfgg",
  "gGggggfgppppgfggggGg",
  "ssssssssssssssssssss",
  "wwwwwwwwwwwwwwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const PLAZA_PREVIEW = mapSprite("prompt-plaza-preview", "PROMPT PLAZA (preview)", PROMPT_PLAZA_TILES, PLAZA_GRID, PLAZA_LEGEND);

/** Retrieval Reef: a sunken library on a coral shelf. The reading hall and a small annexe face a sand court with the chunking boards, the reranking stele, the inverted-index cabinets and the guardian's top-k pad, between sea fans, above an indigo drop-off. Same tile names as the Vale. */
export const REEF_LEGEND: TileLegend = VALE_LEGEND;
export const REEF_GRID: readonly string[] = [
  "TTgG<======>gTT<==>g",
  "ttggWNWDDWNWgttWDNWG",
  "gfgSgggppggSgfggpggg",
  "gGgLpppppppppppppLgT",
  "TTgpppXppppppBpppggt",
  "ttgppppppAApppppgfgg",
  "gggpppBppAAppXppgGgg",
  "gfgLpppppppppppLgTTg",
  "FFFFFFgppppgFFFFFttF",
  "ssssssssssssssssssss",
  "wwwwwwwwwwwwwwwwwwww",
  "wwwwwwwwwwwwwwwwwwww",
];
export const REEF_PREVIEW = mapSprite("retrieval-reef-preview", "RETRIEVAL REEF (preview)", RETRIEVAL_REEF_TILES, REEF_GRID, REEF_LEGEND);
