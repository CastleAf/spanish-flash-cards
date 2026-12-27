import { useState } from 'react';
import { useAppData } from '../../app/useAppData';
import { checkAnswer, type Verdict } from '../../domain/answers';
import type { Word } from '../../domain/types';
import { AnswerForm } from './AnswerForm';
import { posLabel } from './labels';

/** The front of a typed card: the English, and an input for the Spanish. */
export function TypedFront({
  word,
  onAnswer,
}: {
  word: Word;
  onAnswer(verdict: Exclude<Verdict, 'other'>, typed: string): void;
}) {
  const { words, settings } = useAppData();
  const [other, setOther] = useState<string | null>(null);

  return (
    <AnswerForm
      onSubmit={(typed) => {
        const verdict = checkAnswer(typed, word, words, settings);
        if (verdict === 'other') setOther(typed);
        else onAnswer(verdict, typed);
      }}
      onGiveUp={() => onAnswer('wrong', '')}
      note={
        other &&
        `“${other}” can mean that too, but this card wants another word. Try again.`
      }
    >
      <div className="flex flex-col gap-1 text-center">
        <span className="text-[26px] leading-[1.15] font-extrabold tracking-[-0.02em] break-words">
          {word.en.join(', ')}
        </span>
        <span className="text-sm text-muted">
          {[posLabel({ pos: word.pos }), word.enNote]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
    </AnswerForm>
  );
}
