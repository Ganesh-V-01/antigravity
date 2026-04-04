import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { listBatches, listPromptsByBatch, listUsers, getUserById } from '../lib/kv';

export async function handleAdminPreview(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const date = url.searchParams.get('date');
  const userId = url.searchParams.get('userId');

  if (!date) {
    return json({ error: 'date query param required (YYYY-MM-DD)' }, 400);
  }

  const batches = await listBatches(env.DATA);
  const users = await listUsers(env.AUTH);
  const userMap = new Map(users.map(u => [u.id, u.email]));

  const previewPrompts = [];

  for (const batch of batches) {
    if (batch.releaseDate > date) continue;

    const prompts = await listPromptsByBatch(env.DATA, batch.id);
    for (const prompt of prompts) {
      if (userId && prompt.userId !== userId) continue;

      const email = userMap.get(prompt.userId) || prompt.userId;
      previewPrompts.push({
        id: prompt.id,
        batchId: batch.id,
        batchName: batch.name,
        releaseDate: batch.releaseDate,
        order: prompt.order,
        text: prompt.text,
        clipCount: batch.clipCount,
        instagram: prompt.instagram || null,
        userEmail: email,
        status: 'released',
      });
    }
  }

  previewPrompts.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.order - b.order);

  return json({
    date,
    totalPrompts: previewPrompts.length,
    prompts: previewPrompts,
  });
}
