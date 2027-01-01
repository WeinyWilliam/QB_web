// ==========================================================
// Saved & Mistakes View (replaces Challenge Questions)
// ==========================================================

import { state, isDevMode, getSubject, getDifficulty, toggleSavedQuestion, removeMistake } from '../store.js';
import { QUESTION_TYPE_SHORT } from '../constants.js';
import { esc, renderMath } from '../utils.js';
import { launchQuizSession } from './quiz-engine.js';

let activeTab = 'saved'; // 'saved' | 'mistakes'

export function renderSavedAndMistakes(container, rerender) {
  const dev = isDevMode();
  const savedQs = state.questions.filter((q) => (state.user.saved || []).includes(q.id));
  const mistakeQs = state.questions.filter((q) => (state.user.mistakes || []).includes(q.id));
  const list = activeTab === 'saved' ? savedQs : mistakeQs;

  const totalAttempts = Object.values(state.user.attempts || {}).reduce((acc, a) => acc + (a.count || 0), 0);
  const totalCorrect = Object.values(state.user.attempts || {}).reduce((acc, a) => acc + (a.correctCount || 0), 0);
  const accPct = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-slate-900">🔖 Saved & Mistakes</h1>
          <p class="text-sm text-slate-500 mt-0.5">Xem lại những câu hỏi đã lưu và những câu từng làm sai.</p>
        </div>
        ${list.length ? `<button id="btn-practice-list" class="btn btn-primary btn-sm">▶ Luyện lại (${list.length} câu)</button>` : ''}
      </div>

      ${!dev ? `
        <div class="bg-sky-50 border border-sky-200 text-sky-900 text-sm rounded-xl p-4">
          ℹ️ Ở phiên bản này, chỉ tài khoản <b>Dev mode</b> mới có thể lưu câu hỏi, câu sai và thống kê lâu dài trên GitHub. Người dùng thông thường vẫn xem và luyện tập các mục khác bình thường.
        </div>
      ` : ''}

      <!-- Basic Stats -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Đã lưu</div>
          <div class="text-3xl font-extrabold text-amber-600 mt-1">${savedQs.length}</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Từng làm sai</div>
          <div class="text-3xl font-extrabold text-rose-600 mt-1">${mistakeQs.length}</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Tổng lượt làm</div>
          <div class="text-3xl font-extrabold text-slate-900 mt-1">${totalAttempts}</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Độ chính xác</div>
          <div class="text-3xl font-extrabold text-emerald-600 mt-1">${accPct}%</div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex gap-2">
        <button id="tab-saved" class="btn btn-sm ${activeTab === 'saved' ? 'btn-dark' : 'btn-outline'}">★ Đã lưu (${savedQs.length})</button>
        <button id="tab-mistakes" class="btn btn-sm ${activeTab === 'mistakes' ? 'btn-dark' : 'btn-outline'}">✕ Làm sai (${mistakeQs.length})</button>
      </div>

      ${list.length ? `
        <div class="space-y-3">
          ${list.map((q) => {
            const s = getSubject(q.subject);
            const d = getDifficulty(q.difficulty);
            return `
              <div class="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2 mb-1">
                    <span class="font-mono text-xs font-bold text-sky-700">${esc(q.id)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">${esc(s.e)} ${esc(s.n)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">${esc(QUESTION_TYPE_SHORT[q.type] || q.type)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full text-white" style="background:${d.color}">${esc(d.label)}</span>
                  </div>
                  <div class="text-sm text-slate-800 line-clamp-2">${esc(q.prompt || '(Câu hỏi hình ảnh)')}</div>
                </div>
                <div class="flex gap-2 shrink-0">
                  <a href="#/quiz/single/${esc(q.id)}" class="btn btn-primary btn-sm">▶ Làm lại</a>
                  ${dev ? `<button class="btn btn-outline btn-sm" data-rm-item="${esc(q.id)}">Bỏ</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="card p-10 text-center text-slate-400">
          ${activeTab === 'saved' ? 'Chưa có câu hỏi nào được lưu.' : 'Chưa có câu hỏi nào làm sai.'}
        </div>
      `}
    </div>
  `;

  renderMath(container);

  container.querySelector('#tab-saved').onclick = () => { activeTab = 'saved'; rerender(); };
  container.querySelector('#tab-mistakes').onclick = () => { activeTab = 'mistakes'; rerender(); };
  container.querySelector('#btn-practice-list')?.addEventListener('click', () => {
    launchQuizSession({
      title: activeTab === 'saved' ? 'Luyện câu đã lưu' : 'Luyện câu làm sai',
      questions: list,
      backHash: '#/saved',
      mode: 'practice',
    });
  });
  container.querySelectorAll('[data-rm-item]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.rmItem;
      if (activeTab === 'saved') toggleSavedQuestion(id);
      else removeMistake(id);
      rerender();
    };
  });
}
