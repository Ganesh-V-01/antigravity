// User dashboard — redesigned for simplicity

let prompts = [];
let currentUser = null;
let copiedTimeout = null;

async function init() {
  try {
    currentUser = await requireAuth();
  } catch {
    return;
  }

  document.getElementById('logoutBtn').addEventListener('click', logout);
  await loadPrompts();
}

async function loadPrompts() {
  const container = document.getElementById('promptsContainer');
  const loading = document.getElementById('loadingText');
  const countEl = document.getElementById('promptCount');

  try {
    const localDate = new Date().toISOString().split('T')[0];
    const res = await getPrompts(localDate);
    prompts = res.prompts || [];
    if (loading) loading.remove();

    if (countEl) {
      const done = prompts.filter(p => p.status === 'done').length;
      countEl.textContent = prompts.length > 0
        ? `${done}/${prompts.length} done`
        : '';
    }

    if (prompts.length === 0) {
      container.innerHTML = `
        <div style="text-align:center;padding:40px 20px">
          <div style="font-size:48px;margin-bottom:16px">📋</div>
          <p style="color:var(--text-muted);font-size:15px">No prompts for today.</p>
          <p style="color:var(--text-muted);font-size:13px;margin-top:8px">Check back tomorrow or ask your admin.</p>
        </div>`;
      return;
    }

    // Group by batch
    const batches = {};
    prompts.forEach(p => {
      if (!batches[p.batchName]) batches[p.batchName] = [];
      batches[p.batchName].push(p);
    });

    let html = '';
    Object.entries(batches).forEach(([batchName, batchPrompts]) => {
      html += `<div class="batch-group">`;
      html += `<div class="batch-header">${escapeHtml(batchName)}</div>`;
      batchPrompts.forEach(p => {
        html += buildPromptCard(p);
      });
      html += `</div>`;
    });

    container.innerHTML = html;

    // Attach listeners
    prompts.forEach(p => {
      setupChecklist(p);
      setupUploadArea(p);
      setupPollers(p);
    });

  } catch (err) {
    if (loading) loading.textContent = 'Failed to load. Refresh page.';
  }
}

function buildPromptCard(prompt) {
  const done = prompt.status === 'done';
  const processing = prompt.status === 'processing';
  const ig = prompt.instagram;

  const checklistDone = done
    ? 4
    : [prompt.checklist?.reviewedPrompt, prompt.checklist?.createdOnSora, prompt.checklist?.uploadedClips]
        .filter(Boolean).length;

  return `
    <div class="prompt-card" id="card-${prompt.id}">
      <div class="prompt-top">
        <div class="prompt-num">#${prompt.order}</div>
        <div class="checklist-mini">
          <span class="cl${prompt.checklist?.reviewedPrompt ? ' on' : ''}" title="Reviewed">1</span>
          <span class="cl${prompt.checklist?.createdOnSora ? ' on' : ''}" title="SORA done">2</span>
          <span class="cl${prompt.checklist?.uploadedClips || done ? ' on' : ''}" title="Clips uploaded">3</span>
          <span class="cl${done ? ' on' : ''}" title="Video ready">4</span>
        </div>
        <div class="status-dot ${done ? 'dot-done' : processing ? 'dot-proc' : 'dot-pending'}">
          ${done ? '✓ Ready' : processing ? '⚙ Processing' : '○ Pending'}
        </div>
      </div>

      ${ig ? `
      <div class="ig-row">
        <div class="ig-block">
          <div class="ig-label">Instagram Handle</div>
          <div class="ig-value-row">
            <span class="ig-value" id="handle-${prompt.id}">${escapeHtml(ig.handle || '')}</span>
            <button class="btn-copy-big" onclick="copyText('${prompt.id}', 'handle')">Copy</button>
          </div>
        </div>
        <div class="ig-block">
          <div class="ig-label">Caption</div>
          <div class="ig-value-row">
            <span class="ig-value" id="caption-${prompt.id}">${escapeHtml(ig.caption || '')}</span>
            <button class="btn-copy-big" onclick="copyText('${prompt.id}', 'caption')">Copy</button>
          </div>
        </div>
      </div>
      ` : ''}

      <div class="prompt-block">
        <div class="prompt-block-label">Prompt for SORA</div>
        <div class="prompt-block-text" id="text-${prompt.id}">${escapeHtml(prompt.text)}</div>
        <button class="btn-copy-big" onclick="copyText('${prompt.id}', 'prompt')">Copy Prompt</button>
      </div>

      ${prompt.imageUrl ? `
      <div class="img-block">
        <div class="img-block-label">Reference Image</div>
        <div class="img-row">
          <img src="${prompt.imageUrl}" alt="Reference" class="ref-thumb" loading="lazy">
          <a href="${prompt.imageUrl}" class="btn-dl-img" download target="_blank">Download Image</a>
        </div>
      </div>
      ` : ''}

      ${prompt.audioUrl ? `
      <div class="audio-block">
        <div class="audio-block-label">Audio Reference</div>
        <audio controls src="${prompt.audioUrl}" style="width:100%;margin-top:6px"></audio>
      </div>
      ` : ''}

      <div class="clips-block">
        <div class="clips-label">Upload Clips <span class="clips-count">${prompt.clipsUploaded || 0}/${prompt.clipCount}</span></div>
        <div class="clip-slots" id="slots-${prompt.id}">
          ${buildClipSlots(prompt)}
        </div>
      </div>

      ${done ? `
      <div class="done-section">
        ${ig?.caption ? `<div class="caption-reminder">Caption copied above ✓</div>` : ''}
        <a href="/api/download/by-prompt?promptId=${encodeURIComponent(prompt.id)}"
           class="btn-download-big"
           download>
          ⬇ Download Final Video
        </a>
      </div>
      ` : processing ? `
      <div class="processing-block">
        <div class="spinner"></div>
        Assembling your video...
      </div>
      ` : ''}
    </div>
  `;
}

