/* Progress, session notes, and Share with Coach. Data stays on the phone unless he shares it. */
(function () {
  'use strict';

  const CSS = `
nav button{font-size:12px;padding:12px 0}
.chart{width:100%;height:120px;display:block;background:#f4f9fd;border-radius:12px;border:1px solid var(--line)}
.pr{display:inline-block;background:#e6effc;color:#1d4ed8;border-radius:99px;padding:3px 10px;font-size:12px;font-weight:700;margin:4px 6px 0 0}
.notegrid{display:grid;grid-template-columns:88px 1fr;gap:8px;align-items:center}
.sharebox{white-space:pre-wrap;font:13px/1.4 ui-monospace,Menlo,monospace;background:#f4f9fd;border:1px solid var(--line);border-radius:12px;padding:10px;max-height:40vh;overflow:auto}
.exPick{width:100%}
`;

  function injectCss() {
    if (document.getElementById('coach-css')) return;
    const s = document.createElement('style'); s.id = 'coach-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function api() { return window.__gc; }

  function sessionsFor(id) {
    const gc = api(); if (!gc) return [];
    const e = gc.LIB.find(x => x.id === id) || { id, equipment: [] };
    const by = {};
    (gc.setLog[id] || []).forEach(x => {
      const g = by[x.s] = by[x.s] || { t: +new Date(x.date), s: x.s, sets: [] };
      g.sets.push({ w: Number(x.w) || 0, r: Number(x.r) || 0 });
      g.t = Math.max(g.t, +new Date(x.date));
    });
    gc.history.forEach(h => {
      if (h.skipped) return;
      const key = h.s || +new Date(h.date);
      const ss = (h.sets || []).filter(x => x.id === id).map(x => ({ w: Number(x.weight) || 0, r: Number(x.reps) || 0 }));
      const l = (h.log || []).find(x => x.id === id && (x.weight || x.reps));
      if (!ss.length && !l) return;
      if (by[key] && by[key].sets.length) {
        if (ss.length > by[key].sets.length) by[key].sets = ss;
        by[key].day = h.day; by[key].notes = h.notes; by[key].date = h.date; by[key].partial = h.partial;
        return;
      }
      by[key] = { t: +new Date(h.date), s: key, sets: ss.length ? ss : [{ w: Number(l.weight) || 0, r: Number(l.reps) || 0 }], day: h.day, notes: h.notes, date: h.date, partial: h.partial };
    });
    return Object.values(by).sort((a, b) => a.t - b.t).map(g => {
      const vol = g.sets.reduce((a, x) => a + (x.w || 0) * (x.r || 0), 0);
      const topW = g.sets.reduce((a, x) => Math.max(a, x.w || 0), 0);
      const topR = g.sets.reduce((a, x) => Math.max(a, x.r || 0), 0);
      return { ...g, vol, topW, topR, e };
    });
  }

  function loggedIds() {
    const gc = api(); if (!gc) return [];
    const ids = new Set();
    Object.keys(gc.setLog || {}).forEach(id => { if ((gc.setLog[id] || []).length) ids.add(id); });
    gc.history.forEach(h => {
      (h.sets || []).forEach(x => ids.add(x.id));
      (h.log || []).forEach(x => { if (x.weight || x.reps) ids.add(x.id); });
    });
    return [...ids].map(id => gc.LIB.find(e => e.id === id) || { id, name: id }).sort((a, b) => a.name.localeCompare(b.name));
  }

  function prs(rows) {
    if (!rows.length) return [];
    const bestW = rows.reduce((a, x) => x.topW > a.topW ? x : a, rows[0]);
    const bestV = rows.reduce((a, x) => x.vol > a.vol ? x : a, rows[0]);
    const bestR = rows.reduce((a, x) => x.topR > a.topR ? x : a, rows[0]);
    const out = [];
    if (bestW.topW) out.push(`Weight PR ${bestW.topW} lb`);
    if (bestR.topR) out.push(`Rep PR ${bestR.topR}`);
    if (bestV.vol) out.push(`Volume PR ${Math.round(bestV.vol)}`);
    return out;
  }

  function drawChart(canvas, rows) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 320, h = 120;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f4f9fd'; ctx.fillRect(0, 0, w, h);
    if (rows.length < 1) { ctx.fillStyle = '#4f6273'; ctx.fillText('No sets yet', 12, 64); return; }
    const pad = 16;
    const xs = rows.map((_, i) => pad + (rows.length === 1 ? (w - pad * 2) / 2 : i * (w - pad * 2) / (rows.length - 1)));
    const maxW = Math.max(1, ...rows.map(r => r.topW));
    const maxR = Math.max(1, ...rows.map(r => r.topR));
    const yW = v => h - pad - (v / maxW) * (h - pad * 2);
    const yR = v => h - pad - (v / maxR) * (h - pad * 2);
    const line = (ys, color) => {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2;
      ys.forEach((y, i) => i ? ctx.lineTo(xs[i], y) : ctx.moveTo(xs[i], y));
      ctx.stroke();
      ys.forEach((y, i) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(xs[i], y, 3, 0, Math.PI * 2); ctx.fill(); });
    };
    line(rows.map(r => yW(r.topW)), '#0ea5e9');
    line(rows.map(r => yR(r.topR)), '#1d4ed8');
    ctx.fillStyle = '#4f6273'; ctx.font = '11px system-ui';
    ctx.fillText('weight', 8, 12); ctx.fillStyle = '#0ea5e9'; ctx.fillRect(48, 5, 10, 8);
    ctx.fillStyle = '#4f6273'; ctx.fillText('reps', 66, 12); ctx.fillStyle = '#1d4ed8'; ctx.fillRect(96, 5, 10, 8);
  }

  function latestSession() {
    const gc = api(); if (!gc) return null;
    const real = gc.history.filter(h => !h.skipped);
    return real.length ? real[real.length - 1] : null;
  }

  function trendLine(id) {
    const rows = sessionsFor(id).slice(-4);
    if (!rows.length) return '';
    return rows.map(r => `${r.topW || 'BW'}×${r.topR || '?'}`).join(' → ');
  }

  function summaryText() {
    const gc = api(); if (!gc) return 'No workout data yet.';
    const last = latestSession();
    const lines = [];
    lines.push('GymCoach summary for coach');
    if (!last) { lines.push('No saved sessions yet.'); return lines.join('\n'); }
    const when = new Date(last.date).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    lines.push(`${last.day}${last.partial ? ' (partial)' : ''} · ${when} · ${last.minutes || 0} min`);
    const n = last.notes || {};
    if (n.pain != null || n.energy || n.painWhere) {
      lines.push(`Notes: pain ${n.pain != null ? n.pain + '/10' : '—'}${n.painWhere ? ' · ' + n.painWhere : ''}${n.energy ? ' · energy ' + n.energy : ''}`);
    }
    lines.push('');
    lines.push('Latest session');
    const ids = [...new Set([...(last.sets || []).map(x => x.id), ...(last.log || []).map(x => x.id)])];
    ids.forEach(id => {
      const e = gc.LIB.find(x => x.id === id) || { id, name: id, equipment: [] };
      const ss = (last.sets || []).filter(x => x.id === id);
      const l = (last.log || []).find(x => x.id === id);
      const txt = ss.length ? ss.map(x => `${x.weight || 'BW'}×${x.reps || '?'}`).join(', ') : (l ? `${l.weight || 'BW'}×${l.reps || '?'}` : '');
      if (txt) lines.push(`- ${e.name}: ${txt}`);
    });
    lines.push('');
    lines.push('Recent trend');
    ids.forEach(id => {
      const e = gc.LIB.find(x => x.id === id) || { name: id };
      const t = trendLine(id);
      if (t) lines.push(`- ${e.name}: ${t}`);
    });
    return lines.join('\n');
  }

  function exportPayload() {
    const gc = api();
    return {
      app: 'GymCoach',
      store: (window.GYM_PROFILE && window.GYM_PROFILE.store) || 'gc',
      exportedAt: new Date().toISOString(),
      history: gc.history,
      setLog: gc.setLog,
      timing: JSON.parse(localStorage.getItem(((window.GYM_PROFILE && window.GYM_PROFILE.store) || 'gc') === 'gc' ? 'gc_timing' : 'her_timing') || '[]')
    };
  }

  async function shareText(text, title) {
    if (navigator.share) {
      try { await navigator.share({ title: title || 'GymCoach', text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
    try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      ta.remove(); return 'copied';
    }
  }

  async function shareJSON() {
    const json = JSON.stringify(exportPayload(), null, 2);
    const file = new File([json], 'gymcoach-export.json', { type: 'application/json' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ title: 'GymCoach export', files: [file], text: 'GymCoach full JSON export' }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
    return shareText(json, 'GymCoach JSON');
  }

  function notesHTML(notes, prefix) {
    const n = notes || {};
    return `<div class="notegrid">
      <label for="${prefix}Pain">Pain 0–10</label><input id="${prefix}Pain" type="number" min="0" max="10" inputmode="numeric" value="${n.pain != null ? n.pain : ''}" placeholder="optional">
      <label for="${prefix}Where">Where</label><input id="${prefix}Where" value="${n.painWhere ? String(n.painWhere).replace(/"/g, '&quot;') : ''}" placeholder="e.g. lower back, right shoulder">
      <label for="${prefix}Energy">Energy</label><select id="${prefix}Energy"><option value="">optional</option>${['low', 'ok', 'high'].map(x => `<option ${n.energy === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    </div>`;
  }

  function readNotes(prefix) {
    const painEl = document.getElementById(prefix + 'Pain');
    const whereEl = document.getElementById(prefix + 'Where');
    const enEl = document.getElementById(prefix + 'Energy');
    const painRaw = painEl && painEl.value !== '' ? Math.max(0, Math.min(10, Number(painEl.value))) : null;
    const notes = {};
    if (painRaw != null && !Number.isNaN(painRaw)) notes.pain = painRaw;
    if (whereEl && whereEl.value.trim()) notes.painWhere = whereEl.value.trim();
    if (enEl && enEl.value) notes.energy = enEl.value;
    return Object.keys(notes).length ? notes : undefined;
  }

  function attachNotesToLatest(notes) {
    const gc = api(); if (!gc || !notes) return;
    const last = latestSession(); if (!last) return;
    last.notes = notes;
    gc.saveHistory();
  }

  function renderProgress() {
    injectCss();
    const gc = api();
    const tab = document.getElementById('tab-progress');
    document.getElementById('title').textContent = 'Progress';
    const ids = loggedIds();
    document.getElementById('sub').textContent = ids.length ? `${ids.length} exercises logged` : 'Log a workout to see trends';
    const last = latestSession();
    const pick = ids[0] && ids[0].id;
    tab.innerHTML = `
      <div class="card">
        <h2 style="margin-top:0">Share with Coach</h2>
        <div class="mut">Sends a compact summary of the latest session and recent trends. Full JSON export is separate. Nothing is uploaded unless you share it or set an optional webhook in Settings.</div>
        <button class="pri" id="bShareCoach" style="margin-top:10px">Share with Coach</button>
        <button id="bExportJson" style="width:100%;margin-top:8px">Export full JSON</button>
        <div class="sharebox" id="coachPreview" style="margin-top:10px">${summaryText().replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</div>
      </div>
      ${last ? `<div class="card"><h2 style="margin-top:0">Latest session notes</h2>${notesHTML(last.notes, 'pg')}<button id="bSaveNotes" style="width:100%;margin-top:10px">Save notes</button></div>` : ''}
      <div class="card">
        <h2 style="margin-top:0">Per exercise</h2>
        ${ids.length ? `<select class="exPick" id="exPick">${ids.map(e => `<option value="${e.id}">${e.name}</option>`).join('')}</select>
        <div id="prRow"></div>
        <canvas class="chart" id="progChart"></canvas>
        <div class="mut" id="volLine" style="margin-top:8px"></div>
        <div id="histLines"></div>` : '<div class="mut">No logged lifts yet.</div>'}
      </div>`;
    const toast = gc.toast;
    document.getElementById('bShareCoach').onclick = async () => {
      const r = await shareText(summaryText(), 'GymCoach summary');
      toast(r === 'copied' ? 'Summary copied' : r === 'shared' ? 'Share sheet opened' : 'Share cancelled');
    };
    document.getElementById('bExportJson').onclick = async () => {
      const r = await shareJSON();
      toast(r === 'copied' ? 'JSON copied' : r === 'shared' ? 'Share sheet opened' : 'Share cancelled');
    };
    const saveN = document.getElementById('bSaveNotes');
    if (saveN) saveN.onclick = () => { attachNotesToLatest(readNotes('pg') || {}); toast('Notes saved'); renderProgress(); };
    const sel = document.getElementById('exPick');
    const paint = () => {
      if (!sel) return;
      const rows = sessionsFor(sel.value);
      document.getElementById('prRow').innerHTML = prs(rows).map(x => `<span class="pr">${x}</span>`).join('');
      drawChart(document.getElementById('progChart'), rows);
      const lastR = rows[rows.length - 1];
      document.getElementById('volLine').textContent = lastR ? `Last session volume ${Math.round(lastR.vol)} · ${rows.length} session${rows.length === 1 ? '' : 's'}` : '';
      document.getElementById('histLines').innerHTML = rows.slice().reverse().map(r => `<div class="ex"><div>${new Date(r.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}<br><small class="mut">${r.sets.map(s => `${s.w || 'BW'}×${s.r || '?'}`).join(' · ')}</small></div><div class="mut">vol ${Math.round(r.vol)}</div></div>`).join('');
    };
    if (sel) { sel.onchange = paint; paint(); }
  }

  function historyShareBar() {
    return `<div class="card"><button class="pri" id="bShareCoachH">Share with Coach</button>
      <button id="bExportJsonH" style="width:100%;margin-top:8px">Export full JSON</button>
      <div class="mut" style="margin-top:8px">Share opens the iOS share sheet, or copies if sharing is unavailable.</div></div>`;
  }

  function wireHistoryShare() {
    const gc = api();
    const a = document.getElementById('bShareCoachH'), b = document.getElementById('bExportJsonH');
    if (a) a.onclick = async () => { const r = await shareText(summaryText(), 'GymCoach summary'); gc.toast(r === 'copied' ? 'Summary copied' : r === 'shared' ? 'Share sheet opened' : 'Share cancelled'); };
    if (b) b.onclick = async () => { const r = await shareJSON(); gc.toast(r === 'copied' ? 'JSON copied' : r === 'shared' ? 'Share sheet opened' : 'Share cancelled'); };
  }

  async function maybeWebhook() {
    const gc = api(); if (!gc) return;
    const url = (gc.settings.coachWebhook || '').trim();
    if (!url) return;
    try {
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(exportPayload()) });
    } catch (e) { gc.toast('Coach webhook did not send. Use Share with Coach.'); }
  }

  injectCss();
  window.Coach = { renderProgress, summaryText, exportPayload, shareText, shareJSON, notesHTML, readNotes, attachNotesToLatest, historyShareBar, wireHistoryShare, maybeWebhook, sessionsFor, injectCss };
})();
