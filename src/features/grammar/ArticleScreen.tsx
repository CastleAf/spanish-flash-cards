import { useNavigate, useParams } from 'react-router';
import { TENSES } from '../../domain/conjugation';
import { BackLink } from '../../ui/BackLink';
import { Button } from '../../ui/Button';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { TabBar } from '../../ui/TabBar';
import { TENSE_PAGES, TOPICS } from './content';
import { Panel, SectionBody, SHELL } from './shared';

/** A topic, or the explanation of a tense. */
export function ArticleScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const topic = TOPICS.find((t) => t.id === id);
  const tense = TENSES.find((t) => t.id === id);
  const sections = topic?.sections ?? (tense && TENSE_PAGES[tense.id]);

  return (
    <main className={SHELL}>
      <HeaderBubble height={182}>
        <div className="-mt-4 flex">
          <BackLink to="/grammar" label="Grammar" />
        </div>
        <h1
          lang={tense && 'es'}
          className="text-[26px] leading-[1.1] font-extrabold tracking-[-0.02em] text-header-text"
        >
          {topic?.title ?? tense?.name ?? 'Grammar'}
        </h1>
        <span className="text-[14px] font-semibold text-header-muted">
          {topic?.subtitle ?? tense?.en}
        </span>
      </HeaderBubble>
      <div className="relative mt-8 flex flex-col gap-3.5 px-4">
        {sections ? (
          sections.map((s) => (
            <Panel key={s.title}>
              <h2 className="text-[15px] font-extrabold">{s.title}</h2>
              <SectionBody {...s} />
            </Panel>
          ))
        ) : (
          <p className="px-2 text-[15px]">This page doesn't exist.</p>
        )}
        {tense && (
          <Button
            variant="secondary"
            onClick={() => navigate(`/grammar/drill?tense=${tense.id}`)}
          >
            Practice this tense
          </Button>
        )}
      </div>
      <TabBar />
    </main>
  );
}
