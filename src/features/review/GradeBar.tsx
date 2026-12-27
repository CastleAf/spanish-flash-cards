import type { ReactNode } from 'react';
import { Button } from '../../ui/Button';
import type { SwipeDir } from './swipe';

const GRADE =
  'flex h-[58px] min-w-0 items-center justify-center gap-1.5 rounded-control text-[15px] font-bold transition-transform duration-[160ms] active:scale-[.96] motion-reduce:transition-none';
const CAPTION = 'text-center text-[13px] text-muted';

function Arrow({ d }: { d: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function GradeButton(props: {
  look: string;
  disabled: boolean;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={props.onClick}
      className={`${GRADE} ${props.look}`}
    >
      {props.children}
    </button>
  );
}

export function GradeBar(props: {
  mode: 'grade' | 'next';
  isNew: boolean;
  disabled: boolean;
  nextCaption?: ReactNode;
  onGrade(dir: SwipeDir): void;
  onNext(): void;
  onKnowIt(): void;
}) {
  const { disabled, onGrade } = props;
  if (props.mode === 'next')
    return (
      <div className="flex flex-col gap-3">
        <Button variant="primary" disabled={disabled} onClick={props.onNext}>
          Next card
        </Button>
        <span className={CAPTION}>
          {props.nextCaption ??
            'Marked as forgotten. It comes back later today.'}
        </span>
        {/* Same height as the grade row, so a new card does not move. */}
        {props.isNew && <div className="h-11" />}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2.5">
        <GradeButton
          look="bg-surface text-accent-deep shadow-button"
          disabled={disabled}
          onClick={() => onGrade('left')}
        >
          <Arrow d="M19 12H5M11 6l-6 6 6 6" />
          Forgot
        </GradeButton>
        <GradeButton
          look="bg-primary text-on-primary shadow-cta"
          disabled={disabled}
          onClick={() => onGrade('right')}
        >
          Knew it
          <Arrow d="M5 12h14M13 6l6 6-6 6" />
        </GradeButton>
        <GradeButton
          look="bg-surface text-primary shadow-button"
          disabled={disabled}
          onClick={() => onGrade('up')}
        >
          <Arrow d="M12 19V5M6 11l6-6 6 6" />
          Easy
        </GradeButton>
      </div>
      <span className={CAPTION}>
        Swipe left, right or up. No need to flip first.
      </span>
      {props.isNew && (
        <button
          type="button"
          disabled={disabled}
          onClick={props.onKnowIt}
          className="mx-auto min-h-11 px-4 text-[13px] font-bold text-primary"
        >
          I already know this
        </button>
      )}
    </div>
  );
}
