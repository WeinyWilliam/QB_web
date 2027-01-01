// ==========================================================
// Full-Length Tests Gallery (External Links: Drive, Facebook, etc.)
// ==========================================================

import { state, isDevMode, saveConfig, getSubject } from '../store.js';
import { $, esc, openModal, closeModal, confirmDialog, readImageFile, uid, toast, subjectBgStyle } from '../utils.js';

export function renderFullLengthTests(container, rerender) {
  const dev = isDevMode();
  const list = state.config.fullTests || [];

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-slate-900">📝 Full-Length Tests</h1>
          <p class="text-sm text-slate-500 mt-0.5">Bộ sưu tập link đề thi đầy đủ (Google Drive, Facebook, PDF...).</p>
        </div>
        ${dev ? `<button id="btn-add-ft" class="btn btn-primary">＋ Đăng đề thi</button>` : ''}
      </div>

      ${list.length ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          ${list.map((t) => {
            const s = getSubject(t.subjectId);
            const coverStyle = t.cover
              ? `background: linear-gradient(180deg, rgba(15,23,42,0.12), rgba(15,23,42,0.72)), url('${t.cover}') center/cover;`
              : subjectBgStyle(s);
            return `
              <a href="${esc(t.url)}" target="_blank" rel="noopener" class="card overflow-hidden flex flex-col hover:shadow-md transition no-underline group">
                <div class="h-36 p-4 flex flex-col justify-between text-white" style="${coverStyle}">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold bg-black/30 backdrop-blur-sm px-2.5 py-0.5 rounded-full">${esc(s.e)} ${esc(s.n)}</span>
                    ${dev ? `
                      <div class="flex gap-1" onclick="event.preventDefault(); event.stopPropagation();">
                        <button class="bg-black/35 hover:bg-black/55 text-white text-xs px-2 py-1 rounded-lg cursor-pointer" data-edit-ft="${esc(t.id)}">✏️</button>
                        <button class="bg-black/35 hover:bg-rose-600 text-white text-xs px-2 py-1 rounded-lg cursor-pointer" data-del-ft="${esc(t.id)}">🗑</button>
                      </div>
                    ` : ''}
                  </div>
                  <div class="text-3xl">${esc(t.icon || '📑')}</div>
                </div>
                <div class="p-4 flex-1 flex flex-col">
                  <h3 class="font-bold text-slate-900 group-hover:text-sky-700 transition">${esc(t.title)}</h3>
                  ${t.note ? `<p class="text-xs text-slate-500 mt-1 flex-1">${esc(t.note)}</p>` : `<div class="flex-1"></div>`}
                  <div class="mt-3 pt-3 border-t border-slate-100 text-xs font-semibold text-sky-700 flex items-center justify-between">
                    <span class="text-slate-400 truncate max-w-[180px]">${esc(t.source || 'Link ngoài')}</span>
                    <span>Mở đề ↗</span>
                  </div>
                </div>
              </a>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="card p-12 text-center text-slate-400">
          <div class="text-4xl mb-2">📝</div>
          Chưa có đề thi Full-Length nào được đăng.
        </div>
      `}
    </div>
  `;

  const openEditModal = (existing = null) => {
    const t = existing ? structuredClone(existing) : { id: uid('FT'), title: '', url: '', subjectId: state.config.subjects[0]?.id || '', source: 'Google Drive', icon: '📑', cover: '', note: '' };
    let draftCover = t.cover || '';
    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? '✏️ Sửa đề thi' : '＋ Đăng link đề thi mới'}</h3>
      <div class="space-y-3 mt-4">
        <div class="grid grid-cols-5 gap-2">
          <div>
            <label class="text-xs font-semibold text-slate-600">Icon</label>
            <input id="ft-icon" class="inp mt-1 text-center" value="${esc(t.icon || '📑')}" />
          </div>
          <div class="col-span-4">
            <label class="text-xs font-semibold text-slate-600">Tên đề thi</label>
            <input id="ft-title" class="inp mt-1" value="${esc(t.title)}" placeholder="VD: Đề thi thử số 1" />
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Link đề (Google Drive / Facebook / PDF)</label>
          <input id="ft-url" class="inp mt-1" value="${esc(t.url)}" placeholder="https://..." />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="text-xs font-semibold text-slate-600">Môn học</label>
            <select id="ft-subj" class="inp mt-1">
              ${state.config.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === t.subjectId ? 'selected' : ''}>${esc(s.e)} ${esc(s.n)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-600">Nguồn</label>
            <input id="ft-src" class="inp mt-1" value="${esc(t.source || '')}" placeholder="Google Drive / Facebook" />
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Ghi chú</label>
          <input id="ft-note" class="inp mt-1" value="${esc(t.note || '')}" />
        </div>
        <div class="flex flex-wrap gap-2 items-center">
          <label class="btn btn-outline btn-sm cursor-pointer">
            🖼️ Chọn ảnh nền
            <input id="ft-cover" type="file" accept="image/*" class="hidden" />
          </label>
          <button id="ft-clear" class="btn btn-soft-danger btn-sm">Bỏ ảnh (dùng mặc định)</button>
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="ft-cancel">Hủy</button>
        <button class="btn btn-primary" id="ft-save">Lưu</button>
      </div>
    `, 'max-w-md');

    $('#ft-cover', body).onchange = async (e) => {
      const f = e.target.files?.[0];
      if (f) { draftCover = await readImageFile(f, 900, 0.78); toast('Đã chọn ảnh nền ✓'); }
    };
    $('#ft-clear', body).onclick = () => { draftCover = ''; toast('Dùng ký hiệu mặc định'); };
    $('#ft-cancel', body).onclick = closeModal;
    $('#ft-save', body).onclick = async () => {
      const title = $('#ft-title', body).value.trim();
      const url = $('#ft-url', body).value.trim();
      if (!title || !url) return toast('Hãy nhập tên đề và link!', 'warn');
      const next = {
        id: t.id,
        title,
        url,
        icon: $('#ft-icon', body).value.trim() || '📑',
        subjectId: $('#ft-subj', body).value,
        source: $('#ft-src', body).value.trim(),
        note: $('#ft-note', body).value.trim(),
        cover: draftCover,
      };
      if (existing) {
        const idx = state.config.fullTests.findIndex((x) => x.id === t.id);
        if (idx >= 0) state.config.fullTests[idx] = next;
      } else {
        state.config.fullTests.push(next);
      }
      closeModal();
      await saveConfig('Update full-length tests');
      rerender();
    };
  };

  $('#btn-add-ft')?.addEventListener('click', () => openEditModal(null));
  container.querySelectorAll('[data-edit-ft]').forEach((b) => {
    b.onclick = () => {
      const item = state.config.fullTests.find((x) => x.id === b.dataset.editFt);
      if (item) openEditModal(item);
    };
  });
  container.querySelectorAll('[data-del-ft]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.delFt;
      confirmDialog('Xóa đề thi?', 'Link đề sẽ bị xóa khỏi danh sách.', 'Xóa', async () => {
        state.config.fullTests = state.config.fullTests.filter((x) => x.id !== id);
        await saveConfig('Delete full-length test');
        rerender();
      });
    };
  });
}
