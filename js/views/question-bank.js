// ==========================================================
// Question Bank — Subject Cards & Hierarchical Topic Tree
// (OnePrep aesthetic + MCQ subject/combo/branch features)
// ==========================================================

import {
  state,
  isDevMode,
  saveConfig,
  saveQuestions,
  getSubject,
  getChildNodes,
  getNodeWithDescendants,
  computeQuestionStats,
  getAttempt,
  isSaved,
  isMistake,
  normalizeQuestion,
} from '../store.js';
import {
  $,
  esc,
  openModal,
  closeModal,
  confirmDialog,
  readImageFile,
  downloadJson,
  uid,
  toast,
  subjectBgStyle,
  formatDuration,
} from '../utils.js';

// Per-subject UI state
const qbFilter = {
  subjectId: '',
  difficulties: new Set(),
  status: 'all', // all | solved | unsolved | wrong | saved
  selectedNodes: new Set(),
};

export function renderQuestionBankHome(container, rerender) {
  const dev = isDevMode();
  const subjects = state.config.subjects || [];
  const allStats = computeQuestionStats(state.questions);
  const savedCount = (state.user.saved || []).length;
  const mistakeCount = (state.user.mistakes || []).length;

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-8">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl md:text-3xl font-extrabold text-slate-900">🗄️ Question Bank</h1>
          <p class="text-sm text-slate-500 mt-0.5">Chọn môn học để luyện tập theo từng bài, chủ đề hoặc nhánh con.</p>
        </div>
        ${dev ? `
          <div class="flex flex-wrap gap-2">
            <button id="btn-qb-diff" class="btn btn-outline btn-sm">⏱️ Độ khó & Thời gian</button>
            <button id="btn-qb-exp-all" class="btn btn-outline btn-sm">📤 Xuất tất cả (.json)</button>
            <label class="btn btn-outline btn-sm cursor-pointer">
              📥 Nhập tất cả (.json)
              <input id="inp-qb-imp-all" type="file" accept=".json" class="hidden" />
            </label>
            <button id="btn-qb-add-subj" class="btn btn-primary btn-sm">＋ Thêm môn học</button>
          </div>
        ` : ''}
      </div>

      <!-- OnePrep-style Subject Banner Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        ${subjects.map((s) => {
          const qs = state.questions.filter((q) => q.subject === s.id);
          const st = computeQuestionStats(qs);
          return `
            <div class="subject-card flex flex-col justify-between" style="${subjectBgStyle(s)}" data-open-subj="${esc(s.id)}">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="text-2xl">${esc(s.e)}</span>
                    <h2 class="text-2xl font-extrabold ts">${esc(s.n)}</h2>
                  </div>
                  <div class="flex items-center justify-between gap-4 text-sm font-semibold mt-3 opacity-95 ts">
                    <span>${st.solved} of ${st.total} solved</span>
                    <span>${st.progressPct}%</span>
                  </div>
                  <div class="w-56 sm:w-72 bg-white/30 h-2 rounded-full mt-1.5 overflow-hidden">
                    <div class="bg-white h-full rounded-full transition-all" style="width:${st.progressPct}%"></div>
                  </div>
                </div>
                ${dev ? `
                  <button class="bg-black/30 hover:bg-black/50 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer backdrop-blur-sm" data-edit-subj="${esc(s.id)}" onclick="event.stopPropagation()">
                    ✏️ Sửa
                  </button>
                ` : ''}
              </div>
              <div class="mt-5">
                <span class="open-pill">Open ›</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Question Analytics Strip (matching Question_bank1-1.png) -->
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-extrabold text-slate-900">📊 Question Analytics</h2>
          <a href="#/saved" class="btn btn-outline btn-sm">Saved & Mistakes ›</a>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="card p-5">
            <div class="text-xs font-semibold text-slate-500">Questions Attempted</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1">${allStats.attempted}</div>
          </div>
          <div class="card p-5">
            <div class="text-xs font-semibold text-slate-500">Current Accuracy</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1">${allStats.accuracyPct}%</div>
          </div>
          <div class="card p-5 flex items-center justify-between">
            <div>
              <div class="text-xs font-semibold text-slate-500">Saved Questions</div>
              <div class="text-3xl font-extrabold text-slate-900 mt-1">${savedCount}</div>
            </div>
            <a href="#/saved" class="btn btn-outline btn-sm">View</a>
          </div>
          <div class="card p-5">
            <div class="text-xs font-semibold text-slate-500">Mistakes To Review</div>
            <div class="text-3xl font-extrabold text-rose-600 mt-1">${mistakeCount}</div>
          </div>
        </div>
      </section>
    </div>
  `;

  // Events
  container.querySelectorAll('[data-open-subj]').forEach((el) => {
    el.addEventListener('click', () => {
      location.hash = `#/qb/${el.dataset.openSubj}`;
    });
  });

  container.querySelectorAll('[data-edit-subj]').forEach((btn) => {
    btn.addEventListener('click', () => openSubjectModal(btn.dataset.editSubj, rerender));
  });

  $('#btn-qb-add-subj')?.addEventListener('click', () => openSubjectModal(null, rerender));
  $('#btn-qb-diff')?.addEventListener('click', () => openDifficultySettingsModal(rerender));

  $('#btn-qb-exp-all')?.addEventListener('click', () => {
    downloadJson({ exportedAt: new Date().toISOString(), config: state.config, questions: state.questions }, 'qb-web-export-all.json');
    toast('Đã xuất toàn bộ Question Bank ✓', 'success');
  });

  $('#inp-qb-imp-all')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : (parsed.questions || []);
      if (!Array.isArray(list) || !list.length) {
        toast('File JSON không có câu hỏi hợp lệ!', 'error');
        return;
      }
      confirmDialog(
        'Nhập tất cả câu hỏi?',
        `Tìm thấy ${list.length} câu hỏi. Bạn muốn nối thêm vào ngân hàng câu hỏi hiện tại?`,
        'Nhập thêm',
        async () => {
          const existingIds = new Set(state.questions.map((q) => q.id));
          let added = 0;
          list.forEach((raw) => {
            const q = normalizeQuestion(raw);
            if (!existingIds.has(q.id)) {
              state.questions.push(q);
              existingIds.add(q.id);
              added++;
            } else {
              const idx = state.questions.findIndex((x) => x.id === q.id);
              if (idx >= 0) state.questions[idx] = q;
            }
          });
          await saveQuestions(`Import ${list.length} questions`);
          toast(`Đã nhập ${list.length} câu (${added} câu mới) ✓`, 'success');
          rerender();
        },
        false
      );
    } catch (err) {
      toast('Lỗi đọc file JSON: ' + err.message, 'error');
    }
    e.target.value = '';
  });
}

