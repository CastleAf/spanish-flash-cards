import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  alternatives,
  personLabels,
  regularTable,
  tenseForms,
  TENSES,
  type VerbTable,
} from '../../domain/conjugation';
import type { Verb } from '../../domain/verbs';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { TabBar } from '../../ui/TabBar';
import { TENSE_PAGES } from './content';
import { Panel, SectionBody, SHELL } from './shared';

const MOODS = [...new Set(TENSES.map((t) => t.mood))];

/** A form, one alternative per line; those that break the regular pattern stand out. */
function Cell({ cell, regular }: { cell: string; regular: string }) {
  if (!cell) return <span aria-label="no form">–</span>;
  const expected = alternatives(regular);
  return alternatives(cell).map((form) => (
    <span
      key={form}
      lang="es"
      className={`block font-bold ${expected.includes(form) ? '' : 'text-accent-deep'}`}
    >
      {form}
      {!expected.includes(form) && (
        <span lang="en" className="sr-only">
          {' (irregular)'}
        </span>
      )}
    </span>
  ));
}

function Tables({ verb, haber }: { verb: Verb; haber: VerbTable }) {
  const regular = regularTable(verb.lemma);
  return MOODS.map((mood) => (
    <div key={mood} className="flex flex-col gap-3.5">
      <h2 className="mt-2 px-2 text-[18px] font-extrabold">{mood}</h2>
      {TENSES.filter((t) => t.mood === mood).map((tense) => {
        const forms = tenseForms(verb.table, haber, tense.id);
        const expected = tenseForms(regular, haber, tense.id);
        return (
          <Panel key={tense.id}>
            <h3 className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span lang="es" className="text-[16px] font-extrabold">
                {tense.name}
              </span>
              <span className="text-[13px] text-muted">{tense.en}</span>
            </h3>
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-bold text-primary">
                When and how to use it
                <span
                  aria-hidden="true"
                  className="ml-1.5 group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>
              <div className="flex flex-col gap-2.5 pb-2">
                {TENSE_PAGES[tense.id].map((s) => (
                  <SectionBody key={s.title} {...s} />
                ))}
              </div>
            </details>
            <table
              aria-label={tense.name}
              className="w-full text-left text-[15px]"
            >
              <tbody>
                {personLabels(tense.id).map(
                  (person, i) =>
                    person && (
                      <tr key={person} className="border-t border-line">
                        <th
                          scope="row"
                          lang="es"
                          className="w-[42%] py-2 pr-2 align-top text-[13px] font-semibold text-muted"
                        >
                          {person}
                        </th>
                        <td className="py-2 align-top">
                          <Cell cell={forms[i]!} regular={expected[i]!} />
                        </td>
                      </tr>
                    ),
                )}
              </tbody>
            </table>
          </Panel>
        );
      })}
    </div>
  ));
}

export function VerbScreen({ verbs }: { verbs: Verb[] }) {
  const { lemma } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const verb = verbs.find((v) => v.lemma === lemma);
  const haber = verbs.find((v) => v.lemma === 'haber');
  const back = (
    <div className="-mt-4 flex">
      <BackLink to={`/grammar${search}`} label="Grammar" />
    </div>
  );

  if (!verb || !haber)
    return (
      <main className={SHELL}>
        <HeaderBubble height={176}>{back}</HeaderBubble>
        <p className="mx-6 mt-20 text-[15px]">
          There is no table for this verb.
        </p>
        <TabBar />
      </main>
    );

  const regular = regularTable(verb.lemma);
  return (
    <main className={SHELL}>
      <HeaderBubble height={182}>
        {back}
        <h1
          lang="es"
          className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em] text-header-text"
        >
          {verb.lemma}
        </h1>
        <span className="text-[14px] font-semibold text-header-muted">
          {verb.word.en.join(', ')}
        </span>
      </HeaderBubble>
      <div className="relative mt-8 flex flex-col gap-3.5 px-4">
        <Panel>
          <table className="w-full text-left text-[15px]">
            <tbody>
              {(['gerund', 'participle'] as const).map((part) => (
                <tr key={part}>
                  <th
                    scope="row"
                    className="w-[42%] py-1 align-top text-[13px] font-semibold text-muted"
                  >
                    {part === 'gerund' ? 'Gerund' : 'Participle'}
                  </th>
                  <td className="py-1 align-top">
                    <Cell cell={verb.table[part]} regular={regular[part]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[13px] text-muted">
            Forms in <strong className="text-accent-deep">this color</strong>{' '}
            don't follow the regular pattern.
          </p>
          <Link
            to={`/words/${verb.word.id}`}
            className="flex min-h-11 items-center self-start text-[14px] font-bold text-primary underline"
          >
            Word page
          </Link>
        </Panel>
        <Button
          variant="secondary"
          onClick={() => navigate(`/grammar/drill?verb=${verb.lemma}`)}
        >
          Practice this verb
        </Button>
        <Tables verb={verb} haber={haber.table} />
      </div>
      <TabBar />
    </main>
  );
}
