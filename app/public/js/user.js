// User dashboard — prompts, uploads, downloads

let prompts = [];
let currentUser = null;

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
      countEl.textContent = prompts.length > 0 ? `(${prompts.length} active)` : '';
    }

    if (prompts.length === 0) {
      container.innerHTML = '<p class="text-muted">No prompts available yet. Admin will upload batches when ready.</p>';
      return;
    }

    container.innerHTML = prompts.map(p => buildPromptCard(p)).join('');

    // Attach event listeners
    prompts.forEach(p => {
      setupCopyButton(p.id, p.text);
      setupUploadArea(p);
      setupChecklist(p);
    });

  } catch (err) {
    if (loading) loading.textContent = 'Failed to load prompts. Refresh to try again.';
  }
}

function buildPromptCard(prompt) {
  const done = prompt.status === 'done';
  const processing = prompt.status === 'processing';
  const clipsStr = `${prompt.clipsUploaded}/${prompt.clipCount}`;
  const allUploaded = prompt.clipsUploaded >= prompt.clipCount;

  let statusClass = 'status-pending';
  let statusText = 'Pending';
  if (done) { statusClass = 'status-done'; statusText = 'Ready'; }
  else if (processing) { statusClass = 'status-processing'; statusText = 'Processing...'; }
  else if (allUploaded) { statusClass = 'status-uploading'; statusText = 'All clips ready'; }

  let downloadSection = '';
  if (done) {
    const igCaption = prompt.instagram?.caption ? escapeHtml(prompt.instagram.caption) : '';
    const igHandle = prompt.instagram?.handle ? escapeHtml(prompt.instagram.handle) : '';
    downloadSection = `
      ${igCaption ? `<div class="ig-caption-box"><div class="ig-caption-header">📋 Instagram Caption</div><div class="ig-caption-text" id="ig-caption-${prompt.id}">${igCaption}</div><button class="btn-copy-ig" onclick="copyIgCaption('${prompt.id}')">Copy Caption</button></div>` : ''}
      ${igHandle ? `<div class="ig-handle-display">Post as: ${igHandle}</div>` : ''}
      <a href="/api/download/by-prompt?promptId=${encodeURIComponent(prompt.id)}"
         class="btn-download"
         download
         onclick="this.classList.add('downloading'); this.textContent='Downloading...'">
        Download Final Video
      </a>`;
  } else if (processing) {
    downloadSection = `
      <div class="processing-msg">
        <div class="spinner"></div>
        Auto-processing your clips...
      </div>`;
  }

  return `
    <div class="prompt-card" id="card-${prompt.id}">
      <div class="prompt-header">
        <div>
          <h3 class="prompt-title">${escapeHtml(prompt.batchName || 'Prompt ' + prompt.order)}</h3>
          <span class="prompt-order">#${prompt.order}</span>
        </div>
        <span class="status-badge ${statusClass}">${statusText}</span>
      </div>

      <div class="prompt-text" id="text-${prompt.id}">${escapeHtml(prompt.text)}</div>

      ${prompt.imageUrl ? `<img src="${prompt.imageUrl}" alt="Reference" class="ref-image" loading="lazy">` : ''}

      <div class="checklist-section" id="checklist-${prompt.id}">
        <div class="checklist-item ${prompt.checklist.reviewedPrompt ? 'checked' : ''}" onclick="toggleChecklist('${prompt.id}', 'reviewedPrompt', this)">
          <span class="checklist-box">${prompt.checklist.reviewedPrompt ? '✓' : ''}</span>
          <span>Reviewed prompt</span>
        </div>
        <div class="checklist-item ${prompt.checklist.createdOnSora ? 'checked' : ''}" onclick="toggleChecklist('${prompt.id}', 'createdOnSora', this)">
          <span class="checklist-box">${prompt.checklist.createdOnSora ? '✓' : ''}</span>
          <span>Created video on SORA</span>
        </div>
        <div class="checklist-item ${prompt.checklist.uploadedClips || prompt.status === 'done' ? 'checked' : ''} ${prompt.status === 'done' ? 'locked' : ''}" onclick="${prompt.status === 'done' ? '' : `toggleChecklist('${prompt.id}', 'uploadedClips', this)`}">
          <span class="checklist-box">${prompt.checklist.uploadedClips || prompt.status === 'done' ? '✓' : ''}</span>
          <span>Uploaded clips ${prompt.status === 'done' ? '(auto)' : ''}</span>
        </div>
        <div class="checklist-item checked locked">
          <span class="checklist-box">✓</span>
          <span>Final video ${prompt.status === 'done' ? 'ready' : 'pending assembly'}</span>
        </div>
      </div>

      <div class="prompt-actions">
        <button class="btn-copy" id="copy-${prompt.id}" onclick="copyPrompt('${prompt.id}')">Copy Prompt</button>
        ${prompt.audioUrl ? `<a href="${prompt.audioUrl}" class="btn-ref" target="_blank" rel="noopener">♪ Audio Ref</a>` : ''}
      </div>

      <div class="upload-section">
        <div class="upload-header">
          <span class="upload-label">Upload Clips</span>
          <span class="upload-progress" id="progress-${prompt.id}">
            <span class="${prompt.clipsUploaded > 0 ? 'done' : ''}">${clipsStr}</span>
            clips
          </span>
        </div>

        <div class="clip-slots" id="slots-${prompt.id}">
          ${buildClipSlots(prompt)}
        </div>

        ${allUploaded && !done && !processing ? `
          <div class="waiting-msg">All clips uploaded. Waiting for processing...</div>
        ` : ''}

        ${downloadSection}
      </div>
    </div>
  `;
}

