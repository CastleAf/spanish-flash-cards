import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Card } from './Card';
import type { QueueItem } from '../../domain/session';
import { makeWord } from '../../test/fixtures';

const audio = { word: 'w.mp3', example: 'e.mp3' };

function item(
  over: Partial<QueueItem['word']> = {},
  direction: QueueItem['direction'] = 'es-en',
): QueueItem {
  return {
    cardId: `c-${direction}`,
    direction,
    isNew: true,
    word: makeWord('hermano', 100, {
      gender: 'm',
      article: 'el',
      forms: { fem: 'hermana' },
      en: ['brother', 'sibling'],
      enNote: 'male sibling',
      cefr: 'A2',
      topics: ['people-family'],
      example: { es: 'Mi hermano vive aquí.', en: 'My brother lives here.' },
      audio,
      ...over,
    }),
  };
}

function setup(
  over: Partial<Parameters<typeof Card>[0]> = {},
  queueItem: QueueItem = item(),
) {
  const props = {
    item: queueItem,
    flipped: false,
    exit: null,
    frontHint: 'Tap to reveal',
    allowUp: true,
    disabled: false,
    onFlip: vi.fn(),
    onSwipe: vi.fn(),
    onPlay: vi.fn(() => Promise.resolve()),
    ...over,
  };
  render(<Card {...props} />);
  return props;
}

const front = () => screen.getByTestId('face-front');
const back = () => screen.getByTestId('face-back');

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('nothing inside a card face sets a z-index (WebKit paints such layers through the flipped-away face)', () => {
  setup();
  for (const face of [front(), back()]) {
    const layered = [...face.querySelectorAll<HTMLElement>('*')].filter((el) =>
      [...el.classList].some((c) => /^-?z-/.test(c)),
    );
    expect(layered).toEqual([]);
  }
});

it('ES→EN front shows article, lemma (lang=es), level chip, speaker, and "Tap to reveal"', () => {
  setup();
  const f = within(front());
  expect(f.getByText('el')).toBeInTheDocument();
  expect(f.getByText('hermano').closest('[lang=es]')).not.toBeNull();
  expect(f.getByText('A2')).toBeInTheDocument();
  expect(f.getByRole('button', { name: 'Play pronunciation' })).toBeVisible();
  expect(f.getByText('Tap to reveal')).toBeInTheDocument();
  expect(f.getByRole('button', { name: 'Reveal the answer' })).toBeVisible();
});

it('back shows "el hermano / la hermana · noun, masculine", translations, enNote, example and topic', () => {
  setup({ flipped: true });
  const b = within(back());
  const head = b.getByText('el hermano / la hermana');
  expect(head).toHaveAttribute('lang', 'es');
  expect(head.parentElement).toHaveTextContent(
    'el hermano / la hermana · noun, masculine',
  );
  expect(b.getByText('brother, sibling')).toBeInTheDocument();
  expect(b.getByText('male sibling')).toBeInTheDocument();
  expect(b.getByText('Mi hermano vive aquí.')).toHaveAttribute('lang', 'es');
  expect(b.getByText('My brother lives here.')).toBeInTheDocument();
  expect(b.getByText('People & family')).toBeInTheDocument();
  expect(b.getByText('A2')).toBeInTheDocument();
  expect(
    b.getByRole('button', { name: 'Show the Spanish side' }),
  ).toBeVisible();
});

it('non-noun feminine form uses a bare counterpart', () => {
  setup(
    { flipped: true },
    item({
      pos: 'adj',
      article: undefined,
      gender: undefined,
      lemma: 'bueno',
      forms: { fem: 'buena' },
    }),
  );
  expect(
    within(back()).getByText('bueno / buena').parentElement,
  ).toHaveTextContent('bueno / buena · adjective');
});

it('EN→ES front shows the translations and no speaker', () => {
  setup({}, item({}, 'en-es'));
  const f = within(front());
  expect(f.getByText('brother, sibling')).toBeInTheDocument();
  expect(f.getByText('male sibling')).toBeInTheDocument();
  expect(f.queryByRole('button', { name: /Play/ })).toBeNull();
});

it('EN→ES back has the word speaker in the top row', () => {
  setup({ flipped: true }, item({}, 'en-es'));
  expect(
    within(back()).getByRole('button', { name: 'Play pronunciation' }),
  ).toBeInTheDocument();
});

