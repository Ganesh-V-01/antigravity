import type { Env } from '../types';
import { requireAuth, json } from '../lib/auth';
import { getUploadByUserAndPrompt, putUploadByUserAndPrompt } from '../lib/kv';
import { uploadToR2, buildR2Key } from '../lib/r2';

function genId(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

export async function handleUploadClip(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Failed to parse form data' }, 400);
  }

  const promptId = formData.get('promptId') as string;
  const clip = formData.get('clip') as File | null;
  const clipIndex = parseInt(formData.get('clipIndex') as string || '0', 10);

  if (!promptId) {
    return json({ error: 'promptId is required' }, 400);
  }

  if (!clip || !(clip instanceof File) || clip.size === 0) {
    return json({ error: 'A video clip file is required' }, 400);
  }

  // Validate file type
  const allowedTypes = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/mpeg', 'video/3gpp'];
  const allowedExtensions = ['.mp4', '.mov', '.webm', '.mkv', '.avi', '.3gp'];
  const ext = clip.name.toLowerCase().match(/\.[^.]+$/)?.[0] || '';
  const isAllowed = allowedTypes.includes(clip.type) || allowedExtensions.includes(ext);

  if (!isAllowed) {
    return json({ error: 'Unsupported file type. Upload MP4, MOV, WebM, or MKV.' }, 400);
  }

  // Max 500MB per clip
  if (clip.size > 500 * 1024 * 1024) {
    return json({ error: 'Clip too large. Maximum 500MB per clip.' }, 400);
  }

  // Find the batch for this prompt
  const batches = await import('../lib/kv').then(m => m.listBatches(env.DATA));
  let targetBatch = null;
  let targetPrompt = null;

  for (const batch of batches) {
    const prompts = await import('../lib/kv').then(m => m.listPromptsByBatch(env.DATA, batch.id));
    const prompt = prompts.find(p => p.id === promptId);
    if (prompt) {
      targetBatch = batch;
      targetPrompt = prompt;
      break;
    }
  }

  if (!targetBatch || !targetPrompt) {
    return json({ error: 'Prompt not found' }, 404);
  }

  // Check release date
  const today = new Date().toISOString().split('T')[0];
  if (targetBatch.releaseDate > today) {
    return json({ error: 'This batch has not been released yet' }, 403);
  }

  // Check user access
  const isBatchWide = targetPrompt.userId.startsWith('batch:');
  if (!isBatchWide && targetPrompt.userId !== auth.userId) {
    return json({ error: 'Not authorized for this prompt' }, 403);
  }

  // Get or create upload record
  let upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);

  if (upload && upload.status === 'done') {
    return json({ error: 'This prompt has already been processed. Download is available.' }, 400);
  }

  if (!upload) {
    upload = {
      id: genId(),
      promptId,
      userId: auth.userId,
      clips: [],
      finalVideoKey: null,
      status: 'pending',
      checklist: { reviewedPrompt: false, createdOnSora: false, uploadedClips: false },
      createdAt: new Date().toISOString(),
    };
  }

  // Upload clip to R2
  const extName = clip.name.toLowerCase().match(/\.[^.]+$/)?.[0] || '.mp4';
  const r2Key = buildR2Key('clips', `${auth.userId}_${promptId}_${clipIndex}${extName}`);
  const buffer = await clip.arrayBuffer();
  await uploadToR2(env.MEDIA, r2Key, buffer, clip.type || 'video/mp4');

  // Update clips array — replace or append
  upload.clips[clipIndex] = r2Key;
  // Clean up undefined entries
  upload.clips = upload.clips.filter(Boolean);

  // Check if all clips are uploaded
  if (upload.clips.length >= targetBatch.clipCount) {
    upload.status = 'processing';
    await putUploadByUserAndPrompt(env.DATA, upload);

    // Trigger assembly asynchronously (fire-and-forget)
    // Assembly will update the upload record to 'done' when complete
    assembleInBackground(env, promptId, auth.userId).catch(() => {});
  } else {
    await putUploadByUserAndPrompt(env.DATA, upload);
  }

  return json({
    uploadId: upload.id,
    clipIndex,
    clipsUploaded: upload.clips.length,
    clipCount: targetBatch.clipCount,
    status: upload.status,
    message: upload.status === 'processing'
      ? 'All clips uploaded. Assembly started automatically.'
      : `${upload.clips.length}/${targetBatch.clipCount} clips uploaded.`,
  }, 201);
}

async function assembleInBackground(env: Env, promptId: string, userId: string): Promise<void> {
  const timeoutMs = 180_000; // 3 min max for video processing
  const { assembleVideo } = await import('./assembly-worker');

  await Promise.race([
    assembleVideo(env, promptId, userId),
    new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
  ]);
}

export async function handleChecklistUpdate(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let body: { promptId?: string; item?: string; checked?: boolean };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const { promptId, item, checked } = body;
  if (!promptId || !item || typeof checked !== 'boolean') {
    return json({ error: 'promptId, item, and checked are required' }, 400);
  }

  const allowed = ['reviewedPrompt', 'createdOnSora', 'uploadedClips'];
  if (!allowed.includes(item)) {
    return json({ error: 'Invalid checklist item' }, 400);
  }

  let upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);
  if (!upload) {
    upload = {
      id: genId(),
      promptId,
      userId: auth.userId,
      clips: [],
      finalVideoKey: null,
      status: 'pending',
      checklist: { reviewedPrompt: false, createdOnSora: false, uploadedClips: false },
      createdAt: new Date().toISOString(),
    };
  }

  upload.checklist[item] = checked;
  await putUploadByUserAndPrompt(env.DATA, upload);

  return json({ checklist: upload.checklist });
}

export async function handleUploadStatus(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const url = new URL(request.url);
  const promptId = url.searchParams.get('promptId');

  if (!promptId) {
    return json({ error: 'promptId query param required' }, 400);
  }

  const upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);
  if (!upload) {
    return json({ status: 'pending', clipsUploaded: 0, clipCount: 0 });
  }

  return json({
    status: upload.status,
    clipsUploaded: upload.clips.length,
    clipCount: 0, // caller should know this from prompts endpoint
    finalVideoUrl: upload.finalVideoKey
      ? `/api/download/${encodeURIComponent(upload.finalVideoKey)}`
      : null,
  });
}
