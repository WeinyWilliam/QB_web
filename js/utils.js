// ==========================================================
// Shared Utilities (DOM, Formatting, Math, Images, Modals)
// ==========================================================

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  }[c]));

export const fmtText = (t) => esc(t).replace(/\n/g, '<br>');

export const uid = (prefix = '') => (prefix ? prefix + '_' : '') + Math.random().toString(36).slice(2, 10);

export const slugify = (s) => String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';

export const normAns = (a) => String(a ?? '').replace(/\s+/g, '').replace(',', '.').toLowerCase();

export const formatDateVN = (iso) => {
  if (!iso) return '';
  const d = iso.length === 10 ? iso : iso.slice(0, 10);
  const parts = d.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
};

export const daysUntil = (dateStr) => {
  if (!dateStr) return null;
  const target = new Date(dateStr.slice(0, 10) + 'T00:00:00');
  const today = new Date(new Date().toDateString());
  return Math.round((target - today) / 86400000);
};

export const formatDuration = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
};

export const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const renderMath = (el = document.body) => {
  if (typeof window.renderMathInElement !== 'function' || !el) return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
      ],
      throwOnError: false,
      ignoredTags: ['textarea', 'input', 'script', 'style', 'select', 'option'],
    });
  } catch (e) {
    console.warn('KaTeX render error:', e);
  }
};

// Render positioned images (prompt_images / explanation_images)
// Each image item can be a string URL or { src, caption, width, align, position, order }
export const normalizeImageItem = (item) => {
  if (typeof item === 'string') {
    return { id: uid('img'), src: item, caption: '', width: 70, align: 'center', position: 'after' };
  }
  return {
    id: item.id || uid('img'),
    src: item.src || '',
    caption: item.caption || '',
    width: Number(item.width) || 70,
    align: item.align || 'center', // left | center | right | float-left | float-right
    position: item.position || 'after', // before | after | inline
  };
};

export const renderImageBlock = (imgObj, resolveSrc = (s) => s) => {
  const im = normalizeImageItem(imgObj);
  if (!im.src) return '';
  const src = resolveSrc(im.src);
  const cls = im.align === 'float-left'
    ? 'img-block float-left'
    : im.align === 'float-right'
      ? 'img-block float-right'
      : `img-block align-${im.align || 'center'}`;
  const wStyle = `width: ${Math.min(100, Math.max(15, im.width))}%;`;
  return `
    <figure class="${cls}" style="${im.align.startsWith('float') ? wStyle : ''}">
      <img src="${esc(src)}" alt="${esc(im.caption || 'image')}" style="${!im.align.startsWith('float') ? wStyle : 'width:100%;'}" /> ${im.caption ? `<figcaption class="text-xs text-slate-500 mt-1 text-center">${esc(im.caption)}</figcaption>` : ''}
    </figure> `;
};

export const renderRichContent = (text, images = [], resolveSrc = (s) => s) => {
  const norm = (images || []).map(normalizeImageItem);
  const before = norm.filter((i) => i.position === 'before').map((i) => renderImageBlock(i, resolveSrc)).join('');
  const after = norm.filter((i) => i.position !== 'before').map((i) => renderImageBlock(i, resolveSrc)).join('');
  return `<div class="rich-flow">${before}<div class="leading-relaxed">${fmtText(text)}</div>${after}</div>`;
};

