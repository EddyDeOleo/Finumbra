import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { LAMP_IDS } from '../../shared/lamps';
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
    // Dev reset also clears the lamp collection, the equipped lamp and the lamp counters.
    await redis.del(`user:${uid}:lamps`);
    await redis.del(`user:${uid}:lamp`);
    await redis.del(`user:${uid}:stats`);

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
      await redis.zRem(`puz:${puzKey}:turns`, [uid]);
    }

    return c.json<UiResponse>({ showToast: 'Progress reset.' }, 200);
  } catch (error) {
    console.error('Error resetting progress:', error);
    return c.json<UiResponse>({ showToast: 'Failed to reset progress' }, 400);
  }
});

menu.post('/unlock-all-lamps', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const fields: Record<string, string> = {};
    for (const id of LAMP_IDS) fields[id] = '1';
    await redis.hSet(`user:${uid}:lamps`, fields);
    return c.json<import('@devvit/web/shared').UiResponse>({ showToast: 'All lamps unlocked.' }, 200);
  } catch (err) {
    console.error('unlock-all-lamps error:', err);
    return c.json<import('@devvit/web/shared').UiResponse>({ showToast: 'Failed.' }, 400);
  }
});