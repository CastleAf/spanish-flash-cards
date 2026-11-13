import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { TabBar } from './TabBar';

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <TabBar />
    </MemoryRouter>,
  );
}

it('TabBar marks the active route with aria-current', () => {
  at('/settings');
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(nav).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute(
    'aria-current',
  );
});

it('Today is not active on /words, and Words is active on a word page', () => {
  at('/words/abc');
  expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute(
    'aria-current',
  );
  expect(screen.getByRole('link', { name: 'Words' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});
