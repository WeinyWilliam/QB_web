// ==========================================================
// OnePrep-style Quiz Engine (Single / Node / Combo / Rush / Short Test)
// Split-pane for Group questions, count-up / count-down timers,
// Navigation popup with multi-select filters, Explanation & Info panel,
// Dev mode Adjustment & Evaluation buttons!
// ==========================================================

import {
  state,
  isDevMode,
  getSubject,
  getDifficulty,
  getNode,
  getLessonNodes,
  getAssignableTopics,
  getNodeBreadcrumb,
  resolveImageSrc,
  recordAttempt,
  isSaved,
  toggleSavedQuestion,
  saveQuestions,
  saveConfig,
  saveUserState,
} from '../store.js';
import { QUESTION_TYPE_SHORT, QUESTION_TYPES } from '../constants.js';
import {
  $,
  esc,
  fmtText,
  normAns,
  formatDuration,
  renderMath,
  renderRichContent,
  openModal,
  closeModal,
  confirmDialog,
  toast,
  uid,
} from '../utils.js';
import { openQuickEditQuestionModal } from './question-manager.js';

let activeQuiz = null;
let quizInterval = null;

export function destroyQuizTimer() {
  if (quizInterval) {
    clearInterval(quizInterval);
    quizInterval = null;
  }
}

export function launchQuizSession({
  title,
  questions,
  backHash = '#/qb',
  mode = 'practice', // 'practice' | 'rush' | 'short-test'
  paceMult = 1.0,
  totalTimeSec = 0,
  meta = {},
}) {
  destroyQuizTimer();
  activeQuiz = {
    id: uid('SESS'),
    title,
    questions: questions || [],
    backHash,
    mode,
    paceMult,
    totalTimeSec,
    remainingTotalSec: totalTimeSec,
    idx: 0,
    elapsedTotal: 0,
    perQElapsed: {}, // qid -> seconds
    perQRemaining: {}, // qid -> seconds (for rush)
    paused: false,
    hideTimer: false,
    sidePanel: null, // null | 'explanation' | 'info'
    navOpen: false,
    // Selection state before hitting Check
    draftAnswers: {}, // qid -> selected value / object
    checked: {},      // qid -> { status: 'correct' | 'wrong' | 'partial' | 'tle', userAnswer }
    // Multi-filter state for navigation popup
    navFilter: {
      types: new Set(),
      difficulties: new Set(),
      nodeIds: new Set(),
    },
    splitPct: 48,
    meta,
  };

  if (mode === 'rush' && activeQuiz.questions.length) {
    initRushTimeForQuestion(activeQuiz.questions[0]);
  }
  startQuizClock();
  renderQuizShell();
}

function initRushTimeForQuestion(q) {
  if (!activeQuiz || activeQuiz.mode !== 'rush' || !q) return;
  if (activeQuiz.perQRemaining[q.id] === undefined) {
    const diff = getDifficulty(q.difficulty);
    activeQuiz.perQRemaining[q.id] = Math.max(10, Math.round((diff.seconds || 60) * (activeQuiz.paceMult || 1)));
  }
}

function startQuizClock() {
  destroyQuizTimer();
  quizInterval = setInterval(() => {
    if (!activeQuiz || activeQuiz.paused) return;
    const q = activeQuiz.questions[activeQuiz.idx];
    if (!q) return;

    activeQuiz.elapsedTotal += 1;
    activeQuiz.perQElapsed[q.id] = (activeQuiz.perQElapsed[q.id] || 0) + 1;

    if (activeQuiz.mode === 'rush') {
      if (!activeQuiz.checked[q.id]) {
        activeQuiz.perQRemaining[q.id] = Math.max(0, (activeQuiz.perQRemaining[q.id] ?? 60) - 1);
        if (activeQuiz.perQRemaining[q.id] === 0) {
          // Time Limit Exceeded -> mark TLE and auto-advance
          activeQuiz.checked[q.id] = { status: 'tle', userAnswer: null };
          recordAttempt(q.id, false, 'TLE');
          toast(' Hết giờ (TLE)! Chuyển câu tiếp theo.', 'warn');
          if (activeQuiz.idx < activeQuiz.questions.length - 1) {
            activeQuiz.idx++;
            initRushTimeForQuestion(activeQuiz.questions[activeQuiz.idx]);
            renderQuizShell();
          } else {
            finishSession(true);
          }
          return;
        }
      }
    } else if (activeQuiz.mode === 'short-test') {
      activeQuiz.remainingTotalSec = Math.max(0, activeQuiz.remainingTotalSec - 1);
      if (activeQuiz.remainingTotalSec === 0) {
        toast('Hết thời gian bài Short test!', 'warn');
        finishSession(true);
        return;
      }
    }

    const tEl = $('#qz-timer-display');
    if (tEl && !activeQuiz.hideTimer) {
      tEl.textContent = formatCurrentTimerText();
    }
  }, 1000);
}

function formatCurrentTimerText() {
  if (!activeQuiz) return '00:00';
  const q = activeQuiz.questions[activeQuiz.idx];
  if (activeQuiz.mode === 'rush' && q) {
    return formatDuration(activeQuiz.perQRemaining[q.id] ?? 0);
  }
  if (activeQuiz.mode === 'short-test') {
    return formatDuration(activeQuiz.remainingTotalSec);
  }
  // Practice mode: count UP
  return formatDuration(activeQuiz.elapsedTotal);
}

