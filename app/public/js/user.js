// User dashboard — simple vertical rows, one tap to copy

let prompts = [];

async function init() {
  try {
    await requireAuth();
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
      countEl.textContent = prompts.length > 0 ? done + '/' + prompts.length + ' done' : '';
    }

    if (prompts.length === 0) {
      container.innerHTML = '<p class="text-muted" style="padding:30px 0;text-align:center">No prompts for today.</p>';
      return;
    }

    container.innerHTML = prompts.map(p => buildRow(p)).join('');

    prompts.forEach(p => {
      attachRow(p);
      setupPollers(p);
    });

  } catch (err) {
    if (loading) loading.textContent = 'Failed to load. Refresh.';
  }
}

function buildRow(p) {
  const done = p.status === 'done';
  const processing = p.status === 'processing';
  const ig = p.instagram || {};

  return '<div class="row-card" id="card-' + p.id + '">' +

    // Instagram handle
    '<div class="row-line">' +
      '<div class="row-label">Instagram Handle</div>' +
      '<div class="row-value" id="handle-' + p.id + '">' + esc(ig.handle || '') + '</div>' +
      '<button class="btn-row-copy" onclick="rowCopy(\'' + p.id + '\',\'handle\')">Copy</button>' +
    '</div>' +

    // Instagram caption
    '<div class="row-line">' +
      '<div class="row-label">Instagram Caption</div>' +
      '<div class="row-value row-value-wide" id="caption-' + p.id + '">' + esc(ig.caption || '') + '</div>' +
      '<button class="btn-row-copy" onclick="rowCopy(\'' + p.id + '\',\'caption\')">Copy</button>' +
    '</div>' +

    // SORA prompt
    '<div class="row-line">' +
      '<div class="row-label">SORA Prompt</div>' +
      '<div class="row-value row-value-wide" id="text-' + p.id + '">' + esc(p.text) + '</div>' +
      '<button class="btn-row-copy" onclick="rowCopy(\'' + p.id + '\',\'prompt\')">Copy</button>' +
    '</div>' +

    // Reference image
    (p.imageUrl ? '<div class="row-line">' +
      '<div class="row-label">Reference Image</div>' +
      '<img src="' + p.imageUrl + '" class="row-thumb" alt="ref">' +
      '<a href="' + p.imageUrl + '" class="btn-row-dl" download target="_blank">Save</a>' +
    '</div>' : '') +

    // Checklist
    '<div class="check-section" id="check-' + p.id + '">' +
      '<label class="check-row">' +
        '<input type="checkbox" id="ck1-' + p.id + '" onchange="toggleCheck(\'' + p.id + '\',\'reviewedPrompt\',this.checked)" ' + (p.checklist?.reviewedPrompt ? 'checked' : '') + '>' +
        '<span>Reviewed prompt</span>' +
      '</label>' +
      '<label class="check-row">' +
        '<input type="checkbox" id="ck2-' + p.id + '" onchange="toggleCheck(\'' + p.id + '\',\'createdOnSora\',this.checked)" ' + (p.checklist?.createdOnSora ? 'checked' : '') + '>' +
        '<span>Created on SORA</span>' +
      '</label>' +
      '<label class="check-row">' +
        '<input type="checkbox" id="ck3-' + p.id + '" onchange="toggleCheck(\'' + p.id + '\',\'uploadedClips\',this.checked)" ' + (p.checklist?.uploadedClips || done ? 'checked' : '') + ' ' + (done ? 'disabled' : '') + '>' +
        '<span>Uploaded clips</span>' +
      '</label>' +
    '</div>' +

    // Clips
    '<div class="clips-section">' +
      '<div class="clips-label">Clips <span class="clips-count">' + (p.clipsUploaded || 0) + '/' + p.clipCount + '</span></div>' +
      '<div class="clip-btns" id="slots-' + p.id + '">' + buildSlots(p) + '</div>' +
    '</div>' +

    // Done / download
    (done ? '<a href="/api/download/by-prompt?promptId=' + encodeURIComponent(p.id) + '" class="btn-done" download>&#8595; Download Video</a>' : '') +
    (processing ? '<div class="proc-text"><span class="spinner"></span> Assembling...</div>' : '') +

  '</div>';
}

function buildSlots(p) {
  let html = '';
  for (let i = 0; i < p.clipCount; i++) {
    const uploaded = (p.clipsUploaded || 0) > i;
    html += '<div class="slot-btn' + (uploaded ? ' slot-ok' : '') + '" id="slot-' + p.id + '-' + i + '">' +
      (uploaded ? '&#10003;' : i + 1) +
      (!uploaded ? '<input type="file" accept="video/*" id="file-' + p.id + '-' + i + '" style="display:none" onchange="doUpload(\'' + p.id + '\',' + i + ',this)">' : '') +
    '</div>';
  }
  return html;
}

