'use strict';
{
/* =========================================================
   Rúbricas EF — interfaz
   ========================================================= */
const api = window.api;
const WEB = !!api.web;
const openAct = (label, run) => WEB ? null : { label, run };
const DEFAULT_LEVELS = ['No se observa', 'Insuficiente', 'Regular', 'Bueno'];
const DEFAULT_COURSES = ['1°', '2°', '3°', '4°', '5°', '6°', '7°', '8°'];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmtPts = n => Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
const fmtDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.split('-').reverse().join('-') : (s || '');
const byName = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ICON_X = '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

/* ---------- limpieza de HTML ---------- */
const OK_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P', 'SPAN', 'UL', 'OL', 'LI', 'FONT', 'SUB', 'SUP']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'LINK', 'META', 'IMG', 'SVG', 'VIDEO', 'AUDIO', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT']);
const OK_CSS = ['font-weight', 'font-style', 'text-align', 'font-size', 'line-height', 'text-decoration-line'];
const cssBox = document.createElement('div');
function cleanStyle(css) {
  cssBox.style.cssText = typeof css === 'string' ? css : '';
  return OK_CSS.map(p => { const v = cssBox.style.getPropertyValue(p); return v && !/url\(|expression/i.test(v) ? `${p}:${v}` : ''; }).filter(Boolean).join(';');
}
function cleanHTML(html) {
  const doc = new DOMParser().parseFromString('<body>' + String(html ?? '') + '</body>', 'text/html');
  const walk = node => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { ch.remove(); return; }
      if (DROP_TAGS.has(ch.tagName)) { ch.remove(); return; }
      walk(ch);
      if (!OK_TAGS.has(ch.tagName)) { ch.replaceWith(...ch.childNodes); return; }
      const st = cleanStyle(ch.getAttribute('style'));
      const size = ch.tagName === 'FONT' ? ch.getAttribute('size') : null;
      [...ch.attributes].forEach(a => ch.removeAttribute(a.name));
      if (st) ch.setAttribute('style', st);
      if (size && /^[1-7]$/.test(size)) ch.setAttribute('size', size);
    });
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
const blk = (html, style) => ({ html: cleanHTML(html), style: cleanStyle(style) });
const plainText = html => { const t = document.createElement('div'); t.innerHTML = cleanHTML(html); return t.textContent.trim(); };

/* =========================================================
   MODELO + MIGRACIÓN (acepta el formato del HTML antiguo)
   ========================================================= */
function normBlk(b, fallback = '') {
  if (b == null) return blk(fallback);
  if (typeof b !== 'object') return blk(String(b));
  return blk(b.html ?? b.val ?? fallback, b.style);
}
function newRow(n, label = 'Nuevo criterio', pts) {
  return { crit: blk(label), pts: Array.from({ length: n }, (_, i) => pts && pts[i] !== undefined ? pts[i] : i), desc: Array.from({ length: n }, () => blk('...')) };
}
function defaultRubric() {
  return {
    school: blk('COLEGIO LAS ESPIGAS<br>EDUCACIÓN FÍSICA Y SALUD'), title: blk('RÚBRICA DE EVALUACIÓN'),
    oa: blk('<b>OA:</b> Descripción de objetivos...'), critHeader: blk('Criterio'),
    levels: DEFAULT_LEVELS.map(l => blk(l)), rows: [newRow(4, 'Criterio 1')]
  };
}
function normRubric(r) {
  r = r && typeof r === 'object' ? r : {};
  const lv = Array.isArray(r.levels) && r.levels.length ? r.levels : DEFAULT_LEVELS;
  const levels = lv.map(l => normBlk(l));
  const n = levels.length;
  const rows = (Array.isArray(r.rows) ? r.rows : []).map(row => ({
    crit: normBlk(row && row.crit),
    pts: Array.from({ length: n }, (_, i) => row && Array.isArray(row.pts) && row.pts[i] !== undefined && row.pts[i] !== '' ? num(row.pts[i]) : i),
    desc: Array.from({ length: n }, (_, i) => normBlk(row && Array.isArray(row.desc) ? row.desc[i] : null, '...'))
  }));
  return { school: normBlk(r.school), title: normBlk(r.title), oa: normBlk(r.oa), critHeader: normBlk(r.critHeader, 'Criterio'), levels, rows };
}
function normScores(scores, rubric) {
  return rubric.rows.map((row, i) => {
    const s = Array.isArray(scores) ? scores[i] : null;
    return Number.isInteger(s) && s >= 0 && s < row.pts.length ? s : null;
  });
}
function migrateOldStudent(s) {
  const oldRows = Array.isArray(s.rows) ? s.rows : [];
  const rubric = normRubric({
    school: s.sch, title: s.tit, oa: s.oa, critHeader: s.mainCritHeader,
    levels: Array.isArray(s.headers) && s.headers.length ? s.headers : undefined,
    rows: oldRows.map(r => ({ crit: r && r.t, pts: r && r.p, desc: r && r.d }))
  });
  const scores = oldRows.map((r, i) => {
    const raw = String(r && r.s != null ? r.s : '0').trim();
    if (raw === '' || num(raw) === 0) return null;
    const idx = rubric.rows[i] ? rubric.rows[i].pts.findIndex(p => p === num(raw)) : -1;
    return idx >= 0 ? idx : null;
  });
  return { id: String(s.id || uid()), name: String(s.name || '').trim() || 'Sin nombre', date: s.date || '', orient: s.orient === 'landscape' ? 'landscape' : 'portrait', rubric, scores: normScores(scores, rubric), updatedAt: Number(s.id) || Date.now() };
}
function normStudent(s) {
  if (!s || typeof s !== 'object') return null;
  if (!s.rubric) return migrateOldStudent(s);
  const rubric = normRubric(s.rubric);
  return { id: String(s.id || uid()), name: String(s.name || '').trim() || 'Sin nombre', date: s.date || '', orient: s.orient === 'landscape' ? 'landscape' : 'portrait', rubric, scores: normScores(s.scores, rubric), updatedAt: s.updatedAt || Date.now() };
}
const defaultSettings = () => ({ exig: 60, min: 1, max: 7, aprob: 4 });
function normSettings(s) {
  const d = defaultSettings(); s = s || {};
  const out = { exig: num(s.exig ?? d.exig), min: num(s.min ?? d.min), max: num(s.max ?? d.max), aprob: num(s.aprob ?? d.aprob) };
  return out.exig > 0 && out.exig <= 100 && out.min < out.aprob && out.aprob < out.max ? out : d;
}
// Curso → carpetas de rúbrica → alumnos
function rubricName(r) { return plainText(String(r && r.title ? r.title.html : '').replace(/<br\s*\/?>/gi, ' ')).replace(/\s+/g, ' ').trim() || 'Rúbrica'; }
function groupToFolders(students, template) {
  const groups = new Map();
  students.forEach(s => { const n = rubricName(s.rubric), k = n.toLowerCase(); if (!groups.has(k)) groups.set(k, { name: n, list: [] }); groups.get(k).list.push(s); });
  const out = [...groups.values()].map(g => {
    const last = g.list.reduce((a, b) => (b.updatedAt || 0) >= (a.updatedAt || 0) ? b : a);
    return { id: uid(), name: g.name, orient: last.orient, template: normRubric(clone(last.rubric)), students: g.list };
  });
  if (!out.length && template) out.push({ id: uid(), name: rubricName(template), orient: 'portrait', template: normRubric(template), students: [] });
  return out;
}
function normFolder(f) {
  f = f && typeof f === 'object' ? f : {};
  return { id: String(f.id || uid()), name: String(f.name || '').trim() || 'Rúbrica', orient: f.orient === 'landscape' ? 'landscape' : 'portrait',
    template: normRubric(f.template), students: (Array.isArray(f.students) ? f.students : []).map(normStudent).filter(Boolean),
    excluded: (Array.isArray(f.excluded) ? f.excluded.filter(x => typeof x === 'string') : []) };
}
// Lista de alumnos pegada (desde Excel, Word o texto): un nombre por línea
function cleanRoster(list) {
  const lines = Array.isArray(list) ? list : String(list || '').split(/\r?\n/);
  const seen = new Set(), out = [];
  lines.forEach(line => {
    const cells = String(line).split('\t').map(x => x.replace(/^\s*\d+\s*[.)-]?\s*/, '').replace(/\s+/g, ' ').trim()).filter(x => /[a-záéíóúñü]/i.test(x));
    if (!cells.length) return;
    // Si viene de Excel con columnas (N°, Apellido, Nombre…), se unen las celdas con texto
    const name = cells.length > 1 && cells.every(x => x.split(' ').length <= 2) ? cells.join(' ') : cells.sort((a, b) => b.length - a.length)[0];
    const k = name.toLowerCase();
    if (/^(n[°ºo]?\.?|nombres?|apellidos?( y nombres?)?|nombre completo|alumnos?|estudiantes?|lista( de curso)?|curso)$/i.test(name)) return;
    if (name.length > 1 && name.length < 90 && !seen.has(k)) { seen.add(k); out.push(name); }
  });
  return out;
}
function normDB(raw) {
  const out = { version: 4, courses: {}, settings: defaultSettings(), lastExport: null, ui: {} };
  if (!raw || typeof raw !== 'object') throw new Error('archivo sin datos reconocibles');
  const ok = raw.courses && typeof raw.courses === 'object';
  if (raw.version === 4 && ok) {
    Object.entries(raw.courses).forEach(([name, c]) => { out.courses[name] = { rubrics: (Array.isArray(c && c.rubrics) ? c.rubrics : []).map(normFolder), roster: cleanRoster(c && c.roster), hidden: (Array.isArray((c && c.hidden)) ? (c && c.hidden).filter(x => typeof x === 'string') : []), ...(c && typeof c.lastRid === 'string' ? { lastRid: c.lastRid } : {}) }; });
  } else if (raw.version === 3 && ok) {
    Object.entries(raw.courses).forEach(([name, c]) => {
      const list = (Array.isArray(c && c.students) ? c.students : []).map(normStudent).filter(Boolean);
      out.courses[name] = { rubrics: groupToFolders(list, c && c.template ? normRubric(c.template) : null), roster: [] };
    });
  } else if (raw.folders && typeof raw.folders === 'object') {
    Object.entries(raw.folders).forEach(([name, list]) => {
      out.courses[name] = { rubrics: groupToFolders((Array.isArray(list) ? list : []).map(normStudent).filter(Boolean), null), roster: [] };
    });
  } else throw new Error('no parece un respaldo de rúbricas');
  if (raw.version >= 3) {
    out.settings = normSettings(raw.settings);
    out.lastExport = raw.lastExport || null;
    const u = raw.ui && typeof raw.ui === 'object' ? raw.ui : {};
    out.ui = { zoom: num(u.zoom) || 0, course: typeof u.course === 'string' ? u.course : null, rid: typeof u.rid === 'string' ? u.rid : null };
  }
  return out;
}
const allFolders = () => Object.values(db.courses).flatMap(c => c.rubrics);
const isBlank = s => !s.scores.some(x => x != null);
const countEvaluated = data => Object.values(data.courses).reduce((a, c) => a + c.rubrics.reduce((b, f) => b + f.students.filter(s => !isBlank(s)).length, 0), 0);
const countStudents = data => Object.values(data.courses).reduce((a, c) => a + c.rubrics.reduce((b, f) => b + f.students.length, 0), 0);

