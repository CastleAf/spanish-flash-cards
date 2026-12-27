import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { clipUrl } from '../../audio/player';
import {
  markWordKnown,
  resetWord,
  setWordSuspended,
  undoEvents,
} from '../../db/actions';
import { loadWordDetail, type WordDetailData } from '../../db/words';
import { cardStatus } from '../../domain/status';
import { studyDayEnd } from '../../domain/studyDay';
import type { CardState, Word } from '../../domain/types';
import {
  isLeech,
  recentAnswers,
  wordStatus,
  type CardMap,
} from '../../domain/words';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { Speaker } from '../../ui/Speaker';
import { TAB_BAR_SPACE, TabBar } from '../../ui/TabBar';
import { posLabel, TOPIC_LABELS } from '../review/labels';
import { SAVE_ERROR } from '../review/useDailySession';
import { STATUS_PILL } from './statusPill';

/** A prefilled GitHub issue: the word only, never the learner's progress. */
const reportUrl = (word: Word) =>
  `https://github.com/CastleAf/spanish-flash-cards/issues/new?${new URLSearchParams(
    {
      title: `Word problem: ${word.lemma}`,
      body: `Word: ${word.id}\nExample: ${word.example.es}\n\nWhat is wrong?\n`,
    },
  )}`;

const SHELL = `flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink ${TAB_BAR_SPACE}`;
const UNDO_MS = 6000;
const DIRECTION_SHORT = { 'es-en': 'ES→EN', 'en-es': 'EN→ES' } as const;
const ACTION_BUTTON =
  'h-12 rounded-control text-[14px] font-bold shadow-button disabled:opacity-50';

