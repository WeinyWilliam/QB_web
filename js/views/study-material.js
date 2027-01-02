// ==========================================================
// Study Material Gallery — In-page Viewer + Linked QB Items
// ==========================================================

import { state, isDevMode, saveConfig, getSubject, getAssignableTopics } from '../store.js';
import { $, esc, toEmbedUrl, openModal, closeModal, confirmDialog, readImageFile, uid, toast, subjectBgStyle } from '../utils.js';

export function renderStudyMaterial(container, rerender) {
  const dev = isDevMode();
  const list = state.config.materials || [];

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-slate-900"> Study Material</h1>
          <p class="text-sm text-slate-500 mt-0.5">Thư viện tài liệu học tập — bấm vào từng thẻ để xem trực tiếp trên web và luyện các câu hỏi liên quan.</p>
        </div> ${dev ? `<button id="btn-add-mat" class="btn btn-primary">＋ Đăng tài liệu</button>` : ''}
      </div> ${list.length ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"> ${list.map((m) => {
            const s = getSubject(m.subjectId);
            const coverStyle = m.cover
              ? `background: linear-gradient(180deg, rgba(15,23,42,0.1), rgba(15,23,42,0.65)), url('${m.cover}') center/cover;`
              : subjectBgStyle(s);
            const linkedCount = (m.linkedNodeIds?.length || 0) + (m.linkedQuestionIds?.length || 0);
            return `
              <div class="card overflow-hidden flex flex-col hover:shadow-md transition cursor-pointer group" data-open-mat="${esc(m.id)}">
                <div class="h-36 p-4 flex flex-col justify-between text-white relative" style="${coverStyle}">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold bg-black/30 backdrop-blur-sm px-2.5 py-0.5 rounded-full">${esc(s.e)} ${esc(s.n)}</span> ${dev ? `
                      <div class="flex gap-1" onclick="event.stopPropagation()">
                        <button class="bg-black/35 hover:bg-black/55 text-white text-xs px-2 py-1 rounded-lg cursor-pointer" data-edit-mat="${esc(m.id)}">Sửa</button>
                        <button class="bg-black/35 hover:bg-rose-600 text-white text-xs px-2 py-1 rounded-lg cursor-pointer" data-del-mat="${esc(m.id)}">Xóa</button>
                      </div> ` : ''}
                  </div>
                  <div class="text-3xl">${esc(m.icon || '')}</div>
                </div>
                <div class="p-4 flex-1 flex flex-col">
                  <h3 class="font-bold text-slate-900 group-hover:text-sky-700 transition">${esc(m.title)}</h3>
                  <p class="text-xs text-slate-500 mt-1 line-clamp-2 flex-1">${esc(m.description || '')}</p>
                  <div class="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
                    <span> ${linkedCount} liên kết QB</span>
                    <span class="font-semibold text-sky-700">Xem ngay →</span>
                  </div>
                </div>
              </div> `;
          }).join('')}
        </div> ` : `
        <div class="card p-12 text-center text-slate-400">
          <div class="text-4xl mb-2"></div> Chưa có tài liệu nào được đăng.
        </div> `}
    </div> `;

  // Open viewer modal
  const openViewer = (m) => {
    const embedUrl = toEmbedUrl(m.url);
    const linkedNodes = (m.linkedNodeIds || []).map((id) => state.config.nodes.find((n) => n.id === id)).filter(Boolean);
    const linkedQs = (m.linkedQuestionIds || []).map((id) => state.questions.find((q) => q.id === id)).filter(Boolean);

    const body = openModal(`
      <div class="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 mb-4">
        <div class="min-w-0">
          <h3 class="text-lg font-extrabold text-slate-900 truncate">${esc(m.icon || '')} ${esc(m.title)}</h3> ${m.description ? `<p class="text-xs text-slate-500 mt-0.5">${esc(m.description)}</p>` : ''}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">↗ Mở tab mới</a>
        </div>
      </div>

      <div class="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-[62vh] min-h-[380px]">
        <iframe src="${esc(embedUrl)}" class="w-full h-full border-0" allow="autoplay"></iframe>
      </div>

      <div class="mt-5 pt-4 border-t border-slate-200">
        <h4 class="text-sm font-extrabold text-slate-800 mb-3"> Luyện tập liên quan đến tài liệu này</h4> ${linkedNodes.length || linkedQs.length ? `
          <div class="flex flex-wrap gap-2"> ${linkedNodes.map((n) => `
              <a href="#/quiz/node/${esc(n.id)}" class="btn btn-outline btn-sm border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100" onclick="document.getElementById('modal-top-close')?.click()"> Chủ đề: ${esc(n.name)}
              </a> `).join('')}
            ${linkedQs.map((q) => `
              <a href="#/quiz/single/${esc(q.id)}" class="btn btn-outline btn-sm" onclick="document.getElementById('modal-top-close')?.click()"> Câu ${esc(q.id)}
              </a> `).join('')}
          </div> ` : `<p class="text-xs text-slate-400">Tài liệu này chưa gắn liên kết chủ đề hoặc câu hỏi.</p>`}
      </div> `, 'max-w-5xl');
  };

  // Dev: Add/Edit modal
  const openEditModal = (existing = null) => {
    const m = existing
      ? structuredClone(existing)
      : {
          id: uid('MAT'),
          title: '',
          url: '',
          description: '',
          subjectId: state.config.subjects[0]?.id || '',
          icon: '',
          cover: '',
          linkedNodeIds: [],
          linkedQuestionIds: [],
        };
    let draftCover = m.cover || '';
    const allNodes = getAssignableTopics();

    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? ' Chỉnh sửa tài liệu' : '＋ Đăng tài liệu mới'}</h3>
      <div class="space-y-3 mt-4">
        <div class="grid grid-cols-5 gap-2">
          <div>
            <label class="text-xs font-semibold text-slate-600">Icon</label>
            <input id="mt-icon" class="inp mt-1 text-center" value="${esc(m.icon || '')}" />
          </div>
          <div class="col-span-4">
            <label class="text-xs font-semibold text-slate-600">Tiêu đề tài liệu</label>
            <input id="mt-title" class="inp mt-1" value="${esc(m.title)}" placeholder="VD: Chuyên đề Hàm số 12" />
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Link tài liệu (Google Drive / PDF / Web)</label>
          <input id="mt-url" class="inp mt-1" value="${esc(m.url)}" placeholder="https://drive.google.com/file/d/.../view" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="text-xs font-semibold text-slate-600">Môn học</label>
            <select id="mt-subj" class="inp mt-1"> ${state.config.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === m.subjectId ? 'selected' : ''}>${esc(s.e)} ${esc(s.n)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-end gap-2">
            <label class="btn btn-outline btn-sm cursor-pointer flex-1"> Ảnh bìa
              <input id="mt-cover" type="file" accept="image/*" class="hidden" />
            </label>
            <button id="mt-clear-cover" class="btn btn-soft-danger btn-sm">Xóa</button>
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Mô tả</label>
          <textarea id="mt-desc" rows="2" class="inp mt-1">${esc(m.description || '')}</textarea>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Gắn chủ đề Question Bank (chọn nhiều)</label>
          <input id="mt-node-search" class="inp mt-1 !py-1.5 !text-xs" placeholder="Tìm chủ đề..." />
          <div id="mt-node-list" class="mt-1.5 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1"> ${allNodes.length
              ? allNodes.map((n) => `
                <label data-node-row="${esc(n.name.toLowerCase())}" class="flex items-center gap-2 text-xs cursor-pointer hover:bg-slate-50 p-1 rounded">
                  <input type="checkbox" value="${esc(n.id)}" data-node-cb ${m.linkedNodeIds?.includes(n.id) ? 'checked' : ''} />
                  <span>${esc(n.name)}</span>
                </label> `).join('')
              : `<div class="text-xs text-slate-400 p-1">Chưa có chủ đề nào trong Question Bank.</div>`}
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Gắn ID câu hỏi (cách nhau bởi dấu phẩy)</label>
          <input id="mt-qids" class="inp mt-1 font-mono text-xs" value="${esc((m.linkedQuestionIds || []).join(', '))}" placeholder="VD: Q_001, Q_002" />
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="mt-cancel">Hủy</button>
        <button class="btn btn-primary" id="mt-save">Lưu tài liệu</button>
      </div> `, 'max-w-lg');

    $('#mt-node-search', body)?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      body.querySelectorAll('[data-node-row]').forEach((row) => {
        row.classList.toggle('hidden', q !== '' && !row.dataset.nodeRow.includes(q));
      });
    });
    $('#mt-cover', body).onchange = async (e) => {
      const f = e.target.files?.[0];
      if (f) {
        draftCover = await readImageFile(f, 900, 0.78);
        toast('Đã chọn ảnh bìa ✓');
      }
    };
    $('#mt-clear-cover', body).onclick = () => { draftCover = ''; toast('Đã bỏ ảnh bìa'); };
    $('#mt-cancel', body).onclick = closeModal;
    $('#mt-save', body).onclick = async () => {
      const title = $('#mt-title', body).value.trim();
      const url = $('#mt-url', body).value.trim();
      if (!title || !url) return toast('Hãy nhập tiêu đề và link tài liệu!', 'warn');
      const next = {
        id: m.id,
        title,
        url,
        icon: $('#mt-icon', body).value.trim() || '',
        subjectId: $('#mt-subj', body).value,
        description: $('#mt-desc', body).value.trim(),
        cover: draftCover,
        linkedNodeIds: [...body.querySelectorAll('[data-node-cb]:checked')].map((el) => el.value),
        linkedQuestionIds: $('#mt-qids', body).value.split(',').map((s) => s.trim()).filter(Boolean),
      };
      if (existing) {
        const idx = state.config.materials.findIndex((x) => x.id === m.id);
        if (idx >= 0) state.config.materials[idx] = next;
      } else {
        state.config.materials.push(next);
      }
      closeModal();
      await saveConfig('Update study materials');
      rerender();
    };
  };

  $('#btn-add-mat')?.addEventListener('click', () => openEditModal(null));
  container.querySelectorAll('[data-open-mat]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = state.config.materials.find((x) => x.id === el.dataset.openMat);
      if (m) openViewer(m);
    });
  });
  container.querySelectorAll('[data-edit-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = state.config.materials.find((x) => x.id === btn.dataset.editMat);
      if (m) openEditModal(m);
    });
  });
  container.querySelectorAll('[data-del-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delMat;
      confirmDialog('Xóa tài liệu?', 'Tài liệu sẽ bị xóa khỏi thư viện.', 'Xóa', async () => {
        state.config.materials = state.config.materials.filter((x) => x.id !== id);
        await saveConfig('Delete study material');
        rerender();
      });
    });
  });
}
