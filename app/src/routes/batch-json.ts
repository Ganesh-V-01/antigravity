import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { putBatch, putPrompt, getUserByEmail, putUser, listBatches } from '../lib/kv';
import { uploadToR2, buildR2Key } from '../lib/r2';

function genId(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + 'antigravity-salt-v1');
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

interface InstagramMeta {
  caption: string;
  handle: string;
}

interface JsonPrompt {
  user: string;
  username: string;
  instagram: string;
  text: string;
  image?: string; // base64 encoded image
  imageName?: string;
}

interface JsonPost {
  title: string;
  instagram: InstagramMeta;
  releaseDate: string;
  clipsPerUser: number;
  prompts: JsonPrompt[];
}

interface JsonBatch {
  batchName: string;
  audioFile?: string; // base64 encoded audio
  audioName?: string;
  posts: JsonPost[];
}

export async function handleBatchUploadJson(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Failed to parse form data' }, 400);
  }

  const jsonFile = formData.get('jsonFile') as File | null;
  if (!jsonFile || !(jsonFile instanceof File) || jsonFile.size === 0) {
    return json({ error: 'JSON file is required' }, 400);
  }

  let batchData: JsonBatch;
  try {
    const text = await jsonFile.text();
    batchData = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid JSON file' }, 400);
  }

  // Validate structure
  if (!batchData.batchName || !Array.isArray(batchData.posts) || batchData.posts.length === 0) {
    return json({ error: 'JSON must have batchName and posts array' }, 400);
  }

  // Get existing batches to check for duplicates by name
  const existingBatches = await listBatches(env.DATA);
  const existingNames = new Set(existingBatches.map(b => b.name));

  let usersCreated = 0;
  let usersSkipped = 0;
  let promptsCreated = 0;
  let batchesCreated = 0;
  let errors: string[] = [];
  const createdBatchIds: string[] = [];
  const newUsers: { email: string; password: string }[] = [];

  for (const post of batchData.posts) {
    if (!post.title || !post.releaseDate || !post.instagram || !Array.isArray(post.prompts)) {
      errors.push(`Post "${post.title || '(untitled)'}" skipped: missing required fields`);
      continue;
    }

    // Create batch if not exists
    const batchName = `${batchData.batchName} — ${post.title}`;
    let batchId: string;

    if (existingNames.has(batchName)) {
      errors.push(`Batch "${batchName}" already exists, skipping`);
      continue;
    }

    batchId = genId();
    const batch = {
      id: batchId,
      name: batchName,
      audioKey: null as string | null,
      clipCount: post.clipsPerUser || 1,
      releaseDate: post.releaseDate,
      createdAt: new Date().toISOString(),
    };
    await putBatch(env.DATA, batch);
    existingNames.add(batchName);
    batchesCreated++;
    createdBatchIds.push(batchId);

    // Pre-calculate max order for this batch BEFORE creating prompts
    const { listPromptsByBatch } = await import('../lib/kv');
    const existingPrompts = await listPromptsByBatch(env.DATA, batchId);
    let nextOrder = existingPrompts.reduce((m, p) => Math.max(m, p.order), 0) + 1;

    // Deduplicate users within this post to avoid creating same user multiple times
    const seenUsers = new Map<string, { userId: string; password?: string }>();

    // Process each prompt
    for (const p of post.prompts) {
      if (!p.user || !p.text) {
        errors.push(`Prompt skipped in "${post.title}": missing user or text`);
        continue;
      }

      // Auto-create user if not exists (deduplicated within this post)
      let userId: string;
      const emailKey = p.user.toLowerCase().trim();
      if (seenUsers.has(emailKey)) {
        const cached = seenUsers.get(emailKey)!;
        userId = cached.userId;
        usersSkipped++;
      } else {
        const existingUser = await getUserByEmail(env.AUTH, emailKey);
        if (existingUser) {
          usersSkipped++;
          userId = existingUser.id;
          seenUsers.set(emailKey, { userId });
        } else {
          const password = `changeme_${genId().slice(0, 8)}`;
          const passwordHash = await hashPassword(password);
          const user = {
            id: genId(),
            email: emailKey,
            passwordHash,
            role: 'user' as const,
            createdAt: new Date().toISOString(),
          };
          await putUser(env.AUTH, user);
          usersCreated++;
          userId = user.id;
          newUsers.push({ email: user.email, password });
          seenUsers.set(emailKey, { userId, password });
        }
      }

      const prompt = {
        id: genId(),
        batchId,
        userId,
        text: p.text,
        imageKey: null as string | null,
        order: nextOrder++,
        instagram: {
          caption: post.instagram.caption,
          handle: p.instagram || post.instagram.handle,
        },
      };
      await putPrompt(env.DATA, prompt);
      promptsCreated++;
    }
  }

  return json({
    success: true,
    batchesCreated,
    usersCreated,
    usersSkipped,
    promptsCreated,
    errors: errors.length > 0 ? errors : undefined,
    newUsers: newUsers.length > 0 ? newUsers : undefined,
    message: `Done! Created ${batchesCreated} batch(es), ${usersCreated} new user(s), ${promptsCreated} prompt(s). ${usersSkipped} users already existed.`,
  }, 201);
}
