/* Jessie Page Builder — logika aplikasi */
(function () {
  'use strict';

  const R = window.JessieRender;
  const Z = window.JessieZip;
  const REF_W = R.REF_W;
  const REF_H = R.REF_H;
  const MIN_ZOOM = R.MIN_ZOOM;
  const MAX_ZOOM = R.MAX_ZOOM;
  const FONT_NAMES = R.FONTS.map((f) => f.name);

  const DB_NAME = 'jessie-page-builder';
  const DB_VERSION = 1;
  const SETTINGS_KEY = 'jessie.settings.v1';
  const PHOTO_FRAME_KEY = 'jessie.photoFrameCalibration.v1';
  const DEFAULT_PHOTO_FRAME = Object.freeze({ x: 282.12, y: 525.95, w: 1935.75, h: 1003.07 });
  const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const TEXT_COLORS = ['#EEE4CD', '#FFFFFF', '#C9A227', '#101010'];
  const BOTTOM_NARRATION_FONTS = ['EB Garamond', 'Playfair Display', 'Lora', 'Crimson Pro', 'Cormorant Garamond'];
  const BUILTIN_NO_PHOTO_ID = 'builtin-no-photo';
  const BUILTIN_NO_PHOTO_NAME = 'Tanpa Foto';
  const BUILTIN_NO_PHOTO_URL = 'assets/template-tanpa-foto.jpg';
  const EXPORT_FORMATS = Object.freeze({
    png: { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined },
    jpg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 },
    webp: { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.92 }
  });

  const DEFAULT_SETTINGS = Object.freeze({
    font: 'EB Garamond',
    narrationSize: 42,
    dialogSize: 36,
    lineHeight: 1.5,
    pageNumberSize: 34,
    textColor: '#EEE4CD',
    align: 'left',
    separator: true,
    headerLabelSize: 38,
    headerTitleSize: 84,
    headerLabelColor: '#C9A227',
    headerTitleColor: '#EEE4CD',
    exportFormat: 'png',
    exportFileName: 'Jessie_Halaman',
    exportResolution: '2500x3125',
    pageMode: 'standard',
    fullPhotoFill: 'fill',
    fullPhotoBg: 'black',
    bottomNarrationEnabled: false,
    bottomNarrationFont: 'EB Garamond',
    bottomNarrationSize: 32,
    bottomNarrationColor: 'black',
    bottomNarrationAlign: 'right',
    bottomNarrationItalic: false,
    bottomNarrationPosition: 'right'
  });

  const els = {};
  const state = {
    settings: { ...DEFAULT_SETTINGS },
    header: { show: true, label: '', title: '' },
    narration: '',
    bottomNarrationText: '',
    pageMode: 'standard',
    dialogs: [],
    pageNumber: '001',
    photo: null,
    photoView: { zoom: 1, offX: 0, offY: 0 },
    photoFrame: { ...DEFAULT_PHOTO_FRAME },
    template: null,
    templates: new Map(),
    pages: [],
    overflow: false,
    initialized: false,
    adding: false,
    exportingCurrent: false,
    exportingAll: false,
    editingTemplate: false,
    editingPhoto: false,
    previousTemplateId: null,
    previousSettings: null
  };

  let db = null;
  let storageError = false;
  const loadedFonts = new Set();
  const fontPromises = new Map();
  let redrawQueued = false;

  let draftDirty = false;
  let draftWriting = false;
  let draftPromise = null;
  let draftTimer = null;
  let draftFailureShown = false;
  let queueRenderToken = 0;
  let globalRefreshTimer = null;
  let globalRefreshLabels = false;
  let installPromptEvent = null;

  const pointers = new Map();
  let gesture = null;

  const ELEMENT_IDS = [
    'previewCol', 'previewCanvas', 'canvasWrap', 'photoHit', 'photoGuide', 'photoGuideBtn',
    'previewEmpty', 'emptyUploadBtn', 'overflowAlert', 'previewHint', 'previewMeta',
    'exportCurrentBtn', 'queueChip', 'queueChipCount', 'saveState', 'saveStateText', 'installBtn',
    'editorCol', 'templateArea', 'templateInput', 'templateDropzone', 'templateLoaded',
    'templateName', 'templateMeta', 'replaceTemplateBtn', 'headerLabelInput', 'headerTitleInput',
    'showHeaderToggle', 'headerLabelColor', 'headerTitleColor', 'headerLabelColorHex',
    'headerTitleColorHex',     'headerLabelSizeInput', 'headerTitleSizeInput', 'photoInput', 'photoDropzone', 'photoLoaded',
    'photoThumb', 'photoName', 'photoMeta', 'replacePhotoBtn', 'removePhotoBtn', 'zoomOutBtn',
    'zoomSlider', 'zoomValue', 'zoomInBtn', 'resetPhotoBtn', 'narrationInput', 'dialogList',
    'addDialogBtn', 'pageNumberInput', 'pageNumberMinusBtn', 'pageNumberPlusBtn', 'pageNumberWarning',
    'calibrationToggleBtn', 'calibrationPanel', 'resetCalibrationBtn',
    'calX', 'calXVal', 'calY', 'calYVal', 'calW', 'calWVal', 'calH', 'calHVal', 'fontSelect', 'fontSample', 'narrationSizeInput',
    'dialogSizeInput', 'lineHeightSelect', 'pageNumberSizeInput', 'separatorToggle', 'addBar',
    'addReadyText', 'addHelpText', 'addToQueueBtn', 'queueEmpty', 'queueList', 'queueFooter',
    'queueSummary', 'exportAllBtn', 'clearQueueBtn', 'confirmDialog', 'confirmTitle',
    'confirmMessage', 'confirmOkBtn', 'toastRegion', 'exportFormat', 'exportFileName',
    'exportResolution', 'restoreTemplateBtn', 'restoreTemplateHint',
    'fullPhotoPanel', 'fullPhotoBgGroup', 'resetZoomBtn', 'bottomNarrationToggle',
    'bottomNarrationInput', 'bottomNarrationWarning', 'bottomNarrationInfo', 'bottomNarrationFont',
    'bottomNarrationSize', 'bottomNarrationSizeVal', 'bottomNarrationItalic',
    'builtinNoPhotoBtn', 'builtinNoPhotoState', 'noPhotoHint', 'pageModeCard', 'photoSubhead',
    'calibrationArea', 'previewOpenBtn', 'previewDialog', 'previewCloseBtn', 'previewModalCanvas',
    'previewModalMeta', 'previewModalNote'
  ];

  function cacheElements() {
    ELEMENT_IDS.forEach((id) => {
      els[id] = document.getElementById(id);
      if (!els[id]) console.warn('Elemen tidak ditemukan:', id);
    });
  }

  // ---------- Util ----------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? clamp(n, min, max) : fallback;
  }

  function normalizeHex(value, fallback) {
    const s = String(value || '').trim().toUpperCase();
    return /^#[0-9A-F]{6}$/.test(s) ? s : fallback;
  }

  function cleanSingleLine(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function emptyDialog() {
    return { name: '', text: '' };
  }

  function exportFormatMeta(format) {
    return EXPORT_FORMATS[format] || EXPORT_FORMATS.png;
  }

  function exportResolutionSize() {
    const value = state.settings.exportResolution || DEFAULT_SETTINGS.exportResolution;
    const parts = String(value).toLowerCase().split('x');
    const width = Number(parts[0]);
    const height = Number(parts[1]);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
    return { width: Math.round(width), height: Math.round(height) };
  }

  function sanitizeExportFileName(value) {
    const cleaned = String(value == null ? '' : value)
      .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[. ]+$/g, '')
      .slice(0, 64)
      .trim();
    return cleaned || DEFAULT_SETTINGS.exportFileName;
  }

  function updateExportCurrentLabel() {
    if (!els.exportCurrentBtn) return;
    setButtonLabel(els.exportCurrentBtn, 'download', 'Unduh ' + exportFormatMeta(state.settings.exportFormat).label);
  }

  function normalizePageNumber(value, fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, 1, 999);
  }

  function padNumber(value) {
    return String(value).padStart(3, '0');
  }

  function normalizePageNumberText(value, fallback) {
    const raw = String(value == null ? '' : value).trim();
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      if (fallback === '' || fallback == null) return '';
      return padNumber(normalizePageNumber(fallback, 1));
    }
    return padNumber(normalizePageNumber(digits, 1));
  }

  function sanitizePhotoFrame(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const round = (v) => Math.round(v * 100) / 100;
    return {
      x: round(clampNumber(r.x, 0, REF_W, DEFAULT_PHOTO_FRAME.x)),
      y: round(clampNumber(r.y, 0, REF_H, DEFAULT_PHOTO_FRAME.y)),
      w: round(clampNumber(r.w, 20, REF_W, DEFAULT_PHOTO_FRAME.w)),
      h: round(clampNumber(r.h, 20, REF_H, DEFAULT_PHOTO_FRAME.h))
    };
  }

  function loadPhotoFrame() {
    try {
      const raw = localStorage.getItem(PHOTO_FRAME_KEY);
      if (!raw) return { ...DEFAULT_PHOTO_FRAME };
      return sanitizePhotoFrame(JSON.parse(raw));
    } catch (error) {
      return { ...DEFAULT_PHOTO_FRAME };
    }
  }

  function savePhotoFrame() {
    try {
      localStorage.setItem(PHOTO_FRAME_KEY, JSON.stringify(state.photoFrame));
    } catch (error) {
      console.warn('Kalibrasi area foto gagal disimpan', error);
    }
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return Math.round(bytes / 1024) + ' KB';
    return (bytes / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }

  function formatLineHeight(value) {
    return Number(value).toFixed(2).replace('.', ',') + '×';
  }

  function sanitizeSettings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const textColor = String(r.textColor || '').trim().toUpperCase();
    const allowedLineHeights = [1, 1.25, 1.5, 1.75, 2];
    const nearestLineHeight = allowedLineHeights.reduce((best, value) => {
      const current = Math.abs(value - clampNumber(r.lineHeight, 1, 2, DEFAULT_SETTINGS.lineHeight));
      return current < best.diff ? { value, diff: current } : best;
    }, { value: DEFAULT_SETTINGS.lineHeight, diff: Infinity }).value;
    return {
      font: FONT_NAMES.includes(r.font) ? r.font : DEFAULT_SETTINGS.font,
      narrationSize: Math.round(clampNumber(r.narrationSize, 20, 50, DEFAULT_SETTINGS.narrationSize)),
      dialogSize: Math.round(clampNumber(r.dialogSize, 20, 50, DEFAULT_SETTINGS.dialogSize)),
      lineHeight: nearestLineHeight,
      pageNumberSize: Math.round(clampNumber(r.pageNumberSize, 20, 50, DEFAULT_SETTINGS.pageNumberSize)),
      textColor: TEXT_COLORS.includes(textColor) ? textColor : DEFAULT_SETTINGS.textColor,
      align: r.align === 'justify' ? 'justify' : 'left',
      separator: r.separator !== false,
      headerLabelSize: Math.round(clampNumber(r.headerLabelSize, 1, 50, DEFAULT_SETTINGS.headerLabelSize)),
      headerTitleSize: Math.round(clampNumber(r.headerTitleSize, 50, 100, DEFAULT_SETTINGS.headerTitleSize)),
      headerLabelColor: normalizeHex(r.headerLabelColor, DEFAULT_SETTINGS.headerLabelColor),
      headerTitleColor: normalizeHex(r.headerTitleColor, DEFAULT_SETTINGS.headerTitleColor),
      exportFormat: EXPORT_FORMATS[r.exportFormat] ? r.exportFormat : DEFAULT_SETTINGS.exportFormat,
      exportFileName: sanitizeExportFileName(r.exportFileName),
      exportResolution: ['2500x3125', '2400x3000', '2000x2500'].includes(r.exportResolution)
        ? r.exportResolution : DEFAULT_SETTINGS.exportResolution,
      pageMode: r.pageMode === 'full' ? 'full' : 'standard',
      fullPhotoFill: r.fullPhotoFill === 'fit' ? 'fit' : 'fill',
      fullPhotoBg: r.fullPhotoBg === 'white' ? 'white' : 'black',
      bottomNarrationEnabled: r.bottomNarrationEnabled === true,
      bottomNarrationFont: BOTTOM_NARRATION_FONTS.includes(r.bottomNarrationFont) ? r.bottomNarrationFont : DEFAULT_SETTINGS.bottomNarrationFont,
      bottomNarrationSize: Math.round(clampNumber(r.bottomNarrationSize, 32, 72, DEFAULT_SETTINGS.bottomNarrationSize)),
      bottomNarrationColor: r.bottomNarrationColor === 'burgundy' ? 'burgundy' : 'black',
      bottomNarrationAlign: r.bottomNarrationAlign === 'justify' ? 'justify' : 'right',
      bottomNarrationItalic: r.bottomNarrationItalic === true,
      bottomNarrationPosition: ['left', 'center', 'right'].includes(r.bottomNarrationPosition) ? r.bottomNarrationPosition : 'right'
    };
  }

  function sanitizePhotoView(view) {
    const v = view && typeof view === 'object' ? view : {};
    return {
      zoom: clampNumber(v.zoom, MIN_ZOOM, MAX_ZOOM, 1),
      offX: clampNumber(v.offX, -1, 1, 0),
      offY: clampNumber(v.offY, -1, 1, 0)
    };
  }

  function pickSettings(s) {
    return {
      font: s.font,
      narrationSize: s.narrationSize,
      dialogSize: s.dialogSize,
      lineHeight: s.lineHeight,
      pageNumberSize: s.pageNumberSize,
      textColor: s.textColor,
      align: s.align,
      separator: s.separator,
      headerLabelSize: s.headerLabelSize,
      headerTitleSize: s.headerTitleSize,
      headerLabelColor: s.headerLabelColor,
      headerTitleColor: s.headerTitleColor
    };
  }

  // ---------- Narasi bawah ----------
  function sanitizeBottomNarration(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: r.enabled === true,
      text: typeof r.text === 'string' ? r.text : '',
      position: ['left', 'center', 'right'].includes(r.position) ? r.position : 'right',
      font: BOTTOM_NARRATION_FONTS.includes(r.font) ? r.font : 'EB Garamond',
      size: Math.round(clampNumber(r.size, 32, 72, 32)),
      color: r.color === 'burgundy' ? 'burgundy' : 'black',
      align: r.align === 'justify' ? 'justify' : 'right',
      italic: r.italic === true
    };
  }

  function currentBottomNarration() {
    const s = state.settings;
    return sanitizeBottomNarration({
      enabled: s.bottomNarrationEnabled === true,
      text: state.bottomNarrationText || '',
      position: s.bottomNarrationPosition,
      font: s.bottomNarrationFont,
      size: s.bottomNarrationSize,
      color: s.bottomNarrationColor,
      align: s.bottomNarrationAlign,
      italic: s.bottomNarrationItalic === true
    });
  }

  function iconMarkup(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function setButtonLabel(btn, iconName, label) {
    btn.replaceChildren();
    if (iconName) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'icon');
      svg.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#i-' + iconName);
      svg.append(use);
      btn.append(svg);
    }
    const span = document.createElement('span');
    span.textContent = label;
    btn.append(span);
  }

  // ---------- Toast & konfirmasi ----------
  function showToast(message, type) {
    if (!els.toastRegion) return;
    const kind = type === 'error' ? 'error' : 'success';
    const toast = document.createElement('div');
    toast.className = 'toast' + (kind === 'error' ? ' toast--error' : '');
    if (kind === 'error') toast.setAttribute('role', 'alert');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.innerHTML = iconMarkup(kind === 'error' ? 'alert' : 'check');
    const text = document.createElement('span');
    text.textContent = message;
    toast.append(iconWrap, text);

    els.toastRegion.append(toast);
    while (els.toastRegion.children.length > 3) els.toastRegion.firstElementChild.remove();
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 260);
    }, kind === 'error' ? 5200 : 3400);
  }

  function askConfirm(options) {
    const opts = options || {};
    return new Promise((resolve) => {
      if (!els.confirmDialog || typeof els.confirmDialog.showModal !== 'function') {
        resolve(window.confirm(opts.message || 'Lanjutkan?'));
        return;
      }
      els.confirmTitle.textContent = opts.title || 'Hapus halaman?';
      els.confirmMessage.textContent = opts.message || 'Tindakan ini tidak dapat dibatalkan.';
      els.confirmOkBtn.textContent = opts.confirmLabel || 'Hapus';
      const onClose = () => {
        els.confirmDialog.removeEventListener('close', onClose);
        resolve(els.confirmDialog.returnValue === 'confirm');
      };
      els.confirmDialog.addEventListener('close', onClose);
      if (els.confirmDialog.open) els.confirmDialog.close('cancel');
      els.confirmDialog.returnValue = 'cancel';
      els.confirmDialog.showModal();
    });
  }

  // ---------- Indeks penyimpanan ----------
  function setSaveIndicator(mode) {
    if (!els.saveState) return;
    els.saveState.dataset.state = mode;
    if (els.saveStateText) {
      els.saveStateText.textContent = mode === 'saving' ? 'Menyimpan…' : mode === 'error' ? 'Gagal menyimpan' : 'Tersimpan lokal';
    }
    els.saveState.title = mode === 'error'
      ? 'Penyimpanan browser tidak tersedia'
      : 'Semua data tersimpan di perangkat ini';
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB tidak tersedia'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('kv')) database.createObjectStore('kv', { keyPath: 'key' });
        if (!database.objectStoreNames.contains('templates')) database.createObjectStore('templates', { keyPath: 'id' });
        if (!database.objectStoreNames.contains('pages')) database.createObjectStore('pages', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB'));
      request.onblocked = () => reject(new Error('IndexedDB terblokir'));
    });
  }

  function isRecoverableStorageError(error) {
    if (!error) return false;
    const name = error.name || '';
    if (name === 'InvalidStateError' || name === 'UnknownError' || name === 'AbortError') return true;
    return String(error.message || '') === 'Penyimpanan dibatalkan';
  }

  function resetDb(connection) {
    if (connection && db !== connection) return;
    if (db) {
      try { db.close(); } catch (error) { /* abaikan */ }
    }
    db = null;
  }

  // Buka ulang koneksi IndexedDB bila perlu. Chrome dapat menutup koneksi setelah
  // error penyimpanan atau saat PWA dilanjutkan dari latar belakang. Koneksi lama
  // tidak boleh dipakai lagi; semua operasi melewati ensureDb().
  async function ensureDb() {
    if (db) return db;
    const connection = await openDatabase();
    db = connection;
    connection.onclose = () => { if (db === connection) db = null; };
    connection.onversionchange = () => {
      try { connection.close(); } catch (error) { /* abaikan */ }
      if (db === connection) db = null;
    };
    return connection;
  }

  function runStorage(store, mode, perform, allowRetry) {
    return (async () => {
      const connection = await ensureDb();
      try {
        return await new Promise((resolve, reject) => {
          let tx;
          try {
            tx = connection.transaction(store, mode);
          } catch (error) {
            reject(error);
            return;
          }
          let result;
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error || new Error('Gagal mengakses ' + store));
          tx.onabort = () => reject(tx.error || new Error('Penyimpanan dibatalkan'));
          try {
            perform(tx.objectStore(store), (value) => { result = value; });
          } catch (error) {
            try { tx.abort(); } catch (abortError) { /* abaikan */ }
            reject(error);
          }
        });
      } catch (error) {
        if (allowRetry !== false && isRecoverableStorageError(error)) {
          resetDb(connection);
          return runStorage(store, mode, perform, false);
        }
        throw error;
      }
    })();
  }

  function dbGetAll(store) {
    return runStorage(store, 'readonly', (objectStore, setResult) => {
      const req = objectStore.getAll();
      req.onsuccess = () => setResult(req.result || []);
    });
  }

  function dbGet(store, key) {
    return runStorage(store, 'readonly', (objectStore, setResult) => {
      const req = objectStore.get(key);
      req.onsuccess = () => setResult(req.result);
    });
  }

  function dbPut(store, value) {
    return runStorage(store, 'readwrite', (objectStore) => {
      objectStore.put(value);
    }).then(() => true);
  }

  function dbDelete(store, key) {
    return runStorage(store, 'readwrite', (objectStore) => {
      objectStore.delete(key);
    }).then(() => true);
  }

  async function kvGet(key) {
    const row = await dbGet('kv', key);
    return row ? row.value : undefined;
  }

  async function kvSet(key, value) {
    await dbPut('kv', { key, value });
  }

  // ---------- Gambar ----------
  function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
        else reject(new Error('Ukuran gambar tidak valid.'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gambar tidak dapat dibaca.'));
      };
      img.src = url;
    });
  }

  function inferMime(file) {
    let t = String((file && file.type) || '').toLowerCase();
    if (t === 'image/jpg') t = 'image/jpeg';
    if (t) return t;
    const name = String((file && file.name) || '').toLowerCase();
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    if (name.endsWith('.webp')) return 'image/webp';
    return '';
  }

  function validateImageFile(file, label) {
    if (!file) {
      showToast(label + ' tidak ditemukan.', 'error');
      return null;
    }
    const mime = inferMime(file);
    if (!ALLOWED_MIME.has(mime)) {
      showToast('Format tidak didukung. Gunakan PNG, JPG, atau WebP.', 'error');
      return null;
    }
    return mime;
  }

  function createPhotoRuntime(blob, name, type, img) {
    return {
      blob,
      name: name || 'Foto',
      type: type || inferMime(blob) || 'image/png',
      img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      thumbUrl: URL.createObjectURL(blob)
    };
  }

  function revokePhotoUrl(photo) {
    if (photo && photo.thumbUrl) {
      try { URL.revokeObjectURL(photo.thumbUrl); } catch (error) { /* abaikan */ }
      photo.thumbUrl = null;
    }
  }

  // ---------- Font ----------
  function loadFont(family) {
    if (loadedFonts.has(family)) return Promise.resolve();
    if (!fontPromises.has(family)) {
      const promise = R.ensureFont(family)
        .catch(() => [])
        .then(() => {
          loadedFonts.add(family);
          fontPromises.delete(family);
        });
      fontPromises.set(family, promise);
    }
    return fontPromises.get(family);
  }

  // ---------- Data halaman ----------
  function buildPageFromState() {
    const st = state.settings;
    const dialogs = state.dialogs
      .map((d) => ({ name: String(d.name == null ? '' : d.name).trim(), text: String(d.text == null ? '' : d.text).trim() }))
      .filter((d) => d.name || d.text);
    return {
      templateId: state.template ? state.template.id : null,
      header: {
        show: state.header.show !== false,
        label: cleanSingleLine(state.header.label),
        title: cleanSingleLine(state.header.title),
        labelColor: st.headerLabelColor,
        titleColor: st.headerTitleColor
      },
      photo: state.photo ? { blob: state.photo.blob, name: state.photo.name, type: state.photo.type } : null,
      photoView: { ...state.photoView },
      noPhoto: isNoPhotoTemplate(),
      pageMode: state.pageMode === 'full' ? 'full' : 'standard',
      fullPhotoFill: st.fullPhotoFill === 'fit' ? 'fit' : 'fill',
      fullPhotoBg: st.fullPhotoBg === 'white' ? 'white' : 'black',
      bottomNarration: currentBottomNarration(),
      narration: String(state.narration == null ? '' : state.narration),
      dialogs,
      pageNumber: state.pageNumber === '' ? '' : normalizePageNumberText(state.pageNumber, 1),
      settings: pickSettings(st)
    };
  }

  function buildDraftRecord() {
    return {
      header: { show: state.header.show !== false, label: state.header.label, title: state.header.title },
      narration: state.narration,
      dialogs: state.dialogs.map((d) => ({ name: d.name, text: d.text })),
      pageNumber: state.pageNumber === '' ? '' : normalizePageNumberText(state.pageNumber, 1),
      photo: state.photo ? { blob: state.photo.blob, name: state.photo.name, type: state.photo.type } : null,
      photoView: { ...state.photoView },
      pageMode: state.pageMode === 'full' ? 'full' : 'standard',
      bottomNarration: currentBottomNarration(),
      updatedAt: Date.now()
    };
  }

  function plainTemplate(tpl) {
    return {
      id: tpl.id,
      name: tpl.name,
      type: tpl.type,
      blob: tpl.blob,
      width: tpl.width,
      height: tpl.height,
      createdAt: tpl.createdAt,
      builtin: tpl.builtin === true,
      noPhoto: tpl.noPhoto === true
    };
  }

  function plainPage(page) {
    const copy = { ...page };
    delete copy._templateImg;
    delete copy._photoImg;
    return copy;
  }

  function sanitizeStoredHeader(header, settings) {
    const h = header && typeof header === 'object' ? header : {};
    return {
      show: h.show !== false,
      label: cleanSingleLine(h.label),
      title: cleanSingleLine(h.title),
      labelColor: normalizeHex(h.labelColor, settings.headerLabelColor),
      titleColor: normalizeHex(h.titleColor, settings.headerTitleColor)
    };
  }

  // Header episode dan gaya tipografi berlaku untuk semua halaman dalam antrean.
  // Yang berbeda per halaman hanya: foto, narasi, dialog, nomor halaman, dan toggle tampilkan header.
  function applyGlobalStyle(page) {
    return {
      ...page,
      header: {
        show: !(page.header && page.header.show === false),
        label: cleanSingleLine(state.header.label),
        title: cleanSingleLine(state.header.title),
        labelColor: state.settings.headerLabelColor,
        titleColor: state.settings.headerTitleColor
      },
      settings: pickSettings(state.settings)
    };
  }

  function scheduleGlobalStyleRefresh(labels) {
    if (!state.pages.length) return;
    if (labels) globalRefreshLabels = true;
    clearTimeout(globalRefreshTimer);
    globalRefreshTimer = setTimeout(() => {
      if (globalRefreshLabels) refreshQueueHeaderLabels();
      globalRefreshLabels = false;
      if (state.pages.length) paintQueueThumbs(++queueRenderToken);
    }, 320);
  }

  function refreshQueueHeaderLabels() {
    const items = els.queueList.children;
    state.pages.forEach((page, index) => {
      const li = items[index];
      const label = li ? li.querySelector('.queue-title-row span') : null;
      if (!label) return;
      const currentLabel = cleanSingleLine(state.header.label);
      const hasLabel = page.header && page.header.show !== false && currentLabel;
      if (hasLabel) {
        label.textContent = currentLabel.toUpperCase();
        label.classList.remove('queue-title-muted');
      } else {
        label.textContent = page.header && page.header.show === false ? 'Header disembunyikan' : 'Tanpa label';
        label.classList.add('queue-title-muted');
      }
    });
  }

  function computeNextPageNumber(base) {
    const numbers = state.pages.map((p) => Number(String(p.pageNumber == null ? '' : p.pageNumber).replace(/\D/g, '')) || 0);
    const baseDigits = String(base == null ? '' : base).replace(/\D/g, '');
    const baseNumber = baseDigits ? Number(baseDigits) : 0;
    return padNumber(Math.min(999, Math.max(baseNumber, ...numbers, 0) + 1));
  }

  // ---------- Simpan pengaturan & draf ----------
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return sanitizeSettings(JSON.parse(raw));
    } catch (error) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    } catch (error) {
      console.warn('Pengaturan gagal disimpan', error);
    }
  }

  function queueDraftSave() {
    if (!state.initialized || (storageError && !db)) return;
    draftDirty = true;
    setSaveIndicator('saving');
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => { flushDraft(); }, 400);
  }

  async function flushDraft(force) {
    clearTimeout(draftTimer);
    if (!state.initialized) return;
    if (force) draftDirty = true;
    if (draftWriting) return draftPromise;
    if (!draftDirty) {
      if (db) setSaveIndicator('ready');
      return;
    }
    setSaveIndicator('saving');
    draftPromise = (async () => {
      draftWriting = true;
      try {
        while (draftDirty) {
          draftDirty = false;
          const record = buildDraftRecord();
          await dbPut('kv', { key: 'draft', value: record });
        }
        draftFailureShown = false;
        storageError = false;
        setSaveIndicator('ready');
      } catch (error) {
        console.warn('Draf gagal disimpan', error);
        draftDirty = false;
        setSaveIndicator('error');
        if (!draftFailureShown) {
          draftFailureShown = true;
          const name = error && error.name ? error.name : '';
          const quota = name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
          showToast(quota
            ? 'Ruang penyimpanan browser untuk aplikasi ini penuh. Hapus beberapa halaman dari antrean, lalu coba lagi.'
            : 'Perubahan belum tersimpan karena penyimpanan browser sempat terputus. Aplikasi akan mencoba menyimpan lagi otomatis.', 'error');
        }
      } finally {
        draftWriting = false;
        draftPromise = null;
      }
    })();
    return draftPromise;
  }

  async function saveDraftNow() {
    if (storageError && !db) return;
    draftDirty = true;
    await flushDraft(true);
  }

  async function restoreDraft(draft) {
    if (!draft || typeof draft !== 'object') return false;
    const header = draft.header && typeof draft.header === 'object' ? draft.header : {};
    state.header = {
      show: header.show !== false,
      label: typeof header.label === 'string' ? header.label : '',
      title: typeof header.title === 'string' ? header.title : ''
    };
    state.narration = typeof draft.narration === 'string' ? draft.narration : '';
    state.dialogs = Array.isArray(draft.dialogs)
      ? draft.dialogs.map((d) => ({ name: String(d && d.name != null ? d.name : ''), text: String(d && d.text != null ? d.text : '') }))
      : [emptyDialog()];
    state.pageNumber = draft.pageNumber === '' || draft.pageNumber == null ? '' : normalizePageNumberText(draft.pageNumber, 1);
    state.photoView = sanitizePhotoView(draft.photoView);
    state.pageMode = draft.pageMode === 'full' ? 'full' : (draft.pageMode === 'standard' ? 'standard' : (state.settings.pageMode === 'full' ? 'full' : 'standard'));
    state.settings.pageMode = state.pageMode;
    state.bottomNarrationText = '';
    if (draft.bottomNarration && typeof draft.bottomNarration === 'object') {
      const bn = sanitizeBottomNarration(draft.bottomNarration);
      state.bottomNarrationText = bn.text;
      state.settings.bottomNarrationEnabled = bn.enabled;
      state.settings.bottomNarrationFont = bn.font;
      state.settings.bottomNarrationSize = bn.size;
      state.settings.bottomNarrationColor = bn.color;
      state.settings.bottomNarrationAlign = bn.align;
      state.settings.bottomNarrationItalic = bn.italic;
      state.settings.bottomNarrationPosition = bn.position;
    }
    revokePhotoUrl(state.photo);
    state.photo = null;
    if (draft.photo && draft.photo.blob instanceof Blob) {
      try {
        const img = await loadImageFromBlob(draft.photo.blob);
        state.photo = createPhotoRuntime(draft.photo.blob, draft.photo.name, draft.photo.type, img);
      } catch (error) {
        console.warn('Foto draf tidak dapat dibaca', error);
      }
    }
    return true;
  }

  async function cleanupTemplates() {
    const used = new Set(state.pages.map((p) => p.templateId));
    if (state.template) used.add(state.template.id);
    if (state.previousTemplateId) used.add(state.previousTemplateId);
    const ids = Array.from(state.templates.keys());
    for (const id of ids) {
      if (used.has(id)) continue;
      try { await dbDelete('templates', id); } catch (error) { console.warn(error); }
      state.templates.delete(id);
    }
  }

  async function hydrateStoredData() {
    const templateRecords = await dbGetAll('templates');
    for (const rec of templateRecords) {
      if (!rec || !rec.id || !(rec.blob instanceof Blob)) continue;
      try {
        const img = await loadImageFromBlob(rec.blob);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          state.templates.set(rec.id, { ...rec, width: rec.width || img.naturalWidth, height: rec.height || img.naturalHeight, img });
        }
      } catch (error) {
        console.warn('Template rusak dilewati', rec.id, error);
      }
    }

    const lastId = await kvGet('lastTemplateId');
    state.template = (lastId && state.templates.get(lastId)) || null;

    const records = (await dbGetAll('pages'))
      .filter(Boolean)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

    const pages = [];
    let order = 0;
    for (const rec of records) {
      const tpl = state.templates.get(rec.templateId);
      if (!tpl || !tpl.img) {
        console.warn('Halaman tanpa template dilewati', rec.id);
        continue;
      }
      let photoImg = null;
      if (rec.photo && rec.photo.blob instanceof Blob) {
        try { photoImg = await loadImageFromBlob(rec.photo.blob); } catch (error) { photoImg = null; }
      }
      const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, ...(rec.settings || {}) });
      const header = sanitizeStoredHeader(rec.header, settings);
      settings.headerLabelColor = header.labelColor;
      settings.headerTitleColor = header.titleColor;
      pages.push({
        ...rec,
        order: order++,
        settings,
        header,
        photoView: sanitizePhotoView(rec.photoView),
        pageMode: rec.pageMode === 'full' ? 'full' : 'standard',
        fullPhotoFill: rec.fullPhotoFill === 'fit' ? 'fit' : 'fill',
        fullPhotoBg: rec.fullPhotoBg === 'white' ? 'white' : 'black',
        noPhoto: rec.noPhoto === true || tpl.noPhoto === true,
        bottomNarration: sanitizeBottomNarration(rec.bottomNarration),
        pageNumber: normalizePageNumberText(rec.pageNumber, 1),
        narration: String(rec.narration == null ? '' : rec.narration),
        dialogs: Array.isArray(rec.dialogs)
          ? rec.dialogs.map((d) => ({ name: String(d && d.name != null ? d.name : ''), text: String(d && d.text != null ? d.text : '') }))
          : [],
        _templateImg: tpl.img,
        _photoImg: photoImg
      });
    }
    state.pages = pages;
    await persistQueueOrder();
    await cleanupTemplates();
  }

  async function persistQueueOrder() {
    for (let i = 0; i < state.pages.length; i++) {
      state.pages[i].order = i;
      try { await dbPut('pages', plainPage(state.pages[i])); } catch (error) { console.warn('Urutan antrean gagal disimpan', error); }
    }
  }

  // ---------- Sinkronisasi kontrol ----------
  function setRangeValue(rangeEl, valueEl, rangeValue, text) {
    if (rangeEl) rangeEl.value = String(rangeValue);
    if (valueEl) valueEl.textContent = text;
  }

  function syncChoiceClasses() {
    document.querySelectorAll('input[name="textColor"]').forEach((input) => {
      const label = input.closest('.swatch-option');
      if (label) label.classList.toggle('is-selected', input.checked);
    });
    document.querySelectorAll('input[name="narrativeAlign"]').forEach((input) => {
      const label = input.closest('.segment');
      if (label) label.classList.toggle('is-selected', input.checked);
    });
    ['pageMode', 'fullPhotoFill', 'fullPhotoBg', 'bottomNarrationPosition', 'bottomNarrationAlign', 'bottomNarrationColor'].forEach((name) => {
      document.querySelectorAll('input[name="' + name + '"]').forEach((input) => {
        const label = input.closest('.segment') || input.closest('.swatch-option');
        if (label) label.classList.toggle('is-selected', input.checked);
      });
    });
  }

  function isNoPhotoTemplate() {
    return !!(state.template && state.template.noPhoto === true);
  }

  function syncPageModeControls() {
    const noPhoto = isNoPhotoTemplate();
    const full = state.pageMode === 'full';
    if (els.pageModeCard) els.pageModeCard.hidden = noPhoto;
    if (els.noPhotoHint) els.noPhotoHint.hidden = !noPhoto;
    if (els.builtinNoPhotoBtn) {
      els.builtinNoPhotoBtn.setAttribute('aria-pressed', String(noPhoto));
      if (els.builtinNoPhotoState) els.builtinNoPhotoState.textContent = noPhoto ? 'Aktif' : 'Pakai';
    }
    if (els.fullPhotoPanel) els.fullPhotoPanel.hidden = noPhoto || !full;
    if (els.fullPhotoBgGroup) els.fullPhotoBgGroup.hidden = state.settings.fullPhotoFill !== 'fit';
    if (els.photoSubhead) els.photoSubhead.hidden = noPhoto;
    if (els.calibrationArea) els.calibrationArea.hidden = noPhoto || full;
    if (els.photoInput) els.photoInput.disabled = noPhoto;
    const calibration = document.querySelector('.calibration-area');
    if (calibration) calibration.hidden = noPhoto || full;
  }

  function applySettingsToControls() {
    const s = state.settings;
    if (els.fontSelect) els.fontSelect.value = s.font;
    if (els.fontSample) els.fontSample.style.fontFamily = '"' + s.font + '", Georgia, serif';

    if (els.headerLabelSizeInput) els.headerLabelSizeInput.value = String(s.headerLabelSize);
    if (els.headerTitleSizeInput) els.headerTitleSizeInput.value = String(s.headerTitleSize);
    if (els.narrationSizeInput) els.narrationSizeInput.value = String(s.narrationSize);
    if (els.dialogSizeInput) els.dialogSizeInput.value = String(s.dialogSize);
    if (els.lineHeightSelect) els.lineHeightSelect.value = String(s.lineHeight);
    if (els.pageNumberSizeInput) els.pageNumberSizeInput.value = String(s.pageNumberSize);

    if (els.headerLabelColor) els.headerLabelColor.value = s.headerLabelColor;
    if (els.headerTitleColor) els.headerTitleColor.value = s.headerTitleColor;
    if (els.headerLabelColorHex) els.headerLabelColorHex.textContent = s.headerLabelColor;
    if (els.headerTitleColorHex) els.headerTitleColorHex.textContent = s.headerTitleColor;
    document.querySelectorAll('.color-swatch').forEach((swatch, index) => {
      swatch.style.setProperty('--swatch', index === 0 ? s.headerLabelColor : s.headerTitleColor);
    });

    document.querySelectorAll('input[name="textColor"]').forEach((input) => {
      input.checked = input.value.toUpperCase() === s.textColor;
    });
    document.querySelectorAll('input[name="narrativeAlign"]').forEach((input) => {
      input.checked = input.value === s.align;
    });
    if (els.separatorToggle) els.separatorToggle.checked = s.separator !== false;
    if (els.exportFormat) els.exportFormat.value = s.exportFormat;
    if (els.exportFileName) els.exportFileName.value = s.exportFileName;
    if (els.exportResolution) els.exportResolution.value = s.exportResolution;
    document.querySelectorAll('input[name="pageMode"]').forEach((input) => {
      input.checked = input.value === (state.pageMode === 'full' ? 'full' : 'standard');
    });
    document.querySelectorAll('input[name="fullPhotoFill"]').forEach((input) => {
      input.checked = input.value === s.fullPhotoFill;
    });
    document.querySelectorAll('input[name="fullPhotoBg"]').forEach((input) => {
      input.checked = input.value === s.fullPhotoBg;
    });
    if (els.bottomNarrationToggle) els.bottomNarrationToggle.checked = s.bottomNarrationEnabled === true;
    if (els.bottomNarrationFont) els.bottomNarrationFont.value = s.bottomNarrationFont;
    if (els.bottomNarrationSize) els.bottomNarrationSize.value = String(s.bottomNarrationSize);
    if (els.bottomNarrationSizeVal) els.bottomNarrationSizeVal.textContent = s.bottomNarrationSize + ' px';
    if (els.bottomNarrationItalic) els.bottomNarrationItalic.checked = s.bottomNarrationItalic === true;
    document.querySelectorAll('input[name="bottomNarrationPosition"]').forEach((input) => {
      input.checked = input.value === s.bottomNarrationPosition;
    });
    document.querySelectorAll('input[name="bottomNarrationAlign"]').forEach((input) => {
      input.checked = input.value === s.bottomNarrationAlign;
    });
    document.querySelectorAll('input[name="bottomNarrationColor"]').forEach((input) => {
      input.checked = input.value === s.bottomNarrationColor;
    });
    syncPageModeControls();
    updateExportCurrentLabel();
    syncChoiceClasses();
  }

  function syncHeaderControls() {
    if (els.headerLabelInput) els.headerLabelInput.value = state.header.label;
    if (els.headerTitleInput) els.headerTitleInput.value = state.header.title;
    if (els.showHeaderToggle) els.showHeaderToggle.checked = state.header.show !== false;
  }

  function syncTextControls() {
    if (els.narrationInput) els.narrationInput.value = state.narration;
    if (els.bottomNarrationInput) els.bottomNarrationInput.value = state.bottomNarrationText;
    if (els.pageNumberInput) els.pageNumberInput.value = state.pageNumber === '' ? '' : normalizePageNumberText(state.pageNumber, 1);
    updatePageNumberWarning();
  }

  function updatePageNumberWarning() {
    const warn = els.pageNumberWarning;
    if (!warn) return;
    const text = state.pageNumber === '' ? '' : normalizePageNumberText(state.pageNumber, 1);
    const num = text ? Number(text) : 0;
    const used = num > 0 && state.pages.some((p) => Number(normalizePageNumberText(p.pageNumber, 1)) === num);
    warn.hidden = !used;
    warn.textContent = used ? 'Nomor halaman ' + text + ' sudah dipakai halaman lain di antrean.' : '';
  }

  function stepPageNumber(delta) {
    const raw = els.pageNumberInput ? els.pageNumberInput.value : state.pageNumber;
    const current = Number(normalizePageNumberText(raw, state.pageNumber || 1)) || 1;
    state.pageNumber = padNumber(clamp(current + delta, 1, 999));
    if (els.pageNumberInput) els.pageNumberInput.value = state.pageNumber;
    updatePageNumberWarning();
    queueDraftSave();
    scheduleRedraw();
  }

  function syncCalibrationUI() {
    const f = state.photoFrame;
    const items = [
      ['calX', 'calXVal', 'x'],
      ['calY', 'calYVal', 'y'],
      ['calW', 'calWVal', 'w'],
      ['calH', 'calHVal', 'h']
    ];
    items.forEach((item) => {
      const slider = els[item[0]];
      const output = els[item[1]];
      if (slider) slider.value = String(f[item[2]]);
      if (output) output.textContent = (Math.round(f[item[2]] * 10) / 10).toString().replace('.', ',') + ' px';
    });
  }

  function syncTemplateUI() {
    const tpl = state.template;
    if (!els.templateLoaded || !els.templateDropzone) return;
    els.templateLoaded.hidden = !tpl;
    els.templateDropzone.hidden = !!tpl;
    if (tpl) {
      els.templateName.textContent = tpl.name || 'Template';
      els.templateMeta.textContent = tpl.builtin
        ? 'Template bawaan · ' + tpl.width + ' × ' + tpl.height + ' px'
        : tpl.width + ' × ' + tpl.height + ' px · ' + formatBytes(tpl.blob.size);
    }
  }

  function syncZoomUI() {
    if (!els.zoomSlider) return;
    const hasPhoto = !!state.photo;
    const zoom = clampNumber(state.photoView.zoom, MIN_ZOOM, MAX_ZOOM, 1);
    const percent = Math.round(zoom * 100);
    els.zoomSlider.disabled = !hasPhoto;
    els.zoomSlider.value = String(percent);
    els.zoomValue.textContent = percent + '%';
    els.zoomOutBtn.disabled = !hasPhoto || zoom <= MIN_ZOOM + 0.001;
    els.zoomInBtn.disabled = !hasPhoto || zoom >= MAX_ZOOM - 0.001;
    els.resetPhotoBtn.disabled = !hasPhoto || (Math.abs(zoom - 1) < 0.001 && Math.abs(state.photoView.offX) < 0.0005 && Math.abs(state.photoView.offY) < 0.0005);
    if (els.resetZoomBtn) els.resetZoomBtn.disabled = els.resetPhotoBtn.disabled;
  }

  function syncPhotoUI() {
    const photo = state.photo;
    if (!els.photoLoaded || !els.photoDropzone) return;
    const noPhoto = isNoPhotoTemplate();
    els.photoLoaded.hidden = !photo || noPhoto;
    els.photoDropzone.hidden = !!photo || noPhoto;
    if (photo) {
      if (els.photoThumb.getAttribute('src') !== photo.thumbUrl) els.photoThumb.src = photo.thumbUrl;
      els.photoThumb.alt = 'Pratinjau ' + photo.name;
      els.photoName.textContent = photo.name;
      els.photoMeta.textContent = photo.width + ' × ' + photo.height + ' px · ' + formatBytes(photo.blob.size);
    } else {
      els.photoThumb.removeAttribute('src');
      els.photoThumb.alt = '';
    }
    syncZoomUI();
  }

  function renderDialogs() {
    if (!els.dialogList) return;
    els.dialogList.replaceChildren();
    if (!state.dialogs.length) {
      const empty = document.createElement('div');
      empty.className = 'dialog-empty';
      empty.textContent = 'Belum ada dialog. Tambahkan dialog jika ada tokoh yang berbicara di halaman ini.';
      els.dialogList.append(empty);
      return;
    }

    state.dialogs.forEach((dialog, index) => {
      const card = document.createElement('div');
      card.className = 'dialog-card';
      card.dataset.index = String(index);

      const head = document.createElement('div');
      head.className = 'dialog-card-head';
      const title = document.createElement('span');
      title.className = 'dialog-index';
      title.textContent = 'Dialog ' + (index + 1);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn danger';
      remove.dataset.action = 'remove-dialog';
      remove.dataset.index = String(index);
      remove.setAttribute('aria-label', 'Hapus dialog ' + (index + 1));
      remove.title = 'Hapus dialog';
      remove.innerHTML = iconMarkup('trash');
      head.append(title, remove);

      const nameField = document.createElement('label');
      nameField.className = 'field';
      const nameLabel = document.createElement('span');
      nameLabel.textContent = 'Nama tokoh';
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 80;
      nameInput.placeholder = 'Nama tokoh';
      nameInput.autocomplete = 'off';
      nameInput.dataset.field = 'name';
      nameInput.dataset.index = String(index);
      nameInput.value = dialog.name;
      nameField.append(nameLabel, nameInput);

      const textField = document.createElement('label');
      textField.className = 'field';
      const textLabel = document.createElement('span');
      textLabel.textContent = 'Isi dialog';
      const textArea = document.createElement('textarea');
      textArea.rows = 2;
      textArea.placeholder = 'Tulis kalimat yang diucapkan tokoh…';
      textArea.dataset.field = 'text';
      textArea.dataset.index = String(index);
      textArea.value = dialog.text;
      textField.append(textLabel, textArea);

      card.append(head, nameField, textField);
      els.dialogList.append(card);
    });
  }

  function updateReadiness() {
    const overflow = state.overflow;
    const hasTemplate = !!state.template;
    const canAdd = hasTemplate && !overflow && !state.adding && !state.exportingAll;
    const canExportCurrent = hasTemplate && !overflow && !state.exportingCurrent && !state.exportingAll;

    if (els.addToQueueBtn) els.addToQueueBtn.disabled = !canAdd;
    if (els.exportCurrentBtn) els.exportCurrentBtn.disabled = !canExportCurrent;
    if (els.previewOpenBtn) els.previewOpenBtn.disabled = !hasTemplate;
    if (els.overflowAlert) els.overflowAlert.hidden = !overflow;
    if (els.previewHint) els.previewHint.hidden = overflow;
    if (els.addBar) {
      els.addBar.classList.toggle('is-warning', overflow);
      els.addBar.classList.toggle('is-blocked', overflow || !hasTemplate);
    }
    if (!els.addReadyText) return;
    if (overflow) {
      els.addReadyText.textContent = 'Teks melewati batas';
      els.addHelpText.textContent = 'Perkecil ukuran font, kurangi teks atau narasi bawah, atau pendekkan dialog. Tombol tambah aktif lagi setelah teks muat di area halaman.';
    } else if (!hasTemplate) {
      els.addReadyText.textContent = 'Template belum diunggah';
      els.addHelpText.textContent = 'Unggah template terlebih dahulu, lalu isi halaman dan tambahkan ke antrean.';
    } else {
      els.addReadyText.textContent = 'Halaman siap ditambahkan';
      els.addHelpText.textContent = 'Header dipertahankan untuk halaman berikutnya. Foto, narasi, dialog, dan nomor halaman direset setelah ditambahkan.';
    }
  }

  // ---------- Pratinjau ----------
  function positionFrameOverlay(el, m, W, H) {
    if (!el) return;
    el.style.left = (m.frame.x / W * 100) + '%';
    el.style.top = (m.frame.y / H * 100) + '%';
    el.style.width = (m.frame.w / W * 100) + '%';
    el.style.height = (m.frame.h / H * 100) + '%';
  }

  function drawPreviewNow() {
    const canvas = els.previewCanvas;
    if (!canvas) return;
    const tpl = state.template;
    const W = tpl ? tpl.width : REF_W;
    const H = tpl ? tpl.height : REF_H;
    if (!W || !H) return;

    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    canvas.style.aspectRatio = W + ' / ' + H;

    const ctx = canvas.getContext('2d');
    const page = buildPageFromState();
    const result = R.renderPage(ctx, page, tpl ? tpl.img : null, state.photo ? state.photo.img : null, W, H, state.photoFrame);
    state.overflow = !!result.overflow || !!result.bottomNarrationOverflow;
    if (els.bottomNarrationWarning) {
      const tooLong = !!(result.bottomNarrationOverflow && page.bottomNarration && page.bottomNarration.enabled && page.bottomNarration.text.trim());
      els.bottomNarrationWarning.hidden = !tooLong;
      els.bottomNarrationWarning.textContent = tooLong
        ? 'Teks narasi bawah terlalu panjang dan melewati batas atas halaman. Kurangi teks atau perkecil ukuran font.'
        : '';
    }
    if (els.bottomNarrationInfo) {
      const layout = result.bottomNarration;
      if (layout && layout.wrapped && layout.lineCount > 0) {
        els.bottomNarrationInfo.hidden = false;
        els.bottomNarrationInfo.classList.toggle('is-overflow', !!layout.overflow);
        els.bottomNarrationInfo.textContent = layout.overflow
          ? 'Terlalu panjang: ' + layout.lineCount + ' baris, batas ' + layout.maxLines + ' baris. Kurangi teks atau perkecil font.'
          : layout.lineCount + ' baris · muat (maks. ' + layout.maxLines + ' baris).';
      } else {
        els.bottomNarrationInfo.hidden = true;
        els.bottomNarrationInfo.textContent = '';
        els.bottomNarrationInfo.classList.remove('is-overflow');
      }
    }

    const noPhoto = isNoPhotoTemplate();
    const m = R.getMetrics(W, H, state.photoFrame, noPhoto ? 'standard' : state.pageMode, noPhoto);
    const showGuide = !!tpl && !state.photo && !noPhoto;
    const showHit = !!tpl && !!state.photo && !noPhoto;
    if (els.photoGuide) els.photoGuide.hidden = !showGuide;
    if (els.photoHit) els.photoHit.hidden = !showHit;
    if (els.previewEmpty) els.previewEmpty.hidden = !!tpl;
    if (showGuide || showHit) {
      positionFrameOverlay(els.photoGuide, m, W, H);
      positionFrameOverlay(els.photoHit, m, W, H);
    }

    if (els.previewMeta) {
      els.previewMeta.textContent = tpl ? W + ' × ' + H + ' px' : 'Referensi 2500 × 3125 px';
    }
    if (els.previewHint && !state.overflow) {
      els.previewHint.textContent = !tpl
        ? 'Unggah template untuk memulai.'
        : noPhoto
          ? 'Template Tanpa Foto: isi header, narasi, dialog, dan nomor halaman.'
          : !state.photo
            ? 'Ketuk area foto di pratinjau untuk menambahkan foto utama.'
            : state.pageMode === 'full'
              ? 'Cubit di pratinjau atau pakai slider zoom. Setelah zoom, geser foto di dalam area.'
              : 'Geser foto di bingkai untuk mengatur posisi · cubit atau scroll untuk zoom.';
    }
    updateReadiness();
    renderPreviewModalNow();
  }

  function scheduleRedraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      redrawQueued = false;
      redrawPreview();
    });
  }

  function redrawPreview() {
    const families = new Set([state.settings.font]);
    if (state.settings.bottomNarrationEnabled) families.add(state.settings.bottomNarrationFont);
    const pending = Array.from(families).filter((family) => !loadedFonts.has(family));
    if (pending.length) {
      drawPreviewNow();
      Promise.all(pending.map(loadFont)).then(() => scheduleRedraw());
      return;
    }
    drawPreviewNow();
  }

  // ---------- Preview hasil akhir ----------
  function previewExportSize() {
    const tpl = state.template;
    const target = exportResolutionSize();
    if (target) return target;
    return { width: tpl ? tpl.width : REF_W, height: tpl ? tpl.height : REF_H };
  }

  // Gambar ulang Preview memakai fungsi render yang sama dengan ekspor.
  function renderPreviewModalNow() {
    const dialog = els.previewDialog;
    if (!dialog || !dialog.open) return;
    const canvas = els.previewModalCanvas;
    const tpl = state.template;
    if (!canvas || !tpl || !tpl.img) return;
    const size = previewExportSize();
    const W = size.width;
    const H = size.height;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d');
    const page = buildPageFromState();
    page.pageNumber = normalizePageNumberText(els.pageNumberInput ? els.pageNumberInput.value : state.pageNumber, 1);
    R.renderPage(ctx, page, tpl.img, state.photo ? state.photo.img : null, W, H, state.photoFrame);
    const format = exportFormatMeta(state.settings.exportFormat);
    if (els.previewModalMeta) els.previewModalMeta.textContent = W + ' × ' + H + ' px · ' + format.label;
  }

  async function openPreviewModal() {
    const dialog = els.previewDialog;
    if (!state.template || !dialog) return;
    const families = new Set([state.settings.font]);
    if (state.settings.bottomNarrationEnabled) families.add(state.settings.bottomNarrationFont);
    await Promise.all(Array.from(families).map(loadFont));
    renderPreviewModalNow();
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    renderPreviewModalNow();
  }

  function closePreviewModal() {
    const dialog = els.previewDialog;
    if (dialog && dialog.open && typeof dialog.close === 'function') dialog.close();
  }

  // ---------- Template ----------
  async function handleTemplateFile(file) {
    const mime = validateImageFile(file, 'Template');
    if (!mime || state.editingTemplate) return;
    state.editingTemplate = true;
    els.templateArea.classList.add('is-busy');

    try {
      if (state.template) {
        state.previousTemplateId = state.template.id;
        state.previousSettings = { ...state.settings };
        if (db) {
          try {
            await kvSet('previousTemplateId', state.previousTemplateId);
            await kvSet('previousSettings', state.previousSettings);
          } catch (error) { console.warn(error); }
        }
      }
      const img = await loadImageFromBlob(file);
      const id = 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      const record = {
        id,
        name: file.name || 'Template',
        type: mime,
        blob: file,
        width: img.naturalWidth,
        height: img.naturalHeight,
        createdAt: Date.now(),
        img
      };
      let stored = !!db;
      if (db) {
        try {
          await dbPut('templates', plainTemplate(record));
          await kvSet('lastTemplateId', id);
        } catch (error) {
          console.warn('Template gagal disimpan permanen', error);
          stored = false;
        }
      }
      state.templates.set(id, record);
      state.template = record;
      await cleanupTemplates();
      syncTemplateUI();
      syncPhotoUI();
      syncPageModeControls();
      syncRestoreButton();
      scheduleRedraw();
      if (stored) showToast('Template siap digunakan.');
      else showToast('Template aktif, tetapi gagal disimpan di browser. Sesi berikutnya perlu unggah ulang.', 'error');
    } catch (error) {
      console.warn(error);
      showToast('Template gagal dimuat. Coba gambar lain.', 'error');
    } finally {
      state.editingTemplate = false;
      els.templateArea.classList.remove('is-busy');
    }
  }

  function openTemplatePicker() {
    if (state.editingTemplate) return;
    els.templateInput.click();
  }

  async function loadBuiltinNoPhotoTemplate() {
    const cached = state.templates.get(BUILTIN_NO_PHOTO_ID);
    if (cached && cached.img) return cached;
    const response = await fetch(BUILTIN_NO_PHOTO_URL, { cache: 'force-cache' });
    if (!response.ok) throw new Error('Template bawaan tidak dapat dimuat.');
    const blob = await response.blob();
    const type = inferMime(blob) || 'image/jpeg';
    const img = await loadImageFromBlob(blob);
    const record = {
      id: BUILTIN_NO_PHOTO_ID,
      name: BUILTIN_NO_PHOTO_NAME,
      type,
      blob,
      width: img.naturalWidth,
      height: img.naturalHeight,
      createdAt: 0,
      img,
      builtin: true,
      noPhoto: true
    };
    state.templates.set(record.id, record);
    return record;
  }

  async function useBuiltinNoPhotoTemplate() {
    if (state.editingTemplate) return;
    if (state.template && state.template.id === BUILTIN_NO_PHOTO_ID) {
      showToast('Template Tanpa Foto sudah aktif.');
      return;
    }
    state.editingTemplate = true;
    els.templateArea.classList.add('is-busy');
    try {
      if (state.template) {
        state.previousTemplateId = state.template.id;
        state.previousSettings = { ...state.settings };
        if (db) {
          try {
            await kvSet('previousTemplateId', state.previousTemplateId);
            await kvSet('previousSettings', state.previousSettings);
          } catch (error) { console.warn(error); }
        }
      }
      const record = await loadBuiltinNoPhotoTemplate();
      if (db) {
        try {
          await dbPut('templates', plainTemplate(record));
          await kvSet('lastTemplateId', record.id);
        } catch (error) { console.warn('Template bawaan gagal disimpan permanen', error); }
      }
      state.template = record;
      await cleanupTemplates();
      syncTemplateUI();
      syncPhotoUI();
      syncPageModeControls();
      syncRestoreButton();
      scheduleRedraw();
      queueDraftSave();
      showToast('Template Tanpa Foto aktif. Foto utama tidak wajib diunggah.');
    } catch (error) {
      console.warn(error);
      showToast('Template Tanpa Foto gagal dimuat. Periksa koneksi lalu coba lagi.', 'error');
    } finally {
      state.editingTemplate = false;
      els.templateArea.classList.remove('is-busy');
    }
  }

  async function restorePreviousSettings() {
    if (!state.previousSettings) {
      showToast('Belum ada settingan sebelumnya.', 'error');
      return;
    }
    state.settings = sanitizeSettings({ ...DEFAULT_SETTINGS, ...state.previousSettings, exportFormat: state.settings.exportFormat, exportFileName: state.settings.exportFileName, exportResolution: state.settings.exportResolution });
    applySettingsToControls();
    syncRestoreButton();
    saveSettings();
    queueDraftSave();
    scheduleRedraw();
    showToast('Settingan sebelumnya dipulihkan.');
  }

  function syncRestoreButton() {
    const available = !!state.previousSettings;
    if (els.restoreTemplateBtn) {
      els.restoreTemplateBtn.disabled = !available;
      els.restoreTemplateBtn.title = available ? 'Kembali ke settingan sebelumnya' : 'Belum ada settingan sebelumnya';
    }
    if (els.restoreTemplateHint) {
      els.restoreTemplateHint.textContent = available ? 'Kembali ke settingan sebelumnya.' : 'Belum ada settingan sebelumnya.';
    }
  }

  // ---------- Foto ----------
  async function handlePhotoFile(file) {
    if (isNoPhotoTemplate()) return;
    const mime = validateImageFile(file, 'Foto');
    if (!mime || state.editingPhoto) return;
    state.editingPhoto = true;
    els.photoDropzone.classList.add('is-busy');

    try {
      state.previousSettings = { ...state.settings };
      if (db) {
        try { await kvSet('previousSettings', state.previousSettings); } catch (error) { console.warn(error); }
      } else {
        try { localStorage.setItem('jessie.previousSettings.v1', JSON.stringify(state.previousSettings)); } catch (error) { console.warn(error); }
      }
      const img = await loadImageFromBlob(file);
      revokePhotoUrl(state.photo);
      state.photo = createPhotoRuntime(file, file.name || 'Foto', mime, img);
      state.photoView = { zoom: 1, offX: 0, offY: 0 };
      syncPhotoUI();
      scheduleRedraw();
      queueDraftSave();
      showToast('Foto utama ditambahkan. Geser di pratinjau untuk mengatur posisi.');
    } catch (error) {
      console.warn(error);
      showToast('Foto gagal dimuat. Coba gambar lain.', 'error');
    } finally {
      state.editingPhoto = false;
      els.photoDropzone.classList.remove('is-busy');
    }
  }

  function openPhotoPicker() {
    if (state.editingPhoto || isNoPhotoTemplate()) return;
    els.photoInput.click();
  }

  function clearPhoto() {
    if (!state.photo) return;
    revokePhotoUrl(state.photo);
    state.photo = null;
    state.photoView = { zoom: 1, offX: 0, offY: 0 };
    syncPhotoUI();
    scheduleRedraw();
    queueDraftSave();
    showToast('Foto dihapus dari halaman.');
  }

  function setPhotoZoom(nextZoom) {
    const zoom = clamp(Number(nextZoom) || 1, MIN_ZOOM, MAX_ZOOM);
    if (!state.photo) {
      state.photoView.zoom = zoom;
      syncZoomUI();
      return;
    }
    if (!state.template) {
      state.photoView.zoom = zoom;
      if (zoom === 1) { state.photoView.offX = 0; state.photoView.offY = 0; }
      syncZoomUI();
      scheduleRedraw();
      queueDraftSave();
      return;
    }
    const m = R.getMetrics(state.template.width, state.template.height, state.photoFrame, state.pageMode);
    const geo = R.getPhotoGeometry(state.photo, state.photoView, m.frame, currentPhotoFillMode());
    const drawW = state.photo.width * geo.base * zoom;
    const drawH = state.photo.height * geo.base * zoom;
    const maxX = Math.max(0, (drawW - m.frame.w) / 2);
    const maxY = Math.max(0, (drawH - m.frame.h) / 2);
    const offX = clamp(geo.offX, -maxX, maxX);
    const offY = clamp(geo.offY, -maxY, maxY);
    state.photoView.zoom = zoom;
    state.photoView.offX = maxX > 0 ? clamp(offX / maxX, -1, 1) : 0;
    state.photoView.offY = maxY > 0 ? clamp(offY / maxY, -1, 1) : 0;
    syncZoomUI();
    scheduleRedraw();
    queueDraftSave();
  }

  function resetPhotoView() {
    state.photoView = { zoom: 1, offX: 0, offY: 0 };
    syncZoomUI();
    scheduleRedraw();
    queueDraftSave();
  }

  // ---------- Gestur foto di pratinjau ----------
  function logicalPointFromClient(clientX, clientY) {
    const rect = els.previewCanvas.getBoundingClientRect();
    const W = state.template ? state.template.width : REF_W;
    const H = state.template ? state.template.height : REF_H;
    const rw = rect.width || 1;
    const rh = rect.height || 1;
    return { x: (clientX - rect.left) * (W / rw), y: (clientY - rect.top) * (H / rh) };
  }

  function currentPhotoFillMode() {
    return state.pageMode === 'full' && state.settings.fullPhotoFill === 'fit' ? 'fit' : 'fill';
  }

  function frameContext() {
    const m = R.getMetrics(state.template.width, state.template.height, state.photoFrame, state.pageMode);
    return {
      m,
      frameCx: m.frame.x + m.frame.w / 2,
      frameCy: m.frame.y + m.frame.h / 2
    };
  }

  function makePanGesture(pointerId) {
    const pt = pointers.get(pointerId);
    if (!pt) return null;
    const ctx = frameContext();
    const geo = R.getPhotoGeometry(state.photo, state.photoView, ctx.m.frame, currentPhotoFillMode());
    return {
      type: 'pan',
      pointerId,
      startX: pt.x,
      startY: pt.y,
      startOffX: geo.offX,
      startOffY: geo.offY,
      maxX: geo.maxX,
      maxY: geo.maxY
    };
  }

  function makePinchGesture() {
    const entries = Array.from(pointers.entries());
    if (entries.length < 2) return null;
    const a = entries[0][1];
    const b = entries[1][1];
    const ctx = frameContext();
    const geo = R.getPhotoGeometry(state.photo, state.photoView, ctx.m.frame, currentPhotoFillMode());
    return {
      type: 'pinch',
      aId: entries[0][0],
      bId: entries[1][0],
      startDist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      startZoom: geo.zoom,
      startOffX: geo.offX,
      startOffY: geo.offY,
      s0: geo.scale,
      startMidRelX: (a.x + b.x) / 2 - ctx.frameCx,
      startMidRelY: (a.y + b.y) / 2 - ctx.frameCy,
      base: geo.base,
      drawWBase: state.photo.width * geo.base,
      drawHBase: state.photo.height * geo.base
    };
  }

  function applyOffsets(offX, offY, maxX, maxY) {
    state.photoView.offX = maxX > 0 ? clamp(offX / maxX, -1, 1) : 0;
    state.photoView.offY = maxY > 0 ? clamp(offY / maxY, -1, 1) : 0;
  }

  function onPhotoPointerDown(event) {
    if (!state.photo || !state.template) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try { els.photoHit.setPointerCapture(event.pointerId); } catch (error) { /* abaikan */ }
    pointers.set(event.pointerId, logicalPointFromClient(event.clientX, event.clientY));
    if (pointers.size === 1) {
      gesture = makePanGesture(event.pointerId);
    } else if (pointers.size === 2) {
      gesture = makePinchGesture();
    }
    els.photoHit.classList.add('is-dragging');
  }

  function onPhotoPointerMove(event) {
    if (!pointers.has(event.pointerId)) return;
    const pt = logicalPointFromClient(event.clientX, event.clientY);
    pointers.set(event.pointerId, pt);
    if (!gesture || !state.photo || !state.template) return;
    event.preventDefault();
    let changed = false;

    if (gesture.type === 'pan' && pointers.size === 1 && event.pointerId === gesture.pointerId) {
      const offX = gesture.startOffX + (pt.x - gesture.startX);
      const offY = gesture.startOffY + (pt.y - gesture.startY);
      applyOffsets(offX, offY, gesture.maxX, gesture.maxY);
      changed = true;
    } else if (gesture.type === 'pinch' && pointers.size >= 2) {
      const a = pointers.get(gesture.aId);
      const b = pointers.get(gesture.bId);
      if (!a || !b) return;
      const ctx = frameContext();
      const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const zoom = clamp(gesture.startZoom * (dist / gesture.startDist), MIN_ZOOM, MAX_ZOOM);
      const midRelX = (a.x + b.x) / 2 - ctx.frameCx;
      const midRelY = (a.y + b.y) / 2 - ctx.frameCy;
      const s1 = gesture.base * zoom;
      const qx = (gesture.startMidRelX - gesture.startOffX) / gesture.s0;
      const qy = (gesture.startMidRelY - gesture.startOffY) / gesture.s0;
      const maxX = Math.max(0, (gesture.drawWBase * zoom - ctx.m.frame.w) / 2);
      const maxY = Math.max(0, (gesture.drawHBase * zoom - ctx.m.frame.h) / 2);
      const offX = clamp(midRelX - qx * s1, -maxX, maxX);
      const offY = clamp(midRelY - qy * s1, -maxY, maxY);
      state.photoView.zoom = zoom;
      applyOffsets(offX, offY, maxX, maxY);
      changed = true;
    }

    if (changed) {
      syncZoomUI();
      scheduleRedraw();
      queueDraftSave();
    }
  }

  function onPhotoPointerEnd(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    try { els.photoHit.releasePointerCapture(event.pointerId); } catch (error) { /* abaikan */ }
    if (pointers.size === 0) {
      gesture = null;
      els.photoHit.classList.remove('is-dragging');
    } else if (pointers.size === 1 && gesture && gesture.type === 'pinch') {
      const entry = pointers.entries().next().value;
      gesture = makePanGesture(entry[0]);
    }
  }

  function onPhotoWheel(event) {
    if (!state.photo || !state.template) return;
    event.preventDefault();
    const ctx = frameContext();
    const geo = R.getPhotoGeometry(state.photo, state.photoView, ctx.m.frame, currentPhotoFillMode());
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? els.previewCanvas.getBoundingClientRect().height : 1;
    const factor = Math.exp(-event.deltaY * unit * 0.0015);
    const zoom = clamp(geo.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(zoom - geo.zoom) < 0.0001) return;
    const pt = logicalPointFromClient(event.clientX, event.clientY);
    const pX = pt.x - ctx.frameCx;
    const pY = pt.y - ctx.frameCy;
    const s1 = geo.base * zoom;
    const maxX = Math.max(0, (state.photo.width * geo.base * zoom - ctx.m.frame.w) / 2);
    const maxY = Math.max(0, (state.photo.height * geo.base * zoom - ctx.m.frame.h) / 2);
    const offX = clamp(pX - ((pX - geo.offX) / geo.scale) * s1, -maxX, maxX);
    const offY = clamp(pY - ((pY - geo.offY) / geo.scale) * s1, -maxY, maxY);
    state.photoView.zoom = zoom;
    applyOffsets(offX, offY, maxX, maxY);
    syncZoomUI();
    scheduleRedraw();
    queueDraftSave();
  }

  function onPhotoKeyDown(event) {
    if (!state.photo || !state.template) return;
    const ctx = frameContext();
    const geo = R.getPhotoGeometry(state.photo, state.photoView, ctx.m.frame, currentPhotoFillMode());
    const step = 0.08;
    let handled = true;
    if (event.key === 'ArrowLeft') applyOffsets(geo.offX - geo.maxX * step, geo.offY, geo.maxX, geo.maxY);
    else if (event.key === 'ArrowRight') applyOffsets(geo.offX + geo.maxX * step, geo.offY, geo.maxX, geo.maxY);
    else if (event.key === 'ArrowUp') applyOffsets(geo.offX, geo.offY - geo.maxY * step, geo.maxX, geo.maxY);
    else if (event.key === 'ArrowDown') applyOffsets(geo.offX, geo.offY + geo.maxY * step, geo.maxX, geo.maxY);
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); setPhotoZoom(state.photoView.zoom * 1.1); return; }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); setPhotoZoom(state.photoView.zoom / 1.1); return; }
    else if (event.key === '0') { event.preventDefault(); resetPhotoView(); return; }
    else handled = false;
    if (!handled) return;
    event.preventDefault();
    syncZoomUI();
    scheduleRedraw();
    queueDraftSave();
  }

  // ---------- Antrean ----------
  function renderQueue() {
    const count = state.pages.length;
    els.queueEmpty.hidden = count > 0;
    els.queueList.hidden = count === 0;
    els.queueFooter.hidden = count === 0;
    els.clearQueueBtn.hidden = count === 0;
    els.queueChipCount.textContent = String(count);
    els.queueSummary.textContent = count + ' halaman siap';
    els.exportAllBtn.disabled = count === 0 || state.exportingAll;

    els.queueList.replaceChildren();
    state.pages.forEach((page, index) => {
      const tpl = state.templates.get(page.templateId);
      const W = tpl ? tpl.width : REF_W;
      const H = tpl ? tpl.height : REF_H;
      const li = document.createElement('li');
      li.className = 'queue-item';
      li.dataset.id = page.id;
      const formatLabel = exportFormatMeta(state.settings.exportFormat).label;

      li.innerHTML =
        '<canvas class="queue-thumb" width="300" height="375" aria-hidden="true"></canvas>' +
        '<div class="queue-info">' +
          '<div class="queue-title-row"><strong></strong><span></span></div>' +
          '<p class="queue-excerpt"></p>' +
          '<div class="queue-badges"></div>' +
          '<div class="queue-actions">' +
            '<button class="text-btn text-btn--gold" type="button" data-act="edit">' + iconMarkup('edit') + 'Edit</button>' +
            '<button class="text-btn" type="button" data-act="export">' + iconMarkup('download') + formatLabel + '</button>' +
            '<span class="spacer"></span>' +
            '<button class="icon-btn" type="button" data-act="up" title="Naikkan urutan">' + iconMarkup('arrow-up') + '</button>' +
            '<button class="icon-btn" type="button" data-act="down" title="Turunkan urutan">' + iconMarkup('arrow-down') + '</button>' +
            '<button class="icon-btn danger" type="button" data-act="delete" title="Hapus halaman">' + iconMarkup('trash') + '</button>' +
          '</div>' +
        '</div>';

      const canvas = li.querySelector('canvas');
      canvas.style.aspectRatio = W + ' / ' + H;
      canvas.height = Math.max(1, Math.round(300 * H / W));

      const title = li.querySelector('.queue-title-row strong');
      const label = li.querySelector('.queue-title-row span');
      title.textContent = 'Halaman ' + normalizePageNumberText(page.pageNumber, index + 1);
      const currentLabel = cleanSingleLine(state.header.label);
      const hasLabel = page.header && page.header.show !== false && currentLabel;
      if (hasLabel) {
        label.textContent = currentLabel.toUpperCase();
      } else {
        label.textContent = page.header && page.header.show === false ? 'Header disembunyikan' : 'Tanpa label';
        label.classList.add('queue-title-muted');
      }

      const excerpt = li.querySelector('.queue-excerpt');
      let summary = cleanSingleLine(page.narration);
      if (!summary && page.dialogs && page.dialogs.length) {
        summary = cleanSingleLine(page.dialogs.map((d) => (d.name ? d.name + ': ' : '') + d.text).join(' '));
      }
      excerpt.textContent = summary ? (summary.length > 150 ? summary.slice(0, 150) + '…' : summary) : 'Belum ada narasi atau dialog.';

      const badges = li.querySelector('.queue-badges');
      if (!page.photo) {
        const badge = document.createElement('span');
        badge.className = 'queue-badge queue-badge--warn';
        badge.textContent = 'Tanpa foto';
        badges.append(badge);
      }
      if (page.dialogs && page.dialogs.length) {
        const badge = document.createElement('span');
        badge.className = 'queue-badge';
        badge.textContent = page.dialogs.length + ' dialog';
        badges.append(badge);
      }
      const num = normalizePageNumberText(page.pageNumber, index + 1);
      const buttons = li.querySelectorAll('button[data-act]');
      buttons.forEach((btn) => {
        const act = btn.dataset.act;
        if (act === 'edit') btn.setAttribute('aria-label', 'Edit halaman ' + num);
        if (act === 'export') btn.setAttribute('aria-label', 'Unduh halaman ' + num + ' sebagai ' + formatLabel);
        if (act === 'up') {
          btn.setAttribute('aria-label', 'Naikkan halaman ' + num);
          btn.disabled = index === 0;
        }
        if (act === 'down') {
          btn.setAttribute('aria-label', 'Turunkan halaman ' + num);
          btn.disabled = index === count - 1;
        }
        if (act === 'delete') btn.setAttribute('aria-label', 'Hapus halaman ' + num + ' dari antrean');
      });

      els.queueList.append(li);
    });

    updatePageNumberWarning();
    if (count > 0) paintQueueThumbs(++queueRenderToken);
  }

  async function paintQueueThumbs(token) {
    for (let i = 0; i < state.pages.length; i++) {
      if (token !== queueRenderToken) return;
      const page = state.pages[i];
      const li = els.queueList.children[i];
      const canvas = li ? li.querySelector('canvas') : null;
      const tpl = state.templates.get(page.templateId);
      if (!canvas || !tpl || !tpl.img) continue;
      let photoImg = page._photoImg || null;
      if (!photoImg && page.photo && page.photo.blob instanceof Blob) {
        try {
          photoImg = await loadImageFromBlob(page.photo.blob);
          page._photoImg = photoImg;
        } catch (error) { photoImg = null; }
      }
      if (token !== queueRenderToken) return;
      const W = tpl.width;
      const H = tpl.height;
      const tw = 360;
      canvas.width = tw;
      canvas.height = Math.max(1, Math.round(tw * H / W));
      const ctx = canvas.getContext('2d');
      ctx.setTransform(tw / W, 0, 0, tw / W, 0, 0);
      const result = R.renderPage(ctx, applyGlobalStyle(page), tpl.img, photoImg, W, H, state.photoFrame);
      const badges = li.querySelector('.queue-badges');
      if (badges) {
        badges.querySelectorAll('.queue-badge--overflow').forEach((node) => node.remove());
        if (result && result.overflow) {
          const badge = document.createElement('span');
          badge.className = 'queue-badge queue-badge--warn queue-badge--overflow';
          badge.textContent = 'Teks melebihi area';
          badges.prepend(badge);
        }
      }
    }
  }

  // ---------- Tambah ke antrean ----------
  function readPageNumberInput() {
    const raw = String(els.pageNumberInput.value).trim();
    if (!/^\d+$/.test(raw)) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1 || n > 999) return null;
    return padNumber(Math.round(n));
  }

  async function addToQueue() {
    if (state.adding || state.exportingAll) return;
    if (!state.template) {
      showToast('Unggah template terlebih dahulu sebelum menambah halaman.', 'error');
      return;
    }
    if (state.overflow) {
      showToast('Teks melewati area halaman. Perkecil teks sebelum menambah ke antrean.', 'error');
      return;
    }
    const numberText = readPageNumberInput();
    if (numberText === null) {
      showToast('Nomor halaman harus berupa angka 1 sampai 999.', 'error');
      els.pageNumberInput.focus();
      return;
    }
    const number = Number(numberText);
    if (state.pages.some((p) => Number(normalizePageNumberText(p.pageNumber, 1)) === number)) {
      updatePageNumberWarning();
      showToast('Nomor halaman ' + numberText + ' sudah ada di antrean. Gunakan nomor lain.', 'error');
      els.pageNumberInput.focus();
      els.pageNumberInput.select();
      return;
    }

    state.adding = true;
    state.pageNumber = numberText;
    els.addToQueueBtn.classList.add('is-busy');
    updateReadiness();

    const snapshot = buildPageFromState();
    snapshot.pageNumber = numberText;
    const id = 'page-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    const record = {
      id,
      order: state.pages.length,
      createdAt: Date.now(),
      templateId: snapshot.templateId,
      header: snapshot.header,
      photo: snapshot.photo,
      photoView: snapshot.photoView,
      pageMode: snapshot.pageMode,
      fullPhotoFill: snapshot.fullPhotoFill,
      fullPhotoBg: snapshot.fullPhotoBg,
      noPhoto: snapshot.noPhoto === true,
      bottomNarration: snapshot.bottomNarration,
      narration: snapshot.narration,
      dialogs: snapshot.dialogs,
      pageNumber: snapshot.pageNumber,
      settings: snapshot.settings
    };
    const runtime = { ...record, _templateImg: state.template.img, _photoImg: state.photo ? state.photo.img : null };

    let stored = false;
    if (db) {
      try {
        await dbPut('pages', record);
        stored = true;
      } catch (error) {
        console.warn('Halaman gagal disimpan permanen', error);
      }
    }
    state.pages.push(runtime);

    // Reset isi halaman. Header (label, judul, warna, ukuran) TIDAK dihapus.
    revokePhotoUrl(state.photo);
    state.photo = null;
    state.photoView = { zoom: 1, offX: 0, offY: 0 };
    state.narration = '';
    // Narasi bawah: teks dibersihkan, pengaturan font/ukuran/warna/posisi tetap tersimpan.
    state.bottomNarrationText = '';
    state.dialogs = [emptyDialog()];
    state.header.show = true;
    state.pageNumber = computeNextPageNumber(numberText);

    syncHeaderControls();
    syncTextControls();
    syncPhotoUI();
    renderDialogs();
    renderQueue();
    await saveDraftNow();
    state.adding = false;
    els.addToQueueBtn.classList.remove('is-busy');
    scheduleRedraw();

    if (stored) showToast('Halaman ' + numberText + ' ditambahkan ke antrean.');
    else showToast('Halaman ' + numberText + ' masuk antrean, tetapi gagal disimpan permanen di browser.', 'error');
  }

  // ---------- Aksi antrean ----------
  async function moveQueuePage(id, direction) {
    if (state.exportingAll) return;
    const index = state.pages.findIndex((p) => p.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= state.pages.length) return;
    const temp = state.pages[index];
    state.pages[index] = state.pages[target];
    state.pages[target] = temp;
    await persistQueueOrder();
    renderQueue();
  }

  async function deleteQueuePage(id) {
    if (state.exportingAll) return;
    const page = state.pages.find((p) => p.id === id);
    if (!page) return;
    const num = normalizePageNumberText(page.pageNumber, 1);
    const ok = await askConfirm({
      title: 'Hapus halaman ' + num + '?',
      message: 'Halaman ini akan dihapus dari antrean. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: 'Hapus halaman'
    });
    if (!ok) return;
    state.pages = state.pages.filter((p) => p.id !== id);
    try { await dbDelete('pages', id); } catch (error) { console.warn(error); }
    await persistQueueOrder();
    await cleanupTemplates();
    renderQueue();
    showToast('Halaman ' + num + ' dihapus dari antrean.');
  }

  async function clearQueue() {
    if (state.exportingAll || !state.pages.length) return;
    const count = state.pages.length;
    const ok = await askConfirm({
      title: 'Kosongkan antrean?',
      message: 'Semua ' + count + ' halaman di antrean akan dihapus. Template dan isian di editor tidak ikut terhapus.',
      confirmLabel: 'Kosongkan antrean'
    });
    if (!ok) return;
    const ids = state.pages.map((p) => p.id);
    state.pages = [];
    for (const id of ids) {
      try { await dbDelete('pages', id); } catch (error) { console.warn(error); }
    }
    await cleanupTemplates();
    renderQueue();
    showToast(count + ' halaman dihapus dari antrean.');
  }

  function scrollToEditor() {
    if (!els.editorCol) return;
    const desktop = window.matchMedia('(min-width: 1000px)').matches;
    if (!desktop) {
      els.editorCol.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const y = els.editorCol.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  async function editQueuePage(id) {
    if (state.exportingAll) return;
    const page = state.pages.find((p) => p.id === id);
    if (!page) return;
    const tpl = state.templates.get(page.templateId);
    if (!tpl || !tpl.img) {
      showToast('Template untuk halaman ini tidak ditemukan di penyimpanan.', 'error');
      return;
    }
    // Konfirmasi sebelum halaman keluar dari antrean, agar tidak salah edit.
    const num = normalizePageNumberText(page.pageNumber, 1);
    const ok = await askConfirm({
      title: 'Edit halaman ' + num + '?',
      message: 'Halaman ' + num + ' akan dipindahkan dari antrean ke editor. Setelah selesai mengedit, tambahkan lagi halaman ini ke antrean.',
      confirmLabel: 'Pindahkan ke editor'
    });
    if (!ok) return;

    let photoImg = page._photoImg || null;
    if (page.photo && page.photo.blob instanceof Blob) {
      if (!photoImg) {
        try { photoImg = await loadImageFromBlob(page.photo.blob); } catch (error) { photoImg = null; }
      }
    }

    // Pindahkan halaman dari antrean ke editor.
    state.pages = state.pages.filter((p) => p.id !== id);
    try { await dbDelete('pages', id); } catch (error) { console.warn(error); }
    await persistQueueOrder();

    // Template halaman menjadi template aktif agar hasil edit tetap konsisten.
    state.template = tpl;
    try { await kvSet('lastTemplateId', tpl.id); } catch (error) { console.warn(error); }

    // Header dan gaya tipografi bersifat global untuk episode ini; yang dimuat dari halaman
    // hanya toggle tampilkan header dan isi halaman (foto, narasi, dialog, nomor).
    state.header.show = page.header.show !== false;
    revokePhotoUrl(state.photo);
    state.photo = null;
    if (page.photo && page.photo.blob instanceof Blob && photoImg) {
      state.photo = createPhotoRuntime(page.photo.blob, page.photo.name, page.photo.type, photoImg);
    }
    state.photoView = sanitizePhotoView(page.photoView);
    state.pageMode = page.pageMode === 'full' ? 'full' : 'standard';
    state.settings.pageMode = state.pageMode;
    state.settings.fullPhotoFill = page.fullPhotoFill === 'fit' ? 'fit' : 'fill';
    state.settings.fullPhotoBg = page.fullPhotoBg === 'white' ? 'white' : 'black';
    const loadedNarration = sanitizeBottomNarration(page.bottomNarration);
    state.bottomNarrationText = loadedNarration.text;
    state.settings.bottomNarrationEnabled = loadedNarration.enabled;
    state.settings.bottomNarrationFont = loadedNarration.font;
    state.settings.bottomNarrationSize = loadedNarration.size;
    state.settings.bottomNarrationColor = loadedNarration.color;
    state.settings.bottomNarrationAlign = loadedNarration.align;
    state.settings.bottomNarrationItalic = loadedNarration.italic;
    state.settings.bottomNarrationPosition = loadedNarration.position;
    saveSettings();
    state.narration = page.narration || '';
    state.dialogs = page.dialogs && page.dialogs.length
      ? page.dialogs.map((d) => ({ name: d.name || '', text: d.text || '' }))
      : [emptyDialog()];
    state.pageNumber = normalizePageNumberText(page.pageNumber, 1);

    applySettingsToControls();
    syncHeaderControls();
    syncTextControls();
    syncPhotoUI();
    renderDialogs();
    syncTemplateUI();
    syncPhotoUI();
    syncPageModeControls();
    await cleanupTemplates();
    await saveDraftNow();
    renderQueue();
    scheduleRedraw();
    showToast('Halaman ' + normalizePageNumberText(page.pageNumber, 1) + ' dipindahkan ke editor.');
    scrollToEditor();
  }

  // ---------- Ekspor ----------
  async function renderPageBlob(page, templateRecord, photoImg) {
    const targetSize = exportResolutionSize();
    const W = targetSize ? targetSize.width : templateRecord.width;
    const H = targetSize ? targetSize.height : templateRecord.height;
    const fontLoads = [loadFont(page.settings.font)];
    if (page.bottomNarration && page.bottomNarration.enabled && page.bottomNarration.text && page.bottomNarration.text.trim()) {
      fontLoads.push(loadFont(page.bottomNarration.font));
    }
    await Promise.all(fontLoads);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const result = R.renderPage(ctx, page, templateRecord.img, photoImg, W, H, state.photoFrame);
    if (result.overflow) throw new Error('Halaman ' + normalizePageNumberText(page.pageNumber, 1) + ': teks melewati area halaman.');
    const format = exportFormatMeta(state.settings.exportFormat);
    return new Promise((resolve, reject) => {
      const handleBlob = (blob) => {
        if (!blob) {
          reject(new Error('Gagal membuat file ' + format.label + '.'));
          return;
        }
        if (blob.type && blob.type !== format.mime) {
          reject(new Error('Browser tidak mendukung ekspor ' + format.label + '. Pilih format lain.'));
          return;
        }
        resolve(blob);
      };
      if (format.quality) canvas.toBlob(handleBlob, format.mime, format.quality);
      else canvas.toBlob(handleBlob, format.mime);
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (error) { /* abaikan */ } }, 10000);
  }

  function pageFileName(page, fallbackNumber) {
    const num = normalizePageNumberText(page.pageNumber, fallbackNumber || 1);
    const base = sanitizeExportFileName(state.settings.exportFileName);
    const ext = exportFormatMeta(state.settings.exportFormat).ext;
    return base + '_' + num + '.' + ext;
  }

  async function exportCurrentPage() {
    if (state.exportingCurrent || state.exportingAll) return;
    if (!state.template) {
      showToast('Unggah template terlebih dahulu.', 'error');
      return;
    }
    if (state.overflow) {
      showToast('Teks melewati area halaman. Perkecil teks sebelum mengunduh.', 'error');
      return;
    }
    state.exportingCurrent = true;
    setButtonLabel(els.exportCurrentBtn, 'download', 'Menyiapkan…');
    updateReadiness();
    try {
      const page = buildPageFromState();
      page.pageNumber = normalizePageNumberText(els.pageNumberInput.value, 1);
      const blob = await renderPageBlob(page, state.template, state.photo ? state.photo.img : null);
      downloadBlob(blob, pageFileName(page, 1));
      showToast(exportFormatMeta(state.settings.exportFormat).label + ' halaman berhasil diunduh.');
    } catch (error) {
      console.warn(error);
      showToast(error && error.message ? error.message : 'Gagal mengekspor halaman.', 'error');
    } finally {
      state.exportingCurrent = false;
      updateExportCurrentLabel();
      updateReadiness();
    }
  }

  async function exportQueuePage(id, btn) {
    if (state.exportingAll) return;
    const page = state.pages.find((p) => p.id === id);
    if (!page) return;
    const tpl = state.templates.get(page.templateId);
    if (!tpl || !tpl.img) {
      showToast('Template halaman tidak ditemukan.', 'error');
      return;
    }
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = '…';
    try {
      let photoImg = page._photoImg || null;
      if (page.photo && page.photo.blob instanceof Blob && !photoImg) {
        photoImg = await loadImageFromBlob(page.photo.blob);
        page._photoImg = photoImg;
      }
      const livePage = applyGlobalStyle(page);
      const blob = await renderPageBlob(livePage, tpl, photoImg);
      downloadBlob(blob, pageFileName(livePage, 1));
      showToast(exportFormatMeta(state.settings.exportFormat).label + ' halaman ' + normalizePageNumberText(livePage.pageNumber, 1) + ' berhasil diunduh.');
    } catch (error) {
      console.warn(error);
      showToast(error && error.message ? error.message : 'Gagal mengekspor halaman.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }

  async function exportAllPages() {
    if (state.exportingAll || !state.pages.length) return;
    state.exportingAll = true;
    els.exportAllBtn.disabled = true;
    updateReadiness();
    const total = state.pages.length;
    try {
      const files = [];
      for (let i = 0; i < total; i++) {
        const page = state.pages[i];
        setButtonLabel(els.exportAllBtn, 'archive', 'Mengekspor ' + (i + 1) + '/' + total + '…');
        const tpl = state.templates.get(page.templateId);
        if (!tpl || !tpl.img) throw new Error('Template halaman ' + (i + 1) + ' tidak ditemukan.');
        let photoImg = page._photoImg || null;
        if (page.photo && page.photo.blob instanceof Blob && !photoImg) {
          try {
            photoImg = await loadImageFromBlob(page.photo.blob);
            page._photoImg = photoImg;
          } catch (error) {
            throw new Error('Foto halaman ' + normalizePageNumberText(page.pageNumber, i + 1) + ' tidak dapat dibaca.');
          }
        }
        const livePage = applyGlobalStyle(page);
        const blob = await renderPageBlob(livePage, tpl, photoImg);
        files.push({ name: pageFileName(livePage, i + 1), blob });
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      setButtonLabel(els.exportAllBtn, 'archive', 'Merakit ZIP…');
      const zipBlob = await Z.buildZipBlob(files);
      const zipName = sanitizeExportFileName(state.settings.exportFileName) + '.zip';
      downloadBlob(zipBlob, zipName);
      showToast(total + ' halaman diekspor sebagai ZIP (' + exportFormatMeta(state.settings.exportFormat).label + ').');
    } catch (error) {
      console.warn(error);
      showToast(error && error.message ? error.message : 'Gagal mengekspor antrean.', 'error');
    } finally {
      state.exportingAll = false;
      setButtonLabel(els.exportAllBtn, 'archive', 'Ekspor Semua (.zip)');
      els.exportAllBtn.disabled = state.pages.length === 0;
      updateReadiness();
    }
  }

  // ---------- Mode ketik & tinggi viewport HP ----------
  function setupMobileViewport() {
    const vv = window.visualViewport;
    const apply = () => {
      if (window.innerWidth >= 1000) {
        document.documentElement.style.removeProperty('--app-height');
        return;
      }
      if (!vv) return;
      if (vv.scale && vv.scale > 1.02) return; // jangan ganggu saat pengguna memperbesar halaman
      document.documentElement.style.setProperty('--app-height', Math.round(vv.height) + 'px');
    };
    if (vv) {
      vv.addEventListener('resize', apply);
      vv.addEventListener('scroll', apply);
    }
    window.addEventListener('resize', apply);
    apply();
  }

  function setupEditingFieldMode() {
    const selector = '#editorCol input[type="text"], #editorCol input[type="number"], #editorCol textarea';
    const isTextField = (el) => !!(el && el.matches && el.matches(selector));
    els.editorCol.addEventListener('focusin', (event) => {
      if (isTextField(event.target)) document.body.classList.add('is-editing-field');
    });
    els.editorCol.addEventListener('focusout', () => {
      // Tunggu perpindahan fokus ke kolom teks lain sebelum pratinjau dibesarkan lagi.
      setTimeout(() => {
        const active = document.activeElement;
        // Biarkan pratinjau tetap ringkas saat pengguna langsung menggeser foto di pratinjau,
        // agar area foto tidak berubah ukuran di tengah gestur.
        if (active === els.photoHit) return;
        if (!isTextField(active)) document.body.classList.remove('is-editing-field');
      }, 0);
    });
  }

  // ---------- Pemasangan PWA & service worker ----------
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    const start = () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch((error) => console.warn('Service worker gagal didaftarkan', error));
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
  }

  function setupInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPromptEvent = event;
      if (els.installBtn) els.installBtn.hidden = false;
    });
    if (els.installBtn) {
      els.installBtn.addEventListener('click', async () => {
        if (!installPromptEvent) return;
        installPromptEvent.prompt();
        try { await installPromptEvent.userChoice; } catch (error) { /* abaikan */ }
        installPromptEvent = null;
        els.installBtn.hidden = true;
      });
    }
    window.addEventListener('appinstalled', () => {
      installPromptEvent = null;
      if (els.installBtn) els.installBtn.hidden = true;
      showToast('Jessie Page Builder terpasang di perangkat.');
    });
  }

  // ---------- Pengikatan event ----------
  function bindRange(rangeEl, valueEl, key, opts) {
    if (!rangeEl) return;
    const options = opts || {};
    rangeEl.addEventListener('input', () => {
      const raw = Number(rangeEl.value);
      state.settings[key] = options.scale ? raw * options.scale : raw;
      if (options.round) state.settings[key] = options.round(state.settings[key]);
      if (valueEl) valueEl.textContent = options.format(state.settings[key]);
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });
  }

  function bindNumberSetting(input, key, min, max) {
    if (!input) return;
    const normalizeInput = () => {
      const raw = String(input.value).trim();
      if (raw === '') {
        input.value = String(state.settings[key]);
        return false;
      }
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        input.value = String(state.settings[key]);
        return false;
      }
      const value = Math.round(clamp(n, min, max));
      if (value !== Math.round(n)) showToast('Nilai disesuaikan ke batas ' + min + '–' + max + '.', 'error');
      state.settings[key] = value;
      input.value = String(value);
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
      return true;
    };
    input.addEventListener('input', () => {
      const raw = String(input.value).trim();
      if (raw === '') return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      state.settings[key] = Math.round(clamp(n, min, max));
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });
    input.addEventListener('blur', normalizeInput);
    input.addEventListener('change', normalizeInput);
  }

  function bindHeaderColor(input, hexEl, key) {
    if (!input) return;
    input.addEventListener('input', () => {
      state.settings[key] = normalizeHex(input.value, DEFAULT_SETTINGS[key]);
      if (hexEl) hexEl.textContent = state.settings[key];
      const swatch = input.closest('.color-swatch');
      if (swatch) swatch.style.setProperty('--swatch', state.settings[key]);
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });
  }

  function bindEvents() {
    // Template
    els.templateInput.addEventListener('change', async () => {
      const file = els.templateInput.files && els.templateInput.files[0];
      els.templateInput.value = '';
      if (file) await handleTemplateFile(file);
    });
    if (els.builtinNoPhotoBtn) els.builtinNoPhotoBtn.addEventListener('click', useBuiltinNoPhotoTemplate);
    if (els.previewOpenBtn) els.previewOpenBtn.addEventListener('click', openPreviewModal);
    if (els.previewCloseBtn) els.previewCloseBtn.addEventListener('click', closePreviewModal);
    if (els.previewDialog) {
      els.previewDialog.addEventListener('click', (event) => {
        if (event.target === els.previewDialog) closePreviewModal();
      });
    }
    els.replaceTemplateBtn.addEventListener('click', openTemplatePicker);
    els.emptyUploadBtn.addEventListener('click', openTemplatePicker);
    els.templateDropzone.addEventListener('click', openTemplatePicker);
    els.templateDropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openTemplatePicker();
      }
    });

    let dragDepth = 0;
    const hasFiles = (event) => {
      const dt = event.dataTransfer;
      if (!dt || !dt.types) return false;
      return Array.from(dt.types).includes('Files');
    };
    els.templateArea.addEventListener('dragenter', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth++;
      els.templateArea.classList.add('is-dragging');
    });
    els.templateArea.addEventListener('dragover', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    });
    els.templateArea.addEventListener('dragleave', (event) => {
      if (!hasFiles(event)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.templateArea.classList.remove('is-dragging');
    });
    els.templateArea.addEventListener('drop', async (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = 0;
      els.templateArea.classList.remove('is-dragging');
      const file = event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) await handleTemplateFile(file);
    });

    // Header
    els.headerLabelInput.addEventListener('input', () => {
      state.header.label = els.headerLabelInput.value;
      queueDraftSave();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(true);
    });
    els.headerTitleInput.addEventListener('input', () => {
      state.header.title = els.headerTitleInput.value;
      queueDraftSave();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });
    els.showHeaderToggle.addEventListener('change', () => {
      state.header.show = els.showHeaderToggle.checked;
      queueDraftSave();
      scheduleRedraw();
    });
    bindHeaderColor(els.headerLabelColor, els.headerLabelColorHex, 'headerLabelColor');
    bindHeaderColor(els.headerTitleColor, els.headerTitleColorHex, 'headerTitleColor');
    bindNumberSetting(els.headerLabelSizeInput, 'headerLabelSize', 1, 50);
    bindNumberSetting(els.headerTitleSizeInput, 'headerTitleSize', 50, 100);

    // Foto
    els.photoInput.addEventListener('change', async () => {
      const file = els.photoInput.files && els.photoInput.files[0];
      els.photoInput.value = '';
      if (file) await handlePhotoFile(file);
    });
    els.photoDropzone.addEventListener('click', openPhotoPicker);
    els.photoDropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openPhotoPicker();
      }
    });
    els.photoGuideBtn.addEventListener('click', openPhotoPicker);
    els.replacePhotoBtn.addEventListener('click', openPhotoPicker);
    els.removePhotoBtn.addEventListener('click', clearPhoto);
    els.zoomOutBtn.addEventListener('click', () => setPhotoZoom(state.photoView.zoom / 1.12));
    els.zoomInBtn.addEventListener('click', () => setPhotoZoom(state.photoView.zoom * 1.12));
    els.zoomSlider.addEventListener('input', () => setPhotoZoom(Number(els.zoomSlider.value) / 100));
    els.resetPhotoBtn.addEventListener('click', resetPhotoView);

    els.photoHit.addEventListener('pointerdown', onPhotoPointerDown);
    els.photoHit.addEventListener('pointermove', onPhotoPointerMove);
    els.photoHit.addEventListener('pointerup', onPhotoPointerEnd);
    els.photoHit.addEventListener('pointercancel', onPhotoPointerEnd);
    els.photoHit.addEventListener('lostpointercapture', onPhotoPointerEnd);
    els.photoHit.addEventListener('wheel', onPhotoWheel, { passive: false });
    els.photoHit.addEventListener('keydown', onPhotoKeyDown);
    els.photoHit.addEventListener('contextmenu', (event) => event.preventDefault());

    // Teks
    els.narrationInput.addEventListener('input', () => {
      state.narration = els.narrationInput.value;
      queueDraftSave();
      scheduleRedraw();
    });
    els.pageNumberInput.addEventListener('input', () => {
      const raw = els.pageNumberInput.value.trim();
      if (raw === '') {
        state.pageNumber = '';
        updatePageNumberWarning();
        queueDraftSave();
        scheduleRedraw();
        return;
      }
      const digits = raw.replace(/\D/g, '');
      if (digits === '') return;
      const text = normalizePageNumberText(digits, 1);
      state.pageNumber = text;
      els.pageNumberInput.value = text;
      updatePageNumberWarning();
      queueDraftSave();
      scheduleRedraw();
    });
    els.pageNumberInput.addEventListener('blur', () => {
      const raw = els.pageNumberInput.value.trim().replace(/\D/g, '');
      const text = normalizePageNumberText(raw || state.pageNumber || 1, 1);
      state.pageNumber = text;
      els.pageNumberInput.value = text;
      updatePageNumberWarning();
      queueDraftSave();
      scheduleRedraw();
    });
    if (els.pageNumberMinusBtn) els.pageNumberMinusBtn.addEventListener('click', () => stepPageNumber(-1));
    if (els.pageNumberPlusBtn) els.pageNumberPlusBtn.addEventListener('click', () => stepPageNumber(1));

    // Kalibrasi area foto
    if (els.calibrationToggleBtn && els.calibrationPanel) {
      els.calibrationToggleBtn.addEventListener('click', () => {
        const open = els.calibrationPanel.hidden;
        els.calibrationPanel.hidden = !open;
        els.calibrationToggleBtn.setAttribute('aria-expanded', String(open));
      });
    }
    [['calX', 'x'], ['calY', 'y'], ['calW', 'w'], ['calH', 'h']].forEach((item) => {
      const slider = els[item[0]];
      if (!slider) return;
      slider.addEventListener('input', () => {
        const next = { ...state.photoFrame };
        next[item[1]] = Number(slider.value);
        state.photoFrame = sanitizePhotoFrame(next);
        savePhotoFrame();
        syncCalibrationUI();
        scheduleRedraw();
        scheduleGlobalStyleRefresh(false);
      });
    });
    if (els.resetCalibrationBtn) {
      els.resetCalibrationBtn.addEventListener('click', () => {
        state.photoFrame = { ...DEFAULT_PHOTO_FRAME };
        savePhotoFrame();
        syncCalibrationUI();
        scheduleRedraw();
        scheduleGlobalStyleRefresh(false);
        showToast('Kalibrasi area foto direset.');
      });
    }

    // Dialog
    els.addDialogBtn.addEventListener('click', () => {
      state.dialogs.push(emptyDialog());
      renderDialogs();
      queueDraftSave();
      const names = els.dialogList.querySelectorAll('input[data-field="name"]');
      if (names.length) names[names.length - 1].focus();
    });
    els.dialogList.addEventListener('input', (event) => {
      const target = event.target.closest('[data-field]');
      if (!target) return;
      const index = Number(target.dataset.index);
      const dialog = state.dialogs[index];
      if (!dialog) return;
      const field = target.dataset.field;
      if (field === 'name' || field === 'text') {
        dialog[field] = target.value;
        queueDraftSave();
        scheduleRedraw();
      }
    });
    els.dialogList.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action="remove-dialog"]');
      if (!btn) return;
      const index = Number(btn.dataset.index);
      if (!Number.isInteger(index) || index < 0 || index >= state.dialogs.length) return;
      state.dialogs.splice(index, 1);
      renderDialogs();
      queueDraftSave();
      scheduleRedraw();
      els.addDialogBtn.focus();
    });

    // Tipografi
    els.fontSelect.addEventListener('change', () => {
      state.settings.font = els.fontSelect.value;
      els.fontSample.style.fontFamily = '"' + state.settings.font + '", Georgia, serif';
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });
    bindNumberSetting(els.narrationSizeInput, 'narrationSize', 20, 50);
    bindNumberSetting(els.dialogSizeInput, 'dialogSize', 20, 50);
    if (els.lineHeightSelect) {
      els.lineHeightSelect.addEventListener('change', () => {
        const value = Number(els.lineHeightSelect.value);
        if (![1, 1.25, 1.5, 1.75, 2].includes(value)) {
          showToast('Pilih jarak baris yang tersedia.', 'error');
          els.lineHeightSelect.value = String(state.settings.lineHeight);
          return;
        }
        state.settings.lineHeight = value;
        saveSettings();
        scheduleRedraw();
        scheduleGlobalStyleRefresh(false);
      });
    }
    bindNumberSetting(els.pageNumberSizeInput, 'pageNumberSize', 20, 50);

    document.querySelectorAll('input[name="textColor"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.textColor = input.value.toUpperCase();
        syncChoiceClasses();
        saveSettings();
        scheduleRedraw();
        scheduleGlobalStyleRefresh(false);
      });
    });
    document.querySelectorAll('input[name="narrativeAlign"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.align = input.value === 'justify' ? 'justify' : 'left';
        syncChoiceClasses();
        saveSettings();
        scheduleRedraw();
        scheduleGlobalStyleRefresh(false);
      });
    });
    els.separatorToggle.addEventListener('change', () => {
      state.settings.separator = els.separatorToggle.checked;
      saveSettings();
      scheduleRedraw();
      scheduleGlobalStyleRefresh(false);
    });

    // Mode halaman & Full Photo
    document.querySelectorAll('input[name="pageMode"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.pageMode = input.value === 'full' ? 'full' : 'standard';
        state.settings.pageMode = state.pageMode;
        saveSettings();
        syncChoiceClasses();
        syncPageModeControls();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    document.querySelectorAll('input[name="fullPhotoFill"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.fullPhotoFill = input.value === 'fit' ? 'fit' : 'fill';
        state.photoView = { zoom: 1, offX: 0, offY: 0 };
        saveSettings();
        syncChoiceClasses();
        syncPageModeControls();
        syncZoomUI();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    document.querySelectorAll('input[name="fullPhotoBg"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.fullPhotoBg = input.value === 'white' ? 'white' : 'black';
        saveSettings();
        syncChoiceClasses();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    if (els.resetZoomBtn) els.resetZoomBtn.addEventListener('click', resetPhotoView);

    // Narasi bawah
    if (els.bottomNarrationToggle) {
      els.bottomNarrationToggle.addEventListener('change', () => {
        state.settings.bottomNarrationEnabled = els.bottomNarrationToggle.checked;
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    }
    if (els.bottomNarrationInput) {
      els.bottomNarrationInput.addEventListener('input', () => {
        state.bottomNarrationText = els.bottomNarrationInput.value;
        queueDraftSave();
        scheduleRedraw();
      });
    }
    document.querySelectorAll('input[name="bottomNarrationPosition"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.bottomNarrationPosition = ['left', 'center', 'right'].includes(input.value) ? input.value : 'right';
        syncChoiceClasses();
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    if (els.bottomNarrationFont) {
      els.bottomNarrationFont.addEventListener('change', () => {
        state.settings.bottomNarrationFont = BOTTOM_NARRATION_FONTS.includes(els.bottomNarrationFont.value)
          ? els.bottomNarrationFont.value : 'EB Garamond';
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    }
    if (els.bottomNarrationSize) {
      els.bottomNarrationSize.addEventListener('input', () => {
        state.settings.bottomNarrationSize = Math.round(clampNumber(els.bottomNarrationSize.value, 32, 72, 32));
        if (els.bottomNarrationSizeVal) els.bottomNarrationSizeVal.textContent = state.settings.bottomNarrationSize + ' px';
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    }
    document.querySelectorAll('input[name="bottomNarrationAlign"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.bottomNarrationAlign = input.value === 'justify' ? 'justify' : 'right';
        syncChoiceClasses();
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    document.querySelectorAll('input[name="bottomNarrationColor"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.settings.bottomNarrationColor = input.value === 'burgundy' ? 'burgundy' : 'black';
        syncChoiceClasses();
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    });
    if (els.bottomNarrationItalic) {
      els.bottomNarrationItalic.addEventListener('change', () => {
        state.settings.bottomNarrationItalic = els.bottomNarrationItalic.checked;
        saveSettings();
        queueDraftSave();
        scheduleRedraw();
      });
    }

    // Tambah & ekspor
    els.addToQueueBtn.addEventListener('click', addToQueue);
    els.exportCurrentBtn.addEventListener('click', exportCurrentPage);
    els.exportAllBtn.addEventListener('click', exportAllPages);
    els.clearQueueBtn.addEventListener('click', clearQueue);
    els.exportFormat.addEventListener('change', () => {
      state.settings.exportFormat = EXPORT_FORMATS[els.exportFormat.value] ? els.exportFormat.value : 'png';
      saveSettings();
      updateExportCurrentLabel();
      renderQueue();
    });
    els.exportFileName.addEventListener('input', () => {
      state.settings.exportFileName = els.exportFileName.value;
      saveSettings();
    });
    els.exportFileName.addEventListener('blur', () => {
      const clean = sanitizeExportFileName(els.exportFileName.value);
      state.settings.exportFileName = clean;
      els.exportFileName.value = clean;
      saveSettings();
    });
    if (els.exportResolution) {
      els.exportResolution.addEventListener('change', () => {
        if (!['2500x3125', '2400x3000', '2000x2500'].includes(els.exportResolution.value)) {
          showToast('Pilih resolusi yang tersedia.', 'error');
          els.exportResolution.value = state.settings.exportResolution;
          return;
        }
        state.settings.exportResolution = els.exportResolution.value;
        saveSettings();
      });
    }
    if (els.restoreTemplateBtn) {
      els.restoreTemplateBtn.addEventListener('click', restorePreviousSettings);
    }
    els.queueChip.addEventListener('click', (event) => {
      event.preventDefault();
      const target = document.getElementById('antrean');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    els.queueList.addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-act]');
      if (!btn) return;
      const li = btn.closest('.queue-item');
      if (!li) return;
      const id = li.dataset.id;
      const act = btn.dataset.act;
      if (act === 'edit') await editQueuePage(id);
      else if (act === 'export') await exportQueuePage(id, btn);
      else if (act === 'up') await moveQueuePage(id, -1);
      else if (act === 'down') await moveQueuePage(id, 1);
      else if (act === 'delete') await deleteQueuePage(id);
    });

    // Modal backdrop
    els.confirmDialog.addEventListener('click', (event) => {
      if (event.target === els.confirmDialog) els.confirmDialog.close('cancel');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && state.initialized && draftDirty) flushDraft();
    });
  }

  // ---------- Inisialisasi ----------
  async function init() {
    cacheElements();
    state.settings = loadSettings();
    state.pageMode = state.settings.pageMode === 'full' ? 'full' : 'standard';
    state.photoFrame = loadPhotoFrame();
    state.dialogs = [emptyDialog()];
    applySettingsToControls();
    syncCalibrationUI();
    syncHeaderControls();
    syncTextControls();
    renderDialogs();
    syncTemplateUI();
    syncRestoreButton();
    syncPhotoUI();
    bindEvents();
    scheduleRedraw();

    try {
      await ensureDb();
    } catch (error) {
      console.warn('IndexedDB tidak tersedia', error);
      db = null;
      storageError = true;
    }

    let restored = false;
    if (!db) {
      try {
        const raw = localStorage.getItem('jessie.previousSettings.v1');
        state.previousSettings = raw ? sanitizeSettings(JSON.parse(raw)) : { ...state.settings };
      } catch (error) {
        state.previousSettings = { ...state.settings };
      }
    }
    if (db) {
      try {
        await hydrateStoredData();
      } catch (error) {
        console.warn('Data tersimpan gagal dimuat', error);
      }
      try {
        const prevId = await kvGet('previousTemplateId');
        if (prevId) state.previousTemplateId = prevId;
        const prevSettings = await kvGet('previousSettings');
        if (prevSettings) state.previousSettings = sanitizeSettings(prevSettings);
        else state.previousSettings = { ...state.settings };
        if (!prevSettings) {
          try { await kvSet('previousSettings', state.previousSettings); } catch (error) { console.warn(error); }
        }
      } catch (error) {
        console.warn('Versi sebelumnya gagal dimuat', error);
      }
      try {
        const draft = await kvGet('draft');
        restored = await restoreDraft(draft);
      } catch (error) {
        console.warn('Draf gagal dimuat', error);
      }
    }

    if (!restored) {
      state.dialogs = [emptyDialog()];
      state.pageNumber = computeNextPageNumber(0);
    }

    state.initialized = true;
    applySettingsToControls();
    syncHeaderControls();
    syncTextControls();
    syncPhotoUI();
    renderDialogs();
    syncTemplateUI();
    syncRestoreButton();
    renderQueue();
    scheduleRedraw();

    setSaveIndicator(storageError ? 'error' : 'ready');
    if (storageError) {
      showToast('Penyimpanan browser tidak tersedia. Data hanya bertahan selama tab ini terbuka.', 'error');
    }

    setupMobileViewport();
    setupEditingFieldMode();
    registerServiceWorker();
    setupInstallPrompt();

    // Pastikan font utama selesai dimuat sebelum menggambar ulang dengan ukuran akhir.
    await loadFont(state.settings.font);
    scheduleRedraw();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
