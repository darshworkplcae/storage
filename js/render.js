// TeleDrive — Page Renderers

// ─── Sidebar storage stats ──────────────────────────────
function renderSidebarProfile(){
  const role=S.ses.role, name=S.ses.username||'Guest';
  const isAuth = !!(S.ses && S.ses.token && S.ses.role);
  $('sbName').textContent=role==='admin'?'Admin':name;
  $('sbRole').textContent=role==='admin'?'Administrator':role==='user'?'User':'Not signed in';
  $('sbAvatar').textContent=(name[0]||'?').toUpperCase();
  $('sbAvatar').style.background=role==='admin'?'var(--primary)':role==='user'?'var(--purple)':'var(--bg5)';
  const adminQuickBtn=$('adminQuickBtn'); if(adminQuickBtn) adminQuickBtn.classList.toggle('hidden', role!=='admin');
  const sbLogout=$('sbLogout'); if(sbLogout) sbLogout.classList.toggle('hidden', !isAuth);
  const sbLoginBtn=$('sbLoginBtn'); if(sbLoginBtn) sbLoginBtn.classList.toggle('hidden', isAuth);
  const pmenuLogout=$('pmenuLogout'); if(pmenuLogout) pmenuLogout.classList.toggle('hidden', !isAuth);
  const pmenuLogin=$('pmenuLogin'); if(pmenuLogin) pmenuLogin.classList.toggle('hidden', isAuth);
  const guestSignInBtn=$('guestSignInBtn'); if(guestSignInBtn) guestSignInBtn.classList.toggle('hidden', isAuth);
  document.querySelectorAll('.guest-only').forEach(function(el){ el.classList.toggle('hidden', isAuth); });
  document.querySelectorAll('.user-or-admin').forEach(function(el){ el.classList.toggle('hidden', !isAuth); });
  document.querySelectorAll('.admin-only').forEach(function(el){ el.classList.toggle('hidden', role!=='admin'); });
  // Sync button
  const syncBtn=$('syncBtn');
  if(syncBtn)syncBtn.classList.toggle('hidden',true); // hidden unless in explorer
}

function getAllowedDriveIds(){
  if(!S.ses||!S.ses.token){
    if (typeof getOpenDriveIds === 'function') {
      return getOpenDriveIds(S.db);
    }
    return (S.db && S.db.openDriveIds && Array.isArray(S.db.openDriveIds)) ? S.db.openDriveIds : ((S.db&&S.db.openDriveId)?[S.db.openDriveId]:[]);
  }
  if(S.ses.role==='admin'||S.ses.allowedDrives==='all'){
    return (S.db&&S.db.drives||[]).map(d=>d.id);
  }
  return (S.ses.allowedDrives||'').split(',').map(s=>s.trim()).filter(Boolean);
}

function isDriveAllowed(driveId){
  if(!driveId)return false;
  const allowed=getAllowedDriveIds();
  return allowed.length===0||allowed.includes(driveId);
}

function getDriveUsedBytes(driveId){
  const db = S.db;
  if (!db || !db.files) return 0;
  const activeFiles = db.files.filter(f => f.driveId === driveId && !f.trashed);
  return activeFiles.reduce((sum, f) => sum + (f.size || 0), 0);
}

// ─── Folder Security / Unlock Session Helpers ─────────────
function isFolderCurrentlyUnlocked(folderId) {
  if (!folderId) return true;
  if (!S.unlockedFolders || !(S.unlockedFolders instanceof Map)) S.unlockedFolders = new Map();
  // Check memory map
  if (S.unlockedFolders.has(folderId)) {
    var exp = S.unlockedFolders.get(folderId);
    if (exp === 'once') {
      // Folder is unlocked if currently viewing folderId OR any descendant child folder of folderId!
      return _folderId === folderId || (typeof isFolderDescendant === 'function' && isFolderDescendant(_folderId, folderId));
    }
    if (typeof exp === 'number') {
      if (Date.now() < exp) return true;
      S.unlockedFolders.delete(folderId);
      try { sessionStorage.removeItem('td_unlocked_' + folderId); } catch(e){}
    }
  }
  // Check sessionStorage
  try {
    var stored = sessionStorage.getItem('td_unlocked_' + folderId);
    if (stored) {
      var expNum = parseInt(stored, 10);
      if (expNum && Date.now() < expNum) {
        S.unlockedFolders.set(folderId, expNum);
        return true;
      } else {
        sessionStorage.removeItem('td_unlocked_' + folderId);
      }
    }
  } catch(e){}
  return false;
}

function isFolderOrAncestorLocked(folderId) {
  if (!folderId) return false;
  var db = S.db || {};
  var folders = db.folders || [];
  var curr = folders.find(function(f){ return f.id === folderId; });
  var visited = new Set();
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.isLocked && !isFolderCurrentlyUnlocked(curr.id)) {
      return true;
    }
    curr = curr.parentId ? folders.find(function(f){ return f.id === curr.parentId; }) : null;
  }
  return false;
}

function isFileInLockedFolder(file) {
  if (!file || !file.folderId) return false;
  return isFolderOrAncestorLocked(file.folderId);
}


function renderSidebarStorage(){
  const db=S.db; if(!db)return;
  const isAuth = !!(S.ses && S.ses.token && S.ses.role);
  const allowed=getAllowedDriveIds();
  const drives=(db.drives||[]).filter(d=>allowed.length===0||allowed.includes(d.id));
  const files=(db.files||[]).filter(f=>!f.trashed&&(allowed.length===0||allowed.includes(f.driveId)));
  const byType={image:0,video:0,audio:0,doc:0,other:0};
  files.forEach(f=>{const c=ftCfg(f.name,f.mimeType).cat;byType[c]=(byType[c]||0)+(f.size||0);});
  const types=[
    {lbl:'Photo',  col:'#30d158', val:byType.image},
    {lbl:'Video',  col:'#ff9f0a', val:byType.video},
    {lbl:'Document',col:'#4e86f5',val:byType.doc},
    {lbl:'Other',  col:'#8f91a8', val:byType.other},
  ];
  const totalCap=drives.reduce((s,d)=>s+(d.capacity||0),0);
  const totalUsed=drives.reduce((s,d)=>s+(d.usedBytes||0),0);
  const pct=totalCap?Math.min(100,Math.round(totalUsed/totalCap*100)):0;
  const freeBytes=Math.max(0,totalCap-totalUsed);

  const rows=$('sbStorageRows'); if(rows){
    rows.innerHTML=types.map(t=>`
      <div class="sb-storage-row">
        <span class="sb-storage-lbl"><span class="sb-storage-dot" style="background:${t.col}"></span>${t.lbl}</span>
        <span class="sb-storage-val">${fmt(t.val)}</span>
      </div>`).join('');
  }
  const fill=$('sbQuotaFill');
  const fillWrap = fill ? fill.parentElement : null;
  if (fill) {
    fill.style.width = isAuth ? (pct + '%') : '100%';
    fill.style.background = isAuth ? 'var(--primary)' : 'linear-gradient(90deg,var(--primary),#00e5ff)';
  }
  if (fillWrap) {
    fillWrap.style.display = '';
  }
  const txt=$('sbQuotaTxt');
  if(txt) {
    if(isAuth) {
      txt.innerHTML=`<span>${fmt(totalUsed)} used</span><span>${fmt(freeBytes)} free</span>`;
    } else {
      txt.innerHTML=`<span><i class="fas fa-cloud" style="color:var(--primary);margin-right:4px"></i>${fmt(totalUsed)} / <strong style="color:#00e5ff">∞</strong></span><span style="color:#00e5ff;font-weight:600">Unlimited</span>`;
    }
  }
}