function safeNavigate(hash) {
  if (location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

function finishSession(skipConfirm = false) {
  const sess = activeQuiz;
  if (!sess || sess.finished) return; // Guard against duplicate saves / freeze!

  if (!skipConfirm && (sess.mode === 'rush' || sess.mode === 'short-test')) {
    confirmDialog(
      'Xác nhận nộp bài?',
      `Bạn đã hoàn thành ${Object.keys(sess.checked).length}/${sess.questions.length} câu. Nộp bài và xem kết quả ngay?`,
      'Nộp bài',
      () => finishSession(true),
      false
    );
    return;
  }

  sess.finished = true;
  destroyQuizTimer();

  const items = sess.questions.map((q) => {
    let ch = sess.checked[q.id];
    // In short-test mode, grade all answers ONLY when finishing!
    if (sess.mode === 'short-test' && !ch) {
      const graded = evaluateSingleCheck(q);
      const status = graded || 'tle';
      ch = { status, userAnswer: sess.draftAnswers[q.id] ?? null };
      sess.checked[q.id] = ch;
      if (graded) {
        recordAttempt(q.id, status === 'correct', sess.draftAnswers[q.id]);
      }
    }
    const status = ch ? ch.status : 'tle';
    return {
      qid: q.id,
      subjectId: q.subject,
      difficulty: q.difficulty || 'unknown',
      nodeIds: q.nodeIds || [],
      status,
      seconds: sess.perQElapsed[q.id] || 0,
    };
  });

  if (sess.mode === 'rush' || sess.mode === 'short-test') {
    const record = {
      id: sess.id,
      title: sess.title,
      subjectId: sess.meta?.subjectId || sess.questions[0]?.subject || '',
      mode: sess.mode,
      pace: sess.meta?.paceLabel || '',
      createdAt: new Date().toISOString(),
      totalTime: sess.elapsedTotal,
      items,
    };
    // Always keep in memory so review page works even outside Dev mode
    state.user.rushSessions = [record, ...(state.user.rushSessions || []).filter((x) => x.id !== record.id)].slice(0, 50);
    if (isDevMode()) {
      saveUserState(true);
    }
    activeQuiz = null;
    safeNavigate(`#/rush/review/${encodeURIComponent(record.id)}`);
    return;
  }

  const correct = items.filter((i) => i.status === 'correct').length;
  const wrong = items.filter((i) => i.status === 'wrong').length;
  const tle = items.filter((i) => i.status === 'tle').length;

  const body = openModal(`
    <h3 class="text-xl font-extrabold text-slate-900">Hoàn thành: ${esc(sess.title)}</h3>
    <div class="grid grid-cols-3 gap-3 mt-4 text-center">
      <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
        <div class="text-2xl font-extrabold text-emerald-700">${correct}</div>
        <div class="text-xs font-semibold text-emerald-800">Đúng</div>
      </div>
      <div class="p-3 rounded-xl bg-rose-50 border border-rose-200">
        <div class="text-2xl font-extrabold text-rose-700">${wrong}</div>
        <div class="text-xs font-semibold text-rose-800">Sai</div>
      </div>
      <div class="p-3 rounded-xl bg-amber-50 border border-amber-200">
        <div class="text-2xl font-extrabold text-amber-700">${tle}</div>
        <div class="text-xs font-semibold text-amber-800">Bỏ qua</div>
      </div>
    </div>
    <p class="text-sm text-slate-600 mt-4 text-center"> Tổng thời gian: <b>${formatDuration(sess.elapsedTotal)}</b> •
      Độ chính xác: <b>${items.length ? Math.round((correct / items.length) * 100) : 0}%</b>
    </p>
    <div class="flex justify-center gap-2 mt-6">
      <button class="btn btn-outline" id="fin-stay">Xem lại câu hỏi</button>
      <button class="btn btn-primary" id="fin-exit">Quay lại</button>
    </div> `, 'max-w-md');

  $('#fin-stay', body).onclick = () => {
    sess.finished = false;
    closeModal();
  };
  $('#fin-exit', body).onclick = () => {
    closeModal();
    const back = sess.backHash;
    activeQuiz = null;
    safeNavigate(back);
  };
}

function getFilteredIndices() {
  const sess = activeQuiz;
  if (!sess) return [];
  const { types, difficulties, nodeIds } = sess.navFilter;
  return sess.questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => {
      if (types.size && !types.has(q.type)) return false;
      if (difficulties.size && !difficulties.has(q.difficulty || 'unknown')) return false;
      if (nodeIds.size && !(q.nodeIds || []).some((id) => nodeIds.has(id))) return false;
      return true;
    });
}

function evaluateSingleCheck(q) {
  const draft = activeQuiz.draftAnswers[q.id];
  if (q.type === 'mcq') {
    if (typeof draft !== 'number') return null;
    return draft === q.answer ? 'correct' : 'wrong';
  }
  if (q.type === 'short') {
    if (!draft || !String(draft).trim()) return null;
    const acceptable = Array.isArray(q.answer) ? q.answer : [q.answer];
    return acceptable.map(normAns).includes(normAns(draft)) ? 'correct' : 'wrong';
  }
  if (q.type === 'tf') {
    const sts = q.choice || [];
    if (!draft) return null;
    const answered = sts.filter((s, k) => typeof draft[s.key || 'abcd'[k]] === 'boolean');
    if (!answered.length) return null;
    const allCorrect = sts.every((s, k) => draft[s.key || 'abcd'[k]] === s.answer);
    return allCorrect ? 'correct' : 'wrong';
  }
  if (q.type === 'group') {
    const subs = q.sub_questions || [];
    if (!subs.length) return 'correct';
    const d = draft || {};
    let correctCount = 0;
    let answeredCount = 0;
    subs.forEach((sq) => {
      const val = d[sq.id];
      if (sq.type === 'mcq' && typeof val === 'number') {
        answeredCount++;
        if (val === sq.answer) correctCount++;
      } else if (sq.type === 'short' && val && String(val).trim()) {
        answeredCount++;
        const acc = Array.isArray(sq.answer) ? sq.answer : [sq.answer];
        if (acc.map(normAns).includes(normAns(val))) correctCount++;
      } else if (sq.type === 'tf' && val && typeof val === 'object') {
        answeredCount++;
        const ok = (sq.choice || []).every((st, k) => val[st.key || 'abcd'[k]] === st.answer);
        if (ok) correctCount++;
      }
    });
    if (!answeredCount) return null;
    return correctCount === subs.length ? 'correct' : correctCount > 0 ? 'partial' : 'wrong';
  }
  return null;
}

function renderQuizShell() {
  const root = $('#app');
  const sess = activeQuiz;
  if (!sess) return;

  // Save scroll positions so picking answers in Group questions NEVER jumps!
  const prevLeft = $('#qz-left-pane', root)?.scrollTop || 0;
  const prevRight = $('#qz-right-pane', root)?.scrollTop || 0;
  const prevIdx = sess._lastRenderedIdx;
  const sameQuestion = prevIdx === sess.idx;
  sess._lastRenderedIdx = sess.idx;

  if (!sess.questions.length) {
    root.innerHTML = `
      <div class="quiz-shell items-center justify-center p-8 text-center">
        <div class="text-4xl mb-3"></div>
        <h2 class="text-xl font-bold">Không có câu hỏi nào phù hợp</h2>
        <p class="text-sm text-slate-500 mt-1">Hãy kiểm tra bộ lọc hoặc thêm câu hỏi vào chủ đề này.</p>
        <a href="${esc(sess.backHash)}" class="btn btn-primary mt-5">‹ Quay lại</a>
      </div> `;
    return;
  }

  const q = sess.questions[sess.idx];
  const ch = sess.checked[q.id];
  const saved = isSaved(q.id);
  const dev = isDevMode();
  const diff = getDifficulty(q.difficulty);
  const subj = getSubject(q.subject);
  const isGroup = q.type === 'group';
  const showSplit = isGroup || (q.prompt_images && q.prompt_images.length > 0 && q.prompt.length > 180);

  root.innerHTML = `
    <div class="quiz-shell">
      <!-- Top Bar (clean: NO Directions / Highlight / More buttons per spec) -->
      <header class="h-14 shrink-0 border-b border-slate-200 px-4 flex items-center justify-between bg-white">
        <button id="qz-back" class="btn btn-ghost btn-sm font-semibold text-slate-700">‹ Go back</button>

        <div class="flex flex-col items-center">
          <div id="qz-timer-display" class="font-mono font-extrabold text-lg text-slate-900 tabular-nums leading-none ${sess.hideTimer ? 'opacity-20' : ''}"> ${sess.hideTimer ? '••:••' : formatCurrentTimerText()}
          </div>
          <div class="flex items-center gap-2 mt-1">
            ${sess.mode === 'practice' ? `
              <button id="qz-pause" class="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold cursor-pointer">${sess.paused ? 'Resume' : 'Pause'}</button>
            ` : ''}
            <button id="qz-hide-timer" class="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold cursor-pointer">${sess.hideTimer ? 'Show' : 'Hide'}</button>
          </div>
        </div>

        <div class="flex items-center gap-2"> ${sess.mode === 'rush' ? `<span class="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800"> Rush</span>` : ''}
          ${sess.mode === 'short-test' ? `<span class="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-800"> Short test</span>` : ''}
          ${sess.mode !== 'practice' ? `<button id="qz-finish" class="btn btn-outline btn-sm">Kết thúc</button>` : ''}
        </div>
      </header>

      <!-- Main Workspace + Optional Right Side Panel -->
      <div class="flex-1 flex min-h-0 overflow-hidden">
        <!-- Question Area (Split-pane for Group/Long passage OR Centered single) -->
        <div class="flex-1 flex min-w-0 min-h-0 relative" id="qz-stage"> ${showSplit ? `
            <!-- Left Pane: Passage / Shared Prompt -->
            <div id="qz-left-pane" class="overflow-y-auto p-6 md:p-8 bg-white" style="width:${sess.splitPct}%">
              <div class="max-w-2xl mx-auto"> ${renderRichContent(q.prompt, q.prompt_images, resolveImageSrc)}
              </div>
            </div>
            <div class="split-resizer" id="qz-resizer"></div>
            <!-- Right Pane: Sub-questions / Answer choices -->
            <div id="qz-right-pane" class="flex-1 overflow-y-auto p-6 md:p-8 bg-white min-w-0"> ${renderRightQuestionCard(q, ch, saved, diff, isGroup)}
            </div> ` : `
            <div id="qz-right-pane" class="flex-1 overflow-y-auto p-6 md:p-10 bg-white">
              <div class="max-w-3xl mx-auto"> ${renderRightQuestionCard(q, ch, saved, diff, false, true)}
              </div>
            </div> `}
        </div>

        <!-- Optional Side Panel: Explanation / Info (matching Explanation_box-1.png & Info_box-1.png) --> ${sess.sidePanel ? `
          <aside class="w-full max-w-md border-l border-slate-200 bg-white flex flex-col shrink-0 shadow-lg z-20">
            <div class="h-12 border-b border-slate-200 px-3 flex items-center justify-between bg-slate-50/70">
              <div class="flex items-center gap-1">
                <button data-panel-tab="explanation" class="px-3 py-2 text-sm font-bold border-b-2 cursor-pointer ${sess.sidePanel === 'explanation' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}"> Explanation
                </button>
                <button data-panel-tab="info" class="px-3 py-2 text-sm font-bold border-b-2 cursor-pointer ${sess.sidePanel === 'info' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}"> ⓘ Info
                </button>
              </div>
              <button id="qz-panel-close" class="btn btn-ghost btn-sm text-lg">✕</button>
            </div>
            <div class="flex-1 overflow-y-auto p-5 text-sm"> ${sess.sidePanel === 'explanation' ? renderExplanationPanel(q) : renderInfoPanel(q, subj, diff)}
            </div>
          </aside> ` : ''}
      </div>

      <!-- Bottom Bar (matching Quiz_interface1-1.png + Dev mode Adjustment & Evaluation) -->
      <footer class="h-16 shrink-0 border-t border-slate-200 px-4 flex items-center justify-between gap-2 bg-white relative">
        <!-- Left: X of N navigation trigger + Info -->
        <div class="flex items-center gap-2">
          <button id="qz-nav-toggle" class="btn btn-dark btn-sm font-bold px-4 py-2 rounded-lg"> ${sess.idx + 1} of ${sess.questions.length} ▾
          </button>
          <button id="qz-info-btn" class="w-9 h-9 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer" title="Info & Credit"> ⓘ
          </button>
        </div>

        <!-- Right: Dev mode Adjustment & Evaluation + Explanation + Prev/Next -->
        <div class="flex items-center gap-2 overflow-x-auto"> ${dev ? `
            <button id="qz-adj-btn" class="btn btn-outline btn-sm border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"> Adjustment</button>
            <button id="qz-eval-btn" class="btn btn-outline btn-sm border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100"> Evaluation</button> ` : ''}
          ${sess.mode !== 'short-test' ? `<button id="qz-exp-btn" class="btn btn-outline btn-sm">Explanation</button>` : ''}
          <button id="qz-prev" class="btn btn-outline btn-sm" ${sess.idx === 0 ? 'disabled' : ''}>Previous</button>
          <button id="qz-next" class="btn btn-dark btn-sm" ${sess.mode === 'practice' && sess.idx >= sess.questions.length - 1 ? 'disabled' : ''}>${sess.mode !== 'practice' && sess.idx >= sess.questions.length - 1 ? 'Finish' : 'Next'}</button>
        </div>

        <!-- Navigation Popup Box (matching Navigation_box1-1.png + multi-filters) --> ${sess.navOpen ? renderNavigationPopup() : ''}
      </footer>
    </div> `;

  renderMath(root);
  if (sameQuestion) {
    const lp = $('#qz-left-pane', root);
    const rp = $('#qz-right-pane', root);
    if (lp) lp.scrollTop = prevLeft;
    if (rp) rp.scrollTop = prevRight;
  }
  bindQuizEvents();
}

function renderRightQuestionCard(q, ch, saved, diff, isGroup, includePrompt = false) {
  const statusBadge = ch
    ? ch.status === 'correct'
      ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">✓ Correct</span>`
      : ch.status === 'tle'
        ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800"> TLE</span>`
        : `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">✕ Incorrect</span>`
    : '';

  return `
    <div class="space-y-5">
      <!-- Question Header Bar (black number badge + Save/Mark + Status) -->
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 bg-slate-50/70 -mx-2 px-3 py-2 rounded-lg">
        <div class="flex items-center gap-2.5">
          <span class="bg-slate-900 text-white text-sm font-extrabold px-2.5 py-0.5 rounded">${activeQuiz.idx + 1}</span>
          <button id="qz-save-btn" class="flex items-center gap-1 text-xs font-semibold cursor-pointer ${saved ? 'text-amber-600' : 'text-slate-600 hover:text-slate-900'}"> ${saved ? ' Đã lưu' : ' Lưu câu'}
          </button>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full text-white" style="background:${diff.color}">${esc(diff.label)}</span>
        </div>
        <div class="flex items-center gap-2"> ${statusBadge}
          <span class="font-mono text-[11px] text-slate-400">${esc(q.id)}</span>
        </div>
      </div> ${includePrompt ? `<div class="text-[15.5px] text-slate-800">${renderRichContent(q.prompt, q.prompt_images, resolveImageSrc)}</div>` : ''}

      ${isGroup ? renderGroupSubQuestions(q, ch) : renderSingleAnswerWidget(q, ch)}
    </div> `;
}

function renderSingleAnswerWidget(q, ch) {
  const draft = activeQuiz.draftAnswers[q.id];
  const isShortTest = activeQuiz.mode === 'short-test';
  const locked = !!ch && !isShortTest;

  if (q.type === 'mcq') {
    const opts = q.choice || [];
    return `
      <div class="space-y-3"> ${opts.map((opt, k) => {
          const isSelected = draft === k;
          const isCorrect = k === q.answer;
          let cls = 'choice-card';
          let action = '';

          if (locked) {
            cls += ' locked';
            if (isCorrect) cls += ' correct';
            else if (ch.userAnswer === k && !isCorrect) {
              cls += ' wrong';
              action = `<button class="btn btn-dark btn-sm ml-auto shrink-0" data-open-exp>Explain</button>`;
            }
          } else if (isSelected) {
            cls += ' selected';
            if (!isShortTest) {
              action = `<button class="btn btn-accent btn-sm ml-auto shrink-0" id="qz-check-btn">Check</button>`;
            }
          }

          return `
            <div class="${cls}" data-mcq-pick="${k}">
              <div class="choice-badge">${locked && isCorrect ? '✓' : (locked && ch.userAnswer === k && !isCorrect ? '✕' : 'ABCD'[k])}</div>
              <div class="text-[15px] text-slate-800 flex-1 min-w-0 leading-snug">${fmtText(opt)}</div> ${action}
            </div> `;
        }).join('')}
      </div> `;
  }

  if (q.type === 'tf') {
    const sts = q.choice || [];
    const dObj = draft || {};
    return `
      <div class="space-y-3"> ${sts.map((st, k) => {
          const key = st.key || 'abcd'[k];
          const picked = dObj[key];
          const isOk = locked && picked === st.answer;
          return `
            <div class="p-3.5 rounded-xl border ${locked ? (isOk ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-300') : 'bg-white border-slate-200'}">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="text-sm text-slate-800 flex-1"><b class="text-sky-700 mr-1">${esc(key)})</b> ${fmtText(st.text)}</div>
                <div class="flex gap-2 shrink-0">
                  <button class="btn btn-sm ${picked === true ? 'btn-accent' : 'btn-outline'}" data-tf-pick="${esc(key)}" data-tf-val="true" ${locked ? 'disabled' : ''}>Đúng</button>
                  <button class="btn btn-sm ${picked === false ? 'btn-accent' : 'btn-outline'}" data-tf-pick="${esc(key)}" data-tf-val="false" ${locked ? 'disabled' : ''}>Sai</button>
                </div>
              </div> ${locked ? `<div class="text-xs mt-2 text-slate-600">Đáp án đúng: <b>${st.answer ? 'Đúng' : 'Sai'}</b>${st.explanation ? ' — ' + fmtText(st.explanation) : ''}</div>` : ''}
            </div> `;
        }).join('')}
        ${!isShortTest ? (!locked
          ? `<button id="qz-check-btn" class="btn btn-accent">Check</button>`
          : `<button data-open-exp class="btn btn-dark btn-sm">Explain</button>`) : ''}
      </div> `;
  }

  // Short answer
  const ansText = Array.isArray(q.answer) ? q.answer[0] : (q.answer || '');
  return `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <input id="qz-short-inp" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" name="ans_${esc(q.id)}_${Date.now()}" class="inp !w-64 font-bold text-base ${locked ? (ch.status === 'correct' ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50') : ''}"
          value="${esc(draft ?? '')}" placeholder="Nhập đáp số..." ${locked ? 'disabled' : ''} /> ${!isShortTest ? (!locked ? `<button id="qz-check-btn" class="btn btn-accent">Check</button>` : `<button data-open-exp class="btn btn-dark btn-sm">Explain</button>`) : ''}
      </div> ${locked ? `<div class="text-sm font-semibold text-slate-700">Đáp án chuẩn: <span class="text-emerald-700 font-extrabold">${esc(ansText)}</span></div>` : ''}
    </div> `;
}