/* ---------- nota ---------- */
let db;
function calcNota(obt, ide, st) {
  if (ide <= 0) return st.min;
  const e = st.exig / 100, cut = ide * e;
  const n = obt < cut ? (st.aprob - st.min) * obt / cut + st.min
                      : (e >= 1 ? st.max : (st.max - st.aprob) * (obt - cut) / (ide - cut) + st.aprob);
  return Math.max(st.min, Math.min(st.max, n));
}
function calc(rubric, scores) {
  let obt = 0, ide = 0, miss = 0;
  rubric.rows.forEach((row, i) => {
    ide += row.pts.length ? Math.max(...row.pts) : 0;
    const s = scores[i];
    if (s == null) miss++; else obt += row.pts[s] || 0;
  });
  return { obt, ide, miss, nota: calcNota(obt, ide, db.settings) };
}
const round1 = n => Math.round(n * 10) / 10;
const fmtNota = n => round1(n).toFixed(1).replace('.', ',');
const notaColor = n => round1(n) < db.settings.aprob ? '#d93025' : n < 6 ? '#1a73e8' : '#1e8e3e';

/* =========================================================
   GUARDADO
   ========================================================= */
let saving = Promise.resolve();
async function persist() {
  const text = JSON.stringify(db);
  saving = saving.then(() => api.saveData(text));
  try { await saving; renderBackupHint(); return true; }
  catch (e) { saving = Promise.resolve(); toast('No se pudo guardar en el disco: ' + e.message, { err: true }); return false; }
}

/* =========================================================
   ESTADO
   ========================================================= */
let course = null, rid = null, d = null, dirty = false, savedAt = null;
let editing = false, bulk = false, lastKey = null, curRow = 0, zoom = 1;
const bulkSel = new Set();
const openCourses = new Set();

const curCourse = () => (course && db.courses[course]) || null;
const folder = () => { const c = curCourse(); return c && rid ? c.rubrics.find(f => f.id === rid) || null : null; };
// Orden por apellido. Los nombres vienen como "Nombre(s) Apellido(s)" (o "Apellidos, Nombres").
const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'le', 'van', 'von', 'da', 'di', 'mc', 'mac', 'y']);
const FIRST2 = new Set(['maría', 'maria', 'josé', 'jose', 'juan', 'ana', 'luis', 'jesús', 'jesus', 'juan pablo', 'miguel', 'francisco']);
const SECOND = new Set(['josé', 'jose', 'maría', 'maria', 'pablo', 'ignacio', 'ignacia', 'carlos', 'antonio', 'antonia', 'paz', 'jesús', 'jesus', 'francisco', 'francisca', 'belén', 'belen', 'luisa', 'luis', 'fernanda', 'fernando', 'josefa', 'isabel', 'elena', 'cristina', 'teresa', 'manuel', 'andrés', 'andres', 'david', 'martín', 'martin', 'tomás', 'tomas', 'esteban', 'ángel', 'angel', 'alejandro', 'alejandra', 'gabriel', 'gabriela', 'trinidad', 'jesús', 'emilia', 'florencia', 'agustín', 'agustin', 'benjamín', 'benjamin', 'vicente', 'jose', 'catalina', 'constanza', 'javiera', 'valentina', 'sofía', 'sofia', 'camila', 'paula', 'josé ignacio', 'eduardo', 'enrique', 'alberto', 'joaquín', 'joaquin', 'cristóbal', 'cristobal', 'sebastián', 'sebastian', 'renata', 'amanda', 'ignacio', 'olivia']);
function surnameKey(name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  if (n.includes(',')) return n.split(',')[0].trim() + ' ' + n.split(',').slice(1).join(' ');
  const w = n.split(' ');
  if (w.length <= 1) return n;
  let first = 1;
  if (w.length >= 3 && FIRST2.has(w[0].toLowerCase()) && SECOND.has(w[1].toLowerCase())) first = 2;
  else if (w.length >= 4) first = w.length - 2;           // Nombre Nombre Apellido Apellido
  while (first > 1 && PARTICLES.has(w[first - 1].toLowerCase())) first--;   // "de la Fuente", "Le Roy"
  return w.slice(first).join(' ') + ' ' + w.slice(0, first).join(' ');
}
const byStudent = (a, b) => byName(surnameKey(a), surnameKey(b)) || byName(a, b);
const sortedStudents = () => [...(folder() ? folder().students : [])].sort((a, b) => byStudent(a.name, b.name));
const normName = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
// Nombres de todos los alumnos del curso (de todas sus rúbricas)
function roster(c = curCourse()) {
  const m = new Map();
  (c && c.roster ? c.roster : []).forEach(n => { const k = normName(n); if (k && !m.has(k)) m.set(k, n); });
  (c ? c.rubrics : []).forEach(f => f.students.forEach(s => { const k = normName(s.name); if (k && !m.has(k)) m.set(k, s.name.trim()); }));
  (c && c.hidden ? c.hidden : []).forEach(k => m.delete(k));
  return m;
}
function pendingNames() {
  const f = folder(); if (!f) return [];
  const done = new Set([...f.students.map(s => normName(s.name)), ...(f.excluded || [])]);
  return [...roster().entries()].filter(([k]) => !done.has(k)).map(([, v]) => v).sort(byStudent);
}
function blankStudent(f, name) {
  const r = normRubric(clone(f.template));
  return { id: uid(), name, date: today(), orient: f.orient, rubric: r, scores: r.rows.map(() => null), updatedAt: Date.now() };
}
// Crea fichas vacías (con nombre) para los alumnos del curso que falten en la rúbrica
function fillFolder(f, c = curCourse()) {
  const have = new Set([...f.students.map(s => normName(s.name)), ...(f.excluded || [])]);
  const add = [...roster(c).entries()].filter(([k]) => !have.has(k)).map(([, n]) => blankStudent(f, n));
  f.students.push(...add);
  return add.length;
}
function fixSelection() {
  if (course && !db.courses[course]) course = null;
  const c = curCourse();
  if (c && !c.rubrics.some(f => f.id === rid)) rid = c.rubrics.length ? [...c.rubrics].sort((a, b) => byName(a.name, b.name))[0].id : null;
  if (!c) rid = null;
  if (course) openCourses.add(course);
  db.ui.course = course; db.ui.rid = rid;
}

function blankDraft(rubric, orient) {
  const r = clone(rubric || defaultRubric());
  return { id: null, name: '', date: today(), orient: orient || 'portrait', rubric: r, scores: r.rows.map(() => null) };
}
function freshDraft() {
  const f = folder();
  if (f) return blankDraft(f.template, f.orient);
  return blankDraft(d ? d.rubric : null, d ? d.orient : 'portrait');
}
let draftTimer;
function setDirty(v) {
  if (dirty !== v) api.setDirty(v);
  dirty = v; updateStatus();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => api.saveDraft(JSON.stringify({ course, rid, d: dirty ? d : null, dirty })).catch(() => {}), dirty ? 500 : 0);
}
const markDirty = () => setDirty(true);

function getBlk(k) {
  const r = d.rubric, p = k.split('.');
  if (['school', 'title', 'oa', 'critHeader'].includes(p[0])) return r[p[0]];
  if (p[0] === 'lv') return r.levels[+p[1]];
  if (p[0] === 'cr') return r.rows[+p[1]] && r.rows[+p[1]].crit;
  if (p[0] === 'ds') return r.rows[+p[1]] && r.rows[+p[1]].desc[+p[2]];
  return null;
}

/* =========================================================
   HOJA (misma función para pantalla y PDF)
   ========================================================= */
const SHEET_CSS = `
.sheet{background:#fff;width:100%;max-width:820px;padding:32px;border:1px solid #dadce0;color:#202124;font:13px/1.4 "Segoe UI",system-ui,sans-serif}
.sheet.landscape{max-width:1150px}
.sh-head{display:flex;align-items:center;gap:16px;border-bottom:2px solid #1a73e8;padding-bottom:10px;margin-bottom:12px}
.sh-school{font-size:12px;font-weight:600;min-width:140px;max-width:32%}
.sh-title{flex:1;text-align:center;font-weight:800;font-size:15px}
.grade{border:3px solid #202124;border-radius:12px;padding:6px 10px;min-width:82px;text-align:center;flex:none}
.grade b{display:block;font-size:32px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums}
.grade small{font-size:9px;color:#5f6368;font-weight:700;letter-spacing:.05em}
.sh-oa{font-size:10.5px;margin-bottom:12px}
.sh-stu{display:flex;gap:20px;align-items:flex-end;margin-bottom:12px;font-size:13px;flex-wrap:wrap}
.fld{display:flex;flex-direction:column;gap:2px}
.fld label{font-size:9px;font-weight:700;color:#1a73e8;text-transform:uppercase}
.fld input{border:0;border-bottom:1.5px solid #dadce0;padding:4px 0;font-weight:600;font-size:13px;outline:none;background:transparent;width:100%}
.fld input:focus{border-bottom-color:#1a73e8}
.rt{width:100%;border-collapse:collapse;font-size:11px}
.rt th,.rt td{border:1px solid #dadce0;padding:8px;vertical-align:top;text-align:left}
.rt th{background:#f8f9fa;font-weight:700}
.rt .crit{width:18%}
.rt .ptscol{width:58px;text-align:center;vertical-align:middle;font-weight:800;font-size:13px}
.rt td.lvl.sel{background:#e8f0fe;box-shadow:inset 0 0 0 2px #1a73e8;font-weight:700}
.badge{display:block;font-size:9px;font-weight:900;color:#1a73e8;margin-bottom:6px}
.sh-foot{display:flex;justify-content:flex-end;gap:24px;margin-top:16px;padding:12px 16px;background:#f8f9fa;border-radius:8px}
.tot{text-align:center}.tot small{display:block;font-size:9px;font-weight:700;color:#5f6368}.tot b{font-size:18px;font-weight:900;font-variant-numeric:tabular-nums}
.tot.ide b{color:#1a73e8}.tot.miss b{color:#c25e00}
`;
document.head.insertAdjacentHTML('beforeend', `<style>${SHEET_CSS}</style>`);

