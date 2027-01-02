// ==========================================================
// Main Entry & Hash Router for QB Web
// Fixes scroll reset: only scrolls to top when route changes!
// ==========================================================

import { state, loadAllData, getNode, getNodeWithDescendants, getSubject, subscribeTimer } from './store.js';
import { $, formatDuration } from './utils.js';
import { renderSidebar, bindSidebarEvents } from './views/sidebar.js';
import { renderHome } from './views/home.js';
import { renderStudyMaterial } from './views/study-material.js';
import { renderRoadmap } from './views/roadmap.js';
import { renderQuestionBankHome, renderQuestionBankSubject } from './views/question-bank.js';
import { renderQuestionManager } from './views/question-manager.js';
import { renderPackImporter } from './views/pack-importer.js';
import { launchQuizSession, destroyQuizTimer } from './views/quiz-engine.js';
import { renderFullLengthTests } from './views/full-length-tests.js';
import { renderQuestionRush, renderRushSessionReview } from './views/question-rush.js';
import { renderSavedAndMistakes } from './views/saved-mistakes.js';

let lastHash = null;

// Keep sidebar mini timer updated on every view
subscribeTimer((t) => {
  const pill = $('#sidebar-timer-pill');
  const val = $('#sidebar-timer-val');
  if (pill) {
    pill.classList.toggle('hidden', !t.running);
    pill.classList.toggle('flex', t.running);
  }
  if (val) val.textContent = formatDuration(t.remainingSec);
});

function renderShell(activeKey, renderMainFn) {
  destroyQuizTimer();
  const root = $('#app');
  const keepScroll = lastHash === location.hash;
  const savedY = keepScroll ? window.scrollY : 0;

  root.innerHTML = `
    ${renderSidebar(activeKey)}
    <div class="flex-1 flex flex-col min-w-0 min-h-screen">
      <!-- Mobile top bar -->
      <header class="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <button id="mobile-menu-btn" aria-label="Mở menu" class="w-9 h-9 rounded-lg hover:bg-slate-100 text-slate-800 flex items-center justify-center cursor-pointer">
          <span class="text-xl leading-none font-bold">&#9776;</span>
        </button>
        <a href="#/" class="font-extrabold text-slate-900 no-underline">QB Web</a>
        <div class="w-9"></div>
      </header>
      <main id="main-content" class="flex-1 p-5 md:p-8 min-w-0"></main>
    </div> `;

  bindSidebarEvents(() => router(true));
  $('#mobile-menu-btn')?.addEventListener('click', () => {
    $('#sidebar')?.classList.add('open');
    $('#sidebar-backdrop')?.classList.remove('hidden');
  });

  const main = $('#main-content');
  renderMainFn(main, () => router(true));
  if (keepScroll) {
    window.scrollTo({ top: savedY, behavior: 'instant' });
  }
}

function handleQuizRoute(parts) {
  const mode = parts[1];
  const arg = decodeURIComponent(parts[2] || '');

  if (mode === 'single') {
    const q = state.questions.find((x) => x.id === arg);
    launchQuizSession({
      title: `Câu ${arg}`,
      questions: q ? [q] : [],
      backHash: q?.subject ? `#/qb/${q.subject}` : '#/qb',
    });
    return;
  }
  if (mode === 'node') {
    const n = getNode(arg);
    const ids = getNodeWithDescendants(arg);
    const qs = state.questions.filter((q) => (q.nodeIds || []).some((id) => ids.has(id)));
    launchQuizSession({
      title: n ? n.name : 'Luyện tập chủ đề',
      questions: qs,
      backHash: n ? `#/qb/${n.subjectId}` : '#/qb',
    });
    return;
  }
  if (mode === 'nodes') {
    const rawIds = arg.split(',').filter(Boolean);
    const allowed = new Set();
    rawIds.forEach((id) => getNodeWithDescendants(id).forEach((x) => allowed.add(x)));
    const qs = state.questions.filter((q) => (q.nodeIds || []).some((id) => allowed.has(id)));
    const firstNode = getNode(rawIds[0]);
    launchQuizSession({
      title: `Cụm ${rawIds.length} chủ đề`,
      questions: qs,
      backHash: firstNode ? `#/qb/${firstNode.subjectId}` : '#/qb',
    });
    return;
  }
  if (mode === 'combo') {
    const c = (state.config.combos || []).find((x) => x.id === arg);
    const allowed = new Set();
    (c?.nodeIds || []).forEach((id) => getNodeWithDescendants(id).forEach((x) => allowed.add(x)));
    const qs = state.questions.filter((q) => (q.nodeIds || []).some((id) => allowed.has(id)));
    launchQuizSession({
      title: c?.title || 'Cụm làm bài',
      questions: qs,
      backHash: c ? `#/qb/${c.subjectId}` : '#/qb',
    });
    return;
  }
  if (mode === 'subject') {
    const s = getSubject(arg);
    const qs = state.questions.filter((q) => q.subject === arg);
    launchQuizSession({
      title: `Luyện tập ${s?.n || ''}`,
      questions: qs,
      backHash: `#/qb/${arg}`,
    });
    return;
  }
  if (mode === 'unclassified') {
    const qs = state.questions.filter((q) => q.subject === arg && !(q.nodeIds || []).length);
    launchQuizSession({
      title: 'Câu hỏi chưa xác định',
      questions: qs,
      backHash: `#/qb/${arg}`,
    });
  }
}

function router(isRerender = false) {
  const curHash = location.hash;
  const hashChanged = curHash !== lastHash;
  if (!isRerender && hashChanged) {
    window.scrollTo(0, 0);
  }
  const hash = curHash.replace(/^#\/?/, '');
  const parts = hash ? hash.split('/') : [];
  const head = parts[0] || '';

  if (head === 'quiz') {
    lastHash = curHash;
    handleQuizRoute(parts);
    return;
  }

  switch (head) {
    case '':
      renderShell('home', (el, re) => renderHome(el, re));
      break;
    case 'materials':
      renderShell('materials', (el, re) => renderStudyMaterial(el, re));
      break;
    case 'roadmap':
      renderShell('roadmap', (el, re) => renderRoadmap(el, re));
      break;
    case 'qb':
      if (parts[1] && parts[2] === 'manage') {
        renderShell('qb', (el, re) => renderQuestionManager(el, parts[1], re));
      } else if (parts[1] && parts[2] === 'import') {
        renderShell('qb', (el, re) => renderPackImporter(el, parts[1], re));
      } else if (parts[1]) {
        renderShell('qb', (el, re) => renderQuestionBankSubject(el, parts[1], re));
      } else {
        renderShell('qb', (el, re) => renderQuestionBankHome(el, re));
      }
      break;
    case 'full-tests':
      renderShell('full-tests', (el, re) => renderFullLengthTests(el, re));
      break;
    case 'rush':
      if (parts[1] === 'review' && parts[2]) {
        renderShell('rush', (el, re) => renderRushSessionReview(el, parts[2], re));
      } else {
        renderShell('rush', (el, re) => renderQuestionRush(el, re));
      }
      break;
    case 'saved':
      renderShell('saved', (el, re) => renderSavedAndMistakes(el, re));
      break;
    default:
      renderShell('home', (el, re) => renderHome(el, re));
  }
  lastHash = curHash;
}

window.addEventListener('hashchange', () => router(false));

(async () => {
  $('#app').innerHTML = `
    <div class="flex-1 flex flex-col items-center justify-center min-h-screen text-slate-500 gap-3">
      <div class="font-semibold text-sm">Đang tải dữ liệu QB Web...</div>
    </div> `;
  await loadAllData();
  router(false);
})();
