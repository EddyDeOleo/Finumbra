import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const schedulerRoutes = new Hono();

// [VERIFY] Confirm cron task fires daily in Reddit playtest/production environment.
schedulerRoutes.post('/daily-post', async (c) => {
  try {
    await c.req.json<TaskRequest>();
    await createDailyPost();
    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error('Scheduler daily-post error:', error);
    return c.json<TaskResponse>({}, 500);
  }
});
