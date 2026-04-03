import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { putBatch, getBatch, putPrompt, listBatches, listPromptsByBatch } from '../lib/kv';
import { uploadToR2, buildR2Key } from '../lib/r2';
import { parsePromptFile } from '../lib/parser';

function genId(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

export async function handleBatchList(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const batches = await listBatches(env.DATA);

  // Attach prompt count per batch
  const withCounts = await Promise.all(
    batches.map(async (batch) => {
      const prompts = await listPromptsByBatch(env.DATA, batch.id);
      return {
        ...batch,
        promptCount: prompts.length,
        audioUrl: batch.audioKey ? `/api/media/${encodeURIComponent(batch.audioKey)}` : null,
      };
    })
  );

  return json({ batches: withCounts });
}

export async function handleBatchCreate(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Failed to parse form data. Ensure Content-Type is multipart/form-data.' }, 400);
  }

  const name = formData.get('name') as string;
  const clipCount = parseInt(formData.get('clipCount') as string, 10);
  const releaseDate = formData.get('releaseDate') as string;
  const userId = formData.get('userId') as string | null; // null = all users
  const promptFile = formData.get('promptFile') as File | null;
  const audioFile = formData.get('audioFile') as File | null;
  const imageFiles = (formData.getAll('images') as unknown as File[]).filter(f => f && f.size > 0);

  if (!name || !clipCount || !releaseDate || !promptFile) {
    return json({ error: 'Missing required fields: name, clipCount, releaseDate, promptFile' }, 400);
  }

  // Parse prompt file
  const parseResult = await parsePromptFile(promptFile, promptFile.type, promptFile.name);
  if (parseResult.errors.length > 0 && parseResult.prompts.length === 0) {
    return json({ error: 'Failed to parse prompt file', details: parseResult.errors }, 400);
  }

  // Upload audio if provided
  let audioKey: string | null = null;
  if (audioFile && audioFile.size > 0) {
    audioKey = buildR2Key('audio', audioFile.name);
    const buffer = await audioFile.arrayBuffer();
    await uploadToR2(env.MEDIA, audioKey, buffer, audioFile.type || 'audio/mpeg');
  }

  // Create batch
  const batchId = genId();
  const batch = {
    id: batchId,
    name,
    audioKey,
    clipCount,
    releaseDate,
    createdAt: new Date().toISOString(),
  };
  await putBatch(env.DATA, batch);

  // Create prompts
  const created: string[] = [];
  for (let i = 0; i < parseResult.prompts.length; i++) {
    const parsed = parseResult.prompts[i];
    // Match image by order if provided
    const imageFile = imageFiles.find((_, idx) => (idx % parseResult.prompts.length) + 1 === parsed.order);
    let imageKey: string | null = null;
    if (imageFile && imageFile.size > 0) {
      imageKey = buildR2Key('images', imageFile.name);
      const buffer = await imageFile.arrayBuffer();
      await uploadToR2(env.MEDIA, imageKey, buffer, imageFile.type || 'image/jpeg');
    }

    const targetUserId = userId || `batch:${batchId}:order:${parsed.order}`;

    const prompt = {
      id: genId(),
      batchId,
      userId: targetUserId,
      text: parsed.text,
      imageKey,
      order: parsed.order,
    };
    await putPrompt(env.DATA, prompt);
    created.push(prompt.id);
  }

  return json({
    batch: { ...batch, audioUrl: audioKey ? `/api/media/${encodeURIComponent(audioKey)}` : null },
    promptsCreated: created.length,
    parseWarnings: parseResult.errors,
  }, 201);
}

export async function handleBatchGet(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const batch = await getBatch(env.DATA, params.id);
  if (!batch) {
    return json({ error: 'Batch not found' }, 404);
  }

  const prompts = await listPromptsByBatch(env.DATA, params.id);

  return json({
    batch: {
      ...batch,
      audioUrl: batch.audioKey ? `/api/media/${encodeURIComponent(batch.audioKey)}` : null,
    },
    prompts: prompts.map(p => ({
      ...p,
      imageUrl: p.imageKey ? `/api/media/${encodeURIComponent(p.imageKey)}` : null,
    })),
  });
}

export async function handleBatchDelete(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const batch = await getBatch(env.DATA, params.id);
  if (!batch) {
    return json({ error: 'Batch not found' }, 404);
  }

  // Delete all prompts in this batch
  const prompts = await listPromptsByBatch(env.DATA, params.id);
  for (const prompt of prompts) {
    await env.DATA.delete(`prompt:${prompt.id}`);
  }

  // Delete batch
  await env.DATA.delete(`batch:${params.id}`);

  return json({ success: true, deleted: { batchId: params.id, promptsCount: prompts.length } });
}
