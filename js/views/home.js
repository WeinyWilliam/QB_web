// ==========================================================
// Home View — Customizable Banner, Continuous Timer, Tests & Updates
// ==========================================================

import {
  state,
  isDevMode,
  saveConfig,
  getSubject,
  setTimerDuration,
  startTimer,
  pauseTimer,
  resetTimer,
  stopTimer,
  subscribeTimer,
} from '../store.js';
import {
  $,
  esc,
  formatDuration,
  formatDateVN,
  daysUntil,
  openModal,
  closeModal,
  confirmDialog,
  readImageFile,
  uid,
  toast,
  subjectBgStyle,
} from '../utils.js';

let unsubHomeTimer = null;

function examBadgeHtml(dateStr) {
  const n = daysUntil(dateStr);
  if (n === null) return '';
  const [cls, txt] =
    n < 0
      ? ['bg-slate-200 text-slate-600', 'Đã qua']
      : n === 0
        ? ['bg-rose-600 text-white', 'Hôm nay']
        : n <= 3
          ? ['bg-amber-500 text-white', `Còn ${n} ngày`]
          : ['bg-sky-100 text-sky-800', `Còn ${n} ngày`];
  return `<span class="text-xs font-bold px-2.5 py-1 rounded-full ${cls}">📝 Kiểm tra • ${formatDateVN(dateStr)} • ${txt}</span>`;
}