// ==========================================================
// Subject Detail View — Tree (Lesson -> Topic -> Sub-branch)
// ==========================================================

export function renderQuestionBankSubject(container, subjectId, rerender) {
  const dev = isDevMode();
  const s = getSubject(subjectId);
  if (!s) {
    container.innerHTML = `<div class="p-8 text-center text-slate-500">Không tìm thấy môn học.</div>`;
    return;
  }

  if (qbFilter.subjectId !== subjectId) {
    qbFilter.subjectId = subjectId;
    qbFilter.difficulties = new Set();
    qbFilter.status = 'all';
    qbFilter.selectedNodes = new Set();
  }

  const allSubjQs = state.questions.filter((q) => q.subject === subjectId);

  const matchFilter = (q) => {
    if (qbFilter.difficulties.size && !qbFilter.difficulties.has(q.difficulty || 'unknown')) return false;
    const att = getAttempt(q.id);
    if (qbFilter.status === 'solved' && !(att && att.lastCorrect)) return false;
    if (qbFilter.status === 'unsolved' && att && att.count > 0) return false;
    if (qbFilter.status === 'wrong' && !isMistake(q.id) && !(att && !att.lastCorrect)) return false;
    if (qbFilter.status === 'saved' && !isSaved(q.id)) return false;
    return true;
  };

  const getQuestionsForNode = (nodeId) => {
    const ids = getNodeWithDescendants(nodeId);
    return allSubjQs.filter((q) => (q.nodeIds || []).some((nid) => ids.has(nid)) && matchFilter(q));
  };

  const unclassifiedQs = allSubjQs.filter((q) => !(q.nodeIds || []).length && matchFilter(q));
  const lessons = getChildNodes(subjectId, '');
  const combos = (state.config.combos || []).filter((c) => c.subjectId === subjectId);

  // Recursive render for Topic -> Sub-branches
  const renderBranch = (node, depth = 0) => {
    const children = getChildNodes(subjectId, node.id);
    const qs = getQuestionsForNode(node.id);
    const st = computeQuestionStats(qs);
    const accColor = st.accuracyPct >= 75 ? 'text-emerald-600' : st.accuracyPct >= 45 ? 'text-amber-600' : 'text-rose-600';
    const dotColor = st.accuracyPct >= 75 ? 'bg-emerald-500' : st.accuracyPct >= 45 ? 'bg-amber-500' : 'bg-rose-500';
    const checked = qbFilter.selectedNodes.has(node.id);

    return `
      <div class="${depth > 0 ? 'ml-6 border-l-2 border-slate-200 pl-3' : ''}">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 px-3 rounded-xl hover:bg-slate-50 transition">
          <div class="flex items-center gap-3 min-w-0">
            <input type="checkbox" class="w-4 h-4 rounded cursor-pointer shrink-0" data-sel-node="${esc(node.id)}" ${checked ? 'checked' : ''} />
            <a href="#/quiz/node/${esc(node.id)}" class="font-semibold text-slate-800 hover:text-sky-700 no-underline truncate">
              ${esc(node.name)}
            </a>
            ${dev ? `
              <div class="flex items-center gap-1 shrink-0">
                <button class="text-xs text-sky-600 hover:underline cursor-pointer" data-add-child="${esc(node.id)}" title="Thêm nhánh con">＋</button>
                <button class="text-xs text-slate-500 hover:text-slate-900 cursor-pointer" data-edit-node="${esc(node.id)}" title="Đổi tên">✏️</button>
                <button class="text-xs text-rose-500 hover:text-rose-700 cursor-pointer" data-del-node="${esc(node.id)}" title="Xóa">🗑</button>
              </div>
            ` : ''}
          </div>
          <div class="flex items-center gap-5 pl-7 sm:pl-0 shrink-0">
            <div class="flex items-center gap-2.5">
              <div class="w-24 bg-slate-200 h-2 rounded-full overflow-hidden">
                <div class="bg-sky-500 h-full rounded-full" style="width:${st.progressPct}%"></div>
              </div>
              <span class="text-xs font-semibold text-slate-600 w-12 text-right">${st.attempted}/${st.total}</span>
            </div>
            <div class="text-xs font-bold ${st.attempted ? accColor : 'text-slate-400'} w-14 text-right flex items-center justify-end gap-1.5">
              ${st.attempted ? `<span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span>${st.accuracyPct}%` : '—'}
            </div>
          </div>
        </div>
        ${children.length ? children.map((ch) => renderBranch(ch, depth + 1)).join('') : ''}
      </div>
    `;
  };

  container.innerHTML = `
    <div class="fade-in max-w-5xl mx-auto space-y-5">
      <a href="#/qb" class="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900 no-underline">
        ‹ Back to Question Bank
      </a>

      <!-- Subject Title & Dev Actions -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span class="text-3xl">${esc(s.e)}</span>
          <h1 class="text-3xl font-extrabold text-slate-900">${esc(s.n)}</h1>
        </div>
        ${dev ? `
          <div class="flex flex-wrap gap-2">
            <a href="#/qb/${esc(subjectId)}/manage" class="btn btn-outline btn-sm">🛠️ Điều chỉnh câu hỏi</a>
            <a href="#/qb/${esc(subjectId)}/import" class="btn btn-accent btn-sm">📦 Nhập gói câu hỏi</a>
            <button id="btn-add-lesson" class="btn btn-primary btn-sm">＋ Thêm bài / nhánh</button>
          </div>
        ` : ''}
      </div>

      <!-- Filter Chips Bar (matching Question_bank2-1.png) -->
      <div class="flex flex-wrap items-center gap-2">
        <button id="btn-f-diff" class="btn btn-outline btn-sm ${qbFilter.difficulties.size ? 'bg-sky-50 border-sky-300 text-sky-800' : 'bg-slate-100 border-slate-200'}">
          📶 Difficulty ${qbFilter.difficulties.size ? `(${qbFilter.difficulties.size})` : '▾'}
        </button>
        <select id="sel-f-status" class="inp !w-auto !py-1.5 !text-xs font-semibold bg-slate-100">
          <option value="all" ${qbFilter.status === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
          <option value="unsolved" ${qbFilter.status === 'unsolved' ? 'selected' : ''}>Chưa làm</option>
          <option value="solved" ${qbFilter.status === 'solved' ? 'selected' : ''}>Đã từng làm đúng</option>
          <option value="wrong" ${qbFilter.status === 'wrong' ? 'selected' : ''}>Từng làm sai trước đây</option>
          <option value="saved" ${qbFilter.status === 'saved' ? 'selected' : ''}>Đã lưu</option>
        </select>
        ${(qbFilter.difficulties.size || qbFilter.status !== 'all')
          ? `<button id="btn-f-reset" class="btn btn-ghost btn-sm text-rose-600">✕ Xóa bộ lọc</button>`
          : ''}
      </div>

      <!-- Practice All Topics Card -->
      <div class="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-slate-900">Practice all topics</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            ${allSubjQs.filter(matchFilter).length} câu hỏi khớp bộ lọc hiện tại trong ${esc(s.n)}.
          </p>
        </div>
        <a href="#/quiz/subject/${esc(subjectId)}" class="btn btn-outline">Start practice</a>
      </div>

      <!-- Multi-select Combo Bar -->
      <div id="qb-selbar" class="${qbFilter.selectedNodes.size ? 'flex' : 'hidden'} sticky top-3 z-20 card px-4 py-2.5 bg-white/95 backdrop-blur flex-wrap items-center justify-between gap-2 border-sky-300 shadow-md">
        <span class="text-sm font-bold text-sky-900">Đã chọn ${qbFilter.selectedNodes.size} chủ đề</span>
        <div class="flex flex-wrap gap-2">
          <button id="btn-start-sel" class="btn btn-primary btn-sm">▶ Làm chung cụm đã chọn</button>
          ${dev ? `<button id="btn-save-combo" class="btn btn-outline btn-sm">🔗 Lưu thành cụm</button>` : ''}
          <button id="btn-clear-sel" class="btn btn-ghost btn-sm">Bỏ chọn</button>
        </div>
      </div>

      <!-- Saved Combos (kept from MCQ) -->
      ${combos.length ? `
        <section class="space-y-2">
          <h3 class="text-sm font-bold text-slate-500 uppercase tracking-wide">🔗 Cụm làm bài đã lưu</h3>
          <div class="grid sm:grid-cols-2 gap-3">
            ${combos.map((c) => `
              <div class="card p-4 flex items-center justify-between gap-2 border-violet-200">
                <div class="min-w-0">
                  <div class="font-bold text-slate-800 truncate">${esc(c.title)}</div>
                  <div class="text-xs text-slate-500">${(c.nodeIds || []).length} chủ đề</div>
                </div>
                <div class="flex gap-1.5 shrink-0">
                  <a href="#/quiz/combo/${esc(c.id)}" class="btn btn-primary btn-sm">▶ Làm</a>
                  ${dev ? `<button class="btn btn-soft-danger btn-sm" data-del-combo="${esc(c.id)}">🗑</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Table Header matching Question_bank2-1.png -->
      <div class="space-y-5">
        <div class="flex items-center justify-between text-xs font-semibold text-slate-400 px-3 border-b border-slate-200 pb-2">
          <span>Topic</span>
          <div class="flex items-center gap-12 pr-2">
            <span>Progress</span>
            <span>Accuracy</span>
          </div>
        </div>

        ${lessons.map((lesson) => {
          const children = getChildNodes(subjectId, lesson.id);
          const lqs = getQuestionsForNode(lesson.id);
          const lst = computeQuestionStats(lqs);
          return `
            <section class="space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2 px-2 pb-1">
                <div class="flex items-center gap-2">
                  <input type="checkbox" class="w-4 h-4 rounded cursor-pointer" data-sel-node="${esc(lesson.id)}" ${qbFilter.selectedNodes.has(lesson.id) ? 'checked' : ''} />
                  <a href="#/quiz/node/${esc(lesson.id)}" class="text-xl font-extrabold text-slate-900 hover:text-sky-700 no-underline">${esc(lesson.name)}</a>
                  <span class="text-xs font-semibold text-slate-400">(${lst.total})</span>
                </div>
                ${dev ? `
                  <div class="flex items-center gap-1">
                    <button class="btn btn-outline btn-sm !py-1 !text-xs" data-add-child="${esc(lesson.id)}">＋ Chủ đề con</button>
                    <button class="btn btn-ghost btn-sm !py-1" data-edit-node="${esc(lesson.id)}">✏️</button>
                    <button class="btn btn-ghost btn-sm !py-1 text-rose-600" data-del-node="${esc(lesson.id)}">🗑</button>
                  </div>
                ` : ''}
              </div>
              <div class="card p-2 divide-y divide-slate-100">
                ${children.length
                  ? children.map((ch) => renderBranch(ch, 0)).join('')
                  : `<div class="text-xs text-slate-400 p-3">Chưa có chủ đề con. Bấm trực tiếp vào tên bài để luyện ${lst.total} câu.</div>`}
              </div>
            </section>
          `;
        }).join('')}

        ${unclassifiedQs.length ? `
          <section class="space-y-1">
            <h3 class="text-xl font-extrabold text-slate-700 px-2">Chưa xác định</h3>
            <div class="card p-4 flex items-center justify-between">
              <div>
                <div class="font-semibold text-slate-800">Câu hỏi chưa xếp vào bài / chủ đề</div>
                <div class="text-xs text-slate-500 mt-0.5">${unclassifiedQs.length} câu hỏi</div>
              </div>
              <a href="#/quiz/unclassified/${esc(subjectId)}" class="btn btn-outline btn-sm">Luyện ngay ›</a>
            </div>
          </section>
        ` : ''}

        ${!lessons.length && !unclassifiedQs.length ? `
          <div class="card p-12 text-center text-slate-400">
            Môn này chưa có bài/chủ đề hoặc câu hỏi nào.
          </div>
        ` : ''}
      </div>
    </div>
  `;

  // Filter events
  $('#btn-f-diff')?.addEventListener('click', () => {
    const diffs = state.config.difficulties || [];
    const body = openModal(`
      <h3 class="text-lg font-bold">📶 Lọc theo độ khó</h3>
      <div class="space-y-2 mt-4">
        ${diffs.map((d) => `
          <label class="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input type="checkbox" class="w-4 h-4" value="${esc(d.id)}" data-df-cb ${qbFilter.difficulties.has(d.id) ? 'checked' : ''} />
            <span class="w-3 h-3 rounded-full" style="background:${d.color}"></span>
            <span class="font-semibold text-sm">${esc(d.label)}</span>
          </label>
        `).join('')}
      </div>
      <div class="flex justify-end gap-2 mt-5">
        <button class="btn btn-outline" id="df-clear">Xóa chọn</button>
        <button class="btn btn-primary" id="df-ok">Áp dụng</button>
      </div>
    `, 'max-w-sm');
    $('#df-clear', body).onclick = () => {
      qbFilter.difficulties.clear();
      closeModal();
      rerender();
    };
    $('#df-ok', body).onclick = () => {
      qbFilter.difficulties = new Set([...body.querySelectorAll('[data-df-cb]:checked')].map((x) => x.value));
      closeModal();
      rerender();
    };
  });

  $('#sel-f-status')?.addEventListener('change', (e) => {
    qbFilter.status = e.target.value;
    rerender();
  });

  $('#btn-f-reset')?.addEventListener('click', () => {
    qbFilter.difficulties.clear();
    qbFilter.status = 'all';
    rerender();
  });

  // Node selection for combo practice
  container.querySelectorAll('[data-sel-node]').forEach((cb) => {
    cb.addEventListener('change', () => {
      if (cb.checked) qbFilter.selectedNodes.add(cb.dataset.selNode);
      else qbFilter.selectedNodes.delete(cb.dataset.selNode);
      rerender();
    });
  });
  $('#btn-clear-sel')?.addEventListener('click', () => {
    qbFilter.selectedNodes.clear();
    rerender();
  });
  $('#btn-start-sel')?.addEventListener('click', () => {
    const ids = [...qbFilter.selectedNodes].join(',');
    location.hash = `#/quiz/nodes/${encodeURIComponent(ids)}`;
  });
  $('#btn-save-combo')?.addEventListener('click', () => {
    const body = openModal(`
      <h3 class="text-lg font-bold">🔗 Lưu thành cụm làm bài</h3>
      <input id="cb-name" class="inp mt-4" placeholder="VD: Ôn tập Chương 1" />
      <div class="flex justify-end gap-2 mt-5">
        <button class="btn btn-outline" id="cb-c">Hủy</button>
        <button class="btn btn-primary" id="cb-ok">Lưu</button>
      </div>
    `, 'max-w-sm');
    $('#cb-c', body).onclick = closeModal;
    $('#cb-ok', body).onclick = async () => {
      const title = $('#cb-name', body).value.trim();
      if (!title) return toast('Hãy nhập tên cụm!', 'warn');
      state.config.combos.push({ id: uid('CMB'), subjectId, title, nodeIds: [...qbFilter.selectedNodes] });
      qbFilter.selectedNodes.clear();
      closeModal();
      await saveConfig('Add combo');
      rerender();
    };
  });
  container.querySelectorAll('[data-del-combo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delCombo;
      confirmDialog('Xóa cụm bài?', 'Các câu hỏi bên trong vẫn được giữ nguyên.', 'Xóa', async () => {
        state.config.combos = state.config.combos.filter((c) => c.id !== id);
        await saveConfig('Delete combo');
        rerender();
      });
    });
  });

  // Dev: Tree node CRUD
  const openNodeModal = (parentId = '', existing = null) => {
    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? '✏️ Đổi tên nhánh' : (parentId ? '＋ Thêm chủ đề / nhánh con' : '＋ Thêm bài mới')}</h3>
      <input id="nd-name" class="inp mt-4" value="${esc(existing?.name || '')}" placeholder="Nhập tên..." />
      <div class="flex justify-end gap-2 mt-5">
        <button class="btn btn-outline" id="nd-c">Hủy</button>
        <button class="btn btn-primary" id="nd-ok">Lưu</button>
      </div>
    `, 'max-w-sm');
    $('#nd-c', body).onclick = closeModal;
    $('#nd-ok', body).onclick = async () => {
      const name = $('#nd-name', body).value.trim();
      if (!name) return toast('Hãy nhập tên!', 'warn');
      if (existing) {
        existing.name = name;
      } else {
        state.config.nodes.push({ id: uid('ND'), subjectId, parentId: parentId || '', name });
      }
      closeModal();
      await saveConfig('Update topic tree');
      rerender();
    };
  };

  $('#btn-add-lesson')?.addEventListener('click', () => openNodeModal('', null));
  container.querySelectorAll('[data-add-child]').forEach((btn) => {
    btn.addEventListener('click', () => openNodeModal(btn.dataset.addChild, null));
  });
  container.querySelectorAll('[data-edit-node]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = state.config.nodes.find((x) => x.id === btn.dataset.editNode);
      if (n) openNodeModal(n.parentId, n);
    });
  });
  container.querySelectorAll('[data-del-node]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delNode;
      const ids = getNodeWithDescendants(id);
      confirmDialog('Xóa nhánh này?', 'Các nhánh con cũng sẽ bị xóa. Câu hỏi sẽ được bỏ gán khỏi nhánh này (không bị xóa câu hỏi).', 'Xóa', async () => {
        state.config.nodes = state.config.nodes.filter((n) => !ids.has(n.id));
        state.questions.forEach((q) => {
          q.nodeIds = (q.nodeIds || []).filter((nid) => !ids.has(nid));
        });
        await saveConfig('Delete topic node');
        await saveQuestions('Detach questions from deleted node');
        rerender();
      });
    });
  });
}

// ==========================================================
// Subject Edit Modal (kept from MCQ: bg image, icon, colors, name)
// ==========================================================
export function openSubjectModal(subjId, rerender) {
  const existing = subjId ? state.config.subjects.find((s) => s.id === subjId) : null;
  const draft = existing ? { ...existing } : { id: uid('SUB'), n: '', e: '📚', c1: '#0ea5e9', c2: '#2563eb', bg: '' };

  const renderModal = () => {
    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? '✏️ Chỉnh sửa môn học' : '＋ Thêm môn học mới'}</h3>
      <div id="sj-preview" class="rounded-2xl p-5 text-white ts mt-3" style="${subjectBgStyle(draft)}">
        <div class="text-3xl">${esc(draft.e)}</div>
        <div class="text-xl font-extrabold mt-1">${esc(draft.n || 'Tên môn')}</div>
      </div>
      <div class="grid grid-cols-4 gap-2 mt-3">
        <div>
          <label class="text-xs font-semibold text-slate-600">Ký hiệu</label>
          <input id="sj-e" class="inp mt-1 text-center" value="${esc(draft.e)}" />
        </div>
        <div class="col-span-3">
          <label class="text-xs font-semibold text-slate-600">Tên môn</label>
          <input id="sj-n" class="inp mt-1" value="${esc(draft.n)}" placeholder="VD: Địa lí" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3 mt-3">
        <div>
          <label class="text-xs font-semibold text-slate-600">Màu 1</label>
          <input id="sj-c1" type="color" class="w-full h-10 rounded-lg cursor-pointer mt-1" value="${esc(draft.c1)}" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Màu 2</label>
          <input id="sj-c2" type="color" class="w-full h-10 rounded-lg cursor-pointer mt-1" value="${esc(draft.c2)}" />
        </div>
      </div>
      <div class="flex flex-wrap gap-2 mt-3">
        <label class="btn btn-outline btn-sm cursor-pointer">
          🖼️ Chọn hình nền
          <input id="sj-bg" type="file" accept="image/*" class="hidden" />
        </label>
        ${draft.bg ? `<button id="sj-bg-clear" class="btn btn-soft-danger btn-sm">Bỏ hình nền</button>` : ''}
      </div>
      <div class="flex items-center justify-between gap-2 mt-6">
        ${existing ? `<button id="sj-del" class="btn btn-soft-danger btn-sm">🗑 Xóa môn</button>` : `<span></span>`}
        <div class="flex gap-2">
          <button id="sj-cancel" class="btn btn-outline">Hủy</button>
          <button id="sj-save" class="btn btn-primary">Lưu</button>
        </div>
      </div>
    `, 'max-w-md');

    const updatePv = () => {
      const pv = $('#sj-preview', body);
      pv.style.cssText = subjectBgStyle(draft);
      pv.innerHTML = `<div class="text-3xl">${esc(draft.e)}</div><div class="text-xl font-extrabold mt-1">${esc(draft.n || 'Tên môn')}</div>`;
    };
    $('#sj-e', body).oninput = (e) => { draft.e = e.target.value; updatePv(); };
    $('#sj-n', body).oninput = (e) => { draft.n = e.target.value; updatePv(); };
    $('#sj-c1', body).oninput = (e) => { draft.c1 = e.target.value; updatePv(); };
    $('#sj-c2', body).oninput = (e) => { draft.c2 = e.target.value; updatePv(); };
    $('#sj-bg', body).onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      draft.bg = await readImageFile(f, 800, 0.78);
      renderModal();
    };
    $('#sj-bg-clear', body)?.addEventListener('click', () => { draft.bg = ''; renderModal(); });
    $('#sj-cancel', body).onclick = closeModal;
    $('#sj-del', body)?.addEventListener('click', () => {
      closeModal();
      confirmDialog('Xóa môn học?', `Môn “${existing.n}” sẽ bị xóa khỏi Question Bank.`, 'Xóa', async () => {
        state.config.subjects = state.config.subjects.filter((x) => x.id !== existing.id);
        await saveConfig('Delete subject');
        rerender();
      });
    });
    $('#sj-save', body).onclick = async () => {
      if (!draft.n.trim()) return toast('Hãy nhập tên môn!', 'warn');
      draft.n = draft.n.trim();
      draft.e = draft.e || '📚';
      if (existing) {
        const idx = state.config.subjects.findIndex((x) => x.id === existing.id);
        if (idx >= 0) state.config.subjects[idx] = draft;
      } else {
        state.config.subjects.push(draft);
      }
      closeModal();
      await saveConfig('Save subject');
      rerender();
    };
  };
  renderModal();
}

