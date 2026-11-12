import type { DefaultSchedulerCard } from 'ts-fsrs';

export type { Word } from '../../pipeline/schema.ts';

export type FsrsCard = DefaultSchedulerCard;
export type Direction = 'es-en' | 'en-es';
export type Rating = 'again' | 'good' | 'easy';
export type EventKind =
  'review' | 'mark-known' | 'reset' | 'suspend' | 'unsuspend' | 'undo';
export type StudyMode =
  | 'daily'
  | 'endless'
  | 'topic'
  | 'typed'
  | 'mc'
  | 'listening'
  | 'placement'
  | 'manual';

export interface CardState {
  id: string;
  wordId: string;
  direction: Direction;
  fsrs: FsrsCard;
  suspended: boolean;
  markedKnown: boolean;
  leech: boolean;
  introducedAt?: string; // ISO
  passedAt?: string; // ISO
}

export interface ReviewLog {
  id: string;
  cardId: string;
  kind: EventKind;
  rating?: Rating;
  undoes?: string;
  mode: StudyMode;
  scheduled: boolean;
  retention: number;
  answerMs: number;
  at: string;
  deviceId: string;
}
