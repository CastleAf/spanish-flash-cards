// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { studyDayEnd, studyDayStart } from './studyDay.ts';

describe('studyDay', () => {
  it('a day starts at 04:00 local', () => {
    expect(studyDayStart(new Date(2026, 10, 12, 10, 0))).toEqual(
      new Date(2026, 10, 12, 4, 0),
    );
    expect(studyDayEnd(new Date(2026, 10, 12, 10, 0))).toEqual(
      new Date(2026, 10, 13, 4, 0),
    );
  });

  it('00:30 still belongs to the previous study day', () => {
    expect(studyDayStart(new Date(2026, 10, 13, 0, 30))).toEqual(
      new Date(2026, 10, 12, 4, 0),
    );
  });

  it('03:59 is yesterday, 04:00 is today', () => {
    expect(studyDayStart(new Date(2026, 10, 13, 3, 59))).toEqual(
      new Date(2026, 10, 12, 4, 0),
    );
    expect(studyDayStart(new Date(2026, 10, 13, 4, 0))).toEqual(
      new Date(2026, 10, 13, 4, 0),
    );
  });
});