function dueLabel(due: Date, now: Date): string {
  const endToday = studyDayEnd(now);
  const endTomorrow = new Date(endToday);
  endTomorrow.setDate(endTomorrow.getDate() + 1);
  if (due < endToday) return 'today';
  if (due < endTomorrow) return 'tomorrow';
  return due.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function progressDetail(
  card: CardState | undefined,
  locked: boolean,
  now: Date,
): string {
  const status = cardStatus(card);
  if (status === 'suspended') return 'Suspended';
  if (!card || status === 'new')
    return locked ? 'Unlocks after Spanish → English is passed' : 'Not started';
  return `Next review ${dueLabel(card.fsrs.dueAt, now)} · ${plural(card.fsrs.reps, 'review')} · ${plural(card.fsrs.lapses, 'lapse')}`;
}

function Detail({
  word,
  detail,
  now,
  reload,
}: {
  word: Word;
  detail: WordDetailData;
  now: Date;
  reload(): Promise<void>;
}) {
  const { ctx, player, words } = useAppData();
  const { search } = useLocation();
  const [note, setNote] = useState<{ text: string; ids: string[] } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const guard = useRef(false);
  const noteTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  const { esEn, enEs, events } = detail;
  const cards: CardMap = useMemo(
    () =>
      new Map([esEn, enEs].filter((c) => !!c).map((c) => [c.id, c] as const)),
    [esEn, enEs],
  );
  const status = wordStatus(word, cards);
  const suspended = !!esEn?.suspended;
  const leech = isLeech(word, cards);

  const onPlay = (url: string, slow: boolean) => player.play(url, { slow });

  const showNote = (next: { text: string; ids: string[] }) => {
    setNote(next);
    noteTimer.current = window.setTimeout(() => setNote(null), UNDO_MS);
  };

  // Synchronous guard: undoEvents checks then writes, so a double tap must not reach it twice.
  // A failed Undo brings its note back (`restore`), so Undo can be tapped again.
  const run = async (
    write: () => Promise<string[]>,
    text: string | null,
    restore?: { text: string; ids: string[] },
  ) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError(false);
    clearTimeout(noteTimer.current);
    setNote(null);
    try {
      const ids = await write();
      // The write is done; a failed refresh is not a save error.
      await reload().catch(() => {});
      if (text) showNote({ text, ids });
    } catch {
      setError(true);
      if (restore) showNote(restore);
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };

  const fem = word.forms?.fem;
  const formParts = [
    word.forms?.plural && (
      <span key="plural">
        Plural: <span lang="es">{word.forms.plural}</span>
      </span>
    ),
    fem && (
      <span key="fem">
        feminine:{' '}
        <span lang="es">{`${word.pos === 'noun' ? 'la ' : ''}${fem}`}</span>
      </span>
    ),
  ].filter(Boolean);
  const lemmas = (word.formOf?.lemmaIds ?? [])
    .map((id) => words.find((w) => w.id === id))
    .filter((w) => !!w);

  // "había" has its own card but is no infinitive, so it has no table.
  const verbs = (word.formOf ? lemmas : [word])
    .filter((w) => w.pos === 'verb')
    .map((w) => w.lemma.replace(/se$/, ''))
    .filter((lemma) => /[aeií]r$/.test(lemma));

  const subtitle = [
    posLabel(word),
    word.cefr,
    ...word.topics.map((t) => TOPIC_LABELS[t]),
  ].join(' · ');
  const answers = recentAnswers(events);
  const pill = STATUS_PILL[status];

  const rows: { name: string; card: CardState | undefined; locked: boolean }[] =
    [
      { name: 'Spanish → English', card: esEn, locked: false },
      { name: 'English → Spanish', card: enEs, locked: !esEn?.passedAt },
    ];

  return (
    <main className={SHELL}>
      <HeaderBubble height={210}>
        <div className="flex items-center justify-between">
          <BackLink to={`/words${search}`} label="Words" />
          <span
            className={`rounded-[13px] px-[11px] py-[5px] text-[12px] font-bold ${pill.look}`}
          >
            {pill.label}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1
              lang="es"
              className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em] text-header-text"
            >
              {word.article && (
                <span className="font-medium text-header-muted">
                  {word.article}
                </span>
              )}
              {word.article ? ' ' : ''}
              {word.lemma}
            </h1>
            <span className="text-[14px] font-semibold text-header-muted">
              {subtitle}
            </span>
          </div>
          {word.audio && (
            <Speaker
              label="Play pronunciation"
              url={clipUrl(word.audio.word)}
              onPlay={onPlay}
              className="bg-surface"
            />
          )}
        </div>
      </HeaderBubble>

      <div className="relative mx-4 mt-4 flex flex-col gap-3.5 rounded-panel bg-surface p-5 shadow-card">
        <div className="flex flex-col gap-0.5">
          <span className="text-[26px] leading-[1.15] font-extrabold tracking-[-0.02em] break-words">
            {word.en.join(', ')}
          </span>
          {word.enNote && (
            <span className="text-[13px] text-muted">{word.enNote}</span>
          )}
          {formParts.length > 0 && (
            <span className="text-[13px] text-muted">
              {formParts.flatMap((part, i) => (i ? [' · ', part] : [part]))}
            </span>
          )}
          {word.formOf && (
            <span className="text-[13px] text-muted">
              {word.formOf.description}{' '}
              {lemmas.map((w, i) => (
                <span key={w.id}>
                  {i > 0 && ', '}
                  <Link
                    to={`/words/${w.id}${search}`}
                    lang="es"
                    className="font-semibold text-primary underline"
                  >
                    {w.lemma}
                  </Link>
                </span>
              ))}
            </span>
          )}
        </div>
        {verbs.map((lemma) => (
          <Link
            key={lemma}
            to={`/grammar/verbs/${lemma}`}
            className="-my-2 flex min-h-11 items-center self-start text-[14px] font-bold text-primary underline"
          >
            Conjugation of&nbsp;<span lang="es">{lemma}</span>
          </Link>
        ))}
        <div className="flex items-start justify-between gap-2.5 rounded-control bg-primary-soft p-4">
          <span className="flex min-w-0 flex-col gap-1">
            <span lang="es" className="text-[16px] leading-[1.4] font-semibold">
              {word.example.es}
            </span>
            <span className="text-[13px] leading-[1.45] text-muted">
              {word.example.en}
            </span>
          </span>
          {word.audio && (
            <Speaker
              label="Play example"
              url={clipUrl(word.audio.example)}
              onPlay={onPlay}
              className="bg-surface"
            />
          )}
        </div>
      </div>

      <section
        aria-label="Progress"
        className="mx-4 mt-3 flex flex-col gap-3 rounded-list bg-surface px-5 py-4 shadow-button"
      >
        <h2 className="text-[15px] font-extrabold">Progress</h2>
        {rows.map((r) => {
          const p = STATUS_PILL[cardStatus(r.card)];
          return (
            <div
              key={r.name}
              data-testid="progress-row"
              className="flex items-start justify-between gap-2.5"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-[14px] font-bold">{r.name}</span>
                <span className="text-[13px] text-muted">
                  {progressDetail(r.card, r.locked, now)}
                </span>
              </span>
              <span
                className={`flex-none rounded-[12px] px-2.5 py-1 text-[12px] font-bold ${p.look}`}
              >
                {p.label}
              </span>
            </div>
          );
        })}
        <div className="h-px bg-line" />
        <h3 className="text-[13px] font-bold text-muted">Recent answers</h3>
        {answers.length === 0 ? (
          <p className="text-[13px]">No answers yet.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-[13px] leading-[1.5]">
            {answers.map((a, i) => (
              <li key={i}>
                {`${new Date(a.at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                })} · ${a.label}${
                  a.direction === 'both'
                    ? ''
                    : ` (${DIRECTION_SHORT[a.direction]})`
                }`}
              </li>
            ))}
          </ul>
        )}
      </section>

      {leech && (
        <p className="mx-6 mt-3 text-[14px] font-semibold text-accent-deep">
          You've forgotten this word 8+ times. Suspend it, or reset it to start
          fresh.
        </p>
      )}

      <div className="mx-4 mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              () => setWordSuspended(ctx, word.id, !suspended, new Date()),
              suspended ? 'Unsuspended.' : 'Suspended.',
            )
          }
          className={`${ACTION_BUTTON} flex-1 bg-surface text-primary`}
        >
          {suspended ? 'Unsuspend' : 'Suspend'}
        </button>
        <button
          type="button"
          disabled={busy || suspended}
          onClick={() => setConfirming(true)}
          className={`${ACTION_BUTTON} flex-1 bg-surface text-accent-deep`}
        >
          Reset
        </button>
        {!esEn?.markedKnown && (
          <button
            type="button"
            disabled={busy || suspended}
            onClick={() =>
              run(
                () => markWordKnown(ctx, word.id, 'manual', new Date()),
                'Marked as known.',
              )
            }
            className={`${ACTION_BUTTON} flex-1 bg-primary text-on-primary shadow-cta`}
          >
            Mark known
          </button>
        )}
      </div>
      {suspended && (
        <p className="mx-6 mt-2 text-[13px] text-muted">Unsuspend first</p>
      )}

      {error && (
        <p role="alert" className="mx-6 mt-3 text-[14px] text-accent-deep">
          {SAVE_ERROR}
        </p>
      )}
      {note && (
        <p
          role="status"
          className="mx-6 mt-3 flex items-center justify-between gap-3 text-[14px]"
        >
          <span>{note.text}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => undoEvents(ctx, note.ids, new Date()), null, note)
            }
            className="h-11 rounded-control px-4 text-[14px] font-bold text-primary disabled:opacity-50"
          >
            Undo
          </button>
        </p>
      )}

      <a
        href={reportUrl(word)}
        target="_blank"
        rel="noreferrer"
        className="mx-auto mt-1 flex h-11 items-center px-4 text-[13px] font-semibold text-primary underline"
      >
        Report a problem
      </a>

      <ConfirmDialog
        open={confirming}
        title="Reset this word?"
        body="Its progress in both directions starts again from new."
        confirmLabel="Reset"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void run(() => resetWord(ctx, word.id, new Date()), 'Reset.');
        }}
      />
      <TabBar />
    </main>
  );
}

