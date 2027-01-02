// ==========================================================
// Analytics View (formerly Saved & Mistakes)
// Daily Study Hours Chart + Saved & Mistakes review & stats
// ==========================================================

import { state, isDevMode, getSubject, getDifficulty, toggleSavedQuestion, removeMistake } from '../store.js';
import { QUESTION_TYPE_SHORT } from '../constants.js';
import { esc, renderMath, formatDateVN } from '../utils.js';
import { launchQuizSession } from './quiz-engine.js';

let activeTab = 'saved'; // 'saved' | 'mistakes'

function buildDailyStudyData(days = 14) {
  const logs = state.user.timerLogs || [];
  const map = {};
  logs.forEach((l) => {
    const key = (l.date || '').slice(0, 10);
    if (!key) return;
    map[key] = (map[key] || 0) + (l.seconds || 0);
  });

  const out = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const secs = map[iso] || 0;
    out.push({
      date: iso,
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      seconds: secs,
      hours: secs / 3600,
    });
  }
  return out;
}

export function renderSavedAndMistakes(container, rerender) {
  const dev = isDevMode();
  const savedQs = state.questions.filter((q) => (state.user.saved || []).includes(q.id));
  const mistakeQs = state.questions.filter((q) => (state.user.mistakes || []).includes(q.id));
  const list = activeTab === 'saved' ? savedQs : mistakeQs;

  const totalAttempts = Object.values(state.user.attempts || {}).reduce((acc, a) => acc + (a.count || 0), 0);
  const totalCorrect = Object.values(state.user.attempts || {}).reduce((acc, a) => acc + (a.correctCount || 0), 0);
  const accPct = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const daily = buildDailyStudyData(14);
  const maxHours = Math.max(0.5, ...daily.map((d) => d.hours));
  const totalHours = ((state.user.timerLogs || []).reduce((acc, l) => acc + (l.seconds || 0), 0) / 3600).toFixed(1);

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-slate-900">Analytics</h1>
          <p class="text-sm text-slate-500 mt-0.5">Thống kê số giờ học theo ngày, câu hỏi đã lưu và những câu từng làm sai.</p>
        </div> ${list.length ? `<button id="btn-practice-list" class="btn btn-primary btn-sm">Luyện lại (${list.length} câu)</button>` : ''}
      </div> ${!dev ? `
        <div class="bg-sky-50 border border-sky-200 text-sky-900 text-sm rounded-xl p-4"> Ở phiên bản này, chỉ tài khoản <b>Dev mode</b> (hoặc <b>Local dev</b>) mới lưu trữ thời gian học, câu đã lưu, câu sai và thống kê lâu dài. Người dùng thông thường vẫn xem và luyện tập các mục khác bình thường.
        </div> ` : ''}

      <!-- Summary Stats -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Tổng giờ học</div>
          <div class="text-3xl font-extrabold text-sky-700 mt-1">${totalHours}h</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Đã lưu</div>
          <div class="text-3xl font-extrabold text-amber-600 mt-1">${savedQs.length}</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Từng làm sai</div>
          <div class="text-3xl font-extrabold text-rose-600 mt-1">${mistakeQs.length}</div>
        </div>
        <div class="card p-4">
          <div class="text-xs font-semibold text-slate-500">Độ chính xác</div>
          <div class="text-3xl font-extrabold text-emerald-600 mt-1">${accPct}%</div>
        </div>
      </div>

      <!-- Daily Study Hours Bar Chart (14 days) -->
      <section class="card p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Số giờ học theo ngày (14 ngày gần nhất)</h2>
            <p class="text-xs text-slate-500 mt-0.5">Dữ liệu được ghi nhận từ đồng hồ Timer ở trang Home khi lưu phiên học.</p>
          </div>
          <span class="text-xs font-semibold text-slate-500">Tổng lượt làm: ${totalAttempts}</span>
        </div>
        <div class="h-48 flex items-end gap-1.5 sm:gap-2.5 pt-6 pb-2 border-b border-slate-200 overflow-x-auto"> ${daily.map((d) => {
            const pct = Math.min(100, (d.hours / maxHours) * 100);
            const minTxt = Math.round(d.seconds / 60);
            return `
              <div class="flex-1 min-w-[28px] h-full flex flex-col justify-end items-center gap-1 group" title="${formatDateVN(d.date)}: ${d.hours.toFixed(2)} giờ (${minTxt} phút)">
                <span class="text-[10px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition">${d.hours > 0 ? d.hours.toFixed(1) + 'h' : '0'}</span>
                <div class="w-full max-w-[36px] rounded-t-md transition-all ${d.seconds > 0 ? 'bg-sky-600 group-hover:bg-sky-700' : 'bg-slate-200'}" style="height:${Math.max(4, pct)}%"></div>
              </div> `;
          }).join('')}
        </div>
        <div class="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto"> ${daily.map((d) => `<div class="flex-1 min-w-[28px] text-center text-[10px] font-medium text-slate-500">${d.label}</div>`).join('')}
        </div>
      </section>

      <!-- Tabs: Saved & Mistakes -->
      <div class="flex gap-2">
        <button id="tab-saved" class="btn btn-sm ${activeTab === 'saved' ? 'btn-dark' : 'btn-outline'}">Đã lưu (${savedQs.length})</button>
        <button id="tab-mistakes" class="btn btn-sm ${activeTab === 'mistakes' ? 'btn-dark' : 'btn-outline'}">Làm sai (${mistakeQs.length})</button>
      </div> ${list.length ? `
        <div class="space-y-3"> ${list.map((q) => {
            const s = getSubject(q.subject);
            const d = getDifficulty(q.difficulty);
            return `
              <div class="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2 mb-1">
                    <span class="font-mono text-xs font-bold text-sky-700">${esc(q.id)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">${esc(s.n)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">${esc(QUESTION_TYPE_SHORT[q.type] || q.type)}</span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full text-white" style="background:${d.color}">${esc(d.label)}</span>
                  </div>
                  <div class="text-sm text-slate-800 line-clamp-2">${esc(q.prompt || '(Câu hỏi hình ảnh)')}</div>
                </div>
                <div class="flex gap-2 shrink-0">
                  <a href="#/quiz/single/${esc(q.id)}" class="btn btn-primary btn-sm">Làm lại</a> ${dev ? `<button class="btn btn-outline btn-sm" data-rm-item="${esc(q.id)}">Bỏ</button>` : ''}
                </div>
              </div> `;
          }).join('')}
        </div> ` : `
        <div class="card p-10 text-center text-slate-400"> ${activeTab === 'saved' ? 'Chưa có câu hỏi nào được lưu.' : 'Chưa có câu hỏi nào làm sai.'}
        </div> `}
    </div> `;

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
