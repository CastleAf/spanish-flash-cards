import { KNOWN_INTERVAL_DAYS } from './constants';
import type { CardState } from './types';

export type CardStatus = 'new' | 'learning' | 'known' | 'suspended';

const STATE_NEW = 0;
const STATE_REVIEW = 2;

export function cardStatus(card: CardState | undefined): CardStatus {
  if (card?.suspended) return 'suspended';
  if (!card || card.fsrs.state === STATE_NEW) return 'new';
  if (card.markedKnown) return 'known';
  if (
    card.fsrs.state === STATE_REVIEW &&
    card.fsrs.scheduledDays >= KNOWN_INTERVAL_DAYS
  ) {
    return 'known';
  }
  return 'learning';
}
