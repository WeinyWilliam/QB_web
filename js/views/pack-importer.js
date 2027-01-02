// ==========================================================
// Question Pack Importer & Editor
// Supports .zip (json + images folder) and .json only
// Includes ALL MCQ.html features: raw paste parser, batch type
// change, navigator dots, quick answer grid, formula toolbar,
// image paste & FREE image placement/resizing!
// ==========================================================

import {
  state,
  isDevMode,
  getSubject,
  saveQuestions,
  saveConfig,
  recordUpdate,
  uploadImageAsset,
  resolveImageSrc,
  normalizeQuestion,
  getNodeBreadcrumb,
  getAssignableTopics,
} from '../store.js';
import { FORMULA_SNIPPETS, QUESTION_TYPES, SUB_QUESTION_TYPES } from '../constants.js';
import {
  $,
  esc,
  uid,
  toast,
  readImageFile,
  renderMath,
  renderRichContent,
  normalizeImageItem,
} from '../utils.js';

let draft = [];
let targetSubject = '';
let targetNodeId = '';
let lastFocusedInput = null;
let dragIdx = null;

const blankSubQ = (type = 'mcq') => ({
  id: uid('SQ'),
  type,
  prompt: '',
  prompt_images: [],
  choice: type === 'tf'
    ? 'abcd'.split('').map((k) => ({ key: k, text: '', answer: false, explanation: '' }))
    : type === 'mcq' ? ['', '', '', ''] : [],
  answer: type === 'mcq' ? -1 : type === 'short' ? [''] : null,
  explanation: '',
  explanation_images: [],
});

const blankQ = (type = 'mcq') => ({
  id: uid('Q'),
  subject: targetSubject,
  nodeIds: [],
  type,
  difficulty: 'unknown',
  prompt: '',
  prompt_images: [],
  choice: type === 'tf'
    ? 'abcd'.split('').map((k) => ({ key: k, text: '', answer: false, explanation: '' }))
    : type === 'mcq' ? ['', '', '', ''] : [],
  answer: type === 'mcq' ? -1 : type === 'short' ? [''] : null,
  explanation: '',
  explanation_images: [],
  credit: '',
  sub_questions: type === 'group' ? [blankSubQ('mcq')] : [],
});

function parseRawBlock(text) {
  const base = blankQ('short');
  base.prompt = text;
  if (/(?:^|\s)A\.\s+[\s\S]*?\sB\.\s+[\s\S]*?\sC\.\s+[\s\S]*?\sD\.\s+/.test(text)) {
    const idx = text.search(/(?:^|\s)A\.\s+/);
    const opts = ['', '', '', ''];
    text.slice(idx).trim().split(/(?=(?:^|\s)[A-D]\.\s+)/).forEach((part) => {
      part = part.trim();
      const k = 'ABCD'.indexOf(part[0]);
      if (k >= 0 && part[1] === '.') opts[k] = part.slice(2).trim();
    });
    return { ...blankQ('mcq'), prompt: text.slice(0, idx).trim(), choice: opts, answer: -1 };
  }
  if (/(?:^|\s)a\)\s+[\s\S]*?\sb\)\s+[\s\S]*?\sc\)\s+[\s\S]*?\sd\)\s+/.test(text)) {
    const idx = text.search(/(?:^|\s)a\)\s+/);
    const t = ['', '', '', ''];
    text.slice(idx).trim().split(/(?=(?:^|\s)[a-d]\)\s+)/).forEach((part) => {
      part = part.trim();
      const k = 'abcd'.indexOf(part[0]);
      if (k >= 0 && part[1] === ')') t[k] = part.slice(2).trim();
    });
    return {
      ...blankQ('tf'),
      prompt: text.slice(0, idx).trim(),
      choice: 'abcd'.split('').map((k, j) => ({ key: k, text: t[j], answer: false, explanation: '' })),
    };
  }
  return base;
}

function isQuestionComplete(q) {
  if (q.type === 'mcq') return q.answer >= 0;
  if (q.type === 'short') return !!(Array.isArray(q.answer) ? q.answer[0] : q.answer);
  if (q.type === 'tf') return (q.choice || []).some((s) => s.text);
  if (q.type === 'group') return (q.sub_questions || []).length > 0 && (q.sub_questions || []).every(isQuestionComplete);
  return false;
}

