// ==========================================================
// Dev Mode — Full-Subject Question Manager
// Filter by lesson/topic/difficulty/type, search ID/keyword,
// edit answer/explanation/difficulty/credit, multi-assign topics
// ==========================================================

import {
  state,
  isDevMode,
  getSubject,
  getDifficulty,
  saveQuestions,
  recordUpdate,
  getNodeBreadcrumb,
} from '../store.js';
import { QUESTION_TYPE_SHORT, QUESTION_TYPES } from '../constants.js';
import { $, esc, openModal, closeModal, confirmDialog, renderMath, toast } from '../utils.js';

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
      <h2 class="text-lg font-bold">🔑 Cần đăng nhập Dev mode</h2>
      <p class="text-sm text-slate-500 mt-2">Hãy bấm <b>Dev mode</b> ở góc dưới bên trái để chỉnh sửa câu hỏi.</p>
    </div>`;
    return;
  }

  const subjNodes = state.config.nodes.filter((n) => n.subjectId === subjectId);
  const allSubjQs = state.questions.filter((q) => q.subject === subjectId);

  const filtered = allSubjQs.filter((q) => {
    if (mgrState.nodeFilter === '__none__' && (q.nodeIds || []).length > 0) return false;
    if (mgrState.nodeFilter && mgrState.nodeFilter !== '__none__' && !(q.nodeIds || []).includes(mgrState.nodeFilter)) return false;
    if (mgrState.diffFilter && (q.difficulty || 'unknown') !== mgrState.diffFilter) return false;
    if (mgrState.typeFilter && q.type !== mgrState.typeFilter) return false;
    if (mgrState.search) {
      const k = mgrState.search.toLowerCase();
      const hay = `${q.id} ${q.prompt} ${q.credit} ${q.explanation}`.toLowerCase();
      if (!hay.includes(k)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <a href="#/qb/${esc(subjectId)}" class="text-sm font-medium text-slate-500 hover:text-slate-900 no-underline">‹ Quay lại ${esc(s.n)}</a>
          <h1 class="text-2xl font-extrabold text-slate-900 mt-1">🛠️ Điều chỉnh câu hỏi — ${esc(s.e)} ${esc(s.n)}</h1>
        </div>
        <a href="#/qb/${esc(subjectId)}/import" class="btn btn-primary btn-sm">📦 Nhập gói câu hỏi</a>
      </div>

      <!-- Filter Bar -->
      <div class="card p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <input id="qm-search" class="inp md:col-span-4" placeholder="🔍 Tìm theo ID hoặc từ khóa..." value="${esc(mgrState.search)}" />
        <select id="qm-node" class="inp md:col-span-3">
          <option value="">Tất cả bài / chủ đề</option>
          <option value="__none__" ${mgrState.nodeFilter === '__none__' ? 'selected' : ''}>— Chưa xác định —</option>
          ${subjNodes.map((n) => `<option value="${esc(n.id)}" ${mgrState.nodeFilter === n.id ? 'selected' : ''}>${esc(getNodeBreadcrumb(n.id).join(' › '))}</option>`).join('')}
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

      <div class="text-xs font-semibold text-slate-500">Hiển thị ${filtered.length} / ${allSubjQs.length} câu hỏi</div>

      <!-- Question Table -->
      <div class="card overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
            <tr>
              <th class="px-4 py-3 w-28">ID</th>
              <th class="px-4 py-3">Nội dung</th>
              <th class="px-3 py-3 w-24">Dạng</th>
              <th class="px-3 py-3 w-32">Độ khó</th>
              <th class="px-3 py-3 w-48">Bài / Chủ đề</th>
              <th class="px-3 py-3 w-36 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${filtered.map((q) => {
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
                    <a href="#/quiz/single/${esc(q.id)}" class="btn btn-ghost btn-sm" title="Xem">👁</a>
                    <button class="btn btn-outline btn-sm" data-edit-q="${esc(q.id)}">✏️</button>
                    <button class="btn btn-soft-danger btn-sm" data-del-q="${esc(q.id)}">🗑</button>
                  </td>
                </tr>
              `;
            }).join('') || `<tr><td colspan="6" class="p-8 text-center text-slate-400">Không có câu hỏi phù hợp.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  renderMath(container);

  $('#qm-search').oninput = (e) => { mgrState.search = e.target.value; rerender(); };
  $('#qm-node').onchange = (e) => { mgrState.nodeFilter = e.target.value; rerender(); };
  $('#qm-diff').onchange = (e) => { mgrState.diffFilter = e.target.value; rerender(); };
  $('#qm-type').onchange = (e) => { mgrState.typeFilter = e.target.value; rerender(); };
  $('#qm-reset').onclick = () => {
    mgrState.search = '';
    mgrState.nodeFilter = '';
    mgrState.diffFilter = '';
    mgrState.typeFilter = '';
    rerender();
  };

  container.querySelectorAll('[data-edit-q]').forEach((btn) => {
    btn.onclick = () => openQuickEditQuestionModal(btn.dataset.editQ, rerender);
  });
  container.querySelectorAll('[data-del-q]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.delQ;
      confirmDialog('Xóa câu hỏi?', `Câu hỏi ID ${id} sẽ bị xóa vĩnh viễn.`, 'Xóa', async () => {
        state.questions = state.questions.filter((q) => q.id !== id);
        await saveQuestions(`Delete question ${id}`);
        rerender();
      });
    };
  });
}

// Reusable quick edit modal (also used by Quiz Engine "Adjustment" button)
export function openQuickEditQuestionModal(qid, onSaved) {
  const q = state.questions.find((x) => x.id === qid);
  if (!q) return toast('Không tìm thấy câu hỏi!', 'error');
  const subjNodes = state.config.nodes.filter((n) => !q.subject || n.subjectId === q.subject);

  let answerHtml = '';
  if (q.type === 'mcq') {
    answerHtml = `
      <div class="grid sm:grid-cols-2 gap-2 mt-2">
        ${[0, 1, 2, 3].map((k) => `
          <label class="flex items-center gap-2 p-2 rounded-xl border border-slate-200">
            <input type="radio" name="qe-ans" value="${k}" ${q.answer === k ? 'checked' : ''} />
            <b>${'ABCD'[k]}.</b>
            <input class="inp !py-1" data-qe-opt="${k}" value="${esc(q.choice?.[k] || '')}" />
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
    <h3 class="text-lg font-bold">✏️ Adjustment — Câu <span class="font-mono text-sky-700">${esc(q.id)}</span></h3>
    <div class="space-y-3 mt-4">
      <div>
        <label class="text-xs font-semibold text-slate-600">Nội dung câu hỏi (Prompt)</label>
        <textarea id="qe-prompt" rows="3" class="inp mt-1">${esc(q.prompt)}</textarea>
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
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Gán vào bài / chủ đề (có thể chọn nhiều)</label>
        <div class="mt-1 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
          ${subjNodes.map((n) => `
            <label class="flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer">
              <input type="checkbox" value="${esc(n.id)}" data-qe-node ${(q.nodeIds || []).includes(n.id) ? 'checked' : ''} />
              <span>${esc(getNodeBreadcrumb(n.id).join(' › '))}</span>
            </label>
          `).join('') || `<div class="text-xs text-slate-400">Chưa có nhánh/chủ đề nào.</div>`}
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-6">
      <button class="btn btn-outline" id="qe-cancel">Hủy</button>
      <button class="btn btn-primary" id="qe-save">Lưu thay đổi</button>
    </div>
  `, 'max-w-2xl');

  $('#qe-cancel', body).onclick = closeModal;
  $('#qe-save', body).onclick = async () => {
    q.prompt = $('#qe-prompt', body).value;
    q.difficulty = $('#qe-diff', body).value;
    q.credit = $('#qe-credit', body).value.trim();
    q.explanation = $('#qe-exp', body).value;
    q.nodeIds = [...body.querySelectorAll('[data-qe-node]:checked')].map((el) => el.value);
    q.updatedAt = new Date().toISOString();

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