// ─── All Files / Explorer ───────────────────────────────
function renderFilesPage(driveId, folderId){
  const pc=$('pageContent'); if(!pc)return;
  const db=S.db||{drives:[],files:[],folders:[]};
  const drives=db.drives||[];
  const sz=S.view||'md';

  // If no driveId: show drive cards (home)
  if(!driveId){
    $('uploadBtn')?.classList.add('hidden');
    $('newFolderBtn')?.classList.add('hidden');
    $('syncBtn')?.classList.add('hidden');
    document.querySelector('.view-size-btns')?.classList.add('hidden');

    const isAdmin=S.ses.role==='admin';
    if(!drives.length){
      if(db&&db.isDatabaseSuspended){
        pc.innerHTML=`<div class="inner-page"><div class="empty-state" style="min-height:420px;border:1px dashed #ff453a;border-radius:16px;background:rgba(255,69,58,0.06);padding:2rem">
          <div class="empty-icon" style="color:#ff453a;background:rgba(255,69,58,0.15)"><i class="fas fa-triangle-exclamation"></i></div>
          <h3 style="color:#ff6961">Database Suspended on Upstash</h3>
          <p style="max-width:540px;margin:0.5rem auto 1.2rem;line-height:1.6;color:var(--text2)">
            Your Upstash Redis database exceeded its 10 GB monthly bandwidth limit during the large upload.<br>
            <strong>Switch to Cloudflare KV for 100% Free, Unlimited Bandwidth & Zero Lag (No Credit Card Needed)!</strong>
          </p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="btn-primary" onclick="showCloudflareKVGuideModal()"><i class="fas fa-bolt"></i> View 2-Min Setup Guide</button>
            <button class="btn-ghost" onclick="location.reload()"><i class="fas fa-rotate"></i> Refresh Page</button>
          </div>
        </div></div>`;
        return;
      }
      pc.innerHTML=`<div class="inner-page"><div class="empty-state" style="min-height:400px">
        <div class="empty-icon"><i class="fas fa-hard-drive"></i></div>
        <h3>No Drives Connected</h3>
        <p>${isAdmin?'Connect a Google Drive account from Settings':'Ask your admin to connect a drive'}</p>
        ${isAdmin?`<button class="btn-primary" onclick="navTo('settings')"><i class="fas fa-plus"></i> Add Drive</button>`:''}
      </div></div>`;
      return;
    }
    const search=($('globalSearch')?.value||'').toLowerCase();
    const allowed = getAllowedDriveIds();
    const visible=drives.filter(d=>allowed.includes(d.id)&&(!search||d.name?.toLowerCase().includes(search)||d.email?.toLowerCase().includes(search)));

    pc.innerHTML=`<div class="inner-page">
      <div class="page-hd"><h2>All Files</h2><p>Browse your connected Google Drive accounts</p></div>
      <div class="file-grid ${sz}">${visible.map(d=>driveCard(d)).join('')}</div>
    </div>`;
    return;
  }

  // Inside a drive
  const drive=drives.find(d=>d.id===driveId);

  // Check 5-hour drive lock for guests
  if (drive && drive.hasPassword && !isDriveUnlocked(driveId, drive)) {
    $('uploadBtn')?.classList.add('hidden');
    $('folderUpBtn')?.classList.add('hidden');
    $('newFolderBtn')?.classList.add('hidden');
    document.querySelector('.view-size-btns')?.classList.add('hidden');

    pc.innerHTML = `
      <div class="inner-page" style="display:flex;align-items:center;justify-content:center;min-height:500px;padding:2rem 1rem">
        <div class="modal" style="max-width:440px;width:100%;text-align:center;padding:2.4rem 2rem;box-shadow:0 30px 80px rgba(0,0,0,0.85);border:1px solid rgba(0,229,255,0.3);border-radius:18px">
          <div class="vault-shield-badge gold-glow" style="margin:0 auto 1.2rem;width:72px;height:72px;font-size:2rem">
            <i class="fas fa-lock"></i>
          </div>
          <h2 style="font-size:1.35rem;font-weight:700;margin-bottom:.4rem;color:var(--text1)">${esc(drive.name)}</h2>
          <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(0,229,255,0.12);border:1px solid rgba(0,229,255,0.3);color:#00e5ff;border-radius:20px;padding:3px 14px;font-size:.76rem;font-weight:700;margin-bottom:1.1rem">
            <i class="fas fa-shield-halved"></i> Protected Drive Access
          </div>
          <p style="font-size:.84rem;color:var(--text3);margin-bottom:1.2rem;line-height:1.5">
            This drive is protected with a password. Enter the password below to gain access for <strong>5 hours</strong>.
          </p>

          ${drive.passwordHint ? `
            <div style="background:rgba(255,214,10,0.08);border:1px solid rgba(255,214,10,0.28);border-radius:10px;padding:.65rem .85rem;font-size:.8rem;color:#ffd60a;margin-bottom:1.2rem;line-height:1.4;text-align:left;display:flex;align-items:flex-start;gap:9px">
              <i class="fas fa-lightbulb" style="margin-top:2px;font-size:1rem;color:#ffd60a"></i>
              <div>
                <div style="font-weight:700;font-size:.72rem;text-transform:uppercase;letter-spacing:.6px;color:rgba(255,214,10,0.8)">Password Hint</div>
                <div style="color:var(--text1);font-weight:600;margin-top:2px;word-break:break-word">${esc(drive.passwordHint)}</div>
              </div>
            </div>
          ` : ''}

          <form id="driveUnlockForm" onsubmit="return false;" style="text-align:left">
            <div style="margin-bottom:1.2rem">
              <label style="font-size:.78rem;font-weight:600;display:block;margin-bottom:.35rem;color:var(--text2)">Drive Password</label>
              <div style="position:relative">
                <input type="password" id="driveUnlockPasswordInput" class="inp" placeholder="Enter drive password" required style="width:100%;padding-right:42px;height:42px;font-size:.95rem">
                <button type="button" class="icon-btn xs" style="position:absolute;right:10px;top:50%;transform:translateY(-50%)" onclick="var p=document.getElementById('driveUnlockPasswordInput');p.type=p.type==='password'?'text':'password';this.innerHTML='<i class=\\'fas fa-'+(p.type==='password'?'eye':'eye-slash')+'\\'></i>';"><i class="fas fa-eye"></i></button>
              </div>
            </div>

            <div style="display:flex;gap:.75rem;justify-content:center">
              <button type="button" class="btn-ghost sm" onclick="navTo('files')" style="flex:1"><i class="fas fa-arrow-left"></i> Back</button>
              <button type="submit" class="btn-primary sm" id="submitDriveUnlockBtn" style="flex:2;background:linear-gradient(135deg,#007aff,#5856d6);font-weight:600">
                <i class="fas fa-lock-open"></i> Unlock (5 Hours)
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    var pwInput = pc.querySelector('#driveUnlockPasswordInput');
    if (pwInput) pwInput.focus();

    var unlockForm = pc.querySelector('#driveUnlockForm');
    if (unlockForm) {
      unlockForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        var val = (pwInput ? pwInput.value : '').trim();
        if (!val) { toast('Please enter password', 'warning'); return; }
        var btn = pc.querySelector('#submitDriveUnlockBtn');
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Unlocking…';
        }
        var res = await apiUnlockDrive(driveId, val);
        if (res && res.ok) {
          saveDriveUnlockToken(driveId, res.token, res.expiresIn || 18000);
          toast('Drive unlocked! 5-hour access granted.', 'success');
          S.db = await apiFetchDB();
          renderFilesPage(driveId, folderId);
        } else {
          toast(res ? (res.error || 'Incorrect drive password') : 'Network error', 'error');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-lock-open"></i> Unlock (5 Hours)';
          }
          if (pwInput) pwInput.focus();
        }
      });
    }
    return;
  }

  $('uploadBtn')?.classList.remove('hidden');
  $('folderUpBtn')?.classList.remove('hidden');
  $('newFolderBtn')?.classList.remove('hidden');
  document.querySelector('.view-size-btns')?.classList.remove('hidden');

  const curFolder = folderId ? (db.folders||[]).find(f => f.id === folderId) : null;
  const lockedFolder = curFolder ? getFirstLockedFolder(folderId) : null;
  // If viewing a locked folder that is not currently unlocked, show 3D Vault Locked Screen
  if (lockedFolder) {
    pc.innerHTML = `
      <div class="inner-page" style="display:flex;align-items:center;justify-content:center;min-height:480px">
        <div class="modal" style="max-width:440px;text-align:center;padding:2.2rem 1.6rem;box-shadow:0 24px 60px rgba(0,0,0,0.85);border:1px solid rgba(255,215,0,0.3)">
          <div class="vault-shield-badge gold-glow" style="margin:0 auto 1.2rem;width:68px;height:68px;font-size:1.8rem">
            <i class="fas fa-shield-halved"></i>
          </div>
          <h2 style="font-size:1.3rem;margin-bottom:.4rem">${esc(lockedFolder.name)}</h2>
          <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,215,0,0.14);border:1px solid rgba(255,215,0,0.35);color:#ffd700;border-radius:20px;padding:3px 12px;font-size:.76rem;font-weight:700;margin-bottom:1rem">
            <i class="fas fa-lock"></i> Protected Folder
          </div>
          <p style="font-size:.84rem;color:var(--text3);margin-bottom:1.5rem;line-height:1.5">
            This folder is encrypted and protected by password. Enter password to view files inside.
          </p>
          <div style="display:flex;gap:.75rem;justify-content:center">
            <button class="btn-ghost sm" onclick="goBackFolder()"><i class="fas fa-arrow-left"></i> Go Back</button>
            <button class="btn-primary sm" onclick="showUnlockFolderDialog(S.db.folders.find(f=>f.id==='${esc(lockedFolder.id)}'), function(){ renderFilesPage('${esc(driveId)}','${esc(folderId)}'); })" style="background:linear-gradient(135deg,var(--primary),#7928ca)"><i class="fas fa-lock-open"></i> Unlock Folder</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const search=($('globalSearch')?.value||'').toLowerCase();
  let folders=(db.folders||[]).filter(f=>f.driveId===driveId&&f.parentId===(folderId||null)&&!f.trashed);
  let files=(db.files||[]).filter(f=>f.driveId===driveId&&f.folderId===(folderId||null)&&!f.trashed);
  if(S.filter && S.filter!=='all'){
    folders = [];
    files = files.filter(function(f){
      return ftCfg(f.name, f.mimeType).cat === S.filter;
    });
  }
  if(search){
    // Exclude locked folders and files inside locked folders from global search unless unlocked!
    folders=folders.filter(f=>f.name.toLowerCase().includes(search) && !isFolderOrAncestorLocked(f.id));
    files=files.filter(f=>f.name.toLowerCase().includes(search) && !isFileInLockedFolder(f));
  }

  const sortKey=S.sort||'name';
  const sortFn=(a,b)=>sortKey==='size'?(b.size||0)-(a.size||0):sortKey==='date'?new Date(b.date)-new Date(a.date):(a.name||'').localeCompare(b.name||'');
  folders.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  files.sort(sortFn);

  const isAdmin=S.ses.role==='admin';
  const total=files.reduce((s,f)=>s+(f.size||0),0);

  if(!folders.length&&!files.length){
    pc.innerHTML=`<div class="explorer-page">
      <div class="ex-toolbar">${toolbarHtml(driveId,folderId)}</div>
      <div class="ex-content">
        <div class="empty-state"><div class="empty-icon"><i class="fas fa-folder-open"></i></div><h3>Empty folder</h3><p>Upload files or create a folder</p></div>
      </div>
      <div class="ex-statusbar"><span>0 items</span><span></span></div>
    </div>`;
    wireToolbar();
    setupDragDrop();
    return;
  }

  const gridView=S.listMode!==true;
  const pk = (driveId || '') + ':' + (folderId || 'root');
  if (!window._folderThumbCache) window._folderThumbCache = {};
  const hasPackLoaded = !!window._folderThumbCache[pk];
  const hasMedia = files.some(function(f){ const c = ftCfg(f.name, f.mimeType).cat; return c === 'image' || c === 'video'; });
  const subCounts = {};
  (S.db && S.db.files || []).forEach(function(x){ if(!x.trashed && !x.destroyed && x.folderId) subCounts[x.folderId] = (subCounts[x.folderId]||0) + 1; });
  (S.db && S.db.folders || []).forEach(function(x){ if(!x.trashed && !x.destroyed && x.parentId) subCounts[x.parentId] = (subCounts[x.parentId]||0) + 1; });
  window._folderSubCounts = subCounts;
  const INITIAL_CHUNK = 36;
  const firstFiles = gridView ? files.slice(0, INITIAL_CHUNK) : files;
  const hasMoreFiles = gridView && files.length > INITIAL_CHUNK;
  const html=gridView
    ?`<div class="file-grid ${sz}" id="fileGridContainer">${folders.map(f=>folderCard(f)).join('')}${firstFiles.map(f=>fileCard(f)).join('')}${hasMoreFiles?'<div id="gridScrollSentinel" style="height:24px;grid-column:1/-1"></div>':''}</div>`
    :`<div class="file-list"><div class="fl-hdr"><span>Name</span><span>Size</span><span>Date</span><span></span></div>${folders.map(f=>folderRow(f)).join('')}${files.map(f=>fileRow(f)).join('')}</div>`;

  const isAdminUser = S.ses && S.ses.role === 'admin';
  const mediaFilesList = files.filter(function(f){ const c = ftCfg(f.name, f.mimeType).cat; return c === 'image' || c === 'video'; });
  const cachedPackObj = window._folderThumbCache[pk] || {};
  const initCachedCount = mediaFilesList.filter(function(f){ return !!cachedPackObj[f.googleFileId]; }).length;
  const adminKvChipHtml = (isAdminUser && mediaFilesList.length > 0)
    ? `<span id="adminKvFolderChip" style="display:inline-flex;align-items:center;gap:6px;background:rgba(48,209,88,0.12);border:1px solid rgba(48,209,88,0.3);color:#30d158;padding:2px 9px;border-radius:20px;font-size:.72rem;font-weight:700">
        <i class="fas fa-bolt"></i> <span id="adminKvCountText">${hasPackLoaded ? initCachedCount : '…'}/${mediaFilesList.length} KV Cached</span>
        ${(!hasPackLoaded || initCachedCount < mediaFilesList.length) ? `<button id="adminCacheFolderBtn" onclick="adminCacheCurrentFolderThumbs('${esc(driveId)}','${esc(folderId||'')}')" style="background:rgba(48,209,88,0.22);border:none;color:#fff;padding:1px 7px;border-radius:12px;font-size:.68rem;font-weight:700;cursor:pointer" title="Admin: Cache missing thumbnails for this folder into fast KV">Cache Folder</button>` : ''}
      </span>`
    : '';

  if (window._activeThumbObserver) { try { window._activeThumbObserver.disconnect(); } catch(e) {} window._activeThumbObserver = null; }
  pc.innerHTML=`<div class="explorer-page">
    <div class="ex-toolbar">${toolbarHtml(driveId,folderId)}</div>
    <div class="ex-content" id="exContent">${html}</div>
    <div class="ex-statusbar"><span>${folders.length+files.length} items${folders.length?', '+folders.length+' folders':''}</span><span style="display:flex;align-items:center;gap:10px">${adminKvChipHtml}<span>${total?fmt(total):''}</span></span></div>
  </div>`;
  wireToolbar();
  setupDragDrop();

  if (gridView) {
    var scrollRoot = $('exContent');
    var packFailed = false;
    var renderCursor = firstFiles.length;
    function applyThumbSrc(img) {
      if (!img || !img.isConnected || img.dataset.thumbLoaded === '1') return;
      var gid = img.getAttribute('data-gid');
      var tKey = img.getAttribute('data-thumb-key');
      var defSrc = img.getAttribute('data-deferred-src');
      var pack = window._folderThumbCache && window._folderThumbCache[pk];
      var srcVal = (pack && gid && pack[gid]) || (tKey ? getCachedThumb(tKey) : null);
      if (!srcVal && (pack || !hasMedia || packFailed)) srcVal = defSrc;
      if (srcVal) {
        img.dataset.thumbLoaded = '1';
        img.src = srcVal;
        if (window._activeThumbObserver) window._activeThumbObserver.unobserve(img);
      }
    }

    var thumbObserver = ('IntersectionObserver' in window && scrollRoot)
      ? new IntersectionObserver(function(entries) {
          for (var i = 0; i < entries.length; i++) {
            var ent = entries[i];
            if (!ent.isIntersecting) continue;
            if (ent.target.id === 'gridScrollSentinel') {
              if (renderCursor < files.length) {
                var nextSlice = files.slice(renderCursor, renderCursor + 36);
                renderCursor += nextSlice.length;
                var sent = document.getElementById('gridScrollSentinel');
                if (sent) {
                  sent.insertAdjacentHTML('beforebegin', nextSlice.map(function(f){ return fileCard(f); }).join(''));
                  var gridEl = document.getElementById('fileGridContainer');
                  if (gridEl) {
                    gridEl.querySelectorAll('img[data-deferred-src]:not([data-observed])').forEach(function(im) {
                      im.setAttribute('data-observed', '1');
                      thumbObserver.observe(im);
                    });
                  }
                  if (renderCursor >= files.length) sent.remove();
                }
              }
              continue;
            }
            applyThumbSrc(ent.target);
          }
        }, { root: scrollRoot, rootMargin: '150px 0px' })
      : null;
    window._activeThumbObserver = thumbObserver;

    function observeImgsInContainer() {
      pc.querySelectorAll('img[data-deferred-src]:not([data-observed])').forEach(function(im) {
        im.setAttribute('data-observed', '1');
        if (thumbObserver) thumbObserver.observe(im);
        else applyThumbSrc(im);
      });
      var sent = document.getElementById('gridScrollSentinel');
      if (sent && thumbObserver) thumbObserver.observe(sent);
    }
    observeImgsInContainer();

    function hydrateVisibleOnly() {
      if (!scrollRoot) return;
      var rootRect = scrollRoot.getBoundingClientRect();
      pc.querySelectorAll('img[data-deferred-src]:not([data-thumb-loaded="1"])').forEach(function(im) {
        var r = im.getBoundingClientRect();
        if (r.bottom >= rootRect.top - 150 && r.top <= rootRect.bottom + 150) {
          applyThumbSrc(im);
        }
      });
    }

    if (hasMedia && !hasPackLoaded && typeof apiFetchFolderThumbPack === 'function') {
      apiFetchFolderThumbPack(driveId, folderId).then(function(res) {
        var thumbs = (res && res.thumbs) ? res.thumbs : {};
        window._folderThumbCache[pk] = thumbs;
        if (S.ses && S.ses.role === 'admin') {
          var kvCntEl = document.getElementById('adminKvCountText');
          var cachedNow = mediaFilesList.filter(function(f){ return !!thumbs[f.googleFileId]; }).length;
          if (kvCntEl) kvCntEl.textContent = cachedNow + '/' + mediaFilesList.length + ' KV Cached';
          var cBtn = document.getElementById('adminCacheFolderBtn');
          if (cBtn && cachedNow >= mediaFilesList.length) cBtn.style.display = 'none';
        }
        hydrateVisibleOnly();
      }).catch(function() {
        packFailed = true;
        hydrateVisibleOnly();
      });
    }
  }
}

