import type { Word } from '../schema.ts';

const cell = (s: string) => s.replaceAll('|', '\\|');

function formsCell({ forms }: Word): string {
  if (!forms) return '';
  return [forms.fem && `f. ${forms.fem}`, forms.plural && `pl. ${forms.plural}`]
    .filter(Boolean)
    .join('; ');
}

/** Markdown table lines (header, separator, one row per word) for the review sheet. */
export function reviewTable(words: Word[]): string[] {
  return [
    '| Rank | Id | EN | Forms | CEFR | Topics | Example (ES) | Example (EN) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...words.map(
      (w) =>
        `| ${w.freqRank} | ${cell(w.id)} | ${cell(w.en.join('; '))} | ${cell(formsCell(w))} | ${w.cefr} | ${w.topics.join(', ')} | ${cell(w.example.es)} | ${cell(w.example.en)} |`,
    ),
  ];
}
