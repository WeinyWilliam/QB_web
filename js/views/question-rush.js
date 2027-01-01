// ==========================================================
// Question Rush & Short Tests
// Matching Question_rush1-1.png and Qrush_start1..4-1.png
// - Normal Rush: per-question countdown (TLE auto-advance)
// - Short Test (Dev created): global countdown (no per-question limit)
// - Review past Rush sessions (sort by time, filter correct/wrong/TLE)
// ==========================================================

import {
  state,
  isDevMode,
  getSubject,
  getChildNodes,
  getNodeWithDescendants,
  getAttempt,
  saveConfig,
} from '../store.js';
import { RUSH_PACES } from '../constants.js';
import {
  $,
  esc,
  shuffle,
  openModal,
  closeModal,
  confirmDialog,
  uid,
  toast,
  formatDuration,
  formatDateVN,
  subjectBgStyle,
} from '../utils.js';
import { launchQuizSession } from './quiz-engine.js';

export function renderQuestionRush(container, rerender) {
  const dev = isDevMode();
  const subjects = state.config.subjects || [];
  const shortTests = state.config.shortTests || [];
  const sessions = state.user.rushSessions || [];

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-7">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl md:text-3xl font-extrabold text-slate-900">⚡ Question Rush</h1>
        </div>
        ${dev ? `<button id="btn-new-short" class="btn btn-primary btn-sm">＋ Tạo Short test</button>` : ''}
      </div>

      <!-- Info Banner (matching Question_rush1-1.png) -->
      <div class="p-5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-4">
        <div class="text-3xl shrink-0">⚡</div>
        <div>
          <h2 class="font-bold text-slate-900">What is Question Rush?</h2>
          <p class="text-sm text-slate-600 mt-1 leading-relaxed">
            Chế độ luyện tốc độ dùng chung ngân hàng câu hỏi với Question Bank. Chọn môn, chủ đề, độ khó, số câu và tốc độ — mỗi câu sẽ có đồng hồ đếm ngược riêng (hết giờ đánh giá <b>TLE</b> và tự chuyển câu tiếp theo).
          </p>
        </div>
      </div>

      <!-- Subject Start Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        ${subjects.map((s) => {
          const count = state.questions.filter((q) => q.subject === s.id).length;
          return `
            <div class="subject-card flex flex-col justify-between" style="${subjectBgStyle(s)}" data-start-rush="${esc(s.id)}">
              <div>
                <div class="flex items-center gap-2">
                  <span class="text-2xl">${esc(s.e)}</span>
                  <h3 class="text-2xl font-extrabold ts">${esc(s.n)}</h3>
                </div>
                <div class="text-sm font-semibold opacity-90 mt-1 ts">${count} questions</div>
              </div>
              <div class="mt-6">
                <span class="open-pill">Start ›</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Posted Short Tests (global countdown, no per-question limit) -->
      <section class="space-y-3">
        <h2 class="text-xl font-extrabold text-slate-900">⏱️ Short Tests</h2>
        ${shortTests.length ? `
          <div class="grid sm:grid-cols-2 gap-4">
            ${shortTests.map((st) => {
              const s = getSubject(st.subjectId);
              return `
                <div class="card p-4 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 mb-1">
                      <span class="text-[11px] font-bold text-white px-2 py-0.5 rounded" style="${subjectBgStyle(s)}">${esc(s.e)} ${esc(s.n)}</span>
                      <span class="text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">${st.count} câu • ${Math.round((st.totalTimeSec || 600) / 60)} phút</span>
                    </div>
                    <div class="font-bold text-slate-900 truncate">${esc(st.title)}</div>
                  </div>
                  <div class="flex gap-1.5 shrink-0">
                    <button class="btn btn-primary btn-sm" data-run-short="${esc(st.id)}">Start ›</button>
                    ${dev ? `<button class="btn btn-soft-danger btn-sm" data-del-short="${esc(st.id)}">🗑</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="card p-6 text-center text-sm text-slate-400">Chưa có Short test nào được đăng.</div>`}
      </section>

      <!-- Recent Rush Sessions -->
      <section class="space-y-3">
        <h2 class="text-xl font-extrabold text-slate-900">🕒 Recent Sessions</h2>
        ${sessions.length ? `
          <div class="space-y-2.5">
            ${sessions.map((ss) => {
              const ok = (ss.items || []).filter((i) => i.status === 'correct').length;
              const tot = (ss.items || []).length;
              const pct = tot ? Math.round((ok / tot) * 100) : 0;
              return `
                <div class="card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="font-bold text-slate-900">${esc(ss.title || `${tot} questions`)}</div>
                    <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                      <span>⏱ ${formatDuration(ss.totalTime)}</span>
                      <span>🎯 ${ok}/${tot} (${pct}%)</span>
                      <span>📅 ${formatDateVN(ss.createdAt)}</span>
                      ${ss.pace ? `<span>⚡ ${esc(ss.pace)}</span>` : ''}
                    </div>
                  </div>
                  <button class="btn btn-outline btn-sm" data-review-sess="${esc(ss.id)}">Review ›</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="card p-6 text-center text-sm text-slate-400">${dev ? 'Chưa có phiên Rush nào.' : 'Lịch sử các phiên Rush chỉ lưu trong Dev mode.'}</div>`}
      </section>
    </div>
  `;

  container.querySelectorAll('[data-start-rush]').forEach((card) => {
    card.onclick = () => openRushWizard(card.dataset.startRush);
  });

  container.querySelectorAll('[data-run-short]').forEach((btn) => {
    btn.onclick = () => {
      const st = state.config.shortTests.find((x) => x.id === btn.dataset.runShort);
      if (!st) return;
      const nodeSet = new Set();
      (st.nodeIds || []).forEach((id) => getNodeWithDescendants(id).forEach((x) => nodeSet.add(x)));
      let pool = state.questions.filter((q) => {
        if (st.subjectId && q.subject !== st.subjectId) return false;
        if (nodeSet.size && !(q.nodeIds || []).some((id) => nodeSet.has(id))) return false;
        if (st.difficulties?.length && !st.difficulties.includes(q.difficulty || 'unknown')) return false;
        return true;
      });
      pool = shuffle(pool).slice(0, st.count || 10);
      launchQuizSession({
        title: st.title,
        questions: pool,
        backHash: '#/rush',
        mode: 'short-test',
        totalTimeSec: st.totalTimeSec || 600,
        meta: { subjectId: st.subjectId },
      });
    };
  });

  container.querySelectorAll('[data-del-short]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.delShort;
      confirmDialog('Xóa Short test?', 'Bài Short test này sẽ bị xóa.', 'Xóa', async () => {
        state.config.shortTests = state.config.shortTests.filter((x) => x.id !== id);
        await saveConfig('Delete short test');
        rerender();
      });
    };
  });

  $('#btn-new-short')?.addEventListener('click', () => openCreateShortTestModal(rerender));

  container.querySelectorAll('[data-review-sess]').forEach((btn) => {
    btn.onclick = () => {
      const ss = state.user.rushSessions.find((x) => x.id === btn.dataset.reviewSess);
      if (ss) openSessionReviewModal(ss);
    };
  });
}

// ==========================================================
// Multi-step Question Rush Wizard (matching Qrush_start1..4-1.png)
// ==========================================================
function openRushWizard(subjectId) {
  const s = getSubject(subjectId);
  const subjNodes = state.config.nodes.filter((n) => n.subjectId === subjectId);
  const wiz = {
    step: 1,
    selectedNodes: new Set(subjNodes.map((n) => n.id)),
    selectedDiffs: new Set(state.config.difficulties.map((d) => d.id)),
    count: 10,
    customCount: '',
    skipCompleted: false,
    paceId: 'standard',
  };

  const getPool = () => {
    const allowed = new Set();
    wiz.selectedNodes.forEach((id) => getNodeWithDescendants(id).forEach((x) => allowed.add(x)));
    return state.questions.filter((q) => {
      if (q.subject !== subjectId) return false;
      if (subjNodes.length && wiz.selectedNodes.size && !(q.nodeIds || []).some((id) => allowed.has(id))) return false;
      if (wiz.selectedDiffs.size && !wiz.selectedDiffs.has(q.difficulty || 'unknown')) return false;
      if (wiz.skipCompleted && getAttempt(q.id)?.count > 0) return false;
      return true;
    });
  };

  const renderStep = () => {
    const pool = getPool();
    let html = '';

    if (wiz.step === 1) {
      const lessons = getChildNodes(subjectId, '');
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[340px]">
          <div class="md:col-span-5 flex flex-col justify-between">
            <div>
              <div class="text-xs font-semibold text-slate-400">Step 1 of 4 • ${esc(s.n)}</div>
              <h3 class="text-2xl font-extrabold text-slate-900 mt-1">Pick your topics</h3>
              <p class="text-sm text-slate-500 mt-2">Chọn các bài và chủ đề muốn luyện tốc độ.</p>
            </div>
          </div>
          <div class="md:col-span-7 space-y-2 max-h-[360px] overflow-y-auto pr-1">
            <div class="flex justify-end mb-2">
              <button id="wz-sel-all" class="btn btn-outline btn-sm">Select All / Clear</button>
            </div>
            ${lessons.length ? lessons.map((l) => {
              const ch = getChildNodes(subjectId, l.id);
              const lq = state.questions.filter((q) => q.subject === subjectId && (q.nodeIds || []).some((id) => getNodeWithDescendants(l.id).has(id))).length;
              return `
                <div class="border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <label class="flex items-center justify-between gap-2 cursor-pointer font-bold text-sm">
                    <span class="flex items-center gap-2">
                      <input type="checkbox" class="w-4 h-4" data-wz-node="${esc(l.id)}" ${wiz.selectedNodes.has(l.id) ? 'checked' : ''} />
                      ${esc(l.name)}
                    </span>
                    <span class="text-xs text-slate-400 font-normal">${lq} câu</span>
                  </label>
                  ${ch.map((c) => `
                    <label class="flex items-center gap-2 ml-6 text-xs cursor-pointer">
                      <input type="checkbox" class="w-4 h-4" data-wz-node="${esc(c.id)}" ${wiz.selectedNodes.has(c.id) ? 'checked' : ''} />
                      ${esc(c.name)}
                    </label>
                  `).join('')}
                </div>
              `;
            }).join('') : `<div class="p-4 rounded-xl bg-slate-50 text-sm text-slate-500">Môn này chưa phân chủ đề — sẽ lấy tất cả ${state.questions.filter((q) => q.subject === subjectId).length} câu.</div>`}
          </div>
        </div>
      `;
    } else if (wiz.step === 2) {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 2 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">Choose difficulty</h3>
            <p class="text-sm text-slate-500 mt-2">Trộn nhiều độ khó hoặc tập trung vào một mức độ nhất định.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5">
            ${state.config.difficulties.map((d) => {
              const on = wiz.selectedDiffs.has(d.id);
              return `
                <label class="flex items-center justify-between gap-3 p-4 rounded-xl border-2 cursor-pointer transition ${on ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                  <div class="flex items-center gap-3">
                    <input type="checkbox" class="w-4 h-4" data-wz-diff="${esc(d.id)}" ${on ? 'checked' : ''} />
                    <div>
                      <div class="font-bold text-slate-900 flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full" style="background:${d.color}"></span>
                        ${esc(d.label)}
                      </div>
                      <div class="text-xs text-slate-500">Thời gian chuẩn: ${d.seconds || 60}s / câu</div>
                    </div>
                  </div>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (wiz.step === 3) {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 3 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">How many questions?</h3>
            <p class="text-sm text-slate-500 mt-2">Có <b>${pool.length}</b> câu hỏi khớp bộ lọc hiện tại.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5">
            ${[[10, 'Quick session'], [20, 'Balanced practice'], [30, 'Focused sprint']].map(([n, desc]) => `
              <button data-wz-cnt="${n}" class="w-full text-left p-4 rounded-xl border-2 cursor-pointer transition ${wiz.count === n && !wiz.customCount ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                <div class="font-bold text-slate-900">${n} questions</div>
                <div class="text-xs text-slate-500">${desc}</div>
              </button>
            `).join('')}
            <div class="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <span class="text-sm font-semibold text-slate-700">Hoặc nhập số câu tùy chọn:</span>
              <input id="wz-custom-cnt" type="number" min="1" max="${Math.max(1, pool.length)}" class="inp !w-24 text-center font-bold" value="${esc(wiz.customCount)}" placeholder="VD: 15" />
            </div>
            <label class="flex items-center justify-between gap-3 pt-2 cursor-pointer">
              <div>
                <div class="text-sm font-bold text-slate-800">Skip completed questions</div>
                <div class="text-xs text-slate-500">Chỉ chọn những câu chưa từng làm trước đó.</div>
              </div>
              <input id="wz-skip" type="checkbox" class="w-5 h-5" ${wiz.skipCompleted ? 'checked' : ''} />
            </label>
          </div>
        </div>
      `;
    } else {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 4 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">Set your pace</h3>
            <p class="text-sm text-slate-500 mt-2">Chọn tốc độ đếm ngược cho từng câu hỏi.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5">
            ${RUSH_PACES.map((p) => `
              <button data-wz-pace="${p.id}" class="w-full text-left p-4 rounded-xl border-2 cursor-pointer flex items-center justify-between transition ${wiz.paceId === p.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                <div>
                  <div class="font-bold text-slate-900 flex items-center gap-2">
                    ${p.label}
                    ${p.recommended ? `<span class="text-[10px] font-bold bg-sky-500 text-white px-2 py-0.5 rounded-full">Recommended</span>` : ''}
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">${p.desc}</div>
                </div>
                <span class="text-2xl">${p.icon}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    const body = openModal(`
      <div class="flex justify-end mb-2"><button id="wz-close" class="text-slate-400 hover:text-slate-800 text-lg cursor-pointer">✕</button></div>
      ${html}
      <div class="flex items-center justify-between pt-5 mt-5 border-t border-slate-100">
        <button id="wz-back" class="btn btn-outline">${wiz.step === 1 ? 'Đóng' : 'Back'}</button>
        <button id="wz-next" class="btn btn-dark">${wiz.step === 4 ? 'Start rush ›' : 'Continue ›'}</button>
      </div>
    `, 'max-w-3xl');

    $('#wz-close', body).onclick = closeModal;
    $('#wz-back', body).onclick = () => {
      if (wiz.step === 1) closeModal();
      else { wiz.step--; renderStep(); }
    };
    $('#wz-next', body).onclick = () => {
      if (wiz.step < 4) { wiz.step++; renderStep(); return; }
      const desired = wiz.customCount ? Number(wiz.customCount) : wiz.count;
      const chosen = shuffle(getPool()).slice(0, Math.max(1, desired));
      if (!chosen.length) return toast('Không có câu hỏi nào khớp bộ lọc!', 'warn');
      const pace = RUSH_PACES.find((p) => p.id === wiz.paceId) || RUSH_PACES[2];
      closeModal();
      launchQuizSession({
        title: `Rush ${s.n} (${chosen.length} câu)`,
        questions: chosen,
        backHash: '#/rush',
        mode: 'rush',
        paceMult: pace.mult,
        meta: { subjectId, paceLabel: pace.label },
      });
    };

    $('#wz-sel-all', body)?.addEventListener('click', () => {
      if (wiz.selectedNodes.size === subjNodes.length) wiz.selectedNodes.clear();
      else wiz.selectedNodes = new Set(subjNodes.map((n) => n.id));
      renderStep();
    });
    body.querySelectorAll('[data-wz-node]').forEach((cb) => {
      cb.onchange = () => { cb.checked ? wiz.selectedNodes.add(cb.dataset.wzNode) : wiz.selectedNodes.delete(cb.dataset.wzNode); };
    });
    body.querySelectorAll('[data-wz-diff]').forEach((cb) => {
      cb.onchange = () => { cb.checked ? wiz.selectedDiffs.add(cb.dataset.wzDiff) : wiz.selectedDiffs.delete(cb.dataset.wzDiff); renderStep(); };
    });
    body.querySelectorAll('[data-wz-cnt]').forEach((b) => {
      b.onclick = () => { wiz.count = Number(b.dataset.wzCnt); wiz.customCount = ''; renderStep(); };
    });
    $('#wz-custom-cnt', body)?.addEventListener('input', (e) => { wiz.customCount = e.target.value; });
    $('#wz-skip', body)?.addEventListener('change', (e) => { wiz.skipCompleted = e.target.checked; renderStep(); });
    body.querySelectorAll('[data-wz-pace]').forEach((b) => {
      b.onclick = () => { wiz.paceId = b.dataset.wzPace; renderStep(); };
    });
  };
  renderStep();
}

// ==========================================================
// Session Review Modal (Sort by time + Filter correct/wrong/TLE)
// ==========================================================
function openSessionReviewModal(ss) {
  let filter = 'all';
  let sortAsc = false;

  const render = () => {
    let items = (ss.items || []).slice();
    if (filter !== 'all') items = items.filter((i) => i.status === filter);
    items.sort((a, b) => sortAsc ? a.seconds - b.seconds : b.seconds - a.seconds);

    const body = openModal(`
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Review: ${esc(ss.title || 'Rush Session')}</h3>
          <div class="text-xs text-slate-500">${formatDateVN(ss.createdAt)} • Tổng ${formatDuration(ss.totalTime)}</div>
        </div>
        <button id="rv-close" class="btn btn-ghost btn-sm text-lg">✕</button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 my-3">
        <div class="flex flex-wrap gap-1.5">
          ${[['all', 'Tất cả'], ['correct', 'Đúng'], ['wrong', 'Sai'], ['tle', 'TLE']].map(([k, v]) => `
            <button data-rv-f="${k}" class="btn btn-sm ${filter === k ? 'btn-dark' : 'btn-outline'}">${v}</button>
          `).join('')}
        </div>
        <button id="rv-sort" class="btn btn-outline btn-sm">⏱ Sắp xếp: ${sortAsc ? 'Nhanh → Chậm' : 'Chậm → Nhanh'}</button>
      </div>
      <div class="space-y-2 max-h-[55vh] overflow-y-auto">
        ${items.map((it) => {
          const badge = it.status === 'correct'
            ? `<span class="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">✓ Đúng</span>`
            : it.status === 'wrong'
              ? `<span class="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">✕ Sai</span>`
              : `<span class="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">⏰ TLE</span>`;
          const topicNames = (it.nodeIds || []).map((id) => state.config.nodes.find((n) => n.id === id)?.name).filter(Boolean).join(', ');
          return `
            <a href="#/quiz/single/${esc(it.qid)}" onclick="document.getElementById('modal-root').click()" class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 no-underline">
              <div class="min-w-0">
                <div class="font-mono text-xs font-bold text-sky-700">${esc(it.qid)}</div>
                <div class="text-xs text-slate-500 truncate">${esc(topicNames || 'Chưa xác định')}</div>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="font-mono text-xs font-semibold text-slate-600">${formatDuration(it.seconds)}</span>
                ${badge}
              </div>
            </a>
          `;
        }).join('') || `<div class="p-6 text-center text-sm text-slate-400">Không có câu khớp bộ lọc.</div>`}
      </div>
    `, 'max-w-xl');

    $('#rv-close', body).onclick = closeModal;
    $('#rv-sort', body).onclick = () => { sortAsc = !sortAsc; render(); };
    body.querySelectorAll('[data-rv-f]').forEach((b) => { b.onclick = () => { filter = b.dataset.rvF; render(); }; });
  };
  render();
}

// ==========================================================
// Dev mode — Create Short Test (global timer, no per-question limit)
// ==========================================================
function openCreateShortTestModal(rerender) {
  const subjId = state.config.subjects[0]?.id || '';
  const body = openModal(`
    <h3 class="text-lg font-bold">＋ Tạo Short Test (giới hạn tổng thời gian)</h3>
    <div class="space-y-3 mt-4">
      <div>
        <label class="text-xs font-semibold text-slate-600">Tên bài Short test</label>
        <input id="st-title" class="inp mt-1" placeholder="VD: Short Test Toán 10 phút" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold text-slate-600">Môn học</label>
          <select id="st-subj" class="inp mt-1">
            ${state.config.subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.e)} ${esc(s.n)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Số câu hỏi</label>
          <input id="st-cnt" type="number" min="1" value="10" class="inp mt-1" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tổng thời gian (phút)</label>
          <input id="st-min" type="number" min="0" value="10" class="inp mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Giây</label>
          <input id="st-sec" type="number" min="0" max="59" value="0" class="inp mt-1" />
        </div>
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Độ khó (bỏ trống = tất cả)</label>
        <div class="flex flex-wrap gap-2 mt-1">
          ${state.config.difficulties.map((d) => `
            <label class="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg cursor-pointer">
              <input type="checkbox" value="${esc(d.id)}" data-st-diff /> ${esc(d.label)}
            </label>
          `).join('')}
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-6">
      <button class="btn btn-outline" id="st-c">Hủy</button>
      <button class="btn btn-primary" id="st-ok">Đăng Short test</button>
    </div>
  `, 'max-w-md');

  $('#st-c', body).onclick = closeModal;
  $('#st-ok', body).onclick = async () => {
    const title = $('#st-title', body).value.trim();
    if (!title) return toast('Hãy nhập tên Short test!', 'warn');
    const totalTimeSec = Math.max(30, Number($('#st-min', body).value || 0) * 60 + Number($('#st-sec', body).value || 0));
    state.config.shortTests.push({
      id: uid('ST'),
      title,
      subjectId: $('#st-subj', body).value || subjId,
      count: Math.max(1, Number($('#st-cnt', body).value || 10)),
      totalTimeSec,
      difficulties: [...body.querySelectorAll('[data-st-diff]:checked')].map((x) => x.value),
      nodeIds: [],
    });
    closeModal();
    await saveConfig('Add short test');
    rerender();
  };
}