function sheetHTML(s, live) {
  const r = s.rubric, c = calc(r, s.scores), ce = live && editing ? 'true' : 'false';
  const ed = (k, b, cls = '') => `<div class="ed ${cls} ${live && bulkSel.has(k) ? 'bulk-sel' : ''}"${live ? ` data-k="${k}" contenteditable="${ce}" spellcheck="${ce}"` : ''} style="${esc(b.style)}">${b.html}</div>`;
  const lvTools = i => live ? `<div class="cell-tools"><button data-act="lvL" data-i="${i}" title="Mover a la izquierda">◀</button><button data-act="lvR" data-i="${i}" title="Mover a la derecha">▶</button><button data-act="lvDel" data-i="${i}" class="del" title="Eliminar nivel">✕</button></div>` : '';
  const rowTools = i => live ? `<div class="cell-tools"><button data-act="rwU" data-i="${i}" title="Subir">▲</button><button data-act="rwD" data-i="${i}" title="Bajar">▼</button><button data-act="rwDup" data-i="${i}" title="Duplicar">Duplicar</button><button data-act="rwDel" data-i="${i}" class="del" title="Eliminar criterio">✕</button></div>` : '';
  const head = `<tr><th class="crit">${ed('critHeader', r.critHeader)}</th>${r.levels.map((l, i) => `<th>${ed('lv.' + i, l)}${lvTools(i)}</th>`).join('')}<th class="ptscol">PTS</th></tr>`;
  const body = r.rows.map((row, ri) => {
    const sc = s.scores[ri];
    const cells = row.desc.map((dsc, i) => {
      const pts = live && editing ? `<input type="number" step="0.5" class="ptin" data-r="${ri}" data-i="${i}" value="${row.pts[i]}" aria-label="Puntaje">` : fmtPts(row.pts[i]);
      const key = live && i < 9 ? `<span class="lvl-key">${i + 1}</span>` : '';
      return `<td class="lvl ${sc === i ? 'sel' : ''}"${live ? ` data-r="${ri}" data-i="${i}" data-ck="ds.${ri}.${i}"` : ''}><span class="badge">${key}${pts} PTS</span>${ed(`ds.${ri}.${i}`, dsc)}</td>`;
    }).join('');
    const result = sc == null ? (live ? '—' : '0') : fmtPts(row.pts[sc]);
    return `<tr class="${sc == null && live ? 'unscored' : ''} ${live && ri === curRow ? 'cur' : ''}"><td class="crit"${live ? ` data-ck="cr.${ri}" data-r="${ri}"` : ''}>${ed('cr.' + ri, row.crit)}${rowTools(ri)}</td>${cells}<td class="ptscol">${result}</td></tr>`;
  }).join('');
  const stu = live
    ? `<div class="fld" style="flex:1;min-width:200px"><label for="fName">Estudiante</label><input id="fName" value="${esc(s.name)}" placeholder="Nombre completo — Enter para evaluar" autocomplete="off" spellcheck="false"></div><div class="fld" style="width:150px"><label for="fDate">Fecha</label><input id="fDate" type="date" value="${esc(s.date)}"></div>`
    : `<div style="flex:1"><b>Estudiante:</b> ${esc(s.name)}</div><div><b>Fecha:</b> ${esc(fmtDate(s.date))}</div>`;
  return `<div class="sheet ${s.orient === 'landscape' ? 'landscape' : 'portrait'}">
    <div class="sh-head">${ed('school', r.school, 'sh-school')}${ed('title', r.title, 'sh-title')}<div class="grade"><b${live ? ' id="gNota"' : ''} style="color:${notaColor(c.nota)}">${fmtNota(c.nota)}</b><small>NOTA</small></div></div>
    ${ed('oa', r.oa, 'sh-oa')}
    <div class="sh-stu">${stu}</div>
    <table class="rt"><thead>${head}</thead><tbody>${body}</tbody></table>
    ${live ? `<div id="editAdd"><button data-act="addRow">+ Criterio (fila)</button><button data-act="addLv">+ Nivel (columna)</button></div>` : ''}
    <div class="sh-foot">
      ${live ? `<div class="tot miss" id="tMissBox" ${c.miss ? '' : 'hidden'}><small>SIN EVALUAR</small><b id="tMiss">${c.miss}</b></div>` : ''}
      <div class="tot"><small>LOGRADO</small><b${live ? ' id="tObt"' : ''}>${fmtPts(c.obt)}</b></div>
      <div class="tot ide"><small>IDEAL</small><b${live ? ' id="tIde"' : ''}>${fmtPts(c.ide)}</b></div>
    </div></div>`;
}
function docHTML(list, title) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${esc(title)}</title><style>
  body{margin:0}${SHEET_CSS}
  @page{size:letter portrait;margin:.6cm}@page land{size:letter landscape;margin:.6cm}
  .sheet{max-width:none;width:100%;border:1.5px solid #000;padding:.8cm;break-after:page;margin:0}
  .sheet:last-child{break-after:auto}.sheet.landscape{page:land}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  </style></head><body>${list.map(s => sheetHTML(s, false)).join('')}</body></html>`;
}
function renderSheet() {
  curRow = Math.min(curRow, Math.max(0, d.rubric.rows.length - 1));
  $('#sheetWrap').innerHTML = sheetHTML(d, true);
  $('#oPortrait').classList.toggle('on', d.orient !== 'landscape');
  $('#oLandscape').classList.toggle('on', d.orient === 'landscape');
  document.body.classList.toggle('editing', editing);
  $('#bEdit').classList.toggle('on', editing);
  $('#bEdit span').textContent = editing ? 'Terminar edición' : 'Editar rúbrica';
  $('#sbHint').textContent = editing ? 'Editando la rúbrica: escribe directo en las celdas · los cambios valen para esta ficha (usa Plantilla para el curso)' : 'Clic o teclas 1–' + Math.min(9, d.rubric.levels.length) + ' para elegir nivel · ↑ ↓ cambiar criterio · Ctrl+Enter guardar y siguiente';
}
function refreshTotals() {
  const c = calc(d.rubric, d.scores), g = $('#gNota');
  g.textContent = fmtNota(c.nota); g.style.color = notaColor(c.nota);
  $('#tObt').textContent = fmtPts(c.obt); $('#tIde').textContent = fmtPts(c.ide);
  $('#tMiss').textContent = c.miss; $('#tMissBox').hidden = !c.miss;
  [...$('#sheetWrap tbody').rows].forEach((tr, ri) => {
    const sc = d.scores[ri];
    tr.lastElementChild.textContent = sc == null ? '—' : fmtPts(d.rubric.rows[ri].pts[sc]);
    tr.classList.toggle('unscored', sc == null);
    tr.classList.toggle('cur', ri === curRow);
    [...tr.querySelectorAll('td.lvl')].forEach((td, j) => td.classList.toggle('sel', sc === j));
  });
}
function setZoom(z) {
  zoom = Math.max(.4, Math.min(2, Math.round(z * 20) / 20));
  $('#sheetWrap').style.zoom = zoom; $('#zVal').textContent = Math.round(zoom * 100) + '%';
  db.ui.zoom = zoom;
}

/* =========================================================
   PANEL LATERAL Y BARRAS
   ========================================================= */
const ICON_FOLDER = '<svg viewBox="0 0 16 16"><path d="M2 4.5h4l1.5 1.5H14v6.5H2z"/></svg>';
const ICON_FOLDER_OPEN = '<svg viewBox="0 0 16 16"><path d="M2 12.5V4.5h4l1.5 1.5H13v1.5"/><path d="M2 12.5l1.8-5h11l-1.8 5z"/></svg>';
const ICON_RUB = '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="10" height="12" rx="1.5"/><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3"/></svg>';
function renderCourses() {
  const box = $('#courseList'); box.innerHTML = '';
  Object.keys(db.courses).sort(byName).forEach(name => {
    const c = db.courses[name], open = openCourses.has(name);
    const b = document.createElement('button');
    b.className = 'item course' + (name === course && !rid ? ' active' : '') + (name === course ? ' cur' : '');
    b.innerHTML = `<span class="chev">${open ? '▾' : '▸'}</span>${open ? ICON_FOLDER_OPEN : ICON_FOLDER}<span class="n"></span><span class="c"></span>`;
    b.querySelector('.n').textContent = name;
    b.querySelector('.c').textContent = c.rubrics.length;
    b.title = `${name} · ${plural(c.rubrics.length, 'rúbrica', 'rúbricas')}`;
    b.onclick = () => toggleCourse(name);
    b.oncontextmenu = e => { e.preventDefault(); courseMenu(name); };
    box.append(b);
    if (!open) return;
    [...c.rubrics].sort((a, b2) => byName(a.name, b2.name)).forEach(f => {
      const it = document.createElement('button');
      it.className = 'item sub' + (name === course && f.id === rid ? ' active' : '');
      it.innerHTML = `${ICON_RUB}<span class="n"></span><span class="c"></span>`;
      it.querySelector('.n').textContent = f.name;
      const ev = f.students.filter(x => !isBlank(x)).length;
      it.querySelector('.c').textContent = ev === f.students.length ? ev : `${ev}/${f.students.length}`;
      it.title = `${f.name} · ${plural(ev, 'alumno evaluado', 'alumnos evaluados')} de ${f.students.length}`;
      it.onclick = () => selectRubric(name, f.id);
      it.oncontextmenu = e => { e.preventDefault(); selectRubric(name, f.id).then(ok => ok && rubricMenu()); };
      box.append(it);
    });
    const add = document.createElement('button');
    add.className = 'item sub add';
    add.innerHTML = '<svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg><span class="n">Nueva rúbrica</span>';
    add.onclick = () => newRubric(name);
    box.append(add);
  });
  $('#courseActions').classList.toggle('on', !!course);
  $('#cPdf').disabled = !folder(); $('#cTemplate').disabled = !folder();
}
function renderStudents() {
  const box = $('#studentList'); box.innerHTML = '';
  const f = folder();
  $('#stuHead').textContent = f ? f.name : 'Alumnos';
  $('#stuCount').textContent = f ? (f.students.some(isBlank) ? `${f.students.filter(x => !isBlank(x)).length}/${f.students.length}` : f.students.length) : '';
  if (!course) { box.innerHTML = '<div class="empty">Abre un curso y elige una de sus rúbricas.</div>'; return; }
  if (!f) { box.innerHTML = `<div class="empty">El curso <b>${esc(course)}</b> no tiene rúbricas todavía.<br>Crea una con <b>+ Nueva rúbrica</b>.</div>`; return; }
  const q = normName($('#studentSearch').value);
  const list = sortedStudents().filter(s => !q || normName(s.name).includes(q));
  const pend = pendingNames().filter(n => !q || normName(n).includes(q));
  if (!list.length && !pend.length) { box.innerHTML = `<div class="empty">${q ? 'Sin coincidencias.' : 'Aún no hay alumnos evaluados con esta rúbrica.<br>Escribe un nombre en la ficha, evalúa y presiona <b>Guardar</b>.'}</div>`; return; }
  list.forEach(s => {
    const c = calc(s.rubric, s.scores);
    const el = document.createElement('button');
    el.className = 'item' + (d && s.id === d.id ? ' active' : '');
    el.innerHTML = `<span class="n"></span><span class="g"></span><span class="x" role="button" title="Eliminar evaluación">${ICON_X}</span>`;
    el.querySelector('.n').textContent = s.name;
    el.title = s.name + (s.date ? ' · ' + fmtDate(s.date) : '') + (c.miss ? ` · ${c.miss} sin evaluar` : '');
    const g = el.querySelector('.g');
    if (isBlank(s)) { g.textContent = '—'; g.style.color = '#bbb'; el.title = `${s.name} · sin evaluar`; } else { g.textContent = fmtNota(c.nota); g.style.color = notaColor(c.nota); }
    el.onclick = e => { if (e.target.closest('.x')) { deleteStudent(s.id); return; } openStudent(s.id); };
    box.append(el);
  });
  if (pend.length) {
    const h = document.createElement('div'); h.className = 'pend-h'; h.textContent = `Por evaluar (${pend.length})`; box.append(h);
    pend.forEach(n => {
      const el = document.createElement('button');
      el.className = 'item pend' + (d && !d.id && normName(d.name) === normName(n) ? ' active' : '');
      el.innerHTML = '<span class="n"></span><span class="g">—</span>';
      el.querySelector('.n').textContent = n;
      el.title = `Evaluar a ${n} con «${f.name}»`;
      el.onclick = () => newSheet(n);
      box.append(el);
    });
  }
  const act = box.querySelector('.item.active'); if (act) act.scrollIntoView({ block: 'nearest' });
}
function renderBackupHint() {
  const days = db.lastExport ? Math.floor((Date.now() - db.lastExport) / 864e5) : null;
  const total = countEvaluated(db);
  const el = $('#sbBackup');
  el.classList.toggle('warn', total > 0 && (days === null || days >= 14));
  el.textContent = plural(total, 'evaluación', 'evaluaciones') + ' · ' + (days === null ? 'sin respaldo externo' : days === 0 ? 'respaldo exportado hoy' : `último respaldo hace ${plural(days, 'día', 'días')}`);
  el.title = 'Las copias automáticas se guardan en este equipo. Exporta un respaldo a un pendrive o a la nube de vez en cuando.';
}
function updateStatus() {
  const f = folder();
  $('#ctxTitle').textContent = [course || 'Sin curso', ...(f ? [f.name] : []), d.id ? (d.name || 'Alumno') : (d.name.trim() || 'Nueva ficha')].join('  ›  ');
  const st = $('#status');
  st.classList.toggle('dirty', dirty);
  st.textContent = dirty ? '● Cambios sin guardar' : savedAt ? `Guardado a las ${pad(savedAt.getHours())}:${pad(savedAt.getMinutes())}` : (d.id ? 'Sin cambios' : 'Ficha vacía');
}
function renderAll() { renderCourses(); renderStudents(); renderBackupHint(); renderSheet(); updateStatus(); }

/* =========================================================
   DIÁLOGOS Y AVISOS
   ========================================================= */
let dlgResolve = null;
function dialog({ title, html = '', input = null, buttons = [{ label: 'Aceptar', value: true, cls: 'primary' }], wide = false, onOpen }) {
  if (dlgResolve) { $('#dlg').close(); dlgResolve(null); }
  return new Promise(res => {
    const dlg = $('#dlg'); dlg.classList.toggle('wide', wide);
    $('#dlgT').textContent = title; $('#dlgB').innerHTML = html;
    let inp = null;
    const close = v => { if (!dlgResolve) return; dlgResolve = null; dlg.close(); res(inp && v === true ? inp.value.trim() : (v === undefined ? null : v)); };
    dlgResolve = res;
    if (input) { inp = document.createElement('input'); inp.className = 'dlg-in'; inp.value = input.value || ''; inp.placeholder = input.placeholder || ''; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); close(true); } }; $('#dlgB').append(inp); }
    const f = $('#dlgF'); f.innerHTML = '';
    buttons.forEach(b => { const bt = document.createElement('button'); bt.className = 'btn ' + (b.cls || ''); bt.textContent = b.label; bt.onclick = () => close(b.value); f.append(bt); });
    dlg.oncancel = e => { e.preventDefault(); close(null); };
    dlg.showModal();
    if (onOpen) onOpen(close);
    (inp || f.querySelector('.primary') || f.lastElementChild).focus(); if (inp) inp.select();
  });
}
const CANCEL = { label: 'Cancelar', value: null };
let toastTimer;
function toast(msg, { err = false, action = null, ms } = {}) {
  const t = $('#toast'), a = $('#toastAct');
  $('#toastMsg').textContent = msg; t.className = 'show' + (err ? ' err' : '');
  a.hidden = !action;
  if (action) { a.textContent = action.label; a.onclick = () => { t.className = ''; action.run(); }; }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', ms || (err ? 7000 : action ? 6000 : 2600));
}
async function guard() {
  syncFocused();
  if (!dirty) return true;
  const v = await dialog({ title: 'Cambios sin guardar', html: `<p>La ficha${d.name ? ' de <b>' + esc(d.name) + '</b>' : ' actual'} tiene cambios que no se han guardado.</p>`,
    buttons: [CANCEL, { label: 'No guardar', value: 'discard', cls: 'danger' }, { label: 'Guardar', value: 'save', cls: 'primary' }] });
  if (v === 'save') return await saveStudent();
  if (v === 'discard') { setDirty(false); return true; }
  return false;
}

/* =========================================================
   CURSOS Y ALUMNOS
   ========================================================= */
async function toggleCourse(name) {
  if (openCourses.has(name) && name === course) { openCourses.delete(name); renderCourses(); return; }
  openCourses.add(name);
  if (name !== course) {
    const c = db.courses[name];
    const first = c.rubrics.length ? (c.rubrics.find(f => f.id === c.lastRid) || [...c.rubrics].sort((a, b) => byName(a.name, b.name))[0]).id : null;
    if (!(await selectRubric(name, first))) { openCourses.delete(name); renderCourses(); }
  } else renderCourses();
}
async function selectRubric(name, id) {
  if (name === course && id === rid) return true;
  if (!(await guard())) return false;
  course = name; rid = id; openCourses.add(name);
  if (id && db.courses[name]) db.courses[name].lastRid = id;
  db.ui.course = course; db.ui.rid = rid;
  d = freshDraft(); savedAt = null; curRow = 0; bulkSel.clear();
  setDirty(false);
  $('#studentSearch').value = '';
  renderAll();
  return true;
}
async function newCourse() {
  const n = await dialog({ title: 'Nuevo curso', html: '<p>Nombre del curso, por ejemplo «3° A» o «1° Medio». Dentro podrás crear las rúbricas.</p>', input: { placeholder: 'Nombre del curso' }, buttons: [CANCEL, { label: 'Crear', value: true, cls: 'primary' }] });
  if (!n) return;
  if (db.courses[n]) return toast('Ya existe un curso con ese nombre', { err: true });
  db.courses[n] = { rubrics: [], roster: [] };
  if (await persist()) { await selectRubric(n, null); await rosterDlg(n); newRubric(n); }
}
async function courseMenu(name = course) {
  if (!name) return toast('Primero elige un curso');
  const c = db.courses[name];
  const v = await dialog({ title: `Curso ${name}`, html: `<p>${plural(c.rubrics.length, 'rúbrica', 'rúbricas')} · ${plural(c.rubrics.reduce((a, f) => a + f.students.length, 0), 'evaluación', 'evaluaciones')}.</p>`,
    buttons: [CANCEL, { label: 'Eliminar curso', value: 'del', cls: 'danger' }, { label: 'Renombrar', value: 'ren' }, { label: 'Lista de alumnos', value: 'roster' }, { label: 'Nueva rúbrica', value: 'new', cls: 'primary' }] });
  if (v === 'ren') renameCourse(name); else if (v === 'del') deleteCourse(name); else if (v === 'new') newRubric(name); else if (v === 'roster') rosterDlg(name);
}
async function rosterDlg(name = course) {
  if (!name || !db.courses[name]) return toast('Primero elige un curso');
  const c = db.courses[name];
  const current = [...roster(c).values()].sort(byStudent);
  let text = current.join('\n');
  const ok = await dialog({ title: `Lista de alumnos de ${name}`, wide: true,
    html: `<p>Un nombre por línea. Puedes copiar la columna de nombres desde Excel o Word y pegarla aquí (Ctrl+V). Cada rúbrica del curso tendrá una ficha con cada nombre.</p><textarea id="rosterTa" class="dlg-ta" spellcheck="false" placeholder="Abril Contreras&#10;Agustina Le Roy&#10;Ámbar Contreras">${esc(text)}</textarea><p id="rosterCount" style="color:var(--muted);font-size:12.5px"></p>`,
    buttons: [{ label: 'Más tarde', value: null }, { label: 'Guardar lista', value: true, cls: 'primary' }],
    onOpen: () => {
      const ta = $('#rosterTa'), cnt = () => { $('#rosterCount').textContent = plural(cleanRoster(ta.value).length, 'alumno', 'alumnos'); };
      ta.oninput = () => { text = ta.value; cnt(); }; cnt(); setTimeout(() => ta.focus(), 50);
    } });
  if (!ok) return;
  c.roster = cleanRoster(text);
  const listed = new Set(c.roster.map(normName));
  c.hidden = (c.hidden || []).filter(k => !listed.has(k));
  c.rubrics.forEach(f => { f.excluded = (f.excluded || []).filter(k => !listed.has(k)); });
  let added = 0; c.rubrics.forEach(f => { added += fillFolder(f, c); });
  await persist(); renderCourses(); renderStudents();
  toast(`Lista guardada: ${plural(c.roster.length, 'alumno', 'alumnos')}${added ? ` · ${plural(added, 'ficha nueva', 'fichas nuevas')} en las rúbricas` : ''}`);
}
async function renameCourse(name = course) {
  if (!name) return toast('Primero elige un curso');
  const n = await dialog({ title: 'Renombrar curso', input: { value: name }, buttons: [CANCEL, { label: 'Renombrar', value: true, cls: 'primary' }] });
  if (!n || n === name) return;
  if (db.courses[n]) return toast('Ya existe un curso con ese nombre', { err: true });
  db.courses[n] = db.courses[name]; delete db.courses[name];
  if (openCourses.delete(name)) openCourses.add(n);
  if (course === name) course = n;
  fixSelection(); await persist(); renderAll(); toast('Curso renombrado');
}
async function deleteCourse(name = course) {
  if (!name) return toast('Primero elige un curso');
  const c = db.courses[name], n = c.rubrics.reduce((a, f) => a + f.students.length, 0);
  const ok = await dialog({ title: '¿Eliminar el curso completo?', html: `<p>Se borrará <b>${esc(name)}</b> con ${plural(c.rubrics.length, 'rúbrica', 'rúbricas')} y ${plural(n, 'evaluación', 'evaluaciones')}.</p><p>Antes se guarda una copia automática (menú ⋯ → Copias automáticas).</p>`, buttons: [CANCEL, { label: 'Eliminar', value: true, cls: 'danger fill' }] });
  if (!ok) return;
  if (name === course && !(await guard())) return;
  await api.snapshot('antes-de-eliminar-curso');
  delete db.courses[name]; openCourses.delete(name);
  if (name === course) { course = null; rid = null; d = freshDraft(); setDirty(false); }
  fixSelection(); await persist(); renderAll(); toast('Curso eliminado');
}
function rubricOptions(selected) {
  const opts = ['<option value="">Rúbrica en blanco</option>'];
  Object.keys(db.courses).sort(byName).forEach(cn => [...db.courses[cn].rubrics].sort((a, b) => byName(a.name, b.name)).forEach(f =>
    opts.push(`<option value="${esc(f.id)}"${f.id === selected ? ' selected' : ''}>Copiar «${esc(f.name)}» de ${esc(cn)}</option>`)));
  return opts.join('');
}
async function newRubric(name = course) {
  if (!name) return toast('Primero elige un curso');
  let src = '';
  const n = await dialog({ title: `Nueva rúbrica en ${name}`, html: `<p>Ponle un nombre, por ejemplo «Salto largo» o «Test de Cooper».</p><label style="display:block;margin-top:10px;font-size:12px;color:var(--muted)">Partir de</label><select id="srcSel" class="dlg-in" style="border-bottom-width:1px">${rubricOptions('')}</select>`,
    input: { placeholder: 'Nombre de la rúbrica' }, buttons: [CANCEL, { label: 'Crear', value: true, cls: 'primary' }],
    onOpen: () => { $('#srcSel').onchange = e => { src = e.target.value; }; } });
  if (!n) return;
  const c = db.courses[name];
  if (c.rubrics.some(f => normName(f.name) === normName(n))) return toast('Ese curso ya tiene una rúbrica con ese nombre', { err: true });
  const from = src ? allFolders().find(f => f.id === src) : null;
  const template = from ? clone(from.template) : defaultRubric();
  if (!from || normName(rubricName(template)) === normName(from.name)) template.title = blk(esc(n.toUpperCase()));
  const f = { id: uid(), name: n, orient: from ? from.orient : 'portrait', template: normRubric(template), students: [] };
  c.rubrics.push(f);
  const added = fillFolder(f, c);
  if (!(await persist())) return;
  if (await selectRubric(name, f.id)) {
    const first = sortedStudents()[0];
    if (first) await openStudent(first.id);
    toast(`Rúbrica «${n}» creada${added ? ` con ${plural(added, 'alumno', 'alumnos')} listos para evaluar` : ''}${from ? '' : ' · arma la tabla con «Editar rúbrica» o ⋯ → «Copiar tabla desde Word»'}`, { ms: 6000 });
    if (!added) setTimeout(() => toast('Este curso aún no tiene lista de alumnos. Pégala en ⋯ → «Lista de alumnos del curso» y se crearán las fichas.', { ms: 8000, action: { label: 'Pegar lista', run: () => rosterDlg() } }), 6200);
  }
}
async function rubricMenu() {
  const f = folder(); if (!f) return toast('Primero elige una rúbrica');
  const v = await dialog({ title: `Rúbrica «${f.name}»`, html: `<p>${esc(course)} · ${plural(f.students.filter(s => !isBlank(s)).length, 'alumno evaluado', 'alumnos evaluados')} de ${f.students.length}.</p><p><b>Agregar alumnos del curso</b> crea las fichas con nombre de los alumnos que todavía no están en esta rúbrica.</p>
    <p><b>Aplicar a todos</b> copia los textos y puntajes de la rúbrica que ves en pantalla a todos los alumnos de esta carpeta, sin cambiar los niveles que les marcaste.</p>`,
    buttons: [CANCEL, { label: 'Eliminar', value: 'del', cls: 'danger' }, { label: 'Renombrar', value: 'ren' }, { label: 'Copiar a otro curso', value: 'copy' }, { label: 'Agregar alumnos del curso', value: 'fill' }, { label: 'Aplicar a todos', value: 'apply', cls: 'primary' }] });
  if (v === 'fill') {
    const n = fillFolder(f);
    if (!n) return toast(roster().size ? 'Todos los alumnos del curso ya tienen ficha en esta rúbrica' : 'El curso no tiene lista de alumnos', { action: roster().size ? null : { label: 'Pegar lista', run: () => rosterDlg() } });
    await persist(); renderCourses(); renderStudents(); toast(`Se agregaron ${plural(n, 'ficha', 'fichas')} con nombre`); return;
  }
  if (v === 'ren') {
    const n = await dialog({ title: 'Renombrar rúbrica', input: { value: f.name }, buttons: [CANCEL, { label: 'Renombrar', value: true, cls: 'primary' }] });
    if (!n || n === f.name) return;
    if (curCourse().rubrics.some(x => x !== f && normName(x.name) === normName(n))) return toast('Ya hay una rúbrica con ese nombre en el curso', { err: true });
    f.name = n; await persist(); renderAll(); toast('Rúbrica renombrada');
  } else if (v === 'copy') {
    const others = Object.keys(db.courses).filter(k => k !== course).sort(byName);
    if (!others.length) return toast('Crea primero otro curso', { err: true });
    let target = others[0];
    const ok = await dialog({ title: `Copiar «${f.name}» a otro curso`, html: `<p>Se copia la rúbrica (sin alumnos) para usarla en otro curso.</p><select id="tgtSel" class="dlg-in" style="border-bottom-width:1px">${others.map(k => `<option>${esc(k)}</option>`).join('')}</select>`,
      buttons: [CANCEL, { label: 'Copiar', value: true, cls: 'primary' }], onOpen: () => { $('#tgtSel').onchange = e => { target = e.target.value; }; } });
    if (!ok) return;
    syncFocused();
    const tc = db.courses[target];
    let nm = f.name; while (tc.rubrics.some(x => normName(x.name) === normName(nm))) nm += ' (copia)';
    tc.rubrics.push({ id: uid(), name: nm, orient: d.orient, template: normRubric(clone(d.rubric)), students: [] });
    await persist(); openCourses.add(target); renderCourses();
    toast(`Copiada a ${target}`, { action: { label: 'Ir', run: () => selectRubric(target, tc.rubrics[tc.rubrics.length - 1].id) } });
  } else if (v === 'apply') applyToAll();
  else if (v === 'del') {
    const ok = await dialog({ title: '¿Eliminar la rúbrica?', html: `<p>Se borrará la carpeta <b>${esc(f.name)}</b> de ${esc(course)} con ${plural(f.students.length, 'evaluación', 'evaluaciones')}.</p><p>Antes se guarda una copia automática.</p>`, buttons: [CANCEL, { label: 'Eliminar', value: true, cls: 'danger fill' }] });
    if (!ok) return;
    await api.snapshot('antes-de-eliminar-rubrica');
    const c = curCourse(); c.rubrics = c.rubrics.filter(x => x !== f);
    rid = null; fixSelection(); d = freshDraft(); setDirty(false); await persist(); renderAll(); toast('Rúbrica eliminada');
  }
}
async function applyToAll() {
  syncFocused();
  const f = folder(); if (!f) return;
  const r = d.rubric, same = s => s.rubric.rows.length === r.rows.length && s.rubric.levels.length === r.levels.length;
  const fit = f.students.filter(same), skip = f.students.length - fit.length;
  const ok = await dialog({ title: 'Aplicar la rúbrica a todos', html: `<p>Se actualizarán ${plural(fit.length, 'alumno', 'alumnos')} de «${esc(f.name)}» con los textos y puntajes de la rúbrica en pantalla. Sus niveles marcados se mantienen, pero la nota puede cambiar si cambiaste puntajes.</p>${skip ? `<p>${plural(skip, 'alumno tiene', 'alumnos tienen')} otra cantidad de criterios o niveles y no se tocarán.</p>` : ''}`, buttons: [CANCEL, { label: 'Aplicar', value: true, cls: 'primary' }] });
  if (!ok) return;
  await api.snapshot('antes-de-aplicar-rubrica');
  fit.forEach(s => { s.rubric = normRubric(clone(r)); s.orient = d.orient; s.updatedAt = Date.now(); });
  f.template = normRubric(clone(r)); f.orient = d.orient;
  if (d.id) { const me = f.students.find(s => s.id === d.id); if (me && same(me)) { d.rubric = clone(me.rubric); } }
  await persist(); renderStudents(); toast(`Rúbrica aplicada a ${plural(fit.length, 'alumno', 'alumnos')}`);
}
async function saveStudent() {
  syncFocused();
  const f = folder();
  if (!f) {
    toast(course ? 'Crea o elige una rúbrica dentro del curso (+ Nueva rúbrica)' : 'Primero abre un curso y elige una rúbrica', { err: true });
    document.body.classList.remove('side-hidden'); return false;
  }
  const name = d.name.trim().replace(/\s+/g, ' ');
  if (!name) { toast('Escribe el nombre del alumno', { err: true }); $('#fName').focus(); return false; }
  const twin = f.students.find(s => s.id !== d.id && normName(s.name) === normName(name));
  if (twin) {
    const v = await dialog({ title: 'Nombre repetido', html: `<p>Ya existe una evaluación de <b>${esc(twin.name)}</b> en «${esc(f.name)}».</p>`, buttons: [CANCEL, { label: 'Reemplazar la existente', value: 'rep', cls: 'danger' }, { label: 'Guardar como otra', value: 'new', cls: 'primary' }] });
    if (!v) return false;
    if (v === 'rep') { f.students = f.students.filter(s => s.id !== twin.id); d.id = d.id || twin.id; }
  }
  const stu = normStudent({ ...clone(d), id: d.id || uid(), name, updatedAt: Date.now() });
  const idx = f.students.findIndex(s => s.id === stu.id);
  if (idx > -1) f.students[idx] = stu; else f.students.push(stu);
  f.template = normRubric(clone(stu.rubric)); f.orient = stu.orient;
  if (!(await persist())) return false;
  d = clone(stu); savedAt = new Date(); setDirty(false);
  renderCourses(); renderStudents(); renderSheet(); updateStatus(); renderBackupHint();
  const miss = stu.scores.filter(s => s == null).length;
  toast(`Guardado: ${stu.name}${miss ? ` · ${plural(miss, 'criterio', 'criterios')} sin evaluar` : ''}`);
  return true;
}
async function saveAndNext() {
  const wasNew = !d.id;
  const ids = sortedStudents().map(s => s.id);
  const pos = ids.indexOf(d.id);
  if (!(await saveStudent())) return;
  if (!wasNew && pos > -1 && pos < ids.length - 1) { await openStudent(ids[pos + 1]); return; }
  const pend = pendingNames();
  await newSheet(pend[0] || '');
}
async function openStudent(id) {
  if (d.id === id && !dirty) return;
  if (!(await guard())) return;
  const s = folder() && folder().students.find(x => x.id === id); if (!s) return;
  d = clone(s);
  if (isBlank(s)) { const r = normRubric(clone(folder().template)); d.rubric = r; d.scores = r.rows.map(() => null); d.orient = folder().orient; }
  savedAt = null; curRow = 0; bulkSel.clear(); setDirty(false);
  renderSheet(); renderStudents(); updateStatus();
}
async function stepStudent(dir) {
  const ids = sortedStudents().map(s => s.id);
  if (!ids.length) return;
  const pos = ids.indexOf(d.id);
  const next = pos === -1 ? (dir > 0 ? 0 : ids.length - 1) : pos + dir;
  if (next >= 0 && next < ids.length) openStudent(ids[next]);
}
async function deleteStudent(id) {
  const f = folder(), c = curCourse(); const s = f && f.students.find(x => x.id === id); if (!s) return;
  const k = normName(s.name);
  const others = c.rubrics.filter(x => x !== f && x.students.some(y => normName(y.name) === k && !isBlank(y))).length;
  const v = await dialog({ title: `¿Quitar a ${s.name}?`, html: `<p><b>Solo de esta rúbrica</b>: se borra su ficha de «${esc(f.name)}» y no vuelve a aparecer aquí.</p>
    <p><b>De todo el curso</b>: también sale de la lista de ${esc(course)} y se borran sus fichas sin evaluar en las demás rúbricas, por ejemplo si se cambió de colegio.${others ? ` Sus ${plural(others, 'evaluación hecha en otra rúbrica se conserva', 'evaluaciones hechas en otras rúbricas se conservan')}.` : ''}</p>`,
    buttons: [CANCEL, { label: 'Quitar de todo el curso', value: 'course', cls: 'danger' }, { label: 'Quitar solo de esta rúbrica', value: 'one', cls: 'danger fill' }] });
  if (!v) return;
  const before = clone(c);
  f.students = f.students.filter(x => x.id !== id);
  f.excluded = [...new Set([...(f.excluded || []), k])];
  if (v === 'course') {
    c.roster = (c.roster || []).filter(n => normName(n) !== k);
    c.hidden = [...new Set([...(c.hidden || []), k])];
    c.rubrics.forEach(x => { x.students = x.students.filter(y => !(normName(y.name) === k && isBlank(y))); });
  }
  await persist();
  // Si era la ficha abierta, se pasa a la siguiente (no queda en pantalla para volver a guardarse)
  if (d.id === id || (!d.id && normName(d.name) === k)) {
    const next = sortedStudents()[0];
    if (next) { d = clone(next); if (isBlank(next)) { const r = normRubric(clone(f.template)); d.rubric = r; d.scores = r.rows.map(() => null); } }
    else d = freshDraft();
    savedAt = null; curRow = 0; setDirty(false); renderSheet();
  }
  renderCourses(); renderStudents(); updateStatus(); renderBackupHint();
  toast(v === 'course' ? `${s.name} salió del curso ${course}` : `Se quitó a ${s.name} de «${f.name}»`, { action: { label: 'Deshacer', run: async () => {
    const cn = Object.keys(db.courses).find(n => db.courses[n] === c);
    if (!cn) return;
    db.courses[cn] = normDB({ version: 4, courses: { x: before } }).courses.x;
    if (before.lastRid) db.courses[cn].lastRid = before.lastRid;
    await persist(); fixSelection(); renderCourses(); renderStudents(); renderBackupHint(); toast('Se deshizo el cambio');
  } } });
}
async function newSheet(name) {
  if (!(await guard())) return;
  d = freshDraft(); d.name = typeof name === 'string' ? name : '';
  savedAt = null; curRow = 0; bulkSel.clear(); setDirty(false);
  renderSheet(); renderStudents(); updateStatus();
  if (d.name) { if (document.activeElement) document.activeElement.blur(); refreshTotals(); } else $('#fName').focus();
}
async function courseTemplate() { rubricMenu(); }

/* ---------- resumen, PDF, impresión ---------- */
async function courseSummary() {
  const c = curCourse(); if (!c) return toast('Primero elige un curso');
  const folders = [...c.rubrics].filter(f => f.students.some(s => !isBlank(s))).sort((a, b) => byName(a.name, b.name));
  if (!folders.length) return toast('El curso no tiene alumnos evaluados');
  const names = [...roster().entries()].sort((a, b) => byStudent(a[1], b[1]));
  const cell = (f, k) => { const s = f.students.filter(x => normName(x.name) === k && !isBlank(x)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0]; return s ? { s, n: round1(calc(s.rubric, s.scores).nota) } : null; };
  const rows = names.map(([k, label]) => { const cells = folders.map(f => cell(f, k)); const got = cells.filter(Boolean); return { label, cells, avg: got.length ? got.reduce((a, x) => a + x.n, 0) / got.length : null }; });
  const colAvg = folders.map((f, j) => { const v = rows.map(r => r.cells[j]).filter(Boolean); return v.length ? v.reduce((a, x) => a + x.n, 0) / v.length : null; });
  const valid = rows.filter(r => r.avg != null), total = valid.length ? valid.reduce((a, r) => a + round1(r.avg), 0) / valid.length : null;
  const nc = n => n == null ? '<td class="r" style="color:#bbb">—</td>' : `<td class="r" style="font-weight:700;color:${notaColor(n)}">${fmtNota(n)}</td>`;
  const html = `<p>${plural(names.length, 'alumno', 'alumnos')} · ${plural(folders.length, 'rúbrica', 'rúbricas')} · promedio del curso <b>${total == null ? '—' : fmtNota(total)}</b>. Doble clic en una nota para abrir la ficha.</p>
    <div style="overflow:auto"><table class="sum"><thead><tr><th>N°</th><th>Alumno</th>${folders.map(f => `<th class="r">${esc(f.name)}</th>`).join('')}<th class="r">Promedio</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.label)}</td>${r.cells.map((x, j) => x ? `<td class="r" data-rid="${esc(folders[j].id)}" data-id="${esc(x.s.id)}" style="cursor:pointer;font-weight:600;color:${notaColor(x.n)}">${fmtNota(x.n)}</td>` : '<td class="r" style="color:#bbb">—</td>').join('')}${nc(r.avg == null ? null : round1(r.avg))}</tr>`).join('')}
    </tbody><tfoot><tr><td></td><td>Promedio</td>${colAvg.map(a => `<td class="r">${a == null ? '—' : fmtNota(a)}</td>`).join('')}<td class="r">${total == null ? '—' : fmtNota(total)}</td></tr></tfoot></table></div>`;
  const v = await dialog({ title: `Notas de ${course}`, html, wide: true, buttons: [{ label: 'Cerrar', value: null }, { label: 'Guardar para Excel (CSV)', value: 'csv', cls: 'primary' }],
    onOpen: close => $('#dlgB').querySelectorAll('td[data-id]').forEach(td => td.ondblclick = async () => { close(null); if (await selectRubric(course, td.dataset.rid)) openStudent(td.dataset.id); }) });
  if (v === 'csv') {
    const q = x => `"${String(x).replace(/"/g, '""')}"`;
    const csv = [['N°', 'Alumno', ...folders.map(f => q(f.name)), 'Promedio'].join(';'),
      ...rows.map((r, i) => [i + 1, q(r.label), ...r.cells.map(x => x ? fmtNota(x.n) : ''), r.avg == null ? '' : fmtNota(round1(r.avg))].join(';'))].join('\r\n');
    const p = await api.saveCsv(csv, `Notas ${course}`);
    if (p) toast('Notas guardadas', { action: openAct('Abrir', () => api.openPath(p)) });
  }
}
async function busy(msg, fn) {
  document.body.style.cursor = 'progress'; toast(msg, { ms: 60000 });
  try { return await fn(); } catch (e) { toast('Error: ' + e.message, { err: true }); return null; }
  finally { document.body.style.cursor = ''; }
}
async function pdfCurrent() {
  syncFocused();
  const name = (d.name.trim() || 'Ficha') + (course ? ` - ${course}` : '');
  const p = await busy(WEB ? 'En la ventana de impresión elige «Guardar como PDF»' : 'Generando PDF…', () => api.savePdf(docHTML([d], name), name));
  if (p) toast('PDF guardado', { action: openAct('Abrir', () => api.openPath(p)) }); else $('#toast').className = '';
}
async function printCurrent() { syncFocused(); await busy('Abriendo impresión…', () => api.print(docHTML([d], d.name || 'Ficha'))); $('#toast').className = ''; }
async function coursePdf(mode) {
  const f = folder(); if (!f) return toast('Primero elige una rúbrica');
  const list = sortedStudents().filter(s => !isBlank(s));
  if (!list.length) return toast('Esta rúbrica no tiene alumnos evaluados');
  const title = `${course} - ${f.name}`;
  if (!mode && WEB) mode = 'one';
  if (!mode) {
    mode = await dialog({ title: `PDF de «${f.name}»`, html: `<p>${plural(list.length, 'evaluación', 'evaluaciones')} de ${esc(course)}. ¿Cómo quieres guardarlas?</p>`, buttons: [CANCEL, { label: 'Un PDF por alumno', value: 'folder' }, { label: 'Un solo PDF', value: 'one', cls: 'primary' }] });
    if (!mode) return;
  }
  if (mode === 'print') { await busy('Abriendo impresión…', () => api.print(docHTML(list, title))); $('#toast').className = ''; return; }
  const p = mode === 'one'
    ? await busy(WEB ? 'En la ventana de impresión elige «Guardar como PDF»' : 'Generando PDF…', () => api.savePdf(docHTML(list, title), title))
    : await busy(`Generando ${list.length} PDF…`, () => api.savePdfFolder(list.map(s => ({ name: s.name, html: docHTML([s], s.name) })), title));
  if (p) toast(mode === 'one' ? 'PDF guardado' : `${list.length} PDF guardados`, { action: openAct('Abrir', () => api.openPath(p)) }); else $('#toast').className = '';
}

