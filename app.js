const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby_I_dlj3mECZAH6y0vKBwixkwO3W9vKk6ZZCqOi89Q0avR2IDjFGjNqsqTg0p-4L3WYA/exec';

if (typeof google === 'undefined' || !google.script || !google.script.run) {
  (function () {
    function callServer_(fnName, args, successHandler, failureHandler) {
      if (!SCRIPT_URL || SCRIPT_URL.indexOf('TEMPEL_') === 0) {
        const err = new Error('SCRIPT_URL belum diisi di JavaScript.html — tempel Web App URL Apps Script Anda dulu.');
        console.error(err.message);
        if (failureHandler) failureHandler(err);
        return;
      }
      fetch(SCRIPT_URL, {
        method: 'POST',
        // Sengaja pakai text/plain (BUKAN application/json) supaya browser
        // mengirim "simple request" tanpa preflight OPTIONS, karena Apps
        // Script Web App tidak mengimplementasikan doOptions().
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ fn: fnName, args: args })
      })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data && data.__error) {
            if (failureHandler) failureHandler(new Error(data.message || 'Terjadi kesalahan di server.'));
          } else if (successHandler) {
            successHandler(data);
          }
        })
        .catch(function (err) {
          if (failureHandler) failureHandler(err);
        });
    }

    function makeRunner_(successHandler, failureHandler) {
      return new Proxy({}, {
        get: function (_target, prop) {
          if (prop === 'withSuccessHandler') {
            return function (cb) { return makeRunner_(cb, failureHandler); };
          }
          if (prop === 'withFailureHandler') {
            return function (cb) { return makeRunner_(successHandler, cb); };
          }
          if (prop === 'withUserObject') {
            return function () { return makeRunner_(successHandler, failureHandler); };
          }
          return function () {
            const args = Array.prototype.slice.call(arguments);
            callServer_(prop, args, successHandler, failureHandler);
          };
        }
      });
    }

    window.google = window.google || {};
    window.google.script = window.google.script || {};
    window.google.script.run = makeRunner_(null, null);
    window.google.script.host = window.google.script.host || { close: function () {} };
  })();
}

let KATEGORI_LIST = [];
let KABKOTA_LIST = [];
let BULAN_LIST = [];
const PROVINSI_LABEL_DEFAULT = 'Provinsi NTT';
let PROVINSI_LABEL = PROVINSI_LABEL_DEFAULT;

const ICONS = {
  beranda: '⌂', agregat: '🗂', provinsi: '🏛', kabkota: '📍',
  siak: '📄', folder: '📁', file: '📃'
};

/* ---------------- INIT ---------------- */
window.addEventListener('DOMContentLoaded', function () {
  bindMenuToggle();
  bindSearchBar();
  loadAppLogo();
  initApp();
});

function initApp() {
  const cachedRef = sessionStorage.getItem('sikondata_ref_publik');
  if (cachedRef) {
    applyReferenceData(JSON.parse(cachedRef));
    buildMenu();
    navigate('beranda');
  } else {
    showFullLoader('Memuat referensi data...');
    google.script.run
      .withSuccessHandler(function (ref) {
        sessionStorage.setItem('sikondata_ref_publik', JSON.stringify(ref));
        applyReferenceData(ref);
        hideFullLoader();
        buildMenu();
        navigate('beranda');
      })
      .withFailureHandler(handleServerError)
      .getReferenceData();
  }
}

function applyReferenceData(ref) {
  KATEGORI_LIST = ref.kategori;
  KABKOTA_LIST = ref.kabkota;
  BULAN_LIST = ref.bulan;
  PROVINSI_LABEL = ref.provinsiLabel || PROVINSI_LABEL_DEFAULT;
}

function handleServerError(err) {
  hideFullLoader();
  showToast('Kesalahan server: ' + err.message, 'error');
}

function loadAppLogo() {
  const cached = sessionStorage.getItem('sikondata_logo_publik');
  if (cached) { applyLogo(JSON.parse(cached)); return; }
  google.script.run
    .withSuccessHandler(function (res) {
      if (res.success) {
        sessionStorage.setItem('sikondata_logo_publik', JSON.stringify(res));
        applyLogo(res);
      }
    })
    .withFailureHandler(function () { /* biarkan tampil "SK" bila gagal memuat logo */ })
    .getAppLogo();
}

function applyLogo(res) {
  const dataUrl = 'data:' + res.mimeType + ';base64,' + res.base64;
  const el = document.getElementById('sidebar-mark');
  if (el) el.innerHTML = '<img src="' + dataUrl + '" alt="Logo">';
}

