import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Opener</button>
      <ConfirmDialog
        open={open}
        title="Reset this word?"
        body="Body."
        confirmLabel="Reset"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

it('ConfirmDialog focuses its heading, wraps Tab both ways between its buttons, and returns focus', () => {
  render(<Host />);
  const opener = screen.getByRole('button', { name: 'Opener' });
  opener.focus();
  fireEvent.click(opener);
  const dialog = screen.getByRole('dialog', { name: 'Reset this word?' });
  expect(
    screen.getByRole('heading', { name: 'Reset this word?' }),
  ).toHaveFocus();

  const cancel = screen.getByRole('button', { name: 'Cancel' });
  const reset = screen.getByRole('button', { name: 'Reset' });
  cancel.focus();
  expect(fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })).toBe(false);
  expect(reset).toHaveFocus();
  expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(false);
  expect(cancel).toHaveFocus();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});
