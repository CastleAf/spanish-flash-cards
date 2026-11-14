import { vi } from 'vitest';
import { shareOrDownload } from './shareFile';

const file = () =>
  new File(['{}'], 'backup.json', { type: 'application/json' });

function fakeDoc() {
  const a = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
  const doc = {
    createElement: vi.fn(() => a),
    body: { appendChild: vi.fn() },
  } as unknown as Document;
  return { a, doc };
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

it('shareOrDownload prefers share, falls back to download, and maps AbortError to cancelled', async () => {
  const f = file();

  // prefers share when canShare allows files
  const share = vi.fn(() => Promise.resolve());
  const shared = await shareOrDownload(
    f,
    { share, canShare: () => true },
    fakeDoc().doc,
  );
  expect(shared).toBe('shared');
  expect(share).toHaveBeenCalledWith({ files: [f] });
  expect(URL.createObjectURL).not.toHaveBeenCalled();

  // AbortError means the user cancelled
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  expect(
    await shareOrDownload(
      f,
      { share: () => Promise.reject(abort), canShare: () => true },
      fakeDoc().doc,
    ),
  ).toBe('cancelled');
  expect(URL.createObjectURL).not.toHaveBeenCalled();

  // another share error falls back to download
  const one = fakeDoc();
  expect(
    await shareOrDownload(
      f,
      { share: () => Promise.reject(new Error('boom')), canShare: () => true },
      one.doc,
    ),
  ).toBe('downloaded');
  expect(one.a.download).toBe('backup.json');
  expect(one.a.href).toBe('blob:x');
  expect(one.a.click).toHaveBeenCalledOnce();
  expect(one.a.remove).toHaveBeenCalledOnce();

  // no share support at all downloads, and the URL is revoked a minute later,
  // so Safari can still load the download. This file touches no IndexedDB, so
  // faking setTimeout here is safe.
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  try {
    const two = fakeDoc();
    expect(await shareOrDownload(f, {} as Navigator, two.doc)).toBe(
      'downloaded',
    );
    vi.advanceTimersByTime(59_999);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  } finally {
    vi.useRealTimers();
  }

  // canShare false downloads
  const three = fakeDoc();
  const share3 = vi.fn();
  expect(
    await shareOrDownload(
      f,
      { share: share3, canShare: () => false },
      three.doc,
    ),
  ).toBe('downloaded');
  expect(share3).not.toHaveBeenCalled();
});
