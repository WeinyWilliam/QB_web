// ==========================================================
// Constants & Default Schemas
// ==========================================================

export const QUESTION_TYPES = {
  mcq: 'Trắc nghiệm 4 phương án',
  tf: 'Đúng / Sai',
  short: 'Điền số / Trả lời ngắn',
  group: 'Câu hỏi chùm',
};

export const QUESTION_TYPE_SHORT = {
  mcq: '4 PA',
  tf: 'Đ/S',
  short: 'Điền số',
  group: 'Chùm',
};

export const SUB_QUESTION_TYPES = {
  mcq: '4 phương án',
  tf: 'Đúng / Sai',
  short: 'Điền số',
};

export const DEFAULT_DIFFICULTIES = [
  { id: 'nb', label: 'Nhận biết', color: '#22c55e', seconds: 45 },
  { id: 'th', label: 'Thông hiểu', color: '#eab308', seconds: 75 },
  { id: 'vd', label: 'Vận dụng', color: '#ef4444', seconds: 120 },
  { id: 'vdc', label: 'Vận dụng cao', color: '#a855f7', seconds: 180 },
  { id: 'unknown', label: 'Chưa xác định', color: '#94a3b8', seconds: 90 },
];

export const DEFAULT_SUBJECTS = [
  { id: 'toan', n: 'Toán', e: '📐', c1: '#0ea5e9', c2: '#2563eb', bg: '' },
  { id: 'li', n: 'Vật lí', e: '⚡', c1: '#f59e0b', c2: '#ea580c', bg: '' },
  { id: 'hoa', n: 'Hoá học', e: '🧪', c1: '#10b981', c2: '#0d9488', bg: '' },
  { id: 'rw', n: 'Reading & Writing', e: '📖', c1: '#ec4899', c2: '#a855f7', bg: '' },
];

export const RUSH_PACES = [
  { id: 'relaxed', label: 'Relaxed', desc: '1.5× thời gian mỗi câu', mult: 1.5, icon: '🏖️' },
  { id: 'steady', label: 'Steady', desc: '1.25× thời gian mỗi câu', mult: 1.25, icon: '☕' },
  { id: 'standard', label: 'Standard', desc: 'Thời gian chuẩn theo độ khó', mult: 1.0, icon: '⚡', recommended: true },
  { id: 'blitz', label: 'Blitz', desc: '0.8× thời gian mỗi câu', mult: 0.8, icon: '🔥' },
];

export const FORMULA_SNIPPETS = [
  ['x²', '$x^{2}$'],
  ['xₙ', '$x_{n}$'],
  ['a/b', '$\\frac{a}{b}$'],
  ['√', '$\\sqrt{x}$'],
  ['∑', '$\\sum_{i=1}^{n}$'],
  ['∫', '$\\int_{a}^{b}$'],
  ['lim', '$\\lim_{x\\to 0}$'],
  ['π', '$\\pi$'],
  ['α', '$\\alpha$'],
  ['β', '$\\beta$'],
  ['Δ', '$\\Delta$'],
  ['→', '$\\rightarrow$'],
  ['≤', '$\\le$'],
  ['≥', '$\\ge$'],
  ['≠', '$\\ne$'],
  ['∞', '$\\infty$'],
  ['°', '$^\\circ$'],
  ['H₂O', '$\\ce{H2O}$'],
  ['⇌', '$\\ce{<=>}$'],
  ['$…$', '$$'],
  ['$$…$$', '$$$$'],
];

export const DEFAULT_CONFIG = {
  home: {
    title: 'QB Web',
    subtitle: 'Không gian tự học, quản lý ngân hàng câu hỏi và luyện tốc độ.',
    bannerBg: 'linear-gradient(135deg, #0f4c75 0%, #0284c7 55%, #38bdf8 100%)',
    bannerImage: '',
  },
  subjects: DEFAULT_SUBJECTS,
  // Flat list with parentId so users can create Subject -> Lesson -> Topic -> Sub-branch infinitely
  nodes: [],
  difficulties: DEFAULT_DIFFICULTIES,
  combos: [],
  // Posted exams (like MCQ.html exam badge cards on Home)
  tests: [],
  // Recent updates shown on Home
  updates: [],
  // Study Material gallery
  materials: [],
  // Roadmap boards (roadmap.sh-style)
  roadmaps: [],
  // Full-length test external link gallery
  fullTests: [],
  // Dev-created Short Tests (global timer, no per-question timer)
  shortTests: [],
};

export const DEFAULT_USER_STATE = {
  attempts: {},      // questionId -> { count, correctCount, lastCorrect, lastAt, lastAnswer }
  saved: [],         // array of questionId
  mistakes: [],      // array of questionId
  timerLogs: [],     // { id, seconds, label, date }
  rushSessions: [],  // { id, subjectId, createdAt, mode, pace, totalTime, items: [{ qid, status, seconds }] }
  roadmapDone: {},   // nodeId -> true
};
