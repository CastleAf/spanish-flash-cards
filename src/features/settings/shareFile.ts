export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

function download(file: File, doc: Document): void {
  const url = URL.createObjectURL(file);
  const a = doc.createElement('a');
  a.href = url;
  a.download = file.name;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Shares the file with the system share sheet when it can, else downloads it. */
export async function shareOrDownload(
  file: File,
  nav: Pick<Navigator, 'share' | 'canShare'> = navigator,
  doc: Document = document,
): Promise<ShareOutcome> {
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
    }
  }
  download(file, doc);
  return 'downloaded';
}
