// ==========================================================
// Data Store & GitHub Contents API Persistence Layer
// ==========================================================

import { DEFAULT_CONFIG, DEFAULT_USER_STATE, DEFAULT_DIFFICULTIES, DEFAULT_SUBJECTS } from './constants.js';
import { uid, toast, slugify } from './utils.js';

const CFG_KEY = 'qb_gh_cfg';
const LOCAL_DEV_KEY = 'qb_local_dev_enabled';
const LOCAL_CONFIG_KEY = 'qb_local_config';
const LOCAL_QUESTIONS_KEY = 'qb_local_questions';
const LOCAL_USER_KEY = 'qb_local_user_state';

export const state = {
  gh: { repo: '', branch: 'main', token: '' },
  localDev: localStorage.getItem(LOCAL_DEV_KEY) === '1',
  config: structuredClone(DEFAULT_CONFIG),
  questions: [],
  user: structuredClone(DEFAULT_USER_STATE),
  loaded: false,
  // Transient runtime image cache (for zip-imported images before commit)
  imageCache: {}, // relativePath -> dataUrl
  // Global study timer state (runs continuously while web is open)
  timer: {
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    running: false,
    label: 'Phiên tự học',
    intervalId: null,
    startedAt: null,
    elapsedSec: 0,
    listeners: new Set(),
  },
  // Current session-only answers (for non-dev users who don't persist)
  sessionAttempts: {},
  // Route state
  currentRoute: 'home',
  routeParams: [],
};

// Auto-detect GitHub repo when hosted on github.io
function initGhConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    state.gh = { repo: saved.repo || '', branch: saved.branch || 'main', token: saved.token || '' };
  } catch {
    state.gh = { repo: '', branch: 'main', token: '' };
  }
  const h = location.hostname;
  const seg = location.pathname.split('/')[1] || '';
  if (!state.gh.repo && h.endsWith('github.io')) {
    state.gh.repo = `${h.split('.')[0]}/${seg && !seg.includes('.') ? seg : h}`;
  }
}
initGhConfig();

export const isGitHubMode = () => !!(state.gh.token && state.gh.repo);
export const isLocalDevMode = () => !!state.localDev;
export const isDevMode = () => isGitHubMode() || isLocalDevMode();
export const isConnectedGitHub = () => isGitHubMode();

export function setLocalDevMode(enabled) {
  state.localDev = !!enabled;
  localStorage.setItem(LOCAL_DEV_KEY, state.localDev ? '1' : '0');
}

export function saveGhConfig(next) {
  state.gh = {
    repo: (next.repo || '').trim(),
    branch: (next.branch || 'main').trim() || 'main',
    token: (next.token || '').trim(),
  };
  localStorage.setItem(CFG_KEY, JSON.stringify(state.gh));
}

export function clearGhToken() {
  state.gh.token = '';
  localStorage.setItem(CFG_KEY, JSON.stringify(state.gh));
}

// GitHub API helpers
const ghHeaders = () => ({
  Authorization: `Bearer ${state.gh.token}`,
  Accept: 'application/vnd.github+json',
});

const b64DecodeUtf8 = (b64) => decodeURIComponent(escape(atob(b64.replace(/\n/g, ''))));
const b64EncodeUtf8 = (str) => btoa(unescape(encodeURIComponent(str)));

async function ghGetJson(path) {
  const url = `https://api.github.com/repos/${state.gh.repo}/contents/${path}?ref=${encodeURIComponent(state.gh.branch)}&t=${Date.now()}`;
  const res = await fetch(url, { headers: ghHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} (${path})`);
  const json = await res.json();
  let content = json.content;
  if (!content && json.git_url) {
    const blobRes = await fetch(json.git_url, { headers: ghHeaders() });
    const blob = await blobRes.json();
    content = blob.content;
  }
  return { sha: json.sha, data: JSON.parse(b64DecodeUtf8(content)) };
}

async function ghPutJson(path, data, message) {
  const existing = await ghGetJson(path);
  const body = {
    message: message || `Update ${path}`,
    content: b64EncodeUtf8(JSON.stringify(data, null, 2)),
    branch: state.gh.branch,
  };
  if (existing?.sha) body.sha = existing.sha;
  const url = `https://api.github.com/repos/${state.gh.repo}/contents/${path}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: ghHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`GitHub ${res.status}: ${err.message || path}`);
  }
  return res.json();
}