function renderImageControls(images, i, field) {
  const list = (images || []).map(normalizeImageItem);
  return `
    <div class="space-y-2 mt-2">
      <div class="flex flex-wrap items-center gap-2">
        <label class="btn btn-outline btn-sm cursor-pointer"> Thêm ảnh (${field === 'prompt_images' ? 'Câu hỏi' : 'Lời giải'})
          <input type="file" accept="image/*" class="hidden" data-up-img="${i}" data-field="${field}" />
        </label>
        <span class="text-[11px] text-slate-400">Hoặc dán ảnh (Ctrl+V) trực tiếp vào ô văn bản</span>
      </div> ${list.map((im, j) => `
        <div class="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <img src="${esc(resolveImageSrc(im.src))}" class="h-12 w-12 object-cover rounded border border-slate-200" />
          <select class="inp !w-28 !py-1 !text-xs" data-img-prop="position" data-qi="${i}" data-ii="${j}" data-field="${field}">
            <option value="before" ${im.position === 'before' ? 'selected' : ''}>Trên chữ</option>
            <option value="after" ${im.position !== 'before' ? 'selected' : ''}>Dưới chữ</option>
          </select>
          <select class="inp !w-28 !py-1 !text-xs" data-img-prop="align" data-qi="${i}" data-ii="${j}" data-field="${field}">
            <option value="left" ${im.align === 'left' ? 'selected' : ''}>Căn trái</option>
            <option value="center" ${im.align === 'center' ? 'selected' : ''}>Căn giữa</option>
            <option value="right" ${im.align === 'right' ? 'selected' : ''}>Căn phải</option>
            <option value="float-left" ${im.align === 'float-left' ? 'selected' : ''}>Nổi trái</option>
            <option value="float-right" ${im.align === 'float-right' ? 'selected' : ''}>Nổi phải</option>
          </select>
          <label class="flex items-center gap-1 text-slate-600"> Rộng:
            <input type="range" min="20" max="100" value="${im.width || 70}" data-img-prop="width" data-qi="${i}" data-ii="${j}" data-field="${field}" class="w-20" />
            <span>${im.width || 70}%</span>
          </label>
          <button class="btn btn-soft-danger btn-sm !py-1 !px-2 ml-auto" data-img-del="${i}" data-ii="${j}" data-field="${field}">✕</button>
        </div> `).join('')}
    </div> `;
}