function renderGroupSubQuestions(q, ch) {
  const subs = q.sub_questions || [];
  const dObj = activeQuiz.draftAnswers[q.id] || {};
  const isShortTest = activeQuiz.mode === 'short-test';
  const locked = !!ch && !isShortTest;

  return `
    <div class="space-y-5"> ${subs.map((sq, si) => {
        const val = dObj[sq.id];
        return `
          <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3">
            <div class="flex items-center gap-2">
              <span class="bg-slate-800 text-white text-xs font-bold px-2 py-0.5 rounded">Ý ${si + 1}</span>
              <span class="text-xs font-semibold text-slate-500">${esc(QUESTION_TYPES[sq.type] || sq.type)}</span>
            </div>
            <div class="text-sm text-slate-800">${renderRichContent(sq.prompt, sq.prompt_images, resolveImageSrc)}</div> ${sq.type === 'mcq' ? `
              <div class="space-y-2"> ${(sq.choice || []).map((opt, k) => {
                  const sel = val === k;
                  const isOk = k === sq.answer;
                  let cls = 'choice-card !py-2.5';
                  if (locked) {
                    cls += ' locked';
                    if (isOk) cls += ' correct';
                    else if (sel && !isOk) cls += ' wrong';
                  } else if (sel) cls += ' selected';
                  return `
                    <div class="${cls}" data-sub-mcq="${esc(sq.id)}" data-sub-k="${k}">
                      <div class="choice-badge !w-6 !h-6 !text-xs">${'ABCD'[k]}</div>
                      <div class="text-sm flex-1">${fmtText(opt)}</div>
                    </div> `;
                }).join('')}
              </div> ` : sq.type === 'short' ? `
              <div class="space-y-1">
                <input type="text" autocomplete="off" spellcheck="false" name="sub_${esc(sq.id)}_${Date.now()}" class="inp !w-52 font-semibold" data-sub-short="${esc(sq.id)}" value="${esc(val ?? '')}" placeholder="Nhập đáp số..." ${locked ? 'disabled' : ''} /> ${locked ? `<div class="text-xs text-emerald-700 font-bold">Đáp án: ${esc(Array.isArray(sq.answer) ? sq.answer[0] : sq.answer)}</div>` : ''}
              </div> ` : `
              <div class="space-y-2"> ${(sq.choice || []).map((st, k) => {
                  const key = st.key || 'abcd'[k];
                  const pv = (val || {})[key];
                  return `
                    <div class="flex items-center justify-between gap-2 text-xs bg-white p-2 rounded-lg border border-slate-200">
                      <span><b>${esc(key)})</b> ${fmtText(st.text)}</span>
                      <div class="flex gap-1 shrink-0">
                        <button class="btn btn-sm !py-1 !px-2 ${pv === true ? 'btn-accent' : 'btn-outline'}" data-sub-tf="${esc(sq.id)}" data-tf-k="${esc(key)}" data-tf-v="true" ${locked ? 'disabled' : ''}>Đúng</button>
                        <button class="btn btn-sm !py-1 !px-2 ${pv === false ? 'btn-accent' : 'btn-outline'}" data-sub-tf="${esc(sq.id)}" data-tf-k="${esc(key)}" data-tf-v="false" ${locked ? 'disabled' : ''}>Sai</button>
                      </div>
                    </div> `;
                }).join('')}
              </div> `}
          </div> `;
      }).join('')}

      <div class="flex gap-2"> ${!isShortTest ? (!locked
          ? `<button id="qz-check-btn" class="btn btn-accent">Check toàn bộ câu chùm</button>`
          : `<button data-open-exp class="btn btn-dark btn-sm">Explain</button>`) : ''}
      </div>
    </div> `;
}

