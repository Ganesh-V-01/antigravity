import type { Env } from '../types';
import { requireAuth, json } from '../lib/auth';
import { listBatches, getBatch, getUploadByUserAndPrompt, listPromptsByBatch } from '../lib/kv';

export async function handlePromptsList(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const url = new URL(request.url);
  const batchId = url.searchParams.get('batchId');

  const batches = batchId
    ? [(await getBatch(env.DATA, batchId))].filter(Boolean)
    : await listBatches(env.DATA);

  // Use client's local date if provided, otherwise UTC
  const clientDate = url.searchParams.get('today');
  const today = clientDate
    || new Date().toISOString().split('T')[0];

  const activeBatches = batches.filter(b => b && b.releaseDate <= today);

  const prompts = [];
  for (const batch of activeBatches) {
    if (!batch) continue;

    // Get all prompts for this batch
    const batchPrompts = await listPromptsByBatch(env.DATA, batch.id);

    for (const prompt of batchPrompts) {
      // Check if this prompt belongs to this user (exact match or batch-wide)
      const isBatchWide = prompt.userId.startsWith('batch:');
      const isMine = prompt.userId === auth.userId || isBatchWide;

      if (!isMine) continue;

      // Get upload status
      const upload = await getUploadByUserAndPrompt(env.DATA, prompt.id, auth.userId);
      const clipsUploaded = upload?.clips?.length ?? 0;
      const clipCount = batch.clipCount;

      prompts.push({
        id: prompt.id,
        batchId: batch.id,
        batchName: batch.name,
        order: prompt.order,
        text: prompt.text,
        imageUrl: prompt.imageKey ? `/api/media/${encodeURIComponent(prompt.imageKey)}` : null,
        audioUrl: batch.audioKey ? `/api/media/${encodeURIComponent(batch.audioKey)}` : null,
        clipCount,
        clipsUploaded,
        status: upload?.status ?? 'pending',
        checklist: upload?.checklist ?? { reviewedPrompt: false, createdOnSora: false, uploadedClips: false },
        instagram: prompt.instagram || null,
        finalVideoUrl: upload?.finalVideoKey
          ? `/api/download/${encodeURIComponent(upload.finalVideoKey)}`
          : null,
      });
    }
  }

  prompts.sort((a, b) => a.order - b.order);

  return json({ prompts, total: prompts.length });
}

export async function handlePromptGet(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  // Find prompt across all batches
  const batches = await listBatches(env.DATA);
  for (const batch of batches) {
    if (!batch) continue;
    if (batch.releaseDate > new Date().toISOString().split('T')[0]) continue;

    const prompts = await listPromptsByBatch(env.DATA, batch.id);
    const prompt = prompts.find(p => p.id === params.id);

    if (prompt) {
      const isBatchWide = prompt.userId.startsWith('batch:');
      const isMine = prompt.userId === auth.userId || isBatchWide;

      if (!isMine) return json({ error: 'Not found' }, 404);

      const upload = await getUploadByUserAndPrompt(env.DATA, prompt.id, auth.userId);

      return json({
        id: prompt.id,
        batchId: batch.id,
        batchName: batch.name,
        order: prompt.order,
        text: prompt.text,
        imageUrl: prompt.imageKey ? `/api/media/${encodeURIComponent(prompt.imageKey)}` : null,
        audioUrl: batch.audioKey ? `/api/media/${encodeURIComponent(batch.audioKey)}` : null,
        clipCount: batch.clipCount,
        clipsUploaded: upload?.clips?.length ?? 0,
        status: upload?.status ?? 'pending',
        finalVideoUrl: upload?.finalVideoKey
          ? `/api/download/${encodeURIComponent(upload.finalVideoKey)}`
          : null,
      });
    }
  }

  return json({ error: 'Prompt not found' }, 404);
}