function bindMenuToggle() {
  document.getElementById('menu-toggle').addEventListener('click', function () {
    document.getElementById('sidebar').classList.toggle('mobile-open');
  });
}

function bindSearchBar() {
  const input = document.getElementById('global-search');
  if (!input) return;
  let timer;
  input.addEventListener('input', function () {
    clearTimeout(timer);
    const q = input.value.trim();
    timer = setTimeout(function () {
      if (q.length >= 2) navigate('search', { query: q });
    }, 350);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { clearTimeout(timer); navigate('search', { query: input.value.trim() }); }
  });
}

/* ---------------- BUILD SIDEBAR MENU ---------------- */
function buildMenu() {
  const el = document.getElementById('menu-container');
  let html = '';

  html += menuLink('beranda', ICONS.beranda, 'Beranda', "navigate('beranda')");

  html += '<div class="menu-item">';
  html += '<a href="#" class="menu-link" onclick="toggleSubmenu(this);return false;">' +
          '<span class="ico">' + ICONS.agregat + '</span>Data Agregat Kependudukan' +
          '<span class="chev">▶</span></a>';
  html += '<div class="submenu">';
  html += menuLink('agregat-provinsi', ICONS.provinsi, PROVINSI_LABEL,
    "navigate('agregat', {wilayah:'" + esc(PROVINSI_LABEL) + "'})");

  html += '<div class="menu-item">';
  html += '<a href="#" class="menu-link" onclick="toggleSubmenu(this);return false;">' +
          '<span class="ico">' + ICONS.kabkota + '</span>Kab/Kota' +
          '<span class="chev">▶</span></a>';
  html += '<div class="submenu">';
  KABKOTA_LIST.forEach(function (kab, idx) {
    html += menuLink('agregat-kab-' + idx, '', (idx + 1) + '. ' + kab,
      "navigate('agregat', {wilayah:'" + esc(kab) + "'})");
  });
  html += '</div></div>';
  html += '</div></div>';

  html += menuLink('siak', ICONS.siak, 'Arsip Konsolidasi User SIAK', "navigate('siak')");

  el.innerHTML = html;
}

function menuLink(id, ico, label, onclick) {
  return '<div class="menu-item"><a href="#" class="menu-link" data-nav="' + id + '" ' +
    'onclick="' + onclick + ';setActive(this);return false;">' +
    (ico ? '<span class="ico">' + ico + '</span>' : '<span class="ico"></span>') +
    label + '</a></div>';
}

function toggleSubmenu(linkEl) {
  linkEl.classList.toggle('open');
  linkEl.nextElementSibling.classList.toggle('open');
}

function setActive(linkEl) {
  document.querySelectorAll('.menu-link').forEach(function (a) { a.classList.remove('active'); });
  linkEl.classList.add('active');
  let parent = linkEl.closest('.submenu');
  while (parent) {
    parent.classList.add('open');
    const parentLink = parent.previousElementSibling;
    if (parentLink) parentLink.classList.add('open');
    parent = parent.parentElement.closest('.submenu');
  }
  if (window.innerWidth <= 860) document.getElementById('sidebar').classList.remove('mobile-open');
}