function toolbarHtml(driveId,folderId){
  const isAdmin = S.ses.role === 'admin';
  const curFolderObj = folderId ? (S.db && S.db.folders || []).find(function(f){ return f.id === folderId; }) : null;
  const adminFolderPurgeBtn = (isAdmin && curFolderObj && curFolderObj.googleFolderId)
    ? `<button class="btn-danger sm" onclick="purgeStrayFilesInFolder('${esc(driveId)}','${esc(folderId)}','${esc(curFolderObj.googleFolderId)}','${esc(curFolderObj.name)}')" title="ADMIN: Delete all loose files directly inside this Google Drive folder (not in subfolders). Removes stray files caused by upload bugs."><i class="fas fa-fire"></i> <span>Purge Stray Here</span></button>`
    : '';
  return `<div class="nav-btns">
    <button class="icon-btn" onclick="goBackFolder()" title="Back"><i class="fas fa-chevron-left"></i></button>
    <button class="icon-btn" onclick="goUp()" title="Up"><i class="fas fa-arrow-up"></i></button>
  </div>
  <div class="toolbar-upload-btns" style="display:flex;gap:.35rem;align-items:center">
    <button class="btn-primary sm" onclick="triggerFileUpload()" title="Upload Files to this folder"><i class="fas fa-cloud-arrow-up"></i> <span>Upload</span></button>
    <button class="btn-ghost sm" onclick="triggerFolderUpload()" title="Upload entire folder from device"><i class="fas fa-folder-arrow-up"></i> <span>Folder ↑</span></button>
    <button class="btn-ghost sm" onclick="showNewFolderDialog()" title="Create New Folder"><i class="fas fa-folder-plus"></i> <span>+ Folder</span></button>
    <button class="btn-ghost sm" id="toolbarSelectAllBtn" onclick="toggleSelectAllCurrent()" title="Select All Items (Ctrl+A)"><i class="fas fa-check-double"></i> <span>Select All</span></button>
    ${adminFolderPurgeBtn}
  </div>
  <div class="filter-tabs">
    <button class="ftab ${(!S.filter||S.filter==='all')?'active':''}" data-filter="all">All</button>
    <button class="ftab ${S.filter==='image'?'active':''}" data-filter="image" title="Photos"><i class="fas fa-image"></i> Photos</button>
    <button class="ftab ${S.filter==='video'?'active':''}" data-filter="video" title="Videos"><i class="fas fa-film"></i> Videos</button>
    <button class="ftab ${S.filter==='audio'?'active':''}" data-filter="audio" title="Audio"><i class="fas fa-music"></i> Audio</button>
    <button class="ftab ${S.filter==='doc'?'active':''}" data-filter="doc" title="Documents"><i class="fas fa-file-lines"></i> Docs</button>
  </div>
  <div style="display:flex;gap:.4rem;margin-left:auto">
    <select class="inp" style="width:auto;font-size:.78rem" id="sortSel">
      <option value="name">Name</option><option value="date">Date</option><option value="size">Size</option>
    </select>
    <button class="icon-btn" id="toggleViewBtn" title="Toggle view"><i class="fas fa-list"></i></button>
  </div>`;
}

function wireToolbar(){
  document.querySelectorAll('[data-filter]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      document.querySelectorAll('[data-filter]').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      S.filter=btn.dataset.filter;
      if(_driveId)navTo('files',_driveId,_folderId);
    });
  });
  $('sortSel')?.addEventListener('change',e=>{S.sort=e.target.value;navTo('files',_driveId,_folderId);});
  $('toggleViewBtn')?.addEventListener('click',()=>{S.listMode=!S.listMode;navTo('files',_driveId,_folderId);});
}

function setupDragDrop(){
  const ec=$('exContent');if(!ec)return;
  ec.addEventListener('dragover',e=>{e.preventDefault();ec.classList.add('drag-over');});
  ec.addEventListener('dragleave',()=>ec.classList.remove('drag-over'));
  ec.addEventListener('drop',e=>{e.preventDefault();ec.classList.remove('drag-over');if(e.dataTransfer.files.length)uploadFiles(e.dataTransfer.files);});
}

function goBackFolder(){
  if(_folderId){
    const parent=S.db?.folders?.find(f=>f.id===_folderId)?.parentId||null;
    navTo('files',_driveId,parent);
  }else if(_driveId){
    navTo('files');
  }else{
    navTo('files');
  }
}

function goUp(){
  goBackFolder();
}

function triggerFileUpload(){
  var fi=$('fileInput');
  if(fi) fi.click();
}

function triggerFolderUpload(){
  uploadFolder();
}

