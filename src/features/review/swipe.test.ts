import { decideSwipe } from './swipe';

// width 342, height 430
it.each([
  [{ dx: 103, dy: 0, vx: 0 }, 'right'], // > 0.3 × 342 = 102.6
  [{ dx: 102, dy: 0, vx: 0 }, null],
  [{ dx: -103, dy: 10, vx: 0 }, 'left'],
  [{ dx: 20, dy: 0, vx: 0.51 }, 'right'], // flick
  [{ dx: 20, dy: 0, vx: 0.5 }, null], // exactly 0.5 is no commit
  [{ dx: -20, dy: 0, vx: -0.51 }, 'left'],
  [{ dx: 0, dy: -108, vx: 0 }, 'up'], // > 0.25 × 430 = 107.5
  [{ dx: 0, dy: -107, vx: 0 }, null],
  [{ dx: 0, dy: 300, vx: 0 }, null], // down never commits
])('decideSwipe %o → %s', (m, dir) => {
  expect(decideSwipe({ ...m, width: 342, height: 430, allowUp: true })).toBe(
    dir,
  );
});

it('allowUp false ignores up', () => {
  expect(
    decideSwipe({
      dx: 0,
      dy: -200,
      vx: 0,
      width: 342,
      height: 430,
      allowUp: false,
    }),
  ).toBeNull();
});