/* ---------- respaldo y copias ---------- */
async function exportDB() {
  db.lastExport = Date.now();
  const p = await api.exportBackup(JSON.stringify(db, null, 1), `Respaldo Rubricas ${today()}.json`);
  if (!p) { db.lastExport = null; return; }
  await persist(); toast(WEB ? 'Respaldo descargado en tu carpeta Descargas' : 'Respaldo exportado', { action: openAct('Ver carpeta', () => api.showInFolder(p)) });
}
async function importDB() {
  let text;
  try { text = await api.importBackup(); } catch (e) { return toast('No se pudo abrir: ' + e.message, { err: true }); }
  if (!text) return;
  let incoming;
  try { incoming = normDB(JSON.parse(text)); } catch (e) { return toast('El archivo no es un respaldo válido: ' + e.message, { err: true }); }
  const nC = Object.keys(incoming.courses).length, nS = countStudents(incoming);
  const hasData = countStudents(db) > 0;
  const v = hasData ? await dialog({ title: 'Importar respaldo', html: `<p>El archivo trae ${plural(nC, 'curso', 'cursos')} y ${plural(nS, 'evaluación', 'evaluaciones')}.</p><p><b>Combinar</b> agrega lo nuevo y actualiza las evaluaciones repetidas. <b>Reemplazar</b> deja solo lo del archivo. En ambos casos antes se guarda una copia automática.</p>`,
    buttons: [CANCEL, { label: 'Reemplazar todo', value: 'rep', cls: 'danger' }, { label: 'Combinar', value: 'merge', cls: 'primary' }] }) : 'rep';
  if (!v) return;
  if (!(await guard())) return;
  await api.snapshot('antes-de-importar');
  if (v === 'rep') { incoming.lastExport = db.lastExport; incoming.ui = db.ui; db = incoming; }
  else Object.entries(incoming.courses).forEach(([name, c]) => {
    const cur = db.courses[name] || (db.courses[name] = { rubrics: [] });
    c.rubrics.forEach(f => {
      const mine = cur.rubrics.find(x => x.id === f.id) || cur.rubrics.find(x => normName(x.name) === normName(f.name));
      if (!mine) { cur.rubrics.push(f); return; }
      f.students.forEach(s => { const i = mine.students.findIndex(x => x.id === s.id); if (i > -1) mine.students[i] = s; else mine.students.push(s); });
      mine.template = f.template;
    });
  });
  if (!course || !db.courses[course]) course = Object.keys(db.courses).sort(byName).find(k => db.courses[k].rubrics.some(f => f.students.length)) || null;
  fixSelection();
  d = freshDraft(); setDirty(false); await persist(); renderAll();
  toast(`Importado: ${plural(nS, 'evaluación', 'evaluaciones')}`);
}
async function showSnaps() {
  const list = await api.listBackups();
  if (!list.length) return dialog({ title: 'Copias automáticas', html: '<p>Aún no hay copias. Se crea una cada día que usas el programa y otra antes de importar o eliminar un curso.</p>', buttons: [{ label: 'Cerrar', value: null, cls: 'primary' }] });
  const html = '<p>Copias guardadas en este equipo (se conservan las últimas 30). Restaurar reemplaza los datos actuales; antes se guarda otra copia.</p>' + list.map((s, i) => {
    const dt = new Date(s.mtime);
    const label = s.name.replace(/_\d{4}-\d{2}-\d{2}.*$/, '').replace(/-/g, ' ');
    return `<div class="snap"><span><b>${pad(dt.getDate())}-${pad(dt.getMonth() + 1)}-${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}</b> · ${esc(label)} · ${Math.max(1, Math.round(s.size / 1024))} KB</span><button class="btn" data-snap="${i}">Restaurar</button></div>`;
  }).join('');
  const v = await dialog({ title: 'Copias automáticas', html, wide: true, buttons: [{ label: 'Cerrar', value: null, cls: 'primary' }],
    onOpen: close => $('#dlgB').querySelectorAll('[data-snap]').forEach(b => b.onclick = () => close('snap:' + b.dataset.snap)) });
  if (v && v.startsWith('snap:')) restoreSnap(list[+v.slice(5)].name);
}
async function restoreSnap(name) {
  if (!(await guard())) return;
  let data;
  try { data = normDB(JSON.parse(await api.readBackup(name))); } catch (e) { return toast('La copia no se pudo leer', { err: true }); }
  await api.snapshot('antes-de-restaurar');
  data.lastExport = db.lastExport; data.ui = db.ui; db = data;
  fixSelection(); await persist();
  d = freshDraft(); setDirty(false); renderAll(); toast('Copia restaurada');
}