it('irregular-form card back shows the formOf description', () => {
  setup(
    { flipped: true },
    item({
      lemma: 'fui',
      formOf: { lemmaIds: ['ir-v'], description: 'preterite of ir' },
    }),
  );
  expect(within(back()).getByText('preterite of ir')).toBeInTheDocument();
});

it('a word without audio renders no speaker buttons', () => {
  setup({ flipped: true }, item({ audio: undefined }));
  expect(screen.queryByRole('button', { name: /Play/ })).toBeNull();
  expect(screen.queryByLabelText(/Play/)).toBeNull();
});

it('speaker tap plays at normal speed; long press (≥500 ms, fake timers) plays slow', () => {
  vi.useFakeTimers();
  const p = setup();
  const speaker = within(front()).getByRole('button', {
    name: 'Play pronunciation',
  });
  fireEvent.pointerDown(speaker);
  act(() => void vi.advanceTimersByTime(499));
  fireEvent.pointerUp(speaker);
  expect(p.onPlay).toHaveBeenLastCalledWith('/audio/w.mp3', false);

  fireEvent.pointerDown(speaker);
  act(() => void vi.advanceTimersByTime(500));
  fireEvent.pointerUp(speaker);
  expect(p.onPlay).toHaveBeenLastCalledWith('/audio/w.mp3', true);
  expect(p.onPlay).toHaveBeenCalledTimes(2);
});

it('keyboard activation of a speaker plays at normal speed', () => {
  const p = setup();
  fireEvent.click(
    within(front()).getByRole('button', { name: 'Play pronunciation' }),
  );
  expect(p.onPlay).toHaveBeenCalledWith('/audio/w.mp3', false);
});

it('the example speaker plays the example clip', () => {
  const p = setup({ flipped: true });
  const example = within(back()).getByRole('button', { name: 'Play example' });
  fireEvent.pointerDown(example);
  fireEvent.pointerUp(example);
  expect(p.onPlay).toHaveBeenCalledWith('/audio/e.mp3', false);
});

it('a rejected play shows "Audio unavailable" for 3 s', async () => {
  vi.useFakeTimers();
  setup({ onPlay: vi.fn(() => Promise.reject(new Error('nope'))) });
  const speaker = within(front()).getByRole('button', {
    name: 'Play pronunciation',
  });
  fireEvent.pointerDown(speaker);
  fireEvent.pointerUp(speaker);
  await act(async () => {
    await Promise.resolve();
  });
  expect(screen.getByText('Audio unavailable')).toBeInTheDocument();
  act(() => void vi.advanceTimersByTime(2999));
  expect(screen.getByText('Audio unavailable')).toBeInTheDocument();
  act(() => void vi.advanceTimersByTime(1));
  expect(screen.queryByText('Audio unavailable')).toBeNull();
});

it('tapping the card calls onFlip; tapping the speaker does not', () => {
  const p = setup();
  const tap = within(front()).getByRole('button', {
    name: 'Reveal the answer',
  });
  fireEvent.pointerDown(tap, { clientX: 50, clientY: 50, pointerId: 1 });
  fireEvent.pointerUp(tap, { clientX: 52, clientY: 51, pointerId: 1 });
  expect(p.onFlip).toHaveBeenCalledTimes(1);

  const speaker = within(front()).getByRole('button', {
    name: 'Play pronunciation',
  });
  fireEvent.pointerDown(speaker, { clientX: 50, clientY: 50, pointerId: 1 });
  fireEvent.pointerUp(speaker, { clientX: 50, clientY: 50, pointerId: 1 });
  expect(p.onFlip).toHaveBeenCalledTimes(1);
  expect(p.onSwipe).not.toHaveBeenCalled();
});

it('keyboard activation of the tap target flips once', () => {
  const p = setup();
  fireEvent.click(
    within(front()).getByRole('button', { name: 'Reveal the answer' }),
  );
  expect(p.onFlip).toHaveBeenCalledTimes(1);
});

