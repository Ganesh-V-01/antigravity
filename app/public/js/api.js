// Shared API client

async function api(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(endpoint, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function getMe() {
  return api('/api/auth/me');
}

async function requireAuth() {
  try {
    return await getMe();
  } catch {
    window.location.href = '/';
    throw new Error('Redirected to login');
  }
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
  window.location.href = '/';
}

// Auth
async function seedAdmin(secret) {
  return api('/api/auth/admin-seed', { method: 'POST', headers: { 'X-Admin-Secret': secret } });
}

// Batches
async function getBatches() { return api('/api/batch'); }
async function getBatch(id) { return api(`/api/batch/${id}`); }
async function createBatch(formData) { return api('/api/batch', { method: 'POST', body: formData }); }
async function deleteBatch(id) { return api(`/api/batch/${id}`, { method: 'DELETE' }); }

// Users
async function getUsers() { return api('/api/users'); }
async function createUser(data) { return api('/api/users', { method: 'POST', body: JSON.stringify(data) }); }
async function deleteUser(id) { return api(`/api/users/${id}`, { method: 'DELETE' }); }
async function resetUserPassword(id) { return api(`/api/users/${id}/reset-password`, { method: 'POST' }); }

// Admin prompts (all prompts across all batches)
async function getAdminPrompts(batchId) {
  return api('/api/admin/prompts' + (batchId ? '?batchId=' + batchId : ''));
}
async function updateAdminPrompt(id, formData) {
  return api('/api/admin/prompts/' + id, { method: 'POST', body: formData });
}
async function deleteAdminPrompt(id) {
  return api('/api/admin/prompts/' + id, { method: 'DELETE' });
}

// Prompts (user-side)
async function getPrompts(today) { return api('/api/prompts' + (today ? '?today=' + today : '')); }
async function getPrompt(id) { return api(`/api/prompts/${id}`); }

// Upload
async function uploadClip(formData) { return api('/api/upload/clip', { method: 'POST', body: formData }); }
async function getUploadStatus(promptId) { return api(`/api/upload/status?promptId=${encodeURIComponent(promptId)}`); }
async function updateChecklist(promptId, item, checked) {
  return api('/api/upload/checklist', {
    method: 'POST',
    body: JSON.stringify({ promptId, item, checked }),
  });
}

// Download
async function getDownloadUrl(promptId) { return api(`/api/download/by-prompt?promptId=${encodeURIComponent(promptId)}`); }

// Assembly
async function triggerAssembly(promptId) { return api(`/api/assembly/trigger?promptId=${encodeURIComponent(promptId)}`); }
async function getAssemblyStatus(promptId) { return api(`/api/assembly/status?promptId=${encodeURIComponent(promptId)}`); }

// Overview
async function getOverview() { return api('/api/overview'); }
