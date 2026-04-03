import type { Env } from '../types';
import { getUserByEmail, putUser, getSession, putSession, deleteSession } from '../lib/kv';

const SESSION_TTL_DAYS = 7;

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

async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const computed = await hashPassword(password);
  return computed === hash;
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const { email, password } = body;
  if (!email || !password) {
    return json({ error: 'Email and password are required' }, 400);
  }

  const user = await getUserByEmail(env.AUTH, email);
  if (!user) {
    return json({ error: 'Invalid credentials' }, 401);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return json({ error: 'Invalid credentials' }, 401);
  }

  const token = genId();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_DAYS * 86400;
  await putSession(env.AUTH, token, { userId: user.id, role: user.role, expiresAt });

  const headers = new Headers({
    'Content-Type': 'application/json',
    'Set-Cookie': `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_DAYS * 86400}`,
  });

  return json({ user: { id: user.id, email: user.email, role: user.role } }, 200, headers);
}

export async function handleLogout(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const cookieHeader = request.headers.get('Cookie') || '';
  const token = parseCookie(cookieHeader, 'session');

  if (token) {
    await deleteSession(env.AUTH, token);
  }

  const headers = new Headers({
    'Content-Type': 'application/json',
    'Set-Cookie': `session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
  });

  return json({ success: true }, 200, headers);
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const cookieHeader = request.headers.get('Cookie') || '';
  const token = parseCookie(cookieHeader, 'session');

  if (!token) {
    return json({ error: 'Not authenticated' }, 401);
  }

  const session = await getSession(env.AUTH, token);
  if (!session) {
    return json({ error: 'Session expired' }, 401);
  }

  if (session.expiresAt < Math.floor(Date.now() / 1000)) {
    await deleteSession(env.AUTH, token);
    return json({ error: 'Session expired' }, 401);
  }

  // Fetch user (simple import to avoid circular)
  const { getUserById } = await import('../lib/kv');
  const user = await getUserById(env.AUTH, session.userId);
  if (!user) {
    return json({ error: 'User not found' }, 401);
  }

  return json({ user: { id: user.id, email: user.email, role: user.role } });
}

export async function handleAdminSeed(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // Simple secret protection
  const secret = request.headers.get('X-Admin-Secret');
  if (secret !== 'antigravity-admin-seed') {
    return json({ error: 'Forbidden' }, 403);
  }

  const email = 'admin@antigravity.local';
  const existing = await getUserByEmail(env.AUTH, email);

  if (existing) {
    return json({ message: 'Admin already exists', user: { email: existing.email, role: existing.role } });
  }

  const passwordHash = await hashPassword('changeme123');
  const user = {
    id: genId(),
    email,
    passwordHash,
    role: 'admin' as const,
    createdAt: new Date().toISOString(),
  };

  await putUser(env.AUTH, user);
  return json({ message: 'Admin created', user: { email: user.email, role: user.role } });
}

function parseCookie(cookieHeader: string, name: string): string | null {
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? match[1] : null;
}

function json(body: unknown, status = 200, headers = new Headers()): Response {
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}
