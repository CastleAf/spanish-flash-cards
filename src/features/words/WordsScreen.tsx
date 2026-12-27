import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router';
import { TOPICS, type Topic } from '../../../pipeline/taxonomy';
import { useAppData } from '../../app/useAppData';
import { loadCardMap } from '../../db/words';
import {
  filterWords,
  isLeech,
  NO_FILTER,
  wordStatus,
  type CardMap,
  type StatusFilter,
  type WordFilter,
} from '../../domain/words';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { TAB_BAR_SPACE, TabBar } from '../../ui/TabBar';
import { TOPIC_LABELS } from '../review/labels';
import { WordRow } from './WordRow';

const SHELL = `flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink ${TAB_BAR_SPACE}`;

const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'learning', label: 'Learning' },
  { value: 'known', label: 'Known' },
  { value: 'leech', label: 'Leeches' },
];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

function readFilter(params: URLSearchParams): WordFilter {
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

function Chip({
  label,
  on,
  small,
  onClick,
}: {
  label: string;
  on: boolean;
  small?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="flex h-11 flex-none items-center"
    >
      <span
        className={`flex items-center rounded-full ${
          small ? 'h-8 px-3.5 text-[13px]' : 'h-9 px-4 text-[14px]'
        } ${
          on
            ? 'bg-primary font-bold text-on-primary shadow-cta'
            : 'bg-surface font-semibold text-ink shadow-chip'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

// Back to the list must land where it was left. The browser can't restore the
// scroll while the list is empty, so the last loaded cards render at once
// (and are reloaded behind them), and the scroll is saved per history entry.
let lastLoaded: { db: unknown; cards: CardMap } | null = null;
const scrollByKey = new Map<string, number>();

// Rows render a page at a time: 5,000 at once take seconds on a phone.
const PAGE = 100;
const MIN_ROW_HEIGHT = 60; // WordRow's min-h
/** Enough rows to restore the saved scroll of a history entry. */
const rowsFor = (key: string) =>
  PAGE + Math.ceil((scrollByKey.get(key) ?? 0) / MIN_ROW_HEIGHT);

export default function WordsScreen() {
  const { db, words } = useAppData();
  const [params, setParams] = useSearchParams();
  const [cards, setCards] = useState<CardMap | null>(() =>
    lastLoaded?.db === db ? lastLoaded.cards : null,
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // A newer load (or unmount) cancels this one, so a stale result is dropped.
  useEffect(() => {
    let current = true;
    loadCardMap(db).then(
      (map) => {
        if (!current) return;
        lastLoaded = { db, cards: map };
        setFailed(false);
        setCards(map);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [db, attempt]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const filter = readFilter(params);
  const { status, level, topic } = filter;

  // The input keeps its own text: the router updates the URL in a transition,
  // so a value read back from it lags the keystrokes and React would revert
  // the input. The text follows the URL only when the location changes from
  // elsewhere (Back, Clear filters, a tab tap), never on our own replace.
  const location = useLocation();
  const navigationType = useNavigationType();
  const [text, setText] = useState(filter.query);
  const [seenKey, setSeenKey] = useState(location.key);
  const [limit, setLimit] = useState(() => rowsFor(location.key));
  if (location.key !== seenKey) {
    setSeenKey(location.key);
    setLimit((n) => Math.max(n, rowsFor(location.key)));
    if (navigationType !== 'REPLACE') setText(filter.query);
  }
  // Filtering thousands of rows stays off the keystroke path.
  const query = useDeferredValue(text);

  const ready = cards !== null;
  useLayoutEffect(() => {
    if (!ready) return;
    const y = scrollByKey.get(location.key);
    if (y !== undefined) window.scrollTo(0, y);
    return () => {
      scrollByKey.set(location.key, window.scrollY);
    };
  }, [location.key, ready]);

  const shown = useMemo(
    () =>
      cards ? filterWords(words, cards, { query, status, level, topic }) : [],
    [words, cards, query, status, level, topic],
  );
  const more = useRef<HTMLDivElement>(null);
  const hasMore = shown.length > limit;
  useEffect(() => {
    if (!hasMore) return;
    // Re-created after each page, so it fires again while the end is still near.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setLimit((n) => n + PAGE);
      },
      { rootMargin: '3000px' },
    );
    observer.observe(more.current!);
    return () => observer.disconnect();
  }, [hasMore, limit]);
  const knownCount = useMemo(
    () =>
      cards ? words.filter((w) => wordStatus(w, cards) === 'known').length : 0,
    [words, cards],
  );

  if (!cards)
    return (
      <main className={SHELL}>
        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-[14px] text-muted">
              Couldn't load your progress.
            </p>
            <Button variant="primary" onClick={reload} className="px-8">
              Retry
            </Button>
          </div>
        )}
        <TabBar />
      </main>
    );

  const setParam = (key: string, value: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };
  const search = params.toString();

  return (
    <main className={SHELL}>
      <HeaderBubble height={182}>
        <div className="flex items-baseline justify-between">
          <h1 className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] text-header-text">
            Words
          </h1>
          <span className="text-[14px] font-bold text-header-muted">
            {`${knownCount.toLocaleString('en-GB')} of ${words.length.toLocaleString('en-GB')} known`}
          </span>
        </div>
      </HeaderBubble>
      <div className="relative mx-6 mt-[22px]">
        <label htmlFor="words-search" className="sr-only">
          Search words
        </label>
        <input
          id="words-search"
          type="search"
          aria-label="Search words"
          placeholder="Search Spanish or English"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setParam('q', e.target.value, true);
          }}
          className="h-[52px] w-full rounded-control bg-surface pr-[18px] pl-12 text-[16px] text-ink shadow-raised placeholder:text-muted"
        />
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="pointer-events-none absolute top-[16px] left-[18px] text-primary"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </div>
      <div
        role="group"
        aria-label="Status"
        className="mt-[44px] flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]"
      >
        {STATUS_CHIPS.map((c) => (
          <Chip
            key={c.value}
            label={c.label}
            on={status === c.value}
            onClick={() =>
              setParam('status', c.value === 'all' ? null : c.value)
            }
          />
        ))}
        <label className="relative flex h-11 flex-none items-center">
          <span
            aria-hidden="true"
            className={`flex h-9 items-center rounded-full px-4 text-[14px] ${
              level === 'all'
                ? 'bg-surface font-semibold text-ink shadow-chip'
                : 'bg-primary font-bold text-on-primary shadow-cta'
            }`}
          >
            {level === 'all' ? 'Level' : level} ▾
          </span>
          <select
            aria-label="Level"
            value={level}
            onChange={(e) =>
              setParam(
                'level',
                e.target.value === 'all' ? null : e.target.value,
              )
            }
            className="absolute inset-0 size-full opacity-0"
          >
            <option value="all">All levels</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        role="group"
        aria-label="Topic"
        className="flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]"
      >
        <Chip
          small
          label="All topics"
          on={topic === 'all'}
          onClick={() => setParam('topic', null)}
        />
        {TOPICS.map((t: Topic) => (
          <Chip
            small
            key={t}
            label={TOPIC_LABELS[t]}
            on={topic === t}
            onClick={() => setParam('topic', t)}
          />
        ))}
      </div>
      <div className="mx-4 mt-1.5 rounded-t-list bg-surface px-1 shadow-raised">
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <p className="text-[14px] text-muted">No words match.</p>
            <Button
              variant="secondary"
              onClick={() => setParams(new URLSearchParams())}
              className="px-8"
            >
              Clear filters
            </Button>
          </div>
        ) : (
          shown
            .slice(0, limit)
            .map((w) => (
              <WordRow
                key={w.id}
                word={w}
                status={wordStatus(w, cards)}
                leech={isLeech(w, cards)}
                href={`/words/${w.id}${search ? `?${search}` : ''}`}
              />
            ))
        )}
        {hasMore && <div ref={more} />}
      </div>
      <TabBar />
    </main>
  );
}
