import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import '../features/review/card.css';

const LONG_PRESS_MS = 500;
const UNAVAILABLE_MS = 3000;

export function Speaker(props: {
  label: string;
  url: string;
  className?: string;
  onPlay(url: string, slow: boolean): Promise<void>;
}) {
  const { label, url, onPlay, className = 'bg-primary-soft' } = props;
  const [failed, setFailed] = useState(false);
  const hold = useRef<{ timer: number; slow: boolean } | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (hold.current) clearTimeout(hold.current.timer);
      clearTimeout(hideTimer.current);
    },
    [],
  );

  const play = (slow: boolean) => {
    let result: Promise<void>;
    try {
      result = onPlay(url, slow);
    } catch (err) {
      result = Promise.reject(err);
    }
    result.catch(() => {
      setFailed(true);
      clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(
        () => setFailed(false),
        UNAVAILABLE_MS,
      );
    });
  };

  const down = (e: PointerEvent) => {
    e.stopPropagation();
    if (hold.current) clearTimeout(hold.current.timer);
    const state = { slow: false, timer: 0 };
    state.timer = window.setTimeout(() => {
      state.slow = true;
    }, LONG_PRESS_MS);
    hold.current = state;
  };
  const up = (e: PointerEvent) => {
    e.stopPropagation();
    const state = hold.current;
    if (!state) return;
    clearTimeout(state.timer);
    hold.current = null;
    play(state.slow);
  };
  const cancel = (e: PointerEvent) => {
    e.stopPropagation();
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };

  return (
    // `relative` (no z-index) keeps the speaker above the face's tap button,
    // which comes first in the markup. A z-index would give it its own layer,
    // and WebKit paints that layer through the flipped-away face.
    <span className="relative flex items-center gap-2">
      {failed && (
        <span role="status" className="text-xs font-semibold text-muted">
          Audio unavailable
        </span>
      )}
      <button
        type="button"
        aria-label={label}
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        // Keyboard activation has no pointer events (detail 0): play at 1×.
        onClick={(e: MouseEvent) => {
          if (e.detail === 0) play(false);
        }}
        className={`card-speaker flex size-11 items-center justify-center rounded-full ${className} text-primary transition-transform duration-[160ms] select-none motion-reduce:transition-none active:scale-[.96]`}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 9v6h4l5 4V5L8 9H4z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
        </svg>
      </button>
    </span>
  );
}
