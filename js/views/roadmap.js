// ==========================================================
// Roadmap View — roadmap.sh-style Interactive Node Board
// ==========================================================

import { state, isDevMode, saveConfig, saveUserState, getNode } from '../store.js';
import { $, esc, openModal, closeModal, confirmDialog, uid, toast } from '../utils.js';

let activeRoadmapId = null;

export function renderRoadmap(container, rerender) {
  const dev = isDevMode();
  const roadmaps = state.config.roadmaps || [];
  if (!activeRoadmapId && roadmaps.length) activeRoadmapId = roadmaps[0].id;
  const rm = roadmaps.find((r) => r.id === activeRoadmapId) || roadmaps[0] || null;
  if (rm) activeRoadmapId = rm.id;

  const nodes = rm?.nodes || [];
  const edges = rm?.edges || [];

  container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-slate-900">🗺️ Roadmap</h1>
          <p class="text-sm text-slate-500 mt-0.5">Lộ trình học tập trực quan kiểu roadmap.sh — bấm vào từng bước để mở bài viết hoặc chủ đề trong Question Bank.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          ${dev ? `<button id="btn-rm-new" class="btn btn-outline btn-sm">＋ Roadmap mới</button>` : ''}
          ${dev && rm ? `
            <button id="btn-rm-add-node" class="btn btn-primary btn-sm">＋ Thêm Node</button>
            <button id="btn-rm-add-edge" class="btn btn-outline btn-sm">🔗 Nối Node</button>
            <button id="btn-rm-del" class="btn btn-soft-danger btn-sm">🗑</button>
          ` : ''}
        </div>
      </div>

      ${roadmaps.length > 1 ? `
        <div class="flex flex-wrap gap-2">
          ${roadmaps.map((r) => `
            <button data-rm-tab="${esc(r.id)}" class="btn btn-sm ${r.id === rm?.id ? 'btn-dark' : 'btn-outline'}">${esc(r.title)}</button>
          `).join('')}
        </div>
      ` : ''}

      ${rm ? `
        <div class="card p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 class="font-bold text-slate-900">${esc(rm.title)}</h2>
              <p class="text-xs text-slate-500">${esc(rm.description || '')}</p>
            </div>
            <div class="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
              <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-amber-200 border border-slate-900 inline-block"></span> Cột mốc</span>
              <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-sky-100 border border-sky-700 inline-block"></span> Chủ đề QB</span>
              <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-emerald-100 border border-emerald-700 inline-block"></span> Tài liệu</span>
              ${dev ? `<span class="text-slate-400">• Kéo thả node để sắp xếp</span>` : ''}
            </div>
          </div>

          <div id="rm-canvas" class="roadmap-canvas" style="min-height: 540px;">
            <svg id="rm-svg" class="absolute inset-0 pointer-events-none" width="1400" height="800">
              <defs>
                <marker id="rm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#334155" />
                </marker>
              </defs>
              ${edges.map((e) => {
                const a = nodes.find((n) => n.id === e.from);
                const b = nodes.find((n) => n.id === e.to);
                if (!a || !b) return '';
                const x1 = (a.x || 0) + 95;
                const y1 = (a.y || 0) + 28;
                const x2 = (b.x || 0) + 95;
                const y2 = (b.y || 0) + 28;
                return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#334155" stroke-width="2.5" marker-end="url(#rm-arrow)" stroke-dasharray="${e.dashed ? '6 4' : ''}" />`;
              }).join('')}
            </svg>

            <div class="relative" style="width: 1400px; height: 800px;">
              ${nodes.map((n) => {
                const done = !!state.user.roadmapDone?.[n.id];
                const typeCls = done ? 'node-done' : n.kind === 'topic' ? 'node-topic' : n.kind === 'material' ? 'node-material' : '';
                return `
                  <div class="roadmap-node ${typeCls}" data-node-id="${esc(n.id)}" style="left:${n.x || 40}px; top:${n.y || 40}px;">
                    <div class="flex items-start justify-between gap-2">
                      <div class="font-bold text-sm text-slate-900 leading-snug">${done ? '✓ ' : ''}${esc(n.title)}</div>
                      ${dev ? `<button class="text-[11px] opacity-60 hover:opacity-100 cursor-pointer" data-edit-node="${esc(n.id)}" title="Sửa">✏️</button>` : ''}
                    </div>
                    ${n.note ? `<div class="text-[11px] text-slate-600 mt-1 line-clamp-2">${esc(n.note)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      ` : `
        <div class="card p-12 text-center text-slate-400">
          <div class="text-4xl mb-2">🗺️</div>
          Chưa có roadmap nào. ${dev ? 'Bấm “＋ Roadmap mới” để bắt đầu.' : ''}
        </div>
      `}
    </div>
  `;

  // Switch roadmap tab
  container.querySelectorAll('[data-rm-tab]').forEach((btn) => {
    btn.onclick = () => {
      activeRoadmapId = btn.dataset.rmTab;
      rerender();
    };
  });

  // Open node details modal (click) & Drag in Dev mode
  const openNodeDetail = (n) => {
    const linkedNode = n.linkNodeId ? getNode(n.linkNodeId) : null;
    const done = !!state.user.roadmapDone?.[n.id];
    const body = openModal(`
      <h3 class="text-lg font-extrabold text-slate-900">${esc(n.title)}</h3>
      ${n.note ? `<p class="text-sm text-slate-600 mt-2 leading-relaxed">${esc(n.note)}</p>` : ''}
      <div class="flex flex-wrap gap-2 mt-4">
        ${linkedNode ? `<a href="#/quiz/node/${esc(linkedNode.id)}" class="btn btn-primary btn-sm" onclick="document.getElementById('modal-root').click()">▶ Luyện chủ đề: ${esc(linkedNode.name)}</a>` : ''}
        ${n.linkUrl ? `<a href="${esc(n.linkUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">↗ Mở tài liệu / bài viết</a>` : ''}
        ${dev ? `<button id="nd-toggle-done" class="btn btn-outline btn-sm">${done ? '↩ Bỏ hoàn thành' : '✓ Đánh dấu hoàn thành'}</button>` : ''}
      </div>
      <div class="flex justify-end mt-6">
        <button class="btn btn-ghost btn-sm" id="nd-close">Đóng</button>
      </div>
    `, 'max-w-md');
    $('#nd-close', body).onclick = closeModal;
    $('#nd-toggle-done', body)?.addEventListener('click', async () => {
      if (done) delete state.user.roadmapDone[n.id];
      else state.user.roadmapDone[n.id] = true;
      closeModal();
      await saveUserState(true);
      rerender();
    });
  };

  const openNodeEdit = (existing = null) => {
    if (!rm) return;
    const n = existing
      ? structuredClone(existing)
      : { id: uid('RN'), title: '', kind: 'milestone', x: 120, y: 120, note: '', linkNodeId: '', linkUrl: '' };
    const body = openModal(`
      <h3 class="text-lg font-bold">${existing ? '✏️ Chỉnh sửa Node' : '＋ Thêm Node mới'}</h3>
      <div class="space-y-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tên bước</label>
          <input id="rn-title" class="inp mt-1" value="${esc(n.title)}" placeholder="VD: Đại số tuyến tính" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Loại node</label>
          <select id="rn-kind" class="inp mt-1">
            <option value="milestone" ${n.kind === 'milestone' ? 'selected' : ''}>Cột mốc (Vàng)</option>
            <option value="topic" ${n.kind === 'topic' ? 'selected' : ''}>Chủ đề Question Bank (Xanh dương)</option>
            <option value="material" ${n.kind === 'material' ? 'selected' : ''}>Tài liệu / Bài viết (Xanh lá)</option>
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Mô tả</label>
          <textarea id="rn-note" rows="2" class="inp mt-1">${esc(n.note || '')}</textarea>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Liên kết chủ đề Question Bank</label>
          <select id="rn-link-node" class="inp mt-1">
            <option value="">— Không liên kết —</option>
            ${(state.config.nodes || []).map((qn) => `<option value="${esc(qn.id)}" ${qn.id === n.linkNodeId ? 'selected' : ''}>${esc(qn.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Link ngoài (bài viết / Drive)</label>
          <input id="rn-link-url" class="inp mt-1" value="${esc(n.linkUrl || '')}" placeholder="https://..." />
        </div>
      </div>
      <div class="flex items-center justify-between gap-2 mt-6">
        ${existing ? `<button class="btn btn-soft-danger btn-sm" id="rn-del">🗑 Xóa node</button>` : `<span></span>`}
        <div class="flex gap-2">
          <button class="btn btn-outline" id="rn-cancel">Hủy</button>
          <button class="btn btn-primary" id="rn-save">Lưu</button>
        </div>
      </div>
    `, 'max-w-md');
    $('#rn-cancel', body).onclick = closeModal;
    $('#rn-del', body)?.addEventListener('click', async () => {
      rm.nodes = rm.nodes.filter((x) => x.id !== n.id);
      rm.edges = rm.edges.filter((e) => e.from !== n.id && e.to !== n.id);
      closeModal();
      await saveConfig('Delete roadmap node');
      rerender();
    });
    $('#rn-save', body).onclick = async () => {
      const title = $('#rn-title', body).value.trim();
      if (!title) return toast('Hãy nhập tên node!', 'warn');
      const next = {
        ...n,
        title,
        kind: $('#rn-kind', body).value,
        note: $('#rn-note', body).value.trim(),
        linkNodeId: $('#rn-link-node', body).value,
        linkUrl: $('#rn-link-url', body).value.trim(),
      };
      if (existing) {
        const idx = rm.nodes.findIndex((x) => x.id === n.id);
        if (idx >= 0) rm.nodes[idx] = next;
      } else {
        rm.nodes.push(next);
      }
      closeModal();
      await saveConfig('Save roadmap node');
      rerender();
    };
  };

  container.querySelectorAll('[data-node-id]').forEach((el) => {
    const id = el.dataset.nodeId;
    const nodeObj = nodes.find((x) => x.id === id);
    if (!nodeObj) return;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-edit-node]')) return;
      if (!dev) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = nodeObj.x || 0;
      origY = nodeObj.y || 0;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      nodeObj.x = Math.max(10, Math.round(origX + dx));
      nodeObj.y = Math.max(10, Math.round(origY + dy));
      el.style.left = nodeObj.x + 'px';
      el.style.top = nodeObj.y + 'px';
    });

    el.addEventListener('pointerup', async () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        await saveConfig('Move roadmap node');
        rerender();
      }
    });

    el.addEventListener('click', (e) => {
      if (moved) return;
      if (e.target.closest('[data-edit-node]')) {
        e.stopPropagation();
        openNodeEdit(nodeObj);
        return;
      }
      openNodeDetail(nodeObj);
    });
  });

  // Dev buttons
  $('#btn-rm-new')?.addEventListener('click', () => {
    const body = openModal(`
      <h3 class="text-lg font-bold">＋ Tạo Roadmap mới</h3>
      <div class="space-y-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Tên roadmap</label>
          <input id="rm-t" class="inp mt-1" placeholder="VD: Lộ trình ôn thi Toán" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Mô tả</label>
          <input id="rm-d" class="inp mt-1" placeholder="Mô tả ngắn..." />
        </div>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="rm-c">Hủy</button>
        <button class="btn btn-primary" id="rm-ok">Tạo</button>
      </div>
    `, 'max-w-sm');
    $('#rm-c', body).onclick = closeModal;
    $('#rm-ok', body).onclick = async () => {
      const title = $('#rm-t', body).value.trim();
      if (!title) return toast('Nhập tên roadmap!', 'warn');
      const next = { id: uid('RM'), title, description: $('#rm-d', body).value.trim(), nodes: [], edges: [] };
      state.config.roadmaps.push(next);
      activeRoadmapId = next.id;
      closeModal();
      await saveConfig('Create roadmap');
      rerender();
    };
  });

  $('#btn-rm-add-node')?.addEventListener('click', () => openNodeEdit(null));

  $('#btn-rm-add-edge')?.addEventListener('click', () => {
    if (nodes.length < 2) return toast('Cần ít nhất 2 node để nối!', 'warn');
    const body = openModal(`
      <h3 class="text-lg font-bold">🔗 Nối hai Node</h3>
      <div class="space-y-3 mt-4">
        <div>
          <label class="text-xs font-semibold text-slate-600">Từ node</label>
          <select id="ed-from" class="inp mt-1">${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.title)}</option>`).join('')}</select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600">Đến node</label>
          <select id="ed-to" class="inp mt-1">${nodes.map((n, i) => `<option value="${esc(n.id)}" ${i === 1 ? 'selected' : ''}>${esc(n.title)}</option>`).join('')}</select>
        </div>
        <label class="flex items-center gap-2 text-sm cursor-pointer">
          <input id="ed-dash" type="checkbox" /> Nét đứt (nhánh phụ)
        </label>
      </div>
      <div class="flex justify-end gap-2 mt-6">
        <button class="btn btn-outline" id="ed-c">Hủy</button>
        <button class="btn btn-primary" id="ed-ok">Tạo mũi tên</button>
      </div>
    `, 'max-w-sm');
    $('#ed-c', body).onclick = closeModal;
    $('#ed-ok', body).onclick = async () => {
      const from = $('#ed-from', body).value;
      const to = $('#ed-to', body).value;
      if (from === to) return toast('Chọn 2 node khác nhau!', 'warn');
      rm.edges = rm.edges || [];
      rm.edges.push({ from, to, dashed: $('#ed-dash', body).checked });
      closeModal();
      await saveConfig('Add roadmap edge');
      rerender();
    };
  });

  $('#btn-rm-del')?.addEventListener('click', () => {
    confirmDialog('Xóa roadmap?', `Roadmap “${rm.title}” sẽ bị xóa.`, 'Xóa', async () => {
      state.config.roadmaps = state.config.roadmaps.filter((r) => r.id !== rm.id);
      activeRoadmapId = null;
      await saveConfig('Delete roadmap');
      rerender();
    });
  });
}