function attachRow(p) {
  for (let i = 0; i < p.clipCount; i++) {
    const slot = document.getElementById('slot-' + p.id + '-' + i);
    if (!slot) continue;
    const uploaded = (p.clipsUploaded || 0) > i;
    if (uploaded) continue;

    slot.addEventListener('click', function(e) {
      if (e.target.tagName === 'INPUT') return;
      document.getElementById('file-' + p.id + '-' + i).click();
    });

    slot.addEventListener('dragover', function(e) { e.preventDefault(); slot.classList.add('slot-drag'); });
    slot.addEventListener('dragleave', function() { slot.classList.remove('slot-drag'); });
    slot.addEventListener('drop', function(e) {
      e.preventDefault();
      slot.classList.remove('slot-drag');
      var f = e.dataTransfer?.files[0];
      if (f) {
        var fi = document.getElementById('file-' + p.id + '-' + i);
        var dt = new DataTransfer();
        dt.items.add(f);
        fi.files = dt.files;
        doUpload(p.id, i, fi);
      }
    });
  }
}

function setupPollers(p) {
  if (p.status === 'pending' && (p.clipsUploaded || 0) > 0 && !pendingMap[p.id]) {
    pollPending(p.id);
  }
}

window.rowCopy = function(id, type) {
  var text = '';
  if (type === 'handle') text = document.getElementById('handle-' + id)?.textContent || '';
  else if (type === 'caption') text = document.getElementById('caption-' + id)?.textContent || '';
  else if (type === 'prompt') text = document.getElementById('text-' + id)?.textContent || '';

  navigator.clipboard?.writeText(text).catch(function() {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
  });

  // Button feedback
  var btns = document.querySelectorAll('[onclick="rowCopy(\'' + id + '\',\'' + type + '\')"]');
  btns.forEach(function(b) {
    var orig = b.textContent;
    b.textContent = 'Copied!';
    b.classList.add('btn-row-copy-done');
    setTimeout(function() { b.textContent = orig; b.classList.remove('btn-row-copy-done'); }, 1500);
  });
};

window.toggleCheck = function(id, item, checked) {
  updateChecklist(id, item, checked).then(function(res) {
    var p = prompts.find(function(x) { return x && x.id === id; });
    if (p && p.checklist) p.checklist = res.checklist;
  }).catch(function() {});
};

window.doUpload = async function(id, idx, input) {
  var file = input.files[0];
  if (!file) return;

  var slot = document.getElementById('slot-' + id + '-' + idx);
  slot.innerHTML = '...';
  slot.classList.add('slot-up');

  var fd = new FormData();
  fd.append('promptId', id);
  fd.append('clipIndex', String(idx));
  fd.append('clip', file);

  try {
    var res = await uploadClip(fd);
    var p = prompts.find(function(x) { return x && x.id === id; });
    if (p) {
      p.clipsUploaded = res.clipsUploaded;
      p.status = res.status;
    }

    if (res.status === 'done') {
      document.getElementById('card-' + id).outerHTML = buildRow(p);
      attachRow(p);
      setupPollers(p);
    } else {
      if (slot) {
        slot.classList.remove('slot-up');
        slot.classList.add('slot-ok');
        slot.innerHTML = '&#10003;';
      }
      var count = document.querySelector('#card-' + id + ' .clips-count');
      if (count) count.textContent = res.clipsUploaded + '/' + res.clipCount;

      if (res.status === 'processing') {
        document.getElementById('card-' + id).outerHTML = buildRow(p);
        attachRow(p);
        setupPollers(p);
      }
    }
  } catch (err) {
    if (slot) { slot.classList.remove('slot-up'); slot.innerHTML = idx + 1; }
    alert('Upload failed: ' + err.message);
  }
};

var pendingMap = {};
var pollMap = {};

async function pollPending(id) {
  if (pendingMap[id]) return;
  pendingMap[id] = true;
  (function loop() {
    getUploadStatus(id).then(function(s) {
      if (s.status === 'processing' || s.status === 'done') {
        var p = prompts.find(function(x) { return x && x.id === id; });
        if (p) { p.status = s.status; p.clipsUploaded = s.clipsUploaded; }
        document.getElementById('card-' + id).outerHTML = buildRow(p);
        attachRow(id, p);
        setupPollers(p);
        if (s.status === 'processing') pollAssembly(id);
        delete pendingMap[id];
      } else {
        setTimeout(loop, 10000);
      }
    }).catch(function() { setTimeout(loop, 15000); });
  })();
}

async function pollAssembly(id) {
  if (pollMap[id]) return;
  pollMap[id] = true;
  (function loop() {
    getAssemblyStatus(id).then(function(s) {
      if (s.status === 'done' || s.status === 'error') {
        delete pollMap[id];
        loadPrompts();
      } else {
        setTimeout(loop, 8000);
      }
    }).catch(function() { setTimeout(loop, 10000); });
  })();
}

function attachRow(id, p) {
  p = p || prompts.find(function(x) { return x && x.id === id; });
  if (!p) return;
  for (var i = 0; i < p.clipCount; i++) {
    var slot = document.getElementById('slot-' + id + '-' + i);
    if (!slot || slot.classList.contains('slot-ok')) continue;
    (function(idx, slotEl) {
      slotEl.addEventListener('click', function(e) {
        if (e.target.tagName === 'INPUT') return;
        document.getElementById('file-' + id + '-' + idx).click();
      });
    })(i, slot);
  }
}

function esc(s) {
  var d = document.createElement('div');
  d.textContent = s || '';
  return d.innerHTML;
}

init();
