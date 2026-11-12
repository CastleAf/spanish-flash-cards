import { DAY_ROLLOVER_HOUR } from './constants.ts';

export function studyDayStart(now: Date): Date {
  const start = new Date(now);
  start.setHours(DAY_ROLLOVER_HOUR, 0, 0, 0);
  if (start > now) start.setDate(start.getDate() - 1);
  return start;
}

export function studyDayEnd(now: Date): Date {
  const end = studyDayStart(now);
  end.setDate(end.getDate() + 1);
  return end;
}