export default function WordDetailScreen() {
  const { db, words } = useAppData();
  const { id } = useParams();
  const { search } = useLocation();
  const word = useMemo(() => words.find((w) => w.id === id), [words, id]);
  const [loaded, setLoaded] = useState<{
    wordId: string;
    data: WordDetailData;
    at: Date;
  } | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const current = useRef(id);
  useEffect(() => {
    current.current = id;
  });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Results for a word the screen has since moved away from are dropped.
  const reload = useCallback(async () => {
    if (!word) return;
    const data = await loadWordDetail(db, word.id);
    if (alive.current && current.current === word.id) {
      setFailedFor(null);
      setLoaded({ wordId: word.id, data, at: new Date() });
    }
  }, [db, word]);

  useEffect(() => {
    const wordId = word?.id;
    reload().catch(() => {
      if (alive.current && wordId && current.current === wordId)
        setFailedFor(wordId);
    });
  }, [reload, word]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  if (!word)
    return (
      <main className={SHELL}>
        <HeaderBubble height={176}>
          <BackLink to={`/words${search}`} label="Words" />
        </HeaderBubble>
        <p className="mx-6 mt-8 text-[15px]">
          This word isn't in the word list.
        </p>
        <TabBar />
      </main>
    );

  const detail = loaded?.wordId === word.id ? loaded : null;
  const failed = failedFor === word.id;

  if (!detail)
    return (
      <main className={SHELL}>
        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-[14px] text-muted">
              Couldn't load your progress.
            </p>
            <Button
              variant="primary"
              onClick={() => reload().catch(() => setFailedFor(word.id))}
              className="px-8"
            >
              Retry
            </Button>
          </div>
        )}
        <TabBar />
      </main>
    );

  return (
    <Detail
      key={word.id}
      word={word}
      detail={detail.data}
      now={detail.at}
      reload={reload}
    />
  );
}