function esc(s) { return String(s).replace(/'/g, "\\'"); }

/* ---------------- ROUTER ---------------- */
function navigate(page, params) {
  params = params || {};
  const bc = document.getElementById('breadcrumb');
  const title = document.getElementById('page-title');
  const search = document.getElementById('global-search');
  if (page !== 'search' && search) search.value = '';

  if (page === 'beranda') {
    title.textContent = 'Beranda'; bc.innerHTML = '<b>Beranda</b>';
    renderBeranda();
  } else if (page === 'agregat') {
    title.textContent = params.wilayah;
    bc.innerHTML = 'Data Agregat Kependudukan / <b>' + params.wilayah + '</b>';
    renderKategoriFolders(params.wilayah);
  } else if (page === 'kategori-files') {
    title.textContent = params.kategori;
    bc.innerHTML = 'Data Agregat Kependudukan / ' + params.wilayah + ' / <b>' + params.kategori + '</b>';
    renderFileList(params.wilayah, params.kategori);
  } else if (page === 'siak') {
    title.textContent = 'Arsip Konsolidasi User SIAK'; bc.innerHTML = '<b>Arsip Konsolidasi User SIAK</b>';
    renderSiakFiles();
  } else if (page === 'search') {
    title.textContent = 'Hasil Pencarian'; bc.innerHTML = 'Pencarian / <b>"' + params.query + '"</b>';
    renderSearchResults(params.query);
  }
}

/* ---------------- BERANDA ---------------- */
function renderBeranda() {
  const main = document.getElementById('main-content');
  main.innerHTML = loaderInline('Memuat statistik arsip...');

  google.script.run
    .withSuccessHandler(function (stats) {
      let html = '<div class="stat-grid">';
      html += statCard(stats.totalFile, 'Total Dokumen Agregat', '');
      html += statCard(stats.totalSiak, 'Dokumen Konsolidasi SIAK', 'accent');
      html += statCard(stats.totalWilayah, 'Wilayah Terpantau', 'accent2');
      html += statCard(Object.keys(stats.perKategori).length, 'Kategori Data', 'accent3');
      html += '</div>';

      html += '<div class="panel"><h3>Jumlah Dokumen per Kategori Data</h3><table class="dtable"><tbody>';
      const maxKat = Math.max.apply(null, Object.values(stats.perKategori).concat([1]));
      Object.keys(stats.perKategori).forEach(function (k) {
        const n = stats.perKategori[k];
        const pct = Math.round((n / maxKat) * 100);
        html += '<tr><td style="width:280px;">' + k + '</td>' +
          '<td><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div></td>' +
          '<td style="width:50px;text-align:right;font-weight:700;">' + n + '</td></tr>';
      });
      html += '</tbody></table></div>';

      html += '<div class="panel"><h3>Jumlah Dokumen per Wilayah</h3><table class="dtable"><thead><tr>' +
        '<th>Wilayah</th><th style="text-align:right;">Jumlah Dokumen</th></tr></thead><tbody>';
      stats.perWilayah.forEach(function (w) {
        html += '<tr><td>' + w.wilayah + '</td><td style="text-align:right;font-weight:700;">' + w.jumlah + '</td></tr>';
      });
      html += '</tbody></table></div>';
      main.innerHTML = html;
    })
    .withFailureHandler(function (err) { main.innerHTML = errorBox(err.message); })
    .getDashboardStats();
}

function statCard(num, lbl, accentClass) {
  return '<div class="stat-card ' + (accentClass || '') + '">' +
    '<div class="num">' + num + '</div><div class="lbl">' + lbl + '</div></div>';
}

/* ---------------- 10 FOLDER KATEGORI ---------------- */
function renderKategoriFolders(wilayah) {
  const main = document.getElementById('main-content');
  let html = '<div class="folder-grid">';
  KATEGORI_LIST.forEach(function (kat) {
    html += '<div class="folder-card" onclick="navigate(\'kategori-files\',' +
      '{wilayah:\'' + esc(wilayah) + '\',kategori:\'' + esc(kat) + '\'})">' +
      '<div class="folder-ico">' + ICONS.folder + '</div>' +
      '<div class="folder-name">' + kat + '</div>' +
      '<div class="folder-count">Folder dokumen</div></div>';
  });
  html += '</div>';
  main.innerHTML = html;
}

/* ---------------- DAFTAR FILE DALAM 1 KATEGORI ---------------- */
function renderFileList(wilayah, kategori) {
  const main = document.getElementById('main-content');
  main.innerHTML = loaderInline('Memuat daftar dokumen...');

  google.script.run
    .withSuccessHandler(function (files) {
      main.innerHTML = filesPanel(files, wilayah, kategori);
    })
    .withFailureHandler(function (err) { main.innerHTML = errorBox(err.message); })
    .getFolderContents(wilayah, kategori);
}

function renderSiakFiles() {
  const main = document.getElementById('main-content');
  main.innerHTML = loaderInline('Memuat arsip konsolidasi SIAK...');
  google.script.run
    .withSuccessHandler(function (files) { main.innerHTML = filesPanel(files, null, null, true); })
    .withFailureHandler(function (err) { main.innerHTML = errorBox(err.message); })
    .getKonsolidasiSiakFiles();
}

function filesPanel(files, wilayah, kategori, isSiak, isSearch) {
  let html = '<div class="panel">';
  html += '<h3>' + (isSearch ? 'Hasil Pencarian' : (isSiak ? 'Dokumen Konsolidasi User SIAK' : kategori + ' — ' + wilayah)) +
    ' <span style="font-weight:400;color:#5B6B77;font-size:12px;">(' + files.length + ' dokumen)</span></h3>';

  if (!files.length) {
    html += '<div class="empty-state"><div class="big">🗄</div>Belum ada dokumen ditemukan.</div>';
  } else {
    files.forEach(function (f) {
      const tag = f.tahun ? '<span class="tag-chip">' + (f.bulan ? f.bulan + ' ' : '') + f.tahun + '</span>' : '';
      const ctx = isSearch ? '<div class="file-meta">' + (f.jenis === 'siak' ? 'Konsolidasi SIAK' : (f.wilayah + ' / ' + f.kategori)) + '</div>' : '';
      html += '<div class="file-row">' +
        '<span class="file-ico">' + ICONS.file + '</span>' +
        '<div><div class="file-name">' + f.name + ' ' + tag + '</div>' +
        ctx +
        '<div class="file-meta">' + formatSize(f.size) + ' &middot; ' + formatDate(f.ts || f.updated) + '</div></div>' +
        '<div class="file-actions">' +
        '<button class="btn-sm" onclick="previewFile(\'' + f.id + '\',\'' + esc(f.mime || '') + '\',\'' + esc(f.name) + '\')">Lihat</button>' +
        '<button class="btn-sm" onclick="downloadFile(\'' + f.id + '\',\'' + esc(f.name) + '\')">Unduh</button>' +
        '</div></div>';
    });
  }
  html += '</div>';
  return html;
}

/* ---------------- PENCARIAN ---------------- */
function renderSearchResults(query) {
  const main = document.getElementById('main-content');
  main.innerHTML = loaderInline('Mencari dokumen...');
  document.querySelectorAll('.menu-link').forEach(function (a) { a.classList.remove('active'); });

  google.script.run
    .withSuccessHandler(function (files) { main.innerHTML = filesPanel(files, null, null, false, true); })
    .withFailureHandler(function (err) { main.innerHTML = errorBox(err.message); })
    .searchFiles(query, {});
}

/* ---------------- LIHAT & UNDUH DOKUMEN ---------------- */
let currentPreviewFileId = null;
let currentPreviewName = null;
let currentSheetsData = null;

function isExcelMime(mime, name) {
  mime = mime || '';
  name = (name || '').toLowerCase();
  if (mime.indexOf('spreadsheetml') !== -1) return true;           // .xlsx
  if (mime === 'application/vnd.ms-excel') return true;             // .xls
  if (mime === 'application/vnd.google-apps.spreadsheet') return true;
  return /\.(xlsx|xls)$/.test(name);
}

function previewFile(fileId, mime, name) {
  currentPreviewFileId = fileId;
  currentPreviewName = name;
  openModal(name || 'Pratinjau Dokumen', true);

  if (isExcelMime(mime, name)) {
    google.script.run
      .withSuccessHandler(function (res) {
        if (!res.success) {
          closeModal();
          showToast(res.message, 'error');
          if (res.tooLarge && res.url) window.open(res.url, '_blank');
          return;
        }
        renderSpreadsheetPreview(res);
      })
      .withFailureHandler(function (err) { closeModal(); showToast('Gagal memuat pratinjau: ' + err.message, 'error'); })
      .getSpreadsheetPreview(fileId);
    return;
  }

  google.script.run
    .withSuccessHandler(function (res) {
      if (!res.success) {
        closeModal();
        showToast(res.message, 'error');
        if (res.tooLarge && res.url) window.open(res.url, '_blank');
        return;
      }
      renderPreview(res);
    })
    .withFailureHandler(function (err) { closeModal(); showToast('Gagal memuat pratinjau: ' + err.message, 'error'); })
    .getFileBlob(fileId);
}

function renderPreview(res) {
  const mime = res.mimeType || '';
  const dataUrl = 'data:' + mime + ';base64,' + res.base64;
  let body;

  if (mime.indexOf('image/') === 0) {
    body = '<img src="' + dataUrl + '" style="max-width:100%;max-height:68vh;display:block;margin:0 auto;border-radius:6px;">';
  } else if (mime === 'application/pdf') {
    body = '<iframe src="' + dataUrl + '" style="width:100%;height:68vh;border:none;border-radius:6px;background:#fff;"></iframe>';
  } else if (mime.indexOf('text/') === 0 || mime === 'application/json') {
    body = '<div class="preview-text">' + escapeHtml(decodeUtf8Base64(res.base64)).slice(0, 20000) + '</div>';
  } else {
    body = '<div class="empty-state"><div class="big">📄</div>Pratinjau langsung tidak didukung untuk tipe file ini.<br>Silakan unduh dokumen untuk membukanya.</div>';
  }

  document.getElementById('modal-title').textContent = res.name;
  document.getElementById('modal-body').innerHTML = body;
  setModalFooter();
}

function renderSpreadsheetPreview(res) {
  currentSheetsData = res.sheets;
  document.getElementById('modal-title').textContent = res.name;
  renderSheetTable(0);
  setModalFooter();
}

function renderSheetTable(idx) {
  const sheets = currentSheetsData;
  if (!sheets || !sheets.length) {
    document.getElementById('modal-body').innerHTML = '<div class="empty-state">Sheet kosong.</div>';
    return;
  }
  let tabsHtml = '';
  if (sheets.length > 1) {
    tabsHtml = '<div class="sheet-tabs">' + sheets.map(function (s, i) {
      return '<button class="sheet-tab' + (i === idx ? ' active' : '') + '" onclick="renderSheetTable(' + i + ')">' + escapeHtml(s.name) + '</button>';
    }).join('') + '</div>';
  }
  const rows = sheets[idx].rows;
  let tableHtml;
  if (!rows.length) {
    tableHtml = '<div class="empty-state">Sheet ini kosong.</div>';
  } else {
    tableHtml = '<div class="sheet-table-wrap"><table class="sheet-table"><tbody>';
    rows.forEach(function (row, r) {
      tableHtml += '<tr>' + row.map(function (cell) {
        const tag = r === 0 ? 'th' : 'td';
        return '<' + tag + '>' + escapeHtml(cell) + '</' + tag + '>';
      }).join('') + '</tr>';
    });
    tableHtml += '</tbody></table></div>';
  }
  document.getElementById('modal-body').innerHTML = tabsHtml + tableHtml;
}

function setModalFooter() {
  document.getElementById('modal-foot').innerHTML =
    '<button class="btn-sm" onclick="closeModal()">Tutup</button>' +
    '<button class="btn-sm" style="background:linear-gradient(135deg,var(--blue-600),var(--blue-800));color:#fff;border-color:transparent;" onclick="downloadCurrentPreview()">Unduh Dokumen</button>';
}

function downloadCurrentPreview() {
  if (!currentPreviewFileId) return;
  downloadFile(currentPreviewFileId, currentPreviewName);
}

function downloadFile(fileId, fallbackName) {
  showToast('Menyiapkan unduhan...', '');
  google.script.run
    .withSuccessHandler(function (res) {
      if (!res.success) {
        if (res.tooLarge && res.url) { window.open(res.url, '_blank'); }
        showToast(res.message, 'error');
        return;
      }
      triggerBrowserDownload(res.base64, res.mimeType, res.name || fallbackName);
      showToast('Unduhan dimulai.', 'success');
    })
    .withFailureHandler(function (err) { showToast('Gagal mengunduh: ' + err.message, 'error'); })
    .getFileBlob(fileId);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function decodeUtf8Base64(base64) {
  return new TextDecoder('utf-8').decode(base64ToBytes(base64));
}
function triggerBrowserDownload(base64, mime, filename) {
  const bytes = base64ToBytes(base64);
  const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename || 'dokumen';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------------- MODAL ---------------- */
function openModal(title, loading) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = loading ? loaderInline('Memuat dokumen...') : '';
  document.getElementById('modal-foot').innerHTML = '';
  document.getElementById('preview-modal').style.display = 'flex';
}
function closeModal() {
  document.getElementById('preview-modal').style.display = 'none';
  currentPreviewFileId = null;
  currentPreviewName = null;
  currentSheetsData = null;
}

/* ---------------- UTIL UI ---------------- */
function loaderInline(msg) {
  return '<div class="empty-state"><div class="spinner" style="width:22px;height:22px;border-color:#BFD6FF;border-top-color:#1D4ED8;"></div><br>' + msg + '</div>';
}
function errorBox(msg) {
  return '<div class="panel"><div style="background:#FDECEC;border:1px solid #F5C2C2;color:#B91C1C;font-size:12.5px;padding:9px 12px;border-radius:12px;">Gagal memuat data: ' + msg + '</div></div>';
}
function formatSize(bytes) {
  if (!bytes) return '0 KB';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(0) + ' KB';
  return (kb / 1024).toFixed(1) + ' MB';
}
function formatDate(d) {
  const dt = new Date(d);
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}
function showToast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (type ? ' ' + type : '');
  t.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(function () { t.style.display = 'none'; }, 3500);
}
function showFullLoader(msg) {
  let el = document.getElementById('full-loader');
  if (!el) { el = document.createElement('div'); el.id = 'full-loader'; el.className = 'loader-full'; document.body.appendChild(el); }
  el.innerHTML = '<div class="spin-big"></div>' + msg;
  el.style.display = 'flex';
}
function hideFullLoader() {
  const el = document.getElementById('full-loader');
  if (el) el.style.display = 'none';
}