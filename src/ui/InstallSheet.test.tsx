import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { InstallSheet } from './InstallSheet';

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Opener</button>
      <InstallSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function openSheet() {
  render(<Host />);
  const opener = screen.getByRole('button', { name: 'Opener' });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

it('renders nothing when closed', () => {
  render(<InstallSheet open={false} onClose={() => {}} />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('InstallSheet traps focus, closes on Got it, scrim and Escape, and returns focus', () => {
  const opener = openSheet();
  const dialog = screen.getByRole('dialog', {
    name: 'Add to your Home Screen',
  });
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(
    screen.getByRole('heading', { name: 'Add to your Home Screen' }),
  ).toHaveFocus();

  // Got it is the only Tab stop, so it is both the first and the last:
  // Tab and Shift+Tab both wrap onto it and never leave the sheet.
  const gotIt = screen.getByRole('button', { name: 'Got it' });
  expect(fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })).toBe(false);
  expect(gotIt).toHaveFocus();
  expect(fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })).toBe(false);
  expect(gotIt).toHaveFocus();
  expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(false);
  expect(gotIt).toHaveFocus();

  fireEvent.click(gotIt);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();

  fireEvent.click(opener);
  fireEvent.click(screen.getByTestId('install-scrim'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();

  fireEvent.click(opener);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});