function buildClipSlots(prompt) {
  let html = '';
  for (let i = 0; i < prompt.clipCount; i++) {
    const uploaded = (prompt.clipsUploaded || 0) > i;
    html += `
      <div class="clip-btn ${uploaded ? 'clip-done' : ''}" id="slot-${prompt.id}-${i}">
        <span>${uploaded ? '✓' : i + 1}</span>
        ${!uploaded ? `<input type="file" accept="video/*" id="file-${prompt.id}-${i}" style="display:none" onchange="handleClipSelect('${prompt.id}', ${i}, this)">` : ''}
      </div>`;
  }
  return html;
}

function setupChecklist(prompt) {
  // Auto-check first steps when clips exist
  if ((prompt.clipsUploaded > 0 || prompt.status === 'done') && !prompt.checklist?.reviewedPrompt) {
    updateChecklistSilent(prompt.id, 'reviewedPrompt', true);
  }
  if ((prompt.clipsUploaded > 0 || prompt.status === 'done') && !prompt.checklist?.createdOnSora) {
    updateChecklistSilent(prompt.id, 'createdOnSora', true);
  }
  if (prompt.status === 'done' && !prompt.checklist?.uploadedClips) {
    updateChecklistSilent(prompt.id, 'uploadedClips', true);
  }
}

function setupUploadArea(prompt) {
  for (let i = 0; i < prompt.clipCount; i++) {
    const slot = document.getElementById(`slot-${prompt.id}-${i}`);
    if (!slot) continue;

    const uploaded = (prompt.clipsUploaded || 0) > i;
    if (uploaded) continue;

    slot.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const fi = document.getElementById(`file-${prompt.id}-${i}`);
      if (fi) fi.click();
    });

    slot.addEventListener('dragover', e => { e.preventDefault(); slot.classList.add('drag'); });
    slot.addEventListener('dragleave', () => slot.classList.remove('drag'));
    slot.addEventListener('drop', e => {
      e.preventDefault();
      slot.classList.remove('drag');
      const files = e.dataTransfer?.files;
      if (files?.[0]) {
        const fi = document.getElementById(`file-${prompt.id}-${i}`);
        if (fi) { const dt = new DataTransfer(); dt.items.add(files[0]); fi.files = dt.files; handleClipSelect(prompt.id, i, fi); }
      }
    });
  }
}

function setupPollers(prompt) {
  if (prompt.status === 'pending' && (prompt.clipsUploaded || 0) > 0 && !pendingPollers[prompt.id]) {
    pollPending(prompt.id);
  }
}

window.copyText = function(promptId, type) {
  let text = '';
  if (type === 'handle') text = document.getElementById('handle-' + promptId)?.textContent || '';
  else if (type === 'caption') text = document.getElementById('caption-' + promptId)?.textContent || '';
  else if (type === 'prompt') text = document.getElementById('text-' + promptId)?.textContent || '';

  navigator.clipboard?.writeText(text).catch(() => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
  });

  // Show copied feedback on all copy buttons
  const btns = document.querySelectorAll(`[onclick="copyText('${promptId}', '${type}')"]`);
  btns.forEach(b => {
    const orig = b.textContent;
    b.textContent = 'Copied!';
    b.classList.add('copied');
    setTimeout(() => { b.textContent = orig; b.classList.remove('copied'); }, 1500);
  });
};

