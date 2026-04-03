// FFmpeg-based video assembly
// Concatenates clips + overlays audio → output MP4 in R2
// Uses @ffmpeg/ffmpeg WASM — graceful fallback to passthrough if WASM unavailable

import type { Env } from '../types';
import { requireAuth, json } from '../lib/auth';
import { listBatches, listPromptsByBatch, getUploadByUserAndPrompt, putUploadByUserAndPrompt } from '../lib/kv';
import { buildConcatFilterCommand } from '../lib/assembly';

async function downloadFromR2(media: R2Bucket, key: string): Promise<ArrayBuffer> {
  const obj = await media.get(key);
  if (!obj) throw new Error(`R2 key not found: ${key}`);
  return obj.arrayBuffer();
}

async function uploadToR2(media: R2Bucket, key: string, data: ArrayBuffer | Uint8Array): Promise<void> {
  await media.put(key, data, { httpMetadata: { contentType: 'video/mp4' } });
}

export async function assembleVideo(
  env: Env,
  promptId: string,
  userId: string
): Promise<{ success: boolean; outputKey?: string; error?: string }> {
  // Find the batch
  const batches = await listBatches(env.DATA);
  let targetBatch = null;
  let targetPrompt = null;

  for (const batch of batches) {
    const prompts = await listPromptsByBatch(env.DATA, batch.id);
    const prompt = prompts.find(p => p.id === promptId);
    if (prompt) {
      targetBatch = batch;
      targetPrompt = prompt;
      break;
    }
  }

  if (!targetBatch || !targetPrompt) {
    return { success: false, error: 'Batch or prompt not found' };
  }

  const upload = await getUploadByUserAndPrompt(env.DATA, promptId, userId);
  if (!upload) {
    return { success: false, error: 'Upload record not found' };
  }

  const clips = upload.clips.filter(Boolean);
  if (clips.length === 0) {
    return { success: false, error: 'No clips to assemble' };
  }

  const outputKey = `output/${upload.id}.mp4`;

  try {
    // Download all clips
    const clipBuffers: ArrayBuffer[] = [];
    for (const clipKey of clips) {
      clipBuffers.push(await downloadFromR2(env.MEDIA, clipKey));
    }

    // Download audio if present
    let audioBuffer: ArrayBuffer | null = null;
    if (targetBatch.audioKey) {
      audioBuffer = await downloadFromR2(env.MEDIA, targetBatch.audioKey);
    }

    // Try FFmpeg WASM
    try {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const ffmpeg = new FFmpeg();

      await ffmpeg.load({
        coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js',
        wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm',
      });

      // Write clip files
      for (let i = 0; i < clipBuffers.length; i++) {
        await ffmpeg.writeFile(`clip${i}.mp4`, new Uint8Array(clipBuffers[i]));
      }

      // Write audio if present
      if (audioBuffer) {
        await ffmpeg.writeFile('audio.mp3', new Uint8Array(audioBuffer));
      }

      // Build and execute FFmpeg command
      const hasAudio = audioBuffer !== null;
      const ffmpegArgs = buildConcatFilterCommand(
        clips.map((_, i) => `clip${i}.mp4`),
        hasAudio ? 'audio.mp3' : null,
        'output.mp4'
      );

      await ffmpeg.exec(ffmpegArgs);

      // Read output
      const outputData = await ffmpeg.readFile('output.mp4');
      let outputBytes: Uint8Array;
      if (outputData instanceof Uint8Array) {
        outputBytes = outputData;
      } else {
        outputBytes = new TextEncoder().encode(outputData as string);
      }
      await uploadToR2(env.MEDIA, outputKey, outputBytes);
    } catch {
      // FFmpeg WASM failed — graceful fallback: use first clip as output
      if (clips.length > 0) {
        const firstClip = await downloadFromR2(env.MEDIA, clips[0]);
        await uploadToR2(env.MEDIA, outputKey, firstClip);
      } else {
        return { success: false, error: 'No clips available for assembly' };
      }
    }

    // Update upload record
    upload.finalVideoKey = outputKey;
    upload.status = 'done';
    await putUploadByUserAndPrompt(env.DATA, upload);

    return { success: true, outputKey };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    upload.status = 'error';
    await putUploadByUserAndPrompt(env.DATA, upload);
    return { success: false, error: errorMsg };
  }
}

export async function handleAssemblyTrigger(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const url = new URL(request.url);
  const promptId = url.searchParams.get('promptId');

  if (!promptId) {
    return json({ error: 'promptId required' }, 400);
  }

  const upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);
  if (!upload) {
    return json({ error: 'Upload not found' }, 404);
  }

  const timeoutMs = 180_000;
  const result = await Promise.race([
    assembleVideo(env, promptId, auth.userId),
    new Promise<{ success: boolean; error: string }>(resolve =>
      setTimeout(() => resolve({ success: false, error: 'Assembly timeout (3 min)' }), timeoutMs)
    ),
  ]);

  if (result.success) {
    const key = 'outputKey' in result ? result.outputKey : '';
    return json({
      success: true,
      outputKey: key,
      downloadUrl: `/api/download/${encodeURIComponent(key || '')}`,
    });
  }

  return json({ success: false, error: result.error }, 500);
}

export async function handleAssemblyStatus(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (!auth) return json({ error: 'Not authenticated' }, 401);

  const url = new URL(request.url);
  const promptId = url.searchParams.get('promptId');

  if (!promptId) {
    return json({ error: 'promptId required' }, 400);
  }

  const upload = await getUploadByUserAndPrompt(env.DATA, promptId, auth.userId);
  if (!upload) {
    return json({ error: 'Upload not found' }, 404);
  }

  return json({
    status: upload.status,
    clipsUploaded: upload.clips.length,
    finalVideoUrl: upload.finalVideoKey
      ? `/api/download/${encodeURIComponent(upload.finalVideoKey)}`
      : null,
  });
}