function renderExplanationPanel(q) {
  return `
    <div class="space-y-4">
      <h4 class="font-extrabold text-base text-slate-900">Lời giải chi tiết</h4> ${q.explanation || (q.explanation_images && q.explanation_images.length)
        ? renderRichContent(q.explanation || '', q.explanation_images || [], resolveImageSrc)
        : `<p class="text-slate-400 italic">Câu hỏi này chưa có lời giải.</p>`}
    </div> `;
}

function renderInfoPanel(q, subj, diff) {
  const breadcrumbs = (q.nodeIds || []).map((id) => getNodeBreadcrumb(id).join(' › ')).filter(Boolean);
  return `
    <div class="space-y-5">
      <h4 class="font-extrabold text-xl text-slate-900">Question Info</h4>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <div class="text-xs font-semibold text-slate-400">Section</div>
          <div class="font-bold text-slate-900 mt-0.5">${esc(subj?.n || '—')}</div>
        </div>
        <div>
          <div class="text-xs font-semibold text-slate-400">Difficulty</div>
          <div class="font-bold mt-0.5 flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full" style="background:${diff.color}"></span> ${esc(diff.label)}
          </div>
        </div>
        <div class="col-span-2">
          <div class="text-xs font-semibold text-slate-400">Domain / Skill</div>
          <div class="font-bold text-slate-900 mt-0.5"> ${breadcrumbs.length ? breadcrumbs.map((b) => `<div class="text-sm">${esc(b)}</div>`).join('') : '<span class="text-slate-400 font-normal">Chưa xác định</span>'}
          </div>
        </div>
        <div class="col-span-2">
          <div class="text-xs font-semibold text-slate-400">Credit / Nguồn đề</div>
          <div class="font-semibold text-slate-800 mt-0.5">${esc(q.credit || '—')}</div>
        </div>
        <div class="col-span-2">
          <div class="text-xs font-semibold text-slate-400">Question ID</div>
          <div class="font-mono text-xs text-slate-600 mt-0.5">${esc(q.id)}</div>
        </div>
      </div>
    </div> `;
}

