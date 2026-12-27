import type { Word } from '../schema.ts';
import { normalizeText } from './audio.ts';

export interface ListenRow {
  label: string;
  text: string;
  srcs: string[];
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => HTML_ESCAPES[c]!);

const FLAG_SCRIPT = `<script>
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-text]');
  if (!b) return;
  document.getElementById('flags').value += b.dataset.text + '\\n';
  b.disabled = true;
});
</script>`;

/** A self-contained local page with one audio player per (row, column). */
export function listenPageHtml(opts: {
  title: string;
  columns: string[];
  rows: ListenRow[];
  flaggable: boolean;
}): string {
  const head = ['', 'Text', ...opts.columns, ...(opts.flaggable ? [''] : [])]
    .map((c) => `<th>${esc(c)}</th>`)
    .join('');
  const rows = opts.rows.map((r) => {
    const cells = [
      `<td>${esc(r.label)}</td>`,
      `<td lang="es">${esc(r.text)}</td>`,
      ...r.srcs.map(
        (src) =>
          `<td><audio controls preload="none" src="${esc(src)}"></audio></td>`,
      ),
      ...(opts.flaggable
        ? [`<td><button data-text="${esc(r.text)}">Flag</button></td>`]
        : []),
    ];
    return `<tr>${cells.join('')}</tr>`;
  });
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><title>' + esc(opts.title) + '</title>',
    '<style>body{font-family:system-ui,sans-serif;margin:16px}td,th{padding:4px 8px;text-align:left;border-bottom:1px solid #ddd}audio{height:32px}textarea{width:100%;height:8em}</style>',
    '</head><body>',
    `<h1>${esc(opts.title)}</h1>`,
    ...(opts.flaggable
      ? [
          '<p>Flag a clip that sounds wrong; copy the list below and paste it back.</p>',
          '<textarea id="flags" readonly></textarea>',
        ]
      : []),
    `<table><thead><tr>${head}</tr></thead><tbody>`,
    ...rows,
    '</tbody></table>',
    ...(opts.flaggable ? [FLAG_SCRIPT] : []),
    '</body></html>',
    '',
  ].join('\n');
}

export interface ReviewClip {
  text: string;
  file: string;
  reason:
    'short' | 'ends in -ón' | 'k/w/y+consonant' | 'sample' | 'example sample';
}

const RULES: [ReviewClip['reason'], (t: string) => boolean][] = [
  ['short', (t) => t.length <= 3],
  ['ends in -ón', (t) => t.endsWith('ón')],
  ['k/w/y+consonant', (t) => /[kw]/.test(t) || /^y[^aeiouáéíóú]/.test(t)],
];

/** Risk-based word clips first, then a seeded 2% of other word clips and 1% of example clips. */
export function selectAudioReview(
  words: Word[],
  rand: () => number,
): ReviewClip[] {
  const sorted = [...words].sort((a, b) => a.freqRank - b.freqRank);
  const picked: ReviewClip[] = [];
  const seen = new Set<string>();
  const add = (text: string, file: string, reason: ReviewClip['reason']) => {
    seen.add(text);
    picked.push({ text, file, reason });
  };
  const wordClips = sorted.map((w) => ({
    text: normalizeText(w.lemma),
    file: w.audio!.word,
  }));
  for (const [reason, matches] of RULES)
    for (const c of wordClips)
      if (!seen.has(c.text) && matches(c.text)) add(c.text, c.file, reason);
  for (const c of wordClips)
    if (!seen.has(c.text) && rand() < 0.02) add(c.text, c.file, 'sample');
  const examples = new Set<string>();
  for (const w of sorted) {
    const text = normalizeText(w.example.es);
    if (examples.has(text) || seen.has(text)) continue;
    examples.add(text);
    if (rand() < 0.01) add(text, w.audio!.example, 'example sample');
  }
  return picked;
}
