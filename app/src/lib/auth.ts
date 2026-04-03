// Auth middleware: get session from request, check role

import type { Env } from '../types';
import { getSession, getUserById } from './kv';

export interface AuthResult {
  userId: string;
  role: 'admin' | 'user';
  user: { id: string; email: string; role: 'admin' | 'user' };
}

export function parseCookie(cookieHeader: string, name: string): string | null {
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? match[1] : null;
}

export async function requireAuth(request: Request, env: Env): Promise<AuthResult | null> {
  const cookieHeader = request.headers.get('Cookie') || '';
  const token = parseCookie(cookieHeader, 'session');

  if (!token) return null;

  const session = await getSession(env.AUTH, token);
  if (!session) return null;

  if (session.expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }

  const user = await getUserById(env.AUTH, session.userId);
  if (!user) return null;

  return {
    userId: user.id,
    role: user.role,
    user: { id: user.id, email: user.email, role: user.role },
  };
}

// Returns Response on failure (for direct use in handlers), null on success
export async function requireAuthResponse(request: Request, env: Env): Promise<Response | null> {
  const result = await requireAuth(request, env);
  if (!result) {
    return json({ error: 'Not authenticated' }, 401);
  }
  return null;
}

export async function requireAdminResponse(request: Request, env: Env): Promise<Response | null> {
  const result = await requireAuth(request, env);
  if (!result) {
    return json({ error: 'Not authenticated' }, 401);
  }
  if (result.role !== 'admin') {
    return json({ error: 'Admin access required' }, 403);
  }
  return null;
}

export async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return json({ error: 'Not authenticated' }, 401);
  }
  if (auth.role !== 'admin') {
    return json({ error: 'Admin access required' }, 403);
  }
  return null; // null means auth passed
}

export async function requireUser(request: Request, env: Env): Promise<Response | null> {
  const auth = await requireAuth(request, env);
  if (!auth) {
    return json({ error: 'Not authenticated' }, 401);
  }
  return null;
}

export function json(body: unknown, status = 200, headers?: Record<string, string>): Response {
  const h = new Headers({ 'Content-Type': 'application/json', ...headers });
  return new Response(JSON.stringify(body), { status, headers: h });
}