function renderNavigationPopup() {
  const sess = activeQuiz;
  const filtered = getFilteredIndices();
  const uniqueNodes = [...new Set(sess.questions.flatMap((q) => q.nodeIds || []))].map((id) => getNode(id)).filter(Boolean);

  return `
    <div id="qz-nav-popup" class="fixed bottom-[70px] left-4 w-[min(420px,calc(100vw-32px))] max-h-[72vh] bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden pop-in">
      <div class="flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <div class="font-extrabold text-slate-900">Questions (${filtered.length}/${sess.questions.length})</div>
        <button id="qz-nav-close" class="text-slate-500 hover:text-slate-900 font-bold cursor-pointer">✕</button>
      </div>

      <!-- Multi-select filters (Type + Difficulty + Topic) -->
      <div class="p-3 border-b border-slate-100 space-y-2.5 bg-slate-50/70 text-xs">
        <div class="flex flex-wrap gap-1.5 items-center">
          <span class="font-bold text-slate-500 mr-1">Dạng:</span> ${Object.entries(QUESTION_TYPE_SHORT).map(([k, v]) => `
            <button data-nf-type="${k}" class="px-2 py-1 rounded-md font-semibold cursor-pointer border ${sess.navFilter.types.has(k) ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-600 border-slate-200'}">${esc(v)}</button> `).join('')}
        </div>
        <div class="flex flex-wrap gap-1.5 items-center">
          <span class="font-bold text-slate-500 mr-1">Độ khó:</span> ${state.config.difficulties.map((d) => `
            <button data-nf-diff="${esc(d.id)}" class="px-2 py-1 rounded-md font-semibold cursor-pointer border flex items-center gap-1 ${sess.navFilter.difficulties.has(d.id) ? 'text-white border-transparent' : 'bg-white text-slate-600 border-slate-200'}" style="${sess.navFilter.difficulties.has(d.id) ? `background:${d.color}` : ''}">
              <span class="w-2 h-2 rounded-full" style="background:${sess.navFilter.difficulties.has(d.id) ? '#fff' : d.color}"></span> ${esc(d.label)}
            </button> `).join('')}
        </div> ${uniqueNodes.length > 1 ? `
          <div class="flex flex-wrap gap-1.5 items-center">
            <span class="font-bold text-slate-500 mr-1">Chủ đề:</span> ${uniqueNodes.map((n) => `
              <button data-nf-node="${esc(n.id)}" class="px-2 py-1 rounded-md font-semibold cursor-pointer border ${sess.navFilter.nodeIds.has(n.id) ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-600 border-slate-200'}">${esc(n.name)}</button> `).join('')}
          </div> ` : ''}
      </div>

      <div class="p-3 overflow-y-auto flex flex-wrap gap-2"> ${filtered.map(({ q, i }) => {
          const ch = sess.checked[q.id];
          const diff = getDifficulty(q.difficulty);
          const sv = isSaved(q.id);
          const cls = ['nav-q-btn'];
          if (i === sess.idx) cls.push('current');
          if (ch) cls.push(`st-${ch.status}`);
          return `
            <button class="${cls.join(' ')}" data-nav-jump="${i}" title="${esc(diff.label)}"> ${i + 1}
              <span class="diff-dot" style="background:${diff.color}"></span> ${sv ? `<span class="save-dot"></span>` : ''}
            </button> `;
        }).join('') || `<div class="text-xs text-slate-400 p-2">Không có câu khớp bộ lọc.</div>`}
      </div>
    </div> `;
}

