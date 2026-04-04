import type { Env } from './types';
import { handleLogin, handleLogout, handleMe, handleAdminSeed } from './routes/auth';
import { handleBatchList, handleBatchCreate, handleBatchGet, handleBatchDelete } from './routes/batch';
import { handleBatchUploadJson } from './routes/batch-json';
import { handleUserList, handleUserCreate, handleUserDelete, handleUserResetPassword } from './routes/users';
import { handlePromptsList, handlePromptGet } from './routes/prompts';
import { handlePromptGet as handleAdminPromptGet, handlePromptUpdate, handlePromptDelete, handleAdminPrompts } from './routes/prompt-edit';
import { handleUploadClip, handleUploadStatus, handleChecklistUpdate } from './routes/upload';
import { handleAssemblyTrigger, handleAssemblyStatus } from './routes/assembly-worker';
import { handleDownload, handleDownloadByPrompt } from './routes/download';
import { handleMedia } from './routes/media';
import { handleOverview } from './routes/overview';
import { handleAdminPreview } from './routes/admin-preview';

const encoder = new TextEncoder();

function matchRoute(pattern: string, pathname: string): Record<string, string> | null {
  const pParts = pattern.split('/');
  const urlParts = pathname.split('/');
  if (pParts.length !== urlParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pParts.length; i++) {
    if (pParts[i].startsWith(':')) {
      params[pParts[i].slice(1)] = urlParts[i];
    } else if (pParts[i] !== urlParts[i]) {
      return null;
    }
  }
  return params;
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method === 'OPTIONS') {
      const h = new Headers({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Secret',
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Max-Age': '86400',
      });
      return new Response(null, { headers: h });
    }

    // API routes
    if (pathname.startsWith('/api/')) {
      // Static routes
      const staticRoutes: [string, string, (r: Request, e: Env) => Promise<Response>][] = [
        ['POST', '/api/auth/login', (r, e) => handleLogin(r, e)],
        ['POST', '/api/auth/logout', (r, e) => handleLogout(r, e)],
        ['GET', '/api/auth/me', (r, e) => handleMe(r, e)],
        ['POST', '/api/auth/admin-seed', (r, e) => handleAdminSeed(r, e)],
        ['GET', '/api/batch', (r, e) => handleBatchList(r, e)],
        ['POST', '/api/batch', (r, e) => handleBatchCreate(r, e)],
        ['POST', '/api/batch/upload-json', (r, e) => handleBatchUploadJson(r, e)],
        ['GET', '/api/users', (r, e) => handleUserList(r, e)],
        ['POST', '/api/users', (r, e) => handleUserCreate(r, e)],
        ['GET', '/api/prompts', (r, e) => handlePromptsList(r, e)],
        ["GET", "/api/admin/prompts", (r, e) => handleAdminPrompts(r, e)],
        ["GET", "/api/admin/prompts/:id", (r, e, p) => handleAdminPromptGet(r, e, { id: p.id })],
        ["POST", "/api/admin/prompts/:id", (r, e, p) => handlePromptUpdate(r, e, { id: p.id })],
        ["DELETE", "/api/admin/prompts/:id", (r, e, p) => handlePromptDelete(r, e, { id: p.id })],
        ['POST', '/api/upload/clip', (r, e) => handleUploadClip(r, e)],
        ['GET', '/api/upload/status', (r, e) => handleUploadStatus(r, e)],
        ['POST', '/api/upload/checklist', (r, e) => handleChecklistUpdate(r, e)],
        ['GET', '/api/overview', (r, e) => handleOverview(r, e)],
        ['GET', '/api/admin/preview', (r, e) => handleAdminPreview(r, e)],
        ['GET', '/api/assembly/trigger', (r, e) => handleAssemblyTrigger(r, e)],
        ['GET', '/api/assembly/status', (r, e) => handleAssemblyStatus(r, e)],
        ['GET', '/api/download/by-prompt', (r, e) => handleDownloadByPrompt(r, e)],
        ['GET', '/api/health', () => Promise.resolve(new Response(JSON.stringify({ status: 'ok' }), { headers: { 'Content-Type': 'application/json' } }))],
      ];

      for (const [method, pattern, handler] of staticRoutes) {
        if (request.method === method && pathname === pattern) {
          return addCors(await handler(request, env), request);
        }
      }

      // Parametric routes
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const paramRoutes: [string, string, (r: Request, e: Env, p: any) => Promise<Response>][] = [
        ['GET', '/api/batch/:id', (r, e, p) => handleBatchGet(r, e, { id: p.id })],
        ['DELETE', '/api/batch/:id', (r, e, p) => handleBatchDelete(r, e, { id: p.id })],
        ['DELETE', '/api/users/:id', (r, e, p) => handleUserDelete(r, e, { id: p.id })],
        ['POST', '/api/users/:id/reset-password', (r, e, p) => handleUserResetPassword(r, e, { id: p.id })],
        ['GET', '/api/prompts/:id', (r, e, p) => handlePromptGet(r, e, { id: p.id })],
        ['GET', '/api/media/:key(*)', (r, e, p) => handleMedia(r, e, { key: p.key })],
        ['GET', '/api/download/:key(*)', (r, e, p) => handleDownload(r, e, { key: p.key })],
      ];

      for (const [method, pattern, handler] of paramRoutes) {
        if (request.method === method) {
          const params = matchRoute(pattern, pathname);
          if (params) {
            return addCors(await handler(request, env, params), request);
          }
        }
      }

      return addCors(json({ error: 'Not found' }, 404), request);
    }

    // Static file serving
    const staticKey = pathname.startsWith('/js/') || pathname.startsWith('/css/') ? pathname : null;
    if (staticKey) {
      const ext = staticKey.substring(staticKey.lastIndexOf('.'));
      const mime: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
      const body = await serveStatic(staticKey);
      if (body) {
        return new Response(body, { headers: { 'Content-Type': mime[ext] || 'text/plain', 'Cache-Control': 'public, max-age=3600' } });
      }
    }

    if (pathname === '/') {
      return Response.redirect(`${url.origin}/index.html`, 302);
    }

    return json({ error: 'Not found' }, 404);
  },
};

async function serveStatic(key: string): Promise<Uint8Array | null> {
  // Minimal fallbacks — actual UI served from public/ directory via Cloudflare Pages assets
  const files: Record<string, string> = {
    '/index.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="refresh" content="0;url=/index.html"><title>Redirect</title></head><body><p>Loading <a href="/index.html">Antigravity</a>...</p></body></html>`,
    '/admin.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="refresh" content="0;url=/admin.html"><title>Redirect</title></head><body><p>Loading <a href="/admin.html">Admin</a>...</p></body></html>`,
    '/user.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="refresh" content="0;url=/user.html"><title>Redirect</title></head><body><p>Loading <a href="/user.html">User Dashboard</a>...</p></body></html>`,
  };
  const content = files[key];
  return content ? encoder.encode(content) : null;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function addCors(response: Response, request?: Request): Response {
  // Use the request's Origin for credentials to work — browser requires exact origin match
  const origin = request?.headers.get('Origin') || '*';
  response.headers.set('Access-Control-Allow-Origin', origin);
  if (origin !== '*') {
    response.headers.set('Access-Control-Allow-Credentials', 'true');
  }
  return response;
}

function addSecurityHeaders(response: Response): Response {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

function json(body: unknown, status = 200): Response {
  const r = new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
  return addSecurityHeaders(addCors(r));
}
