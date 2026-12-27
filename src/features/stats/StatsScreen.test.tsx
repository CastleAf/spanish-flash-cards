import 'fake-indexeddb/auto';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../../app/App';
import type { AppData } from '../../app/appData';
import { AppDataProvider } from '../../app/AppDataProvider';
import { gradeCard, markWordKnown } from '../../db/actions';
import { testAppData } from '../../test/appData';

const open = (data: AppData, url: string) =>
  render(
    <AppDataProvider open={() => Promise.resolve(data)}>
      <MemoryRouter initialEntries={[url]}>
        <AppRoutes />
      </MemoryRouter>
    </AppDataProvider>,
  );
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const answer = (data: AppData, word: number, at: Date) =>
  gradeCard(
    data.ctx,
    {
      wordId: data.words[word]!.id,
      direction: 'es-en',
      rating: 'good',
      mode: 'daily',
      answerMs: 30_000,
    },
    at,
  );

const GOAL = { goals: [{ from: '', cards: 5 }] };

it('Stats shows the streak, known words, memory and study time', async () => {
  const data = await testAppData({ settings: GOAL });
  for (const day of [2, 1, 0])
    for (let w = 0; w < 5; w++) await answer(data, w, daysAgo(day));
  await markWordKnown(data.ctx, data.words[9]!.id, 'manual', new Date());
  open(data, '/stats');
  const stat = async (name: string) =>
    (await screen.findByRole('group', { name })).textContent;
  expect(await stat('day streak')).toMatch(/^3/);
  expect(await stat('words known')).toMatch(/^6/); // 5 answered three days running, 1 marked
  expect(await stat('remembered')).toMatch(/^100%/);
  expect(screen.getByText('6 of 30')).toBeInTheDocument(); // A1
  expect(
    screen.getByText(/You remembered 100% of 10 reviews/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('img', { name: /15 cards on 3 days/ }),
  ).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Reviews due/ })).toBeInTheDocument();
  expect(screen.getAllByText('7 min')).toHaveLength(2); // 15 × 30 s, 7 and 30 days
});

it('Stats works with no history at all', async () => {
  open(await testAppData(), '/stats');
  expect(await screen.findByText(/This fills in once/)).toBeInTheDocument();
  expect(screen.getByText('0 cards on 0 days')).toBeInTheDocument();
});

it('Today shows the streak and goal, and asks for a backup after 14 days without one', async () => {
  const data = await testAppData({ settings: GOAL });
  await answer(data, 0, daysAgo(15));
  for (let w = 1; w < 6; w++) await answer(data, w, new Date());
  open(data, '/');
  const panel = await screen.findByRole('region', { name: 'Streak' });
  expect(within(panel).getByText('1-day streak')).toBeInTheDocument();
  expect(within(panel).getByText('5 of 5 cards · 2 min')).toBeInTheDocument();
  expect(within(panel).getByText(/: goal met$/)).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: /Back up your progress/ }),
  ).toBeInTheDocument();
});
