// Admin dashboard

let users = [];
let batches = [];

async function init() {
  const me = await requireAuth();
  if (me.user.role !== 'admin') {
    window.location.href = '/user.html';
    return;
  }

  document.getElementById('logoutBtn').addEventListener('click', logout);
  loadOverview();

  const batchForm = document.getElementById('batchForm');
  const batchStatus = document.getElementById('batchStatus');
  batchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('batchSubmit');
    btn.disabled = true;
    btn.textContent = 'Creating...';
    batchStatus.hidden = true;

    const formData = new FormData();
    formData.append('name', document.getElementById('batchName').value);
    formData.append('promptFile', document.getElementById('promptFile').files[0]);
    const audioFile = document.getElementById('audioFile').files[0];
    if (audioFile) formData.append('audioFile', audioFile);
    const imageFiles = document.getElementById('imageFiles').files;
    for (let i = 0; i < imageFiles.length; i++) {
      formData.append('images', imageFiles[i]);
    }
    formData.append('clipCount', document.getElementById('clipCount').value);
    formData.append('releaseDate', document.getElementById('releaseDate').value);

    try {
      const res = await createBatch(formData);
      batchStatus.textContent = `Created: "${res.batch.name}" — ${res.promptsCreated} prompts.`;
      if (res.parseWarnings && res.parseWarnings.length) batchStatus.textContent += ' Warnings: ' + res.parseWarnings.join(', ');
      batchStatus.className = 'status success';
      batchStatus.hidden = false;
      batchForm.reset();
      document.getElementById('batchName').value = 'Day ' + (batches.length + 1) + ' — ';
      await Promise.all([loadUsers(), loadBatches()]);
      loadBatchEditor();
    } catch (err) {
      batchStatus.textContent = err.message;
      batchStatus.className = 'status error';
      batchStatus.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Create Batch';
    }
  });

  document.getElementById('addUserBtn').addEventListener('click', showAddUserModal);

  const jsonForm = document.getElementById('jsonBatchForm');
  const jsonStatus = document.getElementById('jsonBatchStatus');
  const jsonSubmit = document.getElementById('jsonBatchSubmit');
  jsonForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('jsonFile');
    if (!fileInput.files[0]) {
      jsonStatus.textContent = 'Please select a JSON file.';
      jsonStatus.className = 'status error';
      jsonStatus.hidden = false;
      return;
    }
    jsonSubmit.disabled = true;
    jsonSubmit.textContent = 'Processing...';
    jsonStatus.hidden = true;

    const formData = new FormData();
    formData.append('jsonFile', fileInput.files[0]);

    try {
      const res = await api('/api/batch/upload-json', { method: 'POST', body: formData });
      let msg = res.message;
      if (res.newUsers && res.newUsers.length > 0) {
        msg += '\n\nNew user credentials:\n';
        res.newUsers.forEach(function(u) {
          msg += '\n' + u.email + ' / ' + u.password;
        });
      }
      jsonStatus.innerHTML = '<pre style="white-space:pre-wrap;font-size:12px;margin-top:8px;max-height:300px;overflow-y:auto">' + escapeHtml(msg) + '</pre>';
      jsonStatus.className = 'status success';
      jsonStatus.hidden = false;
      jsonForm.reset();
      await Promise.all([loadUsers(), loadBatches()]);
      loadBatchEditor();
    } catch (err) {
      jsonStatus.textContent = err.message || 'Upload failed';
      jsonStatus.className = 'status error';
      jsonStatus.hidden = false;
    } finally {
      jsonSubmit.disabled = false;
      jsonSubmit.textContent = 'Upload JSON Batch';
    }
  });

  await Promise.all([loadUsers(), loadBatches()]);
  loadBatchEditor();
}

async function loadOverview() {
  try {
    const res = await getOverview();
    const statsEl = document.getElementById('overviewStats');
    if (statsEl && res && res.stats) {
      statsEl.style.display = 'flex';
      statsEl.innerHTML =
        '<div class="stat-box"><div class="stat-value">' + res.stats.totalBatches + '</div><div class="stat-label">Batches</div></div>' +
        '<div class="stat-box"><div class="stat-value">' + res.stats.totalUsers + '</div><div class="stat-label">Users</div></div>' +
        '<div class="stat-box"><div class="stat-value">' + res.stats.pendingVideos + '</div><div class="stat-label">Pending</div></div>' +
        '<div class="stat-box"><div class="stat-value text-success">' + res.stats.doneVideos + '</div><div class="stat-label">Done</div></div>';
    }
  } catch (err) {
    // Stats section hidden if overview endpoint unavailable
    const statsEl = document.getElementById('overviewStats');
    if (statsEl) statsEl.style.display = 'none';
  }
}

