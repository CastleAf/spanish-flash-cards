import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import { testAppData } from '../test/appData';
import App from './App';

test('renders Loading… first, then Today, with an injected open()', async () => {
  const data = await testAppData();
  render(<App open={() => Promise.resolve(data)} />);
  expect(screen.getByText('Loading…')).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Today' }),
  ).toBeInTheDocument();
});