export async function ghPutImage(path, dataUrl, message) {
  if (!isDevMode()) {
    state.imageCache[path] = dataUrl;
    return path;
  }
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  // Check existing sha
  const url = `https://api.github.com/repos/${state.gh.repo}/contents/${path}`;
  let sha;
  const check = await fetch(`${url}?ref=${encodeURIComponent(state.gh.branch)}&t=${Date.now()}`, { headers: ghHeaders() });
  if (check.ok) {
    const j = await check.json();
    sha = j.sha;
  }
  const body = {
    message: message || `Upload image ${path}`,
    content: base64,
    branch: state.gh.branch,
  };
  if (sha) body.sha = sha;
  const res = await fetch(url, {
    method: 'PUT',
    headers: ghHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Upload ảnh thất bại (${res.status}): ${err.message || ''}`);
  }
  state.imageCache[path] = dataUrl;
  return path;
}

// Normalize loaded structures
function normalizeConfig(c) {
  const merged = { ...structuredClone(DEFAULT_CONFIG), ...(c || {}) };
  merged.home = { ...DEFAULT_CONFIG.home, ...(c?.home || {}) };
  merged.subjects = Array.isArray(c?.subjects) && c.subjects.length ? c.subjects : structuredClone(DEFAULT_SUBJECTS);
  merged.difficulties = Array.isArray(c?.difficulties) && c.difficulties.length ? c.difficulties : structuredClone(DEFAULT_DIFFICULTIES);
  merged.nodes = Array.isArray(c?.nodes) ? c.nodes : [];
  merged.combos = Array.isArray(c?.combos) ? c.combos : [];
  merged.tests = Array.isArray(c?.tests) ? c.tests : [];
  merged.updates = Array.isArray(c?.updates) ? c.updates : [];
  merged.materials = Array.isArray(c?.materials) ? c.materials : [];
  merged.roadmaps = Array.isArray(c?.roadmaps) ? c.roadmaps : [];
  merged.fullTests = Array.isArray(c?.fullTests) ? c.fullTests : [];
  merged.shortTests = Array.isArray(c?.shortTests) ? c.shortTests : [];
  return merged;
}

function normalizeUserState(u) {
  return {
    attempts: u?.attempts || {},
    saved: Array.isArray(u?.saved) ? u.saved : [],
    mistakes: Array.isArray(u?.mistakes) ? u.mistakes : [],
    timerLogs: Array.isArray(u?.timerLogs) ? u.timerLogs : [],
    rushSessions: Array.isArray(u?.rushSessions) ? u.rushSessions : [],
    roadmapDone: u?.roadmapDone || {},
  };
}

export function normalizeQuestion(q) {
  const type = ['mcq', 'tf', 'short', 'group'].includes(q.type)
    ? q.type
    : ['mcq', 'tf', 'short', 'group'].includes(q.question_type)
      ? q.question_type
      : 'mcq';

  const base = {
    id: String(q.id || uid('Q')),
    subject: q.subject || '',
    // A question can belong to multiple lessons/topics (node IDs)
    nodeIds: Array.isArray(q.nodeIds)
      ? q.nodeIds
      : Array.isArray(q.topicIds)
        ? q.topicIds
        : q.nodeId
          ? [q.nodeId]
          : [],
    type,
    difficulty: q.difficulty || 'unknown',
    prompt: q.prompt ?? q.question ?? '',
    prompt_images: Array.isArray(q.prompt_images)
      ? q.prompt_images
      : q.image
        ? [{ src: q.image, width: 70, align: 'center', position: 'after' }]
        : [],
    choice: Array.isArray(q.choice)
      ? q.choice
      : Array.isArray(q.options)
        ? q.options
        : type === 'mcq'
          ? ['', '', '', '']
          : type === 'tf'
            ? [
                { key: 'a', text: '', answer: false, explanation: '' },
                { key: 'b', text: '', answer: false, explanation: '' },
                { key: 'c', text: '', answer: false, explanation: '' },
                { key: 'd', text: '', answer: false, explanation: '' },
              ]
            : [],
    answer: q.answer !== undefined ? q.answer : (type === 'mcq' ? -1 : type === 'short' ? [''] : null),
    explanation: q.explanation ?? '',
    explanation_images: Array.isArray(q.explanation_images) ? q.explanation_images : [],
    credit: q.credit ?? '',
    sub_questions: Array.isArray(q.sub_questions)
      ? q.sub_questions.map((sq) => ({
          id: sq.id || uid('SQ'),
          type: ['mcq', 'tf', 'short'].includes(sq.type) ? sq.type : 'mcq',
          prompt: sq.prompt ?? sq.question ?? '',
          prompt_images: Array.isArray(sq.prompt_images) ? sq.prompt_images : [],
          choice: Array.isArray(sq.choice)
            ? sq.choice
            : sq.type === 'tf'
              ? [
                  { key: 'a', text: '', answer: false, explanation: '' },
                  { key: 'b', text: '', answer: false, explanation: '' },
                  { key: 'c', text: '', answer: false, explanation: '' },
                  { key: 'd', text: '', answer: false, explanation: '' },
                ]
              : ['', '', '', ''],
          answer: sq.answer !== undefined ? sq.answer : (sq.type === 'mcq' ? -1 : sq.type === 'short' ? [''] : null),
          explanation: sq.explanation ?? '',
          explanation_images: Array.isArray(sq.explanation_images) ? sq.explanation_images : [],
        }))
      : [],
    updatedAt: q.updatedAt || new Date().toISOString(),
  };

  // Support TF stored as statements
  if (type === 'tf' && Array.isArray(q.statements) && !base.choice.length) {
    base.choice = q.statements;
  }
  if (type === 'short' && typeof base.answer === 'string') {
    base.answer = [base.answer];
  }
  return base;
}

// Fetch static JSON helper
async function fetchStaticJson(path) {
  const res = await fetch(`${path}?t=${Date.now()}`);
  if (!res.ok) return null;
  return res.json();
}

export async function loadAllData() {
  try {
    if (isGitHubMode()) {
      const [cfgRes, qRes, uRes] = await Promise.all([
        ghGetJson('data/config.json'),
        ghGetJson('data/questions.json'),
        ghGetJson('data/user-state.json'),
      ]);
      state.config = normalizeConfig(cfgRes?.data);
      state.questions = Array.isArray(qRes?.data) ? qRes.data.map(normalizeQuestion) : [];
      state.user = normalizeUserState(uRes?.data);
    } else if (isLocalDevMode()) {
      const localCfg = JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || 'null');
      const localQs = JSON.parse(localStorage.getItem(LOCAL_QUESTIONS_KEY) || 'null');
      const localU = JSON.parse(localStorage.getItem(LOCAL_USER_KEY) || 'null');
      const [cfg, qs, u] = await Promise.all([
        localCfg ? Promise.resolve(localCfg) : fetchStaticJson('data/config.json').catch(() => null),
        localQs ? Promise.resolve(localQs) : fetchStaticJson('data/questions.json').catch(() => null),
        localU ? Promise.resolve(localU) : fetchStaticJson('data/user-state.json').catch(() => null),
      ]);
      state.config = normalizeConfig(cfg);
      state.questions = (Array.isArray(qs) ? qs : []).map(normalizeQuestion);
      state.user = normalizeUserState(u);
    } else {
      const [cfg, qs, u] = await Promise.all([
        fetchStaticJson('data/config.json').catch(() => null),
        fetchStaticJson('data/questions.json').catch(() => null),
        fetchStaticJson('data/user-state.json').catch(() => null),
      ]);
      state.config = normalizeConfig(cfg || JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || 'null'));
      const rawQs = Array.isArray(qs) ? qs : JSON.parse(localStorage.getItem(LOCAL_QUESTIONS_KEY) || '[]');
      state.questions = rawQs.map(normalizeQuestion);
      state.user = normalizeUserState(u || JSON.parse(localStorage.getItem(LOCAL_USER_KEY) || 'null'));
    }
  } catch (err) {
    console.error('Load data error:', err);
    toast('Không tải được từ GitHub, đang dùng dữ liệu cục bộ.', 'warn');
    state.config = normalizeConfig(JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || 'null'));
    state.questions = (JSON.parse(localStorage.getItem(LOCAL_QUESTIONS_KEY) || '[]')).map(normalizeQuestion);
    state.user = normalizeUserState(JSON.parse(localStorage.getItem(LOCAL_USER_KEY) || 'null'));
  }
  state.loaded = true;
}

// Persist helpers
export async function saveConfig(commitMsg = 'Update config') {
  if (!isDevMode()) {
    toast('Hãy bật Local dev hoặc đăng nhập GitHub để lưu.', 'warn');
    return false;
  }
  localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(state.config));
  if (!isGitHubMode()) {
    toast('Đã lưu cục bộ (Local dev)', 'success');
    return true;
  }
  try {
    toast('Đang lưu cấu hình lên GitHub...');
    await ghPutJson('data/config.json', state.config, commitMsg);
    toast('Đã lưu cấu hình lên GitHub', 'success');
    return true;
  } catch (e) {
    toast('Lỗi lưu config: ' + e.message, 'error');
    return false;
  }
}

export async function saveQuestions(commitMsg = 'Update questions') {
  if (!isDevMode()) {
    toast('Hãy bật Local dev hoặc đăng nhập GitHub để lưu.', 'warn');
    return false;
  }
  try {
    localStorage.setItem(LOCAL_QUESTIONS_KEY, JSON.stringify(state.questions));
  } catch (e) {
    toast('Dung lượng localStorage đầy, hãy kết nối GitHub để lưu ảnh.', 'warn');
  }
  if (!isGitHubMode()) {
    toast('Đã lưu câu hỏi cục bộ (Local dev)', 'success');
    return true;
  }
  try {
    toast('Đang lưu ngân hàng câu hỏi lên GitHub...');
    await ghPutJson('data/questions.json', state.questions, commitMsg);
    toast('Đã lưu câu hỏi lên GitHub', 'success');
    return true;
  } catch (e) {
    toast('Lỗi lưu câu hỏi: ' + e.message, 'error');
    return false;
  }
}

export async function saveUserState(silent = true) {
  if (!isDevMode()) return false;
  localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(state.user));
  if (!isGitHubMode()) {
    if (!silent) toast('Đã lưu tiến độ cục bộ (Local dev)', 'success');
    return true;
  }
  try {
    if (!silent) toast('Đang đồng bộ tiến độ...');
    await ghPutJson('data/user-state.json', state.user, 'Update dev user progress');
    if (!silent) toast('Đã lưu tiến độ', 'success');
    return true;
  } catch (e) {
    if (!silent) toast('Lỗi lưu tiến độ: ' + e.message, 'error');
    return false;
  }
}

// Record Home updates feed entry
export async function recordUpdate(type, payload) {
  // type: 'edit' | 'add' | 'test'
  const entry = {
    id: uid('UPD'),
    type,
    ...payload,
    createdAt: new Date().toISOString(),
  };
  state.config.updates = [entry, ...(state.config.updates || [])].slice(0, 60);
  if (isDevMode()) {
    await saveConfig(`Log update: ${type}`);
  }
}

// Resolve image src (supports cached zip dataURLs, normalized slashes, data URLs, URLs, relative GitHub paths)
export function resolveImageSrc(src) {
  if (!src) return '';
  if (src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://') || src.startsWith('blob:')) {
    return src;
  }
  const normalized = src.replace(/\\/g, '/').replace(/^\.\//, '');
  if (state.imageCache[src]) return state.imageCache[src];
  if (state.imageCache[normalized]) return state.imageCache[normalized];
  const base = normalized.split('/').pop();
  if (base && state.imageCache[base]) return state.imageCache[base];
  if (base && state.imageCache[`images/${base}`]) return state.imageCache[`images/${base}`];
  return normalized;
}

// Upload dataURL image to assets/images/ folder if connected to GitHub; keep dataURL in Local dev
export async function uploadImageAsset(dataUrl, hint = 'img') {
  if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  if (!isGitHubMode()) return dataUrl;
  const ext = dataUrl.includes('image/png') ? 'png' : 'jpg';
  const path = `assets/images/${slugify(hint)}-${uid()}.` + ext;
  try {
    await ghPutImage(path, dataUrl, `Add image ${path}`);
    return path;
  } catch (e) {
    console.warn('Fallback to inline image:', e);
    return dataUrl;
  }
}

// Lookup helpers
export const getSubject = (id) => state.config.subjects.find((s) => s.id === id) || state.config.subjects[0] || DEFAULT_SUBJECTS[0];

export const getDifficulty = (id) => state.config.difficulties.find((d) => d.id === id) ||
  state.config.difficulties.find((d) => d.id === 'unknown') ||
  DEFAULT_DIFFICULTIES[4];

export const getNode = (id) => state.config.nodes.find((n) => n.id === id);

export const getChildNodes = (subjectId, parentId = '') => state.config.nodes.filter((n) => n.subjectId === subjectId && (n.parentId || '') === (parentId || ''));

// Root "Bài" (Lesson) nodes only — parent containers, questions cannot be assigned directly to these
export const getLessonNodes = (subjectId = '') =>
  state.config.nodes.filter((n) => !n.parentId && (!subjectId || n.subjectId === subjectId));

// Assignable "Chủ đề" (Topic) / sub-branch nodes only — excludes root "Bài" nodes!
export const getAssignableTopics = (subjectId = '') =>
  state.config.nodes.filter((n) => !!n.parentId && (!subjectId || n.subjectId === subjectId));

// Returns nodeId plus all descendant nodeIds
export function getNodeWithDescendants(nodeId) {
  const result = new Set([nodeId]);
  const stack = [nodeId];
  while (stack.length) {
    const cur = stack.pop();
    state.config.nodes
      .filter((n) => n.parentId === cur)
      .forEach((child) => {
        if (!result.has(child.id)) {
          result.add(child.id);
          stack.push(child.id);
        }
      });
  }
  return result;
}

export function getNodeBreadcrumb(nodeId) {
  const parts = [];
  let cur = getNode(nodeId);
  const guard = new Set();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    parts.unshift(cur.name);
    cur = cur.parentId ? getNode(cur.parentId) : null;
  }
  return parts;
}

// Attempt helpers (uses state.user when in Dev mode, sessionAttempts otherwise)
export function getAttempt(qid) {
  if (isDevMode()) return state.user.attempts[qid] || null;
  return state.sessionAttempts[qid] || state.user.attempts[qid] || null;
}

export function isSaved(qid) {
  return state.user.saved.includes(qid);
}

export function isMistake(qid) {
  return state.user.mistakes.includes(qid);
}

export function recordAttempt(qid, isCorrect, answerVal, persist = true) {
  const prev = state.sessionAttempts[qid] || state.user.attempts[qid] || { count: 0, correctCount: 0 };
  const next = {
    count: (prev.count || 0) + 1,
    correctCount: (prev.correctCount || 0) + (isCorrect ? 1 : 0),
    lastCorrect: !!isCorrect,
    lastAnswer: answerVal,
    lastAt: new Date().toISOString(),
  };
  state.sessionAttempts[qid] = next;
  if (isDevMode() && persist) {
    state.user.attempts[qid] = next;
    if (!isCorrect && !state.user.mistakes.includes(qid)) {
      state.user.mistakes.push(qid);
    }
    saveUserState(true);
  }
}

export function toggleSavedQuestion(qid) {
  if (!isDevMode()) {
    toast('Tính năng Lưu câu hỏi chỉ hoạt động ở Dev mode trong phiên bản này.', 'warn');
    return false;
  }
  const idx = state.user.saved.indexOf(qid);
  if (idx >= 0) {
    state.user.saved.splice(idx, 1);
    toast('Đã bỏ lưu câu hỏi');
  } else {
    state.user.saved.push(qid);
    toast('Đã lưu câu hỏi ', 'success');
  }
  saveUserState(true);
  return idx < 0;
}

export function removeMistake(qid) {
  if (!isDevMode()) return;
  state.user.mistakes = state.user.mistakes.filter((id) => id !== qid);
  saveUserState(true);
}

// Compute stats for a list of questions
export function computeQuestionStats(qs) {
  let attempted = 0;
  let totalCorrect = 0;
  let totalAttempts = 0;
  let solved = 0;
  qs.forEach((q) => {
    const a = getAttempt(q.id);
    if (a && a.count > 0) {
      attempted++;
      totalAttempts += a.count;
      totalCorrect += a.correctCount || 0;
      if (a.lastCorrect) solved++;
    }
  });
  return {
    total: qs.length,
    attempted,
    solved,
    progressPct: qs.length ? Math.round((attempted / qs.length) * 100) : 0,
    accuracyPct: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
  };
}

// Global continuous countdown Timer (runs while web is open)
function notifyTimer() {
  state.timer.listeners.forEach((fn) => {
    try { fn(state.timer); } catch {}
  });
}

export function subscribeTimer(fn) {
  state.timer.listeners.add(fn);
  return () => state.timer.listeners.delete(fn);
}

export function setTimerDuration(minutes, seconds = 0, label = '') {
  const total = Math.max(10, Math.floor((Number(minutes) || 0) * 60 + (Number(seconds) || 0)));
  stopTimer(false);
  state.timer.durationSec = total;
  state.timer.remainingSec = total;
  state.timer.elapsedSec = 0;
  if (label !== '') state.timer.label = label;
  notifyTimer();
}

export function startTimer() {
  if (state.timer.running) return;
  if (state.timer.remainingSec <= 0) state.timer.remainingSec = state.timer.durationSec;
  state.timer.running = true;
  state.timer.startedAt = Date.now();
  state.timer.intervalId = setInterval(() => {
    state.timer.remainingSec = Math.max(0, state.timer.remainingSec - 1);
    state.timer.elapsedSec += 1;
    notifyTimer();
    if (state.timer.remainingSec === 0) {
      stopTimer(true);
      toast(` Hết giờ học: ${state.timer.label || 'Timer'}!`, 'success');
    }
  }, 1000);
  notifyTimer();
}

export function pauseTimer() {
  if (!state.timer.running) return;
  clearInterval(state.timer.intervalId);
  state.timer.intervalId = null;
  state.timer.running = false;
  notifyTimer();
}

export function stopTimer(saveLog = false) {
  if (state.timer.intervalId) clearInterval(state.timer.intervalId);
  state.timer.intervalId = null;
  state.timer.running = false;
  if (saveLog && state.timer.elapsedSec >= 10 && isDevMode()) {
    state.user.timerLogs.unshift({
      id: uid('TM'),
      seconds: state.timer.elapsedSec,
      label: state.timer.label || 'Phiên tự học',
      date: new Date().toISOString(),
    });
    state.user.timerLogs = state.user.timerLogs.slice(0, 100);
    saveUserState(true);
    state.timer.elapsedSec = 0;
  }
  notifyTimer();
}

export function resetTimer() {
  if (state.timer.elapsedSec >= 10 && isDevMode()) {
    stopTimer(true);
  } else {
    stopTimer(false);
  }
  state.timer.remainingSec = state.timer.durationSec;
  state.timer.elapsedSec = 0;
  notifyTimer();
}
