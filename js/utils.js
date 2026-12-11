function $(id) { return document.getElementById(id); }
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fmt(bytes) {
  bytes = Number(bytes) || 0;
  if (bytes >= 1099511627776) return (bytes/1099511627776).toFixed(1)+' TB';
  if (bytes >= 1073741824)    return (bytes/1073741824).toFixed(1)+' GB';
  if (bytes >= 1048576)       return (bytes/1048576).toFixed(1)+' MB';
  if (bytes >= 1024)          return (bytes/1024).toFixed(1)+' KB';
  return bytes+' B';
}
function fmtSpeed(bps) {
  return fmt(bps)+'/s';
}
function fmtEta(remainingBytes, speedBps) {
  if (!speedBps || speedBps <= 0 || !remainingBytes || remainingBytes <= 0) return '';
  var sec = Math.round(remainingBytes / speedBps);
  if (sec <= 0) return '0s left';
  if (sec < 60) return sec + 's left';
  var min = Math.floor(sec / 60);
  sec = sec % 60;
  if (min < 60) return min + 'm ' + (sec > 0 ? sec + 's ' : '') + 'left';
  var hrs = Math.floor(min / 60);
  min = min % 60;
  return hrs + 'h ' + (min > 0 ? min + 'm ' : '') + 'left';
}
// fmtEtaSec: format raw seconds directly (for wall-clock batch ETA)
function fmtEtaSec(sec) {
  if (!sec || sec <= 0) return '';
  sec = Math.round(sec);
  if (sec < 60) return sec + 's left';
  var min = Math.floor(sec / 60);
  var s = sec % 60;
  if (min < 60) return min + 'm ' + (s > 0 ? s + 's ' : '') + 'left';
  var hrs = Math.floor(min / 60);
  min = min % 60;
  return hrs + 'h ' + (min > 0 ? min + 'm ' : '') + 'left';
}

function fmtDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString(); } catch(e) { return iso; }
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function toast(msg, type) {
  type = type || 'info';
  var wrap = $('toastWrap'); if (!wrap) return;
  var el = document.createElement('div');
  el.className = 'toast toast-' + type;
  var icons = { success:'check-circle', error:'times-circle', warning:'exclamation-triangle', info:'info-circle' };
  el.innerHTML = '<i class="fas fa-' + (icons[type]||'info-circle') + '"></i> ' + esc(msg);
  wrap.appendChild(el);
  requestAnimationFrame(function() { el.classList.add('in'); });
  setTimeout(function() { el.classList.remove('in'); setTimeout(function() { el.remove(); }, 350); }, 3500);
}
function ftCfg(name, mime) {
  var ext = (name||'').split('.').pop().toLowerCase();
  var m = (mime || '').toLowerCase();
  if (m.startsWith('image/') || ['jpg','jpeg','jpe','jfif','png','gif','webp','svg','bmp','ico','heic','heif','avif','tiff','tif','raw','dng','cr2','nef','arw','orf','sr2'].includes(ext) || m.includes('heic') || m.includes('heif')) return { icon:'fa-file-image', col:'#30d158', cat:'image' };
  if (m.startsWith('video/') || ['mp4','mkv','avi','mov','webm','flv','wmv','m4v','3gp','3g2','mpeg','mpg','ts','mts','m2ts','vob','ogv','rmvb','divx','asf','f4v'].includes(ext)) return { icon:'fa-file-video', col:'#ff9f0a', cat:'video' };
  if (m.startsWith('audio/') || ['mp3','flac','wav','aac','ogg','m4a'].includes(ext)) return { icon:'fa-file-audio', col:'#bf5af2', cat:'audio' };
  if (['pdf'].includes(ext)) return { icon:'fa-file-pdf', col:'#ff453a', cat:'doc' };
  if (['doc','docx'].includes(ext)) return { icon:'fa-file-word', col:'#4e86f5', cat:'doc' };
  if (['xls','xlsx','csv'].includes(ext)) return { icon:'fa-file-excel', col:'#30d158', cat:'doc' };
  if (['ppt','pptx'].includes(ext)) return { icon:'fa-file-powerpoint', col:'#ff6b35', cat:'doc' };
  if (['txt','md','log','json','xml','yaml','yml','ini','cfg'].includes(ext)) return { icon:'fa-file-lines', col:'#8f91a8', cat:'doc' };
  if (['zip','rar','7z','tar','gz','bz2'].includes(ext)) return { icon:'fa-file-zipper', col:'#ff9f0a', cat:'archive' };
  if (['js','ts','py','java','c','cpp','cs','go','rs','php','rb','html','css'].includes(ext)) return { icon:'fa-file-code', col:'#64d2ff', cat:'doc' };
  return { icon:'fa-file', col:'#8f91a8', cat:'other' };
}