// ==========================================================
// Difficulty Levels & Per-Difficulty Rush Time Settings Modal
// ==========================================================
export function openDifficultySettingsModal(rerender) {
  const list = structuredClone(state.config.difficulties || []);

  const render = () => {
    const body = openModal(`
      <h3 class="text-lg font-bold">⏱️ Độ khó & Thời gian (Question Rush)</h3>
      <p class="text-xs text-slate-500 mt-1">Chỉnh màu sắc và thời gian chuẩn (phút : giây) cho từng mức độ khó. Có thể thêm mức độ khó mới.</p>
      <div class="space-y-2.5 mt-4">
        ${list.map((d, i) => {
          const m = Math.floor((d.seconds || 60) / 60);
          const s = (d.seconds || 60) % 60;
          return `
            <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
              <input type="color" value="${esc(d.color)}" data-dc="${i}" class="w-9 h-9 rounded cursor-pointer border-0 bg-transparent" />
              <input class="inp flex-1 min-w-[130px] font-semibold" value="${esc(d.label)}" data-dl="${i}" />
              <div class="flex items-center gap-1 text-xs font-semibold text-slate-600">
                <input type="number" min="0" value="${m}" data-dm="${i}" class="inp !w-14 !py-1 text-center" />p
                <input type="number" min="0" max="59" value="${s}" data-ds="${i}" class="inp !w-14 !py-1 text-center" />g
              </div>
              ${d.id !== 'unknown' ? `<button class="btn btn-soft-danger btn-sm" data-ddel="${i}">✕</button>` : ''}
            </div>
          `;
        }).join('')}
      </div>
      <button id="df-add" class="btn btn-outline btn-sm mt-3">＋ Thêm độ khó</button>
      <div class="flex justify-end gap-2 mt-6">
        <button id="df-cancel" class="btn btn-outline">Hủy</button>
        <button id="df-save" class="btn btn-primary">Lưu cài đặt</button>
      </div>
    `, 'max-w-lg');

    const sync = () => {
      list.forEach((d, i) => {
        const c = $(`[data-dc="${i}"]`, body);
        const l = $(`[data-dl="${i}"]`, body);
        const m = $(`[data-dm="${i}"]`, body);
        const s = $(`[data-ds="${i}"]`, body);
        if (c) d.color = c.value;
        if (l) d.label = l.value.trim() || d.label;
        if (m && s) d.seconds = Math.max(5, Number(m.value || 0) * 60 + Number(s.value || 0));
      });
    };
    $('#df-add', body).onclick = () => {
      sync();
      list.push({ id: uid('diff'), label: 'Mức mới', color: '#0ea5e9', seconds: 90 });
      render();
    };
    body.querySelectorAll('[data-ddel]').forEach((btn) => {
      btn.onclick = () => {
        sync();
        list.splice(Number(btn.dataset.ddel), 1);
        render();
      };
    });
    $('#df-cancel', body).onclick = closeModal;
    $('#df-save', body).onclick = async () => {
      sync();
      state.config.difficulties = list;
      closeModal();
      await saveConfig('Update difficulties & rush timings');
      rerender();
    };
  };
  render();
}
