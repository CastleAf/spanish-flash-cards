import { TOPICS } from '../../../pipeline/taxonomy';
import {
  NO_FILTER,
  type StatusFilter,
  type WordFilter,
} from '../../domain/words';

export const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'learning', label: 'Learning' },
  { value: 'known', label: 'Known' },
  { value: 'leech', label: 'Leeches' },
];
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

/** The Words filters, as kept in the URL of the list and of practice. */
export function readFilter(params: URLSearchParams): WordFilter {
  const status = params.get('status');
  const level = params.get('level');
  const topic = params.get('topic');
  return {
    query: params.get('q') ?? NO_FILTER.query,
    status:
      STATUS_CHIPS.find((c) => c.value === status && c.value !== 'all')
        ?.value ?? NO_FILTER.status,
    level: LEVELS.find((l) => l === level) ?? NO_FILTER.level,
    topic: TOPICS.find((t) => t === topic) ?? NO_FILTER.topic,
  };
}