function driveCard(d){
  const used = d.usedBytes || 0;
  const cap = d.capacity || 0;
  const free = Math.max(0, cap - used);
  const pct = cap ? Math.min(100, Math.round(used / cap * 100)) : 0;
  const isAdmin = S.ses.role === 'admin';
  const isAuth = !!(S.ses && S.ses.token && S.ses.role);
  const canRename = isAdmin || (S.ses.role === 'user' && isDriveAllowed(d.id));
  const hasPass = !!d.hasPassword;
  const unlocked = isDriveUnlocked(d.id, d);
  return `<div class="fg-card drive-card-item" onclick="navTo('files','${esc(d.id)}')" title="${esc(d.email)}" style="position:relative">
    ${hasPass ? `
      <div style="position:absolute;top:10px;right:10px;display:flex;align-items:center;gap:4px;background:${unlocked?'rgba(48,209,88,0.14)':'rgba(255,159,10,0.18)'};border:1px solid ${unlocked?'rgba(48,209,88,0.4)':'rgba(255,159,10,0.4)'};border-radius:12px;padding:2px 8px;font-size:.68rem;font-weight:700;color:${unlocked?'#30d158':'#ff9f0a'}" title="${unlocked?'Unlocked for 5 hours':'Password Protected Drive'}">
        <i class="fas ${unlocked?'fa-lock-open':'fa-lock'}"></i> ${unlocked?'Unlocked (5h)':'Protected'}
      </div>
    ` : ''}
    <div class="fg-icon xl" style="display:flex;align-items:center;justify-content:center;margin-top:2px">
      <img src="favicon.svg?v=obito" alt="TeleDrive" style="width:52px;height:52px;display:block;filter:drop-shadow(0 0 14px ${esc(d.color||'#ff6a00')}66)">
    </div>
    <div class="fg-name" style="font-weight:600;font-size:.95rem">${esc(d.name)}</div>
    ${isAuth ? `
      <div class="fg-meta">${fmt(used)} / ${cap?fmt(cap):'∞'} (${pct}%)</div>
      <div class="dc-bar" style="margin:.45rem 0 .3rem;height:6px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden"><div class="dc-fill" style="height:100%;border-radius:3px;width:${pct}%;background:${esc(d.color)};box-shadow:0 0 8px ${esc(d.color)}66"></div></div>
      <div class="fg-remaining" style="font-size:.76rem;color:#30d158;font-weight:600;display:flex;align-items:center;gap:4px"><i class="fas fa-circle-check" style="font-size:.7rem"></i> ${fmt(free)} free remaining</div>
    ` : `
      <div class="fg-meta" style="font-weight:700;color:var(--text1);margin-top:.45rem;display:flex;align-items:center;justify-content:center;gap:6px;font-size:.85rem">
        <i class="fas fa-cloud" style="font-size:.8rem;color:var(--primary)"></i> ${fmt(used)} / <span style="color:#00e5ff;font-size:1.15rem;font-weight:800;line-height:1" title="Unlimited Storage">∞</span>
      </div>
      <div class="dc-bar" style="margin:.45rem 0 .3rem;height:6px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden"><div class="dc-fill" style="height:100%;border-radius:3px;width:100%;background:linear-gradient(90deg,var(--primary),#00e5ff);box-shadow:0 0 8px rgba(0,229,255,0.4)"></div></div>
      <div class="fg-remaining" style="font-size:.76rem;color:#00e5ff;font-weight:700;display:flex;align-items:center;justify-content:center;gap:4px"><i class="fas fa-infinity" style="font-size:.72rem"></i> Unlimited Space</div>
    `}
    <div class="fg-acts" style="margin-top:.5rem">
      ${canRename?`<button class="icon-btn xs" onclick="event.stopPropagation();promptRenameDrive('${esc(d.id)}','${esc(d.name).replace(/'/g,"\\'")}')" title="Rename Drive"><i class="fas fa-pen"></i></button>`:''}
      ${isAdmin?`<button class="icon-btn xs danger" onclick="event.stopPropagation();disconnectDrive('${esc(d.id)}')" title="Disconnect"><i class="fas fa-unlink"></i></button>`:''}
      <button class="icon-btn xs" onclick="event.stopPropagation();navTo('files','${esc(d.id)}')" title="Open"><i class="fas fa-folder-open"></i></button>
    </div>
  </div>`;
}

function openFolderTarget(driveId, folderId){
  const lockedFolder = getFirstLockedFolder(folderId);
  if(lockedFolder){
    showUnlockFolderDialog(lockedFolder, function(){
      navTo('files', driveId, folderId);
    });
    return;
  }
  navTo('files', driveId, folderId);
}

function handleFolderCardClick(driveId, folderId, event){
  if (event.ctrlKey || event.metaKey || event.shiftKey) {
    toggleFileSelect(folderId);
    // Auto-select duplicates (same name, same parent) when Ctrl+clicking a folder
    autoSelectDuplicatesOf(folderId);
    return;
  }
  if (S.selectedFiles && S.selectedFiles.size > 0) {
    toggleFileSelect(folderId);
    // Auto-select duplicates when in multiselect mode
    autoSelectDuplicatesOf(folderId);
    return;
  }
  openFolderTarget(driveId, folderId);
}

// Auto-selects any other folders in the current view that are duplicates
// (same name + same parentId + same driveId) of the given folderId.
// Called after selecting a folder card so the user can see/delete duplicates easily.
function autoSelectDuplicatesOf(folderId) {
  if (!S.db || !S.selectedFiles) return;
  var folder = (S.db.folders || []).find(function(f) { return f.id === folderId; });
  if (!folder) return;
  var nameLower = (folder.name || '').toLowerCase().trim();
  var dupes = (S.db.folders || []).filter(function(f) {
    return f.id !== folderId &&
           !f.trashed &&
           f.driveId === folder.driveId &&
           (f.parentId || null) === (folder.parentId || null) &&
           (f.name || '').toLowerCase().trim() === nameLower;
  });
  if (dupes.length > 0) {
    dupes.forEach(function(d) { S.selectedFiles.add(d.id); });
    updateSelectionUI();
    if (dupes.length === 1) {
      toast('Also selected duplicate: "' + folder.name + '" — delete one of them', 'info', 3000);
    }
  }
}

// Selects duplicates of ALL currently selected folders (for the "Select Dupes" button)
function selectDuplicatesOfSelected() {
  if (!S.db || !S.selectedFiles || S.selectedFiles.size === 0) return;
  var added = 0;
  var selectedIds = Array.from(S.selectedFiles);
  selectedIds.forEach(function(id) {
    var folder = (S.db.folders || []).find(function(f) { return f.id === id; });
    if (!folder) return;
    var nameLower = (folder.name || '').toLowerCase().trim();
    (S.db.folders || []).forEach(function(f) {
      if (f.id !== id && !f.trashed &&
          f.driveId === folder.driveId &&
          (f.parentId || null) === (folder.parentId || null) &&
          (f.name || '').toLowerCase().trim() === nameLower &&
          !S.selectedFiles.has(f.id)) {
        S.selectedFiles.add(f.id);
        added++;
      }
    });
  });
  updateSelectionUI();
  if (added > 0) toast('Selected ' + added + ' more duplicate(s)', 'info', 2500);
  else toast('No unselected duplicates found in current view', 'info', 2500);
}

// ─── Folder / File cards ───────────────────────────────
function captureVideoFrameFromUrl(vidUrl, onCaptured) {
  if (!vidUrl) return;
  try {
    var v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = 'anonymous';
    v.src = vidUrl;

    var done = false;
    var timer = setTimeout(function () {
      if (!done) { done = true; v.src = ''; }
    }, 6000);

    v.onloadedmetadata = function () {
      v.currentTime = 1;
    };

    v.onseeked = function () {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        var canvas = document.createElement('canvas');
        var w = v.videoWidth || 360;
        var h = v.videoHeight || 200;
        var maxDim = 360;
        var scale = Math.min(1, maxDim / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        var ctx = canvas.getContext('2d');
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        var dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        v.src = '';
        onCaptured(dataUrl);
      } catch (e) {
        v.src = '';
      }
    };
    v.onerror = function () {
      if (!done) { done = true; clearTimeout(timer); v.src = ''; }
    };
  } catch (e) {}
}

function handleVideoThumbFallback(imgEl) {
  if (!imgEl) return;
  imgEl.onerror = null;

  var parent = imgEl.parentElement;
  var poster = parent ? parent.querySelector('.video-thumb-poster') : null;
  if (parent && !poster) {
    poster = document.createElement('div');
    poster.className = 'video-thumb-poster';
    poster.innerHTML = '<i class="fas fa-film video-strip-icon"></i><span class="video-tag-pill">VIDEO</span>';
    parent.insertBefore(poster, parent.firstChild);
  } else if (poster) {
    poster.style.display = 'flex';
  }

  var vidUrl = imgEl.dataset.vidUrl;
  var vidId = imgEl.dataset.vidId;
  var gId = imgEl.dataset.gid;

  // Lazy load: never stream full video in background; video loads only when user clicks.

  // 2. Start smart retry polling for Google Drive async thumbnail generation (max 2 retries)
  var retries = parseInt(imgEl.dataset.retries || '0', 10);
  if (retries < 2) {
    imgEl.dataset.retries = String(retries + 1);
    var delay = 3500 + retries * 2000;
    setTimeout(function () {
      if (!imgEl.isConnected) return;
      var testImg = new Image();
      var base = imgEl.src.split('&_retry=')[0];
      testImg.src = base + '&_retry=' + Date.now();
      testImg.onload = function () {
        if (imgEl.isConnected) {
          imgEl.src = testImg.src;
          imgEl.style.display = 'block';
          if (poster) poster.style.display = 'none';
          try {
            if (gId) localStorage.setItem('td_vthumb_' + gId, testImg.src);
            if (vidId) localStorage.setItem('td_vthumb_' + vidId, testImg.src);
          } catch(e) {}
        }
      };
    }, delay);
  }
}

function handleImageThumbFallback(imgEl) {
  if (!imgEl) return;
  imgEl.onerror = null;
  var retries = parseInt(imgEl.dataset.retries || '0', 10);
  if (retries < 2) {
    imgEl.dataset.retries = String(retries + 1);
    var delay = 3000 + retries * 2000;
    setTimeout(function () {
      if (!imgEl.isConnected) return;
      var testImg = new Image();
      var base = imgEl.src.split('&_r=')[0];
      testImg.src = base + '&_r=' + Date.now();
      testImg.onload = function () {
        if (imgEl.isConnected) {
          imgEl.src = testImg.src;
          imgEl.style.display = 'block';
        }
      };
      testImg.onerror = function () {
        var col = imgEl.dataset.col || '#30d158';
        var icon = imgEl.dataset.icon || 'fa-file-image';
        if (imgEl.parentElement) {
          imgEl.parentElement.innerHTML = '<div class="fg-icon" style="color:' + col + '"><i class="fas ' + icon + '"></i></div>';
        }
      };
    }, delay);
    return;
  }
  var col = imgEl.dataset.col || '#30d158';
  var icon = imgEl.dataset.icon || 'fa-file-image';
  if (imgEl.parentElement) {
    imgEl.parentElement.innerHTML = '<div class="fg-icon" style="color:' + col + '"><i class="fas ' + icon + '"></i></div>';
  }
}

function handleDocThumbFallback(imgEl) {
  if (!imgEl) return;
  imgEl.onerror = null;
  var col = imgEl.dataset.col || '#4e86f5';
  var icon = imgEl.dataset.icon || 'fa-file-lines';
  var pill = imgEl.dataset.pill || 'DOC';
  var parent = imgEl.parentElement;
  if (parent) {
    parent.className = 'fg-icon doc-icon-fallback';
    parent.style.color = col;
    parent.style.position = 'relative';
    parent.innerHTML = '<i class="fas ' + icon + '"></i><span class="file-type-pill" style="position:absolute;bottom:-4px;font-size:.58rem;background:' + col + '26;color:' + col + ';padding:1px 5px;border-radius:4px;font-weight:700">' + pill + '</span>';
  }
}

function folderCard(f){
  const isSelected = S.selectedFiles && S.selectedFiles.has(f.id);
  const isLocked = !!f.isLocked;
  const isAdmin = S.ses && S.ses.role === 'admin';
  const canDelete = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDelete !== false;
  const canRename = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserRename !== false;
  const isAdminOnly = !!f.adminOnly;
  const isCustomAccess = Array.isArray(f.allowedUsers) && f.allowedUsers.length > 0;
  const subCount = (window._folderSubCounts && window._folderSubCounts[f.id] !== undefined) ? window._folderSubCounts[f.id] : 0;

  return `<div class="fg-card folder-card ${isSelected ? 'is-selected' : ''} ${isLocked ? 'is-locked-folder' : ''} ${isAdminOnly ? 'is-admin-only' : ''}" data-item-id="${esc(f.id)}" ondblclick="openFolderTarget('${esc(f.driveId)}','${esc(f.id)}')" onclick="handleFolderCardClick('${esc(f.driveId)}','${esc(f.id)}', event)" title="${esc(f.name)}">
    <div class="card-select-btn ${isSelected ? 'selected' : ''}" onclick="event.stopPropagation(); toggleFileSelect('${esc(f.id)}')" title="Select folder">
      <i class="fas fa-check"></i>
    </div>
    <div class="card-bill-btn" onclick="event.stopPropagation();window.open('/trip.html?folder=' + encodeURIComponent('${esc(f.id)}') + '&drive=' + encodeURIComponent('${esc(f.driveId||_driveId||"")}'),'_blank')" title="Trip Bills & Expense Splitter">
      <i class="fas fa-receipt"></i> <span class="bill-label">Bills</span>
    </div>
    ${isLocked ? `
      <div class="card-security-btn locked" onclick="event.stopPropagation();showRemoveFolderLockDialog('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Protected Folder (Click to manage password)">
        <i class="fas fa-shield-halved"></i> <span class="sec-label">Protected</span>
      </div>
    ` : `
      <div class="card-security-btn unlocked" onclick="event.stopPropagation();showLockFolderDialog('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Set Folder Password Protection">
        <i class="fas fa-lock"></i> <span class="sec-label">Protect</span>
      </div>
    `}
    ${isAdmin && isAdminOnly ? `
      <div class="card-admin-badge" title="Hidden from all users & guests (Admin Only)">
        <i class="fas fa-user-secret"></i> Admin Only
      </div>
    ` : isAdmin && isCustomAccess ? `
      <div class="card-custom-badge" title="Restricted to ${f.allowedUsers.length} user(s)">
        <i class="fas fa-user-lock"></i> Restricted
      </div>
    ` : ''}
    <div class="fg-icon xl" style="position:relative;margin-top:0.35rem">
      <i class="fas ${isLocked ? 'fa-folder-closed' : 'fa-folder'}" style="color:${isLocked ? '#ffd700' : '#ff9f0a'}"></i>
    </div>
    <div class="fg-name" style="display:flex;align-items:center;justify-content:center;gap:4px">
      <span class="truncate">${esc(f.name)}</span>
    </div>
    <div class="fg-meta">${subCount > 0 ? subCount + ' items' : 'Folder'}</div>
    <div class="fg-acts folder-acts">
      ${isAdmin ? `
        <button class="icon-btn xs" onclick="event.stopPropagation();showFolderVisibilityDialog('${esc(f.id)}')" title="Folder Visibility & Privacy Settings"><i class="fas ${isAdminOnly ? 'fa-eye-slash' : isCustomAccess ? 'fa-user-lock' : 'fa-eye'}"></i></button>
      ` : ''}
      ${canRename ? `<button class="icon-btn xs" onclick="event.stopPropagation();promptRenameFolder('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Rename folder"><i class="fas fa-pen"></i></button>` : ''}
      ${canDelete ? `<button class="icon-btn xs danger" onclick="event.stopPropagation();confirmDeleteFolder('${esc(f.id)}','${esc(f.name)}')" title="Delete folder"><i class="fas fa-trash-alt"></i></button>` : ''}
    </div>
  </div>`;
}

const _thumbMemCache = new Map();
function getCachedThumb(key) {
  if (!key) return null;
  if (_thumbMemCache.has(key)) return _thumbMemCache.get(key);
  try {
    const val = localStorage.getItem(key);
    _thumbMemCache.set(key, val);
    return val;
  } catch(e) {
    return null;
  }
}

function fileCard(f){
  const cfg=ftCfg(f.name,f.mimeType);
  const isMedia=['image','video','audio'].includes(cfg.cat);
  const isImage=cfg.cat==='image';
  const isVideo=cfg.cat==='video';
  const isPdf = /\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf';
  const isArchive = /\.(zip|rar|7z|tar|gz)$/i.test(f.name);
  const isDoc = /\.(docx?|xlsx?|pptx?|csv|tsv|ods|txt|md|log|json|xml|rtf)$/i.test(f.name);
  const docExt = (f.name||'').split('.').pop().toUpperCase();
  const docPillText = ['DOCX','DOC'].includes(docExt)?'DOCX':['XLSX','XLS','ODS'].includes(docExt)?'EXCEL':docExt==='CSV'?'CSV':['PPTX','PPT'].includes(docExt)?'PPT':docExt==='PDF'?'PDF':(docExt||'DOC');
  const driveId=f.driveId||_driveId||(S.db&&S.db.drives&&S.db.drives[0]?S.db.drives[0].id:'');
  const previewUrl=getFileDownloadUrl(f.googleFileId, driveId, true);
  const thumbUrl = getFileThumbUrl(f.googleFileId, driveId);
  const isSelected = S.selectedFiles && S.selectedFiles.has(f.id);
  const isAdmin = S.ses && S.ses.role === 'admin';
  const canDownload = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDownload !== false;
  const canDelete = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDelete !== false;
  const canRename = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserRename !== false;

  const dblAction = isMedia ? `openMedia('${esc(f.id)}')` :
    isPdf ? `openPdfViewer('${esc(f.id)}')` :
    isDoc ? `openDocViewer('${esc(f.id)}')` :
    isArchive ? `openArchiveViewer('${esc(f.id)}')` :
    (canDownload ? `downloadFile('${esc(f.id)}')` : `toast('File downloads disabled by administrator','warning')`);

  const blankGif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  return `<div class="fg-card ${isImage?'is-image':isVideo?'is-video':''} ${isSelected ? 'is-selected' : ''}" data-item-id="${esc(f.id)}" ondblclick="${dblAction}" onclick="handleCardClick('${esc(f.id)}', event)">
    <div class="card-select-btn ${isSelected ? 'selected' : ''}" onclick="event.stopPropagation(); toggleFileSelect('${esc(f.id)}')" title="Select file">
      <i class="fas fa-check"></i>
    </div>
    ${isImage ? `
      <div class="fg-thumb-wrap">
        <img class="fg-thumb" src="${blankGif}" data-gid="${esc(f.googleFileId||'')}" data-thumb-key="td_ithumb_${esc(f.googleFileId||f.id)}" data-deferred-src="${thumbUrl}" alt="${esc(f.name)}" decoding="async" data-col="${cfg.col}" data-icon="${cfg.icon}" onerror="handleImageThumbFallback(this)">
        <div class="thumb-hover-overlay"><i class="fas fa-eye"></i></div>
      </div>
    ` : isVideo ? `
      <div class="fg-thumb-wrap video-thumb-wrap">
        <img class="fg-thumb video-fg-thumb" src="${blankGif}" data-thumb-key="td_vthumb_${esc(f.googleFileId||f.id)}" data-deferred-src="${thumbUrl}" data-drive-id="${esc(driveId)}" data-folder-id="${esc(f.folderId||'')}" alt="${esc(f.name)}" decoding="async" data-vid-url="${previewUrl}" data-vid-id="${esc(f.id)}" data-gid="${esc(f.googleFileId||'')}" onerror="handleVideoThumbFallback(this)">
        <div class="video-play-badge"><i class="fas fa-play"></i></div>
        <span class="video-tag-pill">VIDEO</span>
        <div class="thumb-hover-overlay"><i class="fas fa-play"></i></div>
      </div>
    ` : (isDoc || isPdf) ? `
      <div class="fg-thumb-wrap doc-thumb-wrap">
        <img class="fg-thumb doc-fg-thumb" src="${blankGif}" data-deferred-src="${thumbUrl}" alt="${esc(f.name)}" decoding="async" data-col="${cfg.col}" data-icon="${cfg.icon}" data-pill="${docPillText}" onerror="handleDocThumbFallback(this)">
        <div class="doc-badge-pill" style="background:${cfg.col}">${docPillText}</div>
        <div class="thumb-hover-overlay"><i class="fas fa-eye"></i></div>
      </div>
    ` : isArchive ? `
      <div class="fg-icon" style="color:#ff9f0a;position:relative">
        <i class="fas fa-file-zipper"></i>
        <span class="file-type-pill" style="position:absolute;bottom:-4px;font-size:.58rem;background:rgba(255,159,10,0.2);color:#ff9f0a;padding:1px 5px;border-radius:4px;font-weight:700">ZIP</span>
      </div>
    ` : `
      <div class="fg-icon" style="color:${cfg.col}"><i class="fas ${cfg.icon}"></i></div>
    `}
    <div class="fg-name" title="${esc(f.name)}">${esc(f.name)}</div>
    <div class="fg-meta">${fmt(f.size||0)}</div>
    <div class="fg-acts">
      <button class="icon-btn xs star-btn ${f.starred?'starred':''}" data-star-id="${esc(f.id)}" onclick="event.stopPropagation();toggleStar('${esc(f.id)}')" title="${f.starred?'Unstar':'Star'}"><i class="fas fa-star" style="${f.starred?'color:#ffcc00':''}"></i></button>
      ${canRename ? `<button class="icon-btn xs" onclick="event.stopPropagation();promptRenameFile('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Rename File"><i class="fas fa-pen"></i></button>` : ''}
      <button class="icon-btn xs" onclick="event.stopPropagation();showCopyDialog(['${esc(f.id)}'])" title="Copy to Folder"><i class="fas fa-copy"></i></button>
      ${isMedia ? `<button class="icon-btn xs" onclick="event.stopPropagation();openMedia('${esc(f.id)}')" title="Preview Media"><i class="fas fa-eye"></i></button>` :
        isPdf ? `<button class="icon-btn xs" onclick="event.stopPropagation();openPdfViewer('${esc(f.id)}')" title="View PDF"><i class="fas fa-eye"></i></button>` :
        isDoc ? `<button class="icon-btn xs" onclick="event.stopPropagation();openDocViewer('${esc(f.id)}')" title="View Document"><i class="fas fa-eye"></i></button>` :
        isArchive ? `<button class="icon-btn xs" onclick="event.stopPropagation();openArchiveViewer('${esc(f.id)}')" title="View Archive"><i class="fas fa-eye"></i></button>` : ''}
      ${canDownload ? `<button class="icon-btn xs" onclick="event.stopPropagation();downloadFile('${esc(f.id)}')" title="Download"><i class="fas fa-download"></i></button>` : ''}
      ${canDelete ? `<button class="icon-btn xs danger" onclick="event.stopPropagation();confirmDeleteFile('${esc(f.id)}','${esc(f.name)}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
    </div>
  </div>`;
}

