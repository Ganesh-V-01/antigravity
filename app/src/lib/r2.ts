// R2 helpers for file storage

export function getSignedUploadUrl(
  _key: string,
  _contentType: string
): string {
  // R2 presigned URLs require S3-compatible API
  // Will be implemented with Cloudflare API tokens in Phase 2
  return '';
}

export function buildR2Key(prefix: 'images' | 'audio' | 'clips' | 'output', filename: string): string {
  // Sanitize filename
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${prefix}/${Date.now()}_${safe}`;
}

export async function uploadToR2(
  media: R2Bucket,
  key: string,
  body: ArrayBuffer | ReadableStream,
  contentType: string
): Promise<string> {
  await media.put(key, body, { httpMetadata: { contentType } });
  return key;
}

export async function getDownloadUrl(_key: string): Promise<string> {
  // R2 presigned URLs — implemented in Phase 4
  return `/api/download/${encodeURIComponent(_key)}`;
}
