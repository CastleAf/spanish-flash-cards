import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router';
import { useAppData } from '../../app/useAppData';
import { loadVerbs } from '../../data/verbs';
import type { Verb } from '../../domain/verbs';
import { Button } from '../../ui/Button';
import { TabBar } from '../../ui/TabBar';
import { ArticleScreen } from './ArticleScreen';
import { DrillScreen } from './DrillScreen';
import { GrammarScreen } from './GrammarScreen';
import { SHELL } from './shared';
import { VerbScreen } from './VerbScreen';

/** Everything under /grammar. Loaded on demand, and so are the verb tables. */
export default function Grammar() {
  const { words } = useAppData();
  const [verbs, setVerbs] = useState<Verb[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      loadVerbs(words).then(setVerbs, () => {
        setFailed(true);
      }),
    [words],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // A page opened from far down a list starts at its top; Back is left to the browser.
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  if (!verbs)
    return (
      <main className={SHELL}>
        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-[14px] text-muted">
              Couldn't load the verb tables.
            </p>
            <Button
              variant="primary"
              onClick={() => {
                setFailed(false);
                void load();
              }}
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
    <Routes>
      <Route index element={<GrammarScreen verbs={verbs} />} />
      <Route path="verbs/:lemma" element={<VerbScreen verbs={verbs} />} />
      <Route path="topics/:id" element={<ArticleScreen />} />
      <Route path="drill" element={<DrillScreen verbs={verbs} />} />
      <Route path="*" element={<Navigate to="/grammar" replace />} />
    </Routes>
  );
}