describe('gestures', () => {
  function drag(
    p: ReturnType<typeof setup>,
    to: { x: number; y: number },
    stepMs = 100,
  ) {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const target = within(front()).getByRole('button', {
      name: 'Reveal the answer',
    });
    const mover = screen.getByTestId('card-mover');
    mover.getBoundingClientRect = () =>
      ({ width: 342, height: 430, left: 0, top: 0 }) as DOMRect;
    fireEvent.pointerDown(target, { clientX: 200, clientY: 300, pointerId: 1 });
    now += stepMs;
    fireEvent.pointerMove(target, {
      clientX: 200 + to.x,
      clientY: 300 + to.y,
      pointerId: 1,
    });
    now += stepMs;
    fireEvent.pointerUp(target, {
      clientX: 200 + to.x,
      clientY: 300 + to.y,
      pointerId: 1,
    });
    return p;
  }

  it('a long drag right commits a right swipe, not a flip', () => {
    const p = drag(setup(), { x: 150, y: 0 });
    expect(p.onSwipe).toHaveBeenCalledWith('right');
    expect(p.onFlip).not.toHaveBeenCalled();
  });

  it('a long drag up commits up', () => {
    expect(drag(setup(), { x: 0, y: -120 }).onSwipe).toHaveBeenCalledWith('up');
  });

  it('a long drag up is ignored when allowUp is false', () => {
    const p = drag(setup({ allowUp: false }), { x: 0, y: -120 });
    expect(p.onSwipe).not.toHaveBeenCalled();
  });

  it('a short drag springs back without swiping or flipping', () => {
    const p = drag(setup(), { x: 40, y: 0 });
    expect(p.onSwipe).not.toHaveBeenCalled();
    expect(p.onFlip).not.toHaveBeenCalled();
  });

  it('dragging away and back to the start neither flips nor swipes', () => {
    const p = setup();
    const target = within(front()).getByRole('button', {
      name: 'Reveal the answer',
    });
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    screen.getByTestId('card-mover').getBoundingClientRect = () =>
      ({ width: 342, height: 430 }) as DOMRect;
    const at = (x: number) => ({ clientX: x, clientY: 300, pointerId: 1 });
    fireEvent.pointerDown(target, at(200));
    now += 100;
    fireEvent.pointerMove(target, at(250));
    now += 100;
    fireEvent.pointerMove(target, at(202));
    now += 100;
    fireEvent.pointerUp(target, at(200));
    expect(p.onFlip).not.toHaveBeenCalled();
    expect(p.onSwipe).not.toHaveBeenCalled();
  });

  it('a fast short flick commits by velocity', () => {
    const p = drag(setup(), { x: 40, y: 0 }, 20); // 40 px in 40 ms = 1 px/ms
    expect(p.onSwipe).toHaveBeenCalledWith('right');
  });

  it('ignores gestures when disabled', () => {
    const p = drag(setup({ disabled: true }), { x: 150, y: 0 });
    expect(p.onSwipe).not.toHaveBeenCalled();
    expect(p.onFlip).not.toHaveBeenCalled();
  });
});

it('exit animates the mover off-screen', () => {
  setup({ exit: 'right' });
  expect(screen.getByTestId('card-mover').style.transform).toContain(
    'translateX(125%)',
  );
});

it('speaker buttons suppress the iOS callout and respect reduced motion', () => {
  setup();
  const speaker = within(front()).getByRole('button', {
    name: 'Play pronunciation',
  });
  expect(speaker).toHaveClass('card-speaker', 'motion-reduce:transition-none');
  expect(fireEvent.contextMenu(speaker)).toBe(false); // default prevented
});

it('card.css: enter fill is backwards, perspective sits on the mover, reduced motion covers the speaker', async () => {
  const css = (await import('node:fs')).readFileSync(
    'src/features/review/card.css',
    'utf8',
  );
  expect(css).toMatch(/card-enter[^;]*backwards;/);
  expect(css).not.toMatch(/card-enter[^;]*both/);
  expect(css).toMatch(/\.card-mover \{[^}]*perspective: 1600px/);
  expect(css).toMatch(/reduce\) \{[^}]*\.card-speaker/);
  expect(css).toMatch(/\.card-mover \{[^}]*container-type: size/);
  expect(css).toMatch(/@container \(max-height: 360px\) \{[^}]*\.card-chips/);
});

it('the back face never scrolls (it would cancel touch swipes) and its type is height-aware and clamped', () => {
  setup({ flipped: true });
  expect(back().className).not.toMatch(/overflow-y-(auto|scroll)/);
  expect(back()).toHaveClass('gap-[clamp(6px,calc(8.4cqh-18px),18px)]');
  const translation = within(back()).getByText('brother, sibling');
  expect(translation).toHaveClass(
    'text-[length:clamp(22px,calc(10.8cqh-10.4px),36px)]',
    'line-clamp-3',
    'break-words',
  );
  expect(within(back()).getByText('Mi hermano vive aquí.')).toHaveClass(
    'line-clamp-3',
    'break-words',
  );
  expect(within(back()).getByText('My brother lives here.')).toHaveClass(
    'line-clamp-3',
    'break-words',
  );
});
