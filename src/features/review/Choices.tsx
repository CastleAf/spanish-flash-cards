import { useState } from 'react';
import { useAppData } from '../../app/useAppData';
import { answerChoices } from '../../domain/answers';
import type { Word } from '../../domain/types';

const meaning = (w: Word) => w.en.join(', ');

export function Choices({
  word,
  disabled,
  onAnswer,
}: {
  word: Word;
  disabled: boolean;
  onAnswer(correct: boolean, chosen: string): void;
}) {
  const { words } = useAppData();
  const [options] = useState(() => answerChoices(word, words, Math.random));
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {options.map((w) => (
        <button
          key={w.id}
          type="button"
          disabled={disabled}
          onClick={() => onAnswer(w === word, meaning(w))}
          className="min-h-[58px] min-w-0 rounded-control bg-surface px-3 py-2 text-[15px] leading-tight font-bold break-words text-ink shadow-button transition-transform duration-[160ms] active:scale-[.96] motion-reduce:transition-none"
        >
          {meaning(w)}
        </button>
      ))}
    </div>
  );
}
