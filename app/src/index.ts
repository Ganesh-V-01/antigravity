import type { Env } from './types';
import { handleLogin, handleLogout, handleMe, handleAdminSeed } from './routes/auth';
import { handleBatchList, handleBatchCreate, handleBatchGet, handleBatchDelete } from './routes/batch';
import { handleUserList, handleUserCreate, handleUserDelete } from './routes/users';
import { handlePromptsList, handlePromptGet } from './routes/prompts';
import { handleUploadClip, handleUploadStatus, handleChecklistUpdate } from './routes/upload';
import { handleAssemblyTrigger, handleAssemblyStatus } from './routes/assembly-worker';
import { handleDownload, handleDownloadByPrompt } from './routes/download';
import { handleMedia } from './routes/media';
import { handleOverview } from './routes/overview';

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
        ['GET', '/api/users', (r, e) => handleUserList(r, e)],
        ['POST', '/api/users', (r, e) => handleUserCreate(r, e)],
        ['GET', '/api/prompts', (r, e) => handlePromptsList(r, e)],
        ['POST', '/api/upload/clip', (r, e) => handleUploadClip(r, e)],
        ['GET', '/api/upload/status', (r, e) => handleUploadStatus(r, e)],
        ['POST', '/api/upload/checklist', (r, e) => handleChecklistUpdate(r, e)],
        ['GET', '/api/overview', (r, e) => handleOverview(r, e)],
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
  const files: Record<string, string> = {
    '/index.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Antigravity</title><link rel="stylesheet" href="/css/style.css"></head><body><div class="container"><div class="card login-card"><h1 class="title">Antigravity</h1><p class="subtitle">Prompt + Video Platform</p><form id="loginForm" class="form"><div class="field"><label for="email">Email</label><input type="email" id="email" name="email" placeholder="you@example.com" required></div><div class="field"><label for="password">Password</label><input type="password" id="password" name="password" placeholder="••••••••" required></div><div id="error" class="error" hidden></div><button type="submit" id="submitBtn" class="btn btn-primary">Sign In</button></form></div></div><script src="/js/api.js"></script><script>const form=document.getElementById('loginForm'),e=document.getElementById('error'),s=document.getElementById('submitBtn');form.addEventListener('submit',async(t)=>{t.preventDefault();e.hidden=true;s.disabled=true;s.textContent='Signing in...';try{const r=await api('/api/auth/login',{method:'POST',body:JSON.stringify({email:document.getElementById('email').value,password:document.getElementById('password').value})});window.location.href=r.user.role==='admin'?'/admin.html':'/user.html';}catch(r){e.textContent=r.message||'Login failed';e.hidden=false;s.disabled=false;s.textContent='Sign In';}});(async()=>{try{const m=await getMe();window.location.href=m.user.role==='admin'?'/admin.html':'/user.html';}catch{}})();</script></body></html>`,
    '/admin.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Antigravity — Admin</title><link rel="stylesheet" href="/css/style.css"></head><body><div class="container"><header class="topbar"><h1 class="topbar-title">Antigravity Admin</h1><button id="logoutBtn" class="btn btn-ghost">Logout</button></header><main class="main"><section class="card"><div id="overviewStats" class="stats-row" style="display:none"></div></section><section class="card"><h2 class="card-title">Create Prompt Batch</h2><form id="batchForm" class="form"><div class="field"><label for="batchName">Batch Name</label><input type="text" id="batchName" name="batchName" placeholder="Day 1 — Viral Trend" required></div><div class="field"><label for="promptFile">Prompt File (.json, .txt with {'{}'} blocks)</label><input type="file" id="promptFile" name="promptFile" accept=".json,.txt,.md" required></div><div class="field"><label for="audioFile">Audio / Song (optional)</label><input type="file" id="audioFile" name="audioFile" accept="audio/*"></div><div class="field"><label for="imageFiles">Reference Images (optional — one per prompt, in order)</label><input type="file" id="imageFiles" name="imageFiles" accept="image/*" multiple></div><div class="field"><label for="clipCount">Clips Per User</label><input type="number" id="clipCount" name="clipCount" value="2" min="1" max="10" required></div><div class="field"><label for="releaseDate">Release Date</label><input type="date" id="releaseDate" name="releaseDate" required></div><div id="batchStatus" class="status" hidden></div><button type="submit" id="batchSubmit" class="btn btn-primary">Create Batch</button></form></section><section class="card"><h2 class="card-title">Users <span id="userCount" class="text-muted"></span></h2><div id="userList"><p class="text-muted">Loading...</p></div><button id="addUserBtn" class="btn btn-secondary" style="margin-top:12px">+ Add User</button></section><section class="card"><h2 class="card-title">Batches <span id="batchCount" class="text-muted"></span></h2><div id="batchList"><p class="text-muted">Loading...</p></div></section></main></div><script src="/js/api.js"></script><script src="/js/admin.js"></script></body></html>`,
    '/user.html': `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Antigravity</title><link rel="stylesheet" href="/css/style.css"></head><body><div class="container"><header class="topbar"><h1 class="topbar-title">Antigravity</h1><button id="logoutBtn" class="btn btn-ghost">Logout</button></header><main class="main"><section class="card"><div class="card-title-row"><h2 class="card-title">Today's Prompts</h2><span id="promptCount" class="text-muted"></span></div><div id="promptsContainer"><p class="text-muted" id="loadingText">Loading prompts...</p></div></section></main></div><script src="/js/api.js"></script><script src="/js/user.js"></script></body></html>`,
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
