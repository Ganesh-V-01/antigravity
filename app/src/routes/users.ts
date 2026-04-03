import type { Env } from '../types';
import { requireAdmin, json } from '../lib/auth';
import { putUser, getUserByEmail, getUserById, listUsers } from '../lib/kv';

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

async function generatePassword(): Promise<string> {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  return 'changeme_' + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, 8);
}

export async function handleUserList(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const users = await listUsers(env.AUTH);
  return json({
    users: users.map(u => ({
      id: u.id,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
    })),
  });
}

export async function handleUserCreate(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  let body: { email?: string; password?: string; role?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const { email, password, role } = body;
  if (!email || !password) {
    return json({ error: 'Email and password are required' }, 400);
  }

  if (!email.includes('@')) {
    return json({ error: 'Invalid email format' }, 400);
  }

  if (password.length < 6) {
    return json({ error: 'Password must be at least 6 characters' }, 400);
  }

  const existing = await getUserByEmail(env.AUTH, email);
  if (existing) {
    return json({ error: 'User with this email already exists' }, 409);
  }

  const passwordHash = await hashPassword(password);
  const user = {
    id: genId(),
    email: email.toLowerCase().trim(),
    passwordHash,
    role: (role === 'admin' ? 'admin' : 'user') as 'admin' | 'user',
    createdAt: new Date().toISOString(),
  };

  await putUser(env.AUTH, user);

  return json({
    user: { id: user.id, email: user.email, role: user.role, createdAt: user.createdAt },
  }, 201);
}

export async function handleUserDelete(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const { getUserById } = await import('../lib/kv');
  const user = await getUserById(env.AUTH, params.id);
  if (!user) {
    return json({ error: 'User not found' }, 404);
  }

  // Prevent deleting self
  const me = await (async () => {
    const { parseCookie } = await import('../lib/auth');
    const { getSession } = await import('../lib/kv');
    const cookie = parseCookie(request.headers.get('Cookie') || '', 'session');
    if (!cookie) return null;
    const session = await getSession(env.AUTH, cookie);
    return session ? session.userId : null;
  })();

  if (me === params.id) {
    return json({ error: 'Cannot delete your own account' }, 400);
  }

  if (user.role === 'admin') {
    const allUsers = await listUsers(env.AUTH);
    const adminCount = allUsers.filter(u => u.role === 'admin').length;
    if (adminCount <= 1) {
      return json({ error: 'Cannot delete the last admin' }, 400);
    }
  }

  await env.AUTH.delete(`user:${params.id}`);
  await env.AUTH.delete(`email:${user.email.toLowerCase()}`);

  return json({ success: true, deletedUserId: params.id });
}

export async function handleUserResetPassword(request: Request, env: Env, params: { id: string }): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405);
  }

  const user = await getUserById(env.AUTH, params.id);
  if (!user) {
    return json({ error: 'User not found' }, 404);
  }

  const newPassword = await generatePassword();
  const passwordHash = await hashPassword(newPassword);
  user.passwordHash = passwordHash;
  await putUser(env.AUTH, user);

  return json({ email: user.email, password: newPassword });
}
