// ==========================================================
// Left Sidebar Navigation (OnePrep-inspired, customized)
// ==========================================================

import { state, isDevMode, saveGhConfig, clearGhToken, loadAllData } from '../store.js';
import { esc, openModal, closeModal, toast, formatDuration, $ } from '../utils.js';

export function openDevAuthModal(onChanged) {
  const dev = isDevMode();
  const body = openModal(`
    <div class="flex items-center justify-between gap-2 mb-3">
      <h3 class="text-lg font-bold text-slate-900">🔑 Dev Mode & GitHub Sign In</h3>
      <span class="text-xs font-bold px-2.5 py-1 rounded-full ${dev ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">
        ${dev ? 'Đang bật' : 'Chưa đăng nhập'}
      </span>
    </div>
    <p class="text-xs text-slate-500 leading-relaxed mb-4">
      Dùng <b>Fine-grained Personal Access Token</b> của GitHub với quyền <b>Contents: Read and write</b> cho repository chứa trang web.
      Token chỉ lưu trong trình duyệt này (<code>localStorage</code>).
    </p>
    <div class="space-y-3">
      <div>
        <label class="block text-xs font-semibold text-slate-600 mb-1">Repository (owner/ten-repo)</label>
        <input id="gh-repo" class="inp" value="${esc(state.gh.repo)}" placeholder="username/QB_web" />
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-600 mb-1">Branch</label>
        <input id="gh-branch" class="inp" value="${esc(state.gh.branch || 'main')}" placeholder="main" />
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-600 mb-1">GitHub Token</label>
        <input id="gh-token" type="password" class="inp" value="${esc(state.gh.token)}" placeholder="github_pat_..." />
      </div>
    </div>
    <div class="flex items-center justify-between gap-2 mt-6">
      ${dev ? `<button class="btn btn-soft-danger" id="gh-logout">Đăng xuất</button>` : `<span></span>`}
      <div class="flex gap-2">
        <button class="btn btn-outline" id="gh-cancel">Đóng</button>
        <button class="btn btn-primary" id="gh-save">Kết nối & Lưu</button>
      </div>
    </div>
  `, 'max-w-md');

  $('#gh-cancel', body).onclick = closeModal;
  if ($('#gh-logout', body)) {
    $('#gh-logout', body).onclick = () => {
      clearGhToken();
      closeModal();
      toast('Đã thoát Dev mode');
      if (onChanged) onChanged();
    };
  }
  $('#gh-save', body).onclick = async () => {
    const repo = $('#gh-repo', body).value.trim();
    const branch = $('#gh-branch', body).value.trim() || 'main';
    const token = $('#gh-token', body).value.trim();
    saveGhConfig({ repo, branch, token });
    closeModal();
    if (isDevMode()) {
      toast('Đang kết nối GitHub...');
      await loadAllData();
      toast('Đã đăng nhập Dev mode ✓', 'success');
    }
    if (onChanged) onChanged();
  };
}

export function renderSidebar(activeKey) {
  const dev = isDevMode();
  const navBtn = (key, hash, icon, label) => `
    <a href="${hash}" class="nav-item ${activeKey === key ? 'active' : ''}" data-nav-link>
      <span class="text-base leading-none">${icon}</span>
      <span class="truncate">${label}</span>
    </a>
  `;

  return `
    <aside id="sidebar" class="sidebar-shell h-screen sticky top-0 px-3 py-4">
      <!-- Brand -->
      <div class="flex items-center justify-between px-2 mb-5">
        <a href="#/" class="flex items-center gap-2.5 text-white no-underline">
          <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-xl font-bold shadow-inner">
            ☁️
          </div>
          <div>
            <div class="text-base font-extrabold tracking-tight leading-none">QB Web</div>
            <div class="text-[11px] text-sky-200 mt-0.5">Personal Study Hub</div>
          </div>
        </a>
        <button id="sidebar-close" class="lg:hidden text-white/80 hover:text-white text-xl px-1 cursor-pointer">✕</button>
      </div>

      <!-- Mini running timer pill (visible when timer active outside home) -->
      <div id="sidebar-timer-pill" class="${state.timer.running ? 'flex' : 'hidden'} items-center justify-between gap-2 mx-1 mb-3 px-3 py-2 rounded-xl bg-white/12 border border-white/15 text-white text-xs">
        <a href="#/" class="flex items-center gap-1.5 font-mono font-bold text-white no-underline">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span id="sidebar-timer-val">${formatDuration(state.timer.remainingSec)}</span>
        </a>
        <span class="text-[10px] text-sky-200 truncate max-w-[90px]">Timer</span>
      </div>

      <!-- Primary links (no SAT/ACT row; Study Material & Roadmap replace Ask Preppy & Study Planner) -->
      <nav class="space-y-1">
        ${navBtn('home', '#/', '🏠', 'Home')}
        ${navBtn('materials', '#/materials', '📚', 'Study Material')}
        ${navBtn('roadmap', '#/roadmap', '🗺️', 'Roadmap')}
      </nav>

      <!-- Practice section -->
      <div class="mt-6 mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-sky-200/75">
        Practice
      </div>
      <nav class="space-y-1">
        ${navBtn('qb', '#/qb', '🗄️', 'Question Bank')}
        ${navBtn('full-tests', '#/full-tests', '📝', 'Full-Length Tests')}
        ${navBtn('rush', '#/rush', '⚡', 'Question Rush')}
        ${navBtn('saved', '#/saved', '🔖', 'Saved & Mistakes')}
      </nav>

      <!-- Spacer -->
      <div class="flex-1"></div>

      <!-- Dev Mode account footer (bottom 3 rows removed per spec) -->
      <div class="pt-3 border-t border-white/15">
        <button id="btn-dev-auth" class="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition cursor-pointer text-left">
          <div class="w-9 h-9 rounded-full ${dev ? 'bg-emerald-400 text-slate-900' : 'bg-white/20 text-white'} flex items-center justify-center font-bold text-sm shrink-0">
            ${dev ? 'DEV' : '🔑'}
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-sm font-bold text-white truncate">Dev mode</div>
            <div class="text-[11px] ${dev ? 'text-emerald-300' : 'text-sky-200'} truncate">
              ${dev ? 'Đã kết nối • Bấm cài đặt' : 'Sign in để chỉnh sửa'}
            </div>
          </div>
        </button>
      </div>
    </aside>
    <div id="sidebar-backdrop" class="fixed inset-0 bg-slate-900/40 z-40 hidden lg:hidden"></div>
  `;
}

export function bindSidebarEvents(rerender) {
  const sidebar = $('#sidebar');
  const backdrop = $('#sidebar-backdrop');
  const closeDrawer = () => {
    sidebar?.classList.remove('open');
    backdrop?.classList.add('hidden');
  };
  $('#sidebar-close')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);
  document.querySelectorAll('[data-nav-link]').forEach((a) => {
    a.addEventListener('click', closeDrawer);
  });
  $('#btn-dev-auth')?.addEventListener('click', () => openDevAuthModal(rerender));
}
