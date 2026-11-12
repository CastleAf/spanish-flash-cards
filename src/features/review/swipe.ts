import { useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';

export type SwipeDir = 'left' | 'right' | 'up';

const H_FRACTION = 0.3;
const UP_FRACTION = 0.25;
const FLICK_VX = 0.5; // px/ms
const TAP_SLOP = 8; // px
const VELOCITY_WINDOW_MS = 80;
const MAX_ROTATION = 9; // degrees
const SPRING_MS = 300;

export function decideSwipe(m: {
  dx: number;
  dy: number;
  vx: number;
  width: number;
  height: number;
  allowUp: boolean;
}): SwipeDir | null {
  const { dx, dy, vx, width, height, allowUp } = m;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (Math.abs(dx) > H_FRACTION * width || Math.abs(vx) > FLICK_VX) {
      return dx < 0 ? 'left' : 'right';
    }
    return null;
  }
  if (allowUp && dy < 0 && -dy > UP_FRACTION * height) return 'up';
  return null;
}

interface Gesture {
  x: number;
  y: number;
  width: number;
  height: number;
  moved: boolean;
  samples: { t: number; x: number }[];
}

export function useSwipe(opts: {
  allowUp: boolean;
  disabled: boolean;
  onSwipe(dir: SwipeDir): void;
  onTap(): void;
}) {
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<{
    dx: number;
    dy: number;
    w: number;
  } | null>(null);

  const finish = () => {
    gesture.current = null;
    setDrag(null);
  };

  const bind = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (opts.disabled) return;
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      gesture.current = {
        x: e.clientX,
        y: e.clientY,
        width: rect.width,
        height: rect.height,
        moved: false,
        samples: [{ t: performance.now(), x: e.clientX }],
      };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const g = gesture.current;
      if (!g) return;
      g.samples.push({ t: performance.now(), x: e.clientX });
      while (
        g.samples.length > 2 &&
        performance.now() - g.samples[0]!.t > VELOCITY_WINDOW_MS
      ) {
        g.samples.shift();
      }
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (Math.hypot(dx, dy) >= TAP_SLOP) g.moved = true;
      if (g.moved) setDrag({ dx, dy, w: g.width });
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const g = gesture.current;
      if (!g) return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      const first = g.samples[0]!;
      const dt = performance.now() - first.t;
      const vx = dt > 0 ? (e.clientX - first.x) / dt : 0;
      finish();
      if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) {
        opts.onTap();
        return;
      }
      const dir = decideSwipe({
        dx,
        dy,
        vx,
        width: g.width,
        height: g.height,
        allowUp: opts.allowUp,
      });
      if (dir) opts.onSwipe(dir);
    },
    onPointerCancel: finish,
  };

  let style: CSSProperties;
  if (drag) {
    const rot =
      Math.max(-1, Math.min(1, drag.dx / (H_FRACTION * drag.w))) * MAX_ROTATION;
    style = {
      transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${rot}deg)`,
      transition: 'none',
    };
  } else {
    style = {
      transform: 'none',
      transition: `transform ${SPRING_MS}ms cubic-bezier(.2,.8,.2,1)`,
    };
  }
  return { bind, style };
}
