import { Link } from 'react-router';
import type { CardStatus } from '../../domain/status';
import type { Word } from '../../domain/types';

const PILL: Record<CardStatus, { label: string; look: string }> = {
  known: { label: 'Known', look: 'bg-primary-soft text-primary' },
  learning: { label: 'Learning', look: 'bg-accent-soft text-accent-deep' },
  new: { label: 'New', look: 'text-muted ring-1 ring-line ring-inset' },
  suspended: {
    label: 'Suspended',
    look: 'text-muted ring-1 ring-line ring-inset',
  },
};

export function WordRow({
  word,
  status,
  leech,
  href,
}: {
  word: Word;
  status: CardStatus;
  leech: boolean;
  href: string;
}) {
  const pill = PILL[status];
  return (
    <Link
      to={href}
      className="flex min-h-[60px] items-center justify-between gap-2.5 border-b border-line px-4 py-2"
    >
      <span className="flex min-w-0 flex-col gap-px">
        <span
          lang="es"
          className="text-[17px] font-bold tracking-[-0.01em] text-ink"
        >
          {word.article && (
            <span className="font-medium text-muted">{word.article}</span>
          )}
          {word.article ? ' ' : ''}
          {word.lemma}
        </span>
        <span className="text-[13px] text-muted">{word.en[0]}</span>
      </span>
      <span className="flex flex-none items-center gap-1.5">
        {leech && (
          <span className="rounded-[12px] px-[9px] py-1 text-[11px] font-extrabold text-accent-deep ring-1 ring-accent-deep ring-inset">
            Leech
          </span>
        )}
        <span
          className={`rounded-[13px] px-[11px] py-[5px] text-[12px] font-bold ${pill.look}`}
        >
          {pill.label}
        </span>
      </span>
    </Link>
  );
}