/* ---------- escala y atajos ---------- */
async function settingsDlg() {
  const s = db.settings;
  let snap = { ...s };
  const html = `<p>Escala con la que se calcula la nota a partir del puntaje.</p><div class="dlg-grid">
    <label for="sE">Exigencia (%)</label><input id="sE" type="number" min="1" max="100" value="${s.exig}">
    <label for="sMin">Nota mínima</label><input id="sMin" type="number" step="0.1" value="${s.min}">
    <label for="sA">Nota de aprobación</label><input id="sA" type="number" step="0.1" value="${s.aprob}">
    <label for="sMax">Nota máxima</label><input id="sMax" type="number" step="0.1" value="${s.max}"></div>`;
  const v = await dialog({ title: 'Escala de notas', html, buttons: [CANCEL, { label: 'Restablecer 60% · 1 a 7', value: 'def' }, { label: 'Aplicar', value: 'ok', cls: 'primary' }],
    onOpen: () => $('#dlgB').querySelectorAll('input').forEach(i => i.addEventListener('input', () => { snap = { exig: num($('#sE').value), min: num($('#sMin').value), aprob: num($('#sA').value), max: num($('#sMax').value) }; })) });
  if (v === 'def') db.settings = defaultSettings();
  else if (v === 'ok') {
    const n = normSettings(snap);
    if (JSON.stringify(n) !== JSON.stringify(snap)) return toast('Valores no válidos: exigencia entre 1 y 100, y mínima < aprobación < máxima', { err: true });
    db.settings = n;
  } else return;
  await persist(); renderAll(); toast('Escala actualizada');
}
function shortcuts() {
  const k = (keys, what) => `<tr><td>${keys.split('+').map(x => `<kbd>${x}</kbd>`).join(' + ')}</td><td>${what}</td></tr>`;
  dialog({ title: 'Atajos de teclado', wide: true, buttons: [{ label: 'Cerrar', value: null, cls: 'primary' }], html: `<table class="keys">
    ${k('1…9', 'Elegir el nivel del criterio marcado y pasar al siguiente')}
    ${k('0', 'Borrar la elección del criterio marcado')}
    ${k('↑', 'Criterio anterior')}${k('↓', 'Criterio siguiente')}${k('←', 'Nivel anterior')}${k('→', 'Nivel siguiente')}
    ${k('Ctrl+N', 'Nueva ficha (luego escribe el nombre y presiona Enter)')}
    ${k('Ctrl+S', 'Guardar alumno')}${k('Ctrl+Enter', 'Guardar y pasar al siguiente alumno')}
    ${k('Alt+↑', 'Alumno anterior')}${k('Alt+↓', 'Alumno siguiente')}
    ${k('Ctrl+E', 'Editar o terminar de editar la rúbrica')}${k('Ctrl+F', 'Buscar alumno')}${k('Ctrl+R', 'Notas del curso')}
    ${k('Ctrl+P', 'Imprimir')}${k('Ctrl+Mayús+P', 'Exportar PDF')}${k('Ctrl+B', 'Mostrar u ocultar el panel')}
    ${k('Ctrl+rueda', 'Acercar o alejar la hoja')}</table>` });
}

