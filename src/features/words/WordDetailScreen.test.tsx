import 'fake-indexeddb/auto';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import WordDetailScreen from './WordDetailScreen';
import { AppDataProvider } from '../../app/AppDataProvider';
import type { AppData } from '../../app/appData';
import {
  gradeCard,
  markWordKnown,
  resetWord,
  setWordSuspended,
} from '../../db/actions';
import { makeCard, makeWord } from '../../test/fixtures';
import { testAppData } from '../../test/appData';

const NOW = new Date('2026-11-13T10:00:00Z');

const WORDS = [
  makeWord('perro', 1, {
    id: 'perro-n',
    article: 'el',
    gender: 'm',
    cefr: 'A1',
    topics: ['animals', 'home'],
    en: ['dog', 'hound'],
    enNote: 'the animal',
    forms: { plural: 'perros', fem: 'perra' },
    example: { es: 'El perro ladra.', en: 'The dog barks.' },
    audio: { word: 'perro.mp3', example: 'perro-ex.mp3' },
  }),
  makeWord('comí', 2, {
    id: 'comi-v',
    pos: 'verb',
    en: ['I ate'],
    formOf: { lemmaIds: ['comer-v', 'gone-v'], description: 'past tense of' },
  }),
  makeWord('comer', 3, { id: 'comer-v', pos: 'verb', en: ['to eat'] }),
];

function Probe() {
  const l = useLocation();
  return <p data-testid="loc">{l.pathname + l.search}</p>;
}

function renderDetail(data: AppData, at = '/words/perro-n?q=pe&status=new') {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/words/:id" element={<WordDetailScreen />} />
          <Route path="/words" element={<p>list</p>} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </AppDataProvider>,
  );
}

const grade = (data: AppData, rating: 'good' | 'again', at = NOW) =>
  gradeCard(
    data.ctx,
    {
      wordId: 'perro-n',
      direction: 'es-en',
      rating,
      mode: 'daily',
      answerMs: 900,
    },
    at,
  );

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('shows every field, both speakers, and per-direction progress lines', async () => {
  const data = await testAppData({ words: WORDS });
  await grade(data, 'good');
  await grade(data, 'again', new Date('2026-11-13T10:05:00Z'));
  renderDetail(data);
  const h1 = await screen.findByRole('heading', { level: 1 });
  expect(h1).toHaveTextContent('el perro');
  expect(h1).toHaveAttribute('lang', 'es');
  expect(
    screen.getByText('noun, masculine · A1 · Animals · Home'),
  ).toBeInTheDocument();
  expect(screen.getByText('dog, hound')).toBeInTheDocument();
  expect(screen.getByText('the animal')).toBeInTheDocument();
  const forms = screen.getByText(/Plural:/).parentElement!;
  expect(forms).toHaveTextContent('Plural: perros · feminine: la perra');
  expect(within(forms).getByText('perros')).toHaveAttribute('lang', 'es');
  expect(within(forms).getByText('la perra')).toHaveAttribute('lang', 'es');
  expect(screen.getByText('El perro ladra.')).toHaveAttribute('lang', 'es');
  expect(screen.getByText('The dog barks.')).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Play pronunciation' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Play example' }),
  ).toBeInTheDocument();
  const rows = screen.getAllByTestId('progress-row');
  expect(rows).toHaveLength(2);
  expect(within(rows[0]!).getByText('Spanish → English')).toBeInTheDocument();
  expect(within(rows[0]!).getByText('Learning')).toBeInTheDocument();
  expect(
    within(rows[0]!).getByText(/^Next review .* · 2 reviews · 1 lapse$/),
  ).toBeInTheDocument();
  expect(within(rows[1]!).getByText('English → Spanish')).toBeInTheDocument();
  expect(within(rows[1]!).getByText('New')).toBeInTheDocument();
  expect(within(rows[1]!).getByText('Not started')).toBeInTheDocument();
});

it('a fresh word is Not started one way and locked the other', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  const rows = await screen.findAllByTestId('progress-row');
  expect(within(rows[0]!).getByText('Not started')).toBeInTheDocument();
  expect(
    within(rows[1]!).getByText('Unlocks after Spanish → English is passed'),
  ).toBeInTheDocument();
});

it('a due date in the past reads today, and a later one is a dated weekday', async () => {
  const data = await testAppData({ words: WORDS });
  await data.db.cards.put(
    makeCard({ wordId: 'perro-n', state: 2, dueAt: new Date(2000, 0, 1) }),
  );
  renderDetail(data);
  expect(await screen.findByText(/^Next review today ·/)).toBeInTheDocument();
  cleanup();
  const later = new Date();
  later.setDate(later.getDate() + 5);
  await data.db.cards.put(
    makeCard({ wordId: 'perro-n', state: 2, dueAt: later }),
  );
  renderDetail(data);
  const label = later.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  expect(
    await screen.findByText(new RegExp(`^Next review ${label} ·`)),
  ).toBeInTheDocument();
});