function folderRow(f){
  const isSelected = S.selectedFiles && S.selectedFiles.has(f.id);
  const isLocked = !!f.isLocked;
  const isAdmin = S.ses && S.ses.role === 'admin';
  const canDelete = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDelete !== false;
  const canRename = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserRename !== false;
  const isAdminOnly = !!f.adminOnly;
  const isCustomAccess = Array.isArray(f.allowedUsers) && f.allowedUsers.length > 0;
  return `<div class="fl-row ${isSelected ? 'is-selected' : ''}" data-item-id="${esc(f.id)}" ondblclick="openFolderTarget('${esc(f.driveId)}','${esc(f.id)}')" onclick="openFolderTarget('${esc(f.driveId)}','${esc(f.id)}')">
    <span style="display:flex;align-items:center;gap:8px">
      <input type="checkbox" class="row-select-check" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); toggleFileSelect('${esc(f.id)}')">
      <i class="fas ${isLocked ? 'fa-folder-closed' : 'fa-folder'}" style="color:${isLocked ? '#ffd700' : '#ff9f0a'};margin-right:.4rem"></i>
      ${esc(f.name)}
      ${isLocked ? `<span class="badge-locked sm" style="margin-left:6px"><i class="fas fa-shield-halved"></i> Protected</span>` : ''}
      ${isAdmin && isAdminOnly ? `<span class="badge-admin-only sm" style="margin-left:6px"><i class="fas fa-user-secret"></i> Admin Only</span>` : ''}
      ${isAdmin && isCustomAccess ? `<span class="badge-custom-access sm" style="margin-left:6px"><i class="fas fa-user-lock"></i> Restricted</span>` : ''}
    </span>
    <span>—</span><span>${fmtDate(f.date)}</span>
    <span style="display:flex;gap:.3rem;align-items:center">
      ${canRename ? `<button class="icon-btn xs" onclick="event.stopPropagation();promptRenameFolder('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Rename Folder"><i class="fas fa-pen"></i></button>` : ''}
      ${isLocked ? `
        <button class="icon-btn xs" style="color:#ffd700" onclick="event.stopPropagation();showRemoveFolderLockDialog('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Protected folder - Click to manage password"><i class="fas fa-shield-halved"></i></button>
      ` : `
        <button class="icon-btn xs" onclick="event.stopPropagation();showLockFolderDialog('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Set Folder Password"><i class="fas fa-lock"></i></button>
      `}
      ${isAdmin ? `
        <button class="icon-btn xs" onclick="event.stopPropagation();showFolderVisibilityDialog('${esc(f.id)}')" title="Folder Visibility & Privacy Settings"><i class="fas ${isAdminOnly ? 'fa-eye-slash' : isCustomAccess ? 'fa-user-lock' : 'fa-eye'}"></i></button>
      ` : ''}
      ${canDelete ? `<button class="icon-btn xs danger" onclick="confirmDeleteFolder('${esc(f.id)}','${esc(f.name)}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
    </span>
  </div>`;
}

function fileRow(f){
  const cfg = ftCfg(f.name, f.mimeType);
  const isMedia = ['image','video','audio'].includes(cfg.cat);
  const isPdf = /\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf';
  const isArchive = /\.(zip|rar|7z|tar|gz)$/i.test(f.name);
  const isDoc = /\.(docx?|xlsx?|pptx?|csv|tsv|ods|txt|md|log|json|xml|rtf)$/i.test(f.name);
  const isSelected = S.selectedFiles && S.selectedFiles.has(f.id);
  const isAdmin = S.ses && S.ses.role === 'admin';
  const canDownload = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDownload !== false;
  const canDelete = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDelete !== false;
  const canRename = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserRename !== false;
  const dblAction = isMedia ? `openMedia('${esc(f.id)}')` :
    isPdf ? `openPdfViewer('${esc(f.id)}')` :
    isDoc ? `openDocViewer('${esc(f.id)}')` :
    isArchive ? `openArchiveViewer('${esc(f.id)}')` :
    (canDownload ? `downloadFile('${esc(f.id)}')` : `toast('File downloads disabled by administrator','warning')`);

  return `<div class="fl-row ${isSelected ? 'is-selected' : ''}" data-item-id="${esc(f.id)}" ondblclick="${dblAction}">
    <span style="display:flex;align-items:center;gap:8px">
      <input type="checkbox" class="row-select-check" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); toggleFileSelect('${esc(f.id)}')">
      <i class="fas ${cfg.icon}" style="color:${cfg.col};margin-right:.4rem"></i>${esc(f.name)}
    </span>
    <span>${fmt(f.size||0)}</span><span>${fmtDate(f.date)}</span>
    <span style="display:flex;gap:.2rem">
      <button class="icon-btn xs star-btn ${f.starred?'starred':''}" data-star-id="${esc(f.id)}" onclick="event.stopPropagation();toggleStar('${esc(f.id)}')" title="${f.starred?'Unstar':'Star'}"><i class="fas fa-star" style="${f.starred?'color:#ffcc00':''}"></i></button>
      ${canRename ? `<button class="icon-btn xs" onclick="event.stopPropagation();promptRenameFile('${esc(f.id)}','${esc(f.name).replace(/'/g,"\\'")}')" title="Rename File"><i class="fas fa-pen"></i></button>` : ''}
      <button class="icon-btn xs" onclick="event.stopPropagation();showCopyDialog(['${esc(f.id)}'])" title="Copy to Folder"><i class="fas fa-copy"></i></button>
      ${isMedia ? `<button class="icon-btn xs" onclick="event.stopPropagation();openMedia('${esc(f.id)}')"><i class="fas fa-eye"></i></button>` :
        isPdf ? `<button class="icon-btn xs" onclick="event.stopPropagation();openPdfViewer('${esc(f.id)}')"><i class="fas fa-eye"></i></button>` :
        isDoc ? `<button class="icon-btn xs" onclick="event.stopPropagation();openDocViewer('${esc(f.id)}')"><i class="fas fa-eye"></i></button>` :
        isArchive ? `<button class="icon-btn xs" onclick="event.stopPropagation();openArchiveViewer('${esc(f.id)}')"><i class="fas fa-eye"></i></button>` : ''}
      ${canDownload ? `<button class="icon-btn xs" onclick="event.stopPropagation();downloadFile('${esc(f.id)}')" title="Download"><i class="fas fa-download"></i></button>` : ''}
      ${canDelete ? `<button class="icon-btn xs danger" onclick="event.stopPropagation();confirmDeleteFile('${esc(f.id)}','${esc(f.name)}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
    </span>
  </div>`;
}

function selectCard(el){
  document.querySelectorAll('.fg-card.selected').forEach(e=>e.classList.remove('selected'));
  if(el) el.classList.add('selected');
}

function handleCardClick(id, event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey) {
    toggleFileSelect(id);
    return;
  }
  if (S.selectedFiles && S.selectedFiles.size > 0) {
    toggleFileSelect(id);
    return;
  }
  const el = document.querySelector(`[data-item-id="${id}"]`);
  if (el) selectCard(el);
}

function toggleFileSelect(id) {
  if (!S.selectedFiles) S.selectedFiles = new Set();
  if (S.selectedFiles.has(id)) S.selectedFiles.delete(id);
  else S.selectedFiles.add(id);
  updateSelectionUI();
}

function selectAllCurrentFiles() {
  if (!S.selectedFiles) S.selectedFiles = new Set();
  const db = S.db || {};
  const currentFolders = (db.folders || []).filter(f => f.driveId === _driveId && f.parentId === (_folderId || null) && !f.trashed);
  const currentFiles = (db.files || []).filter(f => f.driveId === _driveId && f.folderId === (_folderId || null) && !f.trashed);
  currentFolders.forEach(f => S.selectedFiles.add(f.id));
  currentFiles.forEach(f => S.selectedFiles.add(f.id));
  updateSelectionUI();
}

function toggleSelectAllCurrent() {
  if (!S.selectedFiles) S.selectedFiles = new Set();
  const db = S.db || {};
  const currentFolders = (db.folders || []).filter(f => f.driveId === _driveId && f.parentId === (_folderId || null) && !f.trashed);
  const currentFiles = (db.files || []).filter(f => f.driveId === _driveId && f.folderId === (_folderId || null) && !f.trashed);
  const allCurrent = [...currentFolders, ...currentFiles];
  if (allCurrent.length === 0) return;

  const allSelected = allCurrent.every(item => S.selectedFiles.has(item.id));
  if (allSelected) {
    allCurrent.forEach(item => S.selectedFiles.delete(item.id));
  } else {
    allCurrent.forEach(item => S.selectedFiles.add(item.id));
  }
  updateSelectionUI();
}

function selectFilesOnly() {
  if (!S.selectedFiles) S.selectedFiles = new Set();
  S.selectedFiles.clear();
  const db = S.db || {};
  const currentFiles = (db.files || []).filter(f => f.driveId === _driveId && f.folderId === (_folderId || null) && !f.trashed);
  currentFiles.forEach(f => S.selectedFiles.add(f.id));
  updateSelectionUI();
  if (currentFiles.length === 0) {
    toast('No loose files found in current view', 'info');
  } else {
    toast(`Selected ${currentFiles.length} file(s) (folders unselected)`, 'info');
  }
}

function clearFileSelection() {
  if (S.selectedFiles) S.selectedFiles.clear();
  updateSelectionUI();
}

function updateSelectionUI() {
  const count = S.selectedFiles ? S.selectedFiles.size : 0;
  const bar = $('multiSelectBar');
  const countEl = $('msCount');
  if (countEl) countEl.textContent = count;
  if (bar) {
    bar.classList.toggle('hidden', count === 0);
    const isAdmin = S.ses && S.ses.role === 'admin';
    const canDelete = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDelete !== false;
    const msDeleteBtn = bar.querySelector('.btn-danger');
    if (msDeleteBtn) msDeleteBtn.style.display = canDelete ? '' : 'none';
    const msPermBtn = $('msPermanentDeleteBtn');
    if (msPermBtn) msPermBtn.style.display = isAdmin ? '' : 'none';
    const canDownload = isAdmin || !S.db || !S.db.policy || S.db.policy.allowUserDownload !== false;
    const msZipBtn = $('msZipBtn');
    if (msZipBtn) msZipBtn.style.display = canDownload ? '' : 'none';
  }

  document.querySelectorAll('.fg-card, .fl-row, .folder-chip-card').forEach(el => {
    const id = el.getAttribute('data-item-id');
    const isSelected = id && S.selectedFiles && S.selectedFiles.has(id);
    el.classList.toggle('is-selected', !!isSelected);
    const btn = el.querySelector('.card-select-btn, .fchip-select-btn');
    if (btn) btn.classList.toggle('selected', !!isSelected);
    const chk = el.querySelector('.row-select-check');
    if (chk) chk.checked = !!isSelected;
  });
}