function buildClipSlots(prompt) {
  let html = '';
  for (let i = 0; i < prompt.clipCount; i++) {
    const uploaded = prompt.clipsUploaded > i;
    const slotClass = uploaded ? 'slot-filled' : 'slot-empty';
    const slotContent = uploaded
      ? `<span class="slot-check">✓</span><span class="slot-label">Clip ${i + 1}</span>`
      : `<span class="slot-label">Clip ${i + 1}</span><span class="slot-add">+</span>`;

    html += `
      <div class="clip-slot ${slotClass}" id="slot-${prompt.id}-${i}">
        ${slotContent}
        ${!uploaded ? `<input type="file" accept="video/*" id="file-${prompt.id}-${i}" style="display:none" onchange="handleClipSelect('${prompt.id}', ${i}, this)">` : ''}
      </div>`;
  }
  return html;
}

function setupCopyButton(id, text) {
  // Already handled by inline onclick
}

function setupChecklist(prompt) {
  // Auto-check "reviewedPrompt" if clips are already uploaded
  const upload = prompt;
  if ((upload.clipsUploaded > 0 || upload.status === 'done') && !prompt.checklist.reviewedPrompt) {
    toggleChecklistSilent(prompt.id, 'reviewedPrompt', true);
  }
  if ((upload.clipsUploaded > 0 || upload.status === 'done') && !prompt.checklist.createdOnSora) {
    toggleChecklistSilent(prompt.id, 'createdOnSora', true);
  }
  if (upload.status === 'done' && !prompt.checklist.uploadedClips) {
    toggleChecklistSilent(prompt.id, 'uploadedClips', true);
  }
}

async function toggleChecklistSilent(promptId, item, checked) {
  try {
    await updateChecklist(promptId, item, checked);
    // Update local state
    const p = prompts.find(p => p && p.id === promptId);
    if (p && p.checklist) p.checklist[item] = checked;
  } catch { /* silent fail for auto-check */ }
}

window.toggleChecklist = async function(promptId, item, el) {
  if (el && el.classList.contains('locked')) return;
  const currentChecked = el ? el.classList.contains('checked') : false;
  const newChecked = !currentChecked;

  // Optimistic UI update
  if (el) {
    el.classList.toggle('checked', newChecked);
    const box = el.querySelector('.checklist-box');
    if (box) box.textContent = newChecked ? '✓' : '';
  }

  try {
    const res = await updateChecklist(promptId, item, newChecked);
    // Sync with server response
    const p = prompts.find(p => p && p.id === promptId);
    if (p && p.checklist) p.checklist = res.checklist;
  } catch (err) {
    // Revert on error
    if (el) {
      el.classList.toggle('checked', currentChecked);
      const box = el.querySelector('.checklist-box');
      if (box) box.textContent = currentChecked ? '✓' : '';
    }
  }
};

