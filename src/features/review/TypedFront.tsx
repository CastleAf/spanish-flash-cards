import { useRef, useState, type FormEvent } from 'react';
import { useAppData } from '../../app/useAppData';
import { checkAnswer, type Verdict } from '../../domain/answers';
import type { Word } from '../../domain/types';
import { posLabel } from './labels';

const LETTERS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'];

/** The front of a typed card: the English, and an input for the Spanish. Compact, so it fits above the phone keyboard. */
export function TypedFront({
  word,
  onAnswer,
}: {
  word: Word;
  onAnswer(verdict: Exclude<Verdict, 'other'>, typed: string): void;
}) {
  const { words, settings } = useAppData();
  const [text, setText] = useState('');
  const [other, setOther] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const typed = text.trim();
    if (!typed) return;
    const verdict = checkAnswer(typed, word, words, settings);
    if (verdict === 'other') setOther(typed);
    else onAnswer(verdict, typed);
  };

  const insert = (letter: string) => {
    const el = input.current!;
    el.setRangeText(letter, el.selectionStart!, el.selectionEnd!, 'end');
    setText(el.value);
  };

  return (
    <form
      onSubmit={submit}
      className="mx-6 flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card"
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
      <div className="flex gap-2">
        <input
          ref={input}
          autoFocus
          lang="es"
          aria-label="Your answer in Spanish"
          placeholder="In Spanish"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-[52px] min-w-0 flex-1 rounded-control bg-primary-soft px-4 text-[18px] font-semibold text-ink placeholder:font-normal placeholder:text-muted"
        />
        <button
          type="submit"
          className="h-[52px] rounded-control bg-primary px-5 text-[15px] font-bold text-on-primary shadow-cta"
        >
          Check
        </button>
      </div>
      <div role="group" aria-label="Accented letters" className="flex gap-1">
        {LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            // Keeps the focus in the input, so the phone keyboard stays open.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(letter)}
            className="h-11 min-w-0 flex-1 rounded-[14px] bg-primary-soft text-[17px] font-bold text-primary"
          >
            {letter}
          </button>
        ))}
      </div>
      {other && (
        <p role="status" className="text-center text-[14px] font-semibold">
          {`“${other}” can mean that too, but this card wants another word. Try again.`}
        </p>
      )}
      <button
        type="button"
        onClick={() => onAnswer('wrong', '')}
        className="mx-auto min-h-11 px-4 text-[13px] font-bold text-primary"
      >
        Don't know
      </button>
    </form>
  );
}