async function downloadSelectedAsZip() {
  if (!S.selectedFiles || S.selectedFiles.size === 0 || !S.db) return;
  var isAdmin = S.ses && S.ses.role === 'admin';
  if (!isAdmin && S.db.policy && S.db.policy.allowUserDownload === false) {
    return toast('Downloads are disabled by administrator', 'warning');
  }
  if (typeof buildZipBlob !== 'function') {
    return toast('ZIP builder unavailable — refresh the page', 'error');
  }
  var selectedIds = Array.from(S.selectedFiles);
  var fileEntries = [];
  var seenFileIds = new Set();
  var folderMap = new Map((S.db.folders || []).map(function(f){ return [f.id, f]; }));

  function collectFolderFiles(fId, prefix) {
    (S.db.files || []).forEach(function(fl) {
      if (!fl.trashed && !fl.destroyed && fl.folderId === fId && !seenFileIds.has(fl.id)) {
        seenFileIds.add(fl.id);
        fileEntries.push({ file: fl, zipPath: prefix + fl.name });
      }
    });
    (S.db.folders || []).forEach(function(sub) {
      if (!sub.trashed && !sub.destroyed && sub.parentId === fId) {
        collectFolderFiles(sub.id, prefix + sub.name + '/');
      }
    });
  }

  selectedIds.forEach(function(id) {
    var f = (S.db.files || []).find(function(x){ return x.id === id; });
    if (f && !f.trashed && !f.destroyed && !seenFileIds.has(f.id)) {
      seenFileIds.add(f.id);
      fileEntries.push({ file: f, zipPath: f.name });
      return;
    }
    var fld = folderMap.get(id);
    if (fld && !fld.trashed && !fld.destroyed) {
      collectFolderFiles(fld.id, fld.name + '/');
    }
  });

  if (!fileEntries.length) return toast('No downloadable files found in selection', 'warning');
  if (fileEntries.length > 80) {
    if (!confirm('You selected ' + fileEntries.length + ' files. Downloading all into a browser ZIP may use significant memory. Continue?')) return;
  }

  var zipBtn = $('msZipBtn');
  if (zipBtn) zipBtn.disabled = true;
  var doneCnt = 0;
  var zipData = [];
  var usedNames = new Set();
  toast('Preparing ZIP (' + fileEntries.length + ' files)…', 'info', 4000);

  try {
    var queue = [...fileEntries];
    var workers = Array.from({ length: Math.min(3, queue.length) }, async function() {
      while (queue.length) {
        var entry = queue.shift();
        var fl = entry.file;
        var url = getFileDownloadUrl(fl.googleFileId, fl.driveId || _driveId, false);
        try {
          var resp = await fetch(url);
          if (resp.ok) {
            var buf = await resp.arrayBuffer();
            var name = entry.zipPath;
            while (usedNames.has(name)) {
              var dot = name.lastIndexOf('.');
              name = dot > 0 ? (name.slice(0, dot) + '_' + doneCnt + name.slice(dot)) : (name + '_' + doneCnt);
            }
            usedNames.add(name);
            zipData.push({ name: name, data: new Uint8Array(buf) });
          }
        } catch(e) {}
        doneCnt++;
        if (zipBtn) zipBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + doneCnt + '/' + fileEntries.length;
      }
    });
    await Promise.all(workers);

    if (!zipData.length) return toast('Failed to fetch selected files for ZIP', 'error');
    var blob = buildZipBlob(zipData);
    var curFold = _folderId ? folderMap.get(_folderId) : null;
    var zipName = (curFold ? curFold.name : 'TeleDrive_Files').replace(/[^a-zA-Z0-9_-]/g, '_') + '.zip';
    var a = document.createElement('a');
    var objUrl = URL.createObjectURL(blob);
    a.href = objUrl;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function() { URL.revokeObjectURL(objUrl); a.remove(); }, 2500);
    toast('ZIP downloaded (' + zipData.length + ' files)!', 'success', 4000);
  } catch(e) {
    toast('ZIP error: ' + e.message, 'error');
  } finally {
    if (zipBtn) {
      zipBtn.disabled = false;
      zipBtn.innerHTML = '<i class="fas fa-file-zipper"></i> ZIP';
    }
  }
}

async function deleteSelectedFiles() {
  if (!S.selectedFiles || S.selectedFiles.size === 0) return;
  const isAdmin = S.ses && S.ses.role === 'admin';
  if (!isAdmin && S.db && S.db.policy && S.db.policy.allowUserDelete === false) {
    toast('File deletions are disabled by administrator', 'warning');
    return;
  }
  const count = S.selectedFiles.size;
  if (!confirm(`Move ${count} selected item(s) to Recycle Bin?`)) return;

  const ids = Array.from(S.selectedFiles);
  toast(`Moving ${count} item(s) to Recycle Bin…`, 'info');
  const res = await apiBatchTrash(ids);
  if (res && res.ok) {
    toast(`${res.count || count} item(s) moved to Recycle Bin`, 'success');
    clearFileSelection();
    S.db = await apiFetchDB();
    renderSidebarStorage();
    renderFilesPage(_driveId, _folderId);
  } else {
    toast(res ? (res.error || 'Failed to move items to trash') : 'Network error', 'error');
  }
}

async function permanentDeleteSelectedFiles() {
  if (!S.selectedFiles || S.selectedFiles.size === 0) return;
  const isAdmin = S.ses && S.ses.role === 'admin';
  if (!isAdmin) {
    toast('Only administrator can permanently delete items directly', 'warning');
    return;
  }
  const count = S.selectedFiles.size;
  if (!confirm(`PERMANENTLY DELETE ${count} selected item(s) from Google Drive?\n\nWARNING: This cannot be undone and will permanently free up Google Drive storage space immediately.`)) return;

  const ids = Array.from(S.selectedFiles);
  toast(`Permanently deleting ${count} item(s) from Google Drive…`, 'info');

  let totalDeleted = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const res = await apiBatchPermanentDelete(chunk);
    if (res && res.ok) {
      totalDeleted += (res.count || chunk.length);
    } else {
      toast(res ? (res.error || 'Failed during permanent deletion') : 'Network error', 'error');
      break;
    }
  }

  toast(`${totalDeleted} item(s) permanently deleted from Google Drive`, 'success');
  clearFileSelection();
  S.db = await apiFetchDB();
  // Cache updated state so page refresh within 90s doesn't show deleted items
  saveFreshDBOverride(S.db.folders, S.db.files);
  renderSidebarStorage();
  renderFilesPage(_driveId, _folderId);
}

// ─── Quota Tracker ─────────────────────────────────────
async function renderQuotaPage(){
  const pc=$('pageContent');if(!pc)return;
  const allowed=getAllowedDriveIds();
  const drives=(S.db?.drives||[]).filter(d=>allowed.length===0||allowed.includes(d.id));
  pc.innerHTML=`<div class="inner-page">
    <div class="page-hd"><h2>Quota Tracker</h2><p>Live storage usage across ${S.ses.role==='admin'?'all connected drives':'your assigned drive'}</p></div>
    <div class="quota-grid" id="quotaGrid">
      ${drives.length?drives.map(d=>{const used=d.usedBytes||0;const cap=d.capacity||0;const pct=cap?Math.min(100,Math.round(used/cap*100)):0;const free=Math.max(0,cap-used);return`<div class="quota-card">
        <div class="quota-card-top">
          <div class="qc-avatar" style="background:${d.color}22;color:${d.color}">${(d.name||'?')[0].toUpperCase()}</div>
          <div><div class="qc-name">${esc(d.name)}</div><div class="qc-email">${esc(d.email)}</div></div>
        </div>
        <div class="qc-usage">${pct}% (${fmt(used)} used)</div>
        <div class="qc-bar"><div class="qc-fill" style="width:${pct}%;background:${d.color}"></div></div>
        <div class="qc-meta"><span>${fmt(used)} used</span><span style="color:#30d158;font-weight:600">${fmt(free)} free remaining</span><span>${fmt(cap)} total</span></div>
      </div>`}).join(''):`<div class="empty-state"><div class="empty-icon"><i class="fas fa-chart-pie"></i></div><h3>No drives connected</h3></div>`}
    </div>
  </div>`;
  // Refresh live quota for admin and private user
  if((S.ses.role==='admin'||S.ses.role==='user')&&drives.length){
    const r=await apiDriveQuota().catch(()=>null);
    if(r?.drives){
      r.drives.forEach(qd=>{const d=S.db?.drives?.find(x=>x.id===qd.id);if(d&&!qd.error){d.capacity=qd.capacity;d.usedBytes=qd.usedBytes;}});
      renderSidebarStorage();
      // Re-populate cards if on quota page
      const qg = $('quotaGrid');
      if(qg && _curPage === 'quota') {
        qg.innerHTML = drives.map(d=>{const used=d.usedBytes||0;const cap=d.capacity||0;const pct=cap?Math.min(100,Math.round(used/cap*100)):0;const free=Math.max(0,cap-used);return`<div class="quota-card">
          <div class="quota-card-top">
            <div class="qc-avatar" style="background:${d.color}22;color:${d.color}">${(d.name||'?')[0].toUpperCase()}</div>
            <div><div class="qc-name">${esc(d.name)}</div><div class="qc-email">${esc(d.email)}</div></div>
          </div>
          <div class="qc-usage">${pct}% (${fmt(used)} used)</div>
          <div class="qc-bar"><div class="qc-fill" style="width:${pct}%;background:${d.color}"></div></div>
          <div class="qc-meta"><span>${fmt(used)} used</span><span style="color:#30d158;font-weight:600">${fmt(free)} free remaining</span><span>${fmt(cap)} total</span></div>
        </div>`}).join('');
      }
    }
  }
}

function hydrateMultiFolderThumbs(container, files) {
  if (!container || !files || !files.length) return;
  if (!window._folderThumbCache) window._folderThumbCache = {};
  var buckets = new Map();
  files.forEach(function(f) {
    var dId = f.driveId || _driveId || (S.db && S.db.drives && S.db.drives[0] ? S.db.drives[0].id : '');
    var pk = (dId || '') + ':' + (f.folderId || 'root');
    if (!window._folderThumbCache[pk] && !buckets.has(pk)) {
      buckets.set(pk, { driveId: dId, folderId: f.folderId || null, pk: pk });
    }
  });
  var failedPacks = new Set();
  function applyImg(img) {
    if (!img || !img.isConnected || img.dataset.thumbLoaded === '1') return;
    var gid = img.getAttribute('data-gid');
    var tKey = img.getAttribute('data-thumb-key');
    var defSrc = img.getAttribute('data-deferred-src');
    var dId = img.getAttribute('data-drive-id') || '';
    var fId = img.getAttribute('data-folder-id') || 'root';
    var pk = dId + ':' + fId;
    if (!dId && defSrc) {
      var m = defSrc.match(/driveId=([^&]+)/);
      if (m) pk = decodeURIComponent(m[1]) + ':' + fId;
    }
    var pack = null;
    if (gid && window._folderThumbCache) {
      for (var k of Object.keys(window._folderThumbCache)) {
        if (window._folderThumbCache[k] && window._folderThumbCache[k][gid]) { pack = window._folderThumbCache[k]; break; }
      }
    }
    var srcVal = (pack && gid && pack[gid]) || (tKey ? getCachedThumb(tKey) : null);
    if (!srcVal && (buckets.size === 0 || failedPacks.has(pk))) srcVal = defSrc;
    if (srcVal) {
      img.dataset.thumbLoaded = '1';
      img.src = srcVal;
    }
  }
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function(entries) {
    entries.forEach(function(ent) {
      if (ent.isIntersecting) {
        applyImg(ent.target);
        if (ent.target.dataset.thumbLoaded === '1') io.unobserve(ent.target);
      }
    });
  }, { root: container, rootMargin: '200px 0px' }) : null;
  container.querySelectorAll('img[data-deferred-src]').forEach(function(im) {
    if (io) io.observe(im); else applyImg(im);
  });
  if (buckets.size > 0 && typeof apiFetchFolderThumbPack === 'function') {
    Array.from(buckets.values()).slice(0, 12).forEach(function(b) {
      apiFetchFolderThumbPack(b.driveId, b.folderId).then(function(res) {
        window._folderThumbCache[b.pk] = (res && res.thumbs) ? res.thumbs : {};
        container.querySelectorAll('img[data-deferred-src]:not([data-thumb-loaded="1"])').forEach(applyImg);
      }).catch(function() {
        failedPacks.add(b.pk);
        container.querySelectorAll('img[data-deferred-src]:not([data-thumb-loaded="1"])').forEach(applyImg);
      });
    });
  } else {
    setTimeout(function() {
      container.querySelectorAll('img[data-deferred-src]:not([data-thumb-loaded="1"])').forEach(function(im) {
        if (!im.dataset.thumbLoaded) { im.dataset.thumbLoaded = '1'; im.src = im.getAttribute('data-deferred-src'); }
      });
    }, 100);
  }
}

// ─── Recent Page ───────────────────────────────────────
function renderRecentPage(){
  const pc=$('pageContent');if(!pc)return;
  const allowed=getAllowedDriveIds();
  const files=[...(S.db?.files||[])]
    .filter(f=>!f.trashed && (allowed.length===0||allowed.includes(f.driveId)) && !isFileInLockedFolder(f))
    .sort((a,b)=>new Date(b.date)-new Date(a.date))
    .slice(0,50);
  pc.innerHTML=`<div class="inner-page">
    <div class="page-hd"><h2>Recent</h2><p>Recently uploaded files</p></div>
    ${files.length?`<div class="file-grid ${S.view||'md'}">${files.map(f=>fileCard(f)).join('')}</div>`:`<div class="empty-state"><div class="empty-icon"><i class="fas fa-clock-rotate-left"></i></div><h3>No files yet</h3></div>`}
  </div>`;
  if (files.length) hydrateMultiFolderThumbs(pc, files);
}

// ─── Activity Log ──────────────────────────────────────
function renderActivityPage(){
  const pc=$('pageContent');if(!pc)return;
  const log=S.db?.activityLog||[];
  const icons={upload:'fa-upload',download:'fa-download',delete:'fa-trash-alt',view:'fa-eye'};
  const colors={upload:['rgba(46,209,88,.12)','var(--success)'],download:['rgba(78,134,245,.12)','var(--primary)'],delete:['rgba(255,69,58,.12)','var(--danger)'],view:['rgba(143,145,168,.1)','var(--text2)']};
  pc.innerHTML=`<div class="inner-page">
    <div class="page-hd"><h2>Activity Log</h2><p>Recent file operations across all drives</p></div>
    <div class="card">
      <div class="activity-list">
        ${log.length?log.slice(0,100).map(l=>{const c=colors[l.type]||colors.view;return`<div class="act-row">
          <div class="act-ico" style="background:${c[0]};color:${c[1]}"><i class="fas ${icons[l.type]||'fa-circle'}"></i></div>
          <div class="act-info"><div class="act-name">${esc(l.name||'Unknown')}</div><div class="act-meta">${l.type} · ${fmt(l.size||0)}</div></div>
          <div class="act-time">${fmtDate(l.ts)}</div>
        </div>`}).join(''):`<div class="empty-state" style="min-height:200px"><div class="empty-icon"><i class="fas fa-list-ul"></i></div><h3>No activity yet</h3></div>`}
      </div>
    </div>
  </div>`;
}

