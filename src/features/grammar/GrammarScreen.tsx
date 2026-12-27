import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from 'react-router';
import { TENSES } from '../../domain/conjugation';
import { indexVerbs, searchVerbs, type Verb } from '../../domain/verbs';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { SearchField } from '../../ui/SearchField';
import { TabBar } from '../../ui/TabBar';
import { TOPICS } from './content';
import { SHELL } from './shared';

const MAX_HITS = 50;

function Row({
  to,
  title,
  es,
  subtitle,
}: {
  to: string;
  title: string;
  es?: boolean;
  subtitle: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="flex min-h-[60px] flex-col justify-center gap-px border-b border-line px-4 py-2 last:border-b-0"
    >
      <span
        lang={es ? 'es' : undefined}
        className="text-[17px] font-bold tracking-[-0.01em] text-ink"
      >
        {title}
      </span>
      <span className="text-[13px] text-muted">{subtitle}</span>
    </Link>
  );
}

function List({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-4 mt-5 flex flex-col gap-2">
      <h2 className="px-2 text-[15px] font-extrabold">{title}</h2>
      <div className="rounded-list bg-surface px-1 shadow-button">
        {children}
      </div>
    </section>
  );
}

export function GrammarScreen({ verbs }: { verbs: Verb[] }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('q') ?? '';

  // Same as the Words search: the input keeps its own text, and follows the URL
  // only when the location changes from elsewhere (Back, a tab tap).
  const location = useLocation();
  const navigationType = useNavigationType();
  const [text, setText] = useState(fromUrl);
  const [seenKey, setSeenKey] = useState(location.key);
  if (location.key !== seenKey) {
    setSeenKey(location.key);
    if (navigationType !== 'REPLACE') setText(fromUrl);
  }
  const query = useDeferredValue(text);
  const searching = query.trim() !== '';
  const index = useMemo(
    () => (searching ? indexVerbs(verbs) : []),
    [verbs, searching],
  );
  const hits = useMemo(
    () => searchVerbs(index, query).slice(0, MAX_HITS),
    [index, query],
  );
  const search = params.toString();

  return (
    <main className={SHELL}>
      <HeaderBubble height={182}>
        <h1 className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] text-header-text">
          Grammar
        </h1>
      </HeaderBubble>
      <SearchField
        id="verb-search"
        label="Search verbs"
        placeholder="Verb or form: tener, tuve, to have"
        value={text}
        onChange={(value) => {
          setText(value);
          setParams(value ? { q: value } : {}, { replace: true });
        }}
      />
      {/* Clear of the header bubble, which ends below the search box. */}
      <div className="mt-[44px]">
        {searching ? (
          <div className="mx-4 rounded-list bg-surface px-1 shadow-button">
            {hits.length === 0 ? (
              <p className="px-6 py-10 text-center text-[14px] text-muted">
                No verbs match.
              </p>
            ) : (
              hits.map(({ verb, match }) => (
                <Row
                  key={verb.lemma}
                  to={`/grammar/verbs/${verb.lemma}${search ? `?${search}` : ''}`}
                  title={verb.lemma}
                  es
                  subtitle={
                    <>
                      {verb.word.en[0]}
                      {match && (
                        <span lang="es" className="block">
                          <strong className="text-ink">{match.form}</strong>
                          {`: ${match.labels.join('; ')}`}
                        </span>
                      )}
                    </>
                  }
                />
              ))
            )}
          </div>
        ) : (
          <>
            <Button
              variant="secondary"
              onClick={() => navigate('/grammar/drill')}
              className="mx-6 w-[calc(100%-48px)]"
            >
              Practice verb forms
            </Button>
            <List title="Topics">
              {TOPICS.map((t) => (
                <Row
                  key={t.id}
                  to={`/grammar/topics/${t.id}`}
                  title={t.title}
                  subtitle={t.subtitle}
                />
              ))}
            </List>
            <List title="Tenses">
              {TENSES.map((t) => (
                <Row
                  key={t.id}
                  to={`/grammar/topics/${t.id}`}
                  title={t.name}
                  es
                  subtitle={t.en}
                />
              ))}
            </List>
          </>
        )}
      </div>
      <TabBar />
    </main>
  );
}