// Google Drive embed helper
export const toEmbedUrl = (url) => {
  if (!url) return '';
  const m1 = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
  if (m1) return `https://drive.google.com/file/d/${m1[1]}/preview`;
  const m2 = url.match(/drive\.google\.com\/open\?id=([^&#]+)/);
  if (m2) return `https://drive.google.com/file/d/${m2[1]}/preview`;
  const m3 = url.match(/docs\.google\.com\/document\/d\/([^/?#]+)/);
  if (m3) return `https://docs.google.com/document/d/${m3[1]}/preview`;
  const m4 = url.match(/docs\.google\.com\/presentation\/d\/([^/?#]+)/);
  if (m4) return `https://docs.google.com/presentation/d/${m4[1]}/preview`;
  const m5 = url.match(/docs\.google\.com\/spreadsheets\/d\/([^/?#]+)/);
  if (m5) return `https://docs.google.com/spreadsheets/d/${m5[1]}/preview`;
  return url;
};

// Compress image file to data URL for lightweight storage
export const readImageFile = (file, maxDim = 1200, quality = 0.82) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const downloadJson = (data, filename) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};

// Toast notification
export const toast = (msg, type = 'dark') => {
  const root = $('#toast-root');
  if (!root) return;
  const cls = type === 'success'
    ? 'bg-emerald-600 text-white'
    : type === 'error'
      ? 'bg-rose-600 text-white'
      : type === 'warn'
        ? 'bg-amber-500 text-white'
        : 'bg-slate-900 text-white';
  const el = document.createElement('div');
  el.className = `${cls} text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg pop-in pointer-events-auto max-w-md text-center`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s';
    setTimeout(() => el.remove(), 220);
  }, 3000);
};

// Modal system — close ONLY via X/Cancel button or Escape key (never outside click)
let modalEscBound = false;
export const openModal = (html, maxWidthClass = 'max-w-lg') => {
  const root = $('#modal-root');
  root.innerHTML = `
    <div class="bg-white rounded-2xl w-full ${maxWidthClass} max-h-[92vh] flex flex-col shadow-2xl pop-in overflow-hidden relative">
      <button type="button" id="modal-top-close" class="absolute top-3.5 right-4 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center font-bold cursor-pointer z-10" title="Đóng (Esc)">✕</button>
      <div class="overflow-y-auto p-6 pr-10 flex-1" id="modal-body">${html}</div>
    </div> `;
  root.classList.remove('hidden');
  root.classList.add('flex');
  root.onclick = null; // Prevent accidental close on backdrop click
  $('#modal-top-close', root).onclick = closeModal;
  if (!modalEscBound) {
    modalEscBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#modal-root')?.classList.contains('hidden')) {
        closeModal();
      }
    });
  }
  renderMath($('#modal-body'));
  return $('#modal-body');
};

export const closeModal = () => {
  const root = $('#modal-root');
  root.classList.add('hidden');
  root.classList.remove('flex');
  root.innerHTML = '';
};

export const confirmDialog = (title, message, okText = 'Xác nhận', onConfirm, danger = true) => {
  const body = openModal(`
    <h3 class="text-lg font-bold text-slate-900">${esc(title)}</h3>
    <p class="text-sm text-slate-600 mt-2 leading-relaxed">${esc(message)}</p>
    <div class="flex justify-end gap-2 mt-6">
      <button class="btn btn-outline" id="cf-cancel">Hủy</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="cf-ok">${esc(okText)}</button>
    </div> `, 'max-w-md');
  $('#cf-cancel', body).onclick = closeModal;
  $('#cf-ok', body).onclick = async () => {
    closeModal();
    if (onConfirm) await onConfirm();
  };
};

// Subject gradient helper (supports empty icon, no color, and adjustable bg opacity)
export const subjectBgStyle = (s) => {
  const noColor = !!s?.noColor;
  const c1 = s?.c1 || '#0ea5e9';
  const c2 = s?.c2 || '#2563eb';
  const op = s?.bgOpacity !== undefined ? Math.min(100, Math.max(0, Number(s.bgOpacity))) : 60;
  const alphaHex = Math.round((op / 100) * 255).toString(16).padStart(2, '0');
  if (s?.bg) {
    if (noColor) {
      return `background: linear-gradient(rgba(15,23,42,${(op / 100).toFixed(2)}), rgba(15,23,42,${(op / 100).toFixed(2)})), url('${s.bg}') center/cover no-repeat;`;
    }
    return `background: linear-gradient(135deg, ${c1}${alphaHex}, ${c2}${alphaHex}), url('${s.bg}') center/cover no-repeat;`;
  }
  if (noColor) {
    return `background: #334155;`;
  }
  return `background: linear-gradient(135deg, ${c1}, ${c2});`;
};
