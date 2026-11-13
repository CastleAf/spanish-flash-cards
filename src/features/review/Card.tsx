import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent } from 'react';
import { clipUrl } from '../../audio/player';
import type { QueueItem } from '../../domain/session';
import { posLabel, TOPIC_LABELS } from './labels';
import { useSwipe, type SwipeDir } from './swipe';
import './card.css';

export type CardExit = SwipeDir | null;

const LONG_PRESS_MS = 500;
const UNAVAILABLE_MS = 3000;
const EXIT_TRANSITION =
  'transform 330ms cubic-bezier(.5,0,.75,0), opacity 300ms ease';
const EXIT_STYLE: Record<SwipeDir, CSSProperties> = {
  right: { transform: 'translateX(125%) rotate(9deg)' },
  left: { transform: 'translateX(-125%) rotate(-9deg)' },
  up: { transform: 'translateY(-110%)' },
};

const CHIP = 'rounded-full px-3 py-1.5 text-[13px] font-bold';

function Speaker(props: {
  label: string;
  url: string;
  onPlay(url: string, slow: boolean): Promise<void>;
}) {
  const { label, url, onPlay } = props;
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
        className="card-speaker flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform duration-[160ms] select-none motion-reduce:transition-none active:scale-[.96]"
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

export function Card(props: {
  item: QueueItem;
  flipped: boolean;
  exit: CardExit;
  frontHint: string;
  allowUp: boolean;
  disabled: boolean;
  onFlip(): void;
  onSwipe(dir: SwipeDir): void;
  onPlay(url: string, slow: boolean): Promise<void>;
}) {
  const { item, flipped, exit, frontHint, onFlip, onPlay } = props;
  const { word, direction } = item;
  const swipe = useSwipe({
    allowUp: props.allowUp,
    disabled: props.disabled,
    onSwipe: props.onSwipe,
    onTap: onFlip,
  });

  const wordSpeaker = word.audio ? (
    <Speaker
      label="Play pronunciation"
      url={clipUrl(word.audio.word)}
      onPlay={onPlay}
    />
  ) : null;

  const translations = (size: string) => (
    <>
      <span
        className={`${size} leading-[1.1] font-extrabold tracking-[-0.02em] break-words`}
      >
        {word.en.join(', ')}
      </span>
      {word.enNote && <span className="text-sm text-muted">{word.enNote}</span>}
    </>
  );

  const fem = word.forms?.fem;
  const spanishLine =
    (word.article ? `${word.article} ${word.lemma}` : word.lemma) +
    (fem ? ` / ${word.pos === 'noun' ? 'la ' : ''}${fem}` : '');

  const levelChip = (
    <span className={`${CHIP} bg-accent-soft text-accent-deep`}>
      {word.cefr}
    </span>
  );

  const moverStyle: CSSProperties = exit
    ? {
        ...swipe.style,
        ...EXIT_STYLE[exit],
        opacity: 0,
        transition: EXIT_TRANSITION,
      }
    : swipe.style;

  const tapTarget = (label: string) => (
    <button
      type="button"
      aria-label={label}
      // Pointer taps are handled by the swipe hook; click only fires for the keyboard.
      onClick={(e) => {
        if (e.detail === 0 && !props.disabled) onFlip();
      }}
      className="absolute inset-0 size-full rounded-card"
    />
  );

  const faceClass =
    'card-face box-border flex flex-col rounded-card bg-surface p-[clamp(16px,5cqh,22px)] shadow-card';

  return (
    // Fills its container; the card takes clamp(300px, that height, 460px), centred.
    <div className="card-scene flex h-full flex-col justify-center px-6">
      <div
        data-testid="card-mover"
        className="card-mover relative h-[clamp(300px,100%,460px)] shrink-0 select-none"
        style={moverStyle}
        {...swipe.bind}
      >
        <div className="card-flip" data-flipped={flipped}>
          <div
            data-testid="face-front"
            className={faceClass}
            aria-hidden={flipped}
            inert={flipped}
          >
            {tapTarget('Reveal the answer')}
            <div className="flex items-center justify-between">
              {levelChip}
              {direction === 'es-en' && wordSpeaker}
            </div>
            {direction === 'es-en' ? (
              <div
                lang="es"
                className="flex flex-1 flex-col items-center justify-center gap-1 text-center"
              >
                {word.article && (
                  <span className="text-xl font-medium text-muted">
                    {word.article}
                  </span>
                )}
                <span className="text-5xl leading-[1.05] font-extrabold tracking-[-0.03em]">
                  {word.lemma}
                </span>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
                {translations('text-4xl')}
              </div>
            )}
            <span className="text-center text-[13px] font-semibold text-muted">
              {frontHint}
            </span>
          </div>

          <div
            data-testid="face-back"
            className={`${faceClass} card-face-back gap-[clamp(6px,calc(8.4cqh-18px),18px)]`}
            aria-hidden={!flipped}
            inert={!flipped}
          >
            {tapTarget('Show the Spanish side')}
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1 pt-1">
                <span className="text-sm font-semibold text-muted">
                  <span lang="es">{spanishLine}</span> · {posLabel(word)}
                </span>
                {translations(
                  'text-[length:clamp(22px,calc(10.8cqh-10.4px),36px)] line-clamp-3',
                )}
                {word.formOf && (
                  <span className="text-sm text-muted">
                    {word.formOf.description}
                  </span>
                )}
              </div>
              {direction === 'en-es' && wordSpeaker}
            </div>
            <div className="flex items-start justify-between gap-2 rounded-control bg-primary-soft p-[clamp(12px,3.7cqh,16px)]">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span
                  lang="es"
                  className="line-clamp-3 text-[length:clamp(15px,4cqh,17px)] leading-[1.4] font-semibold break-words"
                >
                  {word.example.es}
                </span>
                <span className="line-clamp-3 text-[length:clamp(12px,3.3cqh,14px)] leading-[1.45] break-words text-muted">
                  {word.example.en}
                </span>
              </div>
              {word.audio && (
                <Speaker
                  label="Play example"
                  url={clipUrl(word.audio.example)}
                  onPlay={onPlay}
                />
              )}
            </div>
            <div className="flex-1" />
            <div className="card-chips flex gap-1.5">
              {levelChip}
              {word.topics[0] && (
                <span className="rounded-full border border-line px-3 py-[5px] text-[13px] font-semibold text-muted">
                  {TOPIC_LABELS[word.topics[0]]}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