export function renderHome(container, rerender) {
  if (unsubHomeTimer) {
    unsubHomeTimer();
    unsubHomeTimer = null;
  }

  const dev = isDevMode();
  const h = state.config.home || {};
  const bannerStyle = h.bannerImage
    ? `background: linear-gradient(120deg, rgba(15,76,117,0.78), rgba(2,132,199,0.58)), url('${h.bannerImage}') center/cover no-repeat;`
    : `background: ${h.bannerBg || 'linear-gradient(135deg, #0f4c75 0%, #0284c7 55%, #38bdf8 100%)'};`;

  const tests = [...(state.config.tests || [])].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const updates = [...(state.config.updates || [])].slice(0, 20);
  const totalLoggedMin = Math.round((state.user.timerLogs || []).reduce((acc, l) => acc + (l.seconds || 0), 0) / 60);

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
      <!-- Top Customizable Banner -->
      <section class="relative rounded-2xl overflow-hidden shadow-sm border border-slate-200 text-white p-7 md:p-9" style="${bannerStyle}">
        <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div class="max-w-2xl">
            <h1 class="text-2xl md:text-4xl font-extrabold tracking-tight ts">${esc(h.title || 'QB Web')}</h1>
            <p class="text-sm md:text-base text-sky-100 mt-2 ts">${esc(h.subtitle || 'Không gian tự học và luyện đề cá nhân.')}</p>
          </div>
          ${dev ? `<button id="btn-edit-banner" class="btn btn-sm bg-white/20 hover:bg-white/30 text-white border border-white/25 backdrop-blur-sm self-start md:self-auto">🎨 Chỉnh nền trang chủ</button>` : ''}
        </div>
      </section>

      <!-- Large Continuous Countdown Timer -->
      <section class="card p-6 md:p-8">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div class="flex items-center gap-2.5">
              <span class="text-2xl">⏱️</span>
              <h2 class="text-xl font-extrabold text-slate-900">Timer</h2>
              <span id="timer-status-badge" class="text-xs font-bold px-2.5 py-0.5 rounded-full ${state.timer.running ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">
                ${state.timer.running ? 'Đang chạy' : 'Tạm dừng'}
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1.5">
              Đồng hồ đếm ngược chạy liên tục khi bạn còn mở web (kể cả khi chuyển sang mục khác).
              ${dev ? `Tổng thời gian đã lưu: <b>${totalLoggedMin} phút</b>.` : '<i>Lưu lịch sử thời gian chỉ bật ở Dev mode.</i>'}
            </p>
            <div class="flex flex-wrap gap-2 mt-4">
              ${[15, 25, 45, 60, 90].map((m) => `<button class="btn btn-outline btn-sm" data-preset="${m}">${m} phút</button>`).join('')}
              <button id="btn-timer-custom" class="btn btn-outline btn-sm">⚙️ Tùy chỉnh</button>
            </div>
          </div>

          <div class="flex flex-col items-center lg:items-end gap-3">
            <div id="home-timer-display" class="font-mono font-extrabold text-5xl md:text-7xl tracking-tight text-slate-900 tabular-nums select-none">
              ${formatDuration(state.timer.remainingSec)}
            </div>
            <div class="text-xs font-medium text-slate-500" id="home-timer-label">${esc(state.timer.label || 'Phiên tự học')}</div>
            <div class="flex flex-wrap gap-2">
              <button id="btn-timer-toggle" class="btn ${state.timer.running ? 'btn-dark' : 'btn-primary'} px-6">
                ${state.timer.running ? '⏸ Tạm dừng' : '▶ Bắt đầu'}
              </button>
              <button id="btn-timer-reset" class="btn btn-outline">↻ Đặt lại</button>
              ${dev ? `<button id="btn-timer-save" class="btn btn-accent">💾 Lưu phiên</button>` : ''}
            </div>
          </div>
        </div>
        ${dev && (state.user.timerLogs || []).length ? `
          <details class="mt-5 pt-4 border-t border-slate-100">
            <summary class="text-xs font-bold text-slate-600 cursor-pointer hover:text-slate-900">
              📊 Lịch sử học gần đây (${state.user.timerLogs.length} phiên)
            </summary>
            <div class="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
              ${state.user.timerLogs.slice(0, 8).map((log) => `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div class="font-bold text-slate-800 truncate">${esc(log.label || 'Phiên học')}</div>
                  <div class="text-slate-500 mt-0.5">${formatDuration(log.seconds)} • ${formatDateVN(log.date)}</div>
                </div>
              `).join('')}
            </div>
          </details>
        ` : ''}
      </section>

      <!-- Bottom Grid: Tests (like MCQ.html) & Recent Updates -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Bài kiểm tra -->
        <section class="lg:col-span-7 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-extrabold text-slate-900">🔔 Bài kiểm tra</h2>
            ${dev ? `<button id="btn-add-test" class="btn btn-primary btn-sm">＋ Thêm bài kiểm tra</button>` : ''}
          </div>
          ${tests.length ? `
            <div class="space-y-3">
              ${tests.map((t) => {
                const s = getSubject(t.subjectId);
                const urgent = t.date && daysUntil(t.date) >= 0 && daysUntil(t.date) <= 3;
                return `
                  <div class="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${urgent ? 'border-amber-400 ring-1 ring-amber-200' : ''}">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2 mb-1.5">
                        <span class="text-white text-xs font-bold px-2.5 py-0.5 rounded-lg" style="${subjectBgStyle(s)}">${esc(s.e)} ${esc(s.n)}</span>
                        ${t.date ? examBadgeHtml(t.date) : ''}
                      </div>
                      <div class="font-bold text-slate-800">${esc(t.title)}</div>
                      ${t.note ? `<div class="text-xs text-slate-500 mt-0.5">${esc(t.note)}</div>` : ''}
                    </div>
                    <div class="flex flex-wrap gap-2 shrink-0">
                      ${t.link ? `<a href="${esc(t.link)}" ${t.link.startsWith('#') ? '' : 'target="_blank" rel="noopener"'} class="btn btn-primary btn-sm">▶ Mở</a>` : ''}
                      ${dev ? `
                        <button class="btn btn-outline btn-sm" data-edit-test="${esc(t.id)}">✏️</button>
                        <button class="btn btn-soft-danger btn-sm" data-del-test="${esc(t.id)}">🗑</button>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div class="card p-8 text-center text-sm text-slate-400">Hiện chưa có bài kiểm tra nào.</div>`}
        </section>

        <!-- Những cập nhật -->
        <section class="lg:col-span-5 space-y-3">
          <h2 class="text-lg font-extrabold text-slate-900">🆕 Cập nhật gần đây</h2>
          ${updates.length ? `
            <div class="card divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
              ${updates.map((u) => {
                if (u.type === 'edit') {
                  return `
                    <a href="#/quiz/single/${esc(u.questionId)}" class="block p-3.5 hover:bg-slate-50 transition no-underline">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">✏️ Chỉnh câu hỏi & đáp án</span>
                        <span class="text-[11px] text-slate-400">${formatDateVN(u.createdAt)}</span>
                      </div>
                      <div class="text-sm font-semibold text-slate-800 mt-1">
                        ID: <span class="font-mono text-sky-700 underline">${esc(u.questionId)}</span>
                      </div>
                      ${u.note ? `<div class="text-xs text-slate-500 mt-0.5">${esc(u.note)}</div>` : ''}
                    </a>
                  `;
                }
                if (u.type === 'add') {
                  const targetHash = u.questionId
                    ? `#/quiz/single/${esc(u.questionId)}`
                    : u.nodeId
                      ? `#/qb/${esc(u.subjectId || '')}`
                      : '#/qb';
                  return `
                    <a href="${targetHash}" class="block p-3.5 hover:bg-slate-50 transition no-underline">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">➕ Thêm câu hỏi</span>
                        <span class="text-[11px] text-slate-400">${formatDateVN(u.createdAt)}</span>
                      </div>
                      <div class="text-sm font-semibold text-slate-800 mt-1">
                        📁 <span class="text-sky-700 underline">${esc(u.parentName || 'Chưa xác định')}</span>
                        ${u.count ? `<span class="text-xs text-slate-500 font-normal"> (${u.count} câu)</span>` : ''}
                      </div>
                    </a>
                  `;
                }
                return `
                  <div class="p-3.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">🔔 Cập nhật</span>
                      <span class="text-[11px] text-slate-400">${formatDateVN(u.createdAt)}</span>
                    </div>
                    <div class="text-sm text-slate-700 mt-1">${esc(u.note || '')}</div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div class="card p-8 text-center text-sm text-slate-400">Chưa có cập nhật nào được ghi lại.</div>`}
        </section>
      </div>
    </div>
  `;

  // Live timer subscription
  const syncTimerUI = (t) => {
    const d = $('#home-timer-display');
    const b = $('#btn-timer-toggle');
    const st = $('#timer-status-badge');
    const lb = $('#home-timer-label');
    const pill = $('#sidebar-timer-pill');
    const pillVal = $('#sidebar-timer-val');
    if (d) d.textContent = formatDuration(t.remainingSec);
    if (lb) lb.textContent = t.label || 'Phiên tự học';
    if (b) {
      b.innerHTML = t.running ? '⏸ Tạm dừng' : '▶ Bắt đầu';
      b.className = `btn ${t.running ? 'btn-dark' : 'btn-primary'} px-6`;
    }
    if (st) {
      st.textContent = t.running ? 'Đang chạy' : 'Tạm dừng';
      st.className = `text-xs font-bold px-2.5 py-0.5 rounded-full ${t.running ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`;
    }
    if (pill) pill.classList.toggle('hidden', !t.running);
    if (pill) pill.classList.toggle('flex', t.running);
    if (pillVal) pillVal.textContent = formatDuration(t.remainingSec);
  };
  unsubHomeTimer = subscribeTimer(syncTimerUI);

  // Timer actions
  $('#btn-timer-toggle')?.addEventListener('click', () => {
    state.timer.running ? pauseTimer() : startTimer();
  });
  $('#btn-timer-reset')?.addEventListener('click', () => resetTimer());
  $('#btn-timer-save')?.addEventListener('click', () => {
    if (state.timer.elapsedSec < 10) {
      toast('Chạy tối thiểu 10 giây để lưu phiên học.', 'warn');
      return;
    }
    stopTimer(true);
    toast('Đã lưu phiên học ✓', 'success');
    rerender();
  });
  container.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTimerDuration(Number(btn.dataset.preset), 0, `Tự học ${btn.dataset.preset} phút`);
    });
  });
  $('#btn-timer-custom')?.addEventListener('click', () => {
    const curMin = Math.floor(state.timer.durationSec / 60);
    const curSec = state.timer.durationSec % 60;
    const body = openModal(`
      <h3 class="text-lg font-bold">⚙️ Tùy chỉnh Timer</h3>
      <div class="grid grid-cols-2 gap-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Phút</label>
          <input id="tm-min" type="number" min="0" value="${curMin}" class="inp mt-1" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Giây</label>
          <input id="tm-sec" type="number" min="0" max="59" value="${curSec}" class="inp mt-1" />
        </div>
      </div>
      <div class="mt-3">
        <label class="text-xs font-semibold text-slate-600">Nhãn phiên học</label>
        <input id="tm-lbl" class="inp mt-1" value="${esc(state.timer.label || 'Phiên tự học')}" />
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="tm-cancel">Hủy</button>
        <button class="btn btn-primary" id="tm-ok">Áp dụng</button>
      </div>
    `, 'max-w-sm');
    $('#tm-cancel', body).onclick = closeModal;
    $('#tm-ok', body).onclick = () => {
      setTimerDuration($('#tm-min', body).value, $('#tm-sec', body).value, $('#tm-lbl', body).value.trim());
      closeModal();
    };
  });

  // Dev: Edit home banner
  $('#btn-edit-banner')?.addEventListener('click', () => {
    let draftImg = h.bannerImage || '';
    const body = openModal(`
      <h3 class="text-lg font-bold">🎨 Chỉnh nền trang chủ</h3>
      <div class="space-y-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tiêu đề</label>
          <input id="hb-title" class="inp mt-1" value="${esc(h.title || 'QB Web')}" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Mô tả ngắn</label>
          <input id="hb-sub" class="inp mt-1" value="${esc(h.subtitle || '')}" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Nền gradient (CSS)</label>
          <input id="hb-grad" class="inp mt-1 font-mono text-xs" value="${esc(h.bannerBg || '')}" />
        </div>
        <div class="flex flex-wrap gap-2 items-center">
          <label class="btn btn-outline btn-sm cursor-pointer">
            🖼️ Chọn ảnh nền
            <input id="hb-file" type="file" accept="image/*" class="hidden" />
          </label>
          <button id="hb-clear-img" class="btn btn-soft-danger btn-sm">Bỏ ảnh</button>
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="hb-cancel">Hủy</button>
        <button class="btn btn-primary" id="hb-save">Lưu lên GitHub</button>
      </div>
    `, 'max-w-md');
    $('#hb-file', body).onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      draftImg = await readImageFile(f, 1400, 0.78);
      toast('Đã chọn ảnh nền ✓');
    };
    $('#hb-clear-img', body).onclick = () => { draftImg = ''; toast('Đã bỏ ảnh nền'); };
    $('#hb-cancel', body).onclick = closeModal;
    $('#hb-save', body).onclick = async () => {
      state.config.home = {
        title: $('#hb-title', body).value.trim() || 'QB Web',
        subtitle: $('#hb-sub', body).value.trim(),
        bannerBg: $('#hb-grad', body).value.trim() || 'linear-gradient(135deg, #0f4c75 0%, #0284c7 55%, #38bdf8 100%)',
        bannerImage: draftImg,
      };
      closeModal();
      await saveConfig('Update home banner');
      rerender();
    };
  });

  // Dev: Add / Edit / Delete Test card
  const openTestModal = (existing = null) => {
    const t = existing || { id: uid('TST'), title: '', subjectId: state.config.subjects[0]?.id || '', date: '', note: '', link: '' };
    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? '✏️ Sửa bài kiểm tra' : '＋ Thêm bài kiểm tra'}</h3>
      <div class="space-y-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tên bài kiểm tra</label>
          <input id="tt-title" class="inp mt-1" value="${esc(t.title)}" placeholder="VD: Kiểm tra giữa kỳ 1" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="text-xs font-semibold text-slate-600">Môn học</label>
            <select id="tt-subj" class="inp mt-1">
              ${state.config.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === t.subjectId ? 'selected' : ''}>${esc(s.e)} ${esc(s.n)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs font-semibold text-slate-600">Ngày kiểm tra</label>
            <input id="tt-date" type="date" class="inp mt-1" value="${esc(t.date || '')}" />
          </div>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Link đề / bài ôn (tùy chọn)</label>
          <input id="tt-link" class="inp mt-1" value="${esc(t.link || '')}" placeholder="https://... hoặc #/qb/..." />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Ghi chú</label>
          <input id="tt-note" class="inp mt-1" value="${esc(t.note || '')}" placeholder="Phạm vi ôn tập..." />
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="tt-cancel">Hủy</button>
        <button class="btn btn-primary" id="tt-save">Lưu</button>
      </div>
    `, 'max-w-md');
    $('#tt-cancel', body).onclick = closeModal;
    $('#tt-save', body).onclick = async () => {
      const next = {
        id: t.id,
        title: $('#tt-title', body).value.trim(),
        subjectId: $('#tt-subj', body).value,
        date: $('#tt-date', body).value,
        link: $('#tt-link', body).value.trim(),
        note: $('#tt-note', body).value.trim(),
      };
      if (!next.title) return toast('Hãy nhập tên bài kiểm tra!', 'warn');
      if (existing) {
        const idx = state.config.tests.findIndex((x) => x.id === t.id);
        if (idx >= 0) state.config.tests[idx] = next;
      } else {
        state.config.tests.push(next);
      }
      closeModal();
      await saveConfig('Update home tests');
      rerender();
    };
  };

  $('#btn-add-test')?.addEventListener('click', () => openTestModal(null));
  container.querySelectorAll('[data-edit-test]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.config.tests.find((x) => x.id === btn.dataset.editTest);
      if (item) openTestModal(item);
    });
  });
  container.querySelectorAll('[data-del-test]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delTest;
      confirmDialog('Xóa bài kiểm tra?', 'Mục này sẽ bị xóa khỏi trang chủ.', 'Xóa', async () => {
        state.config.tests = state.config.tests.filter((x) => x.id !== id);
        await saveConfig('Delete home test');
        rerender();
      });
    });
  });
}