window.copyIgCaption = async function(promptId) {
  const el = document.getElementById('ig-caption-' + promptId);
  if (!el) return;
  const caption = el.textContent || '';

  try {
    await navigator.clipboard.writeText(caption);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = caption;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  // Show copied feedback
  const btn = document.querySelector(`#ig-caption-${promptId}`)?.parentElement?.querySelector('.btn-copy-ig');
  if (btn) {
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove('copied');
    }, 2000);
  }
};

window.copyPrompt = async function(id) {
  const textEl = document.getElementById('text-' + id);
  if (!textEl) return;
  const text = textEl.textContent;

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  const btn = document.getElementById('copy-' + id);
  if (btn) {
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = 'Copy Prompt';
      btn.classList.remove('copied');
    }, 2000);
  }
};

function setupUploadArea(prompt) {
  for (let i = 0; i < prompt.clipCount; i++) {
    const slot = document.getElementById(`slot-${prompt.id}-${i}`);
    if (!slot) continue;

    // Click to select file
    slot.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const fileInput = document.getElementById(`file-${prompt.id}-${i}`);
      if (fileInput) fileInput.click();
    });

    // Drag and drop
    slot.addEventListener('dragover', (e) => {
      e.preventDefault();
      slot.classList.add('slot-dragover');
    });
    slot.addEventListener('dragleave', () => {
      slot.classList.remove('slot-dragover');
    });
    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      slot.classList.remove('slot-dragover');
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        const fileInput = document.getElementById(`file-${prompt.id}-${i}`);
        if (fileInput) {
          // Create a DataTransfer to set file input value (not directly possible, but we can use handleClipSelect)
          const dt = new DataTransfer();
          dt.items.add(files[0]);
          fileInput.files = dt.files;
          handleClipSelect(prompt.id, i, fileInput);
        }
      }
    });
  }

  // Poll for pending → processing transition
  if (prompt.status === 'pending' && prompt.clipsUploaded > 0) {
    pollPendingStatus(prompt.id);
  }
}

let pendingPollers = {};

async function pollPendingStatus(promptId) {
  if (pendingPollers[promptId]) return;
  pendingPollers[promptId] = true;

  async function check() {
    if (!pendingPollers[promptId]) return;
    try {
      const status = await getUploadStatus(promptId);
      if (status.status === 'processing') {
        // Update card and start assembly polling
        const card = document.getElementById('card-' + promptId);
        if (card) {
          const badge = card.querySelector('.status-badge');
          if (badge) {
            badge.className = 'status-badge status-processing';
            badge.textContent = 'Processing...';
          }
        }
        pollAssembly(promptId);
        delete pendingPollers[promptId];
        return;
      }
      if (status.status === 'done') {
        // Assembly already done
        loadPrompts();
        delete pendingPollers[promptId];
        return;
      }
      // Still pending, check again in 15s
      setTimeout(check, 15000);
    } catch {
      setTimeout(check, 15000);
    }
  }

  setTimeout(check, 15000);
}

window.handleClipSelect = async function(promptId, clipIndex, input) {
  const file = input.files[0];
  if (!file) return;

  const slot = document.getElementById(`slot-${promptId}-${clipIndex}`);
  if (!slot) return;

  // Show uploading state
  slot.classList.add('slot-uploading');
  slot.innerHTML = `<span class="slot-label">Uploading...</span><div class="mini-spinner"></div>`;

  const formData = new FormData();
  formData.append('promptId', promptId);
  formData.append('clipIndex', String(clipIndex));
  formData.append('clip', file);

  try {
    const res = await uploadClip(formData);
    updatePromptState(promptId, res);
  } catch (err) {
    // Restore slot on error
    slot.classList.remove('slot-uploading');
    slot.classList.add('slot-error');
    slot.innerHTML = `<span class="slot-label">Error: ${escapeHtml(err.message)}</span><span class="slot-add">↻</span>`;
    setTimeout(() => {
      slot.classList.remove('slot-error');
      const fileInput = document.getElementById(`file-${promptId}-${clipIndex}`);
      slot.innerHTML = `<span class="slot-label">Clip ${clipIndex + 1}</span><span class="slot-add">+</span>${fileInput ? `<input type="file" accept="video/*" id="file-${promptId}-${clipIndex}" style="display:none" onchange="handleClipSelect('${promptId}', ${clipIndex}, this)">` : ''}`;
    }, 3000);
  }
};