async function loadUsers() {
  try {
    const res = await getUsers();
    users = res.users;
    renderUsers();
  } catch {
    document.getElementById('userList').innerHTML = '<p class="text-muted">Failed to load users.</p>';
  }
}

async function loadBatches() {
  try {
    const res = await getBatches();
    batches = res.batches || [];
    renderBatches();
  } catch {
    document.getElementById('batchList').innerHTML = '<p class="text-muted">Failed to load batches.</p>';
  }
}

function renderUsers() {
  const container = document.getElementById('userList');
  const countEl = document.getElementById('userCount');
  if (countEl) countEl.textContent = '(' + users.length + ')';

  if (users.length === 0) {
    container.innerHTML = '<p class="text-muted">No users yet.</p>';
    return;
  }

  container.innerHTML = users.map(function(u) {
    return '<div class="user-row">' +
      '<div><strong>' + escapeHtml(u.email) + '</strong>' +
      '<span class="badge badge-' + u.role + '">' + u.role + '</span></div>' +
      '<div class="user-meta">' + new Date(u.createdAt).toLocaleDateString() + '</div>' +
      (u.role !== 'admin' ? '<button class="btn-icon" onclick="removeUser(\'' + u.id + '\', \'' + escapeHtml(u.email) + '\')" title="Remove">X</button>' : '') +
      '<button class="btn-icon btn-reset" onclick="resetPassword(\'' + u.id + '\', \'' + escapeHtml(u.email) + '\')" title="Reset Password">R</button>' +
      '</div>';
  }).join('');
}