export function renderPackImporter(container, subjectId, rerender) {
  targetSubject = subjectId || state.config.subjects[0]?.id || '';
  const s = getSubject(targetSubject);
  const subjNodes = getAssignableTopics(targetSubject);

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <a href="#/qb/${esc(targetSubject)}" class="text-sm font-medium text-slate-500 hover:text-slate-900 no-underline">‹ Quay lại ${esc(s.n)}</a>
          <h1 class="text-2xl font-extrabold text-slate-900 mt-1"> Nhập & Chỉnh sửa gói câu hỏi</h1>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">${draft.length} câu trong gói</span>
        </div>
      </div> ${!isDevMode() ? `<div class="bg-amber-50 border border-amber-300 text-amber-900 text-sm rounded-xl p-3">Bạn chưa đăng nhập <b>Dev mode</b> nên chỉ có thể soạn/thử nhập gói cục bộ. Bấm <b>Dev mode</b> góc trái dưới để lưu lên GitHub.</div>` : ''}

      <!-- Pack target topic + file upload -->
      <div class="card p-4 grid md:grid-cols-12 gap-3 items-end">
        <div class="md:col-span-4">
          <label class="text-xs font-semibold text-slate-600">Môn học</label>
          <select id="pi-subj" class="inp mt-1"> ${state.config.subjects.map((sb) => `<option value="${esc(sb.id)}" ${sb.id === targetSubject ? 'selected' : ''}>${esc(sb.e)} ${esc(sb.n)}</option>`).join('')}
          </select>
        </div>
        <div class="md:col-span-4">
          <label class="text-xs font-semibold text-slate-600">Chủ đề cho gói này (bỏ trống → Chưa xác định)</label>
          <select id="pi-node" class="inp mt-1">
            <option value="">— Chưa xác định —</option> ${subjNodes.map((n) => `<option value="${esc(n.id)}" ${n.id === targetNodeId ? 'selected' : ''}>${esc(getNodeBreadcrumb(n.id).join(' › '))}</option>`).join('')}
          </select>
        </div>
        <div class="md:col-span-4 flex flex-wrap gap-2">
          <label class="btn btn-primary btn-sm cursor-pointer flex-1"> Nhập .zip / .json
            <input id="pi-file" type="file" accept=".zip,.json" class="hidden" />
          </label>
        </div>
      </div>

      <!-- Raw text parser (from MCQ.html) -->
      <div class="card p-4 space-y-2">
        <div>
          <h2 class="font-bold text-slate-900"> Dán nội dung thô để tự động chia câu</h2>
          <p class="text-xs text-slate-500">Nhận diện tự động: 4 phương án (A. B. C. D.), Đúng/Sai (a) b) c) d)), còn lại là Điền số.</p>
        </div>
        <textarea id="pi-raw" rows="4" class="inp" placeholder="Câu 1: ... A. ... B. ... C. ... D. ...&#10;Câu 2: ... a) ... b) ... c) ... d) ..."></textarea>
        <div class="flex flex-wrap gap-2">
          <button id="pi-parse-replace" class="btn btn-primary btn-sm"> Phân tích (thay thế)</button>
          <button id="pi-parse-append" class="btn btn-outline btn-sm"> Nối thêm</button>
        </div>
      </div>

      <!-- Batch type change (from MCQ.html) -->
      <div class="card p-4">
        <h2 class="font-bold text-slate-900 mb-2"> Đổi dạng hàng loạt (câu N → M)</h2>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
          <div><label class="text-xs text-slate-500">Từ câu</label><input id="pi-bf" type="number" min="1" value="1" class="inp mt-1" /></div>
          <div><label class="text-xs text-slate-500">Đến câu</label><input id="pi-bt" type="number" min="1" value="${Math.max(1, draft.length)}" class="inp mt-1" /></div>
          <div><label class="text-xs text-slate-500">Dạng mới</label><select id="pi-bty" class="inp mt-1">${Object.entries(QUESTION_TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
          <button id="pi-batch" class="btn btn-dark">Áp dụng</button>
        </div>
      </div>

      <!-- Navigator dots (from MCQ.html) -->
      <div class="card p-4">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 class="font-bold text-slate-900"> Bảng định vị câu hỏi</h2>
          <span class="text-xs text-slate-500"><b class="text-emerald-600">●</b> đủ đáp án &nbsp; <b class="text-amber-500">●</b> còn thiếu • bấm số để nhảy tới</span>
        </div>
        <div id="pi-qnav" class="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto"> ${draft.map((q, i) => `
            <button data-jump="${i}" class="w-9 h-8 rounded-md text-xs font-bold border cursor-pointer ${isQuestionComplete(q) ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-amber-100 border-amber-300 text-amber-800'}"> ${i + 1}
            </button> `).join('') || `<span class="text-xs text-slate-400">Chưa có câu hỏi nào.</span>`}
        </div>
      </div>

      <!-- Quick Answer Table (from MCQ.html) -->
      <details open class="card p-4">
        <summary class="font-bold text-slate-900 cursor-pointer"> Bảng nhập đáp án nhanh</summary>
        <p class="text-xs text-slate-500 my-2"> Phím <b>Enter /  / →</b> sang ô kế, <b> / ←</b> về ô trước (gõ A-D hoặc 4 ký tự Đ/S sẽ tự nhảy ô).
        </p>
        <div id="pi-qa" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2"> ${draft.map((q, i) => {
            if (q.type === 'group') {
              return `<div class="text-xs text-slate-400 flex items-center gap-1 font-bold">${i + 1}. Chùm</div>`;
            }
            const val = q.type === 'mcq'
              ? (q.answer >= 0 ? 'ABCD'[q.answer] : '')
              : q.type === 'tf'
                ? (q.choice || []).map((st) => (st.answer ? 'Đ' : 'S')).join('')
                : (Array.isArray(q.answer) ? q.answer[0] : (q.answer || ''));
            return `<label class="flex items-center gap-1.5 text-xs font-bold text-slate-500">${i + 1}<input data-qa="${i}" class="inp !py-1 font-semibold uppercase" value="${esc(val)}" /></label>`;
          }).join('')}
        </div>
      </details>

      <!-- Sticky Formula Toolbar -->
      <div class="sticky top-2 z-20 bg-white/95 backdrop-blur border border-slate-200 rounded-xl p-2 flex flex-wrap items-center gap-1 shadow-sm">
        <span class="text-xs font-bold text-slate-500 mr-1">∑ Công thức:</span> ${FORMULA_SNIPPETS.map((sn, k) => `<button type="button" data-snip="${k}" class="px-2 py-1 text-xs rounded-md bg-slate-100 hover:bg-sky-100 cursor-pointer">${esc(sn[0])}</button>`).join('')}
      </div>

      <!-- Cards -->
      <div id="pi-cards" class="space-y-4"> ${draft.map((q, i) => renderEditorCard(q, i)).join('') || `<div class="card p-10 text-center text-slate-400">Chưa có câu hỏi trong gói. Hãy nhập file .zip/.json, dán nội dung thô hoặc bấm “＋ Thêm câu” bên dưới.</div>`}
      </div>

      <!-- Add Buttons -->
      <div class="flex flex-wrap gap-2"> ${Object.entries(QUESTION_TYPES).map(([k, v]) => `<button class="btn btn-outline btn-sm" data-add-q="${k}">＋ Thêm ${esc(v)}</button>`).join('')}
      </div>

      <!-- Sticky Save Bar -->
      <div class="sticky bottom-0 bg-white/95 backdrop-blur border-t border-slate-200 -mx-4 md:-mx-8 px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-2 z-20">
        <button id="pi-clear" class="btn btn-soft-danger btn-sm"> Xóa nháp</button>
        <div class="flex gap-2">
          <button id="pi-save-all" class="btn btn-primary"> Lưu gói câu hỏi vào Question Bank (${draft.length})</button>
        </div>
      </div>
    </div> `;

  renderMath(container);

  // Track last focused text field for formula insertion
  container.querySelectorAll('[data-m]').forEach((el) => {
    el.addEventListener('focus', () => { lastFocusedInput = el; });
  });

  // Subject & node change
  $('#pi-subj').onchange = (e) => {
    targetSubject = e.target.value;
    targetNodeId = '';
    location.hash = `#/qb/${targetSubject}/import`;
  };
  $('#pi-node').onchange = (e) => { targetNodeId = e.target.value; };

  // Zip / JSON file import
  $('#pi-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let jsonData = null;
      // Zip / JSON file import
      if (file.name.toLowerCase().endsWith('.zip')) {
        if (!window.JSZip) {
          toast('Chưa tải xong thư viện JSZip, thử lại sau 1 giây.', 'warn');
          return;
        }
        const zip = await window.JSZip.loadAsync(file);
        const jsonEntry = Object.values(zip.files).find((f) => !f.dir && f.name.toLowerCase().endsWith('.json'));
        if (!jsonEntry) throw new Error('Không tìm thấy file .json trong gói zip!');
        jsonData = JSON.parse(await jsonEntry.async('string'));

        // Cache all image files inside zip (normalize both \ and / paths!)
        const imgEntries = Object.values(zip.files).filter((f) => !f.dir && /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name));
        for (const img of imgEntries) {
          const ext = img.name.split('.').pop().toLowerCase();
          const mime = ext === 'png' ? 'image/png' : ext === 'svg' ? 'image/svg+xml' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
          const b64 = await img.async('base64');
          const dataUrl = `data:${mime};base64,${b64}`;
          const normName = img.name.replace(/\\/g, '/').replace(/^\.\//, '');
          state.imageCache[img.name] = dataUrl;
          state.imageCache[normName] = dataUrl;
          const base = normName.split('/').pop();
          state.imageCache[base] = dataUrl;
          state.imageCache[`images/${base}`] = dataUrl;
        }
        toast(`Đã nạp gói zip (${imgEntries.length} ảnh)`, 'success');
      } else {
        jsonData = JSON.parse(await file.text());
      }

      const rawList = Array.isArray(jsonData) ? jsonData : (jsonData.questions || []);
      const inlineImg = (im) => {
        const obj = normalizeImageItem(im);
        obj.src = resolveImageSrc(obj.src);
        return obj;
      };
      draft = rawList.map((raw) => {
        const q = normalizeQuestion(raw);
        if (!q.subject) q.subject = targetSubject;
        // Immediately resolve zip images to data URLs so they survive reload & quiz view!
        q.prompt_images = (q.prompt_images || []).map(inlineImg);
        q.explanation_images = (q.explanation_images || []).map(inlineImg);
        q.sub_questions = (q.sub_questions || []).map((sq) => ({
          ...sq,
          prompt_images: (sq.prompt_images || []).map(inlineImg),
          explanation_images: (sq.explanation_images || []).map(inlineImg),
        }));
        return q;
      });
      toast(`Đã mở ${draft.length} câu hỏi từ file ✓`, 'success');
      rerender();
    } catch (err) {
      toast('Lỗi nhập file: ' + err.message, 'error');
    }
    e.target.value = '';
  };

  // Raw parser
  const runParse = (append) => {
    const raw = $('#pi-raw').value.trim();
    if (!raw) return toast('Hãy dán nội dung câu hỏi trước!', 'warn');
    let blocks = raw.split(/\n(?=(?:Câu|Bài)\s*\d+\s*[:.)]|\d+\s*[:.)])/i);
    if (blocks.length === 1) blocks = raw.split(/(?=(?:Câu|Bài)\s*\d+\s*[:.)])/i);
    const parsed = blocks
      .map((b) => b.trim().replace(/^(?:(?:Câu|Bài)\s*\d+\s*[:.)]\s*|\d+\s*[:.)]\s*)/i, '').trim())
      .filter(Boolean)
      .map(parseRawBlock);
    if (!parsed.length) return toast('Không nhận diện được câu hỏi nào!', 'warn');
    draft = append ? draft.concat(parsed) : parsed;
    toast(`Đã phân tích ${parsed.length} câu hỏi ✓`, 'success');
    rerender();
  };
  $('#pi-parse-replace').onclick = () => runParse(false);
  $('#pi-parse-append').onclick = () => runParse(true);

  // Batch change type
  $('#pi-batch').onclick = () => {
    const from = Math.max(1, Number($('#pi-bf').value || 1));
    const to = Math.min(draft.length, Number($('#pi-bt').value || draft.length));
    const nextType = $('#pi-bty').value;
    if (from > to) return toast('Khoảng câu không hợp lệ!', 'warn');
    for (let i = from - 1; i < to; i++) {
      if (draft[i].type !== nextType) {
        const keep = { id: draft[i].id, prompt: draft[i].prompt, prompt_images: draft[i].prompt_images, explanation: draft[i].explanation, explanation_images: draft[i].explanation_images, credit: draft[i].credit, difficulty: draft[i].difficulty };
        draft[i] = { ...blankQ(nextType), ...keep };
      }
    }
    toast(`Đã đổi câu ${from} → ${to} sang ${QUESTION_TYPES[nextType]}`, 'success');
    rerender();
  };

  // Navigator jump
  container.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.onclick = () => {
      const card = $(`#pic-${btn.dataset.jump}`, container);
      if (!card) return;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('ring-2', 'ring-sky-500');
      setTimeout(() => card.classList.remove('ring-2', 'ring-sky-500'), 1100);
    };
  });

  // Quick Answer table keyboard shortcuts (from MCQ.html)
  const applyQA = (i, val) => {
    const q = draft[i];
    if (!q) return;
    const v = val.trim().toUpperCase();
    if (q.type === 'mcq') {
      const k = 'ABCD'.indexOf(v);
      if (k >= 0) q.answer = k;
    } else if (q.type === 'tf') {
      const chars = v.replace(/[^ĐDS]/g, '');
      (q.choice || []).forEach((st, idx) => {
        if (chars[idx]) st.answer = chars[idx] !== 'S';
      });
    } else if (q.type === 'short') {
      q.answer = [val.trim()];
    }
  };
  const focusQA = (j) => {
    const el = container.querySelector(`[data-qa="${j}"]`);
    if (el) { el.focus(); el.select(); return true; }
    return false;
  };
  container.querySelectorAll('[data-qa]').forEach((inp) => {
    const i = Number(inp.dataset.qa);
    inp.addEventListener('change', () => { applyQA(i, inp.value); rerender(); });
    inp.addEventListener('input', () => {
      const q = draft[i];
      const v = inp.value.trim();
      if ((q.type === 'mcq' && /^[a-d]$/i.test(v)) || (q.type === 'tf' && v.replace(/[^ĐđDdSs]/g, '').length >= 4)) {
        applyQA(i, v);
        focusQA(i + 1);
      }
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        if (focusQA(i + 1)) e.preventDefault();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        if (focusQA(i - 1)) e.preventDefault();
      }
    });
  });

  // Formula toolbar insertion
  container.querySelectorAll('[data-snip]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      const snippet = FORMULA_SNIPPETS[Number(btn.dataset.snip)][1];
      if (!lastFocusedInput || !document.body.contains(lastFocusedInput)) {
        toast('Hãy bấm vào ô văn bản cần chèn công thức trước!', 'warn');
        return;
      }
      const start = lastFocusedInput.selectionStart ?? lastFocusedInput.value.length;
      const end = lastFocusedInput.selectionEnd ?? start;
      lastFocusedInput.value = lastFocusedInput.value.slice(0, start) + snippet + lastFocusedInput.value.slice(end);
      lastFocusedInput.focus();
      const b = snippet.indexOf('{');
      const pos = start + (b >= 0 ? b + 1 : snippet.length - 1);
      lastFocusedInput.setSelectionRange(pos, pos);
      lastFocusedInput.dispatchEvent(new Event('input'));
    });
  });

  // Card inputs
  container.querySelectorAll('[data-q-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const i = Number(el.dataset.qi);
      const field = el.dataset.qField;
      draft[i][field] = el.value;
    });
  });
  container.querySelectorAll('[data-q-type]').forEach((sel) => {
    sel.onchange = () => {
      const i = Number(sel.dataset.qType);
      const keep = { id: draft[i].id, prompt: draft[i].prompt, prompt_images: draft[i].prompt_images, explanation: draft[i].explanation, explanation_images: draft[i].explanation_images, credit: draft[i].credit, difficulty: draft[i].difficulty };
      draft[i] = { ...blankQ(sel.value), ...keep };
      rerender();
    };
  });
  container.querySelectorAll('[data-q-diff]').forEach((sel) => {
    sel.onchange = () => { draft[Number(sel.dataset.qDiff)].difficulty = sel.value; };
  });
  container.querySelectorAll('[data-mcq-opt]').forEach((inp) => {
    inp.oninput = () => { draft[Number(inp.dataset.qi)].choice[Number(inp.dataset.mcqOpt)] = inp.value; };
  });
  container.querySelectorAll('[data-mcq-ans]').forEach((r) => {
    r.onchange = () => { draft[Number(r.dataset.qi)].answer = Number(r.dataset.mcqAns); rerender(); };
  });
  container.querySelectorAll('[data-tf-txt]').forEach((inp) => {
    inp.oninput = () => { draft[Number(inp.dataset.qi)].choice[Number(inp.dataset.tfTxt)].text = inp.value; };
  });
  container.querySelectorAll('[data-tf-ans]').forEach((sel) => {
    sel.onchange = () => { draft[Number(sel.dataset.qi)].choice[Number(sel.dataset.tfAns)].answer = sel.value === '1'; };
  });
  container.querySelectorAll('[data-short-ans]').forEach((inp) => {
    inp.oninput = () => { draft[Number(inp.dataset.shortAns)].answer = [inp.value]; };
  });

  // Group sub-questions
  container.querySelectorAll('[data-add-sub]').forEach((btn) => {
    btn.onclick = () => {
      const i = Number(btn.dataset.addSub);
      draft[i].sub_questions = draft[i].sub_questions || [];
      draft[i].sub_questions.push(blankSubQ('mcq'));
      rerender();
    };
  });
  container.querySelectorAll('[data-del-sub]').forEach((btn) => {
    btn.onclick = () => {
      draft[Number(btn.dataset.qi)].sub_questions.splice(Number(btn.dataset.delSub), 1);
      rerender();
    };
  });
  container.querySelectorAll('[data-sub-type]').forEach((sel) => {
    sel.onchange = () => {
      const i = Number(sel.dataset.qi);
      const si = Number(sel.dataset.subType);
      const keepPrompt = draft[i].sub_questions[si].prompt;
      draft[i].sub_questions[si] = { ...blankSubQ(sel.value), prompt: keepPrompt };
      rerender();
    };
  });
  container.querySelectorAll('[data-sub-prompt]').forEach((el) => {
    el.oninput = () => { draft[Number(el.dataset.qi)].sub_questions[Number(el.dataset.subPrompt)].prompt = el.value; };
  });
  container.querySelectorAll('[data-sub-mcq-opt]').forEach((el) => {
    el.oninput = () => { draft[Number(el.dataset.qi)].sub_questions[Number(el.dataset.si)].choice[Number(el.dataset.subMcqOpt)] = el.value; };
  });
  container.querySelectorAll('[data-sub-mcq-ans]').forEach((el) => {
    el.onchange = () => { draft[Number(el.dataset.qi)].sub_questions[Number(el.dataset.si)].answer = Number(el.dataset.subMcqAns); };
  });
  container.querySelectorAll('[data-sub-short]').forEach((el) => {
    el.oninput = () => { draft[Number(el.dataset.qi)].sub_questions[Number(el.dataset.subShort)].answer = [el.value]; };
  });

  // Image upload & clipboard paste
  container.querySelectorAll('[data-up-img]').forEach((inp) => {
    inp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const dataUrl = await readImageFile(f);
      const i = Number(inp.dataset.upImg);
      const field = inp.dataset.field;
      draft[i][field] = draft[i][field] || [];
      draft[i][field].push({ id: uid('img'), src: dataUrl, width: 70, align: 'center', position: 'after' });
      toast('Đã thêm ảnh ✓', 'success');
      rerender();
    };
  });
  container.querySelectorAll('[data-paste-qi]').forEach((ta) => {
    ta.addEventListener('paste', async (e) => {
      const imgItem = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const dataUrl = await readImageFile(imgItem.getAsFile());
      const i = Number(ta.dataset.pasteQi);
      const field = ta.dataset.pasteField;
      draft[i][field] = draft[i][field] || [];
      draft[i][field].push({ id: uid('img'), src: dataUrl, width: 70, align: 'center', position: 'after' });
      toast('Đã dán ảnh từ clipboard ✓', 'success');
      rerender();
    });
  });

  // Image position/alignment/width controls
  container.querySelectorAll('[data-img-prop]').forEach((el) => {
    const evt = el.type === 'range' ? 'input' : 'change';
    el.addEventListener(evt, () => {
      const i = Number(el.dataset.qi);
      const j = Number(el.dataset.ii);
      const field = el.dataset.field;
      const prop = el.dataset.imgProp;
      const im = normalizeImageItem(draft[i][field][j]);
      im[prop] = prop === 'width' ? Number(el.value) : el.value;
      draft[i][field][j] = im;
      if (prop !== 'width') rerender();
      else {
        const span = el.nextElementSibling;
        if (span) span.textContent = el.value + '%';
      }
    });
  });
  container.querySelectorAll('[data-img-del]').forEach((btn) => {
    btn.onclick = () => {
      draft[Number(btn.dataset.imgDel)][btn.dataset.field].splice(Number(btn.dataset.ii), 1);
      rerender();
    };
  });

  // Card move / delete / drag
  container.querySelectorAll('[data-mv]').forEach((btn) => {
    btn.onclick = () => {
      const i = Number(btn.dataset.qi);
      const j = i + Number(btn.dataset.mv);
      if (j < 0 || j >= draft.length) return;
      [draft[i], draft[j]] = [draft[j], draft[i]];
      rerender();
    };
  });
  container.querySelectorAll('[data-del-q]').forEach((btn) => {
    btn.onclick = () => { draft.splice(Number(btn.dataset.delQ), 1); rerender(); };
  });
  container.querySelectorAll('[data-add-q]').forEach((btn) => {
    btn.onclick = () => { draft.push(blankQ(btn.dataset.addQ)); rerender(); };
  });
  $('#pi-clear').onclick = () => { draft = []; rerender(); };

  // Save entire pack into Question Bank (uploads images to assets/images/)
  $('#pi-save-all').onclick = async () => {
    if (!draft.length) return toast('Chưa có câu hỏi nào để lưu!', 'warn');
    if (!isDevMode()) return toast('Hãy đăng nhập Dev mode để lưu lên GitHub!', 'warn');
    toast(`Đang xử lý & lưu ${draft.length} câu hỏi...`);

    const commitImgList = async (arr, hint) => {
      const out = [];
      for (const rawItem of (arr || [])) {
        const im = normalizeImageItem(rawItem);
        const resolved = resolveImageSrc(im.src);
        if (resolved.startsWith('data:')) {
          im.src = await uploadImageAsset(resolved, hint);
        }
        out.push(im);
      }
      return out;
    };

    for (const q of draft) {
      q.subject = targetSubject;
      if (targetNodeId) {
        q.nodeIds = [...new Set([...(q.nodeIds || []), targetNodeId])];
      }
      q.prompt_images = await commitImgList(q.prompt_images, q.id + '-p');
      q.explanation_images = await commitImgList(q.explanation_images, q.id + '-e');
      for (const sq of (q.sub_questions || [])) {
        sq.prompt_images = await commitImgList(sq.prompt_images, sq.id + '-p');
        sq.explanation_images = await commitImgList(sq.explanation_images, sq.id + '-e');
      }
      const existingIdx = state.questions.findIndex((x) => x.id === q.id);
      if (existingIdx >= 0) state.questions[existingIdx] = q;
      else state.questions.push(q);
    }

    const ok = await saveQuestions(`Import pack of ${draft.length} questions to ${s.n}`);
    if (ok) {
      const parentName = targetNodeId
        ? (state.config.nodes.find((n) => n.id === targetNodeId)?.name || 'Chưa xác định')
        : 'Chưa xác định';
      await recordUpdate('add', {
        subjectId: targetSubject,
        nodeId: targetNodeId,
        parentName,
        count: draft.length,
        questionId: draft[0]?.id,
      });
      draft = [];
      location.hash = `#/qb/${targetSubject}`;
    }
  };
}

