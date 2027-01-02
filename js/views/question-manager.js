// ==========================================================
// Dev Mode — Full-Subject Question Manager
// Fixes:
// - Live search/filter updates table in-place (NO focus loss / page reset!)
// - Adjustment modal supports adding/pasting/positioning images in prompt & explanation
// - Questions can ONLY be assigned to "Chủ đề" (not root "Bài" nodes)
// ==========================================================

import {
  state,
  isDevMode,
  getSubject,
  getDifficulty,
  getLessonNodes,
  getAssignableTopics,
  getNodeWithDescendants,
  getNodeBreadcrumb,
  saveConfig,
  saveQuestions,
  recordUpdate,
  uploadImageAsset,
  resolveImageSrc,
} from '../store.js';
import { QUESTION_TYPE_SHORT, QUESTION_TYPES } from '../constants.js';
import {
  $,
  esc,
  uid,
  openModal,
  closeModal,
  confirmDialog,
  readImageFile,
  normalizeImageItem,
  renderMath,
  toast,
} from '../utils.js';

const mgrState = {
  search: '',
  nodeFilter: '',
  diffFilter: '',
  typeFilter: '',
};

export function renderQuestionManager(container, subjectId, rerender) {
  const s = getSubject(subjectId);
  if (!isDevMode()) {
    container.innerHTML = `<div class="max-w-xl mx-auto p-10 card text-center mt-10">
      <h2 class="text-lg font-bold">Cần đăng nhập Dev mode</h2>
      <p class="text-sm text-slate-500 mt-2">Hãy bấm <b>Dev mode</b> ở góc dưới bên trái để chỉnh sửa câu hỏi.</p>
    </div>`;
    return;
  }

  const allSubjNodes = state.config.nodes.filter((n) => n.subjectId === subjectId);
  const allSubjQs = state.questions.filter((q) => q.subject === subjectId);

  const getFiltered = () => {
    const allowedNodeIds = (mgrState.nodeFilter && mgrState.nodeFilter !== '__none__')
      ? getNodeWithDescendants(mgrState.nodeFilter)
      : null;
    return allSubjQs.filter((q) => {
      if (mgrState.nodeFilter === '__none__' && (q.nodeIds || []).length > 0) return false;
      if (allowedNodeIds && !(q.nodeIds || []).some((nid) => allowedNodeIds.has(nid))) return false;
      if (mgrState.diffFilter && (q.difficulty || 'unknown') !== mgrState.diffFilter) return false;
      if (mgrState.typeFilter && q.type !== mgrState.typeFilter) return false;
      if (mgrState.search) {
        const k = mgrState.search.toLowerCase();
        const hay = `${q.id} ${q.prompt} ${q.credit} ${q.explanation}`.toLowerCase();
        if (!hay.includes(k)) return false;
      }
      return true;
    });
  };

  const renderRows = () => {
    const filtered = getFiltered();
    const countEl = $('#qm-count', container);
    if (countEl) countEl.textContent = `Hiển thị ${filtered.length} / ${allSubjQs.length} câu hỏi`;

    const tbody = $('#qm-tbody', container);
    if (!tbody) return;
    tbody.innerHTML = filtered.map((q) => {
      const d = getDifficulty(q.difficulty);
      const topics = (q.nodeIds || []).map((id) => state.config.nodes.find((n) => n.id === id)?.name).filter(Boolean);
      return `
        <tr class="hover:bg-slate-50/80 align-top">
          <td class="px-4 py-3 font-mono text-xs font-bold text-sky-700">${esc(q.id)}</td>
          <td class="px-4 py-3">
            <div class="text-slate-800 line-clamp-2">${esc(q.prompt || '(Câu hỏi không có text)')}</div>
            ${q.credit ? `<div class="text-[11px] text-slate-400 mt-0.5">Nguồn: ${esc(q.credit)}</div>` : ''}
          </td>
          <td class="px-3 py-3"><span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">${esc(QUESTION_TYPE_SHORT[q.type] || q.type)}</span></td>
          <td class="px-3 py-3">
            <span class="inline-flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-full text-white" style="background:${d.color}">${esc(d.label)}</span>
          </td>
          <td class="px-3 py-3 text-xs text-slate-600">
            ${topics.length ? topics.map((t) => `<span class="inline-block bg-sky-50 text-sky-800 px-2 py-0.5 rounded mr-1 mb-1">${esc(t)}</span>`).join('') : '<span class="text-slate-400 italic">Chưa xác định</span>'}
          </td>
          <td class="px-3 py-3 text-right whitespace-nowrap">
            <a href="#/quiz/single/${esc(q.id)}" class="btn btn-outline btn-sm">Xem</a>
            <button class="btn btn-outline btn-sm" data-edit-q="${esc(q.id)}">Sửa</button>
            <button class="btn btn-soft-danger btn-sm" data-del-q="${esc(q.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join('') || `<tr><td colspan="6" class="p-8 text-center text-slate-400">Không có câu hỏi phù hợp.</td></tr>`;

    renderMath(tbody);
    tbody.querySelectorAll('[data-edit-q]').forEach((btn) => {
      btn.onclick = () => openQuickEditQuestionModal(btn.dataset.editQ, () => renderRows());
    });
    tbody.querySelectorAll('[data-del-q]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delQ;
        confirmDialog('Xóa câu hỏi?', `Câu hỏi ID ${id} sẽ bị xóa vĩnh viễn.`, 'Xóa', async () => {
          state.questions = state.questions.filter((q) => q.id !== id);
          await saveQuestions(`Delete question ${id}`);
          rerender();
        });
      };
    });
  };

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <a href="#/qb/${esc(subjectId)}" class="text-sm font-medium text-slate-500 hover:text-slate-900 no-underline">‹ Quay lại ${esc(s.n)}</a>
          <h1 class="text-2xl font-extrabold text-slate-900 mt-1">Điều chỉnh câu hỏi — ${esc(s.n)}</h1>
        </div>
        <a href="#/qb/${esc(subjectId)}/import" class="btn btn-primary btn-sm">Nhập gói câu hỏi</a>
      </div>

      <!-- Filter Bar (updates table in-place — zero focus loss!) -->
      <div class="card p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <input id="qm-search" class="inp md:col-span-4" placeholder="Tìm theo ID hoặc từ khóa..." value="${esc(mgrState.search)}" />
        <select id="qm-node" class="inp md:col-span-3">
          <option value="">Tất cả chủ đề</option>
          <option value="__none__" ${mgrState.nodeFilter === '__none__' ? 'selected' : ''}>— Chưa xác định —</option>
          ${allSubjNodes.map((n) => `<option value="${esc(n.id)}" ${mgrState.nodeFilter === n.id ? 'selected' : ''}>${esc(getNodeBreadcrumb(n.id).join(' › '))}</option>`).join('')}
        </select>
        <select id="qm-diff" class="inp md:col-span-2">
          <option value="">Tất cả độ khó</option>
          ${state.config.difficulties.map((d) => `<option value="${esc(d.id)}" ${mgrState.diffFilter === d.id ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
        </select>
        <select id="qm-type" class="inp md:col-span-2">
          <option value="">Tất cả dạng</option>
          ${Object.entries(QUESTION_TYPES).map(([k, v]) => `<option value="${k}" ${mgrState.typeFilter === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
        </select>
        <button id="qm-reset" class="btn btn-outline btn-sm md:col-span-1">Reset</button>
      </div>

      <div id="qm-count" class="text-xs font-semibold text-slate-500"></div>

      <!-- Question Table -->
      <div class="card overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
            <tr>
              <th class="px-4 py-3 w-28">ID</th>
              <th class="px-4 py-3">Nội dung</th>
              <th class="px-3 py-3 w-24">Dạng</th>
              <th class="px-3 py-3 w-32">Độ khó</th>
              <th class="px-3 py-3 w-48">Chủ đề</th>
              <th class="px-3 py-3 w-44 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody id="qm-tbody" class="divide-y divide-slate-100"></tbody>
        </table>
      </div>
    </div>
  `;

  renderRows();

  // In-place updates — NO rerender() call so typing never steals focus or flashes!
  $('#qm-search', container).oninput = (e) => { mgrState.search = e.target.value; renderRows(); };
  $('#qm-node', container).onchange = (e) => { mgrState.nodeFilter = e.target.value; renderRows(); };
  $('#qm-diff', container).onchange = (e) => { mgrState.diffFilter = e.target.value; renderRows(); };
  $('#qm-type', container).onchange = (e) => { mgrState.typeFilter = e.target.value; renderRows(); };
  $('#qm-reset', container).onclick = () => {
    mgrState.search = '';
    mgrState.nodeFilter = '';
    mgrState.diffFilter = '';
    mgrState.typeFilter = '';
    $('#qm-search', container).value = '';
    $('#qm-node', container).value = '';
    $('#qm-diff', container).value = '';
    $('#qm-type', container).value = '';
    renderRows();
  };
}

// Reusable Adjustment modal (supports prompt_images & explanation_images + paste + topics only!)
export function openQuickEditQuestionModal(qid, onSaved) {
  const q = state.questions.find((x) => x.id === qid);
  if (!q) return toast('Không tìm thấy câu hỏi!', 'error');

  // ONLY assignable topics (excludes root "Bài" nodes!)
  const subjId = q.subject || state.config.subjects[0]?.id || '';
  const assignableTopics = getAssignableTopics(subjId);
  const lessons = getLessonNodes(subjId);

  // Local mutable copies for images so Cancel won't corrupt question
  let draftPromptImgs = (q.prompt_images || []).map((im) => ({ ...normalizeImageItem(im) }));
  let draftExpImgs = (q.explanation_images || []).map((im) => ({ ...normalizeImageItem(im) }));

  const renderImgListHtml = (list, field) => `
    <div class="space-y-2 mt-2">
      <div class="flex flex-wrap items-center gap-2">
        <label class="btn btn-outline btn-sm cursor-pointer">
          Thêm ảnh (${field === 'prompt_images' ? 'Câu hỏi' : 'Lời giải'})
          <input type="file" accept="image/*" class="hidden" data-qe-up="${field}" />
        </label>
        <span class="text-[11px] text-slate-400">Hoặc dán ảnh (Ctrl+V) trực tiếp vào ô văn bản</span>
      </div>
      ${list.map((im, j) => `
        <div class="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <img src="${esc(resolveImageSrc(im.src))}" class="h-12 w-12 object-cover rounded border border-slate-200" />
          <select class="inp !w-28 !py-1 !text-xs" data-qe-img-prop="position" data-field="${field}" data-ii="${j}">
            <option value="before" ${im.position === 'before' ? 'selected' : ''}>Trên chữ</option>
            <option value="after" ${im.position !== 'before' ? 'selected' : ''}>Dưới chữ</option>
          </select>
          <select class="inp !w-28 !py-1 !text-xs" data-qe-img-prop="align" data-field="${field}" data-ii="${j}">
            <option value="left" ${im.align === 'left' ? 'selected' : ''}>Căn trái</option>
            <option value="center" ${im.align === 'center' ? 'selected' : ''}>Căn giữa</option>
            <option value="right" ${im.align === 'right' ? 'selected' : ''}>Căn phải</option>
            <option value="float-left" ${im.align === 'float-left' ? 'selected' : ''}>Nổi trái</option>
            <option value="float-right" ${im.align === 'float-right' ? 'selected' : ''}>Nổi phải</option>
          </select>
          <label class="flex items-center gap-1 text-slate-600">
            Rộng:
            <input type="range" min="20" max="100" value="${im.width || 70}" data-qe-img-prop="width" data-field="${field}" data-ii="${j}" class="w-20" />
            <span>${im.width || 70}%</span>
          </label>
          <button type="button" class="btn btn-soft-danger btn-sm !py-1 !px-2 ml-auto" data-qe-img-del="${field}" data-ii="${j}">✕</button>
        </div>
      `).join('')}
    </div>
  `;

  let answerHtml = '';
  if (q.type === 'mcq') {
    answerHtml = `
      <div class="grid grid-cols-1 gap-2.5 mt-2">
        ${[0, 1, 2, 3].map((k) => `
          <label class="flex items-center gap-3 p-3 rounded-xl border border-slate-200 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50">
            <input type="radio" name="qe-ans" class="w-4 h-4 shrink-0" value="${k}" ${q.answer === k ? 'checked' : ''} />
            <b class="w-5 shrink-0">${'ABCD'[k]}.</b>
            <input class="inp !py-1.5 flex-1" data-qe-opt="${k}" value="${esc(q.choice?.[k] || '')}" />
          </label>
        `).join('')}
      </div>
    `;
  } else if (q.type === 'tf') {
    answerHtml = `
      <div class="space-y-2 mt-2">
        ${(q.choice || []).map((st, k) => `
          <div class="flex items-center gap-2">
            <b class="w-5">${esc(st.key || 'abcd'[k])})</b>
            <input class="inp !py-1 flex-1" data-qe-tf-txt="${k}" value="${esc(st.text || '')}" />
            <select class="inp !w-24 !py-1" data-qe-tf-ans="${k}">
              <option value="1" ${st.answer ? 'selected' : ''}>Đúng</option>
              <option value="0" ${!st.answer ? 'selected' : ''}>Sai</option>
            </select>
          </div>
        `).join('')}
      </div>
    `;
  } else if (q.type === 'short') {
    answerHtml = `
      <input id="qe-short" class="inp mt-2 font-bold text-sky-700" value="${esc(Array.isArray(q.answer) ? q.answer[0] : (q.answer || ''))}" placeholder="Đáp số chuẩn" />
    `;
  } else {
    answerHtml = `<div class="text-xs text-slate-500 mt-2">Câu hỏi chùm có ${(q.sub_questions || []).length} ý nhỏ. Dùng trình nhập/chỉnh gói câu hỏi để sửa chi tiết từng ý nhỏ.</div>`;
  }

  const body = openModal(`
    <h3 class="text-lg font-bold">Adjustment — Câu <span class="font-mono text-sky-700">${esc(q.id)}</span></h3>
    <div class="space-y-4 mt-4">
      <div>
        <label class="text-xs font-semibold text-slate-600">Nội dung câu hỏi (Prompt)</label>
        <textarea id="qe-prompt" rows="3" class="inp mt-1">${esc(q.prompt)}</textarea>
        <div id="qe-prompt-imgs"></div>
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Phương án & Đáp án</label>
        ${answerHtml}
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold text-slate-600">Độ khó</label>
          <select id="qe-diff" class="inp mt-1">
            ${state.config.difficulties.map((d) => `<option value="${esc(d.id)}" ${d.id === q.difficulty ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Credit / Nguồn đề</label>
          <input id="qe-credit" class="inp mt-1" value="${esc(q.credit || '')}" />
        </div>
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Lời giải (Explanation)</label>
        <textarea id="qe-exp" rows="3" class="inp mt-1">${esc(q.explanation || '')}</textarea>
        <div id="qe-exp-imgs"></div>
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Gán vào chủ đề (chỉ hiển thị cấp Chủ đề / nhánh con, không chọn cấp Bài)</label>
        <div id="qe-topic-list" class="mt-1 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
          ${assignableTopics.map((n) => `
            <label class="flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer">
              <input type="checkbox" value="${esc(n.id)}" data-qe-node ${(q.nodeIds || []).includes(n.id) ? 'checked' : ''} />
              <span>${esc(getNodeBreadcrumb(n.id).join(' › '))}</span>
            </label>
          `).join('') || `<div class="text-xs text-slate-400">Chưa có chủ đề con nào. Hãy tạo chủ đề bên trong một Bài bên dưới.</div>`}
        </div>
        <div class="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-2 items-center">
          <select id="qe-new-parent" class="inp !w-auto !py-1.5 !text-xs flex-1 min-w-[140px]">
            ${lessons.map((l) => `<option value="${esc(l.id)}">Bài: ${esc(l.name)}</option>`).join('') || `<option value="">— Chưa có Bài nào —</option>`}
          </select>
          <input id="qe-new-topic" class="inp !py-1.5 !text-xs flex-1 min-w-[160px]" placeholder="Tên chủ đề mới..." />
          <button type="button" id="qe-add-topic" class="btn btn-outline btn-sm">+ Tạo chủ đề</button>
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-6">
      <button class="btn btn-outline" id="qe-cancel">Hủy</button>
      <button class="btn btn-primary" id="qe-save">Lưu thay đổi</button>
    </div>
  `, 'max-w-4xl');

  const getList = (field) => (field === 'prompt_images' ? draftPromptImgs : draftExpImgs);

  const rerenderImages = () => {
    $('#qe-prompt-imgs', body).innerHTML = renderImgListHtml(draftPromptImgs, 'prompt_images');
    $('#qe-exp-imgs', body).innerHTML = renderImgListHtml(draftExpImgs, 'explanation_images');

    body.querySelectorAll('[data-qe-up]').forEach((inp) => {
      inp.onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const dataUrl = await readImageFile(f);
        getList(inp.dataset.qeUp).push({ id: uid('img'), src: dataUrl, width: 70, align: 'center', position: 'after' });
        rerenderImages();
      };
    });

    body.querySelectorAll('[data-qe-img-prop]').forEach((el) => {
      const evt = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evt, () => {
        const list = getList(el.dataset.field);
        const im = list[Number(el.dataset.ii)];
        if (!im) return;
        im[el.dataset.qeImgProp] = el.dataset.qeImgProp === 'width' ? Number(el.value) : el.value;
        if (el.dataset.qeImgProp === 'width') {
          const span = el.nextElementSibling;
          if (span) span.textContent = el.value + '%';
        }
      });
    });

    body.querySelectorAll('[data-qe-img-del]').forEach((btn) => {
      btn.onclick = () => {
        getList(btn.dataset.qeImgDel).splice(Number(btn.dataset.ii), 1);
        rerenderImages();
      };
    });
  };
  rerenderImages();

  // Paste image directly from clipboard into Prompt or Explanation textarea
  const bindPaste = (sel, field) => {
    $(sel, body)?.addEventListener('paste', async (e) => {
      const imgItem = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const dataUrl = await readImageFile(imgItem.getAsFile());
      getList(field).push({ id: uid('img'), src: dataUrl, width: 70, align: 'center', position: 'after' });
      toast('Đã dán ảnh từ clipboard');
      rerenderImages();
    });
  };
  bindPaste('#qe-prompt', 'prompt_images');
  bindPaste('#qe-exp', 'explanation_images');

  $('#qe-add-topic', body)?.addEventListener('click', async () => {
    const parentId = $('#qe-new-parent', body).value;
    const name = $('#qe-new-topic', body).value.trim();
    if (!parentId) return toast('Hãy tạo ít nhất một cấp Bài trước khi tạo Chủ đề!', 'warn');
    if (!name) return toast('Hãy nhập tên chủ đề mới!', 'warn');
    const newNode = { id: uid('ND'), subjectId: subjId, parentId, name };
    state.config.nodes.push(newNode);
    await saveConfig(`Add topic ${name}`);
    const listEl = $('#qe-topic-list', body);
    const label = document.createElement('label');
    label.className = 'flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer';
    label.innerHTML = `<input type="checkbox" value="${esc(newNode.id)}" data-qe-node checked /><span>${esc(getNodeBreadcrumb(newNode.id).join(' › '))}</span>`;
    listEl.appendChild(label);
    $('#qe-new-topic', body).value = '';
    toast(`Đã tạo và chọn chủ đề "${name}"`, 'success');
  });

  $('#qe-cancel', body).onclick = closeModal;
  $('#qe-save', body).onclick = async () => {
    q.prompt = $('#qe-prompt', body).value;
    q.difficulty = $('#qe-diff', body).value;
    q.credit = $('#qe-credit', body).value.trim();
    q.explanation = $('#qe-exp', body).value;
    q.nodeIds = [...body.querySelectorAll('[data-qe-node]:checked')].map((el) => el.value);
    q.updatedAt = new Date().toISOString();

    const commitImgs = async (arr, hint) => {
      const out = [];
      for (const im of arr) {
        const copy = { ...im };
        const resolved = resolveImageSrc(copy.src);
        if (resolved.startsWith('data:')) {
          copy.src = await uploadImageAsset(resolved, hint);
        }
        out.push(copy);
      }
      return out;
    };
    q.prompt_images = await commitImgs(draftPromptImgs, q.id + '-p');
    q.explanation_images = await commitImgs(draftExpImgs, q.id + '-e');

    if (q.type === 'mcq') {
      q.choice = [0, 1, 2, 3].map((k) => $(`[data-qe-opt="${k}"]`, body).value);
      const checked = body.querySelector('input[name="qe-ans"]:checked');
      if (checked) q.answer = Number(checked.value);
    } else if (q.type === 'tf') {
      q.choice = (q.choice || []).map((st, k) => ({
        ...st,
        text: $(`[data-qe-tf-txt="${k}"]`, body).value,
        answer: $(`[data-qe-tf-ans="${k}"]`, body).value === '1',
      }));
    } else if (q.type === 'short') {
      q.answer = [$('#qe-short', body).value.trim()];
    }

    closeModal();
    await saveQuestions(`Edit question ${q.id}`);
    await recordUpdate('edit', { questionId: q.id, subjectId: q.subject, note: 'Cập nhật nội dung / đáp án' });
    if (onSaved) onSaved(q);
  };
}
