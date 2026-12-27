import { useRef, useState, type FormEvent, type ReactNode } from 'react';

const LETTERS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'];

/** A prompt (`children`) and an input for the Spanish. Compact, so it fits above the phone keyboard. */
export function AnswerForm({
  children,
  note,
  onSubmit,
  onGiveUp,
}: {
  children: ReactNode;
  note?: string | null;
  onSubmit(typed: string): void;
  onGiveUp(): void;
}) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const typed = text.trim();
    if (typed) onSubmit(typed);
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
      {children}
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
      {note && (
        <p role="status" className="text-center text-[14px] font-semibold">
          {note}
        </p>
      )}
      <button
        type="button"
        onClick={onGiveUp}
        className="mx-auto min-h-11 px-4 text-[13px] font-bold text-primary"
      >
        Don't know
      </button>
    </form>
  );
}
