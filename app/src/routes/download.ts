import type { Env } from '../types';
import { requireAuth, json } from '../lib/auth';
import { getUploadByUserAndPrompt } from '../lib/kv';

export async function handleDownload(request: Request, env: Env, params: { key: string }): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const key = decodeURIComponent(params.key);

  // Only allow downloads from the 'output/' prefix (final videos)
  if (!key.startsWith('output/')) {
    return json({ error: 'Download not allowed for this file type' }, 403);
  }

  // Find the upload record for this key to verify ownership
  const uploads = await env.DATA.list({ prefix: 'upload:' });
  let ownerId: string | null = null;

  for (const k of uploads.keys) {
    const raw = await env.DATA.get(k.name);
    if (raw) {
      const upload = JSON.parse(raw);
      if (upload.finalVideoKey === key) {
        ownerId = upload.userId;
        break;
      }
    }
  }

  // Allow if user owns this upload
  if (ownerId && ownerId !== auth.userId) {
    return json({ error: 'Not authorized to download this file' }, 403);
  }

  const object = await env.MEDIA.head(key);
  if (!object) {
    return json({ error: 'File not found' }, 404);
  }

  const filename = key.split('/').pop() || 'video.mp4';
  const stream = await env.MEDIA.get(key);
  if (!stream) {
    return json({ error: 'Could not retrieve file' }, 500);
  }

  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': object.size.toString(),
    'Cache-Control': 'no-store',
  });

  const body = 'arrayBuffer' in stream ? await stream.arrayBuffer() : stream;
  return new Response(body, { headers });
}

export async function handleDownloadByPrompt(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const url = new URL(request.url);
  const promptId = url.searchParams.get('promptId');

  if (!promptId) {
    return json({ error: 'promptId query param required' }, 400);
  }

  const upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);

  if (!upload || !upload.finalVideoKey) {
    return json({ error: 'Video not ready for download' }, 404);
  }

  if (upload.status !== 'done') {
    return json({ error: `Video is ${upload.status}. Please wait.` }, 400);
  }

  const key = upload.finalVideoKey;
  const object = await env.MEDIA.head(key);
  if (!object) {
    return json({ error: 'File not found' }, 404);
  }

  const filename = key.split('/').pop() || 'video.mp4';
  const stream = await env.MEDIA.get(key);
  if (!stream) {
    return json({ error: 'Could not retrieve file' }, 500);
  }

  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': object.size.toString(),
    'Cache-Control': 'no-store',
  });

  const body = 'arrayBuffer' in stream ? await stream.arrayBuffer() : stream;
  return new Response(body, { headers });
}