function updatePromptState(promptId, res) {
  // Update progress counter
  const progressEl = document.getElementById(`progress-${promptId}`);
  if (progressEl) {
    progressEl.innerHTML = `<span class="done">${res.clipsUploaded}/${res.clipCount}</span> clips`;
  }

  // Update the card's state
  const card = document.getElementById(`card-${promptId}`);
  if (!card) return;

  if (res.status === 'done') {
    // Replace card with updated version
    const updatedPrompt = { ...prompts.find(p => p.id === promptId), ...res };
    const idx = prompts.findIndex(p => p.id === promptId);
    if (idx >= 0) prompts[idx] = updatedPrompt;
    card.outerHTML = buildPromptCard(updatedPrompt);
  } else if (res.status === 'processing') {
    // Update status badge
    const badge = card.querySelector('.status-badge');
    if (badge) {
      badge.className = 'status-badge status-processing';
      badge.textContent = 'Processing...';
    }

    // Show processing message
    let uploadSection = card.querySelector('.upload-section');
    if (uploadSection) {
      const existingMsg = uploadSection.querySelector('.processing-msg');
      if (!existingMsg) {
        const waiting = uploadSection.querySelector('.waiting-msg');
        if (waiting) waiting.remove();
        const div = document.createElement('div');
        div.className = 'processing-msg';
        div.innerHTML = '<div class="spinner"></div> Auto-processing your clips...';
        uploadSection.appendChild(div);
      }
    }

    // Poll assembly status every 10s
    pollAssembly(promptId);
  } else {
    // Update individual slot
    const slot = document.getElementById(`slot-${promptId}-${res.clipIndex}`);
    if (slot) {
      slot.classList.remove('slot-uploading');
      slot.classList.add('slot-filled');
      slot.innerHTML = `<span class="slot-check">✓</span><span class="slot-label">Clip ${res.clipIndex + 1}</span>`;
    }
  }
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

let pollTimers = {};

async function pollAssembly(promptId) {
  if (pollTimers[promptId]) return;
  pollTimers[promptId] = true;

  async function check() {
    try {
      const status = await getAssemblyStatus(promptId);
      if (status.status === 'done' && status.finalVideoUrl) {
        // Update the card to show download button
        const card = document.getElementById('card-' + promptId);
        if (card) {
          // Find and update the status badge
          const badge = card.querySelector('.status-badge');
          if (badge) {
            badge.className = 'status-badge status-done';
            badge.textContent = 'Ready';
          }
          // Remove processing message and add download button
          const uploadSection = card.querySelector('.upload-section');
          if (uploadSection) {
            const processingMsg = uploadSection.querySelector('.processing-msg');
            if (processingMsg) processingMsg.remove();
            const waitingMsg = uploadSection.querySelector('.waiting-msg');
            if (waitingMsg) waitingMsg.remove();

            const existingBtn = uploadSection.querySelector('.btn-download');
            if (!existingBtn) {
              const btn = document.createElement('a');
              btn.href = status.finalVideoUrl;
              btn.className = 'btn-download';
              btn.download = '';
              btn.textContent = 'Download Final Video';
              btn.onclick = function() {
                btn.textContent = 'Downloading...';
                btn.classList.add('downloading');
              };
              uploadSection.appendChild(btn);
            }
          }
        }
        delete pollTimers[promptId];
        return;
      }

      if (status.status === 'error') {
        const card = document.getElementById('card-' + promptId);
        if (card) {
          const badge = card.querySelector('.status-badge');
          if (badge) {
            badge.className = 'status-badge status-pending';
            badge.textContent = 'Error — Retry';
          }
        }
        delete pollTimers[promptId];
        return;
      }

      // Still processing — check again in 10s
      setTimeout(check, 10000);
    } catch {
      // Network error — retry in 10s
      setTimeout(check, 10000);
    }
  }

  // Start polling
  setTimeout(check, 5000);
}

init();
