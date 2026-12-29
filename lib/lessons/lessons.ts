import python from "@/content/lessons/python-port.json";
import numpy from "@/content/lessons/numpy.json";

import linalg from "@/content/lessons/linalg.json";
import calculus from "@/content/lessons/calculus.json";
import probability from "@/content/lessons/probability.json";
import classic from "@/content/lessons/classic.json";
import metrics from "@/content/lessons/metrics.json";
import nn from "@/content/lessons/nn.json";
import cnn from "@/content/lessons/cnn.json";
import seq from "@/content/lessons/seq.json";
import attention from "@/content/lessons/attention.json";
import tokens from "@/content/lessons/tokens.json";
import pretrain from "@/content/lessons/pretrain.json";
import tuning from "@/content/lessons/tuning.json";
import serving from "@/content/lessons/serving.json";
import prompting from "@/content/lessons/prompting.json";
import retrieval from "@/content/lessons/retrieval.json";

export interface LessonSection { heading: string; text: string; code?: string[]; output?: string }
export interface Lesson { id: string; title: string; topics: string[]; intro: string; sections: LessonSection[]; takeaways: string[]; trap: string }

export const PYTHON_LESSONS: Lesson[] = python.lessons as Lesson[];
export const NUMPY_LESSONS: Lesson[] = numpy.lessons as Lesson[];
export const LINALG_LESSONS: Lesson[] = linalg.lessons as Lesson[];
export const CALCULUS_LESSONS: Lesson[] = calculus.lessons as Lesson[];
export const PROBABILITY_LESSONS: Lesson[] = probability.lessons as Lesson[];
export const CLASSIC_LESSONS: Lesson[] = classic.lessons as Lesson[];
export const METRICS_LESSONS: Lesson[] = metrics.lessons as Lesson[];
export const NN_LESSONS: Lesson[] = nn.lessons as Lesson[];
export const CNN_LESSONS: Lesson[] = cnn.lessons as Lesson[];
export const SEQ_LESSONS: Lesson[] = seq.lessons as Lesson[];
export const ATTENTION_LESSONS: Lesson[] = attention.lessons as Lesson[];
export const TOKENS_LESSONS: Lesson[] = tokens.lessons as Lesson[];
export const PRETRAIN_LESSONS: Lesson[] = pretrain.lessons as Lesson[];
export const TUNING_LESSONS: Lesson[] = tuning.lessons as Lesson[];
export const SERVING_LESSONS: Lesson[] = serving.lessons as Lesson[];
export const PROMPTING_LESSONS: Lesson[] = prompting.lessons as Lesson[];
export const RETRIEVAL_LESSONS: Lesson[] = retrieval.lessons as Lesson[];
export const LESSONS: Lesson[] = [...PYTHON_LESSONS, ...NUMPY_LESSONS, ...LINALG_LESSONS, ...CALCULUS_LESSONS, ...PROBABILITY_LESSONS, ...CLASSIC_LESSONS, ...METRICS_LESSONS, ...NN_LESSONS, ...CNN_LESSONS, ...SEQ_LESSONS, ...ATTENTION_LESSONS, ...TOKENS_LESSONS, ...PRETRAIN_LESSONS, ...TUNING_LESSONS, ...SERVING_LESSONS, ...PROMPTING_LESSONS, ...RETRIEVAL_LESSONS];

/** The lesson that teaches a card topic, if any. */
export function lessonForTopic(topic: string, lessons: Lesson[] = LESSONS): Lesson | undefined {
  return lessons.find((l) => l.topics.includes(topic));
}

export function lessonById(id: string, lessons: Lesson[] = LESSONS): Lesson | undefined {
  return lessons.find((l) => l.id === id);
}
