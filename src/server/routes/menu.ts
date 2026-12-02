import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { getDayNumberForDate, getPuzzleForDayNumber } from '../../shared/silhouette';
import { createDailyPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createDailyPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/reset-progress', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    await redis.del(`user:${uid}:streak`);

    const today = getDayNumberForDate();
    for (let day = 1; day <= today; day += 1) {
      const { silhouette } = getPuzzleForDayNumber(day);
      const puzKey = `${day}:${silhouette.id}`;
      const userKey = `puz:${puzKey}:u:${uid}`;
      const prevName = await redis.hGet(userKey, 'name');
      if (prevName) {
        await redis.hIncrBy(`puz:${puzKey}:names`, prevName, -1);
      }
      await redis.del(userKey);
      await redis.zRem(`puz:${puzKey}:solves`, [uid]);
    }

    return c.json<UiResponse>({ showToast: 'Progress reset.' }, 200);
  } catch (error) {
    console.error('Error resetting progress:', error);
    return c.json<UiResponse>({ showToast: 'Failed to reset progress' }, 400);
  }
});
