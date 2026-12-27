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

const ANIMAL = [
  makeWord('ratón', 1, {
    article: 'el',
    topics: ['animals'],
    en: ['mouse'],
    audio: { word: 'raton.mp3', example: 'e.mp3' },
  }),
];
const OTHERS = ['casa', 'mesa', 'silla'].map((w, i) =>
  makeWord(w, i + 2, { topics: ['home'] }),
);
const logged = async (data: AppData) =>
  (await data.db.events.toArray()).map((e) => [e.cardId, e.mode, e.rating]);

it('typed answers: the accent keys work, a missing accent passes, a miss is forgotten', async () => {
  const data = await testAppData({ words: ANIMAL });
  open(data, '/practice?topic=animals');
  await screen.findByText('1 of 1');
  fireEvent.change(screen.getByLabelText('Answer by'), {
    target: { value: 'typed' },
  });
  const input = () =>
    screen.findByLabelText<HTMLInputElement>('Your answer in Spanish');

  fireEvent.change(await input(), { target: { value: 'ratn' } });
  (await input()).setSelectionRange(3, 3);
  await press('ó');
  expect(await input()).toHaveValue('ratón');
  await press('Check');
  expect(await screen.findByText('Correct.')).toBeInTheDocument();

  await press('Undo last grade');
  fireEvent.change(await input(), { target: { value: 'raton' } });
  await press('Check');
  expect(
    await screen.findByText('Correct, but mind the accent: ratón'),
  ).toBeInTheDocument();

  await press('Undo last grade');
  fireEvent.change(await input(), { target: { value: 'gato' } });
  await press('Check');
  expect(
    await screen.findByText('Not quite. You typed “gato”.'),
  ).toBeInTheDocument();
  await press('Next card');
  await screen.findByText('Practiced 1 word.');
  expect((await logged(data)).filter(([, , rating]) => rating).sort()).toEqual([
    ['ratón-n:en-es', 'typed', 'again'],
    ['ratón-n:en-es', 'typed', 'good'],
    ['ratón-n:en-es', 'typed', 'good'],
  ]);
});

it('typed answers: another word with the same meaning is not graded', async () => {
  const rata = makeWord('rata', 9, { topics: ['home'], en: ['mouse'] });
  const data = await testAppData({ words: [...ANIMAL, rata] });
  open(data, '/practice?topic=animals&answer=typed');
  fireEvent.change(await screen.findByLabelText('Your answer in Spanish'), {
    target: { value: 'rata' },
  });
  await press('Check');
  expect(await screen.findByText(/Try again/)).toBeInTheDocument();
  expect(await data.db.events.count()).toBe(0);
});

it('multiple choice: four options, and the card cannot be flipped to peek', async () => {
  const data = await testAppData({ words: [...ANIMAL, ...OTHERS] });
  open(data, '/practice?topic=animals&answer=mc');
  await button('mouse');
  for (const w of OTHERS) await button(w.en[0]!);
  fireEvent.click(await button('Reveal the answer'));
  expect(await button('mouse')).toBeInTheDocument();
  await press('casa-en');
  expect(
    await screen.findByText('Not quite. You chose “casa-en”.'),
  ).toBeInTheDocument();
  await waitFor(async () =>
    expect(await logged(data)).toEqual([['ratón-n:es-en', 'mc', 'again']]),
  );
});

it('listening: plays the word even with autoplay off, and hides it until the flip', async () => {
  const data = await testAppData({
    words: ANIMAL,
    settings: { autoplay: false },
  });
  open(data, '/practice?topic=animals&answer=listening');
  await screen.findByText('What does it mean?');
  expect(
    within(screen.getByTestId('face-front')).queryByText('ratón'),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(data.player.play).toHaveBeenCalledWith('/audio/raton.mp3'),
  );
  await press('Knew it');
  await screen.findByText('Practiced 1 word.');
  expect(await logged(data)).toEqual([['ratón-n:es-en', 'listening', 'good']]);
});