function bindQuizEvents() {
  const sess = activeQuiz;
  if (!sess) return;
  const q = sess.questions[sess.idx];

  $('#qz-back').onclick = () => {
    destroyQuizTimer();
    const back = sess.backHash;
    activeQuiz = null;
    safeNavigate(back);
  };
  $('#qz-pause')?.addEventListener('click', () => {
    if (sess.mode !== 'practice') return;
    sess.paused = !sess.paused;
    renderQuizShell();
  });
  $('#qz-hide-timer').onclick = () => { sess.hideTimer = !sess.hideTimer; renderQuizShell(); };
  $('#qz-finish')?.addEventListener('click', () => finishSession(false));

  $('#qz-save-btn')?.addEventListener('click', () => {
    toggleSavedQuestion(q.id);
    renderQuizShell();
  });

  // MCQ choice pick
  document.querySelectorAll('[data-mcq-pick]').forEach((card) => {
    card.onclick = (e) => {
      if (e.target.closest('#qz-check-btn') || e.target.closest('[data-open-exp]')) return;
      if (sess.checked[q.id]) return;
      sess.draftAnswers[q.id] = Number(card.dataset.mcqPick);
      renderQuizShell();
    };
  });

  // TF pick
  document.querySelectorAll('[data-tf-pick]').forEach((btn) => {
    btn.onclick = () => {
      if (sess.checked[q.id]) return;
      sess.draftAnswers[q.id] = sess.draftAnswers[q.id] || {};
      sess.draftAnswers[q.id][btn.dataset.tfPick] = btn.dataset.tfVal === 'true';
      renderQuizShell();
    };
  });

  // Short input
  $('#qz-short-inp')?.addEventListener('input', (e) => {
    sess.draftAnswers[q.id] = e.target.value;
  });

  // Group sub-questions
  document.querySelectorAll('[data-sub-mcq]').forEach((el) => {
    el.onclick = () => {
      if (sess.checked[q.id]) return;
      sess.draftAnswers[q.id] = sess.draftAnswers[q.id] || {};
      sess.draftAnswers[q.id][el.dataset.subMcq] = Number(el.dataset.subK);
      renderQuizShell();
    };
  });
  document.querySelectorAll('[data-sub-short]').forEach((el) => {
    el.oninput = () => {
      sess.draftAnswers[q.id] = sess.draftAnswers[q.id] || {};
      sess.draftAnswers[q.id][el.dataset.subShort] = el.value;
    };
  });
  document.querySelectorAll('[data-sub-tf]').forEach((btn) => {
    btn.onclick = () => {
      if (sess.checked[q.id]) return;
      sess.draftAnswers[q.id] = sess.draftAnswers[q.id] || {};
      const sqId = btn.dataset.subTf;
      sess.draftAnswers[q.id][sqId] = sess.draftAnswers[q.id][sqId] || {};
      sess.draftAnswers[q.id][sqId][btn.dataset.tfK] = btn.dataset.tfV === 'true';
      renderQuizShell();
    };
  });

  // Check button
  $('#qz-check-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const res = evaluateSingleCheck(q);
    if (!res) return toast('Hãy chọn hoặc nhập đáp án trước khi Check!', 'warn');
    sess.checked[q.id] = { status: res, userAnswer: sess.draftAnswers[q.id] };
    recordAttempt(q.id, res === 'correct', sess.draftAnswers[q.id]);
    renderQuizShell();
  });

  // Explanation & Info toggles
  document.querySelectorAll('[data-open-exp]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      sess.sidePanel = 'explanation';
      renderQuizShell();
    };
  });
  $('#qz-exp-btn')?.addEventListener('click', () => {
    sess.sidePanel = sess.sidePanel === 'explanation' ? null : 'explanation';
    renderQuizShell();
  });
  $('#qz-info-btn').onclick = () => {
    sess.sidePanel = sess.sidePanel === 'info' ? null : 'info';
    renderQuizShell();
  };
  $('#qz-panel-close')?.addEventListener('click', () => {
    sess.sidePanel = null;
    renderQuizShell();
  });
  document.querySelectorAll('[data-panel-tab]').forEach((btn) => {
    btn.onclick = () => {
      sess.sidePanel = btn.dataset.panelTab;
      renderQuizShell();
    };
  });

  // Dev mode: Adjustment & Evaluation buttons
  $('#qz-adj-btn')?.addEventListener('click', () => {
    openQuickEditQuestionModal(q.id, () => renderQuizShell());
  });
  $('#qz-eval-btn')?.addEventListener('click', () => openEvaluationModal(q));

  // Prev / Next
  $('#qz-prev').onclick = () => {
    if (sess.idx > 0) {
      sess.idx--;
      initRushTimeForQuestion(sess.questions[sess.idx]);
      renderQuizShell();
    }
  };
  $('#qz-next').onclick = () => {
    if (sess.idx < sess.questions.length - 1) {
      sess.idx++;
      initRushTimeForQuestion(sess.questions[sess.idx]);
      renderQuizShell();
    } else if (sess.mode !== 'practice') {
      finishSession(false);
    }
  };

  // Navigation popup
  $('#qz-nav-toggle').onclick = () => { sess.navOpen = !sess.navOpen; renderQuizShell(); };
  $('#qz-nav-close')?.addEventListener('click', () => { sess.navOpen = false; renderQuizShell(); });
  document.querySelectorAll('[data-nav-jump]').forEach((btn) => {
    btn.onclick = () => {
      sess.idx = Number(btn.dataset.navJump);
      sess.navOpen = false;
      initRushTimeForQuestion(sess.questions[sess.idx]);
      renderQuizShell();
    };
  });
  const toggleSet = (set, val) => { set.has(val) ? set.delete(val) : set.add(val); renderQuizShell(); };
  document.querySelectorAll('[data-nf-type]').forEach((b) => { b.onclick = () => toggleSet(sess.navFilter.types, b.dataset.nfType); });
  document.querySelectorAll('[data-nf-diff]').forEach((b) => { b.onclick = () => toggleSet(sess.navFilter.difficulties, b.dataset.nfDiff); });
  document.querySelectorAll('[data-nf-node]').forEach((b) => { b.onclick = () => toggleSet(sess.navFilter.nodeIds, b.dataset.nfNode); });

  // Split resizer
  const resizer = $('#qz-resizer');
  const stage = $('#qz-stage');
  if (resizer && stage) {
    resizer.onpointerdown = (e) => {
      resizer.classList.add('dragging');
      const rect = stage.getBoundingClientRect();
      const onMove = (ev) => {
        const pct = ((ev.clientX - rect.left) / rect.width) * 100;
        sess.splitPct = Math.min(72, Math.max(28, pct));
        stage.firstElementChild.style.width = `${sess.splitPct}%`;
      };
      const onUp = () => {
        resizer.classList.remove('dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };
  }
}

function openEvaluationModal(q) {
  const subjId = q.subject || state.config.subjects[0]?.id || '';
  const assignableTopics = getAssignableTopics(subjId);
  const lessons = getLessonNodes(subjId);
  const body = openModal(`
    <h3 class="text-lg font-bold">Evaluation — Câu <span class="font-mono text-sky-700">${esc(q.id)}</span></h3>
    <div class="space-y-4 mt-4">
      <div>
        <label class="text-xs font-semibold text-slate-600">Độ khó</label>
        <div class="flex flex-wrap gap-2 mt-2"> ${state.config.difficulties.map((d) => `
            <button data-ev-diff="${esc(d.id)}" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${q.difficulty === d.id ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}" style="${q.difficulty === d.id ? `background:${d.color}` : ''}"> ${esc(d.label)}
            </button> `).join('')}
        </div>
      </div>
      <div>
        <label class="text-xs font-semibold text-slate-600">Xếp vào chủ đề (chỉ cấp Chủ đề, không chọn cấp Bài)</label>
        <div class="mt-1 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1"> ${assignableTopics.map((n) => `
            <label class="flex items-center gap-2 text-xs p-1 rounded hover:bg-slate-50 cursor-pointer">
              <input type="checkbox" value="${esc(n.id)}" data-ev-node ${(q.nodeIds || []).includes(n.id) ? 'checked' : ''} />
              <span>${esc(getNodeBreadcrumb(n.id).join(' › '))}</span>
            </label> `).join('') || `<div class="text-xs text-slate-400 p-1">Chưa có chủ đề con nào.</div>`}
        </div>
      </div>
      <div class="pt-2 border-t border-slate-100 space-y-2">
        <label class="text-xs font-semibold text-slate-600">Hoặc tạo chủ đề mới bên trong một Bài & gán ngay</label>
        <select id="ev-parent-lesson" class="inp !py-1.5 !text-xs">
          ${lessons.map((l) => `<option value="${esc(l.id)}">Bài: ${esc(l.name)}</option>`).join('') || `<option value="">— Chưa có Bài nào —</option>`}
        </select>
        <input id="ev-new-topic" class="inp" placeholder="Tên chủ đề mới..." />
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-6">
      <button class="btn btn-outline" id="ev-cancel">Hủy</button>
      <button class="btn btn-primary" id="ev-save">Lưu đánh giá</button>
    </div> `, 'max-w-md');

  let chosenDiff = q.difficulty;
  body.querySelectorAll('[data-ev-diff]').forEach((btn) => {
    btn.onclick = () => {
      chosenDiff = btn.dataset.evDiff;
      body.querySelectorAll('[data-ev-diff]').forEach((b) => {
        const d = getDifficulty(b.dataset.evDiff);
        const on = b.dataset.evDiff === chosenDiff;
        b.style.background = on ? d.color : '';
        b.className = `px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${on ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`;
      });
    };
  });
  $('#ev-cancel', body).onclick = closeModal;
  $('#ev-save', body).onclick = async () => {
    q.difficulty = chosenDiff;
    const nodeIds = [...body.querySelectorAll('[data-ev-node]:checked')].map((el) => el.value);
    const newName = $('#ev-new-topic', body).value.trim();
    if (newName) {
      const parentId = $('#ev-parent-lesson', body).value;
      if (!parentId) {
        toast('Hãy tạo ít nhất một cấp Bài trước khi tạo Chủ đề!', 'warn');
        return;
      }
      const newNode = { id: uid('ND'), subjectId: subjId, parentId, name: newName };
      state.config.nodes.push(newNode);
      nodeIds.push(newNode.id);
      await saveConfig(`Add topic ${newName}`);
    }
    q.nodeIds = [...new Set(nodeIds)];
    closeModal();
    await saveQuestions(`Evaluate question ${q.id}`);
    renderQuizShell();
  };
}
