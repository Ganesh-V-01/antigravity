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

window.removeBatch = function(id, name) {
  if (!confirm('Delete batch "' + name + '" and all its prompts?')) return;
  deleteBatch(id).then(function() { loadBatches(); }).catch(function(err) { alert('Error: ' + err.message); });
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