function renderBatches() {
  const container = document.getElementById('batchList');
  const countEl = document.getElementById('batchCount');
  if (countEl) countEl.textContent = '(' + batches.length + ')';

  if (batches.length === 0) {
    container.innerHTML = '<p class="text-muted">No batches yet. Create one above.</p>';
    return;
  }

  container.innerHTML = batches.map(function(b) {
    const d = new Date(b.releaseDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const releaseDay = new Date(d);
    releaseDay.setHours(0, 0, 0, 0);
    const isReleased = releaseDay <= today;
    const label = isReleased ? 'Released' : d.toLocaleDateString();
    return '<div class="batch-row">' +
      '<div><strong>' + escapeHtml(b.name) + '</strong>' +
      '<div class="batch-meta">' + b.promptCount + ' prompts · ' + b.clipCount + ' clips/user · <span class="' + (isReleased ? 'text-success' : '') + '">' + label + '</span></div></div>' +
      (b.audioKey ? '<span class="badge badge-audio">♪</span>' : '') +
      '<button class="btn-icon btn-danger" onclick="removeBatch(\'' + b.id + '\', \'' + escapeHtml(b.name) + '\')" title="Delete">X</button>' +
      '</div>';
  }).join('');
}

function showAddUserModal() {
  const email = prompt('Enter user email:');
  if (!email) return;
  const password = prompt('Enter password (min 6 chars):');
  if (!password) return;

  createUser({ email: email, password: password, role: 'user' })
    .then(function() { alert('User created!'); loadUsers(); })
    .catch(function(err) { alert('Error: ' + err.message); });
}

window.removeUser = function(id, email) {
  if (!confirm('Remove user ' + email + '?')) return;
  deleteUser(id).then(function() { loadUsers(); }).catch(function(err) { alert('Error: ' + err.message); });
};

window.resetPassword = function(id, email) {
  if (!confirm('Reset password for ' + email + '?\n\nTheir current password will stop working.')) return;
  resetUserPassword(id).then(function(res) {
    var creds = email + ' / ' + res.password;
    if (confirm('Password reset!\n\nCredentials:\n' + creds + '\n\nCopy to clipboard?')) {
      try { navigator.clipboard.writeText(creds); } catch {}
    }
    loadUsers();
  }).catch(function(err) { alert('Error: ' + err.message); });
};

// ── Batch Editor ───────────────────────────────────────────────────────
var allBatchData = [];

function loadBatchEditor() {
  var container = document.getElementById('batchEditor');
  container.innerHTML = '<p class="text-muted">Loading...</p>';

  getAdminPrompts().then(function(res) {
    allBatchData = res.batches || [];
    renderBatchEditor(container);
  }).catch(function(err) {
    container.innerHTML = '<p class="text-muted" style="color:var(--danger)">Failed to load: ' + escHtml(err.message) + '</p>';
  });
}

function renderBatchEditor(container) {
  if (allBatchData.length === 0) {
    container.innerHTML = '<p class="text-muted">No batches yet.</p>';
    return;
  }

  var html = '';
  allBatchData.forEach(function(group) {
    var b = group.batch;
    var ps = group.prompts || [];
    html += '<div class="be-batch">';
    html += '<div class="be-batch-header" onclick="toggleBatch(\'' + b.id + '\')">';
    html += '<div>';
    html += '<div class="be-batch-name">' + escHtml(b.name) + '</div>';
    html += '<div class="be-batch-meta">' + b.releaseDate + ' &middot; ' + ps.length + ' prompts &middot; ' + b.clipCount + ' clips</div>';
    html += '</div>';
    html += '<div class="be-expand" id="exp-' + b.id + '">&#9660;</div>';
    html += '</div>';

    html += '<div class="be-batch-body" id="body-' + b.id + '" style="display:none">';
    html += '<div class="be-prompt-list">';

    ps.forEach(function(p) {
      html += buildPromptEditCard(p);
    });

    html += '</div></div></div>';
  });

  container.innerHTML = html;
}

function buildPromptEditCard(p) {
  var imgThumb = p.imageUrl ? '<img src="' + p.imageUrl + '" class="be-thumb" alt="img">' : '<span class="be-no-img">No image</span>';
  var imgBtn = p.imageUrl ? 'Change Image' : 'Upload Image';
  var ig = p.instagram || {};
  var audioEl = p.audioUrl ? '<audio controls src="' + p.audioUrl + '" style="width:100%;height:36px;margin-top:6px"></audio>' : '<span class="be-no-audio">No audio</span>';

  return '<div class="be-prompt-card" id="be-p-' + p.id + '">' +
    '<div class="be-p-header">' +
      '<div class="be-p-num">#' + p.order + '</div>' +
      '<div class="be-p-email">' + escHtml(p.userEmail || p.userId) + '</div>' +
      '<button class="be-btn-danger" onclick="delPrompt(\'' + p.id + '\')">Delete</button>' +
    '</div>' +

    '<div class="be-field">' +
      '<label>SORA Prompt</label>' +
      '<textarea class="be-ta" id="tx-' + p.id + '">' + escHtml(p.text) + '</textarea>' +
    '</div>' +

    '<div class="be-row">' +
      '<div class="be-field">' +
        '<label>Instagram Handle</label>' +
        '<input type="text" class="be-input" id="hk-' + p.id + '" value="' + escHtml(ig.handle || '') + '">' +
      '</div>' +
    '</div>' +

    '<div class="be-field">' +
      '<label>Instagram Caption</label>' +
      '<textarea class="be-ta" id="cp-' + p.id + '">' + escHtml(ig.caption || '') + '</textarea>' +
    '</div>' +

    '<div class="be-row">' +
      '<div class="be-field">' +
        '<label>Reference Image</label>' +
        '<div class="be-img-row">' + imgThumb + '</div>' +
        '<input type="file" accept="image/*" id="img-' + p.id + '" style="display:none" onchange="previewImg(this)">' +
        '<button class="be-btn-secondary" onclick="document.getElementById(\'img-' + p.id + '\').click()">' + imgBtn + '</button>' +
        '<div id="img-preview-' + p.id + '"></div>' +
      '</div>' +
      '<div class="be-field">' +
        '<label>Audio</label>' +
        audioEl +
        '<input type="file" accept="audio/*" id="aud-' + p.id + '" style="display:none" onchange="showAudioName(this)">' +
        '<button class="be-btn-secondary" style="margin-top:6px" onclick="document.getElementById(\'aud-' + p.id + '\').click()">Upload Audio</button>' +
        '<div id="aud-name-' + p.id + '" style="font-size:11px;color:var(--text-muted);margin-top:4px"></div>' +
      '</div>' +
    '</div>' +

    '<div class="be-field">' +
      '<label>Clips per User: ' + p.clipCount + '</label>' +
      '<div style="font-size:12px;color:var(--text-muted)">Change this in batch settings</div>' +
    '</div>' +

    '<button class="be-btn-save" id="sv-' + p.id + '" onclick="savePrompt(\'' + p.id + '\')">Save Changes</button>' +
    '<div class="be-save-msg" id="msg-' + p.id + '"></div>' +
  '</div>';
}

window.toggleBatch = function(batchId) {
  var body = document.getElementById('body-' + batchId);
  var arrow = document.getElementById('exp-' + batchId);
  if (body.style.display === 'none') {
    body.style.display = 'block';
    arrow.innerHTML = '&#9650;';
  } else {
    body.style.display = 'none';
    arrow.innerHTML = '&#9660;';
  }
};

window.previewImg = function(input) {
  if (!input.files[0]) return;
  var id = input.id.replace('img-', '');
  var preview = document.getElementById('img-preview-' + id);
  var reader = new FileReader();
  reader.onload = function(e) {
    preview.innerHTML = '<img src="' + e.target.result + '" class="be-thumb" style="margin-top:6px">';
  };
  reader.readAsDataURL(input.files[0]);
};

window.showAudioName = function(input) {
  if (!input.files[0]) return;
  var id = input.id.replace('aud-', '');
  var el = document.getElementById('aud-name-' + id);
  el.textContent = 'Selected: ' + input.files[0].name;
};

window.savePrompt = async function(id) {
  var btn = document.getElementById('sv-' + id);
  var msg = document.getElementById('msg-' + id);
  btn.disabled = true;
  btn.textContent = 'Saving...';
  msg.textContent = '';

  var fd = new FormData();
  fd.append('text', document.getElementById('tx-' + id).value);
  fd.append('handle', document.getElementById('hk-' + id).value);
  fd.append('caption', document.getElementById('cp-' + id).value);

  var imgFile = document.getElementById('img-' + id).files[0];
  if (imgFile) fd.append('image', imgFile);
  var audFile = document.getElementById('aud-' + id).files[0];
  if (audFile) fd.append('audio', audFile);

  try {
    var res = await updateAdminPrompt(id, fd);
    msg.textContent = 'Saved!';
    msg.className = 'be-save-msg be-msg-ok';
    // Update thumbnail if image was uploaded
    if (res.prompt && res.prompt.imageUrl) {
      var card = document.getElementById('be-p-' + id);
      var thumbContainer = card.querySelector('.be-img-row');
      thumbContainer.innerHTML = '<img src="' + res.prompt.imageUrl + '" class="be-thumb" alt="img">';
      document.getElementById('img-preview-' + id).innerHTML = '';
    }
  } catch (err) {
    msg.textContent = 'Error: ' + err.message;
    msg.className = 'be-save-msg be-msg-err';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Changes';
    setTimeout(function() { msg.textContent = ''; }, 3000);
  }
};

window.delPrompt = function(id) {
  if (!confirm('Delete this prompt? This cannot be undone.')) return;
  deleteAdminPrompt(id).then(function() {
    var el = document.getElementById('be-p-' + id);
    if (el) el.remove();
  }).catch(function(err) { alert('Error: ' + err.message); });
};

window.removeBatch = function(id, name) {
  if (!confirm('Delete batch "' + name + '" and all its prompts?')) return;
  deleteBatch(id).then(function() { loadBatches(); loadBatchEditor(); }).catch(function(err) { alert('Error: ' + err.message); });
};

function loadPreviewUsers() {
  getUsers().then(function(res) {
    var select = document.getElementById('previewUser');
    if (!select) return;
    res.users.forEach(function(u) {
      var opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = u.email;
      select.appendChild(opt);
    });
  });
}

async function loadPreview() {
  var date = document.getElementById('previewDate').value;
  var userId = document.getElementById('previewUser').value;
  var container = document.getElementById('previewResults');

  if (!date) {
    container.innerHTML = '<p class="text-muted" style="margin-top:12px">Select a date to preview.</p>';
    return;
  }

  container.innerHTML = '<p class="text-muted" style="margin-top:12px">Loading...</p>';

  var url = '/api/admin/preview?date=' + date;
  if (userId) url += '&userId=' + encodeURIComponent(userId);

  try {
    var res = await api(url);
    if (res.prompts.length === 0) {
      container.innerHTML = '<p class="text-muted" style="margin-top:12px">No prompts for ' + date + '</p>';
      return;
    }
    var html = '<div style="margin-top:12px;display:flex;flex-direction:column;gap:10px">';
    var currentBatch = '';
    res.prompts.forEach(function(p) {
      if (p.batchName !== currentBatch) {
        html += '<div style="font-size:13px;font-weight:700;color:var(--accent);padding-top:8px">' + escapeHtml(p.batchName) + ' — ' + p.userEmail + '</div>';
        currentBatch = p.batchName;
      }
      html += '<div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px;font-size:13px">';
      html += '<div style="color:var(--text-muted);margin-bottom:4px">#' + p.order + ' · ' + (p.instagram && p.instagram.handle ? escapeHtml(p.instagram.handle) : '') + '</div>';
      html += '<div style="margin-bottom:6px;white-space:pre-wrap;word-break:break-word">' + escapeHtml(p.text) + '</div>';
      if (p.instagram && p.instagram.caption) {
        html += '<div style="color:#f06432;font-size:12px">Caption: ' + escapeHtml(p.instagram.caption) + '</div>';
      }
      html += '</div>';
    });
    html += '</div>';
    container.innerHTML = '<p style="font-size:12px;color:var(--text-muted);margin-bottom:8px">' + res.totalPrompts + ' prompt(s) on ' + date + '</p>' + html;
  } catch (err) {
    container.innerHTML = '<p class="text-muted" style="margin-top:12px;color:var(--danger)">Error: ' + escapeHtml(err.message) + '</p>';
  }
}

// Init preview
document.getElementById('previewBtn').addEventListener('click', loadPreview);
document.getElementById('previewDate').valueAsDate = new Date();
loadPreviewUsers();

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

init();