function renderEditorCard(q, i) {
  let bodyHtml = '';
  if (q.type === 'mcq') {
    bodyHtml = `
      <div class="grid grid-cols-1 gap-2.5 mt-3"> ${[0, 1, 2, 3].map((k) => `
          <label class="flex items-center gap-3 p-3 rounded-xl border border-slate-200 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50">
            <input type="radio" class="w-4 h-4 shrink-0" name="r-${esc(q.id)}" data-mcq-ans="${k}" data-qi="${i}" ${q.answer === k ? 'checked' : ''} />
            <b class="text-sm w-5 shrink-0">${'ABCD'[k]}.</b>
            <input data-m data-mcq-opt="${k}" data-qi="${i}" class="flex-1 min-w-0 bg-transparent text-sm py-0.5 focus:outline-none" value="${esc(q.choice?.[k] || '')}" placeholder="Phương án ${'ABCD'[k]}" />
          </label> `).join('')}
      </div> `;
  } else if (q.type === 'tf') {
    bodyHtml = `
      <div class="space-y-2 mt-3"> ${(q.choice || []).map((st, k) => `
          <div class="flex items-center gap-2 p-2 border border-slate-200 rounded-xl">
            <b class="w-5">${esc(st.key || 'abcd'[k])})</b>
            <input data-m data-tf-txt="${k}" data-qi="${i}" class="inp !py-1 flex-1" value="${esc(st.text || '')}" placeholder="Nội dung ý ${'abcd'[k]}" />
            <select data-tf-ans="${k}" data-qi="${i}" class="inp !w-24 !py-1">
              <option value="1" ${st.answer ? 'selected' : ''}>Đúng</option>
              <option value="0" ${!st.answer ? 'selected' : ''}>Sai</option>
            </select>
          </div> `).join('')}
      </div> `;
  } else if (q.type === 'short') {
    bodyHtml = `
      <div class="mt-3">
        <label class="text-xs font-semibold text-slate-600">Đáp số đúng</label>
        <input data-short-ans="${i}" class="inp !w-64 mt-1 font-bold text-sky-700" value="${esc(Array.isArray(q.answer) ? q.answer[0] : (q.answer || ''))}" placeholder="VD: 12,5" />
      </div> `;
  } else {
    bodyHtml = `
      <div class="mt-3 space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-700 uppercase">Các câu hỏi con (${(q.sub_questions || []).length})</span>
          <button class="btn btn-outline btn-sm" data-add-sub="${i}">＋ Thêm ý con</button>
        </div> ${(q.sub_questions || []).map((sq, si) => `
          <div class="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <select class="inp !w-40 !py-1 !text-xs" data-sub-type="${si}" data-qi="${i}"> ${Object.entries(SUB_QUESTION_TYPES).map(([k, v]) => `<option value="${k}" ${sq.type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
              </select>
              <button class="btn btn-soft-danger btn-sm !py-1 !px-2" data-del-sub="${si}" data-qi="${i}">Xóa</button>
            </div>
            <textarea data-m rows="2" class="inp !text-xs" data-sub-prompt="${si}" data-qi="${i}" placeholder="Nội dung ý con...">${esc(sq.prompt || '')}</textarea> ${sq.type === 'mcq' ? `
              <div class="grid sm:grid-cols-2 gap-1.5"> ${[0, 1, 2, 3].map((k) => `
                  <label class="flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 text-xs">
                    <input type="radio" name="sr-${esc(sq.id)}" data-sub-mcq-ans="${k}" data-si="${si}" data-qi="${i}" ${sq.answer === k ? 'checked' : ''} />
                    <b>${'ABCD'[k]}.</b>
                    <input class="flex-1 min-w-0 bg-transparent focus:outline-none" data-sub-mcq-opt="${k}" data-si="${si}" data-qi="${i}" value="${esc(sq.choice?.[k] || '')}" />
                  </label> `).join('')}
              </div> ` : sq.type === 'short' ? `
              <input class="inp !w-48 !py-1 text-xs font-bold" data-sub-short="${si}" data-qi="${i}" value="${esc(Array.isArray(sq.answer) ? sq.answer[0] : (sq.answer || ''))}" placeholder="Đáp số..." /> ` : `<div class="text-xs text-slate-400">Ý con Đúng/Sai</div>`}
          </div> `).join('')}
      </div> `;
  }

  return `
    <div id="pic-${i}" class="card p-4 space-y-2">
      <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100">
        <span class="bg-sky-100 text-sky-800 text-xs font-bold px-2.5 py-1 rounded-lg">Câu ${i + 1}</span>
        <span class="font-mono text-[11px] text-slate-400">${esc(q.id)}</span>
        <select class="inp !w-48 !py-1 !text-xs" data-q-type="${i}"> ${Object.entries(QUESTION_TYPES).map(([k, v]) => `<option value="${k}" ${q.type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
        </select>
        <select class="inp !w-36 !py-1 !text-xs" data-q-diff="${i}"> ${state.config.difficulties.map((d) => `<option value="${esc(d.id)}" ${q.difficulty === d.id ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
        </select>
        <div class="ml-auto flex gap-1">
          <button class="btn btn-outline btn-sm !px-2" data-mv="-1" data-qi="${i}">Lên</button>
          <button class="btn btn-outline btn-sm !px-2" data-mv="1" data-qi="${i}">Xuống</button>
          <button class="btn btn-soft-danger btn-sm !px-2" data-del-q="${i}">Xóa</button>
        </div>
      </div>

      <textarea data-m data-q-field="prompt" data-qi="${i}" data-paste-qi="${i}" data-paste-field="prompt_images" rows="3" class="inp" placeholder="Nội dung câu hỏi (có thể gõ LaTeX $x^2$, dán ảnh Ctrl+V)...">${esc(q.prompt)}</textarea> ${renderImageControls(q.prompt_images, i, 'prompt_images')}

      ${bodyHtml}

      <textarea data-m data-q-field="explanation" data-qi="${i}" data-paste-qi="${i}" data-paste-field="explanation_images" rows="2" class="inp mt-2" placeholder=" Lời giải (text + công thức + dán ảnh)...">${esc(q.explanation || '')}</textarea> ${renderImageControls(q.explanation_images, i, 'explanation_images')}

      <div class="grid sm:grid-cols-2 gap-2 pt-1">
        <input data-q-field="credit" data-qi="${i}" class="inp !py-1.5 !text-xs" value="${esc(q.credit || '')}" placeholder="Credit / Nguồn đề (tùy chọn)" />
      </div>
    </div> `;
}
