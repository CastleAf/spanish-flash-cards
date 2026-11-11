export type FrequencyEntry = { form: string; count: number };

const WORD = /^[a-záéíóúüñ]+$/;

/** Parses `<word> <count>` lines: lowercases (es), keeps accents, drops non-words, sums duplicates. */
export function parseFrequencyList(text: string): FrequencyEntry[] {
  const counts = new Map<string, number>();
  for (const line of text.split(/\r?\n/)) {
    const [word, num] = line.trim().split(/\s+/);
    const count = Number(num);
    if (!word || !Number.isFinite(count)) continue;
    const form = word.toLocaleLowerCase('es');
    if (!WORD.test(form)) continue;
    counts.set(form, (counts.get(form) ?? 0) + count);
  }
  return [...counts]
    .map(([form, count]) => ({ form, count }))
    .sort(
      (a, b) =>
        b.count - a.count || (a.form < b.form ? -1 : a.form > b.form ? 1 : 0),
    );
}
