import type { Env } from '../types';
import { requireAuthResponse, json } from '../lib/auth';

export async function handleMedia(request: Request, env: Env, params: { key: string }): Promise<Response> {
  const denied = await requireAuthResponse(request, env);
  if (denied) return denied;

  const key = decodeURIComponent(params.key);
  const object = await env.MEDIA.head(key);

  if (!object) {
    return json({ error: 'File not found' }, 404);
  }

  const stream = await env.MEDIA.get(key);
  if (!stream) {
    return json({ error: 'Could not retrieve file' }, 500);
  }

  const headers = new Headers({
    'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
    'Content-Length': object.size.toString(),
    'Cache-Control': 'public, max-age=86400',
    'Accept-Ranges': 'bytes',
  });

  const range = request.headers.get('Range');
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : object.size - 1;
    headers.set('Content-Range', `bytes ${start}-${end}/${object.size}`);
    headers.set('Content-Length', String(end - start + 1));
  }

  const body = 'arrayBuffer' in stream ? await stream.arrayBuffer() : stream;
  return new Response(body, { headers });
}