/* =========================================================
   EDICIÓN DE LA RÚBRICA
   ========================================================= */
function syncFocused() {
  const el = document.activeElement && document.activeElement.closest && document.activeElement.closest('.ed[data-k]');
  if (el) { const b = getBlk(el.dataset.k); if (b) b.html = el.innerHTML; }
}
function structural(fn) { syncFocused(); fn(d.rubric); bulkSel.clear(); markDirty(); renderSheet(); }
const remap = f => { d.scores = d.scores.map(s => s == null ? null : f(s)); };
const ops = {
  addRow: () => structural(r => { const last = r.rows[r.rows.length - 1]; r.rows.push(newRow(r.levels.length, 'Nuevo criterio', last && last.pts)); d.scores.push(null); }),
  addLv: () => structural(r => { r.levels.push(blk('Nuevo nivel')); r.rows.forEach(row => { row.pts.push((row.pts.length ? Math.max(...row.pts) : -1) + 1); row.desc.push(blk('...')); }); }),
  rwDel: i => { if (d.rubric.rows.length <= 1) return toast('La rúbrica necesita al menos un criterio'); structural(r => { r.rows.splice(i, 1); d.scores.splice(i, 1); }); },
  rwDup: i => structural(r => { r.rows.splice(i + 1, 0, clone(r.rows[i])); d.scores.splice(i + 1, 0, null); }),
  rwU: i => { if (i > 0) structural(r => { [r.rows[i - 1], r.rows[i]] = [r.rows[i], r.rows[i - 1]]; [d.scores[i - 1], d.scores[i]] = [d.scores[i], d.scores[i - 1]]; }); },
  rwD: i => { if (i < d.rubric.rows.length - 1) ops.rwU(i + 1); },
  lvDel: async i => {
    if (d.rubric.levels.length <= 1) return toast('La rúbrica necesita al menos un nivel');
    const ok = await dialog({ title: 'Eliminar nivel', html: `<p>Se eliminará la columna «${esc(plainText(d.rubric.levels[i].html))}» con sus descripciones y puntajes.</p>`, buttons: [CANCEL, { label: 'Eliminar', value: true, cls: 'danger fill' }] });
    if (ok) structural(r => { r.levels.splice(i, 1); r.rows.forEach(row => { row.pts.splice(i, 1); row.desc.splice(i, 1); }); remap(s => s === i ? null : s > i ? s - 1 : s); });
  },
  lvL: i => { if (i > 0) structural(r => { const sw = a => { [a[i - 1], a[i]] = [a[i], a[i - 1]]; }; sw(r.levels); r.rows.forEach(row => { sw(row.pts); sw(row.desc); }); remap(s => s === i ? i - 1 : s === i - 1 ? i : s); }); },
  lvR: i => { if (i < d.rubric.levels.length - 1) ops.lvL(i + 1); }
};
function toggleEdit() {
  syncFocused(); editing = !editing; bulk = false; bulkSel.clear();
  $('#bBulk').classList.remove('on'); updateHint(); renderSheet();
}
function updateHint() { $('#fmtHint').textContent = bulk ? `${plural(bulkSel.size, 'celda marcada', 'celdas marcadas')} · clic para marcar o desmarcar · Esc para salir` : 'Clic en una celda y aplica formato · selecciona texto para negrita parcial'; }
function applyFmt(cmd, val) {
  if (!editing) return;
  const sel = getSelection();
  const inEd = sel.rangeCount && !sel.isCollapsed && sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode).closest('.ed[data-k]');
  if (!bulk && inEd && ['bold', 'italic', 'underline'].includes(cmd)) { document.execCommand(cmd); syncFocused(); markDirty(); return; }
  const keys = bulk && bulkSel.size ? [...bulkSel] : (lastKey ? [lastKey] : []);
  if (!keys.length) return toast(bulk ? 'Marca una o más celdas primero' : 'Haz clic dentro de una celda primero');
  syncFocused();
  const flip = { bold: ['font-weight', 'bold', 'normal'], italic: ['font-style', 'italic', 'normal'], underline: ['text-decoration-line', 'underline', 'none'] };
  keys.forEach(k => {
    const b = getBlk(k); if (!b) return;
    cssBox.style.cssText = b.style;
    if (flip[cmd]) { const [p, on, off] = flip[cmd]; const cur = cssBox.style.getPropertyValue(p); cssBox.style.setProperty(p, cur === on || (p === 'font-weight' && cur === '700') ? off : on); }
    else if (cmd === 'align') cssBox.style.textAlign = val;
    else if (cmd === 'size') cssBox.style.fontSize = val;
    else if (cmd === 'lh') cssBox.style.lineHeight = val;
    else if (cmd === 'clear') { cssBox.style.cssText = ''; b.html = cleanHTML(b.html).replace(/<\/?(b|strong|i|em|u|font|span)(\s[^>]*)?>/gi, ''); }
    b.style = cleanStyle(cssBox.style.cssText);
  });
  markDirty(); renderSheet();
  if (!bulk && lastKey) { const el = document.querySelector(`.ed[data-k="${lastKey}"]`); if (el) el.focus(); }
}

