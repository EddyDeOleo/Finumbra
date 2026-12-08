/**
 * Streak rules shared by the server and the tests.
 *
 * Only solving the current UTC day's puzzle extends the streak (own-day
 * only): a consecutive day increments, any other day resets to one, and a
 * repeat solve of the same day changes nothing. Late archive solves never
 * touch the streak, even though they rank.
 */

import type { StreakInfo } from './api';

/**
 * Applies a solve to a streak. Returns the new streak, or null when the
 * solve leaves it unchanged (a late solve or a same-day repeat).
 */
export function applyStreakWin(
  streak: StreakInfo,
  puzzleDayNumber: number,
  currentUtcDayNumber: number
): StreakInfo | null {
  if (puzzleDayNumber !== currentUtcDayNumber || streak.lastDay === currentUtcDayNumber) {
    return null;
  }
  const nextCount = streak.lastDay === currentUtcDayNumber - 1 ? streak.count + 1 : 1;
  return {
    count: nextCount,
    best: Math.max(streak.best, nextCount),
    lastDay: currentUtcDayNumber,
  };
}