// ─── Generic empty page ────────────────────────────────
function renderPage(title,icon,color,msg){
  $('pageContent').innerHTML=`<div class="inner-page">
    <div class="page-hd"><h2>${title}</h2></div>
    <div class="empty-state" style="min-height:300px">
      <div class="empty-icon"><i class="fas ${icon}" style="color:${color}"></i></div>
      <h3>${msg}</h3>
      <p>This feature is coming soon</p>
    </div>
  </div>`;
}

// ─── TM Panel ─────────────────────────────────────────
function toggleTMPanel(open) {
  const p = $('tmPanel');
  const b = $('tmBackdrop');
  if (!p) return;
  const willOpen = (typeof open === 'boolean') ? open : p.classList.contains('hidden');
  if (willOpen) {
    p.classList.remove('hidden');
    if (b) b.classList.remove('hidden');
    renderTM();
  } else {
    p.classList.add('hidden');
    if (b) b.classList.add('hidden');
  }
}

function renderTM(){
  const badge=$('tmBadge'), list=$('tmList'), speedEl=$('tmLiveSpeed'), hdSpeed=$('tmHdSpeed');
  const rawTransfers=tmLoad();

  // Deduplicate transfer items by name + size (keep latest or done item)
  const transfers = [];
  const seenMap = new Map();
  rawTransfers.forEach(t => {
    const key = (t.name || '') + '::' + (t.size || 0);
    if (!seenMap.has(key)) {
      seenMap.set(key, transfers.length);
      transfers.push(t);
    } else {
      const idx = seenMap.get(key);
      const existing = transfers[idx];
      if (t.status === 'done' || (t.status === 'uploading' && existing.status !== 'done')) {
        transfers[idx] = t;
      }
    }
  });

  const active=transfers.filter(t=>t.status==='uploading'||t.status==='queued');
  const uploading=transfers.filter(t=>t.status==='uploading');
  const failed=transfers.filter(t=>t.status==='failed');
  const interrupted=transfers.filter(t=>t.status==='interrupted');
  const done=transfers.filter(t=>t.status==='done');
  const totalSpeed=uploading.reduce((sum, t) => sum + (t.speed || 0), 0);

  // Calculate remaining queue bytes across all active (uploading + queued) files
  const remainingBytes = active.reduce((sum, t) => {
    const fSize = t.size || 0;
    const fUploaded = (t.uploaded || (t.pct ? Math.round(fSize * t.pct / 100) : 0));
    return sum + Math.max(0, fSize - fUploaded);
  }, 0);

  // Track upload session for steady batch ETA
  if (active.length > 0) {
    if (!window._uploadSessionStartTime) {
      window._uploadSessionStartTime = Date.now();
      window._uploadSessionInitialDone = done.length;
      window._uploadSessionBytesDone = 0;
    }
  } else {
    window._uploadSessionStartTime = null;
    window._uploadSessionInitialDone = 0;
    window._uploadSessionBytesDone = 0;
  }

  // Smooth rolling speed to prevent jumpy ETAs (only update during active transfer > 50 KB/s)
  if (totalSpeed > 50 * 1024) {
    window._rollingUploadSpeed = window._rollingUploadSpeed 
      ? (window._rollingUploadSpeed * 0.8 + totalSpeed * 0.2)
      : totalSpeed;
  }

  let queueEtaStr = '';
  if (active.length > 0) {
    const elapsed = window._uploadSessionStartTime ? (Date.now() - window._uploadSessionStartTime) / 1000 : 0;
    const filesDoneInSession = done.length - (window._uploadSessionInitialDone || 0);

    // If batch uploading (3+ files completed in session), use realistic sustained rate
    if (filesDoneInSession >= 3 && elapsed > 5) {
      const secPerFile = elapsed / filesDoneInSession;
      const fileEtaSec = Math.round(secPerFile * active.length);

      const bytesPerSec = (window._uploadSessionBytesDone && elapsed > 0) ? (window._uploadSessionBytesDone / elapsed) : 0;
      const byteEtaSec = (bytesPerSec > 20480 && remainingBytes > 0) ? Math.round(remainingBytes / bytesPerSec) : 0;

      const etaSec = (byteEtaSec > 0 && Math.abs(byteEtaSec - fileEtaSec) < fileEtaSec * 2.5)
        ? Math.round(byteEtaSec * 0.45 + fileEtaSec * 0.55)
        : fileEtaSec;

      if (etaSec > 0 && etaSec < 86400 * 2) {
        queueEtaStr = fmtEtaSec(etaSec);
      }
    } else {
      // Single file or early in session: use rolling transfer speed
      const effectiveSpeed = (window._rollingUploadSpeed && window._rollingUploadSpeed > 1024) ? window._rollingUploadSpeed : totalSpeed;
      if (effectiveSpeed > 1024 && remainingBytes > 0) {
        const sec = Math.round(remainingBytes / effectiveSpeed);
        if (sec > 0 && sec < 86400 * 2) {
          queueEtaStr = fmtEtaSec(sec);
        }
      }
    }
  }

  if(badge){
    if (active.length > 0) {
      badge.textContent = active.length;
      badge.classList.add('show');
      badge.classList.remove('has-failed');
    } else if (failed.length > 0) {
      badge.textContent = failed.length;
      badge.classList.add('show', 'has-failed');
    } else {
      badge.textContent = '';
      badge.classList.remove('show', 'has-failed');
    }
  }

  // Header retry button
  const retryAllHdr = $('tmRetryAllHdr');
  if (retryAllHdr) {
    retryAllHdr.classList.toggle('hidden', failed.length === 0);
    retryAllHdr.innerHTML = `<i class="fas fa-rotate-right"></i> Retry (${failed.length})`;
  }

  // Update live speed in topbar network meter
  if(speedEl){
    if(totalSpeed > 0){
      speedEl.textContent = fmtSpeed(totalSpeed) + (queueEtaStr ? ' · ' + queueEtaStr : '');
      speedEl.classList.add('active');
    } else if(uploading.length > 0){
      speedEl.textContent = 'Active' + (queueEtaStr ? ' · ' + queueEtaStr : '');
      speedEl.classList.add('active');
    } else if(active.length > 0){
      speedEl.textContent = `${active.length} queued`;
      speedEl.classList.remove('active');
    } else if(failed.length > 0){
      speedEl.textContent = `${failed.length} failed`;
      speedEl.classList.remove('active');
    } else {
      speedEl.textContent = '';
      speedEl.classList.remove('active');
    }
  }

  if(hdSpeed){
    if(totalSpeed > 0) hdSpeed.textContent = `(${fmtSpeed(totalSpeed)}${queueEtaStr ? ' · ' + queueEtaStr : ''})`;
    else if(uploading.length > 0) hdSpeed.textContent = `(${uploading.length} active${queueEtaStr ? ' · ' + queueEtaStr : ''})`;
    else if(failed.length > 0) hdSpeed.textContent = `(${failed.length} failed)`;
    else hdSpeed.textContent = '';
  }

  if(!list)return;
  if(!transfers.length){
    list.innerHTML=`<div class="tm-empty"><i class="fas fa-inbox"></i><span>No transfers</span></div>`;
    return;
  }

  let summaryChips = '';
  if (transfers.length > 0) {
    summaryChips = `<div class="tm-summary-chips">
      ${done.length ? `<span class="tm-chip done"><i class="fas fa-check"></i> ${done.length} Done</span>` : ''}
      ${failed.length ? `<span class="tm-chip failed"><i class="fas fa-circle-exclamation"></i> ${failed.length} Failed</span>` : ''}
      ${active.length ? `<span class="tm-chip active"><i class="fas fa-spinner fa-spin"></i> ${active.length} Active</span>` : ''}
      ${(queueEtaStr && active.length) ? `<span class="tm-chip eta" style="background:rgba(78,134,245,0.15);color:#4e86f5;font-weight:600"><i class="fas fa-clock"></i> ${queueEtaStr} (${fmt(remainingBytes)})</span>` : ''}
    </div>`;
  }

  let failedBanner = '';
  if (failed.length > 0) {
    failedBanner = `<div class="tm-failed-box">
      <div class="tm-failed-info">
        <i class="fas fa-circle-exclamation tm-failed-icon"></i>
        <div style="min-width:0;flex:1">
          <div class="tm-failed-title">${failed.length} upload${failed.length > 1 ? 's' : ''} failed</div>
          <div class="tm-failed-desc">Connection or rate limit hiccup · Click Retry below</div>
        </div>
      </div>
      <div class="tm-failed-actions">
        <button class="btn-primary xs" onclick="retryAllFailedUploads()" title="Retry all failed uploads"><i class="fas fa-rotate-right"></i> Retry All (${failed.length})</button>
        <button class="btn-ghost xs" onclick="tmClearFailed()" title="Dismiss failed items">Dismiss</button>
      </div>
    </div>`;
  }

  let resumeBanner = '';
  if (interrupted.length > 0) {
    resumeBanner = `<div class="tm-resume-box">
      <div class="tm-resume-info">
        <i class="fas fa-triangle-exclamation tm-resume-icon"></i>
        <div style="min-width:0;flex:1">
          <div class="tm-resume-title">${interrupted.length} file${interrupted.length > 1 ? 's' : ''} interrupted</div>
          <div class="tm-resume-desc">Upload stopped when browser was closed</div>
        </div>
      </div>
      <div class="tm-resume-actions">
        <button class="btn-primary xs" onclick="promptResumeUpload()" title="Resume remaining files with Smart Deduplication"><i class="fas fa-play"></i> Resume</button>
        <button class="btn-ghost xs" onclick="tmClearInterrupted()" title="Dismiss interrupted items">Dismiss</button>
      </div>
    </div>`;
  }

  // High-performance display limiting:
  // Render active items, all failed items (so user can retry), interrupted items, and recent queued/done items.
  const activeItems = transfers.filter(t => t.status === 'uploading');
  const failedItems = transfers.filter(t => t.status === 'failed');
  const interruptedItems = transfers.filter(t => t.status === 'interrupted');
  const queuedItems = transfers.filter(t => t.status === 'queued');
  const doneItems = transfers.filter(t => t.status === 'done');

  const displayList = [];
  displayList.push(...activeItems);
  displayList.push(...failedItems);
  displayList.push(...interruptedItems);
  displayList.push(...queuedItems.slice(0, 20));
  displayList.push(...doneItems.slice(0, 20));

  const hiddenCount = transfers.length - displayList.length;
  let hiddenNotice = '';
  if (hiddenCount > 0) {
    hiddenNotice = `<div style="text-align:center;padding:.65rem;font-size:.72rem;color:var(--text3);border-top:1px solid rgba(255,255,255,0.06);background:rgba(255,255,255,0.02)">
      <i class="fas fa-ellipsis"></i> +${hiddenCount} more items (${doneItems.length} completed) · Click Clear to dismiss finished
    </div>`;
  }

  list.innerHTML = summaryChips + failedBanner + resumeBanner + displayList.map(t=>{
    const isPaused = t.status === 'uploading' && (typeof _cancelSignal !== 'undefined' && _cancelSignal && _cancelSignal.paused);
    const isInterrupted = t.status === 'interrupted';
    const isQueued = t.status === 'queued';
    const isDone = t.status === 'done';
    const isFailed = t.status === 'failed';

    const col = isDone ? 'var(--success)' : (isFailed || isInterrupted) ? 'var(--danger)' : isPaused ? '#ff9f0a' : isQueued ? 'var(--text3)' : 'var(--primary)';
    const ico = isDone ? 'fa-check-circle' : isFailed ? 'fa-times-circle' : isInterrupted ? 'fa-triangle-exclamation' : isPaused ? 'fa-circle-pause' : isQueued ? 'fa-clock' : 'fa-spinner fa-spin';

    const remBytes = Math.max(0, (t.size || 0) - (t.uploaded || 0));
    const etaStr = (t.speed > 0 && remBytes > 0) ? ` · ${fmtEta(remBytes, t.speed)}` : '';
    const uMB=(t.uploaded/1048576||0).toFixed(1), tMB=(t.size/1048576||0).toFixed(1), spd=t.speed?` · ${fmtSpeed(t.speed)}`:'';
    const sub = isQueued ? `Queued · ${fmt(t.size||0)}` :
                isInterrupted ? `Interrupted (Browser closed)` :
                isFailed ? (`Failed${t.error ? ' · ' + esc(t.error) : ' · Click to retry'}`) :
                isDone ? `Done · ${fmt(t.size||0)}` :
                (isPaused ? `Paused · ${uMB}/${tMB} MB` : `${uMB}/${tMB} MB${spd}${etaStr}`);

    return `<div class="tm-item ${isFailed ? 'tm-item-failed' : ''}">
      <div class="tm-ico" style="color:${col}"><i class="fas ${ico}"></i></div>
      <div class="tm-info">
        <div class="tm-name" title="${esc(t.name)}">${esc(t.name)}</div>
        <div class="tm-sub" title="${isFailed && t.error ? esc(t.error) : ''}">${sub}</div>
        ${t.status==='uploading' ? `<div class="tm-bar"><div class="tm-fill" style="width:${t.pct||0}%"></div></div>` : ''}
      </div>
      ${t.status==='uploading' ? `
        <div style="display:flex;gap:4px">
          <button class="icon-btn xs" onclick="toggleUploadPause()" title="Pause / Resume"><i class="fas ${isPaused?'fa-play':'fa-pause'}"></i></button>
          <button class="icon-btn xs danger" onclick="_cancelSignal.cancelled=true;if(_cancelSignal.xhr)_cancelSignal.xhr.abort();if(_cancelSignal.resumeResolve)_cancelSignal.resumeResolve();S.cancelUpload=true;" title="Cancel"><i class="fas fa-times"></i></button>
        </div>
      ` : isFailed ? `
        <div style="display:flex;gap:5px;align-items:center">
          <button class="icon-btn xs tm-retry-btn" onclick="retrySingleUpload('${esc(t.id)}')" title="Retry upload"><i class="fas fa-rotate-right"></i></button>
          <button class="icon-btn xs danger" onclick="tmDismissSingle('${esc(t.id)}')" title="Dismiss item"><i class="fas fa-times"></i></button>
        </div>
      ` : ''}
    </div>`;
  }).join('') + hiddenNotice;
}

