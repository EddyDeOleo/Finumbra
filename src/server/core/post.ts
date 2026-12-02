import { reddit, redis } from '@devvit/web/server';
import { getDayNumberForDate, getPuzzleForDayNumber } from '../../shared/silhouette';

export async function createDailyPost(dayOverride?: number) {
  const dayNumber = dayOverride ?? getDayNumberForDate();
  const { silhouette } = getPuzzleForDayNumber(dayNumber);
  const post = await reddit.submitCustomPost({
    title: `Finumbra · Day ${dayNumber} (${silhouette.theme})`,
  });
  await redis.set(`post:${post.id}:puz`, String(dayNumber));
  return post;
}