async function updateChecklistSilent(promptId, item, checked) {
  try {
    await updateChecklist(promptId, item, checked);
    const p = prompts.find(p => p && p.id === promptId);
    if (p && p.checklist) p.checklist[item] = checked;
  } catch {}
}

window.handleClipSelect = async function(promptId, clipIndex, input) {
  const file = input.files[0];
  if (!file) return;

  const slot = document.getElementById(`slot-${promptId}-${clipIndex}`);
  if (!slot) return;

  slot.innerHTML = `<span>...</span>`;
  slot.classList.add('clip-uploading');

  const formData = new FormData();
  formData.append('promptId', promptId);
  formData.append('clipIndex', String(clipIndex));
  formData.append('clip', file);

  try {
    const res = await uploadClip(formData);
    updatePromptState(promptId, res);
    // Auto-check steps
    const p = prompts.find(p => p && p.id === promptId);
    if (p) {
      if (!p.checklist?.reviewedPrompt) updateChecklistSilent(promptId, 'reviewedPrompt', true);
      if (!p.checklist?.createdOnSora) updateChecklistSilent(promptId, 'createdOnSora', true);
      if (!p.checklist?.uploadedClips) updateChecklistSilent(promptId, 'uploadedClips', true);
    }
  } catch (err) {
    slot.classList.remove('clip-uploading');
    slot.innerHTML = `<span>✗</span><input type="file" accept="video/*" id="file-${promptId}-${clipIndex}" style="display:none" onchange="handleClipSelect('${promptId}', ${clipIndex}, this)">`;
    alert('Upload failed: ' + err.message);
  }
};

function updatePromptState(promptId, res) {
  const p = prompts.find(p => p && p.id === promptId);
  if (!p) return;

  p.clipsUploaded = res.clipsUploaded;
  p.status = res.status;

  const card = document.getElementById('card-' + promptId);
  if (!card) return;

  if (res.status === 'done') {
    card.outerHTML = buildPromptCard(p);
    setupChecklist(p);
    setupUploadArea(p);
    setupPollers(p);
    return;
  }

  if (res.status === 'processing') {
    const badge = card.querySelector('.status-dot');
    if (badge) { badge.className = 'status-dot dot-proc'; badge.textContent = '⚙ Processing'; }
    const clipsBlock = card.querySelector('.clips-block');
    if (clipsBlock && !clipsBlock.querySelector('.processing-inline')) {
      const div = document.createElement('div');
      div.className = 'processing-inline';
      div.innerHTML = '<div class="spinner"></div> Assembling...';
      clipsBlock.appendChild(div);
    }
    pollAssembly(promptId);
    return;
  }

  // Update individual slot
  const slot = document.getElementById(`slot-${promptId}-${res.clipIndex}`);
  if (slot) {
    slot.classList.remove('clip-uploading');
    slot.classList.add('clip-done');
    slot.innerHTML = `<span>✓</span>`;
  }

  // Update count
  const count = card.querySelector('.clips-count');
  if (count) count.textContent = `${res.clipsUploaded}/${res.clipCount}`;
}

let pendingPollers = {};
let pollTimers = {};

async function pollPending(promptId) {
  if (pendingPollers[promptId]) return;
  pendingPollers[promptId] = true;
  async function check() {
    try {
      const status = await getUploadStatus(promptId);
      if (status.status === 'processing') {
        updatePromptState(promptId, { ...status, clipIndex: 0 });
        delete pendingPollers[promptId];
        return;
      }
      if (status.status === 'done') { loadPrompts(); delete pendingPollers[promptId]; return; }
      setTimeout(check, 10000);
    } catch { setTimeout(check, 15000); }
  }
  setTimeout(check, 10000);
}

async function pollAssembly(promptId) {
  if (pollTimers[promptId]) return;
  pollTimers[promptId] = true;
  async function check() {
    try {
      const status = await getAssemblyStatus(promptId);
      if (status.status === 'done') { loadPrompts(); delete pollTimers[promptId]; return; }
      if (status.status === 'error') { delete pollTimers[promptId]; return; }
      setTimeout(check, 8000);
    } catch { setTimeout(check, 10000); }
  }
  setTimeout(check, 5000);
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

init();
