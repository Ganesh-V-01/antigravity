import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { getPrompt, putPrompt, listPromptsByBatch } from '../lib/kv';
import { uploadToR2, buildR2Key } from '../lib/r2';

function genId(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

// GET /api/prompts/:id — get single prompt
export async function handlePromptGet(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const prompt = await getPrompt(env.DATA, params.id);
  if (!prompt) return json({ error: 'Prompt not found' }, 404);

  return json({ prompt });
}

// POST /api/prompts/:id — update prompt (text, instagram, image, audio)
export async function handlePromptUpdate(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  const prompt = await getPrompt(env.DATA, params.id);
  if (!prompt) return json({ error: 'Prompt not found' }, 404);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Failed to parse form data' }, 400);
  }

  const text = formData.get('text') as string | null;
  const caption = formData.get('caption') as string | null;
  const handle = formData.get('handle') as string | null;
  const imageFile = formData.get('image') as File | null;
  const audioFile = formData.get('audio') as File | null;

  if (text) prompt.text = text;

  if (caption !== null || handle !== null) {
    prompt.instagram = {
      caption: caption ?? prompt.instagram?.caption ?? '',
      handle: handle ?? prompt.instagram?.handle ?? '',
    };
  }

  if (imageFile && imageFile.size > 0) {
    const ext = imageFile.name.toLowerCase().match(/\.[^.]+$/)?.[0] || '.jpg';
    const key = buildR2Key('images', `${prompt.id}${ext}`);
    const buffer = await imageFile.arrayBuffer();
    await uploadToR2(env.MEDIA, key, buffer, imageFile.type || 'image/jpeg');
    prompt.imageKey = key;
  }

  if (audioFile && audioFile.size > 0) {
    const ext = audioFile.name.toLowerCase().match(/\.[^.]+$/)?.[0] || '.mp3';
    const key = buildR2Key('audio', `${prompt.id}${ext}`);
    const buffer = await audioFile.arrayBuffer();
    await uploadToR2(env.MEDIA, key, buffer, audioFile.type || 'audio/mpeg');
    // Store audio key on the prompt (we'll add this to the type)
    (prompt as any).audioKey = key;
  }

  await putPrompt(env.DATA, prompt);

  return json({
    message: 'Prompt updated',
    prompt: {
      ...prompt,
      imageUrl: prompt.imageKey ? `/api/media/${encodeURIComponent(prompt.imageKey)}` : null,
      audioUrl: (prompt as any).audioKey ? `/api/media/${encodeURIComponent((prompt as any).audioKey)}` : null,
    },
  });
}

// DELETE /api/prompts/:id
export async function handlePromptDelete(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const prompt = await getPrompt(env.DATA, params.id);
  if (!prompt) return json({ error: 'Prompt not found' }, 404);

  await env.DATA.delete(`prompt:${params.id}`);
  return json({ success: true });
}

// GET /api/admin/prompts — list all prompts across all batches (for admin editor)
export async function handleAdminPrompts(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const batchId = url.searchParams.get('batchId');

  if (batchId) {
    const prompts = await listPromptsByBatch(env.DATA, batchId);
    return json({ prompts });
  }

  // Return all prompts grouped by batch
  const { listBatches } = await import('../lib/kv');
  const batches = await listBatches(env.DATA);
  const result = [];

  for (const batch of batches) {
    const prompts = await listPromptsByBatch(env.DATA, batch.id);
    result.push({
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

  return json({ batches: result });
}
