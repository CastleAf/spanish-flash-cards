import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppData } from '../../app/useAppData';
import { alternatives, TENSES } from '../../domain/conjugation';
import {
  checkForm,
  drillRound,
  type DrillQuestion,
  type Verb,
} from '../../domain/verbs';
import type { Verdict } from '../../domain/answers';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { AnswerForm } from '../review/AnswerForm';

// Without a chosen verb, drills use this many of the most common ones.
const COMMON = 100;
const ALL = 'all';

const show = (q: DrillQuestion) => alternatives(q.answer).join(' / ');

/** Practice only: nothing is scheduled or logged. `?tense=` picks a tense or all of them, `?verb=` one verb. */
export function DrillScreen({ verbs }: { verbs: Verb[] }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [round, setRound] = useState(0);
  const lemma = params.get('verb');
  const picked = params.get('tense');
  const tense =
    picked === ALL
      ? ALL
      : (TENSES.find((t) => t.id === picked)?.id ?? 'presente');

  return (
    <main className="flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+30px)] pl-[env(safe-area-inset-left)] text-ink">
      <HeaderBubble height={112}>
        <div className="-mx-4 -mt-8 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="End practice"
            onClick={() =>
              navigate(lemma ? `/grammar/verbs/${lemma}` : '/grammar')
            }
            className="flex size-11 items-center justify-center text-header-text"
          >
            <svg
              width={22}
              height={22}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </button>
          <label className="relative flex h-11 min-w-0 items-center">
            <span
              aria-hidden="true"
              className="truncate rounded-full bg-header-track px-4 py-1.5 text-[14px] font-bold text-header-text"
            >
              {TENSES.find((t) => t.id === tense)?.name ?? 'All tenses'} ▾
            </span>
            <select
              aria-label="Tense"
              value={tense}
              onChange={(e) => {
                const next = new URLSearchParams(params);
                next.set('tense', e.target.value);
                setParams(next, { replace: true });
              }}
              className="absolute inset-0 size-full opacity-0"
            >
              <option value={ALL}>All tenses</option>
              {TENSES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <span className="size-11" />
        </div>
      </HeaderBubble>
      <Round
        key={`${tense}-${lemma}-${round}`}
        verbs={verbs}
        lemma={lemma}
        tense={tense}
        onAgain={() => setRound((n) => n + 1)}
      />
    </main>
  );
}

function Round({
  verbs,
  lemma,
  tense,
  onAgain,
}: {
  verbs: Verb[];
  lemma: string | null;
  tense: string;
  onAgain(): void;
}) {
  const { settings } = useAppData();
  const [questions] = useState(() => {
    const haber = verbs.find((v) => v.lemma === 'haber');
    if (!haber) return [];
    return drillRound(
      lemma ? verbs.filter((v) => v.lemma === lemma) : verbs.slice(0, COMMON),
      haber.table,
      TENSES.filter((t) => tense === ALL || t.id === tense),
      Math.random,
    );
  });
  const [at, setAt] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [missed, setMissed] = useState<DrillQuestion[]>([]);
  const q = questions[at];

  if (!q)
    return (
      <div className="mx-6 mt-[68px] flex flex-col gap-4">
        <section className="flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card">
          <h1 className="text-center text-[20px] font-bold">
            {questions.length === 0
              ? 'No forms to practice here.'
              : `${questions.length - missed.length} of ${questions.length} right`}
          </h1>
          {missed.length > 0 && (
            <ul className="flex flex-col gap-2">
              {missed.map((m) => (
                <li key={`${m.verb.lemma}-${m.tense.id}-${m.person}`} lang="es">
                  <span className="block text-[16px] font-bold">{show(m)}</span>
                  <span className="text-[13px] text-muted">
                    {`${m.verb.lemma} · ${m.tense.name} · ${m.person}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        {questions.length > 0 && (
          <Button variant="primary" onClick={onAgain}>
            Practice again
          </Button>
        )}
      </div>
    );

  const answer = (next: Verdict) => {
    setVerdict(next);
    if (next === 'wrong') setMissed((m) => [...m, q]);
  };
  const prompt = (
    <div className="flex flex-col gap-1 text-center">
      <span className="text-[13px] font-bold text-muted">
        {`${at + 1} of ${questions.length}`}
      </span>
      <h1
        lang="es"
        className="text-[26px] leading-[1.15] font-extrabold tracking-[-0.02em] break-words"
      >
        {q.verb.lemma}
      </h1>
      <span className="text-[13px] text-muted">{q.verb.word.en[0]}</span>
      <span lang="es" className="text-[16px] font-bold text-primary">
        {q.person}
      </span>
      <span lang="es" className="text-[14px] text-muted">
        {q.tense.name}
      </span>
    </div>
  );

  return (
    <div className="mt-[68px]">
      {verdict ? (
        <div className="mx-6 flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card">
          {prompt}
          <p role="status" className="flex flex-col gap-1 text-center">
            <span
              className={`text-[15px] font-bold ${verdict === 'wrong' ? 'text-accent-deep' : 'text-primary'}`}
            >
              {verdict === 'wrong'
                ? 'Not quite. The answer is:'
                : verdict === 'accent'
                  ? 'Right, but mind the accent:'
                  : 'Correct'}
            </span>
            <span lang="es" className="text-[22px] font-extrabold">
              {show(q)}
            </span>
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setVerdict(null);
              setAt((n) => n + 1);
            }}
            className="h-[52px] rounded-control bg-primary text-[16px] font-bold text-on-primary shadow-cta"
          >
            Next
          </button>
        </div>
      ) : (
        <AnswerForm
          key={at}
          onSubmit={(typed) =>
            answer(checkForm(typed, q, settings.strictAccents))
          }
          onGiveUp={() => answer('wrong')}
        >
          {prompt}
        </AnswerForm>
      )}
    </div>
  );
}