/* ---------- copiar tabla desde Word ---------- */
function cellHTML(td) { return cleanHTML(td.innerHTML.replace(/<\/p>\s*<p[^>]*>/gi, '<br>').replace(/<\/?p[^>]*>/gi, '')).replace(/^(<br>)+|(<br>)+$/g, ''); }
function findPts(text) { const m = String(text).match(/(\d+(?:[.,]\d+)?)\s*(?:pts?\.?|puntos?|ptos?\.?)(?![a-záéíóú])/i) || String(text).match(/^\s*\(?(\d+(?:[.,]\d+)?)\)?\s*$/); return m ? num(m[1]) : null; }
async function cloneWord() {
  let file;
  try { file = await api.openDocx(); } catch (e) { return toast('No se pudo abrir el archivo: ' + e.message, { err: true }); }
  if (!file) return;
  let html;
  try { html = (await window.mammoth.convertToHtml({ arrayBuffer: file.data })).value; }
  catch (e) { return toast('No se pudo leer el Word: ' + e.message, { err: true }); }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tables = [...doc.querySelectorAll('table')];
  if (!tables.length) return toast('El documento no tiene tablas', { err: true });
  const t = tables.reduce((a, b) => b.textContent.length > a.textContent.length ? b : a);
  const grid = [...t.rows].map(tr => [...tr.cells]);
  const ncol = Math.max(...grid.map(r => r.length));
  if (grid.length < 2 || ncol < 2) return toast('La tabla debe tener al menos 2 filas y 2 columnas', { err: true });
  const txt = c => (c ? c.textContent : '').trim();
  const hdr = grid[0];
  const cols = []; for (let j = 1; j < ncol; j++) if (grid.some(r => txt(r[j]))) cols.push(j);
  const lvCols = cols.filter(j => !(/^(pts?\.?|puntaje|puntos|total|ptje\.?)$/i.test(txt(hdr[j])) && grid.slice(1).every(r => !txt(r[j]) || (findPts(txt(r[j])) !== null && txt(r[j]).length < 4))));
  if (!lvCols.length) return toast('No se reconocieron columnas de niveles', { err: true });
  const hdrPts = lvCols.map(j => findPts(txt(hdr[j])));
  const levels = lvCols.map(j => blk(hdr[j] ? cellHTML(hdr[j]) : ''));
  const rows = grid.slice(1).filter(r => txt(r[0]) || lvCols.some(j => txt(r[j]))).map(r => ({
    crit: blk(r[0] ? cellHTML(r[0]) : ''),
    pts: lvCols.map((j, k) => { const p = findPts(txt(r[j]).slice(0, 25)); return p !== null ? p : hdrPts[k] !== null ? hdrPts[k] : k; }),
    desc: lvCols.map(j => blk(r[j] ? cellHTML(r[j]) : '...'))
  }));
  if (!rows.length) return toast('La tabla no tiene filas de criterios', { err: true });
  const ok = await dialog({ title: 'Tabla encontrada', html: `<p>«${esc(file.name)}»: ${plural(rows.length, 'criterio', 'criterios')} y ${plural(levels.length, 'nivel', 'niveles')}.</p><p>Reemplaza la tabla de la ficha actual; el encabezado, el OA y los datos del alumno se mantienen. Revisa los puntajes con «Editar rúbrica».</p>`, buttons: [CANCEL, { label: 'Usar esta tabla', value: true, cls: 'primary' }] });
  if (!ok) return;
  syncFocused();
  d.rubric = normRubric({ ...d.rubric, critHeader: blk(hdr[0] ? cellHTML(hdr[0]) : 'Criterio'), levels, rows });
  d.scores = d.rubric.rows.map(() => null); curRow = 0;
  bulkSel.clear(); markDirty(); renderSheet();
  const fw = folder();
  if (fw) { fw.template = normRubric(clone(d.rubric)); fw.orient = d.orient; await persist();
    const stored = d.id && fw.students.find(x => x.id === d.id);
    if (isBlank(d) && (stored ? normName(stored.name) === normName(d.name) : !d.name.trim())) setDirty(false); toast(`Tabla copiada y guardada como rúbrica de «${fw.name}». Las fichas sin evaluar ya la usan.`, { ms: 6000 }); }
  else toast('Tabla copiada desde Word');
}

