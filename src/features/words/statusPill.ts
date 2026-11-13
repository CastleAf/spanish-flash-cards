import type { CardStatus } from '../../domain/status';

export const STATUS_PILL: Record<CardStatus, { label: string; look: string }> =
  {
    known: { label: 'Known', look: 'bg-primary-soft text-primary' },
    learning: { label: 'Learning', look: 'bg-accent-soft text-accent-deep' },
    new: { label: 'New', look: 'text-muted ring-1 ring-line ring-inset' },
    suspended: {
      label: 'Suspended',
      look: 'text-muted ring-1 ring-line ring-inset',
    },
  };
