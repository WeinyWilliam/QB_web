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
  getDifficulty,
  getChildNodes,
  getAssignableTopics,
  getNodeBreadcrumb,
  getNodeWithDescendants,
  getAttempt,
  saveConfig,
} from '../store.js';
import { RUSH_PACES, QUESTION_TYPES, QUESTION_TYPE_SHORT } from '../constants.js';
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
          <h1 class="text-2xl md:text-3xl font-extrabold text-slate-900"> Question Rush</h1>
        </div> ${dev ? `<button id="btn-new-short" class="btn btn-primary btn-sm">＋ Tạo Short test</button>` : ''}
      </div>

      <!-- Info Banner (matching Question_rush1-1.png) -->
      <div class="p-5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-4">
        <div class="text-3xl shrink-0"></div>
        <div>
          <h2 class="font-bold text-slate-900">What is Question Rush?</h2>
          <p class="text-sm text-slate-600 mt-1 leading-relaxed"> Chế độ luyện tốc độ dùng chung ngân hàng câu hỏi với Question Bank. Chọn môn, chủ đề, độ khó, số câu và tốc độ — mỗi câu sẽ có đồng hồ đếm ngược riêng (hết giờ đánh giá <b>TLE</b> và tự chuyển câu tiếp theo).
          </p>
        </div>
      </div>

      <!-- Subject Start Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5"> ${subjects.map((s) => {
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
            </div> `;
        }).join('')}
      </div>

      <!-- Posted Short Tests (global countdown, no per-question limit) -->
      <section class="space-y-3">
        <h2 class="text-xl font-extrabold text-slate-900"> Short Tests</h2> ${shortTests.length ? `
          <div class="grid sm:grid-cols-2 gap-4"> ${shortTests.map((st) => {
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
                    <button class="btn btn-primary btn-sm" data-run-short="${esc(st.id)}">Start ›</button> ${dev ? `<button class="btn btn-soft-danger btn-sm" data-del-short="${esc(st.id)}">Xóa</button>` : ''}
                  </div>
                </div> `;
            }).join('')}
          </div> ` : `<div class="card p-6 text-center text-sm text-slate-400">Chưa có Short test nào được đăng.</div>`}
      </section>

      <!-- Recent Rush Sessions -->
      <section class="space-y-3">
        <h2 class="text-xl font-extrabold text-slate-900"> Recent Sessions</h2> ${sessions.length ? `
          <div class="space-y-2.5"> ${sessions.map((ss) => {
              const ok = (ss.items || []).filter((i) => i.status === 'correct').length;
              const tot = (ss.items || []).length;
              const pct = tot ? Math.round((ok / tot) * 100) : 0;
              return `
                <div class="card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="font-bold text-slate-900">${esc(ss.title || `${tot} questions`)}</div>
                    <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                      <span> ${formatDuration(ss.totalTime)}</span>
                      <span> ${ok}/${tot} (${pct}%)</span>
                      <span> ${formatDateVN(ss.createdAt)}</span> ${ss.pace ? `<span> ${esc(ss.pace)}</span>` : ''}
                    </div>
                  </div>
                  <button class="btn btn-outline btn-sm" data-review-sess="${esc(ss.id)}">Review ›</button>
                </div> `;
            }).join('')}
          </div> ` : `<div class="card p-6 text-center text-sm text-slate-400">${dev ? 'Chưa có phiên Rush nào.' : 'Lịch sử các phiên Rush chỉ lưu trong Dev mode.'}</div>`}
      </section>
    </div> `;

  container.querySelectorAll('[data-start-rush]').forEach((card) => {
    card.onclick = () => openRushWizard(card.dataset.startRush);
  });

  container.querySelectorAll('[data-run-short]').forEach((btn) => {
    btn.onclick = () => {
      const st = state.config.shortTests.find((x) => x.id === btn.dataset.runShort);
      if (!st) return;

      let chosen = [];
      if (Array.isArray(st.rules) && st.rules.length) {
        // Manual rule-based selection (no duplicates)
        const usedIds = new Set();
        st.rules.forEach((rule) => {
          const want = Math.max(0, Number(rule.count || 0));
          if (!want) return;
          const allowedNodes = rule.nodeId ? getNodeWithDescendants(rule.nodeId) : null;
          const candidates = state.questions.filter((q) => {
            if (usedIds.has(q.id)) return false;
            if (st.subjectId && q.subject !== st.subjectId) return false;
            if (allowedNodes && !(q.nodeIds || []).some((id) => allowedNodes.has(id))) return false;
            if (rule.difficulty && (q.difficulty || 'unknown') !== rule.difficulty) return false;
            if (rule.type && q.type !== rule.type) return false;
            return true;
          });
          shuffle(candidates).slice(0, want).forEach((q) => {
            usedIds.add(q.id);
            chosen.push(q);
          });
        });
      } else {
        // Random mode
        const nodeSet = new Set();
        (st.nodeIds || []).forEach((id) => getNodeWithDescendants(id).forEach((x) => nodeSet.add(x)));
        const pool = state.questions.filter((q) => {
          if (st.subjectId && q.subject !== st.subjectId) return false;
          if (nodeSet.size && !(q.nodeIds || []).some((id) => nodeSet.has(id))) return false;
          if (st.difficulties?.length && !st.difficulties.includes(q.difficulty || 'unknown')) return false;
          if (st.types?.length && !st.types.includes(q.type)) return false;
          return true;
        });
        chosen = shuffle(pool).slice(0, st.count || 10);
      }

      if (!chosen.length) {
        toast('Không đủ câu hỏi khớp cấu hình Short test này!', 'warn');
        return;
      }

      const mins = Math.round((st.totalTimeSec || 600) / 60);
      confirmDialog(
        `Bắt đầu "${st.title}"?`,
        `Bài gồm ${chosen.length} câu hỏi, tổng thời gian ${mins} phút. Đồng hồ sẽ chạy liên tục (không thể tạm dừng), bạn chỉ chọn đáp án và sẽ xem kết quả sau khi bấm Finish.`,
        'Bắt đầu',
        () => {
          launchQuizSession({
            title: st.title,
            questions: chosen,
            backHash: '#/rush',
            mode: 'short-test',
            totalTimeSec: st.totalTimeSec || 600,
            meta: { subjectId: st.subjectId },
          });
        },
        false
      );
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
      location.hash = `#/rush/review/${encodeURIComponent(btn.dataset.reviewSess)}`;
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
            </div> ${lessons.length ? lessons.map((l) => {
              const ch = getChildNodes(subjectId, l.id);
              const lq = state.questions.filter((q) => q.subject === subjectId && (q.nodeIds || []).some((id) => getNodeWithDescendants(l.id).has(id))).length;
              return `
                <div class="border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <label class="flex items-center justify-between gap-2 cursor-pointer font-bold text-sm">
                    <span class="flex items-center gap-2">
                      <input type="checkbox" class="w-4 h-4" data-wz-node="${esc(l.id)}" ${wiz.selectedNodes.has(l.id) ? 'checked' : ''} /> ${esc(l.name)}
                    </span>
                    <span class="text-xs text-slate-400 font-normal">${lq} câu</span>
                  </label> ${ch.map((c) => `
                    <label class="flex items-center gap-2 ml-6 text-xs cursor-pointer">
                      <input type="checkbox" class="w-4 h-4" data-wz-node="${esc(c.id)}" ${wiz.selectedNodes.has(c.id) ? 'checked' : ''} /> ${esc(c.name)}
                    </label> `).join('')}
                </div> `;
            }).join('') : `<div class="p-4 rounded-xl bg-slate-50 text-sm text-slate-500">Môn này chưa phân chủ đề — sẽ lấy tất cả ${state.questions.filter((q) => q.subject === subjectId).length} câu.</div>`}
          </div>
        </div> `;
    } else if (wiz.step === 2) {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 2 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">Choose difficulty</h3>
            <p class="text-sm text-slate-500 mt-2">Trộn nhiều độ khó hoặc tập trung vào một mức độ nhất định.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5"> ${state.config.difficulties.map((d) => {
              const on = wiz.selectedDiffs.has(d.id);
              return `
                <label class="flex items-center justify-between gap-3 p-4 rounded-xl border-2 cursor-pointer transition ${on ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                  <div class="flex items-center gap-3">
                    <input type="checkbox" class="w-4 h-4" data-wz-diff="${esc(d.id)}" ${on ? 'checked' : ''} />
                    <div>
                      <div class="font-bold text-slate-900 flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full" style="background:${d.color}"></span> ${esc(d.label)}
                      </div>
                      <div class="text-xs text-slate-500">Thời gian chuẩn: ${d.seconds || 60}s / câu</div>
                    </div>
                  </div>
                </label> `;
            }).join('')}
          </div>
        </div> `;
    } else if (wiz.step === 3) {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 3 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">How many questions?</h3>
            <p class="text-sm text-slate-500 mt-2">Có <b>${pool.length}</b> câu hỏi khớp bộ lọc hiện tại.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5"> ${[[10, 'Quick session'], [20, 'Balanced practice'], [30, 'Focused sprint']].map(([n, desc]) => `
              <button data-wz-cnt="${n}" class="w-full text-left p-4 rounded-xl border-2 cursor-pointer transition ${wiz.count === n && !wiz.customCount ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                <div class="font-bold text-slate-900">${n} questions</div>
                <div class="text-xs text-slate-500">${desc}</div>
              </button> `).join('')}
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
        </div> `;
    } else {
      html = `
        <div class="grid md:grid-cols-12 gap-6 min-h-[300px]">
          <div class="md:col-span-5">
            <div class="text-xs font-semibold text-slate-400">Step 4 of 4 • ${esc(s.n)}</div>
            <h3 class="text-2xl font-extrabold text-slate-900 mt-1">Set your pace</h3>
            <p class="text-sm text-slate-500 mt-2">Chọn tốc độ đếm ngược cho từng câu hỏi.</p>
          </div>
          <div class="md:col-span-7 space-y-2.5"> ${RUSH_PACES.map((p) => `
              <button data-wz-pace="${p.id}" class="w-full text-left p-4 rounded-xl border-2 cursor-pointer flex items-center justify-between transition ${wiz.paceId === p.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'}">
                <div>
                  <div class="font-bold text-slate-900 flex items-center gap-2"> ${p.label}
                    ${p.recommended ? `<span class="text-[10px] font-bold bg-sky-500 text-white px-2 py-0.5 rounded-full">Recommended</span>` : ''}
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">${p.desc}</div>
                </div>
                <span class="text-2xl">${p.icon}</span>
              </button> `).join('')}
          </div>
        </div> `;
    }

    // Remove duplicate X button — openModal already provides #modal-top-close!
    const body = openModal(`
      ${html}
      <div class="flex items-center justify-between pt-5 mt-5 border-t border-slate-100">
        <button id="wz-back" class="btn btn-outline">${wiz.step === 1 ? 'Đóng' : 'Back'}</button>
        <button id="wz-next" class="btn btn-dark">${wiz.step === 4 ? 'Start rush ›' : 'Continue ›'}</button>
      </div> `, 'max-w-3xl');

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
      cb.onchange = () => {
        const nid = cb.dataset.wzNode;
        const descIds = getNodeWithDescendants(nid);
        if (cb.checked) {
          descIds.forEach((id) => wiz.selectedNodes.add(id));
        } else {
          descIds.forEach((id) => wiz.selectedNodes.delete(id));
        }
        // Keep parent checkboxes visually in sync when child toggles
        body.querySelectorAll('[data-wz-node]').forEach((other) => {
          other.checked = wiz.selectedNodes.has(other.dataset.wzNode);
        });
      };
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
// Dedicated Full-Page Session Results / Review
// Matching Check301.png, Check302.png, Check303.png
// ==========================================================
let reviewFilter = 'all';
let reviewSortAsc = false;

export function renderRushSessionReview(container, sessionId, rerender) {
  const ss = (state.user.rushSessions || []).find((x) => x.id === sessionId);
  if (!ss) {
    container.innerHTML = `
      <div class="max-w-xl mx-auto card p-10 text-center mt-10">
        <h2 class="text-lg font-bold text-slate-900">Không tìm thấy phiên làm bài</h2>
        <p class="text-sm text-slate-500 mt-1">Phiên này có thể đã bị xóa hoặc chưa được lưu.</p>
        <a href="#/rush" class="btn btn-primary btn-sm mt-5">‹ Back to Question Rush</a>
      </div> `;
    return;
  }

  const allItems = ss.items || [];
  const subj = getSubject(ss.subjectId);
  const total = allItems.length;
  const correctCount = allItems.filter((i) => i.status === 'correct').length;
  const accuracy = total ? Math.round((correctCount / total) * 100) : 0;

  // Compute best streak
  let bestStreak = 0;
  let curStreak = 0;
  allItems.forEach((it) => {
    if (it.status === 'correct') {
      curStreak++;
      if (curStreak > bestStreak) bestStreak = curStreak;
    } else {
      curStreak = 0;
    }
  });

  // Accuracy by topic (Check302 left card)
  const topicStats = {};
  allItems.forEach((it) => {
    const nids = (it.nodeIds && it.nodeIds.length) ? it.nodeIds : ['__unclassified__'];
    nids.forEach((nid) => {
      if (!topicStats[nid]) {
        const name = nid === '__unclassified__'
          ? 'Chưa xác định'
          : (state.config.nodes.find((n) => n.id === nid)?.name || nid);
        topicStats[nid] = { name, total: 0, correct: 0 };
      }
      topicStats[nid].total++;
      if (it.status === 'correct') topicStats[nid].correct++;
    });
  });

  // Time share by difficulty (Check302 right card - SVG Donut)
  const diffMap = {};
  let totalItemSec = 0;
  allItems.forEach((it) => {
    const q = state.questions.find((x) => x.id === it.qid);
    const did = it.difficulty || q?.difficulty || 'unknown';
    if (!diffMap[did]) diffMap[did] = { diff: getDifficulty(did), count: 0, seconds: 0 };
    diffMap[did].count++;
    diffMap[did].seconds += it.seconds || 0;
    totalItemSec += it.seconds || 0;
  });
  const diffEntries = Object.values(diffMap);
  const avgSec = total ? Math.round(totalItemSec / total) : 0;

  // Build SVG donut segments
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  let dashOffset = 0;
  const donutSegs = diffEntries.map((entry) => {
    const share = totalItemSec > 0 ? entry.seconds / totalItemSec : 1 / Math.max(1, diffEntries.length);
    const len = share * circ;
    const seg = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${esc(entry.diff.color)}" stroke-width="14" stroke-dasharray="${Math.max(2, len - 3)} ${circ}" stroke-dashoffset="${-dashOffset}" stroke-linecap="round" />`;
    dashOffset += len;
    return seg;
  }).join('');

  // Filtered & sorted question cards (Check303)
  let displayItems = allItems.map((it, idx) => ({ ...it, num: idx + 1 }));
  if (reviewFilter !== 'all') displayItems = displayItems.filter((i) => i.status === reviewFilter);
  displayItems.sort((a, b) => reviewSortAsc ? a.seconds - b.seconds : b.seconds - a.seconds);

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <a href="#/rush" class="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900 no-underline"> ‹ Back to Question Rush
      </a>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900">Session results</h1>
          <p class="text-xs text-slate-500 mt-1">${esc(ss.title || subj.n)} • ${formatDateVN(ss.createdAt)}${ss.pace ? ` • ${esc(ss.pace)}` : ''}</p>
        </div>
      </div>

      <!-- Check301: Session Analytics Strip -->
      <section class="space-y-2.5">
        <div class="text-sm font-semibold text-slate-600">Session analytics</div>
        <div class="card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
          <div class="p-5">
            <div class="text-xs font-semibold text-slate-500">Time</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">${formatDuration(ss.totalTime)}</div>
          </div>
          <div class="p-5">
            <div class="text-xs font-semibold text-slate-500">Correct</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">${correctCount}<span class="text-slate-400 font-bold">/${total}</span></div>
          </div>
          <div class="p-5">
            <div class="text-xs font-semibold text-slate-500">Accuracy</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">${accuracy}%</div>
          </div>
          <div class="p-5">
            <div class="text-xs font-semibold text-slate-500">Best Streak</div>
            <div class="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">${bestStreak}</div>
          </div>
        </div>
      </section>

      <!-- Check302: Accuracy by topic & Time share by difficulty -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="card p-6 space-y-4">
          <div>
            <h2 class="text-xl font-extrabold text-slate-900">${esc(subj.n)}</h2>
            <div class="text-xs text-slate-500 mt-0.5">Accuracy by topic</div>
          </div>
          <div class="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-500">
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> ≥ 85%</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-500"></span> 60 – 84%</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span> &lt; 60%</span>
          </div>
          <div class="space-y-4 pt-1"> ${Object.values(topicStats).map((ts) => {
              const pct = ts.total ? Math.round((ts.correct / ts.total) * 100) : 0;
              const barColor = pct >= 85 ? '#22c55e' : pct >= 60 ? '#f59e0b' : '#ef4444';
              return `
                <div class="flex items-center justify-between gap-4">
                  <div class="min-w-0 flex-1">
                    <div class="font-bold text-sm text-slate-900 truncate">${esc(ts.name)}</div>
                    <div class="text-[11px] text-slate-500">${ts.total} attempts</div>
                  </div>
                  <div class="w-36 h-2.5 rounded-full bg-slate-100 overflow-hidden shrink-0 relative">
                    <div class="h-full rounded-full" style="width:${Math.max(4, pct)}%; background:${barColor}"></div>
                  </div>
                  <div class="w-12 text-right font-extrabold text-lg text-slate-900 tabular-nums shrink-0">${pct}%</div>
                </div> `;
            }).join('')}
          </div>
        </div>

        <div class="card p-6 space-y-4">
          <div>
            <h2 class="text-xl font-extrabold text-slate-900">${esc(subj.n)}</h2>
            <div class="text-xs text-slate-500 mt-0.5">Time share by difficulty</div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="relative w-[140px] h-[140px] shrink-0">
              <svg viewBox="0 0 140 140" class="w-full h-full -rotate-90">
                <circle cx="70" cy="70" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="14" /> ${donutSegs}
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center">
                <div class="text-xl font-extrabold text-slate-900 tabular-nums">${avgSec}s</div>
                <div class="text-[11px] text-slate-500">avg</div>
              </div>
            </div>
            <div class="flex-1 w-full space-y-3"> ${diffEntries.map((entry) => {
                const dAvg = entry.count ? Math.round(entry.seconds / entry.count) : 0;
                const std = entry.diff.seconds || 60;
                return `
                  <div class="flex items-center justify-between gap-2 text-sm">
                    <div class="flex items-center gap-2 font-semibold text-slate-800">
                      <span class="w-2.5 h-2.5 rounded-full" style="background:${esc(entry.diff.color)}"></span> ${esc(entry.diff.label)}
                    </div>
                    <div class="text-right">
                      <div class="font-extrabold text-slate-900 tabular-nums">${dAvg}s</div>
                      <div class="text-[11px] text-slate-400">std ${std}s</div>
                    </div>
                  </div> `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- Check303: Question Review Grid -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-extrabold text-slate-900">Question review</h2>
          <div class="flex flex-wrap items-center gap-2"> ${[['all', 'Tất cả'], ['correct', 'Đúng'], ['wrong', 'Sai'], ['tle', 'TLE']].map(([k, v]) => `
              <button data-rr-f="${k}" class="btn btn-sm ${reviewFilter === k ? 'btn-dark' : 'btn-outline'}">${v}</button> `).join('')}
            <button id="rr-sort" class="btn btn-outline btn-sm">Sắp xếp: ${reviewSortAsc ? 'Nhanh → Chậm' : 'Chậm → Nhanh'}</button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"> ${displayItems.map((it) => {
            const q = state.questions.find((x) => x.id === it.qid);
            const diff = getDifficulty(it.difficulty || q?.difficulty);
            const dotCls = it.status === 'correct'
              ? 'bg-emerald-600 text-white'
              : it.status === 'wrong'
                ? 'bg-rose-600 text-white'
                : 'bg-amber-500 text-white';
            const sym = it.status === 'correct' ? '✓' : it.status === 'wrong' ? '✕' : '!';
            return `
              <a href="#/quiz/single/${esc(it.qid)}" class="card p-4 hover:border-sky-300 hover:shadow-sm transition no-underline block">
                <div class="flex items-center gap-2.5">
                  <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${dotCls}">${sym}</span>
                  <span class="font-bold text-slate-900 text-sm">Question ${it.num}</span>
                </div>
                <div class="text-xs text-slate-500 mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span class="font-semibold text-slate-700">${it.seconds}s</span>
                  <span>•</span>
                  <span>${esc(diff.label)}</span>
                  <span>•</span>
                  <span class="truncate">${esc(subj.n)}</span>
                </div>
              </a> `;
          }).join('') || `<div class="col-span-full card p-8 text-center text-sm text-slate-400">Không có câu khớp bộ lọc.</div>`}
        </div>
      </section>
    </div> `;

  container.querySelector('#rr-sort').onclick = () => { reviewSortAsc = !reviewSortAsc; rerender(); };
  container.querySelectorAll('[data-rr-f]').forEach((btn) => {
    btn.onclick = () => { reviewFilter = btn.dataset.rrF; rerender(); };
  });
}

// ==========================================================
// Dev mode — Create Short Test (Random OR Detailed Rule Config)
// ==========================================================
function openCreateShortTestModal(rerender) {
  let subjectId = state.config.subjects[0]?.id || '';
  let mode = 'random'; // 'random' | 'manual'
  let title = '';
  let minVal = 10;
  let secVal = 0;
  let randCount = 10;
  const randDiffs = new Set();
  const randTypes = new Set();
  const randNodes = new Set();
  let rules = [{ nodeId: '', difficulty: '', type: '', count: 5 }];

  const render = () => {
    const subjTopics = getAssignableTopics(subjectId);
    const body = openModal(`
      <h3 class="text-lg font-bold">Tạo Short Test (giới hạn tổng thời gian)</h3>
      <div class="space-y-4 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tên bài Short test</label>
          <input id="st-title" class="inp mt-1" value="${esc(title)}" placeholder="VD: Short Test Toán 10 phút" />
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="text-xs font-semibold text-slate-600">Môn học</label>
            <select id="st-subj" class="inp mt-1">
              ${state.config.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === subjectId ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-600">Phút</label>
            <input id="st-min" type="number" min="0" value="${minVal}" class="inp mt-1" />
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-600">Giây</label>
            <input id="st-sec" type="number" min="0" max="59" value="${secVal}" class="inp mt-1" />
          </div>
        </div>

        <!-- Mode toggle -->
        <div class="flex gap-2">
          <button type="button" id="st-mode-rand" class="btn btn-sm ${mode === 'random' ? 'btn-dark' : 'btn-outline'}">Ngẫu nhiên</button>
          <button type="button" id="st-mode-manual" class="btn btn-sm ${mode === 'manual' ? 'btn-dark' : 'btn-outline'}">Cấu hình chi tiết</button>
        </div>

        ${mode === 'random' ? `
          <div class="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label class="text-xs font-semibold text-slate-600">Số câu hỏi</label>
              <input id="st-cnt" type="number" min="1" value="${randCount}" class="inp !w-32 mt-1" />
            </div>
            <div>
              <label class="text-xs font-semibold text-slate-600">Chủ đề (bỏ trống = tất cả)</label>
              <div class="mt-1 max-h-28 overflow-y-auto bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                ${subjTopics.map((n) => `
                  <label class="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" value="${esc(n.id)}" data-st-node ${randNodes.has(n.id) ? 'checked' : ''} />
                    <span>${esc(getNodeBreadcrumb(n.id).join(' › '))}</span>
                  </label>
                `).join('') || `<div class="text-xs text-slate-400">Chưa có chủ đề con.</div>`}
              </div>
            </div>
            <div>
              <label class="text-xs font-semibold text-slate-600">Độ khó (bỏ trống = tất cả)</label>
              <div class="flex flex-wrap gap-2 mt-1">
                ${state.config.difficulties.map((d) => `
                  <label class="flex items-center gap-1.5 text-xs bg-white border border-slate-200 px-2 py-1 rounded-lg cursor-pointer">
                    <input type="checkbox" value="${esc(d.id)}" data-st-diff ${randDiffs.has(d.id) ? 'checked' : ''} /> ${esc(d.label)}
                  </label>
                `).join('')}
              </div>
            </div>
            <div>
              <label class="text-xs font-semibold text-slate-600">Dạng câu hỏi (bỏ trống = tất cả)</label>
              <div class="flex flex-wrap gap-2 mt-1">
                ${Object.entries(QUESTION_TYPE_SHORT).map(([k, v]) => `
                  <label class="flex items-center gap-1.5 text-xs bg-white border border-slate-200 px-2 py-1 rounded-lg cursor-pointer">
                    <input type="checkbox" value="${k}" data-st-type ${randTypes.has(k) ? 'checked' : ''} /> ${esc(v)}
                  </label>
                `).join('')}
              </div>
            </div>
          </div>
        ` : `
          <div class="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div class="text-xs text-slate-500">Mỗi dòng quy định số lượng câu cần lấy theo chủ đề, độ khó và dạng câu hỏi.</div>
            ${rules.map((r, i) => `
              <div class="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                <select class="inp !py-1 !text-xs col-span-4" data-rl-node="${i}">
                  <option value="">Tất cả chủ đề</option>
                  ${subjTopics.map((n) => `<option value="${esc(n.id)}" ${r.nodeId === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
                </select>
                <select class="inp !py-1 !text-xs col-span-3" data-rl-diff="${i}">
                  <option value="">Mọi độ khó</option>
                  ${state.config.difficulties.map((d) => `<option value="${esc(d.id)}" ${r.difficulty === d.id ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
                </select>
                <select class="inp !py-1 !text-xs col-span-2" data-rl-type="${i}">
                  <option value="">Mọi dạng</option>
                  ${Object.entries(QUESTION_TYPE_SHORT).map(([k, v]) => `<option value="${k}" ${r.type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                </select>
                <input type="number" min="1" value="${r.count}" class="inp !py-1 !text-xs col-span-2 text-center font-bold" data-rl-cnt="${i}" />
                <button type="button" class="btn btn-soft-danger btn-sm !py-1 !px-1 col-span-1" data-rl-del="${i}">✕</button>
              </div>
            `).join('')}
            <button type="button" id="st-add-rule" class="btn btn-outline btn-sm">+ Thêm dòng cấu hình</button>
          </div>
        `}
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="st-c">Hủy</button>
        <button class="btn btn-primary" id="st-ok">Đăng Short test</button>
      </div>
    `, 'max-w-2xl');

    const syncCommon = () => {
      title = $('#st-title', body).value;
      minVal = Number($('#st-min', body).value || 0);
      secVal = Number($('#st-sec', body).value || 0);
      if (mode === 'random') {
        randCount = Math.max(1, Number($('#st-cnt', body).value || 10));
      }
    };

    $('#st-subj', body).onchange = (e) => {
      syncCommon();
      subjectId = e.target.value;
      randNodes.clear();
      rules.forEach((r) => { r.nodeId = ''; });
      render();
    };
    $('#st-mode-rand', body).onclick = () => { syncCommon(); mode = 'random'; render(); };
    $('#st-mode-manual', body).onclick = () => { syncCommon(); mode = 'manual'; render(); };

    body.querySelectorAll('[data-st-node]').forEach((cb) => {
      cb.onchange = () => { cb.checked ? randNodes.add(cb.value) : randNodes.delete(cb.value); };
    });
    body.querySelectorAll('[data-st-diff]').forEach((cb) => {
      cb.onchange = () => { cb.checked ? randDiffs.add(cb.value) : randDiffs.delete(cb.value); };
    });
    body.querySelectorAll('[data-st-type]').forEach((cb) => {
      cb.onchange = () => { cb.checked ? randTypes.add(cb.value) : randTypes.delete(cb.value); };
    });

    body.querySelectorAll('[data-rl-node]').forEach((el) => { el.onchange = () => { rules[Number(el.dataset.rlNode)].nodeId = el.value; }; });
    body.querySelectorAll('[data-rl-diff]').forEach((el) => { el.onchange = () => { rules[Number(el.dataset.rlDiff)].difficulty = el.value; }; });
    body.querySelectorAll('[data-rl-type]').forEach((el) => { el.onchange = () => { rules[Number(el.dataset.rlType)].type = el.value; }; });
    body.querySelectorAll('[data-rl-cnt]').forEach((el) => { el.oninput = () => { rules[Number(el.dataset.rlCnt)].count = Math.max(1, Number(el.value || 1)); }; });
    body.querySelectorAll('[data-rl-del]').forEach((btn) => {
      btn.onclick = () => { syncCommon(); rules.splice(Number(btn.dataset.rlDel), 1); render(); };
    });
    $('#st-add-rule', body)?.addEventListener('click', () => {
      syncCommon();
      rules.push({ nodeId: '', difficulty: '', type: '', count: 3 });
      render();
    });

    $('#st-c', body).onclick = closeModal;
    $('#st-ok', body).onclick = async () => {
      syncCommon();
      if (!title.trim()) return toast('Hãy nhập tên Short test!', 'warn');
      const totalTimeSec = Math.max(30, minVal * 60 + secVal);
      const totalCount = mode === 'manual'
        ? rules.reduce((acc, r) => acc + Math.max(0, Number(r.count || 0)), 0)
        : randCount;
      if (totalCount < 1) return toast('Tổng số câu phải lớn hơn 0!', 'warn');

      state.config.shortTests.push({
        id: uid('ST'),
        title: title.trim(),
        subjectId,
        count: totalCount,
        totalTimeSec,
        difficulties: mode === 'random' ? [...randDiffs] : [],
        types: mode === 'random' ? [...randTypes] : [],
        nodeIds: mode === 'random' ? [...randNodes] : [],
        rules: mode === 'manual' ? rules.filter((r) => r.count > 0) : [],
      });
      closeModal();
      await saveConfig('Add short test');
      rerender();
    };
  };
  render();
}
