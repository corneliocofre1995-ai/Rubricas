'use strict';
/* Rúbricas EF — versión web instalable (como Pulso y Tuli).
   Implementa la misma interfaz "api" que el programa de escritorio, usando
   IndexedDB (datos en este navegador), descargas e impresión del navegador. */
(() => {
  const DB_NAME = 'rubricas-ef', STORE = 'kv';
  const MAX_SNAPS = 30;
  let menuFn = null, dirty = false;

  /* ---------- IndexedDB mínimo ---------- */
  let dbp = null;
  function idb() {
    return dbp || (dbp = new Promise((ok, ko) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error || new Error('No se pudo abrir el almacenamiento'));
    }));
  }
  async function tx(mode, fn) {
    const db = await idb();
    return new Promise((ok, ko) => {
      const t = db.transaction(STORE, mode), st = t.objectStore(STORE);
      let out;
      Promise.resolve(fn(st)).then(v => { out = v; });
      t.oncomplete = () => ok(out instanceof IDBRequest ? out.result : out);
      t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('Operación cancelada (¿sin espacio?)'));
    });
  }
  const get = k => tx('readonly', st => st.get(k));
  const put = (k, v) => tx('readwrite', st => { st.put(v, k); });
  const del = k => tx('readwrite', st => { st.delete(k); });
  const keys = () => tx('readonly', st => st.getAllKeys());

  const pad = n => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const stampTime = (d = new Date()) => `${stamp(d)}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

  async function pruneSnaps() {
    const ks = (await keys()).filter(k => String(k).startsWith('snap:'));
    if (ks.length <= MAX_SNAPS) return;
    const items = await Promise.all(ks.map(async k => ({ k, t: ((await get(k)) || {}).at || 0 })));
    items.sort((a, b) => b.t - a.t).slice(MAX_SNAPS).forEach(x => del(x.k));
  }
  async function snapshot(label) {
    const cur = await get('data');
    if (!cur) return null;
    const name = `${label}_${stampTime()}.json`;
    await put('snap:' + name, { at: Date.now(), text: cur });
    pruneSnaps();
    return name;
  }
  async function dailyBackup() {
    const cur = await get('data'); if (!cur) return;
    const prefix = `snap:diaria_${stamp()}`;
    if (!(await keys()).some(k => String(k).startsWith(prefix))) { await put(prefix + '.json', { at: Date.now(), text: cur }); pruneSnaps(); }
  }

  /* ---------- archivos ---------- */
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function pickFile(accept) {
    return new Promise(res => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
      let done = false;
      const finish = v => { if (done) return; done = true; inp.remove(); res(v); };
      inp.onchange = () => finish(inp.files[0] || null);
      inp.addEventListener('cancel', () => finish(null));
      document.body.append(inp); inp.click();
    });
  }
  // Imprime un documento en un marco oculto (sirve para "Guardar como PDF")
  function printHTML(html) {
    return new Promise(res => {
      const f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      f.srcdoc = html;
      f.onload = () => {
        const w = f.contentWindow;
        const cleanup = () => { setTimeout(() => f.remove(), 500); res(true); };
        w.addEventListener('afterprint', cleanup, { once: true });
        setTimeout(() => { try { w.focus(); w.print(); } catch (e) { cleanup(); } }, 150);
        setTimeout(() => { if (document.body.contains(f)) cleanup(); }, 120000);
      };
      document.body.append(f);
    });
  }

  window.api = {
    web: true,
    async loadData() {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      let text = await get('data'), draft = await get('draft');
      // Si existiera la base del HTML antiguo en este mismo sitio, se toma
      if (!text) { try { text = localStorage.getItem('pe_titanium_v27') || null; } catch (e) {} }
      try { await dailyBackup(); } catch (e) {}
      return { text: text || null, draft: draft || null, recovered: false };
    },
    async saveData(text) { JSON.parse(text); await dailyBackup(); await put('data', text); return true; },
    async saveDraft(text) { await put('draft', text); return true; },
    snapshot,
    async listBackups() {
      const ks = (await keys()).filter(k => String(k).startsWith('snap:'));
      const out = await Promise.all(ks.map(async k => { const v = await get(k) || {}; return { name: String(k).slice(5), mtime: v.at || 0, size: (v.text || '').length }; }));
      return out.sort((a, b) => b.mtime - a.mtime);
    },
    async readBackup(name) { const v = await get('snap:' + name); if (!v) throw new Error('no existe'); return v.text; },
    async exportBackup(text, name) { download(new Blob([text], { type: 'application/json' }), name); return name; },
    async importBackup() {
      const f = await pickFile('.json,application/json'); if (!f) return null;
      if (f.size > 80 * 1024 * 1024) throw new Error('El archivo es demasiado grande');
      return await f.text();
    },
    async openDocx() {
      const f = await pickFile('.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'); if (!f) return null;
      return { name: f.name, data: await f.arrayBuffer() };
    },
    async savePdf(html) { await printHTML(html); return null; },
    async savePdfFolder(items) { await printHTML(items.length ? items[0].html.replace(/<body>[\s\S]*<\/body>/, '<body>' + items.map(i => (i.html.match(/<body>([\s\S]*)<\/body>/) || [, ''])[1]).join('') + '</body>') : ''); return null; },
    async print(html) { await printHTML(html); return true; },
    async saveCsv(text, name) { download(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }), name + '.csv'); return null; },
    async openPath() {}, async showInFolder() {},
    async setDirty(v) { dirty = !!v; document.title = 'Rúbricas EF' + (dirty ? ' •' : ''); return true; },
    async quit() { dirty = false; window.close(); },
    onMenu(fn) { menuFn = fn; }
  };
  window.runCommand = cmd => { if (menuFn) menuFn(cmd); };

  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- atajos de teclado (en el escritorio los da el menú) ---------- */
  const keymap = e => {
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && e.shiftKey && k === 'n') return 'course-new';
    if (c && e.shiftKey && k === 'p') return 'pdf';
    if (c && k === 'enter') return 'save-next';
    if (c && !e.shiftKey && k === 's') return 'save';
    if (c && !e.shiftKey && k === 'p') return 'print';
    if (c && !e.shiftKey && k === 'e') return 'edit';
    if (c && !e.shiftKey && k === 'f') return 'search';
    if (c && !e.shiftKey && k === 'r') return 'course-summary';
    if (c && !e.shiftKey && k === 'b') return 'toggle-side';
    if (c && !e.shiftKey && k === 'n') return 'new';
    if (e.altKey && !c && k === 'n') return 'new';
    if (e.altKey && k === 'arrowup') return 'prev';
    if (e.altKey && k === 'arrowdown') return 'next';
    if (c && (k === '=' || k === '+')) return 'zoom-in';
    if (c && k === '-') return 'zoom-out';
    if (c && k === '0') return 'zoom-reset';
    if (k === 'f1') return 'shortcuts';
    return null;
  };
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    const cmd = keymap(e);
    if (cmd) { e.preventDefault(); e.stopPropagation(); window.runCommand(cmd); }
  }, true);

  /* ---------- menú "Más" e instalación ---------- */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; const b = document.getElementById('mInstall'); if (b) b.hidden = false; });
  window.addEventListener('appinstalled', () => { installEvt = null; const b = document.getElementById('mInstall'); if (b) b.hidden = true; });
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('bMore'), menu = document.getElementById('moreMenu');
    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
    document.addEventListener('click', e => { if (!menu.contains(e.target)) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    menu.addEventListener('click', e => {
      const it = e.target.closest('[data-cmd]'); if (!it) return;
      close();
      if (it.dataset.cmd === 'install') { if (installEvt) { installEvt.prompt(); installEvt = null; it.hidden = true; } return; }
      window.runCommand(it.dataset.cmd);
    });
    document.getElementById('bSide').onclick = () => window.runCommand('toggle-side');
    if (matchMedia('(max-width:900px)').matches) document.body.classList.add('side-hidden');
    // En pantallas chicas el panel se cierra solo al elegir un alumno
    document.getElementById('nav').addEventListener('click', e => {
      if (matchMedia('(max-width:900px)').matches && e.target.closest('#studentList .item') && !e.target.closest('.x')) setTimeout(() => document.body.classList.add('side-hidden'), 150);
    });
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