it('shows the form description with links to lemmas that exist', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data, '/words/comi-v?q=c');
  await screen.findByText(/past tense of/);
  const link = screen.getByRole('link', { name: 'comer' });
  expect(link).toHaveAttribute('href', '/words/comer-v?q=c');
  expect(screen.queryByText('gone-v')).toBeNull();
});

function renderWithLinks(data: AppData) {
  return render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={['/words/comi-v']}>
        <Routes>
          <Route path="/words/:id" element={<WordDetailScreen />} />
        </Routes>
      </MemoryRouter>
    </AppDataProvider>,
  );
}

it('following a lemma link shows the new word, not the old note or progress', async () => {
  const data = await testAppData({ words: WORDS });
  await gradeCard(
    data.ctx,
    {
      wordId: 'comer-v',
      direction: 'es-en',
      rating: 'good',
      mode: 'daily',
      answerMs: 900,
    },
    NOW,
  );
  renderWithLinks(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark known' }));
  expect(await screen.findByText('Marked as known.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'comer' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'comer' }),
  ).toBeInTheDocument();
  const rows = await screen.findAllByTestId('progress-row');
  expect(within(rows[0]!).getByText('Learning')).toBeInTheDocument();
  expect(screen.queryByText('Marked as known.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
});

it('a failed load on the next word shows the error, not the old data', async () => {
  const data = await testAppData({ words: WORDS });
  renderWithLinks(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark known' }));
  await screen.findByText('Marked as known.');
  vi.spyOn(data.db, 'transaction').mockRejectedValueOnce(new Error('boom'));
  fireEvent.click(screen.getByRole('link', { name: 'comer' }));
  expect(
    await screen.findByText("Couldn't load your progress."),
  ).toBeInTheDocument();
  expect(screen.queryByTestId('progress-row')).toBeNull();
  expect(screen.queryByText('Marked as known.')).toBeNull();
});

it('recent answers list, or "No answers yet."', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  expect(await screen.findByText('No answers yet.')).toBeInTheDocument();
  cleanup();
  await grade(data, 'good');
  await grade(data, 'again', new Date('2026-11-13T10:05:00Z'));
  await markWordKnown(
    data.ctx,
    'perro-n',
    'manual',
    new Date('2026-11-14T09:00:00Z'),
  );
  renderDetail(data);
  const items = await screen.findAllByRole('listitem');
  expect(items.map((li) => li.textContent)).toEqual([
    '14 Nov · Marked known',
    '13 Nov · Forgot (ES→EN)',
    '13 Nov · Knew it (ES→EN)',
  ]);
  expect(screen.queryByText('No answers yet.')).toBeNull();
});

it('Mark known → note with Undo; Undo restores the previous state', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark known' }));
  expect(await screen.findByText('Marked as known.')).toBeInTheDocument();
  expect(screen.getAllByText('Known').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Mark known' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() =>
    expect(screen.queryByText('Marked as known.')).toBeNull(),
  );
  expect(
    await screen.findByRole('button', { name: 'Mark known' }),
  ).toBeInTheDocument();
  expect(screen.queryByText('Known')).toBeNull();
});

it('the Undo note disappears after 6 seconds', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  const btn = await screen.findByRole('button', { name: 'Suspend' });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  fireEvent.click(btn);
  await vi.waitFor(() =>
    expect(screen.getByText('Suspended.')).toBeInTheDocument(),
  );
  await act(async () => {
    vi.advanceTimersByTime(6000);
  });
  expect(screen.queryByText('Suspended.')).toBeNull();
});

it('Reset asks first; Cancel writes nothing', async () => {
  const data = await testAppData({ words: WORDS });
  await grade(data, 'good');
  renderDetail(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Reset' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(within(dialog).getByText('Reset this word?')).toBeInTheDocument();
  expect(
    within(dialog).getByText(
      'Its progress in both directions starts again from new.',
    ),
  ).toBeInTheDocument();
  const before = await data.db.events.count();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await data.db.events.count()).toBe(before);
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await data.db.events.count()).toBe(before);
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Reset',
    }),
  );
  expect(await screen.findByText('Reset.')).toBeInTheDocument();
  expect(await data.db.events.count()).toBe(before + 2);
});

