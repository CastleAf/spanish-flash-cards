import type { ReactNode } from 'react';
import { HeaderBubble } from '../../ui/HeaderBubble';

const ICON_BUTTON =
  'flex size-11 items-center justify-center rounded-full text-header-text transition-transform duration-[160ms] active:scale-[.96] disabled:opacity-40 motion-reduce:transition-none';

function Icon({ size, paths }: { size: number; paths: string[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Endless: "N done" and no bar. Otherwise "N of M": N = doneToday + 1, M = doneToday + queue length; the bar is at doneToday / M. */
export function ReviewHeader(props: {
  doneToday: number;
  remaining: number;
  canUndo: boolean;
  onBack(): void;
  onUndo(): void;
  title?: string;
  endless?: boolean;
  /** Between the back and undo buttons. */
  control?: ReactNode;
  backLabel?: string;
  undoLabel?: string;
}) {
  const total = props.doneToday + props.remaining;
  const n = Math.min(props.doneToday + 1, total);
  return (
    <HeaderBubble height={176}>
      <div className="-mx-4 -mt-8 flex items-center justify-between">
        <button
          type="button"
          aria-label={props.backLabel ?? 'End session'}
          onClick={props.onBack}
          className={ICON_BUTTON}
        >
          <Icon size={22} paths={['M19 12H5M11 6l-6 6 6 6']} />
        </button>
        {props.control}
        <button
          type="button"
          aria-label={props.undoLabel ?? 'Undo last grade'}
          disabled={!props.canUndo}
          onClick={props.onUndo}
          className={ICON_BUTTON}
        >
          <Icon
            size={21}
            paths={['M9 7L4 12l5 5', 'M4 12h10a6 6 0 0 1 0 12h-2']}
          />
        </button>
      </div>
      <div className="flex flex-col gap-3 pt-0.5">
        <div className="flex items-baseline justify-between">
          <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-header-text">
            {props.title ?? 'Daily review'}
          </h1>
          {total > 0 && (
            <span className="text-[14px] font-bold text-header-muted">
              {props.endless ? `${props.doneToday} done` : `${n} of ${total}`}
            </span>
          )}
        </div>
        {!props.endless && (
          <span
            aria-hidden="true"
            className="block h-1.5 rounded-full bg-header-track"
          >
            <span
              className="block h-1.5 rounded-full bg-accent transition-[width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
              style={{
                width: total > 0 ? `${(props.doneToday / total) * 100}%` : 0,
              }}
            />
          </span>
        )}
      </div>
    </HeaderBubble>
  );
}
