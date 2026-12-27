import 'fake-indexeddb/auto';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../../app/App';
import type { AppData } from '../../app/appData';
import { AppDataProvider } from '../../app/AppDataProvider';
import { gradeCard } from '../../db/actions';
import { testAppData } from '../../test/appData';
import { makeWord } from '../../test/fixtures';

const WORDS = [
  makeWord('perro', 1, { cefr: 'A1', topics: ['animals'] }),
  makeWord('gato', 2, { cefr: 'A1', topics: ['animals'] }),
  makeWord('tejón', 3, { cefr: 'C1', topics: ['animals'] }),
  makeWord('agua', 4, { cefr: 'A1', topics: ['food-drink'] }),
];

const open = (data: AppData, url: string) =>
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[url]}>
        <AppRoutes />
      </MemoryRouter>
    </AppDataProvider>,
  );
const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => {
  const b = await button(name);
  await waitFor(() => expect(b).toBeEnabled());
  fireEvent.click(b);
};
const shownWord = () =>
  within(screen.getByTestId('face-front')).getByText(/^(perro|gato|tejón)$/)
    .textContent;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true, // reduced motion: no exit delay
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('practices exactly the filtered words, without starting them', async () => {
  const data = await testAppData({ words: WORDS });
  open(data, '/words?level=A1&topic=animals');
  await press('Practice these words');

  await screen.findByText('1 of 2');
  const first = shownWord();
  await press('Knew it');
  await screen.findByText('2 of 2');
  await waitFor(() => expect(shownWord()).not.toBe(first));
  // Forgotten on the front: the answer stays up until Next card.
  await press('Forgot');
  expect(await screen.findByText('Marked as forgotten.')).toBeInTheDocument();
  await press('Next card');
  await screen.findByText('Practiced 2 words.');

  const events = await data.db.events.toArray();
  expect(events.map((e) => [e.mode, e.scheduled])).toEqual([
    ['topic', false],
    ['topic', false],
  ]);
  expect(await data.db.cards.count()).toBe(0);

  // The last answer can still be undone.
  await press('Undo last grade');
  await screen.findByText('2 of 2');
  await waitFor(() => expect(shownWord()).not.toBe(first));
  await press('Knew it');
  await screen.findByText('Practiced 2 words.');

  await press('Keep practicing');
  await screen.findByText('1 of 2');
  await press('End session');
  expect(await screen.findByText('perro')).toBeInTheDocument();
  expect(screen.queryByText('agua')).not.toBeInTheDocument();
});

it('Keep practicing on the Done screen never ends and never repeats a word back to back', async () => {
  const data = await testAppData({ words: WORDS, settings: { newPerDay: 0 } });
  for (const word of WORDS.slice(0, 3))
    await gradeCard(
      data.ctx,
      {
        wordId: word.id,
        direction: 'es-en',
        rating: 'good',
        mode: 'daily',
        answerMs: 0,
      },
      new Date(),
    );
  open(data, '/');
  await press('Keep practicing');
  await screen.findByText('0 done');
  for (let i = 1; i <= 12; i++) {
    const before = shownWord(); // throws for agua, which was never studied
    await press('Knew it');
    await screen.findByText(`${i} done`);
    await waitFor(() => expect(shownWord()).not.toBe(before));
  }
  const logged = (await data.db.events.toArray()).filter(
    (e) => e.mode === 'endless',
  );
  expect(logged).toHaveLength(12);
  expect(logged.some((e) => e.scheduled)).toBe(false);
  await press('End session');
  expect(await screen.findByText('Done for today')).toBeInTheDocument();
});

it('says so when nothing matches', async () => {
  open(await testAppData({ words: WORDS }), '/practice?level=C2');
  expect(await screen.findByText('No words to practice.')).toBeInTheDocument();
  expect(await button('Back to words')).toBeInTheDocument();
});

it('a failed save shows the error and keeps the card', async () => {
  const data = await testAppData({ words: WORDS });
  open(data, '/practice?level=A1&topic=animals');
  await screen.findByText('1 of 2');
  vi.spyOn(data.db.events, 'bulkAdd').mockRejectedValueOnce(new Error('full'));
  await press('Knew it');
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save");
  expect(screen.getByText('1 of 2')).toBeInTheDocument();
});