function renderStarredPage() {
  const pc = $('pageContent'); if(!pc) return;
  const allowed = getAllowedDriveIds();
  const starred = (S.db&&S.db.files||[]).filter(f => !f.trashed && !!f.starred && (allowed.length === 0 || allowed.includes(f.driveId)) && !isFileInLockedFolder(f));
  pc.innerHTML = `<div class="inner-page">
    <div class="page-hd"><h2><i class="fas fa-star" style="color:#ffcc00"></i> Starred Files</h2><p>Quick access to your favorite files</p></div>
    ${starred.length ? `<div class="file-grid md">${starred.map(f => fileCard(f)).join('')}</div>` : `<div class="empty-state"><div class="empty-icon"><i class="fas fa-star" style="color:#ffcc00"></i></div><h3>No starred files</h3><p>Click the star icon on any file to bookmark it here.</p></div>`}
  </div>`;
  if (starred.length) hydrateMultiFolderThumbs(pc, starred);
}

function renderTrashPage() {
  const pc = $('pageContent'); if(!pc) return;
  const allowed = getAllowedDriveIds();
  const allTrashed = (S.db&&S.db.files||[]).filter(f => !!f.trashed && (allowed.length === 0 || allowed.includes(f.driveId)));
  const isAdmin = (S.ses && S.ses.role === 'admin');
  const isUser = (S.ses && S.ses.role === 'user');
  const canControl = isAdmin || isUser;
  const flt = S.trashFilter || 'all';
  const trashed = flt === 'pending' ? allTrashed.filter(f => !!f.restoreRequested) : allTrashed;
  const pendingCount = allTrashed.filter(f => !!f.restoreRequested).length;
  const selCount = S.selectedTrash ? S.selectedTrash.size : 0;

  pc.innerHTML = `<div class="inner-page">
    <div class="page-hd" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem">
      <div>
        <h2><i class="fas fa-trash-can" style="color:var(--danger)"></i> Recycle Bin</h2>
        <p>${canControl ? 'Manage deleted files. Restore files, batch delete, or empty bin.' : 'Deleted files can be restored upon admin approval.'}</p>
      </div>
      <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap">
        ${canControl && allTrashed.length ? `
          <button class="btn-ghost sm danger" onclick="adminEmptyTrash()" title="Permanently delete all trash"><i class="fas fa-trash-can"></i> Empty Bin</button>
        ` : ''}
      </div>
    </div>

    <!-- Filter and Batch Action Bar -->
    <div class="trash-toolbar" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.7rem;margin-top:.7rem;padding:.7rem 1rem;background:var(--bg2);border:1px solid var(--border);border-radius:12px">
      <div class="filter-tabs" style="margin:0">
        <button class="ftab ${flt==='all'?'active':''}" onclick="setTrashFilter('all')">All (${allTrashed.length})</button>
        <button class="ftab ${flt==='pending'?'active':''}" onclick="setTrashFilter('pending')"><i class="fas fa-clock" style="color:#ffcc00"></i> Pending Request (${pendingCount})</button>
      </div>
      <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap">
        ${allTrashed.length ? `
          <button class="btn-ghost sm" onclick="selectAllTrash()"><i class="fas fa-check-double"></i> Select All</button>
          ${selCount > 0 ? `<button class="btn-ghost sm" onclick="clearTrashSelection()"><i class="fas fa-times"></i> Clear (${selCount})</button>` : ''}
        ` : ''}
        ${selCount > 0 ? (canControl ? `
          <button class="btn-primary sm" onclick="batchAdminApproveRestore()"><i class="fas fa-rotate-left"></i> Restore Selected (${selCount})</button>
          <button class="btn-danger sm" onclick="batchAdminPermanentDelete()"><i class="fas fa-trash"></i> Delete Selected (${selCount})</button>
        ` : `
          <button class="btn-primary sm" onclick="batchUserRequestRestore()"><i class="fas fa-rotate-left"></i> Request Restore (${selCount})</button>
        `) : ''}
      </div>
    </div>

    ${trashed.length ? `
      <div class="trash-list" style="display:flex;flex-direction:column;gap:.7rem;margin-top:1rem">
        ${trashed.map(f => {
          const cfg = ftCfg(f.name, f.mimeType);
          const isReq = !!f.restoreRequested;
          const isSelected = S.selectedTrash && S.selectedTrash.has(f.id);
          return `
            <div class="trash-item ${isSelected ? 'is-selected' : ''}" style="display:flex;align-items:center;gap:.9rem;padding:.85rem 1.1rem;background:${isSelected ? 'rgba(78,134,245,0.08)' : 'var(--bg2)'};border:1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'};border-radius:12px;transition:.15s">
              <input type="checkbox" class="row-select-check" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); toggleTrashSelect('${esc(f.id)}')">
              ${(cfg.cat==='image'||cfg.cat==='video') ? `<img src="${getFileThumbUrl(f.googleFileId, f.driveId)}" loading="lazy" decoding="async" style="width:40px;height:40px;object-fit:cover;border-radius:8px;flex-shrink:0;background:rgba(255,255,255,0.04)" onerror="this.outerHTML='<div style=\\'font-size:1.4rem;color:${cfg.col};width:40px;text-align:center\\'><i class=\\'fas ${cfg.icon}\\'></i></div>'">` : `<div style="font-size:1.5rem;color:${cfg.col};width:40px;text-align:center"><i class="fas ${cfg.icon}"></i></div>`}
              <div style="flex:1;min-width:0">
                <div style="font-weight:600;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</div>
                <div style="font-size:.76rem;color:var(--text3);margin-top:2px">
                  ${fmt(f.size||0)} · Deleted ${fmtDate(f.trashedAt)} by ${esc(f.trashedBy||'user')}
                  ${isReq ? `<span class="badge-pending" style="margin-left:8px;background:rgba(255,204,0,0.18);color:#ffcc00;padding:2px 8px;border-radius:6px;font-weight:600;font-size:.72rem"><i class="fas fa-clock"></i> Restore Requested</span>` : ''}
                </div>
              </div>
              <div style="display:flex;gap:.5rem">
                ${canControl ? `
                  <button class="btn-primary sm" onclick="adminApproveRestore('${esc(f.id)}')"><i class="fas fa-rotate-left"></i> Restore</button>
                  <button class="btn-ghost sm danger" onclick="adminPermanentDelete('${esc(f.id)}','${esc(f.name)}')"><i class="fas fa-trash"></i> Delete Permanently</button>
                ` : isReq ? `
                  <button class="btn-ghost sm" disabled style="opacity:.6"><i class="fas fa-hourglass-half"></i> Pending Admin</button>
                ` : `
                  <button class="btn-primary sm" onclick="requestRestoreFile('${esc(f.id)}')"><i class="fas fa-rotate-left"></i> Request Restore</button>
                `}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="empty-state" style="margin-top:2rem">
        <div class="empty-icon"><i class="fas fa-trash-can" style="color:var(--text3)"></i></div>
        <h3>Recycle Bin is empty</h3>
        <p>${flt==='pending' ? 'No pending restore requests.' : 'No deleted files.'}</p>
      </div>
    `}
  </div>`;
}

function setTrashFilter(flt){
  S.trashFilter = flt;
  renderTrashPage();
}

function toggleTrashSelect(id){
  if(!S.selectedTrash) S.selectedTrash = new Set();
  if(S.selectedTrash.has(id)) S.selectedTrash.delete(id);
  else S.selectedTrash.add(id);
  renderTrashPage();
}

function selectAllTrash(){
  if(!S.selectedTrash) S.selectedTrash = new Set();
  const allowed = getAllowedDriveIds();
  const allTrashed = (S.db&&S.db.files||[]).filter(f => !!f.trashed && (allowed.length === 0 || allowed.includes(f.driveId)));
  const flt = S.trashFilter || 'all';
  const trashed = flt === 'pending' ? allTrashed.filter(f => !!f.restoreRequested) : allTrashed;
  trashed.forEach(f => S.selectedTrash.add(f.id));
  renderTrashPage();
}

function clearTrashSelection(){
  if(S.selectedTrash) S.selectedTrash.clear();
  renderTrashPage();
}

async function batchAdminApproveRestore(){
  if(!S.selectedTrash || S.selectedTrash.size === 0) return;
  const count = S.selectedTrash.size;
  const ids = Array.from(S.selectedTrash);
  toast(`Restoring ${count} file(s)…`, 'info');
  const res = await apiBatchApproveRestore(ids);
  if(res && res.ok){
    toast(`Restored ${res.count || count} file(s)!`, 'success');
    S.selectedTrash.clear();
    S.db = await apiFetchDB();
    renderSidebarStorage();
    renderTrashPage();
  } else {
    toast(res ? (res.error || 'Failed to restore') : 'Network error', 'error');
  }
}

async function batchAdminPermanentDelete(){
  if(!S.selectedTrash || S.selectedTrash.size === 0) return;
  const count = S.selectedTrash.size;
  if(!confirm(`PERMANENTLY DELETE ${count} selected item(s) from Google Drive? This CANNOT be undone.`)) return;
  const ids = Array.from(S.selectedTrash);
  toast(`Permanently deleting ${count} file(s)…`, 'info');
  const res = await apiBatchPermanentDelete(ids);
  if(res && res.ok){
    toast(`Permanently deleted ${res.count || count} file(s)`, 'success');
    S.selectedTrash.clear();
    S.db = await apiFetchDB();
    renderSidebarStorage();
    renderTrashPage();
  } else {
    toast(res ? (res.error || 'Failed to permanently delete') : 'Network error', 'error');
  }
}

async function adminEmptyTrash(){
  const allowed = getAllowedDriveIds();
  const trashed = (S.db&&S.db.files||[]).filter(f => !!f.trashed && (allowed.length === 0 || allowed.includes(f.driveId)));
  if(!trashed.length){
    toast('Recycle Bin is already empty', 'info');
    return;
  }
  if(!confirm(`EMPTY RECYCLE BIN?\n\nThis will PERMANENTLY DELETE all ${trashed.length} item(s) from Google Drive forever. This action CANNOT be undone.`)) return;
  toast('Emptying Recycle Bin…', 'info');
  const res = await apiEmptyTrash();
  if(res && res.ok){
    toast(`Recycle Bin emptied (${res.count || trashed.length} items permanently deleted)`, 'success');
    if(S.selectedTrash) S.selectedTrash.clear();
    S.db = await apiFetchDB();
    renderSidebarStorage();
    renderTrashPage();
  } else {
    toast(res ? (res.error || 'Failed to empty recycle bin') : 'Network error', 'error');
  }
}

async function batchUserRequestRestore(){
  if(!S.selectedTrash || S.selectedTrash.size === 0) return;
  const count = S.selectedTrash.size;
  const ids = Array.from(S.selectedTrash);
  toast(`Requesting restore for ${count} file(s)…`, 'info');
  const res = await apiBatchRequestRestore(ids);
  if(res && res.ok){
    toast(`Requested restore for ${res.count || count} file(s)! Admin can now approve.`, 'success');
    S.selectedTrash.clear();
    S.db = await apiFetchDB();
    renderTrashPage();
  } else {
    toast(res ? (res.error || 'Failed to request restore') : 'Network error', 'error');
  }
}

async function toggleStar(fileId) {
  var f = (S.db&&S.db.files||[]).find(x => x.id === fileId);
  if (!f) return;

  // Instant optimistic update: instantly turns star golden yellow in UI
  f.starred = !f.starred;
  var btns = document.querySelectorAll('[data-star-id="' + fileId + '"]');
  btns.forEach(function(btn){
    btn.classList.toggle('starred', f.starred);
    var ico = btn.querySelector('i');
    if (ico) ico.style.color = f.starred ? '#ffcc00' : '';
  });
  toast(f.starred ? 'Starred!' : 'Removed from Starred', 'info');

  if (_curPage === 'starred') renderStarredPage();

  // Sync in background
  var r = await apiToggleStar(fileId);
  if (!r.ok && r.error) {
    // Revert if error
    f.starred = !f.starred;
    btns.forEach(function(btn){
      btn.classList.toggle('starred', f.starred);
      var ico = btn.querySelector('i');
      if (ico) ico.style.color = f.starred ? '#ffcc00' : '';
    });
    toast(r.error, 'error');
  }
}