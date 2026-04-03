import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { listBatches, listPromptsByBatch, listUsers } from '../lib/kv';

export async function handleOverview(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const batches = await listBatches(env.DATA);
  const users = await listUsers(env.AUTH);

  const today = new Date().toISOString().split('T')[0];

  const batchSummaries = await Promise.all(
    batches.map(async (batch) => {
      const prompts = await listPromptsByBatch(env.DATA, batch.id);
      // Count uploads across all prompts in this batch
      let pending = 0;
      let processing = 0;
      let done = 0;

      for (const prompt of prompts) {
        const keys = await env.DATA.list({ prefix: `upload:${prompt.id}:` });
        for (const key of keys.keys) {
          const raw = await env.DATA.get(key.name);
          if (raw) {
            const upload = JSON.parse(raw);
            if (upload.status === 'done') done++;
            else if (upload.status === 'processing') processing++;
            else pending++;
          }
        }
      }

      const isReleased = batch.releaseDate <= today;

      return {
        id: batch.id,
        name: batch.name,
        clipCount: batch.clipCount,
        promptCount: prompts.length,
        userCount: prompts.filter(p => !p.userId.startsWith('batch:')).length,
        isBatchWide: prompts.every(p => p.userId.startsWith('batch:')),
        releaseDate: batch.releaseDate,
        isReleased,
        audioAttached: !!batch.audioKey,
        stats: { pending, processing, done },
        createdAt: batch.createdAt,
      };
    })
  );

  return json({
    batches: batchSummaries,
    users: users.map(u => ({
      id: u.id,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
    })),
    stats: {
      totalBatches: batches.length,
      totalUsers: users.length,
      activeBatches: batchSummaries.filter(b => b.isReleased).length,
      pendingVideos: batchSummaries.reduce((sum, b) => sum + b.stats.pending, 0),
      doneVideos: batchSummaries.reduce((sum, b) => sum + b.stats.done, 0),
    },
  });
}