/* =========================================================
   EVALUAR (clic y teclado)
   ========================================================= */
function setScore(ri, i, advance) {
  if (ri < 0 || ri >= d.rubric.rows.length) return;
  d.scores[ri] = i;
  curRow = advance && ri < d.rubric.rows.length - 1 ? ri + 1 : ri;
  markDirty(); refreshTotals(); scrollRow();
}
function scrollRow() { const tr = $('#sheetWrap tbody').rows[curRow]; if (tr) tr.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
function typingTarget(t) { return t && (t.closest('input,select,textarea,[contenteditable=true]') || t.closest('dialog')); }

/* =========================================================
   EVENTOS
   ========================================================= */
const sheet = $('#sheetWrap');
sheet.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'fName') { d.name = t.value; markDirty(); $('#ctxTitle').textContent = (course || 'Sin curso') + '  ›  ' + (t.value.trim() || (d.id ? 'Alumno' : 'Nueva ficha')); return; }
  if (t.id === 'fDate') { d.date = t.value; markDirty(); return; }
  if (t.classList.contains('ptin')) { d.rubric.rows[+t.dataset.r].pts[+t.dataset.i] = num(t.value); markDirty(); refreshTotals(); return; }
  const ed = t.closest && t.closest('.ed[data-k]');
  if (ed) { const b = getBlk(ed.dataset.k); if (b) b.html = ed.innerHTML; markDirty(); }
});
sheet.addEventListener('keydown', e => {
  if (e.target.id === 'fName' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); curRow = 0; refreshTotals(); scrollRow(); }
});
sheet.addEventListener('focusin', e => { const ed = e.target.closest && e.target.closest('.ed[data-k]'); if (ed) lastKey = ed.dataset.k; });
sheet.addEventListener('paste', e => {
  if (!e.target.closest || !e.target.closest('.ed[data-k]')) return;
  e.preventDefault();
  document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
});
sheet.addEventListener('drop', e => e.preventDefault());
sheet.addEventListener('click', e => {
  const act = e.target.closest('[data-act]');
  if (act) { e.preventDefault(); ops[act.dataset.act](act.dataset.i !== undefined ? +act.dataset.i : undefined); return; }
  if (editing) {
    if (!bulk) return;
    const key = (e.target.closest('.ed[data-k]') || {}).dataset?.k || (e.target.closest('[data-ck]') || {}).dataset?.ck;
    if (!key || e.target.classList.contains('ptin')) return;
    e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (bulkSel.has(key)) bulkSel.delete(key); else bulkSel.add(key);
    const el = document.querySelector(`.ed[data-k="${key}"]`); if (el) el.classList.toggle('bulk-sel', bulkSel.has(key));
    updateHint(); return;
  }
  const td = e.target.closest('td.lvl[data-r]');
  if (td) { const ri = +td.dataset.r, i = +td.dataset.i; if (d.scores[ri] === i) { d.scores[ri] = null; curRow = ri; markDirty(); refreshTotals(); } else setScore(ri, i, false); return; }
  const crit = e.target.closest('td.crit[data-r]');
  if (crit) { curRow = +crit.dataset.r; refreshTotals(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && bulk) { $('#bBulk').click(); return; }
  if (editing || typingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = d.rubric.levels.length, rows = d.rubric.rows.length;
  if (/^[1-9]$/.test(e.key) && +e.key <= n) { e.preventDefault(); setScore(curRow, +e.key - 1, true); }
  else if (e.key === '0' || e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); d.scores[curRow] = null; markDirty(); refreshTotals(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); curRow = Math.min(rows - 1, curRow + 1); refreshTotals(); scrollRow(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); curRow = Math.max(0, curRow - 1); refreshTotals(); scrollRow(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault(); const cur = d.scores[curRow];
    const next = cur == null ? (e.key === 'ArrowRight' ? 0 : n - 1) : Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1)));
    setScore(curRow, next, false);
  }
});
$('#canvas').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? .1 : -.1)); } }, { passive: false });

$('#formatBar').addEventListener('mousedown', e => { if (e.target.closest('button[data-fmt]')) e.preventDefault(); });
$('#formatBar').addEventListener('click', e => { const b = e.target.closest('button[data-fmt]'); if (b) applyFmt(b.dataset.fmt, b.dataset.v); });
$('#selSize').onchange = e => { if (e.target.value) applyFmt('size', e.target.value); e.target.value = ''; };
$('#selLH').onchange = e => { if (e.target.value) applyFmt('lh', e.target.value); e.target.value = ''; };
$('#bBulk').onclick = () => { bulk = !bulk; bulkSel.clear(); $('#bBulk').classList.toggle('on', bulk); document.querySelectorAll('.bulk-sel').forEach(x => x.classList.remove('bulk-sel')); updateHint(); };
$('#bWord').onclick = cloneWord;

$('#bEdit').onclick = toggleEdit;
$('#oPortrait').onclick = () => { if (d.orient !== 'portrait') { d.orient = 'portrait'; markDirty(); renderSheet(); } };
$('#oLandscape').onclick = () => { if (d.orient !== 'landscape') { d.orient = 'landscape'; markDirty(); renderSheet(); } };
$('#bSave').onclick = saveStudent;
$('#bPdf').onclick = pdfCurrent;
$('#bPrint').onclick = printCurrent;
$('#bNew').onclick = () => newSheet();
$('#bNewCourse').onclick = newCourse;
$('#cSummary').onclick = courseSummary;
$('#cPdf').onclick = () => coursePdf();
$('#cTemplate').onclick = rubricMenu;
$('#studentSearch').oninput = renderStudents;
$('#studentSearch').onkeydown = e => { if (e.key === 'Enter') { const first = $('#studentList .item'); if (first) first.click(); } if (e.key === 'Escape') { e.target.value = ''; renderStudents(); e.target.blur(); } };
$('#zIn').onclick = () => { setZoom(zoom + .1); persist(); };
$('#zOut').onclick = () => { setZoom(zoom - .1); persist(); };

const commands = {
  'new': () => newSheet(), 'save': saveStudent, 'save-next': saveAndNext, 'pdf': pdfCurrent, 'print': printCurrent,
  'word': () => { if (!editing) toggleEdit(); cloneWord(); },
  'export': exportDB, 'import': importDB, 'snaps': showSnaps,
  'edit': toggleEdit, 'search': () => { document.body.classList.remove('side-hidden'); $('#studentSearch').focus(); $('#studentSearch').select(); },
  'course-new': newCourse, 'roster': () => rosterDlg(), 'course-summary': courseSummary, 'course-menu': () => courseMenu(), 'course-pdf': () => coursePdf('one'), 'course-pdfs': () => coursePdf('folder'), 'course-print': () => coursePdf('print'),
  'course-template': rubricMenu, 'rubric-menu': rubricMenu, 'rubric-new': () => newRubric(), 'course-rename': () => renameCourse(), 'course-delete': () => deleteCourse(),
  'prev': () => stepStudent(-1), 'next': () => stepStudent(1),
  'zoom-in': () => setZoom(zoom + .1), 'zoom-out': () => setZoom(zoom - .1), 'zoom-reset': () => setZoom(1),
  'toggle-side': () => document.body.classList.toggle('side-hidden'),
  'settings': settingsDlg, 'shortcuts': shortcuts,
  'save-and-quit': async () => { if (await saveStudent()) api.quit(); }
};
api.onMenu(cmd => { if (commands[cmd]) commands[cmd](); });

/* =========================================================
   INICIO
   ========================================================= */
(async () => {
  let boot;
  try { boot = await api.loadData(); } catch (e) { boot = { text: null }; }
  let firstRun = false;
  try { db = normDB(boot.text ? JSON.parse(boot.text) : null); }
  catch (e) { db = normDB({ folders: Object.fromEntries(DEFAULT_COURSES.map(c => [c, []])) }); firstRun = !boot.text; }
  zoom = db.ui.zoom || (WEB && innerWidth < 900 ? Math.max(.4, Math.floor((innerWidth - 28) / 840 * 20) / 20) : 1);
  course = db.ui.course || null; rid = db.ui.rid || null;
  let draft = null; try { draft = boot.draft ? JSON.parse(boot.draft) : null; } catch (e) {}
  if (draft && draft.dirty && draft.d && draft.d.rubric && draft.course && db.courses[draft.course]) { course = draft.course; rid = draft.rid || null; }
  if (!course) course = Object.keys(db.courses).sort(byName).find(k => db.courses[k].rubrics.some(f => f.students.length)) || null;
  fixSelection();
  if (draft && draft.dirty && draft.d && draft.d.rubric) {
    const r = normRubric(draft.d.rubric);
    d = { id: draft.d.id || null, name: String(draft.d.name || ''), date: draft.d.date || today(), orient: draft.d.orient === 'landscape' ? 'landscape' : 'portrait', rubric: r, scores: normScores(draft.d.scores, r) };
    renderAll(); setZoom(zoom); setDirty(true);
    toast('Se recuperó una ficha que no alcanzaste a guardar', { ms: 6000 });
  } else {
    d = freshDraft();
    renderAll(); setZoom(zoom);
  }
  if (boot.recovered) toast(`El archivo de datos estaba dañado y se recuperó desde la copia «${boot.recovered}».`, { err: true, ms: 12000 });
  if (firstRun) {
    await persist();
    const v = await dialog({ title: 'Bienvenido a Rúbricas EF', html: `<p>Si ya tienes alumnos guardados en la versión anterior (el archivo HTML), puedes traerlos así:</p><ol><li>Abre el HTML antiguo en el navegador.</li><li>Presiona <b>📦 Exportar Base</b>; se descarga <b>Backup_PE.json</b>.</li><li>Aquí, presiona <b>Importar respaldo</b> y elige ese archivo.</li></ol><p>${WEB ? 'Tus datos se guardan en este equipo, dentro de la app, con copias automáticas diarias. Exporta un respaldo de vez en cuando (menú ⋯ → Exportar respaldo).' : 'Tus datos se guardan en este PC, con copias automáticas diarias.'}</p>`,
      buttons: [{ label: 'Empezar desde cero', value: null }, { label: 'Importar respaldo…', value: 'imp', cls: 'primary' }] });
    if (v === 'imp') importDB();
  }
})();
}
