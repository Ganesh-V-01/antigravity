import type { User, Session, PromptBatch, Prompt, Upload } from '../types';

// AUTH namespace helpers

// AUTH namespace helpers

export async function getUserById(auth: KVNamespace, id: string): Promise<User | null> {
  const raw = await auth.get(`user:${id}`);
  if (!raw) return null;
  return JSON.parse(raw) as User;
}

export async function getUserByEmail(auth: KVNamespace, email: string): Promise<User | null> {
  const userId = await auth.get(`email:${email.toLowerCase()}`);
  if (!userId) return null;
  return getUserById(auth, userId);
}

export async function putUser(auth: KVNamespace, user: User): Promise<void> {
  await auth.put(`user:${user.id}`, JSON.stringify(user));
  await auth.put(`email:${user.email.toLowerCase()}`, user.id);
}

export async function getSession(auth: KVNamespace, token: string): Promise<Session | null> {
  const raw = await auth.get(`session:${token}`);
  if (!raw) return null;
  return JSON.parse(raw) as Session;
}

export async function putSession(auth: KVNamespace, token: string, session: Session): Promise<void> {
  const ttl = Math.floor((session.expiresAt * 1000 - Date.now()) / 1000);
  if (ttl > 0) {
    await auth.put(`session:${token}`, JSON.stringify(session), { expirationTtl: ttl });
  }
}

export async function deleteSession(auth: KVNamespace, token: string): Promise<void> {
  await auth.delete(`session:${token}`);
}

// DATA namespace helpers

// List helpers — iterate KV with list()
export async function listUsers(auth: KVNamespace): Promise<User[]> {
  const keys = await auth.list({ prefix: 'user:' });
  const users: User[] = [];
  for (const key of keys.keys) {
    const raw = await auth.get(key.name);
    if (raw) users.push(JSON.parse(raw) as User);
  }
  return users;
}

export async function listBatches(data: KVNamespace): Promise<PromptBatch[]> {
  const keys = await data.list({ prefix: 'batch:' });
  const batches: PromptBatch[] = [];
  for (const key of keys.keys) {
    const raw = await data.get(key.name);
    if (raw) batches.push(JSON.parse(raw) as PromptBatch);
  }
  return batches.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function listPromptsByBatch(data: KVNamespace, batchId: string): Promise<Prompt[]> {
  const keys = await data.list({ prefix: 'prompt:' });
  const prompts: Prompt[] = [];
  for (const key of keys.keys) {
    const raw = await data.get(key.name);
    if (raw) {
      const p = JSON.parse(raw) as Prompt;
      if (p.batchId === batchId) prompts.push(p);
    }
  }
  return prompts.sort((a, b) => a.order - b.order);
}

export async function listPromptsByUser(data: KVNamespace, userId: string): Promise<Prompt[]> {
  const keys = await data.list({ prefix: 'prompt:' });
  const prompts: Prompt[] = [];
  for (const key of keys.keys) {
    const raw = await data.get(key.name);
    if (raw) {
      const p = JSON.parse(raw) as Prompt;
      if (p.userId === userId) prompts.push(p);
    }
  }
  return prompts.sort((a, b) => a.order - b.order);
}

export async function getUploadByPrompt(data: KVNamespace, promptId: string, userId: string): Promise<Upload | null> {
  const keys = await data.list({ prefix: 'upload:' });
  for (const key of keys.keys) {
    const raw = await data.get(key.name);
    if (raw) {
      const u = JSON.parse(raw) as Upload;
      if (u.promptId === promptId && u.userId === userId) return u;
    }
  }
  return null;
}

export async function listUploadsByPrompt(data: KVNamespace, promptId: string): Promise<Upload[]> {
  const keys = await data.list({ prefix: 'upload:' });
  const uploads: Upload[] = [];
  for (const key of keys.keys) {
    const raw = await data.get(key.name);
    if (raw) {
      const u = JSON.parse(raw) as Upload;
      if (u.promptId === promptId) uploads.push(u);
    }
  }
  return uploads;
}

export async function getUploadByUserAndPrompt(data: KVNamespace, promptId: string, userId: string): Promise<Upload | null> {
  // Key format: upload:{promptId}:{userId}
  const key = `upload:${promptId}:${userId}`;
  const raw = await data.get(key);
  if (!raw) return null;
  return JSON.parse(raw) as Upload;
}

export async function putUploadByUserAndPrompt(data: KVNamespace, upload: Upload): Promise<void> {
  const key = `upload:${upload.promptId}:${upload.userId}`;
  await data.put(key, JSON.stringify(upload));
}

export async function getBatch(data: KVNamespace, id: string): Promise<PromptBatch | null> {
  const raw = await data.get(`batch:${id}`);
  if (!raw) return null;
  return JSON.parse(raw) as PromptBatch;
}

export async function putBatch(data: KVNamespace, batch: PromptBatch): Promise<void> {
  await data.put(`batch:${batch.id}`, JSON.stringify(batch));
}

export async function getPrompt(data: KVNamespace, id: string): Promise<Prompt | null> {
  const raw = await data.get(`prompt:${id}`);
  if (!raw) return null;
  return JSON.parse(raw) as Prompt;
}

export async function putPrompt(data: KVNamespace, prompt: Prompt): Promise<void> {
  await data.put(`prompt:${prompt.id}`, JSON.stringify(prompt));
}

export async function getUpload(data: KVNamespace, id: string): Promise<Upload | null> {
  const raw = await data.get(`upload:${id}`);
  if (!raw) return null;
  return JSON.parse(raw) as Upload;
}

export async function putUpload(data: KVNamespace, upload: Upload): Promise<void> {
  await data.put(`upload:${upload.id}`, JSON.stringify(upload));
}
