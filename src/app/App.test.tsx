import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the app shell heading', () => {
  render(<App />);
  expect(
    screen.getByRole('heading', { level: 1, name: 'Spanish Flash Cards' }),
  ).toBeInTheDocument();
});
