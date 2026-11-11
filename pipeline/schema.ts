import { z } from 'zod';
import { TOPICS } from './taxonomy.ts';

export const DATA_VERSION = 1;

export const CefrSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
export const PosSchema = z.enum([
  'noun',
  'verb',
  'adj',
  'adv',
  'pron',
  'prep',
  'conj',
  'det',
  'interj',
  'num',
  'phrase',
]);

const ArticleSchema = z.enum(['el', 'la', 'los', 'las']);
const TopicsSchema = z.array(z.enum(TOPICS)).min(1).max(3);
const ExampleSchema = z.object({
  es: z.string().min(1),
  en: z.string().min(1),
});

export const WordSchema = z.object({
  id: z.string().min(1),
  lemma: z.string().min(1),
  pos: PosSchema,
  gender: z.enum(['m', 'f', 'mf']).optional(),
  article: ArticleSchema.optional(),
  forms: z
    .object({ fem: z.string().optional(), plural: z.string().optional() })
    .optional(),
  formOf: z
    .object({
      lemmaIds: z.array(z.string().min(1)).min(1),
      description: z.string().min(1),
    })
    .optional(),
  en: z.array(z.string().min(1)).min(1),
  enNote: z.string().optional(),
  cefr: CefrSchema,
  topics: TopicsSchema,
  freqRank: z.number().int().positive(),
  example: ExampleSchema,
  audio: z.object({ word: z.string(), example: z.string() }).optional(),
  variant: z.literal('es-ES'),
  dataVersion: z.number(),
});
export type Word = z.infer<typeof WordSchema>;

export const EnrichmentSchema = z.object({
  id: z.string().min(1),
  en: z.array(z.string().min(1)).min(1),
  enNote: z.string().optional(),
  cefr: CefrSchema,
  topics: TopicsSchema,
  example: ExampleSchema,
  article: ArticleSchema.optional(),
  gender: z.enum(['m', 'f', 'mf']).optional(),
  pos: PosSchema.optional(),
});
export type Enrichment = z.infer<typeof EnrichmentSchema>;
