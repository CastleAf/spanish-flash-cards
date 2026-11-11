/** Provenance timestamp: now for fresh downloads; for skipped files keep the recorded one, else the file mtime. */
export function downloadedAtFor(args: {
  downloaded: boolean;
  previous: string | undefined;
  mtime: Date;
  now: Date;
}): string {
  if (args.downloaded) return args.now.toISOString();
  return args.previous ?? args.mtime.toISOString();
}