function isFolderDescendant(childId, ancestorId) {
  if (!childId || !ancestorId) return false;
  if (childId === ancestorId) return true;
  var db = (typeof S !== 'undefined' && S.db) ? S.db : {};
  var folders = db.folders || [];
  var curr = folders.find(function(f){ return f.id === childId; });
  var visited = new Set();
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.parentId === ancestorId) return true;
    curr = curr.parentId ? folders.find(function(f){ return f.id === curr.parentId; }) : null;
  }
  return false;
}

function getFirstLockedFolder(folderId) {
  if (!folderId) return null;
  var db = (typeof S !== 'undefined' && S.db) ? S.db : {};
  var folders = db.folders || [];
  var curr = folders.find(function(f){ return f.id === folderId; });
  var visited = new Set();
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.isLocked && typeof isFolderCurrentlyUnlocked === 'function' && !isFolderCurrentlyUnlocked(curr.id)) {
      return curr;
    }
    curr = curr.parentId ? folders.find(function(f){ return f.id === curr.parentId; }) : null;
  }
  return null;
}

function toggleTheme() {
  var cur = document.documentElement.getAttribute('data-theme') || 'dark';
  var next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('td_theme', next); } catch(e){}
  updateThemeIcon();
}

function updateThemeIcon() {
  var cur = document.documentElement.getAttribute('data-theme') || 'dark';
  var icon = $('themeIcon');
  if (icon) {
    icon.className = cur === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    icon.style.color = cur === 'dark' ? '#ffd700' : '#2563eb';
  }
}

// Zero-dependency Standard Store ZIP Builder (CRC32 + Central Directory) for multi-select ZIP download
function buildZipBlob(entries) {
  var crcTable = buildZipBlob._crc || (buildZipBlob._crc = (function() {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })());
  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  var enc = new TextEncoder();
  var parts = [];
  var central = [];
  var offset = 0;

  entries.forEach(function(item) {
    var nameBytes = enc.encode(item.name || 'file');
    var data = item.data instanceof Uint8Array ? item.data : new Uint8Array(item.data || 0);
    var crc = crc32(data);
    var lh = new ArrayBuffer(30 + nameBytes.length);
    var dv = new DataView(lh);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    dv.setUint16(8, 0, true);      // STORE method
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0x5421, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    new Uint8Array(lh, 30).set(nameBytes);
    parts.push(new Uint8Array(lh), data);

    var cd = new ArrayBuffer(46 + nameBytes.length);
    var cv = new DataView(cd);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(cd, 46).set(nameBytes);
    central.push(new Uint8Array(cd));

    offset += 30 + nameBytes.length + data.length;
  });

  var cdSize = central.reduce(function(a, c) { return a + c.length; }, 0);
  var eocd = new ArrayBuffer(22);
  var ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob(parts.concat(central, [new Uint8Array(eocd)]), { type: 'application/zip' });
}

function initTheme() {
  var t = localStorage.getItem('td_theme') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', t);
  updateThemeIcon();
}