it('a suspended word offers only Unsuspend', async () => {
  const data = await testAppData({ words: WORDS });
  await setWordSuspended(data.ctx, 'perro-n', true, NOW);
  renderDetail(data);
  const unsuspend = await screen.findByRole('button', { name: 'Unsuspend' });
  expect(unsuspend).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Mark known' })).toBeDisabled();
  expect(screen.getByText('Unsuspend first')).toBeInTheDocument();
  fireEvent.click(unsuspend);
  expect(await screen.findByText('Unsuspended.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
});

it('a leech shows the warning and Suspend', async () => {
  const data = await testAppData({ words: WORDS });
  const card = makeCard({
    wordId: 'perro-n',
    state: 2,
    dueAt: NOW,
    scheduledDays: 3,
  });
  await data.db.cards.put({ ...card, leech: true });
  renderDetail(data);
  expect(
    await screen.findByText(
      "You've forgotten this word 8+ times. Suspend it, or reset it to start fresh.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Suspend' })).toBeEnabled();
});

it('no leech warning for an ordinary word', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  await screen.findByRole('button', { name: 'Suspend' });
  expect(screen.queryByText(/forgotten this word/)).toBeNull();
});

it('double tap writes one action', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  const btn = await screen.findByRole('button', { name: 'Mark known' });
  act(() => {
    btn.click();
    btn.click();
  });
  await screen.findByText('Marked as known.');
  expect(
    (await data.db.events.toArray()).filter((e) => e.kind === 'mark-known')
      .length,
  ).toBe(2);
});

it('double tap on Undo undoes once', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark known' }));
  const undo = await screen.findByRole('button', { name: 'Undo' });
  act(() => {
    undo.click();
    undo.click();
  });
  await screen.findByRole('button', { name: 'Mark known' });
  expect(
    (await data.db.events.toArray()).filter((e) => e.kind === 'undo').length,
  ).toBe(2);
});

it('a failed write shows the save error and leaves the buttons usable', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  const btn = await screen.findByRole('button', { name: 'Suspend' });
  vi.spyOn(data.db, 'transaction').mockRejectedValueOnce(new Error('boom'));
  fireEvent.click(btn);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    "Couldn't save. Try again.",
  );
  expect(screen.getByRole('button', { name: 'Suspend' })).toBeEnabled();
});

it('a failed Undo shows the save error and keeps Undo, which works when tapped again', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark known' }));
  await screen.findByText('Marked as known.');
  vi.spyOn(data.db, 'transaction').mockRejectedValueOnce(new Error('boom'));
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    "Couldn't save. Try again.",
  );
  expect(screen.getByText('Marked as known.')).toBeInTheDocument();
  const undo = screen.getByRole('button', { name: 'Undo' });
  await waitFor(() => expect(undo).toBeEnabled());
  fireEvent.click(undo);
  expect(
    await screen.findByRole('button', { name: 'Mark known' }),
  ).toBeInTheDocument();
  expect(screen.queryByText('Marked as known.')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('an unknown id shows "This word isn\'t in the word list." (Review Focus 2)', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data, '/words/retired-n?q=x');
  expect(
    await screen.findByText("This word isn't in the word list."),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to words' })).toHaveAttribute(
    'href',
    '/words?q=x',
  );
});

it('Back returns to /words with the same search params', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  fireEvent.click(await screen.findByRole('link', { name: 'Back to words' }));
  expect(await screen.findByText('list')).toBeInTheDocument();
  expect(screen.getByTestId('loc').textContent).toBe('/words?q=pe&status=new');
});

it('a reset word reads New again', async () => {
  const data = await testAppData({ words: WORDS });
  await grade(data, 'good');
  await resetWord(data.ctx, 'perro-n', new Date('2026-11-13T11:00:00Z'));
  renderDetail(data);
  const rows = await screen.findAllByTestId('progress-row');
  expect(within(rows[0]!).getByText('New')).toBeInTheDocument();
});

it('Report a problem opens a prefilled GitHub issue for the word', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data);
  const link = await screen.findByRole('link', { name: 'Report a problem' });
  const url = new URL(link.getAttribute('href')!);
  expect(url.origin + url.pathname).toBe(
    'https://github.com/CastleAf/spanish-flash-cards/issues/new',
  );
  expect(url.searchParams.get('title')).toBe('Word problem: perro');
  expect(url.searchParams.get('body')).toContain('perro-n');
});

test('a verb and its irregular forms link to the conjugation; other words do not', async () => {
  const data = await testAppData({ words: WORDS });
  renderDetail(data, '/words/comi-v');
  expect(
    await screen.findByRole('link', { name: /Conjugation of/ }),
  ).toHaveAttribute('href', '/grammar/verbs/comer');
  cleanup();
  renderDetail(data, '/words/perro-n');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: /Conjugation of/ })).toBeNull();
});
