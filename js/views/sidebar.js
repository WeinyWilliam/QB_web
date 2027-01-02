// ==========================================================
// Left Sidebar Navigation (Clean, no emojis, with Local Dev)
// ==========================================================

import {
  state,
  isDevMode,
  isGitHubMode,
  isLocalDevMode,
  setLocalDevMode,
  saveGhConfig,
  clearGhToken,
  loadAllData,
} from '../store.js';
import { esc, openModal, closeModal, toast, formatDuration, $ } from '../utils.js';

export function openDevAuthModal(onChanged) {
  const ghOn = isGitHubMode();
  const localOn = isLocalDevMode();
  const dev = isDevMode();

  const body = openModal(`
    <div class="flex items-center justify-between gap-2 mb-3">
      <h3 class="text-lg font-bold text-slate-900">Dev mode</h3>
      <span class="text-xs font-bold px-2.5 py-1 rounded-full ${dev ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}"> ${ghOn ? 'GitHub' : localOn ? 'Local dev' : 'Read-only'}
      </span>
    </div>

    <!-- Local Dev Mode box -->
    <div class="p-3.5 rounded-xl border ${localOn ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'} mb-4 flex items-center justify-between gap-3">
      <div>
        <div class="text-sm font-bold text-slate-900">Local dev</div>
        <div class="text-xs text-slate-600 mt-0.5"> Bật quyền chỉnh sửa và lưu trực tiếp trong trình duyệt (localStorage) để thử nghiệm khi chưa kết nối GitHub.
        </div>
      </div>
      <button id="toggle-local-dev" class="btn btn-sm ${localOn ? 'btn-soft-danger' : 'btn-primary'} shrink-0"> ${localOn ? 'Tắt Local dev' : 'Bật Local dev'}
      </button>
    </div>

    <div class="border-t border-slate-200 pt-4">
      <div class="text-sm font-bold text-slate-900 mb-1">GitHub Sign In</div>
      <p class="text-xs text-slate-500 leading-relaxed mb-3"> Dùng Fine-grained Personal Access Token với quyền <b>Contents: Read and write</b> cho repository chứa trang web.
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
    </div>

    <div class="flex items-center justify-between gap-2 mt-6"> ${ghOn ? `<button class="btn btn-soft-danger btn-sm" id="gh-logout">Đăng xuất GitHub</button>` : `<span></span>`}
      <div class="flex gap-2">
        <button class="btn btn-outline" id="gh-cancel">Đóng</button>
        <button class="btn btn-primary" id="gh-save">Kết nối GitHub</button>
      </div>
    </div> `, 'max-w-md');

  $('#gh-cancel', body).onclick = closeModal;

  $('#toggle-local-dev', body).onclick = async () => {
    const next = !isLocalDevMode();
    setLocalDevMode(next);
    closeModal();
    await loadAllData();
    toast(next ? 'Đã bật Local dev' : 'Đã tắt Local dev', next ? 'success' : 'dark');
    if (onChanged) onChanged();
  };

  if ($('#gh-logout', body)) {
    $('#gh-logout', body).onclick = () => {
      clearGhToken();
      closeModal();
      toast('Đã đăng xuất GitHub');
      if (onChanged) onChanged();
    };
  }

  $('#gh-save', body).onclick = async () => {
    const repo = $('#gh-repo', body).value.trim();
    const branch = $('#gh-branch', body).value.trim() || 'main';
    const token = $('#gh-token', body).value.trim();
    saveGhConfig({ repo, branch, token });
    closeModal();
    if (isGitHubMode()) {
      toast('Đang kết nối GitHub...');
      await loadAllData();
      toast('Đã đăng nhập GitHub', 'success');
    }
    if (onChanged) onChanged();
  };
}

export function renderSidebar(activeKey) {
  const ghOn = isGitHubMode();
  const localOn = isLocalDevMode();
  const dev = isDevMode();
  const navBtn = (key, hash, label) => `
    <a href="${hash}" class="nav-item ${activeKey === key ? 'active' : ''}" data-nav-link>
      <span class="truncate">${label}</span>
    </a> `;

  const modeLabel = ghOn ? 'GitHub connected' : localOn ? 'Local dev' : 'Sign in to edit';

  return `
    <aside id="sidebar" class="sidebar-shell h-screen sticky top-0 px-3 py-4">
      <!-- Brand -->
      <div class="flex items-center justify-between px-2 mb-5">
        <a href="#/" class="flex items-center gap-2.5 text-white no-underline">
          <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-sm font-extrabold shadow-inner"> QB
          </div>
          <div>
            <div class="text-base font-extrabold tracking-tight leading-none">QB Web</div>
            <div class="text-[11px] text-sky-200 mt-0.5">Personal Study Hub</div>
          </div>
        </a>
        <button id="sidebar-close" class="lg:hidden text-white/80 hover:text-white text-xl px-1 cursor-pointer">✕</button>
      </div>

      <!-- Mini running timer pill (visible when timer active) -->
      <div id="sidebar-timer-pill" class="${state.timer.running ? 'flex' : 'hidden'} items-center justify-between gap-2 mx-1 mb-3 px-3 py-2 rounded-xl bg-white/12 border border-white/15 text-white text-xs">
        <a href="#/" class="flex items-center gap-1.5 font-mono font-bold text-white no-underline">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span id="sidebar-timer-val">${formatDuration(state.timer.remainingSec)}</span>
        </a>
        <span class="text-[10px] text-sky-200 truncate max-w-[90px]">Timer</span>
      </div>

      <!-- Primary links -->
      <nav class="space-y-1"> ${navBtn('home', '#/', 'Home')}
        ${navBtn('materials', '#/materials', 'Study Material')}
        ${navBtn('roadmap', '#/roadmap', 'Roadmap')}
      </nav>

      <!-- Practice section -->
      <div class="mt-6 mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-sky-200/75"> Practice
      </div>
      <nav class="space-y-1"> ${navBtn('qb', '#/qb', 'Question Bank')}
        ${navBtn('full-tests', '#/full-tests', 'Full-Length Tests')}
        ${navBtn('rush', '#/rush', 'Question Rush')}
        ${navBtn('saved', '#/saved', 'Analytics')}
      </nav>

      <!-- Spacer -->
      <div class="flex-1"></div>

      <!-- Dev Mode account footer -->
      <div class="pt-3 border-t border-white/15">
        <button id="btn-dev-auth" class="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition cursor-pointer text-left">
          <div class="w-9 h-9 rounded-full ${dev ? 'bg-emerald-400 text-slate-900' : 'bg-white/20 text-white'} flex items-center justify-center font-bold text-[11px] shrink-0"> ${ghOn ? 'GH' : localOn ? 'LOC' : 'DEV'}
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-sm font-bold text-white truncate">Dev mode</div>
            <div class="text-[11px] ${dev ? 'text-emerald-300' : 'text-sky-200'} truncate"> ${modeLabel}
            </div>
          </div>
        </button>
      </div>
    </aside>
    <div id="sidebar-backdrop" class="fixed inset-0 bg-slate-900/45 z-40 hidden lg:hidden"></div> `;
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
